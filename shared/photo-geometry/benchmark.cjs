const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const E = require("./geometry.js");
const w = 400,
  h = 330;
const frame = (q, o = {}) => ({ q, ...E.defaults, ...o });
function base(width, height, bg) {
  const data = new Uint8ClampedArray(width * height * 4).fill(bg);
  for (let j = 3; j < data.length; j += 4) data[j] = 255;
  return { width, height, data };
}
const paths = process.argv[2] ? fs.readdirSync(process.argv[2]).filter((f) => f.endsWith(".rgba")) : [];
const pixels = paths.map((f) => fs.readFileSync(path.join(process.argv[2], f)));
function insert(src, q, idx) {
  const m = E.inverse(E.projection(q));
  const texture = pixels[idx % pixels.length];
  const xmin = Math.max(0, Math.floor(Math.min(...q.map((p) => p[0])))),
    xmax = Math.min(w, Math.ceil(Math.max(...q.map((p) => p[0]))));
  for (let y = 0; y < h; y++)
    for (let x = xmin; x < xmax; x++) {
      const [a, b] = E.at(m, x + 0.5, y + 0.5);
      if (a < 0 || b < 0 || a >= 1 || b >= 1) continue;
      for (let c = 0; c < 3; c++)
        src.data[(y * w + x) * 4 + c] = texture
          ? texture[(Math.floor(160 * b) * 160 + Math.floor(160 * a)) * 4 + c]
          : [218, 120, 42][c];
    }
}
const count = Math.max(120, pixels.length);
const stats = { photos: pixels.length, sheets: count, found: 0, clean: 0, skew: 0, within: 0 };
const errors = [];
for (let t = 0; t < count; t++) {
  const page = base(w, h, t % 2 ? 244 : 12);
  const q = Array.from({ length: 4 }, (_, i) =>
    E.rotate(
      E.rect((i % 2) * 193 + 28, Math.floor(i / 2) * 156 + 28, 150, 116),
      ((t + 5 * i) % 21) - 10,
      w,
      h,
    ),
  );
  q.forEach((v, i) => insert(page, v, t + i));
  const frames = E.readingOrder(E.detect(page, { skew: false }).quads);
  if (frames.length === 4) stats.clean++;
  for (const [i, pts] of q.entries()) {
    const match = frames.find((r) => E.dist(E.center(r), E.center(pts)) < 12);
    if (!match) continue;
    stats.found++;
    const error = Math.max(...match.map((p, k) => E.dist(p, pts[k])));
    if (error <= 3) stats.within++;
    errors.push(error);
  }
  const skew = [
    [44 + (t % 26), 49],
    [341, 18 + (t % 38)],
    [369, 282],
    [23, 302],
  ];
  const document = base(w, h, t % 2 ? 244 : 12);
  insert(document, skew, t);
  const best = E.detect(document).quads[0];
  if (best && Math.max(...best.map((p, k) => E.dist(p, skew[k]))) <= 6) stats.skew++;
}
errors.sort((a, b) => a - b);
console.log({
  ...stats,
  medianError: errors[errors.length >> 1],
  p95: errors[Math.floor(errors.length * 0.95)],
});
if (stats.found < count * 3.75 || stats.within < count * 3.5 || stats.skew < count * 0.8)
  process.exitCode = 1;
