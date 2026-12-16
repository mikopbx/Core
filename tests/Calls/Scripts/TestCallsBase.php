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

namespace MikoPBX\Tests\Calls\Scripts;
use MikoPBX\Common\Models\CallDetailRecords;
use MikoPBX\Common\Models\CallDetailRecordsTmp;
use MikoPBX\Common\Models\CallQueueMembers;
use MikoPBX\Common\Models\CallQueues;
use MikoPBX\Common\Models\ExtensionForwardingRights;
use MikoPBX\Common\Models\Sip;
use MikoPBX\Common\Providers\CDRDatabaseProvider;
use MikoPBX\Core\Asterisk\AsteriskManager;
use MikoPBX\Core\System\Directories;
use MikoPBX\Core\System\PBX;
use MikoPBX\Core\System\Processes;
use MikoPBX\Core\System\Storage;
use MikoPBX\Core\System\Util;
use MikoPBX\Tests\Calls\Scripts\Interception\ActiveProviderInterception;

require_once 'Globals.php';
require_once __DIR__ . '/Interception/ActiveProviderInterception.php';

class TestCallsBase {
    public const ACTION_ORIGINATE = 'Originate';
    public const ACTION_GENERAL_ORIGINATE = 'GeneralOriginate';
    public const ACTION_INTERCEPTION_ORIGINATE = 'InterceptionOriginate';
    public const ACTION_WAIT = 'Wait';

    private string $aNum;
    private string $bNum;
    private string $cNum;
    private string $dNum;
    // Ring-all queue with agents C and D, created in the test DB by db/updateDb.php.
    private string $queueNum = '2200';
    private string $offNum;

    private array  $sampleCDR;
    private array  $nonStrictComparison;
    private string $testDirName;

    private AsteriskManager $am;
    private int $countFiles;
    private bool $assertNoRecordingSources = false;
    private array $hungPhonePipes = [];

    public function __construct(){
        $db_data = self::getIdlePeers();
        if(count($db_data) < 3){
            self::printError('Need 3 SIP account (endpoint).');
            exit(1);
        }
        // Отбираем первые учетные записи.
        $this->aNum = $db_data[0];
        $this->bNum = $db_data[1];
        $this->cNum = $db_data[2];
        // A fourth peer is optional: only tests that reference 'dNum' need it.
        $this->dNum = $db_data[3] ?? '';

        $offPeers = self::getOffPeers();
        $this->offNum = $offPeers[0]??'';
        $this->am = new AsteriskManager();
        $this->am->connect('127.0.0.1:5039');
        $this->nonStrictComparison = ['duration', 'billsec', 'fileDuration'];
    }

    /**
     * Возвращает список доступных пиров.
     * @return array
     */
    public static function getIdlePeers():array{
        $am = Util::getAstManager('off');
        $result = $am->getPjSipPeers();
        $db_data = array();
        foreach ($result as $peer){
            if($peer['state']!== 'OK' || ! is_numeric($peer['id'])){
                continue;
            }
            $uAgent = $am->getPjSipPeer($peer['id'])['UserAgent']??'';
            if(empty($uAgent)){
                $uAgent = $am->getPjSipPeer($peer['id'])['UserAgent-0']??'';
            }
            if(getenv('USER_AGENT') !== $uAgent){
                continue;
            }
            $db_data[] = $peer['id'];
        }
        return $db_data;
    }

    /**
     * Returns unreachable peers (PJSIP state != OK).
     * Skips peers that have any forwarding configured (forwarding / forwardingonbusy /
     * forwardingonunavailable). Otherwise test 09 receives an ANSWERED CDR to the
     * redirect target instead of the expected NO_ANSWER on the offline endpoint.
     */
    public static function getOffPeers():array{
        $am = Util::getAstManager('off');
        $result = $am->getPjSipPeers();
        $forwardedExtensions = [];
        $fwdRows = ExtensionForwardingRights::find();
        foreach ($fwdRows as $row){
            if (!empty($row->forwarding) || !empty($row->forwardingonbusy) || !empty($row->forwardingonunavailable)){
                $forwardedExtensions[$row->extension] = true;
            }
        }
        $db_data = array();
        foreach ($result as $peer){
            if($peer['state'] === 'OK' || !is_numeric($peer['id'])){
                continue;
            }
            if(isset($forwardedExtensions[$peer['id']])){
                continue;
            }
            $db_data[] = $peer['id'];
        }
        sort($db_data, SORT_NUMERIC);
        return $db_data;
    }

