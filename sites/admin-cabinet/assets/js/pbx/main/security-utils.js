"use strict";

function _typeof(o) { "@babel/helpers - typeof"; return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function (o) { return typeof o; } : function (o) { return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o; }, _typeof(o); }

function _createForOfIteratorHelper(r, t) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (!e) { if (Array.isArray(r) || (e = _unsupportedIterableToArray(r)) || t && r && "number" == typeof r.length) { e && (r = e); var _n = 0, F = function F() {}; return { s: F, n: function n() { return _n >= r.length ? { done: !0 } : { done: !1, value: r[_n++] }; }, e: function e(r) { throw r; }, f: F }; } throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); } var o, a = !0, i = !1; return { s: function s() { e = e.call(r); }, n: function n() { var r = e.next(); return a = r.done, r; }, e: function e(r) { i = !0, o = r; }, f: function f() { try { if (!a) { var r = e["return"]; if (null != r && (r = r.call(e), Object(r) !== r)) throw TypeError("iterator result is not an object"); } } finally { if (i) throw o; } } }; }

function _toConsumableArray(r) { var a = _iterableToArray(r); return a === r ? _arrayLikeToArray(r) : a || _unsupportedIterableToArray(r) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }

function _iterableToArray(r) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == e || e === ("undefined" != typeof Symbol && [][Symbol.iterator]) || e === []["@@iterator"])) return r; if (null != e) { for (var t, o = [], a = e.call(r); !(t = a.next()).done;) o.push(t.value); return o; } }

