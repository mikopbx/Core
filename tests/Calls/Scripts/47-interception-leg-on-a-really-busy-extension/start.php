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


// B is on a call with D when a CTI interception rings B for another call (A's), and A's call dials
// B from the IVR too. B is busy for real: its channel belongs to another call, so [internal-users]
// does not wait for the interception leg and handles B as busy, as in test 43. B's phone declines
// the interception leg at once, and the dial to B from the IVR ends with Busy().
//
// That a live interception leg beside a channel of another call is not waited for either is
// covered by the unit test of lua interception_busy_state().
//
// The originate extension picks the call: bNum = B calls D, dNum = D answers B.
// B has a busy forwarding in the test database (to a mobile number); it is cleared for this test.
$peers = TestCallsBase::getIdlePeers();
$bNum = $peers[1];
$sampleCDR = [];
// B and D keep talking.
$sampleCDR[] = [
    'src_num' => 'bNum',
    'dst_num' => 'dNum',
    'disposition' => 'ANSWERED',
    'duration' => [15, 25],
    'billsec' => [15, 25],
];
// The IVR application the customer called. The row of the dial to B ends with it and leaves
// the history with the busy signal.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '10000101', 'billsec' => '0'];
// The declined interception leg.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'src_name' => 'Тестовый Клиент',
    'dst_num' => 'bNum',
    'disposition' => 'BUSY',
    'billsec' => '0',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'bNum', 'dNum'],
    [TestCallsBase::ACTION_WAIT, 3],
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', '10000101'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_INTERCEPTION_ORIGINATE, 'bNum', 'Тестовый Клиент', 'aNum'],
    // The history of the call is finalised after its last channel is gone.
    [TestCallsBase::ACTION_WAIT, 8],
];
TestCallsBase::setPbxGlobal('ICPT_TEST_DST', $bNum);
TestCallsBase::setPbxGlobal("FW_BUSY_$bNum", '');
TestCallsBase::executeTest($sampleCDR, $rules);