    /**
     * Вывод информации об ошибке.
     * @param $text
     */
    public static  function printError($text) : void
    {
        file_put_contents('php://stderr', "\033[01;31m-> TEST_ERROR: ".$text."\033[39m \n");
    }

    /**
     * Вывод информации.
     * @param $text
     */
    public static function printInfo($text) : void
    {
        echo "\033[01;32m-> \033[39m$text \n";
    }

    /**
     * Вывод заголовка.
     * @param $text
     */
    public static  function printHeader($text) : void
    {
        echo "\033[01;35m$text\033[39m \n";
    }

    /**
     * Очистка таблиц CDR.
     */
    protected function cleanCdr():void
    {
        self::printInfo('Clearing the CDR table...');
        // Очистка таблиц.
        $rows = CallDetailRecords::find();
        /** @var CallDetailRecords $row */
        foreach ($rows as $row){
            $row->delete();
        }

        $rows = CallDetailRecordsTmp::find();
        /** @var CallDetailRecords $row */
        foreach ($rows as $row){
            $row->delete();
        }
    }

    /**
     * Совершает звонок и ждет его завершения.
     */
    public function originateWait():void{
        $this->actionOriginate($this->aNum, $this->bNum);
        self::printInfo('Wait end call... ');
        while (count($this->am->GetChannels(false))>0){
            sleep(1);
        }
    }

    /**
     * Originate на тестовой станции.
     * @param string $src
     * @param string $dst
     * @return bool
     */
    private function actionOriginate(string $src, string $dst):bool{
        self::printInfo("Start originate... $src to $dst");
        $dirName = getenv('dirName');
        $outgoingDir = "$dirName/logs/spool/outgoing";
        $conf = "Channel: Local/$src@orgn-wait".PHP_EOL.
            "Context: out-to-exten".PHP_EOL.
            "Extension: $dst".PHP_EOL.
            "Priority: 1".PHP_EOL.
            "Setvar: __A_NUM=$this->aNum".PHP_EOL.
            "Setvar: __B_NUM=$this->bNum".PHP_EOL.
            "Setvar: __C_NUM={$this->cNum}".PHP_EOL.
            "Setvar: __D_NUM={$this->dNum}".PHP_EOL.
            "Setvar: __QUEUE_NUM={$this->queueNum}".PHP_EOL.
            "Setvar: __OFF_NUM={$this->offNum}".PHP_EOL;
        $tmpFile     = tempnam('/tmp', 'call');
        file_put_contents($tmpFile,$conf);
        Processes::mwExec("mv $tmpFile $outgoingDir/test.call");
        usleep(500000);
        return true;
    }

    /**
     * Originate на тестовой станции.
     * @param string $src
     * @param string $dst
     * @param string $context
     * @param string $callerName Display name for the originate CallerID (click2call: the name the
     *                           calling user is shown with). Empty keeps the bare number.
     */
    private function actionOriginateGeneral(
        string $src,
        string $dst,
        string $context = 'all_peers',
        string $callerName = ''
    ) {
        self::printInfo("Start originate (general)... $src to $dst via $context");
        $monitorDir = Directories::getDir(Directories::AST_MONITOR_DIR);
        $outgoingDir = dirname($monitorDir) . "/outgoing";
        $callerId = $callerName === '' ? $src : '"' . $callerName . '" <' . $src . '>';
        $conf = "Channel: Local/$src@internal-originate" . PHP_EOL
            . "Context: $context" . PHP_EOL
            . "Extension: $dst" . PHP_EOL
            . "Priority: 1" . PHP_EOL
            . "Callerid: $callerId" . PHP_EOL
            . "Setvar: __pt1c_cid=$dst" . PHP_EOL;

        $tmpFile     = tempnam('/tmp', 'call');
        file_put_contents($tmpFile,$conf);
        Processes::mwExec("mv $tmpFile $outgoingDir/test.call");
        usleep(500000);
    }

