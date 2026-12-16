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
// [internal-users] waits for the leg. B never answers, and the ring timeout of B runs out: the
// call follows the forwarding on no answer, as for any extension that did not pick up. The
// forwarding leads to queue 2200, where the caller hears ringing; its agents keep ringing.
//
// B has a ring timeout in the test database; it is set to a few seconds for this test only.
$peers = TestCallsBase::getIdlePeers();
$bNum = $peers[1];
$sampleCDR = [];
// The interception leg, dropped by B's phone after the call left.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'src_name' => 'Тестовый Клиент',
    'dst_num' => 'bNum',
    'disposition' => 'CHANUNAVAIL',
    'duration' => [10, 16],
    'billsec' => '0',
];
// The IVR application the customer called, the queue the forwarding on no answer leads to, and
// its agents, which rang until the customer's line timed out.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '10000101', 'billsec' => '0'];
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '2200', 'billsec' => '0'];
foreach ([2, 3] as $peer) {
    $sampleCDR[] = [
        'src_num' => 'aNum',
        'dst_num' => $peers[$peer],
        'dst_name' => 'Абонент ' . $peers[$peer],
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
TestCallsBase::setPbxGlobal("FW_TIME_$bNum", '6');
TestCallsBase::setPbxGlobal("FW_$bNum", '2200');
TestCallsBase::executeTest($sampleCDR, $rules);
