"use strict";
const assert = require("node:assert/strict");
const { frame, portion, score, plate } = require("./engine.js");
assert.deepEqual(score([]), { n: 0, total: 0, percent: null });
assert.equal(score([{ effect: "solid" }, { effect: "mosaic" }, { effect: "blur" }]).percent, 33);
assert.equal(score([{ effect: "blur", opacity: 100 }]).percent, 0);
assert.equal(score([{ effect: "solid" }]).percent, 100);
assert.equal(portion({ x: 5, y: 6, w: 5, h: 6 }, { x: 10, y: 6, w: 4, h: 3 }), null);
assert.deepEqual(portion({ x: 5, y: 6, w: 5, h: 6 }, { x: 8, y: 6, w: 4, h: 3 }), { x: 8, y: 6, w: 2, h: 3 });
const crop = { w: 1000, h: 400 };
assert.deepEqual(frame(crop, 500, 1), { w: 200, h: 500 });
assert.deepEqual(frame(crop, 1200, 2), crop);
let seed = 44;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
for (let i = 0; i < 1000; i++) {
  const W = 1 + Math.floor(random() * 8000),
    H = 1 + Math.floor(random() * 5000);
  const f = {
    x: random(),
    y: random(),
    width: random() * 0.8 + 0.001,
    height: random() * 0.4 + 0.001,
    skew: random() * 0.4 - 0.2,
  };
  const t = { x: 0, y: 0, w: W, h: H };
  const a = plate(f, t, W, H, 0),
    b = plate(f, t, W, H, 0.6);
  assert(b.x <= a.x && b.y <= a.y && b.x + b.w >= a.x + a.w && b.y + b.h >= a.y + a.h);
  assert(a.w >= 1 && a.h >= 1 && b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H);
  assert.deepEqual(portion(a, b), a);
  const size = frame(t, 360, i % 4);
  assert(Math.min(size.w, size.h) > 0 && Math.max(size.w, size.h) === Math.min(Math.max(W, H), 360));
}
console.log("Passed mask metrics and 1,000 randomized region and sizing checks");
