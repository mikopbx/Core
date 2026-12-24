<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2025 Alexey Portnov and Nikolay Beketov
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

use MikoPBX\Common\Handlers\CriticalErrorsHandler;
use MikoPBX\Common\Models\{CustomFiles, PbxSettings};
use MikoPBX\Common\Providers\BeanstalkConnectionModelsProvider;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use MikoPBX\Common\Providers\PBXConfModulesProvider;
use MikoPBX\Core\Asterisk\Configs\AsteriskConfigInterface;
use MikoPBX\Core\Providers\AsteriskConfModulesProvider;
use MikoPBX\Core\System\{BeanstalkClient, SystemMessages};
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ApplyCustomFilesAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadAdviceAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadAllSystemWorkersAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadCloudDescriptionAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadCloudParametersAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadConferenceAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadCrondAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadDialplanAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadDockerNetworkFiltersAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadFail2BanConfAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadFeaturesAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadFirewallAclAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadFirewallAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\RemoveCustomFilesAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadH323Action;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadHepAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadIAXAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadLicenseAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadMOHAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadManagerAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadAriAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadModuleStateAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadModulesConfAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadNTPAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadNatsAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadNetworkAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadNginxAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadNginxConfAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadPBXCoreAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadPHPFPMAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadPJSIPAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadParkingAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadQueuesAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadRTPAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadRecordSavePeriodAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadRecordingSettingsAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadStaticRoutesAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadRestAPIWorkerAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadSSHAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadSentryAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadSyslogDAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadTimezoneAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadVoicemailAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\ReloadWorkerCallEventsAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\RestartPBXCoreAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\Actions\UpdatePasskeysLoginAction;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\ProcessCustomFiles;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\ProcessOtherModels;
use MikoPBX\Core\Workers\Libs\WorkerModelsEvents\ProcessPBXSettings;
use MikoPBX\Modules\Config\SystemConfigInterface;
use Phalcon\Di\Di;
use Pheanstalk\Contract\PheanstalkPublisherInterface;
use RuntimeException;
use Throwable;

/**
 * WorkerModelsEvents.
 *
 * @package MikoPBX\Core\Workers
 */
class WorkerModelsEvents extends WorkerBase
{
    private const int ACTION_TIMEOUT = 30;
    private bool $isProcessing = false; // seconds
    private int $last_change;
    private const string REDIS_PREFIX = 'worker_models_events:';
    private const int REDIS_TTL = 86400; // 24 hours

    // Array of planned reload actions that need to be started
    private array $plannedReloadActions = [];

    // Raised by a reload action (ReloadModuleStateAction) to ask the worker to
    // restart right after that action, before the remaining, module-code-dependent
    // actions run. A module install/update changes the module classes on disk, but
    // this long-lived process keeps the old classes in memory; config generation
    // that pulls module hooks (dialplan/pjsip/...) must therefore run in a process
    // started AFTER the new files landed. Static because actions execute as
    // standalone objects with no reference back to the worker instance.
    public static bool $requestSelfRestart = false;

    // Instance latch: once a self-restart is scheduled, startReload() is a no-op so
    // the not-yet-run backlog stays in Redis and is replayed by the fresh instance.
    private bool $selfRestartPending = false;

    private int $timeout = 5;

    // Array of core conf objects
    private array $arrAsteriskConfObjects;

    // Array of reload actions sorted by its priority
    private array $reloadActions = [];

    private array $otherModelsDependencyTable = [];
    private array $pbxSettingsDependencyTable = [];
    private array $customFilesDependencyTable = [];

    // Models that were modified and need settings refresh before reload
    private array $modifiedModels = [];

    private BeanstalkClient $beanstalkClient;

    /**
     * Get check interval for worker monitoring
     */
    public static function getCheckInterval(): int
    {
        return 5; // Check every 5 seconds
    }

