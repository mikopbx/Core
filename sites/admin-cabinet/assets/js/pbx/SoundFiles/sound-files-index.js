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

/* global globalRootUrl, SoundFilesAPI, globalTranslate, UserMessage, IndexSoundPlayer, SemanticLocalization */

/**
 * Sound files table management module with template preservation
 */
var soundFilesTable = {
  /**
   * Resolved in initialize() — must not call $() at module-load time.
   * @type {jQuery}
   */
  $customTab: null,
  $mohTab: null,
  activeCategory: 'custom',
  soundPlayers: {},
  customDataTable: null,
  mohDataTable: null,

  /**
   * Initialize the module
   */
  initialize: function initialize() {
    soundFilesTable.$customTab = $('#custom-sound-files-table');
    soundFilesTable.$mohTab = $('#moh-sound-files-table'); // Initialize tabs

    $('#sound-files-menu .item').tab({
      history: true,
      historyType: 'hash',
      onVisible: function onVisible(tabPath) {
        soundFilesTable.activeCategory = tabPath;
        soundFilesTable.loadSoundFiles(tabPath);
      }
    }); // Load initial data

    soundFilesTable.loadSoundFiles('custom');
  },

  /**
   * Load sound files from REST API and render using templates
   */
  loadSoundFiles: function loadSoundFiles(category) {
    // Show loading state
    var $container = category === 'custom' ? $('.ui.tab[data-tab="custom"]') : $('.ui.tab[data-tab="moh"]');
    $container.addClass('loading'); // Get data from REST API

    SoundFilesAPI.getList({
      category: category
    }, function (response) {
      if (response.result && response.data) {
        soundFilesTable.renderSoundFiles(response.data, category);
      } else {
        var _response$messages;

        UserMessage.showError(((_response$messages = response.messages) === null || _response$messages === void 0 ? void 0 : _response$messages.error) || 'Failed to load sound files');
      }

      $container.removeClass('loading');
    });
  },

  /**
   * Render sound files using template structure
   */
  renderSoundFiles: function renderSoundFiles(files, category) {
    var $container = category === 'custom' ? $('.ui.tab[data-tab="custom"]') : $('.ui.tab[data-tab="moh"]');
    var tableId = category === 'custom' ? 'custom-sound-files-table' : 'moh-sound-files-table';
    var $addButton = category === 'custom' ? $('#add-new-custom-button') : $('#add-new-moh-button'); // Clean up existing sound players

    Object.keys(soundFilesTable.soundPlayers).forEach(function (playerId) {
      if (soundFilesTable.soundPlayers[playerId]) {
        // Stop any playing audio
        var player = soundFilesTable.soundPlayers[playerId];

        if (player.html5Audio) {
          player.html5Audio.pause();
          player.html5Audio.src = '';
        }

        delete soundFilesTable.soundPlayers[playerId];
      }
    }); // Destroy existing DataTable if exists

    var existingTable = $("#".concat(tableId));

    if (existingTable.length && $.fn.DataTable.isDataTable(existingTable)) {
      existingTable.DataTable().destroy();
    } // Remove only the table and its wrapper, preserve the grid structure


    $container.find('.dataTables_wrapper').remove();
    $container.find('> table').remove(); // Direct child tables only

    $container.find('.ui.placeholder.segment').remove(); // Find the grid structure or create a placeholder for table

    var $gridRow = $container.find('.ui.grid').first();
    var $tableContainer = $container; // If grid exists, place table after it

    if ($gridRow.length > 0) {
      // Check if we already have a table container div after grid
      var $existingContainer = $gridRow.next('.table-content');

      if ($existingContainer.length === 0) {
        $existingContainer = $('<div class="table-content"></div>');
        $gridRow.after($existingContainer);
      }

      $tableContainer = $existingContainer;
      $tableContainer.empty();
    }

    if (files.length === 0) {
      // Hide the add button when showing empty placeholder
      $addButton.hide(); // Show empty placeholder

      var emptyHtml = soundFilesTable.getEmptyPlaceholder(category);
      $tableContainer.append(emptyHtml);
      return;
    } // Show the add button when displaying data


    $addButton.show(); // Build table using template structure

    var tableHtml = "<table class=\"ui selectable very compact unstackable table\" id=\"".concat(tableId, "\">\n            <thead>\n                <tr>\n                    <th>").concat(globalTranslate.sf_ColumnFile, "</th>\n                    <th class=\"six wide hide-on-mobile\">").concat(globalTranslate.sf_ColumnPlayer, "</th>\n                    <th class=\"collapsing\"></th>\n                </tr>\n            </thead>\n            <tbody>"); // Build rows using template structure from customTab.volt

    files.forEach(function (file) {
      tableHtml += soundFilesTable.renderFileRow(file);
    });
    tableHtml += "</tbody></table>";
    $tableContainer.append(tableHtml); // Initialize DataTable

    var $table = $("#".concat(tableId));
    var dataTable = $table.DataTable({
      lengthChange: false,
      paging: false,
      searching: true,
      info: false,
      ordering: true,
      language: SemanticLocalization.dataTableLocalisation,
      order: [[0, 'asc']]
    }); // Initialize audio players immediately after table creation

    files.forEach(function (file) {
      if (file.path && file.id) {
        soundFilesTable.soundPlayers[file.id] = new IndexSoundPlayer(file.id);
      }
    }); // Move the DataTable search filter to the grid next to the button

    var $wrapper = $("#".concat(tableId, "_wrapper"));

    if ($wrapper.length) {
      var $searchDiv = $wrapper.find('.dataTables_filter');

      if ($searchDiv.length) {
        // Find the right column in the grid
        var $rightColumn = $container.find('.ui.grid .right.aligned.column').first();

        if ($rightColumn.length) {
          // Remove any existing search filters first
          $rightColumn.find('.dataTables_filter').remove();
          $searchDiv.appendTo($rightColumn);
        }
      }
    } // Store DataTable reference


    if (category === 'custom') {
      soundFilesTable.customDataTable = dataTable;
    } else {
      soundFilesTable.mohDataTable = dataTable;
    } // Initialize delete handler for REST API


    soundFilesTable.initializeDeleteHandler(); // Initialize double-click for editing

    soundFilesTable.initializeDoubleClickEdit($container);
  },

  /**
   * Render single file row using template structure
   */
  renderFileRow: function renderFileRow(file) {
    // Use new sound-files endpoint for MOH/IVR/system sounds (not CDR recordings)
    var playPath = file.path ? "/pbxcore/api/v3/sound-files:playback?view=".concat(file.path) : '';
    var downloadPath = file.path ? "/pbxcore/api/v3/sound-files:playback?view=".concat(file.path, "&download=1&filename=").concat(encodeURIComponent(file.name)) : '';
    return "<tr class=\"file-row\" id=\"".concat(file.id, "\" data-value=\"").concat(file.path || '', "\">\n            <td><i class=\"file audio outline icon\"></i>").concat(SecurityUtils.escapeHtml(file.name), "</td>\n            <td class=\"six wide cdr-player hide-on-mobile\">\n                <table>\n                    <tr>\n                        <td class=\"one wide\">\n                            ").concat(file.path ? "<button class=\"ui tiny basic icon button play-button\">\n                                     <i class=\"ui icon play\"></i>\n                                 </button>\n                                 <audio preload=\"none\" id=\"audio-player-".concat(file.id, "\" data-src=\"").concat(playPath, "\">\n                                     <source src=\"\"/>\n                                 </audio>") : "<button class=\"ui tiny basic icon button play-button disabled\">\n                                     <i class=\"ui icon play disabled\"></i>\n                                 </button>\n                                 <audio preload=\"none\" id=\"audio-player-".concat(file.id, "\">\n                                     <source src=\"\"/>\n                                 </audio>"), "\n                        </td>\n                        <td>\n                            <div class=\"ui range cdr-player\"></div>\n                        </td>\n                        <td class=\"one wide\"><span class=\"cdr-duration\"></span></td>\n                        <td class=\"one wide\">\n                            ").concat(file.path ? "<button class=\"ui tiny basic icon button download-button\" data-value=\"".concat(downloadPath, "\">\n                                     <i class=\"ui icon download\"></i>\n                                 </button>") : "<button class=\"ui tiny basic icon button download-button disabled\">\n                                     <i class=\"ui icon download disabled\"></i>\n                                 </button>", "\n                        </td>\n                    </tr>\n                </table>\n            </td>\n            <td class=\"collapsing\">\n                <div class=\"ui tiny basic icon buttons action-buttons\">\n                    <a href=\"").concat(globalRootUrl, "sound-files/modify/").concat(file.id, "\" \n                       class=\"ui button edit popuped\"\n                       data-content=\"").concat(globalTranslate.bt_ToolTipEdit, "\">\n                        <i class=\"icon edit blue\"></i>\n                    </a>\n                    <a href=\"").concat(globalRootUrl, "sound-files/delete/").concat(file.id, "\" \n                       data-value=\"").concat(file.id, "\"\n                       class=\"ui button delete two-steps-delete popuped\"\n                       data-content=\"").concat(globalTranslate.bt_ToolTipDelete, "\">\n                        <i class=\"icon trash red\"></i>\n                    </a>\n                </div>\n            </td>\n        </tr>");
  },

  /**
   * Get empty placeholder HTML matching partials/emptyTablePlaceholder.volt structure
   */
  getEmptyPlaceholder: function getEmptyPlaceholder(category) {
    var linkPath = category === 'custom' ? 'sound-files/modify/custom' : 'sound-files/modify/moh';
    return "<div class=\"ui placeholder segment\">\n            <div class=\"ui icon header\">\n                <i class=\"music icon\"></i>\n                ".concat(globalTranslate.sf_EmptyTableTitle, "\n            </div>\n            <div class=\"inline\">\n                <div class=\"ui text\">\n                    ").concat(globalTranslate.sf_EmptyTableDescription, "\n                </div>\n            </div>\n            <div style=\"margin-top: 1em;\">\n                <a href=\"https://wiki.mikopbx.com/sound-files\" target=\"_blank\" class=\"ui basic tiny button prevent-word-wrap\">\n                    <i class=\"question circle outline icon\"></i>\n                    ").concat(globalTranslate.et_ReadDocumentation, "\n                </a>\n            </div>\n            <div style=\"margin-top: 1em; text-align: center;\">\n                <a href=\"").concat(globalRootUrl).concat(linkPath, "\" class=\"ui blue button prevent-word-wrap\">\n                    <i class=\"add circle icon\"></i> ").concat(globalTranslate.sf_AddNewSoundFile, "\n                </a>\n            </div>\n        </div>");
  },

  /**
   * Initialize delete handler for REST API
   */
  initializeDeleteHandler: function initializeDeleteHandler() {
    // Remove any existing handlers to prevent duplicates
    $('body').off('click.soundfiles'); // Handle actual deletion after two-steps confirmation

    $('body').on('click.soundfiles', 'a.delete:not(.two-steps-delete)', function (e) {
      var $target = $(e.target).closest('a.delete'); // Check if this delete button is in our sound files table

      if ($target.closest('#custom-sound-files-table, #moh-sound-files-table').length === 0) {
        return;
      }

      e.preventDefault();
      e.stopImmediatePropagation();
      var fileId = $target.attr('data-value');
      $target.addClass('loading disabled');
      SoundFilesAPI.deleteRecord(fileId, function (response) {
        soundFilesTable.cbAfterDeleteRecord(response);
      });
    });
  },

  /**
   * Callback after record deletion
   */
  cbAfterDeleteRecord: function cbAfterDeleteRecord(response) {
    if (response.result === true) {
      // Reload current tab
      soundFilesTable.loadSoundFiles(soundFilesTable.activeCategory);
    } else {
      var _response$messages2;

      UserMessage.showError(((_response$messages2 = response.messages) === null || _response$messages2 === void 0 ? void 0 : _response$messages2.error) || globalTranslate.sf_ImpossibleToDeleteSoundFile);
    } // Remove loading indicator


    $('a.delete').removeClass('loading disabled');
  },

  /**
   * Initialize double-click for editing
   */
  initializeDoubleClickEdit: function initializeDoubleClickEdit($container) {
    $container.on('dblclick', 'tr.file-row td', function (e) {
      // Skip if clicking on action buttons column
      if ($(this).hasClass('collapsing') || $(this).find('.action-buttons').length > 0) {
        return;
      } // Skip if clicking on any button or icon


      if ($(e.target).closest('button, a, i').length > 0) {
        return;
      }

      var $row = $(this).closest('tr');
      var fileId = $row.attr('id');

      if (fileId) {
        window.location = "".concat(globalRootUrl, "sound-files/modify/").concat(fileId);
      }
    });
  }
};
/**
 * Initialize on document ready
 */

