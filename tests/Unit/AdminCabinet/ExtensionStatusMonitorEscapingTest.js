const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '../../..');
const payload = 'Phone|1.2.3.4"<img src=x onerror=x()>';
const escaped = 'Phone|1.2.3.4&quot;&lt;img src=x onerror=x()&gt;';

function loadMonitor(directory) {
    // The only jQuery call needed here: $('<div>').text(value).html()
    const jquery = () => ({
        text: (value) => ({
            html: () => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
        }),
    });
    const context = {
        $: jquery,
        window: {},
        module: {exports: {}},
        globalTranslate: {},
        SemanticLocalization: {getUserLocale: () => 'en'},
    };
    vm.createContext(context);
    ['main/security-utils.js', 'Extensions/extension-modify-status-monitor.js'].forEach((file) => {
        const source = path.join(projectRoot, 'sites/admin-cabinet/assets/js', directory, file);
        vm.runInContext(fs.readFileSync(source, 'utf8'), context);
        context.SecurityUtils = context.window.SecurityUtils;
    });
    return context.module.exports;
}

function createList() {
    return {
        markup: '',
        html(value) {
            this.markup = value;
        },
    };
}

for (const directory of ['src', 'pbx']) {
    test(`${directory}: active devices show the User-Agent as text`, () => {
        const monitor = loadMonitor(directory);
        monitor.$activeDevicesList = createList();
        monitor.attachDeviceClickHandlers = () => {};
        monitor.updateActiveDevices([{user_agent: payload, ip: '192.0.2.1', port: 5060, rtt: 1}]);

        const {markup} = monitor.$activeDevicesList;
        assert.doesNotMatch(markup, /<img/);
        assert.ok(markup.includes(`data-id="${escaped}|192.0.2.1"`), markup);
        assert.ok(markup.includes('192.0.2.1:5060'), markup);
    });

    test(`${directory}: device history shows the User-Agent as text and keeps the real address`, () => {
        const monitor = loadMonitor(directory);
        monitor.$deviceHistoryList = createList();
        monitor.initializeTimelineTooltips = () => {};
        monitor.displayHistoricalData([{
            user_agent: payload,
            ip_address: '192.0.2.1',
            timestamp: Math.floor(Date.now() / 1000),
            status: 'Available',
            event_type: 'device_added',
            rtt: null,
        }]);

        const {markup} = monitor.$deviceHistoryList;
        assert.doesNotMatch(markup, /<img/);
        assert.ok(markup.includes(escaped), markup);
        assert.ok(markup.includes('>192.0.2.1</span>'), markup);
    });
}
