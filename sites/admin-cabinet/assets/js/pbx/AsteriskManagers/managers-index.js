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

/* global globalRootUrl, globalTranslate, AsteriskManagersAPI, SecurityUtils, PbxDataTableIndex, TooltipBuilder */

/**
 * Object for managing Asterisk managers table using PbxDataTableIndex
 *
 * @module asteriskManagersIndex
 */
var asteriskManagersIndex = {
  /**
   * DataTable instance from base class
   */
  dataTableInstance: null,

  /**
   * Initialize the object
   */
  initialize: function initialize() {
    // Initialize event handlers once (using delegation)
    this.initializeTableEvents(); // Initialize the Asterisk managers table with REST API

    this.initializeDataTable();
  },

  /**
   * Initialize DataTable using custom table rendering
   */
  initializeDataTable: function initializeDataTable() {
    // Load data and render custom table
    this.loadAndRenderTable();
  },

  /**
   * Load data and render custom table
   */
  loadAndRenderTable: function loadAndRenderTable() {
    var _this = this;

    // Show loading state
    $('#asterisk-managers-table-container').html('<div class="ui active centered inline loader"></div>'); // Load data from API

    AsteriskManagersAPI.getList(function (response) {
      if (response && response.result && Array.isArray(response.data)) {
        if (response.data.length === 0) {
          // Hide the table container and add button, show placeholder
          $('#asterisk-managers-table-container').hide();
          $('.add-new-button').hide();
          $('#empty-table-placeholder').show();
        } else {
          // Show the table container and add button, hide placeholder
          $('#empty-table-placeholder').hide();
          $('.add-new-button').show();
          $('#asterisk-managers-table-container').show();

          _this.renderPermissionsTable(response.data);
        }
      } else {
        $('#asterisk-managers-table-container').html('<div class="ui error message">Failed to load data</div>');
      }
    }, false); // Don't use cache for now
  },

  /**
   * Render custom permissions table
   * @param {Array} managers - Array of manager objects
   */
  renderPermissionsTable: function renderPermissionsTable(managers) {
    var permissions = ['call', 'cdr', 'originate', 'reporting', 'agent', 'config', 'dialplan', 'dtmf', 'log', 'system', 'user', 'verbose', 'command'];
    var tableHtml = "\n            <table class=\"ui selectable very basic compact unstackable table\" id=\"asterisk-managers-table\">\n                <thead>\n                    <tr>\n                        <th></th>\n                        ".concat(permissions.map(function (perm) {
      return "\n                            <th width=\"20px\" class=\"permission-category hide-on-mobile\">\n                                <div><span>".concat(perm, "</span></div>\n                            </th>\n                        ");
    }).join(''), "\n                        <th></th>\n                    </tr>\n                </thead>\n                <tbody>\n        "); // Render rows

    managers.forEach(function (manager) {
      var readPerms = manager.readPermissionsSummary || '';
      var writePerms = manager.writePermissionsSummary || ''; // Format description like in Firewall

      var description = manager.description || '';
      var descriptionText = description ? " - ".concat(description) : '';
      tableHtml += "\n                <tr class=\"manager-row\" data-id=\"".concat(manager.id, "\">\n                    <td>\n                        <i class=\"blue asterisk icon\"></i>\n                        <strong>").concat(window.SecurityUtils.escapeHtml(manager.username), "</strong>").concat(window.SecurityUtils.escapeHtml(descriptionText), "\n                    </td>\n            "); // Add permission cells - show checkmark if has any permission (read or write)

      permissions.forEach(function (perm) {
        var hasRead = readPerms === 'all' || readPerms.includes(perm);
        var hasWrite = writePerms === 'all' || writePerms.includes(perm);
        var hasPermission = hasRead || hasWrite;

        if (hasPermission) {
          // Add data attributes for dynamic tooltip initialization
          tableHtml += "<td class=\"center aligned permission-cell hide-on-mobile\" \n                        data-manager=\"".concat(window.SecurityUtils.escapeHtml(manager.username), "\"\n                        data-permission=\"").concat(perm, "\"\n                        data-is-system=\"").concat(manager.isSystem, "\"\n                        data-has-read=\"").concat(hasRead, "\"\n                        data-has-write=\"").concat(hasWrite, "\">"); // Use text labels with colors (no inline tooltip data)

          if (hasRead && hasWrite) {
            // Full access (both read and write)
            tableHtml += '<span class="ui green text"><strong>RW</strong></span>';
          } else if (hasRead) {
            // Read only
            tableHtml += '<span class="ui blue text"><strong>R</strong></span>';
          } else if (hasWrite) {
            // Write only
            tableHtml += '<span class="ui orange text"><strong>W</strong></span>';
          }
        } else {
          // No permission - empty cell without tooltip
          tableHtml += '<td class="center aligned permission-cell hide-on-mobile">';
        }

        tableHtml += '</td>';
      }); // Add action buttons

      tableHtml += "\n                <td class=\"right aligned collapsing\">\n                    <div class=\"ui tiny basic icon buttons action-buttons\">\n            ";

      if (manager.isSystem) {
        // System managers cannot be edited - show lock icon with tooltip
        tableHtml += "\n                    <div class=\"ui button disabled popuped\"\n                         data-content=\"".concat(globalTranslate.am_SystemManagerCannotBeEdited || 'System manager cannot be edited', "\">\n                        <i class=\"icon lock yellow\"></i>\n                    </div>\n                ");
      } else {
        tableHtml += "\n                    <a href=\"".concat(globalRootUrl, "asterisk-managers/modify/").concat(manager.id, "\"\n                       class=\"ui button edit popuped\" data-content=\"").concat(globalTranslate.bt_ToolTipEdit, "\">\n                        <i class=\"icon edit blue\"></i>\n                    </a>\n                    <a href=\"#\" data-value=\"").concat(manager.id, "\"\n                       class=\"ui button copy popuped\" data-content=\"").concat(globalTranslate.bt_ToolTipCopy, "\">\n                        <i class=\"icon copy outline blue\"></i>\n                    </a>\n                    <a href=\"#\" data-value=\"").concat(manager.id, "\"\n                       class=\"ui button delete two-steps-delete popuped\" data-content=\"").concat(globalTranslate.bt_ToolTipDelete, "\">\n                        <i class=\"icon trash red\"></i>\n                    </a>\n                ");
      }

      tableHtml += "\n                    </div>\n                </td>\n                </tr>\n            ";
    });
    tableHtml += "\n                </tbody>\n            </table>\n        "; // Render table

    $('#asterisk-managers-table-container').html(tableHtml); // Initialize tooltips dynamically like in Firewall

    this.initializePermissionTooltips();
  },

  /**
   * Initialize permission tooltips dynamically
   */
  initializePermissionTooltips: function initializePermissionTooltips() {
    var permissionDescriptions = this.getPermissionDescriptions(); // Initialize tooltips for all permission cells

    $('.permission-cell[data-manager]').each(function () {
      var $cell = $(this);
      var manager = $cell.data('manager');
      var permission = $cell.data('permission');
      var isSystem = $cell.data('is-system');
      var hasRead = $cell.data('has-read');
      var hasWrite = $cell.data('has-write');

      if (manager && permission && permissionDescriptions[permission]) {
        var tooltipData = asteriskManagersIndex.buildTooltipData(manager, permission, isSystem, hasRead, hasWrite, permissionDescriptions[permission]);
        var tooltipContent = TooltipBuilder.buildContent(tooltipData); // Initialize tooltip

        $cell.popup({
          html: tooltipContent,
          position: 'top center',
          hoverable: true,
          delay: {
            show: 300,
            hide: 100
          },
          variation: 'flowing'
        });
      }
    });
  },

  /**
   * Get permission descriptions object
   */
  getPermissionDescriptions: function getPermissionDescriptions() {
    return {
      call: {
        read: globalTranslate.am_tooltip_call_read,
        write: globalTranslate.am_tooltip_call_write
      },
      cdr: {
        read: globalTranslate.am_tooltip_cdr_read,
        write: globalTranslate.am_tooltip_cdr_write
      },
      originate: {
        read: globalTranslate.am_tooltip_originate_read,
        write: globalTranslate.am_tooltip_originate_write
      },
      reporting: {
        read: globalTranslate.am_tooltip_reporting_read,
        write: globalTranslate.am_tooltip_reporting_write
      },
      agent: {
        read: globalTranslate.am_tooltip_agent_read,
        write: globalTranslate.am_tooltip_agent_write
      },
      config: {
        read: globalTranslate.am_tooltip_config_read,
        write: globalTranslate.am_tooltip_config_write
      },
      dialplan: {
        read: globalTranslate.am_tooltip_dialplan_read,
        write: globalTranslate.am_tooltip_dialplan_write
      },
      dtmf: {
        read: globalTranslate.am_tooltip_dtmf_read,
        write: globalTranslate.am_tooltip_dtmf_write
      },
      log: {
        read: globalTranslate.am_tooltip_log_read,
        write: globalTranslate.am_tooltip_log_write
      },
      system: {
        read: globalTranslate.am_tooltip_system_read,
        write: globalTranslate.am_tooltip_system_write
      },
      user: {
        read: globalTranslate.am_tooltip_user_read,
        write: globalTranslate.am_tooltip_user_write
      },
      verbose: {
        read: globalTranslate.am_tooltip_verbose_read,
        write: globalTranslate.am_tooltip_verbose_write
      },
      command: {
        read: globalTranslate.am_tooltip_command_read,
        write: globalTranslate.am_tooltip_command_write
      }
    };
  },

  /**
   * Build tooltip data structure
   */
  buildTooltipData: function buildTooltipData(manager, permission, isSystem, hasRead, hasWrite, permDesc) {
    var tooltipData = {
      header: "".concat(SecurityUtils.escapeHtml(manager), " - ").concat(permission.toUpperCase()),
      description: null,
      list: []
    }; // Add current access level

    var accessLevel = '';
    var accessColor = '';

    if (hasRead && hasWrite) {
      accessLevel = globalTranslate.am_tooltip_access_read_write;
      accessColor = 'green';
    } else if (hasRead) {
      accessLevel = globalTranslate.am_tooltip_access_read_only;
      accessColor = 'blue';
    } else if (hasWrite) {
      accessLevel = globalTranslate.am_tooltip_access_write_only;
      accessColor = 'orange';
    }

    var currentAccessLabel = globalTranslate.am_tooltip_current_access;
    tooltipData.description = "<span class=\"ui ".concat(accessColor, " text\"><strong>").concat(currentAccessLabel, ": ").concat(accessLevel, "</strong></span>"); // Add permission details

    var allowedOperationsLabel = globalTranslate.am_tooltip_allowed_operations;
    tooltipData.list.push({
      term: allowedOperationsLabel,
      definition: null
    });

    if (hasRead) {
      var readLabel = globalTranslate.am_Read;
      tooltipData.list.push({
        term: readLabel,
        definition: permDesc.read
      });
    }

    if (hasWrite) {
      var writeLabel = globalTranslate.am_Write;
      tooltipData.list.push({
        term: writeLabel,
        definition: permDesc.write
      });
    } // Add restrictions if any


    if (!hasRead || !hasWrite) {
      var restrictionsLabel = globalTranslate.am_tooltip_restrictions;
      tooltipData.list.push({
        term: restrictionsLabel,
        definition: null
      });

      if (!hasRead) {
        var cannotReadLabel = globalTranslate.am_tooltip_cannot_read;
        tooltipData.list.push("".concat(cannotReadLabel, ": ").concat(permDesc.read));
      }

      if (!hasWrite) {
        var cannotWriteLabel = globalTranslate.am_tooltip_cannot_write;
        tooltipData.list.push("".concat(cannotWriteLabel, ": ").concat(permDesc.write));
      }
    } // Add system manager warning if applicable


    if (isSystem) {
      tooltipData.warning = {
        header: globalTranslate.am_tooltip_system_manager_warning,
        text: globalTranslate.am_tooltip_system_manager_warning_text
      };
    }

    return tooltipData;
  },

  /**
   * Initialize table event handlers
   */
  initializeTableEvents: function initializeTableEvents() {
    // Use event delegation for dynamically generated content
    var $container = $('#asterisk-managers-table-container'); // Double click to edit (exclude action buttons column)

    $container.on('dblclick', '.manager-row td:not(.right.aligned)', function (e) {
      var id = $(e.target).closest('tr').attr('data-id');

      if (id) {
        window.location = "".concat(globalRootUrl, "asterisk-managers/modify/").concat(id);
      }
    }); // Copy button handler

    $container.on('click', 'a.copy', function (e) {
      e.preventDefault();
      var id = $(e.currentTarget).attr('data-value');

      if (id) {
        // Redirect to modify page with copy-source parameter
        window.location = "".concat(globalRootUrl, "asterisk-managers/modify?copy-source=").concat(id);
      }
    }); // Let delete-something.js handle the first click, we just prevent default navigation

    $container.on('click', 'a.delete.two-steps-delete', function (e) {
      e.preventDefault(); // Don't stop propagation - allow delete-something.js to work
    }); // Delete button handler - works with two-steps-delete logic
    // This will be triggered after delete-something.js removes the two-steps-delete class

    $container.on('click', 'a.delete:not(.two-steps-delete)', function (e) {
      e.preventDefault();
      var $button = $(this);
      var id = $button.attr('data-value');

      if (id) {
        $button.addClass('loading disabled');
        AsteriskManagersAPI.deleteRecord(id, function (response) {
          if (response && response.result === true) {
            // Reload the entire page to ensure clean state
            window.location.href = "".concat(globalRootUrl, "asterisk-managers/index");
          } else {
            UserMessage.showMultiString((response === null || response === void 0 ? void 0 : response.messages) || globalTranslate.am_ErrorDeletingManager);
            $button.removeClass('loading disabled'); // Restore two-steps-delete class if deletion failed

            $button.addClass('two-steps-delete');
            $button.find('i').removeClass('close').addClass('trash');
          }
        });
      }
    });
  },

  /**
   * Callback after data is loaded
   * @param {Array} data - Array of manager objects
   */
  onDataLoaded: function onDataLoaded(data) {// Additional processing after data load if needed
  }
};
/**
 * Initialize Asterisk Managers table on document ready
 */