    /**
     * Save worker state to Redis.
     *
     * Called from the shutdown path (handleShutdownSignal), so the single
     * retry matters: without it, losing the shutdown-time write means the
     * queued reload actions are gone on the next restart. This was Sentry
     * issue #27017 under #1022 — `Connection lost` in Redis::set during
     * shutdown. One retry with the short-backoff helper is cheap insurance
     * and survives both a stale-socket case (retry reopens) and a flapping
     * Redis case (retry waits 100 ms).
     */
    private function saveStateToRedis(): void
    {
        try {
            $state = [
                'plannedReloadActions' => $this->plannedReloadActions,
                'modifiedModels' => $this->modifiedModels,
                'last_change' => $this->last_change,
                'timestamp' => time()
            ];

            $workerKey = self::REDIS_PREFIX . self::class . ':' . getmypid();
            $this->withRedisRetry(
                fn() => $this->redis->set($workerKey, $state, self::REDIS_TTL)
            );
        } catch (Throwable $e) {
            CriticalErrorsHandler::handleExceptionWithSyslog($e);
        }
    }
    
    /**
     * Restore worker state from Redis
     */
    private function restoreStateFromRedis(): void
    {
        try {
            // Try to find any previous state from this worker class (regardless of PID).
            // getKeys() filters by plain prefix: a KEYS glob would treat the backslashes of
            // the class name as escapes and match nothing. It returns the keys with the
            // cache prefix, which get()/delete() add again, so strip it here.
            $keys = array_map(
                static fn(string $key) => str_replace(ManagedCacheProvider::CACHE_PREFIX, '', $key),
                $this->redis->getKeys(self::REDIS_PREFIX . self::class . ':')
            );

            if (empty($keys)) {
                return;
            }
            
            // Use the most recent state
            $latestKey = $keys[0];
            $latestTime = 0;
            
            foreach ($keys as $key) {
                $state = $this->redis->get($key);
                if ($state && isset($state['timestamp']) && $state['timestamp'] > $latestTime) {
                    $latestKey = $key;
                    $latestTime = $state['timestamp'];
                }
            }
            
            $state = $this->redis->get($latestKey);
            
            if ($state) {
                $this->plannedReloadActions = $state['plannedReloadActions'] ?? [];
                $this->modifiedModels = $state['modifiedModels'] ?? [];
                $this->last_change = $state['last_change'] ?? time() - $this->timeout;
                // Delete old keys since we've loaded the state. The just-loaded
                // $latestKey is intentionally kept as a crash-recovery fallback:
                // if this process is killed before it re-persists the backlog,
                // the next instance can still restore it. It is overwritten by a
                // fresh (usually empty) state on the next graceful shutdown.
                foreach ($keys as $key) {
                    if ($key !== $latestKey) {
                        $this->redis->delete($key);
                    }
                }
            }
        } catch (Throwable $e) {
            CriticalErrorsHandler::handleExceptionWithSyslog($e);
        }
    }

    /**
     * Invokes an action by publishing a job to the Beanstalk queue.
     *
     * @param string $action The action to invoke.
     * @param array $parameters The parameters for the action.
     * @param int $priority The priority of the job.
     * @param int $delay Seconds before the job becomes visible to the worker.
     * @return void
     */
    public static function invokeAction(
        string $action,
        array $parameters = [],
        int $priority = 0,
        int $delay = PheanstalkPublisherInterface::DEFAULT_DELAY
    ): void {
        $di = Di::getDefault();
        if (!$di) {
            return;
        }
        /** @var BeanstalkClient $queue */
        $queue = $di->getShared(BeanstalkConnectionModelsProvider::SERVICE_NAME);

        // Prepare the job data
        $jobData = json_encode(['source' => BeanstalkConnectionModelsProvider::SOURCE_INVOKE_ACTION, 'action' => $action, 'parameters' => $parameters, 'model' => '']);
        // Publish the job to the Beanstalk queue
        $queue->publish($jobData, self::class, $priority, $delay, 3600);
    }

    /**
     * Starts the model events worker.
     *
     * This method initializes the worker, subscribes to necessary events, and enters a loop waiting for these events.
     * It acts as the main entry point for the worker's lifecycle.
     *
     * @param array $argv The command-line arguments passed to the worker.
     * @return void
     */
    public function start(array $argv): void
    {
        $this->initializeWorker();
        $this->subscribeToEvents();
        $this->waitForEvents();
    }

