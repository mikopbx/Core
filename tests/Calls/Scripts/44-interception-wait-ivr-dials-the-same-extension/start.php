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


// A customer call rings at the employee's phone B through a CTI interception leg, and the customer
// dials that same extension B from the IVR meanwhile. The ringing leg makes B BUSY for chan_pjsip,
// so [internal-users] used to send the call to the busy forwarding at once: the interception then
// had nothing to take over, or was dropped when the forwarding announcement answered. The call now
// waits for the leg ([interception-wait]), and B's answer joins the customer and B.
//
// A's line calls the test IVR application of the PBX (see db/updateDb.php): it dials B after 3 s,
// i.e. while the interception leg rings B. B answers 6 s after its phone starts ringing.
//
// The busy forwarding of B leads to queue 2201, which answers a call to play music on hold, as
// the forwarding did on the customer PBX. Without the wait the IVR dial was forwarded there at
// once; the queue answered the call and [interception-bridge] then dropped the leg B answered.
// B has a busy forwarding in the test database, to a mobile number; it is replaced for this test.
$peers = TestCallsBase::getIdlePeers();
$bNum = $peers[1];
$sampleCDR = [
    [
        'src_num' => 'aNum',
        'src_name' => 'Тестовый Клиент',
        'dst_num' => 'bNum',
        'dst_name' => 'Абонент ' . $bNum,
        'disposition' => 'ANSWERED',
        'duration' => [7, 14],
        'billsec' => [7, 14],
        'fileDuration' => [7, 14],
    ],
];
// The IVR application the customer called.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '10000101', 'billsec' => '0'];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', '10000101'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_INTERCEPTION_ORIGINATE, 'bNum', 'Тестовый Клиент', 'aNum'],
    // The history of the call is finalised after its last channel is gone.
    [TestCallsBase::ACTION_WAIT, 8],
];
TestCallsBase::setPbxGlobal('ICPT_TEST_DST', $bNum);
TestCallsBase::setPbxGlobal("FW_BUSY_$bNum", '2201');
TestCallsBase::executeTest($sampleCDR, $rules);
