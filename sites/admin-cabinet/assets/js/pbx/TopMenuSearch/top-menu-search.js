"use strict";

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

/* global globalRootUrl, sessionStorage */

/**
 * Object for managing the top menu search functionality.
 *
 * @module topMenuSearch
 */
var topMenuSearch = {
  /**
   * jQuery object for the search input field.
   * Resolved in initialize() — must not call $() at module-load time.
   * @type {jQuery}
   */
  $input: null,

  /**
   * Initializes the top menu search functionality.
   */
  initialize: function initialize() {
    topMenuSearch.$input = $('#top-menu-search');
    topMenuSearch.$input.dropdown({
      apiSettings: {
        url: '/pbxcore/api/v3/search:getSearchItems?query={query}',
        cache: false,
        throttle: 400,
        // Add throttle to reduce server load
        onResponse: function onResponse(response) {
          return topMenuSearch.formatDropdownResults(response);
        }
      },
      onChange: function onChange(value) {
        window.location.href = value;
      },
      ignoreCase: true,
      showOnFocus: false,
      fullTextSearch: true,
      filterRemoteData: true,
      // Server-side filtering
      saveRemoteData: false,
      allowCategorySelection: true,
      minCharacters: 1,
      // Whether search selection will force currently selected choice when element is blurred.
      forceSelection: false,
      hideDividers: 'empty',
      // Search only by name,
      match: 'text',
      // Whether dropdown should select new option when using keyboard shortcuts.
      selectOnKeydown: false,
      // action: 'nothing',
      templates: {
        menu: topMenuSearch.customDropdownMenu
      }
    });
  },

  /**
   * Formats the dropdown menu as HTML view.
   * @param {object} response - The response from the server.
   * @param {object} fields - The field configuration for the dropdown menu.
   * @returns {string} The HTML representation of the dropdown menu.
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
        html += SecurityUtils.escapeHtml(option.typeLocalized);
        html += '</div>';
      }

      html += "<div class=\"item\" data-value=\"".concat(SecurityUtils.escapeHtml(option[fields.value]), "\">");
      html += option[fields.name];
      html += '</div>';
    });
    return html;
  },

  /**
   * Formats the dropdown menu results.
   * @param {object} response - The response from the server.
   * @returns {object} The formatted dropdown menu results.
   */
  formatDropdownResults: function formatDropdownResults(response) {
    var formattedResponse = {
      success: false,
      results: []
    }; // API returns data in 'data' field, not 'results'

    if (response && response.data) {
      formattedResponse.success = true;
      $.each(response.data, function (index, item) {
        formattedResponse.results.push({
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
   * Clears the cache when data changes.
   */
  cbOnDataChanged: function cbOnDataChanged() {// No cache to clear for REST API endpoint
  }
}; // When the document is ready, initialize the top menu search form

$(document).ready(function () {
  topMenuSearch.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9Ub3BNZW51U2VhcmNoL3RvcC1tZW51LXNlYXJjaC5qcyJdLCJuYW1lcyI6WyJ0b3BNZW51U2VhcmNoIiwiJGlucHV0IiwiaW5pdGlhbGl6ZSIsIiQiLCJkcm9wZG93biIsImFwaVNldHRpbmdzIiwidXJsIiwiY2FjaGUiLCJ0aHJvdHRsZSIsIm9uUmVzcG9uc2UiLCJyZXNwb25zZSIsImZvcm1hdERyb3Bkb3duUmVzdWx0cyIsIm9uQ2hhbmdlIiwidmFsdWUiLCJ3aW5kb3ciLCJsb2NhdGlvbiIsImhyZWYiLCJpZ25vcmVDYXNlIiwic2hvd09uRm9jdXMiLCJmdWxsVGV4dFNlYXJjaCIsImZpbHRlclJlbW90ZURhdGEiLCJzYXZlUmVtb3RlRGF0YSIsImFsbG93Q2F0ZWdvcnlTZWxlY3Rpb24iLCJtaW5DaGFyYWN0ZXJzIiwiZm9yY2VTZWxlY3Rpb24iLCJoaWRlRGl2aWRlcnMiLCJtYXRjaCIsInNlbGVjdE9uS2V5ZG93biIsInRlbXBsYXRlcyIsIm1lbnUiLCJjdXN0b21Ecm9wZG93bk1lbnUiLCJmaWVsZHMiLCJ2YWx1ZXMiLCJodG1sIiwib2xkVHlwZSIsImVhY2giLCJpbmRleCIsIm9wdGlvbiIsInR5cGUiLCJTZWN1cml0eVV0aWxzIiwiZXNjYXBlSHRtbCIsInR5cGVMb2NhbGl6ZWQiLCJuYW1lIiwiZm9ybWF0dGVkUmVzcG9uc2UiLCJzdWNjZXNzIiwicmVzdWx0cyIsImRhdGEiLCJpdGVtIiwicHVzaCIsInNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zIiwiY2JPbkRhdGFDaGFuZ2VkIiwiZG9jdW1lbnQiLCJyZWFkeSJdLCJtYXBwaW5ncyI6Ijs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFNQSxhQUFhLEdBQUc7QUFDbEI7QUFDSjtBQUNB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QUN0QkMsTUFBQUEsT0FBTyxFQUFFLEtBRGE7QUFFdEJDLE1BQUFBLE9BQU8sRUFBRTtBQUZhLEtBQTFCLENBRDRCLENBSzVCOztBQUNBLFFBQUluQyxRQUFRLElBQUlBLFFBQVEsQ0FBQ29DLElBQXpCLEVBQStCO0FBQzNCSCxNQUFBQSxpQkFBaUIsQ0FBQ0MsT0FBbEIsR0FBNEIsSUFBNUI7QUFDQXpDLE1BQUFBLENBQUMsQ0FBQ2dDLElBQUYsQ0FBT3pCLFFBQVEsQ0FBQ29DLElBQWhCLEVBQXNCLFVBQUNWLEtBQUQsRUFBUVcsSUFBUixFQUFpQjtBQUNuQ0osUUFBQUEsaUJBQWlCLENBQUNFLE9BQWxCLENBQTBCRyxJQUExQixDQUErQjtBQUMzQk4sVUFBQUEsSUFBSSxFQUFFSCxhQUFhLENBQUNVLDZCQUFkLENBQTRDRixJQUFJLENBQUNMLElBQWpELENBRHFCO0FBRTNCN0IsVUFBQUEsS0FBSyxFQUFFa0MsSUFBSSxDQUFDbEMsS0FGZTtBQUczQnlCLFVBQUFBLElBQUksRUFBRVMsSUFBSSxDQUFDVCxJQUhnQjtBQUkzQkcsVUFBQUEsYUFBYSxFQUFFTSxJQUFJLENBQUNOO0FBSk8sU0FBL0I7QUFNSCxPQVBEO0FBUUg7O0FBRUQsV0FBT0UsaUJBQVA7QUFDSCxHQS9GaUI7O0FBa0dsQjtBQUNKO0FBQ0E7QUFDSU8sRUFBQUEsZUFyR2tCLDZCQXFHQSxDQUNkO0FBQ0g7QUF2R2lCLENBQXRCLEMsQ0EwR0E7O0FBQ0EvQyxDQUFDLENBQUNnRCxRQUFELENBQUQsQ0FBWUMsS0FBWixDQUFrQixZQUFNO0FBQ3BCcEQsRUFBQUEsYUFBYSxDQUFDRSxVQUFkO0FBQ0gsQ0FGRCIsInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDIzIEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCBnbG9iYWxSb290VXJsLCBzZXNzaW9uU3RvcmFnZSAqL1xuXG4vKipcbiAqIE9iamVjdCBmb3IgbWFuYWdpbmcgdGhlIHRvcCBtZW51IHNlYXJjaCBmdW5jdGlvbmFsaXR5LlxuICpcbiAqIEBtb2R1bGUgdG9wTWVudVNlYXJjaFxuICovXG5jb25zdCB0b3BNZW51U2VhcmNoID0ge1xuICAgIC8qKlxuICAgICAqIGpRdWVyeSBvYmplY3QgZm9yIHRoZSBzZWFyY2ggaW5wdXQgZmllbGQuXG4gICAgICogUmVzb2x2ZWQgaW4gaW5pdGlhbGl6ZSgpIOKAlCBtdXN0IG5vdCBjYWxsICQoKSBhdCBtb2R1bGUtbG9hZCB0aW1lLlxuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGlucHV0OiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZXMgdGhlIHRvcCBtZW51IHNlYXJjaCBmdW5jdGlvbmFsaXR5LlxuICAgICAqL1xuICAgIGluaXRpYWxpemUoKSB7XG4gICAgICAgIHRvcE1lbnVTZWFyY2guJGlucHV0ID0gJCgnI3RvcC1tZW51LXNlYXJjaCcpO1xuICAgICAgICB0b3BNZW51U2VhcmNoLiRpbnB1dC5kcm9wZG93bih7XG4gICAgICAgICAgICBhcGlTZXR0aW5nczoge1xuICAgICAgICAgICAgICAgIHVybDogJy9wYnhjb3JlL2FwaS92My9zZWFyY2g6Z2V0U2VhcmNoSXRlbXM/cXVlcnk9e3F1ZXJ5fScsXG4gICAgICAgICAgICAgICAgY2FjaGU6IGZhbHNlLFxuICAgICAgICAgICAgICAgIHRocm90dGxlOiA0MDAsIC8vIEFkZCB0aHJvdHRsZSB0byByZWR1Y2Ugc2VydmVyIGxvYWRcbiAgICAgICAgICAgICAgICBvblJlc3BvbnNlKHJlc3BvbnNlKSB7XG4gICAgICAgICAgICAgICAgICAgIHJldHVybiB0b3BNZW51U2VhcmNoLmZvcm1hdERyb3Bkb3duUmVzdWx0cyhyZXNwb25zZSk7XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBvbkNoYW5nZSh2YWx1ZSkge1xuICAgICAgICAgICAgICAgIHdpbmRvdy5sb2NhdGlvbi5ocmVmID0gdmFsdWU7XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgaWdub3JlQ2FzZTogdHJ1ZSxcbiAgICAgICAgICAgIHNob3dPbkZvY3VzOiBmYWxzZSxcbiAgICAgICAgICAgIGZ1bGxUZXh0U2VhcmNoOiB0cnVlLFxuICAgICAgICAgICAgZmlsdGVyUmVtb3RlRGF0YTogdHJ1ZSwgLy8gU2VydmVyLXNpZGUgZmlsdGVyaW5nXG4gICAgICAgICAgICBzYXZlUmVtb3RlRGF0YTogZmFsc2UsXG4gICAgICAgICAgICBhbGxvd0NhdGVnb3J5U2VsZWN0aW9uOiB0cnVlLFxuICAgICAgICAgICAgbWluQ2hhcmFjdGVyczogMSxcbiAgICAgICAgICAgIC8vIFdoZXRoZXIgc2VhcmNoIHNlbGVjdGlvbiB3aWxsIGZvcmNlIGN1cnJlbnRseSBzZWxlY3RlZCBjaG9pY2Ugd2hlbiBlbGVtZW50IGlzIGJsdXJyZWQuXG4gICAgICAgICAgICBmb3JjZVNlbGVjdGlvbjogZmFsc2UsXG4gICAgICAgICAgICBoaWRlRGl2aWRlcnM6ICdlbXB0eScsXG4gICAgICAgICAgICAvLyBTZWFyY2ggb25seSBieSBuYW1lLFxuICAgICAgICAgICAgbWF0Y2g6ICd0ZXh0JyxcbiAgICAgICAgICAgIC8vIFdoZXRoZXIgZHJvcGRvd24gc2hvdWxkIHNlbGVjdCBuZXcgb3B0aW9uIHdoZW4gdXNpbmcga2V5Ym9hcmQgc2hvcnRjdXRzLlxuICAgICAgICAgICAgc2VsZWN0T25LZXlkb3duOiBmYWxzZSxcbiAgICAgICAgICAgIC8vIGFjdGlvbjogJ25vdGhpbmcnLFxuICAgICAgICAgICAgdGVtcGxhdGVzOiB7XG4gICAgICAgICAgICAgICAgbWVudTogdG9wTWVudVNlYXJjaC5jdXN0b21Ecm9wZG93bk1lbnUsXG4gICAgICAgICAgICB9LFxuICAgICAgICB9KTtcbiAgICB9LFxuICAgIC8qKlxuICAgICAqIEZvcm1hdHMgdGhlIGRyb3Bkb3duIG1lbnUgYXMgSFRNTCB2aWV3LlxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSByZXNwb25zZSAtIFRoZSByZXNwb25zZSBmcm9tIHRoZSBzZXJ2ZXIuXG4gICAgICogQHBhcmFtIHtvYmplY3R9IGZpZWxkcyAtIFRoZSBmaWVsZCBjb25maWd1cmF0aW9uIGZvciB0aGUgZHJvcGRvd24gbWVudS5cbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBUaGUgSFRNTCByZXByZXNlbnRhdGlvbiBvZiB0aGUgZHJvcGRvd24gbWVudS5cbiAgICAgKi9cbiAgICBjdXN0b21Ecm9wZG93bk1lbnUocmVzcG9uc2UsIGZpZWxkcykge1xuICAgICAgICBjb25zdCB2YWx1ZXMgPSByZXNwb25zZVtmaWVsZHMudmFsdWVzXSB8fCB7fTtcbiAgICAgICAgbGV0IGh0bWwgPSAnJztcbiAgICAgICAgbGV0IG9sZFR5cGUgPSAnJztcbiAgICAgICAgJC5lYWNoKHZhbHVlcywgKGluZGV4LCBvcHRpb24pID0+IHtcbiAgICAgICAgICAgIGlmIChvcHRpb24udHlwZSAhPT0gb2xkVHlwZSkge1xuICAgICAgICAgICAgICAgIG9sZFR5cGUgPSBvcHRpb24udHlwZTtcbiAgICAgICAgICAgICAgICBodG1sICs9ICc8ZGl2IGNsYXNzPVwiZGl2aWRlclwiPjwvZGl2Pic7XG4gICAgICAgICAgICAgICAgaHRtbCArPSAnXHQ8ZGl2IGNsYXNzPVwiaGVhZGVyXCI+JztcbiAgICAgICAgICAgICAgICBodG1sICs9ICdcdDxpIGNsYXNzPVwidGFncyBpY29uXCI+PC9pPic7XG4gICAgICAgICAgICAgICAgaHRtbCArPSBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwob3B0aW9uLnR5cGVMb2NhbGl6ZWQpO1xuICAgICAgICAgICAgICAgIGh0bWwgKz0gJzwvZGl2Pic7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBodG1sICs9IGA8ZGl2IGNsYXNzPVwiaXRlbVwiIGRhdGEtdmFsdWU9XCIke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChvcHRpb25bZmllbGRzLnZhbHVlXSl9XCI+YDtcbiAgICAgICAgICAgIGh0bWwgKz0gb3B0aW9uW2ZpZWxkcy5uYW1lXTtcbiAgICAgICAgICAgIGh0bWwgKz0gJzwvZGl2Pic7XG4gICAgICAgIH0pO1xuICAgICAgICByZXR1cm4gaHRtbDtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRm9ybWF0cyB0aGUgZHJvcGRvd24gbWVudSByZXN1bHRzLlxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSByZXNwb25zZSAtIFRoZSByZXNwb25zZSBmcm9tIHRoZSBzZXJ2ZXIuXG4gICAgICogQHJldHVybnMge29iamVjdH0gVGhlIGZvcm1hdHRlZCBkcm9wZG93biBtZW51IHJlc3VsdHMuXG4gICAgICovXG4gICAgZm9ybWF0RHJvcGRvd25SZXN1bHRzKHJlc3BvbnNlKSB7XG4gICAgICAgIGNvbnN0IGZvcm1hdHRlZFJlc3BvbnNlID0ge1xuICAgICAgICAgICAgc3VjY2VzczogZmFsc2UsXG4gICAgICAgICAgICByZXN1bHRzOiBbXSxcbiAgICAgICAgfTtcbiAgICAgICAgLy8gQVBJIHJldHVybnMgZGF0YSBpbiAnZGF0YScgZmllbGQsIG5vdCAncmVzdWx0cydcbiAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLmRhdGEpIHtcbiAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnN1Y2Nlc3MgPSB0cnVlO1xuICAgICAgICAgICAgJC5lYWNoKHJlc3BvbnNlLmRhdGEsIChpbmRleCwgaXRlbSkgPT4ge1xuICAgICAgICAgICAgICAgIGZvcm1hdHRlZFJlc3BvbnNlLnJlc3VsdHMucHVzaCh7XG4gICAgICAgICAgICAgICAgICAgIG5hbWU6IFNlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMoaXRlbS5uYW1lKSxcbiAgICAgICAgICAgICAgICAgICAgdmFsdWU6IGl0ZW0udmFsdWUsXG4gICAgICAgICAgICAgICAgICAgIHR5cGU6IGl0ZW0udHlwZSxcbiAgICAgICAgICAgICAgICAgICAgdHlwZUxvY2FsaXplZDogaXRlbS50eXBlTG9jYWxpemVkLFxuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cblxuICAgICAgICByZXR1cm4gZm9ybWF0dGVkUmVzcG9uc2U7XG4gICAgfSxcblxuXG4gICAgLyoqXG4gICAgICogQ2xlYXJzIHRoZSBjYWNoZSB3aGVuIGRhdGEgY2hhbmdlcy5cbiAgICAgKi9cbiAgICBjYk9uRGF0YUNoYW5nZWQoKSB7XG4gICAgICAgIC8vIE5vIGNhY2hlIHRvIGNsZWFyIGZvciBSRVNUIEFQSSBlbmRwb2ludFxuICAgIH0sXG59O1xuXG4vLyBXaGVuIHRoZSBkb2N1bWVudCBpcyByZWFkeSwgaW5pdGlhbGl6ZSB0aGUgdG9wIG1lbnUgc2VhcmNoIGZvcm1cbiQoZG9jdW1lbnQpLnJlYWR5KCgpID0+IHtcbiAgICB0b3BNZW51U2VhcmNoLmluaXRpYWxpemUoKTtcbn0pO1xuIl19