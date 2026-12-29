"use strict";

function _toConsumableArray(arr) { return _arrayWithoutHoles(arr) || _iterableToArray(arr) || _unsupportedIterableToArray(arr) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _iterableToArray(iter) { if (typeof Symbol !== "undefined" && iter[Symbol.iterator] != null || iter["@@iterator"] != null) return Array.from(iter); }

function _arrayWithoutHoles(arr) { if (Array.isArray(arr)) return _arrayLikeToArray(arr); }

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _unsupportedIterableToArray(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _unsupportedIterableToArray(o, minLen) { if (!o) return; if (typeof o === "string") return _arrayLikeToArray(o, minLen); var n = Object.prototype.toString.call(o).slice(8, -1); if (n === "Object" && o.constructor) n = o.constructor.name; if (n === "Map" || n === "Set") return Array.from(o); if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray(o, minLen); }

function _arrayLikeToArray(arr, len) { if (len == null || len > arr.length) len = arr.length; for (var i = 0, arr2 = new Array(len); i < len; i++) { arr2[i] = arr[i]; } return arr2; }

function _iterableToArrayLimit(arr, i) { var _i = arr == null ? null : typeof Symbol !== "undefined" && arr[Symbol.iterator] || arr["@@iterator"]; if (_i == null) return; var _arr = []; var _n = true; var _d = false; var _s, _e; try { for (_i = _i.call(arr); !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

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

/* global globalRootUrl, globalTranslate, globalWebAdminLanguage, EventBus, SipAPI, FirewallAPI, UserMessage, SemanticLocalization */

/**
 * Extension Modify Status Monitor
 * Simplified status monitoring for extension modify page:
 * - Single API call on initialization
 * - Real-time updates via EventBus only
 * - No periodic polling
 * - Clean device list and history display
 */
var ExtensionModifyStatusMonitor = {
  channelId: 'extension-status',
  isInitialized: false,
  currentExtensionId: null,

  /**
   * jQuery objects
   */
  $statusLabel: null,
  $activeDevicesList: null,
  $deviceHistoryList: null,
  $securityTable: null,
  $noSecurityData: null,

  /**
   * Security data
   */
  securityData: {},
  bannedIps: {},

  /**
   * Update interval timer
   */
  updateTimer: null,

  /**
   * Initialize the extension status monitor
   */
  initialize: function initialize() {
    if (this.isInitialized) {
      return;
    } // Check if this is a new extension (not yet saved in database)
    // Check hidden field directly instead of using Semantic UI form API


    var $isNewField = $('#extensions-form input[name="_isNew"]');
    var isNew = $isNewField.length > 0 && $isNewField.val() === 'true'; // Skip status monitoring for new extensions

    if (isNew) {
      this.isInitialized = true;
      return;
    } // Get extension number from form


    this.currentExtensionId = this.extractExtensionId();

    if (!this.currentExtensionId) {
      return;
    } // Cache DOM elements


    this.cacheElements(); // Subscribe to EventBus for real-time updates

    this.subscribeToEvents(); // Make single initial API call

    this.loadInitialStatus(); // Load security data

    this.loadSecurityData(); // Start timer for updating online durations

    this.startDurationUpdateTimer();
    this.isInitialized = true;
  },

  /**
   * Extract extension ID from the form
   */
  extractExtensionId: function extractExtensionId() {
    // First, try to get the phone number from form field (primary)
    var $numberField = $('input[name="number"]');

    if ($numberField.length && $numberField.val()) {
      // Try to get unmasked value if inputmask is applied
      var extensionNumber; // Check if inputmask is available and applied to the field

      if (typeof $numberField.inputmask === 'function') {
        try {
          // Get unmasked value (only the actual input without mask characters)
          extensionNumber = $numberField.inputmask('unmaskedvalue');
        } catch (e) {
          // Fallback if inputmask method fails
          extensionNumber = $numberField.val();
        }
      } else {
        extensionNumber = $numberField.val();
      } // Clean up the value - remove any remaining mask characters like underscore


      extensionNumber = extensionNumber.replace(/[^0-9]/g, ''); // Only return if we have actual digits

      if (extensionNumber && extensionNumber.length > 0) {
        return extensionNumber;
      }
    } // Fallback to URL parameter


    var urlMatch = window.location.pathname.match(/\/extensions\/modify\/(\d+)/);

    if (urlMatch && urlMatch[1]) {
      // This is database ID, we need to wait for form to load
      // We'll get the actual extension number after form loads
      return null;
    }

    return null;
  },

  /**
   * Cache DOM elements
   */
  cacheElements: function cacheElements() {
    this.$statusLabel = $('#status');
    this.$activeDevicesList = $('#active-devices-list');
    this.$deviceHistoryList = $('#device-history-list');
    this.$securityTable = $('#security-failed-auth-table');
    this.$noSecurityData = $('#no-security-data');
  },

  /**
   * Load initial status with single API call
   */
  loadInitialStatus: function loadInitialStatus() {
    var _this = this;

    // Re-check extension ID after form loads
    if (!this.currentExtensionId) {
      this.currentExtensionId = this.extractExtensionId();

      if (!this.currentExtensionId) {
        // Try again after delay (form might still be loading)
        setTimeout(function () {
          return _this.loadInitialStatus();
        }, 500);
        return;
      }
    } // Make single API call for current status


    SipAPI.getStatus(this.currentExtensionId, function (response) {
      if (response && response.result && response.data) {
        _this.updateStatus(response.data);
      }
    }); // Also load historical data

    this.loadHistoricalData();
  },

  /**
   * Load historical data from API
   */
  loadHistoricalData: function loadHistoricalData() {
    var _this2 = this;

    if (!this.currentExtensionId) {
      return;
    } // Fetch history from API


    SipAPI.getHistory(this.currentExtensionId, function (response) {
      if (response && response.result && response.data && response.data.history) {
        _this2.displayHistoricalData(response.data.history);
      }
    });
  },

  /**
   * Subscribe to EventBus for real-time updates
   */
  subscribeToEvents: function subscribeToEvents() {
    var _this3 = this;

    if (typeof EventBus !== 'undefined') {
      EventBus.subscribe('extension-status', function (message) {
        _this3.handleEventBusMessage(message);
      });
    } // Refresh security data on config changes


    window.addEventListener('ConfigDataChanged', function () {
      _this3.loadSecurityData();
    });
  },

  /**
   * Handle EventBus message
   */
  handleEventBusMessage: function handleEventBusMessage(message) {
    if (!message) {
      return;
    } // EventBus now sends data directly without double nesting


    var data = message;

    if (data.statuses && data.statuses[this.currentExtensionId]) {
      this.updateStatus(data.statuses[this.currentExtensionId]);
    }
  },

  /**
   * Update status display
   */
  updateStatus: function updateStatus(statusData) {
    if (!statusData) {
      return;
    } // Update status label


    this.updateStatusLabel(statusData.status); // Update active devices

    this.updateActiveDevices(statusData.devices || []); // Don't add to history - history is loaded from API only
    // this.addToHistory(statusData);
  },

  /**
   * Update status label
   */
  updateStatusLabel: function updateStatusLabel(status) {
    if (!this.$statusLabel) {
      return;
    }

    var color = this.getColorForStatus(status);
    var label = globalTranslate["ex_Status".concat(status)] || status; // Remove loading class and update content

    this.$statusLabel.removeClass('grey green red yellow loading').addClass(color).html("".concat(label));
  },

  /**
   * Get color for status value
   */
  getColorForStatus: function getColorForStatus(status) {
    switch (status) {
      case 'Available':
        return 'green';

      case 'Unavailable':
        return 'grey';

      case 'Disabled':
        return 'grey';

      default:
        return 'grey';
    }
  },

  /**
   * Update active devices list
   */
  updateActiveDevices: function updateActiveDevices(devices) {
    if (!this.$activeDevicesList || !Array.isArray(devices)) {
      return;
    }

    if (devices.length === 0) {
      this.$activeDevicesList.html("\n                <div class=\"ui placeholder segment\">\n                    <div class=\"ui icon header\">\n                        <i class=\"desktop icon\"></i>\n                        ".concat(globalTranslate.ex_NoActiveDevices, "\n                    </div>\n                </div>\n            "));
      return;
    } // Use list with teal labels like the old endpoint-list


    var devicesHtml = '<div class="ui list">';
    devices.forEach(function (device) {
      var userAgent = device.user_agent || 'Unknown';
      var ip = device.ip || device.contact_ip || '-';
      var port = device.port || '';
      var ipDisplay = port ? "".concat(ip, ":").concat(port) : ip;
      var rtt = device.rtt !== null && device.rtt !== undefined ? " (".concat(device.rtt.toFixed(2), " ms)") : '';
      var id = SecurityUtils.escapeHtml("".concat(userAgent, "|").concat(ip));
      devicesHtml += "\n                <div class=\"item\" data-id=\"".concat(id, "\">\n                    <div class=\"ui teal label\">\n                        ").concat(SecurityUtils.escapeHtml(userAgent), "\n                        <div class=\"detail\">").concat(SecurityUtils.escapeHtml(ipDisplay)).concat(rtt, "</div>\n                    </div>\n                </div>\n            ");
    });
    devicesHtml += '</div>';
    this.$activeDevicesList.html(devicesHtml); // Add click handler to copy IP address

    this.attachDeviceClickHandlers();
  },

  /**
   * Attach click handlers to device labels for IP copying
   */
  attachDeviceClickHandlers: function attachDeviceClickHandlers() {
    this.$activeDevicesList.find('.item .ui.label').on('click', function (e) {
      e.preventDefault();
      var $label = $(this);
      var $item = $label.closest('.item');
      var dataId = $item.data('id');
      if (!dataId) return; // Extract IP from data-id (format: "UserAgent|IP")

      var ip = dataId.slice(dataId.lastIndexOf('|') + 1);
      if (!ip || ip === '-') return; // Copy to clipboard using the same method as password widget

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(ip).then(function () {
          // Show success feedback
          $label.transition('pulse'); // Temporarily change the label color to indicate success

          $label.removeClass('teal').addClass('green');
          setTimeout(function () {
            $label.removeClass('green').addClass('teal');
          }, 1000); // Show popup message

          $label.popup({
            content: "".concat(globalTranslate.ex_IpCopied, ": ").concat(ip),
            on: 'manual',
            position: 'top center'
          }).popup('show');
          setTimeout(function () {
            $label.popup('hide').popup('destroy');
          }, 2000);
        })["catch"](function (err) {
          console.error('Failed to copy IP:', err);
        });
      } else {
        // Fallback for older browsers
        var $temp = $('<input>');
        $('body').append($temp);
        $temp.val(ip).select();
        document.execCommand('copy');
        $temp.remove(); // Show feedback

        $label.transition('pulse');
        $label.removeClass('teal').addClass('green');
        setTimeout(function () {
          $label.removeClass('green').addClass('teal');
        }, 1000);
      }
    }); // Add cursor pointer style

    this.$activeDevicesList.find('.item .ui.label').css('cursor', 'pointer');
  },

  /**
   * Display historical data from API with device grouping
   */
  displayHistoricalData: function displayHistoricalData(historyData) {
    var _this4 = this;

    if (!this.$deviceHistoryList || !Array.isArray(historyData)) {
      return;
    }

    if (historyData.length === 0) {
      this.$deviceHistoryList.html("\n                <div class=\"ui placeholder segment\">\n                    <div class=\"ui icon header\">\n                        <i class=\"history icon\"></i>\n                        ".concat(globalTranslate.ex_NoHistoryAvailable, "\n                    </div>\n                </div>\n            "));
      return;
    } // Group history by device


    var deviceGroups = this.groupHistoryByDevice(historyData); // Build HTML for grouped display - simplified structure

    var historyHtml = '<div class="ui divided list">';
    Object.entries(deviceGroups).forEach(function (_ref, deviceIndex) {
      var _sessions$, _sessions$2;

      var _ref2 = _slicedToArray(_ref, 2),
          deviceKey = _ref2[0],
          sessions = _ref2[1];

      var separator = deviceKey.lastIndexOf('|');
      var userAgent = deviceKey.slice(0, separator);
      var ip = deviceKey.slice(separator + 1);
      var deviceName = userAgent || 'Unknown Device';
      var deviceIP = ip && ip !== 'Unknown' ? ip : '';
      var deviceId = "device-".concat(deviceIndex); // Get country information from the most recent session

      var country = SecurityUtils.escapeHtml((_sessions$ = sessions[0]) === null || _sessions$ === void 0 ? void 0 : _sessions$.country);
      var countryName = SecurityUtils.escapeHtml((_sessions$2 = sessions[0]) === null || _sessions$2 === void 0 ? void 0 : _sessions$2.countryName); // Build country flag HTML

      var countryFlagHtml = '';

      if (country && country !== 'LOCAL') {
        // International IP - show country flag
        countryFlagHtml = "<span class=\"country-flag\" data-content=\"".concat(countryName, "\" data-position=\"top center\" style=\"margin-left: 4px;\"><i class=\"flag ").concat(country.toLowerCase(), "\"></i></span>");
      } else if (country === 'LOCAL') {
        // Local network - show network icon instead of flag
        countryFlagHtml = "<span class=\"country-flag\" data-content=\"".concat(countryName, "\" data-position=\"top center\" style=\"margin-left: 4px; color: #999;\"><i class=\"ethernet icon\"></i></span>");
      } // Create timeline HTML for this device


      var timelineHtml = _this4.createDeviceTimeline(sessions, deviceId); // Device header - exactly as requested


      historyHtml += "\n                <div class=\"item\">\n                    <div class=\"content\">\n                        <div class=\"ui small header\">\n                            <i class=\"mobile alternate icon\"></i>\n                            <div class=\"content\">\n                                ".concat(SecurityUtils.escapeHtml(deviceName), "\n                                ").concat(deviceIP ? "<span style=\"color: grey; font-size:0.7em;\">".concat(SecurityUtils.escapeHtml(deviceIP), "</span>") : '', "\n                                ").concat(countryFlagHtml, "\n                            </div>\n                        </div>\n                        ").concat(timelineHtml, "\n                        <div class=\"description\">\n            "); // Sessions timeline - simplified

      sessions.forEach(function (session, index) {
        // Check event type to determine actual device status
        var isOnline = session.status === 'Available';
        var eventLabel = ''; // Handle device-specific events

        if (session.event_type === 'device_removed') {
          isOnline = false;
          eventLabel = " ".concat(globalTranslate.ex_DeviceDisconnected);
        } else if (session.event_type === 'device_added') {
          isOnline = true;
          eventLabel = " ".concat(globalTranslate.ex_DeviceConnected);
        }

        var rttLabel = _this4.getRttLabel(session.rtt); // Format datetime with date and time


        var datetime = _this4.formatDateTime(session.date || session.timestamp); // Use circular labels like in extensions list


        var statusClass = isOnline ? 'green' : 'grey';
        var statusTitle = isOnline ? 'Online' : 'Offline';
        var durationHtml = ''; // For the first (most recent) entry that is online, add live duration

        if (index === 0 && isOnline && session.event_type !== 'device_removed') {
          // Add data attribute with timestamp for live updating
          durationHtml = "<span class=\"ui grey text online-duration\" style=\"margin-left: 8px;\"\n                                          data-online-since=\"".concat(session.timestamp, "\">\n                                          ").concat(globalTranslate.ex_Online, " ").concat(_this4.calculateDurationFromNow(session.timestamp), "\n                                     </span>");
        } else {
          var _sessions;

          // Calculate static duration for historical entries
          var duration = _this4.calculateDuration(session.timestamp, (_sessions = sessions[index - 1]) === null || _sessions === void 0 ? void 0 : _sessions.timestamp); // Format duration with translation


          var durationText = duration && isOnline ? "".concat(globalTranslate.ex_Online, " ").concat(duration) : duration ? "".concat(globalTranslate.ex_Offline, " ").concat(duration) : '';

          if (durationText) {
            durationHtml = "<span class=\"ui grey text\" style=\"margin-left: 8px;\">".concat(durationText, "</span>");
          }
        }

        historyHtml += "\n                    <div class=\"ui small text\" style=\"margin: 6px 20px; display: flex; align-items: center;\">\n                        <div class=\"ui ".concat(statusClass, " empty circular label\"\n                             style=\"width: 8px; height: 8px; min-height: 8px; margin-right: 8px;\"\n                             title=\"").concat(statusTitle, "\">\n                        </div>\n                        ").concat(datetime, "\n                        ").concat(rttLabel, "\n                        ").concat(durationHtml || eventLabel, "\n                    </div>\n                ");
      });
      historyHtml += "\n                        </div>\n                    </div>\n                </div>\n            ";
    });
    historyHtml += '</div>';
    this.$deviceHistoryList.html(historyHtml); // Initialize timeline tooltips

    this.initializeTimelineTooltips();
  },

  /**
   * Group history events by device and sort by last event
   */
  groupHistoryByDevice: function groupHistoryByDevice(historyData) {
    var groups = {};
    historyData.forEach(function (entry) {
      // Create device key from user_agent and IP
      var deviceKey = 'Unknown|Unknown';

      if (entry.user_agent || entry.ip_address) {
        deviceKey = "".concat(entry.user_agent || 'Unknown', "|").concat(entry.ip_address || 'Unknown');
      } else if (entry.details) {
        // Try to extract device info from details
        var match = entry.details.match(/([\w\s.]+)\s*-\s*([\d.]+)/);

        if (match) {
          deviceKey = "".concat(match[1].trim(), "|").concat(match[2].trim());
        }
      }

      if (!groups[deviceKey]) {
        groups[deviceKey] = [];
      }

      groups[deviceKey].push(entry);
    }); // Sort sessions within each group by timestamp (newest first)

    Object.keys(groups).forEach(function (key) {
      groups[key].sort(function (a, b) {
        return b.timestamp - a.timestamp;
      });
    }); // Convert to array and sort by most recent event

    var sortedGroups = Object.entries(groups).sort(function (a, b) {
      var _a$1$, _b$1$;

      // Get the most recent timestamp from each group (first element since already sorted)
      var aLatest = ((_a$1$ = a[1][0]) === null || _a$1$ === void 0 ? void 0 : _a$1$.timestamp) || 0;
      var bLatest = ((_b$1$ = b[1][0]) === null || _b$1$ === void 0 ? void 0 : _b$1$.timestamp) || 0;
      return bLatest - aLatest;
    }); // Convert back to object with sorted keys

    var sortedObject = {};
    sortedGroups.forEach(function (_ref3) {
      var _ref4 = _slicedToArray(_ref3, 2),
          key = _ref4[0],
          value = _ref4[1];

      sortedObject[key] = value;
    });
    return sortedObject;
  },

  /**
   * Calculate duration between two timestamps
   */
  calculateDuration: function calculateDuration(currentTimestamp, previousTimestamp) {
    if (!previousTimestamp) return null;
    var diff = Math.abs(previousTimestamp - currentTimestamp);
    var minutes = Math.floor(diff / 60);
    var hours = Math.floor(minutes / 60);
    var days = Math.floor(hours / 24);

    if (days > 0) {
      return "".concat(days, "d ").concat(hours % 24, "h");
    } else if (hours > 0) {
      return "".concat(hours, "h ").concat(minutes % 60, "m");
    } else if (minutes > 0) {
      return "".concat(minutes, "m");
    } else {
      return "".concat(diff, "s");
    }
  },

  /**
   * Format time for display
   */
  formatTime: function formatTime(dateStr) {
    if (!dateStr) return ''; // If it's already a formatted date string like "2025-09-11 11:30:36"

    if (typeof dateStr === 'string' && dateStr.includes(' ')) {
      var timePart = dateStr.split(' ')[1];
      return timePart || dateStr;
    } // If it's a timestamp


    if (typeof dateStr === 'number') {
      var date = new Date(dateStr * 1000);
      return date.toLocaleTimeString();
    }

    return dateStr;
  },

  /**
   * Get RTT label with color coding
   */
  getRttLabel: function getRttLabel(rtt) {
    if (rtt === null || rtt === undefined || rtt <= 0) {
      return '';
    }

    var color = 'green';

    if (rtt > 150) {
      color = 'red';
    } else if (rtt > 50) {
      color = 'olive'; // yellow can be hard to see, olive is better
    }

    return "<span class=\"ui ".concat(color, " text\" style=\"margin-left: 8px;\">[RTT: ").concat(rtt.toFixed(0), "ms]</span>");
  },

  /**
   * Format datetime with date and time using interface language
   */
  formatDateTime: function formatDateTime(time) {
    if (!time) return '--:--';
    var date = new Date(typeof time === 'string' ? time : time * 1000);
    var now = new Date(); // Check if it's today

    var isToday = date.toDateString() === now.toDateString(); // Check if it's yesterday

    var yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    var isYesterday = date.toDateString() === yesterday.toDateString();
    var locale = SemanticLocalization.getUserLocale();
    var timeStr = date.toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    if (isToday) {
      return timeStr;
    } else if (isYesterday) {
      // Use translation for "Yesterday" if available
      var yesterdayText = globalTranslate.ex_Yesterday;
      return "".concat(yesterdayText, " ").concat(timeStr);
    } else {
      // Format date according to locale
      var dateStr = date.toLocaleDateString(locale, {
        day: '2-digit',
        month: '2-digit'
      });
      return "".concat(dateStr, " ").concat(timeStr);
    }
  },

  /**
   * Calculate duration from timestamp to now
   */
  calculateDurationFromNow: function calculateDurationFromNow(timestamp) {
    var now = Math.floor(Date.now() / 1000);
    var diff = now - timestamp;
    if (diff < 0) return '0s';
    var minutes = Math.floor(diff / 60);
    var hours = Math.floor(minutes / 60);
    var days = Math.floor(hours / 24);

    if (days > 0) {
      return "".concat(days, "d ").concat(hours % 24, "h");
    } else if (hours > 0) {
      return "".concat(hours, "h ").concat(minutes % 60, "m");
    } else if (minutes > 0) {
      return "".concat(minutes, "m");
    } else {
      return "".concat(diff, "s");
    }
  },

  /**
   * Start timer to update online durations
   */
  startDurationUpdateTimer: function startDurationUpdateTimer() {
    var _this5 = this;

    // Clear any existing timer
    if (this.updateTimer) {
      clearInterval(this.updateTimer);
    } // Update every 10 seconds


    this.updateTimer = setInterval(function () {
      _this5.updateOnlineDurations();
    }, 10000);
  },

  /**
   * Update all online duration displays
   */
  updateOnlineDurations: function updateOnlineDurations() {
    var _this$$deviceHistoryL,
        _this6 = this;

    var $durations = (_this$$deviceHistoryL = this.$deviceHistoryList) === null || _this$$deviceHistoryL === void 0 ? void 0 : _this$$deviceHistoryL.find('.online-duration[data-online-since]');

    if (!$durations || $durations.length === 0) {
      return;
    }

    $durations.each(function (index, element) {
      var $element = $(element);
      var onlineSince = parseInt($element.data('online-since'), 10);

      if (onlineSince) {
        var duration = _this6.calculateDurationFromNow(onlineSince);

        $element.text("".concat(globalTranslate.ex_Online, " ").concat(duration));
      }
    });
  },

  /**
   * Create timeline visualization for a device's history
   * @param {Array} sessions - Array of session events for the device
   * @param {String} deviceId - Unique identifier for the device
   * @returns {String} HTML for the timeline
   */
  createDeviceTimeline: function createDeviceTimeline(sessions, deviceId) {
    if (!sessions || sessions.length === 0) {
      return '';
    } // Get time range (last 24 hours)


    var now = Math.floor(Date.now() / 1000);
    var dayAgo = now - 24 * 60 * 60; // Filter sessions within last 24 hours (sessions are sorted newest first)

    var recentSessions = sessions.filter(function (s) {
      return s.timestamp >= dayAgo;
    });

    if (recentSessions.length === 0) {
      return ''; // No recent activity
    } // Create timeline segments (96 segments for 24 hours, 15 minutes each)


    var segmentDuration = 15 * 60; // 15 minutes in seconds

    var segments = 96;
    var segmentData = new Array(segments).fill('grey'); // Reverse sessions to process from oldest to newest

    var chronologicalSessions = _toConsumableArray(recentSessions).reverse(); // Process sessions to fill segments


    chronologicalSessions.forEach(function (session, index) {
      var nextSession = chronologicalSessions[index + 1]; // Next event in time

      var startTime = session.timestamp;
      var endTime = nextSession ? nextSession.timestamp : now; // Determine status color based on event type and status

      var color = 'grey'; // Check event type first

      if (session.event_type === 'device_added' || session.event_type === 'status_change') {
        // Device came online
        if (session.status === 'Available') {
          color = 'green';
        } else {
          color = 'grey';
        }
      } else if (session.event_type === 'device_removed') {
        // Device went offline - segments AFTER this event should be grey
        color = 'grey';
      } else if (session.status === 'Available') {
        // Default to available status
        color = 'green';
      } // Fill segments for this session period


      for (var time = startTime; time < endTime && time <= now; time += segmentDuration) {
        var segmentIndex = Math.floor((time - dayAgo) / segmentDuration);

        if (segmentIndex >= 0 && segmentIndex < segments) {
          segmentData[segmentIndex] = color;
        }
      }
    }); // Build timeline HTML

    var timelineHtml = "\n            <div class=\"device-timeline\" style=\"margin: 10px 0;\">\n                <div style=\"display: flex; width: 100%; height: 12px; background: #f3f4f5; border-radius: 3px; overflow: hidden;\">\n        ";
    segmentData.forEach(function (color, index) {
      var segmentWidth = 100 / segments;
      var bgColor = color === 'green' ? '#21ba45' : '#e8e8e8';
      var borderLeft = index > 0 ? '1px solid rgba(255,255,255,0.2)' : 'none'; // Calculate time for this segment

      var segmentTime = dayAgo + index * segmentDuration;
      var segmentDate = new Date(segmentTime * 1000); // Get user's locale

      var locale = SemanticLocalization.getUserLocale();
      var timeStr = segmentDate.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit'
      });
      timelineHtml += "\n                <div style=\"width: ".concat(segmentWidth, "%; height: 100%; background-color: ").concat(bgColor, ";\n                           box-sizing: border-box; border-left: ").concat(borderLeft, ";\"\n                     title=\"").concat(timeStr, " - ").concat(color === 'green' ? 'Online' : 'Offline', "\">\n                </div>\n            ");
    }); // Time labels with localization

    var hoursLabel = globalTranslate.ex_Hours_Short;
    timelineHtml += "\n                </div>\n                <div style=\"display: flex; justify-content: space-between; margin-top: 2px; font-size: 10px; color: #999;\">\n                    <span>24".concat(hoursLabel, "</span>\n                    <span>18").concat(hoursLabel, "</span>\n                    <span>12").concat(hoursLabel, "</span>\n                    <span>6").concat(hoursLabel, "</span>\n                    <span>").concat(globalTranslate.ex_Now, "</span>\n                </div>\n            </div>\n        ");
    return timelineHtml;
  },

  /**
   * Initialize timeline tooltips after rendering
   */
  initializeTimelineTooltips: function initializeTimelineTooltips() {
    var _this$$deviceHistoryL2, _this$$deviceHistoryL3;

    // Initialize Fomantic UI tooltips for timeline segments
    (_this$$deviceHistoryL2 = this.$deviceHistoryList) === null || _this$$deviceHistoryL2 === void 0 ? void 0 : _this$$deviceHistoryL2.find('.device-timeline [title]').popup({
      variation: 'mini',
      position: 'top center',
      delay: {
        show: 300,
        hide: 100
      }
    }); // Initialize popups for country flags in history

    (_this$$deviceHistoryL3 = this.$deviceHistoryList) === null || _this$$deviceHistoryL3 === void 0 ? void 0 : _this$$deviceHistoryL3.find('.country-flag').popup({
      hoverable: true,
      position: 'top center',
      delay: {
        show: 300,
        hide: 100
      }
    });
  },

  /**
   * Load authentication failure statistics and banned IPs
   */
  loadSecurityData: function loadSecurityData() {
    var _this7 = this;

    var extension = this.currentExtensionId;

    if (!extension) {
      return;
    } // Fetch auth failures via SipAPI


    SipAPI.getAuthFailureStats(extension, function (response) {
      if (response && response.result) {
        _this7.securityData = response.data || {};
      } else {
        _this7.securityData = {};
      } // Fetch banned IPs via FirewallAPI


      FirewallAPI.getBannedIps(function (bannedResponse) {
        if (bannedResponse && bannedResponse.result) {
          _this7.bannedIps = bannedResponse.data || {};
        } else {
          _this7.bannedIps = {};
        } // Render the combined data


        _this7.renderSecurityTable();
      });
    });
  },

  /**
   * Render security table with color-coded rows
   * Red row = banned IP, Green row = not banned
   */
  renderSecurityTable: function renderSecurityTable() {
    var _this8 = this;

    var tbody = this.$securityTable.find('tbody');
    tbody.empty();
    var failures = this.securityData;

    if (!failures || Object.keys(failures).length === 0) {
      this.$securityTable.hide();
      this.$noSecurityData.show();
      return;
    }

    this.$securityTable.show();
    this.$noSecurityData.hide(); // Iterate through failed auth IPs

    Object.entries(failures).forEach(function (_ref5) {
      var _ref6 = _slicedToArray(_ref5, 2),
          ip = _ref6[0],
          stats = _ref6[1];

      var isBanned = _this8.bannedIps.hasOwnProperty(ip); // Get country information if IP is banned


      var safeIp = SecurityUtils.escapeHtml(ip);
      var ipDisplay = safeIp;

      if (isBanned && _this8.bannedIps[ip]) {
        var ipData = _this8.bannedIps[ip];
        var country = SecurityUtils.escapeHtml(ipData.country);
        var countryName = SecurityUtils.escapeHtml(ipData.countryName);

        if (country) {
          // Add country flag with popup tooltip
          ipDisplay = "<span class=\"country-flag\" data-content=\"".concat(countryName, "\" data-position=\"top center\"><i class=\"flag ").concat(country.toLowerCase(), "\"></i></span>").concat(safeIp);
        }
      } // Use Fomantic UI table row states
      // 'negative' = red row (banned)


      var rowClass = isBanned ? 'negative' : '';
      var lastAttempt = new Date(stats.last_attempt * 1000).toLocaleString(); // Show unban button only for banned IPs

      var actionButton = isBanned ? "<button class=\"ui mini red icon button unban-ip\"\n                           data-ip=\"".concat(safeIp, "\"\n                           data-tooltip=\"").concat(globalTranslate.ex_SecurityUnban, "\"\n                           data-position=\"left center\">\n                       <i class=\"unlock icon\"></i>\n                   </button>") : '';
      var row = "\n                <tr class=\"".concat(rowClass, "\">\n                    <td><strong>").concat(ipDisplay, "</strong></td>\n                    <td>").concat(stats.count, "</td>\n                    <td>").concat(lastAttempt, "</td>\n                    <td class=\"center aligned\">").concat(actionButton, "</td>\n                </tr>\n            ");
      tbody.append(row);
    }); // Initialize tooltips for unban buttons

    this.$securityTable.find('[data-tooltip]').popup(); // Initialize popups for country flags

    this.$securityTable.find('.country-flag').popup({
      hoverable: true,
      position: 'top center',
      delay: {
        show: 300,
        hide: 100
      }
    }); // Bind unban button handlers

    this.$securityTable.find('.unban-ip').on('click', function (e) {
      _this8.handleUnbanClick(e);
    });
  },

  /**
   * Handle unban button click
   * @param {Event} e - Click event
   */
  handleUnbanClick: function handleUnbanClick(e) {
    e.preventDefault();
    var $button = $(e.currentTarget);
    var ip = $button.data('ip');

    if (!ip) {
      return;
    }

    $button.addClass('loading disabled'); // Call FirewallAPI to unban IP

    FirewallAPI.unbanIp(ip, function (response) {
      if (response && response.result) {
        // Just reload security data - table will update visually
        // Red row will become green row
        ExtensionModifyStatusMonitor.loadSecurityData();
      } else {
        // Only show error message
        var errorMsg = response && response.messages ? response.messages : {
          error: ['Failed to unban IP']
        };
        UserMessage.showMultiString(errorMsg);
        $button.removeClass('loading disabled');
      }
    });
  },

  /**
   * Cleanup on page unload
   */
  destroy: function destroy() {
    // Clear update timer
    if (this.updateTimer) {
      clearInterval(this.updateTimer);
      this.updateTimer = null;
    }

    if (typeof EventBus !== 'undefined') {
      EventBus.unsubscribe('extension-status');
    }

    this.isInitialized = false;
    this.currentExtensionId = null;
  }
}; // Export for use in extension-modify.js

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ExtensionModifyStatusMonitor;
}
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9FeHRlbnNpb25zL2V4dGVuc2lvbi1tb2RpZnktc3RhdHVzLW1vbml0b3IuanMiXSwibmFtZXMiOlsiRXh0ZW5zaW9uTW9kaWZ5U3RhdHVzTW9uaXRvciIsImNoYW5uZWxJZCIsImlzSW5pdGlhbGl6ZWQiLCJjdXJyZW50RXh0ZW5zaW9uSWQiLCIkc3RhdHVzTGFiZWwiLCIkYWN0aXZlRGV2aWNlc0xpc3QiLCIkZGV2aWNlSGlzdG9yeUxpc3QiLCIkc2VjdXJpdHlUYWJsZSIsIiRub1NlY3VyaXR5RGF0YSIsInNlY3VyaXR5RGF0YSIsImJhbm5lZElwcyIsInVwZGF0ZVRpbWVyIiwiaW5pdGlhbGl6ZSIsIiRpc05ld0ZpZWxkIiwiJCIsImlzTmV3IiwibGVuZ3RoIiwidmFsIiwiZXh0cmFjdEV4dGVuc2lvbklkIiwiY2FjaGVFbGVtZW50cyIsInN1YnNjcmliZVRvRXZlbnRzIiwibG9hZEluaXRpYWxTdGF0dXMiLCJsb2FkU2VjdXJpdHlEYXRhIiwic3RhcnREdXJhdGlvblVwZGF0ZVRpbWVyIiwiJG51bWJlckZpZWxkIiwiZXh0ZW5zaW9uTnVtYmVyIiwiaW5wdXRtYXNrIiwiZSIsInJlcGxhY2UiLCJ1cmxNYXRjaCIsIndpbmRvdyIsImxvY2F0aW9uIiwicGF0aG5hbWUiLCJtYXRjaCIsInNldFRpbWVvdXQiLCJTaXBBUEkiLCJnZXRTdGF0dXMiLCJyZXNwb25zZSIsInJlc3VsdCIsImRhdGEiLCJ1cGRhdGVTdGF0dXMiLCJsb2FkSGlzdG9yaWNhbERhdGEiLCJnZXRIaXN0b3J5IiwiaGlzdG9yeSIsImRpc3BsYXlIaXN0b3JpY2FsRGF0YSIsIkV2ZW50QnVzIiwic3Vic2NyaWJlIiwibWVzc2FnZSIsImhhbmRsZUV2ZW50QnVzTWVzc2FnZSIsImFkZEV2ZW50TGlzdGVuZXIiLCJzdGF0dXNlcyIsInN0YXR1c0RhdGEiLCJ1cGRhdGVTdGF0dXNMYWJlbCIsInN0YXR1cyIsInVwZGF0ZUFjdGl2ZURldmljZXMiLCJkZXZpY2VzIiwiY29sb3IiLCJnZXRDb2xvckZvclN0YXR1cyIsImxhYmVsIiwiZ2xvYmFsVHJhbnNsYXRlIiwicmVtb3ZlQ2xhc3MiLCJhZGRDbGFzcyIsImh0bWwiLCJBcnJheSIsImlzQXJyYXkiLCJleF9Ob0FjdGl2ZURldmljZXMiLCJkZXZpY2VzSHRtbCIsImZvckVhY2giLCJkZXZpY2UiLCJ1c2VyQWdlbnQiLCJ1c2VyX2FnZW50IiwiaXAiLCJjb250YWN0X2lwIiwicG9ydCIsImlwRGlzcGxheSIsInJ0dCIsInVuZGVmaW5lZCIsInRvRml4ZWQiLCJpZCIsIlNlY3VyaXR5VXRpbHMiLCJlc2NhcGVIdG1sIiwiYXR0YWNoRGV2aWNlQ2xpY2tIYW5kbGVycyIsImZpbmQiLCJvbiIsInByZXZlbnREZWZhdWx0IiwiJGxhYmVsIiwiJGl0ZW0iLCJjbG9zZXN0IiwiZGF0YUlkIiwic2xpY2UiLCJsYXN0SW5kZXhPZiIsIm5hdmlnYXRvciIsImNsaXBib2FyZCIsIndyaXRlVGV4dCIsInRoZW4iLCJ0cmFuc2l0aW9uIiwicG9wdXAiLCJjb250ZW50IiwiZXhfSXBDb3BpZWQiLCJwb3NpdGlvbiIsImVyciIsImNvbnNvbGUiLCJlcnJvciIsIiR0ZW1wIiwiYXBwZW5kIiwic2VsZWN0IiwiZG9jdW1lbnQiLCJleGVjQ29tbWFuZCIsInJlbW92ZSIsImNzcyIsImhpc3RvcnlEYXRhIiwiZXhfTm9IaXN0b3J5QXZhaWxhYmxlIiwiZGV2aWNlR3JvdXBzIiwiZ3JvdXBIaXN0b3J5QnlEZXZpY2UiLCJoaXN0b3J5SHRtbCIsIk9iamVjdCIsImVudHJpZXMiLCJkZXZpY2VJbmRleCIsImRldmljZUtleSIsInNlc3Npb25zIiwic2VwYXJhdG9yIiwiZGV2aWNlTmFtZSIsImRldmljZUlQIiwiZGV2aWNlSWQiLCJjb3VudHJ5IiwiY291bnRyeU5hbWUiLCJjb3VudHJ5RmxhZ0h0bWwiLCJ0b0xvd2VyQ2FzZSIsInRpbWVsaW5lSHRtbCIsImNyZWF0ZURldmljZVRpbWVsaW5lIiwic2Vzc2lvbiIsImluZGV4IiwiaXNPbmxpbmUiLCJldmVudExhYmVsIiwiZXZlbnRfdHlwZSIsImV4X0RldmljZURpc2Nvbm5lY3RlZCIsImV4X0RldmljZUNvbm5lY3RlZCIsInJ0dExhYmVsIiwiZ2V0UnR0TGFiZWwiLCJkYXRldGltZSIsImZvcm1hdERhdGVUaW1lIiwiZGF0ZSIsInRpbWVzdGFtcCIsInN0YXR1c0NsYXNzIiwic3RhdHVzVGl0bGUiLCJkdXJhdGlvbkh0bWwiLCJleF9PbmxpbmUiLCJjYWxjdWxhdGVEdXJhdGlvbkZyb21Ob3ciLCJkdXJhdGlvbiIsImNhbGN1bGF0ZUR1cmF0aW9uIiwiZHVyYXRpb25UZXh0IiwiZXhfT2ZmbGluZSIsImluaXRpYWxpemVUaW1lbGluZVRvb2x0aXBzIiwiZ3JvdXBzIiwiZW50cnkiLCJpcF9hZGRyZXNzIiwiZGV0YWlscyIsInRyaW0iLCJwdXNoIiwia2V5cyIsImtleSIsInNvcnQiLCJhIiwiYiIsInNvcnRlZEdyb3VwcyIsImFMYXRlc3QiLCJiTGF0ZXN0Iiwic29ydGVkT2JqZWN0IiwidmFsdWUiLCJjdXJyZW50VGltZXN0YW1wIiwicHJldmlvdXNUaW1lc3RhbXAiLCJkaWZmIiwiTWF0aCIsImFicyIsIm1pbnV0ZXMiLCJmbG9vciIsImhvdXJzIiwiZGF5cyIsImZvcm1hdFRpbWUiLCJkYXRlU3RyIiwiaW5jbHVkZXMiLCJ0aW1lUGFydCIsInNwbGl0IiwiRGF0ZSIsInRvTG9jYWxlVGltZVN0cmluZyIsInRpbWUiLCJub3ciLCJpc1RvZGF5IiwidG9EYXRlU3RyaW5nIiwieWVzdGVyZGF5Iiwic2V0RGF0ZSIsImdldERhdGUiLCJpc1llc3RlcmRheSIsImxvY2FsZSIsIlNlbWFudGljTG9jYWxpemF0aW9uIiwiZ2V0VXNlckxvY2FsZSIsInRpbWVTdHIiLCJob3VyIiwibWludXRlIiwic2Vjb25kIiwieWVzdGVyZGF5VGV4dCIsImV4X1llc3RlcmRheSIsInRvTG9jYWxlRGF0ZVN0cmluZyIsImRheSIsIm1vbnRoIiwiY2xlYXJJbnRlcnZhbCIsInNldEludGVydmFsIiwidXBkYXRlT25saW5lRHVyYXRpb25zIiwiJGR1cmF0aW9ucyIsImVhY2giLCJlbGVtZW50IiwiJGVsZW1lbnQiLCJvbmxpbmVTaW5jZSIsInBhcnNlSW50IiwidGV4dCIsImRheUFnbyIsInJlY2VudFNlc3Npb25zIiwiZmlsdGVyIiwicyIsInNlZ21lbnREdXJhdGlvbiIsInNlZ21lbnRzIiwic2VnbWVudERhdGEiLCJmaWxsIiwiY2hyb25vbG9naWNhbFNlc3Npb25zIiwicmV2ZXJzZSIsIm5leHRTZXNzaW9uIiwic3RhcnRUaW1lIiwiZW5kVGltZSIsInNlZ21lbnRJbmRleCIsInNlZ21lbnRXaWR0aCIsImJnQ29sb3IiLCJib3JkZXJMZWZ0Iiwic2VnbWVudFRpbWUiLCJzZWdtZW50RGF0ZSIsImhvdXJzTGFiZWwiLCJleF9Ib3Vyc19TaG9ydCIsImV4X05vdyIsInZhcmlhdGlvbiIsImRlbGF5Iiwic2hvdyIsImhpZGUiLCJob3ZlcmFibGUiLCJleHRlbnNpb24iLCJnZXRBdXRoRmFpbHVyZVN0YXRzIiwiRmlyZXdhbGxBUEkiLCJnZXRCYW5uZWRJcHMiLCJiYW5uZWRSZXNwb25zZSIsInJlbmRlclNlY3VyaXR5VGFibGUiLCJ0Ym9keSIsImVtcHR5IiwiZmFpbHVyZXMiLCJzdGF0cyIsImlzQmFubmVkIiwiaGFzT3duUHJvcGVydHkiLCJzYWZlSXAiLCJpcERhdGEiLCJyb3dDbGFzcyIsImxhc3RBdHRlbXB0IiwibGFzdF9hdHRlbXB0IiwidG9Mb2NhbGVTdHJpbmciLCJhY3Rpb25CdXR0b24iLCJleF9TZWN1cml0eVVuYmFuIiwicm93IiwiY291bnQiLCJoYW5kbGVVbmJhbkNsaWNrIiwiJGJ1dHRvbiIsImN1cnJlbnRUYXJnZXQiLCJ1bmJhbklwIiwiZXJyb3JNc2ciLCJtZXNzYWdlcyIsIlVzZXJNZXNzYWdlIiwic2hvd011bHRpU3RyaW5nIiwiZGVzdHJveSIsInVuc3Vic2NyaWJlIiwibW9kdWxlIiwiZXhwb3J0cyJdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUFBO0FBQ0E7QUFDQTtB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QUFQLEtBQWtCLFdBQWxCLElBQWlDQSxNQUFNLENBQUNDLE9BQTVDLEVBQXFEO0FBQ2pERCxFQUFBQSxNQUFNLENBQUNDLE9BQVAsR0FBaUJuUiw0QkFBakI7QUFDSCIsInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDI1IEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCBnbG9iYWxSb290VXJsLCBnbG9iYWxUcmFuc2xhdGUsIGdsb2JhbFdlYkFkbWluTGFuZ3VhZ2UsIEV2ZW50QnVzLCBTaXBBUEksIEZpcmV3YWxsQVBJLCBVc2VyTWVzc2FnZSwgU2VtYW50aWNMb2NhbGl6YXRpb24gKi9cblxuLyoqXG4gKiBFeHRlbnNpb24gTW9kaWZ5IFN0YXR1cyBNb25pdG9yXG4gKiBTaW1wbGlmaWVkIHN0YXR1cyBtb25pdG9yaW5nIGZvciBleHRlbnNpb24gbW9kaWZ5IHBhZ2U6XG4gKiAtIFNpbmdsZSBBUEkgY2FsbCBvbiBpbml0aWFsaXphdGlvblxuICogLSBSZWFsLXRpbWUgdXBkYXRlcyB2aWEgRXZlbnRCdXMgb25seVxuICogLSBObyBwZXJpb2RpYyBwb2xsaW5nXG4gKiAtIENsZWFuIGRldmljZSBsaXN0IGFuZCBoaXN0b3J5IGRpc3BsYXlcbiAqL1xuY29uc3QgRXh0ZW5zaW9uTW9kaWZ5U3RhdHVzTW9uaXRvciA9IHtcbiAgICBjaGFubmVsSWQ6ICdleHRlbnNpb24tc3RhdHVzJyxcbiAgICBpc0luaXRpYWxpemVkOiBmYWxzZSxcbiAgICBjdXJyZW50RXh0ZW5zaW9uSWQ6IG51bGwsXG4gICAgXG4gICAgLyoqXG4gICAgICogalF1ZXJ5IG9iamVjdHNcbiAgICAgKi9cbiAgICAkc3RhdHVzTGFiZWw6IG51bGwsXG4gICAgJGFjdGl2ZURldmljZXNMaXN0OiBudWxsLFxuICAgICRkZXZpY2VIaXN0b3J5TGlzdDogbnVsbCxcbiAgICAkc2VjdXJpdHlUYWJsZTogbnVsbCxcbiAgICAkbm9TZWN1cml0eURhdGE6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBTZWN1cml0eSBkYXRhXG4gICAgICovXG4gICAgc2VjdXJpdHlEYXRhOiB7fSxcbiAgICBiYW5uZWRJcHM6IHt9LFxuXG4gICAgLyoqXG4gICAgICogVXBkYXRlIGludGVydmFsIHRpbWVyXG4gICAgICovXG4gICAgdXBkYXRlVGltZXI6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHRoZSBleHRlbnNpb24gc3RhdHVzIG1vbml0b3JcbiAgICAgKi9cbiAgICBpbml0aWFsaXplKCkge1xuICAgICAgICBpZiAodGhpcy5pc0luaXRpYWxpemVkKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAvLyBDaGVjayBpZiB0aGlzIGlzIGEgbmV3IGV4dGVuc2lvbiAobm90IHlldCBzYXZlZCBpbiBkYXRhYmFzZSlcbiAgICAgICAgLy8gQ2hlY2sgaGlkZGVuIGZpZWxkIGRpcmVjdGx5IGluc3RlYWQgb2YgdXNpbmcgU2VtYW50aWMgVUkgZm9ybSBBUElcbiAgICAgICAgY29uc3QgJGlzTmV3RmllbGQgPSAkKCcjZXh0ZW5zaW9ucy1mb3JtIGlucHV0W25hbWU9XCJfaXNOZXdcIl0nKTtcbiAgICAgICAgY29uc3QgaXNOZXcgPSAkaXNOZXdGaWVsZC5sZW5ndGggPiAwICYmICRpc05ld0ZpZWxkLnZhbCgpID09PSAndHJ1ZSc7XG5cbiAgICAgICAgLy8gU2tpcCBzdGF0dXMgbW9uaXRvcmluZyBmb3IgbmV3IGV4dGVuc2lvbnNcbiAgICAgICAgaWYgKGlzTmV3KSB7XG4gICAgICAgICAgICB0aGlzLmlzSW5pdGlhbGl6ZWQgPSB0cnVlO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gR2V0IGV4dGVuc2lvbiBudW1iZXIgZnJvbSBmb3JtXG4gICAgICAgIHRoaXMuY3VycmVudEV4dGVuc2lvbklkID0gdGhpcy5leHRyYWN0RXh0ZW5zaW9uSWQoKTtcbiAgICAgICAgaWYgKCF0aGlzLmN1cnJlbnRFeHRlbnNpb25JZCkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQ2FjaGUgRE9NIGVsZW1lbnRzXG4gICAgICAgIHRoaXMuY2FjaGVFbGVtZW50cygpO1xuXG4gICAgICAgIC8vIFN1YnNjcmliZSB0byBFdmVudEJ1cyBmb3IgcmVhbC10aW1lIHVwZGF0ZXNcbiAgICAgICAgdGhpcy5zdWJzY3JpYmVUb0V2ZW50cygpO1xuXG4gICAgICAgIC8vIE1ha2Ugc2luZ2xlIGluaXRpYWwgQVBJIGNhbGxcbiAgICAgICAgdGhpcy5sb2FkSW5pdGlhbFN0YXR1cygpO1xuXG4gICAgICAgIC8vIExvYWQgc2VjdXJpdHkgZGF0YVxuICAgICAgICB0aGlzLmxvYWRTZWN1cml0eURhdGEoKTtcblxuICAgICAgICAvLyBTdGFydCB0aW1lciBmb3IgdXBkYXRpbmcgb25saW5lIGR1cmF0aW9uc1xuICAgICAgICB0aGlzLnN0YXJ0RHVyYXRpb25VcGRhdGVUaW1lcigpO1xuXG4gICAgICAgIHRoaXMuaXNJbml0aWFsaXplZCA9IHRydWU7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBFeHRyYWN0IGV4dGVuc2lvbiBJRCBmcm9tIHRoZSBmb3JtXG4gICAgICovXG4gICAgZXh0cmFjdEV4dGVuc2lvbklkKCkge1xuICAgICAgICAvLyBGaXJzdCwgdHJ5IHRvIGdldCB0aGUgcGhvbmUgbnVtYmVyIGZyb20gZm9ybSBmaWVsZCAocHJpbWFyeSlcbiAgICAgICAgY29uc3QgJG51bWJlckZpZWxkID0gJCgnaW5wdXRbbmFtZT1cIm51bWJlclwiXScpO1xuICAgICAgICBpZiAoJG51bWJlckZpZWxkLmxlbmd0aCAmJiAkbnVtYmVyRmllbGQudmFsKCkpIHtcbiAgICAgICAgICAgIC8vIFRyeSB0byBnZXQgdW5tYXNrZWQgdmFsdWUgaWYgaW5wdXRtYXNrIGlzIGFwcGxpZWRcbiAgICAgICAgICAgIGxldCBleHRlbnNpb25OdW1iZXI7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIENoZWNrIGlmIGlucHV0bWFzayBpcyBhdmFpbGFibGUgYW5kIGFwcGxpZWQgdG8gdGhlIGZpZWxkXG4gICAgICAgICAgICBpZiAodHlwZW9mICRudW1iZXJGaWVsZC5pbnB1dG1hc2sgPT09ICdmdW5jdGlvbicpIHtcbiAgICAgICAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgICAgICAgICAvLyBHZXQgdW5tYXNrZWQgdmFsdWUgKG9ubHkgdGhlIGFjdHVhbCBpbnB1dCB3aXRob3V0IG1hc2sgY2hhcmFjdGVycylcbiAgICAgICAgICAgICAgICAgICAgZXh0ZW5zaW9uTnVtYmVyID0gJG51bWJlckZpZWxkLmlucHV0bWFzaygndW5tYXNrZWR2YWx1ZScpO1xuICAgICAgICAgICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gRmFsbGJhY2sgaWYgaW5wdXRtYXNrIG1ldGhvZCBmYWlsc1xuICAgICAgICAgICAgICAgICAgICBleHRlbnNpb25OdW1iZXIgPSAkbnVtYmVyRmllbGQudmFsKCk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBleHRlbnNpb25OdW1iZXIgPSAkbnVtYmVyRmllbGQudmFsKCk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIENsZWFuIHVwIHRoZSB2YWx1ZSAtIHJlbW92ZSBhbnkgcmVtYWluaW5nIG1hc2sgY2hhcmFjdGVycyBsaWtlIHVuZGVyc2NvcmVcbiAgICAgICAgICAgIGV4dGVuc2lvbk51bWJlciA9IGV4dGVuc2lvbk51bWJlci5yZXBsYWNlKC9bXjAtOV0vZywgJycpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBPbmx5IHJldHVybiBpZiB3ZSBoYXZlIGFjdHVhbCBkaWdpdHNcbiAgICAgICAgICAgIGlmIChleHRlbnNpb25OdW1iZXIgJiYgZXh0ZW5zaW9uTnVtYmVyLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgICAgICByZXR1cm4gZXh0ZW5zaW9uTnVtYmVyO1xuICAgICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBGYWxsYmFjayB0byBVUkwgcGFyYW1ldGVyXG4gICAgICAgIGNvbnN0IHVybE1hdGNoID0gd2luZG93LmxvY2F0aW9uLnBhdGhuYW1lLm1hdGNoKC9cXC9leHRlbnNpb25zXFwvbW9kaWZ5XFwvKFxcZCspLyk7XG4gICAgICAgIGlmICh1cmxNYXRjaCAmJiB1cmxNYXRjaFsxXSkge1xuICAgICAgICAgICAgLy8gVGhpcyBpcyBkYXRhYmFzZSBJRCwgd2UgbmVlZCB0byB3YWl0IGZvciBmb3JtIHRvIGxvYWRcbiAgICAgICAgICAgIC8vIFdlJ2xsIGdldCB0aGUgYWN0dWFsIGV4dGVuc2lvbiBudW1iZXIgYWZ0ZXIgZm9ybSBsb2Fkc1xuICAgICAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIHJldHVybiBudWxsO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogQ2FjaGUgRE9NIGVsZW1lbnRzXG4gICAgICovXG4gICAgY2FjaGVFbGVtZW50cygpIHtcbiAgICAgICAgdGhpcy4kc3RhdHVzTGFiZWwgPSAkKCcjc3RhdHVzJyk7XG4gICAgICAgIHRoaXMuJGFjdGl2ZURldmljZXNMaXN0ID0gJCgnI2FjdGl2ZS1kZXZpY2VzLWxpc3QnKTtcbiAgICAgICAgdGhpcy4kZGV2aWNlSGlzdG9yeUxpc3QgPSAkKCcjZGV2aWNlLWhpc3RvcnktbGlzdCcpO1xuICAgICAgICB0aGlzLiRzZWN1cml0eVRhYmxlID0gJCgnI3NlY3VyaXR5LWZhaWxlZC1hdXRoLXRhYmxlJyk7XG4gICAgICAgIHRoaXMuJG5vU2VjdXJpdHlEYXRhID0gJCgnI25vLXNlY3VyaXR5LWRhdGEnKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIExvYWQgaW5pdGlhbCBzdGF0dXMgd2l0aCBzaW5nbGUgQVBJIGNhbGxcbiAgICAgKi9cbiAgICBsb2FkSW5pdGlhbFN0YXR1cygpIHtcbiAgICAgICAgLy8gUmUtY2hlY2sgZXh0ZW5zaW9uIElEIGFmdGVyIGZvcm0gbG9hZHNcbiAgICAgICAgaWYgKCF0aGlzLmN1cnJlbnRFeHRlbnNpb25JZCkge1xuICAgICAgICAgICAgdGhpcy5jdXJyZW50RXh0ZW5zaW9uSWQgPSB0aGlzLmV4dHJhY3RFeHRlbnNpb25JZCgpO1xuICAgICAgICAgICAgaWYgKCF0aGlzLmN1cnJlbnRFeHRlbnNpb25JZCkge1xuICAgICAgICAgICAgICAgIC8vIFRyeSBhZ2FpbiBhZnRlciBkZWxheSAoZm9ybSBtaWdodCBzdGlsbCBiZSBsb2FkaW5nKVxuICAgICAgICAgICAgICAgIHNldFRpbWVvdXQoKCkgPT4gdGhpcy5sb2FkSW5pdGlhbFN0YXR1cygpLCA1MDApO1xuICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgXG4gICAgICAgIC8vIE1ha2Ugc2luZ2xlIEFQSSBjYWxsIGZvciBjdXJyZW50IHN0YXR1c1xuICAgICAgICBTaXBBUEkuZ2V0U3RhdHVzKHRoaXMuY3VycmVudEV4dGVuc2lvbklkLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgJiYgcmVzcG9uc2UuZGF0YSkge1xuICAgICAgICAgICAgICAgIHRoaXMudXBkYXRlU3RhdHVzKHJlc3BvbnNlLmRhdGEpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEFsc28gbG9hZCBoaXN0b3JpY2FsIGRhdGFcbiAgICAgICAgdGhpcy5sb2FkSGlzdG9yaWNhbERhdGEoKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIExvYWQgaGlzdG9yaWNhbCBkYXRhIGZyb20gQVBJXG4gICAgICovXG4gICAgbG9hZEhpc3RvcmljYWxEYXRhKCkge1xuICAgICAgICBpZiAoIXRoaXMuY3VycmVudEV4dGVuc2lvbklkKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAvLyBGZXRjaCBoaXN0b3J5IGZyb20gQVBJXG4gICAgICAgIFNpcEFQSS5nZXRIaXN0b3J5KHRoaXMuY3VycmVudEV4dGVuc2lvbklkLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgJiYgcmVzcG9uc2UuZGF0YSAmJiByZXNwb25zZS5kYXRhLmhpc3RvcnkpIHtcbiAgICAgICAgICAgICAgICB0aGlzLmRpc3BsYXlIaXN0b3JpY2FsRGF0YShyZXNwb25zZS5kYXRhLmhpc3RvcnkpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFN1YnNjcmliZSB0byBFdmVudEJ1cyBmb3IgcmVhbC10aW1lIHVwZGF0ZXNcbiAgICAgKi9cbiAgICBzdWJzY3JpYmVUb0V2ZW50cygpIHtcbiAgICAgICAgaWYgKHR5cGVvZiBFdmVudEJ1cyAhPT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgIEV2ZW50QnVzLnN1YnNjcmliZSgnZXh0ZW5zaW9uLXN0YXR1cycsIChtZXNzYWdlKSA9PiB7XG4gICAgICAgICAgICAgICAgdGhpcy5oYW5kbGVFdmVudEJ1c01lc3NhZ2UobWVzc2FnZSk7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFJlZnJlc2ggc2VjdXJpdHkgZGF0YSBvbiBjb25maWcgY2hhbmdlc1xuICAgICAgICB3aW5kb3cuYWRkRXZlbnRMaXN0ZW5lcignQ29uZmlnRGF0YUNoYW5nZWQnLCAoKSA9PiB7XG4gICAgICAgICAgICB0aGlzLmxvYWRTZWN1cml0eURhdGEoKTtcbiAgICAgICAgfSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBIYW5kbGUgRXZlbnRCdXMgbWVzc2FnZVxuICAgICAqL1xuICAgIGhhbmRsZUV2ZW50QnVzTWVzc2FnZShtZXNzYWdlKSB7XG4gICAgICAgIGlmICghbWVzc2FnZSkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBFdmVudEJ1cyBub3cgc2VuZHMgZGF0YSBkaXJlY3RseSB3aXRob3V0IGRvdWJsZSBuZXN0aW5nXG4gICAgICAgIGNvbnN0IGRhdGEgPSBtZXNzYWdlO1xuICAgICAgICBpZiAoZGF0YS5zdGF0dXNlcyAmJiBkYXRhLnN0YXR1c2VzW3RoaXMuY3VycmVudEV4dGVuc2lvbklkXSkge1xuICAgICAgICAgICAgdGhpcy51cGRhdGVTdGF0dXMoZGF0YS5zdGF0dXNlc1t0aGlzLmN1cnJlbnRFeHRlbnNpb25JZF0pO1xuICAgICAgICB9XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBVcGRhdGUgc3RhdHVzIGRpc3BsYXlcbiAgICAgKi9cbiAgICB1cGRhdGVTdGF0dXMoc3RhdHVzRGF0YSkge1xuICAgICAgICBpZiAoIXN0YXR1c0RhdGEpIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gVXBkYXRlIHN0YXR1cyBsYWJlbFxuICAgICAgICB0aGlzLnVwZGF0ZVN0YXR1c0xhYmVsKHN0YXR1c0RhdGEuc3RhdHVzKTtcbiAgICAgICAgXG4gICAgICAgIC8vIFVwZGF0ZSBhY3RpdmUgZGV2aWNlc1xuICAgICAgICB0aGlzLnVwZGF0ZUFjdGl2ZURldmljZXMoc3RhdHVzRGF0YS5kZXZpY2VzIHx8IFtdKTtcbiAgICAgICAgXG4gICAgICAgIC8vIERvbid0IGFkZCB0byBoaXN0b3J5IC0gaGlzdG9yeSBpcyBsb2FkZWQgZnJvbSBBUEkgb25seVxuICAgICAgICAvLyB0aGlzLmFkZFRvSGlzdG9yeShzdGF0dXNEYXRhKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBzdGF0dXMgbGFiZWxcbiAgICAgKi9cbiAgICB1cGRhdGVTdGF0dXNMYWJlbChzdGF0dXMpIHtcbiAgICAgICAgaWYgKCF0aGlzLiRzdGF0dXNMYWJlbCkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICBjb25zdCBjb2xvciA9IHRoaXMuZ2V0Q29sb3JGb3JTdGF0dXMoc3RhdHVzKTtcbiAgICAgICAgY29uc3QgbGFiZWwgPSBnbG9iYWxUcmFuc2xhdGVbYGV4X1N0YXR1cyR7c3RhdHVzfWBdIHx8IHN0YXR1cztcbiAgICAgICAgXG4gICAgICAgIC8vIFJlbW92ZSBsb2FkaW5nIGNsYXNzIGFuZCB1cGRhdGUgY29udGVudFxuICAgICAgICB0aGlzLiRzdGF0dXNMYWJlbFxuICAgICAgICAgICAgLnJlbW92ZUNsYXNzKCdncmV5IGdyZWVuIHJlZCB5ZWxsb3cgbG9hZGluZycpXG4gICAgICAgICAgICAuYWRkQ2xhc3MoY29sb3IpXG4gICAgICAgICAgICAuaHRtbChgJHtsYWJlbH1gKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEdldCBjb2xvciBmb3Igc3RhdHVzIHZhbHVlXG4gICAgICovXG4gICAgZ2V0Q29sb3JGb3JTdGF0dXMoc3RhdHVzKSB7XG4gICAgICAgIHN3aXRjaCAoc3RhdHVzKSB7XG4gICAgICAgICAgICBjYXNlICdBdmFpbGFibGUnOlxuICAgICAgICAgICAgICAgIHJldHVybiAnZ3JlZW4nO1xuICAgICAgICAgICAgY2FzZSAnVW5hdmFpbGFibGUnOlxuICAgICAgICAgICAgICAgIHJldHVybiAnZ3JleSc7XG4gICAgICAgICAgICBjYXNlICdEaXNhYmxlZCc6XG4gICAgICAgICAgICAgICAgcmV0dXJuICdncmV5JztcbiAgICAgICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgICAgICAgcmV0dXJuICdncmV5JztcbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogVXBkYXRlIGFjdGl2ZSBkZXZpY2VzIGxpc3RcbiAgICAgKi9cbiAgICB1cGRhdGVBY3RpdmVEZXZpY2VzKGRldmljZXMpIHtcbiAgICAgICAgaWYgKCF0aGlzLiRhY3RpdmVEZXZpY2VzTGlzdCB8fCAhQXJyYXkuaXNBcnJheShkZXZpY2VzKSkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKGRldmljZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICB0aGlzLiRhY3RpdmVEZXZpY2VzTGlzdC5odG1sKGBcbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgcGxhY2Vob2xkZXIgc2VnbWVudFwiPlxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgaWNvbiBoZWFkZXJcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwiZGVza3RvcCBpY29uXCI+PC9pPlxuICAgICAgICAgICAgICAgICAgICAgICAgJHtnbG9iYWxUcmFuc2xhdGUuZXhfTm9BY3RpdmVEZXZpY2VzfVxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIGApO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBVc2UgbGlzdCB3aXRoIHRlYWwgbGFiZWxzIGxpa2UgdGhlIG9sZCBlbmRwb2ludC1saXN0XG4gICAgICAgIGxldCBkZXZpY2VzSHRtbCA9ICc8ZGl2IGNsYXNzPVwidWkgbGlzdFwiPic7XG4gICAgICAgIFxuICAgICAgICBkZXZpY2VzLmZvckVhY2goKGRldmljZSkgPT4ge1xuICAgICAgICAgICAgY29uc3QgdXNlckFnZW50ID0gZGV2aWNlLnVzZXJfYWdlbnQgfHwgJ1Vua25vd24nO1xuICAgICAgICAgICAgY29uc3QgaXAgPSBkZXZpY2UuaXAgfHwgZGV2aWNlLmNvbnRhY3RfaXAgfHwgJy0nO1xuICAgICAgICAgICAgY29uc3QgcG9ydCA9IGRldmljZS5wb3J0IHx8ICcnO1xuICAgICAgICAgICAgY29uc3QgaXBEaXNwbGF5ID0gcG9ydCA/IGAke2lwfToke3BvcnR9YCA6IGlwO1xuICAgICAgICAgICAgY29uc3QgcnR0ID0gZGV2aWNlLnJ0dCAhPT0gbnVsbCAmJiBkZXZpY2UucnR0ICE9PSB1bmRlZmluZWQgXG4gICAgICAgICAgICAgICAgPyBgICgke2RldmljZS5ydHQudG9GaXhlZCgyKX0gbXMpYCBcbiAgICAgICAgICAgICAgICA6ICcnO1xuICAgICAgICAgICAgY29uc3QgaWQgPSBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoYCR7dXNlckFnZW50fXwke2lwfWApO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICBkZXZpY2VzSHRtbCArPSBgXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIml0ZW1cIiBkYXRhLWlkPVwiJHtpZH1cIj5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIHRlYWwgbGFiZWxcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKHVzZXJBZ2VudCl9XG4gICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZGV0YWlsXCI+JHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoaXBEaXNwbGF5KX0ke3J0dH08L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICBgO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIGRldmljZXNIdG1sICs9ICc8L2Rpdj4nO1xuICAgICAgICB0aGlzLiRhY3RpdmVEZXZpY2VzTGlzdC5odG1sKGRldmljZXNIdG1sKTtcblxuICAgICAgICAvLyBBZGQgY2xpY2sgaGFuZGxlciB0byBjb3B5IElQIGFkZHJlc3NcbiAgICAgICAgdGhpcy5hdHRhY2hEZXZpY2VDbGlja0hhbmRsZXJzKCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEF0dGFjaCBjbGljayBoYW5kbGVycyB0byBkZXZpY2UgbGFiZWxzIGZvciBJUCBjb3B5aW5nXG4gICAgICovXG4gICAgYXR0YWNoRGV2aWNlQ2xpY2tIYW5kbGVycygpIHtcbiAgICAgICAgdGhpcy4kYWN0aXZlRGV2aWNlc0xpc3QuZmluZCgnLml0ZW0gLnVpLmxhYmVsJykub24oJ2NsaWNrJywgZnVuY3Rpb24oZSkge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuXG4gICAgICAgICAgICBjb25zdCAkbGFiZWwgPSAkKHRoaXMpO1xuICAgICAgICAgICAgY29uc3QgJGl0ZW0gPSAkbGFiZWwuY2xvc2VzdCgnLml0ZW0nKTtcbiAgICAgICAgICAgIGNvbnN0IGRhdGFJZCA9ICRpdGVtLmRhdGEoJ2lkJyk7XG5cbiAgICAgICAgICAgIGlmICghZGF0YUlkKSByZXR1cm47XG5cbiAgICAgICAgICAgIC8vIEV4dHJhY3QgSVAgZnJvbSBkYXRhLWlkIChmb3JtYXQ6IFwiVXNlckFnZW50fElQXCIpXG4gICAgICAgICAgICBjb25zdCBpcCA9IGRhdGFJZC5zbGljZShkYXRhSWQubGFzdEluZGV4T2YoJ3wnKSArIDEpO1xuXG4gICAgICAgICAgICBpZiAoIWlwIHx8IGlwID09PSAnLScpIHJldHVybjtcblxuICAgICAgICAgICAgLy8gQ29weSB0byBjbGlwYm9hcmQgdXNpbmcgdGhlIHNhbWUgbWV0aG9kIGFzIHBhc3N3b3JkIHdpZGdldFxuICAgICAgICAgICAgaWYgKG5hdmlnYXRvci5jbGlwYm9hcmQgJiYgbmF2aWdhdG9yLmNsaXBib2FyZC53cml0ZVRleHQpIHtcbiAgICAgICAgICAgICAgICBuYXZpZ2F0b3IuY2xpcGJvYXJkLndyaXRlVGV4dChpcCkudGhlbigoKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFNob3cgc3VjY2VzcyBmZWVkYmFja1xuICAgICAgICAgICAgICAgICAgICAkbGFiZWwudHJhbnNpdGlvbigncHVsc2UnKTtcblxuICAgICAgICAgICAgICAgICAgICAvLyBUZW1wb3JhcmlseSBjaGFuZ2UgdGhlIGxhYmVsIGNvbG9yIHRvIGluZGljYXRlIHN1Y2Nlc3NcbiAgICAgICAgICAgICAgICAgICAgJGxhYmVsLnJlbW92ZUNsYXNzKCd0ZWFsJykuYWRkQ2xhc3MoJ2dyZWVuJyk7XG4gICAgICAgICAgICAgICAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgICAgICAgICAgICAgICAgJGxhYmVsLnJlbW92ZUNsYXNzKCdncmVlbicpLmFkZENsYXNzKCd0ZWFsJyk7XG4gICAgICAgICAgICAgICAgICAgIH0sIDEwMDApO1xuXG4gICAgICAgICAgICAgICAgICAgIC8vIFNob3cgcG9wdXAgbWVzc2FnZVxuICAgICAgICAgICAgICAgICAgICAkbGFiZWwucG9wdXAoe1xuICAgICAgICAgICAgICAgICAgICAgICAgY29udGVudDogYCR7Z2xvYmFsVHJhbnNsYXRlLmV4X0lwQ29waWVkfTogJHtpcH1gLFxuICAgICAgICAgICAgICAgICAgICAgICAgb246ICdtYW51YWwnLFxuICAgICAgICAgICAgICAgICAgICAgICAgcG9zaXRpb246ICd0b3AgY2VudGVyJ1xuICAgICAgICAgICAgICAgICAgICB9KS5wb3B1cCgnc2hvdycpO1xuXG4gICAgICAgICAgICAgICAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgICAgICAgICAgICAgICAgJGxhYmVsLnBvcHVwKCdoaWRlJykucG9wdXAoJ2Rlc3Ryb3knKTtcbiAgICAgICAgICAgICAgICAgICAgfSwgMjAwMCk7XG4gICAgICAgICAgICAgICAgfSkuY2F0Y2goZXJyID0+IHtcbiAgICAgICAgICAgICAgICAgICAgY29uc29sZS5lcnJvcignRmFpbGVkIHRvIGNvcHkgSVA6JywgZXJyKTtcbiAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgLy8gRmFsbGJhY2sgZm9yIG9sZGVyIGJyb3dzZXJzXG4gICAgICAgICAgICAgICAgY29uc3QgJHRlbXAgPSAkKCc8aW5wdXQ+Jyk7XG4gICAgICAgICAgICAgICAgJCgnYm9keScpLmFwcGVuZCgkdGVtcCk7XG4gICAgICAgICAgICAgICAgJHRlbXAudmFsKGlwKS5zZWxlY3QoKTtcbiAgICAgICAgICAgICAgICBkb2N1bWVudC5leGVjQ29tbWFuZCgnY29weScpO1xuICAgICAgICAgICAgICAgICR0ZW1wLnJlbW92ZSgpO1xuXG4gICAgICAgICAgICAgICAgLy8gU2hvdyBmZWVkYmFja1xuICAgICAgICAgICAgICAgICRsYWJlbC50cmFuc2l0aW9uKCdwdWxzZScpO1xuICAgICAgICAgICAgICAgICRsYWJlbC5yZW1vdmVDbGFzcygndGVhbCcpLmFkZENsYXNzKCdncmVlbicpO1xuICAgICAgICAgICAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgICAgICAgICAgICAkbGFiZWwucmVtb3ZlQ2xhc3MoJ2dyZWVuJykuYWRkQ2xhc3MoJ3RlYWwnKTtcbiAgICAgICAgICAgICAgICB9LCAxMDAwKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gQWRkIGN1cnNvciBwb2ludGVyIHN0eWxlXG4gICAgICAgIHRoaXMuJGFjdGl2ZURldmljZXNMaXN0LmZpbmQoJy5pdGVtIC51aS5sYWJlbCcpLmNzcygnY3Vyc29yJywgJ3BvaW50ZXInKTtcbiAgICB9LFxuXG5cbiAgICAvKipcbiAgICAgKiBEaXNwbGF5IGhpc3RvcmljYWwgZGF0YSBmcm9tIEFQSSB3aXRoIGRldmljZSBncm91cGluZ1xuICAgICAqL1xuICAgIGRpc3BsYXlIaXN0b3JpY2FsRGF0YShoaXN0b3J5RGF0YSkge1xuICAgICAgICBpZiAoIXRoaXMuJGRldmljZUhpc3RvcnlMaXN0IHx8ICFBcnJheS5pc0FycmF5KGhpc3RvcnlEYXRhKSkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKGhpc3RvcnlEYXRhLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgdGhpcy4kZGV2aWNlSGlzdG9yeUxpc3QuaHRtbChgXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIHBsYWNlaG9sZGVyIHNlZ21lbnRcIj5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIGljb24gaGVhZGVyXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cImhpc3RvcnkgaWNvblwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICR7Z2xvYmFsVHJhbnNsYXRlLmV4X05vSGlzdG9yeUF2YWlsYWJsZX1cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICBgKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEdyb3VwIGhpc3RvcnkgYnkgZGV2aWNlXG4gICAgICAgIGNvbnN0IGRldmljZUdyb3VwcyA9IHRoaXMuZ3JvdXBIaXN0b3J5QnlEZXZpY2UoaGlzdG9yeURhdGEpO1xuXG4gICAgICAgIC8vIEJ1aWxkIEhUTUwgZm9yIGdyb3VwZWQgZGlzcGxheSAtIHNpbXBsaWZpZWQgc3RydWN0dXJlXG4gICAgICAgIGxldCBoaXN0b3J5SHRtbCA9ICc8ZGl2IGNsYXNzPVwidWkgZGl2aWRlZCBsaXN0XCI+JztcblxuICAgICAgICBPYmplY3QuZW50cmllcyhkZXZpY2VHcm91cHMpLmZvckVhY2goKFtkZXZpY2VLZXksIHNlc3Npb25zXSwgZGV2aWNlSW5kZXgpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IHNlcGFyYXRvciA9IGRldmljZUtleS5sYXN0SW5kZXhPZignfCcpO1xuICAgICAgICAgICAgY29uc3QgdXNlckFnZW50ID0gZGV2aWNlS2V5LnNsaWNlKDAsIHNlcGFyYXRvcik7XG4gICAgICAgICAgICBjb25zdCBpcCA9IGRldmljZUtleS5zbGljZShzZXBhcmF0b3IgKyAxKTtcbiAgICAgICAgICAgIGNvbnN0IGRldmljZU5hbWUgPSB1c2VyQWdlbnQgfHwgJ1Vua25vd24gRGV2aWNlJztcbiAgICAgICAgICAgIGNvbnN0IGRldmljZUlQID0gKGlwICYmIGlwICE9PSAnVW5rbm93bicpID8gaXAgOiAnJztcbiAgICAgICAgICAgIGNvbnN0IGRldmljZUlkID0gYGRldmljZS0ke2RldmljZUluZGV4fWA7XG5cbiAgICAgICAgICAgIC8vIEdldCBjb3VudHJ5IGluZm9ybWF0aW9uIGZyb20gdGhlIG1vc3QgcmVjZW50IHNlc3Npb25cbiAgICAgICAgICAgIGNvbnN0IGNvdW50cnkgPSBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoc2Vzc2lvbnNbMF0/LmNvdW50cnkpO1xuICAgICAgICAgICAgY29uc3QgY291bnRyeU5hbWUgPSBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoc2Vzc2lvbnNbMF0/LmNvdW50cnlOYW1lKTtcblxuICAgICAgICAgICAgLy8gQnVpbGQgY291bnRyeSBmbGFnIEhUTUxcbiAgICAgICAgICAgIGxldCBjb3VudHJ5RmxhZ0h0bWwgPSAnJztcbiAgICAgICAgICAgIGlmIChjb3VudHJ5ICYmIGNvdW50cnkgIT09ICdMT0NBTCcpIHtcbiAgICAgICAgICAgICAgICAvLyBJbnRlcm5hdGlvbmFsIElQIC0gc2hvdyBjb3VudHJ5IGZsYWdcbiAgICAgICAgICAgICAgICBjb3VudHJ5RmxhZ0h0bWwgPSBgPHNwYW4gY2xhc3M9XCJjb3VudHJ5LWZsYWdcIiBkYXRhLWNvbnRlbnQ9XCIke2NvdW50cnlOYW1lfVwiIGRhdGEtcG9zaXRpb249XCJ0b3AgY2VudGVyXCIgc3R5bGU9XCJtYXJnaW4tbGVmdDogNHB4O1wiPjxpIGNsYXNzPVwiZmxhZyAke2NvdW50cnkudG9Mb3dlckNhc2UoKX1cIj48L2k+PC9zcGFuPmA7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKGNvdW50cnkgPT09ICdMT0NBTCcpIHtcbiAgICAgICAgICAgICAgICAvLyBMb2NhbCBuZXR3b3JrIC0gc2hvdyBuZXR3b3JrIGljb24gaW5zdGVhZCBvZiBmbGFnXG4gICAgICAgICAgICAgICAgY291bnRyeUZsYWdIdG1sID0gYDxzcGFuIGNsYXNzPVwiY291bnRyeS1mbGFnXCIgZGF0YS1jb250ZW50PVwiJHtjb3VudHJ5TmFtZX1cIiBkYXRhLXBvc2l0aW9uPVwidG9wIGNlbnRlclwiIHN0eWxlPVwibWFyZ2luLWxlZnQ6IDRweDsgY29sb3I6ICM5OTk7XCI+PGkgY2xhc3M9XCJldGhlcm5ldCBpY29uXCI+PC9pPjwvc3Bhbj5gO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBDcmVhdGUgdGltZWxpbmUgSFRNTCBmb3IgdGhpcyBkZXZpY2VcbiAgICAgICAgICAgIGNvbnN0IHRpbWVsaW5lSHRtbCA9IHRoaXMuY3JlYXRlRGV2aWNlVGltZWxpbmUoc2Vzc2lvbnMsIGRldmljZUlkKTtcblxuICAgICAgICAgICAgLy8gRGV2aWNlIGhlYWRlciAtIGV4YWN0bHkgYXMgcmVxdWVzdGVkXG4gICAgICAgICAgICBoaXN0b3J5SHRtbCArPSBgXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIml0ZW1cIj5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNvbnRlbnRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSBzbWFsbCBoZWFkZXJcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cIm1vYmlsZSBhbHRlcm5hdGUgaWNvblwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY29udGVudFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChkZXZpY2VOYW1lKX1cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgJHtkZXZpY2VJUCA/IGA8c3BhbiBzdHlsZT1cImNvbG9yOiBncmV5OyBmb250LXNpemU6MC43ZW07XCI+JHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZGV2aWNlSVApfTwvc3Bhbj5gIDogJyd9XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICR7Y291bnRyeUZsYWdIdG1sfVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICAke3RpbWVsaW5lSHRtbH1cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJkZXNjcmlwdGlvblwiPlxuICAgICAgICAgICAgYDtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gU2Vzc2lvbnMgdGltZWxpbmUgLSBzaW1wbGlmaWVkXG4gICAgICAgICAgICBzZXNzaW9ucy5mb3JFYWNoKChzZXNzaW9uLCBpbmRleCkgPT4ge1xuICAgICAgICAgICAgICAgIC8vIENoZWNrIGV2ZW50IHR5cGUgdG8gZGV0ZXJtaW5lIGFjdHVhbCBkZXZpY2Ugc3RhdHVzXG4gICAgICAgICAgICAgICAgbGV0IGlzT25saW5lID0gc2Vzc2lvbi5zdGF0dXMgPT09ICdBdmFpbGFibGUnO1xuICAgICAgICAgICAgICAgIGxldCBldmVudExhYmVsID0gJyc7XG5cbiAgICAgICAgICAgICAgICAvLyBIYW5kbGUgZGV2aWNlLXNwZWNpZmljIGV2ZW50c1xuICAgICAgICAgICAgICAgIGlmIChzZXNzaW9uLmV2ZW50X3R5cGUgPT09ICdkZXZpY2VfcmVtb3ZlZCcpIHtcbiAgICAgICAgICAgICAgICAgICAgaXNPbmxpbmUgPSBmYWxzZTtcbiAgICAgICAgICAgICAgICAgICAgZXZlbnRMYWJlbCA9IGAgJHtnbG9iYWxUcmFuc2xhdGUuZXhfRGV2aWNlRGlzY29ubmVjdGVkfWA7XG4gICAgICAgICAgICAgICAgfSBlbHNlIGlmIChzZXNzaW9uLmV2ZW50X3R5cGUgPT09ICdkZXZpY2VfYWRkZWQnKSB7XG4gICAgICAgICAgICAgICAgICAgIGlzT25saW5lID0gdHJ1ZTtcbiAgICAgICAgICAgICAgICAgICAgZXZlbnRMYWJlbCA9IGAgJHtnbG9iYWxUcmFuc2xhdGUuZXhfRGV2aWNlQ29ubmVjdGVkfWA7XG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgY29uc3QgcnR0TGFiZWwgPSB0aGlzLmdldFJ0dExhYmVsKHNlc3Npb24ucnR0KTtcbiAgICAgICAgICAgICAgICAvLyBGb3JtYXQgZGF0ZXRpbWUgd2l0aCBkYXRlIGFuZCB0aW1lXG4gICAgICAgICAgICAgICAgY29uc3QgZGF0ZXRpbWUgPSB0aGlzLmZvcm1hdERhdGVUaW1lKHNlc3Npb24uZGF0ZSB8fCBzZXNzaW9uLnRpbWVzdGFtcCk7XG5cbiAgICAgICAgICAgICAgICAvLyBVc2UgY2lyY3VsYXIgbGFiZWxzIGxpa2UgaW4gZXh0ZW5zaW9ucyBsaXN0XG4gICAgICAgICAgICAgICAgY29uc3Qgc3RhdHVzQ2xhc3MgPSBpc09ubGluZSA/ICdncmVlbicgOiAnZ3JleSc7XG4gICAgICAgICAgICAgICAgY29uc3Qgc3RhdHVzVGl0bGUgPSBpc09ubGluZSA/ICdPbmxpbmUnIDogJ09mZmxpbmUnO1xuXG4gICAgICAgICAgICAgICAgbGV0IGR1cmF0aW9uSHRtbCA9ICcnO1xuICAgICAgICAgICAgICAgIC8vIEZvciB0aGUgZmlyc3QgKG1vc3QgcmVjZW50KSBlbnRyeSB0aGF0IGlzIG9ubGluZSwgYWRkIGxpdmUgZHVyYXRpb25cbiAgICAgICAgICAgICAgICBpZiAoaW5kZXggPT09IDAgJiYgaXNPbmxpbmUgJiYgc2Vzc2lvbi5ldmVudF90eXBlICE9PSAnZGV2aWNlX3JlbW92ZWQnKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIEFkZCBkYXRhIGF0dHJpYnV0ZSB3aXRoIHRpbWVzdGFtcCBmb3IgbGl2ZSB1cGRhdGluZ1xuICAgICAgICAgICAgICAgICAgICBkdXJhdGlvbkh0bWwgPSBgPHNwYW4gY2xhc3M9XCJ1aSBncmV5IHRleHQgb25saW5lLWR1cmF0aW9uXCIgc3R5bGU9XCJtYXJnaW4tbGVmdDogOHB4O1wiXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBkYXRhLW9ubGluZS1zaW5jZT1cIiR7c2Vzc2lvbi50aW1lc3RhbXB9XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAke2dsb2JhbFRyYW5zbGF0ZS5leF9PbmxpbmV9ICR7dGhpcy5jYWxjdWxhdGVEdXJhdGlvbkZyb21Ob3coc2Vzc2lvbi50aW1lc3RhbXApfVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvc3Bhbj5gO1xuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIENhbGN1bGF0ZSBzdGF0aWMgZHVyYXRpb24gZm9yIGhpc3RvcmljYWwgZW50cmllc1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBkdXJhdGlvbiA9IHRoaXMuY2FsY3VsYXRlRHVyYXRpb24oc2Vzc2lvbi50aW1lc3RhbXAsIHNlc3Npb25zW2luZGV4IC0gMV0/LnRpbWVzdGFtcCk7XG4gICAgICAgICAgICAgICAgICAgIC8vIEZvcm1hdCBkdXJhdGlvbiB3aXRoIHRyYW5zbGF0aW9uXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGR1cmF0aW9uVGV4dCA9IGR1cmF0aW9uICYmIGlzT25saW5lXG4gICAgICAgICAgICAgICAgICAgICAgICA/IGAke2dsb2JhbFRyYW5zbGF0ZS5leF9PbmxpbmV9ICR7ZHVyYXRpb259YFxuICAgICAgICAgICAgICAgICAgICAgICAgOiBkdXJhdGlvblxuICAgICAgICAgICAgICAgICAgICAgICAgICAgID8gYCR7Z2xvYmFsVHJhbnNsYXRlLmV4X09mZmxpbmV9ICR7ZHVyYXRpb259YFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDogJyc7XG5cbiAgICAgICAgICAgICAgICAgICAgaWYgKGR1cmF0aW9uVGV4dCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgZHVyYXRpb25IdG1sID0gYDxzcGFuIGNsYXNzPVwidWkgZ3JleSB0ZXh0XCIgc3R5bGU9XCJtYXJnaW4tbGVmdDogOHB4O1wiPiR7ZHVyYXRpb25UZXh0fTwvc3Bhbj5gO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgaGlzdG9yeUh0bWwgKz0gYFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgc21hbGwgdGV4dFwiIHN0eWxlPVwibWFyZ2luOiA2cHggMjBweDsgZGlzcGxheTogZmxleDsgYWxpZ24taXRlbXM6IGNlbnRlcjtcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSAke3N0YXR1c0NsYXNzfSBlbXB0eSBjaXJjdWxhciBsYWJlbFwiXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgIHN0eWxlPVwid2lkdGg6IDhweDsgaGVpZ2h0OiA4cHg7IG1pbi1oZWlnaHQ6IDhweDsgbWFyZ2luLXJpZ2h0OiA4cHg7XCJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgdGl0bGU9XCIke3N0YXR1c1RpdGxlfVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICAke2RhdGV0aW1lfVxuICAgICAgICAgICAgICAgICAgICAgICAgJHtydHRMYWJlbH1cbiAgICAgICAgICAgICAgICAgICAgICAgICR7ZHVyYXRpb25IdG1sIHx8IGV2ZW50TGFiZWx9XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIGA7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgaGlzdG9yeUh0bWwgKz0gYFxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgYDtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgaGlzdG9yeUh0bWwgKz0gJzwvZGl2Pic7XG4gICAgICAgIHRoaXMuJGRldmljZUhpc3RvcnlMaXN0Lmh0bWwoaGlzdG9yeUh0bWwpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgdGltZWxpbmUgdG9vbHRpcHNcbiAgICAgICAgdGhpcy5pbml0aWFsaXplVGltZWxpbmVUb29sdGlwcygpO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogR3JvdXAgaGlzdG9yeSBldmVudHMgYnkgZGV2aWNlIGFuZCBzb3J0IGJ5IGxhc3QgZXZlbnRcbiAgICAgKi9cbiAgICBncm91cEhpc3RvcnlCeURldmljZShoaXN0b3J5RGF0YSkge1xuICAgICAgICBjb25zdCBncm91cHMgPSB7fTtcblxuICAgICAgICBoaXN0b3J5RGF0YS5mb3JFYWNoKGVudHJ5ID0+IHtcbiAgICAgICAgICAgIC8vIENyZWF0ZSBkZXZpY2Uga2V5IGZyb20gdXNlcl9hZ2VudCBhbmQgSVBcbiAgICAgICAgICAgIGxldCBkZXZpY2VLZXkgPSAnVW5rbm93bnxVbmtub3duJztcblxuICAgICAgICAgICAgaWYgKGVudHJ5LnVzZXJfYWdlbnQgfHwgZW50cnkuaXBfYWRkcmVzcykge1xuICAgICAgICAgICAgICAgIGRldmljZUtleSA9IGAke2VudHJ5LnVzZXJfYWdlbnQgfHwgJ1Vua25vd24nfXwke2VudHJ5LmlwX2FkZHJlc3MgfHwgJ1Vua25vd24nfWA7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKGVudHJ5LmRldGFpbHMpIHtcbiAgICAgICAgICAgICAgICAvLyBUcnkgdG8gZXh0cmFjdCBkZXZpY2UgaW5mbyBmcm9tIGRldGFpbHNcbiAgICAgICAgICAgICAgICBjb25zdCBtYXRjaCA9IGVudHJ5LmRldGFpbHMubWF0Y2goLyhbXFx3XFxzLl0rKVxccyotXFxzKihbXFxkLl0rKS8pO1xuICAgICAgICAgICAgICAgIGlmIChtYXRjaCkge1xuICAgICAgICAgICAgICAgICAgICBkZXZpY2VLZXkgPSBgJHttYXRjaFsxXS50cmltKCl9fCR7bWF0Y2hbMl0udHJpbSgpfWA7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICBpZiAoIWdyb3Vwc1tkZXZpY2VLZXldKSB7XG4gICAgICAgICAgICAgICAgZ3JvdXBzW2RldmljZUtleV0gPSBbXTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgZ3JvdXBzW2RldmljZUtleV0ucHVzaChlbnRyeSk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFNvcnQgc2Vzc2lvbnMgd2l0aGluIGVhY2ggZ3JvdXAgYnkgdGltZXN0YW1wIChuZXdlc3QgZmlyc3QpXG4gICAgICAgIE9iamVjdC5rZXlzKGdyb3VwcykuZm9yRWFjaChrZXkgPT4ge1xuICAgICAgICAgICAgZ3JvdXBzW2tleV0uc29ydCgoYSwgYikgPT4gYi50aW1lc3RhbXAgLSBhLnRpbWVzdGFtcCk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIENvbnZlcnQgdG8gYXJyYXkgYW5kIHNvcnQgYnkgbW9zdCByZWNlbnQgZXZlbnRcbiAgICAgICAgY29uc3Qgc29ydGVkR3JvdXBzID0gT2JqZWN0LmVudHJpZXMoZ3JvdXBzKVxuICAgICAgICAgICAgLnNvcnQoKGEsIGIpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBHZXQgdGhlIG1vc3QgcmVjZW50IHRpbWVzdGFtcCBmcm9tIGVhY2ggZ3JvdXAgKGZpcnN0IGVsZW1lbnQgc2luY2UgYWxyZWFkeSBzb3J0ZWQpXG4gICAgICAgICAgICAgICAgY29uc3QgYUxhdGVzdCA9IGFbMV1bMF0/LnRpbWVzdGFtcCB8fCAwO1xuICAgICAgICAgICAgICAgIGNvbnN0IGJMYXRlc3QgPSBiWzFdWzBdPy50aW1lc3RhbXAgfHwgMDtcbiAgICAgICAgICAgICAgICByZXR1cm4gYkxhdGVzdCAtIGFMYXRlc3Q7XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAvLyBDb252ZXJ0IGJhY2sgdG8gb2JqZWN0IHdpdGggc29ydGVkIGtleXNcbiAgICAgICAgY29uc3Qgc29ydGVkT2JqZWN0ID0ge307XG4gICAgICAgIHNvcnRlZEdyb3Vwcy5mb3JFYWNoKChba2V5LCB2YWx1ZV0pID0+IHtcbiAgICAgICAgICAgIHNvcnRlZE9iamVjdFtrZXldID0gdmFsdWU7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIHJldHVybiBzb3J0ZWRPYmplY3Q7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBDYWxjdWxhdGUgZHVyYXRpb24gYmV0d2VlbiB0d28gdGltZXN0YW1wc1xuICAgICAqL1xuICAgIGNhbGN1bGF0ZUR1cmF0aW9uKGN1cnJlbnRUaW1lc3RhbXAsIHByZXZpb3VzVGltZXN0YW1wKSB7XG4gICAgICAgIGlmICghcHJldmlvdXNUaW1lc3RhbXApIHJldHVybiBudWxsO1xuICAgICAgICBcbiAgICAgICAgY29uc3QgZGlmZiA9IE1hdGguYWJzKHByZXZpb3VzVGltZXN0YW1wIC0gY3VycmVudFRpbWVzdGFtcCk7XG4gICAgICAgIGNvbnN0IG1pbnV0ZXMgPSBNYXRoLmZsb29yKGRpZmYgLyA2MCk7XG4gICAgICAgIGNvbnN0IGhvdXJzID0gTWF0aC5mbG9vcihtaW51dGVzIC8gNjApO1xuICAgICAgICBjb25zdCBkYXlzID0gTWF0aC5mbG9vcihob3VycyAvIDI0KTtcbiAgICAgICAgXG4gICAgICAgIGlmIChkYXlzID4gMCkge1xuICAgICAgICAgICAgcmV0dXJuIGAke2RheXN9ZCAke2hvdXJzICUgMjR9aGA7XG4gICAgICAgIH0gZWxzZSBpZiAoaG91cnMgPiAwKSB7XG4gICAgICAgICAgICByZXR1cm4gYCR7aG91cnN9aCAke21pbnV0ZXMgJSA2MH1tYDtcbiAgICAgICAgfSBlbHNlIGlmIChtaW51dGVzID4gMCkge1xuICAgICAgICAgICAgcmV0dXJuIGAke21pbnV0ZXN9bWA7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICByZXR1cm4gYCR7ZGlmZn1zYDtcbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogRm9ybWF0IHRpbWUgZm9yIGRpc3BsYXlcbiAgICAgKi9cbiAgICBmb3JtYXRUaW1lKGRhdGVTdHIpIHtcbiAgICAgICAgaWYgKCFkYXRlU3RyKSByZXR1cm4gJyc7XG4gICAgICAgIFxuICAgICAgICAvLyBJZiBpdCdzIGFscmVhZHkgYSBmb3JtYXR0ZWQgZGF0ZSBzdHJpbmcgbGlrZSBcIjIwMjUtMDktMTEgMTE6MzA6MzZcIlxuICAgICAgICBpZiAodHlwZW9mIGRhdGVTdHIgPT09ICdzdHJpbmcnICYmIGRhdGVTdHIuaW5jbHVkZXMoJyAnKSkge1xuICAgICAgICAgICAgY29uc3QgdGltZVBhcnQgPSBkYXRlU3RyLnNwbGl0KCcgJylbMV07XG4gICAgICAgICAgICByZXR1cm4gdGltZVBhcnQgfHwgZGF0ZVN0cjtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gSWYgaXQncyBhIHRpbWVzdGFtcFxuICAgICAgICBpZiAodHlwZW9mIGRhdGVTdHIgPT09ICdudW1iZXInKSB7XG4gICAgICAgICAgICBjb25zdCBkYXRlID0gbmV3IERhdGUoZGF0ZVN0ciAqIDEwMDApO1xuICAgICAgICAgICAgcmV0dXJuIGRhdGUudG9Mb2NhbGVUaW1lU3RyaW5nKCk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIHJldHVybiBkYXRlU3RyO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogR2V0IFJUVCBsYWJlbCB3aXRoIGNvbG9yIGNvZGluZ1xuICAgICAqL1xuICAgIGdldFJ0dExhYmVsKHJ0dCkge1xuICAgICAgICBpZiAocnR0ID09PSBudWxsIHx8IHJ0dCA9PT0gdW5kZWZpbmVkIHx8IHJ0dCA8PSAwKSB7XG4gICAgICAgICAgICByZXR1cm4gJyc7XG4gICAgICAgIH1cblxuICAgICAgICBsZXQgY29sb3IgPSAnZ3JlZW4nO1xuICAgICAgICBpZiAocnR0ID4gMTUwKSB7XG4gICAgICAgICAgICBjb2xvciA9ICdyZWQnO1xuICAgICAgICB9IGVsc2UgaWYgKHJ0dCA+IDUwKSB7XG4gICAgICAgICAgICBjb2xvciA9ICdvbGl2ZSc7ICAvLyB5ZWxsb3cgY2FuIGJlIGhhcmQgdG8gc2VlLCBvbGl2ZSBpcyBiZXR0ZXJcbiAgICAgICAgfVxuXG4gICAgICAgIHJldHVybiBgPHNwYW4gY2xhc3M9XCJ1aSAke2NvbG9yfSB0ZXh0XCIgc3R5bGU9XCJtYXJnaW4tbGVmdDogOHB4O1wiPltSVFQ6ICR7cnR0LnRvRml4ZWQoMCl9bXNdPC9zcGFuPmA7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEZvcm1hdCBkYXRldGltZSB3aXRoIGRhdGUgYW5kIHRpbWUgdXNpbmcgaW50ZXJmYWNlIGxhbmd1YWdlXG4gICAgICovXG4gICAgZm9ybWF0RGF0ZVRpbWUodGltZSkge1xuICAgICAgICBpZiAoIXRpbWUpIHJldHVybiAnLS06LS0nO1xuXG4gICAgICAgIGNvbnN0IGRhdGUgPSBuZXcgRGF0ZSh0eXBlb2YgdGltZSA9PT0gJ3N0cmluZycgPyB0aW1lIDogdGltZSAqIDEwMDApO1xuICAgICAgICBjb25zdCBub3cgPSBuZXcgRGF0ZSgpO1xuXG4gICAgICAgIC8vIENoZWNrIGlmIGl0J3MgdG9kYXlcbiAgICAgICAgY29uc3QgaXNUb2RheSA9IGRhdGUudG9EYXRlU3RyaW5nKCkgPT09IG5vdy50b0RhdGVTdHJpbmcoKTtcblxuICAgICAgICAvLyBDaGVjayBpZiBpdCdzIHllc3RlcmRheVxuICAgICAgICBjb25zdCB5ZXN0ZXJkYXkgPSBuZXcgRGF0ZShub3cpO1xuICAgICAgICB5ZXN0ZXJkYXkuc2V0RGF0ZSh5ZXN0ZXJkYXkuZ2V0RGF0ZSgpIC0gMSk7XG4gICAgICAgIGNvbnN0IGlzWWVzdGVyZGF5ID0gZGF0ZS50b0RhdGVTdHJpbmcoKSA9PT0geWVzdGVyZGF5LnRvRGF0ZVN0cmluZygpO1xuXG4gICAgICAgIGNvbnN0IGxvY2FsZSA9IFNlbWFudGljTG9jYWxpemF0aW9uLmdldFVzZXJMb2NhbGUoKTtcbiAgICAgICAgY29uc3QgdGltZVN0ciA9IGRhdGUudG9Mb2NhbGVUaW1lU3RyaW5nKGxvY2FsZSwge2hvdXI6ICcyLWRpZ2l0JywgbWludXRlOiAnMi1kaWdpdCcsIHNlY29uZDogJzItZGlnaXQnfSk7XG5cbiAgICAgICAgaWYgKGlzVG9kYXkpIHtcbiAgICAgICAgICAgIHJldHVybiB0aW1lU3RyO1xuICAgICAgICB9IGVsc2UgaWYgKGlzWWVzdGVyZGF5KSB7XG4gICAgICAgICAgICAvLyBVc2UgdHJhbnNsYXRpb24gZm9yIFwiWWVzdGVyZGF5XCIgaWYgYXZhaWxhYmxlXG4gICAgICAgICAgICBjb25zdCB5ZXN0ZXJkYXlUZXh0ID0gZ2xvYmFsVHJhbnNsYXRlLmV4X1llc3RlcmRheTtcbiAgICAgICAgICAgIHJldHVybiBgJHt5ZXN0ZXJkYXlUZXh0fSAke3RpbWVTdHJ9YDtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIC8vIEZvcm1hdCBkYXRlIGFjY29yZGluZyB0byBsb2NhbGVcbiAgICAgICAgICAgIGNvbnN0IGRhdGVTdHIgPSBkYXRlLnRvTG9jYWxlRGF0ZVN0cmluZyhsb2NhbGUsIHtkYXk6ICcyLWRpZ2l0JywgbW9udGg6ICcyLWRpZ2l0J30pO1xuICAgICAgICAgICAgcmV0dXJuIGAke2RhdGVTdHJ9ICR7dGltZVN0cn1gO1xuICAgICAgICB9XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENhbGN1bGF0ZSBkdXJhdGlvbiBmcm9tIHRpbWVzdGFtcCB0byBub3dcbiAgICAgKi9cbiAgICBjYWxjdWxhdGVEdXJhdGlvbkZyb21Ob3codGltZXN0YW1wKSB7XG4gICAgICAgIGNvbnN0IG5vdyA9IE1hdGguZmxvb3IoRGF0ZS5ub3coKSAvIDEwMDApO1xuICAgICAgICBjb25zdCBkaWZmID0gbm93IC0gdGltZXN0YW1wO1xuXG4gICAgICAgIGlmIChkaWZmIDwgMCkgcmV0dXJuICcwcyc7XG5cbiAgICAgICAgY29uc3QgbWludXRlcyA9IE1hdGguZmxvb3IoZGlmZiAvIDYwKTtcbiAgICAgICAgY29uc3QgaG91cnMgPSBNYXRoLmZsb29yKG1pbnV0ZXMgLyA2MCk7XG4gICAgICAgIGNvbnN0IGRheXMgPSBNYXRoLmZsb29yKGhvdXJzIC8gMjQpO1xuXG4gICAgICAgIGlmIChkYXlzID4gMCkge1xuICAgICAgICAgICAgcmV0dXJuIGAke2RheXN9ZCAke2hvdXJzICUgMjR9aGA7XG4gICAgICAgIH0gZWxzZSBpZiAoaG91cnMgPiAwKSB7XG4gICAgICAgICAgICByZXR1cm4gYCR7aG91cnN9aCAke21pbnV0ZXMgJSA2MH1tYDtcbiAgICAgICAgfSBlbHNlIGlmIChtaW51dGVzID4gMCkge1xuICAgICAgICAgICAgcmV0dXJuIGAke21pbnV0ZXN9bWA7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICByZXR1cm4gYCR7ZGlmZn1zYDtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTdGFydCB0aW1lciB0byB1cGRhdGUgb25saW5lIGR1cmF0aW9uc1xuICAgICAqL1xuICAgIHN0YXJ0RHVyYXRpb25VcGRhdGVUaW1lcigpIHtcbiAgICAgICAgLy8gQ2xlYXIgYW55IGV4aXN0aW5nIHRpbWVyXG4gICAgICAgIGlmICh0aGlzLnVwZGF0ZVRpbWVyKSB7XG4gICAgICAgICAgICBjbGVhckludGVydmFsKHRoaXMudXBkYXRlVGltZXIpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gVXBkYXRlIGV2ZXJ5IDEwIHNlY29uZHNcbiAgICAgICAgdGhpcy51cGRhdGVUaW1lciA9IHNldEludGVydmFsKCgpID0+IHtcbiAgICAgICAgICAgIHRoaXMudXBkYXRlT25saW5lRHVyYXRpb25zKCk7XG4gICAgICAgIH0sIDEwMDAwKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVXBkYXRlIGFsbCBvbmxpbmUgZHVyYXRpb24gZGlzcGxheXNcbiAgICAgKi9cbiAgICB1cGRhdGVPbmxpbmVEdXJhdGlvbnMoKSB7XG4gICAgICAgIGNvbnN0ICRkdXJhdGlvbnMgPSB0aGlzLiRkZXZpY2VIaXN0b3J5TGlzdD8uZmluZCgnLm9ubGluZS1kdXJhdGlvbltkYXRhLW9ubGluZS1zaW5jZV0nKTtcbiAgICAgICAgaWYgKCEkZHVyYXRpb25zIHx8ICRkdXJhdGlvbnMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAkZHVyYXRpb25zLmVhY2goKGluZGV4LCBlbGVtZW50KSA9PiB7XG4gICAgICAgICAgICBjb25zdCAkZWxlbWVudCA9ICQoZWxlbWVudCk7XG4gICAgICAgICAgICBjb25zdCBvbmxpbmVTaW5jZSA9IHBhcnNlSW50KCRlbGVtZW50LmRhdGEoJ29ubGluZS1zaW5jZScpLCAxMCk7XG4gICAgICAgICAgICBpZiAob25saW5lU2luY2UpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBkdXJhdGlvbiA9IHRoaXMuY2FsY3VsYXRlRHVyYXRpb25Gcm9tTm93KG9ubGluZVNpbmNlKTtcbiAgICAgICAgICAgICAgICAkZWxlbWVudC50ZXh0KGAke2dsb2JhbFRyYW5zbGF0ZS5leF9PbmxpbmV9ICR7ZHVyYXRpb259YCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDcmVhdGUgdGltZWxpbmUgdmlzdWFsaXphdGlvbiBmb3IgYSBkZXZpY2UncyBoaXN0b3J5XG4gICAgICogQHBhcmFtIHtBcnJheX0gc2Vzc2lvbnMgLSBBcnJheSBvZiBzZXNzaW9uIGV2ZW50cyBmb3IgdGhlIGRldmljZVxuICAgICAqIEBwYXJhbSB7U3RyaW5nfSBkZXZpY2VJZCAtIFVuaXF1ZSBpZGVudGlmaWVyIGZvciB0aGUgZGV2aWNlXG4gICAgICogQHJldHVybnMge1N0cmluZ30gSFRNTCBmb3IgdGhlIHRpbWVsaW5lXG4gICAgICovXG4gICAgY3JlYXRlRGV2aWNlVGltZWxpbmUoc2Vzc2lvbnMsIGRldmljZUlkKSB7XG4gICAgICAgIGlmICghc2Vzc2lvbnMgfHwgc2Vzc2lvbnMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICByZXR1cm4gJyc7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBHZXQgdGltZSByYW5nZSAobGFzdCAyNCBob3VycylcbiAgICAgICAgY29uc3Qgbm93ID0gTWF0aC5mbG9vcihEYXRlLm5vdygpIC8gMTAwMCk7XG4gICAgICAgIGNvbnN0IGRheUFnbyA9IG5vdyAtICgyNCAqIDYwICogNjApO1xuXG4gICAgICAgIC8vIEZpbHRlciBzZXNzaW9ucyB3aXRoaW4gbGFzdCAyNCBob3VycyAoc2Vzc2lvbnMgYXJlIHNvcnRlZCBuZXdlc3QgZmlyc3QpXG4gICAgICAgIGNvbnN0IHJlY2VudFNlc3Npb25zID0gc2Vzc2lvbnMuZmlsdGVyKHMgPT4gcy50aW1lc3RhbXAgPj0gZGF5QWdvKTtcbiAgICAgICAgaWYgKHJlY2VudFNlc3Npb25zLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgcmV0dXJuICcnOyAvLyBObyByZWNlbnQgYWN0aXZpdHlcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENyZWF0ZSB0aW1lbGluZSBzZWdtZW50cyAoOTYgc2VnbWVudHMgZm9yIDI0IGhvdXJzLCAxNSBtaW51dGVzIGVhY2gpXG4gICAgICAgIGNvbnN0IHNlZ21lbnREdXJhdGlvbiA9IDE1ICogNjA7IC8vIDE1IG1pbnV0ZXMgaW4gc2Vjb25kc1xuICAgICAgICBjb25zdCBzZWdtZW50cyA9IDk2O1xuICAgICAgICBjb25zdCBzZWdtZW50RGF0YSA9IG5ldyBBcnJheShzZWdtZW50cykuZmlsbCgnZ3JleScpO1xuXG4gICAgICAgIC8vIFJldmVyc2Ugc2Vzc2lvbnMgdG8gcHJvY2VzcyBmcm9tIG9sZGVzdCB0byBuZXdlc3RcbiAgICAgICAgY29uc3QgY2hyb25vbG9naWNhbFNlc3Npb25zID0gWy4uLnJlY2VudFNlc3Npb25zXS5yZXZlcnNlKCk7XG5cbiAgICAgICAgLy8gUHJvY2VzcyBzZXNzaW9ucyB0byBmaWxsIHNlZ21lbnRzXG4gICAgICAgIGNocm9ub2xvZ2ljYWxTZXNzaW9ucy5mb3JFYWNoKChzZXNzaW9uLCBpbmRleCkgPT4ge1xuICAgICAgICAgICAgY29uc3QgbmV4dFNlc3Npb24gPSBjaHJvbm9sb2dpY2FsU2Vzc2lvbnNbaW5kZXggKyAxXTsgLy8gTmV4dCBldmVudCBpbiB0aW1lXG4gICAgICAgICAgICBjb25zdCBzdGFydFRpbWUgPSBzZXNzaW9uLnRpbWVzdGFtcDtcbiAgICAgICAgICAgIGNvbnN0IGVuZFRpbWUgPSBuZXh0U2Vzc2lvbiA/IG5leHRTZXNzaW9uLnRpbWVzdGFtcCA6IG5vdztcblxuICAgICAgICAgICAgLy8gRGV0ZXJtaW5lIHN0YXR1cyBjb2xvciBiYXNlZCBvbiBldmVudCB0eXBlIGFuZCBzdGF0dXNcbiAgICAgICAgICAgIGxldCBjb2xvciA9ICdncmV5JztcblxuICAgICAgICAgICAgLy8gQ2hlY2sgZXZlbnQgdHlwZSBmaXJzdFxuICAgICAgICAgICAgaWYgKHNlc3Npb24uZXZlbnRfdHlwZSA9PT0gJ2RldmljZV9hZGRlZCcgfHwgc2Vzc2lvbi5ldmVudF90eXBlID09PSAnc3RhdHVzX2NoYW5nZScpIHtcbiAgICAgICAgICAgICAgICAvLyBEZXZpY2UgY2FtZSBvbmxpbmVcbiAgICAgICAgICAgICAgICBpZiAoc2Vzc2lvbi5zdGF0dXMgPT09ICdBdmFpbGFibGUnKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbG9yID0gJ2dyZWVuJztcbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICBjb2xvciA9ICdncmV5JztcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9IGVsc2UgaWYgKHNlc3Npb24uZXZlbnRfdHlwZSA9PT0gJ2RldmljZV9yZW1vdmVkJykge1xuICAgICAgICAgICAgICAgIC8vIERldmljZSB3ZW50IG9mZmxpbmUgLSBzZWdtZW50cyBBRlRFUiB0aGlzIGV2ZW50IHNob3VsZCBiZSBncmV5XG4gICAgICAgICAgICAgICAgY29sb3IgPSAnZ3JleSc7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKHNlc3Npb24uc3RhdHVzID09PSAnQXZhaWxhYmxlJykge1xuICAgICAgICAgICAgICAgIC8vIERlZmF1bHQgdG8gYXZhaWxhYmxlIHN0YXR1c1xuICAgICAgICAgICAgICAgIGNvbG9yID0gJ2dyZWVuJztcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gRmlsbCBzZWdtZW50cyBmb3IgdGhpcyBzZXNzaW9uIHBlcmlvZFxuICAgICAgICAgICAgZm9yIChsZXQgdGltZSA9IHN0YXJ0VGltZTsgdGltZSA8IGVuZFRpbWUgJiYgdGltZSA8PSBub3c7IHRpbWUgKz0gc2VnbWVudER1cmF0aW9uKSB7XG4gICAgICAgICAgICAgICAgY29uc3Qgc2VnbWVudEluZGV4ID0gTWF0aC5mbG9vcigodGltZSAtIGRheUFnbykgLyBzZWdtZW50RHVyYXRpb24pO1xuICAgICAgICAgICAgICAgIGlmIChzZWdtZW50SW5kZXggPj0gMCAmJiBzZWdtZW50SW5kZXggPCBzZWdtZW50cykge1xuICAgICAgICAgICAgICAgICAgICBzZWdtZW50RGF0YVtzZWdtZW50SW5kZXhdID0gY29sb3I7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBCdWlsZCB0aW1lbGluZSBIVE1MXG4gICAgICAgIGxldCB0aW1lbGluZUh0bWwgPSBgXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZGV2aWNlLXRpbWVsaW5lXCIgc3R5bGU9XCJtYXJnaW46IDEwcHggMDtcIj5cbiAgICAgICAgICAgICAgICA8ZGl2IHN0eWxlPVwiZGlzcGxheTogZmxleDsgd2lkdGg6IDEwMCU7IGhlaWdodDogMTJweDsgYmFja2dyb3VuZDogI2YzZjRmNTsgYm9yZGVyLXJhZGl1czogM3B4OyBvdmVyZmxvdzogaGlkZGVuO1wiPlxuICAgICAgICBgO1xuXG4gICAgICAgIHNlZ21lbnREYXRhLmZvckVhY2goKGNvbG9yLCBpbmRleCkgPT4ge1xuICAgICAgICAgICAgY29uc3Qgc2VnbWVudFdpZHRoID0gMTAwIC8gc2VnbWVudHM7XG4gICAgICAgICAgICBjb25zdCBiZ0NvbG9yID0gY29sb3IgPT09ICdncmVlbicgPyAnIzIxYmE0NScgOiAnI2U4ZThlOCc7XG4gICAgICAgICAgICBjb25zdCBib3JkZXJMZWZ0ID0gaW5kZXggPiAwID8gJzFweCBzb2xpZCByZ2JhKDI1NSwyNTUsMjU1LDAuMiknIDogJ25vbmUnO1xuXG4gICAgICAgICAgICAvLyBDYWxjdWxhdGUgdGltZSBmb3IgdGhpcyBzZWdtZW50XG4gICAgICAgICAgICBjb25zdCBzZWdtZW50VGltZSA9IGRheUFnbyArIChpbmRleCAqIHNlZ21lbnREdXJhdGlvbik7XG4gICAgICAgICAgICBjb25zdCBzZWdtZW50RGF0ZSA9IG5ldyBEYXRlKHNlZ21lbnRUaW1lICogMTAwMCk7XG5cbiAgICAgICAgICAgIC8vIEdldCB1c2VyJ3MgbG9jYWxlXG4gICAgICAgICAgICBjb25zdCBsb2NhbGUgPSBTZW1hbnRpY0xvY2FsaXphdGlvbi5nZXRVc2VyTG9jYWxlKCk7XG4gICAgICAgICAgICBjb25zdCB0aW1lU3RyID0gc2VnbWVudERhdGUudG9Mb2NhbGVUaW1lU3RyaW5nKGxvY2FsZSwge2hvdXI6ICcyLWRpZ2l0JywgbWludXRlOiAnMi1kaWdpdCd9KTtcblxuICAgICAgICAgICAgdGltZWxpbmVIdG1sICs9IGBcbiAgICAgICAgICAgICAgICA8ZGl2IHN0eWxlPVwid2lkdGg6ICR7c2VnbWVudFdpZHRofSU7IGhlaWdodDogMTAwJTsgYmFja2dyb3VuZC1jb2xvcjogJHtiZ0NvbG9yfTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7IGJvcmRlci1sZWZ0OiAke2JvcmRlckxlZnR9O1wiXG4gICAgICAgICAgICAgICAgICAgICB0aXRsZT1cIiR7dGltZVN0cn0gLSAke2NvbG9yID09PSAnZ3JlZW4nID8gJ09ubGluZScgOiAnT2ZmbGluZSd9XCI+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICBgO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBUaW1lIGxhYmVscyB3aXRoIGxvY2FsaXphdGlvblxuICAgICAgICBjb25zdCBob3Vyc0xhYmVsID0gZ2xvYmFsVHJhbnNsYXRlLmV4X0hvdXJzX1Nob3J0O1xuXG4gICAgICAgIHRpbWVsaW5lSHRtbCArPSBgXG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPGRpdiBzdHlsZT1cImRpc3BsYXk6IGZsZXg7IGp1c3RpZnktY29udGVudDogc3BhY2UtYmV0d2VlbjsgbWFyZ2luLXRvcDogMnB4OyBmb250LXNpemU6IDEwcHg7IGNvbG9yOiAjOTk5O1wiPlxuICAgICAgICAgICAgICAgICAgICA8c3Bhbj4yNCR7aG91cnNMYWJlbH08L3NwYW4+XG4gICAgICAgICAgICAgICAgICAgIDxzcGFuPjE4JHtob3Vyc0xhYmVsfTwvc3Bhbj5cbiAgICAgICAgICAgICAgICAgICAgPHNwYW4+MTIke2hvdXJzTGFiZWx9PC9zcGFuPlxuICAgICAgICAgICAgICAgICAgICA8c3Bhbj42JHtob3Vyc0xhYmVsfTwvc3Bhbj5cbiAgICAgICAgICAgICAgICAgICAgPHNwYW4+JHtnbG9iYWxUcmFuc2xhdGUuZXhfTm93fTwvc3Bhbj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICBgO1xuXG4gICAgICAgIHJldHVybiB0aW1lbGluZUh0bWw7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgdGltZWxpbmUgdG9vbHRpcHMgYWZ0ZXIgcmVuZGVyaW5nXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVRpbWVsaW5lVG9vbHRpcHMoKSB7XG4gICAgICAgIC8vIEluaXRpYWxpemUgRm9tYW50aWMgVUkgdG9vbHRpcHMgZm9yIHRpbWVsaW5lIHNlZ21lbnRzXG4gICAgICAgIHRoaXMuJGRldmljZUhpc3RvcnlMaXN0Py5maW5kKCcuZGV2aWNlLXRpbWVsaW5lIFt0aXRsZV0nKS5wb3B1cCh7XG4gICAgICAgICAgICB2YXJpYXRpb246ICdtaW5pJyxcbiAgICAgICAgICAgIHBvc2l0aW9uOiAndG9wIGNlbnRlcicsXG4gICAgICAgICAgICBkZWxheToge1xuICAgICAgICAgICAgICAgIHNob3c6IDMwMCxcbiAgICAgICAgICAgICAgICBoaWRlOiAxMDBcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBwb3B1cHMgZm9yIGNvdW50cnkgZmxhZ3MgaW4gaGlzdG9yeVxuICAgICAgICB0aGlzLiRkZXZpY2VIaXN0b3J5TGlzdD8uZmluZCgnLmNvdW50cnktZmxhZycpLnBvcHVwKHtcbiAgICAgICAgICAgIGhvdmVyYWJsZTogdHJ1ZSxcbiAgICAgICAgICAgIHBvc2l0aW9uOiAndG9wIGNlbnRlcicsXG4gICAgICAgICAgICBkZWxheToge1xuICAgICAgICAgICAgICAgIHNob3c6IDMwMCxcbiAgICAgICAgICAgICAgICBoaWRlOiAxMDBcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIExvYWQgYXV0aGVudGljYXRpb24gZmFpbHVyZSBzdGF0aXN0aWNzIGFuZCBiYW5uZWQgSVBzXG4gICAgICovXG4gICAgbG9hZFNlY3VyaXR5RGF0YSgpIHtcbiAgICAgICAgY29uc3QgZXh0ZW5zaW9uID0gdGhpcy5jdXJyZW50RXh0ZW5zaW9uSWQ7XG5cbiAgICAgICAgaWYgKCFleHRlbnNpb24pIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEZldGNoIGF1dGggZmFpbHVyZXMgdmlhIFNpcEFQSVxuICAgICAgICBTaXBBUEkuZ2V0QXV0aEZhaWx1cmVTdGF0cyhleHRlbnNpb24sIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLnJlc3VsdCkge1xuICAgICAgICAgICAgICAgIHRoaXMuc2VjdXJpdHlEYXRhID0gcmVzcG9uc2UuZGF0YSB8fCB7fTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgdGhpcy5zZWN1cml0eURhdGEgPSB7fTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gRmV0Y2ggYmFubmVkIElQcyB2aWEgRmlyZXdhbGxBUElcbiAgICAgICAgICAgIEZpcmV3YWxsQVBJLmdldEJhbm5lZElwcygoYmFubmVkUmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgICAgICBpZiAoYmFubmVkUmVzcG9uc2UgJiYgYmFubmVkUmVzcG9uc2UucmVzdWx0KSB7XG4gICAgICAgICAgICAgICAgICAgIHRoaXMuYmFubmVkSXBzID0gYmFubmVkUmVzcG9uc2UuZGF0YSB8fCB7fTtcbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICB0aGlzLmJhbm5lZElwcyA9IHt9O1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIC8vIFJlbmRlciB0aGUgY29tYmluZWQgZGF0YVxuICAgICAgICAgICAgICAgIHRoaXMucmVuZGVyU2VjdXJpdHlUYWJsZSgpO1xuICAgICAgICAgICAgfSk7XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBSZW5kZXIgc2VjdXJpdHkgdGFibGUgd2l0aCBjb2xvci1jb2RlZCByb3dzXG4gICAgICogUmVkIHJvdyA9IGJhbm5lZCBJUCwgR3JlZW4gcm93ID0gbm90IGJhbm5lZFxuICAgICAqL1xuICAgIHJlbmRlclNlY3VyaXR5VGFibGUoKSB7XG4gICAgICAgIGNvbnN0IHRib2R5ID0gdGhpcy4kc2VjdXJpdHlUYWJsZS5maW5kKCd0Ym9keScpO1xuICAgICAgICB0Ym9keS5lbXB0eSgpO1xuXG4gICAgICAgIGNvbnN0IGZhaWx1cmVzID0gdGhpcy5zZWN1cml0eURhdGE7XG5cbiAgICAgICAgaWYgKCFmYWlsdXJlcyB8fCBPYmplY3Qua2V5cyhmYWlsdXJlcykubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICB0aGlzLiRzZWN1cml0eVRhYmxlLmhpZGUoKTtcbiAgICAgICAgICAgIHRoaXMuJG5vU2VjdXJpdHlEYXRhLnNob3coKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIHRoaXMuJHNlY3VyaXR5VGFibGUuc2hvdygpO1xuICAgICAgICB0aGlzLiRub1NlY3VyaXR5RGF0YS5oaWRlKCk7XG5cbiAgICAgICAgLy8gSXRlcmF0ZSB0aHJvdWdoIGZhaWxlZCBhdXRoIElQc1xuICAgICAgICBPYmplY3QuZW50cmllcyhmYWlsdXJlcykuZm9yRWFjaCgoW2lwLCBzdGF0c10pID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGlzQmFubmVkID0gdGhpcy5iYW5uZWRJcHMuaGFzT3duUHJvcGVydHkoaXApO1xuXG4gICAgICAgICAgICAvLyBHZXQgY291bnRyeSBpbmZvcm1hdGlvbiBpZiBJUCBpcyBiYW5uZWRcbiAgICAgICAgICAgIGNvbnN0IHNhZmVJcCA9IFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChpcCk7XG4gICAgICAgICAgICBsZXQgaXBEaXNwbGF5ID0gc2FmZUlwO1xuICAgICAgICAgICAgaWYgKGlzQmFubmVkICYmIHRoaXMuYmFubmVkSXBzW2lwXSkge1xuICAgICAgICAgICAgICAgIGNvbnN0IGlwRGF0YSA9IHRoaXMuYmFubmVkSXBzW2lwXTtcbiAgICAgICAgICAgICAgICBjb25zdCBjb3VudHJ5ID0gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGlwRGF0YS5jb3VudHJ5KTtcbiAgICAgICAgICAgICAgICBjb25zdCBjb3VudHJ5TmFtZSA9IFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChpcERhdGEuY291bnRyeU5hbWUpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIGlmIChjb3VudHJ5KSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIEFkZCBjb3VudHJ5IGZsYWcgd2l0aCBwb3B1cCB0b29sdGlwXG4gICAgICAgICAgICAgICAgICAgIGlwRGlzcGxheSA9IGA8c3BhbiBjbGFzcz1cImNvdW50cnktZmxhZ1wiIGRhdGEtY29udGVudD1cIiR7Y291bnRyeU5hbWV9XCIgZGF0YS1wb3NpdGlvbj1cInRvcCBjZW50ZXJcIj48aSBjbGFzcz1cImZsYWcgJHtjb3VudHJ5LnRvTG93ZXJDYXNlKCl9XCI+PC9pPjwvc3Bhbj4ke3NhZmVJcH1gO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gVXNlIEZvbWFudGljIFVJIHRhYmxlIHJvdyBzdGF0ZXNcbiAgICAgICAgICAgIC8vICduZWdhdGl2ZScgPSByZWQgcm93IChiYW5uZWQpXG4gICAgICAgICAgICBjb25zdCByb3dDbGFzcyA9IGlzQmFubmVkID8gJ25lZ2F0aXZlJyA6ICcnO1xuXG4gICAgICAgICAgICBjb25zdCBsYXN0QXR0ZW1wdCA9IG5ldyBEYXRlKHN0YXRzLmxhc3RfYXR0ZW1wdCAqIDEwMDApLnRvTG9jYWxlU3RyaW5nKCk7XG5cbiAgICAgICAgICAgIC8vIFNob3cgdW5iYW4gYnV0dG9uIG9ubHkgZm9yIGJhbm5lZCBJUHNcbiAgICAgICAgICAgIGNvbnN0IGFjdGlvbkJ1dHRvbiA9IGlzQmFubmVkXG4gICAgICAgICAgICAgICAgPyBgPGJ1dHRvbiBjbGFzcz1cInVpIG1pbmkgcmVkIGljb24gYnV0dG9uIHVuYmFuLWlwXCJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtaXA9XCIke3NhZmVJcH1cIlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgZGF0YS10b29sdGlwPVwiJHtnbG9iYWxUcmFuc2xhdGUuZXhfU2VjdXJpdHlVbmJhbn1cIlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgZGF0YS1wb3NpdGlvbj1cImxlZnQgY2VudGVyXCI+XG4gICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwidW5sb2NrIGljb25cIj48L2k+XG4gICAgICAgICAgICAgICAgICAgPC9idXR0b24+YFxuICAgICAgICAgICAgICAgIDogJyc7XG5cbiAgICAgICAgICAgIGNvbnN0IHJvdyA9IGBcbiAgICAgICAgICAgICAgICA8dHIgY2xhc3M9XCIke3Jvd0NsYXNzfVwiPlxuICAgICAgICAgICAgICAgICAgICA8dGQ+PHN0cm9uZz4ke2lwRGlzcGxheX08L3N0cm9uZz48L3RkPlxuICAgICAgICAgICAgICAgICAgICA8dGQ+JHtzdGF0cy5jb3VudH08L3RkPlxuICAgICAgICAgICAgICAgICAgICA8dGQ+JHtsYXN0QXR0ZW1wdH08L3RkPlxuICAgICAgICAgICAgICAgICAgICA8dGQgY2xhc3M9XCJjZW50ZXIgYWxpZ25lZFwiPiR7YWN0aW9uQnV0dG9ufTwvdGQ+XG4gICAgICAgICAgICAgICAgPC90cj5cbiAgICAgICAgICAgIGA7XG5cbiAgICAgICAgICAgIHRib2R5LmFwcGVuZChyb3cpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIHRvb2x0aXBzIGZvciB1bmJhbiBidXR0b25zXG4gICAgICAgIHRoaXMuJHNlY3VyaXR5VGFibGUuZmluZCgnW2RhdGEtdG9vbHRpcF0nKS5wb3B1cCgpO1xuICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBwb3B1cHMgZm9yIGNvdW50cnkgZmxhZ3NcbiAgICAgICAgdGhpcy4kc2VjdXJpdHlUYWJsZS5maW5kKCcuY291bnRyeS1mbGFnJykucG9wdXAoe1xuICAgICAgICAgICAgaG92ZXJhYmxlOiB0cnVlLFxuICAgICAgICAgICAgcG9zaXRpb246ICd0b3AgY2VudGVyJyxcbiAgICAgICAgICAgIGRlbGF5OiB7XG4gICAgICAgICAgICAgICAgc2hvdzogMzAwLFxuICAgICAgICAgICAgICAgIGhpZGU6IDEwMFxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBCaW5kIHVuYmFuIGJ1dHRvbiBoYW5kbGVyc1xuICAgICAgICB0aGlzLiRzZWN1cml0eVRhYmxlLmZpbmQoJy51bmJhbi1pcCcpLm9uKCdjbGljaycsIChlKSA9PiB7XG4gICAgICAgICAgICB0aGlzLmhhbmRsZVVuYmFuQ2xpY2soZSk7XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBIYW5kbGUgdW5iYW4gYnV0dG9uIGNsaWNrXG4gICAgICogQHBhcmFtIHtFdmVudH0gZSAtIENsaWNrIGV2ZW50XG4gICAgICovXG4gICAgaGFuZGxlVW5iYW5DbGljayhlKSB7XG4gICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgY29uc3QgJGJ1dHRvbiA9ICQoZS5jdXJyZW50VGFyZ2V0KTtcbiAgICAgICAgY29uc3QgaXAgPSAkYnV0dG9uLmRhdGEoJ2lwJyk7XG5cbiAgICAgICAgaWYgKCFpcCkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgJGJ1dHRvbi5hZGRDbGFzcygnbG9hZGluZyBkaXNhYmxlZCcpO1xuXG4gICAgICAgIC8vIENhbGwgRmlyZXdhbGxBUEkgdG8gdW5iYW4gSVBcbiAgICAgICAgRmlyZXdhbGxBUEkudW5iYW5JcChpcCwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICBpZiAocmVzcG9uc2UgJiYgcmVzcG9uc2UucmVzdWx0KSB7XG4gICAgICAgICAgICAgICAgLy8gSnVzdCByZWxvYWQgc2VjdXJpdHkgZGF0YSAtIHRhYmxlIHdpbGwgdXBkYXRlIHZpc3VhbGx5XG4gICAgICAgICAgICAgICAgLy8gUmVkIHJvdyB3aWxsIGJlY29tZSBncmVlbiByb3dcbiAgICAgICAgICAgICAgICBFeHRlbnNpb25Nb2RpZnlTdGF0dXNNb25pdG9yLmxvYWRTZWN1cml0eURhdGEoKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgLy8gT25seSBzaG93IGVycm9yIG1lc3NhZ2VcbiAgICAgICAgICAgICAgICBjb25zdCBlcnJvck1zZyA9IHJlc3BvbnNlICYmIHJlc3BvbnNlLm1lc3NhZ2VzXG4gICAgICAgICAgICAgICAgICAgID8gcmVzcG9uc2UubWVzc2FnZXNcbiAgICAgICAgICAgICAgICAgICAgOiB7ZXJyb3I6IFsnRmFpbGVkIHRvIHVuYmFuIElQJ119O1xuICAgICAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dNdWx0aVN0cmluZyhlcnJvck1zZyk7XG4gICAgICAgICAgICAgICAgJGJ1dHRvbi5yZW1vdmVDbGFzcygnbG9hZGluZyBkaXNhYmxlZCcpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2xlYW51cCBvbiBwYWdlIHVubG9hZFxuICAgICAqL1xuICAgIGRlc3Ryb3koKSB7XG4gICAgICAgIC8vIENsZWFyIHVwZGF0ZSB0aW1lclxuICAgICAgICBpZiAodGhpcy51cGRhdGVUaW1lcikge1xuICAgICAgICAgICAgY2xlYXJJbnRlcnZhbCh0aGlzLnVwZGF0ZVRpbWVyKTtcbiAgICAgICAgICAgIHRoaXMudXBkYXRlVGltZXIgPSBudWxsO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKHR5cGVvZiBFdmVudEJ1cyAhPT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgIEV2ZW50QnVzLnVuc3Vic2NyaWJlKCdleHRlbnNpb24tc3RhdHVzJyk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5pc0luaXRpYWxpemVkID0gZmFsc2U7XG4gICAgICAgIHRoaXMuY3VycmVudEV4dGVuc2lvbklkID0gbnVsbDtcbiAgICB9XG59O1xuXG4vLyBFeHBvcnQgZm9yIHVzZSBpbiBleHRlbnNpb24tbW9kaWZ5LmpzXG5pZiAodHlwZW9mIG1vZHVsZSAhPT0gJ3VuZGVmaW5lZCcgJiYgbW9kdWxlLmV4cG9ydHMpIHtcbiAgICBtb2R1bGUuZXhwb3J0cyA9IEV4dGVuc2lvbk1vZGlmeVN0YXR1c01vbml0b3I7XG59Il19