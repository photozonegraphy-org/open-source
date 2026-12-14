const { test } = require('node:test'),
    assert = require('node:assert/strict'),
    E = require('../src/engine.js');
const o = {
    mode: 'Lighten',
    fade: 100,
    curve: 100,
    mix: 50,
    dark: 100,
    gap: 0,
    cutoff: 20,
    fill: 100,
    boost: 100,
    threshold: 0,
    ev: 0,
    contrast: 0,
    sat: 100,
    black: 0,
    sharp: 0,
    shadows: 0,
    vignette: 0,
    warmth: 0,
    ground: 'Reference',
};
const p = (r, g = r, b = r) => Uint8ClampedArray.from([r, g, b, 255]);
function stack(mode, frames) {
    const opt = { ...o, mode },
        a = E.accumulate(1, 1, opt);
    frames.forEach((d, i) => a.add(d, E.weight(i, frames.length, opt)));
    return a.finish();
}
for (const [mode, expected] of [
    ['Lighten', [220, 200, 161]],
    ['Brightest RGB', [10, 200, 30]],
    ['Darken', [10, 12, 15]],
    ['Average', [100, 106, 69]],
]) {
    test(mode + ' exact RGB output', () => {
        const a = stack(mode, [p(220, 12, 15), p(10, 200, 30), p(70, 106, 161)]);
        assert.deepEqual(a.peak, p(...expected));
    });
}
test('neutral processing is pixel identical for every byte level', () => {
    const peak = Uint8ClampedArray.from({ length: 1024 }, (_, i) =>
        i % 4 === 3 ? 255 : (i * 251 + Math.floor(i / 4)) % 256,
    );
    assert.deepEqual(E.process({ peak, avg: peak, ref: peak }, 16, 16, null, o), peak);
});
test('dark mean is subtracted before blending, with floor at zero', () => {
    const a = E.accumulate(1, 1, o);
    a.calibrate(p(20));
    a.calibrate(p(40));
    a.add(p(10, 100, 220));
    assert.deepEqual(a.finish().peak, p(0, 70, 190));
});
test('reference and averaged foreground bypass processing', () => {
    const data = stack('Lighten', [p(12), p(80)]);
    assert.deepEqual(E.process(data, 1, 1, [0], { ...o, ev: 100 }), p(12));
    assert.deepEqual(E.process(data, 1, 1, [0], { ...o, ev: 100, ground: 'Average' }), p(46));
});
test('opposite comet fades and symmetric ends', () => {
    assert.deepEqual(stack('Comet', [p(90), p(0), p(0)]).peak, p(30));
    assert.deepEqual(stack('Reverse comet', [p(90), p(0), p(0)]).peak, p(90));
    assert.deepEqual(stack('Both ends', [p(0), p(90), p(0)]).peak, p(90));
    assert.equal(E.weight(0, 1, o), 1);
});
test('add and screen', () => {
    assert.deepEqual(stack('Add', [p(120), p(120)]).peak, p(120));
    assert.deepEqual(stack('Screen', [p(120), p(120)]).peak, p(106));
});
test('short gaps, minimum contrast and no row wrapping', () => {
    const a = new Uint8ClampedArray(7 * 5 * 4),
        b = a.slice();
    a[4 * 16] = 190;
    a[4 * 18] = 210;
    const out = E.bridge(a, b, 7, 5, { ...o, gap: 1 });
    assert.equal(out[4 * 17], 200);
    assert.equal(a[4 * 17], 0);
    assert.equal(out[4 * 15], 0);
    assert.deepEqual(E.bridge(a, b, 7, 5, { ...o, gap: 2, cutoff: 220 }), a);
});
test('clip crop against image boundaries', () =>
    assert.deepEqual(E.crop(20, 30, { width: 12, height: 45, x: 18, y: -1 }), {
        width: 12,
        height: 30,
        x: 8,
        y: 0,
    }));
test('600-frame streaming stack retains faint samples with progress snapshots', () => {
    const a = E.accumulate(1, 1, o);
    for (let i = 0; i < 600; i++) {
        a.add(p(i % 251));
        if (i % 5 === 0) a.finish(true);
    }
    assert.deepEqual(a.finish().peak, p(250));
});
