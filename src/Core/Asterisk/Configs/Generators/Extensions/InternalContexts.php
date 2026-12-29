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

namespace MikoPBX\Core\Asterisk\Configs\Generators\Extensions;

use MikoPBX\Common\Models\PbxSettings;
use MikoPBX\Core\Asterisk\Configs\AsteriskConfigInterface;
use MikoPBX\Core\Asterisk\Configs\ExtensionsConf;
use MikoPBX\Core\Asterisk\Configs\SIPConf;
use MikoPBX\Core\Asterisk\Configs\AsteriskConfigClass;

/**
 * This class extends the AsteriskConfigClass and is used to generate internal  dialplan configurations.
 *
 * @package MikoPBX\Core\Asterisk\Configs\Generators\Extensions
 */
class InternalContexts extends AsteriskConfigClass
{
    /**
     * The priority of the module hook
     * @var int
     */
    public int $priority = 630;

    /**
     * The technology to be used, fetched from SIPConf
     * @var string
     */
    private string $technology;

    /**
     * The pattern for the extension
     * @var string
     */
    private string $extensionPattern = 'X!';

    /**
     * Generate the dialplan for internal contexts. This is the entry point.
     *
     * @return string The generated dialplan
     */
    public static function generate(): string
    {
        $generator = new self();
        $generator->getSettings();

        return $generator->makeDialplan();
    }

    /**
     * Fetch settings from the SIPConf
     */
    public function getSettings(): void
    {
        $this->technology = SIPConf::getTechnology();
    }

    /**
     * Generates the dialplan configuration.
     *
     * This method assembles various pieces of the dialplan configuration into a single string. It includes
     * sections for handling undefined internal numbers, setting the answer state, setting dial contacts,
     * and more. It also conditionally adds configuration based on whether WebRTC is being used.
     *
     * @return string The assembled dialplan configuration.
     */
    public function makeDialplan(): string
    {

        // Generate additional modules context.
        $conf = $this->generateAdditionalModulesContext();

        // Handle undefined internal numbers.
        $conf .= "[internal-num-undefined] \n";
        $conf .= 'exten => _' . $this->extensionPattern . ',1,ExecIf($["${ISTRANSFER}x" != "x"]?Goto(transfer_dial_hangup,${EXTEN},1))' . "\n\t";
        $conf .= 'same => n,ExecIf($["${BLINDTRANSFER}x" != "x"]?AGI(check_redirect.php,${BLINDTRANSFER}))' . "\n\t";
        $conf .= "same => n,Playback(pbx-invalid,noanswer) \n\n";

        $conf .= self::generateSetAnswerState();

        // Set dial contacts.
        $conf .= '[set-dial-contacts]' . PHP_EOL .
                 'exten => _X!,1,NoOp()' . PHP_EOL . "\t";

        // Resolve dial contacts for every transport variant of the extension.
        // PJSIP_DIAL_CONTACTS returns empty string when the endpoint has no registered
        // contacts. Buckets are stitched with '&' only when both sides are non-empty.
        //
        // IMPORTANT: variables containing ':' (PJSIP_DIAL_CONTACTS returns URIs like
        // "PJSIP/201/sip:201@host:port") MUST stay outside ${IF(...?...)} — the IF
        // function treats ':' as the true/false separator and would slice the URI in half.
        // The safe pattern is: ${VAR_A}${IF(both_nonempty?&)}${VAR_B} — VAR_A/VAR_B
        // outside the IF, only the neutral '&' inside.
        $hasCerts = SIPConf::hasCertificates();
        $conf .= 'same => n,Set(DST_CONTACT=' . self::dialContacts('${EXTEN}') . ')' . PHP_EOL . "\t";
        if ($hasCerts) {
            $conf .= 'same => n,Set(WS_CONTACTS=' . self::dialContacts('${EXTEN}-WS') . ')' . PHP_EOL . "\t" .
                     'same => n,Set(DST_CONTACT=${DST_CONTACT}' .
                     '${IF($["${DST_CONTACT}x" != "x" && "${WS_CONTACTS}x" != "x"]?&)}' .
                     '${WS_CONTACTS})' . PHP_EOL . "\t" .
                     'same => n,Set(TLS_CONTACTS=' . self::dialContacts('${EXTEN}-TLS') . ')' . PHP_EOL . "\t" .
                     'same => n,Set(DST_CONTACT=${DST_CONTACT}' .
                     '${IF($["${DST_CONTACT}x" != "x" && "${TLS_CONTACTS}x" != "x"]?&)}' .
                     '${TLS_CONTACTS})' . PHP_EOL . "\t";
        }
        $conf .= 'same => n,return' . PHP_EOL . PHP_EOL;

        // Generate further dialplan sections.
        $conf .= $this->generateInternalFW();
        $conf .= $this->generatePhoneRedirect();
        $conf .= $this->generateAllPeers();
        $conf .= $this->generateInternal();
        $conf .= $this->generateInternalUsers();

        // Return the assembled dialplan configuration.
        return $conf;
    }

