"use strict";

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

/* global $ globalRootUrl Extensions moment Form globalTranslate
   SemanticLocalization SoundFileSelector UserMessage SecurityUtils
   IncomingRoutesAPI OffWorkTimesAPI DynamicDropdownBuilder ExtensionSelector OffWorkTimesTooltipManager */

/**
 * Module for managing out-of-work time settings
 * 
 * This module handles the form for creating and editing out-of-work time conditions.
 * It uses a unified REST API approach matching the incoming routes pattern.
 * 
 * @module outOfWorkTimeRecord
 */
var outOfWorkTimeRecord = {
  /**
   * jQuery object for the form.
   * Resolved in initialize() — must not call $() at module-load time.
   * @type {jQuery}
   */
  $formObj: null,

  /**
   * Record ID from URL
   * @type {string}
   */
  recordId: null,
  // Will be set in initialize()

  /**
   * Store loaded record data
   * @type {object|null}
   */
  recordData: null,
  // Form field jQuery objects
  $time_from: null,
  $time_to: null,
  $rulesTable: null,
  // Hidden input fields
  $idField: null,
  $weekdayFromField: null,
  $weekdayToField: null,
  $actionField: null,
  $calTypeField: null,
  $extensionField: null,
  $allowRestrictionField: null,
  $descriptionField: null,
  // Dropdown elements
  $actionDropdown: null,
  $calTypeDropdown: null,
  $weekdayFromDropdown: null,
  $weekdayToDropdown: null,
  // Tab elements
  $tabMenu: null,
  $rulesTab: null,
  // Will be initialized later
  $generalTab: null,
  // Will be initialized later
  $rulesTabSegment: null,
  // Will be initialized later
  $generalTabSegment: null,
  // Will be initialized later
  // Row elements
  $extensionRow: null,
  $audioMessageRow: null,
  // Calendar tab elements
  $calendarTab: null,
  $mainTab: null,
  // Date/time calendar elements
  $rangeDaysStart: null,
  $rangeDaysEnd: null,
  $rangeTimeStart: null,
  $rangeTimeEnd: null,
  // Erase buttons
  $eraseDatesBtn: null,
  $eraseWeekdaysBtn: null,
  $eraseTimeperiodBtn: null,
  // Error message element
  $errorMessage: null,
  // Audio message ID for sound file selector
  audioMessageId: 'audio_message_id',

  /**
   * Additional time interval validation rules
   * @type {array}
   */
  additionalTimeIntervalRules: [{
    type: 'regExp',
    value: /^([01]?[0-9]|2[0-3]):([0-5]?[0-9])$/,
    prompt: globalTranslate.tf_ValidateCheckTimeInterval
  }],

  /**
   * Validation rules for the form
   * @type {object}
   */
  validateRules: {
    extension: {
      identifier: 'extension',
      rules: [{
        type: 'customNotEmptyIfActionRule[extension]',
        prompt: globalTranslate.tf_ValidateExtensionEmpty
      }]
    },
    audio_message_id: {
      identifier: 'audio_message_id',
      rules: [{
        type: 'customNotEmptyIfActionRule[playmessage]',
        prompt: globalTranslate.tf_ValidateAudioMessageEmpty
      }]
    },
    calUrl: {
      identifier: 'calUrl',
      rules: [{
        type: 'customNotEmptyIfCalType',
        prompt: globalTranslate.tf_ValidateCalUri
      }]
    },
    timefrom: {
      optional: true,
      identifier: 'time_from',
      rules: [{
        type: 'regExp',
        value: /^([01]?[0-9]|2[0-3]):([0-5]?[0-9])$/,
        prompt: globalTranslate.tf_ValidateCheckTimeInterval
      }]
    },
    timeto: {
      identifier: 'time_to',
      optional: true,
      rules: [{
        type: 'regExp',
        value: /^([01]?[0-9]|2[0-3]):([0-5]?[0-9])$/,
        prompt: globalTranslate.tf_ValidateCheckTimeInterval
      }]
    }
  },

  /**
   * Initialize the module
   */
  initialize: function initialize() {
    // Resolve jQuery wrappers here — at module-load time jQuery may
    // not yet be defined (Sentry MIKOPBX-MG9 pattern).
    outOfWorkTimeRecord.$formObj = $('#save-outoffwork-form');
    outOfWorkTimeRecord.$time_from = $('#time_from');
    outOfWorkTimeRecord.$time_to = $('#time_to');
    outOfWorkTimeRecord.$rulesTable = $('#routing-table');
    outOfWorkTimeRecord.$idField = $('#id');
    outOfWorkTimeRecord.$weekdayFromField = $('#weekday_from');
    outOfWorkTimeRecord.$weekdayToField = $('#weekday_to');
    outOfWorkTimeRecord.$actionField = $('#action');
    outOfWorkTimeRecord.$calTypeField = $('#calType');
    outOfWorkTimeRecord.$extensionField = $('#extension');
    outOfWorkTimeRecord.$allowRestrictionField = $('#allowRestriction');
    outOfWorkTimeRecord.$descriptionField = $('#description');
    outOfWorkTimeRecord.$actionDropdown = $('#action-dropdown');
    outOfWorkTimeRecord.$calTypeDropdown = $('.calType-select');
    outOfWorkTimeRecord.$weekdayFromDropdown = $('.weekday-from-select');
    outOfWorkTimeRecord.$weekdayToDropdown = $('.weekday-to-select');
    outOfWorkTimeRecord.$tabMenu = $('#out-time-modify-menu .item');
    outOfWorkTimeRecord.$extensionRow = $('#extension-row');
    outOfWorkTimeRecord.$audioMessageRow = $('#audio-message-row');
    outOfWorkTimeRecord.$calendarTab = $('#call-type-calendar-tab');
    outOfWorkTimeRecord.$mainTab = $('#call-type-main-tab');
    outOfWorkTimeRecord.$rangeDaysStart = $('#range-days-start');
    outOfWorkTimeRecord.$rangeDaysEnd = $('#range-days-end');
    outOfWorkTimeRecord.$rangeTimeStart = $('#range-time-start');
    outOfWorkTimeRecord.$rangeTimeEnd = $('#range-time-end');
    outOfWorkTimeRecord.$eraseDatesBtn = $('#erase-dates');
    outOfWorkTimeRecord.$eraseWeekdaysBtn = $('#erase-weekdays');
    outOfWorkTimeRecord.$eraseTimeperiodBtn = $('#erase-timeperiod');
    outOfWorkTimeRecord.$errorMessage = $('.form .error.message'); // Set record ID from DOM

    outOfWorkTimeRecord.recordId = outOfWorkTimeRecord.$idField.val(); // Initialize tab references that depend on DOM

    outOfWorkTimeRecord.$rulesTab = $('#out-time-modify-menu .item[data-tab="rules"]');
    outOfWorkTimeRecord.$generalTab = $('#out-time-modify-menu .item[data-tab="general"]');
    outOfWorkTimeRecord.$rulesTabSegment = $('.ui.tab.segment[data-tab="rules"]');
    outOfWorkTimeRecord.$generalTabSegment = $('.ui.tab.segment[data-tab="general"]'); // Initialize tabs

    outOfWorkTimeRecord.$tabMenu.tab(); // Initialize form submission handling

    outOfWorkTimeRecord.initializeForm(); // Initialize components that don't depend on data

    outOfWorkTimeRecord.initializeCalendars();
    outOfWorkTimeRecord.initializeRoutingTable();
    outOfWorkTimeRecord.initializeErasers();
    outOfWorkTimeRecord.initializeDescriptionField();
    outOfWorkTimeRecord.initializeTooltips(); // Load data and initialize dropdowns
    // This unified approach loads defaults for new records or existing data

    outOfWorkTimeRecord.loadFormData();
  },

  /**
   * Load form data via REST API
   * Unified approach for both new and existing records
   */
  loadFormData: function loadFormData() {
    // Show loading state
    outOfWorkTimeRecord.$formObj.addClass('loading'); // Check if this is a copy operation

    var urlParams = new URLSearchParams(window.location.search);
    var copyId = urlParams.get('copy');

    if (copyId) {
      // Copy operation - use the new RESTful copy endpoint
      OffWorkTimesAPI.callCustomMethod('copy', {
        id: copyId
      }, function (response) {
        // Remove loading state
        outOfWorkTimeRecord.$formObj.removeClass('loading');

        if (response.result && response.data) {
          // Success: populate form with copied data
          outOfWorkTimeRecord.recordData = response.data;
          outOfWorkTimeRecord.populateForm(response.data); // Load routing rules

          outOfWorkTimeRecord.loadRoutingTable(); // Mark as modified to enable save button

          setTimeout(function () {
            Form.dataChanged();
          }, 250);
        } else {
          // API error - show error message
          if (response.messages && response.messages.error) {
            var errorMessage = response.messages.error.join(', ');
            UserMessage.showError(SecurityUtils.escapeHtml(errorMessage));
          }
        }
      });
    } else {
      // Normal load - either existing record or new
      var recordIdToLoad = outOfWorkTimeRecord.recordId || ''; // Load record data via REST API - always returns data (with defaults for new records)

      OffWorkTimesAPI.getRecord(recordIdToLoad, function (response) {
        // Remove loading state
        outOfWorkTimeRecord.$formObj.removeClass('loading');

        if (response.result && response.data) {
          // Success: populate form with data (defaults for new, real data for existing)
          outOfWorkTimeRecord.recordData = response.data;
          outOfWorkTimeRecord.populateForm(response.data); // Load routing rules

          outOfWorkTimeRecord.loadRoutingTable(); // Save initial values to prevent save button activation

          setTimeout(function () {
            Form.saveInitialValues();
            Form.checkValues();
          }, 250);
        } else {
          // API error - show error message
          if (response.messages && response.messages.error) {
            var errorMessage = response.messages.error.join(', ');
            UserMessage.showError(SecurityUtils.escapeHtml(errorMessage));
          }
        }
      });
    }
  },

  /**
   * Initialize all dropdowns for the form
   */
  initializeDropdowns: function initializeDropdowns() {
    // Initialize weekday dropdowns with values matching original implementation
    var weekDays = [{
      value: '-1',
      text: '-'
    } // Default empty option
    ]; // Add days 1-7 using the same logic as original controller

    for (var i = 1; i <= 7; i++) {
      // Create date for "Sunday +i days" to match original logic
      var date = new Date(2020, 0, 5 + i); // Jan 5, 2020 was Sunday

      var dayName = date.toLocaleDateString('en', {
        weekday: 'short'
      }); // Try to get translation for the day abbreviation

      var translatedDay = globalTranslate[dayName] || dayName;
      weekDays.push({
        name: translatedDay,
        value: i.toString(),
        text: translatedDay
      });
    }

    outOfWorkTimeRecord.$weekdayFromDropdown.dropdown({
      values: weekDays,
      onChange: function onChange(value) {
        outOfWorkTimeRecord.$weekdayFromField.val(value);
        Form.dataChanged();
      }
    });
    outOfWorkTimeRecord.$weekdayToDropdown.dropdown({
      values: weekDays,
      onChange: function onChange(value) {
        outOfWorkTimeRecord.$weekdayToField.val(value);
        Form.dataChanged();
      }
    }); // Initialize action dropdown

    outOfWorkTimeRecord.$actionDropdown.dropdown({
      onChange: function onChange(value) {
        outOfWorkTimeRecord.$actionField.val(value);
        outOfWorkTimeRecord.onActionChange();
      }
    }); // Initialize calendar type dropdown

    outOfWorkTimeRecord.$calTypeDropdown.dropdown({
      onChange: function onChange(value) {
        outOfWorkTimeRecord.$calTypeField.val(value);
        outOfWorkTimeRecord.onCalTypeChange();
      }
    }); // Extension selector will be initialized in populateForm with API data
  },

  /**
   * Initialize sound file selector with API data
   * Single point of initialization after receiving data from API
   * @param {object} data - API response data (with defaults or existing values)
   */
  initializeSoundFileSelector: function initializeSoundFileSelector(data) {
    // Initialize SoundFileSelector with complete API data context
    SoundFileSelector.init(outOfWorkTimeRecord.audioMessageId, {
      category: 'custom',
      includeEmpty: false,
      // Out of work time must always have a sound file
      data: data // Pass complete API data for proper initialization

    }); // If audio_message_id exists, set the value with representation

    if (data.audio_message_id && data.audio_message_id_represent) {
      SoundFileSelector.setValue(outOfWorkTimeRecord.audioMessageId, data.audio_message_id, data.audio_message_id_represent);
    }
  },

  /**
   * Initialize extension selector with API data
   * Single point of initialization after receiving data from API
   * @param {object} data - API response data (with defaults or existing values)
   */
  initializeExtensionSelector: function initializeExtensionSelector(data) {
    // Initialize ExtensionSelector following V5.0 pattern
    ExtensionSelector.init('extension', {
      type: 'routing',
      includeEmpty: true,
      data: data
    });
  },

  /**
   * Populate form with data
   * @param {object} data - Record data from API
   */
  populateForm: function populateForm(data) {
    // Check if this is a copy operation
    var urlParams = new URLSearchParams(window.location.search);
    var isCopy = urlParams.has('copy'); // For copy operation, clear ID and priority

    if (isCopy) {
      data.id = '';
      data.priority = '';
    } // Use unified silent population approach


    Form.populateFormSilently({
      id: data.id,
      uniqid: data.uniqid,
      priority: data.priority,
      description: data.description,
      calType: data.calType,
      weekday_from: data.weekday_from,
      weekday_to: data.weekday_to,
      time_from: data.time_from,
      time_to: data.time_to,
      calUrl: data.calUrl,
      calUser: data.calUser,
      calSecret: data.calSecret,
      action: data.action,
      extension: data.extension,
      audio_message_id: data.audio_message_id,
      allowRestriction: data.allowRestriction
    }, {
      afterPopulate: function afterPopulate(formData) {
        // Handle password field placeholder
        var $calSecretField = $('#calSecret');

        if (data.calSecret === 'XXXXXX') {
          // Password exists but is masked, show placeholder
          $calSecretField.attr('placeholder', globalTranslate.tf_PasswordMasked); // Store original masked state to detect changes

          $calSecretField.data('originalMasked', true);
        } else {
          $calSecretField.attr('placeholder', globalTranslate.tf_EnterPassword);
          $calSecretField.data('originalMasked', false);
        } // Initialize dropdowns


        outOfWorkTimeRecord.initializeDropdowns(); // Initialize sound file selector with API data (single point of initialization)

        outOfWorkTimeRecord.initializeSoundFileSelector(data); // Initialize extension selector with API data

        outOfWorkTimeRecord.initializeExtensionSelector(data); // Set dropdown values after initialization
        // Set action dropdown

        if (data.action) {
          outOfWorkTimeRecord.$actionDropdown.dropdown('set selected', data.action);
        } // Set calType dropdown


        if (data.calType) {
          outOfWorkTimeRecord.$calTypeDropdown.dropdown('set selected', data.calType); // Manually set hidden field value since onChange doesn't fire on programmatic set

          outOfWorkTimeRecord.$calTypeField.val(data.calType);
        } // Set weekday dropdowns


        if (data.weekday_from) {
          outOfWorkTimeRecord.$weekdayFromDropdown.dropdown('set selected', data.weekday_from);
        }

        if (data.weekday_to) {
          outOfWorkTimeRecord.$weekdayToDropdown.dropdown('set selected', data.weekday_to);
        } // Set dates if present


        if (data.date_from) {
          outOfWorkTimeRecord.setDateFromValue(data.date_from, '#range-days-start');
        }

        if (data.date_to) {
          outOfWorkTimeRecord.setDateFromValue(data.date_to, '#range-days-end');
        } // Update field visibility based on action


        outOfWorkTimeRecord.onActionChange(); // Update calendar type visibility

        outOfWorkTimeRecord.onCalTypeChange(); // Set rules tab visibility based on allowRestriction

        outOfWorkTimeRecord.toggleRulesTab(data.allowRestriction); // Re-initialize dirty checking

        if (Form.enableDirrity) {
          Form.initializeDirrity();
        }
      }
    });
  },

  /**
   * Handle action dropdown change
   */
  onActionChange: function onActionChange() {
    var action = outOfWorkTimeRecord.$formObj.form('get value', 'action');

    if (action === 'extension') {
      // Show extension, hide audio
      outOfWorkTimeRecord.$extensionRow.show();
      outOfWorkTimeRecord.$audioMessageRow.hide(); // Clear audio message

      SoundFileSelector.clear(outOfWorkTimeRecord.audioMessageId);
    } else if (action === 'playmessage') {
      // Show audio, hide extension
      outOfWorkTimeRecord.$extensionRow.hide();
      outOfWorkTimeRecord.$audioMessageRow.show(); // Clear extension using ExtensionSelector

      ExtensionSelector.clear('extension');
      outOfWorkTimeRecord.$extensionField.val('');
    }

    Form.dataChanged();
  },

  /**
   * Handle calendar type change
   */
  onCalTypeChange: function onCalTypeChange() {
    var calType = outOfWorkTimeRecord.$formObj.form('get value', 'calType'); // 'timeframe' and empty string mean time-based conditions (show main tab)

    if (!calType || calType === 'timeframe' || calType === '') {
      // Show main time/date configuration
      outOfWorkTimeRecord.$calendarTab.hide();
      outOfWorkTimeRecord.$mainTab.show();
    } else if (calType === 'caldav' || calType === 'ical') {
      // Show calendar URL configuration
      outOfWorkTimeRecord.$calendarTab.show();
      outOfWorkTimeRecord.$mainTab.hide();
    }

    Form.dataChanged();
  },

  /**
   * Initialize calendars for date and time selection
   */
  initializeCalendars: function initializeCalendars() {
    // Date range calendars
    // Use class variables for calendars
    outOfWorkTimeRecord.$rangeDaysStart.calendar({
      firstDayOfWeek: SemanticLocalization.calendarFirstDayOfWeek,
      text: SemanticLocalization.calendarText,
      endCalendar: outOfWorkTimeRecord.$rangeDaysEnd,
      type: 'date',
      inline: false,
      monthFirst: false,
      regExp: SemanticLocalization.regExp,
      onChange: function onChange() {
        return Form.dataChanged();
      }
    });
    outOfWorkTimeRecord.$rangeDaysEnd.calendar({
      firstDayOfWeek: SemanticLocalization.calendarFirstDayOfWeek,
      text: SemanticLocalization.calendarText,
      startCalendar: outOfWorkTimeRecord.$rangeDaysStart,
      type: 'date',
      inline: false,
      monthFirst: false,
      regExp: SemanticLocalization.regExp,
      onChange: function onChange() {
        return Form.dataChanged();
      }
    }); // Time range calendars
    // Note: Unlike date calendars, time calendars are NOT linked with startCalendar/endCalendar
    // This allows selecting time ranges that cross midnight (e.g., 18:00 - 08:00 for off-work hours)

    outOfWorkTimeRecord.$rangeTimeStart.calendar({
      firstDayOfWeek: SemanticLocalization.calendarFirstDayOfWeek,
      text: SemanticLocalization.calendarText,
      type: 'time',
      inline: false,
      disableMinute: false,
      monthFirst: false,
      ampm: false,
      regExp: SemanticLocalization.regExp,
      onChange: function onChange() {
        return Form.dataChanged();
      }
    });
    outOfWorkTimeRecord.$rangeTimeEnd.calendar({
      firstDayOfWeek: SemanticLocalization.calendarFirstDayOfWeek,
      text: SemanticLocalization.calendarText,
      type: 'time',
      inline: false,
      monthFirst: false,
      ampm: false,
      regExp: SemanticLocalization.regExp,
      onChange: function onChange() {
        return Form.dataChanged();
      }
    });
  },

  /**
   * Initialize routing table and allowRestriction checkbox
   */
  initializeRoutingTable: function initializeRoutingTable() {
    // Initialize allowRestriction checkbox
    outOfWorkTimeRecord.$allowRestrictionField.parent().checkbox({
      onChange: function onChange() {
        var isChecked = outOfWorkTimeRecord.$allowRestrictionField.parent().checkbox('is checked');
        outOfWorkTimeRecord.toggleRulesTab(isChecked);
        Form.dataChanged();
      }
    }); // Initialize existing checkboxes in table

    outOfWorkTimeRecord.$rulesTable.find('.ui.checkbox').checkbox({
      onChange: function onChange() {
        return Form.dataChanged();
      }
    });
  },

  /**
   * Toggle rules tab visibility
   * @param {boolean} isChecked - Whether to show rules tab
   */
  toggleRulesTab: function toggleRulesTab(isChecked) {
    if (isChecked) {
      outOfWorkTimeRecord.$rulesTab.show();
    } else {
      outOfWorkTimeRecord.$rulesTab.hide(); // Switch to general tab if rules tab was active

      if (outOfWorkTimeRecord.$rulesTab.hasClass('active')) {
        outOfWorkTimeRecord.$rulesTab.removeClass('active');
        outOfWorkTimeRecord.$rulesTabSegment.removeClass('active');
        outOfWorkTimeRecord.$generalTab.addClass('active');
        outOfWorkTimeRecord.$generalTabSegment.addClass('active');
      }
    }
  },

  /**
   * Load routing table with incoming routes
   */
  loadRoutingTable: function loadRoutingTable() {
    var _outOfWorkTimeRecord$;

    // Clear table
    outOfWorkTimeRecord.$rulesTable.find('tbody').empty(); // Get associated IDs from record data

    var associatedIds = ((_outOfWorkTimeRecord$ = outOfWorkTimeRecord.recordData) === null || _outOfWorkTimeRecord$ === void 0 ? void 0 : _outOfWorkTimeRecord$.incomingRouteIds) || []; // Load all available routes from IncomingRoutesAPI

    IncomingRoutesAPI.getList(function (response) {
      if (response.result && response.data) {
        // Group and sort routes
        var groupedRoutes = outOfWorkTimeRecord.groupAndSortRoutes(response.data); // Render grouped routes

        outOfWorkTimeRecord.renderGroupedRoutes(groupedRoutes, associatedIds); // Initialize UI components with grouped checkbox logic

        outOfWorkTimeRecord.initializeRoutingCheckboxes();
        outOfWorkTimeRecord.$rulesTable.find('[data-content]').popup();
      } else {
        outOfWorkTimeRecord.showEmptyRoutesMessage();
      }
    });
  },

  /**
   * Group and sort routes by provider and DID
   * @param {Array} routes - Array of route objects
   * @returns {Object} Grouped routes
   */
  groupAndSortRoutes: function groupAndSortRoutes(routes) {
    var groups = {}; // Skip default route and group by provider

    routes.forEach(function (route) {
      if (route.id === 1 || route.id === '1') return;
      var providerId = route.provider || 'none';

      if (!groups[providerId]) {
        // Extract plain text provider name from HTML if needed
        var providerName = route.providerid_represent || globalTranslate.ir_NoAssignedProvider; // Remove HTML tags to get clean provider name for display

        var cleanProviderName = new DOMParser().parseFromString(providerName, 'text/html').body.textContent || providerName;
        groups[providerId] = {
          providerId: providerId,
          // Store actual provider ID
          providerName: cleanProviderName,
          // Clean name for display
          providerNameHtml: SecurityUtils.sanitizeObjectRepresentations(providerName),
          providerDisabled: route.providerDisabled || false,
          generalRules: [],
          specificRules: {}
        };
      } // Separate general rules (no DID) from specific rules (with DID)


      if (!route.number || route.number === '') {
        groups[providerId].generalRules.push(route);
      } else {
        if (!groups[providerId].specificRules[route.number]) {
          groups[providerId].specificRules[route.number] = [];
        }

        groups[providerId].specificRules[route.number].push(route);
      }
    }); // Sort rules within each group by priority

    Object.keys(groups).forEach(function (providerId) {
      groups[providerId].generalRules.sort(function (a, b) {
        return a.priority - b.priority;
      });
      Object.keys(groups[providerId].specificRules).forEach(function (did) {
        groups[providerId].specificRules[did].sort(function (a, b) {
          return a.priority - b.priority;
        });
      });
    });
    return groups;
  },

  /**
   * Render grouped routes in the table
   * @param {Object} groupedRoutes - Grouped routes object
   * @param {Array} associatedIds - Array of associated route IDs
   */
  renderGroupedRoutes: function renderGroupedRoutes(groupedRoutes, associatedIds) {
    var tbody = outOfWorkTimeRecord.$rulesTable.find('tbody');
    var isFirstGroup = true;
    Object.keys(groupedRoutes).forEach(function (providerId) {
      var group = groupedRoutes[providerId]; // Add provider group header

      if (!isFirstGroup) {
        // Add separator between groups
        tbody.append('<tr class="provider-separator"><td colspan="3"><div class="ui divider"></div></td></tr>');
      }

      isFirstGroup = false; // Add provider header row - use providerNameHtml for rich display

      tbody.append("\n                <tr class=\"provider-header\">\n                    <td colspan=\"3\">\n                        <div class=\"ui small header\">\n                            <div class=\"content\">\n                                ".concat(group.providerNameHtml, "\n                                ").concat(group.providerDisabled ? '<span class="ui mini red label">Disabled</span>' : '', "\n                            </div>\n                        </div>\n                    </td>\n                </tr>\n            ")); // Render general rules first

      group.generalRules.forEach(function (route) {
        var row = outOfWorkTimeRecord.createRouteRow(route, associatedIds, 'rule-general');
        tbody.append(row);
      }); // Render specific rules grouped by DID

      Object.keys(group.specificRules).sort().forEach(function (did) {
        group.specificRules[did].forEach(function (route, index) {
          var isFirstInDID = index === 0;
          var row = outOfWorkTimeRecord.createRouteRow(route, associatedIds, 'rule-specific', isFirstInDID);
          tbody.append(row);
        });
      });
    });
  },

  /**
   * Create a single route row
   * @param {Object} route - Route object
   * @param {Array} associatedIds - Associated route IDs
   * @param {String} ruleClass - CSS class for the rule type
   * @param {Boolean} showDIDIndicator - Whether to show DID indicator
   * @returns {String} HTML row
   */
  createRouteRow: function createRouteRow(route, associatedIds) {
    var ruleClass = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : '';
    var showDIDIndicator = arguments.length > 3 && arguments[3] !== undefined ? arguments[3] : false;
    var isChecked = associatedIds.includes(parseInt(route.id));
    var providerDisabled = route.providerDisabled ? 'disabled' : '';
    var ruleDescription = SecurityUtils.sanitizeRuleDescription(route.rule_represent); // Ensure provider ID is clean (no HTML)

    var providerId = route.provider || ''; // Add visual indicators for rule type

    if (ruleClass === 'rule-specific') {
      // Add indent and arrow for specific rules
      ruleDescription = "<span class=\"rule-indent\">\u21B3</span> ".concat(ruleDescription);
    } else if (ruleClass === 'rule-general') {
      // Add icon for general rules
      ruleDescription = "<i class=\"random icon\"></i> ".concat(ruleDescription);
    }

    var noteDisplay = route.note && route.note.length > 20 ? "<div class=\"ui basic icon button\" data-content=\"".concat(SecurityUtils.escapeHtml(route.note), "\" data-variation=\"wide\" data-position=\"top right\">\n                <i class=\"file text icon\"></i>\n            </div>") : SecurityUtils.escapeHtml(route.note || '');
    var safeProviderId = SecurityUtils.escapeHtml(providerId);
    var safeDid = SecurityUtils.escapeHtml(route.number || '');
    return "\n            <tr class=\"rule-row ".concat(ruleClass, "\" id=\"").concat(route.id, "\" \n                data-provider=\"").concat(safeProviderId, "\" \n                data-did=\"").concat(safeDid, "\">\n                <td class=\"collapsing\">\n                    <div class=\"ui fitted toggle checkbox\" \n                         data-did=\"").concat(safeDid, "\" \n                         data-provider=\"").concat(safeProviderId, "\">\n                        <input type=\"checkbox\" ").concat(isChecked ? 'checked' : '', " \n                               name=\"route-").concat(route.id, "\" data-value=\"").concat(route.id, "\">\n                        <label></label>\n                    </div>\n                </td>\n                <td class=\"").concat(providerDisabled, "\">\n                    ").concat(ruleDescription || '<span class="text-muted">No description</span>', "\n                </td>\n                <td class=\"hide-on-mobile\">\n                    ").concat(noteDisplay, "\n                </td>\n            </tr>\n        ");
  },

  /**
   * Show empty routes message in table
   */
  showEmptyRoutesMessage: function showEmptyRoutesMessage() {
    var emptyRow = "\n            <tr>\n                <td colspan=\"3\" class=\"center aligned\">\n                    ".concat(globalTranslate.ir_NoIncomingRoutes, "\n                </td>\n            </tr>\n        ");
    outOfWorkTimeRecord.$rulesTable.find('tbody').append(emptyRow);
  },

  /**
   * Initialize routing checkboxes with grouped logic
   * When checking/unchecking rules with same provider and DID
   */
  initializeRoutingCheckboxes: function initializeRoutingCheckboxes() {
    // Add hover effect to highlight related rules
    outOfWorkTimeRecord.$rulesTable.find('.rule-row').hover(function () {
      var $row = $(this);
      var provider = $row.attr('data-provider');
      var did = $row.attr('data-did'); // Remove previous highlights

      outOfWorkTimeRecord.$rulesTable.find('.rule-row').removeClass('related-highlight');

      if (provider && provider !== 'none') {
        // Highlight all rules with same provider
        var selector = ".rule-row[data-provider=\"".concat(provider, "\"]");

        if (did) {
          // If hovering on specific DID rule, highlight all with same DID
          selector += "[data-did=\"".concat(did, "\"]");
        } else {
          // If hovering on general rule, highlight all general rules for this provider
          selector += '[data-did=""]';
        }

        var $relatedRows = outOfWorkTimeRecord.$rulesTable.find(selector);
        $relatedRows.addClass('related-highlight');
      }
    }, function () {
      // Remove highlights on mouse leave
      outOfWorkTimeRecord.$rulesTable.find('.rule-row').removeClass('related-highlight');
    }); // Initialize checkbox behavior with tooltips

    outOfWorkTimeRecord.$rulesTable.find('.ui.checkbox').each(function () {
      var $checkbox = $(this);
      var did = $checkbox.attr('data-did');
      var provider = $checkbox.attr('data-provider'); // Add tooltip to explain grouping

      if (provider && provider !== 'none') {
        var tooltipText = '';

        if (did) {
          tooltipText = globalTranslate.tf_TooltipSpecificRule;
        } else {
          tooltipText = globalTranslate.tf_TooltipGeneralRule;
        }

        $checkbox.attr('data-content', tooltipText);
        $checkbox.attr('data-variation', 'tiny');
        $checkbox.popup();
      }
    }); // Initialize checkbox change behavior

    outOfWorkTimeRecord.$rulesTable.find('.ui.checkbox').checkbox({
      onChange: function onChange() {
        var $checkbox = $(this).parent();
        var isChecked = $checkbox.checkbox('is checked');
        var did = $checkbox.attr('data-did');
        var provider = $checkbox.attr('data-provider'); // Skip synchronization for 'none' provider (direct calls)

        if (!provider || provider === 'none') {
          Form.dataChanged();
          return;
        } // If we have grouped logic requirements


        if (provider) {
          var selector = "#routing-table .ui.checkbox[data-provider=\"".concat(provider, "\"]");

          if (did && did !== '') {
            // Rule with specific DID
            if (isChecked) {
              // When checking a rule with DID, check all rules with same provider and DID
              var selectorWithDID = "".concat(selector, "[data-did=\"").concat(did, "\"]");
              $(selectorWithDID).not($checkbox).checkbox('set checked');
            } else {
              // When unchecking a rule with DID:
              // 1. Uncheck all rules with same DID
              var _selectorWithDID = "".concat(selector, "[data-did=\"").concat(did, "\"]");

              $(_selectorWithDID).not($checkbox).checkbox('set unchecked'); // 2. Also uncheck general rules (without DID) for same provider

              var selectorGeneral = "".concat(selector, "[data-did=\"\"]");
              $(selectorGeneral).checkbox('set unchecked');
            }
          } else {
            // General rule without DID
            if (!isChecked) {
              // When unchecking general rule, only uncheck other general rules for same provider
              var _selectorGeneral = "".concat(selector, "[data-did=\"\"]");

              $(_selectorGeneral).not($checkbox).checkbox('set unchecked');
            } else {
              // When checking general rule, check all general rules for same provider
              var _selectorGeneral2 = "".concat(selector, "[data-did=\"\"]");

              $(_selectorGeneral2).not($checkbox).checkbox('set checked');
            }
          }
        } // Trigger form change


        Form.dataChanged();
      }
    });
  },

  /**
   * Initialize erase buttons for date/time fields
   */
  initializeErasers: function initializeErasers() {
    outOfWorkTimeRecord.$eraseDatesBtn.on('click', function () {
      outOfWorkTimeRecord.$rangeDaysStart.calendar('clear');
      outOfWorkTimeRecord.$rangeDaysEnd.calendar('clear');
      Form.dataChanged();
    });
    outOfWorkTimeRecord.$eraseWeekdaysBtn.on('click', function () {
      outOfWorkTimeRecord.$weekdayFromDropdown.dropdown('clear');
      outOfWorkTimeRecord.$weekdayToDropdown.dropdown('clear');
      Form.dataChanged();
    });
    outOfWorkTimeRecord.$eraseTimeperiodBtn.on('click', function () {
      outOfWorkTimeRecord.$rangeTimeStart.calendar('clear');
      outOfWorkTimeRecord.$rangeTimeEnd.calendar('clear');
      Form.dataChanged();
    });
  },

  /**
   * Initialize description field with auto-resize
   */
  initializeDescriptionField: function initializeDescriptionField() {
    // Auto-resize on input
    outOfWorkTimeRecord.$descriptionField.on('input', function () {
      this.style.height = 'auto';
      this.style.height = this.scrollHeight + 'px';
    }); // Initial resize

    if (outOfWorkTimeRecord.$descriptionField.val()) {
      outOfWorkTimeRecord.$descriptionField.trigger('input');
    }
  },

  /**
   * Put a stored date into a calendar.
   * Dates are calendar days of the PBX timezone ('YYYY-MM-DD'); they are built from
   * local components because new Date('YYYY-MM-DD') parses as UTC midnight and shows
   * the previous day in browsers west of UTC.
   * @param {string} dateValue - Date in YYYY-MM-DD format
   * @param {string} selector - jQuery selector
   */
  setDateFromValue: function setDateFromValue(dateValue, selector) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateValue || ''));

    if (!match) {
      return;
    }

    var date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    $(selector).calendar('set date', date);
  },

  /**
   * Format a calendar date as YYYY-MM-DD from its local components, so the picked day
   * does not depend on the browser timezone.
   * @param {Date} date - Date picked in the calendar
   * @returns {string} Date in YYYY-MM-DD format
   */
  formatCalendarDate: function formatCalendarDate(date) {
    var month = String(date.getMonth() + 1).padStart(2, '0');
    var day = String(date.getDate()).padStart(2, '0');
    return "".concat(date.getFullYear(), "-").concat(month, "-").concat(day);
  },

  /**
   * Custom form validation for paired fields
   * @param {object} result - Form data
   * @returns {object|boolean} Result object or false if validation fails
   */
  customValidateForm: function customValidateForm(result) {
    // Check date fields - both should be filled or both empty
    if (result.data.date_from !== '' && result.data.date_to === '' || result.data.date_to !== '' && result.data.date_from === '') {
      outOfWorkTimeRecord.$errorMessage.html(globalTranslate.tf_ValidateCheckDateInterval).show();
      Form.$submitButton.transition('shake').removeClass('loading disabled');
      return false;
    } // Check weekday fields - both should be filled or both empty


    if (result.data.weekday_from > 0 && result.data.weekday_to === '-1' || result.data.weekday_to > 0 && result.data.weekday_from === '-1') {
      outOfWorkTimeRecord.$errorMessage.html(globalTranslate.tf_ValidateCheckWeekDayInterval).show();
      Form.$submitButton.transition('shake').removeClass('loading disabled');
      return false;
    } // Check time fields - both should be filled or both empty


    if (result.data.time_from.length > 0 && result.data.time_to.length === 0 || result.data.time_to.length > 0 && result.data.time_from.length === 0) {
      outOfWorkTimeRecord.$errorMessage.html(globalTranslate.tf_ValidateCheckTimeInterval).show();
      Form.$submitButton.transition('shake').removeClass('loading disabled');
      return false;
    } // For timeframe type, check that at least one condition is specified


    var calType = result.data.calType || 'timeframe';

    if (calType === 'timeframe' || calType === '') {
      var hasDateRange = result.data.date_from !== '' && result.data.date_to !== '';
      var hasWeekdayRange = result.data.weekday_from > 0 && result.data.weekday_to > 0;
      var hasTimeRange = result.data.time_from.length > 0 && result.data.time_to.length > 0;

      if (!hasDateRange && !hasWeekdayRange && !hasTimeRange) {
        outOfWorkTimeRecord.$errorMessage.html(globalTranslate.tf_ValidateNoRulesSelected).show();
        Form.$submitButton.transition('shake').removeClass('loading disabled');
        return false;
      }
    }

    return result;
  },

  /**
   * Callback before sending form
   * @param {object} settings - Form settings
   * @returns {object|boolean} Updated settings or false
   */
  cbBeforeSendForm: function cbBeforeSendForm(settings) {
    var result = settings;
    result.data = outOfWorkTimeRecord.$formObj.form('get values'); // Convert checkbox values from 'on'/undefined to true/false
    // Process all route checkboxes

    Object.keys(result.data).forEach(function (key) {
      if (key.startsWith('route-')) {
        result.data[key] = result.data[key] === 'on' || result.data[key] === true;
      }
    }); // Convert allowRestriction checkbox

    if ('allowRestriction' in result.data) {
      result.data.allowRestriction = result.data.allowRestriction === 'on' || result.data.allowRestriction === true;
    } // Note: calType can be 'timeframe', 'caldav', 'ical', or empty string
    // Backend accepts all these values (empty string is treated as 'timeframe' in DB)
    // No conversion needed - send value as-is
    // Handle weekday values (matches old controller: ($data[$name] < 1) ? null : $data[$name])


    if (result.data.weekday_from === '-1' || result.data.weekday_from < 1) {
      result.data.weekday_from = '';
    }

    if (result.data.weekday_to === '-1' || result.data.weekday_to < 1) {
      result.data.weekday_to = '';
    } // Handle password field - if user didn't change the masked password, keep it as is
    // The backend will recognize 'XXXXXX' and won't update the password
    // If user cleared the field or entered new value, send that


    if (result.data.calSecret === 'XXXXXX') {// User didn't change the masked password, backend will keep existing value
    } else if (result.data.calSecret === '') {// User cleared the password field, backend will clear the password
    } // Otherwise send the new password value as entered
    // Update time validation rules based on calendar type


    var calType = result.data.calType || 'timeframe';

    if (calType === '' || calType === 'timeframe') {
      Form.validateRules.timefrom.rules = outOfWorkTimeRecord.additionalTimeIntervalRules;
      Form.validateRules.timeto.rules = outOfWorkTimeRecord.additionalTimeIntervalRules;
    } else {
      Form.validateRules.timefrom.rules = [];
      Form.validateRules.timeto.rules = [];
    } // Send dates as calendar days (YYYY-MM-DD); the PBX applies them in its own timezone


    var dateFrom = outOfWorkTimeRecord.$rangeDaysStart.calendar('get date');

    if (dateFrom) {
      result.data.date_from = outOfWorkTimeRecord.formatCalendarDate(dateFrom);
    }

    var dateTo = outOfWorkTimeRecord.$rangeDaysEnd.calendar('get date');

    if (dateTo) {
      result.data.date_to = outOfWorkTimeRecord.formatCalendarDate(dateTo);
    } // Collect selected incoming routes


    var selectedRoutes = [];
    outOfWorkTimeRecord.$rulesTable.find('input[type="checkbox"]:checked').each(function () {
      var routeId = $(this).attr('data-value');

      if (routeId) {
        selectedRoutes.push(routeId);
      }
    });
    result.data.incomingRouteIds = selectedRoutes; // Clear action-dependent fields based on selection

    if (result.data.action === 'extension') {
      result.data.audio_message_id = '';
    } else if (result.data.action === 'playmessage') {
      result.data.extension = '';
    } // Run custom validation for paired fields


    return outOfWorkTimeRecord.customValidateForm(result);
  },

  /**
   * Callback after form submission
   * @param {object} response - Server response
   */
  cbAfterSendForm: function cbAfterSendForm(response) {
    if (response.result && response.data && response.data.id) {
      // Update URL if this was a new record
      if (!outOfWorkTimeRecord.recordId) {
        var newUrl = "".concat(globalRootUrl, "off-work-times/modify/").concat(response.data.id);
        window.history.replaceState(null, '', newUrl);
        outOfWorkTimeRecord.recordId = response.data.id;
      } // Reload data to ensure consistency


      outOfWorkTimeRecord.loadFormData();
    }
  },

  /**
   * Initialize form with REST API integration
   */
  initializeForm: function initializeForm() {
    Form.$formObj = outOfWorkTimeRecord.$formObj;
    Form.url = "".concat(globalRootUrl, "off-work-times/save");
    Form.validateRules = outOfWorkTimeRecord.validateRules;
    Form.cbBeforeSendForm = outOfWorkTimeRecord.cbBeforeSendForm;
    Form.cbAfterSendForm = outOfWorkTimeRecord.cbAfterSendForm; // REST API integration

    Form.apiSettings.enabled = true;
    Form.apiSettings.apiObject = OffWorkTimesAPI;
    Form.apiSettings.saveMethod = 'saveRecord';
    Form.initialize();
  },

  /**
   * Initialize tooltips for form fields using OffWorkTimesTooltipManager
   */
  initializeTooltips: function initializeTooltips() {
    // Delegate tooltip initialization to OffWorkTimesTooltipManager
    OffWorkTimesTooltipManager.initialize();
  }
};
/**
 * Custom validation rule that checks if a value is not empty based on a specific action
 * @param {string} value - The value to be validated
 * @param {string} action - The action to compare against
 * @returns {boolean} Returns true if valid, false otherwise
 */

