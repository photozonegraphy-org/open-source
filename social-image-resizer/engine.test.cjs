"use strict";
const assert = require("node:assert/strict"),
  B = require("./engine.js");
assert.equal(B.presets.length, 32);
assert.equal(new Set(B.presets.map((p) => p.platform)).size, 8);
for (const ids of Object.values(B.packs)) {
  assert.equal(new Set(ids).size, ids.length);
  assert(ids.every((id) => B.presets[id]));
}
assert.equal(new Set(B.presets.map((p) => B.filename(p, "../a/b", "jpeg"))).size, 32);
assert(!B.filename(B.presets[1], "../../a", "png").includes("/"));
assert(B.valid(6000, 2000));
for (const args of [
  [6000, 2001],
  [1, 320],
  [90.1, 100],
  [6001, 64],
])
  assert(!B.valid(...args));
let seed = 1678;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const eps = 1e-6;
let tested = 0;
for (const p of B.presets) {
  for (const mode of ["Crop", "Blur", "Matte", "Clear"]) {
    for (let i = 0; i < 100; i++) {
      const W = 1 + Math.floor(rand() * 5600),
        H = 1 + Math.floor(rand() * 5600);
      const c = { mode, x: rand(), y: rand(), zoom: 1 + 2 * rand() };
      const { src, dst, up, kept } = B.plan(W, H, p, c);
      for (const [r, w, h] of [
        [src, W, H],
        [dst, p.w, p.h],
      ]) {
        assert(
          r.x >= -eps && r.y >= -eps && r.w > 0 && r.h > 0 && r.x + r.w <= w + eps && r.y + r.h <= h + eps,
        );
      }
      assert(Math.abs(src.w / src.h - dst.w / dst.h) < eps);
      assert.equal(up, dst.w / src.w > 1.000001);
      assert(kept >= 0 && kept <= 100);
      if (mode === "Crop") {
        assert.equal(dst.w, p.w);
        assert.equal(dst.h, p.h);
        const moved = B.box(W, H, p, B.drag(W, H, p, c, W / src.w, -H / src.h));
        assert(Math.abs(moved.x) < eps && Math.abs(moved.y + moved.h - H) < eps);
      } else {
        assert.equal(src.w, W);
        assert.equal(src.h, H);
        assert.equal(kept, 100);
      }
      tested++;
    }
  }
}
assert.throws(() => B.analyze(new Uint8Array(100), 10, 10), /No clear subject/);
for (const i of [0, 4, 9, 40, 82, 99]) {
  const data = new Uint8Array(100);
  data[i] = 255;
  const a = B.analyze(data, 10, 10);
  for (const p of B.presets) {
    const r = B.box(100, 100, p, a.best(100, 100, p, B.fresh()));
    assert(
      r.x <= a.x * 100 + eps &&
        r.y <= a.y * 100 + eps &&
        r.x + r.w >= a.x * 100 - eps &&
        r.y + r.h >= a.y * 100 - eps,
    );
  }
}
console.log(tested, "framing cases passed, plus presets, names, limits and subject placement");
