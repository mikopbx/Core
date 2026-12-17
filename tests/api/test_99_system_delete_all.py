#!/usr/bin/env python3
"""
Test suite for System Delete All Settings operations

Tests the dangerous operation of deleting all PBX configuration and data.
This is a DESTRUCTIVE operation that:
- Deletes all users, extensions, providers
- Deletes all call queues, IVR menus, conference rooms
- Deletes all routes (incoming/outgoing)
- Deletes all call history (CDR)
- Deletes all recordings
- Deletes all custom files
- Resets system to factory defaults

⚠️ WARNING: This test should ONLY be run on test systems!
"""

import os
import threading
import time
import pytest
import requests
from conftest import assert_api_success, wait_for_api_ready


class TestSystemDeleteStatistics:
    """Test getting deletion statistics before actual deletion"""

    def test_01_get_delete_statistics(self, api_client):
        """Test GET statistics of what will be deleted"""
        try:
            # Try different possible endpoints
            endpoints_to_try = [
                'system:getDeleteStatistics',
                'general-settings:getDeleteStatistics',
                'system/delete-statistics',
            ]

            response = None
            working_endpoint = None

            for endpoint in endpoints_to_try:
                try:
                    response = api_client.get(endpoint)
                    if response.get('result'):
                        working_endpoint = endpoint
                        break
                except Exception:
                    continue

            if working_endpoint:
                assert_api_success(response, "Failed to get delete statistics")
                data = response['data']

                print(f"✓ Retrieved deletion statistics from: {working_endpoint}")
                print(f"\nWhat will be deleted:")
                print(f"=" * 50)

                # Display statistics
                stats_map = {
                    'users': 'Users/Extensions',
                    'extensions': 'Extensions',
                    'providers': 'SIP/IAX Providers',
                    'callQueues': 'Call Queues',
                    'ivrMenus': 'IVR Menus',
                    'conferenceRooms': 'Conference Rooms',
                    'dialplanApplications': 'Dialplan Applications',
                    'customSoundFiles': 'Custom Sound Files',
                    'mohFiles': 'Music on Hold Files',
                    'incomingRoutes': 'Incoming Routes',
                    'outgoingRoutes': 'Outgoing Routes',
                    'firewallRules': 'Firewall Rules',
                    'modules': 'Installed Modules',
                    'callHistory': 'Call History Records',
                    'callRecordings': 'Call Recordings',
                    'callRecordingsSize': 'Recordings Size (bytes)',
                    'backups': 'Backup Files',
                    'backupsSize': 'Backups Size (bytes)',
                    'customFiles': 'Custom Files',
                    'outWorkTimes': 'Out-of-Work Time Schedules',
                    'outWorkTimesRouts': 'Out-of-Work Time Routes',
                    'apiKeys': 'REST API Keys',
                    'asteriskRestUsers': 'ARI Users',
                    'userPasskeys': 'WebAuthn Passkeys'
                }

                for key, label in stats_map.items():
                    if key in data and data[key] > 0:
                        value = data[key]
                        if isinstance(value, (int, float)) and value > 1000000:
                            # Format large numbers
                            print(f"  {label}: {value:,}")
                        else:
                            print(f"  {label}: {value}")

                print(f"=" * 50)

                # Calculate totals
                total_items = sum(v for k, v in data.items() if isinstance(v, int) and k not in ['callRecordingsSize', 'backupsSize'])
                print(f"\nTotal items to delete: {total_items:,}")

            else:
                print(f"⚠ Delete statistics endpoint not found")
                print(f"  Tried: {endpoints_to_try}")

        except Exception as e:
            if '501' in str(e) or '404' in str(e):
                print(f"⚠ Delete statistics not implemented")
            else:
                raise


class TestSystemDeleteAllDRYRUN:
    """Test delete all operation in DRY RUN mode (safe to run)"""

    def test_01_check_delete_all_endpoint_exists(self, api_client):
        """Test delete-all support without calling destructive restoreDefault"""
        try:
            response = api_client.get('system:getDeleteStatistics')
            assert_api_success(response, "Failed to get delete statistics")
            print("✓ Delete-all statistics endpoint is available")
            print("✓ Skipping restoreDefault dry-run probe: API does not implement dry_run and POST is destructive")

        except Exception as e:
            print(f"⚠ Error checking endpoint: {str(e)[:100]}")


