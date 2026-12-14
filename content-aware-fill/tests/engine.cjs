const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');
const w = 96,
    h = 64;
const settings = {
    feather: 2,
    opacity: 100,
    grain: 0,
    warmth: 0,
    exposure: 0,
    contrast: 100,
    saturation: 100,
};
function make(f) {
    const d = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) d.set([...f(i % w, Math.floor(i / w)), 255], i * 4);
    return d;
}
function selection() {
    const m = new Uint8Array(w * h);
    for (let y = 21; y < 37; y++) for (let x = 35; x < 56; x++) m[y * w + x] = 1;
    return m;
}
test('feather and blend never touch a protected or unselected pixel', () => {
    const m = selection();
    m[29 * w + 37] = 2;
    m[20 * w + 40] = 2;
    const grown = E.expand(m, w, h, 4),
        src = make((x, y) => [x, y, 71]),
        raw = make(() => [0, 0, 0]);
    const result = E.blend(
        src,
        raw,
        grown,
        w,
        h,
        { ...settings, exposure: 22, grain: 35 },
        E.distance(grown, w, h, true),
    );
    for (let i = 0; i < m.length; i++) {
        if (m[i] === 2) assert.equal(grown[i], 2);
        if (grown[i] !== 1) assert.deepEqual(result.slice(i * 4, i * 4 + 4), src.slice(i * 4, i * 4 + 4));
    }
    assert.notDeepEqual(src, result);
});
test('smooth fill restores a linear gradient to a rounding unit', () => {
    const ref = make((x, y) => [x + y, 2 * x, y * 3]),
        m = selection(),
        damaged = ref.slice();
    for (let i = 0; i < m.length; i++) if (m[i]) damaged.fill(0, 4 * i, 4 * i + 4);
    const out = E.smooth(damaged, w, h, m, E.check(m, w, h));
    assert(out.every((c, i) => Math.abs(c - ref[i]) <= 1));
});
test('texture matching uses clean donor pixels on a repeated pattern', () => {
    const image = make((x, y) => [(x % 4) * 70, (y % 4) * 50, 90]),
        m = selection(),
        d = image.slice();
    for (let i = 0; i < m.length; i++) if (m[i]) d[4 * i + 2] = 255;
    const out = E.match(d, w, h, m, E.check(m, w, h), 7);
    assert.deepEqual(out, image);
});
test('clone uses exact offsets and rejects incomplete samples', () => {
    const image = make((x, y) => [x, y, 255]),
        m = selection(),
        b = E.check(m, w, h);
    const out = E.offset(image, w, h, m, b, -30, -20);
    assert.equal(out[4 * (21 * w + 35)], 5);
    assert.equal(out[4 * (21 * w + 35) + 1], 1);
    assert.throws(() => E.offset(image, w, h, m, b, -36, 0), /edge/);
});
test('wand respects connectivity and does not wrap rows', () => {
    const d = make((x, y) => (x === 0 || x === w - 1 ? [255, 0, 0] : [0, 0, 0]));
    assert.equal(
        E.flood(d, w, h, 0, 0, 0, true).reduce((s, v) => s + v),
        h,
    );
    assert.equal(
        E.flood(d, w, h, 0, 0, 0, false).reduce((s, v) => s + v),
        2 * h,
    );
});
test('growth and erosion handle edges, corners and empty selections', () => {
    const m = new Uint8Array(w * h);
    m[0] = 1;
    const grown = E.expand(m, w, h, 2);
    assert.equal(grown[1], 1);
    assert.equal(grown[w - 1], 0);
    assert.equal(E.expand(grown, w, h, -2)[0], 1);
    assert.throws(() => E.check(m.fill(0), w, h), /Select/);
    assert.throws(() => E.check(m.fill(1), w, h), /75%/);
});
test('zero opacity is an exact no-op including alpha', () => {
    const m = selection(),
        src = make((x, y) => [x, 0, y]);
    src[4 * (24 * w + 38) + 3] = 0;
    assert.deepEqual(
        E.blend(
            src,
            new Uint8ClampedArray(src.length),
            m,
            w,
            h,
            { ...settings, opacity: 0 },
            E.distance(m, w, h, true),
        ),
        src,
    );
});
test('edge color matching reduces a constant tint without editing the background', () => {
    const m = selection(),
        src = make(() => [100, 100, 100]),
        raw = make(() => [110, 90, 100]);
    const map = E.harmonize(src, raw, m, w, h, E.check(m, w, h));
    const result = E.blend(
        src,
        raw,
        m,
        w,
        h,
        { ...settings, matchColor: 100, feather: 0 },
        E.distance(m, w, h, true),
        map,
    );
    for (let i = 0; i < m.length; i++)
        for (let k = 0; k < 3; k++) assert(Math.abs(result[i * 4 + k] - 100) <= (m[i] ? 4 : 0));
});
