"use strict";

function _typeof(obj) { "@babel/helpers - typeof"; if (typeof Symbol === "function" && typeof Symbol.iterator === "symbol") { _typeof = function _typeof(obj) { return typeof obj; }; } else { _typeof = function _typeof(obj) { return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj; }; } return _typeof(obj); }

function _createForOfIteratorHelper(o, allowArrayLike) { var it = typeof Symbol !== "undefined" && o[Symbol.iterator] || o["@@iterator"]; if (!it) { if (Array.isArray(o) || (it = _unsupportedIterableToArray(o)) || allowArrayLike && o && typeof o.length === "number") { if (it) o = it; var i = 0; var F = function F() {}; return { s: F, n: function n() { if (i >= o.length) return { done: true }; return { done: false, value: o[i++] }; }, e: function e(_e) { throw _e; }, f: F }; } throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); } var normalCompletion = true, didErr = false, err; return { s: function s() { it = it.call(o); }, n: function n() { var step = it.next(); normalCompletion = step.done; return step; }, e: function e(_e2) { didErr = true; err = _e2; }, f: function f() { try { if (!normalCompletion && it["return"] != null) it["return"](); } finally { if (didErr) throw err; } } }; }

function _toConsumableArray(arr) { return _arrayWithoutHoles(arr) || _iterableToArray(arr) || _unsupportedIterableToArray(arr) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _unsupportedIterableToArray(o, minLen) { if (!o) return; if (typeof o === "string") return _arrayLikeToArray(o, minLen); var n = Object.prototype.toString.call(o).slice(8, -1); if (n === "Object" && o.constructor) n = o.constructor.name; if (n === "Map" || n === "Set") return Array.from(o); if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray(o, minLen); }

function _iterableToArray(iter) { if (typeof Symbol !== "undefined" && iter[Symbol.iterator] != null || iter["@@iterator"] != null) return Array.from(iter); }

function _arrayWithoutHoles(arr) { if (Array.isArray(arr)) return _arrayLikeToArray(arr); }

function _arrayLikeToArray(arr, len) { if (len == null || len > arr.length) len = arr.length; for (var i = 0, arr2 = new Array(len); i < len; i++) { arr2[i] = arr[i]; } return arr2; }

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

/**
 * Global Security Utilities for MikoPBX Admin Cabinet
 * 
 * Provides secure HTML escaping with selective icon support across all modules.
 * Implements Defense-in-Depth strategy against XSS attacks.
 * 
 * @version 1.0.0
 * @author MikoPBX Development Team
 */
window.SecurityUtils = {
  /**
   * Version for compatibility tracking
   */
  version: '1.0.0',

  /**
   * Safely escape HTML while preserving safe icon tags
   * 
   * This function implements a placeholder-based approach to allow safe icons
   * while protecting against XSS attacks. Safe icons are extracted before
   * HTML escaping and restored afterwards.
   * 
   * @param {string} text - Text to escape
   * @param {boolean} allowIcons - Whether to allow <i> tags for icons (default: false)
   * @returns {string} Safe HTML content
   * 
   * @example
   * // Basic HTML escaping
   * SecurityUtils.escapeHtml('<script>alert("XSS")</script>')
   * // Returns: '&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;'
   * 
   * @example
   * // Safe icon preservation
   * SecurityUtils.escapeHtml('Sales <i class="phone icon"></i>', true)
   * // Returns: 'Sales <i class="phone icon"></i>'
   * 
   * @example
   * // Dangerous icon blocking
   * SecurityUtils.escapeHtml('Sales <i class="phone icon" onclick="alert(1)"></i>', true)
   * // Returns: 'Sales &lt;i class=&quot;phone icon&quot; onclick=&quot;alert(1)&quot;&gt;&lt;/i&gt;'
   */
  escapeHtml: function escapeHtml(text) {
    var allowIcons = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : false;
    if (!text) return '';

    if (allowIcons) {
      return this._processWithSafeIcons(text);
    } // If no icons allowed, just escape everything


    return this._escapeHtmlContent(text);
  },

  /**
   * Process text with safe icon extraction and restoration
   * 
   * Supports both simple icons and nested icon structures:
   * - Simple: <i class="phone icon"></i>
   * - Nested: <i class="icons"><i class="user outline icon"></i><i class="top right corner alternate mobile icon"></i></i>
   * 
   * @private
   * @param {string} text - Text to process
   * @returns {string} Processed safe HTML
   */
  _processWithSafeIcons: function _processWithSafeIcons(text) {
    var icons = [];
    var iconIndex = 0; // First, extract nested icon structures

    var textWithNestedPlaceholders = this._extractNestedIcons(text, icons, iconIndex);

    iconIndex = icons.length; // Then extract simple icons from remaining text

    var textWithAllPlaceholders = this._extractSimpleIcons(textWithNestedPlaceholders, icons, iconIndex); // Escape all HTML in text with placeholders


    var escaped = this._escapeHtmlContent(textWithAllPlaceholders); // Restore safe icons by replacing placeholders


    return escaped.replace(/__SAFE_ICON_(\d+)__/g, function (match, index) {
      return icons[index] || '';
    });
  },

  /**
   * Build the pattern for nested icon structures like <i class="icons">...</i>
   *
   * Matches an outer <i class="...icons..."> wrapping one or more empty inner
   * <i class="..."></i> tags. Inner tags are matched explicitly, so the first
   * inner </i> does not terminate the outer match.
   * Group 1 - outer class name, group 2 - inner icons markup.
   *
   * @private
   * @returns {RegExp} New global, case-insensitive pattern
   */
  _getNestedIconPattern: function _getNestedIconPattern() {
    return /<i\s+class="([^"<>]*icons[^"<>]*)">((?:\s*<i\s+class="[^"<>]*">\s*<\/i>)+)\s*<\/i>/gi;
  },

  /**
   * Extract nested icon structures like <i class="icons">...</i>
   * 
   * @private
   * @param {string} text - Text to process
   * @param {Array} icons - Array to store found icons
   * @param {number} startIndex - Starting index for placeholders
   * @returns {string} Text with nested icons replaced by placeholders
   */
  _extractNestedIcons: function _extractNestedIcons(text, icons, startIndex) {
    var _this = this;

    var nestedIconPattern = this._getNestedIconPattern();

    var iconIndex = startIndex;
    return text.replace(nestedIconPattern, function (match, outerClassName, innerContent) {
      // Validate outer class name and all inner icons
      var safeInnerContent = _this._isClassNameSafe(outerClassName) ? _this._processInnerIcons(innerContent) : null;

      if (safeInnerContent === null) {
        // Rejected fragment: keep it out of later passes and escape it exactly once
        icons[iconIndex] = _this._escapeHtmlContent(match);
        return "__SAFE_ICON_".concat(iconIndex++, "__");
      } // Reconstruct safe nested icon


      icons[iconIndex] = "<i class=\"".concat(outerClassName, "\">").concat(safeInnerContent, "</i>");
      return "__SAFE_ICON_".concat(iconIndex++, "__");
    });
  },

  /**
   * Extract simple icon structures like <i class="phone icon"></i>
   * 
   * @private
   * @param {string} text - Text to process
   * @param {Array} icons - Array to store found icons
   * @param {number} startIndex - Starting index for placeholders
   * @returns {string} Text with simple icons replaced by placeholders
   */
  _extractSimpleIcons: function _extractSimpleIcons(text, icons, startIndex) {
    var _this2 = this;

    // Pattern to match simple icon tags: <i class="..."></i>
    var simpleIconPattern = /<i\s+class="([^"<>]*)">\s*<\/i>/gi;
    var iconIndex = startIndex;
    return text.replace(simpleIconPattern, function (match, className) {
      // Validate class attribute contains only safe characters
      if (_this2._isClassNameSafe(className)) {
        icons[iconIndex] = match;
        return "__SAFE_ICON_".concat(iconIndex++, "__");
      } // Rejected fragment: escape it exactly once via placeholder,
      // the surrounding text is escaped later by _processWithSafeIcons()


      icons[iconIndex] = _this2._escapeHtmlContent(match);
      return "__SAFE_ICON_".concat(iconIndex++, "__");
    });
  },

  /**
   * Process inner icons within nested structures
   * 
   * @private
   * @param {string} innerContent - Inner content to process
   * @returns {string|null} Safe inner content or null if unsafe
   */
  _processInnerIcons: function _processInnerIcons(innerContent) {
    // Pattern to match inner icons
    var innerIconPattern = /<i\s+class="([^"<>]*)">\s*<\/i>/gi;

    var matches = _toConsumableArray(innerContent.matchAll(innerIconPattern)); // Validate all inner icons are safe


    var _iterator = _createForOfIteratorHelper(matches),
        _step;

    try {
      for (_iterator.s(); !(_step = _iterator.n()).done;) {
        var match = _step.value;
        var className = match[1];

        if (!this._isClassNameSafe(className)) {
          return null; // Unsafe inner icon found
        }
      } // Check if there's any content other than safe icons and whitespace

    } catch (err) {
      _iterator.e(err);
    } finally {
      _iterator.f();
    }

    var contentWithoutIcons = innerContent.replace(innerIconPattern, '').trim();

    if (contentWithoutIcons !== '') {
      return null; // Contains non-icon content
    }

    return innerContent; // All inner icons are safe
  },

  /**
   * Validate if class name contains only safe characters
   * 
   * @private
   * @param {string} className - CSS class name to validate
   * @returns {boolean} True if class name is safe
   */
  _isClassNameSafe: function _isClassNameSafe(className) {
    // Allow only alphanumeric characters, spaces, hyphens, and underscores
    return /^[a-zA-Z0-9\s\-_]+$/.test(className);
  },

  /**
   * Escape HTML content using jQuery's safe method
   *
   * Text node serialization escapes only &, < and >, so quotes are escaped as well
   * to keep the result safe inside quoted attributes.
   *
   * @private
   * @param {string} text - Text to escape
   * @returns {string} Escaped HTML
   */
  _escapeHtmlContent: function _escapeHtmlContent(text) {
    return $('<div>').text(text).html().replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  },

  /**
   * Sanitize text for use in HTML attributes
   * 
   * @param {string} text - Text to sanitize
   * @returns {string} Sanitized text safe for attributes
   * 
   * @example
   * SecurityUtils.sanitizeAttribute('value"onclick="alert(1)')
   * // Returns: 'value&quot;onclick=&quot;alert(1)'
   */
  sanitizeAttribute: function sanitizeAttribute(text) {
    if (!text) return '';
    return this._escapeHtmlContent(text);
  },

  /**
   * Escape every string value of a placeholder map before it is substituted into an
   * HTML translation template, e.g. i18n(messageTpl, messageParams) for advice messages.
   * Quotes are escaped as well because placeholders such as %url% sit inside attributes.
   *
   * @param {Object|null} params - Placeholder values
   * @returns {Object|null} Copy of params with HTML-escaped string values
   *
   * @example
   * SecurityUtils.escapeTemplateParams({record: '<img src=x onerror=alert(1)> <201>'})
   * // Returns: {record: '&lt;img src=x onerror=alert(1)&gt; &lt;201&gt;'}
   */
  escapeTemplateParams: function escapeTemplateParams(params) {
    if (params === null || _typeof(params) !== 'object') {
      return params;
    }

    var escaped = {};
    Object.keys(params).forEach(function (key) {
      var value = params[key];
      escaped[key] = typeof value === 'string' ? value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;') : value;
    });
    return escaped;
  },

  /**
   * Sanitize text for display with configurable strictness
   * 
   * @param {string} text - Text to sanitize
   * @param {boolean} strictMode - If true, uses strict validation for user input.
   *                               If false, uses less strict validation for trusted API content.
   * @returns {string} Sanitized text
   * 
   * @example
   * // Strict mode for user input
   * SecurityUtils.sanitizeForDisplay('User <i class="phone icon"></i>', true)
   * 
   * @example  
   * // Less strict for API content
   * SecurityUtils.sanitizeForDisplay('<i class="phone icon"></i> User Name', false)
   */
  sanitizeForDisplay: function sanitizeForDisplay(text) {
    var strictMode = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : true;
    if (!text) return ''; // Always check for dangerous patterns first

    if (this.containsDangerousPatterns(text)) {
      return this._escapeHtmlContent(text);
    }

    if (strictMode) {
      // Strict validation: only allow completely safe content
      return this.isSafeForDropdown(text) ? this.escapeHtml(text, true) : this._escapeHtmlContent(text);
    } else {
      // Less strict: allow safe icons from trusted sources
      return this.escapeHtml(text, true);
    }
  },

  /**
   * Sanitize text for dropdown display (strict mode)
   * @param {string} text - Text to sanitize
   * @returns {string} Sanitized text
   */
  sanitizeForDropdown: function sanitizeForDropdown(text) {
    return this.sanitizeForDisplay(text, true);
  },

  /**
   * Sanitize object representations with enhanced XSS protection while preserving safe icons
   * 
   * Universal method for sanitizing all object representation data from REST API.
   * Handles Extensions, NetworkFilters, SoundFiles, CallQueues, and other MikoPBX objects.
   * Uses comprehensive whitelist approach for maximum security with proper functionality.
   * 
   * @param {string} text - Text to sanitize
   * @returns {string} Sanitized text with preserved safe icons
   * 
   * @example
   * // Safe icons are preserved (Extensions)
   * SecurityUtils.sanitizeObjectRepresentations('<i class="phone icon"></i> John Doe')
   * // Returns: '<i class="phone icon"></i> John Doe'
   * 
   * @example
   * // Safe icons are preserved (NetworkFilters)
   * SecurityUtils.sanitizeObjectRepresentations('<i class="globe icon"></i> Any Network')
   * // Returns: '<i class="globe icon"></i> Any Network'
   * 
   * @example
   * // XSS attacks are blocked
   * SecurityUtils.sanitizeObjectRepresentations('<script>alert("XSS")</script>')
   * // Returns: '&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;'
   */
  sanitizeObjectRepresentations: function sanitizeObjectRepresentations(text) {
    return this._escapeExceptTags(text, this._getIconTagPattern());
  },

  /**
   * Sanitize rule descriptions built by the REST API (routes, off-work time actions)
   *
   * Besides icons they contain <b> and <span class="callerid|provider"> from translations and templates.
   *
   * @param {string} text - Text to sanitize
   * @returns {string} Safe HTML
   */
  sanitizeRuleDescription: function sanitizeRuleDescription(text) {
    return this._escapeExceptTags(text, new RegExp("".concat(this._getIconTagPattern().source, "|<\\/?b>|<span class=\"(?:callerid|provider)\">|<\\/span>"), 'gi'));
  },

  /**
   * Pattern for icon tags: <i> with nothing but a class attribute of safe characters, and </i>
   *
   * @private
   * @returns {RegExp} New global, case-insensitive pattern
   */
  _getIconTagPattern: function _getIconTagPattern() {
    return /<i\s+class=(?:"[\w\s-]+"|'[\w\s-]+')\s*>|<\/i>/gi;
  },

  /**
   * Escape everything except the tags matching the pattern
   *
   * Entities already present in the text are kept: some callers pass the .html() of an element back.
   *
   * @private
   * @param {string} text - Text to escape
   * @param {RegExp} allowedTags - Global pattern of the tags to keep
   * @returns {string} Safe HTML
   */
  _escapeExceptTags: function _escapeExceptTags(text, allowedTags) {
    var _this3 = this;

    if (!text) return '';
    var source = String(text);

    var escape = function escape(part) {
      return _this3._escapeHtmlContent(part).replace(/&amp;(lt|gt|amp|quot|nbsp|#0?39|#x27)(;|\b)/g, '&$1;');
    };

    var result = '';
    var position = 0;
    source.replace(allowedTags, function (tag) {
      for (var _len = arguments.length, args = new Array(_len > 1 ? _len - 1 : 0), _key = 1; _key < _len; _key++) {
        args[_key - 1] = arguments[_key];
      }

      var offset = args.find(function (arg) {
        return typeof arg === 'number';
      });
      result += escape(source.slice(position, offset)) + tag;
      position = offset + tag.length;
      return tag;
    });
    return result + escape(source.slice(position));
  },

  /**
   * Legacy alias for backward compatibility
   * @deprecated Use sanitizeObjectRepresentations instead
   */
  sanitizeExtensionsApiContent: function sanitizeExtensionsApiContent(text) {
    return this.sanitizeObjectRepresentations(text);
  },

  /**
   * Create safe option element for dropdowns
   * 
   * @param {string} value - Option value
   * @param {string} text - Option display text
   * @param {boolean} strictMode - Whether to use strict filtering (default: true)
   * @returns {string} Safe option HTML
   */
  createSafeOption: function createSafeOption(value, text) {
    var strictMode = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : true;
    var safeValue = this.sanitizeAttribute(value);
    var safeText = this.sanitizeForDisplay(text, strictMode);
    return "<option value=\"".concat(safeValue, "\">").concat(safeText, "</option>");
  },

  /**
   * Safely set HTML content of element
   * 
   * @param {jQuery|HTMLElement} element - Target element
   * @param {string} content - Content to set
   * @param {boolean} strictMode - Whether to use strict filtering (default: true)
   */
  setHtmlContent: function setHtmlContent(element, content) {
    var strictMode = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : true;
    var $element = $(element);
    var safeContent = this.sanitizeForDisplay(content, strictMode);
    $element.html(safeContent);
  },

  /**
   * Validate if string contains potentially dangerous patterns
   * 
   * @param {string} text - Text to validate
   * @returns {boolean} True if text contains dangerous patterns
   * 
   * @example
   * SecurityUtils.containsDangerousPatterns('<script>alert(1)</script>')
   * // Returns: true
   */
  containsDangerousPatterns: function containsDangerousPatterns(text) {
    if (!text) return false;
    var dangerousPatterns = [/<script[\s\S]*?<\/script>/gi, /<iframe[\s\S]*?<\/iframe>/gi, /<object[\s\S]*?<\/object>/gi, /<embed[\s\S]*?>/gi, /<form[\s\S]*?<\/form>/gi, /javascript:/gi, /data:text\/html/gi, /on\w+\s*=/gi, // Event handlers like onclick, onload, etc.
    /<img[^>]+onerror/gi, /<svg[^>]*onload/gi, /<style[\s\S]*?<\/style>/gi, /<link[\s\S]*?>/gi, /<meta[\s\S]*?>/gi, /expression\s*\(/gi, // CSS expressions
    /url\s*\(\s*javascript:/gi, /<\/?\w+[^>]*\s+src\s*=/gi, // Tags with src attribute (except allowed)
    /<\/?\w+[^>]*\s+href\s*=/gi // Tags with href attribute (except allowed)
    ];
    return dangerousPatterns.some(function (pattern) {
      return pattern.test(text);
    });
  },

  /**
   * Validate if text contains only safe icon structures and regular text
   * 
   * This method ensures that the text contains only:
   * - Plain text content
   * - Safe simple icons: <i class="..."></i>  
   * - Safe nested icons: <i class="icons">...</i>
   * 
   * @param {string} text - Text to validate
   * @returns {boolean} True if text is safe for dropdown display
   * 
   * @example
   * SecurityUtils.isSafeForDropdown('User <i class="phone icon"></i>')
   * // Returns: true
   * 
   * @example
   * SecurityUtils.isSafeForDropdown('User <script>alert(1)</script>')
   * // Returns: false
   */
  isSafeForDropdown: function isSafeForDropdown(text) {
    if (!text) return true; // Check for dangerous patterns first

    if (this.containsDangerousPatterns(text)) {
      return false;
    } // Remove all safe icon structures and check if remaining content is safe


    var tempText = this._removeSafeIcons(text); // After removing safe icons, there should only be plain text
    // Check for any remaining HTML tags


    var hasUnsafeTags = /<[^>]+>/g.test(tempText);
    return !hasUnsafeTags;
  },

  /**
   * Remove all safe icon structures from text
   * 
   * @private
   * @param {string} text - Text to process
   * @returns {string} Text with safe icons removed
   */
  _removeSafeIcons: function _removeSafeIcons(text) {
    var _this4 = this;

    // First remove nested icons
    var cleanText = text.replace(this._getNestedIconPattern(), function (match, outerClassName, innerContent) {
      if (_this4._isClassNameSafe(outerClassName) && _this4._processInnerIcons(innerContent) !== null) {
        return ''; // Remove safe nested icon
      }

      return match; // Keep unsafe icon for further validation
    }); // Then remove simple icons

    cleanText = cleanText.replace(/<i\s+class="([^"<>]*)">\s*<\/i>/gi, function (match, className) {
      if (_this4._isClassNameSafe(className)) {
        return ''; // Remove safe simple icon
      }

      return match; // Keep unsafe icon for further validation
    });
    return cleanText;
  },

  /**
   * Get statistics about safe icon processing
   * 
   * @param {string} text - Text to analyze
   * @returns {Object} Statistics object
   * 
   * @example
   * SecurityUtils.getProcessingStats('Text <i class="icon"></i> <script>alert(1)</script>')
   * // Returns: { safeSimpleIcons: 1, safeNestedIcons: 0, dangerousPatterns: 1, isSafeForDropdown: false, totalLength: 54 }
   */
  getProcessingStats: function getProcessingStats(text) {
    var _this5 = this;

    if (!text) return {
      safeSimpleIcons: 0,
      safeNestedIcons: 0,
      dangerousPatterns: 0,
      isSafeForDropdown: true,
      totalLength: 0
    }; // Count safe simple icons

    var simpleIconPattern = /<i\s+class="([^"<>]*)">\s*<\/i>/gi;

    var simpleMatches = _toConsumableArray(text.matchAll(simpleIconPattern));

    var safeSimpleIcons = simpleMatches.filter(function (match) {
      var className = match[1];
      return _this5._isClassNameSafe(className);
    }).length; // Count safe nested icons

    var nestedMatches = _toConsumableArray(text.matchAll(this._getNestedIconPattern()));

    var safeNestedIcons = nestedMatches.filter(function (match) {
      var outerClassName = match[1];
      var innerContent = match[2];
      return _this5._isClassNameSafe(outerClassName) && _this5._processInnerIcons(innerContent) !== null;
    }).length;
    var dangerousPatterns = this.containsDangerousPatterns(text) ? 1 : 0;
    var isSafeForDropdown = this.isSafeForDropdown(text);
    return {
      safeSimpleIcons: safeSimpleIcons,
      safeNestedIcons: safeNestedIcons,
      dangerousPatterns: dangerousPatterns,
      isSafeForDropdown: isSafeForDropdown,
      totalLength: text.length
    };
  },

  /**
   * Debug mode flag for development
   */
  debug: false,

  /**
   * Log security processing information (only in debug mode)
   * 
   * @private
   * @param {string} message - Debug message
   * @param {*} data - Additional data to log
   */
  _debugLog: function _debugLog(message) {
    var data = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : null;

    if (this.debug && console && console.log) {
      console.log("[SecurityUtils] ".concat(message), data || '');
    }
  }
};
/**
 * Legacy compatibility - provide old function names
 * @deprecated Use SecurityUtils.escapeHtml instead
 */