    /**
     * Перехват активного звонка провайдера через CTI-originate: Local/<ext>@internal-originate,
     * который после ответа уходит в [interception-bridge]. origCidName несёт имя исходного
     * звонящего (так его передаёт 1С), а AMI CallerID — имя оператора, выполняющего перехват.
     * Имена намеренно разные: строка CDR ноги перехвата обязана взять src_name из origCidName,
     * а не из CallerID, и dst_name — по ответившему добавочному.
     *
     * @param string $targetExt   Добавочный, который перехватывает звонок.
     * @param string $origCidName Имя исходного звонящего (ожидаемый src_name).
     * @param string $providerId  Провайдер, чей канал перехватывается.
     * @param string $callerName  Имя оператора в AMI CallerID (не должно попасть в src_name).
     * @return bool
     */
    private function actionOriginateInterception(
        string $targetExt,
        string $origCidName,
        string $providerId,
        string $callerName
    ): bool {
        self::printInfo("Start interception originate... $providerId channel to $targetExt");
        $am = Util::getAstManager('off');
        // The customer call appears only after the general originate is answered, so poll the
        // tested PBX for its provider channel instead of relying on a fixed wait.
        $selected = null;
        for ($attempt = 0; $attempt < 20; $attempt++) {
            $matches = ActiveProviderInterception::collectChannels($am->GetChannels(), $providerId);
            if ($matches !== []) {
                // A looped provider call leaves several channels; the oldest one is the leg the
                // originate dialed. Any of them exercises the same CDR path, so pick deterministically.
                usort($matches, static fn (array $a, array $b): int => strcmp($a['linkedid'], $b['linkedid']));
                $selected = $matches[0];
                break;
            }
            sleep(1);
        }
        if ($selected === null) {
            self::printError("No active channel found for provider '$providerId'");
            return false;
        }

        $callerNumber = trim((string)$am->GetVar($selected['channel'], 'CALLERID(num)', null, false));
        $request = ActiveProviderInterception::buildOriginateRequest(
            $selected,
            $targetExt,
            $callerNumber,
            $origCidName,
            $callerName
        );
        self::printInfo("Intercept {$selected['channel']} (caller $callerNumber) as {$request['callerId']}");
        $response = $am->Originate(
            $request['channel'],
            $request['exten'],
            $request['context'],
            $request['priority'],
            null,
            null,
            null,
            $request['callerId'],
            $request['variables'],
            null,
            true
        );
        if (($response['Response'] ?? '') !== 'Success') {
            self::printError('Interception originate failed: ' . json_encode($response));
            return false;
        }
        usleep(500000);
        return true;
    }

    /**
     * Запуск теста из скрипта start.php с автоматическим exit code.
     * @param array $sampleCDR
     * @param array|null $rules
     * @param int $countFiles
     * @param bool $assertNoRecordingSources
     */
    public static function executeTest(
        array $sampleCDR,
        ?array $rules = null,
        int $countFiles = 0,
        bool $assertNoRecordingSources = false
    ): void
    {
        $testName = basename(dirname(debug_backtrace()[0]['file']));
        $test = new self();
        $success = $test->runTest(
            $testName,
            $sampleCDR,
            $rules,
            $countFiles,
            $assertNoRecordingSources
        );
        exit($success ? 0 : 1);
    }

    /**
     * Старт работы теста.
     * @param string $testName
     * @param array  $sampleCDR
     * @param ?array  $rules
     * @param int $countFiles
     * @param bool $assertNoRecordingSources
     * @return bool true если тест прошёл успешно
     */
    public function runTest(
        string $testName,
        array $sampleCDR,
        ?array $rules = null,
        int $countFiles = 0,
        bool $assertNoRecordingSources = false
    ): bool{

        self::printHeader('Start test '. $testName .' ...');
        self::printInfo(
            "aNum: $this->aNum, bNum: $this->bNum, cNum: $this->cNum, dNum: $this->dNum, offNum: $this->offNum"
        );
        if ($this->refersTo('dNum', $sampleCDR, $rules ?? []) && !$this->checkDNum()) {
            return false;
        }
        if ($this->refersTo('queueNum', $sampleCDR, $rules ?? []) && !$this->checkQueue()) {
            return false;
        }
        $this->testDirName = $testName;
        $this->sampleCDR   = $sampleCDR;
        $this->countFiles  = $countFiles;
        $this->assertNoRecordingSources = $assertNoRecordingSources;

        $this->cpConfig();
        $this->cleanCdr();

        $this->initSampleCdr();
        $hungPhone = null;
        if ($this->refersTo('offNum', $sampleCDR, $rules ?? [])) {
            $hungPhone = $this->startHungPhone($this->offNum);
            if ($hungPhone === null) {
                return false;
            }
        }
        $started = microtime(true);
        try {
            if(empty($rules)){
                $this->originateWait();
            }else{
                $this->invokeRules($rules);
            }
        } finally {
            if ($hungPhone !== null) {
                $this->stopHungPhone($hungPhone);
            }
        }
        $callsDone = microtime(true);
        $success = $this->checkCdr();
        self::printInfo(sprintf(
            'Timing: calls %.1fs, CDR and recordings %.1fs',
            $callsDone - $started,
            microtime(true) - $callsDone
        ));
        $this->sampleCDR            = [];
        $this->nonStrictComparison  = [];

        if($success){
            self::printInfo("End test - PASSED\n");
        }else{
            self::printError("End test - FAILED\n");
        }
        return $success;
    }

