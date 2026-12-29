<?php
/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2023 Alexey Portnov and Nikolay Beketov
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

use MikoPBX\Common\Models\ExtensionForwardingRights;
use MikoPBX\Common\Models\Extensions;
use MikoPBX\Common\Models\IncomingRoutingTable;
use MikoPBX\Common\Providers\MutexProvider;
use MikoPBX\Core\Asterisk\Configs\Generators\Extensions\{IncomingContexts, InternalContexts, OutgoingContext};
use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Core\System\{Directories, Processes, System, SystemMessages, Util};
use Phalcon\Di\Di;

/**
 * Represents the Asterisk configuration class for handling extensions.conf and 99-extensions-override.lua
 *
 * @package MikoPBX\Core\Asterisk\Configs
 */
class ExtensionsConf extends AsteriskConfigClass
{
    public int $priority = 500;
    public const string ALL_NUMBER_EXTENSION = '_[0-9*#+a-zA-Z][0-9*#+a-zA-Z]!';
    public const string ALL_EXTENSION = '_[0-9*#+a-zA-Z]!';
    public const string DIGIT_NUMBER_EXTENSION = '_X!';

    /**
     * FILTER() characters of a number received from outside (caller number, DID). Asterisk substitutes
     * a variable before it parses the line, so any other character may become a part of the dialplan:
     * a quote ends a string in $[...], ")" and ":" start another application in ExecIf(), a comma
     * changes the priority in Goto(). "@" is kept: a provider may send its login as the DID.
     * "-" is the first one: FILTER() takes it for an unfinished range at the end and drops it.
     */
    public const string SAFE_NUMBER_CHARS = '-0-9A-Za-z*#+_.@';

    /**
     * Context of extension endpoints, where calls from the phones start.
     */
    public const string ALL_PEERS_CONTEXT = 'all_peers';

    /**
     * Context that receives calls forwarded by the phone itself (SIP 302 Moved).
     * [internal-users] passes it to [dial_create_chan], which sets it as FORWARD_CONTEXT of the dialed channel.
     */
    public const string PHONE_REDIRECT_CONTEXT = 'internal-redirect';

    protected string $description = 'extensions.conf';

    /**
     * Sorts an array by the priority field.
     *
     * @param array $a The first array to compare.
     * @param array $b The second array to compare.
     *
     * @return int The comparison result.
     */
    public static function sortArrayByPriority(array $a, array $b): int
    {
        $aPriority = (int)($a['priority'] ?? 0);
        $bPriority = (int)($b['priority'] ?? 0);
        if ($aPriority === $bPriority) {
            return 0;
        }

        return ($aPriority < $bPriority) ? -1 : 1;
    }

