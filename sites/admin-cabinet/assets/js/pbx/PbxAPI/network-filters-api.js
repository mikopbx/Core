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

/* global globalRootUrl, globalTranslate, PbxApi, PbxApiClient, $ */

/**
 * NetworkFiltersAPI - REST API v3 client for network filters management
 *
 * Provides methods to fetch network filter data for dropdowns.
 *
 * API response format:
 * {
 *   result: true,
 *   data: [
 *     { value: 'none', represent: '<i class="globe icon"></i> Allow from any address' },
 *     { value: '123', represent: '<i class="filter icon"></i> Office Network (192.168.1.0/24)' }
 *   ]
 * }
 *
 * @class NetworkFiltersAPI
 */
var NetworkFiltersAPI = new PbxApiClient({
  endpoint: '/pbxcore/api/v3/network-filters',
  customMethods: {
    getForSelect: ':getForSelect'
  }
}); // Add method aliases to NetworkFiltersAPI

Object.assign(NetworkFiltersAPI, {
  /**
   * Get all network filters for dropdown select
   * Returns filters with 'value' and 'represent' fields
   *
   * @param {Function} callback - Callback function that receives data array or false on error
   */
  getNetworksForSelect: function getNetworksForSelect(callback) {
    var params = {
      categories: ['SIP', 'IAX', 'AMI', 'API']
    };
    return this.callCustomMethod('getForSelect', params, function (response) {
      if (response && response.result === true && response.data) {
        callback(response.data);
      } else {
        callback(false);
      }
    });
  },

  /**
   * Get network filters for dropdown select filtered by categories
   * Returns filters with 'value' and 'represent' fields
   *
   * @param {Function} callback - Callback function that receives data array or false on error
   * @param {Array|string} categories - Filter categories: 'SIP', 'IAX', 'AMI', 'API' (default: ['SIP'])
   * @param {boolean} includeLocalhost - Include localhost for AMI/API categories
   */
  getForSelect: function getForSelect(callback) {
    var categories = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : ['SIP'];
    var includeLocalhost = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : false;
    var params = {
      categories: categories
    }; // Add includeLocalhost flag for AMI/API categories

    if (includeLocalhost && (categories.includes('AMI') || categories.includes('API'))) {
      params.includeLocalhost = true;
    }

    return this.callCustomMethod('getForSelect', params, function (response) {
      if (response && response.result === true && response.data) {
        callback(response.data);
      } else {
        callback(false);
      }
    });
  },

  /**
   * Initialize network filter dropdown
   * @deprecated Use NetworkFilterSelector module instead for better functionality
   *
   * @param {jQuery|string} selector - Dropdown selector or jQuery element
   * @param {Object} options - Configuration options
   * @param {string} options.currentValue - Current selected value
   * @param {string} options.providerType - Provider type ('SIP' or 'IAX')
   * @param {Function} options.onChange - On change callback
   * @returns {jQuery} Initialized dropdown element
   */
  initializeDropdown: function initializeDropdown(selector) {
    var options = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {};
    var $select = typeof selector === 'string' ? $(selector) : selector;
    if (!$select || $select.length === 0) return $select;
    var currentValue = options.currentValue || 'none';
    var categories = options.providerType === 'IAX' ? ['IAX'] : ['SIP']; // Initialize Semantic UI dropdown first

    $select.dropdown({
      forceSelection: false,
      onChange: function onChange(value) {
        if (options.onChange) options.onChange(value);
      }
    }); // Get the wrapper element created by Fomantic UI

    var $dropdown = $select.parent('.ui.dropdown'); // Show loading state on wrapper

    $dropdown.addClass('loading'); // Load data and populate dropdown

    this.getForSelect(function (data) {
      // Remove loading state from wrapper
      $dropdown.removeClass('loading');

      if (data && Array.isArray(data)) {
        // Clear and populate options
        $select.empty();
        data.forEach(function (filter) {
          // Use 'represent' field from new API structure
          $select.append("<option value=\"".concat(SecurityUtils.escapeHtml(filter.value), "\">").concat(SecurityUtils.sanitizeObjectRepresentations(filter.represent), "</option>"));
        }); // Set current value and refresh dropdown

        $select.val(currentValue);
        $dropdown.dropdown('refresh'); // Set selected value if it exists in options

        if (currentValue && $select.find("option[value=\"".concat(currentValue, "\"]")).length > 0) {
          $dropdown.dropdown('set selected', currentValue);
        }
      } else {
        // Fallback to default "none" option
        var noneText = globalTranslate.ex_NoNetworkFilter;
        $select.empty().append("<option value=\"none\"><i class=\"globe icon\"></i> ".concat(noneText, "</option>"));
        $select.val('none');
        $dropdown.dropdown('refresh');
        $dropdown.dropdown('set selected', 'none');
      }
    }, categories);
    return $dropdown;
  }
}); // Export as part of window object for use in other modules