    /**
     * Initializes the worker by setting up initial state, loading configurations, and preparing dependencies.
     *
     * It sets the last change time, gets shared instances from the DI container, initializes PBX settings and model dependency tables,
     * and sets up priority actions for reload.
     *
     * @return void
     */
    private function initializeWorker(): void
    {
        $this->beanstalkClient = $this->getBeanstalkClient();

        // Resolved once here: the shutdown signal handler must not resolve DI services,
        // and closeRedis() releases this connection on exit.
        $this->redis = $this->di->getShared(ManagedCacheProvider::SERVICE_NAME);

        $this->last_change = time() - $this->timeout;

        // Array of core conf objects
        $this->arrAsteriskConfObjects = $this->di->getShared(AsteriskConfModulesProvider::SERVICE_NAME);

        // Initializes the PBX settings model dependency table.
        $this->pbxSettingsDependencyTable = ProcessPBXSettings::getDependencyTable();

        // Initializes the custom files models dependency table.
        $this->customFilesDependencyTable = ProcessCustomFiles::getDependencyTable();

        // Initializes the models dependency table.
        $this->otherModelsDependencyTable = ProcessOtherModels::getDependencyTable();

        // Initializes the possible reload actions table.
        $this->reloadActions = $this->getReloadActionsWithPriority();

        $this->plannedReloadActions = [];
        $this->modifiedModels = [];

        // Try to restore state from Redis
        $this->restoreStateFromRedis();
    }

    /**
     * Create BeanstalkClient connection
     * @return BeanstalkClient
     */
    private function getBeanstalkClient(): BeanstalkClient
    {
        $di = Di::getDefault();
        if (!$di) {
            throw new RuntimeException("Dependency Injection container is not set.");
        }
        return $di->getShared(BeanstalkConnectionModelsProvider::SERVICE_NAME);
    }

    /**
     * Get priority reload actions
     * @return array
     */
    private function getReloadActionsWithPriority(): array
    {
        return [
            ReloadAllSystemWorkersAction::class,
            ReloadModuleStateAction::class,
            ReloadTimezoneAction::class,
            ReloadSyslogDAction::class,
            ReloadRestAPIWorkerAction::class,
            ApplyCustomFilesAction::class,
            RemoveCustomFilesAction::class,
            ReloadNetworkAction::class,
            ReloadFirewallAction::class,
            ReloadFail2BanConfAction::class,
            ReloadFirewallAclAction::class,
            // Docker/no-iptables IP filtering: syncs firewall:* Redis keys (consumed by the
            // nginx unified-security.lua WEB-deny) and regenerates the Asterisk deny ACLs.
            // Runs on any NetworkFilters change; a no-op on hosts that manage iptables.
            ReloadDockerNetworkFiltersAction::class,
            ReloadSSHAction::class,
            ReloadLicenseAction::class,
            ReloadSentryAction::class,
            ReloadNatsAction::class,
            ReloadNTPAction::class,
            ReloadPHPFPMAction::class,
            ReloadNginxAction::class,
            ReloadNginxConfAction::class,
            ReloadCrondAction::class,
            RestartPBXCoreAction::class,
            ReloadPBXCoreAction::class,
            ReloadModulesConfAction::class,
            ReloadFeaturesAction::class,
            ReloadPJSIPAction::class,
            ReloadRTPAction::class,
            ReloadIAXAction::class,
            ReloadH323Action::class,
            ReloadHepAction::class,
            ReloadDialplanAction::class,
            ReloadParkingAction::class,
            ReloadQueuesAction::class,
            ReloadConferenceAction::class,
            ReloadManagerAction::class,
            ReloadAriAction::class,
            ReloadVoicemailAction::class,
            ReloadMOHAction::class,
            ReloadWorkerCallEventsAction::class,
            ReloadRecordingSettingsAction::class,
            ReloadRecordSavePeriodAction::class,
            ReloadStaticRoutesAction::class,
            ReloadAdviceAction::class,
            ReloadCloudDescriptionAction::class,
            ReloadCloudParametersAction::class,
            UpdatePasskeysLoginAction::class
        ];
    }

    /**
     * Get worker list for immediate reload
     * @return array
     */
    private function getActionsListForImmediateReload(): array
    {
        return [
            ReloadAdviceAction::class,
            ReloadAllSystemWorkersAction::class,
            ReloadModuleStateAction::class,
        ];
    }

