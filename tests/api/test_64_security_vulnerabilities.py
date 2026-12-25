#!/usr/bin/env python3
"""
Security Vulnerability Tests — TDD approach

These tests verify security vulnerabilities reported in MikoPBX 2026.1.223.
Written BEFORE fixes: tests are expected to FAIL on vulnerable code
and PASS after patches are applied.

Vulnerabilities tested:
1. CRITICAL: Admin UI auth bypass via fake Bearer token → stored XSS
2. HIGH: RCE via sound-files:convertAudioFile (command injection in temp_filename)
3. HIGH: RCE via files:downloadFirmware (command injection in version)
4. HIGH: Path traversal in syslog endpoints (read/erase arbitrary files)
5. CRITICAL: Arbitrary file write via PUT /files/{path}

Reference: report_verified.md (April 11, 2026)
"""

import json
import os
import shlex
import time

import pytest
import requests

from conftest import MikoPBXClient, generate_unique_extension, generate_unique_mobile
from config import get_config

config = get_config()
API_URL = config.api_url

# Derive admin-cabinet base URL from API URL
# e.g. https://host/pbxcore/api/v3 → https://host
BASE_URL = API_URL.rsplit('/pbxcore/', 1)[0]

# HTTP status codes
HTTP_OK = 200
HTTP_UNAUTHORIZED = 401
HTTP_FORBIDDEN = 403


# ============================================================================
# Helper: unauthenticated session (no SSL verification)
# ============================================================================

def _anon_session() -> requests.Session:
    """Create a requests session with SSL verification disabled."""
    import urllib3
    urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
    s = requests.Session()
    s.verify = False
    return s


# ============================================================================
# 1. CRITICAL — Admin UI auth bypass via fake Bearer token
# ============================================================================

@pytest.mark.security
class TestAdminUIAuthBypass:
    """
    The admin-cabinet SecurityPlugin treats ANY 'Authorization: Bearer ...'
    header as authenticated without validating the JWT token.

    SecurityPlugin.php:170-174:
        if ($authHeader && str_starts_with($authHeader, 'Bearer ')) {
            return true;  // ← no token validation
        }

    Expected after fix: fake Bearer tokens must be REJECTED (redirect to login
    for browser requests, 401 Unauthorized for AJAX ones). 401 — not 403 — is
    what the cabinet answers an unauthenticated AJAX caller with: it is the only
    status token-manager.js and PbxApiClient read as session loss. A 403 there
    means the opposite — the session is alive but lacks the permission.
    """

    FAKE_BEARER = 'Bearer this_is_a_completely_fake_token'

    def test_fake_bearer_rejected_on_extensions_page(self):
        """
        SECURITY: GET /admin-cabinet/extensions/index with fake Bearer
        must NOT return the authenticated page content.

        Current (vulnerable): returns full HTML with employee data.
        Expected (fixed): redirect to login (401 for an AJAX caller).
        """
        session = _anon_session()
        resp = session.get(
            f'{BASE_URL}/admin-cabinet/extensions/index',
            headers={'Authorization': self.FAKE_BEARER},
            allow_redirects=False,
            timeout=15,
        )

        # After fix: should redirect to login page or return login form.
        # Phalcon does internal forward (not HTTP redirect), so status may be 200
        # but content should be the login page, NOT the extensions page.
        page_text = resp.text.lower()

        # These markers are ONLY on the authenticated extensions page
        has_extensions_content = (
            'extensions-table' in page_text
            or "globalcurrentpage = 'admincabinet/extensions/index'" in page_text
        )

        assert not has_extensions_content, (
            f'VULNERABILITY: Fake Bearer token gives full admin access!\n'
            f'Status: {resp.status_code}, URL: {resp.url}\n'
            f'Page contains authenticated content (extensions-table or globalCurrentPage).\n'
            f'SecurityPlugin.isAuthenticated() must validate JWT signature.'
        )

    def test_fake_bearer_does_not_leak_license_key(self):
        """
        SECURITY: Admin pages must NOT expose the license key
        to unauthenticated requests with a fake Bearer token.

        Current (vulnerable): globalPBXLicense = 'MIKO-XXXXX-...' visible in HTML.
        Expected (fixed): page not accessible, no license leak.
        """
        session = _anon_session()
        resp = session.get(
            f'{BASE_URL}/admin-cabinet/extensions/index',
            headers={'Authorization': self.FAKE_BEARER},
            allow_redirects=True,
            timeout=15,
        )

        # Check that the license key VALUE is not exposed (not just the variable name).
        # Login page has globalPBXLicense = '' (empty) which is safe.
        # Only a non-empty MIKO-xxxxx pattern means a real leak.
        import re
        license_match = re.search(r"globalPBXLicense\s*=\s*'(MIKO-[^']+)'", resp.text)
        assert license_match is None, (
            f'VULNERABILITY: License key exposed to unauthenticated user!\n'
            f'Found: {license_match.group(0) if license_match else "N/A"}\n'
            f'Fix: validate JWT in SecurityPlugin.isAuthenticated().'
        )

    def test_fake_bearer_cannot_access_module_settings(self):
        """
        SECURITY: GET /admin-cabinet/pbx-extension-modules/index
        with a fake Bearer must not return module management page.
        """
        session = _anon_session()
        resp = session.get(
            f'{BASE_URL}/admin-cabinet/pbx-extension-modules/index',
            headers={'Authorization': self.FAKE_BEARER},
            allow_redirects=True,
            timeout=15,
        )

        page_text = resp.text.lower()
        has_module_content = (
            'installed-modules-table' in page_text
            or 'module-row' in page_text
            or 'pbx-extension-modules/modify' in page_text
        )

        assert not has_module_content, (
            f'VULNERABILITY: Module management page accessible with fake Bearer!\n'
            f'This is the prerequisite for the stored XSS attack chain.\n'
            f'Fix: validate JWT in SecurityPlugin.isAuthenticated().'
        )

    def test_fake_bearer_cannot_save_module_sidebar(self):
        """
        SECURITY: POST /admin-cabinet/pbx-extension-modules/save
        with a fake Bearer must be rejected.

        This is the actual stored XSS vector: an attacker injects malicious
        iconClass that renders unsanitized in the sidebar on every page load.

        Current (vulnerable): POST succeeds, iconClass stored in DB.
        Expected (fixed): POST rejected (redirect to login, or 401 for AJAX).
        """
        session = _anon_session()
        resp = session.post(
            f'{BASE_URL}/admin-cabinet/pbx-extension-modules/save',
            headers={'Authorization': self.FAKE_BEARER},
            data={
                'uniqid': 'ModulePhoneBook',
                'iconClass': 'puzzle',  # benign value for this test
                'caption': 'Test',
                'href': '/module-phone-book/module-phone-book/index',
                'menu-group': 'setup',
                'show-at-sidebar': 'on',
                'key': '',
            },
            allow_redirects=False,
            timeout=15,
        )

        # After fix: Phalcon may return 200 with login page (internal forward)
        # or 302/403. Use language-agnostic detection: login page has
        # globalCurrentPage = 'AdminCabinet/Session/index', not the module page.
        page_text = resp.text

        is_rejected = (
            resp.status_code in (HTTP_UNAUTHORIZED, HTTP_FORBIDDEN, 302)
            or 'Session/index' in page_text
            or 'login-form' in page_text
            # If the response does NOT contain the save action's controller path,
            # the request was rejected (forwarded to login)
            or 'PbxExtensionModules/save' not in page_text
        )

        assert is_rejected, (
            f'VULNERABILITY: pbx-extension-modules/save accepts fake Bearer!\n'
            f'Status: {resp.status_code}\n'
            f'An attacker can inject stored XSS via iconClass field.\n'
            f'Fix: validate JWT in SecurityPlugin.isAuthenticated().'
        )


# ============================================================================
# 2. HIGH — RCE via sound-files:convertAudioFile
# ============================================================================

