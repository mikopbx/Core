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

/* global globalRootUrl,globalTranslate, Form, SysinfoAPI, NetworkAPI, UserMessage, DynamicDropdownBuilder */

/**
 * Object for managing network settings
 *
 * @module networks
 */
const networks = {
    /**
     * Resolved in initialize() — must not call $() at module-load time.
     * @type {jQuery}
     */
    $getMyIpButton: null,

    /**
     * jQuery object for the form.
     * @type {jQuery}
     */
    $formObj: null,

    $dropDowns: null,
    $extipaddr: null,
    $ipaddressInput: null,
    vlansArray: {},

    /**
     * jQuery object for the elements with we should hide from the form for docker installation.
     * @type {jQuery}
     */
    $notShowOnDockerDivs: null,

    /**
     * Validation rules for the form fields before submission.
     *
     * @type {object}
     */
    validateRules: {
        extipaddr: {
            optional: true,
            rules: [
                {
                    type: 'ipaddrWithPortOptional',
                    prompt: globalTranslate.nw_ValidateExtIppaddrNotRight,
                },
                {
                    type: 'extenalIpHost',
                    prompt: globalTranslate.nw_ValidateExtIppaddrOrHostIsEmpty,
                },
            ],
        },
        exthostname: {
            depends: 'usenat',
            rules: [
                {
                    type: 'extenalIpHost',
                    prompt: globalTranslate.nw_ValidateExtIppaddrOrHostIsEmpty,
                },
                {
                    type: 'validHostname',
                    prompt: globalTranslate.nw_ValidateHostnameInvalid,
                },
            ],
        },
    },

    /**
     * Initializes the network settings form.
     */
    initialize() {
        networks.$getMyIpButton = $('#getmyip');
        networks.$formObj = $('#network-form');
        networks.$dropDowns = $('#network-form .dropdown');
        networks.$extipaddr = $('#extipaddr');
        networks.$ipaddressInput = $('.ipaddress');
        networks.$notShowOnDockerDivs = $('.do-not-show-if-docker');

        // Load configuration via REST API
        networks.loadConfiguration();

        // Handles the change event of the 'usenat-checkbox'.
        $('#usenat-checkbox').checkbox({
            onChange() {
                networks.toggleDisabledFieldClass();
            },
        });
        networks.$dropDowns.dropdown();

        // DHCP checkbox handlers will be bound after tabs are created dynamically

        networks.$getMyIpButton.on('click', (e) => {
            e.preventDefault();
            networks.$getMyIpButton.addClass('loading disabled');
            SysinfoAPI.getExternalIpInfo(networks.cbAfterGetExternalIp);
        });

        // Delete button handler will be bound after tabs are created dynamically
        networks.$ipaddressInput.inputmask({alias: 'ip', 'placeholder': '_'});

        // Apply IP mask for external IP address field
        networks.$extipaddr.inputmask({alias: 'ip', 'placeholder': '_'});

        networks.initializeForm();

        // Initialize static routes manager
        StaticRoutesManager.initialize();

        // Hide static routes section in Docker (managed via do-not-show-if-docker class)
        if (networks.$formObj.form('get value','is-docker')==="1") {
            networks.$notShowOnDockerDivs.hide();
        }
    },

    /**
     * Callback function executed after getting the external IP from a remote server.
     * @param {boolean|Object} response - The response received from the server. If false, indicates an error occurred.
     */
    cbAfterGetExternalIp(response) {
        networks.$getMyIpButton.removeClass('loading disabled');

        if (response === false || !response.result || !response.data || !response.data.ip) {
            UserMessage.showError(globalTranslate.nw_ErrorGettingExternalIp);
            return;
        }

        const currentExtIpAddr = networks.$formObj.form('get value', 'extipaddr');
        const portMatch = currentExtIpAddr.match(/:(\d+)$/);
        const port = portMatch ? ':' + portMatch[1] : '';
        const newExtIpAddr = response.data.ip + port;
        networks.$formObj.form('set value', 'extipaddr', newExtIpAddr);
        // Clear external hostname when getting external IP
        networks.$formObj.form('set value', 'exthostname', '');
        networks.$extipaddr.trigger('change');
    },

    /**
     * Update NAT help text with actual port values from REST API
     * Updates both standard NAT section and Dual-Stack section
     * @param {object} ports - Port configuration object from API
     */
    updateNATHelpText(ports) {
        // WHY: Port keys match PbxSettings constants (SIPPort, TLS_PORT, RTPPortFrom, RTPPortTo)
        // Only update if we have port values from server
        if (!ports.SIPPort || !ports.TLS_PORT || !ports.RTPPortFrom || !ports.RTPPortTo) {
            return;
        }

        // Update standard NAT section - SIP ports info text
        const $sipPortValues = $('#nat-help-sip-ports .port-values');
        if ($sipPortValues.length > 0) {
            const sipText = i18n('nw_NATInfo3', {
                'SIP_PORT': ports.SIPPort,
                'TLS_PORT': ports.TLS_PORT
            });
            $sipPortValues.html(sipText);
        }

        // Update standard NAT section - RTP ports info text
        const $rtpPortValues = $('#nat-help-rtp-ports .port-values');
        if ($rtpPortValues.length > 0) {
            const rtpText = i18n('nw_NATInfo4', {
                'RTP_PORT_FROM': ports.RTPPortFrom,
                'RTP_PORT_TO': ports.RTPPortTo
            });
            $rtpPortValues.html(rtpText);
        }

        // Update Dual-Stack section - SIP ports info text
        const $dualStackSipPortValues = $('#dual-stack-sip-ports .port-values');
        if ($dualStackSipPortValues.length > 0) {
            const dualStackSipText = i18n('nw_NATInfo3', {
                'SIP_PORT': ports.SIPPort,
                'TLS_PORT': ports.TLS_PORT
            });
            $dualStackSipPortValues.html(dualStackSipText);
        }

        // Update Dual-Stack section - RTP ports info text
        const $dualStackRtpPortValues = $('#dual-stack-rtp-ports .port-values');
        if ($dualStackRtpPortValues.length > 0) {
            const dualStackRtpText = i18n('nw_NATInfo4', {
                'RTP_PORT_FROM': ports.RTPPortFrom,
                'RTP_PORT_TO': ports.RTPPortTo
            });
            $dualStackRtpPortValues.html(dualStackRtpText);
        }
    },

    /**
     * Update port field labels with actual internal port values from REST API
     * Updates both standard NAT section and Dual-Stack section
     * @param {object} ports - Port configuration object from API
     */
    updatePortLabels(ports) {
        // WHY: Port keys match PbxSettings constants (SIPPort, TLS_PORT)
        // Only update if we have port values from server
        if (!ports.SIPPort || !ports.TLS_PORT) {
            return;
        }

        // Update standard NAT section - external SIP port label
        const $sipLabel = $('#external-sip-port-label');
        if ($sipLabel.length > 0) {
            const sipLabelText = i18n('nw_PublicSIPPort', {
                'SIP_PORT': ports.SIPPort
            });
            $sipLabel.text(sipLabelText);
        }

        // Update standard NAT section - external TLS port label
        const $tlsLabel = $('#external-tls-port-label');
        if ($tlsLabel.length > 0) {
            const tlsLabelText = i18n('nw_PublicTLSPort', {
                'TLS_PORT': ports.TLS_PORT
            });
            $tlsLabel.text(tlsLabelText);
        }

        // Update Dual-Stack section - SIP port label
        const $dualStackSipLabel = $('#dual-stack-sip-port-label');
        if ($dualStackSipLabel.length > 0) {
            const dualStackSipLabelText = i18n('nw_PublicSIPPort', {
                'SIP_PORT': ports.SIPPort
            });
            $dualStackSipLabel.text(dualStackSipLabelText);
        }

        // Update Dual-Stack section - TLS port label
        const $dualStackTlsLabel = $('#dual-stack-tls-port-label');
        if ($dualStackTlsLabel.length > 0) {
            const dualStackTlsLabelText = i18n('nw_PublicTLSPort', {
                'TLS_PORT': ports.TLS_PORT
            });
            $dualStackTlsLabel.text(dualStackTlsLabelText);
        }
    },

    /**
     * Toggles visibility of IP address fields based on IPv4 mode dropdown state.
     */
    toggleDisabledFieldClass() {
        $('#eth-interfaces-menu a').each((index, obj) => {
            const eth = $(obj).attr('data-tab');
            const $ipv4ModeDropdown = $(`#ipv4_mode_${eth}-dropdown`);

            // In Docker mode, the IPv4 mode dropdown is not rendered.
            // Default to DHCP enabled so IP validation is skipped (Docker manages networking).
            const ipv4Mode = $ipv4ModeDropdown.length > 0 ? $ipv4ModeDropdown.dropdown('get value') : '1';
            const isDhcpEnabled = ipv4Mode === '1';

            // Find IP address and subnet fields group
            const $ipAddressGroup = $(`#ip-address-group-${eth}`);
            const $gatewayField = $(`.ipv4-gateway-field-${eth}`);
            const $dhcpInfoMessage = $(`.dhcp-info-message-${eth}`);

            // Check if this is the internet interface
            const isInternetInterface = $(`input[name="internet_interface"]:checked`).val() === eth;

            // In Docker mode, the dedicated Docker info message is shown instead of DHCP info
            const isDockerInterface = $ipv4ModeDropdown.length === 0;

            if (isDhcpEnabled) {
                // DHCP enabled -> hide IP/subnet fields group and gateway field, show DHCP info
                $ipAddressGroup.hide();
                $gatewayField.hide();
                if (!isDockerInterface) {
                    $dhcpInfoMessage.show();
                }
                $(`#not-dhcp-${eth}`).val('');
            } else {
                // DHCP disabled -> show IP/subnet fields group, hide DHCP info
                $ipAddressGroup.show();
                $dhcpInfoMessage.hide();
                $(`#not-dhcp-${eth}`).val('1');

                // Show gateway field ONLY if this is the internet interface
                if (isInternetInterface) {
                    $gatewayField.show();
                } else {
                    $gatewayField.hide();
                }
            }

            networks.addNewFormRules(eth);
        });

        // Hide/show NAT sections instead of disabling to simplify UI
        if ($('#usenat-checkbox').checkbox('is checked')) {
            $('.nated-settings-group').show();
            // After showing all sections, determine which one to actually display
            networks.updateDualStackNatLogic();
        } else {
            $('.nated-settings-group').hide();
        }
    },

    /**
     * Toggle visibility of IPv6 manual configuration fields based on selected mode
     * @param {string} interfaceId - Interface ID
     */
    toggleIPv6Fields(interfaceId) {
        const $ipv6ModeDropdown = $(`#ipv6_mode_${interfaceId}`);
        const ipv6Mode = $ipv6ModeDropdown.val();
        const $manualFieldsContainer = $(`.ipv6-manual-fields-${interfaceId}`);
        const $autoInfoMessage = $(`.ipv6-auto-info-message-${interfaceId}`);
        const $ipv6InternetSettings = $(`.ipv6-internet-settings-${interfaceId}`);

        // Show manual fields only when mode is '2' (Manual)
        if (ipv6Mode === '2') {
            $manualFieldsContainer.show();
            $autoInfoMessage.hide();
            $ipv6InternetSettings.show();
        } else if (ipv6Mode === '1') {
            // Show Auto (SLAAC/DHCPv6) info message when mode is '1' (Auto)
            $manualFieldsContainer.hide();
            $autoInfoMessage.show();
            $ipv6InternetSettings.show();
        } else {
            // Hide all IPv6 fields for mode '0' (Off)
            $manualFieldsContainer.hide();
            $autoInfoMessage.hide();
            $ipv6InternetSettings.hide();
        }

        // Update dual-stack NAT logic when IPv6 mode changes
        networks.updateDualStackNatLogic();
    },

    /**
     * Check if dual-stack mode is active (IPv4 + IPv6 public address both configured)
     * Dual-stack NAT section is shown when both IPv4 and public IPv6 are present.
     * Public IPv6 = Global Unicast addresses (2000::/3) that start with 2 or 3.
     * Private IPv6 addresses (ULA fd00::/8, link-local fe80::/10) do NOT trigger dual-stack.
     *
     * IPv4 detection works for both static and DHCP configurations:
     * - Static: checks ipaddr_X field
     * - DHCP: checks if DHCP is enabled AND gateway is obtained
     *
     * @param {string} interfaceId - Interface ID
     * @returns {boolean} True if dual-stack with public IPv6, false otherwise
     */
    isDualStackMode(interfaceId) {
        // Get IPv4 configuration (static or DHCP)
        const ipv4addr = $(`input[name="ipaddr_${interfaceId}"]`).val();
        const $dhcpCheckbox = $(`#dhcp-${interfaceId}-checkbox`);
        const dhcpEnabled = $dhcpCheckbox.length > 0 && $dhcpCheckbox.checkbox('is checked');
        const gateway = $(`input[name="gateway_${interfaceId}"]`).val();

        // Get IPv6 configuration
        const ipv6Mode = $(`#ipv6_mode_${interfaceId}`).val();
        // For Manual mode use form field, for Auto mode use current (autoconfigured) value from hidden field
        const ipv6addrManual = $(`input[name="ipv6addr_${interfaceId}"]`).val();
        const ipv6addrAuto = $(`#current-ipv6addr-${interfaceId}`).val();
        const ipv6addr = ipv6Mode === '1' ? ipv6addrAuto : ipv6addrManual;

        // Check if IPv4 is present (either static address or DHCP with gateway)
        // Gateway presence indicates DHCP successfully obtained an IPv4 address
        const hasIpv4 = (ipv4addr && ipv4addr.trim() !== '') ||
                        (dhcpEnabled && gateway && gateway.trim() !== '');

        // Check if IPv6 is enabled (Auto SLAAC/DHCPv6 or Manual)
        // For Auto mode ('1'), we check currentIpv6addr which shows autoconfigured address
        const hasIpv6 = (ipv6Mode === '1' || ipv6Mode === '2') &&
                        ipv6addr && ipv6addr.trim() !== '' && ipv6addr !== 'Autoconfigured';

        if (!hasIpv4 || !hasIpv6) {
            return false;
        }

        // Check if IPv6 address is global unicast (public)
        // Global unicast: 2000::/3 (addresses starting with 2 or 3)
        // Exclude ULA (fd00::/8) and link-local (fe80::/10)
        const ipv6Lower = ipv6addr.toLowerCase().trim();

        // Remove CIDR notation if present (e.g., "2001:db8::1/64" -> "2001:db8::1")
        const ipv6WithoutCidr = ipv6Lower.split('/')[0];

        // Check if first character is 2 or 3 (global unicast range)
        const isGlobalUnicast = /^[23]/.test(ipv6WithoutCidr);

        return isGlobalUnicast;
    },

    /**
     * Update NAT section UI based on dual-stack detection
     * Switches between standard NAT section and Dual-Stack section
     * Makes exthostname required in dual-stack mode
     */
    updateDualStackNatLogic() {
        // Check if NAT is enabled - if not, don't show any NAT sections
        const isNatEnabled = $('#usenat-checkbox').checkbox('is checked');
        if (!isNatEnabled) {
            return; // NAT disabled, sections already hidden by toggleDisabledFieldClass
        }

        // Check if any interface is in dual-stack mode
        let anyDualStack = false;

        $('#eth-interfaces-menu a').each((index, tab) => {
            const interfaceId = $(tab).attr('data-tab');
            if (networks.isDualStackMode(interfaceId)) {
                anyDualStack = true;
                return false; // Break loop
            }
        });

        const $standardNatSection = $('#standard-nat-section');
        const $dualStackSection = $('#dual-stack-section');

        // Get the exthostname input element and its original parent
        const $exthostnameInput = $('#exthostname');
        const $standardHostnameWrapper = $standardNatSection.find('.max-width-500').has('#exthostname').first();
        const $dualStackHostnameWrapper = $('#exthostname-dual-stack-input-wrapper');

        // Get the port input elements and their wrappers
        const $externalSipPortInput = $('input[name="externalSIPPort"]');
        const $externalTlsPortInput = $('input[name="externalTLSPort"]');
        const $standardSipPortWrapper = $('#external-sip-port-standard-wrapper');
        const $standardTlsPortWrapper = $('#external-tls-port-standard-wrapper');
        const $dualStackSipPortWrapper = $('#external-sip-port-dual-stack-wrapper');
        const $dualStackTlsPortWrapper = $('#external-tls-port-dual-stack-wrapper');

        if (anyDualStack) {
            // Dual-stack detected: Hide standard NAT section, show Dual-Stack section
            $standardNatSection.hide();
            $dualStackSection.show();

            // Move exthostname input to dual-stack section (avoid duplicate inputs)
            if ($exthostnameInput.length > 0 && $dualStackHostnameWrapper.length > 0) {
                $exthostnameInput.appendTo($dualStackHostnameWrapper);
            }

            // Move port inputs to dual-stack section (avoid duplicate inputs)
            if ($externalSipPortInput.length > 0 && $dualStackSipPortWrapper.length > 0) {
                $externalSipPortInput.appendTo($dualStackSipPortWrapper);
            }
            if ($externalTlsPortInput.length > 0 && $dualStackTlsPortWrapper.length > 0) {
                $externalTlsPortInput.appendTo($dualStackTlsPortWrapper);
            }

            // Clear extipaddr (external IP not needed in dual-stack, only hostname)
            networks.$formObj.form('set value', 'extipaddr', '');

            // Disable autoUpdateExternalIp (not needed in dual-stack)
            const $autoUpdateCheckbox = networks.$formObj.find('input[name="autoUpdateExternalIp"]').parent('.checkbox');
            if ($autoUpdateCheckbox.length > 0) {
                $autoUpdateCheckbox.checkbox('uncheck');
            }

            // Update hostname display in dual-stack info message
            const hostname = $exthostnameInput.val() || 'mikopbx.company.com';
            $('#hostname-display').text(hostname);

            // Make exthostname required in dual-stack
            networks.validateRules.exthostname.rules = [
                {
                    type: 'empty',
                    prompt: globalTranslate.nw_ValidateExternalHostnameEmpty,
                },
                {
                    type: 'validHostname',
                    prompt: globalTranslate.nw_ValidateHostnameInvalid,
                },
            ];
        } else {
            // No dual-stack: Show standard NAT section, hide Dual-Stack section
            $standardNatSection.show();
            $dualStackSection.hide();

            // Move exthostname input back to standard section
            if ($exthostnameInput.length > 0 && $standardHostnameWrapper.length > 0) {
                $exthostnameInput.appendTo($standardHostnameWrapper);
            }

            // Move port inputs back to standard section
            if ($externalSipPortInput.length > 0 && $standardSipPortWrapper.length > 0) {
                $externalSipPortInput.appendTo($standardSipPortWrapper);
            }
            if ($externalTlsPortInput.length > 0 && $standardTlsPortWrapper.length > 0) {
                $externalTlsPortInput.appendTo($standardTlsPortWrapper);
            }

            // Restore original exthostname validation (optional with usenat dependency)
            networks.validateRules.exthostname.depends = 'usenat';
            networks.validateRules.exthostname.rules = [
                {
                    type: 'extenalIpHost',
                    prompt: globalTranslate.nw_ValidateExtIppaddrOrHostIsEmpty,
                },
                {
                    type: 'validHostname',
                    prompt: globalTranslate.nw_ValidateHostnameInvalid,
                },
            ];
        }

        // Reinitialize form validation
        networks.$formObj.form('destroy').form({
            on: 'blur',
            fields: networks.validateRules
        });
    },

    /**
     * Adds new form validation rules for a specific row in the network configuration form.
     * @param {string} newRowId - The ID of the new row to add the form rules for.
     */
    addNewFormRules(newRowId) {

        // Define the class for the 'name' field in the new row
        const nameClass = `name_${newRowId}`;

        // Define the form validation rules for the 'name' field
        networks.validateRules[nameClass] = {
            identifier: nameClass,
            depends: `interface_${newRowId}`,
            rules: [
                {
                    type: 'empty',
                    prompt: globalTranslate.nw_ValidateNameIsNotBeEmpty,
                },
            ],

        };

        // Define the class for the 'vlanid' field in the new row
        const vlanClass = `vlanid_${newRowId}`;


        // Define the form validation rules for the 'vlanid' field
        networks.validateRules[vlanClass] = {
            depends: `interface_${newRowId}`,
            identifier: vlanClass,
            rules: [
                {
                    type: 'integer[0..4095]',
                    prompt: globalTranslate.nw_ValidateVlanRange,
                },
                {
                    type: `checkVlan[${newRowId}]`,
                    prompt: globalTranslate.nw_ValidateVlanCross,
                },
            ],

        };

        // Define the class for the 'ipaddr' field in the new row
        const ipaddrClass = `ipaddr_${newRowId}`;

        // Define the form validation rules for the 'ipaddr' field
        // For template interface (id=0), add dependency on interface selection
        if (newRowId === 0 || newRowId === '0') {
            networks.validateRules[ipaddrClass] = {
                identifier: ipaddrClass,
                depends: `interface_${newRowId}`,  // Template: validate only if interface is selected
                rules: [
                    {
                        type: 'empty',
                        prompt: globalTranslate.nw_ValidateIppaddrIsEmpty,
                    },
                    {
                        type: 'ipaddr',
                        prompt: globalTranslate.nw_ValidateIppaddrNotRight,
                    },
                ],
            };
        } else {
            networks.validateRules[ipaddrClass] = {
                identifier: ipaddrClass,
                depends: `notdhcp_${newRowId}`,  // Real interface: validate only if DHCP is OFF
                rules: [
                    {
                        type: 'empty',
                        prompt: globalTranslate.nw_ValidateIppaddrIsEmpty,
                    },
                    {
                        type: 'ipaddr',
                        prompt: globalTranslate.nw_ValidateIppaddrNotRight,
                    },
                ],
            };
        }

        // DHCP validation removed - DHCP checkbox is disabled for VLAN interfaces

    },

    /**
     * Callback function to be called before the form is sent
     * @param {Object} settings - The current settings of the form
     * @returns {Object} - The updated settings of the form
     */
    cbBeforeSendForm(settings) {
        // Create a new object with all settings properties
        const result = Object.assign({}, settings);
        result.data = {};

        // Collect static routes
        result.data.staticRoutes = StaticRoutesManager.collectRoutes();

        // Manually collect form values to avoid any DOM-related issues
        // Collect all regular input fields (skip readonly fields to prevent overwriting DHCP-provided values)
        networks.$formObj.find('input[type="text"], input[type="hidden"], input[type="number"], textarea').each(function() {
            const $input = $(this);
            const name = $input.attr('name');
            // Skip readonly fields - they contain current DHCP/Auto values and should not be saved
            if (name && !$input.prop('readonly')) {
                const value = $input.val();
                // Ensure we only get string values
                result.data[name] = (value !== null && value !== undefined) ? String(value) : '';
            }
        });

        // Collect select dropdowns
        networks.$formObj.find('select').each(function() {
            const $select = $(this);
            const name = $select.attr('name');
            if (name) {
                const value = $select.val();
                // Ensure we only get string values
                result.data[name] = (value !== null && value !== undefined) ? String(value) : '';
            }
        });

        // Convert checkbox values to boolean
        // PbxApiClient will handle conversion to strings for jQuery
        result.data.usenat = $('#usenat-checkbox').checkbox('is checked');

        // Use correct field name from the form (autoUpdateExternalIp, not AUTO_UPDATE_EXTERNAL_IP)
        const $autoUpdateDiv = networks.$formObj.find('input[name="autoUpdateExternalIp"]').parent('.checkbox');
        if ($autoUpdateDiv.length > 0) {
            result.data.autoUpdateExternalIp = $autoUpdateDiv.checkbox('is checked');
        } else {
            result.data.autoUpdateExternalIp = false;
        }

        // Convert IPv4 mode dropdown values to DHCP boolean for REST API compatibility
        // WHY: UI uses dropdown with values 0=Manual, 1=DHCP but REST API expects dhcp_${id} boolean
        Object.keys(result.data).forEach(key => {
            const ipv4ModeMatch = key.match(/^ipv4_mode_(\d+)$/);
            if (ipv4ModeMatch) {
                const interfaceId = ipv4ModeMatch[1];
                const mode = result.data[key];

                // Convert dropdown value to boolean: '1' = DHCP enabled, '0' = Manual (DHCP disabled)
                result.data[`dhcp_${interfaceId}`] = mode === '1';

                // Remove ipv4_mode_${id} key as it's not needed by REST API
                delete result.data[key];
            }
        });

        // Collect internet radio button
        const $checkedRadio = $('input[name="internet_interface"]:checked');
        if ($checkedRadio.length > 0) {
            result.data.internet_interface = String($checkedRadio.val());
        }

        // WHY: No port field mapping needed - form field names match API constants
        // (externalSIPPort = PbxSettings::EXTERNAL_SIP_PORT)

        // Set default IPv6 subnet for Auto mode (SLAAC/DHCPv6)
        Object.keys(result.data).forEach(key => {
            const ipv6ModeMatch = key.match(/^ipv6_mode_(\d+)$/);
            if (ipv6ModeMatch) {
                const interfaceId = ipv6ModeMatch[1];
                const mode = result.data[key];
                const subnetKey = `ipv6_subnet_${interfaceId}`;

                // If mode is Auto ('1') and subnet is empty, set default to '64'
                if (mode === '1' && (!result.data[subnetKey] || result.data[subnetKey] === '')) {
                    result.data[subnetKey] = '64';
                }
            }
        });

        // Synchronize global hostname to all interfaces
        // WHY: Single hostname field for all interfaces, but REST API expects hostname_${id} for each interface
        const globalHostname = $('#global-hostname').val() || '';
        $('#eth-interfaces-menu a').each((index, tab) => {
            const interfaceId = $(tab).attr('data-tab');
            result.data[`hostname_${interfaceId}`] = globalHostname;
        });

        return result;
    },

    /**
     * Callback function to be called after the form has been sent.
     * @param {Object} response - The response from the server after the form is sent
     */
    cbAfterSendForm(response) {
        // Response handled by Form
    },

    /**
     * Initialize the form with custom settings
     */
    initializeForm() {
        Form.$formObj = networks.$formObj;
        Form.url = '#'; // Not used with REST API
        Form.validateRules = networks.validateRules; // Form validation rules
        Form.cbBeforeSendForm = networks.cbBeforeSendForm; // Callback before form is sent
        Form.cbAfterSendForm = networks.cbAfterSendForm; // Callback after form is sent
        Form.inline = true; // Show inline errors next to fields

        // Configure REST API
        Form.apiSettings.enabled = true;
        Form.apiSettings.apiObject = NetworkAPI;
        Form.apiSettings.saveMethod = 'saveConfig';

        // Important settings for correct save modes operation
        Form.afterSubmitIndexUrl = `${globalRootUrl}network/index/`;
        Form.afterSubmitModifyUrl = `${globalRootUrl}network/modify/`;

        Form.initialize();
    },

    /**
     * Load network configuration via REST API
     */
    loadConfiguration() {
        NetworkAPI.getConfig((response) => {
            if (response.result && response.data) {
                networks.populateForm(response.data);

                // Initialize UI after loading data
                networks.toggleDisabledFieldClass();

                // Hide form elements connected with non docker installations
                if (response.data.isDocker) {
                    networks.$formObj.form('set value', 'is-docker', '1');
                    networks.$notShowOnDockerDivs.hide();
                }
            } else {
                UserMessage.showMultiString(response.messages);
            }
        });
    },

    /**
     * Show Docker network info as read-only
     * DEPRECATED: Docker now uses same interface tabs as regular installation
     */
    showDockerNetworkInfo(data) {
        // This function is no longer used - Docker uses createInterfaceTabs instead
        console.warn('showDockerNetworkInfo is deprecated');
    },

    /**
     * Convert CIDR notation to dotted decimal netmask
     */
    cidrToNetmask(cidr) {
        const mask = ~(2 ** (32 - cidr) - 1);
        return [
            (mask >>> 24) & 255,
            (mask >>> 16) & 255,
            (mask >>> 8) & 255,
            mask & 255
        ].join('.');
    },

    /**
     * Create interface tabs and forms dynamically from REST API data
     * @param {Object} data - Interface data from API
     * @param {boolean} isDocker - Whether running in Docker environment
     */
    createInterfaceTabs(data, isDocker = false) {
        const $menu = $('#eth-interfaces-menu');
        const $content = $('#eth-interfaces-content');

        // Clear existing content
        $menu.empty();
        $content.empty();

        // Create tabs for existing interfaces
        data.interfaces.forEach((iface, index) => {
            const tabId = iface.id;
            const tabLabel = SecurityUtils.escapeHtml(`${iface.name || iface.interface} (${iface.interface}${iface.vlanid !== '0' && iface.vlanid !== 0 ? `.${iface.vlanid}` : ''})`);
            const isActive = index === 0;

            // Create tab menu item
            $menu.append(`
                <a class="item ${isActive ? 'active' : ''}" data-tab="${tabId}">
                    ${tabLabel}
                </a>
            `);

            // Create tab content
            // Only VLAN interfaces can be deleted (vlanid > 0)
            // In Docker, disable delete for all interfaces
            const canDelete = !isDocker && parseInt(iface.vlanid, 10) > 0;
            const deleteButton = canDelete ? `
                <a class="ui icon left labeled button delete-interface" data-value="${tabId}">
                    <i class="icon trash"></i>${globalTranslate.nw_DeleteCurrentInterface}
                </a>
            ` : '';

            $content.append(networks.createInterfaceForm(iface, isActive, deleteButton, isDocker));
        });

        // Create template tab for new VLAN (not for Docker)
        if (data.template && !isDocker) {
            const template = data.template;
            template.id = 0;

            // Add "+" tab menu item
            $menu.append(`
                <a class="item" data-tab="0">
                    <i class="icon plus"></i>
                </a>
            `);

            // Create template form with interface selector
            $content.append(networks.createTemplateForm(template, data.interfaces));

            // Build interface selector dropdown for template
            const physicalInterfaces = {};
            data.interfaces.forEach(iface => {
                if (!physicalInterfaces[iface.interface]) {
                    physicalInterfaces[iface.interface] = {
                        value: iface.id.toString(),
                        text: iface.interface,
                        name: iface.interface
                    };
                }
            });

            const physicalInterfaceOptions = Object.values(physicalInterfaces);

            DynamicDropdownBuilder.buildDropdown('interface_0', { interface_0: '' }, {
                staticOptions: physicalInterfaceOptions,
                placeholder: globalTranslate.nw_SelectInterface,
                allowEmpty: true
            });

            // Initialize IPv4 mode dropdown for template (ID=0)
            const ipv4ModeOptions = [
                {value: '0', text: globalTranslate.nw_IPv4ModeManual},
                {value: '1', text: globalTranslate.nw_IPv4ModeDHCP}
            ];

            DynamicDropdownBuilder.buildDropdown('ipv4_mode_0', { ipv4_mode_0: '1' }, {
                staticOptions: ipv4ModeOptions,
                placeholder: globalTranslate.nw_SelectIPv4Mode,
                allowEmpty: false,
                onChange: () => {
                    networks.toggleDisabledFieldClass();
                    Form.dataChanged();
                }
            });

            // Initialize subnet dropdown for template (ID=0)
            DynamicDropdownBuilder.buildDropdown('subnet_0', { subnet_0: '24' }, {
                staticOptions: networks.getSubnetOptionsArray(),
                placeholder: globalTranslate.nw_SelectNetworkMask,
                allowEmpty: false,
                additionalClasses: ['search']
            });
        }

        // Initialize subnet dropdowns using DynamicDropdownBuilder
        data.interfaces.forEach((iface) => {
            const fieldName = `subnet_${iface.id}`;
            const formData = {};
            // Convert subnet to string for dropdown matching
            formData[fieldName] = String(iface.subnet || '24');

            DynamicDropdownBuilder.buildDropdown(fieldName, formData, {
                staticOptions: networks.getSubnetOptionsArray(),
                placeholder: globalTranslate.nw_SelectNetworkMask,
                allowEmpty: false,
                additionalClasses: ['search']  // Add search class for searchable dropdown
            });

            // Initialize IPv4 mode dropdown (Manual/DHCP) for non-Docker environments
            if (!iface.isDocker) {
                const ipv4ModeFieldName = `ipv4_mode_${iface.id}`;
                const ipv4ModeFormData = {};
                // WHY: iface.dhcp can be boolean (from REST API) or string (from form)
                ipv4ModeFormData[ipv4ModeFieldName] = (iface.dhcp === '1' || iface.dhcp === true) ? '1' : '0';

                const ipv4ModeOptions = [
                    {value: '0', text: globalTranslate.nw_IPv4ModeManual},
                    {value: '1', text: globalTranslate.nw_IPv4ModeDHCP}
                ];

                DynamicDropdownBuilder.buildDropdown(ipv4ModeFieldName, ipv4ModeFormData, {
                    staticOptions: ipv4ModeOptions,
                    placeholder: globalTranslate.nw_SelectIPv4Mode,
                    allowEmpty: false,
                    onChange: () => {
                        networks.toggleDisabledFieldClass();
                        Form.dataChanged();
                    }
                });
            }

            // Initialize IPv6 mode dropdown (Off/Auto/Manual)
            // For VLAN interfaces: only Off and Manual modes (no DHCPv6 Auto)
            const ipv6ModeFieldName = `ipv6_mode_${iface.id}`;
            const ipv6ModeFormData = {};
            ipv6ModeFormData[ipv6ModeFieldName] = String(iface.ipv6_mode || '0');

            const isVlan = iface.vlanid && parseInt(iface.vlanid, 10) > 0;
            const ipv6ModeOptions = isVlan
                ? [
                    {value: '0', text: globalTranslate.nw_IPv6ModeOff},
                    {value: '2', text: globalTranslate.nw_IPv6ModeManual}
                ]
                : [
                    {value: '0', text: globalTranslate.nw_IPv6ModeOff},
                    {value: '1', text: globalTranslate.nw_IPv6ModeAuto},
                    {value: '2', text: globalTranslate.nw_IPv6ModeManual}
                ];

            DynamicDropdownBuilder.buildDropdown(ipv6ModeFieldName, ipv6ModeFormData, {
                staticOptions: ipv6ModeOptions,
                placeholder: globalTranslate.nw_SelectIPv6Mode,
                allowEmpty: false,
                onChange: () => {
                    networks.toggleIPv6Fields(iface.id);
                    Form.dataChanged();
                }
            });

            // Initialize IPv6 subnet dropdown
            const ipv6SubnetFieldName = `ipv6_subnet_${iface.id}`;
            const ipv6SubnetFormData = {};
            ipv6SubnetFormData[ipv6SubnetFieldName] = String(iface.ipv6_subnet || '64');

            DynamicDropdownBuilder.buildDropdown(ipv6SubnetFieldName, ipv6SubnetFormData, {
                staticOptions: networks.getIpv6SubnetOptionsArray(),
                placeholder: globalTranslate.nw_SelectIPv6Subnet,
                allowEmpty: false,
                additionalClasses: ['search']
            });

            // Set initial visibility of IPv6 manual fields
            networks.toggleIPv6Fields(iface.id);
        });

        // Initialize subnet dropdown for template (id = 0)
        if (data.template) {
            DynamicDropdownBuilder.buildDropdown('subnet_0', { subnet_0: '24' }, {
                staticOptions: networks.getSubnetOptionsArray(),
                placeholder: globalTranslate.nw_SelectNetworkMask,
                allowEmpty: false,
                additionalClasses: ['search']  // Add search class for searchable dropdown
            });
        }

        // Initialize tabs
        $('#eth-interfaces-menu .item').tab();
        $('#eth-interfaces-menu .item').first().trigger('click');

        // Update static routes section visibility
        StaticRoutesManager.updateVisibility();

        // Re-bind delete button handlers
        // Delete button removes TAB from form and marks interface as disabled
        // Actual deletion happens on form submit
        $('.delete-interface').off('click').on('click', function(e) {
            e.preventDefault();
            const $button = $(this);
            const interfaceId = $button.attr('data-value');

            // Remove the TAB menu item
            $(`#eth-interfaces-menu a[data-tab="${interfaceId}"]`).remove();

            // Remove the TAB content
            const $tabContent = $(`#eth-interfaces-content .tab[data-tab="${interfaceId}"]`);
            $tabContent.remove();

            // Add hidden field to mark this interface as disabled
            networks.$formObj.append(`<input type="hidden" name="disabled_${interfaceId}" value="1" />`);

            // Switch to first available tab
            const $firstTab = $('#eth-interfaces-menu a.item').first();
            if ($firstTab.length > 0) {
                $firstTab.tab('change tab', $firstTab.attr('data-tab'));
            }

            // Mark form as changed to enable submit button
            if (Form.enableDirrity) {
                Form.checkValues();
            }
        });

        // IPv4 mode dropdowns now initialized via DynamicDropdownBuilder in forEach loop (line ~840)

        // Re-bind IP address input masks
        $('.ipaddress').inputmask({alias: 'ip', 'placeholder': '_'});

        // Add VLAN ID change handlers to control DHCP checkbox state
        $('input[name^="vlanid_"]').off('input change').on('input change', function() {
            const $vlanInput = $(this);
            const interfaceId = $vlanInput.attr('name').replace('vlanid_', '');
            const vlanValue = parseInt($vlanInput.val(), 10) || 0;
            const $dhcpCheckbox = $(`#dhcp-${interfaceId}-checkbox`);

            if (vlanValue > 0) {
                // Disable DHCP checkbox for VLAN interfaces
                $dhcpCheckbox.addClass('disabled');
                $dhcpCheckbox.checkbox('uncheck');
                $dhcpCheckbox.checkbox('set disabled');
                $dhcpCheckbox.find('input').prop('disabled', true);
            } else {
                // Enable DHCP checkbox for non-VLAN interfaces
                $dhcpCheckbox.removeClass('disabled');
                $dhcpCheckbox.checkbox('set enabled');
                $dhcpCheckbox.find('input').prop('disabled', false);
            }
            // Update disabled field classes
            networks.toggleDisabledFieldClass();
        });

        // Trigger the handler for existing VLAN interfaces to apply initial state
        $('input[name^="vlanid_"]').trigger('change');

        // Add IPv6 address change handlers to update dual-stack NAT logic
        $('input[name^="ipv6addr_"]').off('input blur').on('input blur', function() {
            // Update dual-stack NAT logic when IPv6 address changes
            networks.updateDualStackNatLogic();
        });

        // Add IPv4 address change handlers to update dual-stack NAT logic
        $('input[name^="ipaddr_"]').off('input blur').on('input blur', function() {
            // Update dual-stack NAT logic when IPv4 address changes
            networks.updateDualStackNatLogic();
        });

        // Initialize internet radio buttons with Fomantic UI
        $('.internet-radio').checkbox();

        // Add internet radio button change handler
        $('input[name="internet_interface"]').off('change').on('change', function() {
            const selectedInterfaceId = $(this).val();

            // Hide all DNS/Gateway groups
            $('[class^="dns-gateway-group-"]').hide();

            // Show DNS/Gateway group for selected internet interface
            $(`.dns-gateway-group-${selectedInterfaceId}`).show();

            // Update TAB icons - add globe icon to selected, remove from others
            $('#eth-interfaces-menu a').each((index, tab) => {
                const $tab = $(tab);
                const tabId = $tab.attr('data-tab');

                // Remove existing globe icon
                $tab.find('.globe.icon').remove();

                // Add globe icon to selected internet interface TAB
                if (tabId === selectedInterfaceId) {
                    $tab.prepend('<i class="globe icon"></i>');
                }
            });

            // Mark form as changed
            if (Form.enableDirrity) {
                Form.checkValues();
            }

            // Update Gateway field visibility for all interfaces
            networks.toggleDisabledFieldClass();
        });

        // Update DHCP info message visibility when IPv4 mode changes
        $('.ipv4-mode-dropdown').off('change.dnsgateway').on('change.dnsgateway', function() {
            const $dropdown = $(this);
            const interfaceId = $dropdown.attr('id').replace('ipv4-mode-', '');
            const ipv4Mode = $dropdown.dropdown('get value');
            const isDhcpEnabled = ipv4Mode === '1';

            // Find DHCP info message
            const $dhcpInfoMessage = $(`.dhcp-info-message-${interfaceId}`);

            if (isDhcpEnabled) {
                // DHCP enabled -> show DHCP info message
                $dhcpInfoMessage.show();
            } else {
                // DHCP disabled -> hide DHCP info message
                $dhcpInfoMessage.hide();
            }

            // Update IP address group visibility (hide when DHCP on, show when off)
            networks.toggleDisabledFieldClass();

            // Update dual-stack NAT logic when IPv4 mode changes
            networks.updateDualStackNatLogic();
        });

        // Trigger initial TAB icon update for checked radio button
        const $checkedRadio = $('input[name="internet_interface"]:checked');
        if ($checkedRadio.length > 0) {
            $checkedRadio.trigger('change');
        }

        // Apply initial disabled state for DHCP-enabled interfaces
        // Call after all dropdowns are created
        networks.toggleDisabledFieldClass();

        // Re-save initial form values and re-bind event handlers for dynamically created inputs
        // This is essential for form change detection to work with dynamic tabs
        if (Form.enableDirrity) {
            // Override Form methods to manually collect all field values (including from tabs)
            const originalSaveInitialValues = Form.saveInitialValues;
            const originalCheckValues = Form.checkValues;

            Form.saveInitialValues = function() {
                // Get values from Fomantic UI (may miss dynamically created tab fields)
                const fomanticValues = networks.$formObj.form('get values');

                // Manually collect all field values to catch fields that Fomantic UI misses
                const manualValues = {};
                networks.$formObj.find('input, select, textarea').each(function() {
                    const $field = $(this);
                    const name = $field.attr('name') || $field.attr('id');
                    if (name) {
                        if ($field.attr('type') === 'checkbox') {
                            manualValues[name] = $field.is(':checked');
                        } else if ($field.attr('type') === 'radio') {
                            if ($field.is(':checked')) {
                                manualValues[name] = $field.val();
                            }
                        } else {
                            manualValues[name] = $field.val();
                        }
                    }
                });

                // Merge both (manual values override Fomantic values for fields that exist in both)
                Form.oldFormValues = Object.assign({}, fomanticValues, manualValues);
            };

            Form.checkValues = function() {
                // Get values from Fomantic UI
                const fomanticValues = networks.$formObj.form('get values');

                // Manually collect all field values
                const manualValues = {};
                networks.$formObj.find('input, select, textarea').each(function() {
                    const $field = $(this);
                    const name = $field.attr('name') || $field.attr('id');
                    if (name) {
                        if ($field.attr('type') === 'checkbox') {
                            manualValues[name] = $field.is(':checked');
                        } else if ($field.attr('type') === 'radio') {
                            if ($field.is(':checked')) {
                                manualValues[name] = $field.val();
                            }
                        } else {
                            manualValues[name] = $field.val();
                        }
                    }
                });

                // Merge both
                const newFormValues = Object.assign({}, fomanticValues, manualValues);

                if (JSON.stringify(Form.oldFormValues) === JSON.stringify(newFormValues)) {
                    Form.$submitButton.addClass('disabled');
                    Form.$dropdownSubmit.addClass('disabled');
                } else {
                    Form.$submitButton.removeClass('disabled');
                    Form.$dropdownSubmit.removeClass('disabled');
                }
            };

            if (typeof Form.saveInitialValues === 'function') {
                Form.saveInitialValues();
            }
            if (typeof Form.setEvents === 'function') {
                Form.setEvents();
            }
        }
    },

    /**
     * Create form for existing interface
     * @param {Object} iface - Interface data
     * @param {boolean} isActive - Whether this tab is active
     * @param {string} deleteButton - HTML for delete button
     * @param {boolean} isDocker - Whether running in Docker environment
     */
    createInterfaceForm(iface, isActive, deleteButton, isDocker = false) {
        const id = iface.id;
        const isInternetInterface = iface.internet || false;

        // DNS/Gateway fields visibility
        const dnsGatewayVisible = isInternetInterface ? '' : 'style="display:none;"';

        // Readonly/Placeholder logic for DHCP-controlled fields
        const dhcpDisabled = isDocker || iface.vlanid > 0;
        const dhcpChecked = isDocker || (iface.vlanid > 0 ? false : iface.dhcp);

        // IPv4 placeholders when DHCP enabled
        const hostnamePlaceholder = dhcpChecked ? globalTranslate.nw_PlaceholderDhcpHostname : 'mikopbx';
        const primaryDnsPlaceholder = dhcpChecked ? `${globalTranslate.nw_PlaceholderDhcpDns} ${iface.currentPrimarydns || iface.primarydns || '8.8.8.8'}` : '8.8.8.8';
        const secondaryDnsPlaceholder = dhcpChecked ? `${globalTranslate.nw_PlaceholderDhcpDns} ${iface.currentSecondarydns || iface.secondarydns || '8.8.4.4'}` : '8.8.4.4';

        // IPv6 DNS placeholders (always editable)
        const ipv6PrimaryDnsPlaceholder = globalTranslate.nw_PlaceholderIPv6Dns;
        const ipv6SecondaryDnsPlaceholder = globalTranslate.nw_PlaceholderIPv6Dns;

        return `
            <div class="ui bottom attached tab segment ${isActive ? 'active' : ''}" data-tab="${id}">
                <input type="hidden" name="interface_${id}" value="${iface.interface}" />

                <!-- Common Settings Section (outside columns) -->
                ${isDocker ? `
                <input type="hidden" name="name_${id}" value="${SecurityUtils.escapeHtml(iface.name)}" />
                <input type="hidden" name="internet_interface" value="${id}" />
                <input type="hidden" name="dhcp_${id}" value="on" />
                <input type="hidden" name="ipaddr_${id}" value="${iface.ipaddr || ''}" />
                <input type="hidden" name="subnet_${id}" value="${iface.subnet || '24'}" />
                ` : `
                <div class="field">
                    <label>${globalTranslate.nw_InterfaceName}</label>
                    <div class="field max-width-400">
                        <input type="text" name="name_${id}" value="${SecurityUtils.escapeHtml(iface.name)}" />
                    </div>
                </div>

                <div class="field">
                    <div class="ui segment">
                        <div class="ui toggle checkbox internet-radio" id="internet-${id}-radio">
                            <input type="radio" name="internet_interface" value="${id}" ${isInternetInterface ? 'checked' : ''} />
                            <label><i class="globe icon"></i> ${globalTranslate.nw_InternetInterface}</label>
                        </div>
                    </div>
                </div>

                <div class="field">
                    <label>${globalTranslate.nw_VlanID}</label>
                    <div class="field max-width-100">
                        <input type="number" name="vlanid_${id}" value="${iface.vlanid || '0'}" />
                    </div>
                </div>
                `}

                <!-- Two Column Grid: IPv4 (left) and IPv6 (right) -->
                <div class="ui two column stackable grid">

                    <!-- IPv4 Configuration Column -->
                    <div class="column">
                        <h4 class="ui dividing header">
                            <i class="globe icon"></i>
                            <div class="content">
                                ${globalTranslate.nw_IPv4Configuration}
                            </div>
                        </h4>

                        ${isDocker ? '' : `
                        <div class="field">
                            <label>${globalTranslate.nw_IPv4Mode}</label>
                            <div class="field max-width-400">
                                <input type="hidden" id="ipv4_mode_${id}" name="ipv4_mode_${id}" value="${dhcpChecked ? '1' : '0'}" />
                            </div>
                        </div>
                        `}

                        <input type="hidden" name="notdhcp_${id}" id="not-dhcp-${id}"/>

                        ${isDocker ? '' : `
                        <div class="fields" id="ip-address-group-${id}">
                            <div class="field">
                                <label>${globalTranslate.nw_IPAddress}</label>
                                <div class="field max-width-400">
                                    <input type="text" class="ipaddress" name="ipaddr_${id}" value="${iface.ipaddr || ''}" />
                                </div>
                            </div>
                            <div class="field">
                                <label>${globalTranslate.nw_NetworkMask}</label>
                                <div class="field max-width-400">
                                    <input type="hidden" id="subnet_${id}" name="subnet_${id}" value="${iface.subnet || ''}" />
                                </div>
                            </div>
                        </div>
                        `}

                        ${isDocker ? '' : `
                        <div class="ipv4-gateway-field-${id}" style="display: ${isInternetInterface && !dhcpChecked ? 'block' : 'none'};">
                            <div class="field">
                                <label>${globalTranslate.nw_Gateway}</label>
                                <div class="field max-width-400">
                                    <input type="text" class="ipaddress" name="gateway_${id}" value="${iface.gateway || ''}" placeholder="192.168.1.1" />
                                </div>
                            </div>
                        </div>
                        `}

                        <!-- IPv4 Internet Settings (only if Internet interface) -->
                        <div class="ipv4-internet-settings-${id}" ${dnsGatewayVisible}>
                            <div class="ui horizontal divider">${globalTranslate.nw_InternetIPv4}</div>

                            <div class="field">
                                <label>${globalTranslate.nw_PrimaryDNS}</label>
                                <div class="field max-width-400">
                                    <input type="text" class="ipaddress" name="primarydns_${id}" value="${iface.currentPrimarydns || iface.primarydns || ''}" placeholder="${primaryDnsPlaceholder}" />
                                </div>
                            </div>

                            <div class="field">
                                <label>${globalTranslate.nw_SecondaryDNS}</label>
                                <div class="field max-width-400">
                                    <input type="text" class="ipaddress" name="secondarydns_${id}" value="${iface.currentSecondarydns || iface.secondarydns || ''}" placeholder="${secondaryDnsPlaceholder}" />
                                </div>
                            </div>
                        </div>

                        <div class="ui hidden divider"></div>

                        <div class="dhcp-info-message-${id}" style="display: ${dhcpChecked && !isDocker ? 'block' : 'none'};">
                            <div class="ui compact info message">
                                <div class="content">
                                    <div class="header">${globalTranslate.nw_DHCPInfoHeader}</div>
                                    <ul class="list" style="margin-top: 0.5em;">
                                        <li>${globalTranslate.nw_DHCPInfoIP}: <strong>${iface.currentIpaddr || iface.ipaddr || 'N/A'}</strong></li>
                                        <li>${globalTranslate.nw_DHCPInfoSubnet}: <strong>/${iface.currentSubnet || iface.subnet || 'N/A'}</strong></li>
                                        <li>${globalTranslate.nw_DHCPInfoGateway}: <strong>${iface.currentGateway || iface.gateway || 'N/A'}</strong></li>
                                        <li>${globalTranslate.nw_DHCPInfoDNS}: <strong>${iface.primarydns || 'N/A'}${iface.secondarydns ? ', ' + iface.secondarydns : ''}</strong></li>
                                        ${iface.domain ? `<li>${globalTranslate.nw_DHCPInfoDomain}: <strong>${iface.domain}</strong></li>` : ''}
                                    </ul>
                                </div>
                            </div>
                        </div>

                        ${isDocker ? `
                        <div class="docker-info-message-${id}">
                            <div class="ui compact info message">
                                <div class="content">
                                    <div class="header">${globalTranslate.nw_DockerIPv4Info || 'Current IPv4 Configuration'}</div>
                                    <ul class="list" style="margin-top: 0.5em;">
                                        <li>${globalTranslate.nw_DHCPInfoIP}: <strong>${iface.currentIpaddr || iface.ipaddr || 'N/A'}</strong></li>
                                        <li>${globalTranslate.nw_DHCPInfoSubnet}: <strong>/${iface.currentSubnet || iface.subnet || 'N/A'}</strong></li>
                                        <li>${globalTranslate.nw_DHCPInfoGateway}: <strong>${iface.currentGateway || iface.gateway || 'N/A'}</strong></li>
                                    </ul>
                                    <p style="margin-top: 0.5em;"><i class="info circle icon"></i>${globalTranslate.nw_DockerIPv4InfoNote || 'Network settings are managed by Docker runtime. Only DNS servers can be configured.'}</p>
                                </div>
                            </div>
                        </div>
                        ` : ''}
                    </div>

                    <!-- IPv6 Configuration Column -->
                    <div class="column">
                        <h4 class="ui dividing header">
                            <i class="world icon"></i>
                            <div class="content">
                                ${globalTranslate.nw_IPv6Configuration}
                            </div>
                        </h4>

                        <div class="field">
                            <label>${globalTranslate.nw_IPv6Mode}</label>
                            <div class="field max-width-400">
                                <input type="hidden" id="ipv6_mode_${id}" name="ipv6_mode_${id}" value="${iface.ipv6_mode || '0'}" />
                            </div>
                        </div>

                        <!-- Hidden field to store current auto-configured IPv6 address -->
                        <input type="hidden" id="current-ipv6addr-${id}" value="${iface.currentIpv6addr || ''}" />

                        <div class="ipv6-manual-fields-${id}" style="display: none;">
                            <div class="field">
                                <label>${globalTranslate.nw_IPv6Address}</label>
                                <div class="field max-width-600">
                                    <input type="text" class="ipv6address" name="ipv6addr_${id}" value="${iface.ipv6addr || ''}" placeholder="fd00::1" />
                                </div>
                            </div>
                            <div class="field">
                                <label>${globalTranslate.nw_IPv6Subnet}</label>
                                <div class="field max-width-400">
                                    <input type="hidden" id="ipv6_subnet_${id}" name="ipv6_subnet_${id}" value="${iface.ipv6_subnet || '64'}" />
                                </div>
                            </div>
                            <div class="field" ${dnsGatewayVisible}>
                                <label>${globalTranslate.nw_IPv6Gateway}</label>
                                <div class="field max-width-600">
                                    <input type="text" class="ipv6address" name="ipv6_gateway_${id}" value="${iface.ipv6_gateway || ''}" placeholder="fe80::1" />
                                </div>
                            </div>
                        </div>

                        <!-- IPv6 Internet Settings (only if Internet interface) -->
                        <div class="ipv6-internet-settings-${id}" ${dnsGatewayVisible}>
                            <div class="ui horizontal divider">${globalTranslate.nw_InternetIPv6}</div>

                            <div class="field ipv6-primarydns-field-${id}">
                                <label>${globalTranslate.nw_IPv6PrimaryDNS}</label>
                                <div class="field max-width-400">
                                    <input type="text" class="ipv6address" name="primarydns6_${id}" value="${iface.currentPrimarydns6 || iface.primarydns6 || ''}" placeholder="${ipv6PrimaryDnsPlaceholder}" />
                                </div>
                            </div>

                            <div class="field ipv6-secondarydns-field-${id}">
                                <label>${globalTranslate.nw_IPv6SecondaryDNS}</label>
                                <div class="field max-width-400">
                                    <input type="text" class="ipv6address" name="secondarydns6_${id}" value="${iface.currentSecondarydns6 || iface.secondarydns6 || ''}" placeholder="${ipv6SecondaryDnsPlaceholder}" />
                                </div>
                            </div>
                        </div>

                        <div class="ui hidden divider"></div>

                        <div class="ipv6-auto-info-message-${id}" style="display: ${iface.ipv6_mode === '1' ? 'block' : 'none'};">
                            <div class="ui compact info message">
                                <div class="content">
                                    <div class="header">${globalTranslate.nw_IPv6AutoInfoHeader}</div>
                                    <ul class="list" style="margin-top: 0.5em;">
                                        <li>${globalTranslate.nw_IPv6AutoInfoAddress}: <strong>${iface.currentIpv6addr || iface.ipv6addr || 'Autoconfigured'}</strong></li>
                                        <li>${globalTranslate.nw_IPv6AutoInfoPrefix}: <strong>/${iface.currentIpv6_subnet || iface.ipv6_subnet || '64'}</strong></li>
                                        ${(iface.currentIpv6_gateway || iface.ipv6_gateway) ? `<li>${globalTranslate.nw_IPv6AutoInfoGateway}: <strong>${iface.currentIpv6_gateway || iface.ipv6_gateway}</strong></li>` : ''}
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                ${deleteButton}
            </div>
        `;
    },

    /**
     * Create form for new VLAN template
     */
    createTemplateForm(template, interfaces) {
        const id = 0;

        return `
            <div class="ui bottom attached tab segment" data-tab="${id}">
                <div class="field">
                    <label>${globalTranslate.nw_SelectInterface}</label>
                    <div class="field max-width-400">
                        <input type="hidden" name="interface_${id}" id="interface_${id}" />
                    </div>
                </div>

                <div class="field">
                    <label>${globalTranslate.nw_InterfaceName}</label>
                    <div class="field max-width-400">
                        <input type="text" name="name_${id}" id="name_${id}" value="" />
                    </div>
                </div>

                <div class="field">
                    <div class="ui segment">
                        <div class="ui toggle checkbox dhcp-checkbox" id="dhcp-${id}-checkbox">
                            <input type="checkbox" name="dhcp_${id}" checked />
                            <label>${globalTranslate.nw_UseDHCP}</label>
                        </div>
                    </div>
                </div>

                <div class="field">
                    <label>${globalTranslate.nw_IPv4Mode}</label>
                    <div class="field max-width-400">
                        <input type="hidden" id="ipv4_mode_${id}" name="ipv4_mode_${id}" value="1" />
                    </div>
                </div>

                <input type="hidden" name="notdhcp_${id}" id="not-dhcp-${id}"/>

                <div class="fields" id="ip-address-group-${id}">
                    <div class="field">
                        <label>${globalTranslate.nw_IPAddress}</label>
                        <div class="field max-width-400">
                            <input type="text" class="ipaddress" name="ipaddr_${id}" value="" />
                        </div>
                    </div>
                    <div class="field">
                        <label>${globalTranslate.nw_NetworkMask}</label>
                        <div class="field max-width-400">
                            <input type="hidden" id="subnet_${id}" name="subnet_${id}" value="24" />
                        </div>
                    </div>
                </div>

                <div class="field">
                    <label>${globalTranslate.nw_VlanID}</label>
                    <div class="field max-width-100">
                        <input type="number" name="vlanid_${id}" value="4095" />
                    </div>
                </div>
            </div>
        `;
    },

    /**
     * Get IPv6 subnet prefix options array for DynamicDropdownBuilder
     * @returns {Array} Array of IPv6 subnet prefix options (/1 to /128)
     */
    getIpv6SubnetOptionsArray() {
        const options = [];
        // Generate /1 to /128 (common: /64, /48, /56, /128)
        for (let i = 128; i >= 1; i--) {
            let description = `/${i}`;
            // Add descriptions for common prefixes
            if (i === 128) description += ' (Single host)';
            else if (i === 64) description += ' (Standard subnet)';
            else if (i === 56) description += ' (Small network)';
            else if (i === 48) description += ' (Large network)';
            else if (i === 32) description += ' (ISP assignment)';

            options.push({
                value: i.toString(),
                text: description
            });
        }
        return options;
    },

    /**
     * Get subnet mask options array for DynamicDropdownBuilder
     * @returns {Array} Array of subnet mask options
     */
    getSubnetOptionsArray() {
        // Network masks from Cidr::getNetMasks() (krsort SORT_NUMERIC)
        return [
            {value: '32', text: '32 - 255.255.255.255'},
            {value: '31', text: '31 - 255.255.255.254'},
            {value: '30', text: '30 - 255.255.255.252'},
            {value: '29', text: '29 - 255.255.255.248'},
            {value: '28', text: '28 - 255.255.255.240'},
            {value: '27', text: '27 - 255.255.255.224'},
            {value: '26', text: '26 - 255.255.255.192'},
            {value: '25', text: '25 - 255.255.255.128'},
            {value: '24', text: '24 - 255.255.255.0'},
            {value: '23', text: '23 - 255.255.254.0'},
            {value: '22', text: '22 - 255.255.252.0'},
            {value: '21', text: '21 - 255.255.248.0'},
            {value: '20', text: '20 - 255.255.240.0'},
            {value: '19', text: '19 - 255.255.224.0'},
            {value: '18', text: '18 - 255.255.192.0'},
            {value: '17', text: '17 - 255.255.128.0'},
            {value: '16', text: '16 - 255.255.0.0'},
            {value: '15', text: '15 - 255.254.0.0'},
            {value: '14', text: '14 - 255.252.0.0'},
            {value: '13', text: '13 - 255.248.0.0'},
            {value: '12', text: '12 - 255.240.0.0'},
            {value: '11', text: '11 - 255.224.0.0'},
            {value: '10', text: '10 - 255.192.0.0'},
            {value: '9', text: '9 - 255.128.0.0'},
            {value: '8', text: '8 - 255.0.0.0'},
            {value: '7', text: '7 - 254.0.0.0'},
            {value: '6', text: '6 - 252.0.0.0'},
            {value: '5', text: '5 - 248.0.0.0'},
            {value: '4', text: '4 - 240.0.0.0'},
            {value: '3', text: '3 - 224.0.0.0'},
            {value: '2', text: '2 - 192.0.0.0'},
            {value: '1', text: '1 - 128.0.0.0'},
            {value: '0', text: '0 - 0.0.0.0'},
        ];
    },

    /**
     * Populate form with configuration data
     */
    populateForm(data) {
        // WHY: Both Docker and non-Docker now use interface tabs
        // Docker has restrictions: DHCP locked, IP/subnet/VLAN readonly, DNS editable
        networks.createInterfaceTabs(data, data.isDocker || false);

        // Populate global hostname from first interface (single value for all interfaces)
        if (data.interfaces && data.interfaces.length > 0) {
            const firstInterface = data.interfaces[0];
            const hostname = firstInterface.currentHostname || firstInterface.hostname || '';
            $('#global-hostname').val(hostname);
        }

        // Set NAT settings
        if (data.nat) {
            // Boolean values from API
            if (data.nat.usenat) {
                $('#usenat-checkbox').checkbox('check');
            } else {
                $('#usenat-checkbox').checkbox('uncheck');
            }
            networks.$formObj.form('set value', 'extipaddr', data.nat.extipaddr || '');
            networks.$formObj.form('set value', 'exthostname', data.nat.exthostname || '');

            // autoUpdateExternalIp boolean (field name from the form)
            const $autoUpdateCheckbox = networks.$formObj.find('input[name="autoUpdateExternalIp"]').parent('.checkbox');
            if ($autoUpdateCheckbox.length > 0) {
                if (data.nat.AUTO_UPDATE_EXTERNAL_IP || data.nat.autoUpdateExternalIp) {
                    $autoUpdateCheckbox.checkbox('check');
                } else {
                    $autoUpdateCheckbox.checkbox('uncheck');
                }
            }
        }

        // Set port settings
        if (data.ports) {
            // WHY: No mapping needed - API returns keys matching form field names
            // (e.g., 'externalSIPPort' from PbxSettings::EXTERNAL_SIP_PORT constant)
            Object.keys(data.ports).forEach(key => {
                const value = data.ports[key];
                networks.$formObj.form('set value', key, value);
            });

            // Update the NAT help text and labels with actual port values
            networks.updateNATHelpText(data.ports);
            networks.updatePortLabels(data.ports);
        }

        // Set additional settings
        if (data.settings) {
            Object.keys(data.settings).forEach(key => {
                networks.$formObj.form('set value', key, data.settings[key]);
            });
        }

        // Store available interfaces for static routes FIRST (before loading routes)
        if (data.availableInterfaces) {
            StaticRoutesManager.availableInterfaces = data.availableInterfaces;
        }

        // Load static routes AFTER availableInterfaces are set
        if (data.staticRoutes) {
            StaticRoutesManager.loadRoutes(data.staticRoutes);
        }

        // Re-initialize dirty checking after population is complete
        // This ensures the button is disabled and all dynamically created fields are tracked
        if (Form.enableDirrity) {
            Form.initializeDirrity();
        }
    },
};

