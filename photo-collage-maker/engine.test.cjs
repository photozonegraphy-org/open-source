const assert = require("node:assert/strict"),
  B = require("./engine.js");
let seed = 127;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
let tested = 0;
for (const style of ["auto", "grid", "left", "top", "stack", "strip"]) {
  for (let n = 1; n <= 20; n++)
    for (let j = 0; j < 35; j++) {
      const w = j === 0 ? 320 : 320 + Math.floor(rand() * 3800),
        h = j === 1 ? 320 : 320 + Math.floor(rand() * 4400);
      const margin = Math.floor(Math.min(w, h) * rand() * 0.16);
      const opt = {
        w,
        h,
        margin,
        gap: Math.floor(Math.min(w, h) * rand() * 0.08),
        style,
        lead: 30 + Math.floor(rand() * 41),
        cols: Math.ceil(rand() * 20),
      };
      const photos = Array.from({ length: n }, () => ({
        w: 1 + Math.floor(rand() * 3999),
        h: 1 + Math.floor(rand() * 3999),
        x: rand(),
        y: rand(),
        turn: Math.floor(rand() * 4),
        fit: rand() < 0.5,
        zoom: 1 + rand() * 3,
      }));
      const { cells, gap } = B.layout(photos, opt);
      assert.equal(cells.length, n);
      for (const [i, b] of cells.entries()) {
        assert(
          b.x >= margin &&
            b.y >= margin &&
            b.w > 0 &&
            b.h > 0 &&
            b.x + b.w <= w - margin &&
            b.y + b.h <= h - margin,
        );
        assert.equal(B.hit(cells, b.x + b.w / 2, b.y + b.h / 2), i);
        for (let k = 0; k < i; k++) {
          const t = cells[k];
          assert(
            b.x >= t.x + t.w + gap ||
              t.x >= b.x + b.w + gap ||
              b.y >= t.y + t.h + gap ||
              t.y >= b.y + b.h + gap,
          );
        }
        const p = photos[i],
          r = B.plan(p, b);
        const inRect = (a, t) =>
          a.x >= t.x - 1e-6 &&
          a.y >= t.y - 1e-6 &&
          a.x + a.w <= t.x + t.w + 1e-6 &&
          a.y + a.h <= t.y + t.h + 1e-6;
        assert(p.fit ? inRect(r, b) : inRect(b, r));
        const moved = B.move(p, b, -10000, 30000);
        assert([moved.x, moved.y].every((x) => x >= 0 && x <= 1));
        assert(Math.abs(r.w / r.h - (p.turn % 2 ? p.h / p.w : p.w / p.h)) < 1e-6);
      }
      tested++;
    }
}
assert(B.valid(8000, 3000));
for (const args of [
  [8000, 3001],
  [319, 400],
  [500, 500.5],
  [9999, 640],
])
  assert(!B.valid(...args));
assert.equal(B.stem("../x y"), "x-y");
console.log(tested, "layouts passed");
