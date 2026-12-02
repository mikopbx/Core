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
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

namespace MikoPBX\Core\Workers;

require_once 'Globals.php';

use MikoPBX\Common\Models\{Extensions, ModelsBase, PbxSettings, RecordingStorage, Users};
use MikoPBX\Core\System\{BeanstalkClient, Directories, SystemMessages, Util};
use MikoPBX\Common\Providers\CDRDatabaseProvider;
use MikoPBX\Common\Providers\DatabaseProviderBase;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use MikoPBX\Core\Workers\Libs\WorkerCdr\{ConversionTaskWriter, RecordingPathPolicy};
use Phalcon\Di\Di;

/**
 * Class WorkerCdr
 *
 * It is a class that extends WorkerBase. It processes and manages
 * call data records (CDR) retrieved from the database, handles system settings,
 * and manages emails related to unanswered calls.
 *
 * @package MikoPBX\Core\Workers
 */
class WorkerCdr extends WorkerBase
{
    // Tube names for Beanstalk queues.
    public const string SELECT_CDR_TUBE = 'select_cdr_tube';
    public const string UPDATE_CDR_TUBE = 'update_cdr_tube';
    public const string DELETE_CDR_TUBE = 'delete_cdr_tube';
    public const string FINALIZE_CDR_TUBE = 'finalize_cdr_tube';
    public const string CLAIM_CDR_TUBE = 'claim_cdr_tube';
    public const string RELEASE_CDR_CLAIM_TUBE = 'release_cdr_claim_tube';

    // Define properties
    private BeanstalkClient $clientQueue;
    private array $internal_numbers = [];
    private array $no_answered_calls = [];
    private string $emailForMissed = '';
    private int $lastCheckCdr = 0;

    /**
     * The main entry point for the worker.
     *
     * @param array $argv The command-line arguments passed to the worker.
     */
    public function start(array $argv): void
    {
        // Recover CDR tables if missing (issue #1000 — crash loop on "no such table: cdr")
        DatabaseProviderBase::ensureCdrTables();

        // Establish connection with Beanstalk queue
        $this->clientQueue = new BeanstalkClient(self::SELECT_CDR_TUBE);
        $this->clientQueue->subscribe($this->makePingTubeName(self::class), [$this, 'pingCallBack']);
        $this->clientQueue->subscribe(self::FINALIZE_CDR_TUBE, [$this, 'finalizeLinkedIdWorker']);

        // Initialize system settings
        $this->initSettings();

        // Process call data records
        while ($this->needRestart === false) {
            if(time() - $this->lastCheckCdr > 5){
                $result = CDRDatabaseProvider::getCdr();
                if (!empty($result)) {
                    $this->updateCdr($result);
                }
                $this->lastCheckCdr = time();
            }
            $this->clientQueue->wait();
        }
    }

    /**
     * Initializes system settings and internal users' data.
     */
    private function initSettings(): void
    {
        // Retrieve system settings
        $this->internal_numbers = [];
        $this->no_answered_calls = [];
        $this->emailForMissed = PbxSettings::getValueByKey(PbxSettings::SYSTEM_EMAIL_FOR_MISSED);

        // Construct parameters for user data query
        $cacheKey = ModelsBase::makeCacheKey(Users::class, 'Workers-WorkerCdr-initSettings');
        $redis = Di::GetDefault()->getShared(ManagedCacheProvider::SERVICE_NAME);
        $results = $redis->get($cacheKey);
        if (empty($results)) {
            // Define parameters for user data query
            $usersClass = Users::class;
            $parameters = [
                'columns' => [
                    'email' => 'email',
                    'language' => 'language',
                    'number' => 'Extensions.number'
                ],
                'joins' => [
                    'Extensions' => [
                        0 => Extensions::class,
                        1 => "Extensions.userid=$usersClass.id",
                        2 => 'Extensions',
                        3 => 'INNER',
                    ],
                ]
            ];

            // Get user data and populate internal_numbers array
            $results = Users::find($parameters);
            $redis->set($cacheKey, $results, 300);
        }

        foreach ($results as $record) {
            if (empty($record->email)) {
                continue;
            }
            $this->internal_numbers[$record->number] = [
                'email' => $record->email,
                'language' => $record->language,
            ];
        }
    }

