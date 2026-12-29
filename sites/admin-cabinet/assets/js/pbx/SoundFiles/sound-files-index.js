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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9Tb3VuZEZpbGVzL3NvdW5kLWZpbGVzLWluZGV4LmpzIl0sIm5hbWVzIjpbInNvdW5kRmlsZXNUYWJsZSIsIiRjdXN0b21UYWIiLCIkbW9oVGFiIiwiYWN0aXZlQ2F0ZWdvcnkiLCJzb3VuZFBsYXllcnMiLCJjdXN0b21EYXRhVGFibGUiLCJtb2hEYXRhVGFibGUiLCJpbml0aWFsaXplIiwiJCIsInRhYiIsImhpc3RvcnkiLCJoaXN0b3J5VHlwZSIsIm9uVmlzaWJsZSIsInRhYlBhdGgiLCJsb2FkU291bmRGaWxlcyIsImNhdGVnb3J5IiwiJGNvbnRhaW5lciIsImFkZENsYXNzIiwiU291bmRGaWxlc0FQSSIsImdldExpc3QiLCJyZXNwb25zZSIsInJlc3VsdCIsImRhdGEiLCJyZW5kZXJTb3VuZEZpbGVzIiwiVXNlck1lc3NhZ2UiLCJzaG93RXJyb3IiLCJtZXNzYWdlcyIsImVycm9yIiwicmVtb3ZlQ2xhc3MiLCJmaWxlcyIsInRhYmxlSWQiLCIkYWRkQnV0dG9uIiwiT2JqZWN0Iiwia2V5cyIsImZvckVhY2giLCJwbGF5ZXJJZCIsInBsYXllciIsImh0bWw1QXVkaW8iLCJwYXVzZSIsInNyYyIsImV4aXN0aW5nVGFibGUiLCJsZW5ndGgiLCJmbiIsIkRhdGFUYWJsZSIsImlzRGF0YVRhYmxlIiwiZGVzdHJveSIsImZpbmQiLCJyZW1vdmUiLCIkZ3JpZFJvdyIsImZpcnN0IiwiJHRhYmxlQ29udGFpbmVyIiwiJGV4aXN0aW5nQ29udGFpbmVyIiwibmV4dCIsImFmdGVyIiwiZW1wdHkiLCJoaWRlIiwiZW1wdHlIdG1sIiwiZ2V0RW1wdHlQbGFjZWhvbGRlciIsImFwcGVuZCIsInNob3ciLCJ0YWJsZUh0bWwiLCJnbG9iYWxUcmFuc2xhdGUiLCJzZl9Db2x1bW5GaWxlIiwic2ZfQ29sdW1uUGxheWVyIiwiZmlsZSIsInJlbmRlckZpbGVSb3ciLCIkdGFibGUiLCJkYXRhVGFibGUiLCJsZW5ndGhDaGFuZ2UiLCJwYWdpbmciLCJzZWFyY2hpbmciLCJpbmZvIiwib3JkZXJpbmciLCJsYW5ndWFnZSIsIlNlbWFudGljTG9jYWxpemF0aW9uIiwiZGF0YVRhYmxlTG9jYWxpc2F0aW9uIiwib3JkZXIiLCJwYXRoIiwiaWQiLCJJbmRleFNvdW5kUGxheWVyIiwiJHdyYXBwZXIiLCIkc2VhcmNoRGl2IiwiJHJpZ2h0Q29sdW1uIiwiYXBwZW5kVG8iLCJpbml0aWFsaXplRGVsZXRlSGFuZGxlciIsImluaXRpYWxpemVEb3VibGVDbGlja0VkaXQiLCJwbGF5UGF0aCIsImRvd25sb2FkUGF0aCIsImVuY29kZVVSSUNvbXBvbmVudCIsIm5hbWUiLCJTZWN1cml0eVV0aWxzIiwiZXNjYXBlSHRtbCIsImdsb2JhbFJvb3RVcmwiLCJidF9Ub29sVGlwRWRpdCIsImJ0X1Rvb2xUaXBEZWxldGUiLCJsaW5rUGF0aCIsInNmX0VtcHR5VGFibGVUaXRsZSIsInNmX0VtcHR5VGFibGVEZXNjcmlwdGlvbiIsImV0X1JlYWREb2N1bWVudGF0aW9uIiwic2ZfQWRkTmV3U291bmRGaWxlIiwib2ZmIiwib24iLCJlIiwiJHRhcmdldCIsInRhcmdldCIsImNsb3Nlc3QiLCJwcmV2ZW50RGVmYXVsdCIsInN0b3BJbW1lZGlhdGVQcm9wYWdhdGlvbiIsImZpbGVJZCIsImF0dHIiLCJkZWxldGVSZWNvcmQiLCJjYkFmdGVyRGVsZXRlUmVjb3JkIiwic2ZfSW1wb3NzaWJsZVRvRGVsZXRlU291bmRGaWxlIiwiaGFzQ2xhc3MiLCIkcm93Iiwid2luZG93IiwibG9jYXRpb24iLCJkb2N1bWVudCIsInJlYWR5Il0sIm1hcHBpbmdzIjoiOztBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUE7O0FBRUE7QUFDQTtBQUNBO0FBQ0EsSUFBTUEsZUFBZSxHQUFHO0FBQ3BCO0FBQ0o7QUFDQTtBQUNBO0FBQ0lDLEVBQUFBLFVBQVUsRUFBRSxJQUxRO0FBTXBCQyxFQUFBQSxPQUFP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LElBQUQsQ0FBRCxDQUFRaUcsT0FBUixDQUFnQixJQUFoQixDQUFiO0FBQ0EsVUFBTUcsTUFBTSxHQUFHTSxJQUFJLENBQUNMLElBQUwsQ0FBVSxJQUFWLENBQWY7O0FBQ0EsVUFBSUQsTUFBSixFQUFZO0FBQ1JPLFFBQUFBLE1BQU0sQ0FBQ0MsUUFBUCxhQUFxQnhCLGFBQXJCLGdDQUF3RGdCLE1BQXhEO0FBQ0g7QUFDSixLQWhCRDtBQWlCSDtBQXBWbUIsQ0FBeEI7QUF1VkE7QUFDQTtBQUNBOztBQUNBcEcsQ0FBQyxDQUFDNkcsUUFBRCxDQUFELENBQVlDLEtBQVosQ0FBa0IsWUFBTTtBQUNwQnRILEVBQUFBLGVBQWUsQ0FBQ08sVUFBaEI7QUFDSCxDQUZEIiwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjMgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyogZ2xvYmFsIGdsb2JhbFJvb3RVcmwsIFNvdW5kRmlsZXNBUEksIGdsb2JhbFRyYW5zbGF0ZSwgVXNlck1lc3NhZ2UsIEluZGV4U291bmRQbGF5ZXIsIFNlbWFudGljTG9jYWxpemF0aW9uICovXG5cbi8qKlxuICogU291bmQgZmlsZXMgdGFibGUgbWFuYWdlbWVudCBtb2R1bGUgd2l0aCB0ZW1wbGF0ZSBwcmVzZXJ2YXRpb25cbiAqL1xuY29uc3Qgc291bmRGaWxlc1RhYmxlID0ge1xuICAgIC8qKlxuICAgICAqIFJlc29sdmVkIGluIGluaXRpYWxpemUoKSDigJQgbXVzdCBub3QgY2FsbCAkKCkgYXQgbW9kdWxlLWxvYWQgdGltZS5cbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRjdXN0b21UYWI6IG51bGwsXG4gICAgJG1vaFRhYjogbnVsbCxcbiAgICBhY3RpdmVDYXRlZ29yeTogJ2N1c3RvbScsXG4gICAgc291bmRQbGF5ZXJzOiB7fSxcbiAgICBjdXN0b21EYXRhVGFibGU6IG51bGwsXG4gICAgbW9oRGF0YVRhYmxlOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSB0aGUgbW9kdWxlXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZSgpIHtcbiAgICAgICAgc291bmRGaWxlc1RhYmxlLiRjdXN0b21UYWIgPSAkKCcjY3VzdG9tLXNvdW5kLWZpbGVzLXRhYmxlJyk7XG4gICAgICAgIHNvdW5kRmlsZXNUYWJsZS4kbW9oVGFiID0gJCgnI21vaC1zb3VuZC1maWxlcy10YWJsZScpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgdGFic1xuICAgICAgICAkKCcjc291bmQtZmlsZXMtbWVudSAuaXRlbScpLnRhYih7XG4gICAgICAgICAgICBoaXN0b3J5OiB0cnVlLFxuICAgICAgICAgICAgaGlzdG9yeVR5cGU6ICdoYXNoJyxcbiAgICAgICAgICAgIG9uVmlzaWJsZTogKHRhYlBhdGgpID0+IHtcbiAgICAgICAgICAgICAgICBzb3VuZEZpbGVzVGFibGUuYWN0aXZlQ2F0ZWdvcnkgPSB0YWJQYXRoO1xuICAgICAgICAgICAgICAgIHNvdW5kRmlsZXNUYWJsZS5sb2FkU291bmRGaWxlcyh0YWJQYXRoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBMb2FkIGluaXRpYWwgZGF0YVxuICAgICAgICBzb3VuZEZpbGVzVGFibGUubG9hZFNvdW5kRmlsZXMoJ2N1c3RvbScpO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogTG9hZCBzb3VuZCBmaWxlcyBmcm9tIFJFU1QgQVBJIGFuZCByZW5kZXIgdXNpbmcgdGVtcGxhdGVzXG4gICAgICovXG4gICAgbG9hZFNvdW5kRmlsZXMoY2F0ZWdvcnkpIHtcbiAgICAgICAgLy8gU2hvdyBsb2FkaW5nIHN0YXRlXG4gICAgICAgIGNvbnN0ICRjb250YWluZXIgPSBjYXRlZ29yeSA9PT0gJ2N1c3RvbScgPyAkKCcudWkudGFiW2RhdGEtdGFiPVwiY3VzdG9tXCJdJykgOiAkKCcudWkudGFiW2RhdGEtdGFiPVwibW9oXCJdJyk7XG4gICAgICAgICRjb250YWluZXIuYWRkQ2xhc3MoJ2xvYWRpbmcnKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEdldCBkYXRhIGZyb20gUkVTVCBBUElcbiAgICAgICAgU291bmRGaWxlc0FQSS5nZXRMaXN0KHsgY2F0ZWdvcnk6IGNhdGVnb3J5IH0sIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCAmJiByZXNwb25zZS5kYXRhKSB7XG4gICAgICAgICAgICAgICAgc291bmRGaWxlc1RhYmxlLnJlbmRlclNvdW5kRmlsZXMocmVzcG9uc2UuZGF0YSwgY2F0ZWdvcnkpO1xuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBVc2VyTWVzc2FnZS5zaG93RXJyb3IocmVzcG9uc2UubWVzc2FnZXM/LmVycm9yIHx8ICdGYWlsZWQgdG8gbG9hZCBzb3VuZCBmaWxlcycpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgJGNvbnRhaW5lci5yZW1vdmVDbGFzcygnbG9hZGluZycpO1xuICAgICAgICB9KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFJlbmRlciBzb3VuZCBmaWxlcyB1c2luZyB0ZW1wbGF0ZSBzdHJ1Y3R1cmVcbiAgICAgKi9cbiAgICByZW5kZXJTb3VuZEZpbGVzKGZpbGVzLCBjYXRlZ29yeSkge1xuICAgICAgICBjb25zdCAkY29udGFpbmVyID0gY2F0ZWdvcnkgPT09ICdjdXN0b20nID8gJCgnLnVpLnRhYltkYXRhLXRhYj1cImN1c3RvbVwiXScpIDogJCgnLnVpLnRhYltkYXRhLXRhYj1cIm1vaFwiXScpO1xuICAgICAgICBjb25zdCB0YWJsZUlkID0gY2F0ZWdvcnkgPT09ICdjdXN0b20nID8gJ2N1c3RvbS1zb3VuZC1maWxlcy10YWJsZScgOiAnbW9oLXNvdW5kLWZpbGVzLXRhYmxlJztcbiAgICAgICAgY29uc3QgJGFkZEJ1dHRvbiA9IGNhdGVnb3J5ID09PSAnY3VzdG9tJyA/ICQoJyNhZGQtbmV3LWN1c3RvbS1idXR0b24nKSA6ICQoJyNhZGQtbmV3LW1vaC1idXR0b24nKTtcblxuICAgICAgICAvLyBDbGVhbiB1cCBleGlzdGluZyBzb3VuZCBwbGF5ZXJzXG4gICAgICAgIE9iamVjdC5rZXlzKHNvdW5kRmlsZXNUYWJsZS5zb3VuZFBsYXllcnMpLmZvckVhY2gocGxheWVySWQgPT4ge1xuICAgICAgICAgICAgaWYgKHNvdW5kRmlsZXNUYWJsZS5zb3VuZFBsYXllcnNbcGxheWVySWRdKSB7XG4gICAgICAgICAgICAgICAgLy8gU3RvcCBhbnkgcGxheWluZyBhdWRpb1xuICAgICAgICAgICAgICAgIGNvbnN0IHBsYXllciA9IHNvdW5kRmlsZXNUYWJsZS5zb3VuZFBsYXllcnNbcGxheWVySWRdO1xuICAgICAgICAgICAgICAgIGlmIChwbGF5ZXIuaHRtbDVBdWRpbykge1xuICAgICAgICAgICAgICAgICAgICBwbGF5ZXIuaHRtbDVBdWRpby5wYXVzZSgpO1xuICAgICAgICAgICAgICAgICAgICBwbGF5ZXIuaHRtbDVBdWRpby5zcmMgPSAnJztcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgZGVsZXRlIHNvdW5kRmlsZXNUYWJsZS5zb3VuZFBsYXllcnNbcGxheWVySWRdO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBEZXN0cm95IGV4aXN0aW5nIERhdGFUYWJsZSBpZiBleGlzdHNcbiAgICAgICAgY29uc3QgZXhpc3RpbmdUYWJsZSA9ICQoYCMke3RhYmxlSWR9YCk7XG4gICAgICAgIGlmIChleGlzdGluZ1RhYmxlLmxlbmd0aCAmJiAkLmZuLkRhdGFUYWJsZS5pc0RhdGFUYWJsZShleGlzdGluZ1RhYmxlKSkge1xuICAgICAgICAgICAgZXhpc3RpbmdUYWJsZS5EYXRhVGFibGUoKS5kZXN0cm95KCk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBSZW1vdmUgb25seSB0aGUgdGFibGUgYW5kIGl0cyB3cmFwcGVyLCBwcmVzZXJ2ZSB0aGUgZ3JpZCBzdHJ1Y3R1cmVcbiAgICAgICAgJGNvbnRhaW5lci5maW5kKCcuZGF0YVRhYmxlc193cmFwcGVyJykucmVtb3ZlKCk7XG4gICAgICAgICRjb250YWluZXIuZmluZCgnPiB0YWJsZScpLnJlbW92ZSgpOyAvLyBEaXJlY3QgY2hpbGQgdGFibGVzIG9ubHlcbiAgICAgICAgJGNvbnRhaW5lci5maW5kKCcudWkucGxhY2Vob2xkZXIuc2VnbWVudCcpLnJlbW92ZSgpO1xuXG4gICAgICAgIC8vIEZpbmQgdGhlIGdyaWQgc3RydWN0dXJlIG9yIGNyZWF0ZSBhIHBsYWNlaG9sZGVyIGZvciB0YWJsZVxuICAgICAgICBsZXQgJGdyaWRSb3cgPSAkY29udGFpbmVyLmZpbmQoJy51aS5ncmlkJykuZmlyc3QoKTtcbiAgICAgICAgbGV0ICR0YWJsZUNvbnRhaW5lciA9ICRjb250YWluZXI7XG5cbiAgICAgICAgLy8gSWYgZ3JpZCBleGlzdHMsIHBsYWNlIHRhYmxlIGFmdGVyIGl0XG4gICAgICAgIGlmICgkZ3JpZFJvdy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAvLyBDaGVjayBpZiB3ZSBhbHJlYWR5IGhhdmUgYSB0YWJsZSBjb250YWluZXIgZGl2IGFmdGVyIGdyaWRcbiAgICAgICAgICAgIGxldCAkZXhpc3RpbmdDb250YWluZXIgPSAkZ3JpZFJvdy5uZXh0KCcudGFibGUtY29udGVudCcpO1xuICAgICAgICAgICAgaWYgKCRleGlzdGluZ0NvbnRhaW5lci5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgICAgICAkZXhpc3RpbmdDb250YWluZXIgPSAkKCc8ZGl2IGNsYXNzPVwidGFibGUtY29udGVudFwiPjwvZGl2PicpO1xuICAgICAgICAgICAgICAgICRncmlkUm93LmFmdGVyKCRleGlzdGluZ0NvbnRhaW5lcik7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICAkdGFibGVDb250YWluZXIgPSAkZXhpc3RpbmdDb250YWluZXI7XG4gICAgICAgICAgICAkdGFibGVDb250YWluZXIuZW1wdHkoKTtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmIChmaWxlcy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgIC8vIEhpZGUgdGhlIGFkZCBidXR0b24gd2hlbiBzaG93aW5nIGVtcHR5IHBsYWNlaG9sZGVyXG4gICAgICAgICAgICAkYWRkQnV0dG9uLmhpZGUoKTtcbiAgICAgICAgICAgIC8vIFNob3cgZW1wdHkgcGxhY2Vob2xkZXJcbiAgICAgICAgICAgIGNvbnN0IGVtcHR5SHRtbCA9IHNvdW5kRmlsZXNUYWJsZS5nZXRFbXB0eVBsYWNlaG9sZGVyKGNhdGVnb3J5KTtcbiAgICAgICAgICAgICR0YWJsZUNvbnRhaW5lci5hcHBlbmQoZW1wdHlIdG1sKTtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFNob3cgdGhlIGFkZCBidXR0b24gd2hlbiBkaXNwbGF5aW5nIGRhdGFcbiAgICAgICAgJGFkZEJ1dHRvbi5zaG93KCk7XG4gICAgICAgIFxuICAgICAgICAvLyBCdWlsZCB0YWJsZSB1c2luZyB0ZW1wbGF0ZSBzdHJ1Y3R1cmVcbiAgICAgICAgbGV0IHRhYmxlSHRtbCA9IGA8dGFibGUgY2xhc3M9XCJ1aSBzZWxlY3RhYmxlIHZlcnkgY29tcGFjdCB1bnN0YWNrYWJsZSB0YWJsZVwiIGlkPVwiJHt0YWJsZUlkfVwiPlxuICAgICAgICAgICAgPHRoZWFkPlxuICAgICAgICAgICAgICAgIDx0cj5cbiAgICAgICAgICAgICAgICAgICAgPHRoPiR7Z2xvYmFsVHJhbnNsYXRlLnNmX0NvbHVtbkZpbGV9PC90aD5cbiAgICAgICAgICAgICAgICAgICAgPHRoIGNsYXNzPVwic2l4IHdpZGUgaGlkZS1vbi1tb2JpbGVcIj4ke2dsb2JhbFRyYW5zbGF0ZS5zZl9Db2x1bW5QbGF5ZXJ9PC90aD5cbiAgICAgICAgICAgICAgICAgICAgPHRoIGNsYXNzPVwiY29sbGFwc2luZ1wiPjwvdGg+XG4gICAgICAgICAgICAgICAgPC90cj5cbiAgICAgICAgICAgIDwvdGhlYWQ+XG4gICAgICAgICAgICA8dGJvZHk+YDtcbiAgICAgICAgXG4gICAgICAgIC8vIEJ1aWxkIHJvd3MgdXNpbmcgdGVtcGxhdGUgc3RydWN0dXJlIGZyb20gY3VzdG9tVGFiLnZvbHRcbiAgICAgICAgZmlsZXMuZm9yRWFjaCgoZmlsZSkgPT4ge1xuICAgICAgICAgICAgdGFibGVIdG1sICs9IHNvdW5kRmlsZXNUYWJsZS5yZW5kZXJGaWxlUm93KGZpbGUpO1xuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIHRhYmxlSHRtbCArPSBgPC90Ym9keT48L3RhYmxlPmA7XG4gICAgICAgICR0YWJsZUNvbnRhaW5lci5hcHBlbmQodGFibGVIdG1sKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgRGF0YVRhYmxlXG4gICAgICAgIGNvbnN0ICR0YWJsZSA9ICQoYCMke3RhYmxlSWR9YCk7XG4gICAgICAgIGNvbnN0IGRhdGFUYWJsZSA9ICR0YWJsZS5EYXRhVGFibGUoe1xuICAgICAgICAgICAgbGVuZ3RoQ2hhbmdlOiBmYWxzZSxcbiAgICAgICAgICAgIHBhZ2luZzogZmFsc2UsXG4gICAgICAgICAgICBzZWFyY2hpbmc6IHRydWUsXG4gICAgICAgICAgICBpbmZvOiBmYWxzZSxcbiAgICAgICAgICAgIG9yZGVyaW5nOiB0cnVlLFxuICAgICAgICAgICAgbGFuZ3VhZ2U6IFNlbWFudGljTG9jYWxpemF0aW9uLmRhdGFUYWJsZUxvY2FsaXNhdGlvbixcbiAgICAgICAgICAgIG9yZGVyOiBbWzAsICdhc2MnXV1cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIGF1ZGlvIHBsYXllcnMgaW1tZWRpYXRlbHkgYWZ0ZXIgdGFibGUgY3JlYXRpb25cbiAgICAgICAgZmlsZXMuZm9yRWFjaCgoZmlsZSkgPT4ge1xuICAgICAgICAgICAgaWYgKGZpbGUucGF0aCAmJiBmaWxlLmlkKSB7XG4gICAgICAgICAgICAgICAgc291bmRGaWxlc1RhYmxlLnNvdW5kUGxheWVyc1tmaWxlLmlkXSA9IG5ldyBJbmRleFNvdW5kUGxheWVyKGZpbGUuaWQpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIC8vIE1vdmUgdGhlIERhdGFUYWJsZSBzZWFyY2ggZmlsdGVyIHRvIHRoZSBncmlkIG5leHQgdG8gdGhlIGJ1dHRvblxuICAgICAgICBjb25zdCAkd3JhcHBlciA9ICQoYCMke3RhYmxlSWR9X3dyYXBwZXJgKTtcbiAgICAgICAgaWYgKCR3cmFwcGVyLmxlbmd0aCkge1xuICAgICAgICAgICAgY29uc3QgJHNlYXJjaERpdiA9ICR3cmFwcGVyLmZpbmQoJy5kYXRhVGFibGVzX2ZpbHRlcicpO1xuICAgICAgICAgICAgaWYgKCRzZWFyY2hEaXYubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgLy8gRmluZCB0aGUgcmlnaHQgY29sdW1uIGluIHRoZSBncmlkXG4gICAgICAgICAgICAgICAgY29uc3QgJHJpZ2h0Q29sdW1uID0gJGNvbnRhaW5lci5maW5kKCcudWkuZ3JpZCAucmlnaHQuYWxpZ25lZC5jb2x1bW4nKS5maXJzdCgpO1xuICAgICAgICAgICAgICAgIGlmICgkcmlnaHRDb2x1bW4ubGVuZ3RoKSB7XG4gICAgICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBhbnkgZXhpc3Rpbmcgc2VhcmNoIGZpbHRlcnMgZmlyc3RcbiAgICAgICAgICAgICAgICAgICAgJHJpZ2h0Q29sdW1uLmZpbmQoJy5kYXRhVGFibGVzX2ZpbHRlcicpLnJlbW92ZSgpO1xuICAgICAgICAgICAgICAgICAgICAkc2VhcmNoRGl2LmFwcGVuZFRvKCRyaWdodENvbHVtbik7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBTdG9yZSBEYXRhVGFibGUgcmVmZXJlbmNlXG4gICAgICAgIGlmIChjYXRlZ29yeSA9PT0gJ2N1c3RvbScpIHtcbiAgICAgICAgICAgIHNvdW5kRmlsZXNUYWJsZS5jdXN0b21EYXRhVGFibGUgPSBkYXRhVGFibGU7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBzb3VuZEZpbGVzVGFibGUubW9oRGF0YVRhYmxlID0gZGF0YVRhYmxlO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBJbml0aWFsaXplIGRlbGV0ZSBoYW5kbGVyIGZvciBSRVNUIEFQSVxuICAgICAgICBzb3VuZEZpbGVzVGFibGUuaW5pdGlhbGl6ZURlbGV0ZUhhbmRsZXIoKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEluaXRpYWxpemUgZG91YmxlLWNsaWNrIGZvciBlZGl0aW5nXG4gICAgICAgIHNvdW5kRmlsZXNUYWJsZS5pbml0aWFsaXplRG91YmxlQ2xpY2tFZGl0KCRjb250YWluZXIpO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogUmVuZGVyIHNpbmdsZSBmaWxlIHJvdyB1c2luZyB0ZW1wbGF0ZSBzdHJ1Y3R1cmVcbiAgICAgKi9cbiAgICByZW5kZXJGaWxlUm93KGZpbGUpIHtcbiAgICAgICAgLy8gVXNlIG5ldyBzb3VuZC1maWxlcyBlbmRwb2ludCBmb3IgTU9IL0lWUi9zeXN0ZW0gc291bmRzIChub3QgQ0RSIHJlY29yZGluZ3MpXG4gICAgICAgIGNvbnN0IHBsYXlQYXRoID0gZmlsZS5wYXRoID8gYC9wYnhjb3JlL2FwaS92My9zb3VuZC1maWxlczpwbGF5YmFjaz92aWV3PSR7ZmlsZS5wYXRofWAgOiAnJztcbiAgICAgICAgY29uc3QgZG93bmxvYWRQYXRoID0gZmlsZS5wYXRoID8gYC9wYnhjb3JlL2FwaS92My9zb3VuZC1maWxlczpwbGF5YmFjaz92aWV3PSR7ZmlsZS5wYXRofSZkb3dubG9hZD0xJmZpbGVuYW1lPSR7ZW5jb2RlVVJJQ29tcG9uZW50KGZpbGUubmFtZSl9YCA6ICcnO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGA8dHIgY2xhc3M9XCJmaWxlLXJvd1wiIGlkPVwiJHtmaWxlLmlkfVwiIGRhdGEtdmFsdWU9XCIke2ZpbGUucGF0aCB8fCAnJ31cIj5cbiAgICAgICAgICAgIDx0ZD48aSBjbGFzcz1cImZpbGUgYXVkaW8gb3V0bGluZSBpY29uXCI+PC9pPiR7U2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKGZpbGUubmFtZSl9PC90ZD5cbiAgICAgICAgICAgIDx0ZCBjbGFzcz1cInNpeCB3aWRlIGNkci1wbGF5ZXIgaGlkZS1vbi1tb2JpbGVcIj5cbiAgICAgICAgICAgICAgICA8dGFibGU+XG4gICAgICAgICAgICAgICAgICAgIDx0cj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDx0ZCBjbGFzcz1cIm9uZSB3aWRlXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgJHtmaWxlLnBhdGggP1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBgPGJ1dHRvbiBjbGFzcz1cInVpIHRpbnkgYmFzaWMgaWNvbiBidXR0b24gcGxheS1idXR0b25cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cInVpIGljb24gcGxheVwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGF1ZGlvIHByZWxvYWQ9XCJub25lXCIgaWQ9XCJhdWRpby1wbGF5ZXItJHtmaWxlLmlkfVwiIGRhdGEtc3JjPVwiJHtwbGF5UGF0aH1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8c291cmNlIHNyYz1cIlwiLz5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvYXVkaW8+YCA6XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGA8YnV0dG9uIGNsYXNzPVwidWkgdGlueSBiYXNpYyBpY29uIGJ1dHRvbiBwbGF5LWJ1dHRvbiBkaXNhYmxlZFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwidWkgaWNvbiBwbGF5IGRpc2FibGVkXCI+PC9pPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9idXR0b24+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8YXVkaW8gcHJlbG9hZD1cIm5vbmVcIiBpZD1cImF1ZGlvLXBsYXllci0ke2ZpbGUuaWR9XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPHNvdXJjZSBzcmM9XCJcIi8+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2F1ZGlvPmBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgICAgICA8L3RkPlxuICAgICAgICAgICAgICAgICAgICAgICAgPHRkPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSByYW5nZSBjZHItcGxheWVyXCI+PC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICA8L3RkPlxuICAgICAgICAgICAgICAgICAgICAgICAgPHRkIGNsYXNzPVwib25lIHdpZGVcIj48c3BhbiBjbGFzcz1cImNkci1kdXJhdGlvblwiPjwvc3Bhbj48L3RkPlxuICAgICAgICAgICAgICAgICAgICAgICAgPHRkIGNsYXNzPVwib25lIHdpZGVcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAke2ZpbGUucGF0aCA/IFxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBgPGJ1dHRvbiBjbGFzcz1cInVpIHRpbnkgYmFzaWMgaWNvbiBidXR0b24gZG93bmxvYWQtYnV0dG9uXCIgZGF0YS12YWx1ZT1cIiR7ZG93bmxvYWRQYXRofVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwidWkgaWNvbiBkb3dubG9hZFwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPmAgOiBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgYDxidXR0b24gY2xhc3M9XCJ1aSB0aW55IGJhc2ljIGljb24gYnV0dG9uIGRvd25sb2FkLWJ1dHRvbiBkaXNhYmxlZFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwidWkgaWNvbiBkb3dubG9hZCBkaXNhYmxlZFwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvYnV0dG9uPmBcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgICAgICA8L3RkPlxuICAgICAgICAgICAgICAgICAgICA8L3RyPlxuICAgICAgICAgICAgICAgIDwvdGFibGU+XG4gICAgICAgICAgICA8L3RkPlxuICAgICAgICAgICAgPHRkIGNsYXNzPVwiY29sbGFwc2luZ1wiPlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSB0aW55IGJhc2ljIGljb24gYnV0dG9ucyBhY3Rpb24tYnV0dG9uc1wiPlxuICAgICAgICAgICAgICAgICAgICA8YSBocmVmPVwiJHtnbG9iYWxSb290VXJsfXNvdW5kLWZpbGVzL21vZGlmeS8ke2ZpbGUuaWR9XCIgXG4gICAgICAgICAgICAgICAgICAgICAgIGNsYXNzPVwidWkgYnV0dG9uIGVkaXQgcG9wdXBlZFwiXG4gICAgICAgICAgICAgICAgICAgICAgIGRhdGEtY29udGVudD1cIiR7Z2xvYmFsVHJhbnNsYXRlLmJ0X1Rvb2xUaXBFZGl0fVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJpY29uIGVkaXQgYmx1ZVwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgPC9hPlxuICAgICAgICAgICAgICAgICAgICA8YSBocmVmPVwiJHtnbG9iYWxSb290VXJsfXNvdW5kLWZpbGVzL2RlbGV0ZS8ke2ZpbGUuaWR9XCIgXG4gICAgICAgICAgICAgICAgICAgICAgIGRhdGEtdmFsdWU9XCIke2ZpbGUuaWR9XCJcbiAgICAgICAgICAgICAgICAgICAgICAgY2xhc3M9XCJ1aSBidXR0b24gZGVsZXRlIHR3by1zdGVwcy1kZWxldGUgcG9wdXBlZFwiXG4gICAgICAgICAgICAgICAgICAgICAgIGRhdGEtY29udGVudD1cIiR7Z2xvYmFsVHJhbnNsYXRlLmJ0X1Rvb2xUaXBEZWxldGV9XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cImljb24gdHJhc2ggcmVkXCI+PC9pPlxuICAgICAgICAgICAgICAgICAgICA8L2E+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8L3RkPlxuICAgICAgICA8L3RyPmA7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBHZXQgZW1wdHkgcGxhY2Vob2xkZXIgSFRNTCBtYXRjaGluZyBwYXJ0aWFscy9lbXB0eVRhYmxlUGxhY2Vob2xkZXIudm9sdCBzdHJ1Y3R1cmVcbiAgICAgKi9cbiAgICBnZXRFbXB0eVBsYWNlaG9sZGVyKGNhdGVnb3J5KSB7XG4gICAgICAgIGNvbnN0IGxpbmtQYXRoID0gY2F0ZWdvcnkgPT09ICdjdXN0b20nID8gJ3NvdW5kLWZpbGVzL21vZGlmeS9jdXN0b20nIDogJ3NvdW5kLWZpbGVzL21vZGlmeS9tb2gnO1xuICAgICAgICByZXR1cm4gYDxkaXYgY2xhc3M9XCJ1aSBwbGFjZWhvbGRlciBzZWdtZW50XCI+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgaWNvbiBoZWFkZXJcIj5cbiAgICAgICAgICAgICAgICA8aSBjbGFzcz1cIm11c2ljIGljb25cIj48L2k+XG4gICAgICAgICAgICAgICAgJHtnbG9iYWxUcmFuc2xhdGUuc2ZfRW1wdHlUYWJsZVRpdGxlfVxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiaW5saW5lXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIHRleHRcIj5cbiAgICAgICAgICAgICAgICAgICAgJHtnbG9iYWxUcmFuc2xhdGUuc2ZfRW1wdHlUYWJsZURlc2NyaXB0aW9ufVxuICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IHN0eWxlPVwibWFyZ2luLXRvcDogMWVtO1wiPlxuICAgICAgICAgICAgICAgIDxhIGhyZWY9XCJodHRwczovL3dpa2kubWlrb3BieC5jb20vc291bmQtZmlsZXNcIiB0YXJnZXQ9XCJfYmxhbmtcIiBjbGFzcz1cInVpIGJhc2ljIHRpbnkgYnV0dG9uIHByZXZlbnQtd29yZC13cmFwXCI+XG4gICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwicXVlc3Rpb24gY2lyY2xlIG91dGxpbmUgaWNvblwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgJHtnbG9iYWxUcmFuc2xhdGUuZXRfUmVhZERvY3VtZW50YXRpb259XG4gICAgICAgICAgICAgICAgPC9hPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IHN0eWxlPVwibWFyZ2luLXRvcDogMWVtOyB0ZXh0LWFsaWduOiBjZW50ZXI7XCI+XG4gICAgICAgICAgICAgICAgPGEgaHJlZj1cIiR7Z2xvYmFsUm9vdFVybH0ke2xpbmtQYXRofVwiIGNsYXNzPVwidWkgYmx1ZSBidXR0b24gcHJldmVudC13b3JkLXdyYXBcIj5cbiAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJhZGQgY2lyY2xlIGljb25cIj48L2k+ICR7Z2xvYmFsVHJhbnNsYXRlLnNmX0FkZE5ld1NvdW5kRmlsZX1cbiAgICAgICAgICAgICAgICA8L2E+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgPC9kaXY+YDtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZGVsZXRlIGhhbmRsZXIgZm9yIFJFU1QgQVBJXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZURlbGV0ZUhhbmRsZXIoKSB7XG4gICAgICAgIC8vIFJlbW92ZSBhbnkgZXhpc3RpbmcgaGFuZGxlcnMgdG8gcHJldmVudCBkdXBsaWNhdGVzXG4gICAgICAgICQoJ2JvZHknKS5vZmYoJ2NsaWNrLnNvdW5kZmlsZXMnKTtcbiAgICAgICAgXG4gICAgICAgIC8vIEhhbmRsZSBhY3R1YWwgZGVsZXRpb24gYWZ0ZXIgdHdvLXN0ZXBzIGNvbmZpcm1hdGlvblxuICAgICAgICAkKCdib2R5Jykub24oJ2NsaWNrLnNvdW5kZmlsZXMnLCAnYS5kZWxldGU6bm90KC50d28tc3RlcHMtZGVsZXRlKScsIGZ1bmN0aW9uKGUpIHtcbiAgICAgICAgICAgIGNvbnN0ICR0YXJnZXQgPSAkKGUudGFyZ2V0KS5jbG9zZXN0KCdhLmRlbGV0ZScpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBDaGVjayBpZiB0aGlzIGRlbGV0ZSBidXR0b24gaXMgaW4gb3VyIHNvdW5kIGZpbGVzIHRhYmxlXG4gICAgICAgICAgICBpZiAoJHRhcmdldC5jbG9zZXN0KCcjY3VzdG9tLXNvdW5kLWZpbGVzLXRhYmxlLCAjbW9oLXNvdW5kLWZpbGVzLXRhYmxlJykubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgXG4gICAgICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgICBlLnN0b3BJbW1lZGlhdGVQcm9wYWdhdGlvbigpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICBjb25zdCBmaWxlSWQgPSAkdGFyZ2V0LmF0dHIoJ2RhdGEtdmFsdWUnKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgJHRhcmdldC5hZGRDbGFzcygnbG9hZGluZyBkaXNhYmxlZCcpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICBTb3VuZEZpbGVzQVBJLmRlbGV0ZVJlY29yZChmaWxlSWQsIChyZXNwb25zZSkgPT4ge1xuICAgICAgICAgICAgICAgIHNvdW5kRmlsZXNUYWJsZS5jYkFmdGVyRGVsZXRlUmVjb3JkKHJlc3BvbnNlKTtcbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGFmdGVyIHJlY29yZCBkZWxldGlvblxuICAgICAqL1xuICAgIGNiQWZ0ZXJEZWxldGVSZWNvcmQocmVzcG9uc2UpIHtcbiAgICAgICAgaWYgKHJlc3BvbnNlLnJlc3VsdCA9PT0gdHJ1ZSkge1xuICAgICAgICAgICAgLy8gUmVsb2FkIGN1cnJlbnQgdGFiXG4gICAgICAgICAgICBzb3VuZEZpbGVzVGFibGUubG9hZFNvdW5kRmlsZXMoc291bmRGaWxlc1RhYmxlLmFjdGl2ZUNhdGVnb3J5KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIFVzZXJNZXNzYWdlLnNob3dFcnJvcihcbiAgICAgICAgICAgICAgICByZXNwb25zZS5tZXNzYWdlcz8uZXJyb3IgfHwgXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnNmX0ltcG9zc2libGVUb0RlbGV0ZVNvdW5kRmlsZVxuICAgICAgICAgICAgKTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gUmVtb3ZlIGxvYWRpbmcgaW5kaWNhdG9yXG4gICAgICAgICQoJ2EuZGVsZXRlJykucmVtb3ZlQ2xhc3MoJ2xvYWRpbmcgZGlzYWJsZWQnKTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIEluaXRpYWxpemUgZG91YmxlLWNsaWNrIGZvciBlZGl0aW5nXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZURvdWJsZUNsaWNrRWRpdCgkY29udGFpbmVyKSB7XG4gICAgICAgICRjb250YWluZXIub24oJ2RibGNsaWNrJywgJ3RyLmZpbGUtcm93IHRkJywgZnVuY3Rpb24oZSkge1xuICAgICAgICAgICAgLy8gU2tpcCBpZiBjbGlja2luZyBvbiBhY3Rpb24gYnV0dG9ucyBjb2x1bW5cbiAgICAgICAgICAgIGlmICgkKHRoaXMpLmhhc0NsYXNzKCdjb2xsYXBzaW5nJykgfHwgJCh0aGlzKS5maW5kKCcuYWN0aW9uLWJ1dHRvbnMnKS5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBTa2lwIGlmIGNsaWNraW5nIG9uIGFueSBidXR0b24gb3IgaWNvblxuICAgICAgICAgICAgaWYgKCQoZS50YXJnZXQpLmNsb3Nlc3QoJ2J1dHRvbiwgYSwgaScpLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBcbiAgICAgICAgICAgIGNvbnN0ICRyb3cgPSAkKHRoaXMpLmNsb3Nlc3QoJ3RyJyk7XG4gICAgICAgICAgICBjb25zdCBmaWxlSWQgPSAkcm93LmF0dHIoJ2lkJyk7XG4gICAgICAgICAgICBpZiAoZmlsZUlkKSB7XG4gICAgICAgICAgICAgICAgd2luZG93LmxvY2F0aW9uID0gYCR7Z2xvYmFsUm9vdFVybH1zb3VuZC1maWxlcy9tb2RpZnkvJHtmaWxlSWR9YDtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG4gICAgfVxufTtcblxuLyoqXG4gKiBJbml0aWFsaXplIG9uIGRvY3VtZW50IHJlYWR5XG4gKi9cbiQoZG9jdW1lbnQpLnJlYWR5KCgpID0+IHtcbiAgICBzb3VuZEZpbGVzVGFibGUuaW5pdGlhbGl6ZSgpO1xufSk7Il19