    /**
     * Generates the main extensions.conf configuration.
     */
    protected function generateConfigProtected(): void
    {
        // Force a fresh certificate-presence probe — InternalContexts uses
        // SIPConf::hasCertificates() to decide whether to wire WS/TLS dial buckets.
        SIPConf::resetCertsCache();

        /** @scrutinizer ignore-call */
        $conf              = "[globals]" .PHP_EOL.
            "TRANSFER_CONTEXT=internal-transfer;".PHP_EOL;
        if (PbxSettings::getValueByKey(PbxSettings::PBX_RECORD_CALLS) === '1') {
            $monitorDir = Directories::getDir(Directories::AST_MONITOR_DIR);
            $conf .= "MONITOR_DIR=" . $monitorDir .PHP_EOL;
            $conf .= "MONITOR_STEREO=" . self::settingLine(PbxSettings::PBX_SPLIT_AUDIO_THREAD) . PHP_EOL;
        }
        if (PbxSettings::getValueByKey(PbxSettings::PBX_RECORD_CALLS_INNER) === '0') {
            $conf .= "MONITOR_INNER=0".PHP_EOL;
        }else{
            $conf .= "MONITOR_INNER=1".PHP_EOL;
        }
        $conf .= "PBX_REC_ANNONCE_IN=" .ExtensionsAnnounceRecording::getPathAnnounceFile(PbxSettings::getValueByKey(PbxSettings::PBX_RECORD_ANNOUNCEMENT_IN)).PHP_EOL;
        $conf .= "PBX_REC_ANNONCE_OUT=".ExtensionsAnnounceRecording::getPathAnnounceFile(PbxSettings::getValueByKey(PbxSettings::PBX_RECORD_ANNOUNCEMENT_OUT)).PHP_EOL;
        $conf .= $this->hookModulesMethod(AsteriskConfigInterface::EXTENSION_GLOBALS);
        $conf .= $this->generateForwardingGlobals();
        $conf .= PHP_EOL.PHP_EOL;
        $conf .= "[general]".PHP_EOL;

        // Context for internal calls.
        $conf .= InternalContexts::generate();
        // Generate internal account dialplan.
        $this->generateOtherExten($conf);
        // Context for internal transfers.
        $this->generateInternalTransfer($conf);
        // Generate SIP hints context.
        $this->generateSipHints($conf);
        // Generate outgoing calls context.
        $conf .= OutgoingContext::generate();

        // Describe context for public incoming calls.
        $conf .= $this->generatePublicContext();

        // Write the configuration content to the file
        $this->saveConfig($conf, $this->description);
        $confLua =  '-- extensions["test-default"] = {'.PHP_EOL.
                    '--    ["100"] = function(context, extension)'.PHP_EOL.
                    '--        app.playback("please-hold");'.PHP_EOL.
                    '--    end;'.PHP_EOL.
                    '-- -- Forbidden to describe contexts defined in extensions.conf. This will cause a crash asterisk.'.PHP_EOL.
                    '-- };';

        // Write the configuration content to the file
        $directory = Directories::getDir(Directories::AST_LUA_DIALPLAN_DIR);
        Util::fileWriteContent($directory . '/99-extensions-override.lua', $confLua);
    }

    /**
     * Generates the [globals] entries that hold per-extension call-forwarding
     * targets, replacing the former astdb (FW/FW_BUSY/FW_UNAV/FW_TIME) storage.
     *
     * [internal-fw] reads them via nested expansion ${${dstatus}_${EXTEN}} and
     * ${FW_TIME_${EXTEN}}. Every row is emitted — including empty values when a
     * forward is cleared — because Asterisk keeps globals across `dialplan
     * reload` (clearglobalvars defaults to no); emitting the empty assignment
     * overwrites a previously loaded target so clearing a forward takes effect.
     *
     * @return string The generated [globals] fragment.
     */
    private function generateForwardingGlobals(): string
    {
        $conf = '';
        $systemTargets = self::getSystemForwardingTargets();
        /** @var ExtensionForwardingRights $row */
        foreach (ExtensionForwardingRights::find() as $row) {
            // The suffix becomes a dialplan variable name and must match the
            // runtime ${EXTEN}; internal numbers are digits, skip anything else.
            $ext = preg_replace('/\D/', '', (string)$row->extension);
            if ($ext === '') {
                continue;
            }
            $ring = (int)$row->ringlength;
            $conf .= "FW_$ext=" . self::sanitizeForwardingNumber($row->forwarding, $systemTargets) . PHP_EOL;
            $conf .= "FW_BUSY_$ext=" . self::sanitizeForwardingNumber($row->forwardingonbusy, $systemTargets) . PHP_EOL;
            $conf .= "FW_UNAV_$ext="
                . self::sanitizeForwardingNumber($row->forwardingonunavailable, $systemTargets) . PHP_EOL;
            $conf .= "FW_TIME_$ext=" . ($ring > 0 ? (string)$ring : '') . PHP_EOL;
        }

        return $conf;
    }

    /**
     * Returns the numbers of the system extensions (voicemail, hangup, busy,
     * did2user): named targets in [internal] that the employee form offers
     * for call forwarding.
     *
     * @return string[] The system extension numbers.
     */
    private static function getSystemForwardingTargets(): array
    {
        $numbers = Extensions::find([
            'conditions' => 'type = :type:',
            'bind' => ['type' => Extensions::TYPE_SYSTEM],
            'columns' => 'number',
        ])->toArray();

        return array_map('strval', array_column($numbers, 'number'));
    }

