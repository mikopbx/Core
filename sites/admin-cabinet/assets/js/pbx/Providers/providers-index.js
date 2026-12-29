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

/* global globalRootUrl, globalTranslate, ProvidersAPI, SipProvidersAPI, IaxProvidersAPI, SecurityUtils, SemanticLocalization, PbxDataTableIndex, UserMessage, ProviderStatusMonitor */

/**
 * Object for managing providers table
 *
 * @module providers
 */
var providers = {
  /**
   * DataTable instance from base class
   */
  dataTableInstance: null,

  /**
   * Delete modal form.
   * Resolved in initialize() — must not call $() at module-load time.
   */
  $deleteModalForm: null,

  /**
   * Initialize the object
   */
  initialize: function initialize() {
    providers.$deleteModalForm = $('#delete-modal-form'); // Initialize delete modal

    providers.$deleteModalForm.modal(); // Initialize the providers table with REST API

    this.initializeDataTable();
  },

  /**
   * Initialize DataTable using base class
   */
  initializeDataTable: function initializeDataTable() {
    var _this = this;

    // Create instance of base class with Providers specific configuration
    this.dataTableInstance = new PbxDataTableIndex({
      tableId: 'providers-table',
      apiModule: ProvidersAPI,
      routePrefix: 'providers',
      showSuccessMessages: false,
      actionButtons: ['edit', 'copy', 'delete'],
      // Include copy button for providers
      ajaxData: {
        includeDisabled: 'true' // Always include disabled providers in admin panel

      },
      translations: {
        deleteError: globalTranslate.pr_ImpossibleToDeleteProvider
      },
      onDataLoaded: this.onDataLoaded.bind(this),
      onDrawCallback: this.onDrawCallback.bind(this),
      onAfterDelete: this.onAfterDeleteSuccess.bind(this),
      // Callback after successful deletion
      order: [[0, 'asc']],
      // Default sorting by status (enabled first)
      columns: [{
        // Enable/disable checkbox column
        data: 'disabled',
        orderable: true,
        searchable: false,
        className: 'collapsing',
        render: function render(data, type, row) {
          if (type === 'sort' || type === 'type') {
            // Return 0 for enabled, 1 for disabled for sorting
            return row.disabled ? 1 : 0;
          }

          var checked = !row.disabled ? 'checked' : '';
          return "\n                            <div class=\"ui fitted toggle checkbox\">\n                                <input type=\"checkbox\" ".concat(checked, " />\n                                <label></label>\n                            </div>\n                        ");
        }
      }, {
        // Status column
        data: null,
        orderable: false,
        searchable: false,
        className: 'center aligned collapsing provider-status',
        render: function render() {
          return '<i class="spinner loading icon"></i>';
        }
      }, {
        // Provider name column - display what comes from server
        data: 'represent',
        className: 'collapsing',
        render: function render(data, type, row) {
          if (type === 'display') {
            // Use SecurityUtils.sanitizeForDisplay with less strict mode for provider icons
            var tmpRepresentation = window.SecurityUtils.sanitizeForDisplay(data || '', false); // Limit the displayed length to 80 characters

            var safeRepresentation = tmpRepresentation.length > 80 ? tmpRepresentation.slice(0, 77) + '...' : tmpRepresentation;
            return "<span>".concat(safeRepresentation, "</span><br><span class=\"features failure\"></span>");
          } // For search and other operations: DataTables decodes this text through innerHTML


          return SecurityUtils.sanitizeObjectRepresentations([data, row.note, row.type].filter(Boolean).join(' '));
        }
      }, {
        // Host column
        data: 'host',
        className: 'hide-on-mobile',
        render: function render(data) {
          var host = window.SecurityUtils.escapeHtml(data || '');
          return "<span>".concat(host, "</span>");
        }
      }, {
        // Username column
        data: 'username',
        className: 'hide-on-mobile',
        render: function render(data) {
          var username = window.SecurityUtils.escapeHtml(data || '');
          return "<span>".concat(username, "</span>");
        }
      }],
      // Custom URL generator for modify/edit actions
      getModifyUrl: function getModifyUrl(recordId) {
        var data = this.dataTable.rows().data().toArray();
        var record = data.find(function (r) {
          return r.id === recordId;
        });

        if (record) {
          var type = record.type.toLowerCase();
          return "".concat(globalRootUrl, "providers/modify").concat(type, "/").concat(recordId);
        }

        return null;
      },
      // Custom delete handler to use correct API based on provider type
      customDeleteHandler: function customDeleteHandler(recordId, callback) {
        var data = this.dataTable.rows().data().toArray();
        var record = data.find(function (r) {
          return r.id === recordId;
        });

        if (record) {
          // Use type-specific API for deletion
          var apiModule = record.type === 'SIP' ? SipProvidersAPI : IaxProvidersAPI;
          apiModule.deleteRecord(recordId, callback);
        } else {
          // Record not found in table data
          callback({
            result: false,
            messages: {
              error: ['Provider not found in table']
            }
          });
        }
      }
    }); // Initialize the base class

    this.dataTableInstance.initialize(); // Initialize provider status monitor if available

    if (typeof ProviderStatusMonitor !== 'undefined') {
      ProviderStatusMonitor.initialize(); // Request initial status after table loads

      setTimeout(function () {
        _this.requestInitialStatus();
      }, 500);
    }
  },

  /**
   * Callback when data is loaded
   * @param {Object} response - The API response
   */
  onDataLoaded: function onDataLoaded(response) {
    // Extract data from response
    var data = response.data || [];
    var hasProviders = data.length > 0;

    if (hasProviders) {
      // Show table and buttons
      $('#providers-table-container').show();
      $('#add-buttons-group').show();
      $('#empty-table-placeholder').hide();
    } else {
      // Show empty placeholder
      $('#providers-table-container').hide();
      $('#add-buttons-group').hide();
      $('#empty-table-placeholder').show();
    }
  },

  /**
   * Callback after table draw is complete
   */
  onDrawCallback: function onDrawCallback() {
    // Move add buttons group to DataTables wrapper (next to search)
    var $addButtonsGroup = $('#add-buttons-group');
    var $wrapper = $('#providers-table_wrapper');
    var $leftColumn = $wrapper.find('.eight.wide.column').first();

    if ($addButtonsGroup.length && $leftColumn.length) {
      $leftColumn.append($addButtonsGroup); // Show buttons only if table has data

      var hasData = $('#providers-table').DataTable().data().any();

      if (hasData) {
        $addButtonsGroup.show();
      }
    } // Add row data attributes for each provider


    $('#providers-table tbody tr').each(function () {
      var data = $('#providers-table').DataTable().row(this).data();

      if (data) {
        $(this).attr('id', data.id);
        $(this).attr('data-value', 'modify' + data.type.toLowerCase());
        $(this).attr('data-links', data.links || 'false');
        $(this).addClass('provider-row'); // Add disability class to specific cells if provider is disabled

        if (data.disabled) {
          // Add disability and disabled classes to data cells (not checkbox and actions)
          $(this).find('td').each(function (index) {
            var $td = $(this);
            var totalColumns = $(this).parent().find('td').length; // Skip first column (checkbox) and last column (actions)

            if (index > 0 && index < totalColumns - 1) {
              $td.addClass('disability disabled');
            }
          });
        }
      }
    }); // Initialize enable/disable checkboxes

    this.initializeCheckboxes(); // Refresh ProviderStatusMonitor cache after DOM changes

    if (typeof ProviderStatusMonitor !== 'undefined' && ProviderStatusMonitor.refreshCache) {
      ProviderStatusMonitor.refreshCache();
    }
  },

  /**
   * Initialize enable/disable checkboxes
   */
  initializeCheckboxes: function initializeCheckboxes() {
    $('.provider-row .checkbox').checkbox({
      onChecked: function onChecked() {
        var _this2 = this;

        var providerId = $(this).closest('tr').attr('id');
        var type = $(this).closest('tr').attr('data-value'); // Build data object - extract actual type from data-value (remove 'modify' prefix)

        var actualType = type.replace(/^modify/i, '').toUpperCase();
        var data = {
          id: providerId,
          type: actualType,
          disabled: false
        }; // Use REST API v3 to update provider status

        ProvidersAPI.updateStatus(providerId, data, function (response) {
          if (response.result) {
            // Remove disability classes from cells
            $("#".concat(providerId, " td")).removeClass('disability disabled');
          } else {
            // Revert checkbox
            $(_this2).checkbox('set unchecked');
            UserMessage.showMultiString(response.messages);
          }
        });
      },
      onUnchecked: function onUnchecked() {
        var _this3 = this;

        var providerId = $(this).closest('tr').attr('id');
        var type = $(this).closest('tr').attr('data-value'); // Build data object - extract actual type from data-value (remove 'modify' prefix)

        var actualType = type.replace(/^modify/i, '').toUpperCase();
        var data = {
          id: providerId,
          type: actualType,
          disabled: true
        }; // Use REST API v3 to update provider status

        ProvidersAPI.updateStatus(providerId, data, function (response) {
          if (response.result) {
            // Add disability and disabled classes to data cells
            $("#".concat(providerId, " td")).each(function (index) {
              var totalColumns = $("#".concat(providerId, " td")).length; // Skip first column (checkbox) and last column (actions)

              if (index > 0 && index < totalColumns - 1) {
                $(this).addClass('disability disabled');
              }
            });
          } else {
            // Revert checkbox
            $(_this3).checkbox('set checked');
            UserMessage.showMultiString(response.messages);
          }
        });
      }
    });
  },

  /**
   * Callback after successful provider deletion
   * Restores provider statuses after table reload
   */
  onAfterDeleteSuccess: function onAfterDeleteSuccess() {
    var _this4 = this;

    // Request fresh provider statuses after deletion
    setTimeout(function () {
      _this4.requestInitialStatus();
    }, 300);
  },

  /**
   * Request initial provider status on page load
   */
  requestInitialStatus: function requestInitialStatus() {
    ProvidersAPI.getStatuses(function (response) {
      // Manually trigger status update
      if (response && response.data && typeof ProviderStatusMonitor !== 'undefined') {
        ProviderStatusMonitor.updateAllProviderStatuses(response.data);
      }
    });
  }
};
/**
 * Initialize providers on document ready
 */

