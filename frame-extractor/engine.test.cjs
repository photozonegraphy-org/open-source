const assert = require("node:assert/strict"),
  R = require("./engine");
const pts = R.timeline([7.375, 7.475, 7, 7.125, 7.875, 8]);
assert.deepEqual(Array.from(pts), [7, 7.125, 7.375, 7.475, 7.875, 8]);
for (let i = 0; i < 1050; i++) {
  const expected = [0, 125, 375, 475, 875, 1000].filter((x) => x <= i).length - 1;
  assert.equal(R.locate(pts, i / 1000), expected);
  assert.equal(R.parse(R.clock(i / 1000)), i / 1000);
}
for (const v of ["", "9:60", "1:2:3:4", "-1", "4.", "abc", "::"]) assert(Number.isNaN(R.parse(v)));
assert.equal(R.parse("1:10:00.800"), 4200.8);
assert.throws(() => R.timeline([]));
assert.throws(() => R.timeline([0, 0]));
assert.throws(() => R.timeline([NaN]));
for (let n = 1; n <= 100; n++)
  for (let i = 0; i < n; i++) {
    const near = R.nearby(n, i);
    assert.equal(new Set(near).size, Math.min(n, 7));
    assert(near.includes(i) && near.every((x) => x >= 0 && x < n));
  }
const test = { width: 3, height: 3, data: new Uint8ClampedArray(36) };
assert.equal(R.detail(test), 0);
test.data[16] = 255;
assert(R.detail(test) > 1000);
assert.equal(R.filename("../clip.mov", 6, 1.125, "jpeg"), "___clip-f000007-00-00-01-125.jpg");
console.log("Timing, filename, sharpness and neighborhood tests passed");
