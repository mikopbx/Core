"use strict";

function _typeof(o) { "@babel/helpers - typeof"; return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function (o) { return typeof o; } : function (o) { return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o; }, _typeof(o); }

function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }

function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }

function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }

function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == _typeof(i) ? i : i + ""; }

function _toPrimitive(t, e) { if ("object" != _typeof(t) && "function" != typeof t || !t) return t; for (var i, o, r = _toPrimitive.call, n = "undefined" != typeof Symbol && null != (i = t[Symbol.toPrimitive]), f = n ? 1 : 2; f--;) if ((n || "function" == typeof (i = "string" === e == !f ? t.valueOf : t.toString)) && ("object" != _typeof(o = n ? r.call(i, t, e || "default") : r.call(i, t)) && "function" != typeof o || !o)) return o; throw new TypeError(n ? "@@toPrimitive must return a primitive value." : "Cannot convert object to primitive value"); }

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

/* global globalRootUrl, globalTranslate, CallQueuesAPI, Extensions, Form, SoundFileSelector, UserMessage, SecurityUtils, DynamicDropdownBuilder, ExtensionSelector, CallQueueTooltipManager, FormElements */

/**
 * Modern Call Queue Form Management Module
 * 
 * Implements REST API v2 integration with hidden input pattern,
 * following MikoPBX standards for secure form handling.
 * 
 * Features:
 * - REST API integration using CallQueuesAPI
 * - Hidden input pattern for dropdown values
 * - XSS protection with SecurityUtils
 * - Drag-and-drop members table management
 * - Extension exclusion for timeout dropdown
 * - No success messages following MikoPBX patterns
 * 
 * @module callQueueModifyRest
 */