    /**
     * Registers offNum as a phone that no longer answers (hung-phone.php), the way an endpoint
     * that lost its network looks to the PBX until its registration expires: a reachable contact
     * that never responds to INVITE. Without a contact the PBX would not dial it at all, and the
     * attempt would end at once instead of when the caller gives up.
     *
     * @return resource|null The hung phone process, null when it could not register.
     */
    private function startHungPhone(string $extension)
    {
        $secret = (string)(Sip::findFirst(['extension = :ext:', 'bind' => ['ext' => $extension]])->secret ?? '');
        $process = proc_open(
            ['php', __DIR__ . '/hung-phone.php', $extension, $secret],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes
        );
        if (!is_resource($process)) {
            self::printError("Could not register $extension as a hung phone: proc_open failed");
            return null;
        }
        $this->hungPhonePipes = $pipes;
        if (trim((string)fgets($pipes[1])) !== 'READY') {
            $error = trim((string)stream_get_contents($pipes[2]));
            self::printError("Could not register $extension as a hung phone: $error");
            $this->stopHungPhone($process);
            return null;
        }
        // Wait until the PBX shows the contact (state OK = it has a contact URI).
        for ($waited = 0; $waited < 10; $waited++) {
            if (($this->am->getPjSipPeer($extension)['state'] ?? '') === 'OK') {
                break;
            }
            sleep(1);
        }
        self::printInfo("$extension registered as a hung phone (answers OPTIONS, ignores INVITE)");
        return $process;
    }

    /**
     * Unregisters the hung phone: closing its stdin makes it send REGISTER with Expires: 0.
     *
     * @param resource $process
     */
    private function stopHungPhone($process): void
    {
        foreach ($this->hungPhonePipes as $pipe) {
            fclose($pipe);
        }
        $this->hungPhonePipes = [];
        proc_close($process);
    }

    /**
     * Whether the sample or the rules refer to a placeholder (dNum, queueNum).
     */
    private function refersTo(string $placeholder, array $sampleCDR, array $rules): bool
    {
        foreach (array_merge($sampleCDR, $rules) as $row) {
            if (in_array($placeholder, $row, true)) {
                return true;
            }
        }
        return false;
    }

    /**
     * The tests with dNum forward by a phone's own 302 from C to D: a PBX forwarding of C or D would
     * add calls to their mobile numbers (db/updateDb.php clears it for the test DB peers).
     */
    private function checkDNum(): bool
    {
        if ($this->dNum === '') {
            self::printError('Need 4 SIP accounts (endpoint) for dNum.');
            return false;
        }
        foreach ([$this->cNum, $this->dNum] as $extension) {
            $row = ExtensionForwardingRights::findFirst([
                'extension = :ext:',
                'bind' => ['ext' => $extension],
            ]);
            if ($row !== null
                && (!empty($row->forwarding) || !empty($row->forwardingonbusy) || !empty($row->forwardingonunavailable))
            ) {
                self::printError("Extension $extension must have no PBX forwarding for this test.");
                return false;
            }
        }
        return true;
    }

