"use strict";

function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

function _defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } }

function _createClass(Constructor, protoProps, staticProps) { if (protoProps) _defineProperties(Constructor.prototype, protoProps); if (staticProps) _defineProperties(Constructor, staticProps); return Constructor; }

function _defineProperty(obj, key, value) { if (key in obj) { Object.defineProperty(obj, key, { value: value, enumerable: true, configurable: true, writable: true }); } else { obj[key] = value; } return obj; }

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

/* global globalRootUrl, globalTranslate, Form, PbxApi, ClipboardJS, NetworkFiltersAPI, DynamicDropdownBuilder, TooltipBuilder, PasswordScore, i18n, ProvidersAPI, SipProvidersAPI, IaxProvidersAPI, PasswordWidget */

/**
 * Base class for provider management forms
 * @class ProviderBase
 */
var ProviderBase = /*#__PURE__*/function () {
  // Class constants for selectors

  /**
   * Constructor
   * @param {string} providerType - Type of provider (SIP or IAX)
   */
  function ProviderBase(providerType) {
    _classCallCheck(this, ProviderBase);

    this.providerType = providerType; // Cache jQuery objects

    this.$formObj = $(ProviderBase.SELECTORS.FORM);
    this.$secret = $(ProviderBase.SELECTORS.SECRET);
    this.$checkBoxes = $(ProviderBase.SELECTORS.CHECKBOXES);
    this.$accordions = $(ProviderBase.SELECTORS.ACCORDIONS);
    this.$description = $(ProviderBase.SELECTORS.DESCRIPTION);
    this.$passwordTooltipIcon = $(ProviderBase.SELECTORS.PASSWORD_TOOLTIP_ICON);
    this.$popuped = $(ProviderBase.SELECTORS.POPUPED); // Track if this is a new provider (not existing in database)

    this.isNewProvider = false; // Track if form is fully initialized

    this.formInitialized = false; // Host input validation regex: IPv4 address, IPv4 CIDR (/0-/32), hostname,
    // or IPv6 address/CIDR (/0-/128), optionally bracketed (#1109).
    // The IPv6 shape is loose; the backend validates it strictly.

    this.hostInputValidation = new RegExp('^(((\\d|[1-9]\\d|1\\d{2}|2[0-4]\\d|25[0-5])\\.){3}' + '(\\d|[1-9]\\d|1\\d{2}|2[0-4]\\d|25[0-5])' + '(\\/(\\d|[1-2]\\d|3[0-2]))?' + '|[a-zA-Z0-9-]{0,61}[a-zA-Z0-9](?:\\.[a-zA-Z]{2,})+' + '|\\[?[0-9a-fA-F]{0,4}(:[0-9a-fA-F]{0,4}){2,8}(:(\\d{1,3}\\.){3}\\d{1,3})?\\]?' + '(\\/(\\d|[1-9]\\d|1[01]\\d|12[0-8]))?)$');
  }
  /**
   * Initialize the provider form following CallQueues pattern
   *
   * Flow:
   * 1. Initialize UI components first (synchronous)
   * 2. Initialize form with validation
   * 3. Load data from API (asynchronous, last)
   */


  _createClass(ProviderBase, [{
    key: "initialize",
    value: function initialize() {
      // 1. Initialize UI components first (synchronous)
      this.initializeUIComponents(); // 2. Initialize event handlers

      this.initializeEventHandlers(); // 3. Initialize form with REST API settings (before loading data)

      this.initializeForm(); // 4. Load form data via REST API (last, after all UI is initialized)

      this.loadFormData();
    }
    /**
     * Load form data via REST API
     * This is called last, after all UI components are initialized
     */

  }, {
    key: "loadFormData",
    value: function loadFormData() {
      var _this = this;

      var providerId = $('#id').val() || '';
      var currentDescription = this.$description.val() || ''; // Check for copy mode from URL parameter or hidden field

      var copyFromId = $('#copy-from-id').val();
      var urlParams = new URLSearchParams(window.location.search);
      var copyParam = urlParams.get('copy');
      this.isCopyMode = false; // Save as class property
      // Select appropriate API client based on provider type

      var apiClient;

      if (this.providerType === 'SIP') {
        apiClient = SipProvidersAPI;
      } else if (this.providerType === 'IAX') {
        apiClient = IaxProvidersAPI;
      } else {
        apiClient = ProvidersAPI;
      } // Show loading state


      this.showLoadingState(); // Update header immediately for better UX

      this.updatePageHeader(currentDescription);

      if (copyParam || copyFromId) {
        // Copy mode - use the new RESTful copy endpoint
        var sourceId = copyParam || copyFromId;
        this.isCopyMode = true;
        this.isNewProvider = true; // Copy creates a new provider
        // Call the copy custom method

        apiClient.callCustomMethod('copy', {
          id: sourceId
        }, function (response) {
          _this.hideLoadingState();

          if (response.result && response.data) {
            // Mark as new record for copy
            response.data._isNew = true;

            _this.populateForm(response.data); // Mark form as changed to enable save button


            Form.dataChanged();
          } else {
            // Show error
            UserMessage.showMultiString(response.messages);
          }
        });
      } else {
        // Determine if this is a new provider
        this.isNewProvider = !providerId || providerId === '' || providerId === 'new'; // Use getRecord method from PbxApiClient
        // It automatically handles new records (calls getDefault) and existing records

        apiClient.getRecord(providerId || 'new', function (response) {
          _this.hideLoadingState();

          if (response.result && response.data) {
            // Mark as new record if we don't have an ID
            if (!response.data.id || response.data.id === '') {
              response.data._isNew = true;
              _this.isNewProvider = true;
            }

            _this.populateForm(response.data);
          } else {
            // Show error for existing records that failed to load
            if (providerId && providerId !== 'new') {
              UserMessage.showMultiString(response.messages);
            }
          }
        });
      }
    }
    /**
     * Populate form with data from REST API
     * Following CallQueues pattern with initializeDropdownsWithData
     * @param {Object} data - Form data from API
     */

  }, {
    key: "populateForm",
    value: function populateForm(data) {
      var _this2 = this;

      // Store provider data for later use
      this.providerData = data; // Update isNewProvider flag from API response if provided
      // If _isNew flag is present in data (set by getDefault or copy), use it

      if (data._isNew !== undefined) {
        this.isNewProvider = data._isNew;
      } // Otherwise keep the value set in loadFormData()
      // Use unified silent population approach (CallQueues pattern)


      Form.populateFormSilently(data, {
        beforePopulate: function beforePopulate(formData) {
          // Initialize dropdowns first with form data (only once)
          _this2.initializeDropdownsWithData(data);
        },
        afterPopulate: function afterPopulate(formData) {
          // Manually populate specific fields if needed by child classes
          _this2.populateFormData(data); // Update visibility based on loaded data


          _this2.updateVisibilityElements();
        }
      }); // Initialize tooltip popups after form is populated

      this.$popuped.popup();
    }
    /**
     * Initialize UI components
     * Called first, before data loading
     */

  }, {
    key: "initializeUIComponents",
    value: function initializeUIComponents() {
      // Initialize basic UI components (synchronous)
      this.$checkBoxes.checkbox();
      this.initializeAccordion(); // Initialize tooltip popups

      this.$popuped.popup(); // Dynamic dropdowns are initialized later in initializeDropdownsWithData (after data is loaded)
    }
    /**
     * Initialize all dropdowns following V5.0 clean data pattern
     * Called AFTER populateFormData to ensure clean data flow
     * @param {object} data - Provider data from API containing complete field values and represent text
     */

  }, {
    key: "initializeDropdownsWithData",
    value: function initializeDropdownsWithData() {
      var data = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {};
      // Initialize dynamic dropdowns (API-based - uses DynamicDropdownBuilder with complete data)
      this.initializeNetworkFilterDropdown(data); // Initialize static dropdowns (rendered by PHP - use standard Fomantic UI)

      this.initializeRegistrationTypeDropdown();
    }
    /**
     * Initialize registration type dropdown with standard Fomantic UI (PHP-rendered)
     * This dropdown needs custom onChange for provider-specific visibility logic
     */

  }, {
    key: "initializeRegistrationTypeDropdown",
    value: function initializeRegistrationTypeDropdown() {
      var _this3 = this;

      var $dropdown = $('#registration_type-dropdown');

      if ($dropdown.length === 0) {
        return;
      } // For static dropdowns rendered by PHP, use simple Fomantic UI initialization
      // This dropdown needs custom onChange for complex field visibility logic


      $dropdown.dropdown({
        onChange: function onChange(value) {
          _this3.updateVisibilityElements(); // Update validation rules based on registration type


          Form.validateRules = _this3.getValidateRules();
          Form.dataChanged();
        }
      });
    }
    /**
     * Initialize accordion with callbacks
     */

  }, {
    key: "initializeAccordion",
    value: function initializeAccordion() {
      var self = this;
      this.$accordions.accordion({
        onOpen: function onOpen() {
          // Update field visibility when accordion opens
          setTimeout(function () {
            if (typeof self.updateVisibilityElements === 'function') {
              self.updateVisibilityElements();
            }
          }, 50);
        }
      });
    }
    /**
     * Initialize network filter dropdown following V5.0 clean data pattern
     * @param {object} data - Provider data from API containing networkfilterid and networkfilterid_represent
     */

  }, {
    key: "initializeNetworkFilterDropdown",
    value: function initializeNetworkFilterDropdown() {
      var data = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {};
      var category = this.providerType || 'SIP'; // V5.0 pattern: Complete automation - no custom onChange needed

      DynamicDropdownBuilder.buildDropdown('networkfilterid', data, {
        apiUrl: "/pbxcore/api/v3/network-filters:getForSelect?categories[]=".concat(category),
        placeholder: globalTranslate.pr_NetworkFilter,
        cache: false // No onChange callback - DynamicDropdownBuilder handles everything automatically:
        // - Hidden input synchronization
        // - Change event triggering  
        // - Form.dataChanged() notification
        // - Validation error clearing

      });
    }
    /**
     * Initialize event handlers
     * Called after UI components, before form initialization
     */

  }, {
    key: "initializeEventHandlers",
    value: function initializeEventHandlers() {
      var _this4 = this;

      var self = this; // Update header when provider name changes

      this.$description.on('input', function () {
        self.updatePageHeader($(this).val());
      }); // Prevent browser password manager for generated passwords

      this.$secret.on('focus', function () {
        _this4.$secret.attr('autocomplete', 'new-password');
      });
    }
    /**
     * Initialize password widget with default configuration
     */

  }, {
    key: "initializePasswordWidget",
    value: function initializePasswordWidget() {
      // Initialize the password widget with default configuration
      if (this.$secret.length > 0) {
        // Hide legacy HTML buttons - PasswordWidget will manage its own buttons
        $('.clipboard').hide();
        $('#show-hide-password').hide(); // Default configuration for providers - will be updated based on registration type

        var widget = PasswordWidget.init(this.$secret, {
          validation: PasswordWidget.VALIDATION.SOFT,
          generateButton: true,
          showPasswordButton: true,
          // Will be updated based on registration type
          clipboardButton: true,
          // Keep copy button for all modes
          showStrengthBar: true,
          showWarnings: true,
          validateOnInput: true,
          checkOnLoad: false,
          // Don't validate on load, let updateVisibilityElements handle it
          minScore: 60,
          generateLength: 32 // Provider passwords should be 32 chars for better security

        }); // Store widget instance for later use

        this.passwordWidget = widget; // Reinitialize popups for newly created PasswordWidget buttons

        this.$secret.closest('.ui.input').find('button[data-content]').popup({
          on: 'hover',
          position: 'top center',
          variation: 'tiny'
        }); // Update visibility elements now that widget is initialized

        if (typeof this.updateVisibilityElements === 'function') {
          this.updateVisibilityElements();
        }
      }
    }
    /**
     * Update visibility of elements based on provider settings
     * This method should be overridden in child classes
     */

  }, {
    key: "updateVisibilityElements",
    value: function updateVisibilityElements() {// Override in child classes to configure PasswordWidget based on registration type
    }
    /**
     * Show password tooltip icon when in 'none' registration mode
     */

  }, {
    key: "showPasswordTooltip",
    value: function showPasswordTooltip() {
      this.$passwordTooltipIcon.show();
    }
    /**
     * Hide password tooltip icon
     */

  }, {
    key: "hidePasswordTooltip",
    value: function hidePasswordTooltip() {
      this.$passwordTooltipIcon.hide();
    }
    /**
     * Get validation rules based on provider settings
     * This method should be overridden in child classes
     * @returns {object} Validation rules
     */

  }, {
    key: "getValidateRules",
    value: function getValidateRules() {
      // Override in child classes
      return {};
    }
    /**
     * Initialize form with validation and callbacks
     * Note: This method is overridden in provider-modify.js to configure REST API
     */

  }, {
    key: "initializeForm",
    value: function initializeForm() {
      Form.$formObj = this.$formObj; // URL is not set here - child classes configure REST API

      Form.validateRules = this.getValidateRules();
      Form.cbBeforeSendForm = this.cbBeforeSendForm.bind(this);
      Form.cbAfterSendForm = this.cbAfterSendForm.bind(this);
      Form.initialize(); // Mark form as fully initialized

      this.formInitialized = true;
    }
    /**
     * Callback before form submission
     * @param {object} settings - Form settings
     * @returns {object} Modified settings
     */

  }, {
    key: "cbBeforeSendForm",
    value: function cbBeforeSendForm(settings) {
      var result = settings; // IMPORTANT: Don't overwrite result.data - it already contains processed checkbox values from Form.js
      // We should only add or modify specific fields
      // If result.data is not defined (shouldn't happen), initialize it

      if (!result.data) {
        result.data = this.$formObj.form('get values');
      } // Network filter value is automatically handled by form serialization


      return result;
    }
    /**
     * Callback after form submission
     * @param {object} response - Server response
     */

  }, {
    key: "cbAfterSendForm",
    value: function cbAfterSendForm(response) {// Can be overridden in child classes
    }
    /**
     * Show loading state for the form
     */

  }, {
    key: "showLoadingState",
    value: function showLoadingState() {
      this.$formObj.addClass('loading');
    }
    /**
     * Hide loading state for the form
     */

  }, {
    key: "hideLoadingState",
    value: function hideLoadingState() {
      this.$formObj.removeClass('loading');
    }
    /**
     * Populate provider-specific form fields
     * Called from populateForm() after Form.populateFormSilently()
     * Override in child classes for provider-specific field population
     * @param {object} data - Provider data from API
     */

  }, {
    key: "populateFormData",
    value: function populateFormData(data) {
      // Update page header with provider name
      if (data.description) {
        this.updatePageHeader(data.description);
      } // Initialize password widget after form data is loaded


      this.initializePasswordWidget(); // Most fields are now handled by Form.populateFormSilently()
      // This method is for special cases or provider-specific fields
      // Override in child classes (ProviderSIP, ProviderIAX) as needed
    }
    /**
     * Build HTML content for tooltips from structured data
     * @param {Object} tooltipData - Tooltip data object
     * @returns {string} HTML content for tooltip
     * @deprecated Use TooltipBuilder.buildContent() instead
     */

  }, {
    key: "buildTooltipContent",
    value: function buildTooltipContent(tooltipData) {
      return TooltipBuilder.buildContent(tooltipData);
    }
    /**
     * Update page header with provider name and type
     * @param {string} providerName - Provider name
     */

  }, {
    key: "updatePageHeader",
    value: function updatePageHeader(providerName) {
      var providerTypeText = this.providerType === 'SIP' ? 'SIP' : 'IAX';
      var headerText;

      if (providerName && providerName.trim() !== '') {
        // Existing provider with name
        headerText = "".concat(providerName, " (").concat(providerTypeText, ")");
      } else {
        // New provider or no name
        var newProviderText = globalTranslate.pr_NewProvider;
        headerText = "".concat(newProviderText, " (").concat(providerTypeText, ")");
      } // Update main header content


      $('h1 .content').text(headerText);
    }
  }]);

  return ProviderBase;
}();

