<?php
/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2023 Alexey Portnov and Nikolay Beketov
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the
 * License, or (at your option) any later version.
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

$sampleCDR = [];
// Blind transfer (**) by B into the ring-all queue, as in the production call mikopbx-1796022243.119:
// the queue runs on A's channel, neither agent answers, and A hangs up at its absolute timeout while
// both still ring. A's hangup then finds two open unanswered legs; they must not be billed as a
// transfer between the agents (no cNum->dNum / dNum->cNum row with a recording that never existed).
// The A<->B recording ends at the transfer: Asterisk may drop its last ~1.3 s (the transfer prompt),
// so its length is 4-6 s, see README.
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'duration' => '8', 'billsec' => '7', 'fileDuration' => ['4', '6'],
];
// The queue's own row: when it ends is not what this test checks, so only its presence is compared.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => 'queueNum', 'disposition' => 'NOANSWER'];
// Both agents ring until A hangs up: unanswered legs of the caller, closed by A's hangup.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => 'cNum', 'disposition' => 'NOANSWER', 'billsec' => '0'];
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => 'dNum', 'disposition' => 'NOANSWER', 'billsec' => '0'];

TestCallsBase::executeTest($sampleCDR);