/**
 * Custom form validation rule for checking if the value is a valid IP address.
 * @param {string} value - The value to validate as an IP address.
 * @returns {boolean} - True if the value is a valid IP address, false otherwise.
 */
$.fn.form.settings.rules.ipaddr = (value) => {
    let result = true;
    const f = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (f == null) {
        result = false;
    } else {
        for (let i = 1; i < 5; i += 1) {
            const a = f[i];
            if (a > 255) {
                result = false;
            }
        }
        if (f[5] > 32) {
            result = false;
        }
    }
    return result;
};

/**
 * Custom form validation rule for checking if the value is a valid IPv6 address.
 * @param {string} value - The value to validate as an IPv6 address.
 * @returns {boolean} - True if the value is a valid IPv6 address, false otherwise.
 */
$.fn.form.settings.rules.ipv6addr = (value) => {
    // IPv6 regex pattern
    // Supports full form, compressed form (::), IPv4-mapped (::ffff:192.0.2.1), link-local (fe80::1%eth0)
    const ipv6Pattern = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
    return ipv6Pattern.test(value);
};

/**
 * Custom form validation rule for checking if the value is a valid IP address (IPv4 or IPv6).
 * @param {string} value - The value to validate as an IP address.
 * @returns {boolean} - True if the value is a valid IPv4 or IPv6 address, false otherwise.
 */
