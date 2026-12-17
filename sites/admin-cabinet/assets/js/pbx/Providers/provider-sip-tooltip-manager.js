"use strict";

function _typeof(obj) { "@babel/helpers - typeof"; if (typeof Symbol === "function" && typeof Symbol.iterator === "symbol") { _typeof = function _typeof(obj) { return typeof obj; }; } else { _typeof = function _typeof(obj) { return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj; }; } return _typeof(obj); }

function _classCallCheck(instance, Constructor) { if (!(instance instanceof Constructor)) { throw new TypeError("Cannot call a class as a function"); } }

function _defineProperties(target, props) { for (var i = 0; i < props.length; i++) { var descriptor = props[i]; descriptor.enumerable = descriptor.enumerable || false; descriptor.configurable = true; if ("value" in descriptor) descriptor.writable = true; Object.defineProperty(target, descriptor.key, descriptor); } }

function _createClass(Constructor, protoProps, staticProps) { if (protoProps) _defineProperties(Constructor.prototype, protoProps); if (staticProps) _defineProperties(Constructor, staticProps); return Constructor; }

function _inherits(subClass, superClass) { if (typeof superClass !== "function" && superClass !== null) { throw new TypeError("Super expression must either be null or a function"); } subClass.prototype = Object.create(superClass && superClass.prototype, { constructor: { value: subClass, writable: true, configurable: true } }); if (superClass) _setPrototypeOf(subClass, superClass); }

function _setPrototypeOf(o, p) { _setPrototypeOf = Object.setPrototypeOf || function _setPrototypeOf(o, p) { o.__proto__ = p; return o; }; return _setPrototypeOf(o, p); }

function _createSuper(Derived) { var hasNativeReflectConstruct = _isNativeReflectConstruct(); return function _createSuperInternal() { var Super = _getPrototypeOf(Derived), result; if (hasNativeReflectConstruct) { var NewTarget = _getPrototypeOf(this).constructor; result = Reflect.construct(Super, arguments, NewTarget); } else { result = Super.apply(this, arguments); } return _possibleConstructorReturn(this, result); }; }

function _possibleConstructorReturn(self, call) { if (call && (_typeof(call) === "object" || typeof call === "function")) { return call; } else if (call !== void 0) { throw new TypeError("Derived constructors may only return object or undefined"); } return _assertThisInitialized(self); }

function _assertThisInitialized(self) { if (self === void 0) { throw new ReferenceError("this hasn't been initialised - super() hasn't been called"); } return self; }

function _isNativeReflectConstruct() { if (typeof Reflect === "undefined" || !Reflect.construct) return false; if (Reflect.construct.sham) return false; if (typeof Proxy === "function") return true; try { Boolean.prototype.valueOf.call(Reflect.construct(Boolean, [], function () {})); return true; } catch (e) { return false; } }

function _getPrototypeOf(o) { _getPrototypeOf = Object.setPrototypeOf ? Object.getPrototypeOf : function _getPrototypeOf(o) { return o.__proto__ || Object.getPrototypeOf(o); }; return _getPrototypeOf(o); }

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

/* global globalTranslate, TooltipBuilder, ProviderTooltipManager */

/**
 * ProviderSipTooltipManager - Specialized tooltip management for SIP providers
 * 
 * This class extends the base ProviderTooltipManager to provide SIP-specific
 * tooltip configurations. It combines common provider tooltips with SIP-specific
 * field tooltips for comprehensive form guidance.
 * 
 * Features:
 * - Inherits common provider tooltip functionality
 * - SIP-specific tooltip configurations (CallerID/DID, DTMF, transport, etc.)
 * - Integration with existing TooltipBuilder
 * - Consistent error handling and validation
 * 
 * @class ProviderSipTooltipManager
 * @extends ProviderTooltipManager
 */
