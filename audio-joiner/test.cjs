const assert = require("node:assert/strict");
const { render, schedule, chapters, limit, rate } = require("./engine.js");
const clip = (key, length, mode = "cut", ms = 100) => ({
  key,
  length,
  name: "Part " + key,
  from: 0,
  to: length,
  gain: 0,
  mode,
  ms,
});
const a = clip(1, rate),
  b = clip(2, rate);
const sources = new Map([
  [1, [new Float32Array(rate).fill(0.5)]],
  [2, [new Float32Array(rate).fill(-0.25), new Float32Array(rate).fill(0.25)]],
]);
function mix(mode, options) {
  return Buffer.from(render([{ ...a, mode }, b], sources, options).buffer);
}
assert.equal(mix("gap").readUInt32LE(40), rate * 2.1 * 4);
assert.equal(mix("gap").readInt16LE(44 + 4 * 50000), 0);
assert.equal(mix("cut").readInt16LE(44 + 4 * 48000), -8192);
assert.equal(mix("cut").readInt16LE(46 + 4 * 48000), 8192);
assert.equal(mix("cut", { mono: true }).readInt16LE(44 + 2 * 48000), 0);
assert.equal(mix("cut", { mono: true, fadeIn: 50 }).readInt16LE(44), 0);
assert.equal(mix("cut", { fadeOut: 50 }).readInt16LE(44 + 4 * 95999), 0);
assert.equal(mix("cut", { bits: 24 }).readIntLE(44 + 6 * 48000, 3), -2097152);
assert.equal(mix("cut", { level: "match" }).readInt16LE(44), Math.round(32767 * 10 ** (-1 / 20)));
assert(Math.abs(render([{ ...a, gain: 12 }], sources).peak - 1) < 1e-12);
assert.equal(
  chapters([
    { ...a, mode: "linear" },
    { ...b, name: "clip\n2" },
  ]),
  "00:00.000\tPart 1\n00:00.900\tclip 2\n",
);
for (const mode of ["linear", "power"]) {
  const data = mix(mode);
  assert.equal(data.length, 44 + 91200 * 4);
  for (const j of [0, 1, 1200, 2400, 4799]) {
    const x = j / 4799;
    const v =
      mode === "linear"
        ? 0.5 * (1 - x) - 0.25 * x
        : 0.5 * Math.cos((x * Math.PI) / 2) - 0.25 * Math.sin((x * Math.PI) / 2);
    assert(Math.abs(data.readInt16LE(44 + (43200 + j) * 4) / 32768 - v) < 0.00005);
  }
}
const odd = Buffer.from(render([{ ...a, to: 3 }], sources, { bits: 24, mono: true }).buffer);
assert.equal(odd.length, 54);
assert.equal(odd.readUInt32LE(40), 9);
assert.throws(() => schedule([]));
assert.throws(() => schedule([{ ...a, from: rate }]));
assert.throws(() => schedule([clip(1, limit), b]));
assert.throws(() => schedule(Array(17).fill(a)));
assert.throws(() => render([a], new Map()));
assert.throws(() => render([a], sources, { bits: 8 }));
let seed = 48;
const rand = (n) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
for (let i = 0; i < 1500; i++) {
  const clips = Array.from({ length: 1 + rand(16) }, (_, j) =>
    clip(j, 1 + rand(rate * 3), ["cut", "gap", "linear", "power"][rand(4)], rand(5001)),
  );
  const { parts, frames } = schedule(clips);
  let at = 0;
  for (const [j, p] of parts.entries()) {
    assert.equal(at, p.start);
    assert.equal(p.end - p.start, clips[j].length);
    assert(!p.gap || !p.overlap);
    if (j >= 2) assert(p.start >= parts[j - 2].end);
    at = p.end + p.gap - p.overlap;
  }
  assert.equal(at, frames);
  assert.equal(parts.at(-1).end, frames);
}
console.log("Passed WAV, channels, chapter times, transitions and 1,500 randomized schedules");