    /**
     * Updates CDR and processes active call chains and unanswered calls.
     *
     * @param array $result CDR data
     * @throws \Exception
     */
    protected function updateCdr(array $result): void
    {
        // Fetch identifiers for all currently active channels.
        // Active channels are those that are involved in ongoing calls.
        $channels_id = $this->getActiveIdChannels();
        $completedRows = [];

        // Process each Call Detail Record (CDR) from the result set.
        foreach ($result as $row) {

            // If the linked ID for this CDR is present in the active channels,
            // that means this call chain is still ongoing. We will skip processing
            // this CDR for now and will process it in a future iteration when
            // the call has completed.
            if (array_key_exists($row['linkedid'], $channels_id)) {
                continue;
            }
            $completedRows[] = $row;
        }

        $uniqueIds = array_values(array_filter(array_column($completedRows, 'UNIQUEID')));
        $this->processClaimedRows($this->claimCompletedRows([
            'mode' => 'uniqueids',
            'uniqueids' => $uniqueIds,
        ]));
    }

    /**
     * Processes a terminal LINKEDID_END notification without querying AMI.
     */
    public function finalizeLinkedIdWorker(BeanstalkClient $tube): void
    {
        $data = json_decode($tube->getBody(), true);
        $success = is_array($data) && $this->processLinkedIdFinalizationMessage($data);
        $tube->reply(json_encode($success));
    }

    /**
     * @param array<string, mixed> $data
     */
    protected function processLinkedIdFinalizationMessage(array $data): bool
    {
        $linkedId = trim((string)($data['linkedid'] ?? ''));
        $eventTime = trim((string)($data['eventTime'] ?? ''));
        if ($linkedId === '' || $eventTime === '') {
            $this->logTerminalFinalization('Ignoring invalid WorkerCdr LINKEDID_END notification', LOG_WARNING);
            return false;
        }

        $validatedRows = [];
        foreach ($this->claimCompletedRows(['mode' => 'linkedid', 'linkedid' => $linkedId]) as $row) {
            if (!hash_equals($linkedId, (string)($row['linkedid'] ?? ''))) {
                $this->logTerminalFinalization(
                    sprintf('Ignoring mismatched terminal CDR row linkedid=%s expected=%s', $row['linkedid'] ?? '', $linkedId),
                    LOG_WARNING
                );
                continue;
            }
            $validatedRows[] = $row;
        }

        if ($validatedRows !== []) {
            $this->processClaimedRows($validatedRows);
        }

        return true;
    }

    protected function claimCompletedRows(array $request): array
    {
        return CDRDatabaseProvider::claimCdr($request);
    }

    protected function processClaimedRows(array $rows): void
    {
        if ($rows === []) {
            return;
        }
        $token = trim((string)($rows[0]['processing_token'] ?? ''));
        try {
            $this->processCompletedRows($rows);
        } catch (\Throwable $e) {
            CDRDatabaseProvider::releaseCdrClaim($token);
            throw $e;
        }
    }

