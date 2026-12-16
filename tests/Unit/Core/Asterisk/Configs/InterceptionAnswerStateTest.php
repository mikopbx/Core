<?php

declare(strict_types=1);

namespace MikoPBX\Tests\Unit\Core\Asterisk\Configs;

use MikoPBX\Core\Asterisk\Configs\ExtensionsConf;
use MikoPBX\Core\Asterisk\Configs\ExtensionsInterception;
use MikoPBX\Core\Asterisk\Configs\Generators\Extensions\InternalContexts;
use PHPUnit\Framework\TestCase;
use ReflectionClass;
use ReflectionMethod;

/**
 * An employee answered an interception leg and [interception-bridge] hung it up, because the
 * intercepted call already had M_DIALSTATUS=ANSWER: the leg made the extension BUSY, the caller who
 * dialled that extension from an IVR went to the busy forwarding, and its announcement or queue
 * answered the call. Only a queue waiting for an agent may now be taken over (M_ANSWER_SOFT); a
 * person, voicemail or a conference (M_ANSWER_HARD) and any other ANSWER still block the interception.
 */
final class InterceptionAnswerStateTest extends TestCase
{
    private const BRIDGE_BLOCK = 'ExecIf($["${M_DIALSTATUS}" == "ANSWER"'
        . ' && ("${M_ANSWER_SOFT}" != "1" || "${M_ANSWER_HARD}" == "1")]?Hangup())';

    public function testInterceptionIsBlockedUnlessOnlyAWaitingQueueAnswered(): void
    {
        $conf = $this->renderInterception();

        self::assertStringContainsString(self::BRIDGE_BLOCK, $conf);
        self::assertStringNotContainsString('ExecIf($[ "${M_DIALSTATUS}" == "ANSWER" ]?Hangup())', $conf);
        // The check runs before the leg takes the call.
        self::assertLessThan(strpos($conf, 'Bridge(${INTECEPTION_CNANNEL},Tk)'), strpos($conf, self::BRIDGE_BLOCK));
    }

    public function testAnswerStateIsReadFromTheInterceptedChannelAndFromTheMasterOfItsCall(): void
    {
        $conf = $this->renderInterception();
        $master = strpos($conf, 'Set(ICPT_MASTER=${IMPORT(${INTECEPTION_CNANNEL},MASTER_CHANNEL(CHANNEL))})');
        $fallback = strpos(
            $conf,
            'ExecIf($["${CHANNEL_EXISTS(${ICPT_MASTER})}" != "1"]?Set(ICPT_MASTER=${INTECEPTION_CNANNEL}))'
        );
        self::assertNotFalse($master);
        self::assertNotFalse($fallback);
        self::assertGreaterThan($master, $fallback);

        $block = strpos($conf, self::BRIDGE_BLOCK);
        foreach (['M_DIALSTATUS', 'M_ANSWER_SOFT', 'M_ANSWER_HARD'] as $mark) {
            $fromChannel = strpos($conf, 'Set(' . $mark . '=${IMPORT(${INTECEPTION_CNANNEL},' . $mark . ')})');
            $fromMaster = strpos(
                $conf,
                'ExecIf($["${' . $mark . '}x" == "x"]?Set(' . $mark
                . '=${IMPORT(${ICPT_MASTER},' . $mark . ')}))'
            );
            self::assertNotFalse($fromChannel, "$mark is not read from the intercepted channel");
            self::assertNotFalse($fromMaster, "$mark is not read from the master channel");
            self::assertGreaterThan($fallback, $fromChannel);
            self::assertGreaterThan($fromChannel, $fromMaster);
            self::assertLessThan($block, $fromMaster);
        }
    }

    public function testWaitContextFollowsTheLegAndReadsItsResult(): void
    {
        $conf = $this->renderInterception();
        $wait = substr($conf, (int)strpos($conf, '[interception-wait]'));

        self::assertStringStartsWith('[interception-wait]', $wait);
        $state = strpos($wait, 'Gosub(interception_busy_state,${EXTEN},1)');
        $notLegs = strpos($wait, 'ExecIf($["${ICPT_STATE}" != "legs"]?Return())');
        $name = strpos($wait, 'Gosub(dial_dst_name,${EXTEN},1)');
        $loop = strpos($wait, 'While($["${ICPT_STATE}" == "legs" && ${EPOCH} < ${ICPT_DEADLINE}])');
        self::assertNotFalse($state);
        self::assertNotFalse($notLegs);
        self::assertNotFalse($name);
        self::assertNotFalse($loop);
        self::assertGreaterThan($state, $notLegs);
        self::assertGreaterThan($notLegs, $name);
        self::assertGreaterThan($name, $loop);

        // ICPT_OWNER is reset when the leg is gone, the result is read from the channel kept before.
        self::assertStringContainsString('Set(ICPT_CALL=${ICPT_OWNER})', $wait);
        self::assertStringContainsString(
            'Set(ICPT_OUTCOME=${IF($["${IMPORT(${ICPT_CALL},INTERCEPTION_RESULT_${EXTEN})}" == "BUSY"]?busy:retry)})',
            $wait
        );
        self::assertStringNotContainsString('IMPORT(${ICPT_OWNER}', $wait);

        // The pattern matches h, t and i as well: a hangup extension of its own keeps the context
        // from running again on the channel that waited when the call is taken away.
        self::assertStringContainsString('exten => _[hit],1,Hangup()', $wait);
    }

