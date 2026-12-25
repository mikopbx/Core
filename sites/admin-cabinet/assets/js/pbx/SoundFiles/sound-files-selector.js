"use strict";

/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2021 Alexey Portnov and Nikolay Beketov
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

/* global globalRootUrl, sessionStorage, SoundFilesAPI */

/**
 * Represents a sound files selector.
 *
 * @module SoundFilesSelector
 */
var SoundFilesSelector = {
  /**
   * Retrieves the dropdown settings with an empty field for sound files.
   * @param {function} cbOnChange - The onchange callback function.
   * @returns {object} - The dropdown settings.
   */
  getDropdownSettingsWithEmpty: function getDropdownSettingsWithEmpty() {
    var cbOnChange = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    return {
      apiSettings: {
        url: SoundFilesAPI.endpoints.getForSelect,
        method: 'GET',
        beforeSend: function beforeSend(settings) {
          settings.data = {
            category: 'custom'
          };
          return settings;
        },
        onResponse: function onResponse(response) {
          return SoundFilesSelector.formatDropdownResults(response, true);
        }
      },
      onChange: function onChange(value) {
        if (parseInt(value, 10) === -1) $(this).dropdown('clear');
        if (cbOnChange !== null) cbOnChange(value);
      },
      ignoreCase: true,
      fullTextSearch: true,
      filterRemoteData: true,
      saveRemoteData: false,
      forceSelection: false,
      // direction: 'downward',
      hideDividers: 'empty'
    };
  },

  /**
   * Retrieves the dropdown settings without an empty field for sound files.
   * @param {function} cbOnChange - The onchange callback function.
   * @returns {object} - The dropdown settings.
   */
  getDropdownSettingsWithoutEmpty: function getDropdownSettingsWithoutEmpty() {
    var cbOnChange = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    return {
      apiSettings: {
        url: SoundFilesAPI.endpoints.getForSelect,
        method: 'GET',
        beforeSend: function beforeSend(settings) {
          settings.data = {
            category: 'custom'
          };
          return settings;
        },
        onResponse: function onResponse(response) {
          return SoundFilesSelector.formatDropdownResults(response, false);
        }
      },
      ignoreCase: true,
      fullTextSearch: true,
      filterRemoteData: true,
      saveRemoteData: false,
      forceSelection: false,
      // direction: 'downward',
      hideDividers: 'empty',
      onChange: function onChange(value) {
        if (cbOnChange !== null) cbOnChange(value);
      }
    };
  },

  /**
   * Formats the dropdown menu structure.
   * @param {object} response - The response data.
   * @param {boolean} addEmpty - Indicates if an empty field should be added to the results.
   * @returns {object} - The formatted response.
   */
  formatDropdownResults: function formatDropdownResults(response, addEmpty) {
    var formattedResponse = {
      success: false,
      results: []
    };

    if (addEmpty) {
      formattedResponse.results.push({
        name: '-',
        value: -1
      });
    }

    if (response && response.result) {
      formattedResponse.success = true;
      $.each(response.data, function (index, item) {
        formattedResponse.results.push({
          name: SecurityUtils.sanitizeObjectRepresentations(item.name),
          value: item.value
        });
      });
    }

    return formattedResponse;
  },

  /**
   * Initialize a sound file dropdown selector.
   * @param {string} dropdownSelector - CSS selector for the dropdown element.
   * @param {string} inputSelector - CSS selector for the hidden input element.
   * @param {function} cbOnChange - Optional onchange callback function.
   */
  initialize: function initialize(dropdownSelector, inputSelector) {
    var cbOnChange = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : null;
    var $dropdown = $(dropdownSelector);
    var $input = $(inputSelector);

    if ($dropdown.length === 0) {
      console.warn("SoundFilesSelector: Dropdown element not found: ".concat(dropdownSelector));
      return;
    }

    $dropdown.dropdown(SoundFilesSelector.getDropdownSettingsWithEmpty(function (value) {
      if ($input.length > 0) {
        $input.val(value);
      }

      if (cbOnChange !== null) {
        cbOnChange(value);
      }
    }));
  },

  /**
   * Initialize sound file dropdown with HTML icons support (new method)
   * @param {string} fieldId - Field ID (e.g., 'audio_message_id')
   * @param {function} cbOnChange - Optional onchange callback function
   */
  initializeWithIcons: function initializeWithIcons(fieldId) {
    var cbOnChange = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : null;
    var dropdownSelector = ".".concat(fieldId, "-select");
    var inputSelector = "input[name=\"".concat(fieldId, "\"]");
    var $dropdown = $(dropdownSelector);
    var $input = $(inputSelector);

    if ($dropdown.length === 0) {
      console.warn("SoundFilesSelector: Dropdown element not found: ".concat(dropdownSelector));
      return;
    } // Initialize dropdown with API loading and HTML support


    $dropdown.dropdown({
      apiSettings: {
        url: SoundFilesAPI.endpoints.getForSelect,
        method: 'GET',
        beforeSend: function beforeSend(settings) {
          settings.data = {
            category: 'custom'
          };
          return settings;
        },
        onResponse: function onResponse(response) {
          return SoundFilesSelector.formatDropdownResultsWithIcons(response, true);
        }
      },
      onChange: function onChange(value) {
        if ($input.length > 0) {
          $input.val(value); // Trigger change event for audio player

          $input.trigger('change');
        }

        if (cbOnChange !== null) {
          cbOnChange(value);
        }
      },
      ignoreCase: true,
      fullTextSearch: true,
      filterRemoteData: true,
      saveRemoteData: false,
      forceSelection: false,
      hideDividers: 'empty'
    });
  },

  /**
   * Set initial value with HTML icon for dropdown
   * @param {string} fieldId - Field ID (e.g., 'audio_message_id')
   * @param {string} value - Option value
   * @param {string} htmlText - HTML text with icons
   */
  setInitialValueWithIcon: function setInitialValueWithIcon(fieldId, value, htmlText) {
    var dropdownSelector = ".".concat(fieldId, "-select");
    var $dropdown = $(dropdownSelector);

    if ($dropdown.length === 0) {
      console.warn("SoundFilesSelector: Dropdown element not found: ".concat(dropdownSelector));
      return;
    }

    var safeText = window.SecurityUtils ? window.SecurityUtils.sanitizeForDisplay(htmlText, false) : htmlText; // Set the value without disrupting API functionality

    $dropdown.dropdown('set value', value); // Update the display text with HTML content

    $dropdown.find('.text').removeClass('default').html(safeText); // Set hidden input value and trigger change event

    var $hiddenInput = $("input[name=\"".concat(fieldId, "\"]"));

    if ($hiddenInput.length > 0) {
      $hiddenInput.val(value).trigger('change');
    }
  },

  /**
   * Format dropdown results with HTML icons support
   * @param {object} response - The response data
   * @param {boolean} addEmpty - Indicates if an empty field should be added
   * @returns {object} - The formatted response
   */
  formatDropdownResultsWithIcons: function formatDropdownResultsWithIcons(response, addEmpty) {
    var formattedResponse = {
      success: false,
      results: []
    };

    if (addEmpty) {
      formattedResponse.results.push({
        name: '-',
        value: -1,
        text: '-'
      });
    }

    if (response && response.result) {
      formattedResponse.success = true;
      $.each(response.data, function (index, item) {
        // Use strict sanitization for dropdown options from API
        var safeName = window.SecurityUtils ? window.SecurityUtils.sanitizeForDisplay(item.name, true) : item.name;
        formattedResponse.results.push({
          name: safeName,
          value: item.value,
          text: safeName
        });
      });
    }

    return formattedResponse;
  }
};
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJTb3VuZEZpbGVzU2VsZWN0b3IiLCJnZXREcm9wZG93blNldHRpbmdzV2l0aEVtcHR5IiwiY2JPbkNoYW5nZSIsImFwaVNldHRpbmdzIiwidXJsIiwiU291bmRGaWxlc0FQSSIsImVuZHBvaW50cyIsImdldEZvclNlbGVjdCIsIm1ldGhvZCIsImJlZm9yZVNlbmQiLCJzZXR0aW5ncyIsImRhdGEiLCJjYXRlZ29yeSIsIm9uUmVzcG9uc2UiLCJyZXNwb25zZSIsImZvcm1hdERyb3Bkb3duUmVzdWx0cyIsIm9uQ2hhbmdlIiwidmFsdWUiLCJwYXJzZUludCIsIiQiLCJkcm9wZG93biIsImlnbm9yZUNhc2UiLCJmdWxsVGV4dFNlYXJjaCIsImZpbHRlclJlbW90ZURhdGEiLCJzYXZlUmVtb3RlRGF0YSIsImZvcmNlU2VsZWN0aW9uIiwiaGlkZURpdmlkZXJzIiwiZ2V0RHJvcGRvd25TZXR0aW5nc1dpdGhvdXRFbXB0eSIsImFkZEVtcHR5IiwiZm9ybWF0dGVkUmVzcG9uc2UiLCJzdWNjZXNzIiwicmVzdWx0cyIsInB1c2giLCJuYW1lIiwicmVzdWx0IiwiZWFjaCIsImluZGV4IiwiaXRlbSIsIlNlY3VyaXR5VXRpbHMiLCJzYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyIsImluaXRpYWxpemUiLCJkcm9wZG93blNlbGVjdG9yIiwiaW5wdXRTZWxlY3RvciIsIiRkcm9wZG93biIsIiRpbnB1dCIsImxlbmd0aCIsImNvbnNvbGUiLCJ3YXJuIiwidmFsIiwiaW5pdGlhbGl6ZVdpdGhJY29ucyIsImZpZWxkSWQiLCJmb3JtYXREcm9wZG93blJlc3VsdHNXaXRoSWNvbnMiLCJ0cmlnZ2VyIiwic2V0SW5pdGlhbFZhbHVlV2l0aEljb24iLCJodG1sVGV4dCIsInNhZmVUZXh0Iiwid2luZG93Iiwic2FuaXRpemVGb3JEaXNwbGF5IiwiZmluZCIsInJlbW92ZUNsYXNzIiwiaHRtbCIsIiRoaWRkZW5JbnB1dCIsInRleHQiLCJzYWZlTmFtZSJdLCJzb3VyY2VzIjpbIi4uLy4uL3NpdGVzL2FkbWluLWNhYmluZXQvYXNzZXRzL2pzL3NyYy9Tb3VuZEZpbGVzL3NvdW5kLWZpbGVzLXNlbGVjdG9yLmpzIl0sInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDIxIEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCBnbG9iYWxSb290VXJsLCBzZXNzaW9uU3RvcmFnZSwgU291bmRGaWxlc0FQSSAqL1xuXG4vKipcbiAqIFJlcHJlc2VudHMgYSBzb3VuZCBmaWxlcyBzZWxlY3Rvci5cbiAqXG4gKiBAbW9kdWxlIFNvdW5kRmlsZXNTZWxlY3RvclxuICovXG5jb25zdCBTb3VuZEZpbGVzU2VsZWN0b3IgPSB7XG5cbiAgICAvKipcbiAgICAgKiBSZXRyaWV2ZXMgdGhlIGRyb3Bkb3duIHNldHRpbmdzIHdpdGggYW4gZW1wdHkgZmllbGQgZm9yIHNvdW5kIGZpbGVzLlxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb259IGNiT25DaGFuZ2UgLSBUaGUgb25jaGFuZ2UgY2FsbGJhY2sgZnVuY3Rpb24uXG4gICAgICogQHJldHVybnMge29iamVjdH0gLSBUaGUgZHJvcGRvd24gc2V0dGluZ3MuXG4gICAgICovXG4gICAgZ2V0RHJvcGRvd25TZXR0aW5nc1dpdGhFbXB0eShjYk9uQ2hhbmdlID0gbnVsbCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgYXBpU2V0dGluZ3M6IHtcbiAgICAgICAgICAgICAgICB1cmw6IFNvdW5kRmlsZXNBUEkuZW5kcG9pbnRzLmdldEZvclNlbGVjdCxcbiAgICAgICAgICAgICAgICBtZXRob2Q6ICdHRVQnLFxuICAgICAgICAgICAgICAgIGJlZm9yZVNlbmQoc2V0dGluZ3MpIHtcbiAgICAgICAgICAgICAgICAgICAgc2V0dGluZ3MuZGF0YSA9IHsgY2F0ZWdvcnk6ICdjdXN0b20nIH07XG4gICAgICAgICAgICAgICAgICAgIHJldHVybiBzZXR0aW5ncztcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIG9uUmVzcG9uc2UocmVzcG9uc2UpIHtcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIFNvdW5kRmlsZXNTZWxlY3Rvci5mb3JtYXREcm9wZG93blJlc3VsdHMocmVzcG9uc2UsIHRydWUpO1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgb25DaGFuZ2UodmFsdWUpIHtcbiAgICAgICAgICAgICAgICBpZiAocGFyc2VJbnQodmFsdWUsIDEwKSA9PT0gLTEpICQodGhpcykuZHJvcGRvd24oJ2NsZWFyJyk7XG4gICAgICAgICAgICAgICAgaWYgKGNiT25DaGFuZ2UgIT09IG51bGwpIGNiT25DaGFuZ2UodmFsdWUpO1xuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGlnbm9yZUNhc2U6IHRydWUsXG4gICAgICAgICAgICBmdWxsVGV4dFNlYXJjaDogdHJ1ZSxcbiAgICAgICAgICAgIGZpbHRlclJlbW90ZURhdGE6IHRydWUsXG4gICAgICAgICAgICBzYXZlUmVtb3RlRGF0YTogZmFsc2UsXG4gICAgICAgICAgICBmb3JjZVNlbGVjdGlvbjogZmFsc2UsXG4gICAgICAgICAgICAvLyBkaXJlY3Rpb246ICdkb3dud2FyZCcsXG4gICAgICAgICAgICBoaWRlRGl2aWRlcnM6ICdlbXB0eScsXG5cbiAgICAgICAgfTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogUmV0cmlldmVzIHRoZSBkcm9wZG93biBzZXR0aW5ncyB3aXRob3V0IGFuIGVtcHR5IGZpZWxkIGZvciBzb3VuZCBmaWxlcy5cbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9ufSBjYk9uQ2hhbmdlIC0gVGhlIG9uY2hhbmdlIGNhbGxiYWNrIGZ1bmN0aW9uLlxuICAgICAqIEByZXR1cm5zIHtvYmplY3R9IC0gVGhlIGRyb3Bkb3duIHNldHRpbmdzLlxuICAgICAqL1xuICAgIGdldERyb3Bkb3duU2V0dGluZ3NXaXRob3V0RW1wdHkoY2JPbkNoYW5nZSA9IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGFwaVNldHRpbmdzOiB7XG4gICAgICAgICAgICAgICAgdXJsOiBTb3VuZEZpbGVzQVBJLmVuZHBvaW50cy5nZXRGb3JTZWxlY3QsXG4gICAgICAgICAgICAgICAgbWV0aG9kOiAnR0VUJyxcbiAgICAgICAgICAgICAgICBiZWZvcmVTZW5kKHNldHRpbmdzKSB7XG4gICAgICAgICAgICAgICAgICAgIHNldHRpbmdzLmRhdGEgPSB7IGNhdGVnb3J5OiAnY3VzdG9tJyB9O1xuICAgICAgICAgICAgICAgICAgICByZXR1cm4gc2V0dGluZ3M7XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICBvblJlc3BvbnNlKHJlc3BvbnNlKSB7XG4gICAgICAgICAgICAgICAgICAgIHJldHVybiBTb3VuZEZpbGVzU2VsZWN0b3IuZm9ybWF0RHJvcGRvd25SZXN1bHRzKHJlc3BvbnNlLCBmYWxzZSk7XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBpZ25vcmVDYXNlOiB0cnVlLFxuICAgICAgICAgICAgZnVsbFRleHRTZWFyY2g6IHRydWUsXG4gICAgICAgICAgICBmaWx0ZXJSZW1vdGVEYXRhOiB0cnVlLFxuICAgICAgICAgICAgc2F2ZVJlbW90ZURhdGE6IGZhbHNlLFxuICAgICAgICAgICAgZm9yY2VTZWxlY3Rpb246IGZhbHNlLFxuICAgICAgICAgICAgLy8gZGlyZWN0aW9uOiAnZG93bndhcmQnLFxuICAgICAgICAgICAgaGlkZURpdmlkZXJzOiAnZW1wdHknLFxuICAgICAgICAgICAgb25DaGFuZ2UodmFsdWUpIHtcbiAgICAgICAgICAgICAgICBpZiAoY2JPbkNoYW5nZSAhPT0gbnVsbCkgY2JPbkNoYW5nZSh2YWx1ZSk7XG4gICAgICAgICAgICB9LFxuICAgICAgICB9O1xuICAgIH0sXG5cbiAgICBcbiAgICAvKipcbiAgICAgKiBGb3JtYXRzIHRoZSBkcm9wZG93biBtZW51IHN0cnVjdHVyZS5cbiAgICAgKiBAcGFyYW0ge29iamVjdH0gcmVzcG9uc2UgLSBUaGUgcmVzcG9uc2UgZGF0YS5cbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IGFkZEVtcHR5IC0gSW5kaWNhdGVzIGlmIGFuIGVtcHR5IGZpZWxkIHNob3VsZCBiZSBhZGRlZCB0byB0aGUgcmVzdWx0cy5cbiAgICAgKiBAcmV0dXJucyB7b2JqZWN0fSAtIFRoZSBmb3JtYXR0ZWQgcmVzcG9uc2UuXG4gICAgICovXG4gICAgZm9ybWF0RHJvcGRvd25SZXN1bHRzKHJlc3BvbnNlLCBhZGRFbXB0eSkge1xuICAgICAgICBjb25zdCBmb3JtYXR0ZWRSZXNwb25zZSA9IHtcbiAgICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgICAgcmVzdWx0czogW10sXG4gICAgICAgIH07XG4gICAgICAgIGlmIChhZGRFbXB0eSkge1xuICAgICAgICAgICAgZm9ybWF0dGVkUmVzcG9uc2UucmVzdWx0cy5wdXNoKHtcbiAgICAgICAgICAgICAgICBuYW1lOiAnLScsXG4gICAgICAgICAgICAgICAgdmFsdWU6IC0xXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQpIHtcbiAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnN1Y2Nlc3MgPSB0cnVlO1xuICAgICAgICAgICAgJC5lYWNoKHJlc3BvbnNlLmRhdGEsIChpbmRleCwgaXRlbSkgPT4ge1xuICAgICAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMucHVzaCh7XG4gICAgICAgICAgICAgICAgICAgIG5hbWU6IFNlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMoaXRlbS5uYW1lKSxcbiAgICAgICAgICAgICAgICAgICAgdmFsdWU6IGl0ZW0udmFsdWVcbiAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybiBmb3JtYXR0ZWRSZXNwb25zZTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBhIHNvdW5kIGZpbGUgZHJvcGRvd24gc2VsZWN0b3IuXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGRyb3Bkb3duU2VsZWN0b3IgLSBDU1Mgc2VsZWN0b3IgZm9yIHRoZSBkcm9wZG93biBlbGVtZW50LlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBpbnB1dFNlbGVjdG9yIC0gQ1NTIHNlbGVjdG9yIGZvciB0aGUgaGlkZGVuIGlucHV0IGVsZW1lbnQuXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbn0gY2JPbkNoYW5nZSAtIE9wdGlvbmFsIG9uY2hhbmdlIGNhbGxiYWNrIGZ1bmN0aW9uLlxuICAgICAqL1xuICAgIGluaXRpYWxpemUoZHJvcGRvd25TZWxlY3RvciwgaW5wdXRTZWxlY3RvciwgY2JPbkNoYW5nZSA9IG51bGwpIHtcbiAgICAgICAgY29uc3QgJGRyb3Bkb3duID0gJChkcm9wZG93blNlbGVjdG9yKTtcbiAgICAgICAgY29uc3QgJGlucHV0ID0gJChpbnB1dFNlbGVjdG9yKTtcblxuICAgICAgICBpZiAoJGRyb3Bkb3duLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgY29uc29sZS53YXJuKGBTb3VuZEZpbGVzU2VsZWN0b3I6IERyb3Bkb3duIGVsZW1lbnQgbm90IGZvdW5kOiAke2Ryb3Bkb3duU2VsZWN0b3J9YCk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAkZHJvcGRvd24uZHJvcGRvd24oU291bmRGaWxlc1NlbGVjdG9yLmdldERyb3Bkb3duU2V0dGluZ3NXaXRoRW1wdHkoKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICBpZiAoJGlucHV0Lmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgICAgICAkaW5wdXQudmFsKHZhbHVlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmIChjYk9uQ2hhbmdlICE9PSBudWxsKSB7XG4gICAgICAgICAgICAgICAgY2JPbkNoYW5nZSh2YWx1ZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBzb3VuZCBmaWxlIGRyb3Bkb3duIHdpdGggSFRNTCBpY29ucyBzdXBwb3J0IChuZXcgbWV0aG9kKVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBmaWVsZElkIC0gRmllbGQgSUQgKGUuZy4sICdhdWRpb19tZXNzYWdlX2lkJylcbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9ufSBjYk9uQ2hhbmdlIC0gT3B0aW9uYWwgb25jaGFuZ2UgY2FsbGJhY2sgZnVuY3Rpb25cbiAgICAgKi9cbiAgICBpbml0aWFsaXplV2l0aEljb25zKGZpZWxkSWQsIGNiT25DaGFuZ2UgPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGRyb3Bkb3duU2VsZWN0b3IgPSBgLiR7ZmllbGRJZH0tc2VsZWN0YDtcbiAgICAgICAgY29uc3QgaW5wdXRTZWxlY3RvciA9IGBpbnB1dFtuYW1lPVwiJHtmaWVsZElkfVwiXWA7XG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoZHJvcGRvd25TZWxlY3Rvcik7XG4gICAgICAgIGNvbnN0ICRpbnB1dCA9ICQoaW5wdXRTZWxlY3Rvcik7XG5cbiAgICAgICAgaWYgKCRkcm9wZG93bi5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgIGNvbnNvbGUud2FybihgU291bmRGaWxlc1NlbGVjdG9yOiBEcm9wZG93biBlbGVtZW50IG5vdCBmb3VuZDogJHtkcm9wZG93blNlbGVjdG9yfWApO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBkcm9wZG93biB3aXRoIEFQSSBsb2FkaW5nIGFuZCBIVE1MIHN1cHBvcnRcbiAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKHtcbiAgICAgICAgICAgIGFwaVNldHRpbmdzOiB7XG4gICAgICAgICAgICAgICAgdXJsOiBTb3VuZEZpbGVzQVBJLmVuZHBvaW50cy5nZXRGb3JTZWxlY3QsXG4gICAgICAgICAgICAgICAgbWV0aG9kOiAnR0VUJyxcbiAgICAgICAgICAgICAgICBiZWZvcmVTZW5kKHNldHRpbmdzKSB7XG4gICAgICAgICAgICAgICAgICAgIHNldHRpbmdzLmRhdGEgPSB7IGNhdGVnb3J5OiAnY3VzdG9tJyB9O1xuICAgICAgICAgICAgICAgICAgICByZXR1cm4gc2V0dGluZ3M7XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICBvblJlc3BvbnNlKHJlc3BvbnNlKSB7XG4gICAgICAgICAgICAgICAgICAgIHJldHVybiBTb3VuZEZpbGVzU2VsZWN0b3IuZm9ybWF0RHJvcGRvd25SZXN1bHRzV2l0aEljb25zKHJlc3BvbnNlLCB0cnVlKTtcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIG9uQ2hhbmdlKHZhbHVlKSB7XG4gICAgICAgICAgICAgICAgaWYgKCRpbnB1dC5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgICAgICRpbnB1dC52YWwodmFsdWUpO1xuICAgICAgICAgICAgICAgICAgICAvLyBUcmlnZ2VyIGNoYW5nZSBldmVudCBmb3IgYXVkaW8gcGxheWVyXG4gICAgICAgICAgICAgICAgICAgICRpbnB1dC50cmlnZ2VyKCdjaGFuZ2UnKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgaWYgKGNiT25DaGFuZ2UgIT09IG51bGwpIHtcbiAgICAgICAgICAgICAgICAgICAgY2JPbkNoYW5nZSh2YWx1ZSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGlnbm9yZUNhc2U6IHRydWUsXG4gICAgICAgICAgICBmdWxsVGV4dFNlYXJjaDogdHJ1ZSxcbiAgICAgICAgICAgIGZpbHRlclJlbW90ZURhdGE6IHRydWUsXG4gICAgICAgICAgICBzYXZlUmVtb3RlRGF0YTogZmFsc2UsXG4gICAgICAgICAgICBmb3JjZVNlbGVjdGlvbjogZmFsc2UsXG4gICAgICAgICAgICBoaWRlRGl2aWRlcnM6ICdlbXB0eScsXG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTZXQgaW5pdGlhbCB2YWx1ZSB3aXRoIEhUTUwgaWNvbiBmb3IgZHJvcGRvd25cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEIChlLmcuLCAnYXVkaW9fbWVzc2FnZV9pZCcpXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHZhbHVlIC0gT3B0aW9uIHZhbHVlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGh0bWxUZXh0IC0gSFRNTCB0ZXh0IHdpdGggaWNvbnNcbiAgICAgKi9cbiAgICBzZXRJbml0aWFsVmFsdWVXaXRoSWNvbihmaWVsZElkLCB2YWx1ZSwgaHRtbFRleHQpIHtcbiAgICAgICAgY29uc3QgZHJvcGRvd25TZWxlY3RvciA9IGAuJHtmaWVsZElkfS1zZWxlY3RgO1xuICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKGRyb3Bkb3duU2VsZWN0b3IpO1xuICAgICAgICBcbiAgICAgICAgaWYgKCRkcm9wZG93bi5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgIGNvbnNvbGUud2FybihgU291bmRGaWxlc1NlbGVjdG9yOiBEcm9wZG93biBlbGVtZW50IG5vdCBmb3VuZDogJHtkcm9wZG93blNlbGVjdG9yfWApO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3Qgc2FmZVRleHQgPSB3aW5kb3cuU2VjdXJpdHlVdGlscyA/IFxuICAgICAgICAgICAgd2luZG93LlNlY3VyaXR5VXRpbHMuc2FuaXRpemVGb3JEaXNwbGF5KGh0bWxUZXh0LCBmYWxzZSkgOiBcbiAgICAgICAgICAgIGh0bWxUZXh0O1xuICAgICAgICBcbiAgICAgICAgLy8gU2V0IHRoZSB2YWx1ZSB3aXRob3V0IGRpc3J1cHRpbmcgQVBJIGZ1bmN0aW9uYWxpdHlcbiAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKCdzZXQgdmFsdWUnLCB2YWx1ZSk7XG4gICAgICAgIFxuICAgICAgICAvLyBVcGRhdGUgdGhlIGRpc3BsYXkgdGV4dCB3aXRoIEhUTUwgY29udGVudFxuICAgICAgICAkZHJvcGRvd24uZmluZCgnLnRleHQnKS5yZW1vdmVDbGFzcygnZGVmYXVsdCcpLmh0bWwoc2FmZVRleHQpO1xuICAgICAgICBcbiAgICAgICAgLy8gU2V0IGhpZGRlbiBpbnB1dCB2YWx1ZSBhbmQgdHJpZ2dlciBjaGFuZ2UgZXZlbnRcbiAgICAgICAgY29uc3QgJGhpZGRlbklucHV0ID0gJChgaW5wdXRbbmFtZT1cIiR7ZmllbGRJZH1cIl1gKTtcbiAgICAgICAgaWYgKCRoaWRkZW5JbnB1dC5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAkaGlkZGVuSW5wdXQudmFsKHZhbHVlKS50cmlnZ2VyKCdjaGFuZ2UnKTtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBGb3JtYXQgZHJvcGRvd24gcmVzdWx0cyB3aXRoIEhUTUwgaWNvbnMgc3VwcG9ydFxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSByZXNwb25zZSAtIFRoZSByZXNwb25zZSBkYXRhXG4gICAgICogQHBhcmFtIHtib29sZWFufSBhZGRFbXB0eSAtIEluZGljYXRlcyBpZiBhbiBlbXB0eSBmaWVsZCBzaG91bGQgYmUgYWRkZWRcbiAgICAgKiBAcmV0dXJucyB7b2JqZWN0fSAtIFRoZSBmb3JtYXR0ZWQgcmVzcG9uc2VcbiAgICAgKi9cbiAgICBmb3JtYXREcm9wZG93blJlc3VsdHNXaXRoSWNvbnMocmVzcG9uc2UsIGFkZEVtcHR5KSB7XG4gICAgICAgIGNvbnN0IGZvcm1hdHRlZFJlc3BvbnNlID0ge1xuICAgICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgICByZXN1bHRzOiBbXSxcbiAgICAgICAgfTtcbiAgICAgICAgXG4gICAgICAgIGlmIChhZGRFbXB0eSkge1xuICAgICAgICAgICAgZm9ybWF0dGVkUmVzcG9uc2UucmVzdWx0cy5wdXNoKHtcbiAgICAgICAgICAgICAgICBuYW1lOiAnLScsXG4gICAgICAgICAgICAgICAgdmFsdWU6IC0xLFxuICAgICAgICAgICAgICAgIHRleHQ6ICctJ1xuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cblxuICAgICAgICBpZiAocmVzcG9uc2UgJiYgcmVzcG9uc2UucmVzdWx0KSB7XG4gICAgICAgICAgICBmb3JtYXR0ZWRSZXNwb25zZS5zdWNjZXNzID0gdHJ1ZTtcbiAgICAgICAgICAgICQuZWFjaChyZXNwb25zZS5kYXRhLCAoaW5kZXgsIGl0ZW0pID0+IHtcbiAgICAgICAgICAgICAgICAvLyBVc2Ugc3RyaWN0IHNhbml0aXphdGlvbiBmb3IgZHJvcGRvd24gb3B0aW9ucyBmcm9tIEFQSVxuICAgICAgICAgICAgICAgIGNvbnN0IHNhZmVOYW1lID0gd2luZG93LlNlY3VyaXR5VXRpbHMgPyBcbiAgICAgICAgICAgICAgICAgICAgd2luZG93LlNlY3VyaXR5VXRpbHMuc2FuaXRpemVGb3JEaXNwbGF5KGl0ZW0ubmFtZSwgdHJ1ZSkgOiBcbiAgICAgICAgICAgICAgICAgICAgaXRlbS5uYW1lO1xuICAgICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICBmb3JtYXR0ZWRSZXNwb25zZS5yZXN1bHRzLnB1c2goe1xuICAgICAgICAgICAgICAgICAgICBuYW1lOiBzYWZlTmFtZSxcbiAgICAgICAgICAgICAgICAgICAgdmFsdWU6IGl0ZW0udmFsdWUsXG4gICAgICAgICAgICAgICAgICAgIHRleHQ6IHNhZmVOYW1lXG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gZm9ybWF0dGVkUmVzcG9uc2U7XG4gICAgfSxcbn0iXSwibWFwcGluZ3MiOiI7O0FBQUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTs7QUFFQTs7QUFFQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBTUEsa0JBQWtCLEdBQUc7RUFFdkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtFQUNJQyw0QkFQdUIsV0FPdkJBLDRCQVB1QixHQU95QjtJQUFBLElBQW5CQyxVQUFtQix1RUFBTixJQUFNO0lBQzVDLE9BQU87TUFDSEMsV0FBVyxFQUFFO1FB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