<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2026 Alexey Portnov and Nikolay Beketov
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
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

use MikoPBX\Tests\Calls\Scripts\TestCallsBase;

require_once __DIR__ . '/../TestCallsBase.php';
// A busy extension and an extension without contacts are never dialled, so no dial_create_chan
// names them; the missed call must still carry the employee's name (forum 5297).
// B calls C and talks for 10 s. ~3 s later A calls C: DEVICE_STATE is BUSY, the PBX answers Busy()
// without Dial(). ~2 s later A calls offNum, which has no contacts: CHANUNAVAIL without Dial().
//
// offNum is taken by number, not by the 'offNum' placeholder: the placeholder registers a hung
// phone for the test (TestCallsBase::startHungPhone), which gives offNum a contact.
$peers = TestCallsBase::getIdlePeers();
$offPeers = TestCallsBase::getOffPeers();
if ($offPeers === []) {
    TestCallsBase::printError('Need an offline SIP account (endpoint) without forwarding for offNum.');
    exit(1);
}
$offNum = $offPeers[0];
$sampleCDR = [];
$sampleCDR[] = [
    'src_num' => 'bNum', 'dst_num' => 'cNum', 'disposition' => 'ANSWERED',
    'dst_name' => 'Абонент ' . $peers[2],
    'duration' => '11', 'billsec' => '10', 'fileDuration' => ['9', '10'],
];
// Busy: the hangup still records BUSY, the name event does not close the row.
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => 'cNum', 'disposition' => 'BUSY',
    'src_name' => 'Абонент ' . $peers[0],
    'dst_name' => 'Абонент ' . $peers[2],
    'billsec' => '0', 'fileDuration' => '0',
];
$sampleCDR[] = [
    'src_num' => 'aNum', 'dst_num' => $offNum,
    'dst_name' => 'Абонент ' . $offNum,
    'billsec' => '0', 'fileDuration' => '0',
];

$rules = [
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'bNum'],
    [TestCallsBase::ACTION_WAIT, 3],
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', 'cNum'],
    [TestCallsBase::ACTION_WAIT, 2],
    [TestCallsBase::ACTION_ORIGINATE, 'aNum', $offNum],
];

TestCallsBase::executeTest($sampleCDR, $rules);
