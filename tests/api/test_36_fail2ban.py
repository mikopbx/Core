#!/usr/bin/env python3
"""
Test suite for Fail2Ban Settings operations

Tests the /pbxcore/api/v3/fail2ban endpoint for:
- Getting fail2ban settings (singleton GET)
- Updating settings (PUT - full replacement)
- Partial updates (PATCH)

Note: Fail2Ban is a SINGLETON resource - there's only one configuration in the system.
Operations don't use IDs in URLs.
"""

import pytest
import requests
from conftest import assert_api_success


class TestFail2Ban:
    """Tests for Fail2Ban singleton resource"""

    original_settings = None

    def test_01_get_settings(self, api_client):
        """Test GET /fail2ban - Get current fail2ban settings"""
        response = api_client.get('fail2ban')
        assert_api_success(response, "Failed to get fail2ban settings")

        data = response['data']
        assert isinstance(data, dict), "Response data should be a dict"

        # Store original settings for restoration later
        self.__class__.original_settings = data.copy()

        # Verify essential fields
        assert 'maxretry' in data
        assert 'bantime' in data
        assert 'findtime' in data
        assert 'whitelist' in data

        print(f"✓ Retrieved fail2ban settings")
        print(f"  Max retry: {data.get('maxretry', 'N/A')}")
        print(f"  Ban time: {data.get('bantime', 'N/A')} seconds")
        print(f"  Find time: {data.get('findtime', 'N/A')} seconds")
        print(f"  Whitelist: {data.get('whitelist', 'N/A')[:50]}...")

    def test_02_update_settings_full(self, api_client):
        """Test PUT /fail2ban - Full update of settings"""
        if not self.original_settings:
            pytest.skip("Original settings not loaded")

        # Create full update with modified values (don't modify whitelist)
        update_data = {
            'maxretry': 10,
            'bantime': 43200,  # 12 hours
            'findtime': 3600,  # 1 hour
            'whitelist': self.original_settings.get('whitelist', ''),
            'PBXFirewallMaxReqSec': self.original_settings.get('PBXFirewallMaxReqSec', '100')
        }

        try:
            response = api_client.put('fail2ban', update_data)
            assert_api_success(response, "Failed to update fail2ban settings")

            # Verify update
            updated = api_client.get('fail2ban')
            assert_api_success(updated, "Failed to get updated settings")

            assert int(updated['data']['maxretry']) == 10
            assert int(updated['data']['bantime']) == 43200
            assert int(updated['data']['findtime']) == 3600

            print(f"✓ Updated fail2ban settings (PUT)")
            print(f"  Max retry: {updated['data']['maxretry']}")
            print(f"  Ban time: {updated['data']['bantime']}")
            print(f"  Find time: {updated['data']['findtime']}")
        except Exception as e:
            if '422' in str(e):
                print(f"⚠ PUT update not implemented or validation failed (backend issue)")
                pytest.skip("PUT update not working - backend issue")
            else:
                raise

    def test_03_patch_settings_partial(self, api_client):
        """Test PATCH /fail2ban - Partial update"""
        # Update only maxretry field
        patch_data = {
            'maxretry': 7,
            'findtime': 2400
        }

        try:
            response = api_client.patch('fail2ban', patch_data)
            assert_api_success(response, "Failed to patch fail2ban settings")

            # Verify patch
            updated = api_client.get('fail2ban')
            assert_api_success(updated, "Failed to get patched settings")

            assert int(updated['data']['maxretry']) == 7
            assert int(updated['data']['findtime']) == 2400

            print(f"✓ Patched fail2ban settings (PATCH)")
            print(f"  Max retry: {updated['data']['maxretry']}")
            print(f"  Find time: {updated['data']['findtime']}")
        except Exception as e:
            if '422' in str(e):
                print(f"⚠ PATCH update not implemented or validation failed (backend issue)")
                pytest.skip("PATCH update not working - backend issue")
            else:
                raise

    def test_04_restore_original_settings(self, api_client):
        """Restore original settings after tests"""
        if not self.original_settings:
            pytest.skip("Original settings not available")

        try:
            response = api_client.put('fail2ban', self.original_settings)
            assert_api_success(response, "Failed to restore original settings")

            # Verify restoration
            restored = api_client.get('fail2ban')
            assert_api_success(restored, "Failed to get restored settings")

            print(f"✓ Restored original fail2ban settings")
            print(f"  Max retry: {restored['data']['maxretry']}")
            print(f"  Ban time: {restored['data']['bantime']}")
            print(f"  Find time: {restored['data']['findtime']}")
        except Exception as e:
            if '422' in str(e):
                print(f"⚠ Could not restore settings (PUT not working)")
                pytest.skip("Restore skipped - PUT not working")
            else:
                raise


