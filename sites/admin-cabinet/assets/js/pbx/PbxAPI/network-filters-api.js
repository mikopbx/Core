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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9QYnhBUEkvbmV0d29yay1maWx0ZXJzLWFwaS5qcyJdLCJuYW1lcyI6WyJOZXR3b3JrRmlsdGVyc0FQSSIsIlBieEFwaUNsaWVudCIsImVuZHBvaW50IiwiY3VzdG9tTWV0aG9kcyIsImdldEZvclNlbGVjdCIsIk9iamVjdCIsImFzc2lnbiIsImdldE5ldHdvcmtzRm9yU2VsZWN0IiwiY2FsbGJhY2siLCJwYXJhbXMiLCJjYXRlZ29yaWVzIiwiY2FsbEN1c3RvbU1ldGhvZCIsInJlc3BvbnNlIiwicmVzdWx0IiwiZGF0YSIsImluY2x1ZGVMb2NhbGhvc3QiLCJpbmNsdWRlcyIsImluaXRpYWxpemVEcm9wZG93biIsInNlbGVjdG9yIiwib3B0aW9ucyIsIiRzZWxlY3QiLCIkIiwibGVuZ3RoIiwiY3VycmVudFZhbHVlIiwicHJvdmlkZXJUeXBlIiwiZHJvcGRvd24iLCJmb3JjZVNlbGVjdGlvbiIsIm9uQ2hhbmdlIiwidmFsdWUiLCIkZHJvcGRvd24iLCJwYXJlbnQiLCJhZGRDbGFzcyIsInJlbW92ZUNsYXNzIiwiQXJyYXkiLCJpc0FycmF5IiwiZW1wdHkiLCJmb3JFYWNoIiwiZmlsdGVyIiwiYXBwZW5kIiwiU2VjdXJpdHlVdGlscyIsImVzY2FwZUh0bWwiLCJzYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyIsInJlcHJlc2VudCIsInZhbCIsImZpbmQiLCJub25lVGV4dCIsImdsb2JhbFRyYW5zbGF0ZSIsImV4X05vTmV0d29ya0ZpbHRlciIsIndpbmRvdyJdLCJtYXBwaW5ncyI6Ijs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBTUEsaUJBQWlCLEdBQUcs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ZSxDQUFDQyxrQkFBakM7QUFDQTNCLFFBQUFBLE9BQU8sQ0FBQ2UsS0FBUixHQUFnQkcsTUFBaEIsK0RBQTBFTyxRQUExRTtBQUNBekIsUUFBQUEsT0FBTyxDQUFDdUIsR0FBUixDQUFZLE1BQVo7QUFDQWQsUUFBQUEsU0FBUyxDQUFDSixRQUFWLENBQW1CLFNBQW5CO0FBQ0FJLFFBQUFBLFNBQVMsQ0FBQ0osUUFBVixDQUFtQixjQUFuQixFQUFtQyxNQUFuQztBQUNIO0FBQ0osS0E1QkQsRUE0QkdmLFVBNUJIO0FBOEJBLFdBQU9tQixTQUFQO0FBQ0g7QUFqSDRCLENBQWpDLEUsQ0FxSEE7O0FBQ0FtQixNQUFNLENBQUNoRCxpQkFBUCxHQUEyQkEsaUJBQTNCIiwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjUgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyogZ2xvYmFsIGdsb2JhbFJvb3RVcmwsIGdsb2JhbFRyYW5zbGF0ZSwgUGJ4QXBpLCBQYnhBcGlDbGllbnQsICQgKi9cblxuLyoqXG4gKiBOZXR3b3JrRmlsdGVyc0FQSSAtIFJFU1QgQVBJIHYzIGNsaWVudCBmb3IgbmV0d29yayBmaWx0ZXJzIG1hbmFnZW1lbnRcbiAqXG4gKiBQcm92aWRlcyBtZXRob2RzIHRvIGZldGNoIG5ldHdvcmsgZmlsdGVyIGRhdGEgZm9yIGRyb3Bkb3ducy5cbiAqXG4gKiBBUEkgcmVzcG9uc2UgZm9ybWF0OlxuICoge1xuICogICByZXN1bHQ6IHRydWUsXG4gKiAgIGRhdGE6IFtcbiAqICAgICB7IHZhbHVlOiAnbm9uZScsIHJlcHJlc2VudDogJzxpIGNsYXNzPVwiZ2xvYmUgaWNvblwiPjwvaT4gQWxsb3cgZnJvbSBhbnkgYWRkcmVzcycgfSxcbiAqICAgICB7IHZhbHVlOiAnMTIzJywgcmVwcmVzZW50OiAnPGkgY2xhc3M9XCJmaWx0ZXIgaWNvblwiPjwvaT4gT2ZmaWNlIE5ldHdvcmsgKDE5Mi4xNjguMS4wLzI0KScgfVxuICogICBdXG4gKiB9XG4gKlxuICogQGNsYXNzIE5ldHdvcmtGaWx0ZXJzQVBJXG4gKi9cbmNvbnN0IE5ldHdvcmtGaWx0ZXJzQVBJID0gbmV3IFBieEFwaUNsaWVudCh7XG4gICAgZW5kcG9pbnQ6ICcvcGJ4Y29yZS9hcGkvdjMvbmV0d29yay1maWx0ZXJzJyxcbiAgICBjdXN0b21NZXRob2RzOiB7XG4gICAgICAgIGdldEZvclNlbGVjdDogJzpnZXRGb3JTZWxlY3QnXG4gICAgfVxufSk7XG5cbi8vIEFkZCBtZXRob2QgYWxpYXNlcyB0byBOZXR3b3JrRmlsdGVyc0FQSVxuT2JqZWN0LmFzc2lnbihOZXR3b3JrRmlsdGVyc0FQSSwge1xuXG4gICAgLyoqXG4gICAgICogR2V0IGFsbCBuZXR3b3JrIGZpbHRlcnMgZm9yIGRyb3Bkb3duIHNlbGVjdFxuICAgICAqIFJldHVybnMgZmlsdGVycyB3aXRoICd2YWx1ZScgYW5kICdyZXByZXNlbnQnIGZpZWxkc1xuICAgICAqXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2FsbGJhY2sgLSBDYWxsYmFjayBmdW5jdGlvbiB0aGF0IHJlY2VpdmVzIGRhdGEgYXJyYXkgb3IgZmFsc2Ugb24gZXJyb3JcbiAgICAgKi9cbiAgICBnZXROZXR3b3Jrc0ZvclNlbGVjdChjYWxsYmFjaykge1xuICAgICAgICBjb25zdCBwYXJhbXMgPSB7XG4gICAgICAgICAgICBjYXRlZ29yaWVzOiBbJ1NJUCcsICdJQVgnLCAnQU1JJywgJ0FQSSddXG4gICAgICAgIH07XG5cbiAgICAgICAgcmV0dXJuIHRoaXMuY2FsbEN1c3RvbU1ldGhvZCgnZ2V0Rm9yU2VsZWN0JywgcGFyYW1zLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgPT09IHRydWUgJiYgcmVzcG9uc2UuZGF0YSkge1xuICAgICAgICAgICAgICAgIGNhbGxiYWNrKHJlc3BvbnNlLmRhdGEpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBjYWxsYmFjayhmYWxzZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBHZXQgbmV0d29yayBmaWx0ZXJzIGZvciBkcm9wZG93biBzZWxlY3QgZmlsdGVyZWQgYnkgY2F0ZWdvcmllc1xuICAgICAqIFJldHVybnMgZmlsdGVycyB3aXRoICd2YWx1ZScgYW5kICdyZXByZXNlbnQnIGZpZWxkc1xuICAgICAqXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gY2FsbGJhY2sgLSBDYWxsYmFjayBmdW5jdGlvbiB0aGF0IHJlY2VpdmVzIGRhdGEgYXJyYXkgb3IgZmFsc2Ugb24gZXJyb3JcbiAgICAgKiBAcGFyYW0ge0FycmF5fHN0cmluZ30gY2F0ZWdvcmllcyAtIEZpbHRlciBjYXRlZ29yaWVzOiAnU0lQJywgJ0lBWCcsICdBTUknLCAnQVBJJyAoZGVmYXVsdDogWydTSVAnXSlcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IGluY2x1ZGVMb2NhbGhvc3QgLSBJbmNsdWRlIGxvY2FsaG9zdCBmb3IgQU1JL0FQSSBjYXRlZ29yaWVzXG4gICAgICovXG4gICAgZ2V0Rm9yU2VsZWN0KGNhbGxiYWNrLCBjYXRlZ29yaWVzID0gWydTSVAnXSwgaW5jbHVkZUxvY2FsaG9zdCA9IGZhbHNlKSB7XG4gICAgICAgIGNvbnN0IHBhcmFtcyA9IHtcbiAgICAgICAgICAgIGNhdGVnb3JpZXM6IGNhdGVnb3JpZXNcbiAgICAgICAgfTtcblxuICAgICAgICAvLyBBZGQgaW5jbHVkZUxvY2FsaG9zdCBmbGFnIGZvciBBTUkvQVBJIGNhdGVnb3JpZXNcbiAgICAgICAgaWYgKGluY2x1ZGVMb2NhbGhvc3QgJiYgKGNhdGVnb3JpZXMuaW5jbHVkZXMoJ0FNSScpIHx8IGNhdGVnb3JpZXMuaW5jbHVkZXMoJ0FQSScpKSkge1xuICAgICAgICAgICAgcGFyYW1zLmluY2x1ZGVMb2NhbGhvc3QgPSB0cnVlO1xuICAgICAgICB9XG5cbiAgICAgICAgcmV0dXJuIHRoaXMuY2FsbEN1c3RvbU1ldGhvZCgnZ2V0Rm9yU2VsZWN0JywgcGFyYW1zLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgPT09IHRydWUgJiYgcmVzcG9uc2UuZGF0YSkge1xuICAgICAgICAgICAgICAgIGNhbGxiYWNrKHJlc3BvbnNlLmRhdGEpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBjYWxsYmFjayhmYWxzZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBuZXR3b3JrIGZpbHRlciBkcm9wZG93blxuICAgICAqIEBkZXByZWNhdGVkIFVzZSBOZXR3b3JrRmlsdGVyU2VsZWN0b3IgbW9kdWxlIGluc3RlYWQgZm9yIGJldHRlciBmdW5jdGlvbmFsaXR5XG4gICAgICpcbiAgICAgKiBAcGFyYW0ge2pRdWVyeXxzdHJpbmd9IHNlbGVjdG9yIC0gRHJvcGRvd24gc2VsZWN0b3Igb3IgalF1ZXJ5IGVsZW1lbnRcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gb3B0aW9ucyAtIENvbmZpZ3VyYXRpb24gb3B0aW9uc1xuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBvcHRpb25zLmN1cnJlbnRWYWx1ZSAtIEN1cnJlbnQgc2VsZWN0ZWQgdmFsdWVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gb3B0aW9ucy5wcm92aWRlclR5cGUgLSBQcm92aWRlciB0eXBlICgnU0lQJyBvciAnSUFYJylcbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBvcHRpb25zLm9uQ2hhbmdlIC0gT24gY2hhbmdlIGNhbGxiYWNrXG4gICAgICogQHJldHVybnMge2pRdWVyeX0gSW5pdGlhbGl6ZWQgZHJvcGRvd24gZWxlbWVudFxuICAgICAqL1xuICAgIGluaXRpYWxpemVEcm9wZG93bihzZWxlY3Rvciwgb3B0aW9ucyA9IHt9KSB7XG4gICAgICAgIGNvbnN0ICRzZWxlY3QgPSB0eXBlb2Ygc2VsZWN0b3IgPT09ICdzdHJpbmcnID8gJChzZWxlY3RvcikgOiBzZWxlY3RvcjtcbiAgICAgICAgaWYgKCEkc2VsZWN0IHx8ICRzZWxlY3QubGVuZ3RoID09PSAwKSByZXR1cm4gJHNlbGVjdDtcblxuICAgICAgICBjb25zdCBjdXJyZW50VmFsdWUgPSBvcHRpb25zLmN1cnJlbnRWYWx1ZSB8fCAnbm9uZSc7XG4gICAgICAgIGNvbnN0IGNhdGVnb3JpZXMgPSBvcHRpb25zLnByb3ZpZGVyVHlwZSA9PT0gJ0lBWCcgPyBbJ0lBWCddIDogWydTSVAnXTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIFNlbWFudGljIFVJIGRyb3Bkb3duIGZpcnN0XG4gICAgICAgICRzZWxlY3QuZHJvcGRvd24oe1xuICAgICAgICAgICAgZm9yY2VTZWxlY3Rpb246IGZhbHNlLFxuICAgICAgICAgICAgb25DaGFuZ2U6ICh2YWx1ZSkgPT4ge1xuICAgICAgICAgICAgICAgIGlmIChvcHRpb25zLm9uQ2hhbmdlKSBvcHRpb25zLm9uQ2hhbmdlKHZhbHVlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gR2V0IHRoZSB3cmFwcGVyIGVsZW1lbnQgY3JlYXRlZCBieSBGb21hbnRpYyBVSVxuICAgICAgICBjb25zdCAkZHJvcGRvd24gPSAkc2VsZWN0LnBhcmVudCgnLnVpLmRyb3Bkb3duJyk7XG5cbiAgICAgICAgLy8gU2hvdyBsb2FkaW5nIHN0YXRlIG9uIHdyYXBwZXJcbiAgICAgICAgJGRyb3Bkb3duLmFkZENsYXNzKCdsb2FkaW5nJyk7XG5cbiAgICAgICAgLy8gTG9hZCBkYXRhIGFuZCBwb3B1bGF0ZSBkcm9wZG93blxuICAgICAgICB0aGlzLmdldEZvclNlbGVjdCgoZGF0YSkgPT4ge1xuICAgICAgICAgICAgLy8gUmVtb3ZlIGxvYWRpbmcgc3RhdGUgZnJvbSB3cmFwcGVyXG4gICAgICAgICAgICAkZHJvcGRvd24ucmVtb3ZlQ2xhc3MoJ2xvYWRpbmcnKTtcblxuICAgICAgICAgICAgaWYgKGRhdGEgJiYgQXJyYXkuaXNBcnJheShkYXRhKSkge1xuICAgICAgICAgICAgICAgIC8vIENsZWFyIGFuZCBwb3B1bGF0ZSBvcHRpb25zXG4gICAgICAgICAgICAgICAgJHNlbGVjdC5lbXB0eSgpO1xuICAgICAgICAgICAgICAgIGRhdGEuZm9yRWFjaChmaWx0ZXIgPT4ge1xuICAgICAgICAgICAgICAgICAgICAvLyBVc2UgJ3JlcHJlc2VudCcgZmllbGQgZnJvbSBuZXcgQVBJIHN0cnVjdHVyZVxuICAgICAgICAgICAgICAgICAgICAkc2VsZWN0LmFwcGVuZChgPG9wdGlvbiB2YWx1ZT1cIiR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGZpbHRlci52YWx1ZSl9XCI+JHtTZWN1cml0eVV0aWxzLnNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKGZpbHRlci5yZXByZXNlbnQpfTwvb3B0aW9uPmApO1xuICAgICAgICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgICAgICAgLy8gU2V0IGN1cnJlbnQgdmFsdWUgYW5kIHJlZnJlc2ggZHJvcGRvd25cbiAgICAgICAgICAgICAgICAkc2VsZWN0LnZhbChjdXJyZW50VmFsdWUpO1xuICAgICAgICAgICAgICAgICRkcm9wZG93bi5kcm9wZG93bigncmVmcmVzaCcpO1xuXG4gICAgICAgICAgICAgICAgLy8gU2V0IHNlbGVjdGVkIHZhbHVlIGlmIGl0IGV4aXN0cyBpbiBvcHRpb25zXG4gICAgICAgICAgICAgICAgaWYgKGN1cnJlbnRWYWx1ZSAmJiAkc2VsZWN0LmZpbmQoYG9wdGlvblt2YWx1ZT1cIiR7Y3VycmVudFZhbHVlfVwiXWApLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgICAgICAgICAgJGRyb3Bkb3duLmRyb3Bkb3duKCdzZXQgc2VsZWN0ZWQnLCBjdXJyZW50VmFsdWUpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgLy8gRmFsbGJhY2sgdG8gZGVmYXVsdCBcIm5vbmVcIiBvcHRpb25cbiAgICAgICAgICAgICAgICBjb25zdCBub25lVGV4dCA9IGdsb2JhbFRyYW5zbGF0ZS5leF9Ob05ldHdvcmtGaWx0ZXI7XG4gICAgICAgICAgICAgICAgJHNlbGVjdC5lbXB0eSgpLmFwcGVuZChgPG9wdGlvbiB2YWx1ZT1cIm5vbmVcIj48aSBjbGFzcz1cImdsb2JlIGljb25cIj48L2k+ICR7bm9uZVRleHR9PC9vcHRpb24+YCk7XG4gICAgICAgICAgICAgICAgJHNlbGVjdC52YWwoJ25vbmUnKTtcbiAgICAgICAgICAgICAgICAkZHJvcGRvd24uZHJvcGRvd24oJ3JlZnJlc2gnKTtcbiAgICAgICAgICAgICAgICAkZHJvcGRvd24uZHJvcGRvd24oJ3NldCBzZWxlY3RlZCcsICdub25lJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0sIGNhdGVnb3JpZXMpO1xuXG4gICAgICAgIHJldHVybiAkZHJvcGRvd247XG4gICAgfVxuXG59KTtcblxuLy8gRXhwb3J0IGFzIHBhcnQgb2Ygd2luZG93IG9iamVjdCBmb3IgdXNlIGluIG90aGVyIG1vZHVsZXNcbndpbmRvdy5OZXR3b3JrRmlsdGVyc0FQSSA9IE5ldHdvcmtGaWx0ZXJzQVBJOyJdfQ==