const test = require('node:test');
const assert = require('node:assert/strict');
const { describe, analyze, render, contrast, lab } = require('../src/core');
const red = [255, 0, 0],
    green = [0, 255, 0],
    blue = [0, 0, 255];
const pixels = (...colors) => Uint8ClampedArray.from(colors.flatMap((c) => [...c.slice(0, 3), c[3] ?? 255]));
const settings = { count: 4, alpha: 1, bits: 5 };
const rect = { x: 0, y: 0, w: 3, h: 1 };
const fx = { brightness: 0, contrast: 100, saturation: 100, temperature: 0, invert: false, levels: 256 };
const edit = { from: red, to: green, rect, style: 'flat', tolerance: 0, softness: 0, amount: 100 };
test('sRGB conversion and contrast reference values', () => {
    assert.equal(contrast([0, 0, 0], [255, 255, 255]), 21);
    assert.ok(Math.abs(lab(red)[0] - 0.627955) < 0.00001);
    assert.equal(describe(red, { red, green }).name, 'red');
    assert.equal(describe([0, 0, 0], {}).CMYK, '0% 0% 0% 100%');
});
test('histograms, coverage and area coordinates', () => {
    const src = pixels(red, blue, red);
    const result = analyze(src, 3, rect, settings);
    assert.equal(result.hist[0][255], 2);
    assert.equal(result.hist[4][48], 1);
    assert.equal(result.unique, 2);
    assert.equal(result.colors[0].share, 2 / 3);
    assert.deepEqual(analyze(src, 3, { ...rect, x: 1, w: 1 }, settings).colors[0].rgb, blue);
});
test('alpha threshold excludes hidden and faint pixels', () => {
    const result = analyze(pixels([...red, 0], [...green, 99], blue), 3, rect, { ...settings, alpha: 100 });
    assert.equal(result.total, 1);
    assert.deepEqual(result.colors[0].rgb, blue);
});
test('exact mode separates adjacent channel values', () => {
    const data = pixels(red, [254, 0, 0], red);
    const result = analyze(data, 3, rect, { ...settings, mode: 'exact' });
    assert.equal(result.colors.length, 2);
    assert.equal(result.colors[0].pixels, 2);
});
test('connected fill excludes islands and preserves original pixels', () => {
    const data = pixels(red, blue, red);
    const cache = new Map();
    for (const to of [green, blue]) {
        const result = render(data, 3, 1, [{ ...edit, to, seed: { x: 0, y: 0 } }], fx, false, cache);
        assert.deepEqual(result.result, pixels(to, blue, red));
        assert.equal(result.matched, 1);
    }
    assert.deepEqual(data, pixels(red, blue, red));
    assert.equal(cache.size, 1);
});
test('selection constrains replacement and mask', () => {
    const data = pixels(red, red, red);
    const local = { ...edit, rect: { ...rect, x: 1, w: 1 } };
    assert.deepEqual(render(data, 3, 1, [local], fx).result, pixels(red, green, red));
    assert.deepEqual(
        render(data, 3, 1, [local], fx, true).result,
        pixels([0, 0, 0], [255, 255, 255], [0, 0, 0]),
    );
});
test('inversion retains transparency', () => {
    const data = pixels([...red, 127]);
    assert.deepEqual(render(data, 1, 1, [], { ...fx, invert: true }).result, pixels([0, 255, 255, 127]));
});
