"use strict";
const assert = require("node:assert/strict"),
  E = require("./engine.js")();
const opt = { mode: "smooth", radius: 8, strength: 100, limit: 2, bias: 0 };
const near = (a, b, tol = 1e-6) => assert(Math.abs(a - b) < tol, a + " vs " + b);
const solve = (values, props = {}) =>
  E.solve(
    values.map((ev) => ({ ev })),
    { ...opt, ...props },
  );
for (let i = 0; i < 256; i++) assert.equal(E.lookup(0, 100)[i], i);
for (let step = -50; step <= 50; step++)
  for (const protect of [0, 45, 100]) {
    const lut = E.lookup(step / 10, protect);
    for (let i = 1; i < 256; i++) assert(lut[i] >= lut[i - 1]);
    const data = new Uint8Array([34, 12, 240, 118]);
    E.apply(data, lut);
    assert.deepEqual([...data], [lut[34], lut[12], lut[240], 118]);
  }
const pixels = E.meter({ width: 2, height: 1, data: [30, 30, 30, 255, 180, 180, 180, 255] });
for (const method of ["average", "median", "trim"]) {
  near(E.measure(pixels, [0, 0, 0.5, 1], method).ev, Math.log2(E.linear[30]), 0.01);
  near(E.measure(pixels, [0.5, 0, 1, 1], method).ev, Math.log2(E.linear[180]), 0.01);
}
for (const radius of [3, 8, 30, 90]) {
  for (const n of [3, 8, 33, 100, 300]) {
    const ramp = Array.from({ length: n }, (_, i) => -3 - (2 * i) / n);
    solve(ramp, { radius }).forEach((r) => near(r.delta, 0));
  }
}
let worst = 0;
for (let n = 0; n < 300; n++) {
  const values = Array.from(
    { length: 43 + (n % 31) },
    (_, i) => -3 - i * 0.015 + 0.29 * Math.cos((2 + (n % 5) * 0.15) * i + n) + 0.15 * (i % 2 ? 1 : -1),
  );
  const result = solve(values);
  const energy = (v) => v.slice(2).reduce((sum, x, i) => sum + Math.abs(x - 2 * v[i + 1] + v[i]), 0);
  const ratio = energy(result.map((r) => r.after)) / energy(values);
  assert(ratio < 0.25);
  worst = Math.max(worst, ratio);
}
console.log("300 synthetic sequences, worst residual second-difference ratio", worst);
const list = [
  { ev: -1, key: 0 },
  { ev: -4, ignore: true },
  { ev: -3, key: 1 },
  { ev: -6, cut: true },
  { ev: -7, reference: true },
];
const res = E.solve(list, { ...opt, mode: "lock" });
near(res[1].key, 0.5);
near(res[2].key, 1);
near(res[3].key, 0);
assert(res[1].limited);
near(res[3].after, -7);
near(res[4].delta, 0);
for (const mode of ["smooth", "flat", "lock", "manual"]) {
  assert(
    E.solve(
      list.map((f) => ({ ...f, ignore: true })),
      { ...opt, mode },
    ).every((r) => r.auto === 0),
  );
  assert(solve([-4, -2, -6], { mode, strength: 0 }).every((r) => r.delta === 0));
}
console.log("303 tone curves, 20 ramps, ROI, anchors, scenes, limits and exclusions passed");
