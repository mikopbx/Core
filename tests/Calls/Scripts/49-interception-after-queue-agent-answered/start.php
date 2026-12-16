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


// As in test 46 the customer's call waits in a queue that answered it for music on hold, and a
// CTI interception rings the employee B for it. Here the agent C answers the queue first. A person
// now talks to the customer: when B answers the leg, [interception-bridge] hangs it up and the
// conversation of the customer with C goes on.
$offPeers = TestCallsBase::getOffPeers();
if ($offPeers === []) {
    TestCallsBase::printError('Need an offline SIP account (endpoint) without forwarding for offNum.');
    exit(1);
}
$offNum = $offPeers[0];
$peers = TestCallsBase::getIdlePeers();
$sampleCDR = [];
// The customer talks to the agent C to the end: the interception leg B answered was hung up and
// left no row.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'dst_num' => $peers[2],
    'dst_name' => 'Абонент ' . $peers[2],
    'disposition' => 'ANSWERED',
    'duration' => [10, 18],
    'billsec' => [10, 18],
    'fileDuration' => [10, 18],
];
// The IVR application the customer called, the queue and the agent D, cancelled when C answered.
// None of them is recorded: one recording file is expected, the conversation with C.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '10000101', 'billsec' => [8, 20]];
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '2201', 'billsec' => '0'];
$sampleCDR[] = [
    'src_num' => 'aNum',
    'dst_num' => $peers[3],
    'dst_name' => 'Абонент ' . $peers[3],
    'billsec' => '0',
    'duration' => [0, 3],
];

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
