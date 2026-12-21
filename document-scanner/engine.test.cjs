const assert = require("node:assert/strict");
const S = require("./engine.js");
const E = require("../shared/photo-geometry/geometry.js");
function image(w, h, fn) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set([...fn(x, y), 255], 4 * (y * w + x));
  return { width: w, height: h, data: d };
}
const gray = (v) => [v, v, v];
for (const edge of [40, 120, 179, 230]) {
  const src = image(600, 400, (x, y) => gray(x >= 100 && x < 500 && y >= 50 && y < 350 ? 245 : edge));
  const q = S.detect(src);
  assert.ok(q);
  assert.ok(Math.abs(E.area(q) - 120000) < 3200);
}
assert.equal(S.detect(image(250, 320, () => gray(240))), null);
const input = image(400, 300, (x, y) => gray(y % 28 < 2 ? 20 : 145 + x * 0.2));
const fixed = S.clean(structuredClone(input), { ...S.defaults, paper: 100, contrast: 0 });
for (let x = 0; x < 400; x++) {
  assert.ok(fixed.data[4 * (x + 400 * 11)] >= 249);
  assert.ok(fixed.data[4 * x] < 45);
}
const mono = S.clean(structuredClone(input), { ...S.defaults, mode: "ink" });
assert.ok(mono.data.every((v) => v === 0 || v === 255));
const source = image(111, 73, (x, y) => [x, y, 234]);
const natural = { ...S.defaults, paper: 0, contrast: 0 };
assert.deepEqual(S.project(source, S.rect(111, 73), natural, 500, true), source);
assert.throws(() =>
  S.project(
    source,
    [
      [1, 1],
      [2, 1],
      [1, 2],
      [0, 0],
    ],
    natural,
    500,
  ),
);
for (let turn = 0; turn < 4; turn++) {
  const rotated = S.project(source, S.rect(111, 73), { ...natural, turn }, 1000);
  assert.equal(rotated.width, turn % 2 ? 73 : 111);
  assert.equal(rotated.height, turn % 2 ? 111 : 73);
}
for (let i = 1; i <= 1000; i++) {
  const w = ((i * 43) % 4000) + 10,
    h = ((i * 79) % 4000) + 10;
  for (const type of ["auto", "a4", "letter"]) {
    const { pw, ph, box: b } = S.paperSize(w, h, type, i % 25);
    assert.ok(b.width > 0 && b.height > 0);
    assert.ok(b.x >= -1e-6 && b.y >= -1e-6);
    assert.ok(b.x + b.width <= pw + 1e-6 && b.y + b.height <= ph + 1e-6);
    assert.ok(Math.abs(b.width / b.height - w / h) < 1e-6);
  }
}
console.log("Passed detection, illumination, binary, rotation and 3,000 paper layout tests");