    /**
     * Returns the expression with the contacts of an endpoint for Dial().
     *
     * The phone chooses its Contact: a quote in it would end a string in $[...], a comma or a bracket
     * would change the arguments of Dial(). Only characters of an ordinary SIP URI are left.
     *
     * @param string $endpoint Endpoint name, may contain dialplan variables.
     *
     * @return string Dialplan expression.
     */
    private static function dialContacts(string $endpoint): string
    {
        return '${FILTER(-0-9A-Za-z_.~!*%+=/:\;?@[]#&,${PJSIP_DIAL_CONTACTS(' . $endpoint . ')})}';
    }

    /**
     * Generates [set-answer-state], which marks the calling channel FROM_CHAN as answered.
     *
     * Its callers (voicemail, conferences, a completed interception) answer for good, so the call is
     * also marked M_ANSWER_HARD: [interception-bridge] must not take it.
     *
     * @return string The generated context.
     */
    private static function generateSetAnswerState(): string
    {
        return '[set-answer-state]' . PHP_EOL
            . 'exten => _.!,1,ExecIf($["${CHANNEL_EXISTS(${FROM_CHAN})}" == "0"]?return)' . PHP_EOL . "\t"
            . 'same => n,Set(EXPORT(${FROM_CHAN},MASTER_CHANNEL(M_DIALSTATUS))=ANSWER)' . PHP_EOL . "\t"
            . 'same => n,Set(EXPORT(${FROM_CHAN},M_DIALSTATUS)=ANSWER)' . PHP_EOL . "\t"
            . 'same => n,Gosub(set-answer-mark,s,1(ANSWER_HARD,1))' . PHP_EOL . "\t"
            . 'same => n,return' . PHP_EOL
            . 'exten => _[hit],1,Hangup()' . PHP_EOL
            . self::generateSetAnswerMark();
    }

    /**
     * Generates [set-answer-mark]. ARG1 is the mark name, ARG2 its value (empty clears it).
     *
     * Marks whether the calling channel FROM_CHAN was answered for good (ANSWER_HARD: a person,
     * voicemail, a conference) or only by a queue playing music on hold (ANSWER_SOFT). The mark
     * lands where lua event_dial_answer() puts M_DIALSTATUS as well: on FROM_CHAN, on its master
     * channel and on the master channel of this one, so [interception-bridge] finds it on the
     * intercepted channel whichever channel of the call is the master.
     *
     * @return string The generated context.
     */
    private static function generateSetAnswerMark(): string
    {
        return '[set-answer-mark]' . PHP_EOL
            . 'exten => s,1,ExecIf($["${CHANNEL_EXISTS(${FROM_CHAN})}" == "1"]'
            . '?Set(EXPORT(${FROM_CHAN},MASTER_CHANNEL(M_${ARG1}))=${ARG2}))' . PHP_EOL . "\t"
            . 'same => n,ExecIf($["${CHANNEL_EXISTS(${FROM_CHAN})}" == "1"]'
            . '?Set(EXPORT(${FROM_CHAN},M_${ARG1})=${ARG2}))' . PHP_EOL . "\t"
            . 'same => n,Set(MASTER_CHANNEL(M_${ARG1})=${ARG2})' . PHP_EOL . "\t"
            . 'same => n,Return()' . PHP_EOL . PHP_EOL;
    }

    /**
     * Generate dialplan for additional modules.
     *
     * @return string The generated dialplan
     */
    private function generateAdditionalModulesContext(): string
    {
        $conf = $this->hookModulesMethod(AsteriskConfigInterface::EXTENSION_GEN_CONTEXTS);
        $conf .= "\n";

        return $conf;
    }

