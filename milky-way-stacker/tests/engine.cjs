const E = require("../src/engine.js"),
  codec = require("../src/codec.js")(),
  assert = require("node:assert/strict");
let seed = 712345,
  n = 0;
const rnd = () => {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
};
const field = () => Array.from({ length: 65 }, () => ({ x: 20 + rnd() * 760, y: 20 + rnd() * 450 }));
for (let i = 0; i < 180; i++) {
  const a = field(),
    angle = (rnd() - 0.5) * 0.44,
    s = Math.sin(angle),
    c = Math.cos(angle),
    dx = (rnd() - 0.5) * 110,
    dy = (rnd() - 0.5) * 100;
  const b = a
    .slice(5)
    .map((p) => ({
      x: p.x * c - p.y * s + dx + rnd() * 0.4 - 0.2,
      y: p.x * s + p.y * c + dy + rnd() * 0.4 - 0.2,
    }))
    .concat(field().slice(0, 9));
  const r = E.align(a, b, 800, 500, { affine: i % 2 });
  assert(r.t, "missed " + i);
  assert(Math.abs(r.angle - (angle * 180) / Math.PI) < 0.03);
  assert(r.n >= 60 && r.rms < 0.4);
  n++;
}
for (let i = 0; i < 60; i++) {
  assert(!E.align(field(), field(), 800, 500).t, "false positive " + i);
  n++;
}
assert(!E.align([], [], 800, 500).t);
const w = 64,
  h = 52,
  m = w * h,
  plane = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ],
  mask = new Uint8Array(m).fill(255);
const rgb = (v) => new Uint16Array(m * 3).fill(v);
for (let i = 0; i < 40; i++) {
  const bias = 20 + i,
    dark = bias + 80,
    light = 4200 + 10 * i;
  const a = E.calibrate(rgb(light + dark), rgb(dark), rgb(bias), null);
  assert.equal(a[31], light);
  const flat = new Float32Array(3 * m);
  for (let j = 0; j < m * 3; j++) {
    flat[j] = bias + (j % 2 ? 300 : 100);
    a[j] = bias + light * (j % 2 ? 1.5 : 0.5);
  }
  E.normalizeFlat(flat, rgb(bias));
  E.calibrate(a, null, rgb(bias), flat);
  assert(a.every((v) => v === light));
  n++;
}
assert.throws(() => E.normalizeFlat(new Float32Array(100), null));
const frames = [1000, 990, 1010, 1020, 40000].map((v) => ({ t: E.identity, data: rgb(v) }));
for (const [method, expected] of [
  ["mean", 8804],
  ["median", 1010],
  ["clip", 1005],
]) {
  const r = E.stack(frames, w, h, mask, { method });
  assert(r.out.every((v) => v === expected));
  assert.equal(r.totalRejected, method === "clip" ? m : 0);
}
// Draft pixels must agree exactly with the corresponding full-resolution
// samples, including partial rows and masked ground.
for (const stride of [2, 3, 5, 7]) {
  const options = { method: "clip", ground: "mean" };
  const cut = mask.slice();
  cut.fill(0, Math.floor(m * 0.66));
  const full = E.stack(frames, w, h, cut, options);
  const iter = E.stackRows(frames, w, h, cut, options, stride);
  let step;
  do {
    step = iter.next();
  } while (!step.done);
  const draft = step.value;
  assert.equal(draft.coverage.length, Math.ceil(w / stride) * Math.ceil(h / stride));
  for (let y = 0, k = 0; y < h; y += stride)
    for (let x = 0; x < w; x += stride, k++) {
      const i = y * w + x;
      assert.equal(draft.coverage[k], full.coverage[i]);
      assert.equal(draft.rejected[k], full.rejected[i]);
      for (let j = 0; j < 3; j++) assert.equal(draft.out[k * 3 + j], full.out[i * 3 + j]);
    }
}
const shifted = [
  { data: rgb(4000), t: E.identity },
  { data: rgb(6000), t: [1, 0, 1, 0, 1, 0] },
];
mask.fill(0, m / 2);
const edge = E.stack(shifted, w, h, mask);
assert.equal(edge.out[0], 5000);
assert.equal(edge.out[(w - 1) * 3], 4000);
assert.equal(edge.coverage[0], 2);
assert.equal(edge.coverage[w - 1], 1);
assert.equal(edge.out.at(-1), 4000);
assert.equal(E.stack(shifted, w, h, mask, { ground: "mean" }).out.at(-1), 5000);
mask.fill(255);
const gradient = Uint16Array.from({ length: m * 3 }, (_, j) => 5000 + (Math.floor(j / 3) % w) * 100);
const corrected = E.tone(gradient, w, h, mask, E.gradient(gradient, w, h, mask), { pollution: 100 }, true);
assert(Math.abs(corrected[0] - corrected[(w - 1) * 4]) < 500);
assert(
  E.tone(gradient, w, h, mask, plane, {}, true).every((v, i) =>
    i % 4 === 3 ? v === 65535 : v === gradient[Math.floor(i / 4) * 3 + (i % 4)],
  ),
);
for (let k = 0; k < 36; k++) {
  const t = 12000 + k * 330,
    data = Array.from({ length: 9 }, () => ({
      data: Uint16Array.from({ length: 3 * m }, () => t + rnd() * 2400 - 1200),
      t: E.identity,
    }));
  for (let i = 0; i < 3 * w; i++) data[2].data[i] = 63000;
  const result = E.stack(data, w, h, mask, { method: "clip", floor: 550 });
  let error = 0;
  for (const v of result.out) error += (v - t) ** 2;
  assert(Math.sqrt(error / (m * 3)) < 330);
  assert(result.rejected.slice(0, w).every((v) => v > 0));
  n++;
}
assert.deepEqual(E.find(rgb(0), w, h, mask), []);
const hot = rgb(100);
hot.fill(65000, 3102, 3105);
assert.deepEqual(E.find(hot, w, h, mask), []);
async function testCodec() {
  for (let k = 0; k < 12; k++) {
    const pix = Uint16Array.from({ length: 4 * m }, () => Math.floor(rnd() * 65536));
    const file = await codec.encode(pix, w, h),
      r = await codec.decode(file);
    assert.deepEqual(r.src, pix);
    n++;
  }
  const data = new Uint8Array(2880 + m * 2);
  const meta = [
    "SIMPLE  = T",
    "BITPIX  = 16",
    "NAXIS   = 2",
    "NAXIS1  = " + w,
    "NAXIS2  = " + h,
    "BZERO   = 32768",
    "END",
  ];
  meta.forEach((v, i) => data.set(Buffer.from(v.padEnd(80)), 80 * i));
  const d = new DataView(data.buffer);
  d.setInt16(2880, -32768);
  d.setInt16(2880 + 2 * (m - w), 32767);
  const decoded = await codec.decode(new Blob([data]));
  assert.equal(decoded.src[0], 65535);
  assert.equal(decoded.src[(m - w) * 4], 0);
  await assert.rejects(codec.decode(new Blob([data.slice(0, 3000)])));
  await assert.rejects(codec.decode(new Blob([new Uint8Array(32)])));
  console.log(
    n,
    "parameterized cases plus edge, mask, noise, calibration, gradient, FITS and PNG checks passed",
  );
}
testCodec().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
