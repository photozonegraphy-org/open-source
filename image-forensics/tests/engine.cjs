const E = require('../src/engine.js'),
    assert = require('node:assert/strict'),
    { test } = require('node:test');
const rect = (w, h) => ({ x: 0, y: 0, w, h });
test('JPEG DQT inverse zigzag, SOF, sampling and trailing bytes', () => {
    const f = Uint8Array.from([
        255,
        216,
        255,
        219,
        0,
        67,
        0,
        ...Array.from({ length: 64 }, (_, i) => i + 1),
        255,
        192,
        0,
        11,
        8,
        0,
        99,
        0,
        120,
        1,
        1,
        34,
        0,
        255,
        218,
        0,
        2,
        0,
        255,
        0,
        33,
        255,
        217,
        4,
    ]);
    const j = E.jpeg(f);
    assert.equal(j.tables[0].values[8], 3);
    assert.equal(j.width, 120);
    assert.equal(j.height, 99);
    assert.equal(j.components[0].h, 2);
    assert.equal(j.trailing, 1);
    assert.equal(j.scans, 1);
    assert(!j.truncated);
});
test('16-bit table precision and malformed input', () => {
    const m = E.jpeg(
        Uint8Array.from([255, 216, 255, 219, 0, 131, 17, ...Array(64).fill([1, 2]).flat(), 255, 217]),
    );
    assert.equal(m.tables[0].values[0], 258);
    assert.equal(E.jpeg(new Uint8Array([1, 2, 3])), null);
    for (let i = 0; i < 256; i++) {
        const a = E.jpeg(Uint8Array.from([255, 216, 255, 219, 0, i, 0, 3]));
        assert(a.truncated);
    }
});
test('quality match is exact only', () => {
    assert.equal(E.quality(Array(64).fill(1)), 100);
    assert.equal(E.quality([2, ...Array(63).fill(1)]), null);
    assert.equal(E.quality(Array(64).fill(0)), null);
});
test('RGB, alpha and regional differences', () => {
    const a = new Uint8ClampedArray(64),
        b = a.slice();
    b[4] = 30;
    b[15] = 55;
    const d = E.diff(a, b, 4, rect(4, 4));
    assert.equal(d.changed, 2);
    assert.equal(d.mse, 900 / 48);
    assert.equal(E.diff(a, b, 4, rect(4, 4), 30).changed, 1);
    assert.equal(E.diff(a, b, 4, { x: 1, y: 0, w: 1, h: 1 }).changed, 1);
    assert.equal(E.diff(a, a, 4, rect(4, 4)).psnr, null);
});
test('perceptual hashes deterministic and hamming distance symmetric', () => {
    let a = E.hashes(Array(1024).fill(40), Array(64).fill(80), Array(72).fill(1));
    assert.equal(a.dHash, '0000000000000000');
    assert.equal(a.aHash, a.dHash);
    assert.equal(a.pHash, '8000000000000000');
    assert.equal(E.hamming(a.pHash, a.dHash), 1);
    assert.equal(E.hamming('0000', 'ffff'), 16);
});
test('box filter with border normalization', () => {
    assert.deepEqual([...E.meanBox(Float32Array.of(1, 2, 3, 4, 5, 6), 3, 2, 1)], [3, 3.5, 4, 3, 3.5, 4]);
    assert.deepEqual([...E.meanBox(Float32Array.of(4, 1), 2, 1, 50)], [2.5, 2.5]);
});
test('residual periodicity distinguishes stripes from a flat field', () => {
    const w = 100,
        h = 60,
        a = Float32Array.from({ length: w * h }, (_, i) => (i % 5 === 0 ? 120 : 20));
    const r = E.resample(a, w, h, rect(w, h));
    assert.equal(r.columns[0].lag, 5);
    assert.equal(r.rows.length, 0);
});
const opt = { block: 10, texture: 12, distance: 20, error: 2, matches: 5 };
test('non-grid displacement and a small color shift', () => {
    const w = 160,
        h = 100;
    let seed = 3;
    const a = Uint8ClampedArray.from(
        { length: w * h * 4 },
        () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24,
    );
    for (let j = 10; j < 55; j++)
        for (let i = 8; i < 50; i++)
            for (let k = 0; k < 3; k++) a[4 * ((j + 19) * w + i + 77) + k] = a[4 * (j * w + i) + k] + 1;
    const hits = E.clones(a, w, h, rect(w, h), opt).hits;
    assert.equal(hits[0].dx, 77);
    assert.equal(hits[0].dy, 19);
    assert(hits[0].blocks.length > 15);
});
test('uniform regions excluded', () =>
    assert.equal(
        E.clones(new Uint8ClampedArray(100 * 100 * 4), 100, 100, rect(100, 100), opt).hits.length,
        0,
    ));
