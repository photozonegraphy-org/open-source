const assert = require("node:assert/strict");
const { defaults, looks, validate, params, dimensions, point } = require("./engine.js");
assert.deepEqual(validate(defaults), defaults);
for (const bad of [
  { petals: 0 },
  { x: -1 },
  { twist: 361 },
  { spin: 1.5 },
  { angle: null },
  { duration: "6" },
  { zoom: NaN },
])
  assert.throws(() => validate({ ...defaults, ...bad }));
assert.throws(() => dimensions(4096, "toString"));
assert.throws(() => dimensions(4200, "4:5"));
for (const ratio of ["1:1", "4:5", "9:16", "16:9", "3:2"]) {
  for (const edge of [256, 384, 480, 512, 640, 720, 1080, 1440, 1600, 1920, 2048, 3072, 4096]) {
    const [w, h] = dimensions(edge, ratio);
    assert.equal(Math.max(w, h), edge);
    assert.ok(w % 2 === 0 && h % 2 === 0);
  }
}
const eq = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9));
let count = 0;
for (const [, look] of looks)
  for (let petals = 2; petals <= 32; petals++)
    for (let spin = -4; spin <= 4; spin++) {
      const config = validate({ ...defaults, ...look, petals, spin });
      const p = params(config, 0.25);
      eq(p, params(config, 1.25));
      for (const angle of [0, 0.08, 0.5, 1, 2, 3, 4, 5, 6]) {
        const pos = (a, arg = p) => point(Math.cos(a) * 0.49, Math.sin(a) * 0.49, arg, 1920, 1080, []);
        const sample = pos(angle);
        eq(sample, pos(angle + (2 * Math.PI) / petals));
        assert.ok(sample.every((x) => x >= 0 && x <= 1));
        const start = pos(angle, params(config, 0)),
          end = pos(angle, params(config, 1 - 1e-9));
        assert.ok(end.every((x, i) => Math.abs(x - start[i]) < 1e-6));
        count++;
      }
    }
console.log(count, "symmetry and loop checks passed");
