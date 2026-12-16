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


// A click2call originate reaches the customer's phone A and runs the test IVR application of the
// PBX on the originate channel (see db/updateDb.php); a CTI interception rings B for this call.
// The customer hangs up before B answers, and B answers the leg afterwards. The call of an
// originate is a chain of its own: the row of the interception attempt leaves the temporary table
// with it before the leg is over. The attempt is closed with the result of its leg, and no second,
// empty row of it is left.
$peers = TestCallsBase::getIdlePeers();
$bNum = $peers[1];
$sampleCDR = [];
// The interception attempt: its row had left the temporary table with the originate call before
// the leg was over, and is closed with the result of the leg.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'src_name' => 'Тестовый Клиент',
    'dst_num' => 'bNum',
    'disposition' => 'CANCEL',
    'duration' => [8, 12],
    'billsec' => '0',
];
// The IVR dial to B, over with the customer's hangup.
$sampleCDR[] = [
    'src_num' => 'aNum',
    'src_name' => 'Абонент ' . $peers[0],
    'dst_num' => 'bNum',
    'disposition' => 'NOANSWER',
    'duration' => [3, 7],
    'billsec' => '0',
];

$rules = [
    [TestCallsBase::ACTION_GENERAL_ORIGINATE, 'aNum', '955', 'calls-test-ivr-app'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_INTERCEPTION_ORIGINATE, 'bNum', 'Тестовый Клиент', 'aNum'],
    // The history of the call is finalised after its last channel is gone.
    [TestCallsBase::ACTION_WAIT, 8],
];
$loaded = TestCallsBase::addPbxContext('calls-test-ivr-app', ['Goto(internal,10000101,1)']);
register_shutdown_function([TestCallsBase::class, 'removePbxContext'], 'calls-test-ivr-app');
if (!$loaded) {
    exit(1);
}
TestCallsBase::setPbxGlobal('ICPT_TEST_DST', $bNum);
TestCallsBase::executeTest($sampleCDR, $rules);
