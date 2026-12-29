<?php

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2024 Alexey Portnov and Nikolay Beketov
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

namespace MikoPBX\Common\Models;

use MikoPBX\Common\Library\ExtensionsNumberMatcher;
use MikoPBX\Common\Providers\ManagedCacheProvider;
use Phalcon\Di\Di;
use Phalcon\Mvc\Model\Relation;
use Phalcon\Filter\Validation;
use Phalcon\Filter\Validation\Validator\Uniqueness as UniquenessValidator;
use Phalcon\Messages\Message;

/**
 * Class Extensions
 *
 * @property Sip Sip
 * @property Users Users
 * @property ExternalPhones ExternalPhones
 * @property DialplanApplications DialplanApplications
 * @property ConferenceRooms ConferenceRooms
 * @property CallQueues CallQueues
 * @property OutWorkTimes OutWorkTimes
 * @property IvrMenu IvrMenu
 * @property ExtensionForwardingRights ExtensionForwardingRights
 *
 *
 * @method static mixed findFirstByNumber(string|null $number)
 * @method static mixed findByType(string|null $type)
 * @method static mixed findByUserid(int $userid)
 *
 * @package MikoPBX\Common\Models
 */
class Extensions extends ModelsBase
{
    public const string TYPE_DIALPLAN_APPLICATION = 'DIALPLAN APPLICATION';
    public const string TYPE_SIP = 'SIP';
    public const string TYPE_QUEUE = 'QUEUE';
    public const string TYPE_EXTERNAL = 'EXTERNAL';
    public const string TYPE_IVR_MENU = 'IVR MENU';
    public const string TYPE_CONFERENCE = 'CONFERENCE';
    public const string TYPE_MODULES = 'MODULES';
    public const string TYPE_SYSTEM = 'SYSTEM';
    public const string TYPE_PARKING = 'PARKING';

    // Prefixes for unique ID generation
    public const string PREFIX_SIP = 'SIP-PHONE';
    public const string PREFIX_EXTERNAL = 'EXTERNAL';
    public const string PREFIX_EXTENSION = 'EXT';
    public const string PREFIX_DIALPLAN = 'DIALPLAN';
    public const string PREFIX_IVR = 'IVR';
    public const string PREFIX_QUEUE = 'QUEUE';
    public const string PREFIX_CONFERENCE = 'CONFERENCE';
    public const string PREFIX_TRUNK_SIP = 'SIP-TRUNK';
    public const string PREFIX_TRUNK_IAX = 'IAX-TRUNK';
    public const string PREFIX_OUT_WORK_TIME = 'OUT-WORK-TIME';

    /**
     * @Primary
     * @Identity
     * @Column(type="integer", nullable=false)
     */
    public $id;

    /**
     * Internal number or internal number pattern
     *
     * @Column(type="string", nullable=true)
     */
    public ?string $number = '';

    /**
     * Type of the internal number
     *
     * @Column(type="string", nullable=true)
     */
    public ?string $type = '';

    /**
     * Caller ID for the number
     *
     * @Column(type="string", nullable=true)
     */
    public ?string $callerid = '';

    /**
     * Reference to the users table, can be NULL if it's not a user
     *
     * @Column(type="integer", nullable=true)
     */
    public ?int $userid = null;

    /**
     * Flag indicating whether to show the number in the phonebook and selection lists
     *
     * @Column(type="string", length=1, nullable=true, default="1")
     */
    public ?string $show_in_phonebook = '1';

    /**
     * Flag indicating whether the number can be dialed by external callers
     *
     * @Column(type="string", length=1, nullable=true, default="1")
     */
    public ?string $public_access = '1';

    /**
     * Flag indicating whether it is the general user number that is edited in the user's profile
     *
     * @Column(type="string", length=1, nullable=true, default="0")
     */
    public ?string $is_general_user_number = "0";

    /**
     * Field with search words for full text search, consist of username, callerid, email, number, mobile in lower case
     *
     * @Column(type="string", nullable=true, default="")
     */
    public ?string $search_index = "";