    /**
     * Subscribes the worker to relevant Beanstalk queues for processing model changes and handling pings.
     *
     * It ensures that the worker listens for incoming messages related to model changes and system pings,
     * setting up appropriate callbacks for each.
     *
     * @return void
     */
    private function subscribeToEvents(): void
    {
        $this->beanstalkClient->subscribe(self::class, [$this, 'processModelChanges']);
        $this->beanstalkClient->subscribe($this->makePingTubeName(self::class), [$this, 'pingCallBack']);
        $this->beanstalkClient->setTimeoutHandler([$this, 'timeoutHandler']);
        
        // Register signal handlers for graceful shutdown
        $this->registerSignalHandlers();
    }
    
    /**
     * Register signal handlers to save state before shutdown
     */
    private function registerSignalHandlers(): void
    {
        // Handle termination signals
        pcntl_signal(SIGTERM, $this->handleShutdownSignal(...));
        pcntl_signal(SIGINT, $this->handleShutdownSignal(...));
        pcntl_signal(SIGHUP, $this->handleShutdownSignal(...));
    }
    
    /**
     * Signal handler: persist the pending reload backlog and exit.
     *
     * Reload actions are not run here: they load classes and can take long, which is
     * unsafe in an async signal context (WorkerBase, issue #1052). The next instance
     * replays the backlog from Redis in restoreStateFromRedis().
     */
    public function handleShutdownSignal(int $signo): void
    {
        try {
            SystemMessages::sysLogMsg(__METHOD__, "Received signal $signo. Saving state and exiting...", LOG_NOTICE);
            $this->saveStateToRedis();
        } catch (Throwable) {
            // Shutdown must not be blocked by logging or Redis errors
        } finally {
            $this->closeRedis();
        }
        exit(0);
    }

    /**
     * Waits for events in a loop until a restart condition is met.
     *
     * This method keeps the worker in a loop, processing incoming events from the Beanstalk queue.
     * The loop continues until an external condition triggers the need to restart the worker.
     *
     * @return void
     */
    private function waitForEvents(): void
    {
        while ($this->needRestart === false) {
            // Dispatch pending signals
            pcntl_signal_dispatch();
            
            // Wait for events with a short timeout
            $this->beanstalkClient->wait(1);

            $this->startReload();
        }

        // Save state before exit, so a crash inside the actions below loses nothing
        $this->saveStateToRedis();

        // Execute all collected changes before exit
        $this->timeoutHandler();

        // Persist what is left (normally nothing), so the next instance does not replay executed actions
        $this->saveStateToRedis();
    }

    /**
     * Timeout handles
     */
    public function timeoutHandler(): void
    {
        $this->last_change = time() - $this->timeout;
        $this->startReload();
    }

