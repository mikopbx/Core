"use strict";

function _toConsumableArray(arr) { return _arrayWithoutHoles(arr) || _iterableToArray(arr) || _unsupportedIterableToArray(arr) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _unsupportedIterableToArray(o, minLen) { if (!o) return; if (typeof o === "string") return _arrayLikeToArray(o, minLen); var n = Object.prototype.toString.call(o).slice(8, -1); if (n === "Object" && o.constructor) n = o.constructor.name; if (n === "Map" || n === "Set") return Array.from(o); if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray(o, minLen); }

function _iterableToArray(iter) { if (typeof Symbol !== "undefined" && iter[Symbol.iterator] != null || iter["@@iterator"] != null) return Array.from(iter); }

function _arrayWithoutHoles(arr) { if (Array.isArray(arr)) return _arrayLikeToArray(arr); }

function _arrayLikeToArray(arr, len) { if (len == null || len > arr.length) len = arr.length; for (var i = 0, arr2 = new Array(len); i < len; i++) { arr2[i] = arr[i]; } return arr2; }

function ownKeys(object, enumerableOnly) { var keys = Object.keys(object); if (Object.getOwnPropertySymbols) { var symbols = Object.getOwnPropertySymbols(object); if (enumerableOnly) { symbols = symbols.filter(function (sym) { return Object.getOwnPropertyDescriptor(object, sym).enumerable; }); } keys.push.apply(keys, symbols); } return keys; }

function _objectSpread(target) { for (var i = 1; i < arguments.length; i++) { var source = arguments[i] != null ? arguments[i] : {}; if (i % 2) { ownKeys(Object(source), true).forEach(function (key) { _defineProperty(target, key, source[key]); }); } else if (Object.getOwnPropertyDescriptors) { Object.defineProperties(target, Object.getOwnPropertyDescriptors(source)); } else { ownKeys(Object(source)).forEach(function (key) { Object.defineProperty(target, key, Object.getOwnPropertyDescriptor(source, key)); }); } } return target; }

function _defineProperty(obj, key, value) { if (key in obj) { Object.defineProperty(obj, key, { value: value, enumerable: true, configurable: true, writable: true }); } else { obj[key] = value; } return obj; }

function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

function _defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } }

function _createClass(Constructor, protoProps, staticProps) { if (protoProps) _defineProperties(Constructor.prototype, protoProps); if (staticProps) _defineProperties(Constructor, staticProps); return Constructor; }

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

/* global globalRootUrl, SemanticLocalization, globalTranslate, UserMessage, ExtensionsAPI, SecurityUtils */

/**
 * Base class for MikoPBX index table management with ACL support
 * 
 * Provides common functionality for DataTable-based index pages including:
 * - Server-side ACL permission checking
 * - Dynamic action button rendering based on permissions
 * - Unified description truncation with popup support
 * - Copy functionality support
 * - Custom action buttons
 * - Two-step delete confirmation
 * - Double-click editing
 * 
 * @class PbxDataTableIndex 
 */
