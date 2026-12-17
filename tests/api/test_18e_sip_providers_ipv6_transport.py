#!/usr/bin/env python3
"""
SIP provider over IPv6 (issue #1109).

1. The REST API accepts the provider transports udp-ipv6 / tcp-ipv6 / tls-ipv6
   and an IPv6 additional host, and returns them unchanged.
2. pjsip.conf pins the provider to the IPv6 socket when the PBX emits it
   ([transport-udp-ipv6] exists), otherwise falls back to the IPv4 socket.
   Either way the generated config never references a missing section.
"""

import time

import pytest
from conftest import assert_api_success, read_file_from_container

IPV6_HOST = '2001:db8:1109::10'
IPV6_EXTRA_HOST = '2001:db8:1109::20'


class TestSIPProviderIPv6Transport:
    provider_id = None

    @pytest.mark.dependency()
    def test_01_create_provider_with_ipv6_transport(self, api_client):
        response = api_client.post('sip-providers', {
            'type': 'SIP',
            'description': 'Test Provider IPv6 #1109',
            'host': IPV6_HOST,
            'username': 'ipv6test',
            'secret': 'Ipv6TestSecret1109',
            'port': 5060,
            'transport': 'udp-ipv6',
            'registration_type': 'outbound',
            'additionalHosts': [{'address': IPV6_EXTRA_HOST}],
        })
        assert_api_success(response, 'Failed to create IPv6 provider')
        TestSIPProviderIPv6Transport.provider_id = response['data']['id']

    @pytest.mark.dependency(depends=['TestSIPProviderIPv6Transport::test_01_create_provider_with_ipv6_transport'])
    def test_02_read_back(self, api_client):
        response = api_client.get(f'sip-providers/{self.provider_id}')
        assert_api_success(response, 'Failed to read IPv6 provider')
        data = response['data']
        assert data['transport'] == 'udp-ipv6'
        addresses = [h.get('address') for h in data.get('additionalHosts') or []]
        assert IPV6_EXTRA_HOST in addresses, f'additionalHosts: {addresses}'

    @pytest.mark.dependency(depends=['TestSIPProviderIPv6Transport::test_02_read_back'])
    def test_03_patch_other_ipv6_transports(self, api_client):
        for transport in ('tcp-ipv6', 'udp-ipv6'):
            response = api_client.patch(f'sip-providers/{self.provider_id}', {'transport': transport})
            assert_api_success(response, f'Failed to set transport {transport}')
            assert api_client.get(f'sip-providers/{self.provider_id}')['data']['transport'] == transport

    @pytest.mark.dependency(depends=['TestSIPProviderIPv6Transport::test_03_patch_other_ipv6_transports'])
    def test_04_pjsip_conf_uses_existing_socket(self, api_client):
        pid = self.provider_id
        # Workers regenerate pjsip.conf asynchronously; an IPv6 flip may also restart Asterisk.
        config = ''
        for _ in range(30):
            config = read_file_from_container(api_client, '/etc/asterisk/pjsip.conf')
            if f'[{pid}](provider-endpoint-udp' in config:  # last PATCH set udp-ipv6
                break
            time.sleep(2)

        ipv6 = '[transport-udp-ipv6]' in config
        flavour = 'udp-ipv6' if ipv6 else 'udp'

        endpoint_headers = [l for l in config.split('\n') if l.startswith(f'[{pid}](provider-endpoint-')]
        assert endpoint_headers, f'Endpoint section of {pid} not found'
        parents = endpoint_headers[0].split('(', 1)[1].rstrip(')').split(',')
        assert parents[0] == f'provider-endpoint-{flavour}', endpoint_headers[0]
        assert f'[provider-endpoint-{flavour}](' in config, f'template provider-endpoint-{flavour} missing'

        registration = config.split(f'[{pid}-REG]', 1)[1].split('\n\n', 1)[0]
        lines = [l.strip() for l in registration.splitlines()]
        assert f'transport = transport-{flavour}' in lines, registration
        assert f'[{IPV6_HOST}]' in registration, registration
        assert IPV6_EXTRA_HOST in config

    def test_99_cleanup(self, api_client):
        if self.provider_id:
            api_client.delete(f'sip-providers/{self.provider_id}')