var ProviderSipTooltipManager = /*#__PURE__*/function (_ProviderTooltipManag) {
  _inherits(ProviderSipTooltipManager, _ProviderTooltipManag);

  var _super = _createSuper(ProviderSipTooltipManager);

  /**
   * Private constructor to prevent instantiation
   * This class uses static methods for utility functionality
   */
  function ProviderSipTooltipManager() {
    var _this;

    _classCallCheck(this, ProviderSipTooltipManager);

    _this = _super.call(this);
    throw new Error('ProviderSipTooltipManager is a static class and cannot be instantiated');
    return _this;
  }
  /**
   * Get SIP-specific tooltip configurations
   * 
   * This method implements the abstract method from ProviderTooltipManager
   * and provides all SIP-specific tooltip configurations.
   * 
   * @static
   * @returns {Object} SIP-specific tooltip configurations
   */


  _createClass(ProviderSipTooltipManager, null, [{
    key: "getProviderSpecificConfigurations",
    value: function getProviderSpecificConfigurations() {
      return {
        'outbound_proxy': this.getOutboundProxyTooltip(),
        'transport_protocol': this.getTransportProtocolTooltip(),
        'qualify_session': this.getQualifySessionTooltip(),
        'from_redefinition': this.getFromRedefinitionTooltip(),
        'sip_port': this.getSipPortTooltip(),
        'manual_attributes': this.getManualAttributesTooltip(),
        'provider_host': this.getProviderHostTooltip(),
        'additional_hosts': this.getAdditionalHostsTooltip(),
        'dtmf_mode': this.getDtmfModeTooltip(),
        'cid_source': this.getCallerIdSourceTooltip(),
        'did_source': this.getDidSourceTooltip(),
        'cid_custom_header': this.getCustomHeaderTooltip(),
        'did_custom_header': this.getCustomHeaderTooltip(),
        'cid_parser_regex': this.getParserRegexTooltip(),
        'did_parser_regex': this.getParserRegexTooltip(),
        'callerid_did_debug': this.getCallerIdDidDebugTooltip()
      };
    }
    /**
     * Get outbound proxy tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for outbound proxy field
     */

  }, {
    key: "getOutboundProxyTooltip",
    value: function getOutboundProxyTooltip() {
      return {
        header: globalTranslate.pr_OutboundProxyTooltip_header,
        description: globalTranslate.pr_OutboundProxyTooltip_desc,
        list: [{
          term: globalTranslate.pr_OutboundProxyTooltip_format,
          definition: globalTranslate.pr_OutboundProxyTooltip_format_examples
        }, {
          term: globalTranslate.pr_OutboundProxyTooltip_usage,
          definition: globalTranslate.pr_OutboundProxyTooltip_usage_desc
        }]
      };
    }
    /**
     * Get transport protocol tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for transport protocol field
     */

  }, {
    key: "getTransportProtocolTooltip",
    value: function getTransportProtocolTooltip() {
      return {
        header: globalTranslate.pr_TransportProtocolTooltip_header,
        description: globalTranslate.pr_TransportProtocolTooltip_desc,
        list: [{
          term: globalTranslate.pr_TransportProtocolTooltip_protocols_header,
          definition: null
        }, {
          term: globalTranslate.pr_TransportProtocolTooltip_udp_tcp,
          definition: globalTranslate.pr_TransportProtocolTooltip_udp_tcp_desc
        }, {
          term: globalTranslate.pr_TransportProtocolTooltip_udp,
          definition: globalTranslate.pr_TransportProtocolTooltip_udp_desc
        }, {
          term: globalTranslate.pr_TransportProtocolTooltip_tcp,
          definition: globalTranslate.pr_TransportProtocolTooltip_tcp_desc
        }, {
          term: globalTranslate.pr_TransportProtocolTooltip_tls,
          definition: globalTranslate.pr_TransportProtocolTooltip_tls_desc
        }, {
          term: globalTranslate.pr_TransportProtocolTooltip_ipv6,
          definition: globalTranslate.pr_TransportProtocolTooltip_ipv6_desc
        }, {
          term: globalTranslate.pr_TransportProtocolTooltip_recommendations_header,
          definition: null
        }],
        list2: [globalTranslate.pr_TransportProtocolTooltip_rec_compatibility, globalTranslate.pr_TransportProtocolTooltip_rec_security, globalTranslate.pr_TransportProtocolTooltip_rec_provider]
      };
    }
    /**
     * Get qualify session tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for qualify session field
     */

  }, {
    key: "getQualifySessionTooltip",
    value: function getQualifySessionTooltip() {
      return {
        header: globalTranslate.pr_QualifySessionTooltip_header,
        description: globalTranslate.pr_QualifySessionTooltip_desc,
        list: [{
          term: globalTranslate.pr_QualifySessionTooltip_purpose,
          definition: globalTranslate.pr_QualifySessionTooltip_purpose_desc
        }, {
          term: globalTranslate.pr_QualifySessionTooltip_recommendation,
          definition: globalTranslate.pr_QualifySessionTooltip_recommendation_desc
        }]
      };
    }
    /**
     * Get from redefinition tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for from redefinition field
     */

  }, {
    key: "getFromRedefinitionTooltip",
    value: function getFromRedefinitionTooltip() {
      return {
        header: globalTranslate.pr_FromRedefinitionTooltip_header,
        warning: {
          text: globalTranslate.pr_FromRedefinitionTooltip_warning
        },
        list: [{
          term: globalTranslate.pr_FromRedefinitionTooltip_user,
          definition: globalTranslate.pr_FromRedefinitionTooltip_user_desc
        }, {
          term: globalTranslate.pr_FromRedefinitionTooltip_domain,
          definition: globalTranslate.pr_FromRedefinitionTooltip_domain_desc
        }, {
          term: globalTranslate.pr_FromRedefinitionTooltip_usage,
          definition: globalTranslate.pr_FromRedefinitionTooltip_usage_desc
        }]
      };
    }
    /**
     * Get SIP port tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for SIP port field
     */

  }, {
    key: "getSipPortTooltip",
    value: function getSipPortTooltip() {
      return {
        header: globalTranslate.pr_SIPPortTooltip_header,
        description: globalTranslate.pr_SIPPortTooltip_desc,
        list: [{
          term: globalTranslate.pr_SIPPortTooltip_default,
          definition: globalTranslate.pr_SIPPortTooltip_default_value
        }, {
          term: globalTranslate.pr_SIPPortTooltip_standard_ports,
          definition: null
        }, {
          term: globalTranslate.pr_SIPPortTooltip_port_5060,
          definition: globalTranslate.pr_SIPPortTooltip_port_5060_desc
        }, {
          term: globalTranslate.pr_SIPPortTooltip_port_5061,
          definition: globalTranslate.pr_SIPPortTooltip_port_5061_desc
        }, {
          term: globalTranslate.pr_SIPPortTooltip_srv,
          definition: globalTranslate.pr_SIPPortTooltip_srv_desc
        }],
        note: globalTranslate.pr_SIPPortTooltip_note
      };
    }
    /**
     * Get manual attributes tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for manual attributes field
     */

  }, {
    key: "getManualAttributesTooltip",
    value: function getManualAttributesTooltip() {
      return {
        header: globalTranslate.pr_ManualAttributesTooltip_header,
        description: globalTranslate.pr_ManualAttributesTooltip_desc,
        list: [{
          term: globalTranslate.pr_ManualAttributesTooltip_format,
          definition: globalTranslate.pr_ManualAttributesTooltip_format_desc
        }],
        list2: [{
          term: globalTranslate.pr_ManualAttributesTooltip_examples_header,
          definition: null
        }],
        examples: ['[endpoint]', 'contact_user=231', 'direct_media=no', 'rtp_symmetric=no', 'timers=10', 'max_retries=10', 'set_var=LEGACY_CP1251=1', '', '', '[aor]', 'qualify_frequency=60', '', '', '[registration]', 'retry_interval=60', 'max_retries=10'],
        list3: [{
          term: globalTranslate.pr_ManualAttributesTooltip_common_params,
          definition: null
        }, {
          term: globalTranslate.pr_ManualAttributesTooltip_contact_user,
          definition: globalTranslate.pr_ManualAttributesTooltip_contact_user_desc
        }, {
          term: globalTranslate.pr_ManualAttributesTooltip_direct_media,
          definition: globalTranslate.pr_ManualAttributesTooltip_direct_media_desc
        }, {
          term: globalTranslate.pr_ManualAttributesTooltip_rtp_symmetric,
          definition: globalTranslate.pr_ManualAttributesTooltip_rtp_symmetric_desc
        }, {
          term: globalTranslate.pr_ManualAttributesTooltip_timers,
          definition: globalTranslate.pr_ManualAttributesTooltip_timers_desc
        }, {
          term: globalTranslate.pr_ManualAttributesTooltip_set_var,
          definition: globalTranslate.pr_ManualAttributesTooltip_set_var_desc
        }],
        note: globalTranslate.pr_ManualAttributesTooltip_warning
      };
    }
    /**
     * Get provider host tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for provider host field
     */

  }, {
    key: "getProviderHostTooltip",
    value: function getProviderHostTooltip() {
      return {
        header: globalTranslate.pr_ProviderHostTooltip_header,
        description: globalTranslate.pr_ProviderHostTooltip_desc,
        list: [{
          term: globalTranslate.pr_ProviderHostTooltip_formats,
          definition: null
        }],
        list2: [globalTranslate.pr_ProviderHostTooltip_format_ip, globalTranslate.pr_ProviderHostTooltip_format_domain],
        list3: [{
          term: globalTranslate.pr_ProviderHostTooltip_outbound,
          definition: globalTranslate.pr_ProviderHostTooltip_outbound_desc
        }, {
          term: globalTranslate.pr_ProviderHostTooltip_none,
          definition: globalTranslate.pr_ProviderHostTooltip_none_desc
        }],
        note: globalTranslate.pr_ProviderHostTooltip_note
      };
    }
    /**
     * Get additional hosts tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for additional hosts field
     */

  }, {
    key: "getAdditionalHostsTooltip",
    value: function getAdditionalHostsTooltip() {
      return {
        header: globalTranslate.pr_AdditionalHostsTooltip_header,
        description: globalTranslate.pr_AdditionalHostsTooltip_desc,
        list: [{
          term: globalTranslate.pr_AdditionalHostsTooltip_purposes,
          definition: null
        }],
        list2: [globalTranslate.pr_AdditionalHostsTooltip_purpose_id, globalTranslate.pr_AdditionalHostsTooltip_purpose_multi, globalTranslate.pr_AdditionalHostsTooltip_purpose_security],
        list3: [{
          term: globalTranslate.pr_AdditionalHostsTooltip_use_cases,
          definition: null
        }],
        list4: [globalTranslate.pr_AdditionalHostsTooltip_use_geo, globalTranslate.pr_AdditionalHostsTooltip_use_backup, globalTranslate.pr_AdditionalHostsTooltip_use_cloud],
        list5: [{
          term: globalTranslate.pr_AdditionalHostsTooltip_formats,
          definition: null
        }],
        list6: [globalTranslate.pr_AdditionalHostsTooltip_format_ip, globalTranslate.pr_AdditionalHostsTooltip_format_subnet, globalTranslate.pr_AdditionalHostsTooltip_format_domain],
        note: globalTranslate.pr_AdditionalHostsTooltip_important,
        warning: {
          text: globalTranslate.pr_AdditionalHostsTooltip_trust
        }
      };
    }
    /**
     * Get DTMF mode tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for DTMF mode field
     */

  }, {
    key: "getDtmfModeTooltip",
    value: function getDtmfModeTooltip() {
      return {
        header: globalTranslate.pr_DTMFModeTooltip_header,
        description: globalTranslate.pr_DTMFModeTooltip_desc,
        list: [{
          term: globalTranslate.pr_DTMFModeTooltip_modes_header,
          definition: null
        }, {
          term: globalTranslate.pr_DTMFModeTooltip_auto,
          definition: globalTranslate.pr_DTMFModeTooltip_auto_desc
        }, {
          term: globalTranslate.pr_DTMFModeTooltip_inband,
          definition: globalTranslate.pr_DTMFModeTooltip_inband_desc
        }, {
          term: globalTranslate.pr_DTMFModeTooltip_info,
          definition: globalTranslate.pr_DTMFModeTooltip_info_desc
        }, {
          term: globalTranslate.pr_DTMFModeTooltip_rfc4733,
          definition: globalTranslate.pr_DTMFModeTooltip_rfc4733_desc
        }, {
          term: globalTranslate.pr_DTMFModeTooltip_auto_info,
          definition: globalTranslate.pr_DTMFModeTooltip_auto_info_desc
        }, {
          term: globalTranslate.pr_DTMFModeTooltip_usage_header,
          definition: null
        }],
        list2: [globalTranslate.pr_DTMFModeTooltip_usage_ivr, globalTranslate.pr_DTMFModeTooltip_usage_pin, globalTranslate.pr_DTMFModeTooltip_usage_conf, globalTranslate.pr_DTMFModeTooltip_usage_features],
        note: globalTranslate.pr_DTMFModeTooltip_recommendation_desc
      };
    }
    /**
     * Get CallerID source tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for CallerID source field
     */

  }, {
    key: "getCallerIdSourceTooltip",
    value: function getCallerIdSourceTooltip() {
      return {
        header: globalTranslate.pr_CallerIdSourceTooltip_header,
        description: globalTranslate.pr_CallerIdSourceTooltip_desc,
        list: [{
          term: globalTranslate.pr_CallerIdSourceTooltip_default,
          definition: globalTranslate.pr_CallerIdSourceTooltip_default_desc
        }, {
          term: globalTranslate.pr_CallerIdSourceTooltip_from,
          definition: globalTranslate.pr_CallerIdSourceTooltip_from_desc
        }, {
          term: globalTranslate.pr_CallerIdSourceTooltip_rpid,
          definition: globalTranslate.pr_CallerIdSourceTooltip_rpid_desc
        }, {
          term: globalTranslate.pr_CallerIdSourceTooltip_pai,
          definition: globalTranslate.pr_CallerIdSourceTooltip_pai_desc
        }, {
          term: globalTranslate.pr_CallerIdSourceTooltip_custom,
          definition: globalTranslate.pr_CallerIdSourceTooltip_custom_desc
        }],
        examples: ['Roistat: x-roistat-phone', 'Mango: Diversion']
      };
    }
    /**
     * Get DID source tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for DID source field
     */

  }, {
    key: "getDidSourceTooltip",
    value: function getDidSourceTooltip() {
      return {
        header: globalTranslate.pr_DidSourceTooltip_header,
        description: globalTranslate.pr_DidSourceTooltip_desc,
        list: [{
          term: globalTranslate.pr_DidSourceTooltip_default,
          definition: globalTranslate.pr_DidSourceTooltip_default_desc
        }, {
          term: globalTranslate.pr_DidSourceTooltip_to,
          definition: globalTranslate.pr_DidSourceTooltip_to_desc
        }, {
          term: globalTranslate.pr_DidSourceTooltip_diversion,
          definition: globalTranslate.pr_DidSourceTooltip_diversion_desc
        }, {
          term: globalTranslate.pr_DidSourceTooltip_custom,
          definition: globalTranslate.pr_DidSourceTooltip_custom_desc
        }]
      };
    }
    /**
     * Get custom header tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for custom header field
     */

  }, {
    key: "getCustomHeaderTooltip",
    value: function getCustomHeaderTooltip() {
      return {
        header: globalTranslate.pr_CustomHeaderTooltip_header,
        description: globalTranslate.pr_CustomHeaderTooltip_desc,
        examples: ['X-Caller-ID', 'X-Original-Number', 'x-roistat-phone']
      };
    }
    /**
     * Get parser regex tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for parser regex field
     */

  }, {
    key: "getParserRegexTooltip",
    value: function getParserRegexTooltip() {
      return {
        header: globalTranslate.pr_ParserRegexTooltip_header,
        description: globalTranslate.pr_ParserRegexTooltip_desc,
        examples: ['[0-9]+ - digits only', '[+]?[0-9]+ - digits with optional +', '[0-9]{7,15} - 7 to 15 digits']
      };
    }
    /**
     * Get CallerID/DID debug tooltip configuration
     * 
     * @private
     * @static
     * @returns {Object} Tooltip configuration for CallerID/DID debug field
     */

  }, {
    key: "getCallerIdDidDebugTooltip",
    value: function getCallerIdDidDebugTooltip() {
      return {
        header: globalTranslate.pr_CallerIdDidDebugTooltip_header,
        description: globalTranslate.pr_CallerIdDidDebugTooltip_desc,
        list: [{
          term: globalTranslate.pr_CallerIdDidDebugTooltip_purpose,
          definition: globalTranslate.pr_CallerIdDidDebugTooltip_purpose_desc
        }, {
          term: globalTranslate.pr_CallerIdDidDebugTooltip_what_logged,
          definition: null
        }],
        list2: [globalTranslate.pr_CallerIdDidDebugTooltip_original_values, globalTranslate.pr_CallerIdDidDebugTooltip_header_content, globalTranslate.pr_CallerIdDidDebugTooltip_extracted_values, globalTranslate.pr_CallerIdDidDebugTooltip_final_values],
        list3: [{
          term: globalTranslate.pr_CallerIdDidDebugTooltip_where_to_find,
          definition: null
        }],
        list4: [globalTranslate.pr_CallerIdDidDebugTooltip_asterisk_console, globalTranslate.pr_CallerIdDidDebugTooltip_system_logs, globalTranslate.pr_CallerIdDidDebugTooltip_web_interface],
        list5: [{
          term: globalTranslate.pr_CallerIdDidDebugTooltip_when_to_use,
          definition: null
        }],
        list6: [globalTranslate.pr_CallerIdDidDebugTooltip_wrong_callerid, globalTranslate.pr_CallerIdDidDebugTooltip_wrong_did, globalTranslate.pr_CallerIdDidDebugTooltip_custom_headers, globalTranslate.pr_CallerIdDidDebugTooltip_provider_testing],
        warning: {
          text: globalTranslate.pr_CallerIdDidDebugTooltip_warning
        }
      };
    }
  }]);

  return ProviderSipTooltipManager;
}(ProviderTooltipManager); // Export for use in other modules


