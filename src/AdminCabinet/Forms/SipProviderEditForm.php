<?php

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

namespace MikoPBX\AdminCabinet\Forms;

use MikoPBX\Common\Models\Sip;
use MikoPBX\Common\Providers\TranslationProvider;
use Phalcon\Forms\Element\Check;
use Phalcon\Forms\Element\Hidden;
use Phalcon\Forms\Element\Numeric;
use Phalcon\Forms\Element\Password;
use Phalcon\Forms\Element\Text;

/**
 * Class SipProviderEditForm
 *
 * @package MikoPBX\AdminCabinet\Forms
 * @property TranslationProvider translation
 */
class SipProviderEditForm extends BaseForm
{
    public function initialize($entity = null, $options = null): void
    {
        parent::initialize($entity, $options);

        // ProviderType
        $this->add(new Hidden('providerType', ['value' => 'SIP']));

        // Disabled
        $this->add(new Hidden('disabled'));

        // ID
        $this->add(new Hidden('id'));

        // Type
        $this->add(new Hidden('type'));

        // Description (autocomplete trick prevents browser autofill)
        $this->add(new Text('description', [
            'autocomplete' => 'new-password',
            'readonly' => 'readonly',
            'onfocus' => "this.removeAttribute('readonly')",
        ]));

        // Username (autocomplete="new-password" works better than "off" for browsers)
        $this->add(new Text('username', [
            'autocomplete' => 'new-password',
            'readonly' => 'readonly',
            'onfocus' => "this.removeAttribute('readonly')",
        ]));

        // Secret
        $this->add(new Password('secret', [
            'autocomplete' => 'new-password',
            'data-no-password-manager' => 'true'
        ]));

        // Host (autocomplete trick mirrors username field — prevents browser autofill)
        $this->add(new Text('host', [
            'autocomplete' => 'new-password',
            'readonly' => 'readonly',
            'onfocus' => "this.removeAttribute('readonly')",
        ]));

        // DTMF Mode - Universal Dropdown
        $this->addSemanticUIDropdown(
            'dtmfmode',
            [
                'auto' => $this->translation->_('auto'),
                'rfc4733' => $this->translation->_('rfc4733'),
                'info' => $this->translation->_('info'),
                'inband' => $this->translation->_('inband'),
                'auto_info' => $this->translation->_('auto_info')
            ],
            $entity->dtmfmode ?? 'auto',
            [
                'clearable' => false,
                'forceSelection' => true
            ]
        );

        // Registration type - Universal Dropdown
        $this->addSemanticUIDropdown(
            'registration_type',
            [
                'outbound' => $this->translation->_('pr_RegistrationTypeTooltip_outbound'),
                'inbound' => $this->translation->_('pr_RegistrationTypeTooltip_inbound'),
                'none' => $this->translation->_('pr_RegistrationTypeTooltip_none')
            ],
            $entity->registration_type ?? 'outbound',
            [
                'clearable' => false,
                'forceSelection' => true
            ]
        );

        // Transport protocol - Universal Dropdown
        $this->addSemanticUIDropdown(
            'transport',
            [
                Sip::TRANSPORT_AUTO => Sip::TRANSPORT_AUTO,
                Sip::TRANSPORT_UDP => Sip::TRANSPORT_UDP,
                Sip::TRANSPORT_TCP => Sip::TRANSPORT_TCP,
                Sip::TRANSPORT_TLS => Sip::TRANSPORT_TLS,
                Sip::TRANSPORT_UDP_IPV6 => Sip::TRANSPORT_UDP_IPV6,
                Sip::TRANSPORT_TCP_IPV6 => Sip::TRANSPORT_TCP_IPV6,
                Sip::TRANSPORT_TLS_IPV6 => Sip::TRANSPORT_TLS_IPV6,
            ],
            $entity->transport ?? Sip::TRANSPORT_AUTO,
            [
                'clearable' => false,
                'forceSelection' => true
            ]
        );

        // Port: empty = SRV-based discovery (RFC 3263). Placeholder hints at 5060 default.
        $this->add(new Numeric('port', [
            'placeholder' => '5060',
        ]));
        $this->add(new Text('outbound_proxy'));

        // Qualify
        $this->addCheckBox('qualify', intval($entity->qualify) === 1, '1');

        // Qualifyfreq
        $this->add(new Numeric('qualifyfreq', ["maxlength" => 3,
            "style" => "width: 80px;"]));

        // Fromuser (autocomplete trick prevents browser autofill)
        $this->add(new Text('fromuser', [
            'placeholder' => $this->translation->_('pr_FromUserPlaceholder'),
            'autocomplete' => 'new-password',
            'readonly' => 'readonly',
            'onfocus' => "this.removeAttribute('readonly')",
        ]));

        // Fromdomain (autocomplete trick prevents browser autofill)
        $this->add(new Text('fromdomain', [
            'placeholder' => $this->translation->_('pr_FromDomainPlaceholder'),
            'autocomplete' => 'new-password',
            'readonly' => 'readonly',
            'onfocus' => "this.removeAttribute('readonly')",
        ]));

        // Noregister
        $cheskarr = ['value' => null];
        if ($entity->noregister) {
            $cheskarr = ['checked' => 'checked', 'value' => null];
        }
        $this->add(new Check('noregister', $cheskarr));

        // Disablefromuser
        $this->addCheckBox('disablefromuser', intval($entity->disablefromuser) === 1, '1');

        // Network Filter - using DynamicDropdownBuilder (built by JavaScript)
        $this->add(new Hidden('networkfilterid'));

        // Manualattributes
        $placeholderText = "[registration-auth]\nusername=962xxxxx030@ip.beeline.ru\n\n[endpoint-auth]\nusername=962xxxxx030@ip.beeline.ru\n\n[endpoint]\nset_var=LEGACY_CP1251=1";
        $this->addTextArea('manualattributes', $placeholderText, 65, [
            'placeholder' => $placeholderText,
            'skipEscaping' => true  // Technical configuration field - preserve special characters
        ]);

        // Note
        $this->addTextArea('note', $options['note'] ?? '', 80, ['class' => 'confidential-field']);
        
        // CallerID/DID Source Settings
        // CallerID Source - Universal Dropdown
        $this->addSemanticUIDropdown(
            'cid_source',
            [
                'default' => $this->translation->_('pr_CallerIdSourceDefault'),
                'from' => $this->translation->_('pr_CallerIdSourceFrom'),
                'rpid' => $this->translation->_('pr_CallerIdSourceRpid'),
                'pai' => $this->translation->_('pr_CallerIdSourcePai'),
                'custom' => $this->translation->_('pr_CallerIdSourceCustom')
            ],
            $entity->cid_source ?? 'default',
            [
                'clearable' => false,
                'forceSelection' => true
            ]
        );
        
        // DID Source - Universal Dropdown
        $this->addSemanticUIDropdown(
            'did_source',
            [
                'default' => $this->translation->_('pr_DidSourceDefault'),
                'to' => $this->translation->_('pr_DidSourceTo'),
                'diversion' => $this->translation->_('pr_DidSourceDiversion'),
                'custom' => $this->translation->_('pr_DidSourceCustom')
            ],
            $entity->did_source ?? 'default',
            [
                'clearable' => false,
                'forceSelection' => true
            ]
        );
        
        // CallerID Custom Settings
        $this->add(new Text('cid_custom_header', [
            'placeholder' => 'X-Caller-ID'
        ]));
        
        $this->add(new Text('cid_parser_start', [
            'placeholder' => '<'
        ]));
        
        $this->add(new Text('cid_parser_end', [
            'placeholder' => '>'
        ]));
        
        $this->add(new Text('cid_parser_regex', [
            'placeholder' => '[+]?[0-9]+'
        ]));

        // DID Custom Settings
        $this->add(new Text('did_custom_header', [
            'placeholder' => 'X-DID'
        ]));

        $this->add(new Text('did_parser_start', [
            'placeholder' => '['
        ]));

        $this->add(new Text('did_parser_end', [
            'placeholder' => ']'
        ]));

        $this->add(new Text('did_parser_regex', [
            'placeholder' => '[0-9]+'
        ]));
        
        // Debug checkbox
        $this->addCheckBox('cid_did_debug', intval($entity->cid_did_debug) === 1, '1');
    }
}