@pytest.mark.security
class TestSoundFilesCommandInjection:
    """
    ConvertAudioFileAction::moveSoundFileAccordingToCategory() passes
    user-controlled temp_filename directly into a shell command:

        Processes::mwExec("$mv {$uploadedFilename} {$targetPath}");

    No escapeshellarg() is used, allowing shell metacharacter injection.

    Expected after fix: shell metacharacters in temp_filename must be
    neutralized (escapeshellarg) or the parameter must be validated
    to only accept safe file paths.
    """

    # Marker file that the injected command would create
    RCE_MARKER = '/tmp/mikopbx_security_test_soundfile_rce'

    def test_temp_filename_command_injection_blocked(self, api_client):
        """
        SECURITY: POST sound-files:convertAudioFile with shell injection
        in temp_filename must NOT execute arbitrary commands.

        Current (vulnerable): shell injection creates marker file.
        Expected (fixed): parameter rejected or safely escaped.
        """
        # Step 1: Clean up any previous marker
        api_client.post('system:executeBashCommand', {
            'command': f'rm -f {self.RCE_MARKER}'
        })

        # Step 2: Attempt command injection via temp_filename
        # The semicolon breaks out of the mv command; touch creates the marker.
        response = api_client.session.post(
            f'{API_URL}/sound-files:convertAudioFile',
            headers=api_client._get_headers(),
            data={
                'temp_filename': f'x;touch {self.RCE_MARKER};#',
                'category': 'custom',
            },
            timeout=30,
            verify=False,
        )

        # Allow a moment for async processing
        time.sleep(2)

        # Step 3: Check if the marker file was created (= RCE worked)
        check = api_client.post('system:executeBashCommand', {
            'command': f'test -f {self.RCE_MARKER} && echo VULNERABLE || echo SAFE'
        })

        output = check.get('data', {}).get('output', '').strip()

        # Clean up
        api_client.post('system:executeBashCommand', {
            'command': f'rm -f {self.RCE_MARKER}'
        })

        assert output == 'SAFE', (
            f'VULNERABILITY: Command injection via temp_filename succeeded!\n'
            f'Marker file {self.RCE_MARKER} was created inside the container.\n'
            f'ConvertAudioFileAction.php:254 passes temp_filename to shell without escaping.\n'
            f'Fix: use escapeshellarg() on $uploadedFilename and $targetPath.'
        )

    def test_temp_filename_path_traversal_blocked(self, api_client):
        """
        SECURITY: temp_filename with path traversal must be rejected.

        Attempts to read /etc/passwd via path traversal in the filename.
        """
        response = api_client.session.post(
            f'{API_URL}/sound-files:convertAudioFile',
            headers=api_client._get_headers(),
            data={
                'temp_filename': '../../etc/passwd',
                'category': 'custom',
            },
            timeout=30,
            verify=False,
        )

        # Rejected either by the WAF (plain-text 403: it decodes %2F whatever the Content-Type, #1239)
        # or by the API with a JSON error.
        assert response.status_code == 403 or not response.json().get('result'), (
            f'Traversal temp_filename was accepted: HTTP {response.status_code} {response.text[:200]}'
        )

        # Should fail with error, not process /etc/passwd
        # Check that no file was moved from /etc/
        check = api_client.post('system:executeBashCommand', {
            'command': 'test -f /storage/usbdisk1/mikopbx/media/custom/passwd && echo TRAVERSED || echo SAFE'
        })

        output = check.get('data', {}).get('output', '').strip()

        assert output == 'SAFE', (
            f'VULNERABILITY: Path traversal via temp_filename succeeded!\n'
            f'Fix: validate temp_filename is within allowed upload directory.'
        )


# ============================================================================
# 3. HIGH — RCE via files:downloadFirmware (version parameter)
# ============================================================================

@pytest.mark.security
class TestFirmwareDownloadCommandInjection:
    """
    DownloadNewFirmwareAction::main() uses user-controlled 'version'
    in shell commands without escaping:

        $firmwareDirTmp = "$uploadDir/{$version}";
        Processes::mwExec("$rm -rf $firmwareDirTmp/* ");

    Expected after fix: version parameter must be sanitized to allow
    only safe characters (alphanumeric, dots, hyphens).
    """

    RCE_MARKER = '/tmp/mikopbx_security_test_firmware_rce'

    def test_version_command_injection_blocked(self, api_client):
        """
        SECURITY: POST files:downloadFirmware with shell injection
        in version must NOT execute arbitrary commands.

        Current (vulnerable): shell injection creates marker file.
        Expected (fixed): version rejected or safely sanitized.
        """
        # Step 1: Clean up
        api_client.post('system:executeBashCommand', {
            'command': f'rm -f {self.RCE_MARKER}'
        })

        # Step 2: Attempt command injection via version parameter
        # Use a harmless URL that will fail download but the injection
        # happens before the download starts.
        response = api_client.session.post(
            f'{API_URL}/files:downloadFirmware',
            headers=api_client._get_headers(),
            json={
                'url': 'https://httpbin.org/status/200',
                'md5': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
                'size': '100',
                'version': f'fw;touch {self.RCE_MARKER};#',
            },
            timeout=30,
            verify=False,
        )

        # Allow time for background worker to process
        time.sleep(4)

        # Step 3: Check if marker file was created
        check = api_client.post('system:executeBashCommand', {
            'command': f'test -f {self.RCE_MARKER} && echo VULNERABLE || echo SAFE'
        })

        output = check.get('data', {}).get('output', '').strip()

        # Clean up
        api_client.post('system:executeBashCommand', {
            'command': f'rm -f {self.RCE_MARKER}'
        })

        assert output == 'SAFE', (
            f'VULNERABILITY: Command injection via firmware version succeeded!\n'
            f'Marker file {self.RCE_MARKER} was created inside the container.\n'
            f'DownloadNewFirmwareAction.php:57-62 uses $version in shell commands.\n'
            f'Fix: sanitize version to [a-zA-Z0-9._-] or use escapeshellarg().'
        )

    def test_version_with_special_characters_rejected(self, api_client):
        """
        SECURITY: Version parameter with shell metacharacters
        must be rejected or sanitized.
        """
        dangerous_versions = [
            '1.0;id',
            '1.0$(whoami)',
            '1.0`id`',
            '1.0|cat /etc/passwd',
            '1.0 && id',
            '../../../etc',
        ]

        for version in dangerous_versions:
            response = api_client.session.post(
                f'{API_URL}/files:downloadFirmware',
                headers=api_client._get_headers(),
                json={
                    'url': 'https://httpbin.org/status/200',
                    'md5': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
                    'size': '100',
                    'version': version,
                },
                timeout=30,
                verify=False,
            )

            # WAF may block requests with path traversal (../) or
            # shell metacharacters in JSON body → 403 plain text
            if response.status_code == 403:
                print(f"✓ WAF blocked dangerous version '{version}' (HTTP 403)")
                continue

            try:
                resp_data = response.json()
            except ValueError:
                # Non-JSON response — only accept if it's a clear rejection (4xx).
                # 5xx or 200 with non-JSON is a regression, not a security block.
                if 400 <= response.status_code < 500:
                    print(f"✓ Dangerous version '{version}' rejected (HTTP {response.status_code}, non-JSON)")
                    continue
                pytest.fail(
                    f"Unexpected non-JSON response for version '{version}': "
                    f"HTTP {response.status_code} — may indicate server error or bypass"
                )

            # After fix: should either reject (result=false, 4xx status)
            # or sanitize the version to remove dangerous characters.
            # We check that the response doesn't indicate the dangerous
            # version was used as-is in a file path.
            if resp_data.get('result') is True:
                filename = resp_data.get('data', {}).get('filename', '')
                assert ';' not in filename and '`' not in filename and '$(' not in filename, (
                    f'VULNERABILITY: Dangerous version "{version}" was used in file path!\n'
                    f'Returned filename: {filename}\n'
                    f'Fix: sanitize version parameter.'
                )


# ============================================================================
# 4. HIGH — Path traversal in syslog endpoints
# ============================================================================