window.escapeHtmlSafe = function (text) {
  var allowIcons = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : false;
  console.warn('[SecurityUtils] escapeHtmlSafe is deprecated. Use SecurityUtils.escapeHtml instead.');
  return window.SecurityUtils.escapeHtml(text, allowIcons);
}; // Initialize debug mode based on environment


if (typeof globalDebugMode !== 'undefined' && globalDebugMode) {
  window.SecurityUtils.debug = true;
} // Log initialization in debug mode


window.SecurityUtils._debugLog('SecurityUtils initialized', {
  version: window.SecurityUtils.version,
  debug: window.SecurityUtils.debug
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9tYWluL3NlY3VyaXR5LXV0aWxzLmpzIl0sIm5hbWVzIjpbIndpbmRvdyIsIlNlY3VyaXR5VXRpbHMiLCJ2ZXJzaW9uIiwiZXNjYXBlSHRtbCIsInRleHQiLCJhbGxvd0ljb25zIiwiX3Byb2Nlc3NXaXRoU2FmZUljb25zIiwiX2VzY2FwZUh0bWxDb250ZW50IiwiaWNvbnMiLCJpY29uSW5kZXgiLCJ0ZXh0V2l0aE5lc3RlZFBsYWNlaG9sZGVycyIsIl9leHRyYWN0TmVzdGVkSWNvbnMiLCJsZW5ndGgiLCJ0ZXh0V2l0aEFsbFBsYWNlaG9sZGVycyIsIl9leHRyYWN0U2ltcGxlSWNvbnMiLCJlc2NhcGVkIiwicmVwbGFjZSIsIm1hdGNoIiwiaW5kZXgiLCJfZ2V0TmVzdGVkSWNvblBhdHRlcm4iLCJzdGFydEluZGV4IiwibmVzdGVkSWNvblBhdHRlcm4iLCJvdXRlckNsYXNzTmFtZSIsImlubmVyQ29udGVudCIsInNhZmVJbm5lckNvbnRlbnQiLCJfaXNDbGFzc05hbWVTYWZlIiwiX3Byb2Nlc3NJbm5lckljb25zIiwic2ltcGxlSWNvblBhdHRlcm4iLCJjbGFzc05hbWUiLCJpbm5lckljb25QYXR0ZXJuIiwibWF0Y2hlcyIsIm1hdGNoQWxsIiwiY29udGVudFdpdGhvdXRJY29ucyIsInRyaW0iLCJ0ZXN0IiwiJCIsImh0bWwiLCJzYW5pdGl6ZUF0dHJpYnV0ZSIsImVzY2FwZVRlbXBsYXRlUGFyYW1zIiwicGFyYW1zIiwiT2JqZWN0Iiwia2V5cyIsImZvckVhY2giLCJrZXkiLCJ2YWx1ZSIsInNhbml0aXplRm9yRGlzcGxheSIsInN0cmljdE1vZGUiLCJjb250YWluc0Rhbmdlcm91c1BhdHRlcm5zIiwiaXNTYWZlRm9yRHJvcGRvd24iLCJzYW5pdGl6ZUZvckRyb3Bkb3duIiwic2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMiLCJfZXNjYXBlRXhjZXB0VGFncyIsIl9nZXRJY29uVGFnUGF0dGVybiIsInNhbml0aXplUnVsZURlc2NyaXB0aW9uIiwiUmVnRXhwIiwic291cmNlIiwiYWxsb3dlZFRhZ3MiLCJTdHJpbmciLCJlc2NhcGUiLCJwYXJ0IiwicmVzdWx0IiwicG9zaXRpb24iLCJ0YWciLCJhcmdzIiwib2Zmc2V0IiwiZmluZCIsImFyZyIsInNsaWNlIiwic2FuaXRpemVFeHRlbnNpb25zQXBpQ29udGVudCIsImNyZWF0ZVNhZmVPcHRpb24iLCJzYWZlVmFsdWUiLCJzYWZlVGV4dCIsInNldEh0bWxDb250ZW50IiwiZWxlbWVudCIsImNvbnRlbnQiLCIkZWxlbWVudCIsInNhZmVDb250ZW50IiwiZGFuZ2Vyb3VzUGF0dGVybnMiLCJzb21lIiwicGF0dGVybiIsInRlbXBUZXh0IiwiX3JlbW92ZVNhZmVJY29ucyIsImhhc1Vuc2FmZVRhZ3MiLCJjbGVhblRleHQiLCJnZXRQcm9jZXNzaW5nU3RhdHMiLCJzYWZlU2ltcGxlSWNvbnMiLCJzYWZlTmVzdGVkSWNvbnMiLCJ0b3RhbExlbmd0aCIsInNpbXBsZU1hdGNoZXMiLCJmaWx0ZXIiLCJuZXN0ZWRNYXRjaGVzIiwiZGVidWciLCJfZGVidWdMb2ciLCJtZXNzYWdlIiwiZGF0YSIsImNvbnNvbGUiLCJsb2ciLCJlc2NhcGVIdG1sU2FmZSIsIndhcm4iLCJnbG9iYWxEZWJ1Z01vZGUiXSwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7OztBQUFBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7O0FBRUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0FBLE1BQU0sQ0FBQ0MsYUFBUCxHQUF1QjtBQUVuQjtBQUNKO0FBQ0E7QUFDSUMsRUFBQUEsT0FBTyxFQUFFLE9BTFU7O0FBT25CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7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QkgsT0FBL0IsR0FBMENDLElBQUksSUFBSSxFQUFsRDtBQUNIO0FBQ0o7QUE1akJrQixDQUF2QjtBQStqQkE7QUFDQTtBQUNBO0FBQ0E7O0FBQ0E5RixNQUFNLENBQUNpRyxjQUFQLEdBQXdCLFVBQVM3RixJQUFULEVBQW1DO0FBQUEsTUFBcEJDLFVBQW9CLHVFQUFQLEtBQU87QUFDdkQwRixFQUFBQSxPQUFPLENBQUNHLElBQVIsQ0FBYSxxRkFBYjtBQUNBLFNBQU9sRyxNQUFNLENBQUNDLGFBQVAsQ0FBcUJFLFVBQXJCLENBQWdDQyxJQUFoQyxFQUFzQ0MsVUFBdEMsQ0FBUDtBQUNILENBSEQsQyxDQUtBOzs7QUFDQSxJQUFJLE9BQU84RixlQUFQLEtBQTJCLFdBQTNCLElBQTBDQSxlQUE5QyxFQUErRDtBQUMzRG5HLEVBQUFBLE1BQU0sQ0FBQ0MsYUFBUCxDQUFxQjBGLEtBQXJCLEdBQTZCLElBQTdCO0FBQ0gsQyxDQUVEOzs7QUFDQTNGLE1BQU0sQ0FBQ0MsYUFBUCxDQUFxQjJGLFNBQXJCLENBQStCLDJCQUEvQixFQUE0RDtBQUN4RDFGLEVBQUFBLE9BQU8sRUFBRUYsTUFBTSxDQUFDQyxhQUFQLENBQXFCQyxPQUQwQjtBQUV4RHlGLEVBQUFBLEtBQUssRUFBRTNGLE1BQU0sQ0FBQ0MsYUFBUCxDQUFxQjBGO0FBRjRCLENBQTVEIiwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjUgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyoqXG4gKiBHbG9iYWwgU2VjdXJpdHkgVXRpbGl0aWVzIGZvciBNaWtvUEJYIEFkbWluIENhYmluZXRcbiAqIFxuICogUHJvdmlkZXMgc2VjdXJlIEhUTUwgZXNjYXBpbmcgd2l0aCBzZWxlY3RpdmUgaWNvbiBzdXBwb3J0IGFjcm9zcyBhbGwgbW9kdWxlcy5cbiAqIEltcGxlbWVudHMgRGVmZW5zZS1pbi1EZXB0aCBzdHJhdGVneSBhZ2FpbnN0IFhTUyBhdHRhY2tzLlxuICogXG4gKiBAdmVyc2lvbiAxLjAuMFxuICogQGF1dGhvciBNaWtvUEJYIERldmVsb3BtZW50IFRlYW1cbiAqL1xud2luZG93LlNlY3VyaXR5VXRpbHMgPSB7XG4gICAgXG4gICAgLyoqXG4gICAgICogVmVyc2lvbiBmb3IgY29tcGF0aWJpbGl0eSB0cmFja2luZ1xuICAgICAqL1xuICAgIHZlcnNpb246ICcxLjAuMCcsXG4gICAgXG4gICAgLyoqXG4gICAgICogU2FmZWx5IGVzY2FwZSBIVE1MIHdoaWxlIHByZXNlcnZpbmcgc2FmZSBpY29uIHRhZ3NcbiAgICAgKiBcbiAgICAgKiBUaGlzIGZ1bmN0aW9uIGltcGxlbWVudHMgYSBwbGFjZWhvbGRlci1iYXNlZCBhcHByb2FjaCB0byBhbGxvdyBzYWZlIGljb25zXG4gICAgICogd2hpbGUgcHJvdGVjdGluZyBhZ2FpbnN0IFhTUyBhdHRhY2tzLiBTYWZlIGljb25zIGFyZSBleHRyYWN0ZWQgYmVmb3JlXG4gICAgICogSFRNTCBlc2NhcGluZyBhbmQgcmVzdG9yZWQgYWZ0ZXJ3YXJkcy5cbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gZXNjYXBlXG4gICAgICogQHBhcmFtIHtib29sZWFufSBhbGxvd0ljb25zIC0gV2hldGhlciB0byBhbGxvdyA8aT4gdGFncyBmb3IgaWNvbnMgKGRlZmF1bHQ6IGZhbHNlKVxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFNhZmUgSFRNTCBjb250ZW50XG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiAvLyBCYXNpYyBIVE1MIGVzY2FwaW5nXG4gICAgICogU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKCc8c2NyaXB0PmFsZXJ0KFwiWFNTXCIpPC9zY3JpcHQ+JylcbiAgICAgKiAvLyBSZXR1cm5zOiAnJmx0O3NjcmlwdCZndDthbGVydCgmcXVvdDtYU1MmcXVvdDspJmx0Oy9zY3JpcHQmZ3Q7J1xuICAgICAqIFxuICAgICAqIEBleGFtcGxlXG4gICAgICogLy8gU2FmZSBpY29uIHByZXNlcnZhdGlvblxuICAgICAqIFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbCgnU2FsZXMgPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPicsIHRydWUpXG4gICAgICogLy8gUmV0dXJuczogJ1NhbGVzIDxpIGNsYXNzPVwicGhvbmUgaWNvblwiPjwvaT4nXG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiAvLyBEYW5nZXJvdXMgaWNvbiBibG9ja2luZ1xuICAgICAqIFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbCgnU2FsZXMgPGkgY2xhc3M9XCJwaG9uZSBpY29uXCIgb25jbGljaz1cImFsZXJ0KDEpXCI+PC9pPicsIHRydWUpXG4gICAgICogLy8gUmV0dXJuczogJ1NhbGVzICZsdDtpIGNsYXNzPSZxdW90O3Bob25lIGljb24mcXVvdDsgb25jbGljaz0mcXVvdDthbGVydCgxKSZxdW90OyZndDsmbHQ7L2kmZ3Q7J1xuICAgICAqL1xuICAgIGVzY2FwZUh0bWwodGV4dCwgYWxsb3dJY29ucyA9IGZhbHNlKSB7XG4gICAgICAgIGlmICghdGV4dCkgcmV0dXJuICcnO1xuICAgICAgICBcbiAgICAgICAgaWYgKGFsbG93SWNvbnMpIHtcbiAgICAgICAgICAgIHJldHVybiB0aGlzLl9wcm9jZXNzV2l0aFNhZmVJY29ucyh0ZXh0KTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gSWYgbm8gaWNvbnMgYWxsb3dlZCwganVzdCBlc2NhcGUgZXZlcnl0aGluZ1xuICAgICAgICByZXR1cm4gdGhpcy5fZXNjYXBlSHRtbENvbnRlbnQodGV4dCk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBQcm9jZXNzIHRleHQgd2l0aCBzYWZlIGljb24gZXh0cmFjdGlvbiBhbmQgcmVzdG9yYXRpb25cbiAgICAgKiBcbiAgICAgKiBTdXBwb3J0cyBib3RoIHNpbXBsZSBpY29ucyBhbmQgbmVzdGVkIGljb24gc3RydWN0dXJlczpcbiAgICAgKiAtIFNpbXBsZTogPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPlxuICAgICAqIC0gTmVzdGVkOiA8aSBjbGFzcz1cImljb25zXCI+PGkgY2xhc3M9XCJ1c2VyIG91dGxpbmUgaWNvblwiPjwvaT48aSBjbGFzcz1cInRvcCByaWdodCBjb3JuZXIgYWx0ZXJuYXRlIG1vYmlsZSBpY29uXCI+PC9pPjwvaT5cbiAgICAgKiBcbiAgICAgKiBAcHJpdmF0ZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gVGV4dCB0byBwcm9jZXNzXG4gICAgICogQHJldHVybnMge3N0cmluZ30gUHJvY2Vzc2VkIHNhZmUgSFRNTFxuICAgICAqL1xuICAgIF9wcm9jZXNzV2l0aFNhZmVJY29ucyh0ZXh0KSB7XG4gICAgICAgIGNvbnN0IGljb25zID0gW107XG4gICAgICAgIGxldCBpY29uSW5kZXggPSAwO1xuICAgICAgICBcbiAgICAgICAgLy8gRmlyc3QsIGV4dHJhY3QgbmVzdGVkIGljb24gc3RydWN0dXJlc1xuICAgICAgICBjb25zdCB0ZXh0V2l0aE5lc3RlZFBsYWNlaG9sZGVycyA9IHRoaXMuX2V4dHJhY3ROZXN0ZWRJY29ucyh0ZXh0LCBpY29ucywgaWNvbkluZGV4KTtcbiAgICAgICAgaWNvbkluZGV4ID0gaWNvbnMubGVuZ3RoO1xuICAgICAgICBcbiAgICAgICAgLy8gVGhlbiBleHRyYWN0IHNpbXBsZSBpY29ucyBmcm9tIHJlbWFpbmluZyB0ZXh0XG4gICAgICAgIGNvbnN0IHRleHRXaXRoQWxsUGxhY2Vob2xkZXJzID0gdGhpcy5fZXh0cmFjdFNpbXBsZUljb25zKHRleHRXaXRoTmVzdGVkUGxhY2Vob2xkZXJzLCBpY29ucywgaWNvbkluZGV4KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEVzY2FwZSBhbGwgSFRNTCBpbiB0ZXh0IHdpdGggcGxhY2Vob2xkZXJzXG4gICAgICAgIGNvbnN0IGVzY2FwZWQgPSB0aGlzLl9lc2NhcGVIdG1sQ29udGVudCh0ZXh0V2l0aEFsbFBsYWNlaG9sZGVycyk7XG4gICAgICAgIFxuICAgICAgICAvLyBSZXN0b3JlIHNhZmUgaWNvbnMgYnkgcmVwbGFjaW5nIHBsYWNlaG9sZGVyc1xuICAgICAgICByZXR1cm4gZXNjYXBlZC5yZXBsYWNlKC9fX1NBRkVfSUNPTl8oXFxkKylfXy9nLCAobWF0Y2gsIGluZGV4KSA9PiB7XG4gICAgICAgICAgICByZXR1cm4gaWNvbnNbaW5kZXhdIHx8ICcnO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQnVpbGQgdGhlIHBhdHRlcm4gZm9yIG5lc3RlZCBpY29uIHN0cnVjdHVyZXMgbGlrZSA8aSBjbGFzcz1cImljb25zXCI+Li4uPC9pPlxuICAgICAqXG4gICAgICogTWF0Y2hlcyBhbiBvdXRlciA8aSBjbGFzcz1cIi4uLmljb25zLi4uXCI+IHdyYXBwaW5nIG9uZSBvciBtb3JlIGVtcHR5IGlubmVyXG4gICAgICogPGkgY2xhc3M9XCIuLi5cIj48L2k+IHRhZ3MuIElubmVyIHRhZ3MgYXJlIG1hdGNoZWQgZXhwbGljaXRseSwgc28gdGhlIGZpcnN0XG4gICAgICogaW5uZXIgPC9pPiBkb2VzIG5vdCB0ZXJtaW5hdGUgdGhlIG91dGVyIG1hdGNoLlxuICAgICAqIEdyb3VwIDEgLSBvdXRlciBjbGFzcyBuYW1lLCBncm91cCAyIC0gaW5uZXIgaWNvbnMgbWFya3VwLlxuICAgICAqXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcmV0dXJucyB7UmVnRXhwfSBOZXcgZ2xvYmFsLCBjYXNlLWluc2Vuc2l0aXZlIHBhdHRlcm5cbiAgICAgKi9cbiAgICBfZ2V0TmVzdGVkSWNvblBhdHRlcm4oKSB7XG4gICAgICAgIHJldHVybiAvPGlcXHMrY2xhc3M9XCIoW15cIjw+XSppY29uc1teXCI8Pl0qKVwiPigoPzpcXHMqPGlcXHMrY2xhc3M9XCJbXlwiPD5dKlwiPlxccyo8XFwvaT4pKylcXHMqPFxcL2k+L2dpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBFeHRyYWN0IG5lc3RlZCBpY29uIHN0cnVjdHVyZXMgbGlrZSA8aSBjbGFzcz1cImljb25zXCI+Li4uPC9pPlxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIHByb2Nlc3NcbiAgICAgKiBAcGFyYW0ge0FycmF5fSBpY29ucyAtIEFycmF5IHRvIHN0b3JlIGZvdW5kIGljb25zXG4gICAgICogQHBhcmFtIHtudW1iZXJ9IHN0YXJ0SW5kZXggLSBTdGFydGluZyBpbmRleCBmb3IgcGxhY2Vob2xkZXJzXG4gICAgICogQHJldHVybnMge3N0cmluZ30gVGV4dCB3aXRoIG5lc3RlZCBpY29ucyByZXBsYWNlZCBieSBwbGFjZWhvbGRlcnNcbiAgICAgKi9cbiAgICBfZXh0cmFjdE5lc3RlZEljb25zKHRleHQsIGljb25zLCBzdGFydEluZGV4KSB7XG4gICAgICAgIGNvbnN0IG5lc3RlZEljb25QYXR0ZXJuID0gdGhpcy5fZ2V0TmVzdGVkSWNvblBhdHRlcm4oKTtcbiAgICAgICAgbGV0IGljb25JbmRleCA9IHN0YXJ0SW5kZXg7XG5cbiAgICAgICAgcmV0dXJuIHRleHQucmVwbGFjZShuZXN0ZWRJY29uUGF0dGVybiwgKG1hdGNoLCBvdXRlckNsYXNzTmFtZSwgaW5uZXJDb250ZW50KSA9PiB7XG4gICAgICAgICAgICAvLyBWYWxpZGF0ZSBvdXRlciBjbGFzcyBuYW1lIGFuZCBhbGwgaW5uZXIgaWNvbnNcbiAgICAgICAgICAgIGNvbnN0IHNhZmVJbm5lckNvbnRlbnQgPSB0aGlzLl9pc0NsYXNzTmFtZVNhZmUob3V0ZXJDbGFzc05hbWUpXG4gICAgICAgICAgICAgICAgPyB0aGlzLl9wcm9jZXNzSW5uZXJJY29ucyhpbm5lckNvbnRlbnQpXG4gICAgICAgICAgICAgICAgOiBudWxsO1xuICAgICAgICAgICAgaWYgKHNhZmVJbm5lckNvbnRlbnQgPT09IG51bGwpIHtcbiAgICAgICAgICAgICAgICAvLyBSZWplY3RlZCBmcmFnbWVudDoga2VlcCBpdCBvdXQgb2YgbGF0ZXIgcGFzc2VzIGFuZCBlc2NhcGUgaXQgZXhhY3RseSBvbmNlXG4gICAgICAgICAgICAgICAgaWNvbnNbaWNvbkluZGV4XSA9IHRoaXMuX2VzY2FwZUh0bWxDb250ZW50KG1hdGNoKTtcbiAgICAgICAgICAgICAgICByZXR1cm4gYF9fU0FGRV9JQ09OXyR7aWNvbkluZGV4Kyt9X19gO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBSZWNvbnN0cnVjdCBzYWZlIG5lc3RlZCBpY29uXG4gICAgICAgICAgICBpY29uc1tpY29uSW5kZXhdID0gYDxpIGNsYXNzPVwiJHtvdXRlckNsYXNzTmFtZX1cIj4ke3NhZmVJbm5lckNvbnRlbnR9PC9pPmA7XG4gICAgICAgICAgICByZXR1cm4gYF9fU0FGRV9JQ09OXyR7aWNvbkluZGV4Kyt9X19gO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRXh0cmFjdCBzaW1wbGUgaWNvbiBzdHJ1Y3R1cmVzIGxpa2UgPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPlxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIHByb2Nlc3NcbiAgICAgKiBAcGFyYW0ge0FycmF5fSBpY29ucyAtIEFycmF5IHRvIHN0b3JlIGZvdW5kIGljb25zXG4gICAgICogQHBhcmFtIHtudW1iZXJ9IHN0YXJ0SW5kZXggLSBTdGFydGluZyBpbmRleCBmb3IgcGxhY2Vob2xkZXJzXG4gICAgICogQHJldHVybnMge3N0cmluZ30gVGV4dCB3aXRoIHNpbXBsZSBpY29ucyByZXBsYWNlZCBieSBwbGFjZWhvbGRlcnNcbiAgICAgKi9cbiAgICBfZXh0cmFjdFNpbXBsZUljb25zKHRleHQsIGljb25zLCBzdGFydEluZGV4KSB7XG4gICAgICAgIC8vIFBhdHRlcm4gdG8gbWF0Y2ggc2ltcGxlIGljb24gdGFnczogPGkgY2xhc3M9XCIuLi5cIj48L2k+XG4gICAgICAgIGNvbnN0IHNpbXBsZUljb25QYXR0ZXJuID0gLzxpXFxzK2NsYXNzPVwiKFteXCI8Pl0qKVwiPlxccyo8XFwvaT4vZ2k7XG4gICAgICAgIGxldCBpY29uSW5kZXggPSBzdGFydEluZGV4O1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIHRleHQucmVwbGFjZShzaW1wbGVJY29uUGF0dGVybiwgKG1hdGNoLCBjbGFzc05hbWUpID0+IHtcbiAgICAgICAgICAgIC8vIFZhbGlkYXRlIGNsYXNzIGF0dHJpYnV0ZSBjb250YWlucyBvbmx5IHNhZmUgY2hhcmFjdGVyc1xuICAgICAgICAgICAgaWYgKHRoaXMuX2lzQ2xhc3NOYW1lU2FmZShjbGFzc05hbWUpKSB7XG4gICAgICAgICAgICAgICAgaWNvbnNbaWNvbkluZGV4XSA9IG1hdGNoO1xuICAgICAgICAgICAgICAgIHJldHVybiBgX19TQUZFX0lDT05fJHtpY29uSW5kZXgrK31fX2A7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICAvLyBSZWplY3RlZCBmcmFnbWVudDogZXNjYXBlIGl0IGV4YWN0bHkgb25jZSB2aWEgcGxhY2Vob2xkZXIsXG4gICAgICAgICAgICAvLyB0aGUgc3Vycm91bmRpbmcgdGV4dCBpcyBlc2NhcGVkIGxhdGVyIGJ5IF9wcm9jZXNzV2l0aFNhZmVJY29ucygpXG4gICAgICAgICAgICBpY29uc1tpY29uSW5kZXhdID0gdGhpcy5fZXNjYXBlSHRtbENvbnRlbnQobWF0Y2gpO1xuICAgICAgICAgICAgcmV0dXJuIGBfX1NBRkVfSUNPTl8ke2ljb25JbmRleCsrfV9fYDtcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFByb2Nlc3MgaW5uZXIgaWNvbnMgd2l0aGluIG5lc3RlZCBzdHJ1Y3R1cmVzXG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gaW5uZXJDb250ZW50IC0gSW5uZXIgY29udGVudCB0byBwcm9jZXNzXG4gICAgICogQHJldHVybnMge3N0cmluZ3xudWxsfSBTYWZlIGlubmVyIGNvbnRlbnQgb3IgbnVsbCBpZiB1bnNhZmVcbiAgICAgKi9cbiAgICBfcHJvY2Vzc0lubmVySWNvbnMoaW5uZXJDb250ZW50KSB7XG4gICAgICAgIC8vIFBhdHRlcm4gdG8gbWF0Y2ggaW5uZXIgaWNvbnNcbiAgICAgICAgY29uc3QgaW5uZXJJY29uUGF0dGVybiA9IC88aVxccytjbGFzcz1cIihbXlwiPD5dKilcIj5cXHMqPFxcL2k+L2dpO1xuICAgICAgICBjb25zdCBtYXRjaGVzID0gWy4uLmlubmVyQ29udGVudC5tYXRjaEFsbChpbm5lckljb25QYXR0ZXJuKV07XG4gICAgICAgIFxuICAgICAgICAvLyBWYWxpZGF0ZSBhbGwgaW5uZXIgaWNvbnMgYXJlIHNhZmVcbiAgICAgICAgZm9yIChjb25zdCBtYXRjaCBvZiBtYXRjaGVzKSB7XG4gICAgICAgICAgICBjb25zdCBjbGFzc05hbWUgPSBtYXRjaFsxXTtcbiAgICAgICAgICAgIGlmICghdGhpcy5faXNDbGFzc05hbWVTYWZlKGNsYXNzTmFtZSkpIHtcbiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsgLy8gVW5zYWZlIGlubmVyIGljb24gZm91bmRcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gQ2hlY2sgaWYgdGhlcmUncyBhbnkgY29udGVudCBvdGhlciB0aGFuIHNhZmUgaWNvbnMgYW5kIHdoaXRlc3BhY2VcbiAgICAgICAgY29uc3QgY29udGVudFdpdGhvdXRJY29ucyA9IGlubmVyQ29udGVudC5yZXBsYWNlKGlubmVySWNvblBhdHRlcm4sICcnKS50cmltKCk7XG4gICAgICAgIGlmIChjb250ZW50V2l0aG91dEljb25zICE9PSAnJykge1xuICAgICAgICAgICAgcmV0dXJuIG51bGw7IC8vIENvbnRhaW5zIG5vbi1pY29uIGNvbnRlbnRcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGlubmVyQ29udGVudDsgLy8gQWxsIGlubmVyIGljb25zIGFyZSBzYWZlXG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBWYWxpZGF0ZSBpZiBjbGFzcyBuYW1lIGNvbnRhaW5zIG9ubHkgc2FmZSBjaGFyYWN0ZXJzXG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gY2xhc3NOYW1lIC0gQ1NTIGNsYXNzIG5hbWUgdG8gdmFsaWRhdGVcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gVHJ1ZSBpZiBjbGFzcyBuYW1lIGlzIHNhZmVcbiAgICAgKi9cbiAgICBfaXNDbGFzc05hbWVTYWZlKGNsYXNzTmFtZSkge1xuICAgICAgICAvLyBBbGxvdyBvbmx5IGFscGhhbnVtZXJpYyBjaGFyYWN0ZXJzLCBzcGFjZXMsIGh5cGhlbnMsIGFuZCB1bmRlcnNjb3Jlc1xuICAgICAgICByZXR1cm4gL15bYS16QS1aMC05XFxzXFwtX10rJC8udGVzdChjbGFzc05hbWUpO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogRXNjYXBlIEhUTUwgY29udGVudCB1c2luZyBqUXVlcnkncyBzYWZlIG1ldGhvZFxuICAgICAqXG4gICAgICogVGV4dCBub2RlIHNlcmlhbGl6YXRpb24gZXNjYXBlcyBvbmx5ICYsIDwgYW5kID4sIHNvIHF1b3RlcyBhcmUgZXNjYXBlZCBhcyB3ZWxsXG4gICAgICogdG8ga2VlcCB0aGUgcmVzdWx0IHNhZmUgaW5zaWRlIHF1b3RlZCBhdHRyaWJ1dGVzLlxuICAgICAqXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gZXNjYXBlXG4gICAgICogQHJldHVybnMge3N0cmluZ30gRXNjYXBlZCBIVE1MXG4gICAgICovXG4gICAgX2VzY2FwZUh0bWxDb250ZW50KHRleHQpIHtcbiAgICAgICAgcmV0dXJuICQoJzxkaXY+JykudGV4dCh0ZXh0KS5odG1sKClcbiAgICAgICAgICAgIC5yZXBsYWNlKC9cIi9nLCAnJnF1b3Q7JylcbiAgICAgICAgICAgIC5yZXBsYWNlKC8nL2csICcmIzM5OycpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTYW5pdGl6ZSB0ZXh0IGZvciB1c2UgaW4gSFRNTCBhdHRyaWJ1dGVzXG4gICAgICogXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIHNhbml0aXplXG4gICAgICogQHJldHVybnMge3N0cmluZ30gU2FuaXRpemVkIHRleHQgc2FmZSBmb3IgYXR0cmlidXRlc1xuICAgICAqIFxuICAgICAqIEBleGFtcGxlXG4gICAgICogU2VjdXJpdHlVdGlscy5zYW5pdGl6ZUF0dHJpYnV0ZSgndmFsdWVcIm9uY2xpY2s9XCJhbGVydCgxKScpXG4gICAgICogLy8gUmV0dXJuczogJ3ZhbHVlJnF1b3Q7b25jbGljaz0mcXVvdDthbGVydCgxKSdcbiAgICAgKi9cbiAgICBzYW5pdGl6ZUF0dHJpYnV0ZSh0ZXh0KSB7XG4gICAgICAgIGlmICghdGV4dCkgcmV0dXJuICcnO1xuICAgICAgICByZXR1cm4gdGhpcy5fZXNjYXBlSHRtbENvbnRlbnQodGV4dCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEVzY2FwZSBldmVyeSBzdHJpbmcgdmFsdWUgb2YgYSBwbGFjZWhvbGRlciBtYXAgYmVmb3JlIGl0IGlzIHN1YnN0aXR1dGVkIGludG8gYW5cbiAgICAgKiBIVE1MIHRyYW5zbGF0aW9uIHRlbXBsYXRlLCBlLmcuIGkxOG4obWVzc2FnZVRwbCwgbWVzc2FnZVBhcmFtcykgZm9yIGFkdmljZSBtZXNzYWdlcy5cbiAgICAgKiBRdW90ZXMgYXJlIGVzY2FwZWQgYXMgd2VsbCBiZWNhdXNlIHBsYWNlaG9sZGVycyBzdWNoIGFzICV1cmwlIHNpdCBpbnNpZGUgYXR0cmlidXRlcy5cbiAgICAgKlxuICAgICAqIEBwYXJhbSB7T2JqZWN0fG51bGx9IHBhcmFtcyAtIFBsYWNlaG9sZGVyIHZhbHVlc1xuICAgICAqIEByZXR1cm5zIHtPYmplY3R8bnVsbH0gQ29weSBvZiBwYXJhbXMgd2l0aCBIVE1MLWVzY2FwZWQgc3RyaW5nIHZhbHVlc1xuICAgICAqXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiBTZWN1cml0eVV0aWxzLmVzY2FwZVRlbXBsYXRlUGFyYW1zKHtyZWNvcmQ6ICc8aW1nIHNyYz14IG9uZXJyb3I9YWxlcnQoMSk+IDwyMDE+J30pXG4gICAgICogLy8gUmV0dXJuczoge3JlY29yZDogJyZsdDtpbWcgc3JjPXggb25lcnJvcj1hbGVydCgxKSZndDsgJmx0OzIwMSZndDsnfVxuICAgICAqL1xuICAgIGVzY2FwZVRlbXBsYXRlUGFyYW1zKHBhcmFtcykge1xuICAgICAgICBpZiAocGFyYW1zID09PSBudWxsIHx8IHR5cGVvZiBwYXJhbXMgIT09ICdvYmplY3QnKSB7XG4gICAgICAgICAgICByZXR1cm4gcGFyYW1zO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGVzY2FwZWQgPSB7fTtcbiAgICAgICAgT2JqZWN0LmtleXMocGFyYW1zKS5mb3JFYWNoKChrZXkpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gcGFyYW1zW2tleV07XG4gICAgICAgICAgICBlc2NhcGVkW2tleV0gPSB0eXBlb2YgdmFsdWUgPT09ICdzdHJpbmcnXG4gICAgICAgICAgICAgICAgPyB2YWx1ZS5yZXBsYWNlKC8mL2csICcmYW1wOycpXG4gICAgICAgICAgICAgICAgICAgIC5yZXBsYWNlKC88L2csICcmbHQ7JylcbiAgICAgICAgICAgICAgICAgICAgLnJlcGxhY2UoLz4vZywgJyZndDsnKVxuICAgICAgICAgICAgICAgICAgICAucmVwbGFjZSgvXCIvZywgJyZxdW90OycpXG4gICAgICAgICAgICAgICAgICAgIC5yZXBsYWNlKC8nL2csICcmIzM5OycpXG4gICAgICAgICAgICAgICAgOiB2YWx1ZTtcbiAgICAgICAgfSk7XG4gICAgICAgIHJldHVybiBlc2NhcGVkO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTYW5pdGl6ZSB0ZXh0IGZvciBkaXNwbGF5IHdpdGggY29uZmlndXJhYmxlIHN0cmljdG5lc3NcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gc2FuaXRpemVcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IHN0cmljdE1vZGUgLSBJZiB0cnVlLCB1c2VzIHN0cmljdCB2YWxpZGF0aW9uIGZvciB1c2VyIGlucHV0LlxuICAgICAqICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIElmIGZhbHNlLCB1c2VzIGxlc3Mgc3RyaWN0IHZhbGlkYXRpb24gZm9yIHRydXN0ZWQgQVBJIGNvbnRlbnQuXG4gICAgICogQHJldHVybnMge3N0cmluZ30gU2FuaXRpemVkIHRleHRcbiAgICAgKiBcbiAgICAgKiBAZXhhbXBsZVxuICAgICAqIC8vIFN0cmljdCBtb2RlIGZvciB1c2VyIGlucHV0XG4gICAgICogU2VjdXJpdHlVdGlscy5zYW5pdGl6ZUZvckRpc3BsYXkoJ1VzZXIgPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPicsIHRydWUpXG4gICAgICogXG4gICAgICogQGV4YW1wbGUgIFxuICAgICAqIC8vIExlc3Mgc3RyaWN0IGZvciBBUEkgY29udGVudFxuICAgICAqIFNlY3VyaXR5VXRpbHMuc2FuaXRpemVGb3JEaXNwbGF5KCc8aSBjbGFzcz1cInBob25lIGljb25cIj48L2k+IFVzZXIgTmFtZScsIGZhbHNlKVxuICAgICAqL1xuICAgIHNhbml0aXplRm9yRGlzcGxheSh0ZXh0LCBzdHJpY3RNb2RlID0gdHJ1ZSkge1xuICAgICAgICBpZiAoIXRleHQpIHJldHVybiAnJztcbiAgICAgICAgXG4gICAgICAgIC8vIEFsd2F5cyBjaGVjayBmb3IgZGFuZ2Vyb3VzIHBhdHRlcm5zIGZpcnN0XG4gICAgICAgIGlmICh0aGlzLmNvbnRhaW5zRGFuZ2Vyb3VzUGF0dGVybnModGV4dCkpIHtcbiAgICAgICAgICAgIHJldHVybiB0aGlzLl9lc2NhcGVIdG1sQ29udGVudCh0ZXh0KTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgaWYgKHN0cmljdE1vZGUpIHtcbiAgICAgICAgICAgIC8vIFN0cmljdCB2YWxpZGF0aW9uOiBvbmx5IGFsbG93IGNvbXBsZXRlbHkgc2FmZSBjb250ZW50XG4gICAgICAgICAgICByZXR1cm4gdGhpcy5pc1NhZmVGb3JEcm9wZG93bih0ZXh0KSA/IFxuICAgICAgICAgICAgICAgIHRoaXMuZXNjYXBlSHRtbCh0ZXh0LCB0cnVlKSA6IFxuICAgICAgICAgICAgICAgIHRoaXMuX2VzY2FwZUh0bWxDb250ZW50KHRleHQpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgLy8gTGVzcyBzdHJpY3Q6IGFsbG93IHNhZmUgaWNvbnMgZnJvbSB0cnVzdGVkIHNvdXJjZXNcbiAgICAgICAgICAgIHJldHVybiB0aGlzLmVzY2FwZUh0bWwodGV4dCwgdHJ1ZSk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogU2FuaXRpemUgdGV4dCBmb3IgZHJvcGRvd24gZGlzcGxheSAoc3RyaWN0IG1vZGUpXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIHNhbml0aXplXG4gICAgICogQHJldHVybnMge3N0cmluZ30gU2FuaXRpemVkIHRleHRcbiAgICAgKi9cbiAgICBzYW5pdGl6ZUZvckRyb3Bkb3duKHRleHQpIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuc2FuaXRpemVGb3JEaXNwbGF5KHRleHQsIHRydWUpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTYW5pdGl6ZSBvYmplY3QgcmVwcmVzZW50YXRpb25zIHdpdGggZW5oYW5jZWQgWFNTIHByb3RlY3Rpb24gd2hpbGUgcHJlc2VydmluZyBzYWZlIGljb25zXG4gICAgICogXG4gICAgICogVW5pdmVyc2FsIG1ldGhvZCBmb3Igc2FuaXRpemluZyBhbGwgb2JqZWN0IHJlcHJlc2VudGF0aW9uIGRhdGEgZnJvbSBSRVNUIEFQSS5cbiAgICAgKiBIYW5kbGVzIEV4dGVuc2lvbnMsIE5ldHdvcmtGaWx0ZXJzLCBTb3VuZEZpbGVzLCBDYWxsUXVldWVzLCBhbmQgb3RoZXIgTWlrb1BCWCBvYmplY3RzLlxuICAgICAqIFVzZXMgY29tcHJlaGVuc2l2ZSB3aGl0ZWxpc3QgYXBwcm9hY2ggZm9yIG1heGltdW0gc2VjdXJpdHkgd2l0aCBwcm9wZXIgZnVuY3Rpb25hbGl0eS5cbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gc2FuaXRpemVcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBTYW5pdGl6ZWQgdGV4dCB3aXRoIHByZXNlcnZlZCBzYWZlIGljb25zXG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiAvLyBTYWZlIGljb25zIGFyZSBwcmVzZXJ2ZWQgKEV4dGVuc2lvbnMpXG4gICAgICogU2VjdXJpdHlVdGlscy5zYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucygnPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPiBKb2huIERvZScpXG4gICAgICogLy8gUmV0dXJuczogJzxpIGNsYXNzPVwicGhvbmUgaWNvblwiPjwvaT4gSm9obiBEb2UnXG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiAvLyBTYWZlIGljb25zIGFyZSBwcmVzZXJ2ZWQgKE5ldHdvcmtGaWx0ZXJzKVxuICAgICAqIFNlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMoJzxpIGNsYXNzPVwiZ2xvYmUgaWNvblwiPjwvaT4gQW55IE5ldHdvcmsnKVxuICAgICAqIC8vIFJldHVybnM6ICc8aSBjbGFzcz1cImdsb2JlIGljb25cIj48L2k+IEFueSBOZXR3b3JrJ1xuICAgICAqIFxuICAgICAqIEBleGFtcGxlXG4gICAgICogLy8gWFNTIGF0dGFja3MgYXJlIGJsb2NrZWRcbiAgICAgKiBTZWN1cml0eVV0aWxzLnNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKCc8c2NyaXB0PmFsZXJ0KFwiWFNTXCIpPC9zY3JpcHQ+JylcbiAgICAgKiAvLyBSZXR1cm5zOiAnJmx0O3NjcmlwdCZndDthbGVydCgmcXVvdDtYU1MmcXVvdDspJmx0Oy9zY3JpcHQmZ3Q7J1xuICAgICAqL1xuICAgIHNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKHRleHQpIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuX2VzY2FwZUV4Y2VwdFRhZ3ModGV4dCwgdGhpcy5fZ2V0SWNvblRhZ1BhdHRlcm4oKSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFNhbml0aXplIHJ1bGUgZGVzY3JpcHRpb25zIGJ1aWx0IGJ5IHRoZSBSRVNUIEFQSSAocm91dGVzLCBvZmYtd29yayB0aW1lIGFjdGlvbnMpXG4gICAgICpcbiAgICAgKiBCZXNpZGVzIGljb25zIHRoZXkgY29udGFpbiA8Yj4gYW5kIDxzcGFuIGNsYXNzPVwiY2FsbGVyaWR8cHJvdmlkZXJcIj4gZnJvbSB0cmFuc2xhdGlvbnMgYW5kIHRlbXBsYXRlcy5cbiAgICAgKlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gVGV4dCB0byBzYW5pdGl6ZVxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFNhZmUgSFRNTFxuICAgICAqL1xuICAgIHNhbml0aXplUnVsZURlc2NyaXB0aW9uKHRleHQpIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuX2VzY2FwZUV4Y2VwdFRhZ3MoXG4gICAgICAgICAgICB0ZXh0LFxuICAgICAgICAgICAgbmV3IFJlZ0V4cChgJHt0aGlzLl9nZXRJY29uVGFnUGF0dGVybigpLnNvdXJjZX18PFxcXFwvP2I+fDxzcGFuIGNsYXNzPVwiKD86Y2FsbGVyaWR8cHJvdmlkZXIpXCI+fDxcXFxcL3NwYW4+YCwgJ2dpJyksXG4gICAgICAgICk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFBhdHRlcm4gZm9yIGljb24gdGFnczogPGk+IHdpdGggbm90aGluZyBidXQgYSBjbGFzcyBhdHRyaWJ1dGUgb2Ygc2FmZSBjaGFyYWN0ZXJzLCBhbmQgPC9pPlxuICAgICAqXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcmV0dXJucyB7UmVnRXhwfSBOZXcgZ2xvYmFsLCBjYXNlLWluc2Vuc2l0aXZlIHBhdHRlcm5cbiAgICAgKi9cbiAgICBfZ2V0SWNvblRhZ1BhdHRlcm4oKSB7XG4gICAgICAgIHJldHVybiAvPGlcXHMrY2xhc3M9KD86XCJbXFx3XFxzLV0rXCJ8J1tcXHdcXHMtXSsnKVxccyo+fDxcXC9pPi9naTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRXNjYXBlIGV2ZXJ5dGhpbmcgZXhjZXB0IHRoZSB0YWdzIG1hdGNoaW5nIHRoZSBwYXR0ZXJuXG4gICAgICpcbiAgICAgKiBFbnRpdGllcyBhbHJlYWR5IHByZXNlbnQgaW4gdGhlIHRleHQgYXJlIGtlcHQ6IHNvbWUgY2FsbGVycyBwYXNzIHRoZSAuaHRtbCgpIG9mIGFuIGVsZW1lbnQgYmFjay5cbiAgICAgKlxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIGVzY2FwZVxuICAgICAqIEBwYXJhbSB7UmVnRXhwfSBhbGxvd2VkVGFncyAtIEdsb2JhbCBwYXR0ZXJuIG9mIHRoZSB0YWdzIHRvIGtlZXBcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBTYWZlIEhUTUxcbiAgICAgKi9cbiAgICBfZXNjYXBlRXhjZXB0VGFncyh0ZXh0LCBhbGxvd2VkVGFncykge1xuICAgICAgICBpZiAoIXRleHQpIHJldHVybiAnJztcblxuICAgICAgICBjb25zdCBzb3VyY2UgPSBTdHJpbmcodGV4dCk7XG4gICAgICAgIGNvbnN0IGVzY2FwZSA9IHBhcnQgPT4gdGhpcy5fZXNjYXBlSHRtbENvbnRlbnQocGFydClcbiAgICAgICAgICAgIC5yZXBsYWNlKC8mYW1wOyhsdHxndHxhbXB8cXVvdHxuYnNwfCMwPzM5fCN4MjcpKDt8XFxiKS9nLCAnJiQxOycpO1xuICAgICAgICBsZXQgcmVzdWx0ID0gJyc7XG4gICAgICAgIGxldCBwb3NpdGlvbiA9IDA7XG4gICAgICAgIHNvdXJjZS5yZXBsYWNlKGFsbG93ZWRUYWdzLCAodGFnLCAuLi5hcmdzKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBvZmZzZXQgPSBhcmdzLmZpbmQoYXJnID0+IHR5cGVvZiBhcmcgPT09ICdudW1iZXInKTtcbiAgICAgICAgICAgIHJlc3VsdCArPSBlc2NhcGUoc291cmNlLnNsaWNlKHBvc2l0aW9uLCBvZmZzZXQpKSArIHRhZztcbiAgICAgICAgICAgIHBvc2l0aW9uID0gb2Zmc2V0ICsgdGFnLmxlbmd0aDtcbiAgICAgICAgICAgIHJldHVybiB0YWc7XG4gICAgICAgIH0pO1xuICAgICAgICByZXR1cm4gcmVzdWx0ICsgZXNjYXBlKHNvdXJjZS5zbGljZShwb3NpdGlvbikpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBMZWdhY3kgYWxpYXMgZm9yIGJhY2t3YXJkIGNvbXBhdGliaWxpdHlcbiAgICAgKiBAZGVwcmVjYXRlZCBVc2Ugc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMgaW5zdGVhZFxuICAgICAqL1xuICAgIHNhbml0aXplRXh0ZW5zaW9uc0FwaUNvbnRlbnQodGV4dCkge1xuICAgICAgICByZXR1cm4gdGhpcy5zYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyh0ZXh0KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ3JlYXRlIHNhZmUgb3B0aW9uIGVsZW1lbnQgZm9yIGRyb3Bkb3duc1xuICAgICAqIFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB2YWx1ZSAtIE9wdGlvbiB2YWx1ZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gT3B0aW9uIGRpc3BsYXkgdGV4dFxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gc3RyaWN0TW9kZSAtIFdoZXRoZXIgdG8gdXNlIHN0cmljdCBmaWx0ZXJpbmcgKGRlZmF1bHQ6IHRydWUpXG4gICAgICogQHJldHVybnMge3N0cmluZ30gU2FmZSBvcHRpb24gSFRNTFxuICAgICAqL1xuICAgIGNyZWF0ZVNhZmVPcHRpb24odmFsdWUsIHRleHQsIHN0cmljdE1vZGUgPSB0cnVlKSB7XG4gICAgICAgIGNvbnN0IHNhZmVWYWx1ZSA9IHRoaXMuc2FuaXRpemVBdHRyaWJ1dGUodmFsdWUpO1xuICAgICAgICBjb25zdCBzYWZlVGV4dCA9IHRoaXMuc2FuaXRpemVGb3JEaXNwbGF5KHRleHQsIHN0cmljdE1vZGUpO1xuICAgICAgICByZXR1cm4gYDxvcHRpb24gdmFsdWU9XCIke3NhZmVWYWx1ZX1cIj4ke3NhZmVUZXh0fTwvb3B0aW9uPmA7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBTYWZlbHkgc2V0IEhUTUwgY29udGVudCBvZiBlbGVtZW50XG4gICAgICogXG4gICAgICogQHBhcmFtIHtqUXVlcnl8SFRNTEVsZW1lbnR9IGVsZW1lbnQgLSBUYXJnZXQgZWxlbWVudFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBjb250ZW50IC0gQ29udGVudCB0byBzZXRcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IHN0cmljdE1vZGUgLSBXaGV0aGVyIHRvIHVzZSBzdHJpY3QgZmlsdGVyaW5nIChkZWZhdWx0OiB0cnVlKVxuICAgICAqL1xuICAgIHNldEh0bWxDb250ZW50KGVsZW1lbnQsIGNvbnRlbnQsIHN0cmljdE1vZGUgPSB0cnVlKSB7XG4gICAgICAgIGNvbnN0ICRlbGVtZW50ID0gJChlbGVtZW50KTtcbiAgICAgICAgY29uc3Qgc2FmZUNvbnRlbnQgPSB0aGlzLnNhbml0aXplRm9yRGlzcGxheShjb250ZW50LCBzdHJpY3RNb2RlKTtcbiAgICAgICAgJGVsZW1lbnQuaHRtbChzYWZlQ29udGVudCk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBWYWxpZGF0ZSBpZiBzdHJpbmcgY29udGFpbnMgcG90ZW50aWFsbHkgZGFuZ2Vyb3VzIHBhdHRlcm5zXG4gICAgICogXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIHZhbGlkYXRlXG4gICAgICogQHJldHVybnMge2Jvb2xlYW59IFRydWUgaWYgdGV4dCBjb250YWlucyBkYW5nZXJvdXMgcGF0dGVybnNcbiAgICAgKiBcbiAgICAgKiBAZXhhbXBsZVxuICAgICAqIFNlY3VyaXR5VXRpbHMuY29udGFpbnNEYW5nZXJvdXNQYXR0ZXJucygnPHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0PicpXG4gICAgICogLy8gUmV0dXJuczogdHJ1ZVxuICAgICAqL1xuICAgIGNvbnRhaW5zRGFuZ2Vyb3VzUGF0dGVybnModGV4dCkge1xuICAgICAgICBpZiAoIXRleHQpIHJldHVybiBmYWxzZTtcbiAgICAgICAgXG4gICAgICAgIGNvbnN0IGRhbmdlcm91c1BhdHRlcm5zID0gW1xuICAgICAgICAgICAgLzxzY3JpcHRbXFxzXFxTXSo/PFxcL3NjcmlwdD4vZ2ksXG4gICAgICAgICAgICAvPGlmcmFtZVtcXHNcXFNdKj88XFwvaWZyYW1lPi9naSxcbiAgICAgICAgICAgIC88b2JqZWN0W1xcc1xcU10qPzxcXC9vYmplY3Q+L2dpLFxuICAgICAgICAgICAgLzxlbWJlZFtcXHNcXFNdKj8+L2dpLFxuICAgICAgICAgICAgLzxmb3JtW1xcc1xcU10qPzxcXC9mb3JtPi9naSxcbiAgICAgICAgICAgIC9qYXZhc2NyaXB0Oi9naSxcbiAgICAgICAgICAgIC9kYXRhOnRleHRcXC9odG1sL2dpLFxuICAgICAgICAgICAgL29uXFx3K1xccyo9L2dpLCAvLyBFdmVudCBoYW5kbGVycyBsaWtlIG9uY2xpY2ssIG9ubG9hZCwgZXRjLlxuICAgICAgICAgICAgLzxpbWdbXj5dK29uZXJyb3IvZ2ksXG4gICAgICAgICAgICAvPHN2Z1tePl0qb25sb2FkL2dpLFxuICAgICAgICAgICAgLzxzdHlsZVtcXHNcXFNdKj88XFwvc3R5bGU+L2dpLFxuICAgICAgICAgICAgLzxsaW5rW1xcc1xcU10qPz4vZ2ksXG4gICAgICAgICAgICAvPG1ldGFbXFxzXFxTXSo/Pi9naSxcbiAgICAgICAgICAgIC9leHByZXNzaW9uXFxzKlxcKC9naSwgLy8gQ1NTIGV4cHJlc3Npb25zXG4gICAgICAgICAgICAvdXJsXFxzKlxcKFxccypqYXZhc2NyaXB0Oi9naSxcbiAgICAgICAgICAgIC88XFwvP1xcdytbXj5dKlxccytzcmNcXHMqPS9naSwgLy8gVGFncyB3aXRoIHNyYyBhdHRyaWJ1dGUgKGV4Y2VwdCBhbGxvd2VkKVxuICAgICAgICAgICAgLzxcXC8/XFx3K1tePl0qXFxzK2hyZWZcXHMqPS9naSwgLy8gVGFncyB3aXRoIGhyZWYgYXR0cmlidXRlIChleGNlcHQgYWxsb3dlZClcbiAgICAgICAgXTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiBkYW5nZXJvdXNQYXR0ZXJucy5zb21lKHBhdHRlcm4gPT4gcGF0dGVybi50ZXN0KHRleHQpKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVmFsaWRhdGUgaWYgdGV4dCBjb250YWlucyBvbmx5IHNhZmUgaWNvbiBzdHJ1Y3R1cmVzIGFuZCByZWd1bGFyIHRleHRcbiAgICAgKiBcbiAgICAgKiBUaGlzIG1ldGhvZCBlbnN1cmVzIHRoYXQgdGhlIHRleHQgY29udGFpbnMgb25seTpcbiAgICAgKiAtIFBsYWluIHRleHQgY29udGVudFxuICAgICAqIC0gU2FmZSBzaW1wbGUgaWNvbnM6IDxpIGNsYXNzPVwiLi4uXCI+PC9pPiAgXG4gICAgICogLSBTYWZlIG5lc3RlZCBpY29uczogPGkgY2xhc3M9XCJpY29uc1wiPi4uLjwvaT5cbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gdmFsaWRhdGVcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gVHJ1ZSBpZiB0ZXh0IGlzIHNhZmUgZm9yIGRyb3Bkb3duIGRpc3BsYXlcbiAgICAgKiBcbiAgICAgKiBAZXhhbXBsZVxuICAgICAqIFNlY3VyaXR5VXRpbHMuaXNTYWZlRm9yRHJvcGRvd24oJ1VzZXIgPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPicpXG4gICAgICogLy8gUmV0dXJuczogdHJ1ZVxuICAgICAqIFxuICAgICAqIEBleGFtcGxlXG4gICAgICogU2VjdXJpdHlVdGlscy5pc1NhZmVGb3JEcm9wZG93bignVXNlciA8c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+JylcbiAgICAgKiAvLyBSZXR1cm5zOiBmYWxzZVxuICAgICAqL1xuICAgIGlzU2FmZUZvckRyb3Bkb3duKHRleHQpIHtcbiAgICAgICAgaWYgKCF0ZXh0KSByZXR1cm4gdHJ1ZTtcbiAgICAgICAgXG4gICAgICAgIC8vIENoZWNrIGZvciBkYW5nZXJvdXMgcGF0dGVybnMgZmlyc3RcbiAgICAgICAgaWYgKHRoaXMuY29udGFpbnNEYW5nZXJvdXNQYXR0ZXJucyh0ZXh0KSkge1xuICAgICAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgICB9XG4gICAgICAgIFxuICAgICAgICAvLyBSZW1vdmUgYWxsIHNhZmUgaWNvbiBzdHJ1Y3R1cmVzIGFuZCBjaGVjayBpZiByZW1haW5pbmcgY29udGVudCBpcyBzYWZlXG4gICAgICAgIGNvbnN0IHRlbXBUZXh0ID0gdGhpcy5fcmVtb3ZlU2FmZUljb25zKHRleHQpO1xuICAgICAgICBcbiAgICAgICAgLy8gQWZ0ZXIgcmVtb3Zpbmcgc2FmZSBpY29ucywgdGhlcmUgc2hvdWxkIG9ubHkgYmUgcGxhaW4gdGV4dFxuICAgICAgICAvLyBDaGVjayBmb3IgYW55IHJlbWFpbmluZyBIVE1MIHRhZ3NcbiAgICAgICAgY29uc3QgaGFzVW5zYWZlVGFncyA9IC88W14+XSs+L2cudGVzdCh0ZW1wVGV4dCk7XG4gICAgICAgIFxuICAgICAgICByZXR1cm4gIWhhc1Vuc2FmZVRhZ3M7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFJlbW92ZSBhbGwgc2FmZSBpY29uIHN0cnVjdHVyZXMgZnJvbSB0ZXh0XG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gcHJvY2Vzc1xuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFRleHQgd2l0aCBzYWZlIGljb25zIHJlbW92ZWRcbiAgICAgKi9cbiAgICBfcmVtb3ZlU2FmZUljb25zKHRleHQpIHtcbiAgICAgICAgLy8gRmlyc3QgcmVtb3ZlIG5lc3RlZCBpY29uc1xuICAgICAgICBsZXQgY2xlYW5UZXh0ID0gdGV4dC5yZXBsYWNlKHRoaXMuX2dldE5lc3RlZEljb25QYXR0ZXJuKCksIChtYXRjaCwgb3V0ZXJDbGFzc05hbWUsIGlubmVyQ29udGVudCkgPT4ge1xuICAgICAgICAgICAgaWYgKHRoaXMuX2lzQ2xhc3NOYW1lU2FmZShvdXRlckNsYXNzTmFtZSkgJiYgdGhpcy5fcHJvY2Vzc0lubmVySWNvbnMoaW5uZXJDb250ZW50KSAhPT0gbnVsbCkge1xuICAgICAgICAgICAgICAgIHJldHVybiAnJzsgLy8gUmVtb3ZlIHNhZmUgbmVzdGVkIGljb25cbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIHJldHVybiBtYXRjaDsgLy8gS2VlcCB1bnNhZmUgaWNvbiBmb3IgZnVydGhlciB2YWxpZGF0aW9uXG4gICAgICAgIH0pO1xuICAgICAgICBcbiAgICAgICAgLy8gVGhlbiByZW1vdmUgc2ltcGxlIGljb25zXG4gICAgICAgIGNsZWFuVGV4dCA9IGNsZWFuVGV4dC5yZXBsYWNlKC88aVxccytjbGFzcz1cIihbXlwiPD5dKilcIj5cXHMqPFxcL2k+L2dpLCAobWF0Y2gsIGNsYXNzTmFtZSkgPT4ge1xuICAgICAgICAgICAgaWYgKHRoaXMuX2lzQ2xhc3NOYW1lU2FmZShjbGFzc05hbWUpKSB7XG4gICAgICAgICAgICAgICAgcmV0dXJuICcnOyAvLyBSZW1vdmUgc2FmZSBzaW1wbGUgaWNvblxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgcmV0dXJuIG1hdGNoOyAvLyBLZWVwIHVuc2FmZSBpY29uIGZvciBmdXJ0aGVyIHZhbGlkYXRpb25cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICByZXR1cm4gY2xlYW5UZXh0O1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogR2V0IHN0YXRpc3RpY3MgYWJvdXQgc2FmZSBpY29uIHByb2Nlc3NpbmdcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gYW5hbHl6ZVxuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFN0YXRpc3RpY3Mgb2JqZWN0XG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiBTZWN1cml0eVV0aWxzLmdldFByb2Nlc3NpbmdTdGF0cygnVGV4dCA8aSBjbGFzcz1cImljb25cIj48L2k+IDxzY3JpcHQ+YWxlcnQoMSk8L3NjcmlwdD4nKVxuICAgICAqIC8vIFJldHVybnM6IHsgc2FmZVNpbXBsZUljb25zOiAxLCBzYWZlTmVzdGVkSWNvbnM6IDAsIGRhbmdlcm91c1BhdHRlcm5zOiAxLCBpc1NhZmVGb3JEcm9wZG93bjogZmFsc2UsIHRvdGFsTGVuZ3RoOiA1NCB9XG4gICAgICovXG4gICAgZ2V0UHJvY2Vzc2luZ1N0YXRzKHRleHQpIHtcbiAgICAgICAgaWYgKCF0ZXh0KSByZXR1cm4geyBcbiAgICAgICAgICAgIHNhZmVTaW1wbGVJY29uczogMCwgXG4gICAgICAgICAgICBzYWZlTmVzdGVkSWNvbnM6IDAsIFxuICAgICAgICAgICAgZGFuZ2Vyb3VzUGF0dGVybnM6IDAsIFxuICAgICAgICAgICAgaXNTYWZlRm9yRHJvcGRvd246IHRydWUsXG4gICAgICAgICAgICB0b3RhbExlbmd0aDogMCBcbiAgICAgICAgfTtcbiAgICAgICAgXG4gICAgICAgIC8vIENvdW50IHNhZmUgc2ltcGxlIGljb25zXG4gICAgICAgIGNvbnN0IHNpbXBsZUljb25QYXR0ZXJuID0gLzxpXFxzK2NsYXNzPVwiKFteXCI8Pl0qKVwiPlxccyo8XFwvaT4vZ2k7XG4gICAgICAgIGNvbnN0IHNpbXBsZU1hdGNoZXMgPSBbLi4udGV4dC5tYXRjaEFsbChzaW1wbGVJY29uUGF0dGVybildO1xuICAgICAgICBjb25zdCBzYWZlU2ltcGxlSWNvbnMgPSBzaW1wbGVNYXRjaGVzLmZpbHRlcihtYXRjaCA9PiB7XG4gICAgICAgICAgICBjb25zdCBjbGFzc05hbWUgPSBtYXRjaFsxXTtcbiAgICAgICAgICAgIHJldHVybiB0aGlzLl9pc0NsYXNzTmFtZVNhZmUoY2xhc3NOYW1lKTtcbiAgICAgICAgfSkubGVuZ3RoO1xuICAgICAgICBcbiAgICAgICAgLy8gQ291bnQgc2FmZSBuZXN0ZWQgaWNvbnNcbiAgICAgICAgY29uc3QgbmVzdGVkTWF0Y2hlcyA9IFsuLi50ZXh0Lm1hdGNoQWxsKHRoaXMuX2dldE5lc3RlZEljb25QYXR0ZXJuKCkpXTtcbiAgICAgICAgY29uc3Qgc2FmZU5lc3RlZEljb25zID0gbmVzdGVkTWF0Y2hlcy5maWx0ZXIobWF0Y2ggPT4ge1xuICAgICAgICAgICAgY29uc3Qgb3V0ZXJDbGFzc05hbWUgPSBtYXRjaFsxXTtcbiAgICAgICAgICAgIGNvbnN0IGlubmVyQ29udGVudCA9IG1hdGNoWzJdO1xuICAgICAgICAgICAgcmV0dXJuIHRoaXMuX2lzQ2xhc3NOYW1lU2FmZShvdXRlckNsYXNzTmFtZSkgJiYgdGhpcy5fcHJvY2Vzc0lubmVySWNvbnMoaW5uZXJDb250ZW50KSAhPT0gbnVsbDtcbiAgICAgICAgfSkubGVuZ3RoO1xuICAgICAgICBcbiAgICAgICAgY29uc3QgZGFuZ2Vyb3VzUGF0dGVybnMgPSB0aGlzLmNvbnRhaW5zRGFuZ2Vyb3VzUGF0dGVybnModGV4dCkgPyAxIDogMDtcbiAgICAgICAgY29uc3QgaXNTYWZlRm9yRHJvcGRvd24gPSB0aGlzLmlzU2FmZUZvckRyb3Bkb3duKHRleHQpO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIHNhZmVTaW1wbGVJY29ucyxcbiAgICAgICAgICAgIHNhZmVOZXN0ZWRJY29ucyxcbiAgICAgICAgICAgIGRhbmdlcm91c1BhdHRlcm5zLFxuICAgICAgICAgICAgaXNTYWZlRm9yRHJvcGRvd24sXG4gICAgICAgICAgICB0b3RhbExlbmd0aDogdGV4dC5sZW5ndGhcbiAgICAgICAgfTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIERlYnVnIG1vZGUgZmxhZyBmb3IgZGV2ZWxvcG1lbnRcbiAgICAgKi9cbiAgICBkZWJ1ZzogZmFsc2UsXG4gICAgXG4gICAgLyoqXG4gICAgICogTG9nIHNlY3VyaXR5IHByb2Nlc3NpbmcgaW5mb3JtYXRpb24gKG9ubHkgaW4gZGVidWcgbW9kZSlcbiAgICAgKiBcbiAgICAgKiBAcHJpdmF0ZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBtZXNzYWdlIC0gRGVidWcgbWVzc2FnZVxuICAgICAqIEBwYXJhbSB7Kn0gZGF0YSAtIEFkZGl0aW9uYWwgZGF0YSB0byBsb2dcbiAgICAgKi9cbiAgICBfZGVidWdMb2cobWVzc2FnZSwgZGF0YSA9IG51bGwpIHtcbiAgICAgICAgaWYgKHRoaXMuZGVidWcgJiYgY29uc29sZSAmJiBjb25zb2xlLmxvZykge1xuICAgICAgICAgICAgY29uc29sZS5sb2coYFtTZWN1cml0eVV0aWxzXSAke21lc3NhZ2V9YCwgZGF0YSB8fCAnJyk7XG4gICAgICAgIH1cbiAgICB9XG59O1xuXG4vKipcbiAqIExlZ2FjeSBjb21wYXRpYmlsaXR5IC0gcHJvdmlkZSBvbGQgZnVuY3Rpb24gbmFtZXNcbiAqIEBkZXByZWNhdGVkIFVzZSBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwgaW5zdGVhZFxuICovXG53aW5kb3cuZXNjYXBlSHRtbFNhZmUgPSBmdW5jdGlvbih0ZXh0LCBhbGxvd0ljb25zID0gZmFsc2UpIHtcbiAgICBjb25zb2xlLndhcm4oJ1tTZWN1cml0eVV0aWxzXSBlc2NhcGVIdG1sU2FmZSBpcyBkZXByZWNhdGVkLiBVc2UgU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sIGluc3RlYWQuJyk7XG4gICAgcmV0dXJuIHdpbmRvdy5TZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwodGV4dCwgYWxsb3dJY29ucyk7XG59O1xuXG4vLyBJbml0aWFsaXplIGRlYnVnIG1vZGUgYmFzZWQgb24gZW52aXJvbm1lbnRcbmlmICh0eXBlb2YgZ2xvYmFsRGVidWdNb2RlICE9PSAndW5kZWZpbmVkJyAmJiBnbG9iYWxEZWJ1Z01vZGUpIHtcbiAgICB3aW5kb3cuU2VjdXJpdHlVdGlscy5kZWJ1ZyA9IHRydWU7XG59XG5cbi8vIExvZyBpbml0aWFsaXphdGlvbiBpbiBkZWJ1ZyBtb2RlXG53aW5kb3cuU2VjdXJpdHlVdGlscy5fZGVidWdMb2coJ1NlY3VyaXR5VXRpbHMgaW5pdGlhbGl6ZWQnLCB7XG4gICAgdmVyc2lvbjogd2luZG93LlNlY3VyaXR5VXRpbHMudmVyc2lvbixcbiAgICBkZWJ1Zzogd2luZG93LlNlY3VyaXR5VXRpbHMuZGVidWdcbn0pOyJdfQ==