"use strict";

function _toConsumableArray(r) { var a = _iterableToArray(r); return a === r ? _arrayLikeToArray(r) : a || _unsupportedIterableToArray(r) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _iterableToArray(r) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == e || e === ("undefined" != typeof Symbol && [][Symbol.iterator]) || e === []["@@iterator"])) return r; if (null != e) { for (var t, o = [], a = e.call(r); !(t = a.next()).done;) o.push(t.value); return o; } }

function _slicedToArray(r, e) { return _iterableToArrayLimit(r, e) || _unsupportedIterableToArray(r, e) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }

function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }

function _iterableToArrayLimit(r, l) { var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == t || t === ("undefined" != typeof Symbol && [][Symbol.iterator]) || t === []["@@iterator"])) return r; if (null != t) { var e, n, i, a, o = [], u = !0, f = !1; try { if (i = (t = t.call(r)).next, 0 === l) { if (Object(t) !== t) return; u = !1; } else for (; !(u = (e = i.call(t)).done) && (o.push(e.value), o.length !== l); u = !0); } catch (r) { f = !0, n = r; } finally { try { if (!u && null != (a = t["return"]) && (a = a.call(t), Object(a) !== a)) return; } finally { if (f) throw n; } } return o; } }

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

      var country = ((_sessions$ = sessions[0]) === null || _sessions$ === void 0 ? void 0 : _sessions$.country) || '';
      var countryName = ((_sessions$2 = sessions[0]) === null || _sessions$2 === void 0 ? void 0 : _sessions$2.countryName) || ''; // Build country flag HTML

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


      var ipDisplay = ip;

      if (isBanned && _this8.bannedIps[ip]) {
        var ipData = _this8.bannedIps[ip];
        var country = ipData.country || '';
        var countryName = ipData.countryName || '';

        if (country) {
          // Add country flag with popup tooltip
          ipDisplay = "<span class=\"country-flag\" data-content=\"".concat(countryName, "\" data-position=\"top center\"><i class=\"flag ").concat(country.toLowerCase(), "\"></i></span>").concat(ip);
        }
      } // Use Fomantic UI table row states
      // 'negative' = red row (banned)


      var rowClass = isBanned ? 'negative' : '';
      var lastAttempt = new Date(stats.last_attempt * 1000).toLocaleString(); // Show unban button only for banned IPs

      var actionButton = isBanned ? "<button class=\"ui mini red icon button unban-ip\"\n                           data-ip=\"".concat(ip, "\"\n                           data-tooltip=\"").concat(globalTranslate.ex_SecurityUnban, "\"\n                           data-position=\"left center\">\n                       <i class=\"unlock icon\"></i>\n                   </button>") : '';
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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJFeHRlbnNpb25Nb2RpZnlTdGF0dXNNb25pdG9yIiwiY2hhbm5lbElkIiwiaXNJbml0aWFsaXplZCIsImN1cnJlbnRFeHRlbnNpb25JZCIsIiRzdGF0dXNMYWJlbCIsIiRhY3RpdmVEZXZpY2VzTGlzdCIsIiRkZXZpY2VIaXN0b3J5TGlzdCIsIiRzZWN1cml0eVRhYmxlIiwiJG5vU2VjdXJpdHlEYXRhIiwic2VjdXJpdHlEYXRhIiwiYmFubmVkSXBzIiwidXBkYXRlVGltZXIiLCJpbml0aWFsaXplIiwiJGlzTmV3RmllbGQiLCIkIiwiaXNOZXciLCJsZW5ndGgiLCJ2YWwiLCJleHRyYWN0RXh0ZW5zaW9uSWQiLCJjYWNoZUVsZW1lbnRzIiwic3Vic2NyaWJlVG9FdmVudHMiLCJsb2FkSW5pdGlhbFN0YXR1cyIsImxvYWRTZWN1cml0eURhdGEiLCJzdGFydER1cmF0aW9uVXBkYXRlVGltZXIiLCIkbnVtYmVyRmllbGQiLCJleHRlbnNpb25OdW1iZXIiLCJpbnB1dG1hc2siLCJlIiwicmVwbGFjZSIsInVybE1hdGNoIiwid2luZG93IiwibG9jYXRpb24iLCJwYXRobmFtZSIsIm1hdGNoIiwic2V0VGltZW91dCIsIlNpcEFQSSIsImdldFN0YXR1cyIsInJlc3BvbnNlIiwicmVzdWx0IiwiZGF0YSIsInVwZGF0ZVN0YXR1cyIsImxvYWRIaXN0b3JpY2FsRGF0YSIsImdldEhpc3RvcnkiLCJoaXN0b3J5IiwiZGlzcGxheUhpc3RvcmljYWxEYXRhIiwiRXZlbnRCdXMiLCJzdWJzY3JpYmUiLCJtZXNzYWdlIiwiaGFuZGxlRXZlbnRCdXNNZXNzYWdlIiwiYWRkRXZlbnRMaXN0ZW5lciIsInN0YXR1c2VzIiwic3RhdHVzRGF0YSIsInVwZGF0ZVN0YXR1c0xhYmVsIiwic3RhdHVzIiwidXBkYXRlQWN0aXZlRGV2aWNlcyIsImRldmljZXMiLCJjb2xvciIsImdldENvbG9yRm9yU3RhdHVzIiwibGFiZWwiLCJnbG9iYWxUcmFuc2xhdGUiLCJyZW1vdmVDbGFzcyIsImFkZENsYXNzIiwiaHRtbCIsIkFycmF5IiwiaXNBcnJheSIsImV4X05vQWN0aXZlRGV2aWNlcyIsImRldmljZXNIdG1sIiwiZm9yRWFjaCIsImRldmljZSIsInVzZXJBZ2VudCIsInVzZXJfYWdlbnQiLCJpcCIsImNvbnRhY3RfaXAiLCJwb3J0IiwiaXBEaXNwbGF5IiwicnR0IiwidW5kZWZpbmVkIiwidG9GaXhlZCIsImlkIiwiU2VjdXJpdHlVdGlscyIsImVzY2FwZUh0bWwiLCJhdHRhY2hEZXZpY2VDbGlja0hhbmRsZXJzIiwiZmluZCIsIm9uIiwicHJldmVudERlZmF1bHQiLCIkbGFiZWwiLCIkaXRlbSIsImNsb3Nlc3QiLCJkYXRhSWQiLCJzbGljZSIsImxhc3RJbmRleE9mIiwibmF2aWdhdG9yIiwiY2xpcGJvYXJkIiwid3JpdGVUZXh0IiwidGhlbiIsInRyYW5zaXRpb24iLCJwb3B1cCIsImNvbnRlbnQiLCJleF9JcENvcGllZCIsInBvc2l0aW9uIiwiZXJyIiwiY29uc29sZSIsImVycm9yIiwiJHRlbXAiLCJhcHBlbmQiLCJzZWxlY3QiLCJkb2N1bWVudCIsImV4ZWNDb21tYW5kIiwicmVtb3ZlIiwiY3NzIiwiaGlzdG9yeURhdGEiLCJleF9Ob0hpc3RvcnlBdmFpbGFibGUiLCJkZXZpY2VHcm91cHMiLCJncm91cEhpc3RvcnlCeURldmljZSIsImhpc3RvcnlIdG1sIiwiT2JqZWN0IiwiZW50cmllcyIsImRldmljZUluZGV4IiwiZGV2aWNlS2V5Iiwic2Vzc2lvbnMiLCJzZXBhcmF0b3IiLCJkZXZpY2VOYW1lIiwiZGV2aWNlSVAiLCJkZXZpY2VJZCIsImNvdW50cnkiLCJjb3VudHJ5TmFtZSIsImNvdW50cnlGbGFnSHRtbCIsInRvTG93ZXJDYXNlIiwidGltZWxpbmVIdG1sIiwiY3JlYXRlRGV2aWNlVGltZWxpbmUiLCJzZXNzaW9uIiwiaW5kZXgiLCJpc09ubGluZSIsImV2ZW50TGFiZWwiLCJldmVudF90eXBlIiwiZXhfRGV2aWNlRGlzY29ubmVjdGVkIiwiZXhfRGV2aWNlQ29ubmVjdGVkIiwicnR0TGFiZWwiLCJnZXRSdHRMYWJlbCIsImRhdGV0aW1lIiwiZm9ybWF0RGF0ZVRpbWUiLCJkYXRlIiwidGltZXN0YW1wIiwic3RhdHVzQ2xhc3MiLCJzdGF0dXNUaXRsZSIsImR1cmF0aW9uSHRtbCIsImV4X09ubGluZSIsImNhbGN1bGF0ZUR1cmF0aW9uRnJvbU5vdyIsImR1cmF0aW9uIiwiY2FsY3VsYXRlRHVyYXRpb24iLCJkdXJhdGlvblRleHQiLCJleF9PZmZsaW5lIiwiaW5pdGlhbGl6ZVRpbWVsaW5lVG9vbHRpcHMiLCJncm91cHMiLCJlbnRyeSIsImlwX2FkZHJlc3MiLCJkZXRhaWxzIiwidHJpbSIsInB1c2giLCJrZXlzIiwia2V5Iiwic29ydCIsImEiLCJiIiwic29ydGVkR3JvdXBzIiwiYUxhdGVzdCIsImJMYXRlc3QiLCJzb3J0ZWRPYmplY3QiLCJ2YWx1ZSIsImN1cnJlbnRUaW1lc3RhbXAiLCJwcmV2aW91c1RpbWVzdGFtcCIsImRpZmYiLCJNYXRoIiwiYWJzIiwibWludXRlcyIsImZsb29yIiwiaG91cnMiLCJkYXlzIiwiZm9ybWF0VGltZSIsImRhdGVTdHIiLCJpbmNsdWRlcyIsInRpbWVQYXJ0Iiwic3BsaXQiLCJEYXRlIiwidG9Mb2NhbGVUaW1lU3RyaW5nIiwidGltZSIsIm5vdyIsImlzVG9kYXkiLCJ0b0RhdGVTdHJpbmciLCJ5ZXN0ZXJkYXkiLCJzZXREYXRlIiwiZ2V0RGF0ZSIsImlzWWVzdGVyZGF5IiwibG9jYWxlIiwiU2VtYW50aWNMb2NhbGl6YXRpb24iLCJnZXRVc2VyTG9jYWxlIiwidGltZVN0ciIsImhvdXIiLCJtaW51dGUiLCJzZWNvbmQiLCJ5ZXN0ZXJkYXlUZXh0IiwiZXhfWWVzdGVyZGF5IiwidG9Mb2NhbGVEYXRlU3RyaW5nIiwiZGF5IiwibW9udGgiLCJjbGVhckludGVydmFsIiwic2V0SW50ZXJ2YWwiLCJ1cGRhdGVPbmxpbmVEdXJhdGlvbnMiLCIkZHVyYXRpb25zIiwiZWFjaCIsImVsZW1lbnQiLCIkZWxlbWVudCIsIm9ubGluZVNpbmNlIiwicGFyc2VJbnQiLCJ0ZXh0IiwiZGF5QWdvIiwicmVjZW50U2Vzc2lvbnMiLCJmaWx0ZXIiLCJzIiwic2VnbWVudER1cmF0aW9uIiwic2VnbWVudHMiLCJzZWdtZW50RGF0YSIsImZpbGwiLCJjaHJvbm9sb2dpY2FsU2Vzc2lvbnMiLCJyZXZlcnNlIiwibmV4dFNlc3Npb24iLCJzdGFydFRpbWUiLCJlbmRUaW1lIiwic2VnbWVudEluZGV4Iiwic2VnbWVudFdpZHRoIiwiYmdDb2xvciIsImJvcmRlckxlZnQiLCJzZWdtZW50VGltZSIsInNlZ21lbnREYXRlIiwiaG91cnNMYWJlbCIsImV4X0hvdXJzX1Nob3J0IiwiZXhfTm93IiwidmFyaWF0aW9uIiwiZGVsYXkiLCJzaG93IiwiaGlkZSIsImhvdmVyYWJsZSIsImV4dGVuc2lvbiIsImdldEF1dGhGYWlsdXJlU3RhdHMiLCJGaXJld2FsbEFQSSIsImdldEJhbm5lZElwcyIsImJhbm5lZFJlc3BvbnNlIiwicmVuZGVyU2VjdXJpdHlUYWJsZSIsInRib2R5IiwiZW1wdHkiLCJmYWlsdXJlcyIsInN0YXRzIiwiaXNCYW5uZWQiLCJoYXNPd25Qcm9wZXJ0eSIsImlwRGF0YSIsInJvd0NsYXNzIiwibGFzdEF0dGVtcHQiLCJsYXN0X2F0dGVtcHQiLCJ0b0xvY2FsZVN0cmluZyIsImFjdGlvbkJ1dHRvbiIsImV4X1NlY3VyaXR5VW5iYW4iLCJyb3ciLCJjb3VudCIsImhhbmRsZVVuYmFuQ2xpY2siLCIkYnV0dG9uIiwiY3VycmVudFRhcmdldCIsInVuYmFuSXAiLCJlcnJvck1zZyIsIm1lc3NhZ2VzIiwiVXNlck1lc3NhZ2UiLCJzaG93TXVsdGlTdHJpbmciLCJkZXN0cm95IiwidW5zdWJzY3JpYmUiLCJtb2R1bGUiLCJleHBvcnRzIl0sInNvdXJjZXMiOlsiLi4vLi4vc2l0ZXMvYWRtaW4tY2FiaW5ldC9hc3NldHMvanMvc3JjL0V4dGVuc2lvbnMvZXh0ZW5zaW9uLW1vZGlmeS1zdGF0dXMtbW9uaXRvci5qcyJdLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyNSBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgZ2xvYmFsUm9vdFVybCwgZ2xvYmFsVHJhbnNsYXRlLCBnbG9iYWxXZWJBZG1pbkxhbmd1YWdlLCBFdmVudEJ1cywgU2lwQVBJLCBGaXJld2FsbEFQSSwgVXNlck1lc3NhZ2UsIFNlbWFudGljTG9jYWxpemF0aW9uICovXG5cbi8qKlxuICogRXh0ZW5zaW9uIE1vZGlmeSBTdGF0dXMgTW9uaXRvclxuICogU2ltcGxpZmllZCBzdGF0dXMgbW9uaXRvcmluZyBmb3IgZXh0ZW5zaW9uIG1vZGlmeSBwYWdlOlxuICogLSBTaW5nbGUgQVBJIGNhbGwgb24gaW5pdGlhbGl6YXRpb25cbiAqIC0gUmVhbC10aW1lIHVwZGF0ZXMgdmlhIEV2ZW50QnVzIG9ubHlcbiAqIC0gTm8gcGVyaW9kaWMgcG9sbGluZ1xuICogLSBDbGVhbiBkZXZpY2UgbGlzdCBhbmQgaGlzdG9yeSBkaXNwbGF5XG4gKi9cbmNvbnN0IEV4dGVuc2lvbk1vZGlmeVN0YXR1c01vbml0b3IgPSB7XG4gICAgY2hhbm5lbElkOiAnZXh0ZW5zaW9uLXN0YXR1cycsXG4gICAgaXNJbml0aWFsaXplZDogZmFsc2UsXG4gICAgY3VycmVudEV4dGVuc2lvbklkOiBudWxsLFxuICAgIFxuICAgIC8qKlxuICAgICAqIGpRdWVyeSBvYmplY3RzXG4gICAgICovXG4gICAgJHN0YXR1c0xhYmVsOiBudWxsLFxuICAgICRhY3RpdmVEZXZpY2VzTGlzdDogbnVsbCxcbiAgICAkZGV2aWNlSGlzdG9yeUxpc3Q6IG51bGwsXG4gICAgJHNlY3VyaXR5VGFibGU6IG51bGwsXG4gICAgJG5vU2VjdXJpdHlEYXRhOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogU2VjdXJpdHkgZGF0YVxuICAgICAqL1xuICAgIHNlY3VyaXR5RGF0YToge30sXG4gICAgYmFubmVkSXBzOiB7fSxcblxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBpbnRlcnZhbCB0aW1lclxuICAgICAqL1xuICAgIHVwZGF0ZVRpbWVyOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSB0aGUgZXh0ZW5zaW9uIHN0YXR1cyBtb25pdG9yXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZSgpIHtcbiAgICAgICAgaWYgKHRoaXMuaXNJbml0aWFsaXplZCkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQ2hlY2sgaWYgdGhpcyBpcyBhIG5ldyBleHRlbnNpb24gKG5vdCB5ZXQgc2F2ZWQgaW4gZGF0YWJhc2UpXG4gICAgICAgIC8vIENoZWNrIGhpZGRlbiBmaWVsZCBkaXJlY3RseSBpbnN0ZWFkIG9mIHVzaW5nIFNlbWFudGljIFVJIGZvcm0gQVBJXG4gICAgICAgIGNvbnN0ICRpc05ld0ZpZWxkID0gJCgnI2V4dGVuc2lvbnMtZm9ybSBpbnB1dFtuYW1lPVwiX2lzTmV3XCJdJyk7XG4gICAgICAgIGNvbnN0IGlzTmV3ID0gJGlzTmV3RmllbGQubGVuZ3RoID4gMCAmJiAkaXNOZXdGaWVsZC52YWwoKSA9PT0gJ3RydWUnO1xuXG4gICAgICAgIC8vIFNraXAgc3RhdHVzIG1vbml0b3JpbmcgZm9yIG5ldyBleHRlbnNpb25zXG4gICAgICAgIGlmIChpc05ldykge1xuICAgICAgICAgICAgdGhpcy5pc0luaXRpYWxpemVkID0gdHJ1ZTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEdldCBleHRlbnNpb24gbnVtYmVyIGZyb20gZm9ybVxuICAgICAgICB0aGlzLmN1cnJlbnRFeHRlbnNpb25JZCA9IHRoaXMuZXh0cmFjdEV4dGVuc2lvbklkKCk7XG4gICAgICAgIGlmICghdGhpcy5jdXJyZW50RXh0ZW5zaW9uSWQpIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENhY2hlIERPTSBlbGVtZW50c1xuICAgICAgICB0aGlzLmNhY2hlRWxlbWVudHMoKTtcblxuICAgICAgICAvLyBTdWJzY3JpYmUgdG8gRXZlbnRCdXMgZm9yIHJlYWwtdGltZSB1cGRhdGVzXG4gICAgICAgIHRoaXMuc3Vic2NyaWJlVG9FdmVudHMoKTtcblxuICAgICAgICAvLyBNYWtlIHNpbmdsZSBpbml0aWFsIEFQSSBjYWxsXG4gICAgICAgIHRoaXMubG9hZEluaXRpYWxTdGF0dXMoKTtcblxuICAgICAgICAvLyBMb2FkIHNlY3VyaXR5IGRhdGFcbiAgICAgICAgdGhpcy5sb2FkU2VjdXJpdHlEYXRhKCk7XG5cbiAgICAgICAgLy8gU3RhcnQgdGltZXIgZm9yIHVwZGF0aW5nIG9ubGluZSBkdXJhdGlvbnNcbiAgICAgICAgdGhpcy5zdGFydER1cmF0aW9uVXBkYXRlVGltZXIoKTtcblxuICAgICAgICB0aGlzLmlzSW5pdGlhbGl6ZWQgPSB0cnVlO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogRXh0cmFjdCBleHRlbnNpb24gSUQgZnJvbSB0aGUgZm9ybVxuICAgICAqL1xuICAgIGV4dHJhY3RFeHRlbnNpb25JZCgpIHtcbiAgICAgICAgLy8gRmlyc3QsIHRyeSB0byBnZXQgdGhlIHBob25lIG51bWJlciBmcm9tIGZvcm0gZmllbGQgKHByaW1hcnkpXG4gICAgICAgIGNvbnN0ICRudW1iZXJGaWVsZCA9ICQoJ2lucHV0W25hbWU9XCJudW1iZXJcIl0nKTtcbiAgICAgICAgaWYgKCRudW1iZXJGaWVsZC5sZW5ndGggJiYgJG51bWJlckZpZWxkLnZhbCgpKSB7XG4gICAgICAgICAgICAvLyBUcnkgdG8gZ2V0IHVubWFza2VkIHZhbHVlIGlmIGlucHV0bWFzayBpcyBhcHBsaWVkXG4gICAgICAgICAgICBsZXQgZXh0ZW5zaW9uTnVtYmVyO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBDaGVjayBpZiBpbnB1dG1hc2sgaXMgYXZhaWxhYmxlIGFuZCBhcHBsaWVkIHRvIHRoZSBmaWVsZFxuICAgICAgICAgICAgaWYgKHR5cGVvZiAkbnVtYmVyRmllbGQuaW5wdXRtYXNrID09PSAnZnVuY3Rpb24nKSB7XG4gICAgICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgICAgICAgLy8gR2V0IHVubWFza2VkIHZhbHVlIChvbmx5IHRoZSBhY3R1YWwgaW5wdXQgd2l0aG91dCBtYXNrIGNoYXJhY3RlcnMpXG4gICAgICAgICAgICAgICAgICAgIGV4dGVuc2lvbk51bWJlciA9ICRudW1iZXJGaWVsZC5pbnB1dG1hc2soJ3VubWFza2VkdmFsdWUnKTtcbiAgICAgICAgICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIEZhbGxiYWNrIGlmIGlucHV0bWFzayBtZXRob2QgZmFpbHNcbiAgICAgICAgICAgICAgICAgICAgZXh0ZW5zaW9uTnVtYmVyID0gJG51bWJlckZpZWxkLnZhbCgpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgZXh0ZW5zaW9uTnVtYmVyID0gJG51bWJlckZpZWxkLnZhbCgpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBDbGVhbiB1cCB0aGUgdmFsdWUgLSByZW1vdmUgYW55IHJlbWFpbmluZyBtYXNrIGNoYXJhY3RlcnMgbGlrZSB1bmRlcnNjb3JlXG4gICAgICAgICAgICBleHRlbnNpb25OdW1iZXIgPSBleHRlbnNpb25OdW1iZXIucmVwbGFjZSgvW14wLTldL2csICcnKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gT25seSByZXR1cm4gaWYgd2UgaGF2ZSBhY3R1YWwgZGlnaXRzXG4gICAgICAgICAgICBpZiAoZXh0ZW5zaW9uTnVtYmVyICYmIGV4dGVuc2lvbk51bWJlci5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgcmV0dXJuIGV4dGVuc2lvbk51bWJlcjtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gRmFsbGJhY2sgdG8gVVJMIHBhcmFtZXRlclxuICAgICAgICBjb25zdCB1cmxNYXRjaCA9IHdpbmRvdy5sb2NhdGlvbi5wYXRobmFtZS5tYXRjaCgvXFwvZXh0ZW5zaW9uc1xcL21vZGlmeVxcLyhcXGQrKS8pO1xuICAgICAgICBpZiAodXJsTWF0Y2ggJiYgdXJsTWF0Y2hbMV0pIHtcbiAgICAgICAgICAgIC8vIFRoaXMgaXMgZGF0YWJhc2UgSUQsIHdlIG5lZWQgdG8gd2FpdCBmb3IgZm9ybSB0byBsb2FkXG4gICAgICAgICAgICAvLyBXZSdsbCBnZXQgdGhlIGFjdHVhbCBleHRlbnNpb24gbnVtYmVyIGFmdGVyIGZvcm0gbG9hZHNcbiAgICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICByZXR1cm4gbnVsbDtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIENhY2hlIERPTSBlbGVtZW50c1xuICAgICAqL1xuICAgIGNhY2hlRWxlbWVudHMoKSB7XG4gICAgICAgIHRoaXMuJHN0YXR1c0xhYmVsID0gJCgnI3N0YXR1cycpO1xuICAgICAgICB0aGlzLiRhY3RpdmVEZXZpY2VzTGlzdCA9ICQoJyNhY3RpdmUtZGV2aWNlcy1saXN0Jyk7XG4gICAgICAgIHRoaXMuJGRldmljZUhpc3RvcnlMaXN0ID0gJCgnI2RldmljZS1oaXN0b3J5LWxpc3QnKTtcbiAgICAgICAgdGhpcy4kc2VjdXJpdHlUYWJsZSA9ICQoJyNzZWN1cml0eS1mYWlsZWQtYXV0aC10YWJsZScpO1xuICAgICAgICB0aGlzLiRub1NlY3VyaXR5RGF0YSA9ICQoJyNuby1zZWN1cml0eS1kYXRhJyk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBMb2FkIGluaXRpYWwgc3RhdHVzIHdpdGggc2luZ2xlIEFQSSBjYWxsXG4gICAgICovXG4gICAgbG9hZEluaXRpYWxTdGF0dXMoKSB7XG4gICAgICAgIC8vIFJlLWNoZWNrIGV4dGVuc2lvbiBJRCBhZnRlciBmb3JtIGxvYWRzXG4gICAgICAgIGlmICghdGhpcy5jdXJyZW50RXh0ZW5zaW9uSWQpIHtcbiAgICAgICAgICAgIHRoaXMuY3VycmVudEV4dGVuc2lvbklkID0gdGhpcy5leHRyYWN0RXh0ZW5zaW9uSWQoKTtcbiAgICAgICAgICAgIGlmICghdGhpcy5jdXJyZW50RXh0ZW5zaW9uSWQpIHtcbiAgICAgICAgICAgICAgICAvLyBUcnkgYWdhaW4gYWZ0ZXIgZGVsYXkgKGZvcm0gbWlnaHQgc3RpbGwgYmUgbG9hZGluZylcbiAgICAgICAgICAgICAgICBzZXRUaW1lb3V0KCgpID0+IHRoaXMubG9hZEluaXRpYWxTdGF0dXMoKSwgNTAwKTtcbiAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIFxuICAgICAgICAvLyBNYWtlIHNpbmdsZSBBUEkgY2FsbCBmb3IgY3VycmVudCBzdGF0dXNcbiAgICAgICAgU2lwQVBJLmdldFN0YXR1cyh0aGlzLmN1cnJlbnRFeHRlbnNpb25JZCwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICBpZiAocmVzcG9uc2UgJiYgcmVzcG9uc2UucmVzdWx0ICYmIHJlc3BvbnNlLmRhdGEpIHtcbiAgICAgICAgICAgICAgICB0aGlzLnVwZGF0ZVN0YXR1cyhyZXNwb25zZS5kYXRhKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBBbHNvIGxvYWQgaGlzdG9yaWNhbCBkYXRhXG4gICAgICAgIHRoaXMubG9hZEhpc3RvcmljYWxEYXRhKCk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBMb2FkIGhpc3RvcmljYWwgZGF0YSBmcm9tIEFQSVxuICAgICAqL1xuICAgIGxvYWRIaXN0b3JpY2FsRGF0YSgpIHtcbiAgICAgICAgaWYgKCF0aGlzLmN1cnJlbnRFeHRlbnNpb25JZCkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gRmV0Y2ggaGlzdG9yeSBmcm9tIEFQSVxuICAgICAgICBTaXBBUEkuZ2V0SGlzdG9yeSh0aGlzLmN1cnJlbnRFeHRlbnNpb25JZCwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICBpZiAocmVzcG9uc2UgJiYgcmVzcG9uc2UucmVzdWx0ICYmIHJlc3BvbnNlLmRhdGEgJiYgcmVzcG9uc2UuZGF0YS5oaXN0b3J5KSB7XG4gICAgICAgICAgICAgICAgdGhpcy5kaXNwbGF5SGlzdG9yaWNhbERhdGEocmVzcG9uc2UuZGF0YS5oaXN0b3J5KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBTdWJzY3JpYmUgdG8gRXZlbnRCdXMgZm9yIHJlYWwtdGltZSB1cGRhdGVzXG4gICAgICovXG4gICAgc3Vic2NyaWJlVG9FdmVudHMoKSB7XG4gICAgICAgIGlmICh0eXBlb2YgRXZlbnRCdXMgIT09ICd1bmRlZmluZWQnKSB7XG4gICAgICAgICAgICBFdmVudEJ1cy5zdWJzY3JpYmUoJ2V4dGVuc2lvbi1zdGF0dXMnLCAobWVzc2FnZSkgPT4ge1xuICAgICAgICAgICAgICAgIHRoaXMuaGFuZGxlRXZlbnRCdXNNZXNzYWdlKG1lc3NhZ2UpO1xuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBSZWZyZXNoIHNlY3VyaXR5IGRhdGEgb24gY29uZmlnIGNoYW5nZXNcbiAgICAgICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ0NvbmZpZ0RhdGFDaGFuZ2VkJywgKCkgPT4ge1xuICAgICAgICAgICAgdGhpcy5sb2FkU2VjdXJpdHlEYXRhKCk7XG4gICAgICAgIH0pO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogSGFuZGxlIEV2ZW50QnVzIG1lc3NhZ2VcbiAgICAgKi9cbiAgICBoYW5kbGVFdmVudEJ1c01lc3NhZ2UobWVzc2FnZSkge1xuICAgICAgICBpZiAoIW1lc3NhZ2UpIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gRXZlbnRCdXMgbm93IHNlbmRzIGRhdGEgZGlyZWN0bHkgd2l0aG91dCBkb3VibGUgbmVzdGluZ1xuICAgICAgICBjb25zdCBkYXRhID0gbWVzc2FnZTtcbiAgICAgICAgaWYgKGRhdGEuc3RhdHVzZXMgJiYgZGF0YS5zdGF0dXNlc1t0aGlzLmN1cnJlbnRFeHRlbnNpb25JZF0pIHtcbiAgICAgICAgICAgIHRoaXMudXBkYXRlU3RhdHVzKGRhdGEuc3RhdHVzZXNbdGhpcy5jdXJyZW50RXh0ZW5zaW9uSWRdKTtcbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogVXBkYXRlIHN0YXR1cyBkaXNwbGF5XG4gICAgICovXG4gICAgdXBkYXRlU3RhdHVzKHN0YXR1c0RhdGEpIHtcbiAgICAgICAgaWYgKCFzdGF0dXNEYXRhKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIFVwZGF0ZSBzdGF0dXMgbGFiZWxcbiAgICAgICAgdGhpcy51cGRhdGVTdGF0dXNMYWJlbChzdGF0dXNEYXRhLnN0YXR1cyk7XG4gICAgICAgIFxuICAgICAgICAvLyBVcGRhdGUgYWN0aXZlIGRldmljZXNcbiAgICAgICAgdGhpcy51cGRhdGVBY3RpdmVEZXZpY2VzKHN0YXR1c0RhdGEuZGV2aWNlcyB8fCBbXSk7XG4gICAgICAgIFxuICAgICAgICAvLyBEb24ndCBhZGQgdG8gaGlzdG9yeSAtIGhpc3RvcnkgaXMgbG9hZGVkIGZyb20gQVBJIG9ubHlcbiAgICAgICAgLy8gdGhpcy5hZGRUb0hpc3Rvcnkoc3RhdHVzRGF0YSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBVcGRhdGUgc3RhdHVzIGxhYmVsXG4gICAgICovXG4gICAgdXBkYXRlU3RhdHVzTGFiZWwoc3RhdHVzKSB7XG4gICAgICAgIGlmICghdGhpcy4kc3RhdHVzTGFiZWwpIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgY29uc3QgY29sb3IgPSB0aGlzLmdldENvbG9yRm9yU3RhdHVzKHN0YXR1cyk7XG4gICAgICAgIGNvbnN0IGxhYmVsID0gZ2xvYmFsVHJhbnNsYXRlW2BleF9TdGF0dXMke3N0YXR1c31gXSB8fCBzdGF0dXM7XG4gICAgICAgIFxuICAgICAgICAvLyBSZW1vdmUgbG9hZGluZyBjbGFzcyBhbmQgdXBkYXRlIGNvbnRlbnRcbiAgICAgICAgdGhpcy4kc3RhdHVzTGFiZWxcbiAgICAgICAgICAgIC5yZW1vdmVDbGFzcygnZ3JleSBncmVlbiByZWQgeWVsbG93IGxvYWRpbmcnKVxuICAgICAgICAgICAgLmFkZENsYXNzKGNvbG9yKVxuICAgICAgICAgICAgLmh0bWwoYCR7bGFiZWx9YCk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBHZXQgY29sb3IgZm9yIHN0YXR1cyB2YWx1ZVxuICAgICAqL1xuICAgIGdldENvbG9yRm9yU3RhdHVzKHN0YXR1cykge1xuICAgICAgICBzd2l0Y2ggKHN0YXR1cykge1xuICAgICAgICAgICAgY2FzZSAnQXZhaWxhYmxlJzpcbiAgICAgICAgICAgICAgICByZXR1cm4gJ2dyZWVuJztcbiAgICAgICAgICAgIGNhc2UgJ1VuYXZhaWxhYmxlJzpcbiAgICAgICAgICAgICAgICByZXR1cm4gJ2dyZXknO1xuICAgICAgICAgICAgY2FzZSAnRGlzYWJsZWQnOlxuICAgICAgICAgICAgICAgIHJldHVybiAnZ3JleSc7XG4gICAgICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgICAgICAgIHJldHVybiAnZ3JleSc7XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBhY3RpdmUgZGV2aWNlcyBsaXN0XG4gICAgICovXG4gICAgdXBkYXRlQWN0aXZlRGV2aWNlcyhkZXZpY2VzKSB7XG4gICAgICAgIGlmICghdGhpcy4kYWN0aXZlRGV2aWNlc0xpc3QgfHwgIUFycmF5LmlzQXJyYXkoZGV2aWNlcykpIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmIChkZXZpY2VzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgdGhpcy4kYWN0aXZlRGV2aWNlc0xpc3QuaHRtbChgXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIHBsYWNlaG9sZGVyIHNlZ21lbnRcIj5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIGljb24gaGVhZGVyXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cImRlc2t0b3AgaWNvblwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICR7Z2xvYmFsVHJhbnNsYXRlLmV4X05vQWN0aXZlRGV2aWNlc31cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICBgKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gVXNlIGxpc3Qgd2l0aCB0ZWFsIGxhYmVscyBsaWtlIHRoZSBvbGQgZW5kcG9pbnQtbGlzdFxuICAgICAgICBsZXQgZGV2aWNlc0h0bWwgPSAnPGRpdiBjbGFzcz1cInVpIGxpc3RcIj4nO1xuICAgICAgICBcbiAgICAgICAgZGV2aWNlcy5mb3JFYWNoKChkZXZpY2UpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IHVzZXJBZ2VudCA9IGRldmljZS51c2VyX2FnZW50IHx8ICdVbmtub3duJztcbiAgICAgICAgICAgIGNvbnN0IGlwID0gZGV2aWNlLmlwIHx8IGRldmljZS5jb250YWN0X2lwIHx8ICctJztcbiAgICAgICAgICAgIGNvbnN0IHBvcnQgPSBkZXZpY2UucG9ydCB8fCAnJztcbiAgICAgICAgICAgIGNvbnN0IGlwRGlzcGxheSA9IHBvcnQgPyBgJHtpcH06JHtwb3J0fWAgOiBpcDtcbiAgICAgICAgICAgIGNvbnN0IHJ0dCA9IGRldmljZS5ydHQgIT09IG51bGwgJiYgZGV2aWNlLnJ0dCAhPT0gdW5kZWZpbmVkIFxuICAgICAgICAgICAgICAgID8gYCAoJHtkZXZpY2UucnR0LnRvRml4ZWQoMil9IG1zKWAgXG4gICAgICAgICAgICAgICAgOiAnJztcbiAgICAgICAgICAgIGNvbnN0IGlkID0gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGAke3VzZXJBZ2VudH18JHtpcH1gKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgZGV2aWNlc0h0bWwgKz0gYFxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJpdGVtXCIgZGF0YS1pZD1cIiR7aWR9XCI+XG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSB0ZWFsIGxhYmVsXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbCh1c2VyQWdlbnQpfVxuICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImRldGFpbFwiPiR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGlwRGlzcGxheSl9JHtydHR9PC9kaXY+XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgYDtcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICBkZXZpY2VzSHRtbCArPSAnPC9kaXY+JztcbiAgICAgICAgdGhpcy4kYWN0aXZlRGV2aWNlc0xpc3QuaHRtbChkZXZpY2VzSHRtbCk7XG5cbiAgICAgICAgLy8gQWRkIGNsaWNrIGhhbmRsZXIgdG8gY29weSBJUCBhZGRyZXNzXG4gICAgICAgIHRoaXMuYXR0YWNoRGV2aWNlQ2xpY2tIYW5kbGVycygpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBBdHRhY2ggY2xpY2sgaGFuZGxlcnMgdG8gZGV2aWNlIGxhYmVscyBmb3IgSVAgY29weWluZ1xuICAgICAqL1xuICAgIGF0dGFjaERldmljZUNsaWNrSGFuZGxlcnMoKSB7XG4gICAgICAgIHRoaXMuJGFjdGl2ZURldmljZXNMaXN0LmZpbmQoJy5pdGVtIC51aS5sYWJlbCcpLm9uKCdjbGljaycsIGZ1bmN0aW9uKGUpIHtcbiAgICAgICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcblxuICAgICAgICAgICAgY29uc3QgJGxhYmVsID0gJCh0aGlzKTtcbiAgICAgICAgICAgIGNvbnN0ICRpdGVtID0gJGxhYmVsLmNsb3Nlc3QoJy5pdGVtJyk7XG4gICAgICAgICAgICBjb25zdCBkYXRhSWQgPSAkaXRlbS5kYXRhKCdpZCcpO1xuXG4gICAgICAgICAgICBpZiAoIWRhdGFJZCkgcmV0dXJuO1xuXG4gICAgICAgICAgICAvLyBFeHRyYWN0IElQIGZyb20gZGF0YS1pZCAoZm9ybWF0OiBcIlVzZXJBZ2VudHxJUFwiKVxuICAgICAgICAgICAgY29uc3QgaXAgPSBkYXRhSWQuc2xpY2UoZGF0YUlkLmxhc3RJbmRleE9mKCd8JykgKyAxKTtcblxuICAgICAgICAgICAgaWYgKCFpcCB8fCBpcCA9PT0gJy0nKSByZXR1cm47XG5cbiAgICAgICAgICAgIC8vIENvcHkgdG8gY2xpcGJvYXJkIHVzaW5nIHRoZSBzYW1lIG1ldGhvZCBhcyBwYXNzd29yZCB3aWRnZXRcbiAgICAgICAgICAgIGlmIChuYXZpZ2F0b3IuY2xpcGJvYXJkICYmIG5hdmlnYXRvci5jbGlwYm9hcmQud3JpdGVUZXh0KSB7XG4gICAgICAgICAgICAgICAgbmF2aWdhdG9yLmNsaXBib2FyZC53cml0ZVRleHQoaXApLnRoZW4oKCkgPT4ge1xuICAgICAgICAgICAgICAgICAgICAvLyBTaG93IHN1Y2Nlc3MgZmVlZGJhY2tcbiAgICAgICAgICAgICAgICAgICAgJGxhYmVsLnRyYW5zaXRpb24oJ3B1bHNlJyk7XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gVGVtcG9yYXJpbHkgY2hhbmdlIHRoZSBsYWJlbCBjb2xvciB0byBpbmRpY2F0ZSBzdWNjZXNzXG4gICAgICAgICAgICAgICAgICAgICRsYWJlbC5yZW1vdmVDbGFzcygndGVhbCcpLmFkZENsYXNzKCdncmVlbicpO1xuICAgICAgICAgICAgICAgICAgICBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICAgICAgICAgICAgICAgICRsYWJlbC5yZW1vdmVDbGFzcygnZ3JlZW4nKS5hZGRDbGFzcygndGVhbCcpO1xuICAgICAgICAgICAgICAgICAgICB9LCAxMDAwKTtcblxuICAgICAgICAgICAgICAgICAgICAvLyBTaG93IHBvcHVwIG1lc3NhZ2VcbiAgICAgICAgICAgICAgICAgICAgJGxhYmVsLnBvcHVwKHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbnRlbnQ6IGAke2dsb2JhbFRyYW5zbGF0ZS5leF9JcENvcGllZH06ICR7aXB9YCxcbiAgICAgICAgICAgICAgICAgICAgICAgIG9uOiAnbWFudWFsJyxcbiAgICAgICAgICAgICAgICAgICAgICAgIHBvc2l0aW9uOiAndG9wIGNlbnRlcidcbiAgICAgICAgICAgICAgICAgICAgfSkucG9wdXAoJ3Nob3cnKTtcblxuICAgICAgICAgICAgICAgICAgICBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICAgICAgICAgICAgICAgICRsYWJlbC5wb3B1cCgnaGlkZScpLnBvcHVwKCdkZXN0cm95Jyk7XG4gICAgICAgICAgICAgICAgICAgIH0sIDIwMDApO1xuICAgICAgICAgICAgICAgIH0pLmNhdGNoKGVyciA9PiB7XG4gICAgICAgICAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoJ0ZhaWxlZCB0byBjb3B5IElQOicsIGVycik7XG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIC8vIEZhbGxiYWNrIGZvciBvbGRlciBicm93c2Vyc1xuICAgICAgICAgICAgICAgIGNvbnN0ICR0ZW1wID0gJCgnPGlucHV0PicpO1xuICAgICAgICAgICAgICAgICQoJ2JvZHknKS5hcHBlbmQoJHRlbXApO1xuICAgICAgICAgICAgICAgICR0ZW1wLnZhbChpcCkuc2VsZWN0KCk7XG4gICAgICAgICAgICAgICAgZG9jdW1lbnQuZXhlY0NvbW1hbmQoJ2NvcHknKTtcbiAgICAgICAgICAgICAgICAkdGVtcC5yZW1vdmUoKTtcblxuICAgICAgICAgICAgICAgIC8vIFNob3cgZmVlZGJhY2tcbiAgICAgICAgICAgICAgICAkbGFiZWwudHJhbnNpdGlvbigncHVsc2UnKTtcbiAgICAgICAgICAgICAgICAkbGFiZWwucmVtb3ZlQ2xhc3MoJ3RlYWwnKS5hZGRDbGFzcygnZ3JlZW4nKTtcbiAgICAgICAgICAgICAgICBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICAgICAgICAgICAgJGxhYmVsLnJlbW92ZUNsYXNzKCdncmVlbicpLmFkZENsYXNzKCd0ZWFsJyk7XG4gICAgICAgICAgICAgICAgfSwgMTAwMCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIEFkZCBjdXJzb3IgcG9pbnRlciBzdHlsZVxuICAgICAgICB0aGlzLiRhY3RpdmVEZXZpY2VzTGlzdC5maW5kKCcuaXRlbSAudWkubGFiZWwnKS5jc3MoJ2N1cnNvcicsICdwb2ludGVyJyk7XG4gICAgfSxcblxuXG4gICAgLyoqXG4gICAgICogRGlzcGxheSBoaXN0b3JpY2FsIGRhdGEgZnJvbSBBUEkgd2l0aCBkZXZpY2UgZ3JvdXBpbmdcbiAgICAgKi9cbiAgICBkaXNwbGF5SGlzdG9yaWNhbERhdGEoaGlzdG9yeURhdGEpIHtcbiAgICAgICAgaWYgKCF0aGlzLiRkZXZpY2VIaXN0b3J5TGlzdCB8fCAhQXJyYXkuaXNBcnJheShoaXN0b3J5RGF0YSkpIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmIChoaXN0b3J5RGF0YS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgIHRoaXMuJGRldmljZUhpc3RvcnlMaXN0Lmh0bWwoYFxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSBwbGFjZWhvbGRlciBzZWdtZW50XCI+XG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSBpY29uIGhlYWRlclwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJoaXN0b3J5IGljb25cIj48L2k+XG4gICAgICAgICAgICAgICAgICAgICAgICAke2dsb2JhbFRyYW5zbGF0ZS5leF9Ob0hpc3RvcnlBdmFpbGFibGV9XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgYCk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAvLyBHcm91cCBoaXN0b3J5IGJ5IGRldmljZVxuICAgICAgICBjb25zdCBkZXZpY2VHcm91cHMgPSB0aGlzLmdyb3VwSGlzdG9yeUJ5RGV2aWNlKGhpc3RvcnlEYXRhKTtcblxuICAgICAgICAvLyBCdWlsZCBIVE1MIGZvciBncm91cGVkIGRpc3BsYXkgLSBzaW1wbGlmaWVkIHN0cnVjdHVyZVxuICAgICAgICBsZXQgaGlzdG9yeUh0bWwgPSAnPGRpdiBjbGFzcz1cInVpIGRpdmlkZWQgbGlzdFwiPic7XG5cbiAgICAgICAgT2JqZWN0LmVudHJpZXMoZGV2aWNlR3JvdXBzKS5mb3JFYWNoKChbZGV2aWNlS2V5LCBzZXNzaW9uc10sIGRldmljZUluZGV4KSA9PiB7XG4gICAgICAgICAgICBjb25zdCBzZXBhcmF0b3IgPSBkZXZpY2VLZXkubGFzdEluZGV4T2YoJ3wnKTtcbiAgICAgICAgICAgIGNvbnN0IHVzZXJBZ2VudCA9IGRldmljZUtleS5zbGljZSgwLCBzZXBhcmF0b3IpO1xuICAgICAgICAgICAgY29uc3QgaXAgPSBkZXZpY2VLZXkuc2xpY2Uoc2VwYXJhdG9yICsgMSk7XG4gICAgICAgICAgICBjb25zdCBkZXZpY2VOYW1lID0gdXNlckFnZW50IHx8ICdVbmtub3duIERldmljZSc7XG4gICAgICAgICAgICBjb25zdCBkZXZpY2VJUCA9IChpcCAmJiBpcCAhPT0gJ1Vua25vd24nKSA/IGlwIDogJyc7XG4gICAgICAgICAgICBjb25zdCBkZXZpY2VJZCA9IGBkZXZpY2UtJHtkZXZpY2VJbmRleH1gO1xuXG4gICAgICAgICAgICAvLyBHZXQgY291bnRyeSBpbmZvcm1hdGlvbiBmcm9tIHRoZSBtb3N0IHJlY2VudCBzZXNzaW9uXG4gICAgICAgICAgICBjb25zdCBjb3VudHJ5ID0gc2Vzc2lvbnNbMF0/LmNvdW50cnkgfHwgJyc7XG4gICAgICAgICAgICBjb25zdCBjb3VudHJ5TmFtZSA9IHNlc3Npb25zWzBdPy5jb3VudHJ5TmFtZSB8fCAnJztcblxuICAgICAgICAgICAgLy8gQnVpbGQgY291bnRyeSBmbGFnIEhUTUxcbiAgICAgICAgICAgIGxldCBjb3VudHJ5RmxhZ0h0bWwgPSAnJztcbiAgICAgICAgICAgIGlmIChjb3VudHJ5ICYmIGNvdW50cnkgIT09ICdMT0NBTCcpIHtcbiAgICAgICAgICAgICAgICAvLyBJbnRlcm5hdGlvbmFsIElQIC0gc2hvdyBjb3VudHJ5IGZsYWdcbiAgICAgICAgICAgICAgICBjb3VudHJ5RmxhZ0h0bWwgPSBgPHNwYW4gY2xhc3M9XCJjb3VudHJ5LWZsYWdcIiBkYXRhLWNvbnRlbnQ9XCIke2NvdW50cnlOYW1lfVwiIGRhdGEtcG9zaXRpb249XCJ0b3AgY2VudGVyXCIgc3R5bGU9XCJtYXJnaW4tbGVmdDogNHB4O1wiPjxpIGNsYXNzPVwiZmxhZyAke2NvdW50cnkudG9Mb3dlckNhc2UoKX1cIj48L2k+PC9zcGFuPmA7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKGNvdW50cnkgPT09ICdMT0NBTCcpIHtcbiAgICAgICAgICAgICAgICAvLyBMb2NhbCBuZXR3b3JrIC0gc2hvdyBuZXR3b3JrIGljb24gaW5zdGVhZCBvZiBmbGFnXG4gICAgICAgICAgICAgICAgY291bnRyeUZsYWdIdG1sID0gYDxzcGFuIGNsYXNzPVwiY291bnRyeS1mbGFnXCIgZGF0YS1jb250ZW50PVwiJHtjb3VudHJ5TmFtZX1cIiBkYXRhLXBvc2l0aW9uPVwidG9wIGNlbnRlclwiIHN0eWxlPVwibWFyZ2luLWxlZnQ6IDRweDsgY29sb3I6ICM5OTk7XCI+PGkgY2xhc3M9XCJldGhlcm5ldCBpY29uXCI+PC9pPjwvc3Bhbj5gO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBDcmVhdGUgdGltZWxpbmUgSFRNTCBmb3IgdGhpcyBkZXZpY2VcbiAgICAgICAgICAgIGNvbnN0IHRpbWVsaW5lSHRtbCA9IHRoaXMuY3JlYXRlRGV2aWNlVGltZWxpbmUoc2Vzc2lvbnMsIGRldmljZUlkKTtcblxuICAgICAgICAgICAgLy8gRGV2aWNlIGhlYWRlciAtIGV4YWN0bHkgYXMgcmVxdWVzdGVkXG4gICAgICAgICAgICBoaXN0b3J5SHRtbCArPSBgXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cIml0ZW1cIj5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNvbnRlbnRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSBzbWFsbCBoZWFkZXJcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cIm1vYmlsZSBhbHRlcm5hdGUgaWNvblwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY29udGVudFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChkZXZpY2VOYW1lKX1cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgJHtkZXZpY2VJUCA/IGA8c3BhbiBzdHlsZT1cImNvbG9yOiBncmV5OyBmb250LXNpemU6MC43ZW07XCI+JHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZGV2aWNlSVApfTwvc3Bhbj5gIDogJyd9XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICR7Y291bnRyeUZsYWdIdG1sfVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICAke3RpbWVsaW5lSHRtbH1cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJkZXNjcmlwdGlvblwiPlxuICAgICAgICAgICAgYDtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gU2Vzc2lvbnMgdGltZWxpbmUgLSBzaW1wbGlmaWVkXG4gICAgICAgICAgICBzZXNzaW9ucy5mb3JFYWNoKChzZXNzaW9uLCBpbmRleCkgPT4ge1xuICAgICAgICAgICAgICAgIC8vIENoZWNrIGV2ZW50IHR5cGUgdG8gZGV0ZXJtaW5lIGFjdHVhbCBkZXZpY2Ugc3RhdHVzXG4gICAgICAgICAgICAgICAgbGV0IGlzT25saW5lID0gc2Vzc2lvbi5zdGF0dXMgPT09ICdBdmFpbGFibGUnO1xuICAgICAgICAgICAgICAgIGxldCBldmVudExhYmVsID0gJyc7XG5cbiAgICAgICAgICAgICAgICAvLyBIYW5kbGUgZGV2aWNlLXNwZWNpZmljIGV2ZW50c1xuICAgICAgICAgICAgICAgIGlmIChzZXNzaW9uLmV2ZW50X3R5cGUgPT09ICdkZXZpY2VfcmVtb3ZlZCcpIHtcbiAgICAgICAgICAgICAgICAgICAgaXNPbmxpbmUgPSBmYWxzZTtcbiAgICAgICAgICAgICAgICAgICAgZXZlbnRMYWJlbCA9IGAgJHtnbG9iYWxUcmFuc2xhdGUuZXhfRGV2aWNlRGlzY29ubmVjdGVkfWA7XG4gICAgICAgICAgICAgICAgfSBlbHNlIGlmIChzZXNzaW9uLmV2ZW50X3R5cGUgPT09ICdkZXZpY2VfYWRkZWQnKSB7XG4gICAgICAgICAgICAgICAgICAgIGlzT25saW5lID0gdHJ1ZTtcbiAgICAgICAgICAgICAgICAgICAgZXZlbnRMYWJlbCA9IGAgJHtnbG9iYWxUcmFuc2xhdGUuZXhfRGV2aWNlQ29ubmVjdGVkfWA7XG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgY29uc3QgcnR0TGFiZWwgPSB0aGlzLmdldFJ0dExhYmVsKHNlc3Npb24ucnR0KTtcbiAgICAgICAgICAgICAgICAvLyBGb3JtYXQgZGF0ZXRpbWUgd2l0aCBkYXRlIGFuZCB0aW1lXG4gICAgICAgICAgICAgICAgY29uc3QgZGF0ZXRpbWUgPSB0aGlzLmZvcm1hdERhdGVUaW1lKHNlc3Npb24uZGF0ZSB8fCBzZXNzaW9uLnRpbWVzdGFtcCk7XG5cbiAgICAgICAgICAgICAgICAvLyBVc2UgY2lyY3VsYXIgbGFiZWxzIGxpa2UgaW4gZXh0ZW5zaW9ucyBsaXN0XG4gICAgICAgICAgICAgICAgY29uc3Qgc3RhdHVzQ2xhc3MgPSBpc09ubGluZSA/ICdncmVlbicgOiAnZ3JleSc7XG4gICAgICAgICAgICAgICAgY29uc3Qgc3RhdHVzVGl0bGUgPSBpc09ubGluZSA/ICdPbmxpbmUnIDogJ09mZmxpbmUnO1xuXG4gICAgICAgICAgICAgICAgbGV0IGR1cmF0aW9uSHRtbCA9ICcnO1xuICAgICAgICAgICAgICAgIC8vIEZvciB0aGUgZmlyc3QgKG1vc3QgcmVjZW50KSBlbnRyeSB0aGF0IGlzIG9ubGluZSwgYWRkIGxpdmUgZHVyYXRpb25cbiAgICAgICAgICAgICAgICBpZiAoaW5kZXggPT09IDAgJiYgaXNPbmxpbmUgJiYgc2Vzc2lvbi5ldmVudF90eXBlICE9PSAnZGV2aWNlX3JlbW92ZWQnKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIEFkZCBkYXRhIGF0dHJpYnV0ZSB3aXRoIHRpbWVzdGFtcCBmb3IgbGl2ZSB1cGRhdGluZ1xuICAgICAgICAgICAgICAgICAgICBkdXJhdGlvbkh0bWwgPSBgPHNwYW4gY2xhc3M9XCJ1aSBncmV5IHRleHQgb25saW5lLWR1cmF0aW9uXCIgc3R5bGU9XCJtYXJnaW4tbGVmdDogOHB4O1wiXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBkYXRhLW9ubGluZS1zaW5jZT1cIiR7c2Vzc2lvbi50aW1lc3RhbXB9XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAke2dsb2JhbFRyYW5zbGF0ZS5leF9PbmxpbmV9ICR7dGhpcy5jYWxjdWxhdGVEdXJhdGlvbkZyb21Ob3coc2Vzc2lvbi50aW1lc3RhbXApfVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvc3Bhbj5gO1xuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIENhbGN1bGF0ZSBzdGF0aWMgZHVyYXRpb24gZm9yIGhpc3RvcmljYWwgZW50cmllc1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBkdXJhdGlvbiA9IHRoaXMuY2FsY3VsYXRlRHVyYXRpb24oc2Vzc2lvbi50aW1lc3RhbXAsIHNlc3Npb25zW2luZGV4IC0gMV0/LnRpbWVzdGFtcCk7XG4gICAgICAgICAgICAgICAgICAgIC8vIEZvcm1hdCBkdXJhdGlvbiB3aXRoIHRyYW5zbGF0aW9uXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGR1cmF0aW9uVGV4dCA9IGR1cmF0aW9uICYmIGlzT25saW5lXG4gICAgICAgICAgICAgICAgICAgICAgICA/IGAke2dsb2JhbFRyYW5zbGF0ZS5leF9PbmxpbmV9ICR7ZHVyYXRpb259YFxuICAgICAgICAgICAgICAgICAgICAgICAgOiBkdXJhdGlvblxuICAgICAgICAgICAgICAgICAgICAgICAgICAgID8gYCR7Z2xvYmFsVHJhbnNsYXRlLmV4X09mZmxpbmV9ICR7ZHVyYXRpb259YFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDogJyc7XG5cbiAgICAgICAgICAgICAgICAgICAgaWYgKGR1cmF0aW9uVGV4dCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgZHVyYXRpb25IdG1sID0gYDxzcGFuIGNsYXNzPVwidWkgZ3JleSB0ZXh0XCIgc3R5bGU9XCJtYXJnaW4tbGVmdDogOHB4O1wiPiR7ZHVyYXRpb25UZXh0fTwvc3Bhbj5gO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgaGlzdG9yeUh0bWwgKz0gYFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgc21hbGwgdGV4dFwiIHN0eWxlPVwibWFyZ2luOiA2cHggMjBweDsgZGlzcGxheTogZmxleDsgYWxpZ24taXRlbXM6IGNlbnRlcjtcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSAke3N0YXR1c0NsYXNzfSBlbXB0eSBjaXJjdWxhciBsYWJlbFwiXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgIHN0eWxlPVwid2lkdGg6IDhweDsgaGVpZ2h0OiA4cHg7IG1pbi1oZWlnaHQ6IDhweDsgbWFyZ2luLXJpZ2h0OiA4cHg7XCJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgdGl0bGU9XCIke3N0YXR1c1RpdGxlfVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICAke2RhdGV0aW1lfVxuICAgICAgICAgICAgICAgICAgICAgICAgJHtydHRMYWJlbH1cbiAgICAgICAgICAgICAgICAgICAgICAgICR7ZHVyYXRpb25IdG1sIHx8IGV2ZW50TGFiZWx9XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIGA7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgaGlzdG9yeUh0bWwgKz0gYFxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgYDtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgaGlzdG9yeUh0bWwgKz0gJzwvZGl2Pic7XG4gICAgICAgIHRoaXMuJGRldmljZUhpc3RvcnlMaXN0Lmh0bWwoaGlzdG9yeUh0bWwpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgdGltZWxpbmUgdG9vbHRpcHNcbiAgICAgICAgdGhpcy5pbml0aWFsaXplVGltZWxpbmVUb29sdGlwcygpO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogR3JvdXAgaGlzdG9yeSBldmVudHMgYnkgZGV2aWNlIGFuZCBzb3J0IGJ5IGxhc3QgZXZlbnRcbiAgICAgKi9cbiAgICBncm91cEhpc3RvcnlCeURldmljZShoaXN0b3J5RGF0YSkge1xuICAgICAgICBjb25zdCBncm91cHMgPSB7fTtcblxuICAgICAgICBoaXN0b3J5RGF0YS5mb3JFYWNoKGVudHJ5ID0+IHtcbiAgICAgICAgICAgIC8vIENyZWF0ZSBkZXZpY2Uga2V5IGZyb20gdXNlcl9hZ2VudCBhbmQgSVBcbiAgICAgICAgICAgIGxldCBkZXZpY2VLZXkgPSAnVW5rbm93bnxVbmtub3duJztcblxuICAgICAgICAgICAgaWYgKGVudHJ5LnVzZXJfYWdlbnQgfHwgZW50cnkuaXBfYWRkcmVzcykge1xuICAgICAgICAgICAgICAgIGRldmljZUtleSA9IGAke2VudHJ5LnVzZXJfYWdlbnQgfHwgJ1Vua25vd24nfXwke2VudHJ5LmlwX2FkZHJlc3MgfHwgJ1Vua25vd24nfWA7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKGVudHJ5LmRldGFpbHMpIHtcbiAgICAgICAgICAgICAgICAvLyBUcnkgdG8gZXh0cmFjdCBkZXZpY2UgaW5mbyBmcm9tIGRldGFpbHNcbiAgICAgICAgICAgICAgICBjb25zdCBtYXRjaCA9IGVudHJ5LmRldGFpbHMubWF0Y2goLyhbXFx3XFxzLl0rKVxccyotXFxzKihbXFxkLl0rKS8pO1xuICAgICAgICAgICAgICAgIGlmIChtYXRjaCkge1xuICAgICAgICAgICAgICAgICAgICBkZXZpY2VLZXkgPSBgJHttYXRjaFsxXS50cmltKCl9fCR7bWF0Y2hbMl0udHJpbSgpfWA7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICBpZiAoIWdyb3Vwc1tkZXZpY2VLZXldKSB7XG4gICAgICAgICAgICAgICAgZ3JvdXBzW2RldmljZUtleV0gPSBbXTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgZ3JvdXBzW2RldmljZUtleV0ucHVzaChlbnRyeSk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFNvcnQgc2Vzc2lvbnMgd2l0aGluIGVhY2ggZ3JvdXAgYnkgdGltZXN0YW1wIChuZXdlc3QgZmlyc3QpXG4gICAgICAgIE9iamVjdC5rZXlzKGdyb3VwcykuZm9yRWFjaChrZXkgPT4ge1xuICAgICAgICAgICAgZ3JvdXBzW2tleV0uc29ydCgoYSwgYikgPT4gYi50aW1lc3RhbXAgLSBhLnRpbWVzdGFtcCk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIENvbnZlcnQgdG8gYXJyYXkgYW5kIHNvcnQgYnkgbW9zdCByZWNlbnQgZXZlbnRcbiAgICAgICAgY29uc3Qgc29ydGVkR3JvdXBzID0gT2JqZWN0LmVudHJpZXMoZ3JvdXBzKVxuICAgICAgICAgICAgLnNvcnQoKGEsIGIpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBHZXQgdGhlIG1vc3QgcmVjZW50IHRpbWVzdGFtcCBmcm9tIGVhY2ggZ3JvdXAgKGZpcnN0IGVsZW1lbnQgc2luY2UgYWxyZWFkeSBzb3J0ZWQpXG4gICAgICAgICAgICAgICAgY29uc3QgYUxhdGVzdCA9IGFbMV1bMF0/LnRpbWVzdGFtcCB8fCAwO1xuICAgICAgICAgICAgICAgIGNvbnN0IGJMYXRlc3QgPSBiWzFdWzBdPy50aW1lc3RhbXAgfHwgMDtcbiAgICAgICAgICAgICAgICByZXR1cm4gYkxhdGVzdCAtIGFMYXRlc3Q7XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAvLyBDb252ZXJ0IGJhY2sgdG8gb2JqZWN0IHdpdGggc29ydGVkIGtleXNcbiAgICAgICAgY29uc3Qgc29ydGVkT2JqZWN0ID0ge307XG4gICAgICAgIHNvcnRlZEdyb3Vwcy5mb3JFYWNoKChba2V5LCB2YWx1ZV0pID0+IHtcbiAgICAgICAgICAgIHNvcnRlZE9iamVjdFtrZXldID0gdmFsdWU7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIHJldHVybiBzb3J0ZWRPYmplY3Q7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBDYWxjdWxhdGUgZHVyYXRpb24gYmV0d2VlbiB0d28gdGltZXN0YW1wc1xuICAgICAqL1xuICAgIGNhbGN1bGF0ZUR1cmF0aW9uKGN1cnJlbnRUaW1lc3RhbXAsIHByZXZpb3VzVGltZXN0YW1wKSB7XG4gICAgICAgIGlmICghcHJldmlvdXNUaW1lc3RhbXApIHJldHVybiBudWxsO1xuICAgICAgICBcbiAgICAgICAgY29uc3QgZGlmZiA9IE1hdGguYWJzKHByZXZpb3VzVGltZXN0YW1wIC0gY3VycmVudFRpbWVzdGFtcCk7XG4gICAgICAgIGNvbnN0IG1pbnV0ZXMgPSBNYXRoLmZsb29yKGRpZmYgLyA2MCk7XG4gICAgICAgIGNvbnN0IGhvdXJzID0gTWF0aC5mbG9vcihtaW51dGVzIC8gNjApO1xuICAgICAgICBjb25zdCBkYXlzID0gTWF0aC5mbG9vcihob3VycyAvIDI0KTtcbiAgICAgICAgXG4gICAgICAgIGlmIChkYXlzID4gMCkge1xuICAgICAgICAgICAgcmV0dXJuIGAke2RheXN9ZCAke2hvdXJzICUgMjR9aGA7XG4gICAgICAgIH0gZWxzZSBpZiAoaG91cnMgPiAwKSB7XG4gICAgICAgICAgICByZXR1cm4gYCR7aG91cnN9aCAke21pbnV0ZXMgJSA2MH1tYDtcbiAgICAgICAgfSBlbHNlIGlmIChtaW51dGVzID4gMCkge1xuICAgICAgICAgICAgcmV0dXJuIGAke21pbnV0ZXN9bWA7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICByZXR1cm4gYCR7ZGlmZn1zYDtcbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogRm9ybWF0IHRpbWUgZm9yIGRpc3BsYXlcbiAgICAgKi9cbiAgICBmb3JtYXRUaW1lKGRhdGVTdHIpIHtcbiAgICAgICAgaWYgKCFkYXRlU3RyKSByZXR1cm4gJyc7XG4gICAgICAgIFxuICAgICAgICAvLyBJZiBpdCdzIGFscmVhZHkgYSBmb3JtYXR0ZWQgZGF0ZSBzdHJpbmcgbGlrZSBcIjIwMjUtMDktMTEgMTE6MzA6MzZcIlxuICAgICAgICBpZiAodHlwZW9mIGRhdGVTdHIgPT09ICdzdHJpbmcnICYmIGRhdGVTdHIuaW5jbHVkZXMoJyAnKSkge1xuICAgICAgICAgICAgY29uc3QgdGltZVBhcnQgPSBkYXRlU3RyLnNwbGl0KCcgJylbMV07XG4gICAgICAgICAgICByZXR1cm4gdGltZVBhcnQgfHwgZGF0ZVN0cjtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gSWYgaXQncyBhIHRpbWVzdGFtcFxuICAgICAgICBpZiAodHlwZW9mIGRhdGVTdHIgPT09ICdudW1iZXInKSB7XG4gICAgICAgICAgICBjb25zdCBkYXRlID0gbmV3IERhdGUoZGF0ZVN0ciAqIDEwMDApO1xuICAgICAgICAgICAgcmV0dXJuIGRhdGUudG9Mb2NhbGVUaW1lU3RyaW5nKCk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIHJldHVybiBkYXRlU3RyO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogR2V0IFJUVCBsYWJlbCB3aXRoIGNvbG9yIGNvZGluZ1xuICAgICAqL1xuICAgIGdldFJ0dExhYmVsKHJ0dCkge1xuICAgICAgICBpZiAocnR0ID09PSBudWxsIHx8IHJ0dCA9PT0gdW5kZWZpbmVkIHx8IHJ0dCA8PSAwKSB7XG4gICAgICAgICAgICByZXR1cm4gJyc7XG4gICAgICAgIH1cblxuICAgICAgICBsZXQgY29sb3IgPSAnZ3JlZW4nO1xuICAgICAgICBpZiAocnR0ID4gMTUwKSB7XG4gICAgICAgICAgICBjb2xvciA9ICdyZWQnO1xuICAgICAgICB9IGVsc2UgaWYgKHJ0dCA+IDUwKSB7XG4gICAgICAgICAgICBjb2xvciA9ICdvbGl2ZSc7ICAvLyB5ZWxsb3cgY2FuIGJlIGhhcmQgdG8gc2VlLCBvbGl2ZSBpcyBiZXR0ZXJcbiAgICAgICAgfVxuXG4gICAgICAgIHJldHVybiBgPHNwYW4gY2xhc3M9XCJ1aSAke2NvbG9yfSB0ZXh0XCIgc3R5bGU9XCJtYXJnaW4tbGVmdDogOHB4O1wiPltSVFQ6ICR7cnR0LnRvRml4ZWQoMCl9bXNdPC9zcGFuPmA7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEZvcm1hdCBkYXRldGltZSB3aXRoIGRhdGUgYW5kIHRpbWUgdXNpbmcgaW50ZXJmYWNlIGxhbmd1YWdlXG4gICAgICovXG4gICAgZm9ybWF0RGF0ZVRpbWUodGltZSkge1xuICAgICAgICBpZiAoIXRpbWUpIHJldHVybiAnLS06LS0nO1xuXG4gICAgICAgIGNvbnN0IGRhdGUgPSBuZXcgRGF0ZSh0eXBlb2YgdGltZSA9PT0gJ3N0cmluZycgPyB0aW1lIDogdGltZSAqIDEwMDApO1xuICAgICAgICBjb25zdCBub3cgPSBuZXcgRGF0ZSgpO1xuXG4gICAgICAgIC8vIENoZWNrIGlmIGl0J3MgdG9kYXlcbiAgICAgICAgY29uc3QgaXNUb2RheSA9IGRhdGUudG9EYXRlU3RyaW5nKCkgPT09IG5vdy50b0RhdGVTdHJpbmcoKTtcblxuICAgICAgICAvLyBDaGVjayBpZiBpdCdzIHllc3RlcmRheVxuICAgICAgICBjb25zdCB5ZXN0ZXJkYXkgPSBuZXcgRGF0ZShub3cpO1xuICAgICAgICB5ZXN0ZXJkYXkuc2V0RGF0ZSh5ZXN0ZXJkYXkuZ2V0RGF0ZSgpIC0gMSk7XG4gICAgICAgIGNvbnN0IGlzWWVzdGVyZGF5ID0gZGF0ZS50b0RhdGVTdHJpbmcoKSA9PT0geWVzdGVyZGF5LnRvRGF0ZVN0cmluZygpO1xuXG4gICAgICAgIGNvbnN0IGxvY2FsZSA9IFNlbWFudGljTG9jYWxpemF0aW9uLmdldFVzZXJMb2NhbGUoKTtcbiAgICAgICAgY29uc3QgdGltZVN0ciA9IGRhdGUudG9Mb2NhbGVUaW1lU3RyaW5nKGxvY2FsZSwge2hvdXI6ICcyLWRpZ2l0JywgbWludXRlOiAnMi1kaWdpdCcsIHNlY29uZDogJzItZGlnaXQnfSk7XG5cbiAgICAgICAgaWYgKGlzVG9kYXkpIHtcbiAgICAgICAgICAgIHJldHVybiB0aW1lU3RyO1xuICAgICAgICB9IGVsc2UgaWYgKGlzWWVzdGVyZGF5KSB7XG4gICAgICAgICAgICAvLyBVc2UgdHJhbnNsYXRpb24gZm9yIFwiWWVzdGVyZGF5XCIgaWYgYXZhaWxhYmxlXG4gICAgICAgICAgICBjb25zdCB5ZXN0ZXJkYXlUZXh0ID0gZ2xvYmFsVHJhbnNsYXRlLmV4X1llc3RlcmRheTtcbiAgICAgICAgICAgIHJldHVybiBgJHt5ZXN0ZXJkYXlUZXh0fSAke3RpbWVTdHJ9YDtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIC8vIEZvcm1hdCBkYXRlIGFjY29yZGluZyB0byBsb2NhbGVcbiAgICAgICAgICAgIGNvbnN0IGRhdGVTdHIgPSBkYXRlLnRvTG9jYWxlRGF0ZVN0cmluZyhsb2NhbGUsIHtkYXk6ICcyLWRpZ2l0JywgbW9udGg6ICcyLWRpZ2l0J30pO1xuICAgICAgICAgICAgcmV0dXJuIGAke2RhdGVTdHJ9ICR7dGltZVN0cn1gO1xuICAgICAgICB9XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENhbGN1bGF0ZSBkdXJhdGlvbiBmcm9tIHRpbWVzdGFtcCB0byBub3dcbiAgICAgKi9cbiAgICBjYWxjdWxhdGVEdXJhdGlvbkZyb21Ob3codGltZXN0YW1wKSB7XG4gICAgICAgIGNvbnN0IG5vdyA9IE1hdGguZmxvb3IoRGF0ZS5ub3coKSAvIDEwMDApO1xuICAgICAgICBjb25zdCBkaWZmID0gbm93IC0gdGltZXN0YW1wO1xuXG4gICAgICAgIGlmIChkaWZmIDwgMCkgcmV0dXJuICcwcyc7XG5cbiAgICAgICAgY29uc3QgbWludXRlcyA9IE1hdGguZmxvb3IoZGlmZiAvIDYwKTtcbiAgICAgICAgY29uc3QgaG91cnMgPSBNYXRoLmZsb29yKG1pbnV0ZXMgLyA2MCk7XG4gICAgICAgIGNvbnN0IGRheXMgPSBNYXRoLmZsb29yKGhvdXJzIC8gMjQpO1xuXG4gICAgICAgIGlmIChkYXlzID4gMCkge1xuICAgICAgICAgICAgcmV0dXJuIGAke2RheXN9ZCAke2hvdXJzICUgMjR9aGA7XG4gICAgICAgIH0gZWxzZSBpZiAoaG91cnMgPiAwKSB7XG4gICAgICAgICAgICByZXR1cm4gYCR7aG91cnN9aCAke21pbnV0ZXMgJSA2MH1tYDtcbiAgICAgICAgfSBlbHNlIGlmIChtaW51dGVzID4gMCkge1xuICAgICAgICAgICAgcmV0dXJuIGAke21pbnV0ZXN9bWA7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICByZXR1cm4gYCR7ZGlmZn1zYDtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTdGFydCB0aW1lciB0byB1cGRhdGUgb25saW5lIGR1cmF0aW9uc1xuICAgICAqL1xuICAgIHN0YXJ0RHVyYXRpb25VcGRhdGVUaW1lcigpIHtcbiAgICAgICAgLy8gQ2xlYXIgYW55IGV4aXN0aW5nIHRpbWVyXG4gICAgICAgIGlmICh0aGlzLnVwZGF0ZVRpbWVyKSB7XG4gICAgICAgICAgICBjbGVhckludGVydmFsKHRoaXMudXBkYXRlVGltZXIpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gVXBkYXRlIGV2ZXJ5IDEwIHNlY29uZHNcbiAgICAgICAgdGhpcy51cGRhdGVUaW1lciA9IHNldEludGVydmFsKCgpID0+IHtcbiAgICAgICAgICAgIHRoaXMudXBkYXRlT25saW5lRHVyYXRpb25zKCk7XG4gICAgICAgIH0sIDEwMDAwKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVXBkYXRlIGFsbCBvbmxpbmUgZHVyYXRpb24gZGlzcGxheXNcbiAgICAgKi9cbiAgICB1cGRhdGVPbmxpbmVEdXJhdGlvbnMoKSB7XG4gICAgICAgIGNvbnN0ICRkdXJhdGlvbnMgPSB0aGlzLiRkZXZpY2VIaXN0b3J5TGlzdD8uZmluZCgnLm9ubGluZS1kdXJhdGlvbltkYXRhLW9ubGluZS1zaW5jZV0nKTtcbiAgICAgICAgaWYgKCEkZHVyYXRpb25zIHx8ICRkdXJhdGlvbnMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAkZHVyYXRpb25zLmVhY2goKGluZGV4LCBlbGVtZW50KSA9PiB7XG4gICAgICAgICAgICBjb25zdCAkZWxlbWVudCA9ICQoZWxlbWVudCk7XG4gICAgICAgICAgICBjb25zdCBvbmxpbmVTaW5jZSA9IHBhcnNlSW50KCRlbGVtZW50LmRhdGEoJ29ubGluZS1zaW5jZScpLCAxMCk7XG4gICAgICAgICAgICBpZiAob25saW5lU2luY2UpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBkdXJhdGlvbiA9IHRoaXMuY2FsY3VsYXRlRHVyYXRpb25Gcm9tTm93KG9ubGluZVNpbmNlKTtcbiAgICAgICAgICAgICAgICAkZWxlbWVudC50ZXh0KGAke2dsb2JhbFRyYW5zbGF0ZS5leF9PbmxpbmV9ICR7ZHVyYXRpb259YCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDcmVhdGUgdGltZWxpbmUgdmlzdWFsaXphdGlvbiBmb3IgYSBkZXZpY2UncyBoaXN0b3J5XG4gICAgICogQHBhcmFtIHtBcnJheX0gc2Vzc2lvbnMgLSBBcnJheSBvZiBzZXNzaW9uIGV2ZW50cyBmb3IgdGhlIGRldmljZVxuICAgICAqIEBwYXJhbSB7U3RyaW5nfSBkZXZpY2VJZCAtIFVuaXF1ZSBpZGVudGlmaWVyIGZvciB0aGUgZGV2aWNlXG4gICAgICogQHJldHVybnMge1N0cmluZ30gSFRNTCBmb3IgdGhlIHRpbWVsaW5lXG4gICAgICovXG4gICAgY3JlYXRlRGV2aWNlVGltZWxpbmUoc2Vzc2lvbnMsIGRldmljZUlkKSB7XG4gICAgICAgIGlmICghc2Vzc2lvbnMgfHwgc2Vzc2lvbnMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICByZXR1cm4gJyc7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBHZXQgdGltZSByYW5nZSAobGFzdCAyNCBob3VycylcbiAgICAgICAgY29uc3Qgbm93ID0gTWF0aC5mbG9vcihEYXRlLm5vdygpIC8gMTAwMCk7XG4gICAgICAgIGNvbnN0IGRheUFnbyA9IG5vdyAtICgyNCAqIDYwICogNjApO1xuXG4gICAgICAgIC8vIEZpbHRlciBzZXNzaW9ucyB3aXRoaW4gbGFzdCAyNCBob3VycyAoc2Vzc2lvbnMgYXJlIHNvcnRlZCBuZXdlc3QgZmlyc3QpXG4gICAgICAgIGNvbnN0IHJlY2VudFNlc3Npb25zID0gc2Vzc2lvbnMuZmlsdGVyKHMgPT4gcy50aW1lc3RhbXAgPj0gZGF5QWdvKTtcbiAgICAgICAgaWYgKHJlY2VudFNlc3Npb25zLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgcmV0dXJuICcnOyAvLyBObyByZWNlbnQgYWN0aXZpdHlcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENyZWF0ZSB0aW1lbGluZSBzZWdtZW50cyAoOTYgc2VnbWVudHMgZm9yIDI0IGhvdXJzLCAxNSBtaW51dGVzIGVhY2gpXG4gICAgICAgIGNvbnN0IHNlZ21lbnREdXJhdGlvbiA9IDE1ICogNjA7IC8vIDE1IG1pbnV0ZXMgaW4gc2Vjb25kc1xuICAgICAgICBjb25zdCBzZWdtZW50cyA9IDk2O1xuICAgICAgICBjb25zdCBzZWdtZW50RGF0YSA9IG5ldyBBcnJheShzZWdtZW50cykuZmlsbCgnZ3JleScpO1xuXG4gICAgICAgIC8vIFJldmVyc2Ugc2Vzc2lvbnMgdG8gcHJvY2VzcyBmcm9tIG9sZGVzdCB0byBuZXdlc3RcbiAgICAgICAgY29uc3QgY2hyb25vbG9naWNhbFNlc3Npb25zID0gWy4uLnJlY2VudFNlc3Npb25zXS5yZXZlcnNlKCk7XG5cbiAgICAgICAgLy8gUHJvY2VzcyBzZXNzaW9ucyB0byBmaWxsIHNlZ21lbnRzXG4gICAgICAgIGNocm9ub2xvZ2ljYWxTZXNzaW9ucy5mb3JFYWNoKChzZXNzaW9uLCBpbmRleCkgPT4ge1xuICAgICAgICAgICAgY29uc3QgbmV4dFNlc3Npb24gPSBjaHJvbm9sb2dpY2FsU2Vzc2lvbnNbaW5kZXggKyAxXTsgLy8gTmV4dCBldmVudCBpbiB0aW1lXG4gICAgICAgICAgICBjb25zdCBzdGFydFRpbWUgPSBzZXNzaW9uLnRpbWVzdGFtcDtcbiAgICAgICAgICAgIGNvbnN0IGVuZFRpbWUgPSBuZXh0U2Vzc2lvbiA/IG5leHRTZXNzaW9uLnRpbWVzdGFtcCA6IG5vdztcblxuICAgICAgICAgICAgLy8gRGV0ZXJtaW5lIHN0YXR1cyBjb2xvciBiYXNlZCBvbiBldmVudCB0eXBlIGFuZCBzdGF0dXNcbiAgICAgICAgICAgIGxldCBjb2xvciA9ICdncmV5JztcblxuICAgICAgICAgICAgLy8gQ2hlY2sgZXZlbnQgdHlwZSBmaXJzdFxuICAgICAgICAgICAgaWYgKHNlc3Npb24uZXZlbnRfdHlwZSA9PT0gJ2RldmljZV9hZGRlZCcgfHwgc2Vzc2lvbi5ldmVudF90eXBlID09PSAnc3RhdHVzX2NoYW5nZScpIHtcbiAgICAgICAgICAgICAgICAvLyBEZXZpY2UgY2FtZSBvbmxpbmVcbiAgICAgICAgICAgICAgICBpZiAoc2Vzc2lvbi5zdGF0dXMgPT09ICdBdmFpbGFibGUnKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbG9yID0gJ2dyZWVuJztcbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICBjb2xvciA9ICdncmV5JztcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9IGVsc2UgaWYgKHNlc3Npb24uZXZlbnRfdHlwZSA9PT0gJ2RldmljZV9yZW1vdmVkJykge1xuICAgICAgICAgICAgICAgIC8vIERldmljZSB3ZW50IG9mZmxpbmUgLSBzZWdtZW50cyBBRlRFUiB0aGlzIGV2ZW50IHNob3VsZCBiZSBncmV5XG4gICAgICAgICAgICAgICAgY29sb3IgPSAnZ3JleSc7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKHNlc3Npb24uc3RhdHVzID09PSAnQXZhaWxhYmxlJykge1xuICAgICAgICAgICAgICAgIC8vIERlZmF1bHQgdG8gYXZhaWxhYmxlIHN0YXR1c1xuICAgICAgICAgICAgICAgIGNvbG9yID0gJ2dyZWVuJztcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gRmlsbCBzZWdtZW50cyBmb3IgdGhpcyBzZXNzaW9uIHBlcmlvZFxuICAgICAgICAgICAgZm9yIChsZXQgdGltZSA9IHN0YXJ0VGltZTsgdGltZSA8IGVuZFRpbWUgJiYgdGltZSA8PSBub3c7IHRpbWUgKz0gc2VnbWVudER1cmF0aW9uKSB7XG4gICAgICAgICAgICAgICAgY29uc3Qgc2VnbWVudEluZGV4ID0gTWF0aC5mbG9vcigodGltZSAtIGRheUFnbykgLyBzZWdtZW50RHVyYXRpb24pO1xuICAgICAgICAgICAgICAgIGlmIChzZWdtZW50SW5kZXggPj0gMCAmJiBzZWdtZW50SW5kZXggPCBzZWdtZW50cykge1xuICAgICAgICAgICAgICAgICAgICBzZWdtZW50RGF0YVtzZWdtZW50SW5kZXhdID0gY29sb3I7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBCdWlsZCB0aW1lbGluZSBIVE1MXG4gICAgICAgIGxldCB0aW1lbGluZUh0bWwgPSBgXG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZGV2aWNlLXRpbWVsaW5lXCIgc3R5bGU9XCJtYXJnaW46IDEwcHggMDtcIj5cbiAgICAgICAgICAgICAgICA8ZGl2IHN0eWxlPVwiZGlzcGxheTogZmxleDsgd2lkdGg6IDEwMCU7IGhlaWdodDogMTJweDsgYmFja2dyb3VuZDogI2YzZjRmNTsgYm9yZGVyLXJhZGl1czogM3B4OyBvdmVyZmxvdzogaGlkZGVuO1wiPlxuICAgICAgICBgO1xuXG4gICAgICAgIHNlZ21lbnREYXRhLmZvckVhY2goKGNvbG9yLCBpbmRleCkgPT4ge1xuICAgICAgICAgICAgY29uc3Qgc2VnbWVudFdpZHRoID0gMTAwIC8gc2VnbWVudHM7XG4gICAgICAgICAgICBjb25zdCBiZ0NvbG9yID0gY29sb3IgPT09ICdncmVlbicgPyAnIzIxYmE0NScgOiAnI2U4ZThlOCc7XG4gICAgICAgICAgICBjb25zdCBib3JkZXJMZWZ0ID0gaW5kZXggPiAwID8gJzFweCBzb2xpZCByZ2JhKDI1NSwyNTUsMjU1LDAuMiknIDogJ25vbmUnO1xuXG4gICAgICAgICAgICAvLyBDYWxjdWxhdGUgdGltZSBmb3IgdGhpcyBzZWdtZW50XG4gICAgICAgICAgICBjb25zdCBzZWdtZW50VGltZSA9IGRheUFnbyArIChpbmRleCAqIHNlZ21lbnREdXJhdGlvbik7XG4gICAgICAgICAgICBjb25zdCBzZWdtZW50RGF0ZSA9IG5ldyBEYXRlKHNlZ21lbnRUaW1lICogMTAwMCk7XG5cbiAgICAgICAgICAgIC8vIEdldCB1c2VyJ3MgbG9jYWxlXG4gICAgICAgICAgICBjb25zdCBsb2NhbGUgPSBTZW1hbnRpY0xvY2FsaXphdGlvbi5nZXRVc2VyTG9jYWxlKCk7XG4gICAgICAgICAgICBjb25zdCB0aW1lU3RyID0gc2VnbWVudERhdGUudG9Mb2NhbGVUaW1lU3RyaW5nKGxvY2FsZSwge2hvdXI6ICcyLWRpZ2l0JywgbWludXRlOiAnMi1kaWdpdCd9KTtcblxuICAgICAgICAgICAgdGltZWxpbmVIdG1sICs9IGBcbiAgICAgICAgICAgICAgICA8ZGl2IHN0eWxlPVwid2lkdGg6ICR7c2VnbWVudFdpZHRofSU7IGhlaWdodDogMTAwJTsgYmFja2dyb3VuZC1jb2xvcjogJHtiZ0NvbG9yfTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgIGJveC1zaXppbmc6IGJvcmRlci1ib3g7IGJvcmRlci1sZWZ0OiAke2JvcmRlckxlZnR9O1wiXG4gICAgICAgICAgICAgICAgICAgICB0aXRsZT1cIiR7dGltZVN0cn0gLSAke2NvbG9yID09PSAnZ3JlZW4nID8gJ09ubGluZScgOiAnT2ZmbGluZSd9XCI+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICBgO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBUaW1lIGxhYmVscyB3aXRoIGxvY2FsaXphdGlvblxuICAgICAgICBjb25zdCBob3Vyc0xhYmVsID0gZ2xvYmFsVHJhbnNsYXRlLmV4X0hvdXJzX1Nob3J0O1xuXG4gICAgICAgIHRpbWVsaW5lSHRtbCArPSBgXG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPGRpdiBzdHlsZT1cImRpc3BsYXk6IGZsZXg7IGp1c3RpZnktY29udGVudDogc3BhY2UtYmV0d2VlbjsgbWFyZ2luLXRvcDogMnB4OyBmb250LXNpemU6IDEwcHg7IGNvbG9yOiAjOTk5O1wiPlxuICAgICAgICAgICAgICAgICAgICA8c3Bhbj4yNCR7aG91cnNMYWJlbH08L3NwYW4+XG4gICAgICAgICAgICAgICAgICAgIDxzcGFuPjE4JHtob3Vyc0xhYmVsfTwvc3Bhbj5cbiAgICAgICAgICAgICAgICAgICAgPHNwYW4+MTIke2hvdXJzTGFiZWx9PC9zcGFuPlxuICAgICAgICAgICAgICAgICAgICA8c3Bhbj42JHtob3Vyc0xhYmVsfTwvc3Bhbj5cbiAgICAgICAgICAgICAgICAgICAgPHNwYW4+JHtnbG9iYWxUcmFuc2xhdGUuZXhfTm93fTwvc3Bhbj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICBgO1xuXG4gICAgICAgIHJldHVybiB0aW1lbGluZUh0bWw7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgdGltZWxpbmUgdG9vbHRpcHMgYWZ0ZXIgcmVuZGVyaW5nXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVRpbWVsaW5lVG9vbHRpcHMoKSB7XG4gICAgICAgIC8vIEluaXRpYWxpemUgRm9tYW50aWMgVUkgdG9vbHRpcHMgZm9yIHRpbWVsaW5lIHNlZ21lbnRzXG4gICAgICAgIHRoaXMuJGRldmljZUhpc3RvcnlMaXN0Py5maW5kKCcuZGV2aWNlLXRpbWVsaW5lIFt0aXRsZV0nKS5wb3B1cCh7XG4gICAgICAgICAgICB2YXJpYXRpb246ICdtaW5pJyxcbiAgICAgICAgICAgIHBvc2l0aW9uOiAndG9wIGNlbnRlcicsXG4gICAgICAgICAgICBkZWxheToge1xuICAgICAgICAgICAgICAgIHNob3c6IDMwMCxcbiAgICAgICAgICAgICAgICBoaWRlOiAxMDBcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBwb3B1cHMgZm9yIGNvdW50cnkgZmxhZ3MgaW4gaGlzdG9yeVxuICAgICAgICB0aGlzLiRkZXZpY2VIaXN0b3J5TGlzdD8uZmluZCgnLmNvdW50cnktZmxhZycpLnBvcHVwKHtcbiAgICAgICAgICAgIGhvdmVyYWJsZTogdHJ1ZSxcbiAgICAgICAgICAgIHBvc2l0aW9uOiAndG9wIGNlbnRlcicsXG4gICAgICAgICAgICBkZWxheToge1xuICAgICAgICAgICAgICAgIHNob3c6IDMwMCxcbiAgICAgICAgICAgICAgICBoaWRlOiAxMDBcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIExvYWQgYXV0aGVudGljYXRpb24gZmFpbHVyZSBzdGF0aXN0aWNzIGFuZCBiYW5uZWQgSVBzXG4gICAgICovXG4gICAgbG9hZFNlY3VyaXR5RGF0YSgpIHtcbiAgICAgICAgY29uc3QgZXh0ZW5zaW9uID0gdGhpcy5jdXJyZW50RXh0ZW5zaW9uSWQ7XG5cbiAgICAgICAgaWYgKCFleHRlbnNpb24pIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEZldGNoIGF1dGggZmFpbHVyZXMgdmlhIFNpcEFQSVxuICAgICAgICBTaXBBUEkuZ2V0QXV0aEZhaWx1cmVTdGF0cyhleHRlbnNpb24sIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLnJlc3VsdCkge1xuICAgICAgICAgICAgICAgIHRoaXMuc2VjdXJpdHlEYXRhID0gcmVzcG9uc2UuZGF0YSB8fCB7fTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgdGhpcy5zZWN1cml0eURhdGEgPSB7fTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gRmV0Y2ggYmFubmVkIElQcyB2aWEgRmlyZXdhbGxBUElcbiAgICAgICAgICAgIEZpcmV3YWxsQVBJLmdldEJhbm5lZElwcygoYmFubmVkUmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgICAgICBpZiAoYmFubmVkUmVzcG9uc2UgJiYgYmFubmVkUmVzcG9uc2UucmVzdWx0KSB7XG4gICAgICAgICAgICAgICAgICAgIHRoaXMuYmFubmVkSXBzID0gYmFubmVkUmVzcG9uc2UuZGF0YSB8fCB7fTtcbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICB0aGlzLmJhbm5lZElwcyA9IHt9O1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIC8vIFJlbmRlciB0aGUgY29tYmluZWQgZGF0YVxuICAgICAgICAgICAgICAgIHRoaXMucmVuZGVyU2VjdXJpdHlUYWJsZSgpO1xuICAgICAgICAgICAgfSk7XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBSZW5kZXIgc2VjdXJpdHkgdGFibGUgd2l0aCBjb2xvci1jb2RlZCByb3dzXG4gICAgICogUmVkIHJvdyA9IGJhbm5lZCBJUCwgR3JlZW4gcm93ID0gbm90IGJhbm5lZFxuICAgICAqL1xuICAgIHJlbmRlclNlY3VyaXR5VGFibGUoKSB7XG4gICAgICAgIGNvbnN0IHRib2R5ID0gdGhpcy4kc2VjdXJpdHlUYWJsZS5maW5kKCd0Ym9keScpO1xuICAgICAgICB0Ym9keS5lbXB0eSgpO1xuXG4gICAgICAgIGNvbnN0IGZhaWx1cmVzID0gdGhpcy5zZWN1cml0eURhdGE7XG5cbiAgICAgICAgaWYgKCFmYWlsdXJlcyB8fCBPYmplY3Qua2V5cyhmYWlsdXJlcykubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICB0aGlzLiRzZWN1cml0eVRhYmxlLmhpZGUoKTtcbiAgICAgICAgICAgIHRoaXMuJG5vU2VjdXJpdHlEYXRhLnNob3coKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIHRoaXMuJHNlY3VyaXR5VGFibGUuc2hvdygpO1xuICAgICAgICB0aGlzLiRub1NlY3VyaXR5RGF0YS5oaWRlKCk7XG5cbiAgICAgICAgLy8gSXRlcmF0ZSB0aHJvdWdoIGZhaWxlZCBhdXRoIElQc1xuICAgICAgICBPYmplY3QuZW50cmllcyhmYWlsdXJlcykuZm9yRWFjaCgoW2lwLCBzdGF0c10pID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGlzQmFubmVkID0gdGhpcy5iYW5uZWRJcHMuaGFzT3duUHJvcGVydHkoaXApO1xuXG4gICAgICAgICAgICAvLyBHZXQgY291bnRyeSBpbmZvcm1hdGlvbiBpZiBJUCBpcyBiYW5uZWRcbiAgICAgICAgICAgIGxldCBpcERpc3BsYXkgPSBpcDtcbiAgICAgICAgICAgIGlmIChpc0Jhbm5lZCAmJiB0aGlzLmJhbm5lZElwc1tpcF0pIHtcbiAgICAgICAgICAgICAgICBjb25zdCBpcERhdGEgPSB0aGlzLmJhbm5lZElwc1tpcF07XG4gICAgICAgICAgICAgICAgY29uc3QgY291bnRyeSA9IGlwRGF0YS5jb3VudHJ5IHx8ICcnO1xuICAgICAgICAgICAgICAgIGNvbnN0IGNvdW50cnlOYW1lID0gaXBEYXRhLmNvdW50cnlOYW1lIHx8ICcnO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIGlmIChjb3VudHJ5KSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIEFkZCBjb3VudHJ5IGZsYWcgd2l0aCBwb3B1cCB0b29sdGlwXG4gICAgICAgICAgICAgICAgICAgIGlwRGlzcGxheSA9IGA8c3BhbiBjbGFzcz1cImNvdW50cnktZmxhZ1wiIGRhdGEtY29udGVudD1cIiR7Y291bnRyeU5hbWV9XCIgZGF0YS1wb3NpdGlvbj1cInRvcCBjZW50ZXJcIj48aSBjbGFzcz1cImZsYWcgJHtjb3VudHJ5LnRvTG93ZXJDYXNlKCl9XCI+PC9pPjwvc3Bhbj4ke2lwfWA7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBVc2UgRm9tYW50aWMgVUkgdGFibGUgcm93IHN0YXRlc1xuICAgICAgICAgICAgLy8gJ25lZ2F0aXZlJyA9IHJlZCByb3cgKGJhbm5lZClcbiAgICAgICAgICAgIGNvbnN0IHJvd0NsYXNzID0gaXNCYW5uZWQgPyAnbmVnYXRpdmUnIDogJyc7XG5cbiAgICAgICAgICAgIGNvbnN0IGxhc3RBdHRlbXB0ID0gbmV3IERhdGUoc3RhdHMubGFzdF9hdHRlbXB0ICogMTAwMCkudG9Mb2NhbGVTdHJpbmcoKTtcblxuICAgICAgICAgICAgLy8gU2hvdyB1bmJhbiBidXR0b24gb25seSBmb3IgYmFubmVkIElQc1xuICAgICAgICAgICAgY29uc3QgYWN0aW9uQnV0dG9uID0gaXNCYW5uZWRcbiAgICAgICAgICAgICAgICA/IGA8YnV0dG9uIGNsYXNzPVwidWkgbWluaSByZWQgaWNvbiBidXR0b24gdW5iYW4taXBcIlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgZGF0YS1pcD1cIiR7aXB9XCJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtdG9vbHRpcD1cIiR7Z2xvYmFsVHJhbnNsYXRlLmV4X1NlY3VyaXR5VW5iYW59XCJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtcG9zaXRpb249XCJsZWZ0IGNlbnRlclwiPlxuICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cInVubG9jayBpY29uXCI+PC9pPlxuICAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPmBcbiAgICAgICAgICAgICAgICA6ICcnO1xuXG4gICAgICAgICAgICBjb25zdCByb3cgPSBgXG4gICAgICAgICAgICAgICAgPHRyIGNsYXNzPVwiJHtyb3dDbGFzc31cIj5cbiAgICAgICAgICAgICAgICAgICAgPHRkPjxzdHJvbmc+JHtpcERpc3BsYXl9PC9zdHJvbmc+PC90ZD5cbiAgICAgICAgICAgICAgICAgICAgPHRkPiR7c3RhdHMuY291bnR9PC90ZD5cbiAgICAgICAgICAgICAgICAgICAgPHRkPiR7bGFzdEF0dGVtcHR9PC90ZD5cbiAgICAgICAgICAgICAgICAgICAgPHRkIGNsYXNzPVwiY2VudGVyIGFsaWduZWRcIj4ke2FjdGlvbkJ1dHRvbn08L3RkPlxuICAgICAgICAgICAgICAgIDwvdHI+XG4gICAgICAgICAgICBgO1xuXG4gICAgICAgICAgICB0Ym9keS5hcHBlbmQocm93KTtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSB0b29sdGlwcyBmb3IgdW5iYW4gYnV0dG9uc1xuICAgICAgICB0aGlzLiRzZWN1cml0eVRhYmxlLmZpbmQoJ1tkYXRhLXRvb2x0aXBdJykucG9wdXAoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgcG9wdXBzIGZvciBjb3VudHJ5IGZsYWdzXG4gICAgICAgIHRoaXMuJHNlY3VyaXR5VGFibGUuZmluZCgnLmNvdW50cnktZmxhZycpLnBvcHVwKHtcbiAgICAgICAgICAgIGhvdmVyYWJsZTogdHJ1ZSxcbiAgICAgICAgICAgIHBvc2l0aW9uOiAndG9wIGNlbnRlcicsXG4gICAgICAgICAgICBkZWxheToge1xuICAgICAgICAgICAgICAgIHNob3c6IDMwMCxcbiAgICAgICAgICAgICAgICBoaWRlOiAxMDBcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gQmluZCB1bmJhbiBidXR0b24gaGFuZGxlcnNcbiAgICAgICAgdGhpcy4kc2VjdXJpdHlUYWJsZS5maW5kKCcudW5iYW4taXAnKS5vbignY2xpY2snLCAoZSkgPT4ge1xuICAgICAgICAgICAgdGhpcy5oYW5kbGVVbmJhbkNsaWNrKGUpO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSGFuZGxlIHVuYmFuIGJ1dHRvbiBjbGlja1xuICAgICAqIEBwYXJhbSB7RXZlbnR9IGUgLSBDbGljayBldmVudFxuICAgICAqL1xuICAgIGhhbmRsZVVuYmFuQ2xpY2soZSkge1xuICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgIGNvbnN0ICRidXR0b24gPSAkKGUuY3VycmVudFRhcmdldCk7XG4gICAgICAgIGNvbnN0IGlwID0gJGJ1dHRvbi5kYXRhKCdpcCcpO1xuXG4gICAgICAgIGlmICghaXApIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgICRidXR0b24uYWRkQ2xhc3MoJ2xvYWRpbmcgZGlzYWJsZWQnKTtcblxuICAgICAgICAvLyBDYWxsIEZpcmV3YWxsQVBJIHRvIHVuYmFuIElQXG4gICAgICAgIEZpcmV3YWxsQVBJLnVuYmFuSXAoaXAsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLnJlc3VsdCkge1xuICAgICAgICAgICAgICAgIC8vIEp1c3QgcmVsb2FkIHNlY3VyaXR5IGRhdGEgLSB0YWJsZSB3aWxsIHVwZGF0ZSB2aXN1YWxseVxuICAgICAgICAgICAgICAgIC8vIFJlZCByb3cgd2lsbCBiZWNvbWUgZ3JlZW4gcm93XG4gICAgICAgICAgICAgICAgRXh0ZW5zaW9uTW9kaWZ5U3RhdHVzTW9uaXRvci5sb2FkU2VjdXJpdHlEYXRhKCk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIC8vIE9ubHkgc2hvdyBlcnJvciBtZXNzYWdlXG4gICAgICAgICAgICAgICAgY29uc3QgZXJyb3JNc2cgPSByZXNwb25zZSAmJiByZXNwb25zZS5tZXNzYWdlc1xuICAgICAgICAgICAgICAgICAgICA/IHJlc3BvbnNlLm1lc3NhZ2VzXG4gICAgICAgICAgICAgICAgICAgIDoge2Vycm9yOiBbJ0ZhaWxlZCB0byB1bmJhbiBJUCddfTtcbiAgICAgICAgICAgICAgICBVc2VyTWVzc2FnZS5zaG93TXVsdGlTdHJpbmcoZXJyb3JNc2cpO1xuICAgICAgICAgICAgICAgICRidXR0b24ucmVtb3ZlQ2xhc3MoJ2xvYWRpbmcgZGlzYWJsZWQnKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENsZWFudXAgb24gcGFnZSB1bmxvYWRcbiAgICAgKi9cbiAgICBkZXN0cm95KCkge1xuICAgICAgICAvLyBDbGVhciB1cGRhdGUgdGltZXJcbiAgICAgICAgaWYgKHRoaXMudXBkYXRlVGltZXIpIHtcbiAgICAgICAgICAgIGNsZWFySW50ZXJ2YWwodGhpcy51cGRhdGVUaW1lcik7XG4gICAgICAgICAgICB0aGlzLnVwZGF0ZVRpbWVyID0gbnVsbDtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmICh0eXBlb2YgRXZlbnRCdXMgIT09ICd1bmRlZmluZWQnKSB7XG4gICAgICAgICAgICBFdmVudEJ1cy51bnN1YnNjcmliZSgnZXh0ZW5zaW9uLXN0YXR1cycpO1xuICAgICAgICB9XG4gICAgICAgIHRoaXMuaXNJbml0aWFsaXplZCA9IGZhbHNlO1xuICAgICAgICB0aGlzLmN1cnJlbnRFeHRlbnNpb25JZCA9IG51bGw7XG4gICAgfVxufTtcblxuLy8gRXhwb3J0IGZvciB1c2UgaW4gZXh0ZW5zaW9uLW1vZGlmeS5qc1xuaWYgKHR5cGVvZiBtb2R1bGUgIT09ICd1bmRlZmluZWQnICYmIG1vZHVsZS5leHBvcnRzKSB7XG4gICAgbW9kdWxlLmV4cG9ydHMgPSBFeHRlbnNpb25Nb2RpZnlTdGF0dXNNb25pdG9yO1xufSJdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTs7QUFFQTs7QUFFQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBTUEsNEJBQTRCLEdBQUc7RUFDakNDLFNBQVMsRUFBRSxrQkFEc0I7RUFFakNDLGFBQWEsRUFBRSxLQUZrQjtFQUdqQ0Msa0JBQWtCLEVBQUUsSUFIYTs7RUFLakM7QUFDSjtBQUNBO0VBQ0lDLFlBQVksRUFBRSxJQVJtQjtFQVNqQ0Msa0JBQWtCLEVBQUUsSUFUYTtFQVVqQ0Msa0JBQWtCLEVBQUUsSUFWYTtFQVdqQ0MsY0FBYyxFQUFFLElBWGlCO0VBWWpDQyxlQUFlLEVBQUUsSUFaZ0I7O0VBY2pDO0FBQ0o7QUFDQTtFQUNJQyxZQUFZLEVBQUUsRUFqQm1CO0VBa0JqQ0MsU0FBUyxFQUFFLEVBbEJzQjs7RUFvQmpDO0FBQ0o7QUFDQTtFQUNJQyxXQUFXLEVBQUUsSUF2Qm9COztFQXlCakM7QUFDSjtBQUNBO0VBQ0lDLFVBNUJpQyxXQTRCakNBLFVBNUJpQyxHQTRCcEI7SUFDVCxJQUFJLEtBQUtWLGFBQVQsRUFBd0I7TUFDcEI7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