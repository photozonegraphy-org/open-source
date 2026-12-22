const L = require("./engine.js"),
  assert = require("node:assert/strict");
let runs = 0;
for (const [w, h] of [
  [50, 150],
  [200, 150],
  [100, 100],
  [1600, 80],
  [80, 1600],
  [456, 102],
]) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let i = 0; i < data.length; i += 4) data[i] = i % w < 20 ? 0 : 255;
  for (let i = 0; i < 36; i++) {
    const img = { width: w, height: h, data };
    const n = i == 35 ? 4000 : 60 + i * 17;
    const p = L.generate(img, n, i % 2 ? 100 : 0, i);
    assert.equal(p.length, n);
    if (i === 0) assert.deepEqual(p, L.generate(img, n, 0, i));
    if (i % 3 === 1) p.splice(Math.floor(n / 2), 1);
    const seen = new Set();
    let area = 0;
    for (const [a, b, c] of L.triangulate(p, w, h)) {
      const [s, t, u] = [a, b, c].map((k) => {
        seen.add(k);
        return p[k];
      });
      const ar = Math.abs((t.x - s.x) * (u.y - s.y) - (t.y - s.y) * (u.x - s.x)) / 2;
      assert(ar > 0);
      area += ar;
    }
    assert.equal(seen.size, p.length);
    assert(Math.abs(1 - area) < 1e-8, "Coverage " + area);
    runs++;
  }
}
const corners = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
const img = { width: 1, height: 1, data: [20, 100, 220, 128] },
  faces = L.mesh(img, corners);
assert.equal(faces.length, 2);
assert.equal(faces[0].alpha, 128 / 255);
const svg = L.paint(
  null,
  corners,
  faces,
  { levels: 256, saturation: 100, light: 0, shade: 0, contrast: 100, clear: true },
  100,
  100,
);
assert(svg.includes("#1464dc") && !svg.includes("<rect"));
console.log(runs, "mesh coverage tests, deterministic generation, alpha and SVG color passed");
