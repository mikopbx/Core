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

use Phalcon\Messages\Message;
use Phalcon\Mvc\Model\Relation;

/**
 * Class ApiKeys
 * 
 * Represents Bearer tokens for REST API authentication
 * 
 * @package MikoPBX\Common\Models
 */
class ApiKeys extends ModelsBase
{
    /**
     * @Primary
     * @Identity
     * @Column(type="integer", nullable=false)
     */
    public $id;
    
    /**
     * Description of the token purpose (formerly name field)
     * 
     * @Column(type="string", nullable=true)
     */
    public ?string $description = '';
    
    /**
     * Hashed Bearer token value (using bcrypt)
     * 
     * @Column(type="string", nullable=false)
     */
    public string $key_hash = '';
    
    /**
     * Last 4 characters of the token for identification
     * 
     * @Column(type="string", nullable=true)
     */
    public ?string $key_suffix = '';
    
    /**
     * Display representation of the token (first 5 + ... + last 5 chars)
     * 
     * @Column(type="string", nullable=true)
     */
    public ?string $key_display = '';
    
    /**
     * Network filter ID for IP restrictions
     * 
     * @Column(type="string", nullable=true)
     */
    public ?string $networkfilterid = '';
    
    /**
     * JSON array of allowed controller paths from @RoutePrefix
     * Empty = all controllers allowed
     * 
     * @Column(type="string", nullable=true)
     */
    public ?string $allowed_paths = '';
    
    /**
     * Full permissions flag (1 = all permissions, 0 = selective permissions)
     * 
     * @Column(type="string", nullable=true)
     */
    public ?string $full_permissions = '1';
    
    /**
     * Timestamp when the token was created
     * 
     * @Column(type="string", nullable=true)
     */
    public ?string $created_at = '';
    
    /**
     * Timestamp of last usage (cached in Redis, periodically synced)
     * 
     * @Column(type="string", nullable=true)
     */
    public ?string $last_used_at = '';
    
    
    /**
     * Initialize model
     */
    public function initialize(): void
    {
        $this->setSource('m_ApiKeys');
        parent::initialize();
        
        // Relation to NetworkFilters for IP restrictions
        $this->belongsTo(
            'networkfilterid',
            NetworkFilters::class,
            'id',
            [
                'alias' => 'NetworkFilters',
                'foreignKey' => [
                    'allowNulls' => true,
                    'action' => Relation::NO_ACTION,
                ],
            ]
        );
    }
    
    /**
     * Set default values before validation
     */
    public function beforeValidation(): void
    {
        if (empty($this->created_at)) {
            $this->created_at = date('Y-m-d H:i:s');
        }
    }
    
    /**
     * No key is stored between the start of a factory reset and the reboot.
     *
     * Read past the settings cache. In a transaction SQLite refuses the write that follows
     * if the lock was set after this read.
     */
    public function beforeSave(): bool
    {
        if (PbxSettings::findFirstByKey(PbxSettings::API_KEYS_LOCKED)?->value !== '1') {
            return true;
        }
        $this->appendMessage(new Message('Factory reset is not finished, reboot the system'));
        return false;
    }

    /**
     * Generate a secure random API key (64-character hexadecimal)
     * 
     * @return string Generated API key
     */
    public static function generateApiKey(): string
    {
        return bin2hex(random_bytes(32));
    }
    
}