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


// As in test 44: an interception leg rings B and the customer's call dials B from the IVR, so
// [internal-users] waits for the leg instead of forwarding the call as busy at once. Here B
// declines the leg. The waiting call then follows the busy forwarding of B: it is not dialled
// again, the call goes to FW_BUSY_B as for any busy extension. On the customer PBX that
// forwarding led to a queue, as it does here (queue 2200, the caller hears ringing).
//
// B has a busy forwarding in the test database, to a mobile number; it is replaced for this
// test only.
$peers = TestCallsBase::getIdlePeers();
$bNum = $peers[1];
$sampleCDR = [];
// The declined interception leg.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'src_name' => 'Тестовый Клиент',
    'dst_num' => 'bNum',
    'disposition' => 'BUSY',
    'duration' => [2, 6],
    'billsec' => '0',
];
// The IVR application the customer called.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '10000101', 'billsec' => '0'];
// The queue the busy forwarding leads to, and its agents, which rang until the customer's line
// timed out: the call was forwarded, not cut off, and B was not dialled again. The row of the
// dial to B leaves the history with the forwarding, as it does for any forwarded call.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '2200', 'billsec' => '0'];
foreach ([2, 3] as $peer) {
    $sampleCDR[] = [
        'src_num' => 'aNum',
        'dst_num' => $peers[$peer],
        'dst_name' => 'Абонент ' . $peers[$peer],
        'disposition' => 'CANCEL',
        'billsec' => '0',
    ];
}

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', '10000101'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_INTERCEPTION_ORIGINATE, 'bNum', 'Тестовый Клиент', 'aNum'],
    // The history of the call is finalised after its last channel is gone.
    [TestCallsBase::ACTION_WAIT, 8],
];
TestCallsBase::setPbxGlobal('ICPT_TEST_DST', $bNum);
TestCallsBase::setPbxGlobal("FW_BUSY_$bNum", '2200');
TestCallsBase::executeTest($sampleCDR, $rules);
