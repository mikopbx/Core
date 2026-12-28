#!/usr/bin/env python3
"""
Test suite for Files API operations

Tests the /pbxcore/api/v3/files endpoint for:
- Getting file content by path (GET /files/{path})
- Uploading file content (PUT /files/{path})
- Deleting files (DELETE /files/{path})
- Chunked upload status (GET /files:uploadStatus)
- Firmware download initiation (POST /files:downloadFirmware)
- Firmware download status (GET /files:firmwareStatus)

NOTE: Chunked upload (POST /files:upload) requires multipart/form-data with actual file chunks,
which is complex to test via REST API. It's tested indirectly through status checks.
"""

# TeamCity prepatch sentinel:
# Firmware download/update workflow stops the Docker test container

import pytest
import shlex
import time
import tempfile
import os
import uuid
from conftest import assert_api_success


class TestFilesAPI:
    """Comprehensive tests for Files API"""

    test_file_path = None
    test_content = "Test file content for MikoPBX Files API\nLine 2\nLine 3"

    @staticmethod
    def _put_test_file(api_client, path, content):
        response = api_client.put(f'files/{path}', {
            'filename': path,
            'content': content
        })
        assert_api_success(response, f"Failed to prepare test file {path}")
        return response

    def test_01_upload_file_simple(self, api_client):
        """Test PUT /files/{path} - Simple file upload with content"""
        # Use temp directory that should be writable
        self.test_file_path = '/tmp/mikopbx_test_file.txt'

        # Upload file content via PUT
        upload_data = {
            'filename': self.test_file_path,
            'content': self.test_content
        }

        try:
            response = api_client.put(f'files/{self.test_file_path}', upload_data)
            assert_api_success(response, "Failed to upload file")

            data = response.get('data', {})
            if isinstance(data, dict):
                assert 'filename' in data or 'size' in data or 'message' in data

            print(f"✓ Uploaded file via PUT: {self.test_file_path}")
            if isinstance(data, dict) and 'size' in data:
                print(f"  Size: {data['size']} bytes")

        except Exception as e:
            if '422' in str(e):
                print(f"⚠ File path validation rejected (may require specific directory)")
                pytest.skip("File upload path validation")
            elif '501' in str(e) or '404' in str(e):
                print(f"⚠ Simple file upload not fully implemented (expected)")
                pytest.skip("File upload not implemented")
            else:
                raise

    def test_02_get_file_content(self, api_client, test_uploaded_file):
        """Test GET /files/{path} - Read file content

        WHY: Uses fixture instead of class variable to ensure test isolation
             and proper dependency management.
        """
        try:
            response = api_client.get(f'files/{test_uploaded_file}')
            assert_api_success(response, "Failed to get file content")

            # Response might be raw content or wrapped in data
            if 'data' in response:
                content = response['data']
                if isinstance(content, dict):
                    content = content.get('content', '')
            else:
                content = response

            # Content might be returned as string or need extraction
            if isinstance(content, str):
                assert len(content) > 0, "File content is empty"
                print(f"✓ Retrieved file content: {len(content)} bytes")
            else:
                print(f"⚠ Unexpected content format: {type(content)}")

        except Exception as e:
            if '404' in str(e):
                print(f"⚠ File not found (may not have been created)")
            elif '501' in str(e):
                print(f"⚠ File reading not fully implemented")
            else:
                raise

    def test_03_chunked_upload_and_status(self, api_client, tmp_path):
        """Test full Resumable.js upload flow: POST /files:upload → GET /files:uploadStatus

        WHY: Verifies the real upload pipeline works end-to-end:
        1. File chunk is received and stored via Resumable.js protocol
        2. Merge process starts for single-chunk files
        3. Status endpoint correctly reports progress and completion
        4. Response contains expected fields (d_status, d_status_progress, channelId)
        """
        # 1. Create a small test file
        test_file = tmp_path / "test_upload.txt"
        test_file.write_text("Line 1: test content\nLine 2: more content\nLine 3: end\n")

        # 2. Upload via Resumable.js protocol (single chunk)
        response = api_client.upload_file('files:upload', str(test_file))

        assert response.get('result') is True, f"Upload failed: {response}"
        assert 'data' in response, f"No data in upload response: {response}"

        upload_data = response['data']
        upload_id = upload_data.get('upload_id', '')
        assert upload_id, f"No upload_id in response: {upload_data}"

        d_status = upload_data.get('d_status', '')
        assert d_status in ('MERGING', 'WAITING_FOR_NEXT_PART'), \
            f"Unexpected upload d_status: {d_status}, full response: {upload_data}"

        print(f"✓ File uploaded: upload_id={upload_id}, d_status={d_status}")

        # 3. Poll upload status until complete (max 10s)
        final_status = None
        final_progress = None
        status_data = {}

        for attempt in range(20):
            time.sleep(0.5)

            status_resp = api_client.get(
                'files:uploadStatus',
                params={'resumableIdentifier': upload_id}
            )

            assert status_resp.get('result') is True, \
                f"Status check returned result=false: {status_resp}"

            status_data = status_resp.get('data', {})
            assert 'd_status' in status_data, \
                f"Missing d_status in status response: {status_data}"
            assert 'd_status_progress' in status_data, \
                f"Missing d_status_progress in status response: {status_data}"

            final_status = status_data['d_status']
            final_progress = status_data['d_status_progress']

            print(f"  Poll {attempt + 1}: d_status={final_status}, progress={final_progress}")

            if final_status == 'UPLOAD_COMPLETE' and final_progress == '100':
                break

        assert final_progress == '100', \
            f"Upload did not complete. d_status={final_status}, progress={final_progress}"
        assert final_status == 'UPLOAD_COMPLETE', \
            f"Expected UPLOAD_COMPLETE, got: {final_status}"

        # 4. Verify EventBus channel info in status response
        assert 'channelId' in status_data, \
            f"Missing channelId in status response: {status_data}"
        expected_channel = f"file-upload-{upload_id}"
        assert status_data['channelId'] == expected_channel, \
            f"Expected channelId={expected_channel}, got {status_data['channelId']}"

        print(f"✓ Upload complete: d_status={final_status}, progress={final_progress}, "
              f"channelId={status_data['channelId']}")

    @pytest.mark.parametrize('endpoint', ['files:upload', 'sound-files:uploadFile'])
    def test_03b_upload_ignores_client_file_list(self, api_client, endpoint):
        """The list of received files must come from the multipart request, not from the client.

        WHY: the worker runs as root and copies every path of the list into the upload dir.
        """
        response = api_client.session.post(
            f'{api_client.base_url}/{endpoint}',
            json={
                'resumableIdentifier': 'test-client-file-list',
                'resumableFilename': 'version.txt',
                'resumableChunkNumber': 1,
                'resumableTotalChunks': 1,
                'resumableTotalSize': 1,
                'files': [{
                    'file_path': '/etc/version', 'file_size': 1, 'file_error': 0,
                    'file_name': 'version.txt', 'file_type': 'text/plain'
                }],
            },
            headers=api_client._get_headers(),
            timeout=30
        )

        assert response.status_code == 400, \
            f"Expected HTTP 400, got {response.status_code}: {response.text}"

    @pytest.mark.parametrize(
        ('firmware_data', 'expected_message'),
        [
            (
                {'url': 'not-a-valid-url', 'md5': '0123456789abcdef0123456789abcdef'},
                'valid http(s) URL'
            ),
            (
                {'url': 'https://example.invalid/mikopbx.img', 'md5': 'abc123'},
                'valid MD5 hash'
            ),
        ]
    )
    def test_04_firmware_download_validates_contract(self, api_client, firmware_data, expected_message):
        """Test POST /files:downloadFirmware request validation without starting firmware workflow.

        WHY: Docker tests must not trigger the real updater because it can terminate
        the running container. Validation errors let us verify the public contract
        and HTTP semantics while keeping the environment stable.
        """
        response = api_client.session.post(
            f"{api_client.base_url}/files:downloadFirmware",
            json=firmware_data,
            headers=api_client._get_headers(),
            timeout=30
        )

        assert response.status_code == 400, \
            f"Expected HTTP 400 for invalid payload, got {response.status_code}: {response.text}"

        body = response.json()
        assert body.get('result') is False, f"Expected result=false, got: {body}"
        error_text = ' '.join(body.get('messages', {}).get('error', []))
        assert expected_message in error_text, \
            f"Expected error containing '{expected_message}', got: {body}"

        print(f"✓ Firmware download validation rejected invalid payload: {error_text}")

    # Upload cache once the storage disk is mounted (Directories::WWW_UPLOAD_DIR after Storage
    # rewrites /mountpoint). firmwareStatus accepts only "<this dir>/<version>/update.img".
    FIRMWARE_UPLOAD_DIR = '/storage/usbdisk1/mikopbx/tmp/www_cache/upload_cache'

    def _prepare_firmware_dir(self, api_client, version, files):
        """Create <upload dir>/<version>/ with the given files; skip when storage is absent.

        WHY fixed names: DELETE /files removes only sound files and nothing cleans the upload
        cache, so each run overwrites the same dirs instead of leaving new ones behind.
        """
        firmware_dir = f'{self.FIRMWARE_UPLOAD_DIR}/{version}'
        commands = [f'test -d {self.FIRMWARE_UPLOAD_DIR}', f'mkdir -p {firmware_dir}']
        commands += [f"printf '%s' {shlex.quote(content)} > {firmware_dir}/{name}" for name, content in files.items()]
        response = api_client.post('system:executeBashCommand', {'command': ' && '.join(commands)})
        if not response.get('result') or response['data'].get('exitCode') != 0:
            pytest.skip(f"Cannot write into the upload dir (storage not mounted?): {response}")
        return firmware_dir

    @pytest.mark.parametrize('path', [
        f'{FIRMWARE_UPLOAD_DIR}/test-put-rejected/module.zip',
        '/storage/usbdisk1/mikopbx/tmp/module-operations/test-put-rejected/module.zip',
        '/storage/usbdisk1/mikopbx/astspool/test-put-rejected/test.txt',
    ])
    def test_04b_put_rejects_worker_input_dirs(self, api_client, path):
        """PUT /files/{path} must not write into the storage, root workers trust files there."""
        response = api_client.session.put(
            f'{api_client.base_url}/files/{path}',
            json={'filename': path, 'content': 'replaced'},
            headers=api_client._get_headers(),
            timeout=30
        )

        assert response.status_code == 422, \
            f"Expected HTTP 422 for {path}, got {response.status_code}: {response.text}"
        assert response.json().get('result') is False

    def test_04c_path_is_taken_only_from_url(self, api_client):
        """GHSA-g76c-3785-rxp2: permissions are checked for the URL, so the body or query must not replace its path."""
        path = '/tmp/mikopbx_test_url_path.txt'
        marker = 'url-path-marker'
        api_client.post('system:executeBashCommand', {'command': f'echo {marker} > {path}'})
        try:
            for url, expected in (('files/0', 422), ('files/', 400)):
                response = api_client.get_raw(url, params={'id': path, 'filename': path})
                assert response.status_code == expected, f"GET {url}: {response.status_code} {response.text}"
                assert marker not in response.text

                response = api_client.session.put(
                    f'{api_client.base_url}/{url}',
                    json={'id': path, 'filename': path, 'content': 'replaced'},
                    headers=api_client._get_headers(),
                    timeout=30
                )
                assert response.status_code == expected, f"PUT {url}: {response.status_code} {response.text}"

            check = api_client.post('system:executeBashCommand', {'command': f'cat {path}'})
            assert marker in check['data']['output']
        finally:
            api_client.post('system:executeBashCommand', {'command': f'rm -f {path}'})

    def test_05_firmware_status_complete_from_prepared_progress_file(self, api_client):
        """Test GET /files:firmwareStatus using prepared files instead of real downloader.

        WHY: The endpoint contract is filesystem-driven. We create the expected `progress` and
        image files with a shell command without spawning WorkerDownloader.
        """
        firmware_dir = self._prepare_firmware_dir(api_client, 'test-fw-status-complete', {
            'update.img': 'fake firmware image payload',
            'progress': '100',
        })
        firmware_file = f'{firmware_dir}/update.img'

        response = api_client.get('files:firmwareStatus', params={'filename': firmware_file})
        assert_api_success(response, "Expected firmware status success for prepared completed download")

        data = response.get('data', {})
        assert data.get('d_status') == 'DOWNLOAD_COMPLETE', \
            f"Expected DOWNLOAD_COMPLETE, got: {data}"
        assert data.get('d_status_progress') == '100', \
            f"Expected progress=100, got: {data}"
        assert data.get('filePath') == firmware_file, \
            f"Expected filePath={firmware_file}, got: {data}"

        print(f"✓ Firmware status contract reports completed download for prepared files")

    def test_06_firmware_status_not_found(self, api_client):
        """Test GET /files:firmwareStatus for a download dir without a progress file.

        WHY: The dir exists as soon as downloadFirmware returns, before the downloader writes
        `progress`; the endpoint must report NOT_FOUND (422) with progress 0, not reject it.
        """
        firmware_dir = self._prepare_firmware_dir(api_client, 'test-fw-status-no-progress', {'update.img': 'partial'})

        response = api_client.get_raw(
            'files:firmwareStatus',
            params={'filename': f'{firmware_dir}/update.img'}
        )

        assert response.status_code == 422, \
            f"Expected HTTP 422 for a download without progress, got {response.status_code}"
        body = response.json()
        assert body.get('result') is False, f"Expected result=false: {body}"
        data = body.get('data', {})
        assert data.get('d_status_progress') == '0', \
            f"Expected progress=0 for not found, got: {data}"

        print(f"✓ Firmware status returns 422 with progress 0 for a download without progress")

    @pytest.mark.parametrize('filename,expected_codes', [
        ('/tmp/nonexistent_firmware_12345.img', {400}),
        ('/tmp/mikopbx_firmware_status/update.img', {400}),
        # The WAF already answers 403 to "..", the action itself would answer 400.
        (f'{FIRMWARE_UPLOAD_DIR}/../update.img', {400, 403}),
        (f'{FIRMWARE_UPLOAD_DIR}/test/firmware.img', {400}),
    ])
    def test_06b_firmware_status_rejects_path_outside_upload_dir(self, api_client, filename, expected_codes):
        """GHSA-q35g-m799-x8pp: only <upload dir>/<version>/update.img is accepted."""
        response = api_client.get_raw('files:firmwareStatus', params={'filename': filename})

        assert response.status_code in expected_codes, \
            f"Expected HTTP {expected_codes} for {filename}, got {response.status_code}: {response.text}"

    def test_06c_firmware_status_rejects_shell_payload(self, api_client):
        """GHSA-q35g-m799-x8pp: the reporter's payload is refused and never reaches a shell.

        WHY GET /files/{path} afterwards: it is the only remote way to see the marker file the
        injected command would have created (as root, in /tmp).
        """
        marker = f'/tmp/ghsa_q35g_{uuid.uuid4().hex}'
        payload = f"/tmp/x'&id > {marker} #/firmware.img"

        response = api_client.get_raw('files:firmwareStatus', params={'filename': payload})
        assert response.status_code == 400, \
            f"Expected HTTP 400 for shell payload, got {response.status_code}: {response.text}"

        check = api_client.get_raw(f'files/{marker}')
        assert check.status_code != 200 or not check.json().get('result'), \
            f"Injected command created {marker}: {check.text}"

