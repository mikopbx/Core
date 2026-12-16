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


// The customer's call waits in a queue: the queue answered it to play music on hold, the agents
// are ringing and nobody talks to the customer yet. A CTI interception rings the employee B for
// this call. B answers and the interception takes the customer out of the queue.
//
// Before, [interception-bridge] dropped the answered leg as soon as the call had
// M_DIALSTATUS=ANSWER, which the queue's own Answer() set. Now a queue waiting for an agent marks
// the call M_ANSWER_SOFT; only the answer of a person blocks the interception (test 49).
//
// The call reaches the queue the way it did on the customer PBX: the IVR dials an extension that
// has no contacts (offNum), and its forwarding on unavailable sends the call to queue 2201.
$offPeers = TestCallsBase::getOffPeers();
if ($offPeers === []) {
    TestCallsBase::printError('Need an offline SIP account (endpoint) without forwarding for offNum.');
    exit(1);
}
$offNum = $offPeers[0];
$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
// The interception leg: the customer's line and B's phone.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'src_name' => 'Тестовый Клиент',
    'dst_num' => 'bNum',
    'dst_name' => 'Абонент ' . $peers[1],
    'disposition' => 'ANSWERED',
    'duration' => [8, 20],
    'billsec' => [8, 20],
    'fileDuration' => [8, 20],
];
// The IVR application the customer called, the queue and the agents' legs, cancelled when the
// call was taken. None of them is recorded: one recording file is expected, the interception.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '10000101', 'billsec' => [2, 9]];
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '2201', 'billsec' => '0'];
foreach ([2, 3] as $peer) {
    $sampleCDR[] = [
        'src_num' => 'aNum',
        'dst_num' => $peers[$peer],
        'dst_name' => 'Абонент ' . $peers[$peer],
        'billsec' => '0',
        'duration' => [1, 6],
    ];
}

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', '10000101'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_INTERCEPTION_ORIGINATE, 'bNum', 'Тестовый Клиент', 'aNum'],
    // The history of the call is finalised after its last channel is gone.
    [TestCallsBase::ACTION_WAIT, 8],
];
TestCallsBase::setPbxGlobal('ICPT_TEST_DST', $offNum);
TestCallsBase::setPbxGlobal("FW_UNAV_$offNum", '2201');
TestCallsBase::executeTest($sampleCDR, $rules, 1);
