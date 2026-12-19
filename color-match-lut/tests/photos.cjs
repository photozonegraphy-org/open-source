"use strict";
const E = require("../src/engine.js"),
  fs = require("node:fs"),
  path = require("node:path");
const dir = process.argv[2];
const names = fs
  .readdirSync(dir)
  .filter((x) => x.endsWith(".rgba"))
  .sort();
function frame(name) {
  const data = new Uint8ClampedArray(fs.readFileSync(path.join(dir, name)));
  if (data.length !== 160 * 160 * 4) throw Error("Expected 160 px square RGBA crops.");
  return { width: 160, height: 160, data };
}
function error(a, b) {
  let sum = 0;
  for (let i = 0; i < a.data.length; i++) if (i % 4 !== 3) sum += (a.data[i] - b.data[i]) ** 2;
  return Math.sqrt(sum / (160 * 160 * 3));
}
function distance(a, b) {
  return Math.hypot(...a.mean.map((v, i) => b.mean[i] - v));
}
let before = 0,
  after = 0,
  gains = 0,
  near = 0,
  d0 = 0,
  d1 = 0;
if (names.length < 2) throw Error("Supply at least two RGBA crops.");
for (let i = 0; i < names.length; i++) {
  const a = frame(names[i]),
    b = frame(names[(i + 1) % names.length]);
  // Generate a grade independently of the library's color transform.
  const power = 0.75 + (i % 11) * 0.05,
    warm = ((i % 9) - 4) * 0.03;
  const edit = (f) => ({
    width: f.width,
    height: f.height,
    data: Uint8ClampedArray.from(f.data, (v, k) =>
      k % 4 === 3 ? v : 255 * ((v / 255) ** power * 0.89 + 0.05 + warm * (1 - (k % 4))),
    ),
  });
  const sample = edit(a),
    truth = edit(b);
  const lut = E.compute({ mode: "pair", ...E.paired(a, sample) }, E.settings("pair"), 33);
  const estimate = E.apply(b, lut);
  const base = error(b, truth),
    fitted = error(estimate, truth);
  before += base;
  after += fitted;
  if (fitted < base) gains++;
  const from = E.stats(a),
    to = E.stats(b);
  const zoned = E.apply(a, E.compute({ mode: "zones", from, to }, E.settings(), 17));
  const old = distance(from, to),
    now = distance(E.stats(zoned), to);
  d0 += old;
  d1 += now;
  if (now < old) near++;
}
const n = names.length;
console.log({ n, gains, before: before / n, after: after / n, near, d0: d0 / n, d1: d1 / n });
if (before <= after || d0 <= d1) process.exitCode = 1;
