"use strict";

function ownKeys(object, enumerableOnly) { var keys = Object.keys(object); if (Object.getOwnPropertySymbols) { var symbols = Object.getOwnPropertySymbols(object); if (enumerableOnly) { symbols = symbols.filter(function (sym) { return Object.getOwnPropertyDescriptor(object, sym).enumerable; }); } keys.push.apply(keys, symbols); } return keys; }

function _objectSpread(target) { for (var i = 1; i < arguments.length; i++) { var source = arguments[i] != null ? arguments[i] : {}; if (i % 2) { ownKeys(Object(source), true).forEach(function (key) { _defineProperty(target, key, source[key]); }); } else if (Object.getOwnPropertyDescriptors) { Object.defineProperties(target, Object.getOwnPropertyDescriptors(source)); } else { ownKeys(Object(source)).forEach(function (key) { Object.defineProperty(target, key, Object.getOwnPropertyDescriptor(source, key)); }); } } return target; }

function _defineProperty(obj, key, value) { if (key in obj) { Object.defineProperty(obj, key, { value: value, enumerable: true, configurable: true, writable: true }); } else { obj[key] = value; } return obj; }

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
var FirewallAPI = new PbxApiClient({
  endpoint: '/pbxcore/api/v3/firewall',
  customMethods: {
    getDefault: ':getDefault',
    getBannedIps: ':getBannedIps',
    unbanIp: ':unbanIp',
    enable: ':enable',
    disable: ':disable',
    changePriority: ':changePriority'
  }
}); // Use FirewallAPI.getRecord('new', callback) for default values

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

