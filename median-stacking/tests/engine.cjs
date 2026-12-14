const { test } = require('node:test'),
    assert = require('node:assert/strict'),
    E = require('../src/engine.js');
const options = { mode: 'Median', tolerance: 12, percent: 50 };
const color = (r, g = r, b = r, a = 255) => ({ pixels: new Uint8ClampedArray([r, g, b, a]) });
const combine = (f, o = {}) => E.combine(f, { ...options, ...o }, true);
test('median removes every moving occlusion over a known textured background', () => {
    const w = 181,
        h = 87,
        data = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) =>
            i % 4 === 3 ? 255 : (i * 73 + i * i) % 251,
        );
    const frames = [0, 1, 2, 3, 4].map((j) => {
        const pixels = data.slice();
        for (let y = 14; y < 80; y++)
            for (let x = j * 31; x < j * 31 + 51; x++) pixels.set([242, 4, 82, 255], 4 * (y * w + x));
        return { pixels };
    });
    const r = combine(frames);
    assert.deepEqual(r.out, data);
    assert.equal(r.empty, 0);
    assert(r.changed > 2000);
});
test('even stack midpoint and closest actual sample', () => {
    const f = [color(0, 80, 220), color(120, 20, 40)];
    assert.deepEqual([...combine(f).out], [60, 50, 130, 255]);
    assert.deepEqual(combine(f, { mode: 'Closest frame' }).out, f[0].pixels);
});
test('mean, clipped mean, percentiles and brightness modes', () => {
    const f = [color(5), color(8), color(11), color(244)];
    for (const [mode, value] of [
        ['Average', 67],
        ['Clean mean', 8],
        ['Darken', 5],
        ['Lighten', 244],
        ['Percentile', 5],
    ])
        assert.equal(combine(f, { mode, percent: 0 }).out[0], value);
});
test('manual use overrides masks and tone compensation', () => {
    const f = [color(20), color(20), { ...color(44), mask: [2], light: 20 }];
    assert.equal(combine(f).out[0], 44);
});
test('mixed manual and AI exclusion, transparency, fallback and holes', () => {
    const f = [{ ...color(20), mask: [1] }, { ...color(40), mask: [3] }, color(70, 70, 70, 0)];
    const a = combine(f);
    assert.equal(a.empty, 1);
    assert.equal(a.out[0], 20);
    assert.equal(a.info[0], 255);
    assert.equal(combine(f, { holes: true }).out[3], 0);
    assert.equal(combine([...f, color(135)]).out[0], 135);
});
test('brightness offsets and saturation clamp', () => {
    assert.equal(combine([{ ...color(240), light: 30 }]).out[0], 255);
    assert.equal(combine([{ ...color(10), light: -25 }]).out[0], 0);
});
test('coverage flags ambiguous samples and counts usable frames', () => {
    const a = combine([color(4), color(115), color(241)]);
    assert.equal(a.unstable, 1);
    assert.equal(a.histogram[3], 1);
});
function texture(w, h, x = 0, y = 0, delta = 0) {
    const d = new Float32Array(w * h);
    for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
            const u = i - x,
                v = j - y;
            d[j * w + i] =
                120 +
                delta +
                28 * Math.sin(u * 0.19 + v * 0.031) +
                37 * Math.cos(v * 0.21 - u * 0.11) +
                22 * Math.cos(0.0005 * u * v) +
                16 * Math.sin(0.13 * u + 0.07 * v);
        }
    return { w, h, a: d };
}
for (const [x, y] of [
    [0, 0],
    [7, -4],
    [-15, 11],
    [2.4, -3.2],
]) {
    test('translation with brightness drift ' + x + ',' + y, () => {
        const w = 384,
            h = 256,
            a = texture(w, h),
            b = texture(w, h, x, y, 11);
        for (let i = 0; i < 32; i++) b.a.fill(200, (80 + i) * w + 150, (80 + i) * w + 192);
        const r = E.align(a, b);
        assert(Math.abs(r.dx + x) < 0.5 && Math.abs(r.dy + y) < 0.5, JSON.stringify(r));
        assert(Math.abs(r.light + 11) <= 2);
    });
}
test('blank frames have no estimated movement', () => {
    const a = { w: 90, h: 100, a: new Float32Array(9000) };
    assert.equal(E.align(a, a).dx, 0);
});
test('exclusion margin expands without wrapping across image edges', () => {
    const mask = Uint8ClampedArray.from([255, 0, 0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual([...E.margin({ mask, w: 3, h: 3 }, 1, 55).mask], [255, 255, 0, 255, 255, 0, 0, 0, 0]);
    assert.equal(mask[1], 0);
});