$.fn.form.settings.rules.customNotEmptyIfActionRule = function (value, action) {
  if (value.length === 0 && outOfWorkTimeRecord.$actionField.val() === action) {
    return false;
  }

  return true;
};
/**
 * Custom validation rule for calendar URL field
 * Validates URL only when calendar type is not 'none' or 'time'
 */


$.fn.form.settings.rules.customNotEmptyIfCalType = function (value) {
  var calType = outOfWorkTimeRecord.$calTypeField.val(); // If calendar type is timeframe or time, URL is not required

  if (!calType || calType === 'timeframe' || calType === 'time') {
    return true;
  } // If calendar type is CALDAV or ICAL, validate URL


  if (!value || value.length === 0) {
    return false;
  } // Check if it's a valid URL


  try {
    new URL(value);
    return true;
  } catch (_) {
    return false;
  }
}; // Initialize when DOM is ready


$(document).ready(function () {
  outOfWorkTimeRecord.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJvdXRPZldvcmtUaW1lUmVjb3JkIiwiJGZvcm1PYmoiLCJyZWNvcmRJZCIsInJlY29yZERhdGEiLCIkdGltZV9mcm9tIiwiJHRpbWVfdG8iLCIkcnVsZXNUYWJsZSIsIiRpZEZpZWxkIiwiJHdlZWtkYXlGcm9tRmllbGQiLCIkd2Vla2RheVRvRmllbGQiLCIkYWN0aW9uRmllbGQiLCIkY2FsVHlwZUZpZWxkIiwiJGV4dGVuc2lvbkZpZWxkIiwiJGFsbG93UmVzdHJpY3Rpb25GaWVsZCIsIiRkZXNjcmlwdGlvbkZpZWxkIiwiJGFjdGlvbkRyb3Bkb3duIiwiJGNhbFR5cGVEcm9wZG93biIsIiR3ZWVrZGF5RnJvbURyb3Bkb3duIiwiJHdlZWtkYXlUb0Ryb3Bkb3duIiwiJHRhYk1lbnUiLCIkcnVsZXNUYWIiLCIkZ2VuZXJhbFRhYiIsIiRydWxlc1RhYlNlZ21lbnQiLCIkZ2VuZXJhbFRhYlNlZ21lbnQiLCIkZXh0ZW5zaW9uUm93IiwiJGF1ZGlvTWVzc2FnZVJvdyIsIiRjYWxlbmRhclRhYiIsIiRtYWluVGFiIiwiJHJhbmdlRGF5c1N0YXJ0IiwiJHJhbmdlRGF5c0VuZCIsIiRyYW5nZVRpbWVTdGFydCIsIiRyYW5nZVRpbWVFbmQiLCIkZXJhc2VEYXRlc0J0biIsIiRlcmFzZVdlZWtkYXlzQnRuIiwiJGVyYXNlVGltZXBlcmlvZEJ0biIsIiRlcnJvck1lc3NhZ2UiLCJhdWRpb01lc3NhZ2VJZCIsImFkZGl0aW9uYWxUaW1lSW50ZXJ2YWxSdWxlcyIsInR5cGUiLCJ2YWx1ZSIsInByb21wdCIsImdsb2JhbFRyYW5zbGF0ZSIsInRmX1ZhbGlkYXRlQ2hlY2tUaW1lSW50ZXJ2YWwiLCJ2YWxpZGF0ZVJ1bGVzIiwiZXh0ZW5zaW9uIiwiaWRlbnRpZmllciIsInJ1bGVzIiwidGZfVmFsaWRhdGVFeHRlbnNpb25FbXB0eSIsImF1ZGlvX21lc3NhZ2VfaWQiLCJ0Zl9WYWxpZGF0ZUF1ZGlvTWVzc2FnZUVtcHR5IiwiY2FsVXJsIiwidGZfVmFsaWRhdGVDYWxVcmkiLCJ0aW1lZnJvbSIsIm9wdGlvbmFsIiwidGltZXRvIiwiaW5pdGlhbGl6ZSIsIiQiLCJ2YWwiLCJ0YWIiLCJpbml0aWFsaXplRm9ybSIsImluaXRpYWxpemVDYWxlbmRhcnMiLCJpbml0aWFsaXplUm91dGluZ1RhYmxlIiwiaW5pdGlhbGl6ZUVyYXNlcnMiLCJpbml0aWFsaXplRGVzY3JpcHRpb25GaWVsZCIsImluaXRpYWxpemVUb29sdGlwcyIsImxvYWRGb3JtRGF0YSIsImFkZENsYXNzIiwidXJsUGFyYW1zIiwiVVJMU2VhcmNoUGFyYW1zIiwid2luZG93IiwibG9jYXRpb24iLCJzZWFyY2giLCJjb3B5SWQiLCJnZXQiLCJPZmZXb3JrVGltZXNBUEkiLCJjYWxsQ3VzdG9tTWV0aG9kIiwiaWQiLCJyZXNwb25zZSIsInJlbW92ZUNsYXNzIiwicmVzdWx0IiwiZGF0YSIsInBvcHVsYXRlRm9ybSIsImxvYWRSb3V0aW5nVGFibGUiLCJzZXRUaW1lb3V0IiwiRm9ybSIsImRhdGFDaGFuZ2VkIiwibWVzc2FnZXMiLCJlcnJvciIsImVycm9yTWVzc2FnZSIsImpvaW4iLCJVc2VyTWVzc2FnZSIsInNob3dFcnJvciIsIlNlY3VyaXR5VXRpbHMiLCJlc2NhcGVIdG1sIiwicmVjb3JkSWRUb0xvYWQiLCJnZXRSZWNvcmQiLCJzYXZlSW5pdGlhbFZhbHVlcyIsImNoZWNrVmFsdWVzIiwiaW5pdGlhbGl6ZURyb3Bkb3ducyIsIndlZWtEYXlzIiwidGV4dCIsImkiLCJkYXRlIiwiRGF0ZSIsImRheU5hbWUiLCJ0b0xvY2FsZURhdGVTdHJpbmciLCJ3ZWVrZGF5IiwidHJhbnNsYXRlZERheSIsInB1c2giLCJuYW1lIiwidG9TdHJpbmciLCJkcm9wZG93biIsInZhbHVlcyIsIm9uQ2hhbmdlIiwib25BY3Rpb25DaGFuZ2UiLCJvbkNhbFR5cGVDaGFuZ2UiLCJpbml0aWFsaXplU291bmRGaWxlU2VsZWN0b3IiLCJTb3VuZEZpbGVTZWxlY3RvciIsImluaXQiLCJjYXRlZ29yeSIsImluY2x1ZGVFbXB0eSIsImF1ZGlvX21lc3NhZ2VfaWRfcmVwcmVzZW50Iiwic2V0VmFsdWUiLCJpbml0aWFsaXplRXh0ZW5zaW9uU2VsZWN0b3IiLCJFeHRlbnNpb25TZWxlY3RvciIsImlzQ29weSIsImhhcyIsInByaW9yaXR5IiwicG9wdWxhdGVGb3JtU2lsZW50bHkiLCJ1bmlxaWQiLCJkZXNjcmlwdGlvbiIsImNhbFR5cGUiLCJ3ZWVrZGF5X2Zyb20iLCJ3ZWVrZGF5X3RvIiwidGltZV9mcm9tIiwidGltZV90byIsImNhbFVzZXIiLCJjYWxTZWNyZXQiLCJhY3Rpb24iLCJhbGxvd1Jlc3RyaWN0aW9uIiwiYWZ0ZXJQb3B1bGF0ZSIsImZvcm1EYXRhIiwiJGNhbFNlY3JldEZpZWxkIiwiYXR0ciIsInRmX1Bhc3N3b3JkTWFza2VkIiwidGZfRW50ZXJQYXNzd29yZCIsImRhdGVfZnJvbSIsInNldERhdGVGcm9tVmFsdWUiLCJkYXRlX3RvIiwidG9nZ2xlUnVsZXNUYWIiLCJlbmFibGVEaXJyaXR5IiwiaW5pdGlhbGl6ZURpcnJpdHkiLCJmb3JtIiwic2hvdyIsImhpZGUiLCJjbGVhciIsImNhbGVuZGFyIiwiZmlyc3REYXlPZldlZWsiLCJTZW1hbnRpY0xvY2FsaXphdGlvbiIsImNhbGVuZGFyRmlyc3REYXlPZldlZWsiLCJjYWxlbmRhclRleHQiLCJlbmRDYWxlbmRhciIsImlubGluZSIsIm1vbnRoRmlyc3QiLCJyZWdFeHAiLCJzdGFydENhbGVuZGFyIiwiZGlzYWJsZU1pbnV0ZSIsImFtcG0iLCJwYXJlbnQiLCJjaGVja2JveCIsImlzQ2hlY2tlZCIsImZpbmQiLCJoYXNDbGFzcyIsImVtcHR5IiwiYXNzb2NpYXRlZElkcyIsImluY29taW5nUm91dGVJZHMiLCJJbmNvbWluZ1JvdXRlc0FQSSIsImdldExpc3QiLCJncm91cGVkUm91dGVzIiwiZ3JvdXBBbmRTb3J0Um91dGVzIiwicmVuZGVyR3JvdXBlZFJvdXRlcyIsImluaXRpYWxpemVSb3V0aW5nQ2hlY2tib3hlcyIsInBvcHVwIiwic2hvd0VtcHR5Um91dGVzTWVzc2FnZSIsInJvdXRlcyIsImdyb3VwcyIsImZvckVhY2giLCJyb3V0ZSIsInByb3ZpZGVySWQiLCJwcm92aWRlciIsInByb3ZpZGVyTmFtZSIsInByb3ZpZGVyaWRfcmVwcmVzZW50IiwiaXJfTm9Bc3NpZ25lZFByb3ZpZGVyIiwiY2xlYW5Qcm92aWRlck5hbWUiLCJET01QYXJzZXIiLCJwYXJzZUZyb21TdHJpbmciLCJib2R5IiwidGV4dENvbnRlbnQiLCJwcm92aWRlck5hbWVIdG1sIiwic2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMiLCJwcm92aWRlckRpc2FibGVkIiwiZ2VuZXJhbFJ1bGVzIiwic3BlY2lmaWNSdWxlcyIsIm51bWJlciIsIk9iamVjdCIsImtleXMiLCJzb3J0IiwiYSIsImIiLCJkaWQiLCJ0Ym9keSIsImlzRmlyc3RHcm91cCIsImdyb3VwIiwiYXBwZW5kIiwicm93IiwiY3JlYXRlUm91dGVSb3ciLCJpbmRleCIsImlzRmlyc3RJbkRJRCIsInJ1bGVDbGFzcyIsInNob3dESURJbmRpY2F0b3IiLCJpbmNsdWRlcyIsInBhcnNlSW50IiwicnVsZURlc2NyaXB0aW9uIiwic2FuaXRpemVSdWxlRGVzY3JpcHRpb24iLCJydWxlX3JlcHJlc2VudCIsIm5vdGVEaXNwbGF5Iiwibm90ZSIsImxlbmd0aCIsInNhZmVQcm92aWRlcklkIiwic2FmZURpZCIsImVtcHR5Um93IiwiaXJfTm9JbmNvbWluZ1JvdXRlcyIsImhvdmVyIiwiJHJvdyIsInNlbGVjdG9yIiwiJHJlbGF0ZWRSb3dzIiwiZWFjaCIsIiRjaGVja2JveCIsInRvb2x0aXBUZXh0IiwidGZfVG9vbHRpcFNwZWNpZmljUnVsZSIsInRmX1Rvb2x0aXBHZW5lcmFsUnVsZSIsInNlbGVjdG9yV2l0aERJRCIsIm5vdCIsInNlbGVjdG9yR2VuZXJhbCIsIm9uIiwic3R5bGUiLCJoZWlnaHQiLCJzY3JvbGxIZWlnaHQiLCJ0cmlnZ2VyIiwiZGF0ZVZhbHVlIiwibWF0Y2giLCJleGVjIiwiU3RyaW5nIiwiTnVtYmVyIiwiZm9ybWF0Q2FsZW5kYXJEYXRlIiwibW9udGgiLCJnZXRNb250aCIsInBhZFN0YXJ0IiwiZGF5IiwiZ2V0RGF0ZSIsImdldEZ1bGxZZWFyIiwiY3VzdG9tVmFsaWRhdGVGb3JtIiwiaHRtbCIsInRmX1ZhbGlkYXRlQ2hlY2tEYXRlSW50ZXJ2YWwiLCIkc3VibWl0QnV0dG9uIiwidHJhbnNpdGlvbiIsInRmX1ZhbGlkYXRlQ2hlY2tXZWVrRGF5SW50ZXJ2YWwiLCJoYXNEYXRlUmFuZ2UiLCJoYXNXZWVrZGF5UmFuZ2UiLCJoYXNUaW1lUmFuZ2UiLCJ0Zl9WYWxpZGF0ZU5vUnVsZXNTZWxlY3RlZCIsImNiQmVmb3JlU2VuZEZvcm0iLCJzZXR0aW5ncyIsImtleSIsInN0YXJ0c1dpdGgiLCJkYXRlRnJvbSIsImRhdGVUbyIsInNlbGVjdGVkUm91dGVzIiwicm91dGVJZCIsImNiQWZ0ZXJTZW5kRm9ybSIsIm5ld1VybCIsImdsb2JhbFJvb3RVcmwiLCJoaXN0b3J5IiwicmVwbGFjZVN0YXRlIiwidXJsIiwiYXBpU2V0dGluZ3MiLCJlbmFibGVkIiwiYXBpT2JqZWN0Iiwic2F2ZU1ldGhvZCIsIk9mZldvcmtUaW1lc1Rvb2x0aXBNYW5hZ2VyIiwiZm4iLCJjdXN0b21Ob3RFbXB0eUlmQWN0aW9uUnVsZSIsImN1c3RvbU5vdEVtcHR5SWZDYWxUeXBlIiwiVVJMIiwiXyIsImRvY3VtZW50IiwicmVhZHkiXSwic291cmNlcyI6WyIuLi8uLi9zaXRlcy9hZG1pbi1jYWJpbmV0L2Fzc2V0cy9qcy9zcmMvT2ZmV29ya1RpbWVzL29mZi13b3JrLXRpbWVzLW1vZGlmeS5qcyJdLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyNSBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgJCBnbG9iYWxSb290VXJsIEV4dGVuc2lvbnMgbW9tZW50IEZvcm0gZ2xvYmFsVHJhbnNsYXRlXG4gICBTZW1hbnRpY0xvY2FsaXphdGlvbiBTb3VuZEZpbGVTZWxlY3RvciBVc2VyTWVzc2FnZSBTZWN1cml0eVV0aWxzXG4gICBJbmNvbWluZ1JvdXRlc0FQSSBPZmZXb3JrVGltZXNBUEkgRHluYW1pY0Ryb3Bkb3duQnVpbGRlciBFeHRlbnNpb25TZWxlY3RvciBPZmZXb3JrVGltZXNUb29sdGlwTWFuYWdlciAqL1xuXG4vKipcbiAqIE1vZHVsZSBmb3IgbWFuYWdpbmcgb3V0LW9mLXdvcmsgdGltZSBzZXR0aW5nc1xuICogXG4gKiBUaGlzIG1vZHVsZSBoYW5kbGVzIHRoZSBmb3JtIGZvciBjcmVhdGluZyBhbmQgZWRpdGluZyBvdXQtb2Ytd29yayB0aW1lIGNvbmRpdGlvbnMuXG4gKiBJdCB1c2VzIGEgdW5pZmllZCBSRVNUIEFQSSBhcHByb2FjaCBtYXRjaGluZyB0aGUgaW5jb21pbmcgcm91dGVzIHBhdHRlcm4uXG4gKiBcbiAqIEBtb2R1bGUgb3V0T2ZXb3JrVGltZVJlY29yZFxuICovXG5jb25zdCBvdXRPZldvcmtUaW1lUmVjb3JkID0ge1xuICAgIC8qKlxuICAgICAqIGpRdWVyeSBvYmplY3QgZm9yIHRoZSBmb3JtLlxuICAgICAqIFJlc29sdmVkIGluIGluaXRpYWxpemUoKSDigJQgbXVzdCBub3QgY2FsbCAkKCkgYXQgbW9kdWxlLWxvYWQgdGltZS5cbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRmb3JtT2JqOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogUmVjb3JkIElEIGZyb20gVVJMXG4gICAgICogQHR5cGUge3N0cmluZ31cbiAgICAgKi9cbiAgICByZWNvcmRJZDogbnVsbCwgLy8gV2lsbCBiZSBzZXQgaW4gaW5pdGlhbGl6ZSgpXG5cbiAgICAvKipcbiAgICAgKiBTdG9yZSBsb2FkZWQgcmVjb3JkIGRhdGFcbiAgICAgKiBAdHlwZSB7b2JqZWN0fG51bGx9XG4gICAgICovXG4gICAgcmVjb3JkRGF0YTogbnVsbCxcblxuICAgIC8vIEZvcm0gZmllbGQgalF1ZXJ5IG9iamVjdHNcbiAgICAkdGltZV9mcm9tOiBudWxsLFxuICAgICR0aW1lX3RvOiBudWxsLFxuICAgICRydWxlc1RhYmxlOiBudWxsLFxuXG4gICAgLy8gSGlkZGVuIGlucHV0IGZpZWxkc1xuICAgICRpZEZpZWxkOiBudWxsLFxuICAgICR3ZWVrZGF5RnJvbUZpZWxkOiBudWxsLFxuICAgICR3ZWVrZGF5VG9GaWVsZDogbnVsbCxcbiAgICAkYWN0aW9uRmllbGQ6IG51bGwsXG4gICAgJGNhbFR5cGVGaWVsZDogbnVsbCxcbiAgICAkZXh0ZW5zaW9uRmllbGQ6IG51bGwsXG4gICAgJGFsbG93UmVzdHJpY3Rpb25GaWVsZDogbnVsbCxcbiAgICAkZGVzY3JpcHRpb25GaWVsZDogbnVsbCxcblxuICAgIC8vIERyb3Bkb3duIGVsZW1lbnRzXG4gICAgJGFjdGlvbkRyb3Bkb3duOiBudWxsLFxuICAgICRjYWxUeXBlRHJvcGRvd246IG51bGwsXG4gICAgJHdlZWtkYXlGcm9tRHJvcGRvd246IG51bGwsXG4gICAgJHdlZWtkYXlUb0Ryb3Bkb3duOiBudWxsLFxuXG4gICAgLy8gVGFiIGVsZW1lbnRzXG4gICAgJHRhYk1lbnU6IG51bGwsXG4gICAgJHJ1bGVzVGFiOiBudWxsLCAvLyBXaWxsIGJlIGluaXRpYWxpemVkIGxhdGVyXG4gICAgJGdlbmVyYWxUYWI6IG51bGwsIC8vIFdpbGwgYmUgaW5pdGlhbGl6ZWQgbGF0ZXJcbiAgICAkcnVsZXNUYWJTZWdtZW50OiBudWxsLCAvLyBXaWxsIGJlIGluaXRpYWxpemVkIGxhdGVyXG4gICAgJGdlbmVyYWxUYWJTZWdtZW50OiBudWxsLCAvLyBXaWxsIGJlIGluaXRpYWxpemVkIGxhdGVyXG5cbiAgICAvLyBSb3cgZWxlbWVudHNcbiAgICAkZXh0ZW5zaW9uUm93OiBudWxsLFxuICAgICRhdWRpb01lc3NhZ2VSb3c6IG51bGwsXG5cbiAgICAvLyBDYWxlbmRhciB0YWIgZWxlbWVudHNcbiAgICAkY2FsZW5kYXJUYWI6IG51bGwsXG4gICAgJG1haW5UYWI6IG51bGwsXG5cbiAgICAvLyBEYXRlL3RpbWUgY2FsZW5kYXIgZWxlbWVudHNcbiAgICAkcmFuZ2VEYXlzU3RhcnQ6IG51bGwsXG4gICAgJHJhbmdlRGF5c0VuZDogbnVsbCxcbiAgICAkcmFuZ2VUaW1lU3RhcnQ6IG51bGwsXG4gICAgJHJhbmdlVGltZUVuZDogbnVsbCxcblxuICAgIC8vIEVyYXNlIGJ1dHRvbnNcbiAgICAkZXJhc2VEYXRlc0J0bjogbnVsbCxcbiAgICAkZXJhc2VXZWVrZGF5c0J0bjogbnVsbCxcbiAgICAkZXJhc2VUaW1lcGVyaW9kQnRuOiBudWxsLFxuXG4gICAgLy8gRXJyb3IgbWVzc2FnZSBlbGVtZW50XG4gICAgJGVycm9yTWVzc2FnZTogbnVsbCxcbiAgICBcbiAgICAvLyBBdWRpbyBtZXNzYWdlIElEIGZvciBzb3VuZCBmaWxlIHNlbGVjdG9yXG4gICAgYXVkaW9NZXNzYWdlSWQ6ICdhdWRpb19tZXNzYWdlX2lkJyxcblxuICAgIC8qKlxuICAgICAqIEFkZGl0aW9uYWwgdGltZSBpbnRlcnZhbCB2YWxpZGF0aW9uIHJ1bGVzXG4gICAgICogQHR5cGUge2FycmF5fVxuICAgICAqL1xuICAgIGFkZGl0aW9uYWxUaW1lSW50ZXJ2YWxSdWxlczogW3tcbiAgICAgICAgdHlwZTogJ3JlZ0V4cCcsXG4gICAgICAgIHZhbHVlOiAvXihbMDFdP1swLTldfDJbMC0zXSk6KFswLTVdP1swLTldKSQvLFxuICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS50Zl9WYWxpZGF0ZUNoZWNrVGltZUludGVydmFsLFxuICAgIH1dLFxuICAgIFxuICAgIC8qKlxuICAgICAqIFZhbGlkYXRpb24gcnVsZXMgZm9yIHRoZSBmb3JtXG4gICAgICogQHR5cGUge29iamVjdH1cbiAgICAgKi9cbiAgICB2YWxpZGF0ZVJ1bGVzOiB7XG4gICAgICAgIGV4dGVuc2lvbjoge1xuICAgICAgICAgICAgaWRlbnRpZmllcjogJ2V4dGVuc2lvbicsXG4gICAgICAgICAgICBydWxlczogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2N1c3RvbU5vdEVtcHR5SWZBY3Rpb25SdWxlW2V4dGVuc2lvbl0nLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS50Zl9WYWxpZGF0ZUV4dGVuc2lvbkVtcHR5XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXVxuICAgICAgICB9LFxuICAgICAgICBhdWRpb19tZXNzYWdlX2lkOiB7XG4gICAgICAgICAgICBpZGVudGlmaWVyOiAnYXVkaW9fbWVzc2FnZV9pZCcsXG4gICAgICAgICAgICBydWxlczogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2N1c3RvbU5vdEVtcHR5SWZBY3Rpb25SdWxlW3BsYXltZXNzYWdlXScsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLnRmX1ZhbGlkYXRlQXVkaW9NZXNzYWdlRW1wdHlcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdXG4gICAgICAgIH0sXG4gICAgICAgIGNhbFVybDoge1xuICAgICAgICAgICAgaWRlbnRpZmllcjogJ2NhbFVybCcsXG4gICAgICAgICAgICBydWxlczogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2N1c3RvbU5vdEVtcHR5SWZDYWxUeXBlJyxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUudGZfVmFsaWRhdGVDYWxVcmlcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdXG4gICAgICAgIH0sXG4gICAgICAgIHRpbWVmcm9tOiB7XG4gICAgICAgICAgICBvcHRpb25hbDogdHJ1ZSxcbiAgICAgICAgICAgIGlkZW50aWZpZXI6ICd0aW1lX2Zyb20nLFxuICAgICAgICAgICAgcnVsZXM6IFt7XG4gICAgICAgICAgICAgICAgdHlwZTogJ3JlZ0V4cCcsXG4gICAgICAgICAgICAgICAgdmFsdWU6IC9eKFswMV0/WzAtOV18MlswLTNdKTooWzAtNV0/WzAtOV0pJC8sXG4gICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUudGZfVmFsaWRhdGVDaGVja1RpbWVJbnRlcnZhbCxcbiAgICAgICAgICAgIH1dXG4gICAgICAgIH0sXG4gICAgICAgIHRpbWV0bzoge1xuICAgICAgICAgICAgaWRlbnRpZmllcjogJ3RpbWVfdG8nLFxuICAgICAgICAgICAgb3B0aW9uYWw6IHRydWUsXG4gICAgICAgICAgICBydWxlczogW3tcbiAgICAgICAgICAgICAgICB0eXBlOiAncmVnRXhwJyxcbiAgICAgICAgICAgICAgICB2YWx1ZTogL14oWzAxXT9bMC05XXwyWzAtM10pOihbMC01XT9bMC05XSkkLyxcbiAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS50Zl9WYWxpZGF0ZUNoZWNrVGltZUludGVydmFsLFxuICAgICAgICAgICAgfV1cbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHRoZSBtb2R1bGVcbiAgICAgKi9cbiAgICBpbml0aWFsaXplKCkge1xuICAgICAgICAvLyBSZXNvbHZlIGpRdWVyeSB3cmFwcGVycyBoZXJlIOKAlCBhdCBtb2R1bGUtbG9hZCB0aW1lIGpRdWVyeSBtYXlcbiAgICAgICAgLy8gbm90IHlldCBiZSBkZWZpbmVkIChTZW50cnkgTUlLT1BCWC1NRzkgcGF0dGVybikuXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGZvcm1PYmogPSAkKCcjc2F2ZS1vdXRvZmZ3b3JrLWZvcm0nKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kdGltZV9mcm9tID0gJCgnI3RpbWVfZnJvbScpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiR0aW1lX3RvID0gJCgnI3RpbWVfdG8nKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcnVsZXNUYWJsZSA9ICQoJyNyb3V0aW5nLXRhYmxlJyk7XG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGlkRmllbGQgPSAkKCcjaWQnKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kd2Vla2RheUZyb21GaWVsZCA9ICQoJyN3ZWVrZGF5X2Zyb20nKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kd2Vla2RheVRvRmllbGQgPSAkKCcjd2Vla2RheV90bycpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRhY3Rpb25GaWVsZCA9ICQoJyNhY3Rpb24nKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kY2FsVHlwZUZpZWxkID0gJCgnI2NhbFR5cGUnKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZXh0ZW5zaW9uRmllbGQgPSAkKCcjZXh0ZW5zaW9uJyk7XG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGFsbG93UmVzdHJpY3Rpb25GaWVsZCA9ICQoJyNhbGxvd1Jlc3RyaWN0aW9uJyk7XG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGRlc2NyaXB0aW9uRmllbGQgPSAkKCcjZGVzY3JpcHRpb24nKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kYWN0aW9uRHJvcGRvd24gPSAkKCcjYWN0aW9uLWRyb3Bkb3duJyk7XG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGNhbFR5cGVEcm9wZG93biA9ICQoJy5jYWxUeXBlLXNlbGVjdCcpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiR3ZWVrZGF5RnJvbURyb3Bkb3duID0gJCgnLndlZWtkYXktZnJvbS1zZWxlY3QnKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kd2Vla2RheVRvRHJvcGRvd24gPSAkKCcud2Vla2RheS10by1zZWxlY3QnKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kdGFiTWVudSA9ICQoJyNvdXQtdGltZS1tb2RpZnktbWVudSAuaXRlbScpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRleHRlbnNpb25Sb3cgPSAkKCcjZXh0ZW5zaW9uLXJvdycpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRhdWRpb01lc3NhZ2VSb3cgPSAkKCcjYXVkaW8tbWVzc2FnZS1yb3cnKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kY2FsZW5kYXJUYWIgPSAkKCcjY2FsbC10eXBlLWNhbGVuZGFyLXRhYicpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRtYWluVGFiID0gJCgnI2NhbGwtdHlwZS1tYWluLXRhYicpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRyYW5nZURheXNTdGFydCA9ICQoJyNyYW5nZS1kYXlzLXN0YXJ0Jyk7XG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJhbmdlRGF5c0VuZCA9ICQoJyNyYW5nZS1kYXlzLWVuZCcpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRyYW5nZVRpbWVTdGFydCA9ICQoJyNyYW5nZS10aW1lLXN0YXJ0Jyk7XG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJhbmdlVGltZUVuZCA9ICQoJyNyYW5nZS10aW1lLWVuZCcpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRlcmFzZURhdGVzQnRuID0gJCgnI2VyYXNlLWRhdGVzJyk7XG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGVyYXNlV2Vla2RheXNCdG4gPSAkKCcjZXJhc2Utd2Vla2RheXMnKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZXJhc2VUaW1lcGVyaW9kQnRuID0gJCgnI2VyYXNlLXRpbWVwZXJpb2QnKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZXJyb3JNZXNzYWdlID0gJCgnLmZvcm0gLmVycm9yLm1lc3NhZ2UnKTtcblxuICAgICAgICAvLyBTZXQgcmVjb3JkIElEIGZyb20gRE9NXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQucmVjb3JkSWQgPSBvdXRPZldvcmtUaW1lUmVjb3JkLiRpZEZpZWxkLnZhbCgpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgdGFiIHJlZmVyZW5jZXMgdGhhdCBkZXBlbmQgb24gRE9NXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJ1bGVzVGFiID0gJCgnI291dC10aW1lLW1vZGlmeS1tZW51IC5pdGVtW2RhdGEtdGFiPVwicnVsZXNcIl0nKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZ2VuZXJhbFRhYiA9ICQoJyNvdXQtdGltZS1tb2RpZnktbWVudSAuaXRlbVtkYXRhLXRhYj1cImdlbmVyYWxcIl0nKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcnVsZXNUYWJTZWdtZW50ID0gJCgnLnVpLnRhYi5zZWdtZW50W2RhdGEtdGFiPVwicnVsZXNcIl0nKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZ2VuZXJhbFRhYlNlZ21lbnQgPSAkKCcudWkudGFiLnNlZ21lbnRbZGF0YS10YWI9XCJnZW5lcmFsXCJdJyk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIHRhYnNcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kdGFiTWVudS50YWIoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgZm9ybSBzdWJtaXNzaW9uIGhhbmRsaW5nXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuaW5pdGlhbGl6ZUZvcm0oKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgY29tcG9uZW50cyB0aGF0IGRvbid0IGRlcGVuZCBvbiBkYXRhXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuaW5pdGlhbGl6ZUNhbGVuZGFycygpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLmluaXRpYWxpemVSb3V0aW5nVGFibGUoKTtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5pbml0aWFsaXplRXJhc2VycygpO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLmluaXRpYWxpemVEZXNjcmlwdGlvbkZpZWxkKCk7XG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuaW5pdGlhbGl6ZVRvb2x0aXBzKCk7XG4gICAgICAgIFxuICAgICAgICAvLyBMb2FkIGRhdGEgYW5kIGluaXRpYWxpemUgZHJvcGRvd25zXG4gICAgICAgIC8vIFRoaXMgdW5pZmllZCBhcHByb2FjaCBsb2FkcyBkZWZhdWx0cyBmb3IgbmV3IHJlY29yZHMgb3IgZXhpc3RpbmcgZGF0YVxuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLmxvYWRGb3JtRGF0YSgpO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogTG9hZCBmb3JtIGRhdGEgdmlhIFJFU1QgQVBJXG4gICAgICogVW5pZmllZCBhcHByb2FjaCBmb3IgYm90aCBuZXcgYW5kIGV4aXN0aW5nIHJlY29yZHNcbiAgICAgKi9cbiAgICBsb2FkRm9ybURhdGEoKSB7XG4gICAgICAgIC8vIFNob3cgbG9hZGluZyBzdGF0ZVxuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRmb3JtT2JqLmFkZENsYXNzKCdsb2FkaW5nJyk7XG5cbiAgICAgICAgLy8gQ2hlY2sgaWYgdGhpcyBpcyBhIGNvcHkgb3BlcmF0aW9uXG4gICAgICAgIGNvbnN0IHVybFBhcmFtcyA9IG5ldyBVUkxTZWFyY2hQYXJhbXMod2luZG93LmxvY2F0aW9uLnNlYXJjaCk7XG4gICAgICAgIGNvbnN0IGNvcHlJZCA9IHVybFBhcmFtcy5nZXQoJ2NvcHknKTtcblxuICAgICAgICBpZiAoY29weUlkKSB7XG4gICAgICAgICAgICAvLyBDb3B5IG9wZXJhdGlvbiAtIHVzZSB0aGUgbmV3IFJFU1RmdWwgY29weSBlbmRwb2ludFxuICAgICAgICAgICAgT2ZmV29ya1RpbWVzQVBJLmNhbGxDdXN0b21NZXRob2QoJ2NvcHknLCB7aWQ6IGNvcHlJZH0sIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBsb2FkaW5nIHN0YXRlXG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZm9ybU9iai5yZW1vdmVDbGFzcygnbG9hZGluZycpO1xuXG4gICAgICAgICAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFN1Y2Nlc3M6IHBvcHVsYXRlIGZvcm0gd2l0aCBjb3BpZWQgZGF0YVxuICAgICAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLnJlY29yZERhdGEgPSByZXNwb25zZS5kYXRhO1xuICAgICAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLnBvcHVsYXRlRm9ybShyZXNwb25zZS5kYXRhKTtcblxuICAgICAgICAgICAgICAgICAgICAvLyBMb2FkIHJvdXRpbmcgcnVsZXNcbiAgICAgICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5sb2FkUm91dGluZ1RhYmxlKCk7XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gTWFyayBhcyBtb2RpZmllZCB0byBlbmFibGUgc2F2ZSBidXR0b25cbiAgICAgICAgICAgICAgICAgICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgICAgICAgICAgICAgIH0sIDI1MCk7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gQVBJIGVycm9yIC0gc2hvdyBlcnJvciBtZXNzYWdlXG4gICAgICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZS5tZXNzYWdlcyAmJiByZXNwb25zZS5tZXNzYWdlcy5lcnJvcikge1xuICAgICAgICAgICAgICAgICAgICAgICAgY29uc3QgZXJyb3JNZXNzYWdlID0gcmVzcG9uc2UubWVzc2FnZXMuZXJyb3Iuam9pbignLCAnKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dFcnJvcihTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZXJyb3JNZXNzYWdlKSk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIC8vIE5vcm1hbCBsb2FkIC0gZWl0aGVyIGV4aXN0aW5nIHJlY29yZCBvciBuZXdcbiAgICAgICAgICAgIGNvbnN0IHJlY29yZElkVG9Mb2FkID0gb3V0T2ZXb3JrVGltZVJlY29yZC5yZWNvcmRJZCB8fCAnJztcblxuICAgICAgICAgICAgLy8gTG9hZCByZWNvcmQgZGF0YSB2aWEgUkVTVCBBUEkgLSBhbHdheXMgcmV0dXJucyBkYXRhICh3aXRoIGRlZmF1bHRzIGZvciBuZXcgcmVjb3JkcylcbiAgICAgICAgICAgIE9mZldvcmtUaW1lc0FQSS5nZXRSZWNvcmQocmVjb3JkSWRUb0xvYWQsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBsb2FkaW5nIHN0YXRlXG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZm9ybU9iai5yZW1vdmVDbGFzcygnbG9hZGluZycpO1xuXG4gICAgICAgICAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFN1Y2Nlc3M6IHBvcHVsYXRlIGZvcm0gd2l0aCBkYXRhIChkZWZhdWx0cyBmb3IgbmV3LCByZWFsIGRhdGEgZm9yIGV4aXN0aW5nKVxuICAgICAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLnJlY29yZERhdGEgPSByZXNwb25zZS5kYXRhO1xuICAgICAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLnBvcHVsYXRlRm9ybShyZXNwb25zZS5kYXRhKTtcblxuICAgICAgICAgICAgICAgICAgICAvLyBMb2FkIHJvdXRpbmcgcnVsZXNcbiAgICAgICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5sb2FkUm91dGluZ1RhYmxlKCk7XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gU2F2ZSBpbml0aWFsIHZhbHVlcyB0byBwcmV2ZW50IHNhdmUgYnV0dG9uIGFjdGl2YXRpb25cbiAgICAgICAgICAgICAgICAgICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgICAgICBGb3JtLnNhdmVJbml0aWFsVmFsdWVzKCk7XG4gICAgICAgICAgICAgICAgICAgICAgICBGb3JtLmNoZWNrVmFsdWVzKCk7XG4gICAgICAgICAgICAgICAgICAgIH0sIDI1MCk7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gQVBJIGVycm9yIC0gc2hvdyBlcnJvciBtZXNzYWdlXG4gICAgICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZS5tZXNzYWdlcyAmJiByZXNwb25zZS5tZXNzYWdlcy5lcnJvcikge1xuICAgICAgICAgICAgICAgICAgICAgICAgY29uc3QgZXJyb3JNZXNzYWdlID0gcmVzcG9uc2UubWVzc2FnZXMuZXJyb3Iuam9pbignLCAnKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dFcnJvcihTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZXJyb3JNZXNzYWdlKSk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBhbGwgZHJvcGRvd25zIGZvciB0aGUgZm9ybVxuICAgICAqL1xuICAgIGluaXRpYWxpemVEcm9wZG93bnMoKSB7XG4gICAgICAgIC8vIEluaXRpYWxpemUgd2Vla2RheSBkcm9wZG93bnMgd2l0aCB2YWx1ZXMgbWF0Y2hpbmcgb3JpZ2luYWwgaW1wbGVtZW50YXRpb25cbiAgICAgICAgY29uc3Qgd2Vla0RheXMgPSBbXG4gICAgICAgICAgICB7IHZhbHVlOiAnLTEnLCB0ZXh0OiAnLScgfSAvLyBEZWZhdWx0IGVtcHR5IG9wdGlvblxuICAgICAgICBdO1xuICAgICAgICBcbiAgICAgICAgLy8gQWRkIGRheXMgMS03IHVzaW5nIHRoZSBzYW1lIGxvZ2ljIGFzIG9yaWdpbmFsIGNvbnRyb2xsZXJcbiAgICAgICAgZm9yIChsZXQgaSA9IDE7IGkgPD0gNzsgaSsrKSB7XG4gICAgICAgICAgICAvLyBDcmVhdGUgZGF0ZSBmb3IgXCJTdW5kYXkgK2kgZGF5c1wiIHRvIG1hdGNoIG9yaWdpbmFsIGxvZ2ljXG4gICAgICAgICAgICBjb25zdCBkYXRlID0gbmV3IERhdGUoMjAyMCwgMCwgNSArIGkpOyAvLyBKYW4gNSwgMjAyMCB3YXMgU3VuZGF5XG4gICAgICAgICAgICBjb25zdCBkYXlOYW1lID0gZGF0ZS50b0xvY2FsZURhdGVTdHJpbmcoJ2VuJywgeyB3ZWVrZGF5OiAnc2hvcnQnIH0pO1xuICAgICAgICAgICAgLy8gVHJ5IHRvIGdldCB0cmFuc2xhdGlvbiBmb3IgdGhlIGRheSBhYmJyZXZpYXRpb25cbiAgICAgICAgICAgIGNvbnN0IHRyYW5zbGF0ZWREYXkgPSBnbG9iYWxUcmFuc2xhdGVbZGF5TmFtZV0gfHwgZGF5TmFtZTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgd2Vla0RheXMucHVzaCh7XG4gICAgICAgICAgICAgICAgbmFtZTogdHJhbnNsYXRlZERheSxcbiAgICAgICAgICAgICAgICB2YWx1ZTogaS50b1N0cmluZygpLFxuICAgICAgICAgICAgICAgIHRleHQ6IHRyYW5zbGF0ZWREYXlcbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiR3ZWVrZGF5RnJvbURyb3Bkb3duLmRyb3Bkb3duKHtcbiAgICAgICAgICAgIHZhbHVlczogd2Vla0RheXMsXG4gICAgICAgICAgICBvbkNoYW5nZTogKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kd2Vla2RheUZyb21GaWVsZC52YWwodmFsdWUpO1xuICAgICAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiR3ZWVrZGF5VG9Ecm9wZG93bi5kcm9wZG93bih7XG4gICAgICAgICAgICB2YWx1ZXM6IHdlZWtEYXlzLFxuICAgICAgICAgICAgb25DaGFuZ2U6ICh2YWx1ZSkgPT4ge1xuICAgICAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHdlZWtkYXlUb0ZpZWxkLnZhbCh2YWx1ZSk7XG4gICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgYWN0aW9uIGRyb3Bkb3duXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGFjdGlvbkRyb3Bkb3duLmRyb3Bkb3duKHtcbiAgICAgICAgICAgIG9uQ2hhbmdlOiBmdW5jdGlvbih2YWx1ZSkge1xuICAgICAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGFjdGlvbkZpZWxkLnZhbCh2YWx1ZSk7XG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5vbkFjdGlvbkNoYW5nZSgpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgY2FsZW5kYXIgdHlwZSBkcm9wZG93blxuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRjYWxUeXBlRHJvcGRvd24uZHJvcGRvd24oe1xuICAgICAgICAgICAgb25DaGFuZ2U6IGZ1bmN0aW9uKHZhbHVlKSB7XG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kY2FsVHlwZUZpZWxkLnZhbCh2YWx1ZSk7XG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5vbkNhbFR5cGVDaGFuZ2UoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBFeHRlbnNpb24gc2VsZWN0b3Igd2lsbCBiZSBpbml0aWFsaXplZCBpbiBwb3B1bGF0ZUZvcm0gd2l0aCBBUEkgZGF0YVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBzb3VuZCBmaWxlIHNlbGVjdG9yIHdpdGggQVBJIGRhdGFcbiAgICAgKiBTaW5nbGUgcG9pbnQgb2YgaW5pdGlhbGl6YXRpb24gYWZ0ZXIgcmVjZWl2aW5nIGRhdGEgZnJvbSBBUElcbiAgICAgKiBAcGFyYW0ge29iamVjdH0gZGF0YSAtIEFQSSByZXNwb25zZSBkYXRhICh3aXRoIGRlZmF1bHRzIG9yIGV4aXN0aW5nIHZhbHVlcylcbiAgICAgKi9cbiAgICBpbml0aWFsaXplU291bmRGaWxlU2VsZWN0b3IoZGF0YSkge1xuICAgICAgICAvLyBJbml0aWFsaXplIFNvdW5kRmlsZVNlbGVjdG9yIHdpdGggY29tcGxldGUgQVBJIGRhdGEgY29udGV4dFxuICAgICAgICBTb3VuZEZpbGVTZWxlY3Rvci5pbml0KG91dE9mV29ya1RpbWVSZWNvcmQuYXVkaW9NZXNzYWdlSWQsIHtcbiAgICAgICAgICAgIGNhdGVnb3J5OiAnY3VzdG9tJyxcbiAgICAgICAgICAgIGluY2x1ZGVFbXB0eTogZmFsc2UsICAvLyBPdXQgb2Ygd29yayB0aW1lIG11c3QgYWx3YXlzIGhhdmUgYSBzb3VuZCBmaWxlXG4gICAgICAgICAgICBkYXRhOiBkYXRhIC8vIFBhc3MgY29tcGxldGUgQVBJIGRhdGEgZm9yIHByb3BlciBpbml0aWFsaXphdGlvblxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIElmIGF1ZGlvX21lc3NhZ2VfaWQgZXhpc3RzLCBzZXQgdGhlIHZhbHVlIHdpdGggcmVwcmVzZW50YXRpb25cbiAgICAgICAgaWYgKGRhdGEuYXVkaW9fbWVzc2FnZV9pZCAmJiBkYXRhLmF1ZGlvX21lc3NhZ2VfaWRfcmVwcmVzZW50KSB7XG4gICAgICAgICAgICBTb3VuZEZpbGVTZWxlY3Rvci5zZXRWYWx1ZShcbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLmF1ZGlvTWVzc2FnZUlkLCBcbiAgICAgICAgICAgICAgICBkYXRhLmF1ZGlvX21lc3NhZ2VfaWQsIFxuICAgICAgICAgICAgICAgIGRhdGEuYXVkaW9fbWVzc2FnZV9pZF9yZXByZXNlbnRcbiAgICAgICAgICAgICk7XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZXh0ZW5zaW9uIHNlbGVjdG9yIHdpdGggQVBJIGRhdGFcbiAgICAgKiBTaW5nbGUgcG9pbnQgb2YgaW5pdGlhbGl6YXRpb24gYWZ0ZXIgcmVjZWl2aW5nIGRhdGEgZnJvbSBBUElcbiAgICAgKiBAcGFyYW0ge29iamVjdH0gZGF0YSAtIEFQSSByZXNwb25zZSBkYXRhICh3aXRoIGRlZmF1bHRzIG9yIGV4aXN0aW5nIHZhbHVlcylcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRXh0ZW5zaW9uU2VsZWN0b3IoZGF0YSkge1xuICAgICAgICAvLyBJbml0aWFsaXplIEV4dGVuc2lvblNlbGVjdG9yIGZvbGxvd2luZyBWNS4wIHBhdHRlcm5cbiAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuaW5pdCgnZXh0ZW5zaW9uJywge1xuICAgICAgICAgICAgdHlwZTogJ3JvdXRpbmcnLFxuICAgICAgICAgICAgaW5jbHVkZUVtcHR5OiB0cnVlLFxuICAgICAgICAgICAgZGF0YTogZGF0YVxuICAgICAgICB9KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFBvcHVsYXRlIGZvcm0gd2l0aCBkYXRhXG4gICAgICogQHBhcmFtIHtvYmplY3R9IGRhdGEgLSBSZWNvcmQgZGF0YSBmcm9tIEFQSVxuICAgICAqL1xuICAgIHBvcHVsYXRlRm9ybShkYXRhKSB7XG4gICAgICAgIC8vIENoZWNrIGlmIHRoaXMgaXMgYSBjb3B5IG9wZXJhdGlvblxuICAgICAgICBjb25zdCB1cmxQYXJhbXMgPSBuZXcgVVJMU2VhcmNoUGFyYW1zKHdpbmRvdy5sb2NhdGlvbi5zZWFyY2gpO1xuICAgICAgICBjb25zdCBpc0NvcHkgPSB1cmxQYXJhbXMuaGFzKCdjb3B5Jyk7XG4gICAgICAgIFxuICAgICAgICAvLyBGb3IgY29weSBvcGVyYXRpb24sIGNsZWFyIElEIGFuZCBwcmlvcml0eVxuICAgICAgICBpZiAoaXNDb3B5KSB7XG4gICAgICAgICAgICBkYXRhLmlkID0gJyc7XG4gICAgICAgICAgICBkYXRhLnByaW9yaXR5ID0gJyc7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIFVzZSB1bmlmaWVkIHNpbGVudCBwb3B1bGF0aW9uIGFwcHJvYWNoXG4gICAgICAgIEZvcm0ucG9wdWxhdGVGb3JtU2lsZW50bHkoe1xuICAgICAgICAgICAgaWQ6IGRhdGEuaWQsXG4gICAgICAgICAgICB1bmlxaWQ6IGRhdGEudW5pcWlkLFxuICAgICAgICAgICAgcHJpb3JpdHk6IGRhdGEucHJpb3JpdHksXG4gICAgICAgICAgICBkZXNjcmlwdGlvbjogZGF0YS5kZXNjcmlwdGlvbixcbiAgICAgICAgICAgIGNhbFR5cGU6IGRhdGEuY2FsVHlwZSxcbiAgICAgICAgICAgIHdlZWtkYXlfZnJvbTogZGF0YS53ZWVrZGF5X2Zyb20sXG4gICAgICAgICAgICB3ZWVrZGF5X3RvOiBkYXRhLndlZWtkYXlfdG8sXG4gICAgICAgICAgICB0aW1lX2Zyb206IGRhdGEudGltZV9mcm9tLFxuICAgICAgICAgICAgdGltZV90bzogZGF0YS50aW1lX3RvLFxuICAgICAgICAgICAgY2FsVXJsOiBkYXRhLmNhbFVybCxcbiAgICAgICAgICAgIGNhbFVzZXI6IGRhdGEuY2FsVXNlcixcbiAgICAgICAgICAgIGNhbFNlY3JldDogZGF0YS5jYWxTZWNyZXQsXG4gICAgICAgICAgICBhY3Rpb246IGRhdGEuYWN0aW9uLFxuICAgICAgICAgICAgZXh0ZW5zaW9uOiBkYXRhLmV4dGVuc2lvbixcbiAgICAgICAgICAgIGF1ZGlvX21lc3NhZ2VfaWQ6IGRhdGEuYXVkaW9fbWVzc2FnZV9pZCxcbiAgICAgICAgICAgIGFsbG93UmVzdHJpY3Rpb246IGRhdGEuYWxsb3dSZXN0cmljdGlvblxuICAgICAgICB9LCB7XG4gICAgICAgICAgICBhZnRlclBvcHVsYXRlOiAoZm9ybURhdGEpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBIYW5kbGUgcGFzc3dvcmQgZmllbGQgcGxhY2Vob2xkZXJcbiAgICAgICAgICAgICAgICBjb25zdCAkY2FsU2VjcmV0RmllbGQgPSAkKCcjY2FsU2VjcmV0Jyk7XG4gICAgICAgICAgICAgICAgaWYgKGRhdGEuY2FsU2VjcmV0ID09PSAnWFhYWFhYJykge1xuICAgICAgICAgICAgICAgICAgICAvLyBQYXNzd29yZCBleGlzdHMgYnV0IGlzIG1hc2tlZCwgc2hvdyBwbGFjZWhvbGRlclxuICAgICAgICAgICAgICAgICAgICAkY2FsU2VjcmV0RmllbGQuYXR0cigncGxhY2Vob2xkZXInLCBnbG9iYWxUcmFuc2xhdGUudGZfUGFzc3dvcmRNYXNrZWQpO1xuICAgICAgICAgICAgICAgICAgICAvLyBTdG9yZSBvcmlnaW5hbCBtYXNrZWQgc3RhdGUgdG8gZGV0ZWN0IGNoYW5nZXNcbiAgICAgICAgICAgICAgICAgICAgJGNhbFNlY3JldEZpZWxkLmRhdGEoJ29yaWdpbmFsTWFza2VkJywgdHJ1ZSk7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgJGNhbFNlY3JldEZpZWxkLmF0dHIoJ3BsYWNlaG9sZGVyJywgZ2xvYmFsVHJhbnNsYXRlLnRmX0VudGVyUGFzc3dvcmQpO1xuICAgICAgICAgICAgICAgICAgICAkY2FsU2VjcmV0RmllbGQuZGF0YSgnb3JpZ2luYWxNYXNrZWQnLCBmYWxzZSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIEluaXRpYWxpemUgZHJvcGRvd25zXG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5pbml0aWFsaXplRHJvcGRvd25zKCk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gSW5pdGlhbGl6ZSBzb3VuZCBmaWxlIHNlbGVjdG9yIHdpdGggQVBJIGRhdGEgKHNpbmdsZSBwb2ludCBvZiBpbml0aWFsaXphdGlvbilcbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLmluaXRpYWxpemVTb3VuZEZpbGVTZWxlY3RvcihkYXRhKTtcbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIGV4dGVuc2lvbiBzZWxlY3RvciB3aXRoIEFQSSBkYXRhXG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5pbml0aWFsaXplRXh0ZW5zaW9uU2VsZWN0b3IoZGF0YSk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gU2V0IGRyb3Bkb3duIHZhbHVlcyBhZnRlciBpbml0aWFsaXphdGlvblxuICAgICAgICAgICAgICAgIC8vIFNldCBhY3Rpb24gZHJvcGRvd25cbiAgICAgICAgICAgICAgICBpZiAoZGF0YS5hY3Rpb24pIHtcbiAgICAgICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kYWN0aW9uRHJvcGRvd24uZHJvcGRvd24oJ3NldCBzZWxlY3RlZCcsIGRhdGEuYWN0aW9uKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gU2V0IGNhbFR5cGUgZHJvcGRvd25cbiAgICAgICAgICAgICAgICBpZiAoZGF0YS5jYWxUeXBlKSB7XG4gICAgICAgICAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGNhbFR5cGVEcm9wZG93bi5kcm9wZG93bignc2V0IHNlbGVjdGVkJywgZGF0YS5jYWxUeXBlKTtcbiAgICAgICAgICAgICAgICAgICAgLy8gTWFudWFsbHkgc2V0IGhpZGRlbiBmaWVsZCB2YWx1ZSBzaW5jZSBvbkNoYW5nZSBkb2Vzbid0IGZpcmUgb24gcHJvZ3JhbW1hdGljIHNldFxuICAgICAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRjYWxUeXBlRmllbGQudmFsKGRhdGEuY2FsVHlwZSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIFNldCB3ZWVrZGF5IGRyb3Bkb3duc1xuICAgICAgICAgICAgICAgIGlmIChkYXRhLndlZWtkYXlfZnJvbSkge1xuICAgICAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiR3ZWVrZGF5RnJvbURyb3Bkb3duLmRyb3Bkb3duKCdzZXQgc2VsZWN0ZWQnLCBkYXRhLndlZWtkYXlfZnJvbSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIGlmIChkYXRhLndlZWtkYXlfdG8pIHtcbiAgICAgICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kd2Vla2RheVRvRHJvcGRvd24uZHJvcGRvd24oJ3NldCBzZWxlY3RlZCcsIGRhdGEud2Vla2RheV90byk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIFNldCBkYXRlcyBpZiBwcmVzZW50XG4gICAgICAgICAgICAgICAgaWYgKGRhdGEuZGF0ZV9mcm9tKSB7XG4gICAgICAgICAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuc2V0RGF0ZUZyb21WYWx1ZShkYXRhLmRhdGVfZnJvbSwgJyNyYW5nZS1kYXlzLXN0YXJ0Jyk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIGlmIChkYXRhLmRhdGVfdG8pIHtcbiAgICAgICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5zZXREYXRlRnJvbVZhbHVlKGRhdGEuZGF0ZV90bywgJyNyYW5nZS1kYXlzLWVuZCcpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBVcGRhdGUgZmllbGQgdmlzaWJpbGl0eSBiYXNlZCBvbiBhY3Rpb25cbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLm9uQWN0aW9uQ2hhbmdlKCk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gVXBkYXRlIGNhbGVuZGFyIHR5cGUgdmlzaWJpbGl0eVxuICAgICAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQub25DYWxUeXBlQ2hhbmdlKCk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gU2V0IHJ1bGVzIHRhYiB2aXNpYmlsaXR5IGJhc2VkIG9uIGFsbG93UmVzdHJpY3Rpb25cbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLnRvZ2dsZVJ1bGVzVGFiKGRhdGEuYWxsb3dSZXN0cmljdGlvbik7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gUmUtaW5pdGlhbGl6ZSBkaXJ0eSBjaGVja2luZ1xuICAgICAgICAgICAgICAgIGlmIChGb3JtLmVuYWJsZURpcnJpdHkpIHtcbiAgICAgICAgICAgICAgICAgICAgRm9ybS5pbml0aWFsaXplRGlycml0eSgpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBIYW5kbGUgYWN0aW9uIGRyb3Bkb3duIGNoYW5nZVxuICAgICAqL1xuICAgIG9uQWN0aW9uQ2hhbmdlKCkge1xuICAgICAgICBjb25zdCBhY3Rpb24gPSBvdXRPZldvcmtUaW1lUmVjb3JkLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZScsICdhY3Rpb24nKTtcbiAgICAgICAgXG4gICAgICAgIGlmIChhY3Rpb24gPT09ICdleHRlbnNpb24nKSB7XG4gICAgICAgICAgICAvLyBTaG93IGV4dGVuc2lvbiwgaGlkZSBhdWRpb1xuICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZXh0ZW5zaW9uUm93LnNob3coKTtcbiAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGF1ZGlvTWVzc2FnZVJvdy5oaWRlKCk7XG4gICAgICAgICAgICAvLyBDbGVhciBhdWRpbyBtZXNzYWdlXG4gICAgICAgICAgICBTb3VuZEZpbGVTZWxlY3Rvci5jbGVhcihvdXRPZldvcmtUaW1lUmVjb3JkLmF1ZGlvTWVzc2FnZUlkKTtcbiAgICAgICAgfSBlbHNlIGlmIChhY3Rpb24gPT09ICdwbGF5bWVzc2FnZScpIHtcbiAgICAgICAgICAgIC8vIFNob3cgYXVkaW8sIGhpZGUgZXh0ZW5zaW9uXG4gICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRleHRlbnNpb25Sb3cuaGlkZSgpO1xuICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kYXVkaW9NZXNzYWdlUm93LnNob3coKTtcbiAgICAgICAgICAgIC8vIENsZWFyIGV4dGVuc2lvbiB1c2luZyBFeHRlbnNpb25TZWxlY3RvclxuICAgICAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuY2xlYXIoJ2V4dGVuc2lvbicpO1xuICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZXh0ZW5zaW9uRmllbGQudmFsKCcnKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogSGFuZGxlIGNhbGVuZGFyIHR5cGUgY2hhbmdlXG4gICAgICovXG4gICAgb25DYWxUeXBlQ2hhbmdlKCkge1xuICAgICAgICBjb25zdCBjYWxUeXBlID0gb3V0T2ZXb3JrVGltZVJlY29yZC4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCAnY2FsVHlwZScpO1xuICAgICAgICBcbiAgICAgICAgLy8gJ3RpbWVmcmFtZScgYW5kIGVtcHR5IHN0cmluZyBtZWFuIHRpbWUtYmFzZWQgY29uZGl0aW9ucyAoc2hvdyBtYWluIHRhYilcbiAgICAgICAgaWYgKCFjYWxUeXBlIHx8IGNhbFR5cGUgPT09ICd0aW1lZnJhbWUnIHx8IGNhbFR5cGUgPT09ICcnKSB7XG4gICAgICAgICAgICAvLyBTaG93IG1haW4gdGltZS9kYXRlIGNvbmZpZ3VyYXRpb25cbiAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGNhbGVuZGFyVGFiLmhpZGUoKTtcbiAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJG1haW5UYWIuc2hvdygpO1xuICAgICAgICB9IGVsc2UgaWYgKGNhbFR5cGUgPT09ICdjYWxkYXYnIHx8IGNhbFR5cGUgPT09ICdpY2FsJykge1xuICAgICAgICAgICAgLy8gU2hvdyBjYWxlbmRhciBVUkwgY29uZmlndXJhdGlvblxuICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kY2FsZW5kYXJUYWIuc2hvdygpO1xuICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kbWFpblRhYi5oaWRlKCk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgY2FsZW5kYXJzIGZvciBkYXRlIGFuZCB0aW1lIHNlbGVjdGlvblxuICAgICAqL1xuICAgIGluaXRpYWxpemVDYWxlbmRhcnMoKSB7XG4gICAgICAgIC8vIERhdGUgcmFuZ2UgY2FsZW5kYXJzXG4gICAgICAgIC8vIFVzZSBjbGFzcyB2YXJpYWJsZXMgZm9yIGNhbGVuZGFyc1xuICAgICAgICBcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcmFuZ2VEYXlzU3RhcnQuY2FsZW5kYXIoe1xuICAgICAgICAgICAgZmlyc3REYXlPZldlZWs6IFNlbWFudGljTG9jYWxpemF0aW9uLmNhbGVuZGFyRmlyc3REYXlPZldlZWssXG4gICAgICAgICAgICB0ZXh0OiBTZW1hbnRpY0xvY2FsaXphdGlvbi5jYWxlbmRhclRleHQsXG4gICAgICAgICAgICBlbmRDYWxlbmRhcjogb3V0T2ZXb3JrVGltZVJlY29yZC4kcmFuZ2VEYXlzRW5kLFxuICAgICAgICAgICAgdHlwZTogJ2RhdGUnLFxuICAgICAgICAgICAgaW5saW5lOiBmYWxzZSxcbiAgICAgICAgICAgIG1vbnRoRmlyc3Q6IGZhbHNlLFxuICAgICAgICAgICAgcmVnRXhwOiBTZW1hbnRpY0xvY2FsaXphdGlvbi5yZWdFeHAsXG4gICAgICAgICAgICBvbkNoYW5nZTogKCkgPT4gRm9ybS5kYXRhQ2hhbmdlZCgpXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcmFuZ2VEYXlzRW5kLmNhbGVuZGFyKHtcbiAgICAgICAgICAgIGZpcnN0RGF5T2ZXZWVrOiBTZW1hbnRpY0xvY2FsaXphdGlvbi5jYWxlbmRhckZpcnN0RGF5T2ZXZWVrLFxuICAgICAgICAgICAgdGV4dDogU2VtYW50aWNMb2NhbGl6YXRpb24uY2FsZW5kYXJUZXh0LFxuICAgICAgICAgICAgc3RhcnRDYWxlbmRhcjogb3V0T2ZXb3JrVGltZVJlY29yZC4kcmFuZ2VEYXlzU3RhcnQsXG4gICAgICAgICAgICB0eXBlOiAnZGF0ZScsXG4gICAgICAgICAgICBpbmxpbmU6IGZhbHNlLFxuICAgICAgICAgICAgbW9udGhGaXJzdDogZmFsc2UsXG4gICAgICAgICAgICByZWdFeHA6IFNlbWFudGljTG9jYWxpemF0aW9uLnJlZ0V4cCxcbiAgICAgICAgICAgIG9uQ2hhbmdlOiAoKSA9PiBGb3JtLmRhdGFDaGFuZ2VkKClcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBUaW1lIHJhbmdlIGNhbGVuZGFyc1xuICAgICAgICAvLyBOb3RlOiBVbmxpa2UgZGF0ZSBjYWxlbmRhcnMsIHRpbWUgY2FsZW5kYXJzIGFyZSBOT1QgbGlua2VkIHdpdGggc3RhcnRDYWxlbmRhci9lbmRDYWxlbmRhclxuICAgICAgICAvLyBUaGlzIGFsbG93cyBzZWxlY3RpbmcgdGltZSByYW5nZXMgdGhhdCBjcm9zcyBtaWRuaWdodCAoZS5nLiwgMTg6MDAgLSAwODowMCBmb3Igb2ZmLXdvcmsgaG91cnMpXG5cbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcmFuZ2VUaW1lU3RhcnQuY2FsZW5kYXIoe1xuICAgICAgICAgICAgZmlyc3REYXlPZldlZWs6IFNlbWFudGljTG9jYWxpemF0aW9uLmNhbGVuZGFyRmlyc3REYXlPZldlZWssXG4gICAgICAgICAgICB0ZXh0OiBTZW1hbnRpY0xvY2FsaXphdGlvbi5jYWxlbmRhclRleHQsXG4gICAgICAgICAgICB0eXBlOiAndGltZScsXG4gICAgICAgICAgICBpbmxpbmU6IGZhbHNlLFxuICAgICAgICAgICAgZGlzYWJsZU1pbnV0ZTogZmFsc2UsXG4gICAgICAgICAgICBtb250aEZpcnN0OiBmYWxzZSxcbiAgICAgICAgICAgIGFtcG06IGZhbHNlLFxuICAgICAgICAgICAgcmVnRXhwOiBTZW1hbnRpY0xvY2FsaXphdGlvbi5yZWdFeHAsXG4gICAgICAgICAgICBvbkNoYW5nZTogKCkgPT4gRm9ybS5kYXRhQ2hhbmdlZCgpXG4gICAgICAgIH0pO1xuXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJhbmdlVGltZUVuZC5jYWxlbmRhcih7XG4gICAgICAgICAgICBmaXJzdERheU9mV2VlazogU2VtYW50aWNMb2NhbGl6YXRpb24uY2FsZW5kYXJGaXJzdERheU9mV2VlayxcbiAgICAgICAgICAgIHRleHQ6IFNlbWFudGljTG9jYWxpemF0aW9uLmNhbGVuZGFyVGV4dCxcbiAgICAgICAgICAgIHR5cGU6ICd0aW1lJyxcbiAgICAgICAgICAgIGlubGluZTogZmFsc2UsXG4gICAgICAgICAgICBtb250aEZpcnN0OiBmYWxzZSxcbiAgICAgICAgICAgIGFtcG06IGZhbHNlLFxuICAgICAgICAgICAgcmVnRXhwOiBTZW1hbnRpY0xvY2FsaXphdGlvbi5yZWdFeHAsXG4gICAgICAgICAgICBvbkNoYW5nZTogKCkgPT4gRm9ybS5kYXRhQ2hhbmdlZCgpXG4gICAgICAgIH0pO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSByb3V0aW5nIHRhYmxlIGFuZCBhbGxvd1Jlc3RyaWN0aW9uIGNoZWNrYm94XG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVJvdXRpbmdUYWJsZSgpIHtcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBhbGxvd1Jlc3RyaWN0aW9uIGNoZWNrYm94XG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGFsbG93UmVzdHJpY3Rpb25GaWVsZC5wYXJlbnQoKS5jaGVja2JveCh7XG4gICAgICAgICAgICBvbkNoYW5nZTogZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICAgICAgY29uc3QgaXNDaGVja2VkID0gb3V0T2ZXb3JrVGltZVJlY29yZC4kYWxsb3dSZXN0cmljdGlvbkZpZWxkLnBhcmVudCgpLmNoZWNrYm94KCdpcyBjaGVja2VkJyk7XG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC50b2dnbGVSdWxlc1RhYihpc0NoZWNrZWQpO1xuICAgICAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIGV4aXN0aW5nIGNoZWNrYm94ZXMgaW4gdGFibGVcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcnVsZXNUYWJsZS5maW5kKCcudWkuY2hlY2tib3gnKS5jaGVja2JveCh7XG4gICAgICAgICAgICBvbkNoYW5nZTogKCkgPT4gRm9ybS5kYXRhQ2hhbmdlZCgpXG4gICAgICAgIH0pO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogVG9nZ2xlIHJ1bGVzIHRhYiB2aXNpYmlsaXR5XG4gICAgICogQHBhcmFtIHtib29sZWFufSBpc0NoZWNrZWQgLSBXaGV0aGVyIHRvIHNob3cgcnVsZXMgdGFiXG4gICAgICovXG4gICAgdG9nZ2xlUnVsZXNUYWIoaXNDaGVja2VkKSB7XG4gICAgICAgIFxuICAgICAgICBpZiAoaXNDaGVja2VkKSB7XG4gICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRydWxlc1RhYi5zaG93KCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRydWxlc1RhYi5oaWRlKCk7XG4gICAgICAgICAgICAvLyBTd2l0Y2ggdG8gZ2VuZXJhbCB0YWIgaWYgcnVsZXMgdGFiIHdhcyBhY3RpdmVcbiAgICAgICAgICAgIGlmIChvdXRPZldvcmtUaW1lUmVjb3JkLiRydWxlc1RhYi5oYXNDbGFzcygnYWN0aXZlJykpIHtcbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRydWxlc1RhYi5yZW1vdmVDbGFzcygnYWN0aXZlJyk7XG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcnVsZXNUYWJTZWdtZW50LnJlbW92ZUNsYXNzKCdhY3RpdmUnKTtcbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRnZW5lcmFsVGFiLmFkZENsYXNzKCdhY3RpdmUnKTtcbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRnZW5lcmFsVGFiU2VnbWVudC5hZGRDbGFzcygnYWN0aXZlJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIExvYWQgcm91dGluZyB0YWJsZSB3aXRoIGluY29taW5nIHJvdXRlc1xuICAgICAqL1xuICAgIGxvYWRSb3V0aW5nVGFibGUoKSB7XG4gICAgICAgIC8vIENsZWFyIHRhYmxlXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJ1bGVzVGFibGUuZmluZCgndGJvZHknKS5lbXB0eSgpO1xuICAgICAgICBcbiAgICAgICAgLy8gR2V0IGFzc29jaWF0ZWQgSURzIGZyb20gcmVjb3JkIGRhdGFcbiAgICAgICAgY29uc3QgYXNzb2NpYXRlZElkcyA9IG91dE9mV29ya1RpbWVSZWNvcmQucmVjb3JkRGF0YT8uaW5jb21pbmdSb3V0ZUlkcyB8fCBbXTtcbiAgICAgICAgXG4gICAgICAgIC8vIExvYWQgYWxsIGF2YWlsYWJsZSByb3V0ZXMgZnJvbSBJbmNvbWluZ1JvdXRlc0FQSVxuICAgICAgICBJbmNvbWluZ1JvdXRlc0FQSS5nZXRMaXN0KChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAgICAgLy8gR3JvdXAgYW5kIHNvcnQgcm91dGVzXG4gICAgICAgICAgICAgICAgY29uc3QgZ3JvdXBlZFJvdXRlcyA9IG91dE9mV29ya1RpbWVSZWNvcmQuZ3JvdXBBbmRTb3J0Um91dGVzKHJlc3BvbnNlLmRhdGEpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIFJlbmRlciBncm91cGVkIHJvdXRlc1xuICAgICAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQucmVuZGVyR3JvdXBlZFJvdXRlcyhncm91cGVkUm91dGVzLCBhc3NvY2lhdGVkSWRzKTtcbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIFVJIGNvbXBvbmVudHMgd2l0aCBncm91cGVkIGNoZWNrYm94IGxvZ2ljXG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5pbml0aWFsaXplUm91dGluZ0NoZWNrYm94ZXMoKTtcbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRydWxlc1RhYmxlLmZpbmQoJ1tkYXRhLWNvbnRlbnRdJykucG9wdXAoKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC5zaG93RW1wdHlSb3V0ZXNNZXNzYWdlKCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogR3JvdXAgYW5kIHNvcnQgcm91dGVzIGJ5IHByb3ZpZGVyIGFuZCBESURcbiAgICAgKiBAcGFyYW0ge0FycmF5fSByb3V0ZXMgLSBBcnJheSBvZiByb3V0ZSBvYmplY3RzXG4gICAgICogQHJldHVybnMge09iamVjdH0gR3JvdXBlZCByb3V0ZXNcbiAgICAgKi9cbiAgICBncm91cEFuZFNvcnRSb3V0ZXMocm91dGVzKSB7XG4gICAgICAgIGNvbnN0IGdyb3VwcyA9IHt9O1xuICAgICAgICBcbiAgICAgICAgLy8gU2tpcCBkZWZhdWx0IHJvdXRlIGFuZCBncm91cCBieSBwcm92aWRlclxuICAgICAgICByb3V0ZXMuZm9yRWFjaCgocm91dGUpID0+IHtcbiAgICAgICAgICAgIGlmIChyb3V0ZS5pZCA9PT0gMSB8fCByb3V0ZS5pZCA9PT0gJzEnKSByZXR1cm47XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIGNvbnN0IHByb3ZpZGVySWQgPSByb3V0ZS5wcm92aWRlciB8fCAnbm9uZSc7XG4gICAgICAgICAgICBpZiAoIWdyb3Vwc1twcm92aWRlcklkXSkge1xuICAgICAgICAgICAgICAgIC8vIEV4dHJhY3QgcGxhaW4gdGV4dCBwcm92aWRlciBuYW1lIGZyb20gSFRNTCBpZiBuZWVkZWRcbiAgICAgICAgICAgICAgICBsZXQgcHJvdmlkZXJOYW1lID0gcm91dGUucHJvdmlkZXJpZF9yZXByZXNlbnQgfHwgZ2xvYmFsVHJhbnNsYXRlLmlyX05vQXNzaWduZWRQcm92aWRlcjtcbiAgICAgICAgICAgICAgICAvLyBSZW1vdmUgSFRNTCB0YWdzIHRvIGdldCBjbGVhbiBwcm92aWRlciBuYW1lIGZvciBkaXNwbGF5XG4gICAgICAgICAgICAgICAgY29uc3QgY2xlYW5Qcm92aWRlck5hbWUgPSBuZXcgRE9NUGFyc2VyKCkucGFyc2VGcm9tU3RyaW5nKHByb3ZpZGVyTmFtZSwgJ3RleHQvaHRtbCcpLmJvZHkudGV4dENvbnRlbnRcbiAgICAgICAgICAgICAgICAgICAgfHwgcHJvdmlkZXJOYW1lO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIGdyb3Vwc1twcm92aWRlcklkXSA9IHtcbiAgICAgICAgICAgICAgICAgICAgcHJvdmlkZXJJZDogcHJvdmlkZXJJZCwgIC8vIFN0b3JlIGFjdHVhbCBwcm92aWRlciBJRFxuICAgICAgICAgICAgICAgICAgICBwcm92aWRlck5hbWU6IGNsZWFuUHJvdmlkZXJOYW1lLCAgLy8gQ2xlYW4gbmFtZSBmb3IgZGlzcGxheVxuICAgICAgICAgICAgICAgICAgICBwcm92aWRlck5hbWVIdG1sOiBTZWN1cml0eVV0aWxzLnNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKHByb3ZpZGVyTmFtZSksXG4gICAgICAgICAgICAgICAgICAgIHByb3ZpZGVyRGlzYWJsZWQ6IHJvdXRlLnByb3ZpZGVyRGlzYWJsZWQgfHwgZmFsc2UsXG4gICAgICAgICAgICAgICAgICAgIGdlbmVyYWxSdWxlczogW10sXG4gICAgICAgICAgICAgICAgICAgIHNwZWNpZmljUnVsZXM6IHt9XG4gICAgICAgICAgICAgICAgfTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gU2VwYXJhdGUgZ2VuZXJhbCBydWxlcyAobm8gRElEKSBmcm9tIHNwZWNpZmljIHJ1bGVzICh3aXRoIERJRClcbiAgICAgICAgICAgIGlmICghcm91dGUubnVtYmVyIHx8IHJvdXRlLm51bWJlciA9PT0gJycpIHtcbiAgICAgICAgICAgICAgICBncm91cHNbcHJvdmlkZXJJZF0uZ2VuZXJhbFJ1bGVzLnB1c2gocm91dGUpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBpZiAoIWdyb3Vwc1twcm92aWRlcklkXS5zcGVjaWZpY1J1bGVzW3JvdXRlLm51bWJlcl0pIHtcbiAgICAgICAgICAgICAgICAgICAgZ3JvdXBzW3Byb3ZpZGVySWRdLnNwZWNpZmljUnVsZXNbcm91dGUubnVtYmVyXSA9IFtdO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBncm91cHNbcHJvdmlkZXJJZF0uc3BlY2lmaWNSdWxlc1tyb3V0ZS5udW1iZXJdLnB1c2gocm91dGUpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIFNvcnQgcnVsZXMgd2l0aGluIGVhY2ggZ3JvdXAgYnkgcHJpb3JpdHlcbiAgICAgICAgT2JqZWN0LmtleXMoZ3JvdXBzKS5mb3JFYWNoKHByb3ZpZGVySWQgPT4ge1xuICAgICAgICAgICAgZ3JvdXBzW3Byb3ZpZGVySWRdLmdlbmVyYWxSdWxlcy5zb3J0KChhLCBiKSA9PiBhLnByaW9yaXR5IC0gYi5wcmlvcml0eSk7XG4gICAgICAgICAgICBPYmplY3Qua2V5cyhncm91cHNbcHJvdmlkZXJJZF0uc3BlY2lmaWNSdWxlcykuZm9yRWFjaChkaWQgPT4ge1xuICAgICAgICAgICAgICAgIGdyb3Vwc1twcm92aWRlcklkXS5zcGVjaWZpY1J1bGVzW2RpZF0uc29ydCgoYSwgYikgPT4gYS5wcmlvcml0eSAtIGIucHJpb3JpdHkpO1xuICAgICAgICAgICAgfSk7XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGdyb3VwcztcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFJlbmRlciBncm91cGVkIHJvdXRlcyBpbiB0aGUgdGFibGVcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gZ3JvdXBlZFJvdXRlcyAtIEdyb3VwZWQgcm91dGVzIG9iamVjdFxuICAgICAqIEBwYXJhbSB7QXJyYXl9IGFzc29jaWF0ZWRJZHMgLSBBcnJheSBvZiBhc3NvY2lhdGVkIHJvdXRlIElEc1xuICAgICAqL1xuICAgIHJlbmRlckdyb3VwZWRSb3V0ZXMoZ3JvdXBlZFJvdXRlcywgYXNzb2NpYXRlZElkcykge1xuICAgICAgICBjb25zdCB0Ym9keSA9IG91dE9mV29ya1RpbWVSZWNvcmQuJHJ1bGVzVGFibGUuZmluZCgndGJvZHknKTtcbiAgICAgICAgbGV0IGlzRmlyc3RHcm91cCA9IHRydWU7XG4gICAgICAgIFxuICAgICAgICBPYmplY3Qua2V5cyhncm91cGVkUm91dGVzKS5mb3JFYWNoKHByb3ZpZGVySWQgPT4ge1xuICAgICAgICAgICAgY29uc3QgZ3JvdXAgPSBncm91cGVkUm91dGVzW3Byb3ZpZGVySWRdO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBBZGQgcHJvdmlkZXIgZ3JvdXAgaGVhZGVyXG4gICAgICAgICAgICBpZiAoIWlzRmlyc3RHcm91cCkge1xuICAgICAgICAgICAgICAgIC8vIEFkZCBzZXBhcmF0b3IgYmV0d2VlbiBncm91cHNcbiAgICAgICAgICAgICAgICB0Ym9keS5hcHBlbmQoJzx0ciBjbGFzcz1cInByb3ZpZGVyLXNlcGFyYXRvclwiPjx0ZCBjb2xzcGFuPVwiM1wiPjxkaXYgY2xhc3M9XCJ1aSBkaXZpZGVyXCI+PC9kaXY+PC90ZD48L3RyPicpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaXNGaXJzdEdyb3VwID0gZmFsc2U7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIEFkZCBwcm92aWRlciBoZWFkZXIgcm93IC0gdXNlIHByb3ZpZGVyTmFtZUh0bWwgZm9yIHJpY2ggZGlzcGxheVxuICAgICAgICAgICAgdGJvZHkuYXBwZW5kKGBcbiAgICAgICAgICAgICAgICA8dHIgY2xhc3M9XCJwcm92aWRlci1oZWFkZXJcIj5cbiAgICAgICAgICAgICAgICAgICAgPHRkIGNvbHNwYW49XCIzXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgc21hbGwgaGVhZGVyXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNvbnRlbnRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgJHtncm91cC5wcm92aWRlck5hbWVIdG1sfVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAke2dyb3VwLnByb3ZpZGVyRGlzYWJsZWQgPyAnPHNwYW4gY2xhc3M9XCJ1aSBtaW5pIHJlZCBsYWJlbFwiPkRpc2FibGVkPC9zcGFuPicgOiAnJ31cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICA8L3RkPlxuICAgICAgICAgICAgICAgIDwvdHI+XG4gICAgICAgICAgICBgKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gUmVuZGVyIGdlbmVyYWwgcnVsZXMgZmlyc3RcbiAgICAgICAgICAgIGdyb3VwLmdlbmVyYWxSdWxlcy5mb3JFYWNoKChyb3V0ZSkgPT4ge1xuICAgICAgICAgICAgICAgIGNvbnN0IHJvdyA9IG91dE9mV29ya1RpbWVSZWNvcmQuY3JlYXRlUm91dGVSb3cocm91dGUsIGFzc29jaWF0ZWRJZHMsICdydWxlLWdlbmVyYWwnKTtcbiAgICAgICAgICAgICAgICB0Ym9keS5hcHBlbmQocm93KTtcbiAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBSZW5kZXIgc3BlY2lmaWMgcnVsZXMgZ3JvdXBlZCBieSBESURcbiAgICAgICAgICAgIE9iamVjdC5rZXlzKGdyb3VwLnNwZWNpZmljUnVsZXMpLnNvcnQoKS5mb3JFYWNoKGRpZCA9PiB7XG4gICAgICAgICAgICAgICAgZ3JvdXAuc3BlY2lmaWNSdWxlc1tkaWRdLmZvckVhY2goKHJvdXRlLCBpbmRleCkgPT4ge1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBpc0ZpcnN0SW5ESUQgPSBpbmRleCA9PT0gMDtcbiAgICAgICAgICAgICAgICAgICAgY29uc3Qgcm93ID0gb3V0T2ZXb3JrVGltZVJlY29yZC5jcmVhdGVSb3V0ZVJvdyhyb3V0ZSwgYXNzb2NpYXRlZElkcywgJ3J1bGUtc3BlY2lmaWMnLCBpc0ZpcnN0SW5ESUQpO1xuICAgICAgICAgICAgICAgICAgICB0Ym9keS5hcHBlbmQocm93KTtcbiAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIENyZWF0ZSBhIHNpbmdsZSByb3V0ZSByb3dcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gcm91dGUgLSBSb3V0ZSBvYmplY3RcbiAgICAgKiBAcGFyYW0ge0FycmF5fSBhc3NvY2lhdGVkSWRzIC0gQXNzb2NpYXRlZCByb3V0ZSBJRHNcbiAgICAgKiBAcGFyYW0ge1N0cmluZ30gcnVsZUNsYXNzIC0gQ1NTIGNsYXNzIGZvciB0aGUgcnVsZSB0eXBlXG4gICAgICogQHBhcmFtIHtCb29sZWFufSBzaG93RElESW5kaWNhdG9yIC0gV2hldGhlciB0byBzaG93IERJRCBpbmRpY2F0b3JcbiAgICAgKiBAcmV0dXJucyB7U3RyaW5nfSBIVE1MIHJvd1xuICAgICAqL1xuICAgIGNyZWF0ZVJvdXRlUm93KHJvdXRlLCBhc3NvY2lhdGVkSWRzLCBydWxlQ2xhc3MgPSAnJywgc2hvd0RJREluZGljYXRvciA9IGZhbHNlKSB7XG4gICAgICAgIGNvbnN0IGlzQ2hlY2tlZCA9IGFzc29jaWF0ZWRJZHMuaW5jbHVkZXMocGFyc2VJbnQocm91dGUuaWQpKTtcbiAgICAgICAgY29uc3QgcHJvdmlkZXJEaXNhYmxlZCA9IHJvdXRlLnByb3ZpZGVyRGlzYWJsZWQgPyAnZGlzYWJsZWQnIDogJyc7XG4gICAgICAgIGxldCBydWxlRGVzY3JpcHRpb24gPSBTZWN1cml0eVV0aWxzLnNhbml0aXplUnVsZURlc2NyaXB0aW9uKHJvdXRlLnJ1bGVfcmVwcmVzZW50KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEVuc3VyZSBwcm92aWRlciBJRCBpcyBjbGVhbiAobm8gSFRNTClcbiAgICAgICAgY29uc3QgcHJvdmlkZXJJZCA9IHJvdXRlLnByb3ZpZGVyIHx8ICcnO1xuICAgICAgICBcbiAgICAgICAgLy8gQWRkIHZpc3VhbCBpbmRpY2F0b3JzIGZvciBydWxlIHR5cGVcbiAgICAgICAgaWYgKHJ1bGVDbGFzcyA9PT0gJ3J1bGUtc3BlY2lmaWMnKSB7XG4gICAgICAgICAgICAvLyBBZGQgaW5kZW50IGFuZCBhcnJvdyBmb3Igc3BlY2lmaWMgcnVsZXNcbiAgICAgICAgICAgIHJ1bGVEZXNjcmlwdGlvbiA9IGA8c3BhbiBjbGFzcz1cInJ1bGUtaW5kZW50XCI+4oazPC9zcGFuPiAke3J1bGVEZXNjcmlwdGlvbn1gO1xuICAgICAgICB9IGVsc2UgaWYgKHJ1bGVDbGFzcyA9PT0gJ3J1bGUtZ2VuZXJhbCcpIHtcbiAgICAgICAgICAgIC8vIEFkZCBpY29uIGZvciBnZW5lcmFsIHJ1bGVzXG4gICAgICAgICAgICBydWxlRGVzY3JpcHRpb24gPSBgPGkgY2xhc3M9XCJyYW5kb20gaWNvblwiPjwvaT4gJHtydWxlRGVzY3JpcHRpb259YDtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgY29uc3Qgbm90ZURpc3BsYXkgPSByb3V0ZS5ub3RlICYmIHJvdXRlLm5vdGUubGVuZ3RoID4gMjAgPyBcbiAgICAgICAgICAgIGA8ZGl2IGNsYXNzPVwidWkgYmFzaWMgaWNvbiBidXR0b25cIiBkYXRhLWNvbnRlbnQ9XCIke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChyb3V0ZS5ub3RlKX1cIiBkYXRhLXZhcmlhdGlvbj1cIndpZGVcIiBkYXRhLXBvc2l0aW9uPVwidG9wIHJpZ2h0XCI+XG4gICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJmaWxlIHRleHQgaWNvblwiPjwvaT5cbiAgICAgICAgICAgIDwvZGl2PmAgOiBcbiAgICAgICAgICAgIFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChyb3V0ZS5ub3RlIHx8ICcnKTtcbiAgICAgICAgXG4gICAgICAgIGNvbnN0IHNhZmVQcm92aWRlcklkID0gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKHByb3ZpZGVySWQpO1xuICAgICAgICBjb25zdCBzYWZlRGlkID0gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKHJvdXRlLm51bWJlciB8fCAnJyk7XG4gICAgICAgIFxuICAgICAgICByZXR1cm4gYFxuICAgICAgICAgICAgPHRyIGNsYXNzPVwicnVsZS1yb3cgJHtydWxlQ2xhc3N9XCIgaWQ9XCIke3JvdXRlLmlkfVwiIFxuICAgICAgICAgICAgICAgIGRhdGEtcHJvdmlkZXI9XCIke3NhZmVQcm92aWRlcklkfVwiIFxuICAgICAgICAgICAgICAgIGRhdGEtZGlkPVwiJHtzYWZlRGlkfVwiPlxuICAgICAgICAgICAgICAgIDx0ZCBjbGFzcz1cImNvbGxhcHNpbmdcIj5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIGZpdHRlZCB0b2dnbGUgY2hlY2tib3hcIiBcbiAgICAgICAgICAgICAgICAgICAgICAgICBkYXRhLWRpZD1cIiR7c2FmZURpZH1cIiBcbiAgICAgICAgICAgICAgICAgICAgICAgICBkYXRhLXByb3ZpZGVyPVwiJHtzYWZlUHJvdmlkZXJJZH1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwiY2hlY2tib3hcIiAke2lzQ2hlY2tlZCA/ICdjaGVja2VkJyA6ICcnfSBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBuYW1lPVwicm91dGUtJHtyb3V0ZS5pZH1cIiBkYXRhLXZhbHVlPVwiJHtyb3V0ZS5pZH1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxsYWJlbD48L2xhYmVsPlxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICA8L3RkPlxuICAgICAgICAgICAgICAgIDx0ZCBjbGFzcz1cIiR7cHJvdmlkZXJEaXNhYmxlZH1cIj5cbiAgICAgICAgICAgICAgICAgICAgJHtydWxlRGVzY3JpcHRpb24gfHwgJzxzcGFuIGNsYXNzPVwidGV4dC1tdXRlZFwiPk5vIGRlc2NyaXB0aW9uPC9zcGFuPid9XG4gICAgICAgICAgICAgICAgPC90ZD5cbiAgICAgICAgICAgICAgICA8dGQgY2xhc3M9XCJoaWRlLW9uLW1vYmlsZVwiPlxuICAgICAgICAgICAgICAgICAgICAke25vdGVEaXNwbGF5fVxuICAgICAgICAgICAgICAgIDwvdGQ+XG4gICAgICAgICAgICA8L3RyPlxuICAgICAgICBgO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogU2hvdyBlbXB0eSByb3V0ZXMgbWVzc2FnZSBpbiB0YWJsZVxuICAgICAqL1xuICAgIHNob3dFbXB0eVJvdXRlc01lc3NhZ2UoKSB7XG4gICAgICAgIGNvbnN0IGVtcHR5Um93ID0gYFxuICAgICAgICAgICAgPHRyPlxuICAgICAgICAgICAgICAgIDx0ZCBjb2xzcGFuPVwiM1wiIGNsYXNzPVwiY2VudGVyIGFsaWduZWRcIj5cbiAgICAgICAgICAgICAgICAgICAgJHtnbG9iYWxUcmFuc2xhdGUuaXJfTm9JbmNvbWluZ1JvdXRlc31cbiAgICAgICAgICAgICAgICA8L3RkPlxuICAgICAgICAgICAgPC90cj5cbiAgICAgICAgYDtcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcnVsZXNUYWJsZS5maW5kKCd0Ym9keScpLmFwcGVuZChlbXB0eVJvdyk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHJvdXRpbmcgY2hlY2tib3hlcyB3aXRoIGdyb3VwZWQgbG9naWNcbiAgICAgKiBXaGVuIGNoZWNraW5nL3VuY2hlY2tpbmcgcnVsZXMgd2l0aCBzYW1lIHByb3ZpZGVyIGFuZCBESURcbiAgICAgKi9cbiAgICBpbml0aWFsaXplUm91dGluZ0NoZWNrYm94ZXMoKSB7XG4gICAgICAgIFxuICAgICAgICAvLyBBZGQgaG92ZXIgZWZmZWN0IHRvIGhpZ2hsaWdodCByZWxhdGVkIHJ1bGVzXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJ1bGVzVGFibGUuZmluZCgnLnJ1bGUtcm93JykuaG92ZXIoXG4gICAgICAgICAgICBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgICAgICBjb25zdCAkcm93ID0gJCh0aGlzKTtcbiAgICAgICAgICAgICAgICBjb25zdCBwcm92aWRlciA9ICRyb3cuYXR0cignZGF0YS1wcm92aWRlcicpO1xuICAgICAgICAgICAgICAgIGNvbnN0IGRpZCA9ICRyb3cuYXR0cignZGF0YS1kaWQnKTtcbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBSZW1vdmUgcHJldmlvdXMgaGlnaGxpZ2h0c1xuICAgICAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJ1bGVzVGFibGUuZmluZCgnLnJ1bGUtcm93JykucmVtb3ZlQ2xhc3MoJ3JlbGF0ZWQtaGlnaGxpZ2h0Jyk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgaWYgKHByb3ZpZGVyICYmIHByb3ZpZGVyICE9PSAnbm9uZScpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gSGlnaGxpZ2h0IGFsbCBydWxlcyB3aXRoIHNhbWUgcHJvdmlkZXJcbiAgICAgICAgICAgICAgICAgICAgbGV0IHNlbGVjdG9yID0gYC5ydWxlLXJvd1tkYXRhLXByb3ZpZGVyPVwiJHtwcm92aWRlcn1cIl1gO1xuICAgICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgICAgaWYgKGRpZCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgLy8gSWYgaG92ZXJpbmcgb24gc3BlY2lmaWMgRElEIHJ1bGUsIGhpZ2hsaWdodCBhbGwgd2l0aCBzYW1lIERJRFxuICAgICAgICAgICAgICAgICAgICAgICAgc2VsZWN0b3IgKz0gYFtkYXRhLWRpZD1cIiR7ZGlkfVwiXWA7XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBJZiBob3ZlcmluZyBvbiBnZW5lcmFsIHJ1bGUsIGhpZ2hsaWdodCBhbGwgZ2VuZXJhbCBydWxlcyBmb3IgdGhpcyBwcm92aWRlclxuICAgICAgICAgICAgICAgICAgICAgICAgc2VsZWN0b3IgKz0gJ1tkYXRhLWRpZD1cIlwiXSc7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0ICRyZWxhdGVkUm93cyA9IG91dE9mV29ya1RpbWVSZWNvcmQuJHJ1bGVzVGFibGUuZmluZChzZWxlY3Rvcik7XG4gICAgICAgICAgICAgICAgICAgICRyZWxhdGVkUm93cy5hZGRDbGFzcygncmVsYXRlZC1oaWdobGlnaHQnKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICAgICAgLy8gUmVtb3ZlIGhpZ2hsaWdodHMgb24gbW91c2UgbGVhdmVcbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRydWxlc1RhYmxlLmZpbmQoJy5ydWxlLXJvdycpLnJlbW92ZUNsYXNzKCdyZWxhdGVkLWhpZ2hsaWdodCcpO1xuICAgICAgICAgICAgfVxuICAgICAgICApO1xuICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBjaGVja2JveCBiZWhhdmlvciB3aXRoIHRvb2x0aXBzXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJ1bGVzVGFibGUuZmluZCgnLnVpLmNoZWNrYm94JykuZWFjaChmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIGNvbnN0ICRjaGVja2JveCA9ICQodGhpcyk7XG4gICAgICAgICAgICBjb25zdCBkaWQgPSAkY2hlY2tib3guYXR0cignZGF0YS1kaWQnKTtcbiAgICAgICAgICAgIGNvbnN0IHByb3ZpZGVyID0gJGNoZWNrYm94LmF0dHIoJ2RhdGEtcHJvdmlkZXInKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gQWRkIHRvb2x0aXAgdG8gZXhwbGFpbiBncm91cGluZ1xuICAgICAgICAgICAgaWYgKHByb3ZpZGVyICYmIHByb3ZpZGVyICE9PSAnbm9uZScpIHtcbiAgICAgICAgICAgICAgICBsZXQgdG9vbHRpcFRleHQgPSAnJztcbiAgICAgICAgICAgICAgICBpZiAoZGlkKSB7XG4gICAgICAgICAgICAgICAgICAgIHRvb2x0aXBUZXh0ID0gZ2xvYmFsVHJhbnNsYXRlLnRmX1Rvb2x0aXBTcGVjaWZpY1J1bGU7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgdG9vbHRpcFRleHQgPSBnbG9iYWxUcmFuc2xhdGUudGZfVG9vbHRpcEdlbmVyYWxSdWxlO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAkY2hlY2tib3guYXR0cignZGF0YS1jb250ZW50JywgdG9vbHRpcFRleHQpO1xuICAgICAgICAgICAgICAgICRjaGVja2JveC5hdHRyKCdkYXRhLXZhcmlhdGlvbicsICd0aW55Jyk7XG4gICAgICAgICAgICAgICAgJGNoZWNrYm94LnBvcHVwKCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBjaGVja2JveCBjaGFuZ2UgYmVoYXZpb3JcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcnVsZXNUYWJsZS5maW5kKCcudWkuY2hlY2tib3gnKS5jaGVja2JveCh7XG4gICAgICAgICAgICBvbkNoYW5nZTogZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICAgICAgY29uc3QgJGNoZWNrYm94ID0gJCh0aGlzKS5wYXJlbnQoKTtcbiAgICAgICAgICAgICAgICBjb25zdCBpc0NoZWNrZWQgPSAkY2hlY2tib3guY2hlY2tib3goJ2lzIGNoZWNrZWQnKTtcbiAgICAgICAgICAgICAgICBjb25zdCBkaWQgPSAkY2hlY2tib3guYXR0cignZGF0YS1kaWQnKTtcbiAgICAgICAgICAgICAgICBjb25zdCBwcm92aWRlciA9ICRjaGVja2JveC5hdHRyKCdkYXRhLXByb3ZpZGVyJyk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gU2tpcCBzeW5jaHJvbml6YXRpb24gZm9yICdub25lJyBwcm92aWRlciAoZGlyZWN0IGNhbGxzKVxuICAgICAgICAgICAgICAgIGlmICghcHJvdmlkZXIgfHwgcHJvdmlkZXIgPT09ICdub25lJykge1xuICAgICAgICAgICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gSWYgd2UgaGF2ZSBncm91cGVkIGxvZ2ljIHJlcXVpcmVtZW50c1xuICAgICAgICAgICAgICAgIGlmIChwcm92aWRlcikge1xuICAgICAgICAgICAgICAgICAgICBsZXQgc2VsZWN0b3IgPSBgI3JvdXRpbmctdGFibGUgLnVpLmNoZWNrYm94W2RhdGEtcHJvdmlkZXI9XCIke3Byb3ZpZGVyfVwiXWA7XG4gICAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgICAgICBpZiAoZGlkICYmIGRpZCAhPT0gJycpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8vIFJ1bGUgd2l0aCBzcGVjaWZpYyBESURcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChpc0NoZWNrZWQpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAvLyBXaGVuIGNoZWNraW5nIGEgcnVsZSB3aXRoIERJRCwgY2hlY2sgYWxsIHJ1bGVzIHdpdGggc2FtZSBwcm92aWRlciBhbmQgRElEXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgY29uc3Qgc2VsZWN0b3JXaXRoRElEID0gYCR7c2VsZWN0b3J9W2RhdGEtZGlkPVwiJHtkaWR9XCJdYDtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAkKHNlbGVjdG9yV2l0aERJRCkubm90KCRjaGVja2JveCkuY2hlY2tib3goJ3NldCBjaGVja2VkJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIFdoZW4gdW5jaGVja2luZyBhIHJ1bGUgd2l0aCBESUQ6XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gMS4gVW5jaGVjayBhbGwgcnVsZXMgd2l0aCBzYW1lIERJRFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0IHNlbGVjdG9yV2l0aERJRCA9IGAke3NlbGVjdG9yfVtkYXRhLWRpZD1cIiR7ZGlkfVwiXWA7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJChzZWxlY3RvcldpdGhESUQpLm5vdCgkY2hlY2tib3gpLmNoZWNrYm94KCdzZXQgdW5jaGVja2VkJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gMi4gQWxzbyB1bmNoZWNrIGdlbmVyYWwgcnVsZXMgKHdpdGhvdXQgRElEKSBmb3Igc2FtZSBwcm92aWRlclxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0IHNlbGVjdG9yR2VuZXJhbCA9IGAke3NlbGVjdG9yfVtkYXRhLWRpZD1cIlwiXWA7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJChzZWxlY3RvckdlbmVyYWwpLmNoZWNrYm94KCdzZXQgdW5jaGVja2VkJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBHZW5lcmFsIHJ1bGUgd2l0aG91dCBESURcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmICghaXNDaGVja2VkKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gV2hlbiB1bmNoZWNraW5nIGdlbmVyYWwgcnVsZSwgb25seSB1bmNoZWNrIG90aGVyIGdlbmVyYWwgcnVsZXMgZm9yIHNhbWUgcHJvdmlkZXJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zdCBzZWxlY3RvckdlbmVyYWwgPSBgJHtzZWxlY3Rvcn1bZGF0YS1kaWQ9XCJcIl1gO1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICQoc2VsZWN0b3JHZW5lcmFsKS5ub3QoJGNoZWNrYm94KS5jaGVja2JveCgnc2V0IHVuY2hlY2tlZCcpO1xuICAgICAgICAgICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAvLyBXaGVuIGNoZWNraW5nIGdlbmVyYWwgcnVsZSwgY2hlY2sgYWxsIGdlbmVyYWwgcnVsZXMgZm9yIHNhbWUgcHJvdmlkZXJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zdCBzZWxlY3RvckdlbmVyYWwgPSBgJHtzZWxlY3Rvcn1bZGF0YS1kaWQ9XCJcIl1gO1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICQoc2VsZWN0b3JHZW5lcmFsKS5ub3QoJGNoZWNrYm94KS5jaGVja2JveCgnc2V0IGNoZWNrZWQnKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBUcmlnZ2VyIGZvcm0gY2hhbmdlXG4gICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZXJhc2UgYnV0dG9ucyBmb3IgZGF0ZS90aW1lIGZpZWxkc1xuICAgICAqL1xuICAgIGluaXRpYWxpemVFcmFzZXJzKCkge1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRlcmFzZURhdGVzQnRuLm9uKCdjbGljaycsICgpID0+IHtcbiAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJhbmdlRGF5c1N0YXJ0LmNhbGVuZGFyKCdjbGVhcicpO1xuICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kcmFuZ2VEYXlzRW5kLmNhbGVuZGFyKCdjbGVhcicpO1xuICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGVyYXNlV2Vla2RheXNCdG4ub24oJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kd2Vla2RheUZyb21Ecm9wZG93bi5kcm9wZG93bignY2xlYXInKTtcbiAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHdlZWtkYXlUb0Ryb3Bkb3duLmRyb3Bkb3duKCdjbGVhcicpO1xuICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGVyYXNlVGltZXBlcmlvZEJ0bi5vbignY2xpY2snLCAoKSA9PiB7XG4gICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRyYW5nZVRpbWVTdGFydC5jYWxlbmRhcignY2xlYXInKTtcbiAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJHJhbmdlVGltZUVuZC5jYWxlbmRhcignY2xlYXInKTtcbiAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgfSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGRlc2NyaXB0aW9uIGZpZWxkIHdpdGggYXV0by1yZXNpemVcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRGVzY3JpcHRpb25GaWVsZCgpIHtcbiAgICAgICAgLy8gQXV0by1yZXNpemUgb24gaW5wdXRcbiAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZGVzY3JpcHRpb25GaWVsZC5vbignaW5wdXQnLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIHRoaXMuc3R5bGUuaGVpZ2h0ID0gJ2F1dG8nO1xuICAgICAgICAgICAgdGhpcy5zdHlsZS5oZWlnaHQgPSAodGhpcy5zY3JvbGxIZWlnaHQpICsgJ3B4JztcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsIHJlc2l6ZVxuICAgICAgICBpZiAob3V0T2ZXb3JrVGltZVJlY29yZC4kZGVzY3JpcHRpb25GaWVsZC52YWwoKSkge1xuICAgICAgICAgICAgb3V0T2ZXb3JrVGltZVJlY29yZC4kZGVzY3JpcHRpb25GaWVsZC50cmlnZ2VyKCdpbnB1dCcpO1xuICAgICAgICB9XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBQdXQgYSBzdG9yZWQgZGF0ZSBpbnRvIGEgY2FsZW5kYXIuXG4gICAgICogRGF0ZXMgYXJlIGNhbGVuZGFyIGRheXMgb2YgdGhlIFBCWCB0aW1lem9uZSAoJ1lZWVktTU0tREQnKTsgdGhleSBhcmUgYnVpbHQgZnJvbVxuICAgICAqIGxvY2FsIGNvbXBvbmVudHMgYmVjYXVzZSBuZXcgRGF0ZSgnWVlZWS1NTS1ERCcpIHBhcnNlcyBhcyBVVEMgbWlkbmlnaHQgYW5kIHNob3dzXG4gICAgICogdGhlIHByZXZpb3VzIGRheSBpbiBicm93c2VycyB3ZXN0IG9mIFVUQy5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZGF0ZVZhbHVlIC0gRGF0ZSBpbiBZWVlZLU1NLUREIGZvcm1hdFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBzZWxlY3RvciAtIGpRdWVyeSBzZWxlY3RvclxuICAgICAqL1xuICAgIHNldERhdGVGcm9tVmFsdWUoZGF0ZVZhbHVlLCBzZWxlY3Rvcikge1xuICAgICAgICBjb25zdCBtYXRjaCA9IC9eKFxcZHs0fSktKFxcZHsyfSktKFxcZHsyfSkkLy5leGVjKFN0cmluZyhkYXRlVmFsdWUgfHwgJycpKTtcbiAgICAgICAgaWYgKCFtYXRjaCkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGRhdGUgPSBuZXcgRGF0ZShOdW1iZXIobWF0Y2hbMV0pLCBOdW1iZXIobWF0Y2hbMl0pIC0gMSwgTnVtYmVyKG1hdGNoWzNdKSk7XG4gICAgICAgICQoc2VsZWN0b3IpLmNhbGVuZGFyKCdzZXQgZGF0ZScsIGRhdGUpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBGb3JtYXQgYSBjYWxlbmRhciBkYXRlIGFzIFlZWVktTU0tREQgZnJvbSBpdHMgbG9jYWwgY29tcG9uZW50cywgc28gdGhlIHBpY2tlZCBkYXlcbiAgICAgKiBkb2VzIG5vdCBkZXBlbmQgb24gdGhlIGJyb3dzZXIgdGltZXpvbmUuXG4gICAgICogQHBhcmFtIHtEYXRlfSBkYXRlIC0gRGF0ZSBwaWNrZWQgaW4gdGhlIGNhbGVuZGFyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gRGF0ZSBpbiBZWVlZLU1NLUREIGZvcm1hdFxuICAgICAqL1xuICAgIGZvcm1hdENhbGVuZGFyRGF0ZShkYXRlKSB7XG4gICAgICAgIGNvbnN0IG1vbnRoID0gU3RyaW5nKGRhdGUuZ2V0TW9udGgoKSArIDEpLnBhZFN0YXJ0KDIsICcwJyk7XG4gICAgICAgIGNvbnN0IGRheSA9IFN0cmluZyhkYXRlLmdldERhdGUoKSkucGFkU3RhcnQoMiwgJzAnKTtcbiAgICAgICAgcmV0dXJuIGAke2RhdGUuZ2V0RnVsbFllYXIoKX0tJHttb250aH0tJHtkYXl9YDtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ3VzdG9tIGZvcm0gdmFsaWRhdGlvbiBmb3IgcGFpcmVkIGZpZWxkc1xuICAgICAqIEBwYXJhbSB7b2JqZWN0fSByZXN1bHQgLSBGb3JtIGRhdGFcbiAgICAgKiBAcmV0dXJucyB7b2JqZWN0fGJvb2xlYW59IFJlc3VsdCBvYmplY3Qgb3IgZmFsc2UgaWYgdmFsaWRhdGlvbiBmYWlsc1xuICAgICAqL1xuICAgIGN1c3RvbVZhbGlkYXRlRm9ybShyZXN1bHQpIHtcbiAgICAgICAgLy8gQ2hlY2sgZGF0ZSBmaWVsZHMgLSBib3RoIHNob3VsZCBiZSBmaWxsZWQgb3IgYm90aCBlbXB0eVxuICAgICAgICBpZiAoKHJlc3VsdC5kYXRhLmRhdGVfZnJvbSAhPT0gJycgJiYgcmVzdWx0LmRhdGEuZGF0ZV90byA9PT0gJycpIHx8XG4gICAgICAgICAgICAocmVzdWx0LmRhdGEuZGF0ZV90byAhPT0gJycgJiYgcmVzdWx0LmRhdGEuZGF0ZV9mcm9tID09PSAnJykpIHtcbiAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGVycm9yTWVzc2FnZS5odG1sKGdsb2JhbFRyYW5zbGF0ZS50Zl9WYWxpZGF0ZUNoZWNrRGF0ZUludGVydmFsKS5zaG93KCk7XG4gICAgICAgICAgICBGb3JtLiRzdWJtaXRCdXR0b24udHJhbnNpdGlvbignc2hha2UnKS5yZW1vdmVDbGFzcygnbG9hZGluZyBkaXNhYmxlZCcpO1xuICAgICAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQ2hlY2sgd2Vla2RheSBmaWVsZHMgLSBib3RoIHNob3VsZCBiZSBmaWxsZWQgb3IgYm90aCBlbXB0eVxuICAgICAgICBpZiAoKHJlc3VsdC5kYXRhLndlZWtkYXlfZnJvbSA+IDAgJiYgcmVzdWx0LmRhdGEud2Vla2RheV90byA9PT0gJy0xJykgfHxcbiAgICAgICAgICAgIChyZXN1bHQuZGF0YS53ZWVrZGF5X3RvID4gMCAmJiByZXN1bHQuZGF0YS53ZWVrZGF5X2Zyb20gPT09ICctMScpKSB7XG4gICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRlcnJvck1lc3NhZ2UuaHRtbChnbG9iYWxUcmFuc2xhdGUudGZfVmFsaWRhdGVDaGVja1dlZWtEYXlJbnRlcnZhbCkuc2hvdygpO1xuICAgICAgICAgICAgRm9ybS4kc3VibWl0QnV0dG9uLnRyYW5zaXRpb24oJ3NoYWtlJykucmVtb3ZlQ2xhc3MoJ2xvYWRpbmcgZGlzYWJsZWQnKTtcbiAgICAgICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENoZWNrIHRpbWUgZmllbGRzIC0gYm90aCBzaG91bGQgYmUgZmlsbGVkIG9yIGJvdGggZW1wdHlcbiAgICAgICAgaWYgKChyZXN1bHQuZGF0YS50aW1lX2Zyb20ubGVuZ3RoID4gMCAmJiByZXN1bHQuZGF0YS50aW1lX3RvLmxlbmd0aCA9PT0gMCkgfHxcbiAgICAgICAgICAgIChyZXN1bHQuZGF0YS50aW1lX3RvLmxlbmd0aCA+IDAgJiYgcmVzdWx0LmRhdGEudGltZV9mcm9tLmxlbmd0aCA9PT0gMCkpIHtcbiAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGVycm9yTWVzc2FnZS5odG1sKGdsb2JhbFRyYW5zbGF0ZS50Zl9WYWxpZGF0ZUNoZWNrVGltZUludGVydmFsKS5zaG93KCk7XG4gICAgICAgICAgICBGb3JtLiRzdWJtaXRCdXR0b24udHJhbnNpdGlvbignc2hha2UnKS5yZW1vdmVDbGFzcygnbG9hZGluZyBkaXNhYmxlZCcpO1xuICAgICAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBGb3IgdGltZWZyYW1lIHR5cGUsIGNoZWNrIHRoYXQgYXQgbGVhc3Qgb25lIGNvbmRpdGlvbiBpcyBzcGVjaWZpZWRcbiAgICAgICAgY29uc3QgY2FsVHlwZSA9IHJlc3VsdC5kYXRhLmNhbFR5cGUgfHwgJ3RpbWVmcmFtZSc7XG4gICAgICAgIGlmIChjYWxUeXBlID09PSAndGltZWZyYW1lJyB8fCBjYWxUeXBlID09PSAnJykge1xuICAgICAgICAgICAgY29uc3QgaGFzRGF0ZVJhbmdlID0gcmVzdWx0LmRhdGEuZGF0ZV9mcm9tICE9PSAnJyAmJiByZXN1bHQuZGF0YS5kYXRlX3RvICE9PSAnJztcbiAgICAgICAgICAgIGNvbnN0IGhhc1dlZWtkYXlSYW5nZSA9IHJlc3VsdC5kYXRhLndlZWtkYXlfZnJvbSA+IDAgJiYgcmVzdWx0LmRhdGEud2Vla2RheV90byA+IDA7XG4gICAgICAgICAgICBjb25zdCBoYXNUaW1lUmFuZ2UgPSByZXN1bHQuZGF0YS50aW1lX2Zyb20ubGVuZ3RoID4gMCAmJiByZXN1bHQuZGF0YS50aW1lX3RvLmxlbmd0aCA+IDA7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIGlmICghaGFzRGF0ZVJhbmdlICYmICFoYXNXZWVrZGF5UmFuZ2UgJiYgIWhhc1RpbWVSYW5nZSkge1xuICAgICAgICAgICAgICAgIG91dE9mV29ya1RpbWVSZWNvcmQuJGVycm9yTWVzc2FnZS5odG1sKGdsb2JhbFRyYW5zbGF0ZS50Zl9WYWxpZGF0ZU5vUnVsZXNTZWxlY3RlZCkuc2hvdygpO1xuICAgICAgICAgICAgICAgIEZvcm0uJHN1Ym1pdEJ1dHRvbi50cmFuc2l0aW9uKCdzaGFrZScpLnJlbW92ZUNsYXNzKCdsb2FkaW5nIGRpc2FibGVkJyk7XG4gICAgICAgICAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgICAgICAgfVxuICAgICAgICB9XG5cbiAgICAgICAgcmV0dXJuIHJlc3VsdDtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGJlZm9yZSBzZW5kaW5nIGZvcm1cbiAgICAgKiBAcGFyYW0ge29iamVjdH0gc2V0dGluZ3MgLSBGb3JtIHNldHRpbmdzXG4gICAgICogQHJldHVybnMge29iamVjdHxib29sZWFufSBVcGRhdGVkIHNldHRpbmdzIG9yIGZhbHNlXG4gICAgICovXG4gICAgY2JCZWZvcmVTZW5kRm9ybShzZXR0aW5ncykge1xuICAgICAgICBjb25zdCByZXN1bHQgPSBzZXR0aW5ncztcbiAgICAgICAgcmVzdWx0LmRhdGEgPSBvdXRPZldvcmtUaW1lUmVjb3JkLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZXMnKTtcbiAgICAgICAgXG4gICAgICAgIC8vIENvbnZlcnQgY2hlY2tib3ggdmFsdWVzIGZyb20gJ29uJy91bmRlZmluZWQgdG8gdHJ1ZS9mYWxzZVxuICAgICAgICAvLyBQcm9jZXNzIGFsbCByb3V0ZSBjaGVja2JveGVzXG4gICAgICAgIE9iamVjdC5rZXlzKHJlc3VsdC5kYXRhKS5mb3JFYWNoKGtleSA9PiB7XG4gICAgICAgICAgICBpZiAoa2V5LnN0YXJ0c1dpdGgoJ3JvdXRlLScpKSB7XG4gICAgICAgICAgICAgICAgcmVzdWx0LmRhdGFba2V5XSA9IHJlc3VsdC5kYXRhW2tleV0gPT09ICdvbicgfHwgcmVzdWx0LmRhdGFba2V5XSA9PT0gdHJ1ZTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBDb252ZXJ0IGFsbG93UmVzdHJpY3Rpb24gY2hlY2tib3hcbiAgICAgICAgaWYgKCdhbGxvd1Jlc3RyaWN0aW9uJyBpbiByZXN1bHQuZGF0YSkge1xuICAgICAgICAgICAgcmVzdWx0LmRhdGEuYWxsb3dSZXN0cmljdGlvbiA9IHJlc3VsdC5kYXRhLmFsbG93UmVzdHJpY3Rpb24gPT09ICdvbicgfHwgcmVzdWx0LmRhdGEuYWxsb3dSZXN0cmljdGlvbiA9PT0gdHJ1ZTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gTm90ZTogY2FsVHlwZSBjYW4gYmUgJ3RpbWVmcmFtZScsICdjYWxkYXYnLCAnaWNhbCcsIG9yIGVtcHR5IHN0cmluZ1xuICAgICAgICAvLyBCYWNrZW5kIGFjY2VwdHMgYWxsIHRoZXNlIHZhbHVlcyAoZW1wdHkgc3RyaW5nIGlzIHRyZWF0ZWQgYXMgJ3RpbWVmcmFtZScgaW4gREIpXG4gICAgICAgIC8vIE5vIGNvbnZlcnNpb24gbmVlZGVkIC0gc2VuZCB2YWx1ZSBhcy1pc1xuICAgICAgICBcbiAgICAgICAgLy8gSGFuZGxlIHdlZWtkYXkgdmFsdWVzIChtYXRjaGVzIG9sZCBjb250cm9sbGVyOiAoJGRhdGFbJG5hbWVdIDwgMSkgPyBudWxsIDogJGRhdGFbJG5hbWVdKVxuICAgICAgICBpZiAocmVzdWx0LmRhdGEud2Vla2RheV9mcm9tID09PSAnLTEnIHx8IHJlc3VsdC5kYXRhLndlZWtkYXlfZnJvbSA8IDEpIHtcbiAgICAgICAgICAgIHJlc3VsdC5kYXRhLndlZWtkYXlfZnJvbSA9ICcnO1xuICAgICAgICB9XG4gICAgICAgIGlmIChyZXN1bHQuZGF0YS53ZWVrZGF5X3RvID09PSAnLTEnIHx8IHJlc3VsdC5kYXRhLndlZWtkYXlfdG8gPCAxKSB7XG4gICAgICAgICAgICByZXN1bHQuZGF0YS53ZWVrZGF5X3RvID0gJyc7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIEhhbmRsZSBwYXNzd29yZCBmaWVsZCAtIGlmIHVzZXIgZGlkbid0IGNoYW5nZSB0aGUgbWFza2VkIHBhc3N3b3JkLCBrZWVwIGl0IGFzIGlzXG4gICAgICAgIC8vIFRoZSBiYWNrZW5kIHdpbGwgcmVjb2duaXplICdYWFhYWFgnIGFuZCB3b24ndCB1cGRhdGUgdGhlIHBhc3N3b3JkXG4gICAgICAgIC8vIElmIHVzZXIgY2xlYXJlZCB0aGUgZmllbGQgb3IgZW50ZXJlZCBuZXcgdmFsdWUsIHNlbmQgdGhhdFxuICAgICAgICBpZiAocmVzdWx0LmRhdGEuY2FsU2VjcmV0ID09PSAnWFhYWFhYJykge1xuICAgICAgICAgICAgLy8gVXNlciBkaWRuJ3QgY2hhbmdlIHRoZSBtYXNrZWQgcGFzc3dvcmQsIGJhY2tlbmQgd2lsbCBrZWVwIGV4aXN0aW5nIHZhbHVlXG4gICAgICAgIH0gZWxzZSBpZiAocmVzdWx0LmRhdGEuY2FsU2VjcmV0ID09PSAnJykge1xuICAgICAgICAgICAgLy8gVXNlciBjbGVhcmVkIHRoZSBwYXNzd29yZCBmaWVsZCwgYmFja2VuZCB3aWxsIGNsZWFyIHRoZSBwYXNzd29yZFxuICAgICAgICB9XG4gICAgICAgIC8vIE90aGVyd2lzZSBzZW5kIHRoZSBuZXcgcGFzc3dvcmQgdmFsdWUgYXMgZW50ZXJlZFxuICAgICAgICBcbiAgICAgICAgLy8gVXBkYXRlIHRpbWUgdmFsaWRhdGlvbiBydWxlcyBiYXNlZCBvbiBjYWxlbmRhciB0eXBlXG4gICAgICAgIGNvbnN0IGNhbFR5cGUgPSByZXN1bHQuZGF0YS5jYWxUeXBlIHx8ICd0aW1lZnJhbWUnO1xuICAgICAgICBpZiAoY2FsVHlwZSA9PT0gJycgfHwgY2FsVHlwZSA9PT0gJ3RpbWVmcmFtZScpIHtcbiAgICAgICAgICAgIEZvcm0udmFsaWRhdGVSdWxlcy50aW1lZnJvbS5ydWxlcyA9IG91dE9mV29ya1RpbWVSZWNvcmQuYWRkaXRpb25hbFRpbWVJbnRlcnZhbFJ1bGVzO1xuICAgICAgICAgICAgRm9ybS52YWxpZGF0ZVJ1bGVzLnRpbWV0by5ydWxlcyA9IG91dE9mV29ya1RpbWVSZWNvcmQuYWRkaXRpb25hbFRpbWVJbnRlcnZhbFJ1bGVzO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgRm9ybS52YWxpZGF0ZVJ1bGVzLnRpbWVmcm9tLnJ1bGVzID0gW107XG4gICAgICAgICAgICBGb3JtLnZhbGlkYXRlUnVsZXMudGltZXRvLnJ1bGVzID0gW107XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIFNlbmQgZGF0ZXMgYXMgY2FsZW5kYXIgZGF5cyAoWVlZWS1NTS1ERCk7IHRoZSBQQlggYXBwbGllcyB0aGVtIGluIGl0cyBvd24gdGltZXpvbmVcbiAgICAgICAgY29uc3QgZGF0ZUZyb20gPSBvdXRPZldvcmtUaW1lUmVjb3JkLiRyYW5nZURheXNTdGFydC5jYWxlbmRhcignZ2V0IGRhdGUnKTtcbiAgICAgICAgaWYgKGRhdGVGcm9tKSB7XG4gICAgICAgICAgICByZXN1bHQuZGF0YS5kYXRlX2Zyb20gPSBvdXRPZldvcmtUaW1lUmVjb3JkLmZvcm1hdENhbGVuZGFyRGF0ZShkYXRlRnJvbSk7XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCBkYXRlVG8gPSBvdXRPZldvcmtUaW1lUmVjb3JkLiRyYW5nZURheXNFbmQuY2FsZW5kYXIoJ2dldCBkYXRlJyk7XG4gICAgICAgIGlmIChkYXRlVG8pIHtcbiAgICAgICAgICAgIHJlc3VsdC5kYXRhLmRhdGVfdG8gPSBvdXRPZldvcmtUaW1lUmVjb3JkLmZvcm1hdENhbGVuZGFyRGF0ZShkYXRlVG8pO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBDb2xsZWN0IHNlbGVjdGVkIGluY29taW5nIHJvdXRlc1xuICAgICAgICBjb25zdCBzZWxlY3RlZFJvdXRlcyA9IFtdO1xuICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLiRydWxlc1RhYmxlLmZpbmQoJ2lucHV0W3R5cGU9XCJjaGVja2JveFwiXTpjaGVja2VkJykuZWFjaChmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIGNvbnN0IHJvdXRlSWQgPSAkKHRoaXMpLmF0dHIoJ2RhdGEtdmFsdWUnKTtcbiAgICAgICAgICAgIGlmIChyb3V0ZUlkKSB7XG4gICAgICAgICAgICAgICAgc2VsZWN0ZWRSb3V0ZXMucHVzaChyb3V0ZUlkKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIHJlc3VsdC5kYXRhLmluY29taW5nUm91dGVJZHMgPSBzZWxlY3RlZFJvdXRlcztcbiAgICAgICAgXG4gICAgICAgIC8vIENsZWFyIGFjdGlvbi1kZXBlbmRlbnQgZmllbGRzIGJhc2VkIG9uIHNlbGVjdGlvblxuICAgICAgICBpZiAocmVzdWx0LmRhdGEuYWN0aW9uID09PSAnZXh0ZW5zaW9uJykge1xuICAgICAgICAgICAgcmVzdWx0LmRhdGEuYXVkaW9fbWVzc2FnZV9pZCA9ICcnO1xuICAgICAgICB9IGVsc2UgaWYgKHJlc3VsdC5kYXRhLmFjdGlvbiA9PT0gJ3BsYXltZXNzYWdlJykge1xuICAgICAgICAgICAgcmVzdWx0LmRhdGEuZXh0ZW5zaW9uID0gJyc7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIFJ1biBjdXN0b20gdmFsaWRhdGlvbiBmb3IgcGFpcmVkIGZpZWxkc1xuICAgICAgICByZXR1cm4gb3V0T2ZXb3JrVGltZVJlY29yZC5jdXN0b21WYWxpZGF0ZUZvcm0ocmVzdWx0KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGFmdGVyIGZvcm0gc3VibWlzc2lvblxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSByZXNwb25zZSAtIFNlcnZlciByZXNwb25zZVxuICAgICAqL1xuICAgIGNiQWZ0ZXJTZW5kRm9ybShyZXNwb25zZSkge1xuICAgICAgICBpZiAocmVzcG9uc2UucmVzdWx0ICYmIHJlc3BvbnNlLmRhdGEgJiYgcmVzcG9uc2UuZGF0YS5pZCkge1xuICAgICAgICAgICAgLy8gVXBkYXRlIFVSTCBpZiB0aGlzIHdhcyBhIG5ldyByZWNvcmRcbiAgICAgICAgICAgIGlmICghb3V0T2ZXb3JrVGltZVJlY29yZC5yZWNvcmRJZCkge1xuICAgICAgICAgICAgICAgIGNvbnN0IG5ld1VybCA9IGAke2dsb2JhbFJvb3RVcmx9b2ZmLXdvcmstdGltZXMvbW9kaWZ5LyR7cmVzcG9uc2UuZGF0YS5pZH1gO1xuICAgICAgICAgICAgICAgIHdpbmRvdy5oaXN0b3J5LnJlcGxhY2VTdGF0ZShudWxsLCAnJywgbmV3VXJsKTtcbiAgICAgICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLnJlY29yZElkID0gcmVzcG9uc2UuZGF0YS5pZDtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gUmVsb2FkIGRhdGEgdG8gZW5zdXJlIGNvbnNpc3RlbmN5XG4gICAgICAgICAgICBvdXRPZldvcmtUaW1lUmVjb3JkLmxvYWRGb3JtRGF0YSgpO1xuICAgICAgICB9XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGZvcm0gd2l0aCBSRVNUIEFQSSBpbnRlZ3JhdGlvblxuICAgICAqL1xuICAgIGluaXRpYWxpemVGb3JtKCkge1xuICAgICAgICBGb3JtLiRmb3JtT2JqID0gb3V0T2ZXb3JrVGltZVJlY29yZC4kZm9ybU9iajtcbiAgICAgICAgRm9ybS51cmwgPSBgJHtnbG9iYWxSb290VXJsfW9mZi13b3JrLXRpbWVzL3NhdmVgO1xuICAgICAgICBGb3JtLnZhbGlkYXRlUnVsZXMgPSBvdXRPZldvcmtUaW1lUmVjb3JkLnZhbGlkYXRlUnVsZXM7XG4gICAgICAgIEZvcm0uY2JCZWZvcmVTZW5kRm9ybSA9IG91dE9mV29ya1RpbWVSZWNvcmQuY2JCZWZvcmVTZW5kRm9ybTtcbiAgICAgICAgRm9ybS5jYkFmdGVyU2VuZEZvcm0gPSBvdXRPZldvcmtUaW1lUmVjb3JkLmNiQWZ0ZXJTZW5kRm9ybTtcbiAgICAgICAgXG4gICAgICAgIC8vIFJFU1QgQVBJIGludGVncmF0aW9uXG4gICAgICAgIEZvcm0uYXBpU2V0dGluZ3MuZW5hYmxlZCA9IHRydWU7XG4gICAgICAgIEZvcm0uYXBpU2V0dGluZ3MuYXBpT2JqZWN0ID0gT2ZmV29ya1RpbWVzQVBJO1xuICAgICAgICBGb3JtLmFwaVNldHRpbmdzLnNhdmVNZXRob2QgPSAnc2F2ZVJlY29yZCc7XG4gICAgICAgIFxuICAgICAgICBGb3JtLmluaXRpYWxpemUoKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgdG9vbHRpcHMgZm9yIGZvcm0gZmllbGRzIHVzaW5nIE9mZldvcmtUaW1lc1Rvb2x0aXBNYW5hZ2VyXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVRvb2x0aXBzKCkge1xuICAgICAgICAvLyBEZWxlZ2F0ZSB0b29sdGlwIGluaXRpYWxpemF0aW9uIHRvIE9mZldvcmtUaW1lc1Rvb2x0aXBNYW5hZ2VyXG4gICAgICAgIE9mZldvcmtUaW1lc1Rvb2x0aXBNYW5hZ2VyLmluaXRpYWxpemUoKTtcbiAgICB9XG59O1xuXG4vKipcbiAqIEN1c3RvbSB2YWxpZGF0aW9uIHJ1bGUgdGhhdCBjaGVja3MgaWYgYSB2YWx1ZSBpcyBub3QgZW1wdHkgYmFzZWQgb24gYSBzcGVjaWZpYyBhY3Rpb25cbiAqIEBwYXJhbSB7c3RyaW5nfSB2YWx1ZSAtIFRoZSB2YWx1ZSB0byBiZSB2YWxpZGF0ZWRcbiAqIEBwYXJhbSB7c3RyaW5nfSBhY3Rpb24gLSBUaGUgYWN0aW9uIHRvIGNvbXBhcmUgYWdhaW5zdFxuICogQHJldHVybnMge2Jvb2xlYW59IFJldHVybnMgdHJ1ZSBpZiB2YWxpZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gKi9cbiQuZm4uZm9ybS5zZXR0aW5ncy5ydWxlcy5jdXN0b21Ob3RFbXB0eUlmQWN0aW9uUnVsZSA9IGZ1bmN0aW9uKHZhbHVlLCBhY3Rpb24pIHtcbiAgICBpZiAodmFsdWUubGVuZ3RoID09PSAwICYmIG91dE9mV29ya1RpbWVSZWNvcmQuJGFjdGlvbkZpZWxkLnZhbCgpID09PSBhY3Rpb24pIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICByZXR1cm4gdHJ1ZTtcbn07XG5cbi8qKlxuICogQ3VzdG9tIHZhbGlkYXRpb24gcnVsZSBmb3IgY2FsZW5kYXIgVVJMIGZpZWxkXG4gKiBWYWxpZGF0ZXMgVVJMIG9ubHkgd2hlbiBjYWxlbmRhciB0eXBlIGlzIG5vdCAnbm9uZScgb3IgJ3RpbWUnXG4gKi9cbiQuZm4uZm9ybS5zZXR0aW5ncy5ydWxlcy5jdXN0b21Ob3RFbXB0eUlmQ2FsVHlwZSA9IGZ1bmN0aW9uKHZhbHVlKSB7XG4gICAgY29uc3QgY2FsVHlwZSA9IG91dE9mV29ya1RpbWVSZWNvcmQuJGNhbFR5cGVGaWVsZC52YWwoKTtcbiAgICBcbiAgICAvLyBJZiBjYWxlbmRhciB0eXBlIGlzIHRpbWVmcmFtZSBvciB0aW1lLCBVUkwgaXMgbm90IHJlcXVpcmVkXG4gICAgaWYgKCFjYWxUeXBlIHx8IGNhbFR5cGUgPT09ICd0aW1lZnJhbWUnIHx8IGNhbFR5cGUgPT09ICd0aW1lJykge1xuICAgICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgXG4gICAgLy8gSWYgY2FsZW5kYXIgdHlwZSBpcyBDQUxEQVYgb3IgSUNBTCwgdmFsaWRhdGUgVVJMXG4gICAgaWYgKCF2YWx1ZSB8fCB2YWx1ZS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBcbiAgICAvLyBDaGVjayBpZiBpdCdzIGEgdmFsaWQgVVJMXG4gICAgdHJ5IHtcbiAgICAgICAgbmV3IFVSTCh2YWx1ZSk7XG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgIH0gY2F0Y2ggKF8pIHtcbiAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbn07XG5cbi8vIEluaXRpYWxpemUgd2hlbiBET00gaXMgcmVhZHlcbiQoZG9jdW1lbnQpLnJlYWR5KCgpID0+IHtcbiAgICBvdXRPZldvcmtUaW1lUmVjb3JkLmluaXRpYWxpemUoKTtcbn0pOyJdLCJtYXBwaW5ncyI6Ijs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBO0FBQ0E7QUFDQTs7QUFFQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBTUEsbUJBQW1CLEdBQUc7RUFDeEI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtFQUNJQyxRQUFRLEVBQUUsSUFOYzs7RUFReEI7QUFDSjtBQUNBO0FBQ0E7RUFDSUMsUUFBUSxFQUFFLElBWmM7RUFZUjs7RUFFaEI7QUFDSjtBQUNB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