$(document).ready(function () {
  asteriskManagersIndex.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9Bc3Rlcmlza01hbmFnZXJzL21hbmFnZXJzLWluZGV4LmpzIl0sIm5hbWVzIjpbImFzdGVyaXNrTWFuYWdlcnNJbmRleCIsImRhdGFUYWJsZUluc3RhbmNlIiwiaW5pdGlhbGl6ZSIsImluaXRpYWxpemVUYWJsZUV2ZW50cyIsImluaXRpYWxpemVEYXRhVGFibGUiLCJsb2FkQW5kUmVuZGVyVGFibGUiLCIkIiwiaHRtbCIsIkFzdGVyaXNrTWFuYWdlcnNBUEkiLCJnZXRMaXN0IiwicmVzcG9uc2UiLCJyZXN1bHQiLCJBcnJheSIsImlzQXJyYXkiLCJkYXRhIiwibGVuZ3RoIiwiaGlkZSIsInNob3ciLCJyZW5kZXJQZXJtaXNzaW9uc1RhYmxlIiwibWFuYWdlcnMiLCJwZXJtaXNzaW9ucyIsInRhYmxlSHRtbCIsIm1hcCIsInBlcm0iLCJqb2luIiwiZm9yRWFjaCIsIm1hbmFnZXIiLCJyZWFkUGVybXMiLCJyZWFkUGVybWlzc2lvbnNTdW1tYXJ5Iiwid3JpdGVQZXJtcyIsIndyaXRlUGVybWlzc2lvbnNTdW1tYXJ5IiwiZGVzY3JpcHRpb24iLCJkZXNjcmlwdGlvblRleHQiLCJpZCIsIndpbmRvdyIsIlNlY3VyaXR5VXRpbHMiLCJlc2NhcGVIdG1sIiwidXNlcm5hbWUiLCJoYXNSZWFkIiwiaW5jbHVkZXMiLCJoYXNXcml0ZSIsImhhc1Blcm1pc3Npb24iLCJpc1N5c3RlbSIsImdsb2JhbFRyYW5zbGF0ZSIsImFtX1N5c3RlbU1hbmFnZXJDYW5ub3RCZUVkaXRlZCIsImdsb2JhbFJvb3RVcmwiLCJidF9Ub29sVGlwRWRpdCIsImJ0X1Rvb2xUaXBDb3B5IiwiYnRfVG9vbFRpcERlbGV0ZSIsImluaXRpYWxpemVQZXJtaXNzaW9uVG9vbHRpcHMiLCJwZXJtaXNzaW9uRGVzY3JpcHRpb25zIiwiZ2V0UGVybWlzc2lvbkRlc2NyaXB0aW9ucyIsImVhY2giLCIkY2VsbCIsInBlcm1pc3Npb24iLCJ0b29sdGlwRGF0YSIsImJ1aWxkVG9vbHRpcERhdGEiLCJ0b29sdGlwQ29udGVudCIsIlRvb2x0aXBCdWlsZGVyIiwiYnVpbGRDb250ZW50IiwicG9wdXAiLCJwb3NpdGlvbiIsImhvdmVyYWJsZSIsImRlbGF5IiwidmFyaWF0aW9uIiwiY2FsbCIsInJlYWQiLCJhbV90b29sdGlwX2NhbGxfcmVhZCIsIndyaXRlIiwiYW1fdG9vbHRpcF9jYWxsX3dyaXRlIiwiY2RyIiwiYW1fdG9vbHRpcF9jZHJfcmVhZCIsImFtX3Rvb2x0aXBfY2RyX3dyaXRlIiwib3JpZ2luYXRlIiwiYW1fdG9vbHRpcF9vcmlnaW5hdGVfcmVhZCIsImFtX3Rvb2x0aXBfb3JpZ2luYXRlX3dyaXRlIiwicmVwb3J0aW5nIiwiYW1fdG9vbHRpcF9yZXBvcnRpbmdfcmVhZCIsImFtX3Rvb2x0aXBfcmVwb3J0aW5nX3dyaXRlIiwiYWdlbnQiLCJhbV90b29sdGlwX2FnZW50X3JlYWQiLCJhbV90b29sdGlwX2FnZW50X3dyaXRlIiwiY29uZmlnIiwiYW1fdG9vbHRpcF9jb25maWdfcmVhZCIsImFtX3Rvb2x0aXBfY29uZmlnX3dyaXRlIiwiZGlhbHBsYW4iLCJhbV90b29sdGlwX2RpYWxwbGFuX3JlYWQiLCJhbV90b29sdGlwX2RpYWxwbGFuX3dyaXRlIiwiZHRtZiIsImFtX3Rvb2x0aXBfZHRtZl9yZWFkIiwiYW1fdG9vbHRpcF9kdG1mX3dyaXRlIiwibG9nIiwiYW1fdG9vbHRpcF9sb2dfcmVhZCIsImFtX3Rvb2x0aXBfbG9nX3dyaXRlIiwic3lzdGVtIiwiYW1fdG9vbHRpcF9zeXN0ZW1fcmVhZCIsImFtX3Rvb2x0aXBfc3lzdGVtX3dyaXRlIiwidXNlciIsImFtX3Rvb2x0aXBfdXNlcl9yZWFkIiwiYW1fdG9vbHRpcF91c2VyX3dyaXRlIiwidmVyYm9zZSIsImFtX3Rvb2x0aXBfdmVyYm9zZV9yZWFkIiwiYW1fdG9vbHRpcF92ZXJib3NlX3dyaXRlIiwiY29tbWFuZCIsImFtX3Rvb2x0aXBfY29tbWFuZF9yZWFkIiwiYW1fdG9vbHRpcF9jb21tYW5kX3dyaXRlIiwicGVybURlc2MiLCJoZWFkZXIiLCJ0b1VwcGVyQ2FzZSIsImxpc3QiLCJhY2Nlc3NMZXZlbCIsImFjY2Vzc0NvbG9yIiwiYW1fdG9vbHRpcF9hY2Nlc3NfcmVhZF93cml0ZSIsImFtX3Rvb2x0aXBfYWNjZXNzX3JlYWRfb25seSIsImFtX3Rvb2x0aXBfYWNjZXNzX3dyaXRlX29ubHkiLCJjdXJyZW50QWNjZXNzTGFiZWwiLCJhbV90b29sdGlwX2N1cnJlbnRfYWNjZXNzIiwiYWxsb3dlZE9wZXJhdGlvbnNMYWJlbCIsImFtX3Rvb2x0aXBfYWxsb3dlZF9vcGVyYXRpb25zIiwicHVzaCIsInRlcm0iLCJkZWZpbml0aW9uIiwicmVhZExhYmVsIiwiYW1fUmVhZCIsIndyaXRlTGFiZWwiLCJhbV9Xcml0ZSIsInJlc3RyaWN0aW9uc0xhYmVsIiwiYW1fdG9vbHRpcF9yZXN0cmljdGlvbnMiLCJjYW5ub3RSZWFkTGFiZWwiLCJhbV90b29sdGlwX2Nhbm5vdF9yZWFkIiwiY2Fubm90V3JpdGVMYWJlbCIsImFtX3Rvb2x0aXBfY2Fubm90X3dyaXRlIiwid2FybmluZyIsImFtX3Rvb2x0aXBfc3lzdGVtX21hbmFnZXJfd2FybmluZyIsInRleHQiLCJhbV90b29sdGlwX3N5c3RlbV9tYW5hZ2VyX3dhcm5pbmdfdGV4dCIsIiRjb250YWluZXIiLCJvbiIsImUiLCJ0YXJnZXQiLCJjbG9zZXN0IiwiYXR0ciIsImxvY2F0aW9uIiwicHJldmVudERlZmF1bHQiLCJjdXJyZW50VGFyZ2V0IiwiJGJ1dHRvbiIsImFkZENsYXNzIiwiZGVsZXRlUmVjb3JkIiwiaHJlZiIsIlVzZXJNZXNzYWdlIiwic2hvd011bHRpU3RyaW5nIiwibWVzc2FnZXMiLCJhbV9FcnJvckRlbGV0aW5nTWFuYWdlciIsInJlbW92ZUNsYXNzIiwiZmluZCIsIm9uRGF0YUxvYWRlZCIsImRvY3VtZW50IiwicmVhZHkiXSwibWFwcGluZ3MiOiI7O0FBQUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFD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RUFBUTtBQUNKZ0gsUUFBQUEsT0FBTyxDQUFDQyxRQUFSLENBQWlCLGtCQUFqQjtBQUNBMUksUUFBQUEsbUJBQW1CLENBQUMySSxZQUFwQixDQUFpQ2xILEVBQWpDLEVBQXFDLFVBQUN2QixRQUFELEVBQWM7QUFDL0MsY0FBSUEsUUFBUSxJQUFJQSxRQUFRLENBQUNDLE1BQVQsS0FBb0IsSUFBcEMsRUFBMEM7QUFDdEM7QUFDQXVCLFlBQUFBLE1BQU0sQ0FBQzRHLFFBQVAsQ0FBZ0JNLElBQWhCLGFBQTBCdkcsYUFBMUI7QUFDSCxXQUhELE1BR087QUFDSHdHLFlBQUFBLFdBQVcsQ0FBQ0MsZUFBWixDQUE0QixDQUFBNUksUUFBUSxTQUFSLElBQUFBLFFBQVEsV0FBUixZQUFBQSxRQUFRLENBQUU2SSxRQUFWLEtBQXNCNUcsZUFBZSxDQUFDNkcsdUJBQWxFO0FBQ0FQLFlBQUFBLE9BQU8sQ0FBQ1EsV0FBUixDQUFvQixrQkFBcEIsRUFGRyxDQUdIOztBQUNBUixZQUFBQSxPQUFPLENBQUNDLFFBQVIsQ0FBaUIsa0JBQWpCO0FBQ0FELFlBQUFBLE9BQU8sQ0FBQ1MsSUFBUixDQUFhLEdBQWIsRUFBa0JELFdBQWxCLENBQThCLE9BQTlCLEVBQXVDUCxRQUF2QyxDQUFnRCxPQUFoRDtBQUNIO0FBQ0osU0FYRDtBQVlIO0FBQ0osS0FwQkQ7QUFxQkgsR0E1WnlCOztBQThaMUI7QUFDSjtBQUNBO0FBQ0E7QUFDSVMsRUFBQUEsWUFsYTBCLHdCQWthYjdJLElBbGFhLEVBa2FQLENBQ2Y7QUFDSDtBQXBheUIsQ0FBOUI7QUF1YUE7QUFDQTtBQUNBOztBQUNBUixDQUFDLENBQUNzSixRQUFELENBQUQsQ0FBWUMsS0FBWixDQUFrQixZQUFNO0FBQ3BCN0osRUFBQUEscUJBQXFCLENBQUNFLFVBQXRCO0FBQ0gsQ0FGRCIsInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDI1IEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCBnbG9iYWxSb290VXJsLCBnbG9iYWxUcmFuc2xhdGUsIEFzdGVyaXNrTWFuYWdlcnNBUEksIFNlY3VyaXR5VXRpbHMsIFBieERhdGFUYWJsZUluZGV4LCBUb29sdGlwQnVpbGRlciAqL1xuXG4vKipcbiAqIE9iamVjdCBmb3IgbWFuYWdpbmcgQXN0ZXJpc2sgbWFuYWdlcnMgdGFibGUgdXNpbmcgUGJ4RGF0YVRhYmxlSW5kZXhcbiAqXG4gKiBAbW9kdWxlIGFzdGVyaXNrTWFuYWdlcnNJbmRleFxuICovXG5jb25zdCBhc3Rlcmlza01hbmFnZXJzSW5kZXggPSB7XG4gICAgLyoqXG4gICAgICogRGF0YVRhYmxlIGluc3RhbmNlIGZyb20gYmFzZSBjbGFzc1xuICAgICAqL1xuICAgIGRhdGFUYWJsZUluc3RhbmNlOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSB0aGUgb2JqZWN0XG4gICAgICovXG4gICAgaW5pdGlhbGl6ZSgpIHtcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBldmVudCBoYW5kbGVycyBvbmNlICh1c2luZyBkZWxlZ2F0aW9uKVxuICAgICAgICB0aGlzLmluaXRpYWxpemVUYWJsZUV2ZW50cygpO1xuICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSB0aGUgQXN0ZXJpc2sgbWFuYWdlcnMgdGFibGUgd2l0aCBSRVNUIEFQSVxuICAgICAgICB0aGlzLmluaXRpYWxpemVEYXRhVGFibGUoKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgRGF0YVRhYmxlIHVzaW5nIGN1c3RvbSB0YWJsZSByZW5kZXJpbmdcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRGF0YVRhYmxlKCkge1xuICAgICAgICAvLyBMb2FkIGRhdGEgYW5kIHJlbmRlciBjdXN0b20gdGFibGVcbiAgICAgICAgdGhpcy5sb2FkQW5kUmVuZGVyVGFibGUoKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogTG9hZCBkYXRhIGFuZCByZW5kZXIgY3VzdG9tIHRhYmxlXG4gICAgICovXG4gICAgbG9hZEFuZFJlbmRlclRhYmxlKCkge1xuICAgICAgICAvLyBTaG93IGxvYWRpbmcgc3RhdGVcbiAgICAgICAgJCgnI2FzdGVyaXNrLW1hbmFnZXJzLXRhYmxlLWNvbnRhaW5lcicpLmh0bWwoJzxkaXYgY2xhc3M9XCJ1aSBhY3RpdmUgY2VudGVyZWQgaW5saW5lIGxvYWRlclwiPjwvZGl2PicpO1xuICAgICAgICBcbiAgICAgICAgLy8gTG9hZCBkYXRhIGZyb20gQVBJXG4gICAgICAgIEFzdGVyaXNrTWFuYWdlcnNBUEkuZ2V0TGlzdCgocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgJiYgQXJyYXkuaXNBcnJheShyZXNwb25zZS5kYXRhKSkge1xuICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZS5kYXRhLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgICAgICAgICAvLyBIaWRlIHRoZSB0YWJsZSBjb250YWluZXIgYW5kIGFkZCBidXR0b24sIHNob3cgcGxhY2Vob2xkZXJcbiAgICAgICAgICAgICAgICAgICAgJCgnI2FzdGVyaXNrLW1hbmFnZXJzLXRhYmxlLWNvbnRhaW5lcicpLmhpZGUoKTtcbiAgICAgICAgICAgICAgICAgICAgJCgnLmFkZC1uZXctYnV0dG9uJykuaGlkZSgpO1xuICAgICAgICAgICAgICAgICAgICAkKCcjZW1wdHktdGFibGUtcGxhY2Vob2xkZXInKS5zaG93KCk7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gU2hvdyB0aGUgdGFibGUgY29udGFpbmVyIGFuZCBhZGQgYnV0dG9uLCBoaWRlIHBsYWNlaG9sZGVyXG4gICAgICAgICAgICAgICAgICAgICQoJyNlbXB0eS10YWJsZS1wbGFjZWhvbGRlcicpLmhpZGUoKTtcbiAgICAgICAgICAgICAgICAgICAgJCgnLmFkZC1uZXctYnV0dG9uJykuc2hvdygpO1xuICAgICAgICAgICAgICAgICAgICAkKCcjYXN0ZXJpc2stbWFuYWdlcnMtdGFibGUtY29udGFpbmVyJykuc2hvdygpO1xuXG4gICAgICAgICAgICAgICAgICAgIHRoaXMucmVuZGVyUGVybWlzc2lvbnNUYWJsZShyZXNwb25zZS5kYXRhKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICQoJyNhc3Rlcmlzay1tYW5hZ2Vycy10YWJsZS1jb250YWluZXInKS5odG1sKCc8ZGl2IGNsYXNzPVwidWkgZXJyb3IgbWVzc2FnZVwiPkZhaWxlZCB0byBsb2FkIGRhdGE8L2Rpdj4nKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSwgZmFsc2UpOyAvLyBEb24ndCB1c2UgY2FjaGUgZm9yIG5vd1xuICAgIH0sXG4gICAgXG4gICAgXG4gICAgLyoqXG4gICAgICogUmVuZGVyIGN1c3RvbSBwZXJtaXNzaW9ucyB0YWJsZVxuICAgICAqIEBwYXJhbSB7QXJyYXl9IG1hbmFnZXJzIC0gQXJyYXkgb2YgbWFuYWdlciBvYmplY3RzXG4gICAgICovXG4gICAgcmVuZGVyUGVybWlzc2lvbnNUYWJsZShtYW5hZ2Vycykge1xuICAgICAgICBjb25zdCBwZXJtaXNzaW9ucyA9IFsnY2FsbCcsICdjZHInLCAnb3JpZ2luYXRlJywgJ3JlcG9ydGluZycsICdhZ2VudCcsICdjb25maWcnLCBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAnZGlhbHBsYW4nLCAnZHRtZicsICdsb2cnLCAnc3lzdGVtJywgJ3VzZXInLCAndmVyYm9zZScsICdjb21tYW5kJ107XG4gICAgICAgIFxuICAgICAgICBcbiAgICAgICAgbGV0IHRhYmxlSHRtbCA9IGBcbiAgICAgICAgICAgIDx0YWJsZSBjbGFzcz1cInVpIHNlbGVjdGFibGUgdmVyeSBiYXNpYyBjb21wYWN0IHVuc3RhY2thYmxlIHRhYmxlXCIgaWQ9XCJhc3Rlcmlzay1tYW5hZ2Vycy10YWJsZVwiPlxuICAgICAgICAgICAgICAgIDx0aGVhZD5cbiAgICAgICAgICAgICAgICAgICAgPHRyPlxuICAgICAgICAgICAgICAgICAgICAgICAgPHRoPjwvdGg+XG4gICAgICAgICAgICAgICAgICAgICAgICAke3Blcm1pc3Npb25zLm1hcChwZXJtID0+IGBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8dGggd2lkdGg9XCIyMHB4XCIgY2xhc3M9XCJwZXJtaXNzaW9uLWNhdGVnb3J5IGhpZGUtb24tbW9iaWxlXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXY+PHNwYW4+JHtwZXJtfTwvc3Bhbj48L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L3RoPlxuICAgICAgICAgICAgICAgICAgICAgICAgYCkuam9pbignJyl9XG4gICAgICAgICAgICAgICAgICAgICAgICA8dGg+PC90aD5cbiAgICAgICAgICAgICAgICAgICAgPC90cj5cbiAgICAgICAgICAgICAgICA8L3RoZWFkPlxuICAgICAgICAgICAgICAgIDx0Ym9keT5cbiAgICAgICAgYDtcbiAgICAgICAgXG4gICAgICAgIC8vIFJlbmRlciByb3dzXG4gICAgICAgIG1hbmFnZXJzLmZvckVhY2gobWFuYWdlciA9PiB7XG4gICAgICAgICAgICBjb25zdCByZWFkUGVybXMgPSBtYW5hZ2VyLnJlYWRQZXJtaXNzaW9uc1N1bW1hcnkgfHwgJyc7XG4gICAgICAgICAgICBjb25zdCB3cml0ZVBlcm1zID0gbWFuYWdlci53cml0ZVBlcm1pc3Npb25zU3VtbWFyeSB8fCAnJztcblxuICAgICAgICAgICAgLy8gRm9ybWF0IGRlc2NyaXB0aW9uIGxpa2UgaW4gRmlyZXdhbGxcbiAgICAgICAgICAgIGNvbnN0IGRlc2NyaXB0aW9uID0gbWFuYWdlci5kZXNjcmlwdGlvbiB8fCAnJztcbiAgICAgICAgICAgIGNvbnN0IGRlc2NyaXB0aW9uVGV4dCA9IGRlc2NyaXB0aW9uID8gYCAtICR7ZGVzY3JpcHRpb259YCA6ICcnO1xuXG4gICAgICAgICAgICB0YWJsZUh0bWwgKz0gYFxuICAgICAgICAgICAgICAgIDx0ciBjbGFzcz1cIm1hbmFnZXItcm93XCIgZGF0YS1pZD1cIiR7bWFuYWdlci5pZH1cIj5cbiAgICAgICAgICAgICAgICAgICAgPHRkPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJibHVlIGFzdGVyaXNrIGljb25cIj48L2k+XG4gICAgICAgICAgICAgICAgICAgICAgICA8c3Ryb25nPiR7d2luZG93LlNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChtYW5hZ2VyLnVzZXJuYW1lKX08L3N0cm9uZz4ke3dpbmRvdy5TZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZGVzY3JpcHRpb25UZXh0KX1cbiAgICAgICAgICAgICAgICAgICAgPC90ZD5cbiAgICAgICAgICAgIGA7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIEFkZCBwZXJtaXNzaW9uIGNlbGxzIC0gc2hvdyBjaGVja21hcmsgaWYgaGFzIGFueSBwZXJtaXNzaW9uIChyZWFkIG9yIHdyaXRlKVxuICAgICAgICAgICAgcGVybWlzc2lvbnMuZm9yRWFjaChwZXJtID0+IHtcbiAgICAgICAgICAgICAgICBjb25zdCBoYXNSZWFkID0gcmVhZFBlcm1zID09PSAnYWxsJyB8fCByZWFkUGVybXMuaW5jbHVkZXMocGVybSk7XG4gICAgICAgICAgICAgICAgY29uc3QgaGFzV3JpdGUgPSB3cml0ZVBlcm1zID09PSAnYWxsJyB8fCB3cml0ZVBlcm1zLmluY2x1ZGVzKHBlcm0pO1xuICAgICAgICAgICAgICAgIGNvbnN0IGhhc1Blcm1pc3Npb24gPSBoYXNSZWFkIHx8IGhhc1dyaXRlO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIGlmIChoYXNQZXJtaXNzaW9uKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIEFkZCBkYXRhIGF0dHJpYnV0ZXMgZm9yIGR5bmFtaWMgdG9vbHRpcCBpbml0aWFsaXphdGlvblxuICAgICAgICAgICAgICAgICAgICB0YWJsZUh0bWwgKz0gYDx0ZCBjbGFzcz1cImNlbnRlciBhbGlnbmVkIHBlcm1pc3Npb24tY2VsbCBoaWRlLW9uLW1vYmlsZVwiIFxuICAgICAgICAgICAgICAgICAgICAgICAgZGF0YS1tYW5hZ2VyPVwiJHt3aW5kb3cuU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKG1hbmFnZXIudXNlcm5hbWUpfVwiXG4gICAgICAgICAgICAgICAgICAgICAgICBkYXRhLXBlcm1pc3Npb249XCIke3Blcm19XCJcbiAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtaXMtc3lzdGVtPVwiJHttYW5hZ2VyLmlzU3lzdGVtfVwiXG4gICAgICAgICAgICAgICAgICAgICAgICBkYXRhLWhhcy1yZWFkPVwiJHtoYXNSZWFkfVwiXG4gICAgICAgICAgICAgICAgICAgICAgICBkYXRhLWhhcy13cml0ZT1cIiR7aGFzV3JpdGV9XCI+YDtcbiAgICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICAgIC8vIFVzZSB0ZXh0IGxhYmVscyB3aXRoIGNvbG9ycyAobm8gaW5saW5lIHRvb2x0aXAgZGF0YSlcbiAgICAgICAgICAgICAgICAgICAgaWYgKGhhc1JlYWQgJiYgaGFzV3JpdGUpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8vIEZ1bGwgYWNjZXNzIChib3RoIHJlYWQgYW5kIHdyaXRlKVxuICAgICAgICAgICAgICAgICAgICAgICAgdGFibGVIdG1sICs9ICc8c3BhbiBjbGFzcz1cInVpIGdyZWVuIHRleHRcIj48c3Ryb25nPlJXPC9zdHJvbmc+PC9zcGFuPic7XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAoaGFzUmVhZCkge1xuICAgICAgICAgICAgICAgICAgICAgICAgLy8gUmVhZCBvbmx5XG4gICAgICAgICAgICAgICAgICAgICAgICB0YWJsZUh0bWwgKz0gJzxzcGFuIGNsYXNzPVwidWkgYmx1ZSB0ZXh0XCI+PHN0cm9uZz5SPC9zdHJvbmc+PC9zcGFuPic7XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAoaGFzV3JpdGUpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8vIFdyaXRlIG9ubHlcbiAgICAgICAgICAgICAgICAgICAgICAgIHRhYmxlSHRtbCArPSAnPHNwYW4gY2xhc3M9XCJ1aSBvcmFuZ2UgdGV4dFwiPjxzdHJvbmc+Vzwvc3Ryb25nPjwvc3Bhbj4nO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gTm8gcGVybWlzc2lvbiAtIGVtcHR5IGNlbGwgd2l0aG91dCB0b29sdGlwXG4gICAgICAgICAgICAgICAgICAgIHRhYmxlSHRtbCArPSAnPHRkIGNsYXNzPVwiY2VudGVyIGFsaWduZWQgcGVybWlzc2lvbi1jZWxsIGhpZGUtb24tbW9iaWxlXCI+JztcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgdGFibGVIdG1sICs9ICc8L3RkPic7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gQWRkIGFjdGlvbiBidXR0b25zXG4gICAgICAgICAgICB0YWJsZUh0bWwgKz0gYFxuICAgICAgICAgICAgICAgIDx0ZCBjbGFzcz1cInJpZ2h0IGFsaWduZWQgY29sbGFwc2luZ1wiPlxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgdGlueSBiYXNpYyBpY29uIGJ1dHRvbnMgYWN0aW9uLWJ1dHRvbnNcIj5cbiAgICAgICAgICAgIGA7XG5cbiAgICAgICAgICAgIGlmIChtYW5hZ2VyLmlzU3lzdGVtKSB7XG4gICAgICAgICAgICAgICAgLy8gU3lzdGVtIG1hbmFnZXJzIGNhbm5vdCBiZSBlZGl0ZWQgLSBzaG93IGxvY2sgaWNvbiB3aXRoIHRvb2x0aXBcbiAgICAgICAgICAgICAgICB0YWJsZUh0bWwgKz0gYFxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgYnV0dG9uIGRpc2FibGVkIHBvcHVwZWRcIlxuICAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtY29udGVudD1cIiR7Z2xvYmFsVHJhbnNsYXRlLmFtX1N5c3RlbU1hbmFnZXJDYW5ub3RCZUVkaXRlZCB8fCAnU3lzdGVtIG1hbmFnZXIgY2Fubm90IGJlIGVkaXRlZCd9XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cImljb24gbG9jayB5ZWxsb3dcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIGA7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIHRhYmxlSHRtbCArPSBgXG4gICAgICAgICAgICAgICAgICAgIDxhIGhyZWY9XCIke2dsb2JhbFJvb3RVcmx9YXN0ZXJpc2stbWFuYWdlcnMvbW9kaWZ5LyR7bWFuYWdlci5pZH1cIlxuICAgICAgICAgICAgICAgICAgICAgICBjbGFzcz1cInVpIGJ1dHRvbiBlZGl0IHBvcHVwZWRcIiBkYXRhLWNvbnRlbnQ9XCIke2dsb2JhbFRyYW5zbGF0ZS5idF9Ub29sVGlwRWRpdH1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwiaWNvbiBlZGl0IGJsdWVcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgIDwvYT5cbiAgICAgICAgICAgICAgICAgICAgPGEgaHJlZj1cIiNcIiBkYXRhLXZhbHVlPVwiJHttYW5hZ2VyLmlkfVwiXG4gICAgICAgICAgICAgICAgICAgICAgIGNsYXNzPVwidWkgYnV0dG9uIGNvcHkgcG9wdXBlZFwiIGRhdGEtY29udGVudD1cIiR7Z2xvYmFsVHJhbnNsYXRlLmJ0X1Rvb2xUaXBDb3B5fVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJpY29uIGNvcHkgb3V0bGluZSBibHVlXCI+PC9pPlxuICAgICAgICAgICAgICAgICAgICA8L2E+XG4gICAgICAgICAgICAgICAgICAgIDxhIGhyZWY9XCIjXCIgZGF0YS12YWx1ZT1cIiR7bWFuYWdlci5pZH1cIlxuICAgICAgICAgICAgICAgICAgICAgICBjbGFzcz1cInVpIGJ1dHRvbiBkZWxldGUgdHdvLXN0ZXBzLWRlbGV0ZSBwb3B1cGVkXCIgZGF0YS1jb250ZW50PVwiJHtnbG9iYWxUcmFuc2xhdGUuYnRfVG9vbFRpcERlbGV0ZX1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwiaWNvbiB0cmFzaCByZWRcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgIDwvYT5cbiAgICAgICAgICAgICAgICBgO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgXG4gICAgICAgICAgICB0YWJsZUh0bWwgKz0gYFxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICA8L3RkPlxuICAgICAgICAgICAgICAgIDwvdHI+XG4gICAgICAgICAgICBgO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIHRhYmxlSHRtbCArPSBgXG4gICAgICAgICAgICAgICAgPC90Ym9keT5cbiAgICAgICAgICAgIDwvdGFibGU+XG4gICAgICAgIGA7XG4gICAgICAgIFxuICAgICAgICAvLyBSZW5kZXIgdGFibGVcbiAgICAgICAgJCgnI2FzdGVyaXNrLW1hbmFnZXJzLXRhYmxlLWNvbnRhaW5lcicpLmh0bWwodGFibGVIdG1sKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgdG9vbHRpcHMgZHluYW1pY2FsbHkgbGlrZSBpbiBGaXJld2FsbFxuICAgICAgICB0aGlzLmluaXRpYWxpemVQZXJtaXNzaW9uVG9vbHRpcHMoKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgcGVybWlzc2lvbiB0b29sdGlwcyBkeW5hbWljYWxseVxuICAgICAqL1xuICAgIGluaXRpYWxpemVQZXJtaXNzaW9uVG9vbHRpcHMoKSB7XG4gICAgICAgIGNvbnN0IHBlcm1pc3Npb25EZXNjcmlwdGlvbnMgPSB0aGlzLmdldFBlcm1pc3Npb25EZXNjcmlwdGlvbnMoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgdG9vbHRpcHMgZm9yIGFsbCBwZXJtaXNzaW9uIGNlbGxzXG4gICAgICAgICQoJy5wZXJtaXNzaW9uLWNlbGxbZGF0YS1tYW5hZ2VyXScpLmVhY2goZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICBjb25zdCAkY2VsbCA9ICQodGhpcyk7XG4gICAgICAgICAgICBjb25zdCBtYW5hZ2VyID0gJGNlbGwuZGF0YSgnbWFuYWdlcicpO1xuICAgICAgICAgICAgY29uc3QgcGVybWlzc2lvbiA9ICRjZWxsLmRhdGEoJ3Blcm1pc3Npb24nKTtcbiAgICAgICAgICAgIGNvbnN0IGlzU3lzdGVtID0gJGNlbGwuZGF0YSgnaXMtc3lzdGVtJyk7XG4gICAgICAgICAgICBjb25zdCBoYXNSZWFkID0gJGNlbGwuZGF0YSgnaGFzLXJlYWQnKTtcbiAgICAgICAgICAgIGNvbnN0IGhhc1dyaXRlID0gJGNlbGwuZGF0YSgnaGFzLXdyaXRlJyk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIGlmIChtYW5hZ2VyICYmIHBlcm1pc3Npb24gJiYgcGVybWlzc2lvbkRlc2NyaXB0aW9uc1twZXJtaXNzaW9uXSkge1xuICAgICAgICAgICAgICAgIGNvbnN0IHRvb2x0aXBEYXRhID0gYXN0ZXJpc2tNYW5hZ2Vyc0luZGV4LmJ1aWxkVG9vbHRpcERhdGEoXG4gICAgICAgICAgICAgICAgICAgIG1hbmFnZXIsIHBlcm1pc3Npb24sIGlzU3lzdGVtLCBoYXNSZWFkLCBoYXNXcml0ZSwgcGVybWlzc2lvbkRlc2NyaXB0aW9uc1twZXJtaXNzaW9uXVxuICAgICAgICAgICAgICAgICk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgY29uc3QgdG9vbHRpcENvbnRlbnQgPSBUb29sdGlwQnVpbGRlci5idWlsZENvbnRlbnQodG9vbHRpcERhdGEpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIEluaXRpYWxpemUgdG9vbHRpcFxuICAgICAgICAgICAgICAgICRjZWxsLnBvcHVwKHtcbiAgICAgICAgICAgICAgICAgICAgaHRtbDogdG9vbHRpcENvbnRlbnQsXG4gICAgICAgICAgICAgICAgICAgIHBvc2l0aW9uOiAndG9wIGNlbnRlcicsXG4gICAgICAgICAgICAgICAgICAgIGhvdmVyYWJsZTogdHJ1ZSxcbiAgICAgICAgICAgICAgICAgICAgZGVsYXk6IHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHNob3c6IDMwMCxcbiAgICAgICAgICAgICAgICAgICAgICAgIGhpZGU6IDEwMFxuICAgICAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgICAgICB2YXJpYXRpb246ICdmbG93aW5nJ1xuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEdldCBwZXJtaXNzaW9uIGRlc2NyaXB0aW9ucyBvYmplY3RcbiAgICAgKi9cbiAgICBnZXRQZXJtaXNzaW9uRGVzY3JpcHRpb25zKCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgY2FsbDoge1xuICAgICAgICAgICAgICAgIHJlYWQ6IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX2NhbGxfcmVhZCxcbiAgICAgICAgICAgICAgICB3cml0ZTogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfY2FsbF93cml0ZVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGNkcjoge1xuICAgICAgICAgICAgICAgIHJlYWQ6IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX2Nkcl9yZWFkLFxuICAgICAgICAgICAgICAgIHdyaXRlOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9jZHJfd3JpdGVcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBvcmlnaW5hdGU6IHtcbiAgICAgICAgICAgICAgICByZWFkOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9vcmlnaW5hdGVfcmVhZCxcbiAgICAgICAgICAgICAgICB3cml0ZTogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfb3JpZ2luYXRlX3dyaXRlXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgcmVwb3J0aW5nOiB7XG4gICAgICAgICAgICAgICAgcmVhZDogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfcmVwb3J0aW5nX3JlYWQsXG4gICAgICAgICAgICAgICAgd3JpdGU6IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX3JlcG9ydGluZ193cml0ZVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGFnZW50OiB7XG4gICAgICAgICAgICAgICAgcmVhZDogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfYWdlbnRfcmVhZCxcbiAgICAgICAgICAgICAgICB3cml0ZTogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfYWdlbnRfd3JpdGVcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBjb25maWc6IHtcbiAgICAgICAgICAgICAgICByZWFkOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9jb25maWdfcmVhZCxcbiAgICAgICAgICAgICAgICB3cml0ZTogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfY29uZmlnX3dyaXRlXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgZGlhbHBsYW46IHtcbiAgICAgICAgICAgICAgICByZWFkOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9kaWFscGxhbl9yZWFkLFxuICAgICAgICAgICAgICAgIHdyaXRlOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9kaWFscGxhbl93cml0ZVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIGR0bWY6IHtcbiAgICAgICAgICAgICAgICByZWFkOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9kdG1mX3JlYWQsXG4gICAgICAgICAgICAgICAgd3JpdGU6IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX2R0bWZfd3JpdGVcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBsb2c6IHtcbiAgICAgICAgICAgICAgICByZWFkOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9sb2dfcmVhZCxcbiAgICAgICAgICAgICAgICB3cml0ZTogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfbG9nX3dyaXRlXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgc3lzdGVtOiB7XG4gICAgICAgICAgICAgICAgcmVhZDogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfc3lzdGVtX3JlYWQsXG4gICAgICAgICAgICAgICAgd3JpdGU6IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX3N5c3RlbV93cml0ZVxuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIHVzZXI6IHtcbiAgICAgICAgICAgICAgICByZWFkOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF91c2VyX3JlYWQsXG4gICAgICAgICAgICAgICAgd3JpdGU6IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX3VzZXJfd3JpdGVcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICB2ZXJib3NlOiB7XG4gICAgICAgICAgICAgICAgcmVhZDogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfdmVyYm9zZV9yZWFkLFxuICAgICAgICAgICAgICAgIHdyaXRlOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF92ZXJib3NlX3dyaXRlXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgY29tbWFuZDoge1xuICAgICAgICAgICAgICAgIHJlYWQ6IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX2NvbW1hbmRfcmVhZCxcbiAgICAgICAgICAgICAgICB3cml0ZTogZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfY29tbWFuZF93cml0ZVxuICAgICAgICAgICAgfVxuICAgICAgICB9O1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogQnVpbGQgdG9vbHRpcCBkYXRhIHN0cnVjdHVyZVxuICAgICAqL1xuICAgIGJ1aWxkVG9vbHRpcERhdGEobWFuYWdlciwgcGVybWlzc2lvbiwgaXNTeXN0ZW0sIGhhc1JlYWQsIGhhc1dyaXRlLCBwZXJtRGVzYykge1xuICAgICAgICBjb25zdCB0b29sdGlwRGF0YSA9IHtcbiAgICAgICAgICAgIGhlYWRlcjogYCR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKG1hbmFnZXIpfSAtICR7cGVybWlzc2lvbi50b1VwcGVyQ2FzZSgpfWAsXG4gICAgICAgICAgICBkZXNjcmlwdGlvbjogbnVsbCxcbiAgICAgICAgICAgIGxpc3Q6IFtdXG4gICAgICAgIH07XG4gICAgICAgIFxuICAgICAgICAvLyBBZGQgY3VycmVudCBhY2Nlc3MgbGV2ZWxcbiAgICAgICAgbGV0IGFjY2Vzc0xldmVsID0gJyc7XG4gICAgICAgIGxldCBhY2Nlc3NDb2xvciA9ICcnO1xuICAgICAgICBpZiAoaGFzUmVhZCAmJiBoYXNXcml0ZSkge1xuICAgICAgICAgICAgYWNjZXNzTGV2ZWwgPSBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9hY2Nlc3NfcmVhZF93cml0ZTtcbiAgICAgICAgICAgIGFjY2Vzc0NvbG9yID0gJ2dyZWVuJztcbiAgICAgICAgfSBlbHNlIGlmIChoYXNSZWFkKSB7XG4gICAgICAgICAgICBhY2Nlc3NMZXZlbCA9IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX2FjY2Vzc19yZWFkX29ubHk7XG4gICAgICAgICAgICBhY2Nlc3NDb2xvciA9ICdibHVlJztcbiAgICAgICAgfSBlbHNlIGlmIChoYXNXcml0ZSkge1xuICAgICAgICAgICAgYWNjZXNzTGV2ZWwgPSBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9hY2Nlc3Nfd3JpdGVfb25seTtcbiAgICAgICAgICAgIGFjY2Vzc0NvbG9yID0gJ29yYW5nZSc7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIGNvbnN0IGN1cnJlbnRBY2Nlc3NMYWJlbCA9IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX2N1cnJlbnRfYWNjZXNzO1xuICAgICAgICB0b29sdGlwRGF0YS5kZXNjcmlwdGlvbiA9IGA8c3BhbiBjbGFzcz1cInVpICR7YWNjZXNzQ29sb3J9IHRleHRcIj48c3Ryb25nPiR7Y3VycmVudEFjY2Vzc0xhYmVsfTogJHthY2Nlc3NMZXZlbH08L3N0cm9uZz48L3NwYW4+YDtcbiAgICAgICAgXG4gICAgICAgIC8vIEFkZCBwZXJtaXNzaW9uIGRldGFpbHNcbiAgICAgICAgY29uc3QgYWxsb3dlZE9wZXJhdGlvbnNMYWJlbCA9IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX2FsbG93ZWRfb3BlcmF0aW9ucztcbiAgICAgICAgdG9vbHRpcERhdGEubGlzdC5wdXNoKHtcbiAgICAgICAgICAgIHRlcm06IGFsbG93ZWRPcGVyYXRpb25zTGFiZWwsXG4gICAgICAgICAgICBkZWZpbml0aW9uOiBudWxsXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgaWYgKGhhc1JlYWQpIHtcbiAgICAgICAgICAgIGNvbnN0IHJlYWRMYWJlbCA9IGdsb2JhbFRyYW5zbGF0ZS5hbV9SZWFkO1xuICAgICAgICAgICAgdG9vbHRpcERhdGEubGlzdC5wdXNoKHtcbiAgICAgICAgICAgICAgICB0ZXJtOiByZWFkTGFiZWwsXG4gICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogcGVybURlc2MucmVhZFxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIGlmIChoYXNXcml0ZSkge1xuICAgICAgICAgICAgY29uc3Qgd3JpdGVMYWJlbCA9IGdsb2JhbFRyYW5zbGF0ZS5hbV9Xcml0ZTtcbiAgICAgICAgICAgIHRvb2x0aXBEYXRhLmxpc3QucHVzaCh7XG4gICAgICAgICAgICAgICAgdGVybTogd3JpdGVMYWJlbCxcbiAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBwZXJtRGVzYy53cml0ZVxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIEFkZCByZXN0cmljdGlvbnMgaWYgYW55XG4gICAgICAgIGlmICghaGFzUmVhZCB8fCAhaGFzV3JpdGUpIHtcbiAgICAgICAgICAgIGNvbnN0IHJlc3RyaWN0aW9uc0xhYmVsID0gZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfcmVzdHJpY3Rpb25zO1xuICAgICAgICAgICAgdG9vbHRpcERhdGEubGlzdC5wdXNoKHtcbiAgICAgICAgICAgICAgICB0ZXJtOiByZXN0cmljdGlvbnNMYWJlbCxcbiAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBudWxsXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgaWYgKCFoYXNSZWFkKSB7XG4gICAgICAgICAgICAgICAgY29uc3QgY2Fubm90UmVhZExhYmVsID0gZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfY2Fubm90X3JlYWQ7XG4gICAgICAgICAgICAgICAgdG9vbHRpcERhdGEubGlzdC5wdXNoKGAke2Nhbm5vdFJlYWRMYWJlbH06ICR7cGVybURlc2MucmVhZH1gKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmICghaGFzV3JpdGUpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBjYW5ub3RXcml0ZUxhYmVsID0gZ2xvYmFsVHJhbnNsYXRlLmFtX3Rvb2x0aXBfY2Fubm90X3dyaXRlO1xuICAgICAgICAgICAgICAgIHRvb2x0aXBEYXRhLmxpc3QucHVzaChgJHtjYW5ub3RXcml0ZUxhYmVsfTogJHtwZXJtRGVzYy53cml0ZX1gKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gQWRkIHN5c3RlbSBtYW5hZ2VyIHdhcm5pbmcgaWYgYXBwbGljYWJsZVxuICAgICAgICBpZiAoaXNTeXN0ZW0pIHtcbiAgICAgICAgICAgIHRvb2x0aXBEYXRhLndhcm5pbmcgPSB7XG4gICAgICAgICAgICAgICAgaGVhZGVyOiBnbG9iYWxUcmFuc2xhdGUuYW1fdG9vbHRpcF9zeXN0ZW1fbWFuYWdlcl93YXJuaW5nLFxuICAgICAgICAgICAgICAgIHRleHQ6IGdsb2JhbFRyYW5zbGF0ZS5hbV90b29sdGlwX3N5c3RlbV9tYW5hZ2VyX3dhcm5pbmdfdGV4dFxuICAgICAgICAgICAgfTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgcmV0dXJuIHRvb2x0aXBEYXRhO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSB0YWJsZSBldmVudCBoYW5kbGVyc1xuICAgICAqL1xuICAgIGluaXRpYWxpemVUYWJsZUV2ZW50cygpIHtcbiAgICAgICAgLy8gVXNlIGV2ZW50IGRlbGVnYXRpb24gZm9yIGR5bmFtaWNhbGx5IGdlbmVyYXRlZCBjb250ZW50XG4gICAgICAgIGNvbnN0ICRjb250YWluZXIgPSAkKCcjYXN0ZXJpc2stbWFuYWdlcnMtdGFibGUtY29udGFpbmVyJyk7XG4gICAgICAgIFxuICAgICAgICAvLyBEb3VibGUgY2xpY2sgdG8gZWRpdCAoZXhjbHVkZSBhY3Rpb24gYnV0dG9ucyBjb2x1bW4pXG4gICAgICAgICRjb250YWluZXIub24oJ2RibGNsaWNrJywgJy5tYW5hZ2VyLXJvdyB0ZDpub3QoLnJpZ2h0LmFsaWduZWQpJywgKGUpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGlkID0gJChlLnRhcmdldCkuY2xvc2VzdCgndHInKS5hdHRyKCdkYXRhLWlkJyk7XG4gICAgICAgICAgICBpZiAoaWQpIHtcbiAgICAgICAgICAgICAgICB3aW5kb3cubG9jYXRpb24gPSBgJHtnbG9iYWxSb290VXJsfWFzdGVyaXNrLW1hbmFnZXJzL21vZGlmeS8ke2lkfWA7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gQ29weSBidXR0b24gaGFuZGxlclxuICAgICAgICAkY29udGFpbmVyLm9uKCdjbGljaycsICdhLmNvcHknLCAoZSkgPT4ge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgY29uc3QgaWQgPSAkKGUuY3VycmVudFRhcmdldCkuYXR0cignZGF0YS12YWx1ZScpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICBpZiAoaWQpIHtcbiAgICAgICAgICAgICAgICAvLyBSZWRpcmVjdCB0byBtb2RpZnkgcGFnZSB3aXRoIGNvcHktc291cmNlIHBhcmFtZXRlclxuICAgICAgICAgICAgICAgIHdpbmRvdy5sb2NhdGlvbiA9IGAke2dsb2JhbFJvb3RVcmx9YXN0ZXJpc2stbWFuYWdlcnMvbW9kaWZ5P2NvcHktc291cmNlPSR7aWR9YDtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBMZXQgZGVsZXRlLXNvbWV0aGluZy5qcyBoYW5kbGUgdGhlIGZpcnN0IGNsaWNrLCB3ZSBqdXN0IHByZXZlbnQgZGVmYXVsdCBuYXZpZ2F0aW9uXG4gICAgICAgICRjb250YWluZXIub24oJ2NsaWNrJywgJ2EuZGVsZXRlLnR3by1zdGVwcy1kZWxldGUnLCBmdW5jdGlvbihlKSB7XG4gICAgICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgICAvLyBEb24ndCBzdG9wIHByb3BhZ2F0aW9uIC0gYWxsb3cgZGVsZXRlLXNvbWV0aGluZy5qcyB0byB3b3JrXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gRGVsZXRlIGJ1dHRvbiBoYW5kbGVyIC0gd29ya3Mgd2l0aCB0d28tc3RlcHMtZGVsZXRlIGxvZ2ljXG4gICAgICAgIC8vIFRoaXMgd2lsbCBiZSB0cmlnZ2VyZWQgYWZ0ZXIgZGVsZXRlLXNvbWV0aGluZy5qcyByZW1vdmVzIHRoZSB0d28tc3RlcHMtZGVsZXRlIGNsYXNzXG4gICAgICAgICRjb250YWluZXIub24oJ2NsaWNrJywgJ2EuZGVsZXRlOm5vdCgudHdvLXN0ZXBzLWRlbGV0ZSknLCBmdW5jdGlvbihlKSB7XG4gICAgICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgICBjb25zdCAkYnV0dG9uID0gJCh0aGlzKTtcbiAgICAgICAgICAgIGNvbnN0IGlkID0gJGJ1dHRvbi5hdHRyKCdkYXRhLXZhbHVlJyk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIGlmIChpZCkge1xuICAgICAgICAgICAgICAgICRidXR0b24uYWRkQ2xhc3MoJ2xvYWRpbmcgZGlzYWJsZWQnKTtcbiAgICAgICAgICAgICAgICBBc3Rlcmlza01hbmFnZXJzQVBJLmRlbGV0ZVJlY29yZChpZCwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgPT09IHRydWUpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8vIFJlbG9hZCB0aGUgZW50aXJlIHBhZ2UgdG8gZW5zdXJlIGNsZWFuIHN0YXRlXG4gICAgICAgICAgICAgICAgICAgICAgICB3aW5kb3cubG9jYXRpb24uaHJlZiA9IGAke2dsb2JhbFJvb3RVcmx9YXN0ZXJpc2stbWFuYWdlcnMvaW5kZXhgO1xuICAgICAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAgICAgVXNlck1lc3NhZ2Uuc2hvd011bHRpU3RyaW5nKHJlc3BvbnNlPy5tZXNzYWdlcyB8fCBnbG9iYWxUcmFuc2xhdGUuYW1fRXJyb3JEZWxldGluZ01hbmFnZXIpO1xuICAgICAgICAgICAgICAgICAgICAgICAgJGJ1dHRvbi5yZW1vdmVDbGFzcygnbG9hZGluZyBkaXNhYmxlZCcpO1xuICAgICAgICAgICAgICAgICAgICAgICAgLy8gUmVzdG9yZSB0d28tc3RlcHMtZGVsZXRlIGNsYXNzIGlmIGRlbGV0aW9uIGZhaWxlZFxuICAgICAgICAgICAgICAgICAgICAgICAgJGJ1dHRvbi5hZGRDbGFzcygndHdvLXN0ZXBzLWRlbGV0ZScpO1xuICAgICAgICAgICAgICAgICAgICAgICAgJGJ1dHRvbi5maW5kKCdpJykucmVtb3ZlQ2xhc3MoJ2Nsb3NlJykuYWRkQ2xhc3MoJ3RyYXNoJyk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGFmdGVyIGRhdGEgaXMgbG9hZGVkXG4gICAgICogQHBhcmFtIHtBcnJheX0gZGF0YSAtIEFycmF5IG9mIG1hbmFnZXIgb2JqZWN0c1xuICAgICAqL1xuICAgIG9uRGF0YUxvYWRlZChkYXRhKSB7XG4gICAgICAgIC8vIEFkZGl0aW9uYWwgcHJvY2Vzc2luZyBhZnRlciBkYXRhIGxvYWQgaWYgbmVlZGVkXG4gICAgfVxufTtcblxuLyoqXG4gKiBJbml0aWFsaXplIEFzdGVyaXNrIE1hbmFnZXJzIHRhYmxlIG9uIGRvY3VtZW50IHJlYWR5XG4gKi9cbiQoZG9jdW1lbnQpLnJlYWR5KCgpID0+IHtcbiAgICBhc3Rlcmlza01hbmFnZXJzSW5kZXguaW5pdGlhbGl6ZSgpO1xufSk7XG4iXX0=