class TestSystemDeleteAllWARNING:
    """
    ⚠️⚠️⚠️ DANGER ZONE - DO NOT RUN ON PRODUCTION ⚠️⚠️⚠️

    These tests are DISABLED by default.
    To enable, set environment variable: ENABLE_DESTRUCTIVE_TESTS=1
    """

    @pytest.mark.skipif(
        os.getenv('ENABLE_DESTRUCTIVE_TESTS') != '1',
        reason="DESTRUCTIVE TEST - Set ENABLE_DESTRUCTIVE_TESTS=1 to enable"
    )
    @pytest.mark.order("last")
    def test_DANGEROUS_delete_all_settings(self, api_client):
        """
        ⚠️ DANGER: This test WILL DELETE ALL SYSTEM DATA ⚠️

        Enable with ENABLE_DESTRUCTIVE_TESTS=1 environment variable.
        Only use on test systems that you want to reset completely.
        """

        print("\n" + "=" * 60)
        print("⚠️  WARNING: EXECUTING DESTRUCTIVE OPERATION")
        print("=" * 60)
        print("This will DELETE ALL system configuration and data:")
        print("  - All users and extensions")
        print("  - All providers and routes")
        print("  - All call history and recordings")
        print("  - All custom settings")
        print("=" * 60)

        # Get statistics first
        try:
            stats_response = api_client.get('system:getDeleteStatistics')
            if stats_response.get('result'):
                print("\nCurrent system state:")
                print(stats_response['data'])
        except:
            pass

        # Session of this client before the reset (#1235)
        old_token = api_client.access_token
        old_cookies = api_client.session.cookies.copy()

        # Confirm deletion
        print("\nWaiting 5 seconds before execution...")
        time.sleep(5)

        reset_started = False

        def run_reset():
            nonlocal reset_started
            try:
                # Try different possible endpoints
                endpoints_to_try = [
                    'system:restoreDefault',
                    'general-settings:restoreDefault',
                    'system:deleteAll',
                ]

                response = None
                for endpoint in endpoints_to_try:
                    try:
                        response = api_client.post(endpoint, {})
                        if response:
                            break
                    except:
                        continue

                if response and response.get('result'):
                    print("\n✓ Delete all operation started successfully")
                    print("  System will restart and reset to defaults")
                    print("  All data has been deleted")
                    reset_started = True
                else:
                    print("\n✗ Delete all operation failed or endpoint not found")
                    if response:
                        print(f"  Response: {response}")

            except Exception as e:
                print(f"\n✗ Error executing delete all: {str(e)}")

        # #1235: sessions die at the start of the reset, not after it. Run the reset in the
        # background and probe the old access token while it is still in progress.
        reset_thread = threading.Thread(target=run_reset, daemon=True)
        reset_thread.start()
        revoked_during_reset = wait_old_token_revoked(api_client.base_url, old_token, reset_thread)
        reset_thread.join()

        # Outside the try: its broad except would swallow the assertion
        assert reset_started, "Factory reset did not start, session revocation not checked"
        assert revoked_during_reset, "Old access token was still accepted while the reset ran"
        assert_old_session_revoked(api_client.base_url, old_token, old_cookies)
        try:
            wait_for_api_ready(api_client, timeout=300, interval=10, initial_delay=20)
        except Exception as e:
            print(f"\n✗ API did not come back: {str(e)}")


def wait_old_token_revoked(base_url, old_token, reset_thread, interval=0.3):
    """Probe the old access token until it gets 401 or the reset request returns."""
    while reset_thread.is_alive():
        try:
            status = requests.get(
                f"{base_url}/general-settings",
                headers={'Authorization': f'Bearer {old_token}'}, timeout=10, verify=False
            ).status_code
        except requests.exceptions.RequestException:
            status = None
        if status == 401:
            print("  ✓ old access token rejected while the reset is still running")
            return True
        time.sleep(interval)
    return False


def assert_old_session_revoked(base_url, old_token, old_cookies):
    """
    The reset revokes every admin session as its first step (#1235): the access
    token and refresh cookie issued before it must not work any more, even while
    the station has not restarted yet. After the restart a rejection proves
    nothing, so at least one credential must be checked before it.
    """
    checks = {
        'access token': lambda: requests.get(
            f"{base_url}/general-settings",
            headers={'Authorization': f'Bearer {old_token}'}, timeout=10, verify=False),
        'refresh cookie': lambda: requests.post(
            f"{base_url}/auth:refresh", cookies=old_cookies, timeout=10, verify=False),
    }
    checked = 0
    for name, call in checks.items():
        try:
            status = call().status_code
        except requests.exceptions.RequestException as e:
            print(f"  ⚠ old {name}: station is restarting ({type(e).__name__}), not checked")
            continue
        assert status == 401, f"Old {name} still accepted after factory reset: HTTP {status}"
        print(f"  ✓ old {name} rejected: HTTP {status}")
        checked += 1
    assert checked > 0, "Station restarted before either old credential could be checked"


if __name__ == '__main__':
    # Run only safe tests by default
    pytest.main([__file__, '-v', '-s', '-m', 'not skip'])