var PbxDataTableIndex = /*#__PURE__*/function () {
  /**
   * Create a new PbxDataTableIndex instance
   * 
   * @param {Object} config - Configuration object
   * @param {string} config.tableId - HTML table element ID
   * @param {Object} config.apiModule - API module for data operations
   * @param {string} config.routePrefix - URL route prefix (e.g., 'call-queues')
   * @param {Object} config.translations - Translation keys for messages
   * @param {Array} config.columns - DataTable column definitions
   * @param {boolean} [config.showSuccessMessages=false] - Show success messages on delete
   * @param {boolean} [config.showInfo=false] - Show DataTable info
   * @param {Array} [config.actionButtons=['edit', 'delete']] - Standard action buttons to show
   * @param {Array} [config.customActionButtons=[]] - Custom action button definitions
   * @param {Object} [config.descriptionSettings] - Description truncation settings
   * @param {Function} [config.onDataLoaded] - Callback after data loaded
   * @param {Function} [config.onDrawCallback] - Callback after table draw
   * @param {Function} [config.onPermissionsLoaded] - Callback after permissions loaded
   * @param {Function} [config.customDeleteHandler] - Custom delete handler
   * @param {Function} [config.onAfterDelete] - Callback after successful deletion
   * @param {Function} [config.getModifyUrl] - Custom URL generator for modify/edit actions
   * @param {boolean} [config.orderable=true] - Enable/disable sorting for all columns
   * @param {Array} [config.order=[[0, 'asc']]] - Default sort order
   * @param {Object} [config.ajaxData] - Additional data parameters for AJAX requests
   * @param {boolean} [config.serverSide=false] - Enable server-side processing
   * @param {Function} [config.customDeletePermissionCheck] - Function to check if delete is allowed for a row
   */
  function PbxDataTableIndex(config) {
    _classCallCheck(this, PbxDataTableIndex);

    // Core configuration
    this.tableId = config.tableId;
    this.apiModule = config.apiModule;
    this.routePrefix = config.routePrefix;
    this.translations = config.translations || {};
    this.columns = config.columns || [];
    this.showSuccessMessages = config.showSuccessMessages || false;
    this.showInfo = config.showInfo || false;
    this.dataTableOptions = config.dataTableOptions || {}; // Sorting configuration (backward compatible)

    this.orderable = config.orderable !== undefined ? config.orderable : true;
    this.enableSearchIndex = config.enableSearchIndex !== false; // Default true
    // Adjust default sort order if search_index is added (it will be column 0)

    this.order = config.order || (this.enableSearchIndex ? [[1, 'asc']] : [[0, 'asc']]); // Permission state (loaded from server)

    this.permissions = {
      save: false,
      modify: false,
      edit: false,
      "delete": false,
      copy: false,
      custom: {}
    }; // Action buttons configuration

    this.actionButtons = config.actionButtons || ['edit', 'delete'];
    this.customActionButtons = config.customActionButtons || []; // Description truncation settings

    this.descriptionSettings = Object.assign({
      maxLines: 3,
      dynamicHeight: false,
      calculateLines: null
    }, config.descriptionSettings || {}); // Internal properties

    this.$table = $("#".concat(this.tableId));
    this.dataTable = {}; // Optional callbacks

    this.onDataLoaded = config.onDataLoaded;
    this.onDrawCallback = config.onDrawCallback;
    this.onPermissionsLoaded = config.onPermissionsLoaded;
    this.customDeleteHandler = config.customDeleteHandler;
    this.onAfterDelete = config.onAfterDelete;
    this.getModifyUrl = config.getModifyUrl;
    this.customDeletePermissionCheck = config.customDeletePermissionCheck;
    this.ajaxData = config.ajaxData || {};
    this.serverSide = config.serverSide || false;
  }
  /**
   * Initialize the module with permission loading
   */


  _createClass(PbxDataTableIndex, [{
    key: "initialize",
    value: async function initialize() {
      try {
        // Show loader while initializing
        this.showLoader(); // First, load permissions from server

        await this.loadPermissions(); // Initialize DataTable (will handle loader/empty state in data callback)

        this.initializeDataTable();
      } catch (error) {
        console.error('Failed to initialize PbxDataTableIndex:', error);
        UserMessage.showError(globalTranslate.ex_ErrorInitializingTable);
        this.hideLoader();
        this.toggleEmptyPlaceholder(true);
      }
    }
    /**
     * Load permissions from server
     */

  }, {
    key: "loadPermissions",
    value: async function loadPermissions() {
      try {
        var response = await $.ajax({
          url: "".concat(globalRootUrl, "acl/checkPermissions"),
          method: 'GET',
          data: {
            controller: this.routePrefix
          },
          dataType: 'json'
        });

        if (response.success && response.data) {
          Object.assign(this.permissions, response.data);

          if (this.onPermissionsLoaded) {
            this.onPermissionsLoaded(this.permissions);
          }
        }
      } catch (error) {
        console.warn('Failed to load permissions, using defaults:', error); // On error, default to no permissions for safety
      }
    }
    /**
     * Initialize DataTable with common configuration
     */

  }, {
    key: "initializeDataTable",
    value: function initializeDataTable() {
      var _this = this;

      // Add the datatable-width-constrained class to the table
      this.$table.addClass('datatable-width-constrained'); // Add missing header cells if needed for search_index column

      this.ensureHeaderCells();
      var processedColumns = this.processColumns(); // v3 API format with getList method

      var ajaxConfig;

      if (typeof this.apiModule.getList === 'function') {
        // v3 format with getList method - use custom ajax function
        ajaxConfig = function ajaxConfig(data, callback, settings) {
          _this.apiModule.getList(_this.ajaxData, function (response) {
            var processedData = _this.handleDataLoad(response);

            callback({
              data: processedData
            });
          });
        };
      } else {
        console.error('API module does not have getList method');
        ajaxConfig = {
          data: []
        };
      }

      var config = _objectSpread({
        ajax: ajaxConfig,
        columns: processedColumns,
        order: this.order,
        ordering: this.orderable,
        lengthChange: false,
        paging: false,
        searching: true,
        info: this.showInfo,
        autoWidth: false,
        language: SemanticLocalization.dataTableLocalisation,
        drawCallback: function drawCallback() {
          return _this.handleDrawCallback();
        }
      }, this.dataTableOptions);

      this.dataTable = this.$table.DataTable(config); // Initialize handlers

      this.initializeDeleteHandler();
      this.initializeCopyHandler();
      this.initializeCustomHandlers();
    }
    /**
     * Process column definitions and add action column if needed
     */

  }, {
    key: "processColumns",
    value: function processColumns() {
      var columns = _toConsumableArray(this.columns); // Add hidden search_index column at the beginning if enabled and not present
      // This column contains all searchable text without HTML formatting


      if (this.enableSearchIndex && !columns.find(function (col) {
        return col.data === 'search_index';
      })) {
        columns.unshift({
          data: 'search_index',
          visible: false,
          searchable: true,
          orderable: false,
          defaultContent: '',
          render: function render(data, type, row) {
            // The hidden cell is filled through innerHTML too, the text is needed for search only
            if (type === 'display') {
              return '';
            } // DataTables decodes search text with "&" through innerHTML, so it is escaped as well
            // If search_index is not provided by backend, generate it from row data


            if (data) {
              return SecurityUtils.escapeHtml(data);
            } // Fallback: generate search index from visible fields


            var searchableFields = [];
            Object.keys(row).forEach(function (key) {
              // Skip internal fields and represent fields (they're often duplicates)
              if (key !== 'search_index' && key !== 'id' && key !== 'uniqid' && key !== 'DT_RowId' && !key.endsWith('_represent')) {
                var value = row[key];

                if (value && typeof value === 'string') {
                  // Strip HTML tags and add to searchable fields
                  var cleanValue = value.replace(/<[^>]*>/g, '').trim();

                  if (cleanValue) {
                    searchableFields.push(cleanValue);
                  }
                } else if (value && typeof value === 'number') {
                  searchableFields.push(value.toString());
                }
              }
            }); // Also process _represent fields as they contain user-friendly text

            Object.keys(row).forEach(function (key) {
              if (key.endsWith('_represent') && row[key]) {
                var cleanValue = String(row[key]).replace(/<[^>]*>/g, '').trim();

                if (cleanValue) {
                  searchableFields.push(cleanValue);
                }
              }
            });
            return SecurityUtils.escapeHtml(searchableFields.join(' ').toLowerCase());
          }
        });
      } // If sorting is globally disabled, ensure all columns respect it


      if (!this.orderable) {
        columns.forEach(function (col) {
          // Preserve explicit orderable: false, but override true or undefined
          if (col.orderable !== false) {
            col.orderable = false;
          }
        });
      } // Add standard action column if not already present


      if (!columns.find(function (col) {
        return col.isActionColumn;
      })) {
        columns.push(this.createActionColumn());
      }

      return columns;
    }
    /**
     * Create standard action column with permission-based rendering
     */

  }, {
    key: "createActionColumn",
    value: function createActionColumn() {
      var _this2 = this;

      return {
        data: null,
        orderable: false,
        searchable: false,
        className: 'right aligned collapsing',
        isActionColumn: true,
        render: function render(data, type, row) {
          var buttons = []; // Get the record ID - check for both uniqid and id fields

          var recordId = row.uniqid || row.id || ''; // Edit button

          if (_this2.actionButtons.includes('edit') && (_this2.permissions.modify || _this2.permissions.edit)) {
            // Use custom getModifyUrl if provided, otherwise use default
            var modifyUrl = _this2.getModifyUrl ? _this2.getModifyUrl(recordId) : "".concat(globalRootUrl).concat(_this2.routePrefix, "/modify/").concat(recordId);
            buttons.push("\n                        <a href=\"".concat(modifyUrl, "\" \n                           class=\"ui button edit popuped\" \n                           data-content=\"").concat(globalTranslate.bt_ToolTipEdit, "\">\n                            <i class=\"icon edit blue\"></i>\n                        </a>\n                    "));
          } // Copy button


          if (_this2.actionButtons.includes('copy') && _this2.permissions.copy) {
            buttons.push("\n                        <a href=\"#\" \n                           data-value=\"".concat(recordId, "\"\n                           class=\"ui button copy popuped\" \n                           data-content=\"").concat(globalTranslate.bt_ToolTipCopy, "\">\n                            <i class=\"icon copy outline blue\"></i>\n                        </a>\n                    "));
          } // Custom buttons


          _this2.customActionButtons.forEach(function (customButton) {
            if (_this2.permissions.custom && _this2.permissions.custom[customButton.name]) {
              var href = customButton.href || '#';
              var dataValue = customButton.includeId ? "data-value=\"".concat(recordId, "\"") : '';
              buttons.push("\n                            <a href=\"".concat(href, "\" \n                               ").concat(dataValue, "\n                               class=\"ui button ").concat(customButton["class"], " popuped\" \n                               data-content=\"").concat(SecurityUtils.escapeHtml(customButton.tooltip), "\">\n                                <i class=\"").concat(customButton.icon, "\"></i>\n                            </a>\n                        "));
            }
          }); // Delete button (always last)


          if (_this2.actionButtons.includes('delete') && _this2.permissions["delete"]) {
            // Check if custom delete permission check is needed
            var canDelete = true;

            if (_this2.customDeletePermissionCheck && typeof _this2.customDeletePermissionCheck === 'function') {
              canDelete = _this2.customDeletePermissionCheck(row);
            }

            if (canDelete) {
              buttons.push("\n                            <a href=\"#\"\n                               data-value=\"".concat(recordId, "\"\n                               class=\"ui button delete two-steps-delete popuped\"\n                               data-content=\"").concat(globalTranslate.bt_ToolTipDelete, "\">\n                                <i class=\"icon trash red\"></i>\n                            </a>\n                        "));
            } else {
              // Show disabled delete button with explanation
              buttons.push("\n                            <a href=\"#\"\n                               class=\"ui button delete disabled popuped\"\n                               data-content=\"".concat(_this2.translations.deleteDisabledTooltip || globalTranslate.bt_CannotDelete, "\">\n                                <i class=\"icon trash grey\"></i>\n                            </a>\n                        "));
            }
          }

          return buttons.length > 0 ? "<div class=\"ui tiny basic icon buttons action-buttons\">".concat(buttons.join(''), "</div>") : '';
        }
      };
    }
    /**
     * Handle data load and empty state management
     * v3 API format: {result: boolean, data: array} or {data: {items: array}}
     */

  }, {
    key: "handleDataLoad",
    value: function handleDataLoad(response) {
      // Hide loader first
      this.hideLoader();
      var data = [];
      var isSuccess = false; // Check for error response

      if (!response || response.result === false) {
        isSuccess = false;
        data = [];
      } // Standard v3 format with data array
      else if (Array.isArray(response.data)) {
        isSuccess = true;
        data = response.data;
      } // v3 format with items property
      else if (response.data && Array.isArray(response.data.items)) {
        isSuccess = true;
        data = response.data.items;
      } // Fallback for responses with result:true but no data
      else if (response.result === true) {
        isSuccess = true;
        data = [];
      }

      var isEmpty = !isSuccess || data.length === 0;
      this.toggleEmptyPlaceholder(isEmpty);

      if (isEmpty && !isSuccess) {
        UserMessage.showError(globalTranslate.ex_ErrorLoadingData);
      }

      if (this.onDataLoaded) {
        // Pass normalized response to callback
        var normalizedResponse = {
          result: isSuccess,
          data: data
        };
        this.onDataLoaded(normalizedResponse);
      }

      return data;
    }
    /**
     * Handle draw callback for post-render operations
     */

  }, {
    key: "handleDrawCallback",
    value: function handleDrawCallback() {
      // Initialize Semantic UI popups
      this.$table.find('.popuped').popup(); // Move Add New button to DataTables wrapper

      this.repositionAddButton(); // Initialize double-click editing

      this.initializeDoubleClickEdit(); // Hide pagination controls when all records fit on one page

      this.togglePaginationVisibility(); // Custom draw callback

      if (this.onDrawCallback) {
        this.onDrawCallback();
      }
    }
    /**
     * Toggle pagination visibility based on page count
     * Hides pagination when all records fit on a single page
     */

  }, {
    key: "togglePaginationVisibility",
    value: function togglePaginationVisibility() {
      var _this3 = this;

      // Use setTimeout to ensure DataTable is fully initialized
      setTimeout(function () {
        // Get the DataTable instance
        var table = _this3.$table.DataTable();

        if (table && table.page) {
          var info = table.page.info();

          var tableId = _this3.$table.attr('id');

          var $paginateContainer = $("#".concat(tableId, "_paginate"));

          if ($paginateContainer.length) {
            if (info.pages <= 1) {
              // Hide pagination when there's only one page
              $paginateContainer.hide();
            } else {
              // Show pagination when there are multiple pages
              $paginateContainer.show();
            }
          }
        }
      }, 0);
    }
    /**
     * Ensure table has enough header cells for all columns
     * This is needed when we add the hidden search_index column programmatically
     */

  }, {
    key: "ensureHeaderCells",
    value: function ensureHeaderCells() {
      if (!this.enableSearchIndex) {
        return;
      }

      var $thead = this.$table.find('thead');

      if (!$thead.length) {
        // Create thead if it doesn't exist
        this.$table.prepend('<thead><tr></tr></thead>');
      }

      var $headerRow = this.$table.find('thead tr').first(); // Add a hidden header cell at the beginning for search_index
      // DataTables requires matching number of th elements and columns

      $headerRow.prepend('<th style="display:none;">Search Index</th>');
    }
    /**
     * Reposition Add New button to DataTables wrapper
     */

  }, {
    key: "repositionAddButton",
    value: function repositionAddButton() {
      var $addButton = $('#add-new-button');
      var $wrapper = $("#".concat(this.tableId, "_wrapper"));
      var $leftColumn = $wrapper.find('.eight.wide.column').first();

      if ($addButton.length && $leftColumn.length && this.permissions.save) {
        $leftColumn.append($addButton);
        $addButton.show();
      }
    }
    /**
     * Initialize delete handler with two-step confirmation
     */

  }, {
    key: "initializeDeleteHandler",
    value: function initializeDeleteHandler() {
      var _this4 = this;

      // DeleteSomething.js handles first click
      // We handle second click when two-steps-delete class is removed
      this.$table.on('click', 'a.delete:not(.two-steps-delete)', function (e) {
        e.preventDefault();
        var $button = $(e.currentTarget);
        var recordId = $button.attr('data-value'); // Add loading state

        $button.addClass('loading disabled');

        if (_this4.customDeleteHandler) {
          _this4.customDeleteHandler(recordId, function (response) {
            return _this4.cbAfterDeleteRecord(response);
          });
        } else {
          _this4.apiModule.deleteRecord(recordId, function (response) {
            return _this4.cbAfterDeleteRecord(response);
          });
        }
      });
    }
    /**
     * Initialize copy handler
     */

  }, {
    key: "initializeCopyHandler",
    value: function initializeCopyHandler() {
      var _this5 = this;

      this.$table.on('click', 'a.copy', function (e) {
        e.preventDefault();
        var recordId = $(e.currentTarget).attr('data-value'); // Use same logic as modify URL but add copy parameter

        var copyUrl;

        if (_this5.getModifyUrl) {
          // Use custom getModifyUrl and add copy parameter
          var modifyUrl = _this5.getModifyUrl(recordId);

          if (modifyUrl) {
            // Remove recordId from URL and add copy parameter
            var baseUrl = modifyUrl.replace("/".concat(recordId), '');
            copyUrl = "".concat(baseUrl, "/?copy=").concat(recordId);
          }
        } else {
          // Default URL pattern
          copyUrl = "".concat(globalRootUrl).concat(_this5.routePrefix, "/modify/?copy=").concat(recordId);
        } // Redirect to copy URL


        if (copyUrl) {
          window.location = copyUrl;
        }
      });
    }
    /**
     * Initialize custom button handlers
     */

  }, {
    key: "initializeCustomHandlers",
    value: function initializeCustomHandlers() {
      var _this6 = this;

      this.customActionButtons.forEach(function (customButton) {
        if (customButton.onClick) {
          _this6.$table.on('click', "a.".concat(customButton["class"]), function (e) {
            e.preventDefault();
            var recordId = $(e.currentTarget).attr('data-value');
            customButton.onClick(recordId);
          });
        }
      });
    }
    /**
     * Callback after record deletion
     */

  }, {
    key: "cbAfterDeleteRecord",
    value: function cbAfterDeleteRecord(response) {
      var _this7 = this;

      if (response.result === true) {
        // Reload table data with callback support
        var reloadCallback = function reloadCallback() {
          // Call custom after-delete callback if provided
          if (typeof _this7.onAfterDelete === 'function') {
            _this7.onAfterDelete(response);
          }
        }; // Reload table and execute callback


        this.dataTable.ajax.reload(reloadCallback, false); // Update related components

        if (typeof ExtensionsAPI !== 'undefined' && ExtensionsAPI.cbOnDataChanged) {
          ExtensionsAPI.cbOnDataChanged();
        } // Success message removed - no need to show success for deletion operations

      } else {
        var _response$messages;

        // Show error message
        var errorMessage = ((_response$messages = response.messages) === null || _response$messages === void 0 ? void 0 : _response$messages.error) || this.translations.deleteError || globalTranslate.ex_ImpossibleToDeleteRecord;
        UserMessage.showError(errorMessage);
      } // Remove loading state from all delete buttons


      this.$table.find('a.delete').removeClass('loading disabled');
    }
    /**
     * Show loader while loading data
     */

  }, {
    key: "showLoader",
    value: function showLoader() {
      // Hide everything first
      // Find the table's parent container - need the original container, not the DataTables wrapper
      var $wrapper = this.$table.closest('div[id$="_wrapper"]');
      var $container;

      if ($wrapper.length) {
        // Get the parent of the wrapper (should be the original container)
        $container = $wrapper.parent('div[id]');
      } // Fallback if structure is different


      if (!$container || !$container.length) {
        $container = this.$table.closest('div[id]:not([id$="_wrapper"])');
      }

      var $placeholder = $('#empty-table-placeholder');
      var $addButton = $('#add-new-button');
      $container.hide();
      $placeholder.hide();
      $addButton.hide(); // Create and show loader if not exists

      var $loader = $('#table-data-loader');

      if (!$loader.length) {
        // Create a segment with loader for better visual appearance
        $loader = $("\n                <div id=\"table-data-loader\" class=\"ui segment\" style=\"min-height: 200px; position: relative;\">\n                    <div class=\"ui active inverted dimmer\">\n                        <div class=\"ui text loader\">".concat(globalTranslate.ex_LoadingData, "</div>\n                    </div>\n                </div>\n            ")); // Insert loader in the appropriate place

        if ($container.length && $container.parent().length) {
          $container.before($loader);
        } else if ($placeholder.length && $placeholder.parent().length) {
          $placeholder.before($loader);
        } else {
          // Fallback: append to body or parent container
          var $parent = this.$table.closest('.pusher') || this.$table.parent();
          $parent.append($loader);
        }
      }

      $loader.show();
    }
    /**
     * Hide loader
     */

  }, {
    key: "hideLoader",
    value: function hideLoader() {
      $('#table-data-loader').hide();
    }
    /**
     * Toggle empty table placeholder visibility
     */

  }, {
    key: "toggleEmptyPlaceholder",
    value: function toggleEmptyPlaceholder(isEmpty) {
      // Find the table's parent container - need the original container, not the DataTables wrapper
      // DataTables wraps the table in a div with id ending in '_wrapper'
      // We need to find the parent of that wrapper which is the original container
      var $wrapper = this.$table.closest('div[id$="_wrapper"]');
      var $container;

      if ($wrapper.length) {
        // Get the parent of the wrapper (should be the original container)
        $container = $wrapper.parent('div[id]');
      } // Fallback if structure is different


      if (!$container || !$container.length) {
        $container = this.$table.closest('div[id]:not([id$="_wrapper"])');
      }

      var $addButton = $('#add-new-button');
      var $placeholder = $('#empty-table-placeholder');

      if (isEmpty) {
        $container.hide();
        $addButton.hide(); // Make sure placeholder is visible

        if ($placeholder.length) {
          $placeholder.show();
        }
      } else {
        if ($placeholder.length) {
          $placeholder.hide();
        }

        if (this.permissions.save) {
          $addButton.show();
        }

        $container.show();
      }
    }
    /**
     * Initialize double-click for editing
     * Excludes action button cells to avoid conflicts
     */

  }, {
    key: "initializeDoubleClickEdit",
    value: function initializeDoubleClickEdit() {
      var _this8 = this;

      this.$table.on('dblclick', 'tbody td:not(.right.aligned)', function (e) {
        var data = _this8.dataTable.row(e.currentTarget).data(); // Get the record ID - check for both uniqid and id fields


        var recordId = data && (data.uniqid || data.id);

        if (recordId && (_this8.permissions.modify || _this8.permissions.edit)) {
          // Use custom getModifyUrl if provided, otherwise use default
          var modifyUrl = _this8.getModifyUrl ? _this8.getModifyUrl(recordId) : "".concat(globalRootUrl).concat(_this8.routePrefix, "/modify/").concat(recordId);
          window.location = modifyUrl;
        }
      });
    }
    /**
     * Create a unified description renderer with truncation support
     * 
     * @returns {Function} Renderer function for DataTables
     */

  }, {
    key: "createDescriptionRenderer",
    value: function createDescriptionRenderer() {
      var _this9 = this;

      return function (data, type, row) {
        if (!data || data.trim() === '') {
          return '—';
        }

        if (type === 'display') {
          // Escape HTML to prevent XSS
          var safeDesc = window.SecurityUtils.escapeHtml(data);
          var descriptionLines = safeDesc.split('\n').filter(function (line) {
            return line.trim() !== '';
          }); // Calculate max lines

          var maxLines = _this9.descriptionSettings.maxLines;

          if (_this9.descriptionSettings.dynamicHeight && _this9.descriptionSettings.calculateLines) {
            maxLines = _this9.descriptionSettings.calculateLines(row);
          }

          if (descriptionLines.length <= maxLines) {
            // Description fits - show with preserved formatting
            var formattedDesc = descriptionLines.join('<br>');
            return "<div class=\"description-text\" style=\"line-height: 1.3;\">".concat(formattedDesc, "</div>");
          } else {
            // Description too long - truncate with popup
            var visibleLines = descriptionLines.slice(0, maxLines);
            visibleLines[maxLines - 1] += '...';
            var truncatedDesc = visibleLines.join('<br>');
            var fullDesc = descriptionLines.join('\n');
            return "<div class=\"description-text truncated popuped\" \n                               data-content=\"".concat(fullDesc, "\" \n                               data-position=\"top right\" \n                               data-variation=\"wide\"\n                               style=\"cursor: help; border-bottom: 1px dotted #999; line-height: 1.3;\">\n                        ").concat(truncatedDesc, "\n                    </div>");
          }
        } // DataTables decodes search text with "&" through innerHTML, other operations get plain text


        return type === 'filter' ? SecurityUtils.escapeHtml(data) : data;
      };
    }
    /**
     * Destroy the DataTable and cleanup
     */

  }, {
    key: "destroy",
    value: function destroy() {
      // Remove event handlers
      this.$table.off('click', 'a.delete:not(.two-steps-delete)');
      this.$table.off('click', 'a.copy');
      this.$table.off('dblclick', 'tbody td:not(.right.aligned)'); // Destroy DataTable if exists

      if (this.dataTable && typeof this.dataTable.destroy === 'function') {
        this.dataTable.destroy();
      } // Remove loader


      $('#table-data-loader').remove();
    }
  }]);

  return PbxDataTableIndex;
}(); // Make available globally