    /**
     * Generates the internal forwarding dialplan configuration. [internal-fw]
     *
     * This method assembles the internal forwarding dialplan configuration into a string. It includes
     * various scenarios like cancellation, busy, unavailable channel, no answer, and more.
     *
     * @return string The assembled internal forwarding dialplan configuration.
     */
    private function generateInternalFW(): string
    {
        // Start the internal forwarding context.
        $conf = "[internal-fw]\n";

        // Define behavior for different dial statuses.
        $conf .= 'exten => h,1,ExecIf($["${ISTRANSFER}x" != "x"]?Goto(transfer_dial_hangup,${EXTEN},1))' . "\n";
        $conf .= 'exten => _' . $this->extensionPattern . ',1,NoOp(DIALSTATUS - ${DIALSTATUS})' . "\n\t";

        // CANCEL - The call was cancelled, for example *0, no need to look for the recipient further.
        $conf .= 'same => n,ExecIf($["${DIALSTATUS}" == "CANCEL"]?Hangup())' . "\n\t";

        // BUSY - The line is busy. For example, the subscriber has ended the call or is on DND.
        $conf .= 'same => n,ExecIf($["${DIALSTATUS}" == "BUSY"]?Set(dstatus=FW_BUSY))' . "\n\t";

        // CHANUNAVAIL - The channel is unavailable. For example, the phone is not registered or is not responding.
        $conf .= 'same => n,ExecIf($["${DIALSTATUS}" == "CHANUNAVAIL"]?Set(dstatus=FW_UNAV))' . "\n\t";

        // NOANSWER - No response within the timeout period.
        $conf .= 'same => n,ExecIf($["${dstatus}x" == "x"]?Set(dstatus=FW))' . "\n\t";

        // Set forwarding status and handle forwarding if set.
        // Forwarding targets are baked into the dialplan [globals] section
        // (FW_/FW_BUSY_/FW_UNAV_/FW_TIME_ prefixes) by ExtensionsConf, so no
        // astdb lookup is needed. Nested expansion resolves ${FW_UNAV_60} etc.
        $conf .= 'same => n,Set(fw=${${dstatus}_${EXTEN}})' . "\n\t";
        $conf .= 'same => n,ExecIf($["${fw}x" != "x"]?Set(__pt1c_UNIQUEID=${UNDEFINED})' . "\n\t";
        // Store the forwarding source extension for modules to use (e.g., for CallerID selection)
        $conf .= 'same => n,ExecIf($["${fw}x" != "x"]?Set(__FW_SOURCE_PEER=${EXTEN}))' . "\n\t";
        $conf .= 'same => n,ExecIf($["${fw}x" != "x"]?Wait(1))' . "\n\t";
        $conf .= 'same => n,ExecIf($["${fw}x" != "x"]?Goto(internal,${fw},1))' . "\n\t";

        // Handle blind transfer.
        $conf .= 'same => n,ExecIf($["${BLINDTRANSFER}x" != "x"]?AGI(check_redirect.php,${BLINDTRANSFER}))' . "\n\t";

        // Handle busy or hangup.
        $conf .= 'same => n,ExecIf($["${DIALSTATUS}" == "BUSY"]?Busy(2):Hangup())' . "\n\n";

        // Return the assembled internal forwarding dialplan configuration.
        return $conf;
    }

    /**
     * Generates the context for calls forwarded by the phone itself. [internal-redirect]
     *
     * A phone with its own call forwarding answers 302 Moved; app_dial then dials the target as
     * Local/<target>@FORWARD_CONTEXT, set in [dial_create_chan]. The new channel inherits the variables of
     * the dialing channel in [internal-users], not of the forwarding phone:
     * - a plain call: __pt1c_UNIQUEID makes event_dial treat the forward as already counted, so the
     *   forwarded call (answer, duration, recording) never gets its own CDR row. Clear it, as
     *   [internal-fw] does for PBX forwarding, and continue in [all_peers], where the forward used to land;
     * - a transfer: [all_peers] and [internal-users] would both run transfer_dial and open two rows, one
     *   of them never answered. Continue in [internal-transfer] like any transfer. An external number
     *   is not there and continues in [all_peers], whose transfer_dial is skipped by
     *   REDIRECT_SKIP_TRANSFER_DIAL: the route in [outgoing] runs its own. Numbers of [applications]
     *   (dial_app, no transfer_dial) and [internal] keep it. TRANSFERERNAME is not inherited, so
     *   [internal-users] passes it as REDIRECT_TRANSFERERNAME: without it transfer_dial takes the Local
     *   channel as the source and the completed attended transfer gets no row. A blind transfer has no
     *   transferer: REDIRECT_TRANSFER_LEG lets transfer_dial (extensions.lua) take the transferee
     *   behind the Local channel, which is optimized away once the forward target answers.
     *
     * @return string The dialplan context.
     */
    private function generatePhoneRedirect(): string
    {
        $allPeers = ExtensionsConf::ALL_PEERS_CONTEXT;
        $conf = '[' . ExtensionsConf::PHONE_REDIRECT_CONTEXT . "]\n";
        $conf .= 'exten => ' . ExtensionsConf::ALL_EXTENSION
            . ',1,NoOp(--- Forwarded by the phone to ${EXTEN} ---)' . "\n\t";
        // The number comes from the phone and is a part of the name of this Local channel, which other
        // contexts put into $[...]. The name cannot be cleaned, so such a call is hung up.
        $conf .= 'same => n,' . ExtensionsConf::getLocalNameGuard() . "\n\t";
        $conf .= ExtensionsConf::generateCleanNumberGoto('cleanNumber');
        $conf .= 'same => n,GotoIf($["${ISTRANSFER}x" != "x"]?transfer)' . "\n\t";
        $conf .= 'same => n,Set(__pt1c_UNIQUEID=${UNDEFINED})' . "\n\t";
        $conf .= 'same => n,Goto(' . $allPeers . ',${EXTEN},1)' . "\n\t";
        $conf .= 'same => n(transfer),Set(REDIRECT_TRANSFER_LEG=1)' . "\n\t";
        $conf .= 'same => n,ExecIf($["${TRANSFERERNAME}x" == "x"]'
            . '?Set(TRANSFERERNAME=${REDIRECT_TRANSFERERNAME}))' . "\n\t";
        $conf .= 'same => n,GotoIf(${DIALPLAN_EXISTS(internal-transfer,${EXTEN},1)}'
            . '?internal-transfer,${EXTEN},1)' . "\n\t";
        $conf .= 'same => n,ExecIf($[!${DIALPLAN_EXISTS(applications,${EXTEN},1)}'
            . ' && !${DIALPLAN_EXISTS(internal,${EXTEN},1)}]?Set(REDIRECT_SKIP_TRANSFER_DIAL=1))' . "\n\t";
        $conf .= 'same => n,Goto(' . $allPeers . ',${EXTEN},1)' . "\n\n";

        return $conf;
    }

