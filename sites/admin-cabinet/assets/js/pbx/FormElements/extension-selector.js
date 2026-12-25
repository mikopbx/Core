"use strict";

function _typeof(o) { "@babel/helpers - typeof"; return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function (o) { return typeof o; } : function (o) { return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o; }, _typeof(o); }

function _toConsumableArray(r) { var a = _iterableToArray(r); return a === r ? _arrayLikeToArray(r) : a || _unsupportedIterableToArray(r) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }

function _iterableToArray(r) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == e || e === ("undefined" != typeof Symbol && [][Symbol.iterator]) || e === []["@@iterator"])) return r; if (null != e) { for (var t, o = [], a = e.call(r); !(t = a.next()).done;) o.push(t.value); return o; } }

function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }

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
    var div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}; // Export for use in other modules

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ExtensionSelector;
}
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJFeHRlbnNpb25TZWxlY3RvciIsImluc3RhbmNlcyIsIk1hcCIsImRlZmF1bHRzIiwidHlwZSIsImV4Y2x1ZGVFeHRlbnNpb25zIiwiaW5jbHVkZUVtcHR5IiwicGxhY2Vob2xkZXIiLCJhZGRpdGlvbmFsQ2xhc3NlcyIsIm9uQ2hhbmdlIiwib25Mb2FkQ29tcGxldGUiLCJpbml0IiwiZmllbGRJZCIsIm9wdGlvbnMiLCJoYXMiLCJnZXQiLCIkaGlkZGVuSW5wdXQiLCIkIiwibGVuZ3RoIiwiY29uc29sZSIsIndhcm4iLCJjb25maWciLCJjdXJyZW50VmFsdWUiLCJkYXRhIiwidmFsIiwiY3VycmVudFRleHQiLCJkZXRlY3RJbml0aWFsVGV4dCIsImFwaVVybCIsImFwaVBhcmFtcyIsImV4Y2x1ZGUiLCJqb2luIiwiZHJvcGRvd25Db25maWciLCJnZXRQbGFjZWhvbGRlckJ5VHlwZSIsIm9uUmVzcG9uc2UiLCJyZXNwb25zZSIsInByb2Nlc3NFeHRlbnNpb25SZXNwb25zZSIsInZhbHVlIiwidGV4dCIsIiRjaG9pY2UiLCJoYW5kbGVTZWxlY3Rpb25DaGFuZ2UiLCJkcm9wZG93bkRhdGEiLCJ0ZW1wbGF0ZXMiLCJtZW51IiwiY3VzdG9tRHJvcGRvd25NZW51IiwiRHluYW1pY0Ryb3Bkb3duQnVpbGRlciIsImJ1aWxkRHJvcGRvd24iLCJpbnN0YW5jZSIsInNldCIsIiRkcm9wZG93biIsIiR0ZXh0IiwiZmluZCIsInRyaW0iLCJodG1sIiwiZ2xvYmFsVHJhbnNsYXRlIiwiZXhfU2VsZWN0RXh0ZW5zaW9uIiwiZXhfU2VsZWN0SW50ZXJuYWxFeHRlbnNpb24iLCJleF9TZWxlY3RRdWV1ZUV4dGVuc2lvbiIsInJlc3VsdCIsInN1Y2Nlc3MiLCJBcnJheSIsImlzQXJyYXkiLCJwcm9jZXNzZWRSZXN1bHRzIiwibWFwIiwiaXRlbSIsImRpc3BsYXlUZXh0IiwicmVwcmVzZW50IiwibmFtZSIsIlNlY3VyaXR5VXRpbHMiLCJzYW5pdGl6ZUV4dGVuc2lvbnNBcGlDb250ZW50IiwiaWQiLCJ0eXBlTG9jYWxpemVkIiwiZGlzYWJsZWQiLCJyZXN1bHRzIiwiRm9ybSIsImRhdGFDaGFuZ2VkIiwiZmllbGRzIiwidmFsdWVzIiwib2xkVHlwZSIsImVhY2giLCJpbmRleCIsIm9wdGlvbiIsIm1heWJlVGV4dCIsImVzY2FwZUh0bWwiLCJtYXliZURpc2FibGVkIiwic2V0VmFsdWUiLCJkcm9wZG93biIsIiR0ZXh0RWxlbWVudCIsImFkZENsYXNzIiwiJG1lbnUiLCJleGlzdGluZ0l0ZW0iLCJzYWZlVmFsdWUiLCJzYWZlVGV4dCIsImFwcGVuZCIsInNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zIiwicmVtb3ZlQ2xhc3MiLCJ0cmlnZ2VyIiwic2V0VGV4dCIsImdldFZhbHVlIiwiY2xlYXIiLCJyZWZyZXNoIiwiY29udGFpbnMiLCJkb2N1bWVudCIsInNpbGVudCIsImNsZWFyQ2FjaGUiLCJjbGVhckNhY2hlRm9yIiwicmVmcmVzaEFsbCIsImZvckVhY2giLCJ1cGRhdGVFeGNsdXNpb25zIiwiY2FjaGVLZXkiLCJnZW5lcmF0ZUNhY2hlS2V5IiwiY2FjaGVQYXJhbXMiLCJkZXN0cm95IiwiZGl2IiwiY3JlYXRlRWxlbWVudCIsInRleHRDb250ZW50IiwiaW5uZXJIVE1MIiwibW9kdWxlIiwiZXhwb3J0cyJdLCJzb3VyY2VzIjpbIi4uLy4uL3NpdGVzL2FkbWluLWNhYmluZXQvYXNzZXRzL2pzL3NyYy9Gb3JtRWxlbWVudHMvZXh0ZW5zaW9uLXNlbGVjdG9yLmpzIl0sInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDI1IEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCAkLCBnbG9iYWxUcmFuc2xhdGUsIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIsIFNlY3VyaXR5VXRpbHMsIEZvcm0gKi9cblxuLyoqXG4gKiBFeHRlbnNpb25TZWxlY3RvciAtIEV4dGVuc2lvbi1zcGVjaWZpYyB3cmFwcGVyIG92ZXIgRHluYW1pY0Ryb3Bkb3duQnVpbGRlclxuICogXG4gKiBUaGlzIGNvbXBvbmVudCBidWlsZHMgdXBvbiBEeW5hbWljRHJvcGRvd25CdWlsZGVyIHRvIHByb3ZpZGUgZXh0ZW5zaW9uLXNwZWNpZmljIGZlYXR1cmVzOlxuICogLSBTdXBwb3J0IGZvciBleHRlbnNpb24gdHlwZXMvY2F0ZWdvcmllcyAocm91dGluZywgaW50ZXJuYWwsIGFsbCwgZXRjLilcbiAqIC0gUHJvcGVyIEhUTUwgcmVuZGVyaW5nIGZvciBleHRlbnNpb24gbmFtZXMgd2l0aCBpY29uc1xuICogLSBFeHRlbnNpb24gZXhjbHVzaW9uIGZ1bmN0aW9uYWxpdHlcbiAqIC0gT3B0aW1pemVkIGNhY2hpbmcgZm9yIGV4dGVuc2lvbiBkYXRhXG4gKiAtIEZ1bGwtdGV4dCBzZWFyY2ggY2FwYWJpbGl0aWVzXG4gKiBcbiAqIFVzYWdlOlxuICogRXh0ZW5zaW9uU2VsZWN0b3IuaW5pdCgnZXh0ZW5zaW9uJywge1xuICogICAgIHR5cGU6ICdyb3V0aW5nJywgICAgICAgICAgICAgIC8vIEV4dGVuc2lvbiB0eXBlIChyb3V0aW5nL2ludGVybmFsL2FsbClcbiAqICAgICBleGNsdWRlRXh0ZW5zaW9uczogWycxMDEnXSwgICAvLyBFeHRlbnNpb25zIHRvIGV4Y2x1ZGVcbiAqICAgICBpbmNsdWRlRW1wdHk6IHRydWUsICAgICAgICAgICAvLyBJbmNsdWRlIGVtcHR5IG9wdGlvblxuICogICAgIG9uQ2hhbmdlOiAodmFsdWUpID0+IHsgLi4uIH0gIC8vIENoYW5nZSBjYWxsYmFja1xuICogfSk7IFxuICogXG4gKiBAbW9kdWxlIEV4dGVuc2lvblNlbGVjdG9yXG4gKi9cbmNvbnN0IEV4dGVuc2lvblNlbGVjdG9yID0ge1xuICAgIFxuICAgIC8qKlxuICAgICAqIEFjdGl2ZSBzZWxlY3RvciBpbnN0YW5jZXNcbiAgICAgKiBAdHlwZSB7TWFwfVxuICAgICAqL1xuICAgIGluc3RhbmNlczogbmV3IE1hcCgpLFxuICAgIFxuICAgIC8qKlxuICAgICAqIERlZmF1bHQgY29uZmlndXJhdGlvblxuICAgICAqIEB0eXBlIHtvYmplY3R9XG4gICAgICovXG4gICAgZGVmYXVsdHM6IHtcbiAgICAgICAgdHlwZTogJ2FsbCcsICAgICAgICAgICAgICAvLyBFeHRlbnNpb24gdHlwZSAoYWxsL3JvdXRpbmcvaW50ZXJuYWwvcXVldWUvZXRjLilcbiAgICAgICAgZXhjbHVkZUV4dGVuc2lvbnM6IFtdLCAgICAvLyBFeHRlbnNpb25zIHRvIGV4Y2x1ZGUgZnJvbSBsaXN0XG4gICAgICAgIGluY2x1ZGVFbXB0eTogZmFsc2UsICAgICAgLy8gSW5jbHVkZSBlbXB0eS9ub25lIG9wdGlvblxuICAgICAgICBwbGFjZWhvbGRlcjogbnVsbCwgICAgICAgIC8vIFBsYWNlaG9sZGVyIHRleHQgKGF1dG8tZGV0ZWN0ZWQpXG4gICAgICAgIGFkZGl0aW9uYWxDbGFzc2VzOiBbXSwgICAgLy8gQWRkaXRpb25hbCBDU1MgY2xhc3NlcyBmb3IgZHJvcGRvd25cbiAgICAgICAgb25DaGFuZ2U6IG51bGwsICAgICAgICAgIC8vIENoYW5nZSBjYWxsYmFjayBmdW5jdGlvblxuICAgICAgICBvbkxvYWRDb21wbGV0ZTogbnVsbCwgICAgLy8gTG9hZCBjb21wbGV0ZSBjYWxsYmFja1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBleHRlbnNpb24gc2VsZWN0b3JcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEIChlLmcuLCAnZXh0ZW5zaW9uJylcbiAgICAgKiBAcGFyYW0ge29iamVjdH0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb3B0aW9uc1xuICAgICAqIEByZXR1cm5zIHtvYmplY3R8bnVsbH0gU2VsZWN0b3IgaW5zdGFuY2VcbiAgICAgKi9cbiAgICBpbml0KGZpZWxkSWQsIG9wdGlvbnMgPSB7fSkge1xuICAgICAgICAvLyBDaGVjayBpZiBhbHJlYWR5IGluaXRpYWxpemVkXG4gICAgICAgIGlmICh0aGlzLmluc3RhbmNlcy5oYXMoZmllbGRJZCkpIHtcbiAgICAgICAgICAgIHJldHVybiB0aGlzLmluc3RhbmNlcy5nZXQoZmllbGRJZCk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIEZpbmQgaGlkZGVuIGlucHV0IGVsZW1lbnRcbiAgICAgICAgY29uc3QgJGhpZGRlbklucHV0ID0gJChgIyR7ZmllbGRJZH1gKTtcbiAgICAgICAgaWYgKCEkaGlkZGVuSW5wdXQubGVuZ3RoKSB7XG4gICAgICAgICAgICBjb25zb2xlLndhcm4oYEV4dGVuc2lvblNlbGVjdG9yOiBIaWRkZW4gaW5wdXQgbm90IGZvdW5kIGZvciBmaWVsZDogJHtmaWVsZElkfWApO1xuICAgICAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIE1lcmdlIG9wdGlvbnMgd2l0aCBkZWZhdWx0c1xuICAgICAgICBjb25zdCBjb25maWcgPSB7IC4uLnRoaXMuZGVmYXVsdHMsIC4uLm9wdGlvbnMgfTtcbiAgICAgICAgXG4gICAgICAgIC8vIEdldCBjdXJyZW50IHZhbHVlIGFuZCByZXByZXNlbnQgdGV4dCBmcm9tIGRhdGEgb2JqZWN0IGlmIHByb3ZpZGVkXG4gICAgICAgIGNvbnN0IGN1cnJlbnRWYWx1ZSA9IChvcHRpb25zLmRhdGEgJiYgb3B0aW9ucy5kYXRhW2ZpZWxkSWRdKSB8fCAkaGlkZGVuSW5wdXQudmFsKCkgfHwgJyc7XG4gICAgICAgIGNvbnN0IGN1cnJlbnRUZXh0ID0gdGhpcy5kZXRlY3RJbml0aWFsVGV4dChmaWVsZElkLCBvcHRpb25zLmRhdGEpIHx8IGNvbmZpZy5wbGFjZWhvbGRlcjtcbiAgICAgICAgXG4gICAgICAgIC8vIEJ1aWxkIEFQSSBVUkwgd2l0aCBwYXJhbWV0ZXJzIHVzaW5nIHYzIEFQSVxuICAgICAgICBsZXQgYXBpVXJsID0gJy9wYnhjb3JlL2FwaS92My9leHRlbnNpb25zOmdldEZvclNlbGVjdCc7XG4gICAgICAgIGNvbnN0IGFwaVBhcmFtcyA9IHt9O1xuXG4gICAgICAgIC8vIEFkZCB0eXBlIHBhcmFtZXRlclxuICAgICAgICBpZiAoY29uZmlnLnR5cGUgJiYgY29uZmlnLnR5cGUgIT09ICdhbGwnKSB7XG4gICAgICAgICAgICBhcGlQYXJhbXMudHlwZSA9IGNvbmZpZy50eXBlO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQWRkIGV4Y2x1ZGUgcGFyYW1ldGVyXG4gICAgICAgIGlmIChjb25maWcuZXhjbHVkZUV4dGVuc2lvbnMgJiYgY29uZmlnLmV4Y2x1ZGVFeHRlbnNpb25zLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIGFwaVBhcmFtcy5leGNsdWRlID0gY29uZmlnLmV4Y2x1ZGVFeHRlbnNpb25zLmpvaW4oJywnKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFJlcXVlc3QgZW1wdHkgb3B0aW9uIGZyb20gQVBJIHNvIGl0IGFwcGVhcnMgaW4gc2VhcmNoIHJlc3VsdHNcbiAgICAgICAgaWYgKGNvbmZpZy5pbmNsdWRlRW1wdHkpIHtcbiAgICAgICAgICAgIGFwaVBhcmFtcy5pbmNsdWRlRW1wdHkgPSAndHJ1ZSc7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBDcmVhdGUgZHJvcGRvd24gY29uZmlndXJhdGlvbiBmb3IgRHluYW1pY0Ryb3Bkb3duQnVpbGRlclxuICAgICAgICBjb25zdCBkcm9wZG93bkNvbmZpZyA9IHtcbiAgICAgICAgICAgIGFwaVVybDogYXBpVXJsLFxuICAgICAgICAgICAgYXBpUGFyYW1zOiBhcGlQYXJhbXMsXG4gICAgICAgICAgICBwbGFjZWhvbGRlcjogY29uZmlnLnBsYWNlaG9sZGVyIHx8IHRoaXMuZ2V0UGxhY2Vob2xkZXJCeVR5cGUoY29uZmlnLnR5cGUpLFxuICAgICAgICAgICAgLy8gQ3VzdG9tIHJlc3BvbnNlIGhhbmRsZXIgZm9yIGV4dGVuc2lvbi1zcGVjaWZpYyBwcm9jZXNzaW5nXG4gICAgICAgICAgICBvblJlc3BvbnNlOiAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgICAgICByZXR1cm4gdGhpcy5wcm9jZXNzRXh0ZW5zaW9uUmVzcG9uc2UocmVzcG9uc2UsIGNvbmZpZyk7XG4gICAgICAgICAgICB9LFxuXG4gICAgICAgICAgICBvbkNoYW5nZTogKHZhbHVlLCB0ZXh0LCAkY2hvaWNlKSA9PiB7XG4gICAgICAgICAgICAgICAgdGhpcy5oYW5kbGVTZWxlY3Rpb25DaGFuZ2UoZmllbGRJZCwgdmFsdWUsIHRleHQsICRjaG9pY2UsIGNvbmZpZyk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH07XG4gICAgICAgIFxuICAgICAgICAvLyBQYXNzIHRoZSBvcmlnaW5hbCBkYXRhIG9iamVjdCBkaXJlY3RseSB0byBEeW5hbWljRHJvcGRvd25CdWlsZGVyXG4gICAgICAgIC8vIFRoaXMgZW5zdXJlcyBwcm9wZXIgaGFuZGxpbmcgb2YgZXhpc3RpbmcgdmFsdWVzIGFuZCB0aGVpciByZXByZXNlbnRhdGlvbnNcbiAgICAgICAgY29uc3QgZHJvcGRvd25EYXRhID0gb3B0aW9ucy5kYXRhIHx8IHt9O1xuICAgICAgICBcbiAgICAgICAgLy8gT3ZlcnJpZGUgdGVtcGxhdGUgZm9yIHByb3BlciBIVE1MIHJlbmRlcmluZ1xuICAgICAgICBkcm9wZG93bkNvbmZpZy50ZW1wbGF0ZXMgPSB7XG4gICAgICAgICAgICBtZW51OiB0aGlzLmN1c3RvbURyb3Bkb3duTWVudVxuICAgICAgICB9O1xuICAgICAgICBcbiAgICAgICAgLy8gQWRkIGRlZmF1bHQgY2xhc3NlcyBmb3IgZXh0ZW5zaW9uIGRyb3Bkb3duc1xuICAgICAgICBkcm9wZG93bkNvbmZpZy5hZGRpdGlvbmFsQ2xhc3NlcyA9IFsnc2VhcmNoJywgLi4uKGNvbmZpZy5hZGRpdGlvbmFsQ2xhc3NlcyB8fCBbXSldO1xuICAgICAgICBcbiAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5idWlsZERyb3Bkb3duKGZpZWxkSWQsIGRyb3Bkb3duRGF0YSwgZHJvcGRvd25Db25maWcpO1xuICAgICAgICBcbiAgICAgICAgLy8gQ3JlYXRlIGluc3RhbmNlXG4gICAgICAgIGNvbnN0IGluc3RhbmNlID0ge1xuICAgICAgICAgICAgZmllbGRJZCxcbiAgICAgICAgICAgIGNvbmZpZyxcbiAgICAgICAgICAgIGN1cnJlbnRWYWx1ZSxcbiAgICAgICAgICAgIGN1cnJlbnRUZXh0LFxuICAgICAgICAgICAgJGhpZGRlbklucHV0XG4gICAgICAgIH07XG4gICAgICAgIFxuICAgICAgICAvLyBTdG9yZSBpbnN0YW5jZVxuICAgICAgICB0aGlzLmluc3RhbmNlcy5zZXQoZmllbGRJZCwgaW5zdGFuY2UpO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGluc3RhbmNlO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogRGV0ZWN0IGluaXRpYWwgdGV4dCBmcm9tIGRhdGEgb2JqZWN0IG9yIGRyb3Bkb3duXG4gICAgICogXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGZpZWxkSWQgLSBGaWVsZCBJRFxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBkYXRhIC0gRGF0YSBvYmplY3Qgd2l0aCByZXByZXNlbnQgZmllbGRzXG4gICAgICogQHJldHVybnMge3N0cmluZ3xudWxsfSBJbml0aWFsIHRleHRcbiAgICAgKi9cbiAgICBkZXRlY3RJbml0aWFsVGV4dChmaWVsZElkLCBkYXRhKSB7XG4gICAgICAgIGlmIChkYXRhICYmIGRhdGFbYCR7ZmllbGRJZH1fcmVwcmVzZW50YF0pIHtcbiAgICAgICAgICAgIHJldHVybiBkYXRhW2Ake2ZpZWxkSWR9X3JlcHJlc2VudGBdO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBUcnkgdG8gZ2V0IGZyb20gZXhpc3RpbmcgZHJvcGRvd24gdGV4dFxuICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKGAjJHtmaWVsZElkfS1kcm9wZG93bmApO1xuICAgICAgICBpZiAoJGRyb3Bkb3duLmxlbmd0aCkge1xuICAgICAgICAgICAgY29uc3QgJHRleHQgPSAkZHJvcGRvd24uZmluZCgnLnRleHQ6bm90KC5kZWZhdWx0KScpO1xuICAgICAgICAgICAgaWYgKCR0ZXh0Lmxlbmd0aCAmJiAkdGV4dC50ZXh0KCkudHJpbSgpKSB7XG4gICAgICAgICAgICAgICAgcmV0dXJuICR0ZXh0Lmh0bWwoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBHZXQgYXBwcm9wcmlhdGUgcGxhY2Vob2xkZXIgdGV4dCBieSBleHRlbnNpb24gdHlwZVxuICAgICAqIFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIC0gRXh0ZW5zaW9uIHR5cGVcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBQbGFjZWhvbGRlciB0ZXh0XG4gICAgICovXG4gICAgZ2V0UGxhY2Vob2xkZXJCeVR5cGUodHlwZSkge1xuICAgICAgICBzd2l0Y2ggKHR5cGUpIHtcbiAgICAgICAgICAgIGNhc2UgJ3JvdXRpbmcnOlxuICAgICAgICAgICAgICAgIHJldHVybiBnbG9iYWxUcmFuc2xhdGUuZXhfU2VsZWN0RXh0ZW5zaW9uO1xuICAgICAgICAgICAgY2FzZSAnaW50ZXJuYWwnOlxuICAgICAgICAgICAgICAgIHJldHVybiBnbG9iYWxUcmFuc2xhdGUuZXhfU2VsZWN0SW50ZXJuYWxFeHRlbnNpb247XG4gICAgICAgICAgICBjYXNlICdxdWV1ZSc6XG4gICAgICAgICAgICAgICAgcmV0dXJuIGdsb2JhbFRyYW5zbGF0ZS5leF9TZWxlY3RRdWV1ZUV4dGVuc2lvbjtcbiAgICAgICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgICAgICAgcmV0dXJuIGdsb2JhbFRyYW5zbGF0ZS5leF9TZWxlY3RFeHRlbnNpb247XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFByb2Nlc3MgQVBJIHJlc3BvbnNlIGZvciBleHRlbnNpb24tc3BlY2lmaWMgZm9ybWF0dGluZ1xuICAgICAqIFxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSByZXNwb25zZSAtIEFQSSByZXNwb25zZVxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBjb25maWcgLSBDb25maWd1cmF0aW9uXG4gICAgICogQHJldHVybnMge29iamVjdH0gUHJvY2Vzc2VkIHJlc3BvbnNlXG4gICAgICovXG4gICAgcHJvY2Vzc0V4dGVuc2lvblJlc3BvbnNlKHJlc3BvbnNlLCBjb25maWcpIHtcbiAgICAgICAgaWYgKChyZXNwb25zZS5yZXN1bHQgfHwgcmVzcG9uc2Uuc3VjY2VzcykgJiYgcmVzcG9uc2UuZGF0YSAmJiBBcnJheS5pc0FycmF5KHJlc3BvbnNlLmRhdGEpKSB7XG4gICAgICAgICAgICBjb25zdCBwcm9jZXNzZWRSZXN1bHRzID0gcmVzcG9uc2UuZGF0YS5tYXAoaXRlbSA9PiB7XG4gICAgICAgICAgICAgICAgbGV0IGRpc3BsYXlUZXh0ID0gaXRlbS5yZXByZXNlbnQgfHwgaXRlbS5uYW1lIHx8IGl0ZW0udGV4dCB8fCBpdGVtLnZhbHVlO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIEFwcGx5IEhUTUwgc2FuaXRpemF0aW9uIGZvciBleHRlbnNpb24gY29udGVudCB3aXRoIGljb25zXG4gICAgICAgICAgICAgICAgaWYgKGRpc3BsYXlUZXh0ICYmIHR5cGVvZiBTZWN1cml0eVV0aWxzICE9PSAndW5kZWZpbmVkJykge1xuICAgICAgICAgICAgICAgICAgICBkaXNwbGF5VGV4dCA9IFNlY3VyaXR5VXRpbHMuc2FuaXRpemVFeHRlbnNpb25zQXBpQ29udGVudChkaXNwbGF5VGV4dCk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICAgICAgICAgIHZhbHVlOiBpdGVtLnZhbHVlIHx8IGl0ZW0uaWQsXG4gICAgICAgICAgICAgICAgICAgIHRleHQ6IGRpc3BsYXlUZXh0LFxuICAgICAgICAgICAgICAgICAgICBuYW1lOiBkaXNwbGF5VGV4dCxcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogaXRlbS50eXBlIHx8ICcnLFxuICAgICAgICAgICAgICAgICAgICB0eXBlTG9jYWxpemVkOiBpdGVtLnR5cGVMb2NhbGl6ZWQgfHwgJycsXG4gICAgICAgICAgICAgICAgICAgIGRpc2FibGVkOiBpdGVtLmRpc2FibGVkIHx8IGZhbHNlXG4gICAgICAgICAgICAgICAgfTtcbiAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgICAgICAgICAgcmVzdWx0czogcHJvY2Vzc2VkUmVzdWx0c1xuICAgICAgICAgICAgfTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgcmV0dXJuIHsgXG4gICAgICAgICAgICBzdWNjZXNzOiBmYWxzZSwgXG4gICAgICAgICAgICByZXN1bHRzOiBbXSBcbiAgICAgICAgfTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEhhbmRsZSBkcm9wZG93biBzZWxlY3Rpb24gY2hhbmdlXG4gICAgICogXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGZpZWxkSWQgLSBGaWVsZCBJRFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB2YWx1ZSAtIFNlbGVjdGVkIHZhbHVlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBTZWxlY3RlZCB0ZXh0XG4gICAgICogQHBhcmFtIHtqUXVlcnl9ICRjaG9pY2UgLSBTZWxlY3RlZCBjaG9pY2UgZWxlbWVudFxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBjb25maWcgLSBDb25maWd1cmF0aW9uXG4gICAgICovXG4gICAgaGFuZGxlU2VsZWN0aW9uQ2hhbmdlKGZpZWxkSWQsIHZhbHVlLCB0ZXh0LCAkY2hvaWNlLCBjb25maWcpIHtcbiAgICAgICAgY29uc3QgaW5zdGFuY2UgPSB0aGlzLmluc3RhbmNlcy5nZXQoZmllbGRJZCk7XG4gICAgICAgIGlmICghaW5zdGFuY2UpIHJldHVybjtcbiAgICAgICAgXG4gICAgICAgIC8vIFVwZGF0ZSBpbnN0YW5jZSBzdGF0ZVxuICAgICAgICBpbnN0YW5jZS5jdXJyZW50VmFsdWUgPSB2YWx1ZTtcbiAgICAgICAgaW5zdGFuY2UuY3VycmVudFRleHQgPSB0ZXh0O1xuICAgICAgICBcbiAgICAgICAgLy8gQ1JJVElDQUw6IFVwZGF0ZSBoaWRkZW4gaW5wdXQgZmllbGQgdG8gbWFpbnRhaW4gc3luY2hyb25pemF0aW9uXG4gICAgICAgIGNvbnN0ICRoaWRkZW5JbnB1dCA9ICQoYCMke2ZpZWxkSWR9YCk7XG4gICAgICAgIGlmICgkaGlkZGVuSW5wdXQubGVuZ3RoKSB7XG4gICAgICAgICAgICAkaGlkZGVuSW5wdXQudmFsKHZhbHVlKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gQ2FsbCBjdXN0b20gb25DaGFuZ2UgaWYgcHJvdmlkZWRcbiAgICAgICAgaWYgKHR5cGVvZiBjb25maWcub25DaGFuZ2UgPT09ICdmdW5jdGlvbicpIHtcbiAgICAgICAgICAgIGNvbmZpZy5vbkNoYW5nZSh2YWx1ZSwgdGV4dCwgJGNob2ljZSk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIE5vdGlmeSBmb3JtIG9mIGNoYW5nZXNcbiAgICAgICAgaWYgKHR5cGVvZiBGb3JtICE9PSAndW5kZWZpbmVkJyAmJiBGb3JtLmRhdGFDaGFuZ2VkKSB7XG4gICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEN1c3RvbSBkcm9wZG93biBtZW51IHRlbXBsYXRlIHdpdGggY2F0ZWdvcmllcyBzdXBwb3J0XG4gICAgICogU3luY2hyb25pemVkIHdpdGggRXh0ZW5zaW9uc0FQSS5jdXN0b21Ecm9wZG93bk1lbnUgbG9naWMgZm9yIGNvbXBhdGliaWxpdHlcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge29iamVjdH0gcmVzcG9uc2UgLSBSZXNwb25zZSBmcm9tIEFQSVxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBmaWVsZHMgLSBGaWVsZCBjb25maWd1cmF0aW9uXG4gICAgICogQHJldHVybnMge3N0cmluZ30gSFRNTCBmb3IgZHJvcGRvd24gbWVudVxuICAgICAqL1xuICAgIGN1c3RvbURyb3Bkb3duTWVudShyZXNwb25zZSwgZmllbGRzKSB7XG4gICAgICAgIGNvbnN0IHZhbHVlcyA9IHJlc3BvbnNlW2ZpZWxkcy52YWx1ZXNdIHx8IFtdO1xuICAgICAgICBsZXQgaHRtbCA9ICcnO1xuICAgICAgICBsZXQgb2xkVHlwZSA9ICcnO1xuICAgICAgICBcbiAgICAgICAgLy8gVXNlICQuZWFjaCBmb3IgY29tcGF0aWJpbGl0eSB3aXRoIG9yaWdpbmFsIEV4dGVuc2lvbnNBUEkuY3VzdG9tRHJvcGRvd25NZW51XG4gICAgICAgICQuZWFjaCh2YWx1ZXMsIChpbmRleCwgb3B0aW9uKSA9PiB7XG4gICAgICAgICAgICBjb25zdCB2YWx1ZSA9IG9wdGlvbltmaWVsZHMudmFsdWVdIHx8ICcnO1xuICAgICAgICAgICAgY29uc3QgdGV4dCA9IG9wdGlvbltmaWVsZHMudGV4dF0gfHwgb3B0aW9uW2ZpZWxkcy5uYW1lXSB8fCAnJztcbiAgICAgICAgICAgIGNvbnN0IHR5cGUgPSBvcHRpb24udHlwZSB8fCAnJztcbiAgICAgICAgICAgIGNvbnN0IHR5cGVMb2NhbGl6ZWQgPSBvcHRpb24udHlwZUxvY2FsaXplZCB8fCAnJztcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gQWRkIGNhdGVnb3J5IGhlYWRlciBpZiB0eXBlIGNoYW5nZWQgLSBleGFjdCBzYW1lIGxvZ2ljIGFzIEV4dGVuc2lvbnNBUEkuY3VzdG9tRHJvcGRvd25NZW51XG4gICAgICAgICAgICBpZiAodHlwZSAhPT0gb2xkVHlwZSkge1xuICAgICAgICAgICAgICAgIG9sZFR5cGUgPSB0eXBlO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gJzxkaXYgY2xhc3M9XCJkaXZpZGVyXCI+PC9kaXY+JztcbiAgICAgICAgICAgICAgICBodG1sICs9ICdcXHQ8ZGl2IGNsYXNzPVwiaGVhZGVyXCI+JztcbiAgICAgICAgICAgICAgICBodG1sICs9ICdcXHQ8aSBjbGFzcz1cInRhZ3MgaWNvblwiPjwvaT4nO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gdHlwZUxvY2FsaXplZDtcbiAgICAgICAgICAgICAgICBodG1sICs9ICc8L2Rpdj4nO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBGb3IgRm9tYW50aWMgVUkgdG8gd29yayBjb3JyZWN0bHkgd2l0aCBIVE1MIGNvbnRlbnQsIGRhdGEtdGV4dCBzaG91bGQgY29udGFpbiB0aGUgSFRNTFxuICAgICAgICAgICAgLy8gdGhhdCB3aWxsIGJlIGRpc3BsYXllZCB3aGVuIHRoZSBpdGVtIGlzIHNlbGVjdGVkLiBUZXh0IGlzIGFscmVhZHkgc2FuaXRpemVkIGluIHByb2Nlc3NFeHRlbnNpb25SZXNwb25zZS5cbiAgICAgICAgICAgIGNvbnN0IG1heWJlVGV4dCA9IHRleHQgPyBgZGF0YS10ZXh0PVwiJHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwodGV4dCl9XCJgIDogJyc7XG4gICAgICAgICAgICBjb25zdCBtYXliZURpc2FibGVkID0gb3B0aW9uLmRpc2FibGVkID8gJ2Rpc2FibGVkICcgOiAnJztcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgaHRtbCArPSBgPGRpdiBjbGFzcz1cIiR7bWF5YmVEaXNhYmxlZH1pdGVtXCIgZGF0YS12YWx1ZT1cIiR7RXh0ZW5zaW9uU2VsZWN0b3IuZXNjYXBlSHRtbCh2YWx1ZSl9XCIke21heWJlVGV4dH0+YDtcbiAgICAgICAgICAgIGh0bWwgKz0gdGV4dDsgLy8gVGV4dCBpcyBhbHJlYWR5IHNhbml0aXplZCBpbiBwcm9jZXNzRXh0ZW5zaW9uUmVzcG9uc2VcbiAgICAgICAgICAgIGh0bWwgKz0gJzwvZGl2Pic7XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGh0bWw7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBTZXQgdmFsdWUgcHJvZ3JhbW1hdGljYWxseSB3aXRoIG9wdGlvbmFsIHRleHRcbiAgICAgKiBWNS4wOiBFbmhhbmNlZCB0byBzdXBwb3J0IHNldHRpbmcgYm90aCB2YWx1ZSBhbmQgZGlzcGxheSB0ZXh0XG4gICAgICpcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHZhbHVlIC0gVmFsdWUgdG8gc2V0XG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBEaXNwbGF5IHRleHQgKG9wdGlvbmFsLCBpZiBwcm92aWRlZCB3aWxsIHVwZGF0ZSBkaXNwbGF5KVxuICAgICAqL1xuICAgIHNldFZhbHVlKGZpZWxkSWQsIHZhbHVlLCB0ZXh0ID0gbnVsbCkge1xuICAgICAgICBjb25zdCBpbnN0YW5jZSA9IHRoaXMuaW5zdGFuY2VzLmdldChmaWVsZElkKTtcbiAgICAgICAgaWYgKCFpbnN0YW5jZSkge1xuICAgICAgICAgICAgY29uc29sZS53YXJuKGBFeHRlbnNpb25TZWxlY3RvcjogSW5zdGFuY2Ugbm90IGZvdW5kIGZvciBmaWVsZDogJHtmaWVsZElkfWApO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gVXBkYXRlIGhpZGRlbiBpbnB1dCB2YWx1ZVxuICAgICAgICBjb25zdCAkaGlkZGVuSW5wdXQgPSAkKGAjJHtmaWVsZElkfWApO1xuICAgICAgICBpZiAoJGhpZGRlbklucHV0Lmxlbmd0aCkge1xuICAgICAgICAgICAgJGhpZGRlbklucHV0LnZhbCh2YWx1ZSk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBVcGRhdGUgZHJvcGRvd24gZGlzcGxheVxuICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKGAjJHtmaWVsZElkfS1kcm9wZG93bmApO1xuICAgICAgICBpZiAoJGRyb3Bkb3duLmxlbmd0aCkge1xuICAgICAgICAgICAgLy8gSGFuZGxlIGVtcHR5IHZhbHVlIHNwZWNpYWxseVxuICAgICAgICAgICAgaWYgKHZhbHVlID09PSAnJyB8fCB2YWx1ZSA9PT0gbnVsbCkge1xuICAgICAgICAgICAgICAgIC8vIENsZWFyIHRoZSBkcm9wZG93blxuICAgICAgICAgICAgICAgICRkcm9wZG93bi5kcm9wZG93bignY2xlYXInKTtcbiAgICAgICAgICAgICAgICBjb25zdCAkdGV4dEVsZW1lbnQgPSAkZHJvcGRvd24uZmluZCgnLnRleHQnKTtcbiAgICAgICAgICAgICAgICBpZiAoJHRleHRFbGVtZW50Lmxlbmd0aCkge1xuICAgICAgICAgICAgICAgICAgICAvLyBBZGQgZGVmYXVsdCBjbGFzcyBmb3IgcGxhY2Vob2xkZXIgc3R5bGVcbiAgICAgICAgICAgICAgICAgICAgJHRleHRFbGVtZW50LmFkZENsYXNzKCdkZWZhdWx0Jyk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgLy8gSWYgdGV4dCBpcyBwcm92aWRlZCwgdXBkYXRlIGJvdGggdmFsdWUgYW5kIHRleHRcbiAgICAgICAgICAgIGVsc2UgaWYgKHRleHQgIT09IG51bGwgJiYgdGV4dCAhPT0gJycpIHtcbiAgICAgICAgICAgICAgICAvLyBDcmVhdGUgdGVtcG9yYXJ5IG1lbnUgaXRlbSB3aXRoIHRoZSBuZXcgdGV4dCBpZiBpdCBkb2Vzbid0IGV4aXN0XG4gICAgICAgICAgICAgICAgY29uc3QgJG1lbnUgPSAkZHJvcGRvd24uZmluZCgnLm1lbnUnKTtcbiAgICAgICAgICAgICAgICBjb25zdCBleGlzdGluZ0l0ZW0gPSAkbWVudS5maW5kKGAuaXRlbVtkYXRhLXZhbHVlPVwiJHt2YWx1ZX1cIl1gKTtcblxuICAgICAgICAgICAgICAgIGlmICghZXhpc3RpbmdJdGVtLmxlbmd0aCAmJiB2YWx1ZSAhPT0gJycpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gQWRkIHRlbXBvcmFyeSBpdGVtIGZvciBtb2JpbGUgbnVtYmVyIG9yIG90aGVyIGR5bmFtaWMgdmFsdWVzXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IHNhZmVWYWx1ZSA9IHRoaXMuZXNjYXBlSHRtbCh2YWx1ZSk7XG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IHNhZmVUZXh0ID0gdHlwZW9mIFNlY3VyaXR5VXRpbHMgIT09ICd1bmRlZmluZWQnXG4gICAgICAgICAgICAgICAgICAgICAgICA/IFNlY3VyaXR5VXRpbHMuc2FuaXRpemVFeHRlbnNpb25zQXBpQ29udGVudCh0ZXh0KVxuICAgICAgICAgICAgICAgICAgICAgICAgOiB0ZXh0O1xuICAgICAgICAgICAgICAgICAgICAkbWVudS5hcHBlbmQoYDxkaXYgY2xhc3M9XCJpdGVtXCIgZGF0YS12YWx1ZT1cIiR7c2FmZVZhbHVlfVwiIGRhdGEtdGV4dD1cIiR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKHNhZmVUZXh0KX1cIj4ke3NhZmVUZXh0fTwvZGl2PmApO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIC8vIFNldCBzZWxlY3RlZCB2YWx1ZSBpbiBkcm9wZG93blxuICAgICAgICAgICAgICAgICRkcm9wZG93bi5kcm9wZG93bignc2V0IHNlbGVjdGVkJywgdmFsdWUpO1xuXG4gICAgICAgICAgICAgICAgLy8gRm9yY2UgdGV4dCB1cGRhdGUgaWYgU2VtYW50aWMgVUkgZGlkbid0IHBpY2sgaXQgdXBcbiAgICAgICAgICAgICAgICBjb25zdCAkdGV4dEVsZW1lbnQgPSAkZHJvcGRvd24uZmluZCgnLnRleHQnKTtcbiAgICAgICAgICAgICAgICBpZiAoJHRleHRFbGVtZW50Lmxlbmd0aCkge1xuICAgICAgICAgICAgICAgICAgICAkdGV4dEVsZW1lbnQuaHRtbChTZWN1cml0eVV0aWxzLnNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKHRleHQpKTtcbiAgICAgICAgICAgICAgICAgICAgLy8gUmVtb3ZlIGRlZmF1bHQgY2xhc3MgdG8gc2hvdyB0ZXh0IGFzIHNlbGVjdGVkLCBub3QgcGxhY2Vob2xkZXJcbiAgICAgICAgICAgICAgICAgICAgJHRleHRFbGVtZW50LnJlbW92ZUNsYXNzKCdkZWZhdWx0Jyk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAvLyBKdXN0IHNldCB0aGUgdmFsdWUsIGxldCBkcm9wZG93biBoYW5kbGUgdGV4dFxuICAgICAgICAgICAgICAgICRkcm9wZG93bi5kcm9wZG93bignc2V0IHNlbGVjdGVkJywgdmFsdWUpO1xuICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBkZWZhdWx0IGNsYXNzIGlmIHZhbHVlIGlzIHNldFxuICAgICAgICAgICAgICAgIGNvbnN0ICR0ZXh0RWxlbWVudCA9ICRkcm9wZG93bi5maW5kKCcudGV4dCcpO1xuICAgICAgICAgICAgICAgIGlmICgkdGV4dEVsZW1lbnQubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgICAgICR0ZXh0RWxlbWVudC5yZW1vdmVDbGFzcygnZGVmYXVsdCcpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFVwZGF0ZSBpbnN0YW5jZSBzdGF0ZVxuICAgICAgICBpbnN0YW5jZS5jdXJyZW50VmFsdWUgPSB2YWx1ZTtcbiAgICAgICAgaW5zdGFuY2UuY3VycmVudFRleHQgPSB0ZXh0IHx8ICcnO1xuXG4gICAgICAgIC8vIFRyaWdnZXIgY2hhbmdlIGV2ZW50IGZvciBmb3JtIHByb2Nlc3NpbmdcbiAgICAgICAgJGhpZGRlbklucHV0LnRyaWdnZXIoJ2NoYW5nZScpO1xuXG4gICAgICAgIC8vIE5vdGlmeSBmb3JtIG9mIGNoYW5nZXNcbiAgICAgICAgaWYgKHR5cGVvZiBGb3JtICE9PSAndW5kZWZpbmVkJyAmJiBGb3JtLmRhdGFDaGFuZ2VkKSB7XG4gICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogU2V0IGRpc3BsYXkgdGV4dCB3aXRob3V0IGNoYW5naW5nIHZhbHVlXG4gICAgICogVjUuMDogTmV3IG1ldGhvZCBmb3IgdXBkYXRpbmcgZGlzcGxheSB0ZXh0IG9ubHlcbiAgICAgKlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBmaWVsZElkIC0gRmllbGQgSURcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIERpc3BsYXkgdGV4dCB0byBzZXRcbiAgICAgKi9cbiAgICBzZXRUZXh0KGZpZWxkSWQsIHRleHQpIHtcbiAgICAgICAgY29uc3QgaW5zdGFuY2UgPSB0aGlzLmluc3RhbmNlcy5nZXQoZmllbGRJZCk7XG4gICAgICAgIGlmICghaW5zdGFuY2UpIHtcbiAgICAgICAgICAgIGNvbnNvbGUud2FybihgRXh0ZW5zaW9uU2VsZWN0b3I6IEluc3RhbmNlIG5vdCBmb3VuZCBmb3IgZmllbGQ6ICR7ZmllbGRJZH1gKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoYCMke2ZpZWxkSWR9LWRyb3Bkb3duYCk7XG4gICAgICAgIGlmICgkZHJvcGRvd24ubGVuZ3RoKSB7XG4gICAgICAgICAgICBjb25zdCAkdGV4dEVsZW1lbnQgPSAkZHJvcGRvd24uZmluZCgnLnRleHQnKTtcbiAgICAgICAgICAgIGlmICgkdGV4dEVsZW1lbnQubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgLy8gU2FuaXRpemUgdGV4dCBiZWZvcmUgc2V0dGluZ1xuICAgICAgICAgICAgICAgIGNvbnN0IHNhZmVUZXh0ID0gdHlwZW9mIFNlY3VyaXR5VXRpbHMgIT09ICd1bmRlZmluZWQnXG4gICAgICAgICAgICAgICAgICAgID8gU2VjdXJpdHlVdGlscy5zYW5pdGl6ZUV4dGVuc2lvbnNBcGlDb250ZW50KHRleHQpXG4gICAgICAgICAgICAgICAgICAgIDogdGV4dDtcbiAgICAgICAgICAgICAgICAkdGV4dEVsZW1lbnQuaHRtbChzYWZlVGV4dCk7XG4gICAgICAgICAgICAgICAgLy8gUmVtb3ZlIGRlZmF1bHQgY2xhc3MgdG8gc2hvdyB0ZXh0IGFzIHNlbGVjdGVkLCBub3QgcGxhY2Vob2xkZXJcbiAgICAgICAgICAgICAgICAkdGV4dEVsZW1lbnQucmVtb3ZlQ2xhc3MoJ2RlZmF1bHQnKTtcbiAgICAgICAgICAgICAgICBpbnN0YW5jZS5jdXJyZW50VGV4dCA9IHRleHQ7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEdldCBjdXJyZW50IHZhbHVlXG4gICAgICogXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGZpZWxkSWQgLSBGaWVsZCBJRFxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd8bnVsbH0gQ3VycmVudCB2YWx1ZVxuICAgICAqL1xuICAgIGdldFZhbHVlKGZpZWxkSWQpIHtcbiAgICAgICAgY29uc3QgaW5zdGFuY2UgPSB0aGlzLmluc3RhbmNlcy5nZXQoZmllbGRJZCk7XG4gICAgICAgIHJldHVybiBpbnN0YW5jZSA/IGluc3RhbmNlLmN1cnJlbnRWYWx1ZSA6IG51bGw7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBDbGVhciBkcm9wZG93biBzZWxlY3Rpb25cbiAgICAgKlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBmaWVsZElkIC0gRmllbGQgSURcbiAgICAgKi9cbiAgICBjbGVhcihmaWVsZElkKSB7XG4gICAgICAgIGNvbnN0IGluc3RhbmNlID0gdGhpcy5pbnN0YW5jZXMuZ2V0KGZpZWxkSWQpO1xuICAgICAgICBpZiAoaW5zdGFuY2UpIHtcbiAgICAgICAgICAgIC8vIFVzZSBEeW5hbWljRHJvcGRvd25CdWlsZGVyIHRvIGNsZWFyXG4gICAgICAgICAgICBEeW5hbWljRHJvcGRvd25CdWlsZGVyLmNsZWFyKGZpZWxkSWQpO1xuXG4gICAgICAgICAgICAvLyBBZGQgZGVmYXVsdCBjbGFzcyB0byBzaG93IHBsYWNlaG9sZGVyIHN0eWxlXG4gICAgICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKGAjJHtmaWVsZElkfS1kcm9wZG93bmApO1xuICAgICAgICAgICAgaWYgKCRkcm9wZG93bi5sZW5ndGgpIHtcbiAgICAgICAgICAgICAgICBjb25zdCAkdGV4dEVsZW1lbnQgPSAkZHJvcGRvd24uZmluZCgnLnRleHQnKTtcbiAgICAgICAgICAgICAgICBpZiAoJHRleHRFbGVtZW50Lmxlbmd0aCkge1xuICAgICAgICAgICAgICAgICAgICAkdGV4dEVsZW1lbnQuYWRkQ2xhc3MoJ2RlZmF1bHQnKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIC8vIFVwZGF0ZSBpbnN0YW5jZSBzdGF0ZVxuICAgICAgICAgICAgaW5zdGFuY2UuY3VycmVudFZhbHVlID0gbnVsbDtcbiAgICAgICAgICAgIGluc3RhbmNlLmN1cnJlbnRUZXh0ID0gbnVsbDtcbiAgICAgICAgfVxuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogUmVmcmVzaCBkcm9wZG93biBkYXRhXG4gICAgICpcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEXG4gICAgICovXG4gICAgcmVmcmVzaChmaWVsZElkKSB7XG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoYCMke2ZpZWxkSWR9LWRyb3Bkb3duYCk7XG4gICAgICAgIGlmICgkZHJvcGRvd24ubGVuZ3RoKSB7XG4gICAgICAgICAgICAvLyBDaGVjayBpZiBkcm9wZG93biBpcyBzdGlsbCBhdHRhY2hlZCB0byBET00gYmVmb3JlIHJlZnJlc2hpbmdcbiAgICAgICAgICAgIGlmICgkLmNvbnRhaW5zKGRvY3VtZW50LCAkZHJvcGRvd25bMF0pKSB7XG4gICAgICAgICAgICAgICAgLy8gVGVtcG9yYXJpbHkgZGlzYWJsZSBhbmltYXRpb25zIHRvIHByZXZlbnQgRE9NIGVycm9yc1xuICAgICAgICAgICAgICAgICRkcm9wZG93bi5kcm9wZG93bignaGlkZScpO1xuICAgICAgICAgICAgICAgICRkcm9wZG93bi5kcm9wZG93bih7XG4gICAgICAgICAgICAgICAgICAgIHNpbGVudDogdHJ1ZVxuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgICRkcm9wZG93bi5kcm9wZG93bigncmVmcmVzaCcpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBDbGVhciBjYWNoZSBmb3IgZXh0ZW5zaW9ucyBBUElcbiAgICAgKiBDYWxsIHRoaXMgYWZ0ZXIgZXh0ZW5zaW9uIG9wZXJhdGlvbnMgKGFkZC9lZGl0L2RlbGV0ZSlcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSAtIE9wdGlvbmFsOiBzcGVjaWZpYyB0eXBlIHRvIGNsZWFyICgncm91dGluZycsICdpbnRlcm5hbCcsIGV0Yy4pXG4gICAgICovXG4gICAgY2xlYXJDYWNoZSh0eXBlID0gbnVsbCkge1xuICAgICAgICBpZiAodHlwZSkge1xuICAgICAgICAgICAgLy8gQ2xlYXIgY2FjaGUgZm9yIHNwZWNpZmljIHR5cGVcbiAgICAgICAgICAgIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIuY2xlYXJDYWNoZUZvcignL3BieGNvcmUvYXBpL3YzL2V4dGVuc2lvbnM6Z2V0Rm9yU2VsZWN0JywgeyB0eXBlIH0pO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgLy8gQ2xlYXIgYWxsIGV4dGVuc2lvbnMgY2FjaGVcbiAgICAgICAgICAgIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIuY2xlYXJDYWNoZUZvcignL3BieGNvcmUvYXBpL3YzL2V4dGVuc2lvbnM6Z2V0Rm9yU2VsZWN0Jyk7XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFJlZnJlc2ggYWxsIGV4dGVuc2lvbiBkcm9wZG93bnMgb24gdGhlIHBhZ2VcbiAgICAgKiBUaGlzIHdpbGwgZm9yY2UgdGhlbSB0byByZWxvYWQgZGF0YSBmcm9tIHNlcnZlclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIC0gT3B0aW9uYWw6IHNwZWNpZmljIHR5cGUgdG8gcmVmcmVzaCAoJ3JvdXRpbmcnLCAnaW50ZXJuYWwnLCBldGMuKVxuICAgICAqL1xuICAgIHJlZnJlc2hBbGwodHlwZSA9IG51bGwpIHtcbiAgICAgICAgLy8gQ2xlYXIgY2FjaGUgZmlyc3RcbiAgICAgICAgdGhpcy5jbGVhckNhY2hlKHR5cGUpO1xuXG4gICAgICAgIC8vIFJlZnJlc2ggZWFjaCBhY3RpdmUgaW5zdGFuY2VcbiAgICAgICAgdGhpcy5pbnN0YW5jZXMuZm9yRWFjaCgoaW5zdGFuY2UsIGZpZWxkSWQpID0+IHtcbiAgICAgICAgICAgIGlmICghdHlwZSB8fCBpbnN0YW5jZS5jb25maWcudHlwZSA9PT0gdHlwZSkge1xuICAgICAgICAgICAgICAgIC8vIENsZWFyIGRyb3Bkb3duIGFuZCByZWxvYWRcbiAgICAgICAgICAgICAgICBEeW5hbWljRHJvcGRvd25CdWlsZGVyLmNsZWFyKGZpZWxkSWQpO1xuXG4gICAgICAgICAgICAgICAgLy8gU2FmZWx5IHJlZnJlc2ggZHJvcGRvd25cbiAgICAgICAgICAgICAgICB0aGlzLnJlZnJlc2goZmllbGRJZCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogVXBkYXRlIGV4dGVuc2lvbiBleGNsdXNpb24gbGlzdCBmb3IgZXhpc3RpbmcgaW5zdGFuY2VcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEXG4gICAgICogQHBhcmFtIHtBcnJheX0gZXhjbHVkZUV4dGVuc2lvbnMgLSBFeHRlbnNpb25zIHRvIGV4Y2x1ZGVcbiAgICAgKi9cbiAgICB1cGRhdGVFeGNsdXNpb25zKGZpZWxkSWQsIGV4Y2x1ZGVFeHRlbnNpb25zID0gW10pIHtcbiAgICAgICAgY29uc3QgaW5zdGFuY2UgPSB0aGlzLmluc3RhbmNlcy5nZXQoZmllbGRJZCk7XG4gICAgICAgIGlmICghaW5zdGFuY2UpIHtcbiAgICAgICAgICAgIGNvbnNvbGUud2FybihgRXh0ZW5zaW9uU2VsZWN0b3I6IEluc3RhbmNlIG5vdCBmb3VuZCBmb3IgZmllbGQ6ICR7ZmllbGRJZH1gKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gVXBkYXRlIGNvbmZpZ3VyYXRpb25cbiAgICAgICAgaW5zdGFuY2UuY29uZmlnLmV4Y2x1ZGVFeHRlbnNpb25zID0gZXhjbHVkZUV4dGVuc2lvbnM7XG4gICAgICAgIFxuICAgICAgICAvLyBDbGVhciBjYWNoZSBmb3IgdGhpcyBzcGVjaWZpYyBjb25maWd1cmF0aW9uXG4gICAgICAgIGNvbnN0IGNhY2hlS2V5ID0gdGhpcy5nZW5lcmF0ZUNhY2hlS2V5KGluc3RhbmNlLmNvbmZpZyk7XG4gICAgICAgIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIuY2xlYXJDYWNoZUZvcignL3BieGNvcmUvYXBpL3YzL2V4dGVuc2lvbnM6Z2V0Rm9yU2VsZWN0JywgY2FjaGVLZXkpO1xuICAgICAgICBcbiAgICAgICAgLy8gUmVmcmVzaCBkcm9wZG93blxuICAgICAgICB0aGlzLnJlZnJlc2goZmllbGRJZCk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBHZW5lcmF0ZSBjYWNoZSBrZXkgYmFzZWQgb24gY29uZmlndXJhdGlvblxuICAgICAqIFxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBjb25maWcgLSBFeHRlbnNpb24gc2VsZWN0b3IgY29uZmlndXJhdGlvblxuICAgICAqIEByZXR1cm5zIHtvYmplY3R9IENhY2hlIGtleSBwYXJhbWV0ZXJzXG4gICAgICovXG4gICAgZ2VuZXJhdGVDYWNoZUtleShjb25maWcpIHtcbiAgICAgICAgY29uc3QgY2FjaGVQYXJhbXMgPSB7fTtcbiAgICAgICAgXG4gICAgICAgIGlmIChjb25maWcudHlwZSAmJiBjb25maWcudHlwZSAhPT0gJ2FsbCcpIHtcbiAgICAgICAgICAgIGNhY2hlUGFyYW1zLnR5cGUgPSBjb25maWcudHlwZTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgaWYgKGNvbmZpZy5leGNsdWRlRXh0ZW5zaW9ucyAmJiBjb25maWcuZXhjbHVkZUV4dGVuc2lvbnMubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgY2FjaGVQYXJhbXMuZXhjbHVkZSA9IGNvbmZpZy5leGNsdWRlRXh0ZW5zaW9ucy5qb2luKCcsJyk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIHJldHVybiBjYWNoZVBhcmFtcztcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIERlc3Ryb3kgaW5zdGFuY2VcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEXG4gICAgICovXG4gICAgZGVzdHJveShmaWVsZElkKSB7XG4gICAgICAgIGNvbnN0IGluc3RhbmNlID0gdGhpcy5pbnN0YW5jZXMuZ2V0KGZpZWxkSWQpO1xuICAgICAgICBpZiAoaW5zdGFuY2UpIHtcbiAgICAgICAgICAgIC8vIFJlbW92ZSBmcm9tIGluc3RhbmNlc1xuICAgICAgICAgICAgdGhpcy5pbnN0YW5jZXMuZGVsZXRlKGZpZWxkSWQpO1xuICAgICAgICB9XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBFc2NhcGUgSFRNTCB0byBwcmV2ZW50IFhTU1xuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gVGV4dCB0byBlc2NhcGVcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBFc2NhcGVkIHRleHRcbiAgICAgKi9cbiAgICBlc2NhcGVIdG1sKHRleHQpIHtcbiAgICAgICAgY29uc3QgZGl2ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgICAgIGRpdi50ZXh0Q29udGVudCA9IHRleHQ7XG4gICAgICAgIHJldHVybiBkaXYuaW5uZXJIVE1MO1xuICAgIH1cbn07XG5cbi8vIEV4cG9ydCBmb3IgdXNlIGluIG90aGVyIG1vZHVsZXNcbmlmICh0eXBlb2YgbW9kdWxlICE9PSAndW5kZWZpbmVkJyAmJiBtb2R1bGUuZXhwb3J0cykge1xuICAgIG1vZHVsZS5leHBvcnRzID0gRXh0ZW5zaW9uU2VsZWN0b3I7XG59Il0sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFNQSxpQkFBaUIsR0FBRztFQUV0QjtBQUNKO0FBQ0E7QUFDQTtFQUNJQyxTQUFTLEVBQUUsSUFBSUMsR0FBSixFQU5XOztFQVF0QjtBQUNKO0FBQ0E7QUFDQTtFQUNJQyxRQUFRLEVBQUU7SUFDTkMsSUFBSSxFQUFFLEtBREE7SUFDb0I7SUFDMUJDLGlCQUFpQixFQUFFLEVBRmI7SUFFb0I7SUFDMUJDLFlBQVksRUFBRSxLQUhSO0lBR29CO0lBQzFCQyxXQUFXLEVBQUUsSUFKUDtJQUlvQjtJQUMxQkMsaUJBQWlCLEVBQUUsRUFMYjtJQUtvQjtJQUMxQkMsUUFBUSxFQUFFLElBTko7SUFNbUI7SUFDekJDLGNBQWMsRUFBRSxJQVBWLENBT21COztFQVBuQixDQVpZOztFQXNCdEI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSUMsSUE3QnNCLFdBNkJ0QkEsSUE3QnNCLENBNkJqQkMsT0E3QmlCLEVBNkJNO0lBQUE7O0lBQUEsSUFBZEMsT0FBYyx1RUFBSixFQUFJOztJQUN4QjtJQUNBLElBQUksS0FBS1osU0FBTCxDQUFlYSxHQUFmLENBQW1CRixPQUFuQixDQUFKLEVBQWlDO01BQzdCLE9BQU8sS0FBS1gsU0FBTCxDQUFlYyxHQUFmLENBQW1CSCxPQUFuQixDQUFQO0lBQ0gsQ0FKdUIsQ0FNeEI7OztJQUNBLElBQU1JLFlBQVksR0FBR0MsQ0FBQyxZQUFLTCxPQUFMLEVBQXRCOztJQUNBLElBQUksQ0FBQ0ksWUFBWSxDQUFDRSxNQUFsQixFQUEwQjtNQUN0QkMsT0FBTyxDQUFDQyxJQUFSLGdFQUFxRVIsT0FBckU7TUFDQSxPQUFPLElBQVA7SUFDSCxDQVh1QixDQWF4Qjs7O0lBQ0EsSUFBTVMsTUFBTSxtQ0FBUSxLQUFLbEIsUUFBYixHQUEwQlUsT0FBMUIsQ0FBWixDQWR3QixDQWdCeEI7OztJQUNBLElBQU1TLFlBQVksR0FBSVQsT0FBTyxDQUFDVSxJQUFSLElBQWdCVixPQUFPLENBQUNVLElBQVIsQ0FBYVgsT0FBYixDQUFqQixJQUEyQ0ksWUFBWSxDQUFDUSxHQUFiLEVBQTNDLElBQWlFLEVBQXRGO0lBQ0EsSUFBTUMsV0FBVyxHQUFHLEtBQUtDLGlCQUFMLENBQXVCZCxPQUF2QixFQUFnQ0MsT0FBTyxDQUFDVSxJQUF4QyxLQUFpREYsTUFBTSxDQUFDZCxXQUE1RSxDQWxCd0IsQ0FvQnhCOztJQUNBLElBQUlvQixNQUFNLEdBQUcseUNBQWI7SUFDQSxJQUFNQyxTQUFTLEdBQUcsRUFBbEIsQ0F0QndCLENBd0J4Qjs7SUFDQSxJQUFJUCxNQUFNLENBQUNqQixJQUFQLElBQWVpQixNQUFNLENBQUNqQixJQUFQLEtBQWdCLEtBQW5DLEVBQTBDO01BQ3RDd0IsU0FBUyxDQUFDeEIsSUFBVixHQUFpQmlCLE1BQU0sQ0FBQ2pCLElBQXhCO0lBQ0gsQ0EzQnVCLENBNkJ4Qjs7O0lBQ0EsSUFBSWlCLE1BQU0sQ0FBQ2hCLGlCQUFQLElBQTRCZ0IsTUFBTSxDQUFDaEIsaUJBQVAsQ0FBeUJhLE1BQXpCLEdBQWtDLENBQWxFLEVBQXFFO01BQ2pFVSxTQUFTLENBQUNDLE9BQVYsR0FBb0JSLE1BQU0sQ0FBQ2hCLGlCQUFQLENBQXlCeUIsSUFBekIsQ0FBOEIsR0FBOUIsQ0FBcEI7SUFDSCxDQWhDdUIsQ0FrQ3hCOzs7SUFDQSxJQUFJVCxNQUFNLENBQUNmLFlBQVgsRUFBeUI7TUFDckJzQixTQUFTLENBQUN0QixZQUFWLEdBQXlCLE1BQXpCO0lBQ0gsQ0FyQ3VCLENBdUN4Qjs7O0lBQ0EsSUFBTXlCLGNBQWMsR0FBRztNQUNuQkosTUFBTSxFQUFFQSxNQURXO01BRW5CQyxTQUFTLEVBQUVBLFNBRlE7TUFHbkJyQixXQUFXLEVBQUVjLE1BQU0sQ0FBQ2QsV0FBUCxJQUFzQixLQUFLeUIsb0JBQUwsQ0FBMEJYLE1BQU0sQ0FBQ2pCLElBQWpDLENBSGhCO01BSW5CO01BQ0E2QixVQUFVLEVBQUUsU0FBWkEsVUFBWSxDQUFDQyxRQUFELEVBQWM7UUFDdEIsT0FBTyxLQUFJLENBQUNDLHdCQUFMLENBQThCRCxRQUE5QixFQUF3Q2IsTUFBeEMsQ0FBUDtNQUNILENBUGtCO01BU25CWixRQUFRLEVBQUUsU0FBVkEsUUFBVSxDQUFDMkIsS0FBRCxFQUFRQyxJQUFSLEVBQWNDLE9BQWQsRUFBMEI7UUFDaEMsS0FBSSxDQUFDQyxxQkFBTCxDQUEyQjNCLE9BQTNCLEVBQW9Dd0IsS0FBcEMsRUFBMkNDLElBQTNDLEVBQWlEQyxPQUFqRCxFQUEwRGpCLE1BQTFEO01BQ0g7SUFYa0IsQ0FBdkIsQ0F4Q3dCLENBc0R4QjtJQUNBOztJQUNBLElBQU1tQixZQUFZLEdBQUczQixPQUFPLENBQUNVLElBQVIsSUFBZ0IsRUFBckMsQ0F4RHdCLENBMER4Qjs7SUFDQVEsY0FBYyxDQUFDVSxTQUFmLEdBQTJCO01BQ3ZCQyxJQUFJLEVBQUUsS0FBS0M7SUFEWSxDQUEzQixDQTNEd0IsQ0ErRHhCOztJQUNBWixjQUFjLENBQUN2QixpQkFBZixJQUFvQyxRQUFwQyw0QkFBa0RhLE1BQU0sQ0FBQ2IsaUJBQVAsSUFBNEIsRUFBOUU7SUFFQW9DLHNCQUFzQixDQUFDQyxhQUF2QixDQUFxQ2pDLE9BQXJDLEVBQThDNEIsWUFBOUMsRUFBNERULGNBQTVELEVBbEV3QixDQW9FeEI7O0lBQ0EsSUFBTWUsUUFBUSxHQUFHO01BQ2JsQyxPQUFPLEVBQVBBLE9BRGE7TUFFYlMsTUFBTSxFQUFOQSxNQUZhO01BR2JDLFlBQVksRUFBWkEsWUFIYTtNQUliRyxXQUFXLEVBQVhBLFdBSmE7TUFLYlQsWUFBWSxFQUFaQTtJQUxhLENBQWpCLENBckV3QixDQTZFeEI7O0lBQ0EsS0FBS2YsU0FBTCxDQUFlOEMsR0FBZixDQUFtQm5DLE9BQW5CLEVBQTRCa0MsUUFBNUI7SUFFQSxPQUFPQSxRQUFQO0VBQ0gsQ0E5R3FCOztFQWdIdEI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSXBCLGlCQXZIc0IsV0F1SHRCQSxpQkF2SHNCLENBdUhKZCxPQXZISSxFQXVIS1csSUF2SEwsRUF1SFc7SUFDN0IsSUFBSUEsSUFBSSxJQUFJQSxJQUFJLFdBQUlYLE9BQUosZ0JBQWhCLEVBQTBDO01BQ3RDLE9BQU9XLElBQUksV0FBSVgsT0FBSixnQkFBWDtJQUNILENBSDRCLENBSzdCOzs7SUFDQSxJQUFNb0MsU0FBUyxHQUFHL0IsQ0FBQyxZQUFLTCxPQUFMLGVBQW5COztJQUNBLElBQUlvQyxTQUFTLENBQUM5QixNQUFkLEVBQXNCO01BQ2xCLElBQU0rQixLQUFLLEdBQUdELFNBQVMsQ0FBQ0UsSUFBVixDQUFlLHFCQUFmLENBQWQ7O01BQ0EsSUFBSUQsS0FBSyxDQUFDL0IsTUFBTixJQUFnQitCLEtBQUssQ0FBQ1osSUFBTixHQUFhYyxJQUFiLEVBQXBCLEVBQXlDO1FBQ3JDLE9BQU9GLEtBQUssQ0FBQ0csSUFBTixFQUFQO01BQ0g7SUFDSjs7SUFFRCxPQUFPLElBQVA7RUFDSCxDQXRJcUI7O0VBd0l0QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSXBCLG9CQTlJc0IsV0E4SXRCQSxvQkE5SXNCLENBOElENUIsSUE5SUMsRUE4SUs7SUFDdkIsUUFBUUEsSUFBUjtNQUNJLEtBQUssU0FBTDtRQUNJLE9BQU9pRCxlQUFlLENBQUNDLGtCQUF2Qjs7TUFDSixLQUFLLFVBQUw7UUFDSSxPQUFPRCxlQUFlLENBQUNFLDBCQUF2Qjs7TUFDSixLQUFLLE9BQUw7UUFDSSxPQUFPRixlQUFlLENBQUNHLHVCQUF2Qjs7TUFDSjtRQUNJLE9BQU9ILGVBQWUsQ0FBQ0Msa0JBQXZCO0lBUlI7RUFVSCxDQXpKcUI7O0VBMkp0QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJbkIsd0JBbEtzQixXQWtLdEJBLHdCQWxLc0IsQ0FrS0dELFFBbEtILEVBa0thYixNQWxLYixFQWtLcUI7SUFDdkMsSUFBSSxDQUFDYSxRQUFRLENBQUN1QixNQUFULElBQW1CdkIsUUFBUSxDQUFDd0IsT0FBN0IsS0FBeUN4QixRQUFRLENBQUNYLElBQWxELElBQTBEb0MsS0FBSyxDQUFDQyxPQUFOLENBQWMxQixRQUFRLENBQUNYLElBQXZCLENBQTlELEVBQTRGO01BQ3hGLElBQU1zQyxnQkFBZ0IsR0FBRzNCLFFBQVEsQ0FBQ1gsSUFBVCxDQUFjdUMsR0FBZCxDQUFrQixVQUFBQyxJQUFJLEVBQUk7UUFDL0MsSUFBSUMsV0FBVyxHQUFHRCxJQUFJLENBQUNFLFNBQUwsSUFBa0JGLElBQUksQ0FBQ0csSUFBdkIsSUFBK0JILElBQUksQ0FBQzFCLElBQXBDLElBQTRDMEIsSUFBSSxDQUFDM0IsS0FBbkUsQ0FEK0MsQ0FHL0M7O1FBQ0EsSUFBSTRCLFdBQVcsSUFBSSxPQUFPRyxhQUFQLEtBQXlCLFdBQTVDLEVBQXlEO1VBQ3JESCxXQUFXLEdBQUdHLGFBQWEsQ0FBQ0MsNEJBQWQsQ0FBMkNKLFdBQTNDLENBQWQ7UUFDSDs7UUFFRCxPQUFPO1VBQ0g1QixLQUFLLEVBQUUyQixJQUFJLENBQUMzQixLQUFMLElBQWMyQixJQUFJLENBQUNNLEVBRHZCO1VBRUhoQyxJQUFJLEVBQUUyQixXQUZIO1VBR0hFLElBQUksRUFBRUYsV0FISDtVQUlINUQsSUFBSSxFQUFFMkQsSUFBSSxDQUFDM0QsSUFBTCxJQUFhLEVBSmhCO1VBS0hrRSxhQUFhLEVBQUVQLElBQUksQ0FBQ08sYUFBTCxJQUFzQixFQUxsQztVQU1IQyxRQUFRLEVBQUVSLElBQUksQ0FBQ1EsUUFBTCxJQUFpQjtRQU54QixDQUFQO01BUUgsQ0FoQndCLENBQXpCO01Ba0JBLE9BQU87UUFDSGIsT0FBTyxFQUFFLElBRE47UUFFSGMsT0FBTyxFQUFFWDtNQUZOLENBQVA7SUFJSDs7SUFFRCxPQUFPO01BQ0hILE9BQU8sRUFBRSxLQUROO01BRUhjLE9BQU8sRUFBRTtJQUZOLENBQVA7RUFJSCxDQWhNcUI7O0VBa010QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSWpDLHFCQTNNc0IsV0EyTXRCQSxxQkEzTXNCLENBMk1BM0IsT0EzTUEsRUEyTVN3QixLQTNNVCxFQTJNZ0JDLElBM01oQixFQTJNc0JDLE9BM010QixFQTJNK0JqQixNQTNNL0IsRUEyTXVDO0lBQ3pELElBQU15QixRQUFRLEdBQUcsS0FBSzdDLFNBQUwsQ0FBZWMsR0FBZixDQUFtQkgsT0FBbkIsQ0FBakI7SUFDQSxJQUFJLENBQUNrQyxRQUFMLEVBQWUsT0FGMEMsQ0FJekQ7O0lBQ0FBLFFBQVEsQ0FBQ3hCLFlBQVQsR0FBd0JjLEtBQXhCO0lBQ0FVLFFBQVEsQ0FBQ3JCLFdBQVQsR0FBdUJZLElBQXZCLENBTnlELENBUXpEOztJQUNBLElBQU1yQixZQUFZLEdBQUdDLENBQUMsWUFBS0wsT0FBTCxFQUF0Qjs7SUFDQSxJQUFJSSxZQUFZLENBQUNFLE1BQWpCLEVBQXlCO01BQ3JCRixZQUFZLENBQUNRLEdBQWIsQ0FBaUJZLEtBQWpCO0lBQ0gsQ0Fad0QsQ0FjekQ7OztJQUNBLElBQUksT0FBT2YsTUFBTSxDQUFDWixRQUFkLEtBQTJCLFVBQS9CLEVBQTJDO01BQ3ZDWSxNQUFNLENBQUNaLFFBQVAsQ0FBZ0IyQixLQUFoQixFQUF1QkMsSUFBdkIsRUFBNkJDLE9BQTdCO0lBQ0gsQ0FqQndELENBbUJ6RDs7O0lBQ0EsSUFBSSxPQUFPbUMsSUFBUCxLQUFnQixXQUFoQixJQUErQkEsSUFBSSxDQUFDQyxXQUF4QyxFQUFxRDtNQUNqREQsSUFBSSxDQUFDQyxXQUFMO0lBQ0g7RUFDSixDQWxPcUI7O0VBb090QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0kvQixrQkE1T3NCLFdBNE90QkEsa0JBNU9zQixDQTRPSFQsUUE1T0csRUE0T095QyxNQTVPUCxFQTRPZTtJQUNqQyxJQUFNQyxNQUFNLEdBQUcxQyxRQUFRLENBQUN5QyxNQUFNLENBQUNDLE1BQVIsQ0FBUixJQUEyQixFQUExQztJQUNBLElBQUl4QixJQUFJLEdBQUcsRUFBWDtJQUNBLElBQUl5QixPQUFPLEdBQUcsRUFBZCxDQUhpQyxDQUtqQzs7SUFDQTVELENBQUMsQ0FBQzZELElBQUYsQ0FBT0YsTUFBUCxFQUFlLFVBQUNHLEtBQUQsRUFBUUMsTUFBUixFQUFtQjtNQUM5QixJQUFNNUMsS0FBSyxHQUFHNEMsTUFBTSxDQUFDTCxNQUFNLENBQUN2QyxLQUFSLENBQU4sSUFBd0IsRUFBdEM7TUFDQSxJQUFNQyxJQUFJLEdBQUcyQyxNQUFNLENBQUNMLE1BQU0sQ0FBQ3RDLElBQVIsQ0FBTixJQUF1QjJDLE1BQU0sQ0FBQ0wsTUFBTSxDQUFDVCxJQUFSLENBQTdCLElBQThDLEVBQTNEO01BQ0EsSUFBTTlELElBQUksR0FBRzRFLE1BQU0sQ0FBQzVFLElBQVAsSUFBZSxFQUE1QjtNQUNBLElBQU1rRSxhQUFhLEdBQUdVLE1BQU0sQ0FBQ1YsYUFBUCxJQUF3QixFQUE5QyxDQUo4QixDQU05Qjs7TUFDQSxJQUFJbEUsSUFBSSxLQUFLeUUsT0FBYixFQUFzQjtRQUNsQkEsT0FBTyxHQUFHekUsSUFBVjtRQUNBZ0QsSUFBSSxJQUFJLDZCQUFSO1FBQ0FBLElBQUksSUFBSSx3QkFBUjtRQUNBQSxJQUFJLElBQUksNkJBQVI7UUFDQUEsSUFBSSxJQUFJa0IsYUFBUjtRQUNBbEIsSUFBSSxJQUFJLFFBQVI7TUFDSCxDQWQ2QixDQWdCOUI7TUFDQTs7O01BQ0EsSUFBTTZCLFNBQVMsR0FBRzVDLElBQUkseUJBQWlCOEIsYUFBYSxDQUFDZSxVQUFkLENBQXlCN0MsSUFBekIsQ0FBakIsVUFBcUQsRUFBM0U7TUFDQSxJQUFNOEMsYUFBYSxHQUFHSCxNQUFNLENBQUNULFFBQVAsR0FBa0IsV0FBbEIsR0FBZ0MsRUFBdEQ7TUFFQW5CLElBQUksMkJBQW1CK0IsYUFBbkIsaUNBQXFEbkYsaUJBQWlCLENBQUNrRixVQUFsQixDQUE2QjlDLEtBQTdCLENBQXJELGVBQTRGNkMsU0FBNUYsTUFBSjtNQUNBN0IsSUFBSSxJQUFJZixJQUFSLENBdEI4QixDQXNCaEI7O01BQ2RlLElBQUksSUFBSSxRQUFSO0lBQ0gsQ0F4QkQ7SUEwQkEsT0FBT0EsSUFBUDtFQUNILENBN1FxQjs7RUErUXRCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSWdDLFFBdlJzQixXQXVSdEJBLFFBdlJzQixDQXVSYnhFLE9BdlJhLEVBdVJKd0IsS0F2UkksRUF1UmdCO0lBQUEsSUFBYkMsSUFBYSx1RUFBTixJQUFNO0lBQ2xDLElBQU1TLFFBQVEsR0FBRyxLQUFLN0MsU0FBTCxDQUFlYyxHQUFmLENBQW1CSCxPQUFuQixDQUFqQjs7SUFDQSxJQUFJLENBQUNrQyxRQUFMLEVBQWU7TUFDWDNCLE9BQU8sQ0FBQ0MsSUFBUiw0REFBaUVSLE9BQWpFO01BQ0E7SUFDSCxDQUxpQyxDQU9sQzs7O0lBQ0EsSUFBTUksWUFBWSxHQUFHQyxDQUFDLFlBQUtMLE9BQUwsRUFBdEI7O0lBQ0EsSUFBSUksWUFBWSxDQUFDRSxNQUFqQixFQUF5QjtNQUNyQkYsWUFBWSxDQUFDUSxHQUFiLENBQWlCWSxLQUFqQjtJQUNILENBWGlDLENBYWxDOzs7SUFDQSxJQUFNWSxTQUFTLEdBQUcvQixDQUFDLFlBQUtMLE9BQUwsZUFBbkI7O0lBQ0EsSUFBSW9DLFNBQVMsQ0FBQzlCLE1BQWQsRUFBc0I7TUFDbEI7TUFDQSxJQUFJa0IsS0FBSyxLQUFLLEVBQVYsSUFBZ0JBLEtBQUssS0FBSyxJQUE5QixFQUFvQztRQUNoQztRQUNBWSxTQUFTLENBQUNxQyxRQUFWLENBQW1CLE9BQW5CO1FBQ0EsSUFBTUMsWUFBWSxHQUFHdEMsU0FBUyxDQUFDRSxJQUFWLENBQWUsT0FBZixDQUFyQjs7UUFDQSxJQUFJb0MsWUFBWSxDQUFDcEUsTUFBakIsRUFBeUI7VUFDckI7VUFDQW9FLFlBQVksQ0FBQ0MsUUFBYixDQUFzQixTQUF0QjtRQUNIO01BQ0osQ0FSRCxDQVNBO01BVEEsS0FVSyxJQUFJbEQsSUFBSSxLQUFLLElBQVQsSUFBaUJBLElBQUksS0FBSyxFQUE5QixFQUFrQztRQUNuQztRQUNBLElBQU1tRCxLQUFLLEdBQUd4QyxTQUFTLENBQUNFLElBQVYsQ0FBZSxPQUFmLENBQWQ7UUFDQSxJQUFNdUMsWUFBWSxHQUFHRCxLQUFLLENBQUN0QyxJQUFOLDhCQUFnQ2QsS0FBaEMsU0FBckI7O1FBRUEsSUFBSSxDQUFDcUQsWUFBWSxDQUFDdkUsTUFBZCxJQUF3QmtCLEtBQUssS0FBSyxFQUF0QyxFQUEwQztVQUN0QztVQUNBLElBQU1zRCxTQUFTLEdBQUcsS0FBS1IsVUFBTCxDQUFnQjlDLEtBQWhCLENBQWxCO1VBQ0EsSUFBTXVELFFBQVEsR0FBRyxPQUFPeEIsYUFBUCxLQUF5QixXQUF6QixHQUNYQSxhQUFhLENBQUNDLDRCQUFkLENBQTJDL0IsSUFBM0MsQ0FEVyxHQUVYQSxJQUZOO1VBR0FtRCxLQUFLLENBQUNJLE1BQU4sNENBQThDRixTQUE5Qyw0QkFBdUV2QixhQUFhLENBQUNlLFVBQWQsQ0FBeUJTLFFBQXpCLENBQXZFLGdCQUE4R0EsUUFBOUc7UUFDSCxDQVprQyxDQWNuQzs7O1FBQ0EzQyxTQUFTLENBQUNxQyxRQUFWLENBQW1CLGNBQW5CLEVBQW1DakQsS0FBbkMsRUFmbUMsQ0FpQm5DOztRQUNBLElBQU1rRCxhQUFZLEdBQUd0QyxTQUFTLENBQUNFLElBQVYsQ0FBZSxPQUFmLENBQXJCOztRQUNBLElBQUlvQyxhQUFZLENBQUNwRSxNQUFqQixFQUF5QjtVQUNyQm9FLGFBQVksQ0FBQ2xDLElBQWIsQ0FBa0JlLGFBQWEsQ0FBQzBCLDZCQUFkLENBQTRDeEQsSUFBNUMsQ0FBbEIsRUFEcUIsQ0FFckI7OztVQUNBaUQsYUFBWSxDQUFDUSxXQUFiLENBQXlCLFNBQXpCO1FBQ0g7TUFDSixDQXhCSSxNQXdCRTtRQUNIO1FBQ0E5QyxTQUFTLENBQUNxQyxRQUFWLENBQW1CLGNBQW5CLEVBQW1DakQsS0FBbkMsRUFGRyxDQUdIOztRQUNBLElBQU1rRCxjQUFZLEdBQUd0QyxTQUFTLENBQUNFLElBQVYsQ0FBZSxPQUFmLENBQXJCOztRQUNBLElBQUlvQyxjQUFZLENBQUNwRSxNQUFqQixFQUF5QjtVQUNyQm9FLGNBQVksQ0FBQ1EsV0FBYixDQUF5QixTQUF6QjtRQUNIO01BQ0o7SUFDSixDQTVEaUMsQ0E4RGxDOzs7SUFDQWhELFFBQVEsQ0FBQ3hCLFlBQVQsR0FBd0JjLEtBQXhCO0lBQ0FVLFFBQVEsQ0FBQ3JCLFdBQVQsR0FBdUJZLElBQUksSUFBSSxFQUEvQixDQWhFa0MsQ0FrRWxDOztJQUNBckIsWUFBWSxDQUFDK0UsT0FBYixDQUFxQixRQUFyQixFQW5Fa0MsQ0FxRWxDOztJQUNBLElBQUksT0FBT3RCLElBQVAsS0FBZ0IsV0FBaEIsSUFBK0JBLElBQUksQ0FBQ0MsV0FBeEMsRUFBcUQ7TUFDakRELElBQUksQ0FBQ0MsV0FBTDtJQUNIO0VBQ0osQ0FoV3FCOztFQWtXdEI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSXNCLE9BeldzQixXQXlXdEJBLE9BeldzQixDQXlXZHBGLE9BeldjLEVBeVdMeUIsSUF6V0ssRUF5V0M7SUFDbkIsSUFBTVMsUUFBUSxHQUFHLEtBQUs3QyxTQUFMLENBQWVjLEdBQWYsQ0FBbUJILE9BQW5CLENBQWpCOztJQUNBLElBQUksQ0FBQ2tDLFFBQUwsRUFBZTtNQUNYM0IsT0FBTyxDQUFDQyxJQUFSLDREQUFpRVIsT0FBakU7TUFDQTtJQUNIOztJQUVELElBQU1vQyxTQUFTLEdBQUcvQixDQUFDLFlBQUtMLE9BQUwsZUFBbkI7O0lBQ0EsSUFBSW9DLFNBQVMsQ0FBQzlCLE1BQWQsRUFBc0I7TUFDbEIsSUFBTW9FLFlBQVksR0FBR3RDLFNBQVMsQ0FBQ0UsSUFBVixDQUFlLE9BQWYsQ0FBckI7O01BQ0EsSUFBSW9DLFlBQVksQ0FBQ3BFLE1BQWpCLEVBQXlCO1FBQ3JCO1FBQ0EsSUFBTXlFLFFBQVEsR0FBRyxPQUFPeEIsYUFBUCxLQUF5QixXQUF6QixHQUNYQSxhQUFhLENBQUNDLDRCQUFkLENBQTJDL0IsSUFBM0MsQ0FEVyxHQUVYQSxJQUZOO1FBR0FpRCxZQUFZLENBQUNsQyxJQUFiLENBQWtCdUMsUUFBbEIsRUFMcUIsQ0FNckI7O1FBQ0FMLFlBQVksQ0FBQ1EsV0FBYixDQUF5QixTQUF6QjtRQUNBaEQsUUFBUSxDQUFDckIsV0FBVCxHQUF1QlksSUFBdkI7TUFDSDtJQUNKO0VBQ0osQ0E5WHFCOztFQWdZdEI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0k0RCxRQXRZc0IsV0FzWXRCQSxRQXRZc0IsQ0FzWWJyRixPQXRZYSxFQXNZSjtJQUNkLElBQU1rQyxRQUFRLEdBQUcsS0FBSzdDLFNBQUwsQ0FBZWMsR0FBZixDQUFtQkgsT0FBbkIsQ0FBakI7SUFDQSxPQUFPa0MsUUFBUSxHQUFHQSxRQUFRLENBQUN4QixZQUFaLEdBQTJCLElBQTFDO0VBQ0gsQ0F6WXFCOztFQTJZdEI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtFQUNJNEUsS0FoWnNCLFdBZ1p0QkEsS0FoWnNCLENBZ1poQnRGLE9BaFpnQixFQWdaUDtJQUNYLElBQU1rQyxRQUFRLEdBQUcsS0FBSzdDLFNBQUwsQ0FBZWMsR0FBZixDQUFtQkgsT0FBbkIsQ0FBakI7O0lBQ0EsSUFBSWtDLFFBQUosRUFBYztNQUNWO01BQ0FGLHNCQUFzQixDQUFDc0QsS0FBdkIsQ0FBNkJ0RixPQUE3QixFQUZVLENBSVY7O01BQ0EsSUFBTW9DLFNBQVMsR0FBRy9CLENBQUMsWUFBS0wsT0FBTCxlQUFuQjs7TUFDQSxJQUFJb0MsU0FBUyxDQUFDOUIsTUFBZCxFQUFzQjtRQUNsQixJQUFNb0UsWUFBWSxHQUFHdEMsU0FBUyxDQUFDRSxJQUFWLENBQWUsT0FBZixDQUFyQjs7UUFDQSxJQUFJb0MsWUFBWSxDQUFDcEUsTUFBakIsRUFBeUI7VUFDckJvRSxZQUFZLENBQUNDLFFBQWIsQ0FBc0IsU0FBdEI7UUFDSDtNQUNKLENBWFMsQ0FhVjs7O01BQ0F6QyxRQUFRLENBQUN4QixZQUFULEdBQXdCLElBQXhCO01BQ0F3QixRQUFRLENBQUNyQixXQUFULEdBQXVCLElBQXZCO0lBQ0g7RUFDSixDQW5hcUI7O0VBcWF0QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0VBQ0kwRSxPQTFhc0IsV0EwYXRCQSxPQTFhc0IsQ0EwYWR2RixPQTFhYyxFQTBhTDtJQUNiLElBQU1vQyxTQUFTLEdBQUcvQixDQUFDLFlBQUtMLE9BQUwsZUFBbkI7O0lBQ0EsSUFBSW9DLFNBQVMsQ0FBQzlCLE1BQWQsRUFBc0I7TUFDbEI7TUFDQSxJQUFJRCxDQUFDLENBQUNtRixRQUFGLENBQVdDLFFBQVgsRUFBcUJyRCxTQUFTLENBQUMsQ0FBRCxDQUE5QixDQUFKLEVBQXdDO1FBQ3BDO1FBQ0FBLFNBQVMsQ0FBQ3FDLFFBQVYsQ0FBbUIsTUFBbkI7UUFDQXJDLFNBQVMsQ0FBQ3FDLFFBQVYsQ0FBbUI7VUFDZmlCLE1BQU0sRUFBRTtRQURPLENBQW5CO1FBR0F0RCxTQUFTLENBQUNxQyxRQUFWLENBQW1CLFNBQW5CO01BQ0g7SUFDSjtFQUNKLENBdmJxQjs7RUF5YnRCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7RUFDSWtCLFVBOWJzQixXQThidEJBLFVBOWJzQixHQThiRTtJQUFBLElBQWJuRyxJQUFhLHVFQUFOLElBQU07O0lBQ3BCLElBQUlBLElBQUosRUFBVTtNQUNOO01BQ0F3QyxzQkFBc0IsQ0FBQzRELGFBQXZCLENBQXFDLHlDQUFyQyxFQUFnRjtRQUFFcEcsSUFBSSxFQUFKQTtNQUFGLENBQWhGO0lBQ0gsQ0FIRCxNQUdPO01BQ0g7TUFDQXdDLHNCQUFzQixDQUFDNEQsYUFBdkIsQ0FBcUMseUNBQXJDO0lBQ0g7RUFDSixDQXRjcUI7O0VBd2N0QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0VBQ0lDLFVBN2NzQixXQTZjdEJBLFVBN2NzQixHQTZjRTtJQUFBOztJQUFBLElBQWJyRyxJQUFhLHVFQUFOLElBQU07SUFDcEI7SUFDQSxLQUFLbUcsVUFBTCxDQUFnQm5HLElBQWhCLEVBRm9CLENBSXBCOztJQUNBLEtBQUtILFNBQUwsQ0FBZXlHLE9BQWYsQ0FBdUIsVUFBQzVELFFBQUQsRUFBV2xDLE9BQVgsRUFBdUI7TUFDMUMsSUFBSSxDQUFDUixJQUFELElBQVMwQyxRQUFRLENBQUN6QixNQUFULENBQWdCakIsSUFBaEIsS0FBeUJBLElBQXRDLEVBQTRDO1FBQ3hDO1FBQ0F3QyxzQkFBc0IsQ0FBQ3NELEtBQXZCLENBQTZCdEYsT0FBN0IsRUFGd0MsQ0FJeEM7O1FBQ0EsTUFBSSxDQUFDdUYsT0FBTCxDQUFhdkYsT0FBYjtNQUNIO0lBQ0osQ0FSRDtFQVNILENBM2RxQjs7RUE2ZHRCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJK0YsZ0JBbmVzQixXQW1ldEJBLGdCQW5lc0IsQ0FtZUwvRixPQW5lSyxFQW1lNEI7SUFBQSxJQUF4QlAsaUJBQXdCLHVFQUFKLEVBQUk7SUFDOUMsSUFBTXlDLFFBQVEsR0FBRyxLQUFLN0MsU0FBTCxDQUFlYyxHQUFmLENBQW1CSCxPQUFuQixDQUFqQjs7SUFDQSxJQUFJLENBQUNrQyxRQUFMLEVBQWU7TUFDWDNCLE9BQU8sQ0FBQ0MsSUFBUiw0REFBaUVSLE9BQWpFO01BQ0E7SUFDSCxDQUw2QyxDQU85Qzs7O0lBQ0FrQyxRQUFRLENBQUN6QixNQUFULENBQWdCaEIsaUJBQWhCLEdBQW9DQSxpQkFBcEMsQ0FSOEMsQ0FVOUM7O0lBQ0EsSUFBTXVHLFFBQVEsR0FBRyxLQUFLQyxnQkFBTCxDQUFzQi9ELFFBQVEsQ0FBQ3pCLE1BQS9CLENBQWpCO0lBQ0F1QixzQkFBc0IsQ0FBQzRELGFBQXZCLENBQXFDLHlDQUFyQyxFQUFnRkksUUFBaEYsRUFaOEMsQ0FjOUM7O0lBQ0EsS0FBS1QsT0FBTCxDQUFhdkYsT0FBYjtFQUNILENBbmZxQjs7RUFxZnRCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJaUcsZ0JBM2ZzQixXQTJmdEJBLGdCQTNmc0IsQ0EyZkx4RixNQTNmSyxFQTJmRztJQUNyQixJQUFNeUYsV0FBVyxHQUFHLEVBQXBCOztJQUVBLElBQUl6RixNQUFNLENBQUNqQixJQUFQLElBQWVpQixNQUFNLENBQUNqQixJQUFQLEtBQWdCLEtBQW5DLEVBQTBDO01BQ3RDMEcsV0FBVyxDQUFDMUcsSUFBWixHQUFtQmlCLE1BQU0sQ0FBQ2pCLElBQTFCO0lBQ0g7O0lBRUQsSUFBSWlCLE1BQU0sQ0FBQ2hCLGlCQUFQLElBQTRCZ0IsTUFBTSxDQUFDaEIsaUJBQVAsQ0FBeUJhLE1BQXpCLEdBQWtDLENBQWxFLEVBQXFFO01BQ2pFNEYsV0FBVyxDQUFDakYsT0FBWixHQUFzQlIsTUFBTSxDQUFDaEIsaUJBQVAsQ0FBeUJ5QixJQUF6QixDQUE4QixHQUE5QixDQUF0QjtJQUNIOztJQUVELE9BQU9nRixXQUFQO0VBQ0gsQ0F2Z0JxQjs7RUF5Z0J0QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0VBQ0lDLE9BOWdCc0IsV0E4Z0J0QkEsT0E5Z0JzQixDQThnQmRuRyxPQTlnQmMsRUE4Z0JMO0lBQ2IsSUFBTWtDLFFBQVEsR0FBRyxLQUFLN0MsU0FBTCxDQUFlYyxHQUFmLENBQW1CSCxPQUFuQixDQUFqQjs7SUFDQSxJQUFJa0MsUUFBSixFQUFjO01BQ1Y7TUFDQSxLQUFLN0MsU0FBTCxXQUFzQlcsT0FBdEI7SUFDSDtFQUNKLENBcGhCcUI7O0VBc2hCdEI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtFQUNJc0UsVUEzaEJzQixXQTJoQnRCQSxVQTNoQnNCLENBMmhCWDdDLElBM2hCVyxFQTJoQkw7SUFDYixJQUFNMkUsR0FBRyxHQUFHWCxRQUFRLENBQUNZLGFBQVQsQ0FBdUIsS0FBdkIsQ0FBWjtJQUNBRCxHQUFHLENBQUNFLFdBQUosR0FBa0I3RSxJQUFsQjtJQUNBLE9BQU8yRSxHQUFHLENBQUNHLFNBQVg7RUFDSDtBQS9oQnFCLENBQTFCLEMsQ0FraUJBOztBQUNBLElBQUksT0FBT0MsTUFBUCxLQUFrQixXQUFsQixJQUFpQ0EsTUFBTSxDQUFDQyxPQUE1QyxFQUFxRDtFQUNqREQsTUFBTSxDQUFDQyxPQUFQLEdBQWlCckgsaUJBQWpCO0FBQ0giLCJpZ25vcmVMaXN0IjpbXX0=