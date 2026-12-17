const { compute, crop, summarize } = require("../src/core.js");
const assert = require("node:assert/strict");
function scene(width, height, fn) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      data.set(fn(x, y), (x + y * width) * 4);
    }
  return { width, height, data };
}
for (const method of ["global", "local", "edge", "blend"]) {
  for (const rgba of [
    [255, 255, 255, 255],
    [0, 0, 0, 0],
    [25, 168, 202, 255],
  ]) {
    const m = compute(
      scene(101, 99, () => rgba),
      { method },
    );
    assert(
      m.every((x) => x === 0),
      "uniform " + method,
    );
  }
  const m = compute(
    scene(160, 100, (x, y) =>
      x >= 121 && x < 148 && y > 40 && y < 67 ? [210, 39, 15, 255] : [22, 22, 22, 255],
    ),
    { method },
  );
  assert(m.every((n) => n >= 0 && n <= 1 && Number.isFinite(n)));
  const r = crop(m, 160, 100, 1, 1.5),
    s = summarize(m, 160, 100, 0.5, r);
  assert(s.pos % 160 >= 112 && s.pos % 160 < 159, method + " peak");
  // Local response extends outside the object. Check inclusion and compare
  // retained energy against the same area on the empty side of the frame.
  assert(r.x <= 121 && r.x + r.w >= 148 && r.y <= 41 && r.y + r.h >= 67);
  const empty = summarize(m, 160, 100, 0.5, { ...r, x: 0 });
  assert(s.regionShare > empty.regionShare * 4 && s.regionShare <= 1.00001, method + " crop");
  if (method === "global") assert(m[0] < 0.005 && s.regionShare > 0.98);
  assert(Math.abs(s.thirds.reduce((a, b) => a + b) - 1) < 1e-7);
  assert.equal(
    s.hist.reduce((a, b) => a + b),
    16000,
  );
  const hole = compute(
    scene(101, 99, (x) => (x > 20 ? [200, 0, 0, 255] : [0, 255, 0, 0])),
    { method },
  );
  assert(
    hole.every((n) => n === 0),
    "transparent ignored",
  );
}
let seed = 123;
for (let w = 1; w <= 16; w++)
  for (let h = 1; h <= 13; h++) {
    const data = Float32Array.from(
      { length: w * h },
      () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) % 100) / 100,
    );
    const r = crop(data, w, h, 1.5, 1.21),
      s = summarize(data, w, h, 0.7, r);
    for (let x = 0; x <= w - r.w; x++)
      for (let y = 0; y <= h - r.h; y++) {
        const alt = summarize(data, w, h, 0.7, { ...r, x, y });
        assert(alt.regionShare <= s.regionShare + 1e-7);
      }
  }
console.log(
  "PASS four methods, uniform and transparent images, contrast targets, histogram totals and 208 exhaustive crop comparisons",
);