    /**
     * Reduces a forwarding target to a value that is safe in the [globals] line
     * and in Goto(internal,${fw},1) of [internal-fw]. A system extension name
     * (voicemail, hangup, busy, did2user) is kept only on an exact match; any
     * other value is stripped down to digits and the dial symbols * # +, so
     * letters can never form Asterisk's special extensions (h, i, s, t ...).
     *
     * @param string|null $value The raw forwarding target.
     * @param string[] $systemTargets The allowed system extension names.
     * @return string The sanitized forwarding target.
     */
    private static function sanitizeForwardingNumber(?string $value, array $systemTargets): string
    {
        $value = trim((string)$value);
        if (in_array($value, $systemTargets, true)) {
            return $value;
        }

        return preg_replace('/[^0-9*#+]/', '', $value);
    }

    /**
     * Generates the [hangup_handler] context.
     *
     * transfer_dial_hangup is normally emitted by the h-extension of the context that
     * dialled the transfer target ([internal-users], [internal], [outgoing], ...). When a
     * custom Gosub (e.g. [internal-users-custom] calling Busy()) hangs the channel up,
     * Asterisk runs the h-extension of the subroutine context instead, so the event is
     * lost and the operator's recording is never resumed after the failed transfer.
     * Hangup handlers always run (after the h-extension), so the transfer leg
     * (Local/...@internal-transfer-...;2, or Local/...@internal-redirect-...;2 when the phone forwarded it)
     * emits the event here unless it was already sent.
     *
     * @return string
     */
    public static function generateHangupHandlerContext(): string
    {
        return '[hangup_handler]' . "\n" .
            'exten => s,1,NoOp(--- hangup - ${CHANNEL} ---)' . "\n\t" .
            // The name of a Local channel contains the dialed number: only its filtered context is compared.
            'same => n,Set(LOCAL_CONTEXT=${FILTER(-a-z,${CUT(CHANNEL,@,2)})})' . "\n\t" .
            'same => n,ExecIf($["${ISTRANSFER}x" != "x" && "${TRANSFER_DIAL_HANGUP_SENT}x" == "x"'
            . ' && "${CHANNEL:-1}" == "2"'
            . ' && ("${LOCAL_CONTEXT:0:' . strlen('internal-transfer-') . '}" == "internal-transfer-"'
            . ' || "${LOCAL_CONTEXT:0:' . strlen(self::PHONE_REDIRECT_CONTEXT . '-') . '}" == "'
            . self::PHONE_REDIRECT_CONTEXT . '-")]'
            . '?Gosub(transfer_dial_hangup,${EXTEN},1(return)))' . "\n\t" .
            'same => n,Gosub(hangup_chan,${EXTEN},1)' . "\n\t" .
            'same => n,return' . "\n\n";
    }

