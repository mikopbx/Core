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
// B calls A, then C calls A, and A's phone transfers B to C with REFER + Replaces. The two calls
// have different linkedids and A is the callee in both, so neither A row names the target as dst.
// B, from the earlier call, keeps its side (src) and C takes the callee side.
//
// Timeline: A answers B at ~2.5 s and C at ~7.5 s, the REFER goes at ~10.5 s, C hangs up at
// ~18.5 s. The B<->C row starts at the CEL time of the transfer, truncated to the second.
$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
// Ends at the transfer; its last second may be dropped (see README).
$sampleCDR[] = [
    'src_num' => 'bNum', 'dst_num' => 'aNum', 'disposition' => 'ANSWERED',
    'duration' => '9', 'billsec' => '8', 'fileDuration' => ['7', '8'],
];
$sampleCDR[] = [
    'src_num' => 'cNum', 'dst_num' => 'aNum', 'disposition' => 'ANSWERED',
    'duration' => '4', 'billsec' => '3', 'fileDuration' => '3',
];
$sampleCDR[] = [
    'src_num' => 'bNum', 'dst_num' => 'cNum', 'disposition' => 'ANSWERED',
    'src_chan' => 'bNum', 'dst_chan' => 'cNum',
    'src_name' => 'Абонент ' . $peers[1],
    'dst_name' => 'Абонент ' . $peers[2],
    'duration' => '8', 'billsec' => '8', 'fileDuration' => '8',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'bNum'],
    [TestCallsBase::ACTION_WAIT, 4],
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'cNum'],
];

TestCallsBase::executeTest($sampleCDR, $rules, 0, true);