$(document).ready(function () {
  soundFilesTable.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJzb3VuZEZpbGVzVGFibGUiLCIkY3VzdG9tVGFiIiwiJG1vaFRhYiIsImFjdGl2ZUNhdGVnb3J5Iiwic291bmRQbGF5ZXJzIiwiY3VzdG9tRGF0YVRhYmxlIiwibW9oRGF0YVRhYmxlIiwiaW5pdGlhbGl6ZSIsIiQiLCJ0YWIiLCJoaXN0b3J5IiwiaGlzdG9yeVR5cGUiLCJvblZpc2libGUiLCJ0YWJQYXRoIiwibG9hZFNvdW5kRmlsZXMiLCJjYXRlZ29yeSIsIiRjb250YWluZXIiLCJhZGRDbGFzcyIsIlNvdW5kRmlsZXNBUEkiLCJnZXRMaXN0IiwicmVzcG9uc2UiLCJyZXN1bHQiLCJkYXRhIiwicmVuZGVyU291bmRGaWxlcyIsIlVzZXJNZXNzYWdlIiwic2hvd0Vycm9yIiwibWVzc2FnZXMiLCJlcnJvciIsInJlbW92ZUNsYXNzIiwiZmlsZXMiLCJ0YWJsZUlkIiwiJGFkZEJ1dHRvbiIsIk9iamVjdCIsImtleXMiLCJmb3JFYWNoIiwicGxheWVySWQiLCJwbGF5ZXIiLCJodG1sNUF1ZGlvIiwicGF1c2UiLCJzcmMiLCJleGlzdGluZ1RhYmxlIiwibGVuZ3RoIiwiZm4iLCJEYXRhVGFibGUiLCJpc0RhdGFUYWJsZSIsImRlc3Ryb3kiLCJmaW5kIiwicmVtb3ZlIiwiJGdyaWRSb3ciLCJmaXJzdCIsIiR0YWJsZUNvbnRhaW5lciIsIiRleGlzdGluZ0NvbnRhaW5lciIsIm5leHQiLCJhZnRlciIsImVtcHR5IiwiaGlkZSIsImVtcHR5SHRtbCIsImdldEVtcHR5UGxhY2Vob2xkZXIiLCJhcHBlbmQiLCJzaG93IiwidGFibGVIdG1sIiwiZ2xvYmFsVHJhbnNsYXRlIiwic2ZfQ29sdW1uRmlsZSIsInNmX0NvbHVtblBsYXllciIsImZpbGUiLCJyZW5kZXJGaWxlUm93IiwiJHRhYmxlIiwiZGF0YVRhYmxlIiwibGVuZ3RoQ2hhbmdlIiwicGFnaW5nIiwic2VhcmNoaW5nIiwiaW5mbyIsIm9yZGVyaW5nIiwibGFuZ3VhZ2UiLCJTZW1hbnRpY0xvY2FsaXphdGlvbiIsImRhdGFUYWJsZUxvY2FsaXNhdGlvbiIsIm9yZGVyIiwicGF0aCIsImlkIiwiSW5kZXhTb3VuZFBsYXllciIsIiR3cmFwcGVyIiwiJHNlYXJjaERpdiIsIiRyaWdodENvbHVtbiIsImFwcGVuZFRvIiwiaW5pdGlhbGl6ZURlbGV0ZUhhbmRsZXIiLCJpbml0aWFsaXplRG91YmxlQ2xpY2tFZGl0IiwicGxheVBhdGgiLCJkb3dubG9hZFBhdGgiLCJlbmNvZGVVUklDb21wb25lbnQiLCJuYW1lIiwiU2VjdXJpdHlVdGlscyIsImVzY2FwZUh0bWwiLCJnbG9iYWxSb290VXJsIiwiYnRfVG9vbFRpcEVkaXQiLCJidF9Ub29sVGlwRGVsZXRlIiwibGlua1BhdGgiLCJzZl9FbXB0eVRhYmxlVGl0bGUiLCJzZl9FbXB0eVRhYmxlRGVzY3JpcHRpb24iLCJldF9SZWFkRG9jdW1lbnRhdGlvbiIsInNmX0FkZE5ld1NvdW5kRmlsZSIsIm9mZiIsIm9uIiwiZSIsIiR0YXJnZXQiLCJ0YXJnZXQiLCJjbG9zZXN0IiwicHJldmVudERlZmF1bHQiLCJzdG9wSW1tZWRpYXRlUHJvcGFnYXRpb24iLCJmaWxlSWQiLCJhdHRyIiwiZGVsZXRlUmVjb3JkIiwiY2JBZnRlckRlbGV0ZVJlY29yZCIsInNmX0ltcG9zc2libGVUb0RlbGV0ZVNvdW5kRmlsZSIsImhhc0NsYXNzIiwiJHJvdyIsIndpbmRvdyIsImxvY2F0aW9uIiwiZG9jdW1lbnQiLCJyZWFkeSJdLCJzb3VyY2VzIjpbIi4uLy4uL3NpdGVzL2FkbWluLWNhYmluZXQvYXNzZXRzL2pzL3NyYy9Tb3VuZEZpbGVzL3NvdW5kLWZpbGVzLWluZGV4LmpzIl0sInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDIzIEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCBnbG9iYWxSb290VXJsLCBTb3VuZEZpbGVzQVBJLCBnbG9iYWxUcmFuc2xhdGUsIFVzZXJNZXNzYWdlLCBJbmRleFNvdW5kUGxheWVyLCBTZW1hbnRpY0xvY2FsaXphdGlvbiAqL1xuXG4vKipcbiAqIFNvdW5kIGZpbGVzIHRhYmxlIG1hbmFnZW1lbnQgbW9kdWxlIHdpdGggdGVtcGxhdGUgcHJlc2VydmF0aW9uXG4gKi9cbmNvbnN0IHNvdW5kRmlsZXNUYWJsZSA9IHtcbiAgICAvKipcbiAgICAgKiBSZXNvbHZlZCBpbiBpbml0aWFsaXplKCkg4oCUIG11c3Qgbm90IGNhbGwgJCgpIGF0IG1vZHVsZS1sb2FkIHRpbWUuXG4gICAgICogQHR5cGUge2pRdWVyeX1cbiAgICAgKi9cbiAgICAkY3VzdG9tVGFiOiBudWxsLFxuICAgICRtb2hUYWI6IG51bGwsXG4gICAgYWN0aXZlQ2F0ZWdvcnk6ICdjdXN0b20nLFxuICAgIHNvdW5kUGxheWVyczoge30sXG4gICAgY3VzdG9tRGF0YVRhYmxlOiBudWxsLFxuICAgIG1vaERhdGFUYWJsZTogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgdGhlIG1vZHVsZVxuICAgICAqL1xuICAgIGluaXRpYWxpemUoKSB7XG4gICAgICAgIHNvdW5kRmlsZXNUYWJsZS4kY3VzdG9tVGFiID0gJCgnI2N1c3RvbS1zb3VuZC1maWxlcy10YWJsZScpO1xuICAgICAgICBzb3VuZEZpbGVzVGFibGUuJG1vaFRhYiA9ICQoJyNtb2gtc291bmQtZmlsZXMtdGFibGUnKTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIHRhYnNcbiAgICAgICAgJCgnI3NvdW5kLWZpbGVzLW1lbnUgLml0ZW0nKS50YWIoe1xuICAgICAgICAgICAgaGlzdG9yeTogdHJ1ZSxcbiAgICAgICAgICAgIGhpc3RvcnlUeXBlOiAnaGFzaCcsXG4gICAgICAgICAgICBvblZpc2libGU6ICh0YWJQYXRoKSA9PiB7XG4gICAgICAgICAgICAgICAgc291bmRGaWxlc1RhYmxlLmFjdGl2ZUNhdGVnb3J5ID0gdGFiUGF0aDtcbiAgICAgICAgICAgICAgICBzb3VuZEZpbGVzVGFibGUubG9hZFNvdW5kRmlsZXModGFiUGF0aCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gTG9hZCBpbml0aWFsIGRhdGFcbiAgICAgICAgc291bmRGaWxlc1RhYmxlLmxvYWRTb3VuZEZpbGVzKCdjdXN0b20nKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIExvYWQgc291bmQgZmlsZXMgZnJvbSBSRVNUIEFQSSBhbmQgcmVuZGVyIHVzaW5nIHRlbXBsYXRlc1xuICAgICAqL1xuICAgIGxvYWRTb3VuZEZpbGVzKGNhdGVnb3J5KSB7XG4gICAgICAgIC8vIFNob3cgbG9hZGluZyBzdGF0ZVxuICAgICAgICBjb25zdCAkY29udGFpbmVyID0gY2F0ZWdvcnkgPT09ICdjdXN0b20nID8gJCgnLnVpLnRhYltkYXRhLXRhYj1cImN1c3RvbVwiXScpIDogJCgnLnVpLnRhYltkYXRhLXRhYj1cIm1vaFwiXScpO1xuICAgICAgICAkY29udGFpbmVyLmFkZENsYXNzKCdsb2FkaW5nJyk7XG4gICAgICAgIFxuICAgICAgICAvLyBHZXQgZGF0YSBmcm9tIFJFU1QgQVBJXG4gICAgICAgIFNvdW5kRmlsZXNBUEkuZ2V0TGlzdCh7IGNhdGVnb3J5OiBjYXRlZ29yeSB9LCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgIGlmIChyZXNwb25zZS5yZXN1bHQgJiYgcmVzcG9uc2UuZGF0YSkge1xuICAgICAgICAgICAgICAgIHNvdW5kRmlsZXNUYWJsZS5yZW5kZXJTb3VuZEZpbGVzKHJlc3BvbnNlLmRhdGEsIGNhdGVnb3J5KTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgVXNlck1lc3NhZ2Uuc2hvd0Vycm9yKHJlc3BvbnNlLm1lc3NhZ2VzPy5lcnJvciB8fCAnRmFpbGVkIHRvIGxvYWQgc291bmQgZmlsZXMnKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgICRjb250YWluZXIucmVtb3ZlQ2xhc3MoJ2xvYWRpbmcnKTtcbiAgICAgICAgfSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBSZW5kZXIgc291bmQgZmlsZXMgdXNpbmcgdGVtcGxhdGUgc3RydWN0dXJlXG4gICAgICovXG4gICAgcmVuZGVyU291bmRGaWxlcyhmaWxlcywgY2F0ZWdvcnkpIHtcbiAgICAgICAgY29uc3QgJGNvbnRhaW5lciA9IGNhdGVnb3J5ID09PSAnY3VzdG9tJyA/ICQoJy51aS50YWJbZGF0YS10YWI9XCJjdXN0b21cIl0nKSA6ICQoJy51aS50YWJbZGF0YS10YWI9XCJtb2hcIl0nKTtcbiAgICAgICAgY29uc3QgdGFibGVJZCA9IGNhdGVnb3J5ID09PSAnY3VzdG9tJyA/ICdjdXN0b20tc291bmQtZmlsZXMtdGFibGUnIDogJ21vaC1zb3VuZC1maWxlcy10YWJsZSc7XG4gICAgICAgIGNvbnN0ICRhZGRCdXR0b24gPSBjYXRlZ29yeSA9PT0gJ2N1c3RvbScgPyAkKCcjYWRkLW5ldy1jdXN0b20tYnV0dG9uJykgOiAkKCcjYWRkLW5ldy1tb2gtYnV0dG9uJyk7XG5cbiAgICAgICAgLy8gQ2xlYW4gdXAgZXhpc3Rpbmcgc291bmQgcGxheWVyc1xuICAgICAgICBPYmplY3Qua2V5cyhzb3VuZEZpbGVzVGFibGUuc291bmRQbGF5ZXJzKS5mb3JFYWNoKHBsYXllcklkID0+IHtcbiAgICAgICAgICAgIGlmIChzb3VuZEZpbGVzVGFibGUuc291bmRQbGF5ZXJzW3BsYXllcklkXSkge1xuICAgICAgICAgICAgICAgIC8vIFN0b3AgYW55IHBsYXlpbmcgYXVkaW9cbiAgICAgICAgICAgICAgICBjb25zdCBwbGF5ZXIgPSBzb3VuZEZpbGVzVGFibGUuc291bmRQbGF5ZXJzW3BsYXllcklkXTtcbiAgICAgICAgICAgICAgICBpZiAocGxheWVyLmh0bWw1QXVkaW8pIHtcbiAgICAgICAgICAgICAgICAgICAgcGxheWVyLmh0bWw1QXVkaW8ucGF1c2UoKTtcbiAgICAgICAgICAgICAgICAgICAgcGxheWVyLmh0bWw1QXVkaW8uc3JjID0gJyc7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIGRlbGV0ZSBzb3VuZEZpbGVzVGFibGUuc291bmRQbGF5ZXJzW3BsYXllcklkXTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gRGVzdHJveSBleGlzdGluZyBEYXRhVGFibGUgaWYgZXhpc3RzXG4gICAgICAgIGNvbnN0IGV4aXN0aW5nVGFibGUgPSAkKGAjJHt0YWJsZUlkfWApO1xuICAgICAgICBpZiAoZXhpc3RpbmdUYWJsZS5sZW5ndGggJiYgJC5mbi5EYXRhVGFibGUuaXNEYXRhVGFibGUoZXhpc3RpbmdUYWJsZSkpIHtcbiAgICAgICAgICAgIGV4aXN0aW5nVGFibGUuRGF0YVRhYmxlKCkuZGVzdHJveSgpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gUmVtb3ZlIG9ubHkgdGhlIHRhYmxlIGFuZCBpdHMgd3JhcHBlciwgcHJlc2VydmUgdGhlIGdyaWQgc3RydWN0dXJlXG4gICAgICAgICRjb250YWluZXIuZmluZCgnLmRhdGFUYWJsZXNfd3JhcHBlcicpLnJlbW92ZSgpO1xuICAgICAgICAkY29udGFpbmVyLmZpbmQoJz4gdGFibGUnKS5yZW1vdmUoKTsgLy8gRGlyZWN0IGNoaWxkIHRhYmxlcyBvbmx5XG4gICAgICAgICRjb250YWluZXIuZmluZCgnLnVpLnBsYWNlaG9sZGVyLnNlZ21lbnQnKS5yZW1vdmUoKTtcblxuICAgICAgICAvLyBGaW5kIHRoZSBncmlkIHN0cnVjdHVyZSBvciBjcmVhdGUgYSBwbGFjZWhvbGRlciBmb3IgdGFibGVcbiAgICAgICAgbGV0ICRncmlkUm93ID0gJGNvbnRhaW5lci5maW5kKCcudWkuZ3JpZCcpLmZpcnN0KCk7XG4gICAgICAgIGxldCAkdGFibGVDb250YWluZXIgPSAkY29udGFpbmVyO1xuXG4gICAgICAgIC8vIElmIGdyaWQgZXhpc3RzLCBwbGFjZSB0YWJsZSBhZnRlciBpdFxuICAgICAgICBpZiAoJGdyaWRSb3cubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgLy8gQ2hlY2sgaWYgd2UgYWxyZWFkeSBoYXZlIGEgdGFibGUgY29udGFpbmVyIGRpdiBhZnRlciBncmlkXG4gICAgICAgICAgICBsZXQgJGV4aXN0aW5nQ29udGFpbmVyID0gJGdyaWRSb3cubmV4dCgnLnRhYmxlLWNvbnRlbnQnKTtcbiAgICAgICAgICAgIGlmICgkZXhpc3RpbmdDb250YWluZXIubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICAgICAgJGV4aXN0aW5nQ29udGFpbmVyID0gJCgnPGRpdiBjbGFzcz1cInRhYmxlLWNvbnRlbnRcIj48L2Rpdj4nKTtcbiAgICAgICAgICAgICAgICAkZ3JpZFJvdy5hZnRlcigkZXhpc3RpbmdDb250YWluZXIpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgJHRhYmxlQ29udGFpbmVyID0gJGV4aXN0aW5nQ29udGFpbmVyO1xuICAgICAgICAgICAgJHRhYmxlQ29udGFpbmVyLmVtcHR5KCk7XG4gICAgICAgIH1cblxuICAgICAgICBpZiAoZmlsZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICAvLyBIaWRlIHRoZSBhZGQgYnV0dG9uIHdoZW4gc2hvd2luZyBlbXB0eSBwbGFjZWhvbGRlclxuICAgICAgICAgICAgJGFkZEJ1dHRvbi5oaWRlKCk7XG4gICAgICAgICAgICAvLyBTaG93IGVtcHR5IHBsYWNlaG9sZGVyXG4gICAgICAgICAgICBjb25zdCBlbXB0eUh0bWwgPSBzb3VuZEZpbGVzVGFibGUuZ2V0RW1wdHlQbGFjZWhvbGRlcihjYXRlZ29yeSk7XG4gICAgICAgICAgICAkdGFibGVDb250YWluZXIuYXBwZW5kKGVtcHR5SHRtbCk7XG4gICAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cblxuICAgICAgICAvLyBTaG93IHRoZSBhZGQgYnV0dG9uIHdoZW4gZGlzcGxheWluZyBkYXRhXG4gICAgICAgICRhZGRCdXR0b24uc2hvdygpO1xuICAgICAgICBcbiAgICAgICAgLy8gQnVpbGQgdGFibGUgdXNpbmcgdGVtcGxhdGUgc3RydWN0dXJlXG4gICAgICAgIGxldCB0YWJsZUh0bWwgPSBgPHRhYmxlIGNsYXNzPVwidWkgc2VsZWN0YWJsZSB2ZXJ5IGNvbXBhY3QgdW5zdGFja2FibGUgdGFibGVcIiBpZD1cIiR7dGFibGVJZH1cIj5cbiAgICAgICAgICAgIDx0aGVhZD5cbiAgICAgICAgICAgICAgICA8dHI+XG4gICAgICAgICAgICAgICAgICAgIDx0aD4ke2dsb2JhbFRyYW5zbGF0ZS5zZl9Db2x1bW5GaWxlfTwvdGg+XG4gICAgICAgICAgICAgICAgICAgIDx0aCBjbGFzcz1cInNpeCB3aWRlIGhpZGUtb24tbW9iaWxlXCI+JHtnbG9iYWxUcmFuc2xhdGUuc2ZfQ29sdW1uUGxheWVyfTwvdGg+XG4gICAgICAgICAgICAgICAgICAgIDx0aCBjbGFzcz1cImNvbGxhcHNpbmdcIj48L3RoPlxuICAgICAgICAgICAgICAgIDwvdHI+XG4gICAgICAgICAgICA8L3RoZWFkPlxuICAgICAgICAgICAgPHRib2R5PmA7XG4gICAgICAgIFxuICAgICAgICAvLyBCdWlsZCByb3dzIHVzaW5nIHRlbXBsYXRlIHN0cnVjdHVyZSBmcm9tIGN1c3RvbVRhYi52b2x0XG4gICAgICAgIGZpbGVzLmZvckVhY2goKGZpbGUpID0+IHtcbiAgICAgICAgICAgIHRhYmxlSHRtbCArPSBzb3VuZEZpbGVzVGFibGUucmVuZGVyRmlsZVJvdyhmaWxlKTtcbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICB0YWJsZUh0bWwgKz0gYDwvdGJvZHk+PC90YWJsZT5gO1xuICAgICAgICAkdGFibGVDb250YWluZXIuYXBwZW5kKHRhYmxlSHRtbCk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIERhdGFUYWJsZVxuICAgICAgICBjb25zdCAkdGFibGUgPSAkKGAjJHt0YWJsZUlkfWApO1xuICAgICAgICBjb25zdCBkYXRhVGFibGUgPSAkdGFibGUuRGF0YVRhYmxlKHtcbiAgICAgICAgICAgIGxlbmd0aENoYW5nZTogZmFsc2UsXG4gICAgICAgICAgICBwYWdpbmc6IGZhbHNlLFxuICAgICAgICAgICAgc2VhcmNoaW5nOiB0cnVlLFxuICAgICAgICAgICAgaW5mbzogZmFsc2UsXG4gICAgICAgICAgICBvcmRlcmluZzogdHJ1ZSxcbiAgICAgICAgICAgIGxhbmd1YWdlOiBTZW1hbnRpY0xvY2FsaXphdGlvbi5kYXRhVGFibGVMb2NhbGlzYXRpb24sXG4gICAgICAgICAgICBvcmRlcjogW1swLCAnYXNjJ11dXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBhdWRpbyBwbGF5ZXJzIGltbWVkaWF0ZWx5IGFmdGVyIHRhYmxlIGNyZWF0aW9uXG4gICAgICAgIGZpbGVzLmZvckVhY2goKGZpbGUpID0+IHtcbiAgICAgICAgICAgIGlmIChmaWxlLnBhdGggJiYgZmlsZS5pZCkge1xuICAgICAgICAgICAgICAgIHNvdW5kRmlsZXNUYWJsZS5zb3VuZFBsYXllcnNbZmlsZS5pZF0gPSBuZXcgSW5kZXhTb3VuZFBsYXllcihmaWxlLmlkKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBNb3ZlIHRoZSBEYXRhVGFibGUgc2VhcmNoIGZpbHRlciB0byB0aGUgZ3JpZCBuZXh0IHRvIHRoZSBidXR0b25cbiAgICAgICAgY29uc3QgJHdyYXBwZXIgPSAkKGAjJHt0YWJsZUlkfV93cmFwcGVyYCk7XG4gICAgICAgIGlmICgkd3JhcHBlci5sZW5ndGgpIHtcbiAgICAgICAgICAgIGNvbnN0ICRzZWFyY2hEaXYgPSAkd3JhcHBlci5maW5kKCcuZGF0YVRhYmxlc19maWx0ZXInKTtcbiAgICAgICAgICAgIGlmICgkc2VhcmNoRGl2Lmxlbmd0aCkge1xuICAgICAgICAgICAgICAgIC8vIEZpbmQgdGhlIHJpZ2h0IGNvbHVtbiBpbiB0aGUgZ3JpZFxuICAgICAgICAgICAgICAgIGNvbnN0ICRyaWdodENvbHVtbiA9ICRjb250YWluZXIuZmluZCgnLnVpLmdyaWQgLnJpZ2h0LmFsaWduZWQuY29sdW1uJykuZmlyc3QoKTtcbiAgICAgICAgICAgICAgICBpZiAoJHJpZ2h0Q29sdW1uLmxlbmd0aCkge1xuICAgICAgICAgICAgICAgICAgICAvLyBSZW1vdmUgYW55IGV4aXN0aW5nIHNlYXJjaCBmaWx0ZXJzIGZpcnN0XG4gICAgICAgICAgICAgICAgICAgICRyaWdodENvbHVtbi5maW5kKCcuZGF0YVRhYmxlc19maWx0ZXInKS5yZW1vdmUoKTtcbiAgICAgICAgICAgICAgICAgICAgJHNlYXJjaERpdi5hcHBlbmRUbygkcmlnaHRDb2x1bW4pO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gU3RvcmUgRGF0YVRhYmxlIHJlZmVyZW5jZVxuICAgICAgICBpZiAoY2F0ZWdvcnkgPT09ICdjdXN0b20nKSB7XG4gICAgICAgICAgICBzb3VuZEZpbGVzVGFibGUuY3VzdG9tRGF0YVRhYmxlID0gZGF0YVRhYmxlO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgc291bmRGaWxlc1RhYmxlLm1vaERhdGFUYWJsZSA9IGRhdGFUYWJsZTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBkZWxldGUgaGFuZGxlciBmb3IgUkVTVCBBUElcbiAgICAgICAgc291bmRGaWxlc1RhYmxlLmluaXRpYWxpemVEZWxldGVIYW5kbGVyKCk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIGRvdWJsZS1jbGljayBmb3IgZWRpdGluZ1xuICAgICAgICBzb3VuZEZpbGVzVGFibGUuaW5pdGlhbGl6ZURvdWJsZUNsaWNrRWRpdCgkY29udGFpbmVyKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFJlbmRlciBzaW5nbGUgZmlsZSByb3cgdXNpbmcgdGVtcGxhdGUgc3RydWN0dXJlXG4gICAgICovXG4gICAgcmVuZGVyRmlsZVJvdyhmaWxlKSB7XG4gICAgICAgIC8vIFVzZSBuZXcgc291bmQtZmlsZXMgZW5kcG9pbnQgZm9yIE1PSC9JVlIvc3lzdGVtIHNvdW5kcyAobm90IENEUiByZWNvcmRpbmdzKVxuICAgICAgICBjb25zdCBwbGF5UGF0aCA9IGZpbGUucGF0aCA/IGAvcGJ4Y29yZS9hcGkvdjMvc291bmQtZmlsZXM6cGxheWJhY2s/dmlldz0ke2ZpbGUucGF0aH1gIDogJyc7XG4gICAgICAgIGNvbnN0IGRvd25sb2FkUGF0aCA9IGZpbGUucGF0aCA/IGAvcGJ4Y29yZS9hcGkvdjMvc291bmQtZmlsZXM6cGxheWJhY2s/dmlldz0ke2ZpbGUucGF0aH0mZG93bmxvYWQ9MSZmaWxlbmFtZT0ke2VuY29kZVVSSUNvbXBvbmVudChmaWxlLm5hbWUpfWAgOiAnJztcbiAgICAgICAgXG4gICAgICAgIHJldHVybiBgPHRyIGNsYXNzPVwiZmlsZS1yb3dcIiBpZD1cIiR7ZmlsZS5pZH1cIiBkYXRhLXZhbHVlPVwiJHtmaWxlLnBhdGggfHwgJyd9XCI+XG4gICAgICAgICAgICA8dGQ+PGkgY2xhc3M9XCJmaWxlIGF1ZGlvIG91dGxpbmUgaWNvblwiPjwvaT4ke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChmaWxlLm5hbWUpfTwvdGQ+XG4gICAgICAgICAgICA8dGQgY2xhc3M9XCJzaXggd2lkZSBjZHItcGxheWVyIGhpZGUtb24tbW9iaWxlXCI+XG4gICAgICAgICAgICAgICAgPHRhYmxlPlxuICAgICAgICAgICAgICAgICAgICA8dHI+XG4gICAgICAgICAgICAgICAgICAgICAgICA8dGQgY2xhc3M9XCJvbmUgd2lkZVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICR7ZmlsZS5wYXRoID9cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgYDxidXR0b24gY2xhc3M9XCJ1aSB0aW55IGJhc2ljIGljb24gYnV0dG9uIHBsYXktYnV0dG9uXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJ1aSBpY29uIHBsYXlcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2J1dHRvbj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxhdWRpbyBwcmVsb2FkPVwibm9uZVwiIGlkPVwiYXVkaW8tcGxheWVyLSR7ZmlsZS5pZH1cIiBkYXRhLXNyYz1cIiR7cGxheVBhdGh9XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPHNvdXJjZSBzcmM9XCJcIi8+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2F1ZGlvPmAgOlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBgPGJ1dHRvbiBjbGFzcz1cInVpIHRpbnkgYmFzaWMgaWNvbiBidXR0b24gcGxheS1idXR0b24gZGlzYWJsZWRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cInVpIGljb24gcGxheSBkaXNhYmxlZFwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGF1ZGlvIHByZWxvYWQ9XCJub25lXCIgaWQ9XCJhdWRpby1wbGF5ZXItJHtmaWxlLmlkfVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxzb3VyY2Ugc3JjPVwiXCIvPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9hdWRpbz5gXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAgICAgPC90ZD5cbiAgICAgICAgICAgICAgICAgICAgICAgIDx0ZD5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgcmFuZ2UgY2RyLXBsYXllclwiPjwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgPC90ZD5cbiAgICAgICAgICAgICAgICAgICAgICAgIDx0ZCBjbGFzcz1cIm9uZSB3aWRlXCI+PHNwYW4gY2xhc3M9XCJjZHItZHVyYXRpb25cIj48L3NwYW4+PC90ZD5cbiAgICAgICAgICAgICAgICAgICAgICAgIDx0ZCBjbGFzcz1cIm9uZSB3aWRlXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJHtmaWxlLnBhdGggPyBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgYDxidXR0b24gY2xhc3M9XCJ1aSB0aW55IGJhc2ljIGljb24gYnV0dG9uIGRvd25sb2FkLWJ1dHRvblwiIGRhdGEtdmFsdWU9XCIke2Rvd25sb2FkUGF0aH1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cInVpIGljb24gZG93bmxvYWRcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2J1dHRvbj5gIDogXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGA8YnV0dG9uIGNsYXNzPVwidWkgdGlueSBiYXNpYyBpY29uIGJ1dHRvbiBkb3dubG9hZC1idXR0b24gZGlzYWJsZWRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cInVpIGljb24gZG93bmxvYWQgZGlzYWJsZWRcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2J1dHRvbj5gXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgICAgICAgPC90ZD5cbiAgICAgICAgICAgICAgICAgICAgPC90cj5cbiAgICAgICAgICAgICAgICA8L3RhYmxlPlxuICAgICAgICAgICAgPC90ZD5cbiAgICAgICAgICAgIDx0ZCBjbGFzcz1cImNvbGxhcHNpbmdcIj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgdGlueSBiYXNpYyBpY29uIGJ1dHRvbnMgYWN0aW9uLWJ1dHRvbnNcIj5cbiAgICAgICAgICAgICAgICAgICAgPGEgaHJlZj1cIiR7Z2xvYmFsUm9vdFVybH1zb3VuZC1maWxlcy9tb2RpZnkvJHtmaWxlLmlkfVwiIFxuICAgICAgICAgICAgICAgICAgICAgICBjbGFzcz1cInVpIGJ1dHRvbiBlZGl0IHBvcHVwZWRcIlxuICAgICAgICAgICAgICAgICAgICAgICBkYXRhLWNvbnRlbnQ9XCIke2dsb2JhbFRyYW5zbGF0ZS5idF9Ub29sVGlwRWRpdH1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwiaWNvbiBlZGl0IGJsdWVcIj48L2k+XG4gICAgICAgICAgICAgICAgICAgIDwvYT5cbiAgICAgICAgICAgICAgICAgICAgPGEgaHJlZj1cIiR7Z2xvYmFsUm9vdFVybH1zb3VuZC1maWxlcy9kZWxldGUvJHtmaWxlLmlkfVwiIFxuICAgICAgICAgICAgICAgICAgICAgICBkYXRhLXZhbHVlPVwiJHtmaWxlLmlkfVwiXG4gICAgICAgICAgICAgICAgICAgICAgIGNsYXNzPVwidWkgYnV0dG9uIGRlbGV0ZSB0d28tc3RlcHMtZGVsZXRlIHBvcHVwZWRcIlxuICAgICAgICAgICAgICAgICAgICAgICBkYXRhLWNvbnRlbnQ9XCIke2dsb2JhbFRyYW5zbGF0ZS5idF9Ub29sVGlwRGVsZXRlfVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJpY29uIHRyYXNoIHJlZFwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgPC9hPlxuICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPC90ZD5cbiAgICAgICAgPC90cj5gO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogR2V0IGVtcHR5IHBsYWNlaG9sZGVyIEhUTUwgbWF0Y2hpbmcgcGFydGlhbHMvZW1wdHlUYWJsZVBsYWNlaG9sZGVyLnZvbHQgc3RydWN0dXJlXG4gICAgICovXG4gICAgZ2V0RW1wdHlQbGFjZWhvbGRlcihjYXRlZ29yeSkge1xuICAgICAgICBjb25zdCBsaW5rUGF0aCA9IGNhdGVnb3J5ID09PSAnY3VzdG9tJyA/ICdzb3VuZC1maWxlcy9tb2RpZnkvY3VzdG9tJyA6ICdzb3VuZC1maWxlcy9tb2RpZnkvbW9oJztcbiAgICAgICAgcmV0dXJuIGA8ZGl2IGNsYXNzPVwidWkgcGxhY2Vob2xkZXIgc2VnbWVudFwiPlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIGljb24gaGVhZGVyXCI+XG4gICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJtdXNpYyBpY29uXCI+PC9pPlxuICAgICAgICAgICAgICAgICR7Z2xvYmFsVHJhbnNsYXRlLnNmX0VtcHR5VGFibGVUaXRsZX1cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cImlubGluZVwiPlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSB0ZXh0XCI+XG4gICAgICAgICAgICAgICAgICAgICR7Z2xvYmFsVHJhbnNsYXRlLnNmX0VtcHR5VGFibGVEZXNjcmlwdGlvbn1cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPGRpdiBzdHlsZT1cIm1hcmdpbi10b3A6IDFlbTtcIj5cbiAgICAgICAgICAgICAgICA8YSBocmVmPVwiaHR0cHM6Ly93aWtpLm1pa29wYnguY29tL3NvdW5kLWZpbGVzXCIgdGFyZ2V0PVwiX2JsYW5rXCIgY2xhc3M9XCJ1aSBiYXNpYyB0aW55IGJ1dHRvbiBwcmV2ZW50LXdvcmQtd3JhcFwiPlxuICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cInF1ZXN0aW9uIGNpcmNsZSBvdXRsaW5lIGljb25cIj48L2k+XG4gICAgICAgICAgICAgICAgICAgICR7Z2xvYmFsVHJhbnNsYXRlLmV0X1JlYWREb2N1bWVudGF0aW9ufVxuICAgICAgICAgICAgICAgIDwvYT5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPGRpdiBzdHlsZT1cIm1hcmdpbi10b3A6IDFlbTsgdGV4dC1hbGlnbjogY2VudGVyO1wiPlxuICAgICAgICAgICAgICAgIDxhIGhyZWY9XCIke2dsb2JhbFJvb3RVcmx9JHtsaW5rUGF0aH1cIiBjbGFzcz1cInVpIGJsdWUgYnV0dG9uIHByZXZlbnQtd29yZC13cmFwXCI+XG4gICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwiYWRkIGNpcmNsZSBpY29uXCI+PC9pPiAke2dsb2JhbFRyYW5zbGF0ZS5zZl9BZGROZXdTb3VuZEZpbGV9XG4gICAgICAgICAgICAgICAgPC9hPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgIDwvZGl2PmA7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGRlbGV0ZSBoYW5kbGVyIGZvciBSRVNUIEFQSVxuICAgICAqL1xuICAgIGluaXRpYWxpemVEZWxldGVIYW5kbGVyKCkge1xuICAgICAgICAvLyBSZW1vdmUgYW55IGV4aXN0aW5nIGhhbmRsZXJzIHRvIHByZXZlbnQgZHVwbGljYXRlc1xuICAgICAgICAkKCdib2R5Jykub2ZmKCdjbGljay5zb3VuZGZpbGVzJyk7XG4gICAgICAgIFxuICAgICAgICAvLyBIYW5kbGUgYWN0dWFsIGRlbGV0aW9uIGFmdGVyIHR3by1zdGVwcyBjb25maXJtYXRpb25cbiAgICAgICAgJCgnYm9keScpLm9uKCdjbGljay5zb3VuZGZpbGVzJywgJ2EuZGVsZXRlOm5vdCgudHdvLXN0ZXBzLWRlbGV0ZSknLCBmdW5jdGlvbihlKSB7XG4gICAgICAgICAgICBjb25zdCAkdGFyZ2V0ID0gJChlLnRhcmdldCkuY2xvc2VzdCgnYS5kZWxldGUnKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gQ2hlY2sgaWYgdGhpcyBkZWxldGUgYnV0dG9uIGlzIGluIG91ciBzb3VuZCBmaWxlcyB0YWJsZVxuICAgICAgICAgICAgaWYgKCR0YXJnZXQuY2xvc2VzdCgnI2N1c3RvbS1zb3VuZC1maWxlcy10YWJsZSwgI21vaC1zb3VuZC1maWxlcy10YWJsZScpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIFxuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgZS5zdG9wSW1tZWRpYXRlUHJvcGFnYXRpb24oKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgY29uc3QgZmlsZUlkID0gJHRhcmdldC5hdHRyKCdkYXRhLXZhbHVlJyk7XG4gICAgICAgICAgICBcbiAgICAgICAgICAgICR0YXJnZXQuYWRkQ2xhc3MoJ2xvYWRpbmcgZGlzYWJsZWQnKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgU291bmRGaWxlc0FQSS5kZWxldGVSZWNvcmQoZmlsZUlkLCAocmVzcG9uc2UpID0+IHtcbiAgICAgICAgICAgICAgICBzb3VuZEZpbGVzVGFibGUuY2JBZnRlckRlbGV0ZVJlY29yZChyZXNwb25zZSk7XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgfSk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBDYWxsYmFjayBhZnRlciByZWNvcmQgZGVsZXRpb25cbiAgICAgKi9cbiAgICBjYkFmdGVyRGVsZXRlUmVjb3JkKHJlc3BvbnNlKSB7XG4gICAgICAgIGlmIChyZXNwb25zZS5yZXN1bHQgPT09IHRydWUpIHtcbiAgICAgICAgICAgIC8vIFJlbG9hZCBjdXJyZW50IHRhYlxuICAgICAgICAgICAgc291bmRGaWxlc1RhYmxlLmxvYWRTb3VuZEZpbGVzKHNvdW5kRmlsZXNUYWJsZS5hY3RpdmVDYXRlZ29yeSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBVc2VyTWVzc2FnZS5zaG93RXJyb3IoXG4gICAgICAgICAgICAgICAgcmVzcG9uc2UubWVzc2FnZXM/LmVycm9yIHx8IFxuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5zZl9JbXBvc3NpYmxlVG9EZWxldGVTb3VuZEZpbGVcbiAgICAgICAgICAgICk7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIFJlbW92ZSBsb2FkaW5nIGluZGljYXRvclxuICAgICAgICAkKCdhLmRlbGV0ZScpLnJlbW92ZUNsYXNzKCdsb2FkaW5nIGRpc2FibGVkJyk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIGRvdWJsZS1jbGljayBmb3IgZWRpdGluZ1xuICAgICAqL1xuICAgIGluaXRpYWxpemVEb3VibGVDbGlja0VkaXQoJGNvbnRhaW5lcikge1xuICAgICAgICAkY29udGFpbmVyLm9uKCdkYmxjbGljaycsICd0ci5maWxlLXJvdyB0ZCcsIGZ1bmN0aW9uKGUpIHtcbiAgICAgICAgICAgIC8vIFNraXAgaWYgY2xpY2tpbmcgb24gYWN0aW9uIGJ1dHRvbnMgY29sdW1uXG4gICAgICAgICAgICBpZiAoJCh0aGlzKS5oYXNDbGFzcygnY29sbGFwc2luZycpIHx8ICQodGhpcykuZmluZCgnLmFjdGlvbi1idXR0b25zJykubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIFxuICAgICAgICAgICAgLy8gU2tpcCBpZiBjbGlja2luZyBvbiBhbnkgYnV0dG9uIG9yIGljb25cbiAgICAgICAgICAgIGlmICgkKGUudGFyZ2V0KS5jbG9zZXN0KCdidXR0b24sIGEsIGknKS5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgXG4gICAgICAgICAgICBjb25zdCAkcm93ID0gJCh0aGlzKS5jbG9zZXN0KCd0cicpO1xuICAgICAgICAgICAgY29uc3QgZmlsZUlkID0gJHJvdy5hdHRyKCdpZCcpO1xuICAgICAgICAgICAgaWYgKGZpbGVJZCkge1xuICAgICAgICAgICAgICAgIHdpbmRvdy5sb2NhdGlvbiA9IGAke2dsb2JhbFJvb3RVcmx9c291bmQtZmlsZXMvbW9kaWZ5LyR7ZmlsZUlkfWA7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuICAgIH1cbn07XG5cbi8qKlxuICogSW5pdGlhbGl6ZSBvbiBkb2N1bWVudCByZWFkeVxuICovXG4kKGRvY3VtZW50KS5yZWFkeSgoKSA9PiB7XG4gICAgc291bmRGaWxlc1RhYmxlLmluaXRpYWxpemUoKTtcbn0pOyJdLCJtYXBwaW5ncyI6Ijs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtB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