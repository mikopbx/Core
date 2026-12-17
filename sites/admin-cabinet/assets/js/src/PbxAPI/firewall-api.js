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

/* global PbxApiClient, $, globalTranslate */

/**
 * FirewallAPI - REST API v3 client for firewall management
 * 
 * Provides a clean interface for firewall operations using the new RESTful API.
 * 
 * @class FirewallAPI
 */
const FirewallAPI = new PbxApiClient({
    endpoint: '/pbxcore/api/v3/firewall',
    customMethods: {
        getDefault: ':getDefault',
        getBannedIps: ':getBannedIps',
        unbanIp: ':unbanIp',
        enable: ':enable',
        disable: ':disable',
        changePriority: ':changePriority'
    }
});

// Use FirewallAPI.getRecord('new', callback) for default values

/**
 * Get list of banned IP addresses
 * 
 * @param {function} callback - Callback function to handle the response
 * @example
 * FirewallAPI.getBannedIps((response) => {
 *     if (response.result) {
 *         console.log('Banned IPs:', response.data);
 *     }
 * });
 */
FirewallAPI.getBannedIps = function(callback) {
    return this.callCustomMethod('getBannedIps', {}, callback);
};

/**
 * Unban an IP address
 * 
 * @param {string} ip - IP address to unban
 * @param {function} callback - Callback function to handle the response
 * @example
 * FirewallAPI.unbanIp('192.168.1.100', (response) => {
 *     if (response.result) {
 *         console.log('IP unbanned successfully');
 *     }
 * });
 */
FirewallAPI.unbanIp = function(ip, callback) {
    return this.callCustomMethod('unbanIp', { ip: ip }, callback, 'POST');
};

/**
 * Enable firewall and fail2ban
 * 
 * @param {function} callback - Callback function to handle the response
 * @example
 * FirewallAPI.enable((response) => {
 *     if (response.result) {
 *         console.log('Firewall enabled');
 *     }
 * });
 */
FirewallAPI.enable = function(callback) {
    FirewallAPI.withLockoutConfirm(
        (force, cb) => this.callCustomMethod('enable', force ? {force: true} : {}, cb, 'POST'),
        callback
    );
};

/**
 * Disable firewall and fail2ban
 * 
 * @param {function} callback - Callback function to handle the response
 * @example
 * FirewallAPI.disable((response) => {
 *     if (response.result) {
 *         console.log('Firewall disabled');
 *     }
 * });
 */
FirewallAPI.disable = function(callback) {
    return this.callCustomMethod('disable', {}, callback, 'POST');
};

/**
 * Change priority of firewall network filter rules
 *
 * @param {object} priorityData - Object with filter IDs as keys and new priorities as values
 * @param {function} callback - Callback function to handle the response
 * @example
 * FirewallAPI.changePriority({'1': 1, '2': 2, '3': 3}, (response) => {
 *     if (response.result) {
 *         console.log('Priorities updated');
 *     }
 * });
 */
FirewallAPI.changePriority = function(priorityData, callback) {
    return this.callCustomMethod('changePriority', { priorities: priorityData }, callback, 'POST');
};

/**
 * Sends a change and, when the server refuses it because it would cut this browser off the
 * web interface (HTTP 409 with data.lockout, #1273), asks the administrator and repeats it
 * with force. A declined dialog passes the refusal on to the caller.
 *
 * @param {function(boolean, function)} send - Sends the request; the flag asks for force
 * @param {function} callback - Caller callback
 */
FirewallAPI.withLockoutConfirm = function(send, callback) {
    send(false, (response, ...rest) => {
        if (response?.data?.lockout !== true) {
            callback(response, ...rest);
            return;
        }
        const $modal = $('<div class="ui small modal"><div class="header"></div><div class="content"><p></p><p></p></div>'
            + '<div class="actions"><div class="ui deny button"></div><div class="ui red approve button"></div></div></div>');
        $modal.find('.header').text(globalTranslate.fw_LockoutConfirmTitle);
        $modal.find('.content p').eq(0).text(response.messages?.error?.[0] || '');
        $modal.find('.content p').eq(1).text(globalTranslate.fw_LockoutConfirmText);
        $modal.find('.deny').text(globalTranslate.bt_Cancel);
        $modal.find('.approve').text(globalTranslate.fw_LockoutConfirmApply);
        let approved = false;
        $modal.modal({
            closable: false,
            onApprove: () => {
                approved = true;
                send(true, callback);
            },
            onHidden: () => {
                $modal.remove();
                if (!approved) {
                    callback(response, ...rest);
                }
            },
        }).modal('show');
    });
};

// Rule changes may be refused by the lockout guard: confirm and repeat with force
const firewallBaseSaveRecord = FirewallAPI.saveRecord.bind(FirewallAPI);
const firewallBaseDeleteRecord = FirewallAPI.deleteRecord.bind(FirewallAPI);

FirewallAPI.saveRecord = function(data, callback) {
    FirewallAPI.withLockoutConfirm(
        (force, cb) => firewallBaseSaveRecord(force ? {...data, force: true} : data, cb),
        callback
    );
};

FirewallAPI.deleteRecord = function(recordId, callback) {
    FirewallAPI.withLockoutConfirm(
        // DELETE has no body here: the flag travels in the query string
        (force, cb) => firewallBaseDeleteRecord(force ? `${recordId}?force=true` : recordId, cb),
        callback
    );
};