var callQueueModifyRest = {
  /**
   * Form jQuery object.
   * Resolved in initialize() — must not call $() at module-load time.
   * @type {jQuery}
   */
  $formObj: null,

  /**
   * Extension number input field
   * @type {jQuery}
   */
  $extension: null,

  /**
   * Members table for drag-and-drop management
   * @type {jQuery}
   */
  $extensionsTable: null,

  /**
   * Dropdown UI components
   * @type {jQuery}
   */
  $dropDowns: null,

  /**
   * Accordion UI components
   * @type {jQuery}
   */
  $accordions: null,

  /**
   * Checkbox UI components
   * @type {jQuery}
   */
  $checkBoxes: null,

  /**
   * Error messages container
   * @type {jQuery}
   */
  $errorMessages: null,

  /**
   * Delete row buttons
   * @type {jQuery}
   */
  $deleteRowButton: null,

  /**
   * Default extension number for availability checking
   * @type {string}
   */
  defaultExtension: '',

  /**
   * Member row selector
   * @type {string}
   */
  memberRow: '#queue-form .member-row',

  /**
   * Validation rules for form fields
   * @type {Object}
   */
  validateRules: {
    name: {
      identifier: 'name',
      rules: [{
        type: 'empty',
        prompt: globalTranslate.cq_ValidateNameEmpty
      }]
    },
    extension: {
      identifier: 'extension',
      rules: [{
        type: 'number',
        prompt: globalTranslate.cq_ValidateExtensionNumber
      }, {
        type: 'empty',
        prompt: globalTranslate.cq_ValidateExtensionEmpty
      }, {
        type: 'existRule[extension-error]',
        prompt: globalTranslate.cq_ValidateExtensionDouble
      }]
    }
  },

  /**
   * Initialize the call queue form management module
   */
  initialize: function initialize() {
    callQueueModifyRest.$formObj = $('#queue-form');
    callQueueModifyRest.$extension = $('#extension');
    callQueueModifyRest.$extensionsTable = $('#extensionsTable');
    callQueueModifyRest.$dropDowns = $('#queue-form .dropdown');
    callQueueModifyRest.$accordions = $('#queue-form .ui.accordion');
    callQueueModifyRest.$checkBoxes = $('#queue-form .checkbox');
    callQueueModifyRest.$errorMessages = $('#form-error-messages');
    callQueueModifyRest.$deleteRowButton = $('.delete-row-button'); // Initialize UI components first

    callQueueModifyRest.initializeUIComponents(); // Initialize members table with drag-and-drop

    callQueueModifyRest.initializeMembersTable(); // Set up extension availability checking

    callQueueModifyRest.initializeExtensionChecking(); // Setup auto-resize for description textarea

    callQueueModifyRest.initializeDescriptionTextarea(); // Initialize form with REST API settings (before loading data)

    callQueueModifyRest.initializeForm(); // Initialize tooltips for form fields

    callQueueModifyRest.initializeTooltips(); // Load form data via REST API (last, after all UI is initialized)

    callQueueModifyRest.loadFormData();
  },

  /**
   * Initialize basic UI components
   */
  initializeUIComponents: function initializeUIComponents() {
    // Initialize Semantic UI components
    callQueueModifyRest.$accordions.accordion();
    callQueueModifyRest.$checkBoxes.checkbox(); // Initialize basic dropdowns (non-extension ones)
    // Strategy dropdown is now initialized separately

    callQueueModifyRest.$dropDowns.not('.forwarding-select').not('.extension-select').not('#strategy-dropdown').dropdown();
  },

  /**
   * Initialize dropdowns with actual form data (called from populateForm)
   * @param {Object} data - Form data from API
   */
  initializeDropdownsWithData: function initializeDropdownsWithData(data) {
    // Strategy dropdown is server-rendered, initialize and set value from API data
    callQueueModifyRest.initializeStrategyDropdown(data); // Initialize timeout_extension dropdown with exclusion logic

    if (!$('#timeout_extension-dropdown').length) {
      ExtensionSelector.destroy('timeout_extension');
      var currentExtension = callQueueModifyRest.$formObj.form('get value', 'extension');
      var excludeExtensions = currentExtension ? [currentExtension] : [];
      ExtensionSelector.init('timeout_extension', {
        type: 'routing',
        excludeExtensions: excludeExtensions,
        includeEmpty: true,
        additionalClasses: ['forwarding-select'],
        data: data
      });
    } // Initialize redirect_to_extension_if_empty dropdown


    if (!$('#redirect_to_extension_if_empty-dropdown').length) {
      ExtensionSelector.init('redirect_to_extension_if_empty', {
        type: 'routing',
        includeEmpty: true,
        additionalClasses: ['forwarding-select'],
        data: data
      });
    }
  },

  /**
   * Initialize strategy dropdown behavior (dropdown is server-rendered)
   * @param {Object} data - Form data containing strategy value
   */
  initializeStrategyDropdown: function initializeStrategyDropdown() {
    var data = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    var $dropdown = $('#strategy-dropdown');
    if ($dropdown.length === 0) return; // Initialize with standard Fomantic UI - it's already rendered by PHP

    $dropdown.dropdown({
      onChange: function onChange(value) {
        callQueueModifyRest.updateStrategyDescription(value);
        callQueueModifyRest.refreshProgressiveTimeoutWarning();
        Form.dataChanged();
      }
    }); // Set the value if data is provided

    if (data && data.strategy) {
      $dropdown.dropdown('set selected', data.strategy);
    } // Render description for the currently selected strategy


    var initialValue = $('#strategy').val() || data && data.strategy || 'ringall';
    callQueueModifyRest.updateStrategyDescription(initialValue); // Refresh warning when timeout/seconds_to_ring fields change

    $('#seconds_to_ring_each_member, #timeout_to_redirect_to_extension').off('input.progressiveWarn change.progressiveWarn').on('input.progressiveWarn change.progressiveWarn', function () {
      return callQueueModifyRest.refreshProgressiveTimeoutWarning();
    });
    callQueueModifyRest.refreshProgressiveTimeoutWarning();
  },

  /**
   * Update the descriptive hint shown below the strategy dropdown.
   * Reads the long description from globalTranslate.cq_<strategy>.
   * @param {string} strategy - Strategy code (e.g. 'linear_progressive')
   */
  updateStrategyDescription: function updateStrategyDescription(strategy) {
    var key = "cq_".concat(strategy);
    var text = globalTranslate && globalTranslate[key] ? globalTranslate[key] : '';
    $('#strategy-description-hint .description-text').text(text);
  },

  /**
   * Show a soft, non-blocking warning when the linear_progressive strategy
   * is selected and the queue's overall timeout is shorter than the time
   * needed to ramp up to the last member
   * (seconds_to_ring_each_member × (members − 1)).
   */
  refreshProgressiveTimeoutWarning: function refreshProgressiveTimeoutWarning() {
    var $warning = $('#strategy-progressive-timeout-warning');
    if ($warning.length === 0) return;
    var strategy = $('#strategy').val();

    if (strategy !== 'linear_progressive') {
      $warning.addClass('hidden').removeClass('visible');
      return;
    }

    var memberCount = $('#extensionsTable tbody tr.member-row').length;
    var stepSeconds = parseInt($('#seconds_to_ring_each_member').val(), 10) || 0;
    var queueTimeout = parseInt($('#timeout_to_redirect_to_extension').val(), 10) || 0;

    if (memberCount < 2 || stepSeconds < 1 || queueTimeout < 1) {
      $warning.addClass('hidden').removeClass('visible');
      return;
    }

    var estimated = stepSeconds * (memberCount - 1);

    if (queueTimeout >= estimated) {
      $warning.addClass('hidden').removeClass('visible');
      return;
    }

    var tpl = globalTranslate && globalTranslate.cq_linear_progressive_timeout_warning ? globalTranslate.cq_linear_progressive_timeout_warning : '';
    var text = tpl.replace('%timeout%', queueTimeout).replace('%estimated%', estimated);
    $warning.find('.warning-text').text(text);
    $warning.removeClass('hidden').addClass('visible');
  },

  /**
   * Initialize members table with drag-and-drop functionality
   */
  initializeMembersTable: function initializeMembersTable() {
    // Initialize TableDnD for drag-and-drop (using jquery.tablednd.js)
    callQueueModifyRest.$extensionsTable.tableDnD({
      onDrop: function onDrop() {
        // Trigger form change notification
        Form.dataChanged(); // Update member priorities based on new order (for backend processing)

        callQueueModifyRest.updateMemberPriorities();
      },
      dragHandle: '.dragHandle'
    }); // Initialize extension selector for adding new members

    callQueueModifyRest.initializeExtensionSelector(); // Set up delete button handlers

    callQueueModifyRest.initializeDeleteButtons();
  },

  /**
   * Initialize extension selector dropdown for adding members
   */
  initializeExtensionSelector: function initializeExtensionSelector() {
    // Initialize member selection using ExtensionSelector
    ExtensionSelector.init('extensionselect', {
      type: 'phones',
      includeEmpty: false,
      onChange: function onChange(value, text) {
        if (value) {
          // Add selected member to table (with duplicate check)
          var added = callQueueModifyRest.addMemberToTable(value, text); // Clear dropdown selection and refresh

          $('#extensionselect-dropdown').dropdown('clear');
          callQueueModifyRest.refreshMemberSelection(); // Only trigger change if member was actually added

          if (added !== false) {
            Form.dataChanged();
          }
        }
      }
    });
  },

  /**
   * Refresh member selection dropdown to exclude already selected members
   */
  refreshMemberSelection: function refreshMemberSelection() {
    // Get currently selected members
    var selectedMembers = [];
    $(callQueueModifyRest.memberRow).each(function (index, row) {
      selectedMembers.push($(row).attr('id'));
    }); // Properly destroy existing dropdown to avoid animation errors

    var $existingDropdown = $('#extensionselect-dropdown');

    if ($existingDropdown.length > 0) {
      // Stop any ongoing animations and destroy dropdown before removal
      $existingDropdown.dropdown('destroy');
      $existingDropdown.remove();
    }

    ExtensionSelector.instances["delete"]('extensionselect'); // Clear cached instance
    // Rebuild dropdown with exclusion using ExtensionSelector

    ExtensionSelector.init('extensionselect', {
      type: 'phones',
      includeEmpty: false,
      excludeExtensions: selectedMembers,
      onChange: function onChange(value, text) {
        if (value) {
          // Add selected member to table (with duplicate check)
          var added = callQueueModifyRest.addMemberToTable(value, text); // Clear dropdown selection and refresh

          $('#extensionselect-dropdown').dropdown('clear');
          callQueueModifyRest.refreshMemberSelection(); // Only trigger change if member was actually added

          if (added !== false) {
            Form.dataChanged();
          }
        }
      }
    }); // Update table view

    callQueueModifyRest.updateMembersTableView();
  },

  /**
   * Add a member to the members table
   * @param {string} extension - Extension number
   * @param {string} callerid - Caller ID/Name or HTML representation with icons
   */
  addMemberToTable: function addMemberToTable(extension, callerid) {
    // Check if member already exists
    if ($(callQueueModifyRest.memberRow + '#' + extension).length > 0) {
      console.warn("Member ".concat(extension, " already exists in queue"));
      return false;
    } // Get the template row and clone it


    var $template = $('.member-row-template').last();
    var $newRow = $template.clone(true); // Configure the new row

    $newRow.removeClass('member-row-template').addClass('member-row').attr('id', extension).show(); // Keeps icon markup like: <i class="icons"><i class="user outline icon"></i></i>

    $newRow.find('.callerid').html(SecurityUtils.sanitizeObjectRepresentations(callerid)); // Add to table

    if ($(callQueueModifyRest.memberRow).length === 0) {
      $template.after($newRow);
    } else {
      $(callQueueModifyRest.memberRow).last().after($newRow);
    } // Update priorities (for backend processing, not displayed)


    callQueueModifyRest.updateMemberPriorities();
    return true;
  },

  /**
   * Update member priorities based on table order (for backend processing)
   */
  updateMemberPriorities: function updateMemberPriorities() {
    // Priorities are maintained for backend processing but not displayed in UI
    // The order in the table determines the priority when saving
    $(callQueueModifyRest.memberRow).each(function (index, row) {
      // Store priority as data attribute for backend processing
      $(row).attr('data-priority', index + 1);
    }); // Member count affects the linear_progressive ramp-up estimate

    callQueueModifyRest.refreshProgressiveTimeoutWarning();
  },

  /**
   * Initialize delete button handlers
   */
  initializeDeleteButtons: function initializeDeleteButtons() {
    // Use event delegation for dynamically added buttons
    callQueueModifyRest.$formObj.on('click', '.delete-row-button', function (e) {
      e.preventDefault(); // Stop any animations and remove the row

      var $row = $(e.target).closest('tr');
      $row.transition('stop').remove(); // Update priorities and view

      callQueueModifyRest.updateMemberPriorities();
      callQueueModifyRest.refreshMemberSelection();
      Form.dataChanged();
      return false;
    });
  },

  /**
   * Update members table view with placeholder if empty
   */
  updateMembersTableView: function updateMembersTableView() {
    var placeholder = "<tr class=\"placeholder-row\"><td colspan=\"3\" class=\"center aligned\">".concat(globalTranslate.cq_AddQueueMembers, "</td></tr>");

    if ($(callQueueModifyRest.memberRow).length === 0) {
      callQueueModifyRest.$extensionsTable.find('tbody .placeholder-row').remove();
      callQueueModifyRest.$extensionsTable.find('tbody').append(placeholder);
    } else {
      callQueueModifyRest.$extensionsTable.find('tbody .placeholder-row').remove();
    }
  },

  /**
   * Initialize extension availability checking
   */
  initializeExtensionChecking: function initializeExtensionChecking() {
    // Set up dynamic availability check for extension number using modern validation
    var timeoutId;
    callQueueModifyRest.$extension.on('input', function () {
      // Clear previous timeout
      if (timeoutId) {
        clearTimeout(timeoutId);
      } // Set new timeout with delay


      timeoutId = setTimeout(function () {
        var newNumber = callQueueModifyRest.$formObj.form('get value', 'extension');
        callQueueModifyRest.checkExtensionAvailability(callQueueModifyRest.defaultExtension, newNumber); // Re-initialize timeout_extension dropdown with new exclusion

        var $dropdown = $('#timeout_extension-dropdown');

        if ($dropdown.length) {
          var excludeExtensions = newNumber ? [newNumber] : [];
          var currentData = {
            timeout_extension: $('#timeout_extension').val(),
            timeout_extension_represent: $dropdown.find('.text').html()
          }; // Remove old dropdown and re-initialize

          ExtensionSelector.destroy('timeout_extension');
          $dropdown.remove();
          ExtensionSelector.init('timeout_extension', {
            type: 'routing',
            excludeExtensions: excludeExtensions,
            includeEmpty: true,
            additionalClasses: ['forwarding-select'],
            data: currentData
          });
        }
      }, 500);
    });
  },

  /**
   * Check extension availability using REST API
   * @param {string} oldNumber - Original extension number
   * @param {string} newNumber - New extension number to check
   */
  checkExtensionAvailability: function checkExtensionAvailability(oldNumber, newNumber) {
    ExtensionsAPI.checkAvailability(oldNumber, newNumber);
  },

  /**
   * Initialize description textarea with auto-resize functionality
   */
  initializeDescriptionTextarea: function initializeDescriptionTextarea() {
    // Setup auto-resize for description textarea with event handlers
    $('textarea[name="description"]').on('input paste keyup', function () {
      FormElements.optimizeTextareaSize($(this));
    });
  },

  /**
   * Load form data via REST API
   */
  loadFormData: function loadFormData() {
    var recordId = callQueueModifyRest.getRecordId();
    var urlParams = new URLSearchParams(window.location.search);
    var copyParam = urlParams.get('copy'); // Check for copy mode from URL parameter

    if (copyParam) {
      // Use the new RESTful copy method: /call-queues/{id}:copy
      CallQueuesAPI.callCustomMethod('copy', {
        id: copyParam
      }, function (response) {
        if (response.result && response.data) {
          // Mark as new record for copy
          response.data._isNew = true;
          callQueueModifyRest.populateForm(response.data); // For copies, clear the default extension for validation

          callQueueModifyRest.defaultExtension = ''; // Populate members table

          if (response.data.members) {
            callQueueModifyRest.populateMembersTable(response.data.members);
          } else {
            // Initialize empty member selection
            callQueueModifyRest.refreshMemberSelection();
          } // Mark form as changed to enable save button


          Form.dataChanged();
        } else {
          // Show error - API must work
          var errorMessage = response.messages && response.messages.error ? response.messages.error.join(', ') : 'Failed to copy queue data';
          UserMessage.showError(SecurityUtils.escapeHtml(errorMessage));
        }
      });
    } else {
      // Normal mode - load existing record or get default for new
      CallQueuesAPI.getRecord(recordId, function (response) {
        if (response.result && response.data) {
          // Mark as new record if we don't have an ID
          if (!recordId || recordId === '') {
            response.data._isNew = true;
          }

          callQueueModifyRest.populateForm(response.data); // Set default extension for availability checking

          if (!recordId) {
            // For new records, use the new extension for validation
            callQueueModifyRest.defaultExtension = '';
          } else {
            // For existing records, use their original extension
            callQueueModifyRest.defaultExtension = callQueueModifyRest.$formObj.form('get value', 'extension');
          } // Populate members table


          if (response.data.members) {
            callQueueModifyRest.populateMembersTable(response.data.members);
          } else {
            // Initialize empty member selection
            callQueueModifyRest.refreshMemberSelection();
          }
        } else {
          // Show error - API must work
          var errorMessage = response.messages && response.messages.error ? response.messages.error.join(', ') : 'Failed to load queue data';
          UserMessage.showError(SecurityUtils.escapeHtml(errorMessage));
        }
      });
    }
  },

  /**
   * Get record ID from URL
   * @returns {string} Record ID or empty string for new record
   */
  getRecordId: function getRecordId() {
    var urlParts = window.location.pathname.split('/');
    var modifyIndex = urlParts.indexOf('modify');

    if (modifyIndex !== -1 && urlParts[modifyIndex + 1]) {
      return urlParts[modifyIndex + 1];
    }

    return '';
  },

  /**
   * Populate form with data from REST API
   * @param {Object} data - Form data from API
   */
  populateForm: function populateForm(data) {
    // Prepare data for Semantic UI (exclude manually handled fields)
    var dataForSemanticUI = _objectSpread({}, data);

    var fieldsToHandleManually = ['name', 'description', 'callerid_prefix', 'strategy', 'timeout_extension', 'redirect_to_extension_if_empty', 'redirect_to_extension_if_unanswered', 'redirect_to_extension_if_repeat_exceeded'];
    fieldsToHandleManually.forEach(function (field) {
      delete dataForSemanticUI[field];
    }); // Use unified silent population approach

    Form.populateFormSilently(dataForSemanticUI, {
      beforePopulate: function beforePopulate(formData) {
        // Initialize dropdowns first with form data (only once)
        callQueueModifyRest.initializeDropdownsWithData(data);
      },
      afterPopulate: function afterPopulate(formData) {
        // Manually populate text fields directly - REST API now returns raw data
        var textFields = ['name', 'description', 'callerid_prefix'];
        textFields.forEach(function (fieldName) {
          if (data[fieldName] !== undefined) {
            var $field = $("input[name=\"".concat(fieldName, "\"], textarea[name=\"").concat(fieldName, "\"]"));

            if ($field.length) {
              // Use raw data from API - no decoding needed
              $field.val(data[fieldName]);
            }
          }
        }); // Strategy dropdown value is set in initializeStrategyDropdown
        // Handle extension-based dropdowns with representations (except timeout_extension)
        // Only populate if dropdowns exist (they were created in initializeDropdownsWithData)

        if ($('#timeout_extension-dropdown').length) {
          callQueueModifyRest.populateExtensionDropdowns(data);
        } // Handle sound file dropdowns with representations


        callQueueModifyRest.populateSoundDropdowns(data); // Update extension number in ribbon label

        if (data.extension) {
          $('#extension-display').text(data.extension);
        } // Auto-resize textarea after data is loaded


        FormElements.optimizeTextareaSize('textarea[name="description"]');
      }
    });
  },

  /**
   * Populate extension-based dropdowns using ExtensionSelector
   * @param {Object} data - Form data containing extension representations
   */
  populateExtensionDropdowns: function populateExtensionDropdowns(data) {// ExtensionSelector handles value setting automatically when initialized with data
    // No manual manipulation needed - ExtensionSelector takes care of everything
  },

  /**
   * Initialize sound file dropdowns with data
   * @param {Object} data - Form data containing sound file representations
   */
  populateSoundDropdowns: function populateSoundDropdowns(data) {
    // Initialize periodic announce sound file selector with data
    SoundFileSelector.init('periodic_announce_sound_id', {
      category: 'custom',
      includeEmpty: true,
      data: data // onChange not needed - fully automated in base class

    }); // Initialize MOH sound file selector with data

    SoundFileSelector.init('moh_sound_id', {
      category: 'moh',
      includeEmpty: true,
      data: data // onChange not needed - fully automated in base class

    });
  },

  /**
   * Populate members table with queue members
   * @param {Array} members - Array of queue members
   */
  populateMembersTable: function populateMembersTable(members) {
    // Clear existing members (except template)
    $('.member-row').remove(); // Add each member to the table

    members.forEach(function (member) {
      callQueueModifyRest.addMemberToTable(member.extension, member.represent || member.extension);
    }); // Update table view and member selection

    callQueueModifyRest.updateMembersTableView();
    callQueueModifyRest.refreshMemberSelection(); // Re-initialize dirty checking AFTER all form data is populated

    if (Form.enableDirrity) {
      Form.initializeDirrity();
    }
  },

  /**
   * Initialize form with REST API configuration
   */
  initializeForm: function initializeForm() {
    // Configure Form.js for REST API
    Form.$formObj = callQueueModifyRest.$formObj;
    Form.url = '#'; // Not used with REST API

    Form.validateRules = callQueueModifyRest.validateRules;
    Form.cbBeforeSendForm = callQueueModifyRest.cbBeforeSendForm;
    Form.cbAfterSendForm = callQueueModifyRest.cbAfterSendForm; // Configure REST API settings

    Form.apiSettings.enabled = true;
    Form.apiSettings.apiObject = CallQueuesAPI;
    Form.apiSettings.saveMethod = 'saveRecord'; // Set redirect URLs for save modes

    Form.afterSubmitIndexUrl = "".concat(globalRootUrl, "call-queues/index/");
    Form.afterSubmitModifyUrl = "".concat(globalRootUrl, "call-queues/modify/"); // Initialize form with all features

    Form.initialize();
  },

  /**
   * Initialize tooltips for form fields using CallQueueTooltipManager
   */
  initializeTooltips: function initializeTooltips() {
    // Delegate tooltip initialization to CallQueueTooltipManager
    CallQueueTooltipManager.initialize();
  },

  /**
   * Callback before form submission - prepare data for API
   * @param {Object} settings - Form submission settings
   * @returns {Object|false} Updated settings or false to prevent submission
   */
  cbBeforeSendForm: function cbBeforeSendForm(settings) {
    var result = settings; // Get form values (following IVR Menu pattern)

    result.data = callQueueModifyRest.$formObj.form('get values'); // Check if this is a new record and pass the flag to API

    var recordId = callQueueModifyRest.getRecordId();

    if (!recordId || recordId === '') {
      result.data._isNew = true;
    } // Explicitly collect checkbox values to ensure boolean true/false values are sent to API
    // This ensures unchecked checkboxes send false, not undefined


    var checkboxFields = ['recive_calls_while_on_a_call', 'announce_position', 'announce_hold_time'];
    checkboxFields.forEach(function (fieldName) {
      var $checkbox = $(".checkbox input[name=\"".concat(fieldName, "\"]"));

      if ($checkbox.length) {
        result.data[fieldName] = $checkbox.closest('.checkbox').checkbox('is checked');
      }
    }); // Collect members data with priorities (based on table order)

    var members = [];
    $(callQueueModifyRest.memberRow).each(function (index, row) {
      var extension = $(row).attr('id');

      if (extension) {
        members.push({
          extension: extension,
          priority: index + 1
        });
      }
    }); // An empty queue is safe only when calls have an explicit fallback route.

    if (members.length === 0 && !result.data.redirect_to_extension_if_empty) {
      result = false;
      callQueueModifyRest.$errorMessages.html("".concat(globalTranslate.cq_ValidateNoExtensions, ". ").concat(globalTranslate.cq_RedirectToExtensionIfEmtyQueue));
      callQueueModifyRest.$formObj.addClass('error');
      return result;
    } // Add members to form data


    result.data.members = members;
    return result;
  },

  /**
   * Callback after form submission
   * @param {Object} response - API response
   */
  cbAfterSendForm: function cbAfterSendForm(response) {
    if (response.result) {
      // Update default extension for availability checking
      callQueueModifyRest.defaultExtension = callQueueModifyRest.$formObj.form('get value', 'extension'); // Form.js will handle all redirect logic based on submitMode
    }
  }
};
/**
 * Custom validation rule for extension availability
 * @param {string} value - Field value
 * @param {string} parameter - Parameter for the rule
 * @returns {boolean} True if valid, false otherwise
 */

$.fn.form.settings.rules.existRule = function (value, parameter) {
  return $("#".concat(parameter)).hasClass('hidden');
};
/**
 * Initialize call queue modify form on document ready
 */