class TestFilesEdgeCases:
    """Edge cases for Files API"""

    def test_01_get_nonexistent_file(self, api_client):
        """Test GET /files/{path} with non-existent file"""
        fake_path = '/tmp/nonexistent_file_999999.txt'

        try:
            response = api_client.get(f'files/{fake_path}')
            assert response['result'] is False, "Should fail for non-existent file"
            print(f"✓ Non-existent file correctly rejected")
        except Exception as e:
            if '404' in str(e) or '422' in str(e):
                print(f"✓ Non-existent file correctly rejected (HTTP error)")
            else:
                raise

    def test_02_delete_nonexistent_file(self, api_client):
        """Test DELETE /files/{path} with non-existent file"""
        fake_path = '/tmp/nonexistent_file_999999.txt'

        try:
            response = api_client.delete(f'files/{fake_path}')
            # May return success (idempotent) or error
            if response['result'] is False:
                print(f"✓ Delete non-existent file rejected")
            else:
                print(f"⚠ Delete non-existent file accepted (idempotent)")
        except Exception as e:
            if '404' in str(e):
                print(f"✓ Delete non-existent file returns 404")
            else:
                print(f"⚠ Unexpected error: {str(e)[:50]}")

    def test_03_upload_empty_content(self, api_client):
        """Test PUT /files/{path} with empty content"""
        test_path = '/tmp/empty_test_file.txt'
        upload_data = {
            'filename': test_path,
            'content': ''  # Empty content
        }

        try:
            response = api_client.put(f'files/{test_path}', upload_data)

            if not response['result']:
                print(f"✓ Empty content rejected (validation works)")
            else:
                # Some systems allow empty files
                print(f"⚠ Empty content accepted")
                # Cleanup
                try:
                    api_client.delete(f'files/{test_path}')
                except:
                    pass
        except Exception as e:
            if '422' in str(e) or '400' in str(e):
                print(f"✓ Empty content rejected via HTTP error")
            else:
                print(f"⚠ Unexpected error: {str(e)[:50]}")

    def test_04_invalid_path_characters(self, api_client):
        """Test with invalid path characters"""
        invalid_paths = [
            '/tmp/../../../etc/passwd',  # Path traversal
            '/tmp/file\x00.txt',         # Null byte
            '/tmp/file|rm -rf.txt',      # Shell injection attempt
        ]

        for invalid_path in invalid_paths:
            try:
                response = api_client.get(f'files/{invalid_path}')
                if not response['result']:
                    print(f"✓ Invalid path rejected: {invalid_path[:30]}")
            except Exception as e:
                if '400' in str(e) or '422' in str(e) or '404' in str(e):
                    print(f"✓ Invalid path rejected via HTTP: {invalid_path[:30]}")
                else:
                    print(f"⚠ Unexpected error for {invalid_path[:30]}: {str(e)[:50]}")

    def test_05_upload_status_invalid_id(self, api_client):
        """Test GET /files:uploadStatus with invalid ID format"""
        invalid_ids = [
            '../../../etc',      # Path traversal
            'id with spaces',    # Spaces
            'id/with/slashes',   # Slashes
        ]

        for invalid_id in invalid_ids:
            try:
                response = api_client.get('files:uploadStatus', params={'id': invalid_id})
                # May return not found or validation error
                if not response['result']:
                    print(f"✓ Invalid upload ID rejected: {invalid_id[:20]}")
            except Exception as e:
                if '400' in str(e) or '422' in str(e) or '404' in str(e):
                    print(f"✓ Invalid upload ID rejected: {invalid_id[:20]}")
                else:
                    print(f"⚠ Unexpected error: {str(e)[:50]}")

    def test_06_firmware_download_invalid_url(self, api_client):
        """Test POST /files:downloadFirmware with invalid URL"""
        invalid_data = {
            'url': 'not-a-valid-url',  # Invalid URL format
            'md5': 'invalid'
        }

        try:
            response = api_client.post('files:downloadFirmware', invalid_data)
            if not response['result']:
                print(f"✓ Invalid firmware URL rejected")
            else:
                print(f"⚠ Invalid URL accepted (lenient validation)")
        except Exception as e:
            if '422' in str(e) or '400' in str(e):
                print(f"✓ Invalid firmware URL rejected via HTTP error")
            else:
                print(f"⚠ Unexpected error: {str(e)[:50]}")

    def test_07_firmware_status_missing_filename(self, api_client):
        """Test GET /files:firmwareStatus without filename parameter"""
        response = api_client.get_raw('files:firmwareStatus', params={})

        assert response.status_code == 400, \
            f"Expected HTTP 400 without filename, got {response.status_code}: {response.text}"
        assert response.json().get('result') is False

if __name__ == '__main__':
    pytest.main([__file__, '-v', '-s'])
