"use strict";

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

/* global $, UserMessage, globalTranslate */

/**
 * SemanticUIDropdownComponent - Simplified dropdown component (V3.0)
 * 
 * Lightweight wrapper around native Fomantic UI dropdown with API support.
 * No complex state management - uses native Fomantic UI apiSettings.
 * 
 * Usage:
 * SemanticUIDropdownComponent.init('#my-dropdown', {
 *     apiUrl: '/api/extensions/getForSelect',
 *     onChange: (value) => { // handle selection
 *     }
 * });
 */
var SemanticUIDropdownComponent = {
  /**
   * Initialize dropdown with native Fomantic UI (SIMPLIFIED)
   * @param {string|jQuery} selector - Dropdown selector
   * @param {object} config - Configuration options
   * @returns {jQuery|null} Initialized dropdown element
   */
  init: function init(selector) {
    var config = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {};
    var $dropdown = $(selector);

    if (!$dropdown.length) {
      console.error("Dropdown not found: ".concat(selector));
      return null;
    } // Build native Fomantic UI settings


    var settings = {
      onChange: config.onChange || function () {},
      onShow: config.onShow || function () {}
    }; // Add API settings if provided

    if (config.apiUrl) {
      settings.apiSettings = {
        url: config.apiUrl,
        cache: config.cache || false,
        // Fresh data by default
        onResponse: config.onResponse || function (response) {
          // Default response processing for MikoPBX API format
          if ((response.result || response.success) && response.data && Array.isArray(response.data)) {
            return {
              success: true,
              results: response.data.map(function (item) {
                return {
                  value: item.value,
                  name: SecurityUtils.sanitizeObjectRepresentations(item.represent || item.name || item.text)
                };
              })
            };
          } // Return error format if API failed


          return {
            success: false,
            results: []
          };
        }
      };
    } // Initialize native Fomantic UI dropdown


    $dropdown.dropdown(settings);
    return $dropdown;
  },

  /**
   * Simple helper methods (native Fomantic UI wrappers)
   */
  setValue: function setValue(selector, value) {
    $(selector).dropdown('set selected', value);
  },
  getValue: function getValue(selector) {
    return $(selector).dropdown('get value');
  },
  clear: function clear(selector) {
    $(selector).dropdown('clear');
  },
  refresh: function refresh(selector) {
    $(selector).dropdown('refresh');
  }
}; // Export for use in other modules

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SemanticUIDropdownComponent;
}
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9Gb3JtRWxlbWVudHMvc2VtYW50aWMtdWktZHJvcGRvd24uanMiXSwibmFtZXMiOlsiU2VtYW50aWNVSURyb3Bkb3duQ29tcG9uZW50IiwiaW5pdCIsInNlbGVjdG9yIiwiY29uZmlnIiwiJGRyb3Bkb3duIiwiJCIsImxlbmd0aCIsImNvbnNvbGUiLCJlcnJvciIsInNldHRpbmdzIiwib25DaGFuZ2UiLCJvblNob3ciLCJhcGlVcmwiLCJhcGlTZXR0aW5ncyIsInVybCIsImNhY2hlIiwib25SZXNwb25zZSIsInJlc3BvbnNlIiwicmVzdWx0Iiwic3VjY2VzcyIsImRhdGEiLCJBcnJheSIsImlzQXJyYXkiLCJyZXN1bHRzIiwibWFwIiwiaXRlbSIsInZhbHVlIiwibmFtZSIsIlNlY3VyaXR5VXRpbHMiLCJzYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyIsInJlcHJlc2VudCIsInRleHQiLCJkcm9wZG93biIsInNldFZhbHVlIiwiZ2V0VmFsdWUiLCJjbGVhciIsInJlZnJlc2giLCJtb2R1bGUiLCJleHBvcnRzIl0sIm1hcHBpbmdzIjoiOztBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUE7O0FBRUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFNQSwyQkFBMkIsR0FBRztBQUVoQztBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDSUMsRUFBQUEsSUFSZ0MsZ0JBUTNCQyxRQVIyQixFQVFKO0FBQUEsUUFBYkMsTUFBYSx1RUFBSixFQUFJO0FBQ3hCLFFBQU1DLFNBQVMsR0FBR0MsQ0FBQyxDQUFDSCxRQUFELENBQW5COztBQUNBLFFBQUksQ0FBQ0UsU0FBUyxDQUFDRSxNQUFmLEVBQXVCO0FBQ25CQyxNQUFBQSxPQUFPLENBQUNDLEtBQVIsK0JBQXFDTixRQUFyQztBQUNBLGFBQU8sSUFBUDtBQUNILEtBTHVCLENBT3hCOzs7QUFDQSxRQUFNTyxRQUFRLEdBQUc7QUFDYkMsTUFBQUEsUUFBUSxFQUFFUCxNQUFNLENBQUNPLFFBQVAsSUFBbUIsWUFBVyxDQUFFLENBRDdCO0FBRWJDLE1BQUFBLE1BQU0sRUFBRVIsTUFBTSxDQUFDUSxNQUFQLElBQWlCLFlBQVcsQ0FBRTtBQUZ6QixLQUFqQixDQVJ3QixDQWF4Qjs7QUFDQSxRQUFJUixNQUFNLENBQUNTLE1BQVgsRUFBbUI7QUFDZkgsTUFBQUEsUUFBUSxDQUFDSSxXQUFULEdBQXVCO0FBQ25CQyxRQUFBQSxHQUFHLEVBQUVYLE1BQU0sQ0FBQ1MsTUFETztBQUVuQkcsUUFBQUEsS0FBSyxFQUFFWixNQUFNLENBQUNZLEtBQVAsSUFBZ0IsS0FGSjtBQUVZO0FBQy9CQyxRQUFBQSxVQUFVLEVBQUViLE1BQU0sQ0FBQ2EsVUFBUCxJQUFxQixVQUFTQyxRQUFULEVBQW1CO0FBQ2hEO0FBQ0EsY0FBSSxDQUFDQSxRQUFRLENBQUNDLE1BQVQsSUFBbUJELFFBQVEsQ0FBQ0UsT0FBN0IsS0FBeUNGLFFBQVEsQ0FBQ0csSUFBbEQsSUFBMERDLEtBQUssQ0FBQ0MsT0FBTixDQUFjTCxRQUFRLENBQUNHLElBQXZCLENBQTlELEVBQTRGO0FBQ3hGLG1CQUFPO0FBQ0hELGNBQUFBLE9BQU8sRUFBRSxJQUROO0FBRUhJLGNBQUFBLE9BQU8sRUFBRU4sUUFBUSxDQUFDRyxJQUFULENBQWNJLEdBQWQsQ0FBa0IsVUFBQUMsSUFBSTtBQUFBLHVCQUFLO0FBQ2hDQyxrQkFBQUEsS0FBSyxFQUFFRCxJQUFJLENBQUNDLEtBRG9CO0FBRWhDQyxrQkFBQUEsSUFBSSxFQUFFQyxhQUFhLENBQUNDLDZCQUFkLENBQTRDSixJQUFJLENBQUNLLFNBQUwsSUFBa0JMLElBQUksQ0FBQ0UsSUFBdkIsSUFBK0JGLElBQUksQ0FBQ00sSUFBaEY7QUFGMEIsaUJBQUw7QUFBQSxlQUF0QjtBQUZOLGFBQVA7QUFPSCxXQVYrQyxDQVdoRDs7O0FBQ0EsaUJBQU87QUFDSFosWUFBQUEsT0FBTyxFQUFFLEtBRE47QUFFSEksWUFBQUEsT0FBTyxFQUFFO0FBRk4sV0FBUDtBQUlIO0FBbkJrQixPQUF2QjtBQXFCSCxLQXBDdUIsQ0FzQ3hCOzs7QUFDQW5CLElBQUFBLFNBQVMsQ0FBQzRCLFFBQVYsQ0FBbUJ2QixRQUFuQjtBQUVBLFdBQU9MLFNBQVA7QUFDSCxHQWxEK0I7O0FBb0RoQztBQUNKO0FBQ0E7QUFFSTZCLEVBQUFBLFFBeERnQyxvQkF3RHZCL0IsUUF4RHVCLEVBd0Rid0IsS0F4RGEsRUF3RE47QUFDdEJyQixJQUFBQSxDQUFDLENBQUNILFFBQUQsQ0FBRCxDQUFZOEIsUUFBWixDQUFxQixjQUFyQixFQUFxQ04sS0FBckM7QUFDSCxHQTFEK0I7QUE0RGhDUSxFQUFBQSxRQTVEZ0Msb0JBNER2QmhDLFFBNUR1QixFQTREYjtBQUNmLFdBQU9HLENBQUMsQ0FBQ0gsUUFBRCxDQUFELENBQVk4QixRQUFaLENBQXFCLFdBQXJCLENBQVA7QUFDSCxHQTlEK0I7QUFnRWhDRyxFQUFBQSxLQWhFZ0MsaUJBZ0UxQmpDLFFBaEUwQixFQWdFaEI7QUFDWkcsSUFBQUEsQ0FBQyxDQUFDSCxRQUFELENBQUQsQ0FBWThCLFFBQVosQ0FBcUIsT0FBckI7QUFDSCxHQWxFK0I7QUFvRWhDSSxFQUFBQSxPQXBFZ0MsbUJBb0V4QmxDLFFBcEV3QixFQW9FZDtBQUNkRyxJQUFBQSxDQUFDLENBQUNILFFBQUQsQ0FBRCxDQUFZOEIsUUFBWixDQUFxQixTQUFyQjtBQUNIO0FBdEUrQixDQUFwQyxDLENBeUVBOztBQUNBLElBQUksT0FBT0ssTUFBUCxLQUFrQixXQUFsQixJQUFpQ0EsTUFBTSxDQUFDQyxPQUE1QyxFQUFxRDtBQUNqREQsRUFBQUEsTUFBTSxDQUFDQyxPQUFQLEdBQWlCdEMsMkJBQWpCO0FBQ0giLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyNSBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgJCwgVXNlck1lc3NhZ2UsIGdsb2JhbFRyYW5zbGF0ZSAqL1xuXG4vKipcbiAqIFNlbWFudGljVUlEcm9wZG93bkNvbXBvbmVudCAtIFNpbXBsaWZpZWQgZHJvcGRvd24gY29tcG9uZW50IChWMy4wKVxuICogXG4gKiBMaWdodHdlaWdodCB3cmFwcGVyIGFyb3VuZCBuYXRpdmUgRm9tYW50aWMgVUkgZHJvcGRvd24gd2l0aCBBUEkgc3VwcG9ydC5cbiAqIE5vIGNvbXBsZXggc3RhdGUgbWFuYWdlbWVudCAtIHVzZXMgbmF0aXZlIEZvbWFudGljIFVJIGFwaVNldHRpbmdzLlxuICogXG4gKiBVc2FnZTpcbiAqIFNlbWFudGljVUlEcm9wZG93bkNvbXBvbmVudC5pbml0KCcjbXktZHJvcGRvd24nLCB7XG4gKiAgICAgYXBpVXJsOiAnL2FwaS9leHRlbnNpb25zL2dldEZvclNlbGVjdCcsXG4gKiAgICAgb25DaGFuZ2U6ICh2YWx1ZSkgPT4geyAvLyBoYW5kbGUgc2VsZWN0aW9uXG4gKiAgICAgfVxuICogfSk7XG4gKi9cbmNvbnN0IFNlbWFudGljVUlEcm9wZG93bkNvbXBvbmVudCA9IHtcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGRyb3Bkb3duIHdpdGggbmF0aXZlIEZvbWFudGljIFVJIChTSU1QTElGSUVEKVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfGpRdWVyeX0gc2VsZWN0b3IgLSBEcm9wZG93biBzZWxlY3RvclxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBjb25maWcgLSBDb25maWd1cmF0aW9uIG9wdGlvbnNcbiAgICAgKiBAcmV0dXJucyB7alF1ZXJ5fG51bGx9IEluaXRpYWxpemVkIGRyb3Bkb3duIGVsZW1lbnRcbiAgICAgKi9cbiAgICBpbml0KHNlbGVjdG9yLCBjb25maWcgPSB7fSkge1xuICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkKHNlbGVjdG9yKTtcbiAgICAgICAgaWYgKCEkZHJvcGRvd24ubGVuZ3RoKSB7XG4gICAgICAgICAgICBjb25zb2xlLmVycm9yKGBEcm9wZG93biBub3QgZm91bmQ6ICR7c2VsZWN0b3J9YCk7XG4gICAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gQnVpbGQgbmF0aXZlIEZvbWFudGljIFVJIHNldHRpbmdzXG4gICAgICAgIGNvbnN0IHNldHRpbmdzID0ge1xuICAgICAgICAgICAgb25DaGFuZ2U6IGNvbmZpZy5vbkNoYW5nZSB8fCBmdW5jdGlvbigpIHt9LFxuICAgICAgICAgICAgb25TaG93OiBjb25maWcub25TaG93IHx8IGZ1bmN0aW9uKCkge31cbiAgICAgICAgfTtcbiAgICAgICAgXG4gICAgICAgIC8vIEFkZCBBUEkgc2V0dGluZ3MgaWYgcHJvdmlkZWRcbiAgICAgICAgaWYgKGNvbmZpZy5hcGlVcmwpIHtcbiAgICAgICAgICAgIHNldHRpbmdzLmFwaVNldHRpbmdzID0ge1xuICAgICAgICAgICAgICAgIHVybDogY29uZmlnLmFwaVVybCxcbiAgICAgICAgICAgICAgICBjYWNoZTogY29uZmlnLmNhY2hlIHx8IGZhbHNlLCAgLy8gRnJlc2ggZGF0YSBieSBkZWZhdWx0XG4gICAgICAgICAgICAgICAgb25SZXNwb25zZTogY29uZmlnLm9uUmVzcG9uc2UgfHwgZnVuY3Rpb24ocmVzcG9uc2UpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gRGVmYXVsdCByZXNwb25zZSBwcm9jZXNzaW5nIGZvciBNaWtvUEJYIEFQSSBmb3JtYXRcbiAgICAgICAgICAgICAgICAgICAgaWYgKChyZXNwb25zZS5yZXN1bHQgfHwgcmVzcG9uc2Uuc3VjY2VzcykgJiYgcmVzcG9uc2UuZGF0YSAmJiBBcnJheS5pc0FycmF5KHJlc3BvbnNlLmRhdGEpKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHN1Y2Nlc3M6IHRydWUsXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgcmVzdWx0czogcmVzcG9uc2UuZGF0YS5tYXAoaXRlbSA9PiAoe1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICB2YWx1ZTogaXRlbS52YWx1ZSxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgbmFtZTogU2VjdXJpdHlVdGlscy5zYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyhpdGVtLnJlcHJlc2VudCB8fCBpdGVtLm5hbWUgfHwgaXRlbS50ZXh0KVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIH0pKVxuICAgICAgICAgICAgICAgICAgICAgICAgfTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAvLyBSZXR1cm4gZXJyb3IgZm9ybWF0IGlmIEFQSSBmYWlsZWRcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHN1Y2Nlc3M6IGZhbHNlLFxuICAgICAgICAgICAgICAgICAgICAgICAgcmVzdWx0czogW11cbiAgICAgICAgICAgICAgICAgICAgfTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9O1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIG5hdGl2ZSBGb21hbnRpYyBVSSBkcm9wZG93blxuICAgICAgICAkZHJvcGRvd24uZHJvcGRvd24oc2V0dGluZ3MpO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuICRkcm9wZG93bjtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFNpbXBsZSBoZWxwZXIgbWV0aG9kcyAobmF0aXZlIEZvbWFudGljIFVJIHdyYXBwZXJzKVxuICAgICAqL1xuICAgIFxuICAgIHNldFZhbHVlKHNlbGVjdG9yLCB2YWx1ZSkge1xuICAgICAgICAkKHNlbGVjdG9yKS5kcm9wZG93bignc2V0IHNlbGVjdGVkJywgdmFsdWUpO1xuICAgIH0sXG4gICAgXG4gICAgZ2V0VmFsdWUoc2VsZWN0b3IpIHtcbiAgICAgICAgcmV0dXJuICQoc2VsZWN0b3IpLmRyb3Bkb3duKCdnZXQgdmFsdWUnKTtcbiAgICB9LFxuICAgIFxuICAgIGNsZWFyKHNlbGVjdG9yKSB7XG4gICAgICAgICQoc2VsZWN0b3IpLmRyb3Bkb3duKCdjbGVhcicpO1xuICAgIH0sXG4gICAgXG4gICAgcmVmcmVzaChzZWxlY3Rvcikge1xuICAgICAgICAkKHNlbGVjdG9yKS5kcm9wZG93bigncmVmcmVzaCcpO1xuICAgIH1cbn07XG5cbi8vIEV4cG9ydCBmb3IgdXNlIGluIG90aGVyIG1vZHVsZXNcbmlmICh0eXBlb2YgbW9kdWxlICE9PSAndW5kZWZpbmVkJyAmJiBtb2R1bGUuZXhwb3J0cykge1xuICAgIG1vZHVsZS5leHBvcnRzID0gU2VtYW50aWNVSURyb3Bkb3duQ29tcG9uZW50O1xufSJdfQ==