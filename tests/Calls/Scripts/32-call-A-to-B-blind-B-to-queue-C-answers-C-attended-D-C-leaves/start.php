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
// B blind-transfers A into the ring-all queue; C answers it, so C's channel carries ISTRANSFER.
// C consults D (##) and hangs up while D still rings: the attended transfer is aborted, D never
// answers. C's hangup then finds an answered conversation plus an unanswered consultation leg on
// a non-Local channel: it must not bill an A<->D transfer row from C's hangup time (the ringing
// seconds, with a transfer_* recording that has no audio). Only the two NOANSWER D legs remain.
// The A<->B recording ends at the transfer: Asterisk may drop its last ~1.3 s, see README.
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'bNum', 'disposition' => 'ANSWERED',
    'duration' => '8', 'billsec' => '7', 'fileDuration' => ['4', '6'],
];
// The queue's own row: only its presence is compared.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => 'queueNum', 'disposition' => 'NOANSWER'];
// D's queue leg was cancelled when C answered.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => 'dNum', 'disposition' => 'NOANSWER', 'billsec' => '0'];
// C's conversation with A from the queue answer until C leaves for the consultation.
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'cNum', 'disposition' => 'ANSWERED',
    'billsec' => ['5', '9'], 'fileDuration' => ['4', '9'],
];
// The consultation leg C left unanswered; D's channel is cancelled, nobody talks.
$sampleCDR[] = ['src_num' => 'cNum', 'dst_num' => 'dNum', 'disposition' => 'NOANSWER', 'billsec' => '0'];

TestCallsBase::executeTest($sampleCDR);
