const E = require("./engine.js")(),
  assert = require("node:assert/strict");
const blank = (w = 129, h = w) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const src = blank(180, 120);
for (let y = 0; y < 120; y++)
  for (let x = 0; x < 180; x++) {
    const value =
      10 +
      Math.round(
        230 * Math.exp(-((x - 90.3) ** 2 + (y - 60.25) ** 2) / 16) +
          180 * Math.exp(-((x - 24) ** 2 + (y - 88) ** 2) / 9),
      );
    src.data.set([value, value, value, 255], 4 * (y * 180 + x));
  }
const points = E.detect(src);
points.forEach((p, id) => (p.id = id));
assert.equal(points.length, 2);
assert.ok(Math.abs(points[0].x - 90.3) < 0.25 && Math.abs(points[0].v - 60.25) < 0.25);
const s = E.defaults();
assert.equal(E.select(points, s, 120).length, 2);
assert.equal(E.select(points, { ...s, threshold: 210 }, 120).length, 1);
assert.equal(E.select(points, { ...s, limit: 1, disabled: [0] }, 120).length, 0);
const manual = { id: -1, x: 64, v: 64, rgb: [255, 255, 255], width: 4, manual: true };
assert.deepEqual(E.select(points, { ...s, limit: 0, manual: [manual] }, 120), [manual]);
const at = (c, x, y) => c.data[(y * 129 + x) * 4];
let count = 0;
for (const rays of [2, 4, 6, 8, 10, 12, 14, 16])
  for (const angle of [0, 15, 44, 45, 53, 89, 90, 137, 178])
    for (const spectrum of [0, 40, 100])
      for (const thickness of [0.5, 1, 3, 6])
        for (const secondary of [0, 100]) {
          const layer = blank(),
            cfg = { ...s, rays, angle, spectrum, thickness, secondary, length: 160, glow: 0 };
          E.draw(layer, [manual], cfg);
          assert.ok(at(layer, 64, 64) > 100);
          for (let i = 0; i < 129; i += 4)
            for (let j = 0; j < 129; j += 4) {
              assert.ok(Math.abs(at(layer, i, j) - at(layer, 128 - i, 128 - j)) <= 1);
            }
          assert.equal(at(layer, 0, 0), 0);
          count++;
        }
for (const [angle, x, y] of [
  [0, 78, 64],
  [90, 64, 78],
  [45, 73, 73],
]) {
  const layer = blank();
  E.draw(layer, [manual], { ...s, rays: 2, angle, glow: 0, length: 180, thickness: 3 });
  assert.ok(at(layer, x, y) > 20);
  assert.equal(at(layer, 128 - y, x), 0);
}
const none = blank();
E.draw(none, [manual], { ...s, blend: 0 });
assert.ok(none.data.every((v) => v === 0));
const light = blank();
E.draw(light, [manual], { ...s, color: "tint", tint: "#ff2200" });
const base = light.data.slice();
E.finish(light.data, true);
for (let i = 0; i < base.length; i += 4)
  for (let c = 0; c < 3; c++)
    assert.ok(Math.abs((light.data[i + c] * light.data[i + 3]) / 255 - base[i + c]) <= 0.51);
console.log(
  count,
  "ray configurations, centroids, symmetry, intensity, manual selection and transparency passed",
);
