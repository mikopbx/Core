"""
Test sequential PATCH operations on the same custom file.

This test verifies that multiple consecutive PATCH operations on the same custom file
are properly applied and the 'changed' flag is correctly managed.

Run with the other custom-file tests, before firewall and provider tests queue unrelated reloads.
"""
import pytest
import time
import base64
import requests
import uuid
import os
import shlex
from typing import Optional
from conftest import read_file_from_container


BASE_FILE_CONTENT = "; Base custom file used by REST sequential PATCH tests\n"
INITIAL_CUSTOM_CONTENT = "; Initial custom content\n"


def _prepare_base_file(api_client, filepath: str) -> None:
    encoded_content = base64.b64encode(BASE_FILE_CONTENT.encode()).decode()
    command = (
        f"mkdir -p {shlex.quote(os.path.dirname(filepath))} && "
        f"rm -f {shlex.quote(filepath)} {shlex.quote(filepath + '.orgn')} && "
        f"printf %s {shlex.quote(encoded_content)} | base64 -d > {shlex.quote(filepath)}"
    )
    response = api_client.post('system:executeBashCommand', {
        'command': command,
        'timeout': 30,
    })
    assert response.get("result") is True and response["data"]["exitCode"] == 0, (
        f"Failed to prepare base file {filepath}: {response}"
    )


def _get_live_custom_file_data(api_client, file_id: str) -> Optional[dict]:
    """
    Validate that custom file ID is still accessible.
    Returns data dict for live record, or None for stale/non-existent ID.
    """
    response = api_client.get_raw(f"custom-files/{file_id}")

    if response.status_code in (404, 422):
        return None

    response.raise_for_status()
    payload = response.json()
    if not payload.get("result"):
        return None

    return payload.get("data")


def _find_live_custom_file_id_by_path(api_client, filepath: str) -> Optional[str]:
    """
    Find custom file by filepath and return only a live (GET-accessible) ID.
    """
    response = api_client.get("custom-files", params={
        "search": filepath.split("/")[-1],
        "limit": 100,
    })

    if not response.get("result") or not response.get("data"):
        return None

    for file_data in response["data"]:
        if file_data.get("filepath") != filepath or not file_data.get("id"):
            continue

        candidate_id = str(file_data["id"])
        live_data = _get_live_custom_file_data(api_client, candidate_id)
        if live_data and live_data.get("filepath") == filepath:
            return candidate_id

    return None


def _get_or_create_test_custom_file(api_client, filepath: str) -> Optional[str]:
    """
    Find existing custom file for filepath or create one.
    Returns the file ID or None if failed.
    """
    # First, try to find existing live custom file
    existing_id = _find_live_custom_file_id_by_path(api_client, filepath)
    if existing_id:
        print(f"Found existing live custom file for {filepath}, ID={existing_id}")
        return existing_id

    # Not found - try to create
    print(f"Custom file for {filepath} not found, creating...")
    initial_content = base64.b64encode(INITIAL_CUSTOM_CONTENT.encode()).decode()

    create_data = {
        'filepath': filepath,
        'content': initial_content,
        'mode': 'append',
        'description': 'Test custom file for sequential patch tests'
    }

    try:
        create_response = api_client.post('custom-files', create_data)
        if create_response.get('result') and create_response.get('data', {}).get('id'):
            file_id = str(create_response['data']['id'])
            print(f"Created custom file for {filepath}, ID={file_id}")
            return file_id
        else:
            print(f"Failed to create custom file: {create_response.get('messages', {})}")
    except Exception as e:
        print(f"Error creating custom file: {e}")

    # Recovery for create races:
    # If another test/process created file first, re-discover and validate live ID.
    recovered_id = _find_live_custom_file_id_by_path(api_client, filepath)
    if recovered_id:
        print(f"Recovered live custom file for {filepath} after create race, ID={recovered_id}")
        return recovered_id

    return None


def _is_custom_file_not_found_error(exc: Exception) -> bool:
    error_text = str(exc)
    return (
        'Custom file not found' in error_text
        or '404' in error_text
    )


