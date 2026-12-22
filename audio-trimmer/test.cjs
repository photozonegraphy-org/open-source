const assert = require("node:assert/strict");
const { analyze, plan, render, sourceAt, example, rate } = require("./engine.js");
const full = (a, t = {}) =>
  plan(a, { start: 0, end: a.length, shorten: true, keep: 240, threshold: -42, minGap: 600, edges: true, ...t });
const sample = analyze(example());
assert.equal(full(sample).cuts.length, 3);
assert.equal(full(sample, { minGap: 500 }).cuts.length, 4);
assert.equal(full(sample, { edges: false }).cuts.length, 2);
assert.equal(full(sample, { shorten: false }).frames, sample.length);
assert.throws(() => analyze([new Float32Array([NaN])]));
assert.throws(() => full(sample, { start: -1 }));
assert.throws(() => full(sample, { end: 0 }));
const a = new Float32Array(rate * 3);
a.fill(0.5, rate, rate * 2);
const b = new Float32Array(a.length);
const silence = full(analyze([b]));
assert(silence.quiet);
assert.equal(silence.frames, b.length);
assert.equal(render([b], silence, { normalize: true }).db, 0);
const stereo = full(analyze([b, a]));
assert.equal(stereo.frames, 1.24 * rate);
assert.equal(sourceAt(stereo, 0), rate * 0.88);
assert.equal(sourceAt(stereo, stereo.frames), rate * 2.12);
const c = a.map((x) => -x);
assert.equal(render([a, c], stereo, { mono: true }).peak, 0);
assert.equal(render([a, b], stereo, { mono: true }).peak, 0.25);
assert.equal(render([a], stereo, { gain: 12 }).clipped, rate);
assert(Math.abs(render([a], stereo, { normalize: true }).peak - 10 ** (-1 / 20)) < 1e-6);
const tones = [Float32Array.of(-1, -0.5, 0, 0.5, 1)];
const all = full(analyze(tones));
for (const bits of [16, 24]) {
  const wav = Buffer.from(render(tones, all, { bits }).buffer);
  const bytes = bits / 8,
    scale = 2 ** (bits - 1);
  assert.equal(wav.length % 2, 0);
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.readUInt32LE(40), 5 * bytes);
  assert.deepEqual(
    Array.from(tones[0], (_, i) => wav.readIntLE(44 + i * bytes, bytes)),
    [-scale, -scale / 2, 0, scale / 2, scale - 1],
  );
  const faded = Buffer.from(render(tones, all, { bits, fadeIn: 1, fadeOut: 1 }).buffer);
  assert.equal(faded.readIntLE(44, bytes), 0);
  assert.equal(faded.readIntLE(44 + 4 * bytes, bytes), 0);
}
let seed = 729;
const rand = (n) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
for (let i = 0; i < 1000; i++) {
  const length = 1 + rand(70000),
    start = rand(length),
    end = start + 1 + rand(length - start);
  const peaks = Float32Array.from({ length: Math.ceil(length / 480) }, () => (rand(7) ? 0 : 0.5));
  const e = full(
    { length, step: 480, peaks },
    { start, end, edges: !!rand(2), minGap: 10 + rand(110), keep: rand(65) },
  );
  assert(e.frames > 0 && e.frames <= end - start);
  let frame = 0,
    prev = start;
  for (const span of e.spans) {
    assert(span.from >= prev && span.to <= end && span.to > span.from);
    assert.equal(span.offset, frame);
    assert.equal(sourceAt(e, frame), span.from);
    frame += span.to - span.from;
    prev = span.to;
  }
  assert.equal(frame, e.frames);
  assert.equal(
    e.cuts.reduce((n, [x, y]) => n + y - x, frame),
    end - start,
  );
}
console.log("Passed PCM levels, stereo, fades, silence, limits, 1,000 seeded edit and playback mappings");
