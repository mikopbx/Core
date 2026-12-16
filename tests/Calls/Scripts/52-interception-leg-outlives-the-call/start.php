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


// A CTI interception rings B for the customer's call, and the customer hangs up before B answers.
// B answers the leg afterwards: the call is gone, [interception-bridge] hangs the leg up. The
// interception attempt is closed with the result of its leg, and no second, empty row of it is
// left (test 55 covers an originate call, whose row leaves the temporary table earlier).
$peers = TestCallsBase::getIdlePeers();
$bNum = $peers[1];
$sampleCDR = [];
// The IVR application the customer called.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '10000101', 'billsec' => '0'];
// The interception attempt: closed with the result of its leg, the employee answered after the
// customer had gone. Nothing was bridged, so the attempt was cancelled.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'src_name' => 'Тестовый Клиент',
    'dst_num' => 'bNum',
    'disposition' => 'CANCEL',
    'duration' => [5, 9],
    'billsec' => '0',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', '10000101'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_INTERCEPTION_ORIGINATE, 'bNum', 'Тестовый Клиент', 'aNum'],
    // The history of the call is finalised after its last channel is gone, and a second row of
    // the attempt, were one inserted, reaches the history a few seconds later.
    [TestCallsBase::ACTION_WAIT, 16],
];
TestCallsBase::setPbxGlobal('ICPT_TEST_DST', $bNum);
TestCallsBase::executeTest($sampleCDR, $rules);