    /**
     * Generates additional contexts.
     *
     * @param string $conf The current configuration.
     */
    private function generateOtherExten(string &$conf): void
    {
        // Context for AMI originate. Without it, the CallerID is not displayed correctly.
        $conf .= '[sipregistrations]' . "\n\n";
        // messages
        // https://community.asterisk.org/t/messagesend-to-all-pjsip-contacts/75485/5
        $conf .= '[messages]' . PHP_EOL .
                 'exten => _X.,1,NoOp("Sending message, To ${MESSAGE(to)}, Hint ${ARG1}, From ${MESSAGE(from)}, CID ${CALLERID}, Body ${MESSAGE(body)}")' . PHP_EOL ."\t".
                 'same => n,Gosub(set-dial-contacts,${EXTEN},1)' . PHP_EOL ."\t".
                 'same => n,While($["${SET(contact=${SHIFT(DST_CONTACT,&):6})}" != ""])' . PHP_EOL ."\t".
                 'same => n,MessageSend(pjsip:${contact},${STRREPLACE(STRREPLACE(MESSAGE(from),-WS,),-TLS,)})' . PHP_EOL ."\t".
                 'same => n,NoOp("Send status is ${MESSAGE_SEND_STATUS}")' . PHP_EOL ."\t".
                 'same => n,EndWhile' . PHP_EOL ."\t".
                 'same => n,HangUp()' . PHP_EOL .PHP_EOL;

        // internal-originate context for AMI originate
        $conf .= '[internal-originate]' . PHP_EOL .
            'exten => '.self::ALL_EXTENSION.',1,Set(pt1c_cid=${FILTER(\*\#\+1234567890,${pt1c_cid})})' . PHP_EOL . "\t" .
            'same => n,Set(pt1c_dst=${FILTER(' . self::SAFE_NUMBER_CHARS . ',${pt1c_dst})})' . PHP_EOL . "\t" .
            'same => n,Set(MASTER_CHANNEL(ORIGINATE_DST_EXTEN)=${IF($["${pt1c_dst}x" == "x"]?${pt1c_cid}:${pt1c_dst})})' . PHP_EOL . "\t" .
            self::generateCleanNumberGoto('number') .
            'same => n,Set(__IS_ORGNT=${EMPTY})' . PHP_EOL . "\t" .

            'same => n,Gosub(interception_start,${EXTEN},1)' . PHP_EOL . "\t" .
            'same => n,ExecIf($["${pt1c_cid}x" != "x"]?Set(CALLERID(num)=${pt1c_cid}))' . PHP_EOL . "\t" .
            // The name comes from the caller: it must not get into $[...] or ExecIf().
            'same => n,GotoIf($["${LEN(${origCidName})}" == "0"]?name-set)' . PHP_EOL . "\t" .
            'same => n,Set(CALLERID(name)=${origCidName})' . PHP_EOL . "\t" .
            'same => n(name-set),GosubIf($["${DIALPLAN_EXISTS(${CONTEXT}-custom,${EXTEN},1)}" == "1"]?${CONTEXT}-custom,${EXTEN},1)' . PHP_EOL . "\t" .
            'same => n,ExecIf($["${SRC_QUEUE}x" != "x"]?Goto(internal-originate-queue,${EXTEN},1))' . PHP_EOL . "\t" .
            'same => n,GotoIf($["${CHANNEL(channeltype)}" != "Local" || "${CHANNEL:-1}" != "2"]?header-set)' . PHP_EOL . "\t" .
            'same => n,Set(__PT1C_SIP_HEADER=${SIPADDHEADER})' . PHP_EOL . "\t" .
            'same => n(header-set),ExecIf($["${PJSIP_ENDPOINT(${EXTEN},auth)}x" == "x"]?Goto(internal-num-undefined,${EXTEN},1))' . PHP_EOL . "\t" .
            'same => n,Gosub(set-dial-contacts,${EXTEN},1)' . PHP_EOL . "\t" .
            'same => n,ExecIf($["${FIELDQTY(DST_CONTACT,&)}" != "1" && "${ALLOW_MULTY_ANSWER}" != "1"]?Set(__PT1C_SIP_HEADER=${EMPTY_VAR}))' . PHP_EOL . "\t" .
            // MASTER_CHANNEL(CHANNEL) here is the originate Local;1 leg; [originate-answer-channel] exports to it.
            'same => n,ExecIf($["${DST_CONTACT}x" != "x"]?Dial(${DST_CONTACT},${ringlength},'
            . 'TtekKHhb(originate-create-channel,${EXTEN},1)'
            . 'U(originate-answer-channel^${MASTER_CHANNEL(CHANNEL)}),s,1)))' . PHP_EOL .
            // The intercepted call may be waiting for this extension in [interception-wait]: hand it the
            // result of the interception leg (BUSY = the employee declined).
            'exten => _[hit],1,GotoIf($["${INTECEPTION_CNANNEL}x" == "x" || "${number}x" == "x"]?result)'
            . PHP_EOL . "\t" .
            'same => n,ExecIf($["${CHANNEL_EXISTS(${INTECEPTION_CNANNEL})}" == "1"]'
            . '?Set(EXPORT(${INTECEPTION_CNANNEL},INTERCEPTION_RESULT_${number})=${DIALSTATUS}))' . PHP_EOL . "\t" .
            'same => n(result),Gosub(interception_bridge_result,${EXTEN},1)' . PHP_EOL . "\t" .
            'same => n,Hangup' . PHP_EOL.PHP_EOL.

            '[set-auto-answer-header]' . PHP_EOL .
            'exten => _[hit],1,Hangup' . PHP_EOL.
            'exten => ' . self::ALL_EXTENSION . ',1,ExecIf($["${LEN(${PT1C_SIP_HEADER})}" != "0"]?return)' . PHP_EOL . "\t" .
            'same => n,Set(DST_USER_AGENT=${FILTER(A-Z0-9,${TOUPPER(${PJSIP_CONTACT(${PJSIP_AOR(${EXTEN},contact)},user_agent)})})})' . PHP_EOL . "\t" .
            'same => n,ExecIf($["${STRREPLACE(DST_USER_AGENT,TELEPHONE)}" != "${DST_USER_AGENT}"]?Set(_PT1C_SIP_HEADER=Call-Info:\;answer-after=0))' . PHP_EOL . "\t" .
            'same => n,ExecIf($["${STRREPLACE(DST_USER_AGENT,MICROSIP)}" != "${DST_USER_AGENT}"]?Set(_PT1C_SIP_HEADER=Call-Info:\;answer-after=0))' . PHP_EOL . "\t" .
            'same => n,GosubIf($["${DIALPLAN_EXISTS(${CONTEXT}-custom,${EXTEN},1)}" == "1"]?${CONTEXT}-custom,${EXTEN},1)' . PHP_EOL . "\t" .
            'same => n,return' . PHP_EOL.PHP_EOL.

            // internal-originate-queue context for AMI originate with queue support
            '[internal-originate-queue]' . PHP_EOL .
            'exten => '.self::ALL_EXTENSION.',1,Set(_NOCDR=1)' . PHP_EOL . "\t" .
            'same => n,GosubIf($["${DIALPLAN_EXISTS(${CONTEXT}-custom,${EXTEN},1)}" == "1"]?${CONTEXT}-custom,${EXTEN},1)' . PHP_EOL . "\t" .
            'same => n,ExecIf($["${SRC_QUEUE}x" != "x"]?Queue(${SRC_QUEUE},kT,,,300,,,originate-answer-channel))' . PHP_EOL . PHP_EOL .
            'exten => _[hit],1,Hangup' . PHP_EOL.PHP_EOL.

            // Additional contexts
            '[originate-create-channel] ' . PHP_EOL .
            'exten => _.!,1,ExecIf($[ "${EXTEN}" == "h" ]?Hangup()'. PHP_EOL . "\t" .
            'same => n,GotoIf($["${LEN(${PT1C_SIP_HEADER})}" == "0"]?no-header)' . PHP_EOL . "\t" .
            'same => n,Set(PJSIP_HEADER(add,${CUT(PT1C_SIP_HEADER,:,1)})=${CUT(PT1C_SIP_HEADER,:,2)})' . PHP_EOL . "\t" .
            'same => n(no-header),Set(__PT1C_SIP_HEADER=${UNDEFINED}) ' . PHP_EOL . "\t" .
            'same => n,return' . PHP_EOL . PHP_EOL .

            '[originate-answer-channel]' . PHP_EOL .
            'exten => s,1,Set(IS_ORGNT=${EMPTY})' . PHP_EOL . "\t" .
            'same => n,Set(orign_chan=${CHANNEL})' . PHP_EOL . "\t" .
            'same => n,ExecIf($[ "${CHANNEL:0:5}" == "Local" ]?Set(pl=${IF($["${CHANNEL:-1}" == "1"]?2:1)}))' . PHP_EOL . "\t" .
            'same => n,ExecIf($[ "${CHANNEL:0:5}" == "Local" ]?Set(orign_chan=${IMPORT(${CUT(CHANNEL,\;,1)}\;${pl},DIALEDPEERNAME)}))' . PHP_EOL . "\t" .
            // ARG1 is the originate Local;1 channel, passed by [internal-originate] Dial. With *8 pickup the
            // answering channel has its own linkedid, so MASTER_CHANNEL would point back to it.
            'same => n,ExecIf($["${ARG1}x" == "x"]?Set(MASTER_CHANNEL(ORIGINATE_SRC_CHANNEL)=${orign_chan})'
            . ':Set(EXPORT(${ARG1},ORIGINATE_SRC_CHANNEL)=${orign_chan}))' . PHP_EOL . "\t" .
            'same => n,return' . PHP_EOL . PHP_EOL;

        $conf .= '[dial_create_chan]' . " \n";
        $conf .= 'exten => s,1,Gosub(lua_${ISTRANSFER}dial_create_chan,${EXTEN},1)' . "\n\t";
        $conf .= 'same => n,Set(pt1c_is_dst=1)' . " \n\t";
        $conf .= 'same => n,GotoIf($["${LEN(${PT1C_SIP_HEADER})}" == "0"]?no-header)' . " \n\t";
        $conf .= 'same => n,Set(PJSIP_HEADER(add,${CUT(PT1C_SIP_HEADER,:,1)})=${CUT(PT1C_SIP_HEADER,:,2)})' . " \n\t";
        $conf .= 'same => n(no-header),Set(__PT1C_SIP_HEADER=${UNDEFINED})' . " \n\t";
        $conf .= 'same => n,Set(CHANNEL(hangup_handler_wipe)=hangup_handler,s,1)' . " \n\t";
        // ARG1 is the context for a 302 Moved of the dialed channel (app_dial reads FORWARD_CONTEXT of the
        // forwarding channel). Only [internal-users] passes it; trunk dials keep their own context.
        $conf .= 'same => n,ExecIf($["${ARG1}x" != "x"]?Set(FORWARD_CONTEXT=${ARG1}))' . " \n\t";
        $conf .= 'same => n,ExecIf($[${DIALPLAN_EXISTS(${CONTEXT}-custom,s,1)}]?Gosub(${CONTEXT}-custom,s,1))' . " \n\t";
        $conf .= $this->hookModulesMethod(AsteriskConfigInterface::EXTENSIONS_GEN_CREATE_CHANNEL_DIALPLAN);
        $conf .= 'same => n,return' . PHP_EOL.PHP_EOL;

        $conf .= self::generateHangupHandlerContext();

        $conf .= '[set_orign_chan]' . "\n";
        $conf .= 'exten => s,1,Wait(0.2)' . "\n\t";
        $conf .= 'same => n,Set(pl=${IF($["${CHANNEL:-1}" == "1"]?2:1)})' . "\n\t";
        $conf .= 'same => n,Set(orign_chan=${IMPORT(${CUT(CHANNEL,\;,1)}\;${pl},BRIDGEPEER)})' . "\n\t";
        $conf .= 'same => n,ExecIf($[ "${orign_chan}x" == "x" ]?Set(orign_chan=${IMPORT(${CUT(CHANNEL,\;,1)}\;${pl},TRANSFERERNAME)}))' . "\n\t";
        $conf .= 'same => n,ExecIf($[ "${orign_chan}x" == "x" ]?Set(orign_chan=${IMPORT(${CUT(CHANNEL,\;,1)}\;${pl},FROM_CHAN)}))' . "\n\t";
        $conf .= 'same => n,ExecIf($[ "${QUEUE_SRC_CHAN}x" != "x" ]?Set(__QUEUE_SRC_CHAN=${orign_chan}))' . "\n\t";
        $conf .= 'same => n,ExecIf($[ "${QUEUE_SRC_CHAN:0:5}" == "Local" ]?Set(__QUEUE_SRC_CHAN=${FROM_CHAN}))' . "\n\t";
        $conf .= 'same => n,ExecIf($[ "${FROM_CHAN}x" == "x" ]?Set(__FROM_CHAN=${IMPORT(${CUT(CHANNEL,\;,1)}\;${pl},BRIDGEPEER)}))' . "\n\t";
        $conf .= 'same => n,return' . "\n\n";

        $conf .= '[playback]' . "\n";
        $conf .= 'exten => s,1,Playback(hello_demo,noanswer)' . "\n\t";
        $conf .= 'same => n,ExecIf($["${SRC_BRIDGE_CHAN}x" == "x"]?Wait(30))' . "\n\t";
        $conf .= 'same => n,Wait(0.3)' . "\n\t";
        $conf .= 'same => n,Bridge(${SRC_BRIDGE_CHAN},kKTthH)' . "\n\n";

        $conf .= 'exten => h,1,ExecIf($["${ISTRANSFER}x" != "x"]?Goto(transfer_dial_hangup,${EXTEN},1))' . "\n\n";

        $conf .= '[add-trim-prefix-clid]' . "\n";
        $conf .= 'exten => ' . self::ALL_NUMBER_EXTENSION . ',1,NoOp(--- Incoming call from ${CALLERID(num)} ---)' . "\n\t";
        $conf .= 'same => n,GosubIf($["${DIALPLAN_EXISTS(${CONTEXT}-custom,${EXTEN},1)}" == "1"]?${CONTEXT}-custom,${EXTEN},1)' . "\n\t";
        $conf .= 'same => n,return' . "\n\n";
        $conf .= 'exten => ' . self::DIGIT_NUMBER_EXTENSION . ',1,NoOp(--- Incoming call from ${CALLERID(num)} ---)' . "\n\t";
        $conf .= 'same => n,GosubIf($["${DIALPLAN_EXISTS(${CONTEXT}-custom,${EXTEN},1)}" == "1"]?${CONTEXT}-custom,${EXTEN},1)' . "\n\t";
        $conf .= 'same => n,return' . "\n\n";
    }