    /**
     * Get all system extension numbers from database with caching
     *
     * @return array Array of system extension numbers
     */
    public static function getSystemExtensions(): array
    {
        $di = DI::getDefault();
        if ($di === null) {
            return [];
        }

        $cacheKey = 'Models:Extensions:SystemExtensions';

        // Try to get from cache first
        if ($di->has(ManagedCacheProvider::SERVICE_NAME)) {
            $managedCache = $di->get(ManagedCacheProvider::SERVICE_NAME);
            $cached = $managedCache->get($cacheKey);
            if ($cached !== null) {
                return $cached;
            }
        }

        // Load from database
        $systemExtensions = self::find([
            'conditions' => 'type = :type:',
            'bind' => ['type' => self::TYPE_SYSTEM],
            'columns' => 'number'
        ]);

        $result = [];
        foreach ($systemExtensions as $extension) {
            $result[] = $extension->number;
        }

        // Save to cache
        if ($di->has(ManagedCacheProvider::SERVICE_NAME)) {
            $managedCache = $di->get(ManagedCacheProvider::SERVICE_NAME);
            $managedCache->set($cacheKey, $result, 3600); // Cache for 1 hour
        }

        return $result;
    }

    /**
     * Get the next available application number from the database.
     *
     * @return string The next free application number.
     */
    public static function getNextFreeApplicationNumber(): string
    {
        $parameters = [
            'columns' => 'number',
        ];
        // Retrieve all existing numbers from the database
        $result = self::find($parameters)->toArray();

        // Find the next available application number starting from 2200100
        $freeExtension = '2200100';
        for ($i = 100;; $i++) {
            $freeExtension = "2200$i";
            if (!in_array(['number' => $freeExtension], $result, false)) {
                break;
            }
        }
        return $freeExtension;
    }

    /**
     * Returns Caller ID by phone number.
     * @param string $number
     * @return string The extension's Caller ID, or $number unchanged when no extension matches.
     */
    public static function getCidByPhoneNumber(string $number): string
    {
        if (empty($number)) {
            return $number;
        }
        $seekNumbers = ExtensionsNumberMatcher::candidateNumbers($number);
        if ($seekNumbers === []) {
            return $number;
        }
        if (count($seekNumbers) === 1) {
            $filter = [
                'number = :phone:',
                'columns' => 'callerid',
                'bind' => [
                    'phone' => $seekNumbers[0]
                ]
            ];
        } else {
            $filter = [
                'number IN ({phone:array})',
                'columns' => 'callerid',
                'bind' => [
                    'phone' => $seekNumbers
                ]
            ];
        }
        $data = self::findFirst($filter);
        if ($data) {
            $cid = $data->callerid;
        } else {
            $cid = $number;
        }

        return $cid;
    }

    /**
     * Get the next available internal extension number.
     *
     * This function retrieves the minimum existing internal extension number from the database.
     * If there are no existing internal numbers, it starts from 200.
     * It then checks for available extension numbers within the range and returns the next available one.
     *
     * @return string The next available internal extension number, or an empty string if none are available.
     */
    public static function getNextInternalNumber(): string
    {
        $userNumbers = Extensions::find([
            'columns' => 'number',
            'conditions' => 'type="' . Extensions::TYPE_SIP . '" and userid is not null'
        ])->toArray();

        $extensionsLength = (int)PbxSettings::getValueByKey(PbxSettings::PBX_INTERNAL_EXTENSION_LENGTH);
        $maxExtension = (10 ** $extensionsLength) - 1;

        $occupied = Extensions::find(['columns' => 'number'])->toArray();

        return self::findFreeInternalNumber(
            array_column($userNumbers, 'number'),
            array_column($occupied, 'number'),
            $maxExtension
        );
    }

    /**
     * Returns the first free number starting from the smallest existing internal number.
     *
     * The number column is TEXT, so the smallest number is computed numerically here:
     * an SQL MIN() would compare strings and pick '1000' over '200'.
     *
     * @param array $userNumbers Numbers of existing internal (SIP user) extensions.
     * @param array $occupied All numbers already in use.
     * @param int $maxExtension Largest number allowed by the extension length setting.
     * @return string The free number, or an empty string if none is available.
     */
    private static function findFreeInternalNumber(array $userNumbers, array $occupied, int $maxExtension): string
    {
        $numeric = array_map('intval', array_filter(
            $userNumbers,
            static fn($number) => is_string($number) && ctype_digit($number)
        ));
        // If there are no existing internal numbers, start from 200
        $started = $numeric === [] ? 200 : min($numeric);

        $occupied = array_flip(array_map('strval', $occupied));
        for ($i = $started; $i <= $maxExtension; $i++) {
            if (!isset($occupied[(string)$i])) {
                return (string)$i;
            }
        }
        // There is no available extensions
        return '';
    }

