"use strict";
const assert = require("node:assert/strict"),
  E = require("./engine.js")();
const opt = E.defaults();
function photo(width = 81, height = 81) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let k = 0; k < data.length; k += 4) data.set([10, 18, 29, 255], k);
  return { data, width, height };
}
function star(im, x, y, d, r = 1, flux = 190) {
  const { data, width, height } = im;
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const f = flux * Math.exp(-2.77258872 * (((i - x) / d) ** 2 + ((j - y) / d / r) ** 2));
      for (let c = 0; c < 3; c++) data[(j * width + i) * 4 + c] += f;
    }
}
let n = 0,
  maxError = 0;
for (let d = 2; d <= 16; d++)
  for (const offset of [0, 0.2, 0.5, 0.7])
    for (const flux of [35, 90, 160, 210]) {
      const im = photo();
      star(im, 40 + offset, 40 + offset, d, 1, flux);
      const stars = E.detect(im);
      assert.equal(stars.length, 1, JSON.stringify({ d, offset, flux }));
      const p = stars[0];
      assert(Math.abs(p.x - 40 - offset) < 0.38 && Math.abs(p.v - 40 - offset) < 0.38);
      maxError = Math.max(maxError, Math.abs(p.width - d));
      assert(Math.abs(p.width - d) < 0.9);
      const before = im.data.slice();
      E.apply(im, stars, opt);
      for (let k = 0; k < before.length; k++) {
        assert(im.data[k] <= before[k]);
        assert(im.data[k] >= [10, 18, 29, 255][k % 4]);
      }
      if (offset === 0)
        for (let t = 0; t < 25; t++)
          assert.equal(im.data[(40 * 81 + 40 + t) * 4], im.data[((40 + t) * 81 + 40) * 4]);
      n++;
    }
console.log(n, "Gaussian stars passed. Maximum diameter error", maxError);
const im = photo();
star(im, 40, 40, 6);
const p = E.detect(im).map((p, id) => ({ ...p, id }));
assert.equal(E.select(p, { ...opt, disabled: [0] }, 81).length, 0);
assert.equal(E.select(p, { ...opt, bright: 155 }, 81).length, 0);
const before = im.data.slice();
E.apply(im, p, { ...opt, blend: 0 });
assert.deepEqual(im.data, before);
E.apply(im, p, { ...opt, dim: 0, halo: 0, shrink: 0 });
assert.deepEqual(im.data, before);
const test = photo();
star(test, 40, 40, 2, 7);
test.data.set([255, 255, 255, 255], (10 * 81 + 10) * 4);
assert.equal(E.select(E.detect(test), opt, 81).length, 0);
console.log("Protection, peak exclusion, identity, hot pixel and elongated source passed");
const overlap = photo();
star(overlap, 40, 40, 6);
const protectedCore = { x: 43, v: 40, width: 3 };
const original = overlap.data.slice();
E.apply(overlap, p, { ...opt, locked: [protectedCore] });
for (let j = 37; j <= 43; j++)
  for (let i = 40; i <= 46; i++) {
    if ((i - 43) ** 2 + (j - 40) ** 2 <= 9)
      assert.equal(overlap.data[(j * 81 + i) * 4], original[(j * 81 + i) * 4]);
  }
const bands = photo();
star(bands, 40, 40, 6);
const pixels = bands.data.slice();
E.apply(bands, p, opt);
for (let j = 0; j < 81; j += 9) {
  const part = { width: 81, height: 9, data: pixels.subarray(j * 81 * 4, (j + 9) * 81 * 4) };
  E.apply(part, p, opt, "result", 0, j);
}
assert.deepEqual(pixels, bands.data);
console.log("Overlapping protection and band boundaries passed");
