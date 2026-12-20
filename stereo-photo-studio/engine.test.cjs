const assert = require("node:assert/strict"),
  E = require("./engine.js")();
let count = 0;
for (const [w, h] of [
  [960, 640],
  [601, 1080],
  [2400, 3600],
  [5000, 4000],
  [4128, 1765],
])
  for (const angle of [-10, -3, 0, 7, 10])
    for (const x of [-25, -1, 0, 25])
      for (const y of [-20, 0, 20])
        for (const scale of [85, 100, 115])
          for (const ratio of ["native", "square", "story", "wide"]) {
            const s = E.validate({ ...E.defaults(), angle, x, y, scale, ratio, mode: "parallel" });
            const g = E.layout(w, h, s);
            assert.ok(g.outWidth * g.outHeight <= 16000000 && g.W > 0 && g.H > 0);
            for (const a of [-1, 1])
              for (const b of [-1, 1]) {
                const u = g.cx + (a * g.width) / 2,
                  v = g.cy + (b * g.height) / 2;
                assert.ok(u >= -1e-6 && v >= -1e-6 && u <= w + 1e-6 && v <= h + 1e-6);
                const i = u - g.dx - w / 2,
                  j = v - g.dy - h / 2;
                assert.ok(Math.abs(i * Math.cos(g.theta) + j * Math.sin(g.theta)) <= (w * g.z) / 2 + 1e-6);
                assert.ok(Math.abs(j * Math.cos(g.theta) - i * Math.sin(g.theta)) <= (h * g.z) / 2 + 1e-6);
              }
            count++;
          }
const w = 192,
  h = 128,
  A = new Uint8ClampedArray(w * h * 4),
  B = new Uint8ClampedArray(A.length);
let seed = 187;
assert.equal(E.estimate(A, B, w, h), null);
for (let i = 0; i < A.length; i += 4) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  A.fill(seed >>> 24, i, i + 3);
  A[i + 3] = 255;
}
for (const dx of [-20, -6, 0, 11, 21])
  for (const dy of [-6, 0, 3, 6]) {
    B.fill(0);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = i + dx,
          y = j + dy;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const p = 4 * (y * w + x);
        B.fill(21 + 0.77 * A[4 * (j * w + i)], p, p + 3);
        B[p + 3] = 255;
      }
    const res = E.estimate(A, B, w, h);
    assert.ok(res && Math.abs((res.x * w) / 100 + dx) < 0.25 && Math.abs((res.y * h) / 100 + dy) < 0.25);
  }
for (const [mode, rgb] of [
  ["red", [10, 110, 120]],
  ["green", [100, 20, 120]],
  ["amber", [10, 20, 120]],
  ["difference", [90, 90, 90]],
  ["overlay", [55, 65, 75]],
]) {
  const out = E.combine(
    new Uint8ClampedArray([10, 20, 30, 255]),
    [100, 110, 120, 255],
    1,
    E.defaults(),
    mode,
  );
  assert.deepEqual([...out], [...rgb, 255]);
}
assert.throws(() => E.validate({ ...E.defaults(), mode: "oops" }));
console.log(count, "overlap layouts, 20 translated pairs, low texture rejection and channel tests passed");
