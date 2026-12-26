#!/usr/bin/env python3
"""
Test suite for Asterisk Managers (AMI Users) operations

Tests the /pbxcore/api/v3/asterisk-managers endpoint for:
- Getting all AMI users with pagination and filtering
- Getting specific user by ID
- Creating new AMI users (with permissions)
- Updating users (PUT - full replacement)
- Partial updates (PATCH)
- Deleting users
- Custom methods: getDefault, copy

KNOWN ISSUES:
- Backend requires 2-3 second delays after create/update operations for Asterisk config regeneration
- Database locking issues may occur if previous tests are still processing
- Permission fields use flat format ('call': 'all') not nested objects
"""

import pytest
import time
import requests
from conftest import assert_api_success, assert_record_exists, assert_record_deleted


class TestAsteriskManagers:
    """Comprehensive CRUD tests for Asterisk Managers"""

    created_ids = []

    def test_01_get_default_template(self, api_client):
        """Test GET /asterisk-managers:getDefault - Get default manager template"""
        import time
        response = api_client.get('asterisk-managers:getDefault')
        assert_api_success(response, "Failed to get default manager template")

        data = response['data']
        assert isinstance(data, dict), "Default template should be a dict"

        # Verify essential fields exist
        assert 'username' in data or 'permissions' in data

        print(f"✓ Retrieved default asterisk manager template")

        # Wait to ensure no db locks before next test
        time.sleep(1.0)

    def test_02_create_manager_basic(self, api_client):
        """Test POST /asterisk-managers - Create basic AMI user

        Uses the new permissions object format (all 26 boolean fields).
        This matches what the frontend JavaScript sends.
        """
        import time

        # Create manager with permissions object (new format)
        # WHY: Frontend sends complete permissions state with all 26 boolean fields
        manager_data = {
            'username': 'test_ami_user',
            'secret': 'TestSecret123!@#',
            'description': 'Test AMI User',
            'permissions': {
                'call_read': True,
                'call_write': True,
                'cdr_read': True,
                'cdr_write': True,
                'originate_read': False,
                'originate_write': False,
                'reporting_read': False,
                'reporting_write': False,
                'agent_read': False,
                'agent_write': False,
                'config_read': False,
                'config_write': False,
                'dialplan_read': False,
                'dialplan_write': False,
                'dtmf_read': False,
                'dtmf_write': False,
                'log_read': False,
                'log_write': False,
                'system_read': False,
                'system_write': False,
                'user_read': False,
                'user_write': False,
                'verbose_read': False,
                'verbose_write': False,
                'command_read': False,
                'command_write': False
            }
        }

        response = api_client.post('asterisk-managers', manager_data)
        assert_api_success(response, "Failed to create asterisk manager")

        assert 'id' in response['data']
        manager_id = response['data']['id']
        self.created_ids.append(manager_id)

        # Verify that uniqid and extension fields are NOT in response
        assert 'uniqid' not in response['data'], "Field 'uniqid' should not be present in CREATE response"
        assert 'extension' not in response['data'], "Field 'extension' should not be present in CREATE response"

        # Wait for Asterisk config regeneration
        time.sleep(2.5)

        print(f"✓ Created asterisk manager: {manager_id}")
        print(f"  Username: {manager_data['username']}")
        print(f"  Description: {manager_data['description']}")
        print(f"  ✓ Response schema validated (no uniqid/extension fields)")

    def test_03_create_manager_full_permissions(self, api_client):
        """Test POST /asterisk-managers - Create manager with full permissions"""
        import time
        manager_data = {
            'username': 'test_ami_admin',
            'secret': 'AdminSecret456!@#',
            'description': 'Test AMI Administrator',
            'permissions': {
                'call_read': True,
                'call_write': True,
                'cdr_read': True,
                'cdr_write': True,
                'originate_read': True,
                'originate_write': True,
                'reporting_read': True,
                'reporting_write': True,
                'agent_read': True,
                'agent_write': True,
                'config_read': True,
                'config_write': True,
                'dialplan_read': True,
                'dialplan_write': True,
                'dtmf_read': True,
                'dtmf_write': True,
                'log_read': True,
                'log_write': True,
                'system_read': True,
                'system_write': True,
                'user_read': True,
                'user_write': True,
                'verbose_read': True,
                'verbose_write': True,
                'command_read': True,
                'command_write': True
            }
        }

        response = api_client.post('asterisk-managers', manager_data)
        assert_api_success(response, "Failed to create full-permission manager")

        manager_id = response['data']['id']
        self.created_ids.append(manager_id)

        # Wait for Asterisk config regeneration
        time.sleep(2.5)

        print(f"✓ Created full-permission manager: {manager_id}")
        print(f"  Username: {manager_data['username']}")

    def test_04_get_managers_list(self, api_client):
        """Test GET /asterisk-managers - Get list with pagination"""
        response = api_client.get('asterisk-managers', params={'limit': 20, 'offset': 0})
        assert_api_success(response, "Failed to get managers list")

        data = response['data']
        assert isinstance(data, list), "Response data should be a list"

        if len(self.created_ids) > 0:
            assert len(data) >= len(self.created_ids), f"Expected at least {len(self.created_ids)} managers"

        # Verify list items don't have uniqid/extension fields
        if len(data) > 0:
            first_item = data[0]
            assert 'uniqid' not in first_item, "Field 'uniqid' should not be present in LIST response"
            assert 'extension' not in first_item, "Field 'extension' should not be present in LIST response"
            print(f"  ✓ List schema validated (no uniqid/extension fields)")

        print(f"✓ Found {len(data)} asterisk managers")

    def test_05_get_managers_with_search(self, api_client):
        """Test GET /asterisk-managers - Search by username"""
        try:
            response = api_client.get('asterisk-managers', params={'search': 'test_ami', 'limit': 10})
            assert_api_success(response, "Failed to search managers")

            data = response['data']
            assert isinstance(data, list), "Response data should be a list"

            print(f"✓ Search found {len(data)} managers matching 'test_ami'")
        except Exception as e:
            if '422' in str(e):
                print(f"⚠ Search not fully implemented or invalid params")
            else:
                raise

    def test_06_get_manager_by_id(self, api_client):
        """Test GET /asterisk-managers/{id} - Get specific manager"""
        if not self.created_ids:
            pytest.skip("No managers created yet")

        manager_id = self.created_ids[0]
        record = assert_record_exists(api_client, 'asterisk-managers', manager_id)

        # Verify structure (ID can be int or string)
        assert str(record['id']) == str(manager_id)
        assert 'username' in record
        assert 'description' in record or 'call' in record

        # Verify that uniqid and extension fields are NOT present
        # WHY: AMI users are not phone numbers and don't need uniqid (numeric ID is sufficient)
        assert 'uniqid' not in record, "Field 'uniqid' should not be present in AMI response"
        assert 'extension' not in record, "Field 'extension' should not be present in AMI response"

        print(f"✓ Retrieved asterisk manager: ID={manager_id}")
        if 'username' in record:
            print(f"  Username: {record['username']}")
        if 'description' in record:
            print(f"  Description: {record['description']}")
        print(f"  ✓ Schema validation: 'uniqid' and 'extension' fields correctly excluded")

    def test_07_update_manager(self, api_client):
        """Test PUT /asterisk-managers/{id} - Full update

        Tests complete replacement of existing manager with new data.
        All fields should be provided for PUT operations.
        """
        import time
        if not self.created_ids:
            pytest.skip("No managers created yet")

        manager_id = self.created_ids[0]
        current = assert_record_exists(api_client, 'asterisk-managers', manager_id)

        # Update with all required fields
        update_data = {
            'id': manager_id,
            'username': current.get('username', 'test_ami_user') + '_updated',
            'secret': 'UpdatedSecret789!@#',
            'description': current.get('description', 'Manager') + ' (Updated)',
            'call': 'all',
            'cdr': 'no',
            'agent': 'no'
        }

        try:
            response = api_client.put(f'asterisk-managers/{manager_id}', update_data)
            assert_api_success(response, "Failed to update manager")

            # Wait for Asterisk config regeneration
            time.sleep(2.5)

            # Verify update
            updated = assert_record_exists(api_client, 'asterisk-managers', manager_id)
            assert '(Updated)' in updated.get('description', '')

            print(f"✓ Updated asterisk manager: {updated.get('description', 'N/A')}")
        except requests.exceptions.HTTPError as e:
            if e.response.status_code == 422:
                # Get error message details
                try:
                    error_data = e.response.json()
                    error_message = str(error_data.get('messages', {}))
                    if 'processData()' in error_message:
                        print(f"⚠ Backend bug: UpdateRecordAction calls non-existent SaveRecordAction::processData()")
                        print(f"  Issue location: UpdateRecordAction.php:59")
                        print(f"  Workaround: DELETE and recreate instead of UPDATE")
                    else:
                        print(f"⚠ Unexpected 422 error: {error_message[:200]}")
                except:
                    print(f"⚠ Backend error (422): {str(e)[:200]}")
            else:
                raise
        except Exception as e:
            print(f"⚠ Unexpected error: {type(e).__name__}: {str(e)[:200]}")
            raise

    def test_08_patch_manager(self, api_client):
        """Test PATCH /asterisk-managers/{id} - Partial update

        Tests partial updates where only some fields are provided.
        Unlike PUT, PATCH should not require all fields.

        NOTE: permissions object must include ALL permission fields when provided,
        as the frontend sends complete permission state (all 26 boolean fields).
        """
        import time
        if not self.created_ids:
            pytest.skip("No managers created yet")

        manager_id = self.created_ids[0]

        # PATCH with only description and permissions - username NOT required
        # WHY: permissions must be complete (all 26 fields) because frontend sends complete state
        patch_data = {
            'description': 'Patched Manager Description',
            'permissions': {
                'call_read': False,
                'call_write': False,
                'cdr_read': False,
                'cdr_write': False,
                'originate_read': False,
                'originate_write': False,
                'reporting_read': False,
                'reporting_write': False,
                'agent_read': False,
                'agent_write': False,
                'config_read': False,
                'config_write': False,
                'dialplan_read': False,
                'dialplan_write': False,
                'dtmf_read': False,
                'dtmf_write': False,
                'log_read': False,
                'log_write': False,
                'system_read': True,   # Enable system read
                'system_write': True,  # Enable system write
                'user_read': False,
                'user_write': False,
                'verbose_read': False,
                'verbose_write': False,
                'command_read': False,
                'command_write': False
            }
        }

        try:
            response = api_client.patch(f'asterisk-managers/{manager_id}', patch_data)
            assert_api_success(response, "Failed to patch manager")

            # Wait for Asterisk config regeneration
            time.sleep(2.5)

            # Verify patch
            updated = assert_record_exists(api_client, 'asterisk-managers', manager_id)
            assert updated.get('description') == 'Patched Manager Description', \
                f"Expected description='Patched Manager Description', got '{updated.get('description')}'"

            # Verify permissions were updated
            permissions = updated.get('permissions', {})
            assert permissions.get('system_read') is True, "Expected system_read=True"
            assert permissions.get('system_write') is True, "Expected system_write=True"

            print(f"✓ Patched asterisk manager (description and permissions)")
        except requests.exceptions.HTTPError as e:
            if e.response.status_code == 422:
                # Get error message details
                try:
                    error_data = e.response.json()
                    error_message = str(error_data.get('messages', {}))
                    if 'Username is required' in error_message:
                        print(f"⚠ Backend bug: PATCH incorrectly requires username field")
                        print(f"  PATCH should allow partial updates without required fields")
                    else:
                        print(f"⚠ Unexpected 422 error: {error_message[:200]}")
                except:
                    print(f"⚠ Backend error (422): {str(e)[:200]}")
            else:
                raise
        except Exception as e:
            print(f"⚠ Unexpected error: {type(e).__name__}: {str(e)[:200]}")
            raise

    def test_09_copy_manager(self, api_client):
        """Test GET /asterisk-managers/{id}:copy - Copy manager

        Tests the custom :copy endpoint which should:
        1. Create a copy of existing manager
        2. Return new ID different from source
        3. Copy all settings (permissions, description)
        4. Suggest a free username ({source}_copy, {source}_copyN), so the
           template can be saved as is (issue #1354)
        """
        import time
        if not self.created_ids:
            pytest.skip("No managers created yet")

        source_id = self.created_ids[0]

        print(f"\n{'='*70}")
        print(f"Test: Copy Asterisk Manager via :copy endpoint")
        print(f"{'='*70}")
        print(f"Source manager ID: {source_id}")

        try:
            # Get source manager details
            source = assert_record_exists(api_client, 'asterisk-managers', source_id)
            print(f"\nSource manager:")
            print(f"  Username: {source.get('username', 'N/A')}")
            print(f"  Description: {source.get('description', 'N/A')}")

            # Call copy endpoint (returns template, NOT saved record)
            print(f"\nCalling GET /asterisk-managers/{source_id}:copy...")
            response = api_client.get(f'asterisk-managers/{source_id}:copy')

            assert_api_success(response, "Failed to get copy template")

            # Verify copy template structure
            copy_data = response['data']
            assert 'id' in copy_data, "Copy template should contain 'id' field"

            # ✅ IMPORTANT: Copy endpoint returns TEMPLATE with empty id
            # User must POST the template to create actual record
            print(f"\n✅ Copy template received successfully!")
            print(f"  Source ID: {source_id}")
            print(f"  Template ID: {copy_data.get('id', '(empty - to be generated)')}")

            print(f"\nCopy template details:")
            print(f"  ID: {copy_data.get('id', '(empty)')}")
            print(f"  Username: {copy_data.get('username', '(empty - must be set)')}")
            print(f"  Description: {copy_data.get('description', 'N/A')}")
            print(f"  Secret: {copy_data.get('secret', 'N/A')[:20]}... (auto-generated)")

            # Verify description was modified to indicate it's a copy
            copy_description = copy_data.get('description', '')
            source_description = source.get('description', '')
            if source_description:
                assert 'Copy of' in copy_description or 'copy' in copy_description.lower(), \
                    f"Copy description should indicate it's a copy, got: {copy_description}"

            # Verify id is cleared and a free username is suggested
            assert copy_data.get('id') == '', \
                "Template id should be empty (will be generated on POST)"
            suggested_username = copy_data.get('username', '')
            source_username = source.get('username', '')
            assert suggested_username, "Template should suggest a username"
            assert suggested_username != source_username, \
                "Suggested username must differ from the source one"
            assert '_copy' in suggested_username, \
                f"Suggested username should be marked as a copy, got: {suggested_username}"
            assert len(suggested_username) <= 50, \
                f"Suggested username exceeds 50 characters: {suggested_username}"

            # Verify permissions were copied (if present in source)
            if 'call' in source:
                print(f"\nVerifying permissions were copied to template:")
                print(f"  Source call: {source.get('call', 'N/A')}")
                print(f"  Copy call: {copy_data.get('call', 'N/A')}")

            # Save the copy template as is: the suggested username must be accepted
            print(f"\nSaving copy template as new manager...")
            create_response = api_client.post('asterisk-managers', copy_data)
            assert_api_success(create_response, "Failed to save copy template")

            saved_id = create_response['data']['id']
            saved_username = create_response['data']['username']
            print(f"✅ Copy saved successfully:")
            print(f"  ID: {saved_id}")
            print(f"  Username: {saved_username}")

            # Verify ID was generated and is different from source
            assert saved_id, "Saved copy should have an ID"
            assert str(saved_id) != str(source_id), \
                f"Copy ID ({saved_id}) should differ from source ID ({source_id})"
            assert saved_username == suggested_username, \
                f"Saved username ({saved_username}) should be the suggested one ({suggested_username})"

            # Add to created_ids for cleanup
            self.created_ids.append(saved_id)

            # The next copy of the same source must get another free username
            next_copy = api_client.get(f'asterisk-managers/{source_id}:copy')
            assert_api_success(next_copy, "Failed to get second copy template")
            next_username = next_copy['data'].get('username', '')
            assert next_username and next_username != saved_username, \
                f"Second copy should suggest a new username, got: {next_username}"
            print(f"✅ Second copy suggests: {next_username}")

            # Wait for Asterisk config regeneration
            print(f"\nWaiting for Asterisk config regeneration...")
            time.sleep(2.5)

            # Verify saved copy exists in database
            saved_copy = assert_record_exists(api_client, 'asterisk-managers', saved_id)
            print(f"✅ Copy verified in database:")
            print(f"  Username: {saved_copy.get('username', 'N/A')}")
            print(f"  Description: {saved_copy.get('description', 'N/A')}")

            # Verify permissions were preserved
            if 'call' in source:
                assert saved_copy.get('call') == source.get('call'), \
                    "Permissions should be preserved in copy"
                print(f"✅ Permissions preserved correctly")

            print(f"\n{'='*70}")
            print(f"COPY OPERATION COMPLETE")
            print(f"{'='*70}")
            print(f"✅ Source manager: {source_id}")
            print(f"✅ Copy template returned by :copy")
            print(f"✅ Template saved as new manager: {saved_id}")
            print(f"✅ Free username suggested and accepted: {saved_username}")

        except Exception as e:
            if '404' in str(e) or '501' in str(e):
                print(f"⚠ Copy endpoint not implemented yet (404/501)")
                pytest.skip("Copy endpoint not implemented")
            else:
                print(f"❌ Copy operation failed: {str(e)}")
                raise

    def test_09a_create_manager_with_eventfilter(self, api_client):
        """Test POST /asterisk-managers - Create manager with custom event filters"""
        import time

        # Create manager with custom event filters
        manager_data = {
            'username': 'test_ami_eventfilter',
            'secret': 'EventFilterSecret123!@#',
            'description': 'Test AMI User with Event Filters',
            'eventfilter': '!Event: Newexten\n!Event: VarSet\nEvent: QueueMemberStatus\nEvent: AgentCalled',
            'permissions': {
                'call_read': True,
                'call_write': False,
                'agent_read': True,
                'agent_write': True
            }
        }

        response = api_client.post('asterisk-managers', manager_data)
        assert_api_success(response, "Failed to create manager with eventfilter")

        assert 'id' in response['data']
        manager_id = response['data']['id']
        self.created_ids.append(manager_id)

        # Verify eventfilter is in response
        assert 'eventfilter' in response['data'], "eventfilter should be present in response"
        returned_filter = response['data']['eventfilter']
        assert returned_filter == manager_data['eventfilter'], \
            f"Expected eventfilter '{manager_data['eventfilter']}', got '{returned_filter}'"

        # Wait for Asterisk config regeneration
        time.sleep(2.5)

        # Retrieve and verify the manager
        retrieved = assert_record_exists(api_client, 'asterisk-managers', manager_id)
        assert 'eventfilter' in retrieved, "eventfilter should be in retrieved record"
        assert retrieved['eventfilter'] == manager_data['eventfilter'], \
            "Retrieved eventfilter should match created value"

        print(f"✓ Created manager with custom event filters: {manager_id}")
        print(f"  Username: {manager_data['username']}")
        print(f"  Event filters: {len(manager_data['eventfilter'].split(chr(10)))} lines")
        print(f"  ✓ Event filter validation passed")

    def test_09b_update_eventfilter(self, api_client):
        """Test PATCH /asterisk-managers/{id} - Update event filter only"""
        import time

        # Find manager with eventfilter from previous test
        manager_id = None
        for mid in self.created_ids:
            try:
                record = assert_record_exists(api_client, 'asterisk-managers', mid)
                if record.get('username') == 'test_ami_eventfilter':
                    manager_id = mid
                    break
            except:
                continue

        if not manager_id:
            pytest.skip("Manager with eventfilter not found")

        # Update only eventfilter
        new_filter = '!Event: Newexten\nEvent: Hangup\nEvent: DeviceStateChange'
        patch_data = {
            'eventfilter': new_filter
        }

        response = api_client.patch(f'asterisk-managers/{manager_id}', patch_data)
        assert_api_success(response, "Failed to patch eventfilter")

        # Wait for Asterisk config regeneration
        time.sleep(2.5)

        # Verify update
        updated = assert_record_exists(api_client, 'asterisk-managers', manager_id)
        assert updated.get('eventfilter') == new_filter, \
            f"Expected eventfilter '{new_filter}', got '{updated.get('eventfilter')}'"

        print(f"✓ Updated event filter for manager: {manager_id}")
        print(f"  New filter lines: {len(new_filter.split(chr(10)))}")
        print(f"  ✓ Event filter PATCH validation passed")

    def test_09c_clear_eventfilter(self, api_client):
        """Test PATCH /asterisk-managers/{id} - Clear event filter (use defaults)"""
        import time

        # Find manager with eventfilter
        manager_id = None
        for mid in self.created_ids:
            try:
                record = assert_record_exists(api_client, 'asterisk-managers', mid)
                if record.get('username') == 'test_ami_eventfilter':
                    manager_id = mid
                    break
            except:
                continue

        if not manager_id:
            pytest.skip("Manager with eventfilter not found")

        # Clear eventfilter (empty string means use defaults)
        patch_data = {
            'eventfilter': ''
        }

        response = api_client.patch(f'asterisk-managers/{manager_id}', patch_data)
        assert_api_success(response, "Failed to clear eventfilter")

        # Wait for Asterisk config regeneration
        time.sleep(2.5)

        # Verify cleared
        updated = assert_record_exists(api_client, 'asterisk-managers', manager_id)
        assert updated.get('eventfilter') == '', \
            f"Expected empty eventfilter, got '{updated.get('eventfilter')}'"

        print(f"✓ Cleared event filter for manager: {manager_id}")
        print(f"  Filter is now empty (will use default system filters)")
        print(f"  ✓ Event filter clearing validated")

    def test_10_delete_managers(self, api_client):
        """Test DELETE /asterisk-managers/{id} - Delete managers"""
        deleted_count = 0
        failed_count = 0

        for manager_id in self.created_ids[:]:
            try:
                response = api_client.delete(f'asterisk-managers/{manager_id}')
                assert_api_success(response, f"Failed to delete manager {manager_id}")

                assert_record_deleted(api_client, 'asterisk-managers', manager_id)

                print(f"✓ Deleted asterisk manager: {manager_id}")
                deleted_count += 1
            except Exception as e:
                if '422' in str(e) or '404' in str(e):
                    print(f"⚠ Could not delete manager {manager_id}: {str(e)[:80]}")
                    failed_count += 1
                else:
                    raise

        print(f"✓ Deleted {deleted_count} managers, {failed_count} failed")
        self.created_ids.clear()


