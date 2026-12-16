<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2023 Alexey Portnov and Nikolay Beketov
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
 * You should have received a copy of the GNU General Public License along with this license.
 */
use MikoPBX\Tests\Calls\Scripts\TestCallsBase;

require_once __DIR__ . '/../TestCallsBase.php';


// As in test 44 an interception leg rings B and the customer's call dials B from the IVR, so
// [internal-users] waits for the leg. The leg is then cancelled before B answers, as the CTI panel
// does: it ends with no result. The waiting call dials B itself for the time left of the ring
// timeout, and B answers that dial: the customer reaches the employee after all.
$peers = TestCallsBase::getIdlePeers();
$bNum = $peers[1];
// The cancelled interception leg.
$sampleCDR = [
    [
        'src_num' => 'aNum',
        'src_name' => 'Тестовый Клиент',
        'dst_num' => 'bNum',
        'disposition' => 'CHANUNAVAIL',
        'duration' => [3, 6],
        'billsec' => '0',
    ],
];
// The customer and B talk: the dial of the IVR reached B. The row belongs to the application the
// customer called and is written on both sides of the Local pair, with one recording.
$conversation = [
    'src_num' => 'aNum',
    'dst_num' => '10000101',
    'dst_name' => 'Абонент ' . $bNum,
    'disposition' => 'ANSWERED',
    'duration' => [15, 22],
    'billsec' => [7, 14],
];
$sampleCDR[] = $conversation;
$sampleCDR[] = $conversation;

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', '10000101'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_INTERCEPTION_ORIGINATE, 'bNum', 'Тестовый Клиент', 'aNum'],
    // The history of the call is finalised after its last channel is gone.
    [TestCallsBase::ACTION_WAIT, 8],
];
TestCallsBase::setPbxGlobal('ICPT_TEST_DST', $bNum);
TestCallsBase::executeTest($sampleCDR, $rules, 1);
