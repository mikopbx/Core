<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2021 Alexey Portnov and Nikolay Beketov
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

namespace MikoPBX\Core\Asterisk\Configs;

use MikoPBX\Core\System\SystemMessages;
use MikoPBX\Core\System\Util;

/**
 * Class ExtensionsInterception
 *
 * This class handles the generation of additional contexts sections in the extensions.conf file.
 *
 * @package MikoPBX\Core\Asterisk\Configs
 */
class ExtensionsInterception extends AsteriskConfigClass
{
    // The module hook applying priority
    public int $priority = 610;

    /**
     * Generates the extension contexts for interceptions.
     *
     * @return string The generated configuration.
     */
    public function extensionGenContexts(): string
    {
        return '[interception-bridge]' . PHP_EOL
            . 'exten => failed,1,Hangup()' . PHP_EOL
            . 'exten => _[0-9*#+a-zA-Z][0-9*#+a-zA-Z]!,1,'
            . 'ExecIf($[ "${ORIGINATE_SRC_CHANNEL}x" != "x" ]?Wait(0.2))' . PHP_EOL . "\t"
            . 'same => n,ExecIf($[ "${ORIGINATE_SRC_CHANNEL}x" != "x" ]?'
            . 'ChannelRedirect(${ORIGINATE_SRC_CHANNEL},${CONTEXT},${ORIGINATE_DST_EXTEN},1))' . PHP_EOL . "\t"
            . 'same => n,ExecIf($[ "${ORIGINATE_SRC_CHANNEL}x" != "x" ]?Hangup())' . PHP_EOL . "\t"
            . 'same => n,ExecIf($[ "${CHANNEL_EXISTS(${INTECEPTION_CNANNEL})}" != "1" ]?Hangup())' . PHP_EOL . "\t"
            // An answered call is not intercepted, unless only a queue answered it to play music on
            // hold while it waits for an agent (M_ANSWER_SOFT, see QueueConf). A person, voicemail or
            // conference answering sets M_ANSWER_HARD; an ANSWER of any other origin blocks as before.
            // The answer state is written to the channel the call came from and to the master channel
            // of the call, which is not always the same channel: read both.
            . 'same => n,Set(ICPT_MASTER=${IMPORT(${INTECEPTION_CNANNEL},MASTER_CHANNEL(CHANNEL))})' . PHP_EOL . "\t"
            . 'same => n,ExecIf($["${CHANNEL_EXISTS(${ICPT_MASTER})}" != "1"]'
            . '?Set(ICPT_MASTER=${INTECEPTION_CNANNEL}))' . PHP_EOL . "\t"
            . implode(PHP_EOL . "\t", array_map(
                static function (string $mark): string {
                    return 'same => n,Set(' . $mark . '=${IMPORT(${INTECEPTION_CNANNEL},' . $mark . ')})'
                        . PHP_EOL . "\t"
                        . 'same => n,ExecIf($["${' . $mark . '}x" == "x"]?Set(' . $mark
                        . '=${IMPORT(${ICPT_MASTER},' . $mark . ')}))';
                },
                ['M_DIALSTATUS', 'M_ANSWER_SOFT', 'M_ANSWER_HARD']
            )) . PHP_EOL . "\t"
            . 'same => n,ExecIf($["${M_DIALSTATUS}" == "ANSWER"'
            . ' && ("${M_ANSWER_SOFT}" != "1" || "${M_ANSWER_HARD}" == "1")]?Hangup())' . PHP_EOL . "\t"
            . 'same => n,Set(CHANNEL(hangup_handler_wipe)=hangup_handler,s,1)' . PHP_EOL . "\t"
            . 'same => n,Set(FROM_CHAN=${INTECEPTION_CNANNEL})' . PHP_EOL . "\t"
            . 'same => n,Set(MASTER_CHANNEL(M_TIMEOUT_CHANNEL)=${INTECEPTION_CNANNEL})' . PHP_EOL . "\t"
            . 'same => n,Gosub(set-answer-state,${EXTEN},1)' . PHP_EOL . "\t"
            . 'same => n,Gosub(dial_interception,${EXTEN},1)' . PHP_EOL . "\t"
            . 'same => n,Gosub(dial_answer,${EXTEN},1)' . PHP_EOL . "\t"
            . 'same => n,Bridge(${INTECEPTION_CNANNEL},Tk)' . PHP_EOL . "\t"
            . 'same => n,Hangup()' . PHP_EOL . PHP_EOL
            . self::generateInterceptionWait();
    }

