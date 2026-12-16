<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs\Generators\Extensions;

use MikoPBX\Core\Asterisk\Configs\Generators\Extensions\InternalContexts;
use MikoPBX\Core\Asterisk\Configs\SIPConf;
use PHPUnit\Framework\TestCase;
use ReflectionMethod;
use ReflectionProperty;

/**
 * Forum 5297: an extension that is busy or has no contacts is never dialled, so dial_dst_name must
 * report its name in place of dial_create_chan. PJSIP_ENDPOINT() logs a WARNING for an unknown
 * endpoint, so both calls have to stay behind the endpoint check of [internal-users].
 */
final class InternalContextsTest extends TestCase
{
    private const AUTH_CHECK = 'ExecIf($["${PJSIP_ENDPOINT(${EXTEN},auth)}x" == "x"]'
        . '?Goto(internal-num-undefined,${EXTEN},1))';
    private const BUSY_NAME = 'ExecIf($["${IS_BUSY}" == "1" && "${QUEUE_SRC_CHAN}x" == "x" && "${ISTRANSFER}x" == "x"'
        . ' && "${ICPT_OUTCOME}x" == "x"]?Gosub(dial_dst_name,${EXTEN},1))';
    private const INTERCEPTION_WAIT = 'ExecIf($["${IS_BUSY}" == "1" && "${QUEUE_SRC_CHAN}x" == "x"'
        . ' && "${ISTRANSFER}x" == "x"]?Gosub(interception-wait,${EXTEN},1))';
    private const NO_CONTACT_NAME = 'ExecIf($["${DST_CONTACT}x" == "x" && "${ISTRANSFER}x" == "x"]'
        . '?Gosub(dial_dst_name,${EXTEN},1))';

    /**
     * @dataProvider certificateSetups
     */
    public function testNamesBusyAndUnreachableExtensionsBehindTheEndpointCheck(bool $hasCertificates): void
    {
        $conf = $this->renderInternalUsers($hasCertificates);

        $authCheck = strpos($conf, self::AUTH_CHECK);
        self::assertNotFalse($authCheck, 'The endpoint check is gone: dial_dst_name would log a WARNING');

        // Busy: after the status is set and before the call leaves for Busy().
        $busyStatus = strpos($conf, 'Set(DIALSTATUS=BUSY))');
        $busyName = strpos($conf, self::BUSY_NAME);
        $busyExit = strpos($conf, 'GotoIf($["${IS_BUSY}" == "1" && "${QUEUE_SRC_CHAN}x" == "x"]?fw_start)');
        self::assertNotFalse($busyStatus);
        self::assertNotFalse($busyName);
        self::assertNotFalse($busyExit);
        self::assertGreaterThan($authCheck, $busyName);
        self::assertGreaterThan($busyStatus, $busyName);
        self::assertLessThan($busyExit, $busyName);

        // No contacts: before dial_end closes the row.
        $noContact = strpos($conf, ':Set(DIALSTATUS=CHANUNAVAIL))');
        $noContactName = strpos($conf, self::NO_CONTACT_NAME);
        $dialEnd = strpos($conf, 'ExecIf($["${DST_CONTACT}x" == "x"]?Gosub(dial_end,${EXTEN},1))');
        self::assertNotFalse($noContact);
        self::assertNotFalse($noContactName);
        self::assertNotFalse($dialEnd);
        self::assertGreaterThan($authCheck, $noContactName);
        self::assertGreaterThan($noContact, $noContactName);
        self::assertLessThan($dialEnd, $noContactName);

        self::assertSame(2, substr_count($conf, 'Gosub(dial_dst_name,'));
    }

    /**
     * An interception leg ringing the extension makes it BUSY. When the intercepted caller dials that
     * extension, [internal-users] waits for the leg ([interception-wait]) before the busy forwarding.
     * Queue members and transfers keep their own busy handling.
     *
     * @dataProvider certificateSetups
     */
    public function testWaitsForTheInterceptionLegBeforeTheBusyForwarding(bool $hasCertificates): void
    {
        $conf = $this->renderInternalUsers($hasCertificates);

        $busyCheck = strpos($conf, '?Set(IS_BUSY=1))');
        $wait = strpos($conf, self::INTERCEPTION_WAIT);
        $clearBusy = strpos($conf, 'ExecIf($["${ICPT_OUTCOME}" == "retry" || "${ICPT_OUTCOME}" == "noanswer"]'
            . '?Set(IS_BUSY=${EMPTY_VAR}))');
        $noAnswer = strpos($conf, 'GotoIf($["${ICPT_OUTCOME}" == "noanswer"]?fw_start)');
        $busyStatus = strpos($conf, 'Set(DIALSTATUS=BUSY))');
        self::assertNotFalse($busyCheck);
        self::assertNotFalse($wait);
        self::assertNotFalse($clearBusy);
        self::assertNotFalse($noAnswer);
        self::assertGreaterThan($busyCheck, $wait);
        self::assertGreaterThan($wait, $clearBusy);
        self::assertGreaterThan($clearBusy, $noAnswer);
        self::assertLessThan($busyStatus, $noAnswer);

        // A forwarding comes back on the same channel: what the wait for the extension dialled
        // before left must be cleared before the busy check of the forwarding target.
        $handler = strpos($conf, 'Set(CHANNEL(hangup_handler_wipe)=hangup_handler,s,1)');
        foreach (['IS_BUSY', 'ICPT_OUTCOME', 'ICPT_CALL'] as $variable) {
            $reset = strpos($conf, 'same => n,Set(' . $variable . '=${EMPTY_VAR})');
            self::assertNotFalse($reset, "$variable is not reset");
            self::assertGreaterThan($handler, $reset);
            self::assertLessThan($busyCheck, $reset);
        }
        // Back from the wait the call was not taken: the channel no longer waits for the leg.
        $clearCall = strpos($conf, 'Set(ICPT_CALL=${EMPTY_VAR})', $wait);
        self::assertNotFalse($clearCall);
        self::assertLessThan($clearBusy, $clearCall);

        // After the leg ended without the call, the extension rings only for the time left.
        $ringLength = strpos($conf, 'Set(ringlength=${FW_TIME_${EXTEN}})');
        $timeLeft = strpos($conf, 'ExecIf($["${ICPT_OUTCOME}" == "retry"]'
            . '?Set(ringlength=$[${ICPT_DEADLINE} - ${EPOCH}]))');
        $dial = strpos($conf, 'Dial(${DST_CONTACT},${ringlength},');
        self::assertNotFalse($timeLeft);
        self::assertGreaterThan($ringLength, $timeLeft);
        self::assertLessThan($dial, $timeLeft);
    }

    /**
     * @return array<string, array{bool}>
     */
    public function certificateSetups(): array
    {
        return [
            'plain transport only' => [false],
            'with TLS certificates' => [true],
        ];
    }

    private function renderInternalUsers(bool $hasCertificates): string
    {
        $cache = new ReflectionProperty(SIPConf::class, 'hasCertsCache');
        $cache->setAccessible(true);
        $cache->setValue(null, $hasCertificates);

        $generator = new InternalContextsTestFixture();
        $generator->getSettings();
        $method = new ReflectionMethod(InternalContexts::class, 'generateInternalUsers');
        $method->setAccessible(true);

        return $method->invoke($generator);
    }
}
