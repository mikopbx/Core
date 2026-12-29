"use strict";

function _toConsumableArray(arr) { return _arrayWithoutHoles(arr) || _iterableToArray(arr) || _unsupportedIterableToArray(arr) || _nonIterableSpread(); }

function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }

function _unsupportedIterableToArray(o, minLen) { if (!o) return; if (typeof o === "string") return _arrayLikeToArray(o, minLen); var n = Object.prototype.toString.call(o).slice(8, -1); if (n === "Object" && o.constructor) n = o.constructor.name; if (n === "Map" || n === "Set") return Array.from(o); if (n === "Arguments" || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray(o, minLen); }

function _iterableToArray(iter) { if (typeof Symbol !== "undefined" && iter[Symbol.iterator] != null || iter["@@iterator"] != null) return Array.from(iter); }

function _arrayWithoutHoles(arr) { if (Array.isArray(arr)) return _arrayLikeToArray(arr); }

function _arrayLikeToArray(arr, len) { if (len == null || len > arr.length) len = arr.length; for (var i = 0, arr2 = new Array(len); i < len; i++) { arr2[i] = arr[i]; } return arr2; }

function _defineProperty(obj, key, value) { if (key in obj) { Object.defineProperty(obj, key, { value: value, enumerable: true, configurable: true, writable: true }); } else { obj[key] = value; } return obj; }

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
var networks = {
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
      rules: [{
        type: 'ipaddrWithPortOptional',
        prompt: globalTranslate.nw_ValidateExtIppaddrNotRight
      }, {
        type: 'extenalIpHost',
        prompt: globalTranslate.nw_ValidateExtIppaddrOrHostIsEmpty
      }]
    },
    exthostname: {
      depends: 'usenat',
      rules: [{
        type: 'extenalIpHost',
        prompt: globalTranslate.nw_ValidateExtIppaddrOrHostIsEmpty
      }, {
        type: 'validHostname',
        prompt: globalTranslate.nw_ValidateHostnameInvalid
      }]
    }
  },

  /**
   * Initializes the network settings form.
   */
  initialize: function initialize() {
    networks.$getMyIpButton = $('#getmyip');
    networks.$formObj = $('#network-form');
    networks.$dropDowns = $('#network-form .dropdown');
    networks.$extipaddr = $('#extipaddr');
    networks.$ipaddressInput = $('.ipaddress');
    networks.$notShowOnDockerDivs = $('.do-not-show-if-docker'); // Load configuration via REST API

    networks.loadConfiguration(); // Handles the change event of the 'usenat-checkbox'.

    $('#usenat-checkbox').checkbox({
      onChange: function onChange() {
        networks.toggleDisabledFieldClass();
      }
    });
    networks.$dropDowns.dropdown(); // DHCP checkbox handlers will be bound after tabs are created dynamically

    networks.$getMyIpButton.on('click', function (e) {
      e.preventDefault();
      networks.$getMyIpButton.addClass('loading disabled');
      SysinfoAPI.getExternalIpInfo(networks.cbAfterGetExternalIp);
    }); // Delete button handler will be bound after tabs are created dynamically

    networks.$ipaddressInput.inputmask({
      alias: 'ip',
      'placeholder': '_'
    }); // Apply IP mask for external IP address field

    networks.$extipaddr.inputmask({
      alias: 'ip',
      'placeholder': '_'
    });
    networks.initializeForm(); // Initialize static routes manager

    StaticRoutesManager.initialize(); // Hide static routes section in Docker (managed via do-not-show-if-docker class)

    if (networks.$formObj.form('get value', 'is-docker') === "1") {
      networks.$notShowOnDockerDivs.hide();
    }
  },

  /**
   * Callback function executed after getting the external IP from a remote server.
   * @param {boolean|Object} response - The response received from the server. If false, indicates an error occurred.
   */
  cbAfterGetExternalIp: function cbAfterGetExternalIp(response) {
    networks.$getMyIpButton.removeClass('loading disabled');

    if (response === false || !response.result || !response.data || !response.data.ip) {
      UserMessage.showError(globalTranslate.nw_ErrorGettingExternalIp);
      return;
    }

    var currentExtIpAddr = networks.$formObj.form('get value', 'extipaddr');
    var portMatch = currentExtIpAddr.match(/:(\d+)$/);
    var port = portMatch ? ':' + portMatch[1] : '';
    var newExtIpAddr = response.data.ip + port;
    networks.$formObj.form('set value', 'extipaddr', newExtIpAddr); // Clear external hostname when getting external IP

    networks.$formObj.form('set value', 'exthostname', '');
    networks.$extipaddr.trigger('change');
  },

  /**
   * Update NAT help text with actual port values from REST API
   * Updates both standard NAT section and Dual-Stack section
   * @param {object} ports - Port configuration object from API
   */
  updateNATHelpText: function updateNATHelpText(ports) {
    // WHY: Port keys match PbxSettings constants (SIPPort, TLS_PORT, RTPPortFrom, RTPPortTo)
    // Only update if we have port values from server
    if (!ports.SIPPort || !ports.TLS_PORT || !ports.RTPPortFrom || !ports.RTPPortTo) {
      return;
    } // Update standard NAT section - SIP ports info text


    var $sipPortValues = $('#nat-help-sip-ports .port-values');

    if ($sipPortValues.length > 0) {
      var sipText = i18n('nw_NATInfo3', {
        'SIP_PORT': ports.SIPPort,
        'TLS_PORT': ports.TLS_PORT
      });
      $sipPortValues.html(sipText);
    } // Update standard NAT section - RTP ports info text


    var $rtpPortValues = $('#nat-help-rtp-ports .port-values');

    if ($rtpPortValues.length > 0) {
      var rtpText = i18n('nw_NATInfo4', {
        'RTP_PORT_FROM': ports.RTPPortFrom,
        'RTP_PORT_TO': ports.RTPPortTo
      });
      $rtpPortValues.html(rtpText);
    } // Update Dual-Stack section - SIP ports info text


    var $dualStackSipPortValues = $('#dual-stack-sip-ports .port-values');

    if ($dualStackSipPortValues.length > 0) {
      var dualStackSipText = i18n('nw_NATInfo3', {
        'SIP_PORT': ports.SIPPort,
        'TLS_PORT': ports.TLS_PORT
      });
      $dualStackSipPortValues.html(dualStackSipText);
    } // Update Dual-Stack section - RTP ports info text


    var $dualStackRtpPortValues = $('#dual-stack-rtp-ports .port-values');

    if ($dualStackRtpPortValues.length > 0) {
      var dualStackRtpText = i18n('nw_NATInfo4', {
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
  updatePortLabels: function updatePortLabels(ports) {
    // WHY: Port keys match PbxSettings constants (SIPPort, TLS_PORT)
    // Only update if we have port values from server
    if (!ports.SIPPort || !ports.TLS_PORT) {
      return;
    } // Update standard NAT section - external SIP port label


    var $sipLabel = $('#external-sip-port-label');

    if ($sipLabel.length > 0) {
      var sipLabelText = i18n('nw_PublicSIPPort', {
        'SIP_PORT': ports.SIPPort
      });
      $sipLabel.text(sipLabelText);
    } // Update standard NAT section - external TLS port label


    var $tlsLabel = $('#external-tls-port-label');

    if ($tlsLabel.length > 0) {
      var tlsLabelText = i18n('nw_PublicTLSPort', {
        'TLS_PORT': ports.TLS_PORT
      });
      $tlsLabel.text(tlsLabelText);
    } // Update Dual-Stack section - SIP port label


    var $dualStackSipLabel = $('#dual-stack-sip-port-label');

    if ($dualStackSipLabel.length > 0) {
      var dualStackSipLabelText = i18n('nw_PublicSIPPort', {
        'SIP_PORT': ports.SIPPort
      });
      $dualStackSipLabel.text(dualStackSipLabelText);
    } // Update Dual-Stack section - TLS port label


    var $dualStackTlsLabel = $('#dual-stack-tls-port-label');

    if ($dualStackTlsLabel.length > 0) {
      var dualStackTlsLabelText = i18n('nw_PublicTLSPort', {
        'TLS_PORT': ports.TLS_PORT
      });
      $dualStackTlsLabel.text(dualStackTlsLabelText);
    }
  },

  /**
   * Toggles visibility of IP address fields based on IPv4 mode dropdown state.
   */
  toggleDisabledFieldClass: function toggleDisabledFieldClass() {
    $('#eth-interfaces-menu a').each(function (index, obj) {
      var eth = $(obj).attr('data-tab');
      var $ipv4ModeDropdown = $("#ipv4_mode_".concat(eth, "-dropdown")); // In Docker mode, the IPv4 mode dropdown is not rendered.
      // Default to DHCP enabled so IP validation is skipped (Docker manages networking).

      var ipv4Mode = $ipv4ModeDropdown.length > 0 ? $ipv4ModeDropdown.dropdown('get value') : '1';
      var isDhcpEnabled = ipv4Mode === '1'; // Find IP address and subnet fields group

      var $ipAddressGroup = $("#ip-address-group-".concat(eth));
      var $gatewayField = $(".ipv4-gateway-field-".concat(eth));
      var $dhcpInfoMessage = $(".dhcp-info-message-".concat(eth)); // Check if this is the internet interface

      var isInternetInterface = $("input[name=\"internet_interface\"]:checked").val() === eth; // In Docker mode, the dedicated Docker info message is shown instead of DHCP info

      var isDockerInterface = $ipv4ModeDropdown.length === 0;

      if (isDhcpEnabled) {
        // DHCP enabled -> hide IP/subnet fields group and gateway field, show DHCP info
        $ipAddressGroup.hide();
        $gatewayField.hide();

        if (!isDockerInterface) {
          $dhcpInfoMessage.show();
        }

        $("#not-dhcp-".concat(eth)).val('');
      } else {
        // DHCP disabled -> show IP/subnet fields group, hide DHCP info
        $ipAddressGroup.show();
        $dhcpInfoMessage.hide();
        $("#not-dhcp-".concat(eth)).val('1'); // Show gateway field ONLY if this is the internet interface

        if (isInternetInterface) {
          $gatewayField.show();
        } else {
          $gatewayField.hide();
        }
      }

      networks.addNewFormRules(eth);
    }); // Hide/show NAT sections instead of disabling to simplify UI

    if ($('#usenat-checkbox').checkbox('is checked')) {
      $('.nated-settings-group').show(); // After showing all sections, determine which one to actually display

      networks.updateDualStackNatLogic();
    } else {
      $('.nated-settings-group').hide();
    }
  },

  /**
   * Toggle visibility of IPv6 manual configuration fields based on selected mode
   * @param {string} interfaceId - Interface ID
   */
  toggleIPv6Fields: function toggleIPv6Fields(interfaceId) {
    var $ipv6ModeDropdown = $("#ipv6_mode_".concat(interfaceId));
    var ipv6Mode = $ipv6ModeDropdown.val();
    var $manualFieldsContainer = $(".ipv6-manual-fields-".concat(interfaceId));
    var $autoInfoMessage = $(".ipv6-auto-info-message-".concat(interfaceId));
    var $ipv6InternetSettings = $(".ipv6-internet-settings-".concat(interfaceId)); // Show manual fields only when mode is '2' (Manual)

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
    } // Update dual-stack NAT logic when IPv6 mode changes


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
  isDualStackMode: function isDualStackMode(interfaceId) {
    // Get IPv4 configuration (static or DHCP)
    var ipv4addr = $("input[name=\"ipaddr_".concat(interfaceId, "\"]")).val();
    var $dhcpCheckbox = $("#dhcp-".concat(interfaceId, "-checkbox"));
    var dhcpEnabled = $dhcpCheckbox.length > 0 && $dhcpCheckbox.checkbox('is checked');
    var gateway = $("input[name=\"gateway_".concat(interfaceId, "\"]")).val(); // Get IPv6 configuration

    var ipv6Mode = $("#ipv6_mode_".concat(interfaceId)).val(); // For Manual mode use form field, for Auto mode use current (autoconfigured) value from hidden field

    var ipv6addrManual = $("input[name=\"ipv6addr_".concat(interfaceId, "\"]")).val();
    var ipv6addrAuto = $("#current-ipv6addr-".concat(interfaceId)).val();
    var ipv6addr = ipv6Mode === '1' ? ipv6addrAuto : ipv6addrManual; // Check if IPv4 is present (either static address or DHCP with gateway)
    // Gateway presence indicates DHCP successfully obtained an IPv4 address

    var hasIpv4 = ipv4addr && ipv4addr.trim() !== '' || dhcpEnabled && gateway && gateway.trim() !== ''; // Check if IPv6 is enabled (Auto SLAAC/DHCPv6 or Manual)
    // For Auto mode ('1'), we check currentIpv6addr which shows autoconfigured address

    var hasIpv6 = (ipv6Mode === '1' || ipv6Mode === '2') && ipv6addr && ipv6addr.trim() !== '' && ipv6addr !== 'Autoconfigured';

    if (!hasIpv4 || !hasIpv6) {
      return false;
    } // Check if IPv6 address is global unicast (public)
    // Global unicast: 2000::/3 (addresses starting with 2 or 3)
    // Exclude ULA (fd00::/8) and link-local (fe80::/10)


    var ipv6Lower = ipv6addr.toLowerCase().trim(); // Remove CIDR notation if present (e.g., "2001:db8::1/64" -> "2001:db8::1")

    var ipv6WithoutCidr = ipv6Lower.split('/')[0]; // Check if first character is 2 or 3 (global unicast range)

    var isGlobalUnicast = /^[23]/.test(ipv6WithoutCidr);
    return isGlobalUnicast;
  },

  /**
   * Update NAT section UI based on dual-stack detection
   * Switches between standard NAT section and Dual-Stack section
   * Makes exthostname required in dual-stack mode
   */
  updateDualStackNatLogic: function updateDualStackNatLogic() {
    // Check if NAT is enabled - if not, don't show any NAT sections
    var isNatEnabled = $('#usenat-checkbox').checkbox('is checked');

    if (!isNatEnabled) {
      return; // NAT disabled, sections already hidden by toggleDisabledFieldClass
    } // Check if any interface is in dual-stack mode


    var anyDualStack = false;
    $('#eth-interfaces-menu a').each(function (index, tab) {
      var interfaceId = $(tab).attr('data-tab');

      if (networks.isDualStackMode(interfaceId)) {
        anyDualStack = true;
        return false; // Break loop
      }
    });
    var $standardNatSection = $('#standard-nat-section');
    var $dualStackSection = $('#dual-stack-section'); // Get the exthostname input element and its original parent

    var $exthostnameInput = $('#exthostname');
    var $standardHostnameWrapper = $standardNatSection.find('.max-width-500').has('#exthostname').first();
    var $dualStackHostnameWrapper = $('#exthostname-dual-stack-input-wrapper'); // Get the port input elements and their wrappers

    var $externalSipPortInput = $('input[name="externalSIPPort"]');
    var $externalTlsPortInput = $('input[name="externalTLSPort"]');
    var $standardSipPortWrapper = $('#external-sip-port-standard-wrapper');
    var $standardTlsPortWrapper = $('#external-tls-port-standard-wrapper');
    var $dualStackSipPortWrapper = $('#external-sip-port-dual-stack-wrapper');
    var $dualStackTlsPortWrapper = $('#external-tls-port-dual-stack-wrapper');

    if (anyDualStack) {
      // Dual-stack detected: Hide standard NAT section, show Dual-Stack section
      $standardNatSection.hide();
      $dualStackSection.show(); // Move exthostname input to dual-stack section (avoid duplicate inputs)

      if ($exthostnameInput.length > 0 && $dualStackHostnameWrapper.length > 0) {
        $exthostnameInput.appendTo($dualStackHostnameWrapper);
      } // Move port inputs to dual-stack section (avoid duplicate inputs)


      if ($externalSipPortInput.length > 0 && $dualStackSipPortWrapper.length > 0) {
        $externalSipPortInput.appendTo($dualStackSipPortWrapper);
      }

      if ($externalTlsPortInput.length > 0 && $dualStackTlsPortWrapper.length > 0) {
        $externalTlsPortInput.appendTo($dualStackTlsPortWrapper);
      } // Clear extipaddr (external IP not needed in dual-stack, only hostname)


      networks.$formObj.form('set value', 'extipaddr', ''); // Disable autoUpdateExternalIp (not needed in dual-stack)

      var $autoUpdateCheckbox = networks.$formObj.find('input[name="autoUpdateExternalIp"]').parent('.checkbox');

      if ($autoUpdateCheckbox.length > 0) {
        $autoUpdateCheckbox.checkbox('uncheck');
      } // Update hostname display in dual-stack info message


      var hostname = $exthostnameInput.val() || 'mikopbx.company.com';
      $('#hostname-display').text(hostname); // Make exthostname required in dual-stack

      networks.validateRules.exthostname.rules = [{
        type: 'empty',
        prompt: globalTranslate.nw_ValidateExternalHostnameEmpty
      }, {
        type: 'validHostname',
        prompt: globalTranslate.nw_ValidateHostnameInvalid
      }];
    } else {
      // No dual-stack: Show standard NAT section, hide Dual-Stack section
      $standardNatSection.show();
      $dualStackSection.hide(); // Move exthostname input back to standard section

      if ($exthostnameInput.length > 0 && $standardHostnameWrapper.length > 0) {
        $exthostnameInput.appendTo($standardHostnameWrapper);
      } // Move port inputs back to standard section


      if ($externalSipPortInput.length > 0 && $standardSipPortWrapper.length > 0) {
        $externalSipPortInput.appendTo($standardSipPortWrapper);
      }

      if ($externalTlsPortInput.length > 0 && $standardTlsPortWrapper.length > 0) {
        $externalTlsPortInput.appendTo($standardTlsPortWrapper);
      } // Restore original exthostname validation (optional with usenat dependency)


      networks.validateRules.exthostname.depends = 'usenat';
      networks.validateRules.exthostname.rules = [{
        type: 'extenalIpHost',
        prompt: globalTranslate.nw_ValidateExtIppaddrOrHostIsEmpty
      }, {
        type: 'validHostname',
        prompt: globalTranslate.nw_ValidateHostnameInvalid
      }];
    } // Reinitialize form validation


    networks.$formObj.form('destroy').form({
      on: 'blur',
      fields: networks.validateRules
    });
  },

  /**
   * Adds new form validation rules for a specific row in the network configuration form.
   * @param {string} newRowId - The ID of the new row to add the form rules for.
   */
  addNewFormRules: function addNewFormRules(newRowId) {
    // Define the class for the 'name' field in the new row
    var nameClass = "name_".concat(newRowId); // Define the form validation rules for the 'name' field

    networks.validateRules[nameClass] = {
      identifier: nameClass,
      depends: "interface_".concat(newRowId),
      rules: [{
        type: 'empty',
        prompt: globalTranslate.nw_ValidateNameIsNotBeEmpty
      }]
    }; // Define the class for the 'vlanid' field in the new row

    var vlanClass = "vlanid_".concat(newRowId); // Define the form validation rules for the 'vlanid' field

    networks.validateRules[vlanClass] = {
      depends: "interface_".concat(newRowId),
      identifier: vlanClass,
      rules: [{
        type: 'integer[0..4095]',
        prompt: globalTranslate.nw_ValidateVlanRange
      }, {
        type: "checkVlan[".concat(newRowId, "]"),
        prompt: globalTranslate.nw_ValidateVlanCross
      }]
    }; // Define the class for the 'ipaddr' field in the new row

    var ipaddrClass = "ipaddr_".concat(newRowId); // Define the form validation rules for the 'ipaddr' field
    // For template interface (id=0), add dependency on interface selection

    if (newRowId === 0 || newRowId === '0') {
      networks.validateRules[ipaddrClass] = {
        identifier: ipaddrClass,
        depends: "interface_".concat(newRowId),
        // Template: validate only if interface is selected
        rules: [{
          type: 'empty',
          prompt: globalTranslate.nw_ValidateIppaddrIsEmpty
        }, {
          type: 'ipaddr',
          prompt: globalTranslate.nw_ValidateIppaddrNotRight
        }]
      };
    } else {
      networks.validateRules[ipaddrClass] = {
        identifier: ipaddrClass,
        depends: "notdhcp_".concat(newRowId),
        // Real interface: validate only if DHCP is OFF
        rules: [{
          type: 'empty',
          prompt: globalTranslate.nw_ValidateIppaddrIsEmpty
        }, {
          type: 'ipaddr',
          prompt: globalTranslate.nw_ValidateIppaddrNotRight
        }]
      };
    } // DHCP validation removed - DHCP checkbox is disabled for VLAN interfaces

  },

  /**
   * Callback function to be called before the form is sent
   * @param {Object} settings - The current settings of the form
   * @returns {Object} - The updated settings of the form
   */
  cbBeforeSendForm: function cbBeforeSendForm(settings) {
    // Create a new object with all settings properties
    var result = Object.assign({}, settings);
    result.data = {}; // Collect static routes

    result.data.staticRoutes = StaticRoutesManager.collectRoutes(); // Manually collect form values to avoid any DOM-related issues
    // Collect all regular input fields (skip readonly fields to prevent overwriting DHCP-provided values)

    networks.$formObj.find('input[type="text"], input[type="hidden"], input[type="number"], textarea').each(function () {
      var $input = $(this);
      var name = $input.attr('name'); // Skip readonly fields - they contain current DHCP/Auto values and should not be saved

      if (name && !$input.prop('readonly')) {
        var value = $input.val(); // Ensure we only get string values

        result.data[name] = value !== null && value !== undefined ? String(value) : '';
      }
    }); // Collect select dropdowns

    networks.$formObj.find('select').each(function () {
      var $select = $(this);
      var name = $select.attr('name');

      if (name) {
        var value = $select.val(); // Ensure we only get string values

        result.data[name] = value !== null && value !== undefined ? String(value) : '';
      }
    }); // Convert checkbox values to boolean
    // PbxApiClient will handle conversion to strings for jQuery

    result.data.usenat = $('#usenat-checkbox').checkbox('is checked'); // Use correct field name from the form (autoUpdateExternalIp, not AUTO_UPDATE_EXTERNAL_IP)

    var $autoUpdateDiv = networks.$formObj.find('input[name="autoUpdateExternalIp"]').parent('.checkbox');

    if ($autoUpdateDiv.length > 0) {
      result.data.autoUpdateExternalIp = $autoUpdateDiv.checkbox('is checked');
    } else {
      result.data.autoUpdateExternalIp = false;
    } // Convert IPv4 mode dropdown values to DHCP boolean for REST API compatibility
    // WHY: UI uses dropdown with values 0=Manual, 1=DHCP but REST API expects dhcp_${id} boolean


    Object.keys(result.data).forEach(function (key) {
      var ipv4ModeMatch = key.match(/^ipv4_mode_(\d+)$/);

      if (ipv4ModeMatch) {
        var interfaceId = ipv4ModeMatch[1];
        var mode = result.data[key]; // Convert dropdown value to boolean: '1' = DHCP enabled, '0' = Manual (DHCP disabled)

        result.data["dhcp_".concat(interfaceId)] = mode === '1'; // Remove ipv4_mode_${id} key as it's not needed by REST API

        delete result.data[key];
      }
    }); // Collect internet radio button

    var $checkedRadio = $('input[name="internet_interface"]:checked');

    if ($checkedRadio.length > 0) {
      result.data.internet_interface = String($checkedRadio.val());
    } // WHY: No port field mapping needed - form field names match API constants
    // (externalSIPPort = PbxSettings::EXTERNAL_SIP_PORT)
    // Set default IPv6 subnet for Auto mode (SLAAC/DHCPv6)


    Object.keys(result.data).forEach(function (key) {
      var ipv6ModeMatch = key.match(/^ipv6_mode_(\d+)$/);

      if (ipv6ModeMatch) {
        var interfaceId = ipv6ModeMatch[1];
        var mode = result.data[key];
        var subnetKey = "ipv6_subnet_".concat(interfaceId); // If mode is Auto ('1') and subnet is empty, set default to '64'

        if (mode === '1' && (!result.data[subnetKey] || result.data[subnetKey] === '')) {
          result.data[subnetKey] = '64';
        }
      }
    }); // Synchronize global hostname to all interfaces
    // WHY: Single hostname field for all interfaces, but REST API expects hostname_${id} for each interface

    var globalHostname = $('#global-hostname').val() || '';
    $('#eth-interfaces-menu a').each(function (index, tab) {
      var interfaceId = $(tab).attr('data-tab');
      result.data["hostname_".concat(interfaceId)] = globalHostname;
    });
    return result;
  },

  /**
   * Callback function to be called after the form has been sent.
   * @param {Object} response - The response from the server after the form is sent
   */
  cbAfterSendForm: function cbAfterSendForm(response) {// Response handled by Form
  },

  /**
   * Initialize the form with custom settings
   */
  initializeForm: function initializeForm() {
    Form.$formObj = networks.$formObj;
    Form.url = '#'; // Not used with REST API

    Form.validateRules = networks.validateRules; // Form validation rules

    Form.cbBeforeSendForm = networks.cbBeforeSendForm; // Callback before form is sent

    Form.cbAfterSendForm = networks.cbAfterSendForm; // Callback after form is sent

    Form.inline = true; // Show inline errors next to fields
    // Configure REST API

    Form.apiSettings.enabled = true;
    Form.apiSettings.apiObject = NetworkAPI;
    Form.apiSettings.saveMethod = 'saveConfig'; // Important settings for correct save modes operation

    Form.afterSubmitIndexUrl = "".concat(globalRootUrl, "network/index/");
    Form.afterSubmitModifyUrl = "".concat(globalRootUrl, "network/modify/");
    Form.initialize();
  },

  /**
   * Load network configuration via REST API
   */
  loadConfiguration: function loadConfiguration() {
    NetworkAPI.getConfig(function (response) {
      if (response.result && response.data) {
        networks.populateForm(response.data); // Initialize UI after loading data

        networks.toggleDisabledFieldClass(); // Hide form elements connected with non docker installations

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
  showDockerNetworkInfo: function showDockerNetworkInfo(data) {
    // This function is no longer used - Docker uses createInterfaceTabs instead
    console.warn('showDockerNetworkInfo is deprecated');
  },

  /**
   * Convert CIDR notation to dotted decimal netmask
   */
  cidrToNetmask: function cidrToNetmask(cidr) {
    var mask = ~(Math.pow(2, 32 - cidr) - 1);
    return [mask >>> 24 & 255, mask >>> 16 & 255, mask >>> 8 & 255, mask & 255].join('.');
  },

  /**
   * Create interface tabs and forms dynamically from REST API data
   * @param {Object} data - Interface data from API
   * @param {boolean} isDocker - Whether running in Docker environment
   */
  createInterfaceTabs: function createInterfaceTabs(data) {
    var isDocker = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : false;
    var $menu = $('#eth-interfaces-menu');
    var $content = $('#eth-interfaces-content'); // Clear existing content

    $menu.empty();
    $content.empty(); // Create tabs for existing interfaces

    data.interfaces.forEach(function (iface, index) {
      var tabId = iface.id;
      var tabLabel = "".concat(iface.name || iface["interface"], " (").concat(iface["interface"]).concat(iface.vlanid !== '0' && iface.vlanid !== 0 ? ".".concat(iface.vlanid) : '', ")");
      var isActive = index === 0; // Create tab menu item

      $menu.append("\n                <a class=\"item ".concat(isActive ? 'active' : '', "\" data-tab=\"").concat(tabId, "\">\n                    ").concat(tabLabel, "\n                </a>\n            ")); // Create tab content
      // Only VLAN interfaces can be deleted (vlanid > 0)
      // In Docker, disable delete for all interfaces

      var canDelete = !isDocker && parseInt(iface.vlanid, 10) > 0;
      var deleteButton = canDelete ? "\n                <a class=\"ui icon left labeled button delete-interface\" data-value=\"".concat(tabId, "\">\n                    <i class=\"icon trash\"></i>").concat(globalTranslate.nw_DeleteCurrentInterface, "\n                </a>\n            ") : '';
      $content.append(networks.createInterfaceForm(iface, isActive, deleteButton, isDocker));
    }); // Create template tab for new VLAN (not for Docker)

    if (data.template && !isDocker) {
      var template = data.template;
      template.id = 0; // Add "+" tab menu item

      $menu.append("\n                <a class=\"item\" data-tab=\"0\">\n                    <i class=\"icon plus\"></i>\n                </a>\n            "); // Create template form with interface selector

      $content.append(networks.createTemplateForm(template, data.interfaces)); // Build interface selector dropdown for template

      var physicalInterfaces = {};
      data.interfaces.forEach(function (iface) {
        if (!physicalInterfaces[iface["interface"]]) {
          physicalInterfaces[iface["interface"]] = {
            value: iface.id.toString(),
            text: iface["interface"],
            name: iface["interface"]
          };
        }
      });
      var physicalInterfaceOptions = Object.values(physicalInterfaces);
      DynamicDropdownBuilder.buildDropdown('interface_0', {
        interface_0: ''
      }, {
        staticOptions: physicalInterfaceOptions,
        placeholder: globalTranslate.nw_SelectInterface,
        allowEmpty: true
      }); // Initialize IPv4 mode dropdown for template (ID=0)

      var ipv4ModeOptions = [{
        value: '0',
        text: globalTranslate.nw_IPv4ModeManual
      }, {
        value: '1',
        text: globalTranslate.nw_IPv4ModeDHCP
      }];
      DynamicDropdownBuilder.buildDropdown('ipv4_mode_0', {
        ipv4_mode_0: '1'
      }, {
        staticOptions: ipv4ModeOptions,
        placeholder: globalTranslate.nw_SelectIPv4Mode,
        allowEmpty: false,
        onChange: function onChange() {
          networks.toggleDisabledFieldClass();
          Form.dataChanged();
        }
      }); // Initialize subnet dropdown for template (ID=0)

      DynamicDropdownBuilder.buildDropdown('subnet_0', {
        subnet_0: '24'
      }, {
        staticOptions: networks.getSubnetOptionsArray(),
        placeholder: globalTranslate.nw_SelectNetworkMask,
        allowEmpty: false,
        additionalClasses: ['search']
      });
    } // Initialize subnet dropdowns using DynamicDropdownBuilder


    data.interfaces.forEach(function (iface) {
      var fieldName = "subnet_".concat(iface.id);
      var formData = {}; // Convert subnet to string for dropdown matching

      formData[fieldName] = String(iface.subnet || '24');
      DynamicDropdownBuilder.buildDropdown(fieldName, formData, {
        staticOptions: networks.getSubnetOptionsArray(),
        placeholder: globalTranslate.nw_SelectNetworkMask,
        allowEmpty: false,
        additionalClasses: ['search'] // Add search class for searchable dropdown

      }); // Initialize IPv4 mode dropdown (Manual/DHCP) for non-Docker environments

      if (!iface.isDocker) {
        var ipv4ModeFieldName = "ipv4_mode_".concat(iface.id);
        var ipv4ModeFormData = {}; // WHY: iface.dhcp can be boolean (from REST API) or string (from form)

        ipv4ModeFormData[ipv4ModeFieldName] = iface.dhcp === '1' || iface.dhcp === true ? '1' : '0';
        var _ipv4ModeOptions = [{
          value: '0',
          text: globalTranslate.nw_IPv4ModeManual
        }, {
          value: '1',
          text: globalTranslate.nw_IPv4ModeDHCP
        }];
        DynamicDropdownBuilder.buildDropdown(ipv4ModeFieldName, ipv4ModeFormData, {
          staticOptions: _ipv4ModeOptions,
          placeholder: globalTranslate.nw_SelectIPv4Mode,
          allowEmpty: false,
          onChange: function onChange() {
            networks.toggleDisabledFieldClass();
            Form.dataChanged();
          }
        });
      } // Initialize IPv6 mode dropdown (Off/Auto/Manual)
      // For VLAN interfaces: only Off and Manual modes (no DHCPv6 Auto)


      var ipv6ModeFieldName = "ipv6_mode_".concat(iface.id);
      var ipv6ModeFormData = {};
      ipv6ModeFormData[ipv6ModeFieldName] = String(iface.ipv6_mode || '0');
      var isVlan = iface.vlanid && parseInt(iface.vlanid, 10) > 0;
      var ipv6ModeOptions = isVlan ? [{
        value: '0',
        text: globalTranslate.nw_IPv6ModeOff
      }, {
        value: '2',
        text: globalTranslate.nw_IPv6ModeManual
      }] : [{
        value: '0',
        text: globalTranslate.nw_IPv6ModeOff
      }, {
        value: '1',
        text: globalTranslate.nw_IPv6ModeAuto
      }, {
        value: '2',
        text: globalTranslate.nw_IPv6ModeManual
      }];
      DynamicDropdownBuilder.buildDropdown(ipv6ModeFieldName, ipv6ModeFormData, {
        staticOptions: ipv6ModeOptions,
        placeholder: globalTranslate.nw_SelectIPv6Mode,
        allowEmpty: false,
        onChange: function onChange() {
          networks.toggleIPv6Fields(iface.id);
          Form.dataChanged();
        }
      }); // Initialize IPv6 subnet dropdown

      var ipv6SubnetFieldName = "ipv6_subnet_".concat(iface.id);
      var ipv6SubnetFormData = {};
      ipv6SubnetFormData[ipv6SubnetFieldName] = String(iface.ipv6_subnet || '64');
      DynamicDropdownBuilder.buildDropdown(ipv6SubnetFieldName, ipv6SubnetFormData, {
        staticOptions: networks.getIpv6SubnetOptionsArray(),
        placeholder: globalTranslate.nw_SelectIPv6Subnet,
        allowEmpty: false,
        additionalClasses: ['search']
      }); // Set initial visibility of IPv6 manual fields

      networks.toggleIPv6Fields(iface.id);
    }); // Initialize subnet dropdown for template (id = 0)

    if (data.template) {
      DynamicDropdownBuilder.buildDropdown('subnet_0', {
        subnet_0: '24'
      }, {
        staticOptions: networks.getSubnetOptionsArray(),
        placeholder: globalTranslate.nw_SelectNetworkMask,
        allowEmpty: false,
        additionalClasses: ['search'] // Add search class for searchable dropdown

      });
    } // Initialize tabs


    $('#eth-interfaces-menu .item').tab();
    $('#eth-interfaces-menu .item').first().trigger('click'); // Update static routes section visibility

    StaticRoutesManager.updateVisibility(); // Re-bind delete button handlers
    // Delete button removes TAB from form and marks interface as disabled
    // Actual deletion happens on form submit

    $('.delete-interface').off('click').on('click', function (e) {
      e.preventDefault();
      var $button = $(this);
      var interfaceId = $button.attr('data-value'); // Remove the TAB menu item

      $("#eth-interfaces-menu a[data-tab=\"".concat(interfaceId, "\"]")).remove(); // Remove the TAB content

      var $tabContent = $("#eth-interfaces-content .tab[data-tab=\"".concat(interfaceId, "\"]"));
      $tabContent.remove(); // Add hidden field to mark this interface as disabled

      networks.$formObj.append("<input type=\"hidden\" name=\"disabled_".concat(interfaceId, "\" value=\"1\" />")); // Switch to first available tab

      var $firstTab = $('#eth-interfaces-menu a.item').first();

      if ($firstTab.length > 0) {
        $firstTab.tab('change tab', $firstTab.attr('data-tab'));
      } // Mark form as changed to enable submit button


      if (Form.enableDirrity) {
        Form.checkValues();
      }
    }); // IPv4 mode dropdowns now initialized via DynamicDropdownBuilder in forEach loop (line ~840)
    // Re-bind IP address input masks

    $('.ipaddress').inputmask({
      alias: 'ip',
      'placeholder': '_'
    }); // Add VLAN ID change handlers to control DHCP checkbox state

    $('input[name^="vlanid_"]').off('input change').on('input change', function () {
      var $vlanInput = $(this);
      var interfaceId = $vlanInput.attr('name').replace('vlanid_', '');
      var vlanValue = parseInt($vlanInput.val(), 10) || 0;
      var $dhcpCheckbox = $("#dhcp-".concat(interfaceId, "-checkbox"));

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
      } // Update disabled field classes


      networks.toggleDisabledFieldClass();
    }); // Trigger the handler for existing VLAN interfaces to apply initial state

    $('input[name^="vlanid_"]').trigger('change'); // Add IPv6 address change handlers to update dual-stack NAT logic

    $('input[name^="ipv6addr_"]').off('input blur').on('input blur', function () {
      // Update dual-stack NAT logic when IPv6 address changes
      networks.updateDualStackNatLogic();
    }); // Add IPv4 address change handlers to update dual-stack NAT logic

    $('input[name^="ipaddr_"]').off('input blur').on('input blur', function () {
      // Update dual-stack NAT logic when IPv4 address changes
      networks.updateDualStackNatLogic();
    }); // Initialize internet radio buttons with Fomantic UI

    $('.internet-radio').checkbox(); // Add internet radio button change handler

    $('input[name="internet_interface"]').off('change').on('change', function () {
      var selectedInterfaceId = $(this).val(); // Hide all DNS/Gateway groups

      $('[class^="dns-gateway-group-"]').hide(); // Show DNS/Gateway group for selected internet interface

      $(".dns-gateway-group-".concat(selectedInterfaceId)).show(); // Update TAB icons - add globe icon to selected, remove from others

      $('#eth-interfaces-menu a').each(function (index, tab) {
        var $tab = $(tab);
        var tabId = $tab.attr('data-tab'); // Remove existing globe icon

        $tab.find('.globe.icon').remove(); // Add globe icon to selected internet interface TAB

        if (tabId === selectedInterfaceId) {
          $tab.prepend('<i class="globe icon"></i>');
        }
      }); // Mark form as changed

      if (Form.enableDirrity) {
        Form.checkValues();
      } // Update Gateway field visibility for all interfaces


      networks.toggleDisabledFieldClass();
    }); // Update DHCP info message visibility when IPv4 mode changes

    $('.ipv4-mode-dropdown').off('change.dnsgateway').on('change.dnsgateway', function () {
      var $dropdown = $(this);
      var interfaceId = $dropdown.attr('id').replace('ipv4-mode-', '');
      var ipv4Mode = $dropdown.dropdown('get value');
      var isDhcpEnabled = ipv4Mode === '1'; // Find DHCP info message

      var $dhcpInfoMessage = $(".dhcp-info-message-".concat(interfaceId));

      if (isDhcpEnabled) {
        // DHCP enabled -> show DHCP info message
        $dhcpInfoMessage.show();
      } else {
        // DHCP disabled -> hide DHCP info message
        $dhcpInfoMessage.hide();
      } // Update IP address group visibility (hide when DHCP on, show when off)


      networks.toggleDisabledFieldClass(); // Update dual-stack NAT logic when IPv4 mode changes

      networks.updateDualStackNatLogic();
    }); // Trigger initial TAB icon update for checked radio button

    var $checkedRadio = $('input[name="internet_interface"]:checked');

    if ($checkedRadio.length > 0) {
      $checkedRadio.trigger('change');
    } // Apply initial disabled state for DHCP-enabled interfaces
    // Call after all dropdowns are created


    networks.toggleDisabledFieldClass(); // Re-save initial form values and re-bind event handlers for dynamically created inputs
    // This is essential for form change detection to work with dynamic tabs

    if (Form.enableDirrity) {
      // Override Form methods to manually collect all field values (including from tabs)
      var originalSaveInitialValues = Form.saveInitialValues;
      var originalCheckValues = Form.checkValues;

      Form.saveInitialValues = function () {
        // Get values from Fomantic UI (may miss dynamically created tab fields)
        var fomanticValues = networks.$formObj.form('get values'); // Manually collect all field values to catch fields that Fomantic UI misses

        var manualValues = {};
        networks.$formObj.find('input, select, textarea').each(function () {
          var $field = $(this);
          var name = $field.attr('name') || $field.attr('id');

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
        }); // Merge both (manual values override Fomantic values for fields that exist in both)

        Form.oldFormValues = Object.assign({}, fomanticValues, manualValues);
      };

      Form.checkValues = function () {
        // Get values from Fomantic UI
        var fomanticValues = networks.$formObj.form('get values'); // Manually collect all field values

        var manualValues = {};
        networks.$formObj.find('input, select, textarea').each(function () {
          var $field = $(this);
          var name = $field.attr('name') || $field.attr('id');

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
        }); // Merge both

        var newFormValues = Object.assign({}, fomanticValues, manualValues);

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
  createInterfaceForm: function createInterfaceForm(iface, isActive, deleteButton) {
    var isDocker = arguments.length > 3 && arguments[3] !== undefined ? arguments[3] : false;
    var id = iface.id;
    var isInternetInterface = iface.internet || false; // DNS/Gateway fields visibility

    var dnsGatewayVisible = isInternetInterface ? '' : 'style="display:none;"'; // Readonly/Placeholder logic for DHCP-controlled fields

    var dhcpDisabled = isDocker || iface.vlanid > 0;
    var dhcpChecked = isDocker || (iface.vlanid > 0 ? false : iface.dhcp); // IPv4 placeholders when DHCP enabled

    var hostnamePlaceholder = dhcpChecked ? globalTranslate.nw_PlaceholderDhcpHostname : 'mikopbx';
    var primaryDnsPlaceholder = dhcpChecked ? "".concat(globalTranslate.nw_PlaceholderDhcpDns, " ").concat(iface.currentPrimarydns || iface.primarydns || '8.8.8.8') : '8.8.8.8';
    var secondaryDnsPlaceholder = dhcpChecked ? "".concat(globalTranslate.nw_PlaceholderDhcpDns, " ").concat(iface.currentSecondarydns || iface.secondarydns || '8.8.4.4') : '8.8.4.4'; // IPv6 DNS placeholders (always editable)

    var ipv6PrimaryDnsPlaceholder = globalTranslate.nw_PlaceholderIPv6Dns;
    var ipv6SecondaryDnsPlaceholder = globalTranslate.nw_PlaceholderIPv6Dns;
    return "\n            <div class=\"ui bottom attached tab segment ".concat(isActive ? 'active' : '', "\" data-tab=\"").concat(id, "\">\n                <input type=\"hidden\" name=\"interface_").concat(id, "\" value=\"").concat(iface["interface"], "\" />\n\n                <!-- Common Settings Section (outside columns) -->\n                ").concat(isDocker ? "\n                <input type=\"hidden\" name=\"name_".concat(id, "\" value=\"").concat(SecurityUtils.escapeHtml(iface.name), "\" />\n                <input type=\"hidden\" name=\"internet_interface\" value=\"").concat(id, "\" />\n                <input type=\"hidden\" name=\"dhcp_").concat(id, "\" value=\"on\" />\n                <input type=\"hidden\" name=\"ipaddr_").concat(id, "\" value=\"").concat(iface.ipaddr || '', "\" />\n                <input type=\"hidden\" name=\"subnet_").concat(id, "\" value=\"").concat(iface.subnet || '24', "\" />\n                ") : "\n                <div class=\"field\">\n                    <label>".concat(globalTranslate.nw_InterfaceName, "</label>\n                    <div class=\"field max-width-400\">\n                        <input type=\"text\" name=\"name_").concat(id, "\" value=\"").concat(SecurityUtils.escapeHtml(iface.name), "\" />\n                    </div>\n                </div>\n\n                <div class=\"field\">\n                    <div class=\"ui segment\">\n                        <div class=\"ui toggle checkbox internet-radio\" id=\"internet-").concat(id, "-radio\">\n                            <input type=\"radio\" name=\"internet_interface\" value=\"").concat(id, "\" ").concat(isInternetInterface ? 'checked' : '', " />\n                            <label><i class=\"globe icon\"></i> ").concat(globalTranslate.nw_InternetInterface, "</label>\n                        </div>\n                    </div>\n                </div>\n\n                <div class=\"field\">\n                    <label>").concat(globalTranslate.nw_VlanID, "</label>\n                    <div class=\"field max-width-100\">\n                        <input type=\"number\" name=\"vlanid_").concat(id, "\" value=\"").concat(iface.vlanid || '0', "\" />\n                    </div>\n                </div>\n                "), "\n\n                <!-- Two Column Grid: IPv4 (left) and IPv6 (right) -->\n                <div class=\"ui two column stackable grid\">\n\n                    <!-- IPv4 Configuration Column -->\n                    <div class=\"column\">\n                        <h4 class=\"ui dividing header\">\n                            <i class=\"globe icon\"></i>\n                            <div class=\"content\">\n                                ").concat(globalTranslate.nw_IPv4Configuration, "\n                            </div>\n                        </h4>\n\n                        ").concat(isDocker ? '' : "\n                        <div class=\"field\">\n                            <label>".concat(globalTranslate.nw_IPv4Mode, "</label>\n                            <div class=\"field max-width-400\">\n                                <input type=\"hidden\" id=\"ipv4_mode_").concat(id, "\" name=\"ipv4_mode_").concat(id, "\" value=\"").concat(dhcpChecked ? '1' : '0', "\" />\n                            </div>\n                        </div>\n                        "), "\n\n                        <input type=\"hidden\" name=\"notdhcp_").concat(id, "\" id=\"not-dhcp-").concat(id, "\"/>\n\n                        ").concat(isDocker ? '' : "\n                        <div class=\"fields\" id=\"ip-address-group-".concat(id, "\">\n                            <div class=\"field\">\n                                <label>").concat(globalTranslate.nw_IPAddress, "</label>\n                                <div class=\"field max-width-400\">\n                                    <input type=\"text\" class=\"ipaddress\" name=\"ipaddr_").concat(id, "\" value=\"").concat(iface.ipaddr || '', "\" />\n                                </div>\n                            </div>\n                            <div class=\"field\">\n                                <label>").concat(globalTranslate.nw_NetworkMask, "</label>\n                                <div class=\"field max-width-400\">\n                                    <input type=\"hidden\" id=\"subnet_").concat(id, "\" name=\"subnet_").concat(id, "\" value=\"").concat(iface.subnet || '', "\" />\n                                </div>\n                            </div>\n                        </div>\n                        "), "\n\n                        ").concat(isDocker ? '' : "\n                        <div class=\"ipv4-gateway-field-".concat(id, "\" style=\"display: ").concat(isInternetInterface && !dhcpChecked ? 'block' : 'none', ";\">\n                            <div class=\"field\">\n                                <label>").concat(globalTranslate.nw_Gateway, "</label>\n                                <div class=\"field max-width-400\">\n                                    <input type=\"text\" class=\"ipaddress\" name=\"gateway_").concat(id, "\" value=\"").concat(iface.gateway || '', "\" placeholder=\"192.168.1.1\" />\n                                </div>\n                            </div>\n                        </div>\n                        "), "\n\n                        <!-- IPv4 Internet Settings (only if Internet interface) -->\n                        <div class=\"ipv4-internet-settings-").concat(id, "\" ").concat(dnsGatewayVisible, ">\n                            <div class=\"ui horizontal divider\">").concat(globalTranslate.nw_InternetIPv4, "</div>\n\n                            <div class=\"field\">\n                                <label>").concat(globalTranslate.nw_PrimaryDNS, "</label>\n                                <div class=\"field max-width-400\">\n                                    <input type=\"text\" class=\"ipaddress\" name=\"primarydns_").concat(id, "\" value=\"").concat(iface.currentPrimarydns || iface.primarydns || '', "\" placeholder=\"").concat(primaryDnsPlaceholder, "\" />\n                                </div>\n                            </div>\n\n                            <div class=\"field\">\n                                <label>").concat(globalTranslate.nw_SecondaryDNS, "</label>\n                                <div class=\"field max-width-400\">\n                                    <input type=\"text\" class=\"ipaddress\" name=\"secondarydns_").concat(id, "\" value=\"").concat(iface.currentSecondarydns || iface.secondarydns || '', "\" placeholder=\"").concat(secondaryDnsPlaceholder, "\" />\n                                </div>\n                            </div>\n                        </div>\n\n                        <div class=\"ui hidden divider\"></div>\n\n                        <div class=\"dhcp-info-message-").concat(id, "\" style=\"display: ").concat(dhcpChecked && !isDocker ? 'block' : 'none', ";\">\n                            <div class=\"ui compact info message\">\n                                <div class=\"content\">\n                                    <div class=\"header\">").concat(globalTranslate.nw_DHCPInfoHeader, "</div>\n                                    <ul class=\"list\" style=\"margin-top: 0.5em;\">\n                                        <li>").concat(globalTranslate.nw_DHCPInfoIP, ": <strong>").concat(iface.currentIpaddr || iface.ipaddr || 'N/A', "</strong></li>\n                                        <li>").concat(globalTranslate.nw_DHCPInfoSubnet, ": <strong>/").concat(iface.currentSubnet || iface.subnet || 'N/A', "</strong></li>\n                                        <li>").concat(globalTranslate.nw_DHCPInfoGateway, ": <strong>").concat(iface.currentGateway || iface.gateway || 'N/A', "</strong></li>\n                                        <li>").concat(globalTranslate.nw_DHCPInfoDNS, ": <strong>").concat(iface.primarydns || 'N/A').concat(iface.secondarydns ? ', ' + iface.secondarydns : '', "</strong></li>\n                                        ").concat(iface.domain ? "<li>".concat(globalTranslate.nw_DHCPInfoDomain, ": <strong>").concat(iface.domain, "</strong></li>") : '', "\n                                    </ul>\n                                </div>\n                            </div>\n                        </div>\n\n                        ").concat(isDocker ? "\n                        <div class=\"docker-info-message-".concat(id, "\">\n                            <div class=\"ui compact info message\">\n                                <div class=\"content\">\n                                    <div class=\"header\">").concat(globalTranslate.nw_DockerIPv4Info || 'Current IPv4 Configuration', "</div>\n                                    <ul class=\"list\" style=\"margin-top: 0.5em;\">\n                                        <li>").concat(globalTranslate.nw_DHCPInfoIP, ": <strong>").concat(iface.currentIpaddr || iface.ipaddr || 'N/A', "</strong></li>\n                                        <li>").concat(globalTranslate.nw_DHCPInfoSubnet, ": <strong>/").concat(iface.currentSubnet || iface.subnet || 'N/A', "</strong></li>\n                                        <li>").concat(globalTranslate.nw_DHCPInfoGateway, ": <strong>").concat(iface.currentGateway || iface.gateway || 'N/A', "</strong></li>\n                                    </ul>\n                                    <p style=\"margin-top: 0.5em;\"><i class=\"info circle icon\"></i>").concat(globalTranslate.nw_DockerIPv4InfoNote || 'Network settings are managed by Docker runtime. Only DNS servers can be configured.', "</p>\n                                </div>\n                            </div>\n                        </div>\n                        ") : '', "\n                    </div>\n\n                    <!-- IPv6 Configuration Column -->\n                    <div class=\"column\">\n                        <h4 class=\"ui dividing header\">\n                            <i class=\"world icon\"></i>\n                            <div class=\"content\">\n                                ").concat(globalTranslate.nw_IPv6Configuration, "\n                            </div>\n                        </h4>\n\n                        <div class=\"field\">\n                            <label>").concat(globalTranslate.nw_IPv6Mode, "</label>\n                            <div class=\"field max-width-400\">\n                                <input type=\"hidden\" id=\"ipv6_mode_").concat(id, "\" name=\"ipv6_mode_").concat(id, "\" value=\"").concat(iface.ipv6_mode || '0', "\" />\n                            </div>\n                        </div>\n\n                        <!-- Hidden field to store current auto-configured IPv6 address -->\n                        <input type=\"hidden\" id=\"current-ipv6addr-").concat(id, "\" value=\"").concat(iface.currentIpv6addr || '', "\" />\n\n                        <div class=\"ipv6-manual-fields-").concat(id, "\" style=\"display: none;\">\n                            <div class=\"field\">\n                                <label>").concat(globalTranslate.nw_IPv6Address, "</label>\n                                <div class=\"field max-width-600\">\n                                    <input type=\"text\" class=\"ipv6address\" name=\"ipv6addr_").concat(id, "\" value=\"").concat(iface.ipv6addr || '', "\" placeholder=\"fd00::1\" />\n                                </div>\n                            </div>\n                            <div class=\"field\">\n                                <label>").concat(globalTranslate.nw_IPv6Subnet, "</label>\n                                <div class=\"field max-width-400\">\n                                    <input type=\"hidden\" id=\"ipv6_subnet_").concat(id, "\" name=\"ipv6_subnet_").concat(id, "\" value=\"").concat(iface.ipv6_subnet || '64', "\" />\n                                </div>\n                            </div>\n                            <div class=\"field\" ").concat(dnsGatewayVisible, ">\n                                <label>").concat(globalTranslate.nw_IPv6Gateway, "</label>\n                                <div class=\"field max-width-600\">\n                                    <input type=\"text\" class=\"ipv6address\" name=\"ipv6_gateway_").concat(id, "\" value=\"").concat(iface.ipv6_gateway || '', "\" placeholder=\"fe80::1\" />\n                                </div>\n                            </div>\n                        </div>\n\n                        <!-- IPv6 Internet Settings (only if Internet interface) -->\n                        <div class=\"ipv6-internet-settings-").concat(id, "\" ").concat(dnsGatewayVisible, ">\n                            <div class=\"ui horizontal divider\">").concat(globalTranslate.nw_InternetIPv6, "</div>\n\n                            <div class=\"field ipv6-primarydns-field-").concat(id, "\">\n                                <label>").concat(globalTranslate.nw_IPv6PrimaryDNS, "</label>\n                                <div class=\"field max-width-400\">\n                                    <input type=\"text\" class=\"ipv6address\" name=\"primarydns6_").concat(id, "\" value=\"").concat(iface.currentPrimarydns6 || iface.primarydns6 || '', "\" placeholder=\"").concat(ipv6PrimaryDnsPlaceholder, "\" />\n                                </div>\n                            </div>\n\n                            <div class=\"field ipv6-secondarydns-field-").concat(id, "\">\n                                <label>").concat(globalTranslate.nw_IPv6SecondaryDNS, "</label>\n                                <div class=\"field max-width-400\">\n                                    <input type=\"text\" class=\"ipv6address\" name=\"secondarydns6_").concat(id, "\" value=\"").concat(iface.currentSecondarydns6 || iface.secondarydns6 || '', "\" placeholder=\"").concat(ipv6SecondaryDnsPlaceholder, "\" />\n                                </div>\n                            </div>\n                        </div>\n\n                        <div class=\"ui hidden divider\"></div>\n\n                        <div class=\"ipv6-auto-info-message-").concat(id, "\" style=\"display: ").concat(iface.ipv6_mode === '1' ? 'block' : 'none', ";\">\n                            <div class=\"ui compact info message\">\n                                <div class=\"content\">\n                                    <div class=\"header\">").concat(globalTranslate.nw_IPv6AutoInfoHeader, "</div>\n                                    <ul class=\"list\" style=\"margin-top: 0.5em;\">\n                                        <li>").concat(globalTranslate.nw_IPv6AutoInfoAddress, ": <strong>").concat(iface.currentIpv6addr || iface.ipv6addr || 'Autoconfigured', "</strong></li>\n                                        <li>").concat(globalTranslate.nw_IPv6AutoInfoPrefix, ": <strong>/").concat(iface.currentIpv6_subnet || iface.ipv6_subnet || '64', "</strong></li>\n                                        ").concat(iface.currentIpv6_gateway || iface.ipv6_gateway ? "<li>".concat(globalTranslate.nw_IPv6AutoInfoGateway, ": <strong>").concat(iface.currentIpv6_gateway || iface.ipv6_gateway, "</strong></li>") : '', "\n                                    </ul>\n                                </div>\n                            </div>\n                        </div>\n                    </div>\n                </div>\n\n                ").concat(deleteButton, "\n            </div>\n        ");
  },

  /**
   * Create form for new VLAN template
   */
  createTemplateForm: function createTemplateForm(template, interfaces) {
    var id = 0;
    return "\n            <div class=\"ui bottom attached tab segment\" data-tab=\"".concat(id, "\">\n                <div class=\"field\">\n                    <label>").concat(globalTranslate.nw_SelectInterface, "</label>\n                    <div class=\"field max-width-400\">\n                        <input type=\"hidden\" name=\"interface_").concat(id, "\" id=\"interface_").concat(id, "\" />\n                    </div>\n                </div>\n\n                <div class=\"field\">\n                    <label>").concat(globalTranslate.nw_InterfaceName, "</label>\n                    <div class=\"field max-width-400\">\n                        <input type=\"text\" name=\"name_").concat(id, "\" id=\"name_").concat(id, "\" value=\"\" />\n                    </div>\n                </div>\n\n                <div class=\"field\">\n                    <div class=\"ui segment\">\n                        <div class=\"ui toggle checkbox dhcp-checkbox\" id=\"dhcp-").concat(id, "-checkbox\">\n                            <input type=\"checkbox\" name=\"dhcp_").concat(id, "\" checked />\n                            <label>").concat(globalTranslate.nw_UseDHCP, "</label>\n                        </div>\n                    </div>\n                </div>\n\n                <div class=\"field\">\n                    <label>").concat(globalTranslate.nw_IPv4Mode, "</label>\n                    <div class=\"field max-width-400\">\n                        <input type=\"hidden\" id=\"ipv4_mode_").concat(id, "\" name=\"ipv4_mode_").concat(id, "\" value=\"1\" />\n                    </div>\n                </div>\n\n                <input type=\"hidden\" name=\"notdhcp_").concat(id, "\" id=\"not-dhcp-").concat(id, "\"/>\n\n                <div class=\"fields\" id=\"ip-address-group-").concat(id, "\">\n                    <div class=\"field\">\n                        <label>").concat(globalTranslate.nw_IPAddress, "</label>\n                        <div class=\"field max-width-400\">\n                            <input type=\"text\" class=\"ipaddress\" name=\"ipaddr_").concat(id, "\" value=\"\" />\n                        </div>\n                    </div>\n                    <div class=\"field\">\n                        <label>").concat(globalTranslate.nw_NetworkMask, "</label>\n                        <div class=\"field max-width-400\">\n                            <input type=\"hidden\" id=\"subnet_").concat(id, "\" name=\"subnet_").concat(id, "\" value=\"24\" />\n                        </div>\n                    </div>\n                </div>\n\n                <div class=\"field\">\n                    <label>").concat(globalTranslate.nw_VlanID, "</label>\n                    <div class=\"field max-width-100\">\n                        <input type=\"number\" name=\"vlanid_").concat(id, "\" value=\"4095\" />\n                    </div>\n                </div>\n            </div>\n        ");
  },

  /**
   * Get IPv6 subnet prefix options array for DynamicDropdownBuilder
   * @returns {Array} Array of IPv6 subnet prefix options (/1 to /128)
   */
  getIpv6SubnetOptionsArray: function getIpv6SubnetOptionsArray() {
    var options = []; // Generate /1 to /128 (common: /64, /48, /56, /128)

    for (var i = 128; i >= 1; i--) {
      var description = "/".concat(i); // Add descriptions for common prefixes

      if (i === 128) description += ' (Single host)';else if (i === 64) description += ' (Standard subnet)';else if (i === 56) description += ' (Small network)';else if (i === 48) description += ' (Large network)';else if (i === 32) description += ' (ISP assignment)';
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
  getSubnetOptionsArray: function getSubnetOptionsArray() {
    // Network masks from Cidr::getNetMasks() (krsort SORT_NUMERIC)
    return [{
      value: '32',
      text: '32 - 255.255.255.255'
    }, {
      value: '31',
      text: '31 - 255.255.255.254'
    }, {
      value: '30',
      text: '30 - 255.255.255.252'
    }, {
      value: '29',
      text: '29 - 255.255.255.248'
    }, {
      value: '28',
      text: '28 - 255.255.255.240'
    }, {
      value: '27',
      text: '27 - 255.255.255.224'
    }, {
      value: '26',
      text: '26 - 255.255.255.192'
    }, {
      value: '25',
      text: '25 - 255.255.255.128'
    }, {
      value: '24',
      text: '24 - 255.255.255.0'
    }, {
      value: '23',
      text: '23 - 255.255.254.0'
    }, {
      value: '22',
      text: '22 - 255.255.252.0'
    }, {
      value: '21',
      text: '21 - 255.255.248.0'
    }, {
      value: '20',
      text: '20 - 255.255.240.0'
    }, {
      value: '19',
      text: '19 - 255.255.224.0'
    }, {
      value: '18',
      text: '18 - 255.255.192.0'
    }, {
      value: '17',
      text: '17 - 255.255.128.0'
    }, {
      value: '16',
      text: '16 - 255.255.0.0'
    }, {
      value: '15',
      text: '15 - 255.254.0.0'
    }, {
      value: '14',
      text: '14 - 255.252.0.0'
    }, {
      value: '13',
      text: '13 - 255.248.0.0'
    }, {
      value: '12',
      text: '12 - 255.240.0.0'
    }, {
      value: '11',
      text: '11 - 255.224.0.0'
    }, {
      value: '10',
      text: '10 - 255.192.0.0'
    }, {
      value: '9',
      text: '9 - 255.128.0.0'
    }, {
      value: '8',
      text: '8 - 255.0.0.0'
    }, {
      value: '7',
      text: '7 - 254.0.0.0'
    }, {
      value: '6',
      text: '6 - 252.0.0.0'
    }, {
      value: '5',
      text: '5 - 248.0.0.0'
    }, {
      value: '4',
      text: '4 - 240.0.0.0'
    }, {
      value: '3',
      text: '3 - 224.0.0.0'
    }, {
      value: '2',
      text: '2 - 192.0.0.0'
    }, {
      value: '1',
      text: '1 - 128.0.0.0'
    }, {
      value: '0',
      text: '0 - 0.0.0.0'
    }];
  },

  /**
   * Populate form with configuration data
   */
  populateForm: function populateForm(data) {
    // WHY: Both Docker and non-Docker now use interface tabs
    // Docker has restrictions: DHCP locked, IP/subnet/VLAN readonly, DNS editable
    networks.createInterfaceTabs(data, data.isDocker || false); // Populate global hostname from first interface (single value for all interfaces)

    if (data.interfaces && data.interfaces.length > 0) {
      var firstInterface = data.interfaces[0];
      var hostname = firstInterface.currentHostname || firstInterface.hostname || '';
      $('#global-hostname').val(hostname);
    } // Set NAT settings


    if (data.nat) {
      // Boolean values from API
      if (data.nat.usenat) {
        $('#usenat-checkbox').checkbox('check');
      } else {
        $('#usenat-checkbox').checkbox('uncheck');
      }

      networks.$formObj.form('set value', 'extipaddr', data.nat.extipaddr || '');
      networks.$formObj.form('set value', 'exthostname', data.nat.exthostname || ''); // autoUpdateExternalIp boolean (field name from the form)

      var $autoUpdateCheckbox = networks.$formObj.find('input[name="autoUpdateExternalIp"]').parent('.checkbox');

      if ($autoUpdateCheckbox.length > 0) {
        if (data.nat.AUTO_UPDATE_EXTERNAL_IP || data.nat.autoUpdateExternalIp) {
          $autoUpdateCheckbox.checkbox('check');
        } else {
          $autoUpdateCheckbox.checkbox('uncheck');
        }
      }
    } // Set port settings


    if (data.ports) {
      // WHY: No mapping needed - API returns keys matching form field names
      // (e.g., 'externalSIPPort' from PbxSettings::EXTERNAL_SIP_PORT constant)
      Object.keys(data.ports).forEach(function (key) {
        var value = data.ports[key];
        networks.$formObj.form('set value', key, value);
      }); // Update the NAT help text and labels with actual port values

      networks.updateNATHelpText(data.ports);
      networks.updatePortLabels(data.ports);
    } // Set additional settings


    if (data.settings) {
      Object.keys(data.settings).forEach(function (key) {
        networks.$formObj.form('set value', key, data.settings[key]);
      });
    } // Store available interfaces for static routes FIRST (before loading routes)


    if (data.availableInterfaces) {
      StaticRoutesManager.availableInterfaces = data.availableInterfaces;
    } // Load static routes AFTER availableInterfaces are set


    if (data.staticRoutes) {
      StaticRoutesManager.loadRoutes(data.staticRoutes);
    } // Re-initialize dirty checking after population is complete
    // This ensures the button is disabled and all dynamically created fields are tracked


    if (Form.enableDirrity) {
      Form.initializeDirrity();
    }
  }
};
/**
 * Custom form validation rule for checking if the value is a valid IP address.
 * @param {string} value - The value to validate as an IP address.
 * @returns {boolean} - True if the value is a valid IP address, false otherwise.
 */

$.fn.form.settings.rules.ipaddr = function (value) {
  var result = true;
  var f = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);

  if (f == null) {
    result = false;
  } else {
    for (var i = 1; i < 5; i += 1) {
      var a = f[i];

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


$.fn.form.settings.rules.ipv6addr = function (value) {
  // IPv6 regex pattern
  // Supports full form, compressed form (::), IPv4-mapped (::ffff:192.0.2.1), link-local (fe80::1%eth0)
  var ipv6Pattern = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
  return ipv6Pattern.test(value);
};
/**
 * Custom form validation rule for checking if the value is a valid IP address (IPv4 or IPv6).
 * @param {string} value - The value to validate as an IP address.
 * @returns {boolean} - True if the value is a valid IPv4 or IPv6 address, false otherwise.
 */


$.fn.form.settings.rules.ipaddress = function (value) {
  return $.fn.form.settings.rules.ipaddr(value) || $.fn.form.settings.rules.ipv6addr(value);
};
/**
 * Custom form validation rule for checking if the value is a valid IP address with an optional port.
 * @param {string} value - The value to validate as an IP address with an optional port.
 * @returns {boolean} - True if the value is a valid IP address with an optional port, false otherwise.
 */


$.fn.form.settings.rules.ipaddrWithPortOptional = function (value) {
  var result = true;
  var f = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(:[0-9]+)?$/);

  if (f == null) {
    result = false;
  } else {
    for (var i = 1; i < 5; i += 1) {
      var a = f[i];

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


$.fn.form.settings.rules.checkVlan = function (vlanValue, param) {
  var result = true;
  var vlansArray = {};
  var allValues = networks.$formObj.form('get values');

  if (allValues.interface_0 !== undefined && allValues.interface_0 > 0) {
    var newEthName = allValues["interface_".concat(allValues.interface_0)];
    vlansArray[newEthName] = [allValues.vlanid_0];

    if (allValues.vlanid_0 === '') {
      result = false;
    }
  }

  $.each(allValues, function (index, value) {
    if (index === 'interface_0' || index === 'vlanid_0') return;

    if (index.indexOf('vlanid') >= 0) {
      var ethName = allValues["interface_".concat(index.split('_')[1])];

      if ($.inArray(value, vlansArray[ethName]) >= 0 && vlanValue === value && param === index.split('_')[1]) {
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
}; // DHCP validation rule removed - DHCP checkbox is disabled for VLAN interfaces, no validation needed

/**
 * Custom form validation rule for checking the presence of external IP host information.
 * @returns {boolean} - True if the external IP host information is provided when NAT is enabled, false otherwise.
 */


$.fn.form.settings.rules.extenalIpHost = function () {
  var allValues = networks.$formObj.form('get values');

  if (allValues.usenat === 'on') {
    // Get unmasked value for extipaddr (inputmask may return "_._._._" for empty)
    var extipaddr = networks.$extipaddr.inputmask('unmaskedvalue') || '';
    var exthostname = (allValues.exthostname || '').trim();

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


$.fn.form.settings.rules.validHostname = function (value) {
  if (!value || value === '') {
    return true; // Empty is handled by extenalIpHost rule
  } // RFC 952/RFC 1123 hostname validation
  // - Labels separated by dots
  // - Each label 1-63 chars
  // - Only alphanumeric and hyphens
  // - Cannot start/end with hyphen
  // - Total length max 253 chars


  var hostnameRegex = /^(?=.{1,253}$)(?!-)[a-zA-Z0-9-]{1,63}(?<!-)(\.[a-zA-Z0-9-]{1,63}(?<!-))*$/;
  return hostnameRegex.test(value);
};
/**
 * Static Routes Manager Module
 *
 * Manages static route configuration when multiple network interfaces exist
 */


var StaticRoutesManager = {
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
  availableInterfaces: [],
  // Will be populated from REST API

  /**
   * Initialize static routes management
   */
  initialize: function initialize() {
    // Cache elements
    StaticRoutesManager.$table = $('#static-routes-table');
    StaticRoutesManager.$section = $('#static-routes-section');
    StaticRoutesManager.$addButton = $('#add-new-route');
    StaticRoutesManager.$emptyPlaceholder = $('#static-routes-empty-placeholder');
    StaticRoutesManager.$tableContainer = $('#static-routes-table-container'); // Hide section if less than 2 interfaces

    StaticRoutesManager.updateVisibility(); // Initialize drag-and-drop

    StaticRoutesManager.initializeDragAndDrop(); // Add button handler

    StaticRoutesManager.$addButton.on('click', function (e) {
      e.preventDefault();
      StaticRoutesManager.addRoute();
    }); // Add first route button handler (in empty placeholder)

    $(document).on('click', '#add-first-route-button', function (e) {
      e.preventDefault();
      StaticRoutesManager.addRoute();
    }); // Delete button handler (delegated)

    StaticRoutesManager.$table.on('click', '.delete-route-button', function (e) {
      e.preventDefault();
      $(e.target).closest('tr').remove();
      StaticRoutesManager.updatePriorities();
      StaticRoutesManager.updateEmptyState();
      Form.dataChanged();
    }); // Copy button handler (delegated)

    StaticRoutesManager.$table.on('click', '.copy-route-button', function (e) {
      e.preventDefault();
      var $sourceRow = $(e.target).closest('tr');
      StaticRoutesManager.copyRoute($sourceRow);
    }); // Input change handlers

    StaticRoutesManager.$table.on('input change', '.network-input, .gateway-input, .description-input', function () {
      Form.dataChanged();
    }); // Paste handlers for IP address fields (enable clipboard paste with inputmask)

    StaticRoutesManager.$table.on('paste', '.network-input, .gateway-input', function (e) {
      e.preventDefault(); // Get pasted data from clipboard

      var pastedData = '';

      if (e.originalEvent && e.originalEvent.clipboardData && e.originalEvent.clipboardData.getData) {
        pastedData = e.originalEvent.clipboardData.getData('text');
      } else if (e.clipboardData && e.clipboardData.getData) {
        pastedData = e.clipboardData.getData('text');
      } else if (window.clipboardData && window.clipboardData.getData) {
        pastedData = window.clipboardData.getData('text'); // For IE
      } // Clean the pasted data (remove extra spaces, keep only valid IP characters)


      var cleanedData = pastedData.trim().replace(/[^0-9.]/g, ''); // Get the input element

      var $input = $(this); // Temporarily remove mask

      $input.inputmask('remove'); // Set the cleaned value

      $input.val(cleanedData); // Reapply the mask after a short delay

      setTimeout(function () {
        $input.inputmask({
          alias: 'ip',
          placeholder: '_'
        });
        $input.trigger('input');
        Form.dataChanged();
      }, 10);
    });
  },

  /**
   * Initialize or reinitialize drag-and-drop functionality
   */
  initializeDragAndDrop: function initializeDragAndDrop() {
    // Destroy existing tableDnD if it exists
    if (StaticRoutesManager.$table.data('tableDnD')) {
      StaticRoutesManager.$table.tableDnDUpdate();
    } // Initialize drag-and-drop


    StaticRoutesManager.$table.tableDnD({
      onDrop: function onDrop() {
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
  updateVisibility: function updateVisibility() {
    StaticRoutesManager.$section.show();
  },

  /**
   * Copy a route row (create duplicate)
   * @param {jQuery} $sourceRow - Source row to copy
   */
  copyRoute: function copyRoute($sourceRow) {
    var routeId = $sourceRow.attr('data-route-id');
    var subnetDropdownId = "subnet-route-".concat(routeId);
    var interfaceDropdownId = "interface-route-".concat(routeId); // Collect data from source row

    var routeData = {
      network: $sourceRow.find('.network-input').val(),
      subnet: $("#".concat(subnetDropdownId)).val(),
      gateway: $sourceRow.find('.gateway-input').val(),
      "interface": $("#".concat(interfaceDropdownId)).val() || '',
      description: $sourceRow.find('.description-input').val()
    }; // Add new route with copied data

    StaticRoutesManager.addRoute(routeData); // Reinitialize drag-and-drop after adding route

    StaticRoutesManager.initializeDragAndDrop();
  },

  /**
   * Update empty state visibility
   */
  updateEmptyState: function updateEmptyState() {
    var $existingRows = $('.route-row');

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
  addRoute: function addRoute() {
    var routeData = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : null;
    var $template = $('.route-row-template').last();
    var $newRow = $template.clone(true);
    var routeId = (routeData === null || routeData === void 0 ? void 0 : routeData.id) || "new_".concat(Date.now());
    $newRow.removeClass('route-row-template').addClass('route-row').attr('data-route-id', routeId).show(); // Set values if provided

    if (routeData) {
      $newRow.find('.network-input').val(routeData.network);
      $newRow.find('.gateway-input').val(routeData.gateway);
      $newRow.find('.description-input').val(routeData.description || '');
    } // Add to table


    var $existingRows = $('.route-row');

    if ($existingRows.length === 0) {
      $template.after($newRow);
    } else {
      $existingRows.last().after($newRow);
    } // Initialize subnet dropdown for this row


    StaticRoutesManager.initializeSubnetDropdown($newRow, (routeData === null || routeData === void 0 ? void 0 : routeData.subnet) || '24'); // Initialize interface dropdown for this row

    StaticRoutesManager.initializeInterfaceDropdown($newRow, (routeData === null || routeData === void 0 ? void 0 : routeData["interface"]) || ''); // Initialize inputmask for IP address fields

    $newRow.find('.ipaddress').inputmask({
      alias: 'ip',
      placeholder: '_'
    });
    StaticRoutesManager.updatePriorities();
    StaticRoutesManager.updateEmptyState();
    Form.dataChanged();
  },

  /**
   * Initialize subnet dropdown for a route row
   * @param {jQuery} $row - Row element
   * @param {string} selectedValue - Selected subnet value
   */
  initializeSubnetDropdown: function initializeSubnetDropdown($row, selectedValue) {
    var $container = $row.find('.subnet-dropdown-container');
    var dropdownId = "subnet-route-".concat($row.attr('data-route-id'));
    $container.html("<input type=\"hidden\" id=\"".concat(dropdownId, "\" />"));
    DynamicDropdownBuilder.buildDropdown(dropdownId, _defineProperty({}, dropdownId, selectedValue), {
      staticOptions: networks.getSubnetOptionsArray(),
      placeholder: globalTranslate.nw_SelectNetworkMask,
      allowEmpty: false,
      additionalClasses: ['search'],
      onChange: function onChange() {
        return Form.dataChanged();
      }
    });
  },

  /**
   * Initialize interface dropdown for a route row
   * @param {jQuery} $row - Row element
   * @param {string} selectedValue - Selected interface value (empty string = auto)
   */
  initializeInterfaceDropdown: function initializeInterfaceDropdown($row, selectedValue) {
    var $container = $row.find('.interface-dropdown-container');
    var dropdownId = "interface-route-".concat($row.attr('data-route-id'));
    $container.html("<input type=\"hidden\" id=\"".concat(dropdownId, "\" />")); // Build dropdown options: "Auto" + available interfaces

    var options = [{
      value: '',
      text: globalTranslate.nw_Auto
    }].concat(_toConsumableArray(StaticRoutesManager.availableInterfaces.map(function (iface) {
      return {
        value: iface.value,
        text: iface.label
      };
    }))); // Prepare form data for DynamicDropdownBuilder

    var formData = {};
    formData[dropdownId] = selectedValue || ''; // Ensure we pass empty string for "Auto"

    DynamicDropdownBuilder.buildDropdown(dropdownId, formData, {
      staticOptions: options,
      placeholder: globalTranslate.nw_SelectInterface,
      allowEmpty: false,
      onChange: function onChange() {
        return Form.dataChanged();
      }
    });
  },

  /**
   * Update route priorities based on table order
   */
  updatePriorities: function updatePriorities() {
    $('.route-row').each(function (index, row) {
      $(row).attr('data-priority', index + 1);
    });
  },

  /**
   * Load routes from data
   * @param {Array} routesData - Array of route objects
   */
  loadRoutes: function loadRoutes(routesData) {
    // Clear existing routes
    $('.route-row').remove(); // Add each route

    if (routesData && routesData.length > 0) {
      routesData.forEach(function (route) {
        StaticRoutesManager.addRoute(route);
      });
    } else {
      // Show empty state if no routes
      StaticRoutesManager.updateEmptyState();
    } // Reinitialize drag-and-drop after adding routes


    StaticRoutesManager.initializeDragAndDrop();
  },

  /**
   * Collect routes from table
   * @returns {Array} Array of route objects
   */
  collectRoutes: function collectRoutes() {
    var routes = [];
    $('.route-row').each(function (index, row) {
      var $row = $(row);
      var routeId = $row.attr('data-route-id');
      var subnetDropdownId = "subnet-route-".concat(routeId);
      var interfaceDropdownId = "interface-route-".concat(routeId);
      routes.push({
        id: routeId.startsWith('new_') ? null : routeId,
        network: $row.find('.network-input').val(),
        subnet: $("#".concat(subnetDropdownId)).val(),
        gateway: $row.find('.gateway-input').val(),
        "interface": $("#".concat(interfaceDropdownId)).val() || '',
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

$(document).ready(function () {
  networks.initialize();
});
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9OZXR3b3JrL25ldHdvcmstbW9kaWZ5LmpzIl0sIm5hbWVzIjpbIm5ldHdvcmtzIiwiJGdldE15SXBCdXR0b24iLCIkZm9ybU9iaiIsIiRkcm9wRG93bnMiLCIkZXh0aXBhZGRyIiwiJGlwYWRkcmVzc0lucHV0IiwidmxhbnNBcnJheSIsIiRub3RTaG93T25Eb2NrZXJEaXZzIiwidmFsaWRhdGVSdWxlcyIsImV4dGlwYWRkciIsIm9wdGlvbmFsIiwicnVsZXMiLCJ0eXBlIiwicHJvbXB0IiwiZ2xvYmFsVHJhbnNsYXRlIiwibndfVmFsaWRhdGVFeHRJcHBhZGRyTm90UmlnaHQiLCJud19WYWxpZGF0ZUV4dElwcGFkZHJPckhvc3RJc0VtcHR5IiwiZXh0aG9zdG5hbWUiLCJkZXBlbmRzIiwibndfVmFsaWRhdGVIb3N0bmFtZUludmFsaWQiLCJpbml0aWFsaXplIiwiJCIsImxvYWRDb25maWd1cmF0aW9uIiwiY2hlY2tib3giLCJvbkNoYW5nZSIsInRvZ2dsZURpc2FibGVkRmllbGRDbGFzcyIsImRyb3Bkb3duIiwib24iLCJlIiwicHJldmVudERlZmF1bHQiLCJhZGRDbGFzcyIsIlN5c2luZm9BUEkiLCJnZXRFeHRlcm5hbElwSW5mbyIsImNiQWZ0ZXJHZXRFeHRlcm5hbElwIiwiaW5wdXRtYXNrIiwiYWxpYXMiLCJpbml0aWFsaXplRm9ybSIsIlN0YXRpY1JvdXRlc01hbmFnZXIiLCJmb3JtIiwiaGlkZSIsInJlc3BvbnNlIiwicmVtb3ZlQ2xhc3MiLCJyZXN1bHQiLCJkYXRhIiwiaXAiLCJVc2VyTWVzc2FnZSIsInNob3dFcnJvciIsIm53X0Vycm9yR2V0dGluZ0V4dGVybmFsSXAiLCJjdXJyZW50RXh0SXBBZGRyIiwicG9ydE1hdGNoIiwibWF0Y2giLCJwb3J0IiwibmV3RXh0SXBBZGRyIiwidHJpZ2dlciIsInVwZGF0ZU5BVEhlbHBUZXh0IiwicG9ydHMiLCJTSVBQb3J0IiwiVExTX1BPUlQiLCJSVFBQb3J0RnJvbSIsIlJUUFBvcnRUbyIsIiRzaXBQb3J0VmFsdWVzIiwibGVuZ3RoIiwic2lwVGV4dCIsImkxOG4iLCJodG1sIiwiJHJ0cFBvcnRWYWx1ZXMiLCJydHBUZXh0IiwiJGR1YWxTdGFja1NpcFBvcnRWYWx1ZXMiLCJkdWFsU3RhY2tTaXBUZXh0IiwiJGR1YWxTdGFja1J0cFBvcnRWYWx1ZXMiLCJkdWFsU3RhY2tSdHBUZXh0IiwidXBkYXRlUG9ydExhYmVscyIsIiRzaXBMYWJlbCIsInNpcExhYmVsVGV4dCIsInRleHQiLCIkdGxzTGFiZWwiLCJ0bHNMYWJlbFRleHQiLCIkZHVhbFN0YWNrU2lwTGFiZWwiLCJkdWFsU3RhY2tTaXBMYWJlbFRleHQiLCIkZHVhbFN0YWNrVGxzTGFiZWwiLCJkdWFsU3RhY2tUbHNMYWJlbFRleHQiLCJlYWNoIiwiaW5kZXgiLCJvYmoiLCJldGgiLCJhdHRyIiwiJGlwdjRNb2RlRHJvcGRvd24iLCJpcHY0TW9kZSIsImlzRGhjcEVuYWJsZWQiLCIkaXBBZGRyZXNzR3JvdXAiLCIkZ2F0ZXdheUZpZWxkIiwiJGRoY3BJbmZvTWVzc2FnZSIsImlzSW50ZXJuZXRJbnRlcmZhY2UiLCJ2YWwiLCJpc0RvY2tlckludGVyZmFjZSIsInNob3ciLCJhZGROZXdGb3JtUnVsZXMiLCJ1cGRhdGVEdWFsU3RhY2tOYXRMb2dpYyIsInRvZ2dsZUlQdjZGaWVsZHMiLCJpbnRlcmZhY2VJZCIsIiRpcHY2TW9kZURyb3Bkb3duIiwiaXB2Nk1vZGUiLCIkbWFudWFsRmllbGRzQ29udGFpbmVyIiwiJGF1dG9JbmZvTWVzc2FnZSIsIiRpcHY2SW50ZXJuZXRTZXR0aW5ncyIsImlzRHVhbFN0YWNrTW9kZSIsImlwdjRhZGRyIiwiJGRoY3BDaGVja2JveCIsImRoY3BFbmFibGVkIiwiZ2F0ZXdheSIsImlwdjZhZGRyTWFudWFsIiwiaXB2NmFkZHJBdXRvIiwiaXB2NmFkZHIiLCJoYXNJcHY0IiwidHJpbSIsImhhc0lwdjYiLCJpcHY2TG93ZXIiLCJ0b0xvd2VyQ2FzZSIsImlwdjZXaXRob3V0Q2lkciIsInNwbGl0IiwiaXNHbG9iYWxVbmljYXN0IiwidGVzdCIsImlzTmF0RW5hYmxlZCIsImFueUR1YWxTdGFjayIsInRhYiIsIiRzdGFuZGFyZE5hdFNlY3Rpb24iLCIkZHVhbFN0YWNrU2VjdGlvbiIsIiRleHRob3N0bmFtZUlucHV0IiwiJHN0YW5kYXJkSG9zdG5hbWVXcmFwcGVyIiwiZmluZCIsImhhcyIsImZpcnN0IiwiJGR1YWxTdGFja0hvc3RuYW1lV3JhcHBlciIsIiRleHRlcm5hbFNpcFBvcnRJbnB1dCIsIiRleHRlcm5hbFRsc1BvcnRJbnB1dCIsIiRzdGFuZGFyZFNpcFBvcnRXcmFwcGVyIiwiJHN0YW5kYXJkVGxzUG9ydFdyYXBwZXIiLCIkZHVhbFN0YWNrU2lwUG9ydFdyYXBwZXIiLCIkZHVhbFN0YWNrVGxzUG9ydFdyYXBwZXIiLCJhcHBlbmRUbyIsIiRhdXRvVXBkYXRlQ2hlY2tib3giLCJwYXJlbnQiLCJob3N0bmFtZSIsIm53X1ZhbGlkYXRlRXh0ZXJuYWxIb3N0bmFtZUVtcHR5IiwiZmllbGRzIiwibmV3Um93SWQiLCJuYW1lQ2xhc3MiLCJpZGVudGlmaWVyIiwibndfVmFsaWRhdGVOYW1lSXNOb3RCZUVtcHR5IiwidmxhbkNsYXNzIiwibndfVmFsaWRhdGVWbGFuUmFuZ2UiLCJud19WYWxpZGF0ZVZsYW5Dcm9zcyIsImlwYWRkckNsYXNzIiwibndfVmFsaWRhdGVJcHBhZGRySXNFbXB0eSIsIm53X1ZhbGlkYXRlSXBwYWRkck5vdFJpZ2h0IiwiY2JCZWZvcmVTZW5kRm9ybSIsInNldHRpbmdzIiwiT2JqZWN0IiwiYXNzaWduIiwic3RhdGljUm91dGVzIiwiY29sbGVjdFJvdXRlcyIsIiRpbnB1dCIsIm5hbWUiLCJwcm9wIiwidmFsdWUiLCJ1bmRlZmluZWQiLCJTdHJpbmciLCIkc2VsZWN0IiwidXNlbmF0IiwiJGF1dG9VcGRhdGVEaXYiLCJhdXRvVXBkYXRlRXh0ZXJuYWxJcCIsImtleXMiLCJmb3JFYWNoIiwia2V5IiwiaXB2NE1vZGVNYXRjaCIsIm1vZGUiLCIkY2hlY2tlZFJhZGlvIiwiaW50ZXJuZXRfaW50ZXJmYWNlIiwiaXB2Nk1vZGVNYXRjaCIsInN1Ym5ldEtleSIsImdsb2JhbEhvc3RuYW1lIiwiY2JBZnRlclNlbmRGb3JtIiwiRm9ybSIsInVybCIsImlubGluZSIsImFwaVNldHRpbmdzIiwiZW5hYmxlZCIsImFwaU9iamVjdCIsIk5ldHdvcmtBUEkiLCJzYXZlTWV0aG9kIiwiYWZ0ZXJTdWJtaXRJbmRleFVybCIsImdsb2JhbFJvb3RVcmwiLCJhZnRlclN1Ym1pdE1vZGlmeVVybCIsImdldENvbmZpZyIsInBvcHVsYXRlRm9ybSIsImlzRG9ja2VyIiwic2hvd011bHRpU3RyaW5nIiwibWVzc2FnZXMiLCJzaG93RG9ja2VyTmV0d29ya0luZm8iLCJjb25zb2xlIiwid2FybiIsImNpZHJUb05ldG1hc2siLCJjaWRyIiwibWFzayIsImpvaW4iLCJjcmVhdGVJbnRlcmZhY2VUYWJzIiwiJG1lbnUiLCIkY29udGVudCIsImVtcHR5IiwiaW50ZXJmYWNlcyIsImlmYWNlIiwidGFiSWQiLCJpZCIsInRhYkxhYmVsIiwidmxhbmlkIiwiaXNBY3RpdmUiLCJhcHBlbmQiLCJjYW5EZWxldGUiLCJwYXJzZUludCIsImRlbGV0ZUJ1dHRvbiIsIm53X0RlbGV0ZUN1cnJlbnRJbnRlcmZhY2UiLCJjcmVhdGVJbnRlcmZhY2VGb3JtIiwidGVtcGxhdGUiLCJjcmVhdGVUZW1wbGF0ZUZvcm0iLCJwaHlzaWNhbEludGVyZmFjZXMiLCJ0b1N0cmluZyIsInBoeXNpY2FsSW50ZXJmYWNlT3B0aW9ucyIsInZhbHVlcyIsIkR5bmFtaWNEcm9wZG93bkJ1aWxkZXIiLCJidWlsZERyb3Bkb3duIiwiaW50ZXJmYWNlXzAiLCJzdGF0aWNPcHRpb25zIiwicGxhY2Vob2xkZXIiLCJud19TZWxlY3RJbnRlcmZhY2UiLCJhbGxvd0VtcHR5IiwiaXB2NE1vZGVPcHRpb25zIiwibndfSVB2NE1vZGVNYW51YWwiLCJud19JUHY0TW9kZURIQ1AiLCJpcHY0X21vZGVfMCIsIm53X1NlbGVjdElQdjRNb2RlIiwiZGF0YUNoYW5nZWQiLCJzdWJuZXRfMCIsImdldFN1Ym5ldE9wdGlvbnNBcnJheSIsIm53X1NlbGVjdE5ldHdvcmtNYXNrIiwiYWRkaXRpb25hbENsYXNzZXMiLCJmaWVsZE5hbWUiLCJmb3JtRGF0YSIsInN1Ym5ldCIsImlwdjRNb2RlRmllbGROYW1lIiwiaXB2NE1vZGVGb3JtRGF0YSIsImRoY3AiLCJpcHY2TW9kZUZpZWxkTmFtZSIsImlwdjZNb2RlRm9ybURhdGEiLCJpcHY2X21vZGUiLCJpc1ZsYW4iLCJpcHY2TW9kZU9wdGlvbnMiLCJud19JUHY2TW9kZU9mZiIsIm53X0lQdjZNb2RlTWFudWFsIiwibndfSVB2Nk1vZGVBdXRvIiwibndfU2VsZWN0SVB2Nk1vZGUiLCJpcHY2U3VibmV0RmllbGROYW1lIiwiaXB2NlN1Ym5ldEZvcm1EYXRhIiwiaXB2Nl9zdWJuZXQiLCJnZXRJcHY2U3VibmV0T3B0aW9uc0FycmF5IiwibndfU2VsZWN0SVB2NlN1Ym5ldCIsInVwZGF0ZVZpc2liaWxpdHkiLCJvZmYiLCIkYnV0dG9uIiwicmVtb3ZlIiwiJHRhYkNvbnRlbnQiLCIkZmlyc3RUYWIiLCJlbmFibGVEaXJyaXR5IiwiY2hlY2tWYWx1ZXMiLCIkdmxhbklucHV0IiwicmVwbGFjZSIsInZsYW5WYWx1ZSIsInNlbGVjdGVkSW50ZXJmYWNlSWQiLCIkdGFiIiwicHJlcGVuZCIsIiRkcm9wZG93biIsIm9yaWdpbmFsU2F2ZUluaXRpYWxWYWx1ZXMiLCJzYXZlSW5pdGlhbFZhbHVlcyIsIm9yaWdpbmFsQ2hlY2tWYWx1ZXMiLCJmb21hbnRpY1ZhbHVlcyIsIm1hbnVhbFZhbHVlcyIsIiRmaWVsZCIsImlzIiwib2xkRm9ybVZhbHVlcyIsIm5ld0Zvcm1WYWx1ZXMiLCJKU09OIiwic3RyaW5naWZ5IiwiJHN1Ym1pdEJ1dHRvbiIsIiRkcm9wZG93blN1Ym1pdCIsInNldEV2ZW50cyIsImludGVybmV0IiwiZG5zR2F0ZXdheVZpc2libGUiLCJkaGNwRGlzYWJsZWQiLCJkaGNwQ2hlY2tlZCIsImhvc3RuYW1lUGxhY2Vob2xkZXIiLCJud19QbGFjZWhvbGRlckRoY3BIb3N0bmFtZSIsInByaW1hcnlEbnNQbGFjZWhvbGRlciIsIm53X1BsYWNlaG9sZGVyRGhjcERucyIsImN1cnJlbnRQcmltYXJ5ZG5zIiwicHJpbWFyeWRucyIsInNlY29uZGFyeURuc1BsYWNlaG9sZGVyIiwiY3VycmVudFNlY29uZGFyeWRucyIsInNlY29uZGFyeWRucyIsImlwdjZQcmltYXJ5RG5zUGxhY2Vob2xkZXIiLCJud19QbGFjZWhvbGRlcklQdjZEbnMiLCJpcHY2U2Vjb25kYXJ5RG5zUGxhY2Vob2xkZXIiLCJTZWN1cml0eVV0aWxzIiwiZXNjYXBlSHRtbCIsImlwYWRkciIsIm53X0ludGVyZmFjZU5hbWUiLCJud19JbnRlcm5ldEludGVyZmFjZSIsIm53X1ZsYW5JRCIsIm53X0lQdjRDb25maWd1cmF0aW9uIiwibndfSVB2NE1vZGUiLCJud19JUEFkZHJlc3MiLCJud19OZXR3b3JrTWFzayIsIm53X0dhdGV3YXkiLCJud19JbnRlcm5ldElQdjQiLCJud19QcmltYXJ5RE5TIiwibndfU2Vjb25kYXJ5RE5TIiwibndfREhDUEluZm9IZWFkZXIiLCJud19ESENQSW5mb0lQIiwiY3VycmVudElwYWRkciIsIm53X0RIQ1BJbmZvU3VibmV0IiwiY3VycmVudFN1Ym5ldCIsIm53X0RIQ1BJbmZvR2F0ZXdheSIsImN1cnJlbnRHYXRld2F5IiwibndfREhDUEluZm9ETlMiLCJkb21haW4iLCJud19ESENQSW5mb0RvbWFpbiIsIm53X0RvY2tlcklQdjRJbmZvIiwibndfRG9ja2VySVB2NEluZm9Ob3RlIiwibndfSVB2NkNvbmZpZ3VyYXRpb24iLCJud19JUHY2TW9kZSIsImN1cnJlbnRJcHY2YWRkciIsIm53X0lQdjZBZGRyZXNzIiwibndfSVB2NlN1Ym5ldCIsIm53X0lQdjZHYXRld2F5IiwiaXB2Nl9nYXRld2F5IiwibndfSW50ZXJuZXRJUHY2IiwibndfSVB2NlByaW1hcnlETlMiLCJjdXJyZW50UHJpbWFyeWRuczYiLCJwcmltYXJ5ZG5zNiIsIm53X0lQdjZTZWNvbmRhcnlETlMiLCJjdXJyZW50U2Vjb25kYXJ5ZG5zNiIsInNlY29uZGFyeWRuczYiLCJud19JUHY2QXV0b0luZm9IZWFkZXIiLCJud19JUHY2QXV0b0luZm9BZGRyZXNzIiwibndfSVB2NkF1dG9JbmZvUHJlZml4IiwiY3VycmVudElwdjZfc3VibmV0IiwiY3VycmVudElwdjZfZ2F0ZXdheSIsIm53X0lQdjZBdXRvSW5mb0dhdGV3YXkiLCJud19Vc2VESENQIiwib3B0aW9ucyIsImkiLCJkZXNjcmlwdGlvbiIsInB1c2giLCJmaXJzdEludGVyZmFjZSIsImN1cnJlbnRIb3N0bmFtZSIsIm5hdCIsIkFVVE9fVVBEQVRFX0VYVEVSTkFMX0lQIiwiYXZhaWxhYmxlSW50ZXJmYWNlcyIsImxvYWRSb3V0ZXMiLCJpbml0aWFsaXplRGlycml0eSIsImZuIiwiZiIsImEiLCJpcHY2UGF0dGVybiIsImlwYWRkcmVzcyIsImlwYWRkcldpdGhQb3J0T3B0aW9uYWwiLCJjaGVja1ZsYW4iLCJwYXJhbSIsImFsbFZhbHVlcyIsIm5ld0V0aE5hbWUiLCJ2bGFuaWRfMCIsImluZGV4T2YiLCJldGhOYW1lIiwiaW5BcnJheSIsImV4dGVuYWxJcEhvc3QiLCJ2YWxpZEhvc3RuYW1lIiwiaG9zdG5hbWVSZWdleCIsIiR0YWJsZSIsIiRzZWN0aW9uIiwiJGFkZEJ1dHRvbiIsIiR0YWJsZUNvbnRhaW5lciIsIiRlbXB0eVBsYWNlaG9sZGVyIiwicm91dGVzIiwiaW5pdGlhbGl6ZURyYWdBbmREcm9wIiwiYWRkUm91dGUiLCJkb2N1bWVudCIsInRhcmdldCIsImNsb3Nlc3QiLCJ1cGRhdGVQcmlvcml0aWVzIiwidXBkYXRlRW1wdHlTdGF0ZSIsIiRzb3VyY2VSb3ciLCJjb3B5Um91dGUiLCJwYXN0ZWREYXRhIiwib3JpZ2luYWxFdmVudCIsImNsaXBib2FyZERhdGEiLCJnZXREYXRhIiwid2luZG93IiwiY2xlYW5lZERhdGEiLCJzZXRUaW1lb3V0IiwidGFibGVEbkRVcGRhdGUiLCJ0YWJsZURuRCIsIm9uRHJvcCIsImRyYWdIYW5kbGUiLCJyb3V0ZUlkIiwic3VibmV0RHJvcGRvd25JZCIsImludGVyZmFjZURyb3Bkb3duSWQiLCJyb3V0ZURhdGEiLCJuZXR3b3JrIiwiJGV4aXN0aW5nUm93cyIsIiR0ZW1wbGF0ZSIsImxhc3QiLCIkbmV3Um93IiwiY2xvbmUiLCJEYXRlIiwibm93IiwiYWZ0ZXIiLCJpbml0aWFsaXplU3VibmV0RHJvcGRvd24iLCJpbml0aWFsaXplSW50ZXJmYWNlRHJvcGRvd24iLCIkcm93Iiwic2VsZWN0ZWRWYWx1ZSIsIiRjb250YWluZXIiLCJkcm9wZG93bklkIiwibndfQXV0byIsIm1hcCIsImxhYmVsIiwicm93Iiwicm91dGVzRGF0YSIsInJvdXRlIiwic3RhcnRzV2l0aCIsInByaW9yaXR5IiwicmVhZHkiXSwibWFwcGluZ3MiOiI7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQTtBQUNBOztBQUVBOztBQUVBO0FBQ0E7QUFDQTtBQUNBO0FBQ0E7QUFDQSxJQUFNQSxRQUFRLEdBQUc7QUFDYjtBQUNKO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSxjQUFjLEVBQUUsSUFMSDs7QUFPYjtBQUNKO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSxRQUFRLEVBQUUsSUFYRztBQWFiQyxFQUFBQSxVQUFVLEVBQUUsSUFiQztBQWNiQyxFQUFBQSxVQUFVLEVBQUUsSUFkQztBQWViQyxFQUFBQSxlQUFlLEVBQUUsSUFmSjtBQWdCYkMsRUFBQUEsVUFBVSxFQUFFLEVBaEJDOztBQWtCYjtBQUNKO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSxvQkFBb0IsRUFBRSxJQXRCVDs7QUF3QmI7QUFDSjtBQUNBO0FBQ0E7QUFDQTtBQUNJQyxFQUFBQSxhQUFhLEVBQUU7QUFDWEMsSUFBQUEsU0FBUyxFQUFFO0FBQ1BDLE1BQUFBLFFBQVEsRUFBRSxJQURIO0FBRVBDLE1BQUFBLEtBQUssRUFBRSxDQUNIO0FBQ0lDLFFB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RCxPQUFuQixDQUF0QjtBQUNBLFVBQU1FLG1CQUFtQiw2QkFBc0JGLE9BQXRCLENBQXpCO0FBRUFyQixNQUFBQSxNQUFNLENBQUM5QixJQUFQLENBQVk7QUFDUnBKLFFBQUFBLEVBQUUsRUFBRXVNLE9BQU8sQ0FBQ3lCLFVBQVIsQ0FBbUIsTUFBbkIsSUFBNkIsSUFBN0IsR0FBb0N6QixPQURoQztBQUVSSSxRQUFBQSxPQUFPLEVBQUVXLElBQUksQ0FBQ3pTLElBQUwsQ0FBVSxnQkFBVixFQUE0QnBDLEdBQTVCLEVBRkQ7QUFHUjBKLFFBQUFBLE1BQU0sRUFBRWxPLENBQUMsWUFBS3VZLGdCQUFMLEVBQUQsQ0FBMEIvVCxHQUExQixFQUhBO0FBSVJnQixRQUFBQSxPQUFPLEVBQUU2VCxJQUFJLENBQUN6UyxJQUFMLENBQVUsZ0JBQVYsRUFBNEJwQyxHQUE1QixFQUpEO0FBS1IscUJBQVd4RSxDQUFDLFlBQUt3WSxtQkFBTCxFQUFELENBQTZCaFUsR0FBN0IsTUFBc0MsRUFMekM7QUFNUjBRLFFBQUFBLFdBQVcsRUFBRW1FLElBQUksQ0FBQ3pTLElBQUwsQ0FBVSxvQkFBVixFQUFnQ3BDLEdBQWhDLEVBTkw7QUFPUndWLFFBQUFBLFFBQVEsRUFBRW5XLEtBQUssR0FBRztBQVBWLE9BQVo7QUFTSCxLQWZEO0FBZ0JBLFdBQU9vVCxNQUFQO0FBQ0g7QUFuVXVCLENBQTVCO0FBc1VBO0FBQ0E7QUFDQTs7QUFDQWpYLENBQUMsQ0FBQ29YLFFBQUQsQ0FBRCxDQUFZNkMsS0FBWixDQUFrQixZQUFNO0FBQ3BCdGIsRUFBQUEsUUFBUSxDQUFDb0IsVUFBVDtBQUNILENBRkQiLCJzb3VyY2VzQ29udGVudCI6WyIvKlxuICogTWlrb1BCWCAtIGZyZWUgcGhvbmUgc3lzdGVtIGZvciBzbWFsbCBidXNpbmVzc1xuICogQ29weXJpZ2h0IMKpIDIwMTctMjAyMyBBbGV4ZXkgUG9ydG5vdiBhbmQgTmlrb2xheSBCZWtldG92XG4gKlxuICogVGhpcyBwcm9ncmFtIGlzIGZyZWUgc29mdHdhcmU6IHlvdSBjYW4gcmVkaXN0cmlidXRlIGl0IGFuZC9vciBtb2RpZnlcbiAqIGl0IHVuZGVyIHRoZSB0ZXJtcyBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYXMgcHVibGlzaGVkIGJ5XG4gKiB0aGUgRnJlZSBTb2Z0d2FyZSBGb3VuZGF0aW9uOyBlaXRoZXIgdmVyc2lvbiAzIG9mIHRoZSBMaWNlbnNlLCBvclxuICogKGF0IHlvdXIgb3B0aW9uKSBhbnkgbGF0ZXIgdmVyc2lvbi5cbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZGlzdHJpYnV0ZWQgaW4gdGhlIGhvcGUgdGhhdCBpdCB3aWxsIGJlIHVzZWZ1bCxcbiAqIGJ1dCBXSVRIT1VUIEFOWSBXQVJSQU5UWTsgd2l0aG91dCBldmVuIHRoZSBpbXBsaWVkIHdhcnJhbnR5IG9mXG4gKiBNRVJDSEFOVEFCSUxJVFkgb3IgRklUTkVTUyBGT1IgQSBQQVJUSUNVTEFSIFBVUlBPU0UuICBTZWUgdGhlXG4gKiBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBmb3IgbW9yZSBkZXRhaWxzLlxuICpcbiAqIFlvdSBzaG91bGQgaGF2ZSByZWNlaXZlZCBhIGNvcHkgb2YgdGhlIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGFsb25nIHdpdGggdGhpcyBwcm9ncmFtLlxuICogSWYgbm90LCBzZWUgPGh0dHBzOi8vd3d3LmdudS5vcmcvbGljZW5zZXMvPi5cbiAqL1xuXG4vKiBnbG9iYWwgZ2xvYmFsUm9vdFVybCxnbG9iYWxUcmFuc2xhdGUsIEZvcm0sIFN5c2luZm9BUEksIE5ldHdvcmtBUEksIFVzZXJNZXNzYWdlLCBEeW5hbWljRHJvcGRvd25CdWlsZGVyICovXG5cbi8qKlxuICogT2JqZWN0IGZvciBtYW5hZ2luZyBuZXR3b3JrIHNldHRpbmdzXG4gKlxuICogQG1vZHVsZSBuZXR3b3Jrc1xuICovXG5jb25zdCBuZXR3b3JrcyA9IHtcbiAgICAvKipcbiAgICAgKiBSZXNvbHZlZCBpbiBpbml0aWFsaXplKCkg4oCUIG11c3Qgbm90IGNhbGwgJCgpIGF0IG1vZHVsZS1sb2FkIHRpbWUuXG4gICAgICogQHR5cGUge2pRdWVyeX1cbiAgICAgKi9cbiAgICAkZ2V0TXlJcEJ1dHRvbjogbnVsbCxcblxuICAgIC8qKlxuICAgICAqIGpRdWVyeSBvYmplY3QgZm9yIHRoZSBmb3JtLlxuICAgICAqIEB0eXBlIHtqUXVlcnl9XG4gICAgICovXG4gICAgJGZvcm1PYmo6IG51bGwsXG5cbiAgICAkZHJvcERvd25zOiBudWxsLFxuICAgICRleHRpcGFkZHI6IG51bGwsXG4gICAgJGlwYWRkcmVzc0lucHV0OiBudWxsLFxuICAgIHZsYW5zQXJyYXk6IHt9LFxuXG4gICAgLyoqXG4gICAgICogalF1ZXJ5IG9iamVjdCBmb3IgdGhlIGVsZW1lbnRzIHdpdGggd2Ugc2hvdWxkIGhpZGUgZnJvbSB0aGUgZm9ybSBmb3IgZG9ja2VyIGluc3RhbGxhdGlvbi5cbiAgICAgKiBAdHlwZSB7alF1ZXJ5fVxuICAgICAqL1xuICAgICRub3RTaG93T25Eb2NrZXJEaXZzOiBudWxsLFxuXG4gICAgLyoqXG4gICAgICogVmFsaWRhdGlvbiBydWxlcyBmb3IgdGhlIGZvcm0gZmllbGRzIGJlZm9yZSBzdWJtaXNzaW9uLlxuICAgICAqXG4gICAgICogQHR5cGUge29iamVjdH1cbiAgICAgKi9cbiAgICB2YWxpZGF0ZVJ1bGVzOiB7XG4gICAgICAgIGV4dGlwYWRkcjoge1xuICAgICAgICAgICAgb3B0aW9uYWw6IHRydWUsXG4gICAgICAgICAgICBydWxlczogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2lwYWRkcldpdGhQb3J0T3B0aW9uYWwnLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19WYWxpZGF0ZUV4dElwcGFkZHJOb3RSaWdodCxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2V4dGVuYWxJcEhvc3QnLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19WYWxpZGF0ZUV4dElwcGFkZHJPckhvc3RJc0VtcHR5LFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBdLFxuICAgICAgICB9LFxuICAgICAgICBleHRob3N0bmFtZToge1xuICAgICAgICAgICAgZGVwZW5kczogJ3VzZW5hdCcsXG4gICAgICAgICAgICBydWxlczogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2V4dGVuYWxJcEhvc3QnLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19WYWxpZGF0ZUV4dElwcGFkZHJPckhvc3RJc0VtcHR5LFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAndmFsaWRIb3N0bmFtZScsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLm53X1ZhbGlkYXRlSG9zdG5hbWVJbnZhbGlkLFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBdLFxuICAgICAgICB9LFxuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplcyB0aGUgbmV0d29yayBzZXR0aW5ncyBmb3JtLlxuICAgICAqL1xuICAgIGluaXRpYWxpemUoKSB7XG4gICAgICAgIG5ldHdvcmtzLiRnZXRNeUlwQnV0dG9uID0gJCgnI2dldG15aXAnKTtcbiAgICAgICAgbmV0d29ya3MuJGZvcm1PYmogPSAkKCcjbmV0d29yay1mb3JtJyk7XG4gICAgICAgIG5ldHdvcmtzLiRkcm9wRG93bnMgPSAkKCcjbmV0d29yay1mb3JtIC5kcm9wZG93bicpO1xuICAgICAgICBuZXR3b3Jrcy4kZXh0aXBhZGRyID0gJCgnI2V4dGlwYWRkcicpO1xuICAgICAgICBuZXR3b3Jrcy4kaXBhZGRyZXNzSW5wdXQgPSAkKCcuaXBhZGRyZXNzJyk7XG4gICAgICAgIG5ldHdvcmtzLiRub3RTaG93T25Eb2NrZXJEaXZzID0gJCgnLmRvLW5vdC1zaG93LWlmLWRvY2tlcicpO1xuXG4gICAgICAgIC8vIExvYWQgY29uZmlndXJhdGlvbiB2aWEgUkVTVCBBUElcbiAgICAgICAgbmV0d29ya3MubG9hZENvbmZpZ3VyYXRpb24oKTtcblxuICAgICAgICAvLyBIYW5kbGVzIHRoZSBjaGFuZ2UgZXZlbnQgb2YgdGhlICd1c2VuYXQtY2hlY2tib3gnLlxuICAgICAgICAkKCcjdXNlbmF0LWNoZWNrYm94JykuY2hlY2tib3goe1xuICAgICAgICAgICAgb25DaGFuZ2UoKSB7XG4gICAgICAgICAgICAgICAgbmV0d29ya3MudG9nZ2xlRGlzYWJsZWRGaWVsZENsYXNzKCk7XG4gICAgICAgICAgICB9LFxuICAgICAgICB9KTtcbiAgICAgICAgbmV0d29ya3MuJGRyb3BEb3ducy5kcm9wZG93bigpO1xuXG4gICAgICAgIC8vIERIQ1AgY2hlY2tib3ggaGFuZGxlcnMgd2lsbCBiZSBib3VuZCBhZnRlciB0YWJzIGFyZSBjcmVhdGVkIGR5bmFtaWNhbGx5XG5cbiAgICAgICAgbmV0d29ya3MuJGdldE15SXBCdXR0b24ub24oJ2NsaWNrJywgKGUpID0+IHtcbiAgICAgICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgICAgIG5ldHdvcmtzLiRnZXRNeUlwQnV0dG9uLmFkZENsYXNzKCdsb2FkaW5nIGRpc2FibGVkJyk7XG4gICAgICAgICAgICBTeXNpbmZvQVBJLmdldEV4dGVybmFsSXBJbmZvKG5ldHdvcmtzLmNiQWZ0ZXJHZXRFeHRlcm5hbElwKTtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gRGVsZXRlIGJ1dHRvbiBoYW5kbGVyIHdpbGwgYmUgYm91bmQgYWZ0ZXIgdGFicyBhcmUgY3JlYXRlZCBkeW5hbWljYWxseVxuICAgICAgICBuZXR3b3Jrcy4kaXBhZGRyZXNzSW5wdXQuaW5wdXRtYXNrKHthbGlhczogJ2lwJywgJ3BsYWNlaG9sZGVyJzogJ18nfSk7XG5cbiAgICAgICAgLy8gQXBwbHkgSVAgbWFzayBmb3IgZXh0ZXJuYWwgSVAgYWRkcmVzcyBmaWVsZFxuICAgICAgICBuZXR3b3Jrcy4kZXh0aXBhZGRyLmlucHV0bWFzayh7YWxpYXM6ICdpcCcsICdwbGFjZWhvbGRlcic6ICdfJ30pO1xuXG4gICAgICAgIG5ldHdvcmtzLmluaXRpYWxpemVGb3JtKCk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBzdGF0aWMgcm91dGVzIG1hbmFnZXJcbiAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci5pbml0aWFsaXplKCk7XG5cbiAgICAgICAgLy8gSGlkZSBzdGF0aWMgcm91dGVzIHNlY3Rpb24gaW4gRG9ja2VyIChtYW5hZ2VkIHZpYSBkby1ub3Qtc2hvdy1pZi1kb2NrZXIgY2xhc3MpXG4gICAgICAgIGlmIChuZXR3b3Jrcy4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWUnLCdpcy1kb2NrZXInKT09PVwiMVwiKSB7XG4gICAgICAgICAgICBuZXR3b3Jrcy4kbm90U2hvd09uRG9ja2VyRGl2cy5oaWRlKCk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2FsbGJhY2sgZnVuY3Rpb24gZXhlY3V0ZWQgYWZ0ZXIgZ2V0dGluZyB0aGUgZXh0ZXJuYWwgSVAgZnJvbSBhIHJlbW90ZSBzZXJ2ZXIuXG4gICAgICogQHBhcmFtIHtib29sZWFufE9iamVjdH0gcmVzcG9uc2UgLSBUaGUgcmVzcG9uc2UgcmVjZWl2ZWQgZnJvbSB0aGUgc2VydmVyLiBJZiBmYWxzZSwgaW5kaWNhdGVzIGFuIGVycm9yIG9jY3VycmVkLlxuICAgICAqL1xuICAgIGNiQWZ0ZXJHZXRFeHRlcm5hbElwKHJlc3BvbnNlKSB7XG4gICAgICAgIG5ldHdvcmtzLiRnZXRNeUlwQnV0dG9uLnJlbW92ZUNsYXNzKCdsb2FkaW5nIGRpc2FibGVkJyk7XG5cbiAgICAgICAgaWYgKHJlc3BvbnNlID09PSBmYWxzZSB8fCAhcmVzcG9uc2UucmVzdWx0IHx8ICFyZXNwb25zZS5kYXRhIHx8ICFyZXNwb25zZS5kYXRhLmlwKSB7XG4gICAgICAgICAgICBVc2VyTWVzc2FnZS5zaG93RXJyb3IoZ2xvYmFsVHJhbnNsYXRlLm53X0Vycm9yR2V0dGluZ0V4dGVybmFsSXApO1xuICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgY3VycmVudEV4dElwQWRkciA9IG5ldHdvcmtzLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZScsICdleHRpcGFkZHInKTtcbiAgICAgICAgY29uc3QgcG9ydE1hdGNoID0gY3VycmVudEV4dElwQWRkci5tYXRjaCgvOihcXGQrKSQvKTtcbiAgICAgICAgY29uc3QgcG9ydCA9IHBvcnRNYXRjaCA/ICc6JyArIHBvcnRNYXRjaFsxXSA6ICcnO1xuICAgICAgICBjb25zdCBuZXdFeHRJcEFkZHIgPSByZXNwb25zZS5kYXRhLmlwICsgcG9ydDtcbiAgICAgICAgbmV0d29ya3MuJGZvcm1PYmouZm9ybSgnc2V0IHZhbHVlJywgJ2V4dGlwYWRkcicsIG5ld0V4dElwQWRkcik7XG4gICAgICAgIC8vIENsZWFyIGV4dGVybmFsIGhvc3RuYW1lIHdoZW4gZ2V0dGluZyBleHRlcm5hbCBJUFxuICAgICAgICBuZXR3b3Jrcy4kZm9ybU9iai5mb3JtKCdzZXQgdmFsdWUnLCAnZXh0aG9zdG5hbWUnLCAnJyk7XG4gICAgICAgIG5ldHdvcmtzLiRleHRpcGFkZHIudHJpZ2dlcignY2hhbmdlJyk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBOQVQgaGVscCB0ZXh0IHdpdGggYWN0dWFsIHBvcnQgdmFsdWVzIGZyb20gUkVTVCBBUElcbiAgICAgKiBVcGRhdGVzIGJvdGggc3RhbmRhcmQgTkFUIHNlY3Rpb24gYW5kIER1YWwtU3RhY2sgc2VjdGlvblxuICAgICAqIEBwYXJhbSB7b2JqZWN0fSBwb3J0cyAtIFBvcnQgY29uZmlndXJhdGlvbiBvYmplY3QgZnJvbSBBUElcbiAgICAgKi9cbiAgICB1cGRhdGVOQVRIZWxwVGV4dChwb3J0cykge1xuICAgICAgICAvLyBXSFk6IFBvcnQga2V5cyBtYXRjaCBQYnhTZXR0aW5ncyBjb25zdGFudHMgKFNJUFBvcnQsIFRMU19QT1JULCBSVFBQb3J0RnJvbSwgUlRQUG9ydFRvKVxuICAgICAgICAvLyBPbmx5IHVwZGF0ZSBpZiB3ZSBoYXZlIHBvcnQgdmFsdWVzIGZyb20gc2VydmVyXG4gICAgICAgIGlmICghcG9ydHMuU0lQUG9ydCB8fCAhcG9ydHMuVExTX1BPUlQgfHwgIXBvcnRzLlJUUFBvcnRGcm9tIHx8ICFwb3J0cy5SVFBQb3J0VG8pIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFVwZGF0ZSBzdGFuZGFyZCBOQVQgc2VjdGlvbiAtIFNJUCBwb3J0cyBpbmZvIHRleHRcbiAgICAgICAgY29uc3QgJHNpcFBvcnRWYWx1ZXMgPSAkKCcjbmF0LWhlbHAtc2lwLXBvcnRzIC5wb3J0LXZhbHVlcycpO1xuICAgICAgICBpZiAoJHNpcFBvcnRWYWx1ZXMubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgY29uc3Qgc2lwVGV4dCA9IGkxOG4oJ253X05BVEluZm8zJywge1xuICAgICAgICAgICAgICAgICdTSVBfUE9SVCc6IHBvcnRzLlNJUFBvcnQsXG4gICAgICAgICAgICAgICAgJ1RMU19QT1JUJzogcG9ydHMuVExTX1BPUlRcbiAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgJHNpcFBvcnRWYWx1ZXMuaHRtbChzaXBUZXh0KTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFVwZGF0ZSBzdGFuZGFyZCBOQVQgc2VjdGlvbiAtIFJUUCBwb3J0cyBpbmZvIHRleHRcbiAgICAgICAgY29uc3QgJHJ0cFBvcnRWYWx1ZXMgPSAkKCcjbmF0LWhlbHAtcnRwLXBvcnRzIC5wb3J0LXZhbHVlcycpO1xuICAgICAgICBpZiAoJHJ0cFBvcnRWYWx1ZXMubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgY29uc3QgcnRwVGV4dCA9IGkxOG4oJ253X05BVEluZm80Jywge1xuICAgICAgICAgICAgICAgICdSVFBfUE9SVF9GUk9NJzogcG9ydHMuUlRQUG9ydEZyb20sXG4gICAgICAgICAgICAgICAgJ1JUUF9QT1JUX1RPJzogcG9ydHMuUlRQUG9ydFRvXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICRydHBQb3J0VmFsdWVzLmh0bWwocnRwVGV4dCk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBVcGRhdGUgRHVhbC1TdGFjayBzZWN0aW9uIC0gU0lQIHBvcnRzIGluZm8gdGV4dFxuICAgICAgICBjb25zdCAkZHVhbFN0YWNrU2lwUG9ydFZhbHVlcyA9ICQoJyNkdWFsLXN0YWNrLXNpcC1wb3J0cyAucG9ydC12YWx1ZXMnKTtcbiAgICAgICAgaWYgKCRkdWFsU3RhY2tTaXBQb3J0VmFsdWVzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIGNvbnN0IGR1YWxTdGFja1NpcFRleHQgPSBpMThuKCdud19OQVRJbmZvMycsIHtcbiAgICAgICAgICAgICAgICAnU0lQX1BPUlQnOiBwb3J0cy5TSVBQb3J0LFxuICAgICAgICAgICAgICAgICdUTFNfUE9SVCc6IHBvcnRzLlRMU19QT1JUXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICRkdWFsU3RhY2tTaXBQb3J0VmFsdWVzLmh0bWwoZHVhbFN0YWNrU2lwVGV4dCk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBVcGRhdGUgRHVhbC1TdGFjayBzZWN0aW9uIC0gUlRQIHBvcnRzIGluZm8gdGV4dFxuICAgICAgICBjb25zdCAkZHVhbFN0YWNrUnRwUG9ydFZhbHVlcyA9ICQoJyNkdWFsLXN0YWNrLXJ0cC1wb3J0cyAucG9ydC12YWx1ZXMnKTtcbiAgICAgICAgaWYgKCRkdWFsU3RhY2tSdHBQb3J0VmFsdWVzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIGNvbnN0IGR1YWxTdGFja1J0cFRleHQgPSBpMThuKCdud19OQVRJbmZvNCcsIHtcbiAgICAgICAgICAgICAgICAnUlRQX1BPUlRfRlJPTSc6IHBvcnRzLlJUUFBvcnRGcm9tLFxuICAgICAgICAgICAgICAgICdSVFBfUE9SVF9UTyc6IHBvcnRzLlJUUFBvcnRUb1xuICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAkZHVhbFN0YWNrUnRwUG9ydFZhbHVlcy5odG1sKGR1YWxTdGFja1J0cFRleHQpO1xuICAgICAgICB9XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSBwb3J0IGZpZWxkIGxhYmVscyB3aXRoIGFjdHVhbCBpbnRlcm5hbCBwb3J0IHZhbHVlcyBmcm9tIFJFU1QgQVBJXG4gICAgICogVXBkYXRlcyBib3RoIHN0YW5kYXJkIE5BVCBzZWN0aW9uIGFuZCBEdWFsLVN0YWNrIHNlY3Rpb25cbiAgICAgKiBAcGFyYW0ge29iamVjdH0gcG9ydHMgLSBQb3J0IGNvbmZpZ3VyYXRpb24gb2JqZWN0IGZyb20gQVBJXG4gICAgICovXG4gICAgdXBkYXRlUG9ydExhYmVscyhwb3J0cykge1xuICAgICAgICAvLyBXSFk6IFBvcnQga2V5cyBtYXRjaCBQYnhTZXR0aW5ncyBjb25zdGFudHMgKFNJUFBvcnQsIFRMU19QT1JUKVxuICAgICAgICAvLyBPbmx5IHVwZGF0ZSBpZiB3ZSBoYXZlIHBvcnQgdmFsdWVzIGZyb20gc2VydmVyXG4gICAgICAgIGlmICghcG9ydHMuU0lQUG9ydCB8fCAhcG9ydHMuVExTX1BPUlQpIHtcbiAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFVwZGF0ZSBzdGFuZGFyZCBOQVQgc2VjdGlvbiAtIGV4dGVybmFsIFNJUCBwb3J0IGxhYmVsXG4gICAgICAgIGNvbnN0ICRzaXBMYWJlbCA9ICQoJyNleHRlcm5hbC1zaXAtcG9ydC1sYWJlbCcpO1xuICAgICAgICBpZiAoJHNpcExhYmVsLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIGNvbnN0IHNpcExhYmVsVGV4dCA9IGkxOG4oJ253X1B1YmxpY1NJUFBvcnQnLCB7XG4gICAgICAgICAgICAgICAgJ1NJUF9QT1JUJzogcG9ydHMuU0lQUG9ydFxuICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAkc2lwTGFiZWwudGV4dChzaXBMYWJlbFRleHQpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gVXBkYXRlIHN0YW5kYXJkIE5BVCBzZWN0aW9uIC0gZXh0ZXJuYWwgVExTIHBvcnQgbGFiZWxcbiAgICAgICAgY29uc3QgJHRsc0xhYmVsID0gJCgnI2V4dGVybmFsLXRscy1wb3J0LWxhYmVsJyk7XG4gICAgICAgIGlmICgkdGxzTGFiZWwubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgY29uc3QgdGxzTGFiZWxUZXh0ID0gaTE4bignbndfUHVibGljVExTUG9ydCcsIHtcbiAgICAgICAgICAgICAgICAnVExTX1BPUlQnOiBwb3J0cy5UTFNfUE9SVFxuICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAkdGxzTGFiZWwudGV4dCh0bHNMYWJlbFRleHQpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gVXBkYXRlIER1YWwtU3RhY2sgc2VjdGlvbiAtIFNJUCBwb3J0IGxhYmVsXG4gICAgICAgIGNvbnN0ICRkdWFsU3RhY2tTaXBMYWJlbCA9ICQoJyNkdWFsLXN0YWNrLXNpcC1wb3J0LWxhYmVsJyk7XG4gICAgICAgIGlmICgkZHVhbFN0YWNrU2lwTGFiZWwubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgY29uc3QgZHVhbFN0YWNrU2lwTGFiZWxUZXh0ID0gaTE4bignbndfUHVibGljU0lQUG9ydCcsIHtcbiAgICAgICAgICAgICAgICAnU0lQX1BPUlQnOiBwb3J0cy5TSVBQb3J0XG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICRkdWFsU3RhY2tTaXBMYWJlbC50ZXh0KGR1YWxTdGFja1NpcExhYmVsVGV4dCk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBVcGRhdGUgRHVhbC1TdGFjayBzZWN0aW9uIC0gVExTIHBvcnQgbGFiZWxcbiAgICAgICAgY29uc3QgJGR1YWxTdGFja1Rsc0xhYmVsID0gJCgnI2R1YWwtc3RhY2stdGxzLXBvcnQtbGFiZWwnKTtcbiAgICAgICAgaWYgKCRkdWFsU3RhY2tUbHNMYWJlbC5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICBjb25zdCBkdWFsU3RhY2tUbHNMYWJlbFRleHQgPSBpMThuKCdud19QdWJsaWNUTFNQb3J0Jywge1xuICAgICAgICAgICAgICAgICdUTFNfUE9SVCc6IHBvcnRzLlRMU19QT1JUXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICRkdWFsU3RhY2tUbHNMYWJlbC50ZXh0KGR1YWxTdGFja1Rsc0xhYmVsVGV4dCk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVG9nZ2xlcyB2aXNpYmlsaXR5IG9mIElQIGFkZHJlc3MgZmllbGRzIGJhc2VkIG9uIElQdjQgbW9kZSBkcm9wZG93biBzdGF0ZS5cbiAgICAgKi9cbiAgICB0b2dnbGVEaXNhYmxlZEZpZWxkQ2xhc3MoKSB7XG4gICAgICAgICQoJyNldGgtaW50ZXJmYWNlcy1tZW51IGEnKS5lYWNoKChpbmRleCwgb2JqKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBldGggPSAkKG9iaikuYXR0cignZGF0YS10YWInKTtcbiAgICAgICAgICAgIGNvbnN0ICRpcHY0TW9kZURyb3Bkb3duID0gJChgI2lwdjRfbW9kZV8ke2V0aH0tZHJvcGRvd25gKTtcblxuICAgICAgICAgICAgLy8gSW4gRG9ja2VyIG1vZGUsIHRoZSBJUHY0IG1vZGUgZHJvcGRvd24gaXMgbm90IHJlbmRlcmVkLlxuICAgICAgICAgICAgLy8gRGVmYXVsdCB0byBESENQIGVuYWJsZWQgc28gSVAgdmFsaWRhdGlvbiBpcyBza2lwcGVkIChEb2NrZXIgbWFuYWdlcyBuZXR3b3JraW5nKS5cbiAgICAgICAgICAgIGNvbnN0IGlwdjRNb2RlID0gJGlwdjRNb2RlRHJvcGRvd24ubGVuZ3RoID4gMCA/ICRpcHY0TW9kZURyb3Bkb3duLmRyb3Bkb3duKCdnZXQgdmFsdWUnKSA6ICcxJztcbiAgICAgICAgICAgIGNvbnN0IGlzRGhjcEVuYWJsZWQgPSBpcHY0TW9kZSA9PT0gJzEnO1xuXG4gICAgICAgICAgICAvLyBGaW5kIElQIGFkZHJlc3MgYW5kIHN1Ym5ldCBmaWVsZHMgZ3JvdXBcbiAgICAgICAgICAgIGNvbnN0ICRpcEFkZHJlc3NHcm91cCA9ICQoYCNpcC1hZGRyZXNzLWdyb3VwLSR7ZXRofWApO1xuICAgICAgICAgICAgY29uc3QgJGdhdGV3YXlGaWVsZCA9ICQoYC5pcHY0LWdhdGV3YXktZmllbGQtJHtldGh9YCk7XG4gICAgICAgICAgICBjb25zdCAkZGhjcEluZm9NZXNzYWdlID0gJChgLmRoY3AtaW5mby1tZXNzYWdlLSR7ZXRofWApO1xuXG4gICAgICAgICAgICAvLyBDaGVjayBpZiB0aGlzIGlzIHRoZSBpbnRlcm5ldCBpbnRlcmZhY2VcbiAgICAgICAgICAgIGNvbnN0IGlzSW50ZXJuZXRJbnRlcmZhY2UgPSAkKGBpbnB1dFtuYW1lPVwiaW50ZXJuZXRfaW50ZXJmYWNlXCJdOmNoZWNrZWRgKS52YWwoKSA9PT0gZXRoO1xuXG4gICAgICAgICAgICAvLyBJbiBEb2NrZXIgbW9kZSwgdGhlIGRlZGljYXRlZCBEb2NrZXIgaW5mbyBtZXNzYWdlIGlzIHNob3duIGluc3RlYWQgb2YgREhDUCBpbmZvXG4gICAgICAgICAgICBjb25zdCBpc0RvY2tlckludGVyZmFjZSA9ICRpcHY0TW9kZURyb3Bkb3duLmxlbmd0aCA9PT0gMDtcblxuICAgICAgICAgICAgaWYgKGlzRGhjcEVuYWJsZWQpIHtcbiAgICAgICAgICAgICAgICAvLyBESENQIGVuYWJsZWQgLT4gaGlkZSBJUC9zdWJuZXQgZmllbGRzIGdyb3VwIGFuZCBnYXRld2F5IGZpZWxkLCBzaG93IERIQ1AgaW5mb1xuICAgICAgICAgICAgICAgICRpcEFkZHJlc3NHcm91cC5oaWRlKCk7XG4gICAgICAgICAgICAgICAgJGdhdGV3YXlGaWVsZC5oaWRlKCk7XG4gICAgICAgICAgICAgICAgaWYgKCFpc0RvY2tlckludGVyZmFjZSkge1xuICAgICAgICAgICAgICAgICAgICAkZGhjcEluZm9NZXNzYWdlLnNob3coKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgJChgI25vdC1kaGNwLSR7ZXRofWApLnZhbCgnJyk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIC8vIERIQ1AgZGlzYWJsZWQgLT4gc2hvdyBJUC9zdWJuZXQgZmllbGRzIGdyb3VwLCBoaWRlIERIQ1AgaW5mb1xuICAgICAgICAgICAgICAgICRpcEFkZHJlc3NHcm91cC5zaG93KCk7XG4gICAgICAgICAgICAgICAgJGRoY3BJbmZvTWVzc2FnZS5oaWRlKCk7XG4gICAgICAgICAgICAgICAgJChgI25vdC1kaGNwLSR7ZXRofWApLnZhbCgnMScpO1xuXG4gICAgICAgICAgICAgICAgLy8gU2hvdyBnYXRld2F5IGZpZWxkIE9OTFkgaWYgdGhpcyBpcyB0aGUgaW50ZXJuZXQgaW50ZXJmYWNlXG4gICAgICAgICAgICAgICAgaWYgKGlzSW50ZXJuZXRJbnRlcmZhY2UpIHtcbiAgICAgICAgICAgICAgICAgICAgJGdhdGV3YXlGaWVsZC5zaG93KCk7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgJGdhdGV3YXlGaWVsZC5oaWRlKCk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICBuZXR3b3Jrcy5hZGROZXdGb3JtUnVsZXMoZXRoKTtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gSGlkZS9zaG93IE5BVCBzZWN0aW9ucyBpbnN0ZWFkIG9mIGRpc2FibGluZyB0byBzaW1wbGlmeSBVSVxuICAgICAgICBpZiAoJCgnI3VzZW5hdC1jaGVja2JveCcpLmNoZWNrYm94KCdpcyBjaGVja2VkJykpIHtcbiAgICAgICAgICAgICQoJy5uYXRlZC1zZXR0aW5ncy1ncm91cCcpLnNob3coKTtcbiAgICAgICAgICAgIC8vIEFmdGVyIHNob3dpbmcgYWxsIHNlY3Rpb25zLCBkZXRlcm1pbmUgd2hpY2ggb25lIHRvIGFjdHVhbGx5IGRpc3BsYXlcbiAgICAgICAgICAgIG5ldHdvcmtzLnVwZGF0ZUR1YWxTdGFja05hdExvZ2ljKCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAkKCcubmF0ZWQtc2V0dGluZ3MtZ3JvdXAnKS5oaWRlKCk7XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVG9nZ2xlIHZpc2liaWxpdHkgb2YgSVB2NiBtYW51YWwgY29uZmlndXJhdGlvbiBmaWVsZHMgYmFzZWQgb24gc2VsZWN0ZWQgbW9kZVxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBpbnRlcmZhY2VJZCAtIEludGVyZmFjZSBJRFxuICAgICAqL1xuICAgIHRvZ2dsZUlQdjZGaWVsZHMoaW50ZXJmYWNlSWQpIHtcbiAgICAgICAgY29uc3QgJGlwdjZNb2RlRHJvcGRvd24gPSAkKGAjaXB2Nl9tb2RlXyR7aW50ZXJmYWNlSWR9YCk7XG4gICAgICAgIGNvbnN0IGlwdjZNb2RlID0gJGlwdjZNb2RlRHJvcGRvd24udmFsKCk7XG4gICAgICAgIGNvbnN0ICRtYW51YWxGaWVsZHNDb250YWluZXIgPSAkKGAuaXB2Ni1tYW51YWwtZmllbGRzLSR7aW50ZXJmYWNlSWR9YCk7XG4gICAgICAgIGNvbnN0ICRhdXRvSW5mb01lc3NhZ2UgPSAkKGAuaXB2Ni1hdXRvLWluZm8tbWVzc2FnZS0ke2ludGVyZmFjZUlkfWApO1xuICAgICAgICBjb25zdCAkaXB2NkludGVybmV0U2V0dGluZ3MgPSAkKGAuaXB2Ni1pbnRlcm5ldC1zZXR0aW5ncy0ke2ludGVyZmFjZUlkfWApO1xuXG4gICAgICAgIC8vIFNob3cgbWFudWFsIGZpZWxkcyBvbmx5IHdoZW4gbW9kZSBpcyAnMicgKE1hbnVhbClcbiAgICAgICAgaWYgKGlwdjZNb2RlID09PSAnMicpIHtcbiAgICAgICAgICAgICRtYW51YWxGaWVsZHNDb250YWluZXIuc2hvdygpO1xuICAgICAgICAgICAgJGF1dG9JbmZvTWVzc2FnZS5oaWRlKCk7XG4gICAgICAgICAgICAkaXB2NkludGVybmV0U2V0dGluZ3Muc2hvdygpO1xuICAgICAgICB9IGVsc2UgaWYgKGlwdjZNb2RlID09PSAnMScpIHtcbiAgICAgICAgICAgIC8vIFNob3cgQXV0byAoU0xBQUMvREhDUHY2KSBpbmZvIG1lc3NhZ2Ugd2hlbiBtb2RlIGlzICcxJyAoQXV0bylcbiAgICAgICAgICAgICRtYW51YWxGaWVsZHNDb250YWluZXIuaGlkZSgpO1xuICAgICAgICAgICAgJGF1dG9JbmZvTWVzc2FnZS5zaG93KCk7XG4gICAgICAgICAgICAkaXB2NkludGVybmV0U2V0dGluZ3Muc2hvdygpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgLy8gSGlkZSBhbGwgSVB2NiBmaWVsZHMgZm9yIG1vZGUgJzAnIChPZmYpXG4gICAgICAgICAgICAkbWFudWFsRmllbGRzQ29udGFpbmVyLmhpZGUoKTtcbiAgICAgICAgICAgICRhdXRvSW5mb01lc3NhZ2UuaGlkZSgpO1xuICAgICAgICAgICAgJGlwdjZJbnRlcm5ldFNldHRpbmdzLmhpZGUoKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFVwZGF0ZSBkdWFsLXN0YWNrIE5BVCBsb2dpYyB3aGVuIElQdjYgbW9kZSBjaGFuZ2VzXG4gICAgICAgIG5ldHdvcmtzLnVwZGF0ZUR1YWxTdGFja05hdExvZ2ljKCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENoZWNrIGlmIGR1YWwtc3RhY2sgbW9kZSBpcyBhY3RpdmUgKElQdjQgKyBJUHY2IHB1YmxpYyBhZGRyZXNzIGJvdGggY29uZmlndXJlZClcbiAgICAgKiBEdWFsLXN0YWNrIE5BVCBzZWN0aW9uIGlzIHNob3duIHdoZW4gYm90aCBJUHY0IGFuZCBwdWJsaWMgSVB2NiBhcmUgcHJlc2VudC5cbiAgICAgKiBQdWJsaWMgSVB2NiA9IEdsb2JhbCBVbmljYXN0IGFkZHJlc3NlcyAoMjAwMDo6LzMpIHRoYXQgc3RhcnQgd2l0aCAyIG9yIDMuXG4gICAgICogUHJpdmF0ZSBJUHY2IGFkZHJlc3NlcyAoVUxBIGZkMDA6Oi84LCBsaW5rLWxvY2FsIGZlODA6Oi8xMCkgZG8gTk9UIHRyaWdnZXIgZHVhbC1zdGFjay5cbiAgICAgKlxuICAgICAqIElQdjQgZGV0ZWN0aW9uIHdvcmtzIGZvciBib3RoIHN0YXRpYyBhbmQgREhDUCBjb25maWd1cmF0aW9uczpcbiAgICAgKiAtIFN0YXRpYzogY2hlY2tzIGlwYWRkcl9YIGZpZWxkXG4gICAgICogLSBESENQOiBjaGVja3MgaWYgREhDUCBpcyBlbmFibGVkIEFORCBnYXRld2F5IGlzIG9idGFpbmVkXG4gICAgICpcbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gaW50ZXJmYWNlSWQgLSBJbnRlcmZhY2UgSURcbiAgICAgKiBAcmV0dXJucyB7Ym9vbGVhbn0gVHJ1ZSBpZiBkdWFsLXN0YWNrIHdpdGggcHVibGljIElQdjYsIGZhbHNlIG90aGVyd2lzZVxuICAgICAqL1xuICAgIGlzRHVhbFN0YWNrTW9kZShpbnRlcmZhY2VJZCkge1xuICAgICAgICAvLyBHZXQgSVB2NCBjb25maWd1cmF0aW9uIChzdGF0aWMgb3IgREhDUClcbiAgICAgICAgY29uc3QgaXB2NGFkZHIgPSAkKGBpbnB1dFtuYW1lPVwiaXBhZGRyXyR7aW50ZXJmYWNlSWR9XCJdYCkudmFsKCk7XG4gICAgICAgIGNvbnN0ICRkaGNwQ2hlY2tib3ggPSAkKGAjZGhjcC0ke2ludGVyZmFjZUlkfS1jaGVja2JveGApO1xuICAgICAgICBjb25zdCBkaGNwRW5hYmxlZCA9ICRkaGNwQ2hlY2tib3gubGVuZ3RoID4gMCAmJiAkZGhjcENoZWNrYm94LmNoZWNrYm94KCdpcyBjaGVja2VkJyk7XG4gICAgICAgIGNvbnN0IGdhdGV3YXkgPSAkKGBpbnB1dFtuYW1lPVwiZ2F0ZXdheV8ke2ludGVyZmFjZUlkfVwiXWApLnZhbCgpO1xuXG4gICAgICAgIC8vIEdldCBJUHY2IGNvbmZpZ3VyYXRpb25cbiAgICAgICAgY29uc3QgaXB2Nk1vZGUgPSAkKGAjaXB2Nl9tb2RlXyR7aW50ZXJmYWNlSWR9YCkudmFsKCk7XG4gICAgICAgIC8vIEZvciBNYW51YWwgbW9kZSB1c2UgZm9ybSBmaWVsZCwgZm9yIEF1dG8gbW9kZSB1c2UgY3VycmVudCAoYXV0b2NvbmZpZ3VyZWQpIHZhbHVlIGZyb20gaGlkZGVuIGZpZWxkXG4gICAgICAgIGNvbnN0IGlwdjZhZGRyTWFudWFsID0gJChgaW5wdXRbbmFtZT1cImlwdjZhZGRyXyR7aW50ZXJmYWNlSWR9XCJdYCkudmFsKCk7XG4gICAgICAgIGNvbnN0IGlwdjZhZGRyQXV0byA9ICQoYCNjdXJyZW50LWlwdjZhZGRyLSR7aW50ZXJmYWNlSWR9YCkudmFsKCk7XG4gICAgICAgIGNvbnN0IGlwdjZhZGRyID0gaXB2Nk1vZGUgPT09ICcxJyA/IGlwdjZhZGRyQXV0byA6IGlwdjZhZGRyTWFudWFsO1xuXG4gICAgICAgIC8vIENoZWNrIGlmIElQdjQgaXMgcHJlc2VudCAoZWl0aGVyIHN0YXRpYyBhZGRyZXNzIG9yIERIQ1Agd2l0aCBnYXRld2F5KVxuICAgICAgICAvLyBHYXRld2F5IHByZXNlbmNlIGluZGljYXRlcyBESENQIHN1Y2Nlc3NmdWxseSBvYnRhaW5lZCBhbiBJUHY0IGFkZHJlc3NcbiAgICAgICAgY29uc3QgaGFzSXB2NCA9IChpcHY0YWRkciAmJiBpcHY0YWRkci50cmltKCkgIT09ICcnKSB8fFxuICAgICAgICAgICAgICAgICAgICAgICAgKGRoY3BFbmFibGVkICYmIGdhdGV3YXkgJiYgZ2F0ZXdheS50cmltKCkgIT09ICcnKTtcblxuICAgICAgICAvLyBDaGVjayBpZiBJUHY2IGlzIGVuYWJsZWQgKEF1dG8gU0xBQUMvREhDUHY2IG9yIE1hbnVhbClcbiAgICAgICAgLy8gRm9yIEF1dG8gbW9kZSAoJzEnKSwgd2UgY2hlY2sgY3VycmVudElwdjZhZGRyIHdoaWNoIHNob3dzIGF1dG9jb25maWd1cmVkIGFkZHJlc3NcbiAgICAgICAgY29uc3QgaGFzSXB2NiA9IChpcHY2TW9kZSA9PT0gJzEnIHx8IGlwdjZNb2RlID09PSAnMicpICYmXG4gICAgICAgICAgICAgICAgICAgICAgICBpcHY2YWRkciAmJiBpcHY2YWRkci50cmltKCkgIT09ICcnICYmIGlwdjZhZGRyICE9PSAnQXV0b2NvbmZpZ3VyZWQnO1xuXG4gICAgICAgIGlmICghaGFzSXB2NCB8fCAhaGFzSXB2Nikge1xuICAgICAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gQ2hlY2sgaWYgSVB2NiBhZGRyZXNzIGlzIGdsb2JhbCB1bmljYXN0IChwdWJsaWMpXG4gICAgICAgIC8vIEdsb2JhbCB1bmljYXN0OiAyMDAwOjovMyAoYWRkcmVzc2VzIHN0YXJ0aW5nIHdpdGggMiBvciAzKVxuICAgICAgICAvLyBFeGNsdWRlIFVMQSAoZmQwMDo6LzgpIGFuZCBsaW5rLWxvY2FsIChmZTgwOjovMTApXG4gICAgICAgIGNvbnN0IGlwdjZMb3dlciA9IGlwdjZhZGRyLnRvTG93ZXJDYXNlKCkudHJpbSgpO1xuXG4gICAgICAgIC8vIFJlbW92ZSBDSURSIG5vdGF0aW9uIGlmIHByZXNlbnQgKGUuZy4sIFwiMjAwMTpkYjg6OjEvNjRcIiAtPiBcIjIwMDE6ZGI4OjoxXCIpXG4gICAgICAgIGNvbnN0IGlwdjZXaXRob3V0Q2lkciA9IGlwdjZMb3dlci5zcGxpdCgnLycpWzBdO1xuXG4gICAgICAgIC8vIENoZWNrIGlmIGZpcnN0IGNoYXJhY3RlciBpcyAyIG9yIDMgKGdsb2JhbCB1bmljYXN0IHJhbmdlKVxuICAgICAgICBjb25zdCBpc0dsb2JhbFVuaWNhc3QgPSAvXlsyM10vLnRlc3QoaXB2NldpdGhvdXRDaWRyKTtcblxuICAgICAgICByZXR1cm4gaXNHbG9iYWxVbmljYXN0O1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBVcGRhdGUgTkFUIHNlY3Rpb24gVUkgYmFzZWQgb24gZHVhbC1zdGFjayBkZXRlY3Rpb25cbiAgICAgKiBTd2l0Y2hlcyBiZXR3ZWVuIHN0YW5kYXJkIE5BVCBzZWN0aW9uIGFuZCBEdWFsLVN0YWNrIHNlY3Rpb25cbiAgICAgKiBNYWtlcyBleHRob3N0bmFtZSByZXF1aXJlZCBpbiBkdWFsLXN0YWNrIG1vZGVcbiAgICAgKi9cbiAgICB1cGRhdGVEdWFsU3RhY2tOYXRMb2dpYygpIHtcbiAgICAgICAgLy8gQ2hlY2sgaWYgTkFUIGlzIGVuYWJsZWQgLSBpZiBub3QsIGRvbid0IHNob3cgYW55IE5BVCBzZWN0aW9uc1xuICAgICAgICBjb25zdCBpc05hdEVuYWJsZWQgPSAkKCcjdXNlbmF0LWNoZWNrYm94JykuY2hlY2tib3goJ2lzIGNoZWNrZWQnKTtcbiAgICAgICAgaWYgKCFpc05hdEVuYWJsZWQpIHtcbiAgICAgICAgICAgIHJldHVybjsgLy8gTkFUIGRpc2FibGVkLCBzZWN0aW9ucyBhbHJlYWR5IGhpZGRlbiBieSB0b2dnbGVEaXNhYmxlZEZpZWxkQ2xhc3NcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIENoZWNrIGlmIGFueSBpbnRlcmZhY2UgaXMgaW4gZHVhbC1zdGFjayBtb2RlXG4gICAgICAgIGxldCBhbnlEdWFsU3RhY2sgPSBmYWxzZTtcblxuICAgICAgICAkKCcjZXRoLWludGVyZmFjZXMtbWVudSBhJykuZWFjaCgoaW5kZXgsIHRhYikgPT4ge1xuICAgICAgICAgICAgY29uc3QgaW50ZXJmYWNlSWQgPSAkKHRhYikuYXR0cignZGF0YS10YWInKTtcbiAgICAgICAgICAgIGlmIChuZXR3b3Jrcy5pc0R1YWxTdGFja01vZGUoaW50ZXJmYWNlSWQpKSB7XG4gICAgICAgICAgICAgICAgYW55RHVhbFN0YWNrID0gdHJ1ZTtcbiAgICAgICAgICAgICAgICByZXR1cm4gZmFsc2U7IC8vIEJyZWFrIGxvb3BcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgY29uc3QgJHN0YW5kYXJkTmF0U2VjdGlvbiA9ICQoJyNzdGFuZGFyZC1uYXQtc2VjdGlvbicpO1xuICAgICAgICBjb25zdCAkZHVhbFN0YWNrU2VjdGlvbiA9ICQoJyNkdWFsLXN0YWNrLXNlY3Rpb24nKTtcblxuICAgICAgICAvLyBHZXQgdGhlIGV4dGhvc3RuYW1lIGlucHV0IGVsZW1lbnQgYW5kIGl0cyBvcmlnaW5hbCBwYXJlbnRcbiAgICAgICAgY29uc3QgJGV4dGhvc3RuYW1lSW5wdXQgPSAkKCcjZXh0aG9zdG5hbWUnKTtcbiAgICAgICAgY29uc3QgJHN0YW5kYXJkSG9zdG5hbWVXcmFwcGVyID0gJHN0YW5kYXJkTmF0U2VjdGlvbi5maW5kKCcubWF4LXdpZHRoLTUwMCcpLmhhcygnI2V4dGhvc3RuYW1lJykuZmlyc3QoKTtcbiAgICAgICAgY29uc3QgJGR1YWxTdGFja0hvc3RuYW1lV3JhcHBlciA9ICQoJyNleHRob3N0bmFtZS1kdWFsLXN0YWNrLWlucHV0LXdyYXBwZXInKTtcblxuICAgICAgICAvLyBHZXQgdGhlIHBvcnQgaW5wdXQgZWxlbWVudHMgYW5kIHRoZWlyIHdyYXBwZXJzXG4gICAgICAgIGNvbnN0ICRleHRlcm5hbFNpcFBvcnRJbnB1dCA9ICQoJ2lucHV0W25hbWU9XCJleHRlcm5hbFNJUFBvcnRcIl0nKTtcbiAgICAgICAgY29uc3QgJGV4dGVybmFsVGxzUG9ydElucHV0ID0gJCgnaW5wdXRbbmFtZT1cImV4dGVybmFsVExTUG9ydFwiXScpO1xuICAgICAgICBjb25zdCAkc3RhbmRhcmRTaXBQb3J0V3JhcHBlciA9ICQoJyNleHRlcm5hbC1zaXAtcG9ydC1zdGFuZGFyZC13cmFwcGVyJyk7XG4gICAgICAgIGNvbnN0ICRzdGFuZGFyZFRsc1BvcnRXcmFwcGVyID0gJCgnI2V4dGVybmFsLXRscy1wb3J0LXN0YW5kYXJkLXdyYXBwZXInKTtcbiAgICAgICAgY29uc3QgJGR1YWxTdGFja1NpcFBvcnRXcmFwcGVyID0gJCgnI2V4dGVybmFsLXNpcC1wb3J0LWR1YWwtc3RhY2std3JhcHBlcicpO1xuICAgICAgICBjb25zdCAkZHVhbFN0YWNrVGxzUG9ydFdyYXBwZXIgPSAkKCcjZXh0ZXJuYWwtdGxzLXBvcnQtZHVhbC1zdGFjay13cmFwcGVyJyk7XG5cbiAgICAgICAgaWYgKGFueUR1YWxTdGFjaykge1xuICAgICAgICAgICAgLy8gRHVhbC1zdGFjayBkZXRlY3RlZDogSGlkZSBzdGFuZGFyZCBOQVQgc2VjdGlvbiwgc2hvdyBEdWFsLVN0YWNrIHNlY3Rpb25cbiAgICAgICAgICAgICRzdGFuZGFyZE5hdFNlY3Rpb24uaGlkZSgpO1xuICAgICAgICAgICAgJGR1YWxTdGFja1NlY3Rpb24uc2hvdygpO1xuXG4gICAgICAgICAgICAvLyBNb3ZlIGV4dGhvc3RuYW1lIGlucHV0IHRvIGR1YWwtc3RhY2sgc2VjdGlvbiAoYXZvaWQgZHVwbGljYXRlIGlucHV0cylcbiAgICAgICAgICAgIGlmICgkZXh0aG9zdG5hbWVJbnB1dC5sZW5ndGggPiAwICYmICRkdWFsU3RhY2tIb3N0bmFtZVdyYXBwZXIubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgICAgICRleHRob3N0bmFtZUlucHV0LmFwcGVuZFRvKCRkdWFsU3RhY2tIb3N0bmFtZVdyYXBwZXIpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBNb3ZlIHBvcnQgaW5wdXRzIHRvIGR1YWwtc3RhY2sgc2VjdGlvbiAoYXZvaWQgZHVwbGljYXRlIGlucHV0cylcbiAgICAgICAgICAgIGlmICgkZXh0ZXJuYWxTaXBQb3J0SW5wdXQubGVuZ3RoID4gMCAmJiAkZHVhbFN0YWNrU2lwUG9ydFdyYXBwZXIubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgICAgICRleHRlcm5hbFNpcFBvcnRJbnB1dC5hcHBlbmRUbygkZHVhbFN0YWNrU2lwUG9ydFdyYXBwZXIpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKCRleHRlcm5hbFRsc1BvcnRJbnB1dC5sZW5ndGggPiAwICYmICRkdWFsU3RhY2tUbHNQb3J0V3JhcHBlci5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgJGV4dGVybmFsVGxzUG9ydElucHV0LmFwcGVuZFRvKCRkdWFsU3RhY2tUbHNQb3J0V3JhcHBlcik7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIC8vIENsZWFyIGV4dGlwYWRkciAoZXh0ZXJuYWwgSVAgbm90IG5lZWRlZCBpbiBkdWFsLXN0YWNrLCBvbmx5IGhvc3RuYW1lKVxuICAgICAgICAgICAgbmV0d29ya3MuJGZvcm1PYmouZm9ybSgnc2V0IHZhbHVlJywgJ2V4dGlwYWRkcicsICcnKTtcblxuICAgICAgICAgICAgLy8gRGlzYWJsZSBhdXRvVXBkYXRlRXh0ZXJuYWxJcCAobm90IG5lZWRlZCBpbiBkdWFsLXN0YWNrKVxuICAgICAgICAgICAgY29uc3QgJGF1dG9VcGRhdGVDaGVja2JveCA9IG5ldHdvcmtzLiRmb3JtT2JqLmZpbmQoJ2lucHV0W25hbWU9XCJhdXRvVXBkYXRlRXh0ZXJuYWxJcFwiXScpLnBhcmVudCgnLmNoZWNrYm94Jyk7XG4gICAgICAgICAgICBpZiAoJGF1dG9VcGRhdGVDaGVja2JveC5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgJGF1dG9VcGRhdGVDaGVja2JveC5jaGVja2JveCgndW5jaGVjaycpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBVcGRhdGUgaG9zdG5hbWUgZGlzcGxheSBpbiBkdWFsLXN0YWNrIGluZm8gbWVzc2FnZVxuICAgICAgICAgICAgY29uc3QgaG9zdG5hbWUgPSAkZXh0aG9zdG5hbWVJbnB1dC52YWwoKSB8fCAnbWlrb3BieC5jb21wYW55LmNvbSc7XG4gICAgICAgICAgICAkKCcjaG9zdG5hbWUtZGlzcGxheScpLnRleHQoaG9zdG5hbWUpO1xuXG4gICAgICAgICAgICAvLyBNYWtlIGV4dGhvc3RuYW1lIHJlcXVpcmVkIGluIGR1YWwtc3RhY2tcbiAgICAgICAgICAgIG5ldHdvcmtzLnZhbGlkYXRlUnVsZXMuZXh0aG9zdG5hbWUucnVsZXMgPSBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZW1wdHknLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19WYWxpZGF0ZUV4dGVybmFsSG9zdG5hbWVFbXB0eSxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ3ZhbGlkSG9zdG5hbWUnLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19WYWxpZGF0ZUhvc3RuYW1lSW52YWxpZCxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgXTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIC8vIE5vIGR1YWwtc3RhY2s6IFNob3cgc3RhbmRhcmQgTkFUIHNlY3Rpb24sIGhpZGUgRHVhbC1TdGFjayBzZWN0aW9uXG4gICAgICAgICAgICAkc3RhbmRhcmROYXRTZWN0aW9uLnNob3coKTtcbiAgICAgICAgICAgICRkdWFsU3RhY2tTZWN0aW9uLmhpZGUoKTtcblxuICAgICAgICAgICAgLy8gTW92ZSBleHRob3N0bmFtZSBpbnB1dCBiYWNrIHRvIHN0YW5kYXJkIHNlY3Rpb25cbiAgICAgICAgICAgIGlmICgkZXh0aG9zdG5hbWVJbnB1dC5sZW5ndGggPiAwICYmICRzdGFuZGFyZEhvc3RuYW1lV3JhcHBlci5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgJGV4dGhvc3RuYW1lSW5wdXQuYXBwZW5kVG8oJHN0YW5kYXJkSG9zdG5hbWVXcmFwcGVyKTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gTW92ZSBwb3J0IGlucHV0cyBiYWNrIHRvIHN0YW5kYXJkIHNlY3Rpb25cbiAgICAgICAgICAgIGlmICgkZXh0ZXJuYWxTaXBQb3J0SW5wdXQubGVuZ3RoID4gMCAmJiAkc3RhbmRhcmRTaXBQb3J0V3JhcHBlci5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgJGV4dGVybmFsU2lwUG9ydElucHV0LmFwcGVuZFRvKCRzdGFuZGFyZFNpcFBvcnRXcmFwcGVyKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmICgkZXh0ZXJuYWxUbHNQb3J0SW5wdXQubGVuZ3RoID4gMCAmJiAkc3RhbmRhcmRUbHNQb3J0V3JhcHBlci5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgJGV4dGVybmFsVGxzUG9ydElucHV0LmFwcGVuZFRvKCRzdGFuZGFyZFRsc1BvcnRXcmFwcGVyKTtcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gUmVzdG9yZSBvcmlnaW5hbCBleHRob3N0bmFtZSB2YWxpZGF0aW9uIChvcHRpb25hbCB3aXRoIHVzZW5hdCBkZXBlbmRlbmN5KVxuICAgICAgICAgICAgbmV0d29ya3MudmFsaWRhdGVSdWxlcy5leHRob3N0bmFtZS5kZXBlbmRzID0gJ3VzZW5hdCc7XG4gICAgICAgICAgICBuZXR3b3Jrcy52YWxpZGF0ZVJ1bGVzLmV4dGhvc3RuYW1lLnJ1bGVzID0gW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2V4dGVuYWxJcEhvc3QnLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19WYWxpZGF0ZUV4dElwcGFkZHJPckhvc3RJc0VtcHR5LFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAndmFsaWRIb3N0bmFtZScsXG4gICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLm53X1ZhbGlkYXRlSG9zdG5hbWVJbnZhbGlkLFxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBdO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gUmVpbml0aWFsaXplIGZvcm0gdmFsaWRhdGlvblxuICAgICAgICBuZXR3b3Jrcy4kZm9ybU9iai5mb3JtKCdkZXN0cm95JykuZm9ybSh7XG4gICAgICAgICAgICBvbjogJ2JsdXInLFxuICAgICAgICAgICAgZmllbGRzOiBuZXR3b3Jrcy52YWxpZGF0ZVJ1bGVzXG4gICAgICAgIH0pO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBBZGRzIG5ldyBmb3JtIHZhbGlkYXRpb24gcnVsZXMgZm9yIGEgc3BlY2lmaWMgcm93IGluIHRoZSBuZXR3b3JrIGNvbmZpZ3VyYXRpb24gZm9ybS5cbiAgICAgKiBAcGFyYW0ge3N0cmluZ30gbmV3Um93SWQgLSBUaGUgSUQgb2YgdGhlIG5ldyByb3cgdG8gYWRkIHRoZSBmb3JtIHJ1bGVzIGZvci5cbiAgICAgKi9cbiAgICBhZGROZXdGb3JtUnVsZXMobmV3Um93SWQpIHtcblxuICAgICAgICAvLyBEZWZpbmUgdGhlIGNsYXNzIGZvciB0aGUgJ25hbWUnIGZpZWxkIGluIHRoZSBuZXcgcm93XG4gICAgICAgIGNvbnN0IG5hbWVDbGFzcyA9IGBuYW1lXyR7bmV3Um93SWR9YDtcblxuICAgICAgICAvLyBEZWZpbmUgdGhlIGZvcm0gdmFsaWRhdGlvbiBydWxlcyBmb3IgdGhlICduYW1lJyBmaWVsZFxuICAgICAgICBuZXR3b3Jrcy52YWxpZGF0ZVJ1bGVzW25hbWVDbGFzc10gPSB7XG4gICAgICAgICAgICBpZGVudGlmaWVyOiBuYW1lQ2xhc3MsXG4gICAgICAgICAgICBkZXBlbmRzOiBgaW50ZXJmYWNlXyR7bmV3Um93SWR9YCxcbiAgICAgICAgICAgIHJ1bGVzOiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZW1wdHknLFxuICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19WYWxpZGF0ZU5hbWVJc05vdEJlRW1wdHksXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIF0sXG5cbiAgICAgICAgfTtcblxuICAgICAgICAvLyBEZWZpbmUgdGhlIGNsYXNzIGZvciB0aGUgJ3ZsYW5pZCcgZmllbGQgaW4gdGhlIG5ldyByb3dcbiAgICAgICAgY29uc3QgdmxhbkNsYXNzID0gYHZsYW5pZF8ke25ld1Jvd0lkfWA7XG5cblxuICAgICAgICAvLyBEZWZpbmUgdGhlIGZvcm0gdmFsaWRhdGlvbiBydWxlcyBmb3IgdGhlICd2bGFuaWQnIGZpZWxkXG4gICAgICAgIG5ldHdvcmtzLnZhbGlkYXRlUnVsZXNbdmxhbkNsYXNzXSA9IHtcbiAgICAgICAgICAgIGRlcGVuZHM6IGBpbnRlcmZhY2VfJHtuZXdSb3dJZH1gLFxuICAgICAgICAgICAgaWRlbnRpZmllcjogdmxhbkNsYXNzLFxuICAgICAgICAgICAgcnVsZXM6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHR5cGU6ICdpbnRlZ2VyWzAuLjQwOTVdJyxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUubndfVmFsaWRhdGVWbGFuUmFuZ2UsXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHR5cGU6IGBjaGVja1ZsYW5bJHtuZXdSb3dJZH1dYCxcbiAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUubndfVmFsaWRhdGVWbGFuQ3Jvc3MsXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgIF0sXG5cbiAgICAgICAgfTtcblxuICAgICAgICAvLyBEZWZpbmUgdGhlIGNsYXNzIGZvciB0aGUgJ2lwYWRkcicgZmllbGQgaW4gdGhlIG5ldyByb3dcbiAgICAgICAgY29uc3QgaXBhZGRyQ2xhc3MgPSBgaXBhZGRyXyR7bmV3Um93SWR9YDtcblxuICAgICAgICAvLyBEZWZpbmUgdGhlIGZvcm0gdmFsaWRhdGlvbiBydWxlcyBmb3IgdGhlICdpcGFkZHInIGZpZWxkXG4gICAgICAgIC8vIEZvciB0ZW1wbGF0ZSBpbnRlcmZhY2UgKGlkPTApLCBhZGQgZGVwZW5kZW5jeSBvbiBpbnRlcmZhY2Ugc2VsZWN0aW9uXG4gICAgICAgIGlmIChuZXdSb3dJZCA9PT0gMCB8fCBuZXdSb3dJZCA9PT0gJzAnKSB7XG4gICAgICAgICAgICBuZXR3b3Jrcy52YWxpZGF0ZVJ1bGVzW2lwYWRkckNsYXNzXSA9IHtcbiAgICAgICAgICAgICAgICBpZGVudGlmaWVyOiBpcGFkZHJDbGFzcyxcbiAgICAgICAgICAgICAgICBkZXBlbmRzOiBgaW50ZXJmYWNlXyR7bmV3Um93SWR9YCwgIC8vIFRlbXBsYXRlOiB2YWxpZGF0ZSBvbmx5IGlmIGludGVyZmFjZSBpcyBzZWxlY3RlZFxuICAgICAgICAgICAgICAgIHJ1bGVzOiBbXG4gICAgICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgICAgIHR5cGU6ICdlbXB0eScsXG4gICAgICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19WYWxpZGF0ZUlwcGFkZHJJc0VtcHR5LFxuICAgICAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgICAgICB0eXBlOiAnaXBhZGRyJyxcbiAgICAgICAgICAgICAgICAgICAgICAgIHByb21wdDogZ2xvYmFsVHJhbnNsYXRlLm53X1ZhbGlkYXRlSXBwYWRkck5vdFJpZ2h0LFxuICAgICAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIF0sXG4gICAgICAgICAgICB9O1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgbmV0d29ya3MudmFsaWRhdGVSdWxlc1tpcGFkZHJDbGFzc10gPSB7XG4gICAgICAgICAgICAgICAgaWRlbnRpZmllcjogaXBhZGRyQ2xhc3MsXG4gICAgICAgICAgICAgICAgZGVwZW5kczogYG5vdGRoY3BfJHtuZXdSb3dJZH1gLCAgLy8gUmVhbCBpbnRlcmZhY2U6IHZhbGlkYXRlIG9ubHkgaWYgREhDUCBpcyBPRkZcbiAgICAgICAgICAgICAgICBydWxlczogW1xuICAgICAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgICAgICB0eXBlOiAnZW1wdHknLFxuICAgICAgICAgICAgICAgICAgICAgICAgcHJvbXB0OiBnbG9iYWxUcmFuc2xhdGUubndfVmFsaWRhdGVJcHBhZGRySXNFbXB0eSxcbiAgICAgICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICAgICAgdHlwZTogJ2lwYWRkcicsXG4gICAgICAgICAgICAgICAgICAgICAgICBwcm9tcHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19WYWxpZGF0ZUlwcGFkZHJOb3RSaWdodCxcbiAgICAgICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICBdLFxuICAgICAgICAgICAgfTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIERIQ1AgdmFsaWRhdGlvbiByZW1vdmVkIC0gREhDUCBjaGVja2JveCBpcyBkaXNhYmxlZCBmb3IgVkxBTiBpbnRlcmZhY2VzXG5cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ2FsbGJhY2sgZnVuY3Rpb24gdG8gYmUgY2FsbGVkIGJlZm9yZSB0aGUgZm9ybSBpcyBzZW50XG4gICAgICogQHBhcmFtIHtPYmplY3R9IHNldHRpbmdzIC0gVGhlIGN1cnJlbnQgc2V0dGluZ3Mgb2YgdGhlIGZvcm1cbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSAtIFRoZSB1cGRhdGVkIHNldHRpbmdzIG9mIHRoZSBmb3JtXG4gICAgICovXG4gICAgY2JCZWZvcmVTZW5kRm9ybShzZXR0aW5ncykge1xuICAgICAgICAvLyBDcmVhdGUgYSBuZXcgb2JqZWN0IHdpdGggYWxsIHNldHRpbmdzIHByb3BlcnRpZXNcbiAgICAgICAgY29uc3QgcmVzdWx0ID0gT2JqZWN0LmFzc2lnbih7fSwgc2V0dGluZ3MpO1xuICAgICAgICByZXN1bHQuZGF0YSA9IHt9O1xuXG4gICAgICAgIC8vIENvbGxlY3Qgc3RhdGljIHJvdXRlc1xuICAgICAgICByZXN1bHQuZGF0YS5zdGF0aWNSb3V0ZXMgPSBTdGF0aWNSb3V0ZXNNYW5hZ2VyLmNvbGxlY3RSb3V0ZXMoKTtcblxuICAgICAgICAvLyBNYW51YWxseSBjb2xsZWN0IGZvcm0gdmFsdWVzIHRvIGF2b2lkIGFueSBET00tcmVsYXRlZCBpc3N1ZXNcbiAgICAgICAgLy8gQ29sbGVjdCBhbGwgcmVndWxhciBpbnB1dCBmaWVsZHMgKHNraXAgcmVhZG9ubHkgZmllbGRzIHRvIHByZXZlbnQgb3ZlcndyaXRpbmcgREhDUC1wcm92aWRlZCB2YWx1ZXMpXG4gICAgICAgIG5ldHdvcmtzLiRmb3JtT2JqLmZpbmQoJ2lucHV0W3R5cGU9XCJ0ZXh0XCJdLCBpbnB1dFt0eXBlPVwiaGlkZGVuXCJdLCBpbnB1dFt0eXBlPVwibnVtYmVyXCJdLCB0ZXh0YXJlYScpLmVhY2goZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICBjb25zdCAkaW5wdXQgPSAkKHRoaXMpO1xuICAgICAgICAgICAgY29uc3QgbmFtZSA9ICRpbnB1dC5hdHRyKCduYW1lJyk7XG4gICAgICAgICAgICAvLyBTa2lwIHJlYWRvbmx5IGZpZWxkcyAtIHRoZXkgY29udGFpbiBjdXJyZW50IERIQ1AvQXV0byB2YWx1ZXMgYW5kIHNob3VsZCBub3QgYmUgc2F2ZWRcbiAgICAgICAgICAgIGlmIChuYW1lICYmICEkaW5wdXQucHJvcCgncmVhZG9ubHknKSkge1xuICAgICAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gJGlucHV0LnZhbCgpO1xuICAgICAgICAgICAgICAgIC8vIEVuc3VyZSB3ZSBvbmx5IGdldCBzdHJpbmcgdmFsdWVzXG4gICAgICAgICAgICAgICAgcmVzdWx0LmRhdGFbbmFtZV0gPSAodmFsdWUgIT09IG51bGwgJiYgdmFsdWUgIT09IHVuZGVmaW5lZCkgPyBTdHJpbmcodmFsdWUpIDogJyc7XG4gICAgICAgICAgICB9XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIENvbGxlY3Qgc2VsZWN0IGRyb3Bkb3duc1xuICAgICAgICBuZXR3b3Jrcy4kZm9ybU9iai5maW5kKCdzZWxlY3QnKS5lYWNoKGZ1bmN0aW9uKCkge1xuICAgICAgICAgICAgY29uc3QgJHNlbGVjdCA9ICQodGhpcyk7XG4gICAgICAgICAgICBjb25zdCBuYW1lID0gJHNlbGVjdC5hdHRyKCduYW1lJyk7XG4gICAgICAgICAgICBpZiAobmFtZSkge1xuICAgICAgICAgICAgICAgIGNvbnN0IHZhbHVlID0gJHNlbGVjdC52YWwoKTtcbiAgICAgICAgICAgICAgICAvLyBFbnN1cmUgd2Ugb25seSBnZXQgc3RyaW5nIHZhbHVlc1xuICAgICAgICAgICAgICAgIHJlc3VsdC5kYXRhW25hbWVdID0gKHZhbHVlICE9PSBudWxsICYmIHZhbHVlICE9PSB1bmRlZmluZWQpID8gU3RyaW5nKHZhbHVlKSA6ICcnO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBDb252ZXJ0IGNoZWNrYm94IHZhbHVlcyB0byBib29sZWFuXG4gICAgICAgIC8vIFBieEFwaUNsaWVudCB3aWxsIGhhbmRsZSBjb252ZXJzaW9uIHRvIHN0cmluZ3MgZm9yIGpRdWVyeVxuICAgICAgICByZXN1bHQuZGF0YS51c2VuYXQgPSAkKCcjdXNlbmF0LWNoZWNrYm94JykuY2hlY2tib3goJ2lzIGNoZWNrZWQnKTtcblxuICAgICAgICAvLyBVc2UgY29ycmVjdCBmaWVsZCBuYW1lIGZyb20gdGhlIGZvcm0gKGF1dG9VcGRhdGVFeHRlcm5hbElwLCBub3QgQVVUT19VUERBVEVfRVhURVJOQUxfSVApXG4gICAgICAgIGNvbnN0ICRhdXRvVXBkYXRlRGl2ID0gbmV0d29ya3MuJGZvcm1PYmouZmluZCgnaW5wdXRbbmFtZT1cImF1dG9VcGRhdGVFeHRlcm5hbElwXCJdJykucGFyZW50KCcuY2hlY2tib3gnKTtcbiAgICAgICAgaWYgKCRhdXRvVXBkYXRlRGl2Lmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIHJlc3VsdC5kYXRhLmF1dG9VcGRhdGVFeHRlcm5hbElwID0gJGF1dG9VcGRhdGVEaXYuY2hlY2tib3goJ2lzIGNoZWNrZWQnKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIHJlc3VsdC5kYXRhLmF1dG9VcGRhdGVFeHRlcm5hbElwID0gZmFsc2U7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBDb252ZXJ0IElQdjQgbW9kZSBkcm9wZG93biB2YWx1ZXMgdG8gREhDUCBib29sZWFuIGZvciBSRVNUIEFQSSBjb21wYXRpYmlsaXR5XG4gICAgICAgIC8vIFdIWTogVUkgdXNlcyBkcm9wZG93biB3aXRoIHZhbHVlcyAwPU1hbnVhbCwgMT1ESENQIGJ1dCBSRVNUIEFQSSBleHBlY3RzIGRoY3BfJHtpZH0gYm9vbGVhblxuICAgICAgICBPYmplY3Qua2V5cyhyZXN1bHQuZGF0YSkuZm9yRWFjaChrZXkgPT4ge1xuICAgICAgICAgICAgY29uc3QgaXB2NE1vZGVNYXRjaCA9IGtleS5tYXRjaCgvXmlwdjRfbW9kZV8oXFxkKykkLyk7XG4gICAgICAgICAgICBpZiAoaXB2NE1vZGVNYXRjaCkge1xuICAgICAgICAgICAgICAgIGNvbnN0IGludGVyZmFjZUlkID0gaXB2NE1vZGVNYXRjaFsxXTtcbiAgICAgICAgICAgICAgICBjb25zdCBtb2RlID0gcmVzdWx0LmRhdGFba2V5XTtcblxuICAgICAgICAgICAgICAgIC8vIENvbnZlcnQgZHJvcGRvd24gdmFsdWUgdG8gYm9vbGVhbjogJzEnID0gREhDUCBlbmFibGVkLCAnMCcgPSBNYW51YWwgKERIQ1AgZGlzYWJsZWQpXG4gICAgICAgICAgICAgICAgcmVzdWx0LmRhdGFbYGRoY3BfJHtpbnRlcmZhY2VJZH1gXSA9IG1vZGUgPT09ICcxJztcblxuICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBpcHY0X21vZGVfJHtpZH0ga2V5IGFzIGl0J3Mgbm90IG5lZWRlZCBieSBSRVNUIEFQSVxuICAgICAgICAgICAgICAgIGRlbGV0ZSByZXN1bHQuZGF0YVtrZXldO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcblxuICAgICAgICAvLyBDb2xsZWN0IGludGVybmV0IHJhZGlvIGJ1dHRvblxuICAgICAgICBjb25zdCAkY2hlY2tlZFJhZGlvID0gJCgnaW5wdXRbbmFtZT1cImludGVybmV0X2ludGVyZmFjZVwiXTpjaGVja2VkJyk7XG4gICAgICAgIGlmICgkY2hlY2tlZFJhZGlvLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIHJlc3VsdC5kYXRhLmludGVybmV0X2ludGVyZmFjZSA9IFN0cmluZygkY2hlY2tlZFJhZGlvLnZhbCgpKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFdIWTogTm8gcG9ydCBmaWVsZCBtYXBwaW5nIG5lZWRlZCAtIGZvcm0gZmllbGQgbmFtZXMgbWF0Y2ggQVBJIGNvbnN0YW50c1xuICAgICAgICAvLyAoZXh0ZXJuYWxTSVBQb3J0ID0gUGJ4U2V0dGluZ3M6OkVYVEVSTkFMX1NJUF9QT1JUKVxuXG4gICAgICAgIC8vIFNldCBkZWZhdWx0IElQdjYgc3VibmV0IGZvciBBdXRvIG1vZGUgKFNMQUFDL0RIQ1B2NilcbiAgICAgICAgT2JqZWN0LmtleXMocmVzdWx0LmRhdGEpLmZvckVhY2goa2V5ID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGlwdjZNb2RlTWF0Y2ggPSBrZXkubWF0Y2goL15pcHY2X21vZGVfKFxcZCspJC8pO1xuICAgICAgICAgICAgaWYgKGlwdjZNb2RlTWF0Y2gpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBpbnRlcmZhY2VJZCA9IGlwdjZNb2RlTWF0Y2hbMV07XG4gICAgICAgICAgICAgICAgY29uc3QgbW9kZSA9IHJlc3VsdC5kYXRhW2tleV07XG4gICAgICAgICAgICAgICAgY29uc3Qgc3VibmV0S2V5ID0gYGlwdjZfc3VibmV0XyR7aW50ZXJmYWNlSWR9YDtcblxuICAgICAgICAgICAgICAgIC8vIElmIG1vZGUgaXMgQXV0byAoJzEnKSBhbmQgc3VibmV0IGlzIGVtcHR5LCBzZXQgZGVmYXVsdCB0byAnNjQnXG4gICAgICAgICAgICAgICAgaWYgKG1vZGUgPT09ICcxJyAmJiAoIXJlc3VsdC5kYXRhW3N1Ym5ldEtleV0gfHwgcmVzdWx0LmRhdGFbc3VibmV0S2V5XSA9PT0gJycpKSB7XG4gICAgICAgICAgICAgICAgICAgIHJlc3VsdC5kYXRhW3N1Ym5ldEtleV0gPSAnNjQnO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gU3luY2hyb25pemUgZ2xvYmFsIGhvc3RuYW1lIHRvIGFsbCBpbnRlcmZhY2VzXG4gICAgICAgIC8vIFdIWTogU2luZ2xlIGhvc3RuYW1lIGZpZWxkIGZvciBhbGwgaW50ZXJmYWNlcywgYnV0IFJFU1QgQVBJIGV4cGVjdHMgaG9zdG5hbWVfJHtpZH0gZm9yIGVhY2ggaW50ZXJmYWNlXG4gICAgICAgIGNvbnN0IGdsb2JhbEhvc3RuYW1lID0gJCgnI2dsb2JhbC1ob3N0bmFtZScpLnZhbCgpIHx8ICcnO1xuICAgICAgICAkKCcjZXRoLWludGVyZmFjZXMtbWVudSBhJykuZWFjaCgoaW5kZXgsIHRhYikgPT4ge1xuICAgICAgICAgICAgY29uc3QgaW50ZXJmYWNlSWQgPSAkKHRhYikuYXR0cignZGF0YS10YWInKTtcbiAgICAgICAgICAgIHJlc3VsdC5kYXRhW2Bob3N0bmFtZV8ke2ludGVyZmFjZUlkfWBdID0gZ2xvYmFsSG9zdG5hbWU7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIHJldHVybiByZXN1bHQ7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENhbGxiYWNrIGZ1bmN0aW9uIHRvIGJlIGNhbGxlZCBhZnRlciB0aGUgZm9ybSBoYXMgYmVlbiBzZW50LlxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSByZXNwb25zZSAtIFRoZSByZXNwb25zZSBmcm9tIHRoZSBzZXJ2ZXIgYWZ0ZXIgdGhlIGZvcm0gaXMgc2VudFxuICAgICAqL1xuICAgIGNiQWZ0ZXJTZW5kRm9ybShyZXNwb25zZSkge1xuICAgICAgICAvLyBSZXNwb25zZSBoYW5kbGVkIGJ5IEZvcm1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSB0aGUgZm9ybSB3aXRoIGN1c3RvbSBzZXR0aW5nc1xuICAgICAqL1xuICAgIGluaXRpYWxpemVGb3JtKCkge1xuICAgICAgICBGb3JtLiRmb3JtT2JqID0gbmV0d29ya3MuJGZvcm1PYmo7XG4gICAgICAgIEZvcm0udXJsID0gJyMnOyAvLyBOb3QgdXNlZCB3aXRoIFJFU1QgQVBJXG4gICAgICAgIEZvcm0udmFsaWRhdGVSdWxlcyA9IG5ldHdvcmtzLnZhbGlkYXRlUnVsZXM7IC8vIEZvcm0gdmFsaWRhdGlvbiBydWxlc1xuICAgICAgICBGb3JtLmNiQmVmb3JlU2VuZEZvcm0gPSBuZXR3b3Jrcy5jYkJlZm9yZVNlbmRGb3JtOyAvLyBDYWxsYmFjayBiZWZvcmUgZm9ybSBpcyBzZW50XG4gICAgICAgIEZvcm0uY2JBZnRlclNlbmRGb3JtID0gbmV0d29ya3MuY2JBZnRlclNlbmRGb3JtOyAvLyBDYWxsYmFjayBhZnRlciBmb3JtIGlzIHNlbnRcbiAgICAgICAgRm9ybS5pbmxpbmUgPSB0cnVlOyAvLyBTaG93IGlubGluZSBlcnJvcnMgbmV4dCB0byBmaWVsZHNcblxuICAgICAgICAvLyBDb25maWd1cmUgUkVTVCBBUElcbiAgICAgICAgRm9ybS5hcGlTZXR0aW5ncy5lbmFibGVkID0gdHJ1ZTtcbiAgICAgICAgRm9ybS5hcGlTZXR0aW5ncy5hcGlPYmplY3QgPSBOZXR3b3JrQVBJO1xuICAgICAgICBGb3JtLmFwaVNldHRpbmdzLnNhdmVNZXRob2QgPSAnc2F2ZUNvbmZpZyc7XG5cbiAgICAgICAgLy8gSW1wb3J0YW50IHNldHRpbmdzIGZvciBjb3JyZWN0IHNhdmUgbW9kZXMgb3BlcmF0aW9uXG4gICAgICAgIEZvcm0uYWZ0ZXJTdWJtaXRJbmRleFVybCA9IGAke2dsb2JhbFJvb3RVcmx9bmV0d29yay9pbmRleC9gO1xuICAgICAgICBGb3JtLmFmdGVyU3VibWl0TW9kaWZ5VXJsID0gYCR7Z2xvYmFsUm9vdFVybH1uZXR3b3JrL21vZGlmeS9gO1xuXG4gICAgICAgIEZvcm0uaW5pdGlhbGl6ZSgpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBMb2FkIG5ldHdvcmsgY29uZmlndXJhdGlvbiB2aWEgUkVTVCBBUElcbiAgICAgKi9cbiAgICBsb2FkQ29uZmlndXJhdGlvbigpIHtcbiAgICAgICAgTmV0d29ya0FQSS5nZXRDb25maWcoKHJlc3BvbnNlKSA9PiB7XG4gICAgICAgICAgICBpZiAocmVzcG9uc2UucmVzdWx0ICYmIHJlc3BvbnNlLmRhdGEpIHtcbiAgICAgICAgICAgICAgICBuZXR3b3Jrcy5wb3B1bGF0ZUZvcm0ocmVzcG9uc2UuZGF0YSk7XG5cbiAgICAgICAgICAgICAgICAvLyBJbml0aWFsaXplIFVJIGFmdGVyIGxvYWRpbmcgZGF0YVxuICAgICAgICAgICAgICAgIG5ldHdvcmtzLnRvZ2dsZURpc2FibGVkRmllbGRDbGFzcygpO1xuXG4gICAgICAgICAgICAgICAgLy8gSGlkZSBmb3JtIGVsZW1lbnRzIGNvbm5lY3RlZCB3aXRoIG5vbiBkb2NrZXIgaW5zdGFsbGF0aW9uc1xuICAgICAgICAgICAgICAgIGlmIChyZXNwb25zZS5kYXRhLmlzRG9ja2VyKSB7XG4gICAgICAgICAgICAgICAgICAgIG5ldHdvcmtzLiRmb3JtT2JqLmZvcm0oJ3NldCB2YWx1ZScsICdpcy1kb2NrZXInLCAnMScpO1xuICAgICAgICAgICAgICAgICAgICBuZXR3b3Jrcy4kbm90U2hvd09uRG9ja2VyRGl2cy5oaWRlKCk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICBVc2VyTWVzc2FnZS5zaG93TXVsdGlTdHJpbmcocmVzcG9uc2UubWVzc2FnZXMpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogU2hvdyBEb2NrZXIgbmV0d29yayBpbmZvIGFzIHJlYWQtb25seVxuICAgICAqIERFUFJFQ0FURUQ6IERvY2tlciBub3cgdXNlcyBzYW1lIGludGVyZmFjZSB0YWJzIGFzIHJlZ3VsYXIgaW5zdGFsbGF0aW9uXG4gICAgICovXG4gICAgc2hvd0RvY2tlck5ldHdvcmtJbmZvKGRhdGEpIHtcbiAgICAgICAgLy8gVGhpcyBmdW5jdGlvbiBpcyBubyBsb25nZXIgdXNlZCAtIERvY2tlciB1c2VzIGNyZWF0ZUludGVyZmFjZVRhYnMgaW5zdGVhZFxuICAgICAgICBjb25zb2xlLndhcm4oJ3Nob3dEb2NrZXJOZXR3b3JrSW5mbyBpcyBkZXByZWNhdGVkJyk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENvbnZlcnQgQ0lEUiBub3RhdGlvbiB0byBkb3R0ZWQgZGVjaW1hbCBuZXRtYXNrXG4gICAgICovXG4gICAgY2lkclRvTmV0bWFzayhjaWRyKSB7XG4gICAgICAgIGNvbnN0IG1hc2sgPSB+KDIgKiogKDMyIC0gY2lkcikgLSAxKTtcbiAgICAgICAgcmV0dXJuIFtcbiAgICAgICAgICAgIChtYXNrID4+PiAyNCkgJiAyNTUsXG4gICAgICAgICAgICAobWFzayA+Pj4gMTYpICYgMjU1LFxuICAgICAgICAgICAgKG1hc2sgPj4+IDgpICYgMjU1LFxuICAgICAgICAgICAgbWFzayAmIDI1NVxuICAgICAgICBdLmpvaW4oJy4nKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ3JlYXRlIGludGVyZmFjZSB0YWJzIGFuZCBmb3JtcyBkeW5hbWljYWxseSBmcm9tIFJFU1QgQVBJIGRhdGFcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gZGF0YSAtIEludGVyZmFjZSBkYXRhIGZyb20gQVBJXG4gICAgICogQHBhcmFtIHtib29sZWFufSBpc0RvY2tlciAtIFdoZXRoZXIgcnVubmluZyBpbiBEb2NrZXIgZW52aXJvbm1lbnRcbiAgICAgKi9cbiAgICBjcmVhdGVJbnRlcmZhY2VUYWJzKGRhdGEsIGlzRG9ja2VyID0gZmFsc2UpIHtcbiAgICAgICAgY29uc3QgJG1lbnUgPSAkKCcjZXRoLWludGVyZmFjZXMtbWVudScpO1xuICAgICAgICBjb25zdCAkY29udGVudCA9ICQoJyNldGgtaW50ZXJmYWNlcy1jb250ZW50Jyk7XG5cbiAgICAgICAgLy8gQ2xlYXIgZXhpc3RpbmcgY29udGVudFxuICAgICAgICAkbWVudS5lbXB0eSgpO1xuICAgICAgICAkY29udGVudC5lbXB0eSgpO1xuXG4gICAgICAgIC8vIENyZWF0ZSB0YWJzIGZvciBleGlzdGluZyBpbnRlcmZhY2VzXG4gICAgICAgIGRhdGEuaW50ZXJmYWNlcy5mb3JFYWNoKChpZmFjZSwgaW5kZXgpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IHRhYklkID0gaWZhY2UuaWQ7XG4gICAgICAgICAgICBjb25zdCB0YWJMYWJlbCA9IGAke2lmYWNlLm5hbWUgfHwgaWZhY2UuaW50ZXJmYWNlfSAoJHtpZmFjZS5pbnRlcmZhY2V9JHtpZmFjZS52bGFuaWQgIT09ICcwJyAmJiBpZmFjZS52bGFuaWQgIT09IDAgPyBgLiR7aWZhY2UudmxhbmlkfWAgOiAnJ30pYDtcbiAgICAgICAgICAgIGNvbnN0IGlzQWN0aXZlID0gaW5kZXggPT09IDA7XG5cbiAgICAgICAgICAgIC8vIENyZWF0ZSB0YWIgbWVudSBpdGVtXG4gICAgICAgICAgICAkbWVudS5hcHBlbmQoYFxuICAgICAgICAgICAgICAgIDxhIGNsYXNzPVwiaXRlbSAke2lzQWN0aXZlID8gJ2FjdGl2ZScgOiAnJ31cIiBkYXRhLXRhYj1cIiR7dGFiSWR9XCI+XG4gICAgICAgICAgICAgICAgICAgICR7dGFiTGFiZWx9XG4gICAgICAgICAgICAgICAgPC9hPlxuICAgICAgICAgICAgYCk7XG5cbiAgICAgICAgICAgIC8vIENyZWF0ZSB0YWIgY29udGVudFxuICAgICAgICAgICAgLy8gT25seSBWTEFOIGludGVyZmFjZXMgY2FuIGJlIGRlbGV0ZWQgKHZsYW5pZCA+IDApXG4gICAgICAgICAgICAvLyBJbiBEb2NrZXIsIGRpc2FibGUgZGVsZXRlIGZvciBhbGwgaW50ZXJmYWNlc1xuICAgICAgICAgICAgY29uc3QgY2FuRGVsZXRlID0gIWlzRG9ja2VyICYmIHBhcnNlSW50KGlmYWNlLnZsYW5pZCwgMTApID4gMDtcbiAgICAgICAgICAgIGNvbnN0IGRlbGV0ZUJ1dHRvbiA9IGNhbkRlbGV0ZSA/IGBcbiAgICAgICAgICAgICAgICA8YSBjbGFzcz1cInVpIGljb24gbGVmdCBsYWJlbGVkIGJ1dHRvbiBkZWxldGUtaW50ZXJmYWNlXCIgZGF0YS12YWx1ZT1cIiR7dGFiSWR9XCI+XG4gICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwiaWNvbiB0cmFzaFwiPjwvaT4ke2dsb2JhbFRyYW5zbGF0ZS5ud19EZWxldGVDdXJyZW50SW50ZXJmYWNlfVxuICAgICAgICAgICAgICAgIDwvYT5cbiAgICAgICAgICAgIGAgOiAnJztcblxuICAgICAgICAgICAgJGNvbnRlbnQuYXBwZW5kKG5ldHdvcmtzLmNyZWF0ZUludGVyZmFjZUZvcm0oaWZhY2UsIGlzQWN0aXZlLCBkZWxldGVCdXR0b24sIGlzRG9ja2VyKSk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIENyZWF0ZSB0ZW1wbGF0ZSB0YWIgZm9yIG5ldyBWTEFOIChub3QgZm9yIERvY2tlcilcbiAgICAgICAgaWYgKGRhdGEudGVtcGxhdGUgJiYgIWlzRG9ja2VyKSB7XG4gICAgICAgICAgICBjb25zdCB0ZW1wbGF0ZSA9IGRhdGEudGVtcGxhdGU7XG4gICAgICAgICAgICB0ZW1wbGF0ZS5pZCA9IDA7XG5cbiAgICAgICAgICAgIC8vIEFkZCBcIitcIiB0YWIgbWVudSBpdGVtXG4gICAgICAgICAgICAkbWVudS5hcHBlbmQoYFxuICAgICAgICAgICAgICAgIDxhIGNsYXNzPVwiaXRlbVwiIGRhdGEtdGFiPVwiMFwiPlxuICAgICAgICAgICAgICAgICAgICA8aSBjbGFzcz1cImljb24gcGx1c1wiPjwvaT5cbiAgICAgICAgICAgICAgICA8L2E+XG4gICAgICAgICAgICBgKTtcblxuICAgICAgICAgICAgLy8gQ3JlYXRlIHRlbXBsYXRlIGZvcm0gd2l0aCBpbnRlcmZhY2Ugc2VsZWN0b3JcbiAgICAgICAgICAgICRjb250ZW50LmFwcGVuZChuZXR3b3Jrcy5jcmVhdGVUZW1wbGF0ZUZvcm0odGVtcGxhdGUsIGRhdGEuaW50ZXJmYWNlcykpO1xuXG4gICAgICAgICAgICAvLyBCdWlsZCBpbnRlcmZhY2Ugc2VsZWN0b3IgZHJvcGRvd24gZm9yIHRlbXBsYXRlXG4gICAgICAgICAgICBjb25zdCBwaHlzaWNhbEludGVyZmFjZXMgPSB7fTtcbiAgICAgICAgICAgIGRhdGEuaW50ZXJmYWNlcy5mb3JFYWNoKGlmYWNlID0+IHtcbiAgICAgICAgICAgICAgICBpZiAoIXBoeXNpY2FsSW50ZXJmYWNlc1tpZmFjZS5pbnRlcmZhY2VdKSB7XG4gICAgICAgICAgICAgICAgICAgIHBoeXNpY2FsSW50ZXJmYWNlc1tpZmFjZS5pbnRlcmZhY2VdID0ge1xuICAgICAgICAgICAgICAgICAgICAgICAgdmFsdWU6IGlmYWNlLmlkLnRvU3RyaW5nKCksXG4gICAgICAgICAgICAgICAgICAgICAgICB0ZXh0OiBpZmFjZS5pbnRlcmZhY2UsXG4gICAgICAgICAgICAgICAgICAgICAgICBuYW1lOiBpZmFjZS5pbnRlcmZhY2VcbiAgICAgICAgICAgICAgICAgICAgfTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgY29uc3QgcGh5c2ljYWxJbnRlcmZhY2VPcHRpb25zID0gT2JqZWN0LnZhbHVlcyhwaHlzaWNhbEludGVyZmFjZXMpO1xuXG4gICAgICAgICAgICBEeW5hbWljRHJvcGRvd25CdWlsZGVyLmJ1aWxkRHJvcGRvd24oJ2ludGVyZmFjZV8wJywgeyBpbnRlcmZhY2VfMDogJycgfSwge1xuICAgICAgICAgICAgICAgIHN0YXRpY09wdGlvbnM6IHBoeXNpY2FsSW50ZXJmYWNlT3B0aW9ucyxcbiAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcjogZ2xvYmFsVHJhbnNsYXRlLm53X1NlbGVjdEludGVyZmFjZSxcbiAgICAgICAgICAgICAgICBhbGxvd0VtcHR5OiB0cnVlXG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgLy8gSW5pdGlhbGl6ZSBJUHY0IG1vZGUgZHJvcGRvd24gZm9yIHRlbXBsYXRlIChJRD0wKVxuICAgICAgICAgICAgY29uc3QgaXB2NE1vZGVPcHRpb25zID0gW1xuICAgICAgICAgICAgICAgIHt2YWx1ZTogJzAnLCB0ZXh0OiBnbG9iYWxUcmFuc2xhdGUubndfSVB2NE1vZGVNYW51YWx9LFxuICAgICAgICAgICAgICAgIHt2YWx1ZTogJzEnLCB0ZXh0OiBnbG9iYWxUcmFuc2xhdGUubndfSVB2NE1vZGVESENQfVxuICAgICAgICAgICAgXTtcblxuICAgICAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5idWlsZERyb3Bkb3duKCdpcHY0X21vZGVfMCcsIHsgaXB2NF9tb2RlXzA6ICcxJyB9LCB7XG4gICAgICAgICAgICAgICAgc3RhdGljT3B0aW9uczogaXB2NE1vZGVPcHRpb25zLFxuICAgICAgICAgICAgICAgIHBsYWNlaG9sZGVyOiBnbG9iYWxUcmFuc2xhdGUubndfU2VsZWN0SVB2NE1vZGUsXG4gICAgICAgICAgICAgICAgYWxsb3dFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICAgICAgb25DaGFuZ2U6ICgpID0+IHtcbiAgICAgICAgICAgICAgICAgICAgbmV0d29ya3MudG9nZ2xlRGlzYWJsZWRGaWVsZENsYXNzKCk7XG4gICAgICAgICAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgLy8gSW5pdGlhbGl6ZSBzdWJuZXQgZHJvcGRvd24gZm9yIHRlbXBsYXRlIChJRD0wKVxuICAgICAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5idWlsZERyb3Bkb3duKCdzdWJuZXRfMCcsIHsgc3VibmV0XzA6ICcyNCcgfSwge1xuICAgICAgICAgICAgICAgIHN0YXRpY09wdGlvbnM6IG5ldHdvcmtzLmdldFN1Ym5ldE9wdGlvbnNBcnJheSgpLFxuICAgICAgICAgICAgICAgIHBsYWNlaG9sZGVyOiBnbG9iYWxUcmFuc2xhdGUubndfU2VsZWN0TmV0d29ya01hc2ssXG4gICAgICAgICAgICAgICAgYWxsb3dFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICAgICAgYWRkaXRpb25hbENsYXNzZXM6IFsnc2VhcmNoJ11cbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBzdWJuZXQgZHJvcGRvd25zIHVzaW5nIER5bmFtaWNEcm9wZG93bkJ1aWxkZXJcbiAgICAgICAgZGF0YS5pbnRlcmZhY2VzLmZvckVhY2goKGlmYWNlKSA9PiB7XG4gICAgICAgICAgICBjb25zdCBmaWVsZE5hbWUgPSBgc3VibmV0XyR7aWZhY2UuaWR9YDtcbiAgICAgICAgICAgIGNvbnN0IGZvcm1EYXRhID0ge307XG4gICAgICAgICAgICAvLyBDb252ZXJ0IHN1Ym5ldCB0byBzdHJpbmcgZm9yIGRyb3Bkb3duIG1hdGNoaW5nXG4gICAgICAgICAgICBmb3JtRGF0YVtmaWVsZE5hbWVdID0gU3RyaW5nKGlmYWNlLnN1Ym5ldCB8fCAnMjQnKTtcblxuICAgICAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5idWlsZERyb3Bkb3duKGZpZWxkTmFtZSwgZm9ybURhdGEsIHtcbiAgICAgICAgICAgICAgICBzdGF0aWNPcHRpb25zOiBuZXR3b3Jrcy5nZXRTdWJuZXRPcHRpb25zQXJyYXkoKSxcbiAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcjogZ2xvYmFsVHJhbnNsYXRlLm53X1NlbGVjdE5ldHdvcmtNYXNrLFxuICAgICAgICAgICAgICAgIGFsbG93RW1wdHk6IGZhbHNlLFxuICAgICAgICAgICAgICAgIGFkZGl0aW9uYWxDbGFzc2VzOiBbJ3NlYXJjaCddICAvLyBBZGQgc2VhcmNoIGNsYXNzIGZvciBzZWFyY2hhYmxlIGRyb3Bkb3duXG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgLy8gSW5pdGlhbGl6ZSBJUHY0IG1vZGUgZHJvcGRvd24gKE1hbnVhbC9ESENQKSBmb3Igbm9uLURvY2tlciBlbnZpcm9ubWVudHNcbiAgICAgICAgICAgIGlmICghaWZhY2UuaXNEb2NrZXIpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBpcHY0TW9kZUZpZWxkTmFtZSA9IGBpcHY0X21vZGVfJHtpZmFjZS5pZH1gO1xuICAgICAgICAgICAgICAgIGNvbnN0IGlwdjRNb2RlRm9ybURhdGEgPSB7fTtcbiAgICAgICAgICAgICAgICAvLyBXSFk6IGlmYWNlLmRoY3AgY2FuIGJlIGJvb2xlYW4gKGZyb20gUkVTVCBBUEkpIG9yIHN0cmluZyAoZnJvbSBmb3JtKVxuICAgICAgICAgICAgICAgIGlwdjRNb2RlRm9ybURhdGFbaXB2NE1vZGVGaWVsZE5hbWVdID0gKGlmYWNlLmRoY3AgPT09ICcxJyB8fCBpZmFjZS5kaGNwID09PSB0cnVlKSA/ICcxJyA6ICcwJztcblxuICAgICAgICAgICAgICAgIGNvbnN0IGlwdjRNb2RlT3B0aW9ucyA9IFtcbiAgICAgICAgICAgICAgICAgICAge3ZhbHVlOiAnMCcsIHRleHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19JUHY0TW9kZU1hbnVhbH0sXG4gICAgICAgICAgICAgICAgICAgIHt2YWx1ZTogJzEnLCB0ZXh0OiBnbG9iYWxUcmFuc2xhdGUubndfSVB2NE1vZGVESENQfVxuICAgICAgICAgICAgICAgIF07XG5cbiAgICAgICAgICAgICAgICBEeW5hbWljRHJvcGRvd25CdWlsZGVyLmJ1aWxkRHJvcGRvd24oaXB2NE1vZGVGaWVsZE5hbWUsIGlwdjRNb2RlRm9ybURhdGEsIHtcbiAgICAgICAgICAgICAgICAgICAgc3RhdGljT3B0aW9uczogaXB2NE1vZGVPcHRpb25zLFxuICAgICAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcjogZ2xvYmFsVHJhbnNsYXRlLm53X1NlbGVjdElQdjRNb2RlLFxuICAgICAgICAgICAgICAgICAgICBhbGxvd0VtcHR5OiBmYWxzZSxcbiAgICAgICAgICAgICAgICAgICAgb25DaGFuZ2U6ICgpID0+IHtcbiAgICAgICAgICAgICAgICAgICAgICAgIG5ldHdvcmtzLnRvZ2dsZURpc2FibGVkRmllbGRDbGFzcygpO1xuICAgICAgICAgICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIC8vIEluaXRpYWxpemUgSVB2NiBtb2RlIGRyb3Bkb3duIChPZmYvQXV0by9NYW51YWwpXG4gICAgICAgICAgICAvLyBGb3IgVkxBTiBpbnRlcmZhY2VzOiBvbmx5IE9mZiBhbmQgTWFudWFsIG1vZGVzIChubyBESENQdjYgQXV0bylcbiAgICAgICAgICAgIGNvbnN0IGlwdjZNb2RlRmllbGROYW1lID0gYGlwdjZfbW9kZV8ke2lmYWNlLmlkfWA7XG4gICAgICAgICAgICBjb25zdCBpcHY2TW9kZUZvcm1EYXRhID0ge307XG4gICAgICAgICAgICBpcHY2TW9kZUZvcm1EYXRhW2lwdjZNb2RlRmllbGROYW1lXSA9IFN0cmluZyhpZmFjZS5pcHY2X21vZGUgfHwgJzAnKTtcblxuICAgICAgICAgICAgY29uc3QgaXNWbGFuID0gaWZhY2UudmxhbmlkICYmIHBhcnNlSW50KGlmYWNlLnZsYW5pZCwgMTApID4gMDtcbiAgICAgICAgICAgIGNvbnN0IGlwdjZNb2RlT3B0aW9ucyA9IGlzVmxhblxuICAgICAgICAgICAgICAgID8gW1xuICAgICAgICAgICAgICAgICAgICB7dmFsdWU6ICcwJywgdGV4dDogZ2xvYmFsVHJhbnNsYXRlLm53X0lQdjZNb2RlT2ZmfSxcbiAgICAgICAgICAgICAgICAgICAge3ZhbHVlOiAnMicsIHRleHQ6IGdsb2JhbFRyYW5zbGF0ZS5ud19JUHY2TW9kZU1hbnVhbH1cbiAgICAgICAgICAgICAgICBdXG4gICAgICAgICAgICAgICAgOiBbXG4gICAgICAgICAgICAgICAgICAgIHt2YWx1ZTogJzAnLCB0ZXh0OiBnbG9iYWxUcmFuc2xhdGUubndfSVB2Nk1vZGVPZmZ9LFxuICAgICAgICAgICAgICAgICAgICB7dmFsdWU6ICcxJywgdGV4dDogZ2xvYmFsVHJhbnNsYXRlLm53X0lQdjZNb2RlQXV0b30sXG4gICAgICAgICAgICAgICAgICAgIHt2YWx1ZTogJzInLCB0ZXh0OiBnbG9iYWxUcmFuc2xhdGUubndfSVB2Nk1vZGVNYW51YWx9XG4gICAgICAgICAgICAgICAgXTtcblxuICAgICAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5idWlsZERyb3Bkb3duKGlwdjZNb2RlRmllbGROYW1lLCBpcHY2TW9kZUZvcm1EYXRhLCB7XG4gICAgICAgICAgICAgICAgc3RhdGljT3B0aW9uczogaXB2Nk1vZGVPcHRpb25zLFxuICAgICAgICAgICAgICAgIHBsYWNlaG9sZGVyOiBnbG9iYWxUcmFuc2xhdGUubndfU2VsZWN0SVB2Nk1vZGUsXG4gICAgICAgICAgICAgICAgYWxsb3dFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICAgICAgb25DaGFuZ2U6ICgpID0+IHtcbiAgICAgICAgICAgICAgICAgICAgbmV0d29ya3MudG9nZ2xlSVB2NkZpZWxkcyhpZmFjZS5pZCk7XG4gICAgICAgICAgICAgICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgLy8gSW5pdGlhbGl6ZSBJUHY2IHN1Ym5ldCBkcm9wZG93blxuICAgICAgICAgICAgY29uc3QgaXB2NlN1Ym5ldEZpZWxkTmFtZSA9IGBpcHY2X3N1Ym5ldF8ke2lmYWNlLmlkfWA7XG4gICAgICAgICAgICBjb25zdCBpcHY2U3VibmV0Rm9ybURhdGEgPSB7fTtcbiAgICAgICAgICAgIGlwdjZTdWJuZXRGb3JtRGF0YVtpcHY2U3VibmV0RmllbGROYW1lXSA9IFN0cmluZyhpZmFjZS5pcHY2X3N1Ym5ldCB8fCAnNjQnKTtcblxuICAgICAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5idWlsZERyb3Bkb3duKGlwdjZTdWJuZXRGaWVsZE5hbWUsIGlwdjZTdWJuZXRGb3JtRGF0YSwge1xuICAgICAgICAgICAgICAgIHN0YXRpY09wdGlvbnM6IG5ldHdvcmtzLmdldElwdjZTdWJuZXRPcHRpb25zQXJyYXkoKSxcbiAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcjogZ2xvYmFsVHJhbnNsYXRlLm53X1NlbGVjdElQdjZTdWJuZXQsXG4gICAgICAgICAgICAgICAgYWxsb3dFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICAgICAgYWRkaXRpb25hbENsYXNzZXM6IFsnc2VhcmNoJ11cbiAgICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgICAvLyBTZXQgaW5pdGlhbCB2aXNpYmlsaXR5IG9mIElQdjYgbWFudWFsIGZpZWxkc1xuICAgICAgICAgICAgbmV0d29ya3MudG9nZ2xlSVB2NkZpZWxkcyhpZmFjZS5pZCk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgc3VibmV0IGRyb3Bkb3duIGZvciB0ZW1wbGF0ZSAoaWQgPSAwKVxuICAgICAgICBpZiAoZGF0YS50ZW1wbGF0ZSkge1xuICAgICAgICAgICAgRHluYW1pY0Ryb3Bkb3duQnVpbGRlci5idWlsZERyb3Bkb3duKCdzdWJuZXRfMCcsIHsgc3VibmV0XzA6ICcyNCcgfSwge1xuICAgICAgICAgICAgICAgIHN0YXRpY09wdGlvbnM6IG5ldHdvcmtzLmdldFN1Ym5ldE9wdGlvbnNBcnJheSgpLFxuICAgICAgICAgICAgICAgIHBsYWNlaG9sZGVyOiBnbG9iYWxUcmFuc2xhdGUubndfU2VsZWN0TmV0d29ya01hc2ssXG4gICAgICAgICAgICAgICAgYWxsb3dFbXB0eTogZmFsc2UsXG4gICAgICAgICAgICAgICAgYWRkaXRpb25hbENsYXNzZXM6IFsnc2VhcmNoJ10gIC8vIEFkZCBzZWFyY2ggY2xhc3MgZm9yIHNlYXJjaGFibGUgZHJvcGRvd25cbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSB0YWJzXG4gICAgICAgICQoJyNldGgtaW50ZXJmYWNlcy1tZW51IC5pdGVtJykudGFiKCk7XG4gICAgICAgICQoJyNldGgtaW50ZXJmYWNlcy1tZW51IC5pdGVtJykuZmlyc3QoKS50cmlnZ2VyKCdjbGljaycpO1xuXG4gICAgICAgIC8vIFVwZGF0ZSBzdGF0aWMgcm91dGVzIHNlY3Rpb24gdmlzaWJpbGl0eVxuICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLnVwZGF0ZVZpc2liaWxpdHkoKTtcblxuICAgICAgICAvLyBSZS1iaW5kIGRlbGV0ZSBidXR0b24gaGFuZGxlcnNcbiAgICAgICAgLy8gRGVsZXRlIGJ1dHRvbiByZW1vdmVzIFRBQiBmcm9tIGZvcm0gYW5kIG1hcmtzIGludGVyZmFjZSBhcyBkaXNhYmxlZFxuICAgICAgICAvLyBBY3R1YWwgZGVsZXRpb24gaGFwcGVucyBvbiBmb3JtIHN1Ym1pdFxuICAgICAgICAkKCcuZGVsZXRlLWludGVyZmFjZScpLm9mZignY2xpY2snKS5vbignY2xpY2snLCBmdW5jdGlvbihlKSB7XG4gICAgICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgICAgICBjb25zdCAkYnV0dG9uID0gJCh0aGlzKTtcbiAgICAgICAgICAgIGNvbnN0IGludGVyZmFjZUlkID0gJGJ1dHRvbi5hdHRyKCdkYXRhLXZhbHVlJyk7XG5cbiAgICAgICAgICAgIC8vIFJlbW92ZSB0aGUgVEFCIG1lbnUgaXRlbVxuICAgICAgICAgICAgJChgI2V0aC1pbnRlcmZhY2VzLW1lbnUgYVtkYXRhLXRhYj1cIiR7aW50ZXJmYWNlSWR9XCJdYCkucmVtb3ZlKCk7XG5cbiAgICAgICAgICAgIC8vIFJlbW92ZSB0aGUgVEFCIGNvbnRlbnRcbiAgICAgICAgICAgIGNvbnN0ICR0YWJDb250ZW50ID0gJChgI2V0aC1pbnRlcmZhY2VzLWNvbnRlbnQgLnRhYltkYXRhLXRhYj1cIiR7aW50ZXJmYWNlSWR9XCJdYCk7XG4gICAgICAgICAgICAkdGFiQ29udGVudC5yZW1vdmUoKTtcblxuICAgICAgICAgICAgLy8gQWRkIGhpZGRlbiBmaWVsZCB0byBtYXJrIHRoaXMgaW50ZXJmYWNlIGFzIGRpc2FibGVkXG4gICAgICAgICAgICBuZXR3b3Jrcy4kZm9ybU9iai5hcHBlbmQoYDxpbnB1dCB0eXBlPVwiaGlkZGVuXCIgbmFtZT1cImRpc2FibGVkXyR7aW50ZXJmYWNlSWR9XCIgdmFsdWU9XCIxXCIgLz5gKTtcblxuICAgICAgICAgICAgLy8gU3dpdGNoIHRvIGZpcnN0IGF2YWlsYWJsZSB0YWJcbiAgICAgICAgICAgIGNvbnN0ICRmaXJzdFRhYiA9ICQoJyNldGgtaW50ZXJmYWNlcy1tZW51IGEuaXRlbScpLmZpcnN0KCk7XG4gICAgICAgICAgICBpZiAoJGZpcnN0VGFiLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgICAgICAkZmlyc3RUYWIudGFiKCdjaGFuZ2UgdGFiJywgJGZpcnN0VGFiLmF0dHIoJ2RhdGEtdGFiJykpO1xuICAgICAgICAgICAgfVxuXG4gICAgICAgICAgICAvLyBNYXJrIGZvcm0gYXMgY2hhbmdlZCB0byBlbmFibGUgc3VibWl0IGJ1dHRvblxuICAgICAgICAgICAgaWYgKEZvcm0uZW5hYmxlRGlycml0eSkge1xuICAgICAgICAgICAgICAgIEZvcm0uY2hlY2tWYWx1ZXMoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gSVB2NCBtb2RlIGRyb3Bkb3ducyBub3cgaW5pdGlhbGl6ZWQgdmlhIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIgaW4gZm9yRWFjaCBsb29wIChsaW5lIH44NDApXG5cbiAgICAgICAgLy8gUmUtYmluZCBJUCBhZGRyZXNzIGlucHV0IG1hc2tzXG4gICAgICAgICQoJy5pcGFkZHJlc3MnKS5pbnB1dG1hc2soe2FsaWFzOiAnaXAnLCAncGxhY2Vob2xkZXInOiAnXyd9KTtcblxuICAgICAgICAvLyBBZGQgVkxBTiBJRCBjaGFuZ2UgaGFuZGxlcnMgdG8gY29udHJvbCBESENQIGNoZWNrYm94IHN0YXRlXG4gICAgICAgICQoJ2lucHV0W25hbWVePVwidmxhbmlkX1wiXScpLm9mZignaW5wdXQgY2hhbmdlJykub24oJ2lucHV0IGNoYW5nZScsIGZ1bmN0aW9uKCkge1xuICAgICAgICAgICAgY29uc3QgJHZsYW5JbnB1dCA9ICQodGhpcyk7XG4gICAgICAgICAgICBjb25zdCBpbnRlcmZhY2VJZCA9ICR2bGFuSW5wdXQuYXR0cignbmFtZScpLnJlcGxhY2UoJ3ZsYW5pZF8nLCAnJyk7XG4gICAgICAgICAgICBjb25zdCB2bGFuVmFsdWUgPSBwYXJzZUludCgkdmxhbklucHV0LnZhbCgpLCAxMCkgfHwgMDtcbiAgICAgICAgICAgIGNvbnN0ICRkaGNwQ2hlY2tib3ggPSAkKGAjZGhjcC0ke2ludGVyZmFjZUlkfS1jaGVja2JveGApO1xuXG4gICAgICAgICAgICBpZiAodmxhblZhbHVlID4gMCkge1xuICAgICAgICAgICAgICAgIC8vIERpc2FibGUgREhDUCBjaGVja2JveCBmb3IgVkxBTiBpbnRlcmZhY2VzXG4gICAgICAgICAgICAgICAgJGRoY3BDaGVja2JveC5hZGRDbGFzcygnZGlzYWJsZWQnKTtcbiAgICAgICAgICAgICAgICAkZGhjcENoZWNrYm94LmNoZWNrYm94KCd1bmNoZWNrJyk7XG4gICAgICAgICAgICAgICAgJGRoY3BDaGVja2JveC5jaGVja2JveCgnc2V0IGRpc2FibGVkJyk7XG4gICAgICAgICAgICAgICAgJGRoY3BDaGVja2JveC5maW5kKCdpbnB1dCcpLnByb3AoJ2Rpc2FibGVkJywgdHJ1ZSk7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIC8vIEVuYWJsZSBESENQIGNoZWNrYm94IGZvciBub24tVkxBTiBpbnRlcmZhY2VzXG4gICAgICAgICAgICAgICAgJGRoY3BDaGVja2JveC5yZW1vdmVDbGFzcygnZGlzYWJsZWQnKTtcbiAgICAgICAgICAgICAgICAkZGhjcENoZWNrYm94LmNoZWNrYm94KCdzZXQgZW5hYmxlZCcpO1xuICAgICAgICAgICAgICAgICRkaGNwQ2hlY2tib3guZmluZCgnaW5wdXQnKS5wcm9wKCdkaXNhYmxlZCcsIGZhbHNlKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIC8vIFVwZGF0ZSBkaXNhYmxlZCBmaWVsZCBjbGFzc2VzXG4gICAgICAgICAgICBuZXR3b3Jrcy50b2dnbGVEaXNhYmxlZEZpZWxkQ2xhc3MoKTtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gVHJpZ2dlciB0aGUgaGFuZGxlciBmb3IgZXhpc3RpbmcgVkxBTiBpbnRlcmZhY2VzIHRvIGFwcGx5IGluaXRpYWwgc3RhdGVcbiAgICAgICAgJCgnaW5wdXRbbmFtZV49XCJ2bGFuaWRfXCJdJykudHJpZ2dlcignY2hhbmdlJyk7XG5cbiAgICAgICAgLy8gQWRkIElQdjYgYWRkcmVzcyBjaGFuZ2UgaGFuZGxlcnMgdG8gdXBkYXRlIGR1YWwtc3RhY2sgTkFUIGxvZ2ljXG4gICAgICAgICQoJ2lucHV0W25hbWVePVwiaXB2NmFkZHJfXCJdJykub2ZmKCdpbnB1dCBibHVyJykub24oJ2lucHV0IGJsdXInLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIC8vIFVwZGF0ZSBkdWFsLXN0YWNrIE5BVCBsb2dpYyB3aGVuIElQdjYgYWRkcmVzcyBjaGFuZ2VzXG4gICAgICAgICAgICBuZXR3b3Jrcy51cGRhdGVEdWFsU3RhY2tOYXRMb2dpYygpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBBZGQgSVB2NCBhZGRyZXNzIGNoYW5nZSBoYW5kbGVycyB0byB1cGRhdGUgZHVhbC1zdGFjayBOQVQgbG9naWNcbiAgICAgICAgJCgnaW5wdXRbbmFtZV49XCJpcGFkZHJfXCJdJykub2ZmKCdpbnB1dCBibHVyJykub24oJ2lucHV0IGJsdXInLCBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgIC8vIFVwZGF0ZSBkdWFsLXN0YWNrIE5BVCBsb2dpYyB3aGVuIElQdjQgYWRkcmVzcyBjaGFuZ2VzXG4gICAgICAgICAgICBuZXR3b3Jrcy51cGRhdGVEdWFsU3RhY2tOYXRMb2dpYygpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBJbml0aWFsaXplIGludGVybmV0IHJhZGlvIGJ1dHRvbnMgd2l0aCBGb21hbnRpYyBVSVxuICAgICAgICAkKCcuaW50ZXJuZXQtcmFkaW8nKS5jaGVja2JveCgpO1xuXG4gICAgICAgIC8vIEFkZCBpbnRlcm5ldCByYWRpbyBidXR0b24gY2hhbmdlIGhhbmRsZXJcbiAgICAgICAgJCgnaW5wdXRbbmFtZT1cImludGVybmV0X2ludGVyZmFjZVwiXScpLm9mZignY2hhbmdlJykub24oJ2NoYW5nZScsIGZ1bmN0aW9uKCkge1xuICAgICAgICAgICAgY29uc3Qgc2VsZWN0ZWRJbnRlcmZhY2VJZCA9ICQodGhpcykudmFsKCk7XG5cbiAgICAgICAgICAgIC8vIEhpZGUgYWxsIEROUy9HYXRld2F5IGdyb3Vwc1xuICAgICAgICAgICAgJCgnW2NsYXNzXj1cImRucy1nYXRld2F5LWdyb3VwLVwiXScpLmhpZGUoKTtcblxuICAgICAgICAgICAgLy8gU2hvdyBETlMvR2F0ZXdheSBncm91cCBmb3Igc2VsZWN0ZWQgaW50ZXJuZXQgaW50ZXJmYWNlXG4gICAgICAgICAgICAkKGAuZG5zLWdhdGV3YXktZ3JvdXAtJHtzZWxlY3RlZEludGVyZmFjZUlkfWApLnNob3coKTtcblxuICAgICAgICAgICAgLy8gVXBkYXRlIFRBQiBpY29ucyAtIGFkZCBnbG9iZSBpY29uIHRvIHNlbGVjdGVkLCByZW1vdmUgZnJvbSBvdGhlcnNcbiAgICAgICAgICAgICQoJyNldGgtaW50ZXJmYWNlcy1tZW51IGEnKS5lYWNoKChpbmRleCwgdGFiKSA9PiB7XG4gICAgICAgICAgICAgICAgY29uc3QgJHRhYiA9ICQodGFiKTtcbiAgICAgICAgICAgICAgICBjb25zdCB0YWJJZCA9ICR0YWIuYXR0cignZGF0YS10YWInKTtcblxuICAgICAgICAgICAgICAgIC8vIFJlbW92ZSBleGlzdGluZyBnbG9iZSBpY29uXG4gICAgICAgICAgICAgICAgJHRhYi5maW5kKCcuZ2xvYmUuaWNvbicpLnJlbW92ZSgpO1xuXG4gICAgICAgICAgICAgICAgLy8gQWRkIGdsb2JlIGljb24gdG8gc2VsZWN0ZWQgaW50ZXJuZXQgaW50ZXJmYWNlIFRBQlxuICAgICAgICAgICAgICAgIGlmICh0YWJJZCA9PT0gc2VsZWN0ZWRJbnRlcmZhY2VJZCkge1xuICAgICAgICAgICAgICAgICAgICAkdGFiLnByZXBlbmQoJzxpIGNsYXNzPVwiZ2xvYmUgaWNvblwiPjwvaT4nKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgLy8gTWFyayBmb3JtIGFzIGNoYW5nZWRcbiAgICAgICAgICAgIGlmIChGb3JtLmVuYWJsZURpcnJpdHkpIHtcbiAgICAgICAgICAgICAgICBGb3JtLmNoZWNrVmFsdWVzKCk7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIC8vIFVwZGF0ZSBHYXRld2F5IGZpZWxkIHZpc2liaWxpdHkgZm9yIGFsbCBpbnRlcmZhY2VzXG4gICAgICAgICAgICBuZXR3b3Jrcy50b2dnbGVEaXNhYmxlZEZpZWxkQ2xhc3MoKTtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gVXBkYXRlIERIQ1AgaW5mbyBtZXNzYWdlIHZpc2liaWxpdHkgd2hlbiBJUHY0IG1vZGUgY2hhbmdlc1xuICAgICAgICAkKCcuaXB2NC1tb2RlLWRyb3Bkb3duJykub2ZmKCdjaGFuZ2UuZG5zZ2F0ZXdheScpLm9uKCdjaGFuZ2UuZG5zZ2F0ZXdheScsIGZ1bmN0aW9uKCkge1xuICAgICAgICAgICAgY29uc3QgJGRyb3Bkb3duID0gJCh0aGlzKTtcbiAgICAgICAgICAgIGNvbnN0IGludGVyZmFjZUlkID0gJGRyb3Bkb3duLmF0dHIoJ2lkJykucmVwbGFjZSgnaXB2NC1tb2RlLScsICcnKTtcbiAgICAgICAgICAgIGNvbnN0IGlwdjRNb2RlID0gJGRyb3Bkb3duLmRyb3Bkb3duKCdnZXQgdmFsdWUnKTtcbiAgICAgICAgICAgIGNvbnN0IGlzRGhjcEVuYWJsZWQgPSBpcHY0TW9kZSA9PT0gJzEnO1xuXG4gICAgICAgICAgICAvLyBGaW5kIERIQ1AgaW5mbyBtZXNzYWdlXG4gICAgICAgICAgICBjb25zdCAkZGhjcEluZm9NZXNzYWdlID0gJChgLmRoY3AtaW5mby1tZXNzYWdlLSR7aW50ZXJmYWNlSWR9YCk7XG5cbiAgICAgICAgICAgIGlmIChpc0RoY3BFbmFibGVkKSB7XG4gICAgICAgICAgICAgICAgLy8gREhDUCBlbmFibGVkIC0+IHNob3cgREhDUCBpbmZvIG1lc3NhZ2VcbiAgICAgICAgICAgICAgICAkZGhjcEluZm9NZXNzYWdlLnNob3coKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgLy8gREhDUCBkaXNhYmxlZCAtPiBoaWRlIERIQ1AgaW5mbyBtZXNzYWdlXG4gICAgICAgICAgICAgICAgJGRoY3BJbmZvTWVzc2FnZS5oaWRlKCk7XG4gICAgICAgICAgICB9XG5cbiAgICAgICAgICAgIC8vIFVwZGF0ZSBJUCBhZGRyZXNzIGdyb3VwIHZpc2liaWxpdHkgKGhpZGUgd2hlbiBESENQIG9uLCBzaG93IHdoZW4gb2ZmKVxuICAgICAgICAgICAgbmV0d29ya3MudG9nZ2xlRGlzYWJsZWRGaWVsZENsYXNzKCk7XG5cbiAgICAgICAgICAgIC8vIFVwZGF0ZSBkdWFsLXN0YWNrIE5BVCBsb2dpYyB3aGVuIElQdjQgbW9kZSBjaGFuZ2VzXG4gICAgICAgICAgICBuZXR3b3Jrcy51cGRhdGVEdWFsU3RhY2tOYXRMb2dpYygpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBUcmlnZ2VyIGluaXRpYWwgVEFCIGljb24gdXBkYXRlIGZvciBjaGVja2VkIHJhZGlvIGJ1dHRvblxuICAgICAgICBjb25zdCAkY2hlY2tlZFJhZGlvID0gJCgnaW5wdXRbbmFtZT1cImludGVybmV0X2ludGVyZmFjZVwiXTpjaGVja2VkJyk7XG4gICAgICAgIGlmICgkY2hlY2tlZFJhZGlvLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgICRjaGVja2VkUmFkaW8udHJpZ2dlcignY2hhbmdlJyk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBBcHBseSBpbml0aWFsIGRpc2FibGVkIHN0YXRlIGZvciBESENQLWVuYWJsZWQgaW50ZXJmYWNlc1xuICAgICAgICAvLyBDYWxsIGFmdGVyIGFsbCBkcm9wZG93bnMgYXJlIGNyZWF0ZWRcbiAgICAgICAgbmV0d29ya3MudG9nZ2xlRGlzYWJsZWRGaWVsZENsYXNzKCk7XG5cbiAgICAgICAgLy8gUmUtc2F2ZSBpbml0aWFsIGZvcm0gdmFsdWVzIGFuZCByZS1iaW5kIGV2ZW50IGhhbmRsZXJzIGZvciBkeW5hbWljYWxseSBjcmVhdGVkIGlucHV0c1xuICAgICAgICAvLyBUaGlzIGlzIGVzc2VudGlhbCBmb3IgZm9ybSBjaGFuZ2UgZGV0ZWN0aW9uIHRvIHdvcmsgd2l0aCBkeW5hbWljIHRhYnNcbiAgICAgICAgaWYgKEZvcm0uZW5hYmxlRGlycml0eSkge1xuICAgICAgICAgICAgLy8gT3ZlcnJpZGUgRm9ybSBtZXRob2RzIHRvIG1hbnVhbGx5IGNvbGxlY3QgYWxsIGZpZWxkIHZhbHVlcyAoaW5jbHVkaW5nIGZyb20gdGFicylcbiAgICAgICAgICAgIGNvbnN0IG9yaWdpbmFsU2F2ZUluaXRpYWxWYWx1ZXMgPSBGb3JtLnNhdmVJbml0aWFsVmFsdWVzO1xuICAgICAgICAgICAgY29uc3Qgb3JpZ2luYWxDaGVja1ZhbHVlcyA9IEZvcm0uY2hlY2tWYWx1ZXM7XG5cbiAgICAgICAgICAgIEZvcm0uc2F2ZUluaXRpYWxWYWx1ZXMgPSBmdW5jdGlvbigpIHtcbiAgICAgICAgICAgICAgICAvLyBHZXQgdmFsdWVzIGZyb20gRm9tYW50aWMgVUkgKG1heSBtaXNzIGR5bmFtaWNhbGx5IGNyZWF0ZWQgdGFiIGZpZWxkcylcbiAgICAgICAgICAgICAgICBjb25zdCBmb21hbnRpY1ZhbHVlcyA9IG5ldHdvcmtzLiRmb3JtT2JqLmZvcm0oJ2dldCB2YWx1ZXMnKTtcblxuICAgICAgICAgICAgICAgIC8vIE1hbnVhbGx5IGNvbGxlY3QgYWxsIGZpZWxkIHZhbHVlcyB0byBjYXRjaCBmaWVsZHMgdGhhdCBGb21hbnRpYyBVSSBtaXNzZXNcbiAgICAgICAgICAgICAgICBjb25zdCBtYW51YWxWYWx1ZXMgPSB7fTtcbiAgICAgICAgICAgICAgICBuZXR3b3Jrcy4kZm9ybU9iai5maW5kKCdpbnB1dCwgc2VsZWN0LCB0ZXh0YXJlYScpLmVhY2goZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbnN0ICRmaWVsZCA9ICQodGhpcyk7XG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IG5hbWUgPSAkZmllbGQuYXR0cignbmFtZScpIHx8ICRmaWVsZC5hdHRyKCdpZCcpO1xuICAgICAgICAgICAgICAgICAgICBpZiAobmFtZSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKCRmaWVsZC5hdHRyKCd0eXBlJykgPT09ICdjaGVja2JveCcpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBtYW51YWxWYWx1ZXNbbmFtZV0gPSAkZmllbGQuaXMoJzpjaGVja2VkJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKCRmaWVsZC5hdHRyKCd0eXBlJykgPT09ICdyYWRpbycpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAoJGZpZWxkLmlzKCc6Y2hlY2tlZCcpKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIG1hbnVhbFZhbHVlc1tuYW1lXSA9ICRmaWVsZC52YWwoKTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIG1hbnVhbFZhbHVlc1tuYW1lXSA9ICRmaWVsZC52YWwoKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgICAgICAgLy8gTWVyZ2UgYm90aCAobWFudWFsIHZhbHVlcyBvdmVycmlkZSBGb21hbnRpYyB2YWx1ZXMgZm9yIGZpZWxkcyB0aGF0IGV4aXN0IGluIGJvdGgpXG4gICAgICAgICAgICAgICAgRm9ybS5vbGRGb3JtVmFsdWVzID0gT2JqZWN0LmFzc2lnbih7fSwgZm9tYW50aWNWYWx1ZXMsIG1hbnVhbFZhbHVlcyk7XG4gICAgICAgICAgICB9O1xuXG4gICAgICAgICAgICBGb3JtLmNoZWNrVmFsdWVzID0gZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICAgICAgLy8gR2V0IHZhbHVlcyBmcm9tIEZvbWFudGljIFVJXG4gICAgICAgICAgICAgICAgY29uc3QgZm9tYW50aWNWYWx1ZXMgPSBuZXR3b3Jrcy4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWVzJyk7XG5cbiAgICAgICAgICAgICAgICAvLyBNYW51YWxseSBjb2xsZWN0IGFsbCBmaWVsZCB2YWx1ZXNcbiAgICAgICAgICAgICAgICBjb25zdCBtYW51YWxWYWx1ZXMgPSB7fTtcbiAgICAgICAgICAgICAgICBuZXR3b3Jrcy4kZm9ybU9iai5maW5kKCdpbnB1dCwgc2VsZWN0LCB0ZXh0YXJlYScpLmVhY2goZnVuY3Rpb24oKSB7XG4gICAgICAgICAgICAgICAgICAgIGNvbnN0ICRmaWVsZCA9ICQodGhpcyk7XG4gICAgICAgICAgICAgICAgICAgIGNvbnN0IG5hbWUgPSAkZmllbGQuYXR0cignbmFtZScpIHx8ICRmaWVsZC5hdHRyKCdpZCcpO1xuICAgICAgICAgICAgICAgICAgICBpZiAobmFtZSkge1xuICAgICAgICAgICAgICAgICAgICAgICAgaWYgKCRmaWVsZC5hdHRyKCd0eXBlJykgPT09ICdjaGVja2JveCcpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBtYW51YWxWYWx1ZXNbbmFtZV0gPSAkZmllbGQuaXMoJzpjaGVja2VkJyk7XG4gICAgICAgICAgICAgICAgICAgICAgICB9IGVsc2UgaWYgKCRmaWVsZC5hdHRyKCd0eXBlJykgPT09ICdyYWRpbycpIHtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAoJGZpZWxkLmlzKCc6Y2hlY2tlZCcpKSB7XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIG1hbnVhbFZhbHVlc1tuYW1lXSA9ICRmaWVsZC52YWwoKTtcbiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgICAgICAgICAgIG1hbnVhbFZhbHVlc1tuYW1lXSA9ICRmaWVsZC52YWwoKTtcbiAgICAgICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIH0pO1xuXG4gICAgICAgICAgICAgICAgLy8gTWVyZ2UgYm90aFxuICAgICAgICAgICAgICAgIGNvbnN0IG5ld0Zvcm1WYWx1ZXMgPSBPYmplY3QuYXNzaWduKHt9LCBmb21hbnRpY1ZhbHVlcywgbWFudWFsVmFsdWVzKTtcblxuICAgICAgICAgICAgICAgIGlmIChKU09OLnN0cmluZ2lmeShGb3JtLm9sZEZvcm1WYWx1ZXMpID09PSBKU09OLnN0cmluZ2lmeShuZXdGb3JtVmFsdWVzKSkge1xuICAgICAgICAgICAgICAgICAgICBGb3JtLiRzdWJtaXRCdXR0b24uYWRkQ2xhc3MoJ2Rpc2FibGVkJyk7XG4gICAgICAgICAgICAgICAgICAgIEZvcm0uJGRyb3Bkb3duU3VibWl0LmFkZENsYXNzKCdkaXNhYmxlZCcpO1xuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICAgIEZvcm0uJHN1Ym1pdEJ1dHRvbi5yZW1vdmVDbGFzcygnZGlzYWJsZWQnKTtcbiAgICAgICAgICAgICAgICAgICAgRm9ybS4kZHJvcGRvd25TdWJtaXQucmVtb3ZlQ2xhc3MoJ2Rpc2FibGVkJyk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfTtcblxuICAgICAgICAgICAgaWYgKHR5cGVvZiBGb3JtLnNhdmVJbml0aWFsVmFsdWVzID09PSAnZnVuY3Rpb24nKSB7XG4gICAgICAgICAgICAgICAgRm9ybS5zYXZlSW5pdGlhbFZhbHVlcygpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKHR5cGVvZiBGb3JtLnNldEV2ZW50cyA9PT0gJ2Z1bmN0aW9uJykge1xuICAgICAgICAgICAgICAgIEZvcm0uc2V0RXZlbnRzKCk7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ3JlYXRlIGZvcm0gZm9yIGV4aXN0aW5nIGludGVyZmFjZVxuICAgICAqIEBwYXJhbSB7T2JqZWN0fSBpZmFjZSAtIEludGVyZmFjZSBkYXRhXG4gICAgICogQHBhcmFtIHtib29sZWFufSBpc0FjdGl2ZSAtIFdoZXRoZXIgdGhpcyB0YWIgaXMgYWN0aXZlXG4gICAgICogQHBhcmFtIHtzdHJpbmd9IGRlbGV0ZUJ1dHRvbiAtIEhUTUwgZm9yIGRlbGV0ZSBidXR0b25cbiAgICAgKiBAcGFyYW0ge2Jvb2xlYW59IGlzRG9ja2VyIC0gV2hldGhlciBydW5uaW5nIGluIERvY2tlciBlbnZpcm9ubWVudFxuICAgICAqL1xuICAgIGNyZWF0ZUludGVyZmFjZUZvcm0oaWZhY2UsIGlzQWN0aXZlLCBkZWxldGVCdXR0b24sIGlzRG9ja2VyID0gZmFsc2UpIHtcbiAgICAgICAgY29uc3QgaWQgPSBpZmFjZS5pZDtcbiAgICAgICAgY29uc3QgaXNJbnRlcm5ldEludGVyZmFjZSA9IGlmYWNlLmludGVybmV0IHx8IGZhbHNlO1xuXG4gICAgICAgIC8vIEROUy9HYXRld2F5IGZpZWxkcyB2aXNpYmlsaXR5XG4gICAgICAgIGNvbnN0IGRuc0dhdGV3YXlWaXNpYmxlID0gaXNJbnRlcm5ldEludGVyZmFjZSA/ICcnIDogJ3N0eWxlPVwiZGlzcGxheTpub25lO1wiJztcblxuICAgICAgICAvLyBSZWFkb25seS9QbGFjZWhvbGRlciBsb2dpYyBmb3IgREhDUC1jb250cm9sbGVkIGZpZWxkc1xuICAgICAgICBjb25zdCBkaGNwRGlzYWJsZWQgPSBpc0RvY2tlciB8fCBpZmFjZS52bGFuaWQgPiAwO1xuICAgICAgICBjb25zdCBkaGNwQ2hlY2tlZCA9IGlzRG9ja2VyIHx8IChpZmFjZS52bGFuaWQgPiAwID8gZmFsc2UgOiBpZmFjZS5kaGNwKTtcblxuICAgICAgICAvLyBJUHY0IHBsYWNlaG9sZGVycyB3aGVuIERIQ1AgZW5hYmxlZFxuICAgICAgICBjb25zdCBob3N0bmFtZVBsYWNlaG9sZGVyID0gZGhjcENoZWNrZWQgPyBnbG9iYWxUcmFuc2xhdGUubndfUGxhY2Vob2xkZXJEaGNwSG9zdG5hbWUgOiAnbWlrb3BieCc7XG4gICAgICAgIGNvbnN0IHByaW1hcnlEbnNQbGFjZWhvbGRlciA9IGRoY3BDaGVja2VkID8gYCR7Z2xvYmFsVHJhbnNsYXRlLm53X1BsYWNlaG9sZGVyRGhjcERuc30gJHtpZmFjZS5jdXJyZW50UHJpbWFyeWRucyB8fCBpZmFjZS5wcmltYXJ5ZG5zIHx8ICc4LjguOC44J31gIDogJzguOC44LjgnO1xuICAgICAgICBjb25zdCBzZWNvbmRhcnlEbnNQbGFjZWhvbGRlciA9IGRoY3BDaGVja2VkID8gYCR7Z2xvYmFsVHJhbnNsYXRlLm53X1BsYWNlaG9sZGVyRGhjcERuc30gJHtpZmFjZS5jdXJyZW50U2Vjb25kYXJ5ZG5zIHx8IGlmYWNlLnNlY29uZGFyeWRucyB8fCAnOC44LjQuNCd9YCA6ICc4LjguNC40JztcblxuICAgICAgICAvLyBJUHY2IEROUyBwbGFjZWhvbGRlcnMgKGFsd2F5cyBlZGl0YWJsZSlcbiAgICAgICAgY29uc3QgaXB2NlByaW1hcnlEbnNQbGFjZWhvbGRlciA9IGdsb2JhbFRyYW5zbGF0ZS5ud19QbGFjZWhvbGRlcklQdjZEbnM7XG4gICAgICAgIGNvbnN0IGlwdjZTZWNvbmRhcnlEbnNQbGFjZWhvbGRlciA9IGdsb2JhbFRyYW5zbGF0ZS5ud19QbGFjZWhvbGRlcklQdjZEbnM7XG5cbiAgICAgICAgcmV0dXJuIGBcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSBib3R0b20gYXR0YWNoZWQgdGFiIHNlZ21lbnQgJHtpc0FjdGl2ZSA/ICdhY3RpdmUnIDogJyd9XCIgZGF0YS10YWI9XCIke2lkfVwiPlxuICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwiaGlkZGVuXCIgbmFtZT1cImludGVyZmFjZV8ke2lkfVwiIHZhbHVlPVwiJHtpZmFjZS5pbnRlcmZhY2V9XCIgLz5cblxuICAgICAgICAgICAgICAgIDwhLS0gQ29tbW9uIFNldHRpbmdzIFNlY3Rpb24gKG91dHNpZGUgY29sdW1ucykgLS0+XG4gICAgICAgICAgICAgICAgJHtpc0RvY2tlciA/IGBcbiAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cImhpZGRlblwiIG5hbWU9XCJuYW1lXyR7aWR9XCIgdmFsdWU9XCIke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChpZmFjZS5uYW1lKX1cIiAvPlxuICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwiaGlkZGVuXCIgbmFtZT1cImludGVybmV0X2ludGVyZmFjZVwiIHZhbHVlPVwiJHtpZH1cIiAvPlxuICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwiaGlkZGVuXCIgbmFtZT1cImRoY3BfJHtpZH1cIiB2YWx1ZT1cIm9uXCIgLz5cbiAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cImhpZGRlblwiIG5hbWU9XCJpcGFkZHJfJHtpZH1cIiB2YWx1ZT1cIiR7aWZhY2UuaXBhZGRyIHx8ICcnfVwiIC8+XG4gICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJoaWRkZW5cIiBuYW1lPVwic3VibmV0XyR7aWR9XCIgdmFsdWU9XCIke2lmYWNlLnN1Ym5ldCB8fCAnMjQnfVwiIC8+XG4gICAgICAgICAgICAgICAgYCA6IGBcbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGRcIj5cbiAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0ludGVyZmFjZU5hbWV9PC9sYWJlbD5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIG1heC13aWR0aC00MDBcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwidGV4dFwiIG5hbWU9XCJuYW1lXyR7aWR9XCIgdmFsdWU9XCIke1NlY3VyaXR5VXRpbHMuZXNjYXBlSHRtbChpZmFjZS5uYW1lKX1cIiAvPlxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cblxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZFwiPlxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgc2VnbWVudFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIHRvZ2dsZSBjaGVja2JveCBpbnRlcm5ldC1yYWRpb1wiIGlkPVwiaW50ZXJuZXQtJHtpZH0tcmFkaW9cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cInJhZGlvXCIgbmFtZT1cImludGVybmV0X2ludGVyZmFjZVwiIHZhbHVlPVwiJHtpZH1cIiAke2lzSW50ZXJuZXRJbnRlcmZhY2UgPyAnY2hlY2tlZCcgOiAnJ30gLz5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8bGFiZWw+PGkgY2xhc3M9XCJnbG9iZSBpY29uXCI+PC9pPiAke2dsb2JhbFRyYW5zbGF0ZS5ud19JbnRlcm5ldEludGVyZmFjZX08L2xhYmVsPlxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIDwvZGl2PlxuXG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkXCI+XG4gICAgICAgICAgICAgICAgICAgIDxsYWJlbD4ke2dsb2JhbFRyYW5zbGF0ZS5ud19WbGFuSUR9PC9sYWJlbD5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIG1heC13aWR0aC0xMDBcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwibnVtYmVyXCIgbmFtZT1cInZsYW5pZF8ke2lkfVwiIHZhbHVlPVwiJHtpZmFjZS52bGFuaWQgfHwgJzAnfVwiIC8+XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIGB9XG5cbiAgICAgICAgICAgICAgICA8IS0tIFR3byBDb2x1bW4gR3JpZDogSVB2NCAobGVmdCkgYW5kIElQdjYgKHJpZ2h0KSAtLT5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgdHdvIGNvbHVtbiBzdGFja2FibGUgZ3JpZFwiPlxuXG4gICAgICAgICAgICAgICAgICAgIDwhLS0gSVB2NCBDb25maWd1cmF0aW9uIENvbHVtbiAtLT5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNvbHVtblwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGg0IGNsYXNzPVwidWkgZGl2aWRpbmcgaGVhZGVyXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGkgY2xhc3M9XCJnbG9iZSBpY29uXCI+PC9pPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJjb250ZW50XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICR7Z2xvYmFsVHJhbnNsYXRlLm53X0lQdjRDb25maWd1cmF0aW9ufVxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgPC9oND5cblxuICAgICAgICAgICAgICAgICAgICAgICAgJHtpc0RvY2tlciA/ICcnIDogYFxuICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0lQdjRNb2RlfTwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIG1heC13aWR0aC00MDBcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJoaWRkZW5cIiBpZD1cImlwdjRfbW9kZV8ke2lkfVwiIG5hbWU9XCJpcHY0X21vZGVfJHtpZH1cIiB2YWx1ZT1cIiR7ZGhjcENoZWNrZWQgPyAnMScgOiAnMCd9XCIgLz5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgYH1cblxuICAgICAgICAgICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJoaWRkZW5cIiBuYW1lPVwibm90ZGhjcF8ke2lkfVwiIGlkPVwibm90LWRoY3AtJHtpZH1cIi8+XG5cbiAgICAgICAgICAgICAgICAgICAgICAgICR7aXNEb2NrZXIgPyAnJyA6IGBcbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZHNcIiBpZD1cImlwLWFkZHJlc3MtZ3JvdXAtJHtpZH1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0lQQWRkcmVzc308L2xhYmVsPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGQgbWF4LXdpZHRoLTQwMFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJ0ZXh0XCIgY2xhc3M9XCJpcGFkZHJlc3NcIiBuYW1lPVwiaXBhZGRyXyR7aWR9XCIgdmFsdWU9XCIke2lmYWNlLmlwYWRkciB8fCAnJ31cIiAvPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X05ldHdvcmtNYXNrfTwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZCBtYXgtd2lkdGgtNDAwXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cImhpZGRlblwiIGlkPVwic3VibmV0XyR7aWR9XCIgbmFtZT1cInN1Ym5ldF8ke2lkfVwiIHZhbHVlPVwiJHtpZmFjZS5zdWJuZXQgfHwgJyd9XCIgLz5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgIGB9XG5cbiAgICAgICAgICAgICAgICAgICAgICAgICR7aXNEb2NrZXIgPyAnJyA6IGBcbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJpcHY0LWdhdGV3YXktZmllbGQtJHtpZH1cIiBzdHlsZT1cImRpc3BsYXk6ICR7aXNJbnRlcm5ldEludGVyZmFjZSAmJiAhZGhjcENoZWNrZWQgPyAnYmxvY2snIDogJ25vbmUnfTtcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0dhdGV3YXl9PC9sYWJlbD5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIG1heC13aWR0aC00MDBcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwidGV4dFwiIGNsYXNzPVwiaXBhZGRyZXNzXCIgbmFtZT1cImdhdGV3YXlfJHtpZH1cIiB2YWx1ZT1cIiR7aWZhY2UuZ2F0ZXdheSB8fCAnJ31cIiBwbGFjZWhvbGRlcj1cIjE5Mi4xNjguMS4xXCIgLz5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgIGB9XG5cbiAgICAgICAgICAgICAgICAgICAgICAgIDwhLS0gSVB2NCBJbnRlcm5ldCBTZXR0aW5ncyAob25seSBpZiBJbnRlcm5ldCBpbnRlcmZhY2UpIC0tPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImlwdjQtaW50ZXJuZXQtc2V0dGluZ3MtJHtpZH1cIiAke2Ruc0dhdGV3YXlWaXNpYmxlfT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgaG9yaXpvbnRhbCBkaXZpZGVyXCI+JHtnbG9iYWxUcmFuc2xhdGUubndfSW50ZXJuZXRJUHY0fTwvZGl2PlxuXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxsYWJlbD4ke2dsb2JhbFRyYW5zbGF0ZS5ud19QcmltYXJ5RE5TfTwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZCBtYXgtd2lkdGgtNDAwXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cInRleHRcIiBjbGFzcz1cImlwYWRkcmVzc1wiIG5hbWU9XCJwcmltYXJ5ZG5zXyR7aWR9XCIgdmFsdWU9XCIke2lmYWNlLmN1cnJlbnRQcmltYXJ5ZG5zIHx8IGlmYWNlLnByaW1hcnlkbnMgfHwgJyd9XCIgcGxhY2Vob2xkZXI9XCIke3ByaW1hcnlEbnNQbGFjZWhvbGRlcn1cIiAvPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cblxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8bGFiZWw+JHtnbG9iYWxUcmFuc2xhdGUubndfU2Vjb25kYXJ5RE5TfTwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZCBtYXgtd2lkdGgtNDAwXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cInRleHRcIiBjbGFzcz1cImlwYWRkcmVzc1wiIG5hbWU9XCJzZWNvbmRhcnlkbnNfJHtpZH1cIiB2YWx1ZT1cIiR7aWZhY2UuY3VycmVudFNlY29uZGFyeWRucyB8fCBpZmFjZS5zZWNvbmRhcnlkbnMgfHwgJyd9XCIgcGxhY2Vob2xkZXI9XCIke3NlY29uZGFyeURuc1BsYWNlaG9sZGVyfVwiIC8+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSBoaWRkZW4gZGl2aWRlclwiPjwvZGl2PlxuXG4gICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZGhjcC1pbmZvLW1lc3NhZ2UtJHtpZH1cIiBzdHlsZT1cImRpc3BsYXk6ICR7ZGhjcENoZWNrZWQgJiYgIWlzRG9ja2VyID8gJ2Jsb2NrJyA6ICdub25lJ307XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIGNvbXBhY3QgaW5mbyBtZXNzYWdlXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJjb250ZW50XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiaGVhZGVyXCI+JHtnbG9iYWxUcmFuc2xhdGUubndfREhDUEluZm9IZWFkZXJ9PC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8dWwgY2xhc3M9XCJsaXN0XCIgc3R5bGU9XCJtYXJnaW4tdG9wOiAwLjVlbTtcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8bGk+JHtnbG9iYWxUcmFuc2xhdGUubndfREhDUEluZm9JUH06IDxzdHJvbmc+JHtpZmFjZS5jdXJyZW50SXBhZGRyIHx8IGlmYWNlLmlwYWRkciB8fCAnTi9BJ308L3N0cm9uZz48L2xpPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxsaT4ke2dsb2JhbFRyYW5zbGF0ZS5ud19ESENQSW5mb1N1Ym5ldH06IDxzdHJvbmc+LyR7aWZhY2UuY3VycmVudFN1Ym5ldCB8fCBpZmFjZS5zdWJuZXQgfHwgJ04vQSd9PC9zdHJvbmc+PC9saT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8bGk+JHtnbG9iYWxUcmFuc2xhdGUubndfREhDUEluZm9HYXRld2F5fTogPHN0cm9uZz4ke2lmYWNlLmN1cnJlbnRHYXRld2F5IHx8IGlmYWNlLmdhdGV3YXkgfHwgJ04vQSd9PC9zdHJvbmc+PC9saT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8bGk+JHtnbG9iYWxUcmFuc2xhdGUubndfREhDUEluZm9ETlN9OiA8c3Ryb25nPiR7aWZhY2UucHJpbWFyeWRucyB8fCAnTi9BJ30ke2lmYWNlLnNlY29uZGFyeWRucyA/ICcsICcgKyBpZmFjZS5zZWNvbmRhcnlkbnMgOiAnJ308L3N0cm9uZz48L2xpPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICR7aWZhY2UuZG9tYWluID8gYDxsaT4ke2dsb2JhbFRyYW5zbGF0ZS5ud19ESENQSW5mb0RvbWFpbn06IDxzdHJvbmc+JHtpZmFjZS5kb21haW59PC9zdHJvbmc+PC9saT5gIDogJyd9XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L3VsPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuXG4gICAgICAgICAgICAgICAgICAgICAgICAke2lzRG9ja2VyID8gYFxuICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImRvY2tlci1pbmZvLW1lc3NhZ2UtJHtpZH1cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgY29tcGFjdCBpbmZvIG1lc3NhZ2VcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImNvbnRlbnRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJoZWFkZXJcIj4ke2dsb2JhbFRyYW5zbGF0ZS5ud19Eb2NrZXJJUHY0SW5mbyB8fCAnQ3VycmVudCBJUHY0IENvbmZpZ3VyYXRpb24nfTwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPHVsIGNsYXNzPVwibGlzdFwiIHN0eWxlPVwibWFyZ2luLXRvcDogMC41ZW07XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGxpPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0RIQ1BJbmZvSVB9OiA8c3Ryb25nPiR7aWZhY2UuY3VycmVudElwYWRkciB8fCBpZmFjZS5pcGFkZHIgfHwgJ04vQSd9PC9zdHJvbmc+PC9saT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8bGk+JHtnbG9iYWxUcmFuc2xhdGUubndfREhDUEluZm9TdWJuZXR9OiA8c3Ryb25nPi8ke2lmYWNlLmN1cnJlbnRTdWJuZXQgfHwgaWZhY2Uuc3VibmV0IHx8ICdOL0EnfTwvc3Ryb25nPjwvbGk+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGxpPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0RIQ1BJbmZvR2F0ZXdheX06IDxzdHJvbmc+JHtpZmFjZS5jdXJyZW50R2F0ZXdheSB8fCBpZmFjZS5nYXRld2F5IHx8ICdOL0EnfTwvc3Ryb25nPjwvbGk+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L3VsPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPHAgc3R5bGU9XCJtYXJnaW4tdG9wOiAwLjVlbTtcIj48aSBjbGFzcz1cImluZm8gY2lyY2xlIGljb25cIj48L2k+JHtnbG9iYWxUcmFuc2xhdGUubndfRG9ja2VySVB2NEluZm9Ob3RlIHx8ICdOZXR3b3JrIHNldHRpbmdzIGFyZSBtYW5hZ2VkIGJ5IERvY2tlciBydW50aW1lLiBPbmx5IEROUyBzZXJ2ZXJzIGNhbiBiZSBjb25maWd1cmVkLid9PC9wPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgYCA6ICcnfVxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cblxuICAgICAgICAgICAgICAgICAgICA8IS0tIElQdjYgQ29uZmlndXJhdGlvbiBDb2x1bW4gLS0+XG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJjb2x1bW5cIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxoNCBjbGFzcz1cInVpIGRpdmlkaW5nIGhlYWRlclwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxpIGNsYXNzPVwid29ybGQgaWNvblwiPjwvaT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY29udGVudFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAke2dsb2JhbFRyYW5zbGF0ZS5ud19JUHY2Q29uZmlndXJhdGlvbn1cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDwvaDQ+XG5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxsYWJlbD4ke2dsb2JhbFRyYW5zbGF0ZS5ud19JUHY2TW9kZX08L2xhYmVsPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZCBtYXgtd2lkdGgtNDAwXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwiaGlkZGVuXCIgaWQ9XCJpcHY2X21vZGVfJHtpZH1cIiBuYW1lPVwiaXB2Nl9tb2RlXyR7aWR9XCIgdmFsdWU9XCIke2lmYWNlLmlwdjZfbW9kZSB8fCAnMCd9XCIgLz5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuXG4gICAgICAgICAgICAgICAgICAgICAgICA8IS0tIEhpZGRlbiBmaWVsZCB0byBzdG9yZSBjdXJyZW50IGF1dG8tY29uZmlndXJlZCBJUHY2IGFkZHJlc3MgLS0+XG4gICAgICAgICAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cImhpZGRlblwiIGlkPVwiY3VycmVudC1pcHY2YWRkci0ke2lkfVwiIHZhbHVlPVwiJHtpZmFjZS5jdXJyZW50SXB2NmFkZHIgfHwgJyd9XCIgLz5cblxuICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImlwdjYtbWFudWFsLWZpZWxkcy0ke2lkfVwiIHN0eWxlPVwiZGlzcGxheTogbm9uZTtcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGRcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0lQdjZBZGRyZXNzfTwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZCBtYXgtd2lkdGgtNjAwXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cInRleHRcIiBjbGFzcz1cImlwdjZhZGRyZXNzXCIgbmFtZT1cImlwdjZhZGRyXyR7aWR9XCIgdmFsdWU9XCIke2lmYWNlLmlwdjZhZGRyIHx8ICcnfVwiIHBsYWNlaG9sZGVyPVwiZmQwMDo6MVwiIC8+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8bGFiZWw+JHtnbG9iYWxUcmFuc2xhdGUubndfSVB2NlN1Ym5ldH08L2xhYmVsPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGQgbWF4LXdpZHRoLTQwMFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJoaWRkZW5cIiBpZD1cImlwdjZfc3VibmV0XyR7aWR9XCIgbmFtZT1cImlwdjZfc3VibmV0XyR7aWR9XCIgdmFsdWU9XCIke2lmYWNlLmlwdjZfc3VibmV0IHx8ICc2NCd9XCIgLz5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkXCIgJHtkbnNHYXRld2F5VmlzaWJsZX0+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxsYWJlbD4ke2dsb2JhbFRyYW5zbGF0ZS5ud19JUHY2R2F0ZXdheX08L2xhYmVsPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGQgbWF4LXdpZHRoLTYwMFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJ0ZXh0XCIgY2xhc3M9XCJpcHY2YWRkcmVzc1wiIG5hbWU9XCJpcHY2X2dhdGV3YXlfJHtpZH1cIiB2YWx1ZT1cIiR7aWZhY2UuaXB2Nl9nYXRld2F5IHx8ICcnfVwiIHBsYWNlaG9sZGVyPVwiZmU4MDo6MVwiIC8+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG5cbiAgICAgICAgICAgICAgICAgICAgICAgIDwhLS0gSVB2NiBJbnRlcm5ldCBTZXR0aW5ncyAob25seSBpZiBJbnRlcm5ldCBpbnRlcmZhY2UpIC0tPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImlwdjYtaW50ZXJuZXQtc2V0dGluZ3MtJHtpZH1cIiAke2Ruc0dhdGV3YXlWaXNpYmxlfT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgaG9yaXpvbnRhbCBkaXZpZGVyXCI+JHtnbG9iYWxUcmFuc2xhdGUubndfSW50ZXJuZXRJUHY2fTwvZGl2PlxuXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIGlwdjYtcHJpbWFyeWRucy1maWVsZC0ke2lkfVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8bGFiZWw+JHtnbG9iYWxUcmFuc2xhdGUubndfSVB2NlByaW1hcnlETlN9PC9sYWJlbD5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIG1heC13aWR0aC00MDBcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwidGV4dFwiIGNsYXNzPVwiaXB2NmFkZHJlc3NcIiBuYW1lPVwicHJpbWFyeWRuczZfJHtpZH1cIiB2YWx1ZT1cIiR7aWZhY2UuY3VycmVudFByaW1hcnlkbnM2IHx8IGlmYWNlLnByaW1hcnlkbnM2IHx8ICcnfVwiIHBsYWNlaG9sZGVyPVwiJHtpcHY2UHJpbWFyeURuc1BsYWNlaG9sZGVyfVwiIC8+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuXG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIGlwdjYtc2Vjb25kYXJ5ZG5zLWZpZWxkLSR7aWR9XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxsYWJlbD4ke2dsb2JhbFRyYW5zbGF0ZS5ud19JUHY2U2Vjb25kYXJ5RE5TfTwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZCBtYXgtd2lkdGgtNDAwXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cInRleHRcIiBjbGFzcz1cImlwdjZhZGRyZXNzXCIgbmFtZT1cInNlY29uZGFyeWRuczZfJHtpZH1cIiB2YWx1ZT1cIiR7aWZhY2UuY3VycmVudFNlY29uZGFyeWRuczYgfHwgaWZhY2Uuc2Vjb25kYXJ5ZG5zNiB8fCAnJ31cIiBwbGFjZWhvbGRlcj1cIiR7aXB2NlNlY29uZGFyeURuc1BsYWNlaG9sZGVyfVwiIC8+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSBoaWRkZW4gZGl2aWRlclwiPjwvZGl2PlxuXG4gICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiaXB2Ni1hdXRvLWluZm8tbWVzc2FnZS0ke2lkfVwiIHN0eWxlPVwiZGlzcGxheTogJHtpZmFjZS5pcHY2X21vZGUgPT09ICcxJyA/ICdibG9jaycgOiAnbm9uZSd9O1wiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSBjb21wYWN0IGluZm8gbWVzc2FnZVwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiY29udGVudFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImhlYWRlclwiPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0lQdjZBdXRvSW5mb0hlYWRlcn08L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDx1bCBjbGFzcz1cImxpc3RcIiBzdHlsZT1cIm1hcmdpbi10b3A6IDAuNWVtO1wiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxsaT4ke2dsb2JhbFRyYW5zbGF0ZS5ud19JUHY2QXV0b0luZm9BZGRyZXNzfTogPHN0cm9uZz4ke2lmYWNlLmN1cnJlbnRJcHY2YWRkciB8fCBpZmFjZS5pcHY2YWRkciB8fCAnQXV0b2NvbmZpZ3VyZWQnfTwvc3Ryb25nPjwvbGk+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgPGxpPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0lQdjZBdXRvSW5mb1ByZWZpeH06IDxzdHJvbmc+LyR7aWZhY2UuY3VycmVudElwdjZfc3VibmV0IHx8IGlmYWNlLmlwdjZfc3VibmV0IHx8ICc2NCd9PC9zdHJvbmc+PC9saT5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAkeyhpZmFjZS5jdXJyZW50SXB2Nl9nYXRld2F5IHx8IGlmYWNlLmlwdjZfZ2F0ZXdheSkgPyBgPGxpPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0lQdjZBdXRvSW5mb0dhdGV3YXl9OiA8c3Ryb25nPiR7aWZhY2UuY3VycmVudElwdjZfZ2F0ZXdheSB8fCBpZmFjZS5pcHY2X2dhdGV3YXl9PC9zdHJvbmc+PC9saT5gIDogJyd9XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L3VsPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cblxuICAgICAgICAgICAgICAgICR7ZGVsZXRlQnV0dG9ufVxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgIGA7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENyZWF0ZSBmb3JtIGZvciBuZXcgVkxBTiB0ZW1wbGF0ZVxuICAgICAqL1xuICAgIGNyZWF0ZVRlbXBsYXRlRm9ybSh0ZW1wbGF0ZSwgaW50ZXJmYWNlcykge1xuICAgICAgICBjb25zdCBpZCA9IDA7XG5cbiAgICAgICAgcmV0dXJuIGBcbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1aSBib3R0b20gYXR0YWNoZWQgdGFiIHNlZ21lbnRcIiBkYXRhLXRhYj1cIiR7aWR9XCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkXCI+XG4gICAgICAgICAgICAgICAgICAgIDxsYWJlbD4ke2dsb2JhbFRyYW5zbGF0ZS5ud19TZWxlY3RJbnRlcmZhY2V9PC9sYWJlbD5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIG1heC13aWR0aC00MDBcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwiaGlkZGVuXCIgbmFtZT1cImludGVyZmFjZV8ke2lkfVwiIGlkPVwiaW50ZXJmYWNlXyR7aWR9XCIgLz5cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGRcIj5cbiAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0ludGVyZmFjZU5hbWV9PC9sYWJlbD5cbiAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIG1heC13aWR0aC00MDBcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwidGV4dFwiIG5hbWU9XCJuYW1lXyR7aWR9XCIgaWQ9XCJuYW1lXyR7aWR9XCIgdmFsdWU9XCJcIiAvPlxuICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cblxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZFwiPlxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidWkgc2VnbWVudFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInVpIHRvZ2dsZSBjaGVja2JveCBkaGNwLWNoZWNrYm94XCIgaWQ9XCJkaGNwLSR7aWR9LWNoZWNrYm94XCI+XG4gICAgICAgICAgICAgICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJjaGVja2JveFwiIG5hbWU9XCJkaGNwXyR7aWR9XCIgY2hlY2tlZCAvPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxsYWJlbD4ke2dsb2JhbFRyYW5zbGF0ZS5ud19Vc2VESENQfTwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGRcIj5cbiAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0lQdjRNb2RlfTwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZCBtYXgtd2lkdGgtNDAwXCI+XG4gICAgICAgICAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cImhpZGRlblwiIGlkPVwiaXB2NF9tb2RlXyR7aWR9XCIgbmFtZT1cImlwdjRfbW9kZV8ke2lkfVwiIHZhbHVlPVwiMVwiIC8+XG4gICAgICAgICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICAgIDwvZGl2PlxuXG4gICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJoaWRkZW5cIiBuYW1lPVwibm90ZGhjcF8ke2lkfVwiIGlkPVwibm90LWRoY3AtJHtpZH1cIi8+XG5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGRzXCIgaWQ9XCJpcC1hZGRyZXNzLWdyb3VwLSR7aWR9XCI+XG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X0lQQWRkcmVzc308L2xhYmVsPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImZpZWxkIG1heC13aWR0aC00MDBcIj5cbiAgICAgICAgICAgICAgICAgICAgICAgICAgICA8aW5wdXQgdHlwZT1cInRleHRcIiBjbGFzcz1cImlwYWRkcmVzc1wiIG5hbWU9XCJpcGFkZHJfJHtpZH1cIiB2YWx1ZT1cIlwiIC8+XG4gICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJmaWVsZFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X05ldHdvcmtNYXNrfTwvbGFiZWw+XG4gICAgICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGQgbWF4LXdpZHRoLTQwMFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgICAgIDxpbnB1dCB0eXBlPVwiaGlkZGVuXCIgaWQ9XCJzdWJuZXRfJHtpZH1cIiBuYW1lPVwic3VibmV0XyR7aWR9XCIgdmFsdWU9XCIyNFwiIC8+XG4gICAgICAgICAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGRcIj5cbiAgICAgICAgICAgICAgICAgICAgPGxhYmVsPiR7Z2xvYmFsVHJhbnNsYXRlLm53X1ZsYW5JRH08L2xhYmVsPlxuICAgICAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZmllbGQgbWF4LXdpZHRoLTEwMFwiPlxuICAgICAgICAgICAgICAgICAgICAgICAgPGlucHV0IHR5cGU9XCJudW1iZXJcIiBuYW1lPVwidmxhbmlkXyR7aWR9XCIgdmFsdWU9XCI0MDk1XCIgLz5cbiAgICAgICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgYDtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogR2V0IElQdjYgc3VibmV0IHByZWZpeCBvcHRpb25zIGFycmF5IGZvciBEeW5hbWljRHJvcGRvd25CdWlsZGVyXG4gICAgICogQHJldHVybnMge0FycmF5fSBBcnJheSBvZiBJUHY2IHN1Ym5ldCBwcmVmaXggb3B0aW9ucyAoLzEgdG8gLzEyOClcbiAgICAgKi9cbiAgICBnZXRJcHY2U3VibmV0T3B0aW9uc0FycmF5KCkge1xuICAgICAgICBjb25zdCBvcHRpb25zID0gW107XG4gICAgICAgIC8vIEdlbmVyYXRlIC8xIHRvIC8xMjggKGNvbW1vbjogLzY0LCAvNDgsIC81NiwgLzEyOClcbiAgICAgICAgZm9yIChsZXQgaSA9IDEyODsgaSA+PSAxOyBpLS0pIHtcbiAgICAgICAgICAgIGxldCBkZXNjcmlwdGlvbiA9IGAvJHtpfWA7XG4gICAgICAgICAgICAvLyBBZGQgZGVzY3JpcHRpb25zIGZvciBjb21tb24gcHJlZml4ZXNcbiAgICAgICAgICAgIGlmIChpID09PSAxMjgpIGRlc2NyaXB0aW9uICs9ICcgKFNpbmdsZSBob3N0KSc7XG4gICAgICAgICAgICBlbHNlIGlmIChpID09PSA2NCkgZGVzY3JpcHRpb24gKz0gJyAoU3RhbmRhcmQgc3VibmV0KSc7XG4gICAgICAgICAgICBlbHNlIGlmIChpID09PSA1NikgZGVzY3JpcHRpb24gKz0gJyAoU21hbGwgbmV0d29yayknO1xuICAgICAgICAgICAgZWxzZSBpZiAoaSA9PT0gNDgpIGRlc2NyaXB0aW9uICs9ICcgKExhcmdlIG5ldHdvcmspJztcbiAgICAgICAgICAgIGVsc2UgaWYgKGkgPT09IDMyKSBkZXNjcmlwdGlvbiArPSAnIChJU1AgYXNzaWdubWVudCknO1xuXG4gICAgICAgICAgICBvcHRpb25zLnB1c2goe1xuICAgICAgICAgICAgICAgIHZhbHVlOiBpLnRvU3RyaW5nKCksXG4gICAgICAgICAgICAgICAgdGV4dDogZGVzY3JpcHRpb25cbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybiBvcHRpb25zO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBHZXQgc3VibmV0IG1hc2sgb3B0aW9ucyBhcnJheSBmb3IgRHluYW1pY0Ryb3Bkb3duQnVpbGRlclxuICAgICAqIEByZXR1cm5zIHtBcnJheX0gQXJyYXkgb2Ygc3VibmV0IG1hc2sgb3B0aW9uc1xuICAgICAqL1xuICAgIGdldFN1Ym5ldE9wdGlvbnNBcnJheSgpIHtcbiAgICAgICAgLy8gTmV0d29yayBtYXNrcyBmcm9tIENpZHI6OmdldE5ldE1hc2tzKCkgKGtyc29ydCBTT1JUX05VTUVSSUMpXG4gICAgICAgIHJldHVybiBbXG4gICAgICAgICAgICB7dmFsdWU6ICczMicsIHRleHQ6ICczMiAtIDI1NS4yNTUuMjU1LjI1NSd9LFxuICAgICAgICAgICAge3ZhbHVlOiAnMzEnLCB0ZXh0OiAnMzEgLSAyNTUuMjU1LjI1NS4yNTQnfSxcbiAgICAgICAgICAgIHt2YWx1ZTogJzMwJywgdGV4dDogJzMwIC0gMjU1LjI1NS4yNTUuMjUyJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcyOScsIHRleHQ6ICcyOSAtIDI1NS4yNTUuMjU1LjI0OCd9LFxuICAgICAgICAgICAge3ZhbHVlOiAnMjgnLCB0ZXh0OiAnMjggLSAyNTUuMjU1LjI1NS4yNDAnfSxcbiAgICAgICAgICAgIHt2YWx1ZTogJzI3JywgdGV4dDogJzI3IC0gMjU1LjI1NS4yNTUuMjI0J30sXG4gICAgICAgICAgICB7dmFsdWU6ICcyNicsIHRleHQ6ICcyNiAtIDI1NS4yNTUuMjU1LjE5Mid9LFxuICAgICAgICAgICAge3ZhbHVlOiAnMjUnLCB0ZXh0OiAnMjUgLSAyNTUuMjU1LjI1NS4xMjgnfSxcbiAgICAgICAgICAgIHt2YWx1ZTogJzI0JywgdGV4dDogJzI0IC0gMjU1LjI1NS4yNTUuMCd9LFxuICAgICAgICAgICAge3ZhbHVlOiAnMjMnLCB0ZXh0OiAnMjMgLSAyNTUuMjU1LjI1NC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcyMicsIHRleHQ6ICcyMiAtIDI1NS4yNTUuMjUyLjAnfSxcbiAgICAgICAgICAgIHt2YWx1ZTogJzIxJywgdGV4dDogJzIxIC0gMjU1LjI1NS4yNDguMCd9LFxuICAgICAgICAgICAge3ZhbHVlOiAnMjAnLCB0ZXh0OiAnMjAgLSAyNTUuMjU1LjI0MC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcxOScsIHRleHQ6ICcxOSAtIDI1NS4yNTUuMjI0LjAnfSxcbiAgICAgICAgICAgIHt2YWx1ZTogJzE4JywgdGV4dDogJzE4IC0gMjU1LjI1NS4xOTIuMCd9LFxuICAgICAgICAgICAge3ZhbHVlOiAnMTcnLCB0ZXh0OiAnMTcgLSAyNTUuMjU1LjEyOC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcxNicsIHRleHQ6ICcxNiAtIDI1NS4yNTUuMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcxNScsIHRleHQ6ICcxNSAtIDI1NS4yNTQuMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcxNCcsIHRleHQ6ICcxNCAtIDI1NS4yNTIuMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcxMycsIHRleHQ6ICcxMyAtIDI1NS4yNDguMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcxMicsIHRleHQ6ICcxMiAtIDI1NS4yNDAuMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcxMScsIHRleHQ6ICcxMSAtIDI1NS4yMjQuMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcxMCcsIHRleHQ6ICcxMCAtIDI1NS4xOTIuMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICc5JywgdGV4dDogJzkgLSAyNTUuMTI4LjAuMCd9LFxuICAgICAgICAgICAge3ZhbHVlOiAnOCcsIHRleHQ6ICc4IC0gMjU1LjAuMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICc3JywgdGV4dDogJzcgLSAyNTQuMC4wLjAnfSxcbiAgICAgICAgICAgIHt2YWx1ZTogJzYnLCB0ZXh0OiAnNiAtIDI1Mi4wLjAuMCd9LFxuICAgICAgICAgICAge3ZhbHVlOiAnNScsIHRleHQ6ICc1IC0gMjQ4LjAuMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICc0JywgdGV4dDogJzQgLSAyNDAuMC4wLjAnfSxcbiAgICAgICAgICAgIHt2YWx1ZTogJzMnLCB0ZXh0OiAnMyAtIDIyNC4wLjAuMCd9LFxuICAgICAgICAgICAge3ZhbHVlOiAnMicsIHRleHQ6ICcyIC0gMTkyLjAuMC4wJ30sXG4gICAgICAgICAgICB7dmFsdWU6ICcxJywgdGV4dDogJzEgLSAxMjguMC4wLjAnfSxcbiAgICAgICAgICAgIHt2YWx1ZTogJzAnLCB0ZXh0OiAnMCAtIDAuMC4wLjAnfSxcbiAgICAgICAgXTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogUG9wdWxhdGUgZm9ybSB3aXRoIGNvbmZpZ3VyYXRpb24gZGF0YVxuICAgICAqL1xuICAgIHBvcHVsYXRlRm9ybShkYXRhKSB7XG4gICAgICAgIC8vIFdIWTogQm90aCBEb2NrZXIgYW5kIG5vbi1Eb2NrZXIgbm93IHVzZSBpbnRlcmZhY2UgdGFic1xuICAgICAgICAvLyBEb2NrZXIgaGFzIHJlc3RyaWN0aW9uczogREhDUCBsb2NrZWQsIElQL3N1Ym5ldC9WTEFOIHJlYWRvbmx5LCBETlMgZWRpdGFibGVcbiAgICAgICAgbmV0d29ya3MuY3JlYXRlSW50ZXJmYWNlVGFicyhkYXRhLCBkYXRhLmlzRG9ja2VyIHx8IGZhbHNlKTtcblxuICAgICAgICAvLyBQb3B1bGF0ZSBnbG9iYWwgaG9zdG5hbWUgZnJvbSBmaXJzdCBpbnRlcmZhY2UgKHNpbmdsZSB2YWx1ZSBmb3IgYWxsIGludGVyZmFjZXMpXG4gICAgICAgIGlmIChkYXRhLmludGVyZmFjZXMgJiYgZGF0YS5pbnRlcmZhY2VzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIGNvbnN0IGZpcnN0SW50ZXJmYWNlID0gZGF0YS5pbnRlcmZhY2VzWzBdO1xuICAgICAgICAgICAgY29uc3QgaG9zdG5hbWUgPSBmaXJzdEludGVyZmFjZS5jdXJyZW50SG9zdG5hbWUgfHwgZmlyc3RJbnRlcmZhY2UuaG9zdG5hbWUgfHwgJyc7XG4gICAgICAgICAgICAkKCcjZ2xvYmFsLWhvc3RuYW1lJykudmFsKGhvc3RuYW1lKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFNldCBOQVQgc2V0dGluZ3NcbiAgICAgICAgaWYgKGRhdGEubmF0KSB7XG4gICAgICAgICAgICAvLyBCb29sZWFuIHZhbHVlcyBmcm9tIEFQSVxuICAgICAgICAgICAgaWYgKGRhdGEubmF0LnVzZW5hdCkge1xuICAgICAgICAgICAgICAgICQoJyN1c2VuYXQtY2hlY2tib3gnKS5jaGVja2JveCgnY2hlY2snKTtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgJCgnI3VzZW5hdC1jaGVja2JveCcpLmNoZWNrYm94KCd1bmNoZWNrJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBuZXR3b3Jrcy4kZm9ybU9iai5mb3JtKCdzZXQgdmFsdWUnLCAnZXh0aXBhZGRyJywgZGF0YS5uYXQuZXh0aXBhZGRyIHx8ICcnKTtcbiAgICAgICAgICAgIG5ldHdvcmtzLiRmb3JtT2JqLmZvcm0oJ3NldCB2YWx1ZScsICdleHRob3N0bmFtZScsIGRhdGEubmF0LmV4dGhvc3RuYW1lIHx8ICcnKTtcblxuICAgICAgICAgICAgLy8gYXV0b1VwZGF0ZUV4dGVybmFsSXAgYm9vbGVhbiAoZmllbGQgbmFtZSBmcm9tIHRoZSBmb3JtKVxuICAgICAgICAgICAgY29uc3QgJGF1dG9VcGRhdGVDaGVja2JveCA9IG5ldHdvcmtzLiRmb3JtT2JqLmZpbmQoJ2lucHV0W25hbWU9XCJhdXRvVXBkYXRlRXh0ZXJuYWxJcFwiXScpLnBhcmVudCgnLmNoZWNrYm94Jyk7XG4gICAgICAgICAgICBpZiAoJGF1dG9VcGRhdGVDaGVja2JveC5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICAgICAgaWYgKGRhdGEubmF0LkFVVE9fVVBEQVRFX0VYVEVSTkFMX0lQIHx8IGRhdGEubmF0LmF1dG9VcGRhdGVFeHRlcm5hbElwKSB7XG4gICAgICAgICAgICAgICAgICAgICRhdXRvVXBkYXRlQ2hlY2tib3guY2hlY2tib3goJ2NoZWNrJyk7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgICAgJGF1dG9VcGRhdGVDaGVja2JveC5jaGVja2JveCgndW5jaGVjaycpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFNldCBwb3J0IHNldHRpbmdzXG4gICAgICAgIGlmIChkYXRhLnBvcnRzKSB7XG4gICAgICAgICAgICAvLyBXSFk6IE5vIG1hcHBpbmcgbmVlZGVkIC0gQVBJIHJldHVybnMga2V5cyBtYXRjaGluZyBmb3JtIGZpZWxkIG5hbWVzXG4gICAgICAgICAgICAvLyAoZS5nLiwgJ2V4dGVybmFsU0lQUG9ydCcgZnJvbSBQYnhTZXR0aW5nczo6RVhURVJOQUxfU0lQX1BPUlQgY29uc3RhbnQpXG4gICAgICAgICAgICBPYmplY3Qua2V5cyhkYXRhLnBvcnRzKS5mb3JFYWNoKGtleSA9PiB7XG4gICAgICAgICAgICAgICAgY29uc3QgdmFsdWUgPSBkYXRhLnBvcnRzW2tleV07XG4gICAgICAgICAgICAgICAgbmV0d29ya3MuJGZvcm1PYmouZm9ybSgnc2V0IHZhbHVlJywga2V5LCB2YWx1ZSk7XG4gICAgICAgICAgICB9KTtcblxuICAgICAgICAgICAgLy8gVXBkYXRlIHRoZSBOQVQgaGVscCB0ZXh0IGFuZCBsYWJlbHMgd2l0aCBhY3R1YWwgcG9ydCB2YWx1ZXNcbiAgICAgICAgICAgIG5ldHdvcmtzLnVwZGF0ZU5BVEhlbHBUZXh0KGRhdGEucG9ydHMpO1xuICAgICAgICAgICAgbmV0d29ya3MudXBkYXRlUG9ydExhYmVscyhkYXRhLnBvcnRzKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFNldCBhZGRpdGlvbmFsIHNldHRpbmdzXG4gICAgICAgIGlmIChkYXRhLnNldHRpbmdzKSB7XG4gICAgICAgICAgICBPYmplY3Qua2V5cyhkYXRhLnNldHRpbmdzKS5mb3JFYWNoKGtleSA9PiB7XG4gICAgICAgICAgICAgICAgbmV0d29ya3MuJGZvcm1PYmouZm9ybSgnc2V0IHZhbHVlJywga2V5LCBkYXRhLnNldHRpbmdzW2tleV0pO1xuICAgICAgICAgICAgfSk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBTdG9yZSBhdmFpbGFibGUgaW50ZXJmYWNlcyBmb3Igc3RhdGljIHJvdXRlcyBGSVJTVCAoYmVmb3JlIGxvYWRpbmcgcm91dGVzKVxuICAgICAgICBpZiAoZGF0YS5hdmFpbGFibGVJbnRlcmZhY2VzKSB7XG4gICAgICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLmF2YWlsYWJsZUludGVyZmFjZXMgPSBkYXRhLmF2YWlsYWJsZUludGVyZmFjZXM7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBMb2FkIHN0YXRpYyByb3V0ZXMgQUZURVIgYXZhaWxhYmxlSW50ZXJmYWNlcyBhcmUgc2V0XG4gICAgICAgIGlmIChkYXRhLnN0YXRpY1JvdXRlcykge1xuICAgICAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci5sb2FkUm91dGVzKGRhdGEuc3RhdGljUm91dGVzKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIFJlLWluaXRpYWxpemUgZGlydHkgY2hlY2tpbmcgYWZ0ZXIgcG9wdWxhdGlvbiBpcyBjb21wbGV0ZVxuICAgICAgICAvLyBUaGlzIGVuc3VyZXMgdGhlIGJ1dHRvbiBpcyBkaXNhYmxlZCBhbmQgYWxsIGR5bmFtaWNhbGx5IGNyZWF0ZWQgZmllbGRzIGFyZSB0cmFja2VkXG4gICAgICAgIGlmIChGb3JtLmVuYWJsZURpcnJpdHkpIHtcbiAgICAgICAgICAgIEZvcm0uaW5pdGlhbGl6ZURpcnJpdHkoKTtcbiAgICAgICAgfVxuICAgIH0sXG59O1xuXG4vKipcbiAqIEN1c3RvbSBmb3JtIHZhbGlkYXRpb24gcnVsZSBmb3IgY2hlY2tpbmcgaWYgdGhlIHZhbHVlIGlzIGEgdmFsaWQgSVAgYWRkcmVzcy5cbiAqIEBwYXJhbSB7c3RyaW5nfSB2YWx1ZSAtIFRoZSB2YWx1ZSB0byB2YWxpZGF0ZSBhcyBhbiBJUCBhZGRyZXNzLlxuICogQHJldHVybnMge2Jvb2xlYW59IC0gVHJ1ZSBpZiB0aGUgdmFsdWUgaXMgYSB2YWxpZCBJUCBhZGRyZXNzLCBmYWxzZSBvdGhlcndpc2UuXG4gKi9cbiQuZm4uZm9ybS5zZXR0aW5ncy5ydWxlcy5pcGFkZHIgPSAodmFsdWUpID0+IHtcbiAgICBsZXQgcmVzdWx0ID0gdHJ1ZTtcbiAgICBjb25zdCBmID0gdmFsdWUubWF0Y2goL14oXFxkezEsM30pXFwuKFxcZHsxLDN9KVxcLihcXGR7MSwzfSlcXC4oXFxkezEsM30pJC8pO1xuICAgIGlmIChmID09IG51bGwpIHtcbiAgICAgICAgcmVzdWx0ID0gZmFsc2U7XG4gICAgfSBlbHNlIHtcbiAgICAgICAgZm9yIChsZXQgaSA9IDE7IGkgPCA1OyBpICs9IDEpIHtcbiAgICAgICAgICAgIGNvbnN0IGEgPSBmW2ldO1xuICAgICAgICAgICAgaWYgKGEgPiAyNTUpIHtcbiAgICAgICAgICAgICAgICByZXN1bHQgPSBmYWxzZTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBpZiAoZls1XSA+IDMyKSB7XG4gICAgICAgICAgICByZXN1bHQgPSBmYWxzZTtcbiAgICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gcmVzdWx0O1xufTtcblxuLyoqXG4gKiBDdXN0b20gZm9ybSB2YWxpZGF0aW9uIHJ1bGUgZm9yIGNoZWNraW5nIGlmIHRoZSB2YWx1ZSBpcyBhIHZhbGlkIElQdjYgYWRkcmVzcy5cbiAqIEBwYXJhbSB7c3RyaW5nfSB2YWx1ZSAtIFRoZSB2YWx1ZSB0byB2YWxpZGF0ZSBhcyBhbiBJUHY2IGFkZHJlc3MuXG4gKiBAcmV0dXJucyB7Ym9vbGVhbn0gLSBUcnVlIGlmIHRoZSB2YWx1ZSBpcyBhIHZhbGlkIElQdjYgYWRkcmVzcywgZmFsc2Ugb3RoZXJ3aXNlLlxuICovXG4kLmZuLmZvcm0uc2V0dGluZ3MucnVsZXMuaXB2NmFkZHIgPSAodmFsdWUpID0+IHtcbiAgICAvLyBJUHY2IHJlZ2V4IHBhdHRlcm5cbiAgICAvLyBTdXBwb3J0cyBmdWxsIGZvcm0sIGNvbXByZXNzZWQgZm9ybSAoOjopLCBJUHY0LW1hcHBlZCAoOjpmZmZmOjE5Mi4wLjIuMSksIGxpbmstbG9jYWwgKGZlODA6OjElZXRoMClcbiAgICBjb25zdCBpcHY2UGF0dGVybiA9IC9eKChbMC05YS1mQS1GXXsxLDR9Oil7N31bMC05YS1mQS1GXXsxLDR9fChbMC05YS1mQS1GXXsxLDR9Oil7MSw3fTp8KFswLTlhLWZBLUZdezEsNH06KXsxLDZ9OlswLTlhLWZBLUZdezEsNH18KFswLTlhLWZBLUZdezEsNH06KXsxLDV9KDpbMC05YS1mQS1GXXsxLDR9KXsxLDJ9fChbMC05YS1mQS1GXXsxLDR9Oil7MSw0fSg6WzAtOWEtZkEtRl17MSw0fSl7MSwzfXwoWzAtOWEtZkEtRl17MSw0fTopezEsM30oOlswLTlhLWZBLUZdezEsNH0pezEsNH18KFswLTlhLWZBLUZdezEsNH06KXsxLDJ9KDpbMC05YS1mQS1GXXsxLDR9KXsxLDV9fFswLTlhLWZBLUZdezEsNH06KCg6WzAtOWEtZkEtRl17MSw0fSl7MSw2fSl8OigoOlswLTlhLWZBLUZdezEsNH0pezEsN318Oil8ZmU4MDooOlswLTlhLWZBLUZdezAsNH0pezAsNH0lWzAtOWEtekEtWl17MSx9fDo6KGZmZmYoOjB7MSw0fSl7MCwxfTopezAsMX0oKDI1WzAtNV18KDJbMC00XXwxezAsMX1bMC05XSl7MCwxfVswLTldKVxcLil7M30oMjVbMC01XXwoMlswLTRdfDF7MCwxfVswLTldKXswLDF9WzAtOV0pfChbMC05YS1mQS1GXXsxLDR9Oil7MSw0fTooKDI1WzAtNV18KDJbMC00XXwxezAsMX1bMC05XSl7MCwxfVswLTldKVxcLil7M30oMjVbMC01XXwoMlswLTRdfDF7MCwxfVswLTldKXswLDF9WzAtOV0pKSQvO1xuICAgIHJldHVybiBpcHY2UGF0dGVybi50ZXN0KHZhbHVlKTtcbn07XG5cbi8qKlxuICogQ3VzdG9tIGZvcm0gdmFsaWRhdGlvbiBydWxlIGZvciBjaGVja2luZyBpZiB0aGUgdmFsdWUgaXMgYSB2YWxpZCBJUCBhZGRyZXNzIChJUHY0IG9yIElQdjYpLlxuICogQHBhcmFtIHtzdHJpbmd9IHZhbHVlIC0gVGhlIHZhbHVlIHRvIHZhbGlkYXRlIGFzIGFuIElQIGFkZHJlc3MuXG4gKiBAcmV0dXJucyB7Ym9vbGVhbn0gLSBUcnVlIGlmIHRoZSB2YWx1ZSBpcyBhIHZhbGlkIElQdjQgb3IgSVB2NiBhZGRyZXNzLCBmYWxzZSBvdGhlcndpc2UuXG4gKi9cbiQuZm4uZm9ybS5zZXR0aW5ncy5ydWxlcy5pcGFkZHJlc3MgPSAodmFsdWUpID0+IHtcbiAgICByZXR1cm4gJC5mbi5mb3JtLnNldHRpbmdzLnJ1bGVzLmlwYWRkcih2YWx1ZSkgfHwgJC5mbi5mb3JtLnNldHRpbmdzLnJ1bGVzLmlwdjZhZGRyKHZhbHVlKTtcbn07XG5cbi8qKlxuICogQ3VzdG9tIGZvcm0gdmFsaWRhdGlvbiBydWxlIGZvciBjaGVja2luZyBpZiB0aGUgdmFsdWUgaXMgYSB2YWxpZCBJUCBhZGRyZXNzIHdpdGggYW4gb3B0aW9uYWwgcG9ydC5cbiAqIEBwYXJhbSB7c3RyaW5nfSB2YWx1ZSAtIFRoZSB2YWx1ZSB0byB2YWxpZGF0ZSBhcyBhbiBJUCBhZGRyZXNzIHdpdGggYW4gb3B0aW9uYWwgcG9ydC5cbiAqIEByZXR1cm5zIHtib29sZWFufSAtIFRydWUgaWYgdGhlIHZhbHVlIGlzIGEgdmFsaWQgSVAgYWRkcmVzcyB3aXRoIGFuIG9wdGlvbmFsIHBvcnQsIGZhbHNlIG90aGVyd2lzZS5cbiAqL1xuJC5mbi5mb3JtLnNldHRpbmdzLnJ1bGVzLmlwYWRkcldpdGhQb3J0T3B0aW9uYWwgPSAodmFsdWUpID0+IHtcbiAgICBsZXQgcmVzdWx0ID0gdHJ1ZTtcbiAgICBjb25zdCBmID0gdmFsdWUubWF0Y2goL14oXFxkezEsM30pXFwuKFxcZHsxLDN9KVxcLihcXGR7MSwzfSlcXC4oXFxkezEsM30pKDpbMC05XSspPyQvKTtcbiAgICBpZiAoZiA9PSBudWxsKSB7XG4gICAgICAgIHJlc3VsdCA9IGZhbHNlO1xuICAgIH0gZWxzZSB7XG4gICAgICAgIGZvciAobGV0IGkgPSAxOyBpIDwgNTsgaSArPSAxKSB7XG4gICAgICAgICAgICBjb25zdCBhID0gZltpXTtcbiAgICAgICAgICAgIGlmIChhID4gMjU1KSB7XG4gICAgICAgICAgICAgICAgcmVzdWx0ID0gZmFsc2U7XG4gICAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgaWYgKGZbNV0gPiAzMikge1xuICAgICAgICAgICAgcmVzdWx0ID0gZmFsc2U7XG4gICAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHJlc3VsdDtcbn07XG5cblxuLyoqXG4gKiBDdXN0b20gZm9ybSB2YWxpZGF0aW9uIHJ1bGUgZm9yIGNoZWNraW5nIGlmIHRoZSBWTEFOIElEIGlzIHVuaXF1ZSBmb3IgYSBnaXZlbiBpbnRlcmZhY2UuXG4gKiBAcGFyYW0ge3N0cmluZ30gdmxhblZhbHVlIC0gVGhlIHZhbHVlIG9mIHRoZSBWTEFOIElEIGlucHV0IGZpZWxkLlxuICogQHBhcmFtIHtzdHJpbmd9IHBhcmFtIC0gVGhlIHBhcmFtZXRlciBmb3IgdGhlIHJ1bGUuXG4gKiBAcmV0dXJucyB7Ym9vbGVhbn0gLSBUcnVlIGlmIHRoZSBWTEFOIElEIGlzIHVuaXF1ZSBmb3IgdGhlIGludGVyZmFjZSwgZmFsc2Ugb3RoZXJ3aXNlLlxuICovXG4kLmZuLmZvcm0uc2V0dGluZ3MucnVsZXMuY2hlY2tWbGFuID0gKHZsYW5WYWx1ZSwgcGFyYW0pID0+IHtcbiAgICBsZXQgcmVzdWx0ID0gdHJ1ZTtcbiAgICBjb25zdCB2bGFuc0FycmF5ID0ge307XG4gICAgY29uc3QgYWxsVmFsdWVzID0gbmV0d29ya3MuJGZvcm1PYmouZm9ybSgnZ2V0IHZhbHVlcycpO1xuICAgIGlmIChhbGxWYWx1ZXMuaW50ZXJmYWNlXzAgIT09IHVuZGVmaW5lZCAmJiBhbGxWYWx1ZXMuaW50ZXJmYWNlXzAgPiAwKSB7XG4gICAgICAgIGNvbnN0IG5ld0V0aE5hbWUgPSBhbGxWYWx1ZXNbYGludGVyZmFjZV8ke2FsbFZhbHVlcy5pbnRlcmZhY2VfMH1gXTtcbiAgICAgICAgdmxhbnNBcnJheVtuZXdFdGhOYW1lXSA9IFthbGxWYWx1ZXMudmxhbmlkXzBdO1xuICAgICAgICBpZiAoYWxsVmFsdWVzLnZsYW5pZF8wID09PSAnJykge1xuICAgICAgICAgICAgcmVzdWx0ID0gZmFsc2U7XG4gICAgICAgIH1cbiAgICB9XG4gICAgJC5lYWNoKGFsbFZhbHVlcywgKGluZGV4LCB2YWx1ZSkgPT4ge1xuICAgICAgICBpZiAoaW5kZXggPT09ICdpbnRlcmZhY2VfMCcgfHwgaW5kZXggPT09ICd2bGFuaWRfMCcpIHJldHVybjtcbiAgICAgICAgaWYgKGluZGV4LmluZGV4T2YoJ3ZsYW5pZCcpID49IDApIHtcbiAgICAgICAgICAgIGNvbnN0IGV0aE5hbWUgPSBhbGxWYWx1ZXNbYGludGVyZmFjZV8ke2luZGV4LnNwbGl0KCdfJylbMV19YF07XG4gICAgICAgICAgICBpZiAoJC5pbkFycmF5KHZhbHVlLCB2bGFuc0FycmF5W2V0aE5hbWVdKSA+PSAwXG4gICAgICAgICAgICAgICAgJiYgdmxhblZhbHVlID09PSB2YWx1ZVxuICAgICAgICAgICAgICAgICYmIHBhcmFtID09PSBpbmRleC5zcGxpdCgnXycpWzFdKSB7XG4gICAgICAgICAgICAgICAgcmVzdWx0ID0gZmFsc2U7XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgIGlmICghKGV0aE5hbWUgaW4gdmxhbnNBcnJheSkpIHtcbiAgICAgICAgICAgICAgICAgICAgdmxhbnNBcnJheVtldGhOYW1lXSA9IFtdO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB2bGFuc0FycmF5W2V0aE5hbWVdLnB1c2godmFsdWUpO1xuICAgICAgICAgICAgfVxuICAgICAgICB9XG4gICAgfSk7XG4gICAgcmV0dXJuIHJlc3VsdDtcbn07XG5cbi8vIERIQ1AgdmFsaWRhdGlvbiBydWxlIHJlbW92ZWQgLSBESENQIGNoZWNrYm94IGlzIGRpc2FibGVkIGZvciBWTEFOIGludGVyZmFjZXMsIG5vIHZhbGlkYXRpb24gbmVlZGVkXG5cbi8qKlxuICogQ3VzdG9tIGZvcm0gdmFsaWRhdGlvbiBydWxlIGZvciBjaGVja2luZyB0aGUgcHJlc2VuY2Ugb2YgZXh0ZXJuYWwgSVAgaG9zdCBpbmZvcm1hdGlvbi5cbiAqIEByZXR1cm5zIHtib29sZWFufSAtIFRydWUgaWYgdGhlIGV4dGVybmFsIElQIGhvc3QgaW5mb3JtYXRpb24gaXMgcHJvdmlkZWQgd2hlbiBOQVQgaXMgZW5hYmxlZCwgZmFsc2Ugb3RoZXJ3aXNlLlxuICovXG4kLmZuLmZvcm0uc2V0dGluZ3MucnVsZXMuZXh0ZW5hbElwSG9zdCA9ICgpID0+IHtcbiAgICBjb25zdCBhbGxWYWx1ZXMgPSBuZXR3b3Jrcy4kZm9ybU9iai5mb3JtKCdnZXQgdmFsdWVzJyk7XG4gICAgaWYgKGFsbFZhbHVlcy51c2VuYXQgPT09ICdvbicpIHtcbiAgICAgICAgLy8gR2V0IHVubWFza2VkIHZhbHVlIGZvciBleHRpcGFkZHIgKGlucHV0bWFzayBtYXkgcmV0dXJuIFwiXy5fLl8uX1wiIGZvciBlbXB0eSlcbiAgICAgICAgY29uc3QgZXh0aXBhZGRyID0gbmV0d29ya3MuJGV4dGlwYWRkci5pbnB1dG1hc2soJ3VubWFza2VkdmFsdWUnKSB8fCAnJztcbiAgICAgICAgY29uc3QgZXh0aG9zdG5hbWUgPSAoYWxsVmFsdWVzLmV4dGhvc3RuYW1lIHx8ICcnKS50cmltKCk7XG4gICAgICAgIGlmIChleHRob3N0bmFtZSA9PT0gJycgJiYgZXh0aXBhZGRyID09PSAnJykge1xuICAgICAgICAgICAgcmV0dXJuIGZhbHNlO1xuICAgICAgICB9XG4gICAgfVxuICAgIHJldHVybiB0cnVlO1xufTtcblxuLyoqXG4gKiBDdXN0b20gZm9ybSB2YWxpZGF0aW9uIHJ1bGUgZm9yIGNoZWNraW5nIGlmIHZhbHVlIGlzIGEgdmFsaWQgaG9zdG5hbWVcbiAqIEBwYXJhbSB7c3RyaW5nfSB2YWx1ZSAtIFRoZSB2YWx1ZSB0byB2YWxpZGF0ZSBhcyBob3N0bmFtZVxuICogQHJldHVybnMge2Jvb2xlYW59IC0gVHJ1ZSBpZiB2YWxpZCBob3N0bmFtZSwgZmFsc2Ugb3RoZXJ3aXNlXG4gKi9cbiQuZm4uZm9ybS5zZXR0aW5ncy5ydWxlcy52YWxpZEhvc3RuYW1lID0gKHZhbHVlKSA9PiB7XG4gICAgaWYgKCF2YWx1ZSB8fCB2YWx1ZSA9PT0gJycpIHtcbiAgICAgICAgcmV0dXJuIHRydWU7IC8vIEVtcHR5IGlzIGhhbmRsZWQgYnkgZXh0ZW5hbElwSG9zdCBydWxlXG4gICAgfVxuXG4gICAgLy8gUkZDIDk1Mi9SRkMgMTEyMyBob3N0bmFtZSB2YWxpZGF0aW9uXG4gICAgLy8gLSBMYWJlbHMgc2VwYXJhdGVkIGJ5IGRvdHNcbiAgICAvLyAtIEVhY2ggbGFiZWwgMS02MyBjaGFyc1xuICAgIC8vIC0gT25seSBhbHBoYW51bWVyaWMgYW5kIGh5cGhlbnNcbiAgICAvLyAtIENhbm5vdCBzdGFydC9lbmQgd2l0aCBoeXBoZW5cbiAgICAvLyAtIFRvdGFsIGxlbmd0aCBtYXggMjUzIGNoYXJzXG4gICAgY29uc3QgaG9zdG5hbWVSZWdleCA9IC9eKD89LnsxLDI1M30kKSg/IS0pW2EtekEtWjAtOS1dezEsNjN9KD88IS0pKFxcLlthLXpBLVowLTktXXsxLDYzfSg/PCEtKSkqJC87XG4gICAgcmV0dXJuIGhvc3RuYW1lUmVnZXgudGVzdCh2YWx1ZSk7XG59O1xuXG5cbi8qKlxuICogU3RhdGljIFJvdXRlcyBNYW5hZ2VyIE1vZHVsZVxuICpcbiAqIE1hbmFnZXMgc3RhdGljIHJvdXRlIGNvbmZpZ3VyYXRpb24gd2hlbiBtdWx0aXBsZSBuZXR3b3JrIGludGVyZmFjZXMgZXhpc3RcbiAqL1xuY29uc3QgU3RhdGljUm91dGVzTWFuYWdlciA9IHtcbiAgICAvKipcbiAgICAgKiBqUXVlcnkgd3JhcHBlcnMg4oCUIHJlc29sdmVkIGluIGluaXRpYWxpemUoKSB0byBhdm9pZCBtb2R1bGUtbG9hZFxuICAgICAqIGAkIGlzIG5vdCBkZWZpbmVkYCAoU2VudHJ5IE1JS09QQlgtTUc5IC8gaXNzdWUgIzEwNTQpLlxuICAgICAqL1xuICAgICR0YWJsZTogbnVsbCxcbiAgICAkc2VjdGlvbjogbnVsbCxcbiAgICAkYWRkQnV0dG9uOiBudWxsLFxuICAgICR0YWJsZUNvbnRhaW5lcjogbnVsbCxcbiAgICAkZW1wdHlQbGFjZWhvbGRlcjogbnVsbCxcbiAgICByb3V0ZXM6IFtdLFxuICAgIGF2YWlsYWJsZUludGVyZmFjZXM6IFtdLCAvLyBXaWxsIGJlIHBvcHVsYXRlZCBmcm9tIFJFU1QgQVBJXG5cbiAgICAvKipcbiAgICAgKiBJbml0aWFsaXplIHN0YXRpYyByb3V0ZXMgbWFuYWdlbWVudFxuICAgICAqL1xuICAgIGluaXRpYWxpemUoKSB7XG4gICAgICAgIC8vIENhY2hlIGVsZW1lbnRzXG4gICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuJHRhYmxlID0gJCgnI3N0YXRpYy1yb3V0ZXMtdGFibGUnKTtcbiAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci4kc2VjdGlvbiA9ICQoJyNzdGF0aWMtcm91dGVzLXNlY3Rpb24nKTtcbiAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci4kYWRkQnV0dG9uID0gJCgnI2FkZC1uZXctcm91dGUnKTtcbiAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci4kZW1wdHlQbGFjZWhvbGRlciA9ICQoJyNzdGF0aWMtcm91dGVzLWVtcHR5LXBsYWNlaG9sZGVyJyk7XG4gICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuJHRhYmxlQ29udGFpbmVyID0gJCgnI3N0YXRpYy1yb3V0ZXMtdGFibGUtY29udGFpbmVyJyk7XG5cbiAgICAgICAgLy8gSGlkZSBzZWN0aW9uIGlmIGxlc3MgdGhhbiAyIGludGVyZmFjZXNcbiAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci51cGRhdGVWaXNpYmlsaXR5KCk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBkcmFnLWFuZC1kcm9wXG4gICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuaW5pdGlhbGl6ZURyYWdBbmREcm9wKCk7XG5cbiAgICAgICAgLy8gQWRkIGJ1dHRvbiBoYW5kbGVyXG4gICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuJGFkZEJ1dHRvbi5vbignY2xpY2snLCAoZSkgPT4ge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci5hZGRSb3V0ZSgpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBBZGQgZmlyc3Qgcm91dGUgYnV0dG9uIGhhbmRsZXIgKGluIGVtcHR5IHBsYWNlaG9sZGVyKVxuICAgICAgICAkKGRvY3VtZW50KS5vbignY2xpY2snLCAnI2FkZC1maXJzdC1yb3V0ZS1idXR0b24nLCAoZSkgPT4ge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci5hZGRSb3V0ZSgpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBEZWxldGUgYnV0dG9uIGhhbmRsZXIgKGRlbGVnYXRlZClcbiAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci4kdGFibGUub24oJ2NsaWNrJywgJy5kZWxldGUtcm91dGUtYnV0dG9uJywgKGUpID0+IHtcbiAgICAgICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgICAgICQoZS50YXJnZXQpLmNsb3Nlc3QoJ3RyJykucmVtb3ZlKCk7XG4gICAgICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLnVwZGF0ZVByaW9yaXRpZXMoKTtcbiAgICAgICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIudXBkYXRlRW1wdHlTdGF0ZSgpO1xuICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICB9KTtcblxuICAgICAgICAvLyBDb3B5IGJ1dHRvbiBoYW5kbGVyIChkZWxlZ2F0ZWQpXG4gICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuJHRhYmxlLm9uKCdjbGljaycsICcuY29weS1yb3V0ZS1idXR0b24nLCAoZSkgPT4ge1xuICAgICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgICAgY29uc3QgJHNvdXJjZVJvdyA9ICQoZS50YXJnZXQpLmNsb3Nlc3QoJ3RyJyk7XG4gICAgICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLmNvcHlSb3V0ZSgkc291cmNlUm93KTtcbiAgICAgICAgfSk7XG5cbiAgICAgICAgLy8gSW5wdXQgY2hhbmdlIGhhbmRsZXJzXG4gICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuJHRhYmxlLm9uKCdpbnB1dCBjaGFuZ2UnLCAnLm5ldHdvcmstaW5wdXQsIC5nYXRld2F5LWlucHV0LCAuZGVzY3JpcHRpb24taW5wdXQnLCAoKSA9PiB7XG4gICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgIH0pO1xuXG4gICAgICAgIC8vIFBhc3RlIGhhbmRsZXJzIGZvciBJUCBhZGRyZXNzIGZpZWxkcyAoZW5hYmxlIGNsaXBib2FyZCBwYXN0ZSB3aXRoIGlucHV0bWFzaylcbiAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci4kdGFibGUub24oJ3Bhc3RlJywgJy5uZXR3b3JrLWlucHV0LCAuZ2F0ZXdheS1pbnB1dCcsIGZ1bmN0aW9uKGUpIHtcbiAgICAgICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcblxuICAgICAgICAgICAgLy8gR2V0IHBhc3RlZCBkYXRhIGZyb20gY2xpcGJvYXJkXG4gICAgICAgICAgICBsZXQgcGFzdGVkRGF0YSA9ICcnO1xuICAgICAgICAgICAgaWYgKGUub3JpZ2luYWxFdmVudCAmJiBlLm9yaWdpbmFsRXZlbnQuY2xpcGJvYXJkRGF0YSAmJiBlLm9yaWdpbmFsRXZlbnQuY2xpcGJvYXJkRGF0YS5nZXREYXRhKSB7XG4gICAgICAgICAgICAgICAgcGFzdGVkRGF0YSA9IGUub3JpZ2luYWxFdmVudC5jbGlwYm9hcmREYXRhLmdldERhdGEoJ3RleHQnKTtcbiAgICAgICAgICAgIH0gZWxzZSBpZiAoZS5jbGlwYm9hcmREYXRhICYmIGUuY2xpcGJvYXJkRGF0YS5nZXREYXRhKSB7XG4gICAgICAgICAgICAgICAgcGFzdGVkRGF0YSA9IGUuY2xpcGJvYXJkRGF0YS5nZXREYXRhKCd0ZXh0Jyk7XG4gICAgICAgICAgICB9IGVsc2UgaWYgKHdpbmRvdy5jbGlwYm9hcmREYXRhICYmIHdpbmRvdy5jbGlwYm9hcmREYXRhLmdldERhdGEpIHtcbiAgICAgICAgICAgICAgICBwYXN0ZWREYXRhID0gd2luZG93LmNsaXBib2FyZERhdGEuZ2V0RGF0YSgndGV4dCcpOyAvLyBGb3IgSUVcbiAgICAgICAgICAgIH1cblxuICAgICAgICAgICAgLy8gQ2xlYW4gdGhlIHBhc3RlZCBkYXRhIChyZW1vdmUgZXh0cmEgc3BhY2VzLCBrZWVwIG9ubHkgdmFsaWQgSVAgY2hhcmFjdGVycylcbiAgICAgICAgICAgIGNvbnN0IGNsZWFuZWREYXRhID0gcGFzdGVkRGF0YS50cmltKCkucmVwbGFjZSgvW14wLTkuXS9nLCAnJyk7XG5cbiAgICAgICAgICAgIC8vIEdldCB0aGUgaW5wdXQgZWxlbWVudFxuICAgICAgICAgICAgY29uc3QgJGlucHV0ID0gJCh0aGlzKTtcblxuICAgICAgICAgICAgLy8gVGVtcG9yYXJpbHkgcmVtb3ZlIG1hc2tcbiAgICAgICAgICAgICRpbnB1dC5pbnB1dG1hc2soJ3JlbW92ZScpO1xuXG4gICAgICAgICAgICAvLyBTZXQgdGhlIGNsZWFuZWQgdmFsdWVcbiAgICAgICAgICAgICRpbnB1dC52YWwoY2xlYW5lZERhdGEpO1xuXG4gICAgICAgICAgICAvLyBSZWFwcGx5IHRoZSBtYXNrIGFmdGVyIGEgc2hvcnQgZGVsYXlcbiAgICAgICAgICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgICAgICAgICAgICRpbnB1dC5pbnB1dG1hc2soe2FsaWFzOiAnaXAnLCBwbGFjZWhvbGRlcjogJ18nfSk7XG4gICAgICAgICAgICAgICAgJGlucHV0LnRyaWdnZXIoJ2lucHV0Jyk7XG4gICAgICAgICAgICAgICAgRm9ybS5kYXRhQ2hhbmdlZCgpO1xuICAgICAgICAgICAgfSwgMTApO1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBvciByZWluaXRpYWxpemUgZHJhZy1hbmQtZHJvcCBmdW5jdGlvbmFsaXR5XG4gICAgICovXG4gICAgaW5pdGlhbGl6ZURyYWdBbmREcm9wKCkge1xuICAgICAgICAvLyBEZXN0cm95IGV4aXN0aW5nIHRhYmxlRG5EIGlmIGl0IGV4aXN0c1xuICAgICAgICBpZiAoU3RhdGljUm91dGVzTWFuYWdlci4kdGFibGUuZGF0YSgndGFibGVEbkQnKSkge1xuICAgICAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci4kdGFibGUudGFibGVEbkRVcGRhdGUoKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEluaXRpYWxpemUgZHJhZy1hbmQtZHJvcFxuICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLiR0YWJsZS50YWJsZURuRCh7XG4gICAgICAgICAgICBvbkRyb3A6ICgpID0+IHtcbiAgICAgICAgICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLnVwZGF0ZVByaW9yaXRpZXMoKTtcbiAgICAgICAgICAgICAgICBGb3JtLmRhdGFDaGFuZ2VkKCk7XG4gICAgICAgICAgICB9LFxuICAgICAgICAgICAgZHJhZ0hhbmRsZTogJy5kcmFnSGFuZGxlJ1xuICAgICAgICB9KTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogVXBkYXRlIHZpc2liaWxpdHkgb2Ygc3RhdGljIHJvdXRlcyBzZWN0aW9uLlxuICAgICAqIFNlY3Rpb24gaXMgaGlkZGVuIGJ5IGRlZmF1bHQgaW4gVm9sdCB0ZW1wbGF0ZTsgc2hvdyBpdCBvbmNlIEpTIGlzIHJlYWR5LlxuICAgICAqIERvY2tlciBoaWRpbmcgaXMgaGFuZGxlZCBzZXBhcmF0ZWx5IHZpYSB0aGUgcGFyZW50IC5kby1ub3Qtc2hvdy1pZi1kb2NrZXIgd3JhcHBlci5cbiAgICAgKi9cbiAgICB1cGRhdGVWaXNpYmlsaXR5KCkge1xuICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLiRzZWN0aW9uLnNob3coKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogQ29weSBhIHJvdXRlIHJvdyAoY3JlYXRlIGR1cGxpY2F0ZSlcbiAgICAgKiBAcGFyYW0ge2pRdWVyeX0gJHNvdXJjZVJvdyAtIFNvdXJjZSByb3cgdG8gY29weVxuICAgICAqL1xuICAgIGNvcHlSb3V0ZSgkc291cmNlUm93KSB7XG4gICAgICAgIGNvbnN0IHJvdXRlSWQgPSAkc291cmNlUm93LmF0dHIoJ2RhdGEtcm91dGUtaWQnKTtcbiAgICAgICAgY29uc3Qgc3VibmV0RHJvcGRvd25JZCA9IGBzdWJuZXQtcm91dGUtJHtyb3V0ZUlkfWA7XG4gICAgICAgIGNvbnN0IGludGVyZmFjZURyb3Bkb3duSWQgPSBgaW50ZXJmYWNlLXJvdXRlLSR7cm91dGVJZH1gO1xuXG4gICAgICAgIC8vIENvbGxlY3QgZGF0YSBmcm9tIHNvdXJjZSByb3dcbiAgICAgICAgY29uc3Qgcm91dGVEYXRhID0ge1xuICAgICAgICAgICAgbmV0d29yazogJHNvdXJjZVJvdy5maW5kKCcubmV0d29yay1pbnB1dCcpLnZhbCgpLFxuICAgICAgICAgICAgc3VibmV0OiAkKGAjJHtzdWJuZXREcm9wZG93bklkfWApLnZhbCgpLFxuICAgICAgICAgICAgZ2F0ZXdheTogJHNvdXJjZVJvdy5maW5kKCcuZ2F0ZXdheS1pbnB1dCcpLnZhbCgpLFxuICAgICAgICAgICAgaW50ZXJmYWNlOiAkKGAjJHtpbnRlcmZhY2VEcm9wZG93bklkfWApLnZhbCgpIHx8ICcnLFxuICAgICAgICAgICAgZGVzY3JpcHRpb246ICRzb3VyY2VSb3cuZmluZCgnLmRlc2NyaXB0aW9uLWlucHV0JykudmFsKClcbiAgICAgICAgfTtcblxuICAgICAgICAvLyBBZGQgbmV3IHJvdXRlIHdpdGggY29waWVkIGRhdGFcbiAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci5hZGRSb3V0ZShyb3V0ZURhdGEpO1xuXG4gICAgICAgIC8vIFJlaW5pdGlhbGl6ZSBkcmFnLWFuZC1kcm9wIGFmdGVyIGFkZGluZyByb3V0ZVxuICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLmluaXRpYWxpemVEcmFnQW5kRHJvcCgpO1xuICAgIH0sXG5cbiAgICAvKipcbiAgICAgKiBVcGRhdGUgZW1wdHkgc3RhdGUgdmlzaWJpbGl0eVxuICAgICAqL1xuICAgIHVwZGF0ZUVtcHR5U3RhdGUoKSB7XG4gICAgICAgIGNvbnN0ICRleGlzdGluZ1Jvd3MgPSAkKCcucm91dGUtcm93Jyk7XG4gICAgICAgIGlmICgkZXhpc3RpbmdSb3dzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICAgICAgLy8gU2hvdyBlbXB0eSBwbGFjZWhvbGRlciwgaGlkZSB0YWJsZSBjb250YWluZXJcbiAgICAgICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuJGVtcHR5UGxhY2Vob2xkZXIuc2hvdygpO1xuICAgICAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci4kdGFibGVDb250YWluZXIuaGlkZSgpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgLy8gSGlkZSBlbXB0eSBwbGFjZWhvbGRlciwgc2hvdyB0YWJsZSBjb250YWluZXJcbiAgICAgICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuJGVtcHR5UGxhY2Vob2xkZXIuaGlkZSgpO1xuICAgICAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci4kdGFibGVDb250YWluZXIuc2hvdygpO1xuICAgICAgICB9XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIEFkZCBhIG5ldyByb3V0ZSByb3dcbiAgICAgKiBAcGFyYW0ge09iamVjdH0gcm91dGVEYXRhIC0gUm91dGUgZGF0YSAob3B0aW9uYWwpXG4gICAgICovXG4gICAgYWRkUm91dGUocm91dGVEYXRhID0gbnVsbCkge1xuICAgICAgICBjb25zdCAkdGVtcGxhdGUgPSAkKCcucm91dGUtcm93LXRlbXBsYXRlJykubGFzdCgpO1xuICAgICAgICBjb25zdCAkbmV3Um93ID0gJHRlbXBsYXRlLmNsb25lKHRydWUpO1xuICAgICAgICBjb25zdCByb3V0ZUlkID0gcm91dGVEYXRhPy5pZCB8fCBgbmV3XyR7RGF0ZS5ub3coKX1gO1xuXG4gICAgICAgICRuZXdSb3dcbiAgICAgICAgICAgIC5yZW1vdmVDbGFzcygncm91dGUtcm93LXRlbXBsYXRlJylcbiAgICAgICAgICAgIC5hZGRDbGFzcygncm91dGUtcm93JylcbiAgICAgICAgICAgIC5hdHRyKCdkYXRhLXJvdXRlLWlkJywgcm91dGVJZClcbiAgICAgICAgICAgIC5zaG93KCk7XG5cbiAgICAgICAgLy8gU2V0IHZhbHVlcyBpZiBwcm92aWRlZFxuICAgICAgICBpZiAocm91dGVEYXRhKSB7XG4gICAgICAgICAgICAkbmV3Um93LmZpbmQoJy5uZXR3b3JrLWlucHV0JykudmFsKHJvdXRlRGF0YS5uZXR3b3JrKTtcbiAgICAgICAgICAgICRuZXdSb3cuZmluZCgnLmdhdGV3YXktaW5wdXQnKS52YWwocm91dGVEYXRhLmdhdGV3YXkpO1xuICAgICAgICAgICAgJG5ld1Jvdy5maW5kKCcuZGVzY3JpcHRpb24taW5wdXQnKS52YWwocm91dGVEYXRhLmRlc2NyaXB0aW9uIHx8ICcnKTtcbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEFkZCB0byB0YWJsZVxuICAgICAgICBjb25zdCAkZXhpc3RpbmdSb3dzID0gJCgnLnJvdXRlLXJvdycpO1xuICAgICAgICBpZiAoJGV4aXN0aW5nUm93cy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgICAgICR0ZW1wbGF0ZS5hZnRlcigkbmV3Um93KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICRleGlzdGluZ1Jvd3MubGFzdCgpLmFmdGVyKCRuZXdSb3cpO1xuICAgICAgICB9XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBzdWJuZXQgZHJvcGRvd24gZm9yIHRoaXMgcm93XG4gICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuaW5pdGlhbGl6ZVN1Ym5ldERyb3Bkb3duKCRuZXdSb3csIHJvdXRlRGF0YT8uc3VibmV0IHx8ICcyNCcpO1xuXG4gICAgICAgIC8vIEluaXRpYWxpemUgaW50ZXJmYWNlIGRyb3Bkb3duIGZvciB0aGlzIHJvd1xuICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLmluaXRpYWxpemVJbnRlcmZhY2VEcm9wZG93bigkbmV3Um93LCByb3V0ZURhdGE/LmludGVyZmFjZSB8fCAnJyk7XG5cbiAgICAgICAgLy8gSW5pdGlhbGl6ZSBpbnB1dG1hc2sgZm9yIElQIGFkZHJlc3MgZmllbGRzXG4gICAgICAgICRuZXdSb3cuZmluZCgnLmlwYWRkcmVzcycpLmlucHV0bWFzayh7YWxpYXM6ICdpcCcsIHBsYWNlaG9sZGVyOiAnXyd9KTtcblxuICAgICAgICBTdGF0aWNSb3V0ZXNNYW5hZ2VyLnVwZGF0ZVByaW9yaXRpZXMoKTtcbiAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci51cGRhdGVFbXB0eVN0YXRlKCk7XG4gICAgICAgIEZvcm0uZGF0YUNoYW5nZWQoKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBzdWJuZXQgZHJvcGRvd24gZm9yIGEgcm91dGUgcm93XG4gICAgICogQHBhcmFtIHtqUXVlcnl9ICRyb3cgLSBSb3cgZWxlbWVudFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBzZWxlY3RlZFZhbHVlIC0gU2VsZWN0ZWQgc3VibmV0IHZhbHVlXG4gICAgICovXG4gICAgaW5pdGlhbGl6ZVN1Ym5ldERyb3Bkb3duKCRyb3csIHNlbGVjdGVkVmFsdWUpIHtcbiAgICAgICAgY29uc3QgJGNvbnRhaW5lciA9ICRyb3cuZmluZCgnLnN1Ym5ldC1kcm9wZG93bi1jb250YWluZXInKTtcbiAgICAgICAgY29uc3QgZHJvcGRvd25JZCA9IGBzdWJuZXQtcm91dGUtJHskcm93LmF0dHIoJ2RhdGEtcm91dGUtaWQnKX1gO1xuXG4gICAgICAgICRjb250YWluZXIuaHRtbChgPGlucHV0IHR5cGU9XCJoaWRkZW5cIiBpZD1cIiR7ZHJvcGRvd25JZH1cIiAvPmApO1xuXG4gICAgICAgIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIuYnVpbGREcm9wZG93bihkcm9wZG93bklkLFxuICAgICAgICAgICAgeyBbZHJvcGRvd25JZF06IHNlbGVjdGVkVmFsdWUgfSxcbiAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICBzdGF0aWNPcHRpb25zOiBuZXR3b3Jrcy5nZXRTdWJuZXRPcHRpb25zQXJyYXkoKSxcbiAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcjogZ2xvYmFsVHJhbnNsYXRlLm53X1NlbGVjdE5ldHdvcmtNYXNrLFxuICAgICAgICAgICAgICAgIGFsbG93RW1wdHk6IGZhbHNlLFxuICAgICAgICAgICAgICAgIGFkZGl0aW9uYWxDbGFzc2VzOiBbJ3NlYXJjaCddLFxuICAgICAgICAgICAgICAgIG9uQ2hhbmdlOiAoKSA9PiBGb3JtLmRhdGFDaGFuZ2VkKClcbiAgICAgICAgICAgIH1cbiAgICAgICAgKTtcbiAgICB9LFxuXG4gICAgLyoqXG4gICAgICogSW5pdGlhbGl6ZSBpbnRlcmZhY2UgZHJvcGRvd24gZm9yIGEgcm91dGUgcm93XG4gICAgICogQHBhcmFtIHtqUXVlcnl9ICRyb3cgLSBSb3cgZWxlbWVudFxuICAgICAqIEBwYXJhbSB7c3RyaW5nfSBzZWxlY3RlZFZhbHVlIC0gU2VsZWN0ZWQgaW50ZXJmYWNlIHZhbHVlIChlbXB0eSBzdHJpbmcgPSBhdXRvKVxuICAgICAqL1xuICAgIGluaXRpYWxpemVJbnRlcmZhY2VEcm9wZG93bigkcm93LCBzZWxlY3RlZFZhbHVlKSB7XG4gICAgICAgIGNvbnN0ICRjb250YWluZXIgPSAkcm93LmZpbmQoJy5pbnRlcmZhY2UtZHJvcGRvd24tY29udGFpbmVyJyk7XG4gICAgICAgIGNvbnN0IGRyb3Bkb3duSWQgPSBgaW50ZXJmYWNlLXJvdXRlLSR7JHJvdy5hdHRyKCdkYXRhLXJvdXRlLWlkJyl9YDtcblxuICAgICAgICAkY29udGFpbmVyLmh0bWwoYDxpbnB1dCB0eXBlPVwiaGlkZGVuXCIgaWQ9XCIke2Ryb3Bkb3duSWR9XCIgLz5gKTtcblxuICAgICAgICAvLyBCdWlsZCBkcm9wZG93biBvcHRpb25zOiBcIkF1dG9cIiArIGF2YWlsYWJsZSBpbnRlcmZhY2VzXG4gICAgICAgIGNvbnN0IG9wdGlvbnMgPSBbXG4gICAgICAgICAgICB7IHZhbHVlOiAnJywgdGV4dDogZ2xvYmFsVHJhbnNsYXRlLm53X0F1dG8gfSxcbiAgICAgICAgICAgIC4uLlN0YXRpY1JvdXRlc01hbmFnZXIuYXZhaWxhYmxlSW50ZXJmYWNlcy5tYXAoaWZhY2UgPT4gKHtcbiAgICAgICAgICAgICAgICB2YWx1ZTogaWZhY2UudmFsdWUsXG4gICAgICAgICAgICAgICAgdGV4dDogaWZhY2UubGFiZWxcbiAgICAgICAgICAgIH0pKVxuICAgICAgICBdO1xuXG4gICAgICAgIC8vIFByZXBhcmUgZm9ybSBkYXRhIGZvciBEeW5hbWljRHJvcGRvd25CdWlsZGVyXG4gICAgICAgIGNvbnN0IGZvcm1EYXRhID0ge307XG4gICAgICAgIGZvcm1EYXRhW2Ryb3Bkb3duSWRdID0gc2VsZWN0ZWRWYWx1ZSB8fCAnJzsgLy8gRW5zdXJlIHdlIHBhc3MgZW1wdHkgc3RyaW5nIGZvciBcIkF1dG9cIlxuXG4gICAgICAgIER5bmFtaWNEcm9wZG93bkJ1aWxkZXIuYnVpbGREcm9wZG93bihkcm9wZG93bklkLFxuICAgICAgICAgICAgZm9ybURhdGEsXG4gICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgc3RhdGljT3B0aW9uczogb3B0aW9ucyxcbiAgICAgICAgICAgICAgICBwbGFjZWhvbGRlcjogZ2xvYmFsVHJhbnNsYXRlLm53X1NlbGVjdEludGVyZmFjZSxcbiAgICAgICAgICAgICAgICBhbGxvd0VtcHR5OiBmYWxzZSxcbiAgICAgICAgICAgICAgICBvbkNoYW5nZTogKCkgPT4gRm9ybS5kYXRhQ2hhbmdlZCgpXG4gICAgICAgICAgICB9XG4gICAgICAgICk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIFVwZGF0ZSByb3V0ZSBwcmlvcml0aWVzIGJhc2VkIG9uIHRhYmxlIG9yZGVyXG4gICAgICovXG4gICAgdXBkYXRlUHJpb3JpdGllcygpIHtcbiAgICAgICAgJCgnLnJvdXRlLXJvdycpLmVhY2goKGluZGV4LCByb3cpID0+IHtcbiAgICAgICAgICAgICQocm93KS5hdHRyKCdkYXRhLXByaW9yaXR5JywgaW5kZXggKyAxKTtcbiAgICAgICAgfSk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIExvYWQgcm91dGVzIGZyb20gZGF0YVxuICAgICAqIEBwYXJhbSB7QXJyYXl9IHJvdXRlc0RhdGEgLSBBcnJheSBvZiByb3V0ZSBvYmplY3RzXG4gICAgICovXG4gICAgbG9hZFJvdXRlcyhyb3V0ZXNEYXRhKSB7XG4gICAgICAgIC8vIENsZWFyIGV4aXN0aW5nIHJvdXRlc1xuICAgICAgICAkKCcucm91dGUtcm93JykucmVtb3ZlKCk7XG5cbiAgICAgICAgLy8gQWRkIGVhY2ggcm91dGVcbiAgICAgICAgaWYgKHJvdXRlc0RhdGEgJiYgcm91dGVzRGF0YS5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICByb3V0ZXNEYXRhLmZvckVhY2gocm91dGUgPT4ge1xuICAgICAgICAgICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuYWRkUm91dGUocm91dGUpO1xuICAgICAgICAgICAgfSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAvLyBTaG93IGVtcHR5IHN0YXRlIGlmIG5vIHJvdXRlc1xuICAgICAgICAgICAgU3RhdGljUm91dGVzTWFuYWdlci51cGRhdGVFbXB0eVN0YXRlKCk7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBSZWluaXRpYWxpemUgZHJhZy1hbmQtZHJvcCBhZnRlciBhZGRpbmcgcm91dGVzXG4gICAgICAgIFN0YXRpY1JvdXRlc01hbmFnZXIuaW5pdGlhbGl6ZURyYWdBbmREcm9wKCk7XG4gICAgfSxcblxuICAgIC8qKlxuICAgICAqIENvbGxlY3Qgcm91dGVzIGZyb20gdGFibGVcbiAgICAgKiBAcmV0dXJucyB7QXJyYXl9IEFycmF5IG9mIHJvdXRlIG9iamVjdHNcbiAgICAgKi9cbiAgICBjb2xsZWN0Um91dGVzKCkge1xuICAgICAgICBjb25zdCByb3V0ZXMgPSBbXTtcbiAgICAgICAgJCgnLnJvdXRlLXJvdycpLmVhY2goKGluZGV4LCByb3cpID0+IHtcbiAgICAgICAgICAgIGNvbnN0ICRyb3cgPSAkKHJvdyk7XG4gICAgICAgICAgICBjb25zdCByb3V0ZUlkID0gJHJvdy5hdHRyKCdkYXRhLXJvdXRlLWlkJyk7XG4gICAgICAgICAgICBjb25zdCBzdWJuZXREcm9wZG93bklkID0gYHN1Ym5ldC1yb3V0ZS0ke3JvdXRlSWR9YDtcbiAgICAgICAgICAgIGNvbnN0IGludGVyZmFjZURyb3Bkb3duSWQgPSBgaW50ZXJmYWNlLXJvdXRlLSR7cm91dGVJZH1gO1xuXG4gICAgICAgICAgICByb3V0ZXMucHVzaCh7XG4gICAgICAgICAgICAgICAgaWQ6IHJvdXRlSWQuc3RhcnRzV2l0aCgnbmV3XycpID8gbnVsbCA6IHJvdXRlSWQsXG4gICAgICAgICAgICAgICAgbmV0d29yazogJHJvdy5maW5kKCcubmV0d29yay1pbnB1dCcpLnZhbCgpLFxuICAgICAgICAgICAgICAgIHN1Ym5ldDogJChgIyR7c3VibmV0RHJvcGRvd25JZH1gKS52YWwoKSxcbiAgICAgICAgICAgICAgICBnYXRld2F5OiAkcm93LmZpbmQoJy5nYXRld2F5LWlucHV0JykudmFsKCksXG4gICAgICAgICAgICAgICAgaW50ZXJmYWNlOiAkKGAjJHtpbnRlcmZhY2VEcm9wZG93bklkfWApLnZhbCgpIHx8ICcnLFxuICAgICAgICAgICAgICAgIGRlc2NyaXB0aW9uOiAkcm93LmZpbmQoJy5kZXNjcmlwdGlvbi1pbnB1dCcpLnZhbCgpLFxuICAgICAgICAgICAgICAgIHByaW9yaXR5OiBpbmRleCArIDFcbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9KTtcbiAgICAgICAgcmV0dXJuIHJvdXRlcztcbiAgICB9XG59O1xuXG4vKipcbiAqICBJbml0aWFsaXplIG5ldHdvcmsgc2V0dGluZ3MgZm9ybSBvbiBkb2N1bWVudCByZWFkeVxuICovXG4kKGRvY3VtZW50KS5yZWFkeSgoKSA9PiB7XG4gICAgbmV0d29ya3MuaW5pdGlhbGl6ZSgpO1xufSk7XG4iXX0=