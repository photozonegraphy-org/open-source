const R = require("./engine.js"),
  assert = require("node:assert/strict");
for (let n = 1; n <= 3000; n++) {
  const w = n * 3,
    h = n + 3;
  const [x, y] = R.dims(w, h, 960);
  assert(x <= w && y <= h && x <= 960 && y <= 960 && Math.abs((x * h) / w - y) < 1);
  for (const model of ["fast", "full", "portrait", "subject"]) {
    const [a, b] = R.input(w, h, model, 518);
    const m = model === "portrait" || model === "subject" ? 32 : 14;
    assert(a % m === 0 && b % m === 0 && a <= 770 && b <= 770);
  }
  for (const s of [0, 0.04, 0.9, 1]) {
    const v = n / 3000,
      f = R.coverage(v, 0.5, s, false);
    assert(f >= 0 && f <= 1 && f + R.coverage(v, 0.5, s, true) === 1);
    assert(f <= R.coverage(v, 0.4, s, false));
  }
}
assert.deepEqual([...R.resample({ w: 2, h: 1, d: [1, 0] }, 3, 1)], [1, 0.5, 0]);
const box = { x: 40, y: 32, scale: 1, width: 80, height: 12, angle: Math.PI / 2 };
assert(R.hit(box, 40, 60));
assert(!R.hit(box, 68, 32));
console.log("3000 geometry and coverage cases, interpolation and rotated text bounds passed");
