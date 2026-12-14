const { test } = require('node:test'),
    assert = require('node:assert/strict'),
    E = require('../src/engine.js');
const w = 117,
    h = 91;
const pixels = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : i % 251));
for (const n of [3, 7, 50])
    for (const cubic of [true, false])
        test('identity ' + n + ' cubic=' + cubic, () => {
            const m = E.mesh(E.grid(E.axis(n)), cubic);
            assert.equal(m.folds.length, 0);
            assert.deepEqual(E.render(pixels, w, h, m), pixels);
        });
test('subpixel translation and coverage', () => {
    const g = E.grid(E.axis(5));
    g.p.forEach((p) => (p.x += 0.25 / w));
    const m = E.mesh(g, true);
    const a = E.render(pixels, w, h, m);
    let error = 0;
    for (let i = 0; i < w * h; i++) {
        assert.equal(a[4 * i + 3], 255);
        if (i % w)
            error = Math.max(error, Math.abs(a[4 * i] - (pixels[4 * i] * 0.75 + pixels[4 * i - 4] * 0.25)));
    }
    assert(error <= 0.501);
});
test('transparent borders cannot bleed hidden color', () => {
    const m = E.mesh(E.grid(E.axis(3)), true);
    assert.deepEqual(
        [...E.render(Uint8ClampedArray.from([255, 0, 0, 255, 0, 255, 0, 0]), 1, 1, m, false, 2, 1)],
        [255, 0, 0, 128],
    );
});
test('pixel art and separate source dimensions', () => {
    const m = E.mesh(E.grid(E.axis(4)), false);
    assert.deepEqual(
        [...E.render(Uint8ClampedArray.from([25, 75, 100, 255]), 2, 1, m, true, 1, 1)],
        [25, 75, 100, 255, 25, 75, 100, 255],
    );
});
test('inverse hit and custom split preserve pinned controls', () => {
    const g = E.grid(E.axis(3));
    g.p[4].x = 0.67;
    g.p[4].pin = true;
    const a = E.locate(E.mesh(g, true), 0.67, 0.5);
    assert(Math.abs(a[0] - 0.5) < 1e-7);
    const d = E.regrid(g, [0, 0.17, 0.5, 1], [0, 0.5, 0.82, 1], true);
    assert.deepEqual(d.p[6], g.p[4]);
    assert.equal(E.mesh(d, true).folds.length, 0);
});
test('extreme movement flags reversed triangles', () => {
    const g = E.grid(E.axis(5));
    g.p[12].x = 0.92;
    assert(E.mesh(g, true).folds.length > 0);
});
test('smooth deformation has no interior cracks at odd dimensions', () => {
    const g = E.grid(E.axis(9));
    g.p.forEach((p) => (p.y += 0.055 * Math.sin(2 * Math.PI * p.u) * Math.sin(Math.PI * p.v)));
    const a = E.render(pixels, w, h, E.mesh(g, true));
    assert(a.every((v, i) => i % 4 !== 3 || v === 255));
});
test('four corner projection preserves straight rows and fixed points', () => {
    const g = E.grid(E.axis(7)),
        q = [
            { x: 0.2, y: 0.1 },
            { x: 0.85, y: 0 },
            { x: 1, y: 0.92 },
            { x: 0.01, y: 0.8 },
        ];
    g.p[8].pin = true;
    assert(E.project(g, q));
    assert.equal(g.p[8].x, 1 / 6);
    for (const [i, id] of [0, 6, 48, 42].entries())
        assert(Math.hypot(g.p[id].x - q[i].x, g.p[id].y - q[i].y) < 1e-10);
    const [a, b, c] = [21, 24, 27].map((i) => g.p[i]);
    assert(Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) < 1e-10);
    const old = structuredClone(g);
    assert(!E.project(g, [q[2], q[1], q[0], q[3]]));
    assert.deepEqual(g, old);
});