    /**
     * Generates the dialplan configuration for all peers.
     *
     * [all_peers]
     *
     * This method assembles the dialplan configuration for all peers into a string. It includes
     * various scenarios like hangup, channel redirection, call ID setting, channel type checks and more.
     *
     * @return string The assembled dialplan configuration for all peers.
     */
    private function generateAllPeers(): string
    {
        // Start the all peers context.

        $conf = '[' . ExtensionsConf::ALL_PEERS_CONTEXT . "]\n";

        // Include internal hints and handle failed extensions.
        $conf .= 'include => internal-hints' . "\n";
        $conf .= 'exten => failed,1,Hangup()' . "\n";

        // Handle originate source channel if it exists.
        $conf .= 'exten => ' . ExtensionsConf::ALL_EXTENSION . ',1,ExecIf($[ "${ORIGINATE_SRC_CHANNEL}x" != "x" ]?Wait(0.2))' . PHP_EOL . "\t";
        $conf .= 'same => n,ExecIf($[ "${ORIGINATE_SRC_CHANNEL}x" != "x" ]?ChannelRedirect(${ORIGINATE_SRC_CHANNEL},${CONTEXT},${ORIGINATE_DST_EXTEN},1))' . PHP_EOL . "\t";
        $conf .= 'same => n,ExecIf($[ "${ORIGINATE_SRC_CHANNEL}x" != "x" ]?Set(EXPORT(${ORIGINATE_SRC_CHANNEL},__ORIG_CALLID)=${CHANNEL(callid)}))' . PHP_EOL . "\t";
        $conf .= 'same => n,ExecIf($[ "${ORIGINATE_SRC_CHANNEL}x" != "x" ]?Hangup())' . PHP_EOL . "\t";

        // Filter special characters. Only allow digits.
        $conf .= 'same => n,' . ExtensionsConf::getLocalNameGuard() . "\n\t";
        $conf .= ExtensionsConf::generateCleanNumberGoto('cleanNumber');
        $conf .= 'same => n,Set(CALLERID(dnid)=${EXTEN})' . "\n\t";

        // Include additional modules and set up various channel and call parameters.
        $conf .= $this->generateAdditionalModulesAllPeersContext();
        $conf .= 'same => n,Set(__FROM_CHAN=${CHANNEL})' . "\n\t";
        $conf .= 'same => n,Set(__M_CALLID=${CHANNEL(callid)})' . "\n\t";
        $conf .= 'same => n,ExecIf($["${OLD_LINKEDID}x" == "x"]?Set(__OLD_LINKEDID=${CHANNEL(linkedid)}))' . "\n\t";
        $conf .= 'same => n,ExecIf($["${CHANNEL(channeltype)}" != "Local"]?Gosub(set_from_peer,s,1))' . "\n\t";
        $conf .= 'same => n,ExecIf($["${CHANNEL(channeltype)}" == "Local"]?Gosub(set_orign_chan,s,1))' . "\n\t";

        // Set caller ID if not already set.
        // The phone chooses the number in From, so only its filtered copy is used.
        $conf .= 'same => n,Set(cleanCallerId=${FILTER(' . ExtensionsConf::SAFE_NUMBER_CHARS
            . ',${CALLERID(num)})})' . "\n\t";
        $conf .= 'same => n,ExecIf($["${cleanCallerId}x" == "x"]?Set(cleanCallerId=${FROM_PEER}))' . "\n\t";
        $conf .= 'same => n,Set(CALLERID(num)=${cleanCallerId})' . "\n\t";
        $conf .= 'same => n,ExecIf($["${cleanCallerId}x" == "x"]?Set(CALLERID(name)=${FROM_PEER}))' . "\n\t";

        // Set FROM_PEER variable if channel type is Local and FROM_PEER is not set.
        $conf .= 'same => n,ExecIf($["${CHANNEL(channeltype)}" == "Local" && "${FROM_PEER}x" == "x"]?Set(__FROM_PEER=${cleanCallerId}))' . "\n\t";
        $conf .= 'same => n,Set(CHANNEL(hangup_handler_wipe)=hangup_handler,s,1)' . "\n\t";

        // Set hangup handler and go to ISTRANSFER dial extension (see generatePhoneRedirect() for the skip).
        $conf .= 'same => n,GosubIf($["${REDIRECT_SKIP_TRANSFER_DIAL}" != "1"]?${ISTRANSFER}dial,${EXTEN},1)' . "\n\t";

        // Go to custom context if it exists, else go to existing contexts if they exist.
        $conf          .= 'same => n,GosubIf($["${DIALPLAN_EXISTS(${CONTEXT}-custom,${EXTEN},1)}" == "1"]?${CONTEXT}-custom,${EXTEN},1)' . "\n\t";
        $dialplanNames = ['applications', 'internal', 'outgoing'];
        foreach ($dialplanNames as $name) {
            $conf .= 'same => n,GosubIf($["${DIALPLAN_EXISTS(' . $name . ',${EXTEN},1)}" == "1"]?' . $name . ',${EXTEN},1)' . " \n\t";
        }

        // Hangup and handle [hit] extensions.
        $conf .= 'same => n,Hangup()' . " \n";
        $conf .= 'exten => _[hit],1,Hangup()' . " \n";

        // Handle pickup extension if it exists.
        $pickupExtension = self::settingLine(PbxSettings::PBX_FEATURE_PICKUP_EXTEN);
        if (!empty($pickupExtension)) {
            $conf .= 'exten => _' . $pickupExtension . $this->extensionPattern . ',1,Set(PICKUPEER=' . $this->technology . '/${FILTER(0-9,${EXTEN:2})})' . "\n\t";
            // For PJSIP channels: append X-CHAN-ID SIP header to PICKUPEER if present
            // This allows picking up a specific channel when multiple calls ring the same extension
            $conf .= 'same => n,Set(X_CHAN_ID=${FILTER(A-Za-z0-9,${PJSIP_HEADER(read,X-CHAN-ID)})})' . "\n\t";
            $conf .= 'same => n,ExecIf($["${X_CHAN_ID}x" != "x"]?Set(PICKUPEER=${PICKUPEER}-${X_CHAN_ID}))' . "\n\t";
            $conf .= 'same => n,Set(pt1c_dnid=${EXTEN})' . "\n\t";
            // On success PickupChan swaps hangup handlers with the picked-up channel: the
            // surviving (answered) channel gets this one, so its hangup reaches the CDR worker.
            $conf .= 'same => n,Set(CHANNEL(hangup_handler_wipe)=hangup_handler,s,1)' . "\n\t";
            $conf .= 'same => n,PickupChan(${PICKUPEER})' . "\n\t";
            // Reached only when nothing was picked up: drop the handler, there is no call to log.
            $conf .= 'same => n,Set(CHANNEL(hangup_handler_pop)=)' . "\n\t";
            $conf .= 'same => n,Hangup()' . "\n\n";
        }

        // Return the assembled dialplan configuration for all peers.
        return $conf;
    }

