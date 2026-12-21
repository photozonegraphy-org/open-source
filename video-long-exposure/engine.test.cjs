const assert = require("node:assert/strict"),
  R = require("./engine");
for (let n = 2; n <= 350; n++) {
  const pts = Array.from({ length: n }, (_, i) => i ** 1.2);
  for (const limit of [2, 3, 8, 12, 48, 96, 240]) {
    const p = R.plan(pts, n ** 1.2, 0, n - 1, limit);
    assert.equal(p[0].i, 0);
    assert.equal(p.at(-1).i, n - 1);
    assert(p.every((s, j) => s.weight > 0 && s.t >= pts[s.i] && (!j || s.i > p[j - 1].i)));
    assert(Math.abs(p.reduce((t, s) => t + s.weight, 0) - 1) < 1e-8);
    assert.equal(p.length, Math.min(n, limit));
  }
}
assert.throws(() => R.plan([0], 1, 0, 0, 2));
const p = R.plan([1, 1.5, 2, 4, 6], 7, 1, 3, 3);
assert.deepEqual(
  p.map((s) => s.weight),
  [0.5 / 4.5, 2 / 4.5, 2 / 4.5],
);
for (const [mode, rgb] of [
  ["light", [0, 255, 0]],
  ["dark", [255, 0, 0]],
  ["max", [255, 255, 0]],
  ["mean", [64, 191, 0]],
  ["linear", [137, 225, 0]],
]) {
  const stack = new R.Stack(4, mode);
  stack.add([255, 0, 0, 255], 0.25);
  stack.add([0, 255, 0, 255], 0.75);
  assert.deepEqual(Array.from(stack.finish()), [...rgb, 255]);
}
const base = new Uint8ClampedArray([5, 5, 5, 255, 5, 5, 5, 255]);
const layer = { width: 2, height: 1, base, stack: new Uint8ClampedArray([80, 80, 80, 255, 90, 90, 90, 255]) };
const settings = { amount: 100, saturation: 100, ev: 0, threshold: 0, feather: 0 };
assert.deepEqual(R.compose(layer, settings), layer.stack);
assert.deepEqual(R.compose(layer, { ...settings, amount: 0 }), base);
assert.deepEqual(R.compose(layer, { ...settings, threshold: 100 }), base);
assert.deepEqual(
  [...R.compose(layer, { ...settings, box: { x0: 0, x1: 0.5, y0: 0, y1: 1 } })],
  [5, 5, 5, 255, 90, 90, 90, 255],
);
console.log("2,443 timing plans, all five blends, mix, threshold and masking passed");