    public function testOriginateLegHandsItsResultToTheInterceptedCall(): void
    {
        $fixture = new ExtensionsConfInterceptionFixture();
        $method = new ReflectionMethod(ExtensionsConf::class, 'generateOtherExten');
        $method->setAccessible(true);
        $conf = '';
        $method->invokeArgs($fixture, [&$conf]);

        $originate = substr($conf, (int)strpos($conf, '[internal-originate]'));
        $export = strpos($originate, 'Set(EXPORT(${INTECEPTION_CNANNEL},INTERCEPTION_RESULT_${number})=${DIALSTATUS})');
        $result = strpos($originate, 'same => n(result),Gosub(interception_bridge_result,${EXTEN},1)');
        self::assertStringContainsString(
            'exten => _[hit],1,GotoIf($["${INTECEPTION_CNANNEL}x" == "x" || "${number}x" == "x"]?result)',
            $originate
        );
        self::assertNotFalse($export);
        self::assertNotFalse($result);
        self::assertLessThan($result, $export);
    }

    public function testAnswersOfVoicemailConferenceAndInterceptionAreHard(): void
    {
        $method = new ReflectionMethod(InternalContexts::class, 'generateSetAnswerState');
        $method->setAccessible(true);
        $state = $method->invoke(null);

        $answered = strpos($state, 'Set(EXPORT(${FROM_CHAN},M_DIALSTATUS)=ANSWER)');
        $hard = strpos($state, 'Gosub(set-answer-mark,s,1(ANSWER_HARD,1))');
        self::assertNotFalse($answered);
        self::assertNotFalse($hard);
        self::assertGreaterThan($answered, $hard);

        $mark = substr($state, (int)strpos($state, '[set-answer-mark]'));
        self::assertStringStartsWith('[set-answer-mark]', $mark);
        self::assertStringContainsString('Set(EXPORT(${FROM_CHAN},MASTER_CHANNEL(M_${ARG1}))=${ARG2})', $mark);
        self::assertStringContainsString('Set(EXPORT(${FROM_CHAN},M_${ARG1})=${ARG2})', $mark);
        self::assertStringContainsString('Set(MASTER_CHANNEL(M_${ARG1})=${ARG2})', $mark);
    }

    public function testLuaMarksTheAnswersTheBridgeChecks(): void
    {
        $source = file_get_contents(dirname(__DIR__, 5) . '/src/Core/Asterisk/Configs/lua/extensions.lua');
        self::assertIsString($source);

        // Only a real channel (phone or trunk) answering is hard; a Local answer keeps ANSWER alone.
        self::assertMatchesRegularExpression(
            '/function event_dial_answer\(\).*?'
            . 'if\(string\.lower\(data\[\'agi_channel\'\]\):find\("local\/"\) == nil\)then'
            . '\s*if\(chanExists == "1"\)then'
            . '\s*set_variable\(\'EXPORT\(\'\.\.get_variable\("FROM_CHAN"\)\.\.\',M_ANSWER_HARD\)\', \'1\'\)'
            . '\s*end\s*set_variable\("MASTER_CHANNEL\(M_ANSWER_HARD\)", \'1\'\);/s',
            $source
        );

        // The leg that waited is dropped only when the intercepted call was answered by the
        // interception: [interception-bridge] marks the intercepted channel before it bridges.
        self::assertMatchesRegularExpression(
            '/function event_hangup_chan\(\).*?get_variable\("ICPT_CALL"\);'
            . '.*?get_variable\("IMPORT\(" \.\. icptCall \.\. ",M_ANSWER_HARD\)"\) == \'1\''
            . '.*?data\[\'interception_taken\'\] = \'1\';/s',
            $source
        );

        self::assertMatchesRegularExpression(
            '/extensions\.interception_busy_state\["_\.!"\]\s*=\s*function\(\)'
            . ' if not skip_special_exten\(\) then interception_busy_state\(\) end end/',
            $source
        );
        self::assertMatchesRegularExpression('/extensions = \{.*?interception_busy_state=\{\},.*?\}/s', $source);
    }

    /**
     * @return array<string, mixed>
     */
    private function renderInterception(): string
    {
        $generator = (new ReflectionClass(ExtensionsInterception::class))->newInstanceWithoutConstructor();

        return $generator->extensionGenContexts();
    }
}