    /**
     * Generates the priorities that replace EXTEN with its filtered copy and continue on the next one.
     *
     * The Goto is unconditional, as no comparison with the raw number is needed then. A number without
     * digits (voicemail) keeps its letters; Goto with an empty number would keep the raw one, so the
     * call is hung up.
     *
     * @param string $variable Name of the channel variable for the filtered number.
     *
     * @return string Dialplan priorities.
     */
    public static function generateCleanNumberGoto(string $variable): string
    {
        return 'same => n,Set(' . $variable . '=${FILTER(\*\#\+1234567890,${EXTEN})})' . "\n\t"
            . 'same => n,ExecIf($["${' . $variable . '}x" == "x"]?Set(' . $variable
            . '=${FILTER(' . self::SAFE_NUMBER_CHARS . ',${EXTEN})}))' . "\n\t"
            . 'same => n,ExecIf($["${' . $variable . '}x" == "x"]?Hangup())' . "\n\t"
            . 'same => n,Goto(${CONTEXT},${' . $variable . '},$[${PRIORITY} + 1])' . "\n\t";
    }

    /**
     * Returns the application that hangs up a Local channel with unexpected characters in its name.
     *
     * The target of a 302 answer becomes a part of the name of the Local channel. The name cannot be
     * cleaned, and many contexts put channel names into $[...]. LEN() alone is not a check: a ":" after
     * an unpaired ")" in the value cuts the function call, so ":" is looked for by the variable name.
     * The dialed number is not checked here: it may be "8 (495) ..." on a channel with a proper name.
     *
     * @return string Dialplan application.
     */
    public static function getLocalNameGuard(): string
    {
        return 'ExecIf($["${CHANNEL(channeltype)}" == "Local" && (${FIELDQTY(CHANNEL,:)} > 1'
            . ' || "${LEN(${CHANNEL})}" != "${LEN(${FILTER(' . self::SAFE_NUMBER_CHARS . '/\;,${CHANNEL})})}")]?Hangup())';
    }