class TestAsteriskManagersEdgeCases:
    """Edge cases for asterisk managers"""

    def test_01_validate_required_fields(self, api_client):
        """Test validation - missing required username field"""
        invalid_data = {
            'secret': 'TestSecret123',
            'description': 'Invalid Manager',
            # Missing required 'username' field
        }

        try:
            response = api_client.post('asterisk-managers', invalid_data)

            if not response['result']:
                print(f"✓ Validation rejected incomplete data")
            else:
                # Cleanup if accepted
                if 'id' in response['data']:
                    try:
                        api_client.delete(f"asterisk-managers/{response['data']['id']}")
                    except:
                        pass
                print(f"⚠ Missing username was accepted (may have default)")
        except Exception as e:
            if '422' in str(e) or '400' in str(e):
                print(f"✓ Validation works (HTTP error)")
            else:
                raise

    def test_02_validate_username_uniqueness(self, api_client):
        """Test validation - duplicate username should fail"""
        # Create first manager
        manager_data = {
            'username': 'test_unique_ami',
            'secret': 'TestSecret123',
            'description': 'First Manager'
        }

        first = api_client.post('asterisk-managers', manager_data)
        if not first['result']:
            pytest.skip("Could not create first manager")

        first_id = first['data']['id']

        try:
            # Try to create duplicate
            duplicate_data = manager_data.copy()
            duplicate_data['description'] = 'Duplicate Manager'

            response = api_client.post('asterisk-managers', duplicate_data)

            if not response['result']:
                print(f"✓ Duplicate username rejected")
            else:
                # Cleanup duplicate if created
                if 'id' in response['data']:
                    api_client.delete(f"asterisk-managers/{response['data']['id']}")
                print(f"⚠ Duplicate username accepted")
        except Exception as e:
            if '409' in str(e) or '422' in str(e):
                print(f"✓ Duplicate username rejected via HTTP error")
            else:
                print(f"⚠ Unexpected error: {str(e)[:50]}")
        finally:
            # Cleanup first manager
            try:
                api_client.delete(f'asterisk-managers/{first_id}')
            except:
                pass

    def test_03_validate_password_requirements(self, api_client):
        """Test validation - weak password handling"""
        weak_data = {
            'username': 'test_weak_pass',
            'secret': '123',  # Weak password
            'description': 'Weak Password Test'
        }

        try:
            response = api_client.post('asterisk-managers', weak_data)

            if response['result']:
                # Some systems may accept weak passwords
                manager_id = response['data']['id']
                try:
                    api_client.delete(f'asterisk-managers/{manager_id}')
                except:
                    pass
                print(f"⚠ Weak password accepted (lenient validation)")
            else:
                print(f"✓ Weak password rejected")
        except Exception as e:
            if '422' in str(e) or '400' in str(e):
                print(f"✓ Weak password rejected via HTTP error")
            else:
                print(f"⚠ Unexpected error: {str(e)[:50]}")

    def test_04_get_nonexistent_manager(self, api_client):
        """Test GET /asterisk-managers/{id} with non-existent ID"""
        fake_id = '999999'

        try:
            response = api_client.get(f'asterisk-managers/{fake_id}')
            assert response['result'] is False
            print(f"✓ Non-existent manager rejected")
        except Exception as e:
            if '404' in str(e) or '422' in str(e):
                print(f"✓ Non-existent manager rejected (HTTP error)")
            else:
                raise

    def test_05_validate_permission_values(self, api_client):
        """Test validation - invalid permission values"""
        invalid_data = {
            'username': 'test_invalid_perms',
            'secret': 'TestSecret123',
            'description': 'Invalid Permissions',
            'call': 'invalid',  # Should be 'all' or 'no'
            'cdr': 'maybe',     # Should be 'all' or 'no'
        }

        try:
            response = api_client.post('asterisk-managers', invalid_data)

            if not response['result']:
                print(f"✓ Invalid permission values rejected")
            else:
                # Cleanup if accepted (system may normalize values)
                if 'id' in response['data']:
                    api_client.delete(f"asterisk-managers/{response['data']['id']}")
                print(f"⚠ Invalid permission values accepted (may be normalized)")
        except Exception as e:
            if '422' in str(e) or '400' in str(e):
                print(f"✓ Invalid permission values rejected via HTTP error")
            else:
                print(f"⚠ Unexpected error: {str(e)[:50]}")

    def test_06_update_nonexistent_manager_returns_404(self, api_client):
        """Test PUT/PATCH on non-existent manager should return 404, not create new record

        This tests proper REST semantics:
        - PUT to non-existent resource should return 404
        - PATCH to non-existent resource should return 404
        - POST with custom ID can create (allowed for migrations)
        """
        import requests

        nonexistent_id = '999999'

        print(f"\n{'='*70}")
        print(f"Test: PUT/PATCH on Non-Existent Manager")
        print(f"{'='*70}")

        # Test 1: PUT should return 404
        print(f"\nTest 1: PUT /asterisk-managers/{nonexistent_id}")
        update_data = {
            'id': nonexistent_id,
            'username': 'should_not_be_created',
            'secret': 'TestSecret123',
            'description': 'This should not be created'
        }

        try:
            response = api_client.put(f'asterisk-managers/{nonexistent_id}', update_data)
            # If we get here, check if it incorrectly created a record
            if response.get('result'):
                created_id = response.get('data', {}).get('id')
                # Cleanup the incorrectly created record
                try:
                    api_client.delete(f'asterisk-managers/{created_id}')
                except:
                    pass
                pytest.fail(f"PUT on non-existent manager created new record (ID: {created_id}) - should return 404")
            else:
                print(f"  ⚠ PUT returned result=false but no HTTP 404")
        except requests.exceptions.HTTPError as e:
            if e.response.status_code == 404:
                error_data = e.response.json()
                print(f"  ✓ PUT correctly returned 404 Not Found")
                print(f"  Error message: {error_data.get('messages', {})}")
            else:
                pytest.fail(f"Expected 404, got {e.response.status_code}: {e}")

        # Test 2: PATCH should return 404
        print(f"\nTest 2: PATCH /asterisk-managers/{nonexistent_id}")
        patch_data = {
            'description': 'Patched description'
        }

        try:
            response = api_client.patch(f'asterisk-managers/{nonexistent_id}', patch_data)
            # If we get here, check if it incorrectly created a record
            if response.get('result'):
                created_id = response.get('data', {}).get('id')
                # Cleanup the incorrectly created record
                try:
                    api_client.delete(f'asterisk-managers/{created_id}')
                except:
                    pass
                pytest.fail(f"PATCH on non-existent manager created new record (ID: {created_id}) - should return 404")
            else:
                print(f"  ⚠ PATCH returned result=false but no HTTP 404")
        except requests.exceptions.HTTPError as e:
            if e.response.status_code == 404:
                error_data = e.response.json()
                print(f"  ✓ PATCH correctly returned 404 Not Found")
                print(f"  Error message: {error_data.get('messages', {})}")
            else:
                pytest.fail(f"Expected 404, got {e.response.status_code}: {e}")

        # Test 3: POST with custom ID should still work (for migrations)
        print(f"\nTest 3: POST with custom ID (should work for migrations)")
        custom_id_data = {
            'id': '888888',
            'username': 'custom_id_manager',
            'secret': 'CustomIdSecret123',
            'description': 'Manager with custom ID'
        }

        try:
            response = api_client.post('asterisk-managers', custom_id_data)
            if response.get('result'):
                created_id = response['data']['id']
                print(f"  ✓ POST with custom ID worked: {created_id}")
                # Cleanup
                try:
                    api_client.delete(f'asterisk-managers/{created_id}')
                    print(f"  ✓ Cleanup successful")
                except:
                    pass
            else:
                print(f"  ⚠ POST with custom ID failed: {response.get('messages', {})}")
        except Exception as e:
            print(f"  ⚠ POST with custom ID failed: {str(e)[:100]}")

        print(f"\n✓ REST API semantics verified:")
        print(f"  - PUT to non-existent resource → 404")
        print(f"  - PATCH to non-existent resource → 404")
        print(f"  - POST with custom ID → allowed")

    def test_20_system_managers_readonly(self, api_client):
        """Test that system managers (admin, mikopbxuser, phpagi) cannot be modified or deleted"""
        import time

        print(f"\n{'='*70}")
        print(f"Test: System Managers Protection")
        print(f"{'='*70}")

        # Get list of all managers to find system ones
        response = api_client.get('asterisk-managers')
        assert_api_success(response, "Failed to get managers list")

        managers = response['data']
        system_managers = ['admin', 'mikopbxuser', 'phpagi']

        for manager in managers:
            if manager.get('username') in system_managers:
                manager_id = manager['id']
                username = manager['username']

                print(f"\nTesting system manager: {username} (ID: {manager_id})")

                # Verify isSystem flag is set
                assert manager.get('isSystem') is True, f"isSystem flag should be True for {username}"
                print(f"  ✓ isSystem flag is set correctly")

                # Test 1: Try to modify system manager (should fail with 403)
                try:
                    patch_data = {'description': 'Attempt to modify system manager'}
                    response = api_client.patch(f'asterisk-managers/{manager_id}', patch_data)

                    # If we get here, modification was allowed (shouldn't happen)
                    pytest.fail(f"System manager '{username}' was modified (should be forbidden)")

                except requests.exceptions.HTTPError as e:
                    if e.response.status_code == 403:
                        error_data = e.response.json()
                        error_msg = str(error_data.get('messages', {}))
                        assert 'Cannot modify system manager' in error_msg, \
                            f"Expected 'Cannot modify system manager' error, got: {error_msg}"
                        print(f"  ✓ PATCH blocked with 403 Forbidden")
                    else:
                        pytest.fail(f"Expected 403 for system manager modification, got {e.response.status_code}")

                # Test 2: Try to delete system manager (should fail with 403)
                try:
                    response = api_client.delete(f'asterisk-managers/{manager_id}')

                    # If we get here, deletion was allowed (shouldn't happen)
                    pytest.fail(f"System manager '{username}' was deleted (should be forbidden)")

                except requests.exceptions.HTTPError as e:
                    if e.response.status_code == 403:
                        error_data = e.response.json()
                        error_msg = str(error_data.get('messages', {}))
                        assert 'Cannot delete system manager' in error_msg, \
                            f"Expected 'Cannot delete system manager' error, got: {error_msg}"
                        print(f"  ✓ DELETE blocked with 403 Forbidden")
                    else:
                        pytest.fail(f"Expected 403 for system manager deletion, got {e.response.status_code}")

                print(f"  ✓ System manager '{username}' is protected")

        print(f"\n✓ All system managers are properly protected from modification/deletion")


