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

// As test 33, but A's phone sends the REFER on the call with C, with Replaces for the call with B.
// The PBX then reports the transfer the other way round (C is the transferee, B the target), yet
// the CDR must be the same as in test 33: B, from the earlier call, keeps its side (dst). The
// joined call keeps the linkedid of the earlier call, not the transferee's: a row filed under C's
// linkedid would be closed at once when that linkedid ends.
//
// Timeline: B answers at ~2.5 s, C at ~7 s, the REFER goes at ~10 s, C hangs up at ~19 s.
$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
// Ends at the transfer; its last second may be dropped (see README).
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'duration' => '9', 'billsec' => '8', 'fileDuration' => ['7', '8'],
];
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'cNum', 'disposition' => 'ANSWERED',
    'duration' => '4', 'billsec' => '3', 'fileDuration' => '3',
];
$sampleCDR[] = [
    'src_num' => 'cNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'src_chan' => 'cNum', 'dst_chan' => 'bNum',
    'src_name' => 'Абонент ' . $peers[2],
    'dst_name' => 'Абонент ' . $peers[1],
    'duration' => '9', 'billsec' => '9', 'fileDuration' => '9',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'bNum'],
    [TestCallsBase::ACTION_WAIT, 4],
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'cNum'],
];

TestCallsBase::executeTest($sampleCDR, $rules, 0, true);