    /**
     * The queue tests expect C and D to be the only agents of the test queue.
     */
    private function checkQueue(): bool
    {
        if (!$this->checkDNum()) {
            return false;
        }
        $queue = CallQueues::findFirst(['extension = :ext:', 'bind' => ['ext' => $this->queueNum]]);
        $agents = [];
        if ($queue !== null) {
            foreach (CallQueueMembers::find(['queue = :q:', 'bind' => ['q' => $queue->uniqid]]) as $member) {
                $agents[] = $member->extension;
            }
        }
        sort($agents);
        $expected = [$this->cNum, $this->dNum];
        sort($expected);
        if ($agents !== $expected) {
            self::printError("Queue {$this->queueNum} must have agents ".implode(',', $expected)
                .', got: '.implode(',', $agents));
            return false;
        }
        return true;
    }

    /**
     * @param $rules
     */
    private function invokeRules($rules):void{
        foreach ($rules as $rule){
            [$action] = $rule;
            $method = "invoke{$action}";
            if (method_exists($this, $method)){
                $this->$method($rule);
            }
        }
        self::printInfo('Wait end call...');
        while (count($this->am->GetChannels(false))>0){
            sleep(1);
        }
    }

    private function invokeOriginate($rule):void{
        [$action, $src, $dst] = $rule;
        if($action !== self::ACTION_ORIGINATE){
            return;
        }
        if(property_exists(self::class, $src)){
            $src = $this->$src;
        }
        if(property_exists(self::class, $dst)){
            $dst = $this->$dst;
        }

        $i=0;
        while ($i<=5){
            $i++;
            if($this->actionOriginate($src, $dst)){
                break;
            }
        }
    }

    /**
     * Originate на основной (тестируемой) АТС.
     * @param array $rule
     * @throws \Exception
     */
    private function invokeGeneralOriginate(array $rule):void{
        [$action, $src, $dst] = $rule;
        if($action !== self::ACTION_GENERAL_ORIGINATE){
            return;
        }
        if(property_exists(self::class, $src)){
            $src = $this->$src;
        }
        if(property_exists(self::class, $dst)){
            $dst = $this->$dst;
        }
        $this->actionOriginateGeneral($src, $dst, $rule[3] ?? 'all_peers', $rule[4] ?? '');
    }

    /**
     * CTI-перехват активного звонка на тестируемой АТС.
     * Правило: [ACTION_INTERCEPTION_ORIGINATE, targetExt, origCidName, channelOwner, callerName],
     * где channelOwner — uniqid провайдера, '*' (любой провайдер) или добавочный, чей канал
     * перехватывается.
     * @param array $rule
     * @throws \Exception
     */
    private function invokeInterceptionOriginate(array $rule): void
    {
        [$action, $targetExt, $origCidName, $channelOwner] = $rule;
        if ($action !== self::ACTION_INTERCEPTION_ORIGINATE) {
            return;
        }
        if (property_exists(self::class, $targetExt)) {
            $targetExt = $this->$targetExt;
        }
        if (property_exists(self::class, $channelOwner)) {
            $channelOwner = $this->$channelOwner;
        }
        $this->actionOriginateInterception($targetExt, $origCidName, $channelOwner, $rule[4] ?? '');
    }

    /**
     * Adds a context to the dialplan of the tested PBX for the duration of a test, e.g. to emulate
     * the after-answer context of a module originate. It lives in memory only: removePbxContext()
     * or the next dialplan reload drops it. Arguments must not contain spaces or double quotes,
     * which the Asterisk CLI would split or strip.
     *
     * @param string $context
     * @param string[] $priorities Applications of extension `_X!`, from priority 1.
     * @return bool false when the PBX did not load every priority.
     */
    public static function addPbxContext(string $context, array $priorities): bool
    {
        $asterisk = Util::which(PBX::PROC_NAME);
        foreach (array_values($priorities) as $index => $app) {
            $priority = $index + 1;
            $command = "dialplan add extension _X!,$priority,$app into $context replace";
            Processes::mwExec("$asterisk -rx " . escapeshellarg($command));
        }
        $out = [];
        Processes::mwExec("$asterisk -rx " . escapeshellarg("dialplan show $context"), $out);
        $expected = count($priorities) . ' priorit';
        if (!str_contains(implode("\n", $out), $expected)) {
            self::printError("PBX context [$context] was not loaded: " . implode(' ', $out));
            return false;
        }
        self::printInfo("PBX context [$context] added");
        return true;
    }

