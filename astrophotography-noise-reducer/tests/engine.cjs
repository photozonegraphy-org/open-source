const A = require("../src/engine.js"),
  fastNet = require("../src/simd.js"),
  codec = require("../src/codec.js")();
const assert = require("node:assert/strict"),
  test = require("node:test");
const w = 223,
  h = 177;
let seed = 5777;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
function image(wide = false) {
  const buff = wide ? new Uint16Array(w * h * 4) : new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < buff.length; i += 4) {
    for (let k = 0; k < 3; k++) buff[i + k] = Math.round((wide ? 257 : 1) * (40 + rand() * 22));
    buff[i + 3] = wide ? 65535 : 255;
  }
  return buff;
}
for (const name of ["classic", "small", "medium", "advanced"]) {
  const weights = name !== "classic" ? require("../models/" + name + ".json") : null;
  const net = weights ? A.compile(weights, name) : null;
  test(name + ": no seams, no alpha changes, mask and strength identity", () => {
    const src = image(true),
      mask = new Uint8Array(w * h).fill(255);
    for (let i = 3; i < src.length; i += 4) src[i] = Math.floor(rand() * 65536);
    const one = A.process(src, w, h, {}, net);
    assert.deepEqual(one, A.process(src, w, h, {}, net, null, 31));
    assert.deepEqual(src, A.process(src, w, h, {}, net, mask));
    assert.deepEqual(src, A.process(src, w, h, { luma: 0, color: 0 }, net));
    for (let i = 3; i < src.length; i += 4) assert.equal(one[i], src[i]);
    if (weights) {
      assert(fastNet(weights, name));
      const ref = A.reference().compile(weights, name);
      const other = A.process(src, w, h, {}, ref);
      let max = 0;
      for (let i = 0; i < one.length; i++) max = Math.max(max, Math.abs(one[i] - other[i]));
      assert(max <= 1, "SIMD maximum deviation " + max);
    }
  });
  test(name + ": star cores and sky noise", () => {
    const src = image();
    const centers = [];
    for (let j = 12; j < h - 10; j += 19)
      for (let k = 13; k < w - 10; k += 19) {
        const p = j * w + k;
        centers.push(p);
        const flux = centers.length % 2 ? 35 : 140;
        for (let dy = -5; dy <= 5; dy++)
          for (let dx = -5; dx <= 5; dx++)
            for (let c = 0; c < 3; c++)
              src[4 * (p + dy * w + dx) + c] += flux * Math.exp(-(dx * dx + dy * dy) / 3);
      }
    const out = A.process(src, w, h, { stars: 100, threshold: 1.75 }, net);
    const error = centers.map((p) => Math.abs(src[p * 4 + 1] - out[p * 4 + 1]));
    assert(error.filter((e) => e <= 2).length >= centers.length * 0.95);
    assert(A.estimate(out, w, h)[0] < A.estimate(src, w, h)[0] * 0.75);
  });
}
test("Hot pixel correction is optional and brush takes precedence", () => {
  const src = image(),
    p = 4 * 1000;
  src[p] = src[p + 1] = src[p + 2] = 255;
  const m = new Uint8Array(w * h);
  m[1000] = 255;
  assert(A.process(src, w, h, { hot: 7 })[p] < 85);
  assert.equal(A.process(src, w, h, { hot: 7 }, null, m)[p], 255);
});
test("True 16-bit PNG round trip including alpha and lower bits", async () => {
  const src = image(true);
  for (let i = 3; i < src.length; i += 4) src[i] = i % 65536;
  const png = await codec.encode(src, w, h);
  const actual = await codec.decode(png);
  assert.deepEqual(actual.src, src);
  const bad = new Uint8Array(await png.arrayBuffer());
  bad[59] ^= 1;
  await assert.rejects(() => codec.decode(new Blob([bad])));
});
test("Unsigned FITS row direction and supported range", async () => {
  const header = [
    "SIMPLE  = T",
    "BITPIX  = 16",
    "NAXIS   = 2",
    "NAXIS1  = 16",
    "NAXIS2  = 16",
    "BZERO   = 32768",
    "END",
  ]
    .map((s) => s.padEnd(80))
    .join("")
    .padEnd(2880);
  const data = Buffer.alloc(2880);
  data.writeInt16BE(-32768, 0);
  data.writeInt16BE(32767, 2);
  const im = await codec.decode(new Blob([header, data]));
  assert.equal(im.src[0], 32768);
  assert.equal(im.src[15 * 16 * 4], 0);
  assert.equal(im.src[15 * 16 * 4 + 4], 65535);
  await assert.rejects(() => codec.decode(new Blob([header.replace("= 16", "= 32"), data])));
  await assert.rejects(() => codec.decode(new Blob([header])));
});

test("low-noise calibration ignores black borders and detects block-correlated grain", () => {
  const n = 128,
    src = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) src[4 * i + 3] = 255;
  assert.deepEqual(A.estimate(src, n, n), [0, 0, 0]);
  for (let y = 32; y < 96; y++)
    for (let x = 32; x < 96; x++) {
      const p = (y * n + x) * 4;
      const v = 44 + ((x >> 1) % 2 ? 3 : -3) + ((y >> 1) % 2 ? 2 : -2);
      src[p] = src[p + 1] = src[p + 2] = v;
    }
  assert(A.estimate(src, n, n)[0] > 0);
  const out = A.process(src, n, n);
  assert(out.some((v, i) => v !== src[i]));
  assert.equal(out[0], 0);
});
