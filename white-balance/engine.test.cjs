const assert = require("node:assert/strict");
const {
  defaults,
  estimate,
  combine,
  factors,
  prepare,
  process: adjust,
  meter,
  size,
  filename,
} = require("./engine.js");
const settings = defaults();
const apply = (p, s = settings, stats = null, warn = false) =>
  adjust(new Uint8ClampedArray(p), prepare(s), stats, warn);
const diff = (a, b) => Math.abs(a - b);
const lin = (n) => (n <= 10 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4);
function gamma(x) {
  return Math.max(
    0,
    Math.min(255, Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))),
  );
}
let samples = 0;
for (let i = 0; i < 256; i++) {
  const p = [i, 255 - i, (3 * i) % 256, i];
  assert.deepEqual([...apply(p)], p);
}
for (let r = 60; r <= 225; r += 9)
  for (let g = 60; g <= 225; g += 9)
    for (let b = 60; b <= 225; b += 9) {
      const p = [r, g, b, 255];
      const target = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const ref = [lin(r), lin(g), lin(b)].map((x) => target / x);
      if (Math.max(...ref) > 4 || Math.min(...ref) < 0.25) continue;
      const { gains } = estimate(p);
      const out = apply(p, { ...settings, gains });
      for (let c = 0; c < 3; c++) assert(diff(out[c], gamma(target)) <= 1);
      assert(Math.max(...out.slice(0, 3)) - Math.min(...out.slice(0, 3)) <= 1);
      assert.deepEqual([...apply(p, { ...settings, gains, strength: 0 })], p);
      samples++;
    }
const patch = [141, 126, 110, 255],
  reference = estimate(patch);
const mixture = [...patch, ...patch, 255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255, 40, 40, 40, 0];
assert.deepEqual(estimate(mixture, true).gains, reference.gains);
assert.deepEqual(estimate([0, 0, 0, 0, ...patch]).rgb, reference.rgb);
for (const bad of [
  [0, 0, 0, 255],
  [12, 15, 10, 255],
  [120, 120, 120, 0],
  [255, 212, 205, 255],
  [249, 30, 20, 255],
])
  assert.throws(() => estimate(bad));
const combined = combine([reference, reference, reference]);
combined.forEach((v, i) => assert(diff(v, reference.gains[i]) < 1e-10));
assert.deepEqual(combine([]), [1, 1, 1]);
const stats = meter();
assert.deepEqual(
  [...apply([255, 12, 7, 255, 0, 0, 0, 255, 255, 255, 255, 0], settings, stats, true)],
  [255, 28, 48, 255, 0, 133, 255, 255, 255, 255, 255, 0],
);
assert.equal(stats.pixels, 2);
assert.equal(stats.high, 1);
assert.equal(stats.low, 1);
for (const b of stats.bins)
  assert.equal(
    b.reduce((x, y) => x + y),
    2,
  );
for (let k = 0; k < 1000; k++) {
  const pixels = [k % 256, (k * 41) % 256, (k * 17) % 256, (k % 254) + 1];
  const s = {
    ...settings,
    exposure: (k % 13) / 2 - 3,
    warmth: (k % 201) - 100,
    tint: ((k * 3) % 201) - 100,
    saturation: k % 181,
    protect: k % 101,
  };
  const out = apply(pixels, s);
  assert.equal(out[3], pixels[3]);
  const gain = factors(s);
  let values = pixels.slice(0, 3).map((v, i) => lin(v) * gain[i]);
  const y = 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
  values = values.map((v) => (v * s.saturation) / 100 + y * (1 - s.saturation / 100));
  const peak = Math.max(...values),
    scale = peak > 0.8 ? 1 - (s.protect / 100) * (1 - (1 - 0.04 / (peak - 0.6)) / peak) : 1;
  values.forEach((v, i) => assert(diff(gamma(v * scale), out[i]) <= 1));
}
assert.deepEqual(size(4200, 2800, 1080), [1080, 720]);
assert.deepEqual(size(80, 20, 1600), [80, 20]);
assert.equal(filename("a.jpg", 1, "jpeg"), "02_a-balanced.jpg");
assert(!filename("../my.PNG", 0, "png").includes("/"));
console.log(
  "Passed",
  samples,
  "neutral references, 256 identity and 1000 tone cases plus alpha, warnings, sample rejection, histogram and sizing",
);
