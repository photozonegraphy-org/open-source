const E = require("./engine.js")(),
  assert = require("node:assert/strict");
const eq = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " vs " + b);
let n = 0;
for (const mode of Object.keys(E.limits))
  for (const yaw of [-179, -120, -60, 0, 45, 90, 179])
    for (const pitch of [-85, -45, 0, 30, 80])
      for (const roll of [-90, -20, 0, 45, 180])
        for (const f of [0, 0.3, 0.65, 1]) {
          const [a, b] = E.limits[mode],
            s = E.validate({ ...E.defaults(), mode, yaw, pitch, roll, fov: a + f * (b - a) }),
            uv = [];
          const fn = E.camera(s, 301, 301, 0);
          fn(150.5, 150.5, uv);
          eq(uv[0], 0.5 + yaw / 360);
          eq(uv[1], 0.5 - pitch / 180);
          for (let i = 0; i < 20; i++)
            if (fn((301 * i) / 20, (301 * ((i * 7) % 20)) / 20, uv))
              assert.ok(uv.every((v) => v >= 0 && v <= 1));
          n++;
        }
const s = { ...E.defaults(), mode: "cube", fov: 90 };
for (const [i, lon, lat] of [
  [0, 0, 0],
  [1, 90, 0],
  [2, 180, 0],
  [3, -90, 0],
  [4, 0, 90],
  [5, 0, -90],
]) {
  const u = [];
  E.camera(s, 300, 200)((i % 3) * 100 + 50, Math.floor(i / 3) * 100 + 50, u);
  eq(u[1], 0.5 - lat / 180);
  if (!lat) eq(Math.abs(u[0] - 0.5), Math.abs(lon / 360));
}
for (let face = 0; face < 4; face++)
  for (let i = 0; i < 100; i++) {
    const a = [],
      b = [];
    E.camera(s, 100, 100, face)(100, i, a);
    E.camera(s, 100, 100, (face + 1) % 4)(0, i, b);
    eq(a[0], b[0]);
    eq(a[1], b[1]);
  }
const src = { width: 128, height: 64, data: new Uint8ClampedArray(128 * 64 * 4) };
for (let i = 0; i < 128 * 64; i++) src.data.set([(i % 128) * 2, i >> 7, 80, 255], 4 * i);
for (const yaw of [-180, 180, 0, 90, -90]) {
  const pixel = new Uint8ClampedArray(4);
  E.renderer(src, { ...E.defaults(), yaw }, 1, 1)(pixel, 0, 1);
  assert.deepEqual([...pixel], [Math.abs(yaw) === 180 ? 127 : 127 + (yaw * 128) / 180, 32, 80, 255]);
}
for (const mode of ["planet", "fisheye", "cylinder", "perspective"]) {
  const uv = [];
  E.camera({ ...s, mode }, 100, 100)(100, 50, uv);
  eq(uv[0], 0.625);
}
assert.throws(() => E.validate({ ...s, edge: 8000 }));
assert.throws(() => E.validate({ ...s, width: 8192, height: 8192 }));
assert.throws(() => E.validate({ ...s, pitch: NaN }));
console.log(n, "camera configurations, cube continuity, wrapping, color and validation passed");
const cap = { ...src, data: src.data.slice() };
cap.data.fill(0, 128 * 4 * 52);
const fixed = new Uint8ClampedArray(4);
E.renderer(cap, { ...E.defaults(), pitch: -90, ground: 21 }, 1, 1)(fixed, 0, 1);
assert.deepEqual([...fixed], [127, 49, 80, 255]);
console.log("Pole fill passed");
