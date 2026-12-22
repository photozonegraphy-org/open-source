const F = require("./engine"),
  S = require("../subtitle-studio/engine"),
  assert = require("node:assert/strict");
const data = new Float32Array(16000 * 60);
assert.deepEqual(F.regions(data, 0, 60000, -62), []);
data.fill(0.025, 16000, 32000);
data.fill(-0.2, 16000 * 6, 16000 * 7);
const spans = F.regions(data, 0, 60000, -52);
assert.equal(spans.length, 2);
assert(spans[0].start >= 700 && spans[0].start < 1000 && spans[0].end > 2000);
assert.equal(F.regions(data, 2400, 5000, -52).length, 0);
assert.equal(F.regions(data, 5000, 7100, -52)[0].start, spans[1].start);
assert(Math.max(...F.clip(data, spans[0], true)) > 0.3);
assert.equal(F.wav(data).byteLength, data.length * 2 + 44);
assert.equal(new DataView(F.wav(data)).getUint32(24, true), 16000);
data.fill(0.4);
for (let i = 0; i < 140; i++) {
  const from = i * 37,
    to = 60000 - i * 67;
  const chunks = F.regions(data, from, to, -52);
  assert.equal(chunks[0].start, from);
  assert.equal(chunks.at(-1).end, to);
  chunks.forEach((x, j) => {
    if (j) assert.equal(chunks[j - 1].end, x.start);
    assert(x.end > x.start && x.end - x.start <= 25000);
  });
}
const seg = F.segments(
  {
    chunks: [
      { text: " Hello   world ", timestamp: [0, 1.1] },
      { text: "Again", timestamp: [1, null] },
    ],
  },
  { start: 100, end: 3000 },
);
assert.deepEqual(seg, [
  { start: 100, end: 1200, text: "Hello world" },
  { start: 1200, end: 3000, text: "Again" },
]);
for (const fmt of ["vtt", "srt"]) assert.deepEqual(S.parse(S.serialize(seg, fmt)), seg);
assert.equal(F.segments({ text: "[Music]" }, { start: 100, end: 200 }).length, 0);
assert.throws(() => F.validate([seg[1], seg[0]], 3000));
assert.throws(() => F.validate(seg, 2600));
assert.throws(() => F.split(seg[0], 1300));
assert.equal(F.split(seg[0], 500)[1].text, "world");
assert(F.flags({ ...seg[0], text: "one one one one" }).includes("Repeated"));
console.log("Segmentation, normalization, silence, timing, subtitle and editing checks passed.");