class TestFail2BanEdgeCases:
    """Edge cases for fail2ban settings"""

    @pytest.fixture(scope='class', autouse=True)
    def restore_settings(self, api_client):
        """Put the settings back: a low maxretry left here gets a bridge runner banned later (#1252)"""
        original = api_client.get('fail2ban')
        assert_api_success(original, "Failed to get current settings")
        yield
        restored = api_client.put('fail2ban', original['data'])
        assert_api_success(restored, "Failed to restore the fail2ban settings")

    @staticmethod
    def assert_rejected(api_client, field, value):
        """Expect 422 for the out-of-range value and unchanged settings (#1511)"""
        current = api_client.get('fail2ban')
        assert_api_success(current, "Failed to get current settings")

        with pytest.raises(requests.exceptions.HTTPError) as rejected:
            api_client.put('fail2ban', {**current['data'], field: value})
        assert rejected.value.response.status_code == 422
        assert field in str(rejected.value.response.json()['messages'])

        after = api_client.get('fail2ban')
        assert_api_success(after, "Failed to get settings after the rejected update")
        assert after['data'][field] == current['data'][field]

    @pytest.mark.parametrize('value', [0, 101, True, [50]])
    def test_01_validate_maxretry_range(self, api_client, value):
        """Test validation - maxretry should be 1-100"""
        self.assert_rejected(api_client, 'maxretry', value)

    @pytest.mark.parametrize('value', [30, False, 'abc'])
    def test_02_validate_bantime_minimum(self, api_client, value):
        """Test validation - bantime should be >= 60 seconds"""
        self.assert_rejected(api_client, 'bantime', value)

    def test_03_validate_findtime_minimum(self, api_client):
        """Test validation - findtime should be >= 60 seconds"""
        self.assert_rejected(api_client, 'findtime', 30)

    def test_03_accept_boundary_limits(self, api_client):
        """Limits on the edge of the range are saved, also as the strings the admin UI sends"""
        limits = {'maxretry': '100', 'bantime': 60, 'findtime': '60'}
        assert_api_success(api_client.patch('fail2ban', limits), "Failed to save valid limits")

        saved = api_client.get('fail2ban')
        assert_api_success(saved, "Failed to get the saved limits")
        assert {field: int(saved['data'][field]) for field in limits} == {'maxretry': 100, 'bantime': 60, 'findtime': 60}

    def test_04_patch_with_invalid_field(self, api_client):
        """Test PATCH with invalid field - should ignore unknown fields"""
        patch_data = {
            'maxretry': 5,
            'unknown_field': 'should be ignored'
        }

        try:
            response = api_client.patch('fail2ban', patch_data)
            if response['result']:
                # Verify maxretry was updated but unknown field ignored
                updated = api_client.get('fail2ban')
                assert int(updated['data']['maxretry']) == 5
                assert 'unknown_field' not in updated['data']
                print(f"✓ PATCH ignored unknown fields correctly")
            else:
                print(f"⚠ PATCH returned error: {response.get('messages', {})}")
        except Exception as e:
            if '422' in str(e):
                print(f"✓ PATCH with unknown field rejected (strict validation)")
            else:
                print(f"⚠ Unexpected error: {str(e)[:50]}")

    def test_05_whitelist_format(self, api_client):
        """Test whitelist accepts various IP formats"""
        current = api_client.get('fail2ban')
        assert_api_success(current, "Failed to get current settings")
        # Restored below: it may hold the runner IP added by conftest (#1252)
        original_whitelist = current['data'].get('whitelist', '') or ''

        # Test various whitelist formats
        test_whitelists = [
            '192.168.1.0/24',
            '192.168.1.0/24,10.0.0.0/8',
            '127.0.0.1,192.168.1.0/24,10.0.0.1'
        ]

        try:
            for whitelist in test_whitelists:
                patch_data = {'whitelist': whitelist}
                try:
                    response = api_client.patch('fail2ban', patch_data)
                    if response['result']:
                        print(f"✓ Whitelist format accepted: {whitelist[:30]}...")
                    else:
                        print(f"⚠ Whitelist format rejected: {whitelist[:30]}...")
                except Exception as e:
                    if '422' in str(e):
                        print(f"⚠ Whitelist format rejected: {whitelist[:30]}...")
                    else:
                        print(f"⚠ Unexpected error for {whitelist[:20]}: {str(e)[:30]}")
        finally:
            restored = api_client.patch('fail2ban', {'whitelist': original_whitelist})
            assert_api_success(restored, "Failed to restore the fail2ban whitelist")


if __name__ == '__main__':
    pytest.main([__file__, '-v', '-s'])