    /**
     * Generates [interception-wait], called by [internal-users] when the dialled extension is busy.
     *
     * While an interception leg rings an extension, chan_pjsip reports the endpoint BUSY
     * (device_state_busy_at counts a ringing channel). If the intercepted caller dials that same
     * extension, for example from an IVR, the busy check used to send the call to the busy
     * forwarding, whose answer then made [interception-bridge] drop the employee who answered.
     * When every channel of the extension is an interception leg of this very call, wait for the
     * leg instead and leave the outcome in ICPT_OUTCOME:
     * - empty: the extension is busy for another reason, handle it as busy;
     * - busy: the employee declined the leg, or the extension took another call meanwhile;
     * - noanswer: the forwarding timeout ran out while the leg was ringing;
     * - retry: the leg ended without taking the call, dial the extension for the time left
     *   (ICPT_DEADLINE).
     * When the employee answers, [interception-bridge] takes the caller away and this channel is
     * hung up.
     *
     * @return string The generated context.
     */
    private static function generateInterceptionWait(): string
    {
        // ICPT_OWNER is reset by every check, so the intercepted channel is kept in ICPT_CALL.
        $result = '${IMPORT(${ICPT_CALL},INTERCEPTION_RESULT_${EXTEN})}';
        $timeout = '${IF($["${FW_TIME_${EXTEN}}x" == "x" || "${FW_${EXTEN}}x" == "x"]?600:${FW_TIME_${EXTEN}})}';

        return '[interception-wait]' . PHP_EOL
            . 'exten => _[0-9*#+a-zA-Z]!,1,Set(ICPT_OUTCOME=${EMPTY_VAR})' . PHP_EOL . "\t"
            . 'same => n,Gosub(interception_busy_state,${EXTEN},1)' . PHP_EOL . "\t"
            . 'same => n,ExecIf($["${ICPT_STATE}" != "legs"]?Return())' . PHP_EOL . "\t"
            // A result left by an earlier interception of this extension in the same call is stale.
            . 'same => n,Set(ICPT_CALL=${ICPT_OWNER})' . PHP_EOL . "\t"
            . 'same => n,Set(EXPORT(${ICPT_CALL},INTERCEPTION_RESULT_${EXTEN})=${EMPTY_VAR})' . PHP_EOL . "\t"
            . 'same => n,Set(ICPT_DEADLINE=$[${EPOCH} + ' . $timeout . '])' . PHP_EOL . "\t"
            // Nothing is dialled while waiting, so dial_create_chan does not name the extension in the CDR.
            . 'same => n,Gosub(dial_dst_name,${EXTEN},1)' . PHP_EOL . "\t"
            . 'same => n,Ringing()' . PHP_EOL . "\t"
            . 'same => n,While($["${ICPT_STATE}" == "legs" && ${EPOCH} < ${ICPT_DEADLINE}])' . PHP_EOL . "\t"
            . 'same => n,Wait(1)' . PHP_EOL . "\t"
            . 'same => n,Gosub(interception_busy_state,${EXTEN},1)' . PHP_EOL . "\t"
            . 'same => n,EndWhile()' . PHP_EOL . "\t"
            . 'same => n,ExecIf($["${ICPT_STATE}" == "legs"]?Set(ICPT_OUTCOME=noanswer))' . PHP_EOL . "\t"
            . 'same => n,ExecIf($["${ICPT_STATE}" == "foreign"]?Set(ICPT_OUTCOME=busy))' . PHP_EOL . "\t"
            . 'same => n,ExecIf($["${ICPT_OUTCOME}x" != "x"]?Return())' . PHP_EOL . "\t"
            // The leg is gone; its result is exported from the h extension of [internal-originate] a moment later.
            . 'same => n,Set(ICPT_TRIES=0)' . PHP_EOL . "\t"
            . 'same => n,While($["' . $result . 'x" == "x" && ${ICPT_TRIES} < 5])' . PHP_EOL . "\t"
            . 'same => n,Wait(0.2)' . PHP_EOL . "\t"
            . 'same => n,Set(ICPT_TRIES=$[${ICPT_TRIES} + 1])' . PHP_EOL . "\t"
            . 'same => n,EndWhile()' . PHP_EOL . "\t"
            . 'same => n,Set(ICPT_OUTCOME=${IF($["' . $result . '" == "BUSY"]?busy:retry)})' . PHP_EOL . "\t"
            . 'same => n,Return()' . PHP_EOL
            // The pattern matches h, t and i as well: the call is taken away and this channel is
            // hung up while it waits, and the hangup extension would run the whole context again.
            . 'exten => _[hit],1,Hangup()' . PHP_EOL . PHP_EOL;
    }

    /**
     * Test the originate functionality for interception.
     *
     * @param string $providerId The provider ID.
     * @param string $src The source number.
     * @param string $dest_number The destination number.
     * @param string $origCidName The original caller's display name (CTI client passes it
     *                            as origCidName; the CDR src_name of the interception leg
     *                            is built from it).
     *
     * @return void
     * @throws \Exception
     */
    public static function testOriginate(
        string $providerId = 'SIP-1611151795',
        string $src = '203',
        string $dest_number = '79257184233',
        string $origCidName = ''
    ): void {
        $am = Util::getAstManager('off');
        $channels = $am->GetChannels();
        $interceptionChannel = '';
        $interceptionLinkedId = '';
        foreach ($channels as $linkedId => $linkedIdData) {
            foreach ($linkedIdData as $tmpChannel) {
                if (!str_contains($tmpChannel, 'PJSIP/' . $providerId)) {
                    continue;
                }
                $interceptionChannel = $tmpChannel;
                $interceptionLinkedId = $linkedId;
            }
        }
        if (empty($interceptionChannel)) {
            SystemMessages::sysLogMsg('Interception', "Chan for $providerId not found...");
            return;
        }
        $variable = "pt1c_cid=$dest_number,origCidName=$origCidName,ALLOW_MULTY_ANSWER=1,"
            . "_INTECEPTION_CNANNEL=$interceptionChannel,_OLD_LINKEDID=$interceptionLinkedId";
        $channel = "Local/$src@internal-originate";
        $context = 'interception-bridge';
        $am->Originate($channel, $dest_number, $context, '1', null, null, null, $src, $variable, null, false);
    }
}