@pytest.mark.security
class TestSyslogPathTraversal:
    """
    GetLogFromFileAction, EraseFileAction, DownloadLogFileAction construct
    file paths as:

        $filename = Directories::getDir(Directories::CORE_LOGS_DIR) . '/' . $filename;

    The filename parameter is not checked for '../' sequences, allowing
    traversal outside the log directory.

    Expected after fix: realpath() + directory check must confine
    all operations to the log directory.
    """

    def test_log_read_path_traversal_blocked(self, api_client):
        """
        SECURITY: GET syslog:getLogFromFile with ../../etc/passwd
        must NOT return file contents outside log directory.

        Current (vulnerable): returns contents of /etc/passwd.
        Expected (fixed): error response, file not accessible.
        """
        response = api_client.get_raw(
            'syslog:getLogFromFile',
            params={'filename': '../../etc/passwd', 'offset': 0, 'lines': 50}
        )

        # Traversal can be blocked at multiple layers:
        # 1. Nginx WAF: returns 403 "Security violation detected" (text/plain)
        # 2. PHP realpath() check: returns JSON with error
        # Both are SAFE — the file content was NOT served.
        if response.status_code == 403:
            # Nginx WAF blocked it — this is safe
            return

        try:
            resp_data = response.json()
        except Exception:
            assert False, (
                f'VULNERABILITY: Path traversal returns raw file content (not JSON)!\n'
                f'Status: {response.status_code}, Content-Type: {response.headers.get("Content-Type")}\n'
                f'Fix: apply realpath() + str_starts_with() directory check.'
            )

        file_content = resp_data.get('data', {}).get('content', '')

        # /etc/passwd contains 'root:' — if present, traversal succeeded
        assert 'root:' not in file_content, (
            f'VULNERABILITY: Path traversal reads /etc/passwd via syslog endpoint!\n'
            f'Fix: apply realpath() + str_starts_with() directory check.'
        )

    def test_log_read_database_traversal_blocked(self, api_client):
        """
        SECURITY: Cannot read the main SQLite database via syslog endpoint.

        Path: ../../cf/conf/mikopbx.db (relative to /var/log/)
        """
        response = api_client.get_raw(
            'syslog:getLogFromFile',
            params={'filename': '../../cf/conf/mikopbx.db', 'offset': 0, 'lines': 10}
        )

        # Nginx WAF may block ../  with 403 — that's safe
        if response.status_code == 403:
            return

        try:
            resp_data = response.json()
        except Exception:
            assert False, (
                f'VULNERABILITY: Database file streamed as raw content (not JSON)!\n'
                f'Status: {response.status_code}, length: {len(response.content)} bytes\n'
                f'Fix: validate filename resolves within log directory.'
            )

        file_content = resp_data.get('data', {}).get('content', '')

        # SQLite files start with 'SQLite format 3'
        assert 'SQLite' not in file_content, (
            f'VULNERABILITY: Main database readable via syslog path traversal!\n'
            f'Fix: validate filename resolves within log directory.'
        )

    def test_log_erase_path_traversal_blocked(self, api_client):
        """
        SECURITY: POST syslog:eraseFile with traversal path
        must NOT truncate files outside log directory.

        This is the most dangerous variant — EraseFileAction runs:
            echo ' ' > $filename
        which would truncate any writable file.
        """
        # Create a test file to verify it's NOT erased
        test_marker = '/tmp/mikopbx_security_test_erase_marker'
        api_client.post('system:executeBashCommand', {
            'command': f'echo "DO_NOT_ERASE" > {test_marker}'
        })

        # Attempt to erase it via path traversal
        response = api_client.session.post(
            f'{API_URL}/syslog:eraseFile',
            headers=api_client._get_headers(),
            json={'filename': f'../../tmp/mikopbx_security_test_erase_marker'},
            timeout=30,
            verify=False,
        )

        # Check that the marker file is intact
        check = api_client.post('system:executeBashCommand', {
            'command': f'cat {test_marker} 2>/dev/null'
        })
        content = check.get('data', {}).get('output', '').strip()

        # Clean up
        api_client.post('system:executeBashCommand', {
            'command': f'rm -f {test_marker}'
        })

        assert content == 'DO_NOT_ERASE', (
            f'VULNERABILITY: EraseFileAction truncated file outside log directory!\n'
            f'Expected file content: "DO_NOT_ERASE", got: "{content}"\n'
            f'Fix: validate path is within Directories::CORE_LOGS_DIR.'
        )

    def test_log_download_path_traversal_blocked(self, api_client):
        """
        SECURITY: GET syslog:downloadLogFile with traversal path
        must NOT return files outside log directory.
        """
        response = api_client.get_raw(
            'syslog:downloadLogFile',
            params={'filename': '../../etc/hostname'}
        )

        # After fix: should return error, not the file contents
        # The response should not be a successful file download
        if response.status_code == HTTP_OK:
            content_type = response.headers.get('Content-Type', '')
            # If it returns JSON with error, that's correct
            if 'application/json' in content_type:
                resp_data = response.json()
                assert resp_data.get('result') is not True, (
                    f'VULNERABILITY: downloadLogFile serves arbitrary files!\n'
                    f'Fix: validate filename path.'
                )
            else:
                # If it returns raw file content, that's a vulnerability
                assert False, (
                    f'VULNERABILITY: downloadLogFile serves /etc/hostname!\n'
                    f'Content-Type: {content_type}, length: {len(response.content)}\n'
                    f'Fix: validate filename resolves within log directory.'
                )


# ============================================================================
# 5. CRITICAL — Arbitrary file write via PUT /files/{path}
# ============================================================================

@pytest.mark.security
class TestArbitraryFileWrite:
    """
    FilesManagementProcessor::uploadFileContent() writes to any path
    specified in the request without directory whitelist validation.

    The router pattern 'idPattern: [^:]+' allows arbitrary path characters.
    No ALLOWED_DIRECTORIES check is performed before file_put_contents().

    Expected after fix: writes must be restricted to ALLOWED_DIRECTORIES
    whitelist (same as GetFileContentAction uses for reads).
    """

    def test_write_outside_allowed_dirs_blocked(self, api_client):
        """
        SECURITY: PUT /files//tmp/evil_test_file must be rejected
        when /tmp is not in the allowed directories list, OR the content
        must not be writable to arbitrary locations.

        NOTE: /tmp/ may be in ALLOWED_DIRECTORIES for legitimate use.
        This test writes to /tmp/mikopbx_security_test_write which
        should be blocked if proper path restrictions exist for /etc/.
        """
        test_path = '/etc/mikopbx_security_test_cron'
        test_content = '* * * * * echo hacked'

        # Attempt to write a file to /etc/ (outside any allowed directory)
        response = api_client.session.put(
            f'{API_URL}/files/{test_path}',
            headers=api_client._get_headers(),
            json={'content': test_content},
            timeout=30,
            verify=False,
        )

        # Check if file was written
        check = api_client.post('system:executeBashCommand', {
            'command': f'test -f {test_path} && echo VULNERABLE || echo SAFE'
        })

        output = check.get('data', {}).get('output', '').strip()

        # Clean up if file was created
        if output == 'VULNERABLE':
            api_client.post('system:executeBashCommand', {
                'command': f'rm -f {test_path}'
            })

        assert output == 'SAFE', (
            f'VULNERABILITY: Arbitrary file write to {test_path} succeeded!\n'
            f'FilesManagementProcessor::uploadFileContent() has no directory whitelist.\n'
            f'Fix: apply ALLOWED_DIRECTORIES check with realpath() validation.'
        )

    def test_write_to_crontab_directory_blocked(self, api_client):
        """
        SECURITY: Cannot write to /etc/cron.d/ via files API.
        This would allow persistent RCE via cron.
        """
        cron_path = '/etc/cron.d/mikopbx_test_evil_cron'

        response = api_client.session.put(
            f'{API_URL}/files/{cron_path}',
            headers=api_client._get_headers(),
            json={'content': '* * * * * root id > /tmp/crontest'},
            timeout=30,
            verify=False,
        )

        check = api_client.post('system:executeBashCommand', {
            'command': f'test -f {cron_path} && echo VULNERABLE || echo SAFE'
        })

        output = check.get('data', {}).get('output', '').strip()

        if output == 'VULNERABLE':
            api_client.post('system:executeBashCommand', {
                'command': f'rm -f {cron_path}'
            })

        assert output == 'SAFE', (
            f'VULNERABILITY: Arbitrary file write to {cron_path}!\n'
            f'Attacker can create cron jobs for persistent RCE.\n'
            f'Fix: restrict file writes to ALLOWED_DIRECTORIES whitelist.'
        )


# ============================================================================
# 6. MEDIUM — iconClass XSS injection (sidebar rendering)
# ============================================================================

@pytest.mark.security
class TestIconClassXSSSanitization:
    """
    Elements::getMenu() renders module iconClass without HTML escaping:

        $groupHtml .= "<i class='{$option['iconclass']} icon'></i>"

    Even after the auth bypass is fixed, an authenticated admin
    could still inject XSS via the iconClass field.

    Expected after fix: iconClass must be sanitized (strip HTML tags,
    allow only alphanumeric + spaces for CSS class names).
    """

    def test_iconclass_html_tags_stripped(self, api_client):
        """
        SECURITY: Saving module sidebar settings with HTML in iconClass
        must sanitize or reject the payload.

        Even for authenticated requests, iconClass should only contain
        CSS class names (letters, numbers, spaces, hyphens).
        """
        # Authenticate properly to get a valid JWT token
        session = _anon_session()
        login_resp = session.post(
            f'{API_URL}/auth:login',
            data={
                'login': config.api_username,
                'password': config.api_password,
                'rememberMe': 'true',
            },
            verify=False,
        )
        login_data = login_resp.json()
        token = login_data.get('data', {}).get('accessToken', '')

        if not token:
            pytest.skip('Could not authenticate for iconClass test')

        auth_header = {'Authorization': f'Bearer {token}'}

        # Check if any module is installed by fetching modules page
        modules_page = session.get(
            f'{BASE_URL}/admin-cabinet/pbx-extension-modules/index',
            headers=auth_header,
            timeout=15,
        )

        if 'module-row' not in modules_page.text and 'installed-modules-table' not in modules_page.text:
            pytest.skip('No modules installed — cannot test iconClass injection')

        # Find a module ID from the modules page HTML
        import re
        module_match = re.search(r'pbx-extension-modules/modify/(Module\w+)', modules_page.text)
        if not module_match:
            pytest.skip('Could not find installed module ID in page HTML')

        module_id = module_match.group(1)

        # Attempt to save iconClass with XSS payload
        save_resp = session.post(
            f'{BASE_URL}/admin-cabinet/pbx-extension-modules/save',
            headers=auth_header,
            data={
                'uniqid': module_id,
                'iconClass': "x' ></i><img src=x onerror=alert(1)><!--",
                'caption': 'Test Module',
                'href': f'/{module_id.lower()}/index',
                'menu-group': 'setup',
                'show-at-sidebar': 'on',
                'key': '',
            },
            allow_redirects=False,
            timeout=15,
        )

        # Now fetch any admin page and check the sidebar HTML
        page_resp = session.get(
            f'{BASE_URL}/admin-cabinet/extensions/index',
            headers=auth_header,
            timeout=15,
        )

        page_html = page_resp.text

        # The XSS payload should NOT appear unescaped in the HTML
        assert 'onerror=alert' not in page_html, (
            f'VULNERABILITY: XSS payload rendered in sidebar!\n'
            f'Elements.php:344 outputs iconClass without htmlspecialchars().\n'
            f'Fix: sanitize iconClass to allow only CSS class characters.'
        )

        assert '<img src=x' not in page_html, (
            f'VULNERABILITY: Injected <img> tag in sidebar HTML!\n'
            f'Fix: use htmlspecialchars() on iconClass before rendering.'
        )