$.fn.form.settings.rules.ipaddress = (value) => {
    return $.fn.form.settings.rules.ipaddr(value) || $.fn.form.settings.rules.ipv6addr(value);
};

/**
 * Custom form validation rule for checking if the value is a valid IP address with an optional port.
 * @param {string} value - The value to validate as an IP address with an optional port.
 * @returns {boolean} - True if the value is a valid IP address with an optional port, false otherwise.
 */
$.fn.form.settings.rules.ipaddrWithPortOptional = (value) => {
    let result = true;
    const f = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(:[0-9]+)?$/);
    if (f == null) {
        result = false;
    } else {
        for (let i = 1; i < 5; i += 1) {
            const a = f[i];
            if (a > 255) {
                result = false;
            }
        }
        if (f[5] > 32) {
            result = false;
        }
    }
    return result;
};


/**
 * Custom form validation rule for checking if the VLAN ID is unique for a given interface.
 * @param {string} vlanValue - The value of the VLAN ID input field.
 * @param {string} param - The parameter for the rule.
 * @returns {boolean} - True if the VLAN ID is unique for the interface, false otherwise.
 */
$.fn.form.settings.rules.checkVlan = (vlanValue, param) => {
    let result = true;
    const vlansArray = {};
    const allValues = networks.$formObj.form('get values');
    if (allValues.interface_0 !== undefined && allValues.interface_0 > 0) {
        const newEthName = allValues[`interface_${allValues.interface_0}`];
        vlansArray[newEthName] = [allValues.vlanid_0];
        if (allValues.vlanid_0 === '') {
            result = false;
        }
    }
    $.each(allValues, (index, value) => {
        if (index === 'interface_0' || index === 'vlanid_0') return;
        if (index.indexOf('vlanid') >= 0) {
            const ethName = allValues[`interface_${index.split('_')[1]}`];
            if ($.inArray(value, vlansArray[ethName]) >= 0
                && vlanValue === value
                && param === index.split('_')[1]) {
                result = false;
            } else {
                if (!(ethName in vlansArray)) {
                    vlansArray[ethName] = [];
                }
                vlansArray[ethName].push(value);
            }
        }
    });
    return result;
};

