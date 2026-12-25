"use strict";

function _typeof(o) { "@babel/helpers - typeof"; return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function (o) { return typeof o; } : function (o) { return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o; }, _typeof(o); }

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

/* global globalRootUrl, sessionStorage, PbxApi, globalTranslate, SecurityUtils, PbxApiClient, Config, ExtensionsAPI */

/**
 * ExtensionsAPI - REST API v3 client for extensions management
 *
 * Provides a clean interface for extensions operations using the new RESTful API.
 * Extensions serve as read-only aggregator of numbers from various sources:
 * - Employees (internal and mobile numbers)
 * - IVR Menus, Call Queues, Conference Rooms
 * - Dial Plan Applications, System extensions
 *
 * @class ExtensionsAPI
 */
var ExtensionsAPI = new PbxApiClient({
  endpoint: '/pbxcore/api/v3/extensions',
  customMethods: {
    getForSelect: ':getForSelect',
    available: ':available',
    getPhonesRepresent: ':getPhonesRepresent',
    getPhoneRepresent: ':getPhoneRepresent'
  }
}); // Add method aliases and utility functions to ExtensionsAPI

Object.assign(ExtensionsAPI, {
  // Debounce timeout storage for different CSS classes
  debounceTimeouts: {},

  /**
   * Check if CDR caller name is a meaningful name (not just digits)
   * @param {string} cdrName - The caller name from CDR
   * @param {string} number - The phone number being displayed
   * @returns {boolean} True if the name is meaningful and should be displayed
   */
  isUsableCdrName: function isUsableCdrName(cdrName, number) {
    return cdrName && cdrName.length > 0 && cdrName !== number && !/^\d+$/.test(cdrName);
  },

  /**
   * Build HTML representation with CDR caller name and muted number
   * @param {string} cdrName - The caller name from CDR (will be HTML-escaped)
   * @param {string} number - The phone number
   * @returns {string} Safe HTML string
   */
  buildCdrNameHtml: function buildCdrNameHtml(cdrName, number) {
    var safeName = SecurityUtils.escapeHtml(cdrName);
    var safeNumber = SecurityUtils.escapeHtml(number); // title carries the full name so it stays readable when the CSS ellipsis truncates it

    return "<span class=\"cdr-caller-name\" title=\"".concat(safeName, "\">").concat(safeName, "</span> <span class=\"cdr-number\">").concat(safeNumber, "</span>");
  },

  /**
   * sessionStorage key prefix for phone representations. The cache holds API answers only;
   * the prefix also leaves behind entries older builds wrote under the bare number (a CDR
   * name pinned to the number, or the bare number over an employee's representation).
   */
  REPRESENT_CACHE_PREFIX: 'phoneRepresent:v3:',

  /**
   * Read a cached API representation of a number.
   * @param {string} number - The phone number
   * @returns {string|null} The cached representation, or null when absent or unreadable
   */
  getCachedRepresent: function getCachedRepresent(number) {
    try {
      return sessionStorage.getItem(ExtensionsAPI.REPRESENT_CACHE_PREFIX + number);
    } catch (e) {
      return null;
    }
  },

  /**
   * Cache an API representation of a number.
   * @param {string} number - The phone number
   * @param {string|string[]} represent - The API answer (a string or an array of strings)
   * @returns {string} The normalized representation
   */
  setCachedRepresent: function setCachedRepresent(number, represent) {
    var normalized = Array.isArray(represent) ? represent[0] || number : represent || number;

    try {
      sessionStorage.setItem(ExtensionsAPI.REPRESENT_CACHE_PREFIX + number, normalized);
    } catch (e) {// Storage unavailable or full: rendering does not depend on the cache
    }

    return normalized;
  },

  /**
   * Drop every cached representation, e.g. after an extension was deleted or changed: the API
   * answer outranks the CDR name, so a stale entry would be shown on every row of that number.
   */
  clearRepresentCache: function clearRepresentCache() {
    try {
      var staleKeys = [];

      for (var i = 0; i < sessionStorage.length; i += 1) {
        var key = sessionStorage.key(i);

        if (key !== null && key.indexOf(ExtensionsAPI.REPRESENT_CACHE_PREFIX) === 0) {
          staleKeys.push(key);
        }
      }

      $.each(staleKeys, function (index, key) {
        return sessionStorage.removeItem(key);
      });
    } catch (e) {// Storage unavailable: nothing cached, nothing to drop
    }
  },

  /**
   * Render a number with its representation. The API answer wins; the row's CDR name is shown
   * only when the API knows nothing but the number itself (external or unknown numbers).
   * The CDR-enriched HTML goes to the DOM only: it belongs to this row, not to the number.
   * @param {HTMLElement} el - The element showing the number
   * @param {string|null} represent - The API representation, or null when the API returned none
   * @param {string} number - The phone number
   */
  renderRepresent: function renderRepresent(el, represent, number) {
    if (represent && represent !== number) {
      $(el).html(SecurityUtils.sanitizeObjectRepresentations(represent));
      return;
    }

    var cdrName = $(el).attr('data-cdr-name');

    if (ExtensionsAPI.isUsableCdrName(cdrName, number)) {
      $(el).html(ExtensionsAPI.buildCdrNameHtml(cdrName, number));
    }
  },

  /**
   * Get extensions for select dropdown (alias for getForSelect custom method)
   * @param {string} type - Type of extensions ('all', 'internal', 'phones', 'routing')
   * @param {function} callback - Callback function
   */
  getForSelect: function getForSelect() {
    var type = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : 'routing';
    var callback = arguments.length > 1 ? arguments[1] : undefined;

    // Support old signature where callback is the first parameter
    if (typeof type === 'function') {
      callback = type;
      type = 'routing';
    }

    return this.callCustomMethod('getForSelect', {
      type: type
    }, callback);
  },

  /**
   * Check if extension number is available
   * @param {string} number - Extension number to check
   * @param {function} callback - Callback function
   */
  available: function available(number, callback) {
    return this.callCustomMethod('available', {
      number: number
    }, callback, 'POST');
  },

  /**
   * Get phone representations for multiple numbers
   * @param {array} numbers - Array of numbers
   * @param {function} callback - Callback function
   */
  getPhonesRepresent: function getPhonesRepresent(numbers, callback) {
    return this.callCustomMethod('getPhonesRepresent', {
      numbers: numbers
    }, callback, 'POST');
  },

  /**
   * Get phone representation for single number
   * @param {string} number - Phone number
   * @param {function} callback - Callback function
   */
  getPhoneRepresent: function getPhoneRepresent(number, callback) {
    return this.callCustomMethod('getPhoneRepresent', {
      number: number
    }, callback, 'POST');
  },

  /**
   * Formats the dropdown results by adding necessary data.
   *
   * @param {Object} response - Response from the server.
   * @param {Boolean} addEmpty - A flag to decide if an empty object needs to be added to the result.
   * @return {Object} formattedResponse - The formatted response.
   */
  formatDropdownResults: function formatDropdownResults(response, addEmpty) {
    var formattedResponse = {
      success: false,
      results: []
    };

    if (addEmpty) {
      formattedResponse.results.push({
        name: '-',
        value: -1,
        type: '',
        typeLocalized: ''
      });
    }

    if (response) {
      formattedResponse.success = true;
      $.each(response.data, function (index, item) {
        formattedResponse.results.push({
          // Safely process name field - allow only specific icon patterns
          name: SecurityUtils.sanitizeObjectRepresentations(item.name),
          value: item.value,
          type: item.type,
          typeLocalized: item.typeLocalized
        });
      });
    }

    return formattedResponse;
  },

  /**
   * Get dropdown settings for extensions (universal method)
   * This method is designed to work with SemanticUIDropdownComponent
   *
   * @param {function|object} onChangeCallback - Callback when selection changes OR options object
   * @param {object} options - Additional options (when first param is callback)
   * @return {object} Settings object for SemanticUIDropdownComponent
   */
  getDropdownSettings: function getDropdownSettings(onChangeCallback, options) {
    // Handle different parameter combinations
    var callback = onChangeCallback;
    var settings = options || {}; // If first parameter is an object, treat it as options

    if (_typeof(onChangeCallback) === 'object' && onChangeCallback !== null) {
      settings = onChangeCallback;
      callback = settings.onChange;
    } // Extract settings with defaults


    var type = settings.type || 'routing';
    var addEmpty = settings.addEmpty !== undefined ? settings.addEmpty : false;
    var excludeExtensions = settings.excludeExtensions || [];
    var clearOnEmpty = settings.clearOnEmpty !== undefined ? settings.clearOnEmpty : true;
    return {
      apiSettings: {
        url: ExtensionsAPI.endpoints.getForSelect + '?type={type}',
        urlData: {
          type: type
        },
        cache: false,
        onResponse: function onResponse(response) {
          var formattedResponse = ExtensionsAPI.formatDropdownResults(response, addEmpty); // Filter out excluded extensions if specified

          if (excludeExtensions.length > 0 && formattedResponse.results) {
            formattedResponse.results = formattedResponse.results.filter(function (item) {
              return !excludeExtensions.includes(item.value);
            });
          }

          return formattedResponse;
        }
      },
      ignoreCase: true,
      fullTextSearch: true,
      filterRemoteData: true,
      saveRemoteData: false,
      forceSelection: false,
      hideDividers: 'empty',
      onChange: function onChange(value, text, $choice) {
        // Handle empty value (-1) if clearOnEmpty is enabled
        if (clearOnEmpty && parseInt(value, 10) === -1) {
          $(this).dropdown('clear');
        } // Call the provided callback if it exists


        if (typeof callback === 'function') {
          callback(value, text, $choice);
        }
      },
      templates: {
        menu: ExtensionsAPI.customDropdownMenu
      }
    };
  },

  /**
   * Constructs dropdown settings for extensions with an empty field.
   * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
   * @returns {Object} The dropdown settings.
   */
  getDropdownSettingsWithEmpty: function getDropdownSettingsWithEmpty() {
    var cbOnChange = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    return ExtensionsAPI.getDropdownSettings({
      onChange: cbOnChange,
      type: 'all',
      addEmpty: true,
      clearOnEmpty: true
    });
  },

  /**
   * Constructs dropdown settings for extensions without an empty field.
   * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
   * @returns {Object} The dropdown settings.
   */
  getDropdownSettingsWithoutEmpty: function getDropdownSettingsWithoutEmpty() {
    var cbOnChange = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    return ExtensionsAPI.getDropdownSettings({
      onChange: cbOnChange,
      type: 'all',
      addEmpty: false,
      clearOnEmpty: false
    });
  },

  /**
   * Constructs dropdown settings for routing extensions.
   * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
   * @returns {Object} The dropdown settings.
   */
  getDropdownSettingsForRouting: function getDropdownSettingsForRouting() {
    var cbOnChange = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    return ExtensionsAPI.getDropdownSettings({
      onChange: cbOnChange,
      type: 'routing',
      addEmpty: false,
      clearOnEmpty: false
    });
  },

  /**
   * Constructs dropdown settings for routing extensions with exclusion support.
   * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
   * @param {string[]} excludeExtensions - Array of extension values to exclude from dropdown.
   * @returns {Object} The dropdown settings.
   */
  getDropdownSettingsForRoutingWithExclusion: function getDropdownSettingsForRoutingWithExclusion() {
    var cbOnChange = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    var excludeExtensions = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : [];
    return ExtensionsAPI.getDropdownSettings({
      onChange: cbOnChange,
      type: 'routing',
      addEmpty: false,
      clearOnEmpty: false,
      excludeExtensions: excludeExtensions
    });
  },

  /**
   * Constructs dropdown settings for internal extensions without an empty field.
   * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
   * @returns {Object} The dropdown settings.
   */
  getDropdownSettingsOnlyInternalWithoutEmpty: function getDropdownSettingsOnlyInternalWithoutEmpty() {
    var cbOnChange = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    return ExtensionsAPI.getDropdownSettings({
      onChange: cbOnChange,
      type: 'internal',
      addEmpty: false,
      clearOnEmpty: false
    });
  },

  /**
   * Constructs dropdown settings for internal extensions with an empty field.
   * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
   * @returns {Object} The dropdown settings.
   */
  getDropdownSettingsOnlyInternalWithEmpty: function getDropdownSettingsOnlyInternalWithEmpty() {
    var cbOnChange = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    return ExtensionsAPI.getDropdownSettings({
      onChange: cbOnChange,
      type: 'internal',
      addEmpty: true,
      clearOnEmpty: true
    });
  },

  /**
   * Checks if the new extension number is available.
   * @param {string} oldNumber - The original extension number.
   * @param {string} newNumber - The new extension number to check.
   * @param {string} cssClassName - The CSS class name for the input element.
   * @param {string} userId - The ID of the user associated with the extension.
   */
  checkAvailability: function checkAvailability(oldNumber, newNumber) {
    var cssClassName = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : 'extension';
    var userId = arguments.length > 3 && arguments[3] !== undefined ? arguments[3] : '';

    if (oldNumber === newNumber || newNumber.length === 0) {
      $(".ui.input.".concat(cssClassName)).parent().removeClass('error');
      $("#".concat(cssClassName, "-error")).addClass('hidden');
      return;
    } // Clear existing timeout for this CSS class


    if (this.debounceTimeouts[cssClassName]) {
      clearTimeout(this.debounceTimeouts[cssClassName]);
    } // Set new timeout with 500ms debounce


    this.debounceTimeouts[cssClassName] = setTimeout(function () {
      // Use v3 API through ExtensionsAPI
      ExtensionsAPI.available(newNumber, function (response) {
        $(".ui.input.".concat(cssClassName)).removeClass('loading');

        if (response && response.result === true && response.data) {
          if (response.data['available'] === true) {
            $(".ui.input.".concat(cssClassName)).parent().removeClass('error');
            $("#".concat(cssClassName, "-error")).addClass('hidden');
          } else if (userId.length > 0 && parseInt(response.data['userId']) === parseInt(userId)) {
            $(".ui.input.".concat(cssClassName)).parent().removeClass('error');
            $("#".concat(cssClassName, "-error")).addClass('hidden');
          } else {
            $(".ui.input.".concat(cssClassName)).parent().addClass('error');
            var message = "".concat(globalTranslate.ex_ThisNumberIsNotFree, ":&nbsp");

            if (globalTranslate[response.data['represent']] !== undefined) {
              message = globalTranslate[response.data['represent']];
            } else {
              message += response.data['represent'];
            }

            $("#".concat(cssClassName, "-error")).removeClass('hidden').html(message);
          }
        } else {
          // Handle error response
          $(".ui.input.".concat(cssClassName)).parent().addClass('error');
          $("#".concat(cssClassName, "-error")).removeClass('hidden').html(globalTranslate.ex_ThisNumberIsNotFree);
        }
      }); // Show loading state

      $(".ui.input.".concat(cssClassName)).addClass('loading');
    }, 500); // 500ms debounce delay
  },

  /**
   * Gets phone extensions.
   * @param {Function} callBack - The function to call when the phone extensions have been retrieved.
   */
  getPhoneExtensions: function getPhoneExtensions(callBack) {
    ExtensionsAPI.getForSelect('phones', function (response) {
      if (response && response.result === true) {
        var formattedResponse = ExtensionsAPI.formatDropdownResults(response, false);
        callBack(formattedResponse);
      } else {
        callBack({
          success: false,
          results: []
        });
      }
    });
  },

  /**
   * Gets extensions for select dropdown.
   * This method is used by out-of-work-time forms and other modules.
   * @param {Function} callBack - The function to call when the extensions have been retrieved.
   * @param {string} type - The type of extensions to retrieve (all, internal, phones, routing). Default: 'routing'
   */
  getForSelectCallback: function getForSelectCallback(callBack) {
    var type = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : 'routing';
    ExtensionsAPI.getForSelect(type, function (response) {
      if (response && response.result === true) {
        var formattedResponse = ExtensionsAPI.formatDropdownResults(response, false);
        callBack(formattedResponse.results);
      } else {
        callBack([]);
      }
    });
  },

  /**
   * Creates an HTML string for a custom dropdown menu.
   * @param {Object} response - The response containing dropdown menu options.
   * @param {Object} fields - The fields in the response to use for the menu options.
   * @returns {string} The HTML string for the custom dropdown menu.
   */
  customDropdownMenu: function customDropdownMenu(response, fields) {
    var values = response[fields.values] || {};
    var html = '';
    var oldType = '';
    $.each(values, function (index, option) {
      if (option.type !== oldType) {
        oldType = option.type;
        html += '<div class="divider"></div>';
        html += '	<div class="header">';
        html += '	<i class="tags icon"></i>';
        html += option.typeLocalized;
        html += '</div>';
      }

      var maybeText = option[fields.text] ? "data-text=\"".concat(SecurityUtils.escapeHtml(option[fields.text]), "\"") : '';
      var maybeDisabled = option[fields.disabled] ? 'disabled ' : '';
      html += "<div class=\"".concat(maybeDisabled, "item\" data-value=\"").concat(option[fields.value], "\"").concat(maybeText, ">");
      html += option[fields.name];
      html += '</div>';
    });
    return html;
  },

  /**
   * Update phone representations for HTML elements with a specific class.
   *
   * @param {string} htmlClass - The HTML class to identify elements for update.
   */
  updatePhonesRepresent: function updatePhonesRepresent(htmlClass) {
    var $preprocessedObjects = $(".".concat(htmlClass)); // Check if there are elements to process

    if ($preprocessedObjects.length === 0) {
      return;
    }

    var numbers = []; // Iterate through each element and update representations if available

    $preprocessedObjects.each(function (index, el) {
      var number = $(el).text();
      var represent = ExtensionsAPI.getCachedRepresent(number);

      if (represent) {
        ExtensionsAPI.renderRepresent(el, represent, number);
        $(el).removeClass(htmlClass);
      } else if (numbers.indexOf(number) === -1) {
        numbers.push(number);
      }
    }); // Check if there are numbers to fetch representations for

    if (numbers.length === 0) {
      return;
    } // Fetch phone representations using v3 API


    ExtensionsAPI.getPhonesRepresent(numbers, function (response) {
      ExtensionsAPI.cbAfterGetPhonesRepresent(response, htmlClass, numbers);
    });
  },

  /**
   * Callback function executed after fetching phone representations.
   *
   * @param {Object} response - The response object from the API call.
   * @param {string} htmlClass - The HTML class for element identification.
   * @param {string[]} requestedNumbers - Numbers this response was requested for.
   */
  cbAfterGetPhonesRepresent: function cbAfterGetPhonesRepresent(response, htmlClass, requestedNumbers) {
    if (response === undefined || response.result !== true || !response.data) {
      // The cells keep their class, the next updatePhonesRepresent() call requests them again
      return;
    }

    $(".".concat(htmlClass)).each(function (index, el) {
      var number = $(el).text(); // The table may have been redrawn while the request was in flight. A cell carrying a
      // number this response does not have belongs to a later request, still in flight:
      // handling it here would drop its class without a representation to show or to cache.

      if (requestedNumbers.indexOf(number) === -1) {
        return;
      }

      var apiResult = response.data[number]; // Number not in the API response at all: only the CDR name can help (nothing cached)

      var represent = apiResult !== undefined && apiResult !== null ? ExtensionsAPI.setCachedRepresent(number, apiResult.represent) : null;
      ExtensionsAPI.renderRepresent(el, represent, number);
      $(el).removeClass(htmlClass);
    });
  },

  /**
   * Update the representation of a phone number.
   *
   * @param {string} number - The phone number to update.
   */
  updatePhoneRepresent: function updatePhoneRepresent(number) {
    var numbers = [];
    numbers.push(number);
    ExtensionsAPI.getPhonesRepresent(numbers, function (response) {
      // Check if the response is valid and contains the required data
      if (response !== undefined && response.result === true && response.data[number] !== undefined) {
        ExtensionsAPI.setCachedRepresent(number, response.data[number].represent);
      }
    });
  },

  /**
   * Callback method called when extension data changes
   * This method is called from various parts of the system to notify about changes
   */
  cbOnDataChanged: function cbOnDataChanged() {
    ExtensionsAPI.clearRepresentCache();

    if (typeof ExtensionSelector !== 'undefined' && ExtensionSelector.refreshAll) {
      ExtensionSelector.refreshAll();
    }
  }
});
/**
 * Backward compatibility alias
 * @deprecated Use ExtensionsAPI directly
 */