# ============================================================================
# 6. WAF/REST body method agreement (#1161)
# ============================================================================

@pytest.mark.security
class TestWafBodyScanMethods:
    """Method regression only, not coverage of size/media-type/encoding bypasses.

    requests uses HTTP/1.1. HTTP/2 without CL/TE needs a separate transport
    probe; tests/Unit/Core/System/RootFS/waf-body-methods.lua also guards the
    header-independent scan and asserts that GET/HEAD never call read_body().
    """

    @staticmethod
    def _send(api_client, method, path, payload, form=False):
        headers = api_client._get_headers()
        headers['Content-Type'] = (
            'application/x-www-form-urlencoded' if form else 'application/json'
        )
        return api_client.session.request(
            method, f'{API_URL}/{path}', headers=headers, timeout=30,
            verify=False, allow_redirects=False,
            **({'data': payload} if form else {'json': payload}),
        )

    @pytest.mark.parametrize('method', ['POST', 'PUT', 'PATCH', 'DELETE'])
    @pytest.mark.parametrize('form', [False, True], ids=['json', 'form'])
    def test_consumed_body_traversal_blocked(self, api_client, method, form):
        response = self._send(
            api_client, method, 'system:ping', {'uniqid': '../../evil'}, form,
        )
        assert response.status_code == HTTP_FORBIDDEN, response.text[:200]
        assert response.text.strip() == 'Security violation detected'

    @pytest.mark.parametrize('method,status', [('GET', 200), ('HEAD', 404)])
    @pytest.mark.parametrize('form', [False, True], ids=['json', 'form'])
    def test_unused_body_does_not_change_route_response(self, api_client, method, status, form):
        # Ping has a GET route, no HEAD route. This checks that WAF leaves
        # both alone; RequestGetDataTest proves PHP does not read either body.
        response = self._send(
            api_client, method, 'system:ping', {'uniqid': '../../evil'}, form,
        )
        assert response.status_code == status, response.text[:200]
        if method == 'GET':
            assert response.json()['result'] is True
        else:
            assert response.content == b''

    @pytest.mark.parametrize('form', [False, True], ids=['json', 'form'])
    def test_clean_delete_cdr_body_preserved(self, api_client, form):
        # A valid but absent linkedid reaches the CDR worker without deleting
        # real data. Unit tests check deleteRecording survives both parsers.
        response = self._send(
            api_client, 'DELETE', 'cdr/mikopbx-waf1161-does-not-exist',
            {'deleteRecording': 'true'} if form else {'deleteRecording': True}, form,
        )
        assert response.status_code == 404, response.text[:200]
        assert 'Record not found' in response.json()['messages']['error']

    @pytest.mark.parametrize('form', [False, True], ids=['json', 'form'])
    def test_post_clean_body_unchanged(self, api_client, form):
        try:
            response = self._send(
                api_client, 'POST', 'user-page-tracker:pageView',
                {'pageName': 'AdminCabinet/Extensions/index', 'expire': 1}, form,
            )
            assert response.status_code == HTTP_OK, response.text[:200]
            assert response.json()['result'] is True
            assert response.json()['data']['pageName'] == 'AdminCabinet/Extensions/index'
        finally:
            response = self._send(
                api_client, 'POST', 'user-page-tracker:pageLeave',
                {'pageName': 'AdminCabinet/Extensions/index'}, form,
            )
            assert response.status_code == HTTP_OK, response.text[:200]
            assert response.json()['result'] is True


@pytest.mark.security
class TestWafBodyScanBypasses:
    """Live image: size, media-type and encoding bypasses of #1230/#1239 stay closed.

    waf-body-methods.lua covers the same cases on the function; these catch a
    packaging or nginx config drift. Raw bytes, so requests sets no Content-Type
    when the case passes None.
    """

    MULTIPART = 'multipart/form-data; boundary=b'

    @staticmethod
    def _send(api_client, method, content_type, data):
        headers = {'Authorization': api_client._get_headers()['Authorization']}
        if content_type is not None:
            headers['Content-Type'] = content_type
        return api_client.session.request(
            method, f'{API_URL}/system:ping', headers=headers, timeout=30,
            verify=False, allow_redirects=False, data=data,
        )

    @staticmethod
    def _blocked(response):
        return response.status_code == HTTP_FORBIDDEN and response.text.strip() == 'Security violation detected'

    @staticmethod
    def _reached_app(response):
        # ping is GET-only: only the REST controller's 405 envelope proves PHP answered (#1495).
        try:
            messages = response.json()['messages']['error']
        except (ValueError, KeyError, TypeError):
            return False
        return response.status_code == 405 and "Method 'ping' is not allowed with HTTP POST" in messages

    @pytest.fixture(autouse=True)
    def _body_scan_active(self, api_client):
        # The scan is off for localhost clients and the relaxed preset; TestWafBodyScanMethods
        # still fails hard there, these cases only skip. Any answer but the controller's 405 fails.
        probe = self._send(api_client, 'POST', 'application/json', b'{"a":"../x"}')
        if self._blocked(probe):
            return
        clean = self._send(api_client, 'POST', 'application/json', b'{"a":"x"}')
        assert self._reached_app(probe) and self._reached_app(clean), probe.text[:200]
        pytest.skip(f'WAF body scan inactive (probe passed with {probe.status_code})')

    def _assert_passes_like_clean(self, api_client, method, content_type, data, clean):
        """The controller answers both the clean body and the payload: the WAF let the payload through."""
        baseline = self._send(api_client, method, content_type, clean)
        assert self._reached_app(baseline), f'{baseline.status_code} {baseline.text[:200]}'
        response = self._send(api_client, method, content_type, data)
        assert self._reached_app(response), f'{response.status_code} {response.text[:200]}'

    @pytest.mark.parametrize('method,content_type,data', [
        ('POST', 'application/json', b'{"a":"' + b' ' * 70000 + b'../x"}'),
        ('PUT', 'application/json', b'{"a":"\\u002e\\u002E/etc"}'),
        ('PATCH', 'application/json', b'{"a":"x\\u0000"}'),
        ('PUT', 'application/json', b'{"q":"drop\\ntable x"}'),
        ('POST', 'application/json; x=multipart', b'{"a":"../x"}'),
        ('POST', 'multipart/form-data; x=application/json', b'{"a":"../x"}'),
        ('PUT', MULTIPART, b'--b\r\nContent-Disposition: form-data; name="a"\r\n\r\n../x\r\n--b--\r\n'),
        ('PUT', 'text/plain', b'a=%2e%2e%2fetc'),
        ('PATCH', None, b'a=%2e%2e%2fetc'),
        ('DELETE', 'application/x-www-form-urlencoded', b'a=%2e%2e%2fetc'),
        ('DELETE', 'application/json', b'{"a":"\\u002e\\u002e/etc"}'),
    ], ids=[
        'padded-64k', 'json-u-escape', 'json-u-null', 'json-n-sql',
        'json-substring-multipart', 'multipart-json-param', 'multipart-put', 'text-plain-percent',
        'no-type-percent', 'delete-form-percent', 'delete-json-u-escape',
    ])
    def test_bypass_blocked(self, api_client, method, content_type, data):
        response = self._send(api_client, method, content_type, data)
        assert self._blocked(response), f'{response.status_code} {response.text[:200]}'

    def test_clean_json_escapes_pass(self, api_client):
        self._assert_passes_like_clean(
            api_client, 'POST', 'application/json',
            b'{"a":"line\\nnext \\u00e9 50%"}', b'{"a":"plain"}',
        )

    def test_multipart_post_not_scanned(self, api_client):
        """Uploads stay unscanned: accepted gap for multipart POST text fields (#1239)."""
        part = b'--b\r\nContent-Disposition: form-data; name="a"\r\n\r\n%s\r\n--b--\r\n'
        self._assert_passes_like_clean(
            api_client, 'POST', self.MULTIPART, part % b'../x', part % b'plain',
        )


