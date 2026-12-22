"use strict";
const assert = require("node:assert/strict");
const R = require("./engine.js");
const sides = ["top", "bottom", "left", "right"];
for (const [i, [name]] of R.looks.entries()) {
  const p = R.preset(i);
  assert.deepEqual(R.validate(p), p, name);
  for (const side of sides)
    for (const layout of ["replace", "extend"]) {
      const config = { ...p, side, layout };
      for (const edge of [0, 256, 480, 1080, 1920, 4096]) {
        const [w, h] = R.dimensions({ width: 1597, height: 2361 }, config, edge, true);
        assert(w > 0 && h > 0 && w % 2 === 0 && h % 2 === 0 && Math.max(w, h) <= 4096);
        if (edge) assert.equal(Math.max(w, h), edge);
      }
      const f = R.boundary(config);
      assert(f > 0 && f < 1);
    }
}
const src = { width: 800, height: 500 };
assert.deepEqual(R.dimensions(src, { ...R.defaults, layout: "extend", extra: 50 }), [800, 750]);
assert.deepEqual(R.dimensions(src, { ...R.defaults, layout: "extend", side: "left", extra: 50 }), [1200, 500]);
const data = Uint8ClampedArray.from({ length: 32 * 20 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i * 37) % 256));
function render(p, t) {
  const out = new Uint8ClampedArray(data.length);
  R.surface(data, out, 32, 40, 20, p, t);
  return out;
}
const mirror = render(R.preset(7), 0);
for (let y = 0; y < 20; y++)
  assert.deepEqual(mirror.slice(y * 128, (y + 1) * 128), data.slice((19 - y) * 128, (20 - y) * 128));
for (let i = 0; i < 5; i++) {
  const p = R.preset(i);
  assert.deepEqual(render(p, 0), render(p, 1));
  assert.notDeepEqual(render(p, 0), render(p, 0.17));
  assert.deepEqual(render({ ...p, reverse: true }, 0.25), render(p, 0.75));
}
for (const k of Object.keys(R.ranges)) assert.throws(() => R.validate({ ...R.defaults, [k]: Infinity }));
for (const value of ["red", "#123", "aabbcc", null])
  assert.throws(() => R.validate({ ...R.defaults, color: value }));
console.log("Presets, 384 output geometries, exact mirror pixels, loop and recipe tests passed.");
