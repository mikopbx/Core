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
// A calls the ring-all queue; agent C answers while D rejects. C's phone then calls B and
// transfers A to it with REFER + Replaces. The transferee CEL names is C's queue leg
// (Local/241@...;2), which is not among the worker's active channels: the transfer used to be left
// to the hangup path, which filed the row with the Local leg as src_chan. The row must name A's
// own channel, with the recording of what A and B say.
//
// Timeline: C answers at ~4 s, B at ~6 s, the REFER goes at ~9 s, B hangs up at ~18 s.
$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => 'dNum', 'disposition' => 'NOANSWER', 'billsec' => '0'];
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => 'queueNum', 'disposition' => 'NOANSWER'];
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'cNum', 'disposition' => 'ANSWERED',
    'duration' => '7', 'billsec' => '5', 'fileDuration' => '5',
];
$sampleCDR[] = [
    'src_num' => 'cNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'duration' => '4', 'billsec' => '3', 'fileDuration' => '3',
];
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'src_chan' => 'aNum', 'dst_chan' => 'bNum',
    'src_name' => 'Абонент ' . $peers[0],
    'dst_name' => 'Абонент ' . $peers[1],
    'duration' => '9', 'billsec' => '9', 'fileDuration' => '9',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'queueNum'],
    [TestCallsBase::ACTION_WAIT, 3],
    [TestCallsBase::ACTION_ORIGINATE, 'cNum', 'bNum'],
];

TestCallsBase::executeTest($sampleCDR, $rules, 0, true);
