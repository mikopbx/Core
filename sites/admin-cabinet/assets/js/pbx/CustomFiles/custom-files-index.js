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

/*
 * Custom Files table management module using unified base class
 *
 * Implements DataTable with Semantic UI following guidelines,
 * loads data via REST API v3, and follows MikoPBX standards.
 */

/* global globalRootUrl, customFilesAPI, globalTranslate, UserMessage, SemanticLocalization, PbxDataTableIndex */

/**
 * Module for handling interactions with the custom files table.
 * @module customFilesTable
 */
var customFilesTable = {
  /**
   * DataTable instance from base class
   */
  dataTableInstance: null,

  /**
   * jQuery object for the page length dropdown.
   * Resolved in initialize() — must not call $() at module-load time.
   */
  $pageLengthDropdown: null,

  /**
   * Initializes the custom files table, applying DataTable features and setting up event handlers.
   */
  initialize: function initialize() {
    customFilesTable.$pageLengthDropdown = $('#page-length-select'); // Initialize dropdown for page length selection

    customFilesTable.initializePageLengthDropdown(); // Create instance of base class with Custom Files specific configuration

    this.dataTableInstance = new PbxDataTableIndex({
      tableId: 'custom-files-table',
      apiModule: customFilesAPI,
      apiMethod: 'getRecords',
      // Use the standard method name
      routePrefix: 'custom-files',
      showSuccessMessages: false,
      // Silent operation - following MikoPBX standards
      showInfo: true,
      // Show DataTable info for pagination
      actionButtons: ['edit', 'delete'],
      // Edit and delete buttons for custom files
      translations: {
        deleteError: globalTranslate.cf_ImpossibleToDeleteFile,
        deleteDisabledTooltip: globalTranslate.cf_CannotDeleteSystemFile
      },
      // Custom delete permission check - only allow delete for custom mode files
      customDeletePermissionCheck: function customDeletePermissionCheck(row) {
        // Only allow deletion of files with mode === 'custom'
        return row.mode === 'custom';
      },
      dataTableOptions: {
        paging: true,
        // Enable pagination
        pageLength: customFilesTable.calculatePageLength(),
        // Calculate initial page length
        lengthMenu: [[25, 100], [25, 100]],
        // Page size options - simplified
        lengthChange: false,
        // We use custom dropdown instead of built-in
        pagingType: 'simple_numbers',
        // Show page numbers
        searching: true,
        // Enable searching functionality
        dom: 'rtip' // Remove filter (f) and length (l) from DOM, keep only processing (r), table (t), info (i), pagination (p)

      },
      columns: [{
        data: 'filepath',
        render: function render(data, type, row) {
          if (type === 'display') {
            return SecurityUtils.escapeHtml(data) || '—';
          }

          return SecurityUtils.escapeHtml(data);
        }
      }, {
        data: 'mode',
        className: 'collapsing',
        render: function render(data, type, row) {
          if (type === 'display') {
            // Translate mode values
            var modeKey = 'cf_FileActions' + (data || 'None').charAt(0).toUpperCase() + (data || 'none').slice(1);
            return globalTranslate[modeKey] || SecurityUtils.escapeHtml(data) || '—';
          }

          return SecurityUtils.escapeHtml(data);
        }
      }, {
        data: 'description',
        className: 'hide-on-mobile',
        orderable: false,
        render: function render(data, type, row) {
          if (type === 'display') {
            if (!data) {
              return '—';
            } // If description is long, show it in a popup


            if (data.length > 80) {
              return "<div class=\"ui basic icon button popuped\" data-content=\"".concat(SecurityUtils.escapeHtml(data), "\" data-variation=\"wide\">\n                                            <i class=\"file text icon\"></i>\n                                        </div>");
            }

            return SecurityUtils.escapeHtml(data);
          }

          return SecurityUtils.escapeHtml(data);
        }
      }],
      onDrawCallback: function onDrawCallback() {
        // Initialize popups for long descriptions
        this.$table.find('.popuped').popup({
          position: 'top right',
          variation: 'wide',
          hoverable: true,
          delay: {
            show: 300,
            hide: 100
          }
        });
      }
    }); // Initialize the base class

    this.dataTableInstance.initialize();
  },

  /**
   * Initialize the page length dropdown with Semantic UI
   */
  initializePageLengthDropdown: function initializePageLengthDropdown() {
    // Get saved page length from localStorage
    var savedPageLength = localStorage.getItem('customFilesTablePageLength'); // Set initial value of dropdown

    if (savedPageLength && savedPageLength !== 'auto') {
      customFilesTable.$pageLengthDropdown.dropdown('set selected', savedPageLength);
    } // Initialize Semantic UI dropdown with change handler


    customFilesTable.$pageLengthDropdown.dropdown({
      onChange: function onChange(pageLength) {
        if (pageLength === 'auto') {
          pageLength = customFilesTable.calculatePageLength();
          localStorage.removeItem('customFilesTablePageLength');
        } else {
          localStorage.setItem('customFilesTablePageLength', pageLength);
        } // Update DataTable page length if it's initialized


        if (customFilesTable.dataTableInstance && customFilesTable.dataTableInstance.dataTable) {
          customFilesTable.dataTableInstance.dataTable.page.len(pageLength).draw();
        }
      }
    }); // Prevent dropdown from closing the search input

    customFilesTable.$pageLengthDropdown.on('click', function (event) {
      event.stopPropagation();
    }); // Start the search when clicking on the icon

    $('#search-icon').on('click', function () {
      $('#global-search').focus();
    }); // Handle search input

    $('#global-search').on('keyup change', function () {
      var searchValue = $(this).val(); // Use DataTables built-in search

      if (customFilesTable.dataTableInstance && customFilesTable.dataTableInstance.dataTable) {
        customFilesTable.dataTableInstance.dataTable.search(searchValue).draw();
      }
    });
  },

  /**
   * Calculate optimal page length based on window height.
   * Uses a conservative estimate since the table container is hidden at init time.
   * Subtracts one extra row to guarantee pagination fits without scrolling.
   * @returns {number} The calculated page length
   */
  calculatePageLength: function calculatePageLength() {
    // User preference takes priority
    var savedPageLength = localStorage.getItem('customFilesTablePageLength');

    if (savedPageLength && savedPageLength !== 'auto') {
      return parseInt(savedPageLength, 10);
    }

    var windowHeight = window.innerHeight;
    var rowHeight = 38; // Very compact table row height including borders and sub-pixel gaps
    // 450 accounts for: top menu, page header, controls row, thead, pagination, info, version footer
    // On large screens (>1080) margins/paddings scale up, so we add proportional overhead

    var overhead = 450 + Math.max(0, windowHeight - 1080) * 0.15;
    return Math.max(Math.floor((windowHeight - overhead) / rowHeight), 8);
  }
}; // Initialize the custom files table when the document is ready.

