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


// The customer's call is answered by voicemail: the IVR dials an extension that has no contacts
// (offNum), and its forwarding on unavailable sends the call to voicemail, which records a
// message. A CTI interception rings the employee B for this call meanwhile. B answers, but the
// call is taken by voicemail already: [interception-bridge] hangs the leg up and the recording
// goes on. The same holds for a conference and for any answer that is not a waiting queue.
$offPeers = TestCallsBase::getOffPeers();
if ($offPeers === []) {
    TestCallsBase::printError('Need an offline SIP account (endpoint) without forwarding for offNum.');
    exit(1);
}
$offNum = $offPeers[0];
$sampleCDR = [];
// The IVR application the customer called.
$sampleCDR[] = ['src_num' => 'aNum', 'dst_num' => '10000101', 'billsec' => '0'];
// Voicemail talked to the customer to the end of the call: the interception leg B answered
// was hung up and left no row. Two rows carry the voicemail leg, on both sides of the Local
// pair the IVR dialled, with one recording between them.
$voicemailRow = [
    'src_num' => 'aNum',
    'dst_num' => 'voicemail',
    'disposition' => 'ANSWERED',
    'duration' => [10, 19],
    'billsec' => [10, 19],
];
$sampleCDR[] = $voicemailRow;
$sampleCDR[] = $voicemailRow;

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', '10000101'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_INTERCEPTION_ORIGINATE, 'bNum', 'Тестовый Клиент', 'aNum'],
    // The history of the call is finalised after its last channel is gone.
    [TestCallsBase::ACTION_WAIT, 8],
];
TestCallsBase::setPbxGlobal('ICPT_TEST_DST', $offNum);
TestCallsBase::setPbxGlobal("FW_UNAV_$offNum", 'voicemail');
TestCallsBase::executeTest($sampleCDR, $rules, 1);