    /**
     * Generates a string representation of a configuration for internal use.
     *
     * [internal]
     *
     * This function dynamically creates the configuration for internal calls, additional modules,
     * invalid number handling, hangup conditions, status setting, busy signal handling, and
     * number extension. The resulting configuration string is returned.
     *
     * @return string The generated configuration string.
     */
    private function generateInternal(): string
    {
        // Initialize internal call context
        $conf = "[internal] \n";

        // Generate additional modules internal context
        $conf .= $this->generateAdditionalModulesInternalContext();
        // Handle invalid numbers
        $conf .= 'exten => i,1,NoOp(-- INVALID NUMBER --)' . PHP_EOL . "\t";
        $conf .= 'same => n,Set(DIALSTATUS=INVALID_NUMBER)' . PHP_EOL . "\t";
        $conf .= 'same => n,Playback(privacy-incorrect,noanswer)' . PHP_EOL . "\t";
        $conf .= 'same => n,Hangup()' . PHP_EOL;

        // Handle hangup conditions during transfer
        $conf .= 'exten => h,1,ExecIf($["${ISTRANSFER}x" != "x"]?Goto(transfer_dial_hangup,${EXTEN},1))' . PHP_EOL . PHP_EOL;

        // Handle hangup, busy signals and direct inward dialing to user
        $conf .= 'exten => hangup,1,Set(MASTER_CHANNEL(M_DIALSTATUS)=ANSWER)' . PHP_EOL . "\t";
        $conf .= 'same => n,Hangup()' . PHP_EOL;
        $conf .= 'exten => busy,1,Set(MASTER_CHANNEL(M_DIALSTATUS)=BUSY)' . PHP_EOL . "\t";
        $conf .= 'same => n,Busy(2)' . PHP_EOL;
        $conf .= 'exten => did2user,1,ExecIf($["${FROM_DID}x" != "x" && ${DIALPLAN_EXISTS(internal,${FROM_DID},1)} ]?' .
            'Goto(internal,${FROM_DID},1))' . PHP_EOL . "\t";
        $conf .= 'same => n,Hangup()' . PHP_EOL . PHP_EOL;

        // Define internal incoming call context
        $conf .= "[internal-incoming]" . PHP_EOL;
        $conf .= 'exten => ' . ExtensionsConf::ALL_EXTENSION . ',1,ExecIf($["${MASTER_CHANNEL(M_TIMEOUT)}x" != "x"]?' .
            'Set(TIMEOUT(absolute)=${MASTER_CHANNEL(M_TIMEOUT)}))' . PHP_EOL . "\t";
        $conf .= 'same => n,Set(MASTER_CHANNEL(M_TIMEOUT_CHANNEL)=${CHANNEL})' . PHP_EOL . "\t";
        $conf .= 'same => n,Set(MASTER_CHANNEL(M_TIMEOUT)=${EMPTY_VAR})' . PHP_EOL . "\t";
        $conf .= 'same => n,Goto(internal,${EXTEN},1)' . PHP_EOL;
        $conf .= 'exten => _[hit],1,Hangup()' . PHP_EOL . PHP_EOL;

        // Return the generated configuration string
        return $conf;
    }