// DHCP validation rule removed - DHCP checkbox is disabled for VLAN interfaces, no validation needed

/**
 * Custom form validation rule for checking the presence of external IP host information.
 * @returns {boolean} - True if the external IP host information is provided when NAT is enabled, false otherwise.
 */
$.fn.form.settings.rules.extenalIpHost = () => {
    const allValues = networks.$formObj.form('get values');
    if (allValues.usenat === 'on') {
        // Get unmasked value for extipaddr (inputmask may return "_._._._" for empty)
        const extipaddr = networks.$extipaddr.inputmask('unmaskedvalue') || '';
        const exthostname = (allValues.exthostname || '').trim();
        if (exthostname === '' && extipaddr === '') {
            return false;
        }
    }
    return true;
};

/**
 * Custom form validation rule for checking if value is a valid hostname
 * @param {string} value - The value to validate as hostname
 * @returns {boolean} - True if valid hostname, false otherwise
 */
$.fn.form.settings.rules.validHostname = (value) => {
    if (!value || value === '') {
        return true; // Empty is handled by extenalIpHost rule
    }

    // RFC 952/RFC 1123 hostname validation
    // - Labels separated by dots
    // - Each label 1-63 chars
    // - Only alphanumeric and hyphens
    // - Cannot start/end with hyphen
    // - Total length max 253 chars
    const hostnameRegex = /^(?=.{1,253}$)(?!-)[a-zA-Z0-9-]{1,63}(?<!-)(\.[a-zA-Z0-9-]{1,63}(?<!-))*$/;
    return hostnameRegex.test(value);
};