    /**
     * Removes a context added by addPbxContext().
     */
    public static function removePbxContext(string $context): void
    {
        $asterisk = Util::which(PBX::PROC_NAME);
        Processes::mwExec("$asterisk -rx " . escapeshellarg("dialplan remove context $context"));
    }

    /**
     * Sets a global variable of the tested PBX for the duration of a test, e.g. the forwarding
     * FW_BUSY_<ext>, which lives in [globals] of extensions.conf. The value lives in memory only and
     * the next dialplan reload brings back the generated one, which on a shared PBX may be far
     * away: the value the global had before is put back when the test script ends, however it
     * ends (executeTest() leaves by exit(), which skips finally blocks but not shutdown functions).
     * The test stops when the value cannot be set. It must not contain spaces, quotes or a dollar
     * sign.
     */
    public static function setPbxGlobal(string $name, string $value): void
    {
        static $restore = [];
        if (!array_key_exists($name, $restore)) {
            $restore[$name] = self::readPbxGlobal($name);
            register_shutdown_function(static function () use ($name, &$restore): void {
                self::writePbxGlobal($name, $restore[$name]);
            });
        }
        if (!self::writePbxGlobal($name, $value)) {
            exit(1);
        }
    }

    /**
     * The value of a global variable of the tested PBX, empty when it is not set.
     */
    private static function readPbxGlobal(string $name): string
    {
        $asterisk = Util::which(PBX::PROC_NAME);
        $out = [];
        Processes::mwExec("$asterisk -rx " . escapeshellarg("dialplan show globals"), $out);
        foreach ($out as $line) {
            if (str_starts_with(trim($line), "$name=")) {
                return trim(substr(trim($line), strlen($name) + 1));
            }
        }

        return '';
    }

    /**
     * Sets a global variable of the tested PBX and checks it took.
     */
    private static function writePbxGlobal(string $name, string $value): bool
    {
        if (preg_match('/^[A-Za-z0-9_*#+-]*$/', $value) !== 1) {
            self::printError("PBX global $name: unsupported value '$value'");
            return false;
        }
        $asterisk = Util::which(PBX::PROC_NAME);
        $setValue = $value === '' ? '""' : $value;
        Processes::mwExec("$asterisk -rx " . escapeshellarg("dialplan set global $name $setValue"));
        if (self::readPbxGlobal($name) !== $value) {
            self::printError("PBX global $name was not set to '$value'");
            return false;
        }

        return true;
    }

    private function invokeWait($rule):void{
        [$action, $time] = $rule;
        if($action !== self::ACTION_WAIT && !is_numeric($time)){
            return;
        }
        self::printInfo('Waiting : '.$time."s.");
        sleep($time);
    }

    /**
     * Инициализация эталона таблицы CDR.
     */
    private function initSampleCdr():void{
        self::printInfo("Init sample cdr table...");
        foreach ($this->sampleCDR as $index => $row) {
            foreach ($row as $key => $value){
                if(is_string($value) && property_exists(self::class, $value)){
                    $this->sampleCDR[$index][$key] = $this->$value;
                }
            }
        }
    }

