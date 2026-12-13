const { test } = require('node:test');
const assert = require('node:assert/strict');
const { pages, size, choose, processPixels } = require('../src/core.js');
test('ranges preserve requested order and skip duplicates', () => {
    assert.deepEqual(pages('', 3), [1, 2, 3]);
    assert.deepEqual(pages('4, 1–3, 2', 4), [4, 1, 2, 3]);
    for (const s of ['0', '1-5', '4-1', '1,', '2.3']) assert.throws(() => pages(s, 4));
});
test('decimal units', () => {
    assert.deepEqual([999, 1000, 1000000].map(size), ['999 B', '1.0 KB', '1.00 MB']);
});
test('size search uses the highest sampled quality that fits and respects lower limits', async () => {
    const base = { quality: 90, floor: 50, edge: 2400, minimum: 800, dpi: 180 };
    for (const [target, expected, count] of [
        [0, 90, 1],
        [9000, 90, 1],
        [7200, 70, 5],
        [4000, 50, 2],
    ]) {
        let calls = 0;
        const best = await choose({ ...base, target }, async (opts) => {
            calls++;
            assert.ok(opts.dpi >= 72 && opts.edge >= 800 && opts.quality >= 50);
            return { bytes: new Uint8Array(opts.quality * 100) };
        });
        assert.equal(best.used.quality, expected);
        assert.equal(calls, count);
    }
});
test('1-bit output pads each row separately and respects threshold', () => {
    const rgba = new Uint8ClampedArray(18 * 4);
    for (const i of [0, 8, 10]) rgba.fill(128, 4 * i, 4 * i + 3);
    const bytes = processPixels(rgba, 9, 2, { tone: 'binary', threshold: 127, contrast: 100, brightness: 0 });
    assert.deepEqual([...bytes], [128, 128, 64, 0]);
});
test('gray preview preserves alpha', () => {
    const rgba = Uint8ClampedArray.of(255, 0, 0, 140);
    processPixels(rgba, 1, 1, { tone: 'gray', contrast: 100, brightness: 0 });
    assert.deepEqual([...rgba], [54, 54, 54, 140]);
});