var Extensions = ExtensionsAPI; // Add specific alias for the old getForSelect method signature

Extensions.getForSelect = ExtensionsAPI.getForSelectCallback;
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJFeHRlbnNpb25zQVBJIiwiUGJ4QXBpQ2xpZW50IiwiZW5kcG9pbnQiLCJjdXN0b21NZXRob2RzIiwiZ2V0Rm9yU2VsZWN0IiwiYXZhaWxhYmxlIiwiZ2V0UGhvbmVzUmVwcmVzZW50IiwiZ2V0UGhvbmVSZXByZXNlbnQiLCJPYmplY3QiLCJhc3NpZ24iLCJkZWJvdW5jZVRpbWVvdXRzIiwiaXNVc2FibGVDZHJOYW1lIiwiY2RyTmFtZSIsIm51bWJlciIsImxlbmd0aCIsInRlc3QiLCJidWlsZENkck5hbWVIdG1sIiwic2FmZU5hbWUiLCJTZWN1cml0eVV0aWxzIiwiZXNjYXBlSHRtbCIsInNhZmVOdW1iZXIiLCJSRVBSRVNFTlRfQ0FDSEVfUFJFRklYIiwiZ2V0Q2FjaGVkUmVwcmVzZW50Iiwic2Vzc2lvblN0b3JhZ2UiLCJnZXRJdGVtIiwiZSIsInNldENhY2hlZFJlcHJlc2VudCIsInJlcHJlc2VudCIsIm5vcm1hbGl6ZWQiLCJBcnJheSIsImlzQXJyYXkiLCJzZXRJdGVtIiwiY2xlYXJSZXByZXNlbnRDYWNoZSIsInN0YWxlS2V5cyIsImkiLCJrZXkiLCJpbmRleE9mIiwicHVzaCIsIiQiLCJlYWNoIiwiaW5kZXgiLCJyZW1vdmVJdGVtIiwicmVuZGVyUmVwcmVzZW50IiwiZWwiLCJodG1sIiwic2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMiLCJhdHRyIiwidHlwZSIsImNhbGxiYWNrIiwiY2FsbEN1c3RvbU1ldGhvZCIsIm51bWJlcnMiLCJmb3JtYXREcm9wZG93blJlc3VsdHMiLCJyZXNwb25zZSIsImFkZEVtcHR5IiwiZm9ybWF0dGVkUmVzcG9uc2UiLCJzdWNjZXNzIiwicmVzdWx0cyIsIm5hbWUiLCJ2YWx1ZSIsInR5cGVMb2NhbGl6ZWQiLCJkYXRhIiwiaXRlbSIsImdldERyb3Bkb3duU2V0dGluZ3MiLCJvbkNoYW5nZUNhbGxiYWNrIiwib3B0aW9ucyIsInNldHRpbmdzIiwib25DaGFuZ2UiLCJ1bmRlZmluZWQiLCJleGNsdWRlRXh0ZW5zaW9ucyIsImNsZWFyT25FbXB0eSIsImFwaVNldHRpbmdzIiwidXJsIiwiZW5kcG9pbnRzIiwidXJsRGF0YSIsImNhY2hlIiwib25SZXNwb25zZSIsImZpbHRlciIsImluY2x1ZGVzIiwiaWdub3JlQ2FzZSIsImZ1bGxUZXh0U2VhcmNoIiwiZmlsdGVyUmVtb3RlRGF0YSIsInNhdmVSZW1vdGVEYXRhIiwiZm9yY2VTZWxlY3Rpb24iLCJoaWRlRGl2aWRlcnMiLCJ0ZXh0IiwiJGNob2ljZSIsInBhcnNlSW50IiwiZHJvcGRvd24iLCJ0ZW1wbGF0ZXMiLCJtZW51IiwiY3VzdG9tRHJvcGRvd25NZW51IiwiZ2V0RHJvcGRvd25TZXR0aW5nc1dpdGhFbXB0eSIsImNiT25DaGFuZ2UiLCJnZXREcm9wZG93blNldHRpbmdzV2l0aG91dEVtcHR5IiwiZ2V0RHJvcGRvd25TZXR0aW5nc0ZvclJvdXRpbmciLCJnZXREcm9wZG93blNldHRpbmdzRm9yUm91dGluZ1dpdGhFeGNsdXNpb24iLCJnZXREcm9wZG93blNldHRpbmdzT25seUludGVybmFsV2l0aG91dEVtcHR5IiwiZ2V0RHJvcGRvd25TZXR0aW5nc09ubHlJbnRlcm5hbFdpdGhFbXB0eSIsImNoZWNrQXZhaWxhYmlsaXR5Iiwib2xkTnVtYmVyIiwibmV3TnVtYmVyIiwiY3NzQ2xhc3NOYW1lIiwidXNlcklkIiwicGFyZW50IiwicmVtb3ZlQ2xhc3MiLCJhZGRDbGFzcyIsImNsZWFyVGltZW91dCIsInNldFRpbWVvdXQiLCJyZXN1bHQiLCJtZXNzYWdlIiwiZ2xvYmFsVHJhbnNsYXRlIiwiZXhfVGhpc051bWJlcklzTm90RnJlZSIsImdldFBob25lRXh0ZW5zaW9ucyIsImNhbGxCYWNrIiwiZ2V0Rm9yU2VsZWN0Q2FsbGJhY2siLCJmaWVsZHMiLCJ2YWx1ZXMiLCJvbGRUeXBlIiwib3B0aW9uIiwibWF5YmVUZXh0IiwibWF5YmVEaXNhYmxlZCIsImRpc2FibGVkIiwidXBkYXRlUGhvbmVzUmVwcmVzZW50IiwiaHRtbENsYXNzIiwiJHByZXByb2Nlc3NlZE9iamVjdHMiLCJjYkFmdGVyR2V0UGhvbmVzUmVwcmVzZW50IiwicmVxdWVzdGVkTnVtYmVycyIsImFwaVJlc3VsdCIsInVwZGF0ZVBob25lUmVwcmVzZW50IiwiY2JPbkRhdGFDaGFuZ2VkIiwiRXh0ZW5zaW9uU2VsZWN0b3IiLCJyZWZyZXNoQWxsIiwiRXh0ZW5zaW9ucyJdLCJzb3VyY2VzIjpbIi4uLy4uL3NpdGVzL2FkbWluLWNhYmluZXQvYXNzZXRzL2pzL3NyYy9QYnhBUEkvZXh0ZW5zaW9ucy1hcGkuanMiXSwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjUgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyogZ2xvYmFsIGdsb2JhbFJvb3RVcmwsIHNlc3Npb25TdG9yYWdlLCBQYnhBcGksIGdsb2JhbFRyYW5zbGF0ZSwgU2VjdXJpdHlVdGlscywgUGJ4QXBpQ2xpZW50LCBDb25maWcsIEV4dGVuc2lvbnNBUEkgKi9cblxuLyoqXG4gKiBFeHRlbnNpb25zQVBJIC0gUkVTVCBBUEkgdjMgY2xpZW50IGZvciBleHRlbnNpb25zIG1hbmFnZW1lbnRcbiAqXG4gKiBQcm92aWRlcyBhIGNsZWFuIGludGVyZmFjZSBmb3IgZXh0ZW5zaW9ucyBvcGVyYXRpb25zIHVzaW5nIHRoZSBuZXcgUkVTVGZ1bCBBUEkuXG4gKiBFeHRlbnNpb25zIHNlcnZlIGFzIHJlYWQtb25seSBhZ2dyZWdhdG9yIG9mIG51bWJlcnMgZnJvbSB2YXJpb3VzIHNvdXJjZXM6XG4gKiAtIEVtcGxveWVlcyAoaW50ZXJuYWwgYW5kIG1vYmlsZSBudW1iZXJzKVxuICogLSBJVlIgTWVudXMsIENhbGwgUXVldWVzLCBDb25mZXJlbmNlIFJvb21zXG4gKiAtIERpYWwgUGxhbiBBcHBsaWNhdGlvbnMsIFN5c3RlbSBleHRlbnNpb25zXG4gKlxuICogQGNsYXNzIEV4dGVuc2lvbnNBUElcbiAqL1xuY29uc3QgRXh0ZW5zaW9uc0FQSSA9IG5ldyBQYnhBcGlDbGllbnQoe1xuICAgIGVuZHBvaW50OiAnL3BieGNvcmUvYXBpL3YzL2V4dGVuc2lvbnMnLFxuICAgIGN1c3RvbU1ldGhvZHM6IHtcbiAgICAgICAgZ2V0Rm9yU2VsZWN0OiAnOmdldEZvclNlbGVjdCcsXG4gICAgICAgIGF2YWlsYWJsZTogJzphdmFpbGFibGUnLFxuICAgICAgICBnZXRQaG9uZXNSZXByZXNlbnQ6ICc6Z2V0UGhvbmVzUmVwcmVzZW50JyxcbiAgICAgICAgZ2V0UGhvbmVSZXByZXNlbnQ6ICc6Z2V0UGhvbmVSZXByZXNlbnQnXG4gICAgfVxufSk7XG5cbi8vIEFkZCBtZXRob2QgYWxpYXNlcyBhbmQgdXRpbGl0eSBmdW5jdGlvbnMgdG8gRXh0ZW5zaW9uc0FQSVxuT2JqZWN0LmFzc2lnbihFeHRlbnNpb25zQVBJLCB7XG4gICAgLy8gRGVib3VuY2UgdGltZW91dCBzdG9yYWdlIGZvciBkaWZmZXJlbnQgQ1NTIGNsYXNzZXNcbiAgICBkZWJvdW5jZVRpbWVvdXRzOiB7fSxcblxuICAgIC8qKlxuICAgICAqIENoZWNrIGlmIENEUiBjYWxsZXIgbmFtZSBpcyBhIG1lYW5pbmdmdWwgbmFtZSAobm90IGp1c3QgZGlnaXRzKVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBjZHJOYW1lIC0gVGhlIGNhbGxlciBuYW1lIGZyb20gQ0RSXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG51bWJlciAtIFRoZSBwaG9uZSBudW1iZXIgYmVpbmcgZGlzcGxheWVkXG4gICAgICogQHJldHVybnMge2Jvb2xlYW59IFRydWUgaWYgdGhlIG5hbWUgaXMgbWVhbmluZ2Z1bCBhbmQgc2hvdWxkIGJlIGRpc3BsYXllZFxuICAgICAqL1xuICAgIGlzVXNhYmxlQ2RyTmFtZShjZHJOYW1lLCBudW1iZXIpIHtcbiAgICAgICAgcmV0dXJuIGNkck5hbWVcbiAgICAgICAgICAgICYmIGNkck5hbWUubGVuZ3RoID4gMFxuICAgICAgICAgICAgJiYgY2RyTmFtZSAhPT0gbnVtYmVyXG4gICAgICAgICAgICAmJiAhL15cXGQrJC8udGVzdChjZHJOYW1lKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQnVpbGQgSFRNTCByZXByZXNlbnRhdGlvbiB3aXRoIENEUiBjYWxsZXIgbmFtZSBhbmQgbXV0ZWQgbnVtYmVyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGNkck5hbWUgLSBUaGUgY2FsbGVyIG5hbWUgZnJvbSBDRFIgKHdpbGwgYmUgSFRNTC1lc2NhcGVkKVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBudW1iZXIgLSBUaGUgcGhvbmUgbnVtYmVyXG4gICAgICogQHJldHVybnMge3N0cmluZ30gU2FmZSBIVE1MIHN0cmluZ1xuICAgICAqL1xuICAgIGJ1aWxkQ2RyTmFtZUh0bWwoY2RyTmFtZSwgbnVtYmVyKSB7XG4gICAgICAgIGNvbnN0IHNhZmVOYW1lID0gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGNkck5hbWUpO1xuICAgICAgICBjb25zdCBzYWZlTnVtYmVyID0gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKG51bWJlcik7XG4gICAgICAgIC8vIHRpdGxlIGNhcnJpZXMgdGhlIGZ1bGwgbmFtZSBzbyBpdCBzdGF5cyByZWFkYWJsZSB3aGVuIHRoZSBDU1MgZWxsaXBzaXMgdHJ1bmNhdGVzIGl0XG4gICAgICAgIHJldHVybiBgPHNwYW4gY2xhc3M9XCJjZHItY2FsbGVyLW5hbWVcIiB0aXRsZT1cIiR7c2FmZU5hbWV9XCI+JHtzYWZlTmFtZX08L3NwYW4+IDxzcGFuIGNsYXNzPVwiY2RyLW51bWJlclwiPiR7c2FmZU51bWJlcn08L3NwYW4+YDtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogc2Vzc2lvblN0b3JhZ2Uga2V5IHByZWZpeCBmb3IgcGhvbmUgcmVwcmVzZW50YXRpb25zLiBUaGUgY2FjaGUgaG9sZHMgQVBJIGFuc3dlcnMgb25seTtcbiAgICAgKiB0aGUgcHJlZml4IGFsc28gbGVhdmVzIGJlaGluZCBlbnRyaWVzIG9sZGVyIGJ1aWxkcyB3cm90ZSB1bmRlciB0aGUgYmFyZSBudW1iZXIgKGEgQ0RSXG4gICAgICogbmFtZSBwaW5uZWQgdG8gdGhlIG51bWJlciwgb3IgdGhlIGJhcmUgbnVtYmVyIG92ZXIgYW4gZW1wbG95ZWUncyByZXByZXNlbnRhdGlvbikuXG4gICAgICovXG4gICAgUkVQUkVTRU5UX0NBQ0hFX1BSRUZJWDogJ3Bob25lUmVwcmVzZW50OnYzOicsXG5cbiAgICAvKipcbiAgICAgKiBSZWFkIGEgY2FjaGVkIEFQSSByZXByZXNlbnRhdGlvbiBvZiBhIG51bWJlci5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbnVtYmVyIC0gVGhlIHBob25lIG51bWJlclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd8bnVsbH0gVGhlIGNhY2hlZCByZXByZXNlbnRhdGlvbiwgb3IgbnVsbCB3aGVuIGFic2VudCBvciB1bnJlYWRhYmxlXG4gICAgICovXG4gICAgZ2V0Q2FjaGVkUmVwcmVzZW50KG51bWJlcikge1xuICAgICAgICB0cnkge1xuICAgICAgICAgICAgcmV0dXJuIHNlc3Npb25TdG9yYWdlLmdldEl0ZW0oRXh0ZW5zaW9uc0FQSS5SRVBSRVNFTlRfQ0FDSEVfUFJFRklYICsgbnVtYmVyKTtcbiAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2FjaGUgYW4gQVBJIHJlcHJlc2VudGF0aW9uIG9mIGEgbnVtYmVyLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBudW1iZXIgLSBUaGUgcGhvbmUgbnVtYmVyXG4gICAgICogQHBhcmFtIHtzdHJpbmd8c3RyaW5nW119IHJlcHJlc2VudCAtIFRoZSBBUEkgYW5zd2VyIChhIHN0cmluZyBvciBhbiBhcnJheSBvZiBzdHJpbmdzKVxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFRoZSBub3JtYWxpemVkIHJlcHJlc2VudGF0aW9uXG4gICAgICovXG4gICAgc2V0Q2FjaGVkUmVwcmVzZW50KG51bWJlciwgcmVwcmVzZW50KSB7XG4gICAgICAgIGNvbnN0IG5vcm1hbGl6ZWQgPSBBcnJheS5pc0FycmF5KHJlcHJlc2VudCkgPyAocmVwcmVzZW50WzBdIHx8IG51bWJlcikgOiAocmVwcmVzZW50IHx8IG51bWJlcik7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgICBzZXNzaW9uU3RvcmFnZS5zZXRJdGVtKEV4dGVuc2lvbnNBUEkuUkVQUkVTRU5UX0NBQ0hFX1BSRUZJWCArIG51bWJlciwgbm9ybWFsaXplZCk7XG4gICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIC8vIFN0b3JhZ2UgdW5hdmFpbGFibGUgb3IgZnVsbDogcmVuZGVyaW5nIGRvZXMgbm90IGRlcGVuZCBvbiB0aGUgY2FjaGVcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gbm9ybWFsaXplZDtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRHJvcCBldmVyeSBjYWNoZWQgcmVwcmVzZW50YXRpb24sIGUuZy4gYWZ0ZXIgYW4gZXh0ZW5zaW9uIHdhcyBkZWxldGVkIG9yIGNoYW5nZWQ6IHRoZSBBUElcbiAgICAgKiBhbnN3ZXIgb3V0cmFua3MgdGhlIENEUiBuYW1lLCBzbyBhIHN0YWxlIGVudHJ5IHdvdWxkIGJlIHNob3duIG9uIGV2ZXJ5IHJvdyBvZiB0aGF0IG51bWJlci5cbiAgICAgKi9cbiAgICBjbGVhclJlcHJlc2VudENhY2hlKCkge1xuICAgICAgICB0cnkge1xuICAgICAgICAgICAgY29uc3Qgc3RhbGVLZXlzID0gW107XG4gICAgICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNlc3Npb25TdG9yYWdlLmxlbmd0aDsgaSArPSAxKSB7XG4gICAgICAgICAgICAgICAgY29uc3Qga2V5ID0gc2Vzc2lvblN0b3JhZ2Uua2V5KGkpO1xuICAgICAgICAgICAgICAgIGlmIChrZXkgIT09IG51bGwgJiYga2V5LmluZGV4T2YoRXh0ZW5zaW9uc0FQSS5SRVBSRVNFTlRfQ0FDSEVfUFJFRklYKSA9PT0gMCkge1xuICAgICAgICAgICAgICAgICAgICBzdGFsZUtleXMucHVzaChrZXkpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgICQuZWFjaChzdGFsZUtleXMsIChpbmRleCwga2V5KSA9PiBzZXNzaW9uU3RvcmFnZS5yZW1vdmVJdGVtKGtleSkpO1xuICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICAvLyBTdG9yYWdlIHVuYXZhaWxhYmxlOiBub3RoaW5nIGNhY2hlZCwgbm90aGluZyB0byBkcm9wXG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogUmVuZGVyIGEgbnVtYmVyIHdpdGggaXRzIHJlcHJlc2VudGF0aW9uLiBUaGUgQVBJIGFuc3dlciB3aW5zOyB0aGUgcm93J3MgQ0RSIG5hbWUgaXMgc2hvd25cbiAgICAgKiBvbmx5IHdoZW4gdGhlIEFQSSBrbm93cyBub3RoaW5nIGJ1dCB0aGUgbnVtYmVyIGl0c2VsZiAoZXh0ZXJuYWwgb3IgdW5rbm93biBudW1iZXJzKS5cbiAgICAgKiBUaGUgQ0RSLWVucmljaGVkIEhUTUwgZ29lcyB0byB0aGUgRE9NIG9ubHk6IGl0IGJlbG9uZ3MgdG8gdGhpcyByb3csIG5vdCB0byB0aGUgbnVtYmVyLlxuICAgICAqIEBwYXJhbSB7SFRNTEVsZW1lbnR9IGVsIC0gVGhlIGVsZW1lbnQgc2hvd2luZyB0aGUgbnVtYmVyXG4gICAgICogQHBhcmFtIHtzdHJpbmd8bnVsbH0gcmVwcmVzZW50IC0gVGhlIEFQSSByZXByZXNlbnRhdGlvbiwgb3IgbnVsbCB3aGVuIHRoZSBBUEkgcmV0dXJuZWQgbm9uZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBudW1iZXIgLSBUaGUgcGhvbmUgbnVtYmVyXG4gICAgICovXG4gICAgcmVuZGVyUmVwcmVzZW50KGVsLCByZXByZXNlbnQsIG51bWJlcikge1xuICAgICAgICBpZiAocmVwcmVzZW50ICYmIHJlcHJlc2VudCAhPT0gbnVtYmVyKSB7XG4gICAgICAgICAgICAkKGVsKS5odG1sKFNlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMocmVwcmVzZW50KSk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgY2RyTmFtZSA9ICQoZWwpLmF0dHIoJ2RhdGEtY2RyLW5hbWUnKTtcbiAgICAgICAgaWYgKEV4dGVuc2lvbnNBUEkuaXNVc2FibGVDZHJOYW1lKGNkck5hbWUsIG51bWJlcikpIHtcbiAgICAgICAgICAgICQoZWwpLmh0bWwoRXh0ZW5zaW9uc0FQSS5idWlsZENkck5hbWVIdG1sKGNkck5hbWUsIG51bWJlcikpO1xuICAgICAgICB9XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEdldCBleHRlbnNpb25zIGZvciBzZWxlY3QgZHJvcGRvd24gKGFsaWFzIGZvciBnZXRGb3JTZWxlY3QgY3VzdG9tIG1ldGhvZClcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSAtIFR5cGUgb2YgZXh0ZW5zaW9ucyAoJ2FsbCcsICdpbnRlcm5hbCcsICdwaG9uZXMnLCAncm91dGluZycpXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbn0gY2FsbGJhY2sgLSBDYWxsYmFjayBmdW5jdGlvblxuICAgICAqL1xuICAgIGdldEZvclNlbGVjdCh0eXBlID0gJ3JvdXRpbmcnLCBjYWxsYmFjaykge1xuICAgICAgICAvLyBTdXBwb3J0IG9sZCBzaWduYXR1cmUgd2hlcmUgY2FsbGJhY2sgaXMgdGhlIGZpcnN0IHBhcmFtZXRlclxuICAgICAgICBpZiAodHlwZW9mIHR5cGUgPT09ICdmdW5jdGlvbicpIHtcbiAgICAgICAgICAgIGNhbGxiYWNrID0gdHlwZTtcbiAgICAgICAgICAgIHR5cGUgPSAncm91dGluZyc7XG4gICAgICAgIH1cblxuICAgICAgICByZXR1cm4gdGhpcy5jYWxsQ3VzdG9tTWV0aG9kKCdnZXRGb3JTZWxlY3QnLCB7IHR5cGUgfSwgY2FsbGJhY2spO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDaGVjayBpZiBleHRlbnNpb24gbnVtYmVyIGlzIGF2YWlsYWJsZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBudW1iZXIgLSBFeHRlbnNpb24gbnVtYmVyIHRvIGNoZWNrXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbn0gY2FsbGJhY2sgLSBDYWxsYmFjayBmdW5jdGlvblxuICAgICAqL1xuICAgIGF2YWlsYWJsZShudW1iZXIsIGNhbGxiYWNrKSB7XG4gICAgICAgIHJldHVybiB0aGlzLmNhbGxDdXN0b21NZXRob2QoJ2F2YWlsYWJsZScsIHsgbnVtYmVyIH0sIGNhbGxiYWNrLCAnUE9TVCcpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBHZXQgcGhvbmUgcmVwcmVzZW50YXRpb25zIGZvciBtdWx0aXBsZSBudW1iZXJzXG4gICAgICogQHBhcmFtIHthcnJheX0gbnVtYmVycyAtIEFycmF5IG9mIG51bWJlcnNcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9ufSBjYWxsYmFjayAtIENhbGxiYWNrIGZ1bmN0aW9uXG4gICAgICovXG4gICAgZ2V0UGhvbmVzUmVwcmVzZW50KG51bWJlcnMsIGNhbGxiYWNrKSB7XG4gICAgICAgIHJldHVybiB0aGlzLmNhbGxDdXN0b21NZXRob2QoJ2dldFBob25lc1JlcHJlc2VudCcsIHsgbnVtYmVycyB9LCBjYWxsYmFjaywgJ1BPU1QnKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0IHBob25lIHJlcHJlc2VudGF0aW9uIGZvciBzaW5nbGUgbnVtYmVyXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG51bWJlciAtIFBob25lIG51bWJlclxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb259IGNhbGxiYWNrIC0gQ2FsbGJhY2sgZnVuY3Rpb25cbiAgICAgKi9cbiAgICBnZXRQaG9uZVJlcHJlc2VudChudW1iZXIsIGNhbGxiYWNrKSB7XG4gICAgICAgIHJldHVybiB0aGlzLmNhbGxDdXN0b21NZXRob2QoJ2dldFBob25lUmVwcmVzZW50JywgeyBudW1iZXIgfSwgY2FsbGJhY2ssICdQT1NUJyk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEZvcm1hdHMgdGhlIGRyb3Bkb3duIHJlc3VsdHMgYnkgYWRkaW5nIG5lY2Vzc2FyeSBkYXRhLlxuICAgICAqXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHJlc3BvbnNlIC0gUmVzcG9uc2UgZnJvbSB0aGUgc2VydmVyLlxuICAgICAqIEBwYXJhbSB7Qm9vbGVhbn0gYWRkRW1wdHkgLSBBIGZsYWcgdG8gZGVjaWRlIGlmIGFuIGVtcHR5IG9iamVjdCBuZWVkcyB0byBiZSBhZGRlZCB0byB0aGUgcmVzdWx0LlxuICAgICAqIEByZXR1cm4ge09iamVjdH0gZm9ybWF0dGVkUmVzcG9uc2UgLSBUaGUgZm9ybWF0dGVkIHJlc3BvbnNlLlxuICAgICAqL1xuICAgIGZvcm1hdERyb3Bkb3duUmVzdWx0cyhyZXNwb25zZSwgYWRkRW1wdHkpIHtcbiAgICAgICAgY29uc3QgZm9ybWF0dGVkUmVzcG9uc2UgPSB7XG4gICAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICAgIHJlc3VsdHM6IFtdLFxuICAgICAgICB9O1xuICAgICAgICBpZiAoYWRkRW1wdHkpIHtcbiAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMucHVzaCh7XG4gICAgICAgICAgICAgICAgbmFtZTogJy0nLFxuICAgICAgICAgICAgICAgIHZhbHVlOiAtMSxcbiAgICAgICAgICAgICAgICB0eXBlOiAnJyxcbiAgICAgICAgICAgICAgICB0eXBlTG9jYWxpemVkOiAnJyxcbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKHJlc3BvbnNlKSB7XG4gICAgICAgICAgICBmb3JtYXR0ZWRSZXNwb25zZS5zdWNjZXNzID0gdHJ1ZTtcbiAgICAgICAgICAgICQuZWFjaChyZXNwb25zZS5kYXRhLCAoaW5kZXgsIGl0ZW0pID0+IHtcbiAgICAgICAgICAgICAgICBmb3JtYXR0ZWRSZXNwb25zZS5yZXN1bHRzLnB1c2goe1xuICAgICAgICAgICAgICAgICAgICAvLyBTYWZlbHkgcHJvY2VzcyBuYW1lIGZpZWxkIC0gYWxsb3cgb25seSBzcGVjaWZpYyBpY29uIHBhdHRlcm5zXG4gICAgICAgICAgICAgICAgICAgIG5hbWU6IFNlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMoaXRlbS5uYW1lKSxcbiAgICAgICAgICAgICAgICAgICAgdmFsdWU6IGl0ZW0udmFsdWUsXG4gICAgICAgICAgICAgICAgICAgIHR5cGU6IGl0ZW0udHlwZSxcbiAgICAgICAgICAgICAgICAgICAgdHlwZUxvY2FsaXplZDogaXRlbS50eXBlTG9jYWxpemVkLFxuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cblxuICAgICAgICByZXR1cm4gZm9ybWF0dGVkUmVzcG9uc2U7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEdldCBkcm9wZG93biBzZXR0aW5ncyBmb3IgZXh0ZW5zaW9ucyAodW5pdmVyc2FsIG1ldGhvZClcbiAgICAgKiBUaGlzIG1ldGhvZCBpcyBkZXNpZ25lZCB0byB3b3JrIHdpdGggU2VtYW50aWNVSURyb3Bkb3duQ29tcG9uZW50XG4gICAgICpcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9ufG9iamVjdH0gb25DaGFuZ2VDYWxsYmFjayAtIENhbGxiYWNrIHdoZW4gc2VsZWN0aW9uIGNoYW5nZXMgT1Igb3B0aW9ucyBvYmplY3RcbiAgICAgKiBAcGFyYW0ge29iamVjdH0gb3B0aW9ucyAtIEFkZGl0aW9uYWwgb3B0aW9ucyAod2hlbiBmaXJzdCBwYXJhbSBpcyBjYWxsYmFjaylcbiAgICAgKiBAcmV0dXJuIHtvYmplY3R9IFNldHRpbmdzIG9iamVjdCBmb3IgU2VtYW50aWNVSURyb3Bkb3duQ29tcG9uZW50XG4gICAgICovXG4gICAgZ2V0RHJvcGRvd25TZXR0aW5nczogZnVuY3Rpb24ob25DaGFuZ2VDYWxsYmFjaywgb3B0aW9ucykge1xuICAgICAgICAvLyBIYW5kbGUgZGlmZmVyZW50IHBhcmFtZXRlciBjb21iaW5hdGlvbnNcbiAgICAgICAgbGV0IGNhbGxiYWNrID0gb25DaGFuZ2VDYWxsYmFjaztcbiAgICAgICAgbGV0IHNldHRpbmdzID0gb3B0aW9ucyB8fCB7fTtcblxuICAgICAgICAvLyBJZiBmaXJzdCBwYXJhbWV0ZXIgaXMgYW4gb2JqZWN0LCB0cmVhdCBpdCBhcyBvcHRpb25zXG4gICAgICAgIGlmICh0eXBlb2Ygb25DaGFuZ2VDYWxsYmFjayA9PT0gJ29iamVjdCcgJiYgb25DaGFuZ2VDYWxsYmFjayAhPT0gbnVsbCkge1xuICAgICAgICAgICAgc2V0dGluZ3MgPSBvbkNoYW5nZUNhbGxiYWNrO1xuICAgICAgICAgICAgY2FsbGJhY2sgPSBzZXR0aW5ncy5vbkNoYW5nZTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEV4dHJhY3Qgc2V0dGluZ3Mgd2l0aCBkZWZhdWx0c1xuICAgICAgICBjb25zdCB0eXBlID0gc2V0dGluZ3MudHlwZSB8fCAncm91dGluZyc7XG4gICAgICAgIGNvbnN0IGFkZEVtcHR5ID0gc2V0dGluZ3MuYWRkRW1wdHkgIT09IHVuZGVmaW5lZCA/IHNldHRpbmdzLmFkZEVtcHR5IDogZmFsc2U7XG4gICAgICAgIGNvbnN0IGV4Y2x1ZGVFeHRlbnNpb25zID0gc2V0dGluZ3MuZXhjbHVkZUV4dGVuc2lvbnMgfHwgW107XG4gICAgICAgIGNvbnN0IGNsZWFyT25FbXB0eSA9IHNldHRpbmdzLmNsZWFyT25FbXB0eSAhPT0gdW5kZWZpbmVkID8gc2V0dGluZ3MuY2xlYXJPbkVtcHR5IDogdHJ1ZTtcblxuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgYXBpU2V0dGluZ3M6IHtcbiAgICAgICAgICAgICAgICB1cmw6IEV4dGVuc2lvbnNBUEkuZW5kcG9pbnRzLmdldEZvclNlbGVjdCArICc/dHlwZT17dHlwZX0nLFxuICAgICAgICAgICAgICAgIHVybERhdGE6IHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogdHlwZVxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAgY2FjaGU6IGZhbHNlLFxuICAgICAgICAgICAgICAgIG9uUmVzcG9uc2U6IGZ1bmN0aW9uKHJlc3BvbnNlKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGZvcm1hdHRlZFJlc3BvbnNlID0gRXh0ZW5zaW9uc0FQSS5mb3JtYXREcm9wZG93blJlc3VsdHMocmVzcG9uc2UsIGFkZEVtcHR5KTtcblxuICAgICAgICAgICAgICAgICAgICAvLyBGaWx0ZXIgb3V0IGV4Y2x1ZGVkIGV4dGVuc2lvbnMgaWYgc3BlY2lmaWVkXG4gICAgICAgICAgICAgICAgICAgIGlmIChleGNsdWRlRXh0ZW5zaW9ucy5sZW5ndGggPiAwICYmIGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMgPSBmb3JtYXR0ZWRSZXNwb25zZS5yZXN1bHRzLmZpbHRlcihpdGVtID0+IHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gIWV4Y2x1ZGVFeHRlbnNpb25zLmluY2x1ZGVzKGl0ZW0udmFsdWUpO1xuICAgICAgICAgICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgICAgICByZXR1cm4gZm9ybWF0dGVkUmVzcG9uc2U7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGlnbm9yZUNhc2U6IHRydWUsXG4gICAgICAgICAgICBmdWxsVGV4dFNlYXJjaDogdHJ1ZSxcbiAgICAgICAgICAgIGZpbHRlclJlbW90ZURhdGE6IHRydWUsXG4gICAgICAgICAgICBzYXZlUmVtb3RlRGF0YTogZmFsc2UsXG4gICAgICAgICAgICBmb3JjZVNlbGVjdGlvbjogZmFsc2UsXG4gICAgICAgICAgICBoaWRlRGl2aWRlcnM6ICdlbXB0eScsXG4gICAgICAgICAgICBvbkNoYW5nZTogZnVuY3Rpb24odmFsdWUsIHRleHQsICRjaG9pY2UpIHtcbiAgICAgICAgICAgICAgICAvLyBIYW5kbGUgZW1wdHkgdmFsdWUgKC0xKSBpZiBjbGVhck9uRW1wdHkgaXMgZW5hYmxlZFxuICAgICAgICAgICAgICAgIGlmIChjbGVhck9uRW1wdHkgJiYgcGFyc2VJbnQodmFsdWUsIDEwKSA9PT0gLTEpIHtcbiAgICAgICAgICAgICAgICAgICAgJCh0aGlzKS5kcm9wZG93bignY2xlYXInKTtcbiAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAvLyBDYWxsIHRoZSBwcm92aWRlZCBjYWxsYmFjayBpZiBpdCBleGlzdHNcbiAgICAgICAgICAgICAgICBpZiAodHlwZW9mIGNhbGxiYWNrID09PSAnZnVuY3Rpb24nKSB7XG4gICAgICAgICAgICAgICAgICAgIGNhbGxiYWNrKHZhbHVlLCB0ZXh0LCAkY2hvaWNlKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgdGVtcGxhdGVzOiB7XG4gICAgICAgICAgICAgICAgbWVudTogRXh0ZW5zaW9uc0FQSS5jdXN0b21Ecm9wZG93bk1lbnUsXG4gICAgICAgICAgICB9XG4gICAgICAgIH07XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENvbnN0cnVjdHMgZHJvcGRvd24gc2V0dGluZ3MgZm9yIGV4dGVuc2lvbnMgd2l0aCBhbiBlbXB0eSBmaWVsZC5cbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYk9uQ2hhbmdlIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgd2hlbiB0aGUgZHJvcGRvd24gc2VsZWN0aW9uIGNoYW5nZXMuXG4gICAgICogQHJldHVybnMge09iamVjdH0gVGhlIGRyb3Bkb3duIHNldHRpbmdzLlxuICAgICAqL1xuICAgIGdldERyb3Bkb3duU2V0dGluZ3NXaXRoRW1wdHkoY2JPbkNoYW5nZSA9IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIEV4dGVuc2lvbnNBUEkuZ2V0RHJvcGRvd25TZXR0aW5ncyh7XG4gICAgICAgICAgICBvbkNoYW5nZTogY2JPbkNoYW5nZSxcbiAgICAgICAgICAgIHR5cGU6ICdhbGwnLFxuICAgICAgICAgICAgYWRkRW1wdHk6IHRydWUsXG4gICAgICAgICAgICBjbGVhck9uRW1wdHk6IHRydWVcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENvbnN0cnVjdHMgZHJvcGRvd24gc2V0dGluZ3MgZm9yIGV4dGVuc2lvbnMgd2l0aG91dCBhbiBlbXB0eSBmaWVsZC5cbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYk9uQ2hhbmdlIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgd2hlbiB0aGUgZHJvcGRvd24gc2VsZWN0aW9uIGNoYW5nZXMuXG4gICAgICogQHJldHVybnMge09iamVjdH0gVGhlIGRyb3Bkb3duIHNldHRpbmdzLlxuICAgICAqL1xuICAgIGdldERyb3Bkb3duU2V0dGluZ3NXaXRob3V0RW1wdHkoY2JPbkNoYW5nZSA9IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIEV4dGVuc2lvbnNBUEkuZ2V0RHJvcGRvd25TZXR0aW5ncyh7XG4gICAgICAgICAgICBvbkNoYW5nZTogY2JPbkNoYW5nZSxcbiAgICAgICAgICAgIHR5cGU6ICdhbGwnLFxuICAgICAgICAgICAgYWRkRW1wdHk6IGZhbHNlLFxuICAgICAgICAgICAgY2xlYXJPbkVtcHR5OiBmYWxzZVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ29uc3RydWN0cyBkcm9wZG93biBzZXR0aW5ncyBmb3Igcm91dGluZyBleHRlbnNpb25zLlxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IGNiT25DaGFuZ2UgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCB3aGVuIHRoZSBkcm9wZG93biBzZWxlY3Rpb24gY2hhbmdlcy5cbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUaGUgZHJvcGRvd24gc2V0dGluZ3MuXG4gICAgICovXG4gICAgZ2V0RHJvcGRvd25TZXR0aW5nc0ZvclJvdXRpbmcoY2JPbkNoYW5nZSA9IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIEV4dGVuc2lvbnNBUEkuZ2V0RHJvcGRvd25TZXR0aW5ncyh7XG4gICAgICAgICAgICBvbkNoYW5nZTogY2JPbkNoYW5nZSxcbiAgICAgICAgICAgIHR5cGU6ICdyb3V0aW5nJyxcbiAgICAgICAgICAgIGFkZEVtcHR5OiBmYWxzZSxcbiAgICAgICAgICAgIGNsZWFyT25FbXB0eTogZmFsc2VcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENvbnN0cnVjdHMgZHJvcGRvd24gc2V0dGluZ3MgZm9yIHJvdXRpbmcgZXh0ZW5zaW9ucyB3aXRoIGV4Y2x1c2lvbiBzdXBwb3J0LlxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IGNiT25DaGFuZ2UgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCB3aGVuIHRoZSBkcm9wZG93biBzZWxlY3Rpb24gY2hhbmdlcy5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ1tdfSBleGNsdWRlRXh0ZW5zaW9ucyAtIEFycmF5IG9mIGV4dGVuc2lvbiB2YWx1ZXMgdG8gZXhjbHVkZSBmcm9tIGRyb3Bkb3duLlxuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRoZSBkcm9wZG93biBzZXR0aW5ncy5cbiAgICAgKi9cbiAgICBnZXREcm9wZG93blNldHRpbmdzRm9yUm91dGluZ1dpdGhFeGNsdXNpb24oY2JPbkNoYW5nZSA9IG51bGwsIGV4Y2x1ZGVFeHRlbnNpb25zID0gW10pIHtcbiAgICAgICAgcmV0dXJuIEV4dGVuc2lvbnNBUEkuZ2V0RHJvcGRvd25TZXR0aW5ncyh7XG4gICAgICAgICAgICBvbkNoYW5nZTogY2JPbkNoYW5nZSxcbiAgICAgICAgICAgIHR5cGU6ICdyb3V0aW5nJyxcbiAgICAgICAgICAgIGFkZEVtcHR5OiBmYWxzZSxcbiAgICAgICAgICAgIGNsZWFyT25FbXB0eTogZmFsc2UsXG4gICAgICAgICAgICBleGNsdWRlRXh0ZW5zaW9uczogZXhjbHVkZUV4dGVuc2lvbnNcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENvbnN0cnVjdHMgZHJvcGRvd24gc2V0dGluZ3MgZm9yIGludGVybmFsIGV4dGVuc2lvbnMgd2l0aG91dCBhbiBlbXB0eSBmaWVsZC5cbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYk9uQ2hhbmdlIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgd2hlbiB0aGUgZHJvcGRvd24gc2VsZWN0aW9uIGNoYW5nZXMuXG4gICAgICogQHJldHVybnMge09iamVjdH0gVGhlIGRyb3Bkb3duIHNldHRpbmdzLlxuICAgICAqL1xuICAgIGdldERyb3Bkb3duU2V0dGluZ3NPbmx5SW50ZXJuYWxXaXRob3V0RW1wdHkoY2JPbkNoYW5nZSA9IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIEV4dGVuc2lvbnNBUEkuZ2V0RHJvcGRvd25TZXR0aW5ncyh7XG4gICAgICAgICAgICBvbkNoYW5nZTogY2JPbkNoYW5nZSxcbiAgICAgICAgICAgIHR5cGU6ICdpbnRlcm5hbCcsXG4gICAgICAgICAgICBhZGRFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICBjbGVhck9uRW1wdHk6IGZhbHNlXG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDb25zdHJ1Y3RzIGRyb3Bkb3duIHNldHRpbmdzIGZvciBpbnRlcm5hbCBleHRlbnNpb25zIHdpdGggYW4gZW1wdHkgZmllbGQuXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2JPbkNoYW5nZSAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIHdoZW4gdGhlIGRyb3Bkb3duIHNlbGVjdGlvbiBjaGFuZ2VzLlxuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRoZSBkcm9wZG93biBzZXR0aW5ncy5cbiAgICAgKi9cbiAgICBnZXREcm9wZG93blNldHRpbmdzT25seUludGVybmFsV2l0aEVtcHR5KGNiT25DaGFuZ2UgPSBudWxsKSB7XG4gICAgICAgIHJldHVybiBFeHRlbnNpb25zQVBJLmdldERyb3Bkb3duU2V0dGluZ3Moe1xuICAgICAgICAgICAgb25DaGFuZ2U6IGNiT25DaGFuZ2UsXG4gICAgICAgICAgICB0eXBlOiAnaW50ZXJuYWwnLFxuICAgICAgICAgICAgYWRkRW1wdHk6IHRydWUsXG4gICAgICAgICAgICBjbGVhck9uRW1wdHk6IHRydWVcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENoZWNrcyBpZiB0aGUgbmV3IGV4dGVuc2lvbiBudW1iZXIgaXMgYXZhaWxhYmxlLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBvbGROdW1iZXIgLSBUaGUgb3JpZ2luYWwgZXh0ZW5zaW9uIG51bWJlci5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmV3TnVtYmVyIC0gVGhlIG5ldyBleHRlbnNpb24gbnVtYmVyIHRvIGNoZWNrLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBjc3NDbGFzc05hbWUgLSBUaGUgQ1NTIGNsYXNzIG5hbWUgZm9yIHRoZSBpbnB1dCBlbGVtZW50LlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB1c2VySWQgLSBUaGUgSUQgb2YgdGhlIHVzZXIgYXNzb2NpYXRlZCB3aXRoIHRoZSBleHRlbnNpb24uXG4gICAgICovXG4gICAgY2hlY2tBdmFpbGFiaWxpdHkob2xkTnVtYmVyLCBuZXdOdW1iZXIsIGNzc0NsYXNzTmFtZSA9ICdleHRlbnNpb24nLCB1c2VySWQgPSAnJykge1xuICAgICAgICBpZiAob2xkTnVtYmVyID09PSBuZXdOdW1iZXIgfHwgbmV3TnVtYmVyLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgJChgLnVpLmlucHV0LiR7Y3NzQ2xhc3NOYW1lfWApLnBhcmVudCgpLnJlbW92ZUNsYXNzKCdlcnJvcicpO1xuICAgICAgICAgICAgJChgIyR7Y3NzQ2xhc3NOYW1lfS1lcnJvcmApLmFkZENsYXNzKCdoaWRkZW4nKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENsZWFyIGV4aXN0aW5nIHRpbWVvdXQgZm9yIHRoaXMgQ1NTIGNsYXNzXG4gICAgICAgIGlmICh0aGlzLmRlYm91bmNlVGltZW91dHNbY3NzQ2xhc3NOYW1lXSkge1xuICAgICAgICAgICAgY2xlYXJUaW1lb3V0KHRoaXMuZGVib3VuY2VUaW1lb3V0c1tjc3NDbGFzc05hbWVdKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFNldCBuZXcgdGltZW91dCB3aXRoIDUwMG1zIGRlYm91bmNlXG4gICAgICAgIHRoaXMuZGVib3VuY2VUaW1lb3V0c1tjc3NDbGFzc05hbWVdID0gc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgICAvLyBVc2UgdjMgQVBJIHRocm91Z2ggRXh0ZW5zaW9uc0FQSVxuICAgICAgICAgICAgRXh0ZW5zaW9uc0FQSS5hdmFpbGFibGUobmV3TnVtYmVyLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgICAgICAkKGAudWkuaW5wdXQuJHtjc3NDbGFzc05hbWV9YCkucmVtb3ZlQ2xhc3MoJ2xvYWRpbmcnKTtcblxuICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgPT09IHRydWUgJiYgcmVzcG9uc2UuZGF0YSkge1xuICAgICAgICAgICAgICAgICAgICBpZiAocmVzcG9uc2UuZGF0YVsnYXZhaWxhYmxlJ10gPT09IHRydWUpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICQoYC51aS5pbnB1dC4ke2Nzc0NsYXNzTmFtZX1gKS5wYXJlbnQoKS5yZW1vdmVDbGFzcygnZXJyb3InKTtcbiAgICAgICAgICAgICAgICAgICAgICAgICQoYCMke2Nzc0NsYXNzTmFtZX0tZXJyb3JgKS5hZGRDbGFzcygnaGlkZGVuJyk7XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAodXNlcklkLmxlbmd0aCA+IDAgJiYgcGFyc2VJbnQocmVzcG9uc2UuZGF0YVsndXNlcklkJ10pID09PSBwYXJzZUludCh1c2VySWQpKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAkKGAudWkuaW5wdXQuJHtjc3NDbGFzc05hbWV9YCkucGFyZW50KCkucmVtb3ZlQ2xhc3MoJ2Vycm9yJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICAkKGAjJHtjc3NDbGFzc05hbWV9LWVycm9yYCkuYWRkQ2xhc3MoJ2hpZGRlbicpO1xuICAgICAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAgICAgJChgLnVpLmlucHV0LiR7Y3NzQ2xhc3NOYW1lfWApLnBhcmVudCgpLmFkZENsYXNzKCdlcnJvcicpO1xuICAgICAgICAgICAgICAgICAgICAgICAgbGV0IG1lc3NhZ2UgPSBgJHtnbG9iYWxUcmFuc2xhdGUuZXhfVGhpc051bWJlcklzTm90RnJlZX06Jm5ic3BgO1xuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKGdsb2JhbFRyYW5zbGF0ZVtyZXNwb25zZS5kYXRhWydyZXByZXNlbnQnXV0gIT09IHVuZGVmaW5lZCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIG1lc3NhZ2UgPSBnbG9iYWxUcmFuc2xhdGVbcmVzcG9uc2UuZGF0YVsncmVwcmVzZW50J11dO1xuICAgICAgICAgICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBtZXNzYWdlICs9IHJlc3BvbnNlLmRhdGFbJ3JlcHJlc2VudCddO1xuICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAgICAgJChgIyR7Y3NzQ2xhc3NOYW1lfS1lcnJvcmApLnJlbW92ZUNsYXNzKCdoaWRkZW4nKS5odG1sKG1lc3NhZ2UpO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gSGFuZGxlIGVycm9yIHJlc3BvbnNlXG4gICAgICAgICAgICAgICAgICAgICQoYC51aS5pbnB1dC4ke2Nzc0NsYXNzTmFtZX1gKS5wYXJlbnQoKS5hZGRDbGFzcygnZXJyb3InKTtcbiAgICAgICAgICAgICAgICAgICAgJChgIyR7Y3NzQ2xhc3NOYW1lfS1lcnJvcmApLnJlbW92ZUNsYXNzKCdoaWRkZW4nKS5odG1sKGdsb2JhbFRyYW5zbGF0ZS5leF9UaGlzTnVtYmVySXNOb3RGcmVlKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgLy8gU2hvdyBsb2FkaW5nIHN0YXRlXG4gICAgICAgICAgICAkKGAudWkuaW5wdXQuJHtjc3NDbGFzc05hbWV9YCkuYWRkQ2xhc3MoJ2xvYWRpbmcnKTtcbiAgICAgICAgfSwgNTAwKTsgLy8gNTAwbXMgZGVib3VuY2UgZGVsYXlcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0cyBwaG9uZSBleHRlbnNpb25zLlxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IGNhbGxCYWNrIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgd2hlbiB0aGUgcGhvbmUgZXh0ZW5zaW9ucyBoYXZlIGJlZW4gcmV0cmlldmVkLlxuICAgICAqL1xuICAgIGdldFBob25lRXh0ZW5zaW9ucyhjYWxsQmFjaykge1xuICAgICAgICBFeHRlbnNpb25zQVBJLmdldEZvclNlbGVjdCgncGhvbmVzJywgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICBpZiAocmVzcG9uc2UgJiYgcmVzcG9uc2UucmVzdWx0ID09PSB0cnVlKSB7XG4gICAgICAgICAgICAgICAgY29uc3QgZm9ybWF0dGVkUmVzcG9uc2UgPSBFeHRlbnNpb25zQVBJLmZvcm1hdERyb3Bkb3duUmVzdWx0cyhyZXNwb25zZSwgZmFsc2UpO1xuICAgICAgICAgICAgICAgIGNhbGxCYWNrKGZvcm1hdHRlZFJlc3BvbnNlKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgY2FsbEJhY2soeyBzdWNjZXNzOiBmYWxzZSwgcmVzdWx0czogW10gfSk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBHZXRzIGV4dGVuc2lvbnMgZm9yIHNlbGVjdCBkcm9wZG93bi5cbiAgICAgKiBUaGlzIG1ldGhvZCBpcyB1c2VkIGJ5IG91dC1vZi13b3JrLXRpbWUgZm9ybXMgYW5kIG90aGVyIG1vZHVsZXMuXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2FsbEJhY2sgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCB3aGVuIHRoZSBleHRlbnNpb25zIGhhdmUgYmVlbiByZXRyaWV2ZWQuXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgLSBUaGUgdHlwZSBvZiBleHRlbnNpb25zIHRvIHJldHJpZXZlIChhbGwsIGludGVybmFsLCBwaG9uZXMsIHJvdXRpbmcpLiBEZWZhdWx0OiAncm91dGluZydcbiAgICAgKi9cbiAgICBnZXRGb3JTZWxlY3RDYWxsYmFjayhjYWxsQmFjaywgdHlwZSA9ICdyb3V0aW5nJykge1xuICAgICAgICBFeHRlbnNpb25zQVBJLmdldEZvclNlbGVjdCh0eXBlLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgPT09IHRydWUpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBmb3JtYXR0ZWRSZXNwb25zZSA9IEV4dGVuc2lvbnNBUEkuZm9ybWF0RHJvcGRvd25SZXN1bHRzKHJlc3BvbnNlLCBmYWxzZSk7XG4gICAgICAgICAgICAgICAgY2FsbEJhY2soZm9ybWF0dGVkUmVzcG9uc2UucmVzdWx0cyk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIGNhbGxCYWNrKFtdKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENyZWF0ZXMgYW4gSFRNTCBzdHJpbmcgZm9yIGEgY3VzdG9tIGRyb3Bkb3duIG1lbnUuXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHJlc3BvbnNlIC0gVGhlIHJlc3BvbnNlIGNvbnRhaW5pbmcgZHJvcGRvd24gbWVudSBvcHRpb25zLlxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBmaWVsZHMgLSBUaGUgZmllbGRzIGluIHRoZSByZXNwb25zZSB0byB1c2UgZm9yIHRoZSBtZW51IG9wdGlvbnMuXG4gICAgICogQHJldHVybnMge3N0cmluZ30gVGhlIEhUTUwgc3RyaW5nIGZvciB0aGUgY3VzdG9tIGRyb3Bkb3duIG1lbnUuXG4gICAgICovXG4gICAgY3VzdG9tRHJvcGRvd25NZW51KHJlc3BvbnNlLCBmaWVsZHMpIHtcbiAgICAgICAgY29uc3QgdmFsdWVzID0gcmVzcG9uc2VbZmllbGRzLnZhbHVlc10gfHwge307XG4gICAgICAgIGxldCBodG1sID0gJyc7XG4gICAgICAgIGxldCBvbGRUeXBlID0gJyc7XG4gICAgICAgICQuZWFjaCh2YWx1ZXMsIChpbmRleCwgb3B0aW9uKSA9PiB7XG4gICAgICAgICAgICBpZiAob3B0aW9uLnR5cGUgIT09IG9sZFR5cGUpIHtcbiAgICAgICAgICAgICAgICBvbGRUeXBlID0gb3B0aW9uLnR5cGU7XG4gICAgICAgICAgICAgICAgaHRtbCArPSAnPGRpdiBjbGFzcz1cImRpdmlkZXJcIj48L2Rpdj4nO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gJ1x0PGRpdiBjbGFzcz1cImhlYWRlclwiPic7XG4gICAgICAgICAgICAgICAgaHRtbCArPSAnXHQ8aSBjbGFzcz1cInRhZ3MgaWNvblwiPjwvaT4nO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gb3B0aW9uLnR5cGVMb2NhbGl6ZWQ7XG4gICAgICAgICAgICAgICAgaHRtbCArPSAnPC9kaXY+JztcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGNvbnN0IG1heWJlVGV4dCA9IChvcHRpb25bZmllbGRzLnRleHRdKSA/IGBkYXRhLXRleHQ9XCIke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChvcHRpb25bZmllbGRzLnRleHRdKX1cImAgOiAnJztcbiAgICAgICAgICAgIGNvbnN0IG1heWJlRGlzYWJsZWQgPSAob3B0aW9uW2ZpZWxkcy5kaXNhYmxlZF0pID8gJ2Rpc2FibGVkICcgOiAnJztcbiAgICAgICAgICAgIGh0bWwgKz0gYDxkaXYgY2xhc3M9XCIke21heWJlRGlzYWJsZWR9aXRlbVwiIGRhdGEtdmFsdWU9XCIke29wdGlvbltmaWVsZHMudmFsdWVdfVwiJHttYXliZVRleHR9PmA7XG4gICAgICAgICAgICBodG1sICs9IG9wdGlvbltmaWVsZHMubmFtZV07XG4gICAgICAgICAgICBodG1sICs9ICc8L2Rpdj4nO1xuICAgICAgICB9KTtcbiAgICAgICAgcmV0dXJuIGh0bWw7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBwaG9uZSByZXByZXNlbnRhdGlvbnMgZm9yIEhUTUwgZWxlbWVudHMgd2l0aCBhIHNwZWNpZmljIGNsYXNzLlxuICAgICAqXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGh0bWxDbGFzcyAtIFRoZSBIVE1MIGNsYXNzIHRvIGlkZW50aWZ5IGVsZW1lbnRzIGZvciB1cGRhdGUuXG4gICAgICovXG4gICAgdXBkYXRlUGhvbmVzUmVwcmVzZW50KGh0bWxDbGFzcykge1xuICAgICAgICBjb25zdCAkcHJlcHJvY2Vzc2VkT2JqZWN0cyA9ICQoYC4ke2h0bWxDbGFzc31gKTtcbiAgICAgICAgLy8gQ2hlY2sgaWYgdGhlcmUgYXJlIGVsZW1lbnRzIHRvIHByb2Nlc3NcbiAgICAgICAgaWYgKCRwcmVwcm9jZXNzZWRPYmplY3RzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgbnVtYmVycyA9IFtdO1xuXG4gICAgICAgIC8vIEl0ZXJhdGUgdGhyb3VnaCBlYWNoIGVsZW1lbnQgYW5kIHVwZGF0ZSByZXByZXNlbnRhdGlvbnMgaWYgYXZhaWxhYmxlXG4gICAgICAgICRwcmVwcm9jZXNzZWRPYmplY3RzLmVhY2goKGluZGV4LCBlbCkgPT4ge1xuICAgICAgICAgICAgY29uc3QgbnVtYmVyID0gJChlbCkudGV4dCgpO1xuICAgICAgICAgICAgY29uc3QgcmVwcmVzZW50ID0gRXh0ZW5zaW9uc0FQSS5nZXRDYWNoZWRSZXByZXNlbnQobnVtYmVyKTtcbiAgICAgICAgICAgIGlmIChyZXByZXNlbnQpIHtcbiAgICAgICAgICAgICAgICBFeHRlbnNpb25zQVBJLnJlbmRlclJlcHJlc2VudChlbCwgcmVwcmVzZW50LCBudW1iZXIpO1xuICAgICAgICAgICAgICAgICQoZWwpLnJlbW92ZUNsYXNzKGh0bWxDbGFzcyk7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKG51bWJlcnMuaW5kZXhPZihudW1iZXIpID09PSAtMSkge1xuICAgICAgICAgICAgICAgIG51bWJlcnMucHVzaChudW1iZXIpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBDaGVjayBpZiB0aGVyZSBhcmUgbnVtYmVycyB0byBmZXRjaCByZXByZXNlbnRhdGlvbnMgZm9yXG4gICAgICAgIGlmIChudW1iZXJzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gRmV0Y2ggcGhvbmUgcmVwcmVzZW50YXRpb25zIHVzaW5nIHYzIEFQSVxuICAgICAgICBFeHRlbnNpb25zQVBJLmdldFBob25lc1JlcHJlc2VudChudW1iZXJzLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIEV4dGVuc2lvbnNBUEkuY2JBZnRlckdldFBob25lc1JlcHJlc2VudChyZXNwb25zZSwgaHRtbENsYXNzLCBudW1iZXJzKTtcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGZ1bmN0aW9uIGV4ZWN1dGVkIGFmdGVyIGZldGNoaW5nIHBob25lIHJlcHJlc2VudGF0aW9ucy5cbiAgICAgKlxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSByZXNwb25zZSAtIFRoZSByZXNwb25zZSBvYmplY3QgZnJvbSB0aGUgQVBJIGNhbGwuXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGh0bWxDbGFzcyAtIFRoZSBIVE1MIGNsYXNzIGZvciBlbGVtZW50IGlkZW50aWZpY2F0aW9uLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nW119IHJlcXVlc3RlZE51bWJlcnMgLSBOdW1iZXJzIHRoaXMgcmVzcG9uc2Ugd2FzIHJlcXVlc3RlZCBmb3IuXG4gICAgICovXG4gICAgY2JBZnRlckdldFBob25lc1JlcHJlc2VudChyZXNwb25zZSwgaHRtbENsYXNzLCByZXF1ZXN0ZWROdW1iZXJzKSB7XG4gICAgICAgIGlmIChyZXNwb25zZSA9PT0gdW5kZWZpbmVkIHx8IHJlc3BvbnNlLnJlc3VsdCAhPT0gdHJ1ZSB8fCAhcmVzcG9uc2UuZGF0YSkge1xuICAgICAgICAgICAgLy8gVGhlIGNlbGxzIGtlZXAgdGhlaXIgY2xhc3MsIHRoZSBuZXh0IHVwZGF0ZVBob25lc1JlcHJlc2VudCgpIGNhbGwgcmVxdWVzdHMgdGhlbSBhZ2FpblxuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgJChgLiR7aHRtbENsYXNzfWApLmVhY2goKGluZGV4LCBlbCkgPT4ge1xuICAgICAgICAgICAgY29uc3QgbnVtYmVyID0gJChlbCkudGV4dCgpO1xuICAgICAgICAgICAgLy8gVGhlIHRhYmxlIG1heSBoYXZlIGJlZW4gcmVkcmF3biB3aGlsZSB0aGUgcmVxdWVzdCB3YXMgaW4gZmxpZ2h0LiBBIGNlbGwgY2FycnlpbmcgYVxuICAgICAgICAgICAgLy8gbnVtYmVyIHRoaXMgcmVzcG9uc2UgZG9lcyBub3QgaGF2ZSBiZWxvbmdzIHRvIGEgbGF0ZXIgcmVxdWVzdCwgc3RpbGwgaW4gZmxpZ2h0OlxuICAgICAgICAgICAgLy8gaGFuZGxpbmcgaXQgaGVyZSB3b3VsZCBkcm9wIGl0cyBjbGFzcyB3aXRob3V0IGEgcmVwcmVzZW50YXRpb24gdG8gc2hvdyBvciB0byBjYWNoZS5cbiAgICAgICAgICAgIGlmIChyZXF1ZXN0ZWROdW1iZXJzLmluZGV4T2YobnVtYmVyKSA9PT0gLTEpIHtcbiAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBjb25zdCBhcGlSZXN1bHQgPSByZXNwb25zZS5kYXRhW251bWJlcl07XG4gICAgICAgICAgICAvLyBOdW1iZXIgbm90IGluIHRoZSBBUEkgcmVzcG9uc2UgYXQgYWxsOiBvbmx5IHRoZSBDRFIgbmFtZSBjYW4gaGVscCAobm90aGluZyBjYWNoZWQpXG4gICAgICAgICAgICBjb25zdCByZXByZXNlbnQgPSAoYXBpUmVzdWx0ICE9PSB1bmRlZmluZWQgJiYgYXBpUmVzdWx0ICE9PSBudWxsKVxuICAgICAgICAgICAgICAgID8gRXh0ZW5zaW9uc0FQSS5zZXRDYWNoZWRSZXByZXNlbnQobnVtYmVyLCBhcGlSZXN1bHQucmVwcmVzZW50KVxuICAgICAgICAgICAgICAgIDogbnVsbDtcbiAgICAgICAgICAgIEV4dGVuc2lvbnNBUEkucmVuZGVyUmVwcmVzZW50KGVsLCByZXByZXNlbnQsIG51bWJlcik7XG4gICAgICAgICAgICAkKGVsKS5yZW1vdmVDbGFzcyhodG1sQ2xhc3MpO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVXBkYXRlIHRoZSByZXByZXNlbnRhdGlvbiBvZiBhIHBob25lIG51bWJlci5cbiAgICAgKlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBudW1iZXIgLSBUaGUgcGhvbmUgbnVtYmVyIHRvIHVwZGF0ZS5cbiAgICAgKi9cbiAgICB1cGRhdGVQaG9uZVJlcHJlc2VudChudW1iZXIpIHtcbiAgICAgICAgY29uc3QgbnVtYmVycyA9IFtdO1xuICAgICAgICBudW1iZXJzLnB1c2gobnVtYmVyKTtcbiAgICAgICAgRXh0ZW5zaW9uc0FQSS5nZXRQaG9uZXNSZXByZXNlbnQobnVtYmVycywgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICAvLyBDaGVjayBpZiB0aGUgcmVzcG9uc2UgaXMgdmFsaWQgYW5kIGNvbnRhaW5zIHRoZSByZXF1aXJlZCBkYXRhXG4gICAgICAgICAgICBpZiAocmVzcG9uc2UgIT09IHVuZGVmaW5lZFxuICAgICAgICAgICAgICAgICYmIHJlc3BvbnNlLnJlc3VsdCA9PT0gdHJ1ZVxuICAgICAgICAgICAgICAgICYmIHJlc3BvbnNlLmRhdGFbbnVtYmVyXSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgICAgICAgRXh0ZW5zaW9uc0FQSS5zZXRDYWNoZWRSZXByZXNlbnQobnVtYmVyLCByZXNwb25zZS5kYXRhW251bWJlcl0ucmVwcmVzZW50KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIG1ldGhvZCBjYWxsZWQgd2hlbiBleHRlbnNpb24gZGF0YSBjaGFuZ2VzXG4gICAgICogVGhpcyBtZXRob2QgaXMgY2FsbGVkIGZyb20gdmFyaW91cyBwYXJ0cyBvZiB0aGUgc3lzdGVtIHRvIG5vdGlmeSBhYm91dCBjaGFuZ2VzXG4gICAgICovXG4gICAgY2JPbkRhdGFDaGFuZ2VkKCkge1xuICAgICAgICBFeHRlbnNpb25zQVBJLmNsZWFyUmVwcmVzZW50Q2FjaGUoKTtcbiAgICAgICAgaWYgKHR5cGVvZiBFeHRlbnNpb25TZWxlY3RvciAhPT0gJ3VuZGVmaW5lZCcgJiYgRXh0ZW5zaW9uU2VsZWN0b3IucmVmcmVzaEFsbCkge1xuICAgICAgICAgICAgRXh0ZW5zaW9uU2VsZWN0b3IucmVmcmVzaEFsbCgpO1xuICAgICAgICB9XG4gICAgfVxufSk7XG5cbi8qKlxuICogQmFja3dhcmQgY29tcGF0aWJpbGl0eSBhbGlhc1xuICogQGRlcHJlY2F0ZWQgVXNlIEV4dGVuc2lvbnNBUEkgZGlyZWN0bHlcbiAqL1xuY29uc3QgRXh0ZW5zaW9ucyA9IEV4dGVuc2lvbnNBUEk7XG5cbi8vIEFkZCBzcGVjaWZpYyBhbGlhcyBmb3IgdGhlIG9sZCBnZXRGb3JTZWxlY3QgbWV0aG9kIHNpZ25hdHVyZVxuRXh0ZW5zaW9ucy5nZXRGb3JTZWxlY3QgPSBFeHRlbnNpb25zQVBJLmdldEZvclNlbGVjdENhbGxiYWNrOyJdLCJtYXBwaW5ncyI6Ijs7OztBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUE7O0FBRUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQU1BLGFBQWEsR0FBRyxJQUFJQyxZQUFKLENBQWlCO0VBQ25DQyxRQUFRLEVBQUUsNEJBRHlCO0VBRW5DQyxhQUFhLEVBQUU7SUFDWEMsWUFBWSxFQUFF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