def _patch_custom_file_with_recovery(api_client, file_id: str, patch_data: dict, filepath: str):
    """
    PATCH custom file by ID, recover once if ID became stale.
    Returns tuple: (actual_file_id_used, response_json).
    """
    try:
        response = api_client.patch(f"custom-files/{file_id}", patch_data)
        return file_id, response
    except requests.exceptions.HTTPError as exc:
        if not _is_custom_file_not_found_error(exc):
            raise

    refreshed_id = _find_live_custom_file_id_by_path(api_client, filepath)
    if not refreshed_id:
        refreshed_id = _get_or_create_test_custom_file(api_client, filepath)

    assert refreshed_id, f"Unable to recover custom file ID for {filepath}"
    response = api_client.patch(f"custom-files/{refreshed_id}", patch_data)
    return refreshed_id, response


def _wait_for_applied_content(api_client, file_id: str, filepath: str, expected: str) -> str:
    """Wait for the worker to acknowledge the change and write this version to disk."""
    deadline = time.monotonic() + 45
    while True:
        response = api_client.get(f"custom-files/{file_id}")
        assert response.get("result") is True, f"Failed to read custom file {file_id}: {response}"
        changed = response["data"]["changed"]
        if changed == "0":
            disk_content = read_file_from_container(api_client, filepath)
            if expected in disk_content:
                assert BASE_FILE_CONTENT in disk_content, "Append mode must preserve the base file"
                return disk_content

        remaining = deadline - time.monotonic()
        if remaining <= 0:
            pytest.fail(f"Custom file {file_id} did not apply {expected!r} within 45s (changed={changed})")
        time.sleep(min(3, remaining))


def test_sequential_patch_custom_file(api_client):
    """Apply the first PATCH before sending the second and verify replacement on disk."""
    filepath = f"/tmp/mikopbx_custom_file_seq_{uuid.uuid4().hex}.conf"
    _prepare_base_file(api_client, filepath)
    file_id = _get_or_create_test_custom_file(api_client, filepath)
    assert file_id, f"Could not create custom file for {filepath}"
    _wait_for_applied_content(api_client, file_id, filepath, INITIAL_CUSTOM_CONTENT)

    first_content = "[phpagi99]\n; First PATCH"
    second_content = "[phpagi11]\n; Second PATCH"

    file_id, first = _patch_custom_file_with_recovery(
        api_client, file_id, {"content": first_content, "mode": "append"}, filepath
    )
    assert first.get("result") is True, f"First PATCH failed: {first}"
    assert first["data"]["changed"] == "1"
    _wait_for_applied_content(api_client, file_id, filepath, first_content)

    file_id, second = _patch_custom_file_with_recovery(
        api_client, file_id, {"content": second_content, "mode": "append"}, filepath
    )
    assert second.get("result") is True, f"Second PATCH failed: {second}"
    assert second["data"]["changed"] == "1"
    disk_content = _wait_for_applied_content(api_client, file_id, filepath, second_content)
    assert "[phpagi99]" not in disk_content, "Second PATCH must replace the first custom section"


def test_rapid_sequential_patches(api_client):
    """Send three PATCH requests before waiting for the final content on disk."""
    filepath = f"/tmp/mikopbx_custom_file_rapid_{uuid.uuid4().hex}.conf"
    _prepare_base_file(api_client, filepath)
    file_id = _get_or_create_test_custom_file(api_client, filepath)
    assert file_id, f"Could not create custom file for {filepath}"
    _wait_for_applied_content(api_client, file_id, filepath, INITIAL_CUSTOM_CONTENT)

    contents = [
        "[phpagi_rapid_1]\n; First PATCH",
        "[phpagi_rapid_2]\n; Second PATCH",
        "[phpagi_rapid_3]\n; Third PATCH",
    ]
    for index, content in enumerate(contents, 1):
        file_id, response = _patch_custom_file_with_recovery(
            api_client, file_id, {"content": content, "mode": "append"}, filepath
        )
        assert response.get("result") is True, f"PATCH {index} failed: {response}"

    disk_content = _wait_for_applied_content(api_client, file_id, filepath, contents[-1])
    assert "[phpagi_rapid_1]" not in disk_content
    assert "[phpagi_rapid_2]" not in disk_content
