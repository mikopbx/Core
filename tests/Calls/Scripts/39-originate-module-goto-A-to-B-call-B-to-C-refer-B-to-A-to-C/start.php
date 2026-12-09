<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2026 Alexey Portnov and Nikolay Beketov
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

use MikoPBX\Tests\Calls\Scripts\TestCallsBase;

require_once __DIR__ . '/../TestCallsBase.php';
// A click2call originate (A answers, the PBX dials B) through the after-answer context of a CTI
// module, as on the customer PBX where the operator got a client on the line and then transferred
// it. B's phone then calls C and transfers A to it with REFER + Replaces sent on the call with A.
// A is the caller of the first call and B the caller of the second, so both parties keep their
// side: one aNum->cNum row, with the recording of what they say after the transfer.
//
// Timeline: B answers at ~1.5 s, C at ~7 s, the REFER goes at ~11 s, C hangs up at ~18 s.
$context = 'calls-test-module-goto';
$added = TestCallsBase::addPbxContext($context, [
    'ExecIf($[!${ISNULL(${ORIGINATE_SRC_CHANNEL})}]?ChannelRedirect(${ORIGINATE_SRC_CHANNEL},all_peers,${EXTEN},1))',
    'Hangup()',
]);
register_shutdown_function([TestCallsBase::class, 'removePbxContext'], $context);
if (!$added) {
    exit(1);
}

$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
// Ends at the transfer; its last second may be dropped (see README).
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'duration' => '11', 'billsec' => '10', 'fileDuration' => '10',
];
$sampleCDR[] = [
    'src_num' => 'bNum', 'dst_num' => 'cNum', 'disposition' => 'ANSWERED',
    'duration' => '5', 'billsec' => '3', 'fileDuration' => '3',
];
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'cNum', 'disposition' => 'ANSWERED',
    'src_chan' => 'aNum', 'dst_chan' => 'cNum',
    'src_name' => 'Абонент ' . $peers[0],
    'dst_name' => 'Абонент ' . $peers[2],
    'duration' => '8', 'billsec' => '8', 'fileDuration' => '8',
];

$rules = [
    [TestCallsBase::ACTION_GENERAL_ORIGINATE, 'aNum', 'bNum', $context],
    [TestCallsBase::ACTION_WAIT, 5],
    [TestCallsBase::ACTION_ORIGINATE, 'bNum', 'cNum'],
];

TestCallsBase::executeTest($sampleCDR, $rules, 0, true);
