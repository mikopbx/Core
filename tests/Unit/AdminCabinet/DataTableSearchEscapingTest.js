const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '../../..');
const payload = 'Sales <img src=x a"/onerror=x() b="\u2028&">';

function loadTable(directory) {
    // The only jQuery call needed here: $('<div>').text(value).html()
    const jquery = () => ({
        text: (value) => ({
            html: () => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
        }),
    });
    const context = {$: jquery, window: {}};
    vm.createContext(context);
    ['main/security-utils.js', 'main/pbx-data-table-index.js'].forEach((file) => {
        const source = path.join(projectRoot, 'sites/admin-cabinet/assets/js', directory, file);
        vm.runInContext(fs.readFileSync(source, 'utf8'), context);
        context.SecurityUtils = context.window.SecurityUtils;
    });
    return vm.runInContext('Object.create(PbxDataTableIndex.prototype)', context);
}

for (const directory of ['src', 'pbx']) {
    test(`${directory}: description search text has no markup`, () => {
        const render = loadTable(directory).createDescriptionRenderer();

        assert.doesNotMatch(render(payload, 'filter', {}), /</);
        assert.equal(render('R&D <201>', 'filter', {}), 'R&amp;D &lt;201&gt;');
        assert.equal(render('R&D <201>', 'sort', {}), 'R&D <201>');
    });

    test(`${directory}: hidden search column has no markup`, () => {
        const table = loadTable(directory);
        Object.assign(table, {columns: [], enableSearchIndex: true, orderable: true});
        table.createActionColumn = () => ({isActionColumn: true});
        const {render} = table.processColumns()[0];

        assert.equal(render(payload, 'display', {}), '');
        assert.doesNotMatch(render(payload, 'filter', {}), /</);
        assert.doesNotMatch(render('', 'filter', {name: 'x <img src=y ', note: 'z > &'}), /</);
        assert.equal(render('', 'filter', {name: 'R&D'}), 'r&amp;d');
    });
}
