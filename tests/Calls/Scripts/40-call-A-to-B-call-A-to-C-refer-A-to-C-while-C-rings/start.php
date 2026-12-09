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
// A's phone calls B, then calls C, and sends the REFER for the transfer while C still rings.
// Asterisk joins a confirmed dialog only: the REFER is refused, the call with B goes on and is
// recorded to its end, and the consultation is dropped. Nothing of this call may lose its row or
// its recording.
//
// Timeline: B answers at ~2.5 s, the REFER is refused at ~6 s, B hangs up 12 s after answering.
$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'duration' => '14', 'billsec' => '12', 'fileDuration' => '12',
];
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'cNum', 'disposition' => 'NOANSWER',
    'duration' => '2', 'billsec' => '0', 'fileDuration' => '0',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'bNum'],
    [TestCallsBase::ACTION_WAIT, 4],
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'cNum'],
];

TestCallsBase::executeTest($sampleCDR, $rules, 0, true);