_defineProperty(ProviderBase, "SELECTORS", {
  FORM: '#save-provider-form',
  SECRET: '#secret',
  CHECKBOXES: '#save-provider-form .checkbox',
  ACCORDIONS: '#save-provider-form .ui.accordion',
  DESCRIPTION: '#description',
  PASSWORD_TOOLTIP_ICON: '.password-tooltip-icon',
  POPUPED: '.popuped'
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9Qcm92aWRlcnMvcHJvdmlkZXItYmFzZS1tb2RpZnkuanMiXSwibmFtZXMiOlsiUHJvdmlkZXJCYXNlIiwicHJvdmlkZXJUeXBlIiwiJGZvcm1PYmoiLCIkIiwiU0VMRUNUT1JTIiwiRk9STSIsIiRzZWNyZXQiLCJTRUNSRVQiLCIkY2hlY2tCb3hlcyIsIkNIRUNLQk9YRVMiLCIkYWNjb3JkaW9ucyIsIkFDQ09SRElPTlMiLCIkZGVzY3JpcHRpb24iLCJERVNDUklQVElPTiIsIiRwYXNzd29yZFRvb2x0aXBJY29uIiwiUEFTU1dPUkRfVE9PTFRJUF9JQ09OIiwiJHBvcHVwZWQiLCJQT1BVUEVEIiwiaXNOZXdQcm92aWRlciIsImZvcm1Jbml0aWFsaXplZCIsImhvc3RJbnB1dFZhbGlkYXRpb24iLCJSZWdFeHAiLCJpbml0aWFsaXplVUlDb21wb25lbnRzIiwiaW5pdGlhbGl6ZUV2ZW50SGFuZGxlcnMiLCJpbml0aWFsaXplRm9ybSIsImxvYWRGb3JtRGF0YSIsInByb3ZpZGVySWQiLCJ2YWwiLCJjdXJyZW50RGVzY3JpcHRpb24iLCJjb3B5RnJvbUlkIiwidXJsUGFyYW1zIiwiVVJMU2VhcmNoUGFyYW1zIiwid2luZG93IiwibG9jYXRpb24iLCJzZWFyY2giLCJjb3B5UGFyYW0iLCJnZXQiLCJpc0NvcHlNb2RlIiwiYXBpQ2xpZW50IiwiU2lwUHJvdmlkZXJzQVBJIiwiSWF4UHJvdmlkZXJzQVBJIiwiUHJvdmlkZXJzQVBJIiwic2hvd0xvYWRpbmdTdGF0ZSIsInVwZGF0ZVBhZ2VIZWFkZXIiLCJzb3VyY2VJZCIsImNhbGxDdXN0b21NZXRob2QiLCJpZCIsInJlc3BvbnNlIiwiaGlkZUxvYWRpbmdTdGF0ZSIsInJlc3VsdCIsImRhdGEiLCJfaXNOZXciLCJwb3B1bGF0ZUZvcm0iLCJGb3JtIiwiZGF0YUNoYW5nZWQiLCJVc2VyTWVzc2FnZSIsInNob3dNdWx0aVN0cmluZyIsIm1lc3NhZ2VzIiwiZ2V0UmVjb3JkIiwicHJvdmlkZXJEYXRhIiwidW5kZWZpbmVkIiwicG9wdWxhdGVGb3JtU2lsZW50bHkiLCJiZWZvcmVQb3B1bGF0ZSIsImZvcm1EYXRhIiwiaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhEYXRhIiwiYWZ0ZXJQb3B1bGF0ZSIsInBvcHVsYXRlRm9ybURhdGEiLCJ1cGRhdGVWaXNpYmlsaXR5RWxlbWVudHMiLCJwb3B1cCIsImNoZWNrYm94IiwiaW5pdGlhbGl6ZUFjY29yZGlvbiIsImluaXRpYWxpemVOZXR3b3JrRmlsdGVyRHJvcGRvd24iLCJpbml0aWFsaXplUmVnaXN0cmF0aW9uVHlwZURyb3Bkb3duIiwiJGRyb3Bkb3duIiwibGVuZ3RoIiwiZHJvcGRvd24iLCJvbkNoYW5nZSIsInZhbHVlIiwidmFsaWRhdGVSdWxlcyIsImdldFZhbGlkYXRlUnVsZXMiLCJzZWxmIiwiYWNjb3JkaW9uIiwib25PcGVuIiwic2V0VGltZW91dCIsImNhdGVnb3J5IiwiRHluYW1pY0Ryb3Bkb3duQnVpbGRlciIsImJ1aWxkRHJvcGRvd24iLCJhcGlVcmwiLCJwbGFjZWhvbGRlciIsImdsb2JhbFRyYW5zbGF0ZSIsInByX05ldHdvcmtGaWx0ZXIiLCJjYWNoZSIsIm9uIiwiYXR0ciIsImhpZGUiLCJ3aWRnZXQiLCJQYXNzd29yZFdpZGdldCIsImluaXQiLCJ2YWxpZGF0aW9uIiwiVkFMSURBVElPTiIsIlNPRlQiLCJnZW5lcmF0ZUJ1dHRvbiIsInNob3dQYXNzd29yZEJ1dHRvbiIsImNsaXBib2FyZEJ1dHRvbiIsInNob3dTdHJlbmd0aEJhciIsInNob3dXYXJuaW5ncyIsInZhbGlkYXRlT25JbnB1dCIsImNoZWNrT25Mb2FkIiwibWluU2NvcmUiLCJnZW5lcmF0ZUxlbmd0aCIsInBhc3N3b3JkV2lkZ2V0IiwiY2xvc2VzdCIsImZpbmQiLCJwb3NpdGlvbiIsInZhcmlhdGlvbiIsInNob3ciLCJjYkJlZm9yZVNlbmRGb3JtIiwiYmluZCIsImNiQWZ0ZXJTZW5kRm9ybSIsImluaXRpYWxpemUiLCJzZXR0aW5ncyIsImZvcm0iLCJhZGRDbGFzcyIsInJlbW92ZUNsYXNzIiwiZGVzY3JpcHRpb24iLCJpbml0aWFsaXplUGFzc3dvcmRXaWRnZXQiLCJ0b29sdGlwRGF0YSIsIlRvb2x0aXBCdWlsZGVyIiwiYnVpbGRDb250ZW50IiwicHJvdmlkZXJOYW1lIiwicHJvdmlkZXJUeXBlVGV4dCIsImhlYWRlclRleHQiLCJ0cmltIiwibmV3UHJvdmlkZXJUZXh0IiwicHJfTmV3UHJvdmlkZXIiLCJ0ZXh0Il0sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7O0FBQUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTs7QUFFQTs7QUFFQTtBQUNBO0FBQ0E7QUFDQTtJQUNNQSxZO0FBQ0Y7O0FBWUE7QUFDSjtBQUNBO0FBQ0E7QUFDSSx3QkFBWUMsWUFBWixFQUEwQjtBQUFBOztBQUN0QixTQUFLQSxZQUFMLEdBQW9CQSxZQUFwQixDQURzQixDQUV0Qjs7QUFDQSxTQUFLQyxRQUFMLEdBQWdCQyxDQUFDLENBQUNILFlBQVksQ0FBQ0ksU0FBYixDQUF1QkMsSUFBeEIsQ0FBakI7QUFDQSxTQUFLQyxPQUFMLEdBQWVILENBQUMsQ0FBQ0gsWUFBWSxDQUFDSSxTQUFiLENBQXVCRyxNQUF4QixDQUFoQjtBQUNBLFNBQUtDLFdBQUwsR0FBbUJMLENBQUMsQ0FBQ0gsWUFBWSxDQUFDSSxTQUFiLENBQXVCSyxVQUF4QixDQUFwQjtBQUNBLFNBQUtDLFdBQUwsR0FBbUJQLENBQUMsQ0FBQ0gsWUFBWSxDQUFDSSxTQUFiLENBQXVCTyxVQUF4QixDQUFwQjtBQUNBLFNBQUtDLFlBQUwsR0FBb0JULENBQUMsQ0FBQ0gsWUFBWSxDQUFDSSxTQUFiLENBQXVCUyxXQUF4QixDQUFyQjtBQUNBLFNBQUtDLG9CQUFMLEdBQTRCWCxDQUFDLENBQUNILFlBQVksQ0FBQ0ksU0FBYixDQUF1QlcscUJBQXhCLENBQTdCO0FBQ0EsU0FBS0MsUUFBTCxHQUFnQmIsQ0FBQyxDQUFDSCxZQUFZLENBQUNJLFNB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dUJDLGdCQUF2QixNQUFWO0FBQ0gsT0FIRCxNQUdPO0FBQ0g7QUFDQSxZQUFNRyxlQUFlLEdBQUc1QyxlQUFlLENBQUM2QyxjQUF4QztBQUNBSCxRQUFBQSxVQUFVLGFBQU1FLGVBQU4sZUFBMEJILGdCQUExQixNQUFWO0FBQ0gsT0FYMEIsQ0FhM0I7OztBQUNBL0gsTUFBQUEsQ0FBQyxDQUFDLGFBQUQsQ0FBRCxDQUFpQm9JLElBQWpCLENBQXNCSixVQUF0QjtBQUNIOzs7Ozs7Z0JBMWRDbkksWSxlQUVpQjtBQUNmSyxFQUFBQSxJQUFJLEVBQUUscUJBRFM7QUFFZkUsRUFBQUEsTUFBTSxFQUFFLFNBRk87QUFHZkUsRUFBQUEsVUFBVSxFQUFFLCtCQUhHO0FBSWZFLEVBQUFBLFVBQVUsRUFBRSxtQ0FKRztBQUtmRSxFQUFBQSxXQUFXLEVBQUUsY0FMRTtBQU1mRSxFQUFBQSxxQkFBcUIsRUFBRSx3QkFOUjtBQU9mRSxFQUFBQSxPQUFPLEVBQUU7QUFQTSxDIiwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjMgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyogZ2xvYmFsIGdsb2JhbFJvb3RVcmwsIGdsb2JhbFRyYW5zbGF0ZSwgRm9ybSwgUGJ4QXBpLCBDbGlwYm9hcmRKUywgTmV0d29ya0ZpbHRlcnNBUEksIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIsIFRvb2x0aXBCdWlsZGVyLCBQYXNzd29yZFNjb3JlLCBpMThuLCBQcm92aWRlcnNBUEksIFNpcFByb3ZpZGVyc0FQSSwgSWF4UHJvdmlkZXJzQVBJLCBQYXNzd29yZFdpZGdldCAqL1xuXG4vKipcbiAqIEJhc2UgY2xhc3MgZm9yIHByb3ZpZGVyIG1hbmFnZW1lbnQgZm9ybXNcbiAqIEBjbGFzcyBQcm92aWRlckJhc2VcbiAqL1xuY2xhc3MgUHJvdmlkZXJCYXNlIHtcbiAgICAvLyBDbGFzcyBjb25zdGFudHMgZm9yIHNlbGVjdG9yc1xuICAgIHN0YXRpYyBTRUxFQ1RPUlMgPSB7XG4gICAgICAgIEZPUk06ICcjc2F2ZS1wcm92aWRlci1mb3JtJyxcbiAgICAgICAgU0VDUkVUOiAnI3NlY3JldCcsXG4gICAgICAgIENIRUNLQk9YRVM6ICcjc2F2ZS1wcm92aWRlci1mb3JtIC5jaGVja2JveCcsXG4gICAgICAgIEFDQ09SRElPTlM6ICcjc2F2ZS1wcm92aWRlci1mb3JtIC51aS5hY2NvcmRpb24nLFxuICAgICAgICBERVNDUklQVElPTjogJyNkZXNjcmlwdGlvbicsXG4gICAgICAgIFBBU1NXT1JEX1RPT0xUSVBfSUNPTjogJy5wYXNzd29yZC10b29sdGlwLWljb24nLFxuICAgICAgICBQT1BVUEVEOiAnLnBvcHVwZWQnXG4gICAgfTtcblxuXG4gICAgLyoqXG4gICAgICogQ29uc3RydWN0b3JcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gcHJvdmlkZXJUeXBlIC0gVHlwZSBvZiBwcm92aWRlciAoU0lQIG9yIElBWClcbiAgICAgKi9cbiAgICBjb25zdHJ1Y3Rvcihwcm92aWRlclR5cGUpIHtcbiAgICAgICAgdGhpcy5wcm92aWRlclR5cGUgPSBwcm92aWRlclR5cGU7XG4gICAgICAgIC8vIENhY2hlIGpRdWVyeSBvYmplY3RzXG4gICAgICAgIHRoaXMuJGZvcm1PYmogPSAkKFByb3ZpZGVyQmFzZS5TRUxFQ1RPUlMuRk9STSk7XG4gICAgICAgIHRoaXMuJHNlY3JldCA9ICQoUHJvdmlkZXJCYXNlLlNFTEVDVE9SUy5TRUNSRVQpO1xuICAgICAgICB0aGlzLiRjaGVja0JveGVzID0gJChQcm92aWRlckJhc2UuU0VMRUNUT1JTLkNIRUNLQk9YRVMpO1xuICAgICAgICB0aGlzLiRhY2NvcmRpb25zID0gJChQcm92aWRlckJhc2UuU0VMRUNUT1JTLkFDQ09SRElPTlMpO1xuICAgICAgICB0aGlzLiRkZXNjcmlwdGlvbiA9ICQoUHJvdmlkZXJCYXNlLlNFTEVDVE9SUy5ERVNDUklQVElPTik7XG4gICAgICAgIHRoaXMuJHBhc3N3b3JkVG9vbHRpcEljb24gPSAkKFByb3ZpZGVyQmFzZS5TRUxFQ1RPUlMuUEFTU1dPUkRfVE9PTFRJUF9JQ09OKTtcbiAgICAgICAgdGhpcy4kcG9wdXBlZCA9ICQoUHJvdmlkZXJCYXNlLlNFTEVDVE9SUy5QT1BVUEVEKTtcbiAgICAgICAgXG4gICAgICAgIC8vIFRyYWNrIGlmIHRoaXMgaXMgYSBuZXcgcHJvdmlkZXIgKG5vdCBleGlzdGluZyBpbiBkYXRhYmFzZSlcbiAgICAgICAgdGhpcy5pc05ld1Byb3ZpZGVyID0gZmFsc2U7XG4gICAgICAgIFxuICAgICAgICAvLyBUcmFjayBpZiBmb3JtIGlzIGZ1bGx5IGluaXRpYWxpemVkXG4gICAgICAgIHRoaXMuZm9ybUluaXRpYWxpemVkID0gZmFsc2U7XG4gICAgICAgIFxuICAgICAgICAvLyBIb3N0IGlucHV0IHZhbGlkYXRpb24gcmVnZXg6IElQdjQgYWRkcmVzcywgSVB2NCBDSURSICgvMC0vMzIpLCBob3N0bmFtZSxcbiAgICAgICAgLy8gb3IgSVB2NiBhZGRyZXNzL0NJRFIgKC8wLS8xMjgpLCBvcHRpb25hbGx5IGJyYWNrZXRlZCAoIzExMDkpLlxuICAgICAgICAvLyBUaGUgSVB2NiBzaGFwZSBpcyBsb29zZTsgdGhlIGJhY2tlbmQgdmFsaWRhdGVzIGl0IHN0cmljdGx5LlxuICAgICAgICB0aGlzLmhvc3RJbnB1dFZhbGlkYXRpb24gPSBuZXcgUmVnRXhwKFxuICAgICAgICAgICAgJ14oKChcXFxcZHxbMS05XVxcXFxkfDFcXFxcZHsyfXwyWzAtNF1cXFxcZHwyNVswLTVdKVxcXFwuKXszfSdcbiAgICAgICAgICAgICsgJyhcXFxcZHxbMS05XVxcXFxkfDFcXFxcZHsyfXwyWzAtNF1cXFxcZHwyNVswLTVdKSdcbiAgICAgICAgICAgICsgJyhcXFxcLyhcXFxcZHxbMS0yXVxcXFxkfDNbMC0yXSkpPydcbiAgICAgICAgICAgICsgJ3xbYS16QS1aMC05LV17MCw2MX1bYS16QS1aMC05XSg/OlxcXFwuW2EtekEtWl17Mix9KSsnXG4gICAgICAgICAgICArICd8XFxcXFs/WzAtOWEtZkEtRl17MCw0fSg6WzAtOWEtZkEtRl17MCw0fSl7Miw4fSg6KFxcXFxkezEsM31cXFxcLil7M31cXFxcZHsxLDN9KT9cXFxcXT8nXG4gICAgICAgICAgICArICcoXFxcXC8oXFxcXGR8WzEtOV1cXFxcZHwxWzAxXVxcXFxkfDEyWzAtOF0pKT8pJCdcbiAgICAgICAgKTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHRoZSBwcm92aWRlciBmb3JtIGZvbGxvd2luZyBDYWxsUXVldWVzIHBhdHRlcm5cbiAgICAgKlxuICAgICAqIEZsb3c6XG4gICAgICogMS4gSW5pdGlhbGl6ZSBVSSBjb21wb25lbnRzIGZpcnN0IChzeW5jaHJvbm91cylcbiAgICAgKiAyLiBJbml0aWFsaXplIGZvcm0gd2l0aCB2YWxpZGF0aW9uXG4gICAgICogMy4gTG9hZCBkYXRhIGZyb20gQVBJIChhc3luY2hyb25vdXMsIGxhc3QpXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZSgpIHtcbiAgICAgICAgLy8gMS4gSW5pdGlhbGl6ZSBVSSBjb21wb25lbnRzIGZpcnN0IChzeW5jaHJvbm91cylcbiAgICAgICAgdGhpcy5pbml0aWFsaXplVUlDb21wb25lbnRzKCk7XG5cbiAgICAgICAgLy8gMi4gSW5pdGlhbGl6ZSBldmVudCBoYW5kbGVyc1xuICAgICAgICB0aGlzLmluaXRpYWxpemVFdmVudEhhbmRsZXJzKCk7XG5cbiAgICAgICAgLy8gMy4gSW5pdGlhbGl6ZSBmb3JtIHdpdGggUkVTVCBBUEkgc2V0dGluZ3MgKGJlZm9yZSBsb2FkaW5nIGRhdGEpXG4gICAgICAgIHRoaXMuaW5pdGlhbGl6ZUZvcm0oKTtcblxuICAgICAgICAvLyA0LiBMb2FkIGZvcm0gZGF0YSB2aWEgUkVTVCBBUEkgKGxhc3QsIGFmdGVyIGFsbCBVSSBpcyBpbml0aWFsaXplZClcbiAgICAgICAgdGhpcy5sb2FkRm9ybURhdGEoKTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBMb2FkIGZvcm0gZGF0YSB2aWEgUkVTVCBBUElcbiAgICAgKiBUaGlzIGlzIGNhbGxlZCBsYXN0LCBhZnRlciBhbGwgVUkgY29tcG9uZW50cyBhcmUgaW5pdGlhbGl6ZWRcbiAgICAgKi9cbiAgICBsb2FkRm9ybURhdGEoKSB7XG4gICAgICAgIGNvbnN0IHByb3ZpZGVySWQgPSAkKCcjaWQnKS52YWwoKSB8fCAnJztcbiAgICAgICAgY29uc3QgY3VycmVudERlc2NyaXB0aW9uID0gdGhpcy4kZGVzY3JpcHRpb24udmFsKCkgfHwgJyc7XG5cbiAgICAgICAgLy8gQ2hlY2sgZm9yIGNvcHkgbW9kZSBmcm9tIFVSTCBwYXJhbWV0ZXIgb3IgaGlkZGVuIGZpZWxkXG4gICAgICAgIGNvbnN0IGNvcHlGcm9tSWQgPSAkKCcjY29weS1mcm9tLWlkJykudmFsKCk7XG4gICAgICAgIGNvbnN0IHVybFBhcmFtcyA9IG5ldyBVUkxTZWFyY2hQYXJhbXMod2luZG93LmxvY2F0aW9uLnNlYXJjaCk7XG4gICAgICAgIGNvbnN0IGNvcHlQYXJhbSA9IHVybFBhcmFtcy5nZXQoJ2NvcHknKTtcblxuICAgICAgICB0aGlzLmlzQ29weU1vZGUgPSBmYWxzZTsgLy8gU2F2ZSBhcyBjbGFzcyBwcm9wZXJ0eVxuXG4gICAgICAgIC8vIFNlbGVjdCBhcHByb3ByaWF0ZSBBUEkgY2xpZW50IGJhc2VkIG9uIHByb3ZpZGVyIHR5cGVcbiAgICAgICAgbGV0IGFwaUNsaWVudDtcbiAgICAgICAgaWYgKHRoaXMucHJvdmlkZXJUeXBlID09PSAnU0lQJykge1xuICAgICAgICAgICAgYXBpQ2xpZW50ID0gU2lwUHJvdmlkZXJzQVBJO1xuICAgICAgICB9IGVsc2UgaWYgKHRoaXMucHJvdmlkZXJUeXBlID09PSAnSUFYJykge1xuICAgICAgICAgICAgYXBpQ2xpZW50ID0gSWF4UHJvdmlkZXJzQVBJO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgYXBpQ2xpZW50ID0gUHJvdmlkZXJzQVBJO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gU2hvdyBsb2FkaW5nIHN0YXRlXG4gICAgICAgIHRoaXMuc2hvd0xvYWRpbmdTdGF0ZSgpO1xuXG4gICAgICAgIC8vIFVwZGF0ZSBoZWFkZXIgaW1tZWRpYXRlbHkgZm9yIGJldHRlciBVWFxuICAgICAgICB0aGlzLnVwZGF0ZVBhZ2VIZWFkZXIoY3VycmVudERlc2NyaXB0aW9uKTtcblxuICAgICAgICBpZiAoY29weVBhcmFtIHx8IGNvcHlGcm9tSWQpIHtcbiAgICAgICAgICAgIC8vIENvcHkgbW9kZSAtIHVzZSB0aGUgbmV3IFJFU1RmdWwgY29weSBlbmRwb2ludFxuICAgICAgICAgICAgY29uc3Qgc291cmNlSWQgPSBjb3B5UGFyYW0gfHwgY29weUZyb21JZDtcbiAgICAgICAgICAgIHRoaXMuaXNDb3B5TW9kZSA9IHRydWU7XG4gICAgICAgICAgICB0aGlzLmlzTmV3UHJvdmlkZXIgPSB0cnVlOyAvLyBDb3B5IGNyZWF0ZXMgYSBuZXcgcHJvdmlkZXJcblxuICAgICAgICAgICAgLy8gQ2FsbCB0aGUgY29weSBjdXN0b20gbWV0aG9kXG4gICAgICAgICAgICBhcGlDbGllbnQuY2FsbEN1c3RvbU1ldGhvZCgnY29weScsIHtpZDogc291cmNlSWR9LCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgICAgICB0aGlzLmhpZGVMb2FkaW5nU3RhdGUoKTtcbiAgICAgICAgICAgICAgICBpZiAocmVzcG9uc2UucmVzdWx0ICYmIHJlc3BvbnNlLmRhdGEpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gTWFyayBhcyBuZXcgcmVjb3JkIGZvciBjb3B5XG4gICAgICAgICAgICAgICAgICAgIHJlc3BvbnNlLmRhdGEuX2lzTmV3ID0gdHJ1ZTtcblxuICAgICAgICAgICAgICAgICAgICB0aGlzLnBvcHVsYXRlRm9ybShyZXNwb25zZS5kYXRhKTtcblxuICAgICAgICAgICAgICAgICAgICAvLyBNYXJrIGZvcm0gYXMgY2hhbmdlZCB0byBlbmFibGUgc2F2ZSBidXR0b25cbiAgICAgICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFNob3cgZXJyb3JcbiAgICAgICAgICAgICAgICAgICAgVXNlck1lc3NhZ2Uuc2hvd011bHRpU3RyaW5nKHJlc3BvbnNlLm1lc3NhZ2VzKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIC8vIERldGVybWluZSBpZiB0aGlzIGlzIGEgbmV3IHByb3ZpZGVyXG4gICAgICAgICAgICB0aGlzLmlzTmV3UHJvdmlkZXIgPSAhcHJvdmlkZXJJZCB8fCBwcm92aWRlcklkID09PSAnJyB8fCBwcm92aWRlcklkID09PSAnbmV3JztcblxuICAgICAgICAgICAgLy8gVXNlIGdldFJlY29yZCBtZXRob2QgZnJvbSBQYnhBcGlDbGllbnRcbiAgICAgICAgICAgIC8vIEl0IGF1dG9tYXRpY2FsbHkgaGFuZGxlcyBuZXcgcmVjb3JkcyAoY2FsbHMgZ2V0RGVmYXVsdCkgYW5kIGV4aXN0aW5nIHJlY29yZHNcbiAgICAgICAgICAgIGFwaUNsaWVudC5nZXRSZWNvcmQocHJvdmlkZXJJZCB8fCAnbmV3JywgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICAgICAgdGhpcy5oaWRlTG9hZGluZ1N0YXRlKCk7XG4gICAgICAgICAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIE1hcmsgYXMgbmV3IHJlY29yZCBpZiB3ZSBkb24ndCBoYXZlIGFuIElEXG4gICAgICAgICAgICAgICAgICAgIGlmICghcmVzcG9uc2UuZGF0YS5pZCB8fCByZXNwb25zZS5kYXRhLmlkID09PSAnJykge1xuICAgICAgICAgICAgICAgICAgICAgICAgcmVzcG9uc2UuZGF0YS5faXNOZXcgPSB0cnVlO1xuICAgICAgICAgICAgICAgICAgICAgICAgdGhpcy5pc05ld1Byb3ZpZGVyID0gdHJ1ZTtcbiAgICAgICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgICAgIHRoaXMucG9wdWxhdGVGb3JtKHJlc3BvbnNlLmRhdGEpO1xuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFNob3cgZXJyb3IgZm9yIGV4aXN0aW5nIHJlY29yZHMgdGhhdCBmYWlsZWQgdG8gbG9hZFxuICAgICAgICAgICAgICAgICAgICBpZiAocHJvdmlkZXJJZCAmJiBwcm92aWRlcklkICE9PSAnbmV3Jykge1xuICAgICAgICAgICAgICAgICAgICAgICAgVXNlck1lc3NhZ2Uuc2hvd011bHRpU3RyaW5nKHJlc3BvbnNlLm1lc3NhZ2VzKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgfVxuXG4gICAgLyoqXG4gICAgICogUG9wdWxhdGUgZm9ybSB3aXRoIGRhdGEgZnJvbSBSRVNUIEFQSVxuICAgICAqIEZvbGxvd2luZyBDYWxsUXVldWVzIHBhdHRlcm4gd2l0aCBpbml0aWFsaXplRHJvcGRvd25zV2l0aERhdGFcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gZGF0YSAtIEZvcm0gZGF0YSBmcm9tIEFQSVxuICAgICAqL1xuICAgIHBvcHVsYXRlRm9ybShkYXRhKSB7XG4gICAgICAgIC8vIFN0b3JlIHByb3ZpZGVyIGRhdGEgZm9yIGxhdGVyIHVzZVxuICAgICAgICB0aGlzLnByb3ZpZGVyRGF0YSA9IGRhdGE7XG5cbiAgICAgICAgLy8gVXBkYXRlIGlzTmV3UHJvdmlkZXIgZmxhZyBmcm9tIEFQSSByZXNwb25zZSBpZiBwcm92aWRlZFxuICAgICAgICAvLyBJZiBfaXNOZXcgZmxhZyBpcyBwcmVzZW50IGluIGRhdGEgKHNldCBieSBnZXREZWZhdWx0IG9yIGNvcHkpLCB1c2UgaXRcbiAgICAgICAgaWYgKGRhdGEuX2lzTmV3ICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgIHRoaXMuaXNOZXdQcm92aWRlciA9IGRhdGEuX2lzTmV3O1xuICAgICAgICB9XG4gICAgICAgIC8vIE90aGVyd2lzZSBrZWVwIHRoZSB2YWx1ZSBzZXQgaW4gbG9hZEZvcm1EYXRhKClcblxuICAgICAgICAvLyBVc2UgdW5pZmllZCBzaWxlbnQgcG9wdWxhdGlvbiBhcHByb2FjaCAoQ2FsbFF1ZXVlcyBwYXR0ZXJuKVxuICAgICAgICBGb3JtLnBvcHVsYXRlRm9ybVNpbGVudGx5KGRhdGEsIHtcbiAgICAgICAgICAgIGJlZm9yZVBvcHVsYXRlOiAoZm9ybURhdGEpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIGRyb3Bkb3ducyBmaXJzdCB3aXRoIGZvcm0gZGF0YSAob25seSBvbmNlKVxuICAgICAgICAgICAgICAgIHRoaXMuaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhEYXRhKGRhdGEpO1xuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGFmdGVyUG9wdWxhdGU6IChmb3JtRGF0YSkgPT4ge1xuICAgICAgICAgICAgICAgIC8vIE1hbnVhbGx5IHBvcHVsYXRlIHNwZWNpZmljIGZpZWxkcyBpZiBuZWVkZWQgYnkgY2hpbGQgY2xhc3Nlc1xuICAgICAgICAgICAgICAgIHRoaXMucG9wdWxhdGVGb3JtRGF0YShkYXRhKTtcblxuICAgICAgICAgICAgICAgIC8vIFVwZGF0ZSB2aXNpYmlsaXR5IGJhc2VkIG9uIGxvYWRlZCBkYXRhXG4gICAgICAgICAgICAgICAgdGhpcy51cGRhdGVWaXNpYmlsaXR5RWxlbWVudHMoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSB0b29sdGlwIHBvcHVwcyBhZnRlciBmb3JtIGlzIHBvcHVsYXRlZFxuICAgICAgICB0aGlzLiRwb3B1cGVkLnBvcHVwKCk7XG4gICAgfVxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBVSSBjb21wb25lbnRzXG4gICAgICogQ2FsbGVkIGZpcnN0LCBiZWZvcmUgZGF0YSBsb2FkaW5nXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVVJQ29tcG9uZW50cygpIHtcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBiYXNpYyBVSSBjb21wb25lbnRzIChzeW5jaHJvbm91cylcbiAgICAgICAgdGhpcy4kY2hlY2tCb3hlcy5jaGVja2JveCgpO1xuICAgICAgICB0aGlzLmluaXRpYWxpemVBY2NvcmRpb24oKTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIHRvb2x0aXAgcG9wdXBzXG4gICAgICAgIHRoaXMuJHBvcHVwZWQucG9wdXAoKTtcblxuICAgICAgICAvLyBEeW5hbWljIGRyb3Bkb3ducyBhcmUgaW5pdGlhbGl6ZWQgbGF0ZXIgaW4gaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhEYXRhIChhZnRlciBkYXRhIGlzIGxvYWRlZClcbiAgICB9XG4gICAgXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBhbGwgZHJvcGRvd25zIGZvbGxvd2luZyBWNS4wIGNsZWFuIGRhdGEgcGF0dGVyblxuICAgICAqIENhbGxlZCBBRlRFUiBwb3B1bGF0ZUZvcm1EYXRhIHRvIGVuc3VyZSBjbGVhbiBkYXRhIGZsb3dcbiAgICAgKiBAcGFyYW0ge29iamVjdH0gZGF0YSAtIFByb3ZpZGVyIGRhdGEgZnJvbSBBUEkgY29udGFpbmluZyBjb21wbGV0ZSBmaWVsZCB2YWx1ZXMgYW5kIHJlcHJlc2VudCB0ZXh0XG4gICAgICovXG4gICAgaW5pdGlhbGl6ZURyb3Bkb3duc1dpdGhEYXRhKGRhdGEgPSB7fSkge1xuICAgICAgICAvLyBJbml0aWFsaXplIGR5bmFtaWMgZHJvcGRvd25zIChBUEktYmFzZWQgLSB1c2VzIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIgd2l0aCBjb21wbGV0ZSBkYXRhKVxuICAgICAgICB0aGlzLmluaXRpYWxpemVOZXR3b3JrRmlsdGVyRHJvcGRvd24oZGF0YSk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIHN0YXRpYyBkcm9wZG93bnMgKHJlbmRlcmVkIGJ5IFBIUCAtIHVzZSBzdGFuZGFyZCBGb21hbnRpYyBVSSlcbiAgICAgICAgdGhpcy5pbml0aWFsaXplUmVnaXN0cmF0aW9uVHlwZURyb3Bkb3duKCk7XG4gICAgfVxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSByZWdpc3RyYXRpb24gdHlwZSBkcm9wZG93biB3aXRoIHN0YW5kYXJkIEZvbWFudGljIFVJIChQSFAtcmVuZGVyZWQpXG4gICAgICogVGhpcyBkcm9wZG93biBuZWVkcyBjdXN0b20gb25DaGFuZ2UgZm9yIHByb3ZpZGVyLXNwZWNpZmljIHZpc2liaWxpdHkgbG9naWNcbiAgICAgKi9cbiAgICBpbml0aWFsaXplUmVnaXN0cmF0aW9uVHlwZURyb3Bkb3duKCkge1xuICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKCcjcmVnaXN0cmF0aW9uX3R5cGUtZHJvcGRvd24nKTtcbiAgICAgICAgXG4gICAgICAgIGlmICgkZHJvcGRvd24ubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIEZvciBzdGF0aWMgZHJvcGRvd25zIHJlbmRlcmVkIGJ5IFBIUCwgdXNlIHNpbXBsZSBGb21hbnRpYyBVSSBpbml0aWFsaXphdGlvblxuICAgICAgICAvLyBUaGlzIGRyb3Bkb3duIG5lZWRzIGN1c3RvbSBvbkNoYW5nZSBmb3IgY29tcGxleCBmaWVsZCB2aXNpYmlsaXR5IGxvZ2ljXG4gICAgICAgICRkcm9wZG93bi5kcm9wZG93bih7XG4gICAgICAgICAgICBvbkNoYW5nZTogKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICAgICAgdGhpcy51cGRhdGVWaXNpYmlsaXR5RWxlbWVudHMoKTtcbiAgICAgICAgICAgICAgICAvLyBVcGRhdGUgdmFsaWRhdGlvbiBydWxlcyBiYXNlZCBvbiByZWdpc3RyYXRpb24gdHlwZVxuICAgICAgICAgICAgICAgIEZvcm0udmFsaWRhdGVSdWxlcyA9IHRoaXMuZ2V0VmFsaWRhdGVSdWxlcygpO1xuICAgICAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfVxuICAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGFjY29yZGlvbiB3aXRoIGNhbGxiYWNrc1xuICAgICAqL1xuICAgIGluaXRpYWxpemVBY2NvcmRpb24oKSB7XG4gICAgICAgIGNvbnN0IHNlbGYgPSB0aGlzO1xuICAgICAgICB0aGlzLiRhY2NvcmRpb25zLmFjY29yZGlvbih7XG4gICAgICAgICAgICBvbk9wZW46IGZ1bmN0aW9uKCkge1xuICAgICAgICAgICAgICAgIC8vIFVwZGF0ZSBmaWVsZCB2aXNpYmlsaXR5IHdoZW4gYWNjb3JkaW9uIG9wZW5zXG4gICAgICAgICAgICAgICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgIGlmICh0eXBlb2Ygc2VsZi51cGRhdGVWaXNpYmlsaXR5RWxlbWVudHMgPT09ICdmdW5jdGlvbicpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHNlbGYudXBkYXRlVmlzaWJpbGl0eUVsZW1lbnRzKCk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9LCA1MCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIG5ldHdvcmsgZmlsdGVyIGRyb3Bkb3duIGZvbGxvd2luZyBWNS4wIGNsZWFuIGRhdGEgcGF0dGVyblxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBkYXRhIC0gUHJvdmlkZXIgZGF0YSBmcm9tIEFQSSBjb250YWluaW5nIG5ldHdvcmtmaWx0ZXJpZCBhbmQgbmV0d29ya2ZpbHRlcmlkX3JlcHJlc2VudFxuICAgICAqL1xuICAgIGluaXRpYWxpemVOZXR3b3JrRmlsdGVyRHJvcGRvd24oZGF0YSA9IHt9KSB7XG4gICAgICAgIGNvbnN0IGNhdGVnb3J5ID0gdGhpcy5wcm92aWRlclR5cGUgfHwgJ1NJUCc7XG4gICAgICAgIFxuICAgICAgICAvLyBWNS4wIHBhdHRlcm46IENvbXBsZXRlIGF1dG9tYXRpb24gLSBubyBjdXN0b20gb25DaGFuZ2UgbmVlZGVkXG4gICAgICAgIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIuYnVpbGREcm9wZG93bignbmV0d29ya2ZpbHRlcmlkJywgZGF0YSwge1xuICAgICAgICAgICAgYXBpVXJsOiBgL3BieGNvcmUvYXBpL3YzL25ldHdvcmstZmlsdGVyczpnZXRGb3JTZWxlY3Q/Y2F0ZWdvcmllc1tdPSR7Y2F0ZWdvcnl9YCxcbiAgICAgICAgICAgIHBsYWNlaG9sZGVyOiBnbG9iYWxUcmFuc2xhdGUucHJfTmV0d29ya0ZpbHRlcixcbiAgICAgICAgICAgIGNhY2hlOiBmYWxzZVxuICAgICAgICAgICAgLy8gTm8gb25DaGFuZ2UgY2FsbGJhY2sgLSBEeW5hbWljRHJvcGRvd25CdWlsZGVyIGhhbmRsZXMgZXZlcnl0aGluZyBhdXRvbWF0aWNhbGx5OlxuICAgICAgICAgICAgLy8gLSBIaWRkZW4gaW5wdXQgc3luY2hyb25pemF0aW9uXG4gICAgICAgICAgICAvLyAtIENoYW5nZSBldmVudCB0cmlnZ2VyaW5nICBcbiAgICAgICAgICAgIC8vIC0gRm9ybS5kYXRhQ2hhbmdlZCgpIG5vdGlmaWNhdGlvblxuICAgICAgICAgICAgLy8gLSBWYWxpZGF0aW9uIGVycm9yIGNsZWFyaW5nXG4gICAgICAgIH0pO1xuICAgIH1cblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZXZlbnQgaGFuZGxlcnNcbiAgICAgKiBDYWxsZWQgYWZ0ZXIgVUkgY29tcG9uZW50cywgYmVmb3JlIGZvcm0gaW5pdGlhbGl6YXRpb25cbiAgICAgKi9cbiAgICBpbml0aWFsaXplRXZlbnRIYW5kbGVycygpIHtcbiAgICAgICAgY29uc3Qgc2VsZiA9IHRoaXM7XG5cbiAgICAgICAgLy8gVXBkYXRlIGhlYWRlciB3aGVuIHByb3ZpZGVyIG5hbWUgY2hhbmdlc1xuICAgICAgICB0aGlzLiRkZXNjcmlwdGlvbi5vbignaW5wdXQnLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIHNlbGYudXBkYXRlUGFnZUhlYWRlcigkKHRoaXMpLnZhbCgpKTtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gUHJldmVudCBicm93c2VyIHBhc3N3b3JkIG1hbmFnZXIgZm9yIGdlbmVyYXRlZCBwYXNzd29yZHNcbiAgICAgICAgdGhpcy4kc2VjcmV0Lm9uKCdmb2N1cycsICgpID0+IHtcbiAgICAgICAgICAgIHRoaXMuJHNlY3JldC5hdHRyKCdhdXRvY29tcGxldGUnLCAnbmV3LXBhc3N3b3JkJyk7XG4gICAgICAgIH0pO1xuICAgIH1cblxuXG4gICAgXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBwYXNzd29yZCB3aWRnZXQgd2l0aCBkZWZhdWx0IGNvbmZpZ3VyYXRpb25cbiAgICAgKi9cbiAgICBpbml0aWFsaXplUGFzc3dvcmRXaWRnZXQoKSB7XG4gICAgICAgIC8vIEluaXRpYWxpemUgdGhlIHBhc3N3b3JkIHdpZGdldCB3aXRoIGRlZmF1bHQgY29uZmlndXJhdGlvblxuICAgICAgICBpZiAodGhpcy4kc2VjcmV0Lmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIC8vIEhpZGUgbGVnYWN5IEhUTUwgYnV0dG9ucyAtIFBhc3N3b3JkV2lkZ2V0IHdpbGwgbWFuYWdlIGl0cyBvd24gYnV0dG9uc1xuICAgICAgICAgICAgJCgnLmNsaXBib2FyZCcpLmhpZGUoKTtcbiAgICAgICAgICAgICQoJyNzaG93LWhpZGUtcGFzc3dvcmQnKS5oaWRlKCk7XG5cbiAgICAgICAgICAgIC8vIERlZmF1bHQgY29uZmlndXJhdGlvbiBmb3IgcHJvdmlkZXJzIC0gd2lsbCBiZSB1cGRhdGVkIGJhc2VkIG9uIHJlZ2lzdHJhdGlvbiB0eXBlXG4gICAgICAgICAgICBjb25zdCB3aWRnZXQgPSBQYXNzd29yZFdpZGdldC5pbml0KHRoaXMuJHNlY3JldCwge1xuICAgICAgICAgICAgICAgIHZhbGlkYXRpb246IFBhc3N3b3JkV2lkZ2V0LlZBTElEQVRJT04uU09GVCxcbiAgICAgICAgICAgICAgICBnZW5lcmF0ZUJ1dHRvbjogdHJ1ZSxcbiAgICAgICAgICAgICAgICBzaG93UGFzc3dvcmRCdXR0b246IHRydWUsICAvLyBXaWxsIGJlIHVwZGF0ZWQgYmFzZWQgb24gcmVnaXN0cmF0aW9uIHR5cGVcbiAgICAgICAgICAgICAgICBjbGlwYm9hcmRCdXR0b246IHRydWUsICAgICAgLy8gS2VlcCBjb3B5IGJ1dHRvbiBmb3IgYWxsIG1vZGVzXG4gICAgICAgICAgICAgICAgc2hvd1N0cmVuZ3RoQmFyOiB0cnVlLFxuICAgICAgICAgICAgICAgIHNob3dXYXJuaW5nczogdHJ1ZSxcbiAgICAgICAgICAgICAgICB2YWxpZGF0ZU9uSW5wdXQ6IHRydWUsXG4gICAgICAgICAgICAgICAgY2hlY2tPbkxvYWQ6IGZhbHNlLCAvLyBEb24ndCB2YWxpZGF0ZSBvbiBsb2FkLCBsZXQgdXBkYXRlVmlzaWJpbGl0eUVsZW1lbnRzIGhhbmRsZSBpdFxuICAgICAgICAgICAgICAgIG1pblNjb3JlOiA2MCxcbiAgICAgICAgICAgICAgICBnZW5lcmF0ZUxlbmd0aDogMzIgLy8gUHJvdmlkZXIgcGFzc3dvcmRzIHNob3VsZCBiZSAzMiBjaGFycyBmb3IgYmV0dGVyIHNlY3VyaXR5XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgLy8gU3RvcmUgd2lkZ2V0IGluc3RhbmNlIGZvciBsYXRlciB1c2VcbiAgICAgICAgICAgIHRoaXMucGFzc3dvcmRXaWRnZXQgPSB3aWRnZXQ7XG5cbiAgICAgICAgICAgIC8vIFJlaW5pdGlhbGl6ZSBwb3B1cHMgZm9yIG5ld2x5IGNyZWF0ZWQgUGFzc3dvcmRXaWRnZXQgYnV0dG9uc1xuICAgICAgICAgICAgdGhpcy4kc2VjcmV0LmNsb3Nlc3QoJy51aS5pbnB1dCcpLmZpbmQoJ2J1dHRvbltkYXRhLWNvbnRlbnRdJykucG9wdXAoe1xuICAgICAgICAgICAgICAgIG9uOiAnaG92ZXInLFxuICAgICAgICAgICAgICAgIHBvc2l0aW9uOiAndG9wIGNlbnRlcicsXG4gICAgICAgICAgICAgICAgdmFyaWF0aW9uOiAndGlueSdcbiAgICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgICAvLyBVcGRhdGUgdmlzaWJpbGl0eSBlbGVtZW50cyBub3cgdGhhdCB3aWRnZXQgaXMgaW5pdGlhbGl6ZWRcbiAgICAgICAgICAgIGlmICh0eXBlb2YgdGhpcy51cGRhdGVWaXNpYmlsaXR5RWxlbWVudHMgPT09ICdmdW5jdGlvbicpIHtcbiAgICAgICAgICAgICAgICB0aGlzLnVwZGF0ZVZpc2liaWxpdHlFbGVtZW50cygpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9XG4gICAgfVxuXG4gICAgLyoqXG4gICAgICogVXBkYXRlIHZpc2liaWxpdHkgb2YgZWxlbWVudHMgYmFzZWQgb24gcHJvdmlkZXIgc2V0dGluZ3NcbiAgICAgKiBUaGlzIG1ldGhvZCBzaG91bGQgYmUgb3ZlcnJpZGRlbiBpbiBjaGlsZCBjbGFzc2VzXG4gICAgICovXG4gICAgdXBkYXRlVmlzaWJpbGl0eUVsZW1lbnRzKCkge1xuICAgICAgICAvLyBPdmVycmlkZSBpbiBjaGlsZCBjbGFzc2VzIHRvIGNvbmZpZ3VyZSBQYXNzd29yZFdpZGdldCBiYXNlZCBvbiByZWdpc3RyYXRpb24gdHlwZVxuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBTaG93IHBhc3N3b3JkIHRvb2x0aXAgaWNvbiB3aGVuIGluICdub25lJyByZWdpc3RyYXRpb24gbW9kZVxuICAgICAqL1xuICAgIHNob3dQYXNzd29yZFRvb2x0aXAoKSB7XG4gICAgICAgIHRoaXMuJHBhc3N3b3JkVG9vbHRpcEljb24uc2hvdygpO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBIaWRlIHBhc3N3b3JkIHRvb2x0aXAgaWNvblxuICAgICAqL1xuICAgIGhpZGVQYXNzd29yZFRvb2x0aXAoKSB7XG4gICAgICAgIHRoaXMuJHBhc3N3b3JkVG9vbHRpcEljb24uaGlkZSgpO1xuICAgIH1cblxuICAgIC8qKlxuICAgICAqIEdldCB2YWxpZGF0aW9uIHJ1bGVzIGJhc2VkIG9uIHByb3ZpZGVyIHNldHRpbmdzXG4gICAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIG92ZXJyaWRkZW4gaW4gY2hpbGQgY2xhc3Nlc1xuICAgICAqIEByZXR1cm5zIHtvYmplY3R9IFZhbGlkYXRpb24gcnVsZXNcbiAgICAgKi9cbiAgICBnZXRWYWxpZGF0ZVJ1bGVzKCkge1xuICAgICAgICAvLyBPdmVycmlkZSBpbiBjaGlsZCBjbGFzc2VzXG4gICAgICAgIHJldHVybiB7fTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGZvcm0gd2l0aCB2YWxpZGF0aW9uIGFuZCBjYWxsYmFja3NcbiAgICAgKiBOb3RlOiBUaGlzIG1ldGhvZCBpcyBvdmVycmlkZGVuIGluIHByb3ZpZGVyLW1vZGlmeS5qcyB0byBjb25maWd1cmUgUkVTVCBBUElcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRm9ybSgpIHtcbiAgICAgICAgRm9ybS4kZm9ybU9iaiA9IHRoaXMuJGZvcm1PYmo7XG4gICAgICAgIC8vIFVSTCBpcyBub3Qgc2V0IGhlcmUgLSBjaGlsZCBjbGFzc2VzIGNvbmZpZ3VyZSBSRVNUIEFQSVxuICAgICAgICBGb3JtLnZhbGlkYXRlUnVsZXMgPSB0aGlzLmdldFZhbGlkYXRlUnVsZXMoKTtcbiAgICAgICAgRm9ybS5jYkJlZm9yZVNlbmRGb3JtID0gdGhpcy5jYkJlZm9yZVNlbmRGb3JtLmJpbmQodGhpcyk7XG4gICAgICAgIEZvcm0uY2JBZnRlclNlbmRGb3JtID0gdGhpcy5jYkFmdGVyU2VuZEZvcm0uYmluZCh0aGlzKTtcbiAgICAgICAgRm9ybS5pbml0aWFsaXplKCk7XG4gICAgICAgIFxuICAgICAgICAvLyBNYXJrIGZvcm0gYXMgZnVsbHkgaW5pdGlhbGl6ZWRcbiAgICAgICAgdGhpcy5mb3JtSW5pdGlhbGl6ZWQgPSB0cnVlO1xuICAgIH1cblxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGJlZm9yZSBmb3JtIHN1Ym1pc3Npb25cbiAgICAgKiBAcGFyYW0ge29iamVjdH0gc2V0dGluZ3MgLSBGb3JtIHNldHRpbmdzXG4gICAgICogQHJldHVybnMge29iamVjdH0gTW9kaWZpZWQgc2V0dGluZ3NcbiAgICAgKi9cbiAgICBjYkJlZm9yZVNlbmRGb3JtKHNldHRpbmdzKSB7XG4gICAgICAgIGNvbnN0IHJlc3VsdCA9IHNldHRpbmdzO1xuICAgICAgICAvLyBJTVBPUlRBTlQ6IERvbid0IG92ZXJ3cml0ZSByZXN1bHQuZGF0YSAtIGl0IGFscmVhZHkgY29udGFpbnMgcHJvY2Vzc2VkIGNoZWNrYm94IHZhbHVlcyBmcm9tIEZvcm0uanNcbiAgICAgICAgLy8gV2Ugc2hvdWxkIG9ubHkgYWRkIG9yIG1vZGlmeSBzcGVjaWZpYyBmaWVsZHNcbiAgICAgICAgXG4gICAgICAgIC8vIElmIHJlc3VsdC5kYXRhIGlzIG5vdCBkZWZpbmVkIChzaG91bGRuJ3QgaGFwcGVuKSwgaW5pdGlhbGl6ZSBpdFxuICAgICAgICBpZiAoIXJlc3VsdC5kYXRhKSB7XG4gICAgICAgICAgICByZXN1bHQuZGF0YSA9IHRoaXMuJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlcycpO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBOZXR3b3JrIGZpbHRlciB2YWx1ZSBpcyBhdXRvbWF0aWNhbGx5IGhhbmRsZWQgYnkgZm9ybSBzZXJpYWxpemF0aW9uXG4gICAgICAgIFxuICAgICAgICByZXR1cm4gcmVzdWx0O1xuICAgIH1cblxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGFmdGVyIGZvcm0gc3VibWlzc2lvblxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSByZXNwb25zZSAtIFNlcnZlciByZXNwb25zZVxuICAgICAqL1xuICAgIGNiQWZ0ZXJTZW5kRm9ybShyZXNwb25zZSkge1xuICAgICAgICAvLyBDYW4gYmUgb3ZlcnJpZGRlbiBpbiBjaGlsZCBjbGFzc2VzXG4gICAgfVxuXG5cbiAgICBcbiAgICAvKipcbiAgICAgKiBTaG93IGxvYWRpbmcgc3RhdGUgZm9yIHRoZSBmb3JtXG4gICAgICovXG4gICAgc2hvd0xvYWRpbmdTdGF0ZSgpIHtcbiAgICAgICAgdGhpcy4kZm9ybU9iai5hZGRDbGFzcygnbG9hZGluZycpO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBIaWRlIGxvYWRpbmcgc3RhdGUgZm9yIHRoZSBmb3JtXG4gICAgICovXG4gICAgaGlkZUxvYWRpbmdTdGF0ZSgpIHtcbiAgICAgICAgdGhpcy4kZm9ybU9iai5yZW1vdmVDbGFzcygnbG9hZGluZycpO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBQb3B1bGF0ZSBwcm92aWRlci1zcGVjaWZpYyBmb3JtIGZpZWxkc1xuICAgICAqIENhbGxlZCBmcm9tIHBvcHVsYXRlRm9ybSgpIGFmdGVyIEZvcm0ucG9wdWxhdGVGb3JtU2lsZW50bHkoKVxuICAgICAqIE92ZXJyaWRlIGluIGNoaWxkIGNsYXNzZXMgZm9yIHByb3ZpZGVyLXNwZWNpZmljIGZpZWxkIHBvcHVsYXRpb25cbiAgICAgKiBAcGFyYW0ge29iamVjdH0gZGF0YSAtIFByb3ZpZGVyIGRhdGEgZnJvbSBBUElcbiAgICAgKi9cbiAgICBwb3B1bGF0ZUZvcm1EYXRhKGRhdGEpIHtcbiAgICAgICAgLy8gVXBkYXRlIHBhZ2UgaGVhZGVyIHdpdGggcHJvdmlkZXIgbmFtZVxuICAgICAgICBpZiAoZGF0YS5kZXNjcmlwdGlvbikge1xuICAgICAgICAgICAgdGhpcy51cGRhdGVQYWdlSGVhZGVyKGRhdGEuZGVzY3JpcHRpb24pO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBwYXNzd29yZCB3aWRnZXQgYWZ0ZXIgZm9ybSBkYXRhIGlzIGxvYWRlZFxuICAgICAgICB0aGlzLmluaXRpYWxpemVQYXNzd29yZFdpZGdldCgpO1xuXG4gICAgICAgIC8vIE1vc3QgZmllbGRzIGFyZSBub3cgaGFuZGxlZCBieSBGb3JtLnBvcHVsYXRlRm9ybVNpbGVudGx5KClcbiAgICAgICAgLy8gVGhpcyBtZXRob2QgaXMgZm9yIHNwZWNpYWwgY2FzZXMgb3IgcHJvdmlkZXItc3BlY2lmaWMgZmllbGRzXG4gICAgICAgIC8vIE92ZXJyaWRlIGluIGNoaWxkIGNsYXNzZXMgKFByb3ZpZGVyU0lQLCBQcm92aWRlcklBWCkgYXMgbmVlZGVkXG4gICAgfVxuXG4gICAgXG4gICAgLyoqXG4gICAgICogQnVpbGQgSFRNTCBjb250ZW50IGZvciB0b29sdGlwcyBmcm9tIHN0cnVjdHVyZWQgZGF0YVxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSB0b29sdGlwRGF0YSAtIFRvb2x0aXAgZGF0YSBvYmplY3RcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBIVE1MIGNvbnRlbnQgZm9yIHRvb2x0aXBcbiAgICAgKiBAZGVwcmVjYXRlZCBVc2UgVG9vbHRpcEJ1aWxkZXIuYnVpbGRDb250ZW50KCkgaW5zdGVhZFxuICAgICAqL1xuICAgIGJ1aWxkVG9vbHRpcENvbnRlbnQodG9vbHRpcERhdGEpIHtcbiAgICAgICAgcmV0dXJuIFRvb2x0aXBCdWlsZGVyLmJ1aWxkQ29udGVudCh0b29sdGlwRGF0YSk7XG4gICAgfVxuICAgIFxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBwYWdlIGhlYWRlciB3aXRoIHByb3ZpZGVyIG5hbWUgYW5kIHR5cGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gcHJvdmlkZXJOYW1lIC0gUHJvdmlkZXIgbmFtZVxuICAgICAqL1xuICAgIHVwZGF0ZVBhZ2VIZWFkZXIocHJvdmlkZXJOYW1lKSB7XG4gICAgICAgIGNvbnN0IHByb3ZpZGVyVHlwZVRleHQgPSB0aGlzLnByb3ZpZGVyVHlwZSA9PT0gJ1NJUCcgPyAnU0lQJyA6ICdJQVgnO1xuICAgICAgICBsZXQgaGVhZGVyVGV4dDtcbiAgICAgICAgXG4gICAgICAgIGlmIChwcm92aWRlck5hbWUgJiYgcHJvdmlkZXJOYW1lLnRyaW0oKSAhPT0gJycpIHtcbiAgICAgICAgICAgIC8vIEV4aXN0aW5nIHByb3ZpZGVyIHdpdGggbmFtZVxuICAgICAgICAgICAgaGVhZGVyVGV4dCA9IGAke3Byb3ZpZGVyTmFtZX0gKCR7cHJvdmlkZXJUeXBlVGV4dH0pYDtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIC8vIE5ldyBwcm92aWRlciBvciBubyBuYW1lXG4gICAgICAgICAgICBjb25zdCBuZXdQcm92aWRlclRleHQgPSBnbG9iYWxUcmFuc2xhdGUucHJfTmV3UHJvdmlkZXI7XG4gICAgICAgICAgICBoZWFkZXJUZXh0ID0gYCR7bmV3UHJvdmlkZXJUZXh0fSAoJHtwcm92aWRlclR5cGVUZXh0fSlgO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBVcGRhdGUgbWFpbiBoZWFkZXIgY29udGVudFxuICAgICAgICAkKCdoMSAuY29udGVudCcpLnRleHQoaGVhZGVyVGV4dCk7XG4gICAgfVxufSJdfQ==