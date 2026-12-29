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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9DYWxsUXVldWVzL2NhbGxxdWV1ZS1tb2RpZnkuanMiXSwibmFtZXMiOlsiY2FsbFF1ZXVlTW9kaWZ5UmVzdCIsIiRmb3JtT2JqIiwiJGV4dGVuc2lvbiIsIiRleHRlbnNpb25zVGFibGUiLCIkZHJvcERvd25zIiwiJGFjY29yZGlvbnMiLCIkY2hlY2tCb3hlcyIsIiRlcnJvck1lc3NhZ2VzIiwiJGRlbGV0ZVJvd0J1dHRvbiIsImRlZmF1bHRFeHRlbnNpb24iLCJtZW1iZXJSb3ciLCJ2YWxpZGF0ZVJ1bGVzIiwibmFtZSIsImlkZW50aWZpZXIiLCJydWxlcyIsInR5cGUiLCJwcm9tcHQiLCJnbG9iYWxUcmFuc2xhdGUiLCJjcV9WYWxpZGF0ZU5hbWVFbXB0eSIsImV4dGVuc2lvbiIsImNxX1ZhbGlkYXRlRXh0ZW5zaW9uTnVtYmVyIiwiY3FfVmFsaWRhdGVFeHRlbnNpb25FbXB0eSIsImNxX1ZhbGlkYXRlRXh0ZW5zaW9uRG91YmxlIiwiaW5pdGlhbGl6ZSIsIiQiLCJpbml0aWFsaXplVUlDb21wb25lbnRzIiwiaW5pdGlhbGl6ZU1lbWJlcnNUYWJsZSIsImluaXRpYWxpemVFeHRlbnNpb25DaGVja2luZyIsImluaXRpYWxpemVEZXNjcmlwdGlvblRleHRhcmVhIiwiaW5pdGlhbGl6ZUZvcm0iLCJpbml0aWFsaXplVG9vbHRpcHMiLCJsb2FkRm9ybURhdGEiLCJhY2NvcmRpb24iLCJjaGVja2JveCIsIm5vdCIsImRyb3Bkb3duIiwiaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhEYXRhIiwiZGF0YSIsImluaXRpYWxpemVTdHJhdGVneURyb3Bkb3duIiwibGVuZ3RoIiwiRXh0ZW5zaW9uU2VsZWN0b3IiLCJkZXN0cm95IiwiY3VycmVudEV4dGVuc2lvbiIsImZvcm0iLCJleGNsdWRlRXh0ZW5zaW9ucyIsImluaXQiLCJpbmNsdWRlRW1wdHkiLCJhZGRpdGlvbmFsQ2xhc3NlcyIsIiRkcm9wZG93biIsIm9uQ2hhbmdlIiwidmFsdWUiLCJ1cGRhdGVTdHJhdGVneURlc2NyaXB0aW9uIiwicmVmcmVzaFByb2dyZXNzaXZlVGltZW91dFdhcm5pbmciLCJGb3JtIiwiZGF0YUNoYW5nZWQiLCJzdHJhdGVneSIsImluaXRpYWxWYWx1ZSIsInZhbCIsIm9mZiIsIm9uIiwia2V5IiwidGV4dCIsIiR3YXJuaW5nIiwiYWRkQ2xhc3MiLCJyZW1vdmVDbGFzcyIsIm1lbWJlckNvdW50Iiwic3RlcFNlY29uZHMiLCJwYXJzZUludCIsInF1ZXVlVGltZW91dCIsImVzdGltYXRlZCIsInRwbCIsImNxX2xpbmVhcl9wcm9ncmVzc2l2ZV90aW1lb3V0X3dhcm5pbmciLCJyZXBsYWNlIiwiZmluZCIsInRhYmxlRG5EIiwib25Ecm9wIiwidXBkYXRlTWVtYmVyUHJpb3JpdGllcyIsImRyYWdIYW5kbGUiLCJpbml0aWFsaXplRXh0ZW5zaW9uU2VsZWN0b3IiLCJpbml0aWFsaXplRGVsZXRlQnV0dG9ucyIsImFkZGVkIiwiYWRkTWVtYmVyVG9UYWJsZSIsInJlZnJlc2hNZW1iZXJTZWxlY3Rpb24iLCJzZWxlY3RlZE1lbWJlcnMiLCJlYWNoIiwiaW5kZXgiLCJyb3ciLCJwdXNoIiwiYXR0ciIsIiRleGlzdGluZ0Ryb3Bkb3duIiwicmVtb3ZlIiwiaW5zdGFuY2VzIiwidXBkYXRlTWVtYmVyc1RhYmxlVmlldyIsImNhbGxlcmlkIiwiY29uc29sZSIsIndhcm4iLCIkdGVtcGxhdGUiLCJsYXN0IiwiJG5ld1JvdyIsImNsb25lIiwic2hvdyIsImh0bWwiLCJTZWN1cml0eVV0aWxzIiwic2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMiLCJhZnRlciIsImUiLCJwcmV2ZW50RGVmYXVsdCIsIiRyb3ciLCJ0YXJnZXQiLCJjbG9zZXN0IiwidHJhbnNpdGlvbiIsInBsYWNlaG9sZGVyIiwiY3FfQWRkUXVldWVNZW1iZXJzIiwiYXBwZW5kIiwidGltZW91dElkIiwiY2xlYXJUaW1lb3V0Iiwic2V0VGltZW91dCIsIm5ld051bWJlciIsImNoZWNrRXh0ZW5zaW9uQXZhaWxhYmlsaXR5IiwiY3VycmVudERhdGEiLCJ0aW1lb3V0X2V4dGVuc2lvbiIsInRpbWVvdXRfZXh0ZW5zaW9uX3JlcHJlc2VudCIsIm9sZE51bWJlciIsIkV4dGVuc2lvbnNBUEkiLCJjaGVja0F2YWlsYWJpbGl0eSIsIkZvcm1FbGVtZW50cyIsIm9wdGltaXplVGV4dGFyZWFTaXplIiwicmVjb3JkSWQiLCJnZXRSZWNvcmRJZCIsInVybFBhcmFtcyIsIlVSTFNlYXJjaFBhcmFtcyIsIndpbmRvdyIsImxvY2F0aW9uIiwic2VhcmNoIiwiY29weVBhcmFtIiwiZ2V0IiwiQ2FsbFF1ZXVlc0FQSSIsImNhbGxDdXN0b21NZXRob2QiLCJpZCIsInJlc3BvbnNlIiwicmVzdWx0IiwiX2lzTmV3IiwicG9wdWxhdGVGb3JtIiwibWVtYmVycyIsInBvcHVsYXRlTWVtYmVyc1RhYmxlIiwiZXJyb3JNZXNzYWdlIiwibWVzc2FnZXMiLCJlcnJvciIsImpvaW4iLCJVc2VyTWVzc2FnZSIsInNob3dFcnJvciIsImVzY2FwZUh0bWwiLCJnZXRSZWNvcmQiLCJ1cmxQYXJ0cyIsInBhdGhuYW1lIiwic3BsaXQiLCJtb2RpZnlJbmRleCIsImluZGV4T2YiLCJkYXRhRm9yU2VtYW50aWNVSSIsImZpZWxkc1RvSGFuZGxlTWFudWFsbHkiLCJmb3JFYWNoIiwiZmllbGQiLCJwb3B1bGF0ZUZvcm1TaWxlbnRseSIsImJlZm9yZVBvcHVsYXRlIiwiZm9ybURhdGEiLCJhZnRlclBvcHVsYXRlIiwidGV4dEZpZWxkcyIsImZpZWxkTmFtZSIsInVuZGVmaW5lZCIsIiRmaWVsZCIsInBvcHVsYXRlRXh0ZW5zaW9uRHJvcGRvd25zIiwicG9wdWxhdGVTb3VuZERyb3Bkb3ducyIsIlNvdW5kRmlsZVNlbGVjdG9yIiwiY2F0ZWdvcnkiLCJtZW1iZXIiLCJyZXByZXNlbnQiLCJlbmFibGVEaXJyaXR5IiwiaW5pdGlhbGl6ZURpcnJpdHkiLCJ1cmwiLCJjYkJlZm9yZVNlbmRGb3JtIiwiY2JBZnRlclNlbmRGb3JtIiwiYXBpU2V0dGluZ3MiLCJlbmFibGVkIiwiYXBpT2JqZWN0Iiwic2F2ZU1ldGhvZCIsImFmdGVyU3VibWl0SW5kZXhVcmwiLCJnbG9iYWxSb290VXJsIiwiYWZ0ZXJTdWJtaXRNb2RpZnlVcmwiLCJDYWxsUXVldWVUb29sdGlwTWFuYWdlciIsInNldHRpbmdzIiwiY2hlY2tib3hGaWVsZHMiLCIkY2hlY2tib3giLCJwcmlvcml0eSIsInJlZGlyZWN0X3RvX2V4dGVuc2lvbl9pZl9lbXB0eSIsImNxX1ZhbGlkYXRlTm9FeHRlbnNpb25zIiwiY3FfUmVkaXJlY3RUb0V4dGVuc2lvbklmRW10eVF1ZXVlIiwiZm4iLCJleGlzdFJ1bGUiLCJwYXJhbWV0ZXIiLCJoYXNDbGFzcyIsImRvY3VtZW50IiwicmVhZHkiXSwibWFwcGluZ3MiOiI7Ozs7Ozs7O0FBQUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTs7QUFFQTs7QUFFQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQU1BLG1CQUFtQixHQUFHO0FBQ3hCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDSUMsRUFBQUEsUUFBUSxFQUFFLElBTmM7O0FBUXhCO0FBQ0o7QUFDQTtBQUNBO0FBQ0lDLEVBQUFBLFVBQVUsRUFBRSxJQVpZOztBQWN4QjtBQUNKO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSxnQkFBZ0IsRUFBRSxJQWxCTTs7QUFvQnhCO0FBQ0o7QUFDQTtBQUNBO0FBQ0lDLEVBQUFBLFVBQVUsRUFBRSxJQXhCWTs7QUEwQnhCO0FBQ0o7QUFDQTtBQUNBO0FBQ0lDLEVBQUFBLFdBQVcsRUFBRSxJQTlCVzs7QUFnQ3hCO0FBQ0o7QUFDQTtBQUNBO0FBQ0lDLEVBQUFBLFdBQVcsRUFBRSxJQXBDVzs7QUFzQ3hCO0FBQ0o7QUFDQTtBQUNBO0FBQ0lDLEVBQUFBLGNBQWMsRUFBRSxJQTFDUTs7QUE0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QUE3QixDQUFrQyxXQUFsQyxFQUErQyxXQUEvQyxDQUF2QyxDQUZpQixDQUlqQjtBQUNIO0FBQ0o7QUFyekJ1QixDQUE1QjtBQXd6QkE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUNBbkIsQ0FBQyxDQUFDNEssRUFBRixDQUFLekosSUFBTCxDQUFVa0osUUFBVixDQUFtQi9LLEtBQW5CLENBQXlCdUwsU0FBekIsR0FBcUMsVUFBQ25KLEtBQUQsRUFBUW9KLFNBQVI7QUFBQSxTQUFzQjlLLENBQUMsWUFBSzhLLFNBQUwsRUFBRCxDQUFtQkMsUUFBbkIsQ0FBNEIsUUFBNUIsQ0FBdEI7QUFBQSxDQUFyQztBQUVBO0FBQ0E7QUFDQTs7O0FBQ0EvSyxDQUFDLENBQUNnTCxRQUFELENBQUQsQ0FBWUMsS0FBWixDQUFrQixZQUFNO0FBQ3BCek0sRUFBQUEsbUJBQW1CLENBQUN1QixVQUFwQjtBQUNILENBRkQiLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyNSBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgZ2xvYmFsUm9vdFVybCwgZ2xvYmFsVHJhbnNsYXRlLCBDYWxsUXVldWVzQVBJLCBFeHRlbnNpb25zLCBGb3JtLCBTb3VuZEZpbGVTZWxlY3RvciwgVXNlck1lc3NhZ2UsIFNlY3VyaXR5VXRpbHMsIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIsIEV4dGVuc2lvblNlbGVjdG9yLCBDYWxsUXVldWVUb29sdGlwTWFuYWdlciwgRm9ybUVsZW1lbnRzICovXG5cbi8qKlxuICogTW9kZXJuIENhbGwgUXVldWUgRm9ybSBNYW5hZ2VtZW50IE1vZHVsZVxuICogXG4gKiBJbXBsZW1lbnRzIFJFU1QgQVBJIHYyIGludGVncmF0aW9uIHdpdGggaGlkZGVuIGlucHV0IHBhdHRlcm4sXG4gKiBmb2xsb3dpbmcgTWlrb1BCWCBzdGFuZGFyZHMgZm9yIHNlY3VyZSBmb3JtIGhhbmRsaW5nLlxuICogXG4gKiBGZWF0dXJlczpcbiAqIC0gUkVTVCBBUEkgaW50ZWdyYXRpb24gdXNpbmcgQ2FsbFF1ZXVlc0FQSVxuICogLSBIaWRkZW4gaW5wdXQgcGF0dGVybiBmb3IgZHJvcGRvd24gdmFsdWVzXG4gKiAtIFhTUyBwcm90ZWN0aW9uIHdpdGggU2VjdXJpdHlVdGlsc1xuICogLSBEcmFnLWFuZC1kcm9wIG1lbWJlcnMgdGFibGUgbWFuYWdlbWVudFxuICogLSBFeHRlbnNpb24gZXhjbHVzaW9uIGZvciB0aW1lb3V0IGRyb3Bkb3duXG4gKiAtIE5vIHN1Y2Nlc3MgbWVzc2FnZXMgZm9sbG93aW5nIE1pa29QQlggcGF0dGVybnNcbiAqIFxuICogQG1vZHVsZSBjYWxsUXVldWVNb2RpZnlSZXN0XG4gKi9cbmNvbnN0IGNhbGxRdWV1ZU1vZGlmeVJlc3QgPSB7XG4gICAgLyoqXG4gICAgICogRm9ybSBqUXVlcnkgb2JqZWN0LlxuICAgICAqIFJlc29sdmVkIGluIGluaXRpYWxpemUoKSDigJQgbXVzdCBub3QgY2FsbCAkKCkgYXQgbW9kdWxlLWxvYWQgdGltZS5cbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRmb3JtT2JqOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogRXh0ZW5zaW9uIG51bWJlciBpbnB1dCBmaWVsZFxuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGV4dGVuc2lvbjogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIE1lbWJlcnMgdGFibGUgZm9yIGRyYWctYW5kLWRyb3AgbWFuYWdlbWVudFxuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGV4dGVuc2lvbnNUYWJsZTogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIERyb3Bkb3duIFVJIGNvbXBvbmVudHNcbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRkcm9wRG93bnM6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBBY2NvcmRpb24gVUkgY29tcG9uZW50c1xuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGFjY29yZGlvbnM6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBDaGVja2JveCBVSSBjb21wb25lbnRzXG4gICAgICogQHR5cGUge2pRdWVyeX1cbiAgICAgKi9cbiAgICAkY2hlY2tCb3hlczogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIEVycm9yIG1lc3NhZ2VzIGNvbnRhaW5lclxuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGVycm9yTWVzc2FnZXM6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBEZWxldGUgcm93IGJ1dHRvbnNcbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRkZWxldGVSb3dCdXR0b246IG51bGwsXG5cblxuXG4gICAgLyoqXG4gICAgICogRGVmYXVsdCBleHRlbnNpb24gbnVtYmVyIGZvciBhdmFpbGFiaWxpdHkgY2hlY2tpbmdcbiAgICAgKiBAdHlwZSB7c3RyaW5nfVxuICAgICAqL1xuICAgIGRlZmF1bHRFeHRlbnNpb246ICcnLFxuXG5cbiAgICAvKipcbiAgICAgKiBNZW1iZXIgcm93IHNlbGVjdG9yXG4gICAgICogQHR5cGUge3N0cmluZ31cbiAgICAgKi9cbiAgICBtZW1iZXJSb3c6ICcjcXVldWUtZm9ybSAubWVtYmVyLXJvdycsXG5cbiAgICAvKipcbiAgICAgKiBWYWxpZGF0aW9uIHJ1bGVzIGZvciBmb3JtIGZpZWxkc1xuICAgICAqIEB0eXBlIHtPYmplY3R9XG4gICAgICovXG4gICAgdmFsaWRhdGVSdWxlczoge1xuICAgICAgICBuYW1lOiB7XG4gICAgICAgICAgICBpZGVudGlmaWVyOiAnbmFtZScsXG4gICAgICAgICAgICBydWxlczogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2VtcHR5JyxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUuY3FfVmFsaWRhdGVOYW1lRW1wdHksXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIF0sXG4gICAgICAgIH0sXG4gICAgICAgIGV4dGVuc2lvbjoge1xuICAgICAgICAgICAgaWRlbnRpZmllcjogJ2V4dGVuc2lvbicsXG4gICAgICAgICAgICBydWxlczogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ251bWJlcicsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLmNxX1ZhbGlkYXRlRXh0ZW5zaW9uTnVtYmVyLFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZW1wdHknLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5jcV9WYWxpZGF0ZUV4dGVuc2lvbkVtcHR5LFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZXhpc3RSdWxlW2V4dGVuc2lvbi1lcnJvcl0nLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5jcV9WYWxpZGF0ZUV4dGVuc2lvbkRvdWJsZSxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgXSxcbiAgICAgICAgfSxcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSB0aGUgY2FsbCBxdWV1ZSBmb3JtIG1hbmFnZW1lbnQgbW9kdWxlXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZSgpIHtcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZm9ybU9iaiA9ICQoJyNxdWV1ZS1mb3JtJyk7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGV4dGVuc2lvbiA9ICQoJyNleHRlbnNpb24nKTtcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZXh0ZW5zaW9uc1RhYmxlID0gJCgnI2V4dGVuc2lvbnNUYWJsZScpO1xuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LiRkcm9wRG93bnMgPSAkKCcjcXVldWUtZm9ybSAuZHJvcGRvd24nKTtcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kYWNjb3JkaW9ucyA9ICQoJyNxdWV1ZS1mb3JtIC51aS5hY2NvcmRpb24nKTtcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kY2hlY2tCb3hlcyA9ICQoJyNxdWV1ZS1mb3JtIC5jaGVja2JveCcpO1xuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LiRlcnJvck1lc3NhZ2VzID0gJCgnI2Zvcm0tZXJyb3ItbWVzc2FnZXMnKTtcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZGVsZXRlUm93QnV0dG9uID0gJCgnLmRlbGV0ZS1yb3ctYnV0dG9uJyk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBVSSBjb21wb25lbnRzIGZpcnN0XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuaW5pdGlhbGl6ZVVJQ29tcG9uZW50cygpO1xuICAgICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIG1lbWJlcnMgdGFibGUgd2l0aCBkcmFnLWFuZC1kcm9wXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuaW5pdGlhbGl6ZU1lbWJlcnNUYWJsZSgpO1xuICAgICAgICBcbiAgICAgICAgLy8gU2V0IHVwIGV4dGVuc2lvbiBhdmFpbGFiaWxpdHkgY2hlY2tpbmdcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5pbml0aWFsaXplRXh0ZW5zaW9uQ2hlY2tpbmcoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIFNldHVwIGF1dG8tcmVzaXplIGZvciBkZXNjcmlwdGlvbiB0ZXh0YXJlYVxuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmluaXRpYWxpemVEZXNjcmlwdGlvblRleHRhcmVhKCk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIGZvcm0gd2l0aCBSRVNUIEFQSSBzZXR0aW5ncyAoYmVmb3JlIGxvYWRpbmcgZGF0YSlcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5pbml0aWFsaXplRm9ybSgpO1xuICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSB0b29sdGlwcyBmb3IgZm9ybSBmaWVsZHNcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5pbml0aWFsaXplVG9vbHRpcHMoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIExvYWQgZm9ybSBkYXRhIHZpYSBSRVNUIEFQSSAobGFzdCwgYWZ0ZXIgYWxsIFVJIGlzIGluaXRpYWxpemVkKVxuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmxvYWRGb3JtRGF0YSgpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGJhc2ljIFVJIGNvbXBvbmVudHNcbiAgICAgKi9cbiAgICBpbml0aWFsaXplVUlDb21wb25lbnRzKCkge1xuICAgICAgICAvLyBJbml0aWFsaXplIFNlbWFudGljIFVJIGNvbXBvbmVudHNcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kYWNjb3JkaW9ucy5hY2NvcmRpb24oKTtcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kY2hlY2tCb3hlcy5jaGVja2JveCgpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgYmFzaWMgZHJvcGRvd25zIChub24tZXh0ZW5zaW9uIG9uZXMpXG4gICAgICAgIC8vIFN0cmF0ZWd5IGRyb3Bkb3duIGlzIG5vdyBpbml0aWFsaXplZCBzZXBhcmF0ZWx5XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGRyb3BEb3ducy5ub3QoJy5mb3J3YXJkaW5nLXNlbGVjdCcpLm5vdCgnLmV4dGVuc2lvbi1zZWxlY3QnKS5ub3QoJyNzdHJhdGVneS1kcm9wZG93bicpLmRyb3Bkb3duKCk7XG4gICAgfSxcblxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZHJvcGRvd25zIHdpdGggYWN0dWFsIGZvcm0gZGF0YSAoY2FsbGVkIGZyb20gcG9wdWxhdGVGb3JtKVxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBkYXRhIC0gRm9ybSBkYXRhIGZyb20gQVBJXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhEYXRhKGRhdGEpIHtcbiAgICAgICAgLy8gU3RyYXRlZ3kgZHJvcGRvd24gaXMgc2VydmVyLXJlbmRlcmVkLCBpbml0aWFsaXplIGFuZCBzZXQgdmFsdWUgZnJvbSBBUEkgZGF0YVxuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmluaXRpYWxpemVTdHJhdGVneURyb3Bkb3duKGRhdGEpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgdGltZW91dF9leHRlbnNpb24gZHJvcGRvd24gd2l0aCBleGNsdXNpb24gbG9naWNcbiAgICAgICAgaWYgKCEkKCcjdGltZW91dF9leHRlbnNpb24tZHJvcGRvd24nKS5sZW5ndGgpIHtcbiAgICAgICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmRlc3Ryb3koJ3RpbWVvdXRfZXh0ZW5zaW9uJyk7XG4gICAgICAgICAgICBjb25zdCBjdXJyZW50RXh0ZW5zaW9uID0gY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCAnZXh0ZW5zaW9uJyk7XG4gICAgICAgICAgICBjb25zdCBleGNsdWRlRXh0ZW5zaW9ucyA9IGN1cnJlbnRFeHRlbnNpb24gPyBbY3VycmVudEV4dGVuc2lvbl0gOiBbXTtcblxuICAgICAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuaW5pdCgndGltZW91dF9leHRlbnNpb24nLCB7XG4gICAgICAgICAgICAgICAgdHlwZTogJ3JvdXRpbmcnLFxuICAgICAgICAgICAgICAgIGV4Y2x1ZGVFeHRlbnNpb25zOiBleGNsdWRlRXh0ZW5zaW9ucyxcbiAgICAgICAgICAgICAgICBpbmNsdWRlRW1wdHk6IHRydWUsXG4gICAgICAgICAgICAgICAgYWRkaXRpb25hbENsYXNzZXM6IFsnZm9yd2FyZGluZy1zZWxlY3QnXSxcbiAgICAgICAgICAgICAgICBkYXRhOiBkYXRhXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEluaXRpYWxpemUgcmVkaXJlY3RfdG9fZXh0ZW5zaW9uX2lmX2VtcHR5IGRyb3Bkb3duXG4gICAgICAgIGlmICghJCgnI3JlZGlyZWN0X3RvX2V4dGVuc2lvbl9pZl9lbXB0eS1kcm9wZG93bicpLmxlbmd0aCkge1xuICAgICAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuaW5pdCgncmVkaXJlY3RfdG9fZXh0ZW5zaW9uX2lmX2VtcHR5Jywge1xuICAgICAgICAgICAgICAgIHR5cGU6ICdyb3V0aW5nJyxcbiAgICAgICAgICAgICAgICBpbmNsdWRlRW1wdHk6IHRydWUsXG4gICAgICAgICAgICAgICAgYWRkaXRpb25hbENsYXNzZXM6IFsnZm9yd2FyZGluZy1zZWxlY3QnXSxcbiAgICAgICAgICAgICAgICBkYXRhOiBkYXRhXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHN0cmF0ZWd5IGRyb3Bkb3duIGJlaGF2aW9yIChkcm9wZG93biBpcyBzZXJ2ZXItcmVuZGVyZWQpXG4gICAgICogQHBhcmFtIHtPYmplY3R9IGRhdGEgLSBGb3JtIGRhdGEgY29udGFpbmluZyBzdHJhdGVneSB2YWx1ZVxuICAgICAqL1xuICAgIGluaXRpYWxpemVTdHJhdGVneURyb3Bkb3duKGRhdGEgPSBudWxsKSB7XG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoJyNzdHJhdGVneS1kcm9wZG93bicpO1xuICAgICAgICBpZiAoJGRyb3Bkb3duLmxlbmd0aCA9PT0gMCkgcmV0dXJuO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgd2l0aCBzdGFuZGFyZCBGb21hbnRpYyBVSSAtIGl0J3MgYWxyZWFkeSByZW5kZXJlZCBieSBQSFBcbiAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKHtcbiAgICAgICAgICAgIG9uQ2hhbmdlOiAodmFsdWUpID0+IHtcbiAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnVwZGF0ZVN0cmF0ZWd5RGVzY3JpcHRpb24odmFsdWUpO1xuICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucmVmcmVzaFByb2dyZXNzaXZlVGltZW91dFdhcm5pbmcoKTtcbiAgICAgICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFNldCB0aGUgdmFsdWUgaWYgZGF0YSBpcyBwcm92aWRlZFxuICAgICAgICBpZiAoZGF0YSAmJiBkYXRhLnN0cmF0ZWd5KSB7XG4gICAgICAgICAgICAkZHJvcGRvd24uZHJvcGRvd24oJ3NldCBzZWxlY3RlZCcsIGRhdGEuc3RyYXRlZ3kpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gUmVuZGVyIGRlc2NyaXB0aW9uIGZvciB0aGUgY3VycmVudGx5IHNlbGVjdGVkIHN0cmF0ZWd5XG4gICAgICAgIGNvbnN0IGluaXRpYWxWYWx1ZSA9ICQoJyNzdHJhdGVneScpLnZhbCgpIHx8IChkYXRhICYmIGRhdGEuc3RyYXRlZ3kpIHx8ICdyaW5nYWxsJztcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC51cGRhdGVTdHJhdGVneURlc2NyaXB0aW9uKGluaXRpYWxWYWx1ZSk7XG5cbiAgICAgICAgLy8gUmVmcmVzaCB3YXJuaW5nIHdoZW4gdGltZW91dC9zZWNvbmRzX3RvX3JpbmcgZmllbGRzIGNoYW5nZVxuICAgICAgICAkKCcjc2Vjb25kc190b19yaW5nX2VhY2hfbWVtYmVyLCAjdGltZW91dF90b19yZWRpcmVjdF90b19leHRlbnNpb24nKVxuICAgICAgICAgICAgLm9mZignaW5wdXQucHJvZ3Jlc3NpdmVXYXJuIGNoYW5nZS5wcm9ncmVzc2l2ZVdhcm4nKVxuICAgICAgICAgICAgLm9uKCdpbnB1dC5wcm9ncmVzc2l2ZVdhcm4gY2hhbmdlLnByb2dyZXNzaXZlV2FybicsXG4gICAgICAgICAgICAgICAgKCkgPT4gY2FsbFF1ZXVlTW9kaWZ5UmVzdC5yZWZyZXNoUHJvZ3Jlc3NpdmVUaW1lb3V0V2FybmluZygpKTtcblxuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnJlZnJlc2hQcm9ncmVzc2l2ZVRpbWVvdXRXYXJuaW5nKCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSB0aGUgZGVzY3JpcHRpdmUgaGludCBzaG93biBiZWxvdyB0aGUgc3RyYXRlZ3kgZHJvcGRvd24uXG4gICAgICogUmVhZHMgdGhlIGxvbmcgZGVzY3JpcHRpb24gZnJvbSBnbG9iYWxUcmFuc2xhdGUuY3FfPHN0cmF0ZWd5Pi5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gc3RyYXRlZ3kgLSBTdHJhdGVneSBjb2RlIChlLmcuICdsaW5lYXJfcHJvZ3Jlc3NpdmUnKVxuICAgICAqL1xuICAgIHVwZGF0ZVN0cmF0ZWd5RGVzY3JpcHRpb24oc3RyYXRlZ3kpIHtcbiAgICAgICAgY29uc3Qga2V5ID0gYGNxXyR7c3RyYXRlZ3l9YDtcbiAgICAgICAgY29uc3QgdGV4dCA9IChnbG9iYWxUcmFuc2xhdGUgJiYgZ2xvYmFsVHJhbnNsYXRlW2tleV0pID8gZ2xvYmFsVHJhbnNsYXRlW2tleV0gOiAnJztcbiAgICAgICAgJCgnI3N0cmF0ZWd5LWRlc2NyaXB0aW9uLWhpbnQgLmRlc2NyaXB0aW9uLXRleHQnKS50ZXh0KHRleHQpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTaG93IGEgc29mdCwgbm9uLWJsb2NraW5nIHdhcm5pbmcgd2hlbiB0aGUgbGluZWFyX3Byb2dyZXNzaXZlIHN0cmF0ZWd5XG4gICAgICogaXMgc2VsZWN0ZWQgYW5kIHRoZSBxdWV1ZSdzIG92ZXJhbGwgdGltZW91dCBpcyBzaG9ydGVyIHRoYW4gdGhlIHRpbWVcbiAgICAgKiBuZWVkZWQgdG8gcmFtcCB1cCB0byB0aGUgbGFzdCBtZW1iZXJcbiAgICAgKiAoc2Vjb25kc190b19yaW5nX2VhY2hfbWVtYmVyIMOXIChtZW1iZXJzIOKIkiAxKSkuXG4gICAgICovXG4gICAgcmVmcmVzaFByb2dyZXNzaXZlVGltZW91dFdhcm5pbmcoKSB7XG4gICAgICAgIGNvbnN0ICR3YXJuaW5nID0gJCgnI3N0cmF0ZWd5LXByb2dyZXNzaXZlLXRpbWVvdXQtd2FybmluZycpO1xuICAgICAgICBpZiAoJHdhcm5pbmcubGVuZ3RoID09PSAwKSByZXR1cm47XG5cbiAgICAgICAgY29uc3Qgc3RyYXRlZ3kgPSAkKCcjc3RyYXRlZ3knKS52YWwoKTtcbiAgICAgICAgaWYgKHN0cmF0ZWd5ICE9PSAnbGluZWFyX3Byb2dyZXNzaXZlJykge1xuICAgICAgICAgICAgJHdhcm5pbmcuYWRkQ2xhc3MoJ2hpZGRlbicpLnJlbW92ZUNsYXNzKCd2aXNpYmxlJyk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCBtZW1iZXJDb3VudCA9ICQoJyNleHRlbnNpb25zVGFibGUgdGJvZHkgdHIubWVtYmVyLXJvdycpLmxlbmd0aDtcbiAgICAgICAgY29uc3Qgc3RlcFNlY29uZHMgPSBwYXJzZUludCgkKCcjc2Vjb25kc190b19yaW5nX2VhY2hfbWVtYmVyJykudmFsKCksIDEwKSB8fCAwO1xuICAgICAgICBjb25zdCBxdWV1ZVRpbWVvdXQgPSBwYXJzZUludCgkKCcjdGltZW91dF90b19yZWRpcmVjdF90b19leHRlbnNpb24nKS52YWwoKSwgMTApIHx8IDA7XG5cbiAgICAgICAgaWYgKG1lbWJlckNvdW50IDwgMiB8fCBzdGVwU2Vjb25kcyA8IDEgfHwgcXVldWVUaW1lb3V0IDwgMSkge1xuICAgICAgICAgICAgJHdhcm5pbmcuYWRkQ2xhc3MoJ2hpZGRlbicpLnJlbW92ZUNsYXNzKCd2aXNpYmxlJyk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCBlc3RpbWF0ZWQgPSBzdGVwU2Vjb25kcyAqIChtZW1iZXJDb3VudCAtIDEpO1xuICAgICAgICBpZiAocXVldWVUaW1lb3V0ID49IGVzdGltYXRlZCkge1xuICAgICAgICAgICAgJHdhcm5pbmcuYWRkQ2xhc3MoJ2hpZGRlbicpLnJlbW92ZUNsYXNzKCd2aXNpYmxlJyk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCB0cGwgPSAoZ2xvYmFsVHJhbnNsYXRlICYmIGdsb2JhbFRyYW5zbGF0ZS5jcV9saW5lYXJfcHJvZ3Jlc3NpdmVfdGltZW91dF93YXJuaW5nKVxuICAgICAgICAgICAgPyBnbG9iYWxUcmFuc2xhdGUuY3FfbGluZWFyX3Byb2dyZXNzaXZlX3RpbWVvdXRfd2FybmluZyA6ICcnO1xuICAgICAgICBjb25zdCB0ZXh0ID0gdHBsXG4gICAgICAgICAgICAucmVwbGFjZSgnJXRpbWVvdXQlJywgcXVldWVUaW1lb3V0KVxuICAgICAgICAgICAgLnJlcGxhY2UoJyVlc3RpbWF0ZWQlJywgZXN0aW1hdGVkKTtcbiAgICAgICAgJHdhcm5pbmcuZmluZCgnLndhcm5pbmctdGV4dCcpLnRleHQodGV4dCk7XG4gICAgICAgICR3YXJuaW5nLnJlbW92ZUNsYXNzKCdoaWRkZW4nKS5hZGRDbGFzcygndmlzaWJsZScpO1xuICAgIH0sXG5cblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgbWVtYmVycyB0YWJsZSB3aXRoIGRyYWctYW5kLWRyb3AgZnVuY3Rpb25hbGl0eVxuICAgICAqL1xuICAgIGluaXRpYWxpemVNZW1iZXJzVGFibGUoKSB7XG4gICAgICAgIC8vIEluaXRpYWxpemUgVGFibGVEbkQgZm9yIGRyYWctYW5kLWRyb3AgKHVzaW5nIGpxdWVyeS50YWJsZWRuZC5qcylcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZXh0ZW5zaW9uc1RhYmxlLnRhYmxlRG5EKHtcbiAgICAgICAgICAgIG9uRHJvcDogZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICAgICAgLy8gVHJpZ2dlciBmb3JtIGNoYW5nZSBub3RpZmljYXRpb25cbiAgICAgICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gVXBkYXRlIG1lbWJlciBwcmlvcml0aWVzIGJhc2VkIG9uIG5ldyBvcmRlciAoZm9yIGJhY2tlbmQgcHJvY2Vzc2luZylcbiAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnVwZGF0ZU1lbWJlclByaW9yaXRpZXMoKTtcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBkcmFnSGFuZGxlOiAnLmRyYWdIYW5kbGUnXG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgZXh0ZW5zaW9uIHNlbGVjdG9yIGZvciBhZGRpbmcgbmV3IG1lbWJlcnNcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5pbml0aWFsaXplRXh0ZW5zaW9uU2VsZWN0b3IoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIFNldCB1cCBkZWxldGUgYnV0dG9uIGhhbmRsZXJzXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuaW5pdGlhbGl6ZURlbGV0ZUJ1dHRvbnMoKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBleHRlbnNpb24gc2VsZWN0b3IgZHJvcGRvd24gZm9yIGFkZGluZyBtZW1iZXJzXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZUV4dGVuc2lvblNlbGVjdG9yKCkge1xuICAgICAgICAvLyBJbml0aWFsaXplIG1lbWJlciBzZWxlY3Rpb24gdXNpbmcgRXh0ZW5zaW9uU2VsZWN0b3JcbiAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuaW5pdCgnZXh0ZW5zaW9uc2VsZWN0Jywge1xuICAgICAgICAgICAgdHlwZTogJ3Bob25lcycsXG4gICAgICAgICAgICBpbmNsdWRlRW1wdHk6IGZhbHNlLFxuICAgICAgICAgICAgb25DaGFuZ2U6ICh2YWx1ZSwgdGV4dCkgPT4ge1xuICAgICAgICAgICAgICAgIGlmICh2YWx1ZSkge1xuICAgICAgICAgICAgICAgICAgICAvLyBBZGQgc2VsZWN0ZWQgbWVtYmVyIHRvIHRhYmxlICh3aXRoIGR1cGxpY2F0ZSBjaGVjaylcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgYWRkZWQgPSBjYWxsUXVldWVNb2RpZnlSZXN0LmFkZE1lbWJlclRvVGFibGUodmFsdWUsIHRleHQpO1xuICAgICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgICAgLy8gQ2xlYXIgZHJvcGRvd24gc2VsZWN0aW9uIGFuZCByZWZyZXNoXG4gICAgICAgICAgICAgICAgICAgICQoJyNleHRlbnNpb25zZWxlY3QtZHJvcGRvd24nKS5kcm9wZG93bignY2xlYXInKTtcbiAgICAgICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5yZWZyZXNoTWVtYmVyU2VsZWN0aW9uKCk7XG4gICAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgICAgICAvLyBPbmx5IHRyaWdnZXIgY2hhbmdlIGlmIG1lbWJlciB3YXMgYWN0dWFsbHkgYWRkZWRcbiAgICAgICAgICAgICAgICAgICAgaWYgKGFkZGVkICE9PSBmYWxzZSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogUmVmcmVzaCBtZW1iZXIgc2VsZWN0aW9uIGRyb3Bkb3duIHRvIGV4Y2x1ZGUgYWxyZWFkeSBzZWxlY3RlZCBtZW1iZXJzXG4gICAgICovXG4gICAgcmVmcmVzaE1lbWJlclNlbGVjdGlvbigpIHtcbiAgICAgICAgLy8gR2V0IGN1cnJlbnRseSBzZWxlY3RlZCBtZW1iZXJzXG4gICAgICAgIGNvbnN0IHNlbGVjdGVkTWVtYmVycyA9IFtdO1xuICAgICAgICAkKGNhbGxRdWV1ZU1vZGlmeVJlc3QubWVtYmVyUm93KS5lYWNoKChpbmRleCwgcm93KSA9PiB7XG4gICAgICAgICAgICBzZWxlY3RlZE1lbWJlcnMucHVzaCgkKHJvdykuYXR0cignaWQnKSk7XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gUHJvcGVybHkgZGVzdHJveSBleGlzdGluZyBkcm9wZG93biB0byBhdm9pZCBhbmltYXRpb24gZXJyb3JzXG4gICAgICAgIGNvbnN0ICRleGlzdGluZ0Ryb3Bkb3duID0gJCgnI2V4dGVuc2lvbnNlbGVjdC1kcm9wZG93bicpO1xuICAgICAgICBpZiAoJGV4aXN0aW5nRHJvcGRvd24ubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgLy8gU3RvcCBhbnkgb25nb2luZyBhbmltYXRpb25zIGFuZCBkZXN0cm95IGRyb3Bkb3duIGJlZm9yZSByZW1vdmFsXG4gICAgICAgICAgICAkZXhpc3RpbmdEcm9wZG93bi5kcm9wZG93bignZGVzdHJveScpO1xuICAgICAgICAgICAgJGV4aXN0aW5nRHJvcGRvd24ucmVtb3ZlKCk7XG4gICAgICAgIH1cbiAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuaW5zdGFuY2VzLmRlbGV0ZSgnZXh0ZW5zaW9uc2VsZWN0Jyk7IC8vIENsZWFyIGNhY2hlZCBpbnN0YW5jZVxuICAgICAgICBcbiAgICAgICAgLy8gUmVidWlsZCBkcm9wZG93biB3aXRoIGV4Y2x1c2lvbiB1c2luZyBFeHRlbnNpb25TZWxlY3RvclxuICAgICAgICBFeHRlbnNpb25TZWxlY3Rvci5pbml0KCdleHRlbnNpb25zZWxlY3QnLCB7XG4gICAgICAgICAgICB0eXBlOiAncGhvbmVzJyxcbiAgICAgICAgICAgIGluY2x1ZGVFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICBleGNsdWRlRXh0ZW5zaW9uczogc2VsZWN0ZWRNZW1iZXJzLFxuICAgICAgICAgICAgb25DaGFuZ2U6ICh2YWx1ZSwgdGV4dCkgPT4ge1xuICAgICAgICAgICAgICAgIGlmICh2YWx1ZSkge1xuICAgICAgICAgICAgICAgICAgICAvLyBBZGQgc2VsZWN0ZWQgbWVtYmVyIHRvIHRhYmxlICh3aXRoIGR1cGxpY2F0ZSBjaGVjaylcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgYWRkZWQgPSBjYWxsUXVldWVNb2RpZnlSZXN0LmFkZE1lbWJlclRvVGFibGUodmFsdWUsIHRleHQpO1xuICAgICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgICAgLy8gQ2xlYXIgZHJvcGRvd24gc2VsZWN0aW9uIGFuZCByZWZyZXNoXG4gICAgICAgICAgICAgICAgICAgICQoJyNleHRlbnNpb25zZWxlY3QtZHJvcGRvd24nKS5kcm9wZG93bignY2xlYXInKTtcbiAgICAgICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5yZWZyZXNoTWVtYmVyU2VsZWN0aW9uKCk7XG4gICAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgICAgICAvLyBPbmx5IHRyaWdnZXIgY2hhbmdlIGlmIG1lbWJlciB3YXMgYWN0dWFsbHkgYWRkZWRcbiAgICAgICAgICAgICAgICAgICAgaWYgKGFkZGVkICE9PSBmYWxzZSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIFVwZGF0ZSB0YWJsZSB2aWV3XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QudXBkYXRlTWVtYmVyc1RhYmxlVmlldygpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBBZGQgYSBtZW1iZXIgdG8gdGhlIG1lbWJlcnMgdGFibGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZXh0ZW5zaW9uIC0gRXh0ZW5zaW9uIG51bWJlclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBjYWxsZXJpZCAtIENhbGxlciBJRC9OYW1lIG9yIEhUTUwgcmVwcmVzZW50YXRpb24gd2l0aCBpY29uc1xuICAgICAqL1xuICAgIGFkZE1lbWJlclRvVGFibGUoZXh0ZW5zaW9uLCBjYWxsZXJpZCkge1xuICAgICAgICAvLyBDaGVjayBpZiBtZW1iZXIgYWxyZWFkeSBleGlzdHNcbiAgICAgICAgaWYgKCQoY2FsbFF1ZXVlTW9kaWZ5UmVzdC5tZW1iZXJSb3cgKyAnIycgKyBleHRlbnNpb24pLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIGNvbnNvbGUud2FybihgTWVtYmVyICR7ZXh0ZW5zaW9ufSBhbHJlYWR5IGV4aXN0cyBpbiBxdWV1ZWApO1xuICAgICAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBHZXQgdGhlIHRlbXBsYXRlIHJvdyBhbmQgY2xvbmUgaXRcbiAgICAgICAgY29uc3QgJHRlbXBsYXRlID0gJCgnLm1lbWJlci1yb3ctdGVtcGxhdGUnKS5sYXN0KCk7XG4gICAgICAgIGNvbnN0ICRuZXdSb3cgPSAkdGVtcGxhdGUuY2xvbmUodHJ1ZSk7XG4gICAgICAgIFxuICAgICAgICAvLyBDb25maWd1cmUgdGhlIG5ldyByb3dcbiAgICAgICAgJG5ld1Jvd1xuICAgICAgICAgICAgLnJlbW92ZUNsYXNzKCdtZW1iZXItcm93LXRlbXBsYXRlJylcbiAgICAgICAgICAgIC5hZGRDbGFzcygnbWVtYmVyLXJvdycpXG4gICAgICAgICAgICAuYXR0cignaWQnLCBleHRlbnNpb24pXG4gICAgICAgICAgICAuc2hvdygpO1xuICAgICAgICBcbiAgICAgICAgLy8gS2VlcHMgaWNvbiBtYXJrdXAgbGlrZTogPGkgY2xhc3M9XCJpY29uc1wiPjxpIGNsYXNzPVwidXNlciBvdXRsaW5lIGljb25cIj48L2k+PC9pPlxuICAgICAgICAkbmV3Um93LmZpbmQoJy5jYWxsZXJpZCcpLmh0bWwoU2VjdXJpdHlVdGlscy5zYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyhjYWxsZXJpZCkpO1xuICAgICAgICBcbiAgICAgICAgLy8gQWRkIHRvIHRhYmxlXG4gICAgICAgIGlmICgkKGNhbGxRdWV1ZU1vZGlmeVJlc3QubWVtYmVyUm93KS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgICR0ZW1wbGF0ZS5hZnRlcigkbmV3Um93KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICQoY2FsbFF1ZXVlTW9kaWZ5UmVzdC5tZW1iZXJSb3cpLmxhc3QoKS5hZnRlcigkbmV3Um93KTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gVXBkYXRlIHByaW9yaXRpZXMgKGZvciBiYWNrZW5kIHByb2Nlc3NpbmcsIG5vdCBkaXNwbGF5ZWQpXG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QudXBkYXRlTWVtYmVyUHJpb3JpdGllcygpO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBtZW1iZXIgcHJpb3JpdGllcyBiYXNlZCBvbiB0YWJsZSBvcmRlciAoZm9yIGJhY2tlbmQgcHJvY2Vzc2luZylcbiAgICAgKi9cbiAgICB1cGRhdGVNZW1iZXJQcmlvcml0aWVzKCkge1xuICAgICAgICAvLyBQcmlvcml0aWVzIGFyZSBtYWludGFpbmVkIGZvciBiYWNrZW5kIHByb2Nlc3NpbmcgYnV0IG5vdCBkaXNwbGF5ZWQgaW4gVUlcbiAgICAgICAgLy8gVGhlIG9yZGVyIGluIHRoZSB0YWJsZSBkZXRlcm1pbmVzIHRoZSBwcmlvcml0eSB3aGVuIHNhdmluZ1xuICAgICAgICAkKGNhbGxRdWV1ZU1vZGlmeVJlc3QubWVtYmVyUm93KS5lYWNoKChpbmRleCwgcm93KSA9PiB7XG4gICAgICAgICAgICAvLyBTdG9yZSBwcmlvcml0eSBhcyBkYXRhIGF0dHJpYnV0ZSBmb3IgYmFja2VuZCBwcm9jZXNzaW5nXG4gICAgICAgICAgICAkKHJvdykuYXR0cignZGF0YS1wcmlvcml0eScsIGluZGV4ICsgMSk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIE1lbWJlciBjb3VudCBhZmZlY3RzIHRoZSBsaW5lYXJfcHJvZ3Jlc3NpdmUgcmFtcC11cCBlc3RpbWF0ZVxuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnJlZnJlc2hQcm9ncmVzc2l2ZVRpbWVvdXRXYXJuaW5nKCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZGVsZXRlIGJ1dHRvbiBoYW5kbGVyc1xuICAgICAqL1xuICAgIGluaXRpYWxpemVEZWxldGVCdXR0b25zKCkge1xuICAgICAgICAvLyBVc2UgZXZlbnQgZGVsZWdhdGlvbiBmb3IgZHluYW1pY2FsbHkgYWRkZWQgYnV0dG9uc1xuICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LiRmb3JtT2JqLm9uKCdjbGljaycsICcuZGVsZXRlLXJvdy1idXR0b24nLCAoZSkgPT4ge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBTdG9wIGFueSBhbmltYXRpb25zIGFuZCByZW1vdmUgdGhlIHJvd1xuICAgICAgICAgICAgY29uc3QgJHJvdyA9ICQoZS50YXJnZXQpLmNsb3Nlc3QoJ3RyJyk7XG4gICAgICAgICAgICAkcm93LnRyYW5zaXRpb24oJ3N0b3AnKS5yZW1vdmUoKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gVXBkYXRlIHByaW9yaXRpZXMgYW5kIHZpZXdcbiAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QudXBkYXRlTWVtYmVyUHJpb3JpdGllcygpO1xuICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5yZWZyZXNoTWVtYmVyU2VsZWN0aW9uKCk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVXBkYXRlIG1lbWJlcnMgdGFibGUgdmlldyB3aXRoIHBsYWNlaG9sZGVyIGlmIGVtcHR5XG4gICAgICovXG4gICAgdXBkYXRlTWVtYmVyc1RhYmxlVmlldygpIHtcbiAgICAgICAgY29uc3QgcGxhY2Vob2xkZXIgPSBgPHRyIGNsYXNzPVwicGxhY2Vob2xkZXItcm93XCI+PHRkIGNvbHNwYW49XCIzXCIgY2xhc3M9XCJjZW50ZXIgYWxpZ25lZFwiPiR7Z2xvYmFsVHJhbnNsYXRlLmNxX0FkZFF1ZXVlTWVtYmVyc308L3RkPjwvdHI+YDtcblxuICAgICAgICBpZiAoJChjYWxsUXVldWVNb2RpZnlSZXN0Lm1lbWJlclJvdykubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LiRleHRlbnNpb25zVGFibGUuZmluZCgndGJvZHkgLnBsYWNlaG9sZGVyLXJvdycpLnJlbW92ZSgpO1xuICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZXh0ZW5zaW9uc1RhYmxlLmZpbmQoJ3Rib2R5JykuYXBwZW5kKHBsYWNlaG9sZGVyKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGV4dGVuc2lvbnNUYWJsZS5maW5kKCd0Ym9keSAucGxhY2Vob2xkZXItcm93JykucmVtb3ZlKCk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBleHRlbnNpb24gYXZhaWxhYmlsaXR5IGNoZWNraW5nXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZUV4dGVuc2lvbkNoZWNraW5nKCkge1xuICAgICAgICAvLyBTZXQgdXAgZHluYW1pYyBhdmFpbGFiaWxpdHkgY2hlY2sgZm9yIGV4dGVuc2lvbiBudW1iZXIgdXNpbmcgbW9kZXJuIHZhbGlkYXRpb25cbiAgICAgICAgbGV0IHRpbWVvdXRJZDtcbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZXh0ZW5zaW9uLm9uKCdpbnB1dCcsICgpID0+IHtcbiAgICAgICAgICAgIC8vIENsZWFyIHByZXZpb3VzIHRpbWVvdXRcbiAgICAgICAgICAgIGlmICh0aW1lb3V0SWQpIHtcbiAgICAgICAgICAgICAgICBjbGVhclRpbWVvdXQodGltZW91dElkKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gU2V0IG5ldyB0aW1lb3V0IHdpdGggZGVsYXlcbiAgICAgICAgICAgIHRpbWVvdXRJZCA9IHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgICAgICAgIGNvbnN0IG5ld051bWJlciA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlJywgJ2V4dGVuc2lvbicpO1xuICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuY2hlY2tFeHRlbnNpb25BdmFpbGFiaWxpdHkoY2FsbFF1ZXVlTW9kaWZ5UmVzdC5kZWZhdWx0RXh0ZW5zaW9uLCBuZXdOdW1iZXIpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIFJlLWluaXRpYWxpemUgdGltZW91dF9leHRlbnNpb24gZHJvcGRvd24gd2l0aCBuZXcgZXhjbHVzaW9uXG4gICAgICAgICAgICAgICAgY29uc3QgJGRyb3Bkb3duID0gJCgnI3RpbWVvdXRfZXh0ZW5zaW9uLWRyb3Bkb3duJyk7XG4gICAgICAgICAgICAgICAgaWYgKCRkcm9wZG93bi5sZW5ndGgpIHtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgZXhjbHVkZUV4dGVuc2lvbnMgPSBuZXdOdW1iZXIgPyBbbmV3TnVtYmVyXSA6IFtdO1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBjdXJyZW50RGF0YSA9IHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHRpbWVvdXRfZXh0ZW5zaW9uOiAkKCcjdGltZW91dF9leHRlbnNpb24nKS52YWwoKSxcbiAgICAgICAgICAgICAgICAgICAgICAgIHRpbWVvdXRfZXh0ZW5zaW9uX3JlcHJlc2VudDogJGRyb3Bkb3duLmZpbmQoJy50ZXh0JykuaHRtbCgpXG4gICAgICAgICAgICAgICAgICAgIH07XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gUmVtb3ZlIG9sZCBkcm9wZG93biBhbmQgcmUtaW5pdGlhbGl6ZVxuICAgICAgICAgICAgICAgICAgICBFeHRlbnNpb25TZWxlY3Rvci5kZXN0cm95KCd0aW1lb3V0X2V4dGVuc2lvbicpO1xuICAgICAgICAgICAgICAgICAgICAkZHJvcGRvd24ucmVtb3ZlKCk7XG4gICAgICAgICAgICAgICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmluaXQoJ3RpbWVvdXRfZXh0ZW5zaW9uJywge1xuICAgICAgICAgICAgICAgICAgICAgICAgdHlwZTogJ3JvdXRpbmcnLFxuICAgICAgICAgICAgICAgICAgICAgICAgZXhjbHVkZUV4dGVuc2lvbnM6IGV4Y2x1ZGVFeHRlbnNpb25zLFxuICAgICAgICAgICAgICAgICAgICAgICAgaW5jbHVkZUVtcHR5OiB0cnVlLFxuICAgICAgICAgICAgICAgICAgICAgICAgYWRkaXRpb25hbENsYXNzZXM6IFsnZm9yd2FyZGluZy1zZWxlY3QnXSxcbiAgICAgICAgICAgICAgICAgICAgICAgIGRhdGE6IGN1cnJlbnREYXRhXG4gICAgICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0sIDUwMCk7XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDaGVjayBleHRlbnNpb24gYXZhaWxhYmlsaXR5IHVzaW5nIFJFU1QgQVBJXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG9sZE51bWJlciAtIE9yaWdpbmFsIGV4dGVuc2lvbiBudW1iZXJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmV3TnVtYmVyIC0gTmV3IGV4dGVuc2lvbiBudW1iZXIgdG8gY2hlY2tcbiAgICAgKi9cbiAgICBjaGVja0V4dGVuc2lvbkF2YWlsYWJpbGl0eShvbGROdW1iZXIsIG5ld051bWJlcikge1xuICAgICAgICBFeHRlbnNpb25zQVBJLmNoZWNrQXZhaWxhYmlsaXR5KG9sZE51bWJlciwgbmV3TnVtYmVyKTtcbiAgICB9LFxuXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGRlc2NyaXB0aW9uIHRleHRhcmVhIHdpdGggYXV0by1yZXNpemUgZnVuY3Rpb25hbGl0eVxuICAgICAqL1xuICAgIGluaXRpYWxpemVEZXNjcmlwdGlvblRleHRhcmVhKCkge1xuICAgICAgICAvLyBTZXR1cCBhdXRvLXJlc2l6ZSBmb3IgZGVzY3JpcHRpb24gdGV4dGFyZWEgd2l0aCBldmVudCBoYW5kbGVyc1xuICAgICAgICAkKCd0ZXh0YXJlYVtuYW1lPVwiZGVzY3JpcHRpb25cIl0nKS5vbignaW5wdXQgcGFzdGUga2V5dXAnLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIEZvcm1FbGVtZW50cy5vcHRpbWl6ZVRleHRhcmVhU2l6ZSgkKHRoaXMpKTtcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIExvYWQgZm9ybSBkYXRhIHZpYSBSRVNUIEFQSVxuICAgICAqL1xuICAgIGxvYWRGb3JtRGF0YSgpIHtcbiAgICAgICAgY29uc3QgcmVjb3JkSWQgPSBjYWxsUXVldWVNb2RpZnlSZXN0LmdldFJlY29yZElkKCk7XG4gICAgICAgIGNvbnN0IHVybFBhcmFtcyA9IG5ldyBVUkxTZWFyY2hQYXJhbXMod2luZG93LmxvY2F0aW9uLnNlYXJjaCk7XG4gICAgICAgIGNvbnN0IGNvcHlQYXJhbSA9IHVybFBhcmFtcy5nZXQoJ2NvcHknKTtcblxuICAgICAgICAvLyBDaGVjayBmb3IgY29weSBtb2RlIGZyb20gVVJMIHBhcmFtZXRlclxuICAgICAgICBpZiAoY29weVBhcmFtKSB7XG4gICAgICAgICAgICAvLyBVc2UgdGhlIG5ldyBSRVNUZnVsIGNvcHkgbWV0aG9kOiAvY2FsbC1xdWV1ZXMve2lkfTpjb3B5XG4gICAgICAgICAgICBDYWxsUXVldWVzQVBJLmNhbGxDdXN0b21NZXRob2QoJ2NvcHknLCB7aWQ6IGNvcHlQYXJhbX0sIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZS5yZXN1bHQgJiYgcmVzcG9uc2UuZGF0YSkge1xuICAgICAgICAgICAgICAgICAgICAvLyBNYXJrIGFzIG5ldyByZWNvcmQgZm9yIGNvcHlcbiAgICAgICAgICAgICAgICAgICAgcmVzcG9uc2UuZGF0YS5faXNOZXcgPSB0cnVlO1xuXG4gICAgICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucG9wdWxhdGVGb3JtKHJlc3BvbnNlLmRhdGEpO1xuXG4gICAgICAgICAgICAgICAgICAgIC8vIEZvciBjb3BpZXMsIGNsZWFyIHRoZSBkZWZhdWx0IGV4dGVuc2lvbiBmb3IgdmFsaWRhdGlvblxuICAgICAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmRlZmF1bHRFeHRlbnNpb24gPSAnJztcblxuICAgICAgICAgICAgICAgICAgICAvLyBQb3B1bGF0ZSBtZW1iZXJzIHRhYmxlXG4gICAgICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZS5kYXRhLm1lbWJlcnMpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucG9wdWxhdGVNZW1iZXJzVGFibGUocmVzcG9uc2UuZGF0YS5tZW1iZXJzKTtcbiAgICAgICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8vIEluaXRpYWxpemUgZW1wdHkgbWVtYmVyIHNlbGVjdGlvblxuICAgICAgICAgICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5yZWZyZXNoTWVtYmVyU2VsZWN0aW9uKCk7XG4gICAgICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgICAgICAvLyBNYXJrIGZvcm0gYXMgY2hhbmdlZCB0byBlbmFibGUgc2F2ZSBidXR0b25cbiAgICAgICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFNob3cgZXJyb3IgLSBBUEkgbXVzdCB3b3JrXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGVycm9yTWVzc2FnZSA9IHJlc3BvbnNlLm1lc3NhZ2VzICYmIHJlc3BvbnNlLm1lc3NhZ2VzLmVycm9yID9cbiAgICAgICAgICAgICAgICAgICAgICAgIHJlc3BvbnNlLm1lc3NhZ2VzLmVycm9yLmpvaW4oJywgJykgOlxuICAgICAgICAgICAgICAgICAgICAgICAgJ0ZhaWxlZCB0byBjb3B5IHF1ZXVlIGRhdGEnO1xuICAgICAgICAgICAgICAgICAgICBVc2VyTWVzc2FnZS5zaG93RXJyb3IoU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGVycm9yTWVzc2FnZSkpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgLy8gTm9ybWFsIG1vZGUgLSBsb2FkIGV4aXN0aW5nIHJlY29yZCBvciBnZXQgZGVmYXVsdCBmb3IgbmV3XG4gICAgICAgICAgICBDYWxsUXVldWVzQVBJLmdldFJlY29yZChyZWNvcmRJZCwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIE1hcmsgYXMgbmV3IHJlY29yZCBpZiB3ZSBkb24ndCBoYXZlIGFuIElEXG4gICAgICAgICAgICAgICAgICAgIGlmICghcmVjb3JkSWQgfHwgcmVjb3JkSWQgPT09ICcnKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICByZXNwb25zZS5kYXRhLl9pc05ldyA9IHRydWU7XG4gICAgICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnBvcHVsYXRlRm9ybShyZXNwb25zZS5kYXRhKTtcblxuICAgICAgICAgICAgICAgICAgICAvLyBTZXQgZGVmYXVsdCBleHRlbnNpb24gZm9yIGF2YWlsYWJpbGl0eSBjaGVja2luZ1xuICAgICAgICAgICAgICAgICAgICBpZiAoIXJlY29yZElkKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBGb3IgbmV3IHJlY29yZHMsIHVzZSB0aGUgbmV3IGV4dGVuc2lvbiBmb3IgdmFsaWRhdGlvblxuICAgICAgICAgICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5kZWZhdWx0RXh0ZW5zaW9uID0gJyc7XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBGb3IgZXhpc3RpbmcgcmVjb3JkcywgdXNlIHRoZWlyIG9yaWdpbmFsIGV4dGVuc2lvblxuICAgICAgICAgICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5kZWZhdWx0RXh0ZW5zaW9uID0gY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCAnZXh0ZW5zaW9uJyk7XG4gICAgICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgICAgICAvLyBQb3B1bGF0ZSBtZW1iZXJzIHRhYmxlXG4gICAgICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZS5kYXRhLm1lbWJlcnMpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucG9wdWxhdGVNZW1iZXJzVGFibGUocmVzcG9uc2UuZGF0YS5tZW1iZXJzKTtcbiAgICAgICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8vIEluaXRpYWxpemUgZW1wdHkgbWVtYmVyIHNlbGVjdGlvblxuICAgICAgICAgICAgICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5yZWZyZXNoTWVtYmVyU2VsZWN0aW9uKCk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAvLyBTaG93IGVycm9yIC0gQVBJIG11c3Qgd29ya1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBlcnJvck1lc3NhZ2UgPSByZXNwb25zZS5tZXNzYWdlcyAmJiByZXNwb25zZS5tZXNzYWdlcy5lcnJvciA/XG4gICAgICAgICAgICAgICAgICAgICAgICByZXNwb25zZS5tZXNzYWdlcy5lcnJvci5qb2luKCcsICcpIDpcbiAgICAgICAgICAgICAgICAgICAgICAgICdGYWlsZWQgdG8gbG9hZCBxdWV1ZSBkYXRhJztcbiAgICAgICAgICAgICAgICAgICAgVXNlck1lc3NhZ2Uuc2hvd0Vycm9yKFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChlcnJvck1lc3NhZ2UpKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBHZXQgcmVjb3JkIElEIGZyb20gVVJMXG4gICAgICogQHJldHVybnMge3N0cmluZ30gUmVjb3JkIElEIG9yIGVtcHR5IHN0cmluZyBmb3IgbmV3IHJlY29yZFxuICAgICAqL1xuICAgIGdldFJlY29yZElkKCkge1xuICAgICAgICBjb25zdCB1cmxQYXJ0cyA9IHdpbmRvdy5sb2NhdGlvbi5wYXRobmFtZS5zcGxpdCgnLycpO1xuICAgICAgICBjb25zdCBtb2RpZnlJbmRleCA9IHVybFBhcnRzLmluZGV4T2YoJ21vZGlmeScpO1xuICAgICAgICBpZiAobW9kaWZ5SW5kZXggIT09IC0xICYmIHVybFBhcnRzW21vZGlmeUluZGV4ICsgMV0pIHtcbiAgICAgICAgICAgIHJldHVybiB1cmxQYXJ0c1ttb2RpZnlJbmRleCArIDFdO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybiAnJztcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogUG9wdWxhdGUgZm9ybSB3aXRoIGRhdGEgZnJvbSBSRVNUIEFQSVxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBkYXRhIC0gRm9ybSBkYXRhIGZyb20gQVBJXG4gICAgICovXG4gICAgcG9wdWxhdGVGb3JtKGRhdGEpIHtcbiAgICAgICAgLy8gUHJlcGFyZSBkYXRhIGZvciBTZW1hbnRpYyBVSSAoZXhjbHVkZSBtYW51YWxseSBoYW5kbGVkIGZpZWxkcylcbiAgICAgICAgY29uc3QgZGF0YUZvclNlbWFudGljVUkgPSB7Li4uZGF0YX07XG4gICAgICAgIGNvbnN0IGZpZWxkc1RvSGFuZGxlTWFudWFsbHkgPSBbXG4gICAgICAgICAgICAnbmFtZScsICdkZXNjcmlwdGlvbicsICdjYWxsZXJpZF9wcmVmaXgnLCAnc3RyYXRlZ3knLFxuICAgICAgICAgICAgJ3RpbWVvdXRfZXh0ZW5zaW9uJywgJ3JlZGlyZWN0X3RvX2V4dGVuc2lvbl9pZl9lbXB0eScsXG4gICAgICAgICAgICAncmVkaXJlY3RfdG9fZXh0ZW5zaW9uX2lmX3VuYW5zd2VyZWQnLCAncmVkaXJlY3RfdG9fZXh0ZW5zaW9uX2lmX3JlcGVhdF9leGNlZWRlZCdcbiAgICAgICAgXTtcbiAgICAgICAgZmllbGRzVG9IYW5kbGVNYW51YWxseS5mb3JFYWNoKGZpZWxkID0+IHtcbiAgICAgICAgICAgIGRlbGV0ZSBkYXRhRm9yU2VtYW50aWNVSVtmaWVsZF07XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFVzZSB1bmlmaWVkIHNpbGVudCBwb3B1bGF0aW9uIGFwcHJvYWNoXG4gICAgICAgIEZvcm0ucG9wdWxhdGVGb3JtU2lsZW50bHkoZGF0YUZvclNlbWFudGljVUksIHtcbiAgICAgICAgICAgIGJlZm9yZVBvcHVsYXRlOiAoZm9ybURhdGEpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIGRyb3Bkb3ducyBmaXJzdCB3aXRoIGZvcm0gZGF0YSAob25seSBvbmNlKVxuICAgICAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhEYXRhKGRhdGEpO1xuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGFmdGVyUG9wdWxhdGU6IChmb3JtRGF0YSkgPT4ge1xuICAgICAgICAgICAgICAgIC8vIE1hbnVhbGx5IHBvcHVsYXRlIHRleHQgZmllbGRzIGRpcmVjdGx5IC0gUkVTVCBBUEkgbm93IHJldHVybnMgcmF3IGRhdGFcbiAgICAgICAgICAgICAgICBjb25zdCB0ZXh0RmllbGRzID0gWyduYW1lJywgJ2Rlc2NyaXB0aW9uJywgJ2NhbGxlcmlkX3ByZWZpeCddO1xuICAgICAgICAgICAgICAgIHRleHRGaWVsZHMuZm9yRWFjaChmaWVsZE5hbWUgPT4ge1xuICAgICAgICAgICAgICAgICAgICBpZiAoZGF0YVtmaWVsZE5hbWVdICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0ICRmaWVsZCA9ICQoYGlucHV0W25hbWU9XCIke2ZpZWxkTmFtZX1cIl0sIHRleHRhcmVhW25hbWU9XCIke2ZpZWxkTmFtZX1cIl1gKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmICgkZmllbGQubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gVXNlIHJhdyBkYXRhIGZyb20gQVBJIC0gbm8gZGVjb2RpbmcgbmVlZGVkXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJGZpZWxkLnZhbChkYXRhW2ZpZWxkTmFtZV0pO1xuICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gU3RyYXRlZ3kgZHJvcGRvd24gdmFsdWUgaXMgc2V0IGluIGluaXRpYWxpemVTdHJhdGVneURyb3Bkb3duXG5cbiAgICAgICAgICAgICAgICAvLyBIYW5kbGUgZXh0ZW5zaW9uLWJhc2VkIGRyb3Bkb3ducyB3aXRoIHJlcHJlc2VudGF0aW9ucyAoZXhjZXB0IHRpbWVvdXRfZXh0ZW5zaW9uKVxuICAgICAgICAgICAgICAgIC8vIE9ubHkgcG9wdWxhdGUgaWYgZHJvcGRvd25zIGV4aXN0ICh0aGV5IHdlcmUgY3JlYXRlZCBpbiBpbml0aWFsaXplRHJvcGRvd25zV2l0aERhdGEpXG4gICAgICAgICAgICAgICAgaWYgKCQoJyN0aW1lb3V0X2V4dGVuc2lvbi1kcm9wZG93bicpLmxlbmd0aCkge1xuICAgICAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnBvcHVsYXRlRXh0ZW5zaW9uRHJvcGRvd25zKGRhdGEpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBIYW5kbGUgc291bmQgZmlsZSBkcm9wZG93bnMgd2l0aCByZXByZXNlbnRhdGlvbnNcbiAgICAgICAgICAgICAgICBjYWxsUXVldWVNb2RpZnlSZXN0LnBvcHVsYXRlU291bmREcm9wZG93bnMoZGF0YSk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gVXBkYXRlIGV4dGVuc2lvbiBudW1iZXIgaW4gcmliYm9uIGxhYmVsXG4gICAgICAgICAgICAgICAgaWYgKGRhdGEuZXh0ZW5zaW9uKSB7XG4gICAgICAgICAgICAgICAgICAgICQoJyNleHRlbnNpb24tZGlzcGxheScpLnRleHQoZGF0YS5leHRlbnNpb24pO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIC8vIEF1dG8tcmVzaXplIHRleHRhcmVhIGFmdGVyIGRhdGEgaXMgbG9hZGVkXG4gICAgICAgICAgICAgICAgRm9ybUVsZW1lbnRzLm9wdGltaXplVGV4dGFyZWFTaXplKCd0ZXh0YXJlYVtuYW1lPVwiZGVzY3JpcHRpb25cIl0nKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFBvcHVsYXRlIGV4dGVuc2lvbi1iYXNlZCBkcm9wZG93bnMgdXNpbmcgRXh0ZW5zaW9uU2VsZWN0b3JcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gZGF0YSAtIEZvcm0gZGF0YSBjb250YWluaW5nIGV4dGVuc2lvbiByZXByZXNlbnRhdGlvbnNcbiAgICAgKi9cbiAgICBwb3B1bGF0ZUV4dGVuc2lvbkRyb3Bkb3ducyhkYXRhKSB7XG4gICAgICAgIC8vIEV4dGVuc2lvblNlbGVjdG9yIGhhbmRsZXMgdmFsdWUgc2V0dGluZyBhdXRvbWF0aWNhbGx5IHdoZW4gaW5pdGlhbGl6ZWQgd2l0aCBkYXRhXG4gICAgICAgIC8vIE5vIG1hbnVhbCBtYW5pcHVsYXRpb24gbmVlZGVkIC0gRXh0ZW5zaW9uU2VsZWN0b3IgdGFrZXMgY2FyZSBvZiBldmVyeXRoaW5nXG4gICAgfSxcblxuXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHNvdW5kIGZpbGUgZHJvcGRvd25zIHdpdGggZGF0YVxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBkYXRhIC0gRm9ybSBkYXRhIGNvbnRhaW5pbmcgc291bmQgZmlsZSByZXByZXNlbnRhdGlvbnNcbiAgICAgKi9cbiAgICBwb3B1bGF0ZVNvdW5kRHJvcGRvd25zKGRhdGEpIHtcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBwZXJpb2RpYyBhbm5vdW5jZSBzb3VuZCBmaWxlIHNlbGVjdG9yIHdpdGggZGF0YVxuICAgICAgICBTb3VuZEZpbGVTZWxlY3Rvci5pbml0KCdwZXJpb2RpY19hbm5vdW5jZV9zb3VuZF9pZCcsIHtcbiAgICAgICAgICAgIGNhdGVnb3J5OiAnY3VzdG9tJyxcbiAgICAgICAgICAgIGluY2x1ZGVFbXB0eTogdHJ1ZSxcbiAgICAgICAgICAgIGRhdGE6IGRhdGFcbiAgICAgICAgICAgIC8vIG9uQ2hhbmdlIG5vdCBuZWVkZWQgLSBmdWxseSBhdXRvbWF0ZWQgaW4gYmFzZSBjbGFzc1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgTU9IIHNvdW5kIGZpbGUgc2VsZWN0b3Igd2l0aCBkYXRhXG4gICAgICAgIFNvdW5kRmlsZVNlbGVjdG9yLmluaXQoJ21vaF9zb3VuZF9pZCcsIHtcbiAgICAgICAgICAgIGNhdGVnb3J5OiAnbW9oJyxcbiAgICAgICAgICAgIGluY2x1ZGVFbXB0eTogdHJ1ZSxcbiAgICAgICAgICAgIGRhdGE6IGRhdGFcbiAgICAgICAgICAgIC8vIG9uQ2hhbmdlIG5vdCBuZWVkZWQgLSBmdWxseSBhdXRvbWF0ZWQgaW4gYmFzZSBjbGFzc1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogUG9wdWxhdGUgbWVtYmVycyB0YWJsZSB3aXRoIHF1ZXVlIG1lbWJlcnNcbiAgICAgKiBAcGFyYW0ge0FycmF5fSBtZW1iZXJzIC0gQXJyYXkgb2YgcXVldWUgbWVtYmVyc1xuICAgICAqL1xuICAgIHBvcHVsYXRlTWVtYmVyc1RhYmxlKG1lbWJlcnMpIHtcbiAgICAgICAgLy8gQ2xlYXIgZXhpc3RpbmcgbWVtYmVycyAoZXhjZXB0IHRlbXBsYXRlKVxuICAgICAgICAkKCcubWVtYmVyLXJvdycpLnJlbW92ZSgpO1xuICAgICAgICBcbiAgICAgICAgLy8gQWRkIGVhY2ggbWVtYmVyIHRvIHRoZSB0YWJsZVxuICAgICAgICBtZW1iZXJzLmZvckVhY2goKG1lbWJlcikgPT4ge1xuICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5hZGRNZW1iZXJUb1RhYmxlKG1lbWJlci5leHRlbnNpb24sIG1lbWJlci5yZXByZXNlbnQgfHwgbWVtYmVyLmV4dGVuc2lvbik7XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gVXBkYXRlIHRhYmxlIHZpZXcgYW5kIG1lbWJlciBzZWxlY3Rpb25cbiAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC51cGRhdGVNZW1iZXJzVGFibGVWaWV3KCk7XG4gICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QucmVmcmVzaE1lbWJlclNlbGVjdGlvbigpO1xuICAgICAgICBcbiAgICAgICAgLy8gUmUtaW5pdGlhbGl6ZSBkaXJ0eSBjaGVja2luZyBBRlRFUiBhbGwgZm9ybSBkYXRhIGlzIHBvcHVsYXRlZFxuICAgICAgICBpZiAoRm9ybS5lbmFibGVEaXJyaXR5KSB7XG4gICAgICAgICAgICBGb3JtLmluaXRpYWxpemVEaXJyaXR5KCk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgfSxcblxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBmb3JtIHdpdGggUkVTVCBBUEkgY29uZmlndXJhdGlvblxuICAgICAqL1xuICAgIGluaXRpYWxpemVGb3JtKCkge1xuICAgICAgICAvLyBDb25maWd1cmUgRm9ybS5qcyBmb3IgUkVTVCBBUElcbiAgICAgICAgRm9ybS4kZm9ybU9iaiA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGZvcm1PYmo7XG4gICAgICAgIEZvcm0udXJsID0gJyMnOyAvLyBOb3QgdXNlZCB3aXRoIFJFU1QgQVBJXG4gICAgICAgIEZvcm0udmFsaWRhdGVSdWxlcyA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QudmFsaWRhdGVSdWxlcztcbiAgICAgICAgRm9ybS5jYkJlZm9yZVNlbmRGb3JtID0gY2FsbFF1ZXVlTW9kaWZ5UmVzdC5jYkJlZm9yZVNlbmRGb3JtO1xuICAgICAgICBGb3JtLmNiQWZ0ZXJTZW5kRm9ybSA9IGNhbGxRdWV1ZU1vZGlmeVJlc3QuY2JBZnRlclNlbmRGb3JtO1xuICAgICAgICBcbiAgICAgICAgLy8gQ29uZmlndXJlIFJFU1QgQVBJIHNldHRpbmdzXG4gICAgICAgIEZvcm0uYXBpU2V0dGluZ3MuZW5hYmxlZCA9IHRydWU7XG4gICAgICAgIEZvcm0uYXBpU2V0dGluZ3MuYXBpT2JqZWN0ID0gQ2FsbFF1ZXVlc0FQSTtcbiAgICAgICAgRm9ybS5hcGlTZXR0aW5ncy5zYXZlTWV0aG9kID0gJ3NhdmVSZWNvcmQnO1xuICAgICAgICBcbiAgICAgICAgLy8gU2V0IHJlZGlyZWN0IFVSTHMgZm9yIHNhdmUgbW9kZXNcbiAgICAgICAgRm9ybS5hZnRlclN1Ym1pdEluZGV4VXJsID0gYCR7Z2xvYmFsUm9vdFVybH1jYWxsLXF1ZXVlcy9pbmRleC9gO1xuICAgICAgICBGb3JtLmFmdGVyU3VibWl0TW9kaWZ5VXJsID0gYCR7Z2xvYmFsUm9vdFVybH1jYWxsLXF1ZXVlcy9tb2RpZnkvYDtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgZm9ybSB3aXRoIGFsbCBmZWF0dXJlc1xuICAgICAgICBGb3JtLmluaXRpYWxpemUoKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSB0b29sdGlwcyBmb3IgZm9ybSBmaWVsZHMgdXNpbmcgQ2FsbFF1ZXVlVG9vbHRpcE1hbmFnZXJcbiAgICAgKi9cbiAgICBpbml0aWFsaXplVG9vbHRpcHMoKSB7XG4gICAgICAgIC8vIERlbGVnYXRlIHRvb2x0aXAgaW5pdGlhbGl6YXRpb24gdG8gQ2FsbFF1ZXVlVG9vbHRpcE1hbmFnZXJcbiAgICAgICAgQ2FsbFF1ZXVlVG9vbHRpcE1hbmFnZXIuaW5pdGlhbGl6ZSgpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDYWxsYmFjayBiZWZvcmUgZm9ybSBzdWJtaXNzaW9uIC0gcHJlcGFyZSBkYXRhIGZvciBBUElcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gc2V0dGluZ3MgLSBGb3JtIHN1Ym1pc3Npb24gc2V0dGluZ3NcbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fGZhbHNlfSBVcGRhdGVkIHNldHRpbmdzIG9yIGZhbHNlIHRvIHByZXZlbnQgc3VibWlzc2lvblxuICAgICAqL1xuICAgIGNiQmVmb3JlU2VuZEZvcm0oc2V0dGluZ3MpIHtcbiAgICAgICAgbGV0IHJlc3VsdCA9IHNldHRpbmdzO1xuXG4gICAgICAgIC8vIEdldCBmb3JtIHZhbHVlcyAoZm9sbG93aW5nIElWUiBNZW51IHBhdHRlcm4pXG4gICAgICAgIHJlc3VsdC5kYXRhID0gY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWVzJyk7XG5cbiAgICAgICAgLy8gQ2hlY2sgaWYgdGhpcyBpcyBhIG5ldyByZWNvcmQgYW5kIHBhc3MgdGhlIGZsYWcgdG8gQVBJXG4gICAgICAgIGNvbnN0IHJlY29yZElkID0gY2FsbFF1ZXVlTW9kaWZ5UmVzdC5nZXRSZWNvcmRJZCgpO1xuICAgICAgICBpZiAoIXJlY29yZElkIHx8IHJlY29yZElkID09PSAnJykge1xuICAgICAgICAgICAgcmVzdWx0LmRhdGEuX2lzTmV3ID0gdHJ1ZTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEV4cGxpY2l0bHkgY29sbGVjdCBjaGVja2JveCB2YWx1ZXMgdG8gZW5zdXJlIGJvb2xlYW4gdHJ1ZS9mYWxzZSB2YWx1ZXMgYXJlIHNlbnQgdG8gQVBJXG4gICAgICAgIC8vIFRoaXMgZW5zdXJlcyB1bmNoZWNrZWQgY2hlY2tib3hlcyBzZW5kIGZhbHNlLCBub3QgdW5kZWZpbmVkXG4gICAgICAgIGNvbnN0IGNoZWNrYm94RmllbGRzID0gW1xuICAgICAgICAgICAgJ3JlY2l2ZV9jYWxsc193aGlsZV9vbl9hX2NhbGwnLFxuICAgICAgICAgICAgJ2Fubm91bmNlX3Bvc2l0aW9uJywgXG4gICAgICAgICAgICAnYW5ub3VuY2VfaG9sZF90aW1lJ1xuICAgICAgICBdO1xuICAgICAgICBcbiAgICAgICAgY2hlY2tib3hGaWVsZHMuZm9yRWFjaCgoZmllbGROYW1lKSA9PiB7XG4gICAgICAgICAgICBjb25zdCAkY2hlY2tib3ggPSAkKGAuY2hlY2tib3ggaW5wdXRbbmFtZT1cIiR7ZmllbGROYW1lfVwiXWApO1xuICAgICAgICAgICAgaWYgKCRjaGVja2JveC5sZW5ndGgpIHtcbiAgICAgICAgICAgICAgICByZXN1bHQuZGF0YVtmaWVsZE5hbWVdID0gJGNoZWNrYm94LmNsb3Nlc3QoJy5jaGVja2JveCcpLmNoZWNrYm94KCdpcyBjaGVja2VkJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIENvbGxlY3QgbWVtYmVycyBkYXRhIHdpdGggcHJpb3JpdGllcyAoYmFzZWQgb24gdGFibGUgb3JkZXIpXG4gICAgICAgIGNvbnN0IG1lbWJlcnMgPSBbXTtcbiAgICAgICAgJChjYWxsUXVldWVNb2RpZnlSZXN0Lm1lbWJlclJvdykuZWFjaCgoaW5kZXgsIHJvdykgPT4ge1xuICAgICAgICAgICAgY29uc3QgZXh0ZW5zaW9uID0gJChyb3cpLmF0dHIoJ2lkJyk7XG4gICAgICAgICAgICBpZiAoZXh0ZW5zaW9uKSB7XG4gICAgICAgICAgICAgICAgbWVtYmVycy5wdXNoKHtcbiAgICAgICAgICAgICAgICAgICAgZXh0ZW5zaW9uOiBleHRlbnNpb24sXG4gICAgICAgICAgICAgICAgICAgIHByaW9yaXR5OiBpbmRleCArIDEsXG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIEFuIGVtcHR5IHF1ZXVlIGlzIHNhZmUgb25seSB3aGVuIGNhbGxzIGhhdmUgYW4gZXhwbGljaXQgZmFsbGJhY2sgcm91dGUuXG4gICAgICAgIGlmIChtZW1iZXJzLmxlbmd0aCA9PT0gMCAmJiAhcmVzdWx0LmRhdGEucmVkaXJlY3RfdG9fZXh0ZW5zaW9uX2lmX2VtcHR5KSB7XG4gICAgICAgICAgICByZXN1bHQgPSBmYWxzZTtcbiAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGVycm9yTWVzc2FnZXMuaHRtbChcbiAgICAgICAgICAgICAgICBgJHtnbG9iYWxUcmFuc2xhdGUuY3FfVmFsaWRhdGVOb0V4dGVuc2lvbnN9LiAke2dsb2JhbFRyYW5zbGF0ZS5jcV9SZWRpcmVjdFRvRXh0ZW5zaW9uSWZFbXR5UXVldWV9YFxuICAgICAgICAgICAgKTtcbiAgICAgICAgICAgIGNhbGxRdWV1ZU1vZGlmeVJlc3QuJGZvcm1PYmouYWRkQ2xhc3MoJ2Vycm9yJyk7XG4gICAgICAgICAgICByZXR1cm4gcmVzdWx0O1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQWRkIG1lbWJlcnMgdG8gZm9ybSBkYXRhXG4gICAgICAgIHJlc3VsdC5kYXRhLm1lbWJlcnMgPSBtZW1iZXJzO1xuXG4gICAgICAgIHJldHVybiByZXN1bHQ7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGFmdGVyIGZvcm0gc3VibWlzc2lvblxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSByZXNwb25zZSAtIEFQSSByZXNwb25zZVxuICAgICAqL1xuICAgIGNiQWZ0ZXJTZW5kRm9ybShyZXNwb25zZSkge1xuICAgICAgICBpZiAocmVzcG9uc2UucmVzdWx0KSB7XG4gICAgICAgICAgICAvLyBVcGRhdGUgZGVmYXVsdCBleHRlbnNpb24gZm9yIGF2YWlsYWJpbGl0eSBjaGVja2luZ1xuICAgICAgICAgICAgY2FsbFF1ZXVlTW9kaWZ5UmVzdC5kZWZhdWx0RXh0ZW5zaW9uID0gY2FsbFF1ZXVlTW9kaWZ5UmVzdC4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCAnZXh0ZW5zaW9uJyk7XG5cbiAgICAgICAgICAgIC8vIEZvcm0uanMgd2lsbCBoYW5kbGUgYWxsIHJlZGlyZWN0IGxvZ2ljIGJhc2VkIG9uIHN1Ym1pdE1vZGVcbiAgICAgICAgfVxuICAgIH0sXG59O1xuXG4vKipcbiAqIEN1c3RvbSB2YWxpZGF0aW9uIHJ1bGUgZm9yIGV4dGVuc2lvbiBhdmFpbGFiaWxpdHlcbiAqIEBwYXJhbSB7c3RyaW5nfSB2YWx1ZSAtIEZpZWxkIHZhbHVlXG4gKiBAcGFyYW0ge3N0cmluZ30gcGFyYW1ldGVyIC0gUGFyYW1ldGVyIGZvciB0aGUgcnVsZVxuICogQHJldHVybnMge2Jvb2xlYW59IFRydWUgaWYgdmFsaWQsIGZhbHNlIG90aGVyd2lzZVxuICovXG4kLmZuLmZvcm0uc2V0dGluZ3MucnVsZXMuZXhpc3RSdWxlID0gKHZhbHVlLCBwYXJhbWV0ZXIpID0+ICQoYCMke3BhcmFtZXRlcn1gKS5oYXNDbGFzcygnaGlkZGVuJyk7XG5cbi8qKlxuICogSW5pdGlhbGl6ZSBjYWxsIHF1ZXVlIG1vZGlmeSBmb3JtIG9uIGRvY3VtZW50IHJlYWR5XG4gKi9cbiQoZG9jdW1lbnQpLnJlYWR5KCgpID0+IHtcbiAgICBjYWxsUXVldWVNb2RpZnlSZXN0LmluaXRpYWxpemUoKTtcbn0pO1xuIl19