    /**
     * Starts the reload process if there are modified tables.
     *
     * @return void
     */
    private function startReload(): void
    {
        // A self-restart is already scheduled: the module set on disk changed and
        // this long-lived process must exit so a fresh one loads the new code. Do
        // not run any further actions here — the not-yet-run backlog is persisted
        // in Redis and replayed by the new instance with the updated module code.
        if ($this->selfRestartPending) {
            return;
        }
        if ($this->isProcessing) {
            return;
        }
        try {
            $this->isProcessing = true;
            // Check if there aren't any planned reload actions
            if (count($this->plannedReloadActions) === 0) {
                // SystemMessages::sysLogMsg(__METHOD__, "No planed actions for reload", LOG_DEBUG);
                return;
            }

            // Check if enough time has passed since the last change
            $actionsListForImmediateReload = $this->getActionsListForImmediateReload();

            if ((time() - $this->last_change) < $this->timeout ){
                $continueWaiting = true;
                foreach ($this->plannedReloadActions as $actionClassName => $actionParameters) {
                    if (in_array($actionClassName, $actionsListForImmediateReload, true)) {
                        $continueWaiting = false;
                        break;
                    }
                }
                if ($continueWaiting) {
                    SystemMessages::sysLogMsg(__METHOD__, "Wait more time before starting the reload.", LOG_DEBUG);
                    return;
                }
            }

            // Refresh settings for all modified models now — the timeout ensures transaction is committed
            if (!empty($this->modifiedModels)) {
                SystemMessages::sysLogMsg(__METHOD__, "Refreshing settings for deferred models: " . implode(', ', array_keys($this->modifiedModels)), LOG_DEBUG);
            }
            foreach ($this->modifiedModels as $modifiedModel => $_) {
                $this->getNewSettingsForDependentModules($modifiedModel);
            }
            $this->modifiedModels = [];

            // Cleared here so an action executed below (ReloadModuleStateAction) can
            // raise it to request a self-restart when the module set changed on disk.
            self::$requestSelfRestart = false;

            $executedActions = [];
            // Process changes for each method in priority order
            foreach ($this->reloadActions as $actionClassName) {
                // Skip if there is no change for this method
                if (!array_key_exists($actionClassName, $this->plannedReloadActions)) {
                    continue;
                }
                // Call the method if it exists
                try {
                    // Set timeout for action execution
                    set_time_limit(self::ACTION_TIMEOUT);

                    $parameters = $this->plannedReloadActions[$actionClassName]['parameters'];
                    $hashes = array_keys($parameters);
                    SystemMessages::sysLogMsg($actionClassName, "Start action for the next parameters hashes: " . PHP_EOL . json_encode($hashes, JSON_PRETTY_PRINT), LOG_DEBUG);

                    $actionObject = new $actionClassName();
                    $actionObject->execute($parameters);
                    $executedActions[] = $actionClassName;
                } catch (Throwable $exception) {
                    CriticalErrorsHandler::handleExceptionWithSyslog($exception);
                }
                // An action can request a restart before the remaining,
                // module-code-dependent actions run this pass.
                if (self::$requestSelfRestart) {
                    break;
                }
            }
            if (count($executedActions) > 0) {
                SystemMessages::sysLogMsg(__METHOD__, "Reload actions were executed in the next order: " . PHP_EOL . json_encode($executedActions, JSON_PRETTY_PRINT), LOG_DEBUG);
            }

            // A module set change requires this worker to restart so newly installed
            // or updated module classes are loaded from disk. Drop the actions already
            // run this pass, keep the rest as a backlog, persist it and schedule the
            // restart. The fresh instance restores the backlog from Redis and replays
            // it (dialplan/pjsip/...) with the new code.
            if (self::$requestSelfRestart) {
                foreach ($executedActions as $doneAction) {
                    unset($this->plannedReloadActions[$doneAction]);
                }
                self::$requestSelfRestart = false;
                $this->selfRestartPending = true;
                $this->needRestart = true;
                SystemMessages::sysLogMsg(
                    __METHOD__,
                    'Module set changed; restarting WorkerModelsEvents and deferring '
                    . count($this->plannedReloadActions) . ' action(s) to the fresh instance',
                    LOG_NOTICE
                );
                $this->saveStateToRedis();
                return;
            }

            // Send information about models changes to additional modules bulky without any details
            PBXConfModulesProvider::hookModulesMethod(SystemConfigInterface::MODELS_EVENT_NEED_RELOAD, [$this->plannedReloadActions]);

            // Reset the modified tables array
            $this->plannedReloadActions = [];

            // Save empty state to Redis
            $this->saveStateToRedis();
        } finally {
            $this->isProcessing = false;
        }
    }

    /**
     * Processes model changes received from the Beanstalk queue.
     *
     * @param BeanstalkClient $message The message received from the Beanstalk queue.
     * @return void
     */
    public function processModelChanges(BeanstalkClient $message): void
    {
        try {
            // Decode the received message
            $receivedMessage = json_decode($message->getBody(), true, 512, JSON_THROW_ON_ERROR);

            // Check the source of the message and perform actions accordingly
            if (
                $receivedMessage['source'] === BeanstalkConnectionModelsProvider::SOURCE_INVOKE_ACTION
                && in_array($receivedMessage['action'], $this->reloadActions)
            ) {
                // Store the modified table and its parameters
                $this->planReloadAction($receivedMessage['action'], $receivedMessage['parameters']);
            } elseif ($receivedMessage['source'] === BeanstalkConnectionModelsProvider::SOURCE_MODELS_CHANGED) {
                // Fill the modified tables array with the changes from the received message
                $this->fillModifiedTables($receivedMessage);
            }

            // Start the reload process if there are modified tables
            $this->startReload();

            if (!$receivedMessage) {
                return;
            }

            // Send information about model changes to additional modules with changed data details
            PBXConfModulesProvider::hookModulesMethod(SystemConfigInterface::MODELS_EVENT_CHANGE_DATA, [$receivedMessage]);
        } catch (Throwable $exception) {
            $this->needRestart = true;
            CriticalErrorsHandler::handleExceptionWithSyslog($exception);
        }
    }

