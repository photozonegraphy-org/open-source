"use strict";
const E = require("./engine.js"),
  assert = require("node:assert/strict");
const w = 256,
  h = 256,
  src = new Uint16Array(w * h * 4);
for (let i = 0; i < w * h; i++) src.set([i, 65535 - i, i, 65535], 4 * i);
const frame = { src, w, h },
  o = E.defaults;
assert.deepEqual(E.render(frame, o, { wide: true }).src, src);
let trials = 0;
for (const [W, H] of [
  [1440, 960],
  [401, 957],
  [713, 713],
  [3990, 1231],
])
  for (const k of [-26, -18, 0, 12, 35])
    for (const b of [-12, 0, 8])
      for (const rotate of [-13, 0, 11]) {
        const setup = { ...o, distortion: k, complex: b, rotate, cx: -9, cy: 6, red: 0.56, blue: -0.41 };
        const m = E.model(W, H, setup);
        for (let t = 0; t <= 500; t++) {
          const x = (((t * 241) % 501) / 500) * (W - 1),
            y = (t / 500) * (H - 1);
          const [a, b] = E.forward(m, x, y, m.zoom);
          const [u, v] = E.straighten(m, [a, b], m.zoom);
          assert(Math.hypot(x - u, y - v) < 0.00005);
          for (const [xx, yy] of [
            [x, 0],
            [0, y],
            [x, H - 1],
            [W - 1, y],
          ]) {
            const [U, V] = E.forward(m, xx, yy, m.zoom);
            assert(Math.min(U, V, W - 1 - U, H - 1 - V) >= -1e-6);
          }
        }
        trials++;
      }
for (let k = -24; k <= 32; k += 2) {
  const m = E.model(1536, 1024, { ...o, distortion: k });
  const a = [
    [80, 90],
    [768, 90],
    [1440, 90],
  ].map((p) => E.forward(m, ...p));
  const d = E.solve(1536, 1024, o, [a]);
  assert(Math.abs(k - d.distortion) < 0.02, JSON.stringify(d));
}
assert.throws(() =>
  E.solve(801, 601, o, [
    [
      [30, 300],
      [400, 300],
      [770, 300],
    ],
  ]),
);
assert.equal(
  E.level(801, 601, o, [
    [80, 100],
    [680, 160],
  ]),
  -5.71,
);
assert.throws(() => E.profile({ type: "photozone.lens.v1", settings: { ...o, complex: NaN } }));
const a = E.render(frame, { ...o, distortion: -12, corners: 1.25, blue: 0.8 });
const crop = E.render(
  frame,
  { ...o, distortion: -12, corners: 1.25, blue: 0.8 },
  { width: 72, height: 40, region: [38, 72, 72, 40] },
);
for (let i = 0; i < 40; i++)
  assert.deepEqual(
    crop.src.slice(i * 72 * 4, (i + 1) * 72 * 4),
    a.src.slice(((72 + i) * w + 38) * 4, ((72 + i) * w + 110) * 4),
  );
const g = new Uint8ClampedArray(640 * 480 * 4);
for (let i = 0; i < 640 * 480; i++) {
  const x = i % 640,
    y = (i / 640) | 0,
    c = (Math.floor(x / 33) + Math.floor(y / 22)) % 2 ? 245 : 24;
  g.set([c, c, c, 255], 4 * i);
}
const chart = { w: 640, h: 480, src: g };
const test = E.estimate(E.demo(chart), o);
console.log("CA estimate", test);
assert(
  Math.abs(test.red.value - E.demoProfile.red) < 0.08 &&
    Math.abs(test.blue.value - E.demoProfile.blue) < 0.08,
);
assert.equal(E.estimate(chart, o).red.pass, false);
assert.equal(E.estimate({ w: 100, h: 100, src: new Uint8Array(40000) }, o), null);
const alpha = { w: 16, h: 16, src: new Uint8Array(16 * 16 * 4) };
alpha.src.set([255, 0, 0, 255, 0, 255, 0, 0]);
const pix = E.render(alpha, o, { width: 1, height: 1, region: [0, 0, 2, 1] });
assert.deepEqual(Array.from(pix.src), [255, 0, 0, 128]);
console.log(
  "16-bit ramp, guided fitting, CA, alpha, viewport, profiles and " +
    trials +
    " geometry configurations passed",
);
