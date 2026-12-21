const assert = require("node:assert/strict"),
  B = require("./engine.js");
assert.equal(B.keys.length, 100);
assert.equal(new Set(B.keys.map((k) => B.tools[k].title)).size, 100);
for (const group of Object.values(B.groups)) assert.equal(Object.keys(group).length, 10);
for (const k of B.keys) {
  const o = B.create(k, 1280, 720);
  for (const [name, field] of Object.entries(B.tools[k].controls)) {
    if (field.min != null) assert.ok(o[name] >= field.min && o[name] <= field.max);
    if (field.values) assert.ok(field.values.includes(o[name]));
  }
  assert.ok(B.valid(...B.dims(1280, 720, o)), k);
}
for (let i = 1; i <= 1000; i++) {
  const w = i * 3,
    h = i * 2;
  const turn = B.create("rotate", w, h);
  assert.deepEqual(B.dims(w, h, turn), [h, w]);
  assert.deepEqual(B.dims(h, w, turn), [w, h]);
  assert.deepEqual(B.dims(w, h, { id: "mat", ratio: "Square" }), [w, w]);
  assert.deepEqual(B.dims(w, h, { id: "pad", horizontal: 20, vertical: 25 }), [
    w + 2 * Math.round(w * 0.2),
    h + 2 * Math.round(h * 0.25),
  ]);
}
for (const pair of [
  [0, 12],
  [12000, 2],
  [2.5, 12],
  [2401, 10000],
  [5000, 5000],
])
  assert.ok(!B.valid(...pair));
console.log("100 tool definitions and 1,000 dimension cases passed");