$(document).ready(function () {
  providers.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9Qcm92aWRlcnMvcHJvdmlkZXJzLWluZGV4LmpzIl0sIm5hbWVzIjpbInByb3ZpZGVycyIsImRhdGFUYWJsZUluc3RhbmNlIiwiJGRlbGV0ZU1vZGFsRm9ybSIsImluaXRpYWxpemUiLCIkIiwibW9kYWwiLCJpbml0aWFsaXplRGF0YVRhYmxlIiwiUGJ4RGF0YVRhYmxlSW5kZXgiLCJ0YWJsZUlkIiwiYXBpTW9kdWxlIiwiUHJvdmlkZXJzQVBJIiwicm91dGVQcmVmaXgiLCJzaG93U3VjY2Vzc01lc3NhZ2VzIiwiYWN0aW9uQnV0dG9ucyIsImFqYXhEYXRhIiwiaW5jbHVkZURpc2FibGVkIiwidHJhbnNsYXRpb25zIiwiZGVsZXRlRXJyb3IiLCJnbG9iYWxUcmFuc2xhdGUiLCJwcl9JbXBvc3NpYmxlVG9EZWxldGVQcm92aWRlciIsIm9uRGF0YUxvYWRlZCIsImJpbmQiLCJvbkRyYXdDYWxsYmFjayIsIm9uQWZ0ZXJEZWxldGUiLCJvbkFmdGVyRGVsZXRlU3VjY2VzcyIsIm9yZGVyIiwiY29sdW1ucyIsImRhdGEiLCJvcmRlcmFibGUiLCJzZWFyY2hhYmxlIiwiY2xhc3NOYW1lIiwicmVuZGVyIiwidHlwZSIsInJvdyIsImRpc2FibGVkIiwiY2hlY2tlZCIsInRtcFJlcHJlc2VudGF0aW9uIiwid2luZG93IiwiU2VjdXJpdHlVdGlscyIsInNhbml0aXplRm9yRGlzcGxheSIsInNhZmVSZXByZXNlbnRhdGlvbiIsImxlbmd0aCIsInNsaWNlIiwic2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMiLCJub3RlIiwiZmlsdGVyIiwiQm9vbGVhbiIsImpvaW4iLCJob3N0IiwiZXNjYXBlSHRtbCIsInVzZXJuYW1lIiwiZ2V0TW9kaWZ5VXJsIiwicmVjb3JkSWQiLCJkYXRhVGFibGUiLCJyb3dzIiwidG9BcnJheSIsInJlY29yZCIsImZpbmQiLCJyIiwiaWQiLCJ0b0xvd2VyQ2FzZSIsImdsb2JhbFJvb3RVcmwiLCJjdXN0b21EZWxldGVIYW5kbGVyIiwiY2FsbGJhY2siLCJTaXBQcm92aWRlcnNBUEkiLCJJYXhQcm92aWRlcnNBUEkiLCJkZWxldGVSZWNvcmQiLCJyZXN1bHQiLCJtZXNzYWdlcyIsImVycm9yIiwiUHJvdmlkZXJTdGF0dXNNb25pdG9yIiwic2V0VGltZW91dCIsInJlcXVlc3RJbml0aWFsU3RhdHVzIiwicmVzcG9uc2UiLCJoYXNQcm92aWRlcnMiLCJzaG93IiwiaGlkZSIsIiRhZGRCdXR0b25zR3JvdXAiLCIkd3JhcHBlciIsIiRsZWZ0Q29sdW1uIiwiZmlyc3QiLCJhcHBlbmQiLCJoYXNEYXRhIiwiRGF0YVRhYmxlIiwiYW55IiwiZWFjaCIsImF0dHIiLCJsaW5rcyIsImFkZENsYXNzIiwiaW5kZXgiLCIkdGQiLCJ0b3RhbENvbHVtbnMiLCJwYXJlbnQiLCJpbml0aWFsaXplQ2hlY2tib3hlcyIsInJlZnJlc2hDYWNoZSIsImNoZWNrYm94Iiwib25DaGVja2VkIiwicHJvdmlkZXJJZCIsImNsb3Nlc3QiLCJhY3R1YWxUeXBlIiwicmVwbGFjZSIsInRvVXBwZXJDYXNlIiwidXBkYXRlU3RhdHVzIiwicmVtb3ZlQ2xhc3MiLCJVc2VyTWVzc2FnZSIsInNob3dNdWx0aVN0cmluZyIsIm9uVW5jaGVja2VkIiwiZ2V0U3RhdHVzZXMiLCJ1cGRhdGVBbGxQcm92aWRlclN0YXR1c2VzIiwiZG9jdW1lbnQiLCJyZWFkeSJdLCJtYXBwaW5ncyI6Ijs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFNQSxTQUFTLEdBQUc7QUFDZDtBQUNKO0FBQ0E7QUFDSUMsRUFBQUEsaUJBQWlCLEVBQUUsSUFKTDs7QUFNZDtBQUNKO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSxnQkFBZ0IsRUFBRSxJQVZKOztBQVlkO0FBQ0o7QUFDQTtBQUNJQyxFQUFBQSxVQWZjLHdCQWVEO0FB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RTtBQUMzRUEsUUFBQUEscUJBQXFCLENBQUNzQyx5QkFBdEIsQ0FBZ0RuQyxRQUFRLENBQUM5QyxJQUF6RDtBQUNIO0FBQ0osS0FMRDtBQU1IO0FBelRhLENBQWxCO0FBNFRBO0FBQ0E7QUFDQTs7QUFDQXZCLENBQUMsQ0FBQ3lHLFFBQUQsQ0FBRCxDQUFZQyxLQUFaLENBQWtCLFlBQU07QUFDcEI5RyxFQUFBQSxTQUFTLENBQUNHLFVBQVY7QUFDSCxDQUZEIiwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjUgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyogZ2xvYmFsIGdsb2JhbFJvb3RVcmwsIGdsb2JhbFRyYW5zbGF0ZSwgUHJvdmlkZXJzQVBJLCBTaXBQcm92aWRlcnNBUEksIElheFByb3ZpZGVyc0FQSSwgU2VjdXJpdHlVdGlscywgU2VtYW50aWNMb2NhbGl6YXRpb24sIFBieERhdGFUYWJsZUluZGV4LCBVc2VyTWVzc2FnZSwgUHJvdmlkZXJTdGF0dXNNb25pdG9yICovXG5cbi8qKlxuICogT2JqZWN0IGZvciBtYW5hZ2luZyBwcm92aWRlcnMgdGFibGVcbiAqXG4gKiBAbW9kdWxlIHByb3ZpZGVyc1xuICovXG5jb25zdCBwcm92aWRlcnMgPSB7XG4gICAgLyoqXG4gICAgICogRGF0YVRhYmxlIGluc3RhbmNlIGZyb20gYmFzZSBjbGFzc1xuICAgICAqL1xuICAgIGRhdGFUYWJsZUluc3RhbmNlOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogRGVsZXRlIG1vZGFsIGZvcm0uXG4gICAgICogUmVzb2x2ZWQgaW4gaW5pdGlhbGl6ZSgpIOKAlCBtdXN0IG5vdCBjYWxsICQoKSBhdCBtb2R1bGUtbG9hZCB0aW1lLlxuICAgICAqL1xuICAgICRkZWxldGVNb2RhbEZvcm06IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHRoZSBvYmplY3RcbiAgICAgKi9cbiAgICBpbml0aWFsaXplKCkge1xuICAgICAgICBwcm92aWRlcnMuJGRlbGV0ZU1vZGFsRm9ybSA9ICQoJyNkZWxldGUtbW9kYWwtZm9ybScpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgZGVsZXRlIG1vZGFsXG4gICAgICAgIHByb3ZpZGVycy4kZGVsZXRlTW9kYWxGb3JtLm1vZGFsKCk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIHRoZSBwcm92aWRlcnMgdGFibGUgd2l0aCBSRVNUIEFQSVxuICAgICAgICB0aGlzLmluaXRpYWxpemVEYXRhVGFibGUoKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgRGF0YVRhYmxlIHVzaW5nIGJhc2UgY2xhc3NcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRGF0YVRhYmxlKCkge1xuICAgICAgICAvLyBDcmVhdGUgaW5zdGFuY2Ugb2YgYmFzZSBjbGFzcyB3aXRoIFByb3ZpZGVycyBzcGVjaWZpYyBjb25maWd1cmF0aW9uXG4gICAgICAgIHRoaXMuZGF0YVRhYmxlSW5zdGFuY2UgPSBuZXcgUGJ4RGF0YVRhYmxlSW5kZXgoe1xuICAgICAgICAgICAgdGFibGVJZDogJ3Byb3ZpZGVycy10YWJsZScsXG4gICAgICAgICAgICBhcGlNb2R1bGU6IFByb3ZpZGVyc0FQSSxcbiAgICAgICAgICAgIHJvdXRlUHJlZml4OiAncHJvdmlkZXJzJyxcbiAgICAgICAgICAgIHNob3dTdWNjZXNzTWVzc2FnZXM6IGZhbHNlLFxuICAgICAgICAgICAgYWN0aW9uQnV0dG9uczogWydlZGl0JywgJ2NvcHknLCAnZGVsZXRlJ10sIC8vIEluY2x1ZGUgY29weSBidXR0b24gZm9yIHByb3ZpZGVyc1xuICAgICAgICAgICAgYWpheERhdGE6IHtcbiAgICAgICAgICAgICAgICBpbmNsdWRlRGlzYWJsZWQ6ICd0cnVlJyAgLy8gQWx3YXlzIGluY2x1ZGUgZGlzYWJsZWQgcHJvdmlkZXJzIGluIGFkbWluIHBhbmVsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgdHJhbnNsYXRpb25zOiB7XG4gICAgICAgICAgICAgICAgZGVsZXRlRXJyb3I6IGdsb2JhbFRyYW5zbGF0ZS5wcl9JbXBvc3NpYmxlVG9EZWxldGVQcm92aWRlclxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIG9uRGF0YUxvYWRlZDogdGhpcy5vbkRhdGFMb2FkZWQuYmluZCh0aGlzKSxcbiAgICAgICAgICAgIG9uRHJhd0NhbGxiYWNrOiB0aGlzLm9uRHJhd0NhbGxiYWNrLmJpbmQodGhpcyksXG4gICAgICAgICAgICBvbkFmdGVyRGVsZXRlOiB0aGlzLm9uQWZ0ZXJEZWxldGVTdWNjZXNzLmJpbmQodGhpcyksIC8vIENhbGxiYWNrIGFmdGVyIHN1Y2Nlc3NmdWwgZGVsZXRpb25cbiAgICAgICAgICAgIG9yZGVyOiBbWzAsICdhc2MnXV0sIC8vIERlZmF1bHQgc29ydGluZyBieSBzdGF0dXMgKGVuYWJsZWQgZmlyc3QpXG4gICAgICAgICAgICBjb2x1bW5zOiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICAvLyBFbmFibGUvZGlzYWJsZSBjaGVja2JveCBjb2x1bW5cbiAgICAgICAgICAgICAgICAgICAgZGF0YTogJ2Rpc2FibGVkJyxcbiAgICAgICAgICAgICAgICAgICAgb3JkZXJhYmxlOiB0cnVlLFxuICAgICAgICAgICAgICAgICAgICBzZWFyY2hhYmxlOiBmYWxzZSxcbiAgICAgICAgICAgICAgICAgICAgY2xhc3NOYW1lOiAnY29sbGFwc2luZycsXG4gICAgICAgICAgICAgICAgICAgIHJlbmRlcihkYXRhLCB0eXBlLCByb3cpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGlmICh0eXBlID09PSAnc29ydCcgfHwgdHlwZSA9PT0gJ3R5cGUnKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gUmV0dXJuIDAgZm9yIGVuYWJsZWQsIDEgZm9yIGRpc2FibGVkIGZvciBzb3J0aW5nXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHJvdy5kaXNhYmxlZCA/IDEgOiAwO1xuICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAgICAgY29uc3QgY2hlY2tlZCA9ICFyb3cuZGlzYWJsZWQgPyAnY2hlY2tlZCcgOiAnJztcbiAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiBgXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIGZpdHRlZCB0b2dnbGUgY2hlY2tib3hcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJjaGVja2JveFwiICR7Y2hlY2tlZH0gLz5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGxhYmVsPjwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICBgO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFN0YXR1cyBjb2x1bW5cbiAgICAgICAgICAgICAgICAgICAgZGF0YTogbnVsbCxcbiAgICAgICAgICAgICAgICAgICAgb3JkZXJhYmxlOiBmYWxzZSxcbiAgICAgICAgICAgICAgICAgICAgc2VhcmNoYWJsZTogZmFsc2UsXG4gICAgICAgICAgICAgICAgICAgIGNsYXNzTmFtZTogJ2NlbnRlciBhbGlnbmVkIGNvbGxhcHNpbmcgcHJvdmlkZXItc3RhdHVzJyxcbiAgICAgICAgICAgICAgICAgICAgcmVuZGVyKCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuICc8aSBjbGFzcz1cInNwaW5uZXIgbG9hZGluZyBpY29uXCI+PC9pPic7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gUHJvdmlkZXIgbmFtZSBjb2x1bW4gLSBkaXNwbGF5IHdoYXQgY29tZXMgZnJvbSBzZXJ2ZXJcbiAgICAgICAgICAgICAgICAgICAgZGF0YTogJ3JlcHJlc2VudCcsXG4gICAgICAgICAgICAgICAgICAgIGNsYXNzTmFtZTogJ2NvbGxhcHNpbmcnLFxuICAgICAgICAgICAgICAgICAgICByZW5kZXIoZGF0YSwgdHlwZSwgcm93KSB7XG4gICAgICAgICAgICAgICAgICAgICAgICBpZiAodHlwZSA9PT0gJ2Rpc3BsYXknKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gVXNlIFNlY3VyaXR5VXRpbHMuc2FuaXRpemVGb3JEaXNwbGF5IHdpdGggbGVzcyBzdHJpY3QgbW9kZSBmb3IgcHJvdmlkZXIgaWNvbnNcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zdCB0bXBSZXByZXNlbnRhdGlvbiA9IHdpbmRvdy5TZWN1cml0eVV0aWxzLnNhbml0aXplRm9yRGlzcGxheShkYXRhIHx8ICcnLCBmYWxzZSk7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gTGltaXQgdGhlIGRpc3BsYXllZCBsZW5ndGggdG8gODAgY2hhcmFjdGVyc1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0IHNhZmVSZXByZXNlbnRhdGlvbj0gdG1wUmVwcmVzZW50YXRpb24ubGVuZ3RoID4gODAgPyB0bXBSZXByZXNlbnRhdGlvbi5zbGljZSgwLCA3NykgKyAnLi4uJyA6IHRtcFJlcHJlc2VudGF0aW9uO1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiBgPHNwYW4+JHtzYWZlUmVwcmVzZW50YXRpb259PC9zcGFuPjxicj48c3BhbiBjbGFzcz1cImZlYXR1cmVzIGZhaWx1cmVcIj48L3NwYW4+YDtcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgICAgICAgICAgLy8gRm9yIHNlYXJjaCBhbmQgb3RoZXIgb3BlcmF0aW9uczogRGF0YVRhYmxlcyBkZWNvZGVzIHRoaXMgdGV4dCB0aHJvdWdoIGlubmVySFRNTFxuICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIFNlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMoW2RhdGEsIHJvdy5ub3RlLCByb3cudHlwZV0uZmlsdGVyKEJvb2xlYW4pLmpvaW4oJyAnKSk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gSG9zdCBjb2x1bW5cbiAgICAgICAgICAgICAgICAgICAgZGF0YTogJ2hvc3QnLFxuICAgICAgICAgICAgICAgICAgICBjbGFzc05hbWU6ICdoaWRlLW9uLW1vYmlsZScsXG4gICAgICAgICAgICAgICAgICAgIHJlbmRlcihkYXRhKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICBjb25zdCBob3N0ID0gd2luZG93LlNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChkYXRhIHx8ICcnKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiBgPHNwYW4+JHtob3N0fTwvc3Bhbj5gO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFVzZXJuYW1lIGNvbHVtblxuICAgICAgICAgICAgICAgICAgICBkYXRhOiAndXNlcm5hbWUnLFxuICAgICAgICAgICAgICAgICAgICBjbGFzc05hbWU6ICdoaWRlLW9uLW1vYmlsZScsXG4gICAgICAgICAgICAgICAgICAgIHJlbmRlcihkYXRhKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICBjb25zdCB1c2VybmFtZSA9IHdpbmRvdy5TZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZGF0YSB8fCAnJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gYDxzcGFuPiR7dXNlcm5hbWV9PC9zcGFuPmA7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgLy8gQ3VzdG9tIFVSTCBnZW5lcmF0b3IgZm9yIG1vZGlmeS9lZGl0IGFjdGlvbnNcbiAgICAgICAgICAgIGdldE1vZGlmeVVybChyZWNvcmRJZCkge1xuICAgICAgICAgICAgICAgIGNvbnN0IGRhdGEgPSB0aGlzLmRhdGFUYWJsZS5yb3dzKCkuZGF0YSgpLnRvQXJyYXkoKTtcbiAgICAgICAgICAgICAgICBjb25zdCByZWNvcmQgPSBkYXRhLmZpbmQociA9PiByLmlkID09PSByZWNvcmRJZCk7XG4gICAgICAgICAgICAgICAgaWYgKHJlY29yZCkge1xuICAgICAgICAgICAgICAgICAgICBjb25zdCB0eXBlID0gcmVjb3JkLnR5cGUudG9Mb3dlckNhc2UoKTtcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIGAke2dsb2JhbFJvb3RVcmx9cHJvdmlkZXJzL21vZGlmeSR7dHlwZX0vJHtyZWNvcmRJZH1gO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAvLyBDdXN0b20gZGVsZXRlIGhhbmRsZXIgdG8gdXNlIGNvcnJlY3QgQVBJIGJhc2VkIG9uIHByb3ZpZGVyIHR5cGVcbiAgICAgICAgICAgIGN1c3RvbURlbGV0ZUhhbmRsZXIocmVjb3JkSWQsIGNhbGxiYWNrKSB7XG4gICAgICAgICAgICAgICAgY29uc3QgZGF0YSA9IHRoaXMuZGF0YVRhYmxlLnJvd3MoKS5kYXRhKCkudG9BcnJheSgpO1xuICAgICAgICAgICAgICAgIGNvbnN0IHJlY29yZCA9IGRhdGEuZmluZChyID0+IHIuaWQgPT09IHJlY29yZElkKTtcbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICBpZiAocmVjb3JkKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFVzZSB0eXBlLXNwZWNpZmljIEFQSSBmb3IgZGVsZXRpb25cbiAgICAgICAgICAgICAgICAgICAgY29uc3QgYXBpTW9kdWxlID0gcmVjb3JkLnR5cGUgPT09ICdTSVAnID8gU2lwUHJvdmlkZXJzQVBJIDogSWF4UHJvdmlkZXJzQVBJO1xuICAgICAgICAgICAgICAgICAgICBhcGlNb2R1bGUuZGVsZXRlUmVjb3JkKHJlY29yZElkLCBjYWxsYmFjayk7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gUmVjb3JkIG5vdCBmb3VuZCBpbiB0YWJsZSBkYXRhXG4gICAgICAgICAgICAgICAgICAgIGNhbGxiYWNrKHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgICAgICAgICAgICAgICAgICAgICBtZXNzYWdlczoge2Vycm9yOiBbJ1Byb3ZpZGVyIG5vdCBmb3VuZCBpbiB0YWJsZSddfVxuICAgICAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSB0aGUgYmFzZSBjbGFzc1xuICAgICAgICB0aGlzLmRhdGFUYWJsZUluc3RhbmNlLmluaXRpYWxpemUoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgcHJvdmlkZXIgc3RhdHVzIG1vbml0b3IgaWYgYXZhaWxhYmxlXG4gICAgICAgIGlmICh0eXBlb2YgUHJvdmlkZXJTdGF0dXNNb25pdG9yICE9PSAndW5kZWZpbmVkJykge1xuICAgICAgICAgICAgUHJvdmlkZXJTdGF0dXNNb25pdG9yLmluaXRpYWxpemUoKTtcbiAgICAgICAgICAgIC8vIFJlcXVlc3QgaW5pdGlhbCBzdGF0dXMgYWZ0ZXIgdGFibGUgbG9hZHNcbiAgICAgICAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgICAgICAgIHRoaXMucmVxdWVzdEluaXRpYWxTdGF0dXMoKTtcbiAgICAgICAgICAgIH0sIDUwMCk7XG4gICAgICAgIH1cbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIHdoZW4gZGF0YSBpcyBsb2FkZWRcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gcmVzcG9uc2UgLSBUaGUgQVBJIHJlc3BvbnNlXG4gICAgICovXG4gICAgb25EYXRhTG9hZGVkKHJlc3BvbnNlKSB7XG4gICAgICAgIC8vIEV4dHJhY3QgZGF0YSBmcm9tIHJlc3BvbnNlXG4gICAgICAgIGNvbnN0IGRhdGEgPSByZXNwb25zZS5kYXRhIHx8IFtdO1xuICAgICAgICBjb25zdCBoYXNQcm92aWRlcnMgPSBkYXRhLmxlbmd0aCA+IDA7XG4gICAgICAgIFxuICAgICAgICBpZiAoaGFzUHJvdmlkZXJzKSB7XG4gICAgICAgICAgICAvLyBTaG93IHRhYmxlIGFuZCBidXR0b25zXG4gICAgICAgICAgICAkKCcjcHJvdmlkZXJzLXRhYmxlLWNvbnRhaW5lcicpLnNob3coKTtcbiAgICAgICAgICAgICQoJyNhZGQtYnV0dG9ucy1ncm91cCcpLnNob3coKTtcbiAgICAgICAgICAgICQoJyNlbXB0eS10YWJsZS1wbGFjZWhvbGRlcicpLmhpZGUoKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIC8vIFNob3cgZW1wdHkgcGxhY2Vob2xkZXJcbiAgICAgICAgICAgICQoJyNwcm92aWRlcnMtdGFibGUtY29udGFpbmVyJykuaGlkZSgpO1xuICAgICAgICAgICAgJCgnI2FkZC1idXR0b25zLWdyb3VwJykuaGlkZSgpO1xuICAgICAgICAgICAgJCgnI2VtcHR5LXRhYmxlLXBsYWNlaG9sZGVyJykuc2hvdygpO1xuICAgICAgICB9XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBDYWxsYmFjayBhZnRlciB0YWJsZSBkcmF3IGlzIGNvbXBsZXRlXG4gICAgICovXG4gICAgb25EcmF3Q2FsbGJhY2soKSB7XG4gICAgICAgIC8vIE1vdmUgYWRkIGJ1dHRvbnMgZ3JvdXAgdG8gRGF0YVRhYmxlcyB3cmFwcGVyIChuZXh0IHRvIHNlYXJjaClcbiAgICAgICAgY29uc3QgJGFkZEJ1dHRvbnNHcm91cCA9ICQoJyNhZGQtYnV0dG9ucy1ncm91cCcpO1xuICAgICAgICBjb25zdCAkd3JhcHBlciA9ICQoJyNwcm92aWRlcnMtdGFibGVfd3JhcHBlcicpO1xuICAgICAgICBjb25zdCAkbGVmdENvbHVtbiA9ICR3cmFwcGVyLmZpbmQoJy5laWdodC53aWRlLmNvbHVtbicpLmZpcnN0KCk7XG4gICAgICAgIFxuICAgICAgICBpZiAoJGFkZEJ1dHRvbnNHcm91cC5sZW5ndGggJiYgJGxlZnRDb2x1bW4ubGVuZ3RoKSB7XG4gICAgICAgICAgICAkbGVmdENvbHVtbi5hcHBlbmQoJGFkZEJ1dHRvbnNHcm91cCk7XG4gICAgICAgICAgICAvLyBTaG93IGJ1dHRvbnMgb25seSBpZiB0YWJsZSBoYXMgZGF0YVxuICAgICAgICAgICAgY29uc3QgaGFzRGF0YSA9ICQoJyNwcm92aWRlcnMtdGFibGUnKS5EYXRhVGFibGUoKS5kYXRhKCkuYW55KCk7XG4gICAgICAgICAgICBpZiAoaGFzRGF0YSkge1xuICAgICAgICAgICAgICAgICRhZGRCdXR0b25zR3JvdXAuc2hvdygpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBBZGQgcm93IGRhdGEgYXR0cmlidXRlcyBmb3IgZWFjaCBwcm92aWRlclxuICAgICAgICAkKCcjcHJvdmlkZXJzLXRhYmxlIHRib2R5IHRyJykuZWFjaChmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIGNvbnN0IGRhdGEgPSAkKCcjcHJvdmlkZXJzLXRhYmxlJykuRGF0YVRhYmxlKCkucm93KHRoaXMpLmRhdGEoKTtcbiAgICAgICAgICAgIGlmIChkYXRhKSB7XG4gICAgICAgICAgICAgICAgJCh0aGlzKS5hdHRyKCdpZCcsIGRhdGEuaWQpO1xuICAgICAgICAgICAgICAgICQodGhpcykuYXR0cignZGF0YS12YWx1ZScsICdtb2RpZnknICsgZGF0YS50eXBlLnRvTG93ZXJDYXNlKCkpO1xuICAgICAgICAgICAgICAgICQodGhpcykuYXR0cignZGF0YS1saW5rcycsIGRhdGEubGlua3MgfHwgJ2ZhbHNlJyk7XG4gICAgICAgICAgICAgICAgJCh0aGlzKS5hZGRDbGFzcygncHJvdmlkZXItcm93Jyk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gQWRkIGRpc2FiaWxpdHkgY2xhc3MgdG8gc3BlY2lmaWMgY2VsbHMgaWYgcHJvdmlkZXIgaXMgZGlzYWJsZWRcbiAgICAgICAgICAgICAgICBpZiAoZGF0YS5kaXNhYmxlZCkge1xuICAgICAgICAgICAgICAgICAgICAvLyBBZGQgZGlzYWJpbGl0eSBhbmQgZGlzYWJsZWQgY2xhc3NlcyB0byBkYXRhIGNlbGxzIChub3QgY2hlY2tib3ggYW5kIGFjdGlvbnMpXG4gICAgICAgICAgICAgICAgICAgICQodGhpcykuZmluZCgndGQnKS5lYWNoKGZ1bmN0aW9uKGluZGV4KSB7XG4gICAgICAgICAgICAgICAgICAgICAgICBjb25zdCAkdGQgPSAkKHRoaXMpO1xuICAgICAgICAgICAgICAgICAgICAgICAgY29uc3QgdG90YWxDb2x1bW5zID0gJCh0aGlzKS5wYXJlbnQoKS5maW5kKCd0ZCcpLmxlbmd0aDtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8vIFNraXAgZmlyc3QgY29sdW1uIChjaGVja2JveCkgYW5kIGxhc3QgY29sdW1uIChhY3Rpb25zKVxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKGluZGV4ID4gMCAmJiBpbmRleCA8IHRvdGFsQ29sdW1ucyAtIDEpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAkdGQuYWRkQ2xhc3MoJ2Rpc2FiaWxpdHkgZGlzYWJsZWQnKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgZW5hYmxlL2Rpc2FibGUgY2hlY2tib3hlc1xuICAgICAgICB0aGlzLmluaXRpYWxpemVDaGVja2JveGVzKCk7XG4gICAgICAgIFxuICAgICAgICAvLyBSZWZyZXNoIFByb3ZpZGVyU3RhdHVzTW9uaXRvciBjYWNoZSBhZnRlciBET00gY2hhbmdlc1xuICAgICAgICBpZiAodHlwZW9mIFByb3ZpZGVyU3RhdHVzTW9uaXRvciAhPT0gJ3VuZGVmaW5lZCcgJiYgUHJvdmlkZXJTdGF0dXNNb25pdG9yLnJlZnJlc2hDYWNoZSkge1xuICAgICAgICAgICAgUHJvdmlkZXJTdGF0dXNNb25pdG9yLnJlZnJlc2hDYWNoZSgpO1xuICAgICAgICB9XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGVuYWJsZS9kaXNhYmxlIGNoZWNrYm94ZXNcbiAgICAgKi9cbiAgICBpbml0aWFsaXplQ2hlY2tib3hlcygpIHtcbiAgICAgICAgJCgnLnByb3ZpZGVyLXJvdyAuY2hlY2tib3gnKVxuICAgICAgICAgICAgLmNoZWNrYm94KHtcbiAgICAgICAgICAgICAgICBvbkNoZWNrZWQoKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IHByb3ZpZGVySWQgPSAkKHRoaXMpLmNsb3Nlc3QoJ3RyJykuYXR0cignaWQnKTtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgdHlwZSA9ICQodGhpcykuY2xvc2VzdCgndHInKS5hdHRyKCdkYXRhLXZhbHVlJyk7XG4gICAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgICAgICAvLyBCdWlsZCBkYXRhIG9iamVjdCAtIGV4dHJhY3QgYWN0dWFsIHR5cGUgZnJvbSBkYXRhLXZhbHVlIChyZW1vdmUgJ21vZGlmeScgcHJlZml4KVxuICAgICAgICAgICAgICAgICAgICBjb25zdCBhY3R1YWxUeXBlID0gdHlwZS5yZXBsYWNlKC9ebW9kaWZ5L2ksICcnKS50b1VwcGVyQ2FzZSgpO1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBkYXRhID0ge1xuICAgICAgICAgICAgICAgICAgICAgICAgaWQ6IHByb3ZpZGVySWQsXG4gICAgICAgICAgICAgICAgICAgICAgICB0eXBlOiBhY3R1YWxUeXBlLFxuICAgICAgICAgICAgICAgICAgICAgICAgZGlzYWJsZWQ6IGZhbHNlXG4gICAgICAgICAgICAgICAgICAgIH07XG4gICAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgICAgICAvLyBVc2UgUkVTVCBBUEkgdjMgdG8gdXBkYXRlIHByb3ZpZGVyIHN0YXR1c1xuICAgICAgICAgICAgICAgICAgICBQcm92aWRlcnNBUEkudXBkYXRlU3RhdHVzKHByb3ZpZGVySWQsIGRhdGEsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBkaXNhYmlsaXR5IGNsYXNzZXMgZnJvbSBjZWxsc1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICQoYCMke3Byb3ZpZGVySWR9IHRkYCkucmVtb3ZlQ2xhc3MoJ2Rpc2FiaWxpdHkgZGlzYWJsZWQnKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gUmV2ZXJ0IGNoZWNrYm94XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJCh0aGlzKS5jaGVja2JveCgnc2V0IHVuY2hlY2tlZCcpO1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dNdWx0aVN0cmluZyhyZXNwb25zZS5tZXNzYWdlcyk7XG4gICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAgb25VbmNoZWNrZWQoKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IHByb3ZpZGVySWQgPSAkKHRoaXMpLmNsb3Nlc3QoJ3RyJykuYXR0cignaWQnKTtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgdHlwZSA9ICQodGhpcykuY2xvc2VzdCgndHInKS5hdHRyKCdkYXRhLXZhbHVlJyk7XG4gICAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgICAgICAvLyBCdWlsZCBkYXRhIG9iamVjdCAtIGV4dHJhY3QgYWN0dWFsIHR5cGUgZnJvbSBkYXRhLXZhbHVlIChyZW1vdmUgJ21vZGlmeScgcHJlZml4KVxuICAgICAgICAgICAgICAgICAgICBjb25zdCBhY3R1YWxUeXBlID0gdHlwZS5yZXBsYWNlKC9ebW9kaWZ5L2ksICcnKS50b1VwcGVyQ2FzZSgpO1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBkYXRhID0ge1xuICAgICAgICAgICAgICAgICAgICAgICAgaWQ6IHByb3ZpZGVySWQsXG4gICAgICAgICAgICAgICAgICAgICAgICB0eXBlOiBhY3R1YWxUeXBlLFxuICAgICAgICAgICAgICAgICAgICAgICAgZGlzYWJsZWQ6IHRydWVcbiAgICAgICAgICAgICAgICAgICAgfTtcbiAgICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICAgIC8vIFVzZSBSRVNUIEFQSSB2MyB0byB1cGRhdGUgcHJvdmlkZXIgc3RhdHVzXG4gICAgICAgICAgICAgICAgICAgIFByb3ZpZGVyc0FQSS51cGRhdGVTdGF0dXMocHJvdmlkZXJJZCwgZGF0YSwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgICAgICBpZiAocmVzcG9uc2UucmVzdWx0KSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gQWRkIGRpc2FiaWxpdHkgYW5kIGRpc2FibGVkIGNsYXNzZXMgdG8gZGF0YSBjZWxsc1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICQoYCMke3Byb3ZpZGVySWR9IHRkYCkuZWFjaChmdW5jdGlvbihpbmRleCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zdCB0b3RhbENvbHVtbnMgPSAkKGAjJHtwcm92aWRlcklkfSB0ZGApLmxlbmd0aDtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gU2tpcCBmaXJzdCBjb2x1bW4gKGNoZWNrYm94KSBhbmQgbGFzdCBjb2x1bW4gKGFjdGlvbnMpXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChpbmRleCA+IDAgJiYgaW5kZXggPCB0b3RhbENvbHVtbnMgLSAxKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAkKHRoaXMpLmFkZENsYXNzKCdkaXNhYmlsaXR5IGRpc2FibGVkJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gUmV2ZXJ0IGNoZWNrYm94XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJCh0aGlzKS5jaGVja2JveCgnc2V0IGNoZWNrZWQnKTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBVc2VyTWVzc2FnZS5zaG93TXVsdGlTdHJpbmcocmVzcG9uc2UubWVzc2FnZXMpO1xuICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGFmdGVyIHN1Y2Nlc3NmdWwgcHJvdmlkZXIgZGVsZXRpb25cbiAgICAgKiBSZXN0b3JlcyBwcm92aWRlciBzdGF0dXNlcyBhZnRlciB0YWJsZSByZWxvYWRcbiAgICAgKi9cbiAgICBvbkFmdGVyRGVsZXRlU3VjY2VzcygpIHtcbiAgICAgICAgLy8gUmVxdWVzdCBmcmVzaCBwcm92aWRlciBzdGF0dXNlcyBhZnRlciBkZWxldGlvblxuICAgICAgICBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICAgIHRoaXMucmVxdWVzdEluaXRpYWxTdGF0dXMoKTtcbiAgICAgICAgfSwgMzAwKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFJlcXVlc3QgaW5pdGlhbCBwcm92aWRlciBzdGF0dXMgb24gcGFnZSBsb2FkXG4gICAgICovXG4gICAgcmVxdWVzdEluaXRpYWxTdGF0dXMoKSB7XG4gICAgICAgIFByb3ZpZGVyc0FQSS5nZXRTdGF0dXNlcygocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIC8vIE1hbnVhbGx5IHRyaWdnZXIgc3RhdHVzIHVwZGF0ZVxuICAgICAgICAgICAgaWYgKHJlc3BvbnNlICYmIHJlc3BvbnNlLmRhdGEgJiYgdHlwZW9mIFByb3ZpZGVyU3RhdHVzTW9uaXRvciAhPT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgICAgICBQcm92aWRlclN0YXR1c01vbml0b3IudXBkYXRlQWxsUHJvdmlkZXJTdGF0dXNlcyhyZXNwb25zZS5kYXRhKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfVxufTtcblxuLyoqXG4gKiBJbml0aWFsaXplIHByb3ZpZGVycyBvbiBkb2N1bWVudCByZWFkeVxuICovXG4kKGRvY3VtZW50KS5yZWFkeSgoKSA9PiB7XG4gICAgcHJvdmlkZXJzLmluaXRpYWxpemUoKTtcbn0pOyJdfQ==