FirewallAPI.getBannedIps = function (callback) {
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


FirewallAPI.unbanIp = function (ip, callback) {
  return this.callCustomMethod('unbanIp', {
    ip: ip
  }, callback, 'POST');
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


FirewallAPI.enable = function (callback) {
  var _this = this;

  FirewallAPI.withLockoutConfirm(function (force, cb) {
    return _this.callCustomMethod('enable', force ? {
      force: true
    } : {}, cb, 'POST');
  }, callback);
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


FirewallAPI.disable = function (callback) {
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


FirewallAPI.changePriority = function (priorityData, callback) {
  return this.callCustomMethod('changePriority', {
    priorities: priorityData
  }, callback, 'POST');
};
/**
 * Sends a change and, when the server refuses it because it would cut this browser off the
 * web interface (HTTP 409 with data.lockout, #1273), asks the administrator and repeats it
 * with force. A declined dialog passes the refusal on to the caller.
 *
 * @param {function(boolean, function)} send - Sends the request; the flag asks for force
 * @param {function} callback - Caller callback
 */


FirewallAPI.withLockoutConfirm = function (send, callback) {
  send(false, function (response) {
    var _response$data, _response$messages, _response$messages$er;

    for (var _len = arguments.length, rest = new Array(_len > 1 ? _len - 1 : 0), _key = 1; _key < _len; _key++) {
      rest[_key - 1] = arguments[_key];
    }

    if ((response === null || response === void 0 ? void 0 : (_response$data = response.data) === null || _response$data === void 0 ? void 0 : _response$data.lockout) !== true) {
      callback.apply(void 0, [response].concat(rest));
      return;
    }

    var $modal = $('<div class="ui small modal"><div class="header"></div><div class="content"><p></p><p></p></div>' + '<div class="actions"><div class="ui deny button"></div><div class="ui red approve button"></div></div></div>');
    $modal.find('.header').text(globalTranslate.fw_LockoutConfirmTitle);
    $modal.find('.content p').eq(0).text(((_response$messages = response.messages) === null || _response$messages === void 0 ? void 0 : (_response$messages$er = _response$messages.error) === null || _response$messages$er === void 0 ? void 0 : _response$messages$er[0]) || '');
    $modal.find('.content p').eq(1).text(globalTranslate.fw_LockoutConfirmText);
    $modal.find('.deny').text(globalTranslate.bt_Cancel);
    $modal.find('.approve').text(globalTranslate.fw_LockoutConfirmApply);
    var approved = false;
    $modal.modal({
      closable: false,
      onApprove: function onApprove() {
        approved = true;
        send(true, callback);
      },
      onHidden: function onHidden() {
        $modal.remove();

        if (!approved) {
          callback.apply(void 0, [response].concat(rest));
        }
      }
    }).modal('show');
  });
}; // Rule changes may be refused by the lockout guard: confirm and repeat with force


var firewallBaseSaveRecord = FirewallAPI.saveRecord.bind(FirewallAPI);
var firewallBaseDeleteRecord = FirewallAPI.deleteRecord.bind(FirewallAPI);

FirewallAPI.saveRecord = function (data, callback) {
  FirewallAPI.withLockoutConfirm(function (force, cb) {
    return firewallBaseSaveRecord(force ? _objectSpread(_objectSpread({}, data), {}, {
      force: true
    }) : data, cb);
  }, callback);
};

FirewallAPI.deleteRecord = function (recordId, callback) {
  FirewallAPI.withLockoutConfirm( // DELETE has no body here: the flag travels in the query string
  function (force, cb) {
    return firewallBaseDeleteRecord(force ? "".concat(recordId, "?force=true") : recordId, cb);
  }, callback);
};
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9QYnhBUEkvZmlyZXdhbGwtYXBpLmpzIl0sIm5hbWVzIjpbIkZpcmV3YWxsQVBJIiwiUGJ4QXBpQ2xpZW50IiwiZW5kcG9pbnQiLCJjdXN0b21NZXRob2RzIiwiZ2V0RGVmYXVsdCIsImdldEJhbm5lZElwcyIsInVuYmFuSXAiLCJlbmFibGUiLCJkaXNhYmxlIiwiY2hhbmdlUHJpb3JpdHkiLCJjYWxsYmFjayIsImNhbGxDdXN0b21NZXRob2QiLCJpcCIsIndpdGhMb2Nrb3V0Q29uZmlybSIsImZvcmNlIiwiY2IiLCJwcmlvcml0eURhdGEiLCJwcmlvcml0aWVzIiwic2VuZCIsInJlc3BvbnNlIiwicmVzdCIsImRhdGEiLCJsb2Nrb3V0IiwiJG1vZGFsIiwiJCIsImZpbmQiLCJ0ZXh0IiwiZ2xvYmFsVHJhbnNsYXRlIiwiZndfTG9ja291dENvbmZpcm1UaXRsZSIsImVxIiwibWVzc2FnZXMiLCJlcnJvciIsImZ3X0xvY2tvdXRDb25maXJtVGV4dCIsImJ0X0NhbmNlbCIsImZ3X0xvY2tvdXRDb25maXJtQXBwbHkiLCJhcHByb3ZlZCIsIm1vZGFsIiwiY2xvc2FibGUiLCJvbkFwcHJvdmUiLCJvbkhpZGRlbiIsInJlbW92ZSIsImZpcmV3YWxsQmFzZVNhdmVSZWNvcmQiLCJzYXZlUmVjb3JkIiwiYmluZCIsImZpcmV3YWxsQmFzZURlbGV0ZVJlY29yZCIsImRlbGV0ZVJlY29yZCIsInJlY29yZElkIl0sIm1hcHBpbmdzIjoiOzs7Ozs7OztBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUE7O0FBRUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFNQSxXQUFXLEdBQUcsSUFBSUMsWUFBSixDQUFpQjtBQUNqQ0MsRUFBQUEsUUFBUSxFQUFFLDBCQUR1QjtBQUVqQ0MsRUFBQUEsYUFBYSxFQUFFO0FBQ1hDLElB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LElBQU00Qyx3QkFBd0IsR0FBRzVDLFdBQVcsQ0FBQzZDLFlBQVosQ0FBeUJGLElBQXpCLENBQThCM0MsV0FBOUIsQ0FBakM7O0FBRUFBLFdBQVcsQ0FBQzBDLFVBQVosR0FBeUIsVUFBU3JCLElBQVQsRUFBZVgsUUFBZixFQUF5QjtBQUM5Q1YsRUFBQUEsV0FBVyxDQUFDYSxrQkFBWixDQUNJLFVBQUNDLEtBQUQsRUFBUUMsRUFBUjtBQUFBLFdBQWUwQixzQkFBc0IsQ0FBQzNCLEtBQUssbUNBQU9PLElBQVA7QUFBYVAsTUFBQUEsS0FBSyxFQUFFO0FBQXBCLFNBQTRCTyxJQUFsQyxFQUF3Q04sRUFBeEMsQ0FBckM7QUFBQSxHQURKLEVBRUlMLFFBRko7QUFJSCxDQUxEOztBQU9BVixXQUFXLENBQUM2QyxZQUFaLEdBQTJCLFVBQVNDLFFBQVQsRUFBbUJwQyxRQUFuQixFQUE2QjtBQUNwRFYsRUFBQUEsV0FBVyxDQUFDYSxrQkFBWixFQUNJO0FBQ0EsWUFBQ0MsS0FBRCxFQUFRQyxFQUFSO0FBQUEsV0FBZTZCLHdCQUF3QixDQUFDOUIsS0FBSyxhQUFNZ0MsUUFBTixtQkFBOEJBLFFBQXBDLEVBQThDL0IsRUFBOUMsQ0FBdkM7QUFBQSxHQUZKLEVBR0lMLFFBSEo7QUFLSCxDQU5EIiwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjUgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyogZ2xvYmFsIFBieEFwaUNsaWVudCwgJCwgZ2xvYmFsVHJhbnNsYXRlICovXG5cbi8qKlxuICogRmlyZXdhbGxBUEkgLSBSRVNUIEFQSSB2MyBjbGllbnQgZm9yIGZpcmV3YWxsIG1hbmFnZW1lbnRcbiAqIFxuICogUHJvdmlkZXMgYSBjbGVhbiBpbnRlcmZhY2UgZm9yIGZpcmV3YWxsIG9wZXJhdGlvbnMgdXNpbmcgdGhlIG5ldyBSRVNUZnVsIEFQSS5cbiAqIFxuICogQGNsYXNzIEZpcmV3YWxsQVBJXG4gKi9cbmNvbnN0IEZpcmV3YWxsQVBJID0gbmV3IFBieEFwaUNsaWVudCh7XG4gICAgZW5kcG9pbnQ6ICcvcGJ4Y29yZS9hcGkvdjMvZmlyZXdhbGwnLFxuICAgIGN1c3RvbU1ldGhvZHM6IHtcbiAgICAgICAgZ2V0RGVmYXVsdDogJzpnZXREZWZhdWx0JyxcbiAgICAgICAgZ2V0QmFubmVkSXBzOiAnOmdldEJhbm5lZElwcycsXG4gICAgICAgIHVuYmFuSXA6ICc6dW5iYW5JcCcsXG4gICAgICAgIGVuYWJsZTogJzplbmFibGUnLFxuICAgICAgICBkaXNhYmxlOiAnOmRpc2FibGUnLFxuICAgICAgICBjaGFuZ2VQcmlvcml0eTogJzpjaGFuZ2VQcmlvcml0eSdcbiAgICB9XG59KTtcblxuLy8gVXNlIEZpcmV3YWxsQVBJLmdldFJlY29yZCgnbmV3JywgY2FsbGJhY2spIGZvciBkZWZhdWx0IHZhbHVlc1xuXG4vKipcbiAqIEdldCBsaXN0IG9mIGJhbm5lZCBJUCBhZGRyZXNzZXNcbiAqIFxuICogQHBhcmFtIHtmdW5jdGlvbn0gY2FsbGJhY2sgLSBDYWxsYmFjayBmdW5jdGlvbiB0byBoYW5kbGUgdGhlIHJlc3BvbnNlXG4gKiBAZXhhbXBsZVxuICogRmlyZXdhbGxBUEkuZ2V0QmFubmVkSXBzKChyZXNwb25zZSkgPT4ge1xuICogICAgIGlmIChyZXNwb25zZS5yZXN1bHQpIHtcbiAqICAgICAgICAgY29uc29sZS5sb2coJ0Jhbm5lZCBJUHM6JywgcmVzcG9uc2UuZGF0YSk7XG4gKiAgICAgfVxuICogfSk7XG4gKi9cbkZpcmV3YWxsQVBJLmdldEJhbm5lZElwcyA9IGZ1bmN0aW9uKGNhbGxiYWNrKSB7XG4gICAgcmV0dXJuIHRoaXMuY2FsbEN1c3RvbU1ldGhvZCgnZ2V0QmFubmVkSXBzJywge30sIGNhbGxiYWNrKTtcbn07XG5cbi8qKlxuICogVW5iYW4gYW4gSVAgYWRkcmVzc1xuICogXG4gKiBAcGFyYW0ge3N0cmluZ30gaXAgLSBJUCBhZGRyZXNzIHRvIHVuYmFuXG4gKiBAcGFyYW0ge2Z1bmN0aW9ufSBjYWxsYmFjayAtIENhbGxiYWNrIGZ1bmN0aW9uIHRvIGhhbmRsZSB0aGUgcmVzcG9uc2VcbiAqIEBleGFtcGxlXG4gKiBGaXJld2FsbEFQSS51bmJhbklwKCcxOTIuMTY4LjEuMTAwJywgKHJlc3BvbnNlKSA9PiB7XG4gKiAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCkge1xuICogICAgICAgICBjb25zb2xlLmxvZygnSVAgdW5iYW5uZWQgc3VjY2Vzc2Z1bGx5Jyk7XG4gKiAgICAgfVxuICogfSk7XG4gKi9cbkZpcmV3YWxsQVBJLnVuYmFuSXAgPSBmdW5jdGlvbihpcCwgY2FsbGJhY2spIHtcbiAgICByZXR1cm4gdGhpcy5jYWxsQ3VzdG9tTWV0aG9kKCd1bmJhbklwJywgeyBpcDogaXAgfSwgY2FsbGJhY2ssICdQT1NUJyk7XG59O1xuXG4vKipcbiAqIEVuYWJsZSBmaXJld2FsbCBhbmQgZmFpbDJiYW5cbiAqIFxuICogQHBhcmFtIHtmdW5jdGlvbn0gY2FsbGJhY2sgLSBDYWxsYmFjayBmdW5jdGlvbiB0byBoYW5kbGUgdGhlIHJlc3BvbnNlXG4gKiBAZXhhbXBsZVxuICogRmlyZXdhbGxBUEkuZW5hYmxlKChyZXNwb25zZSkgPT4ge1xuICogICAgIGlmIChyZXNwb25zZS5yZXN1bHQpIHtcbiAqICAgICAgICAgY29uc29sZS5sb2coJ0ZpcmV3YWxsIGVuYWJsZWQnKTtcbiAqICAgICB9XG4gKiB9KTtcbiAqL1xuRmlyZXdhbGxBUEkuZW5hYmxlID0gZnVuY3Rpb24oY2FsbGJhY2spIHtcbiAgICBGaXJld2FsbEFQSS53aXRoTG9ja291dENvbmZpcm0oXG4gICAgICAgIChmb3JjZSwgY2IpID0+IHRoaXMuY2FsbEN1c3RvbU1ldGhvZCgnZW5hYmxlJywgZm9yY2UgPyB7Zm9yY2U6IHRydWV9IDoge30sIGNiLCAnUE9TVCcpLFxuICAgICAgICBjYWxsYmFja1xuICAgICk7XG59O1xuXG4vKipcbiAqIERpc2FibGUgZmlyZXdhbGwgYW5kIGZhaWwyYmFuXG4gKiBcbiAqIEBwYXJhbSB7ZnVuY3Rpb259IGNhbGxiYWNrIC0gQ2FsbGJhY2sgZnVuY3Rpb24gdG8gaGFuZGxlIHRoZSByZXNwb25zZVxuICogQGV4YW1wbGVcbiAqIEZpcmV3YWxsQVBJLmRpc2FibGUoKHJlc3BvbnNlKSA9PiB7XG4gKiAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCkge1xuICogICAgICAgICBjb25zb2xlLmxvZygnRmlyZXdhbGwgZGlzYWJsZWQnKTtcbiAqICAgICB9XG4gKiB9KTtcbiAqL1xuRmlyZXdhbGxBUEkuZGlzYWJsZSA9IGZ1bmN0aW9uKGNhbGxiYWNrKSB7XG4gICAgcmV0dXJuIHRoaXMuY2FsbEN1c3RvbU1ldGhvZCgnZGlzYWJsZScsIHt9LCBjYWxsYmFjaywgJ1BPU1QnKTtcbn07XG5cbi8qKlxuICogQ2hhbmdlIHByaW9yaXR5IG9mIGZpcmV3YWxsIG5ldHdvcmsgZmlsdGVyIHJ1bGVzXG4gKlxuICogQHBhcmFtIHtvYmplY3R9IHByaW9yaXR5RGF0YSAtIE9iamVjdCB3aXRoIGZpbHRlciBJRHMgYXMga2V5cyBhbmQgbmV3IHByaW9yaXRpZXMgYXMgdmFsdWVzXG4gKiBAcGFyYW0ge2Z1bmN0aW9ufSBjYWxsYmFjayAtIENhbGxiYWNrIGZ1bmN0aW9uIHRvIGhhbmRsZSB0aGUgcmVzcG9uc2VcbiAqIEBleGFtcGxlXG4gKiBGaXJld2FsbEFQSS5jaGFuZ2VQcmlvcml0eSh7JzEnOiAxLCAnMic6IDIsICczJzogM30sIChyZXNwb25zZSkgPT4ge1xuICogICAgIGlmIChyZXNwb25zZS5yZXN1bHQpIHtcbiAqICAgICAgICAgY29uc29sZS5sb2coJ1ByaW9yaXRpZXMgdXBkYXRlZCcpO1xuICogICAgIH1cbiAqIH0pO1xuICovXG5GaXJld2FsbEFQSS5jaGFuZ2VQcmlvcml0eSA9IGZ1bmN0aW9uKHByaW9yaXR5RGF0YSwgY2FsbGJhY2spIHtcbiAgICByZXR1cm4gdGhpcy5jYWxsQ3VzdG9tTWV0aG9kKCdjaGFuZ2VQcmlvcml0eScsIHsgcHJpb3JpdGllczogcHJpb3JpdHlEYXRhIH0sIGNhbGxiYWNrLCAnUE9TVCcpO1xufTtcblxuLyoqXG4gKiBTZW5kcyBhIGNoYW5nZSBhbmQsIHdoZW4gdGhlIHNlcnZlciByZWZ1c2VzIGl0IGJlY2F1c2UgaXQgd291bGQgY3V0IHRoaXMgYnJvd3NlciBvZmYgdGhlXG4gKiB3ZWIgaW50ZXJmYWNlIChIVFRQIDQwOSB3aXRoIGRhdGEubG9ja291dCwgIzEyNzMpLCBhc2tzIHRoZSBhZG1pbmlzdHJhdG9yIGFuZCByZXBlYXRzIGl0XG4gKiB3aXRoIGZvcmNlLiBBIGRlY2xpbmVkIGRpYWxvZyBwYXNzZXMgdGhlIHJlZnVzYWwgb24gdG8gdGhlIGNhbGxlci5cbiAqXG4gKiBAcGFyYW0ge2Z1bmN0aW9uKGJvb2xlYW4sIGZ1bmN0aW9uKX0gc2VuZCAtIFNlbmRzIHRoZSByZXF1ZXN0OyB0aGUgZmxhZyBhc2tzIGZvciBmb3JjZVxuICogQHBhcmFtIHtmdW5jdGlvbn0gY2FsbGJhY2sgLSBDYWxsZXIgY2FsbGJhY2tcbiAqL1xuRmlyZXdhbGxBUEkud2l0aExvY2tvdXRDb25maXJtID0gZnVuY3Rpb24oc2VuZCwgY2FsbGJhY2spIHtcbiAgICBzZW5kKGZhbHNlLCAocmVzcG9uc2UsIC4uLnJlc3QpID0+IHtcbiAgICAgICAgaWYgKHJlc3BvbnNlPy5kYXRhPy5sb2Nrb3V0ICE9PSB0cnVlKSB7XG4gICAgICAgICAgICBjYWxsYmFjayhyZXNwb25zZSwgLi4ucmVzdCk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgJG1vZGFsID0gJCgnPGRpdiBjbGFzcz1cInVpIHNtYWxsIG1vZGFsXCI+PGRpdiBjbGFzcz1cImhlYWRlclwiPjwvZGl2PjxkaXYgY2xhc3M9XCJjb250ZW50XCI+PHA+PC9wPjxwPjwvcD48L2Rpdj4nXG4gICAgICAgICAgICArICc8ZGl2IGNsYXNzPVwiYWN0aW9uc1wiPjxkaXYgY2xhc3M9XCJ1aSBkZW55IGJ1dHRvblwiPjwvZGl2PjxkaXYgY2xhc3M9XCJ1aSByZWQgYXBwcm92ZSBidXR0b25cIj48L2Rpdj48L2Rpdj48L2Rpdj4nKTtcbiAgICAgICAgJG1vZGFsLmZpbmQoJy5oZWFkZXInKS50ZXh0KGdsb2JhbFRyYW5zbGF0ZS5md19Mb2Nrb3V0Q29uZmlybVRpdGxlKTtcbiAgICAgICAgJG1vZGFsLmZpbmQoJy5jb250ZW50IHAnKS5lcSgwKS50ZXh0KHJlc3BvbnNlLm1lc3NhZ2VzPy5lcnJvcj8uWzBdIHx8ICcnKTtcbiAgICAgICAgJG1vZGFsLmZpbmQoJy5jb250ZW50IHAnKS5lcSgxKS50ZXh0KGdsb2JhbFRyYW5zbGF0ZS5md19Mb2Nrb3V0Q29uZmlybVRleHQpO1xuICAgICAgICAkbW9kYWwuZmluZCgnLmRlbnknKS50ZXh0KGdsb2JhbFRyYW5zbGF0ZS5idF9DYW5jZWwpO1xuICAgICAgICAkbW9kYWwuZmluZCgnLmFwcHJvdmUnKS50ZXh0KGdsb2JhbFRyYW5zbGF0ZS5md19Mb2Nrb3V0Q29uZmlybUFwcGx5KTtcbiAgICAgICAgbGV0IGFwcHJvdmVkID0gZmFsc2U7XG4gICAgICAgICRtb2RhbC5tb2RhbCh7XG4gICAgICAgICAgICBjbG9zYWJsZTogZmFsc2UsXG4gICAgICAgICAgICBvbkFwcHJvdmU6ICgpID0+IHtcbiAgICAgICAgICAgICAgICBhcHByb3ZlZCA9IHRydWU7XG4gICAgICAgICAgICAgICAgc2VuZCh0cnVlLCBjYWxsYmFjayk7XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgb25IaWRkZW46ICgpID0+IHtcbiAgICAgICAgICAgICAgICAkbW9kYWwucmVtb3ZlKCk7XG4gICAgICAgICAgICAgICAgaWYgKCFhcHByb3ZlZCkge1xuICAgICAgICAgICAgICAgICAgICBjYWxsYmFjayhyZXNwb25zZSwgLi4ucmVzdCk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSxcbiAgICAgICAgfSkubW9kYWwoJ3Nob3cnKTtcbiAgICB9KTtcbn07XG5cbi8vIFJ1bGUgY2hhbmdlcyBtYXkgYmUgcmVmdXNlZCBieSB0aGUgbG9ja291dCBndWFyZDogY29uZmlybSBhbmQgcmVwZWF0IHdpdGggZm9yY2VcbmNvbnN0IGZpcmV3YWxsQmFzZVNhdmVSZWNvcmQgPSBGaXJld2FsbEFQSS5zYXZlUmVjb3JkLmJpbmQoRmlyZXdhbGxBUEkpO1xuY29uc3QgZmlyZXdhbGxCYXNlRGVsZXRlUmVjb3JkID0gRmlyZXdhbGxBUEkuZGVsZXRlUmVjb3JkLmJpbmQoRmlyZXdhbGxBUEkpO1xuXG5GaXJld2FsbEFQSS5zYXZlUmVjb3JkID0gZnVuY3Rpb24oZGF0YSwgY2FsbGJhY2spIHtcbiAgICBGaXJld2FsbEFQSS53aXRoTG9ja291dENvbmZpcm0oXG4gICAgICAgIChmb3JjZSwgY2IpID0+IGZpcmV3YWxsQmFzZVNhdmVSZWNvcmQoZm9yY2UgPyB7Li4uZGF0YSwgZm9yY2U6IHRydWV9IDogZGF0YSwgY2IpLFxuICAgICAgICBjYWxsYmFja1xuICAgICk7XG59O1xuXG5GaXJld2FsbEFQSS5kZWxldGVSZWNvcmQgPSBmdW5jdGlvbihyZWNvcmRJZCwgY2FsbGJhY2spIHtcbiAgICBGaXJld2FsbEFQSS53aXRoTG9ja291dENvbmZpcm0oXG4gICAgICAgIC8vIERFTEVURSBoYXMgbm8gYm9keSBoZXJlOiB0aGUgZmxhZyB0cmF2ZWxzIGluIHRoZSBxdWVyeSBzdHJpbmdcbiAgICAgICAgKGZvcmNlLCBjYikgPT4gZmlyZXdhbGxCYXNlRGVsZXRlUmVjb3JkKGZvcmNlID8gYCR7cmVjb3JkSWR9P2ZvcmNlPXRydWVgIDogcmVjb3JkSWQsIGNiKSxcbiAgICAgICAgY2FsbGJhY2tcbiAgICApO1xufTtcbiJdfQ==