    /**
     * Сравнение CDR с эталоном.
     * @return bool true если CDR совпадает с эталоном
     */
    protected function checkCdr(): bool
    {
        $expectedCount = count($this->sampleCDR);
        $filter = [
            'work_completed=1',
            'columns' => '*'
        ];

        // Ожидаем появления нужного количества CDR записей (polling вместо sleep(15))
        $maxWait = 30;
        $rows = [];
        for ($waited = 0; $waited < $maxWait; $waited++) {
            sleep(1);
            $rows = CDRDatabaseProvider::getCdr($filter);
            if (count($rows) >= $expectedCount) {
                break;
            }
            if ($waited % 5 === 4) {
                self::printInfo("Waiting for CDR... got " . count($rows) . " of $expectedCount ($waited" . "s)");
            }
        }

        $success = true;
        if(count($rows) !== $expectedCount){
            self::printError('Call history compromised. Count:'.count($rows).", need: ".$expectedCount);
            self::printCdrRows($rows);
            return false;
        }
        self::printInfo('Create CDR successfully');

        // Wait for WAV→WebM conversion (WorkerWav2Webm runs asynchronously)
        $maxFileWait = 30;
        for ($waited = 0; $waited < $maxFileWait; $waited++) {
            $allFilesReady = true;
            foreach ($rows as $row) {
                if ($row['billsec'] > 0 && !empty($row['recordingfile']) && !self::isRecordingReady($row['recordingfile'])) {
                    $allFilesReady = false;
                    break;
                }
            }
            if ($allFilesReady) {
                break;
            }
            if ($waited % 5 === 4) {
                self::printInfo("Waiting for recording files... ($waited" . "s)");
            }
            sleep(1);
        }

        $checkedIndexes = [];
        $rcFiles = [];
        foreach ($rows as $row){
            $wavFile = Util::trimExtensionForFile($row['recordingfile'].'.wav');
            if(!file_exists($row['recordingfile']) && !file_exists($wavFile)){
                if($row['billsec'] > 0 && $this->countFiles === 0){
                    self::printError("File not found '{$row['recordingfile']}'");
                    $success = false;
                }
            }else{
                $rcFiles[$row['recordingfile']] = 1;
                Processes::mwExec("ffprobe -v error -show_entries format=duration -of csv=p=0 {$row['recordingfile']}", $out);
                $seconds = (int)round((float)implode($out));
                $row['fileDuration'] = (string)$seconds;
                self::printInfo('Rec. file:'.basename($row['recordingfile']).", ffprobe duration: ".implode($out)."s, rounded: ".$row['fileDuration']);
            }
            // A row passes only when a sample not taken by another row matches all its fields.
            $matched = false;
            foreach ($this->sampleCDR as $index => $cdrS){
                if(in_array($index, $checkedIndexes, true)){
                    continue;
                }
                $ok = true;
                foreach ($cdrS as $key => $data){
                    if(in_array($key, $this->nonStrictComparison, true)){
                        $valRow     = (int) $row[$key];
                        if($key === 'fileDuration' && $this->countFiles > 0){
                            $ok = true;
                        }elseif(is_array($data)){
                            // An explicit [min, max] range, e.g. for a recording that ends at a transfer.
                            [$min, $max] = $data;
                            $ok = min($ok, $valRow >= (int)$min && $valRow <= (int)$max);
                        }else{
                            $valSample  = (int) $data;
                            $values = [$valSample, ($valSample-1), ($valSample+1)];
                            $ok = min($ok, in_array($valRow, $values));
                        }
                    } elseif (in_array($key, ['src_chan', 'dst_chan'], true)) {
                        // The sample names the channel's party by number: the row's channel must
                        // be that party's own (PJSIP/111-..., Queue:2200, Local/111@...), not a
                        // Local leg that stands between two other parties.
                        $ok = (bool)preg_match('/(^|\/|:)' . preg_quote($data, '/') . '[-@:]/', $row[$key]);
                    }elseif($row[$key] === $data){
                        $ok = min($ok, true);
                    }else{
                        $ok = false;
                    }
                    if(!$ok){
                        break;
                    }
                }
                if($ok){
                    $checkedIndexes[] = $index;
                    $matched = true;
                    break;
                }
            }
            if(!$matched){
                self::printError("CDR mismatch: ".json_encode($row));
                self::printCdrRows($rows);
                return false;
            }

        }
        // Always shown, so a passed test can be checked against its sample by eye as well.
        self::printCdrRows($rows);
        if($this->countFiles > 0 && count($rcFiles) !== $this->countFiles){
            self::printError("Recording file count mismatch: got ".count($rcFiles).", expected ".$this->countFiles);
            return false;
        }
        if($this->assertNoRecordingSources && !$this->checkNoRecordingSourcesRemain($rows)){
            return false;
        }
        return $success;
    }

