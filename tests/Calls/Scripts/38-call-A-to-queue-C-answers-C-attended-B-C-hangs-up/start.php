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
// A calls the ring-all queue; agent C answers while D rejects. C consults B with ## and hangs up
// while B is on the line: the transfer completes and A talks to B. The transferee is C's queue
// leg (Local/...;2), outside the worker's active channels, so the CEL handler used to return early
// and the row was left to the hangup path. Both calls share one linkedid here.
//
// Timeline: C answers at ~3 s, sends ## at ~5 s, B answers at ~9 s, C hangs up at ~11 s, A hangs
// up at its absolute timeout (21 s): A talks to B for ~9 s.
$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => 'dNum', 'disposition' => 'NOANSWER', 'billsec' => '0'];
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => 'queueNum', 'disposition' => 'NOANSWER'];
$sampleCDR[] = [
// The A<->C recording ends at ##: Asterisk may drop its last ~1.3 s (the transfer prompt).
    'src_num' => 'aNum', 'dst_num' => 'cNum', 'disposition' => 'ANSWERED',
    'duration' => '10', 'billsec' => '8', 'fileDuration' => ['2', '4'],
];
$sampleCDR[] = [
    'src_num' => 'cNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'duration' => '4', 'billsec' => '3', 'fileDuration' => '3',
];
// dst_name stays empty: a consultation dialed with ## names its destination in no row.
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'src_chan' => 'aNum', 'dst_chan' => 'bNum',
    'src_name' => 'Абонент ' . $peers[0],
    'duration' => '9', 'billsec' => '9', 'fileDuration' => '9',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'queueNum'],
];

TestCallsBase::executeTest($sampleCDR, $rules, 0, true);
