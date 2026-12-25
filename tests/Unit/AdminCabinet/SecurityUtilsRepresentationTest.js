const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '../../..');

function loadSecurityUtils(relativePath) {
    const source = fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
    // The only jQuery call needed here: $('<div>').text(value).html()
    const jquery = () => ({
        text: (value) => ({
            html: () => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
        }),
    });
    const context = {$: jquery, window: {}};
    vm.runInNewContext(source, context);
    return context.window.SecurityUtils;
}

const markup = [
    '<iframe srcdoc="&lt;script&gt;top.x=1&lt;/script&gt;">',
    '<IFRAME/srcdoc=x',
    '<img src=y>',
    '<a href="javascript&colon;x()">a</a>',
    '<i class="phone icon" style="position:fixed"></i>',
    '<b>bold</b>',
];

for (const relativePath of [
    'sites/admin-cabinet/assets/js/src/main/security-utils.js',
    'sites/admin-cabinet/assets/js/pbx/main/security-utils.js',
]) {
    const utils = loadSecurityUtils(relativePath);

    test(`${relativePath} escapes any markup in object names and keeps icons`, () => {
        for (const name of markup) {
            const safe = utils.sanitizeObjectRepresentations(`<i class="users icon"></i> ${name} <2001>`);
            assert.ok(safe.startsWith('<i class="users icon"></i> &lt;'), safe);
            assert.ok(safe.endsWith(' &lt;2001&gt;'), safe);
            assert.doesNotMatch(safe.replace(/<\/?i( class="users icon")?>/g, ''), /</);
        }
    });

    test(`${relativePath} keeps nested icons and does not escape a value twice`, () => {
        const icon = '<i class="icons"><i class="user outline icon"></i></i>';
        const safe = `${icon} Smith &amp; Co &lt;201&gt;`;
        assert.equal(utils.sanitizeObjectRepresentations(`${icon} Smith & Co <201>`), safe);
        assert.equal(utils.sanitizeObjectRepresentations(safe), safe);
    });

    test(`${relativePath} keeps the markup of rule descriptions only`, () => {
        const rule = '<b>any number</b>&nbsp;<span class="provider"><i class="server icon"></i> SIP: x</span>';
        assert.equal(utils.sanitizeRuleDescription(rule), rule);
        for (const name of markup.slice(0, 5)) {
            const safe = utils.sanitizeRuleDescription(`<b>${name}</b>`);
            assert.doesNotMatch(safe.replace(/<\/?b>|<\/i>/g, ''), /</);
        }
    });

    test(`${relativePath} returns an empty string for a missing value`, () => {
        assert.equal(utils.sanitizeObjectRepresentations(undefined), '');
        assert.equal(utils.sanitizeRuleDescription(null), '');
    });
}
