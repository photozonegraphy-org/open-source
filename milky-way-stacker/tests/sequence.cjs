const E = require("../src/engine.js"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const root = process.argv[2],
  folder = path.join(root, "mw"),
  images = fs
    .readdirSync(folder)
    .filter((n) => n.endsWith(".rgb"))
    .sort(),
  w = 364,
  h = 547;
assert.equal(images.length, 84);
const mask = Uint8Array.from({ length: w * h }, (_, i) => (i < 0.24 * w * h ? 255 : 0));
const fields = images.map((n) =>
  E.find(
    Uint16Array.from(fs.readFileSync(path.join(folder, n)), (x) => x * 257),
    w,
    h,
    mask,
    4,
  ),
);
const totals = { fitted: 0, omitted: 0, bad: 0 },
  errors = [];
for (const i of [32, 37, 42, 47, 52])
  for (let j = 0; j < 84; j++) {
    if (i === j) continue;
    const r = E.align(fields[i], fields[j], w, h);
    if (!r.t) {
      totals.omitted++;
      continue;
    }
    totals.fitted++;
    errors.push(r.rms);
    // Sequence-specific consistency bounds, not astrometric ground truth.
    if (Math.abs(r.dy - (j - i) * 1.27) > 4 || Math.abs(r.angle + (j - i) * 0.083) > 1.25) {
      console.log("drift mismatch", i, j, r.dy, r.angle);
      totals.bad++;
    }
  }
console.log("Night sequence", totals, "mean accepted RMS", errors.reduce((a, b) => a + b) / errors.length);
const other = { exact: 0, bad: 0, omitted: 0 };
for (const name of fs.readdirSync(root).filter((n) => n.endsWith(".rgba"))) {
  const v = fs.readFileSync(path.join(root, name)),
    n = Math.sqrt(v.length / 4);
  assert.equal(n, 160);
  const data = new Uint16Array(n * n * 3);
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 3; c++) data[3 * i + c] = v[4 * i + c] * 257;
  const shift = new Uint16Array(data.length);
  for (let y = 0; y < n - 3; y++)
    shift.set(data.subarray((y + 3) * n * 3, ((y + 4) * n - 5) * 3), (y * n + 5) * 3);
  const a = E.find(data, n, n, null, 4),
    b = E.find(shift, n, n, null, 4),
    fit = E.align(a, b, n, n);
  if (!fit.t) other.omitted++;
  else if (Math.abs(fit.dx - 5) < 0.12 && Math.abs(fit.dy + 3) < 0.12) other.exact++;
  else other.bad++;
}
console.log("Shifted 160px crops", other);
assert(totals.fitted > 360);
assert.equal(totals.bad, 0);
assert.equal(other.bad, 0);

// Compare small-aperture stellar contrast to averaging without registration.
// Keep the sky band well inside the valid overlap of this central burst.
const burst = [42, 36, 37, 38, 39, 40, 41, 43, 44, 45, 46, 47, 48].map((i) => ({
  data: Uint16Array.from(fs.readFileSync(path.join(folder, images[i])), (x) => x * 257),
  t: i === 42 ? E.identity : E.align(fields[42], fields[i], w, h).t,
}));
const aligned = E.stack(burst, w, h, mask, { method: "mean" }).out;
const unaligned = E.stack(
  burst.map(({ data }) => ({ data, t: E.identity })),
  w,
  h,
  mask,
  { method: "mean" },
).out;
const points = fields[42].filter((p) => p.x > 8 && p.x < w - 8 && p.y > 15 && p.y < 0.24 * h - 15);
function contrast(data) {
  let signal = 0;
  for (const p of points) {
    const x = Math.round(p.x),
      y = Math.round(p.y);
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        const k = 3 * ((y + j) * w + x + i),
          dist = Math.max(Math.abs(i), Math.abs(j));
        signal +=
          ((data[k] + data[k + 1] + data[k + 2]) / 771) * (dist < 2 ? 1 / 9 : dist === 3 ? -1 / 24 : 0);
      }
  }
  return signal / points.length;
}
const gain = contrast(aligned) / contrast(unaligned);
console.log(
  "Mean star contrast ratio against unregistered averaging",
  gain,
  "from",
  points.length,
  "reference detections",
);
assert(points.length > 20 && gain > 1.2);
