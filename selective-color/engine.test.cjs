"use strict";
const assert = require("node:assert/strict"),
  B = require("./engine.js");
const one = (v, rgb, mask = false, alpha = 0, index = 0) =>
  Array.from(
    B.apply(
      Uint8ClampedArray.from([...rgb, 255]),
      new Uint8ClampedArray(4),
      B.compile(v, index),
      [0, 0, 0, alpha],
      mask,
    ),
  ).slice(0, 3);
let v = B.defaults();
assert.equal(B.weight(359, v.bands[0]), 1);
assert.equal(B.weight(1, v.bands[0]), 1);
assert.equal(B.weight(90, v.bands[0]), 0);
assert.equal(B.weight(330, v.bands[0]), B.weight(30, v.bands[0]));
v.bands[0].hue = 120;
v.bands[3].hue = 120;
assert.deepEqual(one(v, [255, 0, 0]), [0, 255, 0]);
assert.deepEqual(one(v, [255, 0, 0], false, 255), [255, 0, 0]);
assert.deepEqual(one(v, [255, 0, 0], true), [255, 255, 255]);
assert.deepEqual(one(v, [255, 0, 0], true, 255), [0, 0, 0]);
assert.deepEqual(one(v, [0, 255, 0]), [0, 0, 255]);
v.bands[0].hue = -120;
assert.deepEqual(one(v, [255, 0, 0]), [0, 0, 255]);
v.bands[0].sat = -100;
assert.deepEqual(one(v, [255, 0, 0]), [128, 128, 128]);
v = B.defaults();
v.bands[0].light = -100;
v.tone = "Highlights";
assert.deepEqual(one(v, [80, 0, 0]), [80, 0, 0]);
assert.deepEqual(one(v, [255, 250, 250], true, 0), [26, 26, 26]);
v.tone = "Shadows";
assert.deepEqual(one(v, [80, 0, 0]), [0, 0, 0]);
v = B.preset("Keep reds");
assert.deepEqual(one(v, [0, 255, 0]), [182, 182, 182]);
assert.deepEqual(one(v, [255, 0, 0]), [255, 0, 0]);
for (const invalid of [
  { bands: [] },
  { tone: "foo" },
  { strength: 101 },
  { isolate: 10 },
  { neutral: -1 },
  { version: 0 },
])
  assert.throws(() => B.validate({ ...v, ...invalid }));
for (const key in B.bounds) {
  const bad = B.defaults();
  bad.bands[8][key] = NaN;
  assert.throws(() => B.validate(bad));
}
const bytes = new Uint8ClampedArray(4 * 65536);
let seed = 773;
for (let i = 0; i < bytes.length; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  bytes[i] = seed >>> 24;
}
for (let i = 0; i < 256; i++) bytes.set([i, i, i, 255], i * 4);
const run = (v, src = bytes) => B.apply(src, new Uint8ClampedArray(src.length), B.compile(v, 0));
assert.deepEqual(run(B.defaults()), bytes);
for (const label in B.presets) {
  const p = B.preset(label),
    table = B.compile(p, 0);
  assert.deepEqual(B.validate(JSON.parse(JSON.stringify(p))), p);
  const out = run(p),
    inPlace = bytes.slice();
  for (let y = 0; y < bytes.length; y += 1312) {
    const slice = inPlace.subarray(y, y + 1312);
    B.apply(slice, slice, table);
  }
  assert.deepEqual(out, inPlace);
  assert.ok(out.some((x, i) => x !== bytes[i]));
  assert.deepEqual(out.slice(0, 1024), bytes.slice(0, 1024));
  for (let i = 3; i < out.length; i += 4) {
    assert.equal(out[i], bytes[i]);
    if (!bytes[i]) assert.deepEqual(out.subarray(i - 3, i), bytes.subarray(i - 3, i));
  }
  p.strength = 0;
  assert.deepEqual(run(p), bytes);
}
// Independent check of the HSL conversion using the six hue sectors.
const q = B.defaults();
q.neutral = 0;
Object.assign(q.bands[0], { width: 180, soft: 0, hue: 65, sat: 22, light: -17 });
const result = run(q);
for (let i = 0; i < bytes.length; i += 4) {
  const [r, g, b, a] = bytes.subarray(i, i + 4);
  const hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    d = hi - lo;
  if (!a || !d) continue;
  const h = ((hi === r ? (g - b) / d : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) + 65 / 60 + 6) % 6;
  let l = (hi + lo) / 510,
    s = d / 255 / (1 - Math.abs(2 * l - 1));
  l *= 0.83;
  s += 0.22 * (1 - s);
  const c = (1 - Math.abs(2 * l - 1)) * s,
    x = c * (1 - Math.abs((h % 2) - 1)),
    m = l - c / 2;
  const rgb = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ][Math.floor(h)];
  for (let k = 0; k < 3; k++) assert.ok(Math.abs(result[i + k] - 255 * (rgb[k] + m)) < 0.501);
}
console.log(
  "Passed 8 presets on 65,536 pixels, independent HSL conversion, alpha, strips, masks and validation",
);