if (typeof module !== 'undefined' && module.exports) {
  module.exports = ProviderSipTooltipManager;
}
//# sourceMappingURL=data:application/json;charset=utf-8;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbIi4uLy4uL3NyYy9Qcm92aWRlcnMvcHJvdmlkZXItc2lwLXRvb2x0aXAtbWFuYWdlci5qcyJdLCJuYW1lcyI6WyJQcm92aWRlclNpcFRvb2x0aXBNYW5hZ2VyIiwiRXJyb3IiLCJnZXRPdXRib3VuZFByb3h5VG9vbHRpcCIsImdldFRyYW5zcG9ydFByb3RvY29sVG9vbHRpcCIsImdldFF1YWxpZnlTZXNzaW9uVG9vbHRpcCIsImdldEZyb21SZWRlZmluaXRpb25Ub29sdGlwIiwiZ2V0U2lwUG9ydFRvb2x0aXAiLCJnZXRNYW51YWxBdHRyaWJ1dGVzVG9vbHRpcCIsImdldFByb3ZpZGVySG9zdFRvb2x0aXAiLCJnZXRBZGRpdGlvbmFsSG9zdHNUb29sdGlwIiwiZ2V0RHRtZk1vZGVUb29sdGlwIiwiZ2V0Q2FsbGVySWRTb3VyY2VUb29sdGlwIiwiZ2V0RGlkU291cmNlVG9vbHRpcCIsImdldEN1c3RvbUhlYWRlclRvb2x0aXAiLCJnZXRQYXJzZXJSZWdleFRvb2x0aXAiLCJnZXRDYWxsZXJJZERpZERlYnVnVG9vbHRpcCIsImhlYWRlciIsImdsb2JhbFRyYW5zbGF0ZSIsInByX091dGJvdW5kUHJveHlUb29sdGlwX2hlYWRlciIsImRlc2NyaXB0aW9uIiwicHJfT3V0Ym91bmRQcm94eVRvb2x0aXBfZGVzYyIsImxpc3QiLCJ0ZXJtIiwicHJfT3V0Ym91bmRQcm94eVRvb2x0aXBfZm9ybWF0IiwiZGVmaW5pdGlvbiIsInByX091dGJvdW5kUHJveHlUb29sdGlwX2Zvcm1hdF9leGFtcGxlcyIsInByX091dGJvdW5kUHJveHlUb29sdGlwX3VzYWdlIiwicHJfT3V0Ym91bmRQcm94eVRvb2x0aXBfdXNhZ2VfZGVzYyIsInByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF9oZWFkZXIiLCJwcl9UcmFuc3BvcnRQcm90b2NvbFRvb2x0aXBfZGVzYyIsInByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF9wcm90b2NvbHNfaGVhZGVyIiwicHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX3VkcF90Y3AiLCJwcl9UcmFuc3BvcnRQcm90b2NvbFRvb2x0aXBfdWRwX3RjcF9kZXNjIiwicHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX3VkcCIsInByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF91ZHBfZGVzYyIsInByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF90Y3AiLCJwcl9UcmFuc3BvcnRQcm90b2NvbFRvb2x0aXBfdGNwX2Rlc2MiLCJwcl9UcmFuc3BvcnRQcm90b2NvbFRvb2x0aXBfdGxzIiwicHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX3Rsc19kZXNjIiwicHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX2lwdjYiLCJwcl9UcmFuc3BvcnRQcm90b2NvbFRvb2x0aXBfaXB2Nl9kZXNjIiwicHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX3JlY29tbWVuZGF0aW9uc19oZWFkZXIiLCJsaXN0MiIsInByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF9yZWNfY29tcGF0aWJpbGl0eSIsInByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF9yZWNfc2VjdXJpdHkiLCJwcl9UcmFuc3BvcnRQcm90b2NvbFRvb2x0aXBfcmVjX3Byb3ZpZGVyIiwicHJfUXVhbGlmeVNlc3Npb25Ub29sdGlwX2hlYWRlciIsInByX1F1YWxpZnlTZXNzaW9uVG9vbHRpcF9kZXNjIiwicHJfUXVhbGlmeVNlc3Npb25Ub29sdGlwX3B1cnBvc2UiLCJwcl9RdWFsaWZ5U2Vzc2lvblRvb2x0aXBfcHVycG9zZV9kZXNjIiwicHJfUXVhbGlmeVNlc3Npb25Ub29sdGlwX3JlY29tbWVuZGF0aW9uIiwicHJfUXVhbGlmeVNlc3Npb25Ub29sdGlwX3JlY29tbWVuZGF0aW9uX2Rlc2MiLCJwcl9Gcm9tUmVkZWZpbml0aW9uVG9vbHRpcF9oZWFkZXIiLCJ3YXJuaW5nIiwidGV4dCIsInByX0Zyb21SZWRlZmluaXRpb25Ub29sdGlwX3dhcm5pbmciLCJwcl9Gcm9tUmVkZWZpbml0aW9uVG9vbHRpcF91c2VyIiwicHJfRnJvbVJlZGVmaW5pdGlvblRvb2x0aXBfdXNlcl9kZXNjIiwicHJfRnJvbVJlZGVmaW5pdGlvblRvb2x0aXBfZG9tYWluIiwicHJfRnJvbVJlZGVmaW5pdGlvblRvb2x0aXBfZG9tYWluX2Rlc2MiLCJwcl9Gcm9tUmVkZWZpbml0aW9uVG9vbHRpcF91c2FnZSIsInByX0Zyb21SZWRlZmluaXRpb25Ub29sdGlwX3VzYWdlX2Rlc2MiLCJwcl9TSVBQb3J0VG9vbHRpcF9oZWFkZXIiLCJwcl9TSVBQb3J0VG9vbHRpcF9kZXNjIiwicHJfU0lQUG9ydFRvb2x0aXBfZGVmYXVsdCIsInByX1NJUFBvcnRUb29sdGlwX2RlZmF1bHRfdmFsdWUiLCJwcl9TSVBQb3J0VG9vbHRpcF9zdGFuZGFyZF9wb3J0cyIsInByX1NJUFBvcnRUb29sdGlwX3BvcnRfNTA2MCIsInByX1NJUFBvcnRUb29sdGlwX3BvcnRfNTA2MF9kZXNjIiwicHJfU0lQUG9ydFRvb2x0aXBfcG9ydF81MDYxIiwicHJfU0lQUG9ydFRvb2x0aXBfcG9ydF81MDYxX2Rlc2MiLCJwcl9TSVBQb3J0VG9vbHRpcF9zcnYiLCJwcl9TSVBQb3J0VG9vbHRpcF9zcnZfZGVzYyIsIm5vdGUiLCJwcl9TSVBQb3J0VG9vbHRpcF9ub3RlIiwicHJfTWFudWFsQXR0cmlidXRlc1Rvb2x0aXBfaGVhZGVyIiwicHJfTWFudWFsQXR0cmlidXRlc1Rvb2x0aXBfZGVzYyIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2Zvcm1hdCIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2Zvcm1hdF9kZXNjIiwicHJfTWFudWFsQXR0cmlidXRlc1Rvb2x0aXBfZXhhbXBsZXNfaGVhZGVyIiwiZXhhbXBsZXMiLCJsaXN0MyIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2NvbW1vbl9wYXJhbXMiLCJwcl9NYW51YWxBdHRyaWJ1dGVzVG9vbHRpcF9jb250YWN0X3VzZXIiLCJwcl9NYW51YWxBdHRyaWJ1dGVzVG9vbHRpcF9jb250YWN0X3VzZXJfZGVzYyIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2RpcmVjdF9tZWRpYSIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2RpcmVjdF9tZWRpYV9kZXNjIiwicHJfTWFudWFsQXR0cmlidXRlc1Rvb2x0aXBfcnRwX3N5bW1ldHJpYyIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX3J0cF9zeW1tZXRyaWNfZGVzYyIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX3RpbWVycyIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX3RpbWVyc19kZXNjIiwicHJfTWFudWFsQXR0cmlidXRlc1Rvb2x0aXBfc2V0X3ZhciIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX3NldF92YXJfZGVzYyIsInByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX3dhcm5pbmciLCJwcl9Qcm92aWRlckhvc3RUb29sdGlwX2hlYWRlciIsInByX1Byb3ZpZGVySG9zdFRvb2x0aXBfZGVzYyIsInByX1Byb3ZpZGVySG9zdFRvb2x0aXBfZm9ybWF0cyIsInByX1Byb3ZpZGVySG9zdFRvb2x0aXBfZm9ybWF0X2lwIiwicHJfUHJvdmlkZXJIb3N0VG9vbHRpcF9mb3JtYXRfZG9tYWluIiwicHJfUHJvdmlkZXJIb3N0VG9vbHRpcF9vdXRib3VuZCIsInByX1Byb3ZpZGVySG9zdFRvb2x0aXBfb3V0Ym91bmRfZGVzYyIsInByX1Byb3ZpZGVySG9zdFRvb2x0aXBfbm9uZSIsInByX1Byb3ZpZGVySG9zdFRvb2x0aXBfbm9uZV9kZXNjIiwicHJfUHJvdmlkZXJIb3N0VG9vbHRpcF9ub3RlIiwicHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9oZWFkZXIiLCJwcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX2Rlc2MiLCJwcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX3B1cnBvc2VzIiwicHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9wdXJwb3NlX2lkIiwicHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9wdXJwb3NlX211bHRpIiwicHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9wdXJwb3NlX3NlY3VyaXR5IiwicHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF91c2VfY2FzZXMiLCJsaXN0NCIsInByX0FkZGl0aW9uYWxIb3N0c1Rvb2x0aXBfdXNlX2dlbyIsInByX0FkZGl0aW9uYWxIb3N0c1Rvb2x0aXBfdXNlX2JhY2t1cCIsInByX0FkZGl0aW9uYWxIb3N0c1Rvb2x0aXBfdXNlX2Nsb3VkIiwibGlzdDUiLCJwcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX2Zvcm1hdHMiLCJsaXN0NiIsInByX0FkZGl0aW9uYWxIb3N0c1Rvb2x0aXBfZm9ybWF0X2lwIiwicHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9mb3JtYXRfc3VibmV0IiwicHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9mb3JtYXRfZG9tYWluIiwicHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9pbXBvcnRhbnQiLCJwcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX3RydXN0IiwicHJfRFRNRk1vZGVUb29sdGlwX2hlYWRlciIsInByX0RUTUZNb2RlVG9vbHRpcF9kZXNjIiwicHJfRFRNRk1vZGVUb29sdGlwX21vZGVzX2hlYWRlciIsInByX0RUTUZNb2RlVG9vbHRpcF9hdXRvIiwicHJfRFRNRk1vZGVUb29sdGlwX2F1dG9fZGVzYyIsInByX0RUTUZNb2RlVG9vbHRpcF9pbmJhbmQiLCJwcl9EVE1GTW9kZVRvb2x0aXBfaW5iYW5kX2Rlc2MiLCJwcl9EVE1GTW9kZVRvb2x0aXBfaW5mbyIsInByX0RUTUZNb2RlVG9vbHRpcF9pbmZvX2Rlc2MiLCJwcl9EVE1GTW9kZVRvb2x0aXBfcmZjNDczMyIsInByX0RUTUZNb2RlVG9vbHRpcF9yZmM0NzMzX2Rlc2MiLCJwcl9EVE1GTW9kZVRvb2x0aXBfYXV0b19pbmZvIiwicHJfRFRNRk1vZGVUb29sdGlwX2F1dG9faW5mb19kZXNjIiwicHJfRFRNRk1vZGVUb29sdGlwX3VzYWdlX2hlYWRlciIsInByX0RUTUZNb2RlVG9vbHRpcF91c2FnZV9pdnIiLCJwcl9EVE1GTW9kZVRvb2x0aXBfdXNhZ2VfcGluIiwicHJfRFRNRk1vZGVUb29sdGlwX3VzYWdlX2NvbmYiLCJwcl9EVE1GTW9kZVRvb2x0aXBfdXNhZ2VfZmVhdHVyZXMiLCJwcl9EVE1GTW9kZVRvb2x0aXBfcmVjb21tZW5kYXRpb25fZGVzYyIsInByX0NhbGxlcklkU291cmNlVG9vbHRpcF9oZWFkZXIiLCJwcl9DYWxsZXJJZFNvdXJjZVRvb2x0aXBfZGVzYyIsInByX0NhbGxlcklkU291cmNlVG9vbHRpcF9kZWZhdWx0IiwicHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX2RlZmF1bHRfZGVzYyIsInByX0NhbGxlcklkU291cmNlVG9vbHRpcF9mcm9tIiwicHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX2Zyb21fZGVzYyIsInByX0NhbGxlcklkU291cmNlVG9vbHRpcF9ycGlkIiwicHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX3JwaWRfZGVzYyIsInByX0NhbGxlcklkU291cmNlVG9vbHRpcF9wYWkiLCJwcl9DYWxsZXJJZFNvdXJjZVRvb2x0aXBfcGFpX2Rlc2MiLCJwcl9DYWxsZXJJZFNvdXJjZVRvb2x0aXBfY3VzdG9tIiwicHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX2N1c3RvbV9kZXNjIiwicHJfRGlkU291cmNlVG9vbHRpcF9oZWFkZXIiLCJwcl9EaWRTb3VyY2VUb29sdGlwX2Rlc2MiLCJwcl9EaWRTb3VyY2VUb29sdGlwX2RlZmF1bHQiLCJwcl9EaWRTb3VyY2VUb29sdGlwX2RlZmF1bHRfZGVzYyIsInByX0RpZFNvdXJjZVRvb2x0aXBfdG8iLCJwcl9EaWRTb3VyY2VUb29sdGlwX3RvX2Rlc2MiLCJwcl9EaWRTb3VyY2VUb29sdGlwX2RpdmVyc2lvbiIsInByX0RpZFNvdXJjZVRvb2x0aXBfZGl2ZXJzaW9uX2Rlc2MiLCJwcl9EaWRTb3VyY2VUb29sdGlwX2N1c3RvbSIsInByX0RpZFNvdXJjZVRvb2x0aXBfY3VzdG9tX2Rlc2MiLCJwcl9DdXN0b21IZWFkZXJUb29sdGlwX2hlYWRlciIsInByX0N1c3RvbUhlYWRlclRvb2x0aXBfZGVzYyIsInByX1BhcnNlclJlZ2V4VG9vbHRpcF9oZWFkZXIiLCJwcl9QYXJzZXJSZWdleFRvb2x0aXBfZGVzYyIsInByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX2hlYWRlciIsInByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX2Rlc2MiLCJwcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9wdXJwb3NlIiwicHJfQ2FsbGVySWREaWREZWJ1Z1Rvb2x0aXBfcHVycG9zZV9kZXNjIiwicHJfQ2FsbGVySWREaWREZWJ1Z1Rvb2x0aXBfd2hhdF9sb2dnZWQiLCJwcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9vcmlnaW5hbF92YWx1ZXMiLCJwcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9oZWFkZXJfY29udGVudCIsInByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX2V4dHJhY3RlZF92YWx1ZXMiLCJwcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9maW5hbF92YWx1ZXMiLCJwcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF93aGVyZV90b19maW5kIiwicHJfQ2FsbGVySWREaWREZWJ1Z1Rvb2x0aXBfYXN0ZXJpc2tfY29uc29sZSIsInByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX3N5c3RlbV9sb2dzIiwicHJfQ2FsbGVySWREaWREZWJ1Z1Rvb2x0aXBfd2ViX2ludGVyZmFjZSIsInByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX3doZW5fdG9fdXNlIiwicHJfQ2FsbGVySWREaWREZWJ1Z1Rvb2x0aXBfd3JvbmdfY2FsbGVyaWQiLCJwcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF93cm9uZ19kaWQiLCJwcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9jdXN0b21faGVhZGVycyIsInByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX3Byb3ZpZGVyX3Rlc3RpbmciLCJwcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF93YXJuaW5nIiwiUHJvdmlkZXJUb29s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YixDQXpCSjtBQThCSGpFLFFBQUFBLEtBQUssRUFBRSxDQUNIO0FBQ0k3RixVQUFBQSxJQUFJLEVBQUVMLGVBQWUsQ0FBQ29LLHNDQUQxQjtBQUVJN0osVUFBQUEsVUFBVSxFQUFFO0FBRmhCLFNBREcsQ0E5Qko7QUFvQ0g2RixRQUFBQSxLQUFLLEVBQUUsQ0FDSHBHLGVBQWUsQ0FBQ3FLLHlDQURiLEVBRUhySyxlQUFlLENBQUNzSyxvQ0FGYixFQUdIdEssZUFBZSxDQUFDdUsseUNBSGIsRUFJSHZLLGVBQWUsQ0FBQ3dLLDJDQUpiLENBcENKO0FBMENIcEksUUFBQUEsT0FBTyxFQUFFO0FBQ0xDLFVBQUFBLElBQUksRUFBRXJDLGVBQWUsQ0FBQ3lLO0FBRGpCO0FBMUNOLE9BQVA7QUE4Q0g7Ozs7RUFqa0JtQ0Msc0IsR0Fxa0J4Qzs7O0FBQ0EsSUFBSSxPQUFPQyxNQUFQLEtBQWtCLFdBQWxCLElBQWlDQSxNQUFNLENBQUNDLE9BQTVDLEVBQXFEO0FBQ2pERCxFQUFBQSxNQUFNLENBQUNDLE9BQVAsR0FBaUI3TCx5QkFBakI7QUFDSCIsInNvdXJjZXNDb250ZW50IjpbIi8qXG4gKiBNaWtvUEJYIC0gZnJlZSBwaG9uZSBzeXN0ZW0gZm9yIHNtYWxsIGJ1c2luZXNzXG4gKiBDb3B5cmlnaHQgwqkgMjAxNy0yMDI1IEFsZXhleSBQb3J0bm92IGFuZCBOaWtvbGF5IEJla2V0b3ZcbiAqXG4gKiBUaGlzIHByb2dyYW0gaXMgZnJlZSBzb2Z0d2FyZTogeW91IGNhbiByZWRpc3RyaWJ1dGUgaXQgYW5kL29yIG1vZGlmeVxuICogaXQgdW5kZXIgdGhlIHRlcm1zIG9mIHRoZSBHTlUgR2VuZXJhbCBQdWJsaWMgTGljZW5zZSBhcyBwdWJsaXNoZWQgYnlcbiAqIHRoZSBGcmVlIFNvZnR3YXJlIEZvdW5kYXRpb247IGVpdGhlciB2ZXJzaW9uIDMgb2YgdGhlIExpY2Vuc2UsIG9yXG4gKiAoYXQgeW91ciBvcHRpb24pIGFueSBsYXRlciB2ZXJzaW9uLlxuICpcbiAqIFRoaXMgcHJvZ3JhbSBpcyBkaXN0cmlidXRlZCBpbiB0aGUgaG9wZSB0aGF0IGl0IHdpbGwgYmUgdXNlZnVsLFxuICogYnV0IFdJVEhPVVQgQU5ZIFdBUlJBTlRZOyB3aXRob3V0IGV2ZW4gdGhlIGltcGxpZWQgd2FycmFudHkgb2ZcbiAqIE1FUkNIQU5UQUJJTElUWSBvciBGSVRORVNTIEZPUiBBIFBBUlRJQ1VMQVIgUFVSUE9TRS4gIFNlZSB0aGVcbiAqIEdOVSBHZW5lcmFsIFB1YmxpYyBMaWNlbnNlIGZvciBtb3JlIGRldGFpbHMuXG4gKlxuICogWW91IHNob3VsZCBoYXZlIHJlY2VpdmVkIGEgY29weSBvZiB0aGUgR05VIEdlbmVyYWwgUHVibGljIExpY2Vuc2UgYWxvbmcgd2l0aCB0aGlzIHByb2dyYW0uXG4gKiBJZiBub3QsIHNlZSA8aHR0cHM6Ly93d3cuZ251Lm9yZy9saWNlbnNlcy8+LlxuICovXG5cbi8qIGdsb2JhbCBnbG9iYWxUcmFuc2xhdGUsIFRvb2x0aXBCdWlsZGVyLCBQcm92aWRlclRvb2x0aXBNYW5hZ2VyICovXG5cbi8qKlxuICogUHJvdmlkZXJTaXBUb29sdGlwTWFuYWdlciAtIFNwZWNpYWxpemVkIHRvb2x0aXAgbWFuYWdlbWVudCBmb3IgU0lQIHByb3ZpZGVyc1xuICogXG4gKiBUaGlzIGNsYXNzIGV4dGVuZHMgdGhlIGJhc2UgUHJvdmlkZXJUb29sdGlwTWFuYWdlciB0byBwcm92aWRlIFNJUC1zcGVjaWZpY1xuICogdG9vbHRpcCBjb25maWd1cmF0aW9ucy4gSXQgY29tYmluZXMgY29tbW9uIHByb3ZpZGVyIHRvb2x0aXBzIHdpdGggU0lQLXNwZWNpZmljXG4gKiBmaWVsZCB0b29sdGlwcyBmb3IgY29tcHJlaGVuc2l2ZSBmb3JtIGd1aWRhbmNlLlxuICogXG4gKiBGZWF0dXJlczpcbiAqIC0gSW5oZXJpdHMgY29tbW9uIHByb3ZpZGVyIHRvb2x0aXAgZnVuY3Rpb25hbGl0eVxuICogLSBTSVAtc3BlY2lmaWMgdG9vbHRpcCBjb25maWd1cmF0aW9ucyAoQ2FsbGVySUQvRElELCBEVE1GLCB0cmFuc3BvcnQsIGV0Yy4pXG4gKiAtIEludGVncmF0aW9uIHdpdGggZXhpc3RpbmcgVG9vbHRpcEJ1aWxkZXJcbiAqIC0gQ29uc2lzdGVudCBlcnJvciBoYW5kbGluZyBhbmQgdmFsaWRhdGlvblxuICogXG4gKiBAY2xhc3MgUHJvdmlkZXJTaXBUb29sdGlwTWFuYWdlclxuICogQGV4dGVuZHMgUHJvdmlkZXJUb29sdGlwTWFuYWdlclxuICovXG5jbGFzcyBQcm92aWRlclNpcFRvb2x0aXBNYW5hZ2VyIGV4dGVuZHMgUHJvdmlkZXJUb29sdGlwTWFuYWdlciB7XG4gICAgLyoqXG4gICAgICogUHJpdmF0ZSBjb25zdHJ1Y3RvciB0byBwcmV2ZW50IGluc3RhbnRpYXRpb25cbiAgICAgKiBUaGlzIGNsYXNzIHVzZXMgc3RhdGljIG1ldGhvZHMgZm9yIHV0aWxpdHkgZnVuY3Rpb25hbGl0eVxuICAgICAqL1xuICAgIGNvbnN0cnVjdG9yKCkge1xuICAgICAgICBzdXBlcigpO1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoJ1Byb3ZpZGVyU2lwVG9vbHRpcE1hbmFnZXIgaXMgYSBzdGF0aWMgY2xhc3MgYW5kIGNhbm5vdCBiZSBpbnN0YW50aWF0ZWQnKTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBHZXQgU0lQLXNwZWNpZmljIHRvb2x0aXAgY29uZmlndXJhdGlvbnNcbiAgICAgKiBcbiAgICAgKiBUaGlzIG1ldGhvZCBpbXBsZW1lbnRzIHRoZSBhYnN0cmFjdCBtZXRob2QgZnJvbSBQcm92aWRlclRvb2x0aXBNYW5hZ2VyXG4gICAgICogYW5kIHByb3ZpZGVzIGFsbCBTSVAtc3BlY2lmaWMgdG9vbHRpcCBjb25maWd1cmF0aW9ucy5cbiAgICAgKiBcbiAgICAgKiBAc3RhdGljXG4gICAgICogQHJldHVybnMge09iamVjdH0gU0lQLXNwZWNpZmljIHRvb2x0aXAgY29uZmlndXJhdGlvbnNcbiAgICAgKi9cbiAgICBzdGF0aWMgZ2V0UHJvdmlkZXJTcGVjaWZpY0NvbmZpZ3VyYXRpb25zKCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgJ291dGJvdW5kX3Byb3h5JzogdGhpcy5nZXRPdXRib3VuZFByb3h5VG9vbHRpcCgpLFxuICAgICAgICAgICAgJ3RyYW5zcG9ydF9wcm90b2NvbCc6IHRoaXMuZ2V0VHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwKCksXG4gICAgICAgICAgICAncXVhbGlmeV9zZXNzaW9uJzogdGhpcy5nZXRRdWFsaWZ5U2Vzc2lvblRvb2x0aXAoKSxcbiAgICAgICAgICAgICdmcm9tX3JlZGVmaW5pdGlvbic6IHRoaXMuZ2V0RnJvbVJlZGVmaW5pdGlvblRvb2x0aXAoKSxcbiAgICAgICAgICAgICdzaXBfcG9ydCc6IHRoaXMuZ2V0U2lwUG9ydFRvb2x0aXAoKSxcbiAgICAgICAgICAgICdtYW51YWxfYXR0cmlidXRlcyc6IHRoaXMuZ2V0TWFudWFsQXR0cmlidXRlc1Rvb2x0aXAoKSxcbiAgICAgICAgICAgICdwcm92aWRlcl9ob3N0JzogdGhpcy5nZXRQcm92aWRlckhvc3RUb29sdGlwKCksXG4gICAgICAgICAgICAnYWRkaXRpb25hbF9ob3N0cyc6IHRoaXMuZ2V0QWRkaXRpb25hbEhvc3RzVG9vbHRpcCgpLFxuICAgICAgICAgICAgJ2R0bWZfbW9kZSc6IHRoaXMuZ2V0RHRtZk1vZGVUb29sdGlwKCksXG4gICAgICAgICAgICAnY2lkX3NvdXJjZSc6IHRoaXMuZ2V0Q2FsbGVySWRTb3VyY2VUb29sdGlwKCksXG4gICAgICAgICAgICAnZGlkX3NvdXJjZSc6IHRoaXMuZ2V0RGlkU291cmNlVG9vbHRpcCgpLFxuICAgICAgICAgICAgJ2NpZF9jdXN0b21faGVhZGVyJzogdGhpcy5nZXRDdXN0b21IZWFkZXJUb29sdGlwKCksXG4gICAgICAgICAgICAnZGlkX2N1c3RvbV9oZWFkZXInOiB0aGlzLmdldEN1c3RvbUhlYWRlclRvb2x0aXAoKSxcbiAgICAgICAgICAgICdjaWRfcGFyc2VyX3JlZ2V4JzogdGhpcy5nZXRQYXJzZXJSZWdleFRvb2x0aXAoKSxcbiAgICAgICAgICAgICdkaWRfcGFyc2VyX3JlZ2V4JzogdGhpcy5nZXRQYXJzZXJSZWdleFRvb2x0aXAoKSxcbiAgICAgICAgICAgICdjYWxsZXJpZF9kaWRfZGVidWcnOiB0aGlzLmdldENhbGxlcklkRGlkRGVidWdUb29sdGlwKClcbiAgICAgICAgfTtcbiAgICB9XG5cblxuICAgIC8qKlxuICAgICAqIEdldCBvdXRib3VuZCBwcm94eSB0b29sdGlwIGNvbmZpZ3VyYXRpb25cbiAgICAgKiBcbiAgICAgKiBAcHJpdmF0ZVxuICAgICAqIEBzdGF0aWNcbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUb29sdGlwIGNvbmZpZ3VyYXRpb24gZm9yIG91dGJvdW5kIHByb3h5IGZpZWxkXG4gICAgICovXG4gICAgc3RhdGljIGdldE91dGJvdW5kUHJveHlUb29sdGlwKCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgaGVhZGVyOiBnbG9iYWxUcmFuc2xhdGUucHJfT3V0Ym91bmRQcm94eVRvb2x0aXBfaGVhZGVyLFxuICAgICAgICAgICAgZGVzY3JpcHRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9PdXRib3VuZFByb3h5VG9vbHRpcF9kZXNjLFxuICAgICAgICAgICAgbGlzdDogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX091dGJvdW5kUHJveHlUb29sdGlwX2Zvcm1hdCxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX091dGJvdW5kUHJveHlUb29sdGlwX2Zvcm1hdF9leGFtcGxlc1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfT3V0Ym91bmRQcm94eVRvb2x0aXBfdXNhZ2UsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9PdXRib3VuZFByb3h5VG9vbHRpcF91c2FnZV9kZXNjXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXVxuICAgICAgICB9O1xuICAgIH1cblxuICAgIC8qKlxuICAgICAqIEdldCB0cmFuc3BvcnQgcHJvdG9jb2wgdG9vbHRpcCBjb25maWd1cmF0aW9uXG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAc3RhdGljXG4gICAgICogQHJldHVybnMge09iamVjdH0gVG9vbHRpcCBjb25maWd1cmF0aW9uIGZvciB0cmFuc3BvcnQgcHJvdG9jb2wgZmllbGRcbiAgICAgKi9cbiAgICBzdGF0aWMgZ2V0VHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwKCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgaGVhZGVyOiBnbG9iYWxUcmFuc2xhdGUucHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX2hlYWRlcixcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX2Rlc2MsXG4gICAgICAgICAgICBsaXN0OiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX3Byb3RvY29sc19oZWFkZXIsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IG51bGxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF91ZHBfdGNwLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX3VkcF90Y3BfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX3VkcCxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF91ZHBfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX3RjcCxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF90Y3BfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX3RscyxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF90bHNfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfVHJhbnNwb3J0UHJvdG9jb2xUb29sdGlwX2lwdjYsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9UcmFuc3BvcnRQcm90b2NvbFRvb2x0aXBfaXB2Nl9kZXNjXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9UcmFuc3BvcnRQcm90b2NvbFRvb2x0aXBfcmVjb21tZW5kYXRpb25zX2hlYWRlcixcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogbnVsbFxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0MjogW1xuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9UcmFuc3BvcnRQcm90b2NvbFRvb2x0aXBfcmVjX2NvbXBhdGliaWxpdHksXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF9yZWNfc2VjdXJpdHksXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX1RyYW5zcG9ydFByb3RvY29sVG9vbHRpcF9yZWNfcHJvdmlkZXJcbiAgICAgICAgICAgIF1cbiAgICAgICAgfTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBHZXQgcXVhbGlmeSBzZXNzaW9uIHRvb2x0aXAgY29uZmlndXJhdGlvblxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHN0YXRpY1xuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRvb2x0aXAgY29uZmlndXJhdGlvbiBmb3IgcXVhbGlmeSBzZXNzaW9uIGZpZWxkXG4gICAgICovXG4gICAgc3RhdGljIGdldFF1YWxpZnlTZXNzaW9uVG9vbHRpcCgpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGhlYWRlcjogZ2xvYmFsVHJhbnNsYXRlLnByX1F1YWxpZnlTZXNzaW9uVG9vbHRpcF9oZWFkZXIsXG4gICAgICAgICAgICBkZXNjcmlwdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX1F1YWxpZnlTZXNzaW9uVG9vbHRpcF9kZXNjLFxuICAgICAgICAgICAgbGlzdDogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX1F1YWxpZnlTZXNzaW9uVG9vbHRpcF9wdXJwb3NlLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfUXVhbGlmeVNlc3Npb25Ub29sdGlwX3B1cnBvc2VfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfUXVhbGlmeVNlc3Npb25Ub29sdGlwX3JlY29tbWVuZGF0aW9uLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfUXVhbGlmeVNlc3Npb25Ub29sdGlwX3JlY29tbWVuZGF0aW9uX2Rlc2NcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdXG4gICAgICAgIH07XG4gICAgfVxuXG4gICAgLyoqXG4gICAgICogR2V0IGZyb20gcmVkZWZpbml0aW9uIHRvb2x0aXAgY29uZmlndXJhdGlvblxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHN0YXRpY1xuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRvb2x0aXAgY29uZmlndXJhdGlvbiBmb3IgZnJvbSByZWRlZmluaXRpb24gZmllbGRcbiAgICAgKi9cbiAgICBzdGF0aWMgZ2V0RnJvbVJlZGVmaW5pdGlvblRvb2x0aXAoKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICBoZWFkZXI6IGdsb2JhbFRyYW5zbGF0ZS5wcl9Gcm9tUmVkZWZpbml0aW9uVG9vbHRpcF9oZWFkZXIsXG4gICAgICAgICAgICB3YXJuaW5nOiB7XG4gICAgICAgICAgICAgICAgdGV4dDogZ2xvYmFsVHJhbnNsYXRlLnByX0Zyb21SZWRlZmluaXRpb25Ub29sdGlwX3dhcm5pbmdcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICBsaXN0OiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfRnJvbVJlZGVmaW5pdGlvblRvb2x0aXBfdXNlcixcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0Zyb21SZWRlZmluaXRpb25Ub29sdGlwX3VzZXJfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfRnJvbVJlZGVmaW5pdGlvblRvb2x0aXBfZG9tYWluLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfRnJvbVJlZGVmaW5pdGlvblRvb2x0aXBfZG9tYWluX2Rlc2NcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX0Zyb21SZWRlZmluaXRpb25Ub29sdGlwX3VzYWdlLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfRnJvbVJlZGVmaW5pdGlvblRvb2x0aXBfdXNhZ2VfZGVzY1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIF1cbiAgICAgICAgfTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBHZXQgU0lQIHBvcnQgdG9vbHRpcCBjb25maWd1cmF0aW9uXG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAc3RhdGljXG4gICAgICogQHJldHVybnMge09iamVjdH0gVG9vbHRpcCBjb25maWd1cmF0aW9uIGZvciBTSVAgcG9ydCBmaWVsZFxuICAgICAqL1xuICAgIHN0YXRpYyBnZXRTaXBQb3J0VG9vbHRpcCgpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGhlYWRlcjogZ2xvYmFsVHJhbnNsYXRlLnByX1NJUFBvcnRUb29sdGlwX2hlYWRlcixcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfU0lQUG9ydFRvb2x0aXBfZGVzYyxcbiAgICAgICAgICAgIGxpc3Q6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9TSVBQb3J0VG9vbHRpcF9kZWZhdWx0LFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfU0lQUG9ydFRvb2x0aXBfZGVmYXVsdF92YWx1ZVxuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfU0lQUG9ydFRvb2x0aXBfc3RhbmRhcmRfcG9ydHMsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IG51bGxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX1NJUFBvcnRUb29sdGlwX3BvcnRfNTA2MCxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX1NJUFBvcnRUb29sdGlwX3BvcnRfNTA2MF9kZXNjXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9TSVBQb3J0VG9vbHRpcF9wb3J0XzUwNjEsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9TSVBQb3J0VG9vbHRpcF9wb3J0XzUwNjFfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfU0lQUG9ydFRvb2x0aXBfc3J2LFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfU0lQUG9ydFRvb2x0aXBfc3J2X2Rlc2NcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgbm90ZTogZ2xvYmFsVHJhbnNsYXRlLnByX1NJUFBvcnRUb29sdGlwX25vdGVcbiAgICAgICAgfTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBHZXQgbWFudWFsIGF0dHJpYnV0ZXMgdG9vbHRpcCBjb25maWd1cmF0aW9uXG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAc3RhdGljXG4gICAgICogQHJldHVybnMge09iamVjdH0gVG9vbHRpcCBjb25maWd1cmF0aW9uIGZvciBtYW51YWwgYXR0cmlidXRlcyBmaWVsZFxuICAgICAqL1xuICAgIHN0YXRpYyBnZXRNYW51YWxBdHRyaWJ1dGVzVG9vbHRpcCgpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGhlYWRlcjogZ2xvYmFsVHJhbnNsYXRlLnByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2hlYWRlcixcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfTWFudWFsQXR0cmlidXRlc1Rvb2x0aXBfZGVzYyxcbiAgICAgICAgICAgIGxpc3Q6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9NYW51YWxBdHRyaWJ1dGVzVG9vbHRpcF9mb3JtYXQsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9NYW51YWxBdHRyaWJ1dGVzVG9vbHRpcF9mb3JtYXRfZGVzY1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0MjogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2V4YW1wbGVzX2hlYWRlcixcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogbnVsbFxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBleGFtcGxlczogW1xuICAgICAgICAgICAgICAgICdbZW5kcG9pbnRdJyxcbiAgICAgICAgICAgICAgICAnY29udGFjdF91c2VyPTIzMScsXG4gICAgICAgICAgICAgICAgJ2RpcmVjdF9tZWRpYT1ubycsXG4gICAgICAgICAgICAgICAgJ3J0cF9zeW1tZXRyaWM9bm8nLFxuICAgICAgICAgICAgICAgICd0aW1lcnM9MTAnLFxuICAgICAgICAgICAgICAgICdtYXhfcmV0cmllcz0xMCcsXG4gICAgICAgICAgICAgICAgJ3NldF92YXI9TEVHQUNZX0NQMTI1MT0xJyxcbiAgICAgICAgICAgICAgICAnJyxcbiAgICAgICAgICAgICAgICAnJyxcbiAgICAgICAgICAgICAgICAnW2Fvcl0nLFxuICAgICAgICAgICAgICAgICdxdWFsaWZ5X2ZyZXF1ZW5jeT02MCcsXG4gICAgICAgICAgICAgICAgJycsXG4gICAgICAgICAgICAgICAgJycsXG4gICAgICAgICAgICAgICAgJ1tyZWdpc3RyYXRpb25dJyxcbiAgICAgICAgICAgICAgICAncmV0cnlfaW50ZXJ2YWw9NjAnLFxuICAgICAgICAgICAgICAgICdtYXhfcmV0cmllcz0xMCdcbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0MzogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2NvbW1vbl9wYXJhbXMsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IG51bGxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2NvbnRhY3RfdXNlcixcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX2NvbnRhY3RfdXNlcl9kZXNjXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9NYW51YWxBdHRyaWJ1dGVzVG9vbHRpcF9kaXJlY3RfbWVkaWEsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9NYW51YWxBdHRyaWJ1dGVzVG9vbHRpcF9kaXJlY3RfbWVkaWFfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfTWFudWFsQXR0cmlidXRlc1Rvb2x0aXBfcnRwX3N5bW1ldHJpYyxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX3J0cF9zeW1tZXRyaWNfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfTWFudWFsQXR0cmlidXRlc1Rvb2x0aXBfdGltZXJzLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfTWFudWFsQXR0cmlidXRlc1Rvb2x0aXBfdGltZXJzX2Rlc2NcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX3NldF92YXIsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9NYW51YWxBdHRyaWJ1dGVzVG9vbHRpcF9zZXRfdmFyX2Rlc2NcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgbm90ZTogZ2xvYmFsVHJhbnNsYXRlLnByX01hbnVhbEF0dHJpYnV0ZXNUb29sdGlwX3dhcm5pbmdcbiAgICAgICAgfTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBHZXQgcHJvdmlkZXIgaG9zdCB0b29sdGlwIGNvbmZpZ3VyYXRpb25cbiAgICAgKiBcbiAgICAgKiBAcHJpdmF0ZVxuICAgICAqIEBzdGF0aWNcbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUb29sdGlwIGNvbmZpZ3VyYXRpb24gZm9yIHByb3ZpZGVyIGhvc3QgZmllbGRcbiAgICAgKi9cbiAgICBzdGF0aWMgZ2V0UHJvdmlkZXJIb3N0VG9vbHRpcCgpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGhlYWRlcjogZ2xvYmFsVHJhbnNsYXRlLnByX1Byb3ZpZGVySG9zdFRvb2x0aXBfaGVhZGVyLFxuICAgICAgICAgICAgZGVzY3JpcHRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9Qcm92aWRlckhvc3RUb29sdGlwX2Rlc2MsXG4gICAgICAgICAgICBsaXN0OiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfUHJvdmlkZXJIb3N0VG9vbHRpcF9mb3JtYXRzLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBudWxsXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIGxpc3QyOiBbXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX1Byb3ZpZGVySG9zdFRvb2x0aXBfZm9ybWF0X2lwLFxuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9Qcm92aWRlckhvc3RUb29sdGlwX2Zvcm1hdF9kb21haW5cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0MzogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX1Byb3ZpZGVySG9zdFRvb2x0aXBfb3V0Ym91bmQsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9Qcm92aWRlckhvc3RUb29sdGlwX291dGJvdW5kX2Rlc2NcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX1Byb3ZpZGVySG9zdFRvb2x0aXBfbm9uZSxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX1Byb3ZpZGVySG9zdFRvb2x0aXBfbm9uZV9kZXNjXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIG5vdGU6IGdsb2JhbFRyYW5zbGF0ZS5wcl9Qcm92aWRlckhvc3RUb29sdGlwX25vdGVcbiAgICAgICAgfTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBHZXQgYWRkaXRpb25hbCBob3N0cyB0b29sdGlwIGNvbmZpZ3VyYXRpb25cbiAgICAgKiBcbiAgICAgKiBAcHJpdmF0ZVxuICAgICAqIEBzdGF0aWNcbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUb29sdGlwIGNvbmZpZ3VyYXRpb24gZm9yIGFkZGl0aW9uYWwgaG9zdHMgZmllbGRcbiAgICAgKi9cbiAgICBzdGF0aWMgZ2V0QWRkaXRpb25hbEhvc3RzVG9vbHRpcCgpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGhlYWRlcjogZ2xvYmFsVHJhbnNsYXRlLnByX0FkZGl0aW9uYWxIb3N0c1Rvb2x0aXBfaGVhZGVyLFxuICAgICAgICAgICAgZGVzY3JpcHRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX2Rlc2MsXG4gICAgICAgICAgICBsaXN0OiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9wdXJwb3NlcyxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogbnVsbFxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0MjogW1xuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX3B1cnBvc2VfaWQsXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX0FkZGl0aW9uYWxIb3N0c1Rvb2x0aXBfcHVycG9zZV9tdWx0aSxcbiAgICAgICAgICAgICAgICBnbG9iYWxUcmFuc2xhdGUucHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9wdXJwb3NlX3NlY3VyaXR5XG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgbGlzdDM6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX3VzZV9jYXNlcyxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogbnVsbFxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0NDogW1xuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX3VzZV9nZW8sXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX0FkZGl0aW9uYWxIb3N0c1Rvb2x0aXBfdXNlX2JhY2t1cCxcbiAgICAgICAgICAgICAgICBnbG9iYWxUcmFuc2xhdGUucHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF91c2VfY2xvdWRcbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0NTogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX0FkZGl0aW9uYWxIb3N0c1Rvb2x0aXBfZm9ybWF0cyxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogbnVsbFxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0NjogW1xuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX2Zvcm1hdF9pcCxcbiAgICAgICAgICAgICAgICBnbG9iYWxUcmFuc2xhdGUucHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9mb3JtYXRfc3VibmV0LFxuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9BZGRpdGlvbmFsSG9zdHNUb29sdGlwX2Zvcm1hdF9kb21haW5cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBub3RlOiBnbG9iYWxUcmFuc2xhdGUucHJfQWRkaXRpb25hbEhvc3RzVG9vbHRpcF9pbXBvcnRhbnQsXG4gICAgICAgICAgICB3YXJuaW5nOiB7XG4gICAgICAgICAgICAgICAgdGV4dDogZ2xvYmFsVHJhbnNsYXRlLnByX0FkZGl0aW9uYWxIb3N0c1Rvb2x0aXBfdHJ1c3RcbiAgICAgICAgICAgIH1cbiAgICAgICAgfTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBHZXQgRFRNRiBtb2RlIHRvb2x0aXAgY29uZmlndXJhdGlvblxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHN0YXRpY1xuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRvb2x0aXAgY29uZmlndXJhdGlvbiBmb3IgRFRNRiBtb2RlIGZpZWxkXG4gICAgICovXG4gICAgc3RhdGljIGdldER0bWZNb2RlVG9vbHRpcCgpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGhlYWRlcjogZ2xvYmFsVHJhbnNsYXRlLnByX0RUTUZNb2RlVG9vbHRpcF9oZWFkZXIsXG4gICAgICAgICAgICBkZXNjcmlwdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0RUTUZNb2RlVG9vbHRpcF9kZXNjLFxuICAgICAgICAgICAgbGlzdDogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX0RUTUZNb2RlVG9vbHRpcF9tb2Rlc19oZWFkZXIsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IG51bGxcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX0RUTUZNb2RlVG9vbHRpcF9hdXRvLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfRFRNRk1vZGVUb29sdGlwX2F1dG9fZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfRFRNRk1vZGVUb29sdGlwX2luYmFuZCxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0RUTUZNb2RlVG9vbHRpcF9pbmJhbmRfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfRFRNRk1vZGVUb29sdGlwX2luZm8sXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9EVE1GTW9kZVRvb2x0aXBfaW5mb19kZXNjXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9EVE1GTW9kZVRvb2x0aXBfcmZjNDczMyxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0RUTUZNb2RlVG9vbHRpcF9yZmM0NzMzX2Rlc2NcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX0RUTUZNb2RlVG9vbHRpcF9hdXRvX2luZm8sXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9EVE1GTW9kZVRvb2x0aXBfYXV0b19pbmZvX2Rlc2NcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX0RUTUZNb2RlVG9vbHRpcF91c2FnZV9oZWFkZXIsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IG51bGxcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgbGlzdDI6IFtcbiAgICAgICAgICAgICAgICBnbG9iYWxUcmFuc2xhdGUucHJfRFRNRk1vZGVUb29sdGlwX3VzYWdlX2l2cixcbiAgICAgICAgICAgICAgICBnbG9iYWxUcmFuc2xhdGUucHJfRFRNRk1vZGVUb29sdGlwX3VzYWdlX3BpbixcbiAgICAgICAgICAgICAgICBnbG9iYWxUcmFuc2xhdGUucHJfRFRNRk1vZGVUb29sdGlwX3VzYWdlX2NvbmYsXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX0RUTUZNb2RlVG9vbHRpcF91c2FnZV9mZWF0dXJlc1xuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIG5vdGU6IGdsb2JhbFRyYW5zbGF0ZS5wcl9EVE1GTW9kZVRvb2x0aXBfcmVjb21tZW5kYXRpb25fZGVzY1xuICAgICAgICB9O1xuICAgIH1cblxuICAgIC8qKlxuICAgICAqIEdldCBDYWxsZXJJRCBzb3VyY2UgdG9vbHRpcCBjb25maWd1cmF0aW9uXG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAc3RhdGljXG4gICAgICogQHJldHVybnMge09iamVjdH0gVG9vbHRpcCBjb25maWd1cmF0aW9uIGZvciBDYWxsZXJJRCBzb3VyY2UgZmllbGRcbiAgICAgKi9cbiAgICBzdGF0aWMgZ2V0Q2FsbGVySWRTb3VyY2VUb29sdGlwKCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgaGVhZGVyOiBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX2hlYWRlcixcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX2Rlc2MsXG4gICAgICAgICAgICBsaXN0OiBbXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX2RlZmF1bHQsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZFNvdXJjZVRvb2x0aXBfZGVmYXVsdF9kZXNjXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZFNvdXJjZVRvb2x0aXBfZnJvbSxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkU291cmNlVG9vbHRpcF9mcm9tX2Rlc2NcbiAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkU291cmNlVG9vbHRpcF9ycGlkLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX3JwaWRfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX3BhaSxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkU291cmNlVG9vbHRpcF9wYWlfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWRTb3VyY2VUb29sdGlwX2N1c3RvbSxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkU291cmNlVG9vbHRpcF9jdXN0b21fZGVzY1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBleGFtcGxlczogW1xuICAgICAgICAgICAgICAgICdSb2lzdGF0OiB4LXJvaXN0YXQtcGhvbmUnLFxuICAgICAgICAgICAgICAgICdNYW5nbzogRGl2ZXJzaW9uJ1xuICAgICAgICAgICAgXVxuICAgICAgICB9O1xuICAgIH1cblxuICAgIC8qKlxuICAgICAqIEdldCBESUQgc291cmNlIHRvb2x0aXAgY29uZmlndXJhdGlvblxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHN0YXRpY1xuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRvb2x0aXAgY29uZmlndXJhdGlvbiBmb3IgRElEIHNvdXJjZSBmaWVsZFxuICAgICAqL1xuICAgIHN0YXRpYyBnZXREaWRTb3VyY2VUb29sdGlwKCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgaGVhZGVyOiBnbG9iYWxUcmFuc2xhdGUucHJfRGlkU291cmNlVG9vbHRpcF9oZWFkZXIsXG4gICAgICAgICAgICBkZXNjcmlwdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0RpZFNvdXJjZVRvb2x0aXBfZGVzYyxcbiAgICAgICAgICAgIGxpc3Q6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9EaWRTb3VyY2VUb29sdGlwX2RlZmF1bHQsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9EaWRTb3VyY2VUb29sdGlwX2RlZmF1bHRfZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfRGlkU291cmNlVG9vbHRpcF90byxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0RpZFNvdXJjZVRvb2x0aXBfdG9fZGVzY1xuICAgICAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAgICAge1xuICAgICAgICAgICAgICAgICAgICB0ZXJtOiBnbG9iYWxUcmFuc2xhdGUucHJfRGlkU291cmNlVG9vbHRpcF9kaXZlcnNpb24sXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IGdsb2JhbFRyYW5zbGF0ZS5wcl9EaWRTb3VyY2VUb29sdGlwX2RpdmVyc2lvbl9kZXNjXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9EaWRTb3VyY2VUb29sdGlwX2N1c3RvbSxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX0RpZFNvdXJjZVRvb2x0aXBfY3VzdG9tX2Rlc2NcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdXG4gICAgICAgIH07XG4gICAgfVxuXG4gICAgLyoqXG4gICAgICogR2V0IGN1c3RvbSBoZWFkZXIgdG9vbHRpcCBjb25maWd1cmF0aW9uXG4gICAgICogXG4gICAgICogQHByaXZhdGVcbiAgICAgKiBAc3RhdGljXG4gICAgICogQHJldHVybnMge09iamVjdH0gVG9vbHRpcCBjb25maWd1cmF0aW9uIGZvciBjdXN0b20gaGVhZGVyIGZpZWxkXG4gICAgICovXG4gICAgc3RhdGljIGdldEN1c3RvbUhlYWRlclRvb2x0aXAoKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICBoZWFkZXI6IGdsb2JhbFRyYW5zbGF0ZS5wcl9DdXN0b21IZWFkZXJUb29sdGlwX2hlYWRlcixcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfQ3VzdG9tSGVhZGVyVG9vbHRpcF9kZXNjLFxuICAgICAgICAgICAgZXhhbXBsZXM6IFtcbiAgICAgICAgICAgICAgICAnWC1DYWxsZXItSUQnLFxuICAgICAgICAgICAgICAgICdYLU9yaWdpbmFsLU51bWJlcicsXG4gICAgICAgICAgICAgICAgJ3gtcm9pc3RhdC1waG9uZSdcbiAgICAgICAgICAgIF1cbiAgICAgICAgfTtcbiAgICB9XG5cbiAgICAvKipcbiAgICAgKiBHZXQgcGFyc2VyIHJlZ2V4IHRvb2x0aXAgY29uZmlndXJhdGlvblxuICAgICAqIFxuICAgICAqIEBwcml2YXRlXG4gICAgICogQHN0YXRpY1xuICAgICAqIEByZXR1cm5zIHtPYmplY3R9IFRvb2x0aXAgY29uZmlndXJhdGlvbiBmb3IgcGFyc2VyIHJlZ2V4IGZpZWxkXG4gICAgICovXG4gICAgc3RhdGljIGdldFBhcnNlclJlZ2V4VG9vbHRpcCgpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGhlYWRlcjogZ2xvYmFsVHJhbnNsYXRlLnByX1BhcnNlclJlZ2V4VG9vbHRpcF9oZWFkZXIsXG4gICAgICAgICAgICBkZXNjcmlwdGlvbjogZ2xvYmFsVHJhbnNsYXRlLnByX1BhcnNlclJlZ2V4VG9vbHRpcF9kZXNjLFxuICAgICAgICAgICAgZXhhbXBsZXM6IFtcbiAgICAgICAgICAgICAgICAnWzAtOV0rIC0gZGlnaXRzIG9ubHknLFxuICAgICAgICAgICAgICAgICdbK10/WzAtOV0rIC0gZGlnaXRzIHdpdGggb3B0aW9uYWwgKycsXG4gICAgICAgICAgICAgICAgJ1swLTldezcsMTV9IC0gNyB0byAxNSBkaWdpdHMnXG4gICAgICAgICAgICBdXG4gICAgICAgIH07XG4gICAgfVxuXG4gICAgLyoqXG4gICAgICogR2V0IENhbGxlcklEL0RJRCBkZWJ1ZyB0b29sdGlwIGNvbmZpZ3VyYXRpb25cbiAgICAgKiBcbiAgICAgKiBAcHJpdmF0ZVxuICAgICAqIEBzdGF0aWNcbiAgICAgKiBAcmV0dXJucyB7T2JqZWN0fSBUb29sdGlwIGNvbmZpZ3VyYXRpb24gZm9yIENhbGxlcklEL0RJRCBkZWJ1ZyBmaWVsZFxuICAgICAqL1xuICAgIHN0YXRpYyBnZXRDYWxsZXJJZERpZERlYnVnVG9vbHRpcCgpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIGhlYWRlcjogZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX2hlYWRlcixcbiAgICAgICAgICAgIGRlc2NyaXB0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWREaWREZWJ1Z1Rvb2x0aXBfZGVzYyxcbiAgICAgICAgICAgIGxpc3Q6IFtcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9wdXJwb3NlLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWREaWREZWJ1Z1Rvb2x0aXBfcHVycG9zZV9kZXNjXG4gICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICB7XG4gICAgICAgICAgICAgICAgICAgIHRlcm06IGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF93aGF0X2xvZ2dlZCxcbiAgICAgICAgICAgICAgICAgICAgZGVmaW5pdGlvbjogbnVsbFxuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0MjogW1xuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9vcmlnaW5hbF92YWx1ZXMsXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX2hlYWRlcl9jb250ZW50LFxuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9leHRyYWN0ZWRfdmFsdWVzLFxuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9maW5hbF92YWx1ZXNcbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0MzogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX3doZXJlX3RvX2ZpbmQsXG4gICAgICAgICAgICAgICAgICAgIGRlZmluaXRpb246IG51bGxcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgbGlzdDQ6IFtcbiAgICAgICAgICAgICAgICBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWREaWREZWJ1Z1Rvb2x0aXBfYXN0ZXJpc2tfY29uc29sZSxcbiAgICAgICAgICAgICAgICBnbG9iYWxUcmFuc2xhdGUucHJfQ2FsbGVySWREaWREZWJ1Z1Rvb2x0aXBfc3lzdGVtX2xvZ3MsXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX3dlYl9pbnRlcmZhY2VcbiAgICAgICAgICAgIF0sXG4gICAgICAgICAgICBsaXN0NTogW1xuICAgICAgICAgICAgICAgIHtcbiAgICAgICAgICAgICAgICAgICAgdGVybTogZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX3doZW5fdG9fdXNlLFxuICAgICAgICAgICAgICAgICAgICBkZWZpbml0aW9uOiBudWxsXG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgXSxcbiAgICAgICAgICAgIGxpc3Q2OiBbXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX3dyb25nX2NhbGxlcmlkLFxuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF93cm9uZ19kaWQsXG4gICAgICAgICAgICAgICAgZ2xvYmFsVHJhbnNsYXRlLnByX0NhbGxlcklkRGlkRGVidWdUb29sdGlwX2N1c3RvbV9oZWFkZXJzLFxuICAgICAgICAgICAgICAgIGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF9wcm92aWRlcl90ZXN0aW5nXG4gICAgICAgICAgICBdLFxuICAgICAgICAgICAgd2FybmluZzoge1xuICAgICAgICAgICAgICAgIHRleHQ6IGdsb2JhbFRyYW5zbGF0ZS5wcl9DYWxsZXJJZERpZERlYnVnVG9vbHRpcF93YXJuaW5nXG4gICAgICAgICAgICB9XG4gICAgICAgIH07XG4gICAgfVxuXG59XG5cbi8vIEV4cG9ydCBmb3IgdXNlIGluIG90aGVyIG1vZHVsZXNcbmlmICh0eXBlb2YgbW9kdWxlICE9PSAndW5kZWZpbmVkJyAmJiBtb2R1bGUuZXhwb3J0cykge1xuICAgIG1vZHVsZS5leHBvcnRzID0gUHJvdmlkZXJTaXBUb29sdGlwTWFuYWdlcjtcbn0iXX0=