window.NetworkFiltersAPI = NetworkFiltersAPI;
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJOZXR3b3JrRmlsdGVyc0FQSSIsIlBieEFwaUNsaWVudCIsImVuZHBvaW50IiwiY3VzdG9tTWV0aG9kcyIsImdldEZvclNlbGVjdCIsIk9iamVjdCIsImFzc2lnbiIsImdldE5ldHdvcmtzRm9yU2VsZWN0IiwiY2FsbGJhY2siLCJwYXJhbXMiLCJjYXRlZ29yaWVzIiwiY2FsbEN1c3RvbU1ldGhvZCIsInJlc3BvbnNlIiwicmVzdWx0IiwiZGF0YSIsImluY2x1ZGVMb2NhbGhvc3QiLCJpbmNsdWRlcyIsImluaXRpYWxpemVEcm9wZG93biIsInNlbGVjdG9yIiwib3B0aW9ucyIsIiRzZWxlY3QiLCIkIiwibGVuZ3RoIiwiY3VycmVudFZhbHVlIiwicHJvdmlkZXJUeXBlIiwiZHJvcGRvd24iLCJmb3JjZVNlbGVjdGlvbiIsIm9uQ2hhbmdlIiwidmFsdWUiLCIkZHJvcGRvd24iLCJwYXJlbnQiLCJhZGRDbGFzcyIsInJlbW92ZUNsYXNzIiwiQXJyYXkiLCJpc0FycmF5IiwiZW1wdHkiLCJmb3JFYWNoIiwiZmlsdGVyIiwiYXBwZW5kIiwiU2VjdXJpdHlVdGlscyIsImVzY2FwZUh0bWwiLCJzYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyIsInJlcHJlc2VudCIsInZhbCIsImZpbmQiLCJub25lVGV4dCIsImdsb2JhbFRyYW5zbGF0ZSIsImV4X05vTmV0d29ya0ZpbHRlciIsIndpbmRvdyJdLCJzb3VyY2VzIjpbIi4uLy4uL3NpdGVzL2FkbWluLWNhYmluZXQvYXNzZXRzL2pzL3NyYy9QYnhBUEkvbmV0d29yay1maWx0ZXJzLWFwaS5qcyJdLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyNSBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgZ2xvYmFsUm9vdFVybCwgZ2xvYmFsVHJhbnNsYXRlLCBQYnhBcGksIFBieEFwaUNsaWVudCwgJCAqL1xuXG4vKipcbiAqIE5ldHdvcmtGaWx0ZXJzQVBJIC0gUkVTVCBBUEkgdjMgY2xpZW50IGZvciBuZXR3b3JrIGZpbHRlcnMgbWFuYWdlbWVudFxuICpcbiAqIFByb3ZpZGVzIG1ldGhvZHMgdG8gZmV0Y2ggbmV0d29yayBmaWx0ZXIgZGF0YSBmb3IgZHJvcGRvd25zLlxuICpcbiAqIEFQSSByZXNwb25zZSBmb3JtYXQ6XG4gKiB7XG4gKiAgIHJlc3VsdDogdHJ1ZSxcbiAqICAgZGF0YTogW1xuICogICAgIHsgdmFsdWU6ICdub25lJywgcmVwcmVzZW50OiAnPGkgY2xhc3M9XCJnbG9iZSBpY29uXCI+PC9pPiBBbGxvdyBmcm9tIGFueSBhZGRyZXNzJyB9LFxuICogICAgIHsgdmFsdWU6ICcxMjMnLCByZXByZXNlbnQ6ICc8aSBjbGFzcz1cImZpbHRlciBpY29uXCI+PC9pPiBPZmZpY2UgTmV0d29yayAoMTkyLjE2OC4xLjAvMjQpJyB9XG4gKiAgIF1cbiAqIH1cbiAqXG4gKiBAY2xhc3MgTmV0d29ya0ZpbHRlcnNBUElcbiAqL1xuY29uc3QgTmV0d29ya0ZpbHRlcnNBUEkgPSBuZXcgUGJ4QXBpQ2xpZW50KHtcbiAgICBlbmRwb2ludDogJy9wYnhjb3JlL2FwaS92My9uZXR3b3JrLWZpbHRlcnMnLFxuICAgIGN1c3RvbU1ldGhvZHM6IHtcbiAgICAgICAgZ2V0Rm9yU2VsZWN0OiAnOmdldEZvclNlbGVjdCdcbiAgICB9XG59KTtcblxuLy8gQWRkIG1ldGhvZCBhbGlhc2VzIHRvIE5ldHdvcmtGaWx0ZXJzQVBJXG5PYmplY3QuYXNzaWduKE5ldHdvcmtGaWx0ZXJzQVBJLCB7XG5cbiAgICAvKipcbiAgICAgKiBHZXQgYWxsIG5ldHdvcmsgZmlsdGVycyBmb3IgZHJvcGRvd24gc2VsZWN0XG4gICAgICogUmV0dXJucyBmaWx0ZXJzIHdpdGggJ3ZhbHVlJyBhbmQgJ3JlcHJlc2VudCcgZmllbGRzXG4gICAgICpcbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYWxsYmFjayAtIENhbGxiYWNrIGZ1bmN0aW9uIHRoYXQgcmVjZWl2ZXMgZGF0YSBhcnJheSBvciBmYWxzZSBvbiBlcnJvclxuICAgICAqL1xuICAgIGdldE5ldHdvcmtzRm9yU2VsZWN0KGNhbGxiYWNrKSB7XG4gICAgICAgIGNvbnN0IHBhcmFtcyA9IHtcbiAgICAgICAgICAgIGNhdGVnb3JpZXM6IFsnU0lQJywgJ0lBWCcsICdBTUknLCAnQVBJJ11cbiAgICAgICAgfTtcblxuICAgICAgICByZXR1cm4gdGhpcy5jYWxsQ3VzdG9tTWV0aG9kKCdnZXRGb3JTZWxlY3QnLCBwYXJhbXMsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLnJlc3VsdCA9PT0gdHJ1ZSAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAgICAgY2FsbGJhY2socmVzcG9uc2UuZGF0YSk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIGNhbGxiYWNrKGZhbHNlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEdldCBuZXR3b3JrIGZpbHRlcnMgZm9yIGRyb3Bkb3duIHNlbGVjdCBmaWx0ZXJlZCBieSBjYXRlZ29yaWVzXG4gICAgICogUmV0dXJucyBmaWx0ZXJzIHdpdGggJ3ZhbHVlJyBhbmQgJ3JlcHJlc2VudCcgZmllbGRzXG4gICAgICpcbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBjYWxsYmFjayAtIENhbGxiYWNrIGZ1bmN0aW9uIHRoYXQgcmVjZWl2ZXMgZGF0YSBhcnJheSBvciBmYWxzZSBvbiBlcnJvclxuICAgICAqIEBwYXJhbSB7QXJyYXl8c3RyaW5nfSBjYXRlZ29yaWVzIC0gRmlsdGVyIGNhdGVnb3JpZXM6ICdTSVAnLCAnSUFYJywgJ0FNSScsICdBUEknIChkZWZhdWx0OiBbJ1NJUCddKVxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gaW5jbHVkZUxvY2FsaG9zdCAtIEluY2x1ZGUgbG9jYWxob3N0IGZvciBBTUkvQVBJIGNhdGVnb3JpZXNcbiAgICAgKi9cbiAgICBnZXRGb3JTZWxlY3QoY2FsbGJhY2ssIGNhdGVnb3JpZXMgPSBbJ1NJUCddLCBpbmNsdWRlTG9jYWxob3N0ID0gZmFsc2UpIHtcbiAgICAgICAgY29uc3QgcGFyYW1zID0ge1xuICAgICAgICAgICAgY2F0ZWdvcmllczogY2F0ZWdvcmllc1xuICAgICAgICB9O1xuXG4gICAgICAgIC8vIEFkZCBpbmNsdWRlTG9jYWxob3N0IGZsYWcgZm9yIEFNSS9BUEkgY2F0ZWdvcmllc1xuICAgICAgICBpZiAoaW5jbHVkZUxvY2FsaG9zdCAmJiAoY2F0ZWdvcmllcy5pbmNsdWRlcygnQU1JJykgfHwgY2F0ZWdvcmllcy5pbmNsdWRlcygnQVBJJykpKSB7XG4gICAgICAgICAgICBwYXJhbXMuaW5jbHVkZUxvY2FsaG9zdCA9IHRydWU7XG4gICAgICAgIH1cblxuICAgICAgICByZXR1cm4gdGhpcy5jYWxsQ3VzdG9tTWV0aG9kKCdnZXRGb3JTZWxlY3QnLCBwYXJhbXMsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLnJlc3VsdCA9PT0gdHJ1ZSAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAgICAgY2FsbGJhY2socmVzcG9uc2UuZGF0YSk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIGNhbGxiYWNrKGZhbHNlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIG5ldHdvcmsgZmlsdGVyIGRyb3Bkb3duXG4gICAgICogQGRlcHJlY2F0ZWQgVXNlIE5ldHdvcmtGaWx0ZXJTZWxlY3RvciBtb2R1bGUgaW5zdGVhZCBmb3IgYmV0dGVyIGZ1bmN0aW9uYWxpdHlcbiAgICAgKlxuICAgICAqIEBwYXJhbSB7alF1ZXJ5fHN0cmluZ30gc2VsZWN0b3IgLSBEcm9wZG93biBzZWxlY3RvciBvciBqUXVlcnkgZWxlbWVudFxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBvcHRpb25zIC0gQ29uZmlndXJhdGlvbiBvcHRpb25zXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG9wdGlvbnMuY3VycmVudFZhbHVlIC0gQ3VycmVudCBzZWxlY3RlZCB2YWx1ZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBvcHRpb25zLnByb3ZpZGVyVHlwZSAtIFByb3ZpZGVyIHR5cGUgKCdTSVAnIG9yICdJQVgnKVxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IG9wdGlvbnMub25DaGFuZ2UgLSBPbiBjaGFuZ2UgY2FsbGJhY2tcbiAgICAgKiBAcmV0dXJucyB7alF1ZXJ5fSBJbml0aWFsaXplZCBkcm9wZG93biBlbGVtZW50XG4gICAgICovXG4gICAgaW5pdGlhbGl6ZURyb3Bkb3duKHNlbGVjdG9yLCBvcHRpb25zID0ge30pIHtcbiAgICAgICAgY29uc3QgJHNlbGVjdCA9IHR5cGVvZiBzZWxlY3RvciA9PT0gJ3N0cmluZycgPyAkKHNlbGVjdG9yKSA6IHNlbGVjdG9yO1xuICAgICAgICBpZiAoISRzZWxlY3QgfHwgJHNlbGVjdC5sZW5ndGggPT09IDApIHJldHVybiAkc2VsZWN0O1xuXG4gICAgICAgIGNvbnN0IGN1cnJlbnRWYWx1ZSA9IG9wdGlvbnMuY3VycmVudFZhbHVlIHx8ICdub25lJztcbiAgICAgICAgY29uc3QgY2F0ZWdvcmllcyA9IG9wdGlvbnMucHJvdmlkZXJUeXBlID09PSAnSUFYJyA/IFsnSUFYJ10gOiBbJ1NJUCddO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgU2VtYW50aWMgVUkgZHJvcGRvd24gZmlyc3RcbiAgICAgICAgJHNlbGVjdC5kcm9wZG93bih7XG4gICAgICAgICAgICBmb3JjZVNlbGVjdGlvbjogZmFsc2UsXG4gICAgICAgICAgICBvbkNoYW5nZTogKHZhbHVlKSA9PiB7XG4gICAgICAgICAgICAgICAgaWYgKG9wdGlvbnMub25DaGFuZ2UpIG9wdGlvbnMub25DaGFuZ2UodmFsdWUpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBHZXQgdGhlIHdyYXBwZXIgZWxlbWVudCBjcmVhdGVkIGJ5IEZvbWFudGljIFVJXG4gICAgICAgIGNvbnN0ICRkcm9wZG93biA9ICRzZWxlY3QucGFyZW50KCcudWkuZHJvcGRvd24nKTtcblxuICAgICAgICAvLyBTaG93IGxvYWRpbmcgc3RhdGUgb24gd3JhcHBlclxuICAgICAgICAkZHJvcGRvd24uYWRkQ2xhc3MoJ2xvYWRpbmcnKTtcblxuICAgICAgICAvLyBMb2FkIGRhdGEgYW5kIHBvcHVsYXRlIGRyb3Bkb3duXG4gICAgICAgIHRoaXMuZ2V0Rm9yU2VsZWN0KChkYXRhKSA9PiB7XG4gICAgICAgICAgICAvLyBSZW1vdmUgbG9hZGluZyBzdGF0ZSBmcm9tIHdyYXBwZXJcbiAgICAgICAgICAgICRkcm9wZG93bi5yZW1vdmVDbGFzcygnbG9hZGluZycpO1xuXG4gICAgICAgICAgICBpZiAoZGF0YSAmJiBBcnJheS5pc0FycmF5KGRhdGEpKSB7XG4gICAgICAgICAgICAgICAgLy8gQ2xlYXIgYW5kIHBvcHVsYXRlIG9wdGlvbnNcbiAgICAgICAgICAgICAgICAkc2VsZWN0LmVtcHR5KCk7XG4gICAgICAgICAgICAgICAgZGF0YS5mb3JFYWNoKGZpbHRlciA9PiB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFVzZSAncmVwcmVzZW50JyBmaWVsZCBmcm9tIG5ldyBBUEkgc3RydWN0dXJlXG4gICAgICAgICAgICAgICAgICAgICRzZWxlY3QuYXBwZW5kKGA8b3B0aW9uIHZhbHVlPVwiJHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZmlsdGVyLnZhbHVlKX1cIj4ke1NlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMoZmlsdGVyLnJlcHJlc2VudCl9PC9vcHRpb24+YCk7XG4gICAgICAgICAgICAgICAgfSk7XG5cbiAgICAgICAgICAgICAgICAvLyBTZXQgY3VycmVudCB2YWx1ZSBhbmQgcmVmcmVzaCBkcm9wZG93blxuICAgICAgICAgICAgICAgICRzZWxlY3QudmFsKGN1cnJlbnRWYWx1ZSk7XG4gICAgICAgICAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKCdyZWZyZXNoJyk7XG5cbiAgICAgICAgICAgICAgICAvLyBTZXQgc2VsZWN0ZWQgdmFsdWUgaWYgaXQgZXhpc3RzIGluIG9wdGlvbnNcbiAgICAgICAgICAgICAgICBpZiAoY3VycmVudFZhbHVlICYmICRzZWxlY3QuZmluZChgb3B0aW9uW3ZhbHVlPVwiJHtjdXJyZW50VmFsdWV9XCJdYCkubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgICAgICAgICAkZHJvcGRvd24uZHJvcGRvd24oJ3NldCBzZWxlY3RlZCcsIGN1cnJlbnRWYWx1ZSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAvLyBGYWxsYmFjayB0byBkZWZhdWx0IFwibm9uZVwiIG9wdGlvblxuICAgICAgICAgICAgICAgIGNvbnN0IG5vbmVUZXh0ID0gZ2xvYmFsVHJhbnNsYXRlLmV4X05vTmV0d29ya0ZpbHRlcjtcbiAgICAgICAgICAgICAgICAkc2VsZWN0LmVtcHR5KCkuYXBwZW5kKGA8b3B0aW9uIHZhbHVlPVwibm9uZVwiPjxpIGNsYXNzPVwiZ2xvYmUgaWNvblwiPjwvaT4gJHtub25lVGV4dH08L29wdGlvbj5gKTtcbiAgICAgICAgICAgICAgICAkc2VsZWN0LnZhbCgnbm9uZScpO1xuICAgICAgICAgICAgICAgICRkcm9wZG93bi5kcm9wZG93bigncmVmcmVzaCcpO1xuICAgICAgICAgICAgICAgICRkcm9wZG93bi5kcm9wZG93bignc2V0IHNlbGVjdGVkJywgJ25vbmUnKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSwgY2F0ZWdvcmllcyk7XG5cbiAgICAgICAgcmV0dXJuICRkcm9wZG93bjtcbiAgICB9XG5cbn0pO1xuXG4vLyBFeHBvcnQgYXMgcGFydCBvZiB3aW5kb3cgb2JqZWN0IGZvciB1c2UgaW4gb3RoZXIgbW9kdWxlc1xud2luZG93Lk5ldHdvcmtGaWx0ZXJzQVBJID0gTmV0d29ya0ZpbHRlcnNBUEk7Il0sIm1hcHBpbmdzIjoiOztBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUE7O0FBRUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtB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LEtBQUQsRUFBVztRQUNqQixJQUFJVCxPQUFPLENBQUNRLFFBQVosRUFBc0JSLE9BQU8sQ0FBQ1EsUUFBUixDQUFpQkMsS0FBakI7TUFDekI7SUFKWSxDQUFqQixFQVJ1QyxDQWV2Qzs7SUFDQSxJQUFNQyxTQUFTLEdBQUdULE9BQU8sQ0FBQ1UsTUFBUixDQUFlLGNBQWYsQ0FBbEIsQ0FoQnVDLENBa0J2Qzs7SUFDQUQsU0FBUyxDQUFDRSxRQUFWLENBQW1CLFNBQW5CLEVBbkJ1QyxDQXFCdkM7O0lBQ0EsS0FBSzNCLFlBQUwsQ0FBa0IsVUFBQ1UsSUFBRCxFQUFVO01BQ3hCO01BQ0FlLFNBQVMsQ0FBQ0csV0FBVixDQUFzQixTQUF0Qjs7TUFFQSxJQUFJbEIsSUFBSSxJQUFJbUIsS0FBSyxDQUFDQyxPQUFOLENBQWNwQixJQUFkLENBQVosRUFBaUM7UUFDN0I7UUFDQU0sT0FBTyxDQUFDZSxLQUFSO1FBQ0FyQixJQUFJLENBQUNzQixPQUFMLENBQWEsVUFBQUMsTUFBTSxFQUFJO1VBQ25CO1VBQ0FqQixPQUFPLENBQUNrQixNQUFSLDJCQUFpQ0MsYUFBYSxDQUFDQyxVQUFkLENBQXlCSCxNQUFNLENBQUNULEtBQWhDLENBQWpDLGdCQUE0RVcsYUFBYSxDQUFDRSw2QkFBZCxDQUE0Q0osTUFBTSxDQUFDSyxTQUFuRCxDQUE1RTtRQUNILENBSEQsRUFINkIsQ0FRN0I7O1FBQ0F0QixPQUFPLENBQUN1QixHQUFSLENBQVlwQixZQUFaO1FBQ0FNLFNBQVMsQ0FBQ0osUUFBVixDQUFtQixTQUFuQixFQVY2QixDQVk3Qjs7UUFDQSxJQUFJRixZQUFZLElBQUlILE9BQU8sQ0FBQ3dCLElBQVIsMEJBQThCckIsWUFBOUIsVUFBZ0RELE1BQWhELEdBQXlELENBQTdFLEVBQWdGO1VBQzVFTyxTQUFTLENBQUNKLFFBQVYsQ0FBbUIsY0FBbkIsRUFBbUNGLFlBQW5DO1FBQ0g7TUFDSixDQWhCRCxNQWdCTztRQUNIO1FBQ0EsSUFBTXNCLFFBQVEsR0FBR0MsZUFBZSxDQUFDQyxrQkFBakM7UUFDQTNCLE9BQU8sQ0FBQ2UsS0FBUixHQUFnQkcsTUFBaEIsK0RBQTBFTyxRQUExRTtRQUNBekIsT0FBTyxDQUFDdUIsR0FBUixDQUFZLE1BQVo7UUFDQWQsU0FBUyxDQUFDSixRQUFWLENBQW1CLFNBQW5CO1FBQ0FJLFNBQVMsQ0FBQ0osUUFBVixDQUFtQixjQUFuQixFQUFtQyxNQUFuQztNQUNIO0lBQ0osQ0E1QkQsRUE0QkdmLFVBNUJIO0lBOEJBLE9BQU9tQixTQUFQO0VBQ0g7QUFqSDRCLENBQWpDLEUsQ0FxSEE7O0FBQ0FtQixNQUFNLENBQUNoRCxpQkFBUCxHQUEyQkEsaUJBQTNCIiwiaWdub3JlTGlzdCI6W119