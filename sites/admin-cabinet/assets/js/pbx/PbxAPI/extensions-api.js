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
              message += SecurityUtils.sanitizeObjectRepresentations(response.data['represent']);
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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9QYnhBUEkvZXh0ZW5zaW9ucy1hcGkuanMiXSwibmFtZXMiOlsiRXh0ZW5zaW9uc0FQSSIsIlBieEFwaUNsaWVudCIsImVuZHBvaW50IiwiY3VzdG9tTWV0aG9kcyIsImdldEZvclNlbGVjdCIsImF2YWlsYWJsZSIsImdldFBob25lc1JlcHJlc2VudCIsImdldFBob25lUmVwcmVzZW50IiwiT2JqZWN0IiwiYXNzaWduIiwiZGVib3VuY2VUaW1lb3V0cyIsImlzVXNhYmxlQ2RyTmFtZSIsImNkck5hbWUiLCJudW1iZXIiLCJsZW5ndGgiLCJ0ZXN0IiwiYnVpbGRDZHJOYW1lSHRtbCIsInNhZmVOYW1lIiwiU2VjdXJpdHlVdGlscyIsImVzY2FwZUh0bWwiLCJzYWZlTnVtYmVyIiwiUkVQUkVTRU5UX0NBQ0hFX1BSRUZJWCIsImdldENhY2hlZFJlcHJlc2VudCIsInNlc3Npb25TdG9yYWdlIiwiZ2V0SXRlbSIsImUiLCJzZXRDYWNoZWRSZXByZXNlbnQiLCJyZXByZXNlbnQiLCJub3JtYWxpemVkIiwiQXJyYXkiLCJpc0FycmF5Iiwic2V0SXRlbSIsImNsZWFyUmVwcmVzZW50Q2FjaGUiLCJzdGFsZUtleXMiLCJpIiwia2V5IiwiaW5kZXhPZiIsInB1c2giLCIkIiwiZWFjaCIsImluZGV4IiwicmVtb3ZlSXRlbSIsInJlbmRlclJlcHJlc2VudCIsImVsIiwiaHRtbCIsInNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zIiwiYXR0ciIsInR5cGUiLCJjYWxsYmFjayIsImNhbGxDdXN0b21NZXRob2QiLCJudW1iZXJzIiwiZm9ybWF0RHJvcGRvd25SZXN1bHRzIiwicmVzcG9uc2UiLCJhZGRFbXB0eSIsImZvcm1hdHRlZFJlc3BvbnNlIiwic3VjY2VzcyIsInJlc3VsdHMiLCJuYW1lIiwidmFsdWUiLCJ0eXBlTG9jYWxpemVkIiwiZGF0YSIsIml0ZW0iLCJnZXREcm9wZG93blNldHRpbmdzIiwib25DaGFuZ2VDYWxsYmFjayIsIm9wdGlvbnMiLCJzZXR0aW5ncyIsIm9uQ2hhbmdlIiwidW5kZWZpbmVkIiwiZXhjbHVkZUV4dGVuc2lvbnMiLCJjbGVhck9uRW1wdHkiLCJhcGlTZXR0aW5ncyIsInVybCIsImVuZHBvaW50cyIsInVybERhdGEiLCJjYWNoZSIsIm9uUmVzcG9uc2UiLCJmaWx0ZXIiLCJpbmNsdWRlcyIsImlnbm9yZUNhc2UiLCJmdWxsVGV4dFNlYXJjaCIsImZpbHRlclJlbW90ZURhdGEiLCJzYXZlUmVtb3RlRGF0YSIsImZvcmNlU2VsZWN0aW9uIiwiaGlkZURpdmlkZXJzIiwidGV4dCIsIiRjaG9pY2UiLCJwYXJzZUludCIsImRyb3Bkb3duIiwidGVtcGxhdGVzIiwibWVudSIsImN1c3RvbURyb3Bkb3duTWVudSIsImdldERyb3Bkb3duU2V0dGluZ3NXaXRoRW1wdHkiLCJjYk9uQ2hhbmdlIiwiZ2V0RHJvcGRvd25TZXR0aW5nc1dpdGhvdXRFbXB0eSIsImdldERyb3Bkb3duU2V0dGluZ3NGb3JSb3V0aW5nIiwiZ2V0RHJvcGRvd25TZXR0aW5nc0ZvclJvdXRpbmdXaXRoRXhjbHVzaW9uIiwiZ2V0RHJvcGRvd25TZXR0aW5nc09ubHlJbnRlcm5hbFdpdGhvdXRFbXB0eSIsImdldERyb3Bkb3duU2V0dGluZ3NPbmx5SW50ZXJuYWxXaXRoRW1wdHkiLCJjaGVja0F2YWlsYWJpbGl0eSIsIm9sZE51bWJlciIsIm5ld051bWJlciIsImNzc0NsYXNzTmFtZSIsInVzZXJJZCIsInBhcmVudCIsInJlbW92ZUNsYXNzIiwiYWRkQ2xhc3MiLCJjbGVhclRpbWVvdXQiLCJzZXRUaW1lb3V0IiwicmVzdWx0IiwibWVzc2FnZSIsImdsb2JhbFRyYW5zbGF0ZSIsImV4X1RoaXNOdW1iZXJJc05vdEZyZWUiLCJnZXRQaG9uZUV4dGVuc2lvbnMiLCJjYWxsQmFjayIsImdldEZvclNlbGVjdENhbGxiYWNrIiwiZmllbGRzIiwidmFsdWVzIiwib2xkVHlwZSIsIm9wdGlvbiIsIm1heWJlVGV4dCIsIm1heWJlRGlzYWJsZWQiLCJkaXNhYmxlZCIsInVwZGF0ZVBob25lc1JlcHJlc2VudCIsImh0bWxDbGFzcyIsIiRwcmVwcm9jZXNzZWRPYmplY3RzIiwiY2JBZnRlckdldFBob25lc1JlcHJlc2VudCIsInJlcXVlc3RlZE51bWJlcnMiLCJhcGlSZXN1bHQiLCJ1cGRhdGVQaG9uZVJlcHJlc2VudCIsImNiT25EYXRhQ2hhbmdlZCIsIkV4dGVuc2lvblNlbGVjdG9yIiwicmVmcmVzaEFsbCIsIkV4dGVuc2lvbnMiXSwibWFwcGluZ3MiOiI7Ozs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFNQSxhQUFhLEdBQUcsSUFBSUMsWUFBSixDQUFpQjtBQUNuQ0MsRUFBQUEsUUFBUSxFQUFFLDRCQUR5QjtBQUVuQ0MsRUFBQUEsYUFBYSxFQUFFO0FBQ1hDLElBQUFBLFlBQVksRUFBRSxlQURIO0FBRVhDLElBQUFBLFNBQVMsRUFBRSxZQUZBO0FBR1hDLElBQUFBLGtCQUFrQixFQUFFLHFCQUhUO0FBSVhDLElBQUFBLGlCQUFpQixFQUFFO0FBSlI7QUFGb0IsQ0FBakIsQ0FBdEIsQyxDQVVBOztBQUNBQyxNQUFNLENBQUNDLE1BQVAsQ0FBY1QsYUFBZCxFQUE2QjtBQUN6QjtBQUNBVSxFQUFBQSxnQkFBZ0IsRUFBRSxFQUZPOztBQUl6QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDSUMsRUFBQUEsZUFWeUIsMkJBVVRDLE9BVlMsRUFVQUMsTUFWQSxFQVVRO0FBQzdCLFdBQU9ELE9BQU8sSUFDUEEsT0FBTyxDQUFDRSxNQUFSLEdBQWlCLENBRGpCLElBRUFGLE9BQU8sS0FBS0MsTUFGWixJQUdBLENBQUMsUUFBUUUsSUFBUixDQUFhSCxPQUFiLENBSFI7QUFJSCxHQWZ3Qjs7QUFpQnpCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNJSSxFQUFBQSxnQkF2QnlCLDRCQXVCUkosT0F2QlEsRUF1QkNDLE1BdkJELEVBdUJTO0FBQzlCLFFBQU1JLFFBQVEsR0FBR0MsYUFBYSxDQUFDQyxVQUFkLENBQXlCUCxPQUF6QixDQUFqQjtBQUNBLFFBQU1RLFVBQVUsR0FBR0YsYUFBYSxDQUFDQyxVQUFkLENBQXlCTixNQUF6QixDQUFuQixDQUY4QixDQUc5Qjs7QUFDQSw2REFBK0NJLFFBQS9DLGdCQUE0REEsUUFBNUQsZ0RBQXdHRyxVQUF4RztBQUNILEdBNUJ3Qjs7QUE4QnpCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDSUMsRUFBQUEsc0JBQXNCLEVBQUUsb0JBbkNDOztBQXFDekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSxrQkExQ3lCLDhCQTBDTlQsTUExQ00sRUEwQ0U7QUFDdkIsUUFBSTtBQUNBLGFBQU9VLGNBQWMsQ0FBQ0MsT0FBZixDQUF1QnhCLGFBQWEsQ0FBQ3FCLHNCQUFkLEdBQXVDUixNQUE5RCxDQUFQO0FBQ0gsS0FGRCxDQUVFLE9BQU9ZLENBQVAsRUFBVTtBQUNSLGFBQU8sSUFBUDtBQUNIO0FBQ0osR0FoRHdCOztBQWtEekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0lDLEVBQUFBLGtCQXhEeUIsOEJBd0ROYixNQXhETSxFQXdERWMsU0F4REYsRUF3RGE7QUFDbEMsUUFBTUMsVUFBVSxHQUFHQyxLQUFLLENBQUNDLE9BQU4sQ0FBY0gsU0FBZCxJQUE0QkEsU0FBUyxDQUFDLENBQUQsQ0FBVCxJQUFnQmQsTUFBNUMsR0FBdURjLFNBQVMsSUFBSWQsTUFBdkY7O0FBQ0EsUUFBSTtBQUNBVSxNQUFBQSxjQUFjLENBQUNRLE9BQWYsQ0FBdUIvQixhQUFhLENBQUNxQixzQkFBZCxHQUF1Q1IsTUFBOUQsRUFBc0VlLFVBQXRFO0FBQ0gsS0FGRCxDQUVFLE9BQU9ILENBQVAsRUFBVSxDQUNSO0FBQ0g7O0FBQ0QsV0FBT0csVUFBUDtBQUNILEdBaEV3Qjs7QUFrRXpCO0FBQ0o7QUFDQTtBQUNBO0FBQ0lJLEVBQUFBLG1CQXRFeUIsaUNBc0VIO0FBQ2xCLFFBQUk7QUFDQSxVQUFNQyxTQUFTLEdBQUcsRUFBbEI7O0FBQ0EsV0FBSyxJQUFJQyxDQUFDLEdBQUcsQ0FBYixFQUFnQkEsQ0FBQyxHQUFHWCxjQUFjLENBQUNULE1BQW5DLEVBQTJDb0IsQ0FBQyxJQUFJLENBQWhELEVBQW1EO0FBQy9DLFlBQU1DLEdBQUcsR0FBR1osY0FBYyxDQUFDWSxHQUFmLENBQW1CRCxDQUFuQixDQUFaOztBQUNBLFlBQUlDLEdBQUcsS0FBSyxJQUFSLElBQWdCQSxHQUFHLENBQUNDLE9BQUosQ0FBWXBDLGFBQWEsQ0FBQ3FCLHNCQUExQixNQUFzRCxDQUExRSxFQUE2RTtBQUN6RVksVUFBQUEsU0FBUyxDQUFDSSxJQUFWLENBQWVGLEdBQWY7QUFDSDtBQUNKOztBQUNERyxNQUFBQSxDQUFDLENBQUNDLElBQUYsQ0FBT04sU0FBUCxFQUFrQixVQUFDTyxLQUFELEVBQVFMLEdBQVI7QUFBQSxlQUFnQlosY0FBYyxDQUFDa0IsVUFBZixDQUEwQk4sR0FBMUIsQ0FBaEI7QUFBQSxPQUFsQjtBQUNILEtBVEQsQ0FTRSxPQUFPVixDQUFQLEVBQVUsQ0FDUjtBQUNIO0FBQ0osR0FuRndCOztBQXFGekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNJaUIsRUFBQUEsZUE3RnlCLDJCQTZGVEMsRUE3RlMsRUE2RkxoQixTQTdGSyxFQTZGTWQsTUE3Rk4sRUE2RmM7QUFDbkMsUUFBSWMsU0FBUyxJQUFJQSxTQUFTLEtBQUtkLE1BQS9CLEVBQXVDO0FBQ25DeUIsTUFBQUEsQ0FBQyxDQUFDSyxFQUFELENBQUQsQ0FBTUMsSUFBTixDQUFXMUIsYUFBYSxDQUFDMkIsNkJBQWQsQ0FBNENsQixTQUE1QyxDQUFYO0FBQ0E7QUFDSDs7QUFDRCxRQUFNZixPQUFPLEdBQUcwQixDQUFDLENBQUNLLEVBQUQsQ0FBRCxDQUFNRyxJQUFOLENBQVcsZUFBWCxDQUFoQjs7QUFDQSxRQUFJOUMsYUFBYSxDQUFDVyxlQUFkLENBQThCQyxPQUE5QixFQUF1Q0MsTUFBdkMsQ0FBSixFQUFvRDtBQUNoRHlCLE1BQUFBLENBQUMsQ0FBQ0ssRUFBRCxDQUFELENBQU1DLElBQU4sQ0FBVzVDLGFBQWEsQ0FBQ2dCLGdCQUFkLENBQStCSixPQUEvQixFQUF3Q0MsTUFBeEMsQ0FBWDtBQUNIO0FBQ0osR0F0R3dCOztBQXdHekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJVCxFQUFBQSxZQTdHeUIsMEJBNkdnQjtBQUFBLFFBQTVCMkMsSUFBNEIsdUVBQXJCLFNBQXFCO0FBQUEsUUFBVkMsUUFBVTs7QUFDckM7QUFDQSxRQUFJLE9BQU9ELElBQVAsS0FBZ0IsVUFBcEIsRUFBZ0M7QUFDNUJDLE1BQUFBLFFBQVEsR0FBR0QsSUFBWDtBQUNBQSxNQUFBQSxJQUFJLEdBQUcsU0FBUDtBQUNIOztBQUVELFdBQU8sS0FBS0UsZ0JBQUwsQ0FBc0IsY0FBdEIsRUFBc0M7QUFBRUYsTUFBQUEsSUFBSSxFQUFKQTtBQUFGLEtBQXRDLEVBQWdEQyxRQUFoRCxDQUFQO0FBQ0gsR0FySHdCOztBQXVIekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJM0MsRUFBQUEsU0E1SHlCLHFCQTRIZlEsTUE1SGUsRUE0SFBtQyxRQTVITyxFQTRIRztBQUN4QixXQUFPLEtBQUtDLGdCQUFMLENBQXNCLFdBQXRCLEVBQW1DO0FBQUVwQyxNQUFBQSxNQUFNLEVBQU5BO0FBQUYsS0FBbkMsRUFBK0NtQyxRQUEvQyxFQUF5RCxNQUF6RCxDQUFQO0FBQ0gsR0E5SHdCOztBQWdJekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJMUMsRUFBQUEsa0JBckl5Qiw4QkFxSU40QyxPQXJJTSxFQXFJR0YsUUFySUgsRUFxSWE7QUFDbEMsV0FBTyxLQUFLQyxnQkFBTCxDQUFzQixvQkFBdEIsRUFBNEM7QUFBRUMsTUFBQUEsT0FBTyxFQUFQQTtBQUFGLEtBQTVDLEVBQXlERixRQUF6RCxFQUFtRSxNQUFuRSxDQUFQO0FBQ0gsR0F2SXdCOztBQXlJekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJekMsRUFBQUEsaUJBOUl5Qiw2QkE4SVBNLE1BOUlPLEVBOElDbUMsUUE5SUQsRUE4SVc7QUFDaEMsV0FBTyxLQUFLQyxnQkFBTCxDQUFzQixtQkFBdEIsRUFBMkM7QUFBRXBDLE1BQUFBLE1BQU0sRUFBTkE7QUFBRixLQUEzQyxFQUF1RG1DLFFBQXZELEVBQWlFLE1BQWpFLENBQVA7QUFDSCxHQWhKd0I7O0FBa0p6QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNJRyxFQUFBQSxxQkF6SnlCLGlDQXlKSEMsUUF6SkcsRUF5Sk9DLFFBekpQLEVBeUppQjtBQUN0QyxRQUFNQyxpQkFBaUIsR0FBRztBQUN0QkMsTUFBQUEsT0FBTyxFQUFFLEtBRGE7QUFFdEJDLE1BQUFBLE9BQU8sRUFBRTtBQUZhLEtBQTFCOztBQUlBLFFBQUlILFFBQUosRUFBYztBQUNWQyxNQUFBQSxpQkFBaUIsQ0FBQ0UsT0FBbEIsQ0FBMEJuQixJQUExQixDQUErQjtBQUMzQm9CLFFBQUFBLElBQUksRUFBRSxHQURxQjtBQUUzQkMsUUFBQUEsS0FBSyxFQUFFLENBQUMsQ0FGbUI7QUFHM0JYLFFBQUFBLElBQUksRUFBRSxFQUhxQjtBQUkzQlksUUFBQUEsYUFBYSxFQUFFO0FBSlksT0FBL0I7QUFNSDs7QUFFRCxRQUFJUCxRQUFKLEVBQWM7QUFDVkUsTUFBQUEsaUJBQWlCLENBQUNDLE9BQWxCLEdBQTRCLElBQTVCO0FBQ0FqQixNQUFBQSxDQUFDLENBQUNDLElBQUYsQ0FBT2EsUUFBUSxDQUFDUSxJQUFoQixFQUFzQixVQUFDcEIsS0FBRCxFQUFRcUIsSUFBUixFQUFpQjtBQUNuQ1AsUUFBQUEsaUJBQWlCLENBQUNFLE9BQWxCLENBQTBCbkIsSUFBMUIsQ0FBK0I7QUFDM0I7QUFDQW9CLFVBQUFBLElBQUksRUFBRXZDLGFBQWEsQ0FBQzJCLDZCQUFkLENBQTRDZ0IsSUFBSSxDQUFDSixJQUFqRCxDQUZxQjtBQUczQkMsVUFBQUEsS0FBSyxFQUFFRyxJQUFJLENBQUNILEtBSGU7QUFJM0JYLFVBQUFBLElBQUksRUFBRWMsSUFBSSxDQUFDZCxJQUpnQjtBQUszQlksVUFBQUEsYUFBYSxFQUFFRSxJQUFJLENBQUNGO0FBTE8sU0FBL0I7QUFPSCxPQVJEO0FBU0g7O0FBRUQsV0FBT0wsaUJBQVA7QUFDSCxHQXJMd0I7O0FBdUx6QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0lRLEVBQUFBLG1CQUFtQixFQUFFLDZCQUFTQyxnQkFBVCxFQUEyQkMsT0FBM0IsRUFBb0M7QUFDckQ7QUFDQSxRQUFJaEIsUUFBUSxHQUFHZSxnQkFBZjtBQUNBLFFBQUlFLFFBQVEsR0FBR0QsT0FBTyxJQUFJLEVBQTFCLENBSHFELENBS3JEOztBQUNBLFFBQUksUUFBT0QsZ0JBQVAsTUFBNEIsUUFBNUIsSUFBd0NBLGdCQUFnQixLQUFLLElBQWpFLEVBQXVFO0FBQ25FRSxNQUFBQSxRQUFRLEdBQUdGLGdCQUFYO0FBQ0FmLE1BQUFBLFFBQVEsR0FBR2lCLFFBQVEsQ0FBQ0MsUUFBcEI7QUFDSCxLQVRvRCxDQVdyRDs7O0FBQ0EsUUFBTW5CLElBQUksR0FBR2tCLFFBQVEsQ0FBQ2xCLElBQVQsSUFBaUIsU0FBOUI7QUFDQSxRQUFNTSxRQUFRLEdBQUdZLFFBQVEsQ0FBQ1osUUFBVCxLQUFzQmMsU0FBdEIsR0FBa0NGLFFBQVEsQ0FBQ1osUUFBM0MsR0FBc0QsS0FBdkU7QUFDQSxRQUFNZSxpQkFBaUIsR0FBR0gsUUFBUSxDQUFDRyxpQkFBVCxJQUE4QixFQUF4RDtBQUNBLFFBQU1DLFlBQVksR0FBR0osUUFBUSxDQUFDSSxZQUFULEtBQTBCRixTQUExQixHQUFzQ0YsUUFBUSxDQUFDSSxZQUEvQyxHQUE4RCxJQUFuRjtBQUVBLFdBQU87QUFDSEMsTUFBQUEsV0FBVyxFQUFFO0FBQ1RDLFFBQUFBLEdBQUcsRUFBRXZFLGFBQWEsQ0FBQ3dFLFNBQWQsQ0FBd0JwRSxZQUF4QixHQUF1QyxjQURuQztBQUVUcUUsUUFBQUEsT0FBTyxFQUFFO0FBQ0wxQixVQUFBQSxJQUFJLEVBQUVBO0FBREQsU0FGQTtBQUtUMkIsUUFBQUEsS0FBSyxFQUFFLEtBTEU7QUFNVEMsUUFBQUEsVUFBVSxFQUFFLG9CQUFTdkIsUUFBVCxFQUFtQjtBQUMzQixjQUFNRSxpQkFBaUIsR0FBR3RELGFBQWEsQ0FBQ21ELHFCQUFkLENBQW9DQyxRQUFwQyxFQUE4Q0MsUUFBOUMsQ0FBMUIsQ0FEMkIsQ0FHM0I7O0FBQ0EsY0FBSWUsaUJBQWlCLENBQUN0RCxNQUFsQixHQUEyQixDQUEzQixJQUFnQ3dDLGlCQUFpQixDQUFDRSxPQUF0RCxFQUErRDtBQUMzREYsWUFBQUEsaUJBQWlCLENBQUNFLE9BQWxCLEdBQTRCRixpQkFBaUIsQ0FBQ0UsT0FBbEIsQ0FBMEJvQixNQUExQixDQUFpQyxVQUFBZixJQUFJLEVBQUk7QUFDakUscUJBQU8sQ0FBQ08saUJBQWlCLENBQUNTLFFBQWxCLENBQTJCaEIsSUFBSSxDQUFDSCxLQUFoQyxDQUFSO0FBQ0gsYUFGMkIsQ0FBNUI7QUFHSDs7QUFFRCxpQkFBT0osaUJBQVA7QUFDSDtBQWpCUSxPQURWO0FBb0JId0IsTUFBQUEsVUFBVSxFQUFFLElBcEJUO0FBcUJIQyxNQUFBQSxjQUFjLEVBQUUsSUFyQmI7QUFzQkhDLE1BQUFBLGdCQUFnQixFQUFFLElBdEJmO0FBdUJIQyxNQUFBQSxjQUFjLEVBQUUsS0F2QmI7QUF3QkhDLE1BQUFBLGNBQWMsRUFBRSxLQXhCYjtBQXlCSEMsTUFBQUEsWUFBWSxFQUFFLE9BekJYO0FBMEJIakIsTUFBQUEsUUFBUSxFQUFFLGtCQUFTUixLQUFULEVBQWdCMEIsSUFBaEIsRUFBc0JDLE9BQXRCLEVBQStCO0FBQ3JDO0FBQ0EsWUFBSWhCLFlBQVksSUFBSWlCLFFBQVEsQ0FBQzVCLEtBQUQsRUFBUSxFQUFSLENBQVIsS0FBd0IsQ0FBQyxDQUE3QyxFQUFnRDtBQUM1Q3BCLFVBQUFBLENBQUMsQ0FBQyxJQUFELENBQUQsQ0FBUWlELFFBQVIsQ0FBaUIsT0FBakI7QUFDSCxTQUpvQyxDQU1yQzs7O0FBQ0EsWUFBSSxPQUFPdkMsUUFBUCxLQUFvQixVQUF4QixFQUFvQztBQUNoQ0EsVUFBQUEsUUFBUSxDQUFDVSxLQUFELEVBQVEwQixJQUFSLEVBQWNDLE9BQWQsQ0FBUjtBQUNIO0FBQ0osT0FwQ0U7QUFxQ0hHLE1BQUFBLFNBQVMsRUFBRTtBQUNQQyxRQUFBQSxJQUFJLEVBQUV6RixhQUFhLENBQUMwRjtBQURiO0FBckNSLEtBQVA7QUF5Q0gsR0F6UHdCOztBQTJQekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSw0QkFoUXlCLDBDQWdRdUI7QUFBQSxRQUFuQkMsVUFBbUIsdUVBQU4sSUFBTTtBQUM1QyxXQUFPNUYsYUFBYSxDQUFDOEQsbUJBQWQsQ0FBa0M7QUFDckNJLE1BQUFBLFFBQVEsRUFBRTBCLFVBRDJCO0FBRXJDN0MsTUFBQUEsSUFBSSxFQUFFLEtBRitCO0FBR3JDTSxNQUFBQSxRQUFRLEVBQUUsSUFIMkI7QUFJckNnQixNQUFBQSxZQUFZLEVBQUU7QUFKdUIsS0FBbEMsQ0FBUDtBQU1ILEdBdlF3Qjs7QUF5UXpCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDSXdCLEVBQUFBLCtCQTlReUIsNkNBOFEwQjtBQUFBLFFBQW5CRCxVQUFtQix1RUFBTixJQUFNO0FBQy9DLFdBQU81RixhQUFhLENBQUM4RCxtQkFBZCxDQUFrQztBQUNyQ0ksTUFBQUEsUUFBUSxFQUFFMEIsVUFEMkI7QUFFckM3QyxNQUFBQSxJQUFJLEVBQUUsS0FGK0I7QUFHckNNLE1BQUFBLFFBQVEsRUFBRSxLQUgyQjtBQUlyQ2dCLE1BQUFBLFlBQVksRUFBRTtBQUp1QixLQUFsQyxDQUFQO0FBTUgsR0FyUndCOztBQXVSekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJeUIsRUFBQUEsNkJBNVJ5QiwyQ0E0UndCO0FBQUEsUUFBbkJGLFVBQW1CLHVFQUFOLElBQU07QUFDN0MsV0FBTzVGLGFBQWEsQ0FBQzhELG1CQUFkLENBQWtDO0FBQ3JDSSxNQUFBQSxRQUFRLEVBQUUwQixVQUQyQjtBQUVyQzdDLE1BQUFBLElBQUksRUFBRSxTQUYrQjtBQUdyQ00sTUFBQUEsUUFBUSxFQUFFLEtBSDJCO0FBSXJDZ0IsTUFBQUEsWUFBWSxFQUFFO0FBSnVCLEtBQWxDLENBQVA7QUFNSCxHQW5Td0I7O0FBcVN6QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDSTBCLEVBQUFBLDBDQTNTeUIsd0RBMlM2RDtBQUFBLFFBQTNDSCxVQUEyQyx1RUFBOUIsSUFBOEI7QUFBQSxRQUF4QnhCLGlCQUF3Qix1RUFBSixFQUFJO0FBQ2xGLFdBQU9wRSxhQUFhLENBQUM4RCxtQkFBZCxDQUFrQztBQUNyQ0ksTUFBQUEsUUFBUSxFQUFFMEIsVUFEMkI7QUFFckM3QyxNQUFBQSxJQUFJLEVBQUUsU0FGK0I7QUFHckNNLE1BQUFBLFFBQVEsRUFBRSxLQUgyQjtBQUlyQ2dCLE1BQUFBLFlBQVksRUFBRSxLQUp1QjtBQUtyQ0QsTUFBQUEsaUJBQWlCLEVBQUVBO0FBTGtCLEtBQWxDLENBQVA7QUFPSCxHQW5Ud0I7O0FBcVR6QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0k0QixFQUFBQSwyQ0ExVHlCLHlEQTBUc0M7QUFBQSxRQUFuQkosVUFBbUIsdUVBQU4sSUFBTTtBQUMzRCxXQUFPNUYsYUFBYSxDQUFDOEQsbUJBQWQsQ0FBa0M7QUFDckNJLE1BQUFBLFFBQVEsRUFBRTBCLFVBRDJCO0FBRXJDN0MsTUFBQUEsSUFBSSxFQUFFLFVBRitCO0FBR3JDTSxNQUFBQSxRQUFRLEVBQUUsS0FIMkI7QUFJckNnQixNQUFBQSxZQUFZLEVBQUU7QUFKdUIsS0FBbEMsQ0FBUDtBQU1ILEdBalV3Qjs7QUFtVXpCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDSTRCLEVBQUFBLHdDQXhVeUIsc0RBd1VtQztBQUFBLFFBQW5CTCxVQUFtQix1RUFBTixJQUFNO0FBQ3hELFdBQU81RixhQUFhLENBQUM4RCxtQkFBZCxDQUFrQztBQUNyQ0ksTUFBQUEsUUFBUSxFQUFFMEIsVUFEMkI7QUFFckM3QyxNQUFBQSxJQUFJLEVBQUUsVUFGK0I7QUFHckNNLE1BQUFBLFFBQVEsRUFBRSxJQUgyQjtBQUlyQ2dCLE1BQUFBLFlBQVksRUFBRTtBQUp1QixLQUFsQyxDQUFQO0FBTUgsR0EvVXdCOztBQWlWekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDSTZCLEVBQUFBLGlCQXhWeUIsNkJBd1ZQQyxTQXhWTyxFQXdWSUMsU0F4VkosRUF3VndEO0FBQUEsUUFBekNDLFlBQXlDLHVFQUExQixXQUEwQjtBQUFBLFFBQWJDLE1BQWEsdUVBQUosRUFBSTs7QUFDN0UsUUFBSUgsU0FBUyxLQUFLQyxTQUFkLElBQTJCQSxTQUFTLENBQUN0RixNQUFWLEtBQXFCLENBQXBELEVBQXVEO0FBQ25Ed0IsTUFBQUEsQ0FBQyxxQkFBYytELFlBQWQsRUFBRCxDQUErQkUsTUFBL0IsR0FBd0NDLFdBQXhDLENBQW9ELE9BQXBEO0FBQ0FsRSxNQUFBQSxDQUFDLFlBQUsrRCxZQUFMLFlBQUQsQ0FBNEJJLFFBQTVCLENBQXFDLFFBQXJDO0FBQ0E7QUFDSCxLQUw0RSxDQU83RTs7O0FBQ0EsUUFBSSxLQUFLL0YsZ0JBQUwsQ0FBc0IyRixZQUF0QixDQUFKLEVBQXlDO0FBQ3JDSyxNQUFBQSxZQUFZLENBQUMsS0FBS2hHLGdCQUFMLENBQXNCMkYsWUFBdEIsQ0FBRCxDQUFaO0FBQ0gsS0FWNEUsQ0FZN0U7OztBQUNBLFNBQUszRixnQkFBTCxDQUFzQjJGLFlBQXRCLElBQXNDTSxVQUFVLENBQUMsWUFBTTtBQUNuRDtBQUNBM0csTUFBQUEsYUFBYSxDQUFDSyxTQUFkLENBQXdCK0YsU0FBeEIsRUFBbUMsVUFBQ2hELFFBQUQsRUFBYztBQUM3Q2QsUUFBQUEsQ0FBQyxxQkFBYytELFlBQWQsRUFBRCxDQUErQkcsV0FBL0IsQ0FBMkMsU0FBM0M7O0FBRUEsWUFBSXBELFFBQVEsSUFBSUEsUUFBUSxDQUFDd0QsTUFBVCxLQUFvQixJQUFoQyxJQUF3Q3hELFFBQVEsQ0FBQ1EsSUFBckQsRUFBMkQ7QUFDdkQsY0FBSVIsUUFBUSxDQUFDUSxJQUFULENBQWMsV0FBZCxNQUErQixJQUFuQyxFQUF5QztBQUNyQ3RCLFlBQUFBLENBQUMscUJBQWMrRCxZQUFkLEVBQUQsQ0FBK0JFLE1BQS9CLEdBQXdDQyxXQUF4QyxDQUFvRCxPQUFwRDtBQUNBbEUsWUFBQUEsQ0FBQyxZQUFLK0QsWUFBTCxZQUFELENBQTRCSSxRQUE1QixDQUFxQyxRQUFyQztBQUNILFdBSEQsTUFHTyxJQUFJSCxNQUFNLENBQUN4RixNQUFQLEdBQWdCLENBQWhCLElBQXFCd0UsUUFBUSxDQUFDbEMsUUFBUSxDQUFDUSxJQUFULENBQWMsUUFBZCxDQUFELENBQVIsS0FBc0MwQixRQUFRLENBQUNnQixNQUFELENBQXZFLEVBQWlGO0FBQ3BGaEUsWUFBQUEsQ0FBQyxxQkFBYytELFlBQWQsRUFBRCxDQUErQkUsTUFBL0IsR0FBd0NDLFdBQXhDLENBQW9ELE9BQXBEO0FBQ0FsRSxZQUFBQSxDQUFDLFlBQUsrRCxZQUFMLFlBQUQsQ0FBNEJJLFFBQTVCLENBQXFDLFFBQXJDO0FBQ0gsV0FITSxNQUdBO0FBQ0huRSxZQUFBQSxDQUFDLHFCQUFjK0QsWUFBZCxFQUFELENBQStCRSxNQUEvQixHQUF3Q0UsUUFBeEMsQ0FBaUQsT0FBakQ7QUFDQSxnQkFBSUksT0FBTyxhQUFNQyxlQUFlLENBQUNDLHNCQUF0QixXQUFYOztBQUNBLGdCQUFJRCxlQUFlLENBQUMxRCxRQUFRLENBQUNRLElBQVQsQ0FBYyxXQUFkLENBQUQsQ0FBZixLQUFnRE8sU0FBcEQsRUFBK0Q7QUFDM0QwQyxjQUFBQSxPQUFPLEdBQUdDLGVBQWUsQ0FBQzFELFFBQVEsQ0FBQ1EsSUFBVCxDQUFjLFdBQWQsQ0FBRCxDQUF6QjtBQUNILGFBRkQsTUFFTztBQUNIaUQsY0FBQUEsT0FBTyxJQUFJM0YsYUFBYSxDQUFDMkIsNkJBQWQsQ0FBNENPLFFBQVEsQ0FBQ1EsSUFBVCxDQUFjLFdBQWQsQ0FBNUMsQ0FBWDtBQUNIOztBQUNEdEIsWUFBQUEsQ0FBQyxZQUFLK0QsWUFBTCxZQUFELENBQTRCRyxXQUE1QixDQUF3QyxRQUF4QyxFQUFrRDVELElBQWxELENBQXVEaUUsT0FBdkQ7QUFDSDtBQUNKLFNBakJELE1BaUJPO0FBQ0g7QUFDQXZFLFVBQUFBLENBQUMscUJBQWMrRCxZQUFkLEVBQUQsQ0FBK0JFLE1BQS9CLEdBQXdDRSxRQUF4QyxDQUFpRCxPQUFqRDtBQUNBbkUsVUFBQUEsQ0FBQyxZQUFLK0QsWUFBTCxZQUFELENBQTRCRyxXQUE1QixDQUF3QyxRQUF4QyxFQUFrRDVELElBQWxELENBQXVEa0UsZUFBZSxDQUFDQyxzQkFBdkU7QUFDSDtBQUNKLE9BekJELEVBRm1ELENBNkJuRDs7QUFDQXpFLE1BQUFBLENBQUMscUJBQWMrRCxZQUFkLEVBQUQsQ0FBK0JJLFFBQS9CLENBQXdDLFNBQXhDO0FBQ0gsS0EvQitDLEVBK0I3QyxHQS9CNkMsQ0FBaEQsQ0FiNkUsQ0E0Q3BFO0FBQ1osR0FyWXdCOztBQXVZekI7QUFDSjtBQUNBO0FBQ0E7QUFDSU8sRUFBQUEsa0JBM1l5Qiw4QkEyWU5DLFFBM1lNLEVBMllJO0FBQ3pCakgsSUFBQUEsYUFBYSxDQUFDSSxZQUFkLENBQTJCLFFBQTNCLEVBQXFDLFVBQUNnRCxRQUFELEVBQWM7QUFDL0MsVUFBSUEsUUFBUSxJQUFJQSxRQUFRLENBQUN3RCxNQUFULEtBQW9CLElBQXBDLEVBQTBDO0FBQ3RDLFlBQU10RCxpQkFBaUIsR0FBR3RELGFBQWEsQ0FBQ21ELHFCQUFkLENBQW9DQyxRQUFwQyxFQUE4QyxLQUE5QyxDQUExQjtBQUNBNkQsUUFBQUEsUUFBUSxDQUFDM0QsaUJBQUQsQ0FBUjtBQUNILE9BSEQsTUFHTztBQUNIMkQsUUFBQUEsUUFBUSxDQUFDO0FBQUUxRCxVQUFBQSxPQUFPLEVBQUUsS0FBWDtBQUFrQkMsVUFBQUEsT0FBTyxFQUFFO0FBQTNCLFNBQUQsQ0FBUjtBQUNIO0FBQ0osS0FQRDtBQVFILEdBcFp3Qjs7QUFzWnpCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNJMEQsRUFBQUEsb0JBNVp5QixnQ0E0WkpELFFBNVpJLEVBNFp3QjtBQUFBLFFBQWxCbEUsSUFBa0IsdUVBQVgsU0FBVztBQUM3Qy9DLElBQUFBLGFBQWEsQ0FBQ0ksWUFBZCxDQUEyQjJDLElBQTNCLEVBQWlDLFVBQUNLLFFBQUQsRUFBYztBQUMzQyxVQUFJQSxRQUFRLElBQUlBLFFBQVEsQ0FBQ3dELE1BQVQsS0FBb0IsSUFBcEMsRUFBMEM7QUFDdEMsWUFBTXRELGlCQUFpQixHQUFHdEQsYUFBYSxDQUFDbUQscUJBQWQsQ0FBb0NDLFFBQXBDLEVBQThDLEtBQTlDLENBQTFCO0FBQ0E2RCxRQUFBQSxRQUFRLENBQUMzRCxpQkFBaUIsQ0FBQ0UsT0FBbkIsQ0FBUjtBQUNILE9BSEQsTUFHTztBQUNIeUQsUUFBQUEsUUFBUSxDQUFDLEVBQUQsQ0FBUjtBQUNIO0FBQ0osS0FQRDtBQVFILEdBcmF3Qjs7QUF1YXpCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNJdkIsRUFBQUEsa0JBN2F5Qiw4QkE2YU50QyxRQTdhTSxFQTZhSStELE1BN2FKLEVBNmFZO0FBQ2pDLFFBQU1DLE1BQU0sR0FBR2hFLFFBQVEsQ0FBQytELE1BQU0sQ0FBQ0MsTUFBUixDQUFSLElBQTJCLEVBQTFDO0FBQ0EsUUFBSXhFLElBQUksR0FBRyxFQUFYO0FBQ0EsUUFBSXlFLE9BQU8sR0FBRyxFQUFkO0FBQ0EvRSxJQUFBQSxDQUFDLENBQUNDLElBQUYsQ0FBTzZFLE1BQVAsRUFBZSxVQUFDNUUsS0FBRCxFQUFROEUsTUFBUixFQUFtQjtBQUM5QixVQUFJQSxNQUFNLENBQUN2RSxJQUFQLEtBQWdCc0UsT0FBcEIsRUFBNkI7QUFDekJBLFFBQUFBLE9BQU8sR0FBR0MsTUFBTSxDQUFDdkUsSUFBakI7QUFDQUgsUUFBQUEsSUFBSSxJQUFJLDZCQUFSO0FBQ0FBLFFBQUFBLElBQUksSUFBSSx1QkFBUjtBQUNBQSxRQUFBQSxJQUFJLElBQUksNEJBQVI7QUFDQUEsUUFBQUEsSUFBSSxJQUFJMEUsTUFBTSxDQUFDM0QsYUFBZjtBQUNBZixRQUFBQSxJQUFJLElBQUksUUFBUjtBQUNIOztBQUNELFVBQU0yRSxTQUFTLEdBQUlELE1BQU0sQ0FBQ0gsTUFBTSxDQUFDL0IsSUFBUixDQUFQLHlCQUFzQ2xFLGFBQWEsQ0FBQ0MsVUFBZCxDQUF5Qm1HLE1BQU0sQ0FBQ0gsTUFBTSxDQUFDL0IsSUFBUixDQUEvQixDQUF0QyxVQUF5RixFQUEzRztBQUNBLFVBQU1vQyxhQUFhLEdBQUlGLE1BQU0sQ0FBQ0gsTUFBTSxDQUFDTSxRQUFSLENBQVAsR0FBNEIsV0FBNUIsR0FBMEMsRUFBaEU7QUFDQTdFLE1BQUFBLElBQUksMkJBQW1CNEUsYUFBbkIsaUNBQXFERixNQUFNLENBQUNILE1BQU0sQ0FBQ3pELEtBQVIsQ0FBM0QsZUFBNkU2RCxTQUE3RSxNQUFKO0FBQ0EzRSxNQUFBQSxJQUFJLElBQUkwRSxNQUFNLENBQUNILE1BQU0sQ0FBQzFELElBQVIsQ0FBZDtBQUNBYixNQUFBQSxJQUFJLElBQUksUUFBUjtBQUNILEtBZEQ7QUFlQSxXQUFPQSxJQUFQO0FBQ0gsR0FqY3dCOztBQW1jekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJOEUsRUFBQUEscUJBeGN5QixpQ0F3Y0hDLFNBeGNHLEVBd2NRO0FBQzdCLFFBQU1DLG9CQUFvQixHQUFHdEYsQ0FBQyxZQUFLcUYsU0FBTCxFQUE5QixDQUQ2QixDQUU3Qjs7QUFDQSxRQUFJQyxvQkFBb0IsQ0FBQzlHLE1BQXJCLEtBQWdDLENBQXBDLEVBQXVDO0FBQ25DO0FBQ0g7O0FBRUQsUUFBTW9DLE9BQU8sR0FBRyxFQUFoQixDQVA2QixDQVM3Qjs7QUFDQTBFLElBQUFBLG9CQUFvQixDQUFDckYsSUFBckIsQ0FBMEIsVUFBQ0MsS0FBRCxFQUFRRyxFQUFSLEVBQWU7QUFDckMsVUFBTTlCLE1BQU0sR0FBR3lCLENBQUMsQ0FBQ0ssRUFBRCxDQUFELENBQU15QyxJQUFOLEVBQWY7QUFDQSxVQUFNekQsU0FBUyxHQUFHM0IsYUFBYSxDQUFDc0Isa0JBQWQsQ0FBaUNULE1BQWpDLENBQWxCOztBQUNBLFVBQUljLFNBQUosRUFBZTtBQUNYM0IsUUFBQUEsYUFBYSxDQUFDMEMsZUFBZCxDQUE4QkMsRUFBOUIsRUFBa0NoQixTQUFsQyxFQUE2Q2QsTUFBN0M7QUFDQXlCLFFBQUFBLENBQUMsQ0FBQ0ssRUFBRCxDQUFELENBQU02RCxXQUFOLENBQWtCbUIsU0FBbEI7QUFDSCxPQUhELE1BR08sSUFBSXpFLE9BQU8sQ0FBQ2QsT0FBUixDQUFnQnZCLE1BQWhCLE1BQTRCLENBQUMsQ0FBakMsRUFBb0M7QUFDdkNxQyxRQUFBQSxPQUFPLENBQUNiLElBQVIsQ0FBYXhCLE1BQWI7QUFDSDtBQUNKLEtBVEQsRUFWNkIsQ0FxQjdCOztBQUNBLFFBQUlxQyxPQUFPLENBQUNwQyxNQUFSLEtBQW1CLENBQXZCLEVBQTBCO0FBQ3RCO0FBQ0gsS0F4QjRCLENBMEI3Qjs7O0FBQ0FkLElBQUFBLGFBQWEsQ0FBQ00sa0JBQWQsQ0FBaUM0QyxPQUFqQyxFQUEwQyxVQUFDRSxRQUFELEVBQWM7QUFDcERwRCxNQUFBQSxhQUFhLENBQUM2SCx5QkFBZCxDQUF3Q3pFLFFBQXhDLEVBQWtEdUUsU0FBbEQsRUFBNkR6RSxPQUE3RDtBQUNILEtBRkQ7QUFHSCxHQXRld0I7O0FBd2V6QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNJMkUsRUFBQUEseUJBL2V5QixxQ0ErZUN6RSxRQS9lRCxFQStlV3VFLFNBL2VYLEVBK2VzQkcsZ0JBL2V0QixFQStld0M7QUFDN0QsUUFBSTFFLFFBQVEsS0FBS2UsU0FBYixJQUEwQmYsUUFBUSxDQUFDd0QsTUFBVCxLQUFvQixJQUE5QyxJQUFzRCxDQUFDeEQsUUFBUSxDQUFDUSxJQUFwRSxFQUEwRTtBQUN0RTtBQUNBO0FBQ0g7O0FBRUR0QixJQUFBQSxDQUFDLFlBQUtxRixTQUFMLEVBQUQsQ0FBbUJwRixJQUFuQixDQUF3QixVQUFDQyxLQUFELEVBQVFHLEVBQVIsRUFBZTtBQUNuQyxVQUFNOUIsTUFBTSxHQUFHeUIsQ0FBQyxDQUFDSyxFQUFELENBQUQsQ0FBTXlDLElBQU4sRUFBZixDQURtQyxDQUVuQztBQUNBO0FBQ0E7O0FBQ0EsVUFBSTBDLGdCQUFnQixDQUFDMUYsT0FBakIsQ0FBeUJ2QixNQUF6QixNQUFxQyxDQUFDLENBQTFDLEVBQTZDO0FBQ3pDO0FBQ0g7O0FBQ0QsVUFBTWtILFNBQVMsR0FBRzNFLFFBQVEsQ0FBQ1EsSUFBVCxDQUFjL0MsTUFBZCxDQUFsQixDQVJtQyxDQVNuQzs7QUFDQSxVQUFNYyxTQUFTLEdBQUlvRyxTQUFTLEtBQUs1RCxTQUFkLElBQTJCNEQsU0FBUyxLQUFLLElBQTFDLEdBQ1ovSCxhQUFhLENBQUMwQixrQkFBZCxDQUFpQ2IsTUFBakMsRUFBeUNrSCxTQUFTLENBQUNwRyxTQUFuRCxDQURZLEdBRVosSUFGTjtBQUdBM0IsTUFBQUEsYUFBYSxDQUFDMEMsZUFBZCxDQUE4QkMsRUFBOUIsRUFBa0NoQixTQUFsQyxFQUE2Q2QsTUFBN0M7QUFDQXlCLE1BQUFBLENBQUMsQ0FBQ0ssRUFBRCxDQUFELENBQU02RCxXQUFOLENBQWtCbUIsU0FBbEI7QUFDSCxLQWZEO0FBZ0JILEdBcmdCd0I7O0FBdWdCekI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJSyxFQUFBQSxvQkE1Z0J5QixnQ0E0Z0JKbkgsTUE1Z0JJLEVBNGdCSTtBQUN6QixRQUFNcUMsT0FBTyxHQUFHLEVBQWhCO0FBQ0FBLElBQUFBLE9BQU8sQ0FBQ2IsSUFBUixDQUFheEIsTUFBYjtBQUNBYixJQUFBQSxhQUFhLENBQUNNLGtCQUFkLENBQWlDNEMsT0FBakMsRUFBMEMsVUFBQ0UsUUFBRCxFQUFjO0FBQ3BEO0FBQ0EsVUFBSUEsUUFBUSxLQUFLZSxTQUFiLElBQ0dmLFFBQVEsQ0FBQ3dELE1BQVQsS0FBb0IsSUFEdkIsSUFFR3hELFFBQVEsQ0FBQ1EsSUFBVCxDQUFjL0MsTUFBZCxNQUEwQnNELFNBRmpDLEVBRTRDO0FBQ3hDbkUsUUFBQUEsYUFBYSxDQUFDMEIsa0JBQWQsQ0FBaUNiLE1BQWpDLEVBQXlDdUMsUUFBUSxDQUFDUSxJQUFULENBQWMvQyxNQUFkLEVBQXNCYyxTQUEvRDtBQUNIO0FBQ0osS0FQRDtBQVFILEdBdmhCd0I7O0FBeWhCekI7QUFDSjtBQUNBO0FBQ0E7QUFDSXNHLEVBQUFBLGVBN2hCeUIsNkJBNmhCUDtBQUNkakksSUFBQUEsYUFBYSxDQUFDZ0MsbUJBQWQ7O0FBQ0EsUUFBSSxPQUFPa0csaUJBQVAsS0FBNkIsV0FBN0IsSUFBNENBLGlCQUFpQixDQUFDQyxVQUFsRSxFQUE4RTtBQUMxRUQsTUFBQUEsaUJBQWlCLENBQUNDLFVBQWxCO0FBQ0g7QUFDSjtBQWxpQndCLENBQTdCO0FBcWlCQTtBQUNBO0FBQ0E7QUFDQTs7QUFDQSxJQUFNQyxVQUFVLEdBQUdwSSxhQUFuQixDLENBRUE7O0FBQ0FvSSxVQUFVLENBQUNoSSxZQUFYLEdBQTBCSixhQUFhLENBQUNrSCxvQkFBeEMiLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyNSBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgZ2xvYmFsUm9vdFVybCwgc2Vzc2lvblN0b3JhZ2UsIFBieEFwaSwgZ2xvYmFsVHJhbnNsYXRlLCBTZWN1cml0eVV0aWxzLCBQYnhBcGlDbGllbnQsIENvbmZpZywgRXh0ZW5zaW9uc0FQSSAqL1xuXG4vKipcbiAqIEV4dGVuc2lvbnNBUEkgLSBSRVNUIEFQSSB2MyBjbGllbnQgZm9yIGV4dGVuc2lvbnMgbWFuYWdlbWVudFxuICpcbiAqIFByb3ZpZGVzIGEgY2xlYW4gaW50ZXJmYWNlIGZvciBleHRlbnNpb25zIG9wZXJhdGlvbnMgdXNpbmcgdGhlIG5ldyBSRVNUZnVsIEFQSS5cbiAqIEV4dGVuc2lvbnMgc2VydmUgYXMgcmVhZC1vbmx5IGFnZ3JlZ2F0b3Igb2YgbnVtYmVycyBmcm9tIHZhcmlvdXMgc291cmNlczpcbiAqIC0gRW1wbG95ZWVzIChpbnRlcm5hbCBhbmQgbW9iaWxlIG51bWJlcnMpXG4gKiAtIElWUiBNZW51cywgQ2FsbCBRdWV1ZXMsIENvbmZlcmVuY2UgUm9vbXNcbiAqIC0gRGlhbCBQbGFuIEFwcGxpY2F0aW9ucywgU3lzdGVtIGV4dGVuc2lvbnNcbiAqXG4gKiBAY2xhc3MgRXh0ZW5zaW9uc0FQSVxuICovXG5jb25zdCBFeHRlbnNpb25zQVBJID0gbmV3IFBieEFwaUNsaWVudCh7XG4gICAgZW5kcG9pbnQ6ICcvcGJ4Y29yZS9hcGkvdjMvZXh0ZW5zaW9ucycsXG4gICAgY3VzdG9tTWV0aG9kczoge1xuICAgICAgICBnZXRGb3JTZWxlY3Q6ICc6Z2V0Rm9yU2VsZWN0JyxcbiAgICAgICAgYXZhaWxhYmxlOiAnOmF2YWlsYWJsZScsXG4gICAgICAgIGdldFBob25lc1JlcHJlc2VudDogJzpnZXRQaG9uZXNSZXByZXNlbnQnLFxuICAgICAgICBnZXRQaG9uZVJlcHJlc2VudDogJzpnZXRQaG9uZVJlcHJlc2VudCdcbiAgICB9XG59KTtcblxuLy8gQWRkIG1ldGhvZCBhbGlhc2VzIGFuZCB1dGlsaXR5IGZ1bmN0aW9ucyB0byBFeHRlbnNpb25zQVBJXG5PYmplY3QuYXNzaWduKEV4dGVuc2lvbnNBUEksIHtcbiAgICAvLyBEZWJvdW5jZSB0aW1lb3V0IHN0b3JhZ2UgZm9yIGRpZmZlcmVudCBDU1MgY2xhc3Nlc1xuICAgIGRlYm91bmNlVGltZW91dHM6IHt9LFxuXG4gICAgLyoqXG4gICAgICogQ2hlY2sgaWYgQ0RSIGNhbGxlciBuYW1lIGlzIGEgbWVhbmluZ2Z1bCBuYW1lIChub3QganVzdCBkaWdpdHMpXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGNkck5hbWUgLSBUaGUgY2FsbGVyIG5hbWUgZnJvbSBDRFJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbnVtYmVyIC0gVGhlIHBob25lIG51bWJlciBiZWluZyBkaXNwbGF5ZWRcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gVHJ1ZSBpZiB0aGUgbmFtZSBpcyBtZWFuaW5nZnVsIGFuZCBzaG91bGQgYmUgZGlzcGxheWVkXG4gICAgICovXG4gICAgaXNVc2FibGVDZHJOYW1lKGNkck5hbWUsIG51bWJlcikge1xuICAgICAgICByZXR1cm4gY2RyTmFtZVxuICAgICAgICAgICAgJiYgY2RyTmFtZS5sZW5ndGggPiAwXG4gICAgICAgICAgICAmJiBjZHJOYW1lICE9PSBudW1iZXJcbiAgICAgICAgICAgICYmICEvXlxcZCskLy50ZXN0KGNkck5hbWUpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBCdWlsZCBIVE1MIHJlcHJlc2VudGF0aW9uIHdpdGggQ0RSIGNhbGxlciBuYW1lIGFuZCBtdXRlZCBudW1iZXJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gY2RyTmFtZSAtIFRoZSBjYWxsZXIgbmFtZSBmcm9tIENEUiAod2lsbCBiZSBIVE1MLWVzY2FwZWQpXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG51bWJlciAtIFRoZSBwaG9uZSBudW1iZXJcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBTYWZlIEhUTUwgc3RyaW5nXG4gICAgICovXG4gICAgYnVpbGRDZHJOYW1lSHRtbChjZHJOYW1lLCBudW1iZXIpIHtcbiAgICAgICAgY29uc3Qgc2FmZU5hbWUgPSBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoY2RyTmFtZSk7XG4gICAgICAgIGNvbnN0IHNhZmVOdW1iZXIgPSBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwobnVtYmVyKTtcbiAgICAgICAgLy8gdGl0bGUgY2FycmllcyB0aGUgZnVsbCBuYW1lIHNvIGl0IHN0YXlzIHJlYWRhYmxlIHdoZW4gdGhlIENTUyBlbGxpcHNpcyB0cnVuY2F0ZXMgaXRcbiAgICAgICAgcmV0dXJuIGA8c3BhbiBjbGFzcz1cImNkci1jYWxsZXItbmFtZVwiIHRpdGxlPVwiJHtzYWZlTmFtZX1cIj4ke3NhZmVOYW1lfTwvc3Bhbj4gPHNwYW4gY2xhc3M9XCJjZHItbnVtYmVyXCI+JHtzYWZlTnVtYmVyfTwvc3Bhbj5gO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBzZXNzaW9uU3RvcmFnZSBrZXkgcHJlZml4IGZvciBwaG9uZSByZXByZXNlbnRhdGlvbnMuIFRoZSBjYWNoZSBob2xkcyBBUEkgYW5zd2VycyBvbmx5O1xuICAgICAqIHRoZSBwcmVmaXggYWxzbyBsZWF2ZXMgYmVoaW5kIGVudHJpZXMgb2xkZXIgYnVpbGRzIHdyb3RlIHVuZGVyIHRoZSBiYXJlIG51bWJlciAoYSBDRFJcbiAgICAgKiBuYW1lIHBpbm5lZCB0byB0aGUgbnVtYmVyLCBvciB0aGUgYmFyZSBudW1iZXIgb3ZlciBhbiBlbXBsb3llZSdzIHJlcHJlc2VudGF0aW9uKS5cbiAgICAgKi9cbiAgICBSRVBSRVNFTlRfQ0FDSEVfUFJFRklYOiAncGhvbmVSZXByZXNlbnQ6djM6JyxcblxuICAgIC8qKlxuICAgICAqIFJlYWQgYSBjYWNoZWQgQVBJIHJlcHJlc2VudGF0aW9uIG9mIGEgbnVtYmVyLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBudW1iZXIgLSBUaGUgcGhvbmUgbnVtYmVyXG4gICAgICogQHJldHVybnMge3N0cmluZ3xudWxsfSBUaGUgY2FjaGVkIHJlcHJlc2VudGF0aW9uLCBvciBudWxsIHdoZW4gYWJzZW50IG9yIHVucmVhZGFibGVcbiAgICAgKi9cbiAgICBnZXRDYWNoZWRSZXByZXNlbnQobnVtYmVyKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgICByZXR1cm4gc2Vzc2lvblN0b3JhZ2UuZ2V0SXRlbShFeHRlbnNpb25zQVBJLlJFUFJFU0VOVF9DQUNIRV9QUkVGSVggKyBudW1iZXIpO1xuICAgICAgICB9IGNhdGNoIChlKSB7XG4gICAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDYWNoZSBhbiBBUEkgcmVwcmVzZW50YXRpb24gb2YgYSBudW1iZXIuXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG51bWJlciAtIFRoZSBwaG9uZSBudW1iZXJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ3xzdHJpbmdbXX0gcmVwcmVzZW50IC0gVGhlIEFQSSBhbnN3ZXIgKGEgc3RyaW5nIG9yIGFuIGFycmF5IG9mIHN0cmluZ3MpXG4gICAgICogQHJldHVybnMge3N0cmluZ30gVGhlIG5vcm1hbGl6ZWQgcmVwcmVzZW50YXRpb25cbiAgICAgKi9cbiAgICBzZXRDYWNoZWRSZXByZXNlbnQobnVtYmVyLCByZXByZXNlbnQpIHtcbiAgICAgICAgY29uc3Qgbm9ybWFsaXplZCA9IEFycmF5LmlzQXJyYXkocmVwcmVzZW50KSA/IChyZXByZXNlbnRbMF0gfHwgbnVtYmVyKSA6IChyZXByZXNlbnQgfHwgbnVtYmVyKTtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIHNlc3Npb25TdG9yYWdlLnNldEl0ZW0oRXh0ZW5zaW9uc0FQSS5SRVBSRVNFTlRfQ0FDSEVfUFJFRklYICsgbnVtYmVyLCBub3JtYWxpemVkKTtcbiAgICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICAgICAgLy8gU3RvcmFnZSB1bmF2YWlsYWJsZSBvciBmdWxsOiByZW5kZXJpbmcgZG9lcyBub3QgZGVwZW5kIG9uIHRoZSBjYWNoZVxuICAgICAgICB9XG4gICAgICAgIHJldHVybiBub3JtYWxpemVkO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBEcm9wIGV2ZXJ5IGNhY2hlZCByZXByZXNlbnRhdGlvbiwgZS5nLiBhZnRlciBhbiBleHRlbnNpb24gd2FzIGRlbGV0ZWQgb3IgY2hhbmdlZDogdGhlIEFQSVxuICAgICAqIGFuc3dlciBvdXRyYW5rcyB0aGUgQ0RSIG5hbWUsIHNvIGEgc3RhbGUgZW50cnkgd291bGQgYmUgc2hvd24gb24gZXZlcnkgcm93IG9mIHRoYXQgbnVtYmVyLlxuICAgICAqL1xuICAgIGNsZWFyUmVwcmVzZW50Q2FjaGUoKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgICBjb25zdCBzdGFsZUtleXMgPSBbXTtcbiAgICAgICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc2Vzc2lvblN0b3JhZ2UubGVuZ3RoOyBpICs9IDEpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBrZXkgPSBzZXNzaW9uU3RvcmFnZS5rZXkoaSk7XG4gICAgICAgICAgICAgICAgaWYgKGtleSAhPT0gbnVsbCAmJiBrZXkuaW5kZXhPZihFeHRlbnNpb25zQVBJLlJFUFJFU0VOVF9DQUNIRV9QUkVGSVgpID09PSAwKSB7XG4gICAgICAgICAgICAgICAgICAgIHN0YWxlS2V5cy5wdXNoKGtleSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgJC5lYWNoKHN0YWxlS2V5cywgKGluZGV4LCBrZXkpID0+IHNlc3Npb25TdG9yYWdlLnJlbW92ZUl0ZW0oa2V5KSk7XG4gICAgICAgIH0gY2F0Y2ggKGUpIHtcbiAgICAgICAgICAgIC8vIFN0b3JhZ2UgdW5hdmFpbGFibGU6IG5vdGhpbmcgY2FjaGVkLCBub3RoaW5nIHRvIGRyb3BcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBSZW5kZXIgYSBudW1iZXIgd2l0aCBpdHMgcmVwcmVzZW50YXRpb24uIFRoZSBBUEkgYW5zd2VyIHdpbnM7IHRoZSByb3cncyBDRFIgbmFtZSBpcyBzaG93blxuICAgICAqIG9ubHkgd2hlbiB0aGUgQVBJIGtub3dzIG5vdGhpbmcgYnV0IHRoZSBudW1iZXIgaXRzZWxmIChleHRlcm5hbCBvciB1bmtub3duIG51bWJlcnMpLlxuICAgICAqIFRoZSBDRFItZW5yaWNoZWQgSFRNTCBnb2VzIHRvIHRoZSBET00gb25seTogaXQgYmVsb25ncyB0byB0aGlzIHJvdywgbm90IHRvIHRoZSBudW1iZXIuXG4gICAgICogQHBhcmFtIHtIVE1MRWxlbWVudH0gZWwgLSBUaGUgZWxlbWVudCBzaG93aW5nIHRoZSBudW1iZXJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ3xudWxsfSByZXByZXNlbnQgLSBUaGUgQVBJIHJlcHJlc2VudGF0aW9uLCBvciBudWxsIHdoZW4gdGhlIEFQSSByZXR1cm5lZCBub25lXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG51bWJlciAtIFRoZSBwaG9uZSBudW1iZXJcbiAgICAgKi9cbiAgICByZW5kZXJSZXByZXNlbnQoZWwsIHJlcHJlc2VudCwgbnVtYmVyKSB7XG4gICAgICAgIGlmIChyZXByZXNlbnQgJiYgcmVwcmVzZW50ICE9PSBudW1iZXIpIHtcbiAgICAgICAgICAgICQoZWwpLmh0bWwoU2VjdXJpdHlVdGlscy5zYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyhyZXByZXNlbnQpKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBjZHJOYW1lID0gJChlbCkuYXR0cignZGF0YS1jZHItbmFtZScpO1xuICAgICAgICBpZiAoRXh0ZW5zaW9uc0FQSS5pc1VzYWJsZUNkck5hbWUoY2RyTmFtZSwgbnVtYmVyKSkge1xuICAgICAgICAgICAgJChlbCkuaHRtbChFeHRlbnNpb25zQVBJLmJ1aWxkQ2RyTmFtZUh0bWwoY2RyTmFtZSwgbnVtYmVyKSk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0IGV4dGVuc2lvbnMgZm9yIHNlbGVjdCBkcm9wZG93biAoYWxpYXMgZm9yIGdldEZvclNlbGVjdCBjdXN0b20gbWV0aG9kKVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0eXBlIC0gVHlwZSBvZiBleHRlbnNpb25zICgnYWxsJywgJ2ludGVybmFsJywgJ3Bob25lcycsICdyb3V0aW5nJylcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9ufSBjYWxsYmFjayAtIENhbGxiYWNrIGZ1bmN0aW9uXG4gICAgICovXG4gICAgZ2V0Rm9yU2VsZWN0KHR5cGUgPSAncm91dGluZycsIGNhbGxiYWNrKSB7XG4gICAgICAgIC8vIFN1cHBvcnQgb2xkIHNpZ25hdHVyZSB3aGVyZSBjYWxsYmFjayBpcyB0aGUgZmlyc3QgcGFyYW1ldGVyXG4gICAgICAgIGlmICh0eXBlb2YgdHlwZSA9PT0gJ2Z1bmN0aW9uJykge1xuICAgICAgICAgICAgY2FsbGJhY2sgPSB0eXBlO1xuICAgICAgICAgICAgdHlwZSA9ICdyb3V0aW5nJztcbiAgICAgICAgfVxuXG4gICAgICAgIHJldHVybiB0aGlzLmNhbGxDdXN0b21NZXRob2QoJ2dldEZvclNlbGVjdCcsIHsgdHlwZSB9LCBjYWxsYmFjayk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENoZWNrIGlmIGV4dGVuc2lvbiBudW1iZXIgaXMgYXZhaWxhYmxlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG51bWJlciAtIEV4dGVuc2lvbiBudW1iZXIgdG8gY2hlY2tcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9ufSBjYWxsYmFjayAtIENhbGxiYWNrIGZ1bmN0aW9uXG4gICAgICovXG4gICAgYXZhaWxhYmxlKG51bWJlciwgY2FsbGJhY2spIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuY2FsbEN1c3RvbU1ldGhvZCgnYXZhaWxhYmxlJywgeyBudW1iZXIgfSwgY2FsbGJhY2ssICdQT1NUJyk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEdldCBwaG9uZSByZXByZXNlbnRhdGlvbnMgZm9yIG11bHRpcGxlIG51bWJlcnNcbiAgICAgKiBAcGFyYW0ge2FycmF5fSBudW1iZXJzIC0gQXJyYXkgb2YgbnVtYmVyc1xuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb259IGNhbGxiYWNrIC0gQ2FsbGJhY2sgZnVuY3Rpb25cbiAgICAgKi9cbiAgICBnZXRQaG9uZXNSZXByZXNlbnQobnVtYmVycywgY2FsbGJhY2spIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuY2FsbEN1c3RvbU1ldGhvZCgnZ2V0UGhvbmVzUmVwcmVzZW50JywgeyBudW1iZXJzIH0sIGNhbGxiYWNrLCAnUE9TVCcpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBHZXQgcGhvbmUgcmVwcmVzZW50YXRpb24gZm9yIHNpbmdsZSBudW1iZXJcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbnVtYmVyIC0gUGhvbmUgbnVtYmVyXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbn0gY2FsbGJhY2sgLSBDYWxsYmFjayBmdW5jdGlvblxuICAgICAqL1xuICAgIGdldFBob25lUmVwcmVzZW50KG51bWJlciwgY2FsbGJhY2spIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuY2FsbEN1c3RvbU1ldGhvZCgnZ2V0UGhvbmVSZXByZXNlbnQnLCB7IG51bWJlciB9LCBjYWxsYmFjaywgJ1BPU1QnKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRm9ybWF0cyB0aGUgZHJvcGRvd24gcmVzdWx0cyBieSBhZGRpbmcgbmVjZXNzYXJ5IGRhdGEuXG4gICAgICpcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gcmVzcG9uc2UgLSBSZXNwb25zZSBmcm9tIHRoZSBzZXJ2ZXIuXG4gICAgICogQHBhcmFtIHtCb29sZWFufSBhZGRFbXB0eSAtIEEgZmxhZyB0byBkZWNpZGUgaWYgYW4gZW1wdHkgb2JqZWN0IG5lZWRzIHRvIGJlIGFkZGVkIHRvIHRoZSByZXN1bHQuXG4gICAgICogQHJldHVybiB7T2JqZWN0fSBmb3JtYXR0ZWRSZXNwb25zZSAtIFRoZSBmb3JtYXR0ZWQgcmVzcG9uc2UuXG4gICAgICovXG4gICAgZm9ybWF0RHJvcGRvd25SZXN1bHRzKHJlc3BvbnNlLCBhZGRFbXB0eSkge1xuICAgICAgICBjb25zdCBmb3JtYXR0ZWRSZXNwb25zZSA9IHtcbiAgICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgICAgcmVzdWx0czogW10sXG4gICAgICAgIH07XG4gICAgICAgIGlmIChhZGRFbXB0eSkge1xuICAgICAgICAgICAgZm9ybWF0dGVkUmVzcG9uc2UucmVzdWx0cy5wdXNoKHtcbiAgICAgICAgICAgICAgICBuYW1lOiAnLScsXG4gICAgICAgICAgICAgICAgdmFsdWU6IC0xLFxuICAgICAgICAgICAgICAgIHR5cGU6ICcnLFxuICAgICAgICAgICAgICAgIHR5cGVMb2NhbGl6ZWQ6ICcnLFxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cblxuICAgICAgICBpZiAocmVzcG9uc2UpIHtcbiAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnN1Y2Nlc3MgPSB0cnVlO1xuICAgICAgICAgICAgJC5lYWNoKHJlc3BvbnNlLmRhdGEsIChpbmRleCwgaXRlbSkgPT4ge1xuICAgICAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMucHVzaCh7XG4gICAgICAgICAgICAgICAgICAgIC8vIFNhZmVseSBwcm9jZXNzIG5hbWUgZmllbGQgLSBhbGxvdyBvbmx5IHNwZWNpZmljIGljb24gcGF0dGVybnNcbiAgICAgICAgICAgICAgICAgICAgbmFtZTogU2VjdXJpdHlVdGlscy5zYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyhpdGVtLm5hbWUpLFxuICAgICAgICAgICAgICAgICAgICB2YWx1ZTogaXRlbS52YWx1ZSxcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogaXRlbS50eXBlLFxuICAgICAgICAgICAgICAgICAgICB0eXBlTG9jYWxpemVkOiBpdGVtLnR5cGVMb2NhbGl6ZWQsXG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuXG4gICAgICAgIHJldHVybiBmb3JtYXR0ZWRSZXNwb25zZTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0IGRyb3Bkb3duIHNldHRpbmdzIGZvciBleHRlbnNpb25zICh1bml2ZXJzYWwgbWV0aG9kKVxuICAgICAqIFRoaXMgbWV0aG9kIGlzIGRlc2lnbmVkIHRvIHdvcmsgd2l0aCBTZW1hbnRpY1VJRHJvcGRvd25Db21wb25lbnRcbiAgICAgKlxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb258b2JqZWN0fSBvbkNoYW5nZUNhbGxiYWNrIC0gQ2FsbGJhY2sgd2hlbiBzZWxlY3Rpb24gY2hhbmdlcyBPUiBvcHRpb25zIG9iamVjdFxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBvcHRpb25zIC0gQWRkaXRpb25hbCBvcHRpb25zICh3aGVuIGZpcnN0IHBhcmFtIGlzIGNhbGxiYWNrKVxuICAgICAqIEByZXR1cm4ge29iamVjdH0gU2V0dGluZ3Mgb2JqZWN0IGZvciBTZW1hbnRpY1VJRHJvcGRvd25Db21wb25lbnRcbiAgICAgKi9cbiAgICBnZXREcm9wZG93blNldHRpbmdzOiBmdW5jdGlvbihvbkNoYW5nZUNhbGxiYWNrLCBvcHRpb25zKSB7XG4gICAgICAgIC8vIEhhbmRsZSBkaWZmZXJlbnQgcGFyYW1ldGVyIGNvbWJpbmF0aW9uc1xuICAgICAgICBsZXQgY2FsbGJhY2sgPSBvbkNoYW5nZUNhbGxiYWNrO1xuICAgICAgICBsZXQgc2V0dGluZ3MgPSBvcHRpb25zIHx8IHt9O1xuXG4gICAgICAgIC8vIElmIGZpcnN0IHBhcmFtZXRlciBpcyBhbiBvYmplY3QsIHRyZWF0IGl0IGFzIG9wdGlvbnNcbiAgICAgICAgaWYgKHR5cGVvZiBvbkNoYW5nZUNhbGxiYWNrID09PSAnb2JqZWN0JyAmJiBvbkNoYW5nZUNhbGxiYWNrICE9PSBudWxsKSB7XG4gICAgICAgICAgICBzZXR0aW5ncyA9IG9uQ2hhbmdlQ2FsbGJhY2s7XG4gICAgICAgICAgICBjYWxsYmFjayA9IHNldHRpbmdzLm9uQ2hhbmdlO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gRXh0cmFjdCBzZXR0aW5ncyB3aXRoIGRlZmF1bHRzXG4gICAgICAgIGNvbnN0IHR5cGUgPSBzZXR0aW5ncy50eXBlIHx8ICdyb3V0aW5nJztcbiAgICAgICAgY29uc3QgYWRkRW1wdHkgPSBzZXR0aW5ncy5hZGRFbXB0eSAhPT0gdW5kZWZpbmVkID8gc2V0dGluZ3MuYWRkRW1wdHkgOiBmYWxzZTtcbiAgICAgICAgY29uc3QgZXhjbHVkZUV4dGVuc2lvbnMgPSBzZXR0aW5ncy5leGNsdWRlRXh0ZW5zaW9ucyB8fCBbXTtcbiAgICAgICAgY29uc3QgY2xlYXJPbkVtcHR5ID0gc2V0dGluZ3MuY2xlYXJPbkVtcHR5ICE9PSB1bmRlZmluZWQgPyBzZXR0aW5ncy5jbGVhck9uRW1wdHkgOiB0cnVlO1xuXG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICBhcGlTZXR0aW5nczoge1xuICAgICAgICAgICAgICAgIHVybDogRXh0ZW5zaW9uc0FQSS5lbmRwb2ludHMuZ2V0Rm9yU2VsZWN0ICsgJz90eXBlPXt0eXBlfScsXG4gICAgICAgICAgICAgICAgdXJsRGF0YToge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiB0eXBlXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICBjYWNoZTogZmFsc2UsXG4gICAgICAgICAgICAgICAgb25SZXNwb25zZTogZnVuY3Rpb24ocmVzcG9uc2UpIHtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgZm9ybWF0dGVkUmVzcG9uc2UgPSBFeHRlbnNpb25zQVBJLmZvcm1hdERyb3Bkb3duUmVzdWx0cyhyZXNwb25zZSwgYWRkRW1wdHkpO1xuXG4gICAgICAgICAgICAgICAgICAgIC8vIEZpbHRlciBvdXQgZXhjbHVkZWQgZXh0ZW5zaW9ucyBpZiBzcGVjaWZpZWRcbiAgICAgICAgICAgICAgICAgICAgaWYgKGV4Y2x1ZGVFeHRlbnNpb25zLmxlbmd0aCA+IDAgJiYgZm9ybWF0dGVkUmVzcG9uc2UucmVzdWx0cykge1xuICAgICAgICAgICAgICAgICAgICAgICAgZm9ybWF0dGVkUmVzcG9uc2UucmVzdWx0cyA9IGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMuZmlsdGVyKGl0ZW0gPT4ge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiAhZXhjbHVkZUV4dGVuc2lvbnMuaW5jbHVkZXMoaXRlbS52YWx1ZSk7XG4gICAgICAgICAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgICAgIHJldHVybiBmb3JtYXR0ZWRSZXNwb25zZTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgaWdub3JlQ2FzZTogdHJ1ZSxcbiAgICAgICAgICAgIGZ1bGxUZXh0U2VhcmNoOiB0cnVlLFxuICAgICAgICAgICAgZmlsdGVyUmVtb3RlRGF0YTogdHJ1ZSxcbiAgICAgICAgICAgIHNhdmVSZW1vdGVEYXRhOiBmYWxzZSxcbiAgICAgICAgICAgIGZvcmNlU2VsZWN0aW9uOiBmYWxzZSxcbiAgICAgICAgICAgIGhpZGVEaXZpZGVyczogJ2VtcHR5JyxcbiAgICAgICAgICAgIG9uQ2hhbmdlOiBmdW5jdGlvbih2YWx1ZSwgdGV4dCwgJGNob2ljZSkge1xuICAgICAgICAgICAgICAgIC8vIEhhbmRsZSBlbXB0eSB2YWx1ZSAoLTEpIGlmIGNsZWFyT25FbXB0eSBpcyBlbmFibGVkXG4gICAgICAgICAgICAgICAgaWYgKGNsZWFyT25FbXB0eSAmJiBwYXJzZUludCh2YWx1ZSwgMTApID09PSAtMSkge1xuICAgICAgICAgICAgICAgICAgICAkKHRoaXMpLmRyb3Bkb3duKCdjbGVhcicpO1xuICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgIC8vIENhbGwgdGhlIHByb3ZpZGVkIGNhbGxiYWNrIGlmIGl0IGV4aXN0c1xuICAgICAgICAgICAgICAgIGlmICh0eXBlb2YgY2FsbGJhY2sgPT09ICdmdW5jdGlvbicpIHtcbiAgICAgICAgICAgICAgICAgICAgY2FsbGJhY2sodmFsdWUsIHRleHQsICRjaG9pY2UpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICB0ZW1wbGF0ZXM6IHtcbiAgICAgICAgICAgICAgICBtZW51OiBFeHRlbnNpb25zQVBJLmN1c3RvbURyb3Bkb3duTWVudSxcbiAgICAgICAgICAgIH1cbiAgICAgICAgfTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ29uc3RydWN0cyBkcm9wZG93biBzZXR0aW5ncyBmb3IgZXh0ZW5zaW9ucyB3aXRoIGFuIGVtcHR5IGZpZWxkLlxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IGNiT25DaGFuZ2UgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCB3aGVuIHRoZSBkcm9wZG93biBzZWxlY3Rpb24gY2hhbmdlcy5cbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUaGUgZHJvcGRvd24gc2V0dGluZ3MuXG4gICAgICovXG4gICAgZ2V0RHJvcGRvd25TZXR0aW5nc1dpdGhFbXB0eShjYk9uQ2hhbmdlID0gbnVsbCkge1xuICAgICAgICByZXR1cm4gRXh0ZW5zaW9uc0FQSS5nZXREcm9wZG93blNldHRpbmdzKHtcbiAgICAgICAgICAgIG9uQ2hhbmdlOiBjYk9uQ2hhbmdlLFxuICAgICAgICAgICAgdHlwZTogJ2FsbCcsXG4gICAgICAgICAgICBhZGRFbXB0eTogdHJ1ZSxcbiAgICAgICAgICAgIGNsZWFyT25FbXB0eTogdHJ1ZVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ29uc3RydWN0cyBkcm9wZG93biBzZXR0aW5ncyBmb3IgZXh0ZW5zaW9ucyB3aXRob3V0IGFuIGVtcHR5IGZpZWxkLlxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IGNiT25DaGFuZ2UgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCB3aGVuIHRoZSBkcm9wZG93biBzZWxlY3Rpb24gY2hhbmdlcy5cbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUaGUgZHJvcGRvd24gc2V0dGluZ3MuXG4gICAgICovXG4gICAgZ2V0RHJvcGRvd25TZXR0aW5nc1dpdGhvdXRFbXB0eShjYk9uQ2hhbmdlID0gbnVsbCkge1xuICAgICAgICByZXR1cm4gRXh0ZW5zaW9uc0FQSS5nZXREcm9wZG93blNldHRpbmdzKHtcbiAgICAgICAgICAgIG9uQ2hhbmdlOiBjYk9uQ2hhbmdlLFxuICAgICAgICAgICAgdHlwZTogJ2FsbCcsXG4gICAgICAgICAgICBhZGRFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICBjbGVhck9uRW1wdHk6IGZhbHNlXG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDb25zdHJ1Y3RzIGRyb3Bkb3duIHNldHRpbmdzIGZvciByb3V0aW5nIGV4dGVuc2lvbnMuXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2JPbkNoYW5nZSAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIHdoZW4gdGhlIGRyb3Bkb3duIHNlbGVjdGlvbiBjaGFuZ2VzLlxuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRoZSBkcm9wZG93biBzZXR0aW5ncy5cbiAgICAgKi9cbiAgICBnZXREcm9wZG93blNldHRpbmdzRm9yUm91dGluZyhjYk9uQ2hhbmdlID0gbnVsbCkge1xuICAgICAgICByZXR1cm4gRXh0ZW5zaW9uc0FQSS5nZXREcm9wZG93blNldHRpbmdzKHtcbiAgICAgICAgICAgIG9uQ2hhbmdlOiBjYk9uQ2hhbmdlLFxuICAgICAgICAgICAgdHlwZTogJ3JvdXRpbmcnLFxuICAgICAgICAgICAgYWRkRW1wdHk6IGZhbHNlLFxuICAgICAgICAgICAgY2xlYXJPbkVtcHR5OiBmYWxzZVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ29uc3RydWN0cyBkcm9wZG93biBzZXR0aW5ncyBmb3Igcm91dGluZyBleHRlbnNpb25zIHdpdGggZXhjbHVzaW9uIHN1cHBvcnQuXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2JPbkNoYW5nZSAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIHdoZW4gdGhlIGRyb3Bkb3duIHNlbGVjdGlvbiBjaGFuZ2VzLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nW119IGV4Y2x1ZGVFeHRlbnNpb25zIC0gQXJyYXkgb2YgZXh0ZW5zaW9uIHZhbHVlcyB0byBleGNsdWRlIGZyb20gZHJvcGRvd24uXG4gICAgICogQHJldHVybnMge09iamVjdH0gVGhlIGRyb3Bkb3duIHNldHRpbmdzLlxuICAgICAqL1xuICAgIGdldERyb3Bkb3duU2V0dGluZ3NGb3JSb3V0aW5nV2l0aEV4Y2x1c2lvbihjYk9uQ2hhbmdlID0gbnVsbCwgZXhjbHVkZUV4dGVuc2lvbnMgPSBbXSkge1xuICAgICAgICByZXR1cm4gRXh0ZW5zaW9uc0FQSS5nZXREcm9wZG93blNldHRpbmdzKHtcbiAgICAgICAgICAgIG9uQ2hhbmdlOiBjYk9uQ2hhbmdlLFxuICAgICAgICAgICAgdHlwZTogJ3JvdXRpbmcnLFxuICAgICAgICAgICAgYWRkRW1wdHk6IGZhbHNlLFxuICAgICAgICAgICAgY2xlYXJPbkVtcHR5OiBmYWxzZSxcbiAgICAgICAgICAgIGV4Y2x1ZGVFeHRlbnNpb25zOiBleGNsdWRlRXh0ZW5zaW9uc1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ29uc3RydWN0cyBkcm9wZG93biBzZXR0aW5ncyBmb3IgaW50ZXJuYWwgZXh0ZW5zaW9ucyB3aXRob3V0IGFuIGVtcHR5IGZpZWxkLlxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IGNiT25DaGFuZ2UgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCB3aGVuIHRoZSBkcm9wZG93biBzZWxlY3Rpb24gY2hhbmdlcy5cbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUaGUgZHJvcGRvd24gc2V0dGluZ3MuXG4gICAgICovXG4gICAgZ2V0RHJvcGRvd25TZXR0aW5nc09ubHlJbnRlcm5hbFdpdGhvdXRFbXB0eShjYk9uQ2hhbmdlID0gbnVsbCkge1xuICAgICAgICByZXR1cm4gRXh0ZW5zaW9uc0FQSS5nZXREcm9wZG93blNldHRpbmdzKHtcbiAgICAgICAgICAgIG9uQ2hhbmdlOiBjYk9uQ2hhbmdlLFxuICAgICAgICAgICAgdHlwZTogJ2ludGVybmFsJyxcbiAgICAgICAgICAgIGFkZEVtcHR5OiBmYWxzZSxcbiAgICAgICAgICAgIGNsZWFyT25FbXB0eTogZmFsc2VcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENvbnN0cnVjdHMgZHJvcGRvd24gc2V0dGluZ3MgZm9yIGludGVybmFsIGV4dGVuc2lvbnMgd2l0aCBhbiBlbXB0eSBmaWVsZC5cbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYk9uQ2hhbmdlIC0gVGhlIGZ1bmN0aW9uIHRvIGNhbGwgd2hlbiB0aGUgZHJvcGRvd24gc2VsZWN0aW9uIGNoYW5nZXMuXG4gICAgICogQHJldHVybnMge09iamVjdH0gVGhlIGRyb3Bkb3duIHNldHRpbmdzLlxuICAgICAqL1xuICAgIGdldERyb3Bkb3duU2V0dGluZ3NPbmx5SW50ZXJuYWxXaXRoRW1wdHkoY2JPbkNoYW5nZSA9IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIEV4dGVuc2lvbnNBUEkuZ2V0RHJvcGRvd25TZXR0aW5ncyh7XG4gICAgICAgICAgICBvbkNoYW5nZTogY2JPbkNoYW5nZSxcbiAgICAgICAgICAgIHR5cGU6ICdpbnRlcm5hbCcsXG4gICAgICAgICAgICBhZGRFbXB0eTogdHJ1ZSxcbiAgICAgICAgICAgIGNsZWFyT25FbXB0eTogdHJ1ZVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2hlY2tzIGlmIHRoZSBuZXcgZXh0ZW5zaW9uIG51bWJlciBpcyBhdmFpbGFibGUuXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG9sZE51bWJlciAtIFRoZSBvcmlnaW5hbCBleHRlbnNpb24gbnVtYmVyLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBuZXdOdW1iZXIgLSBUaGUgbmV3IGV4dGVuc2lvbiBudW1iZXIgdG8gY2hlY2suXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGNzc0NsYXNzTmFtZSAtIFRoZSBDU1MgY2xhc3MgbmFtZSBmb3IgdGhlIGlucHV0IGVsZW1lbnQuXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHVzZXJJZCAtIFRoZSBJRCBvZiB0aGUgdXNlciBhc3NvY2lhdGVkIHdpdGggdGhlIGV4dGVuc2lvbi5cbiAgICAgKi9cbiAgICBjaGVja0F2YWlsYWJpbGl0eShvbGROdW1iZXIsIG5ld051bWJlciwgY3NzQ2xhc3NOYW1lID0gJ2V4dGVuc2lvbicsIHVzZXJJZCA9ICcnKSB7XG4gICAgICAgIGlmIChvbGROdW1iZXIgPT09IG5ld051bWJlciB8fCBuZXdOdW1iZXIubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICAkKGAudWkuaW5wdXQuJHtjc3NDbGFzc05hbWV9YCkucGFyZW50KCkucmVtb3ZlQ2xhc3MoJ2Vycm9yJyk7XG4gICAgICAgICAgICAkKGAjJHtjc3NDbGFzc05hbWV9LWVycm9yYCkuYWRkQ2xhc3MoJ2hpZGRlbicpO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQ2xlYXIgZXhpc3RpbmcgdGltZW91dCBmb3IgdGhpcyBDU1MgY2xhc3NcbiAgICAgICAgaWYgKHRoaXMuZGVib3VuY2VUaW1lb3V0c1tjc3NDbGFzc05hbWVdKSB7XG4gICAgICAgICAgICBjbGVhclRpbWVvdXQodGhpcy5kZWJvdW5jZVRpbWVvdXRzW2Nzc0NsYXNzTmFtZV0pO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gU2V0IG5ldyB0aW1lb3V0IHdpdGggNTAwbXMgZGVib3VuY2VcbiAgICAgICAgdGhpcy5kZWJvdW5jZVRpbWVvdXRzW2Nzc0NsYXNzTmFtZV0gPSBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICAgIC8vIFVzZSB2MyBBUEkgdGhyb3VnaCBFeHRlbnNpb25zQVBJXG4gICAgICAgICAgICBFeHRlbnNpb25zQVBJLmF2YWlsYWJsZShuZXdOdW1iZXIsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgICAgICQoYC51aS5pbnB1dC4ke2Nzc0NsYXNzTmFtZX1gKS5yZW1vdmVDbGFzcygnbG9hZGluZycpO1xuXG4gICAgICAgICAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLnJlc3VsdCA9PT0gdHJ1ZSAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZS5kYXRhWydhdmFpbGFibGUnXSA9PT0gdHJ1ZSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgJChgLnVpLmlucHV0LiR7Y3NzQ2xhc3NOYW1lfWApLnBhcmVudCgpLnJlbW92ZUNsYXNzKCdlcnJvcicpO1xuICAgICAgICAgICAgICAgICAgICAgICAgJChgIyR7Y3NzQ2xhc3NOYW1lfS1lcnJvcmApLmFkZENsYXNzKCdoaWRkZW4nKTtcbiAgICAgICAgICAgICAgICAgICAgfSBlbHNlIGlmICh1c2VySWQubGVuZ3RoID4gMCAmJiBwYXJzZUludChyZXNwb25zZS5kYXRhWyd1c2VySWQnXSkgPT09IHBhcnNlSW50KHVzZXJJZCkpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICQoYC51aS5pbnB1dC4ke2Nzc0NsYXNzTmFtZX1gKS5wYXJlbnQoKS5yZW1vdmVDbGFzcygnZXJyb3InKTtcbiAgICAgICAgICAgICAgICAgICAgICAgICQoYCMke2Nzc0NsYXNzTmFtZX0tZXJyb3JgKS5hZGRDbGFzcygnaGlkZGVuJyk7XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAkKGAudWkuaW5wdXQuJHtjc3NDbGFzc05hbWV9YCkucGFyZW50KCkuYWRkQ2xhc3MoJ2Vycm9yJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICBsZXQgbWVzc2FnZSA9IGAke2dsb2JhbFRyYW5zbGF0ZS5leF9UaGlzTnVtYmVySXNOb3RGcmVlfTombmJzcGA7XG4gICAgICAgICAgICAgICAgICAgICAgICBpZiAoZ2xvYmFsVHJhbnNsYXRlW3Jlc3BvbnNlLmRhdGFbJ3JlcHJlc2VudCddXSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgbWVzc2FnZSA9IGdsb2JhbFRyYW5zbGF0ZVtyZXNwb25zZS5kYXRhWydyZXByZXNlbnQnXV07XG4gICAgICAgICAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIG1lc3NhZ2UgKz0gU2VjdXJpdHlVdGlscy5zYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyhyZXNwb25zZS5kYXRhWydyZXByZXNlbnQnXSk7XG4gICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgICAgICAkKGAjJHtjc3NDbGFzc05hbWV9LWVycm9yYCkucmVtb3ZlQ2xhc3MoJ2hpZGRlbicpLmh0bWwobWVzc2FnZSk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAvLyBIYW5kbGUgZXJyb3IgcmVzcG9uc2VcbiAgICAgICAgICAgICAgICAgICAgJChgLnVpLmlucHV0LiR7Y3NzQ2xhc3NOYW1lfWApLnBhcmVudCgpLmFkZENsYXNzKCdlcnJvcicpO1xuICAgICAgICAgICAgICAgICAgICAkKGAjJHtjc3NDbGFzc05hbWV9LWVycm9yYCkucmVtb3ZlQ2xhc3MoJ2hpZGRlbicpLmh0bWwoZ2xvYmFsVHJhbnNsYXRlLmV4X1RoaXNOdW1iZXJJc05vdEZyZWUpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgICAvLyBTaG93IGxvYWRpbmcgc3RhdGVcbiAgICAgICAgICAgICQoYC51aS5pbnB1dC4ke2Nzc0NsYXNzTmFtZX1gKS5hZGRDbGFzcygnbG9hZGluZycpO1xuICAgICAgICB9LCA1MDApOyAvLyA1MDBtcyBkZWJvdW5jZSBkZWxheVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBHZXRzIHBob25lIGV4dGVuc2lvbnMuXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2FsbEJhY2sgLSBUaGUgZnVuY3Rpb24gdG8gY2FsbCB3aGVuIHRoZSBwaG9uZSBleHRlbnNpb25zIGhhdmUgYmVlbiByZXRyaWV2ZWQuXG4gICAgICovXG4gICAgZ2V0UGhvbmVFeHRlbnNpb25zKGNhbGxCYWNrKSB7XG4gICAgICAgIEV4dGVuc2lvbnNBUEkuZ2V0Rm9yU2VsZWN0KCdwaG9uZXMnLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgPT09IHRydWUpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBmb3JtYXR0ZWRSZXNwb25zZSA9IEV4dGVuc2lvbnNBUEkuZm9ybWF0RHJvcGRvd25SZXN1bHRzKHJlc3BvbnNlLCBmYWxzZSk7XG4gICAgICAgICAgICAgICAgY2FsbEJhY2soZm9ybWF0dGVkUmVzcG9uc2UpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBjYWxsQmFjayh7IHN1Y2Nlc3M6IGZhbHNlLCByZXN1bHRzOiBbXSB9KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEdldHMgZXh0ZW5zaW9ucyBmb3Igc2VsZWN0IGRyb3Bkb3duLlxuICAgICAqIFRoaXMgbWV0aG9kIGlzIHVzZWQgYnkgb3V0LW9mLXdvcmstdGltZSBmb3JtcyBhbmQgb3RoZXIgbW9kdWxlcy5cbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYWxsQmFjayAtIFRoZSBmdW5jdGlvbiB0byBjYWxsIHdoZW4gdGhlIGV4dGVuc2lvbnMgaGF2ZSBiZWVuIHJldHJpZXZlZC5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdHlwZSAtIFRoZSB0eXBlIG9mIGV4dGVuc2lvbnMgdG8gcmV0cmlldmUgKGFsbCwgaW50ZXJuYWwsIHBob25lcywgcm91dGluZykuIERlZmF1bHQ6ICdyb3V0aW5nJ1xuICAgICAqL1xuICAgIGdldEZvclNlbGVjdENhbGxiYWNrKGNhbGxCYWNrLCB0eXBlID0gJ3JvdXRpbmcnKSB7XG4gICAgICAgIEV4dGVuc2lvbnNBUEkuZ2V0Rm9yU2VsZWN0KHR5cGUsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLnJlc3VsdCA9PT0gdHJ1ZSkge1xuICAgICAgICAgICAgICAgIGNvbnN0IGZvcm1hdHRlZFJlc3BvbnNlID0gRXh0ZW5zaW9uc0FQSS5mb3JtYXREcm9wZG93blJlc3VsdHMocmVzcG9uc2UsIGZhbHNlKTtcbiAgICAgICAgICAgICAgICBjYWxsQmFjayhmb3JtYXR0ZWRSZXNwb25zZS5yZXN1bHRzKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgY2FsbEJhY2soW10pO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ3JlYXRlcyBhbiBIVE1MIHN0cmluZyBmb3IgYSBjdXN0b20gZHJvcGRvd24gbWVudS5cbiAgICAgKiBAcGFyYW0ge09iamVjdH0gcmVzcG9uc2UgLSBUaGUgcmVzcG9uc2UgY29udGFpbmluZyBkcm9wZG93biBtZW51IG9wdGlvbnMuXG4gICAgICogQHBhcmFtIHtPYmplY3R9IGZpZWxkcyAtIFRoZSBmaWVsZHMgaW4gdGhlIHJlc3BvbnNlIHRvIHVzZSBmb3IgdGhlIG1lbnUgb3B0aW9ucy5cbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBUaGUgSFRNTCBzdHJpbmcgZm9yIHRoZSBjdXN0b20gZHJvcGRvd24gbWVudS5cbiAgICAgKi9cbiAgICBjdXN0b21Ecm9wZG93bk1lbnUocmVzcG9uc2UsIGZpZWxkcykge1xuICAgICAgICBjb25zdCB2YWx1ZXMgPSByZXNwb25zZVtmaWVsZHMudmFsdWVzXSB8fCB7fTtcbiAgICAgICAgbGV0IGh0bWwgPSAnJztcbiAgICAgICAgbGV0IG9sZFR5cGUgPSAnJztcbiAgICAgICAgJC5lYWNoKHZhbHVlcywgKGluZGV4LCBvcHRpb24pID0+IHtcbiAgICAgICAgICAgIGlmIChvcHRpb24udHlwZSAhPT0gb2xkVHlwZSkge1xuICAgICAgICAgICAgICAgIG9sZFR5cGUgPSBvcHRpb24udHlwZTtcbiAgICAgICAgICAgICAgICBodG1sICs9ICc8ZGl2IGNsYXNzPVwiZGl2aWRlclwiPjwvZGl2Pic7XG4gICAgICAgICAgICAgICAgaHRtbCArPSAnXHQ8ZGl2IGNsYXNzPVwiaGVhZGVyXCI+JztcbiAgICAgICAgICAgICAgICBodG1sICs9ICdcdDxpIGNsYXNzPVwidGFncyBpY29uXCI+PC9pPic7XG4gICAgICAgICAgICAgICAgaHRtbCArPSBvcHRpb24udHlwZUxvY2FsaXplZDtcbiAgICAgICAgICAgICAgICBodG1sICs9ICc8L2Rpdj4nO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgY29uc3QgbWF5YmVUZXh0ID0gKG9wdGlvbltmaWVsZHMudGV4dF0pID8gYGRhdGEtdGV4dD1cIiR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKG9wdGlvbltmaWVsZHMudGV4dF0pfVwiYCA6ICcnO1xuICAgICAgICAgICAgY29uc3QgbWF5YmVEaXNhYmxlZCA9IChvcHRpb25bZmllbGRzLmRpc2FibGVkXSkgPyAnZGlzYWJsZWQgJyA6ICcnO1xuICAgICAgICAgICAgaHRtbCArPSBgPGRpdiBjbGFzcz1cIiR7bWF5YmVEaXNhYmxlZH1pdGVtXCIgZGF0YS12YWx1ZT1cIiR7b3B0aW9uW2ZpZWxkcy52YWx1ZV19XCIke21heWJlVGV4dH0+YDtcbiAgICAgICAgICAgIGh0bWwgKz0gb3B0aW9uW2ZpZWxkcy5uYW1lXTtcbiAgICAgICAgICAgIGh0bWwgKz0gJzwvZGl2Pic7XG4gICAgICAgIH0pO1xuICAgICAgICByZXR1cm4gaHRtbDtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVXBkYXRlIHBob25lIHJlcHJlc2VudGF0aW9ucyBmb3IgSFRNTCBlbGVtZW50cyB3aXRoIGEgc3BlY2lmaWMgY2xhc3MuXG4gICAgICpcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gaHRtbENsYXNzIC0gVGhlIEhUTUwgY2xhc3MgdG8gaWRlbnRpZnkgZWxlbWVudHMgZm9yIHVwZGF0ZS5cbiAgICAgKi9cbiAgICB1cGRhdGVQaG9uZXNSZXByZXNlbnQoaHRtbENsYXNzKSB7XG4gICAgICAgIGNvbnN0ICRwcmVwcm9jZXNzZWRPYmplY3RzID0gJChgLiR7aHRtbENsYXNzfWApO1xuICAgICAgICAvLyBDaGVjayBpZiB0aGVyZSBhcmUgZWxlbWVudHMgdG8gcHJvY2Vzc1xuICAgICAgICBpZiAoJHByZXByb2Nlc3NlZE9iamVjdHMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICBjb25zdCBudW1iZXJzID0gW107XG5cbiAgICAgICAgLy8gSXRlcmF0ZSB0aHJvdWdoIGVhY2ggZWxlbWVudCBhbmQgdXBkYXRlIHJlcHJlc2VudGF0aW9ucyBpZiBhdmFpbGFibGVcbiAgICAgICAgJHByZXByb2Nlc3NlZE9iamVjdHMuZWFjaCgoaW5kZXgsIGVsKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBudW1iZXIgPSAkKGVsKS50ZXh0KCk7XG4gICAgICAgICAgICBjb25zdCByZXByZXNlbnQgPSBFeHRlbnNpb25zQVBJLmdldENhY2hlZFJlcHJlc2VudChudW1iZXIpO1xuICAgICAgICAgICAgaWYgKHJlcHJlc2VudCkge1xuICAgICAgICAgICAgICAgIEV4dGVuc2lvbnNBUEkucmVuZGVyUmVwcmVzZW50KGVsLCByZXByZXNlbnQsIG51bWJlcik7XG4gICAgICAgICAgICAgICAgJChlbCkucmVtb3ZlQ2xhc3MoaHRtbENsYXNzKTtcbiAgICAgICAgICAgIH0gZWxzZSBpZiAobnVtYmVycy5pbmRleE9mKG51bWJlcikgPT09IC0xKSB7XG4gICAgICAgICAgICAgICAgbnVtYmVycy5wdXNoKG51bWJlcik7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIENoZWNrIGlmIHRoZXJlIGFyZSBudW1iZXJzIHRvIGZldGNoIHJlcHJlc2VudGF0aW9ucyBmb3JcbiAgICAgICAgaWYgKG51bWJlcnMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAvLyBGZXRjaCBwaG9uZSByZXByZXNlbnRhdGlvbnMgdXNpbmcgdjMgQVBJXG4gICAgICAgIEV4dGVuc2lvbnNBUEkuZ2V0UGhvbmVzUmVwcmVzZW50KG51bWJlcnMsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgRXh0ZW5zaW9uc0FQSS5jYkFmdGVyR2V0UGhvbmVzUmVwcmVzZW50KHJlc3BvbnNlLCBodG1sQ2xhc3MsIG51bWJlcnMpO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2FsbGJhY2sgZnVuY3Rpb24gZXhlY3V0ZWQgYWZ0ZXIgZmV0Y2hpbmcgcGhvbmUgcmVwcmVzZW50YXRpb25zLlxuICAgICAqXG4gICAgICogQHBhcmFtIHtPYmplY3R9IHJlc3BvbnNlIC0gVGhlIHJlc3BvbnNlIG9iamVjdCBmcm9tIHRoZSBBUEkgY2FsbC5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gaHRtbENsYXNzIC0gVGhlIEhUTUwgY2xhc3MgZm9yIGVsZW1lbnQgaWRlbnRpZmljYXRpb24uXG4gICAgICogQHBhcmFtIHtzdHJpbmdbXX0gcmVxdWVzdGVkTnVtYmVycyAtIE51bWJlcnMgdGhpcyByZXNwb25zZSB3YXMgcmVxdWVzdGVkIGZvci5cbiAgICAgKi9cbiAgICBjYkFmdGVyR2V0UGhvbmVzUmVwcmVzZW50KHJlc3BvbnNlLCBodG1sQ2xhc3MsIHJlcXVlc3RlZE51bWJlcnMpIHtcbiAgICAgICAgaWYgKHJlc3BvbnNlID09PSB1bmRlZmluZWQgfHwgcmVzcG9uc2UucmVzdWx0ICE9PSB0cnVlIHx8ICFyZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAvLyBUaGUgY2VsbHMga2VlcCB0aGVpciBjbGFzcywgdGhlIG5leHQgdXBkYXRlUGhvbmVzUmVwcmVzZW50KCkgY2FsbCByZXF1ZXN0cyB0aGVtIGFnYWluXG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAkKGAuJHtodG1sQ2xhc3N9YCkuZWFjaCgoaW5kZXgsIGVsKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBudW1iZXIgPSAkKGVsKS50ZXh0KCk7XG4gICAgICAgICAgICAvLyBUaGUgdGFibGUgbWF5IGhhdmUgYmVlbiByZWRyYXduIHdoaWxlIHRoZSByZXF1ZXN0IHdhcyBpbiBmbGlnaHQuIEEgY2VsbCBjYXJyeWluZyBhXG4gICAgICAgICAgICAvLyBudW1iZXIgdGhpcyByZXNwb25zZSBkb2VzIG5vdCBoYXZlIGJlbG9uZ3MgdG8gYSBsYXRlciByZXF1ZXN0LCBzdGlsbCBpbiBmbGlnaHQ6XG4gICAgICAgICAgICAvLyBoYW5kbGluZyBpdCBoZXJlIHdvdWxkIGRyb3AgaXRzIGNsYXNzIHdpdGhvdXQgYSByZXByZXNlbnRhdGlvbiB0byBzaG93IG9yIHRvIGNhY2hlLlxuICAgICAgICAgICAgaWYgKHJlcXVlc3RlZE51bWJlcnMuaW5kZXhPZihudW1iZXIpID09PSAtMSkge1xuICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGNvbnN0IGFwaVJlc3VsdCA9IHJlc3BvbnNlLmRhdGFbbnVtYmVyXTtcbiAgICAgICAgICAgIC8vIE51bWJlciBub3QgaW4gdGhlIEFQSSByZXNwb25zZSBhdCBhbGw6IG9ubHkgdGhlIENEUiBuYW1lIGNhbiBoZWxwIChub3RoaW5nIGNhY2hlZClcbiAgICAgICAgICAgIGNvbnN0IHJlcHJlc2VudCA9IChhcGlSZXN1bHQgIT09IHVuZGVmaW5lZCAmJiBhcGlSZXN1bHQgIT09IG51bGwpXG4gICAgICAgICAgICAgICAgPyBFeHRlbnNpb25zQVBJLnNldENhY2hlZFJlcHJlc2VudChudW1iZXIsIGFwaVJlc3VsdC5yZXByZXNlbnQpXG4gICAgICAgICAgICAgICAgOiBudWxsO1xuICAgICAgICAgICAgRXh0ZW5zaW9uc0FQSS5yZW5kZXJSZXByZXNlbnQoZWwsIHJlcHJlc2VudCwgbnVtYmVyKTtcbiAgICAgICAgICAgICQoZWwpLnJlbW92ZUNsYXNzKGh0bWxDbGFzcyk7XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBVcGRhdGUgdGhlIHJlcHJlc2VudGF0aW9uIG9mIGEgcGhvbmUgbnVtYmVyLlxuICAgICAqXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG51bWJlciAtIFRoZSBwaG9uZSBudW1iZXIgdG8gdXBkYXRlLlxuICAgICAqL1xuICAgIHVwZGF0ZVBob25lUmVwcmVzZW50KG51bWJlcikge1xuICAgICAgICBjb25zdCBudW1iZXJzID0gW107XG4gICAgICAgIG51bWJlcnMucHVzaChudW1iZXIpO1xuICAgICAgICBFeHRlbnNpb25zQVBJLmdldFBob25lc1JlcHJlc2VudChudW1iZXJzLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIC8vIENoZWNrIGlmIHRoZSByZXNwb25zZSBpcyB2YWxpZCBhbmQgY29udGFpbnMgdGhlIHJlcXVpcmVkIGRhdGFcbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAhPT0gdW5kZWZpbmVkXG4gICAgICAgICAgICAgICAgJiYgcmVzcG9uc2UucmVzdWx0ID09PSB0cnVlXG4gICAgICAgICAgICAgICAgJiYgcmVzcG9uc2UuZGF0YVtudW1iZXJdICE9PSB1bmRlZmluZWQpIHtcbiAgICAgICAgICAgICAgICBFeHRlbnNpb25zQVBJLnNldENhY2hlZFJlcHJlc2VudChudW1iZXIsIHJlc3BvbnNlLmRhdGFbbnVtYmVyXS5yZXByZXNlbnQpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2FsbGJhY2sgbWV0aG9kIGNhbGxlZCB3aGVuIGV4dGVuc2lvbiBkYXRhIGNoYW5nZXNcbiAgICAgKiBUaGlzIG1ldGhvZCBpcyBjYWxsZWQgZnJvbSB2YXJpb3VzIHBhcnRzIG9mIHRoZSBzeXN0ZW0gdG8gbm90aWZ5IGFib3V0IGNoYW5nZXNcbiAgICAgKi9cbiAgICBjYk9uRGF0YUNoYW5nZWQoKSB7XG4gICAgICAgIEV4dGVuc2lvbnNBUEkuY2xlYXJSZXByZXNlbnRDYWNoZSgpO1xuICAgICAgICBpZiAodHlwZW9mIEV4dGVuc2lvblNlbGVjdG9yICE9PSAndW5kZWZpbmVkJyAmJiBFeHRlbnNpb25TZWxlY3Rvci5yZWZyZXNoQWxsKSB7XG4gICAgICAgICAgICBFeHRlbnNpb25TZWxlY3Rvci5yZWZyZXNoQWxsKCk7XG4gICAgICAgIH1cbiAgICB9XG59KTtcblxuLyoqXG4gKiBCYWNrd2FyZCBjb21wYXRpYmlsaXR5IGFsaWFzXG4gKiBAZGVwcmVjYXRlZCBVc2UgRXh0ZW5zaW9uc0FQSSBkaXJlY3RseVxuICovXG5jb25zdCBFeHRlbnNpb25zID0gRXh0ZW5zaW9uc0FQSTtcblxuLy8gQWRkIHNwZWNpZmljIGFsaWFzIGZvciB0aGUgb2xkIGdldEZvclNlbGVjdCBtZXRob2Qgc2lnbmF0dXJlXG5FeHRlbnNpb25zLmdldEZvclNlbGVjdCA9IEV4dGVuc2lvbnNBUEkuZ2V0Rm9yU2VsZWN0Q2FsbGJhY2s7Il19