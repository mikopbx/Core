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
          value: item.value
        });
      });
    }

    return formattedResponse;
  }
};
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9Tb3VuZEZpbGVzL3NvdW5kLWZpbGVzLXNlbGVjdG9yLmpzIl0sIm5hbWVzIjpbIlNvdW5kRmlsZXNTZWxlY3RvciIsImdldERyb3Bkb3duU2V0dGluZ3NXaXRoRW1wdHkiLCJjYk9uQ2hhbmdlIiwiYXBpU2V0dGluZ3MiLCJ1cmwiLCJTb3VuZEZpbGVzQVBJIiwiZW5kcG9pbnRzIiwiZ2V0Rm9yU2VsZWN0IiwibWV0aG9kIiwiYmVmb3JlU2VuZCIsInNldHRpbmdzIiwiZGF0YSIsImNhdGVnb3J5Iiwib25SZXNwb25zZSIsInJlc3BvbnNlIiwiZm9ybWF0RHJvcGRvd25SZXN1bHRzIiwib25DaGFuZ2UiLCJ2YWx1ZSIsInBhcnNlSW50IiwiJCIsImRyb3Bkb3duIiwiaWdub3JlQ2FzZSIsImZ1bGxUZXh0U2VhcmNoIiwiZmlsdGVyUmVtb3RlRGF0YSIsInNhdmVSZW1vdGVEYXRhIiwiZm9yY2VTZWxlY3Rpb24iLCJoaWRlRGl2aWRlcnMiLCJnZXREcm9wZG93blNldHRpbmdzV2l0aG91dEVtcHR5IiwiYWRkRW1wdHkiLCJmb3JtYXR0ZWRSZXNwb25zZSIsInN1Y2Nlc3MiLCJyZXN1bHRzIiwicHVzaCIsIm5hbWUiLCJyZXN1bHQiLCJlYWNoIiwiaW5kZXgiLCJpdGVtIiwiU2VjdXJpdHlVdGlscyIsInNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zIiwiaW5pdGlhbGl6ZSIsImRyb3Bkb3duU2VsZWN0b3IiLCJpbnB1dFNlbGVjdG9yIiwiJGRyb3Bkb3duIiwiJGlucHV0IiwibGVuZ3RoIiwiY29uc29sZSIsIndhcm4iLCJ2YWwiLCJpbml0aWFsaXplV2l0aEljb25zIiwiZmllbGRJZCIsImZvcm1hdERyb3Bkb3duUmVzdWx0c1dpdGhJY29ucyIsInRyaWdnZXIiLCJzZXRJbml0aWFsVmFsdWVXaXRoSWNvbiIsImh0bWxUZXh0Iiwic2FmZVRleHQiLCJ3aW5kb3ciLCJzYW5pdGl6ZUZvckRpc3BsYXkiLCJmaW5kIiwicmVtb3ZlQ2xhc3MiLCJodG1sIiwiJGhpZGRlbklucHV0IiwidGV4dCIsInNhZmVOYW1lIl0sIm1hcHBpbmdzIjoiOztBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUE7O0FBRUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQU1BLGtCQUFrQixHQUFHO0FBRXZCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDSUMsRUFBQUEsNEJBUHVCLDBDQU95QjtBQUFBLFFBQW5CQyxVQUFtQix1RUFBTixJQUFNO0FBQzVDLFdBQU87QUFDSEMsTUFBQUEsV0FBVyxFQUFFO0FBQ1RDLFFBQUFBLEdBQUcsRUFBRUMsYUFBYSxDQUFDQyxTQUFkLENBQXdCQyxZQURwQjtBQUVUQyxRQUFBQSxNQUFNLEVBQUUsS0FGQztBQUdUQyxRQUFBQSxVQUhTLHNCQUdFQyxRQUhGLEVBR1k7QUFDakJBLFVBQUFBLFFBQVEsQ0FBQ0MsSUFBVCxHQUFnQjtBQUFFQyxZQUFBQSxRQUFRLEVBQUU7QUFBWixXQUFoQjtBQUNBLGlCQUFPRixRQUFQO0FBQ0gsU0FOUTtBQU9URyxRQUFBQSxVQVBTLHNCQU9FQyxRQVBGLEVBT1k7QUFDakIsaUJBQU9kLGtCQUFrQixDQUFDZSxxQkFBbkIsQ0FBeUNELFFBQXpDLEVBQW1ELElBQW5ELENBQVA7QUFDSDtBQVRRLE9BRFY7QUFZSEUsTUFBQUEsUUFaRyxvQkFZTUMsS0FaTixFQVlhO0FBQ1osWUFBSUMsUUFBUSxDQUFDRCxLQUFELEVBQVEsRUFBUixDQUFSLEtBQXdCLENBQUMsQ0FBN0IsRUFBZ0NFLENBQUMsQ0FBQyxJQUFELENBQUQsQ0FBUUMsUUFBUixDQUFpQixPQUFqQjtBQUNoQyxZQUFJbEIsVUFBVSxLQUFLLElBQW5CLEVBQXlCQSxVQUFVLENBQUNlLEtBQUQsQ0FBVjtBQUM1QixPQWZFO0FBZ0JISSxNQUFBQSxVQUFVLEVBQUUsSUFoQlQ7QUFpQkhDLE1BQUFBLGNBQWMsRUFBRSxJQWpCYjtBQWtCSEMsTUFBQUEsZ0JBQWdCLEVBQUUsSUFsQmY7QUFtQkhDLE1BQUFBLGNBQWMsRUFBRSxLQW5CYjtBQW9CSEMsTUFBQUEsY0FBYyxFQUFFLEtBcEJiO0FBcUJIO0FBQ0FDLE1BQUFBLFlBQVksRUFBRTtBQXRCWCxLQUFQO0FBeUJILEdBakNzQjs7QUFtQ3ZCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDSUMsRUFBQUEsK0JBeEN1Qiw2Q0F3QzRCO0FBQUEsUUFBbkJ6QixVQUFtQix1RUFBTixJQUFNO0FBQy9DLFdBQU87QUFDSEMsTUFBQUEsV0FBVyxFQUFFO0FBQ1RDLFFBQUFBLEdBQUcsRUFBRUMsYUFBYSxDQUFDQyxTQUFkLENBQXdCQyxZQURwQjtBQUVUQyxRQUFBQSxNQUFNLEVBQUUsS0FGQztBQUdUQyxRQUFBQSxVQUhTLHNCQUdFQyxRQUhGLEVBR1k7QUFDakJBLFVBQUFBLFFBQVEsQ0FBQ0MsSUFBVCxHQUFnQjtBQUFFQyxZQUFBQSxRQUFRLEVBQUU7QUFBWixXQUFoQjtBQUNBLGlCQUFPRixRQUFQO0FBQ0gsU0FOUTtBQU9URyxRQUFBQSxVQVBTLHNCQU9FQyxRQVBGLEVBT1k7QUFDakIsaUJBQU9kLGtCQUFrQixDQUFDZSxxQkFBbkIsQ0FBeUNELFFBQXpDLEVBQW1ELEtBQW5ELENBQVA7QUFDSDtBQVRRLE9BRFY7QUFZSE8sTUFBQUEsVUFBVSxFQUFFLElBWlQ7QUFhSEMsTUFBQUEsY0FBYyxFQUFFLElBYmI7QUFjSEMsTUFBQUEsZ0JBQWdCLEVBQUUsSUFkZjtBQWVIQyxNQUFBQSxjQUFjLEVBQUUsS0FmYjtBQWdCSEMsTUFBQUEsY0FBYyxFQUFFLEtBaEJiO0FBaUJIO0FBQ0FDLE1BQUFBLFlBQVksRUFBRSxPQWxCWDtBQW1CSFYsTUFBQUEsUUFuQkcsb0JBbUJNQyxLQW5CTixFQW1CYTtBQUNaLFlBQUlmLFVBQVUsS0FBSyxJQUFuQixFQUF5QkEsVUFBVSxDQUFDZSxLQUFELENBQVY7QUFDNUI7QUFyQkUsS0FBUDtBQXVCSCxHQWhFc0I7O0FBbUV2QjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDSUYsRUFBQUEscUJBekV1QixpQ0F5RURELFFBekVDLEVBeUVTYyxRQXpFVCxFQXlFbUI7QUFDdEMsUUFBTUMsaUJBQWlCLEdBQUc7QUFDdEJDLE1BQUFBLE9BQU8sRUFBRSxLQURhO0FBRXRCQyxNQUFBQSxPQUFPLEVBQUU7QUFGYSxLQUExQjs7QUFJQSxRQUFJSCxRQUFKLEVBQWM7QUFDVkMsTUFBQUEsaUJBQWlCLENBQUNFLE9BQWxCLENBQTBCQyxJQUExQixDQUErQjtBQUMzQkMsUUFBQUEsSUFBSSxFQUFFLEdBRHFCO0FBRTNCaEIsUUFBQUEsS0FBSyxFQUFFLENBQUM7QUFGbUIsT0FBL0I7QUFJSDs7QUFFRCxRQUFJSCxRQUFRLElBQUlBLFFBQVEsQ0FBQ29CLE1BQXpCLEVBQWlDO0FBQzdCTCxNQUFBQSxpQkFBaUIsQ0FBQ0MsT0FBbEIsR0FBNEIsSUFBNUI7QUFDQVgsTUFBQUEsQ0FBQyxDQUFDZ0IsSUFBRixDQUFPckIsUUFBUSxDQUFDSCxJQUFoQixFQUFzQixVQUFDeUIsS0FBRCxFQUFRQyxJQUFSLEVBQWlCO0FBQ25DUixRQUFBQSxpQkFBaUIsQ0FBQ0UsT0FBbEIsQ0FBMEJDLElBQTFCLENBQStCO0FBQzNCQyxVQUFBQSxJQUFJLEVBQUVLLGFBQWEsQ0FBQ0MsNkJBQWQsQ0FBNENGLElBQUksQ0FBQ0osSUFBakQsQ0FEcUI7QUFFM0JoQixVQUFBQSxLQUFLLEVBQUVvQixJQUFJLENBQUNwQjtBQUZlLFNBQS9CO0FBSUgsT0FMRDtBQU1IOztBQUNELFdBQU9ZLGlCQUFQO0FBQ0gsR0EvRnNCOztBQWlHdkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0lXLEVBQUFBLFVBdkd1QixzQkF1R1pDLGdCQXZHWSxFQXVHTUMsYUF2R04sRUF1R3dDO0FBQUEsUUFBbkJ4QyxVQUFtQix1RUFBTixJQUFNO0FBQzNELFFBQU15QyxTQUFTLEdBQUd4QixDQUFDLENBQUNzQixnQkFBRCxDQUFuQjtBQUNBLFFBQU1HLE1BQU0sR0FBR3pCLENBQUMsQ0FBQ3VCLGFBQUQsQ0FBaEI7O0FBRUEsUUFBSUMsU0FBUyxDQUFDRSxNQUFWLEtBQXFCLENBQXpCLEVBQTRCO0FBQ3hCQyxNQUFBQSxPQUFPLENBQUNDLElBQVIsMkRBQWdFTixnQkFBaEU7QUFDQTtBQUNIOztBQUVERSxJQUFBQSxTQUFTLENBQUN2QixRQUFWLENBQW1CcEIsa0JBQWtCLENBQUNDLDRCQUFuQixDQUFnRCxVQUFDZ0IsS0FBRCxFQUFXO0FBQzFFLFVBQUkyQixNQUFNLENBQUNDLE1BQVAsR0FBZ0IsQ0FBcEIsRUFBdUI7QUFDbkJELFFBQUFBLE1BQU0sQ0FBQ0ksR0FBUCxDQUFXL0IsS0FBWDtBQUNIOztBQUNELFVBQUlmLFVBQVUsS0FBSyxJQUFuQixFQUF5QjtBQUNyQkEsUUFBQUEsVUFBVSxDQUFDZSxLQUFELENBQVY7QUFDSDtBQUNKLEtBUGtCLENBQW5CO0FBUUgsR0F4SHNCOztBQTBIdkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJZ0MsRUFBQUEsbUJBL0h1QiwrQkErSEhDLE9BL0hHLEVBK0h5QjtBQUFBLFFBQW5CaEQsVUFBbUIsdUVBQU4sSUFBTTtBQUM1QyxRQUFNdUMsZ0JBQWdCLGNBQU9TLE9BQVAsWUFBdEI7QUFDQSxRQUFNUixhQUFhLDBCQUFrQlEsT0FBbEIsUUFBbkI7QUFDQSxRQUFNUCxTQUFTLEdBQUd4QixDQUFDLENBQUNzQixnQkFBRCxDQUFuQjtBQUNBLFFBQU1HLE1BQU0sR0FBR3pCLENBQUMsQ0FBQ3VCLGFBQUQsQ0FBaEI7O0FBRUEsUUFBSUMsU0FBUyxDQUFDRSxNQUFWLEtBQXFCLENBQXpCLEVBQTRCO0FBQ3hCQyxNQUFBQSxPQUFPLENBQUNDLElBQVIsMkRBQWdFTixnQkFBaEU7QUFDQTtBQUNILEtBVDJDLENBVzVDOzs7QUFDQUUsSUFBQUEsU0FBUyxDQUFDdkIsUUFBVixDQUFtQjtBQUNmakIsTUFBQUEsV0FBVyxFQUFFO0FBQ1RDLFFBQUFBLEdBQUcsRUFBRUMsYUFBYSxDQUFDQyxTQUFkLENBQXdCQyxZQURwQjtBQUVUQyxRQUFBQSxNQUFNLEVBQUUsS0FGQztBQUdUQyxRQUFBQSxVQUhTLHNCQUdFQyxRQUhGLEVBR1k7QUFDakJBLFVBQUFBLFFBQVEsQ0FBQ0MsSUFBVCxHQUFnQjtBQUFFQyxZQUFBQSxRQUFRLEVBQUU7QUFBWixXQUFoQjtBQUNBLGlCQUFPRixRQUFQO0FBQ0gsU0FOUTtBQU9URyxRQUFBQSxVQVBTLHNCQU9FQyxRQVBGLEVBT1k7QUFDakIsaUJBQU9kLGtCQUFrQixDQUFDbUQsOEJBQW5CLENBQWtEckMsUUFBbEQsRUFBNEQsSUFBNUQsQ0FBUDtBQUNIO0FBVFEsT0FERTtBQVlmRSxNQUFBQSxRQVplLG9CQVlOQyxLQVpNLEVBWUM7QUFDWixZQUFJMkIsTUFBTSxDQUFDQyxNQUFQLEdBQWdCLENBQXBCLEVBQXVCO0FBQ25CRCxVQUFBQSxNQUFNLENBQUNJLEdBQVAsQ0FBVy9CLEtBQVgsRUFEbUIsQ0FFbkI7O0FBQ0EyQixVQUFBQSxNQUFNLENBQUNRLE9BQVAsQ0FBZSxRQUFmO0FBQ0g7O0FBQ0QsWUFBSWxELFVBQVUsS0FBSyxJQUFuQixFQUF5QjtBQUNyQkEsVUFBQUEsVUFBVSxDQUFDZSxLQUFELENBQVY7QUFDSDtBQUNKLE9BckJjO0FBc0JmSSxNQUFBQSxVQUFVLEVBQUUsSUF0Qkc7QUF1QmZDLE1BQUFBLGNBQWMsRUFBRSxJQXZCRDtBQXdCZkMsTUFBQUEsZ0JBQWdCLEVBQUUsSUF4Qkg7QUF5QmZDLE1BQUFBLGNBQWMsRUFBRSxLQXpCRDtBQTBCZkMsTUFBQUEsY0FBYyxFQUFFLEtBMUJEO0FBMkJmQyxNQUFBQSxZQUFZLEVBQUU7QUEzQkMsS0FBbkI7QUE2QkgsR0F4S3NCOztBQTBLdkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0kyQixFQUFBQSx1QkFoTHVCLG1DQWdMQ0gsT0FoTEQsRUFnTFVqQyxLQWhMVixFQWdMaUJxQyxRQWhMakIsRUFnTDJCO0FBQzlDLFFBQU1iLGdCQUFnQixjQUFPUyxPQUFQLFlBQXRCO0FBQ0EsUUFBTVAsU0FBUyxHQUFHeEIsQ0FBQyxDQUFDc0IsZ0JBQUQsQ0FBbkI7O0FBRUEsUUFBSUUsU0FBUyxDQUFDRSxNQUFWLEtBQXFCLENBQXpCLEVBQTRCO0FBQ3hCQyxNQUFBQSxPQUFPLENBQUNDLElBQVIsMkRBQWdFTixnQkFBaEU7QUFDQTtBQUNIOztBQUVELFFBQU1jLFFBQVEsR0FBR0MsTUFBTSxDQUFDbEIsYUFBUCxHQUNia0IsTUFBTSxDQUFDbEIsYUFBUCxDQUFxQm1CLGtCQUFyQixDQUF3Q0gsUUFBeEMsRUFBa0QsS0FBbEQsQ0FEYSxHQUViQSxRQUZKLENBVDhDLENBYTlDOztBQUNBWCxJQUFBQSxTQUFTLENBQUN2QixRQUFWLENBQW1CLFdBQW5CLEVBQWdDSCxLQUFoQyxFQWQ4QyxDQWdCOUM7O0FBQ0EwQixJQUFBQSxTQUFTLENBQUNlLElBQVYsQ0FBZSxPQUFmLEVBQXdCQyxXQUF4QixDQUFvQyxTQUFwQyxFQUErQ0MsSUFBL0MsQ0FBb0RMLFFBQXBELEVBakI4QyxDQW1COUM7O0FBQ0EsUUFBTU0sWUFBWSxHQUFHMUMsQ0FBQyx3QkFBZ0IrQixPQUFoQixTQUF0Qjs7QUFDQSxRQUFJVyxZQUFZLENBQUNoQixNQUFiLEdBQXNCLENBQTFCLEVBQTZCO0FBQ3pCZ0IsTUFBQUEsWUFBWSxDQUFDYixHQUFiLENBQWlCL0IsS0FBakIsRUFBd0JtQyxPQUF4QixDQUFnQyxRQUFoQztBQUNIO0FBQ0osR0F4TXNCOztBQTBNdkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0lELEVBQUFBLDhCQWhOdUIsMENBZ05RckMsUUFoTlIsRUFnTmtCYyxRQWhObEIsRUFnTjRCO0FBQy9DLFFBQU1DLGlCQUFpQixHQUFHO0FBQ3RCQyxNQUFBQSxPQUFPLEVBQUUsS0FEYTtBQUV0QkMsTUFBQUEsT0FBTyxFQUFFO0FBRmEsS0FBMUI7O0FBS0EsUUFBSUgsUUFBSixFQUFjO0FBQ1ZDLE1BQUFBLGlCQUFpQixDQUFDRSxPQUFsQixDQUEwQkMsSUFBMUIsQ0FBK0I7QUFDM0JDLFFBQUFBLElBQUksRUFBRSxHQURxQjtBQUUzQmhCLFFBQUFBLEtBQUssRUFBRSxDQUFDLENBRm1CO0FBRzNCNkMsUUFBQUEsSUFBSSxFQUFFO0FBSHFCLE9BQS9CO0FBS0g7O0FBRUQsUUFBSWhELFFBQVEsSUFBSUEsUUFBUSxDQUFDb0IsTUFBekIsRUFBaUM7QUFDN0JMLE1BQUFBLGlCQUFpQixDQUFDQyxPQUFsQixHQUE0QixJQUE1QjtBQUNBWCxNQUFBQSxDQUFDLENBQUNnQixJQUFGLENBQU9yQixRQUFRLENBQUNILElBQWhCLEVBQXNCLFVBQUN5QixLQUFELEVBQVFDLElBQVIsRUFBaUI7QUFDbkM7QUFDQSxZQUFNMEIsUUFBUSxHQUFHUCxNQUFNLENBQUNsQixhQUFQLEdBQ2JrQixNQUFNLENBQUNsQixhQUFQLENBQXFCbUIsa0JBQXJCLENBQXdDcEIsSUFBSSxDQUFDSixJQUE3QyxFQUFtRCxJQUFuRCxDQURhLEdBRWJJLElBQUksQ0FBQ0osSUFGVDtBQUlBSixRQUFBQSxpQkFBaUIsQ0FBQ0UsT0FBbEIsQ0FBMEJDLElBQTFCLENBQStCO0FBQzNCQyxVQUFBQSxJQUFJLEVBQUU4QixRQURxQjtBQUUzQjlDLFVBQUFBLEtBQUssRUFBRW9CLElBQUksQ0FBQ3BCO0FBRmUsU0FBL0I7QUFJSCxPQVZEO0FBV0g7O0FBQ0QsV0FBT1ksaUJBQVA7QUFDSDtBQTdPc0IsQ0FBM0IiLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyMSBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgZ2xvYmFsUm9vdFVybCwgc2Vzc2lvblN0b3JhZ2UsIFNvdW5kRmlsZXNBUEkgKi9cblxuLyoqXG4gKiBSZXByZXNlbnRzIGEgc291bmQgZmlsZXMgc2VsZWN0b3IuXG4gKlxuICogQG1vZHVsZSBTb3VuZEZpbGVzU2VsZWN0b3JcbiAqL1xuY29uc3QgU291bmRGaWxlc1NlbGVjdG9yID0ge1xuXG4gICAgLyoqXG4gICAgICogUmV0cmlldmVzIHRoZSBkcm9wZG93biBzZXR0aW5ncyB3aXRoIGFuIGVtcHR5IGZpZWxkIGZvciBzb3VuZCBmaWxlcy5cbiAgICAgKiBAcGFyYW0ge2Z1bmN0aW9ufSBjYk9uQ2hhbmdlIC0gVGhlIG9uY2hhbmdlIGNhbGxiYWNrIGZ1bmN0aW9uLlxuICAgICAqIEByZXR1cm5zIHtvYmplY3R9IC0gVGhlIGRyb3Bkb3duIHNldHRpbmdzLlxuICAgICAqL1xuICAgIGdldERyb3Bkb3duU2V0dGluZ3NXaXRoRW1wdHkoY2JPbkNoYW5nZSA9IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGFwaVNldHRpbmdzOiB7XG4gICAgICAgICAgICAgICAgdXJsOiBTb3VuZEZpbGVzQVBJLmVuZHBvaW50cy5nZXRGb3JTZWxlY3QsXG4gICAgICAgICAgICAgICAgbWV0aG9kOiAnR0VUJyxcbiAgICAgICAgICAgICAgICBiZWZvcmVTZW5kKHNldHRpbmdzKSB7XG4gICAgICAgICAgICAgICAgICAgIHNldHRpbmdzLmRhdGEgPSB7IGNhdGVnb3J5OiAnY3VzdG9tJyB9O1xuICAgICAgICAgICAgICAgICAgICByZXR1cm4gc2V0dGluZ3M7XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICBvblJlc3BvbnNlKHJlc3BvbnNlKSB7XG4gICAgICAgICAgICAgICAgICAgIHJldHVybiBTb3VuZEZpbGVzU2VsZWN0b3IuZm9ybWF0RHJvcGRvd25SZXN1bHRzKHJlc3BvbnNlLCB0cnVlKTtcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIG9uQ2hhbmdlKHZhbHVlKSB7XG4gICAgICAgICAgICAgICAgaWYgKHBhcnNlSW50KHZhbHVlLCAxMCkgPT09IC0xKSAkKHRoaXMpLmRyb3Bkb3duKCdjbGVhcicpO1xuICAgICAgICAgICAgICAgIGlmIChjYk9uQ2hhbmdlICE9PSBudWxsKSBjYk9uQ2hhbmdlKHZhbHVlKTtcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBpZ25vcmVDYXNlOiB0cnVlLFxuICAgICAgICAgICAgZnVsbFRleHRTZWFyY2g6IHRydWUsXG4gICAgICAgICAgICBmaWx0ZXJSZW1vdGVEYXRhOiB0cnVlLFxuICAgICAgICAgICAgc2F2ZVJlbW90ZURhdGE6IGZhbHNlLFxuICAgICAgICAgICAgZm9yY2VTZWxlY3Rpb246IGZhbHNlLFxuICAgICAgICAgICAgLy8gZGlyZWN0aW9uOiAnZG93bndhcmQnLFxuICAgICAgICAgICAgaGlkZURpdmlkZXJzOiAnZW1wdHknLFxuXG4gICAgICAgIH07XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFJldHJpZXZlcyB0aGUgZHJvcGRvd24gc2V0dGluZ3Mgd2l0aG91dCBhbiBlbXB0eSBmaWVsZCBmb3Igc291bmQgZmlsZXMuXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbn0gY2JPbkNoYW5nZSAtIFRoZSBvbmNoYW5nZSBjYWxsYmFjayBmdW5jdGlvbi5cbiAgICAgKiBAcmV0dXJucyB7b2JqZWN0fSAtIFRoZSBkcm9wZG93biBzZXR0aW5ncy5cbiAgICAgKi9cbiAgICBnZXREcm9wZG93blNldHRpbmdzV2l0aG91dEVtcHR5KGNiT25DaGFuZ2UgPSBudWxsKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICBhcGlTZXR0aW5nczoge1xuICAgICAgICAgICAgICAgIHVybDogU291bmRGaWxlc0FQSS5lbmRwb2ludHMuZ2V0Rm9yU2VsZWN0LFxuICAgICAgICAgICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgICAgICAgICAgYmVmb3JlU2VuZChzZXR0aW5ncykge1xuICAgICAgICAgICAgICAgICAgICBzZXR0aW5ncy5kYXRhID0geyBjYXRlZ29yeTogJ2N1c3RvbScgfTtcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHNldHRpbmdzO1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAgb25SZXNwb25zZShyZXNwb25zZSkge1xuICAgICAgICAgICAgICAgICAgICByZXR1cm4gU291bmRGaWxlc1NlbGVjdG9yLmZvcm1hdERyb3Bkb3duUmVzdWx0cyhyZXNwb25zZSwgZmFsc2UpO1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgaWdub3JlQ2FzZTogdHJ1ZSxcbiAgICAgICAgICAgIGZ1bGxUZXh0U2VhcmNoOiB0cnVlLFxuICAgICAgICAgICAgZmlsdGVyUmVtb3RlRGF0YTogdHJ1ZSxcbiAgICAgICAgICAgIHNhdmVSZW1vdGVEYXRhOiBmYWxzZSxcbiAgICAgICAgICAgIGZvcmNlU2VsZWN0aW9uOiBmYWxzZSxcbiAgICAgICAgICAgIC8vIGRpcmVjdGlvbjogJ2Rvd253YXJkJyxcbiAgICAgICAgICAgIGhpZGVEaXZpZGVyczogJ2VtcHR5JyxcbiAgICAgICAgICAgIG9uQ2hhbmdlKHZhbHVlKSB7XG4gICAgICAgICAgICAgICAgaWYgKGNiT25DaGFuZ2UgIT09IG51bGwpIGNiT25DaGFuZ2UodmFsdWUpO1xuICAgICAgICAgICAgfSxcbiAgICAgICAgfTtcbiAgICB9LFxuXG4gICAgXG4gICAgLyoqXG4gICAgICogRm9ybWF0cyB0aGUgZHJvcGRvd24gbWVudSBzdHJ1Y3R1cmUuXG4gICAgICogQHBhcmFtIHtvYmplY3R9IHJlc3BvbnNlIC0gVGhlIHJlc3BvbnNlIGRhdGEuXG4gICAgICogQHBhcmFtIHtib29sZWFufSBhZGRFbXB0eSAtIEluZGljYXRlcyBpZiBhbiBlbXB0eSBmaWVsZCBzaG91bGQgYmUgYWRkZWQgdG8gdGhlIHJlc3VsdHMuXG4gICAgICogQHJldHVybnMge29iamVjdH0gLSBUaGUgZm9ybWF0dGVkIHJlc3BvbnNlLlxuICAgICAqL1xuICAgIGZvcm1hdERyb3Bkb3duUmVzdWx0cyhyZXNwb25zZSwgYWRkRW1wdHkpIHtcbiAgICAgICAgY29uc3QgZm9ybWF0dGVkUmVzcG9uc2UgPSB7XG4gICAgICAgICAgICBzdWNjZXNzOiBmYWxzZSxcbiAgICAgICAgICAgIHJlc3VsdHM6IFtdLFxuICAgICAgICB9O1xuICAgICAgICBpZiAoYWRkRW1wdHkpIHtcbiAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMucHVzaCh7XG4gICAgICAgICAgICAgICAgbmFtZTogJy0nLFxuICAgICAgICAgICAgICAgIHZhbHVlOiAtMVxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cblxuICAgICAgICBpZiAocmVzcG9uc2UgJiYgcmVzcG9uc2UucmVzdWx0KSB7XG4gICAgICAgICAgICBmb3JtYXR0ZWRSZXNwb25zZS5zdWNjZXNzID0gdHJ1ZTtcbiAgICAgICAgICAgICQuZWFjaChyZXNwb25zZS5kYXRhLCAoaW5kZXgsIGl0ZW0pID0+IHtcbiAgICAgICAgICAgICAgICBmb3JtYXR0ZWRSZXNwb25zZS5yZXN1bHRzLnB1c2goe1xuICAgICAgICAgICAgICAgICAgICBuYW1lOiBTZWN1cml0eVV0aWxzLnNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKGl0ZW0ubmFtZSksXG4gICAgICAgICAgICAgICAgICAgIHZhbHVlOiBpdGVtLnZhbHVlXG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gZm9ybWF0dGVkUmVzcG9uc2U7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgYSBzb3VuZCBmaWxlIGRyb3Bkb3duIHNlbGVjdG9yLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBkcm9wZG93blNlbGVjdG9yIC0gQ1NTIHNlbGVjdG9yIGZvciB0aGUgZHJvcGRvd24gZWxlbWVudC5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gaW5wdXRTZWxlY3RvciAtIENTUyBzZWxlY3RvciBmb3IgdGhlIGhpZGRlbiBpbnB1dCBlbGVtZW50LlxuICAgICAqIEBwYXJhbSB7ZnVuY3Rpb259IGNiT25DaGFuZ2UgLSBPcHRpb25hbCBvbmNoYW5nZSBjYWxsYmFjayBmdW5jdGlvbi5cbiAgICAgKi9cbiAgICBpbml0aWFsaXplKGRyb3Bkb3duU2VsZWN0b3IsIGlucHV0U2VsZWN0b3IsIGNiT25DaGFuZ2UgPSBudWxsKSB7XG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoZHJvcGRvd25TZWxlY3Rvcik7XG4gICAgICAgIGNvbnN0ICRpbnB1dCA9ICQoaW5wdXRTZWxlY3Rvcik7XG5cbiAgICAgICAgaWYgKCRkcm9wZG93bi5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgIGNvbnNvbGUud2FybihgU291bmRGaWxlc1NlbGVjdG9yOiBEcm9wZG93biBlbGVtZW50IG5vdCBmb3VuZDogJHtkcm9wZG93blNlbGVjdG9yfWApO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKFNvdW5kRmlsZXNTZWxlY3Rvci5nZXREcm9wZG93blNldHRpbmdzV2l0aEVtcHR5KCh2YWx1ZSkgPT4ge1xuICAgICAgICAgICAgaWYgKCRpbnB1dC5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgJGlucHV0LnZhbCh2YWx1ZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBpZiAoY2JPbkNoYW5nZSAhPT0gbnVsbCkge1xuICAgICAgICAgICAgICAgIGNiT25DaGFuZ2UodmFsdWUpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgc291bmQgZmlsZSBkcm9wZG93biB3aXRoIEhUTUwgaWNvbnMgc3VwcG9ydCAobmV3IG1ldGhvZClcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gZmllbGRJZCAtIEZpZWxkIElEIChlLmcuLCAnYXVkaW9fbWVzc2FnZV9pZCcpXG4gICAgICogQHBhcmFtIHtmdW5jdGlvbn0gY2JPbkNoYW5nZSAtIE9wdGlvbmFsIG9uY2hhbmdlIGNhbGxiYWNrIGZ1bmN0aW9uXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVdpdGhJY29ucyhmaWVsZElkLCBjYk9uQ2hhbmdlID0gbnVsbCkge1xuICAgICAgICBjb25zdCBkcm9wZG93blNlbGVjdG9yID0gYC4ke2ZpZWxkSWR9LXNlbGVjdGA7XG4gICAgICAgIGNvbnN0IGlucHV0U2VsZWN0b3IgPSBgaW5wdXRbbmFtZT1cIiR7ZmllbGRJZH1cIl1gO1xuICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKGRyb3Bkb3duU2VsZWN0b3IpO1xuICAgICAgICBjb25zdCAkaW5wdXQgPSAkKGlucHV0U2VsZWN0b3IpO1xuXG4gICAgICAgIGlmICgkZHJvcGRvd24ubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICBjb25zb2xlLndhcm4oYFNvdW5kRmlsZXNTZWxlY3RvcjogRHJvcGRvd24gZWxlbWVudCBub3QgZm91bmQ6ICR7ZHJvcGRvd25TZWxlY3Rvcn1gKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEluaXRpYWxpemUgZHJvcGRvd24gd2l0aCBBUEkgbG9hZGluZyBhbmQgSFRNTCBzdXBwb3J0XG4gICAgICAgICRkcm9wZG93bi5kcm9wZG93bih7XG4gICAgICAgICAgICBhcGlTZXR0aW5nczoge1xuICAgICAgICAgICAgICAgIHVybDogU291bmRGaWxlc0FQSS5lbmRwb2ludHMuZ2V0Rm9yU2VsZWN0LFxuICAgICAgICAgICAgICAgIG1ldGhvZDogJ0dFVCcsXG4gICAgICAgICAgICAgICAgYmVmb3JlU2VuZChzZXR0aW5ncykge1xuICAgICAgICAgICAgICAgICAgICBzZXR0aW5ncy5kYXRhID0geyBjYXRlZ29yeTogJ2N1c3RvbScgfTtcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHNldHRpbmdzO1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAgb25SZXNwb25zZShyZXNwb25zZSkge1xuICAgICAgICAgICAgICAgICAgICByZXR1cm4gU291bmRGaWxlc1NlbGVjdG9yLmZvcm1hdERyb3Bkb3duUmVzdWx0c1dpdGhJY29ucyhyZXNwb25zZSwgdHJ1ZSk7XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBvbkNoYW5nZSh2YWx1ZSkge1xuICAgICAgICAgICAgICAgIGlmICgkaW5wdXQubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgICAgICAgICAkaW5wdXQudmFsKHZhbHVlKTtcbiAgICAgICAgICAgICAgICAgICAgLy8gVHJpZ2dlciBjaGFuZ2UgZXZlbnQgZm9yIGF1ZGlvIHBsYXllclxuICAgICAgICAgICAgICAgICAgICAkaW5wdXQudHJpZ2dlcignY2hhbmdlJyk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIGlmIChjYk9uQ2hhbmdlICE9PSBudWxsKSB7XG4gICAgICAgICAgICAgICAgICAgIGNiT25DaGFuZ2UodmFsdWUpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBpZ25vcmVDYXNlOiB0cnVlLFxuICAgICAgICAgICAgZnVsbFRleHRTZWFyY2g6IHRydWUsXG4gICAgICAgICAgICBmaWx0ZXJSZW1vdGVEYXRhOiB0cnVlLFxuICAgICAgICAgICAgc2F2ZVJlbW90ZURhdGE6IGZhbHNlLFxuICAgICAgICAgICAgZm9yY2VTZWxlY3Rpb246IGZhbHNlLFxuICAgICAgICAgICAgaGlkZURpdmlkZXJzOiAnZW1wdHknLFxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogU2V0IGluaXRpYWwgdmFsdWUgd2l0aCBIVE1MIGljb24gZm9yIGRyb3Bkb3duXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGZpZWxkSWQgLSBGaWVsZCBJRCAoZS5nLiwgJ2F1ZGlvX21lc3NhZ2VfaWQnKVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB2YWx1ZSAtIE9wdGlvbiB2YWx1ZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBodG1sVGV4dCAtIEhUTUwgdGV4dCB3aXRoIGljb25zXG4gICAgICovXG4gICAgc2V0SW5pdGlhbFZhbHVlV2l0aEljb24oZmllbGRJZCwgdmFsdWUsIGh0bWxUZXh0KSB7XG4gICAgICAgIGNvbnN0IGRyb3Bkb3duU2VsZWN0b3IgPSBgLiR7ZmllbGRJZH0tc2VsZWN0YDtcbiAgICAgICAgY29uc3QgJGRyb3Bkb3duID0gJChkcm9wZG93blNlbGVjdG9yKTtcbiAgICAgICAgXG4gICAgICAgIGlmICgkZHJvcGRvd24ubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICBjb25zb2xlLndhcm4oYFNvdW5kRmlsZXNTZWxlY3RvcjogRHJvcGRvd24gZWxlbWVudCBub3QgZm91bmQ6ICR7ZHJvcGRvd25TZWxlY3Rvcn1gKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIGNvbnN0IHNhZmVUZXh0ID0gd2luZG93LlNlY3VyaXR5VXRpbHMgPyBcbiAgICAgICAgICAgIHdpbmRvdy5TZWN1cml0eVV0aWxzLnNhbml0aXplRm9yRGlzcGxheShodG1sVGV4dCwgZmFsc2UpIDogXG4gICAgICAgICAgICBodG1sVGV4dDtcbiAgICAgICAgXG4gICAgICAgIC8vIFNldCB0aGUgdmFsdWUgd2l0aG91dCBkaXNydXB0aW5nIEFQSSBmdW5jdGlvbmFsaXR5XG4gICAgICAgICRkcm9wZG93bi5kcm9wZG93bignc2V0IHZhbHVlJywgdmFsdWUpO1xuICAgICAgICBcbiAgICAgICAgLy8gVXBkYXRlIHRoZSBkaXNwbGF5IHRleHQgd2l0aCBIVE1MIGNvbnRlbnRcbiAgICAgICAgJGRyb3Bkb3duLmZpbmQoJy50ZXh0JykucmVtb3ZlQ2xhc3MoJ2RlZmF1bHQnKS5odG1sKHNhZmVUZXh0KTtcbiAgICAgICAgXG4gICAgICAgIC8vIFNldCBoaWRkZW4gaW5wdXQgdmFsdWUgYW5kIHRyaWdnZXIgY2hhbmdlIGV2ZW50XG4gICAgICAgIGNvbnN0ICRoaWRkZW5JbnB1dCA9ICQoYGlucHV0W25hbWU9XCIke2ZpZWxkSWR9XCJdYCk7XG4gICAgICAgIGlmICgkaGlkZGVuSW5wdXQubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgJGhpZGRlbklucHV0LnZhbCh2YWx1ZSkudHJpZ2dlcignY2hhbmdlJyk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRm9ybWF0IGRyb3Bkb3duIHJlc3VsdHMgd2l0aCBIVE1MIGljb25zIHN1cHBvcnRcbiAgICAgKiBAcGFyYW0ge29iamVjdH0gcmVzcG9uc2UgLSBUaGUgcmVzcG9uc2UgZGF0YVxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gYWRkRW1wdHkgLSBJbmRpY2F0ZXMgaWYgYW4gZW1wdHkgZmllbGQgc2hvdWxkIGJlIGFkZGVkXG4gICAgICogQHJldHVybnMge29iamVjdH0gLSBUaGUgZm9ybWF0dGVkIHJlc3BvbnNlXG4gICAgICovXG4gICAgZm9ybWF0RHJvcGRvd25SZXN1bHRzV2l0aEljb25zKHJlc3BvbnNlLCBhZGRFbXB0eSkge1xuICAgICAgICBjb25zdCBmb3JtYXR0ZWRSZXNwb25zZSA9IHtcbiAgICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgICAgcmVzdWx0czogW10sXG4gICAgICAgIH07XG4gICAgICAgIFxuICAgICAgICBpZiAoYWRkRW1wdHkpIHtcbiAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMucHVzaCh7XG4gICAgICAgICAgICAgICAgbmFtZTogJy0nLFxuICAgICAgICAgICAgICAgIHZhbHVlOiAtMSxcbiAgICAgICAgICAgICAgICB0ZXh0OiAnLSdcbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLnJlc3VsdCkge1xuICAgICAgICAgICAgZm9ybWF0dGVkUmVzcG9uc2Uuc3VjY2VzcyA9IHRydWU7XG4gICAgICAgICAgICAkLmVhY2gocmVzcG9uc2UuZGF0YSwgKGluZGV4LCBpdGVtKSA9PiB7XG4gICAgICAgICAgICAgICAgLy8gVXNlIHN0cmljdCBzYW5pdGl6YXRpb24gZm9yIGRyb3Bkb3duIG9wdGlvbnMgZnJvbSBBUElcbiAgICAgICAgICAgICAgICBjb25zdCBzYWZlTmFtZSA9IHdpbmRvdy5TZWN1cml0eVV0aWxzID8gXG4gICAgICAgICAgICAgICAgICAgIHdpbmRvdy5TZWN1cml0eVV0aWxzLnNhbml0aXplRm9yRGlzcGxheShpdGVtLm5hbWUsIHRydWUpIDogXG4gICAgICAgICAgICAgICAgICAgIGl0ZW0ubmFtZTtcbiAgICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgZm9ybWF0dGVkUmVzcG9uc2UucmVzdWx0cy5wdXNoKHtcbiAgICAgICAgICAgICAgICAgICAgbmFtZTogc2FmZU5hbWUsXG4gICAgICAgICAgICAgICAgICAgIHZhbHVlOiBpdGVtLnZhbHVlXG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gZm9ybWF0dGVkUmVzcG9uc2U7XG4gICAgfSxcbn0iXX0=