/**
 * Static Routes Manager Module
 *
 * Manages static route configuration when multiple network interfaces exist
 */
const StaticRoutesManager = {
    /**
     * jQuery wrappers — resolved in initialize() to avoid module-load
     * `$ is not defined` (Sentry MIKOPBX-MG9 / issue #1054).
     */
    $table: null,
    $section: null,
    $addButton: null,
    $tableContainer: null,
    $emptyPlaceholder: null,
    routes: [],
    availableInterfaces: [], // Will be populated from REST API

    /**
     * Initialize static routes management
     */
    initialize() {
        // Cache elements
        StaticRoutesManager.$table = $('#static-routes-table');
        StaticRoutesManager.$section = $('#static-routes-section');
        StaticRoutesManager.$addButton = $('#add-new-route');
        StaticRoutesManager.$emptyPlaceholder = $('#static-routes-empty-placeholder');
        StaticRoutesManager.$tableContainer = $('#static-routes-table-container');

        // Hide section if less than 2 interfaces
        StaticRoutesManager.updateVisibility();

        // Initialize drag-and-drop
        StaticRoutesManager.initializeDragAndDrop();

        // Add button handler
        StaticRoutesManager.$addButton.on('click', (e) => {
            e.preventDefault();
            StaticRoutesManager.addRoute();
        });

        // Add first route button handler (in empty placeholder)
        $(document).on('click', '#add-first-route-button', (e) => {
            e.preventDefault();
            StaticRoutesManager.addRoute();
        });

        // Delete button handler (delegated)
        StaticRoutesManager.$table.on('click', '.delete-route-button', (e) => {
            e.preventDefault();
            $(e.target).closest('tr').remove();
            StaticRoutesManager.updatePriorities();
            StaticRoutesManager.updateEmptyState();
            Form.dataChanged();
        });

        // Copy button handler (delegated)
        StaticRoutesManager.$table.on('click', '.copy-route-button', (e) => {
            e.preventDefault();
            const $sourceRow = $(e.target).closest('tr');
            StaticRoutesManager.copyRoute($sourceRow);
        });

        // Input change handlers
        StaticRoutesManager.$table.on('input change', '.network-input, .gateway-input, .description-input', () => {
            Form.dataChanged();
        });

        // Paste handlers for IP address fields (enable clipboard paste with inputmask)
        StaticRoutesManager.$table.on('paste', '.network-input, .gateway-input', function(e) {
            e.preventDefault();

            // Get pasted data from clipboard
            let pastedData = '';
            if (e.originalEvent && e.originalEvent.clipboardData && e.originalEvent.clipboardData.getData) {
                pastedData = e.originalEvent.clipboardData.getData('text');
            } else if (e.clipboardData && e.clipboardData.getData) {
                pastedData = e.clipboardData.getData('text');
            } else if (window.clipboardData && window.clipboardData.getData) {
                pastedData = window.clipboardData.getData('text'); // For IE
            }

            // Clean the pasted data (remove extra spaces, keep only valid IP characters)
            const cleanedData = pastedData.trim().replace(/[^0-9.]/g, '');

            // Get the input element
            const $input = $(this);

            // Temporarily remove mask
            $input.inputmask('remove');

            // Set the cleaned value
            $input.val(cleanedData);

            // Reapply the mask after a short delay
            setTimeout(() => {
                $input.inputmask({alias: 'ip', placeholder: '_'});
                $input.trigger('input');
                Form.dataChanged();
            }, 10);
        });
    },

    /**
     * Initialize or reinitialize drag-and-drop functionality
     */
    initializeDragAndDrop() {
        // Destroy existing tableDnD if it exists
        if (StaticRoutesManager.$table.data('tableDnD')) {
            StaticRoutesManager.$table.tableDnDUpdate();
        }

        // Initialize drag-and-drop
        StaticRoutesManager.$table.tableDnD({
            onDrop: () => {
                StaticRoutesManager.updatePriorities();
                Form.dataChanged();
            },
            dragHandle: '.dragHandle'
        });
    },

    /**
     * Update visibility of static routes section.
     * Section is hidden by default in Volt template; show it once JS is ready.
     * Docker hiding is handled separately via the parent .do-not-show-if-docker wrapper.
     */
    updateVisibility() {
        StaticRoutesManager.$section.show();
    },

    /**
     * Copy a route row (create duplicate)
     * @param {jQuery} $sourceRow - Source row to copy
     */
    copyRoute($sourceRow) {
        const routeId = $sourceRow.attr('data-route-id');
        const subnetDropdownId = `subnet-route-${routeId}`;
        const interfaceDropdownId = `interface-route-${routeId}`;

        // Collect data from source row
        const routeData = {
            network: $sourceRow.find('.network-input').val(),
            subnet: $(`#${subnetDropdownId}`).val(),
            gateway: $sourceRow.find('.gateway-input').val(),
            interface: $(`#${interfaceDropdownId}`).val() || '',
            description: $sourceRow.find('.description-input').val()
        };

        // Add new route with copied data
        StaticRoutesManager.addRoute(routeData);

        // Reinitialize drag-and-drop after adding route
        StaticRoutesManager.initializeDragAndDrop();
    },

    /**
     * Update empty state visibility
     */
    updateEmptyState() {
        const $existingRows = $('.route-row');
        if ($existingRows.length === 0) {
            // Show empty placeholder, hide table container
            StaticRoutesManager.$emptyPlaceholder.show();
            StaticRoutesManager.$tableContainer.hide();
        } else {
            // Hide empty placeholder, show table container
            StaticRoutesManager.$emptyPlaceholder.hide();
            StaticRoutesManager.$tableContainer.show();
        }
    },

    /**
     * Add a new route row
     * @param {Object} routeData - Route data (optional)
     */
    addRoute(routeData = null) {
        const $template = $('.route-row-template').last();
        const $newRow = $template.clone(true);
        const routeId = routeData?.id || `new_${Date.now()}`;

        $newRow
            .removeClass('route-row-template')
            .addClass('route-row')
            .attr('data-route-id', routeId)
            .show();

        // Set values if provided
        if (routeData) {
            $newRow.find('.network-input').val(routeData.network);
            $newRow.find('.gateway-input').val(routeData.gateway);
            $newRow.find('.description-input').val(routeData.description || '');
        }

        // Add to table
        const $existingRows = $('.route-row');
        if ($existingRows.length === 0) {
            $template.after($newRow);
        } else {
            $existingRows.last().after($newRow);
        }

        // Initialize subnet dropdown for this row
        StaticRoutesManager.initializeSubnetDropdown($newRow, routeData?.subnet || '24');

        // Initialize interface dropdown for this row
        StaticRoutesManager.initializeInterfaceDropdown($newRow, routeData?.interface || '');

        // Initialize inputmask for IP address fields
        $newRow.find('.ipaddress').inputmask({alias: 'ip', placeholder: '_'});

        StaticRoutesManager.updatePriorities();
        StaticRoutesManager.updateEmptyState();
        Form.dataChanged();
    },

    /**
     * Initialize subnet dropdown for a route row
     * @param {jQuery} $row - Row element
     * @param {string} selectedValue - Selected subnet value
     */
    initializeSubnetDropdown($row, selectedValue) {
        const $container = $row.find('.subnet-dropdown-container');
        const dropdownId = `subnet-route-${$row.attr('data-route-id')}`;

        $container.html(`<input type="hidden" id="${dropdownId}" />`);

        DynamicDropdownBuilder.buildDropdown(dropdownId,
            { [dropdownId]: selectedValue },
            {
                staticOptions: networks.getSubnetOptionsArray(),
                placeholder: globalTranslate.nw_SelectNetworkMask,
                allowEmpty: false,
                additionalClasses: ['search'],
                onChange: () => Form.dataChanged()
            }
        );
    },

    /**
     * Initialize interface dropdown for a route row
     * @param {jQuery} $row - Row element
     * @param {string} selectedValue - Selected interface value (empty string = auto)
     */
    initializeInterfaceDropdown($row, selectedValue) {
        const $container = $row.find('.interface-dropdown-container');
        const dropdownId = `interface-route-${$row.attr('data-route-id')}`;

        $container.html(`<input type="hidden" id="${dropdownId}" />`);

        // Build dropdown options: "Auto" + available interfaces
        const options = [
            { value: '', text: globalTranslate.nw_Auto },
            ...StaticRoutesManager.availableInterfaces.map(iface => ({
                value: iface.value,
                text: iface.label
            }))
        ];

        // Prepare form data for DynamicDropdownBuilder
        const formData = {};
        formData[dropdownId] = selectedValue || ''; // Ensure we pass empty string for "Auto"

        DynamicDropdownBuilder.buildDropdown(dropdownId,
            formData,
            {
                staticOptions: options,
                placeholder: globalTranslate.nw_SelectInterface,
                allowEmpty: false,
                onChange: () => Form.dataChanged()
            }
        );
    },

    /**
     * Update route priorities based on table order
     */
    updatePriorities() {
        $('.route-row').each((index, row) => {
            $(row).attr('data-priority', index + 1);
        });
    },

    /**
     * Load routes from data
     * @param {Array} routesData - Array of route objects
     */
    loadRoutes(routesData) {
        // Clear existing routes
        $('.route-row').remove();

        // Add each route
        if (routesData && routesData.length > 0) {
            routesData.forEach(route => {
                StaticRoutesManager.addRoute(route);
            });
        } else {
            // Show empty state if no routes
            StaticRoutesManager.updateEmptyState();
        }

        // Reinitialize drag-and-drop after adding routes
        StaticRoutesManager.initializeDragAndDrop();
    },

    /**
     * Collect routes from table
     * @returns {Array} Array of route objects
     */
    collectRoutes() {
        const routes = [];
        $('.route-row').each((index, row) => {
            const $row = $(row);
            const routeId = $row.attr('data-route-id');
            const subnetDropdownId = `subnet-route-${routeId}`;
            const interfaceDropdownId = `interface-route-${routeId}`;

            routes.push({
                id: routeId.startsWith('new_') ? null : routeId,
                network: $row.find('.network-input').val(),
                subnet: $(`#${subnetDropdownId}`).val(),
                gateway: $row.find('.gateway-input').val(),
                interface: $(`#${interfaceDropdownId}`).val() || '',
                description: $row.find('.description-input').val(),
                priority: index + 1
            });
        });
        return routes;
    }
};

/**
 *  Initialize network settings form on document ready
 */
$(document).ready(() => {
    networks.initialize();
});
