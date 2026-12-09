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
// A's phone hands B over to C with a blind REFER on the call with B: no Replaces, no
// consultation. The PBX dials C for B; the call with A ends at the transfer with its recording,
// and the call of B with C gets its own row and recording.
//
// Timeline: B answers at ~2.5 s, the REFER goes at ~5.5 s, C answers at ~7 s and hangs up 12 s
// later.
$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'duration' => '4', 'billsec' => '3', 'fileDuration' => '3',
];
// dst_name stays empty: a transfer leg names its destination in no row, as with ** (test 04).
$sampleCDR[] = [
    'src_num' => 'bNum', 'dst_num' => 'cNum', 'disposition' => 'ANSWERED',
    'src_chan' => 'bNum', 'dst_chan' => 'cNum',
    'src_name' => 'Абонент ' . $peers[1],
    'duration' => '13', 'billsec' => '12', 'fileDuration' => '12',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'bNum'],
];

TestCallsBase::executeTest($sampleCDR, $rules, 0, true);
