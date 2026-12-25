/*
 * MikoPBX - free phone system for small business
 * Copyright © 2017-2025 Alexey Portnov and Nikolay Beketov
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation; either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License along with this program.
 * If not, see <https://www.gnu.org/licenses/>.
 */

/* global globalRootUrl, PbxApi */
 
/**
 * 
 *
 * @module UserPageTrackerAPI  
 */
const UserPageTrackerAPI = {
    // User Page Tracker
    userPageTrackerPageView: `${Config.pbxUrl}/pbxcore/api/v3/user-page-tracker:pageView`, // Tracks the page view.
    userPageTrackerPageLeave: `${Config.pbxUrl}/pbxcore/api/v3/user-page-tracker:pageLeave`, // Tracks the page leave.

    /**
     * Sends a tracking request. sendBeacon() cannot carry the Authorization header,
     * while fetch() with keepalive can and still outlives the page.
     *
     * @param {string} url - The endpoint.
     * @param {string} pageName - The name of the page.
     * @returns {void}
     */
    send(url, pageName) {
        if (!window.TokenManager || !window.TokenManager.accessToken) return;
        fetch(url, {
            method: 'POST',
            keepalive: true,
            headers: {
                'Content-Type': 'application/json; charset=UTF-8',
                Authorization: `Bearer ${window.TokenManager.accessToken}`,
            },
            body: JSON.stringify({pageName}),
        }).catch(() => {});
    },

    /**
     * Tracks the page view.
     *
     * @param {string} pageName - The name of the page to track.
     * @returns {void}
     */
    UserPageTrackerPageView(pageName) {
        // The access token is kept in memory and is requested again on every page load
        Promise.resolve(window.tokenManagerReady).then(() => {
            // The tab may have been hidden while the token was on its way
            if (document.visibilityState === 'hidden') return;
            UserPageTrackerAPI.send(UserPageTrackerAPI.userPageTrackerPageView, pageName);
        });
    },

    /**
     * Tracks the page leave.
     *
     * @param {string} pageName - The name of the page to track.
     * @returns {void}
     */
    UserPageTrackerPageLeave(pageName) {
        // Sent at once: a promise callback may not run while the page is unloading
        UserPageTrackerAPI.send(UserPageTrackerAPI.userPageTrackerPageLeave, pageName);
    },
}