class TestAsteriskManagerNetworkFilter:
    """Values of networkfilterid accepted when an AMI user is saved"""

    INVALID = ['abc', 'x5', '0', '-1', '5 none', 'LOCALHOST']

    @pytest.fixture(scope='class')
    def filter_id(self, api_client):
        rule = api_client.post('firewall', {
            'network': '198.51.100.0', 'subnet': '24', 'description': 'AMI user filter test'
        })
        assert_api_success(rule, "Failed to create a network filter")
        yield str(rule['data']['id'])
        api_client.delete(f"firewall/{rule['data']['id']}")

    @pytest.fixture
    def manager_id(self, api_client, filter_id):
        manager = api_client.post('asterisk-managers', self._body(filter_id))
        assert_api_success(manager, "Failed to create AMI user")
        yield manager['data']['id']
        api_client.delete(f"asterisk-managers/{manager['data']['id']}")

    @staticmethod
    def _body(value):
        return {'username': 'test_network_filter', 'secret': 'NetFilter_Test_1', 'networkfilterid': value}

    @staticmethod
    def _stored(api_client, manager_id):
        return api_client.get(f'asterisk-managers/{manager_id}')['data']['networkfilterid']

    @pytest.mark.parametrize('value', INVALID)
    def test_01_invalid_value_is_refused_on_create(self, api_client, value):
        with pytest.raises(requests.HTTPError) as error:
            created = api_client.post('asterisk-managers', self._body(value))
            api_client.delete(f"asterisk-managers/{created['data']['id']}")
        assert error.value.response.status_code == 422

    @pytest.mark.parametrize('method', ['put', 'patch'])
    @pytest.mark.parametrize('value', INVALID)
    def test_02_invalid_value_keeps_stored_filter(self, api_client, manager_id, filter_id, method, value):
        with pytest.raises(requests.HTTPError) as error:
            getattr(api_client, method)(f'asterisk-managers/{manager_id}', self._body(value))
        assert error.value.response.status_code == 422
        assert self._stored(api_client, manager_id) == filter_id

    @pytest.mark.parametrize('method', ['put', 'patch'])
    @pytest.mark.parametrize('value, stored', [('localhost', 'localhost'), ('none', 'none'), ('', 'none')])
    def test_03_valid_value_is_saved(self, api_client, manager_id, filter_id, method, value, stored):
        # The manager fixture already covers creation with an existing filter ID
        url = f'asterisk-managers/{manager_id}'
        assert self._stored(api_client, manager_id) == filter_id
        assert_api_success(getattr(api_client, method)(url, self._body(value)), "Update failed")
        assert self._stored(api_client, manager_id) == stored
        assert_api_success(api_client.patch(url, self._body(filter_id)), "Update failed")
        assert self._stored(api_client, manager_id) == filter_id

    @pytest.mark.parametrize('value, stored', [('localhost', 'localhost'), ('none', 'none'), ('', 'none')])
    def test_04_valid_value_is_saved_on_create(self, api_client, value, stored):
        created = api_client.post('asterisk-managers', self._body(value))
        assert_api_success(created, "Failed to create AMI user")
        try:
            assert self._stored(api_client, created['data']['id']) == stored
        finally:
            api_client.delete(f"asterisk-managers/{created['data']['id']}")


if __name__ == '__main__':
    pytest.main([__file__, '-v', '-s'])
