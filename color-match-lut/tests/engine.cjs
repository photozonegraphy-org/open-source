"use strict";
const E = require("../src/engine.js");
function assert(ok, message) {
  if (!ok) throw Error(message);
}
function mustFail(fn) {
  let failed = false;
  try {
    fn();
  } catch {
    failed = true;
  }
  assert(failed, "Unexpected acceptance of an invalid input");
}
let seed = 12561;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function image(w, h, pixel) {
  const data = new Uint8ClampedArray(4 * w * h);
  for (let i = 0; i < w * h; i++) data.set(pixel(i), 4 * i);
  return { width: w, height: h, data };
}
const src = image(130, 96, (i) => [255 * random(), 255 * random(), 255 * random(), i % 256]);
const worst = (a, b) => a.reduce((v, x, i) => Math.max(v, Math.abs(x - b[i])), 0);
for (let k = 0; k < 5000; k++) {
  const v = [random(), random(), random()];
  assert(worst(E.rgb(...E.lab(...v)), v) < 0.000003, "Oklab round trip");
}
const model = { mode: "zones", from: E.stats(src), to: E.stats(src) };
for (const size of [17, 33, 65]) {
  const lut = E.compute(model, E.settings(), size);
  const file = E.serialize(lut),
    parsed = E.parseCube(file);
  assert(parsed.size === size, "Wrong cube size");
  assert(worst(E.apply(src, parsed).data, src.data) === 0, "Identity match changed pixels");
}
const rotate = E.parseCube(
  "# RGB cycle\nLUT_3D_SIZE 2\n0 0 0\n0 0 1\n1 0 0\n1 0 1\n0 1 0\n0 1 1\n1 1 0\n1 1 1",
);
assert(worst(E.interpolate(rotate, 0.2, 0.3, 0.8, []), [0.3, 0.8, 0.2]) < 1e-6, "Red must vary fastest");
const graded = E.apply(src, rotate);
const zero = E.compute({ mode: "lut", lut: rotate }, { ...E.settings("lut"), strength: 0 }, 17);
assert(worst(E.apply(src, zero).data, src.data) === 0, "Bypass");
const applied = E.apply(src, E.compute({ mode: "lut", lut: rotate }, E.settings("lut"), 17));
assert(!worst(graded.data, applied.data), "Imported LUT changed");
const domain = E.parseCube(E.serialize(rotate).replace("DOMAIN_MIN 0 0 0", "DOMAIN_MIN 0.1 0.1 0.1"));
assert(worst(E.interpolate(domain, 0.1, 0.1, 0.1, []), [0, 0, 0]) < 1e-6, "Domain mapping failed");
for (const invalid of [
  "",
  "LUT_1D_SIZE 12",
  "LUT_3D_SIZE 66",
  "LUT_3D_SIZE 2\n1 2 3",
  E.serialize(rotate) + "1 0 0",
  E.serialize(rotate).replace("DOMAIN_MAX 1 1 1", "DOMAIN_MAX 1 0 1"),
  E.serialize(rotate).replace("0.0000000", "NaN"),
])
  mustFail(() => E.parseCube(invalid));
const block = image(100, 50, (i) => (i % 100 < 50 ? [255, 0, 0, 255] : [0, 0, 255, 255]));
assert(worst(E.stats(block, [0, 0, 0.5, 1]).mean, E.lab(1, 0, 0)) < 1e-7, "Source sample rectangle");
assert(worst(E.stats(block, [0.5, 0, 1, 1]).mean, E.lab(0, 0, 1)) < 1e-7, "Reference sample rectangle");
mustFail(() => E.stats(image(10, 10, () => [0, 0, 0, 0])));
mustFail(() => E.paired(block, src));
mustFail(() =>
  E.paired(
    block,
    image(100, 50, (i) => (i % 100 < 50 ? [0, 0, 255, 255] : [255, 0, 0, 255])),
  ),
);
const flat = E.stats(image(24, 24, () => [125, 125, 125, 255]));
assert(
  E.compute({ from: flat, to: model.to, mode: "zones" }, E.settings(), 17).data.every(Number.isFinite),
  "Flat source",
);
function rmse(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) if (i % 4 !== 3) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s / (a.length * 0.75));
}
let before = 0,
  after = 0,
  improved = 0;
const test = image(160, 100, () => [random() * 240 + 6, random() * 240 + 6, random() * 240 + 6, 255]);
for (let i = 0; i < 100; i++) {
  const shifts = [random() - 0.5, random() - 0.5, random() - 0.5];
  const contrast = 0.75 + 0.5 * random(),
    power = 0.7 + random() * 0.7;
  const effect = E.generate(17, (...values) =>
    values.map((v, c) => (v ** power - 0.5) * contrast + 0.5 + shifts[c] * 0.25),
  );
  const ref = E.apply(src, effect),
    truth = E.apply(test, effect);
  const fit = E.paired(src, ref);
  const learned = E.compute({ mode: "pair", ...fit }, E.settings("pair"), 17);
  const actual = E.apply(test, E.parseCube(E.serialize(learned)));
  const a = rmse(truth.data, test.data),
    b = rmse(truth.data, actual.data);
  before += a;
  after += b;
  if (b < a) improved++;
}
assert(improved >= 95 && after < before * 0.4, "Paired recovery on held-out pixels");
console.log({ improved, before: before / 100, after: after / 100 });