window.PbxDataTableIndex = PbxDataTableIndex;
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9tYWluL3BieC1kYXRhLXRhYmxlLWluZGV4LmpzIl0sIm5hbWVzIjpbIlBieERhdGFUYWJsZUluZGV4IiwiY29uZmlnIiwidGFibGVJZCIsImFwaU1vZHVsZSIsInJvdXRlUHJlZml4IiwidHJhbnNsYXRpb25zIiwiY29sdW1ucyIsInNob3dTdWNjZXNzTWVzc2FnZXMiLCJzaG93SW5mbyIsImRhdGFUYWJsZU9wdGlvbnMiLCJvcmRlcmFibGUiLCJ1bmRlZmluZWQiLCJlbmFibGVTZWFyY2hJbmRleCIsIm9yZGVyIiwicGVybWlzc2lvbnMiLCJzYXZlIiwibW9kaWZ5IiwiZWRpdCIsImNvcHkiLCJjdXN0b20iLCJhY3Rpb25CdXR0b25zIiwiY3VzdG9tQWN0aW9uQnV0dG9ucyIsImRlc2NyaXB0aW9uU2V0dGluZ3MiLCJPYmplY3QiLCJhc3NpZ24iLCJtYXhMaW5lcyIsImR5bmFtaWNIZWlnaHQiLCJjYWxjdWxhdGVMaW5lcyIsIiR0YWJsZSIsIiQiLCJkYXRhVGFibGUiLCJvbkRhdGFMb2FkZWQiLCJvbkRyYXdDYWxsYmFjayIsIm9uUGVybWlzc2lvbnNMb2FkZWQiLCJjdXN0b21EZWxldGVIYW5kbGVyIiwib25BZnRlckRlbGV0ZSIsImdldE1vZGlmeVVybCIsImN1c3RvbURlbGV0ZVBlcm1pc3Npb25DaGVjayIsImFqYXhEYXRhIiwic2VydmVyU2lkZSIsInNob3dMb2FkZXIiLCJsb2FkUGVybWlzc2lvbnMiLCJpbml0aWFsaXplRGF0YVRhYmxlIiwiZXJyb3IiLCJjb25zb2xlIiwiVXNlck1lc3NhZ2UiLCJzaG93RXJyb3IiLCJnbG9iYWxUcmFuc2xhdGUiLCJleF9FcnJvckluaXRpYWxpemluZ1RhYmxlIiwiaGlkZUxvYWRlciIsInRvZ2dsZUVtcHR5UGxhY2Vob2xkZXIiLCJyZXNwb25zZSIsImFqYXgiLCJ1cmwiLCJnbG9iYWxSb290VXJsIiwibWV0aG9kIiwiZGF0YSIsImNvbnRyb2xsZXIiLCJkYXRhVHlwZSIsInN1Y2Nlc3MiLCJ3YXJuIiwiYWRkQ2xhc3MiLCJlbnN1cmVIZWFkZXJDZWxscyIsInByb2Nlc3NlZENvbHVtbnMiLCJwcm9jZXNzQ29sdW1ucyIsImFqYXhDb25maWciLCJnZXRMaXN0IiwiY2FsbGJhY2siLCJzZXR0aW5ncyIsInByb2Nlc3NlZERhdGEiLCJoYW5kbGVEYXRhTG9hZCIsIm9yZGVyaW5nIiwibGVuZ3RoQ2hhbmdlIiwicGFnaW5nIiwic2VhcmNoaW5nIiwiaW5mbyIsImF1dG9XaWR0aCIsImxhbmd1YWdlIiwiU2VtYW50aWNMb2NhbGl6YXRpb24iLCJkYXRhVGFibGVMb2NhbGlzYXRpb24iLCJkcmF3Q2FsbGJhY2siLCJoYW5kbGVEcmF3Q2FsbGJhY2siLCJEYXRhVGFibGUiLCJpbml0aWFsaXplRGVsZXRlSGFuZGxlciIsImluaXRpYWxpemVDb3B5SGFuZGxlciIsImluaXRpYWxpemVDdXN0b21IYW5kbGVycyIsImZpbmQiLCJjb2wiLCJ1bnNoaWZ0IiwidmlzaWJsZSIsInNlYXJjaGFibGUiLCJkZWZhdWx0Q29udGVudCIsInJlbmRlciIsInR5cGUiLCJyb3ciLCJTZWN1cml0eVV0aWxzIiwiZXNjYXBlSHRtbCIsInNlYXJjaGFibGVGaWVsZHMiLCJrZXlzIiwiZm9yRWFjaCIsImtleSIsImVuZHNXaXRoIiwidmFsdWUiLCJjbGVhblZhbHVlIiwicmVwbGFjZSIsInRyaW0iLCJwdXNoIiwidG9TdHJpbmciLCJTdHJpbmciLCJqb2luIiwidG9Mb3dlckNhc2UiLCJpc0FjdGlvbkNvbHVtbiIsImNyZWF0ZUFjdGlvbkNvbHVtbiIsImNsYXNzTmFtZSIsImJ1dHRvbnMiLCJyZWNvcmRJZCIsInVuaXFpZCIsImlkIiwiaW5jbHVkZXMiLCJtb2RpZnlVcmwiLCJidF9Ub29sVGlwRWRpdCIsImJ0X1Rvb2xUaXBDb3B5IiwiY3VzdG9tQnV0dG9uIiwibmFtZSIsImhyZWYiLCJkYXRhVmFsdWUiLCJpbmNsdWRlSWQiLCJ0b29sdGlwIiwiaWNvbiIsImNhbkRlbGV0ZSIsImJ0X1Rvb2xUaXBEZWxldGUiLCJkZWxldGVEaXNhYmxlZFRvb2x0aXAiLCJidF9DYW5ub3REZWxldGUiLCJsZW5ndGgiLCJpc1N1Y2Nlc3MiLCJyZXN1bHQiLCJBcnJheSIsImlzQXJyYXkiLCJpdGVtcyIsImlzRW1wdHkiLCJleF9FcnJvckxvYWRpbmdEYXRhIiwibm9ybWFsaXplZFJlc3BvbnNlIiwicG9wdXAiLCJyZXBvc2l0aW9uQWRkQnV0dG9uIiwiaW5pdGlhbGl6ZURvdWJsZUNsaWNrRWRpdCIsInRvZ2dsZVBhZ2luYXRpb25WaXNpYmlsaXR5Iiwic2V0VGltZW91dCIsInRhYmxlIiwicGFnZSIsImF0dHIiLCIkcGFnaW5hdGVDb250YWluZXIiLCJwYWdlcyIsImhpZGUiLCJzaG93IiwiJHRoZWFkIiwicHJlcGVuZCIsIiRoZWFkZXJSb3ciLCJmaXJzdCIsIiRhZGRCdXR0b24iLCIkd3JhcHBlciIsIiRsZWZ0Q29sdW1uIiwiYXBwZW5kIiwib24iLCJlIiwicHJldmVudERlZmF1bHQiLCIkYnV0dG9uIiwiY3VycmVudFRhcmdldCIsImNiQWZ0ZXJEZWxldGVSZWNvcmQiLCJkZWxldGVSZWNvcmQiLCJjb3B5VXJsIiwiYmFzZVVybCIsIndpbmRvdyIsImxvY2F0aW9uIiwib25DbGljayIsInJlbG9hZENhbGxiYWNrIiwicmVsb2FkIiwiRXh0ZW5zaW9uc0FQSSIsImNiT25EYXRhQ2hhbmdlZCIsImVycm9yTWVzc2FnZSIsIm1lc3NhZ2VzIiwiZGVsZXRlRXJyb3IiLCJleF9JbXBvc3NpYmxlVG9EZWxldGVSZWNvcmQiLCJyZW1vdmVDbGFzcyIsImNsb3Nlc3QiLCIkY29udGFpbmVyIiwicGFyZW50IiwiJHBsYWNlaG9sZGVyIiwiJGxvYWRlciIsImV4X0xvYWRpbmdEYXRhIiwiYmVmb3JlIiwiJHBhcmVudCIsInNhZmVEZXNjIiwiZGVzY3JpcHRpb25MaW5lcyIsInNwbGl0IiwiZmlsdGVyIiwibGluZSIsImZvcm1hdHRlZERlc2MiLCJ2aXNpYmxlTGluZXMiLCJzbGljZSIsInRydW5jYXRlZERlc2MiLCJmdWxsRGVzYyIsIm9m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QzNLLGlCQUFQLEdBQTJCQSxpQkFBM0IiLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyNSBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgZ2xvYmFsUm9vdFVybCwgU2VtYW50aWNMb2NhbGl6YXRpb24sIGdsb2JhbFRyYW5zbGF0ZSwgVXNlck1lc3NhZ2UsIEV4dGVuc2lvbnNBUEksIFNlY3VyaXR5VXRpbHMgKi9cblxuLyoqXG4gKiBCYXNlIGNsYXNzIGZvciBNaWtvUEJYIGluZGV4IHRhYmxlIG1hbmFnZW1lbnQgd2l0aCBBQ0wgc3VwcG9ydFxuICogXG4gKiBQcm92aWRlcyBjb21tb24gZnVuY3Rpb25hbGl0eSBmb3IgRGF0YVRhYmxlLWJhc2VkIGluZGV4IHBhZ2VzIGluY2x1ZGluZzpcbiAqIC0gU2VydmVyLXNpZGUgQUNMIHBlcm1pc3Npb24gY2hlY2tpbmdcbiAqIC0gRHluYW1pYyBhY3Rpb24gYnV0dG9uIHJlbmRlcmluZyBiYXNlZCBvbiBwZXJtaXNzaW9uc1xuICogLSBVbmlmaWVkIGRlc2NyaXB0aW9uIHRydW5jYXRpb24gd2l0aCBwb3B1cCBzdXBwb3J0XG4gKiAtIENvcHkgZnVuY3Rpb25hbGl0eSBzdXBwb3J0XG4gKiAtIEN1c3RvbSBhY3Rpb24gYnV0dG9uc1xuICogLSBUd28tc3RlcCBkZWxldGUgY29uZmlybWF0aW9uXG4gKiAtIERvdWJsZS1jbGljayBlZGl0aW5nXG4gKiBcbiAqIEBjbGFzcyBQYnhEYXRhVGFibGVJbmRleCBcbiAqL1xuY2xhc3MgUGJ4RGF0YVRhYmxlSW5kZXgge1xuICAgIC8qKlxuICAgICAqIENyZWF0ZSBhIG5ldyBQYnhEYXRhVGFibGVJbmRleCBpbnN0YW5jZVxuICAgICAqIFxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBjb25maWcgLSBDb25maWd1cmF0aW9uIG9iamVjdFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBjb25maWcudGFibGVJZCAtIEhUTUwgdGFibGUgZWxlbWVudCBJRFxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBjb25maWcuYXBpTW9kdWxlIC0gQVBJIG1vZHVsZSBmb3IgZGF0YSBvcGVyYXRpb25zXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGNvbmZpZy5yb3V0ZVByZWZpeCAtIFVSTCByb3V0ZSBwcmVmaXggKGUuZy4sICdjYWxsLXF1ZXVlcycpXG4gICAgICogQHBhcmFtIHtPYmplY3R9IGNvbmZpZy50cmFuc2xhdGlvbnMgLSBUcmFuc2xhdGlvbiBrZXlzIGZvciBtZXNzYWdlc1xuICAgICAqIEBwYXJhbSB7QXJyYXl9IGNvbmZpZy5jb2x1bW5zIC0gRGF0YVRhYmxlIGNvbHVtbiBkZWZpbml0aW9uc1xuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gW2NvbmZpZy5zaG93U3VjY2Vzc01lc3NhZ2VzPWZhbHNlXSAtIFNob3cgc3VjY2VzcyBtZXNzYWdlcyBvbiBkZWxldGVcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtjb25maWcuc2hvd0luZm89ZmFsc2VdIC0gU2hvdyBEYXRhVGFibGUgaW5mb1xuICAgICAqIEBwYXJhbSB7QXJyYXl9IFtjb25maWcuYWN0aW9uQnV0dG9ucz1bJ2VkaXQnLCAnZGVsZXRlJ11dIC0gU3RhbmRhcmQgYWN0aW9uIGJ1dHRvbnMgdG8gc2hvd1xuICAgICAqIEBwYXJhbSB7QXJyYXl9IFtjb25maWcuY3VzdG9tQWN0aW9uQnV0dG9ucz1bXV0gLSBDdXN0b20gYWN0aW9uIGJ1dHRvbiBkZWZpbml0aW9uc1xuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBbY29uZmlnLmRlc2NyaXB0aW9uU2V0dGluZ3NdIC0gRGVzY3JpcHRpb24gdHJ1bmNhdGlvbiBzZXR0aW5nc1xuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IFtjb25maWcub25EYXRhTG9hZGVkXSAtIENhbGxiYWNrIGFmdGVyIGRhdGEgbG9hZGVkXG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gW2NvbmZpZy5vbkRyYXdDYWxsYmFja10gLSBDYWxsYmFjayBhZnRlciB0YWJsZSBkcmF3XG4gICAgICogQHBhcmFtIHtGdW5jdGlvbn0gW2NvbmZpZy5vblBlcm1pc3Npb25zTG9hZGVkXSAtIENhbGxiYWNrIGFmdGVyIHBlcm1pc3Npb25zIGxvYWRlZFxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IFtjb25maWcuY3VzdG9tRGVsZXRlSGFuZGxlcl0gLSBDdXN0b20gZGVsZXRlIGhhbmRsZXJcbiAgICAgKiBAcGFyYW0ge0Z1bmN0aW9ufSBbY29uZmlnLm9uQWZ0ZXJEZWxldGVdIC0gQ2FsbGJhY2sgYWZ0ZXIgc3VjY2Vzc2Z1bCBkZWxldGlvblxuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IFtjb25maWcuZ2V0TW9kaWZ5VXJsXSAtIEN1c3RvbSBVUkwgZ2VuZXJhdG9yIGZvciBtb2RpZnkvZWRpdCBhY3Rpb25zXG4gICAgICogQHBhcmFtIHtib29sZWFufSBbY29uZmlnLm9yZGVyYWJsZT10cnVlXSAtIEVuYWJsZS9kaXNhYmxlIHNvcnRpbmcgZm9yIGFsbCBjb2x1bW5zXG4gICAgICogQHBhcmFtIHtBcnJheX0gW2NvbmZpZy5vcmRlcj1bWzAsICdhc2MnXV1dIC0gRGVmYXVsdCBzb3J0IG9yZGVyXG4gICAgICogQHBhcmFtIHtPYmplY3R9IFtjb25maWcuYWpheERhdGFdIC0gQWRkaXRpb25hbCBkYXRhIHBhcmFtZXRlcnMgZm9yIEFKQVggcmVxdWVzdHNcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IFtjb25maWcuc2VydmVyU2lkZT1mYWxzZV0gLSBFbmFibGUgc2VydmVyLXNpZGUgcHJvY2Vzc2luZ1xuICAgICAqIEBwYXJhbSB7RnVuY3Rpb259IFtjb25maWcuY3VzdG9tRGVsZXRlUGVybWlzc2lvbkNoZWNrXSAtIEZ1bmN0aW9uIHRvIGNoZWNrIGlmIGRlbGV0ZSBpcyBhbGxvd2VkIGZvciBhIHJvd1xuICAgICAqL1xuICAgIGNvbnN0cnVjdG9yKGNvbmZpZykge1xuICAgICAgICAvLyBDb3JlIGNvbmZpZ3VyYXRpb25cbiAgICAgICAgdGhpcy50YWJsZUlkID0gY29uZmlnLnRhYmxlSWQ7XG4gICAgICAgIHRoaXMuYXBpTW9kdWxlID0gY29uZmlnLmFwaU1vZHVsZTtcbiAgICAgICAgdGhpcy5yb3V0ZVByZWZpeCA9IGNvbmZpZy5yb3V0ZVByZWZpeDtcbiAgICAgICAgdGhpcy50cmFuc2xhdGlvbnMgPSBjb25maWcudHJhbnNsYXRpb25zIHx8IHt9O1xuICAgICAgICB0aGlzLmNvbHVtbnMgPSBjb25maWcuY29sdW1ucyB8fCBbXTtcbiAgICAgICAgdGhpcy5zaG93U3VjY2Vzc01lc3NhZ2VzID0gY29uZmlnLnNob3dTdWNjZXNzTWVzc2FnZXMgfHwgZmFsc2U7XG4gICAgICAgIHRoaXMuc2hvd0luZm8gPSBjb25maWcuc2hvd0luZm8gfHwgZmFsc2U7XG4gICAgICAgIHRoaXMuZGF0YVRhYmxlT3B0aW9ucyA9IGNvbmZpZy5kYXRhVGFibGVPcHRpb25zIHx8IHt9O1xuICAgICAgICBcbiAgICAgICAgLy8gU29ydGluZyBjb25maWd1cmF0aW9uIChiYWNrd2FyZCBjb21wYXRpYmxlKVxuICAgICAgICB0aGlzLm9yZGVyYWJsZSA9IGNvbmZpZy5vcmRlcmFibGUgIT09IHVuZGVmaW5lZCA/IGNvbmZpZy5vcmRlcmFibGUgOiB0cnVlO1xuICAgICAgICB0aGlzLmVuYWJsZVNlYXJjaEluZGV4ID0gY29uZmlnLmVuYWJsZVNlYXJjaEluZGV4ICE9PSBmYWxzZTsgLy8gRGVmYXVsdCB0cnVlXG4gICAgICAgIC8vIEFkanVzdCBkZWZhdWx0IHNvcnQgb3JkZXIgaWYgc2VhcmNoX2luZGV4IGlzIGFkZGVkIChpdCB3aWxsIGJlIGNvbHVtbiAwKVxuICAgICAgICB0aGlzLm9yZGVyID0gY29uZmlnLm9yZGVyIHx8ICh0aGlzLmVuYWJsZVNlYXJjaEluZGV4ID8gW1sxLCAnYXNjJ11dIDogW1swLCAnYXNjJ11dKTtcbiAgICAgICAgXG4gICAgICAgIC8vIFBlcm1pc3Npb24gc3RhdGUgKGxvYWRlZCBmcm9tIHNlcnZlcilcbiAgICAgICAgdGhpcy5wZXJtaXNzaW9ucyA9IHtcbiAgICAgICAgICAgIHNhdmU6IGZhbHNlLFxuICAgICAgICAgICAgbW9kaWZ5OiBmYWxzZSxcbiAgICAgICAgICAgIGVkaXQ6IGZhbHNlLFxuICAgICAgICAgICAgZGVsZXRlOiBmYWxzZSxcbiAgICAgICAgICAgIGNvcHk6IGZhbHNlLFxuICAgICAgICAgICAgY3VzdG9tOiB7fVxuICAgICAgICB9O1xuICAgICAgICBcbiAgICAgICAgLy8gQWN0aW9uIGJ1dHRvbnMgY29uZmlndXJhdGlvblxuICAgICAgICB0aGlzLmFjdGlvbkJ1dHRvbnMgPSBjb25maWcuYWN0aW9uQnV0dG9ucyB8fCBbJ2VkaXQnLCAnZGVsZXRlJ107XG4gICAgICAgIHRoaXMuY3VzdG9tQWN0aW9uQnV0dG9ucyA9IGNvbmZpZy5jdXN0b21BY3Rpb25CdXR0b25zIHx8IFtdO1xuICAgICAgICBcbiAgICAgICAgLy8gRGVzY3JpcHRpb24gdHJ1bmNhdGlvbiBzZXR0aW5nc1xuICAgICAgICB0aGlzLmRlc2NyaXB0aW9uU2V0dGluZ3MgPSBPYmplY3QuYXNzaWduKHtcbiAgICAgICAgICAgIG1heExpbmVzOiAzLFxuICAgICAgICAgICAgZHluYW1pY0hlaWdodDogZmFsc2UsXG4gICAgICAgICAgICBjYWxjdWxhdGVMaW5lczogbnVsbFxuICAgICAgICB9LCBjb25maWcuZGVzY3JpcHRpb25TZXR0aW5ncyB8fCB7fSk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbnRlcm5hbCBwcm9wZXJ0aWVzXG4gICAgICAgIHRoaXMuJHRhYmxlID0gJChgIyR7dGhpcy50YWJsZUlkfWApO1xuICAgICAgICB0aGlzLmRhdGFUYWJsZSA9IHt9O1xuICAgICAgICBcbiAgICAgICAgLy8gT3B0aW9uYWwgY2FsbGJhY2tzXG4gICAgICAgIHRoaXMub25EYXRhTG9hZGVkID0gY29uZmlnLm9uRGF0YUxvYWRlZDtcbiAgICAgICAgdGhpcy5vbkRyYXdDYWxsYmFjayA9IGNvbmZpZy5vbkRyYXdDYWxsYmFjaztcbiAgICAgICAgdGhpcy5vblBlcm1pc3Npb25zTG9hZGVkID0gY29uZmlnLm9uUGVybWlzc2lvbnNMb2FkZWQ7XG4gICAgICAgIHRoaXMuY3VzdG9tRGVsZXRlSGFuZGxlciA9IGNvbmZpZy5jdXN0b21EZWxldGVIYW5kbGVyO1xuICAgICAgICB0aGlzLm9uQWZ0ZXJEZWxldGUgPSBjb25maWcub25BZnRlckRlbGV0ZTtcbiAgICAgICAgdGhpcy5nZXRNb2RpZnlVcmwgPSBjb25maWcuZ2V0TW9kaWZ5VXJsO1xuICAgICAgICB0aGlzLmN1c3RvbURlbGV0ZVBlcm1pc3Npb25DaGVjayA9IGNvbmZpZy5jdXN0b21EZWxldGVQZXJtaXNzaW9uQ2hlY2s7XG4gICAgICAgIHRoaXMuYWpheERhdGEgPSBjb25maWcuYWpheERhdGEgfHwge307XG4gICAgICAgIHRoaXMuc2VydmVyU2lkZSA9IGNvbmZpZy5zZXJ2ZXJTaWRlIHx8IGZhbHNlO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHRoZSBtb2R1bGUgd2l0aCBwZXJtaXNzaW9uIGxvYWRpbmdcbiAgICAgKi9cbiAgICBhc3luYyBpbml0aWFsaXplKCkge1xuICAgICAgICB0cnkge1xuICAgICAgICAgICAgLy8gU2hvdyBsb2FkZXIgd2hpbGUgaW5pdGlhbGl6aW5nXG4gICAgICAgICAgICB0aGlzLnNob3dMb2FkZXIoKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gRmlyc3QsIGxvYWQgcGVybWlzc2lvbnMgZnJvbSBzZXJ2ZXJcbiAgICAgICAgICAgIGF3YWl0IHRoaXMubG9hZFBlcm1pc3Npb25zKCk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIEluaXRpYWxpemUgRGF0YVRhYmxlICh3aWxsIGhhbmRsZSBsb2FkZXIvZW1wdHkgc3RhdGUgaW4gZGF0YSBjYWxsYmFjaylcbiAgICAgICAgICAgIHRoaXMuaW5pdGlhbGl6ZURhdGFUYWJsZSgpO1xuICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgICAgY29uc29sZS5lcnJvcignRmFpbGVkIHRvIGluaXRpYWxpemUgUGJ4RGF0YVRhYmxlSW5kZXg6JywgZXJyb3IpO1xuICAgICAgICAgICAgVXNlck1lc3NhZ2Uuc2hvd0Vycm9yKGdsb2JhbFRyYW5zbGF0ZS5leF9FcnJvckluaXRpYWxpemluZ1RhYmxlKTtcbiAgICAgICAgICAgIHRoaXMuaGlkZUxvYWRlcigpO1xuICAgICAgICAgICAgdGhpcy50b2dnbGVFbXB0eVBsYWNlaG9sZGVyKHRydWUpO1xuICAgICAgICB9XG4gICAgfVxuICAgIFxuICAgIC8qKlxuICAgICAqIExvYWQgcGVybWlzc2lvbnMgZnJvbSBzZXJ2ZXJcbiAgICAgKi9cbiAgICBhc3luYyBsb2FkUGVybWlzc2lvbnMoKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0ICQuYWpheCh7XG4gICAgICAgICAgICAgICAgdXJsOiBgJHtnbG9iYWxSb290VXJsfWFjbC9jaGVja1Blcm1pc3Npb25zYCxcbiAgICAgICAgICAgICAgICBtZXRob2Q6ICdHRVQnLFxuICAgICAgICAgICAgICAgIGRhdGE6IHtcbiAgICAgICAgICAgICAgICAgICAgY29udHJvbGxlcjogdGhpcy5yb3V0ZVByZWZpeFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAgZGF0YVR5cGU6ICdqc29uJ1xuICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIGlmIChyZXNwb25zZS5zdWNjZXNzICYmIHJlc3BvbnNlLmRhdGEpIHtcbiAgICAgICAgICAgICAgICBPYmplY3QuYXNzaWduKHRoaXMucGVybWlzc2lvbnMsIHJlc3BvbnNlLmRhdGEpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIGlmICh0aGlzLm9uUGVybWlzc2lvbnNMb2FkZWQpIHtcbiAgICAgICAgICAgICAgICAgICAgdGhpcy5vblBlcm1pc3Npb25zTG9hZGVkKHRoaXMucGVybWlzc2lvbnMpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgICAgIGNvbnNvbGUud2FybignRmFpbGVkIHRvIGxvYWQgcGVybWlzc2lvbnMsIHVzaW5nIGRlZmF1bHRzOicsIGVycm9yKTtcbiAgICAgICAgICAgIC8vIE9uIGVycm9yLCBkZWZhdWx0IHRvIG5vIHBlcm1pc3Npb25zIGZvciBzYWZldHlcbiAgICAgICAgfVxuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIERhdGFUYWJsZSB3aXRoIGNvbW1vbiBjb25maWd1cmF0aW9uXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZURhdGFUYWJsZSgpIHtcbiAgICAgICAgLy8gQWRkIHRoZSBkYXRhdGFibGUtd2lkdGgtY29uc3RyYWluZWQgY2xhc3MgdG8gdGhlIHRhYmxlXG4gICAgICAgIHRoaXMuJHRhYmxlLmFkZENsYXNzKCdkYXRhdGFibGUtd2lkdGgtY29uc3RyYWluZWQnKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEFkZCBtaXNzaW5nIGhlYWRlciBjZWxscyBpZiBuZWVkZWQgZm9yIHNlYXJjaF9pbmRleCBjb2x1bW5cbiAgICAgICAgdGhpcy5lbnN1cmVIZWFkZXJDZWxscygpO1xuICAgICAgICBcbiAgICAgICAgY29uc3QgcHJvY2Vzc2VkQ29sdW1ucyA9IHRoaXMucHJvY2Vzc0NvbHVtbnMoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIHYzIEFQSSBmb3JtYXQgd2l0aCBnZXRMaXN0IG1ldGhvZFxuICAgICAgICBsZXQgYWpheENvbmZpZztcbiAgICAgICAgXG4gICAgICAgIGlmICh0eXBlb2YgdGhpcy5hcGlNb2R1bGUuZ2V0TGlzdCA9PT0gJ2Z1bmN0aW9uJykge1xuICAgICAgICAgICAgLy8gdjMgZm9ybWF0IHdpdGggZ2V0TGlzdCBtZXRob2QgLSB1c2UgY3VzdG9tIGFqYXggZnVuY3Rpb25cbiAgICAgICAgICAgIGFqYXhDb25maWcgPSAoZGF0YSwgY2FsbGJhY2ssIHNldHRpbmdzKSA9PiB7XG4gICAgICAgICAgICAgICAgdGhpcy5hcGlNb2R1bGUuZ2V0TGlzdCh0aGlzLmFqYXhEYXRhLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgcHJvY2Vzc2VkRGF0YSA9IHRoaXMuaGFuZGxlRGF0YUxvYWQocmVzcG9uc2UpO1xuICAgICAgICAgICAgICAgICAgICBjYWxsYmFjayh7XG4gICAgICAgICAgICAgICAgICAgICAgICBkYXRhOiBwcm9jZXNzZWREYXRhXG4gICAgICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoJ0FQSSBtb2R1bGUgZG9lcyBub3QgaGF2ZSBnZXRMaXN0IG1ldGhvZCcpO1xuICAgICAgICAgICAgYWpheENvbmZpZyA9IHtkYXRhOiBbXX07XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIGNvbnN0IGNvbmZpZyA9IHtcbiAgICAgICAgICAgIGFqYXg6IGFqYXhDb25maWcsXG4gICAgICAgICAgICBjb2x1bW5zOiBwcm9jZXNzZWRDb2x1bW5zLFxuICAgICAgICAgICAgb3JkZXI6IHRoaXMub3JkZXIsXG4gICAgICAgICAgICBvcmRlcmluZzogdGhpcy5vcmRlcmFibGUsXG4gICAgICAgICAgICBsZW5ndGhDaGFuZ2U6IGZhbHNlLFxuICAgICAgICAgICAgcGFnaW5nOiBmYWxzZSxcbiAgICAgICAgICAgIHNlYXJjaGluZzogdHJ1ZSxcbiAgICAgICAgICAgIGluZm86IHRoaXMuc2hvd0luZm8sXG4gICAgICAgICAgICBhdXRvV2lkdGg6IGZhbHNlLFxuICAgICAgICAgICAgbGFuZ3VhZ2U6IFNlbWFudGljTG9jYWxpemF0aW9uLmRhdGFUYWJsZUxvY2FsaXNhdGlvbixcbiAgICAgICAgICAgIGRyYXdDYWxsYmFjazogKCkgPT4gdGhpcy5oYW5kbGVEcmF3Q2FsbGJhY2soKSxcbiAgICAgICAgICAgIC8vIEFwcGx5IGN1c3RvbSBEYXRhVGFibGUgb3B0aW9ucywgb3ZlcnJpZGluZyBkZWZhdWx0cyBpZiBwcm92aWRlZFxuICAgICAgICAgICAgLi4udGhpcy5kYXRhVGFibGVPcHRpb25zXG4gICAgICAgIH07XG5cbiAgICAgICAgdGhpcy5kYXRhVGFibGUgPSB0aGlzLiR0YWJsZS5EYXRhVGFibGUoY29uZmlnKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgaGFuZGxlcnNcbiAgICAgICAgdGhpcy5pbml0aWFsaXplRGVsZXRlSGFuZGxlcigpO1xuICAgICAgICB0aGlzLmluaXRpYWxpemVDb3B5SGFuZGxlcigpO1xuICAgICAgICB0aGlzLmluaXRpYWxpemVDdXN0b21IYW5kbGVycygpO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBQcm9jZXNzIGNvbHVtbiBkZWZpbml0aW9ucyBhbmQgYWRkIGFjdGlvbiBjb2x1bW4gaWYgbmVlZGVkXG4gICAgICovXG4gICAgcHJvY2Vzc0NvbHVtbnMoKSB7XG4gICAgICAgIGNvbnN0IGNvbHVtbnMgPSBbLi4udGhpcy5jb2x1bW5zXTtcbiAgICAgICAgXG4gICAgICAgIC8vIEFkZCBoaWRkZW4gc2VhcmNoX2luZGV4IGNvbHVtbiBhdCB0aGUgYmVnaW5uaW5nIGlmIGVuYWJsZWQgYW5kIG5vdCBwcmVzZW50XG4gICAgICAgIC8vIFRoaXMgY29sdW1uIGNvbnRhaW5zIGFsbCBzZWFyY2hhYmxlIHRleHQgd2l0aG91dCBIVE1MIGZvcm1hdHRpbmdcbiAgICAgICAgaWYgKHRoaXMuZW5hYmxlU2VhcmNoSW5kZXggJiYgIWNvbHVtbnMuZmluZChjb2wgPT4gY29sLmRhdGEgPT09ICdzZWFyY2hfaW5kZXgnKSkge1xuICAgICAgICAgICAgY29sdW1ucy51bnNoaWZ0KHtcbiAgICAgICAgICAgICAgICBkYXRhOiAnc2VhcmNoX2luZGV4JyxcbiAgICAgICAgICAgICAgICB2aXNpYmxlOiBmYWxzZSxcbiAgICAgICAgICAgICAgICBzZWFyY2hhYmxlOiB0cnVlLFxuICAgICAgICAgICAgICAgIG9yZGVyYWJsZTogZmFsc2UsXG4gICAgICAgICAgICAgICAgZGVmYXVsdENvbnRlbnQ6ICcnLFxuICAgICAgICAgICAgICAgIHJlbmRlcjogZnVuY3Rpb24oZGF0YSwgdHlwZSwgcm93KSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFRoZSBoaWRkZW4gY2VsbCBpcyBmaWxsZWQgdGhyb3VnaCBpbm5lckhUTUwgdG9vLCB0aGUgdGV4dCBpcyBuZWVkZWQgZm9yIHNlYXJjaCBvbmx5XG4gICAgICAgICAgICAgICAgICAgIGlmICh0eXBlID09PSAnZGlzcGxheScpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiAnJztcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAvLyBEYXRhVGFibGVzIGRlY29kZXMgc2VhcmNoIHRleHQgd2l0aCBcIiZcIiB0aHJvdWdoIGlubmVySFRNTCwgc28gaXQgaXMgZXNjYXBlZCBhcyB3ZWxsXG4gICAgICAgICAgICAgICAgICAgIC8vIElmIHNlYXJjaF9pbmRleCBpcyBub3QgcHJvdmlkZWQgYnkgYmFja2VuZCwgZ2VuZXJhdGUgaXQgZnJvbSByb3cgZGF0YVxuICAgICAgICAgICAgICAgICAgICBpZiAoZGF0YSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChkYXRhKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgICAgLy8gRmFsbGJhY2s6IGdlbmVyYXRlIHNlYXJjaCBpbmRleCBmcm9tIHZpc2libGUgZmllbGRzXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IHNlYXJjaGFibGVGaWVsZHMgPSBbXTtcbiAgICAgICAgICAgICAgICAgICAgT2JqZWN0LmtleXMocm93KS5mb3JFYWNoKGtleSA9PiB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBTa2lwIGludGVybmFsIGZpZWxkcyBhbmQgcmVwcmVzZW50IGZpZWxkcyAodGhleSdyZSBvZnRlbiBkdXBsaWNhdGVzKVxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKGtleSAhPT0gJ3NlYXJjaF9pbmRleCcgJiYga2V5ICE9PSAnaWQnICYmIGtleSAhPT0gJ3VuaXFpZCcgJiYgXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAga2V5ICE9PSAnRFRfUm93SWQnICYmICFrZXkuZW5kc1dpdGgoJ19yZXByZXNlbnQnKSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gcm93W2tleV07XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHZhbHVlICYmIHR5cGVvZiB2YWx1ZSA9PT0gJ3N0cmluZycpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gU3RyaXAgSFRNTCB0YWdzIGFuZCBhZGQgdG8gc2VhcmNoYWJsZSBmaWVsZHNcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgY29uc3QgY2xlYW5WYWx1ZSA9IHZhbHVlLnJlcGxhY2UoLzxbXj5dKj4vZywgJycpLnRyaW0oKTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKGNsZWFuVmFsdWUpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIHNlYXJjaGFibGVGaWVsZHMucHVzaChjbGVhblZhbHVlKTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIH0gZWxzZSBpZiAodmFsdWUgJiYgdHlwZW9mIHZhbHVlID09PSAnbnVtYmVyJykge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBzZWFyY2hhYmxlRmllbGRzLnB1c2godmFsdWUudG9TdHJpbmcoKSk7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICAgICAgICAgLy8gQWxzbyBwcm9jZXNzIF9yZXByZXNlbnQgZmllbGRzIGFzIHRoZXkgY29udGFpbiB1c2VyLWZyaWVuZGx5IHRleHRcbiAgICAgICAgICAgICAgICAgICAgT2JqZWN0LmtleXMocm93KS5mb3JFYWNoKGtleSA9PiB7XG4gICAgICAgICAgICAgICAgICAgICAgICBpZiAoa2V5LmVuZHNXaXRoKCdfcmVwcmVzZW50JykgJiYgcm93W2tleV0pIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb25zdCBjbGVhblZhbHVlID0gU3RyaW5nKHJvd1trZXldKS5yZXBsYWNlKC88W14+XSo+L2csICcnKS50cmltKCk7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKGNsZWFuVmFsdWUpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgc2VhcmNoYWJsZUZpZWxkcy5wdXNoKGNsZWFuVmFsdWUpO1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgICAgIHJldHVybiBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoc2VhcmNoYWJsZUZpZWxkcy5qb2luKCcgJykudG9Mb3dlckNhc2UoKSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIElmIHNvcnRpbmcgaXMgZ2xvYmFsbHkgZGlzYWJsZWQsIGVuc3VyZSBhbGwgY29sdW1ucyByZXNwZWN0IGl0XG4gICAgICAgIGlmICghdGhpcy5vcmRlcmFibGUpIHtcbiAgICAgICAgICAgIGNvbHVtbnMuZm9yRWFjaChjb2wgPT4ge1xuICAgICAgICAgICAgICAgIC8vIFByZXNlcnZlIGV4cGxpY2l0IG9yZGVyYWJsZTogZmFsc2UsIGJ1dCBvdmVycmlkZSB0cnVlIG9yIHVuZGVmaW5lZFxuICAgICAgICAgICAgICAgIGlmIChjb2wub3JkZXJhYmxlICE9PSBmYWxzZSkge1xuICAgICAgICAgICAgICAgICAgICBjb2wub3JkZXJhYmxlID0gZmFsc2U7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIEFkZCBzdGFuZGFyZCBhY3Rpb24gY29sdW1uIGlmIG5vdCBhbHJlYWR5IHByZXNlbnRcbiAgICAgICAgaWYgKCFjb2x1bW5zLmZpbmQoY29sID0+IGNvbC5pc0FjdGlvbkNvbHVtbikpIHtcbiAgICAgICAgICAgIGNvbHVtbnMucHVzaCh0aGlzLmNyZWF0ZUFjdGlvbkNvbHVtbigpKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGNvbHVtbnM7XG4gICAgfVxuICAgIFxuICAgIC8qKlxuICAgICAqIENyZWF0ZSBzdGFuZGFyZCBhY3Rpb24gY29sdW1uIHdpdGggcGVybWlzc2lvbi1iYXNlZCByZW5kZXJpbmdcbiAgICAgKi9cbiAgICBjcmVhdGVBY3Rpb25Db2x1bW4oKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICBkYXRhOiBudWxsLFxuICAgICAgICAgICAgb3JkZXJhYmxlOiBmYWxzZSxcbiAgICAgICAgICAgIHNlYXJjaGFibGU6IGZhbHNlLFxuICAgICAgICAgICAgY2xhc3NOYW1lOiAncmlnaHQgYWxpZ25lZCBjb2xsYXBzaW5nJyxcbiAgICAgICAgICAgIGlzQWN0aW9uQ29sdW1uOiB0cnVlLFxuICAgICAgICAgICAgcmVuZGVyOiAoZGF0YSwgdHlwZSwgcm93KSA9PiB7XG4gICAgICAgICAgICAgICAgY29uc3QgYnV0dG9ucyA9IFtdO1xuICAgICAgICAgICAgICAgIC8vIEdldCB0aGUgcmVjb3JkIElEIC0gY2hlY2sgZm9yIGJvdGggdW5pcWlkIGFuZCBpZCBmaWVsZHNcbiAgICAgICAgICAgICAgICBjb25zdCByZWNvcmRJZCA9IHJvdy51bmlxaWQgfHwgcm93LmlkIHx8ICcnO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIEVkaXQgYnV0dG9uXG4gICAgICAgICAgICAgICAgaWYgKHRoaXMuYWN0aW9uQnV0dG9ucy5pbmNsdWRlcygnZWRpdCcpICYmIFxuICAgICAgICAgICAgICAgICAgICAodGhpcy5wZXJtaXNzaW9ucy5tb2RpZnkgfHwgdGhpcy5wZXJtaXNzaW9ucy5lZGl0KSkge1xuICAgICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgICAgLy8gVXNlIGN1c3RvbSBnZXRNb2RpZnlVcmwgaWYgcHJvdmlkZWQsIG90aGVyd2lzZSB1c2UgZGVmYXVsdFxuICAgICAgICAgICAgICAgICAgICBjb25zdCBtb2RpZnlVcmwgPSB0aGlzLmdldE1vZGlmeVVybCA/IFxuICAgICAgICAgICAgICAgICAgICAgICAgdGhpcy5nZXRNb2RpZnlVcmwocmVjb3JkSWQpIDogXG4gICAgICAgICAgICAgICAgICAgICAgICBgJHtnbG9iYWxSb290VXJsfSR7dGhpcy5yb3V0ZVByZWZpeH0vbW9kaWZ5LyR7cmVjb3JkSWR9YDtcbiAgICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICAgIGJ1dHRvbnMucHVzaChgXG4gICAgICAgICAgICAgICAgICAgICAgICA8YSBocmVmPVwiJHttb2RpZnlVcmx9XCIgXG4gICAgICAgICAgICAgICAgICAgICAgICAgICBjbGFzcz1cInVpIGJ1dHRvbiBlZGl0IHBvcHVwZWRcIiBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtY29udGVudD1cIiR7Z2xvYmFsVHJhbnNsYXRlLmJ0X1Rvb2xUaXBFZGl0fVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwiaWNvbiBlZGl0IGJsdWVcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgICAgICA8L2E+XG4gICAgICAgICAgICAgICAgICAgIGApO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBDb3B5IGJ1dHRvblxuICAgICAgICAgICAgICAgIGlmICh0aGlzLmFjdGlvbkJ1dHRvbnMuaW5jbHVkZXMoJ2NvcHknKSAmJiB0aGlzLnBlcm1pc3Npb25zLmNvcHkpIHtcbiAgICAgICAgICAgICAgICAgICAgYnV0dG9ucy5wdXNoKGBcbiAgICAgICAgICAgICAgICAgICAgICAgIDxhIGhyZWY9XCIjXCIgXG4gICAgICAgICAgICAgICAgICAgICAgICAgICBkYXRhLXZhbHVlPVwiJHtyZWNvcmRJZH1cIlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgY2xhc3M9XCJ1aSBidXR0b24gY29weSBwb3B1cGVkXCIgXG4gICAgICAgICAgICAgICAgICAgICAgICAgICBkYXRhLWNvbnRlbnQ9XCIke2dsb2JhbFRyYW5zbGF0ZS5idF9Ub29sVGlwQ29weX1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cImljb24gY29weSBvdXRsaW5lIGJsdWVcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgICAgICA8L2E+XG4gICAgICAgICAgICAgICAgICAgIGApO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBDdXN0b20gYnV0dG9uc1xuICAgICAgICAgICAgICAgIHRoaXMuY3VzdG9tQWN0aW9uQnV0dG9ucy5mb3JFYWNoKGN1c3RvbUJ1dHRvbiA9PiB7XG4gICAgICAgICAgICAgICAgICAgIGlmICh0aGlzLnBlcm1pc3Npb25zLmN1c3RvbSAmJiB0aGlzLnBlcm1pc3Npb25zLmN1c3RvbVtjdXN0b21CdXR0b24ubmFtZV0pIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0IGhyZWYgPSBjdXN0b21CdXR0b24uaHJlZiB8fCAnIyc7XG4gICAgICAgICAgICAgICAgICAgICAgICBjb25zdCBkYXRhVmFsdWUgPSBjdXN0b21CdXR0b24uaW5jbHVkZUlkID8gYGRhdGEtdmFsdWU9XCIke3JlY29yZElkfVwiYCA6ICcnO1xuICAgICAgICAgICAgICAgICAgICAgICAgYnV0dG9ucy5wdXNoKGBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8YSBocmVmPVwiJHtocmVmfVwiIFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICR7ZGF0YVZhbHVlfVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNsYXNzPVwidWkgYnV0dG9uICR7Y3VzdG9tQnV0dG9uLmNsYXNzfSBwb3B1cGVkXCIgXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgZGF0YS1jb250ZW50PVwiJHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoY3VzdG9tQnV0dG9uLnRvb2x0aXApfVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cIiR7Y3VzdG9tQnV0dG9uLmljb259XCI+PC9pPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvYT5cbiAgICAgICAgICAgICAgICAgICAgICAgIGApO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgLy8gRGVsZXRlIGJ1dHRvbiAoYWx3YXlzIGxhc3QpXG4gICAgICAgICAgICAgICAgaWYgKHRoaXMuYWN0aW9uQnV0dG9ucy5pbmNsdWRlcygnZGVsZXRlJykgJiYgdGhpcy5wZXJtaXNzaW9ucy5kZWxldGUpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gQ2hlY2sgaWYgY3VzdG9tIGRlbGV0ZSBwZXJtaXNzaW9uIGNoZWNrIGlzIG5lZWRlZFxuICAgICAgICAgICAgICAgICAgICBsZXQgY2FuRGVsZXRlID0gdHJ1ZTtcbiAgICAgICAgICAgICAgICAgICAgaWYgKHRoaXMuY3VzdG9tRGVsZXRlUGVybWlzc2lvbkNoZWNrICYmIHR5cGVvZiB0aGlzLmN1c3RvbURlbGV0ZVBlcm1pc3Npb25DaGVjayA9PT0gJ2Z1bmN0aW9uJykge1xuICAgICAgICAgICAgICAgICAgICAgICAgY2FuRGVsZXRlID0gdGhpcy5jdXN0b21EZWxldGVQZXJtaXNzaW9uQ2hlY2socm93KTtcbiAgICAgICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgICAgIGlmIChjYW5EZWxldGUpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGJ1dHRvbnMucHVzaChgXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGEgaHJlZj1cIiNcIlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtdmFsdWU9XCIke3JlY29yZElkfVwiXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgY2xhc3M9XCJ1aSBidXR0b24gZGVsZXRlIHR3by1zdGVwcy1kZWxldGUgcG9wdXBlZFwiXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgZGF0YS1jb250ZW50PVwiJHtnbG9iYWxUcmFuc2xhdGUuYnRfVG9vbFRpcERlbGV0ZX1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJpY29uIHRyYXNoIHJlZFwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2E+XG4gICAgICAgICAgICAgICAgICAgICAgICBgKTtcbiAgICAgICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8vIFNob3cgZGlzYWJsZWQgZGVsZXRlIGJ1dHRvbiB3aXRoIGV4cGxhbmF0aW9uXG4gICAgICAgICAgICAgICAgICAgICAgICBidXR0b25zLnB1c2goYFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxhIGhyZWY9XCIjXCJcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBjbGFzcz1cInVpIGJ1dHRvbiBkZWxldGUgZGlzYWJsZWQgcG9wdXBlZFwiXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgZGF0YS1jb250ZW50PVwiJHt0aGlzLnRyYW5zbGF0aW9ucy5kZWxldGVEaXNhYmxlZFRvb2x0aXAgfHwgZ2xvYmFsVHJhbnNsYXRlLmJ0X0Nhbm5vdERlbGV0ZX1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJpY29uIHRyYXNoIGdyZXlcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9hPlxuICAgICAgICAgICAgICAgICAgICAgICAgYCk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgcmV0dXJuIGJ1dHRvbnMubGVuZ3RoID4gMCA/IFxuICAgICAgICAgICAgICAgICAgICBgPGRpdiBjbGFzcz1cInVpIHRpbnkgYmFzaWMgaWNvbiBidXR0b25zIGFjdGlvbi1idXR0b25zXCI+JHtidXR0b25zLmpvaW4oJycpfTwvZGl2PmAgOiBcbiAgICAgICAgICAgICAgICAgICAgJyc7XG4gICAgICAgICAgICB9XG4gICAgICAgIH07XG4gICAgfVxuICAgIFxuICAgIC8qKlxuICAgICAqIEhhbmRsZSBkYXRhIGxvYWQgYW5kIGVtcHR5IHN0YXRlIG1hbmFnZW1lbnRcbiAgICAgKiB2MyBBUEkgZm9ybWF0OiB7cmVzdWx0OiBib29sZWFuLCBkYXRhOiBhcnJheX0gb3Ige2RhdGE6IHtpdGVtczogYXJyYXl9fVxuICAgICAqL1xuICAgIGhhbmRsZURhdGFMb2FkKHJlc3BvbnNlKSB7XG4gICAgICAgIC8vIEhpZGUgbG9hZGVyIGZpcnN0XG4gICAgICAgIHRoaXMuaGlkZUxvYWRlcigpO1xuICAgICAgICBcbiAgICAgICAgbGV0IGRhdGEgPSBbXTtcbiAgICAgICAgbGV0IGlzU3VjY2VzcyA9IGZhbHNlO1xuICAgICAgICBcbiAgICAgICAgLy8gQ2hlY2sgZm9yIGVycm9yIHJlc3BvbnNlXG4gICAgICAgIGlmICghcmVzcG9uc2UgfHwgcmVzcG9uc2UucmVzdWx0ID09PSBmYWxzZSkge1xuICAgICAgICAgICAgaXNTdWNjZXNzID0gZmFsc2U7XG4gICAgICAgICAgICBkYXRhID0gW107XG4gICAgICAgIH1cbiAgICAgICAgLy8gU3RhbmRhcmQgdjMgZm9ybWF0IHdpdGggZGF0YSBhcnJheVxuICAgICAgICBlbHNlIGlmIChBcnJheS5pc0FycmF5KHJlc3BvbnNlLmRhdGEpKSB7XG4gICAgICAgICAgICBpc1N1Y2Nlc3MgPSB0cnVlO1xuICAgICAgICAgICAgZGF0YSA9IHJlc3BvbnNlLmRhdGE7XG4gICAgICAgIH1cbiAgICAgICAgLy8gdjMgZm9ybWF0IHdpdGggaXRlbXMgcHJvcGVydHlcbiAgICAgICAgZWxzZSBpZiAocmVzcG9uc2UuZGF0YSAmJiBBcnJheS5pc0FycmF5KHJlc3BvbnNlLmRhdGEuaXRlbXMpKSB7XG4gICAgICAgICAgICBpc1N1Y2Nlc3MgPSB0cnVlO1xuICAgICAgICAgICAgZGF0YSA9IHJlc3BvbnNlLmRhdGEuaXRlbXM7XG4gICAgICAgIH1cbiAgICAgICAgLy8gRmFsbGJhY2sgZm9yIHJlc3BvbnNlcyB3aXRoIHJlc3VsdDp0cnVlIGJ1dCBubyBkYXRhXG4gICAgICAgIGVsc2UgaWYgKHJlc3BvbnNlLnJlc3VsdCA9PT0gdHJ1ZSkge1xuICAgICAgICAgICAgaXNTdWNjZXNzID0gdHJ1ZTtcbiAgICAgICAgICAgIGRhdGEgPSBbXTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgY29uc3QgaXNFbXB0eSA9ICFpc1N1Y2Nlc3MgfHwgZGF0YS5sZW5ndGggPT09IDA7XG4gICAgICAgIHRoaXMudG9nZ2xlRW1wdHlQbGFjZWhvbGRlcihpc0VtcHR5KTtcbiAgICAgICAgXG4gICAgICAgIGlmIChpc0VtcHR5ICYmICFpc1N1Y2Nlc3MpIHtcbiAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dFcnJvcihnbG9iYWxUcmFuc2xhdGUuZXhfRXJyb3JMb2FkaW5nRGF0YSk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIGlmICh0aGlzLm9uRGF0YUxvYWRlZCkge1xuICAgICAgICAgICAgLy8gUGFzcyBub3JtYWxpemVkIHJlc3BvbnNlIHRvIGNhbGxiYWNrXG4gICAgICAgICAgICBjb25zdCBub3JtYWxpemVkUmVzcG9uc2UgPSB7XG4gICAgICAgICAgICAgICAgcmVzdWx0OiBpc1N1Y2Nlc3MsXG4gICAgICAgICAgICAgICAgZGF0YTogZGF0YVxuICAgICAgICAgICAgfTtcbiAgICAgICAgICAgIHRoaXMub25EYXRhTG9hZGVkKG5vcm1hbGl6ZWRSZXNwb25zZSk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIHJldHVybiBkYXRhO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBIYW5kbGUgZHJhdyBjYWxsYmFjayBmb3IgcG9zdC1yZW5kZXIgb3BlcmF0aW9uc1xuICAgICAqL1xuICAgIGhhbmRsZURyYXdDYWxsYmFjaygpIHtcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBTZW1hbnRpYyBVSSBwb3B1cHNcbiAgICAgICAgdGhpcy4kdGFibGUuZmluZCgnLnBvcHVwZWQnKS5wb3B1cCgpO1xuXG4gICAgICAgIC8vIE1vdmUgQWRkIE5ldyBidXR0b24gdG8gRGF0YVRhYmxlcyB3cmFwcGVyXG4gICAgICAgIHRoaXMucmVwb3NpdGlvbkFkZEJ1dHRvbigpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgZG91YmxlLWNsaWNrIGVkaXRpbmdcbiAgICAgICAgdGhpcy5pbml0aWFsaXplRG91YmxlQ2xpY2tFZGl0KCk7XG5cbiAgICAgICAgLy8gSGlkZSBwYWdpbmF0aW9uIGNvbnRyb2xzIHdoZW4gYWxsIHJlY29yZHMgZml0IG9uIG9uZSBwYWdlXG4gICAgICAgIHRoaXMudG9nZ2xlUGFnaW5hdGlvblZpc2liaWxpdHkoKTtcblxuICAgICAgICAvLyBDdXN0b20gZHJhdyBjYWxsYmFja1xuICAgICAgICBpZiAodGhpcy5vbkRyYXdDYWxsYmFjaykge1xuICAgICAgICAgICAgdGhpcy5vbkRyYXdDYWxsYmFjaygpO1xuICAgICAgICB9XG4gICAgfVxuXG4gICAgLyoqXG4gICAgICogVG9nZ2xlIHBhZ2luYXRpb24gdmlzaWJpbGl0eSBiYXNlZCBvbiBwYWdlIGNvdW50XG4gICAgICogSGlkZXMgcGFnaW5hdGlvbiB3aGVuIGFsbCByZWNvcmRzIGZpdCBvbiBhIHNpbmdsZSBwYWdlXG4gICAgICovXG4gICAgdG9nZ2xlUGFnaW5hdGlvblZpc2liaWxpdHkoKSB7XG4gICAgICAgIC8vIFVzZSBzZXRUaW1lb3V0IHRvIGVuc3VyZSBEYXRhVGFibGUgaXMgZnVsbHkgaW5pdGlhbGl6ZWRcbiAgICAgICAgc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICAgICAgICAvLyBHZXQgdGhlIERhdGFUYWJsZSBpbnN0YW5jZVxuICAgICAgICAgICAgY29uc3QgdGFibGUgPSB0aGlzLiR0YWJsZS5EYXRhVGFibGUoKTtcbiAgICAgICAgICAgIGlmICh0YWJsZSAmJiB0YWJsZS5wYWdlKSB7XG4gICAgICAgICAgICAgICAgY29uc3QgaW5mbyA9IHRhYmxlLnBhZ2UuaW5mbygpO1xuICAgICAgICAgICAgICAgIGNvbnN0IHRhYmxlSWQgPSB0aGlzLiR0YWJsZS5hdHRyKCdpZCcpO1xuICAgICAgICAgICAgICAgIGNvbnN0ICRwYWdpbmF0ZUNvbnRhaW5lciA9ICQoYCMke3RhYmxlSWR9X3BhZ2luYXRlYCk7XG5cbiAgICAgICAgICAgICAgICBpZiAoJHBhZ2luYXRlQ29udGFpbmVyLmxlbmd0aCkge1xuICAgICAgICAgICAgICAgICAgICBpZiAoaW5mby5wYWdlcyA8PSAxKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBIaWRlIHBhZ2luYXRpb24gd2hlbiB0aGVyZSdzIG9ubHkgb25lIHBhZ2VcbiAgICAgICAgICAgICAgICAgICAgICAgICRwYWdpbmF0ZUNvbnRhaW5lci5oaWRlKCk7XG4gICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBTaG93IHBhZ2luYXRpb24gd2hlbiB0aGVyZSBhcmUgbXVsdGlwbGUgcGFnZXNcbiAgICAgICAgICAgICAgICAgICAgICAgICRwYWdpbmF0ZUNvbnRhaW5lci5zaG93KCk7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgIH0sIDApO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBFbnN1cmUgdGFibGUgaGFzIGVub3VnaCBoZWFkZXIgY2VsbHMgZm9yIGFsbCBjb2x1bW5zXG4gICAgICogVGhpcyBpcyBuZWVkZWQgd2hlbiB3ZSBhZGQgdGhlIGhpZGRlbiBzZWFyY2hfaW5kZXggY29sdW1uIHByb2dyYW1tYXRpY2FsbHlcbiAgICAgKi9cbiAgICBlbnN1cmVIZWFkZXJDZWxscygpIHtcbiAgICAgICAgaWYgKCF0aGlzLmVuYWJsZVNlYXJjaEluZGV4KSB7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIGNvbnN0ICR0aGVhZCA9IHRoaXMuJHRhYmxlLmZpbmQoJ3RoZWFkJyk7XG4gICAgICAgIGlmICghJHRoZWFkLmxlbmd0aCkge1xuICAgICAgICAgICAgLy8gQ3JlYXRlIHRoZWFkIGlmIGl0IGRvZXNuJ3QgZXhpc3RcbiAgICAgICAgICAgIHRoaXMuJHRhYmxlLnByZXBlbmQoJzx0aGVhZD48dHI+PC90cj48L3RoZWFkPicpO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICBjb25zdCAkaGVhZGVyUm93ID0gdGhpcy4kdGFibGUuZmluZCgndGhlYWQgdHInKS5maXJzdCgpO1xuICAgICAgICBcbiAgICAgICAgLy8gQWRkIGEgaGlkZGVuIGhlYWRlciBjZWxsIGF0IHRoZSBiZWdpbm5pbmcgZm9yIHNlYXJjaF9pbmRleFxuICAgICAgICAvLyBEYXRhVGFibGVzIHJlcXVpcmVzIG1hdGNoaW5nIG51bWJlciBvZiB0aCBlbGVtZW50cyBhbmQgY29sdW1uc1xuICAgICAgICAkaGVhZGVyUm93LnByZXBlbmQoJzx0aCBzdHlsZT1cImRpc3BsYXk6bm9uZTtcIj5TZWFyY2ggSW5kZXg8L3RoPicpO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBSZXBvc2l0aW9uIEFkZCBOZXcgYnV0dG9uIHRvIERhdGFUYWJsZXMgd3JhcHBlclxuICAgICAqL1xuICAgIHJlcG9zaXRpb25BZGRCdXR0b24oKSB7XG4gICAgICAgIGNvbnN0ICRhZGRCdXR0b24gPSAkKCcjYWRkLW5ldy1idXR0b24nKTtcbiAgICAgICAgY29uc3QgJHdyYXBwZXIgPSAkKGAjJHt0aGlzLnRhYmxlSWR9X3dyYXBwZXJgKTtcbiAgICAgICAgY29uc3QgJGxlZnRDb2x1bW4gPSAkd3JhcHBlci5maW5kKCcuZWlnaHQud2lkZS5jb2x1bW4nKS5maXJzdCgpO1xuICAgICAgICBcbiAgICAgICAgaWYgKCRhZGRCdXR0b24ubGVuZ3RoICYmICRsZWZ0Q29sdW1uLmxlbmd0aCAmJiB0aGlzLnBlcm1pc3Npb25zLnNhdmUpIHtcbiAgICAgICAgICAgICRsZWZ0Q29sdW1uLmFwcGVuZCgkYWRkQnV0dG9uKTtcbiAgICAgICAgICAgICRhZGRCdXR0b24uc2hvdygpO1xuICAgICAgICB9XG4gICAgfVxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZGVsZXRlIGhhbmRsZXIgd2l0aCB0d28tc3RlcCBjb25maXJtYXRpb25cbiAgICAgKi9cbiAgICBpbml0aWFsaXplRGVsZXRlSGFuZGxlcigpIHtcbiAgICAgICAgLy8gRGVsZXRlU29tZXRoaW5nLmpzIGhhbmRsZXMgZmlyc3QgY2xpY2tcbiAgICAgICAgLy8gV2UgaGFuZGxlIHNlY29uZCBjbGljayB3aGVuIHR3by1zdGVwcy1kZWxldGUgY2xhc3MgaXMgcmVtb3ZlZFxuICAgICAgICB0aGlzLiR0YWJsZS5vbignY2xpY2snLCAnYS5kZWxldGU6bm90KC50d28tc3RlcHMtZGVsZXRlKScsIChlKSA9PiB7XG4gICAgICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgICBjb25zdCAkYnV0dG9uID0gJChlLmN1cnJlbnRUYXJnZXQpO1xuICAgICAgICAgICAgY29uc3QgcmVjb3JkSWQgPSAkYnV0dG9uLmF0dHIoJ2RhdGEtdmFsdWUnKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gQWRkIGxvYWRpbmcgc3RhdGVcbiAgICAgICAgICAgICRidXR0b24uYWRkQ2xhc3MoJ2xvYWRpbmcgZGlzYWJsZWQnKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgaWYgKHRoaXMuY3VzdG9tRGVsZXRlSGFuZGxlcikge1xuICAgICAgICAgICAgICAgIHRoaXMuY3VzdG9tRGVsZXRlSGFuZGxlcihyZWNvcmRJZCwgKHJlc3BvbnNlKSA9PiB0aGlzLmNiQWZ0ZXJEZWxldGVSZWNvcmQocmVzcG9uc2UpKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgdGhpcy5hcGlNb2R1bGUuZGVsZXRlUmVjb3JkKHJlY29yZElkLCAocmVzcG9uc2UpID0+IHRoaXMuY2JBZnRlckRlbGV0ZVJlY29yZChyZXNwb25zZSkpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9XG4gICAgXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBjb3B5IGhhbmRsZXJcbiAgICAgKi9cbiAgICBpbml0aWFsaXplQ29weUhhbmRsZXIoKSB7XG4gICAgICAgIHRoaXMuJHRhYmxlLm9uKCdjbGljaycsICdhLmNvcHknLCAoZSkgPT4ge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgY29uc3QgcmVjb3JkSWQgPSAkKGUuY3VycmVudFRhcmdldCkuYXR0cignZGF0YS12YWx1ZScpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBVc2Ugc2FtZSBsb2dpYyBhcyBtb2RpZnkgVVJMIGJ1dCBhZGQgY29weSBwYXJhbWV0ZXJcbiAgICAgICAgICAgIGxldCBjb3B5VXJsO1xuICAgICAgICAgICAgaWYgKHRoaXMuZ2V0TW9kaWZ5VXJsKSB7XG4gICAgICAgICAgICAgICAgLy8gVXNlIGN1c3RvbSBnZXRNb2RpZnlVcmwgYW5kIGFkZCBjb3B5IHBhcmFtZXRlclxuICAgICAgICAgICAgICAgIGNvbnN0IG1vZGlmeVVybCA9IHRoaXMuZ2V0TW9kaWZ5VXJsKHJlY29yZElkKTtcbiAgICAgICAgICAgICAgICBpZiAobW9kaWZ5VXJsKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFJlbW92ZSByZWNvcmRJZCBmcm9tIFVSTCBhbmQgYWRkIGNvcHkgcGFyYW1ldGVyXG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IGJhc2VVcmwgPSBtb2RpZnlVcmwucmVwbGFjZShgLyR7cmVjb3JkSWR9YCwgJycpO1xuICAgICAgICAgICAgICAgICAgICBjb3B5VXJsID0gYCR7YmFzZVVybH0vP2NvcHk9JHtyZWNvcmRJZH1gO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgLy8gRGVmYXVsdCBVUkwgcGF0dGVyblxuICAgICAgICAgICAgICAgIGNvcHlVcmwgPSBgJHtnbG9iYWxSb290VXJsfSR7dGhpcy5yb3V0ZVByZWZpeH0vbW9kaWZ5Lz9jb3B5PSR7cmVjb3JkSWR9YDtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gUmVkaXJlY3QgdG8gY29weSBVUkxcbiAgICAgICAgICAgIGlmIChjb3B5VXJsKSB7XG4gICAgICAgICAgICAgICAgd2luZG93LmxvY2F0aW9uID0gY29weVVybDtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfVxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgY3VzdG9tIGJ1dHRvbiBoYW5kbGVyc1xuICAgICAqL1xuICAgIGluaXRpYWxpemVDdXN0b21IYW5kbGVycygpIHtcbiAgICAgICAgdGhpcy5jdXN0b21BY3Rpb25CdXR0b25zLmZvckVhY2goY3VzdG9tQnV0dG9uID0+IHtcbiAgICAgICAgICAgIGlmIChjdXN0b21CdXR0b24ub25DbGljaykge1xuICAgICAgICAgICAgICAgIHRoaXMuJHRhYmxlLm9uKCdjbGljaycsIGBhLiR7Y3VzdG9tQnV0dG9uLmNsYXNzfWAsIChlKSA9PiB7XG4gICAgICAgICAgICAgICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgcmVjb3JkSWQgPSAkKGUuY3VycmVudFRhcmdldCkuYXR0cignZGF0YS12YWx1ZScpO1xuICAgICAgICAgICAgICAgICAgICBjdXN0b21CdXR0b24ub25DbGljayhyZWNvcmRJZCk7XG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBDYWxsYmFjayBhZnRlciByZWNvcmQgZGVsZXRpb25cbiAgICAgKi9cbiAgICBjYkFmdGVyRGVsZXRlUmVjb3JkKHJlc3BvbnNlKSB7XG4gICAgICAgIGlmIChyZXNwb25zZS5yZXN1bHQgPT09IHRydWUpIHtcbiAgICAgICAgICAgIC8vIFJlbG9hZCB0YWJsZSBkYXRhIHdpdGggY2FsbGJhY2sgc3VwcG9ydFxuICAgICAgICAgICAgY29uc3QgcmVsb2FkQ2FsbGJhY2sgPSAoKSA9PiB7XG4gICAgICAgICAgICAgICAgLy8gQ2FsbCBjdXN0b20gYWZ0ZXItZGVsZXRlIGNhbGxiYWNrIGlmIHByb3ZpZGVkXG4gICAgICAgICAgICAgICAgaWYgKHR5cGVvZiB0aGlzLm9uQWZ0ZXJEZWxldGUgPT09ICdmdW5jdGlvbicpIHtcbiAgICAgICAgICAgICAgICAgICAgdGhpcy5vbkFmdGVyRGVsZXRlKHJlc3BvbnNlKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9O1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBSZWxvYWQgdGFibGUgYW5kIGV4ZWN1dGUgY2FsbGJhY2tcbiAgICAgICAgICAgIHRoaXMuZGF0YVRhYmxlLmFqYXgucmVsb2FkKHJlbG9hZENhbGxiYWNrLCBmYWxzZSk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIFVwZGF0ZSByZWxhdGVkIGNvbXBvbmVudHNcbiAgICAgICAgICAgIGlmICh0eXBlb2YgRXh0ZW5zaW9uc0FQSSAhPT0gJ3VuZGVmaW5lZCcgJiYgRXh0ZW5zaW9uc0FQSS5jYk9uRGF0YUNoYW5nZWQpIHtcbiAgICAgICAgICAgICAgICBFeHRlbnNpb25zQVBJLmNiT25EYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBTdWNjZXNzIG1lc3NhZ2UgcmVtb3ZlZCAtIG5vIG5lZWQgdG8gc2hvdyBzdWNjZXNzIGZvciBkZWxldGlvbiBvcGVyYXRpb25zXG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAvLyBTaG93IGVycm9yIG1lc3NhZ2VcbiAgICAgICAgICAgIGNvbnN0IGVycm9yTWVzc2FnZSA9IHJlc3BvbnNlLm1lc3NhZ2VzPy5lcnJvciB8fCBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgdGhpcy50cmFuc2xhdGlvbnMuZGVsZXRlRXJyb3IgfHwgXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5leF9JbXBvc3NpYmxlVG9EZWxldGVSZWNvcmQ7XG4gICAgICAgICAgICBVc2VyTWVzc2FnZS5zaG93RXJyb3IoZXJyb3JNZXNzYWdlKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gUmVtb3ZlIGxvYWRpbmcgc3RhdGUgZnJvbSBhbGwgZGVsZXRlIGJ1dHRvbnNcbiAgICAgICAgdGhpcy4kdGFibGUuZmluZCgnYS5kZWxldGUnKS5yZW1vdmVDbGFzcygnbG9hZGluZyBkaXNhYmxlZCcpO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBTaG93IGxvYWRlciB3aGlsZSBsb2FkaW5nIGRhdGFcbiAgICAgKi9cbiAgICBzaG93TG9hZGVyKCkge1xuICAgICAgICAvLyBIaWRlIGV2ZXJ5dGhpbmcgZmlyc3RcbiAgICAgICAgLy8gRmluZCB0aGUgdGFibGUncyBwYXJlbnQgY29udGFpbmVyIC0gbmVlZCB0aGUgb3JpZ2luYWwgY29udGFpbmVyLCBub3QgdGhlIERhdGFUYWJsZXMgd3JhcHBlclxuICAgICAgICBjb25zdCAkd3JhcHBlciA9IHRoaXMuJHRhYmxlLmNsb3Nlc3QoJ2RpdltpZCQ9XCJfd3JhcHBlclwiXScpO1xuICAgICAgICBsZXQgJGNvbnRhaW5lcjtcbiAgICAgICAgaWYgKCR3cmFwcGVyLmxlbmd0aCkge1xuICAgICAgICAgICAgLy8gR2V0IHRoZSBwYXJlbnQgb2YgdGhlIHdyYXBwZXIgKHNob3VsZCBiZSB0aGUgb3JpZ2luYWwgY29udGFpbmVyKVxuICAgICAgICAgICAgJGNvbnRhaW5lciA9ICR3cmFwcGVyLnBhcmVudCgnZGl2W2lkXScpO1xuICAgICAgICB9XG4gICAgICAgIC8vIEZhbGxiYWNrIGlmIHN0cnVjdHVyZSBpcyBkaWZmZXJlbnRcbiAgICAgICAgaWYgKCEkY29udGFpbmVyIHx8ICEkY29udGFpbmVyLmxlbmd0aCkge1xuICAgICAgICAgICAgJGNvbnRhaW5lciA9IHRoaXMuJHRhYmxlLmNsb3Nlc3QoJ2RpdltpZF06bm90KFtpZCQ9XCJfd3JhcHBlclwiXSknKTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCAkcGxhY2Vob2xkZXIgPSAkKCcjZW1wdHktdGFibGUtcGxhY2Vob2xkZXInKTtcbiAgICAgICAgY29uc3QgJGFkZEJ1dHRvbiA9ICQoJyNhZGQtbmV3LWJ1dHRvbicpO1xuICAgICAgICBcbiAgICAgICAgJGNvbnRhaW5lci5oaWRlKCk7XG4gICAgICAgICRwbGFjZWhvbGRlci5oaWRlKCk7XG4gICAgICAgICRhZGRCdXR0b24uaGlkZSgpO1xuICAgICAgICBcbiAgICAgICAgLy8gQ3JlYXRlIGFuZCBzaG93IGxvYWRlciBpZiBub3QgZXhpc3RzXG4gICAgICAgIGxldCAkbG9hZGVyID0gJCgnI3RhYmxlLWRhdGEtbG9hZGVyJyk7XG4gICAgICAgIGlmICghJGxvYWRlci5sZW5ndGgpIHtcbiAgICAgICAgICAgIC8vIENyZWF0ZSBhIHNlZ21lbnQgd2l0aCBsb2FkZXIgZm9yIGJldHRlciB2aXN1YWwgYXBwZWFyYW5jZVxuICAgICAgICAgICAgJGxvYWRlciA9ICQoYFxuICAgICAgICAgICAgICAgIDxkaXYgaWQ9XCJ0YWJsZS1kYXRhLWxvYWRlclwiIGNsYXNzPVwidWkgc2VnbWVudFwiIHN0eWxlPVwibWluLWhlaWdodDogMjAwcHg7IHBvc2l0aW9uOiByZWxhdGl2ZTtcIj5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIGFjdGl2ZSBpbnZlcnRlZCBkaW1tZXJcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSB0ZXh0IGxvYWRlclwiPiR7Z2xvYmFsVHJhbnNsYXRlLmV4X0xvYWRpbmdEYXRhfTwvZGl2PlxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIGApO1xuICAgICAgICAgICAgLy8gSW5zZXJ0IGxvYWRlciBpbiB0aGUgYXBwcm9wcmlhdGUgcGxhY2VcbiAgICAgICAgICAgIGlmICgkY29udGFpbmVyLmxlbmd0aCAmJiAkY29udGFpbmVyLnBhcmVudCgpLmxlbmd0aCkge1xuICAgICAgICAgICAgICAgICRjb250YWluZXIuYmVmb3JlKCRsb2FkZXIpO1xuICAgICAgICAgICAgfSBlbHNlIGlmICgkcGxhY2Vob2xkZXIubGVuZ3RoICYmICRwbGFjZWhvbGRlci5wYXJlbnQoKS5sZW5ndGgpIHtcbiAgICAgICAgICAgICAgICAkcGxhY2Vob2xkZXIuYmVmb3JlKCRsb2FkZXIpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAvLyBGYWxsYmFjazogYXBwZW5kIHRvIGJvZHkgb3IgcGFyZW50IGNvbnRhaW5lclxuICAgICAgICAgICAgICAgIGNvbnN0ICRwYXJlbnQgPSB0aGlzLiR0YWJsZS5jbG9zZXN0KCcucHVzaGVyJykgfHwgdGhpcy4kdGFibGUucGFyZW50KCk7XG4gICAgICAgICAgICAgICAgJHBhcmVudC5hcHBlbmQoJGxvYWRlcik7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgJGxvYWRlci5zaG93KCk7XG4gICAgfVxuICAgIFxuICAgIC8qKlxuICAgICAqIEhpZGUgbG9hZGVyXG4gICAgICovXG4gICAgaGlkZUxvYWRlcigpIHtcbiAgICAgICAgJCgnI3RhYmxlLWRhdGEtbG9hZGVyJykuaGlkZSgpO1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBUb2dnbGUgZW1wdHkgdGFibGUgcGxhY2Vob2xkZXIgdmlzaWJpbGl0eVxuICAgICAqL1xuICAgIHRvZ2dsZUVtcHR5UGxhY2Vob2xkZXIoaXNFbXB0eSkge1xuICAgICAgICAvLyBGaW5kIHRoZSB0YWJsZSdzIHBhcmVudCBjb250YWluZXIgLSBuZWVkIHRoZSBvcmlnaW5hbCBjb250YWluZXIsIG5vdCB0aGUgRGF0YVRhYmxlcyB3cmFwcGVyXG4gICAgICAgIC8vIERhdGFUYWJsZXMgd3JhcHMgdGhlIHRhYmxlIGluIGEgZGl2IHdpdGggaWQgZW5kaW5nIGluICdfd3JhcHBlcidcbiAgICAgICAgLy8gV2UgbmVlZCB0byBmaW5kIHRoZSBwYXJlbnQgb2YgdGhhdCB3cmFwcGVyIHdoaWNoIGlzIHRoZSBvcmlnaW5hbCBjb250YWluZXJcbiAgICAgICAgY29uc3QgJHdyYXBwZXIgPSB0aGlzLiR0YWJsZS5jbG9zZXN0KCdkaXZbaWQkPVwiX3dyYXBwZXJcIl0nKTtcbiAgICAgICAgbGV0ICRjb250YWluZXI7XG4gICAgICAgIGlmICgkd3JhcHBlci5sZW5ndGgpIHtcbiAgICAgICAgICAgIC8vIEdldCB0aGUgcGFyZW50IG9mIHRoZSB3cmFwcGVyIChzaG91bGQgYmUgdGhlIG9yaWdpbmFsIGNvbnRhaW5lcilcbiAgICAgICAgICAgICRjb250YWluZXIgPSAkd3JhcHBlci5wYXJlbnQoJ2RpdltpZF0nKTtcbiAgICAgICAgfVxuICAgICAgICAvLyBGYWxsYmFjayBpZiBzdHJ1Y3R1cmUgaXMgZGlmZmVyZW50XG4gICAgICAgIGlmICghJGNvbnRhaW5lciB8fCAhJGNvbnRhaW5lci5sZW5ndGgpIHtcbiAgICAgICAgICAgICRjb250YWluZXIgPSB0aGlzLiR0YWJsZS5jbG9zZXN0KCdkaXZbaWRdOm5vdChbaWQkPVwiX3dyYXBwZXJcIl0pJyk7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgJGFkZEJ1dHRvbiA9ICQoJyNhZGQtbmV3LWJ1dHRvbicpO1xuICAgICAgICBjb25zdCAkcGxhY2Vob2xkZXIgPSAkKCcjZW1wdHktdGFibGUtcGxhY2Vob2xkZXInKTtcbiAgICAgICAgXG4gICAgICAgIGlmIChpc0VtcHR5KSB7XG4gICAgICAgICAgICAkY29udGFpbmVyLmhpZGUoKTtcbiAgICAgICAgICAgICRhZGRCdXR0b24uaGlkZSgpO1xuICAgICAgICAgICAgLy8gTWFrZSBzdXJlIHBsYWNlaG9sZGVyIGlzIHZpc2libGVcbiAgICAgICAgICAgIGlmICgkcGxhY2Vob2xkZXIubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgJHBsYWNlaG9sZGVyLnNob3coKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIGlmICgkcGxhY2Vob2xkZXIubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgJHBsYWNlaG9sZGVyLmhpZGUoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmICh0aGlzLnBlcm1pc3Npb25zLnNhdmUpIHtcbiAgICAgICAgICAgICAgICAkYWRkQnV0dG9uLnNob3coKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgICRjb250YWluZXIuc2hvdygpO1xuICAgICAgICB9XG4gICAgfVxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZG91YmxlLWNsaWNrIGZvciBlZGl0aW5nXG4gICAgICogRXhjbHVkZXMgYWN0aW9uIGJ1dHRvbiBjZWxscyB0byBhdm9pZCBjb25mbGljdHNcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRG91YmxlQ2xpY2tFZGl0KCkge1xuICAgICAgICB0aGlzLiR0YWJsZS5vbignZGJsY2xpY2snLCAndGJvZHkgdGQ6bm90KC5yaWdodC5hbGlnbmVkKScsIChlKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBkYXRhID0gdGhpcy5kYXRhVGFibGUucm93KGUuY3VycmVudFRhcmdldCkuZGF0YSgpO1xuICAgICAgICAgICAgLy8gR2V0IHRoZSByZWNvcmQgSUQgLSBjaGVjayBmb3IgYm90aCB1bmlxaWQgYW5kIGlkIGZpZWxkc1xuICAgICAgICAgICAgY29uc3QgcmVjb3JkSWQgPSBkYXRhICYmIChkYXRhLnVuaXFpZCB8fCBkYXRhLmlkKTtcbiAgICAgICAgICAgIGlmIChyZWNvcmRJZCAmJiAodGhpcy5wZXJtaXNzaW9ucy5tb2RpZnkgfHwgdGhpcy5wZXJtaXNzaW9ucy5lZGl0KSkge1xuICAgICAgICAgICAgICAgIC8vIFVzZSBjdXN0b20gZ2V0TW9kaWZ5VXJsIGlmIHByb3ZpZGVkLCBvdGhlcndpc2UgdXNlIGRlZmF1bHRcbiAgICAgICAgICAgICAgICBjb25zdCBtb2RpZnlVcmwgPSB0aGlzLmdldE1vZGlmeVVybCA/IFxuICAgICAgICAgICAgICAgICAgICB0aGlzLmdldE1vZGlmeVVybChyZWNvcmRJZCkgOiBcbiAgICAgICAgICAgICAgICAgICAgYCR7Z2xvYmFsUm9vdFVybH0ke3RoaXMucm91dGVQcmVmaXh9L21vZGlmeS8ke3JlY29yZElkfWA7XG4gICAgICAgICAgICAgICAgd2luZG93LmxvY2F0aW9uID0gbW9kaWZ5VXJsO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9XG4gICAgXG4gICAgLyoqXG4gICAgICogQ3JlYXRlIGEgdW5pZmllZCBkZXNjcmlwdGlvbiByZW5kZXJlciB3aXRoIHRydW5jYXRpb24gc3VwcG9ydFxuICAgICAqIFxuICAgICAqIEByZXR1cm5zIHtGdW5jdGlvbn0gUmVuZGVyZXIgZnVuY3Rpb24gZm9yIERhdGFUYWJsZXNcbiAgICAgKi9cbiAgICBjcmVhdGVEZXNjcmlwdGlvblJlbmRlcmVyKCkge1xuICAgICAgICByZXR1cm4gKGRhdGEsIHR5cGUsIHJvdykgPT4ge1xuICAgICAgICAgICAgaWYgKCFkYXRhIHx8IGRhdGEudHJpbSgpID09PSAnJykge1xuICAgICAgICAgICAgICAgIHJldHVybiAn4oCUJztcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIFxuICAgICAgICAgICAgaWYgKHR5cGUgPT09ICdkaXNwbGF5Jykge1xuICAgICAgICAgICAgICAgIC8vIEVzY2FwZSBIVE1MIHRvIHByZXZlbnQgWFNTXG4gICAgICAgICAgICAgICAgY29uc3Qgc2FmZURlc2MgPSB3aW5kb3cuU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGRhdGEpO1xuICAgICAgICAgICAgICAgIGNvbnN0IGRlc2NyaXB0aW9uTGluZXMgPSBzYWZlRGVzYy5zcGxpdCgnXFxuJykuZmlsdGVyKGxpbmUgPT4gbGluZS50cmltKCkgIT09ICcnKTtcbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBDYWxjdWxhdGUgbWF4IGxpbmVzXG4gICAgICAgICAgICAgICAgbGV0IG1heExpbmVzID0gdGhpcy5kZXNjcmlwdGlvblNldHRpbmdzLm1heExpbmVzO1xuICAgICAgICAgICAgICAgIGlmICh0aGlzLmRlc2NyaXB0aW9uU2V0dGluZ3MuZHluYW1pY0hlaWdodCAmJiB0aGlzLmRlc2NyaXB0aW9uU2V0dGluZ3MuY2FsY3VsYXRlTGluZXMpIHtcbiAgICAgICAgICAgICAgICAgICAgbWF4TGluZXMgPSB0aGlzLmRlc2NyaXB0aW9uU2V0dGluZ3MuY2FsY3VsYXRlTGluZXMocm93KTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgaWYgKGRlc2NyaXB0aW9uTGluZXMubGVuZ3RoIDw9IG1heExpbmVzKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIERlc2NyaXB0aW9uIGZpdHMgLSBzaG93IHdpdGggcHJlc2VydmVkIGZvcm1hdHRpbmdcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgZm9ybWF0dGVkRGVzYyA9IGRlc2NyaXB0aW9uTGluZXMuam9pbignPGJyPicpO1xuICAgICAgICAgICAgICAgICAgICByZXR1cm4gYDxkaXYgY2xhc3M9XCJkZXNjcmlwdGlvbi10ZXh0XCIgc3R5bGU9XCJsaW5lLWhlaWdodDogMS4zO1wiPiR7Zm9ybWF0dGVkRGVzY308L2Rpdj5gO1xuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIERlc2NyaXB0aW9uIHRvbyBsb25nIC0gdHJ1bmNhdGUgd2l0aCBwb3B1cFxuICAgICAgICAgICAgICAgICAgICBjb25zdCB2aXNpYmxlTGluZXMgPSBkZXNjcmlwdGlvbkxpbmVzLnNsaWNlKDAsIG1heExpbmVzKTtcbiAgICAgICAgICAgICAgICAgICAgdmlzaWJsZUxpbmVzW21heExpbmVzIC0gMV0gKz0gJy4uLic7XG4gICAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgICAgICBjb25zdCB0cnVuY2F0ZWREZXNjID0gdmlzaWJsZUxpbmVzLmpvaW4oJzxicj4nKTtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgZnVsbERlc2MgPSBkZXNjcmlwdGlvbkxpbmVzLmpvaW4oJ1xcbicpO1xuICAgICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIGA8ZGl2IGNsYXNzPVwiZGVzY3JpcHRpb24tdGV4dCB0cnVuY2F0ZWQgcG9wdXBlZFwiIFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtY29udGVudD1cIiR7ZnVsbERlc2N9XCIgXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgZGF0YS1wb3NpdGlvbj1cInRvcCByaWdodFwiIFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtdmFyaWF0aW9uPVwid2lkZVwiXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgc3R5bGU9XCJjdXJzb3I6IGhlbHA7IGJvcmRlci1ib3R0b206IDFweCBkb3R0ZWQgIzk5OTsgbGluZS1oZWlnaHQ6IDEuMztcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICR7dHJ1bmNhdGVkRGVzY31cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+YDtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIC8vIERhdGFUYWJsZXMgZGVjb2RlcyBzZWFyY2ggdGV4dCB3aXRoIFwiJlwiIHRocm91Z2ggaW5uZXJIVE1MLCBvdGhlciBvcGVyYXRpb25zIGdldCBwbGFpbiB0ZXh0XG4gICAgICAgICAgICByZXR1cm4gdHlwZSA9PT0gJ2ZpbHRlcicgPyBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwoZGF0YSkgOiBkYXRhO1xuICAgICAgICB9O1xuICAgIH1cbiAgICBcbiAgICAvKipcbiAgICAgKiBEZXN0cm95IHRoZSBEYXRhVGFibGUgYW5kIGNsZWFudXBcbiAgICAgKi9cbiAgICBkZXN0cm95KCkge1xuICAgICAgICAvLyBSZW1vdmUgZXZlbnQgaGFuZGxlcnNcbiAgICAgICAgdGhpcy4kdGFibGUub2ZmKCdjbGljaycsICdhLmRlbGV0ZTpub3QoLnR3by1zdGVwcy1kZWxldGUpJyk7XG4gICAgICAgIHRoaXMuJHRhYmxlLm9mZignY2xpY2snLCAnYS5jb3B5Jyk7XG4gICAgICAgIHRoaXMuJHRhYmxlLm9mZignZGJsY2xpY2snLCAndGJvZHkgdGQ6bm90KC5yaWdodC5hbGlnbmVkKScpO1xuICAgICAgICBcbiAgICAgICAgLy8gRGVzdHJveSBEYXRhVGFibGUgaWYgZXhpc3RzXG4gICAgICAgIGlmICh0aGlzLmRhdGFUYWJsZSAmJiB0eXBlb2YgdGhpcy5kYXRhVGFibGUuZGVzdHJveSA9PT0gJ2Z1bmN0aW9uJykge1xuICAgICAgICAgICAgdGhpcy5kYXRhVGFibGUuZGVzdHJveSgpO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBSZW1vdmUgbG9hZGVyXG4gICAgICAgICQoJyN0YWJsZS1kYXRhLWxvYWRlcicpLnJlbW92ZSgpO1xuICAgIH1cbn1cblxuLy8gTWFrZSBhdmFpbGFibGUgZ2xvYmFsbHlcbndpbmRvdy5QYnhEYXRhVGFibGVJbmRleCA9IFBieERhdGFUYWJsZUluZGV4OyJdfQ==