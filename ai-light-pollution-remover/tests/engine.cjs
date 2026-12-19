const assert = require("node:assert/strict"),
  E = require("../src/engine.js"),
  codec = require("../src/codec.js")();
let seed = 127491;
function rng() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}
const w = 106,
  h = 83;
const gray = new Uint16Array(w * h * 4);
for (let i = 0; i < w * h; i++) gray.set([22065, 22065, 22065, 65535], i * 4);
const frame = { w, h, src: gray };
const opts = E.defaults;
const mask = { w, h, sky: Uint8Array.from({ length: w * h }, (_, i) => (i < w * h * 0.75 ? 255 : 0)) };
const fit = E.estimate(frame, mask, opts);
const res = E.render(frame, mask, fit, opts, { save: true, wide: true }).data;
assert(res[0] === res[1] && res[1] === res[2]);
assert(res[0] < gray[0]);
assert.deepEqual(gray.slice(-w * 4), res.slice(-w * 4));
const empty = { w, h, sky: new Uint8Array(w * h) };
const weak = E.estimate(frame, empty, opts);
assert(weak.weak);
assert.deepEqual(E.render(frame, empty, weak, opts, { save: true, wide: true }).data, gray);
const reduced = E.render(
  frame,
  null,
  fit,
  { ...opts, crop: [5, 10, 80, 60], output: [51, 30] },
  { save: true, wide: true },
);
assert.equal(reduced.data.length, 51 * 30 * 4);
assert.throws(() => E.render(frame, null, fit, { ...opts, output: [8000, 5000] }));
assert.throws(() => E.render(frame, null, fit, { ...opts, crop: [80, 40, 50, 70] }));
const transparent = gray.slice();
for (let i = 0; i < (w * h) / 2; i++) transparent.set([65535, 0, 0, 0], 4 * i);
const alpha = E.render(
  { ...frame, src: transparent },
  null,
  fit,
  { ...opts, strength: 0, output: [1, 1] },
  { save: true, wide: true },
).data;
assert.equal(alpha[0], 22065);
assert(Math.abs(alpha[3] - 32768) <= 1);
for (let trial = 0; trial < 320; trial++) {
  const src = Uint16Array.from({ length: w * h * 4 }, (_, i) =>
    i % 4 === 3 ? 65535 : Math.floor(65536 * rng()),
  );
  const input = { w, h, src },
    method = ["ai", "quad", "plane", "local"][trial % 4];
  const o = {
    ...opts,
    mode: method,
    density: 8 + (trial % 12),
    uniform: trial % 101,
    smooth: trial % 100,
    protect: trial % 100,
    star: trial % 101,
  };
  const model = E.estimate(input, null, o);
  for (const a of model.field) assert(a.every(Number.isFinite));
  const x = trial % 12,
    y = trial % 21,
    c = w - x - 1,
    d = h - y - 1;
  const out = E.render(
    input,
    null,
    model,
    { ...o, strength: 0, crop: [x, y, c, d] },
    { save: true, wide: true },
  );
  for (let j = 0; j < d; j++) {
    assert.deepEqual(
      out.data.subarray(j * c * 4, (j + 1) * c * 4),
      src.subarray(((j + y) * w + x) * 4, ((j + y) * w + x + c) * 4),
    );
  }
  const output = [1 + Math.floor(rng() * 127), 1 + Math.floor(rng() * 120)];
  const edited = {
    ...o,
    ev: trial / 100 - 1,
    contrast: (trial % 100) - 40,
    stretch: trial % 30,
    crop: [x, y, c, d],
    output,
  };
  const preview = E.render(input, null, model, edited),
    save = E.render(input, null, model, edited, { save: true });
  assert.deepEqual(preview.data, save.data);
  assert.equal(save.data.length, output[0] * output[1] * 4);
  assert(save.data.every((v, i) => i % 4 !== 3 || v === 255));
}
async function test() {
  const bytes = await codec.encode(gray, w, h);
  assert.deepEqual((await codec.decode(bytes)).src, gray);
  await assert.rejects(codec.decode(bytes.slice(0, 48)));
  const data = new Uint8Array(2880 + w * h * 2);
  [
    "SIMPLE  = T",
    "BITPIX  = 16",
    "NAXIS   = 2",
    "NAXIS1  = " + w,
    "NAXIS2  = " + h,
    "BZERO   = 32768",
    "END",
  ].forEach((v, i) => data.set(Buffer.from(v.padEnd(80)), 80 * i));
  const d = new DataView(data.buffer);
  d.setInt16(2880, -32768);
  d.setInt16(2880 + 2 * (w * h - w), 32767);
  const decoded = await codec.decode(new Blob([data]));
  assert.equal(decoded.src[0], 65535);
  assert.equal(decoded.src[(h - 1) * w * 4], 0);
  await assert.rejects(codec.decode(new Blob([data.slice(0, 3000)])));
  console.log(
    "320 randomized renders plus mask, monochrome, identity, alpha, size limits, FITS and PNG passed",
  );
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
