"use strict";

function _toConsumableArray(arr) { return _arrayWithoutHoles(arr) || _iterableToArray(arr) || _unsupportedIterableToArray(arr) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _unsupportedIterableToArray(o, minLen) { if (!o) return; if (typeof o === "string") return _arrayLikeToArray(o, minLen); var n = Object.prototype.toString.call(o).slice(8, -1); if (n === "Object" && o.constructor) n = o.constructor.name; if (n === "Map" || n === "Set") return Array.from(o); if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray(o, minLen); }

function _iterableToArray(iter) { if (typeof Symbol !== "undefined" && iter[Symbol.iterator] != null || iter["@@iterator"] != null) return Array.from(iter); }

function _arrayWithoutHoles(arr) { if (Array.isArray(arr)) return _arrayLikeToArray(arr); }

function _arrayLikeToArray(arr, len) { if (len == null || len > arr.length) len = arr.length; for (var i = 0, arr2 = new Array(len); i < len; i++) { arr2[i] = arr[i]; } return arr2; }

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

/* global $, globalTranslate, DynamicDropdownBuilder, SecurityUtils, Form */

/**
 * ExtensionSelector - Extension-specific wrapper over DynamicDropdownBuilder
 * 
 * This component builds upon DynamicDropdownBuilder to provide extension-specific features:
 * - Support for extension types/categories (routing, internal, all, etc.)
 * - Proper HTML rendering for extension names with icons
 * - Extension exclusion functionality
 * - Optimized caching for extension data
 * - Full-text search capabilities
 * 
 * Usage:
 * ExtensionSelector.init('extension', {
 *     type: 'routing',              // Extension type (routing/internal/all)
 *     excludeExtensions: ['101'],   // Extensions to exclude
 *     includeEmpty: true,           // Include empty option
 *     onChange: (value) => { ... }  // Change callback
 * }); 
 * 
 * @module ExtensionSelector
 */
var ExtensionSelector = {
  /**
   * Active selector instances
   * @type {Map}
   */
  instances: new Map(),

  /**
   * Default configuration
   * @type {object}
   */
  defaults: {
    type: 'all',
    // Extension type (all/routing/internal/queue/etc.)
    excludeExtensions: [],
    // Extensions to exclude from list
    includeEmpty: false,
    // Include empty/none option
    placeholder: null,
    // Placeholder text (auto-detected)
    additionalClasses: [],
    // Additional CSS classes for dropdown
    onChange: null,
    // Change callback function
    onLoadComplete: null // Load complete callback

  },

  /**
   * Initialize extension selector
   * 
   * @param {string} fieldId - Field ID (e.g., 'extension')
   * @param {object} options - Configuration options
   * @returns {object|null} Selector instance
   */
  init: function init(fieldId) {
    var _this = this;

    var options = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {};

    // Check if already initialized
    if (this.instances.has(fieldId)) {
      return this.instances.get(fieldId);
    } // Find hidden input element


    var $hiddenInput = $("#".concat(fieldId));

    if (!$hiddenInput.length) {
      console.warn("ExtensionSelector: Hidden input not found for field: ".concat(fieldId));
      return null;
    } // Merge options with defaults


    var config = _objectSpread(_objectSpread({}, this.defaults), options); // Get current value and represent text from data object if provided


    var currentValue = options.data && options.data[fieldId] || $hiddenInput.val() || '';
    var currentText = this.detectInitialText(fieldId, options.data) || config.placeholder; // Build API URL with parameters using v3 API

    var apiUrl = '/pbxcore/api/v3/extensions:getForSelect';
    var apiParams = {}; // Add type parameter

    if (config.type && config.type !== 'all') {
      apiParams.type = config.type;
    } // Add exclude parameter


    if (config.excludeExtensions && config.excludeExtensions.length > 0) {
      apiParams.exclude = config.excludeExtensions.join(',');
    } // Request empty option from API so it appears in search results


    if (config.includeEmpty) {
      apiParams.includeEmpty = 'true';
    } // Create dropdown configuration for DynamicDropdownBuilder


    var dropdownConfig = {
      apiUrl: apiUrl,
      apiParams: apiParams,
      placeholder: config.placeholder || this.getPlaceholderByType(config.type),
      // Custom response handler for extension-specific processing
      onResponse: function onResponse(response) {
        return _this.processExtensionResponse(response, config);
      },
      onChange: function onChange(value, text, $choice) {
        _this.handleSelectionChange(fieldId, value, text, $choice, config);
      }
    }; // Pass the original data object directly to DynamicDropdownBuilder
    // This ensures proper handling of existing values and their representations

    var dropdownData = options.data || {}; // Override template for proper HTML rendering

    dropdownConfig.templates = {
      menu: this.customDropdownMenu
    }; // Add default classes for extension dropdowns

    dropdownConfig.additionalClasses = ['search'].concat(_toConsumableArray(config.additionalClasses || []));
    DynamicDropdownBuilder.buildDropdown(fieldId, dropdownData, dropdownConfig); // Create instance

    var instance = {
      fieldId: fieldId,
      config: config,
      currentValue: currentValue,
      currentText: currentText,
      $hiddenInput: $hiddenInput
    }; // Store instance

    this.instances.set(fieldId, instance);
    return instance;
  },

  /**
   * Detect initial text from data object or dropdown
   * 
   * @param {string} fieldId - Field ID
   * @param {object} data - Data object with represent fields
   * @returns {string|null} Initial text
   */
  detectInitialText: function detectInitialText(fieldId, data) {
    if (data && data["".concat(fieldId, "_represent")]) {
      return data["".concat(fieldId, "_represent")];
    } // Try to get from existing dropdown text


    var $dropdown = $("#".concat(fieldId, "-dropdown"));

    if ($dropdown.length) {
      var $text = $dropdown.find('.text:not(.default)');

      if ($text.length && $text.text().trim()) {
        return $text.html();
      }
    }

    return null;
  },

  /**
   * Get appropriate placeholder text by extension type
   * 
   * @param {string} type - Extension type
   * @returns {string} Placeholder text
   */
  getPlaceholderByType: function getPlaceholderByType(type) {
    switch (type) {
      case 'routing':
        return globalTranslate.ex_SelectExtension;

      case 'internal':
        return globalTranslate.ex_SelectInternalExtension;

      case 'queue':
        return globalTranslate.ex_SelectQueueExtension;

      default:
        return globalTranslate.ex_SelectExtension;
    }
  },

  /**
   * Process API response for extension-specific formatting
   * 
   * @param {object} response - API response
   * @param {object} config - Configuration
   * @returns {object} Processed response
   */
  processExtensionResponse: function processExtensionResponse(response, config) {
    if ((response.result || response.success) && response.data && Array.isArray(response.data)) {
      var processedResults = response.data.map(function (item) {
        var displayText = item.represent || item.name || item.text || item.value; // Apply HTML sanitization for extension content with icons

        if (displayText && typeof SecurityUtils !== 'undefined') {
          displayText = SecurityUtils.sanitizeExtensionsApiContent(displayText);
        }

        return {
          value: item.value || item.id,
          text: displayText,
          name: displayText,
          type: item.type || '',
          typeLocalized: item.typeLocalized || '',
          disabled: item.disabled || false
        };
      });
      return {
        success: true,
        results: processedResults
      };
    }

    return {
      success: false,
      results: []
    };
  },

  /**
   * Handle dropdown selection change
   * 
   * @param {string} fieldId - Field ID
   * @param {string} value - Selected value
   * @param {string} text - Selected text
   * @param {jQuery} $choice - Selected choice element
   * @param {object} config - Configuration
   */
  handleSelectionChange: function handleSelectionChange(fieldId, value, text, $choice, config) {
    var instance = this.instances.get(fieldId);
    if (!instance) return; // Update instance state

    instance.currentValue = value;
    instance.currentText = text; // CRITICAL: Update hidden input field to maintain synchronization

    var $hiddenInput = $("#".concat(fieldId));

    if ($hiddenInput.length) {
      $hiddenInput.val(value);
    } // Call custom onChange if provided


    if (typeof config.onChange === 'function') {
      config.onChange(value, text, $choice);
    } // Notify form of changes


    if (typeof Form !== 'undefined' && Form.dataChanged) {
      Form.dataChanged();
    }
  },

  /**
   * Custom dropdown menu template with categories support
   * Synchronized with ExtensionsAPI.customDropdownMenu logic for compatibility
   * 
   * @param {object} response - Response from API
   * @param {object} fields - Field configuration
   * @returns {string} HTML for dropdown menu
   */
  customDropdownMenu: function customDropdownMenu(response, fields) {
    var values = response[fields.values] || [];
    var html = '';
    var oldType = ''; // Use $.each for compatibility with original ExtensionsAPI.customDropdownMenu

    $.each(values, function (index, option) {
      var value = option[fields.value] || '';
      var text = option[fields.text] || option[fields.name] || '';
      var type = option.type || '';
      var typeLocalized = option.typeLocalized || ''; // Add category header if type changed - exact same logic as ExtensionsAPI.customDropdownMenu

      if (type !== oldType) {
        oldType = type;
        html += '<div class="divider"></div>';
        html += '\t<div class="header">';
        html += '\t<i class="tags icon"></i>';
        html += typeLocalized;
        html += '</div>';
      } // For Fomantic UI to work correctly with HTML content, data-text should contain the HTML
      // that will be displayed when the item is selected. Text is already sanitized in processExtensionResponse.


      var maybeText = text ? "data-text=\"".concat(SecurityUtils.escapeHtml(text), "\"") : '';
      var maybeDisabled = option.disabled ? 'disabled ' : '';
      html += "<div class=\"".concat(maybeDisabled, "item\" data-value=\"").concat(ExtensionSelector.escapeHtml(value), "\"").concat(maybeText, ">");
      html += text; // Text is already sanitized in processExtensionResponse

      html += '</div>';
    });
    return html;
  },

  /**
   * Set value programmatically with optional text
   * V5.0: Enhanced to support setting both value and display text
   *
   * @param {string} fieldId - Field ID
   * @param {string} value - Value to set
   * @param {string} text - Display text (optional, if provided will update display)
   */
  setValue: function setValue(fieldId, value) {
    var text = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : null;
    var instance = this.instances.get(fieldId);

    if (!instance) {
      console.warn("ExtensionSelector: Instance not found for field: ".concat(fieldId));
      return;
    } // Update hidden input value


    var $hiddenInput = $("#".concat(fieldId));

    if ($hiddenInput.length) {
      $hiddenInput.val(value);
    } // Update dropdown display


    var $dropdown = $("#".concat(fieldId, "-dropdown"));

    if ($dropdown.length) {
      // Handle empty value specially
      if (value === '' || value === null) {
        // Clear the dropdown
        $dropdown.dropdown('clear');
        var $textElement = $dropdown.find('.text');

        if ($textElement.length) {
          // Add default class for placeholder style
          $textElement.addClass('default');
        }
      } // If text is provided, update both value and text
      else if (text !== null && text !== '') {
        // Create temporary menu item with the new text if it doesn't exist
        var $menu = $dropdown.find('.menu');
        var existingItem = $menu.find(".item[data-value=\"".concat(value, "\"]"));

        if (!existingItem.length && value !== '') {
          // Add temporary item for mobile number or other dynamic values
          var safeValue = this.escapeHtml(value);
          var safeText = typeof SecurityUtils !== 'undefined' ? SecurityUtils.sanitizeExtensionsApiContent(text) : text;
          $menu.append("<div class=\"item\" data-value=\"".concat(safeValue, "\" data-text=\"").concat(SecurityUtils.escapeHtml(safeText), "\">").concat(safeText, "</div>"));
        } // Set selected value in dropdown


        $dropdown.dropdown('set selected', value); // Force text update if Semantic UI didn't pick it up

        var _$textElement = $dropdown.find('.text');

        if (_$textElement.length) {
          _$textElement.html(SecurityUtils.sanitizeObjectRepresentations(text)); // Remove default class to show text as selected, not placeholder


          _$textElement.removeClass('default');
        }
      } else {
        // Just set the value, let dropdown handle text
        $dropdown.dropdown('set selected', value); // Remove default class if value is set

        var _$textElement2 = $dropdown.find('.text');

        if (_$textElement2.length) {
          _$textElement2.removeClass('default');
        }
      }
    } // Update instance state


    instance.currentValue = value;
    instance.currentText = text || ''; // Trigger change event for form processing

    $hiddenInput.trigger('change'); // Notify form of changes

    if (typeof Form !== 'undefined' && Form.dataChanged) {
      Form.dataChanged();
    }
  },

  /**
   * Set display text without changing value
   * V5.0: New method for updating display text only
   *
   * @param {string} fieldId - Field ID
   * @param {string} text - Display text to set
   */
  setText: function setText(fieldId, text) {
    var instance = this.instances.get(fieldId);

    if (!instance) {
      console.warn("ExtensionSelector: Instance not found for field: ".concat(fieldId));
      return;
    }

    var $dropdown = $("#".concat(fieldId, "-dropdown"));

    if ($dropdown.length) {
      var $textElement = $dropdown.find('.text');

      if ($textElement.length) {
        // Sanitize text before setting
        var safeText = typeof SecurityUtils !== 'undefined' ? SecurityUtils.sanitizeExtensionsApiContent(text) : text;
        $textElement.html(safeText); // Remove default class to show text as selected, not placeholder

        $textElement.removeClass('default');
        instance.currentText = text;
      }
    }
  },

  /**
   * Get current value
   * 
   * @param {string} fieldId - Field ID
   * @returns {string|null} Current value
   */
  getValue: function getValue(fieldId) {
    var instance = this.instances.get(fieldId);
    return instance ? instance.currentValue : null;
  },

  /**
   * Clear dropdown selection
   *
   * @param {string} fieldId - Field ID
   */
  clear: function clear(fieldId) {
    var instance = this.instances.get(fieldId);

    if (instance) {
      // Use DynamicDropdownBuilder to clear
      DynamicDropdownBuilder.clear(fieldId); // Add default class to show placeholder style

      var $dropdown = $("#".concat(fieldId, "-dropdown"));

      if ($dropdown.length) {
        var $textElement = $dropdown.find('.text');

        if ($textElement.length) {
          $textElement.addClass('default');
        }
      } // Update instance state


      instance.currentValue = null;
      instance.currentText = null;
    }
  },

  /**
   * Refresh dropdown data
   *
   * @param {string} fieldId - Field ID
   */
  refresh: function refresh(fieldId) {
    var $dropdown = $("#".concat(fieldId, "-dropdown"));

    if ($dropdown.length) {
      // Check if dropdown is still attached to DOM before refreshing
      if ($.contains(document, $dropdown[0])) {
        // Temporarily disable animations to prevent DOM errors
        $dropdown.dropdown('hide');
        $dropdown.dropdown({
          silent: true
        });
        $dropdown.dropdown('refresh');
      }
    }
  },

  /**
   * Clear cache for extensions API
   * Call this after extension operations (add/edit/delete)
   * @param {string} type - Optional: specific type to clear ('routing', 'internal', etc.)
   */
  clearCache: function clearCache() {
    var type = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;

    if (type) {
      // Clear cache for specific type
      DynamicDropdownBuilder.clearCacheFor('/pbxcore/api/v3/extensions:getForSelect', {
        type: type
      });
    } else {
      // Clear all extensions cache
      DynamicDropdownBuilder.clearCacheFor('/pbxcore/api/v3/extensions:getForSelect');
    }
  },

  /**
   * Refresh all extension dropdowns on the page
   * This will force them to reload data from server
   * @param {string} type - Optional: specific type to refresh ('routing', 'internal', etc.)
   */
  refreshAll: function refreshAll() {
    var _this2 = this;

    var type = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    // Clear cache first
    this.clearCache(type); // Refresh each active instance

    this.instances.forEach(function (instance, fieldId) {
      if (!type || instance.config.type === type) {
        // Clear dropdown and reload
        DynamicDropdownBuilder.clear(fieldId); // Safely refresh dropdown

        _this2.refresh(fieldId);
      }
    });
  },

  /**
   * Update extension exclusion list for existing instance
   * 
   * @param {string} fieldId - Field ID
   * @param {Array} excludeExtensions - Extensions to exclude
   */
  updateExclusions: function updateExclusions(fieldId) {
    var excludeExtensions = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : [];
    var instance = this.instances.get(fieldId);

    if (!instance) {
      console.warn("ExtensionSelector: Instance not found for field: ".concat(fieldId));
      return;
    } // Update configuration


    instance.config.excludeExtensions = excludeExtensions; // Clear cache for this specific configuration

    var cacheKey = this.generateCacheKey(instance.config);
    DynamicDropdownBuilder.clearCacheFor('/pbxcore/api/v3/extensions:getForSelect', cacheKey); // Refresh dropdown

    this.refresh(fieldId);
  },

  /**
   * Generate cache key based on configuration
   * 
   * @param {object} config - Extension selector configuration
   * @returns {object} Cache key parameters
   */
  generateCacheKey: function generateCacheKey(config) {
    var cacheParams = {};

    if (config.type && config.type !== 'all') {
      cacheParams.type = config.type;
    }

    if (config.excludeExtensions && config.excludeExtensions.length > 0) {
      cacheParams.exclude = config.excludeExtensions.join(',');
    }

    return cacheParams;
  },

  /**
   * Destroy instance
   * 
   * @param {string} fieldId - Field ID
   */
  destroy: function destroy(fieldId) {
    var instance = this.instances.get(fieldId);

    if (instance) {
      // Remove from instances
      this.instances["delete"](fieldId);
    }
  },

  /**
   * Escape HTML to prevent XSS
   * @param {string} text - Text to escape
   * @returns {string} Escaped text
   */
  escapeHtml: function escapeHtml(text) {
    return SecurityUtils.escapeHtml(text);
  }
}; // Export for use in other modules

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ExtensionSelector;
}
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9Gb3JtRWxlbWVudHMvZXh0ZW5zaW9uLXNlbGVjdG9yLmpzIl0sIm5hbWVzIjpbIkV4dGVuc2lvblNlbGVjdG9yIiwiaW5zdGFuY2VzIiwiTWFwIiwiZGVmYXVsdHMiLCJ0eXBlIiwiZXhjbHVkZUV4dGVuc2lvbnMiLCJpbmNsdWRlRW1wdHkiLCJwbGFjZWhvbGRlciIsImFkZGl0aW9uYWxDbGFzc2VzIiwib25DaGFuZ2UiLCJvbkxvYWRDb21wbGV0ZSIsImluaXQiLCJmaWVsZElkIiwib3B0aW9ucyIsImhhcyIsImdldCIsIiRoaWRkZW5JbnB1dCIsIiQiLCJsZW5ndGgiLCJjb25zb2xlIiwid2FybiIsImNvbmZpZyIsImN1cnJlbnRWYWx1ZSIsImRhdGEiLCJ2YWwiLCJjdXJyZW50VGV4dCIsImRldGVjdEluaXRpYWxUZXh0IiwiYXBpVXJsIiwiYXBpUGFyYW1zIiwiZXhjbHVkZSIsImpvaW4iLCJkcm9wZG93bkNvbmZpZyIsImdldFBsYWNlaG9sZGVyQnlUeXBlIiwib25SZXNwb25zZSIsInJlc3BvbnNlIiwicHJvY2Vzc0V4dGVuc2lvblJlc3BvbnNlIiwidmFsdWUiLCJ0ZXh0IiwiJGNob2ljZSIsImhhbmRsZVNlbGVjdGlvbkNoYW5nZSIsImRyb3Bkb3duRGF0YSIsInRlbXBsYXRlcyIsIm1lbnUiLCJjdXN0b21Ecm9wZG93bk1lbnUiLCJEeW5hbWljRHJvcGRvd25CdWlsZGVyIiwiYnVpbGREcm9wZG93biIsImluc3RhbmNlIiwic2V0IiwiJGRyb3Bkb3duIiwiJHRleHQiLCJmaW5kIiwidHJpbSIsImh0bWwiLCJnbG9iYWxUcmFuc2xhdGUiLCJleF9TZWxlY3RFeHRlbnNpb24iLCJleF9TZWxlY3RJbnRlcm5hbEV4dGVuc2lvbiIsImV4X1NlbGVjdFF1ZXVlRXh0ZW5zaW9uIiwicmVzdWx0Iiwic3VjY2VzcyIsIkFycmF5IiwiaXNBcnJheSIsInByb2Nlc3NlZFJlc3VsdHMiLCJtYXAiLCJpdGVtIiwiZGlzcGxheVRleHQiLCJyZXByZXNlbnQiLCJuYW1lIiwiU2VjdXJpdHlVdGlscyIsInNhbml0aXplRXh0ZW5zaW9uc0FwaUNvbnRlbnQiLCJpZCIsInR5cGVMb2NhbGl6ZWQiLCJkaXNhYmxlZCIsInJlc3VsdHMiLCJGb3JtIiwiZGF0YUNoYW5nZWQiLCJmaWVsZHMiLCJ2YWx1ZXMiLCJvbGRUeXBlIiwiZWFjaCIsImluZGV4Iiwib3B0aW9uIiwibWF5YmVUZXh0IiwiZXNjYXBlSHRtbCIsIm1heWJlRGlzYWJsZWQiLCJzZXRWYWx1ZSIsImRyb3Bkb3duIiwiJHRleHRFbGVtZW50IiwiYWRkQ2xhc3MiLCIkbWVudSIsImV4aXN0aW5nSXRlbSIsInNhZmVWYWx1ZSIsInNhZmVUZXh0IiwiYXBwZW5kIiwic2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMiLCJyZW1vdmVDbGFzcyIsInRyaWdnZXIiLCJzZXRUZXh0IiwiZ2V0VmFsdWUiLCJjbGVhciIsInJlZnJlc2giLCJjb250YWlucyIsImRvY3VtZW50Iiwic2lsZW50IiwiY2xlYXJDYWNoZSIsImNsZWFyQ2FjaGVGb3IiLCJyZWZyZXNoQWxsIiwiZm9yRWFjaCIsInVwZGF0ZUV4Y2x1c2lvbnMiLCJjYWNoZUtleSIsImdlbmVyYXRlQ2FjaGVLZXkiLCJjYWNoZVBhcmFtcyIsImRlc3Ryb3kiLCJtb2R1bGUiLCJleHBvcnRzIl0sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUE7O0FBRUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQU1BLGlCQUFpQixHQUFHO0FBRXRCO0FBQ0o7QUFDQTtBQUNBO0FBQ0lDLEVBQUFBLFNBQVMsRUFBRSxJQUFJQyxHQUFKLEVBTlc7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QUEsV0FBVyxDQUFDMUcsSUFBWixHQUFtQmlCLE1BQU0sQ0FBQ2pCLElBQTFCO0FBQ0g7O0FBRUQsUUFBSWlCLE1BQU0sQ0FBQ2hCLGlCQUFQLElBQTRCZ0IsTUFBTSxDQUFDaEIsaUJBQVAsQ0FBeUJhLE1BQXpCLEdBQWtDLENBQWxFLEVBQXFFO0FBQ2pFNEYsTUFBQUEsV0FBVyxDQUFDakYsT0FBWixHQUFzQlIsTUFBTSxDQUFDaEIsaUJBQVAsQ0FBeUJ5QixJQUF6QixDQUE4QixHQUE5QixDQUF0QjtBQUNIOztBQUVELFdBQU9nRixXQUFQO0FBQ0gsR0F2Z0JxQjs7QUF5Z0J0QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0lDLEVBQUFBLE9BOWdCc0IsbUJBOGdCZG5HLE9BOWdCYyxFQThnQkw7QUFDYixRQUFNa0MsUUFBUSxHQUFHLEtBQUs3QyxTQUFMLENBQWVjLEdBQWYsQ0FBbUJILE9BQW5CLENBQWpCOztBQUNBLFFBQUlrQyxRQUFKLEVBQWM7QUFDVjtBQUNBLFdBQUs3QyxTQUFMLFdBQXNCVyxPQUF0QjtBQUNIO0FBQ0osR0FwaEJxQjs7QUFzaEJ0QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0lzRSxFQUFBQSxVQTNoQnNCLHNCQTJoQlg3QyxJQTNoQlcsRUEyaEJMO0FBQ2IsV0FBTzhCLGFBQWEsQ0FBQ2UsVUFBZCxDQUF5QjdDLElBQXpCLENBQVA7QUFDSDtBQTdoQnFCLENBQTFCLEMsQ0FnaUJBOztBQUNBLElBQUksT0FBTzJFLE1BQVAsS0FBa0IsV0FBbEIsSUFBaUNBLE1BQU0sQ0FBQ0MsT0FBNUMsRUFBcUQ7QUFDakRELEVBQUFBLE1BQU0sQ0FBQ0MsT0FBUCxHQUFpQmpILGlCQUFqQjtBQUNIIiwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjUgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyogZ2xvYmFsICQsIGdsb2JhbFRyYW5zbGF0ZSwgRHluYW1pY0Ryb3Bkb3duQnVpbGRlciwgU2VjdXJpdHlVdGlscywgRm9ybSAqL1xuXG4vKipcbiAqIEV4dGVuc2lvblNlbGVjdG9yIC0gRXh0ZW5zaW9uLXNwZWNpZmljIHdyYXBwZXIgb3ZlciBEeW5hbWljRHJvcGRvd25CdWlsZGVyXG4gKiBcbiAqIFRoaXMgY29tcG9uZW50IGJ1aWxkcyB1cG9uIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIgdG8gcHJvdmlkZSBleHRlbnNpb24tc3BlY2lmaWMgZmVhdHVyZXM6XG4gKiAtIFN1cHBvcnQgZm9yIGV4dGVuc2lvbiB0eXBlcy9jYXRlZ29yaWVzIChyb3V0aW5nLCBpbnRlcm5hbCwgYWxsLCBldGMuKVxuICogLSBQcm9wZXIgSFRNTCByZW5kZXJpbmcgZm9yIGV4dGVuc2lvbiBuYW1lcyB3aXRoIGljb25zXG4gKiAtIEV4dGVuc2lvbiBleGNsdXNpb24gZnVuY3Rpb25hbGl0eVxuICogLSBPcHRpbWl6ZWQgY2FjaGluZyBmb3IgZXh0ZW5zaW9uIGRhdGFcbiAqIC0gRnVsbC10ZXh0IHNlYXJjaCBjYXBhYmlsaXRpZXNcbiAqIFxuICogVXNhZ2U6XG4gKiBFeHRlbnNpb25TZWxlY3Rvci5pbml0KCdleHRlbnNpb24nLCB7XG4gKiAgICAgdHlwZTogJ3JvdXRpbmcnLCAgICAgICAgICAgICAgLy8gRXh0ZW5zaW9uIHR5cGUgKHJvdXRpbmcvaW50ZXJuYWwvYWxsKVxuICogICAgIGV4Y2x1ZGVFeHRlbnNpb25zOiBbJzEwMSddLCAgIC8vIEV4dGVuc2lvbnMgdG8gZXhjbHVkZVxuICogICAgIGluY2x1ZGVFbXB0eTogdHJ1ZSwgICAgICAgICAgIC8vIEluY2x1ZGUgZW1wdHkgb3B0aW9uXG4gKiAgICAgb25DaGFuZ2U6ICh2YWx1ZSkgPT4geyAuLi4gfSAgLy8gQ2hhbmdlIGNhbGxiYWNrXG4gKiB9KTsgXG4gKiBcbiAqIEBtb2R1bGUgRXh0ZW5zaW9uU2VsZWN0b3JcbiAqL1xuY29uc3QgRXh0ZW5zaW9uU2VsZWN0b3IgPSB7XG4gICAgXG4gICAgLyoqXG4gICAgICogQWN0aXZlIHNlbGVjdG9yIGluc3RhbmNlc1xuICAgICAqIEB0eXBlIHtNYXB9XG4gICAgICovXG4gICAgaW5zdGFuY2VzOiBuZXcgTWFwKCksXG4gICAgXG4gICAgLyoqXG4gICAgICogRGVmYXVsdCBjb25maWd1cmF0aW9uXG4gICAgICogQHR5cGUge29iamVjdH1cbiAgICAgKi9cbiAgICBkZWZhdWx0czoge1xuICAgICAgICB0eXBlOiAnYWxsJywgICAgICAgICAgICAgIC8vIEV4dGVuc2lvbiB0eXBlIChhbGwvcm91dGluZy9pbnRlcm5hbC9xdWV1ZS9ldGMuKVxuICAgICAgICBleGNsdWRlRXh0ZW5zaW9uczogW10sICAgIC8vIEV4dGVuc2lvbnMgdG8gZXhjbHVkZSBmcm9tIGxpc3RcbiAgICAgICAgaW5jbHVkZUVtcHR5OiBmYWxzZSwgICAgICAvLyBJbmNsdWRlIGVtcHR5L25vbmUgb3B0aW9uXG4gICAgICAgIHBsYWNlaG9sZGVyOiBudWxsLCAgICAgICAgLy8gUGxhY2Vob2xkZXIgdGV4dCAoYXV0by1kZXRlY3RlZClcbiAgICAgICAgYWRkaXRpb25hbENsYXNzZXM6IFtdLCAgICAvLyBBZGRpdGlvbmFsIENTUyBjbGFzc2VzIGZvciBkcm9wZG93blxuICAgICAgICBvbkNoYW5nZTogbnVsbCwgICAgICAgICAgLy8gQ2hhbmdlIGNhbGxiYWNrIGZ1bmN0aW9uXG4gICAgICAgIG9uTG9hZENvbXBsZXRlOiBudWxsLCAgICAvLyBMb2FkIGNvbXBsZXRlIGNhbGxiYWNrXG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGV4dGVuc2lvbiBzZWxlY3RvclxuICAgICAqIFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBmaWVsZElkIC0gRmllbGQgSUQgKGUuZy4sICdleHRlbnNpb24nKVxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBvcHRpb25zIC0gQ29uZmlndXJhdGlvbiBvcHRpb25zXG4gICAgICogQHJldHVybnMge29iamVjdHxudWxsfSBTZWxlY3RvciBpbnN0YW5jZVxuICAgICAqL1xuICAgIGluaXQoZmllbGRJZCwgb3B0aW9ucyA9IHt9KSB7XG4gICAgICAgIC8vIENoZWNrIGlmIGFscmVhZHkgaW5pdGlhbGl6ZWRcbiAgICAgICAgaWYgKHRoaXMuaW5zdGFuY2VzLmhhcyhmaWVsZElkKSkge1xuICAgICAgICAgICAgcmV0dXJuIHRoaXMuaW5zdGFuY2VzLmdldChmaWVsZElkKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gRmluZCBoaWRkZW4gaW5wdXQgZWxlbWVudFxuICAgICAgICBjb25zdCAkaGlkZGVuSW5wdXQgPSAkKGAjJHtmaWVsZElkfWApO1xuICAgICAgICBpZiAoISRoaWRkZW5JbnB1dC5sZW5ndGgpIHtcbiAgICAgICAgICAgIGNvbnNvbGUud2FybihgRXh0ZW5zaW9uU2VsZWN0b3I6IEhpZGRlbiBpbnB1dCBub3QgZm91bmQgZm9yIGZpZWxkOiAke2ZpZWxkSWR9YCk7XG4gICAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gTWVyZ2Ugb3B0aW9ucyB3aXRoIGRlZmF1bHRzXG4gICAgICAgIGNvbnN0IGNvbmZpZyA9IHsgLi4udGhpcy5kZWZhdWx0cywgLi4ub3B0aW9ucyB9O1xuICAgICAgICBcbiAgICAgICAgLy8gR2V0IGN1cnJlbnQgdmFsdWUgYW5kIHJlcHJlc2VudCB0ZXh0IGZyb20gZGF0YSBvYmplY3QgaWYgcHJvdmlkZWRcbiAgICAgICAgY29uc3QgY3VycmVudFZhbHVlID0gKG9wdGlvbnMuZGF0YSAmJiBvcHRpb25zLmRhdGFbZmllbGRJZF0pIHx8ICRoaWRkZW5JbnB1dC52YWwoKSB8fCAnJztcbiAgICAgICAgY29uc3QgY3VycmVudFRleHQgPSB0aGlzLmRldGVjdEluaXRpYWxUZXh0KGZpZWxkSWQsIG9wdGlvbnMuZGF0YSkgfHwgY29uZmlnLnBsYWNlaG9sZGVyO1xuICAgICAgICBcbiAgICAgICAgLy8gQnVpbGQgQVBJIFVSTCB3aXRoIHBhcmFtZXRlcnMgdXNpbmcgdjMgQVBJXG4gICAgICAgIGxldCBhcGlVcmwgPSAnL3BieGNvcmUvYXBpL3YzL2V4dGVuc2lvbnM6Z2V0Rm9yU2VsZWN0JztcbiAgICAgICAgY29uc3QgYXBpUGFyYW1zID0ge307XG5cbiAgICAgICAgLy8gQWRkIHR5cGUgcGFyYW1ldGVyXG4gICAgICAgIGlmIChjb25maWcudHlwZSAmJiBjb25maWcudHlwZSAhPT0gJ2FsbCcpIHtcbiAgICAgICAgICAgIGFwaVBhcmFtcy50eXBlID0gY29uZmlnLnR5cGU7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBBZGQgZXhjbHVkZSBwYXJhbWV0ZXJcbiAgICAgICAgaWYgKGNvbmZpZy5leGNsdWRlRXh0ZW5zaW9ucyAmJiBjb25maWcuZXhjbHVkZUV4dGVuc2lvbnMubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgYXBpUGFyYW1zLmV4Y2x1ZGUgPSBjb25maWcuZXhjbHVkZUV4dGVuc2lvbnMuam9pbignLCcpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gUmVxdWVzdCBlbXB0eSBvcHRpb24gZnJvbSBBUEkgc28gaXQgYXBwZWFycyBpbiBzZWFyY2ggcmVzdWx0c1xuICAgICAgICBpZiAoY29uZmlnLmluY2x1ZGVFbXB0eSkge1xuICAgICAgICAgICAgYXBpUGFyYW1zLmluY2x1ZGVFbXB0eSA9ICd0cnVlJztcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENyZWF0ZSBkcm9wZG93biBjb25maWd1cmF0aW9uIGZvciBEeW5hbWljRHJvcGRvd25CdWlsZGVyXG4gICAgICAgIGNvbnN0IGRyb3Bkb3duQ29uZmlnID0ge1xuICAgICAgICAgICAgYXBpVXJsOiBhcGlVcmwsXG4gICAgICAgICAgICBhcGlQYXJhbXM6IGFwaVBhcmFtcyxcbiAgICAgICAgICAgIHBsYWNlaG9sZGVyOiBjb25maWcucGxhY2Vob2xkZXIgfHwgdGhpcy5nZXRQbGFjZWhvbGRlckJ5VHlwZShjb25maWcudHlwZSksXG4gICAgICAgICAgICAvLyBDdXN0b20gcmVzcG9uc2UgaGFuZGxlciBmb3IgZXh0ZW5zaW9uLXNwZWNpZmljIHByb2Nlc3NpbmdcbiAgICAgICAgICAgIG9uUmVzcG9uc2U6IChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgICAgIHJldHVybiB0aGlzLnByb2Nlc3NFeHRlbnNpb25SZXNwb25zZShyZXNwb25zZSwgY29uZmlnKTtcbiAgICAgICAgICAgIH0sXG5cbiAgICAgICAgICAgIG9uQ2hhbmdlOiAodmFsdWUsIHRleHQsICRjaG9pY2UpID0+IHtcbiAgICAgICAgICAgICAgICB0aGlzLmhhbmRsZVNlbGVjdGlvbkNoYW5nZShmaWVsZElkLCB2YWx1ZSwgdGV4dCwgJGNob2ljZSwgY29uZmlnKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfTtcbiAgICAgICAgXG4gICAgICAgIC8vIFBhc3MgdGhlIG9yaWdpbmFsIGRhdGEgb2JqZWN0IGRpcmVjdGx5IHRvIER5bmFtaWNEcm9wZG93bkJ1aWxkZXJcbiAgICAgICAgLy8gVGhpcyBlbnN1cmVzIHByb3BlciBoYW5kbGluZyBvZiBleGlzdGluZyB2YWx1ZXMgYW5kIHRoZWlyIHJlcHJlc2VudGF0aW9uc1xuICAgICAgICBjb25zdCBkcm9wZG93bkRhdGEgPSBvcHRpb25zLmRhdGEgfHwge307XG4gICAgICAgIFxuICAgICAgICAvLyBPdmVycmlkZSB0ZW1wbGF0ZSBmb3IgcHJvcGVyIEhUTUwgcmVuZGVyaW5nXG4gICAgICAgIGRyb3Bkb3duQ29uZmlnLnRlbXBsYXRlcyA9IHtcbiAgICAgICAgICAgIG1lbnU6IHRoaXMuY3VzdG9tRHJvcGRvd25NZW51XG4gICAgICAgIH07XG4gICAgICAgIFxuICAgICAgICAvLyBBZGQgZGVmYXVsdCBjbGFzc2VzIGZvciBleHRlbnNpb24gZHJvcGRvd25zXG4gICAgICAgIGRyb3Bkb3duQ29uZmlnLmFkZGl0aW9uYWxDbGFzc2VzID0gWydzZWFyY2gnLCAuLi4oY29uZmlnLmFkZGl0aW9uYWxDbGFzc2VzIHx8IFtdKV07XG4gICAgICAgIFxuICAgICAgICBEeW5hbWljRHJvcGRvd25CdWlsZGVyLmJ1aWxkRHJvcGRvd24oZmllbGRJZCwgZHJvcGRvd25EYXRhLCBkcm9wZG93bkNvbmZpZyk7XG4gICAgICAgIFxuICAgICAgICAvLyBDcmVhdGUgaW5zdGFuY2VcbiAgICAgICAgY29uc3QgaW5zdGFuY2UgPSB7XG4gICAgICAgICAgICBmaWVsZElkLFxuICAgICAgICAgICAgY29uZmlnLFxuICAgICAgICAgICAgY3VycmVudFZhbHVlLFxuICAgICAgICAgICAgY3VycmVudFRleHQsXG4gICAgICAgICAgICAkaGlkZGVuSW5wdXRcbiAgICAgICAgfTtcbiAgICAgICAgXG4gICAgICAgIC8vIFN0b3JlIGluc3RhbmNlXG4gICAgICAgIHRoaXMuaW5zdGFuY2VzLnNldChmaWVsZElkLCBpbnN0YW5jZSk7XG4gICAgICAgIFxuICAgICAgICByZXR1cm4gaW5zdGFuY2U7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBEZXRlY3QgaW5pdGlhbCB0ZXh0IGZyb20gZGF0YSBvYmplY3Qgb3IgZHJvcGRvd25cbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEXG4gICAgICogQHBhcmFtIHtvYmplY3R9IGRhdGEgLSBEYXRhIG9iamVjdCB3aXRoIHJlcHJlc2VudCBmaWVsZHNcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfG51bGx9IEluaXRpYWwgdGV4dFxuICAgICAqL1xuICAgIGRldGVjdEluaXRpYWxUZXh0KGZpZWxkSWQsIGRhdGEpIHtcbiAgICAgICAgaWYgKGRhdGEgJiYgZGF0YVtgJHtmaWVsZElkfV9yZXByZXNlbnRgXSkge1xuICAgICAgICAgICAgcmV0dXJuIGRhdGFbYCR7ZmllbGRJZH1fcmVwcmVzZW50YF07XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIFRyeSB0byBnZXQgZnJvbSBleGlzdGluZyBkcm9wZG93biB0ZXh0XG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoYCMke2ZpZWxkSWR9LWRyb3Bkb3duYCk7XG4gICAgICAgIGlmICgkZHJvcGRvd24ubGVuZ3RoKSB7XG4gICAgICAgICAgICBjb25zdCAkdGV4dCA9ICRkcm9wZG93bi5maW5kKCcudGV4dDpub3QoLmRlZmF1bHQpJyk7XG4gICAgICAgICAgICBpZiAoJHRleHQubGVuZ3RoICYmICR0ZXh0LnRleHQoKS50cmltKCkpIHtcbiAgICAgICAgICAgICAgICByZXR1cm4gJHRleHQuaHRtbCgpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICByZXR1cm4gbnVsbDtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEdldCBhcHByb3ByaWF0ZSBwbGFjZWhvbGRlciB0ZXh0IGJ5IGV4dGVuc2lvbiB0eXBlXG4gICAgICogXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgLSBFeHRlbnNpb24gdHlwZVxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFBsYWNlaG9sZGVyIHRleHRcbiAgICAgKi9cbiAgICBnZXRQbGFjZWhvbGRlckJ5VHlwZSh0eXBlKSB7XG4gICAgICAgIHN3aXRjaCAodHlwZSkge1xuICAgICAgICAgICAgY2FzZSAncm91dGluZyc6XG4gICAgICAgICAgICAgICAgcmV0dXJuIGdsb2JhbFRyYW5zbGF0ZS5leF9TZWxlY3RFeHRlbnNpb247XG4gICAgICAgICAgICBjYXNlICdpbnRlcm5hbCc6XG4gICAgICAgICAgICAgICAgcmV0dXJuIGdsb2JhbFRyYW5zbGF0ZS5leF9TZWxlY3RJbnRlcm5hbEV4dGVuc2lvbjtcbiAgICAgICAgICAgIGNhc2UgJ3F1ZXVlJzpcbiAgICAgICAgICAgICAgICByZXR1cm4gZ2xvYmFsVHJhbnNsYXRlLmV4X1NlbGVjdFF1ZXVlRXh0ZW5zaW9uO1xuICAgICAgICAgICAgZGVmYXVsdDpcbiAgICAgICAgICAgICAgICByZXR1cm4gZ2xvYmFsVHJhbnNsYXRlLmV4X1NlbGVjdEV4dGVuc2lvbjtcbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogUHJvY2VzcyBBUEkgcmVzcG9uc2UgZm9yIGV4dGVuc2lvbi1zcGVjaWZpYyBmb3JtYXR0aW5nXG4gICAgICogXG4gICAgICogQHBhcmFtIHtvYmplY3R9IHJlc3BvbnNlIC0gQVBJIHJlc3BvbnNlXG4gICAgICogQHBhcmFtIHtvYmplY3R9IGNvbmZpZyAtIENvbmZpZ3VyYXRpb25cbiAgICAgKiBAcmV0dXJucyB7b2JqZWN0fSBQcm9jZXNzZWQgcmVzcG9uc2VcbiAgICAgKi9cbiAgICBwcm9jZXNzRXh0ZW5zaW9uUmVzcG9uc2UocmVzcG9uc2UsIGNvbmZpZykge1xuICAgICAgICBpZiAoKHJlc3BvbnNlLnJlc3VsdCB8fCByZXNwb25zZS5zdWNjZXNzKSAmJiByZXNwb25zZS5kYXRhICYmIEFycmF5LmlzQXJyYXkocmVzcG9uc2UuZGF0YSkpIHtcbiAgICAgICAgICAgIGNvbnN0IHByb2Nlc3NlZFJlc3VsdHMgPSByZXNwb25zZS5kYXRhLm1hcChpdGVtID0+IHtcbiAgICAgICAgICAgICAgICBsZXQgZGlzcGxheVRleHQgPSBpdGVtLnJlcHJlc2VudCB8fCBpdGVtLm5hbWUgfHwgaXRlbS50ZXh0IHx8IGl0ZW0udmFsdWU7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gQXBwbHkgSFRNTCBzYW5pdGl6YXRpb24gZm9yIGV4dGVuc2lvbiBjb250ZW50IHdpdGggaWNvbnNcbiAgICAgICAgICAgICAgICBpZiAoZGlzcGxheVRleHQgJiYgdHlwZW9mIFNlY3VyaXR5VXRpbHMgIT09ICd1bmRlZmluZWQnKSB7XG4gICAgICAgICAgICAgICAgICAgIGRpc3BsYXlUZXh0ID0gU2VjdXJpdHlVdGlscy5zYW5pdGl6ZUV4dGVuc2lvbnNBcGlDb250ZW50KGRpc3BsYXlUZXh0KTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgICAgICAgICAgdmFsdWU6IGl0ZW0udmFsdWUgfHwgaXRlbS5pZCxcbiAgICAgICAgICAgICAgICAgICAgdGV4dDogZGlzcGxheVRleHQsXG4gICAgICAgICAgICAgICAgICAgIG5hbWU6IGRpc3BsYXlUZXh0LFxuICAgICAgICAgICAgICAgICAgICB0eXBlOiBpdGVtLnR5cGUgfHwgJycsXG4gICAgICAgICAgICAgICAgICAgIHR5cGVMb2NhbGl6ZWQ6IGl0ZW0udHlwZUxvY2FsaXplZCB8fCAnJyxcbiAgICAgICAgICAgICAgICAgICAgZGlzYWJsZWQ6IGl0ZW0uZGlzYWJsZWQgfHwgZmFsc2VcbiAgICAgICAgICAgICAgICB9O1xuICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgICAgICAgICByZXN1bHRzOiBwcm9jZXNzZWRSZXN1bHRzXG4gICAgICAgICAgICB9O1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICByZXR1cm4geyBcbiAgICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLCBcbiAgICAgICAgICAgIHJlc3VsdHM6IFtdIFxuICAgICAgICB9O1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogSGFuZGxlIGRyb3Bkb3duIHNlbGVjdGlvbiBjaGFuZ2VcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHZhbHVlIC0gU2VsZWN0ZWQgdmFsdWVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFNlbGVjdGVkIHRleHRcbiAgICAgKiBAcGFyYW0ge2pRdWVyeX0gJGNob2ljZSAtIFNlbGVjdGVkIGNob2ljZSBlbGVtZW50XG4gICAgICogQHBhcmFtIHtvYmplY3R9IGNvbmZpZyAtIENvbmZpZ3VyYXRpb25cbiAgICAgKi9cbiAgICBoYW5kbGVTZWxlY3Rpb25DaGFuZ2UoZmllbGRJZCwgdmFsdWUsIHRleHQsICRjaG9pY2UsIGNvbmZpZykge1xuICAgICAgICBjb25zdCBpbnN0YW5jZSA9IHRoaXMuaW5zdGFuY2VzLmdldChmaWVsZElkKTtcbiAgICAgICAgaWYgKCFpbnN0YW5jZSkgcmV0dXJuO1xuICAgICAgICBcbiAgICAgICAgLy8gVXBkYXRlIGluc3RhbmNlIHN0YXRlXG4gICAgICAgIGluc3RhbmNlLmN1cnJlbnRWYWx1ZSA9IHZhbHVlO1xuICAgICAgICBpbnN0YW5jZS5jdXJyZW50VGV4dCA9IHRleHQ7XG4gICAgICAgIFxuICAgICAgICAvLyBDUklUSUNBTDogVXBkYXRlIGhpZGRlbiBpbnB1dCBmaWVsZCB0byBtYWludGFpbiBzeW5jaHJvbml6YXRpb25cbiAgICAgICAgY29uc3QgJGhpZGRlbklucHV0ID0gJChgIyR7ZmllbGRJZH1gKTtcbiAgICAgICAgaWYgKCRoaWRkZW5JbnB1dC5sZW5ndGgpIHtcbiAgICAgICAgICAgICRoaWRkZW5JbnB1dC52YWwodmFsdWUpO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBDYWxsIGN1c3RvbSBvbkNoYW5nZSBpZiBwcm92aWRlZFxuICAgICAgICBpZiAodHlwZW9mIGNvbmZpZy5vbkNoYW5nZSA9PT0gJ2Z1bmN0aW9uJykge1xuICAgICAgICAgICAgY29uZmlnLm9uQ2hhbmdlKHZhbHVlLCB0ZXh0LCAkY2hvaWNlKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gTm90aWZ5IGZvcm0gb2YgY2hhbmdlc1xuICAgICAgICBpZiAodHlwZW9mIEZvcm0gIT09ICd1bmRlZmluZWQnICYmIEZvcm0uZGF0YUNoYW5nZWQpIHtcbiAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogQ3VzdG9tIGRyb3Bkb3duIG1lbnUgdGVtcGxhdGUgd2l0aCBjYXRlZ29yaWVzIHN1cHBvcnRcbiAgICAgKiBTeW5jaHJvbml6ZWQgd2l0aCBFeHRlbnNpb25zQVBJLmN1c3RvbURyb3Bkb3duTWVudSBsb2dpYyBmb3IgY29tcGF0aWJpbGl0eVxuICAgICAqIFxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSByZXNwb25zZSAtIFJlc3BvbnNlIGZyb20gQVBJXG4gICAgICogQHBhcmFtIHtvYmplY3R9IGZpZWxkcyAtIEZpZWxkIGNvbmZpZ3VyYXRpb25cbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBIVE1MIGZvciBkcm9wZG93biBtZW51XG4gICAgICovXG4gICAgY3VzdG9tRHJvcGRvd25NZW51KHJlc3BvbnNlLCBmaWVsZHMpIHtcbiAgICAgICAgY29uc3QgdmFsdWVzID0gcmVzcG9uc2VbZmllbGRzLnZhbHVlc10gfHwgW107XG4gICAgICAgIGxldCBodG1sID0gJyc7XG4gICAgICAgIGxldCBvbGRUeXBlID0gJyc7XG4gICAgICAgIFxuICAgICAgICAvLyBVc2UgJC5lYWNoIGZvciBjb21wYXRpYmlsaXR5IHdpdGggb3JpZ2luYWwgRXh0ZW5zaW9uc0FQSS5jdXN0b21Ecm9wZG93bk1lbnVcbiAgICAgICAgJC5lYWNoKHZhbHVlcywgKGluZGV4LCBvcHRpb24pID0+IHtcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gb3B0aW9uW2ZpZWxkcy52YWx1ZV0gfHwgJyc7XG4gICAgICAgICAgICBjb25zdCB0ZXh0ID0gb3B0aW9uW2ZpZWxkcy50ZXh0XSB8fCBvcHRpb25bZmllbGRzLm5hbWVdIHx8ICcnO1xuICAgICAgICAgICAgY29uc3QgdHlwZSA9IG9wdGlvbi50eXBlIHx8ICcnO1xuICAgICAgICAgICAgY29uc3QgdHlwZUxvY2FsaXplZCA9IG9wdGlvbi50eXBlTG9jYWxpemVkIHx8ICcnO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBBZGQgY2F0ZWdvcnkgaGVhZGVyIGlmIHR5cGUgY2hhbmdlZCAtIGV4YWN0IHNhbWUgbG9naWMgYXMgRXh0ZW5zaW9uc0FQSS5jdXN0b21Ecm9wZG93bk1lbnVcbiAgICAgICAgICAgIGlmICh0eXBlICE9PSBvbGRUeXBlKSB7XG4gICAgICAgICAgICAgICAgb2xkVHlwZSA9IHR5cGU7XG4gICAgICAgICAgICAgICAgaHRtbCArPSAnPGRpdiBjbGFzcz1cImRpdmlkZXJcIj48L2Rpdj4nO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gJ1xcdDxkaXYgY2xhc3M9XCJoZWFkZXJcIj4nO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gJ1xcdDxpIGNsYXNzPVwidGFncyBpY29uXCI+PC9pPic7XG4gICAgICAgICAgICAgICAgaHRtbCArPSB0eXBlTG9jYWxpemVkO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gJzwvZGl2Pic7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIEZvciBGb21hbnRpYyBVSSB0byB3b3JrIGNvcnJlY3RseSB3aXRoIEhUTUwgY29udGVudCwgZGF0YS10ZXh0IHNob3VsZCBjb250YWluIHRoZSBIVE1MXG4gICAgICAgICAgICAvLyB0aGF0IHdpbGwgYmUgZGlzcGxheWVkIHdoZW4gdGhlIGl0ZW0gaXMgc2VsZWN0ZWQuIFRleHQgaXMgYWxyZWFkeSBzYW5pdGl6ZWQgaW4gcHJvY2Vzc0V4dGVuc2lvblJlc3BvbnNlLlxuICAgICAgICAgICAgY29uc3QgbWF5YmVUZXh0ID0gdGV4dCA/IGBkYXRhLXRleHQ9XCIke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbCh0ZXh0KX1cImAgOiAnJztcbiAgICAgICAgICAgIGNvbnN0IG1heWJlRGlzYWJsZWQgPSBvcHRpb24uZGlzYWJsZWQgPyAnZGlzYWJsZWQgJyA6ICcnO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICBodG1sICs9IGA8ZGl2IGNsYXNzPVwiJHttYXliZURpc2FibGVkfWl0ZW1cIiBkYXRhLXZhbHVlPVwiJHtFeHRlbnNpb25TZWxlY3Rvci5lc2NhcGVIdG1sKHZhbHVlKX1cIiR7bWF5YmVUZXh0fT5gO1xuICAgICAgICAgICAgaHRtbCArPSB0ZXh0OyAvLyBUZXh0IGlzIGFscmVhZHkgc2FuaXRpemVkIGluIHByb2Nlc3NFeHRlbnNpb25SZXNwb25zZVxuICAgICAgICAgICAgaHRtbCArPSAnPC9kaXY+JztcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICByZXR1cm4gaHRtbDtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFNldCB2YWx1ZSBwcm9ncmFtbWF0aWNhbGx5IHdpdGggb3B0aW9uYWwgdGV4dFxuICAgICAqIFY1LjA6IEVuaGFuY2VkIHRvIHN1cHBvcnQgc2V0dGluZyBib3RoIHZhbHVlIGFuZCBkaXNwbGF5IHRleHRcbiAgICAgKlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBmaWVsZElkIC0gRmllbGQgSURcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdmFsdWUgLSBWYWx1ZSB0byBzZXRcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIERpc3BsYXkgdGV4dCAob3B0aW9uYWwsIGlmIHByb3ZpZGVkIHdpbGwgdXBkYXRlIGRpc3BsYXkpXG4gICAgICovXG4gICAgc2V0VmFsdWUoZmllbGRJZCwgdmFsdWUsIHRleHQgPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGluc3RhbmNlID0gdGhpcy5pbnN0YW5jZXMuZ2V0KGZpZWxkSWQpO1xuICAgICAgICBpZiAoIWluc3RhbmNlKSB7XG4gICAgICAgICAgICBjb25zb2xlLndhcm4oYEV4dGVuc2lvblNlbGVjdG9yOiBJbnN0YW5jZSBub3QgZm91bmQgZm9yIGZpZWxkOiAke2ZpZWxkSWR9YCk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAvLyBVcGRhdGUgaGlkZGVuIGlucHV0IHZhbHVlXG4gICAgICAgIGNvbnN0ICRoaWRkZW5JbnB1dCA9ICQoYCMke2ZpZWxkSWR9YCk7XG4gICAgICAgIGlmICgkaGlkZGVuSW5wdXQubGVuZ3RoKSB7XG4gICAgICAgICAgICAkaGlkZGVuSW5wdXQudmFsKHZhbHVlKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFVwZGF0ZSBkcm9wZG93biBkaXNwbGF5XG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoYCMke2ZpZWxkSWR9LWRyb3Bkb3duYCk7XG4gICAgICAgIGlmICgkZHJvcGRvd24ubGVuZ3RoKSB7XG4gICAgICAgICAgICAvLyBIYW5kbGUgZW1wdHkgdmFsdWUgc3BlY2lhbGx5XG4gICAgICAgICAgICBpZiAodmFsdWUgPT09ICcnIHx8IHZhbHVlID09PSBudWxsKSB7XG4gICAgICAgICAgICAgICAgLy8gQ2xlYXIgdGhlIGRyb3Bkb3duXG4gICAgICAgICAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKCdjbGVhcicpO1xuICAgICAgICAgICAgICAgIGNvbnN0ICR0ZXh0RWxlbWVudCA9ICRkcm9wZG93bi5maW5kKCcudGV4dCcpO1xuICAgICAgICAgICAgICAgIGlmICgkdGV4dEVsZW1lbnQubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIEFkZCBkZWZhdWx0IGNsYXNzIGZvciBwbGFjZWhvbGRlciBzdHlsZVxuICAgICAgICAgICAgICAgICAgICAkdGV4dEVsZW1lbnQuYWRkQ2xhc3MoJ2RlZmF1bHQnKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICAvLyBJZiB0ZXh0IGlzIHByb3ZpZGVkLCB1cGRhdGUgYm90aCB2YWx1ZSBhbmQgdGV4dFxuICAgICAgICAgICAgZWxzZSBpZiAodGV4dCAhPT0gbnVsbCAmJiB0ZXh0ICE9PSAnJykge1xuICAgICAgICAgICAgICAgIC8vIENyZWF0ZSB0ZW1wb3JhcnkgbWVudSBpdGVtIHdpdGggdGhlIG5ldyB0ZXh0IGlmIGl0IGRvZXNuJ3QgZXhpc3RcbiAgICAgICAgICAgICAgICBjb25zdCAkbWVudSA9ICRkcm9wZG93bi5maW5kKCcubWVudScpO1xuICAgICAgICAgICAgICAgIGNvbnN0IGV4aXN0aW5nSXRlbSA9ICRtZW51LmZpbmQoYC5pdGVtW2RhdGEtdmFsdWU9XCIke3ZhbHVlfVwiXWApO1xuXG4gICAgICAgICAgICAgICAgaWYgKCFleGlzdGluZ0l0ZW0ubGVuZ3RoICYmIHZhbHVlICE9PSAnJykge1xuICAgICAgICAgICAgICAgICAgICAvLyBBZGQgdGVtcG9yYXJ5IGl0ZW0gZm9yIG1vYmlsZSBudW1iZXIgb3Igb3RoZXIgZHluYW1pYyB2YWx1ZXNcbiAgICAgICAgICAgICAgICAgICAgY29uc3Qgc2FmZVZhbHVlID0gdGhpcy5lc2NhcGVIdG1sKHZhbHVlKTtcbiAgICAgICAgICAgICAgICAgICAgY29uc3Qgc2FmZVRleHQgPSB0eXBlb2YgU2VjdXJpdHlVdGlscyAhPT0gJ3VuZGVmaW5lZCdcbiAgICAgICAgICAgICAgICAgICAgICAgID8gU2VjdXJpdHlVdGlscy5zYW5pdGl6ZUV4dGVuc2lvbnNBcGlDb250ZW50KHRleHQpXG4gICAgICAgICAgICAgICAgICAgICAgICA6IHRleHQ7XG4gICAgICAgICAgICAgICAgICAgICRtZW51LmFwcGVuZChgPGRpdiBjbGFzcz1cIml0ZW1cIiBkYXRhLXZhbHVlPVwiJHtzYWZlVmFsdWV9XCIgZGF0YS10ZXh0PVwiJHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoc2FmZVRleHQpfVwiPiR7c2FmZVRleHR9PC9kaXY+YCk7XG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgLy8gU2V0IHNlbGVjdGVkIHZhbHVlIGluIGRyb3Bkb3duXG4gICAgICAgICAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKCdzZXQgc2VsZWN0ZWQnLCB2YWx1ZSk7XG5cbiAgICAgICAgICAgICAgICAvLyBGb3JjZSB0ZXh0IHVwZGF0ZSBpZiBTZW1hbnRpYyBVSSBkaWRuJ3QgcGljayBpdCB1cFxuICAgICAgICAgICAgICAgIGNvbnN0ICR0ZXh0RWxlbWVudCA9ICRkcm9wZG93bi5maW5kKCcudGV4dCcpO1xuICAgICAgICAgICAgICAgIGlmICgkdGV4dEVsZW1lbnQubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgICAgICR0ZXh0RWxlbWVudC5odG1sKFNlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnModGV4dCkpO1xuICAgICAgICAgICAgICAgICAgICAvLyBSZW1vdmUgZGVmYXVsdCBjbGFzcyB0byBzaG93IHRleHQgYXMgc2VsZWN0ZWQsIG5vdCBwbGFjZWhvbGRlclxuICAgICAgICAgICAgICAgICAgICAkdGV4dEVsZW1lbnQucmVtb3ZlQ2xhc3MoJ2RlZmF1bHQnKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIC8vIEp1c3Qgc2V0IHRoZSB2YWx1ZSwgbGV0IGRyb3Bkb3duIGhhbmRsZSB0ZXh0XG4gICAgICAgICAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKCdzZXQgc2VsZWN0ZWQnLCB2YWx1ZSk7XG4gICAgICAgICAgICAgICAgLy8gUmVtb3ZlIGRlZmF1bHQgY2xhc3MgaWYgdmFsdWUgaXMgc2V0XG4gICAgICAgICAgICAgICAgY29uc3QgJHRleHRFbGVtZW50ID0gJGRyb3Bkb3duLmZpbmQoJy50ZXh0Jyk7XG4gICAgICAgICAgICAgICAgaWYgKCR0ZXh0RWxlbWVudC5sZW5ndGgpIHtcbiAgICAgICAgICAgICAgICAgICAgJHRleHRFbGVtZW50LnJlbW92ZUNsYXNzKCdkZWZhdWx0Jyk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICB9XG5cbiAgICAgICAgLy8gVXBkYXRlIGluc3RhbmNlIHN0YXRlXG4gICAgICAgIGluc3RhbmNlLmN1cnJlbnRWYWx1ZSA9IHZhbHVlO1xuICAgICAgICBpbnN0YW5jZS5jdXJyZW50VGV4dCA9IHRleHQgfHwgJyc7XG5cbiAgICAgICAgLy8gVHJpZ2dlciBjaGFuZ2UgZXZlbnQgZm9yIGZvcm0gcHJvY2Vzc2luZ1xuICAgICAgICAkaGlkZGVuSW5wdXQudHJpZ2dlcignY2hhbmdlJyk7XG5cbiAgICAgICAgLy8gTm90aWZ5IGZvcm0gb2YgY2hhbmdlc1xuICAgICAgICBpZiAodHlwZW9mIEZvcm0gIT09ICd1bmRlZmluZWQnICYmIEZvcm0uZGF0YUNoYW5nZWQpIHtcbiAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTZXQgZGlzcGxheSB0ZXh0IHdpdGhvdXQgY2hhbmdpbmcgdmFsdWVcbiAgICAgKiBWNS4wOiBOZXcgbWV0aG9kIGZvciB1cGRhdGluZyBkaXNwbGF5IHRleHQgb25seVxuICAgICAqXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGZpZWxkSWQgLSBGaWVsZCBJRFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gRGlzcGxheSB0ZXh0IHRvIHNldFxuICAgICAqL1xuICAgIHNldFRleHQoZmllbGRJZCwgdGV4dCkge1xuICAgICAgICBjb25zdCBpbnN0YW5jZSA9IHRoaXMuaW5zdGFuY2VzLmdldChmaWVsZElkKTtcbiAgICAgICAgaWYgKCFpbnN0YW5jZSkge1xuICAgICAgICAgICAgY29uc29sZS53YXJuKGBFeHRlbnNpb25TZWxlY3RvcjogSW5zdGFuY2Ugbm90IGZvdW5kIGZvciBmaWVsZDogJHtmaWVsZElkfWApO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgJGRyb3Bkb3duID0gJChgIyR7ZmllbGRJZH0tZHJvcGRvd25gKTtcbiAgICAgICAgaWYgKCRkcm9wZG93bi5sZW5ndGgpIHtcbiAgICAgICAgICAgIGNvbnN0ICR0ZXh0RWxlbWVudCA9ICRkcm9wZG93bi5maW5kKCcudGV4dCcpO1xuICAgICAgICAgICAgaWYgKCR0ZXh0RWxlbWVudC5sZW5ndGgpIHtcbiAgICAgICAgICAgICAgICAvLyBTYW5pdGl6ZSB0ZXh0IGJlZm9yZSBzZXR0aW5nXG4gICAgICAgICAgICAgICAgY29uc3Qgc2FmZVRleHQgPSB0eXBlb2YgU2VjdXJpdHlVdGlscyAhPT0gJ3VuZGVmaW5lZCdcbiAgICAgICAgICAgICAgICAgICAgPyBTZWN1cml0eVV0aWxzLnNhbml0aXplRXh0ZW5zaW9uc0FwaUNvbnRlbnQodGV4dClcbiAgICAgICAgICAgICAgICAgICAgOiB0ZXh0O1xuICAgICAgICAgICAgICAgICR0ZXh0RWxlbWVudC5odG1sKHNhZmVUZXh0KTtcbiAgICAgICAgICAgICAgICAvLyBSZW1vdmUgZGVmYXVsdCBjbGFzcyB0byBzaG93IHRleHQgYXMgc2VsZWN0ZWQsIG5vdCBwbGFjZWhvbGRlclxuICAgICAgICAgICAgICAgICR0ZXh0RWxlbWVudC5yZW1vdmVDbGFzcygnZGVmYXVsdCcpO1xuICAgICAgICAgICAgICAgIGluc3RhbmNlLmN1cnJlbnRUZXh0ID0gdGV4dDtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogR2V0IGN1cnJlbnQgdmFsdWVcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEXG4gICAgICogQHJldHVybnMge3N0cmluZ3xudWxsfSBDdXJyZW50IHZhbHVlXG4gICAgICovXG4gICAgZ2V0VmFsdWUoZmllbGRJZCkge1xuICAgICAgICBjb25zdCBpbnN0YW5jZSA9IHRoaXMuaW5zdGFuY2VzLmdldChmaWVsZElkKTtcbiAgICAgICAgcmV0dXJuIGluc3RhbmNlID8gaW5zdGFuY2UuY3VycmVudFZhbHVlIDogbnVsbDtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIENsZWFyIGRyb3Bkb3duIHNlbGVjdGlvblxuICAgICAqXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGZpZWxkSWQgLSBGaWVsZCBJRFxuICAgICAqL1xuICAgIGNsZWFyKGZpZWxkSWQpIHtcbiAgICAgICAgY29uc3QgaW5zdGFuY2UgPSB0aGlzLmluc3RhbmNlcy5nZXQoZmllbGRJZCk7XG4gICAgICAgIGlmIChpbnN0YW5jZSkge1xuICAgICAgICAgICAgLy8gVXNlIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIgdG8gY2xlYXJcbiAgICAgICAgICAgIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIuY2xlYXIoZmllbGRJZCk7XG5cbiAgICAgICAgICAgIC8vIEFkZCBkZWZhdWx0IGNsYXNzIHRvIHNob3cgcGxhY2Vob2xkZXIgc3R5bGVcbiAgICAgICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoYCMke2ZpZWxkSWR9LWRyb3Bkb3duYCk7XG4gICAgICAgICAgICBpZiAoJGRyb3Bkb3duLmxlbmd0aCkge1xuICAgICAgICAgICAgICAgIGNvbnN0ICR0ZXh0RWxlbWVudCA9ICRkcm9wZG93bi5maW5kKCcudGV4dCcpO1xuICAgICAgICAgICAgICAgIGlmICgkdGV4dEVsZW1lbnQubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgICAgICR0ZXh0RWxlbWVudC5hZGRDbGFzcygnZGVmYXVsdCcpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gVXBkYXRlIGluc3RhbmNlIHN0YXRlXG4gICAgICAgICAgICBpbnN0YW5jZS5jdXJyZW50VmFsdWUgPSBudWxsO1xuICAgICAgICAgICAgaW5zdGFuY2UuY3VycmVudFRleHQgPSBudWxsO1xuICAgICAgICB9XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBSZWZyZXNoIGRyb3Bkb3duIGRhdGFcbiAgICAgKlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBmaWVsZElkIC0gRmllbGQgSURcbiAgICAgKi9cbiAgICByZWZyZXNoKGZpZWxkSWQpIHtcbiAgICAgICAgY29uc3QgJGRyb3Bkb3duID0gJChgIyR7ZmllbGRJZH0tZHJvcGRvd25gKTtcbiAgICAgICAgaWYgKCRkcm9wZG93bi5sZW5ndGgpIHtcbiAgICAgICAgICAgIC8vIENoZWNrIGlmIGRyb3Bkb3duIGlzIHN0aWxsIGF0dGFjaGVkIHRvIERPTSBiZWZvcmUgcmVmcmVzaGluZ1xuICAgICAgICAgICAgaWYgKCQuY29udGFpbnMoZG9jdW1lbnQsICRkcm9wZG93blswXSkpIHtcbiAgICAgICAgICAgICAgICAvLyBUZW1wb3JhcmlseSBkaXNhYmxlIGFuaW1hdGlvbnMgdG8gcHJldmVudCBET00gZXJyb3JzXG4gICAgICAgICAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKCdoaWRlJyk7XG4gICAgICAgICAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKHtcbiAgICAgICAgICAgICAgICAgICAgc2lsZW50OiB0cnVlXG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKCdyZWZyZXNoJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIENsZWFyIGNhY2hlIGZvciBleHRlbnNpb25zIEFQSVxuICAgICAqIENhbGwgdGhpcyBhZnRlciBleHRlbnNpb24gb3BlcmF0aW9ucyAoYWRkL2VkaXQvZGVsZXRlKVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIC0gT3B0aW9uYWw6IHNwZWNpZmljIHR5cGUgdG8gY2xlYXIgKCdyb3V0aW5nJywgJ2ludGVybmFsJywgZXRjLilcbiAgICAgKi9cbiAgICBjbGVhckNhY2hlKHR5cGUgPSBudWxsKSB7XG4gICAgICAgIGlmICh0eXBlKSB7XG4gICAgICAgICAgICAvLyBDbGVhciBjYWNoZSBmb3Igc3BlY2lmaWMgdHlwZVxuICAgICAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5jbGVhckNhY2hlRm9yKCcvcGJ4Y29yZS9hcGkvdjMvZXh0ZW5zaW9uczpnZXRGb3JTZWxlY3QnLCB7IHR5cGUgfSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAvLyBDbGVhciBhbGwgZXh0ZW5zaW9ucyBjYWNoZVxuICAgICAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5jbGVhckNhY2hlRm9yKCcvcGJ4Y29yZS9hcGkvdjMvZXh0ZW5zaW9uczpnZXRGb3JTZWxlY3QnKTtcbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogUmVmcmVzaCBhbGwgZXh0ZW5zaW9uIGRyb3Bkb3ducyBvbiB0aGUgcGFnZVxuICAgICAqIFRoaXMgd2lsbCBmb3JjZSB0aGVtIHRvIHJlbG9hZCBkYXRhIGZyb20gc2VydmVyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgLSBPcHRpb25hbDogc3BlY2lmaWMgdHlwZSB0byByZWZyZXNoICgncm91dGluZycsICdpbnRlcm5hbCcsIGV0Yy4pXG4gICAgICovXG4gICAgcmVmcmVzaEFsbCh0eXBlID0gbnVsbCkge1xuICAgICAgICAvLyBDbGVhciBjYWNoZSBmaXJzdFxuICAgICAgICB0aGlzLmNsZWFyQ2FjaGUodHlwZSk7XG5cbiAgICAgICAgLy8gUmVmcmVzaCBlYWNoIGFjdGl2ZSBpbnN0YW5jZVxuICAgICAgICB0aGlzLmluc3RhbmNlcy5mb3JFYWNoKChpbnN0YW5jZSwgZmllbGRJZCkgPT4ge1xuICAgICAgICAgICAgaWYgKCF0eXBlIHx8IGluc3RhbmNlLmNvbmZpZy50eXBlID09PSB0eXBlKSB7XG4gICAgICAgICAgICAgICAgLy8gQ2xlYXIgZHJvcGRvd24gYW5kIHJlbG9hZFxuICAgICAgICAgICAgICAgIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIuY2xlYXIoZmllbGRJZCk7XG5cbiAgICAgICAgICAgICAgICAvLyBTYWZlbHkgcmVmcmVzaCBkcm9wZG93blxuICAgICAgICAgICAgICAgIHRoaXMucmVmcmVzaChmaWVsZElkKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBVcGRhdGUgZXh0ZW5zaW9uIGV4Y2x1c2lvbiBsaXN0IGZvciBleGlzdGluZyBpbnN0YW5jZVxuICAgICAqIFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBmaWVsZElkIC0gRmllbGQgSURcbiAgICAgKiBAcGFyYW0ge0FycmF5fSBleGNsdWRlRXh0ZW5zaW9ucyAtIEV4dGVuc2lvbnMgdG8gZXhjbHVkZVxuICAgICAqL1xuICAgIHVwZGF0ZUV4Y2x1c2lvbnMoZmllbGRJZCwgZXhjbHVkZUV4dGVuc2lvbnMgPSBbXSkge1xuICAgICAgICBjb25zdCBpbnN0YW5jZSA9IHRoaXMuaW5zdGFuY2VzLmdldChmaWVsZElkKTtcbiAgICAgICAgaWYgKCFpbnN0YW5jZSkge1xuICAgICAgICAgICAgY29uc29sZS53YXJuKGBFeHRlbnNpb25TZWxlY3RvcjogSW5zdGFuY2Ugbm90IGZvdW5kIGZvciBmaWVsZDogJHtmaWVsZElkfWApO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBVcGRhdGUgY29uZmlndXJhdGlvblxuICAgICAgICBpbnN0YW5jZS5jb25maWcuZXhjbHVkZUV4dGVuc2lvbnMgPSBleGNsdWRlRXh0ZW5zaW9ucztcbiAgICAgICAgXG4gICAgICAgIC8vIENsZWFyIGNhY2hlIGZvciB0aGlzIHNwZWNpZmljIGNvbmZpZ3VyYXRpb25cbiAgICAgICAgY29uc3QgY2FjaGVLZXkgPSB0aGlzLmdlbmVyYXRlQ2FjaGVLZXkoaW5zdGFuY2UuY29uZmlnKTtcbiAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5jbGVhckNhY2hlRm9yKCcvcGJ4Y29yZS9hcGkvdjMvZXh0ZW5zaW9uczpnZXRGb3JTZWxlY3QnLCBjYWNoZUtleSk7XG4gICAgICAgIFxuICAgICAgICAvLyBSZWZyZXNoIGRyb3Bkb3duXG4gICAgICAgIHRoaXMucmVmcmVzaChmaWVsZElkKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEdlbmVyYXRlIGNhY2hlIGtleSBiYXNlZCBvbiBjb25maWd1cmF0aW9uXG4gICAgICogXG4gICAgICogQHBhcmFtIHtvYmplY3R9IGNvbmZpZyAtIEV4dGVuc2lvbiBzZWxlY3RvciBjb25maWd1cmF0aW9uXG4gICAgICogQHJldHVybnMge29iamVjdH0gQ2FjaGUga2V5IHBhcmFtZXRlcnNcbiAgICAgKi9cbiAgICBnZW5lcmF0ZUNhY2hlS2V5KGNvbmZpZykge1xuICAgICAgICBjb25zdCBjYWNoZVBhcmFtcyA9IHt9O1xuICAgICAgICBcbiAgICAgICAgaWYgKGNvbmZpZy50eXBlICYmIGNvbmZpZy50eXBlICE9PSAnYWxsJykge1xuICAgICAgICAgICAgY2FjaGVQYXJhbXMudHlwZSA9IGNvbmZpZy50eXBlO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICBpZiAoY29uZmlnLmV4Y2x1ZGVFeHRlbnNpb25zICYmIGNvbmZpZy5leGNsdWRlRXh0ZW5zaW9ucy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICBjYWNoZVBhcmFtcy5leGNsdWRlID0gY29uZmlnLmV4Y2x1ZGVFeHRlbnNpb25zLmpvaW4oJywnKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGNhY2hlUGFyYW1zO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogRGVzdHJveSBpbnN0YW5jZVxuICAgICAqIFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBmaWVsZElkIC0gRmllbGQgSURcbiAgICAgKi9cbiAgICBkZXN0cm95KGZpZWxkSWQpIHtcbiAgICAgICAgY29uc3QgaW5zdGFuY2UgPSB0aGlzLmluc3RhbmNlcy5nZXQoZmllbGRJZCk7XG4gICAgICAgIGlmIChpbnN0YW5jZSkge1xuICAgICAgICAgICAgLy8gUmVtb3ZlIGZyb20gaW5zdGFuY2VzXG4gICAgICAgICAgICB0aGlzLmluc3RhbmNlcy5kZWxldGUoZmllbGRJZCk7XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEVzY2FwZSBIVE1MIHRvIHByZXZlbnQgWFNTXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIGVzY2FwZVxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IEVzY2FwZWQgdGV4dFxuICAgICAqL1xuICAgIGVzY2FwZUh0bWwodGV4dCkge1xuICAgICAgICByZXR1cm4gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKHRleHQpO1xuICAgIH1cbn07XG5cbi8vIEV4cG9ydCBmb3IgdXNlIGluIG90aGVyIG1vZHVsZXNcbmlmICh0eXBlb2YgbW9kdWxlICE9PSAndW5kZWZpbmVkJyAmJiBtb2R1bGUuZXhwb3J0cykge1xuICAgIG1vZHVsZS5leHBvcnRzID0gRXh0ZW5zaW9uU2VsZWN0b3I7XG59Il19