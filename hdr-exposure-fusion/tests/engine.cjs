"use strict";
const E = require("../src/engine.js"),
  assert = require("node:assert/strict");
function frame(w, h, f, wide = false) {
  const src = wide ? new Uint16Array(w * h * 4) : new Uint8ClampedArray(w * h * 4);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const v = f(x, y);
      src[i] = src[i + 1] = src[i + 2] = v;
      src[i + 3] = wide ? 65535 : 255;
    }
  return { w, h, src };
}
const render = (frames, opts = {}, extra = {}) => {
  const o = { ...E.setup(frames.length, frames[0].w, frames[0].h), ...opts };
  return E.fuse(frames, E.transforms(o, frames.map(E.identity)), o, extra);
};
const wide = frame(256, 256, (x, y) => x + y * 256, true);
for (const depth of [1, 3, 5]) {
  const r = render([wide, wide], { depth }, { wide: true });
  assert.deepEqual(r.src, wide.src);
}
const w = 586,
  h = 93;
const shots = [0.42, 1, 2.1].map((g) => frame(w, h, (x, y) => Math.min(255, g * (x * 0.68 + (y % 8)))));
for (const method of ["pyramid", "mean", "weighted", "best"]) {
  const a = render(shots, { method, depth: 5, sharp: 60 });
  const b = render(shots, { method, depth: 5, sharp: 60 }, { bounds: [407, 23, 140, 51] });
  for (let i = 0; i < 51; i++)
    assert.deepEqual(
      a.src.slice((w * (23 + i) + 407) * 4, (w * (23 + i) + 547) * 4),
      b.src.slice(i * 140 * 4, (i + 1) * 140 * 4),
    );
  assert.equal(a.used, w * h);
  if (method === "mean") assert.equal(a.src[100 * 4], Math.round((29 + 68 + 143) / 3));
  if (method === "pyramid") {
    assert(a.counts.every((v) => v > 0));
    assert(a.src[4 * 70] > shots[1].src[4 * 70]);
    assert(a.src[4 * 490] < 240);
  }
}
const moving = [
  frame(144, 98, (x, y) => x * 1.7),
  frame(144, 98, (x, y) => (x > 100 ? x * 1.7 : x < 40 ? 220 : x * 1.7)),
];
const fix = render(moving, { deghost: 100 }, { preview: true });
assert(fix.certainty[16] === 255);
assert.equal(fix.src[16 * 4], moving[0].src[16 * 4]);
const stroke = { id: 1, radius: 0.1, points: [0.12, 0.1, 0.15, 0.11] };
const manual = render(moving, { deghost: 100, strokes: [stroke] });
assert.equal(manual.src[4 * (144 * 10 + 16)], 220);
const disabled = E.setup(3, w, h);
disabled.frames[2].enabled = false;
const excluded = render(shots, { ...disabled, strokes: [{ ...stroke, id: 2 }] });
assert.equal(excluded.counts[2], 0);
const texture = (x, y) =>
  Math.round(30 + (1 + Math.sin(0.11 * x) * Math.cos(0.09 * y)) * 42 + ((x * x * 3 + y * 7) % 43));
const a = frame(370, 262, texture),
  b = frame(370, 262, (x, y) => 1.5 * texture(x - 6, y + 3));
const reg = E.align(E.pyramid(a), E.pyramid(b), "shift");
assert(Math.hypot(reg.x - 6, reg.y + 3) < 0.4, JSON.stringify(reg));
console.log(
  "Full 16-bit ramp, all merge modes, tile/crop agreement, exposure selection, deghost, brush, exclusion and shift passed",
);
