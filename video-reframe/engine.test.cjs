const R = require("./engine"),
  assert = require("node:assert/strict");
const keys = R.put(R.put([], 2, { x: 0.8, y: 0.7, z: 3 }), 0, { x: 0.2, y: 0.3, z: 1 });
assert.deepEqual(R.size("9:16", 1920), [1080, 1920]);
assert.deepEqual(R.size("4:5", 1350), [1080, 1350]);
assert.deepEqual(R.size("16:9", 480), [480, 270]);
assert.throws(() => R.trim(0, 3, 2));
assert.throws(() => R.trim(1, 1, 2));
assert.equal(R.put(keys, 1.99999, { x: 0.5, y: 0.3, z: 1 }).length, 2);
assert.equal(R.pose(keys, null, 1, "linear").x, 0.5);
assert.equal(R.pose(keys, null, 1.9, "hold").x, 0.2);
assert.equal(R.pose(keys, null, 2, "hold").x, 0.8);
let count = 0;
for (const [w, h] of [
  [320, 240],
  [960, 540],
  [1080, 1920],
  [3840, 2160],
  [1920, 800],
]) {
  for (const ratio of ["4:5", "9:16", "16:9", "1:1", "3:2", "2.39:1"]) {
    const [ow, oh] = R.size(ratio, 1920);
    for (const mode of ["hold", "linear", "smooth"]) {
      for (let i = -10; i <= 210; i++) {
        const p = R.pose(keys, null, i / 100, mode);
        const r = R.crop(w, h, ow / oh, p);
        assert(r.x >= 0 && r.y >= 0 && r.x + r.width < w + 1e-8 && r.y + r.height < h + 1e-8);
        assert(Math.abs(r.width / r.height - ow / oh) < 1e-8);
        count++;
      }
    }
  }
}
console.log(count, "crop geometry and interpolation checks passed");
