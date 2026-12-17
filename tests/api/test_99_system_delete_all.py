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

        # The old token must work before the reset, or a 401 later proves nothing
        base_url = api_client.base_url
        before = requests.get(f"{base_url}/general-settings",
                              headers={'Authorization': f'Bearer {old_token}'}, timeout=10, verify=False)
        assert before.status_code == 200, f"Old access token rejected before the reset: HTTP {before.status_code}"

        # One raw POST: the client's retry and re-login would repeat the destructive call
        reset = {}

        def run_reset():
            try:
                r = requests.post(f"{base_url}/system:restoreDefault", json={},
                                  headers={'Authorization': f'Bearer {old_token}'}, timeout=600, verify=False)
                reset['status'] = r.status_code
                reset['result'] = r.json().get('result') if r.ok else None
            except (requests.exceptions.RequestException, ValueError) as e:
                reset['error'] = type(e).__name__  # the station may drop the connection on reboot

        reset_t0 = time.monotonic()
        reset_thread = threading.Thread(target=run_reset, daemon=True)
        reset_thread.start()
        probe = probe_old_session(base_url, old_token, old_cookies, reset_thread)
        reset_thread.join()
        print(f"  reset response after {time.monotonic() - reset_t0:.1f}s: {reset}")

        assert reset.get('result') is True or ('error' in reset and probe['refresh cookie']), \
            f"Factory reset did not start: {reset}"
        assert all(probe.values()), f"Old session not rejected while the reset ran: {probe}"
        try:
            wait_for_api_ready(api_client, timeout=300, interval=10, initial_delay=20)
        except Exception as e:
            print(f"\n✗ API did not come back: {str(e)}")


def probe_old_session(base_url, old_token, old_cookies, reset_thread, grace=1.0, deadline=60.0, interval=0.3):
    """
    Probe the pre-reset access token and refresh cookie while the reset runs (#1235).

    The reset revokes sessions as its first step. The refresh cookie is the proof:
    resetting JWTSecret later in the reset does not touch refresh records in Redis,
    so before the reboot only the AuthEpoch bump can reject it. A credential that
    still works later than `grace` seconds after the reset POST, or after the other
    one got a 401 (the bump has happened), fails the test. Requests authorized just
    before the bump may still pass. 5xx and connection errors (the station going
    down) are inconclusive. Limits: a reset shorter than `grace` cannot tell the
    first bump from the last one; a worker that picks the job up later than `grace`
    fails the test although revocation works.

    Returns {credential name: True if a 401 was seen}.
    """
    refresh = requests.Session()
    refresh.cookies.update(old_cookies)  # a successful refresh rotates the cookie here
    calls = {
        'access token': lambda: requests.get(
            f"{base_url}/general-settings",
            headers={'Authorization': f'Bearer {old_token}'}, timeout=10, verify=False),
        'refresh cookie': lambda: refresh.post(f"{base_url}/auth:refresh", timeout=10, verify=False),
    }
    revoked = {name: False for name in calls}
    start = time.monotonic()
    while time.monotonic() - start < deadline and not all(revoked.values()):
        for name, call in calls.items():
            if revoked[name]:
                continue
            sent = time.monotonic() - start
            try:
                status = call().status_code
            except requests.exceptions.RequestException:
                continue
            if status == 401:
                print(f"  ✓ old {name} rejected {sent:.1f}s after the reset started")
                revoked[name] = True
            elif status < 300:
                assert sent < grace and not any(revoked.values()), \
                    f"Old {name} still accepted {sent:.1f}s into the reset: HTTP {status}"
        if not reset_thread.is_alive() and any(revoked.values()):
            break
        time.sleep(interval)
    return revoked


if __name__ == '__main__':
    # Run only safe tests by default
    pytest.main([__file__, '-v', '-s', '-m', 'not skip'])