    /**
     * Add new reload action with parameters to the planned reload actions array.
     *
     * @param string $action The name of the action to be executed.
     * @param array $parameters The parameters to be passed to the action.
     * @return void
     */
    private function planReloadAction(string $action, array $parameters = []): void
    {
        $newHash = $this->createUniqueKeyFromArray($parameters);
        if (!array_key_exists($action, $this->plannedReloadActions)) {
            $this->plannedReloadActions[$action]['parameters'][$newHash] = $parameters;
            SystemMessages::sysLogMsg(__METHOD__, "New reload task $action planned with parameters (hash=$newHash):" . PHP_EOL . json_encode($parameters, JSON_PRETTY_PRINT), LOG_DEBUG);
        } else {
            foreach ($this->plannedReloadActions[$action]['parameters'] as $oldHash => $existParameters) {
                if ($newHash === $oldHash) {
                    return;
                }
                $this->plannedReloadActions[$action]['parameters'][$newHash] = $parameters;
                SystemMessages::sysLogMsg(__METHOD__, "Existing reload task $action received a new parameters (hash=$newHash)" . PHP_EOL . json_encode($parameters, JSON_PRETTY_PRINT), LOG_DEBUG);
            }
        }
        
        // Save state to Redis after planning a new action
        $this->saveStateToRedis();
    }

    private function createUniqueKeyFromArray(array $array): string
    {
        // Convert the array to JSON string
        $json = json_encode($array);

        // Create an MD5 hash of the JSON string
        return md5($json);
    }

    /**
     * Fills the modified tables array with changes based on the received data.
     *
     * @param array $data The data containing the changes.
     * @return void
     */
    private function fillModifiedTables(array $data): void
    {
        $countPlannedActions = count($this->plannedReloadActions);
        $modifiedModel = $data['model'] ?? '';
        if (empty($modifiedModel)) {
            return;
        }

        SystemMessages::sysLogMsg(__METHOD__, "New changes received:" . PHP_EOL . json_encode($data, JSON_PRETTY_PRINT), LOG_DEBUG);

        // Track modified model for deferred settings refresh in startReload()
        // Reading DB here would be too early — the DELETE transaction may not be committed yet
        $this->modifiedModels[$modifiedModel] = true;

        // Plan new reload actions
        $this->planReloadActionsForCustomFiles($modifiedModel, $data);
        $this->planReloadActionsForPbxSettings($modifiedModel, $data);
        $this->planReloadActionsForOtherModels($modifiedModel, $data);

        // Start counting time when the new reload actions were received
        if ($countPlannedActions === 0 && count($this->plannedReloadActions) > 0) {
            $this->last_change = time();
            
            // Save worker state when new actions are received
            $this->saveStateToRedis();
        }
    }

    /**
     * Retrieves new settings for dependent modules based on the called class.
     *
     * @param string $modifiedModel The called class for which to retrieve settings.
     * @return void
     */
    private function getNewSettingsForDependentModules(string $modifiedModel): void
    {
        foreach ($this->arrAsteriskConfObjects as $configClassObj) {
            try {
                $dependencies = call_user_func([$configClassObj, AsteriskConfigInterface::GET_DEPENDENCE_MODELS]);
                // Check if the called class is a dependency and the config class has the GET_SETTINGS method
                if (in_array($modifiedModel, $dependencies, true) && method_exists($configClassObj, AsteriskConfigInterface::GET_SETTINGS)) {
                    // Retrieve the new settings for the config class
                    call_user_func([$configClassObj, AsteriskConfigInterface::GET_SETTINGS]);
                }
            } catch (Throwable $e) {
                CriticalErrorsHandler::handleExceptionWithSyslog($e);
                continue;
            }
        }
    }