    /**
     * Generates the internal transfer configuration.
     *
     * @param string $conf The configuration string.
     *
     * @return void
     */
    private function generateInternalTransfer(string &$conf): void
    {
        $conf              .= "[internal-transfer] \n";

        // Call the hook method to include internal transfer configurations from modules
        $conf .= $this->hookModulesMethod(AsteriskConfigInterface::GET_INCLUDE_INTERNAL_TRANSFER);

        // Call the hook method to generate internal transfer extensions from modules
        $conf .= $this->hookModulesMethod(AsteriskConfigInterface::EXTENSION_GEN_INTERNAL_TRANSFER);

        $conf .= 'exten => h,1,Goto(transfer_dial_hangup,${EXTEN},1)' . "\n\n";
    }

    /**
     * Generates SIP hints configuration.
     *
     * @param string $conf The configuration string.
     *
     * @return void
     */
    private function generateSipHints(string &$conf): void
    {
        $conf .= "[internal-hints] \n";

        // Call the hook method to generate SIP hints from modules
        $conf .= $this->hookModulesMethod(AsteriskConfigInterface::EXTENSION_GEN_HINTS);
        $conf .= "\n\n";
    }

    /**
     * Generates the public context configuration for incoming external calls without authentication.
     *
     * @return string The generated configuration.
     */
    public function generatePublicContext(): string
    {
        $conf              = "\n";
        $conf              .= IncomingContexts::generate('none');
        $conf              .= "[public-direct-dial] \n";

        // Call the hook method to generate public context configurations from modules
        $conf .= $this->hookModulesMethod(AsteriskConfigInterface::GENERATE_PUBLIC_CONTEXT);

        $filter = ["provider IS NULL AND priority<>9999"];

        $m_data = IncomingRoutingTable::find($filter);
        if (count($m_data->toArray()) > 0) {
            $conf .= 'include => none-incoming';
        }

        return $conf;
    }

