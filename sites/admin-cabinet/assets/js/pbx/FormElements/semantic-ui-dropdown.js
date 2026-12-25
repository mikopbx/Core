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
                  text: SecurityUtils.sanitizeObjectRepresentations(item.represent || item.name || item.text)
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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJTZW1hbnRpY1VJRHJvcGRvd25Db21wb25lbnQiLCJpbml0Iiwic2VsZWN0b3IiLCJjb25maWciLCIkZHJvcGRvd24iLCIkIiwibGVuZ3RoIiwiY29uc29sZSIsImVycm9yIiwic2V0dGluZ3MiLCJvbkNoYW5nZSIsIm9uU2hvdyIsImFwaVVybCIsImFwaVNldHRpbmdzIiwidXJsIiwiY2FjaGUiLCJvblJlc3BvbnNlIiwicmVzcG9uc2UiLCJyZXN1bHQiLCJzdWNjZXNzIiwiZGF0YSIsIkFycmF5IiwiaXNBcnJheSIsInJlc3VsdHMiLCJtYXAiLCJpdGVtIiwidmFsdWUiLCJ0ZXh0IiwiU2VjdXJpdHlVdGlscyIsInNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zIiwicmVwcmVzZW50IiwibmFtZSIsImRyb3Bkb3duIiwic2V0VmFsdWUiLCJnZXRWYWx1ZSIsImNsZWFyIiwicmVmcmVzaCIsIm1vZHVsZSIsImV4cG9ydHMiXSwic291cmNlcyI6WyIuLi8uLi9zaXRlcy9hZG1pbi1jYWJpbmV0L2Fzc2V0cy9qcy9zcmMvRm9ybUVsZW1lbnRzL3NlbWFudGljLXVpLWRyb3Bkb3duLmpzIl0sInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDI1IEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCAkLCBVc2VyTWVzc2FnZSwgZ2xvYmFsVHJhbnNsYXRlICovXG5cbi8qKlxuICogU2VtYW50aWNVSURyb3Bkb3duQ29tcG9uZW50IC0gU2ltcGxpZmllZCBkcm9wZG93biBjb21wb25lbnQgKFYzLjApXG4gKiBcbiAqIExpZ2h0d2VpZ2h0IHdyYXBwZXIgYXJvdW5kIG5hdGl2ZSBGb21hbnRpYyBVSSBkcm9wZG93biB3aXRoIEFQSSBzdXBwb3J0LlxuICogTm8gY29tcGxleCBzdGF0ZSBtYW5hZ2VtZW50IC0gdXNlcyBuYXRpdmUgRm9tYW50aWMgVUkgYXBpU2V0dGluZ3MuXG4gKiBcbiAqIFVzYWdlOlxuICogU2VtYW50aWNVSURyb3Bkb3duQ29tcG9uZW50LmluaXQoJyNteS1kcm9wZG93bicsIHtcbiAqICAgICBhcGlVcmw6ICcvYXBpL2V4dGVuc2lvbnMvZ2V0Rm9yU2VsZWN0JyxcbiAqICAgICBvbkNoYW5nZTogKHZhbHVlKSA9PiB7IC8vIGhhbmRsZSBzZWxlY3Rpb25cbiAqICAgICB9XG4gKiB9KTtcbiAqL1xuY29uc3QgU2VtYW50aWNVSURyb3Bkb3duQ29tcG9uZW50ID0ge1xuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZHJvcGRvd24gd2l0aCBuYXRpdmUgRm9tYW50aWMgVUkgKFNJTVBMSUZJRUQpXG4gICAgICogQHBhcmFtIHtzdHJpbmd8alF1ZXJ5fSBzZWxlY3RvciAtIERyb3Bkb3duIHNlbGVjdG9yXG4gICAgICogQHBhcmFtIHtvYmplY3R9IGNvbmZpZyAtIENvbmZpZ3VyYXRpb24gb3B0aW9uc1xuICAgICAqIEByZXR1cm5zIHtqUXVlcnl8bnVsbH0gSW5pdGlhbGl6ZWQgZHJvcGRvd24gZWxlbWVudFxuICAgICAqL1xuICAgIGluaXQoc2VsZWN0b3IsIGNvbmZpZyA9IHt9KSB7XG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICQoc2VsZWN0b3IpO1xuICAgICAgICBpZiAoISRkcm9wZG93bi5sZW5ndGgpIHtcbiAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoYERyb3Bkb3duIG5vdCBmb3VuZDogJHtzZWxlY3Rvcn1gKTtcbiAgICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBCdWlsZCBuYXRpdmUgRm9tYW50aWMgVUkgc2V0dGluZ3NcbiAgICAgICAgY29uc3Qgc2V0dGluZ3MgPSB7XG4gICAgICAgICAgICBvbkNoYW5nZTogY29uZmlnLm9uQ2hhbmdlIHx8IGZ1bmN0aW9uKCkge30sXG4gICAgICAgICAgICBvblNob3c6IGNvbmZpZy5vblNob3cgfHwgZnVuY3Rpb24oKSB7fVxuICAgICAgICB9O1xuICAgICAgICBcbiAgICAgICAgLy8gQWRkIEFQSSBzZXR0aW5ncyBpZiBwcm92aWRlZFxuICAgICAgICBpZiAoY29uZmlnLmFwaVVybCkge1xuICAgICAgICAgICAgc2V0dGluZ3MuYXBpU2V0dGluZ3MgPSB7XG4gICAgICAgICAgICAgICAgdXJsOiBjb25maWcuYXBpVXJsLFxuICAgICAgICAgICAgICAgIGNhY2hlOiBjb25maWcuY2FjaGUgfHwgZmFsc2UsICAvLyBGcmVzaCBkYXRhIGJ5IGRlZmF1bHRcbiAgICAgICAgICAgICAgICBvblJlc3BvbnNlOiBjb25maWcub25SZXNwb25zZSB8fCBmdW5jdGlvbihyZXNwb25zZSkge1xuICAgICAgICAgICAgICAgICAgICAvLyBEZWZhdWx0IHJlc3BvbnNlIHByb2Nlc3NpbmcgZm9yIE1pa29QQlggQVBJIGZvcm1hdFxuICAgICAgICAgICAgICAgICAgICBpZiAoKHJlc3BvbnNlLnJlc3VsdCB8fCByZXNwb25zZS5zdWNjZXNzKSAmJiByZXNwb25zZS5kYXRhICYmIEFycmF5LmlzQXJyYXkocmVzcG9uc2UuZGF0YSkpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgc3VjY2VzczogdHJ1ZSxcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICByZXN1bHRzOiByZXNwb25zZS5kYXRhLm1hcChpdGVtID0+ICh7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIHZhbHVlOiBpdGVtLnZhbHVlLFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICB0ZXh0OiBTZWN1cml0eVV0aWxzLnNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKGl0ZW0ucmVwcmVzZW50IHx8IGl0ZW0ubmFtZSB8fCBpdGVtLnRleHQpXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgfSkpXG4gICAgICAgICAgICAgICAgICAgICAgICB9O1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgIC8vIFJldHVybiBlcnJvciBmb3JtYXQgaWYgQVBJIGZhaWxlZFxuICAgICAgICAgICAgICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgICAgICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgICAgICAgICAgICAgICByZXN1bHRzOiBbXVxuICAgICAgICAgICAgICAgICAgICB9O1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH07XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgbmF0aXZlIEZvbWFudGljIFVJIGRyb3Bkb3duXG4gICAgICAgICRkcm9wZG93bi5kcm9wZG93bihzZXR0aW5ncyk7XG4gICAgICAgIFxuICAgICAgICByZXR1cm4gJGRyb3Bkb3duO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogU2ltcGxlIGhlbHBlciBtZXRob2RzIChuYXRpdmUgRm9tYW50aWMgVUkgd3JhcHBlcnMpXG4gICAgICovXG4gICAgXG4gICAgc2V0VmFsdWUoc2VsZWN0b3IsIHZhbHVlKSB7XG4gICAgICAgICQoc2VsZWN0b3IpLmRyb3Bkb3duKCdzZXQgc2VsZWN0ZWQnLCB2YWx1ZSk7XG4gICAgfSxcbiAgICBcbiAgICBnZXRWYWx1ZShzZWxlY3Rvcikge1xuICAgICAgICByZXR1cm4gJChzZWxlY3RvcikuZHJvcGRvd24oJ2dldCB2YWx1ZScpO1xuICAgIH0sXG4gICAgXG4gICAgY2xlYXIoc2VsZWN0b3IpIHtcbiAgICAgICAgJChzZWxlY3RvcikuZHJvcGRvd24oJ2NsZWFyJyk7XG4gICAgfSxcbiAgICBcbiAgICByZWZyZXNoKHNlbGVjdG9yKSB7XG4gICAgICAgICQoc2VsZWN0b3IpLmRyb3Bkb3duKCdyZWZyZXNoJyk7XG4gICAgfVxufTtcblxuLy8gRXhwb3J0IGZvciB1c2UgaW4gb3RoZXIgbW9kdWxlc1xuaWYgKHR5cGVvZiBtb2R1bGUgIT09ICd1bmRlZmluZWQnICYmIG1vZHVsZS5leHBvcnRzKSB7XG4gICAgbW9kdWxlLmV4cG9ydHMgPSBTZW1hbnRpY1VJRHJvcGRvd25Db21wb25lbnQ7XG59Il0sIm1hcHBpbmdzIjoiOztBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUE7O0FBRUE7QUFDQTtBQUNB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