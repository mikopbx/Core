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
// A click2call originate A -> B; A's phone rings and colleague C takes it with *8A (as test 26),
// so C talks to B. C's phone then calls D and transfers B to it with REFER + Replaces sent on the
// call with B. C is the caller of both calls: B, from the earlier call, keeps its side (dst) and D
// takes the caller side. The row names both parties' own channels and carries the recording.
//
// Timeline: C talks to B from ~6 s, D answers at ~9 s, the REFER goes at ~12 s, D hangs up at ~20 s.
$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
// Ends at the transfer; its last second may be dropped (see README). Its answer follows the *8
// pickup, whose timing varies by a second or so: this row is not what the test is about.
$sampleCDR[] = [
    'src_num' => 'cNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'duration' => ['8', '11'], 'billsec' => ['5', '8'], 'fileDuration' => ['4', '7'],
];
$sampleCDR[] = [
    'src_num' => 'cNum', 'dst_num' => 'dNum', 'disposition' => 'ANSWERED',
    'duration' => '5', 'billsec' => '3', 'fileDuration' => '3',
];
$sampleCDR[] = [
    'src_num' => 'dNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'src_chan' => 'dNum', 'dst_chan' => 'bNum',
    'src_name' => 'Абонент ' . $peers[3],
    'dst_name' => 'Абонент ' . $peers[1],
    'duration' => '8', 'billsec' => '8', 'fileDuration' => '8',
];

$rules = [
    [TestCallsBase::ACTION_GENERAL_ORIGINATE, 'aNum', 'bNum'],
    [TestCallsBase::ACTION_WAIT, 3],
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', '8'],
    [TestCallsBase::ACTION_WAIT, 4],
    [TestCallsBase::ACTION_ORIGINATE, 'cNum', 'dNum'],
];

TestCallsBase::executeTest($sampleCDR, $rules, 0, true);
