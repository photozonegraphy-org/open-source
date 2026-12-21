"use strict";
const assert = require("node:assert/strict"),
  R = require("./engine.js");
const w = 33,
  h = 21,
  depth = Float32Array.from({ length: w * h }, (_, i) => (i % w) / (w - 1)),
  mask = Float32Array.from(depth, (v) => (v > 0.5 ? 1 : 0));
const flat = R.surface(null, w, h),
  slope = R.surface(depth, w, h);
const pixels = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => i % 256);
const same = (data) => assert.deepEqual(R.apply(pixels.slice(), w, h, data), pixels);
same(R.field(slope, mask, R.preset("Neutral")));
for (const name of Object.keys(R.looks)) {
  const s = R.preset(name);
  s.amount = 0;
  same(R.field(slope, mask, s));
  s.amount = 100;
  s.subject = 120;
  s.background = -80;
  const f = R.field(slope, mask, s);
  const whole = R.apply(pixels.slice(), w, h, f);
  for (let i = 3; i < whole.length; i += 4) assert.equal(whole[i], pixels[i]);
  const chunks = pixels.slice();
  for (let y = 0; y < h; y += 4) R.apply(chunks.subarray(y * w * 4, (y + 4) * w * 4), w, h, f, y);
  assert.deepEqual(chunks, whole);
}
const neutral = R.preset("Neutral");
neutral.lights[0].enabled = true;
neutral.lights[0].power = 150;
const a = R.field(slope, null, neutral),
  b = R.field(flat, null, neutral);
assert.notDeepEqual(a.data, b.data);
neutral.lights[0].target = "subject";
let f = R.field(flat, mask, neutral);
assert.equal(f.data[0], 1);
assert(f.data.at(-1) > 1);
neutral.invert = true;
f = R.field(flat, mask, neutral);
assert(f.data[0] > 1);
assert.equal(f.data.at(-1), 1);
const scaled = R.resample({ w, h, d: depth }, 2 * w, 2 * h);
assert.equal(scaled[0], 0);
assert.equal(scaled.at(-1), 1);
let count = 0;
for (const model of ["fast", "full", "subject", "portrait"])
  for (const edge of [294, 392, 518]) {
    for (let j = 1; j <= 250; j++) {
      const [x, y] = R.input(57 * j, 501 + Math.floor(j / 3), model, edge);
      const m = model === "subject" || model === "portrait" ? 32 : 14;
      assert(x > 0 && y > 0 && x % m === 0 && y % m === 0 && Math.max(x, y) <= 770);
      if (model === "subject") assert(x === 320 && y === 320);
      count++;
    }
  }
console.log(count, "inference dimensions and all color, mask, alpha, tiled export and depth checks passed");
