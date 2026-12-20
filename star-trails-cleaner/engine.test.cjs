"use strict";
const assert = require("node:assert/strict"),
  E = require("./engine.js")();
function sky(angle = 29, broken = false, seed = 10, w = 480, h = 360, amplitude = 100) {
  const data = new Uint8ClampedArray(w * h * 4);
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const c = Math.cos((angle * Math.PI) / 180),
    s = Math.sin((angle * Math.PI) / 180);
  const len = Math.min(w, h) * 0.84;
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) - w / 2,
      y = Math.floor(i / w) - h / 2;
    const value = 15 + rng() * 10 + (12 * x) / w + (11 * y) / h;
    data.set([value, value + 9, value + 19, 255], i * 4);
  }
  for (let j = 0; j < 340; j++) {
    const n = Math.floor(rng() * w * h);
    for (let k = 0; k < 3; k++) data[n * 4 + k] += rng() * 190;
  }
  const clean = data.slice();
  for (let i = 0; i < w * h; i++) {
    const x = (i % w) - w / 2,
      y = Math.floor(i / w) - h / 2,
      t = x * c + y * s;
    if (Math.abs(t) > len / 2 || (broken && Math.abs(t) % 20 > 13)) continue;
    const d = x * s - y * c;
    if (Math.abs(d) > 4) continue;
    for (let k = 0; k < 3; k++) data[i * 4 + k] += amplitude * Math.exp(-0.8 * d * d);
  }
  return { width: w, height: h, data, clean, len };
}
const options = { strength: 100, gap: 2, feather: 25, only: true, mode: "blend" };
let n = 0,
  worst = 0;
for (let angle = 0; angle < 180; angle += 3)
  for (const dash of [false, true]) {
    const im = sky(angle, dash, angle + 1);
    const matches = E.detect(im);
    const l = matches.find(
      (l) =>
        Math.abs(
          (l.x2 - l.x1) * Math.sin((angle * Math.PI) / 180) -
            (l.y2 - l.y1) * Math.cos((angle * Math.PI) / 180),
        ) < 5 && E.length(l) > im.len * 0.8,
    );
    assert(l, "Missed " + angle + " / dashed " + dash);
    l.enabled = true;
    const { out, mask } = E.repair(im, [l], [], options);
    let err = 0,
      left = 0;
    for (let j = 0; j < im.data.length; j += 4) {
      if (!mask[j / 4]) assert.equal(out[j], im.data[j]);
      if (im.data[j] - im.clean[j] > 10) {
        err += im.data[j] - im.clean[j];
        left += Math.abs(out[j] - im.clean[j]);
      }
    }
    worst = Math.max(worst, left / err);
    assert(left / err < 0.19, "residual " + left / err + " angle " + angle);
    n++;
  }
console.log(n, "synthetic streaks passed, worst residual", worst);
const im = sky(0),
  line = { x1: 40, y1: 180, x2: 440, y2: 180, width: 9, enabled: true };
const guard = [
  {
    width: 20,
    points: [
      [240, 180],
      [310, 180],
    ],
  },
];
for (const mode of ["blend", "texture", "subtract"]) {
  const { out, mask } = E.repair(im, [line], guard, { ...options, mode });
  for (let x = 240; x <= 310; x++) {
    const k = 180 * im.width + x;
    assert.equal(mask[k], 0);
    assert.equal(out[k * 4], im.data[k * 4]);
  }
  assert.deepEqual(E.repair(im, [line], guard, { ...options, mode }, true).mask, mask);
}
assert.deepEqual(E.repair(im, [{ ...line, enabled: false }], [], options).out, im.data);
for (let j = 0; j < 10; j++) assert.equal(E.detect(sky(21, false, j, 480, 360, 0)).length, 0);
console.log("Protected pixels, disabled repairs, masks and 10 negative controls passed");