    protected function logTerminalFinalization(string $message, int $level): void
    {
        SystemMessages::sysLogMsg(__CLASS__, $message, $level);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    protected function loadCompletedRowsForLinkedId(string $linkedId): array
    {
        return CDRDatabaseProvider::getCdr([
            'work_completed<>1 AND endtime<>"" AND linkedid=:linkedid:',
            'bind' => ['linkedid' => $linkedId],
            'miko_tmp_db' => true,
            'limit' => 2000,
        ]);
    }

    /**
     * Calculates and publishes rows already known to belong to completed calls.
     *
     * @param array<int, array<string, mixed>> $result
     */
    protected function processCompletedRows(array $result): void
    {
        // Re-initialize system settings for each batch to use current notification settings.
        $this->initSettings();
        $arr_update_cdr = [];

        foreach ($result as $row) {

            // Calculate timestamps and durations
            $start = strtotime($row['start']);
            $answer = strtotime($row['answer']);
            $end = strtotime($row['endtime']);
            $dialstatus = trim($row['dialstatus']);

            $duration = max(($end - $start), 0);
            $billsec = ($end && $answer) ? ($end - $answer) : 0;

            // Update disposition based on the billable seconds and dial status
            [$disposition, $row] = $this->setDisposition($billsec, $dialstatus, $row);

            // Check the billable seconds and make recording file
            [$row, $billsec] = $this->checkBillsecMakeRecFile($billsec, $row);

            // Prepare the data for updating the CDR.
            $data = [
                'work_completed' => 1,
                'duration' => $duration,
                'billsec' => $billsec,
                'disposition' => $disposition,
                'UNIQUEID' => $row['UNIQUEID'],
                'recordingfile' => $row['recordingfile'],
                'tmp_linked_id' => $row['linkedid'],
                'processing_token' => $row['processing_token'] ?? '',
            ];

            // Add the updated data to the array that will be used to update all CDRs
            $arr_update_cdr[] = $data;

            // Check if the call was not answered and, if so, add it to the list of
            // calls to be notified about.
            $this->checkNoAnswerCall(array_merge($row, $data));
        }

        // Update the statuses of the processed CDRs in the database and publish them
        // to the UPDATE_CDR_TUBE for further processing by other workers.
        $this->setStatusAndPublish($arr_update_cdr);

        // If there are any unanswered calls, notify the respective users by email.
        $this->notifyByEmail();
    }

    /**
     * Fetches all active channels from the Asterisk Manager Interface (AMI).
     *
     * @return array The array of active channels.
     * The array key is the Linkedid of the channel, and the value is an array of channel details.
     * @throws \Exception
     */
    protected function getActiveIdChannels(): array
    {
        // The getAstManager method from the Util class is used to obtain an instance of the Asterisk Manager Interface (AMI).
        // The 'off' argument specifies that we want the AMI instance with events turned off.
        // The GetChannels method of the AMI instance is then used to retrieve all currently active channels.
        return Util::getAstManager('off')->GetChannels(true);
    }

    /**
     * Sets the call disposition status and manages the call's recording file.
     * It defines the call's disposition status based on the billable seconds and dial status.
     * If the disposition is not 'ANSWERED', it removes the call's recording file if it exists.
     * If the disposition is 'ANSWERED' and the recording file does not exist, it retrieves the file from the database.
     *
     * @param int $billsec The billable seconds of the call.
     * @param string $dialstatus The status of the dialed call.
     * @param array $row The array containing the call details.
     *
     * @return array An array consisting of the disposition status and the modified row.
     */
    private function setDisposition(int $billsec, string $dialstatus, array $row): array
    {

        // Set the default disposition to 'NOANSWER'
        $disposition = 'NOANSWER';

        // If the call was answered (billsec > 0), set disposition to 'ANSWERED'
        if ($billsec > 0) {
            $disposition = 'ANSWERED';
        } elseif ('' !== $dialstatus) {
            // If the dialstatus is 'ANSWERED', keep the disposition as is, otherwise set it to dialstatus
            $disposition = ($dialstatus === 'ANSWERED') ? $disposition : $dialstatus;
        }

        // If recordingfile is set but no audio is behind it (neither the converted file nor a
        // source with audio, and no S3 copy), try to retrieve the recording path from another CDR
        // row for this call leg. A path left with nothing behind it is dropped right after.
        if (!empty($row['recordingfile']) && !$this->rowHasRecording((string)$row['recordingfile'])) {
            if (strpos((string)$row['dst_chan'], 'MeetMe:') === 0) {
                // Conference leg: every participant is named after its own UNIQUEID, but only
                // one file is actually written to disk. Pick the sibling whose file really
                // exists (preferring the conference master leg, UNIQUEID rooted at linkedid)
                // so every leg points at that one file instead of a dangling per-leg name the
                // web CDR then hides. Scoped to MeetMe rows so non-conference calls are
                // untouched by this scan.
                $siblings = CDRDatabaseProvider::getCdr([
                    "linkedid='{$row['linkedid']}' AND dst_chan='{$row['dst_chan']}'",
                    'miko_tmp_db' => true
                ]);
                $recordingfile = '';
                foreach ($siblings as $sibling) {
                    $candidate = trim((string)($sibling['recordingfile'] ?? ''));
                    if ($candidate === '') {
                        continue;
                    }
                    $candBase = Util::trimExtensionForFile($candidate);
                    $candExists = file_exists($candidate)
                        || file_exists($candBase . '.wav48')
                        || file_exists($candBase . '.wav16')
                        || file_exists($candBase . '.wav');
                    if (!$candExists) {
                        continue;
                    }
                    // First existing candidate is a valid fallback; prefer the conference master leg.
                    if ($recordingfile === '') {
                        $recordingfile = $candidate;
                    }
                    $uniqueId = (string)($sibling['UNIQUEID'] ?? '');
                    if ($uniqueId === $row['linkedid'] || strpos($uniqueId, $row['linkedid'] . '_') === 0) {
                        $recordingfile = $candidate;
                        break;
                    }
                }
                if (!empty($recordingfile)) {
                    $row['recordingfile'] = $recordingfile;
                }
            } else {
                // Non-conference leg: keep the original single-row recovery verbatim.
                // If the disposition is 'ANSWERED' and the recording file doesn't exist,
                // retrieve it from the database.
                $filter = [
                    "linkedid='{$row['linkedid']}' AND dst_chan='{$row['dst_chan']}'",
                    'limit' => 1,
                    'miko_tmp_db' => true
                ];
                $data = CDRDatabaseProvider::getCdr($filter);
                $recordingfile = $data[0]['recordingfile'] ?? '';
                if (!empty($recordingfile)) {
                    $row['recordingfile'] = $recordingfile;
                }
            }

            // Nothing to recover: the path references a recording that never existed (a phantom
            // transfer row, a MixMonitor that could not attach to a dying channel). Drop it so the
            // conversion worker and ModuleSpeechRecognize do not wait for a file that will not appear.
            if (empty($row['recordingfile']) || !$this->rowHasRecording((string)$row['recordingfile'])) {
                $row['recordingfile'] = '';
            }
        }

        // Return the updated disposition and row
        return array($disposition, $row);
    }

    /**
     * Manages the recording file of a finalized row: publishes a conversion task and points
     * recordingfile at the .webm it will produce. A path with no audio behind it (absent or
     * header-only sources, no S3 copy) is dropped instead: no task, no dangling reference.
     *
     * @param int $billsec The billable seconds of the call.
     * @param array $row The array containing the call details.
     *
     * @return array An array consisting of the modified row and billsec.
     */
    private function checkBillsecMakeRecFile(int $billsec, array $row): array
    {
        if (!empty(trim($row['recordingfile']))) {
            if (!$this->rowHasRecording((string)$row['recordingfile'])) {
                $row['recordingfile'] = '';
                return [$row, $billsec];
            }
            $p_info = pathinfo($row['recordingfile']);

            // Validate filename — empty basename means a bug in MixMonitor call
            if (empty($p_info['filename'])) {
                SystemMessages::sysLogMsg(
                    __CLASS__,
                    sprintf(
                        'Empty recording filename for linkedid=%s, skipping conversion task (path: %s)',
                        $row['linkedid'] ?? 'unknown',
                        $row['recordingfile']
                    ),
                    LOG_WARNING
                );
                $row['recordingfile'] = '';
                return [$row, $billsec];
            }

            // Create JSON task file for WorkerWav2Webm to process
            $monitorDir = Directories::getDir(Directories::AST_MONITOR_DIR);
            $tasksDir = $monitorDir . '/conversion-tasks';

            if (!is_dir($tasksDir)) {
                Util::mwMkdir($tasksDir, true);
            }

            $deleteSourceFiles = PbxSettings::getValueByKey(PbxSettings::PBX_RECORD_DELETE_SOURCE_AFTER_CONVERT);

            $taskData = [
                'linkedid' => $row['linkedid'] ?? '',
                'src_num' => $row['src_num'] ?? '',
                'dst_num' => $row['dst_num'] ?? '',
                'start' => $row['start'] ?? '',
                'duration' => $row['duration'] ?? '',
                'billsec' => $billsec,
                'disposition' => $row['disposition'] ?? '',
                'rec_src_channel' => $row['rec_src_channel'] ?? '',
                'uniqueid' => $row['UNIQUEID'] ?? '',
                'input_path' => $p_info['dirname'] . '/' . $p_info['filename'],
                'delete_source' => $deleteSourceFiles,
                'created_at' => time(),
                'attempts' => 0
            ];

            try {
                ConversionTaskWriter::write($tasksDir, (string)($row['UNIQUEID'] ?? ''), $taskData);
            } catch (\Throwable $e) {
                SystemMessages::sysLogMsg(
                    __CLASS__,
                    'Failed to publish conversion task: ' . $e->getMessage(),
                    LOG_ERR
                );
                // Don't update recordingfile to .webm — the conversion task was not created,
                // so the .webm file will never exist. Keep the original source path in CDR.
                return [$row, $billsec];
            }

            // Update recordingfile path to point to WebM file (supports .wav, .wav16, .wav48)
            $row['recordingfile'] = preg_replace('/\.(wav|wav16|wav48)$/i', '.webm', $row['recordingfile']);
        } else {
            $row['recordingfile'] = '';
        }
        return [$row, $billsec];
    }

    /**
     * Whether the row's recording path has any audio behind it, see RecordingPathPolicy.
     * File sizes and the S3 offload record are read here so the policy itself stays pure.
     */
    private function rowHasRecording(string $path): bool
    {
        return RecordingPathPolicy::hasRecording(
            $path,
            static fn(string $file): int|false => is_file($file) ? filesize($file) : false,
            static function (string $file): bool {
                $storageRecord = RecordingStorage::findByPath($file);
                return $storageRecord !== null && $storageRecord->isInS3();
            }
        );
    }

    /**
     * Checks if the given call was not answered, and if so, records the call details for further processing.
     *
     * @param array $row The details of the call, including call start, end, and answer times, and the source and destination numbers.
     * @return void
     */
    private function checkNoAnswerCall(array $row): void
    {
        if ($row['disposition'] === 'ANSWERED') {
            // If the call was answered, record this fact and stop further processing
            $this->no_answered_calls[$row['linkedid']]['ANSWERED'] = true;
            return;
        }
        $isInternal = false;

        // Check if this is an internal call (i.e., the source number is in the list of internal numbers)
        if ((array_key_exists($row['src_num'], $this->internal_numbers))) {
            $isInternal = true;
        }

        // Resolve destination internal data once (may be empty for external/queue/voicemail destinations)
        $destInternal = $this->internal_numbers[$row['dst_num']] ?? [];

        // Attempt to find the email address associated with the destination number
        $email = $destInternal['email'] ?? '';

        // If no email was found and this is not an internal call, use the default email for missed calls
        if (empty($email) && !$isInternal) {
            $email = $this->emailForMissed;
        }

        // If still no email address is available, stop processing
        if (empty($email)) {
            return;
        }

        // Determine language: destination user → system default
        $language = $destInternal['language'] ?? PbxSettings::getValueByKey(PbxSettings::PBX_LANGUAGE);

        // Record the details of the call for later processing
        $this->no_answered_calls[$row['linkedid']][] = [
            'from_number' => $row['src_num'],
            'from_name' => $row['src_name'] ?? '',
            'to_number' => $row['dst_num'],
            'start' => $row['start'],
            'answer' => $row['answer'],
            'endtime' => $row['endtime'],
            'email' => $email,
            'language' => $language,
            'is_internal' => $isInternal,
            'duration' => $row['duration'],
            'NOANSWER' => true
        ];
    }

    /**
     * Updates the status and publishes the call detail records (CDRs).
     * Removes any answered calls from the list of non-answered calls.
     *
     * @param array $arr_update_cdr The array containing CDRs to be updated.
     *
     * @return void
     */
    private function setStatusAndPublish(array $arr_update_cdr): void
    {
        // Initialize an array to store identifiers for calls that are to be deleted
        $idForDelete = [];

        // Iterate over all the CDRs to be updated
        foreach ($arr_update_cdr as $data) {
            // Extract the linkedId from the data
            $linkedId = $data['tmp_linked_id'];

            // Set the global status of the call to the disposition of the call
            $data['GLOBAL_STATUS'] = $data['disposition'];

            // If the call has been answered
            if (isset($this->no_answered_calls[$linkedId]['ANSWERED'])) {

                // Set the global status of the call to 'ANSWERED'
                $data['GLOBAL_STATUS'] = 'ANSWERED';

                // This call has been answered. Add it to the list of calls to be deleted from the non-answered calls list
                $idForDelete[$linkedId] = true;
            }
            // Remove the temporary linkedId from the data
            unset($data['tmp_linked_id']);

            // Publish the updated CDR to the queue
            $this->clientQueue->publish(json_encode($data), self::UPDATE_CDR_TUBE);
        }

        // Clean up memory by removing answered calls from the non-answered calls list
        foreach ($idForDelete as $linkedId => $data) {
            unset($this->no_answered_calls[$linkedId]);
        }
    }

    /**
     * Notifies the concerned parties via email about the unanswered calls.
     * After processing all the calls, the list of unanswered calls is cleared.
     *
     * @return void
     */
    private function notifyByEmail(): void
    {
        // Iterate over all unanswered calls
        foreach ($this->no_answered_calls as $call) {

            // Publish the call details to a queue for a worker that will send the notification email
            $this->clientQueue->publish(json_encode($call), WorkerNotifyByEmail::class);
        }

        // After all calls have been processed, reset the list of unanswered calls
        $this->no_answered_calls = [];
    }

}

// Start a worker process
WorkerCdr::startWorker($argv ?? []);
