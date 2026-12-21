const assert = require("node:assert/strict"),
  E = require("./engine.js");
let runs = 0,
  n = 0;
for (const width of [5, 17, 61, 150])
  for (const height of [4, 38, 70])
    for (const colors of [4, 8, 24])
      for (const smooth of [0, 2, 4]) {
        const p = new Uint8ClampedArray(width * height * 4);
        for (let i = 0; i < p.length; i++) p[i] = Math.floor(128 + 127 * Math.sin(i ** 1.2));
        const s = { colors, min: 12, smooth };
        const a = E.build(p, width, height, s);
        assert.deepEqual(a, E.build(p, width, height, s));
        assert(a.key.length <= colors);
        assert.equal(
          a.key.reduce((t, c) => t + c.area, 0),
          width * height,
        );
        assert.equal(
          a.key.reduce((t, c) => t + c.count, 0),
          a.parts.length,
        );
        for (const r of a.parts) {
          assert(r.n >= s.min || a.parts.length === 1);
          assert.equal(a.ids[Math.floor(r.y) * width + Math.floor(r.x)], r.id);
          assert(r.path.startsWith("M") && r.path.endsWith("Z"));
          assert(!r.path.includes("NaN"));
          n++;
        }
        runs++;
      }
const ring = new Uint8ClampedArray(40 * 40 * 4).fill(255);
for (let x = 10; x < 30; x++)
  for (let y = 10; y < 30; y++) ring.fill(0, (40 * y + x) * 4, (40 * y + x) * 4 + 3);
const out = E.build(ring, 40, 40, { colors: 12, smooth: 0, min: 12 });
assert.equal(out.parts.length, 2);
assert.equal(out.parts[0].path.split("M").length, 3);
assert.deepEqual(E.dimensions(300, 600, 400), [200, 400]);
console.log(runs, "repeatability pairs", n, "regions plus a ring passed");