$(document).ready(function () {
  customFilesTable.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9DdXN0b21GaWxlcy9jdXN0b20tZmlsZXMtaW5kZXguanMiXSwibmFtZXMiOlsiY3VzdG9tRmlsZXNUYWJsZSIsImRhdGFUYWJsZUluc3RhbmNlIiwiJHBhZ2VMZW5ndGhEcm9wZG93biIsImluaXRpYWxpemUiLCIkIiwiaW5pdGlhbGl6ZVBhZ2VMZW5ndGhEcm9wZG93biIsIlBieERhdGFUYWJsZUluZGV4IiwidGFibGVJZCIsImFwaU1vZHVsZSIsImN1c3RvbUZpbGVzQVBJIiwiYXBpTWV0aG9kIiwicm91dGVQcmVmaXgiLCJzaG93U3VjY2Vzc01lc3NhZ2VzIiwic2hvd0luZm8iLCJhY3Rpb25CdXR0b25zIiwidHJhbnNsYXRpb25zIiwiZGVsZXRlRXJyb3IiLCJnbG9iYWxUcmFuc2xhdGUiLCJjZl9JbXBvc3NpYmxlVG9EZWxldGVGaWxlIiwiZGVsZXRlRGlzYWJsZWRUb29sdGlwIiwiY2ZfQ2Fubm90RGVsZXRlU3lzdGVtRmlsZSIsImN1c3RvbURlbGV0ZVBlcm1pc3Npb25DaGVjayIsInJvdyIsIm1vZGUiLCJkYXRhVGFibGVPcHRpb25zIiwicGFnaW5nIiwicGFnZUxlbmd0aCIsImNhbGN1bGF0ZVBhZ2VMZW5ndGgiLCJsZW5ndGhNZW51IiwibGVuZ3RoQ2hhbmdlIiwicGFnaW5nVHlwZSIsInNlYXJjaGluZyIsImRvbSIsImNvbHVtbnMiLCJkYXRhIiwicmVuZGVyIiwidHlwZSIsIlNlY3VyaXR5VXRpbHMiLCJlc2NhcGVIdG1sIiwiY2xhc3NOYW1lIiwibW9kZUtleSIsImNoYXJBdCIsInRvVXBwZXJDYXNlIiwic2xpY2UiLCJvcmRlcmFibGUiLCJsZW5ndGgiLCJvbkRyYXdDYWxsYmFjayIsIiR0YWJsZSIsImZpbmQiLCJwb3B1cCIsInBvc2l0aW9uIiwidmFyaWF0aW9uIiwiaG92ZXJhYmxlIiwiZGVsYXkiLCJzaG93IiwiaGlkZSIsInNhdmVkUGFnZUxlbmd0aCIsImxvY2FsU3RvcmFnZSIsImdldEl0ZW0iLCJkcm9wZG93biIsIm9uQ2hhbmdlIiwicmVtb3ZlSXRlbSIsInNldEl0ZW0iLCJkYXRhVGFibGUiLCJwYWdlIiwibGVuIiwiZHJhdyIsIm9uIiwiZXZlbnQiLCJzdG9wUHJvcGFnYXRpb24iLCJmb2N1cyIsInNlYXJjaFZhbHVlIiwidmFsIiwic2VhcmNoIiwicGFyc2VJbnQiLCJ3aW5kb3dIZWlnaHQiLCJ3aW5kb3ciLCJpbm5lckhlaWdodCIsInJvd0hlaWdodCIsIm92ZXJoZWFkIiwiTWF0aCIsIm1heCIsImZsb29yIiwiZG9jdW1lbnQiLCJyZWFkeSJdLCJtYXBwaW5ncyI6Ijs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTs7QUFFQTs7QUFFQTtBQUNBO0FBQ0E7QUFDQTtBQUNBLElBQU1BLGdCQUFnQixHQUFHO0FBQ3JCO0FBQ0o7QUFDQTtBQUNJQyxFQUFBQSxpQkFBaUIsRUFBRSxJQUpFOztBQU1yQjtBQUNKO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSxtQkFBbUIsRUFBRSxJQVZBOztBQVlyQjtBQUNKO0FBQ0E7QUFDSUMsRUFBQUEsVUFmcUIsd0JBZVI7QUFDVEgsSUFBQUEsZ0JBQWdCLENBQUNFLG1CQUFqQixHQUF1Q0UsQ0FBQyxDQUFDLHFCQUFELENBQXhDLENBRFMsQ0FHVDs7QUFDQUosSUFBQUEsZ0JBQWdCLENBQUNLLDRCQUFqQixHQUpTLENBTVQ7O0FBQ0EsU0FBS0osaUJBQUwsR0FBeUIsSUFBSUssaUJBQUosQ0FBc0I7QUFDM0NDLE1BQUFBLE9BQU8sRUFBRSxvQkFEa0M7QUFFM0NDLE1BQUFBLFNBQVMsRUFBRUMsY0FGZ0M7QUFHM0NDLE1BQUFBLFNBQVMsRUFBRSxZQUhnQztBQUdsQjtBQUN6QkMsTUFBQUEsV0FBVyxFQUFFLGNBSjhCO0FBSzNDQyxNQUFBQSxtQkFBbUIsRUFBRSxLQUxzQjtBQUtmO0FBQzVCQyxNQUFBQSxRQUFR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LEdBL0pvQjs7QUFpS3JCO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNJdkMsRUFBQUEsbUJBdktxQixpQ0F1S0M7QUFDbEI7QUFDQSxRQUFNNkIsZUFBZSxHQUFHQyxZQUFZLENBQUNDLE9BQWIsQ0FBcUIsNEJBQXJCLENBQXhCOztBQUNBLFFBQUlGLGVBQWUsSUFBSUEsZUFBZSxLQUFLLE1BQTNDLEVBQW1EO0FBQy9DLGFBQU9rQixRQUFRLENBQUNsQixlQUFELEVBQWtCLEVBQWxCLENBQWY7QUFDSDs7QUFFRCxRQUFNbUIsWUFBWSxHQUFHQyxNQUFNLENBQUNDLFdBQTVCO0FBQ0EsUUFBTUMsU0FBUyxHQUFHLEVBQWxCLENBUmtCLENBUUk7QUFFdEI7QUFDQTs7QUFDQSxRQUFNQyxRQUFRLEdBQUcsTUFBTUMsSUFBSSxDQUFDQyxHQUFMLENBQVMsQ0FBVCxFQUFZTixZQUFZLEdBQUcsSUFBM0IsSUFBbUMsSUFBMUQ7QUFFQSxXQUFPSyxJQUFJLENBQUNDLEdBQUwsQ0FBU0QsSUFBSSxDQUFDRSxLQUFMLENBQVcsQ0FBQ1AsWUFBWSxHQUFHSSxRQUFoQixJQUE0QkQsU0FBdkMsQ0FBVCxFQUE0RCxDQUE1RCxDQUFQO0FBQ0g7QUF0TG9CLENBQXpCLEMsQ0F5TEE7O0FBQ0ExRSxDQUFDLENBQUMrRSxRQUFELENBQUQsQ0FBWUMsS0FBWixDQUFrQixZQUFNO0FBQ3BCcEYsRUFBQUEsZ0JBQWdCLENBQUNHLFVBQWpCO0FBQ0gsQ0FGRCIsInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDI1IEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qXG4gKiBDdXN0b20gRmlsZXMgdGFibGUgbWFuYWdlbWVudCBtb2R1bGUgdXNpbmcgdW5pZmllZCBiYXNlIGNsYXNzXG4gKlxuICogSW1wbGVtZW50cyBEYXRhVGFibGUgd2l0aCBTZW1hbnRpYyBVSSBmb2xsb3dpbmcgZ3VpZGVsaW5lcyxcbiAqIGxvYWRzIGRhdGEgdmlhIFJFU1QgQVBJIHYzLCBhbmQgZm9sbG93cyBNaWtvUEJYIHN0YW5kYXJkcy5cbiAqL1xuXG4vKiBnbG9iYWwgZ2xvYmFsUm9vdFVybCwgY3VzdG9tRmlsZXNBUEksIGdsb2JhbFRyYW5zbGF0ZSwgVXNlck1lc3NhZ2UsIFNlbWFudGljTG9jYWxpemF0aW9uLCBQYnhEYXRhVGFibGVJbmRleCAqL1xuXG4vKipcbiAqIE1vZHVsZSBmb3IgaGFuZGxpbmcgaW50ZXJhY3Rpb25zIHdpdGggdGhlIGN1c3RvbSBmaWxlcyB0YWJsZS5cbiAqIEBtb2R1bGUgY3VzdG9tRmlsZXNUYWJsZVxuICovXG5jb25zdCBjdXN0b21GaWxlc1RhYmxlID0ge1xuICAgIC8qKlxuICAgICAqIERhdGFUYWJsZSBpbnN0YW5jZSBmcm9tIGJhc2UgY2xhc3NcbiAgICAgKi9cbiAgICBkYXRhVGFibGVJbnN0YW5jZTogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIGpRdWVyeSBvYmplY3QgZm9yIHRoZSBwYWdlIGxlbmd0aCBkcm9wZG93bi5cbiAgICAgKiBSZXNvbHZlZCBpbiBpbml0aWFsaXplKCkg4oCUIG11c3Qgbm90IGNhbGwgJCgpIGF0IG1vZHVsZS1sb2FkIHRpbWUuXG4gICAgICovXG4gICAgJHBhZ2VMZW5ndGhEcm9wZG93bjogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemVzIHRoZSBjdXN0b20gZmlsZXMgdGFibGUsIGFwcGx5aW5nIERhdGFUYWJsZSBmZWF0dXJlcyBhbmQgc2V0dGluZyB1cCBldmVudCBoYW5kbGVycy5cbiAgICAgKi9cbiAgICBpbml0aWFsaXplKCkge1xuICAgICAgICBjdXN0b21GaWxlc1RhYmxlLiRwYWdlTGVuZ3RoRHJvcGRvd24gPSAkKCcjcGFnZS1sZW5ndGgtc2VsZWN0Jyk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBkcm9wZG93biBmb3IgcGFnZSBsZW5ndGggc2VsZWN0aW9uXG4gICAgICAgIGN1c3RvbUZpbGVzVGFibGUuaW5pdGlhbGl6ZVBhZ2VMZW5ndGhEcm9wZG93bigpO1xuXG4gICAgICAgIC8vIENyZWF0ZSBpbnN0YW5jZSBvZiBiYXNlIGNsYXNzIHdpdGggQ3VzdG9tIEZpbGVzIHNwZWNpZmljIGNvbmZpZ3VyYXRpb25cbiAgICAgICAgdGhpcy5kYXRhVGFibGVJbnN0YW5jZSA9IG5ldyBQYnhEYXRhVGFibGVJbmRleCh7XG4gICAgICAgICAgICB0YWJsZUlkOiAnY3VzdG9tLWZpbGVzLXRhYmxlJyxcbiAgICAgICAgICAgIGFwaU1vZHVsZTogY3VzdG9tRmlsZXNBUEksXG4gICAgICAgICAgICBhcGlNZXRob2Q6ICdnZXRSZWNvcmRzJywgLy8gVXNlIHRoZSBzdGFuZGFyZCBtZXRob2QgbmFtZVxuICAgICAgICAgICAgcm91dGVQcmVmaXg6ICdjdXN0b20tZmlsZXMnLFxuICAgICAgICAgICAgc2hvd1N1Y2Nlc3NNZXNzYWdlczogZmFsc2UsIC8vIFNpbGVudCBvcGVyYXRpb24gLSBmb2xsb3dpbmcgTWlrb1BCWCBzdGFuZGFyZHNcbiAgICAgICAgICAgIHNob3dJbmZvOiB0cnVlLCAvLyBTaG93IERhdGFUYWJsZSBpbmZvIGZvciBwYWdpbmF0aW9uXG4gICAgICAgICAgICBhY3Rpb25CdXR0b25zOiBbJ2VkaXQnLCAnZGVsZXRlJ10sIC8vIEVkaXQgYW5kIGRlbGV0ZSBidXR0b25zIGZvciBjdXN0b20gZmlsZXNcbiAgICAgICAgICAgIHRyYW5zbGF0aW9uczoge1xuICAgICAgICAgICAgICAgIGRlbGV0ZUVycm9yOiBnbG9iYWxUcmFuc2xhdGUuY2ZfSW1wb3NzaWJsZVRvRGVsZXRlRmlsZSxcbiAgICAgICAgICAgICAgICBkZWxldGVEaXNhYmxlZFRvb2x0aXA6IGdsb2JhbFRyYW5zbGF0ZS5jZl9DYW5ub3REZWxldGVTeXN0ZW1GaWxlXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgLy8gQ3VzdG9tIGRlbGV0ZSBwZXJtaXNzaW9uIGNoZWNrIC0gb25seSBhbGxvdyBkZWxldGUgZm9yIGN1c3RvbSBtb2RlIGZpbGVzXG4gICAgICAgICAgICBjdXN0b21EZWxldGVQZXJtaXNzaW9uQ2hlY2s6IChyb3cpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBPbmx5IGFsbG93IGRlbGV0aW9uIG9mIGZpbGVzIHdpdGggbW9kZSA9PT0gJ2N1c3RvbSdcbiAgICAgICAgICAgICAgICByZXR1cm4gcm93Lm1vZGUgPT09ICdjdXN0b20nO1xuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGRhdGFUYWJsZU9wdGlvbnM6IHtcbiAgICAgICAgICAgICAgICBwYWdpbmc6IHRydWUsIC8vIEVuYWJsZSBwYWdpbmF0aW9uXG4gICAgICAgICAgICAgICAgcGFnZUxlbmd0aDogY3VzdG9tRmlsZXNUYWJsZS5jYWxjdWxhdGVQYWdlTGVuZ3RoKCksIC8vIENhbGN1bGF0ZSBpbml0aWFsIHBhZ2UgbGVuZ3RoXG4gICAgICAgICAgICAgICAgbGVuZ3RoTWVudTogW1syNSwgMTAwXSwgWzI1LCAxMDBdXSwgLy8gUGFnZSBzaXplIG9wdGlvbnMgLSBzaW1wbGlmaWVkXG4gICAgICAgICAgICAgICAgbGVuZ3RoQ2hhbmdlOiBmYWxzZSwgLy8gV2UgdXNlIGN1c3RvbSBkcm9wZG93biBpbnN0ZWFkIG9mIGJ1aWx0LWluXG4gICAgICAgICAgICAgICAgcGFnaW5nVHlwZTogJ3NpbXBsZV9udW1iZXJzJywgLy8gU2hvdyBwYWdlIG51bWJlcnNcbiAgICAgICAgICAgICAgICBzZWFyY2hpbmc6IHRydWUsIC8vIEVuYWJsZSBzZWFyY2hpbmcgZnVuY3Rpb25hbGl0eVxuICAgICAgICAgICAgICAgIGRvbTogJ3J0aXAnIC8vIFJlbW92ZSBmaWx0ZXIgKGYpIGFuZCBsZW5ndGggKGwpIGZyb20gRE9NLCBrZWVwIG9ubHkgcHJvY2Vzc2luZyAociksIHRhYmxlICh0KSwgaW5mbyAoaSksIHBhZ2luYXRpb24gKHApXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgY29sdW1uczogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgZGF0YTogJ2ZpbGVwYXRoJyxcbiAgICAgICAgICAgICAgICAgICAgcmVuZGVyOiBmdW5jdGlvbihkYXRhLCB0eXBlLCByb3cpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmICh0eXBlID09PSAnZGlzcGxheScpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGRhdGEpIHx8ICfigJQnO1xuICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChkYXRhKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICBkYXRhOiAnbW9kZScsXG4gICAgICAgICAgICAgICAgICAgIGNsYXNzTmFtZTogJ2NvbGxhcHNpbmcnLFxuICAgICAgICAgICAgICAgICAgICByZW5kZXI6IGZ1bmN0aW9uKGRhdGEsIHR5cGUsIHJvdykge1xuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHR5cGUgPT09ICdkaXNwbGF5Jykge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIFRyYW5zbGF0ZSBtb2RlIHZhbHVlc1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0IG1vZGVLZXkgPSAnY2ZfRmlsZUFjdGlvbnMnICsgKGRhdGEgfHwgJ05vbmUnKS5jaGFyQXQoMCkudG9VcHBlckNhc2UoKSArIChkYXRhIHx8ICdub25lJykuc2xpY2UoMSk7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIGdsb2JhbFRyYW5zbGF0ZVttb2RlS2V5XSB8fCBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZGF0YSkgfHwgJ+KAlCc7XG4gICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGRhdGEpO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIGRhdGE6ICdkZXNjcmlwdGlvbicsXG4gICAgICAgICAgICAgICAgICAgIGNsYXNzTmFtZTogJ2hpZGUtb24tbW9iaWxlJyxcbiAgICAgICAgICAgICAgICAgICAgb3JkZXJhYmxlOiBmYWxzZSxcbiAgICAgICAgICAgICAgICAgICAgcmVuZGVyOiBmdW5jdGlvbihkYXRhLCB0eXBlLCByb3cpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmICh0eXBlID09PSAnZGlzcGxheScpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAoIWRhdGEpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuICfigJQnO1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIElmIGRlc2NyaXB0aW9uIGlzIGxvbmcsIHNob3cgaXQgaW4gYSBwb3B1cFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChkYXRhLmxlbmd0aCA+IDgwKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiBgPGRpdiBjbGFzcz1cInVpIGJhc2ljIGljb24gYnV0dG9uIHBvcHVwZWRcIiBkYXRhLWNvbnRlbnQ9XCIke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChkYXRhKX1cIiBkYXRhLXZhcmlhdGlvbj1cIndpZGVcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJmaWxlIHRleHQgaWNvblwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5gO1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZGF0YSk7XG4gICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGRhdGEpO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIG9uRHJhd0NhbGxiYWNrOiBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIHBvcHVwcyBmb3IgbG9uZyBkZXNjcmlwdGlvbnNcbiAgICAgICAgICAgICAgICB0aGlzLiR0YWJsZS5maW5kKCcucG9wdXBlZCcpLnBvcHVwKHtcbiAgICAgICAgICAgICAgICAgICAgcG9zaXRpb246ICd0b3AgcmlnaHQnLFxuICAgICAgICAgICAgICAgICAgICB2YXJpYXRpb246ICd3aWRlJyxcbiAgICAgICAgICAgICAgICAgICAgaG92ZXJhYmxlOiB0cnVlLFxuICAgICAgICAgICAgICAgICAgICBkZWxheToge1xuICAgICAgICAgICAgICAgICAgICAgICAgc2hvdzogMzAwLFxuICAgICAgICAgICAgICAgICAgICAgICAgaGlkZTogMTAwXG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIHRoZSBiYXNlIGNsYXNzXG4gICAgICAgIHRoaXMuZGF0YVRhYmxlSW5zdGFuY2UuaW5pdGlhbGl6ZSgpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHRoZSBwYWdlIGxlbmd0aCBkcm9wZG93biB3aXRoIFNlbWFudGljIFVJXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVBhZ2VMZW5ndGhEcm9wZG93bigpIHtcbiAgICAgICAgLy8gR2V0IHNhdmVkIHBhZ2UgbGVuZ3RoIGZyb20gbG9jYWxTdG9yYWdlXG4gICAgICAgIGNvbnN0IHNhdmVkUGFnZUxlbmd0aCA9IGxvY2FsU3RvcmFnZS5nZXRJdGVtKCdjdXN0b21GaWxlc1RhYmxlUGFnZUxlbmd0aCcpO1xuXG4gICAgICAgIC8vIFNldCBpbml0aWFsIHZhbHVlIG9mIGRyb3Bkb3duXG4gICAgICAgIGlmIChzYXZlZFBhZ2VMZW5ndGggJiYgc2F2ZWRQYWdlTGVuZ3RoICE9PSAnYXV0bycpIHtcbiAgICAgICAgICAgIGN1c3RvbUZpbGVzVGFibGUuJHBhZ2VMZW5ndGhEcm9wZG93bi5kcm9wZG93bignc2V0IHNlbGVjdGVkJywgc2F2ZWRQYWdlTGVuZ3RoKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEluaXRpYWxpemUgU2VtYW50aWMgVUkgZHJvcGRvd24gd2l0aCBjaGFuZ2UgaGFuZGxlclxuICAgICAgICBjdXN0b21GaWxlc1RhYmxlLiRwYWdlTGVuZ3RoRHJvcGRvd24uZHJvcGRvd24oe1xuICAgICAgICAgICAgb25DaGFuZ2UocGFnZUxlbmd0aCkge1xuICAgICAgICAgICAgICAgIGlmIChwYWdlTGVuZ3RoID09PSAnYXV0bycpIHtcbiAgICAgICAgICAgICAgICAgICAgcGFnZUxlbmd0aCA9IGN1c3RvbUZpbGVzVGFibGUuY2FsY3VsYXRlUGFnZUxlbmd0aCgpO1xuICAgICAgICAgICAgICAgICAgICBsb2NhbFN0b3JhZ2UucmVtb3ZlSXRlbSgnY3VzdG9tRmlsZXNUYWJsZVBhZ2VMZW5ndGgnKTtcbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICBsb2NhbFN0b3JhZ2Uuc2V0SXRlbSgnY3VzdG9tRmlsZXNUYWJsZVBhZ2VMZW5ndGgnLCBwYWdlTGVuZ3RoKTtcbiAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAvLyBVcGRhdGUgRGF0YVRhYmxlIHBhZ2UgbGVuZ3RoIGlmIGl0J3MgaW5pdGlhbGl6ZWRcbiAgICAgICAgICAgICAgICBpZiAoY3VzdG9tRmlsZXNUYWJsZS5kYXRhVGFibGVJbnN0YW5jZSAmJiBjdXN0b21GaWxlc1RhYmxlLmRhdGFUYWJsZUluc3RhbmNlLmRhdGFUYWJsZSkge1xuICAgICAgICAgICAgICAgICAgICBjdXN0b21GaWxlc1RhYmxlLmRhdGFUYWJsZUluc3RhbmNlLmRhdGFUYWJsZS5wYWdlLmxlbihwYWdlTGVuZ3RoKS5kcmF3KCk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBQcmV2ZW50IGRyb3Bkb3duIGZyb20gY2xvc2luZyB0aGUgc2VhcmNoIGlucHV0XG4gICAgICAgIGN1c3RvbUZpbGVzVGFibGUuJHBhZ2VMZW5ndGhEcm9wZG93bi5vbignY2xpY2snLCBmdW5jdGlvbihldmVudCkge1xuICAgICAgICAgICAgZXZlbnQuc3RvcFByb3BhZ2F0aW9uKCk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFN0YXJ0IHRoZSBzZWFyY2ggd2hlbiBjbGlja2luZyBvbiB0aGUgaWNvblxuICAgICAgICAkKCcjc2VhcmNoLWljb24nKS5vbignY2xpY2snLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgICQoJyNnbG9iYWwtc2VhcmNoJykuZm9jdXMoKTtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gSGFuZGxlIHNlYXJjaCBpbnB1dFxuICAgICAgICAkKCcjZ2xvYmFsLXNlYXJjaCcpLm9uKCdrZXl1cCBjaGFuZ2UnLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIGNvbnN0IHNlYXJjaFZhbHVlID0gJCh0aGlzKS52YWwoKTtcbiAgICAgICAgICAgIC8vIFVzZSBEYXRhVGFibGVzIGJ1aWx0LWluIHNlYXJjaFxuICAgICAgICAgICAgaWYgKGN1c3RvbUZpbGVzVGFibGUuZGF0YVRhYmxlSW5zdGFuY2UgJiYgY3VzdG9tRmlsZXNUYWJsZS5kYXRhVGFibGVJbnN0YW5jZS5kYXRhVGFibGUpIHtcbiAgICAgICAgICAgICAgICBjdXN0b21GaWxlc1RhYmxlLmRhdGFUYWJsZUluc3RhbmNlLmRhdGFUYWJsZS5zZWFyY2goc2VhcmNoVmFsdWUpLmRyYXcoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENhbGN1bGF0ZSBvcHRpbWFsIHBhZ2UgbGVuZ3RoIGJhc2VkIG9uIHdpbmRvdyBoZWlnaHQuXG4gICAgICogVXNlcyBhIGNvbnNlcnZhdGl2ZSBlc3RpbWF0ZSBzaW5jZSB0aGUgdGFibGUgY29udGFpbmVyIGlzIGhpZGRlbiBhdCBpbml0IHRpbWUuXG4gICAgICogU3VidHJhY3RzIG9uZSBleHRyYSByb3cgdG8gZ3VhcmFudGVlIHBhZ2luYXRpb24gZml0cyB3aXRob3V0IHNjcm9sbGluZy5cbiAgICAgKiBAcmV0dXJucyB7bnVtYmVyfSBUaGUgY2FsY3VsYXRlZCBwYWdlIGxlbmd0aFxuICAgICAqL1xuICAgIGNhbGN1bGF0ZVBhZ2VMZW5ndGgoKSB7XG4gICAgICAgIC8vIFVzZXIgcHJlZmVyZW5jZSB0YWtlcyBwcmlvcml0eVxuICAgICAgICBjb25zdCBzYXZlZFBhZ2VMZW5ndGggPSBsb2NhbFN0b3JhZ2UuZ2V0SXRlbSgnY3VzdG9tRmlsZXNUYWJsZVBhZ2VMZW5ndGgnKTtcbiAgICAgICAgaWYgKHNhdmVkUGFnZUxlbmd0aCAmJiBzYXZlZFBhZ2VMZW5ndGggIT09ICdhdXRvJykge1xuICAgICAgICAgICAgcmV0dXJuIHBhcnNlSW50KHNhdmVkUGFnZUxlbmd0aCwgMTApO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3Qgd2luZG93SGVpZ2h0ID0gd2luZG93LmlubmVySGVpZ2h0O1xuICAgICAgICBjb25zdCByb3dIZWlnaHQgPSAzODsgLy8gVmVyeSBjb21wYWN0IHRhYmxlIHJvdyBoZWlnaHQgaW5jbHVkaW5nIGJvcmRlcnMgYW5kIHN1Yi1waXhlbCBnYXBzXG5cbiAgICAgICAgLy8gNDUwIGFjY291bnRzIGZvcjogdG9wIG1lbnUsIHBhZ2UgaGVhZGVyLCBjb250cm9scyByb3csIHRoZWFkLCBwYWdpbmF0aW9uLCBpbmZvLCB2ZXJzaW9uIGZvb3RlclxuICAgICAgICAvLyBPbiBsYXJnZSBzY3JlZW5zICg+MTA4MCkgbWFyZ2lucy9wYWRkaW5ncyBzY2FsZSB1cCwgc28gd2UgYWRkIHByb3BvcnRpb25hbCBvdmVyaGVhZFxuICAgICAgICBjb25zdCBvdmVyaGVhZCA9IDQ1MCArIE1hdGgubWF4KDAsIHdpbmRvd0hlaWdodCAtIDEwODApICogMC4xNTtcblxuICAgICAgICByZXR1cm4gTWF0aC5tYXgoTWF0aC5mbG9vcigod2luZG93SGVpZ2h0IC0gb3ZlcmhlYWQpIC8gcm93SGVpZ2h0KSwgOCk7XG4gICAgfVxufTtcblxuLy8gSW5pdGlhbGl6ZSB0aGUgY3VzdG9tIGZpbGVzIHRhYmxlIHdoZW4gdGhlIGRvY3VtZW50IGlzIHJlYWR5LlxuJChkb2N1bWVudCkucmVhZHkoKCkgPT4ge1xuICAgIGN1c3RvbUZpbGVzVGFibGUuaW5pdGlhbGl6ZSgpO1xufSk7XG4iXX0=