    /**
     * Initialize the model.
     */
    public function initialize(): void
    {
        $this->setSource('m_Extensions');
        parent::initialize();
        $this->belongsTo(
            'userid',
            Users::class,
            'id',
            [
                'alias' => 'Users',
                'foreignKey' => [
                    'allowNulls' => true,
                    'action' => Relation::NO_ACTION,
                ],
            ]
        );
        $this->hasOne(
            'number',
            Sip::class,
            'extension',
            [
                'alias' => 'Sip',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_CASCADE,
                ],
            ]
        );
        $this->hasOne(
            'number',
            ExternalPhones::class,
            'extension',
            [
                'alias' => 'ExternalPhones',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_CASCADE,
                ],
            ]
        );
        $this->hasOne(
            'number',
            DialplanApplications::class,
            'extension',
            [
                'alias' => 'DialplanApplications',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_CASCADE // DialplanApplications is always deleted through its Extension
                ],
            ]
        );
        $this->hasOne(
            'number',
            ConferenceRooms::class,
            'extension',
            [
                'alias' => 'ConferenceRooms',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_CASCADE // ConferenceRooms is always deleted through its Extension
                ],
            ]
        );

        $this->hasOne(
            'number',
            CallQueues::class,
            'extension',
            [
                'alias' => 'CallQueues',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_CASCADE // CallQueues is always deleted through its Extension
                ],
            ]
        );
        $this->hasMany(
            'number',
            CallQueues::class,
            'timeout_extension',
            [
                'alias' => 'CallQueueRedirectRightsTimeout',
                'foreignKey' => [
                    'allowNulls' => true,
                    'message' => 'CallQueueRedirectRightsTimeout',
                    'action' => Relation::ACTION_RESTRICT,
                ],
            ]
        );
        $this->hasMany(
            'number',
            CallQueues::class,
            'redirect_to_extension_if_empty',
            [
                'alias' => 'CallQueueRedirectRightsIfEmpty',
                'foreignKey' => [
                    'allowNulls' => true,
                    'message' => 'CallQueueRedirectRightsIfEmpty',
                    'action' => Relation::ACTION_RESTRICT,
                ],
            ]
        );
        $this->hasMany(
            'number',
            CallQueues::class,
            'redirect_to_extension_if_unanswered',
            [
                'alias' => 'CallQueueRedirectRightsIfUnanswered',
                'foreignKey' => [
                    'allowNulls' => true,
                    'message' => 'CallQueueRedirectRightsIfUnanswered',
                    'action' => Relation::ACTION_RESTRICT,
                ],
            ]
        );
        $this->hasMany(
            'number',
            CallQueues::class,
            'redirect_to_extension_if_repeat_exceeded',
            [
                'alias' => 'CallQueueRedirectRightsIfRepeatExceeded',
                'foreignKey' => [
                    'allowNulls' => true,
                    'message' => 'CallQueueRedirectRightsIfRepeatExceeded',
                    'action' => Relation::ACTION_RESTRICT,
                ],
            ]
        );

        $this->hasMany(
            'number',
            CallQueueMembers::class,
            'extension',
            [
                'alias' => 'CallQueueMembers',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_CASCADE, // CallQueueMembers is always deleted through its Extension
                ],
            ]
        );
        $this->hasMany(
            'number',
            IncomingRoutingTable::class,
            'extension',
            [
                'alias' => 'IncomingRoutingTable',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_RESTRICT,
                ],
                'params' => [
                    'order' => 'priority asc',
                ],
            ]
        );
        $this->hasMany(
            'number',
            OutWorkTimes::class,
            'extension',
            [
                'alias' => 'OutWorkTimes',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_RESTRICT,
                ],
            ]
        );
        $this->hasOne(
            'number',
            ExtensionForwardingRights::class,
            'extension',
            [
                'alias' => 'ExtensionForwardingRights',
                'foreignKey' => [
                    'allowNulls' => false,
                    // ExtensionForwardingRights is always deleted through its Extension
                    'action' => Relation::ACTION_CASCADE,
                ],
            ]
        );

        $this->hasMany(
            'number',
            ExtensionForwardingRights::class,
            'forwarding',
            [
                'alias' => 'ExtensionForwardingRightsForwarding',
                'foreignKey' => [
                    'allowNulls' => false,
                    'message' => 'ExtensionForwardingRightsForwarding',
                    'action' => Relation::ACTION_RESTRICT,
                ],
            ]
        );
        $this->hasMany(
            'number',
            ExtensionForwardingRights::class,
            'forwardingonbusy',
            [
                'alias' => 'ExtensionForwardingRightsForwardingOnBusy',
                'foreignKey' => [
                    'allowNulls' => false,
                    'message' => 'ExtensionForwardingRightsForwardingOnBusy',
                    'action' => Relation::ACTION_RESTRICT,
                ],
            ]
        );
        $this->hasMany(
            'number',
            ExtensionForwardingRights::class,
            'forwardingonunavailable',
            [
                'alias' => 'ExtensionForwardingRightsOnUnavailable',
                'foreignKey' => [
                    'allowNulls' => false,
                    'message' => 'ExtensionForwardingRightsOnUnavailable',
                    'action' => Relation::ACTION_RESTRICT,
                ],
            ]
        );

        $this->hasOne(
            'number',
            IvrMenu::class,
            'extension',
            [
                'alias' => 'IvrMenu',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_CASCADE // IvrMenu is always deleted through its Extension
                ],
            ]
        );

        $this->hasMany(
            'number',
            IvrMenu::class,
            'timeout_extension',
            [
                'alias' => 'IvrMenuTimeout',
                'foreignKey' => [
                    'message' => 'IvrMenuTimeout',
                    'allowNulls' => false,
                    'action' => Relation::ACTION_RESTRICT
                    // Restrict the deletion of an internal number if it is used in an IVR menu timeout
                ],
            ]
        );

        $this->hasMany(
            'number',
            IvrMenuActions::class,
            'extension',
            [
                'alias' => 'IvrMenuActions',
                'foreignKey' => [
                    'allowNulls' => false,
                    'action' => Relation::ACTION_RESTRICT
                    // Restrict the deletion of an internal number if it is used in an IVR menu actions
                ],
            ]
        );
    }

    /**
     * Override delete to check ALL dependencies first before Phalcon does partial check
     * This ensures all constraint violations are shown at once, not just the first one
     *
     * @return bool True if deletion succeeded, false otherwise
     */
    public function delete(): bool
    {
        // First, manually check ALL dependencies before Phalcon does its partial check
        $allBlockingDependencies = [];
        $relations = $this->getModelsManager()->getRelations(get_class($this));

        foreach ($relations as $relation) {
            $foreignKey = $relation->getOption('foreignKey') ?? [];

            // Only check relations with ACTION_RESTRICT
            if (!isset($foreignKey['action']) || $foreignKey['action'] !== Relation::ACTION_RESTRICT) {
                continue;
            }

            // Get related model and fields
            $relatedModel = $relation->getReferencedModel();
            $mappedFields = $relation->getFields();
            $mappedFields = is_array($mappedFields) ? $mappedFields : [$mappedFields];
            $referencedFields = $relation->getReferencedFields();
            $referencedFields = is_array($referencedFields) ? $referencedFields : [$referencedFields];

            // Build query parameters
            $conditions = [];
            $bind = [];
            foreach ($referencedFields as $index => $referencedField) {
                $conditions[] = "$referencedField = :field$index:";
                $bindField = $mappedFields[$index];
                $bind["field$index"] = $this->$bindField;
            }

            // Find related records that would block deletion
            $relatedRecords = $relatedModel::find([
                'conditions' => implode(' OR ', $conditions),
                'bind' => $bind
            ]);

            // Add to blocking dependencies
            foreach ($relatedRecords as $relatedRecord) {
                // Skip if it's the same record we're trying to delete
                if (serialize($relatedRecord) === serialize($this)) {
                    continue;
                }
                $allBlockingDependencies[] = $relatedRecord;
            }
        }

        // If we have blocking dependencies, create comprehensive error message
        if (!empty($allBlockingDependencies)) {
            // Build comprehensive HTML message with ALL dependencies
            $htmlMessage = '<div class="ui header">' . $this->t('ConstraintViolation') . '</div>';
            $htmlMessage .= '<ul class="list">';

            foreach ($allBlockingDependencies as $dependency) {
                if ($dependency instanceof ModelsBase) {
                    $htmlMessage .= '<li>' . $dependency->getRepresent(true) . '</li>';
                }
            }

            $htmlMessage .= '</ul>';

            // Add the comprehensive error message
            $message = new Message($htmlMessage, 'ConstraintViolation', 'number');
            $this->appendMessage($message);

            return false; // Prevent deletion and don't call parent
        }

        // If no blocking dependencies, proceed with normal deletion
        return parent::delete();
    }

    /**
     * Handlers after model data is updated.
     */
    public function afterUpdate(): void
    {
        $updatedFields = $this->getUpdatedFields();
        if (in_array('number', $updatedFields, false)) {
            $this->updateRelationshipsNumbers();
        }
    }

    /**
     * Update numbers in all related tables when the Extensions number is changed.
     */
    private function updateRelationshipsNumbers(): void
    {
        $snapShotData = $this->getOldSnapshotData();
        if (empty($snapShotData)) {
            return;
        }
        $relations = $this->_modelsManager->getRelations(__CLASS__);
        foreach ($relations as $relation) {
            if (
                $relation->getFields() === 'number'
                ||
                (
                    is_array($relation->getFields())
                    && in_array('number', $relation->getFields(), true)
                )
            ) {
                $referencedFields = $relation->getReferencedFields();
                $relatedModel = $relation->getReferencedModel();
                $referencedFields = is_array($referencedFields) ? $referencedFields : [$referencedFields];
                foreach ($referencedFields as $referencedField) {
                    $parameters = [
                        'conditions' => $referencedField . '= :oldNumber:',
                        'bind' => ['oldNumber' => $snapShotData['number']],
                    ];
                    $relatedRecords = call_user_func([$relatedModel, 'find'], $parameters);
                    foreach ($relatedRecords as $relatedRecord) {
                        $relatedRecord->$referencedField = $this->number;
                        $relatedRecord->save();
                    }
                }
            }
        }
    }

    /**
     * Perform validation on the model.
     *
     * @return bool Whether the validation was successful or not.
     */
    public function validation(): bool
    {
        $existingRecord = self::findFirst(
            [
                'conditions' => 'number = :number:',
                'bind'       => ['number' => $this->number],
            ]
        );
        $currentRepresent = 'unknown';
        if ($existingRecord !== null) {
            $currentRepresent = $this->escapeRepresent($existingRecord->getRepresent());
        }

        $validation = new Validation();

        // Build exception conditions for uniqueness check
        $exceptConditions = [];

        // Always exclude current record by ID if it exists
        if (!empty($this->id)) {
            $exceptConditions['id'] = $this->id;
        }

        // Check for user general extension uniqueness
        // Each user should have only one general extension per type
        if (!empty($this->userid) && $this->is_general_user_number === "1") {
            $conflictingGeneral = self::findFirst([
                'conditions' => 'userid = :userid: AND type = :type: AND is_general_user_number = "1" AND id != :id:',
                'bind' => [
                    'userid' => $this->userid,
                    'type' => $this->type,
                    'id' => $this->id ?: 0
                ]
            ]);

            if ($conflictingGeneral) {
                $this->appendMessage(
                    new Message(
                        $this->t('mo_UserCanHaveOnlyOneGeneralExtensionPerType', [
                            'type' => $this->type,
                            'existing' => $this->escapeRepresent($conflictingGeneral->getRepresent())
                        ])
                    )
                );
                return false;
            }
        }

        // For updates: if we have a userid, allow same user to have multiple extensions
        // (one SIP, one EXTERNAL) but prevent true duplicates
        if (!empty($this->userid) && $existingRecord && $existingRecord->userid === $this->userid) {
            // If this is the same user's extension, allow it
            // This handles cases where user has both SIP extension and mobile EXTERNAL extension
            return true;
        }

        $validation->add(
            'number',
            new UniquenessValidator(
                [
                    'message' => $this->t('mo_ThisNumberNotUniqueForExtensionsModels', ['record' => $currentRepresent]),
                    'except' => $exceptConditions,
                ]
            )
        );

        return $this->validate($validation);
    }

    /**
     * Get the related links to the current record.
     *
     * @return array An array of links.
     */
    public function getRelatedLinks(): array
    {
        $result = [];
        $relations = $this->_modelsManager->getRelations(__CLASS__);

        // Iterate through the relations of the current model
        foreach ($relations as $relation) {
            $relationFields = $relation->getFields();

            // Check if the relation is based on the 'number' field
            if (
                $relationFields === 'number'
                ||
                (
                    is_array($relationFields)
                    && in_array('number', $relationFields, true)
                )
            ) {
                $referencedFields = $relation->getReferencedFields();
                $relatedModel = $relation->getReferencedModel();
                $referencedFields = is_array($referencedFields) ? $referencedFields : [$referencedFields];

                // Iterate through the referenced fields
                foreach ($referencedFields as $referencedField) {
                    $parameters = [
                        'conditions' => $referencedField . '= :Number:',
                        'bind' => ['Number' => $this->number],
                    ];

                    // Retrieve the related records based on the matching number
                    $relatedRecords = call_user_func([$relatedModel, 'find'], $parameters);

                    // Build an array of links with the related record and reference field
                    foreach ($relatedRecords as $relatedRecord) {
                        $result[] = [
                            'object' => $relatedRecord,
                            'referenceField' => $referencedField,
                        ];
                    }
                }
            }
        }

        return $result;
    }
}