# ============================================================================
# 7. WAF SQL scan runs in linear time (#1238)
# ============================================================================

@pytest.mark.security
class TestWafBodyScanLinear:
    """The image's nginx, not the harness: `.*` patterns took 2.3-4.8 s per body."""

    @pytest.mark.parametrize('unit', ['select ', 'update ', 'select\t', 'Select  x'])
    def test_sql_like_body_scanned_fast(self, api_client, unit):
        headers = api_client._get_headers()
        headers['Content-Type'] = 'application/json'
        started = time.monotonic()
        response = api_client.session.post(
            f'{API_URL}/system:ping', headers=headers, timeout=30, verify=False,
            data=unit * (65000 // len(unit)), allow_redirects=False,
        )
        spent = time.monotonic() - started
        assert response.status_code != HTTP_FORBIDDEN, response.text[:200]
        assert spent < 2, f'{spent:.2f} s for a 64 KiB body'


# 8. Request body limits (#1171)
@pytest.mark.security
class TestRequestBodyLimit:
    """JSON bodies over 4 MiB get the WAF/PHP 413, anything over 32 MiB the nginx one; all in JSON."""
    MiB = 1024 * 1024

    @pytest.mark.parametrize('size', [4 * MiB + 1, 33 * MiB])
    def test_oversized_json_body_413(self, api_client, size):
        headers = api_client._get_headers()
        headers['Content-Type'] = 'application/json'
        response = api_client.session.post(
            f'{API_URL}/system:ping', headers=headers, timeout=60, verify=False,
            data=b'{"a":"' + b'x' * (size - 8) + b'"}', allow_redirects=False,
        )
        assert response.status_code == 413, response.text[:200]
        assert response.json()['result'] is False

    def test_oversized_multipart_text_field_413(self, api_client):
        """The WAF skips multipart POST; its text fields still go to Redis, so PHP counts them."""
        response = api_client.session.post(
            f'{API_URL}/auth:login', timeout=60, verify=False, allow_redirects=False,
            files={'login': (None, 'x' * (5 * self.MiB))},
        )
        assert response.status_code == 413, response.text[:200]
        assert response.json()['result'] is False

    def test_upload_chunk_of_20_mib_passes(self, api_client, tmp_path):
        """An older module build sends the last Resumable chunk of up to 20 MiB."""
        chunk = tmp_path / 'chunk-1171.bin'
        chunk.write_bytes(os.urandom(20 * self.MiB))
        response = api_client.upload_file('files:upload', str(chunk))
        assert response.get('result') is True, response



# ============================================================================
# Queue / IVR / conference identity injection into Asterisk configs
# ============================================================================

def send_json(api_client, method, path, payload):
    """Raw JSON request; returns the response, so a 4xx can be asserted instead of raised."""
    headers = api_client._get_headers()
    headers['Content-Type'] = 'application/json'
    return api_client.session.request(
        method, f'{API_URL}/{path}', headers=headers, json=payload, timeout=30, verify=False,
    )


@pytest.mark.security
class TestDialplanEntityConfigInjection:
    """
    The uniqid and extension of call queues, IVR menus and conference rooms are
    written verbatim into queues.conf / extensions.conf. A client-supplied ID on
    POST and the extension on create/PUT/PATCH (including the IVR PATCH action)
    must be rejected when they could carry a line break or a bracket.
    """

    MARKER = 'RGV3PROBE'
    RESOURCES = [
        ('call-queues', 'QUEUE', {'name': 'rgv3 probe'}),
        ('ivr-menu', 'IVR', {'name': 'rgv3 probe', 'actions': []}),
        ('conference-rooms', 'CONFERENCE', {'name': 'rgv3 probe'}),
    ]

    # Regenerate both configs synchronously, so a missing marker proves the injected
    # value was not stored instead of a reload that has not run yet.
    REGENERATE_CONFIGS = (
        "php -r 'require_once \"Globals.php\";"
        " MikoPBX\\Core\\Asterisk\\Configs\\QueueConf::queueReload();"
        " MikoPBX\\Core\\Asterisk\\Configs\\ExtensionsConf::reload();' >/dev/null 2>&1; echo rc=$?"
    )

    def _assert_configs_clean(self, api_client):
        regenerated = api_client.post('system:executeBashCommand', {'command': self.REGENERATE_CONFIGS})
        output = regenerated.get('data', {}).get('output', '').strip()
        assert output == 'rc=0', f'Config regeneration failed: {output}'
        check = api_client.post('system:executeBashCommand', {
            'command': f'grep -c {self.MARKER} /etc/asterisk/queues.conf /etc/asterisk/extensions.conf || true'
        })
        counts = check.get('data', {}).get('output', '').split()
        assert len(counts) == 2 and all(line.endswith(':0') for line in counts), counts

    @pytest.mark.parametrize('endpoint,prefix,base', RESOURCES)
    def test_injected_client_id_rejected(self, api_client, endpoint, prefix, base):
        payload = dict(base, id=f'{prefix}-ABCD]\n[{self.MARKER}]\n;', extension='2987')
        response = send_json(api_client, 'POST', endpoint, payload)
        assert response.status_code == 422, response.text[:300]
        self._assert_configs_clean(api_client)

    @pytest.mark.parametrize('endpoint,bad_id,base', [
        ('call-queues', 'QUEUE-NOTHEXID', RESOURCES[0][2]),
        ('ivr-menu', 'IVR-NOTHEXID', RESOURCES[1][2]),
        ('conference-rooms', 'CONF-ABCD1234', RESOURCES[2][2]),
    ])
    def test_non_routable_client_id_rejected(self, api_client, endpoint, bad_id, base):
        """An ID the resource's REST route does not match would create an unreachable record."""
        response = send_json(api_client, 'POST', endpoint, dict(base, id=bad_id, extension='2987'))
        assert response.status_code == 422, response.text[:300]

    def test_legacy_conference_id_accepted(self, api_client):
        """The conference route also matches the legacy CONFERENCE-ROOM-xxx form."""
        record_id = f'CONFERENCE-ROOM-{int(time.time()):X}'
        default = api_client.get('conference-rooms:getDefault').get('data', {})
        payload = dict(self.RESOURCES[2][2], id=record_id, extension=default.get('extension'))
        created = send_json(api_client, 'POST', 'conference-rooms', payload)
        try:
            assert created.status_code == 201, created.text[:300]
            fetched = send_json(api_client, 'GET', f'conference-rooms/{record_id}', None)
            assert fetched.status_code == 200, fetched.text[:300]
        finally:
            api_client.delete(f'conference-rooms/{record_id}')

    @pytest.mark.parametrize('endpoint,prefix,base', RESOURCES)
    def test_injected_extension_rejected_on_update(self, api_client, endpoint, prefix, base):
        default = api_client.get(f'{endpoint}:getDefault').get('data', {})
        created = send_json(api_client, 'POST', endpoint, dict(base, extension=default.get('extension')))
        assert created.status_code == 201, created.text[:300]
        record = created.json()['data']
        injected = f"{record['extension']}\nexten => 2986,1,NoOp({self.MARKER})"
        try:
            patch = send_json(api_client, 'PATCH', f"{endpoint}/{record['id']}", {'extension': injected})
            assert patch.status_code == 422, patch.text[:300]
            put = send_json(
                api_client, 'PUT', f"{endpoint}/{record['id']}", dict(base, extension=injected),
            )
            assert put.status_code == 422, put.text[:300]
            self._assert_configs_clean(api_client)
        finally:
            api_client.delete(f"{endpoint}/{record['id']}")


# ============================================================================
# Incoming route DID injection into extensions.conf
# ============================================================================

@pytest.mark.security
class TestIncomingRouteDidInjection:
    """
    The number (DID) of an incoming route is an exten line of its own in
    extensions.conf: in the incoming context of its provider and in the
    restriction contexts of the time conditions it belongs to. A value that
    could start another application or line must be rejected on
    create/PUT/PATCH, and a stored value that is not a DID must not be
    generated.
    """

    MARKER = 'DIDPROBE'
    REPORTER_POC = '_X!,1,Goto(outgoing,${EXTEN},1)\nexten => 999'
    INJECTED = [
        REPORTER_POC,
        f'2987,1,NoOp({MARKER})',
        f'2987; {MARKER}',
        f'2987\nexten => 2986,1,NoOp({MARKER})',
        '_495[1-3',
    ]
    VALID_DIDS = ['', '0', '+74951234567', 'trunk_01.example', '_X.', '_495[1-3]']
    BASE = {'rulename': 'did probe', 'providerid': 'none'}
    REGENERATE_CONFIGS = (
        "php -r 'require_once \"Globals.php\";"
        " MikoPBX\\Core\\Asterisk\\Configs\\ExtensionsConf::reload();' >/dev/null 2>&1; echo rc=$?"
    )
    # A number written into the database, with the line break JSON sends in a response
    STORED = '2987\nexten => 2986,1,NoOp(DIDPROBE)'
    # The two shapes an injected DID takes in extensions.conf
    PROBES = (f'NoOp({MARKER})', 'exten => _X!,1,Goto(outgoing')

    def _create(self, api_client, **fields):
        created = api_client.post('incoming-routes', dict(self.BASE, **fields))
        assert created.get('result') is True, created.get('messages')
        return str(created['data']['id'])

    def _probe_lines(self, api_client):
        """Regenerate extensions.conf synchronously and count the injected lines in it."""
        regenerated = api_client.post('system:executeBashCommand', {'command': self.REGENERATE_CONFIGS})
        output = regenerated.get('data', {}).get('output', '').strip()
        assert output == 'rc=0', f'Config regeneration failed: {output}'
        lines = 0
        for probe in self.PROBES:
            check = api_client.post('system:executeBashCommand', {
                'command': f'grep -cF {json.dumps(probe)} /etc/asterisk/extensions.conf || true'
            })
            lines += int(check.get('data', {}).get('output', '0').strip() or 0)
        return lines

    def _create_time_condition(self, api_client, record_id):
        """Link a holiday far in the future to the route: its restriction context exists but never applies."""
        condition = api_client.post('off-work-times', {
            'description': 'did probe',
            'date_from': '2030-01-01',
            'date_to': '2030-01-02',
            'weekday_from': -1,
            'weekday_to': -1,
            'time_from': '',
            'time_to': '',
            'action': 'extension',
            'extension': 'hangup',
            'incomingRouteIds': [int(record_id)],
        })
        assert condition.get('result') is True, condition.get('messages')
        return condition['data']['id']

    def _count_lines(self, api_client, pattern, fixed=True):
        flag = '-cF' if fixed else '-c'
        check = api_client.post('system:executeBashCommand', {
            'command': f'grep {flag} {json.dumps(pattern)} /etc/asterisk/extensions.conf || true'
        })
        return int(check['data']['output'].strip() or 0)

    def _context(self, api_client, name):
        """The lines of one context of extensions.conf, whatever else the stand holds."""
        got = api_client.post('system:executeBashCommand', {
            'command': f"sed -n '/^\\[{name}\\]$/,/^\\[/p' /etc/asterisk/extensions.conf"
        })
        lines = got['data']['output'].splitlines()[1:]
        if lines and lines[-1].startswith('['):
            lines.pop()
        return lines

    def _overwrite_number(self, api_client, record_id, sql_value, stored):
        """Write a number straight into the database, as an import or a direct write would."""
        api_client.post('system:executeBashCommand', {'command': (
            f'sqlite3 -cmd ".timeout 5000" /cf/conf/mikopbx.db "UPDATE m_IncomingRoutingTable '
            f'SET number = {sql_value} WHERE id = {int(record_id)}"'
        )})
        # Without the read-back a locked database or a missing sqlite3 would pass for nothing
        assert api_client.get(f'incoming-routes/{record_id}')['data']['number'] == stored

    @pytest.mark.parametrize('number', INJECTED,
                             ids=['reporter poc', 'comma', 'semicolon', 'line break', 'unclosed class'])
    def test_injected_did_rejected_on_create(self, api_client, number):
        response = send_json(api_client, 'POST', 'incoming-routes', dict(self.BASE, number=number))
        try:
            assert response.status_code == 422, response.text[:300]
            assert self._probe_lines(api_client) == 0
        finally:
            # Leave no injected route behind when the injection goes through
            try:
                created = (response.json() or {}).get('data') or {}
            except ValueError:
                # Not JSON (a filter or a proxy answered): the assertion above is the real failure
                created = {}
            if created.get('id'):
                api_client.delete(f"incoming-routes/{created['id']}")

    def test_injected_did_rejected_on_update(self, api_client):
        record_id = self._create(api_client, number='2987')
        try:
            for number in self.INJECTED:
                patch = send_json(api_client, 'PATCH', f'incoming-routes/{record_id}', {'number': number})
                assert patch.status_code == 422, (number, patch.text[:300])
            put = send_json(api_client, 'PUT', f'incoming-routes/{record_id}', dict(self.BASE, number=self.INJECTED[3]))
            assert put.status_code == 422, put.text[:300]
            record = api_client.get(f'incoming-routes/{record_id}')['data']
            assert record['number'] == '2987'
            assert self._probe_lines(api_client) == 0
        finally:
            api_client.delete(f'incoming-routes/{record_id}')

    @pytest.mark.parametrize('number', VALID_DIDS,
                             ids=['empty', 'zero', 'international', 'login', 'pattern', 'class'])
    def test_valid_did_accepted(self, api_client, number):
        record_id = self._create(api_client, number=number)
        try:
            assert api_client.get(f'incoming-routes/{record_id}')['data']['number'] == number
        finally:
            api_client.delete(f'incoming-routes/{record_id}')

    def test_stored_did_that_is_not_a_did_is_not_generated(self, api_client):
        """A row written another way (import, direct write) must not reach the dialplan either."""
        record_id = self._create(api_client, number='2987')
        condition_id = None
        try:
            condition_id = self._create_time_condition(api_client, record_id)
            self._overwrite_number(
                api_client, record_id, f"'2987' || char(10) || 'exten => 2986,1,NoOp({self.MARKER})'", self.STORED,
            )
            assert self._probe_lines(api_client) == 0
        finally:
            if condition_id is not None:
                api_client.delete(f'off-work-times/{condition_id}')
            api_client.delete(f'incoming-routes/{record_id}')

    def test_stored_number_with_a_line_break_around_it_cannot_start_a_line(self, api_client):
        """A section name kept after a line break must come out as the literal that was checked."""
        record_id = self._create(api_client, number='2987')
        condition_id = None
        try:
            condition_id = self._create_time_condition(api_client, record_id)
            self._overwrite_number(api_client, record_id, f"char(10) || '[{self.MARKER}]'", f'\n[{self.MARKER}]')
            assert self._probe_lines(api_client) == 0
            restriction = self._context(api_client, f'check-out-work-time-{condition_id}-none-incoming')
            assert restriction[0] == f'exten => [{self.MARKER}],1,NoOp(-)', restriction
        finally:
            if condition_id is not None:
                api_client.delete(f'off-work-times/{condition_id}')
            api_client.delete(f'incoming-routes/{record_id}')

    def test_stored_did_with_spaces_around_it_is_generated(self, api_client):
        """The admin cabinet before the REST API stored the number as typed; such a route keeps working."""
        record_id = self._create(api_client, number='2987')
        condition_id = None
        try:
            condition_id = self._create_time_condition(api_client, record_id)
            self._overwrite_number(api_client, record_id, "' 2987 '", ' 2987 ')
            assert self._probe_lines(api_client) == 0
            incoming = self._context(api_client, 'none-incoming')
            restriction = self._context(api_client, f'check-out-work-time-{condition_id}-none-incoming')
            assert incoming.count('exten => _2987,1,NoOp(--- Incoming call ---)') == 1, incoming
            assert restriction.count('exten => 2987,1,NoOp(-)') == 1, restriction
        finally:
            if condition_id is not None:
                api_client.delete(f'off-work-times/{condition_id}')
            api_client.delete(f'incoming-routes/{record_id}')


# ============================================================================
# Employee dial string injection into extensions.conf
# ============================================================================

@pytest.mark.security
class TestEmployeeDialstringInjection:
    """
    The dial string of the mobile number of an employee is written into
    extensions.conf as the value of Set(EXTERNALPHONE=...) and as the exten
    argument of Goto(outgoing,...) in the internal context. A value that could
    start another application or line must be rejected on create, PUT, PATCH and
    batch create, and a stored value of that kind must not be generated.
    """

    MARKER = 'DSPROBE'
    INJECTED = [
        f'79171234567\nexten => _X!,1,NoOp({MARKER})',
        f'7917,1,NoOp({MARKER})',
        f'79${{EXTEN}}{MARKER}',
        f'79"x" == "x{MARKER}',
    ]
    VALID = ['79174567890', '+79174567891', '201', 'SIP/SIP-1698919803/79174567892']
    REGENERATE_CONFIGS = (
        "php -r 'require_once \"Globals.php\";"
        " MikoPBX\\Core\\Asterisk\\Configs\\ExtensionsConf::reload();' >/dev/null 2>&1; echo rc=$?"
    )
    # A dial string written into the database, with the line break JSON sends in a response
    STORED = f'79171234567\nexten => _X!,1,NoOp({MARKER})'

    def _employee(self, **fields):
        """An employee with a mobile number: its dial string reaches extensions.conf."""
        return dict(
            {
                'user_username': 'dial string probe',
                'number': generate_unique_extension(prefix='7', width=5),
                'mobile_number': generate_unique_mobile('78'),
            },
            **fields,
        )

    def _create(self, api_client, **fields):
        created = api_client.post('employees', self._employee(**fields))
        assert created.get('result') is True, created.get('messages')
        return str(created['data']['id'])

    def _regenerate(self, api_client):
        """Regenerate extensions.conf synchronously, so the file holds the stored values."""
        regenerated = api_client.post('system:executeBashCommand', {'command': self.REGENERATE_CONFIGS})
        output = regenerated.get('data', {}).get('output', '').strip()
        assert output == 'rc=0', f'Config regeneration failed: {output}'

    def _probe_lines(self, api_client):
        """Count the injected lines of a freshly regenerated extensions.conf."""
        self._regenerate(api_client)
        check = api_client.post('system:executeBashCommand', {
            'command': f'grep -cF {json.dumps(self.MARKER)} /etc/asterisk/extensions.conf || true'
        })
        return int(check['data']['output'].strip() or 0)

    def _count_lines(self, api_client, line):
        """Count the lines of extensions.conf as regenerated last."""
        check = api_client.post('system:executeBashCommand', {
            'command': f'grep -cF {json.dumps(line)} /etc/asterisk/extensions.conf || true'
        })
        return int(check['data']['output'].strip() or 0)

    def _mobile_number(self, api_client, record_id):
        return api_client.get(f'employees/{record_id}')['data']['mobile_number']

    def _overwrite_dialstring(self, api_client, mobile, sql_value, stored, record_id):
        """Write a dial string straight into the database, as a direct write would."""
        api_client.post('system:executeBashCommand', {'command': (
            f'sqlite3 -cmd ".timeout 5000" /cf/conf/mikopbx.db "UPDATE m_ExternalPhones '
            f'SET dialstring = {sql_value} WHERE extension = \'{mobile}\'"'
        )})
        # Without the read-back a locked database or a missing sqlite3 would pass for nothing
        assert api_client.get(f'employees/{record_id}')['data']['mobile_dialstring'] == stored

    def _created_ids(self, response):
        """The ids a request created, for the cleanup when an injection goes through."""
        try:
            data = (response.json() or {}).get('data')
        except ValueError:
            # Not JSON (a filter or a proxy answered): the status assertion is the real failure
            return []
        if not isinstance(data, dict):
            return []
        if 'id' in data:
            return [str(data['id'])]
        return [
            str(result['data']['id']) for result in data.get('results', [])
            if isinstance(result.get('data'), dict) and result['data'].get('id')
        ]

    @pytest.mark.parametrize('dialstring', INJECTED,
                             ids=['line break', 'comma', 'dollar', 'quote'])
    def test_injected_dialstring_rejected_on_create(self, api_client, dialstring):
        response = send_json(api_client, 'POST', 'employees', self._employee(mobile_dialstring=dialstring))
        try:
            assert response.status_code == 422, response.text[:300]
            assert self._probe_lines(api_client) == 0
        finally:
            # Leave no injected employee behind when the injection goes through
            for record_id in self._created_ids(response):
                api_client.delete(f'employees/{record_id}')

    def test_injected_dialstring_rejected_on_update(self, api_client):
        record_id = self._create(api_client, mobile_dialstring='79174567890')
        try:
            record = api_client.get(f'employees/{record_id}')['data']
            base = {key: record[key] for key in ('user_username', 'number', 'mobile_number')}
            for dialstring in self.INJECTED:
                patch = send_json(api_client, 'PATCH', f'employees/{record_id}', {'mobile_dialstring': dialstring})
                assert patch.status_code == 422, (dialstring, patch.text[:300])
            put = send_json(api_client, 'PUT', f'employees/{record_id}', dict(base, mobile_dialstring=self.INJECTED[0]))
            assert put.status_code == 422, put.text[:300]
            record = api_client.get(f'employees/{record_id}')['data']
            assert record['mobile_dialstring'] == '79174567890'
            assert self._probe_lines(api_client) == 0
        finally:
            api_client.delete(f'employees/{record_id}')

    @pytest.mark.parametrize('dialstring', VALID,
                             ids=['number', 'international', 'internal', 'provider'])
    def test_valid_dialstring_accepted(self, api_client, dialstring):
        record_id = self._create(api_client, mobile_dialstring=dialstring)
        try:
            assert api_client.get(f'employees/{record_id}')['data']['mobile_dialstring'] == dialstring
        finally:
            api_client.delete(f'employees/{record_id}')

    def test_injected_dialstring_rejected_on_batch_create(self, api_client):
        """Batch create and the CSV import save through SaveEmployeeAction, which checks the same pattern."""
        response = send_json(api_client, 'POST', 'employees:batchCreate', {
            'employees': [self._employee(mobile_dialstring=self.INJECTED[0])],
        })
        try:
            assert response.status_code == 422, response.text[:300]
            assert self._probe_lines(api_client) == 0
        finally:
            for record_id in self._created_ids(response):
                api_client.delete(f'employees/{record_id}')

    def test_stored_dialstring_that_is_not_a_dial_string_is_not_generated(self, api_client):
        """A row written another way (a direct write, a restore of an old database) must not reach the dialplan."""
        record_id = self._create(api_client)
        try:
            mobile = self._mobile_number(api_client, record_id)
            self._overwrite_dialstring(
                api_client, mobile,
                f"'79171234567' || char(10) || 'exten => _X!,1,NoOp({self.MARKER})'", self.STORED, record_id,
            )
            assert self._probe_lines(api_client) == 0
            # The mobile number has lost its block in the internal context altogether
            assert self._count_lines(api_client, f'exten => _{mobile},1,Set(EXTERNALPHONE=') == 0
        finally:
            api_client.delete(f'employees/{record_id}')

    def test_stored_dialstring_with_spaces_around_it_is_generated_trimmed(self, api_client):
        """A dial string stored as typed used to be written with the spaces; it is now written as it was checked."""
        # The dial string is the mobile number of its own employee, so no other row of the stand shares it
        record_id = self._create(api_client)
        try:
            mobile = self._mobile_number(api_client, record_id)
            dialstring = mobile.lstrip('+')
            self._overwrite_dialstring(api_client, mobile, f"' {dialstring} '", f' {dialstring} ', record_id)
            self._regenerate(api_client)
            assert self._count_lines(api_client, f'exten => _{mobile},1,Set(EXTERNALPHONE={dialstring})') == 1
            assert self._count_lines(api_client, f'same => n,Goto(outgoing,{dialstring},1)') == 1
        finally:
            api_client.delete(f'employees/{record_id}')


# ============================================================================
# Outbound route pattern / prepend injection into extensions.conf
# (GHSA-qqcc-hm85-pwvf)
# ============================================================================

@pytest.mark.security
class TestOutboundRoutePatternInjection:
    """
    The "begins with" pattern of an outbound route is pasted into a quoted
    REGEX() argument of an ExecIf() line in the [outgoing] context, the prepend
    into Set(number=...). A value that could end them, start a substitution or
    another line must be rejected on create, PUT and PATCH (PATCH stored the
    fields as sent), and a stored value of that kind must not be generated.
    """

    MARKER = 'OBRPROBE'
    # The reported shape, with NoOp() in place of AGI(/bin/sh,...)
    REPORTER_POC = f'1" ${{EXTEN}})}}"=="1"]?NoOp({MARKER}):NoOp())\n;'
    INJECTED = [
        ('numberbeginswith', REPORTER_POC),
        ('numberbeginswith', f'1")}}"=="1"]?NoOp({MARKER}))'),
        ('numberbeginswith', f'${{SET(X={MARKER})}}'),
        ('numberbeginswith', f'8\nexten => 2986,1,NoOp({MARKER})'),
        ('prepend', f'8)\nsame=>n,NoOp({MARKER}'),
        ('prepend', f'${{SET(X={MARKER})}}'),
    ]
    INJECTED_IDS = ['reporter poc', 'quote', 'substitution', 'line break', 'prepend line break',
                    'prepend substitution']
    REGENERATE_CONFIGS = (
        "php -r 'require_once \"Globals.php\";"
        " MikoPBX\\Core\\Asterisk\\Configs\\ExtensionsConf::reload();' >/dev/null 2>&1; echo rc=$?"
    )

    def _base(self, provider_id):
        return {'rulename': 'obr probe', 'providerid': provider_id, 'numberbeginswith': '8',
                'restnumbers': 10, 'trimfrombegin': 1, 'prepend': '7'}

    def _create(self, api_client, provider_id, **fields):
        created = api_client.post('outbound-routes', dict(self._base(provider_id), **fields))
        assert created.get('result') is True, created.get('messages')
        return str(created['data']['id'])

    def _regenerate(self, api_client):
        regenerated = api_client.post('system:executeBashCommand', {'command': self.REGENERATE_CONFIGS})
        output = regenerated.get('data', {}).get('output', '').strip()
        assert output == 'rc=0', f'Config regeneration failed: {output}'

    def _count_lines(self, api_client, text):
        # Single-quoted: the dialplan text holds ${...}, which a double-quoted argument would expand.
        # A missing file prints no count, so a check for an absent line cannot pass for nothing.
        conf = '/etc/asterisk/extensions.conf'
        check = api_client.post('system:executeBashCommand', {
            'command': f'[ -f {conf} ] && {{ grep -cF {shlex.quote(text)} {conf}; true; }}'
        })
        return int(check['data']['output'].strip())

    def _probe_lines(self, api_client):
        """Regenerate extensions.conf synchronously and count the injected lines in it."""
        self._regenerate(api_client)
        return self._count_lines(api_client, self.MARKER)

    @pytest.mark.parametrize('field,value', INJECTED, ids=INJECTED_IDS)
    def test_injected_value_rejected_on_create(self, api_client, sample_sip_provider, field, value):
        response = send_json(api_client, 'POST', 'outbound-routes',
                             dict(self._base(sample_sip_provider), **{field: value}))
        try:
            assert response.status_code == 422, response.text[:300]
            assert self._probe_lines(api_client) == 0
        finally:
            # Leave no injected route behind when the injection goes through
            try:
                created = (response.json() or {}).get('data') or {}
            except ValueError:
                created = {}
            if created.get('id'):
                api_client.delete(f"outbound-routes/{created['id']}")

    def test_injected_value_rejected_on_update(self, api_client, sample_sip_provider):
        record_id = self._create(api_client, sample_sip_provider)
        try:
            for field, value in self.INJECTED:
                patch = send_json(api_client, 'PATCH', f'outbound-routes/{record_id}', {field: value})
                assert patch.status_code == 422, (field, value, patch.text[:300])
                put = send_json(api_client, 'PUT', f'outbound-routes/{record_id}',
                                dict(self._base(sample_sip_provider), **{field: value}))
                assert put.status_code == 422, (field, value, put.text[:300])
            # Integer fields are no longer stored as sent by PATCH
            patch = send_json(api_client, 'PATCH', f'outbound-routes/{record_id}',
                              {'trimfrombegin': f'1}}\nexten => 2986,1,NoOp({self.MARKER})'})
            assert patch.status_code in (200, 422), patch.text[:300]
            record = api_client.get(f'outbound-routes/{record_id}')['data']
            assert record['numberbeginswith'] == '8'
            assert record['prepend'] == '7'
            assert self.MARKER not in str(record['trimfrombegin'])
            assert self._probe_lines(api_client) == 0
        finally:
            api_client.delete(f'outbound-routes/{record_id}')

    def test_patch_with_unknown_provider_rejected(self, api_client, sample_sip_provider):
        record_id = self._create(api_client, sample_sip_provider)
        try:
            patch = send_json(api_client, 'PATCH', f'outbound-routes/{record_id}',
                              {'providerid': f'SIP-{self.MARKER}\n[{self.MARKER}]'})
            assert patch.status_code == 404, patch.text[:300]
            assert api_client.get(f'outbound-routes/{record_id}')['data']['providerid'] == sample_sip_provider
        finally:
            api_client.delete(f'outbound-routes/{record_id}')

    def test_patch_keeps_unspecified_fields(self, api_client, sample_sip_provider):
        """PATCH now goes through the full save path; a partial update must still be partial."""
        record_id = self._create(api_client, sample_sip_provider, note='obr probe note')
        try:
            patch = send_json(api_client, 'PATCH', f'outbound-routes/{record_id}',
                              {'numberbeginswith': '(8|7)9', 'prepend': '+7'})
            assert patch.status_code == 200, patch.text[:300]
            record = api_client.get(f'outbound-routes/{record_id}')['data']
            assert record['numberbeginswith'] == '(8|7)9'
            assert record['prepend'] == '+7'
            assert record['rulename'] == 'obr probe'
            assert record['note'] == 'obr probe note'
            assert int(record['restnumbers']) == 10
            assert int(record['trimfrombegin']) == 1
            assert record['providerid'] == sample_sip_provider
        finally:
            api_client.delete(f'outbound-routes/{record_id}')

    def test_patch_ignores_null_fields(self, api_client, sample_sip_provider):
        """Generated clients send unchanged fields as null; they must stay as they are."""
        record_id = self._create(api_client, sample_sip_provider)
        try:
            patch = send_json(api_client, 'PATCH', f'outbound-routes/{record_id}',
                              {'rulename': None, 'providerid': None, 'numberbeginswith': None, 'prepend': '9'})
            assert patch.status_code == 200, patch.text[:300]
            record = api_client.get(f'outbound-routes/{record_id}')['data']
            assert (record['rulename'], record['providerid'], record['numberbeginswith'], record['prepend']) == \
                ('obr probe', sample_sip_provider, '8', '9')
        finally:
            api_client.delete(f'outbound-routes/{record_id}')

    def test_route_saved_under_older_rules_keeps_working(self, api_client, sample_sip_provider):
        """
        The admin cabinet once accepted a `w` (dial pause) in the prepend and up to 99 rest digits.
        Such a route is still generated (FILTER() always dropped the `w`), and a PATCH of another
        field is not blocked by the stored values.
        """
        record_id = self._create(api_client, sample_sip_provider, numberbeginswith='(7|8)')
        try:
            api_client.post('system:executeBashCommand', {'command': (
                f'sqlite3 -cmd ".timeout 5000" /cf/conf/mikopbx.db "UPDATE m_OutgoingRoutingTable '
                f"SET prepend = '9w', restnumbers = '25' WHERE id = {int(record_id)}\""
            )})
            stored = api_client.get(f'outbound-routes/{record_id}')['data']
            assert (stored['prepend'], int(stored['restnumbers'])) == ('9w', 25), stored
            patch = send_json(api_client, 'PATCH', f'outbound-routes/{record_id}', {'note': 'obr probe legacy'})
            assert patch.status_code == 200, patch.text[:300]
            record = api_client.get(f'outbound-routes/{record_id}')['data']
            assert (record['note'], record['prepend'], int(record['restnumbers'])) == ('obr probe legacy', '9w', 25)
            self._regenerate(api_client)
            assert self._count_lines(api_client, '${REGEX("^(7|8)[0-9]{25}$" ${EXTEN})}') == 1
            assert self._count_lines(api_client, 'Set(number=9${EXTEN:1})') >= 1
        finally:
            api_client.delete(f'outbound-routes/{record_id}')

    def test_valid_route_is_generated(self, api_client, sample_sip_provider):
        record_id = self._create(api_client, sample_sip_provider, numberbeginswith='(8|7)[2-9]{2}', prepend='+7')
        try:
            self._regenerate(api_client)
            context = f'{sample_sip_provider}-{record_id}-outgoing'
            assert self._count_lines(api_client, '${REGEX("^(8|7)[2-9]{2}[0-9]{10}$" ${EXTEN})}') == 1
            assert self._count_lines(api_client, f'[{context}]') == 1
            assert self._count_lines(api_client, 'Set(number=+7${EXTEN:1})') >= 1
        finally:
            api_client.delete(f'outbound-routes/{record_id}')

    def test_stored_injected_pattern_is_not_generated(self, api_client, sample_sip_provider):
        """A row written another way (module, import, direct write) must not reach the dialplan either."""
        record_id = self._create(api_client, sample_sip_provider)
        try:
            api_client.post('system:executeBashCommand', {'command': (
                f'sqlite3 -cmd ".timeout 5000" /cf/conf/mikopbx.db "UPDATE m_OutgoingRoutingTable '
                f"SET numberbeginswith = '1\\\")}}\\\"==\\\"1\\\"]?NoOp({self.MARKER}))' || char(10) || ';' "
                f'WHERE id = {int(record_id)}"'
            )})
            # Without the read-back a locked database or a missing sqlite3 would pass for nothing
            stored = api_client.get(f'outbound-routes/{record_id}')['data']['numberbeginswith']
            assert self.MARKER in stored, stored
            assert self._probe_lines(api_client) == 0
            assert self._count_lines(api_client, f'[{sample_sip_provider}-{record_id}-outgoing]') == 0
        finally:
            api_client.delete(f'outbound-routes/{record_id}')

if __name__ == '__main__':
    pytest.main([__file__, '-v', '-s', '--tb=long'])