    /**
     * Overrides the internal dialplan from additional modules.
     * [internal]
     *
     * This function generates the configuration string by hooking into methods
     * defined in the AsteriskConfigInterface. These methods provide the internal
     * context for additional modules.
     *
     * @return string The generated configuration string.
     */
    private function generateAdditionalModulesInternalContext(): string
    {
        // Initialize configuration string by hooking into modules methods
        $conf = $this->hookModulesMethod(AsteriskConfigInterface::GET_INCLUDE_INTERNAL);
        $conf .= $this->hookModulesMethod(AsteriskConfigInterface::EXTENSION_GEN_INTERNAL);

        // Return the generated configuration string
        return $conf;
    }

    /**
     * Generates the internal users context from additional modules.
     *
     * This function generates the configuration string for internal users
     * by hooking into a method defined in the AsteriskConfigInterface.
     *
     * @return string The generated configuration string.
     */
    private function generateAdditionalModulesInternalUsersContext(): string
    {
        return $this->hookModulesMethod(AsteriskConfigInterface::EXTENSION_GEN_INTERNAL_USERS_PRE_DIAL);
    }


    /**
     * Generates the all peers context from additional modules.
     *
     * This function generates the configuration string for all peers
     * by hooking into a method defined in the AsteriskConfigInterface.
     *
     * @return string The generated configuration string.
     */
    private function generateAdditionalModulesAllPeersContext(): string
    {
        return $this->hookModulesMethod(AsteriskConfigInterface::EXTENSION_GEN_ALL_PEERS_CONTEXT);
    }


