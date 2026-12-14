"use strict";

function _typeof(obj) { "@babel/helpers - typeof"; if (typeof Symbol === "function" && typeof Symbol.iterator === "symbol") { _typeof = function _typeof(obj) { return typeof obj; }; } else { _typeof = function _typeof(obj) { return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj; }; } return _typeof(obj); }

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
      $(el).html(represent);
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

      var maybeText = option[fields.text] ? "data-text=\"".concat(option[fields.text], "\"") : '';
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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9QYnhBUEkvZXh0ZW5zaW9ucy1hcGkuanMiXSwibmFtZXMiOlsiRXh0ZW5zaW9uc0FQSSIsIlBieEFwaUNsaWVudCIsImVuZHBvaW50IiwiY3VzdG9tTWV0aG9kcyIsImdldEZvclNlbGVjdCIsImF2YWlsYWJsZSIsImdldFBob25lc1JlcHJlc2VudCIsImdldFBob25lUmVwcmVzZW50IiwiT2JqZWN0IiwiYXNzaWduIiwiZGVib3VuY2VUaW1lb3V0cyIsImlzVXNhYmxlQ2RyTmFtZSIsImNkck5hbWUiLCJudW1iZXIiLCJsZW5ndGgiLCJ0ZXN0IiwiYnVpbGRDZHJOYW1lSHRtbCIsInNhZmVOYW1lIiwiU2VjdXJpdHlVdGlscyIsImVzY2FwZUh0bWwiLCJzYWZlTnVtYmVyIiwiUkVQUkVTRU5UX0NBQ0hFX1BSRUZJWCIsImdldENhY2hlZFJlcHJlc2VudCIsInNlc3Npb25TdG9yYWdlIiwiZ2V0SXRlbSIsImUiLCJzZXRDYWNoZWRSZXByZXNlbnQiLCJyZXByZXNlbnQiLCJub3JtYWxpemVkIiwiQXJyYXkiLCJpc0FycmF5Iiwic2V0SXRlbSIsImNsZWFyUmVwcmVzZW50Q2FjaGUiLCJzdGFsZUtleXMiLCJpIiwia2V5IiwiaW5kZXhPZiIsInB1c2giLCIkIiwiZWFjaCIsImluZGV4IiwicmVtb3ZlSXRlbSIsInJlbmRlclJlcHJlc2VudCIsImVsIiwiaHRtbCIsImF0dHIiLCJ0eXBlIiwiY2FsbGJhY2siLCJjYWxsQ3VzdG9tTWV0aG9kIiwibnVtYmVycyIsImZvcm1hdERyb3Bkb3duUmVzdWx0cyIsInJlc3BvbnNlIiwiYWRkRW1wdHkiLCJmb3JtYXR0ZWRSZXNwb25zZSIsInN1Y2Nlc3MiLCJyZXN1bHRzIiwibmFtZSIsInZhbHVlIiwidHlwZUxvY2FsaXplZCIsImRhdGEiLCJpdGVtIiwic2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMiLCJnZXREcm9wZG93blNldHRpbmdzIiwib25DaGFuZ2VDYWxsYmFjayIsIm9wdGlvbnMiLCJzZXR0aW5ncyIsIm9uQ2hhbmdlIiwidW5kZWZpbmVkIiwiZXhjbHVkZUV4dGVuc2lvbnMiLCJjbGVhck9uRW1wdHkiLCJhcGlTZXR0aW5ncyIsInVybCIsImVuZHBvaW50cyIsInVybERhdGEiLCJjYWNoZSIsIm9uUmVzcG9uc2UiLCJmaWx0ZXIiLCJpbmNsdWRlcyIsImlnbm9yZUNhc2UiLCJmdWxsVGV4dFNlYXJjaCIsImZpbHRlclJlbW90ZURhdGEiLCJzYXZlUmVtb3RlRGF0YSIsImZvcmNlU2VsZWN0aW9uIiwiaGlkZURpdmlkZXJzIiwidGV4dCIsIiRjaG9pY2UiLCJwYXJzZUludCIsImRyb3Bkb3duIiwidGVtcGxhdGVzIiwibWVudSIsImN1c3RvbURyb3Bkb3duTWVudSIsImdldERyb3Bkb3duU2V0dGluZ3NXaXRoRW1wdHkiLCJjYk9uQ2hhbmdlIiwiZ2V0RHJvcGRvd25TZXR0aW5nc1dpdGhvdXRFbXB0eSIsImdldERyb3Bkb3duU2V0dGluZ3NGb3JSb3V0aW5nIiwiZ2V0RHJvcGRvd25TZXR0aW5nc0ZvclJvdXRpbmdXaXRoRXhjbHVzaW9uIiwiZ2V0RHJvcGRvd25TZXR0aW5nc09ubHlJbnRlcm5hbFdpdGhvdXRFbXB0eSIsImdldERyb3Bkb3duU2V0dGluZ3NPbmx5SW50ZXJuYWxXaXRoRW1wdHkiLCJjaGVja0F2YWlsYWJpbGl0eSIsIm9sZE51bWJlciIsIm5ld051bWJlciIsImNzc0NsYXNzTmFtZSIsInVzZXJJZCIsInBhcmVudCIsInJlbW92ZUNsYXNzIiwiYWRkQ2xhc3MiLCJjbGVhclRpbWVvdXQiLCJzZXRUaW1lb3V0IiwicmVzdWx0IiwibWVzc2FnZSIsImdsb2JhbFRyYW5zbGF0ZSIsImV4X1RoaXNOdW1iZXJJc05vdEZyZWUiLCJnZXRQaG9uZUV4dGVuc2lvbnMiLCJjYWxsQmFjayIsImdldEZvclNlbGVjdENhbGxiYWNrIiwiZmllbGRzIiwidmFsdWVzIiwib2xkVHlwZSIsIm9wdGlvbiIsIm1heWJlVGV4dCIsIm1heWJlRGlzYWJsZWQiLCJkaXNhYmxlZCIsInVwZGF0ZVBob25lc1JlcHJlc2VudCIsImh0bWxDbGFzcyIsIiRwcmVwcm9jZXNzZWRPYmplY3RzIiwiY2JBZnRlckdldFBob25lc1JlcHJlc2VudCIsInJlcXVlc3RlZE51bWJlcnMiLCJhcGlSZXN1bHQiLCJ1cGRhdGVQaG9uZVJlcHJlc2VudCIsImNiT25EYXRhQ2hhbmdlZCIsIkV4dGVuc2lvblNlbGVjdG9yIiwicmVmcmVzaEFsbCIsIkV4dGVuc2lvbnMiXSwibWFwcGluZ3MiOiI7Ozs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFNQSxhQUFhLEdBQUcsSUFBSUMsWUFBSixDQUFpQjtBQUNuQ0MsRUFBQUEsUUFBUSxFQUFFLDRCQUR5QjtBQUVuQ0MsRUFBQUEsYUFBYSxFQUFFO0FBQ1hDLElBQUFBLFlBQVksRUFBRSxlQURIO0FBRVhDLElBQUFBLFNBQVMsRUFBRSxZQUZBO0FBR1hDLElBQUFBLGtCQUFrQixFQUFFLHFCQUhUO0FBSVhDLElBQUFBLGlCQUFpQixFQUFFO0FBSlI7QUFGb0IsQ0FBakIsQ0FBdEIsQyxDQVVBOztBQUNBQyxNQUFNLENBQUNDLE1BQVAsQ0FBY1QsYUFBZCxFQUE2QjtBQUN6QjtBQUNBVSxFQUFBQSxnQkFBZ0IsRUFBRSxFQUZPOztBQUl6QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDSUMsRUFBQUEsZUFWeUIsMkJBVVRDLE9BVlMsRUFVQUMsTUFWQSxFQVVRO0FBQzdCLFdBQU9ELE9BQU8sSUFDUEEsT0FBTyxDQUFDRSxNQUFSLEdBQWlCLENBRGpCLElBRUFGLE9BQU8sS0FBS0MsTUFGWixJQUdBLENBQUMsUUFBUUUsSUFBUixDQUFhSCxPQUFiLENBSFI7QUFJSCxHQWZ3Qjs7QUFpQnpCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFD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d0IsQ0FBN0I7QUFxaUJBO0FBQ0E7QUFDQTtBQUNBOztBQUNBLElBQU1DLFVBQVUsR0FBR3BJLGFBQW5CLEMsQ0FFQTs7QUFDQW9JLFVBQVUsQ0FBQ2hJLFlBQVgsR0FBMEJKLGFBQWEsQ0FBQ2tILG9CQUF4QyIsInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDI1IEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCBnbG9iYWxSb290VXJsLCBzZXNzaW9uU3RvcmFnZSwgUGJ4QXBpLCBnbG9iYWxUcmFuc2xhdGUsIFNlY3VyaXR5VXRpbHMsIFBieEFwaUNsaWVudCwgQ29uZmlnLCBFeHRlbnNpb25zQVBJICovXG5cbi8qKlxuICogRXh0ZW5zaW9uc0FQSSAtIFJFU1QgQVBJIHYzIGNsaWVudCBmb3IgZXh0ZW5zaW9ucyBtYW5hZ2VtZW50XG4gKlxuICogUHJvdmlkZXMgYSBjbGVhbiBpbnRlcmZhY2UgZm9yIGV4dGVuc2lvbnMgb3BlcmF0aW9ucyB1c2luZyB0aGUgbmV3IFJFU1RmdWwgQVBJLlxuICogRXh0ZW5zaW9ucyBzZXJ2ZSBhcyByZWFkLW9ubHkgYWdncmVnYXRvciBvZiBudW1iZXJzIGZyb20gdmFyaW91cyBzb3VyY2VzOlxuICogLSBFbXBsb3llZXMgKGludGVybmFsIGFuZCBtb2JpbGUgbnVtYmVycylcbiAqIC0gSVZSIE1lbnVzLCBDYWxsIFF1ZXVlcywgQ29uZmVyZW5jZSBSb29tc1xuICogLSBEaWFsIFBsYW4gQXBwbGljYXRpb25zLCBTeXN0ZW0gZXh0ZW5zaW9uc1xuICpcbiAqIEBjbGFzcyBFeHRlbnNpb25zQVBJXG4gKi9cbmNvbnN0IEV4dGVuc2lvbnNBUEkgPSBuZXcgUGJ4QXBpQ2xpZW50KHtcbiAgICBlbmRwb2ludDogJy9wYnhjb3JlL2FwaS92My9leHRlbnNpb25zJyxcbiAgICBjdXN0b21NZXRob2RzOiB7XG4gICAgICAgIGdldEZvclNlbGVjdDogJzpnZXRGb3JTZWxlY3QnLFxuICAgICAgICBhdmFpbGFibGU6ICc6YXZhaWxhYmxlJyxcbiAgICAgICAgZ2V0UGhvbmVzUmVwcmVzZW50OiAnOmdldFBob25lc1JlcHJlc2VudCcsXG4gICAgICAgIGdldFBob25lUmVwcmVzZW50OiAnOmdldFBob25lUmVwcmVzZW50J1xuICAgIH1cbn0pO1xuXG4vLyBBZGQgbWV0aG9kIGFsaWFzZXMgYW5kIHV0aWxpdHkgZnVuY3Rpb25zIHRvIEV4dGVuc2lvbnNBUElcbk9iamVjdC5hc3NpZ24oRXh0ZW5zaW9uc0FQSSwge1xuICAgIC8vIERlYm91bmNlIHRpbWVvdXQgc3RvcmFnZSBmb3IgZGlmZmVyZW50IENTUyBjbGFzc2VzXG4gICAgZGVib3VuY2VUaW1lb3V0czoge30sXG5cbiAgICAvKipcbiAgICAgKiBDaGVjayBpZiBDRFIgY2FsbGVyIG5hbWUgaXMgYSBtZWFuaW5nZnVsIG5hbWUgKG5vdCBqdXN0IGRpZ2l0cylcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gY2RyTmFtZSAtIFRoZSBjYWxsZXIgbmFtZSBmcm9tIENEUlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBudW1iZXIgLSBUaGUgcGhvbmUgbnVtYmVyIGJlaW5nIGRpc3BsYXllZFxuICAgICAqIEByZXR1cm5zIHtib29sZWFufSBUcnVlIGlmIHRoZSBuYW1lIGlzIG1lYW5pbmdmdWwgYW5kIHNob3VsZCBiZSBkaXNwbGF5ZWRcbiAgICAgKi9cbiAgICBpc1VzYWJsZUNkck5hbWUoY2RyTmFtZSwgbnVtYmVyKSB7XG4gICAgICAgIHJldHVybiBjZHJOYW1lXG4gICAgICAgICAgICAmJiBjZHJOYW1lLmxlbmd0aCA+IDBcbiAgICAgICAgICAgICYmIGNkck5hbWUgIT09IG51bWJlclxuICAgICAgICAgICAgJiYgIS9eXFxkKyQvLnRlc3QoY2RyTmFtZSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEJ1aWxkIEhUTUwgcmVwcmVzZW50YXRpb24gd2l0aCBDRFIgY2FsbGVyIG5hbWUgYW5kIG11dGVkIG51bWJlclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBjZHJOYW1lIC0gVGhlIGNhbGxlciBuYW1lIGZyb20gQ0RSICh3aWxsIGJlIEhUTUwtZXNjYXBlZClcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbnVtYmVyIC0gVGhlIHBob25lIG51bWJlclxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFNhZmUgSFRNTCBzdHJpbmdcbiAgICAgKi9cbiAgICBidWlsZENkck5hbWVIdG1sKGNkck5hbWUsIG51bWJlcikge1xuICAgICAgICBjb25zdCBzYWZlTmFtZSA9IFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChjZHJOYW1lKTtcbiAgICAgICAgY29uc3Qgc2FmZU51bWJlciA9IFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChudW1iZXIpO1xuICAgICAgICAvLyB0aXRsZSBjYXJyaWVzIHRoZSBmdWxsIG5hbWUgc28gaXQgc3RheXMgcmVhZGFibGUgd2hlbiB0aGUgQ1NTIGVsbGlwc2lzIHRydW5jYXRlcyBpdFxuICAgICAgICByZXR1cm4gYDxzcGFuIGNsYXNzPVwiY2RyLWNhbGxlci1uYW1lXCIgdGl0bGU9XCIke3NhZmVOYW1lfVwiPiR7c2FmZU5hbWV9PC9zcGFuPiA8c3BhbiBjbGFzcz1cImNkci1udW1iZXJcIj4ke3NhZmVOdW1iZXJ9PC9zcGFuPmA7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIHNlc3Npb25TdG9yYWdlIGtleSBwcmVmaXggZm9yIHBob25lIHJlcHJlc2VudGF0aW9ucy4gVGhlIGNhY2hlIGhvbGRzIEFQSSBhbnN3ZXJzIG9ubHk7XG4gICAgICogdGhlIHByZWZpeCBhbHNvIGxlYXZlcyBiZWhpbmQgZW50cmllcyBvbGRlciBidWlsZHMgd3JvdGUgdW5kZXIgdGhlIGJhcmUgbnVtYmVyIChhIENEUlxuICAgICAqIG5hbWUgcGlubmVkIHRvIHRoZSBudW1iZXIsIG9yIHRoZSBiYXJlIG51bWJlciBvdmVyIGFuIGVtcGxveWVlJ3MgcmVwcmVzZW50YXRpb24pLlxuICAgICAqL1xuICAgIFJFUFJFU0VOVF9DQUNIRV9QUkVGSVg6ICdwaG9uZVJlcHJlc2VudDp2MzonLFxuXG4gICAgLyoqXG4gICAgICogUmVhZCBhIGNhY2hlZCBBUEkgcmVwcmVzZW50YXRpb24gb2YgYSBudW1iZXIuXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG51bWJlciAtIFRoZSBwaG9uZSBudW1iZXJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfG51bGx9IFRoZSBjYWNoZWQgcmVwcmVzZW50YXRpb24sIG9yIG51bGwgd2hlbiBhYnNlbnQgb3IgdW5yZWFkYWJsZVxuICAgICAqL1xuICAgIGdldENhY2hlZFJlcHJlc2VudChudW1iZXIpIHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIHJldHVybiBzZXNzaW9uU3RvcmFnZS5nZXRJdGVtKEV4dGVuc2lvbnNBUEkuUkVQUkVTRU5UX0NBQ0hFX1BSRUZJWCArIG51bWJlcik7XG4gICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENhY2hlIGFuIEFQSSByZXByZXNlbnRhdGlvbiBvZiBhIG51bWJlci5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbnVtYmVyIC0gVGhlIHBob25lIG51bWJlclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfHN0cmluZ1tdfSByZXByZXNlbnQgLSBUaGUgQVBJIGFuc3dlciAoYSBzdHJpbmcgb3IgYW4gYXJyYXkgb2Ygc3RyaW5ncylcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBUaGUgbm9ybWFsaXplZCByZXByZXNlbnRhdGlvblxuICAgICAqL1xuICAgIHNldENhY2hlZFJlcHJlc2VudChudW1iZXIsIHJlcHJlc2VudCkge1xuICAgICAgICBjb25zdCBub3JtYWxpemVkID0gQXJyYXkuaXNBcnJheShyZXByZXNlbnQpID8gKHJlcHJlc2VudFswXSB8fCBudW1iZXIpIDogKHJlcHJlc2VudCB8fCBudW1iZXIpO1xuICAgICAgICB0cnkge1xuICAgICAgICAgICAgc2Vzc2lvblN0b3JhZ2Uuc2V0SXRlbShFeHRlbnNpb25zQVBJLlJFUFJFU0VOVF9DQUNIRV9QUkVGSVggKyBudW1iZXIsIG5vcm1hbGl6ZWQpO1xuICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICAvLyBTdG9yYWdlIHVuYXZhaWxhYmxlIG9yIGZ1bGw6IHJlbmRlcmluZyBkb2VzIG5vdCBkZXBlbmQgb24gdGhlIGNhY2hlXG4gICAgICAgIH1cbiAgICAgICAgcmV0dXJuIG5vcm1hbGl6ZWQ7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIERyb3AgZXZlcnkgY2FjaGVkIHJlcHJlc2VudGF0aW9uLCBlLmcuIGFmdGVyIGFuIGV4dGVuc2lvbiB3YXMgZGVsZXRlZCBvciBjaGFuZ2VkOiB0aGUgQVBJXG4gICAgICogYW5zd2VyIG91dHJhbmtzIHRoZSBDRFIgbmFtZSwgc28gYSBzdGFsZSBlbnRyeSB3b3VsZCBiZSBzaG93biBvbiBldmVyeSByb3cgb2YgdGhhdCBudW1iZXIuXG4gICAgICovXG4gICAgY2xlYXJSZXByZXNlbnRDYWNoZSgpIHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIGNvbnN0IHN0YWxlS2V5cyA9IFtdO1xuICAgICAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzZXNzaW9uU3RvcmFnZS5sZW5ndGg7IGkgKz0gMSkge1xuICAgICAgICAgICAgICAgIGNvbnN0IGtleSA9IHNlc3Npb25TdG9yYWdlLmtleShpKTtcbiAgICAgICAgICAgICAgICBpZiAoa2V5ICE9PSBudWxsICYmIGtleS5pbmRleE9mKEV4dGVuc2lvbnNBUEkuUkVQUkVTRU5UX0NBQ0hFX1BSRUZJWCkgPT09IDApIHtcbiAgICAgICAgICAgICAgICAgICAgc3RhbGVLZXlzLnB1c2goa2V5KTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICAkLmVhY2goc3RhbGVLZXlzLCAoaW5kZXgsIGtleSkgPT4gc2Vzc2lvblN0b3JhZ2UucmVtb3ZlSXRlbShrZXkpKTtcbiAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgLy8gU3RvcmFnZSB1bmF2YWlsYWJsZTogbm90aGluZyBjYWNoZWQsIG5vdGhpbmcgdG8gZHJvcFxuICAgICAgICB9XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFJlbmRlciBhIG51bWJlciB3aXRoIGl0cyByZXByZXNlbnRhdGlvbi4gVGhlIEFQSSBhbnN3ZXIgd2luczsgdGhlIHJvdydzIENEUiBuYW1lIGlzIHNob3duXG4gICAgICogb25seSB3aGVuIHRoZSBBUEkga25vd3Mgbm90aGluZyBidXQgdGhlIG51bWJlciBpdHNlbGYgKGV4dGVybmFsIG9yIHVua25vd24gbnVtYmVycykuXG4gICAgICogVGhlIENEUi1lbnJpY2hlZCBIVE1MIGdvZXMgdG8gdGhlIERPTSBvbmx5OiBpdCBiZWxvbmdzIHRvIHRoaXMgcm93LCBub3QgdG8gdGhlIG51bWJlci5cbiAgICAgKiBAcGFyYW0ge0hUTUxFbGVtZW50fSBlbCAtIFRoZSBlbGVtZW50IHNob3dpbmcgdGhlIG51bWJlclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfG51bGx9IHJlcHJlc2VudCAtIFRoZSBBUEkgcmVwcmVzZW50YXRpb24sIG9yIG51bGwgd2hlbiB0aGUgQVBJIHJldHVybmVkIG5vbmVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbnVtYmVyIC0gVGhlIHBob25lIG51bWJlclxuICAgICAqL1xuICAgIHJlbmRlclJlcHJlc2VudChlbCwgcmVwcmVzZW50LCBudW1iZXIpIHtcbiAgICAgICAgaWYgKHJlcHJlc2VudCAmJiByZXByZXNlbnQgIT09IG51bWJlcikge1xuICAgICAgICAgICAgJChlbCkuaHRtbChyZXByZXNlbnQpO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGNkck5hbWUgPSAkKGVsKS5hdHRyKCdkYXRhLWNkci1uYW1lJyk7XG4gICAgICAgIGlmIChFeHRlbnNpb25zQVBJLmlzVXNhYmxlQ2RyTmFtZShjZHJOYW1lLCBudW1iZXIpKSB7XG4gICAgICAgICAgICAkKGVsKS5odG1sKEV4dGVuc2lvbnNBUEkuYnVpbGRDZHJOYW1lSHRtbChjZHJOYW1lLCBudW1iZXIpKTtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBHZXQgZXh0ZW5zaW9ucyBmb3Igc2VsZWN0IGRyb3Bkb3duIChhbGlhcyBmb3IgZ2V0Rm9yU2VsZWN0IGN1c3RvbSBtZXRob2QpXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHR5cGUgLSBUeXBlIG9mIGV4dGVuc2lvbnMgKCdhbGwnLCAnaW50ZXJuYWwnLCAncGhvbmVzJywgJ3JvdXRpbmcnKVxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb259IGNhbGxiYWNrIC0gQ2FsbGJhY2sgZnVuY3Rpb25cbiAgICAgKi9cbiAgICBnZXRGb3JTZWxlY3QodHlwZSA9ICdyb3V0aW5nJywgY2FsbGJhY2spIHtcbiAgICAgICAgLy8gU3VwcG9ydCBvbGQgc2lnbmF0dXJlIHdoZXJlIGNhbGxiYWNrIGlzIHRoZSBmaXJzdCBwYXJhbWV0ZXJcbiAgICAgICAgaWYgKHR5cGVvZiB0eXBlID09PSAnZnVuY3Rpb24nKSB7XG4gICAgICAgICAgICBjYWxsYmFjayA9IHR5cGU7XG4gICAgICAgICAgICB0eXBlID0gJ3JvdXRpbmcnO1xuICAgICAgICB9XG5cbiAgICAgICAgcmV0dXJuIHRoaXMuY2FsbEN1c3RvbU1ldGhvZCgnZ2V0Rm9yU2VsZWN0JywgeyB0eXBlIH0sIGNhbGxiYWNrKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2hlY2sgaWYgZXh0ZW5zaW9uIG51bWJlciBpcyBhdmFpbGFibGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbnVtYmVyIC0gRXh0ZW5zaW9uIG51bWJlciB0byBjaGVja1xuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb259IGNhbGxiYWNrIC0gQ2FsbGJhY2sgZnVuY3Rpb25cbiAgICAgKi9cbiAgICBhdmFpbGFibGUobnVtYmVyLCBjYWxsYmFjaykge1xuICAgICAgICByZXR1cm4gdGhpcy5jYWxsQ3VzdG9tTWV0aG9kKCdhdmFpbGFibGUnLCB7IG51bWJlciB9LCBjYWxsYmFjaywgJ1BPU1QnKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0IHBob25lIHJlcHJlc2VudGF0aW9ucyBmb3IgbXVsdGlwbGUgbnVtYmVyc1xuICAgICAqIEBwYXJhbSB7YXJyYXl9IG51bWJlcnMgLSBBcnJheSBvZiBudW1iZXJzXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbn0gY2FsbGJhY2sgLSBDYWxsYmFjayBmdW5jdGlvblxuICAgICAqL1xuICAgIGdldFBob25lc1JlcHJlc2VudChudW1iZXJzLCBjYWxsYmFjaykge1xuICAgICAgICByZXR1cm4gdGhpcy5jYWxsQ3VzdG9tTWV0aG9kKCdnZXRQaG9uZXNSZXByZXNlbnQnLCB7IG51bWJlcnMgfSwgY2FsbGJhY2ssICdQT1NUJyk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEdldCBwaG9uZSByZXByZXNlbnRhdGlvbiBmb3Igc2luZ2xlIG51bWJlclxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBudW1iZXIgLSBQaG9uZSBudW1iZXJcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9ufSBjYWxsYmFjayAtIENhbGxiYWNrIGZ1bmN0aW9uXG4gICAgICovXG4gICAgZ2V0UGhvbmVSZXByZXNlbnQobnVtYmVyLCBjYWxsYmFjaykge1xuICAgICAgICByZXR1cm4gdGhpcy5jYWxsQ3VzdG9tTWV0aG9kKCdnZXRQaG9uZVJlcHJlc2VudCcsIHsgbnVtYmVyIH0sIGNhbGxiYWNrLCAnUE9TVCcpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBGb3JtYXRzIHRoZSBkcm9wZG93biByZXN1bHRzIGJ5IGFkZGluZyBuZWNlc3NhcnkgZGF0YS5cbiAgICAgKlxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSByZXNwb25zZSAtIFJlc3BvbnNlIGZyb20gdGhlIHNlcnZlci5cbiAgICAgKiBAcGFyYW0ge0Jvb2xlYW59IGFkZEVtcHR5IC0gQSBmbGFnIHRvIGRlY2lkZSBpZiBhbiBlbXB0eSBvYmplY3QgbmVlZHMgdG8gYmUgYWRkZWQgdG8gdGhlIHJlc3VsdC5cbiAgICAgKiBAcmV0dXJuIHtPYmplY3R9IGZvcm1hdHRlZFJlc3BvbnNlIC0gVGhlIGZvcm1hdHRlZCByZXNwb25zZS5cbiAgICAgKi9cbiAgICBmb3JtYXREcm9wZG93blJlc3VsdHMocmVzcG9uc2UsIGFkZEVtcHR5KSB7XG4gICAgICAgIGNvbnN0IGZvcm1hdHRlZFJlc3BvbnNlID0ge1xuICAgICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgICByZXN1bHRzOiBbXSxcbiAgICAgICAgfTtcbiAgICAgICAgaWYgKGFkZEVtcHR5KSB7XG4gICAgICAgICAgICBmb3JtYXR0ZWRSZXNwb25zZS5yZXN1bHRzLnB1c2goe1xuICAgICAgICAgICAgICAgIG5hbWU6ICctJyxcbiAgICAgICAgICAgICAgICB2YWx1ZTogLTEsXG4gICAgICAgICAgICAgICAgdHlwZTogJycsXG4gICAgICAgICAgICAgICAgdHlwZUxvY2FsaXplZDogJycsXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmIChyZXNwb25zZSkge1xuICAgICAgICAgICAgZm9ybWF0dGVkUmVzcG9uc2Uuc3VjY2VzcyA9IHRydWU7XG4gICAgICAgICAgICAkLmVhY2gocmVzcG9uc2UuZGF0YSwgKGluZGV4LCBpdGVtKSA9PiB7XG4gICAgICAgICAgICAgICAgZm9ybWF0dGVkUmVzcG9uc2UucmVzdWx0cy5wdXNoKHtcbiAgICAgICAgICAgICAgICAgICAgLy8gU2FmZWx5IHByb2Nlc3MgbmFtZSBmaWVsZCAtIGFsbG93IG9ubHkgc3BlY2lmaWMgaWNvbiBwYXR0ZXJuc1xuICAgICAgICAgICAgICAgICAgICBuYW1lOiBTZWN1cml0eVV0aWxzLnNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKGl0ZW0ubmFtZSksXG4gICAgICAgICAgICAgICAgICAgIHZhbHVlOiBpdGVtLnZhbHVlLFxuICAgICAgICAgICAgICAgICAgICB0eXBlOiBpdGVtLnR5cGUsXG4gICAgICAgICAgICAgICAgICAgIHR5cGVMb2NhbGl6ZWQ6IGl0ZW0udHlwZUxvY2FsaXplZCxcbiAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgICAgcmV0dXJuIGZvcm1hdHRlZFJlc3BvbnNlO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBHZXQgZHJvcGRvd24gc2V0dGluZ3MgZm9yIGV4dGVuc2lvbnMgKHVuaXZlcnNhbCBtZXRob2QpXG4gICAgICogVGhpcyBtZXRob2QgaXMgZGVzaWduZWQgdG8gd29yayB3aXRoIFNlbWFudGljVUlEcm9wZG93bkNvbXBvbmVudFxuICAgICAqXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbnxvYmplY3R9IG9uQ2hhbmdlQ2FsbGJhY2sgLSBDYWxsYmFjayB3aGVuIHNlbGVjdGlvbiBjaGFuZ2VzIE9SIG9wdGlvbnMgb2JqZWN0XG4gICAgICogQHBhcmFtIHtvYmplY3R9IG9wdGlvbnMgLSBBZGRpdGlvbmFsIG9wdGlvbnMgKHdoZW4gZmlyc3QgcGFyYW0gaXMgY2FsbGJhY2spXG4gICAgICogQHJldHVybiB7b2JqZWN0fSBTZXR0aW5ncyBvYmplY3QgZm9yIFNlbWFudGljVUlEcm9wZG93bkNvbXBvbmVudFxuICAgICAqL1xuICAgIGdldERyb3Bkb3duU2V0dGluZ3M6IGZ1bmN0aW9uKG9uQ2hhbmdlQ2FsbGJhY2ssIG9wdGlvbnMpIHtcbiAgICAgICAgLy8gSGFuZGxlIGRpZmZlcmVudCBwYXJhbWV0ZXIgY29tYmluYXRpb25zXG4gICAgICAgIGxldCBjYWxsYmFjayA9IG9uQ2hhbmdlQ2FsbGJhY2s7XG4gICAgICAgIGxldCBzZXR0aW5ncyA9IG9wdGlvbnMgfHwge307XG5cbiAgICAgICAgLy8gSWYgZmlyc3QgcGFyYW1ldGVyIGlzIGFuIG9iamVjdCwgdHJlYXQgaXQgYXMgb3B0aW9uc1xuICAgICAgICBpZiAodHlwZW9mIG9uQ2hhbmdlQ2FsbGJhY2sgPT09ICdvYmplY3QnICYmIG9uQ2hhbmdlQ2FsbGJhY2sgIT09IG51bGwpIHtcbiAgICAgICAgICAgIHNldHRpbmdzID0gb25DaGFuZ2VDYWxsYmFjaztcbiAgICAgICAgICAgIGNhbGxiYWNrID0gc2V0dGluZ3Mub25DaGFuZ2U7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBFeHRyYWN0IHNldHRpbmdzIHdpdGggZGVmYXVsdHNcbiAgICAgICAgY29uc3QgdHlwZSA9IHNldHRpbmdzLnR5cGUgfHwgJ3JvdXRpbmcnO1xuICAgICAgICBjb25zdCBhZGRFbXB0eSA9IHNldHRpbmdzLmFkZEVtcHR5ICE9PSB1bmRlZmluZWQgPyBzZXR0aW5ncy5hZGRFbXB0eSA6IGZhbHNlO1xuICAgICAgICBjb25zdCBleGNsdWRlRXh0ZW5zaW9ucyA9IHNldHRpbmdzLmV4Y2x1ZGVFeHRlbnNpb25zIHx8IFtdO1xuICAgICAgICBjb25zdCBjbGVhck9uRW1wdHkgPSBzZXR0aW5ncy5jbGVhck9uRW1wdHkgIT09IHVuZGVmaW5lZCA/IHNldHRpbmdzLmNsZWFyT25FbXB0eSA6IHRydWU7XG5cbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGFwaVNldHRpbmdzOiB7XG4gICAgICAgICAgICAgICAgdXJsOiBFeHRlbnNpb25zQVBJLmVuZHBvaW50cy5nZXRGb3JTZWxlY3QgKyAnP3R5cGU9e3R5cGV9JyxcbiAgICAgICAgICAgICAgICB1cmxEYXRhOiB7XG4gICAgICAgICAgICAgICAgICAgIHR5cGU6IHR5cGVcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIGNhY2hlOiBmYWxzZSxcbiAgICAgICAgICAgICAgICBvblJlc3BvbnNlOiBmdW5jdGlvbihyZXNwb25zZSkge1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBmb3JtYXR0ZWRSZXNwb25zZSA9IEV4dGVuc2lvbnNBUEkuZm9ybWF0RHJvcGRvd25SZXN1bHRzKHJlc3BvbnNlLCBhZGRFbXB0eSk7XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gRmlsdGVyIG91dCBleGNsdWRlZCBleHRlbnNpb25zIGlmIHNwZWNpZmllZFxuICAgICAgICAgICAgICAgICAgICBpZiAoZXhjbHVkZUV4dGVuc2lvbnMubGVuZ3RoID4gMCAmJiBmb3JtYXR0ZWRSZXNwb25zZS5yZXN1bHRzKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICBmb3JtYXR0ZWRSZXNwb25zZS5yZXN1bHRzID0gZm9ybWF0dGVkUmVzcG9uc2UucmVzdWx0cy5maWx0ZXIoaXRlbSA9PiB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuICFleGNsdWRlRXh0ZW5zaW9ucy5pbmNsdWRlcyhpdGVtLnZhbHVlKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIGZvcm1hdHRlZFJlc3BvbnNlO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBpZ25vcmVDYXNlOiB0cnVlLFxuICAgICAgICAgICAgZnVsbFRleHRTZWFyY2g6IHRydWUsXG4gICAgICAgICAgICBmaWx0ZXJSZW1vdGVEYXRhOiB0cnVlLFxuICAgICAgICAgICAgc2F2ZVJlbW90ZURhdGE6IGZhbHNlLFxuICAgICAgICAgICAgZm9yY2VTZWxlY3Rpb246IGZhbHNlLFxuICAgICAgICAgICAgaGlkZURpdmlkZXJzOiAnZW1wdHknLFxuICAgICAgICAgICAgb25DaGFuZ2U6IGZ1bmN0aW9uKHZhbHVlLCB0ZXh0LCAkY2hvaWNlKSB7XG4gICAgICAgICAgICAgICAgLy8gSGFuZGxlIGVtcHR5IHZhbHVlICgtMSkgaWYgY2xlYXJPbkVtcHR5IGlzIGVuYWJsZWRcbiAgICAgICAgICAgICAgICBpZiAoY2xlYXJPbkVtcHR5ICYmIHBhcnNlSW50KHZhbHVlLCAxMCkgPT09IC0xKSB7XG4gICAgICAgICAgICAgICAgICAgICQodGhpcykuZHJvcGRvd24oJ2NsZWFyJyk7XG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgLy8gQ2FsbCB0aGUgcHJvdmlkZWQgY2FsbGJhY2sgaWYgaXQgZXhpc3RzXG4gICAgICAgICAgICAgICAgaWYgKHR5cGVvZiBjYWxsYmFjayA9PT0gJ2Z1bmN0aW9uJykge1xuICAgICAgICAgICAgICAgICAgICBjYWxsYmFjayh2YWx1ZSwgdGV4dCwgJGNob2ljZSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHRlbXBsYXRlczoge1xuICAgICAgICAgICAgICAgIG1lbnU6IEV4dGVuc2lvbnNBUEkuY3VzdG9tRHJvcGRvd25NZW51LFxuICAgICAgICAgICAgfVxuICAgICAgICB9O1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDb25zdHJ1Y3RzIGRyb3Bkb3duIHNldHRpbmdzIGZvciBleHRlbnNpb25zIHdpdGggYW4gZW1wdHkgZmllbGQuXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2JPbkNoYW5nZSAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIHdoZW4gdGhlIGRyb3Bkb3duIHNlbGVjdGlvbiBjaGFuZ2VzLlxuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRoZSBkcm9wZG93biBzZXR0aW5ncy5cbiAgICAgKi9cbiAgICBnZXREcm9wZG93blNldHRpbmdzV2l0aEVtcHR5KGNiT25DaGFuZ2UgPSBudWxsKSB7XG4gICAgICAgIHJldHVybiBFeHRlbnNpb25zQVBJLmdldERyb3Bkb3duU2V0dGluZ3Moe1xuICAgICAgICAgICAgb25DaGFuZ2U6IGNiT25DaGFuZ2UsXG4gICAgICAgICAgICB0eXBlOiAnYWxsJyxcbiAgICAgICAgICAgIGFkZEVtcHR5OiB0cnVlLFxuICAgICAgICAgICAgY2xlYXJPbkVtcHR5OiB0cnVlXG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDb25zdHJ1Y3RzIGRyb3Bkb3duIHNldHRpbmdzIGZvciBleHRlbnNpb25zIHdpdGhvdXQgYW4gZW1wdHkgZmllbGQuXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2JPbkNoYW5nZSAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIHdoZW4gdGhlIGRyb3Bkb3duIHNlbGVjdGlvbiBjaGFuZ2VzLlxuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRoZSBkcm9wZG93biBzZXR0aW5ncy5cbiAgICAgKi9cbiAgICBnZXREcm9wZG93blNldHRpbmdzV2l0aG91dEVtcHR5KGNiT25DaGFuZ2UgPSBudWxsKSB7XG4gICAgICAgIHJldHVybiBFeHRlbnNpb25zQVBJLmdldERyb3Bkb3duU2V0dGluZ3Moe1xuICAgICAgICAgICAgb25DaGFuZ2U6IGNiT25DaGFuZ2UsXG4gICAgICAgICAgICB0eXBlOiAnYWxsJyxcbiAgICAgICAgICAgIGFkZEVtcHR5OiBmYWxzZSxcbiAgICAgICAgICAgIGNsZWFyT25FbXB0eTogZmFsc2VcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENvbnN0cnVjdHMgZHJvcGRvd24gc2V0dGluZ3MgZm9yIHJvdXRpbmcgZXh0ZW5zaW9ucy5cbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYk9uQ2hhbmdlIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgd2hlbiB0aGUgZHJvcGRvd24gc2VsZWN0aW9uIGNoYW5nZXMuXG4gICAgICogQHJldHVybnMge09iamVjdH0gVGhlIGRyb3Bkb3duIHNldHRpbmdzLlxuICAgICAqL1xuICAgIGdldERyb3Bkb3duU2V0dGluZ3NGb3JSb3V0aW5nKGNiT25DaGFuZ2UgPSBudWxsKSB7XG4gICAgICAgIHJldHVybiBFeHRlbnNpb25zQVBJLmdldERyb3Bkb3duU2V0dGluZ3Moe1xuICAgICAgICAgICAgb25DaGFuZ2U6IGNiT25DaGFuZ2UsXG4gICAgICAgICAgICB0eXBlOiAncm91dGluZycsXG4gICAgICAgICAgICBhZGRFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICBjbGVhck9uRW1wdHk6IGZhbHNlXG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDb25zdHJ1Y3RzIGRyb3Bkb3duIHNldHRpbmdzIGZvciByb3V0aW5nIGV4dGVuc2lvbnMgd2l0aCBleGNsdXNpb24gc3VwcG9ydC5cbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYk9uQ2hhbmdlIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgd2hlbiB0aGUgZHJvcGRvd24gc2VsZWN0aW9uIGNoYW5nZXMuXG4gICAgICogQHBhcmFtIHtzdHJpbmdbXX0gZXhjbHVkZUV4dGVuc2lvbnMgLSBBcnJheSBvZiBleHRlbnNpb24gdmFsdWVzIHRvIGV4Y2x1ZGUgZnJvbSBkcm9wZG93bi5cbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUaGUgZHJvcGRvd24gc2V0dGluZ3MuXG4gICAgICovXG4gICAgZ2V0RHJvcGRvd25TZXR0aW5nc0ZvclJvdXRpbmdXaXRoRXhjbHVzaW9uKGNiT25DaGFuZ2UgPSBudWxsLCBleGNsdWRlRXh0ZW5zaW9ucyA9IFtdKSB7XG4gICAgICAgIHJldHVybiBFeHRlbnNpb25zQVBJLmdldERyb3Bkb3duU2V0dGluZ3Moe1xuICAgICAgICAgICAgb25DaGFuZ2U6IGNiT25DaGFuZ2UsXG4gICAgICAgICAgICB0eXBlOiAncm91dGluZycsXG4gICAgICAgICAgICBhZGRFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICBjbGVhck9uRW1wdHk6IGZhbHNlLFxuICAgICAgICAgICAgZXhjbHVkZUV4dGVuc2lvbnM6IGV4Y2x1ZGVFeHRlbnNpb25zXG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDb25zdHJ1Y3RzIGRyb3Bkb3duIHNldHRpbmdzIGZvciBpbnRlcm5hbCBleHRlbnNpb25zIHdpdGhvdXQgYW4gZW1wdHkgZmllbGQuXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2JPbkNoYW5nZSAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIHdoZW4gdGhlIGRyb3Bkb3duIHNlbGVjdGlvbiBjaGFuZ2VzLlxuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRoZSBkcm9wZG93biBzZXR0aW5ncy5cbiAgICAgKi9cbiAgICBnZXREcm9wZG93blNldHRpbmdzT25seUludGVybmFsV2l0aG91dEVtcHR5KGNiT25DaGFuZ2UgPSBudWxsKSB7XG4gICAgICAgIHJldHVybiBFeHRlbnNpb25zQVBJLmdldERyb3Bkb3duU2V0dGluZ3Moe1xuICAgICAgICAgICAgb25DaGFuZ2U6IGNiT25DaGFuZ2UsXG4gICAgICAgICAgICB0eXBlOiAnaW50ZXJuYWwnLFxuICAgICAgICAgICAgYWRkRW1wdHk6IGZhbHNlLFxuICAgICAgICAgICAgY2xlYXJPbkVtcHR5OiBmYWxzZVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ29uc3RydWN0cyBkcm9wZG93biBzZXR0aW5ncyBmb3IgaW50ZXJuYWwgZXh0ZW5zaW9ucyB3aXRoIGFuIGVtcHR5IGZpZWxkLlxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IGNiT25DaGFuZ2UgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCB3aGVuIHRoZSBkcm9wZG93biBzZWxlY3Rpb24gY2hhbmdlcy5cbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUaGUgZHJvcGRvd24gc2V0dGluZ3MuXG4gICAgICovXG4gICAgZ2V0RHJvcGRvd25TZXR0aW5nc09ubHlJbnRlcm5hbFdpdGhFbXB0eShjYk9uQ2hhbmdlID0gbnVsbCkge1xuICAgICAgICByZXR1cm4gRXh0ZW5zaW9uc0FQSS5nZXREcm9wZG93blNldHRpbmdzKHtcbiAgICAgICAgICAgIG9uQ2hhbmdlOiBjYk9uQ2hhbmdlLFxuICAgICAgICAgICAgdHlwZTogJ2ludGVybmFsJyxcbiAgICAgICAgICAgIGFkZEVtcHR5OiB0cnVlLFxuICAgICAgICAgICAgY2xlYXJPbkVtcHR5OiB0cnVlXG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDaGVja3MgaWYgdGhlIG5ldyBleHRlbnNpb24gbnVtYmVyIGlzIGF2YWlsYWJsZS5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gb2xkTnVtYmVyIC0gVGhlIG9yaWdpbmFsIGV4dGVuc2lvbiBudW1iZXIuXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG5ld051bWJlciAtIFRoZSBuZXcgZXh0ZW5zaW9uIG51bWJlciB0byBjaGVjay5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gY3NzQ2xhc3NOYW1lIC0gVGhlIENTUyBjbGFzcyBuYW1lIGZvciB0aGUgaW5wdXQgZWxlbWVudC5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdXNlcklkIC0gVGhlIElEIG9mIHRoZSB1c2VyIGFzc29jaWF0ZWQgd2l0aCB0aGUgZXh0ZW5zaW9uLlxuICAgICAqL1xuICAgIGNoZWNrQXZhaWxhYmlsaXR5KG9sZE51bWJlciwgbmV3TnVtYmVyLCBjc3NDbGFzc05hbWUgPSAnZXh0ZW5zaW9uJywgdXNlcklkID0gJycpIHtcbiAgICAgICAgaWYgKG9sZE51bWJlciA9PT0gbmV3TnVtYmVyIHx8IG5ld051bWJlci5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgICQoYC51aS5pbnB1dC4ke2Nzc0NsYXNzTmFtZX1gKS5wYXJlbnQoKS5yZW1vdmVDbGFzcygnZXJyb3InKTtcbiAgICAgICAgICAgICQoYCMke2Nzc0NsYXNzTmFtZX0tZXJyb3JgKS5hZGRDbGFzcygnaGlkZGVuJyk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAvLyBDbGVhciBleGlzdGluZyB0aW1lb3V0IGZvciB0aGlzIENTUyBjbGFzc1xuICAgICAgICBpZiAodGhpcy5kZWJvdW5jZVRpbWVvdXRzW2Nzc0NsYXNzTmFtZV0pIHtcbiAgICAgICAgICAgIGNsZWFyVGltZW91dCh0aGlzLmRlYm91bmNlVGltZW91dHNbY3NzQ2xhc3NOYW1lXSk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBTZXQgbmV3IHRpbWVvdXQgd2l0aCA1MDBtcyBkZWJvdW5jZVxuICAgICAgICB0aGlzLmRlYm91bmNlVGltZW91dHNbY3NzQ2xhc3NOYW1lXSA9IHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgICAgLy8gVXNlIHYzIEFQSSB0aHJvdWdoIEV4dGVuc2lvbnNBUElcbiAgICAgICAgICAgIEV4dGVuc2lvbnNBUEkuYXZhaWxhYmxlKG5ld051bWJlciwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICAgICAgJChgLnVpLmlucHV0LiR7Y3NzQ2xhc3NOYW1lfWApLnJlbW92ZUNsYXNzKCdsb2FkaW5nJyk7XG5cbiAgICAgICAgICAgICAgICBpZiAocmVzcG9uc2UgJiYgcmVzcG9uc2UucmVzdWx0ID09PSB0cnVlICYmIHJlc3BvbnNlLmRhdGEpIHtcbiAgICAgICAgICAgICAgICAgICAgaWYgKHJlc3BvbnNlLmRhdGFbJ2F2YWlsYWJsZSddID09PSB0cnVlKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAkKGAudWkuaW5wdXQuJHtjc3NDbGFzc05hbWV9YCkucGFyZW50KCkucmVtb3ZlQ2xhc3MoJ2Vycm9yJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICAkKGAjJHtjc3NDbGFzc05hbWV9LWVycm9yYCkuYWRkQ2xhc3MoJ2hpZGRlbicpO1xuICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKHVzZXJJZC5sZW5ndGggPiAwICYmIHBhcnNlSW50KHJlc3BvbnNlLmRhdGFbJ3VzZXJJZCddKSA9PT0gcGFyc2VJbnQodXNlcklkKSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgJChgLnVpLmlucHV0LiR7Y3NzQ2xhc3NOYW1lfWApLnBhcmVudCgpLnJlbW92ZUNsYXNzKCdlcnJvcicpO1xuICAgICAgICAgICAgICAgICAgICAgICAgJChgIyR7Y3NzQ2xhc3NOYW1lfS1lcnJvcmApLmFkZENsYXNzKCdoaWRkZW4nKTtcbiAgICAgICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICQoYC51aS5pbnB1dC4ke2Nzc0NsYXNzTmFtZX1gKS5wYXJlbnQoKS5hZGRDbGFzcygnZXJyb3InKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIGxldCBtZXNzYWdlID0gYCR7Z2xvYmFsVHJhbnNsYXRlLmV4X1RoaXNOdW1iZXJJc05vdEZyZWV9OiZuYnNwYDtcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChnbG9iYWxUcmFuc2xhdGVbcmVzcG9uc2UuZGF0YVsncmVwcmVzZW50J11dICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBtZXNzYWdlID0gZ2xvYmFsVHJhbnNsYXRlW3Jlc3BvbnNlLmRhdGFbJ3JlcHJlc2VudCddXTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgbWVzc2FnZSArPSByZXNwb25zZS5kYXRhWydyZXByZXNlbnQnXTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgICAgICQoYCMke2Nzc0NsYXNzTmFtZX0tZXJyb3JgKS5yZW1vdmVDbGFzcygnaGlkZGVuJykuaHRtbChtZXNzYWdlKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIEhhbmRsZSBlcnJvciByZXNwb25zZVxuICAgICAgICAgICAgICAgICAgICAkKGAudWkuaW5wdXQuJHtjc3NDbGFzc05hbWV9YCkucGFyZW50KCkuYWRkQ2xhc3MoJ2Vycm9yJyk7XG4gICAgICAgICAgICAgICAgICAgICQoYCMke2Nzc0NsYXNzTmFtZX0tZXJyb3JgKS5yZW1vdmVDbGFzcygnaGlkZGVuJykuaHRtbChnbG9iYWxUcmFuc2xhdGUuZXhfVGhpc051bWJlcklzTm90RnJlZSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSk7XG5cbiAgICAgICAgICAgIC8vIFNob3cgbG9hZGluZyBzdGF0ZVxuICAgICAgICAgICAgJChgLnVpLmlucHV0LiR7Y3NzQ2xhc3NOYW1lfWApLmFkZENsYXNzKCdsb2FkaW5nJyk7XG4gICAgICAgIH0sIDUwMCk7IC8vIDUwMG1zIGRlYm91bmNlIGRlbGF5XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEdldHMgcGhvbmUgZXh0ZW5zaW9ucy5cbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYWxsQmFjayAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIHdoZW4gdGhlIHBob25lIGV4dGVuc2lvbnMgaGF2ZSBiZWVuIHJldHJpZXZlZC5cbiAgICAgKi9cbiAgICBnZXRQaG9uZUV4dGVuc2lvbnMoY2FsbEJhY2spIHtcbiAgICAgICAgRXh0ZW5zaW9uc0FQSS5nZXRGb3JTZWxlY3QoJ3Bob25lcycsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLnJlc3VsdCA9PT0gdHJ1ZSkge1xuICAgICAgICAgICAgICAgIGNvbnN0IGZvcm1hdHRlZFJlc3BvbnNlID0gRXh0ZW5zaW9uc0FQSS5mb3JtYXREcm9wZG93blJlc3VsdHMocmVzcG9uc2UsIGZhbHNlKTtcbiAgICAgICAgICAgICAgICBjYWxsQmFjayhmb3JtYXR0ZWRSZXNwb25zZSk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIGNhbGxCYWNrKHsgc3VjY2VzczogZmFsc2UsIHJlc3VsdHM6IFtdIH0pO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0cyBleHRlbnNpb25zIGZvciBzZWxlY3QgZHJvcGRvd24uXG4gICAgICogVGhpcyBtZXRob2QgaXMgdXNlZCBieSBvdXQtb2Ytd29yay10aW1lIGZvcm1zIGFuZCBvdGhlciBtb2R1bGVzLlxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IGNhbGxCYWNrIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgd2hlbiB0aGUgZXh0ZW5zaW9ucyBoYXZlIGJlZW4gcmV0cmlldmVkLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIC0gVGhlIHR5cGUgb2YgZXh0ZW5zaW9ucyB0byByZXRyaWV2ZSAoYWxsLCBpbnRlcm5hbCwgcGhvbmVzLCByb3V0aW5nKS4gRGVmYXVsdDogJ3JvdXRpbmcnXG4gICAgICovXG4gICAgZ2V0Rm9yU2VsZWN0Q2FsbGJhY2soY2FsbEJhY2ssIHR5cGUgPSAncm91dGluZycpIHtcbiAgICAgICAgRXh0ZW5zaW9uc0FQSS5nZXRGb3JTZWxlY3QodHlwZSwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICBpZiAocmVzcG9uc2UgJiYgcmVzcG9uc2UucmVzdWx0ID09PSB0cnVlKSB7XG4gICAgICAgICAgICAgICAgY29uc3QgZm9ybWF0dGVkUmVzcG9uc2UgPSBFeHRlbnNpb25zQVBJLmZvcm1hdERyb3Bkb3duUmVzdWx0cyhyZXNwb25zZSwgZmFsc2UpO1xuICAgICAgICAgICAgICAgIGNhbGxCYWNrKGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBjYWxsQmFjayhbXSk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDcmVhdGVzIGFuIEhUTUwgc3RyaW5nIGZvciBhIGN1c3RvbSBkcm9wZG93biBtZW51LlxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSByZXNwb25zZSAtIFRoZSByZXNwb25zZSBjb250YWluaW5nIGRyb3Bkb3duIG1lbnUgb3B0aW9ucy5cbiAgICAgKiBAcGFyYW0ge09iamVjdH0gZmllbGRzIC0gVGhlIGZpZWxkcyBpbiB0aGUgcmVzcG9uc2UgdG8gdXNlIGZvciB0aGUgbWVudSBvcHRpb25zLlxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFRoZSBIVE1MIHN0cmluZyBmb3IgdGhlIGN1c3RvbSBkcm9wZG93biBtZW51LlxuICAgICAqL1xuICAgIGN1c3RvbURyb3Bkb3duTWVudShyZXNwb25zZSwgZmllbGRzKSB7XG4gICAgICAgIGNvbnN0IHZhbHVlcyA9IHJlc3BvbnNlW2ZpZWxkcy52YWx1ZXNdIHx8IHt9O1xuICAgICAgICBsZXQgaHRtbCA9ICcnO1xuICAgICAgICBsZXQgb2xkVHlwZSA9ICcnO1xuICAgICAgICAkLmVhY2godmFsdWVzLCAoaW5kZXgsIG9wdGlvbikgPT4ge1xuICAgICAgICAgICAgaWYgKG9wdGlvbi50eXBlICE9PSBvbGRUeXBlKSB7XG4gICAgICAgICAgICAgICAgb2xkVHlwZSA9IG9wdGlvbi50eXBlO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gJzxkaXYgY2xhc3M9XCJkaXZpZGVyXCI+PC9kaXY+JztcbiAgICAgICAgICAgICAgICBodG1sICs9ICdcdDxkaXYgY2xhc3M9XCJoZWFkZXJcIj4nO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gJ1x0PGkgY2xhc3M9XCJ0YWdzIGljb25cIj48L2k+JztcbiAgICAgICAgICAgICAgICBodG1sICs9IG9wdGlvbi50eXBlTG9jYWxpemVkO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gJzwvZGl2Pic7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBjb25zdCBtYXliZVRleHQgPSAob3B0aW9uW2ZpZWxkcy50ZXh0XSkgPyBgZGF0YS10ZXh0PVwiJHtvcHRpb25bZmllbGRzLnRleHRdfVwiYCA6ICcnO1xuICAgICAgICAgICAgY29uc3QgbWF5YmVEaXNhYmxlZCA9IChvcHRpb25bZmllbGRzLmRpc2FibGVkXSkgPyAnZGlzYWJsZWQgJyA6ICcnO1xuICAgICAgICAgICAgaHRtbCArPSBgPGRpdiBjbGFzcz1cIiR7bWF5YmVEaXNhYmxlZH1pdGVtXCIgZGF0YS12YWx1ZT1cIiR7b3B0aW9uW2ZpZWxkcy52YWx1ZV19XCIke21heWJlVGV4dH0+YDtcbiAgICAgICAgICAgIGh0bWwgKz0gb3B0aW9uW2ZpZWxkcy5uYW1lXTtcbiAgICAgICAgICAgIGh0bWwgKz0gJzwvZGl2Pic7XG4gICAgICAgIH0pO1xuICAgICAgICByZXR1cm4gaHRtbDtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVXBkYXRlIHBob25lIHJlcHJlc2VudGF0aW9ucyBmb3IgSFRNTCBlbGVtZW50cyB3aXRoIGEgc3BlY2lmaWMgY2xhc3MuXG4gICAgICpcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gaHRtbENsYXNzIC0gVGhlIEhUTUwgY2xhc3MgdG8gaWRlbnRpZnkgZWxlbWVudHMgZm9yIHVwZGF0ZS5cbiAgICAgKi9cbiAgICB1cGRhdGVQaG9uZXNSZXByZXNlbnQoaHRtbENsYXNzKSB7XG4gICAgICAgIGNvbnN0ICRwcmVwcm9jZXNzZWRPYmplY3RzID0gJChgLiR7aHRtbENsYXNzfWApO1xuICAgICAgICAvLyBDaGVjayBpZiB0aGVyZSBhcmUgZWxlbWVudHMgdG8gcHJvY2Vzc1xuICAgICAgICBpZiAoJHByZXByb2Nlc3NlZE9iamVjdHMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCBudW1iZXJzID0gW107XG5cbiAgICAgICAgLy8gSXRlcmF0ZSB0aHJvdWdoIGVhY2ggZWxlbWVudCBhbmQgdXBkYXRlIHJlcHJlc2VudGF0aW9ucyBpZiBhdmFpbGFibGVcbiAgICAgICAgJHByZXByb2Nlc3NlZE9iamVjdHMuZWFjaCgoaW5kZXgsIGVsKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBudW1iZXIgPSAkKGVsKS50ZXh0KCk7XG4gICAgICAgICAgICBjb25zdCByZXByZXNlbnQgPSBFeHRlbnNpb25zQVBJLmdldENhY2hlZFJlcHJlc2VudChudW1iZXIpO1xuICAgICAgICAgICAgaWYgKHJlcHJlc2VudCkge1xuICAgICAgICAgICAgICAgIEV4dGVuc2lvbnNBUEkucmVuZGVyUmVwcmVzZW50KGVsLCByZXByZXNlbnQsIG51bWJlcik7XG4gICAgICAgICAgICAgICAgJChlbCkucmVtb3ZlQ2xhc3MoaHRtbENsYXNzKTtcbiAgICAgICAgICAgIH0gZWxzZSBpZiAobnVtYmVycy5pbmRleE9mKG51bWJlcikgPT09IC0xKSB7XG4gICAgICAgICAgICAgICAgbnVtYmVycy5wdXNoKG51bWJlcik7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIENoZWNrIGlmIHRoZXJlIGFyZSBudW1iZXJzIHRvIGZldGNoIHJlcHJlc2VudGF0aW9ucyBmb3JcbiAgICAgICAgaWYgKG51bWJlcnMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAvLyBGZXRjaCBwaG9uZSByZXByZXNlbnRhdGlvbnMgdXNpbmcgdjMgQVBJXG4gICAgICAgIEV4dGVuc2lvbnNBUEkuZ2V0UGhvbmVzUmVwcmVzZW50KG51bWJlcnMsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgRXh0ZW5zaW9uc0FQSS5jYkFmdGVyR2V0UGhvbmVzUmVwcmVzZW50KHJlc3BvbnNlLCBodG1sQ2xhc3MsIG51bWJlcnMpO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2FsbGJhY2sgZnVuY3Rpb24gZXhlY3V0ZWQgYWZ0ZXIgZmV0Y2hpbmcgcGhvbmUgcmVwcmVzZW50YXRpb25zLlxuICAgICAqXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHJlc3BvbnNlIC0gVGhlIHJlc3BvbnNlIG9iamVjdCBmcm9tIHRoZSBBUEkgY2FsbC5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gaHRtbENsYXNzIC0gVGhlIEhUTUwgY2xhc3MgZm9yIGVsZW1lbnQgaWRlbnRpZmljYXRpb24uXG4gICAgICogQHBhcmFtIHtzdHJpbmdbXX0gcmVxdWVzdGVkTnVtYmVycyAtIE51bWJlcnMgdGhpcyByZXNwb25zZSB3YXMgcmVxdWVzdGVkIGZvci5cbiAgICAgKi9cbiAgICBjYkFmdGVyR2V0UGhvbmVzUmVwcmVzZW50KHJlc3BvbnNlLCBodG1sQ2xhc3MsIHJlcXVlc3RlZE51bWJlcnMpIHtcbiAgICAgICAgaWYgKHJlc3BvbnNlID09PSB1bmRlZmluZWQgfHwgcmVzcG9uc2UucmVzdWx0ICE9PSB0cnVlIHx8ICFyZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAvLyBUaGUgY2VsbHMga2VlcCB0aGVpciBjbGFzcywgdGhlIG5leHQgdXBkYXRlUGhvbmVzUmVwcmVzZW50KCkgY2FsbCByZXF1ZXN0cyB0aGVtIGFnYWluXG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAkKGAuJHtodG1sQ2xhc3N9YCkuZWFjaCgoaW5kZXgsIGVsKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBudW1iZXIgPSAkKGVsKS50ZXh0KCk7XG4gICAgICAgICAgICAvLyBUaGUgdGFibGUgbWF5IGhhdmUgYmVlbiByZWRyYXduIHdoaWxlIHRoZSByZXF1ZXN0IHdhcyBpbiBmbGlnaHQuIEEgY2VsbCBjYXJyeWluZyBhXG4gICAgICAgICAgICAvLyBudW1iZXIgdGhpcyByZXNwb25zZSBkb2VzIG5vdCBoYXZlIGJlbG9uZ3MgdG8gYSBsYXRlciByZXF1ZXN0LCBzdGlsbCBpbiBmbGlnaHQ6XG4gICAgICAgICAgICAvLyBoYW5kbGluZyBpdCBoZXJlIHdvdWxkIGRyb3AgaXRzIGNsYXNzIHdpdGhvdXQgYSByZXByZXNlbnRhdGlvbiB0byBzaG93IG9yIHRvIGNhY2hlLlxuICAgICAgICAgICAgaWYgKHJlcXVlc3RlZE51bWJlcnMuaW5kZXhPZihudW1iZXIpID09PSAtMSkge1xuICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGNvbnN0IGFwaVJlc3VsdCA9IHJlc3BvbnNlLmRhdGFbbnVtYmVyXTtcbiAgICAgICAgICAgIC8vIE51bWJlciBub3QgaW4gdGhlIEFQSSByZXNwb25zZSBhdCBhbGw6IG9ubHkgdGhlIENEUiBuYW1lIGNhbiBoZWxwIChub3RoaW5nIGNhY2hlZClcbiAgICAgICAgICAgIGNvbnN0IHJlcHJlc2VudCA9IChhcGlSZXN1bHQgIT09IHVuZGVmaW5lZCAmJiBhcGlSZXN1bHQgIT09IG51bGwpXG4gICAgICAgICAgICAgICAgPyBFeHRlbnNpb25zQVBJLnNldENhY2hlZFJlcHJlc2VudChudW1iZXIsIGFwaVJlc3VsdC5yZXByZXNlbnQpXG4gICAgICAgICAgICAgICAgOiBudWxsO1xuICAgICAgICAgICAgRXh0ZW5zaW9uc0FQSS5yZW5kZXJSZXByZXNlbnQoZWwsIHJlcHJlc2VudCwgbnVtYmVyKTtcbiAgICAgICAgICAgICQoZWwpLnJlbW92ZUNsYXNzKGh0bWxDbGFzcyk7XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBVcGRhdGUgdGhlIHJlcHJlc2VudGF0aW9uIG9mIGEgcGhvbmUgbnVtYmVyLlxuICAgICAqXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG51bWJlciAtIFRoZSBwaG9uZSBudW1iZXIgdG8gdXBkYXRlLlxuICAgICAqL1xuICAgIHVwZGF0ZVBob25lUmVwcmVzZW50KG51bWJlcikge1xuICAgICAgICBjb25zdCBudW1iZXJzID0gW107XG4gICAgICAgIG51bWJlcnMucHVzaChudW1iZXIpO1xuICAgICAgICBFeHRlbnNpb25zQVBJLmdldFBob25lc1JlcHJlc2VudChudW1iZXJzLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIC8vIENoZWNrIGlmIHRoZSByZXNwb25zZSBpcyB2YWxpZCBhbmQgY29udGFpbnMgdGhlIHJlcXVpcmVkIGRhdGFcbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAhPT0gdW5kZWZpbmVkXG4gICAgICAgICAgICAgICAgJiYgcmVzcG9uc2UucmVzdWx0ID09PSB0cnVlXG4gICAgICAgICAgICAgICAgJiYgcmVzcG9uc2UuZGF0YVtudW1iZXJdICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgICAgICBFeHRlbnNpb25zQVBJLnNldENhY2hlZFJlcHJlc2VudChudW1iZXIsIHJlc3BvbnNlLmRhdGFbbnVtYmVyXS5yZXByZXNlbnQpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2FsbGJhY2sgbWV0aG9kIGNhbGxlZCB3aGVuIGV4dGVuc2lvbiBkYXRhIGNoYW5nZXNcbiAgICAgKiBUaGlzIG1ldGhvZCBpcyBjYWxsZWQgZnJvbSB2YXJpb3VzIHBhcnRzIG9mIHRoZSBzeXN0ZW0gdG8gbm90aWZ5IGFib3V0IGNoYW5nZXNcbiAgICAgKi9cbiAgICBjYk9uRGF0YUNoYW5nZWQoKSB7XG4gICAgICAgIEV4dGVuc2lvbnNBUEkuY2xlYXJSZXByZXNlbnRDYWNoZSgpO1xuICAgICAgICBpZiAodHlwZW9mIEV4dGVuc2lvblNlbGVjdG9yICE9PSAndW5kZWZpbmVkJyAmJiBFeHRlbnNpb25TZWxlY3Rvci5yZWZyZXNoQWxsKSB7XG4gICAgICAgICAgICBFeHRlbnNpb25TZWxlY3Rvci5yZWZyZXNoQWxsKCk7XG4gICAgICAgIH1cbiAgICB9XG59KTtcblxuLyoqXG4gKiBCYWNrd2FyZCBjb21wYXRpYmlsaXR5IGFsaWFzXG4gKiBAZGVwcmVjYXRlZCBVc2UgRXh0ZW5zaW9uc0FQSSBkaXJlY3RseVxuICovXG5jb25zdCBFeHRlbnNpb25zID0gRXh0ZW5zaW9uc0FQSTtcblxuLy8gQWRkIHNwZWNpZmljIGFsaWFzIGZvciB0aGUgb2xkIGdldEZvclNlbGVjdCBtZXRob2Qgc2lnbmF0dXJlXG5FeHRlbnNpb25zLmdldEZvclNlbGVjdCA9IEV4dGVuc2lvbnNBUEkuZ2V0Rm9yU2VsZWN0Q2FsbGJhY2s7Il19