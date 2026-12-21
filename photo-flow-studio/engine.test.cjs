const assert = require("node:assert/strict"),
  F = require("./engine.js");
const stroke = (type, points, radius = 0.22) => ({ type, points, radius });
const valid = {
  version: 1,
  amount: 5,
  reverse: false,
  seconds: 4,
  mode: "wave",
  strokes: [
    stroke("arrow", [
      [0.2, 0.5],
      [0.8, 0.5],
    ]),
  ],
};
assert.deepEqual(F.validateFlowPreset(valid).strokes, valid.strokes);
for (const patch of [
  { version: 0 },
  { mode: "a" },
  { reverse: 0 },
  { amount: 18 },
  { seconds: 9 },
  { strokes: [stroke("unknown", [[0, 0]])] },
  { strokes: [stroke("arrow", [[0, 0]])] },
  { strokes: [stroke("hold", [[0, NaN]])] },
  { strokes: Array(81).fill(valid.strokes[0]) },
])
  assert.throws(() => F.validateFlowPreset({ ...valid, ...patch }));
let n = 0;
for (const [w, h] of [
  [134, 80],
  [80, 134],
  [96, 96],
  [210, 54],
  [54, 210],
]) {
  const input = Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) =>
    i % 4 === 3 ? 255 : (i * 173 + (i >> 5)) % 251,
  );
  const [x, y] = F.dimensions(w, h, 60);
  const arrow = valid.strokes[0],
    hold = stroke("hold", [[0.5, 0.5]], 0.18);
  const base = F.field(x, y, [arrow]),
    held = F.field(x, y, [arrow, hold]),
    release = F.field(x, y, [arrow, hold, { ...hold, type: "release" }]);
  const at = Math.floor(y / 2) * x + Math.floor(x / 2);
  assert.equal(base.mask[at], 0);
  assert.equal(held.mask[at], 1);
  assert.equal(release.mask[at], 0);
  assert.equal(F.prepare(input, w, h, F.field(x, y, [])).count, 0);
  const r = F.prepare(input, w, h, held);
  const mid = ((h / 2) * w + w / 2) * 4;
  for (const mode of ["wave", "swing", "flow"])
    for (const reverse of [false, true])
      for (const amount of [2, 7, 16]) {
        assert.deepEqual(r.frame(0.12, mode, 0, reverse), input);
        const start = r.frame(0, mode, amount, reverse).slice();
        assert.deepEqual(r.frame(1, mode, amount, reverse), start);
        for (const t of [0.07, 0.18, 0.32, 0.72, 0.92]) {
          const out = r.frame(t, mode, amount, reverse);
          assert.notDeepEqual(input, out);
          assert.deepEqual(out.slice(0, w * 4), input.slice(0, w * 4));
          assert.deepEqual(out.slice(mid, mid + 4), input.slice(mid, mid + 4));
          n++;
        }
      }
}
console.log(n + " motion cases plus preset validation, protected pixels and loop boundaries passed");
