#!/usr/bin/env python3
"""
Tests for POST /pbxcore/api/v3/user-page-tracker:pageView and :pageLeave
(GHSA-234v-gcqg-6x79). Authentication is checked in test_63_public_endpoints.py.
"""

import pytest

TRACKED_PAGE = 'AdminCabinet/Extensions/index'


def post(api_client, method, payload):
    """Raw response, so that 422 can be asserted; an expired token is refreshed once"""
    def send():
        return api_client.session.post(
            f"{api_client.base_url}/user-page-tracker:{method}",
            json=payload,
            headers=api_client._get_headers(),
            verify=False,
        )

    response = send()
    if response.status_code == 401:
        api_client.refresh_token()
        response = send()
    return response


@pytest.mark.parametrize('method', ['pageView', 'pageLeave'])
def test_tracked_page_is_recorded(api_client, method):
    response = post(api_client, method, {'pageName': TRACKED_PAGE})

    assert response.status_code == 200, response.text[:200]
    assert response.json()['data']['pageName'] == TRACKED_PAGE


@pytest.mark.parametrize('method', ['pageView', 'pageLeave'])
def test_other_page_is_accepted_and_not_recorded(api_client, method):
    response = post(api_client, method, {'pageName': 'AdminCabinet/CallQueues/index'})

    assert response.status_code == 200, response.text[:200]
    assert response.json()['result'] is True
    assert not response.json()['data']


@pytest.mark.parametrize('method', ['pageView', 'pageLeave'])
@pytest.mark.parametrize(
    'payload',
    [{}, {'pageName': ''}, {'pageName': ['a']}, {'pageName': 'A' * 256}],
    ids=['missing', 'empty', 'array', 'too-long'],
)
def test_invalid_page_name_is_rejected(api_client, method, payload):
    response = post(api_client, method, payload)

    assert response.status_code == 422, response.text[:200]


def test_expire_is_capped(api_client):
    try:
        response = post(api_client, 'pageView', {'pageName': TRACKED_PAGE, 'expire': 86400})

        assert response.status_code == 200, response.text[:200]
        assert response.json()['data']['expire'] == 300
    finally:
        post(api_client, 'pageLeave', {'pageName': TRACKED_PAGE})
