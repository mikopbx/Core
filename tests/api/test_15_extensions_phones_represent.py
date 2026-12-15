#!/usr/bin/env python3
"""
Test: extensions:getPhonesRepresent number matching

The call history renders the DID of an incoming call through getPhonesRepresent.
An alphanumeric DID ("user3") must stay as given: reducing it to its digits made it
resolve to an unrelated short extension ("3", e.g. a call queue). System extensions
with alphanumeric numbers ("voicemail") must still resolve.

Read-only: uses an existing employee and the built-in system extension.
"""

import pytest
from conftest import assert_api_success


def _first_employee_number(api_client):
    list_response = api_client.get('employees', params={'limit': 1})
    employees = (list_response.get('data') or {}).get('data', []) if list_response.get('result') else []
    if not employees or not employees[0].get('number'):
        pytest.skip("No employees available for testing")
    return str(employees[0]['number'])


def _represent(api_client, numbers):
    response = api_client.post('extensions:getPhonesRepresent', {'numbers': numbers})
    assert_api_success(response, "POST extensions:getPhonesRepresent failed")
    data = response.get('data') or {}
    for number in numbers:
        assert number in data, f"No representation returned for {number!r}: {data}"
    return {number: data[number]['represent'] for number in numbers}


def test_alphanumeric_did_is_not_matched_by_its_digits(api_client):
    """'user<ext>' must not be shown as extension <ext>."""
    ext_number = _first_employee_number(api_client)
    did = f'user{ext_number}'

    represent = _represent(api_client, [ext_number, did])

    assert represent[ext_number] != ext_number, \
        f"Employee {ext_number} has no representation, test cannot tell a match from a miss"
    assert represent[did] == did, \
        f"DID {did!r} resolved to an extension: {represent[did]!r}"


def test_formatted_number_still_matches(api_client):
    """Formatting characters around an extension number are ignored."""
    ext_number = _first_employee_number(api_client)
    # Not spaces: the REST layer trims request strings (BaseController::sanitizeData),
    # so ' 214 ' arrives as '214' and its response key collapses into the plain number.
    formatted = f'({ext_number})'

    represent = _represent(api_client, [ext_number, formatted])

    assert represent[formatted] == represent[ext_number], \
        f"{formatted!r} resolved to {represent[formatted]!r}, expected {represent[ext_number]!r}"


def test_system_extension_resolves(api_client):
    """The alphanumeric system extension 'voicemail' is matched exactly."""
    represent = _represent(api_client, ['voicemail'])

    assert represent['voicemail'] != 'voicemail', \
        "System extension 'voicemail' has no representation"
