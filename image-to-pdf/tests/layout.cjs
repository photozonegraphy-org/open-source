const test = require('node:test');
const assert = require('node:assert/strict');
const { pageLayout, sheetLayout, createPdf, createZip } = require('../src/img2pdf-core.js');

test('fit converts 96 pixels to one inch', () => {
    assert.ok(Math.abs(pageLayout(96, 192).pageWidth - 25.4) < 1e-10);
    assert.ok(Math.abs(pageLayout(96, 192).pageHeight - 50.8) < 1e-10);
});
test('presets rotate and center an image inside the margins', () => {
    for (const [size, width, height] of [
        ['a4', 210, 297],
        ['letter', 216, 279],
        ['legal', 216, 356],
        ['a3', 297, 420],
    ]) {
        const box = pageLayout(200, 100, { size, orientation: 'landscape', margin: 10 });
        assert.equal(box.pageWidth, height);
        assert.equal(box.pageHeight, width);
        assert.ok(Math.abs(box.x - 10) < 1e-8);
        assert.equal(box.width / box.height, 2);
        assert.equal(box.y * 2 + box.height, width);
    }
});
test('rejects impossible page sizes and margins', () => {
    for (const args of [
        [0, 1],
        [Infinity, 2],
        [30000, 2],
        [96, 96, { margin: 13 }],
        [96, 96, { margin: -1 }],
        [96, 96, { size: 'other' }],
    ]) {
        assert.throws(() => pageLayout(...args), RangeError);
    }
});
test('both export paths reject empty input', async () => {
    assert.throws(() => createPdf([]), TypeError);
    await assert.rejects(createZip([]), TypeError);
});

test('contact sheets preserve aspect ratio and space for page numbers', () => {
    const photo = { canvas: { width: 900, height: 600 } };
    for (const perSheet of [1, 2, 4, 6, 9]) {
        const group = Array(perSheet).fill(photo);
        const { boxes, pageWidth, pageHeight } = sheetLayout(group, {
            perSheet,
            size: 'a4',
            orientation: 'auto',
            margin: 8,
            gap: 3,
            numbers: true,
        });
        assert.equal(pageWidth, 297);
        assert.equal(pageHeight, 210);
        for (const box of boxes) {
            assert.ok(Math.abs(box.width / box.height - 1.5) < 1e-8);
            assert.ok(box.y + box.height <= pageHeight - 17 + 1e-8);
            assert.ok(box.x + box.width <= pageWidth - 8 + 1e-8);
        }
    }
});
test('print dimensions and invalid sheet layouts', () => {
    assert.equal(pageLayout(300, 600, { dpi: 300 }).pageWidth, 25.4);
    assert.equal(pageLayout(300, 600, { size: 'custom', customWidth: 120, customHeight: 180 }).pageHeight, 180);
    const photos = [{ canvas: { width: 120, height: 180 } }];
    assert.throws(() => sheetLayout(photos, { perSheet: 3 }));
    assert.throws(() => sheetLayout(photos, { perSheet: 9, gap: 300 }));
});
