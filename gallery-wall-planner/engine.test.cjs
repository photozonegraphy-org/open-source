const B = require("./engine.js"),
  assert = require("node:assert/strict");
let seed = 581;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
let tested = 0;
const near = (a, b) => assert(Math.abs(a - b) < 1e-6);
for (let n = 1; n <= 16; n++)
  for (const layout of ["grid", "row", "column"])
    for (let j = 0; j < 100; j++) {
      const list = Array.from({ length: n }, () => ({
        w: 20 + rand() * 70,
        h: 20 + rand() * 80,
        edge: 1.5,
        mat: 3,
        zoom: 1 + rand() * 3,
        fx: rand(),
        fy: rand(),
      }));
      const wall = { w: 2500, h: 2500 },
        gap = rand() * 24;
      const cols = B.suggest(list, wall, gap);
      assert(1 <= cols && cols <= n);
      const out = B.arrange(list, wall, layout, cols, gap, rand());
      assert.equal(out.length, n);
      assert.deepEqual(B.issues(out, wall), { outside: [], overlap: [] });
      out.forEach((p, i) => {
        assert(B.valid(p));
        const c = B.crop(p, 1200, 760),
          b = B.opening(p);
        near(c.w / c.h, 1200 / 760);
        assert(c.x <= 1e-6 && c.y <= 1e-6 && c.x + c.w >= b.w - 1e-6 && c.y + c.h >= b.h - 1e-6);
        if (i && layout === "row") near(p.x - out[i - 1].x - out[i - 1].w, gap);
        if (i && layout === "column") near(p.y - out[i - 1].y - out[i - 1].h, gap);
        const pos = B.move(p, rand() * 4000 - 500, rand() * 4000 - 500, wall, [out[0]], 3);
        assert(pos.x >= 0 && pos.y >= 0 && pos.x + p.w <= 2500.00001 && pos.y + p.h <= 2500.00001);
      });
      tested++;
    }
const wall = { w: 400, h: 200 };
assert.deepEqual(B.scale({ x: 0.25, y: 0.25 }, { x: 0.5, y: 0.25 }, 100, 2), wall);
assert.deepEqual(B.scale({ x: 0.5, y: 0.1 }, { x: 0.5, y: 0.6 }, 100, 2), wall);
assert.throws(() => B.scale({ x: 0, y: 0 }, { x: 0, y: 0 }, 50, 2));
const f = { x: 25.4, y: 50.8, w: 50.8, h: 76.2, edge: 2.54, mat: 5.08 };
assert.deepEqual(B.table([f], "in")[1], [1, 10, 20, 20, 30, 20, 35, 14, 24, 1, 2]);
assert.deepEqual(B.issues([f, { ...f, x: 27 }, { ...f, x: 390 }], wall), { overlap: [[1, 2]], outside: [3] });
assert(!B.valid({ ...f, mat: 26 }));
assert.equal(B.move(f, 1, 4, wall, [], 2).x, 0);
console.log(tested, "arrangements plus calibration, cropping, spacing, conflict and unit tests passed");
