const E = require("./engine.js"),
  assert = require("node:assert/strict");
for (let i = 1; i <= 500; i++) {
  const w = 50 + i * 31,
    h = 700 + i * 17,
    W = 37 + i * 13,
    H = 410 + i * 28,
    angle = (i % 361) - 180;
  const z = E.coverage(w, h, W, H, angle, 100),
    a = (Math.PI * angle) / 180;
  for (const x of [-w / 2, w / 2])
    for (const y of [-h / 2, h / 2]) {
      assert.ok(Math.abs(x * Math.cos(a) + y * Math.sin(a)) <= (W * z) / 2 + 1e-7);
      assert.ok(Math.abs(y * Math.cos(a) - x * Math.sin(a)) <= (H * z) / 2 + 1e-7);
    }
  const [x, y] = E.size(w, h, 8192);
  assert.ok(x <= w && y <= h && Math.max(x, y) <= 8192 && x * y <= 16000000);
  const src = Uint8ClampedArray.of(i % 256, i % 189, i % 72, 255);
  const dark = src.slice(),
    light = src.slice();
  E.tonal(dark, false, i % 100, (i % 97) + 1);
  E.tonal(light, true, i % 100, (i % 97) + 1);
  assert.ok(Math.abs(dark[3] + light[3] - 255) <= 1);
  const copy = src.slice();
  E.grade(copy, 0, 100, 100);
  assert.deepEqual(src, copy);
}
console.log("500 rotation, tonal mask, grading and dimension cases passed");