    /**
     * Fills the modified tables array based on the custom files data, the called class, and the record ID.
     *
     * @param string $modifiedModel The modified model class (Must be CustomFiles)
     * @param array $modelData Data received during model change.
     * @return void
     */
    private function planReloadActionsForCustomFiles(string $modifiedModel, array $modelData): void
    {
        // Check if the called class is not CustomFiles
        if (CustomFiles::class !== $modifiedModel || empty($modelData['recordId'])) {
            return;
        }

        if ($modelData['action'] === 'afterDelete' && isset($modelData['changedFields']['filepath'])){
            $this->planReloadAction(RemoveCustomFilesAction::class, $modelData['changedFields']);
            return;
        }

        $changedCustomFile = CustomFiles::findFirstById($modelData['recordId']);
        if ($changedCustomFile === null) {
            return;
        }

        // If event came with changed='1' in changedFields, trust it even if DB shows changed='0'
        // This handles race condition where ApplyCustomFilesAction resets changed='0' via SQL
        // before this event is processed
        $eventHasChangedField = in_array('changed', $modelData['changedFields'] ?? [], true);

        if (!$eventHasChangedField && $changedCustomFile->changed !== '1') {
            return;
        }

        foreach ($this->customFilesDependencyTable as $dependencyData) {
            if (isset($dependencyData['filePath']) &&
                    ($dependencyData['filePath'] === '*' || strcasecmp($changedCustomFile->filepath, $dependencyData['filePath']) === 0)) {
                foreach ($dependencyData['actions'] as $action) {
                    $this->planReloadAction($action, $modelData);
                }
            }
        }

        // Note: changed='0' is now reset in ApplyCustomFilesAction AFTER successful file application
        // This prevents race conditions when multiple sequential PATCHes happen quickly
    }

    /**
     * Fills the modified tables array based on the PBX settings data, the called class, and the record ID.
     *
     * @param string $modifiedModel The modified model class (Must be PbxSettings)
     * @param array $modelData Data received during model change.
     * @return void
     */
    private function planReloadActionsForPbxSettings(string $modifiedModel, array $modelData): void
    {
        // Check if the called class is not PbxSettings
        if (PbxSettings::class !== $modifiedModel || empty($modelData['recordId'])) {
            return;
        }

        // Clear cache for PbxSettings
        PbxSettings::clearCache(PbxSettings::class);

        // Find the PbxSettings record
        /** @var PbxSettings $pbxSettings */
        $pbxSettings = PbxSettings::findFirstByKey($modelData['recordId']);
        if ($pbxSettings === null) {
            return;
        }
        $key = $pbxSettings->key;

        // Iterate through the PBX settings dependency table and update the modified tables array
        foreach ($this->pbxSettingsDependencyTable as $data) {
            $additionalConditions = (isset($data['strPosKey']) && str_contains($key, $data['strPosKey']));

            // Check additional conditions and the setting name
            if (!$additionalConditions && !in_array($key, $data['keys'], true)) {
                continue;
            }

            // Update the modified tables array for each function
            foreach ($data['actions'] as $action) {
                $this->planReloadAction($action, $modelData);
            }
        }
    }

    /**
     * Fills the modified tables array based on the models dependency table and the called class.
     *
     * @param string $modifiedModel The called model class.
     * @param array $modelData Data received during model change.
     * @return void
     */
    private function planReloadActionsForOtherModels(string $modifiedModel, array $modelData): void
    {
        foreach ($this->otherModelsDependencyTable as $dependencyData) {
            if (!in_array($modifiedModel, $dependencyData['modelClasses'], true)) {
                continue;
            }
            foreach ($dependencyData['actions'] as $action) {
                $this->planReloadAction($action, $modelData);
            }
        }
    }

    /**
     * Callback for the ping to keep the connection alive.
     *
     * @param BeanstalkClient $message The received message.
     *
     * @return void
     */
    public function pingCallBack(BeanstalkClient $message): void
    {
        try {
            // Reply immediately to keep connection alive
            $message->reply(json_encode($message->getBody() . ':pong'));

            // Then process reload if needed
            if (!$this->isProcessing) {
                $this->startReload();
            }
        } catch (Throwable $e) {
            CriticalErrorsHandler::handleExceptionWithSyslog($e);
        }
    }
}

/**
 * The start point
 */
WorkerModelsEvents::startWorker($argv ?? []);