    /**
     * Get the extension by the provided DID.
     *
     * @param string $did The DID to get the extension for.
     *
     * @return string The generated extension.
     */
    public static function getExtenByDid(string $did):string
    {
        if(mb_strpos($did, '_') === 0){
            $ext_prefix = '';
        }elseif(preg_match_all('/^[.|!|N|X|Z|0-9|\[|\]|\-]+$/m', $did, $matches, PREG_SET_ORDER) === 1){
            // It is likely an EXTEN pattern.
            $ext_prefix = '_';
        }else{
            $ext_prefix = '';
        }
        return $ext_prefix.$did;
    }

    /**
     * Reloads the Asterisk dialplan and Lua module.
     *
     * Acquires SIPConf::MUTEX_ASTERISK_RELOAD so the dialplan reload can never
     * overlap a PJSIP 'core reload' or another dialplan reload — overlapping
     * Asterisk reloads can deadlock the PBX (empty hints, stuck PJSIP/AMI, #1076).
     * Burst coalescing is handled upstream (WorkerModelsEvents 5s debounce + one
     * consolidated change event per bulk operation), so this method only needs to
     * serialize. If the mutex cannot be acquired the reload is skipped and the next
     * change re-triggers it (generateConfig always reads the current DB state).
     */
    public static function reload(): void
    {
        $di = Di::getDefault();
        if ($di === null) {
            self::reloadUnderLock();
            return;
        }

        try {
            $di->get(MutexProvider::SERVICE_NAME)->synchronized(
                SIPConf::MUTEX_ASTERISK_RELOAD,
                static fn() => self::reloadUnderLock(),
                timeout: 10,
                ttl: 30
            );
        } catch (\Throwable $e) {
            SystemMessages::sysLogMsg(
                __METHOD__,
                'dialplan reload skipped: could not acquire mutex (' . $e->getMessage() . ')',
                LOG_WARNING
            );
        }
    }

    /**
     * Body of {@see self::reload()}: regenerate extensions.conf and issue the
     * Asterisk dialplan/Lua reload. Only reloads when not booting.
     *
     * Callers MUST already hold SIPConf::MUTEX_ASTERISK_RELOAD. The only external
     * caller is {@see \MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadPJSIPIdentifyAction},
     * which reloads the dialplan from inside the same mutex after a canonical-IP
     * change; every other caller goes through reload() to acquire the lock first.
     *
     * @return void
     */
    public static function reloadUnderLock(): void
    {
        // The off-work-times generator inside generateConfig() calls
        // SIPConf::getIncomingContextId() which consults a process-local memo
        // of resolved IPs. When this reload action runs standalone (i.e.
        // without an intervening SIPConf::generateConfig that would have
        // reset the memo), the memo can serve IPs from a previous tick.
        // Drop it before regenerating to guarantee context-name freshness.
        SIPConf::resetResolvedIpsMemo();

        (new self())->generateConfig();

        // Only reload if not during system boot
        if (!System::isBooting()) {
            $asterisk = Util::which('asterisk');
            Processes::mwExec("$asterisk -rx 'dialplan reload'");
            Processes::mwExec("$asterisk -rx 'module reload pbx_lua.so'");
        }
    }
}
