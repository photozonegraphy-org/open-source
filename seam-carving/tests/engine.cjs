const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js'),
    C = require('../src/color.js');
function grid(w = 10, h = 8, tw = w, th = h) {
    const pixels = new Uint8ClampedArray(4 * w * h).fill(255),
        mask = new Int8Array(w * h);
    return { pixels, mask, w, h, tw, th };
}
test('identity mapping preserves original pixels even with a smaller grid', () => {
    const input = grid(7, 5),
        map = E.solve(input),
        d = grid(42, 30);
    for (let i = 0; i < d.pixels.length; i += 4) d.pixels[i] = i % 253;
    assert.deepEqual(E.sample(d.pixels, 42, 30, map, 42, 30), d.pixels);
});
test('protection preserves a column and priority targets a distinct vertical seam', () => {
    for (const energy of ['Forward', 'Gradient']) {
        const input = grid(10, 8, 9, 8);
        input.options = { energy };
        for (let r = 0; r < 8; r++) {
            input.mask[r * 10 + 1] = 1;
            input.mask[r * 10 + 5] = -1;
        }
        const result = E.solve(input);
        assert.equal(result.hits, 0);
        assert(!result.x.includes(5));
        assert(result.x.includes(1));
        for (let r = 0; r < 8; r++) assert.equal(result.paths[r * 10 + 5], 1);
    }
});
test('horizontal seam and unavoidable mask crossing', () => {
    const input = grid(10, 8, 10, 7);
    input.mask.fill(-1, 30, 40);
    const res = E.solve(input);
    assert(!res.y.includes(3));
    assert.equal(res.w, 10);
    const b = grid(10, 8, 9, 8);
    b.mask.fill(1);
    assert.equal(E.solve(b).hits, 8);
});
test('seam insertion selects different source columns', () => {
    const m = E.solve(grid(10, 8, 15, 8));
    for (let y = 0; y < 8; y++) {
        const row = m.x.slice(15 * y, 15 * y + 15);
        for (let j = 0; j < 10; j++) assert(row.includes(j));
        assert.equal(m.paths.slice(y * 10, y * 10 + 10).filter((n) => n < 0).length, 5);
    }
});
test('both axis orders keep every sampled coordinate in range', () => {
    for (const order of ['Width first', 'Height first'])
        for (const w of [5, 10, 15])
            for (const h of [4, 8, 12]) {
                const d = grid(10, 8, w, h);
                d.options = { order };
                const m = E.solve(d);
                assert.equal(m.w, w);
                assert.equal(m.h, h);
                assert.equal(m.x.length, w * h);
                assert(m.x.every((x) => x >= 0 && x < 10));
                assert(m.y.every((y) => y >= 0 && y < 8));
                assert(E.sample(d.pixels, 10, 8, m, w, h).every((x) => x === 255));
            }
});
test('alpha-weighted sampling avoids transparent color bleed', () => {
    const d = grid(2, 2);
    d.pixels.set([255, 0, 0, 0, 0, 0, 255, 255], 0);
    const out = E.sample(d.pixels, 2, 2, E.solve(d), 3, 2);
    assert.deepEqual(Array.from(out.slice(4, 8)), [0, 0, 255, 128]);
});
test('color analysis ignores transparent pixels and effects preserve alpha', () => {
    const d = Uint8ClampedArray.from([255, 0, 0, 255, 0, 0, 0, 0]);
    assert.deepEqual(C.stats(d).colors, [{ hex: '#ff0000', percent: 100 }]);
    const controls = {
        bright: 100,
        contrast: 100,
        fade: 0,
        warmth: 0,
        tint: 0,
        grain: 0,
        shadows: 0,
        highlights: 0,
        saturation: 0,
        vignette: 0,
    };
    C.apply(d, 2, 1, controls);
    assert.equal(d[0], d[1]);
    assert.equal(d[0], d[2]);
    assert.equal(d[3], 255);
    assert.equal(d[7], 0);
});

// Automatic subject locking must not alter the distance between protected samples.
test('portrait to square keeps head, shoulders and torso rigid through both axis orders', () => {
    for (const order of ['Width first', 'Height first'])
        for (const energy of ['Forward', 'Gradient']) {
            const input = grid(90, 120);
            for (let i = 0; i < input.pixels.length; i += 4) input.pixels[i] = (i * 37) % 251;
            for (let y = 34; y < 120; y++)
                for (let x = 31; x < 62; x++) if (y < 52 || y > 60) input.mask[y * 90 + x] = 1;
            input.options = {
                energy,
                order,
                locked: true,
                ratio: 1670 / 1252,
                sourceRatio: 1252 / 1670,
                amount: 1,
                padding: 4,
            };
            const m = E.solve(input);
            assert.equal(m.hits, 0);
            assert(m.total > 0);
            const b = m.box;
            let shift;
            for (let y = b.top; y <= b.bottom; y++)
                for (let x = b.left; x <= b.right; x++) {
                    assert.equal(m.paths[y * 90 + x], 0);
                }
            let count = 0;
            for (let i = 0; i < m.x.length; i++) {
                const x = m.x[i],
                    y = m.y[i];
                if (x < b.left || x > b.right || y < b.top || y > b.bottom) continue;
                const delta = [(i % m.w) - x, Math.floor(i / m.w) - y];
                shift ??= delta;
                assert.deepEqual(delta, shift);
                count++;
            }
            assert.equal(count, (b.right - b.left + 1) * (b.bottom - b.top + 1));
            const [fw, fh] = E.fit(m, 1252, 1252);
            assert(Math.abs(fw / fh / (((1252 / 1670) * m.w) / 90 / (m.h / 120)) - 1) < 0.002);
        }
});
test('full-frame or missing detection uses proportional fit at requested output size', () => {
    for (const protection of [0, 1]) {
        const input = grid(30, 40);
        input.mask.fill(protection);
        input.options = { locked: true, ratio: 4 / 3, amount: 1, sourceRatio: 0.75 };
        const m = E.solve(input);
        assert.equal(m.total, 0);
        assert.equal(m.hits, 0);
        assert.deepEqual(E.fit(m, 400, 400), [300, 400]);
        const out = E.sample(input.pixels, 30, 40, m, 400, 400);
        assert.equal(out.length, 400 * 400 * 4);
        assert(out.every((x) => x === 255));
    }
});
test('strict protection remains safe with diagonal seams, expansion and extreme ratios', () => {
    for (const order of ['Height first', 'Width first'])
        for (const ratio of [0.34, 0.67, 1, 1.7, 3]) {
            const input = grid(48, 36);
            input.options = { order, locked: true, ratio, amount: 1, padding: 1 };
            for (let y = 0; y < 36; y++)
                for (let x = 0; x < 48; x++) {
                    const i = y * 48 + x;
                    input.pixels[i * 4] = i % 240;
                    input.mask[i] = x > 12 && x < 33 && y > 4 && y < 28 ? 1 : -1;
                }
            const m = E.solve(input);
            assert.equal(m.hits, 0);
            assert(m.x.every((x) => Number.isFinite(x) && x < 48));
            assert(m.y.every((y) => Number.isFinite(y) && y < 36));
        }
});
