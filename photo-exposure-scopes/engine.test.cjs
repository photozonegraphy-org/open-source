const assert = require("node:assert/strict"),
  S = require("./engine.js");
const exact = { ...S.defaults, low: 0, high: 255 };
const five = Uint8ClampedArray.from([
  0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 255, 0, 0, 0, 0, 99, 99, 99, 64,
]);
function measure(rule) {
  const s = S.create(5, { ...exact, rule });
  S.scan(s, five);
  return s;
}
const all = measure("all"),
  any = measure("any"),
  y = measure("luma");
assert.deepEqual([all.n, all.low, all.high, all.both], [4, 1, 1, 0]);
assert.deepEqual([any.n, any.low, any.high, any.both], [4, 2, 2, 1]);
assert.deepEqual([y.low, y.high], [1, 1]);
assert.equal(S.quantile(all.hist[0], 4, 0.5), 54);
assert.equal(S.quantile(all.hist[0], 4, 0.95), 255);
assert.equal(S.quantile(all.hist[0], 0, 0.95), null);
assert.equal(all.wave[1][128 * 256 + 255], 1);
assert.deepEqual(S.ends(all.hist[1], exact), { low: 1, high: 2 });
assert.deepEqual(S.area({ x: 80, y: 45 }, { x: 14.2, y: 3.4 }, 65, 100), { x: 14, y: 3, w: 51, h: 42 });
assert.deepEqual(S.area({ x: 1, y: 0 }, { x: 0, y: 0 }, 1, 1), { x: 0, y: 0, w: 1, h: 1 });
assert.equal(S.exposure(1)[128], 176);
assert.equal(S.exposure(-1)[255], 188);
assert.deepEqual(
  [...S.exposure(0)],
  Array.from({ length: 256 }, (_, i) => i),
);
for (let i = -80; i <= 80; i++) {
  const map = S.exposure(i / 20);
  for (let byte = 0; byte <= 255; byte++) {
    const f = byte / 255;
    const x = (f < 0.04045 ? f / 12.92 : Math.pow((f + 0.055) / 1.055, 2.4)) * Math.pow(2, i / 20);
    const approx = Math.round(255 * (x < 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055));
    assert.equal(map[byte], Math.min(255, approx));
  }
}
const w = 433,
  h = 31;
const pixels = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i * 79 + (i % 103)) % 256);
for (const rule of ["all", "any", "luma"]) {
  const o = { ...S.defaults, ev: 0.5, rule },
    s = S.create(w, o),
    chunk = S.create(w, o);
  S.scan(s, pixels);
  const partial = [];
  for (let i = 0; i < h; i += 7) {
    const d = pixels.slice(i * w * 4, (i + 7) * w * 4);
    S.scan(chunk, d);
    partial.push(...S.render(d, w, { ...o, view: "zebra" }, i));
  }
  assert.deepEqual(chunk, s);
  assert.deepEqual(partial, [...S.render(pixels.slice(), w, { ...o, view: "zebra" })]);
  for (const hist of [...s.hist, ...s.wave])
    assert.equal(
      hist.reduce((a, v) => a + v, 0),
      s.n,
    );
}
assert.equal(S.csv(any, { x: 0, y: 0, w: 5, h: 1 }).trim().split("\r\n").length, 257);
for (let i = 0; i < S.breaks.length; i++) {
  const v = S.breaks[i];
  assert.deepEqual(
    [...S.render(new Uint8ClampedArray([v, v, v, 255]), 1, { ...exact, view: "false" })],
    [...S.colors[i], 255],
  );
}
console.log(
  "Passed channel logic, bounds, 41,216 exposure mappings, overlay continuity, histogram and waveform checks",
);