    /**
     * Generates a string representation of a configuration for internal users.
     * [internal-users]
     *
     *
     * This function dynamically creates the configuration for internal users, including
     * setting up the channel hangup handler, checking transfer conditions, handling busy status,
     * determining call length, custom dialplan execution, initiating the call, performing
     * redirection, and hangup handling. The resulting configuration string is returned.
     *
     * @return string The generated configuration string.
     */
    private function generateInternalUsers(): string
    {
        // Initialize internal users context
        $conf = "[internal-users] \n";

        // linear_progressive ramp-up: if the calling Queue() set a per-member
        // delay variable Q_TIMEOUT_<EXTEN>, hold this Local channel for that
        // many seconds before dialing the actual SIP endpoint. This lets all
        // members ring through Asterisk's `ringall` strategy in a single
        // attempt, but in a staggered (accumulating) way at the dialplan level
        // — bypassing app_queue's wait_for_answer() penalty-freeze limitation.
        //
        // CRITICAL: this must run on priority 1, BEFORE the hangup_handler is
        // installed below. If a parallel member answers while we're still in
        // Wait(), app_queue tears down our Local channel; running Wait first
        // means the hangup happens before the handler is registered, so no
        // spurious CdrConnector "incoming call" events fire for members that
        // never actually rang.
        // Use `0${VAR}` concatenation: empty → "0", "15" → "015" (parsed as 15
        // by strtoll). Avoids syntax error in `$[]` parser when Q_TIMEOUT_<EXT>
        // is unset on regular (non-queue) extension calls — `${var} > 0` would
        // otherwise produce a bare `> 0` token at parse time.
        $conf .= 'exten => _' . $this->extensionPattern . ',1,ExecIf($[0${Q_TIMEOUT_' . '${EXTEN}} > 0]?Wait(${Q_TIMEOUT_' . '${EXTEN}}))' . " \n\t";
        // Set channel hangup handler and execute other operations
        $conf .= 'same => n,Set(CHANNEL(hangup_handler_wipe)=hangup_handler,s,1)' . " \n\t";
        // A forwarding comes back here on the same channel for its target: whether the extension
        // dialled before was busy, and what [interception-wait] left for it, do not apply to it.
        $conf .= 'same => n,Set(IS_BUSY=${EMPTY_VAR})' . " \n\t";
        $conf .= 'same => n,Set(ICPT_OUTCOME=${EMPTY_VAR})' . " \n\t";
        $conf .= 'same => n,Set(ICPT_CALL=${EMPTY_VAR})' . " \n\t";
        $conf .= 'same => n,ExecIf($["${ISTRANSFER}x" != "x"]?Set(SIPADDHEADER01=${EMPTY_VAR})' . " \n\t";
        $conf .= 'same => n,ExecIf($["${CHANNEL(channeltype)}" == "Local"]?Gosub(set_orign_chan,s,1))' . " \n\t";

        // Execute dial and check for valid peer
        $conf .= 'same => n,Gosub(${ISTRANSFER}dial,${EXTEN},1)' . "\n\t";
        $conf .= 'same => n,ExecIf($["${PJSIP_ENDPOINT(${EXTEN},auth)}x" == "x"]?Goto(internal-num-undefined,${EXTEN},1))' . " \n\t";

        // Generate additional modules internal users context
        $conf .= $this->generateAdditionalModulesInternalUsersContext();
        $busyCheck = '"${DEVICE_STATE(' . $this->technology . '/${EXTEN})}" == "BUSY"';
        if (SIPConf::hasCertificates()) {
            $busyCheck .= ' || "${DEVICE_STATE(' . $this->technology . '/${EXTEN}-WS)}" == "BUSY"'
                . ' || "${DEVICE_STATE(' . $this->technology . '/${EXTEN}-TLS)}" == "BUSY"';
        }
        $conf .= 'same => n,ExecIf($[' . $busyCheck . ']?Set(IS_BUSY=1))' . " \n\t";
        // Busy only because an interception leg of this same call rings the extension: wait for
        // that leg instead of forwarding as busy, see ExtensionsInterception::generateInterceptionWait().
        $conf .= 'same => n,ExecIf($["${IS_BUSY}" == "1" && "${QUEUE_SRC_CHAN}x" == "x" && "${ISTRANSFER}x" == "x"]'
            . '?Gosub(interception-wait,${EXTEN},1))' . " \n\t";
        // Back from the wait the call was not taken away: the channel is not waiting for the leg any
        // more, and a later answer by someone else must not drop the row of this dial on hangup.
        $conf .= 'same => n,Set(ICPT_CALL=${EMPTY_VAR})' . " \n\t";
        $conf .= 'same => n,ExecIf($["${ICPT_OUTCOME}" == "retry" || "${ICPT_OUTCOME}" == "noanswer"]'
            . '?Set(IS_BUSY=${EMPTY_VAR}))' . " \n\t";
        $conf .= 'same => n,ExecIf($["${ICPT_OUTCOME}" == "noanswer"]?Set(DIALSTATUS=NOANSWER))' . " \n\t";
        $conf .= 'same => n,GotoIf($["${ICPT_OUTCOME}" == "noanswer"]?fw_start)' . " \n\t";
        $conf .= 'same => n,ExecIf($["${IS_BUSY}" == "1"]?Set(DIALSTATUS=BUSY))' . " \n\t";
        // A busy extension is never dialled, so dial_create_chan does not name it in the CDR.
        // Safe here: the PJSIP_ENDPOINT() auth check above sent unknown extensions away.
        // [interception-wait] has named it already when it waited.
        $conf .= 'same => n,ExecIf($["${IS_BUSY}" == "1" && "${QUEUE_SRC_CHAN}x" == "x" && "${ISTRANSFER}x" == "x"'
            . ' && "${ICPT_OUTCOME}x" == "x"]?Gosub(dial_dst_name,${EXTEN},1))' . " \n\t";
        $conf .= 'same => n,GotoIf($["${IS_BUSY}" == "1" && "${QUEUE_SRC_CHAN}x" == "x"]?fw_start)' . " \n\t";

        // Determine call length and handle custom dialplan execution
        $conf .= 'same => n,Set(ringlength=${FW_TIME_${EXTEN}})' . " \n\t";
        $conf .= 'same => n,ExecIf($["${ringlength}x" == "x"]?Set(ringlength=600))' . " \n\t";
        // If no forwarding destination is configured, don't apply ring timeout — let the phone ring indefinitely
        $conf .= 'same => n,ExecIf($["${FW_${EXTEN}}x" == "x"]?Set(ringlength=600))' . " \n\t";
        // After waiting for an interception leg, ring only for the time left of the same timeout.
        $conf .= 'same => n,ExecIf($["${ICPT_OUTCOME}" == "retry"]?Set(ringlength=$[${ICPT_DEADLINE} - ${EPOCH}]))'
            . " \n\t";
        $conf .= 'same => n,ExecIf($["${ICPT_OUTCOME}" == "retry" && ${ringlength} < 1]?Set(DIALSTATUS=NOANSWER))'
            . " \n\t";
        $conf .= 'same => n,GotoIf($["${ICPT_OUTCOME}" == "retry" && ${ringlength} < 1]?fw_start)' . " \n\t";
        $conf .= 'same => n,ExecIf($["${QUEUE_SRC_CHAN}x" != "x" && "${ISTRANSFER}x" == "x"]?Set(ringlength=600))' . " \n\t";
        $conf .= 'same => n,ExecIf($["${QUEUE_SRC_CHAN}x" != "x"]?Set(DIAL_QUEUE_OPTIONS=i))' . " \n\t";

        $conf .= 'same => n,GosubIf($["${DIALPLAN_EXISTS(${CONTEXT}-custom,${EXTEN},1)}" == "1"]?${CONTEXT}-custom,${EXTEN},1) ' . " \n\t";

        // Perform dial and handle SIP headers, transfers, and dial status
        $conf .= 'same => n,Gosub(set-dial-contacts,${EXTEN},1)' . " \n\t";
        $conf .= 'same => n,ExecIf($["${FIELDQTY(DST_CONTACT,&)}" != "1"]?Set(__PT1C_SIP_HEADER=${EMPTY_VAR}))' . " \n\t";
        $conf .= 'same => n,ExecIf($["${TRANSFER_OPTIONS}x" == "x" || "${ISTRANSFER}x" != "x"]?Set(TRANSFER_OPTIONS=Tt))' . " \n\t";
        $conf .= 'same => n,Set(__CALLER_AUDIOFORMAT=${CHANNEL(audioreadformat)})' . " \n\t";
        // One level down, for the Local channel of a 302 forward during a transfer, see generatePhoneRedirect().
        $conf .= 'same => n,ExecIf($["${ISTRANSFER}x" != "x"]?Set(_REDIRECT_TRANSFERERNAME=${TRANSFERERNAME}))'
            . " \n\t";
        // b(): the phone's own forwarding (302) continues in PHONE_REDIRECT_CONTEXT, see generatePhoneRedirect().
        $conf .= 'same => n,ExecIf($["${DST_CONTACT}x" != "x"]?Dial(${DST_CONTACT},${ringlength},'
            . '${TRANSFER_OPTIONS}${DIAL_QUEUE_OPTIONS}ekKHhU(${ISTRANSFER}dial_answer)'
            . 'b(dial_create_chan,s,1(' . ExtensionsConf::PHONE_REDIRECT_CONTEXT . '))):Set(DIALSTATUS=CHANUNAVAIL))'
            . " \n\t";
        // Same for an extension without contacts: name it before dial_end closes the row.
        $conf .= 'same => n,ExecIf($["${DST_CONTACT}x" == "x" && "${ISTRANSFER}x" == "x"]'
            . '?Gosub(dial_dst_name,${EXTEN},1))' . " \n\t";
        $conf .= 'same => n,ExecIf($["${DST_CONTACT}x" == "x"]?Gosub(dial_end,${EXTEN},1))' . " \n\t";
        $conf .= 'same => n(fw_start),NoOp()' . " \n\t";
        // Redirection can be disabled for internal with the FW_DISABLE_ATRANSFER / FW_DISABLE_INTERNAL option
        $conf .= 'same => n,ExecIf($["${ATTENDEDTRANSFER}x" != "x" && "${FW_DISABLE_ATRANSFER}" == "1"]?Set(FW_DISABLE=1))' . " \n\t";
        $conf .= 'same => n,ExecIf($["${ISTRANSFER}x" != "x" && "${FW_DISABLE_TRANSFER}" == "1"]?Set(FW_DISABLE=1))' . " \n\t";
        $conf .= 'same => n,ExecIf($["${FW_DISABLE}" == "1" && "${FW_DISABLE_INTERNAL}" == "1"]?Goto(${EXTEN},fw_end))' . " \n\t";
        $conf .= 'same => n,ExecIf($["${FROM_DID}${TO_CHAN}x" == "x" && "${FW_DISABLE_INTERNAL}" == "1"]?Goto(${EXTEN},fw_end))' . " \n\t";
        // QUEUE_SRC_CHAN - set if the call is a server action to an agent in the queue.
        // Checking if call forwarding is needed.
        $conf .= 'same => n,ExecIf($["${DIALSTATUS}" != "ANSWER" && "${QUEUE_SRC_CHAN}x" == "x"]?Goto(internal-fw,${EXTEN},1))' . " \n\t";
        $conf .= 'same => n(fw_end),ExecIf($["${BLINDTRANSFER}x" != "x"]?AGI(check_redirect.php,${BLINDTRANSFER}))' . " \n\t";
        $conf .= 'same => n,Hangup()' . "\n\n";

        // Handle hangup conditions during transfer
        $conf .= 'exten => h,1,ExecIf($["${ISTRANSFER}x" != "x"]?Goto(transfer_dial_hangup,${EXTEN},1))' . "\n\n";

        // Return the generated configuration string
        return $conf;
    }
}
