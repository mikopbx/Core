"use strict";

function _toConsumableArray(arr) { return _arrayWithoutHoles(arr) || _iterableToArray(arr) || _unsupportedIterableToArray(arr) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _iterableToArray(iter) { if (typeof Symbol !== "undefined" && iter[Symbol.iterator] != null || iter["@@iterator"] != null) return Array.from(iter); }

function _arrayWithoutHoles(arr) { if (Array.isArray(arr)) return _arrayLikeToArray(arr); }

function _slicedToArray(arr, i) { return _arrayWithHoles(arr) || _iterableToArrayLimit(arr, i) || _unsupportedIterableToArray(arr, i) || _nonIterableRest(); }

function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _unsupportedIterableToArray(o, minLen) { if (!o) return; if (typeof o === "string") return _arrayLikeToArray(o, minLen); var n = Object.prototype.toString.call(o).slice(8, -1); if (n === "Object" && o.constructor) n = o.constructor.name; if (n === "Map" || n === "Set") return Array.from(o); if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray(o, minLen); }

function _arrayLikeToArray(arr, len) { if (len == null || len > arr.length) len = arr.length; for (var i = 0, arr2 = new Array(len); i < len; i++) { arr2[i] = arr[i]; } return arr2; }

function _iterableToArrayLimit(arr, i) { var _i = arr == null ? null : typeof Symbol !== "undefined" && arr[Symbol.iterator] || arr["@@iterator"]; if (_i == null) return; var _arr = []; var _n = true; var _d = false; var _s, _e; try { for (_i = _i.call(arr); !(_n = (_s = _i.next()).done); _n = true) { _arr.push(_s.value); if (i && _arr.length === i) break; } } catch (err) { _d = true; _e = err; } finally { try { if (!_n && _i["return"] != null) _i["return"](); } finally { if (_d) throw _e; } } return _arr; }

function _arrayWithHoles(arr) { if (Array.isArray(arr)) return arr; }

function ownKeys(object, enumerableOnly) { var keys = Object.keys(object); if (Object.getOwnPropertySymbols) { var symbols = Object.getOwnPropertySymbols(object); if (enumerableOnly) { symbols = symbols.filter(function (sym) { return Object.getOwnPropertyDescriptor(object, sym).enumerable; }); } keys.push.apply(keys, symbols); } return keys; }

function _objectSpread(target) { for (var i = 1; i < arguments.length; i++) { var source = arguments[i] != null ? arguments[i] : {}; if (i % 2) { ownKeys(Object(source), true).forEach(function (key) { _defineProperty(target, key, source[key]); }); } else if (Object.getOwnPropertyDescriptors) { Object.defineProperties(target, Object.getOwnPropertyDescriptors(source)); } else { ownKeys(Object(source)).forEach(function (key) { Object.defineProperty(target, key, Object.getOwnPropertyDescriptor(source, key)); }); } } return target; }

function _defineProperty(obj, key, value) { if (key in obj) { Object.defineProperty(obj, key, { value: value, enumerable: true, configurable: true, writable: true }); } else { obj[key] = value; } return obj; }

function _typeof(obj) { "@babel/helpers - typeof"; if (typeof Symbol === "function" && typeof Symbol.iterator === "symbol") { _typeof = function _typeof(obj) { return typeof obj; }; } else { _typeof = function _typeof(obj) { return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj; }; } return _typeof(obj); }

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

/* global globalRootUrl, SemanticLocalization, ExtensionsAPI, moment, globalTranslate, CDRPlayer, CdrAPI, UserMessage, ACLHelper, SecurityUtils, PbxDateTime */

/**
 * callDetailRecords module.
 * @module callDetailRecords
 */
var callDetailRecords = {
  /**
   * The call detail records table element.
   * Resolved in initialize() — must not call $() at module-load time.
   * @type {jQuery}
   */
  $cdrTable: null,

  /**
   * The global search input element.
   * @type {jQuery}
   */
  $globalSearch: null,

  /**
   * The date range selector element.
   * @type {jQuery}
   */
  $dateRangeSelector: null,

  /**
   * The search CDR input element.
   * @type {jQuery}
   */
  $searchCDRInput: null,

  /**
   * The page length selector.
   * @type {jQuery}
   */
  $pageLengthSelector: null,

  /**
   * The data table object.
   * @type {Object}
   */
  dataTable: {},

  /**
   * An array of players.
   * @type {Array}
   */
  players: [],

  /**
   * Flag indicating if CDR database has any records
   * @type {boolean}
   */
  hasCDRRecords: true,

  /**
   * The empty database placeholder element
   * @type {jQuery}
   */
  $emptyDatabasePlaceholder: null,

  /**
   * Storage key for filter state in sessionStorage
   * @type {string}
   */
  STORAGE_KEY: 'cdr_filters_state',

  /**
   * Flag to track if DataTable has completed initialization
   * WHY: Prevents saving state during initial load before filters are restored
   * @type {boolean}
   */
  isInitialized: false,

  /**
   * Preset periods of the date picker built from the PBX "today", keyed by a stable id
   * @type {Object<string, {label: string, range: moment.Moment[]}>}
   */
  datePresets: {},

  /**
   * Source of the shown period: a preset id, RECENT_PERIOD_KEY or null for custom dates
   * WHY: Saved with the filter state so that "Today" means the current PBX day after a reload,
   * not the day it was chosen on, and the default period follows new calls
   * @type {string|null}
   */
  activePresetKey: null,

  /**
   * Period source of the default range: the days of the last records
   * @type {string}
   */
  RECENT_PERIOD_KEY: 'recent',

  /**
   * Initializes the call detail records.
   */
  initialize: function initialize() {
    callDetailRecords.$cdrTable = $('#cdr-table');
    callDetailRecords.$globalSearch = $('#globalsearch');
    callDetailRecords.$dateRangeSelector = $('#date-range-selector');
    callDetailRecords.$searchCDRInput = $('#search-cdr-input');
    callDetailRecords.$pageLengthSelector = $('#page-length-select');
    callDetailRecords.$emptyDatabasePlaceholder = $('#cdr-empty-database-placeholder'); // Fetch metadata first, then initialize DataTable with proper date range
    // WHY: Prevents double request on page load

    callDetailRecords.fetchLatestCDRDate();
  },

  /**
   * Save current filter state to sessionStorage
   * Stores date range with its preset, search text and current page
   */
  saveFiltersState: function saveFiltersState() {
    try {
      // Feature detection - exit silently if sessionStorage not available
      if (typeof sessionStorage === 'undefined') {
        console.warn('[CDR] sessionStorage not available');
        return;
      }

      var state = {
        dateFrom: null,
        dateTo: null,
        presetKey: callDetailRecords.activePresetKey,
        searchText: '',
        currentPage: 0
      }; // Get dates from daterangepicker instance

      var dateRangePicker = callDetailRecords.$dateRangeSelector.data('daterangepicker');

      if (dateRangePicker && dateRangePicker.startDate && dateRangePicker.endDate) {
        state.dateFrom = dateRangePicker.startDate.format('YYYY-MM-DD');
        state.dateTo = dateRangePicker.endDate.format('YYYY-MM-DD');
      } // Get search text from input field


      state.searchText = callDetailRecords.$globalSearch.val() || ''; // Get current page from DataTable (if initialized)

      if (callDetailRecords.dataTable && callDetailRecords.dataTable.page) {
        var pageInfo = callDetailRecords.dataTable.page.info();
        state.currentPage = pageInfo.page;
      }

      sessionStorage.setItem(callDetailRecords.STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error('[CDR] Failed to save filters to sessionStorage:', error);
    }
  },

  /**
   * Load filter state from sessionStorage
   * @returns {Object|null} Saved state object or null if not found/invalid
   */
  loadFiltersState: function loadFiltersState() {
    try {
      // Feature detection - return null if sessionStorage not available
      if (typeof sessionStorage === 'undefined') {
        console.warn('[CDR] sessionStorage not available for loading');
        return null;
      }

      var rawData = sessionStorage.getItem(callDetailRecords.STORAGE_KEY);

      if (!rawData) {
        return null;
      }

      var state = JSON.parse(rawData); // Validate state structure

      if (!state || _typeof(state) !== 'object') {
        callDetailRecords.clearFiltersState();
        return null;
      }

      return state;
    } catch (error) {
      console.error('[CDR] Failed to load filters from sessionStorage:', error); // Clear corrupted data

      callDetailRecords.clearFiltersState();
      return null;
    }
  },

  /**
   * Clear saved filter state from sessionStorage
   */
  clearFiltersState: function clearFiltersState() {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(callDetailRecords.STORAGE_KEY);
      }
    } catch (error) {
      console.error('Failed to clear CDR filters from sessionStorage:', error);
    }
  },

  /**
   * Initialize DataTable and event handlers
   * Called after metadata is received
   */
  initializeDataTableAndHandlers: function initializeDataTableAndHandlers() {
    // Initialize debounce timer variable
    var searchDebounceTimer = null; // The clear button of the search input fires "search", not keyup

    callDetailRecords.$globalSearch.on('search', function () {
      if (callDetailRecords.$globalSearch.val() === '') {
        clearTimeout(searchDebounceTimer);
        callDetailRecords.applyFilter('');
      }
    });
    callDetailRecords.$globalSearch.on('keyup', function (e) {
      // Clear previous timer if the user is still typing
      clearTimeout(searchDebounceTimer); // Set a new timer for delayed execution

      searchDebounceTimer = setTimeout(function () {
        // An emptied field is already applied by the "search" event where browsers fire it
        if (callDetailRecords.$globalSearch.val() === '' && callDetailRecords.dataTable.search() === '') {
          return;
        }

        if (e.keyCode === 13 || e.keyCode === 8 || callDetailRecords.$globalSearch.val().length === 0) {
          // Only pass the search keyword, dates are handled separately
          var text = callDetailRecords.$globalSearch.val();
          callDetailRecords.applyFilter(text);
        }
      }, 500); // 500ms delay before executing the search
    }); // Build columns dynamically based on ACL permissions
    // WHY: Volt template conditionally renders delete column header based on isAllowed('save')
    // 'save' is a virtual permission that includes delete capability in ModuleUsersUI
    // If columns config doesn't match <thead> count, DataTables throws 'style' undefined error

    var canDelete = typeof ACLHelper !== 'undefined' && ACLHelper.isAllowed('save');
    var columns = [{
      data: null,
      orderable: false
    }, // 0: expand icon column
    {
      data: 0,
      render: $.fn.dataTable.render.text()
    }, // 1: date (array index 0)
    {
      data: 1,
      render: $.fn.dataTable.render.text()
    }, // 2: src_num (array index 1)
    {
      data: 2,
      render: $.fn.dataTable.render.text()
    }, // 3: dst_num (array index 2)
    {
      data: 3,
      render: $.fn.dataTable.render.text()
    } // 4: duration (array index 3)
    ];

    if (canDelete) {
      columns.push({
        data: null,
        orderable: false
      }); // 5: actions column (logs icon + delete)
    }

    callDetailRecords.$cdrTable.dataTable({
      search: {
        search: callDetailRecords.$globalSearch.val()
      },
      serverSide: true,
      processing: true,
      columns: columns,
      columnDefs: [{
        defaultContent: "-",
        targets: "_all"
      }],
      ajax: {
        url: '/pbxcore/api/v3/cdr',
        type: 'GET',
        // REST API uses GET for list retrieval
        data: function data(d) {
          var params = {};
          var isLinkedIdSearch = false; // 1. Always get dates from date range selector using daterangepicker API

          var dateRangePicker = callDetailRecords.$dateRangeSelector.data('daterangepicker');

          if (dateRangePicker) {
            var startDate = dateRangePicker.startDate;
            var endDate = dateRangePicker.endDate;

            if (startDate && startDate.isValid() && endDate && endDate.isValid()) {
              // Calendar days of the PBX; the server includes the whole last day
              params.dateFrom = startDate.format('YYYY-MM-DD');
              params.dateTo = endDate.format('YYYY-MM-DD');
            }
          } // 2. Process search keyword from search input field


          var searchKeyword = d.search.value || '';

          if (searchKeyword.trim()) {
            var keyword = searchKeyword.trim(); // Parse search prefixes: src:, dst:, did:, linkedid:

            if (keyword.startsWith('src:')) {
              // Search by source number only
              params.src_num = keyword.substring(4).trim();
            } else if (keyword.startsWith('dst:')) {
              // Search by destination number only
              params.dst_num = keyword.substring(4).trim();
            } else if (keyword.startsWith('did:')) {
              // Search by DID only
              params.did = keyword.substring(4).trim();
            } else if (keyword.startsWith('linkedid:')) {
              // Search by linkedid - ignore date range for linkedid search
              params.linkedid = keyword.substring(9).trim();
              isLinkedIdSearch = true; // Remove date params for linkedid search

              delete params.dateFrom;
              delete params.dateTo;
            } else {
              // Full-text search: search in src_num, dst_num, and DID
              // WHY: User expects search without prefix to find number anywhere
              params.search = keyword;
            }
          } // REST API pagination parameters


          params.limit = d.length;
          params.offset = d.start;
          params.sort = 'start'; // Sort by call start time for chronological order

          params.order = 'DESC'; // WHY: WebUI always needs grouped records (by linkedid) for proper display
          // Backend defaults to grouped=true, but explicit is better than implicit

          params.grouped = true;
          return params;
        },
        dataSrc: function dataSrc(json) {
          // API returns PBXApiResult structure:
          // {result: true, data: {records: [...], pagination: {...}}}
          if (json.result && json.data) {
            // Extract records and pagination from nested data object
            var restData = json.data.records || [];
            var pagination = json.data.pagination || {}; // Set DataTables pagination properties

            json.recordsTotal = pagination.total || 0;
            json.recordsFiltered = pagination.total || 0; // Transform REST records to DataTable rows

            return callDetailRecords.transformRestToDataTable(restData);
          }

          return [];
        },
        beforeSend: function beforeSend(xhr) {
          // Add Bearer token for API authentication
          if (typeof TokenManager !== 'undefined' && TokenManager.accessToken) {
            xhr.setRequestHeader('Authorization', "Bearer ".concat(TokenManager.accessToken));
          }
        }
      },
      paging: true,
      //scrollY: $(window).height() - callDetailRecords.$cdrTable.offset().top-150,
      sDom: 'rtip',
      deferRender: true,
      pageLength: callDetailRecords.getPageLength(),
      language: _objectSpread(_objectSpread({}, SemanticLocalization.dataTableLocalisation), {}, {
        emptyTable: callDetailRecords.getEmptyTableMessage(),
        zeroRecords: callDetailRecords.getEmptyTableMessage()
      }),

      /**
       * Constructs the CDR row.
       * @param {HTMLElement} row - The row element.
       * @param {Array} data - The row data.
       */
      createdRow: function createdRow(row, data) {
        if (data.DT_RowClass.indexOf("detailed") >= 0) {
          $('td', row).eq(0).html('<i class="icon caret down"></i>');
        } else {
          $('td', row).eq(0).html('');
        }

        $('td', row).eq(1).html(SecurityUtils.escapeHtml(data[0]));
        $('td', row).eq(2).html(SecurityUtils.escapeHtml(data[1])).addClass('need-update').attr('data-cdr-name', data[6] || '');
        $('td', row).eq(3).html(SecurityUtils.escapeHtml(data[2])).addClass('need-update').attr('data-cdr-name', data[7] || ''); // Duration column (no icons)

        $('td', row).eq(4).html(data[3]).addClass('right aligned'); // Actions column: only render if user has delete permission
        // WHY: Volt template conditionally renders this column based on isAllowed('delete')

        if (!canDelete) {
          return;
        } // Last column: log icon + delete button


        var actionsHtml = ''; // Add log icon if user has access to System Diagnostic
        // WHY: Log icon links to system-diagnostic page which requires specific permissions

        var canViewLogs = typeof ACLHelper !== 'undefined' && ACLHelper.isAllowed('viewSystemDiagnostic');

        if (canViewLogs && data.ids !== '') {
          actionsHtml += "<i data-ids=\"".concat(SecurityUtils.escapeHtml(data.ids), "\" class=\"file alternate outline icon\" style=\"cursor: pointer; margin-right: 8px;\"></i>");
        } // Add delete button
        // WHY: Use two-steps-delete mechanism to prevent accidental deletion
        // First click changes trash icon to close icon, second click deletes
        // WHY: Use data.DT_RowId which contains linkedid for grouped records


        actionsHtml += "<a href=\"#\" class=\"two-steps-delete delete-record popuped\"\n                                   data-record-id=\"".concat(SecurityUtils.escapeHtml(data.DT_RowId), "\"\n                                   data-content=\"").concat(globalTranslate.cdr_DeleteRecord || 'Delete record', "\">\n                                   <i class=\"icon trash red\" style=\"margin: 0;\"></i>\n                                </a>");
        $('td', row).eq(5).html(actionsHtml).addClass('right aligned');
      },

      /**
       * Draw event - fired once the table has completed a draw.
       */
      drawCallback: function drawCallback() {
        ExtensionsAPI.updatePhonesRepresent('need-update');
        callDetailRecords.togglePaginationControls();
      },

      /**
       * Initialization complete callback - fired after first data load
       * WHY: Restore filters AFTER DataTable has loaded initial data from server
       */
      initComplete: function initComplete() {
        // Set flag FIRST to allow state saving during filter restoration
        callDetailRecords.isInitialized = true; // Now restore filters - draw event will correctly save the restored state

        callDetailRecords.restoreFiltersFromState();
      },
      ordering: false
    });
    callDetailRecords.dataTable = callDetailRecords.$cdrTable.DataTable(); // Initialize the Search component AFTER DataTable is created

    callDetailRecords.$searchCDRInput.search({
      minCharacters: 0,
      searchOnFocus: false,
      searchFields: ['title'],
      showNoResults: false,
      source: [{
        title: globalTranslate.cdr_SearchBySourceNumber,
        value: 'src:'
      }, {
        title: globalTranslate.cdr_SearchByDestNumber,
        value: 'dst:'
      }, {
        title: globalTranslate.cdr_SearchByDID,
        value: 'did:'
      }, {
        title: globalTranslate.cdr_SearchByLinkedID,
        value: 'linkedid:'
      }, {
        title: globalTranslate.cdr_SearchByCustomPhrase,
        value: ''
      }],
      onSelect: function onSelect(result, response) {
        callDetailRecords.$globalSearch.val(result.value);
        callDetailRecords.$searchCDRInput.search('hide results');
        return false;
      }
    }); // Start the search when you click on the icon

    $('#search-icon').on('click', function () {
      callDetailRecords.$globalSearch.focus();
      callDetailRecords.$searchCDRInput.search('query');
    }); // Event listener to save the user's page length selection and update the table

    callDetailRecords.$pageLengthSelector.dropdown({
      onChange: function onChange(pageLength) {
        if (pageLength === 'auto') {
          pageLength = callDetailRecords.calculatePageLength();
          localStorage.removeItem('cdrTablePageLength');
        } else {
          localStorage.setItem('cdrTablePageLength', pageLength);
        }

        callDetailRecords.dataTable.page.len(pageLength).draw();
      }
    });
    callDetailRecords.$pageLengthSelector.on('click', function (event) {
      event.stopPropagation(); // Prevent the event from bubbling
    }); // Set the select input value to the saved value if it exists

    var savedPageLength = localStorage.getItem('cdrTablePageLength');

    if (savedPageLength) {
      callDetailRecords.$pageLengthSelector.dropdown('set value', savedPageLength);
    }

    callDetailRecords.dataTable.on('draw', function () {
      callDetailRecords.$globalSearch.closest('div').removeClass('loading'); // Skip saving state during initial load before filters are restored

      if (!callDetailRecords.isInitialized) {
        return;
      } // Save state after every draw (pagination, search, date change)


      callDetailRecords.saveFiltersState();
    }); // Add event listener for clicking on icon with data-ids (open in new window)
    // WHY: Clicking on icon should open System Diagnostic in new window to view verbose logs

    callDetailRecords.$cdrTable.on('click', '[data-ids]', function (e) {
      e.preventDefault();
      e.stopPropagation(); // Prevent row toggle

      var ids = $(e.currentTarget).attr('data-ids');

      if (ids !== undefined && ids !== '') {
        // WHY: Format as query param + hash: ?filter=...#file=...
        // Open in new window to allow viewing logs while keeping CDR table visible
        var url = "".concat(globalRootUrl, "system-diagnostic/index/?filter=").concat(encodeURIComponent(ids), "#file=asterisk%2Fverbose");
        window.open(url, '_blank');
      }
    }); // Add event listener for opening and closing details
    // WHY: Only expand/collapse on first column (caret icon) click, not on action icons

    callDetailRecords.$cdrTable.on('click', 'tr.detailed td:first-child', function (e) {
      var tr = $(e.target).closest('tr');
      var row = callDetailRecords.dataTable.row(tr);

      if (row.child.isShown()) {
        // This row is already open - close it
        row.child.hide();
        tr.removeClass('shown');
      } else {
        // Open this row
        row.child(callDetailRecords.showRecords(row.data())).show();
        tr.addClass('shown');
        row.child().find('.detail-record-row').each(function (index, playerRow) {
          var id = $(playerRow).attr('id');
          return new CDRPlayer(id);
        });
        ExtensionsAPI.updatePhonesRepresent('need-update');
      }
    }); // Handle second click on delete button (after two-steps-delete changes icon to close)
    // WHY: Two-steps-delete mechanism prevents accidental deletion
    // First click: trash → close (by delete-something.js), Second click: execute deletion

    callDetailRecords.$cdrTable.on('click', 'a.delete-record:not(.two-steps-delete)', function (e) {
      e.preventDefault();
      e.stopPropagation(); // Prevent row expansion

      var $button = $(e.currentTarget);
      var recordId = $button.attr('data-record-id');

      if (!recordId) {
        return;
      } // Add loading state


      $button.addClass('disabled loading'); // Always delete with recordings and linked records

      callDetailRecords.deleteRecord(recordId, $button);
    });
  },

  /**
   * Restore filters from saved state after DataTable initialization
   * WHY: Must be called after DataTable is created to restore search and page
   */
  restoreFiltersFromState: function restoreFiltersFromState() {
    var savedState = callDetailRecords.loadFiltersState();

    if (!savedState) {
      return;
    } // Restore search text to input field


    if (savedState.searchText) {
      callDetailRecords.$globalSearch.val(savedState.searchText); // Apply search to DataTable

      callDetailRecords.dataTable.search(savedState.searchText);
    } // Restore page number with delay
    // WHY: DataTable ignores page() during initComplete, need setTimeout to allow initialization to fully complete


    if (savedState.currentPage) {
      setTimeout(function () {
        callDetailRecords.dataTable.page(savedState.currentPage).draw(false);
      }, 100);
    } else if (savedState.searchText) {
      // If only search text exists, still need to draw
      callDetailRecords.dataTable.draw();
    }
  },

  /**
   * Delete CDR record via REST API
   * WHY: Deletes by linkedid - automatically removes entire conversation with all linked records
   * @param {string} recordId - CDR linkedid (like "mikopbx-1760784793.4627")
   * @param {jQuery} $button - Button element to update state
   */
  deleteRecord: function deleteRecord(recordId, $button) {
    // Always delete with recording files
    // WHY: linkedid automatically deletes all linked records (no deleteLinked parameter needed)
    CdrAPI.deleteRecord(recordId, {
      deleteRecording: true
    }, function (response) {
      $button.removeClass('loading disabled');

      if (response && response.result === true) {
        // Silently reload the DataTable to reflect changes
        // WHY: Visual feedback (disappearing row) is enough, no need for success toast
        callDetailRecords.dataTable.ajax.reload(null, false);
      } else {
        var _response$messages, _response$messages$er;

        // Show error message only on failure
        var errorMsg = (response === null || response === void 0 ? void 0 : (_response$messages = response.messages) === null || _response$messages === void 0 ? void 0 : (_response$messages$er = _response$messages.error) === null || _response$messages$er === void 0 ? void 0 : _response$messages$er[0]) || globalTranslate.cdr_DeleteFailed || 'Failed to delete record';
        UserMessage.showError(errorMsg);
      }
    });
  },

  /**
   * Toggles the pagination controls visibility based on data size
   */
  togglePaginationControls: function togglePaginationControls() {
    var info = callDetailRecords.dataTable.page.info();

    if (info.pages <= 1) {
      $(callDetailRecords.dataTable.table().container()).find('.dataTables_paginate').hide();
    } else {
      $(callDetailRecords.dataTable.table().container()).find('.dataTables_paginate').show();
    }
  },

  /**
   * Fetches CDR metadata (date range) using CdrAPI
   * WHY: Lightweight request returns only metadata (dates), not full CDR records
   * Avoids double request on page load
   */
  fetchLatestCDRDate: function fetchLatestCDRDate() {
    // Check for saved state first
    var savedState = callDetailRecords.loadFiltersState();
    CdrAPI.getMetadata({
      limit: 100
    }, function (data) {
      if (data && data._meta) {
        PbxDateTime.setServerMeta(data._meta);
      }

      if (data && data.hasRecords) {
        var today = PbxDateTime.serverNowMoment();
        callDetailRecords.datePresets = callDetailRecords.buildDatePresets(today);

        var _callDetailRecords$ge = callDetailRecords.getInitialPeriod(savedState, data, today),
            _callDetailRecords$ge2 = _slicedToArray(_callDetailRecords$ge, 2),
            startDate = _callDetailRecords$ge2[0],
            endDate = _callDetailRecords$ge2[1];

        callDetailRecords.hasCDRRecords = true;
        callDetailRecords.initializeDateRangeSelector(startDate, endDate, today); // Initialize DataTable only if we have records
        // WHY: DataTable needs date range to be set first

        callDetailRecords.initializeDataTableAndHandlers();
      } else {
        // No records in database at all or API error
        callDetailRecords.hasCDRRecords = false;
        callDetailRecords.showEmptyDatabasePlaceholder(); // Don't initialize DataTable at all - just show placeholder
      }
    });
  },

  /**
   * Gets a styled empty table message
   * @returns {string} HTML message for empty table
   */
  getEmptyTableMessage: function getEmptyTableMessage() {
    // If database is empty, we don't show this message in table
    if (!callDetailRecords.hasCDRRecords) {
      return '';
    } // Show filtered empty state message


    return "\n        <div class=\"ui placeholder segment\">\n            <div class=\"ui icon header\">\n                <i class=\"search icon\"></i>\n                ".concat(globalTranslate.cdr_FilteredEmptyTitle, "\n            </div>\n            <div class=\"inline\">\n                <div class=\"ui text\">\n                    ").concat(globalTranslate.cdr_FilteredEmptyDescription, "\n                </div>\n            </div>\n        </div>");
  },

  /**
   * Shows the empty database placeholder and hides the table
   */
  showEmptyDatabasePlaceholder: function showEmptyDatabasePlaceholder() {
    // Hide the table itself (DataTable won't be initialized)
    callDetailRecords.$cdrTable.hide(); // Hide search and date controls

    $('#date-range-selector').closest('.ui.row').hide(); // Show placeholder

    callDetailRecords.$emptyDatabasePlaceholder.show();
  },

  /**
   * Transform REST API grouped records to DataTable row format
   * @param {Array} restData - Array of grouped CDR records from REST API
   * @returns {Array} Array of DataTable rows
   */
  transformRestToDataTable: function transformRestToDataTable(restData) {
    return restData.map(function (group) {
      // Calculate timing display
      var billsec = group.totalBillsec || 0;
      var timeFormat = billsec < 3600 ? 'mm:ss' : 'HH:mm:ss';
      var timing = billsec > 0 ? moment.utc(billsec * 1000).format(timeFormat) : ''; // Format start date

      var formattedDate = moment(group.start).format('DD-MM-YYYY HH:mm:ss'); // Extract recording records - filter only records with actual recording files

      var recordings = (group.records || []).filter(function (r) {
        return r.recordingfile && r.recordingfile.length > 0;
      }).map(function (r) {
        return {
          id: r.id,
          src_num: r.src_num,
          src_name: r.src_name || '',
          dst_num: r.dst_num,
          dst_name: r.dst_name || '',
          recordingfile: r.recordingfile,
          playback_url: r.playback_url,
          // Token-based URL for playback
          download_url: r.download_url // Token-based URL for download

        };
      }); // Determine CSS class

      var hasRecordings = recordings.length > 0;
      var isAnswered = group.disposition === 'ANSWERED';
      var dtRowClass = hasRecordings ? 'detailed' : 'ui';
      var negativeClass = isAnswered ? '' : ' negative'; // Collect unique verbose call IDs

      var ids = _toConsumableArray(new Set((group.records || []).map(function (r) {
        return r.verbose_call_id;
      }).filter(function (id) {
        return id && id.length > 0;
      }))).join('&'); // Return DataTable row format
      // DataTables needs both array indices AND special properties


      var row = [formattedDate, // 0: date
      group.src_num, // 1: source number
      group.dst_num || group.did, // 2: destination number or DID
      timing, // 3: duration
      recordings, // 4: recording records array
      group.disposition, // 5: disposition
      group.src_name || '', // 6: source caller name from CDR
      group.dst_name || '' // 7: destination caller name from CDR
      ]; // Add DataTables special properties

      row.DT_RowId = group.linkedid;
      row.DT_RowClass = dtRowClass + negativeClass;
      row.ids = ids; // Store raw IDs without encoding - encoding will be applied when building URL

      return row;
    });
  },

  /**
   * Shows a set of call records when a row is clicked.
   * @param {Array} data - The row data.
   * @returns {string} The HTML representation of the call records.
   */
  showRecords: function showRecords(data) {
    var htmlPlayer = '<table class="ui very basic table cdr-player"><tbody>';
    data[4].forEach(function (record, i) {
      if (i > 0) {
        htmlPlayer += '<td><tr></tr></td>';
        htmlPlayer += '<td><tr></tr></td>';
      }

      if (record.recordingfile === undefined || record.recordingfile === null || record.recordingfile.length === 0) {
        htmlPlayer += "\n\n<tr class=\"detail-record-row disabled\" id=\"".concat(record.id, "\">\n   \t<td class=\"one wide\"></td>\n   \t<td class=\"one wide right aligned\">\n   \t\t<i class=\"ui icon play\"></i>\n\t   \t<audio preload=\"metadata\" id=\"audio-player-").concat(record.id, "\" src=\"\"></audio>\n\t</td>\n    <td class=\"five wide\">\n    \t<div class=\"ui range cdr-player\" data-value=\"").concat(record.id, "\"></div>\n    </td>\n    <td class=\"one wide\"><span class=\"cdr-duration\"></span></td>\n    <td class=\"one wide\">\n    \t<i class=\"ui icon download\" data-value=\"\"></i>\n    </td>\n    <td class=\"right aligned\"><span class=\"need-update\" data-cdr-name=\"").concat(SecurityUtils.escapeHtml(record.src_name || ''), "\">").concat(SecurityUtils.escapeHtml(record.src_num), "</span></td>\n    <td class=\"one wide center aligned\"><i class=\"icon exchange\"></i></td>\n   \t<td class=\"left aligned\"><span class=\"need-update\" data-cdr-name=\"").concat(SecurityUtils.escapeHtml(record.dst_name || ''), "\">").concat(SecurityUtils.escapeHtml(record.dst_num), "</span></td>\n</tr>");
      } else {
        // Use token-based URLs instead of direct file paths
        // WHY: Security - hides actual file paths from user
        // Two separate endpoints: :playback (inline) and :download (file)
        var playbackUrl = record.playback_url || '';
        var downloadUrl = record.download_url || '';
        htmlPlayer += "\n\n<tr class=\"detail-record-row\" id=\"".concat(record.id, "\">\n   \t<td class=\"one wide\"></td>\n   \t<td class=\"one wide right aligned\">\n   \t\t<i class=\"ui icon play\"></i>\n\t   \t<audio preload=\"metadata\" id=\"audio-player-").concat(record.id, "\" src=\"").concat(playbackUrl, "\"></audio>\n\t</td>\n    <td class=\"five wide\">\n    \t<div class=\"ui range cdr-player\" data-value=\"").concat(record.id, "\"></div>\n    </td>\n    <td class=\"one wide\"><span class=\"cdr-duration\"></span></td>\n    <td class=\"one wide\">\n    \t<div class=\"ui compact icon top left pointing dropdown download-format-dropdown\" data-download-url=\"").concat(downloadUrl, "\">\n    \t\t<i class=\"download icon\"></i>\n    \t\t<div class=\"menu\">\n    \t\t\t<div class=\"item\" data-format=\"webm\">WebM (Opus)</div>\n    \t\t\t<div class=\"item\" data-format=\"mp3\">MP3</div>\n    \t\t\t<div class=\"item\" data-format=\"wav\">WAV</div>\n    \t\t\t<div class=\"item\" data-format=\"ogg\">OGG (Opus)</div>\n    \t\t</div>\n    \t</div>\n    </td>\n    <td class=\"right aligned\"><span class=\"need-update\" data-cdr-name=\"").concat(SecurityUtils.escapeHtml(record.src_name || ''), "\">").concat(SecurityUtils.escapeHtml(record.src_num), "</span></td>\n    <td class=\"one wide center aligned\"><i class=\"icon exchange\"></i></td>\n   \t<td class=\"left aligned\"><span class=\"need-update\" data-cdr-name=\"").concat(SecurityUtils.escapeHtml(record.dst_name || ''), "\">").concat(SecurityUtils.escapeHtml(record.dst_num), "</span></td>\n</tr>");
      }
    });
    htmlPlayer += '</tbody></table>';
    return htmlPlayer;
  },

  /**
   * Gets the page length for DataTable, considering user's saved preference
   * @returns {number}
   */
  getPageLength: function getPageLength() {
    // Get the user's saved value or use the automatically calculated value if none exists
    var savedPageLength = localStorage.getItem('cdrTablePageLength');
    return savedPageLength ? parseInt(savedPageLength, 10) : callDetailRecords.calculatePageLength();
  },

  /**
   * Calculates the number of rows that can fit on a page based on the current window height.
   * Dynamically measures the actual overhead from DOM elements instead of using a hardcoded estimate.
   * @returns {number}
   */
  calculatePageLength: function calculatePageLength() {
    // Measure actual row height from rendered row, fallback to compact table default (~36px)
    var rowHeight = callDetailRecords.$cdrTable.find('tbody > tr').first().outerHeight() || 36; // Calculate overhead dynamically from the table's position in the page

    var windowHeight = window.innerHeight;
    var overhead = 400; // safe fallback

    var tableEl = callDetailRecords.$cdrTable.get(0);

    if (tableEl) {
      var thead = callDetailRecords.$cdrTable.find('thead');
      var theadHeight = thead.length ? thead.outerHeight() : 38;
      var tableTop = tableEl.getBoundingClientRect().top; // Space below: pagination(50) + info bar(30) + segment padding(14) + version footer(35) + margins(10)

      var bottomReserve = 139;
      overhead = tableTop + theadHeight + bottomReserve;
    }

    return Math.max(Math.floor((windowHeight - overhead) / rowHeight), 5);
  },

  /**
   * Builds the preset periods of the date picker.
   * @param {moment.Moment} today - Current PBX time (wall clock)
   * @returns {Object<string, {label: string, range: moment.Moment[]}>}
   */
  buildDatePresets: function buildDatePresets(today) {
    var day = function day() {
      return today.clone();
    };

    return {
      today: {
        label: globalTranslate.cal_Today,
        range: [day(), day()]
      },
      yesterday: {
        label: globalTranslate.cal_Yesterday,
        range: [day().subtract(1, 'days'), day().subtract(1, 'days')]
      },
      lastWeek: {
        label: globalTranslate.cal_LastWeek,
        range: [day().subtract(6, 'days'), day()]
      },
      last30Days: {
        label: globalTranslate.cal_Last30Days,
        range: [day().subtract(29, 'days'), day()]
      },
      thisMonth: {
        label: globalTranslate.cal_ThisMonth,
        range: [day().startOf('month'), day().endOf('month')]
      },
      lastMonth: {
        label: globalTranslate.cal_LastMonth,
        range: [day().subtract(1, 'month').startOf('month'), day().subtract(1, 'month').endOf('month')]
      }
    };
  },

  /**
   * Chooses the period shown on load: the saved preset recalculated for today, the saved dates,
   * or the dates of the last records (also when they were the saved source, so that new calls
   * show up). Both ends are limited to the PBX today
   * WHY: the picker limits only the end, and a start in the future gives an empty list
   * that the saved state would keep after every reload
   * @param {Object|null} savedState - Filter state from sessionStorage
   * @param {Object} metadata - getMetadata response data
   * @param {moment.Moment} today - Current PBX time (wall clock)
   * @returns {moment.Moment[]} Start and end dates
   */
  getInitialPeriod: function getInitialPeriod(savedState, metadata, today) {
    var lastDay = today.clone().endOf('day');

    var limit = function limit(range) {
      return range.map(function (date) {
        return moment.min(date.clone(), lastDay);
      });
    };

    var candidates = [];
    callDetailRecords.activePresetKey = null;
    var preset = savedState && callDetailRecords.datePresets[savedState.presetKey];

    if (preset) {
      candidates.push({
        range: preset.range,
        presetKey: savedState.presetKey
      });
    } else if (savedState && savedState.presetKey !== callDetailRecords.RECENT_PERIOD_KEY && savedState.dateFrom && savedState.dateTo) {
      candidates.push({
        range: [moment(savedState.dateFrom, 'YYYY-MM-DD', true), moment(savedState.dateTo, 'YYYY-MM-DD', true)],
        presetKey: null
      });
    }

    candidates.push({
      range: [moment(metadata.earliestDate), moment(metadata.latestDate)],
      presetKey: callDetailRecords.RECENT_PERIOD_KEY
    });

    for (var _i2 = 0, _candidates = candidates; _i2 < _candidates.length; _i2++) {
      var candidate = _candidates[_i2];

      var _candidate$range = _slicedToArray(candidate.range, 2),
          start = _candidate$range[0],
          end = _candidate$range[1];

      if (start.isValid() && end.isValid() && !start.isAfter(end, 'day')) {
        callDetailRecords.activePresetKey = candidate.presetKey;
        return limit(candidate.range);
      }
    }

    return [today.clone(), today.clone()];
  },

  /**
   * Initializes the date range selector.
   * @param {moment.Moment} startDate - First day of the shown period
   * @param {moment.Moment} endDate - Last day of the shown period
   * @param {moment.Moment} today - Current PBX time (wall clock): presets and the latest selectable day
   */
  initializeDateRangeSelector: function initializeDateRangeSelector(startDate, endDate, today) {
    var options = {};
    options.ranges = {};
    Object.values(callDetailRecords.datePresets).forEach(function (preset) {
      options.ranges[preset.label] = preset.range.map(function (date) {
        return date.clone();
      });
    });
    options.alwaysShowCalendars = true;
    options.autoUpdateInput = true;
    options.linkedCalendars = true;
    options.maxDate = today.clone().endOf('day');
    options.locale = {
      format: 'DD/MM/YYYY',
      separator: ' - ',
      applyLabel: globalTranslate.cal_ApplyBtn,
      cancelLabel: globalTranslate.cal_CancelBtn,
      fromLabel: globalTranslate.cal_from,
      toLabel: globalTranslate.cal_to,
      customRangeLabel: globalTranslate.cal_CustomPeriod,
      daysOfWeek: SemanticLocalization.calendarText.days,
      monthNames: SemanticLocalization.calendarText.months,
      firstDay: 1
    };
    options.startDate = startDate.clone().startOf('day');
    options.endDate = endDate.clone().endOf('day');
    callDetailRecords.$dateRangeSelector.daterangepicker(options, callDetailRecords.cbDateRangeSelectorOnSelect); // Note: Don't call applyFilter here - DataTable is not initialized yet
    // DataTable will load data automatically after initialization
  },

  /**
   * Handles the date range selector select event.
   * @param {moment.Moment} start - The start date.
   * @param {moment.Moment} end - The end date.
   * @param {string} label - The label.
   */
  cbDateRangeSelectorOnSelect: function cbDateRangeSelectorOnSelect(start, end, label) {
    callDetailRecords.activePresetKey = Object.keys(callDetailRecords.datePresets).find(function (key) {
      return callDetailRecords.datePresets[key].label === label;
    }) || null; // Only pass search keyword, dates are read directly from date range selector

    callDetailRecords.applyFilter(callDetailRecords.$globalSearch.val()); // State will be saved automatically in draw event after filter is applied
  },

  /**
   * Applies the filter to the data table.
   * @param {string} text - The filter text.
   */
  applyFilter: function applyFilter(text) {
    callDetailRecords.dataTable.search(text).draw();
    callDetailRecords.$globalSearch.closest('div').addClass('loading');
  }
};
/**
 *  Initialize CDR table on document ready
 */