function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }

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
      return _this3._escapeHtmlContent(part).replace(/&amp;(lt|gt|amp|quot|nbsp|#39)(;|\b)/g, '&$1;');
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
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJuYW1lcyI6WyJ3aW5kb3ciLCJTZWN1cml0eVV0aWxzIiwidmVyc2lvbiIsImVzY2FwZUh0bWwiLCJ0ZXh0IiwiYWxsb3dJY29ucyIsIl9wcm9jZXNzV2l0aFNhZmVJY29ucyIsIl9lc2NhcGVIdG1sQ29udGVudCIsImljb25zIiwiaWNvbkluZGV4IiwidGV4dFdpdGhOZXN0ZWRQbGFjZWhvbGRlcnMiLCJfZXh0cmFjdE5lc3RlZEljb25zIiwibGVuZ3RoIiwidGV4dFdpdGhBbGxQbGFjZWhvbGRlcnMiLCJfZXh0cmFjdFNpbXBsZUljb25zIiwiZXNjYXBlZCIsInJlcGxhY2UiLCJtYXRjaCIsImluZGV4IiwiX2dldE5lc3RlZEljb25QYXR0ZXJuIiwic3RhcnRJbmRleCIsIm5lc3RlZEljb25QYXR0ZXJuIiwib3V0ZXJDbGFzc05hbWUiLCJpbm5lckNvbnRlbnQiLCJzYWZlSW5uZXJDb250ZW50IiwiX2lzQ2xhc3NOYW1lU2FmZSIsIl9wcm9jZXNzSW5uZXJJY29ucyIsInNpbXBsZUljb25QYXR0ZXJuIiwiY2xhc3NOYW1lIiwiaW5uZXJJY29uUGF0dGVybiIsIm1hdGNoZXMiLCJtYXRjaEFsbCIsImNvbnRlbnRXaXRob3V0SWNvbnMiLCJ0cmltIiwidGVzdCIsIiQiLCJodG1sIiwic2FuaXRpemVBdHRyaWJ1dGUiLCJlc2NhcGVUZW1wbGF0ZVBhcmFtcyIsInBhcmFtcyIsIk9iamVjdCIsImtleXMiLCJmb3JFYWNoIiwia2V5IiwidmFsdWUiLCJzYW5pdGl6ZUZvckRpc3BsYXkiLCJzdHJpY3RNb2RlIiwiY29udGFpbnNEYW5nZXJvdXNQYXR0ZXJucyIsImlzU2FmZUZvckRyb3Bkb3duIiwic2FuaXRpemVGb3JEcm9wZG93biIsInNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zIiwiX2VzY2FwZUV4Y2VwdFRhZ3MiLCJfZ2V0SWNvblRhZ1BhdHRlcm4iLCJzYW5pdGl6ZVJ1bGVEZXNjcmlwdGlvbiIsIlJlZ0V4cCIsInNvdXJjZSIsImFsbG93ZWRUYWdzIiwiU3RyaW5nIiwiZXNjYXBlIiwicGFydCIsInJlc3VsdCIsInBvc2l0aW9uIiwidGFnIiwiYXJncyIsIm9mZnNldCIsImZpbmQiLCJhcmciLCJzbGljZSIsInNhbml0aXplRXh0ZW5zaW9uc0FwaUNvbnRlbnQiLCJjcmVhdGVTYWZlT3B0aW9uIiwic2FmZVZhbHVlIiwic2FmZVRleHQiLCJzZXRIdG1sQ29udGVudCIsImVsZW1lbnQiLCJjb250ZW50IiwiJGVsZW1lbnQiLCJzYWZlQ29udGVudCIsImRhbmdlcm91c1BhdHRlcm5zIiwic29tZSIsInBhdHRlcm4iLCJ0ZW1wVGV4dCIsIl9yZW1vdmVTYWZlSWNvbnMiLCJoYXNVbnNhZmVUYWdzIiwiY2xlYW5UZXh0IiwiZ2V0UHJvY2Vzc2luZ1N0YXRzIiwic2FmZVNpbXBsZUljb25zIiwic2FmZU5lc3RlZEljb25zIiwidG90YWxMZW5ndGgiLCJzaW1wbGVNYXRjaGVzIiwiZmlsdGVyIiwibmVzdGVkTWF0Y2hlcyIsImRlYnVnIiwiX2RlYnVnTG9nIiwibWVzc2FnZSIsImRhdGEiLCJjb25zb2xlIiwibG9nIiwiZXNjYXBlSHRtbFNhZmUiLCJ3YXJuIiwiZ2xvYmFsRGVidWdNb2RlIl0sInNvdXJjZXMiOlsiLi4vLi4vc2l0ZXMvYWRtaW4tY2FiaW5ldC9hc3NldHMvanMvc3JjL21haW4vc2VjdXJpdHktdXRpbHMuanMiXSwic291cmNlc0NvbnRlbnQiOlsiLypcbiAqIE1pa29QQlggLSBmcmVlIHBob25lIHN5c3RlbSBmb3Igc21hbGwgYnVzaW5lc3NcbiAqIENvcHlyaWdodCDCqSAyMDE3LTIwMjUgQWxleGV5IFBvcnRub3YgYW5kIE5pa29sYXkgQmVrZXRvdlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBmcmVlIHNvZnR3YXJlOiB5b3UgY2FuIHJlZGlzdHJpYnV0ZSBpdCBhbmQvb3IgbW9kaWZ5XG4gKiBpdCB1bmRlciB0aGUgdGVybXMgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFzIHB1Ymxpc2hlZCBieVxuICogdGhlIEZyZWUgU29mdHdhcmUgRm91bmRhdGlvbjsgZWl0aGVyIHZlcnNpb24gMyBvZiB0aGUgTGljZW5zZSwgb3JcbiAqIChhdCB5b3VyIG9wdGlvbikgYW55IGxhdGVyIHZlcnNpb24uXG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGRpc3RyaWJ1dGVkIGluIHRoZSBob3BlIHRoYXQgaXQgd2lsbCBiZSB1c2VmdWwsXG4gKiBidXQgV0lUSE9VVCBBTlkgV0FSUkFOVFk7IHdpdGhvdXQgZXZlbiB0aGUgaW1wbGllZCB3YXJyYW50eSBvZlxuICogTUVSQ0hBTlRBQklMSVRZIG9yIEZJVE5FU1MgRk9SIEEgUEFSVElDVUxBUiBQVVJQT1NFLiAgU2VlIHRoZVxuICogR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgZm9yIG1vcmUgZGV0YWlscy5cbiAqXG4gKiBZb3Ugc2hvdWxkIGhhdmUgcmVjZWl2ZWQgYSBjb3B5IG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhbG9uZyB3aXRoIHRoaXMgcHJvZ3JhbS5cbiAqIElmIG5vdCwgc2VlIDxodHRwczovL3d3dy5nbnUub3JnL2xpY2Vuc2VzLz4uXG4gKi9cblxuLyoqXG4gKiBHbG9iYWwgU2VjdXJpdHkgVXRpbGl0aWVzIGZvciBNaWtvUEJYIEFkbWluIENhYmluZXRcbiAqIFxuICogUHJvdmlkZXMgc2VjdXJlIEhUTUwgZXNjYXBpbmcgd2l0aCBzZWxlY3RpdmUgaWNvbiBzdXBwb3J0IGFjcm9zcyBhbGwgbW9kdWxlcy5cbiAqIEltcGxlbWVudHMgRGVmZW5zZS1pbi1EZXB0aCBzdHJhdGVneSBhZ2FpbnN0IFhTUyBhdHRhY2tzLlxuICogXG4gKiBAdmVyc2lvbiAxLjAuMFxuICogQGF1dGhvciBNaWtvUEJYIERldmVsb3BtZW50IFRlYW1cbiAqL1xud2luZG93LlNlY3VyaXR5VXRpbHMgPSB7XG4gICAgXG4gICAgLyoqXG4gICAgICogVmVyc2lvbiBmb3IgY29tcGF0aWJpbGl0eSB0cmFja2luZ1xuICAgICAqL1xuICAgIHZlcnNpb246ICcxLjAuMCcsXG4gICAgXG4gICAgLyoqXG4gICAgICogU2FmZWx5IGVzY2FwZSBIVE1MIHdoaWxlIHByZXNlcnZpbmcgc2FmZSBpY29uIHRhZ3NcbiAgICAgKiBcbiAgICAgKiBUaGlzIGZ1bmN0aW9uIGltcGxlbWVudHMgYSBwbGFjZWhvbGRlci1iYXNlZCBhcHByb2FjaCB0byBhbGxvdyBzYWZlIGljb25zXG4gICAgICogd2hpbGUgcHJvdGVjdGluZyBhZ2FpbnN0IFhTUyBhdHRhY2tzLiBTYWZlIGljb25zIGFyZSBleHRyYWN0ZWQgYmVmb3JlXG4gICAgICogSFRNTCBlc2NhcGluZyBhbmQgcmVzdG9yZWQgYWZ0ZXJ3YXJkcy5cbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gZXNjYXBlXG4gICAgICogQHBhcmFtIHtib29sZWFufSBhbGxvd0ljb25zIC0gV2hldGhlciB0byBhbGxvdyA8aT4gdGFncyBmb3IgaWNvbnMgKGRlZmF1bHQ6IGZhbHNlKVxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFNhZmUgSFRNTCBjb250ZW50XG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiAvLyBCYXNpYyBIVE1MIGVzY2FwaW5nXG4gICAgICogU2VjdXJpdHlVdGlscy5lc2NhcGVIdG1sKCc8c2NyaXB0PmFsZXJ0KFwiWFNTXCIpPC9zY3JpcHQ+JylcbiAgICAgKiAvLyBSZXR1cm5zOiAnJmx0O3NjcmlwdCZndDthbGVydCgmcXVvdDtYU1MmcXVvdDspJmx0Oy9zY3JpcHQmZ3Q7J1xuICAgICAqIFxuICAgICAqIEBleGFtcGxlXG4gICAgICogLy8gU2FmZSBpY29uIHByZXNlcnZhdGlvblxuICAgICAqIFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbCgnU2FsZXMgPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPicsIHRydWUpXG4gICAgICogLy8gUmV0dXJuczogJ1NhbGVzIDxpIGNsYXNzPVwicGhvbmUgaWNvblwiPjwvaT4nXG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiAvLyBEYW5nZXJvdXMgaWNvbiBibG9ja2luZ1xuICAgICAqIFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbCgnU2FsZXMgPGkgY2xhc3M9XCJwaG9uZSBpY29uXCIgb25jbGljaz1cImFsZXJ0KDEpXCI+PC9pPicsIHRydWUpXG4gICAgICogLy8gUmV0dXJuczogJ1NhbGVzICZsdDtpIGNsYXNzPSZxdW90O3Bob25lIGljb24mcXVvdDsgb25jbGljaz0mcXVvdDthbGVydCgxKSZxdW90OyZndDsmbHQ7L2kmZ3Q7J1xuICAgICAqL1xuICAgIGVzY2FwZUh0bWwodGV4dCwgYWxsb3dJY29ucyA9IGZhbHNlKSB7XG4gICAgICAgIGlmICghdGV4dCkgcmV0dXJuICcnO1xuICAgICAgICBcbiAgICAgICAgaWYgKGFsbG93SWNvbnMpIHtcbiAgICAgICAgICAgIHJldHVybiB0aGlzLl9wcm9jZXNzV2l0aFNhZmVJY29ucyh0ZXh0KTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gSWYgbm8gaWNvbnMgYWxsb3dlZCwganVzdCBlc2NhcGUgZXZlcnl0aGluZ1xuICAgICAgICByZXR1cm4gdGhpcy5fZXNjYXBlSHRtbENvbnRlbnQodGV4dCk7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBQcm9jZXNzIHRleHQgd2l0aCBzYWZlIGljb24gZXh0cmFjdGlvbiBhbmQgcmVzdG9yYXRpb25cbiAgICAgKiBcbiAgICAgKiBTdXBwb3J0cyBib3RoIHNpbXBsZSBpY29ucyBhbmQgbmVzdGVkIGljb24gc3RydWN0dXJlczpcbiAgICAgKiAtIFNpbXBsZTogPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPlxuICAgICAqIC0gTmVzdGVkOiA8aSBjbGFzcz1cImljb25zXCI+PGkgY2xhc3M9XCJ1c2VyIG91dGxpbmUgaWNvblwiPjwvaT48aSBjbGFzcz1cInRvcCByaWdodCBjb3JuZXIgYWx0ZXJuYXRlIG1vYmlsZSBpY29uXCI+PC9pPjwvaT5cbiAgICAgKiBcbiAgICAgKiBAcHJpdmF0ZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gVGV4dCB0byBwcm9jZXNzXG4gICAgICogQHJldHVybnMge3N0cmluZ30gUHJvY2Vzc2VkIHNhZmUgSFRNTFxuICAgICAqL1xuICAgIF9wcm9jZXNzV2l0aFNhZmVJY29ucyh0ZXh0KSB7XG4gICAgICAgIGNvbnN0IGljb25zID0gW107XG4gICAgICAgIGxldCBpY29uSW5kZXggPSAwO1xuICAgICAgICBcbiAgICAgICAgLy8gRmlyc3QsIGV4dHJhY3QgbmVzdGVkIGljb24gc3RydWN0dXJlc1xuICAgICAgICBjb25zdCB0ZXh0V2l0aE5lc3RlZFBsYWNlaG9sZGVycyA9IHRoaXMuX2V4dHJhY3ROZXN0ZWRJY29ucyh0ZXh0LCBpY29ucywgaWNvbkluZGV4KTtcbiAgICAgICAgaWNvbkluZGV4ID0gaWNvbnMubGVuZ3RoO1xuICAgICAgICBcbiAgICAgICAgLy8gVGhlbiBleHRyYWN0IHNpbXBsZSBpY29ucyBmcm9tIHJlbWFpbmluZyB0ZXh0XG4gICAgICAgIGNvbnN0IHRleHRXaXRoQWxsUGxhY2Vob2xkZXJzID0gdGhpcy5fZXh0cmFjdFNpbXBsZUljb25zKHRleHRXaXRoTmVzdGVkUGxhY2Vob2xkZXJzLCBpY29ucywgaWNvbkluZGV4KTtcbiAgICAgICAgXG4gICAgICAgIC8vIEVzY2FwZSBhbGwgSFRNTCBpbiB0ZXh0IHdpdGggcGxhY2Vob2xkZXJzXG4gICAgICAgIGNvbnN0IGVzY2FwZWQgPSB0aGlzLl9lc2NhcGVIdG1sQ29udGVudCh0ZXh0V2l0aEFsbFBsYWNlaG9sZGVycyk7XG4gICAgICAgIFxuICAgICAgICAvLyBSZXN0b3JlIHNhZmUgaWNvbnMgYnkgcmVwbGFjaW5nIHBsYWNlaG9sZGVyc1xuICAgICAgICByZXR1cm4gZXNjYXBlZC5yZXBsYWNlKC9fX1NBRkVfSUNPTl8oXFxkKylfXy9nLCAobWF0Y2gsIGluZGV4KSA9PiB7XG4gICAgICAgICAgICByZXR1cm4gaWNvbnNbaW5kZXhdIHx8ICcnO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQnVpbGQgdGhlIHBhdHRlcm4gZm9yIG5lc3RlZCBpY29uIHN0cnVjdHVyZXMgbGlrZSA8aSBjbGFzcz1cImljb25zXCI+Li4uPC9pPlxuICAgICAqXG4gICAgICogTWF0Y2hlcyBhbiBvdXRlciA8aSBjbGFzcz1cIi4uLmljb25zLi4uXCI+IHdyYXBwaW5nIG9uZSBvciBtb3JlIGVtcHR5IGlubmVyXG4gICAgICogPGkgY2xhc3M9XCIuLi5cIj48L2k+IHRhZ3MuIElubmVyIHRhZ3MgYXJlIG1hdGNoZWQgZXhwbGljaXRseSwgc28gdGhlIGZpcnN0XG4gICAgICogaW5uZXIgPC9pPiBkb2VzIG5vdCB0ZXJtaW5hdGUgdGhlIG91dGVyIG1hdGNoLlxuICAgICAqIEdyb3VwIDEgLSBvdXRlciBjbGFzcyBuYW1lLCBncm91cCAyIC0gaW5uZXIgaWNvbnMgbWFya3VwLlxuICAgICAqXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcmV0dXJucyB7UmVnRXhwfSBOZXcgZ2xvYmFsLCBjYXNlLWluc2Vuc2l0aXZlIHBhdHRlcm5cbiAgICAgKi9cbiAgICBfZ2V0TmVzdGVkSWNvblBhdHRlcm4oKSB7XG4gICAgICAgIHJldHVybiAvPGlcXHMrY2xhc3M9XCIoW15cIjw+XSppY29uc1teXCI8Pl0qKVwiPigoPzpcXHMqPGlcXHMrY2xhc3M9XCJbXlwiPD5dKlwiPlxccyo8XFwvaT4pKylcXHMqPFxcL2k+L2dpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBFeHRyYWN0IG5lc3RlZCBpY29uIHN0cnVjdHVyZXMgbGlrZSA8aSBjbGFzcz1cImljb25zXCI+Li4uPC9pPlxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIHByb2Nlc3NcbiAgICAgKiBAcGFyYW0ge0FycmF5fSBpY29ucyAtIEFycmF5IHRvIHN0b3JlIGZvdW5kIGljb25zXG4gICAgICogQHBhcmFtIHtudW1iZXJ9IHN0YXJ0SW5kZXggLSBTdGFydGluZyBpbmRleCBmb3IgcGxhY2Vob2xkZXJzXG4gICAgICogQHJldHVybnMge3N0cmluZ30gVGV4dCB3aXRoIG5lc3RlZCBpY29ucyByZXBsYWNlZCBieSBwbGFjZWhvbGRlcnNcbiAgICAgKi9cbiAgICBfZXh0cmFjdE5lc3RlZEljb25zKHRleHQsIGljb25zLCBzdGFydEluZGV4KSB7XG4gICAgICAgIGNvbnN0IG5lc3RlZEljb25QYXR0ZXJuID0gdGhpcy5fZ2V0TmVzdGVkSWNvblBhdHRlcm4oKTtcbiAgICAgICAgbGV0IGljb25JbmRleCA9IHN0YXJ0SW5kZXg7XG5cbiAgICAgICAgcmV0dXJuIHRleHQucmVwbGFjZShuZXN0ZWRJY29uUGF0dGVybiwgKG1hdGNoLCBvdXRlckNsYXNzTmFtZSwgaW5uZXJDb250ZW50KSA9PiB7XG4gICAgICAgICAgICAvLyBWYWxpZGF0ZSBvdXRlciBjbGFzcyBuYW1lIGFuZCBhbGwgaW5uZXIgaWNvbnNcbiAgICAgICAgICAgIGNvbnN0IHNhZmVJbm5lckNvbnRlbnQgPSB0aGlzLl9pc0NsYXNzTmFtZVNhZmUob3V0ZXJDbGFzc05hbWUpXG4gICAgICAgICAgICAgICAgPyB0aGlzLl9wcm9jZXNzSW5uZXJJY29ucyhpbm5lckNvbnRlbnQpXG4gICAgICAgICAgICAgICAgOiBudWxsO1xuICAgICAgICAgICAgaWYgKHNhZmVJbm5lckNvbnRlbnQgPT09IG51bGwpIHtcbiAgICAgICAgICAgICAgICAvLyBSZWplY3RlZCBmcmFnbWVudDoga2VlcCBpdCBvdXQgb2YgbGF0ZXIgcGFzc2VzIGFuZCBlc2NhcGUgaXQgZXhhY3RseSBvbmNlXG4gICAgICAgICAgICAgICAgaWNvbnNbaWNvbkluZGV4XSA9IHRoaXMuX2VzY2FwZUh0bWxDb250ZW50KG1hdGNoKTtcbiAgICAgICAgICAgICAgICByZXR1cm4gYF9fU0FGRV9JQ09OXyR7aWNvbkluZGV4Kyt9X19gO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBSZWNvbnN0cnVjdCBzYWZlIG5lc3RlZCBpY29uXG4gICAgICAgICAgICBpY29uc1tpY29uSW5kZXhdID0gYDxpIGNsYXNzPVwiJHtvdXRlckNsYXNzTmFtZX1cIj4ke3NhZmVJbm5lckNvbnRlbnR9PC9pPmA7XG4gICAgICAgICAgICByZXR1cm4gYF9fU0FGRV9JQ09OXyR7aWNvbkluZGV4Kyt9X19gO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRXh0cmFjdCBzaW1wbGUgaWNvbiBzdHJ1Y3R1cmVzIGxpa2UgPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPlxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIHByb2Nlc3NcbiAgICAgKiBAcGFyYW0ge0FycmF5fSBpY29ucyAtIEFycmF5IHRvIHN0b3JlIGZvdW5kIGljb25zXG4gICAgICogQHBhcmFtIHtudW1iZXJ9IHN0YXJ0SW5kZXggLSBTdGFydGluZyBpbmRleCBmb3IgcGxhY2Vob2xkZXJzXG4gICAgICogQHJldHVybnMge3N0cmluZ30gVGV4dCB3aXRoIHNpbXBsZSBpY29ucyByZXBsYWNlZCBieSBwbGFjZWhvbGRlcnNcbiAgICAgKi9cbiAgICBfZXh0cmFjdFNpbXBsZUljb25zKHRleHQsIGljb25zLCBzdGFydEluZGV4KSB7XG4gICAgICAgIC8vIFBhdHRlcm4gdG8gbWF0Y2ggc2ltcGxlIGljb24gdGFnczogPGkgY2xhc3M9XCIuLi5cIj48L2k+XG4gICAgICAgIGNvbnN0IHNpbXBsZUljb25QYXR0ZXJuID0gLzxpXFxzK2NsYXNzPVwiKFteXCI8Pl0qKVwiPlxccyo8XFwvaT4vZ2k7XG4gICAgICAgIGxldCBpY29uSW5kZXggPSBzdGFydEluZGV4O1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIHRleHQucmVwbGFjZShzaW1wbGVJY29uUGF0dGVybiwgKG1hdGNoLCBjbGFzc05hbWUpID0+IHtcbiAgICAgICAgICAgIC8vIFZhbGlkYXRlIGNsYXNzIGF0dHJpYnV0ZSBjb250YWlucyBvbmx5IHNhZmUgY2hhcmFjdGVyc1xuICAgICAgICAgICAgaWYgKHRoaXMuX2lzQ2xhc3NOYW1lU2FmZShjbGFzc05hbWUpKSB7XG4gICAgICAgICAgICAgICAgaWNvbnNbaWNvbkluZGV4XSA9IG1hdGNoO1xuICAgICAgICAgICAgICAgIHJldHVybiBgX19TQUZFX0lDT05fJHtpY29uSW5kZXgrK31fX2A7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICAvLyBSZWplY3RlZCBmcmFnbWVudDogZXNjYXBlIGl0IGV4YWN0bHkgb25jZSB2aWEgcGxhY2Vob2xkZXIsXG4gICAgICAgICAgICAvLyB0aGUgc3Vycm91bmRpbmcgdGV4dCBpcyBlc2NhcGVkIGxhdGVyIGJ5IF9wcm9jZXNzV2l0aFNhZmVJY29ucygpXG4gICAgICAgICAgICBpY29uc1tpY29uSW5kZXhdID0gdGhpcy5fZXNjYXBlSHRtbENvbnRlbnQobWF0Y2gpO1xuICAgICAgICAgICAgcmV0dXJuIGBfX1NBRkVfSUNPTl8ke2ljb25JbmRleCsrfV9fYDtcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFByb2Nlc3MgaW5uZXIgaWNvbnMgd2l0aGluIG5lc3RlZCBzdHJ1Y3R1cmVzXG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gaW5uZXJDb250ZW50IC0gSW5uZXIgY29udGVudCB0byBwcm9jZXNzXG4gICAgICogQHJldHVybnMge3N0cmluZ3xudWxsfSBTYWZlIGlubmVyIGNvbnRlbnQgb3IgbnVsbCBpZiB1bnNhZmVcbiAgICAgKi9cbiAgICBfcHJvY2Vzc0lubmVySWNvbnMoaW5uZXJDb250ZW50KSB7XG4gICAgICAgIC8vIFBhdHRlcm4gdG8gbWF0Y2ggaW5uZXIgaWNvbnNcbiAgICAgICAgY29uc3QgaW5uZXJJY29uUGF0dGVybiA9IC88aVxccytjbGFzcz1cIihbXlwiPD5dKilcIj5cXHMqPFxcL2k+L2dpO1xuICAgICAgICBjb25zdCBtYXRjaGVzID0gWy4uLmlubmVyQ29udGVudC5tYXRjaEFsbChpbm5lckljb25QYXR0ZXJuKV07XG4gICAgICAgIFxuICAgICAgICAvLyBWYWxpZGF0ZSBhbGwgaW5uZXIgaWNvbnMgYXJlIHNhZmVcbiAgICAgICAgZm9yIChjb25zdCBtYXRjaCBvZiBtYXRjaGVzKSB7XG4gICAgICAgICAgICBjb25zdCBjbGFzc05hbWUgPSBtYXRjaFsxXTtcbiAgICAgICAgICAgIGlmICghdGhpcy5faXNDbGFzc05hbWVTYWZlKGNsYXNzTmFtZSkpIHtcbiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsgLy8gVW5zYWZlIGlubmVyIGljb24gZm91bmRcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgLy8gQ2hlY2sgaWYgdGhlcmUncyBhbnkgY29udGVudCBvdGhlciB0aGFuIHNhZmUgaWNvbnMgYW5kIHdoaXRlc3BhY2VcbiAgICAgICAgY29uc3QgY29udGVudFdpdGhvdXRJY29ucyA9IGlubmVyQ29udGVudC5yZXBsYWNlKGlubmVySWNvblBhdHRlcm4sICcnKS50cmltKCk7XG4gICAgICAgIGlmIChjb250ZW50V2l0aG91dEljb25zICE9PSAnJykge1xuICAgICAgICAgICAgcmV0dXJuIG51bGw7IC8vIENvbnRhaW5zIG5vbi1pY29uIGNvbnRlbnRcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGlubmVyQ29udGVudDsgLy8gQWxsIGlubmVyIGljb25zIGFyZSBzYWZlXG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBWYWxpZGF0ZSBpZiBjbGFzcyBuYW1lIGNvbnRhaW5zIG9ubHkgc2FmZSBjaGFyYWN0ZXJzXG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gY2xhc3NOYW1lIC0gQ1NTIGNsYXNzIG5hbWUgdG8gdmFsaWRhdGVcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gVHJ1ZSBpZiBjbGFzcyBuYW1lIGlzIHNhZmVcbiAgICAgKi9cbiAgICBfaXNDbGFzc05hbWVTYWZlKGNsYXNzTmFtZSkge1xuICAgICAgICAvLyBBbGxvdyBvbmx5IGFscGhhbnVtZXJpYyBjaGFyYWN0ZXJzLCBzcGFjZXMsIGh5cGhlbnMsIGFuZCB1bmRlcnNjb3Jlc1xuICAgICAgICByZXR1cm4gL15bYS16QS1aMC05XFxzXFwtX10rJC8udGVzdChjbGFzc05hbWUpO1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogRXNjYXBlIEhUTUwgY29udGVudCB1c2luZyBqUXVlcnkncyBzYWZlIG1ldGhvZFxuICAgICAqXG4gICAgICogVGV4dCBub2RlIHNlcmlhbGl6YXRpb24gZXNjYXBlcyBvbmx5ICYsIDwgYW5kID4sIHNvIHF1b3RlcyBhcmUgZXNjYXBlZCBhcyB3ZWxsXG4gICAgICogdG8ga2VlcCB0aGUgcmVzdWx0IHNhZmUgaW5zaWRlIHF1b3RlZCBhdHRyaWJ1dGVzLlxuICAgICAqXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gZXNjYXBlXG4gICAgICogQHJldHVybnMge3N0cmluZ30gRXNjYXBlZCBIVE1MXG4gICAgICovXG4gICAgX2VzY2FwZUh0bWxDb250ZW50KHRleHQpIHtcbiAgICAgICAgcmV0dXJuICQoJzxkaXY+JykudGV4dCh0ZXh0KS5odG1sKClcbiAgICAgICAgICAgIC5yZXBsYWNlKC9cIi9nLCAnJnF1b3Q7JylcbiAgICAgICAgICAgIC5yZXBsYWNlKC8nL2csICcmIzM5OycpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTYW5pdGl6ZSB0ZXh0IGZvciB1c2UgaW4gSFRNTCBhdHRyaWJ1dGVzXG4gICAgICogXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIHNhbml0aXplXG4gICAgICogQHJldHVybnMge3N0cmluZ30gU2FuaXRpemVkIHRleHQgc2FmZSBmb3IgYXR0cmlidXRlc1xuICAgICAqIFxuICAgICAqIEBleGFtcGxlXG4gICAgICogU2VjdXJpdHlVdGlscy5zYW5pdGl6ZUF0dHJpYnV0ZSgndmFsdWVcIm9uY2xpY2s9XCJhbGVydCgxKScpXG4gICAgICogLy8gUmV0dXJuczogJ3ZhbHVlJnF1b3Q7b25jbGljaz0mcXVvdDthbGVydCgxKSdcbiAgICAgKi9cbiAgICBzYW5pdGl6ZUF0dHJpYnV0ZSh0ZXh0KSB7XG4gICAgICAgIGlmICghdGV4dCkgcmV0dXJuICcnO1xuICAgICAgICByZXR1cm4gdGhpcy5fZXNjYXBlSHRtbENvbnRlbnQodGV4dCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEVzY2FwZSBldmVyeSBzdHJpbmcgdmFsdWUgb2YgYSBwbGFjZWhvbGRlciBtYXAgYmVmb3JlIGl0IGlzIHN1YnN0aXR1dGVkIGludG8gYW5cbiAgICAgKiBIVE1MIHRyYW5zbGF0aW9uIHRlbXBsYXRlLCBlLmcuIGkxOG4obWVzc2FnZVRwbCwgbWVzc2FnZVBhcmFtcykgZm9yIGFkdmljZSBtZXNzYWdlcy5cbiAgICAgKiBRdW90ZXMgYXJlIGVzY2FwZWQgYXMgd2VsbCBiZWNhdXNlIHBsYWNlaG9sZGVycyBzdWNoIGFzICV1cmwlIHNpdCBpbnNpZGUgYXR0cmlidXRlcy5cbiAgICAgKlxuICAgICAqIEBwYXJhbSB7T2JqZWN0fG51bGx9IHBhcmFtcyAtIFBsYWNlaG9sZGVyIHZhbHVlc1xuICAgICAqIEByZXR1cm5zIHtPYmplY3R8bnVsbH0gQ29weSBvZiBwYXJhbXMgd2l0aCBIVE1MLWVzY2FwZWQgc3RyaW5nIHZhbHVlc1xuICAgICAqXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiBTZWN1cml0eVV0aWxzLmVzY2FwZVRlbXBsYXRlUGFyYW1zKHtyZWNvcmQ6ICc8aW1nIHNyYz14IG9uZXJyb3I9YWxlcnQoMSk+IDwyMDE+J30pXG4gICAgICogLy8gUmV0dXJuczoge3JlY29yZDogJyZsdDtpbWcgc3JjPXggb25lcnJvcj1hbGVydCgxKSZndDsgJmx0OzIwMSZndDsnfVxuICAgICAqL1xuICAgIGVzY2FwZVRlbXBsYXRlUGFyYW1zKHBhcmFtcykge1xuICAgICAgICBpZiAocGFyYW1zID09PSBudWxsIHx8IHR5cGVvZiBwYXJhbXMgIT09ICdvYmplY3QnKSB7XG4gICAgICAgICAgICByZXR1cm4gcGFyYW1zO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGVzY2FwZWQgPSB7fTtcbiAgICAgICAgT2JqZWN0LmtleXMocGFyYW1zKS5mb3JFYWNoKChrZXkpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gcGFyYW1zW2tleV07XG4gICAgICAgICAgICBlc2NhcGVkW2tleV0gPSB0eXBlb2YgdmFsdWUgPT09ICdzdHJpbmcnXG4gICAgICAgICAgICAgICAgPyB2YWx1ZS5yZXBsYWNlKC8mL2csICcmYW1wOycpXG4gICAgICAgICAgICAgICAgICAgIC5yZXBsYWNlKC88L2csICcmbHQ7JylcbiAgICAgICAgICAgICAgICAgICAgLnJlcGxhY2UoLz4vZywgJyZndDsnKVxuICAgICAgICAgICAgICAgICAgICAucmVwbGFjZSgvXCIvZywgJyZxdW90OycpXG4gICAgICAgICAgICAgICAgICAgIC5yZXBsYWNlKC8nL2csICcmIzM5OycpXG4gICAgICAgICAgICAgICAgOiB2YWx1ZTtcbiAgICAgICAgfSk7XG4gICAgICAgIHJldHVybiBlc2NhcGVkO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTYW5pdGl6ZSB0ZXh0IGZvciBkaXNwbGF5IHdpdGggY29uZmlndXJhYmxlIHN0cmljdG5lc3NcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gc2FuaXRpemVcbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IHN0cmljdE1vZGUgLSBJZiB0cnVlLCB1c2VzIHN0cmljdCB2YWxpZGF0aW9uIGZvciB1c2VyIGlucHV0LlxuICAgICAqICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIElmIGZhbHNlLCB1c2VzIGxlc3Mgc3RyaWN0IHZhbGlkYXRpb24gZm9yIHRydXN0ZWQgQVBJIGNvbnRlbnQuXG4gICAgICogQHJldHVybnMge3N0cmluZ30gU2FuaXRpemVkIHRleHRcbiAgICAgKiBcbiAgICAgKiBAZXhhbXBsZVxuICAgICAqIC8vIFN0cmljdCBtb2RlIGZvciB1c2VyIGlucHV0XG4gICAgICogU2VjdXJpdHlVdGlscy5zYW5pdGl6ZUZvckRpc3BsYXkoJ1VzZXIgPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPicsIHRydWUpXG4gICAgICogXG4gICAgICogQGV4YW1wbGUgIFxuICAgICAqIC8vIExlc3Mgc3RyaWN0IGZvciBBUEkgY29udGVudFxuICAgICAqIFNlY3VyaXR5VXRpbHMuc2FuaXRpemVGb3JEaXNwbGF5KCc8aSBjbGFzcz1cInBob25lIGljb25cIj48L2k+IFVzZXIgTmFtZScsIGZhbHNlKVxuICAgICAqL1xuICAgIHNhbml0aXplRm9yRGlzcGxheSh0ZXh0LCBzdHJpY3RNb2RlID0gdHJ1ZSkge1xuICAgICAgICBpZiAoIXRleHQpIHJldHVybiAnJztcbiAgICAgICAgXG4gICAgICAgIC8vIEFsd2F5cyBjaGVjayBmb3IgZGFuZ2Vyb3VzIHBhdHRlcm5zIGZpcnN0XG4gICAgICAgIGlmICh0aGlzLmNvbnRhaW5zRGFuZ2Vyb3VzUGF0dGVybnModGV4dCkpIHtcbiAgICAgICAgICAgIHJldHVybiB0aGlzLl9lc2NhcGVIdG1sQ29udGVudCh0ZXh0KTtcbiAgICAgICAgfVxuICAgICAgICBcbiAgICAgICAgaWYgKHN0cmljdE1vZGUpIHtcbiAgICAgICAgICAgIC8vIFN0cmljdCB2YWxpZGF0aW9uOiBvbmx5IGFsbG93IGNvbXBsZXRlbHkgc2FmZSBjb250ZW50XG4gICAgICAgICAgICByZXR1cm4gdGhpcy5pc1NhZmVGb3JEcm9wZG93bih0ZXh0KSA/IFxuICAgICAgICAgICAgICAgIHRoaXMuZXNjYXBlSHRtbCh0ZXh0LCB0cnVlKSA6IFxuICAgICAgICAgICAgICAgIHRoaXMuX2VzY2FwZUh0bWxDb250ZW50KHRleHQpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgLy8gTGVzcyBzdHJpY3Q6IGFsbG93IHNhZmUgaWNvbnMgZnJvbSB0cnVzdGVkIHNvdXJjZXNcbiAgICAgICAgICAgIHJldHVybiB0aGlzLmVzY2FwZUh0bWwodGV4dCwgdHJ1ZSk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogU2FuaXRpemUgdGV4dCBmb3IgZHJvcGRvd24gZGlzcGxheSAoc3RyaWN0IG1vZGUpXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIHNhbml0aXplXG4gICAgICogQHJldHVybnMge3N0cmluZ30gU2FuaXRpemVkIHRleHRcbiAgICAgKi9cbiAgICBzYW5pdGl6ZUZvckRyb3Bkb3duKHRleHQpIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuc2FuaXRpemVGb3JEaXNwbGF5KHRleHQsIHRydWUpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBTYW5pdGl6ZSBvYmplY3QgcmVwcmVzZW50YXRpb25zIHdpdGggZW5oYW5jZWQgWFNTIHByb3RlY3Rpb24gd2hpbGUgcHJlc2VydmluZyBzYWZlIGljb25zXG4gICAgICogXG4gICAgICogVW5pdmVyc2FsIG1ldGhvZCBmb3Igc2FuaXRpemluZyBhbGwgb2JqZWN0IHJlcHJlc2VudGF0aW9uIGRhdGEgZnJvbSBSRVNUIEFQSS5cbiAgICAgKiBIYW5kbGVzIEV4dGVuc2lvbnMsIE5ldHdvcmtGaWx0ZXJzLCBTb3VuZEZpbGVzLCBDYWxsUXVldWVzLCBhbmQgb3RoZXIgTWlrb1BCWCBvYmplY3RzLlxuICAgICAqIFVzZXMgY29tcHJlaGVuc2l2ZSB3aGl0ZWxpc3QgYXBwcm9hY2ggZm9yIG1heGltdW0gc2VjdXJpdHkgd2l0aCBwcm9wZXIgZnVuY3Rpb25hbGl0eS5cbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gc2FuaXRpemVcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBTYW5pdGl6ZWQgdGV4dCB3aXRoIHByZXNlcnZlZCBzYWZlIGljb25zXG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiAvLyBTYWZlIGljb25zIGFyZSBwcmVzZXJ2ZWQgKEV4dGVuc2lvbnMpXG4gICAgICogU2VjdXJpdHlVdGlscy5zYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucygnPGkgY2xhc3M9XCJwaG9uZSBpY29uXCI+PC9pPiBKb2huIERvZScpXG4gICAgICogLy8gUmV0dXJuczogJzxpIGNsYXNzPVwicGhvbmUgaWNvblwiPjwvaT4gSm9obiBEb2UnXG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiAvLyBTYWZlIGljb25zIGFyZSBwcmVzZXJ2ZWQgKE5ldHdvcmtGaWx0ZXJzKVxuICAgICAqIFNlY3VyaXR5VXRpbHMuc2FuaXRpemVPYmplY3RSZXByZXNlbnRhdGlvbnMoJzxpIGNsYXNzPVwiZ2xvYmUgaWNvblwiPjwvaT4gQW55IE5ldHdvcmsnKVxuICAgICAqIC8vIFJldHVybnM6ICc8aSBjbGFzcz1cImdsb2JlIGljb25cIj48L2k+IEFueSBOZXR3b3JrJ1xuICAgICAqIFxuICAgICAqIEBleGFtcGxlXG4gICAgICogLy8gWFNTIGF0dGFja3MgYXJlIGJsb2NrZWRcbiAgICAgKiBTZWN1cml0eVV0aWxzLnNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKCc8c2NyaXB0PmFsZXJ0KFwiWFNTXCIpPC9zY3JpcHQ+JylcbiAgICAgKiAvLyBSZXR1cm5zOiAnJmx0O3NjcmlwdCZndDthbGVydCgmcXVvdDtYU1MmcXVvdDspJmx0Oy9zY3JpcHQmZ3Q7J1xuICAgICAqL1xuICAgIHNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKHRleHQpIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuX2VzY2FwZUV4Y2VwdFRhZ3ModGV4dCwgdGhpcy5fZ2V0SWNvblRhZ1BhdHRlcm4oKSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFNhbml0aXplIHJ1bGUgZGVzY3JpcHRpb25zIGJ1aWx0IGJ5IHRoZSBSRVNUIEFQSSAocm91dGVzLCBvZmYtd29yayB0aW1lIGFjdGlvbnMpXG4gICAgICpcbiAgICAgKiBCZXNpZGVzIGljb25zIHRoZXkgY29udGFpbiA8Yj4gYW5kIDxzcGFuIGNsYXNzPVwiY2FsbGVyaWR8cHJvdmlkZXJcIj4gZnJvbSB0cmFuc2xhdGlvbnMgYW5kIHRlbXBsYXRlcy5cbiAgICAgKlxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gVGV4dCB0byBzYW5pdGl6ZVxuICAgICAqIEByZXR1cm5zIHtzdHJpbmd9IFNhZmUgSFRNTFxuICAgICAqL1xuICAgIHNhbml0aXplUnVsZURlc2NyaXB0aW9uKHRleHQpIHtcbiAgICAgICAgcmV0dXJuIHRoaXMuX2VzY2FwZUV4Y2VwdFRhZ3MoXG4gICAgICAgICAgICB0ZXh0LFxuICAgICAgICAgICAgbmV3IFJlZ0V4cChgJHt0aGlzLl9nZXRJY29uVGFnUGF0dGVybigpLnNvdXJjZX18PFxcXFwvP2I+fDxzcGFuIGNsYXNzPVwiKD86Y2FsbGVyaWR8cHJvdmlkZXIpXCI+fDxcXFxcL3NwYW4+YCwgJ2dpJyksXG4gICAgICAgICk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFBhdHRlcm4gZm9yIGljb24gdGFnczogPGk+IHdpdGggbm90aGluZyBidXQgYSBjbGFzcyBhdHRyaWJ1dGUgb2Ygc2FmZSBjaGFyYWN0ZXJzLCBhbmQgPC9pPlxuICAgICAqXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAcmV0dXJucyB7UmVnRXhwfSBOZXcgZ2xvYmFsLCBjYXNlLWluc2Vuc2l0aXZlIHBhdHRlcm5cbiAgICAgKi9cbiAgICBfZ2V0SWNvblRhZ1BhdHRlcm4oKSB7XG4gICAgICAgIHJldHVybiAvPGlcXHMrY2xhc3M9KD86XCJbXFx3XFxzLV0rXCJ8J1tcXHdcXHMtXSsnKVxccyo+fDxcXC9pPi9naTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogRXNjYXBlIGV2ZXJ5dGhpbmcgZXhjZXB0IHRoZSB0YWdzIG1hdGNoaW5nIHRoZSBwYXR0ZXJuXG4gICAgICpcbiAgICAgKiBFbnRpdGllcyBhbHJlYWR5IHByZXNlbnQgaW4gdGhlIHRleHQgYXJlIGtlcHQ6IHNvbWUgY2FsbGVycyBwYXNzIHRoZSAuaHRtbCgpIG9mIGFuIGVsZW1lbnQgYmFjay5cbiAgICAgKlxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBUZXh0IHRvIGVzY2FwZVxuICAgICAqIEBwYXJhbSB7UmVnRXhwfSBhbGxvd2VkVGFncyAtIEdsb2JhbCBwYXR0ZXJuIG9mIHRoZSB0YWdzIHRvIGtlZXBcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBTYWZlIEhUTUxcbiAgICAgKi9cbiAgICBfZXNjYXBlRXhjZXB0VGFncyh0ZXh0LCBhbGxvd2VkVGFncykge1xuICAgICAgICBpZiAoIXRleHQpIHJldHVybiAnJztcblxuICAgICAgICBjb25zdCBzb3VyY2UgPSBTdHJpbmcodGV4dCk7XG4gICAgICAgIGNvbnN0IGVzY2FwZSA9IHBhcnQgPT4gdGhpcy5fZXNjYXBlSHRtbENvbnRlbnQocGFydClcbiAgICAgICAgICAgIC5yZXBsYWNlKC8mYW1wOyhsdHxndHxhbXB8cXVvdHxuYnNwfCMzOSkoO3xcXGIpL2csICcmJDE7Jyk7XG4gICAgICAgIGxldCByZXN1bHQgPSAnJztcbiAgICAgICAgbGV0IHBvc2l0aW9uID0gMDtcbiAgICAgICAgc291cmNlLnJlcGxhY2UoYWxsb3dlZFRhZ3MsICh0YWcsIC4uLmFyZ3MpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IG9mZnNldCA9IGFyZ3MuZmluZChhcmcgPT4gdHlwZW9mIGFyZyA9PT0gJ251bWJlcicpO1xuICAgICAgICAgICAgcmVzdWx0ICs9IGVzY2FwZShzb3VyY2Uuc2xpY2UocG9zaXRpb24sIG9mZnNldCkpICsgdGFnO1xuICAgICAgICAgICAgcG9zaXRpb24gPSBvZmZzZXQgKyB0YWcubGVuZ3RoO1xuICAgICAgICAgICAgcmV0dXJuIHRhZztcbiAgICAgICAgfSk7XG4gICAgICAgIHJldHVybiByZXN1bHQgKyBlc2NhcGUoc291cmNlLnNsaWNlKHBvc2l0aW9uKSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIExlZ2FjeSBhbGlhcyBmb3IgYmFja3dhcmQgY29tcGF0aWJpbGl0eVxuICAgICAqIEBkZXByZWNhdGVkIFVzZSBzYW5pdGl6ZU9iamVjdFJlcHJlc2VudGF0aW9ucyBpbnN0ZWFkXG4gICAgICovXG4gICAgc2FuaXRpemVFeHRlbnNpb25zQXBpQ29udGVudCh0ZXh0KSB7XG4gICAgICAgIHJldHVybiB0aGlzLnNhbml0aXplT2JqZWN0UmVwcmVzZW50YXRpb25zKHRleHQpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBDcmVhdGUgc2FmZSBvcHRpb24gZWxlbWVudCBmb3IgZHJvcGRvd25zXG4gICAgICogXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHZhbHVlIC0gT3B0aW9uIHZhbHVlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IHRleHQgLSBPcHRpb24gZGlzcGxheSB0ZXh0XG4gICAgICogQHBhcmFtIHtib29sZWFufSBzdHJpY3RNb2RlIC0gV2hldGhlciB0byB1c2Ugc3RyaWN0IGZpbHRlcmluZyAoZGVmYXVsdDogdHJ1ZSlcbiAgICAgKiBAcmV0dXJucyB7c3RyaW5nfSBTYWZlIG9wdGlvbiBIVE1MXG4gICAgICovXG4gICAgY3JlYXRlU2FmZU9wdGlvbih2YWx1ZSwgdGV4dCwgc3RyaWN0TW9kZSA9IHRydWUpIHtcbiAgICAgICAgY29uc3Qgc2FmZVZhbHVlID0gdGhpcy5zYW5pdGl6ZUF0dHJpYnV0ZSh2YWx1ZSk7XG4gICAgICAgIGNvbnN0IHNhZmVUZXh0ID0gdGhpcy5zYW5pdGl6ZUZvckRpc3BsYXkodGV4dCwgc3RyaWN0TW9kZSk7XG4gICAgICAgIHJldHVybiBgPG9wdGlvbiB2YWx1ZT1cIiR7c2FmZVZhbHVlfVwiPiR7c2FmZVRleHR9PC9vcHRpb24+YDtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFNhZmVseSBzZXQgSFRNTCBjb250ZW50IG9mIGVsZW1lbnRcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge2pRdWVyeXxIVE1MRWxlbWVudH0gZWxlbWVudCAtIFRhcmdldCBlbGVtZW50XG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGNvbnRlbnQgLSBDb250ZW50IHRvIHNldFxuICAgICAqIEBwYXJhbSB7Ym9vbGVhbn0gc3RyaWN0TW9kZSAtIFdoZXRoZXIgdG8gdXNlIHN0cmljdCBmaWx0ZXJpbmcgKGRlZmF1bHQ6IHRydWUpXG4gICAgICovXG4gICAgc2V0SHRtbENvbnRlbnQoZWxlbWVudCwgY29udGVudCwgc3RyaWN0TW9kZSA9IHRydWUpIHtcbiAgICAgICAgY29uc3QgJGVsZW1lbnQgPSAkKGVsZW1lbnQpO1xuICAgICAgICBjb25zdCBzYWZlQ29udGVudCA9IHRoaXMuc2FuaXRpemVGb3JEaXNwbGF5KGNvbnRlbnQsIHN0cmljdE1vZGUpO1xuICAgICAgICAkZWxlbWVudC5odG1sKHNhZmVDb250ZW50KTtcbiAgICB9LFxuICAgIFxuICAgIC8qKlxuICAgICAqIFZhbGlkYXRlIGlmIHN0cmluZyBjb250YWlucyBwb3RlbnRpYWxseSBkYW5nZXJvdXMgcGF0dGVybnNcbiAgICAgKiBcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gdGV4dCAtIFRleHQgdG8gdmFsaWRhdGVcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gVHJ1ZSBpZiB0ZXh0IGNvbnRhaW5zIGRhbmdlcm91cyBwYXR0ZXJuc1xuICAgICAqIFxuICAgICAqIEBleGFtcGxlXG4gICAgICogU2VjdXJpdHlVdGlscy5jb250YWluc0Rhbmdlcm91c1BhdHRlcm5zKCc8c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+JylcbiAgICAgKiAvLyBSZXR1cm5zOiB0cnVlXG4gICAgICovXG4gICAgY29udGFpbnNEYW5nZXJvdXNQYXR0ZXJucyh0ZXh0KSB7XG4gICAgICAgIGlmICghdGV4dCkgcmV0dXJuIGZhbHNlO1xuICAgICAgICBcbiAgICAgICAgY29uc3QgZGFuZ2Vyb3VzUGF0dGVybnMgPSBbXG4gICAgICAgICAgICAvPHNjcmlwdFtcXHNcXFNdKj88XFwvc2NyaXB0Pi9naSxcbiAgICAgICAgICAgIC88aWZyYW1lW1xcc1xcU10qPzxcXC9pZnJhbWU+L2dpLFxuICAgICAgICAgICAgLzxvYmplY3RbXFxzXFxTXSo/PFxcL29iamVjdD4vZ2ksXG4gICAgICAgICAgICAvPGVtYmVkW1xcc1xcU10qPz4vZ2ksXG4gICAgICAgICAgICAvPGZvcm1bXFxzXFxTXSo/PFxcL2Zvcm0+L2dpLFxuICAgICAgICAgICAgL2phdmFzY3JpcHQ6L2dpLFxuICAgICAgICAgICAgL2RhdGE6dGV4dFxcL2h0bWwvZ2ksXG4gICAgICAgICAgICAvb25cXHcrXFxzKj0vZ2ksIC8vIEV2ZW50IGhhbmRsZXJzIGxpa2Ugb25jbGljaywgb25sb2FkLCBldGMuXG4gICAgICAgICAgICAvPGltZ1tePl0rb25lcnJvci9naSxcbiAgICAgICAgICAgIC88c3ZnW14+XSpvbmxvYWQvZ2ksXG4gICAgICAgICAgICAvPHN0eWxlW1xcc1xcU10qPzxcXC9zdHlsZT4vZ2ksXG4gICAgICAgICAgICAvPGxpbmtbXFxzXFxTXSo/Pi9naSxcbiAgICAgICAgICAgIC88bWV0YVtcXHNcXFNdKj8+L2dpLFxuICAgICAgICAgICAgL2V4cHJlc3Npb25cXHMqXFwoL2dpLCAvLyBDU1MgZXhwcmVzc2lvbnNcbiAgICAgICAgICAgIC91cmxcXHMqXFwoXFxzKmphdmFzY3JpcHQ6L2dpLFxuICAgICAgICAgICAgLzxcXC8/XFx3K1tePl0qXFxzK3NyY1xccyo9L2dpLCAvLyBUYWdzIHdpdGggc3JjIGF0dHJpYnV0ZSAoZXhjZXB0IGFsbG93ZWQpXG4gICAgICAgICAgICAvPFxcLz9cXHcrW14+XSpcXHMraHJlZlxccyo9L2dpLCAvLyBUYWdzIHdpdGggaHJlZiBhdHRyaWJ1dGUgKGV4Y2VwdCBhbGxvd2VkKVxuICAgICAgICBdO1xuICAgICAgICBcbiAgICAgICAgcmV0dXJuIGRhbmdlcm91c1BhdHRlcm5zLnNvbWUocGF0dGVybiA9PiBwYXR0ZXJuLnRlc3QodGV4dCkpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBWYWxpZGF0ZSBpZiB0ZXh0IGNvbnRhaW5zIG9ubHkgc2FmZSBpY29uIHN0cnVjdHVyZXMgYW5kIHJlZ3VsYXIgdGV4dFxuICAgICAqIFxuICAgICAqIFRoaXMgbWV0aG9kIGVuc3VyZXMgdGhhdCB0aGUgdGV4dCBjb250YWlucyBvbmx5OlxuICAgICAqIC0gUGxhaW4gdGV4dCBjb250ZW50XG4gICAgICogLSBTYWZlIHNpbXBsZSBpY29uczogPGkgY2xhc3M9XCIuLi5cIj48L2k+ICBcbiAgICAgKiAtIFNhZmUgbmVzdGVkIGljb25zOiA8aSBjbGFzcz1cImljb25zXCI+Li4uPC9pPlxuICAgICAqIFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gVGV4dCB0byB2YWxpZGF0ZVxuICAgICAqIEByZXR1cm5zIHtib29sZWFufSBUcnVlIGlmIHRleHQgaXMgc2FmZSBmb3IgZHJvcGRvd24gZGlzcGxheVxuICAgICAqIFxuICAgICAqIEBleGFtcGxlXG4gICAgICogU2VjdXJpdHlVdGlscy5pc1NhZmVGb3JEcm9wZG93bignVXNlciA8aSBjbGFzcz1cInBob25lIGljb25cIj48L2k+JylcbiAgICAgKiAvLyBSZXR1cm5zOiB0cnVlXG4gICAgICogXG4gICAgICogQGV4YW1wbGVcbiAgICAgKiBTZWN1cml0eVV0aWxzLmlzU2FmZUZvckRyb3Bkb3duKCdVc2VyIDxzY3JpcHQ+YWxlcnQoMSk8L3NjcmlwdD4nKVxuICAgICAqIC8vIFJldHVybnM6IGZhbHNlXG4gICAgICovXG4gICAgaXNTYWZlRm9yRHJvcGRvd24odGV4dCkge1xuICAgICAgICBpZiAoIXRleHQpIHJldHVybiB0cnVlO1xuICAgICAgICBcbiAgICAgICAgLy8gQ2hlY2sgZm9yIGRhbmdlcm91cyBwYXR0ZXJucyBmaXJzdFxuICAgICAgICBpZiAodGhpcy5jb250YWluc0Rhbmdlcm91c1BhdHRlcm5zKHRleHQpKSB7XG4gICAgICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICAgIH1cbiAgICAgICAgXG4gICAgICAgIC8vIFJlbW92ZSBhbGwgc2FmZSBpY29uIHN0cnVjdHVyZXMgYW5kIGNoZWNrIGlmIHJlbWFpbmluZyBjb250ZW50IGlzIHNhZmVcbiAgICAgICAgY29uc3QgdGVtcFRleHQgPSB0aGlzLl9yZW1vdmVTYWZlSWNvbnModGV4dCk7XG4gICAgICAgIFxuICAgICAgICAvLyBBZnRlciByZW1vdmluZyBzYWZlIGljb25zLCB0aGVyZSBzaG91bGQgb25seSBiZSBwbGFpbiB0ZXh0XG4gICAgICAgIC8vIENoZWNrIGZvciBhbnkgcmVtYWluaW5nIEhUTUwgdGFnc1xuICAgICAgICBjb25zdCBoYXNVbnNhZmVUYWdzID0gLzxbXj5dKz4vZy50ZXN0KHRlbXBUZXh0KTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiAhaGFzVW5zYWZlVGFncztcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogUmVtb3ZlIGFsbCBzYWZlIGljb24gc3RydWN0dXJlcyBmcm9tIHRleHRcbiAgICAgKiBcbiAgICAgKiBAcHJpdmF0ZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gVGV4dCB0byBwcm9jZXNzXG4gICAgICogQHJldHVybnMge3N0cmluZ30gVGV4dCB3aXRoIHNhZmUgaWNvbnMgcmVtb3ZlZFxuICAgICAqL1xuICAgIF9yZW1vdmVTYWZlSWNvbnModGV4dCkge1xuICAgICAgICAvLyBGaXJzdCByZW1vdmUgbmVzdGVkIGljb25zXG4gICAgICAgIGxldCBjbGVhblRleHQgPSB0ZXh0LnJlcGxhY2UodGhpcy5fZ2V0TmVzdGVkSWNvblBhdHRlcm4oKSwgKG1hdGNoLCBvdXRlckNsYXNzTmFtZSwgaW5uZXJDb250ZW50KSA9PiB7XG4gICAgICAgICAgICBpZiAodGhpcy5faXNDbGFzc05hbWVTYWZlKG91dGVyQ2xhc3NOYW1lKSAmJiB0aGlzLl9wcm9jZXNzSW5uZXJJY29ucyhpbm5lckNvbnRlbnQpICE9PSBudWxsKSB7XG4gICAgICAgICAgICAgICAgcmV0dXJuICcnOyAvLyBSZW1vdmUgc2FmZSBuZXN0ZWQgaWNvblxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgcmV0dXJuIG1hdGNoOyAvLyBLZWVwIHVuc2FmZSBpY29uIGZvciBmdXJ0aGVyIHZhbGlkYXRpb25cbiAgICAgICAgfSk7XG4gICAgICAgIFxuICAgICAgICAvLyBUaGVuIHJlbW92ZSBzaW1wbGUgaWNvbnNcbiAgICAgICAgY2xlYW5UZXh0ID0gY2xlYW5UZXh0LnJlcGxhY2UoLzxpXFxzK2NsYXNzPVwiKFteXCI8Pl0qKVwiPlxccyo8XFwvaT4vZ2ksIChtYXRjaCwgY2xhc3NOYW1lKSA9PiB7XG4gICAgICAgICAgICBpZiAodGhpcy5faXNDbGFzc05hbWVTYWZlKGNsYXNzTmFtZSkpIHtcbiAgICAgICAgICAgICAgICByZXR1cm4gJyc7IC8vIFJlbW92ZSBzYWZlIHNpbXBsZSBpY29uXG4gICAgICAgICAgICB9XG4gICAgICAgICAgICByZXR1cm4gbWF0Y2g7IC8vIEtlZXAgdW5zYWZlIGljb24gZm9yIGZ1cnRoZXIgdmFsaWRhdGlvblxuICAgICAgICB9KTtcbiAgICAgICAgXG4gICAgICAgIHJldHVybiBjbGVhblRleHQ7XG4gICAgfSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBHZXQgc3RhdGlzdGljcyBhYm91dCBzYWZlIGljb24gcHJvY2Vzc2luZ1xuICAgICAqIFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSB0ZXh0IC0gVGV4dCB0byBhbmFseXplXG4gICAgICogQHJldHVybnMge09iamVjdH0gU3RhdGlzdGljcyBvYmplY3RcbiAgICAgKiBcbiAgICAgKiBAZXhhbXBsZVxuICAgICAqIFNlY3VyaXR5VXRpbHMuZ2V0UHJvY2Vzc2luZ1N0YXRzKCdUZXh0IDxpIGNsYXNzPVwiaWNvblwiPjwvaT4gPHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0PicpXG4gICAgICogLy8gUmV0dXJuczogeyBzYWZlU2ltcGxlSWNvbnM6IDEsIHNhZmVOZXN0ZWRJY29uczogMCwgZGFuZ2Vyb3VzUGF0dGVybnM6IDEsIGlzU2FmZUZvckRyb3Bkb3duOiBmYWxzZSwgdG90YWxMZW5ndGg6IDU0IH1cbiAgICAgKi9cbiAgICBnZXRQcm9jZXNzaW5nU3RhdHModGV4dCkge1xuICAgICAgICBpZiAoIXRleHQpIHJldHVybiB7IFxuICAgICAgICAgICAgc2FmZVNpbXBsZUljb25zOiAwLCBcbiAgICAgICAgICAgIHNhZmVOZXN0ZWRJY29uczogMCwgXG4gICAgICAgICAgICBkYW5nZXJvdXNQYXR0ZXJuczogMCwgXG4gICAgICAgICAgICBpc1NhZmVGb3JEcm9wZG93bjogdHJ1ZSxcbiAgICAgICAgICAgIHRvdGFsTGVuZ3RoOiAwIFxuICAgICAgICB9O1xuICAgICAgICBcbiAgICAgICAgLy8gQ291bnQgc2FmZSBzaW1wbGUgaWNvbnNcbiAgICAgICAgY29uc3Qgc2ltcGxlSWNvblBhdHRlcm4gPSAvPGlcXHMrY2xhc3M9XCIoW15cIjw+XSopXCI+XFxzKjxcXC9pPi9naTtcbiAgICAgICAgY29uc3Qgc2ltcGxlTWF0Y2hlcyA9IFsuLi50ZXh0Lm1hdGNoQWxsKHNpbXBsZUljb25QYXR0ZXJuKV07XG4gICAgICAgIGNvbnN0IHNhZmVTaW1wbGVJY29ucyA9IHNpbXBsZU1hdGNoZXMuZmlsdGVyKG1hdGNoID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGNsYXNzTmFtZSA9IG1hdGNoWzFdO1xuICAgICAgICAgICAgcmV0dXJuIHRoaXMuX2lzQ2xhc3NOYW1lU2FmZShjbGFzc05hbWUpO1xuICAgICAgICB9KS5sZW5ndGg7XG4gICAgICAgIFxuICAgICAgICAvLyBDb3VudCBzYWZlIG5lc3RlZCBpY29uc1xuICAgICAgICBjb25zdCBuZXN0ZWRNYXRjaGVzID0gWy4uLnRleHQubWF0Y2hBbGwodGhpcy5fZ2V0TmVzdGVkSWNvblBhdHRlcm4oKSldO1xuICAgICAgICBjb25zdCBzYWZlTmVzdGVkSWNvbnMgPSBuZXN0ZWRNYXRjaGVzLmZpbHRlcihtYXRjaCA9PiB7XG4gICAgICAgICAgICBjb25zdCBvdXRlckNsYXNzTmFtZSA9IG1hdGNoWzFdO1xuICAgICAgICAgICAgY29uc3QgaW5uZXJDb250ZW50ID0gbWF0Y2hbMl07XG4gICAgICAgICAgICByZXR1cm4gdGhpcy5faXNDbGFzc05hbWVTYWZlKG91dGVyQ2xhc3NOYW1lKSAmJiB0aGlzLl9wcm9jZXNzSW5uZXJJY29ucyhpbm5lckNvbnRlbnQpICE9PSBudWxsO1xuICAgICAgICB9KS5sZW5ndGg7XG4gICAgICAgIFxuICAgICAgICBjb25zdCBkYW5nZXJvdXNQYXR0ZXJucyA9IHRoaXMuY29udGFpbnNEYW5nZXJvdXNQYXR0ZXJucyh0ZXh0KSA/IDEgOiAwO1xuICAgICAgICBjb25zdCBpc1NhZmVGb3JEcm9wZG93biA9IHRoaXMuaXNTYWZlRm9yRHJvcGRvd24odGV4dCk7XG4gICAgICAgIFxuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgc2FmZVNpbXBsZUljb25zLFxuICAgICAgICAgICAgc2FmZU5lc3RlZEljb25zLFxuICAgICAgICAgICAgZGFuZ2Vyb3VzUGF0dGVybnMsXG4gICAgICAgICAgICBpc1NhZmVGb3JEcm9wZG93bixcbiAgICAgICAgICAgIHRvdGFsTGVuZ3RoOiB0ZXh0Lmxlbmd0aFxuICAgICAgICB9O1xuICAgIH0sXG4gICAgXG4gICAgLyoqXG4gICAgICogRGVidWcgbW9kZSBmbGFnIGZvciBkZXZlbG9wbWVudFxuICAgICAqL1xuICAgIGRlYnVnOiBmYWxzZSxcbiAgICBcbiAgICAvKipcbiAgICAgKiBMb2cgc2VjdXJpdHkgcHJvY2Vzc2luZyBpbmZvcm1hdGlvbiAob25seSBpbiBkZWJ1ZyBtb2RlKVxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IG1lc3NhZ2UgLSBEZWJ1ZyBtZXNzYWdlXG4gICAgICogQHBhcmFtIHsqfSBkYXRhIC0gQWRkaXRpb25hbCBkYXRhIHRvIGxvZ1xuICAgICAqL1xuICAgIF9kZWJ1Z0xvZyhtZXNzYWdlLCBkYXRhID0gbnVsbCkge1xuICAgICAgICBpZiAodGhpcy5kZWJ1ZyAmJiBjb25zb2xlICYmIGNvbnNvbGUubG9nKSB7XG4gICAgICAgICAgICBjb25zb2xlLmxvZyhgW1NlY3VyaXR5VXRpbHNdICR7bWVzc2FnZX1gLCBkYXRhIHx8ICcnKTtcbiAgICAgICAgfVxuICAgIH1cbn07XG5cbi8qKlxuICogTGVnYWN5IGNvbXBhdGliaWxpdHkgLSBwcm92aWRlIG9sZCBmdW5jdGlvbiBuYW1lc1xuICogQGRlcHJlY2F0ZWQgVXNlIFNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbCBpbnN0ZWFkXG4gKi9cbndpbmRvdy5lc2NhcGVIdG1sU2FmZSA9IGZ1bmN0aW9uKHRleHQsIGFsbG93SWNvbnMgPSBmYWxzZSkge1xuICAgIGNvbnNvbGUud2FybignW1NlY3VyaXR5VXRpbHNdIGVzY2FwZUh0bWxTYWZlIGlzIGRlcHJlY2F0ZWQuIFVzZSBTZWN1cml0eVV0aWxzLmVzY2FwZUh0bWwgaW5zdGVhZC4nKTtcbiAgICByZXR1cm4gd2luZG93LlNlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbCh0ZXh0LCBhbGxvd0ljb25zKTtcbn07XG5cbi8vIEluaXRpYWxpemUgZGVidWcgbW9kZSBiYXNlZCBvbiBlbnZpcm9ubWVudFxuaWYgKHR5cGVvZiBnbG9iYWxEZWJ1Z01vZGUgIT09ICd1bmRlZmluZWQnICYmIGdsb2JhbERlYnVnTW9kZSkge1xuICAgIHdpbmRvdy5TZWN1cml0eVV0aWxzLmRlYnVnID0gdHJ1ZTtcbn1cblxuLy8gTG9nIGluaXRpYWxpemF0aW9uIGluIGRlYnVnIG1vZGVcbndpbmRvdy5TZWN1cml0eVV0aWxzLl9kZWJ1Z0xvZygnU2VjdXJpdHlVdGlscyBpbml0aWFsaXplZCcsIHtcbiAgICB2ZXJzaW9uOiB3aW5kb3cuU2VjdXJpdHlVdGlscy52ZXJzaW9uLFxuICAgIGRlYnVnOiB3aW5kb3cuU2VjdXJpdHlVdGlscy5kZWJ1Z1xufSk7Il0sIm1hcHBpbmdzIjoiOzs7Ozs7Ozs7Ozs7Ozs7O0FBQUE7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTs7QUFFQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQUEsTUFBTSxDQUFDQyxhQUFQLEdBQXVCO0VBRW5CO0FBQ0o7QUFDQTtFQUNJQyxPQUFPLEVBQUUsT0FMVTs7RUFPbkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJQyxVQWpDbUIsV0FpQ25CQSxVQWpDbUIsQ0FpQ1JDLElBakNRLEVBaUNrQjtJQUFBLElBQXBCQyxVQUFvQix1RUFBUCxLQUFPO0lBQ2pDLElBQUksQ0FBQ0QsSUFBTCxFQUFXLE9BQU8sRUFBUDs7SUFFWCxJQUFJQyxVQUFKLEVBQWdCO01BQ1osT0FBTyxLQUFLQyxxQkFBTCxDQUEyQkYsSUFBM0IsQ0FBUDtJQUNILENBTGdDLENBT2pDOzs7SUFDQSxPQUFPLEtBQUtHLGtCQUFMLENBQXdCSCxJQUF4QixDQUFQO0VBQ0gsQ0ExQ2tCOztFQTRDbkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJRSxxQkF2RG1CLFdBdURuQkEscUJBdkRtQixDQXVER0YsSUF2REgsRUF1RFM7SUFDeEIsSUFBTUksS0FBSyxHQUFHLEVBQWQ7SUFDQSxJQUFJQyxTQUFTLEdBQUcsQ0FBaEIsQ0FGd0IsQ0FJeEI7O0lBQ0EsSUFBTUMsMEJBQTBCLEdBQUcsS0FBS0MsbUJBQUwsQ0FBeUJQLElBQXpCLEVBQStCSSxLQUEvQixFQUFzQ0MsU0FBdEMsQ0FBbkM7O0lBQ0FBLFNBQVMsR0FBR0QsS0FBSyxDQUFDSSxNQUFsQixDQU53QixDQVF4Qjs7SUFDQSxJQUFNQyx1QkFBdUIsR0FBRyxLQUFLQyxtQkFBTCxDQUF5QkosMEJBQXpCLEVBQXFERixLQUFyRCxFQUE0REMsU0FBNUQsQ0FBaEMsQ0FUd0IsQ0FXeEI7OztJQUNBLElBQU1NLE9BQU8sR0FBRyxLQUFLUixrQkFBTCxDQUF3Qk0sdUJBQXhCLENBQWhCLENBWndCLENBY3hCOzs7SUFDQSxPQUFPRSxPQUFPLENBQUNDLE9BQVIsQ0FBZ0Isc0JBQWhCLEVBQXdDLFVBQUNDLEtBQUQsRUFBUUMsS0FBUixFQUFrQjtNQUM3RCxPQUFPVixLQUFLLENBQUNVLEtBQUQsQ0FBTCxJQUFnQixFQUF2QjtJQUNILENBRk0sQ0FBUDtFQUdILENBekVrQjs7RUEyRW5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSUMscUJBdEZtQixXQXNGbkJBLHFCQXRGbUIsR0FzRks7SUFDcEIsT0FBTyxzRkFBUDtFQUNILENBeEZrQjs7RUEwRm5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJUixtQkFuR21CLFdBbUduQkEsbUJBbkdtQixDQW1HQ1AsSUFuR0QsRUFtR09JLEtBbkdQLEVBbUdjWSxVQW5HZCxFQW1HMEI7SUFBQTs7SUFDekMsSUFBTUMsaUJBQWlCLEdBQUcsS0FBS0YscUJBQUwsRUFBMUI7O0lBQ0EsSUFBSVYsU0FBUyxHQUFHVyxVQUFoQjtJQUVBLE9BQU9oQixJQUFJLENBQUNZLE9BQUwsQ0FBYUssaUJBQWIsRUFBZ0MsVUFBQ0osS0FBRCxFQUFRSyxjQUFSLEVBQXdCQyxZQUF4QixFQUF5QztNQUM1RTtNQUNBLElBQU1DLGdCQUFnQixHQUFHLEtBQUksQ0FBQ0MsZ0JBQUwsQ0FBc0JILGNBQXRCLElBQ25CLEtBQUksQ0FBQ0ksa0JBQUwsQ0FBd0JILFlBQXhCLENBRG1CLEdBRW5CLElBRk47O01BR0EsSUFBSUMsZ0JBQWdCLEtBQUssSUFBekIsRUFBK0I7UUFDM0I7UUFDQWhCLEtBQUssQ0FBQ0MsU0FBRCxDQUFMLEdBQW1CLEtBQUksQ0FBQ0Ysa0JBQUwsQ0FBd0JVLEtBQXhCLENBQW5CO1FBQ0EsNkJBQXNCUixTQUFTLEVBQS9CO01BQ0gsQ0FUMkUsQ0FXNUU7OztNQUNBRCxLQUFLLENBQUNDLFNBQUQsQ0FBTCx3QkFBZ0NhLGNBQWhDLGdCQUFtREUsZ0JBQW5EO01BQ0EsNkJBQXNCZixTQUFTLEVBQS9CO0lBQ0gsQ0FkTSxDQUFQO0VBZUgsQ0F0SGtCOztFQXdIbkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0lLLG1CQWpJbUIsV0FpSW5CQSxtQkFqSW1CLENBaUlDVixJQWpJRCxFQWlJT0ksS0FqSVAsRUFpSWNZLFVBaklkLEVBaUkwQjtJQUFBOztJQUN6QztJQUNBLElBQU1PLGlCQUFpQixHQUFHLG1DQUExQjtJQUNBLElBQUlsQixTQUFTLEdBQUdXLFVBQWhCO0lBRUEsT0FBT2hCLElBQUksQ0FBQ1ksT0FBTCxDQUFhVyxpQkFBYixFQUFnQyxVQUFDVixLQUFELEVBQVFXLFNBQVIsRUFBc0I7TUFDekQ7TUFDQSxJQUFJLE1BQUksQ0FBQ0gsZ0JBQUwsQ0FBc0JHLFNBQXRCLENBQUosRUFBc0M7UUFDbENwQixLQUFLLENBQUNDLFNBQUQsQ0FBTCxHQUFtQlEsS0FBbkI7UUFDQSw2QkFBc0JSLFNBQVMsRUFBL0I7TUFDSCxDQUx3RCxDQU16RDtNQUNBOzs7TUFDQUQsS0FBSyxDQUFDQyxTQUFELENBQUwsR0FBbUIsTUFBSSxDQUFDRixrQkFBTCxDQUF3QlUsS0FBeEIsQ0FBbkI7TUFDQSw2QkFBc0JSLFNBQVMsRUFBL0I7SUFDSCxDQVZNLENBQVA7RUFXSCxDQWpKa0I7O0VBbUpuQjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJaUIsa0JBMUptQixXQTBKbkJBLGtCQTFKbUIsQ0EwSkFILFlBMUpBLEVBMEpjO0lBQzdCO0lBQ0EsSUFBTU0sZ0JBQWdCLEdBQUcsbUNBQXpCOztJQUNBLElBQU1DLE9BQU8sc0JBQU9QLFlBQVksQ0FBQ1EsUUFBYixDQUFzQkYsZ0JBQXRCLENBQVAsQ0FBYixDQUg2QixDQUs3Qjs7O0lBTDZCLDJDQU1UQyxPQU5TO0lBQUE7O0lBQUE7TUFNN0Isb0RBQTZCO1FBQUEsSUFBbEJiLEtBQWtCO1FBQ3pCLElBQU1XLFNBQVMsR0FBR1gsS0FBSyxDQUFDLENBQUQsQ0FBdkI7O1FBQ0EsSUFBSSxDQUFDLEtBQUtRLGdCQUFMLENBQXNCRyxTQUF0QixDQUFMLEVBQXVDO1VBQ25DLE9BQU8sSUFBUCxDQURtQyxDQUN0QjtRQUNoQjtNQUNKLENBWDRCLENBYTdCOztJQWI2QjtNQUFBO0lBQUE7TUFBQTtJQUFBOztJQWM3QixJQUFNSSxtQkFBbUIsR0FBR1QsWUFBWSxDQUFDUCxPQUFiLENBQXFCYSxnQkFBckIsRUFBdUMsRUFBdkMsRUFBMkNJLElBQTNDLEVBQTVCOztJQUNBLElBQUlELG1CQUFtQixLQUFLLEVBQTVCLEVBQWdDO01BQzVCLE9BQU8sSUFBUCxDQUQ0QixDQUNmO0lBQ2hCOztJQUVELE9BQU9ULFlBQVAsQ0FuQjZCLENBbUJSO0VBQ3hCLENBOUtrQjs7RUFnTG5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0lFLGdCQXZMbUIsV0F1TG5CQSxnQkF2TG1CLENBdUxGRyxTQXZMRSxFQXVMUztJQUN4QjtJQUNBLE9BQU8sc0JBQXNCTSxJQUF0QixDQUEyQk4sU0FBM0IsQ0FBUDtFQUNILENBMUxrQjs7RUE0TG5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0lyQixrQkF0TW1CLFdBc01uQkEsa0JBdE1tQixDQXNNQUgsSUF0TUEsRUFzTU07SUFDckIsT0FBTytCLENBQUMsQ0FBQyxPQUFELENBQUQsQ0FBVy9CLElBQVgsQ0FBZ0JBLElBQWhCLEVBQXNCZ0MsSUFBdEIsR0FDRnBCLE9BREUsQ0FDTSxJQUROLEVBQ1ksUUFEWixFQUVGQSxPQUZFLENBRU0sSUFGTixFQUVZLE9BRlosQ0FBUDtFQUdILENBMU1rQjs7RUE0TW5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0lxQixpQkF0Tm1CLFdBc05uQkEsaUJBdE5tQixDQXNORGpDLElBdE5DLEVBc05LO0lBQ3BCLElBQUksQ0FBQ0EsSUFBTCxFQUFXLE9BQU8sRUFBUDtJQUNYLE9BQU8sS0FBS0csa0JBQUwsQ0FBd0JILElBQXhCLENBQVA7RUFDSCxDQXpOa0I7O0VBMk5uQjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSWtDLG9CQXZPbUIsV0F1T25CQSxvQkF2T21CLENBdU9FQyxNQXZPRixFQXVPVTtJQUN6QixJQUFJQSxNQUFNLEtBQUssSUFBWCxJQUFtQixRQUFPQSxNQUFQLE1BQWtCLFFBQXpDLEVBQW1EO01BQy9DLE9BQU9BLE1BQVA7SUFDSDs7SUFDRCxJQUFNeEIsT0FBTyxHQUFHLEVBQWhCO0lBQ0F5QixNQUFNLENBQUNDLElBQVAsQ0FBWUYsTUFBWixFQUFvQkcsT0FBcEIsQ0FBNEIsVUFBQ0MsR0FBRCxFQUFTO01BQ2pDLElBQU1DLEtBQUssR0FBR0wsTUFBTSxDQUFDSSxHQUFELENBQXBCO01BQ0E1QixPQUFPLENBQUM0QixHQUFELENBQVAsR0FBZSxPQUFPQyxLQUFQLEtBQWlCLFFBQWpCLEdBQ1RBLEtBQUssQ0FBQzVCLE9BQU4sQ0FBYyxJQUFkLEVBQW9CLE9BQXBCLEVBQ0dBLE9BREgsQ0FDVyxJQURYLEVBQ2lCLE1BRGpCLEVBRUdBLE9BRkgsQ0FFVyxJQUZYLEVBRWlCLE1BRmpCLEVBR0dBLE9BSEgsQ0FHVyxJQUhYLEVBR2lCLFFBSGpCLEVBSUdBLE9BSkgsQ0FJVyxJQUpYLEVBSWlCLE9BSmpCLENBRFMsR0FNVDRCLEtBTk47SUFPSCxDQVREO0lBVUEsT0FBTzdCLE9BQVA7RUFDSCxDQXZQa0I7O0VBeVBuQjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJOEIsa0JBelFtQixXQXlRbkJBLGtCQXpRbUIsQ0F5UUF6QyxJQXpRQSxFQXlReUI7SUFBQSxJQUFuQjBDLFVBQW1CLHVFQUFOLElBQU07SUFDeEMsSUFBSSxDQUFDMUMsSUFBTCxFQUFXLE9BQU8sRUFBUCxDQUQ2QixDQUd4Qzs7SUFDQSxJQUFJLEtBQUsyQyx5QkFBTCxDQUErQjNDLElBQS9CLENBQUosRUFBMEM7TUFDdEMsT0FBTyxLQUFLRyxrQkFBTCxDQUF3QkgsSUFBeEIsQ0FBUDtJQUNIOztJQUVELElBQUkwQyxVQUFKLEVBQWdCO01BQ1o7TUFDQSxPQUFPLEtBQUtFLGlCQUFMLENBQXVCNUMsSUFBdkIsSUFDSCxLQUFLRCxVQUFMLENBQWdCQyxJQUFoQixFQUFzQixJQUF0QixDQURHLEdBRUgsS0FBS0csa0JBQUwsQ0FBd0JILElBQXhCLENBRko7SUFHSCxDQUxELE1BS087TUFDSDtNQUNBLE9BQU8sS0FBS0QsVUFBTCxDQUFnQkMsSUFBaEIsRUFBc0IsSUFBdEIsQ0FBUDtJQUNIO0VBQ0osQ0ExUmtCOztFQTRSbkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtFQUNJNkMsbUJBalNtQixXQWlTbkJBLG1CQWpTbUIsQ0FpU0M3QyxJQWpTRCxFQWlTTztJQUN0QixPQUFPLEtBQUt5QyxrQkFBTCxDQUF3QnpDLElBQXhCLEVBQThCLElBQTlCLENBQVA7RUFDSCxDQW5Ta0I7O0VBcVNuQjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJOEMsNkJBOVRtQixXQThUbkJBLDZCQTlUbUIsQ0E4VFc5QyxJQTlUWCxFQThUaUI7SUFDaEMsT0FBTyxLQUFLK0MsaUJBQUwsQ0FBdUIvQyxJQUF2QixFQUE2QixLQUFLZ0Qsa0JBQUwsRUFBN0IsQ0FBUDtFQUNILENBaFVrQjs7RUFrVW5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSUMsdUJBMVVtQixXQTBVbkJBLHVCQTFVbUIsQ0EwVUtqRCxJQTFVTCxFQTBVVztJQUMxQixPQUFPLEtBQUsrQyxpQkFBTCxDQUNIL0MsSUFERyxFQUVILElBQUlrRCxNQUFKLFdBQWMsS0FBS0Ysa0JBQUwsR0FBMEJHLE1BQXhDLGdFQUF5RyxJQUF6RyxDQUZHLENBQVA7RUFJSCxDQS9Va0I7O0VBaVZuQjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSUgsa0JBdlZtQixXQXVWbkJBLGtCQXZWbUIsR0F1VkU7SUFDakIsT0FBTyxrREFBUDtFQUNILENBelZrQjs7RUEyVm5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0lELGlCQXJXbUIsV0FxV25CQSxpQkFyV21CLENBcVdEL0MsSUFyV0MsRUFxV0tvRCxXQXJXTCxFQXFXa0I7SUFBQTs7SUFDakMsSUFBSSxDQUFDcEQsSUFBTCxFQUFXLE9BQU8sRUFBUDtJQUVYLElBQU1tRCxNQUFNLEdBQUdFLE1BQU0sQ0FBQ3JELElBQUQsQ0FBckI7O0lBQ0EsSUFBTXNELE1BQU0sR0FBRyxTQUFUQSxNQUFTLENBQUFDLElBQUk7TUFBQSxPQUFJLE1BQUksQ0FBQ3BELGtCQUFMLENBQXdCb0QsSUFBeEIsRUFDbEIzQyxPQURrQixDQUNWLHVDQURVLEVBQytCLE1BRC9CLENBQUo7SUFBQSxDQUFuQjs7SUFFQSxJQUFJNEMsTUFBTSxHQUFHLEVBQWI7SUFDQSxJQUFJQyxRQUFRLEdBQUcsQ0FBZjtJQUNBTixNQUFNLENBQUN2QyxPQUFQLENBQWV3QyxXQUFmLEVBQTRCLFVBQUNNLEdBQUQsRUFBa0I7TUFBQSxrQ0FBVEMsSUFBUztRQUFUQSxJQUFTO01BQUE7O01BQzFDLElBQU1DLE1BQU0sR0FBR0QsSUFBSSxDQUFDRSxJQUFMLENBQVUsVUFBQUMsR0FBRztRQUFBLE9BQUksT0FBT0EsR0FBUCxLQUFlLFFBQW5CO01BQUEsQ0FBYixDQUFmO01BQ0FOLE1BQU0sSUFBSUYsTUFBTSxDQUFDSCxNQUFNLENBQUNZLEtBQVAsQ0FBYU4sUUFBYixFQUF1QkcsTUFBdkIsQ0FBRCxDQUFOLEdBQXlDRixHQUFuRDtNQUNBRCxRQUFRLEdBQUdHLE1BQU0sR0FBR0YsR0FBRyxDQUFDbEQsTUFBeEI7TUFDQSxPQUFPa0QsR0FBUDtJQUNILENBTEQ7SUFNQSxPQUFPRixNQUFNLEdBQUdGLE1BQU0sQ0FBQ0gsTUFBTSxDQUFDWSxLQUFQLENBQWFOLFFBQWIsQ0FBRCxDQUF0QjtFQUNILENBcFhrQjs7RUFzWG5CO0FBQ0o7QUFDQTtBQUNBO0VBQ0lPLDRCQTFYbUIsV0EwWG5CQSw0QkExWG1CLENBMFhVaEUsSUExWFYsRUEwWGdCO0lBQy9CLE9BQU8sS0FBSzhDLDZCQUFMLENBQW1DOUMsSUFBbkMsQ0FBUDtFQUNILENBNVhrQjs7RUE4WG5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSWlFLGdCQXRZbUIsV0FzWW5CQSxnQkF0WW1CLENBc1lGekIsS0F0WUUsRUFzWUt4QyxJQXRZTCxFQXNZOEI7SUFBQSxJQUFuQjBDLFVBQW1CLHVFQUFOLElBQU07SUFDN0MsSUFBTXdCLFNBQVMsR0FBRyxLQUFLakMsaUJBQUwsQ0FBdUJPLEtBQXZCLENBQWxCO0lBQ0EsSUFBTTJCLFFBQVEsR0FBRyxLQUFLMUIsa0JBQUwsQ0FBd0J6QyxJQUF4QixFQUE4QjBDLFVBQTlCLENBQWpCO0lBQ0EsaUNBQXlCd0IsU0FBekIsZ0JBQXVDQyxRQUF2QztFQUNILENBMVlrQjs7RUE0WW5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0lDLGNBblptQixXQW1abkJBLGNBblptQixDQW1aSkMsT0FuWkksRUFtWktDLE9BblpMLEVBbVppQztJQUFBLElBQW5CNUIsVUFBbUIsdUVBQU4sSUFBTTtJQUNoRCxJQUFNNkIsUUFBUSxHQUFHeEMsQ0FBQyxDQUFDc0MsT0FBRCxDQUFsQjtJQUNBLElBQU1HLFdBQVcsR0FBRyxLQUFLL0Isa0JBQUwsQ0FBd0I2QixPQUF4QixFQUFpQzVCLFVBQWpDLENBQXBCO0lBQ0E2QixRQUFRLENBQUN2QyxJQUFULENBQWN3QyxXQUFkO0VBQ0gsQ0F2WmtCOztFQXlabkI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7RUFDSTdCLHlCQW5hbUIsV0FtYW5CQSx5QkFuYW1CLENBbWFPM0MsSUFuYVAsRUFtYWE7SUFDNUIsSUFBSSxDQUFDQSxJQUFMLEVBQVcsT0FBTyxLQUFQO0lBRVgsSUFBTXlFLGlCQUFpQixHQUFHLENBQ3RCLDZCQURzQixFQUV0Qiw2QkFGc0IsRUFHdEIsNkJBSHNCLEVBSXRCLG1CQUpzQixFQUt0Qix5QkFMc0IsRUFNdEIsZUFOc0IsRUFPdEIsbUJBUHNCLEVBUXRCLGFBUnNCLEVBUVA7SUFDZixvQkFUc0IsRUFVdEIsbUJBVnNCLEVBV3RCLDJCQVhzQixFQVl0QixrQkFac0IsRUFhdEIsa0JBYnNCLEVBY3RCLG1CQWRzQixFQWNEO0lBQ3JCLDBCQWZzQixFQWdCdEIsMEJBaEJzQixFQWdCTTtJQUM1QiwyQkFqQnNCLENBaUJPO0lBakJQLENBQTFCO0lBb0JBLE9BQU9BLGlCQUFpQixDQUFDQyxJQUFsQixDQUF1QixVQUFBQyxPQUFPO01BQUEsT0FBSUEsT0FBTyxDQUFDN0MsSUFBUixDQUFhOUIsSUFBYixDQUFKO0lBQUEsQ0FBOUIsQ0FBUDtFQUNILENBM2JrQjs7RUE2Ym5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0k0QyxpQkFoZG1CLFdBZ2RuQkEsaUJBaGRtQixDQWdkRDVDLElBaGRDLEVBZ2RLO0lBQ3BCLElBQUksQ0FBQ0EsSUFBTCxFQUFXLE9BQU8sSUFBUCxDQURTLENBR3BCOztJQUNBLElBQUksS0FBSzJDLHlCQUFMLENBQStCM0MsSUFBL0IsQ0FBSixFQUEwQztNQUN0QyxPQUFPLEtBQVA7SUFDSCxDQU5tQixDQVFwQjs7O0lBQ0EsSUFBTTRFLFFBQVEsR0FBRyxLQUFLQyxnQkFBTCxDQUFzQjdFLElBQXRCLENBQWpCLENBVG9CLENBV3BCO0lBQ0E7OztJQUNBLElBQU04RSxhQUFhLEdBQUcsV0FBV2hELElBQVgsQ0FBZ0I4QyxRQUFoQixDQUF0QjtJQUVBLE9BQU8sQ0FBQ0UsYUFBUjtFQUNILENBaGVrQjs7RUFrZW5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0lELGdCQXplbUIsV0F5ZW5CQSxnQkF6ZW1CLENBeWVGN0UsSUF6ZUUsRUF5ZUk7SUFBQTs7SUFDbkI7SUFDQSxJQUFJK0UsU0FBUyxHQUFHL0UsSUFBSSxDQUFDWSxPQUFMLENBQWEsS0FBS0cscUJBQUwsRUFBYixFQUEyQyxVQUFDRixLQUFELEVBQVFLLGNBQVIsRUFBd0JDLFlBQXhCLEVBQXlDO01BQ2hHLElBQUksTUFBSSxDQUFDRSxnQkFBTCxDQUFzQkgsY0FBdEIsS0FBeUMsTUFBSSxDQUFDSSxrQkFBTCxDQUF3QkgsWUFBeEIsTUFBMEMsSUFBdkYsRUFBNkY7UUFDekYsT0FBTyxFQUFQLENBRHlGLENBQzlFO01BQ2Q7O01BQ0QsT0FBT04sS0FBUCxDQUpnRyxDQUlsRjtJQUNqQixDQUxlLENBQWhCLENBRm1CLENBU25COztJQUNBa0UsU0FBUyxHQUFHQSxTQUFTLENBQUNuRSxPQUFWLENBQWtCLG1DQUFsQixFQUF1RCxVQUFDQyxLQUFELEVBQVFXLFNBQVIsRUFBc0I7TUFDckYsSUFBSSxNQUFJLENBQUNILGdCQUFMLENBQXNCRyxTQUF0QixDQUFKLEVBQXNDO1FBQ2xDLE9BQU8sRUFBUCxDQURrQyxDQUN2QjtNQUNkOztNQUNELE9BQU9YLEtBQVAsQ0FKcUYsQ0FJdkU7SUFDakIsQ0FMVyxDQUFaO0lBT0EsT0FBT2tFLFNBQVA7RUFDSCxDQTNma0I7O0VBNmZuQjtBQUNKO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtFQUNJQyxrQkF2Z0JtQixXQXVnQm5CQSxrQkF2Z0JtQixDQXVnQkFoRixJQXZnQkEsRUF1Z0JNO0lBQUE7O0lBQ3JCLElBQUksQ0FBQ0EsSUFBTCxFQUFXLE9BQU87TUFDZGlGLGVBQWUsRUFBRSxDQURIO01BRWRDLGVBQWUsRUFBRSxDQUZIO01BR2RULGlCQUFpQixFQUFFLENBSEw7TUFJZDdCLGlCQUFpQixFQUFFLElBSkw7TUFLZHVDLFdBQVcsRUFBRTtJQUxDLENBQVAsQ0FEVSxDQVNyQjs7SUFDQSxJQUFNNUQsaUJBQWlCLEdBQUcsbUNBQTFCOztJQUNBLElBQU02RCxhQUFhLHNCQUFPcEYsSUFBSSxDQUFDMkIsUUFBTCxDQUFjSixpQkFBZCxDQUFQLENBQW5COztJQUNBLElBQU0wRCxlQUFlLEdBQUdHLGFBQWEsQ0FBQ0MsTUFBZCxDQUFxQixVQUFBeEUsS0FBSyxFQUFJO01BQ2xELElBQU1XLFNBQVMsR0FBR1gsS0FBSyxDQUFDLENBQUQsQ0FBdkI7TUFDQSxPQUFPLE1BQUksQ0FBQ1EsZ0JBQUwsQ0FBc0JHLFNBQXRCLENBQVA7SUFDSCxDQUh1QixFQUdyQmhCLE1BSEgsQ0FacUIsQ0FpQnJCOztJQUNBLElBQU04RSxhQUFhLHNCQUFPdEYsSUFBSSxDQUFDMkIsUUFBTCxDQUFjLEtBQUtaLHFCQUFMLEVBQWQsQ0FBUCxDQUFuQjs7SUFDQSxJQUFNbUUsZUFBZSxHQUFHSSxhQUFhLENBQUNELE1BQWQsQ0FBcUIsVUFBQXhFLEtBQUssRUFBSTtNQUNsRCxJQUFNSyxjQUFjLEdBQUdMLEtBQUssQ0FBQyxDQUFELENBQTVCO01BQ0EsSUFBTU0sWUFBWSxHQUFHTixLQUFLLENBQUMsQ0FBRCxDQUExQjtNQUNBLE9BQU8sTUFBSSxDQUFDUSxnQkFBTCxDQUFzQkgsY0FBdEIsS0FBeUMsTUFBSSxDQUFDSSxrQkFBTCxDQUF3QkgsWUFBeEIsTUFBMEMsSUFBMUY7SUFDSCxDQUp1QixFQUlyQlgsTUFKSDtJQU1BLElBQU1pRSxpQkFBaUIsR0FBRyxLQUFLOUIseUJBQUwsQ0FBK0IzQyxJQUEvQixJQUF1QyxDQUF2QyxHQUEyQyxDQUFyRTtJQUNBLElBQU00QyxpQkFBaUIsR0FBRyxLQUFLQSxpQkFBTCxDQUF1QjVDLElBQXZCLENBQTFCO0lBRUEsT0FBTztNQUNIaUYsZUFBZSxFQUFmQSxlQURHO01BRUhDLGVBQWUsRUFBZkEsZUFGRztNQUdIVCxpQkFBaUIsRUFBakJBLGlCQUhHO01BSUg3QixpQkFBaUIsRUFBakJBLGlCQUpHO01BS0h1QyxXQUFXLEVBQUVuRixJQUFJLENBQUNRO0lBTGYsQ0FBUDtFQU9ILENBMWlCa0I7O0VBNGlCbkI7QUFDSjtBQUNBO0VBQ0krRSxLQUFLLEVBQUUsS0EvaUJZOztFQWlqQm5CO0FBQ0o7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0VBQ0lDLFNBeGpCbUIsV0F3akJuQkEsU0F4akJtQixDQXdqQlRDLE9BeGpCUyxFQXdqQmE7SUFBQSxJQUFiQyxJQUFhLHVFQUFOLElBQU07O0lBQzVCLElBQUksS0FBS0gsS0FBTCxJQUFjSSxPQUFkLElBQXlCQSxPQUFPLENBQUNDLEdBQXJDLEVBQTBDO01BQ3RDRCxPQUFPLENBQUNDLEdBQVIsMkJBQStCSCxPQUEvQixHQUEwQ0MsSUFBSSxJQUFJLEVBQWxEO0lBQ0g7RUFDSjtBQTVqQmtCLENBQXZCO0FBK2pCQTtBQUNBO0FBQ0E7QUFDQTs7QUFDQTlGLE1BQU0sQ0FBQ2lHLGNBQVAsR0FBd0IsVUFBUzdGLElBQVQsRUFBbUM7RUFBQSxJQUFwQkMsVUFBb0IsdUVBQVAsS0FBTztFQUN2RDBGLE9BQU8sQ0FBQ0csSUFBUixDQUFhLHFGQUFiO0VBQ0EsT0FBT2xHLE1BQU0sQ0FBQ0MsYUFBUCxDQUFxQkUsVUFBckIsQ0FBZ0NDLElBQWhDLEVBQXNDQyxVQUF0QyxDQUFQO0FBQ0gsQ0FIRCxDLENBS0E7OztBQUNBLElBQUksT0FBTzhGLGVBQVAsS0FBMkIsV0FBM0IsSUFBMENBLGVBQTlDLEVBQStEO0VBQzNEbkcsTUFBTSxDQUFDQyxhQUFQLENBQXFCMEYsS0FBckIsR0FBNkIsSUFBN0I7QUFDSCxDLENBRUQ7OztBQUNBM0YsTUFBTSxDQUFDQyxhQUFQLENBQXFCMkYsU0FBckIsQ0FBK0IsMkJBQS9CLEVBQTREO0VBQ3hEMUYsT0FBTyxFQUFFRixNQUFNLENBQUNDLGFBQVAsQ0FBcUJDLE9BRDBCO0VBRXhEeUYsS0FBSyxFQUFFM0YsTUFBTSxDQUFDQyxhQUFQLENBQXFCMEY7QUFGNEIsQ0FBNUQiLCJpZ25vcmVMaXN0IjpbXX0=