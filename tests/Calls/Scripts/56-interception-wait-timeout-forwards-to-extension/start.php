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


// As in test 51 the IVR dial of B waits for the interception leg until the ring timeout of B runs
// out, but the forwarding on no answer leads to another extension, C, which answers. The forwarding
// comes back to [internal-users] on the same channel: the outcome of the wait for B must not apply
// to C (C would not even ring), and C's answer must not drop the row of the dial to B as if the
// interception had taken the call.
$peers = TestCallsBase::getIdlePeers();
$bNum = $peers[1];
$cNum = $peers[2];
$sampleCDR = [];
// The customer talks to C, the forwarding target of B: C rang and answered.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'dst_num' => $cNum,
    'dst_name' => 'Абонент ' . $cNum,
    'disposition' => 'ANSWERED',
    'billsec' => [4, 12],
    'fileDuration' => [4, 12],
];
// The IVR application the customer called, answered when C answered.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '10000101', 'disposition' => 'ANSWERED', 'billsec' => [4, 12]];
// The interception leg, dropped by B's phone.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'src_name' => 'Тестовый Клиент',
    'dst_num' => 'bNum',
    'disposition' => 'CHANUNAVAIL',
    'billsec' => '0',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', '10000101'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_INTERCEPTION_ORIGINATE, 'bNum', 'Тестовый Клиент', 'aNum'],
    // The history of the call is finalised after its last channel is gone.
    [TestCallsBase::ACTION_WAIT, 8],
];
TestCallsBase::setPbxGlobal('ICPT_TEST_DST', $bNum);
TestCallsBase::setPbxGlobal("FW_TIME_$bNum", '6');
TestCallsBase::setPbxGlobal("FW_$bNum", $cNum);
TestCallsBase::executeTest($sampleCDR, $rules, 1);
