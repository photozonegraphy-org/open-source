const R = require("./engine.js"),
  assert = require("node:assert/strict");
let runs = 0,
  segments = 0;
for (const n of [64, 88, 128, 184, 256]) {
  const pts = R.points(n);
  assert.deepEqual(pts[0], [0, -0.5]);
  for (let i = 1; i < n; i++) {
    const [x, y] = pts[i];
    assert(Math.abs(R.lineLength(0, i, n, 500) - 500 * Math.hypot(x, y + 0.5)) < 1e-7);
  }
  for (const skip of [2, 13, 30]) {
    for (const invert of [true, false]) {
      for (const strength of [5, 13, 40]) {
        const size = 96;
        const p = new Uint8ClampedArray(size * size * 4);
        const s = { pins: n, skip, invert, strength, density: 0, contrast: 115, detail: 40, lines: 250 };
        assert(R.solver(p, size, s).advance(1));
        for (let j = 0; j < p.length; j += 4) {
          p[j] = p[j + 1] = p[j + 2] = (((j / 4) % size) * 255) / size;
          p[j + 3] = 255;
        }
        const a = R.solver(p, size, s),
          b = R.solver(p, size, s);
        while (!a.advance(11)) {}
        b.advance(500);
        assert.deepEqual(a.path, b.path);
        assert(a.path.length > 2 && a.path.length <= 251);
        const seen = new Set();
        for (let j = 1; j < a.path.length; j++) {
          const u = a.path[j - 1],
            v = a.path[j],
            key = [u, v].sort().join(",");
          assert(Math.abs(u - v) >= skip && Math.abs(u - v) <= n - skip);
          assert(!seen.has(key));
          seen.add(key);
          segments++;
        }
        runs++;
      }
    }
  }
}
console.log(runs, "deterministic route pairs", segments, "segments checked");
