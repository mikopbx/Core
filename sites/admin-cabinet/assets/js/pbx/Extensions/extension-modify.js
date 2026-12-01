"use strict";

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2023 Alexey Portnov and Nikolay Beketov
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

/* global globalRootUrl, globalTranslate, ExtensionsAPI, EmployeesAPI, Form,
 InputMaskPatterns, avatar, ExtensionModifyStatusMonitor, ClipboardJS, PasswordWidget, UserMessage, ACLHelper */

/**
 * The extension object.
 * Manages the operations and behaviors of the extension edit form
 *
 * @module extension
 */
var extension = {
  defaultEmail: '',
  defaultNumber: '',
  defaultMobileNumber: '',

  /**
   * Resolved in initialize() — must not call $() at module-load time.
   * @type {jQuery}
   */
  $number: null,
  $sip_secret: null,
  $mobile_number: null,
  $fwd_forwarding: null,
  $fwd_forwardingonbusy: null,
  $fwd_forwardingonunavailable: null,
  $email: null,
  $user_username: null,

  /**
   * Password widget instance.
   * @type {Object}
   */
  passwordWidget: null,

  /**
   * jQuery object for the form.
   * @type {jQuery}
   */
  $formObj: null,

  /**
   * jQuery object for the tabular menu.
   * @type {jQuery}
   */
  $tabMenuItems: null,

  /**
   * String for the forwarding select.
   * @type {string}
   */
  forwardingSelect: '#extensions-form .forwarding-select',

  /**
   * Validation rules for the form fields before submission.
   *
   * @type {object}
   */
  validateRules: {
    number: {
      identifier: 'number',
      rules: [{
        type: 'number',
        prompt: globalTranslate.ex_ValidateExtensionNumber
      }, {
        type: 'empty',
        prompt: globalTranslate.ex_ValidateNumberIsEmpty
      }, {
        type: 'existRule[number-error]',
        prompt: globalTranslate.ex_ValidateNumberIsDouble
      }]
    },
    mobile_number: {
      optional: true,
      identifier: 'mobile_number',
      rules: [{
        type: 'mask',
        prompt: globalTranslate.ex_ValidateMobileIsNotCorrect
      }, {
        type: 'existRule[mobile-number-error]',
        prompt: globalTranslate.ex_ValidateMobileNumberIsDouble
      }]
    },
    mobile_dialstring: {
      optional: true,
      identifier: 'mobile_dialstring',
      rules: [{
        // Same pattern as the REST API: the dial string is written into extensions.conf
        type: 'regExp',
        value: '/^(?:[0-9A-Za-z+*#\/._-]{1,255})?$/',
        prompt: globalTranslate.ex_ValidateDialstringPattern
      }]
    },
    user_email: {
      optional: true,
      identifier: 'user_email',
      rules: [{
        type: 'email',
        prompt: globalTranslate.ex_ValidateEmailEmpty
      }]
    },
    user_username: {
      identifier: 'user_username',
      rules: [{
        type: 'empty',
        prompt: globalTranslate.ex_ValidateUsernameEmpty
      }]
    },
    sip_secret: {
      identifier: 'sip_secret',
      rules: [{
        type: 'empty',
        prompt: globalTranslate.ex_ValidateSecretEmpty
      }, {
        type: 'minLength[5]',
        prompt: globalTranslate.ex_ValidateSecretWeak
      }, {
        type: 'passwordStrength',
        prompt: globalTranslate.ex_ValidatePasswordTooWeak
      }]
    },
    fwd_ringlength: {
      identifier: 'fwd_ringlength',
      depends: 'fwd_forwarding',
      rules: [{
        type: 'integer[3..180]',
        prompt: globalTranslate.ex_ValidateRingingBeforeForwardOutOfRange
      }]
    },
    fwd_forwarding: {
      optional: true,
      identifier: 'fwd_forwarding',
      rules: [{
        type: 'extensionRule',
        prompt: globalTranslate.ex_ValidateForwardingToBeFilled
      }, {
        type: 'different[number]',
        prompt: globalTranslate.ex_ValidateForwardingToBeDifferent
      }]
    },
    fwd_forwardingonbusy: {
      identifier: 'fwd_forwardingonbusy',
      rules: [{
        type: 'different[number]',
        prompt: globalTranslate.ex_ValidateForwardingToBeDifferent
      }]
    },
    fwd_forwardingonunavailable: {
      identifier: 'fwd_forwardingonunavailable',
      rules: [{
        type: 'different[number]',
        prompt: globalTranslate.ex_ValidateForwardingToBeDifferent
      }]
    }
  },

  /**
   * Initializes the extension form and its interactions.
   */
  initialize: function initialize() {
    // Resolve jQuery wrappers here — at module-load time jQuery may
    // not yet be defined (Sentry MIKOPBX-MG9 pattern).
    extension.$number = $('#number');
    extension.$sip_secret = $('#sip_secret');
    extension.$mobile_number = $('#mobile_number');
    extension.$mobile_dialstring = $('#mobile_dialstring');
    extension.$fwd_forwarding = $('#fwd_forwarding');
    extension.$fwd_forwardingonbusy = $('#fwd_forwardingonbusy');
    extension.$fwd_forwardingonunavailable = $('#fwd_forwardingonunavailable');
    extension.$email = $('#user_email');
    extension.$user_username = $('#user_username');
    extension.$formObj = $('#extensions-form');
    extension.$tabMenuItems = $('#extensions-menu .item'); // Default values will be set after REST API data is loaded
    // Initialize with empty values since forms are empty until API responds

    extension.defaultEmail = '';
    extension.defaultMobileNumber = '';
    extension.defaultNumber = ''; // Initialize tab menu items, accordions, and dropdown menus

    extension.$tabMenuItems.tab({
      history: true,
      historyType: 'hash'
    });
    $('#extensions-form .ui.accordion').accordion(); // Initialize popups for question icons and buttons

    $("i.question").popup();
    $('.popuped').popup(); // Prevent browser password manager for generated passwords

    extension.$sip_secret.on('focus', function () {
      $(this).attr('autocomplete', 'new-password');
    }); // Initialize the extension form

    extension.initializeForm(); // Add event handler for username change to update page title

    extension.$user_username.on('input', function () {
      var currentNumber = extension.$number.inputmask ? extension.$number.inputmask('unmaskedvalue') : extension.$number.val();
      extension.updatePageHeader($(this).val(), currentNumber);
    }); // Also update header when extension number changes

    extension.$number.on('input', function () {
      var currentUsername = extension.$user_username.val();
      var currentNumber = $(this).inputmask ? $(this).inputmask('unmaskedvalue') : $(this).val();
      extension.updatePageHeader(currentUsername, currentNumber);
    }); // Initialize tooltips for advanced settings using unified system

    if (typeof ExtensionTooltipManager !== 'undefined') {
      ExtensionTooltipManager.initialize();
    } else if (typeof extensionTooltipManager !== 'undefined') {
      // Fallback to old name if new class not available
      extensionTooltipManager.initialize();
    } // Apply ACL permissions to UI elements


    extension.applyACLPermissions(); // Load extension data via REST API

    extension.loadExtensionData();
  },

  /**
   * Apply ACL permissions to UI elements
   * Shows/hides buttons and form elements based on user permissions
   */
  applyACLPermissions: function applyACLPermissions() {
    // Check if ACL Helper is available
    if (typeof ACLHelper === 'undefined') {
      console.warn('ACLHelper is not available, skipping ACL checks');
      return;
    } // Apply permissions using ACLHelper


    ACLHelper.applyPermissions({
      save: {
        show: '#submitbutton, #dropdownSubmit',
        enable: '#extensions-form'
      },
      "delete": {
        show: '.delete-button, .two-steps-delete'
      }
    }); // Additional checks for specific actions

    if (!ACLHelper.canSave()) {
      // Disable form if user cannot save
      $('#extensions-form input, #extensions-form select, #extensions-form textarea').prop('readonly', true).addClass('disabled'); // Disable password widget

      if (extension.passwordWidget) {
        extension.passwordWidget.disable();
      } // Show info message


      var infoMessage = globalTranslate.ex_NoPermissionToModify || 'You do not have permission to modify extensions';
      UserMessage.showInformation(infoMessage);
    }
  },

  /**
   * Callback after paste mobile number from clipboard
   */
  cbOnMobileNumberBeforePaste: function cbOnMobileNumberBeforePaste(pastedValue) {
    return pastedValue;
  },

  /**
   * It is executed after a phone number has been entered completely.
   * It serves to check if there are any conflicts with existing phone numbers.
   */
  cbOnCompleteNumber: function cbOnCompleteNumber() {
    // Retrieve the entered phone number after removing any input mask
    var newNumber = extension.$number.inputmask('unmaskedvalue'); // Retrieve the user ID from the form

    var userId = extension.$formObj.form('get value', 'user_id'); // Call the `checkAvailability` function on `Extensions` object
    // to check whether the entered phone number is already in use.
    // Parameters: default number, new number, class name of error message (number), user id

    ExtensionsAPI.checkAvailability(extension.defaultNumber, newNumber, 'number', userId);
  },

  /**
   * It is executed once an email address has been completely entered.
   */
  cbOnCompleteEmail: function cbOnCompleteEmail() {
    // Retrieve the entered phone number after removing any input mask
    var newEmail = extension.$email.inputmask('unmaskedvalue'); // Retrieve the user ID from the form

    var userId = extension.$formObj.form('get value', 'user_id'); // Call the `checkAvailability` function on `UsersAPI` object
    // to check whether the entered email is already in use.
    // Parameters: default email, new email, class name of error message (email), user id

    UsersAPI.checkAvailability(extension.defaultEmail, newEmail, 'email', userId);
  },

  /**
   * Activated when entering a mobile phone number in the employee's profile.
   */
  cbOnCompleteMobileNumber: function cbOnCompleteMobileNumber() {
    // Get the new mobile number without any input mask
    var newMobileNumber = extension.$mobile_number.inputmask('unmaskedvalue'); // Get user ID from the form

    var userId = extension.$formObj.form('get value', 'user_id'); // Dynamic check to see if the selected mobile number is available

    ExtensionsAPI.checkAvailability(extension.defaultMobileNumber, newMobileNumber, 'mobile-number', userId); // Refill the mobile dialstring only when it was left at its default (equal to the old mobile number)
    // or empty. A user-defined dial string override must survive a mobile number change (issue #1081).

    var currentDialstring = extension.$formObj.form('get value', 'mobile_dialstring');

    if (currentDialstring === extension.defaultMobileNumber || currentDialstring.length === 0) {
      extension.$formObj.form('set value', 'mobile_dialstring', newMobileNumber);
    } // Check if the mobile number has changed


    if (newMobileNumber !== extension.defaultMobileNumber) {
      // Get the user's username from the form
      var userName = extension.$formObj.form('get value', 'user_username'); // Update forwarding fields that match the old mobile number

      var currentFwdForwarding = extension.$formObj.form('get value', 'fwd_forwarding');
      var currentFwdOnBusy = extension.$formObj.form('get value', 'fwd_forwardingonbusy');
      var currentFwdOnUnavailable = extension.$formObj.form('get value', 'fwd_forwardingonunavailable'); // Update fwd_forwarding if it matches old mobile number (including empty)

      if (currentFwdForwarding === extension.defaultMobileNumber) {
        // Set ring length if empty
        if (extension.$formObj.form('get value', 'fwd_ringlength').length === 0 || extension.$formObj.form('get value', 'fwd_ringlength') === "0") {
          extension.$formObj.form('set value', 'fwd_ringlength', 45);
        } // Use ExtensionSelector API for V5.0 unified pattern


        ExtensionSelector.setValue('fwd_forwarding', newMobileNumber, "".concat(userName, " <").concat(newMobileNumber, ">"));
      } // Update fwd_forwardingonbusy if it matches old mobile number (including empty)


      if (currentFwdOnBusy === extension.defaultMobileNumber) {
        // Use ExtensionSelector API for V5.0 unified pattern
        ExtensionSelector.setValue('fwd_forwardingonbusy', newMobileNumber, "".concat(userName, " <").concat(newMobileNumber, ">"));
      } // Update fwd_forwardingonunavailable if it matches old mobile number (including empty)


      if (currentFwdOnUnavailable === extension.defaultMobileNumber) {
        // Use ExtensionSelector API for V5.0 unified pattern
        ExtensionSelector.setValue('fwd_forwardingonunavailable', newMobileNumber, "".concat(userName, " <").concat(newMobileNumber, ">"));
      }
    } // Set the new mobile number as the default


    extension.defaultMobileNumber = newMobileNumber;
  },

  /**
   * Called when the mobile phone number is cleared in the employee card.
   */
  cbOnClearedMobileNumber: function cbOnClearedMobileNumber() {
    // Check current forwarding values before clearing
    var currentFwdForwarding = extension.$formObj.form('get value', 'fwd_forwarding');
    var currentFwdOnBusy = extension.$formObj.form('get value', 'fwd_forwardingonbusy');
    var currentFwdOnUnavailable = extension.$formObj.form('get value', 'fwd_forwardingonunavailable'); // Clear the 'mobile_dialstring' and 'mobile_number' fields in the form

    extension.$formObj.form('set value', 'mobile_dialstring', '');
    extension.$formObj.form('set value', 'mobile_number', ''); // Check if forwarding was set to the mobile number

    if (currentFwdForwarding === extension.defaultMobileNumber) {
      // If so, clear the 'fwd_ringlength' field and clear forwarding dropdown
      extension.$formObj.form('set value', 'fwd_ringlength', 0); // Use ExtensionSelector API for V5.0 unified pattern

      ExtensionSelector.clear('fwd_forwarding');
    } // Check if forwarding when busy was set to the mobile number


    if (currentFwdOnBusy === extension.defaultMobileNumber) {
      // Use ExtensionSelector API for V5.0 unified pattern
      ExtensionSelector.clear('fwd_forwardingonbusy');
    } // Check if forwarding when unavailable was set to the mobile number


    if (currentFwdOnUnavailable === extension.defaultMobileNumber) {
      // Use ExtensionSelector API for V5.0 unified pattern
      ExtensionSelector.clear('fwd_forwardingonunavailable');
    } // Clear the default mobile number


    extension.defaultMobileNumber = '';
  },

  /**
   * Initializes the input masks for the extension number and mobile number fields.
   *
   * The extension number mask length is driven by the API: it uses
   * `extension.extensionsLength` (populated from the server, no JavaScript default)
   * to build a `9{2,N}` digit mask, applied only when N is between 2 and 11.
   * Its `oncomplete` handler is debounced with a 500ms setTimeout (clearing any
   * pending timer) before invoking `cbOnCompleteNumber()`.
   *
   * Also configures the mobile number masks from `InputMaskPatterns`, a paste
   * handler, and a `val.override` event handler that temporarily removes the
   * mask so a value can be set programmatically (used by tests and automation).
   */
  initializeInputMasks: function initializeInputMasks() {
    // Set up number input mask with correct length from API
    var timeoutNumberId; // Always initialize mask based on extensions_length from API
    // No defaults in JavaScript - value must come from API

    if (extension.extensionsLength) {
      var extensionsLength = parseInt(extension.extensionsLength, 10);

      if (extensionsLength >= 2 && extensionsLength <= 11) {
        // Initialize mask with correct length and oncomplete handler
        extension.$number.inputmask({
          mask: "9{2,".concat(extensionsLength, "}"),
          placeholder: '_',
          oncomplete: function oncomplete() {
            // Clear the previous timer, if it exists
            if (timeoutNumberId) {
              clearTimeout(timeoutNumberId);
            } // Set a new timer with a delay of 0.5 seconds


            timeoutNumberId = setTimeout(function () {
              extension.cbOnCompleteNumber();
            }, 500);
          }
        });
      }
    }

    extension.$number.on('paste', function () {
      extension.cbOnCompleteNumber();
    }); // Set up the input masks for the mobile number input.
    //
    // The mask list is partitioned so that masks WITHOUT a leading "+" (plain national
    // and short-number formats) are matched before the per-country "+" masks. Combined
    // with the plain 7-digit formats in InputMaskPatterns, this lets short internal
    // numbers (5/6/7 digits) keep a plain format and complete/save instead of being
    // hijacked by a country-code mask (e.g. "+211-11-___-____") that never completes
    // and blocks the save (issue #1081 follow-up). Numbers longer than 7 digits, or any
    // value starting with "+", have no plain match left and fall through to the full
    // per-country international formatting automatically.

    var sortedMaskList = $.masksSort(InputMaskPatterns, ['#'], /[0-9]|#/, 'mask');
    var mobileMaskList = sortedMaskList.filter(function (item) {
      return item.mask.charAt(0) !== '+';
    }).concat(sortedMaskList.filter(function (item) {
      return item.mask.charAt(0) === '+';
    })); // Reusable (re)initialiser so the dial-string auto-fill below can re-apply the mask
    // to a freshly injected raw value without it being truncated by the previous mask.

    extension.initMobileMask = function () {
      extension.$mobile_number.inputmasks({
        inputmask: {
          definitions: {
            '#': {
              validator: '[0-9]',
              cardinality: 1
            }
          },
          oncleared: extension.cbOnClearedMobileNumber,
          oncomplete: extension.cbOnCompleteMobileNumber,
          showMaskOnHover: false
        },
        match: /[0-9]/,
        replace: '9',
        list: mobileMaskList,
        listKey: 'mask'
      });
    };

    extension.initMobileMask(); // Add handler for programmatic value changes (for tests and automation)

    var originalVal = $.fn.val;
    extension.$mobile_number.off('val.override').on('val.override', function () {
      var $this = $(this);
      var args = arguments; // If setting a value programmatically

      if (args.length > 0 && typeof args[0] === 'string') {
        var newValue = args[0]; // Temporarily remove mask

        if ($this.data('inputmask')) {
          $this.inputmask('remove');
        } // Set the value


        originalVal.apply(this, args); // Reapply mask after a short delay

        setTimeout(function () {
          $this.trigger('input');
        }, 10);
      }
    });
    extension.$mobile_number.on('paste', function (e) {
      e.preventDefault(); // Prevent default paste behavior
      // Get pasted data from clipboard

      var pastedData = ''; // Try to get data from clipboard event

      if (e.originalEvent && e.originalEvent.clipboardData && e.originalEvent.clipboardData.getData) {
        pastedData = e.originalEvent.clipboardData.getData('text');
      } else if (e.clipboardData && e.clipboardData.getData) {
        // Direct clipboardData access
        pastedData = e.clipboardData.getData('text');
      } else if (window.clipboardData && window.clipboardData.getData) {
        // For IE
        pastedData = window.clipboardData.getData('text');
      } // If we couldn't get clipboard data, don't process


      if (!pastedData) {
        return;
      } // Process the pasted data


      var processedData;

      if (pastedData.charAt(0) === '+') {
        // Keep '+' and remove other non-digit characters
        processedData = '+' + pastedData.slice(1).replace(/\D/g, '');
      } else {
        // Remove all non-digit characters
        processedData = pastedData.replace(/\D/g, '');
      } // Insert cleaned data into the input field


      var input = this;
      var start = input.selectionStart || 0;
      var end = input.selectionEnd || 0;
      var currentValue = $(input).val() || '';
      var newValue = currentValue.substring(0, start) + processedData + currentValue.substring(end); // Temporarily remove mask, set value, then reapply

      extension.$mobile_number.inputmask("remove");
      extension.$mobile_number.val(newValue); // Use setTimeout to ensure the value is set before reapplying mask

      setTimeout(function () {
        // Trigger input event to reapply the mask
        $(input).trigger('input');
      }, 10);
    }); // Set up the input mask for the email input

    var timeoutEmailId;
    extension.$email.inputmask('email', {
      oncomplete: function oncomplete() {
        // Clear the previous timer, if it exists
        if (timeoutEmailId) {
          clearTimeout(timeoutEmailId);
        } // Set a new timer with a delay of 0.5 seconds


        timeoutEmailId = setTimeout(function () {
          extension.cbOnCompleteEmail();
        }, 500);
      }
    });
    extension.$email.on('paste', function () {
      extension.cbOnCompleteEmail();
    }); //Attach a focusout event listener to the mobile number input

    extension.$mobile_number.focusout(function (e) {
      var phone = $(e.target).val().replace(/[^0-9]/g, "");

      if (phone === '') {
        $(e.target).val('');
      }
    }); // When the dial string override is filled while the mobile number is still empty,
    // copy it into the (empty) mobile number and let the mask engage. Without a mobile
    // number the backend drops the whole ExternalPhones row on save, silently clearing
    // the dial string the user just typed (issue #1081 follow-up).

    extension.$mobile_dialstring.on('change', function () {
      var dialstring = (this.value || '').trim();
      var currentMobile = extension.$mobile_number.data('inputmask') ? extension.$mobile_number.inputmask('unmaskedvalue') : extension.$mobile_number.val() || ''; // Only auto-fill from a plain phone-number dial string (optional leading "+").
      // A non-numeric dial string (e.g. "SIP/trunk/123") would be mangled by the
      // digit-only mask, so it is left untouched.

      if (/^\+?\d+$/.test(dialstring) && currentMobile === '') {
        // Remove the current mask, inject the raw value (so it is not truncated by a
        // shorter active mask), then re-initialise so the right mask is chosen and
        // formatting applied. 'change' keeps dependent handlers (availability) in sync.
        // NOTE: inputmasks('remove') nulls the `.inputmasks` method on the jQuery
        // object it is called on, so call it on a throwaway wrapper, not the cached one.
        $('#mobile_number').inputmasks('remove');
        extension.$mobile_number.val(dialstring);
        extension.initMobileMask();
        extension.$mobile_number.trigger('change');
      }
    });
  },

  /**
   * Generate a new SIP password.
   * Uses the PasswordWidget button like in AMI manager.
   */
  generateNewSipPassword: function generateNewSipPassword() {
    // Trigger password generation through the widget button (like in AMI)
    var $generateBtn = extension.$sip_secret.closest('.ui.input').find('button.generate-password');

    if ($generateBtn.length > 0) {
      $generateBtn.trigger('click');
    }
  },

  /**
   * Callback function to be called before the form is sent
   * @param {Object} settings - The current settings of the form
   * @returns {Object} - The updated settings of the form
   */
  cbBeforeSendForm: function cbBeforeSendForm(settings) {
    var result = settings;
    result.data.mobile_number = extension.$mobile_number.inputmask('unmaskedvalue'); // Remove form control fields that shouldn't be sent to server

    delete result.data.dirrty;
    delete result.data.submitMode;
    delete result.data.user_id; // Remove user_id field to prevent validation issues
    // Determine if this is a new record (check if we have a real ID)

    return result;
  },

  /**
   * Callback function to be called after the form has been sent.
   * @param {Object} response - The response from the server after the form is sent
   */
  cbAfterSendForm: function cbAfterSendForm(response) {
    if (response.result) {
      // Store the current extension number as the default number from response
      if (response.data && response.data.number) {
        extension.defaultNumber = response.data.number; // Update the phone representation with the new default number

        ExtensionsAPI.updatePhoneRepresent(extension.defaultNumber);
      } // Form.js will handle all redirect logic based on submitMode and response.reload from server

    } else {
      UserMessage.showMultiString(response.messages);
    }
  },

  /**
   * Initialize the form with custom settings for REST API integration
   */
  initializeForm: function initializeForm() {
    // Configure Form.js for REST API
    Form.$formObj = extension.$formObj;
    Form.url = '#'; // Not used with REST API

    Form.validateRules = extension.validateRules;
    Form.cbBeforeSendForm = extension.cbBeforeSendForm;
    Form.cbAfterSendForm = extension.cbAfterSendForm; // Configure REST API integration

    Form.apiSettings.enabled = true;
    Form.apiSettings.apiObject = EmployeesAPI;
    Form.apiSettings.saveMethod = 'saveRecord'; // Enable automatic checkbox to boolean conversion
    // This ensures checkbox values are sent as true/false instead of "on"/undefined

    Form.convertCheckboxesToBool = true; // Important settings for correct save modes operation

    Form.afterSubmitIndexUrl = "".concat(globalRootUrl, "extensions/index/");
    Form.afterSubmitModifyUrl = "".concat(globalRootUrl, "extensions/modify/");
    Form.initialize();
  },

  /**
   * V5.0 Architecture: Load extension data via REST API (similar to IVR menu pattern)
   */
  loadExtensionData: function loadExtensionData() {
    var recordId = extension.getRecordId(); // Use 'new' as ID for new records to get default values from server

    var apiId = recordId === '' ? 'new' : recordId; // Hide monitoring elements for new employees

    if (apiId === 'new') {
      $('#status').hide(); // Hide status label

      $('a[data-tab="status"]').hide(); // Hide monitoring tab
    }

    EmployeesAPI.getRecord(apiId, function (response) {
      if (response.result) {
        // Mark as new record if we don't have an ID (following CallQueues pattern)
        if (!recordId || recordId === '') {
          response.data._isNew = true;
        }

        extension.populateFormWithData(response.data); // Store default values after data load

        extension.defaultNumber = response.data.number || '';
        extension.defaultEmail = response.data.user_email || '';
        extension.defaultMobileNumber = response.data.mobile_number || '';
      } else {
        var _response$messages;

        // For new records, still initialize avatar even if API fails
        if (recordId === '') {
          avatar.initialize();
        }

        UserMessage.showError(((_response$messages = response.messages) === null || _response$messages === void 0 ? void 0 : _response$messages.error) || 'Failed to load extension data');
      }
    });
  },

  /**
   * Get record ID from URL (like IVR menu)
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
   * Populate form with data from REST API (V5.0 clean data architecture)
   */
  populateFormWithData: function populateFormWithData(data) {
    // Store extensions_length from API for use in initializeInputMasks
    // This value MUST come from API - no defaults in JS
    extension.extensionsLength = data.extensions_length; // Use unified silent population approach (same as IVR menu)

    Form.populateFormSilently(data, {
      afterPopulate: function afterPopulate(formData) {
        // Initialize dropdowns with V5.0 specialized classes - complete automation
        extension.initializeDropdownsWithCleanData(formData); // Update extension number in any UI elements if needed

        if (formData.number) {
          $('#extension-number-display').text(formData.number);
        } // Re-initialize avatar component after form population


        avatar.initialize(); // Set avatar URL dynamically from API data

        avatar.setAvatarUrl(formData.user_avatar); // Initialize extension modify status monitor after form is populated

        if (typeof ExtensionModifyStatusMonitor !== 'undefined') {
          ExtensionModifyStatusMonitor.initialize();
        } // Update page header with employee name and extension number


        extension.updatePageHeader(formData.user_username, formData.number); // Initialize password widget after data is loaded

        extension.initializePasswordWidget(formData); // Initialize input masks after data is loaded

        extension.initializeInputMasks();
      }
    }); // NOTE: Form.initializeDirrity() will be called automatically by Form.populateFormSilently()
  },

  /**
   * Initialize dropdowns with clean data - V5.0 Architecture
   * Uses specialized classes with complete automation (no onChange callbacks needed)
   */
  initializeDropdownsWithCleanData: function initializeDropdownsWithCleanData(data) {
    // Destroy existing forwarding dropdown instances before re-initialization
    // This ensures proper re-creation when form data is reloaded (e.g., after save)
    var forwardingFields = ['fwd_forwarding', 'fwd_forwardingonbusy', 'fwd_forwardingonunavailable'];
    forwardingFields.forEach(function (fieldName) {
      if (ExtensionSelector.instances.has(fieldName)) {
        ExtensionSelector.destroy(fieldName);
        var $dropdown = $("#".concat(fieldName, "-dropdown"));

        if ($dropdown.length) {
          $dropdown.remove();
        }
      }
    }); // Extension dropdowns with current extension exclusion - V5.0 specialized class

    ExtensionSelector.init('fwd_forwarding', {
      type: 'routing',
      excludeExtensions: [data.number],
      includeEmpty: true,
      data: data
    });
    ExtensionSelector.init('fwd_forwardingonbusy', {
      type: 'routing',
      excludeExtensions: [data.number],
      includeEmpty: true,
      data: data
    });
    ExtensionSelector.init('fwd_forwardingonunavailable', {
      type: 'routing',
      excludeExtensions: [data.number],
      includeEmpty: true,
      data: data
    }); // Network filter dropdown with API data - V5.0 base class

    DynamicDropdownBuilder.buildDropdown('sip_networkfilterid', data, {
      apiUrl: "/pbxcore/api/v3/network-filters:getForSelect?categories[]=SIP",
      placeholder: globalTranslate.ex_SelectNetworkFilter,
      cache: false
    }); // V5.0 architecture with empty form should not have HTML entities issues
    // Handle extension number changes - rebuild dropdowns with new exclusion

    extension.$number.off('change.dropdown').on('change.dropdown', function () {
      var newExtension = extension.$formObj.form('get value', 'number');

      if (newExtension) {
        // Update exclusions for forwarding dropdowns
        extension.updateForwardingDropdownsExclusion(newExtension);
      }
    });
    extension.initializeDtmfModeDropdown();
    extension.initializeTransportDropdown(data);
  },

  /**
   * Update forwarding dropdowns when extension number changes
   */
  updateForwardingDropdownsExclusion: function updateForwardingDropdownsExclusion(newExtension) {
    var forwardingFields = ['fwd_forwarding', 'fwd_forwardingonbusy', 'fwd_forwardingonunavailable'];
    forwardingFields.forEach(function (fieldName) {
      var currentValue = $("#".concat(fieldName)).val();
      var $dropdown = $("#".concat(fieldName, "-dropdown"));
      var currentText = $dropdown.find('.text').not('.default').html() || ''; // Destroy existing instance first

      ExtensionSelector.destroy(fieldName); // Remove old dropdown DOM element

      $dropdown.remove(); // Create new data object with current value for reinitializing

      var refreshData = {};
      refreshData[fieldName] = currentValue;
      refreshData["".concat(fieldName, "_represent")] = currentText; // Reinitialize with new exclusion

      ExtensionSelector.init(fieldName, {
        type: 'routing',
        excludeExtensions: [newExtension],
        includeEmpty: true,
        data: refreshData
      });
    });
  },

  /**
   * Initialize password widget after form data is loaded
   * This ensures validation only happens after password is populated from REST API
   * @param {Object} formData - The form data loaded from REST API
   */
  initializePasswordWidget: function initializePasswordWidget(formData) {
    if (!extension.$sip_secret.length) {
      return;
    } // Hide any legacy buttons if they exist


    $('.clipboard').hide();
    $('#show-hide-password').hide(); // Determine if this is a new extension (no ID) or existing one

    var isNewExtension = !formData.id || formData.id === '';
    var widget = PasswordWidget.init(extension.$sip_secret, {
      validation: PasswordWidget.VALIDATION.SOFT,
      // Soft validation - show warnings but allow submission
      generateButton: true,
      // Show generate button
      showPasswordButton: true,
      // Show show/hide password toggle
      clipboardButton: true,
      // Show copy to clipboard button
      showStrengthBar: true,
      // Show password strength bar
      showWarnings: true,
      // Show validation warnings
      validateOnInput: true,
      // Validate as user types
      checkOnLoad: true,
      // Always validate if password field has value
      minScore: 60,
      // Match the authoritative SIP threshold on the server
      generateLength: 20,
      // 20 chars max for Grandstream GDMS compatibility
      includeSpecial: false,
      // Exclude special characters for SIP compatibility
      onGenerate: function onGenerate(password) {
        // Trigger form change to enable save button
        Form.dataChanged();
      },
      onValidate: function onValidate(isValid, score, messages) {// Optional: Handle validation results if needed
        // The widget will handle visual feedback automatically
      }
    }); // Store widget instance for later use

    extension.passwordWidget = widget; // For new extensions only: auto-generate password if field is empty

    if (isNewExtension && extension.$sip_secret.val() === '') {
      setTimeout(function () {
        var $generateBtn = extension.$sip_secret.closest('.ui.input').find('button.generate-password');

        if ($generateBtn.length > 0) {
          $generateBtn.trigger('click');
        }
      }, 100);
    }
  },

  /**
   * Initialize DTMF mode dropdown with standard Fomantic UI (PHP-rendered)
   */
  initializeDtmfModeDropdown: function initializeDtmfModeDropdown() {
    var $dropdown = $('#sip_dtmfmode-dropdown');
    if ($dropdown.length === 0) return; // Initialize with standard Fomantic UI - it's already rendered by PHP

    $dropdown.dropdown({
      onChange: function onChange() {
        return Form.dataChanged();
      }
    });
  },

  /**
   * Initialize transport protocol dropdown with standard Fomantic UI (PHP-rendered)
   *
   * The deprecated "tls" option stays only for employees that already have it saved,
   * accompanied by a warning suggesting the "<number>-TLS" username instead.
   * @param {Object} data - Employee data from REST API
   */
  initializeTransportDropdown: function initializeTransportDropdown(data) {
    var $dropdown = $('#sip_transport-dropdown');
    if ($dropdown.length === 0) return;
    $('#sip-transport-tls-warning').remove();

    if (data.sip_transport === 'tls') {
      var message = globalTranslate.ex_SipTransportTlsDeprecated.replace(/%number%/g, $('<div>').text(data.number || '').html());
      $dropdown.closest('.field').after("<div id=\"sip-transport-tls-warning\" class=\"ui warning message visible\">".concat(message, "</div>"));
    } else {
      $dropdown.find('.menu .item[data-value="tls"]').remove();
    } // Initialize with standard Fomantic UI - it's already rendered by PHP


    $dropdown.dropdown({
      onChange: function onChange() {
        return Form.dataChanged();
      }
    });
  },

  /**
   * Update page header with employee name and extension number
   * @param {string} employeeName - Name of the employee
   * @param {string} extensionNumber - Extension number (optional)
   */
  updatePageHeader: function updatePageHeader(employeeName, extensionNumber) {
    var $header = $('h1 .content');

    if (employeeName && employeeName.trim() !== '') {
      // Existing employee with name: user-controlled values go in as text (GHSA-qhh5-4p3h-6jwx)
      var headerText = employeeName; // Add extension number if available

      if (extensionNumber && extensionNumber.trim() !== '') {
        headerText += " <".concat(extensionNumber, ">");
      }

      $header.empty().append($('<i>').addClass('user outline icon'), ' ', document.createTextNode(headerText));
    } else {
      // New employee or no name yet
      $header.html(globalTranslate.ex_CreateNewExtension);
    }
  }
};
/**
 * Define a custom rule for jQuery form validation named 'extensionRule'.
 * The rule checks if a forwarding number is selected but the ring length is zero or not set.
 * @returns {boolean} - The validation result. If forwarding is set and ring length is zero or not set, it returns false (invalid). Otherwise, it returns true (valid).
 */

$.fn.form.settings.rules.extensionRule = function () {
  // Get ring length and forwarding number from the form
  var fwdRingLength = extension.$formObj.form('get value', 'fwd_ringlength');
  var fwdForwarding = extension.$formObj.form('get value', 'fwd_forwarding'); // If forwarding number is set and ring length is zero or not set, return false (invalid)

  if (fwdForwarding.length > 0 && (fwdRingLength === 0 || fwdRingLength === '')) {
    return false;
  } // Otherwise, return true (valid)


  return true;
};
/**
 * Checks if the number is taken by another account
 * @returns {boolean} True if the parameter has the 'hidden' class, false otherwise
 */


$.fn.form.settings.rules.existRule = function (value, parameter) {
  return $("#".concat(parameter)).hasClass('hidden');
};

$.fn.form.settings.rules.passwordStrength = function () {
  if (!extension.passwordWidget) {
    return true; // Pass validation if widget not initialized
  }

  var value = extension.$sip_secret.val(); // An empty or masked (unchanged) existing password is not re-gated.

  if (!value || PasswordWidget.isMaskedPassword(value)) {
    return true;
  } // Gate on a synchronous local score of the CURRENT field value rather than the
  // async state.score. state.score is only written when the debounced/in-flight
  // validation callback completes, so reading it at submit time can see either a
  // not-yet-computed 0 (false reject) or a stale high score from a previously
  // validated stronger value (false accept). Scoring the current value here is
  // race-free; the server result still drives the live progress bar and warnings.


  return PasswordWidget.scorePasswordLocal(value) >= 60; // Match the server's SIP threshold
};
/**
 *  Initialize Employee form on document ready
 */


$(document).ready(function () {
  extension.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9FeHRlbnNpb25zL2V4dGVuc2lvbi1tb2RpZnkuanMiXSwibmFtZXMiOlsiZXh0ZW5zaW9uIiwiZGVmYXVsdEVtYWlsIiwiZGVmYXVsdE51bWJlciIsImRlZmF1bHRNb2JpbGVOdW1iZXIiLCIkbnVtYmVyIiwiJHNpcF9zZWNyZXQiLCIkbW9iaWxlX251bWJlciIsIiRmd2RfZm9yd2FyZGluZyIsIiRmd2RfZm9yd2FyZGluZ29uYnVzeSIsIiRmd2RfZm9yd2FyZGluZ29udW5hdmFpbGFibGUiLCIkZW1haWwiLCIkdXNlcl91c2VybmFtZSIsInBhc3N3b3JkV2lkZ2V0IiwiJGZvcm1PYmoiLCIkdGFiTWVudUl0ZW1zIiwiZm9yd2FyZGluZ1NlbGVjdCIsInZhbGlkYXRlUnVsZXMiLCJudW1iZXIiLCJpZGVudGlmaWVyIiwicnVsZXMiLCJ0eXBlIiwicHJvbXB0IiwiZ2xvYmFsVHJhbnNsYXRlIiwiZXhfVmFsaWRhdGVFeHRlbnNpb25OdW1iZXIiLCJleF9WYWxpZGF0ZU51bWJlcklzRW1wdHkiLCJleF9WYWxpZGF0ZU51bWJlcklzRG91YmxlIiwibW9iaWxlX251bWJlciIsIm9wdGlvbmFsIiwiZXhfVmFsaWRhdGVNb2JpbGVJc05vdENvcnJlY3QiLCJleF9WYWxpZGF0ZU1vYmlsZU51bWJlcklzRG91YmxlIiwibW9iaWxlX2RpYWxzdHJpbmciLCJ2YWx1ZSIsImV4X1ZhbGlkYXRlRGlhbHN0cmluZ1BhdHRlcm4iLCJ1c2VyX2VtYWlsIiwiZXhfVmFsaWRhdGVFbWFpbEVtcHR5IiwidXNlcl91c2VybmFtZSIsImV4X1ZhbGlkYXRlVXNlcm5hbWVFbXB0eSIsInNpcF9zZWNyZXQiLCJleF9WYWxpZGF0ZVNlY3JldEVtcHR5IiwiZXhfVmFsaWRhdGVTZWNyZXRXZWFrIiwiZXhfVmFsaWRhdGVQYXNzd29yZFRvb1dlYWsiLCJmd2RfcmluZ2xlbmd0aCIsImRlcGVuZHMiLCJleF9WYWxpZGF0ZVJpbmdpbmdCZWZvcmVGb3J3YXJkT3V0T2ZSYW5nZSIsImZ3ZF9mb3J3YXJkaW5nIiwiZXhfVmFsaWRhdGVGb3J3YXJkaW5nVG9CZUZpbGxlZCIsImV4X1ZhbGlkYXRlRm9yd2FyZGluZ1RvQmVEaWZmZXJlbnQiLCJmd2RfZm9yd2FyZGluZ29uYnVzeSIsImZ3ZF9mb3J3YXJkaW5nb251bmF2YWlsYWJsZSIsImluaXRpYWxpemUiLCIkIiwiJG1vYmlsZV9kaWFsc3RyaW5nIiwidGFiIiwiaGlzdG9yeSIsImhpc3RvcnlUeXBlIiwiYWNjb3JkaW9uIiwicG9wdXAiLCJvbiIsImF0dHIiLCJpbml0aWFsaXplRm9ybSIsImN1cnJlbnROdW1iZXIiLCJpbnB1dG1hc2siLCJ2YWwiLCJ1cGRhdGVQYWdlSGVhZGVyIiwiY3VycmVudFVzZXJuYW1lIiwiRXh0ZW5zaW9uVG9vbHRpcE1hbmFnZXIiLCJleHRlbnNpb25Ub29sdGlwTWFuYWdlciIsImFwcGx5QUNMUGVybWlzc2lvbnMiLCJsb2FkRXh0ZW5zaW9uRGF0YSIsIkFDTEhlbHBlciIsImNvbnNvbGUiLCJ3YXJuIiwiYXBwbHlQZXJtaXNzaW9ucyIsInNhdmUiLCJzaG93IiwiZW5hYmxlIiwiY2FuU2F2ZSIsInByb3AiLCJhZGRDbGFzcyIsImRpc2FibGUiLCJpbmZvTWVzc2FnZSIsImV4X05vUGVybWlzc2lvblRvTW9kaWZ5IiwiVXNlck1lc3NhZ2UiLCJzaG93SW5mb3JtYXRpb24iLCJjYk9uTW9iaWxlTnVtYmVyQmVmb3JlUGFzdGUiLCJwYXN0ZWRWYWx1ZSIsImNiT25Db21wbGV0ZU51bWJlciIsIm5ld051bWJlciIsInVzZXJJZCIsImZvcm0iLCJFeHRlbnNpb25zQVBJIiwiY2hlY2tBdmFpbGFiaWxpdHkiLCJjYk9uQ29tcGxldGVFbWFpbCIsIm5ld0VtYWlsIiwiVXNlcnNBUEkiLCJjYk9uQ29tcGxldGVNb2JpbGVOdW1iZXIiLCJuZXdNb2JpbGVOdW1iZXIiLCJjdXJyZW50RGlhbHN0cmluZyIsImxlbmd0aCIsInVzZXJOYW1lIiwiY3VycmVudEZ3ZEZvcndhcmRpbmciLCJjdXJyZW50RndkT25CdXN5IiwiY3VycmVudEZ3ZE9uVW5hdmFpbGFibGUiLCJFeHRlbnNpb25TZWxlY3RvciIsInNldFZhbHVlIiwiY2JPbkNsZWFyZWRNb2JpbGVOdW1iZXIiLCJjbGVhciIsImluaXRpYWxpemVJbnB1dE1hc2tzIiwidGltZW91dE51bWJlcklkIiwiZXh0ZW5zaW9uc0xlbmd0aCIsInBhcnNlSW50IiwibWFzayIsInBsYWNlaG9sZGVyIiwib25jb21wbGV0ZSIsImNsZWFyVGltZW91dCIsInNldFRpbWVvdXQiLCJzb3J0ZWRNYXNrTGlzdCIsIm1hc2tzU29ydCIsIklucHV0TWFza1BhdHRlcm5zIiwibW9iaWxlTWFza0xpc3QiLCJmaWx0ZXIiLCJpdGVtIiwiY2hhckF0IiwiY29uY2F0IiwiaW5pdE1vYmlsZU1hc2siLCJpbnB1dG1hc2tzIiwiZGVmaW5pdGlvbnMiLCJ2YWxpZGF0b3IiLCJjYXJkaW5hbGl0eSIsIm9uY2xlYXJlZCIsInNob3dNYXNrT25Ib3ZlciIsIm1hdGNoIiwicmVwbGFjZSIsImxpc3QiLCJsaXN0S2V5Iiwib3JpZ2luYWxWYWwiLCJmbiIsIm9mZiIsIiR0aGlzIiwiYXJncyIsImFyZ3VtZW50cyIsIm5ld1ZhbHVlIiwiZGF0YSIsImFwcGx5IiwidHJpZ2dlciIsImUiLCJwcmV2ZW50RGVmYXVsdCIsInBhc3RlZERhdGEiLCJvcmlnaW5hbEV2ZW50IiwiY2xpcGJvYXJkRGF0YSIsImdldERhdGEiLCJ3aW5kb3ciLCJwcm9jZXNzZWREYXRhIiwic2xpY2UiLCJpbnB1dCIsInN0YXJ0Iiwic2VsZWN0aW9uU3RhcnQiLCJlbmQiLCJzZWxlY3Rpb25FbmQiLCJjdXJyZW50VmFsdWUiLCJzdWJzdHJpbmciLCJ0aW1lb3V0RW1haWxJZCIsImZvY3Vzb3V0IiwicGhvbmUiLCJ0YXJnZXQiLCJkaWFsc3RyaW5nIiwidHJpbSIsImN1cnJlbnRNb2JpbGUiLCJ0ZXN0IiwiZ2VuZXJhdGVOZXdTaXBQYXNzd29yZCIsIiRnZW5lcmF0ZUJ0biIsImNsb3Nlc3QiLCJmaW5kIiwiY2JCZWZvcmVTZW5kRm9ybSIsInNldHRpbmdzIiwicmVzdWx0IiwiZGlycnR5Iiwic3VibWl0TW9kZSIsInVzZXJfaWQiLCJjYkFmdGVyU2VuZEZvcm0iLCJyZXNwb25zZSIsInVwZGF0ZVBob25lUmVwcmVzZW50Iiwic2hvd011bHRpU3RyaW5nIiwibWVzc2FnZXMiLCJGb3JtIiwidXJsIiwiYXBpU2V0dGluZ3MiLCJlbmFibGVkIiwiYXBpT2JqZWN0IiwiRW1wbG95ZWVzQVBJIiwic2F2ZU1ldGhvZCIsImNvbnZlcnRDaGVja2JveGVzVG9Cb29sIiwiYWZ0ZXJTdWJtaXRJbmRleFVybCIsImdsb2JhbFJvb3RVcmwiLCJhZnRlclN1Ym1pdE1vZGlmeVVybCIsInJlY29yZElkIiwiZ2V0UmVjb3JkSWQiLCJhcGlJZCIsImhpZGUiLCJnZXRSZWNvcmQiLCJfaXNOZXciLCJwb3B1bGF0ZUZvcm1XaXRoRGF0YSIsImF2YXRhciIsInNob3dFcnJvciIsImVycm9yIiwidXJsUGFydHMiLCJsb2NhdGlvbiIsInBhdGhuYW1lIiwic3BsaXQiLCJtb2RpZnlJbmRleCIsImluZGV4T2YiLCJleHRlbnNpb25zX2xlbmd0aCIsInBvcHVsYXRlRm9ybVNpbGVudGx5IiwiYWZ0ZXJQb3B1bGF0ZSIsImZvcm1EYXRhIiwiaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhDbGVhbkRhdGEiLCJ0ZXh0Iiwic2V0QXZhdGFyVXJsIiwidXNlcl9hdmF0YXIiLCJFeHRlbnNpb25Nb2RpZnlTdGF0dXNNb25pdG9yIiwiaW5pdGlhbGl6ZVBhc3N3b3JkV2lkZ2V0IiwiZm9yd2FyZGluZ0ZpZWxkcyIsImZvckVhY2giLCJmaWVsZE5hbWUiLCJpbnN0YW5jZXMiLCJoYXMiLCJkZXN0cm95IiwiJGRyb3Bkb3duIiwicmVtb3ZlIiwiaW5pdCIsImV4Y2x1ZGVFeHRlbnNpb25zIiwiaW5jbHVkZUVtcHR5IiwiRHluYW1pY0Ryb3Bkb3duQnVpbGRlciIsImJ1aWxkRHJvcGRvd24iLCJhcGlVcmwiLCJleF9TZWxlY3ROZXR3b3JrRmlsdGVyIiwiY2FjaGUiLCJuZXdFeHRlbnNpb24iLCJ1cGRhdGVGb3J3YXJkaW5nRHJvcGRvd25zRXhjbHVzaW9uIiwiaW5pdGlhbGl6ZUR0bWZNb2RlRHJvcGRvd24iLCJpbml0aWFsaXplVHJhbnNwb3J0RHJvcGRvd24iLCJjdXJyZW50VGV4dCIsIm5vdCIsImh0bWwiLCJyZWZyZXNoRGF0YSIsImlzTmV3RXh0ZW5zaW9uIiwiaWQiLCJ3aWRnZXQiLCJQYXNzd29yZFdpZGdldCIsInZhbGlkYXRpb24iLCJWQUxJREFUSU9OIiwiU09GVCIsImdlbmVyYXRlQnV0dG9uIiwic2hvd1Bhc3N3b3JkQnV0dG9uIiwiY2xpcGJvYXJkQnV0dG9uIiwic2hvd1N0cmVuZ3RoQmFyIiwic2hvd1dhcm5pbmdzIiwidmFsaWRhdGVPbklucHV0IiwiY2hlY2tPbkxvYWQiLCJtaW5TY29yZSIsImdlbmVyYXRlTGVuZ3RoIiwiaW5jbHVkZVNwZWNpYWwiLCJvbkdlbmVyYXRlIiwicGFzc3dvcmQiLCJkYXRhQ2hhbmdlZCIsIm9uVmFsaWRhdGUiLCJpc1ZhbGlkIiwic2NvcmUiLCJkcm9wZG93biIsIm9uQ2hhbmdlIiwic2lwX3RyYW5zcG9ydCIsIm1lc3NhZ2UiLCJleF9TaXBUcmFuc3BvcnRUbHNEZXByZWNhdGVkIiwiYWZ0ZXIiLCJlbXBsb3llZU5hbWUiLCJleHRlbnNpb25OdW1iZXIiLCIkaGVhZGVyIiwiaGVhZGVyVGV4dCIsImVtcHR5IiwiYXBwZW5kIiwiZG9jdW1lbnQiLCJjcmVhdGVUZXh0Tm9kZSIsImV4X0NyZWF0ZU5ld0V4dGVuc2lvbiIsImV4dGVuc2lvblJ1bGUiLCJmd2RSaW5nTGVuZ3RoIiwiZndkRm9yd2FyZGluZyIsImV4aXN0UnVsZSIsInBhcmFtZXRlciIsImhhc0NsYXNzIiwicGFzc3dvcmRTdHJlbmd0aCIsImlzTWFza2VkUGFzc3dvcmQiLCJzY29yZVBhc3N3b3JkTG9jYWwiLCJyZWFkeSJdLCJtYXBwaW5ncyI6Ijs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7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LEVBQUYsQ0FBSy9DLElBQUwsQ0FBVXFGLFFBQVYsQ0FBbUIzSixLQUFuQixDQUF5QjhRLGdCQUF6QixHQUE0QyxZQUFNO0FBQzlDLE1BQUksQ0FBQ2pTLFNBQVMsQ0FBQ1ksY0FBZixFQUErQjtBQUMzQixXQUFPLElBQVAsQ0FEMkIsQ0FDZDtBQUNoQjs7QUFFRCxNQUFNbUIsS0FBSyxHQUFHL0IsU0FBUyxDQUFDSyxXQUFWLENBQXNCeUQsR0FBdEIsRUFBZCxDQUw4QyxDQU85Qzs7QUFDQSxNQUFJLENBQUMvQixLQUFELElBQVV5TixjQUFjLENBQUMwQyxnQkFBZixDQUFnQ25RLEtBQWhDLENBQWQsRUFBc0Q7QUFDbEQsV0FBTyxJQUFQO0FBQ0gsR0FWNkMsQ0FZOUM7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOzs7QUFDQSxTQUFPeU4sY0FBYyxDQUFDMkMsa0JBQWYsQ0FBa0NwUSxLQUFsQyxLQUE0QyxFQUFuRCxDQWxCOEMsQ0FrQlM7QUFDMUQsQ0FuQkQ7QUFxQkE7QUFDQTtBQUNBOzs7QUFDQW1CLENBQUMsQ0FBQ3NPLFFBQUQsQ0FBRCxDQUFZWSxLQUFaLENBQWtCLFlBQU07QUFDcEJwUyxFQUFBQSxTQUFTLENBQUNpRCxVQUFWO0FBQ0gsQ0FGRCIsInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDIzIEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCBnbG9iYWxSb290VXJsLCBnbG9iYWxUcmFuc2xhdGUsIEV4dGVuc2lvbnNBUEksIEVtcGxveWVlc0FQSSwgRm9ybSxcbiBJbnB1dE1hc2tQYXR0ZXJucywgYXZhdGFyLCBFeHRlbnNpb25Nb2RpZnlTdGF0dXNNb25pdG9yLCBDbGlwYm9hcmRKUywgUGFzc3dvcmRXaWRnZXQsIFVzZXJNZXNzYWdlLCBBQ0xIZWxwZXIgKi9cblxuXG4vKipcbiAqIFRoZSBleHRlbnNpb24gb2JqZWN0LlxuICogTWFuYWdlcyB0aGUgb3BlcmF0aW9ucyBhbmQgYmVoYXZpb3JzIG9mIHRoZSBleHRlbnNpb24gZWRpdCBmb3JtXG4gKlxuICogQG1vZHVsZSBleHRlbnNpb25cbiAqL1xuY29uc3QgZXh0ZW5zaW9uID0ge1xuICAgIGRlZmF1bHRFbWFpbDogJycsXG4gICAgZGVmYXVsdE51bWJlcjogJycsXG4gICAgZGVmYXVsdE1vYmlsZU51bWJlcjogJycsXG4gICAgLyoqXG4gICAgICogUmVzb2x2ZWQgaW4gaW5pdGlhbGl6ZSgpIOKAlCBtdXN0IG5vdCBjYWxsICQoKSBhdCBtb2R1bGUtbG9hZCB0aW1lLlxuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJG51bWJlcjogbnVsbCxcbiAgICAkc2lwX3NlY3JldDogbnVsbCxcbiAgICAkbW9iaWxlX251bWJlcjogbnVsbCxcbiAgICAkZndkX2ZvcndhcmRpbmc6IG51bGwsXG4gICAgJGZ3ZF9mb3J3YXJkaW5nb25idXN5OiBudWxsLFxuICAgICRmd2RfZm9yd2FyZGluZ29udW5hdmFpbGFibGU6IG51bGwsXG4gICAgJGVtYWlsOiBudWxsLFxuICAgICR1c2VyX3VzZXJuYW1lOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogUGFzc3dvcmQgd2lkZ2V0IGluc3RhbmNlLlxuICAgICAqIEB0eXBlIHtPYmplY3R9XG4gICAgICovXG4gICAgcGFzc3dvcmRXaWRnZXQ6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBqUXVlcnkgb2JqZWN0IGZvciB0aGUgZm9ybS5cbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRmb3JtT2JqOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogalF1ZXJ5IG9iamVjdCBmb3IgdGhlIHRhYnVsYXIgbWVudS5cbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICR0YWJNZW51SXRlbXM6IG51bGwsXG5cblxuICAgIC8qKlxuICAgICAqIFN0cmluZyBmb3IgdGhlIGZvcndhcmRpbmcgc2VsZWN0LlxuICAgICAqIEB0eXBlIHtzdHJpbmd9XG4gICAgICovXG4gICAgZm9yd2FyZGluZ1NlbGVjdDogJyNleHRlbnNpb25zLWZvcm0gLmZvcndhcmRpbmctc2VsZWN0JyxcblxuICAgIC8qKlxuICAgICAqIFZhbGlkYXRpb24gcnVsZXMgZm9yIHRoZSBmb3JtIGZpZWxkcyBiZWZvcmUgc3VibWlzc2lvbi5cbiAgICAgKlxuICAgICAqIEB0eXBlIHtvYmplY3R9XG4gICAgICovXG4gICAgdmFsaWRhdGVSdWxlczoge1xuICAgICAgICBudW1iZXI6IHtcbiAgICAgICAgICAgIGlkZW50aWZpZXI6ICdudW1iZXInLFxuICAgICAgICAgICAgcnVsZXM6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHR5cGU6ICdudW1iZXInLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5leF9WYWxpZGF0ZUV4dGVuc2lvbk51bWJlcixcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2VtcHR5JyxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUuZXhfVmFsaWRhdGVOdW1iZXJJc0VtcHR5LFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZXhpc3RSdWxlW251bWJlci1lcnJvcl0nLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5leF9WYWxpZGF0ZU51bWJlcklzRG91YmxlLFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBdLFxuICAgICAgICB9LFxuICAgICAgICBtb2JpbGVfbnVtYmVyOiB7XG4gICAgICAgICAgICBvcHRpb25hbDogdHJ1ZSxcbiAgICAgICAgICAgIGlkZW50aWZpZXI6ICdtb2JpbGVfbnVtYmVyJyxcbiAgICAgICAgICAgIHJ1bGVzOiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnbWFzaycsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLmV4X1ZhbGlkYXRlTW9iaWxlSXNOb3RDb3JyZWN0LFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZXhpc3RSdWxlW21vYmlsZS1udW1iZXItZXJyb3JdJyxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUuZXhfVmFsaWRhdGVNb2JpbGVOdW1iZXJJc0RvdWJsZSxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgXSxcbiAgICAgICAgfSxcbiAgICAgICAgbW9iaWxlX2RpYWxzdHJpbmc6IHtcbiAgICAgICAgICAgIG9wdGlvbmFsOiB0cnVlLFxuICAgICAgICAgICAgaWRlbnRpZmllcjogJ21vYmlsZV9kaWFsc3RyaW5nJyxcbiAgICAgICAgICAgIHJ1bGVzOiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICAvLyBTYW1lIHBhdHRlcm4gYXMgdGhlIFJFU1QgQVBJOiB0aGUgZGlhbCBzdHJpbmcgaXMgd3JpdHRlbiBpbnRvIGV4dGVuc2lvbnMuY29uZlxuICAgICAgICAgICAgICAgICAgICB0eXBlOiAncmVnRXhwJyxcbiAgICAgICAgICAgICAgICAgICAgdmFsdWU6ICcvXig/OlswLTlBLVphLXorKiNcXC8uXy1dezEsMjU1fSk/JC8nLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5leF9WYWxpZGF0ZURpYWxzdHJpbmdQYXR0ZXJuLFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBdLFxuICAgICAgICB9LFxuICAgICAgICB1c2VyX2VtYWlsOiB7XG4gICAgICAgICAgICBvcHRpb25hbDogdHJ1ZSxcbiAgICAgICAgICAgIGlkZW50aWZpZXI6ICd1c2VyX2VtYWlsJyxcbiAgICAgICAgICAgIHJ1bGVzOiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZW1haWwnLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5leF9WYWxpZGF0ZUVtYWlsRW1wdHksXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIF0sXG4gICAgICAgIH0sXG4gICAgICAgIHVzZXJfdXNlcm5hbWU6IHtcbiAgICAgICAgICAgIGlkZW50aWZpZXI6ICd1c2VyX3VzZXJuYW1lJyxcbiAgICAgICAgICAgIHJ1bGVzOiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZW1wdHknLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5leF9WYWxpZGF0ZVVzZXJuYW1lRW1wdHksXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIF0sXG4gICAgICAgIH0sXG4gICAgICAgIHNpcF9zZWNyZXQ6IHtcbiAgICAgICAgICAgIGlkZW50aWZpZXI6ICdzaXBfc2VjcmV0JyxcbiAgICAgICAgICAgIHJ1bGVzOiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZW1wdHknLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5leF9WYWxpZGF0ZVNlY3JldEVtcHR5LFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnbWluTGVuZ3RoWzVdJyxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUuZXhfVmFsaWRhdGVTZWNyZXRXZWFrLFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAncGFzc3dvcmRTdHJlbmd0aCcsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLmV4X1ZhbGlkYXRlUGFzc3dvcmRUb29XZWFrXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXSxcbiAgICAgICAgfSxcbiAgICAgICAgZndkX3JpbmdsZW5ndGg6IHtcbiAgICAgICAgICAgIGlkZW50aWZpZXI6ICdmd2RfcmluZ2xlbmd0aCcsXG4gICAgICAgICAgICBkZXBlbmRzOiAnZndkX2ZvcndhcmRpbmcnLFxuICAgICAgICAgICAgcnVsZXM6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHR5cGU6ICdpbnRlZ2VyWzMuLjE4MF0nLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5leF9WYWxpZGF0ZVJpbmdpbmdCZWZvcmVGb3J3YXJkT3V0T2ZSYW5nZSxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgXSxcbiAgICAgICAgfSxcbiAgICAgICAgZndkX2ZvcndhcmRpbmc6IHtcbiAgICAgICAgICAgIG9wdGlvbmFsOiB0cnVlLFxuICAgICAgICAgICAgaWRlbnRpZmllcjogJ2Z3ZF9mb3J3YXJkaW5nJyxcbiAgICAgICAgICAgIHJ1bGVzOiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZXh0ZW5zaW9uUnVsZScsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLmV4X1ZhbGlkYXRlRm9yd2FyZGluZ1RvQmVGaWxsZWQsXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHR5cGU6ICdkaWZmZXJlbnRbbnVtYmVyXScsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLmV4X1ZhbGlkYXRlRm9yd2FyZGluZ1RvQmVEaWZmZXJlbnQsXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIF0sXG4gICAgICAgIH0sXG4gICAgICAgIGZ3ZF9mb3J3YXJkaW5nb25idXN5OiB7XG4gICAgICAgICAgICBpZGVudGlmaWVyOiAnZndkX2ZvcndhcmRpbmdvbmJ1c3knLFxuICAgICAgICAgICAgcnVsZXM6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHR5cGU6ICdkaWZmZXJlbnRbbnVtYmVyXScsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLmV4X1ZhbGlkYXRlRm9yd2FyZGluZ1RvQmVEaWZmZXJlbnQsXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIF0sXG4gICAgICAgIH0sXG4gICAgICAgIGZ3ZF9mb3J3YXJkaW5nb251bmF2YWlsYWJsZToge1xuICAgICAgICAgICAgaWRlbnRpZmllcjogJ2Z3ZF9mb3J3YXJkaW5nb251bmF2YWlsYWJsZScsXG4gICAgICAgICAgICBydWxlczogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2RpZmZlcmVudFtudW1iZXJdJyxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUuZXhfVmFsaWRhdGVGb3J3YXJkaW5nVG9CZURpZmZlcmVudCxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgXSxcbiAgICAgICAgfSxcblxuICAgIH0sXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZXMgdGhlIGV4dGVuc2lvbiBmb3JtIGFuZCBpdHMgaW50ZXJhY3Rpb25zLlxuICAgICAqL1xuICAgIGluaXRpYWxpemUoKSB7XG4gICAgICAgIC8vIFJlc29sdmUgalF1ZXJ5IHdyYXBwZXJzIGhlcmUg4oCUIGF0IG1vZHVsZS1sb2FkIHRpbWUgalF1ZXJ5IG1heVxuICAgICAgICAvLyBub3QgeWV0IGJlIGRlZmluZWQgKFNlbnRyeSBNSUtPUEJYLU1HOSBwYXR0ZXJuKS5cbiAgICAgICAgZXh0ZW5zaW9uLiRudW1iZXIgPSAkKCcjbnVtYmVyJyk7XG4gICAgICAgIGV4dGVuc2lvbi4kc2lwX3NlY3JldCA9ICQoJyNzaXBfc2VjcmV0Jyk7XG4gICAgICAgIGV4dGVuc2lvbi4kbW9iaWxlX251bWJlciA9ICQoJyNtb2JpbGVfbnVtYmVyJyk7XG4gICAgICAgIGV4dGVuc2lvbi4kbW9iaWxlX2RpYWxzdHJpbmcgPSAkKCcjbW9iaWxlX2RpYWxzdHJpbmcnKTtcbiAgICAgICAgZXh0ZW5zaW9uLiRmd2RfZm9yd2FyZGluZyA9ICQoJyNmd2RfZm9yd2FyZGluZycpO1xuICAgICAgICBleHRlbnNpb24uJGZ3ZF9mb3J3YXJkaW5nb25idXN5ID0gJCgnI2Z3ZF9mb3J3YXJkaW5nb25idXN5Jyk7XG4gICAgICAgIGV4dGVuc2lvbi4kZndkX2ZvcndhcmRpbmdvbnVuYXZhaWxhYmxlID0gJCgnI2Z3ZF9mb3J3YXJkaW5nb251bmF2YWlsYWJsZScpO1xuICAgICAgICBleHRlbnNpb24uJGVtYWlsID0gJCgnI3VzZXJfZW1haWwnKTtcbiAgICAgICAgZXh0ZW5zaW9uLiR1c2VyX3VzZXJuYW1lID0gJCgnI3VzZXJfdXNlcm5hbWUnKTtcbiAgICAgICAgZXh0ZW5zaW9uLiRmb3JtT2JqID0gJCgnI2V4dGVuc2lvbnMtZm9ybScpO1xuICAgICAgICBleHRlbnNpb24uJHRhYk1lbnVJdGVtcyA9ICQoJyNleHRlbnNpb25zLW1lbnUgLml0ZW0nKTtcblxuICAgICAgICAvLyBEZWZhdWx0IHZhbHVlcyB3aWxsIGJlIHNldCBhZnRlciBSRVNUIEFQSSBkYXRhIGlzIGxvYWRlZFxuICAgICAgICAvLyBJbml0aWFsaXplIHdpdGggZW1wdHkgdmFsdWVzIHNpbmNlIGZvcm1zIGFyZSBlbXB0eSB1bnRpbCBBUEkgcmVzcG9uZHNcbiAgICAgICAgZXh0ZW5zaW9uLmRlZmF1bHRFbWFpbCA9ICcnO1xuICAgICAgICBleHRlbnNpb24uZGVmYXVsdE1vYmlsZU51bWJlciA9ICcnO1xuICAgICAgICBleHRlbnNpb24uZGVmYXVsdE51bWJlciA9ICcnO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgdGFiIG1lbnUgaXRlbXMsIGFjY29yZGlvbnMsIGFuZCBkcm9wZG93biBtZW51c1xuICAgICAgICBleHRlbnNpb24uJHRhYk1lbnVJdGVtcy50YWIoe1xuICAgICAgICAgICAgaGlzdG9yeTogdHJ1ZSxcbiAgICAgICAgICAgIGhpc3RvcnlUeXBlOiAnaGFzaCcsXG4gICAgICAgIH0pO1xuICAgICAgICAkKCcjZXh0ZW5zaW9ucy1mb3JtIC51aS5hY2NvcmRpb24nKS5hY2NvcmRpb24oKTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIHBvcHVwcyBmb3IgcXVlc3Rpb24gaWNvbnMgYW5kIGJ1dHRvbnNcbiAgICAgICAgJChcImkucXVlc3Rpb25cIikucG9wdXAoKTtcbiAgICAgICAgJCgnLnBvcHVwZWQnKS5wb3B1cCgpO1xuXG4gICAgICAgIC8vIFByZXZlbnQgYnJvd3NlciBwYXNzd29yZCBtYW5hZ2VyIGZvciBnZW5lcmF0ZWQgcGFzc3dvcmRzXG4gICAgICAgIGV4dGVuc2lvbi4kc2lwX3NlY3JldC5vbignZm9jdXMnLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgICQodGhpcykuYXR0cignYXV0b2NvbXBsZXRlJywgJ25ldy1wYXNzd29yZCcpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIHRoZSBleHRlbnNpb24gZm9ybVxuICAgICAgICBleHRlbnNpb24uaW5pdGlhbGl6ZUZvcm0oKTtcblxuICAgICAgICAvLyBBZGQgZXZlbnQgaGFuZGxlciBmb3IgdXNlcm5hbWUgY2hhbmdlIHRvIHVwZGF0ZSBwYWdlIHRpdGxlXG4gICAgICAgIGV4dGVuc2lvbi4kdXNlcl91c2VybmFtZS5vbignaW5wdXQnLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIGNvbnN0IGN1cnJlbnROdW1iZXIgPSBleHRlbnNpb24uJG51bWJlci5pbnB1dG1hc2sgPyBleHRlbnNpb24uJG51bWJlci5pbnB1dG1hc2soJ3VubWFza2VkdmFsdWUnKSA6IGV4dGVuc2lvbi4kbnVtYmVyLnZhbCgpO1xuICAgICAgICAgICAgZXh0ZW5zaW9uLnVwZGF0ZVBhZ2VIZWFkZXIoJCh0aGlzKS52YWwoKSwgY3VycmVudE51bWJlcik7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIEFsc28gdXBkYXRlIGhlYWRlciB3aGVuIGV4dGVuc2lvbiBudW1iZXIgY2hhbmdlc1xuICAgICAgICBleHRlbnNpb24uJG51bWJlci5vbignaW5wdXQnLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIGNvbnN0IGN1cnJlbnRVc2VybmFtZSA9IGV4dGVuc2lvbi4kdXNlcl91c2VybmFtZS52YWwoKTtcbiAgICAgICAgICAgIGNvbnN0IGN1cnJlbnROdW1iZXIgPSAkKHRoaXMpLmlucHV0bWFzayA/ICQodGhpcykuaW5wdXRtYXNrKCd1bm1hc2tlZHZhbHVlJykgOiAkKHRoaXMpLnZhbCgpO1xuICAgICAgICAgICAgZXh0ZW5zaW9uLnVwZGF0ZVBhZ2VIZWFkZXIoY3VycmVudFVzZXJuYW1lLCBjdXJyZW50TnVtYmVyKTtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSB0b29sdGlwcyBmb3IgYWR2YW5jZWQgc2V0dGluZ3MgdXNpbmcgdW5pZmllZCBzeXN0ZW1cbiAgICAgICAgaWYgKHR5cGVvZiBFeHRlbnNpb25Ub29sdGlwTWFuYWdlciAhPT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgIEV4dGVuc2lvblRvb2x0aXBNYW5hZ2VyLmluaXRpYWxpemUoKTtcbiAgICAgICAgfSBlbHNlIGlmICh0eXBlb2YgZXh0ZW5zaW9uVG9vbHRpcE1hbmFnZXIgIT09ICd1bmRlZmluZWQnKSB7XG4gICAgICAgICAgICAvLyBGYWxsYmFjayB0byBvbGQgbmFtZSBpZiBuZXcgY2xhc3Mgbm90IGF2YWlsYWJsZVxuICAgICAgICAgICAgZXh0ZW5zaW9uVG9vbHRpcE1hbmFnZXIuaW5pdGlhbGl6ZSgpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQXBwbHkgQUNMIHBlcm1pc3Npb25zIHRvIFVJIGVsZW1lbnRzXG4gICAgICAgIGV4dGVuc2lvbi5hcHBseUFDTFBlcm1pc3Npb25zKCk7XG5cbiAgICAgICAgLy8gTG9hZCBleHRlbnNpb24gZGF0YSB2aWEgUkVTVCBBUElcbiAgICAgICAgZXh0ZW5zaW9uLmxvYWRFeHRlbnNpb25EYXRhKCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEFwcGx5IEFDTCBwZXJtaXNzaW9ucyB0byBVSSBlbGVtZW50c1xuICAgICAqIFNob3dzL2hpZGVzIGJ1dHRvbnMgYW5kIGZvcm0gZWxlbWVudHMgYmFzZWQgb24gdXNlciBwZXJtaXNzaW9uc1xuICAgICAqL1xuICAgIGFwcGx5QUNMUGVybWlzc2lvbnMoKSB7XG4gICAgICAgIC8vIENoZWNrIGlmIEFDTCBIZWxwZXIgaXMgYXZhaWxhYmxlXG4gICAgICAgIGlmICh0eXBlb2YgQUNMSGVscGVyID09PSAndW5kZWZpbmVkJykge1xuICAgICAgICAgICAgY29uc29sZS53YXJuKCdBQ0xIZWxwZXIgaXMgbm90IGF2YWlsYWJsZSwgc2tpcHBpbmcgQUNMIGNoZWNrcycpO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQXBwbHkgcGVybWlzc2lvbnMgdXNpbmcgQUNMSGVscGVyXG4gICAgICAgIEFDTEhlbHBlci5hcHBseVBlcm1pc3Npb25zKHtcbiAgICAgICAgICAgIHNhdmU6IHtcbiAgICAgICAgICAgICAgICBzaG93OiAnI3N1Ym1pdGJ1dHRvbiwgI2Ryb3Bkb3duU3VibWl0JyxcbiAgICAgICAgICAgICAgICBlbmFibGU6ICcjZXh0ZW5zaW9ucy1mb3JtJ1xuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGRlbGV0ZToge1xuICAgICAgICAgICAgICAgIHNob3c6ICcuZGVsZXRlLWJ1dHRvbiwgLnR3by1zdGVwcy1kZWxldGUnXG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIEFkZGl0aW9uYWwgY2hlY2tzIGZvciBzcGVjaWZpYyBhY3Rpb25zXG4gICAgICAgIGlmICghQUNMSGVscGVyLmNhblNhdmUoKSkge1xuICAgICAgICAgICAgLy8gRGlzYWJsZSBmb3JtIGlmIHVzZXIgY2Fubm90IHNhdmVcbiAgICAgICAgICAgICQoJyNleHRlbnNpb25zLWZvcm0gaW5wdXQsICNleHRlbnNpb25zLWZvcm0gc2VsZWN0LCAjZXh0ZW5zaW9ucy1mb3JtIHRleHRhcmVhJylcbiAgICAgICAgICAgICAgICAucHJvcCgncmVhZG9ubHknLCB0cnVlKVxuICAgICAgICAgICAgICAgIC5hZGRDbGFzcygnZGlzYWJsZWQnKTtcblxuICAgICAgICAgICAgLy8gRGlzYWJsZSBwYXNzd29yZCB3aWRnZXRcbiAgICAgICAgICAgIGlmIChleHRlbnNpb24ucGFzc3dvcmRXaWRnZXQpIHtcbiAgICAgICAgICAgICAgICBleHRlbnNpb24ucGFzc3dvcmRXaWRnZXQuZGlzYWJsZSgpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBTaG93IGluZm8gbWVzc2FnZVxuICAgICAgICAgICAgY29uc3QgaW5mb01lc3NhZ2UgPSBnbG9iYWxUcmFuc2xhdGUuZXhfTm9QZXJtaXNzaW9uVG9Nb2RpZnkgfHwgJ1lvdSBkbyBub3QgaGF2ZSBwZXJtaXNzaW9uIHRvIG1vZGlmeSBleHRlbnNpb25zJztcbiAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dJbmZvcm1hdGlvbihpbmZvTWVzc2FnZSk7XG4gICAgICAgIH1cbiAgICB9LFxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGFmdGVyIHBhc3RlIG1vYmlsZSBudW1iZXIgZnJvbSBjbGlwYm9hcmRcbiAgICAgKi9cbiAgICBjYk9uTW9iaWxlTnVtYmVyQmVmb3JlUGFzdGUocGFzdGVkVmFsdWUpIHtcbiAgICAgICAgcmV0dXJuIHBhc3RlZFZhbHVlO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBJdCBpcyBleGVjdXRlZCBhZnRlciBhIHBob25lIG51bWJlciBoYXMgYmVlbiBlbnRlcmVkIGNvbXBsZXRlbHkuXG4gICAgICogSXQgc2VydmVzIHRvIGNoZWNrIGlmIHRoZXJlIGFyZSBhbnkgY29uZmxpY3RzIHdpdGggZXhpc3RpbmcgcGhvbmUgbnVtYmVycy5cbiAgICAgKi9cbiAgICBjYk9uQ29tcGxldGVOdW1iZXIoKSB7XG4gICAgICAgIC8vIFJldHJpZXZlIHRoZSBlbnRlcmVkIHBob25lIG51bWJlciBhZnRlciByZW1vdmluZyBhbnkgaW5wdXQgbWFza1xuICAgICAgICBjb25zdCBuZXdOdW1iZXIgPSBleHRlbnNpb24uJG51bWJlci5pbnB1dG1hc2soJ3VubWFza2VkdmFsdWUnKTtcblxuICAgICAgICAvLyBSZXRyaWV2ZSB0aGUgdXNlciBJRCBmcm9tIHRoZSBmb3JtXG4gICAgICAgIGNvbnN0IHVzZXJJZCA9IGV4dGVuc2lvbi4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCAndXNlcl9pZCcpO1xuXG4gICAgICAgIC8vIENhbGwgdGhlIGBjaGVja0F2YWlsYWJpbGl0eWAgZnVuY3Rpb24gb24gYEV4dGVuc2lvbnNgIG9iamVjdFxuICAgICAgICAvLyB0byBjaGVjayB3aGV0aGVyIHRoZSBlbnRlcmVkIHBob25lIG51bWJlciBpcyBhbHJlYWR5IGluIHVzZS5cbiAgICAgICAgLy8gUGFyYW1ldGVyczogZGVmYXVsdCBudW1iZXIsIG5ldyBudW1iZXIsIGNsYXNzIG5hbWUgb2YgZXJyb3IgbWVzc2FnZSAobnVtYmVyKSwgdXNlciBpZFxuICAgICAgICBFeHRlbnNpb25zQVBJLmNoZWNrQXZhaWxhYmlsaXR5KGV4dGVuc2lvbi5kZWZhdWx0TnVtYmVyLCBuZXdOdW1iZXIsICdudW1iZXInLCB1c2VySWQpO1xuICAgIH0sXG4gICAgLyoqXG4gICAgICogSXQgaXMgZXhlY3V0ZWQgb25jZSBhbiBlbWFpbCBhZGRyZXNzIGhhcyBiZWVuIGNvbXBsZXRlbHkgZW50ZXJlZC5cbiAgICAgKi9cbiAgICBjYk9uQ29tcGxldGVFbWFpbCgpIHtcblxuICAgICAgICAvLyBSZXRyaWV2ZSB0aGUgZW50ZXJlZCBwaG9uZSBudW1iZXIgYWZ0ZXIgcmVtb3ZpbmcgYW55IGlucHV0IG1hc2tcbiAgICAgICAgY29uc3QgbmV3RW1haWwgPSBleHRlbnNpb24uJGVtYWlsLmlucHV0bWFzaygndW5tYXNrZWR2YWx1ZScpO1xuXG4gICAgICAgIC8vIFJldHJpZXZlIHRoZSB1c2VyIElEIGZyb20gdGhlIGZvcm1cbiAgICAgICAgY29uc3QgdXNlcklkID0gZXh0ZW5zaW9uLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZScsICd1c2VyX2lkJyk7XG5cbiAgICAgICAgLy8gQ2FsbCB0aGUgYGNoZWNrQXZhaWxhYmlsaXR5YCBmdW5jdGlvbiBvbiBgVXNlcnNBUElgIG9iamVjdFxuICAgICAgICAvLyB0byBjaGVjayB3aGV0aGVyIHRoZSBlbnRlcmVkIGVtYWlsIGlzIGFscmVhZHkgaW4gdXNlLlxuICAgICAgICAvLyBQYXJhbWV0ZXJzOiBkZWZhdWx0IGVtYWlsLCBuZXcgZW1haWwsIGNsYXNzIG5hbWUgb2YgZXJyb3IgbWVzc2FnZSAoZW1haWwpLCB1c2VyIGlkXG4gICAgICAgIFVzZXJzQVBJLmNoZWNrQXZhaWxhYmlsaXR5KGV4dGVuc2lvbi5kZWZhdWx0RW1haWwsIG5ld0VtYWlsLCdlbWFpbCcsIHVzZXJJZCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEFjdGl2YXRlZCB3aGVuIGVudGVyaW5nIGEgbW9iaWxlIHBob25lIG51bWJlciBpbiB0aGUgZW1wbG95ZWUncyBwcm9maWxlLlxuICAgICAqL1xuICAgIGNiT25Db21wbGV0ZU1vYmlsZU51bWJlcigpIHtcbiAgICAgICAgLy8gR2V0IHRoZSBuZXcgbW9iaWxlIG51bWJlciB3aXRob3V0IGFueSBpbnB1dCBtYXNrXG4gICAgICAgIGNvbnN0IG5ld01vYmlsZU51bWJlciA9IGV4dGVuc2lvbi4kbW9iaWxlX251bWJlci5pbnB1dG1hc2soJ3VubWFza2VkdmFsdWUnKTtcblxuICAgICAgICAvLyBHZXQgdXNlciBJRCBmcm9tIHRoZSBmb3JtXG4gICAgICAgIGNvbnN0IHVzZXJJZCA9IGV4dGVuc2lvbi4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCAndXNlcl9pZCcpO1xuXG4gICAgICAgIC8vIER5bmFtaWMgY2hlY2sgdG8gc2VlIGlmIHRoZSBzZWxlY3RlZCBtb2JpbGUgbnVtYmVyIGlzIGF2YWlsYWJsZVxuICAgICAgICBFeHRlbnNpb25zQVBJLmNoZWNrQXZhaWxhYmlsaXR5KGV4dGVuc2lvbi5kZWZhdWx0TW9iaWxlTnVtYmVyLCBuZXdNb2JpbGVOdW1iZXIsICdtb2JpbGUtbnVtYmVyJywgdXNlcklkKTtcblxuICAgICAgICAvLyBSZWZpbGwgdGhlIG1vYmlsZSBkaWFsc3RyaW5nIG9ubHkgd2hlbiBpdCB3YXMgbGVmdCBhdCBpdHMgZGVmYXVsdCAoZXF1YWwgdG8gdGhlIG9sZCBtb2JpbGUgbnVtYmVyKVxuICAgICAgICAvLyBvciBlbXB0eS4gQSB1c2VyLWRlZmluZWQgZGlhbCBzdHJpbmcgb3ZlcnJpZGUgbXVzdCBzdXJ2aXZlIGEgbW9iaWxlIG51bWJlciBjaGFuZ2UgKGlzc3VlICMxMDgxKS5cbiAgICAgICAgY29uc3QgY3VycmVudERpYWxzdHJpbmcgPSBleHRlbnNpb24uJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlJywgJ21vYmlsZV9kaWFsc3RyaW5nJyk7XG4gICAgICAgIGlmIChjdXJyZW50RGlhbHN0cmluZyA9PT0gZXh0ZW5zaW9uLmRlZmF1bHRNb2JpbGVOdW1iZXJcbiAgICAgICAgICAgIHx8IGN1cnJlbnREaWFsc3RyaW5nLmxlbmd0aCA9PT0gMFxuICAgICAgICApIHtcbiAgICAgICAgICAgIGV4dGVuc2lvbi4kZm9ybU9iai5mb3JtKCdzZXQgdmFsdWUnLCAnbW9iaWxlX2RpYWxzdHJpbmcnLCBuZXdNb2JpbGVOdW1iZXIpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQ2hlY2sgaWYgdGhlIG1vYmlsZSBudW1iZXIgaGFzIGNoYW5nZWRcbiAgICAgICAgaWYgKG5ld01vYmlsZU51bWJlciAhPT0gZXh0ZW5zaW9uLmRlZmF1bHRNb2JpbGVOdW1iZXIpIHtcbiAgICAgICAgICAgIC8vIEdldCB0aGUgdXNlcidzIHVzZXJuYW1lIGZyb20gdGhlIGZvcm1cbiAgICAgICAgICAgIGNvbnN0IHVzZXJOYW1lID0gZXh0ZW5zaW9uLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZScsICd1c2VyX3VzZXJuYW1lJyk7XG5cbiAgICAgICAgICAgIC8vIFVwZGF0ZSBmb3J3YXJkaW5nIGZpZWxkcyB0aGF0IG1hdGNoIHRoZSBvbGQgbW9iaWxlIG51bWJlclxuICAgICAgICAgICAgY29uc3QgY3VycmVudEZ3ZEZvcndhcmRpbmcgPSBleHRlbnNpb24uJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlJywgJ2Z3ZF9mb3J3YXJkaW5nJyk7XG4gICAgICAgICAgICBjb25zdCBjdXJyZW50RndkT25CdXN5ID0gZXh0ZW5zaW9uLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZScsICdmd2RfZm9yd2FyZGluZ29uYnVzeScpO1xuICAgICAgICAgICAgY29uc3QgY3VycmVudEZ3ZE9uVW5hdmFpbGFibGUgPSBleHRlbnNpb24uJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlJywgJ2Z3ZF9mb3J3YXJkaW5nb251bmF2YWlsYWJsZScpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBVcGRhdGUgZndkX2ZvcndhcmRpbmcgaWYgaXQgbWF0Y2hlcyBvbGQgbW9iaWxlIG51bWJlciAoaW5jbHVkaW5nIGVtcHR5KVxuICAgICAgICAgICAgaWYgKGN1cnJlbnRGd2RGb3J3YXJkaW5nID09PSBleHRlbnNpb24uZGVmYXVsdE1vYmlsZU51bWJlcikge1xuXG4gICAgICAgICAgICAgICAgLy8gU2V0IHJpbmcgbGVuZ3RoIGlmIGVtcHR5XG4gICAgICAgICAgICAgICAgaWYgKGV4dGVuc2lvbi4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCAnZndkX3JpbmdsZW5ndGgnKS5sZW5ndGggPT09IDBcbiAgICAgICAgICAgICAgICAgICAgfHwgZXh0ZW5zaW9uLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZScsICdmd2RfcmluZ2xlbmd0aCcpPT09XCIwXCIpIHtcbiAgICAgICAgICAgICAgICAgICAgZXh0ZW5zaW9uLiRmb3JtT2JqLmZvcm0oJ3NldCB2YWx1ZScsICdmd2RfcmluZ2xlbmd0aCcsIDQ1KTtcbiAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAvLyBVc2UgRXh0ZW5zaW9uU2VsZWN0b3IgQVBJIGZvciBWNS4wIHVuaWZpZWQgcGF0dGVyblxuICAgICAgICAgICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLnNldFZhbHVlKCdmd2RfZm9yd2FyZGluZycsIG5ld01vYmlsZU51bWJlciwgYCR7dXNlck5hbWV9IDwke25ld01vYmlsZU51bWJlcn0+YCk7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIC8vIFVwZGF0ZSBmd2RfZm9yd2FyZGluZ29uYnVzeSBpZiBpdCBtYXRjaGVzIG9sZCBtb2JpbGUgbnVtYmVyIChpbmNsdWRpbmcgZW1wdHkpXG4gICAgICAgICAgICBpZiAoY3VycmVudEZ3ZE9uQnVzeSA9PT0gZXh0ZW5zaW9uLmRlZmF1bHRNb2JpbGVOdW1iZXIpIHtcbiAgICAgICAgICAgICAgICAvLyBVc2UgRXh0ZW5zaW9uU2VsZWN0b3IgQVBJIGZvciBWNS4wIHVuaWZpZWQgcGF0dGVyblxuICAgICAgICAgICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLnNldFZhbHVlKCdmd2RfZm9yd2FyZGluZ29uYnVzeScsIG5ld01vYmlsZU51bWJlciwgYCR7dXNlck5hbWV9IDwke25ld01vYmlsZU51bWJlcn0+YCk7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIC8vIFVwZGF0ZSBmd2RfZm9yd2FyZGluZ29udW5hdmFpbGFibGUgaWYgaXQgbWF0Y2hlcyBvbGQgbW9iaWxlIG51bWJlciAoaW5jbHVkaW5nIGVtcHR5KVxuICAgICAgICAgICAgaWYgKGN1cnJlbnRGd2RPblVuYXZhaWxhYmxlID09PSBleHRlbnNpb24uZGVmYXVsdE1vYmlsZU51bWJlcikge1xuICAgICAgICAgICAgICAgIC8vIFVzZSBFeHRlbnNpb25TZWxlY3RvciBBUEkgZm9yIFY1LjAgdW5pZmllZCBwYXR0ZXJuXG4gICAgICAgICAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3Iuc2V0VmFsdWUoJ2Z3ZF9mb3J3YXJkaW5nb251bmF2YWlsYWJsZScsIG5ld01vYmlsZU51bWJlciwgYCR7dXNlck5hbWV9IDwke25ld01vYmlsZU51bWJlcn0+YCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgLy8gU2V0IHRoZSBuZXcgbW9iaWxlIG51bWJlciBhcyB0aGUgZGVmYXVsdFxuICAgICAgICBleHRlbnNpb24uZGVmYXVsdE1vYmlsZU51bWJlciA9IG5ld01vYmlsZU51bWJlcjtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2FsbGVkIHdoZW4gdGhlIG1vYmlsZSBwaG9uZSBudW1iZXIgaXMgY2xlYXJlZCBpbiB0aGUgZW1wbG95ZWUgY2FyZC5cbiAgICAgKi9cbiAgICBjYk9uQ2xlYXJlZE1vYmlsZU51bWJlcigpIHtcbiAgICAgICAgLy8gQ2hlY2sgY3VycmVudCBmb3J3YXJkaW5nIHZhbHVlcyBiZWZvcmUgY2xlYXJpbmdcbiAgICAgICAgY29uc3QgY3VycmVudEZ3ZEZvcndhcmRpbmcgPSBleHRlbnNpb24uJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlJywgJ2Z3ZF9mb3J3YXJkaW5nJyk7XG4gICAgICAgIGNvbnN0IGN1cnJlbnRGd2RPbkJ1c3kgPSBleHRlbnNpb24uJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlJywgJ2Z3ZF9mb3J3YXJkaW5nb25idXN5Jyk7XG4gICAgICAgIGNvbnN0IGN1cnJlbnRGd2RPblVuYXZhaWxhYmxlID0gZXh0ZW5zaW9uLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZScsICdmd2RfZm9yd2FyZGluZ29udW5hdmFpbGFibGUnKTtcbiAgICAgICAgXG4gICAgICAgIC8vIENsZWFyIHRoZSAnbW9iaWxlX2RpYWxzdHJpbmcnIGFuZCAnbW9iaWxlX251bWJlcicgZmllbGRzIGluIHRoZSBmb3JtXG4gICAgICAgIGV4dGVuc2lvbi4kZm9ybU9iai5mb3JtKCdzZXQgdmFsdWUnLCAnbW9iaWxlX2RpYWxzdHJpbmcnLCAnJyk7XG4gICAgICAgIGV4dGVuc2lvbi4kZm9ybU9iai5mb3JtKCdzZXQgdmFsdWUnLCAnbW9iaWxlX251bWJlcicsICcnKTtcblxuICAgICAgICAvLyBDaGVjayBpZiBmb3J3YXJkaW5nIHdhcyBzZXQgdG8gdGhlIG1vYmlsZSBudW1iZXJcbiAgICAgICAgaWYgKGN1cnJlbnRGd2RGb3J3YXJkaW5nID09PSBleHRlbnNpb24uZGVmYXVsdE1vYmlsZU51bWJlcikge1xuICAgICAgICAgICAgLy8gSWYgc28sIGNsZWFyIHRoZSAnZndkX3JpbmdsZW5ndGgnIGZpZWxkIGFuZCBjbGVhciBmb3J3YXJkaW5nIGRyb3Bkb3duXG4gICAgICAgICAgICBleHRlbnNpb24uJGZvcm1PYmouZm9ybSgnc2V0IHZhbHVlJywgJ2Z3ZF9yaW5nbGVuZ3RoJywgMCk7XG4gICAgICAgICAgICAvLyBVc2UgRXh0ZW5zaW9uU2VsZWN0b3IgQVBJIGZvciBWNS4wIHVuaWZpZWQgcGF0dGVyblxuICAgICAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuY2xlYXIoJ2Z3ZF9mb3J3YXJkaW5nJyk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBDaGVjayBpZiBmb3J3YXJkaW5nIHdoZW4gYnVzeSB3YXMgc2V0IHRvIHRoZSBtb2JpbGUgbnVtYmVyXG4gICAgICAgIGlmIChjdXJyZW50RndkT25CdXN5ID09PSBleHRlbnNpb24uZGVmYXVsdE1vYmlsZU51bWJlcikge1xuICAgICAgICAgICAgLy8gVXNlIEV4dGVuc2lvblNlbGVjdG9yIEFQSSBmb3IgVjUuMCB1bmlmaWVkIHBhdHRlcm5cbiAgICAgICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmNsZWFyKCdmd2RfZm9yd2FyZGluZ29uYnVzeScpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQ2hlY2sgaWYgZm9yd2FyZGluZyB3aGVuIHVuYXZhaWxhYmxlIHdhcyBzZXQgdG8gdGhlIG1vYmlsZSBudW1iZXJcbiAgICAgICAgaWYgKGN1cnJlbnRGd2RPblVuYXZhaWxhYmxlID09PSBleHRlbnNpb24uZGVmYXVsdE1vYmlsZU51bWJlcikge1xuICAgICAgICAgICAgLy8gVXNlIEV4dGVuc2lvblNlbGVjdG9yIEFQSSBmb3IgVjUuMCB1bmlmaWVkIHBhdHRlcm5cbiAgICAgICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmNsZWFyKCdmd2RfZm9yd2FyZGluZ29udW5hdmFpbGFibGUnKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENsZWFyIHRoZSBkZWZhdWx0IG1vYmlsZSBudW1iZXJcbiAgICAgICAgZXh0ZW5zaW9uLmRlZmF1bHRNb2JpbGVOdW1iZXIgPSAnJztcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZXMgdGhlIGlucHV0IG1hc2tzIGZvciB0aGUgZXh0ZW5zaW9uIG51bWJlciBhbmQgbW9iaWxlIG51bWJlciBmaWVsZHMuXG4gICAgICpcbiAgICAgKiBUaGUgZXh0ZW5zaW9uIG51bWJlciBtYXNrIGxlbmd0aCBpcyBkcml2ZW4gYnkgdGhlIEFQSTogaXQgdXNlc1xuICAgICAqIGBleHRlbnNpb24uZXh0ZW5zaW9uc0xlbmd0aGAgKHBvcHVsYXRlZCBmcm9tIHRoZSBzZXJ2ZXIsIG5vIEphdmFTY3JpcHQgZGVmYXVsdClcbiAgICAgKiB0byBidWlsZCBhIGA5ezIsTn1gIGRpZ2l0IG1hc2ssIGFwcGxpZWQgb25seSB3aGVuIE4gaXMgYmV0d2VlbiAyIGFuZCAxMS5cbiAgICAgKiBJdHMgYG9uY29tcGxldGVgIGhhbmRsZXIgaXMgZGVib3VuY2VkIHdpdGggYSA1MDBtcyBzZXRUaW1lb3V0IChjbGVhcmluZyBhbnlcbiAgICAgKiBwZW5kaW5nIHRpbWVyKSBiZWZvcmUgaW52b2tpbmcgYGNiT25Db21wbGV0ZU51bWJlcigpYC5cbiAgICAgKlxuICAgICAqIEFsc28gY29uZmlndXJlcyB0aGUgbW9iaWxlIG51bWJlciBtYXNrcyBmcm9tIGBJbnB1dE1hc2tQYXR0ZXJuc2AsIGEgcGFzdGVcbiAgICAgKiBoYW5kbGVyLCBhbmQgYSBgdmFsLm92ZXJyaWRlYCBldmVudCBoYW5kbGVyIHRoYXQgdGVtcG9yYXJpbHkgcmVtb3ZlcyB0aGVcbiAgICAgKiBtYXNrIHNvIGEgdmFsdWUgY2FuIGJlIHNldCBwcm9ncmFtbWF0aWNhbGx5ICh1c2VkIGJ5IHRlc3RzIGFuZCBhdXRvbWF0aW9uKS5cbiAgICAgKi9cbiAgICBpbml0aWFsaXplSW5wdXRNYXNrcygpe1xuICAgICAgICAvLyBTZXQgdXAgbnVtYmVyIGlucHV0IG1hc2sgd2l0aCBjb3JyZWN0IGxlbmd0aCBmcm9tIEFQSVxuICAgICAgICBsZXQgdGltZW91dE51bWJlcklkO1xuXG4gICAgICAgIC8vIEFsd2F5cyBpbml0aWFsaXplIG1hc2sgYmFzZWQgb24gZXh0ZW5zaW9uc19sZW5ndGggZnJvbSBBUElcbiAgICAgICAgLy8gTm8gZGVmYXVsdHMgaW4gSmF2YVNjcmlwdCAtIHZhbHVlIG11c3QgY29tZSBmcm9tIEFQSVxuICAgICAgICBpZiAoZXh0ZW5zaW9uLmV4dGVuc2lvbnNMZW5ndGgpIHtcbiAgICAgICAgICAgIGNvbnN0IGV4dGVuc2lvbnNMZW5ndGggPSBwYXJzZUludChleHRlbnNpb24uZXh0ZW5zaW9uc0xlbmd0aCwgMTApO1xuICAgICAgICAgICAgaWYgKGV4dGVuc2lvbnNMZW5ndGggPj0gMiAmJiBleHRlbnNpb25zTGVuZ3RoIDw9IDExKSB7XG4gICAgICAgICAgICAgICAgLy8gSW5pdGlhbGl6ZSBtYXNrIHdpdGggY29ycmVjdCBsZW5ndGggYW5kIG9uY29tcGxldGUgaGFuZGxlclxuICAgICAgICAgICAgICAgIGV4dGVuc2lvbi4kbnVtYmVyLmlucHV0bWFzayh7XG4gICAgICAgICAgICAgICAgICAgIG1hc2s6IGA5ezIsJHtleHRlbnNpb25zTGVuZ3RofX1gLFxuICAgICAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcjogJ18nLFxuICAgICAgICAgICAgICAgICAgICBvbmNvbXBsZXRlOiAoKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBDbGVhciB0aGUgcHJldmlvdXMgdGltZXIsIGlmIGl0IGV4aXN0c1xuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHRpbWVvdXROdW1iZXJJZCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNsZWFyVGltZW91dCh0aW1lb3V0TnVtYmVySWQpO1xuICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAgICAgLy8gU2V0IGEgbmV3IHRpbWVyIHdpdGggYSBkZWxheSBvZiAwLjUgc2Vjb25kc1xuICAgICAgICAgICAgICAgICAgICAgICAgdGltZW91dE51bWJlcklkID0gc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgZXh0ZW5zaW9uLmNiT25Db21wbGV0ZU51bWJlcigpO1xuICAgICAgICAgICAgICAgICAgICAgICAgfSwgNTAwKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfVxuICAgICAgICB9XG5cbiAgICAgICAgZXh0ZW5zaW9uLiRudW1iZXIub24oJ3Bhc3RlJywgZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICBleHRlbnNpb24uY2JPbkNvbXBsZXRlTnVtYmVyKCk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFNldCB1cCB0aGUgaW5wdXQgbWFza3MgZm9yIHRoZSBtb2JpbGUgbnVtYmVyIGlucHV0LlxuICAgICAgICAvL1xuICAgICAgICAvLyBUaGUgbWFzayBsaXN0IGlzIHBhcnRpdGlvbmVkIHNvIHRoYXQgbWFza3MgV0lUSE9VVCBhIGxlYWRpbmcgXCIrXCIgKHBsYWluIG5hdGlvbmFsXG4gICAgICAgIC8vIGFuZCBzaG9ydC1udW1iZXIgZm9ybWF0cykgYXJlIG1hdGNoZWQgYmVmb3JlIHRoZSBwZXItY291bnRyeSBcIitcIiBtYXNrcy4gQ29tYmluZWRcbiAgICAgICAgLy8gd2l0aCB0aGUgcGxhaW4gNy1kaWdpdCBmb3JtYXRzIGluIElucHV0TWFza1BhdHRlcm5zLCB0aGlzIGxldHMgc2hvcnQgaW50ZXJuYWxcbiAgICAgICAgLy8gbnVtYmVycyAoNS82LzcgZGlnaXRzKSBrZWVwIGEgcGxhaW4gZm9ybWF0IGFuZCBjb21wbGV0ZS9zYXZlIGluc3RlYWQgb2YgYmVpbmdcbiAgICAgICAgLy8gaGlqYWNrZWQgYnkgYSBjb3VudHJ5LWNvZGUgbWFzayAoZS5nLiBcIisyMTEtMTEtX19fLV9fX19cIikgdGhhdCBuZXZlciBjb21wbGV0ZXNcbiAgICAgICAgLy8gYW5kIGJsb2NrcyB0aGUgc2F2ZSAoaXNzdWUgIzEwODEgZm9sbG93LXVwKS4gTnVtYmVycyBsb25nZXIgdGhhbiA3IGRpZ2l0cywgb3IgYW55XG4gICAgICAgIC8vIHZhbHVlIHN0YXJ0aW5nIHdpdGggXCIrXCIsIGhhdmUgbm8gcGxhaW4gbWF0Y2ggbGVmdCBhbmQgZmFsbCB0aHJvdWdoIHRvIHRoZSBmdWxsXG4gICAgICAgIC8vIHBlci1jb3VudHJ5IGludGVybmF0aW9uYWwgZm9ybWF0dGluZyBhdXRvbWF0aWNhbGx5LlxuICAgICAgICBjb25zdCBzb3J0ZWRNYXNrTGlzdCA9ICQubWFza3NTb3J0KElucHV0TWFza1BhdHRlcm5zLCBbJyMnXSwgL1swLTldfCMvLCAnbWFzaycpO1xuICAgICAgICBjb25zdCBtb2JpbGVNYXNrTGlzdCA9IHNvcnRlZE1hc2tMaXN0XG4gICAgICAgICAgICAuZmlsdGVyKGl0ZW0gPT4gaXRlbS5tYXNrLmNoYXJBdCgwKSAhPT0gJysnKVxuICAgICAgICAgICAgLmNvbmNhdChzb3J0ZWRNYXNrTGlzdC5maWx0ZXIoaXRlbSA9PiBpdGVtLm1hc2suY2hhckF0KDApID09PSAnKycpKTtcblxuICAgICAgICAvLyBSZXVzYWJsZSAocmUpaW5pdGlhbGlzZXIgc28gdGhlIGRpYWwtc3RyaW5nIGF1dG8tZmlsbCBiZWxvdyBjYW4gcmUtYXBwbHkgdGhlIG1hc2tcbiAgICAgICAgLy8gdG8gYSBmcmVzaGx5IGluamVjdGVkIHJhdyB2YWx1ZSB3aXRob3V0IGl0IGJlaW5nIHRydW5jYXRlZCBieSB0aGUgcHJldmlvdXMgbWFzay5cbiAgICAgICAgZXh0ZW5zaW9uLmluaXRNb2JpbGVNYXNrID0gZnVuY3Rpb24gKCkge1xuICAgICAgICAgICAgZXh0ZW5zaW9uLiRtb2JpbGVfbnVtYmVyLmlucHV0bWFza3Moe1xuICAgICAgICAgICAgICAgIGlucHV0bWFzazoge1xuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uczoge1xuICAgICAgICAgICAgICAgICAgICAgICAgJyMnOiB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgdmFsaWRhdG9yOiAnWzAtOV0nLFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNhcmRpbmFsaXR5OiAxLFxuICAgICAgICAgICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICAgICAgb25jbGVhcmVkOiBleHRlbnNpb24uY2JPbkNsZWFyZWRNb2JpbGVOdW1iZXIsXG4gICAgICAgICAgICAgICAgICAgIG9uY29tcGxldGU6IGV4dGVuc2lvbi5jYk9uQ29tcGxldGVNb2JpbGVOdW1iZXIsXG4gICAgICAgICAgICAgICAgICAgIHNob3dNYXNrT25Ib3ZlcjogZmFsc2UsXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICBtYXRjaDogL1swLTldLyxcbiAgICAgICAgICAgICAgICByZXBsYWNlOiAnOScsXG4gICAgICAgICAgICAgICAgbGlzdDogbW9iaWxlTWFza0xpc3QsXG4gICAgICAgICAgICAgICAgbGlzdEtleTogJ21hc2snLFxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH07XG4gICAgICAgIGV4dGVuc2lvbi5pbml0TW9iaWxlTWFzaygpO1xuXG4gICAgICAgIC8vIEFkZCBoYW5kbGVyIGZvciBwcm9ncmFtbWF0aWMgdmFsdWUgY2hhbmdlcyAoZm9yIHRlc3RzIGFuZCBhdXRvbWF0aW9uKVxuICAgICAgICBjb25zdCBvcmlnaW5hbFZhbCA9ICQuZm4udmFsO1xuICAgICAgICBleHRlbnNpb24uJG1vYmlsZV9udW1iZXIub2ZmKCd2YWwub3ZlcnJpZGUnKS5vbigndmFsLm92ZXJyaWRlJywgZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICBjb25zdCAkdGhpcyA9ICQodGhpcyk7XG4gICAgICAgICAgICBjb25zdCBhcmdzID0gYXJndW1lbnRzO1xuXG4gICAgICAgICAgICAvLyBJZiBzZXR0aW5nIGEgdmFsdWUgcHJvZ3JhbW1hdGljYWxseVxuICAgICAgICAgICAgaWYgKGFyZ3MubGVuZ3RoID4gMCAmJiB0eXBlb2YgYXJnc1swXSA9PT0gJ3N0cmluZycpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBuZXdWYWx1ZSA9IGFyZ3NbMF07XG5cbiAgICAgICAgICAgICAgICAvLyBUZW1wb3JhcmlseSByZW1vdmUgbWFza1xuICAgICAgICAgICAgICAgIGlmICgkdGhpcy5kYXRhKCdpbnB1dG1hc2snKSkge1xuICAgICAgICAgICAgICAgICAgICAkdGhpcy5pbnB1dG1hc2soJ3JlbW92ZScpO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIC8vIFNldCB0aGUgdmFsdWVcbiAgICAgICAgICAgICAgICBvcmlnaW5hbFZhbC5hcHBseSh0aGlzLCBhcmdzKTtcblxuICAgICAgICAgICAgICAgIC8vIFJlYXBwbHkgbWFzayBhZnRlciBhIHNob3J0IGRlbGF5XG4gICAgICAgICAgICAgICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgICR0aGlzLnRyaWdnZXIoJ2lucHV0Jyk7XG4gICAgICAgICAgICAgICAgfSwgMTApO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICBleHRlbnNpb24uJG1vYmlsZV9udW1iZXIub24oJ3Bhc3RlJywgZnVuY3Rpb24oZSkge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpOyAvLyBQcmV2ZW50IGRlZmF1bHQgcGFzdGUgYmVoYXZpb3JcblxuICAgICAgICAgICAgLy8gR2V0IHBhc3RlZCBkYXRhIGZyb20gY2xpcGJvYXJkXG4gICAgICAgICAgICBsZXQgcGFzdGVkRGF0YSA9ICcnO1xuXG4gICAgICAgICAgICAvLyBUcnkgdG8gZ2V0IGRhdGEgZnJvbSBjbGlwYm9hcmQgZXZlbnRcbiAgICAgICAgICAgIGlmIChlLm9yaWdpbmFsRXZlbnQgJiYgZS5vcmlnaW5hbEV2ZW50LmNsaXBib2FyZERhdGEgJiYgZS5vcmlnaW5hbEV2ZW50LmNsaXBib2FyZERhdGEuZ2V0RGF0YSkge1xuICAgICAgICAgICAgICAgIHBhc3RlZERhdGEgPSBlLm9yaWdpbmFsRXZlbnQuY2xpcGJvYXJkRGF0YS5nZXREYXRhKCd0ZXh0Jyk7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKGUuY2xpcGJvYXJkRGF0YSAmJiBlLmNsaXBib2FyZERhdGEuZ2V0RGF0YSkge1xuICAgICAgICAgICAgICAgIC8vIERpcmVjdCBjbGlwYm9hcmREYXRhIGFjY2Vzc1xuICAgICAgICAgICAgICAgIHBhc3RlZERhdGEgPSBlLmNsaXBib2FyZERhdGEuZ2V0RGF0YSgndGV4dCcpO1xuICAgICAgICAgICAgfSBlbHNlIGlmICh3aW5kb3cuY2xpcGJvYXJkRGF0YSAmJiB3aW5kb3cuY2xpcGJvYXJkRGF0YS5nZXREYXRhKSB7XG4gICAgICAgICAgICAgICAgLy8gRm9yIElFXG4gICAgICAgICAgICAgICAgcGFzdGVkRGF0YSA9IHdpbmRvdy5jbGlwYm9hcmREYXRhLmdldERhdGEoJ3RleHQnKTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gSWYgd2UgY291bGRuJ3QgZ2V0IGNsaXBib2FyZCBkYXRhLCBkb24ndCBwcm9jZXNzXG4gICAgICAgICAgICBpZiAoIXBhc3RlZERhdGEpIHtcbiAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIC8vIFByb2Nlc3MgdGhlIHBhc3RlZCBkYXRhXG4gICAgICAgICAgICBsZXQgcHJvY2Vzc2VkRGF0YTtcbiAgICAgICAgICAgIGlmIChwYXN0ZWREYXRhLmNoYXJBdCgwKSA9PT0gJysnKSB7XG4gICAgICAgICAgICAgICAgLy8gS2VlcCAnKycgYW5kIHJlbW92ZSBvdGhlciBub24tZGlnaXQgY2hhcmFjdGVyc1xuICAgICAgICAgICAgICAgIHByb2Nlc3NlZERhdGEgPSAnKycgKyBwYXN0ZWREYXRhLnNsaWNlKDEpLnJlcGxhY2UoL1xcRC9nLCAnJyk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBhbGwgbm9uLWRpZ2l0IGNoYXJhY3RlcnNcbiAgICAgICAgICAgICAgICBwcm9jZXNzZWREYXRhID0gcGFzdGVkRGF0YS5yZXBsYWNlKC9cXEQvZywgJycpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBJbnNlcnQgY2xlYW5lZCBkYXRhIGludG8gdGhlIGlucHV0IGZpZWxkXG4gICAgICAgICAgICBjb25zdCBpbnB1dCA9IHRoaXM7XG4gICAgICAgICAgICBjb25zdCBzdGFydCA9IGlucHV0LnNlbGVjdGlvblN0YXJ0IHx8IDA7XG4gICAgICAgICAgICBjb25zdCBlbmQgPSBpbnB1dC5zZWxlY3Rpb25FbmQgfHwgMDtcbiAgICAgICAgICAgIGNvbnN0IGN1cnJlbnRWYWx1ZSA9ICQoaW5wdXQpLnZhbCgpIHx8ICcnO1xuICAgICAgICAgICAgY29uc3QgbmV3VmFsdWUgPSBjdXJyZW50VmFsdWUuc3Vic3RyaW5nKDAsIHN0YXJ0KSArIHByb2Nlc3NlZERhdGEgKyBjdXJyZW50VmFsdWUuc3Vic3RyaW5nKGVuZCk7XG5cbiAgICAgICAgICAgIC8vIFRlbXBvcmFyaWx5IHJlbW92ZSBtYXNrLCBzZXQgdmFsdWUsIHRoZW4gcmVhcHBseVxuICAgICAgICAgICAgZXh0ZW5zaW9uLiRtb2JpbGVfbnVtYmVyLmlucHV0bWFzayhcInJlbW92ZVwiKTtcbiAgICAgICAgICAgIGV4dGVuc2lvbi4kbW9iaWxlX251bWJlci52YWwobmV3VmFsdWUpO1xuXG4gICAgICAgICAgICAvLyBVc2Ugc2V0VGltZW91dCB0byBlbnN1cmUgdGhlIHZhbHVlIGlzIHNldCBiZWZvcmUgcmVhcHBseWluZyBtYXNrXG4gICAgICAgICAgICBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBUcmlnZ2VyIGlucHV0IGV2ZW50IHRvIHJlYXBwbHkgdGhlIG1hc2tcbiAgICAgICAgICAgICAgICAkKGlucHV0KS50cmlnZ2VyKCdpbnB1dCcpO1xuICAgICAgICAgICAgfSwgMTApO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBTZXQgdXAgdGhlIGlucHV0IG1hc2sgZm9yIHRoZSBlbWFpbCBpbnB1dFxuICAgICAgICBsZXQgdGltZW91dEVtYWlsSWQ7XG4gICAgICAgIGV4dGVuc2lvbi4kZW1haWwuaW5wdXRtYXNrKCdlbWFpbCcsIHtcbiAgICAgICAgICAgIG9uY29tcGxldGU6ICgpPT57XG4gICAgICAgICAgICAgICAgLy8gQ2xlYXIgdGhlIHByZXZpb3VzIHRpbWVyLCBpZiBpdCBleGlzdHNcbiAgICAgICAgICAgICAgICBpZiAodGltZW91dEVtYWlsSWQpIHtcbiAgICAgICAgICAgICAgICAgICAgY2xlYXJUaW1lb3V0KHRpbWVvdXRFbWFpbElkKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgLy8gU2V0IGEgbmV3IHRpbWVyIHdpdGggYSBkZWxheSBvZiAwLjUgc2Vjb25kc1xuICAgICAgICAgICAgICAgIHRpbWVvdXRFbWFpbElkID0gc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgIGV4dGVuc2lvbi5jYk9uQ29tcGxldGVFbWFpbCgpO1xuICAgICAgICAgICAgICAgIH0sIDUwMCk7XG4gICAgICAgICAgICB9LFxuICAgICAgICB9KTtcbiAgICAgICAgZXh0ZW5zaW9uLiRlbWFpbC5vbigncGFzdGUnLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIGV4dGVuc2lvbi5jYk9uQ29tcGxldGVFbWFpbCgpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvL0F0dGFjaCBhIGZvY3Vzb3V0IGV2ZW50IGxpc3RlbmVyIHRvIHRoZSBtb2JpbGUgbnVtYmVyIGlucHV0XG4gICAgICAgIGV4dGVuc2lvbi4kbW9iaWxlX251bWJlci5mb2N1c291dChmdW5jdGlvbiAoZSkge1xuICAgICAgICAgICAgbGV0IHBob25lID0gJChlLnRhcmdldCkudmFsKCkucmVwbGFjZSgvW14wLTldL2csIFwiXCIpO1xuICAgICAgICAgICAgaWYgKHBob25lID09PSAnJykge1xuICAgICAgICAgICAgICAgICQoZS50YXJnZXQpLnZhbCgnJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFdoZW4gdGhlIGRpYWwgc3RyaW5nIG92ZXJyaWRlIGlzIGZpbGxlZCB3aGlsZSB0aGUgbW9iaWxlIG51bWJlciBpcyBzdGlsbCBlbXB0eSxcbiAgICAgICAgLy8gY29weSBpdCBpbnRvIHRoZSAoZW1wdHkpIG1vYmlsZSBudW1iZXIgYW5kIGxldCB0aGUgbWFzayBlbmdhZ2UuIFdpdGhvdXQgYSBtb2JpbGVcbiAgICAgICAgLy8gbnVtYmVyIHRoZSBiYWNrZW5kIGRyb3BzIHRoZSB3aG9sZSBFeHRlcm5hbFBob25lcyByb3cgb24gc2F2ZSwgc2lsZW50bHkgY2xlYXJpbmdcbiAgICAgICAgLy8gdGhlIGRpYWwgc3RyaW5nIHRoZSB1c2VyIGp1c3QgdHlwZWQgKGlzc3VlICMxMDgxIGZvbGxvdy11cCkuXG4gICAgICAgIGV4dGVuc2lvbi4kbW9iaWxlX2RpYWxzdHJpbmcub24oJ2NoYW5nZScsIGZ1bmN0aW9uICgpIHtcbiAgICAgICAgICAgIGNvbnN0IGRpYWxzdHJpbmcgPSAodGhpcy52YWx1ZSB8fCAnJykudHJpbSgpO1xuICAgICAgICAgICAgY29uc3QgY3VycmVudE1vYmlsZSA9IGV4dGVuc2lvbi4kbW9iaWxlX251bWJlci5kYXRhKCdpbnB1dG1hc2snKVxuICAgICAgICAgICAgICAgID8gZXh0ZW5zaW9uLiRtb2JpbGVfbnVtYmVyLmlucHV0bWFzaygndW5tYXNrZWR2YWx1ZScpXG4gICAgICAgICAgICAgICAgOiAoZXh0ZW5zaW9uLiRtb2JpbGVfbnVtYmVyLnZhbCgpIHx8ICcnKTtcbiAgICAgICAgICAgIC8vIE9ubHkgYXV0by1maWxsIGZyb20gYSBwbGFpbiBwaG9uZS1udW1iZXIgZGlhbCBzdHJpbmcgKG9wdGlvbmFsIGxlYWRpbmcgXCIrXCIpLlxuICAgICAgICAgICAgLy8gQSBub24tbnVtZXJpYyBkaWFsIHN0cmluZyAoZS5nLiBcIlNJUC90cnVuay8xMjNcIikgd291bGQgYmUgbWFuZ2xlZCBieSB0aGVcbiAgICAgICAgICAgIC8vIGRpZ2l0LW9ubHkgbWFzaywgc28gaXQgaXMgbGVmdCB1bnRvdWNoZWQuXG4gICAgICAgICAgICBpZiAoL15cXCs/XFxkKyQvLnRlc3QoZGlhbHN0cmluZykgJiYgY3VycmVudE1vYmlsZSA9PT0gJycpIHtcbiAgICAgICAgICAgICAgICAvLyBSZW1vdmUgdGhlIGN1cnJlbnQgbWFzaywgaW5qZWN0IHRoZSByYXcgdmFsdWUgKHNvIGl0IGlzIG5vdCB0cnVuY2F0ZWQgYnkgYVxuICAgICAgICAgICAgICAgIC8vIHNob3J0ZXIgYWN0aXZlIG1hc2spLCB0aGVuIHJlLWluaXRpYWxpc2Ugc28gdGhlIHJpZ2h0IG1hc2sgaXMgY2hvc2VuIGFuZFxuICAgICAgICAgICAgICAgIC8vIGZvcm1hdHRpbmcgYXBwbGllZC4gJ2NoYW5nZScga2VlcHMgZGVwZW5kZW50IGhhbmRsZXJzIChhdmFpbGFiaWxpdHkpIGluIHN5bmMuXG4gICAgICAgICAgICAgICAgLy8gTk9URTogaW5wdXRtYXNrcygncmVtb3ZlJykgbnVsbHMgdGhlIGAuaW5wdXRtYXNrc2AgbWV0aG9kIG9uIHRoZSBqUXVlcnlcbiAgICAgICAgICAgICAgICAvLyBvYmplY3QgaXQgaXMgY2FsbGVkIG9uLCBzbyBjYWxsIGl0IG9uIGEgdGhyb3dhd2F5IHdyYXBwZXIsIG5vdCB0aGUgY2FjaGVkIG9uZS5cbiAgICAgICAgICAgICAgICAkKCcjbW9iaWxlX251bWJlcicpLmlucHV0bWFza3MoJ3JlbW92ZScpO1xuICAgICAgICAgICAgICAgIGV4dGVuc2lvbi4kbW9iaWxlX251bWJlci52YWwoZGlhbHN0cmluZyk7XG4gICAgICAgICAgICAgICAgZXh0ZW5zaW9uLmluaXRNb2JpbGVNYXNrKCk7XG4gICAgICAgICAgICAgICAgZXh0ZW5zaW9uLiRtb2JpbGVfbnVtYmVyLnRyaWdnZXIoJ2NoYW5nZScpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuXG5cblxuICAgIC8qKlxuICAgICAqIEdlbmVyYXRlIGEgbmV3IFNJUCBwYXNzd29yZC5cbiAgICAgKiBVc2VzIHRoZSBQYXNzd29yZFdpZGdldCBidXR0b24gbGlrZSBpbiBBTUkgbWFuYWdlci5cbiAgICAgKi9cbiAgICBnZW5lcmF0ZU5ld1NpcFBhc3N3b3JkKCkge1xuICAgICAgICAvLyBUcmlnZ2VyIHBhc3N3b3JkIGdlbmVyYXRpb24gdGhyb3VnaCB0aGUgd2lkZ2V0IGJ1dHRvbiAobGlrZSBpbiBBTUkpXG4gICAgICAgIGNvbnN0ICRnZW5lcmF0ZUJ0biA9IGV4dGVuc2lvbi4kc2lwX3NlY3JldC5jbG9zZXN0KCcudWkuaW5wdXQnKS5maW5kKCdidXR0b24uZ2VuZXJhdGUtcGFzc3dvcmQnKTtcbiAgICAgICAgaWYgKCRnZW5lcmF0ZUJ0bi5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAkZ2VuZXJhdGVCdG4udHJpZ2dlcignY2xpY2snKTtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDYWxsYmFjayBmdW5jdGlvbiB0byBiZSBjYWxsZWQgYmVmb3JlIHRoZSBmb3JtIGlzIHNlbnRcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gc2V0dGluZ3MgLSBUaGUgY3VycmVudCBzZXR0aW5ncyBvZiB0aGUgZm9ybVxuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IC0gVGhlIHVwZGF0ZWQgc2V0dGluZ3Mgb2YgdGhlIGZvcm1cbiAgICAgKi9cbiAgICBjYkJlZm9yZVNlbmRGb3JtKHNldHRpbmdzKSB7XG4gICAgICAgIGNvbnN0IHJlc3VsdCA9IHNldHRpbmdzO1xuICAgICAgICByZXN1bHQuZGF0YS5tb2JpbGVfbnVtYmVyID0gZXh0ZW5zaW9uLiRtb2JpbGVfbnVtYmVyLmlucHV0bWFzaygndW5tYXNrZWR2YWx1ZScpO1xuXG4gICAgICAgIC8vIFJlbW92ZSBmb3JtIGNvbnRyb2wgZmllbGRzIHRoYXQgc2hvdWxkbid0IGJlIHNlbnQgdG8gc2VydmVyXG4gICAgICAgIGRlbGV0ZSByZXN1bHQuZGF0YS5kaXJydHk7XG4gICAgICAgIGRlbGV0ZSByZXN1bHQuZGF0YS5zdWJtaXRNb2RlO1xuICAgICAgICBkZWxldGUgcmVzdWx0LmRhdGEudXNlcl9pZDsgLy8gUmVtb3ZlIHVzZXJfaWQgZmllbGQgdG8gcHJldmVudCB2YWxpZGF0aW9uIGlzc3Vlc1xuXG4gICAgICAgIC8vIERldGVybWluZSBpZiB0aGlzIGlzIGEgbmV3IHJlY29yZCAoY2hlY2sgaWYgd2UgaGF2ZSBhIHJlYWwgSUQpXG4gICAgICAgIHJldHVybiByZXN1bHQ7XG4gICAgfSxcbiAgICAvKipcbiAgICAgKiBDYWxsYmFjayBmdW5jdGlvbiB0byBiZSBjYWxsZWQgYWZ0ZXIgdGhlIGZvcm0gaGFzIGJlZW4gc2VudC5cbiAgICAgKiBAcGFyYW0ge09iamVjdH0gcmVzcG9uc2UgLSBUaGUgcmVzcG9uc2UgZnJvbSB0aGUgc2VydmVyIGFmdGVyIHRoZSBmb3JtIGlzIHNlbnRcbiAgICAgKi9cbiAgICBjYkFmdGVyU2VuZEZvcm0ocmVzcG9uc2UpIHtcbiAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCkge1xuICAgICAgICAgICAgLy8gU3RvcmUgdGhlIGN1cnJlbnQgZXh0ZW5zaW9uIG51bWJlciBhcyB0aGUgZGVmYXVsdCBudW1iZXIgZnJvbSByZXNwb25zZVxuICAgICAgICAgICAgaWYgKHJlc3BvbnNlLmRhdGEgJiYgcmVzcG9uc2UuZGF0YS5udW1iZXIpIHtcbiAgICAgICAgICAgICAgICBleHRlbnNpb24uZGVmYXVsdE51bWJlciA9IHJlc3BvbnNlLmRhdGEubnVtYmVyO1xuICAgICAgICAgICAgICAgIC8vIFVwZGF0ZSB0aGUgcGhvbmUgcmVwcmVzZW50YXRpb24gd2l0aCB0aGUgbmV3IGRlZmF1bHQgbnVtYmVyXG4gICAgICAgICAgICAgICAgRXh0ZW5zaW9uc0FQSS51cGRhdGVQaG9uZVJlcHJlc2VudChleHRlbnNpb24uZGVmYXVsdE51bWJlcik7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICAvLyBGb3JtLmpzIHdpbGwgaGFuZGxlIGFsbCByZWRpcmVjdCBsb2dpYyBiYXNlZCBvbiBzdWJtaXRNb2RlIGFuZCByZXNwb25zZS5yZWxvYWQgZnJvbSBzZXJ2ZXJcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dNdWx0aVN0cmluZyhyZXNwb25zZS5tZXNzYWdlcyk7XG4gICAgICAgIH1cbiAgICB9LFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgdGhlIGZvcm0gd2l0aCBjdXN0b20gc2V0dGluZ3MgZm9yIFJFU1QgQVBJIGludGVncmF0aW9uXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZUZvcm0oKSB7XG4gICAgICAgIC8vIENvbmZpZ3VyZSBGb3JtLmpzIGZvciBSRVNUIEFQSVxuICAgICAgICBGb3JtLiRmb3JtT2JqID0gZXh0ZW5zaW9uLiRmb3JtT2JqO1xuICAgICAgICBGb3JtLnVybCA9ICcjJzsgLy8gTm90IHVzZWQgd2l0aCBSRVNUIEFQSVxuICAgICAgICBGb3JtLnZhbGlkYXRlUnVsZXMgPSBleHRlbnNpb24udmFsaWRhdGVSdWxlcztcbiAgICAgICAgRm9ybS5jYkJlZm9yZVNlbmRGb3JtID0gZXh0ZW5zaW9uLmNiQmVmb3JlU2VuZEZvcm07XG4gICAgICAgIEZvcm0uY2JBZnRlclNlbmRGb3JtID0gZXh0ZW5zaW9uLmNiQWZ0ZXJTZW5kRm9ybTtcbiAgICAgICAgXG4gICAgICAgIC8vIENvbmZpZ3VyZSBSRVNUIEFQSSBpbnRlZ3JhdGlvblxuICAgICAgICBGb3JtLmFwaVNldHRpbmdzLmVuYWJsZWQgPSB0cnVlO1xuICAgICAgICBGb3JtLmFwaVNldHRpbmdzLmFwaU9iamVjdCA9IEVtcGxveWVlc0FQSTtcbiAgICAgICAgRm9ybS5hcGlTZXR0aW5ncy5zYXZlTWV0aG9kID0gJ3NhdmVSZWNvcmQnO1xuICAgICAgICBcbiAgICAgICAgLy8gRW5hYmxlIGF1dG9tYXRpYyBjaGVja2JveCB0byBib29sZWFuIGNvbnZlcnNpb25cbiAgICAgICAgLy8gVGhpcyBlbnN1cmVzIGNoZWNrYm94IHZhbHVlcyBhcmUgc2VudCBhcyB0cnVlL2ZhbHNlIGluc3RlYWQgb2YgXCJvblwiL3VuZGVmaW5lZFxuICAgICAgICBGb3JtLmNvbnZlcnRDaGVja2JveGVzVG9Cb29sID0gdHJ1ZTtcbiAgICAgICAgXG4gICAgICAgIC8vIEltcG9ydGFudCBzZXR0aW5ncyBmb3IgY29ycmVjdCBzYXZlIG1vZGVzIG9wZXJhdGlvblxuICAgICAgICBGb3JtLmFmdGVyU3VibWl0SW5kZXhVcmwgPSBgJHtnbG9iYWxSb290VXJsfWV4dGVuc2lvbnMvaW5kZXgvYDtcbiAgICAgICAgRm9ybS5hZnRlclN1Ym1pdE1vZGlmeVVybCA9IGAke2dsb2JhbFJvb3RVcmx9ZXh0ZW5zaW9ucy9tb2RpZnkvYDtcbiAgICAgICAgXG4gICAgICAgIEZvcm0uaW5pdGlhbGl6ZSgpO1xuICAgIH0sXG4gICAgLyoqXG4gICAgICogVjUuMCBBcmNoaXRlY3R1cmU6IExvYWQgZXh0ZW5zaW9uIGRhdGEgdmlhIFJFU1QgQVBJIChzaW1pbGFyIHRvIElWUiBtZW51IHBhdHRlcm4pXG4gICAgICovXG4gICAgbG9hZEV4dGVuc2lvbkRhdGEoKSB7XG4gICAgICAgIGNvbnN0IHJlY29yZElkID0gZXh0ZW5zaW9uLmdldFJlY29yZElkKCk7XG5cbiAgICAgICAgLy8gVXNlICduZXcnIGFzIElEIGZvciBuZXcgcmVjb3JkcyB0byBnZXQgZGVmYXVsdCB2YWx1ZXMgZnJvbSBzZXJ2ZXJcbiAgICAgICAgY29uc3QgYXBpSWQgPSByZWNvcmRJZCA9PT0gJycgPyAnbmV3JyA6IHJlY29yZElkO1xuXG4gICAgICAgIC8vIEhpZGUgbW9uaXRvcmluZyBlbGVtZW50cyBmb3IgbmV3IGVtcGxveWVlc1xuICAgICAgICBpZiAoYXBpSWQgPT09ICduZXcnKSB7XG4gICAgICAgICAgICAkKCcjc3RhdHVzJykuaGlkZSgpOyAvLyBIaWRlIHN0YXR1cyBsYWJlbFxuICAgICAgICAgICAgJCgnYVtkYXRhLXRhYj1cInN0YXR1c1wiXScpLmhpZGUoKTsgLy8gSGlkZSBtb25pdG9yaW5nIHRhYlxuICAgICAgICB9XG5cbiAgICAgICAgRW1wbG95ZWVzQVBJLmdldFJlY29yZChhcGlJZCwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICBpZiAocmVzcG9uc2UucmVzdWx0KSB7XG4gICAgICAgICAgICAgICAgLy8gTWFyayBhcyBuZXcgcmVjb3JkIGlmIHdlIGRvbid0IGhhdmUgYW4gSUQgKGZvbGxvd2luZyBDYWxsUXVldWVzIHBhdHRlcm4pXG4gICAgICAgICAgICAgICAgaWYgKCFyZWNvcmRJZCB8fCByZWNvcmRJZCA9PT0gJycpIHtcbiAgICAgICAgICAgICAgICAgICAgcmVzcG9uc2UuZGF0YS5faXNOZXcgPSB0cnVlO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIGV4dGVuc2lvbi5wb3B1bGF0ZUZvcm1XaXRoRGF0YShyZXNwb25zZS5kYXRhKTtcbiAgICAgICAgICAgICAgICAvLyBTdG9yZSBkZWZhdWx0IHZhbHVlcyBhZnRlciBkYXRhIGxvYWRcbiAgICAgICAgICAgICAgICBleHRlbnNpb24uZGVmYXVsdE51bWJlciA9IHJlc3BvbnNlLmRhdGEubnVtYmVyIHx8ICcnO1xuICAgICAgICAgICAgICAgIGV4dGVuc2lvbi5kZWZhdWx0RW1haWwgPSByZXNwb25zZS5kYXRhLnVzZXJfZW1haWwgfHwgJyc7XG4gICAgICAgICAgICAgICAgZXh0ZW5zaW9uLmRlZmF1bHRNb2JpbGVOdW1iZXIgPSByZXNwb25zZS5kYXRhLm1vYmlsZV9udW1iZXIgfHwgJyc7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIC8vIEZvciBuZXcgcmVjb3Jkcywgc3RpbGwgaW5pdGlhbGl6ZSBhdmF0YXIgZXZlbiBpZiBBUEkgZmFpbHNcbiAgICAgICAgICAgICAgICBpZiAocmVjb3JkSWQgPT09ICcnKSB7XG4gICAgICAgICAgICAgICAgICAgIGF2YXRhci5pbml0aWFsaXplKCk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dFcnJvcihyZXNwb25zZS5tZXNzYWdlcz8uZXJyb3IgfHwgJ0ZhaWxlZCB0byBsb2FkIGV4dGVuc2lvbiBkYXRhJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogR2V0IHJlY29yZCBJRCBmcm9tIFVSTCAobGlrZSBJVlIgbWVudSlcbiAgICAgKi9cbiAgICBnZXRSZWNvcmRJZCgpIHtcbiAgICAgICAgY29uc3QgdXJsUGFydHMgPSB3aW5kb3cubG9jYXRpb24ucGF0aG5hbWUuc3BsaXQoJy8nKTtcbiAgICAgICAgY29uc3QgbW9kaWZ5SW5kZXggPSB1cmxQYXJ0cy5pbmRleE9mKCdtb2RpZnknKTtcbiAgICAgICAgaWYgKG1vZGlmeUluZGV4ICE9PSAtMSAmJiB1cmxQYXJ0c1ttb2RpZnlJbmRleCArIDFdKSB7XG4gICAgICAgICAgICByZXR1cm4gdXJsUGFydHNbbW9kaWZ5SW5kZXggKyAxXTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gJyc7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBQb3B1bGF0ZSBmb3JtIHdpdGggZGF0YSBmcm9tIFJFU1QgQVBJIChWNS4wIGNsZWFuIGRhdGEgYXJjaGl0ZWN0dXJlKVxuICAgICAqL1xuICAgIHBvcHVsYXRlRm9ybVdpdGhEYXRhKGRhdGEpIHtcbiAgICAgICAgLy8gU3RvcmUgZXh0ZW5zaW9uc19sZW5ndGggZnJvbSBBUEkgZm9yIHVzZSBpbiBpbml0aWFsaXplSW5wdXRNYXNrc1xuICAgICAgICAvLyBUaGlzIHZhbHVlIE1VU1QgY29tZSBmcm9tIEFQSSAtIG5vIGRlZmF1bHRzIGluIEpTXG4gICAgICAgIGV4dGVuc2lvbi5leHRlbnNpb25zTGVuZ3RoID0gZGF0YS5leHRlbnNpb25zX2xlbmd0aDtcblxuICAgICAgICAvLyBVc2UgdW5pZmllZCBzaWxlbnQgcG9wdWxhdGlvbiBhcHByb2FjaCAoc2FtZSBhcyBJVlIgbWVudSlcbiAgICAgICAgRm9ybS5wb3B1bGF0ZUZvcm1TaWxlbnRseShkYXRhLCB7XG4gICAgICAgICAgICBhZnRlclBvcHVsYXRlOiAoZm9ybURhdGEpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIGRyb3Bkb3ducyB3aXRoIFY1LjAgc3BlY2lhbGl6ZWQgY2xhc3NlcyAtIGNvbXBsZXRlIGF1dG9tYXRpb25cbiAgICAgICAgICAgICAgICBleHRlbnNpb24uaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhDbGVhbkRhdGEoZm9ybURhdGEpO1xuXG4gICAgICAgICAgICAgICAgLy8gVXBkYXRlIGV4dGVuc2lvbiBudW1iZXIgaW4gYW55IFVJIGVsZW1lbnRzIGlmIG5lZWRlZFxuICAgICAgICAgICAgICAgIGlmIChmb3JtRGF0YS5udW1iZXIpIHtcbiAgICAgICAgICAgICAgICAgICAgJCgnI2V4dGVuc2lvbi1udW1iZXItZGlzcGxheScpLnRleHQoZm9ybURhdGEubnVtYmVyKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gUmUtaW5pdGlhbGl6ZSBhdmF0YXIgY29tcG9uZW50IGFmdGVyIGZvcm0gcG9wdWxhdGlvblxuICAgICAgICAgICAgICAgIGF2YXRhci5pbml0aWFsaXplKCk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gU2V0IGF2YXRhciBVUkwgZHluYW1pY2FsbHkgZnJvbSBBUEkgZGF0YVxuICAgICAgICAgICAgICAgIGF2YXRhci5zZXRBdmF0YXJVcmwoZm9ybURhdGEudXNlcl9hdmF0YXIpO1xuXG4gICAgICAgICAgICAgICAgLy8gSW5pdGlhbGl6ZSBleHRlbnNpb24gbW9kaWZ5IHN0YXR1cyBtb25pdG9yIGFmdGVyIGZvcm0gaXMgcG9wdWxhdGVkXG4gICAgICAgICAgICAgICAgaWYgKHR5cGVvZiBFeHRlbnNpb25Nb2RpZnlTdGF0dXNNb25pdG9yICE9PSAndW5kZWZpbmVkJykge1xuICAgICAgICAgICAgICAgICAgICBFeHRlbnNpb25Nb2RpZnlTdGF0dXNNb25pdG9yLmluaXRpYWxpemUoKTtcbiAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAvLyBVcGRhdGUgcGFnZSBoZWFkZXIgd2l0aCBlbXBsb3llZSBuYW1lIGFuZCBleHRlbnNpb24gbnVtYmVyXG4gICAgICAgICAgICAgICAgZXh0ZW5zaW9uLnVwZGF0ZVBhZ2VIZWFkZXIoZm9ybURhdGEudXNlcl91c2VybmFtZSwgZm9ybURhdGEubnVtYmVyKTtcblxuICAgICAgICAgICAgICAgIC8vIEluaXRpYWxpemUgcGFzc3dvcmQgd2lkZ2V0IGFmdGVyIGRhdGEgaXMgbG9hZGVkXG4gICAgICAgICAgICAgICAgZXh0ZW5zaW9uLmluaXRpYWxpemVQYXNzd29yZFdpZGdldChmb3JtRGF0YSk7XG5cbiAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIGlucHV0IG1hc2tzIGFmdGVyIGRhdGEgaXMgbG9hZGVkXG4gICAgICAgICAgICAgICAgZXh0ZW5zaW9uLmluaXRpYWxpemVJbnB1dE1hc2tzKCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gTk9URTogRm9ybS5pbml0aWFsaXplRGlycml0eSgpIHdpbGwgYmUgY2FsbGVkIGF1dG9tYXRpY2FsbHkgYnkgRm9ybS5wb3B1bGF0ZUZvcm1TaWxlbnRseSgpXG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGRyb3Bkb3ducyB3aXRoIGNsZWFuIGRhdGEgLSBWNS4wIEFyY2hpdGVjdHVyZVxuICAgICAqIFVzZXMgc3BlY2lhbGl6ZWQgY2xhc3NlcyB3aXRoIGNvbXBsZXRlIGF1dG9tYXRpb24gKG5vIG9uQ2hhbmdlIGNhbGxiYWNrcyBuZWVkZWQpXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhDbGVhbkRhdGEoZGF0YSkge1xuICAgICAgICAvLyBEZXN0cm95IGV4aXN0aW5nIGZvcndhcmRpbmcgZHJvcGRvd24gaW5zdGFuY2VzIGJlZm9yZSByZS1pbml0aWFsaXphdGlvblxuICAgICAgICAvLyBUaGlzIGVuc3VyZXMgcHJvcGVyIHJlLWNyZWF0aW9uIHdoZW4gZm9ybSBkYXRhIGlzIHJlbG9hZGVkIChlLmcuLCBhZnRlciBzYXZlKVxuICAgICAgICBjb25zdCBmb3J3YXJkaW5nRmllbGRzID0gWydmd2RfZm9yd2FyZGluZycsICdmd2RfZm9yd2FyZGluZ29uYnVzeScsICdmd2RfZm9yd2FyZGluZ29udW5hdmFpbGFibGUnXTtcbiAgICAgICAgZm9yd2FyZGluZ0ZpZWxkcy5mb3JFYWNoKGZpZWxkTmFtZSA9PiB7XG4gICAgICAgICAgICBpZiAoRXh0ZW5zaW9uU2VsZWN0b3IuaW5zdGFuY2VzLmhhcyhmaWVsZE5hbWUpKSB7XG4gICAgICAgICAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuZGVzdHJveShmaWVsZE5hbWUpO1xuICAgICAgICAgICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoYCMke2ZpZWxkTmFtZX0tZHJvcGRvd25gKTtcbiAgICAgICAgICAgICAgICBpZiAoJGRyb3Bkb3duLmxlbmd0aCkge1xuICAgICAgICAgICAgICAgICAgICAkZHJvcGRvd24ucmVtb3ZlKCk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEV4dGVuc2lvbiBkcm9wZG93bnMgd2l0aCBjdXJyZW50IGV4dGVuc2lvbiBleGNsdXNpb24gLSBWNS4wIHNwZWNpYWxpemVkIGNsYXNzXG4gICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmluaXQoJ2Z3ZF9mb3J3YXJkaW5nJywge1xuICAgICAgICAgICAgdHlwZTogJ3JvdXRpbmcnLFxuICAgICAgICAgICAgZXhjbHVkZUV4dGVuc2lvbnM6IFtkYXRhLm51bWJlcl0sXG4gICAgICAgICAgICBpbmNsdWRlRW1wdHk6IHRydWUsXG4gICAgICAgICAgICBkYXRhOiBkYXRhXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuaW5pdCgnZndkX2ZvcndhcmRpbmdvbmJ1c3knLCB7XG4gICAgICAgICAgICB0eXBlOiAncm91dGluZycsIFxuICAgICAgICAgICAgZXhjbHVkZUV4dGVuc2lvbnM6IFtkYXRhLm51bWJlcl0sXG4gICAgICAgICAgICBpbmNsdWRlRW1wdHk6IHRydWUsXG4gICAgICAgICAgICBkYXRhOiBkYXRhXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IuaW5pdCgnZndkX2ZvcndhcmRpbmdvbnVuYXZhaWxhYmxlJywge1xuICAgICAgICAgICAgdHlwZTogJ3JvdXRpbmcnLFxuICAgICAgICAgICAgZXhjbHVkZUV4dGVuc2lvbnM6IFtkYXRhLm51bWJlcl0sXG4gICAgICAgICAgICBpbmNsdWRlRW1wdHk6IHRydWUsXG4gICAgICAgICAgICBkYXRhOiBkYXRhXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gTmV0d29yayBmaWx0ZXIgZHJvcGRvd24gd2l0aCBBUEkgZGF0YSAtIFY1LjAgYmFzZSBjbGFzc1xuICAgICAgICBcbiAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5idWlsZERyb3Bkb3duKCdzaXBfbmV0d29ya2ZpbHRlcmlkJywgZGF0YSwge1xuICAgICAgICAgICAgYXBpVXJsOiBgL3BieGNvcmUvYXBpL3YzL25ldHdvcmstZmlsdGVyczpnZXRGb3JTZWxlY3Q/Y2F0ZWdvcmllc1tdPVNJUGAsXG4gICAgICAgICAgICBwbGFjZWhvbGRlcjogZ2xvYmFsVHJhbnNsYXRlLmV4X1NlbGVjdE5ldHdvcmtGaWx0ZXIsXG4gICAgICAgICAgICBjYWNoZTogZmFsc2VcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBWNS4wIGFyY2hpdGVjdHVyZSB3aXRoIGVtcHR5IGZvcm0gc2hvdWxkIG5vdCBoYXZlIEhUTUwgZW50aXRpZXMgaXNzdWVzXG4gICAgICAgIFxuICAgICAgICAvLyBIYW5kbGUgZXh0ZW5zaW9uIG51bWJlciBjaGFuZ2VzIC0gcmVidWlsZCBkcm9wZG93bnMgd2l0aCBuZXcgZXhjbHVzaW9uXG4gICAgICAgIGV4dGVuc2lvbi4kbnVtYmVyLm9mZignY2hhbmdlLmRyb3Bkb3duJykub24oJ2NoYW5nZS5kcm9wZG93bicsICgpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IG5ld0V4dGVuc2lvbiA9IGV4dGVuc2lvbi4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCAnbnVtYmVyJyk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIGlmIChuZXdFeHRlbnNpb24pIHtcbiAgICAgICAgICAgICAgICAvLyBVcGRhdGUgZXhjbHVzaW9ucyBmb3IgZm9yd2FyZGluZyBkcm9wZG93bnNcbiAgICAgICAgICAgICAgICBleHRlbnNpb24udXBkYXRlRm9yd2FyZGluZ0Ryb3Bkb3duc0V4Y2x1c2lvbihuZXdFeHRlbnNpb24pO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICBleHRlbnNpb24uaW5pdGlhbGl6ZUR0bWZNb2RlRHJvcGRvd24oKTtcbiAgICAgICAgZXh0ZW5zaW9uLmluaXRpYWxpemVUcmFuc3BvcnREcm9wZG93bihkYXRhKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBmb3J3YXJkaW5nIGRyb3Bkb3ducyB3aGVuIGV4dGVuc2lvbiBudW1iZXIgY2hhbmdlc1xuICAgICAqL1xuICAgIHVwZGF0ZUZvcndhcmRpbmdEcm9wZG93bnNFeGNsdXNpb24obmV3RXh0ZW5zaW9uKSB7XG4gICAgICAgIGNvbnN0IGZvcndhcmRpbmdGaWVsZHMgPSBbJ2Z3ZF9mb3J3YXJkaW5nJywgJ2Z3ZF9mb3J3YXJkaW5nb25idXN5JywgJ2Z3ZF9mb3J3YXJkaW5nb251bmF2YWlsYWJsZSddO1xuICAgICAgICBcbiAgICAgICAgZm9yd2FyZGluZ0ZpZWxkcy5mb3JFYWNoKGZpZWxkTmFtZSA9PiB7XG4gICAgICAgICAgICBjb25zdCBjdXJyZW50VmFsdWUgPSAkKGAjJHtmaWVsZE5hbWV9YCkudmFsKCk7XG4gICAgICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKGAjJHtmaWVsZE5hbWV9LWRyb3Bkb3duYCk7XG4gICAgICAgICAgICBjb25zdCBjdXJyZW50VGV4dCA9ICRkcm9wZG93bi5maW5kKCcudGV4dCcpLm5vdCgnLmRlZmF1bHQnKS5odG1sKCkgfHwgJyc7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIERlc3Ryb3kgZXhpc3RpbmcgaW5zdGFuY2UgZmlyc3RcbiAgICAgICAgICAgIEV4dGVuc2lvblNlbGVjdG9yLmRlc3Ryb3koZmllbGROYW1lKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gUmVtb3ZlIG9sZCBkcm9wZG93biBET00gZWxlbWVudFxuICAgICAgICAgICAgJGRyb3Bkb3duLnJlbW92ZSgpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBDcmVhdGUgbmV3IGRhdGEgb2JqZWN0IHdpdGggY3VycmVudCB2YWx1ZSBmb3IgcmVpbml0aWFsaXppbmdcbiAgICAgICAgICAgIGNvbnN0IHJlZnJlc2hEYXRhID0ge307XG4gICAgICAgICAgICByZWZyZXNoRGF0YVtmaWVsZE5hbWVdID0gY3VycmVudFZhbHVlO1xuICAgICAgICAgICAgcmVmcmVzaERhdGFbYCR7ZmllbGROYW1lfV9yZXByZXNlbnRgXSA9IGN1cnJlbnRUZXh0O1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBSZWluaXRpYWxpemUgd2l0aCBuZXcgZXhjbHVzaW9uXG4gICAgICAgICAgICBFeHRlbnNpb25TZWxlY3Rvci5pbml0KGZpZWxkTmFtZSwge1xuICAgICAgICAgICAgICAgIHR5cGU6ICdyb3V0aW5nJyxcbiAgICAgICAgICAgICAgICBleGNsdWRlRXh0ZW5zaW9uczogW25ld0V4dGVuc2lvbl0sXG4gICAgICAgICAgICAgICAgaW5jbHVkZUVtcHR5OiB0cnVlLFxuICAgICAgICAgICAgICAgIGRhdGE6IHJlZnJlc2hEYXRhXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHBhc3N3b3JkIHdpZGdldCBhZnRlciBmb3JtIGRhdGEgaXMgbG9hZGVkXG4gICAgICogVGhpcyBlbnN1cmVzIHZhbGlkYXRpb24gb25seSBoYXBwZW5zIGFmdGVyIHBhc3N3b3JkIGlzIHBvcHVsYXRlZCBmcm9tIFJFU1QgQVBJXG4gICAgICogQHBhcmFtIHtPYmplY3R9IGZvcm1EYXRhIC0gVGhlIGZvcm0gZGF0YSBsb2FkZWQgZnJvbSBSRVNUIEFQSVxuICAgICAqL1xuICAgIGluaXRpYWxpemVQYXNzd29yZFdpZGdldChmb3JtRGF0YSkge1xuICAgICAgICBpZiAoIWV4dGVuc2lvbi4kc2lwX3NlY3JldC5sZW5ndGgpIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEhpZGUgYW55IGxlZ2FjeSBidXR0b25zIGlmIHRoZXkgZXhpc3RcbiAgICAgICAgJCgnLmNsaXBib2FyZCcpLmhpZGUoKTtcbiAgICAgICAgJCgnI3Nob3ctaGlkZS1wYXNzd29yZCcpLmhpZGUoKTtcblxuICAgICAgICAvLyBEZXRlcm1pbmUgaWYgdGhpcyBpcyBhIG5ldyBleHRlbnNpb24gKG5vIElEKSBvciBleGlzdGluZyBvbmVcbiAgICAgICAgY29uc3QgaXNOZXdFeHRlbnNpb24gPSAhZm9ybURhdGEuaWQgfHwgZm9ybURhdGEuaWQgPT09ICcnO1xuXG4gICAgICAgIGNvbnN0IHdpZGdldCA9IFBhc3N3b3JkV2lkZ2V0LmluaXQoZXh0ZW5zaW9uLiRzaXBfc2VjcmV0LCB7XG4gICAgICAgICAgICB2YWxpZGF0aW9uOiBQYXNzd29yZFdpZGdldC5WQUxJREFUSU9OLlNPRlQsICAvLyBTb2Z0IHZhbGlkYXRpb24gLSBzaG93IHdhcm5pbmdzIGJ1dCBhbGxvdyBzdWJtaXNzaW9uXG4gICAgICAgICAgICBnZW5lcmF0ZUJ1dHRvbjogdHJ1ZSwgICAgICAgICAvLyBTaG93IGdlbmVyYXRlIGJ1dHRvblxuICAgICAgICAgICAgc2hvd1Bhc3N3b3JkQnV0dG9uOiB0cnVlLCAgICAgLy8gU2hvdyBzaG93L2hpZGUgcGFzc3dvcmQgdG9nZ2xlXG4gICAgICAgICAgICBjbGlwYm9hcmRCdXR0b246IHRydWUsICAgICAgICAvLyBTaG93IGNvcHkgdG8gY2xpcGJvYXJkIGJ1dHRvblxuICAgICAgICAgICAgc2hvd1N0cmVuZ3RoQmFyOiB0cnVlLCAgICAgICAgLy8gU2hvdyBwYXNzd29yZCBzdHJlbmd0aCBiYXJcbiAgICAgICAgICAgIHNob3dXYXJuaW5nczogdHJ1ZSwgICAgICAgICAgIC8vIFNob3cgdmFsaWRhdGlvbiB3YXJuaW5nc1xuICAgICAgICAgICAgdmFsaWRhdGVPbklucHV0OiB0cnVlLCAgICAgICAgLy8gVmFsaWRhdGUgYXMgdXNlciB0eXBlc1xuICAgICAgICAgICAgY2hlY2tPbkxvYWQ6IHRydWUsIC8vIEFsd2F5cyB2YWxpZGF0ZSBpZiBwYXNzd29yZCBmaWVsZCBoYXMgdmFsdWVcbiAgICAgICAgICAgIG1pblNjb3JlOiA2MCwgICAgICAgICAgICAgICAgIC8vIE1hdGNoIHRoZSBhdXRob3JpdGF0aXZlIFNJUCB0aHJlc2hvbGQgb24gdGhlIHNlcnZlclxuICAgICAgICAgICAgZ2VuZXJhdGVMZW5ndGg6IDIwLCAgICAgICAgICAgLy8gMjAgY2hhcnMgbWF4IGZvciBHcmFuZHN0cmVhbSBHRE1TIGNvbXBhdGliaWxpdHlcbiAgICAgICAgICAgIGluY2x1ZGVTcGVjaWFsOiBmYWxzZSwgICAgICAgIC8vIEV4Y2x1ZGUgc3BlY2lhbCBjaGFyYWN0ZXJzIGZvciBTSVAgY29tcGF0aWJpbGl0eVxuICAgICAgICAgICAgb25HZW5lcmF0ZTogKHBhc3N3b3JkKSA9PiB7XG4gICAgICAgICAgICAgICAgLy8gVHJpZ2dlciBmb3JtIGNoYW5nZSB0byBlbmFibGUgc2F2ZSBidXR0b25cbiAgICAgICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgb25WYWxpZGF0ZTogKGlzVmFsaWQsIHNjb3JlLCBtZXNzYWdlcykgPT4ge1xuICAgICAgICAgICAgICAgIC8vIE9wdGlvbmFsOiBIYW5kbGUgdmFsaWRhdGlvbiByZXN1bHRzIGlmIG5lZWRlZFxuICAgICAgICAgICAgICAgIC8vIFRoZSB3aWRnZXQgd2lsbCBoYW5kbGUgdmlzdWFsIGZlZWRiYWNrIGF1dG9tYXRpY2FsbHlcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBTdG9yZSB3aWRnZXQgaW5zdGFuY2UgZm9yIGxhdGVyIHVzZVxuICAgICAgICBleHRlbnNpb24ucGFzc3dvcmRXaWRnZXQgPSB3aWRnZXQ7XG4gICAgICAgIFxuICAgICAgICAvLyBGb3IgbmV3IGV4dGVuc2lvbnMgb25seTogYXV0by1nZW5lcmF0ZSBwYXNzd29yZCBpZiBmaWVsZCBpcyBlbXB0eVxuICAgICAgICBpZiAoaXNOZXdFeHRlbnNpb24gJiYgZXh0ZW5zaW9uLiRzaXBfc2VjcmV0LnZhbCgpID09PSAnJykge1xuICAgICAgICAgICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgICAgICAgY29uc3QgJGdlbmVyYXRlQnRuID0gZXh0ZW5zaW9uLiRzaXBfc2VjcmV0LmNsb3Nlc3QoJy51aS5pbnB1dCcpLmZpbmQoJ2J1dHRvbi5nZW5lcmF0ZS1wYXNzd29yZCcpO1xuICAgICAgICAgICAgICAgIGlmICgkZ2VuZXJhdGVCdG4ubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgICAgICAgICAkZ2VuZXJhdGVCdG4udHJpZ2dlcignY2xpY2snKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9LCAxMDApO1xuICAgICAgICB9XG4gICAgfSxcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIERUTUYgbW9kZSBkcm9wZG93biB3aXRoIHN0YW5kYXJkIEZvbWFudGljIFVJIChQSFAtcmVuZGVyZWQpXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZUR0bWZNb2RlRHJvcGRvd24oKSB7XG4gICAgICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKCcjc2lwX2R0bWZtb2RlLWRyb3Bkb3duJyk7XG4gICAgICAgICAgICBpZiAoJGRyb3Bkb3duLmxlbmd0aCA9PT0gMCkgcmV0dXJuO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBJbml0aWFsaXplIHdpdGggc3RhbmRhcmQgRm9tYW50aWMgVUkgLSBpdCdzIGFscmVhZHkgcmVuZGVyZWQgYnkgUEhQXG4gICAgICAgICAgICAkZHJvcGRvd24uZHJvcGRvd24oe1xuICAgICAgICAgICAgICAgIG9uQ2hhbmdlOiAoKSA9PiBGb3JtLmRhdGFDaGFuZ2VkKClcbiAgICAgICAgICAgIH0pO1xuICAgICB9LFxuICAgICAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHRyYW5zcG9ydCBwcm90b2NvbCBkcm9wZG93biB3aXRoIHN0YW5kYXJkIEZvbWFudGljIFVJIChQSFAtcmVuZGVyZWQpXG4gICAgICpcbiAgICAgKiBUaGUgZGVwcmVjYXRlZCBcInRsc1wiIG9wdGlvbiBzdGF5cyBvbmx5IGZvciBlbXBsb3llZXMgdGhhdCBhbHJlYWR5IGhhdmUgaXQgc2F2ZWQsXG4gICAgICogYWNjb21wYW5pZWQgYnkgYSB3YXJuaW5nIHN1Z2dlc3RpbmcgdGhlIFwiPG51bWJlcj4tVExTXCIgdXNlcm5hbWUgaW5zdGVhZC5cbiAgICAgKiBAcGFyYW0ge09iamVjdH0gZGF0YSAtIEVtcGxveWVlIGRhdGEgZnJvbSBSRVNUIEFQSVxuICAgICAqL1xuICAgIGluaXRpYWxpemVUcmFuc3BvcnREcm9wZG93bihkYXRhKSB7XG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoJyNzaXBfdHJhbnNwb3J0LWRyb3Bkb3duJyk7XG4gICAgICAgIGlmICgkZHJvcGRvd24ubGVuZ3RoID09PSAwKSByZXR1cm47XG5cbiAgICAgICAgJCgnI3NpcC10cmFuc3BvcnQtdGxzLXdhcm5pbmcnKS5yZW1vdmUoKTtcbiAgICAgICAgaWYgKGRhdGEuc2lwX3RyYW5zcG9ydCA9PT0gJ3RscycpIHtcbiAgICAgICAgICAgIGNvbnN0IG1lc3NhZ2UgPSBnbG9iYWxUcmFuc2xhdGUuZXhfU2lwVHJhbnNwb3J0VGxzRGVwcmVjYXRlZFxuICAgICAgICAgICAgICAgIC5yZXBsYWNlKC8lbnVtYmVyJS9nLCAkKCc8ZGl2PicpLnRleHQoZGF0YS5udW1iZXIgfHwgJycpLmh0bWwoKSk7XG4gICAgICAgICAgICAkZHJvcGRvd24uY2xvc2VzdCgnLmZpZWxkJykuYWZ0ZXIoXG4gICAgICAgICAgICAgICAgYDxkaXYgaWQ9XCJzaXAtdHJhbnNwb3J0LXRscy13YXJuaW5nXCIgY2xhc3M9XCJ1aSB3YXJuaW5nIG1lc3NhZ2UgdmlzaWJsZVwiPiR7bWVzc2FnZX08L2Rpdj5gXG4gICAgICAgICAgICApO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgJGRyb3Bkb3duLmZpbmQoJy5tZW51IC5pdGVtW2RhdGEtdmFsdWU9XCJ0bHNcIl0nKS5yZW1vdmUoKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEluaXRpYWxpemUgd2l0aCBzdGFuZGFyZCBGb21hbnRpYyBVSSAtIGl0J3MgYWxyZWFkeSByZW5kZXJlZCBieSBQSFBcbiAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKHtcbiAgICAgICAgICAgIG9uQ2hhbmdlOiAoKSA9PiBGb3JtLmRhdGFDaGFuZ2VkKClcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBwYWdlIGhlYWRlciB3aXRoIGVtcGxveWVlIG5hbWUgYW5kIGV4dGVuc2lvbiBudW1iZXJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZW1wbG95ZWVOYW1lIC0gTmFtZSBvZiB0aGUgZW1wbG95ZWVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZXh0ZW5zaW9uTnVtYmVyIC0gRXh0ZW5zaW9uIG51bWJlciAob3B0aW9uYWwpXG4gICAgICovXG4gICAgdXBkYXRlUGFnZUhlYWRlcihlbXBsb3llZU5hbWUsIGV4dGVuc2lvbk51bWJlcikge1xuICAgICAgICBjb25zdCAkaGVhZGVyID0gJCgnaDEgLmNvbnRlbnQnKTtcblxuICAgICAgICBpZiAoZW1wbG95ZWVOYW1lICYmIGVtcGxveWVlTmFtZS50cmltKCkgIT09ICcnKSB7XG4gICAgICAgICAgICAvLyBFeGlzdGluZyBlbXBsb3llZSB3aXRoIG5hbWU6IHVzZXItY29udHJvbGxlZCB2YWx1ZXMgZ28gaW4gYXMgdGV4dCAoR0hTQS1xaGg1LTRwM2gtNmp3eClcbiAgICAgICAgICAgIGxldCBoZWFkZXJUZXh0ID0gZW1wbG95ZWVOYW1lO1xuXG4gICAgICAgICAgICAvLyBBZGQgZXh0ZW5zaW9uIG51bWJlciBpZiBhdmFpbGFibGVcbiAgICAgICAgICAgIGlmIChleHRlbnNpb25OdW1iZXIgJiYgZXh0ZW5zaW9uTnVtYmVyLnRyaW0oKSAhPT0gJycpIHtcbiAgICAgICAgICAgICAgICBoZWFkZXJUZXh0ICs9IGAgPCR7ZXh0ZW5zaW9uTnVtYmVyfT5gO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAkaGVhZGVyLmVtcHR5KCkuYXBwZW5kKCQoJzxpPicpLmFkZENsYXNzKCd1c2VyIG91dGxpbmUgaWNvbicpLCAnICcsIGRvY3VtZW50LmNyZWF0ZVRleHROb2RlKGhlYWRlclRleHQpKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIC8vIE5ldyBlbXBsb3llZSBvciBubyBuYW1lIHlldFxuICAgICAgICAgICAgJGhlYWRlci5odG1sKGdsb2JhbFRyYW5zbGF0ZS5leF9DcmVhdGVOZXdFeHRlbnNpb24pO1xuICAgICAgICB9XG4gICAgfVxufTtcblxuXG4vKipcbiAqIERlZmluZSBhIGN1c3RvbSBydWxlIGZvciBqUXVlcnkgZm9ybSB2YWxpZGF0aW9uIG5hbWVkICdleHRlbnNpb25SdWxlJy5cbiAqIFRoZSBydWxlIGNoZWNrcyBpZiBhIGZvcndhcmRpbmcgbnVtYmVyIGlzIHNlbGVjdGVkIGJ1dCB0aGUgcmluZyBsZW5ndGggaXMgemVybyBvciBub3Qgc2V0LlxuICogQHJldHVybnMge2Jvb2xlYW59IC0gVGhlIHZhbGlkYXRpb24gcmVzdWx0LiBJZiBmb3J3YXJkaW5nIGlzIHNldCBhbmQgcmluZyBsZW5ndGggaXMgemVybyBvciBub3Qgc2V0LCBpdCByZXR1cm5zIGZhbHNlIChpbnZhbGlkKS4gT3RoZXJ3aXNlLCBpdCByZXR1cm5zIHRydWUgKHZhbGlkKS5cbiAqL1xuJC5mbi5mb3JtLnNldHRpbmdzLnJ1bGVzLmV4dGVuc2lvblJ1bGUgPSAoKSA9PiB7XG4gICAgLy8gR2V0IHJpbmcgbGVuZ3RoIGFuZCBmb3J3YXJkaW5nIG51bWJlciBmcm9tIHRoZSBmb3JtXG4gICAgY29uc3QgZndkUmluZ0xlbmd0aCA9IGV4dGVuc2lvbi4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCAnZndkX3JpbmdsZW5ndGgnKTtcbiAgICBjb25zdCBmd2RGb3J3YXJkaW5nID0gZXh0ZW5zaW9uLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZScsICdmd2RfZm9yd2FyZGluZycpO1xuXG4gICAgLy8gSWYgZm9yd2FyZGluZyBudW1iZXIgaXMgc2V0IGFuZCByaW5nIGxlbmd0aCBpcyB6ZXJvIG9yIG5vdCBzZXQsIHJldHVybiBmYWxzZSAoaW52YWxpZClcbiAgICBpZiAoZndkRm9yd2FyZGluZy5sZW5ndGggPiAwXG4gICAgICAgICYmIChcbiAgICAgICAgICAgIGZ3ZFJpbmdMZW5ndGggPT09IDBcbiAgICAgICAgICAgIHx8XG4gICAgICAgICAgICBmd2RSaW5nTGVuZ3RoID09PSAnJ1xuICAgICAgICApKSB7XG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICAvLyBPdGhlcndpc2UsIHJldHVybiB0cnVlICh2YWxpZClcbiAgICByZXR1cm4gdHJ1ZTtcbn07XG5cbi8qKlxuICogQ2hlY2tzIGlmIHRoZSBudW1iZXIgaXMgdGFrZW4gYnkgYW5vdGhlciBhY2NvdW50XG4gKiBAcmV0dXJucyB7Ym9vbGVhbn0gVHJ1ZSBpZiB0aGUgcGFyYW1ldGVyIGhhcyB0aGUgJ2hpZGRlbicgY2xhc3MsIGZhbHNlIG90aGVyd2lzZVxuICovXG4kLmZuLmZvcm0uc2V0dGluZ3MucnVsZXMuZXhpc3RSdWxlID0gKHZhbHVlLCBwYXJhbWV0ZXIpID0+ICQoYCMke3BhcmFtZXRlcn1gKS5oYXNDbGFzcygnaGlkZGVuJyk7XG5cblxuJC5mbi5mb3JtLnNldHRpbmdzLnJ1bGVzLnBhc3N3b3JkU3RyZW5ndGggPSAoKSA9PiB7XG4gICAgaWYgKCFleHRlbnNpb24ucGFzc3dvcmRXaWRnZXQpIHtcbiAgICAgICAgcmV0dXJuIHRydWU7IC8vIFBhc3MgdmFsaWRhdGlvbiBpZiB3aWRnZXQgbm90IGluaXRpYWxpemVkXG4gICAgfVxuXG4gICAgY29uc3QgdmFsdWUgPSBleHRlbnNpb24uJHNpcF9zZWNyZXQudmFsKCk7XG5cbiAgICAvLyBBbiBlbXB0eSBvciBtYXNrZWQgKHVuY2hhbmdlZCkgZXhpc3RpbmcgcGFzc3dvcmQgaXMgbm90IHJlLWdhdGVkLlxuICAgIGlmICghdmFsdWUgfHwgUGFzc3dvcmRXaWRnZXQuaXNNYXNrZWRQYXNzd29yZCh2YWx1ZSkpIHtcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuXG4gICAgLy8gR2F0ZSBvbiBhIHN5bmNocm9ub3VzIGxvY2FsIHNjb3JlIG9mIHRoZSBDVVJSRU5UIGZpZWxkIHZhbHVlIHJhdGhlciB0aGFuIHRoZVxuICAgIC8vIGFzeW5jIHN0YXRlLnNjb3JlLiBzdGF0ZS5zY29yZSBpcyBvbmx5IHdyaXR0ZW4gd2hlbiB0aGUgZGVib3VuY2VkL2luLWZsaWdodFxuICAgIC8vIHZhbGlkYXRpb24gY2FsbGJhY2sgY29tcGxldGVzLCBzbyByZWFkaW5nIGl0IGF0IHN1Ym1pdCB0aW1lIGNhbiBzZWUgZWl0aGVyIGFcbiAgICAvLyBub3QteWV0LWNvbXB1dGVkIDAgKGZhbHNlIHJlamVjdCkgb3IgYSBzdGFsZSBoaWdoIHNjb3JlIGZyb20gYSBwcmV2aW91c2x5XG4gICAgLy8gdmFsaWRhdGVkIHN0cm9uZ2VyIHZhbHVlIChmYWxzZSBhY2NlcHQpLiBTY29yaW5nIHRoZSBjdXJyZW50IHZhbHVlIGhlcmUgaXNcbiAgICAvLyByYWNlLWZyZWU7IHRoZSBzZXJ2ZXIgcmVzdWx0IHN0aWxsIGRyaXZlcyB0aGUgbGl2ZSBwcm9ncmVzcyBiYXIgYW5kIHdhcm5pbmdzLlxuICAgIHJldHVybiBQYXNzd29yZFdpZGdldC5zY29yZVBhc3N3b3JkTG9jYWwodmFsdWUpID49IDYwOyAvLyBNYXRjaCB0aGUgc2VydmVyJ3MgU0lQIHRocmVzaG9sZFxufTtcblxuLyoqXG4gKiAgSW5pdGlhbGl6ZSBFbXBsb3llZSBmb3JtIG9uIGRvY3VtZW50IHJlYWR5XG4gKi9cbiQoZG9jdW1lbnQpLnJlYWR5KCgpID0+IHtcbiAgICBleHRlbnNpb24uaW5pdGlhbGl6ZSgpO1xufSk7XG4iXX0=