    /**
     * Prints the call history in the order of the sample fields, to compare a test with its sample.
     */
    private static function printCdrRows(array $rows): void
    {
        foreach ($rows as $row) {
            $fileDuration = '-';
            if (!empty($row['recordingfile']) && file_exists($row['recordingfile'])) {
                $out = [];
                $file = escapeshellarg($row['recordingfile']);
                Processes::mwExec("ffprobe -v error -show_entries format=duration -of csv=p=0 $file", $out);
                $fileDuration = (string)(int)round((float)implode($out));
            }
            self::printInfo(sprintf(
                'CDR: %s -> %s %s duration=%s billsec=%s fileDuration=%s src_chan=%s dst_chan=%s rec=%s',
                $row['src_num'] ?? '',
                $row['dst_num'] ?? '',
                $row['disposition'] ?? '',
                $row['duration'] ?? '',
                $row['billsec'] ?? '',
                $fileDuration,
                $row['src_chan'] ?? '',
                $row['dst_chan'] ?? '',
                basename((string)($row['recordingfile'] ?? ''))
            ));
        }
    }

    /**
     * Whether WorkerWav2Webm has finished the recording. ffmpeg writes straight into the target
     * file, so it exists (empty, unreadable for ffprobe) while the conversion still runs; the
     * sources are deleted only after the output has been validated.
     */
    private static function isRecordingReady(string $recordingFile): bool
    {
        if (!file_exists($recordingFile)) {
            return false;
        }
        $base = Util::trimExtensionForFile($recordingFile);
        foreach (['', '_in', '_out'] as $suffix) {
            foreach (['wav', 'wav16', 'wav48'] as $ext) {
                if (file_exists("$base$suffix.$ext")) {
                    return false;
                }
            }
        }
        return true;
    }

    /**
     * Checks that WorkerWav2Webm removed the temporary sources for every CDR leg.
     *
     * This detects recordings started for a preliminary leg but never referenced
     * by the final CDR, such as the duplicate MixMonitor previously created on pickup.
     */
    private function checkNoRecordingSourcesRemain(array $rows): bool
    {
        $monitorDir = rtrim(Directories::getDir(Directories::AST_MONITOR_DIR), '/');
        $uniqueIdsByDirectory = [];

        foreach ($rows as $row) {
            $uniqueId = trim((string)($row['UNIQUEID'] ?? ''));
            $startedAt = strtotime((string)($row['start'] ?? ''));
            if ($uniqueId === '' || $startedAt === false) {
                continue;
            }

            $directory = $monitorDir . '/' . date('Y/m/d/H', $startedAt);
            $uniqueIdsByDirectory[$directory][] = str_replace('/', '_', $uniqueId);
        }

        $remainingSources = [];
        for ($waited = 0; $waited < 5; $waited++) {
            $remainingSources = [];
            foreach ($uniqueIdsByDirectory as $directory => $uniqueIds) {
                if (!is_dir($directory)) {
                    continue;
                }

                $iterator = new \FilesystemIterator($directory, \FilesystemIterator::SKIP_DOTS);
                foreach ($iterator as $fileInfo) {
                    if (!$fileInfo->isFile()) {
                        continue;
                    }

                    $fileName = $fileInfo->getFilename();
                    if (!preg_match('/(?:_(?:in|out))?\.(?:wav|wav16|wav48)$/', $fileName)) {
                        continue;
                    }

                    foreach (array_unique($uniqueIds) as $uniqueId) {
                        if (str_starts_with($fileName, $uniqueId)) {
                            $remainingSources[] = $fileInfo->getPathname();
                            break;
                        }
                    }
                }
            }

            if ($remainingSources === []) {
                return true;
            }
            sleep(1);
        }

        self::printError(
            "Temporary recording sources remain after conversion:\n" . implode("\n", $remainingSources)
        );
        return false;
    }

    protected function cpConfig(): void
    {
        $rootDir = dirname(__DIR__);
        $confDir = __DIR__."/{$this->testDirName}/configs";
        $astConf = "{$rootDir}/asterisk/asterisk.conf";

        self::printInfo("Copying configuration files...");
        Processes::mwExec("cp -R {$confDir}/* {$rootDir}/asterisk/");

        $cmdAsterisk = Util::which(PBX::PROC_NAME);
        self::printInfo("Reload dialplan... ");
        Processes::mwExec("{$cmdAsterisk} -C '{$astConf}' -rx 'dialplan reload'");

        // Ожидаем загрузки dialplan (polling вместо sleep(5))
        for ($i = 0; $i < 10; $i++) {
            usleep(500000);
            Processes::mwExec("{$cmdAsterisk} -C '{$astConf}' -rx 'dialplan show orgn-wait'", $out);
            if (!empty($out)) {
                break;
            }
        }
    }
}
