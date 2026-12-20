const E = require("./engine.js"),
  assert = require("node:assert/strict");
const cfg = { avoid: true, noise: 0, detail: 70, variety: 50, pins: {}, seed: 1234 };
function color(r, g, b) {
  return [r, g, b, 0, 0, 0, 0];
}
const red = color(255, 0, 0),
  blue = color(0, 0, 255);
assert.deepEqual([...E.signatures(Array(4).fill([255, 0, 0, 255]).flat(), 1, 1)], red);
assert.deepEqual([...E.plan(2, 1, [...red, ...blue], [...blue, ...red], cfg).ids], [1, 0]);
const dark = [100, 100, 100, 100, 100, -100, -100],
  light = [100, 100, 100, -100, -100, 100, 100];
assert.equal(E.plan(1, 1, dark, [...light, ...dark], cfg).ids[0], 1);
assert.throws(() => E.plan(1, 1, red, [], cfg));
for (let i = 1; i <= 300; i++) {
  const w = 100 + i * 5,
    h = 100 + ((i * 4) % 800);
  const [a, b] = E.size(w, h, 8192);
  assert.ok(a * b <= 16000000 && Math.max(a, b) <= 8192);
  const cells = (i % 157) + 4,
    [n, m] = E.grid(w, h, cells);
  assert.equal(Math.max(n, m), cells);
  const targets = new Float32Array(n * m * 7),
    tiles = new Float32Array((6 + (i % 6)) * 7);
  const opts = { ...cfg, noise: 65, seed: i };
  const { ids, uses } = E.plan(n, m, targets, tiles, opts);
  assert.equal(
    uses.reduce((p, x) => p + x, 0),
    n * m,
  );
  assert.deepEqual(E.plan(n, m, targets, tiles, opts).ids, ids);
  for (let j = 0; j < ids.length; j++) {
    if (j % n) assert.notEqual(ids[j], ids[j - 1]);
    if (j >= n) assert.notEqual(ids[j], ids[j - n]);
    if (j >= n && j % n) assert.notEqual(ids[j], ids[j - n - 1]);
    if (j >= n && j % n < n - 1) assert.notEqual(ids[j], ids[j - n + 1]);
  }
  assert.equal(E.plan(n, m, targets, tiles, { ...opts, pins: { 0: 4 } }).ids[0], 4);
}
console.log("300 deterministic grids, spacing, pinning, colors, local contrast and size checks passed");