$(document).ready(function () {
  callQueueModifyRest.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJjYWxsUXVldWVNb2RpZnlSZXN0IiwiJGZvcm1PYmoiLCIkZXh0ZW5zaW9uIiwiJGV4dGVuc2lvbnNUYWJsZSIsIiRkcm9wRG93bnMiLCIkYWNjb3JkaW9ucyIsIiRjaGVja0JveGVzIiwiJGVycm9yTWVzc2FnZXMiLCIkZGVsZXRlUm93QnV0dG9uIiwiZGVmYXVsdEV4dGVuc2lvbiIsIm1lbWJlclJvdyIsInZhbGlkYXRlUnVsZXMiLCJuYW1lIiwiaWRlbnRpZmllciIsInJ1bGVzIiwidHlwZSIsInByb21wdCIsImdsb2JhbFRyYW5zbGF0ZSIsImNxX1ZhbGlkYXRlTmFtZUVtcHR5IiwiZXh0ZW5zaW9uIiwiY3FfVmFsaWRhdGVFeHRlbnNpb25OdW1iZXIiLCJjcV9WYWxpZGF0ZUV4dGVuc2lvbkVtcHR5IiwiY3FfVmFsaWRhdGVFeHRlbnNpb25Eb3VibGUiLCJpbml0aWFsaXplIiwiJCIsImluaXRpYWxpemVVSUNvbXBvbmVudHMiLCJpbml0aWFsaXplTWVtYmVyc1RhYmxlIiwiaW5pdGlhbGl6ZUV4dGVuc2lvbkNoZWNraW5nIiwiaW5pdGlhbGl6ZURlc2NyaXB0aW9uVGV4dGFyZWEiLCJpbml0aWFsaXplRm9ybSIsImluaXRpYWxpemVUb29sdGlwcyIsImxvYWRGb3JtRGF0YSIsImFjY29yZGlvbiIsImNoZWNrYm94Iiwibm90IiwiZHJvcGRvd24iLCJpbml0aWFsaXplRHJvcGRvd25zV2l0aERhdGEiLCJkYXRhIiwiaW5pdGlhbGl6ZVN0cmF0ZWd5RHJvcGRvd24iLCJsZW5ndGgiLCJFeHRlbnNpb25TZWxlY3RvciIsImRlc3Ryb3kiLCJjdXJyZW50RXh0ZW5zaW9uIiwiZm9ybSIsImV4Y2x1ZGVFeHRlbnNpb25zIiwiaW5pdCIsImluY2x1ZGVFbXB0eSIsImFkZGl0aW9uYWxDbGFzc2VzIiwiJGRyb3Bkb3duIiwib25DaGFuZ2UiLCJ2YWx1ZSIsInVwZGF0ZVN0cmF0ZWd5RGVzY3JpcHRpb24iLCJyZWZyZXNoUHJvZ3Jlc3NpdmVUaW1lb3V0V2FybmluZyIsIkZvcm0iLCJkYXRhQ2hhbmdlZCIsInN0cmF0ZWd5IiwiaW5pdGlhbFZhbHVlIiwidmFsIiwib2ZmIiwib24iLCJrZXkiLCJ0ZXh0IiwiJHdhcm5pbmciLCJhZGRDbGFzcyIsInJlbW92ZUNsYXNzIiwibWVtYmVyQ291bnQiLCJzdGVwU2Vjb25kcyIsInBhcnNlSW50IiwicXVldWVUaW1lb3V0IiwiZXN0aW1hdGVkIiwidHBsIiwiY3FfbGluZWFyX3Byb2dyZXNzaXZlX3RpbWVvdXRfd2FybmluZyIsInJlcGxhY2UiLCJmaW5kIiwidGFibGVEbkQiLCJvbkRyb3AiLCJ1cGRhdGVNZW1iZXJQcmlvcml0aWVzIiwiZHJhZ0hhbmRsZSIsImluaXRpYWxpemVFeHRlbnNpb25TZWxlY3RvciIsImluaXRpYWxpemVEZWxldGVCdXR0b25zIiwiYWRkZWQiLCJhZGRNZW1iZXJUb1RhYmxlIiwicmVmcmVzaE1lbWJlclNlbGVjdGlvbiIsInNlbGVjdGVkTWVtYmVycyIsImVhY2giLCJpbmRleCIsInJvdyIsInB1c2giLCJhdHRyIiwiJGV4aXN0aW5nRHJvcGRvd24iLCJyZW1vdmUiLCJpbnN0YW5jZXMiLCJ1cGRhdGVNZW1iZXJzVGFibGVWaWV3IiwiY2FsbGVyaWQiLCJjb25zb2xlIiwid2FybiIsIiR0ZW1wbGF0ZSIsImxhc3QiLCIkbmV3Um93IiwiY2xvbmUiLCJzaG93IiwiaHRtbCIsIlNlY3VyaXR5VXRpbHMiLCJzYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyIsImFmdGVyIiwiZSIsInByZXZlbnREZWZhdWx0IiwiJHJvdyIsInRhcmdldCIsImNsb3Nlc3QiLCJ0cmFuc2l0aW9uIiwicGxhY2Vob2xkZXIiLCJjcV9BZGRRdWV1ZU1lbWJlcnMiLCJhcHBlbmQiLCJ0aW1lb3V0SWQiLCJjbGVhclRpbWVvdXQiLCJzZXRUaW1lb3V0IiwibmV3TnVtYmVyIiwiY2hlY2tFeHRlbnNpb25BdmFpbGFiaWxpdHkiLCJjdXJyZW50RGF0YSIsInRpbWVvdXRfZXh0ZW5zaW9uIiwidGltZW91dF9leHRlbnNpb25fcmVwcmVzZW50Iiwib2xkTnVtYmVyIiwiRXh0ZW5zaW9uc0FQSSIsImNoZWNrQXZhaWxhYmlsaXR5IiwiRm9ybUVsZW1lbnRzIiwib3B0aW1pemVUZXh0YXJlYVNpemUiLCJyZWNvcmRJZCIsImdldFJlY29yZElkIiwidXJsUGFyYW1zIiwiVVJMU2VhcmNoUGFyYW1zIiwid2luZG93IiwibG9jYXRpb24iLCJzZWFyY2giLCJjb3B5UGFyYW0iLCJnZXQiLCJDYWxsUXVldWVzQVBJIiwiY2FsbEN1c3RvbU1ldGhvZCIsImlkIiwicmVzcG9uc2UiLCJyZXN1bHQiLCJfaXNOZXciLCJwb3B1bGF0ZUZvcm0iLCJtZW1iZXJzIiwicG9wdWxhdGVNZW1iZXJzVGFibGUiLCJlcnJvck1lc3NhZ2UiLCJtZXNzYWdlcyIsImVycm9yIiwiam9pbiIsIlVzZXJNZXNzYWdlIiwic2hvd0Vycm9yIiwiZXNjYXBlSHRtbCIsImdldFJlY29yZCIsInVybFBhcnRzIiwicGF0aG5hbWUiLCJzcGxpdCIsIm1vZGlmeUluZGV4IiwiaW5kZXhPZiIsImRhdGFGb3JTZW1hbnRpY1VJIiwiZmllbGRzVG9IYW5kbGVNYW51YWxseSIsImZvckVhY2giLCJmaWVsZCIsInBvcHVsYXRlRm9ybVNpbGVudGx5IiwiYmVmb3JlUG9wdWxhdGUiLCJmb3JtRGF0YSIsImFmdGVyUG9wdWxhdGUiLCJ0ZXh0RmllbGRzIiwiZmllbGROYW1lIiwidW5kZWZpbmVkIiwiJGZpZWxkIiwicG9wdWxhdGVFeHRlbnNpb25Ecm9wZG93bnMiLCJwb3B1bGF0ZVNvdW5kRHJvcGRvd25zIiwiU291bmRGaWxlU2VsZWN0b3IiLCJjYXRlZ29yeSIsIm1lbWJlciIsInJlcHJlc2VudCIsImVuYWJsZURpcnJpdHkiLCJpbml0aWFsaXplRGlycml0eSIsInVybCIsImNiQmVmb3JlU2VuZEZvcm0iLCJjYkFmdGVyU2VuZEZvcm0iLCJhcGlTZXR0aW5ncyIsImVuYWJsZWQiLCJhcGlPYmplY3QiLCJzYXZlTWV0aG9kIiwiYWZ0ZXJTdWJtaXRJbmRleFVybCIsImdsb2JhbFJvb3RVcmwiLCJhZnRlclN1Ym1pdE1vZGlmeVVybCIsIkNhbGxRdWV1ZVRvb2x0aXBNYW5hZ2VyIiwic2V0dGluZ3MiLCJjaGVja2JveEZpZWxkcyIsIiRjaGVja2JveCIsInByaW9yaXR5IiwicmVkaXJlY3RfdG9fZXh0ZW5zaW9uX2lmX2VtcHR5IiwiY3FfVmFsaWRhdGVOb0V4dGVuc2lvbnMiLCJjcV9SZWRpcmVjdFRvRXh0ZW5zaW9uSWZFbXR5UXVldWUiLCJmbiIsImV4aXN0UnVsZSIsInBhcmFtZXRlciIsImhhc0NsYXNzIiwiZG9jdW1lbnQiLCJyZWFkeSJdLCJzb3VyY2VzIjpbIi4uLy4uL3NpdGVzL2FkbWluLWNhYmluZXQvYXNzZXRzL2pzL3NyYy9DYWxsUXVldWVzL2NhbGxxdWV1ZS1tb2RpZnkuanMiXSwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjUgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyogZ2xvYmFsIGdsb2JhbFJvb3RVcmwsIGdsb2JhbFRyYW5zbGF0ZSwgQ2FsbFF1ZXVlc0FQSSwgRXh0ZW5zaW9ucywgRm9ybSwgU291bmRGaWxlU2VsZWN0b3IsIFVzZXJNZXNzYWdlLCBTZWN1cml0eVV0aWxzLCBEeW5hbWljRHJvcGRvd25CdWlsZGVyLCBFeHRlbnNpb25TZWxlY3RvciwgQ2FsbFF1ZXVlVG9vbHRpcE1hbmFnZXIsIEZvcm1FbGVtZW50cyAqL1xuXG4vKipcbiAqIE1vZGVybiBDYWxsIFF1ZXVlIEZvcm0gTWFuYWdlbWVudCBNb2R1bGVcbiAqIFxuICogSW1wbGVtZW50cyBSRVNUIEFQSSB2MiBpbnRlZ3JhdGlvbiB3aXRoIGhpZGRlbiBpbnB1dCBwYXR0ZXJuLFxuICogZm9sbG93aW5nIE1pa29QQlggc3RhbmRhcmRzIGZvciBzZWN1cmUgZm9ybSBoYW5kbGluZy5cbiAqIFxuICogRmVhdHVyZXM6XG4gKiAtIFJFU1QgQVBJIGludGVncmF0aW9uIHVzaW5nIENhbGxRdWV1ZXNBUElcbiAqIC0gSGlkZGVuIGlucHV0IHBhdHRlcm4gZm9yIGRyb3Bkb3duIHZhbHVlc1xuICogLSBYU1MgcHJvdGVjdGlvbiB3aXRoIFNlY3VyaXR5VXRpbHNcbiAqIC0gRHJhZy1hbmQtZHJvcCBtZW1iZXJzIHRhYmxlIG1hbmFnZW1lbnRcbiAqIC0gRXh0ZW5zaW9uIGV4Y2x1c2lvbiBmb3IgdGltZW91dCBkcm9wZG93blxuICogLSBObyBzdWNjZXNzIG1lc3NhZ2VzIGZvbGxvd2luZyBNaWtvUEJYIHBhdHRlcm5zXG4gKiBcbiAqIEBtb2R1bGUgY2FsbFF1ZXVlTW9kaWZ5UmVzdFxuICovXG5jb25zdCBjYWxsUXVldWVNb2RpZnlSZXN0ID0ge1xuICAgIC8qKlxuICAgICAqIEZvcm0galF1ZXJ5IG9iamVjdC5cbiAgICAgKiBSZXNvbHZlZCBpbiBpbml0aWFsaXplKCkg4oCUIG11c3Qgbm90IGNhbGwgJCgpIGF0IG1vZHVsZS1sb2FkIHRpbWUuXG4gICAgICogQHR5cGUge2pRdWVyeX1cbiAgICAgKi9cbiAgICAkZm9ybU9iajogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIEV4dGVuc2lvbiBudW1iZXIgaW5wdXQgZmllbGRcbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRleHRlbnNpb246IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBNZW1iZXJzIHRhYmxlIGZvciBkcmFnLWFuZC1kcm9wIG1hbmFnZW1lbnRcbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRleHRlbnNpb25zVGFibGU6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBEcm9wZG93biBVSSBjb21wb25lbnRzXG4gICAgICogQHR5cGUge2pRdWVyeX1cbiAgICAgKi9cbiAgICAkZHJvcERvd25zOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogQWNjb3JkaW9uIFVJIGNvbXBvbmVudHNcbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRhY2NvcmRpb25zOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogQ2hlY2tib3ggVUkgY29tcG9uZW50c1xuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGNoZWNrQm94ZXM6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBFcnJvciBtZXNzYWdlcyBjb250YWluZXJcbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRlcnJvck1lc3NhZ2VzOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogRGVsZXRlIHJvdyBidXR0b25zXG4gICAgICogQHR5cGUge2pRdWVyeX1cbiAgICAgKi9cbiAgICAkZGVsZXRlUm93QnV0dG9uOiBudWxsLFxuXG5cblxuICAgIC8qKlxuICAgICAqIERlZmF1bHQgZXh0ZW5zaW9uIG51bWJlciBmb3IgYXZhaWxhYmlsaXR5IGNoZWNraW5nXG4gICAgICogQHR5cGUge3N0cmluZ31cbiAgICAgKi9cbiAgICBkZWZhdWx0RXh0ZW5zaW9uOiAnJyxcblxuXG4gICAgLyoqXG4gICAgICogTWVtYmVyIHJvdyBzZWxlY3RvclxuICAgICAqIEB0eXBlIHtzdHJpbmd9XG4gICAgICovXG4gICAgbWVtYmVyUm93OiAnI3F1ZXVlLWZvcm0gLm1lbWJlci1yb3cnLFxuXG4gICAgLyoqXG4gICAgICogVmFsaWRhdGlvbiBydWxlcyBmb3IgZm9ybSBmaWVsZHNcbiAgICAgKiBAdHlwZSB7T2JqZWN0fVxuICAgICAqL1xuICAgIHZhbGlkYXRlUnVsZXM6IHtcbiAgICAgICAgbmFtZToge1xuICAgICAgICAgICAgaWRlbnRpZmllcjogJ25hbWUnLFxuICAgICAgICAgICAgcnVsZXM6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHR5cGU6ICdlbXB0eScsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLmNxX1ZhbGlkYXRlTmFtZUVtcHR5LFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBdLFxuICAgICAgICB9LFxuICAgICAgICBleHRlbnNpb246IHtcbiAgICAgICAgICAgIGlkZW50aWZpZXI6ICdleHRlbnNpb24nLFxuICAgICAgICAgICAgcnVsZXM6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHR5cGU6ICdudW1iZXInLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5jcV9WYWxpZGF0ZUV4dGVuc2lvbk51bWJlcixcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2VtcHR5JyxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUuY3FfVmFsaWRhdGVFeHRlbnNpb25FbXB0eSxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2V4aXN0UnVsZVtleHRlbnNpb24tZXJyb3JdJyxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUuY3FfVmFsaWRhdGVFeHRlbnNpb25Eb3VibGUsXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIF0sXG4gICAgICAgIH0sXG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgdGhlIGNhbGwgcXVldWUgZm9ybSBtYW5hZ2VtZW50IG1vZHVsZVxuICAgICAqL1xuICAgIGluaXRpYWxpemUoKSB7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGZvcm1PYmogPSAkKCcjcXVldWUtZm9ybScpO1xuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LiRleHRlbnNpb24gPSAkKCcjZXh0ZW5zaW9uJyk7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGV4dGVuc2lvbnNUYWJsZSA9ICQoJyNleHRlbnNpb25zVGFibGUnKTtcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZHJvcERvd25zID0gJCgnI3F1ZXVlLWZvcm0gLmRyb3Bkb3duJyk7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGFjY29yZGlvbnMgPSAkKCcjcXVldWUtZm9ybSAudWkuYWNjb3JkaW9uJyk7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGNoZWNrQm94ZXMgPSAkKCcjcXVldWUtZm9ybSAuY2hlY2tib3gnKTtcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZXJyb3JNZXNzYWdlcyA9ICQoJyNmb3JtLWVycm9yLW1lc3NhZ2VzJyk7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGRlbGV0ZVJvd0J1dHRvbiA9ICQoJy5kZWxldGUtcm93LWJ1dHRvbicpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgVUkgY29tcG9uZW50cyBmaXJzdFxuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmluaXRpYWxpemVVSUNvbXBvbmVudHMoKTtcbiAgICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBtZW1iZXJzIHRhYmxlIHdpdGggZHJhZy1hbmQtZHJvcFxuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmluaXRpYWxpemVNZW1iZXJzVGFibGUoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIFNldCB1cCBleHRlbnNpb24gYXZhaWxhYmlsaXR5IGNoZWNraW5nXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuaW5pdGlhbGl6ZUV4dGVuc2lvbkNoZWNraW5nKCk7XG4gICAgICAgIFxuICAgICAgICAvLyBTZXR1cCBhdXRvLXJlc2l6ZSBmb3IgZGVzY3JpcHRpb24gdGV4dGFyZWFcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5pbml0aWFsaXplRGVzY3JpcHRpb25UZXh0YXJlYSgpO1xuICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBmb3JtIHdpdGggUkVTVCBBUEkgc2V0dGluZ3MgKGJlZm9yZSBsb2FkaW5nIGRhdGEpXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuaW5pdGlhbGl6ZUZvcm0oKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgdG9vbHRpcHMgZm9yIGZvcm0gZmllbGRzXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuaW5pdGlhbGl6ZVRvb2x0aXBzKCk7XG4gICAgICAgIFxuICAgICAgICAvLyBMb2FkIGZvcm0gZGF0YSB2aWEgUkVTVCBBUEkgKGxhc3QsIGFmdGVyIGFsbCBVSSBpcyBpbml0aWFsaXplZClcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5sb2FkRm9ybURhdGEoKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBiYXNpYyBVSSBjb21wb25lbnRzXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVVJQ29tcG9uZW50cygpIHtcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBTZW1hbnRpYyBVSSBjb21wb25lbnRzXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGFjY29yZGlvbnMuYWNjb3JkaW9uKCk7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGNoZWNrQm94ZXMuY2hlY2tib3goKTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIGJhc2ljIGRyb3Bkb3ducyAobm9uLWV4dGVuc2lvbiBvbmVzKVxuICAgICAgICAvLyBTdHJhdGVneSBkcm9wZG93biBpcyBub3cgaW5pdGlhbGl6ZWQgc2VwYXJhdGVseVxuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LiRkcm9wRG93bnMubm90KCcuZm9yd2FyZGluZy1zZWxlY3QnKS5ub3QoJy5leHRlbnNpb24tc2VsZWN0Jykubm90KCcjc3RyYXRlZ3ktZHJvcGRvd24nKS5kcm9wZG93bigpO1xuICAgIH0sXG5cbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGRyb3Bkb3ducyB3aXRoIGFjdHVhbCBmb3JtIGRhdGEgKGNhbGxlZCBmcm9tIHBvcHVsYXRlRm9ybSlcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gZGF0YSAtIEZvcm0gZGF0YSBmcm9tIEFQSVxuICAgICAqL1xuICAgIGluaXRpYWxpemVEcm9wZG93bnNXaXRoRGF0YShkYXRhKSB7XG4gICAgICAgIC8vIFN0cmF0ZWd5IGRyb3Bkb3duIGlzIHNlcnZlci1yZW5kZXJlZCwgaW5pdGlhbGl6ZSBhbmQgc2V0IHZhbHVlIGZyb20gQVBJIGRhdGFcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5pbml0aWFsaXplU3RyYXRlZ3lEcm9wZG93bihkYXRhKTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIHRpbWVvdXRfZXh0ZW5zaW9uIGRyb3Bkb3duIHdpdGggZXhjbHVzaW9uIGxvZ2ljXG4gICAgICAgIGlmICghJCgnI3RpbWVvdXRfZXh0ZW5zaW9uLWRyb3Bkb3duJykubGVuZ3RoKSB7XG4gICAgICAgICAgICBFeHRlbnNpb25TZWxlY3Rvci5kZXN0cm95KCd0aW1lb3V0X2V4dGVuc2lvbicpO1xuICAgICAgICAgICAgY29uc3QgY3VycmVudEV4dGVuc2lvbiA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlJywgJ2V4dGVuc2lvbicpO1xuICAgICAgICAgICAgY29uc3QgZXhjbHVkZUV4dGVuc2lvbnMgPSBjdXJyZW50RXh0ZW5zaW9uID8gW2N1cnJlbnRFeHRlbnNpb25dIDogW107XG5cbiAgICAgICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmluaXQoJ3RpbWVvdXRfZXh0ZW5zaW9uJywge1xuICAgICAgICAgICAgICAgIHR5cGU6ICdyb3V0aW5nJyxcbiAgICAgICAgICAgICAgICBleGNsdWRlRXh0ZW5zaW9uczogZXhjbHVkZUV4dGVuc2lvbnMsXG4gICAgICAgICAgICAgICAgaW5jbHVkZUVtcHR5OiB0cnVlLFxuICAgICAgICAgICAgICAgIGFkZGl0aW9uYWxDbGFzc2VzOiBbJ2ZvcndhcmRpbmctc2VsZWN0J10sXG4gICAgICAgICAgICAgICAgZGF0YTogZGF0YVxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBJbml0aWFsaXplIHJlZGlyZWN0X3RvX2V4dGVuc2lvbl9pZl9lbXB0eSBkcm9wZG93blxuICAgICAgICBpZiAoISQoJyNyZWRpcmVjdF90b19leHRlbnNpb25faWZfZW1wdHktZHJvcGRvd24nKS5sZW5ndGgpIHtcbiAgICAgICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmluaXQoJ3JlZGlyZWN0X3RvX2V4dGVuc2lvbl9pZl9lbXB0eScsIHtcbiAgICAgICAgICAgICAgICB0eXBlOiAncm91dGluZycsXG4gICAgICAgICAgICAgICAgaW5jbHVkZUVtcHR5OiB0cnVlLFxuICAgICAgICAgICAgICAgIGFkZGl0aW9uYWxDbGFzc2VzOiBbJ2ZvcndhcmRpbmctc2VsZWN0J10sXG4gICAgICAgICAgICAgICAgZGF0YTogZGF0YVxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBzdHJhdGVneSBkcm9wZG93biBiZWhhdmlvciAoZHJvcGRvd24gaXMgc2VydmVyLXJlbmRlcmVkKVxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBkYXRhIC0gRm9ybSBkYXRhIGNvbnRhaW5pbmcgc3RyYXRlZ3kgdmFsdWVcbiAgICAgKi9cbiAgICBpbml0aWFsaXplU3RyYXRlZ3lEcm9wZG93bihkYXRhID0gbnVsbCkge1xuICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKCcjc3RyYXRlZ3ktZHJvcGRvd24nKTtcbiAgICAgICAgaWYgKCRkcm9wZG93bi5sZW5ndGggPT09IDApIHJldHVybjtcblxuICAgICAgICAvLyBJbml0aWFsaXplIHdpdGggc3RhbmRhcmQgRm9tYW50aWMgVUkgLSBpdCdzIGFscmVhZHkgcmVuZGVyZWQgYnkgUEhQXG4gICAgICAgICRkcm9wZG93bi5kcm9wZG93bih7XG4gICAgICAgICAgICBvbkNoYW5nZTogKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC51cGRhdGVTdHJhdGVneURlc2NyaXB0aW9uKHZhbHVlKTtcbiAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnJlZnJlc2hQcm9ncmVzc2l2ZVRpbWVvdXRXYXJuaW5nKCk7XG4gICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBTZXQgdGhlIHZhbHVlIGlmIGRhdGEgaXMgcHJvdmlkZWRcbiAgICAgICAgaWYgKGRhdGEgJiYgZGF0YS5zdHJhdGVneSkge1xuICAgICAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKCdzZXQgc2VsZWN0ZWQnLCBkYXRhLnN0cmF0ZWd5KTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFJlbmRlciBkZXNjcmlwdGlvbiBmb3IgdGhlIGN1cnJlbnRseSBzZWxlY3RlZCBzdHJhdGVneVxuICAgICAgICBjb25zdCBpbml0aWFsVmFsdWUgPSAkKCcjc3RyYXRlZ3knKS52YWwoKSB8fCAoZGF0YSAmJiBkYXRhLnN0cmF0ZWd5KSB8fCAncmluZ2FsbCc7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QudXBkYXRlU3RyYXRlZ3lEZXNjcmlwdGlvbihpbml0aWFsVmFsdWUpO1xuXG4gICAgICAgIC8vIFJlZnJlc2ggd2FybmluZyB3aGVuIHRpbWVvdXQvc2Vjb25kc190b19yaW5nIGZpZWxkcyBjaGFuZ2VcbiAgICAgICAgJCgnI3NlY29uZHNfdG9fcmluZ19lYWNoX21lbWJlciwgI3RpbWVvdXRfdG9fcmVkaXJlY3RfdG9fZXh0ZW5zaW9uJylcbiAgICAgICAgICAgIC5vZmYoJ2lucHV0LnByb2dyZXNzaXZlV2FybiBjaGFuZ2UucHJvZ3Jlc3NpdmVXYXJuJylcbiAgICAgICAgICAgIC5vbignaW5wdXQucHJvZ3Jlc3NpdmVXYXJuIGNoYW5nZS5wcm9ncmVzc2l2ZVdhcm4nLFxuICAgICAgICAgICAgICAgICgpID0+IGNhbGxRdWV1ZU1vZGlmeVJlc3QucmVmcmVzaFByb2dyZXNzaXZlVGltZW91dFdhcm5pbmcoKSk7XG5cbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5yZWZyZXNoUHJvZ3Jlc3NpdmVUaW1lb3V0V2FybmluZygpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBVcGRhdGUgdGhlIGRlc2NyaXB0aXZlIGhpbnQgc2hvd24gYmVsb3cgdGhlIHN0cmF0ZWd5IGRyb3Bkb3duLlxuICAgICAqIFJlYWRzIHRoZSBsb25nIGRlc2NyaXB0aW9uIGZyb20gZ2xvYmFsVHJhbnNsYXRlLmNxXzxzdHJhdGVneT4uXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHN0cmF0ZWd5IC0gU3RyYXRlZ3kgY29kZSAoZS5nLiAnbGluZWFyX3Byb2dyZXNzaXZlJylcbiAgICAgKi9cbiAgICB1cGRhdGVTdHJhdGVneURlc2NyaXB0aW9uKHN0cmF0ZWd5KSB7XG4gICAgICAgIGNvbnN0IGtleSA9IGBjcV8ke3N0cmF0ZWd5fWA7XG4gICAgICAgIGNvbnN0IHRleHQgPSAoZ2xvYmFsVHJhbnNsYXRlICYmIGdsb2JhbFRyYW5zbGF0ZVtrZXldKSA/IGdsb2JhbFRyYW5zbGF0ZVtrZXldIDogJyc7XG4gICAgICAgICQoJyNzdHJhdGVneS1kZXNjcmlwdGlvbi1oaW50IC5kZXNjcmlwdGlvbi10ZXh0JykudGV4dCh0ZXh0KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogU2hvdyBhIHNvZnQsIG5vbi1ibG9ja2luZyB3YXJuaW5nIHdoZW4gdGhlIGxpbmVhcl9wcm9ncmVzc2l2ZSBzdHJhdGVneVxuICAgICAqIGlzIHNlbGVjdGVkIGFuZCB0aGUgcXVldWUncyBvdmVyYWxsIHRpbWVvdXQgaXMgc2hvcnRlciB0aGFuIHRoZSB0aW1lXG4gICAgICogbmVlZGVkIHRvIHJhbXAgdXAgdG8gdGhlIGxhc3QgbWVtYmVyXG4gICAgICogKHNlY29uZHNfdG9fcmluZ19lYWNoX21lbWJlciDDlyAobWVtYmVycyDiiJIgMSkpLlxuICAgICAqL1xuICAgIHJlZnJlc2hQcm9ncmVzc2l2ZVRpbWVvdXRXYXJuaW5nKCkge1xuICAgICAgICBjb25zdCAkd2FybmluZyA9ICQoJyNzdHJhdGVneS1wcm9ncmVzc2l2ZS10aW1lb3V0LXdhcm5pbmcnKTtcbiAgICAgICAgaWYgKCR3YXJuaW5nLmxlbmd0aCA9PT0gMCkgcmV0dXJuO1xuXG4gICAgICAgIGNvbnN0IHN0cmF0ZWd5ID0gJCgnI3N0cmF0ZWd5JykudmFsKCk7XG4gICAgICAgIGlmIChzdHJhdGVneSAhPT0gJ2xpbmVhcl9wcm9ncmVzc2l2ZScpIHtcbiAgICAgICAgICAgICR3YXJuaW5nLmFkZENsYXNzKCdoaWRkZW4nKS5yZW1vdmVDbGFzcygndmlzaWJsZScpO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgbWVtYmVyQ291bnQgPSAkKCcjZXh0ZW5zaW9uc1RhYmxlIHRib2R5IHRyLm1lbWJlci1yb3cnKS5sZW5ndGg7XG4gICAgICAgIGNvbnN0IHN0ZXBTZWNvbmRzID0gcGFyc2VJbnQoJCgnI3NlY29uZHNfdG9fcmluZ19lYWNoX21lbWJlcicpLnZhbCgpLCAxMCkgfHwgMDtcbiAgICAgICAgY29uc3QgcXVldWVUaW1lb3V0ID0gcGFyc2VJbnQoJCgnI3RpbWVvdXRfdG9fcmVkaXJlY3RfdG9fZXh0ZW5zaW9uJykudmFsKCksIDEwKSB8fCAwO1xuXG4gICAgICAgIGlmIChtZW1iZXJDb3VudCA8IDIgfHwgc3RlcFNlY29uZHMgPCAxIHx8IHF1ZXVlVGltZW91dCA8IDEpIHtcbiAgICAgICAgICAgICR3YXJuaW5nLmFkZENsYXNzKCdoaWRkZW4nKS5yZW1vdmVDbGFzcygndmlzaWJsZScpO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgZXN0aW1hdGVkID0gc3RlcFNlY29uZHMgKiAobWVtYmVyQ291bnQgLSAxKTtcbiAgICAgICAgaWYgKHF1ZXVlVGltZW91dCA+PSBlc3RpbWF0ZWQpIHtcbiAgICAgICAgICAgICR3YXJuaW5nLmFkZENsYXNzKCdoaWRkZW4nKS5yZW1vdmVDbGFzcygndmlzaWJsZScpO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgdHBsID0gKGdsb2JhbFRyYW5zbGF0ZSAmJiBnbG9iYWxUcmFuc2xhdGUuY3FfbGluZWFyX3Byb2dyZXNzaXZlX3RpbWVvdXRfd2FybmluZylcbiAgICAgICAgICAgID8gZ2xvYmFsVHJhbnNsYXRlLmNxX2xpbmVhcl9wcm9ncmVzc2l2ZV90aW1lb3V0X3dhcm5pbmcgOiAnJztcbiAgICAgICAgY29uc3QgdGV4dCA9IHRwbFxuICAgICAgICAgICAgLnJlcGxhY2UoJyV0aW1lb3V0JScsIHF1ZXVlVGltZW91dClcbiAgICAgICAgICAgIC5yZXBsYWNlKCclZXN0aW1hdGVkJScsIGVzdGltYXRlZCk7XG4gICAgICAgICR3YXJuaW5nLmZpbmQoJy53YXJuaW5nLXRleHQnKS50ZXh0KHRleHQpO1xuICAgICAgICAkd2FybmluZy5yZW1vdmVDbGFzcygnaGlkZGVuJykuYWRkQ2xhc3MoJ3Zpc2libGUnKTtcbiAgICB9LFxuXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIG1lbWJlcnMgdGFibGUgd2l0aCBkcmFnLWFuZC1kcm9wIGZ1bmN0aW9uYWxpdHlcbiAgICAgKi9cbiAgICBpbml0aWFsaXplTWVtYmVyc1RhYmxlKCkge1xuICAgICAgICAvLyBJbml0aWFsaXplIFRhYmxlRG5EIGZvciBkcmFnLWFuZC1kcm9wICh1c2luZyBqcXVlcnkudGFibGVkbmQuanMpXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGV4dGVuc2lvbnNUYWJsZS50YWJsZURuRCh7XG4gICAgICAgICAgICBvbkRyb3A6IGZ1bmN0aW9uKCkge1xuICAgICAgICAgICAgICAgIC8vIFRyaWdnZXIgZm9ybSBjaGFuZ2Ugbm90aWZpY2F0aW9uXG4gICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIFVwZGF0ZSBtZW1iZXIgcHJpb3JpdGllcyBiYXNlZCBvbiBuZXcgb3JkZXIgKGZvciBiYWNrZW5kIHByb2Nlc3NpbmcpXG4gICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC51cGRhdGVNZW1iZXJQcmlvcml0aWVzKCk7XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgZHJhZ0hhbmRsZTogJy5kcmFnSGFuZGxlJ1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIGV4dGVuc2lvbiBzZWxlY3RvciBmb3IgYWRkaW5nIG5ldyBtZW1iZXJzXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuaW5pdGlhbGl6ZUV4dGVuc2lvblNlbGVjdG9yKCk7XG4gICAgICAgIFxuICAgICAgICAvLyBTZXQgdXAgZGVsZXRlIGJ1dHRvbiBoYW5kbGVyc1xuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmluaXRpYWxpemVEZWxldGVCdXR0b25zKCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZXh0ZW5zaW9uIHNlbGVjdG9yIGRyb3Bkb3duIGZvciBhZGRpbmcgbWVtYmVyc1xuICAgICAqL1xuICAgIGluaXRpYWxpemVFeHRlbnNpb25TZWxlY3RvcigpIHtcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBtZW1iZXIgc2VsZWN0aW9uIHVzaW5nIEV4dGVuc2lvblNlbGVjdG9yXG4gICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmluaXQoJ2V4dGVuc2lvbnNlbGVjdCcsIHtcbiAgICAgICAgICAgIHR5cGU6ICdwaG9uZXMnLFxuICAgICAgICAgICAgaW5jbHVkZUVtcHR5OiBmYWxzZSxcbiAgICAgICAgICAgIG9uQ2hhbmdlOiAodmFsdWUsIHRleHQpID0+IHtcbiAgICAgICAgICAgICAgICBpZiAodmFsdWUpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gQWRkIHNlbGVjdGVkIG1lbWJlciB0byB0YWJsZSAod2l0aCBkdXBsaWNhdGUgY2hlY2spXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGFkZGVkID0gY2FsbFF1ZXVlTW9kaWZ5UmVzdC5hZGRNZW1iZXJUb1RhYmxlKHZhbHVlLCB0ZXh0KTtcbiAgICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICAgIC8vIENsZWFyIGRyb3Bkb3duIHNlbGVjdGlvbiBhbmQgcmVmcmVzaFxuICAgICAgICAgICAgICAgICAgICAkKCcjZXh0ZW5zaW9uc2VsZWN0LWRyb3Bkb3duJykuZHJvcGRvd24oJ2NsZWFyJyk7XG4gICAgICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucmVmcmVzaE1lbWJlclNlbGVjdGlvbigpO1xuICAgICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgICAgLy8gT25seSB0cmlnZ2VyIGNoYW5nZSBpZiBtZW1iZXIgd2FzIGFjdHVhbGx5IGFkZGVkXG4gICAgICAgICAgICAgICAgICAgIGlmIChhZGRlZCAhPT0gZmFsc2UpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFJlZnJlc2ggbWVtYmVyIHNlbGVjdGlvbiBkcm9wZG93biB0byBleGNsdWRlIGFscmVhZHkgc2VsZWN0ZWQgbWVtYmVyc1xuICAgICAqL1xuICAgIHJlZnJlc2hNZW1iZXJTZWxlY3Rpb24oKSB7XG4gICAgICAgIC8vIEdldCBjdXJyZW50bHkgc2VsZWN0ZWQgbWVtYmVyc1xuICAgICAgICBjb25zdCBzZWxlY3RlZE1lbWJlcnMgPSBbXTtcbiAgICAgICAgJChjYWxsUXVldWVNb2RpZnlSZXN0Lm1lbWJlclJvdykuZWFjaCgoaW5kZXgsIHJvdykgPT4ge1xuICAgICAgICAgICAgc2VsZWN0ZWRNZW1iZXJzLnB1c2goJChyb3cpLmF0dHIoJ2lkJykpO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIFByb3Blcmx5IGRlc3Ryb3kgZXhpc3RpbmcgZHJvcGRvd24gdG8gYXZvaWQgYW5pbWF0aW9uIGVycm9yc1xuICAgICAgICBjb25zdCAkZXhpc3RpbmdEcm9wZG93biA9ICQoJyNleHRlbnNpb25zZWxlY3QtZHJvcGRvd24nKTtcbiAgICAgICAgaWYgKCRleGlzdGluZ0Ryb3Bkb3duLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIC8vIFN0b3AgYW55IG9uZ29pbmcgYW5pbWF0aW9ucyBhbmQgZGVzdHJveSBkcm9wZG93biBiZWZvcmUgcmVtb3ZhbFxuICAgICAgICAgICAgJGV4aXN0aW5nRHJvcGRvd24uZHJvcGRvd24oJ2Rlc3Ryb3knKTtcbiAgICAgICAgICAgICRleGlzdGluZ0Ryb3Bkb3duLnJlbW92ZSgpO1xuICAgICAgICB9XG4gICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmluc3RhbmNlcy5kZWxldGUoJ2V4dGVuc2lvbnNlbGVjdCcpOyAvLyBDbGVhciBjYWNoZWQgaW5zdGFuY2VcbiAgICAgICAgXG4gICAgICAgIC8vIFJlYnVpbGQgZHJvcGRvd24gd2l0aCBleGNsdXNpb24gdXNpbmcgRXh0ZW5zaW9uU2VsZWN0b3JcbiAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuaW5pdCgnZXh0ZW5zaW9uc2VsZWN0Jywge1xuICAgICAgICAgICAgdHlwZTogJ3Bob25lcycsXG4gICAgICAgICAgICBpbmNsdWRlRW1wdHk6IGZhbHNlLFxuICAgICAgICAgICAgZXhjbHVkZUV4dGVuc2lvbnM6IHNlbGVjdGVkTWVtYmVycyxcbiAgICAgICAgICAgIG9uQ2hhbmdlOiAodmFsdWUsIHRleHQpID0+IHtcbiAgICAgICAgICAgICAgICBpZiAodmFsdWUpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gQWRkIHNlbGVjdGVkIG1lbWJlciB0byB0YWJsZSAod2l0aCBkdXBsaWNhdGUgY2hlY2spXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGFkZGVkID0gY2FsbFF1ZXVlTW9kaWZ5UmVzdC5hZGRNZW1iZXJUb1RhYmxlKHZhbHVlLCB0ZXh0KTtcbiAgICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICAgIC8vIENsZWFyIGRyb3Bkb3duIHNlbGVjdGlvbiBhbmQgcmVmcmVzaFxuICAgICAgICAgICAgICAgICAgICAkKCcjZXh0ZW5zaW9uc2VsZWN0LWRyb3Bkb3duJykuZHJvcGRvd24oJ2NsZWFyJyk7XG4gICAgICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucmVmcmVzaE1lbWJlclNlbGVjdGlvbigpO1xuICAgICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgICAgLy8gT25seSB0cmlnZ2VyIGNoYW5nZSBpZiBtZW1iZXIgd2FzIGFjdHVhbGx5IGFkZGVkXG4gICAgICAgICAgICAgICAgICAgIGlmIChhZGRlZCAhPT0gZmFsc2UpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBVcGRhdGUgdGFibGUgdmlld1xuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnVwZGF0ZU1lbWJlcnNUYWJsZVZpZXcoKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQWRkIGEgbWVtYmVyIHRvIHRoZSBtZW1iZXJzIHRhYmxlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGV4dGVuc2lvbiAtIEV4dGVuc2lvbiBudW1iZXJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gY2FsbGVyaWQgLSBDYWxsZXIgSUQvTmFtZSBvciBIVE1MIHJlcHJlc2VudGF0aW9uIHdpdGggaWNvbnNcbiAgICAgKi9cbiAgICBhZGRNZW1iZXJUb1RhYmxlKGV4dGVuc2lvbiwgY2FsbGVyaWQpIHtcbiAgICAgICAgLy8gQ2hlY2sgaWYgbWVtYmVyIGFscmVhZHkgZXhpc3RzXG4gICAgICAgIGlmICgkKGNhbGxRdWV1ZU1vZGlmeVJlc3QubWVtYmVyUm93ICsgJyMnICsgZXh0ZW5zaW9uKS5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICBjb25zb2xlLndhcm4oYE1lbWJlciAke2V4dGVuc2lvbn0gYWxyZWFkeSBleGlzdHMgaW4gcXVldWVgKTtcbiAgICAgICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gR2V0IHRoZSB0ZW1wbGF0ZSByb3cgYW5kIGNsb25lIGl0XG4gICAgICAgIGNvbnN0ICR0ZW1wbGF0ZSA9ICQoJy5tZW1iZXItcm93LXRlbXBsYXRlJykubGFzdCgpO1xuICAgICAgICBjb25zdCAkbmV3Um93ID0gJHRlbXBsYXRlLmNsb25lKHRydWUpO1xuICAgICAgICBcbiAgICAgICAgLy8gQ29uZmlndXJlIHRoZSBuZXcgcm93XG4gICAgICAgICRuZXdSb3dcbiAgICAgICAgICAgIC5yZW1vdmVDbGFzcygnbWVtYmVyLXJvdy10ZW1wbGF0ZScpXG4gICAgICAgICAgICAuYWRkQ2xhc3MoJ21lbWJlci1yb3cnKVxuICAgICAgICAgICAgLmF0dHIoJ2lkJywgZXh0ZW5zaW9uKVxuICAgICAgICAgICAgLnNob3coKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEtlZXBzIGljb24gbWFya3VwIGxpa2U6IDxpIGNsYXNzPVwiaWNvbnNcIj48aSBjbGFzcz1cInVzZXIgb3V0bGluZSBpY29uXCI+PC9pPjwvaT5cbiAgICAgICAgJG5ld1Jvdy5maW5kKCcuY2FsbGVyaWQnKS5odG1sKFNlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMoY2FsbGVyaWQpKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEFkZCB0byB0YWJsZVxuICAgICAgICBpZiAoJChjYWxsUXVldWVNb2RpZnlSZXN0Lm1lbWJlclJvdykubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICAkdGVtcGxhdGUuYWZ0ZXIoJG5ld1Jvdyk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAkKGNhbGxRdWV1ZU1vZGlmeVJlc3QubWVtYmVyUm93KS5sYXN0KCkuYWZ0ZXIoJG5ld1Jvdyk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIFVwZGF0ZSBwcmlvcml0aWVzIChmb3IgYmFja2VuZCBwcm9jZXNzaW5nLCBub3QgZGlzcGxheWVkKVxuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnVwZGF0ZU1lbWJlclByaW9yaXRpZXMoKTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiB0cnVlO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBVcGRhdGUgbWVtYmVyIHByaW9yaXRpZXMgYmFzZWQgb24gdGFibGUgb3JkZXIgKGZvciBiYWNrZW5kIHByb2Nlc3NpbmcpXG4gICAgICovXG4gICAgdXBkYXRlTWVtYmVyUHJpb3JpdGllcygpIHtcbiAgICAgICAgLy8gUHJpb3JpdGllcyBhcmUgbWFpbnRhaW5lZCBmb3IgYmFja2VuZCBwcm9jZXNzaW5nIGJ1dCBub3QgZGlzcGxheWVkIGluIFVJXG4gICAgICAgIC8vIFRoZSBvcmRlciBpbiB0aGUgdGFibGUgZGV0ZXJtaW5lcyB0aGUgcHJpb3JpdHkgd2hlbiBzYXZpbmdcbiAgICAgICAgJChjYWxsUXVldWVNb2RpZnlSZXN0Lm1lbWJlclJvdykuZWFjaCgoaW5kZXgsIHJvdykgPT4ge1xuICAgICAgICAgICAgLy8gU3RvcmUgcHJpb3JpdHkgYXMgZGF0YSBhdHRyaWJ1dGUgZm9yIGJhY2tlbmQgcHJvY2Vzc2luZ1xuICAgICAgICAgICAgJChyb3cpLmF0dHIoJ2RhdGEtcHJpb3JpdHknLCBpbmRleCArIDEpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBNZW1iZXIgY291bnQgYWZmZWN0cyB0aGUgbGluZWFyX3Byb2dyZXNzaXZlIHJhbXAtdXAgZXN0aW1hdGVcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5yZWZyZXNoUHJvZ3Jlc3NpdmVUaW1lb3V0V2FybmluZygpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGRlbGV0ZSBidXR0b24gaGFuZGxlcnNcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRGVsZXRlQnV0dG9ucygpIHtcbiAgICAgICAgLy8gVXNlIGV2ZW50IGRlbGVnYXRpb24gZm9yIGR5bmFtaWNhbGx5IGFkZGVkIGJ1dHRvbnNcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZm9ybU9iai5vbignY2xpY2snLCAnLmRlbGV0ZS1yb3ctYnV0dG9uJywgKGUpID0+IHtcbiAgICAgICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gU3RvcCBhbnkgYW5pbWF0aW9ucyBhbmQgcmVtb3ZlIHRoZSByb3dcbiAgICAgICAgICAgIGNvbnN0ICRyb3cgPSAkKGUudGFyZ2V0KS5jbG9zZXN0KCd0cicpO1xuICAgICAgICAgICAgJHJvdy50cmFuc2l0aW9uKCdzdG9wJykucmVtb3ZlKCk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIFVwZGF0ZSBwcmlvcml0aWVzIGFuZCB2aWV3XG4gICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnVwZGF0ZU1lbWJlclByaW9yaXRpZXMoKTtcbiAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucmVmcmVzaE1lbWJlclNlbGVjdGlvbigpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBtZW1iZXJzIHRhYmxlIHZpZXcgd2l0aCBwbGFjZWhvbGRlciBpZiBlbXB0eVxuICAgICAqL1xuICAgIHVwZGF0ZU1lbWJlcnNUYWJsZVZpZXcoKSB7XG4gICAgICAgIGNvbnN0IHBsYWNlaG9sZGVyID0gYDx0ciBjbGFzcz1cInBsYWNlaG9sZGVyLXJvd1wiPjx0ZCBjb2xzcGFuPVwiM1wiIGNsYXNzPVwiY2VudGVyIGFsaWduZWRcIj4ke2dsb2JhbFRyYW5zbGF0ZS5jcV9BZGRRdWV1ZU1lbWJlcnN9PC90ZD48L3RyPmA7XG5cbiAgICAgICAgaWYgKCQoY2FsbFF1ZXVlTW9kaWZ5UmVzdC5tZW1iZXJSb3cpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZXh0ZW5zaW9uc1RhYmxlLmZpbmQoJ3Rib2R5IC5wbGFjZWhvbGRlci1yb3cnKS5yZW1vdmUoKTtcbiAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGV4dGVuc2lvbnNUYWJsZS5maW5kKCd0Ym9keScpLmFwcGVuZChwbGFjZWhvbGRlcik7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LiRleHRlbnNpb25zVGFibGUuZmluZCgndGJvZHkgLnBsYWNlaG9sZGVyLXJvdycpLnJlbW92ZSgpO1xuICAgICAgICB9XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZXh0ZW5zaW9uIGF2YWlsYWJpbGl0eSBjaGVja2luZ1xuICAgICAqL1xuICAgIGluaXRpYWxpemVFeHRlbnNpb25DaGVja2luZygpIHtcbiAgICAgICAgLy8gU2V0IHVwIGR5bmFtaWMgYXZhaWxhYmlsaXR5IGNoZWNrIGZvciBleHRlbnNpb24gbnVtYmVyIHVzaW5nIG1vZGVybiB2YWxpZGF0aW9uXG4gICAgICAgIGxldCB0aW1lb3V0SWQ7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGV4dGVuc2lvbi5vbignaW5wdXQnLCAoKSA9PiB7XG4gICAgICAgICAgICAvLyBDbGVhciBwcmV2aW91cyB0aW1lb3V0XG4gICAgICAgICAgICBpZiAodGltZW91dElkKSB7XG4gICAgICAgICAgICAgICAgY2xlYXJUaW1lb3V0KHRpbWVvdXRJZCk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIFNldCBuZXcgdGltZW91dCB3aXRoIGRlbGF5XG4gICAgICAgICAgICB0aW1lb3V0SWQgPSBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICAgICAgICBjb25zdCBuZXdOdW1iZXIgPSBjYWxsUXVldWVNb2RpZnlSZXN0LiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZScsICdleHRlbnNpb24nKTtcbiAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmNoZWNrRXh0ZW5zaW9uQXZhaWxhYmlsaXR5KGNhbGxRdWV1ZU1vZGlmeVJlc3QuZGVmYXVsdEV4dGVuc2lvbiwgbmV3TnVtYmVyKTtcbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBSZS1pbml0aWFsaXplIHRpbWVvdXRfZXh0ZW5zaW9uIGRyb3Bkb3duIHdpdGggbmV3IGV4Y2x1c2lvblxuICAgICAgICAgICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoJyN0aW1lb3V0X2V4dGVuc2lvbi1kcm9wZG93bicpO1xuICAgICAgICAgICAgICAgIGlmICgkZHJvcGRvd24ubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGV4Y2x1ZGVFeHRlbnNpb25zID0gbmV3TnVtYmVyID8gW25ld051bWJlcl0gOiBbXTtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgY3VycmVudERhdGEgPSB7XG4gICAgICAgICAgICAgICAgICAgICAgICB0aW1lb3V0X2V4dGVuc2lvbjogJCgnI3RpbWVvdXRfZXh0ZW5zaW9uJykudmFsKCksXG4gICAgICAgICAgICAgICAgICAgICAgICB0aW1lb3V0X2V4dGVuc2lvbl9yZXByZXNlbnQ6ICRkcm9wZG93bi5maW5kKCcudGV4dCcpLmh0bWwoKVxuICAgICAgICAgICAgICAgICAgICB9O1xuXG4gICAgICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBvbGQgZHJvcGRvd24gYW5kIHJlLWluaXRpYWxpemVcbiAgICAgICAgICAgICAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuZGVzdHJveSgndGltZW91dF9leHRlbnNpb24nKTtcbiAgICAgICAgICAgICAgICAgICAgJGRyb3Bkb3duLnJlbW92ZSgpO1xuICAgICAgICAgICAgICAgICAgICBFeHRlbnNpb25TZWxlY3Rvci5pbml0KCd0aW1lb3V0X2V4dGVuc2lvbicsIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHR5cGU6ICdyb3V0aW5nJyxcbiAgICAgICAgICAgICAgICAgICAgICAgIGV4Y2x1ZGVFeHRlbnNpb25zOiBleGNsdWRlRXh0ZW5zaW9ucyxcbiAgICAgICAgICAgICAgICAgICAgICAgIGluY2x1ZGVFbXB0eTogdHJ1ZSxcbiAgICAgICAgICAgICAgICAgICAgICAgIGFkZGl0aW9uYWxDbGFzc2VzOiBbJ2ZvcndhcmRpbmctc2VsZWN0J10sXG4gICAgICAgICAgICAgICAgICAgICAgICBkYXRhOiBjdXJyZW50RGF0YVxuICAgICAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9LCA1MDApO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2hlY2sgZXh0ZW5zaW9uIGF2YWlsYWJpbGl0eSB1c2luZyBSRVNUIEFQSVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBvbGROdW1iZXIgLSBPcmlnaW5hbCBleHRlbnNpb24gbnVtYmVyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5ld051bWJlciAtIE5ldyBleHRlbnNpb24gbnVtYmVyIHRvIGNoZWNrXG4gICAgICovXG4gICAgY2hlY2tFeHRlbnNpb25BdmFpbGFiaWxpdHkob2xkTnVtYmVyLCBuZXdOdW1iZXIpIHtcbiAgICAgICAgRXh0ZW5zaW9uc0FQSS5jaGVja0F2YWlsYWJpbGl0eShvbGROdW1iZXIsIG5ld051bWJlcik7XG4gICAgfSxcblxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBkZXNjcmlwdGlvbiB0ZXh0YXJlYSB3aXRoIGF1dG8tcmVzaXplIGZ1bmN0aW9uYWxpdHlcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRGVzY3JpcHRpb25UZXh0YXJlYSgpIHtcbiAgICAgICAgLy8gU2V0dXAgYXV0by1yZXNpemUgZm9yIGRlc2NyaXB0aW9uIHRleHRhcmVhIHdpdGggZXZlbnQgaGFuZGxlcnNcbiAgICAgICAgJCgndGV4dGFyZWFbbmFtZT1cImRlc2NyaXB0aW9uXCJdJykub24oJ2lucHV0IHBhc3RlIGtleXVwJywgZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICBGb3JtRWxlbWVudHMub3B0aW1pemVUZXh0YXJlYVNpemUoJCh0aGlzKSk7XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBMb2FkIGZvcm0gZGF0YSB2aWEgUkVTVCBBUElcbiAgICAgKi9cbiAgICBsb2FkRm9ybURhdGEoKSB7XG4gICAgICAgIGNvbnN0IHJlY29yZElkID0gY2FsbFF1ZXVlTW9kaWZ5UmVzdC5nZXRSZWNvcmRJZCgpO1xuICAgICAgICBjb25zdCB1cmxQYXJhbXMgPSBuZXcgVVJMU2VhcmNoUGFyYW1zKHdpbmRvdy5sb2NhdGlvbi5zZWFyY2gpO1xuICAgICAgICBjb25zdCBjb3B5UGFyYW0gPSB1cmxQYXJhbXMuZ2V0KCdjb3B5Jyk7XG5cbiAgICAgICAgLy8gQ2hlY2sgZm9yIGNvcHkgbW9kZSBmcm9tIFVSTCBwYXJhbWV0ZXJcbiAgICAgICAgaWYgKGNvcHlQYXJhbSkge1xuICAgICAgICAgICAgLy8gVXNlIHRoZSBuZXcgUkVTVGZ1bCBjb3B5IG1ldGhvZDogL2NhbGwtcXVldWVzL3tpZH06Y29weVxuICAgICAgICAgICAgQ2FsbFF1ZXVlc0FQSS5jYWxsQ3VzdG9tTWV0aG9kKCdjb3B5Jywge2lkOiBjb3B5UGFyYW19LCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgICAgICBpZiAocmVzcG9uc2UucmVzdWx0ICYmIHJlc3BvbnNlLmRhdGEpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gTWFyayBhcyBuZXcgcmVjb3JkIGZvciBjb3B5XG4gICAgICAgICAgICAgICAgICAgIHJlc3BvbnNlLmRhdGEuX2lzTmV3ID0gdHJ1ZTtcblxuICAgICAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnBvcHVsYXRlRm9ybShyZXNwb25zZS5kYXRhKTtcblxuICAgICAgICAgICAgICAgICAgICAvLyBGb3IgY29waWVzLCBjbGVhciB0aGUgZGVmYXVsdCBleHRlbnNpb24gZm9yIHZhbGlkYXRpb25cbiAgICAgICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5kZWZhdWx0RXh0ZW5zaW9uID0gJyc7XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gUG9wdWxhdGUgbWVtYmVycyB0YWJsZVxuICAgICAgICAgICAgICAgICAgICBpZiAocmVzcG9uc2UuZGF0YS5tZW1iZXJzKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnBvcHVsYXRlTWVtYmVyc1RhYmxlKHJlc3BvbnNlLmRhdGEubWVtYmVycyk7XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIGVtcHR5IG1lbWJlciBzZWxlY3Rpb25cbiAgICAgICAgICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucmVmcmVzaE1lbWJlclNlbGVjdGlvbigpO1xuICAgICAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gTWFyayBmb3JtIGFzIGNoYW5nZWQgdG8gZW5hYmxlIHNhdmUgYnV0dG9uXG4gICAgICAgICAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAvLyBTaG93IGVycm9yIC0gQVBJIG11c3Qgd29ya1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBlcnJvck1lc3NhZ2UgPSByZXNwb25zZS5tZXNzYWdlcyAmJiByZXNwb25zZS5tZXNzYWdlcy5lcnJvciA/XG4gICAgICAgICAgICAgICAgICAgICAgICByZXNwb25zZS5tZXNzYWdlcy5lcnJvci5qb2luKCcsICcpIDpcbiAgICAgICAgICAgICAgICAgICAgICAgICdGYWlsZWQgdG8gY29weSBxdWV1ZSBkYXRhJztcbiAgICAgICAgICAgICAgICAgICAgVXNlck1lc3NhZ2Uuc2hvd0Vycm9yKFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChlcnJvck1lc3NhZ2UpKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIC8vIE5vcm1hbCBtb2RlIC0gbG9hZCBleGlzdGluZyByZWNvcmQgb3IgZ2V0IGRlZmF1bHQgZm9yIG5ld1xuICAgICAgICAgICAgQ2FsbFF1ZXVlc0FQSS5nZXRSZWNvcmQocmVjb3JkSWQsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZS5yZXN1bHQgJiYgcmVzcG9uc2UuZGF0YSkge1xuICAgICAgICAgICAgICAgICAgICAvLyBNYXJrIGFzIG5ldyByZWNvcmQgaWYgd2UgZG9uJ3QgaGF2ZSBhbiBJRFxuICAgICAgICAgICAgICAgICAgICBpZiAoIXJlY29yZElkIHx8IHJlY29yZElkID09PSAnJykge1xuICAgICAgICAgICAgICAgICAgICAgICAgcmVzcG9uc2UuZGF0YS5faXNOZXcgPSB0cnVlO1xuICAgICAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5wb3B1bGF0ZUZvcm0ocmVzcG9uc2UuZGF0YSk7XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gU2V0IGRlZmF1bHQgZXh0ZW5zaW9uIGZvciBhdmFpbGFiaWxpdHkgY2hlY2tpbmdcbiAgICAgICAgICAgICAgICAgICAgaWYgKCFyZWNvcmRJZCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgLy8gRm9yIG5ldyByZWNvcmRzLCB1c2UgdGhlIG5ldyBleHRlbnNpb24gZm9yIHZhbGlkYXRpb25cbiAgICAgICAgICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuZGVmYXVsdEV4dGVuc2lvbiA9ICcnO1xuICAgICAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAgICAgLy8gRm9yIGV4aXN0aW5nIHJlY29yZHMsIHVzZSB0aGVpciBvcmlnaW5hbCBleHRlbnNpb25cbiAgICAgICAgICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuZGVmYXVsdEV4dGVuc2lvbiA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlJywgJ2V4dGVuc2lvbicpO1xuICAgICAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gUG9wdWxhdGUgbWVtYmVycyB0YWJsZVxuICAgICAgICAgICAgICAgICAgICBpZiAocmVzcG9uc2UuZGF0YS5tZW1iZXJzKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnBvcHVsYXRlTWVtYmVyc1RhYmxlKHJlc3BvbnNlLmRhdGEubWVtYmVycyk7XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIGVtcHR5IG1lbWJlciBzZWxlY3Rpb25cbiAgICAgICAgICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucmVmcmVzaE1lbWJlclNlbGVjdGlvbigpO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gU2hvdyBlcnJvciAtIEFQSSBtdXN0IHdvcmtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgZXJyb3JNZXNzYWdlID0gcmVzcG9uc2UubWVzc2FnZXMgJiYgcmVzcG9uc2UubWVzc2FnZXMuZXJyb3IgP1xuICAgICAgICAgICAgICAgICAgICAgICAgcmVzcG9uc2UubWVzc2FnZXMuZXJyb3Iuam9pbignLCAnKSA6XG4gICAgICAgICAgICAgICAgICAgICAgICAnRmFpbGVkIHRvIGxvYWQgcXVldWUgZGF0YSc7XG4gICAgICAgICAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dFcnJvcihTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZXJyb3JNZXNzYWdlKSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0IHJlY29yZCBJRCBmcm9tIFVSTFxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFJlY29yZCBJRCBvciBlbXB0eSBzdHJpbmcgZm9yIG5ldyByZWNvcmRcbiAgICAgKi9cbiAgICBnZXRSZWNvcmRJZCgpIHtcbiAgICAgICAgY29uc3QgdXJsUGFydHMgPSB3aW5kb3cubG9jYXRpb24ucGF0aG5hbWUuc3BsaXQoJy8nKTtcbiAgICAgICAgY29uc3QgbW9kaWZ5SW5kZXggPSB1cmxQYXJ0cy5pbmRleE9mKCdtb2RpZnknKTtcbiAgICAgICAgaWYgKG1vZGlmeUluZGV4ICE9PSAtMSAmJiB1cmxQYXJ0c1ttb2RpZnlJbmRleCArIDFdKSB7XG4gICAgICAgICAgICByZXR1cm4gdXJsUGFydHNbbW9kaWZ5SW5kZXggKyAxXTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gJyc7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFBvcHVsYXRlIGZvcm0gd2l0aCBkYXRhIGZyb20gUkVTVCBBUElcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gZGF0YSAtIEZvcm0gZGF0YSBmcm9tIEFQSVxuICAgICAqL1xuICAgIHBvcHVsYXRlRm9ybShkYXRhKSB7XG4gICAgICAgIC8vIFByZXBhcmUgZGF0YSBmb3IgU2VtYW50aWMgVUkgKGV4Y2x1ZGUgbWFudWFsbHkgaGFuZGxlZCBmaWVsZHMpXG4gICAgICAgIGNvbnN0IGRhdGFGb3JTZW1hbnRpY1VJID0gey4uLmRhdGF9O1xuICAgICAgICBjb25zdCBmaWVsZHNUb0hhbmRsZU1hbnVhbGx5ID0gW1xuICAgICAgICAgICAgJ25hbWUnLCAnZGVzY3JpcHRpb24nLCAnY2FsbGVyaWRfcHJlZml4JywgJ3N0cmF0ZWd5JyxcbiAgICAgICAgICAgICd0aW1lb3V0X2V4dGVuc2lvbicsICdyZWRpcmVjdF90b19leHRlbnNpb25faWZfZW1wdHknLFxuICAgICAgICAgICAgJ3JlZGlyZWN0X3RvX2V4dGVuc2lvbl9pZl91bmFuc3dlcmVkJywgJ3JlZGlyZWN0X3RvX2V4dGVuc2lvbl9pZl9yZXBlYXRfZXhjZWVkZWQnXG4gICAgICAgIF07XG4gICAgICAgIGZpZWxkc1RvSGFuZGxlTWFudWFsbHkuZm9yRWFjaChmaWVsZCA9PiB7XG4gICAgICAgICAgICBkZWxldGUgZGF0YUZvclNlbWFudGljVUlbZmllbGRdO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBVc2UgdW5pZmllZCBzaWxlbnQgcG9wdWxhdGlvbiBhcHByb2FjaFxuICAgICAgICBGb3JtLnBvcHVsYXRlRm9ybVNpbGVudGx5KGRhdGFGb3JTZW1hbnRpY1VJLCB7XG4gICAgICAgICAgICBiZWZvcmVQb3B1bGF0ZTogKGZvcm1EYXRhKSA9PiB7XG4gICAgICAgICAgICAgICAgLy8gSW5pdGlhbGl6ZSBkcm9wZG93bnMgZmlyc3Qgd2l0aCBmb3JtIGRhdGEgKG9ubHkgb25jZSlcbiAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmluaXRpYWxpemVEcm9wZG93bnNXaXRoRGF0YShkYXRhKTtcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBhZnRlclBvcHVsYXRlOiAoZm9ybURhdGEpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBNYW51YWxseSBwb3B1bGF0ZSB0ZXh0IGZpZWxkcyBkaXJlY3RseSAtIFJFU1QgQVBJIG5vdyByZXR1cm5zIHJhdyBkYXRhXG4gICAgICAgICAgICAgICAgY29uc3QgdGV4dEZpZWxkcyA9IFsnbmFtZScsICdkZXNjcmlwdGlvbicsICdjYWxsZXJpZF9wcmVmaXgnXTtcbiAgICAgICAgICAgICAgICB0ZXh0RmllbGRzLmZvckVhY2goZmllbGROYW1lID0+IHtcbiAgICAgICAgICAgICAgICAgICAgaWYgKGRhdGFbZmllbGROYW1lXSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICBjb25zdCAkZmllbGQgPSAkKGBpbnB1dFtuYW1lPVwiJHtmaWVsZE5hbWV9XCJdLCB0ZXh0YXJlYVtuYW1lPVwiJHtmaWVsZE5hbWV9XCJdYCk7XG4gICAgICAgICAgICAgICAgICAgICAgICBpZiAoJGZpZWxkLmxlbmd0aCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIFVzZSByYXcgZGF0YSBmcm9tIEFQSSAtIG5vIGRlY29kaW5nIG5lZWRlZFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICRmaWVsZC52YWwoZGF0YVtmaWVsZE5hbWVdKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIFN0cmF0ZWd5IGRyb3Bkb3duIHZhbHVlIGlzIHNldCBpbiBpbml0aWFsaXplU3RyYXRlZ3lEcm9wZG93blxuXG4gICAgICAgICAgICAgICAgLy8gSGFuZGxlIGV4dGVuc2lvbi1iYXNlZCBkcm9wZG93bnMgd2l0aCByZXByZXNlbnRhdGlvbnMgKGV4Y2VwdCB0aW1lb3V0X2V4dGVuc2lvbilcbiAgICAgICAgICAgICAgICAvLyBPbmx5IHBvcHVsYXRlIGlmIGRyb3Bkb3ducyBleGlzdCAodGhleSB3ZXJlIGNyZWF0ZWQgaW4gaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhEYXRhKVxuICAgICAgICAgICAgICAgIGlmICgkKCcjdGltZW91dF9leHRlbnNpb24tZHJvcGRvd24nKS5sZW5ndGgpIHtcbiAgICAgICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5wb3B1bGF0ZUV4dGVuc2lvbkRyb3Bkb3ducyhkYXRhKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gSGFuZGxlIHNvdW5kIGZpbGUgZHJvcGRvd25zIHdpdGggcmVwcmVzZW50YXRpb25zXG4gICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5wb3B1bGF0ZVNvdW5kRHJvcGRvd25zKGRhdGEpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIFVwZGF0ZSBleHRlbnNpb24gbnVtYmVyIGluIHJpYmJvbiBsYWJlbFxuICAgICAgICAgICAgICAgIGlmIChkYXRhLmV4dGVuc2lvbikge1xuICAgICAgICAgICAgICAgICAgICAkKCcjZXh0ZW5zaW9uLWRpc3BsYXknKS50ZXh0KGRhdGEuZXh0ZW5zaW9uKTtcbiAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAvLyBBdXRvLXJlc2l6ZSB0ZXh0YXJlYSBhZnRlciBkYXRhIGlzIGxvYWRlZFxuICAgICAgICAgICAgICAgIEZvcm1FbGVtZW50cy5vcHRpbWl6ZVRleHRhcmVhU2l6ZSgndGV4dGFyZWFbbmFtZT1cImRlc2NyaXB0aW9uXCJdJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBQb3B1bGF0ZSBleHRlbnNpb24tYmFzZWQgZHJvcGRvd25zIHVzaW5nIEV4dGVuc2lvblNlbGVjdG9yXG4gICAgICogQHBhcmFtIHtPYmplY3R9IGRhdGEgLSBGb3JtIGRhdGEgY29udGFpbmluZyBleHRlbnNpb24gcmVwcmVzZW50YXRpb25zXG4gICAgICovXG4gICAgcG9wdWxhdGVFeHRlbnNpb25Ecm9wZG93bnMoZGF0YSkge1xuICAgICAgICAvLyBFeHRlbnNpb25TZWxlY3RvciBoYW5kbGVzIHZhbHVlIHNldHRpbmcgYXV0b21hdGljYWxseSB3aGVuIGluaXRpYWxpemVkIHdpdGggZGF0YVxuICAgICAgICAvLyBObyBtYW51YWwgbWFuaXB1bGF0aW9uIG5lZWRlZCAtIEV4dGVuc2lvblNlbGVjdG9yIHRha2VzIGNhcmUgb2YgZXZlcnl0aGluZ1xuICAgIH0sXG5cblxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBzb3VuZCBmaWxlIGRyb3Bkb3ducyB3aXRoIGRhdGFcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gZGF0YSAtIEZvcm0gZGF0YSBjb250YWluaW5nIHNvdW5kIGZpbGUgcmVwcmVzZW50YXRpb25zXG4gICAgICovXG4gICAgcG9wdWxhdGVTb3VuZERyb3Bkb3ducyhkYXRhKSB7XG4gICAgICAgIC8vIEluaXRpYWxpemUgcGVyaW9kaWMgYW5ub3VuY2Ugc291bmQgZmlsZSBzZWxlY3RvciB3aXRoIGRhdGFcbiAgICAgICAgU291bmRGaWxlU2VsZWN0b3IuaW5pdCgncGVyaW9kaWNfYW5ub3VuY2Vfc291bmRfaWQnLCB7XG4gICAgICAgICAgICBjYXRlZ29yeTogJ2N1c3RvbScsXG4gICAgICAgICAgICBpbmNsdWRlRW1wdHk6IHRydWUsXG4gICAgICAgICAgICBkYXRhOiBkYXRhXG4gICAgICAgICAgICAvLyBvbkNoYW5nZSBub3QgbmVlZGVkIC0gZnVsbHkgYXV0b21hdGVkIGluIGJhc2UgY2xhc3NcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIE1PSCBzb3VuZCBmaWxlIHNlbGVjdG9yIHdpdGggZGF0YVxuICAgICAgICBTb3VuZEZpbGVTZWxlY3Rvci5pbml0KCdtb2hfc291bmRfaWQnLCB7XG4gICAgICAgICAgICBjYXRlZ29yeTogJ21vaCcsXG4gICAgICAgICAgICBpbmNsdWRlRW1wdHk6IHRydWUsXG4gICAgICAgICAgICBkYXRhOiBkYXRhXG4gICAgICAgICAgICAvLyBvbkNoYW5nZSBub3QgbmVlZGVkIC0gZnVsbHkgYXV0b21hdGVkIGluIGJhc2UgY2xhc3NcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFBvcHVsYXRlIG1lbWJlcnMgdGFibGUgd2l0aCBxdWV1ZSBtZW1iZXJzXG4gICAgICogQHBhcmFtIHtBcnJheX0gbWVtYmVycyAtIEFycmF5IG9mIHF1ZXVlIG1lbWJlcnNcbiAgICAgKi9cbiAgICBwb3B1bGF0ZU1lbWJlcnNUYWJsZShtZW1iZXJzKSB7XG4gICAgICAgIC8vIENsZWFyIGV4aXN0aW5nIG1lbWJlcnMgKGV4Y2VwdCB0ZW1wbGF0ZSlcbiAgICAgICAgJCgnLm1lbWJlci1yb3cnKS5yZW1vdmUoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEFkZCBlYWNoIG1lbWJlciB0byB0aGUgdGFibGVcbiAgICAgICAgbWVtYmVycy5mb3JFYWNoKChtZW1iZXIpID0+IHtcbiAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuYWRkTWVtYmVyVG9UYWJsZShtZW1iZXIuZXh0ZW5zaW9uLCBtZW1iZXIucmVwcmVzZW50IHx8IG1lbWJlci5leHRlbnNpb24pO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIFVwZGF0ZSB0YWJsZSB2aWV3IGFuZCBtZW1iZXIgc2VsZWN0aW9uXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QudXBkYXRlTWVtYmVyc1RhYmxlVmlldygpO1xuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnJlZnJlc2hNZW1iZXJTZWxlY3Rpb24oKTtcbiAgICAgICAgXG4gICAgICAgIC8vIFJlLWluaXRpYWxpemUgZGlydHkgY2hlY2tpbmcgQUZURVIgYWxsIGZvcm0gZGF0YSBpcyBwb3B1bGF0ZWRcbiAgICAgICAgaWYgKEZvcm0uZW5hYmxlRGlycml0eSkge1xuICAgICAgICAgICAgRm9ybS5pbml0aWFsaXplRGlycml0eSgpO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgIH0sXG5cblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZm9ybSB3aXRoIFJFU1QgQVBJIGNvbmZpZ3VyYXRpb25cbiAgICAgKi9cbiAgICBpbml0aWFsaXplRm9ybSgpIHtcbiAgICAgICAgLy8gQ29uZmlndXJlIEZvcm0uanMgZm9yIFJFU1QgQVBJXG4gICAgICAgIEZvcm0uJGZvcm1PYmogPSBjYWxsUXVldWVNb2RpZnlSZXN0LiRmb3JtT2JqO1xuICAgICAgICBGb3JtLnVybCA9ICcjJzsgLy8gTm90IHVzZWQgd2l0aCBSRVNUIEFQSVxuICAgICAgICBGb3JtLnZhbGlkYXRlUnVsZXMgPSBjYWxsUXVldWVNb2RpZnlSZXN0LnZhbGlkYXRlUnVsZXM7XG4gICAgICAgIEZvcm0uY2JCZWZvcmVTZW5kRm9ybSA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QuY2JCZWZvcmVTZW5kRm9ybTtcbiAgICAgICAgRm9ybS5jYkFmdGVyU2VuZEZvcm0gPSBjYWxsUXVldWVNb2RpZnlSZXN0LmNiQWZ0ZXJTZW5kRm9ybTtcbiAgICAgICAgXG4gICAgICAgIC8vIENvbmZpZ3VyZSBSRVNUIEFQSSBzZXR0aW5nc1xuICAgICAgICBGb3JtLmFwaVNldHRpbmdzLmVuYWJsZWQgPSB0cnVlO1xuICAgICAgICBGb3JtLmFwaVNldHRpbmdzLmFwaU9iamVjdCA9IENhbGxRdWV1ZXNBUEk7XG4gICAgICAgIEZvcm0uYXBpU2V0dGluZ3Muc2F2ZU1ldGhvZCA9ICdzYXZlUmVjb3JkJztcbiAgICAgICAgXG4gICAgICAgIC8vIFNldCByZWRpcmVjdCBVUkxzIGZvciBzYXZlIG1vZGVzXG4gICAgICAgIEZvcm0uYWZ0ZXJTdWJtaXRJbmRleFVybCA9IGAke2dsb2JhbFJvb3RVcmx9Y2FsbC1xdWV1ZXMvaW5kZXgvYDtcbiAgICAgICAgRm9ybS5hZnRlclN1Ym1pdE1vZGlmeVVybCA9IGAke2dsb2JhbFJvb3RVcmx9Y2FsbC1xdWV1ZXMvbW9kaWZ5L2A7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIGZvcm0gd2l0aCBhbGwgZmVhdHVyZXNcbiAgICAgICAgRm9ybS5pbml0aWFsaXplKCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgdG9vbHRpcHMgZm9yIGZvcm0gZmllbGRzIHVzaW5nIENhbGxRdWV1ZVRvb2x0aXBNYW5hZ2VyXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVRvb2x0aXBzKCkge1xuICAgICAgICAvLyBEZWxlZ2F0ZSB0b29sdGlwIGluaXRpYWxpemF0aW9uIHRvIENhbGxRdWV1ZVRvb2x0aXBNYW5hZ2VyXG4gICAgICAgIENhbGxRdWV1ZVRvb2x0aXBNYW5hZ2VyLmluaXRpYWxpemUoKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2FsbGJhY2sgYmVmb3JlIGZvcm0gc3VibWlzc2lvbiAtIHByZXBhcmUgZGF0YSBmb3IgQVBJXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHNldHRpbmdzIC0gRm9ybSBzdWJtaXNzaW9uIHNldHRpbmdzXG4gICAgICogQHJldHVybnMge09iamVjdHxmYWxzZX0gVXBkYXRlZCBzZXR0aW5ncyBvciBmYWxzZSB0byBwcmV2ZW50IHN1Ym1pc3Npb25cbiAgICAgKi9cbiAgICBjYkJlZm9yZVNlbmRGb3JtKHNldHRpbmdzKSB7XG4gICAgICAgIGxldCByZXN1bHQgPSBzZXR0aW5ncztcblxuICAgICAgICAvLyBHZXQgZm9ybSB2YWx1ZXMgKGZvbGxvd2luZyBJVlIgTWVudSBwYXR0ZXJuKVxuICAgICAgICByZXN1bHQuZGF0YSA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlcycpO1xuXG4gICAgICAgIC8vIENoZWNrIGlmIHRoaXMgaXMgYSBuZXcgcmVjb3JkIGFuZCBwYXNzIHRoZSBmbGFnIHRvIEFQSVxuICAgICAgICBjb25zdCByZWNvcmRJZCA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QuZ2V0UmVjb3JkSWQoKTtcbiAgICAgICAgaWYgKCFyZWNvcmRJZCB8fCByZWNvcmRJZCA9PT0gJycpIHtcbiAgICAgICAgICAgIHJlc3VsdC5kYXRhLl9pc05ldyA9IHRydWU7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBFeHBsaWNpdGx5IGNvbGxlY3QgY2hlY2tib3ggdmFsdWVzIHRvIGVuc3VyZSBib29sZWFuIHRydWUvZmFsc2UgdmFsdWVzIGFyZSBzZW50IHRvIEFQSVxuICAgICAgICAvLyBUaGlzIGVuc3VyZXMgdW5jaGVja2VkIGNoZWNrYm94ZXMgc2VuZCBmYWxzZSwgbm90IHVuZGVmaW5lZFxuICAgICAgICBjb25zdCBjaGVja2JveEZpZWxkcyA9IFtcbiAgICAgICAgICAgICdyZWNpdmVfY2FsbHNfd2hpbGVfb25fYV9jYWxsJyxcbiAgICAgICAgICAgICdhbm5vdW5jZV9wb3NpdGlvbicsIFxuICAgICAgICAgICAgJ2Fubm91bmNlX2hvbGRfdGltZSdcbiAgICAgICAgXTtcbiAgICAgICAgXG4gICAgICAgIGNoZWNrYm94RmllbGRzLmZvckVhY2goKGZpZWxkTmFtZSkgPT4ge1xuICAgICAgICAgICAgY29uc3QgJGNoZWNrYm94ID0gJChgLmNoZWNrYm94IGlucHV0W25hbWU9XCIke2ZpZWxkTmFtZX1cIl1gKTtcbiAgICAgICAgICAgIGlmICgkY2hlY2tib3gubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgcmVzdWx0LmRhdGFbZmllbGROYW1lXSA9ICRjaGVja2JveC5jbG9zZXN0KCcuY2hlY2tib3gnKS5jaGVja2JveCgnaXMgY2hlY2tlZCcpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBDb2xsZWN0IG1lbWJlcnMgZGF0YSB3aXRoIHByaW9yaXRpZXMgKGJhc2VkIG9uIHRhYmxlIG9yZGVyKVxuICAgICAgICBjb25zdCBtZW1iZXJzID0gW107XG4gICAgICAgICQoY2FsbFF1ZXVlTW9kaWZ5UmVzdC5tZW1iZXJSb3cpLmVhY2goKGluZGV4LCByb3cpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGV4dGVuc2lvbiA9ICQocm93KS5hdHRyKCdpZCcpO1xuICAgICAgICAgICAgaWYgKGV4dGVuc2lvbikge1xuICAgICAgICAgICAgICAgIG1lbWJlcnMucHVzaCh7XG4gICAgICAgICAgICAgICAgICAgIGV4dGVuc2lvbjogZXh0ZW5zaW9uLFxuICAgICAgICAgICAgICAgICAgICBwcmlvcml0eTogaW5kZXggKyAxLFxuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBBbiBlbXB0eSBxdWV1ZSBpcyBzYWZlIG9ubHkgd2hlbiBjYWxscyBoYXZlIGFuIGV4cGxpY2l0IGZhbGxiYWNrIHJvdXRlLlxuICAgICAgICBpZiAobWVtYmVycy5sZW5ndGggPT09IDAgJiYgIXJlc3VsdC5kYXRhLnJlZGlyZWN0X3RvX2V4dGVuc2lvbl9pZl9lbXB0eSkge1xuICAgICAgICAgICAgcmVzdWx0ID0gZmFsc2U7XG4gICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LiRlcnJvck1lc3NhZ2VzLmh0bWwoXG4gICAgICAgICAgICAgICAgYCR7Z2xvYmFsVHJhbnNsYXRlLmNxX1ZhbGlkYXRlTm9FeHRlbnNpb25zfS4gJHtnbG9iYWxUcmFuc2xhdGUuY3FfUmVkaXJlY3RUb0V4dGVuc2lvbklmRW10eVF1ZXVlfWBcbiAgICAgICAgICAgICk7XG4gICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LiRmb3JtT2JqLmFkZENsYXNzKCdlcnJvcicpO1xuICAgICAgICAgICAgcmV0dXJuIHJlc3VsdDtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEFkZCBtZW1iZXJzIHRvIGZvcm0gZGF0YVxuICAgICAgICByZXN1bHQuZGF0YS5tZW1iZXJzID0gbWVtYmVycztcblxuICAgICAgICByZXR1cm4gcmVzdWx0O1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDYWxsYmFjayBhZnRlciBmb3JtIHN1Ym1pc3Npb25cbiAgICAgKiBAcGFyYW0ge09iamVjdH0gcmVzcG9uc2UgLSBBUEkgcmVzcG9uc2VcbiAgICAgKi9cbiAgICBjYkFmdGVyU2VuZEZvcm0ocmVzcG9uc2UpIHtcbiAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCkge1xuICAgICAgICAgICAgLy8gVXBkYXRlIGRlZmF1bHQgZXh0ZW5zaW9uIGZvciBhdmFpbGFiaWxpdHkgY2hlY2tpbmdcbiAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuZGVmYXVsdEV4dGVuc2lvbiA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlJywgJ2V4dGVuc2lvbicpO1xuXG4gICAgICAgICAgICAvLyBGb3JtLmpzIHdpbGwgaGFuZGxlIGFsbCByZWRpcmVjdCBsb2dpYyBiYXNlZCBvbiBzdWJtaXRNb2RlXG4gICAgICAgIH1cbiAgICB9LFxufTtcblxuLyoqXG4gKiBDdXN0b20gdmFsaWRhdGlvbiBydWxlIGZvciBleHRlbnNpb24gYXZhaWxhYmlsaXR5XG4gKiBAcGFyYW0ge3N0cmluZ30gdmFsdWUgLSBGaWVsZCB2YWx1ZVxuICogQHBhcmFtIHtzdHJpbmd9IHBhcmFtZXRlciAtIFBhcmFtZXRlciBmb3IgdGhlIHJ1bGVcbiAqIEByZXR1cm5zIHtib29sZWFufSBUcnVlIGlmIHZhbGlkLCBmYWxzZSBvdGhlcndpc2VcbiAqL1xuJC5mbi5mb3JtLnNldHRpbmdzLnJ1bGVzLmV4aXN0UnVsZSA9ICh2YWx1ZSwgcGFyYW1ldGVyKSA9PiAkKGAjJHtwYXJhbWV0ZXJ9YCkuaGFzQ2xhc3MoJ2hpZGRlbicpO1xuXG4vKipcbiAqIEluaXRpYWxpemUgY2FsbCBxdWV1ZSBtb2RpZnkgZm9ybSBvbiBkb2N1bWVudCByZWFkeVxuICovXG4kKGRvY3VtZW50KS5yZWFkeSgoKSA9PiB7XG4gICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5pbml0aWFsaXplKCk7XG59KTtcbiJdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBTUEsbUJBQW1CLEdBQUc7RUFDeEI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtFQUNJQyxRQUFRLEVBQUUsSUFOYzs7RUFReEI7QUFDSjtBQUNBO0FBQ0E7RUFDSUMsVUFBVSxFQUFFLElBWlk7O0VBY3hCO0FBQ0o7QUFDQTtBQUNBO0VBQ0lDLGdCQUFnQixFQUFFLElBbEJNOztFQW9CeEI7QUFDSjtBQUNBO0FBQ0E7RUFDSUMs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