const test = require('node:test');
const assert = require('node:assert/strict');
const { pageLayout, createPdf, createZip } = require('../src/img2pdf-core.js');

test('fit converts 96 pixels to one inch', () => {
    assert.ok(Math.abs(pageLayout(96, 192).pageWidth - 25.4) < 1e-10);
    assert.ok(Math.abs(pageLayout(96, 192).pageHeight - 50.8) < 1e-10);
});
test('presets rotate and center an image inside the margins', () => {
    for (const [size, width, height] of [['a4',210,297], ['letter',216,279], ['legal',216,356], ['a3',297,420]]) {
        const box = pageLayout(200, 100, { size, orientation: 'landscape', margin: 10 });
        assert.equal(box.pageWidth, height);
        assert.equal(box.pageHeight, width);
        assert.ok(Math.abs(box.x - 10) < 1e-8);
        assert.equal(box.width / box.height, 2);
        assert.equal(box.y * 2 + box.height, width);
    }
});
test('rejects impossible page sizes and margins', () => {
    for (const args of [[0,1], [Infinity,2], [30000,2], [96,96,{margin:13}], [96,96,{margin:-1}], [96,96,{size:'other'}]]) {
        assert.throws(() => pageLayout(...args), RangeError);
    }
});
test('both export paths reject empty input', async () => {
    assert.throws(() => createPdf([]), TypeError);
    await assert.rejects(createZip([]), TypeError);
});