$(document).ready(function () {
  callDetailRecords.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9DYWxsRGV0YWlsUmVjb3Jkcy9jYWxsLWRldGFpbC1yZWNvcmRzLWluZGV4LmpzIl0sIm5hbWVzIjpbImNhbGxEZXRhaWxSZWNvcmRzIiwiJGNkclRhYmxlIiwiJGdsb2JhbFNlYXJjaCIsIiRkYXRlUmFuZ2VTZWxlY3RvciIsIiRzZWFyY2hDRFJJbnB1dCIsIiRwYWdlTGVuZ3RoU2VsZWN0b3IiLCJkYXRhVGFibGUiLCJwbGF5ZXJzIiwiaGFzQ0RSUmVjb3JkcyIsIiRlbXB0eURhdGFiYXNlUGxhY2Vob2xkZXIiLCJTVE9SQUdFX0tFWSIsImlzSW5pdGlhbGl6ZWQiLCJkYXRlUHJlc2V0cyIsImFjdGl2ZVByZXNldEtleSIsIlJFQ0VOVF9QRVJJT0RfS0VZIiwiaW5pdGlhbGl6ZSIsIiQiLCJmZXRjaExhdGVzdENEUkRhdGUiLCJzYXZlRmlsdGVyc1N0YXRlIiwic2Vzc2lvblN0b3JhZ2UiLCJjb25zb2xlIiwid2FybiIsInN0YXRlIiwiZGF0ZUZyb20iLCJkYXRlVG8iLCJwcmVzZXRLZXkiLCJzZWFyY2hUZXh0IiwiY3VycmVudFBhZ2UiLCJkYXRlUmFuZ2VQaWNrZXIiLCJkYXRhIiwic3RhcnREYXRlIiwiZW5kRGF0ZSIsImZvcm1hdCIsInZhbCIsInBhZ2UiLCJwYWdlSW5mbyIsImluZm8iLCJzZXRJdGVtIiwiSlNPTiIsInN0cmluZ2lmeSIsImVycm9yIiwibG9hZEZpbHRlcnNTdGF0ZSIsInJhd0RhdGEiLCJnZXRJdGVtIiwicGFyc2UiLCJjbGVhckZpbHRlcnNTdGF0ZSIsInJlbW92ZUl0ZW0iLCJpbml0aWFsaXplRGF0YVRhYmxlQW5kSGFuZGxlcnMiLCJzZWFyY2hEZWJvdW5jZVRpbWVyIiwib24iLCJjbGVhclRpbWVvdXQiLCJhcHBseUZpbHRlciIsImUiLCJzZXRUaW1lb3V0Iiwic2VhcmNoIiwia2V5Q29kZSIsImxlbmd0aCIsInRleHQiLCJjYW5EZWxldGUiLCJBQ0xIZWxwZXIiLCJpc0FsbG93ZWQiLCJjb2x1bW5zIiwib3JkZXJhYmxlIiwicmVuZGVyIiwiZm4iLCJwdXNoIiwic2VydmVyU2lkZSIsInByb2Nlc3NpbmciLCJjb2x1bW5EZWZzIiwiZGVmYXVsdENvbnRlbnQiLCJ0YXJnZXRzIiwiYWpheCIsInVybCIsInR5cGUiLCJkIiwicGFyYW1zIiwiaXNMaW5rZWRJZFNlYXJjaCIsImlzVmFsaWQiLCJzZWFyY2hLZXl3b3JkIiwidmFsdWUiLCJ0cmltIiwia2V5d29yZCIsInN0YXJ0c1dpdGgiLCJzcmNfbnVtIiwic3Vic3RyaW5nIiwiZHN0X251bSIsImRpZCIsImxpbmtlZGlkIiwibGltaXQiLCJvZmZzZXQiLCJzdGFydCIsInNvcnQiLCJvcmRlciIsImdyb3VwZWQiLCJkYXRhU3JjIiwianNvbiIsInJlc3VsdCIsInJlc3REYXRhIiwicmVjb3JkcyIsInBhZ2luYXRpb24iLCJyZWNvcmRzVG90YWwiLCJ0b3RhbCIsInJlY29yZHNGaWx0ZXJlZCIsInRyYW5zZm9ybVJlc3RUb0RhdGFUYWJsZSIsImJlZm9yZVNlbmQiLCJ4aHIiLCJUb2tlbk1hbmFnZXIiLCJhY2Nlc3NUb2tlbiIsInNldFJlcXVlc3RIZWFkZXIiLCJwYWdpbmciLCJzRG9tIiwiZGVmZXJSZW5kZXIiLCJwYWdlTGVuZ3RoIiwiZ2V0UGFnZUxlbmd0aCIsImxhbmd1YWdlIiwiU2VtYW50aWNMb2NhbGl6YXRpb24iLCJkYXRhVGFibGVMb2NhbGlzYXRpb24iLCJlbXB0eVRhYmxlIiwiZ2V0RW1wdHlUYWJsZU1lc3NhZ2UiLCJ6ZXJvUmVjb3JkcyIsImNyZWF0ZWRSb3ciLCJyb3ciLCJEVF9Sb3dDbGFzcyIsImluZGV4T2YiLCJlcSIsImh0bWwiLCJTZWN1cml0eVV0aWxzIiwiZXNjYXBlSHRtbCIsImFkZENsYXNzIiwiYXR0ciIsImFjdGlvbnNIdG1sIiwiY2FuVmlld0xvZ3MiLCJpZHMiLCJEVF9Sb3dJZCIsImdsb2JhbFRyYW5zbGF0ZSIsImNkcl9EZWxldGVSZWNvcmQiLCJkcmF3Q2FsbGJhY2siLCJFeHRlbnNpb25zQVBJIiwidXBkYXRlUGhvbmVzUmVwcmVzZW50IiwidG9nZ2xlUGFnaW5hdGlvbkNvbnRyb2xzIiwiaW5pdENvbXBsZXRlIiwicmVzdG9yZUZpbHRlcnNGcm9tU3RhdGUiLCJvcmRlcmluZyIsIkRhdGFUYWJsZSIsIm1pbkNoYXJhY3RlcnMiLCJzZWFyY2hPbkZvY3VzIiwic2VhcmNoRmllbGRzIiwic2hvd05vUmVzdWx0cyIsInNvdXJjZSIsInRpdGxlIiwiY2RyX1NlYXJjaEJ5U291cmNlTnVtYmVyIiwiY2RyX1NlYXJjaEJ5RGVzdE51bWJlciIsImNkcl9TZWFyY2hCeURJRCIsImNkcl9TZWFyY2hCeUxpbmtlZElEIiwiY2RyX1NlYXJjaEJ5Q3VzdG9tUGhyYXNlIiwib25TZWxlY3QiLCJyZXNwb25zZSIsImZvY3VzIiwiZHJvcGRvd24iLCJvbkNoYW5nZSIsImNhbGN1bGF0ZVBhZ2VMZW5ndGgiLCJsb2NhbFN0b3JhZ2UiLCJsZW4iLCJkcmF3IiwiZXZlbnQiLCJzdG9wUHJvcGFnYXRpb24iLCJzYXZlZFBhZ2VMZW5ndGgiLCJjbG9zZXN0IiwicmVtb3ZlQ2xhc3MiLCJwcmV2ZW50RGVmYXVsdCIsImN1cnJlbnRUYXJnZXQiLCJ1bmRlZmluZWQiLCJnbG9iYWxSb290VXJsIiwiZW5jb2RlVVJJQ29tcG9uZW50Iiwid2luZG93Iiwib3BlbiIsInRyIiwidGFyZ2V0IiwiY2hpbGQiLCJpc1Nob3duIiwiaGlkZSIsInNob3dSZWNvcmRzIiwic2hvdyIsImZpbmQiLCJlYWNoIiwiaW5kZXgiLCJwbGF5ZXJSb3ciLCJpZCIsIkNEUlBsYXllciIsIiRidXR0b24iLCJyZWNvcmRJZCIsImRlbGV0ZVJlY29yZCIsInNhdmVkU3RhdGUiLCJDZHJBUEkiLCJkZWxldGVSZWNvcmRpbmciLCJyZWxvYWQiLCJlcnJvck1zZyIsIm1lc3NhZ2VzIiwiY2RyX0RlbGV0ZUZhaWxlZCIsIlVzZXJNZXNzYWdlIiwic2hvd0Vycm9yIiwicGFnZXMiLCJ0YWJsZSIsImNvbnRhaW5lciIsImdldE1ldGFkYXRhIiwiX21ldGEiLCJQYnhEYXRlVGltZSIsInNldFNlcnZlck1ldGEiLCJoYXNSZWNvcmRzIiwidG9kYXkiLCJzZXJ2ZXJOb3dNb21lbnQiLCJidWlsZERhdGVQcmVzZXRzIiwiZ2V0SW5pdGlhbFBlcmlvZCIsImluaXRpYWxpemVEYXRlUmFuZ2VTZWxlY3RvciIsInNob3dFbXB0eURhdGFiYXNlUGxhY2Vob2xkZXIiLCJjZHJfRmlsdGVyZWRFbXB0eVRpdGxlIiwiY2RyX0ZpbHRlcmVkRW1wdHlEZXNjcmlwdGlvbiIsIm1hcCIsImdyb3VwIiwiYmlsbHNlYyIsInRvdGFsQmlsbHNlYyIsInRpbWVGb3JtYXQiLCJ0aW1pbmciLCJtb21lbnQiLCJ1dGMiLCJmb3JtYXR0ZWREYXRlIiwicmVjb3JkaW5ncyIsImZpbHRlciIsInIiLCJyZWNvcmRpbmdmaWxlIiwic3JjX25hbWUiLCJkc3RfbmFtZSIsInBsYXliYWNrX3VybCIsImRvd25sb2FkX3VybCIsImhhc1JlY29yZGluZ3MiLCJpc0Fuc3dlcmVkIiwiZGlzcG9zaXRpb24iLCJkdFJvd0NsYXNzIiwibmVnYXRpdmVDbGFzcyIsIlNldCIsInZlcmJvc2VfY2FsbF9pZCIsImpvaW4iLCJodG1sUGxheWVyIiwiZm9yRWFjaCIsInJlY29yZCIsImkiLCJwbGF5YmFja1VybCIsImRvd25sb2FkVXJsIiwicGFyc2VJbnQiLCJyb3dIZWlnaHQiLCJmaXJzdCIsIm91dGVySGVpZ2h0Iiwid2luZG93SGVpZ2h0IiwiaW5uZXJIZWlnaHQiLCJvdmVyaGVhZCIsInRhYmxlRWwiLCJnZXQiLCJ0aGVhZCIsInRoZWFkSGVpZ2h0IiwidGFibGVUb3AiLCJnZXRCb3VuZGluZ0NsaWVudFJlY3QiLCJ0b3AiLCJib3R0b21SZXNlcnZlIiwiTWF0aCIsIm1heCIsImZsb29yIiwiZGF5IiwiY2xvbmUiLCJsYWJlbCIsImNhbF9Ub2RheSIsInJhbmdlIiwieWVzdGVyZGF5IiwiY2FsX1llc3RlcmRheSIsInN1YnRyYWN0IiwibGFzdFdlZWsiLCJjYWxfTGFzdFdlZWsiLCJsYXN0MzBEYXlzIiwiY2FsX0xhc3QzMERheXMiLCJ0aGlzTW9udGgiLCJjYWxfVGhpc01vbnRoIiwic3RhcnRPZiIsImVuZE9mIiwibGFzdE1vbnRoIiwiY2FsX0xhc3RNb250aCIsIm1ldGFkYXRhIiwibGFzdERheSIsImRhdGUiLCJtaW4iLCJjYW5kaWRhdGVzIiwicHJlc2V0IiwiZWFybGllc3REYXRlIiwibGF0ZXN0RGF0ZSIsImNhbmRpZGF0ZSIsImVuZCIsImlzQWZ0ZXIiLCJvcHRpb25zIiwicmFuZ2VzIiwiT2JqZWN0IiwidmFsdWVzIiwiYWx3YXlzU2hvd0NhbGVuZGFycyIsImF1dG9VcGRhdGVJbnB1dCIsImxpbmtlZENhbGVuZGFycyIsIm1heERhdGUiLCJsb2NhbGUiLCJzZXBhcmF0b3IiLCJhcHBseUxhYmVsIiwiY2FsX0FwcGx5QnRuIiwiY2FuY2VsTGFiZWwiLCJjYWxfQ2FuY2VsQnRuIiwiZnJvbUxhYmVsIiwiY2FsX2Zyb20iLCJ0b0xhYmVsIiwiY2FsX3RvIiwiY3VzdG9tUmFuZ2VMYWJlbCIsImNhbF9DdXN0b21QZXJpb2QiLCJkYXlzT2ZXZWVrIiwiY2FsZW5kYXJUZXh0IiwiZGF5cyIsIm1vbnRoTmFtZXMiLCJtb250aHMiLCJmaXJzdERheSIsImRhdGVyYW5nZXBpY2tlciIsImNiRGF0ZVJhbmdlU2VsZWN0b3JPblNlbGVjdCIsImtleXMiLCJrZXkiLCJkb2N1bWVudCIsInJlYWR5Il0sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0EsSUFBTUEsaUJBQWlCLEdBQUc7QUFDdEI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSxTQUFTLEVBQUUsSUFOVzs7QUFRdEI7QUFDSjtBQUNBO0FBQ0E7QUFDSUMsRUFBQUEsYUFBYSxFQUFFLElBWk87O0FBY3RCO0FBQ0o7QUFDQTtBQUNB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LGlCQUFpQixDQUFDZSxVQUFsQjtBQUNILENBRkQiLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyMyBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgZ2xvYmFsUm9vdFVybCwgU2VtYW50aWNMb2NhbGl6YXRpb24sIEV4dGVuc2lvbnNBUEksIG1vbWVudCwgZ2xvYmFsVHJhbnNsYXRlLCBDRFJQbGF5ZXIsIENkckFQSSwgVXNlck1lc3NhZ2UsIEFDTEhlbHBlciwgU2VjdXJpdHlVdGlscywgUGJ4RGF0ZVRpbWUgKi9cblxuLyoqXG4gKiBjYWxsRGV0YWlsUmVjb3JkcyBtb2R1bGUuXG4gKiBAbW9kdWxlIGNhbGxEZXRhaWxSZWNvcmRzXG4gKi9cbmNvbnN0IGNhbGxEZXRhaWxSZWNvcmRzID0ge1xuICAgIC8qKlxuICAgICAqIFRoZSBjYWxsIGRldGFpbCByZWNvcmRzIHRhYmxlIGVsZW1lbnQuXG4gICAgICogUmVzb2x2ZWQgaW4gaW5pdGlhbGl6ZSgpIOKAlCBtdXN0IG5vdCBjYWxsICQoKSBhdCBtb2R1bGUtbG9hZCB0aW1lLlxuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGNkclRhYmxlOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogVGhlIGdsb2JhbCBzZWFyY2ggaW5wdXQgZWxlbWVudC5cbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRnbG9iYWxTZWFyY2g6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBUaGUgZGF0ZSByYW5nZSBzZWxlY3RvciBlbGVtZW50LlxuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGRhdGVSYW5nZVNlbGVjdG9yOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogVGhlIHNlYXJjaCBDRFIgaW5wdXQgZWxlbWVudC5cbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRzZWFyY2hDRFJJbnB1dDogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIFRoZSBwYWdlIGxlbmd0aCBzZWxlY3Rvci5cbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRwYWdlTGVuZ3RoU2VsZWN0b3I6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBUaGUgZGF0YSB0YWJsZSBvYmplY3QuXG4gICAgICogQHR5cGUge09iamVjdH1cbiAgICAgKi9cbiAgICBkYXRhVGFibGU6IHt9LFxuXG4gICAgLyoqXG4gICAgICogQW4gYXJyYXkgb2YgcGxheWVycy5cbiAgICAgKiBAdHlwZSB7QXJyYXl9XG4gICAgICovXG4gICAgcGxheWVyczogW10sXG5cbiAgICAvKipcbiAgICAgKiBGbGFnIGluZGljYXRpbmcgaWYgQ0RSIGRhdGFiYXNlIGhhcyBhbnkgcmVjb3Jkc1xuICAgICAqIEB0eXBlIHtib29sZWFufVxuICAgICAqL1xuICAgIGhhc0NEUlJlY29yZHM6IHRydWUsXG5cbiAgICAvKipcbiAgICAgKiBUaGUgZW1wdHkgZGF0YWJhc2UgcGxhY2Vob2xkZXIgZWxlbWVudFxuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGVtcHR5RGF0YWJhc2VQbGFjZWhvbGRlcjogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIFN0b3JhZ2Uga2V5IGZvciBmaWx0ZXIgc3RhdGUgaW4gc2Vzc2lvblN0b3JhZ2VcbiAgICAgKiBAdHlwZSB7c3RyaW5nfVxuICAgICAqL1xuICAgIFNUT1JBR0VfS0VZOiAnY2RyX2ZpbHRlcnNfc3RhdGUnLFxuXG4gICAgLyoqXG4gICAgICogRmxhZyB0byB0cmFjayBpZiBEYXRhVGFibGUgaGFzIGNvbXBsZXRlZCBpbml0aWFsaXphdGlvblxuICAgICAqIFdIWTogUHJldmVudHMgc2F2aW5nIHN0YXRlIGR1cmluZyBpbml0aWFsIGxvYWQgYmVmb3JlIGZpbHRlcnMgYXJlIHJlc3RvcmVkXG4gICAgICogQHR5cGUge2Jvb2xlYW59XG4gICAgICovXG4gICAgaXNJbml0aWFsaXplZDogZmFsc2UsXG5cbiAgICAvKipcbiAgICAgKiBQcmVzZXQgcGVyaW9kcyBvZiB0aGUgZGF0ZSBwaWNrZXIgYnVpbHQgZnJvbSB0aGUgUEJYIFwidG9kYXlcIiwga2V5ZWQgYnkgYSBzdGFibGUgaWRcbiAgICAgKiBAdHlwZSB7T2JqZWN0PHN0cmluZywge2xhYmVsOiBzdHJpbmcsIHJhbmdlOiBtb21lbnQuTW9tZW50W119Pn1cbiAgICAgKi9cbiAgICBkYXRlUHJlc2V0czoge30sXG5cbiAgICAvKipcbiAgICAgKiBTb3VyY2Ugb2YgdGhlIHNob3duIHBlcmlvZDogYSBwcmVzZXQgaWQsIFJFQ0VOVF9QRVJJT0RfS0VZIG9yIG51bGwgZm9yIGN1c3RvbSBkYXRlc1xuICAgICAqIFdIWTogU2F2ZWQgd2l0aCB0aGUgZmlsdGVyIHN0YXRlIHNvIHRoYXQgXCJUb2RheVwiIG1lYW5zIHRoZSBjdXJyZW50IFBCWCBkYXkgYWZ0ZXIgYSByZWxvYWQsXG4gICAgICogbm90IHRoZSBkYXkgaXQgd2FzIGNob3NlbiBvbiwgYW5kIHRoZSBkZWZhdWx0IHBlcmlvZCBmb2xsb3dzIG5ldyBjYWxsc1xuICAgICAqIEB0eXBlIHtzdHJpbmd8bnVsbH1cbiAgICAgKi9cbiAgICBhY3RpdmVQcmVzZXRLZXk6IG51bGwsXG5cbiAgICAvKipcbiAgICAgKiBQZXJpb2Qgc291cmNlIG9mIHRoZSBkZWZhdWx0IHJhbmdlOiB0aGUgZGF5cyBvZiB0aGUgbGFzdCByZWNvcmRzXG4gICAgICogQHR5cGUge3N0cmluZ31cbiAgICAgKi9cbiAgICBSRUNFTlRfUEVSSU9EX0tFWTogJ3JlY2VudCcsXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplcyB0aGUgY2FsbCBkZXRhaWwgcmVjb3Jkcy5cbiAgICAgKi9cbiAgICBpbml0aWFsaXplKCkge1xuICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy4kY2RyVGFibGUgPSAkKCcjY2RyLXRhYmxlJyk7XG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRnbG9iYWxTZWFyY2ggPSAkKCcjZ2xvYmFsc2VhcmNoJyk7XG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRkYXRlUmFuZ2VTZWxlY3RvciA9ICQoJyNkYXRlLXJhbmdlLXNlbGVjdG9yJyk7XG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRzZWFyY2hDRFJJbnB1dCA9ICQoJyNzZWFyY2gtY2RyLWlucHV0Jyk7XG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRwYWdlTGVuZ3RoU2VsZWN0b3IgPSAkKCcjcGFnZS1sZW5ndGgtc2VsZWN0Jyk7XG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRlbXB0eURhdGFiYXNlUGxhY2Vob2xkZXIgPSAkKCcjY2RyLWVtcHR5LWRhdGFiYXNlLXBsYWNlaG9sZGVyJyk7XG5cbiAgICAgICAgLy8gRmV0Y2ggbWV0YWRhdGEgZmlyc3QsIHRoZW4gaW5pdGlhbGl6ZSBEYXRhVGFibGUgd2l0aCBwcm9wZXIgZGF0ZSByYW5nZVxuICAgICAgICAvLyBXSFk6IFByZXZlbnRzIGRvdWJsZSByZXF1ZXN0IG9uIHBhZ2UgbG9hZFxuICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy5mZXRjaExhdGVzdENEUkRhdGUoKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogU2F2ZSBjdXJyZW50IGZpbHRlciBzdGF0ZSB0byBzZXNzaW9uU3RvcmFnZVxuICAgICAqIFN0b3JlcyBkYXRlIHJhbmdlIHdpdGggaXRzIHByZXNldCwgc2VhcmNoIHRleHQgYW5kIGN1cnJlbnQgcGFnZVxuICAgICAqL1xuICAgIHNhdmVGaWx0ZXJzU3RhdGUoKSB7XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgICAvLyBGZWF0dXJlIGRldGVjdGlvbiAtIGV4aXQgc2lsZW50bHkgaWYgc2Vzc2lvblN0b3JhZ2Ugbm90IGF2YWlsYWJsZVxuICAgICAgICAgICAgaWYgKHR5cGVvZiBzZXNzaW9uU3RvcmFnZSA9PT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgICAgICBjb25zb2xlLndhcm4oJ1tDRFJdIHNlc3Npb25TdG9yYWdlIG5vdCBhdmFpbGFibGUnKTtcbiAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIGNvbnN0IHN0YXRlID0ge1xuICAgICAgICAgICAgICAgIGRhdGVGcm9tOiBudWxsLFxuICAgICAgICAgICAgICAgIGRhdGVUbzogbnVsbCxcbiAgICAgICAgICAgICAgICBwcmVzZXRLZXk6IGNhbGxEZXRhaWxSZWNvcmRzLmFjdGl2ZVByZXNldEtleSxcbiAgICAgICAgICAgICAgICBzZWFyY2hUZXh0OiAnJyxcbiAgICAgICAgICAgICAgICBjdXJyZW50UGFnZTogMCxcbiAgICAgICAgICAgIH07XG5cbiAgICAgICAgICAgIC8vIEdldCBkYXRlcyBmcm9tIGRhdGVyYW5nZXBpY2tlciBpbnN0YW5jZVxuICAgICAgICAgICAgY29uc3QgZGF0ZVJhbmdlUGlja2VyID0gY2FsbERldGFpbFJlY29yZHMuJGRhdGVSYW5nZVNlbGVjdG9yLmRhdGEoJ2RhdGVyYW5nZXBpY2tlcicpO1xuICAgICAgICAgICAgaWYgKGRhdGVSYW5nZVBpY2tlciAmJiBkYXRlUmFuZ2VQaWNrZXIuc3RhcnREYXRlICYmIGRhdGVSYW5nZVBpY2tlci5lbmREYXRlKSB7XG4gICAgICAgICAgICAgICAgc3RhdGUuZGF0ZUZyb20gPSBkYXRlUmFuZ2VQaWNrZXIuc3RhcnREYXRlLmZvcm1hdCgnWVlZWS1NTS1ERCcpO1xuICAgICAgICAgICAgICAgIHN0YXRlLmRhdGVUbyA9IGRhdGVSYW5nZVBpY2tlci5lbmREYXRlLmZvcm1hdCgnWVlZWS1NTS1ERCcpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBHZXQgc2VhcmNoIHRleHQgZnJvbSBpbnB1dCBmaWVsZFxuICAgICAgICAgICAgc3RhdGUuc2VhcmNoVGV4dCA9IGNhbGxEZXRhaWxSZWNvcmRzLiRnbG9iYWxTZWFyY2gudmFsKCkgfHwgJyc7XG5cbiAgICAgICAgICAgIC8vIEdldCBjdXJyZW50IHBhZ2UgZnJvbSBEYXRhVGFibGUgKGlmIGluaXRpYWxpemVkKVxuICAgICAgICAgICAgaWYgKGNhbGxEZXRhaWxSZWNvcmRzLmRhdGFUYWJsZSAmJiBjYWxsRGV0YWlsUmVjb3Jkcy5kYXRhVGFibGUucGFnZSkge1xuICAgICAgICAgICAgICAgIGNvbnN0IHBhZ2VJbmZvID0gY2FsbERldGFpbFJlY29yZHMuZGF0YVRhYmxlLnBhZ2UuaW5mbygpO1xuICAgICAgICAgICAgICAgIHN0YXRlLmN1cnJlbnRQYWdlID0gcGFnZUluZm8ucGFnZTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgc2Vzc2lvblN0b3JhZ2Uuc2V0SXRlbShjYWxsRGV0YWlsUmVjb3Jkcy5TVE9SQUdFX0tFWSwgSlNPTi5zdHJpbmdpZnkoc3RhdGUpKTtcbiAgICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoJ1tDRFJdIEZhaWxlZCB0byBzYXZlIGZpbHRlcnMgdG8gc2Vzc2lvblN0b3JhZ2U6JywgZXJyb3IpO1xuICAgICAgICB9XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIExvYWQgZmlsdGVyIHN0YXRlIGZyb20gc2Vzc2lvblN0b3JhZ2VcbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fG51bGx9IFNhdmVkIHN0YXRlIG9iamVjdCBvciBudWxsIGlmIG5vdCBmb3VuZC9pbnZhbGlkXG4gICAgICovXG4gICAgbG9hZEZpbHRlcnNTdGF0ZSgpIHtcbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIC8vIEZlYXR1cmUgZGV0ZWN0aW9uIC0gcmV0dXJuIG51bGwgaWYgc2Vzc2lvblN0b3JhZ2Ugbm90IGF2YWlsYWJsZVxuICAgICAgICAgICAgaWYgKHR5cGVvZiBzZXNzaW9uU3RvcmFnZSA9PT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgICAgICBjb25zb2xlLndhcm4oJ1tDRFJdIHNlc3Npb25TdG9yYWdlIG5vdCBhdmFpbGFibGUgZm9yIGxvYWRpbmcnKTtcbiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgY29uc3QgcmF3RGF0YSA9IHNlc3Npb25TdG9yYWdlLmdldEl0ZW0oY2FsbERldGFpbFJlY29yZHMuU1RPUkFHRV9LRVkpO1xuICAgICAgICAgICAgaWYgKCFyYXdEYXRhKSB7XG4gICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIGNvbnN0IHN0YXRlID0gSlNPTi5wYXJzZShyYXdEYXRhKTtcblxuICAgICAgICAgICAgLy8gVmFsaWRhdGUgc3RhdGUgc3RydWN0dXJlXG4gICAgICAgICAgICBpZiAoIXN0YXRlIHx8IHR5cGVvZiBzdGF0ZSAhPT0gJ29iamVjdCcpIHtcbiAgICAgICAgICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy5jbGVhckZpbHRlcnNTdGF0ZSgpO1xuICAgICAgICAgICAgICAgIHJldHVybiBudWxsO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICByZXR1cm4gc3RhdGU7XG4gICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgICAgICBjb25zb2xlLmVycm9yKCdbQ0RSXSBGYWlsZWQgdG8gbG9hZCBmaWx0ZXJzIGZyb20gc2Vzc2lvblN0b3JhZ2U6JywgZXJyb3IpO1xuICAgICAgICAgICAgLy8gQ2xlYXIgY29ycnVwdGVkIGRhdGFcbiAgICAgICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmNsZWFyRmlsdGVyc1N0YXRlKCk7XG4gICAgICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDbGVhciBzYXZlZCBmaWx0ZXIgc3RhdGUgZnJvbSBzZXNzaW9uU3RvcmFnZVxuICAgICAqL1xuICAgIGNsZWFyRmlsdGVyc1N0YXRlKCkge1xuICAgICAgICB0cnkge1xuICAgICAgICAgICAgaWYgKHR5cGVvZiBzZXNzaW9uU3RvcmFnZSAhPT0gJ3VuZGVmaW5lZCcpIHtcbiAgICAgICAgICAgICAgICBzZXNzaW9uU3RvcmFnZS5yZW1vdmVJdGVtKGNhbGxEZXRhaWxSZWNvcmRzLlNUT1JBR0VfS0VZKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoJ0ZhaWxlZCB0byBjbGVhciBDRFIgZmlsdGVycyBmcm9tIHNlc3Npb25TdG9yYWdlOicsIGVycm9yKTtcbiAgICAgICAgfVxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIERhdGFUYWJsZSBhbmQgZXZlbnQgaGFuZGxlcnNcbiAgICAgKiBDYWxsZWQgYWZ0ZXIgbWV0YWRhdGEgaXMgcmVjZWl2ZWRcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRGF0YVRhYmxlQW5kSGFuZGxlcnMoKSB7XG4gICAgICAgIC8vIEluaXRpYWxpemUgZGVib3VuY2UgdGltZXIgdmFyaWFibGVcbiAgICAgICAgbGV0IHNlYXJjaERlYm91bmNlVGltZXIgPSBudWxsO1xuXG4gICAgICAgIC8vIFRoZSBjbGVhciBidXR0b24gb2YgdGhlIHNlYXJjaCBpbnB1dCBmaXJlcyBcInNlYXJjaFwiLCBub3Qga2V5dXBcbiAgICAgICAgY2FsbERldGFpbFJlY29yZHMuJGdsb2JhbFNlYXJjaC5vbignc2VhcmNoJywgKCkgPT4ge1xuICAgICAgICAgICAgaWYgKGNhbGxEZXRhaWxSZWNvcmRzLiRnbG9iYWxTZWFyY2gudmFsKCkgPT09ICcnKSB7XG4gICAgICAgICAgICAgICAgY2xlYXJUaW1lb3V0KHNlYXJjaERlYm91bmNlVGltZXIpO1xuICAgICAgICAgICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmFwcGx5RmlsdGVyKCcnKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgY2FsbERldGFpbFJlY29yZHMuJGdsb2JhbFNlYXJjaC5vbigna2V5dXAnLCAoZSkgPT4ge1xuICAgICAgICAgICAgLy8gQ2xlYXIgcHJldmlvdXMgdGltZXIgaWYgdGhlIHVzZXIgaXMgc3RpbGwgdHlwaW5nXG4gICAgICAgICAgICBjbGVhclRpbWVvdXQoc2VhcmNoRGVib3VuY2VUaW1lcik7XG5cbiAgICAgICAgICAgIC8vIFNldCBhIG5ldyB0aW1lciBmb3IgZGVsYXllZCBleGVjdXRpb25cbiAgICAgICAgICAgIHNlYXJjaERlYm91bmNlVGltZXIgPSBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgICAgICAgICAgICAvLyBBbiBlbXB0aWVkIGZpZWxkIGlzIGFscmVhZHkgYXBwbGllZCBieSB0aGUgXCJzZWFyY2hcIiBldmVudCB3aGVyZSBicm93c2VycyBmaXJlIGl0XG4gICAgICAgICAgICAgICAgaWYgKGNhbGxEZXRhaWxSZWNvcmRzLiRnbG9iYWxTZWFyY2gudmFsKCkgPT09ICcnICYmIGNhbGxEZXRhaWxSZWNvcmRzLmRhdGFUYWJsZS5zZWFyY2goKSA9PT0gJycpIHtcbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBpZiAoZS5rZXlDb2RlID09PSAxM1xuICAgICAgICAgICAgICAgICAgICB8fCBlLmtleUNvZGUgPT09IDhcbiAgICAgICAgICAgICAgICAgICAgfHwgY2FsbERldGFpbFJlY29yZHMuJGdsb2JhbFNlYXJjaC52YWwoKS5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gT25seSBwYXNzIHRoZSBzZWFyY2gga2V5d29yZCwgZGF0ZXMgYXJlIGhhbmRsZWQgc2VwYXJhdGVseVxuICAgICAgICAgICAgICAgICAgICBjb25zdCB0ZXh0ID0gY2FsbERldGFpbFJlY29yZHMuJGdsb2JhbFNlYXJjaC52YWwoKTtcbiAgICAgICAgICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuYXBwbHlGaWx0ZXIodGV4dCk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSwgNTAwKTsgLy8gNTAwbXMgZGVsYXkgYmVmb3JlIGV4ZWN1dGluZyB0aGUgc2VhcmNoXG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIEJ1aWxkIGNvbHVtbnMgZHluYW1pY2FsbHkgYmFzZWQgb24gQUNMIHBlcm1pc3Npb25zXG4gICAgICAgIC8vIFdIWTogVm9sdCB0ZW1wbGF0ZSBjb25kaXRpb25hbGx5IHJlbmRlcnMgZGVsZXRlIGNvbHVtbiBoZWFkZXIgYmFzZWQgb24gaXNBbGxvd2VkKCdzYXZlJylcbiAgICAgICAgLy8gJ3NhdmUnIGlzIGEgdmlydHVhbCBwZXJtaXNzaW9uIHRoYXQgaW5jbHVkZXMgZGVsZXRlIGNhcGFiaWxpdHkgaW4gTW9kdWxlVXNlcnNVSVxuICAgICAgICAvLyBJZiBjb2x1bW5zIGNvbmZpZyBkb2Vzbid0IG1hdGNoIDx0aGVhZD4gY291bnQsIERhdGFUYWJsZXMgdGhyb3dzICdzdHlsZScgdW5kZWZpbmVkIGVycm9yXG4gICAgICAgIGNvbnN0IGNhbkRlbGV0ZSA9IHR5cGVvZiBBQ0xIZWxwZXIgIT09ICd1bmRlZmluZWQnICYmIEFDTEhlbHBlci5pc0FsbG93ZWQoJ3NhdmUnKTtcbiAgICAgICAgY29uc3QgY29sdW1ucyA9IFtcbiAgICAgICAgICAgIHsgZGF0YTogbnVsbCwgb3JkZXJhYmxlOiBmYWxzZSB9LCAgLy8gMDogZXhwYW5kIGljb24gY29sdW1uXG4gICAgICAgICAgICB7IGRhdGE6IDAsIHJlbmRlcjogJC5mbi5kYXRhVGFibGUucmVuZGVyLnRleHQoKSB9LCAgLy8gMTogZGF0ZSAoYXJyYXkgaW5kZXggMClcbiAgICAgICAgICAgIHsgZGF0YTogMSwgcmVuZGVyOiAkLmZuLmRhdGFUYWJsZS5yZW5kZXIudGV4dCgpIH0sICAvLyAyOiBzcmNfbnVtIChhcnJheSBpbmRleCAxKVxuICAgICAgICAgICAgeyBkYXRhOiAyLCByZW5kZXI6ICQuZm4uZGF0YVRhYmxlLnJlbmRlci50ZXh0KCkgfSwgIC8vIDM6IGRzdF9udW0gKGFycmF5IGluZGV4IDIpXG4gICAgICAgICAgICB7IGRhdGE6IDMsIHJlbmRlcjogJC5mbi5kYXRhVGFibGUucmVuZGVyLnRleHQoKSB9LCAgLy8gNDogZHVyYXRpb24gKGFycmF5IGluZGV4IDMpXG4gICAgICAgIF07XG4gICAgICAgIGlmIChjYW5EZWxldGUpIHtcbiAgICAgICAgICAgIGNvbHVtbnMucHVzaCh7IGRhdGE6IG51bGwsIG9yZGVyYWJsZTogZmFsc2UgfSk7ICAvLyA1OiBhY3Rpb25zIGNvbHVtbiAobG9ncyBpY29uICsgZGVsZXRlKVxuICAgICAgICB9XG5cbiAgICAgICAgY2FsbERldGFpbFJlY29yZHMuJGNkclRhYmxlLmRhdGFUYWJsZSh7XG4gICAgICAgICAgICBzZWFyY2g6IHtcbiAgICAgICAgICAgICAgICBzZWFyY2g6IGNhbGxEZXRhaWxSZWNvcmRzLiRnbG9iYWxTZWFyY2gudmFsKCksXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgc2VydmVyU2lkZTogdHJ1ZSxcbiAgICAgICAgICAgIHByb2Nlc3Npbmc6IHRydWUsXG4gICAgICAgICAgICBjb2x1bW5zOiBjb2x1bW5zLFxuICAgICAgICAgICAgY29sdW1uRGVmczogW1xuICAgICAgICAgICAgICAgIHsgZGVmYXVsdENvbnRlbnQ6IFwiLVwiLCAgdGFyZ2V0czogXCJfYWxsXCJ9LFxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIGFqYXg6IHtcbiAgICAgICAgICAgICAgICB1cmw6ICcvcGJ4Y29yZS9hcGkvdjMvY2RyJyxcbiAgICAgICAgICAgICAgICB0eXBlOiAnR0VUJywgIC8vIFJFU1QgQVBJIHVzZXMgR0VUIGZvciBsaXN0IHJldHJpZXZhbFxuICAgICAgICAgICAgICAgIGRhdGE6IGZ1bmN0aW9uKGQpIHtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgcGFyYW1zID0ge307XG4gICAgICAgICAgICAgICAgICAgIGxldCBpc0xpbmtlZElkU2VhcmNoID0gZmFsc2U7XG5cbiAgICAgICAgICAgICAgICAgICAgLy8gMS4gQWx3YXlzIGdldCBkYXRlcyBmcm9tIGRhdGUgcmFuZ2Ugc2VsZWN0b3IgdXNpbmcgZGF0ZXJhbmdlcGlja2VyIEFQSVxuICAgICAgICAgICAgICAgICAgICBjb25zdCBkYXRlUmFuZ2VQaWNrZXIgPSBjYWxsRGV0YWlsUmVjb3Jkcy4kZGF0ZVJhbmdlU2VsZWN0b3IuZGF0YSgnZGF0ZXJhbmdlcGlja2VyJyk7XG4gICAgICAgICAgICAgICAgICAgIGlmIChkYXRlUmFuZ2VQaWNrZXIpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0IHN0YXJ0RGF0ZSA9IGRhdGVSYW5nZVBpY2tlci5zdGFydERhdGU7XG4gICAgICAgICAgICAgICAgICAgICAgICBjb25zdCBlbmREYXRlID0gZGF0ZVJhbmdlUGlja2VyLmVuZERhdGU7XG5cbiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChzdGFydERhdGUgJiYgc3RhcnREYXRlLmlzVmFsaWQoKSAmJiBlbmREYXRlICYmIGVuZERhdGUuaXNWYWxpZCgpKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gQ2FsZW5kYXIgZGF5cyBvZiB0aGUgUEJYOyB0aGUgc2VydmVyIGluY2x1ZGVzIHRoZSB3aG9sZSBsYXN0IGRheVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHBhcmFtcy5kYXRlRnJvbSA9IHN0YXJ0RGF0ZS5mb3JtYXQoJ1lZWVktTU0tREQnKTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBwYXJhbXMuZGF0ZVRvID0gZW5kRGF0ZS5mb3JtYXQoJ1lZWVktTU0tREQnKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgICAgIC8vIDIuIFByb2Nlc3Mgc2VhcmNoIGtleXdvcmQgZnJvbSBzZWFyY2ggaW5wdXQgZmllbGRcbiAgICAgICAgICAgICAgICAgICAgY29uc3Qgc2VhcmNoS2V5d29yZCA9IGQuc2VhcmNoLnZhbHVlIHx8ICcnO1xuXG4gICAgICAgICAgICAgICAgICAgIGlmIChzZWFyY2hLZXl3b3JkLnRyaW0oKSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgY29uc3Qga2V5d29yZCA9IHNlYXJjaEtleXdvcmQudHJpbSgpO1xuXG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBQYXJzZSBzZWFyY2ggcHJlZml4ZXM6IHNyYzosIGRzdDosIGRpZDosIGxpbmtlZGlkOlxuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKGtleXdvcmQuc3RhcnRzV2l0aCgnc3JjOicpKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gU2VhcmNoIGJ5IHNvdXJjZSBudW1iZXIgb25seVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHBhcmFtcy5zcmNfbnVtID0ga2V5d29yZC5zdWJzdHJpbmcoNCkudHJpbSgpO1xuICAgICAgICAgICAgICAgICAgICAgICAgfSBlbHNlIGlmIChrZXl3b3JkLnN0YXJ0c1dpdGgoJ2RzdDonKSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIFNlYXJjaCBieSBkZXN0aW5hdGlvbiBudW1iZXIgb25seVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHBhcmFtcy5kc3RfbnVtID0ga2V5d29yZC5zdWJzdHJpbmcoNCkudHJpbSgpO1xuICAgICAgICAgICAgICAgICAgICAgICAgfSBlbHNlIGlmIChrZXl3b3JkLnN0YXJ0c1dpdGgoJ2RpZDonKSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIFNlYXJjaCBieSBESUQgb25seVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIHBhcmFtcy5kaWQgPSBrZXl3b3JkLnN1YnN0cmluZyg0KS50cmltKCk7XG4gICAgICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKGtleXdvcmQuc3RhcnRzV2l0aCgnbGlua2VkaWQ6JykpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAvLyBTZWFyY2ggYnkgbGlua2VkaWQgLSBpZ25vcmUgZGF0ZSByYW5nZSBmb3IgbGlua2VkaWQgc2VhcmNoXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgcGFyYW1zLmxpbmtlZGlkID0ga2V5d29yZC5zdWJzdHJpbmcoOSkudHJpbSgpO1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlzTGlua2VkSWRTZWFyY2ggPSB0cnVlO1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBkYXRlIHBhcmFtcyBmb3IgbGlua2VkaWQgc2VhcmNoXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgZGVsZXRlIHBhcmFtcy5kYXRlRnJvbTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBkZWxldGUgcGFyYW1zLmRhdGVUbztcbiAgICAgICAgICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gRnVsbC10ZXh0IHNlYXJjaDogc2VhcmNoIGluIHNyY19udW0sIGRzdF9udW0sIGFuZCBESURcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAvLyBXSFk6IFVzZXIgZXhwZWN0cyBzZWFyY2ggd2l0aG91dCBwcmVmaXggdG8gZmluZCBudW1iZXIgYW55d2hlcmVcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBwYXJhbXMuc2VhcmNoID0ga2V5d29yZDtcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgICAgIC8vIFJFU1QgQVBJIHBhZ2luYXRpb24gcGFyYW1ldGVyc1xuICAgICAgICAgICAgICAgICAgICBwYXJhbXMubGltaXQgPSBkLmxlbmd0aDtcbiAgICAgICAgICAgICAgICAgICAgcGFyYW1zLm9mZnNldCA9IGQuc3RhcnQ7XG4gICAgICAgICAgICAgICAgICAgIHBhcmFtcy5zb3J0ID0gJ3N0YXJ0JzsgIC8vIFNvcnQgYnkgY2FsbCBzdGFydCB0aW1lIGZvciBjaHJvbm9sb2dpY2FsIG9yZGVyXG4gICAgICAgICAgICAgICAgICAgIHBhcmFtcy5vcmRlciA9ICdERVNDJztcblxuICAgICAgICAgICAgICAgICAgICAvLyBXSFk6IFdlYlVJIGFsd2F5cyBuZWVkcyBncm91cGVkIHJlY29yZHMgKGJ5IGxpbmtlZGlkKSBmb3IgcHJvcGVyIGRpc3BsYXlcbiAgICAgICAgICAgICAgICAgICAgLy8gQmFja2VuZCBkZWZhdWx0cyB0byBncm91cGVkPXRydWUsIGJ1dCBleHBsaWNpdCBpcyBiZXR0ZXIgdGhhbiBpbXBsaWNpdFxuICAgICAgICAgICAgICAgICAgICBwYXJhbXMuZ3JvdXBlZCA9IHRydWU7XG5cbiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHBhcmFtcztcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIGRhdGFTcmM6IGZ1bmN0aW9uKGpzb24pIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gQVBJIHJldHVybnMgUEJYQXBpUmVzdWx0IHN0cnVjdHVyZTpcbiAgICAgICAgICAgICAgICAgICAgLy8ge3Jlc3VsdDogdHJ1ZSwgZGF0YToge3JlY29yZHM6IFsuLi5dLCBwYWdpbmF0aW9uOiB7Li4ufX19XG4gICAgICAgICAgICAgICAgICAgIGlmIChqc29uLnJlc3VsdCAmJiBqc29uLmRhdGEpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIC8vIEV4dHJhY3QgcmVjb3JkcyBhbmQgcGFnaW5hdGlvbiBmcm9tIG5lc3RlZCBkYXRhIG9iamVjdFxuICAgICAgICAgICAgICAgICAgICAgICAgY29uc3QgcmVzdERhdGEgPSBqc29uLmRhdGEucmVjb3JkcyB8fCBbXTtcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbnN0IHBhZ2luYXRpb24gPSBqc29uLmRhdGEucGFnaW5hdGlvbiB8fCB7fTtcblxuICAgICAgICAgICAgICAgICAgICAgICAgLy8gU2V0IERhdGFUYWJsZXMgcGFnaW5hdGlvbiBwcm9wZXJ0aWVzXG4gICAgICAgICAgICAgICAgICAgICAgICBqc29uLnJlY29yZHNUb3RhbCA9IHBhZ2luYXRpb24udG90YWwgfHwgMDtcbiAgICAgICAgICAgICAgICAgICAgICAgIGpzb24ucmVjb3Jkc0ZpbHRlcmVkID0gcGFnaW5hdGlvbi50b3RhbCB8fCAwO1xuXG4gICAgICAgICAgICAgICAgICAgICAgICAvLyBUcmFuc2Zvcm0gUkVTVCByZWNvcmRzIHRvIERhdGFUYWJsZSByb3dzXG4gICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gY2FsbERldGFpbFJlY29yZHMudHJhbnNmb3JtUmVzdFRvRGF0YVRhYmxlKHJlc3REYXRhKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICByZXR1cm4gW107XG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICBiZWZvcmVTZW5kOiBmdW5jdGlvbih4aHIpIHtcbiAgICAgICAgICAgICAgICAgICAgLy8gQWRkIEJlYXJlciB0b2tlbiBmb3IgQVBJIGF1dGhlbnRpY2F0aW9uXG4gICAgICAgICAgICAgICAgICAgIGlmICh0eXBlb2YgVG9rZW5NYW5hZ2VyICE9PSAndW5kZWZpbmVkJyAmJiBUb2tlbk1hbmFnZXIuYWNjZXNzVG9rZW4pIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHhoci5zZXRSZXF1ZXN0SGVhZGVyKCdBdXRob3JpemF0aW9uJywgYEJlYXJlciAke1Rva2VuTWFuYWdlci5hY2Nlc3NUb2tlbn1gKTtcbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBwYWdpbmc6IHRydWUsXG4gICAgICAgICAgICAvL3Njcm9sbFk6ICQod2luZG93KS5oZWlnaHQoKSAtIGNhbGxEZXRhaWxSZWNvcmRzLiRjZHJUYWJsZS5vZmZzZXQoKS50b3AtMTUwLFxuICAgICAgICAgICAgc0RvbTogJ3J0aXAnLFxuICAgICAgICAgICAgZGVmZXJSZW5kZXI6IHRydWUsXG4gICAgICAgICAgICBwYWdlTGVuZ3RoOiBjYWxsRGV0YWlsUmVjb3Jkcy5nZXRQYWdlTGVuZ3RoKCksXG4gICAgICAgICAgICBsYW5ndWFnZToge1xuICAgICAgICAgICAgICAgIC4uLlNlbWFudGljTG9jYWxpemF0aW9uLmRhdGFUYWJsZUxvY2FsaXNhdGlvbixcbiAgICAgICAgICAgICAgICBlbXB0eVRhYmxlOiBjYWxsRGV0YWlsUmVjb3Jkcy5nZXRFbXB0eVRhYmxlTWVzc2FnZSgpLFxuICAgICAgICAgICAgICAgIHplcm9SZWNvcmRzOiBjYWxsRGV0YWlsUmVjb3Jkcy5nZXRFbXB0eVRhYmxlTWVzc2FnZSgpXG4gICAgICAgICAgICB9LFxuXG4gICAgICAgICAgICAvKipcbiAgICAgICAgICAgICAqIENvbnN0cnVjdHMgdGhlIENEUiByb3cuXG4gICAgICAgICAgICAgKiBAcGFyYW0ge0hUTUxFbGVtZW50fSByb3cgLSBUaGUgcm93IGVsZW1lbnQuXG4gICAgICAgICAgICAgKiBAcGFyYW0ge0FycmF5fSBkYXRhIC0gVGhlIHJvdyBkYXRhLlxuICAgICAgICAgICAgICovXG4gICAgICAgICAgICBjcmVhdGVkUm93KHJvdywgZGF0YSkge1xuICAgICAgICAgICAgICAgIGlmIChkYXRhLkRUX1Jvd0NsYXNzLmluZGV4T2YoXCJkZXRhaWxlZFwiKSA+PSAwKSB7XG4gICAgICAgICAgICAgICAgICAgICQoJ3RkJywgcm93KS5lcSgwKS5odG1sKCc8aSBjbGFzcz1cImljb24gY2FyZXQgZG93blwiPjwvaT4nKTtcbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAkKCd0ZCcsIHJvdykuZXEoMCkuaHRtbCgnJyk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICQoJ3RkJywgcm93KS5lcSgxKS5odG1sKFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChkYXRhWzBdKSk7XG4gICAgICAgICAgICAgICAgJCgndGQnLCByb3cpLmVxKDIpXG4gICAgICAgICAgICAgICAgICAgIC5odG1sKFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChkYXRhWzFdKSlcbiAgICAgICAgICAgICAgICAgICAgLmFkZENsYXNzKCduZWVkLXVwZGF0ZScpXG4gICAgICAgICAgICAgICAgICAgIC5hdHRyKCdkYXRhLWNkci1uYW1lJywgZGF0YVs2XSB8fCAnJyk7XG4gICAgICAgICAgICAgICAgJCgndGQnLCByb3cpLmVxKDMpXG4gICAgICAgICAgICAgICAgICAgIC5odG1sKFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChkYXRhWzJdKSlcbiAgICAgICAgICAgICAgICAgICAgLmFkZENsYXNzKCduZWVkLXVwZGF0ZScpXG4gICAgICAgICAgICAgICAgICAgIC5hdHRyKCdkYXRhLWNkci1uYW1lJywgZGF0YVs3XSB8fCAnJyk7XG5cbiAgICAgICAgICAgICAgICAvLyBEdXJhdGlvbiBjb2x1bW4gKG5vIGljb25zKVxuICAgICAgICAgICAgICAgICQoJ3RkJywgcm93KS5lcSg0KS5odG1sKGRhdGFbM10pLmFkZENsYXNzKCdyaWdodCBhbGlnbmVkJyk7XG5cbiAgICAgICAgICAgICAgICAvLyBBY3Rpb25zIGNvbHVtbjogb25seSByZW5kZXIgaWYgdXNlciBoYXMgZGVsZXRlIHBlcm1pc3Npb25cbiAgICAgICAgICAgICAgICAvLyBXSFk6IFZvbHQgdGVtcGxhdGUgY29uZGl0aW9uYWxseSByZW5kZXJzIHRoaXMgY29sdW1uIGJhc2VkIG9uIGlzQWxsb3dlZCgnZGVsZXRlJylcbiAgICAgICAgICAgICAgICBpZiAoIWNhbkRlbGV0ZSkge1xuICAgICAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAgICAgLy8gTGFzdCBjb2x1bW46IGxvZyBpY29uICsgZGVsZXRlIGJ1dHRvblxuICAgICAgICAgICAgICAgIGxldCBhY3Rpb25zSHRtbCA9ICcnO1xuXG4gICAgICAgICAgICAgICAgLy8gQWRkIGxvZyBpY29uIGlmIHVzZXIgaGFzIGFjY2VzcyB0byBTeXN0ZW0gRGlhZ25vc3RpY1xuICAgICAgICAgICAgICAgIC8vIFdIWTogTG9nIGljb24gbGlua3MgdG8gc3lzdGVtLWRpYWdub3N0aWMgcGFnZSB3aGljaCByZXF1aXJlcyBzcGVjaWZpYyBwZXJtaXNzaW9uc1xuICAgICAgICAgICAgICAgIGNvbnN0IGNhblZpZXdMb2dzID0gdHlwZW9mIEFDTEhlbHBlciAhPT0gJ3VuZGVmaW5lZCcgJiYgQUNMSGVscGVyLmlzQWxsb3dlZCgndmlld1N5c3RlbURpYWdub3N0aWMnKTtcbiAgICAgICAgICAgICAgICBpZiAoY2FuVmlld0xvZ3MgJiYgZGF0YS5pZHMgIT09ICcnKSB7XG4gICAgICAgICAgICAgICAgICAgIGFjdGlvbnNIdG1sICs9IGA8aSBkYXRhLWlkcz1cIiR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGRhdGEuaWRzKX1cIiBjbGFzcz1cImZpbGUgYWx0ZXJuYXRlIG91dGxpbmUgaWNvblwiIHN0eWxlPVwiY3Vyc29yOiBwb2ludGVyOyBtYXJnaW4tcmlnaHQ6IDhweDtcIj48L2k+YDtcbiAgICAgICAgICAgICAgICB9XG5cbiAgICAgICAgICAgICAgICAvLyBBZGQgZGVsZXRlIGJ1dHRvblxuICAgICAgICAgICAgICAgIC8vIFdIWTogVXNlIHR3by1zdGVwcy1kZWxldGUgbWVjaGFuaXNtIHRvIHByZXZlbnQgYWNjaWRlbnRhbCBkZWxldGlvblxuICAgICAgICAgICAgICAgIC8vIEZpcnN0IGNsaWNrIGNoYW5nZXMgdHJhc2ggaWNvbiB0byBjbG9zZSBpY29uLCBzZWNvbmQgY2xpY2sgZGVsZXRlc1xuICAgICAgICAgICAgICAgIC8vIFdIWTogVXNlIGRhdGEuRFRfUm93SWQgd2hpY2ggY29udGFpbnMgbGlua2VkaWQgZm9yIGdyb3VwZWQgcmVjb3Jkc1xuICAgICAgICAgICAgICAgIGFjdGlvbnNIdG1sICs9IGA8YSBocmVmPVwiI1wiIGNsYXNzPVwidHdvLXN0ZXBzLWRlbGV0ZSBkZWxldGUtcmVjb3JkIHBvcHVwZWRcIlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBkYXRhLXJlY29yZC1pZD1cIiR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGRhdGEuRFRfUm93SWQpfVwiXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGRhdGEtY29udGVudD1cIiR7Z2xvYmFsVHJhbnNsYXRlLmNkcl9EZWxldGVSZWNvcmQgfHwgJ0RlbGV0ZSByZWNvcmQnfVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cImljb24gdHJhc2ggcmVkXCIgc3R5bGU9XCJtYXJnaW46IDA7XCI+PC9pPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2E+YDtcblxuICAgICAgICAgICAgICAgICQoJ3RkJywgcm93KS5lcSg1KS5odG1sKGFjdGlvbnNIdG1sKS5hZGRDbGFzcygncmlnaHQgYWxpZ25lZCcpO1xuICAgICAgICAgICAgfSxcblxuICAgICAgICAgICAgLyoqXG4gICAgICAgICAgICAgKiBEcmF3IGV2ZW50IC0gZmlyZWQgb25jZSB0aGUgdGFibGUgaGFzIGNvbXBsZXRlZCBhIGRyYXcuXG4gICAgICAgICAgICAgKi9cbiAgICAgICAgICAgIGRyYXdDYWxsYmFjaygpIHtcbiAgICAgICAgICAgICAgICBFeHRlbnNpb25zQVBJLnVwZGF0ZVBob25lc1JlcHJlc2VudCgnbmVlZC11cGRhdGUnKTtcbiAgICAgICAgICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy50b2dnbGVQYWdpbmF0aW9uQ29udHJvbHMoKTtcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAvKipcbiAgICAgICAgICAgICAqIEluaXRpYWxpemF0aW9uIGNvbXBsZXRlIGNhbGxiYWNrIC0gZmlyZWQgYWZ0ZXIgZmlyc3QgZGF0YSBsb2FkXG4gICAgICAgICAgICAgKiBXSFk6IFJlc3RvcmUgZmlsdGVycyBBRlRFUiBEYXRhVGFibGUgaGFzIGxvYWRlZCBpbml0aWFsIGRhdGEgZnJvbSBzZXJ2ZXJcbiAgICAgICAgICAgICAqL1xuICAgICAgICAgICAgaW5pdENvbXBsZXRlKCkge1xuICAgICAgICAgICAgICAgIC8vIFNldCBmbGFnIEZJUlNUIHRvIGFsbG93IHN0YXRlIHNhdmluZyBkdXJpbmcgZmlsdGVyIHJlc3RvcmF0aW9uXG4gICAgICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuaXNJbml0aWFsaXplZCA9IHRydWU7XG4gICAgICAgICAgICAgICAgLy8gTm93IHJlc3RvcmUgZmlsdGVycyAtIGRyYXcgZXZlbnQgd2lsbCBjb3JyZWN0bHkgc2F2ZSB0aGUgcmVzdG9yZWQgc3RhdGVcbiAgICAgICAgICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy5yZXN0b3JlRmlsdGVyc0Zyb21TdGF0ZSgpO1xuICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIG9yZGVyaW5nOiBmYWxzZSxcbiAgICAgICAgfSk7XG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmRhdGFUYWJsZSA9IGNhbGxEZXRhaWxSZWNvcmRzLiRjZHJUYWJsZS5EYXRhVGFibGUoKTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIHRoZSBTZWFyY2ggY29tcG9uZW50IEFGVEVSIERhdGFUYWJsZSBpcyBjcmVhdGVkXG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRzZWFyY2hDRFJJbnB1dC5zZWFyY2goe1xuICAgICAgICAgICAgbWluQ2hhcmFjdGVyczogMCxcbiAgICAgICAgICAgIHNlYXJjaE9uRm9jdXM6IGZhbHNlLFxuICAgICAgICAgICAgc2VhcmNoRmllbGRzOiBbJ3RpdGxlJ10sXG4gICAgICAgICAgICBzaG93Tm9SZXN1bHRzOiBmYWxzZSxcbiAgICAgICAgICAgIHNvdXJjZTogW1xuICAgICAgICAgICAgICAgIHsgdGl0bGU6IGdsb2JhbFRyYW5zbGF0ZS5jZHJfU2VhcmNoQnlTb3VyY2VOdW1iZXIsIHZhbHVlOiAnc3JjOicgfSxcbiAgICAgICAgICAgICAgICB7IHRpdGxlOiBnbG9iYWxUcmFuc2xhdGUuY2RyX1NlYXJjaEJ5RGVzdE51bWJlciwgdmFsdWU6ICdkc3Q6JyB9LFxuICAgICAgICAgICAgICAgIHsgdGl0bGU6IGdsb2JhbFRyYW5zbGF0ZS5jZHJfU2VhcmNoQnlESUQsIHZhbHVlOiAnZGlkOicgfSxcbiAgICAgICAgICAgICAgICB7IHRpdGxlOiBnbG9iYWxUcmFuc2xhdGUuY2RyX1NlYXJjaEJ5TGlua2VkSUQsIHZhbHVlOiAnbGlua2VkaWQ6JyB9LFxuICAgICAgICAgICAgICAgIHsgdGl0bGU6IGdsb2JhbFRyYW5zbGF0ZS5jZHJfU2VhcmNoQnlDdXN0b21QaHJhc2UsIHZhbHVlOiAnJyB9LFxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIG9uU2VsZWN0OiBmdW5jdGlvbihyZXN1bHQsIHJlc3BvbnNlKSB7XG4gICAgICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuJGdsb2JhbFNlYXJjaC52YWwocmVzdWx0LnZhbHVlKTtcbiAgICAgICAgICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy4kc2VhcmNoQ0RSSW5wdXQuc2VhcmNoKCdoaWRlIHJlc3VsdHMnKTtcbiAgICAgICAgICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFN0YXJ0IHRoZSBzZWFyY2ggd2hlbiB5b3UgY2xpY2sgb24gdGhlIGljb25cbiAgICAgICAgJCgnI3NlYXJjaC1pY29uJykub24oJ2NsaWNrJywgZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy4kZ2xvYmFsU2VhcmNoLmZvY3VzKCk7XG4gICAgICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy4kc2VhcmNoQ0RSSW5wdXQuc2VhcmNoKCdxdWVyeScpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBFdmVudCBsaXN0ZW5lciB0byBzYXZlIHRoZSB1c2VyJ3MgcGFnZSBsZW5ndGggc2VsZWN0aW9uIGFuZCB1cGRhdGUgdGhlIHRhYmxlXG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRwYWdlTGVuZ3RoU2VsZWN0b3IuZHJvcGRvd24oe1xuICAgICAgICAgICAgb25DaGFuZ2UocGFnZUxlbmd0aCkge1xuICAgICAgICAgICAgICAgIGlmIChwYWdlTGVuZ3RoID09PSAnYXV0bycpIHtcbiAgICAgICAgICAgICAgICAgICAgcGFnZUxlbmd0aCA9IGNhbGxEZXRhaWxSZWNvcmRzLmNhbGN1bGF0ZVBhZ2VMZW5ndGgoKTtcbiAgICAgICAgICAgICAgICAgICAgbG9jYWxTdG9yYWdlLnJlbW92ZUl0ZW0oJ2NkclRhYmxlUGFnZUxlbmd0aCcpO1xuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgIGxvY2FsU3RvcmFnZS5zZXRJdGVtKCdjZHJUYWJsZVBhZ2VMZW5ndGgnLCBwYWdlTGVuZ3RoKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuZGF0YVRhYmxlLnBhZ2UubGVuKHBhZ2VMZW5ndGgpLmRyYXcoKTtcbiAgICAgICAgICAgIH0sXG4gICAgICAgIH0pO1xuICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy4kcGFnZUxlbmd0aFNlbGVjdG9yLm9uKCdjbGljaycsIGZ1bmN0aW9uKGV2ZW50KSB7XG4gICAgICAgICAgICBldmVudC5zdG9wUHJvcGFnYXRpb24oKTsgLy8gUHJldmVudCB0aGUgZXZlbnQgZnJvbSBidWJibGluZ1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBTZXQgdGhlIHNlbGVjdCBpbnB1dCB2YWx1ZSB0byB0aGUgc2F2ZWQgdmFsdWUgaWYgaXQgZXhpc3RzXG4gICAgICAgIGNvbnN0IHNhdmVkUGFnZUxlbmd0aCA9IGxvY2FsU3RvcmFnZS5nZXRJdGVtKCdjZHJUYWJsZVBhZ2VMZW5ndGgnKTtcbiAgICAgICAgaWYgKHNhdmVkUGFnZUxlbmd0aCkge1xuICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuJHBhZ2VMZW5ndGhTZWxlY3Rvci5kcm9wZG93bignc2V0IHZhbHVlJywgc2F2ZWRQYWdlTGVuZ3RoKTtcbiAgICAgICAgfVxuXG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmRhdGFUYWJsZS5vbignZHJhdycsICgpID0+IHtcbiAgICAgICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRnbG9iYWxTZWFyY2guY2xvc2VzdCgnZGl2JykucmVtb3ZlQ2xhc3MoJ2xvYWRpbmcnKTtcblxuICAgICAgICAgICAgLy8gU2tpcCBzYXZpbmcgc3RhdGUgZHVyaW5nIGluaXRpYWwgbG9hZCBiZWZvcmUgZmlsdGVycyBhcmUgcmVzdG9yZWRcbiAgICAgICAgICAgIGlmICghY2FsbERldGFpbFJlY29yZHMuaXNJbml0aWFsaXplZCkge1xuICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gU2F2ZSBzdGF0ZSBhZnRlciBldmVyeSBkcmF3IChwYWdpbmF0aW9uLCBzZWFyY2gsIGRhdGUgY2hhbmdlKVxuICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuc2F2ZUZpbHRlcnNTdGF0ZSgpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBBZGQgZXZlbnQgbGlzdGVuZXIgZm9yIGNsaWNraW5nIG9uIGljb24gd2l0aCBkYXRhLWlkcyAob3BlbiBpbiBuZXcgd2luZG93KVxuICAgICAgICAvLyBXSFk6IENsaWNraW5nIG9uIGljb24gc2hvdWxkIG9wZW4gU3lzdGVtIERpYWdub3N0aWMgaW4gbmV3IHdpbmRvdyB0byB2aWV3IHZlcmJvc2UgbG9nc1xuICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy4kY2RyVGFibGUub24oJ2NsaWNrJywgJ1tkYXRhLWlkc10nLCAoZSkgPT4ge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgZS5zdG9wUHJvcGFnYXRpb24oKTsgLy8gUHJldmVudCByb3cgdG9nZ2xlXG5cbiAgICAgICAgICAgIGNvbnN0IGlkcyA9ICQoZS5jdXJyZW50VGFyZ2V0KS5hdHRyKCdkYXRhLWlkcycpO1xuICAgICAgICAgICAgaWYgKGlkcyAhPT0gdW5kZWZpbmVkICYmIGlkcyAhPT0gJycpIHtcbiAgICAgICAgICAgICAgICAvLyBXSFk6IEZvcm1hdCBhcyBxdWVyeSBwYXJhbSArIGhhc2g6ID9maWx0ZXI9Li4uI2ZpbGU9Li4uXG4gICAgICAgICAgICAgICAgLy8gT3BlbiBpbiBuZXcgd2luZG93IHRvIGFsbG93IHZpZXdpbmcgbG9ncyB3aGlsZSBrZWVwaW5nIENEUiB0YWJsZSB2aXNpYmxlXG4gICAgICAgICAgICAgICAgY29uc3QgdXJsID0gYCR7Z2xvYmFsUm9vdFVybH1zeXN0ZW0tZGlhZ25vc3RpYy9pbmRleC8/ZmlsdGVyPSR7ZW5jb2RlVVJJQ29tcG9uZW50KGlkcyl9I2ZpbGU9YXN0ZXJpc2slMkZ2ZXJib3NlYDtcbiAgICAgICAgICAgICAgICB3aW5kb3cub3Blbih1cmwsICdfYmxhbmsnKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gQWRkIGV2ZW50IGxpc3RlbmVyIGZvciBvcGVuaW5nIGFuZCBjbG9zaW5nIGRldGFpbHNcbiAgICAgICAgLy8gV0hZOiBPbmx5IGV4cGFuZC9jb2xsYXBzZSBvbiBmaXJzdCBjb2x1bW4gKGNhcmV0IGljb24pIGNsaWNrLCBub3Qgb24gYWN0aW9uIGljb25zXG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRjZHJUYWJsZS5vbignY2xpY2snLCAndHIuZGV0YWlsZWQgdGQ6Zmlyc3QtY2hpbGQnLCAoZSkgPT4ge1xuICAgICAgICAgICAgY29uc3QgdHIgPSAkKGUudGFyZ2V0KS5jbG9zZXN0KCd0cicpO1xuICAgICAgICAgICAgY29uc3Qgcm93ID0gY2FsbERldGFpbFJlY29yZHMuZGF0YVRhYmxlLnJvdyh0cik7XG5cbiAgICAgICAgICAgIGlmIChyb3cuY2hpbGQuaXNTaG93bigpKSB7XG4gICAgICAgICAgICAgICAgLy8gVGhpcyByb3cgaXMgYWxyZWFkeSBvcGVuIC0gY2xvc2UgaXRcbiAgICAgICAgICAgICAgICByb3cuY2hpbGQuaGlkZSgpO1xuICAgICAgICAgICAgICAgIHRyLnJlbW92ZUNsYXNzKCdzaG93bicpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAvLyBPcGVuIHRoaXMgcm93XG4gICAgICAgICAgICAgICAgcm93LmNoaWxkKGNhbGxEZXRhaWxSZWNvcmRzLnNob3dSZWNvcmRzKHJvdy5kYXRhKCkpKS5zaG93KCk7XG4gICAgICAgICAgICAgICAgdHIuYWRkQ2xhc3MoJ3Nob3duJyk7XG4gICAgICAgICAgICAgICAgcm93LmNoaWxkKCkuZmluZCgnLmRldGFpbC1yZWNvcmQtcm93JykuZWFjaCgoaW5kZXgsIHBsYXllclJvdykgPT4ge1xuICAgICAgICAgICAgICAgICAgICBjb25zdCBpZCA9ICQocGxheWVyUm93KS5hdHRyKCdpZCcpO1xuICAgICAgICAgICAgICAgICAgICByZXR1cm4gbmV3IENEUlBsYXllcihpZCk7XG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgRXh0ZW5zaW9uc0FQSS51cGRhdGVQaG9uZXNSZXByZXNlbnQoJ25lZWQtdXBkYXRlJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIEhhbmRsZSBzZWNvbmQgY2xpY2sgb24gZGVsZXRlIGJ1dHRvbiAoYWZ0ZXIgdHdvLXN0ZXBzLWRlbGV0ZSBjaGFuZ2VzIGljb24gdG8gY2xvc2UpXG4gICAgICAgIC8vIFdIWTogVHdvLXN0ZXBzLWRlbGV0ZSBtZWNoYW5pc20gcHJldmVudHMgYWNjaWRlbnRhbCBkZWxldGlvblxuICAgICAgICAvLyBGaXJzdCBjbGljazogdHJhc2gg4oaSIGNsb3NlIChieSBkZWxldGUtc29tZXRoaW5nLmpzKSwgU2Vjb25kIGNsaWNrOiBleGVjdXRlIGRlbGV0aW9uXG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRjZHJUYWJsZS5vbignY2xpY2snLCAnYS5kZWxldGUtcmVjb3JkOm5vdCgudHdvLXN0ZXBzLWRlbGV0ZSknLCAoZSkgPT4ge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgZS5zdG9wUHJvcGFnYXRpb24oKTsgLy8gUHJldmVudCByb3cgZXhwYW5zaW9uXG5cbiAgICAgICAgICAgIGNvbnN0ICRidXR0b24gPSAkKGUuY3VycmVudFRhcmdldCk7XG4gICAgICAgICAgICBjb25zdCByZWNvcmRJZCA9ICRidXR0b24uYXR0cignZGF0YS1yZWNvcmQtaWQnKTtcblxuICAgICAgICAgICAgaWYgKCFyZWNvcmRJZCkge1xuICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gQWRkIGxvYWRpbmcgc3RhdGVcbiAgICAgICAgICAgICRidXR0b24uYWRkQ2xhc3MoJ2Rpc2FibGVkIGxvYWRpbmcnKTtcblxuICAgICAgICAgICAgLy8gQWx3YXlzIGRlbGV0ZSB3aXRoIHJlY29yZGluZ3MgYW5kIGxpbmtlZCByZWNvcmRzXG4gICAgICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy5kZWxldGVSZWNvcmQocmVjb3JkSWQsICRidXR0b24pO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogUmVzdG9yZSBmaWx0ZXJzIGZyb20gc2F2ZWQgc3RhdGUgYWZ0ZXIgRGF0YVRhYmxlIGluaXRpYWxpemF0aW9uXG4gICAgICogV0hZOiBNdXN0IGJlIGNhbGxlZCBhZnRlciBEYXRhVGFibGUgaXMgY3JlYXRlZCB0byByZXN0b3JlIHNlYXJjaCBhbmQgcGFnZVxuICAgICAqL1xuICAgIHJlc3RvcmVGaWx0ZXJzRnJvbVN0YXRlKCkge1xuICAgICAgICBjb25zdCBzYXZlZFN0YXRlID0gY2FsbERldGFpbFJlY29yZHMubG9hZEZpbHRlcnNTdGF0ZSgpO1xuICAgICAgICBpZiAoIXNhdmVkU3RhdGUpIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFJlc3RvcmUgc2VhcmNoIHRleHQgdG8gaW5wdXQgZmllbGRcbiAgICAgICAgaWYgKHNhdmVkU3RhdGUuc2VhcmNoVGV4dCkge1xuICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuJGdsb2JhbFNlYXJjaC52YWwoc2F2ZWRTdGF0ZS5zZWFyY2hUZXh0KTtcbiAgICAgICAgICAgIC8vIEFwcGx5IHNlYXJjaCB0byBEYXRhVGFibGVcbiAgICAgICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmRhdGFUYWJsZS5zZWFyY2goc2F2ZWRTdGF0ZS5zZWFyY2hUZXh0KTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFJlc3RvcmUgcGFnZSBudW1iZXIgd2l0aCBkZWxheVxuICAgICAgICAvLyBXSFk6IERhdGFUYWJsZSBpZ25vcmVzIHBhZ2UoKSBkdXJpbmcgaW5pdENvbXBsZXRlLCBuZWVkIHNldFRpbWVvdXQgdG8gYWxsb3cgaW5pdGlhbGl6YXRpb24gdG8gZnVsbHkgY29tcGxldGVcbiAgICAgICAgaWYgKHNhdmVkU3RhdGUuY3VycmVudFBhZ2UpIHtcbiAgICAgICAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmRhdGFUYWJsZS5wYWdlKHNhdmVkU3RhdGUuY3VycmVudFBhZ2UpLmRyYXcoZmFsc2UpO1xuICAgICAgICAgICAgfSwgMTAwKTtcbiAgICAgICAgfSBlbHNlIGlmIChzYXZlZFN0YXRlLnNlYXJjaFRleHQpIHtcbiAgICAgICAgICAgIC8vIElmIG9ubHkgc2VhcmNoIHRleHQgZXhpc3RzLCBzdGlsbCBuZWVkIHRvIGRyYXdcbiAgICAgICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmRhdGFUYWJsZS5kcmF3KCk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRGVsZXRlIENEUiByZWNvcmQgdmlhIFJFU1QgQVBJXG4gICAgICogV0hZOiBEZWxldGVzIGJ5IGxpbmtlZGlkIC0gYXV0b21hdGljYWxseSByZW1vdmVzIGVudGlyZSBjb252ZXJzYXRpb24gd2l0aCBhbGwgbGlua2VkIHJlY29yZHNcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gcmVjb3JkSWQgLSBDRFIgbGlua2VkaWQgKGxpa2UgXCJtaWtvcGJ4LTE3NjA3ODQ3OTMuNDYyN1wiKVxuICAgICAqIEBwYXJhbSB7alF1ZXJ5fSAkYnV0dG9uIC0gQnV0dG9uIGVsZW1lbnQgdG8gdXBkYXRlIHN0YXRlXG4gICAgICovXG4gICAgZGVsZXRlUmVjb3JkKHJlY29yZElkLCAkYnV0dG9uKSB7XG4gICAgICAgIC8vIEFsd2F5cyBkZWxldGUgd2l0aCByZWNvcmRpbmcgZmlsZXNcbiAgICAgICAgLy8gV0hZOiBsaW5rZWRpZCBhdXRvbWF0aWNhbGx5IGRlbGV0ZXMgYWxsIGxpbmtlZCByZWNvcmRzIChubyBkZWxldGVMaW5rZWQgcGFyYW1ldGVyIG5lZWRlZClcbiAgICAgICAgQ2RyQVBJLmRlbGV0ZVJlY29yZChyZWNvcmRJZCwgeyBkZWxldGVSZWNvcmRpbmc6IHRydWUgfSwgKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICAkYnV0dG9uLnJlbW92ZUNsYXNzKCdsb2FkaW5nIGRpc2FibGVkJyk7XG5cbiAgICAgICAgICAgIGlmIChyZXNwb25zZSAmJiByZXNwb25zZS5yZXN1bHQgPT09IHRydWUpIHtcbiAgICAgICAgICAgICAgICAvLyBTaWxlbnRseSByZWxvYWQgdGhlIERhdGFUYWJsZSB0byByZWZsZWN0IGNoYW5nZXNcbiAgICAgICAgICAgICAgICAvLyBXSFk6IFZpc3VhbCBmZWVkYmFjayAoZGlzYXBwZWFyaW5nIHJvdykgaXMgZW5vdWdoLCBubyBuZWVkIGZvciBzdWNjZXNzIHRvYXN0XG4gICAgICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuZGF0YVRhYmxlLmFqYXgucmVsb2FkKG51bGwsIGZhbHNlKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgLy8gU2hvdyBlcnJvciBtZXNzYWdlIG9ubHkgb24gZmFpbHVyZVxuICAgICAgICAgICAgICAgIGNvbnN0IGVycm9yTXNnID0gcmVzcG9uc2U/Lm1lc3NhZ2VzPy5lcnJvcj8uWzBdIHx8XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5jZHJfRGVsZXRlRmFpbGVkIHx8XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICdGYWlsZWQgdG8gZGVsZXRlIHJlY29yZCc7XG4gICAgICAgICAgICAgICAgVXNlck1lc3NhZ2Uuc2hvd0Vycm9yKGVycm9yTXNnKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFRvZ2dsZXMgdGhlIHBhZ2luYXRpb24gY29udHJvbHMgdmlzaWJpbGl0eSBiYXNlZCBvbiBkYXRhIHNpemVcbiAgICAgKi9cbiAgICB0b2dnbGVQYWdpbmF0aW9uQ29udHJvbHMoKSB7XG4gICAgICAgIGNvbnN0IGluZm8gPSBjYWxsRGV0YWlsUmVjb3Jkcy5kYXRhVGFibGUucGFnZS5pbmZvKCk7XG4gICAgICAgIGlmIChpbmZvLnBhZ2VzIDw9IDEpIHtcbiAgICAgICAgICAgICQoY2FsbERldGFpbFJlY29yZHMuZGF0YVRhYmxlLnRhYmxlKCkuY29udGFpbmVyKCkpLmZpbmQoJy5kYXRhVGFibGVzX3BhZ2luYXRlJykuaGlkZSgpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgJChjYWxsRGV0YWlsUmVjb3Jkcy5kYXRhVGFibGUudGFibGUoKS5jb250YWluZXIoKSkuZmluZCgnLmRhdGFUYWJsZXNfcGFnaW5hdGUnKS5zaG93KCk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRmV0Y2hlcyBDRFIgbWV0YWRhdGEgKGRhdGUgcmFuZ2UpIHVzaW5nIENkckFQSVxuICAgICAqIFdIWTogTGlnaHR3ZWlnaHQgcmVxdWVzdCByZXR1cm5zIG9ubHkgbWV0YWRhdGEgKGRhdGVzKSwgbm90IGZ1bGwgQ0RSIHJlY29yZHNcbiAgICAgKiBBdm9pZHMgZG91YmxlIHJlcXVlc3Qgb24gcGFnZSBsb2FkXG4gICAgICovXG4gICAgZmV0Y2hMYXRlc3RDRFJEYXRlKCkge1xuICAgICAgICAvLyBDaGVjayBmb3Igc2F2ZWQgc3RhdGUgZmlyc3RcbiAgICAgICAgY29uc3Qgc2F2ZWRTdGF0ZSA9IGNhbGxEZXRhaWxSZWNvcmRzLmxvYWRGaWx0ZXJzU3RhdGUoKTtcblxuICAgICAgICBDZHJBUEkuZ2V0TWV0YWRhdGEoeyBsaW1pdDogMTAwIH0sIChkYXRhKSA9PiB7XG4gICAgICAgICAgICBpZiAoZGF0YSAmJiBkYXRhLl9tZXRhKSB7XG4gICAgICAgICAgICAgICAgUGJ4RGF0ZVRpbWUuc2V0U2VydmVyTWV0YShkYXRhLl9tZXRhKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmIChkYXRhICYmIGRhdGEuaGFzUmVjb3Jkcykge1xuICAgICAgICAgICAgICAgIGNvbnN0IHRvZGF5ID0gUGJ4RGF0ZVRpbWUuc2VydmVyTm93TW9tZW50KCk7XG4gICAgICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuZGF0ZVByZXNldHMgPSBjYWxsRGV0YWlsUmVjb3Jkcy5idWlsZERhdGVQcmVzZXRzKHRvZGF5KTtcbiAgICAgICAgICAgICAgICBjb25zdCBbc3RhcnREYXRlLCBlbmREYXRlXSA9IGNhbGxEZXRhaWxSZWNvcmRzLmdldEluaXRpYWxQZXJpb2Qoc2F2ZWRTdGF0ZSwgZGF0YSwgdG9kYXkpO1xuXG4gICAgICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuaGFzQ0RSUmVjb3JkcyA9IHRydWU7XG4gICAgICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuaW5pdGlhbGl6ZURhdGVSYW5nZVNlbGVjdG9yKHN0YXJ0RGF0ZSwgZW5kRGF0ZSwgdG9kYXkpO1xuXG4gICAgICAgICAgICAgICAgLy8gSW5pdGlhbGl6ZSBEYXRhVGFibGUgb25seSBpZiB3ZSBoYXZlIHJlY29yZHNcbiAgICAgICAgICAgICAgICAvLyBXSFk6IERhdGFUYWJsZSBuZWVkcyBkYXRlIHJhbmdlIHRvIGJlIHNldCBmaXJzdFxuICAgICAgICAgICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmluaXRpYWxpemVEYXRhVGFibGVBbmRIYW5kbGVycygpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAvLyBObyByZWNvcmRzIGluIGRhdGFiYXNlIGF0IGFsbCBvciBBUEkgZXJyb3JcbiAgICAgICAgICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy5oYXNDRFJSZWNvcmRzID0gZmFsc2U7XG4gICAgICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuc2hvd0VtcHR5RGF0YWJhc2VQbGFjZWhvbGRlcigpO1xuICAgICAgICAgICAgICAgIC8vIERvbid0IGluaXRpYWxpemUgRGF0YVRhYmxlIGF0IGFsbCAtIGp1c3Qgc2hvdyBwbGFjZWhvbGRlclxuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0cyBhIHN0eWxlZCBlbXB0eSB0YWJsZSBtZXNzYWdlXG4gICAgICogQHJldHVybnMge3N0cmluZ30gSFRNTCBtZXNzYWdlIGZvciBlbXB0eSB0YWJsZVxuICAgICAqL1xuICAgIGdldEVtcHR5VGFibGVNZXNzYWdlKCkge1xuICAgICAgICAvLyBJZiBkYXRhYmFzZSBpcyBlbXB0eSwgd2UgZG9uJ3Qgc2hvdyB0aGlzIG1lc3NhZ2UgaW4gdGFibGVcbiAgICAgICAgaWYgKCFjYWxsRGV0YWlsUmVjb3Jkcy5oYXNDRFJSZWNvcmRzKSB7XG4gICAgICAgICAgICByZXR1cm4gJyc7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIFNob3cgZmlsdGVyZWQgZW1wdHkgc3RhdGUgbWVzc2FnZVxuICAgICAgICByZXR1cm4gYFxuICAgICAgICA8ZGl2IGNsYXNzPVwidWkgcGxhY2Vob2xkZXIgc2VnbWVudFwiPlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIGljb24gaGVhZGVyXCI+XG4gICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJzZWFyY2ggaWNvblwiPjwvaT5cbiAgICAgICAgICAgICAgICAke2dsb2JhbFRyYW5zbGF0ZS5jZHJfRmlsdGVyZWRFbXB0eVRpdGxlfVxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiaW5saW5lXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIHRleHRcIj5cbiAgICAgICAgICAgICAgICAgICAgJHtnbG9iYWxUcmFuc2xhdGUuY2RyX0ZpbHRlcmVkRW1wdHlEZXNjcmlwdGlvbn1cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICA8L2Rpdj5gO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogU2hvd3MgdGhlIGVtcHR5IGRhdGFiYXNlIHBsYWNlaG9sZGVyIGFuZCBoaWRlcyB0aGUgdGFibGVcbiAgICAgKi9cbiAgICBzaG93RW1wdHlEYXRhYmFzZVBsYWNlaG9sZGVyKCkge1xuICAgICAgICAvLyBIaWRlIHRoZSB0YWJsZSBpdHNlbGYgKERhdGFUYWJsZSB3b24ndCBiZSBpbml0aWFsaXplZClcbiAgICAgICAgY2FsbERldGFpbFJlY29yZHMuJGNkclRhYmxlLmhpZGUoKTtcblxuICAgICAgICAvLyBIaWRlIHNlYXJjaCBhbmQgZGF0ZSBjb250cm9sc1xuICAgICAgICAkKCcjZGF0ZS1yYW5nZS1zZWxlY3RvcicpLmNsb3Nlc3QoJy51aS5yb3cnKS5oaWRlKCk7XG5cbiAgICAgICAgLy8gU2hvdyBwbGFjZWhvbGRlclxuICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy4kZW1wdHlEYXRhYmFzZVBsYWNlaG9sZGVyLnNob3coKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVHJhbnNmb3JtIFJFU1QgQVBJIGdyb3VwZWQgcmVjb3JkcyB0byBEYXRhVGFibGUgcm93IGZvcm1hdFxuICAgICAqIEBwYXJhbSB7QXJyYXl9IHJlc3REYXRhIC0gQXJyYXkgb2YgZ3JvdXBlZCBDRFIgcmVjb3JkcyBmcm9tIFJFU1QgQVBJXG4gICAgICogQHJldHVybnMge0FycmF5fSBBcnJheSBvZiBEYXRhVGFibGUgcm93c1xuICAgICAqL1xuICAgIHRyYW5zZm9ybVJlc3RUb0RhdGFUYWJsZShyZXN0RGF0YSkge1xuICAgICAgICByZXR1cm4gcmVzdERhdGEubWFwKGdyb3VwID0+IHtcbiAgICAgICAgICAgIC8vIENhbGN1bGF0ZSB0aW1pbmcgZGlzcGxheVxuICAgICAgICAgICAgY29uc3QgYmlsbHNlYyA9IGdyb3VwLnRvdGFsQmlsbHNlYyB8fCAwO1xuICAgICAgICAgICAgY29uc3QgdGltZUZvcm1hdCA9IChiaWxsc2VjIDwgMzYwMCkgPyAnbW06c3MnIDogJ0hIOm1tOnNzJztcbiAgICAgICAgICAgIGNvbnN0IHRpbWluZyA9IGJpbGxzZWMgPiAwID8gbW9tZW50LnV0YyhiaWxsc2VjICogMTAwMCkuZm9ybWF0KHRpbWVGb3JtYXQpIDogJyc7XG5cbiAgICAgICAgICAgIC8vIEZvcm1hdCBzdGFydCBkYXRlXG4gICAgICAgICAgICBjb25zdCBmb3JtYXR0ZWREYXRlID0gbW9tZW50KGdyb3VwLnN0YXJ0KS5mb3JtYXQoJ0RELU1NLVlZWVkgSEg6bW06c3MnKTtcblxuICAgICAgICAgICAgLy8gRXh0cmFjdCByZWNvcmRpbmcgcmVjb3JkcyAtIGZpbHRlciBvbmx5IHJlY29yZHMgd2l0aCBhY3R1YWwgcmVjb3JkaW5nIGZpbGVzXG4gICAgICAgICAgICBjb25zdCByZWNvcmRpbmdzID0gKGdyb3VwLnJlY29yZHMgfHwgW10pXG4gICAgICAgICAgICAgICAgLmZpbHRlcihyID0+IHIucmVjb3JkaW5nZmlsZSAmJiByLnJlY29yZGluZ2ZpbGUubGVuZ3RoID4gMClcbiAgICAgICAgICAgICAgICAubWFwKHIgPT4gKHtcbiAgICAgICAgICAgICAgICAgICAgaWQ6IHIuaWQsXG4gICAgICAgICAgICAgICAgICAgIHNyY19udW06IHIuc3JjX251bSxcbiAgICAgICAgICAgICAgICAgICAgc3JjX25hbWU6IHIuc3JjX25hbWUgfHwgJycsXG4gICAgICAgICAgICAgICAgICAgIGRzdF9udW06IHIuZHN0X251bSxcbiAgICAgICAgICAgICAgICAgICAgZHN0X25hbWU6IHIuZHN0X25hbWUgfHwgJycsXG4gICAgICAgICAgICAgICAgICAgIHJlY29yZGluZ2ZpbGU6IHIucmVjb3JkaW5nZmlsZSxcbiAgICAgICAgICAgICAgICAgICAgcGxheWJhY2tfdXJsOiByLnBsYXliYWNrX3VybCwgICAvLyBUb2tlbi1iYXNlZCBVUkwgZm9yIHBsYXliYWNrXG4gICAgICAgICAgICAgICAgICAgIGRvd25sb2FkX3VybDogci5kb3dubG9hZF91cmwgICAgLy8gVG9rZW4tYmFzZWQgVVJMIGZvciBkb3dubG9hZFxuICAgICAgICAgICAgICAgIH0pKTtcblxuICAgICAgICAgICAgLy8gRGV0ZXJtaW5lIENTUyBjbGFzc1xuICAgICAgICAgICAgY29uc3QgaGFzUmVjb3JkaW5ncyA9IHJlY29yZGluZ3MubGVuZ3RoID4gMDtcbiAgICAgICAgICAgIGNvbnN0IGlzQW5zd2VyZWQgPSBncm91cC5kaXNwb3NpdGlvbiA9PT0gJ0FOU1dFUkVEJztcbiAgICAgICAgICAgIGNvbnN0IGR0Um93Q2xhc3MgPSBoYXNSZWNvcmRpbmdzID8gJ2RldGFpbGVkJyA6ICd1aSc7XG4gICAgICAgICAgICBjb25zdCBuZWdhdGl2ZUNsYXNzID0gaXNBbnN3ZXJlZCA/ICcnIDogJyBuZWdhdGl2ZSc7XG5cbiAgICAgICAgICAgIC8vIENvbGxlY3QgdW5pcXVlIHZlcmJvc2UgY2FsbCBJRHNcbiAgICAgICAgICAgIGNvbnN0IGlkcyA9IFsuLi5uZXcgU2V0KFxuICAgICAgICAgICAgICAgIChncm91cC5yZWNvcmRzIHx8IFtdKVxuICAgICAgICAgICAgICAgICAgICAubWFwKHIgPT4gci52ZXJib3NlX2NhbGxfaWQpXG4gICAgICAgICAgICAgICAgICAgIC5maWx0ZXIoaWQgPT4gaWQgJiYgaWQubGVuZ3RoID4gMClcbiAgICAgICAgICAgICldLmpvaW4oJyYnKTtcblxuICAgICAgICAgICAgLy8gUmV0dXJuIERhdGFUYWJsZSByb3cgZm9ybWF0XG4gICAgICAgICAgICAvLyBEYXRhVGFibGVzIG5lZWRzIGJvdGggYXJyYXkgaW5kaWNlcyBBTkQgc3BlY2lhbCBwcm9wZXJ0aWVzXG4gICAgICAgICAgICBjb25zdCByb3cgPSBbXG4gICAgICAgICAgICAgICAgZm9ybWF0dGVkRGF0ZSwgICAgICAgICAgICAgIC8vIDA6IGRhdGVcbiAgICAgICAgICAgICAgICBncm91cC5zcmNfbnVtLCAgICAgICAgICAgICAgLy8gMTogc291cmNlIG51bWJlclxuICAgICAgICAgICAgICAgIGdyb3VwLmRzdF9udW0gfHwgZ3JvdXAuZGlkLCAvLyAyOiBkZXN0aW5hdGlvbiBudW1iZXIgb3IgRElEXG4gICAgICAgICAgICAgICAgdGltaW5nLCAgICAgICAgICAgICAgICAgICAgIC8vIDM6IGR1cmF0aW9uXG4gICAgICAgICAgICAgICAgcmVjb3JkaW5ncywgICAgICAgICAgICAgICAgIC8vIDQ6IHJlY29yZGluZyByZWNvcmRzIGFycmF5XG4gICAgICAgICAgICAgICAgZ3JvdXAuZGlzcG9zaXRpb24sICAgICAgICAgIC8vIDU6IGRpc3Bvc2l0aW9uXG4gICAgICAgICAgICAgICAgZ3JvdXAuc3JjX25hbWUgfHwgJycsICAgICAgIC8vIDY6IHNvdXJjZSBjYWxsZXIgbmFtZSBmcm9tIENEUlxuICAgICAgICAgICAgICAgIGdyb3VwLmRzdF9uYW1lIHx8ICcnICAgICAgICAvLyA3OiBkZXN0aW5hdGlvbiBjYWxsZXIgbmFtZSBmcm9tIENEUlxuICAgICAgICAgICAgXTtcblxuICAgICAgICAgICAgLy8gQWRkIERhdGFUYWJsZXMgc3BlY2lhbCBwcm9wZXJ0aWVzXG4gICAgICAgICAgICByb3cuRFRfUm93SWQgPSBncm91cC5saW5rZWRpZDtcbiAgICAgICAgICAgIHJvdy5EVF9Sb3dDbGFzcyA9IGR0Um93Q2xhc3MgKyBuZWdhdGl2ZUNsYXNzO1xuICAgICAgICAgICAgcm93LmlkcyA9IGlkczsgLy8gU3RvcmUgcmF3IElEcyB3aXRob3V0IGVuY29kaW5nIC0gZW5jb2Rpbmcgd2lsbCBiZSBhcHBsaWVkIHdoZW4gYnVpbGRpbmcgVVJMXG5cbiAgICAgICAgICAgIHJldHVybiByb3c7XG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTaG93cyBhIHNldCBvZiBjYWxsIHJlY29yZHMgd2hlbiBhIHJvdyBpcyBjbGlja2VkLlxuICAgICAqIEBwYXJhbSB7QXJyYXl9IGRhdGEgLSBUaGUgcm93IGRhdGEuXG4gICAgICogQHJldHVybnMge3N0cmluZ30gVGhlIEhUTUwgcmVwcmVzZW50YXRpb24gb2YgdGhlIGNhbGwgcmVjb3Jkcy5cbiAgICAgKi9cbiAgICBzaG93UmVjb3JkcyhkYXRhKSB7XG4gICAgICAgIGxldCBodG1sUGxheWVyID0gJzx0YWJsZSBjbGFzcz1cInVpIHZlcnkgYmFzaWMgdGFibGUgY2RyLXBsYXllclwiPjx0Ym9keT4nO1xuICAgICAgICBkYXRhWzRdLmZvckVhY2goKHJlY29yZCwgaSkgPT4ge1xuICAgICAgICAgICAgaWYgKGkgPiAwKSB7XG4gICAgICAgICAgICAgICAgaHRtbFBsYXllciArPSAnPHRkPjx0cj48L3RyPjwvdGQ+JztcbiAgICAgICAgICAgICAgICBodG1sUGxheWVyICs9ICc8dGQ+PHRyPjwvdHI+PC90ZD4nO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKHJlY29yZC5yZWNvcmRpbmdmaWxlID09PSB1bmRlZmluZWRcbiAgICAgICAgICAgICAgICB8fCByZWNvcmQucmVjb3JkaW5nZmlsZSA9PT0gbnVsbFxuICAgICAgICAgICAgICAgIHx8IHJlY29yZC5yZWNvcmRpbmdmaWxlLmxlbmd0aCA9PT0gMCkge1xuXG4gICAgICAgICAgICAgICAgaHRtbFBsYXllciArPSBgXG5cbjx0ciBjbGFzcz1cImRldGFpbC1yZWNvcmQtcm93IGRpc2FibGVkXCIgaWQ9XCIke3JlY29yZC5pZH1cIj5cbiAgIFx0PHRkIGNsYXNzPVwib25lIHdpZGVcIj48L3RkPlxuICAgXHQ8dGQgY2xhc3M9XCJvbmUgd2lkZSByaWdodCBhbGlnbmVkXCI+XG4gICBcdFx0PGkgY2xhc3M9XCJ1aSBpY29uIHBsYXlcIj48L2k+XG5cdCAgIFx0PGF1ZGlvIHByZWxvYWQ9XCJtZXRhZGF0YVwiIGlkPVwiYXVkaW8tcGxheWVyLSR7cmVjb3JkLmlkfVwiIHNyYz1cIlwiPjwvYXVkaW8+XG5cdDwvdGQ+XG4gICAgPHRkIGNsYXNzPVwiZml2ZSB3aWRlXCI+XG4gICAgXHQ8ZGl2IGNsYXNzPVwidWkgcmFuZ2UgY2RyLXBsYXllclwiIGRhdGEtdmFsdWU9XCIke3JlY29yZC5pZH1cIj48L2Rpdj5cbiAgICA8L3RkPlxuICAgIDx0ZCBjbGFzcz1cIm9uZSB3aWRlXCI+PHNwYW4gY2xhc3M9XCJjZHItZHVyYXRpb25cIj48L3NwYW4+PC90ZD5cbiAgICA8dGQgY2xhc3M9XCJvbmUgd2lkZVwiPlxuICAgIFx0PGkgY2xhc3M9XCJ1aSBpY29uIGRvd25sb2FkXCIgZGF0YS12YWx1ZT1cIlwiPjwvaT5cbiAgICA8L3RkPlxuICAgIDx0ZCBjbGFzcz1cInJpZ2h0IGFsaWduZWRcIj48c3BhbiBjbGFzcz1cIm5lZWQtdXBkYXRlXCIgZGF0YS1jZHItbmFtZT1cIiR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKHJlY29yZC5zcmNfbmFtZSB8fCAnJyl9XCI+JHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwocmVjb3JkLnNyY19udW0pfTwvc3Bhbj48L3RkPlxuICAgIDx0ZCBjbGFzcz1cIm9uZSB3aWRlIGNlbnRlciBhbGlnbmVkXCI+PGkgY2xhc3M9XCJpY29uIGV4Y2hhbmdlXCI+PC9pPjwvdGQ+XG4gICBcdDx0ZCBjbGFzcz1cImxlZnQgYWxpZ25lZFwiPjxzcGFuIGNsYXNzPVwibmVlZC11cGRhdGVcIiBkYXRhLWNkci1uYW1lPVwiJHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwocmVjb3JkLmRzdF9uYW1lIHx8ICcnKX1cIj4ke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChyZWNvcmQuZHN0X251bSl9PC9zcGFuPjwvdGQ+XG48L3RyPmA7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIC8vIFVzZSB0b2tlbi1iYXNlZCBVUkxzIGluc3RlYWQgb2YgZGlyZWN0IGZpbGUgcGF0aHNcbiAgICAgICAgICAgICAgICAvLyBXSFk6IFNlY3VyaXR5IC0gaGlkZXMgYWN0dWFsIGZpbGUgcGF0aHMgZnJvbSB1c2VyXG4gICAgICAgICAgICAgICAgLy8gVHdvIHNlcGFyYXRlIGVuZHBvaW50czogOnBsYXliYWNrIChpbmxpbmUpIGFuZCA6ZG93bmxvYWQgKGZpbGUpXG4gICAgICAgICAgICAgICAgY29uc3QgcGxheWJhY2tVcmwgPSByZWNvcmQucGxheWJhY2tfdXJsIHx8ICcnO1xuICAgICAgICAgICAgICAgIGNvbnN0IGRvd25sb2FkVXJsID0gcmVjb3JkLmRvd25sb2FkX3VybCB8fCAnJztcblxuICAgICAgICAgICAgICAgIGh0bWxQbGF5ZXIgKz0gYFxuXG48dHIgY2xhc3M9XCJkZXRhaWwtcmVjb3JkLXJvd1wiIGlkPVwiJHtyZWNvcmQuaWR9XCI+XG4gICBcdDx0ZCBjbGFzcz1cIm9uZSB3aWRlXCI+PC90ZD5cbiAgIFx0PHRkIGNsYXNzPVwib25lIHdpZGUgcmlnaHQgYWxpZ25lZFwiPlxuICAgXHRcdDxpIGNsYXNzPVwidWkgaWNvbiBwbGF5XCI+PC9pPlxuXHQgICBcdDxhdWRpbyBwcmVsb2FkPVwibWV0YWRhdGFcIiBpZD1cImF1ZGlvLXBsYXllci0ke3JlY29yZC5pZH1cIiBzcmM9XCIke3BsYXliYWNrVXJsfVwiPjwvYXVkaW8+XG5cdDwvdGQ+XG4gICAgPHRkIGNsYXNzPVwiZml2ZSB3aWRlXCI+XG4gICAgXHQ8ZGl2IGNsYXNzPVwidWkgcmFuZ2UgY2RyLXBsYXllclwiIGRhdGEtdmFsdWU9XCIke3JlY29yZC5pZH1cIj48L2Rpdj5cbiAgICA8L3RkPlxuICAgIDx0ZCBjbGFzcz1cIm9uZSB3aWRlXCI+PHNwYW4gY2xhc3M9XCJjZHItZHVyYXRpb25cIj48L3NwYW4+PC90ZD5cbiAgICA8dGQgY2xhc3M9XCJvbmUgd2lkZVwiPlxuICAgIFx0PGRpdiBjbGFzcz1cInVpIGNvbXBhY3QgaWNvbiB0b3AgbGVmdCBwb2ludGluZyBkcm9wZG93biBkb3dubG9hZC1mb3JtYXQtZHJvcGRvd25cIiBkYXRhLWRvd25sb2FkLXVybD1cIiR7ZG93bmxvYWRVcmx9XCI+XG4gICAgXHRcdDxpIGNsYXNzPVwiZG93bmxvYWQgaWNvblwiPjwvaT5cbiAgICBcdFx0PGRpdiBjbGFzcz1cIm1lbnVcIj5cbiAgICBcdFx0XHQ8ZGl2IGNsYXNzPVwiaXRlbVwiIGRhdGEtZm9ybWF0PVwid2VibVwiPldlYk0gKE9wdXMpPC9kaXY+XG4gICAgXHRcdFx0PGRpdiBjbGFzcz1cIml0ZW1cIiBkYXRhLWZvcm1hdD1cIm1wM1wiPk1QMzwvZGl2PlxuICAgIFx0XHRcdDxkaXYgY2xhc3M9XCJpdGVtXCIgZGF0YS1mb3JtYXQ9XCJ3YXZcIj5XQVY8L2Rpdj5cbiAgICBcdFx0XHQ8ZGl2IGNsYXNzPVwiaXRlbVwiIGRhdGEtZm9ybWF0PVwib2dnXCI+T0dHIChPcHVzKTwvZGl2PlxuICAgIFx0XHQ8L2Rpdj5cbiAgICBcdDwvZGl2PlxuICAgIDwvdGQ+XG4gICAgPHRkIGNsYXNzPVwicmlnaHQgYWxpZ25lZFwiPjxzcGFuIGNsYXNzPVwibmVlZC11cGRhdGVcIiBkYXRhLWNkci1uYW1lPVwiJHtTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwocmVjb3JkLnNyY19uYW1lIHx8ICcnKX1cIj4ke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChyZWNvcmQuc3JjX251bSl9PC9zcGFuPjwvdGQ+XG4gICAgPHRkIGNsYXNzPVwib25lIHdpZGUgY2VudGVyIGFsaWduZWRcIj48aSBjbGFzcz1cImljb24gZXhjaGFuZ2VcIj48L2k+PC90ZD5cbiAgIFx0PHRkIGNsYXNzPVwibGVmdCBhbGlnbmVkXCI+PHNwYW4gY2xhc3M9XCJuZWVkLXVwZGF0ZVwiIGRhdGEtY2RyLW5hbWU9XCIke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChyZWNvcmQuZHN0X25hbWUgfHwgJycpfVwiPiR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKHJlY29yZC5kc3RfbnVtKX08L3NwYW4+PC90ZD5cbjwvdHI+YDtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIGh0bWxQbGF5ZXIgKz0gJzwvdGJvZHk+PC90YWJsZT4nO1xuICAgICAgICByZXR1cm4gaHRtbFBsYXllcjtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0cyB0aGUgcGFnZSBsZW5ndGggZm9yIERhdGFUYWJsZSwgY29uc2lkZXJpbmcgdXNlcidzIHNhdmVkIHByZWZlcmVuY2VcbiAgICAgKiBAcmV0dXJucyB7bnVtYmVyfVxuICAgICAqL1xuICAgIGdldFBhZ2VMZW5ndGgoKSB7XG4gICAgICAgIC8vIEdldCB0aGUgdXNlcidzIHNhdmVkIHZhbHVlIG9yIHVzZSB0aGUgYXV0b21hdGljYWxseSBjYWxjdWxhdGVkIHZhbHVlIGlmIG5vbmUgZXhpc3RzXG4gICAgICAgIGNvbnN0IHNhdmVkUGFnZUxlbmd0aCA9IGxvY2FsU3RvcmFnZS5nZXRJdGVtKCdjZHJUYWJsZVBhZ2VMZW5ndGgnKTtcbiAgICAgICAgcmV0dXJuIHNhdmVkUGFnZUxlbmd0aCA/IHBhcnNlSW50KHNhdmVkUGFnZUxlbmd0aCwgMTApIDogY2FsbERldGFpbFJlY29yZHMuY2FsY3VsYXRlUGFnZUxlbmd0aCgpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDYWxjdWxhdGVzIHRoZSBudW1iZXIgb2Ygcm93cyB0aGF0IGNhbiBmaXQgb24gYSBwYWdlIGJhc2VkIG9uIHRoZSBjdXJyZW50IHdpbmRvdyBoZWlnaHQuXG4gICAgICogRHluYW1pY2FsbHkgbWVhc3VyZXMgdGhlIGFjdHVhbCBvdmVyaGVhZCBmcm9tIERPTSBlbGVtZW50cyBpbnN0ZWFkIG9mIHVzaW5nIGEgaGFyZGNvZGVkIGVzdGltYXRlLlxuICAgICAqIEByZXR1cm5zIHtudW1iZXJ9XG4gICAgICovXG4gICAgY2FsY3VsYXRlUGFnZUxlbmd0aCgpIHtcbiAgICAgICAgLy8gTWVhc3VyZSBhY3R1YWwgcm93IGhlaWdodCBmcm9tIHJlbmRlcmVkIHJvdywgZmFsbGJhY2sgdG8gY29tcGFjdCB0YWJsZSBkZWZhdWx0ICh+MzZweClcbiAgICAgICAgbGV0IHJvd0hlaWdodCA9IGNhbGxEZXRhaWxSZWNvcmRzLiRjZHJUYWJsZS5maW5kKCd0Ym9keSA+IHRyJykuZmlyc3QoKS5vdXRlckhlaWdodCgpIHx8IDM2O1xuXG4gICAgICAgIC8vIENhbGN1bGF0ZSBvdmVyaGVhZCBkeW5hbWljYWxseSBmcm9tIHRoZSB0YWJsZSdzIHBvc2l0aW9uIGluIHRoZSBwYWdlXG4gICAgICAgIGNvbnN0IHdpbmRvd0hlaWdodCA9IHdpbmRvdy5pbm5lckhlaWdodDtcbiAgICAgICAgbGV0IG92ZXJoZWFkID0gNDAwOyAvLyBzYWZlIGZhbGxiYWNrXG4gICAgICAgIGNvbnN0IHRhYmxlRWwgPSBjYWxsRGV0YWlsUmVjb3Jkcy4kY2RyVGFibGUuZ2V0KDApO1xuICAgICAgICBpZiAodGFibGVFbCkge1xuICAgICAgICAgICAgY29uc3QgdGhlYWQgPSBjYWxsRGV0YWlsUmVjb3Jkcy4kY2RyVGFibGUuZmluZCgndGhlYWQnKTtcbiAgICAgICAgICAgIGNvbnN0IHRoZWFkSGVpZ2h0ID0gdGhlYWQubGVuZ3RoID8gdGhlYWQub3V0ZXJIZWlnaHQoKSA6IDM4O1xuICAgICAgICAgICAgY29uc3QgdGFibGVUb3AgPSB0YWJsZUVsLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpLnRvcDtcblxuICAgICAgICAgICAgLy8gU3BhY2UgYmVsb3c6IHBhZ2luYXRpb24oNTApICsgaW5mbyBiYXIoMzApICsgc2VnbWVudCBwYWRkaW5nKDE0KSArIHZlcnNpb24gZm9vdGVyKDM1KSArIG1hcmdpbnMoMTApXG4gICAgICAgICAgICBjb25zdCBib3R0b21SZXNlcnZlID0gMTM5O1xuXG4gICAgICAgICAgICBvdmVyaGVhZCA9IHRhYmxlVG9wICsgdGhlYWRIZWlnaHQgKyBib3R0b21SZXNlcnZlO1xuICAgICAgICB9XG5cbiAgICAgICAgcmV0dXJuIE1hdGgubWF4KE1hdGguZmxvb3IoKHdpbmRvd0hlaWdodCAtIG92ZXJoZWFkKSAvIHJvd0hlaWdodCksIDUpO1xuICAgIH0sXG4gICAgLyoqXG4gICAgICogQnVpbGRzIHRoZSBwcmVzZXQgcGVyaW9kcyBvZiB0aGUgZGF0ZSBwaWNrZXIuXG4gICAgICogQHBhcmFtIHttb21lbnQuTW9tZW50fSB0b2RheSAtIEN1cnJlbnQgUEJYIHRpbWUgKHdhbGwgY2xvY2spXG4gICAgICogQHJldHVybnMge09iamVjdDxzdHJpbmcsIHtsYWJlbDogc3RyaW5nLCByYW5nZTogbW9tZW50Lk1vbWVudFtdfT59XG4gICAgICovXG4gICAgYnVpbGREYXRlUHJlc2V0cyh0b2RheSkge1xuICAgICAgICBjb25zdCBkYXkgPSAoKSA9PiB0b2RheS5jbG9uZSgpO1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgdG9kYXk6IHsgbGFiZWw6IGdsb2JhbFRyYW5zbGF0ZS5jYWxfVG9kYXksIHJhbmdlOiBbZGF5KCksIGRheSgpXSB9LFxuICAgICAgICAgICAgeWVzdGVyZGF5OiB7XG4gICAgICAgICAgICAgICAgbGFiZWw6IGdsb2JhbFRyYW5zbGF0ZS5jYWxfWWVzdGVyZGF5LFxuICAgICAgICAgICAgICAgIHJhbmdlOiBbZGF5KCkuc3VidHJhY3QoMSwgJ2RheXMnKSwgZGF5KCkuc3VidHJhY3QoMSwgJ2RheXMnKV0sXG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgbGFzdFdlZWs6IHsgbGFiZWw6IGdsb2JhbFRyYW5zbGF0ZS5jYWxfTGFzdFdlZWssIHJhbmdlOiBbZGF5KCkuc3VidHJhY3QoNiwgJ2RheXMnKSwgZGF5KCldIH0sXG4gICAgICAgICAgICBsYXN0MzBEYXlzOiB7IGxhYmVsOiBnbG9iYWxUcmFuc2xhdGUuY2FsX0xhc3QzMERheXMsIHJhbmdlOiBbZGF5KCkuc3VidHJhY3QoMjksICdkYXlzJyksIGRheSgpXSB9LFxuICAgICAgICAgICAgdGhpc01vbnRoOiB7IGxhYmVsOiBnbG9iYWxUcmFuc2xhdGUuY2FsX1RoaXNNb250aCwgcmFuZ2U6IFtkYXkoKS5zdGFydE9mKCdtb250aCcpLCBkYXkoKS5lbmRPZignbW9udGgnKV0gfSxcbiAgICAgICAgICAgIGxhc3RNb250aDoge1xuICAgICAgICAgICAgICAgIGxhYmVsOiBnbG9iYWxUcmFuc2xhdGUuY2FsX0xhc3RNb250aCxcbiAgICAgICAgICAgICAgICByYW5nZTogW2RheSgpLnN1YnRyYWN0KDEsICdtb250aCcpLnN0YXJ0T2YoJ21vbnRoJyksIGRheSgpLnN1YnRyYWN0KDEsICdtb250aCcpLmVuZE9mKCdtb250aCcpXSxcbiAgICAgICAgICAgIH0sXG4gICAgICAgIH07XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENob29zZXMgdGhlIHBlcmlvZCBzaG93biBvbiBsb2FkOiB0aGUgc2F2ZWQgcHJlc2V0IHJlY2FsY3VsYXRlZCBmb3IgdG9kYXksIHRoZSBzYXZlZCBkYXRlcyxcbiAgICAgKiBvciB0aGUgZGF0ZXMgb2YgdGhlIGxhc3QgcmVjb3JkcyAoYWxzbyB3aGVuIHRoZXkgd2VyZSB0aGUgc2F2ZWQgc291cmNlLCBzbyB0aGF0IG5ldyBjYWxsc1xuICAgICAqIHNob3cgdXApLiBCb3RoIGVuZHMgYXJlIGxpbWl0ZWQgdG8gdGhlIFBCWCB0b2RheVxuICAgICAqIFdIWTogdGhlIHBpY2tlciBsaW1pdHMgb25seSB0aGUgZW5kLCBhbmQgYSBzdGFydCBpbiB0aGUgZnV0dXJlIGdpdmVzIGFuIGVtcHR5IGxpc3RcbiAgICAgKiB0aGF0IHRoZSBzYXZlZCBzdGF0ZSB3b3VsZCBrZWVwIGFmdGVyIGV2ZXJ5IHJlbG9hZFxuICAgICAqIEBwYXJhbSB7T2JqZWN0fG51bGx9IHNhdmVkU3RhdGUgLSBGaWx0ZXIgc3RhdGUgZnJvbSBzZXNzaW9uU3RvcmFnZVxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBtZXRhZGF0YSAtIGdldE1ldGFkYXRhIHJlc3BvbnNlIGRhdGFcbiAgICAgKiBAcGFyYW0ge21vbWVudC5Nb21lbnR9IHRvZGF5IC0gQ3VycmVudCBQQlggdGltZSAod2FsbCBjbG9jaylcbiAgICAgKiBAcmV0dXJucyB7bW9tZW50Lk1vbWVudFtdfSBTdGFydCBhbmQgZW5kIGRhdGVzXG4gICAgICovXG4gICAgZ2V0SW5pdGlhbFBlcmlvZChzYXZlZFN0YXRlLCBtZXRhZGF0YSwgdG9kYXkpIHtcbiAgICAgICAgY29uc3QgbGFzdERheSA9IHRvZGF5LmNsb25lKCkuZW5kT2YoJ2RheScpO1xuICAgICAgICBjb25zdCBsaW1pdCA9IChyYW5nZSkgPT4gcmFuZ2UubWFwKChkYXRlKSA9PiBtb21lbnQubWluKGRhdGUuY2xvbmUoKSwgbGFzdERheSkpO1xuICAgICAgICBjb25zdCBjYW5kaWRhdGVzID0gW107XG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmFjdGl2ZVByZXNldEtleSA9IG51bGw7XG5cbiAgICAgICAgY29uc3QgcHJlc2V0ID0gc2F2ZWRTdGF0ZSAmJiBjYWxsRGV0YWlsUmVjb3Jkcy5kYXRlUHJlc2V0c1tzYXZlZFN0YXRlLnByZXNldEtleV07XG4gICAgICAgIGlmIChwcmVzZXQpIHtcbiAgICAgICAgICAgIGNhbmRpZGF0ZXMucHVzaCh7IHJhbmdlOiBwcmVzZXQucmFuZ2UsIHByZXNldEtleTogc2F2ZWRTdGF0ZS5wcmVzZXRLZXkgfSk7XG4gICAgICAgIH0gZWxzZSBpZiAoc2F2ZWRTdGF0ZSAmJiBzYXZlZFN0YXRlLnByZXNldEtleSAhPT0gY2FsbERldGFpbFJlY29yZHMuUkVDRU5UX1BFUklPRF9LRVlcbiAgICAgICAgICAgICYmIHNhdmVkU3RhdGUuZGF0ZUZyb20gJiYgc2F2ZWRTdGF0ZS5kYXRlVG8pIHtcbiAgICAgICAgICAgIGNhbmRpZGF0ZXMucHVzaCh7XG4gICAgICAgICAgICAgICAgcmFuZ2U6IFttb21lbnQoc2F2ZWRTdGF0ZS5kYXRlRnJvbSwgJ1lZWVktTU0tREQnLCB0cnVlKSwgbW9tZW50KHNhdmVkU3RhdGUuZGF0ZVRvLCAnWVlZWS1NTS1ERCcsIHRydWUpXSxcbiAgICAgICAgICAgICAgICBwcmVzZXRLZXk6IG51bGwsXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgICBjYW5kaWRhdGVzLnB1c2goe1xuICAgICAgICAgICAgcmFuZ2U6IFttb21lbnQobWV0YWRhdGEuZWFybGllc3REYXRlKSwgbW9tZW50KG1ldGFkYXRhLmxhdGVzdERhdGUpXSxcbiAgICAgICAgICAgIHByZXNldEtleTogY2FsbERldGFpbFJlY29yZHMuUkVDRU5UX1BFUklPRF9LRVksXG4gICAgICAgIH0pO1xuXG4gICAgICAgIGZvciAoY29uc3QgY2FuZGlkYXRlIG9mIGNhbmRpZGF0ZXMpIHtcbiAgICAgICAgICAgIGNvbnN0IFtzdGFydCwgZW5kXSA9IGNhbmRpZGF0ZS5yYW5nZTtcbiAgICAgICAgICAgIGlmIChzdGFydC5pc1ZhbGlkKCkgJiYgZW5kLmlzVmFsaWQoKSAmJiAhc3RhcnQuaXNBZnRlcihlbmQsICdkYXknKSkge1xuICAgICAgICAgICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmFjdGl2ZVByZXNldEtleSA9IGNhbmRpZGF0ZS5wcmVzZXRLZXk7XG4gICAgICAgICAgICAgICAgcmV0dXJuIGxpbWl0KGNhbmRpZGF0ZS5yYW5nZSk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgcmV0dXJuIFt0b2RheS5jbG9uZSgpLCB0b2RheS5jbG9uZSgpXTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZXMgdGhlIGRhdGUgcmFuZ2Ugc2VsZWN0b3IuXG4gICAgICogQHBhcmFtIHttb21lbnQuTW9tZW50fSBzdGFydERhdGUgLSBGaXJzdCBkYXkgb2YgdGhlIHNob3duIHBlcmlvZFxuICAgICAqIEBwYXJhbSB7bW9tZW50Lk1vbWVudH0gZW5kRGF0ZSAtIExhc3QgZGF5IG9mIHRoZSBzaG93biBwZXJpb2RcbiAgICAgKiBAcGFyYW0ge21vbWVudC5Nb21lbnR9IHRvZGF5IC0gQ3VycmVudCBQQlggdGltZSAod2FsbCBjbG9jayk6IHByZXNldHMgYW5kIHRoZSBsYXRlc3Qgc2VsZWN0YWJsZSBkYXlcbiAgICAgKi9cbiAgICBpbml0aWFsaXplRGF0ZVJhbmdlU2VsZWN0b3Ioc3RhcnREYXRlLCBlbmREYXRlLCB0b2RheSkge1xuICAgICAgICBjb25zdCBvcHRpb25zID0ge307XG5cbiAgICAgICAgb3B0aW9ucy5yYW5nZXMgPSB7fTtcbiAgICAgICAgT2JqZWN0LnZhbHVlcyhjYWxsRGV0YWlsUmVjb3Jkcy5kYXRlUHJlc2V0cykuZm9yRWFjaCgocHJlc2V0KSA9PiB7XG4gICAgICAgICAgICBvcHRpb25zLnJhbmdlc1twcmVzZXQubGFiZWxdID0gcHJlc2V0LnJhbmdlLm1hcCgoZGF0ZSkgPT4gZGF0ZS5jbG9uZSgpKTtcbiAgICAgICAgfSk7XG4gICAgICAgIG9wdGlvbnMuYWx3YXlzU2hvd0NhbGVuZGFycyA9IHRydWU7XG4gICAgICAgIG9wdGlvbnMuYXV0b1VwZGF0ZUlucHV0ID0gdHJ1ZTtcbiAgICAgICAgb3B0aW9ucy5saW5rZWRDYWxlbmRhcnMgPSB0cnVlO1xuICAgICAgICBvcHRpb25zLm1heERhdGUgPSB0b2RheS5jbG9uZSgpLmVuZE9mKCdkYXknKTtcbiAgICAgICAgb3B0aW9ucy5sb2NhbGUgPSB7XG4gICAgICAgICAgICBmb3JtYXQ6ICdERC9NTS9ZWVlZJyxcbiAgICAgICAgICAgIHNlcGFyYXRvcjogJyAtICcsXG4gICAgICAgICAgICBhcHBseUxhYmVsOiBnbG9iYWxUcmFuc2xhdGUuY2FsX0FwcGx5QnRuLFxuICAgICAgICAgICAgY2FuY2VsTGFiZWw6IGdsb2JhbFRyYW5zbGF0ZS5jYWxfQ2FuY2VsQnRuLFxuICAgICAgICAgICAgZnJvbUxhYmVsOiBnbG9iYWxUcmFuc2xhdGUuY2FsX2Zyb20sXG4gICAgICAgICAgICB0b0xhYmVsOiBnbG9iYWxUcmFuc2xhdGUuY2FsX3RvLFxuICAgICAgICAgICAgY3VzdG9tUmFuZ2VMYWJlbDogZ2xvYmFsVHJhbnNsYXRlLmNhbF9DdXN0b21QZXJpb2QsXG4gICAgICAgICAgICBkYXlzT2ZXZWVrOiBTZW1hbnRpY0xvY2FsaXphdGlvbi5jYWxlbmRhclRleHQuZGF5cyxcbiAgICAgICAgICAgIG1vbnRoTmFtZXM6IFNlbWFudGljTG9jYWxpemF0aW9uLmNhbGVuZGFyVGV4dC5tb250aHMsXG4gICAgICAgICAgICBmaXJzdERheTogMSxcbiAgICAgICAgfTtcblxuICAgICAgICBvcHRpb25zLnN0YXJ0RGF0ZSA9IHN0YXJ0RGF0ZS5jbG9uZSgpLnN0YXJ0T2YoJ2RheScpO1xuICAgICAgICBvcHRpb25zLmVuZERhdGUgPSBlbmREYXRlLmNsb25lKCkuZW5kT2YoJ2RheScpO1xuXG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLiRkYXRlUmFuZ2VTZWxlY3Rvci5kYXRlcmFuZ2VwaWNrZXIoXG4gICAgICAgICAgICBvcHRpb25zLFxuICAgICAgICAgICAgY2FsbERldGFpbFJlY29yZHMuY2JEYXRlUmFuZ2VTZWxlY3Rvck9uU2VsZWN0LFxuICAgICAgICApO1xuXG4gICAgICAgIC8vIE5vdGU6IERvbid0IGNhbGwgYXBwbHlGaWx0ZXIgaGVyZSAtIERhdGFUYWJsZSBpcyBub3QgaW5pdGlhbGl6ZWQgeWV0XG4gICAgICAgIC8vIERhdGFUYWJsZSB3aWxsIGxvYWQgZGF0YSBhdXRvbWF0aWNhbGx5IGFmdGVyIGluaXRpYWxpemF0aW9uXG4gICAgfSxcblxuXG4gICAgLyoqXG4gICAgICogSGFuZGxlcyB0aGUgZGF0ZSByYW5nZSBzZWxlY3RvciBzZWxlY3QgZXZlbnQuXG4gICAgICogQHBhcmFtIHttb21lbnQuTW9tZW50fSBzdGFydCAtIFRoZSBzdGFydCBkYXRlLlxuICAgICAqIEBwYXJhbSB7bW9tZW50Lk1vbWVudH0gZW5kIC0gVGhlIGVuZCBkYXRlLlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBsYWJlbCAtIFRoZSBsYWJlbC5cbiAgICAgKi9cbiAgICBjYkRhdGVSYW5nZVNlbGVjdG9yT25TZWxlY3Qoc3RhcnQsIGVuZCwgbGFiZWwpIHtcbiAgICAgICAgY2FsbERldGFpbFJlY29yZHMuYWN0aXZlUHJlc2V0S2V5ID0gT2JqZWN0LmtleXMoY2FsbERldGFpbFJlY29yZHMuZGF0ZVByZXNldHMpXG4gICAgICAgICAgICAuZmluZCgoa2V5KSA9PiBjYWxsRGV0YWlsUmVjb3Jkcy5kYXRlUHJlc2V0c1trZXldLmxhYmVsID09PSBsYWJlbCkgfHwgbnVsbDtcbiAgICAgICAgLy8gT25seSBwYXNzIHNlYXJjaCBrZXl3b3JkLCBkYXRlcyBhcmUgcmVhZCBkaXJlY3RseSBmcm9tIGRhdGUgcmFuZ2Ugc2VsZWN0b3JcbiAgICAgICAgY2FsbERldGFpbFJlY29yZHMuYXBwbHlGaWx0ZXIoY2FsbERldGFpbFJlY29yZHMuJGdsb2JhbFNlYXJjaC52YWwoKSk7XG4gICAgICAgIC8vIFN0YXRlIHdpbGwgYmUgc2F2ZWQgYXV0b21hdGljYWxseSBpbiBkcmF3IGV2ZW50IGFmdGVyIGZpbHRlciBpcyBhcHBsaWVkXG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEFwcGxpZXMgdGhlIGZpbHRlciB0byB0aGUgZGF0YSB0YWJsZS5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRoZSBmaWx0ZXIgdGV4dC5cbiAgICAgKi9cbiAgICBhcHBseUZpbHRlcih0ZXh0KSB7XG4gICAgICAgIGNhbGxEZXRhaWxSZWNvcmRzLmRhdGFUYWJsZS5zZWFyY2godGV4dCkuZHJhdygpO1xuICAgICAgICBjYWxsRGV0YWlsUmVjb3Jkcy4kZ2xvYmFsU2VhcmNoLmNsb3Nlc3QoJ2RpdicpLmFkZENsYXNzKCdsb2FkaW5nJyk7XG4gICAgfSxcbn07XG5cbi8qKlxuICogIEluaXRpYWxpemUgQ0RSIHRhYmxlIG9uIGRvY3VtZW50IHJlYWR5XG4gKi9cbiQoZG9jdW1lbnQpLnJlYWR5KCgpID0+IHtcbiAgICBjYWxsRGV0YWlsUmVjb3Jkcy5pbml0aWFsaXplKCk7XG59KTtcbiJdfQ==