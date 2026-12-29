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

/* global globalRootUrl, sessionStorage, PbxApi, globalTranslate, SecurityUtils, PbxApiClient, Config, ExtensionsAPI */

/**
 * ExtensionsAPI - REST API v3 client for extensions management
 *
 * Provides a clean interface for extensions operations using the new RESTful API.
 * Extensions serve as read-only aggregator of numbers from various sources:
 * - Employees (internal and mobile numbers)
 * - IVR Menus, Call Queues, Conference Rooms
 * - Dial Plan Applications, System extensions
 *
 * @class ExtensionsAPI
 */
const ExtensionsAPI = new PbxApiClient({
    endpoint: '/pbxcore/api/v3/extensions',
    customMethods: {
        getForSelect: ':getForSelect',
        available: ':available',
        getPhonesRepresent: ':getPhonesRepresent',
        getPhoneRepresent: ':getPhoneRepresent'
    }
});

// Add method aliases and utility functions to ExtensionsAPI
Object.assign(ExtensionsAPI, {
    // Debounce timeout storage for different CSS classes
    debounceTimeouts: {},

    /**
     * Check if CDR caller name is a meaningful name (not just digits)
     * @param {string} cdrName - The caller name from CDR
     * @param {string} number - The phone number being displayed
     * @returns {boolean} True if the name is meaningful and should be displayed
     */
    isUsableCdrName(cdrName, number) {
        return cdrName
            && cdrName.length > 0
            && cdrName !== number
            && !/^\d+$/.test(cdrName);
    },

    /**
     * Build HTML representation with CDR caller name and muted number
     * @param {string} cdrName - The caller name from CDR (will be HTML-escaped)
     * @param {string} number - The phone number
     * @returns {string} Safe HTML string
     */
    buildCdrNameHtml(cdrName, number) {
        const safeName = SecurityUtils.escapeHtml(cdrName);
        const safeNumber = SecurityUtils.escapeHtml(number);
        // title carries the full name so it stays readable when the CSS ellipsis truncates it
        return `<span class="cdr-caller-name" title="${safeName}">${safeName}</span> <span class="cdr-number">${safeNumber}</span>`;
    },

    /**
     * sessionStorage key prefix for phone representations. The cache holds API answers only;
     * the prefix also leaves behind entries older builds wrote under the bare number (a CDR
     * name pinned to the number, or the bare number over an employee's representation).
     */
    REPRESENT_CACHE_PREFIX: 'phoneRepresent:v3:',

    /**
     * Read a cached API representation of a number.
     * @param {string} number - The phone number
     * @returns {string|null} The cached representation, or null when absent or unreadable
     */
    getCachedRepresent(number) {
        try {
            return sessionStorage.getItem(ExtensionsAPI.REPRESENT_CACHE_PREFIX + number);
        } catch (e) {
            return null;
        }
    },

    /**
     * Cache an API representation of a number.
     * @param {string} number - The phone number
     * @param {string|string[]} represent - The API answer (a string or an array of strings)
     * @returns {string} The normalized representation
     */
    setCachedRepresent(number, represent) {
        const normalized = Array.isArray(represent) ? (represent[0] || number) : (represent || number);
        try {
            sessionStorage.setItem(ExtensionsAPI.REPRESENT_CACHE_PREFIX + number, normalized);
        } catch (e) {
            // Storage unavailable or full: rendering does not depend on the cache
        }
        return normalized;
    },

    /**
     * Drop every cached representation, e.g. after an extension was deleted or changed: the API
     * answer outranks the CDR name, so a stale entry would be shown on every row of that number.
     */
    clearRepresentCache() {
        try {
            const staleKeys = [];
            for (let i = 0; i < sessionStorage.length; i += 1) {
                const key = sessionStorage.key(i);
                if (key !== null && key.indexOf(ExtensionsAPI.REPRESENT_CACHE_PREFIX) === 0) {
                    staleKeys.push(key);
                }
            }
            $.each(staleKeys, (index, key) => sessionStorage.removeItem(key));
        } catch (e) {
            // Storage unavailable: nothing cached, nothing to drop
        }
    },

    /**
     * Render a number with its representation. The API answer wins; the row's CDR name is shown
     * only when the API knows nothing but the number itself (external or unknown numbers).
     * The CDR-enriched HTML goes to the DOM only: it belongs to this row, not to the number.
     * @param {HTMLElement} el - The element showing the number
     * @param {string|null} represent - The API representation, or null when the API returned none
     * @param {string} number - The phone number
     */
    renderRepresent(el, represent, number) {
        if (represent && represent !== number) {
            $(el).html(SecurityUtils.sanitizeObjectRepresentations(represent));
            return;
        }
        const cdrName = $(el).attr('data-cdr-name');
        if (ExtensionsAPI.isUsableCdrName(cdrName, number)) {
            $(el).html(ExtensionsAPI.buildCdrNameHtml(cdrName, number));
        }
    },

    /**
     * Get extensions for select dropdown (alias for getForSelect custom method)
     * @param {string} type - Type of extensions ('all', 'internal', 'phones', 'routing')
     * @param {function} callback - Callback function
     */
    getForSelect(type = 'routing', callback) {
        // Support old signature where callback is the first parameter
        if (typeof type === 'function') {
            callback = type;
            type = 'routing';
        }

        return this.callCustomMethod('getForSelect', { type }, callback);
    },

    /**
     * Check if extension number is available
     * @param {string} number - Extension number to check
     * @param {function} callback - Callback function
     */
    available(number, callback) {
        return this.callCustomMethod('available', { number }, callback, 'POST');
    },

    /**
     * Get phone representations for multiple numbers
     * @param {array} numbers - Array of numbers
     * @param {function} callback - Callback function
     */
    getPhonesRepresent(numbers, callback) {
        return this.callCustomMethod('getPhonesRepresent', { numbers }, callback, 'POST');
    },

    /**
     * Get phone representation for single number
     * @param {string} number - Phone number
     * @param {function} callback - Callback function
     */
    getPhoneRepresent(number, callback) {
        return this.callCustomMethod('getPhoneRepresent', { number }, callback, 'POST');
    },

    /**
     * Formats the dropdown results by adding necessary data.
     *
     * @param {Object} response - Response from the server.
     * @param {Boolean} addEmpty - A flag to decide if an empty object needs to be added to the result.
     * @return {Object} formattedResponse - The formatted response.
     */
    formatDropdownResults(response, addEmpty) {
        const formattedResponse = {
            success: false,
            results: [],
        };
        if (addEmpty) {
            formattedResponse.results.push({
                name: '-',
                value: -1,
                type: '',
                typeLocalized: '',
            });
        }

        if (response) {
            formattedResponse.success = true;
            $.each(response.data, (index, item) => {
                formattedResponse.results.push({
                    // Safely process name field - allow only specific icon patterns
                    name: SecurityUtils.sanitizeObjectRepresentations(item.name),
                    value: item.value,
                    type: item.type,
                    typeLocalized: item.typeLocalized,
                });
            });
        }

        return formattedResponse;
    },

    /**
     * Get dropdown settings for extensions (universal method)
     * This method is designed to work with SemanticUIDropdownComponent
     *
     * @param {function|object} onChangeCallback - Callback when selection changes OR options object
     * @param {object} options - Additional options (when first param is callback)
     * @return {object} Settings object for SemanticUIDropdownComponent
     */
    getDropdownSettings: function(onChangeCallback, options) {
        // Handle different parameter combinations
        let callback = onChangeCallback;
        let settings = options || {};

        // If first parameter is an object, treat it as options
        if (typeof onChangeCallback === 'object' && onChangeCallback !== null) {
            settings = onChangeCallback;
            callback = settings.onChange;
        }

        // Extract settings with defaults
        const type = settings.type || 'routing';
        const addEmpty = settings.addEmpty !== undefined ? settings.addEmpty : false;
        const excludeExtensions = settings.excludeExtensions || [];
        const clearOnEmpty = settings.clearOnEmpty !== undefined ? settings.clearOnEmpty : true;

        return {
            apiSettings: {
                url: ExtensionsAPI.endpoints.getForSelect + '?type={type}',
                urlData: {
                    type: type
                },
                cache: false,
                onResponse: function(response) {
                    const formattedResponse = ExtensionsAPI.formatDropdownResults(response, addEmpty);

                    // Filter out excluded extensions if specified
                    if (excludeExtensions.length > 0 && formattedResponse.results) {
                        formattedResponse.results = formattedResponse.results.filter(item => {
                            return !excludeExtensions.includes(item.value);
                        });
                    }

                    return formattedResponse;
                }
            },
            ignoreCase: true,
            fullTextSearch: true,
            filterRemoteData: true,
            saveRemoteData: false,
            forceSelection: false,
            hideDividers: 'empty',
            onChange: function(value, text, $choice) {
                // Handle empty value (-1) if clearOnEmpty is enabled
                if (clearOnEmpty && parseInt(value, 10) === -1) {
                    $(this).dropdown('clear');
                }

                // Call the provided callback if it exists
                if (typeof callback === 'function') {
                    callback(value, text, $choice);
                }
            },
            templates: {
                menu: ExtensionsAPI.customDropdownMenu,
            }
        };
    },

    /**
     * Constructs dropdown settings for extensions with an empty field.
     * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
     * @returns {Object} The dropdown settings.
     */
    getDropdownSettingsWithEmpty(cbOnChange = null) {
        return ExtensionsAPI.getDropdownSettings({
            onChange: cbOnChange,
            type: 'all',
            addEmpty: true,
            clearOnEmpty: true
        });
    },

    /**
     * Constructs dropdown settings for extensions without an empty field.
     * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
     * @returns {Object} The dropdown settings.
     */
    getDropdownSettingsWithoutEmpty(cbOnChange = null) {
        return ExtensionsAPI.getDropdownSettings({
            onChange: cbOnChange,
            type: 'all',
            addEmpty: false,
            clearOnEmpty: false
        });
    },

    /**
     * Constructs dropdown settings for routing extensions.
     * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
     * @returns {Object} The dropdown settings.
     */
    getDropdownSettingsForRouting(cbOnChange = null) {
        return ExtensionsAPI.getDropdownSettings({
            onChange: cbOnChange,
            type: 'routing',
            addEmpty: false,
            clearOnEmpty: false
        });
    },

    /**
     * Constructs dropdown settings for routing extensions with exclusion support.
     * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
     * @param {string[]} excludeExtensions - Array of extension values to exclude from dropdown.
     * @returns {Object} The dropdown settings.
     */
    getDropdownSettingsForRoutingWithExclusion(cbOnChange = null, excludeExtensions = []) {
        return ExtensionsAPI.getDropdownSettings({
            onChange: cbOnChange,
            type: 'routing',
            addEmpty: false,
            clearOnEmpty: false,
            excludeExtensions: excludeExtensions
        });
    },

    /**
     * Constructs dropdown settings for internal extensions without an empty field.
     * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
     * @returns {Object} The dropdown settings.
     */
    getDropdownSettingsOnlyInternalWithoutEmpty(cbOnChange = null) {
        return ExtensionsAPI.getDropdownSettings({
            onChange: cbOnChange,
            type: 'internal',
            addEmpty: false,
            clearOnEmpty: false
        });
    },

    /**
     * Constructs dropdown settings for internal extensions with an empty field.
     * @param {Function} cbOnChange - The function to call when the dropdown selection changes.
     * @returns {Object} The dropdown settings.
     */
    getDropdownSettingsOnlyInternalWithEmpty(cbOnChange = null) {
        return ExtensionsAPI.getDropdownSettings({
            onChange: cbOnChange,
            type: 'internal',
            addEmpty: true,
            clearOnEmpty: true
        });
    },

    /**
     * Checks if the new extension number is available.
     * @param {string} oldNumber - The original extension number.
     * @param {string} newNumber - The new extension number to check.
     * @param {string} cssClassName - The CSS class name for the input element.
     * @param {string} userId - The ID of the user associated with the extension.
     */
    checkAvailability(oldNumber, newNumber, cssClassName = 'extension', userId = '') {
        if (oldNumber === newNumber || newNumber.length === 0) {
            $(`.ui.input.${cssClassName}`).parent().removeClass('error');
            $(`#${cssClassName}-error`).addClass('hidden');
            return;
        }

        // Clear existing timeout for this CSS class
        if (this.debounceTimeouts[cssClassName]) {
            clearTimeout(this.debounceTimeouts[cssClassName]);
        }

        // Set new timeout with 500ms debounce
        this.debounceTimeouts[cssClassName] = setTimeout(() => {
            // Use v3 API through ExtensionsAPI
            ExtensionsAPI.available(newNumber, (response) => {
                $(`.ui.input.${cssClassName}`).removeClass('loading');

                if (response && response.result === true && response.data) {
                    if (response.data['available'] === true) {
                        $(`.ui.input.${cssClassName}`).parent().removeClass('error');
                        $(`#${cssClassName}-error`).addClass('hidden');
                    } else if (userId.length > 0 && parseInt(response.data['userId']) === parseInt(userId)) {
                        $(`.ui.input.${cssClassName}`).parent().removeClass('error');
                        $(`#${cssClassName}-error`).addClass('hidden');
                    } else {
                        $(`.ui.input.${cssClassName}`).parent().addClass('error');
                        let message = `${globalTranslate.ex_ThisNumberIsNotFree}:&nbsp`;
                        if (globalTranslate[response.data['represent']] !== undefined) {
                            message = globalTranslate[response.data['represent']];
                        } else {
                            message += SecurityUtils.sanitizeObjectRepresentations(response.data['represent']);
                        }
                        $(`#${cssClassName}-error`).removeClass('hidden').html(message);
                    }
                } else {
                    // Handle error response
                    $(`.ui.input.${cssClassName}`).parent().addClass('error');
                    $(`#${cssClassName}-error`).removeClass('hidden').html(globalTranslate.ex_ThisNumberIsNotFree);
                }
            });

            // Show loading state
            $(`.ui.input.${cssClassName}`).addClass('loading');
        }, 500); // 500ms debounce delay
    },

    /**
     * Gets phone extensions.
     * @param {Function} callBack - The function to call when the phone extensions have been retrieved.
     */
    getPhoneExtensions(callBack) {
        ExtensionsAPI.getForSelect('phones', (response) => {
            if (response && response.result === true) {
                const formattedResponse = ExtensionsAPI.formatDropdownResults(response, false);
                callBack(formattedResponse);
            } else {
                callBack({ success: false, results: [] });
            }
        });
    },

    /**
     * Gets extensions for select dropdown.
     * This method is used by out-of-work-time forms and other modules.
     * @param {Function} callBack - The function to call when the extensions have been retrieved.
     * @param {string} type - The type of extensions to retrieve (all, internal, phones, routing). Default: 'routing'
     */
    getForSelectCallback(callBack, type = 'routing') {
        ExtensionsAPI.getForSelect(type, (response) => {
            if (response && response.result === true) {
                const formattedResponse = ExtensionsAPI.formatDropdownResults(response, false);
                callBack(formattedResponse.results);
            } else {
                callBack([]);
            }
        });
    },

    /**
     * Creates an HTML string for a custom dropdown menu.
     * @param {Object} response - The response containing dropdown menu options.
     * @param {Object} fields - The fields in the response to use for the menu options.
     * @returns {string} The HTML string for the custom dropdown menu.
     */
    customDropdownMenu(response, fields) {
        const values = response[fields.values] || {};
        let html = '';
        let oldType = '';
        $.each(values, (index, option) => {
            if (option.type !== oldType) {
                oldType = option.type;
                html += '<div class="divider"></div>';
                html += '	<div class="header">';
                html += '	<i class="tags icon"></i>';
                html += option.typeLocalized;
                html += '</div>';
            }
            const maybeText = (option[fields.text]) ? `data-text="${SecurityUtils.escapeHtml(option[fields.text])}"` : '';
            const maybeDisabled = (option[fields.disabled]) ? 'disabled ' : '';
            html += `<div class="${maybeDisabled}item" data-value="${option[fields.value]}"${maybeText}>`;
            html += option[fields.name];
            html += '</div>';
        });
        return html;
    },

    /**
     * Update phone representations for HTML elements with a specific class.
     *
     * @param {string} htmlClass - The HTML class to identify elements for update.
     */
    updatePhonesRepresent(htmlClass) {
        const $preprocessedObjects = $(`.${htmlClass}`);
        // Check if there are elements to process
        if ($preprocessedObjects.length === 0) {
            return;
        }

        const numbers = [];

        // Iterate through each element and update representations if available
        $preprocessedObjects.each((index, el) => {
            const number = $(el).text();
            const represent = ExtensionsAPI.getCachedRepresent(number);
            if (represent) {
                ExtensionsAPI.renderRepresent(el, represent, number);
                $(el).removeClass(htmlClass);
            } else if (numbers.indexOf(number) === -1) {
                numbers.push(number);
            }
        });

        // Check if there are numbers to fetch representations for
        if (numbers.length === 0) {
            return;
        }

        // Fetch phone representations using v3 API
        ExtensionsAPI.getPhonesRepresent(numbers, (response) => {
            ExtensionsAPI.cbAfterGetPhonesRepresent(response, htmlClass, numbers);
        });
    },

    /**
     * Callback function executed after fetching phone representations.
     *
     * @param {Object} response - The response object from the API call.
     * @param {string} htmlClass - The HTML class for element identification.
     * @param {string[]} requestedNumbers - Numbers this response was requested for.
     */
    cbAfterGetPhonesRepresent(response, htmlClass, requestedNumbers) {
        if (response === undefined || response.result !== true || !response.data) {
            // The cells keep their class, the next updatePhonesRepresent() call requests them again
            return;
        }

        $(`.${htmlClass}`).each((index, el) => {
            const number = $(el).text();
            // The table may have been redrawn while the request was in flight. A cell carrying a
            // number this response does not have belongs to a later request, still in flight:
            // handling it here would drop its class without a representation to show or to cache.
            if (requestedNumbers.indexOf(number) === -1) {
                return;
            }
            const apiResult = response.data[number];
            // Number not in the API response at all: only the CDR name can help (nothing cached)
            const represent = (apiResult !== undefined && apiResult !== null)
                ? ExtensionsAPI.setCachedRepresent(number, apiResult.represent)
                : null;
            ExtensionsAPI.renderRepresent(el, represent, number);
            $(el).removeClass(htmlClass);
        });
    },

    /**
     * Update the representation of a phone number.
     *
     * @param {string} number - The phone number to update.
     */
    updatePhoneRepresent(number) {
        const numbers = [];
        numbers.push(number);
        ExtensionsAPI.getPhonesRepresent(numbers, (response) => {
            // Check if the response is valid and contains the required data
            if (response !== undefined
                && response.result === true
                && response.data[number] !== undefined) {
                ExtensionsAPI.setCachedRepresent(number, response.data[number].represent);
            }
        });
    },

    /**
     * Callback method called when extension data changes
     * This method is called from various parts of the system to notify about changes
     */
    cbOnDataChanged() {
        ExtensionsAPI.clearRepresentCache();
        if (typeof ExtensionSelector !== 'undefined' && ExtensionSelector.refreshAll) {
            ExtensionSelector.refreshAll();
        }
    }
});

/**
 * Backward compatibility alias
 * @deprecated Use ExtensionsAPI directly
 */
const Extensions = ExtensionsAPI;

// Add specific alias for the old getForSelect method signature
Extensions.getForSelect = ExtensionsAPI.getForSelectCallback;