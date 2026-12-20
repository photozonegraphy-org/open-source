const assert = require("node:assert/strict"),
  E = require("./engine.js");
const w = 256,
  h = 256,
  src = new Uint16Array(w * h * 4);
for (let k = 0; k < w * h; k++) src.set([k, k, k, 65535], k * 4);
const frame = { w, h, src };
const l = E.layer();
function mask(v) {
  return E.render(frame, [{ ...l, ...v }], 0, "mask", 16).mask;
}
const lights = mask(),
  darks = mask({ tone: "darks" }),
  inv = mask({ invert: true }),
  mid = mask({ tone: "mid" });
for (let k = 0; k < w * h; k++) {
  assert.equal(lights[k], k);
  assert.equal(lights[k] + darks[k], 65535);
  assert.equal(inv[k], darks[k]);
  assert.equal(mid[k], mid[65535 - k]);
}
const pass = E.render(frame, [l], 0, "edit", 16);
assert.deepEqual(pass.image, src);
const r = mask({ tone: "range", low: 25, high: 75, soft: 0 });
assert.equal(r[13000], 0);
assert.equal(r[30000], 65535);
const st = { radius: 0.15, strength: 0.57, hardness: 0.2, erase: true, path: [0.25, 0.25, 0.75, 0.75] };
const stroke = mask({ tone: "all", strokes: [st] });
assert(stroke[32896] < 30000);
assert.equal(stroke[150], 65535);
assert.deepEqual(
  stroke,
  mask({ tone: "all", strokes: [{ ...st, path: [0.25, 0.25, 0.5, 0.5, 0.75, 0.75] }] }),
);
const a = mask({ gradient: "linear" }),
  b = mask({ gradient: "linear", reverse: true });
for (let i = 0; i < a.length; i++) assert(Math.abs(a[i] + b[i] - i) <= 1);
const cfg = { type: "photozone.luminosity.1", layers: [{ ...l, strokes: [st] }] };
assert.deepEqual(E.validate(cfg), cfg.layers);
for (const patch of [
  { low: 98, high: 22 },
  { name: 23 },
  { color: "bad" },
  { strokes: [{ ...st, path: [1, 0, -5, 20] }] },
  { gradient: "x" },
  { density: 300 },
])
  assert.throws(() => E.validate({ ...cfg, layers: [{ ...l, ...patch }] }));
assert.equal(mask({ colorMode: "include", color: "#000000" })[65535], 0);
assert.equal(mask({ colorMode: "exclude", color: "#000000" })[65535], 65535);
assert.deepEqual(E.render(frame, [{ ...l, ev: 2, enabled: false }], 0, "edit", 16).image, src);
assert.deepEqual(E.render(frame, [{ ...l, ev: 1, density: 0 }], 0, "edit", 16).image, src);
const cut = E.render(frame, [l], 0, "cut", 16);
for (let k = 0; k < w * h; k++) assert.equal(cut.image[4 * k + 3], k);
console.log(
  "65,536 levels, complement, midtones, range, gradient, brush, cutout and recipe validation passed",
);
