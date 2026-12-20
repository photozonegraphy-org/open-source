"use strict";
const assert = require("node:assert/strict");
const E = require("./engine.js");
function image(w, h, wide = false, slope = false) {
  const src = wide ? new Uint16Array(4 * w * h) : new Uint8ClampedArray(4 * w * h);
  const m = wide ? 257 : 1;
  for (let i = 0; i < w * h; i++) {
    const d = slope ? Math.round(((i % w) * 20) / w + (Math.floor(i / w) * 15) / h) : 0;
    src[4 * i] = (120 + d) * m;
    src[4 * i + 1] = (145 + d) * m;
    src[4 * i + 2] = (190 + d) * m;
    src[4 * i + 3] = 255 * m;
  }
  return { src, w, h };
}
function error(a, b) {
  let sum = 0;
  for (let j = 0; j < a.src.length; j++) sum += Math.abs(a.src[j] - b.src[j]);
  return sum;
}
const matches = (list, x, y, w, h, r) => list.some((p) => E.distance(p, { x, y }, w, h) < r);
const repair = (x, y, r, method = "lift") => ({ ...E.defaults, x, y, r, method, scope: -1 });
let scenarios = 0;
for (const wide of [false, true])
  for (const slope of [false, true]) {
    const w = 216,
      h = 144,
      f = image(w, h, wide, slope);
    assert.equal(E.detect(f).length, 0);
    assert.deepEqual(E.render(f, [], { wide }).src, f.src);
    const list = [];
    for (const rad of [3, 5, 8])
      for (const loss of [0.12, 0.23, 0.42]) {
        const x = 0.28 + rad / 100,
          y = 0.5 + loss / 4;
        const a = E.simulate(f, [[x, y, rad, loss]]);
        const before = a.src.slice(),
          hit = E.detect(a);
        assert(matches(hit, x, y, w, h, 2), "small shadow on a gradient");
        list.push(hit);
        for (const m of E.methods) {
          const s = repair(x, y, (rad * 1.66) / h, m),
            b = E.render(a, [s], { wide });
          if (!slope || m !== "clone")
            assert(error(f, b) < error(f, a), m + " should recover a smooth field");
          assert.deepEqual(a.src, before);
          for (let j = 0; j < b.src.length; j += 4) {
            assert.equal(b.src[j + 3], a.src[j + 3]);
            const d = Math.hypot(((j / 4) % w) + 0.5 - x * w, Math.floor(j / 4 / w) + 0.5 - y * h);
            if (d >= s.r * h)
              for (let channel = 0; channel < 3; channel++)
                assert.equal(b.src[j + channel], a.src[j + channel]);
          }
          const cut = E.render(a, [s], { wide, width: 49, height: 57, region: [47, 44, 49, 57] });
          for (let j = 0; j < 57; j++)
            assert.deepEqual(
              cut.src.subarray(j * 196, j * 196 + 196),
              b.src.subarray(4 * ((j + 44) * w + 47), 4 * ((j + 44) * w + 96)),
            );
          scenarios++;
        }
      }
    assert.equal(E.repeated([list[0]], w, h).length, 0);
    assert(E.repeated([list[0], list[0], list[0]], w, h)[0].hits === 3);
  }
const f = image(160, 120, true, true);
const a = E.simulate(f, [[0.5, 0.5, 8, 0.35]]);
const one = repair(0.5, 0.5, 0.1, "clone");
one.donor = { x: 0.7, y: 0.5 };
one.feather = 0;
const i = 4 * (60 * 160 + 80);
const b = E.render(a, [one], { wide: true });
assert.equal(b.src[i], a.src[i + 4 * 32]);
assert.deepEqual(E.render(a, [{ ...one, strength: 0 }], { wide: true }).src, a.src);
a.src[i + 3] = 0;
assert.equal(E.render(a, [one], { wide: true }).src[i], a.src[i]);
assert.equal(E.render(a, [one], { view: "mask" }).src[i], 0);
const edits = [one, repair(0.52, 0.49, 0.09, "smooth")];
const diff = E.render(a, edits, { view: "changes" }),
  orig = E.render(a, []),
  full = E.render(a, edits);
for (let j = 0; j < diff.src.length; j++)
  if (j % 4 !== 3) assert.equal(diff.src[j], Math.min(255, Math.abs(full.src[j] - orig.src[j]) * 5));
const map = { type: "photozone.dust.1", width: f.w, height: f.h, repairs: [one] };
assert.deepEqual(E.profile(map, f.w, f.h), [one]);
assert.throws(() => E.profile(map, 800, 600));
for (const invalid of [
  { x: -1 },
  { y: "0.9" },
  { r: 0 },
  { r: 0.2 },
  { method: "unknown" },
  { strength: 101 },
  { donor: { x: 2, y: 0.1 } },
  { feather: NaN },
])
  assert.throws(() => E.profile({ ...map, repairs: [{ ...one, ...invalid }] }, f.w, f.h));
const tiled = E.simulate(image(1720, 350, false, true), [
  [640 / 1720, 0.5, 4, 0.3],
  [1281 / 1720, 0.2, 5, 0.35],
]);
const progress = [];
const list = E.detail(tiled, [], (n) => progress.push(n));
assert.equal(progress.at(-1), 1);
for (const [x, y] of [
  [640, 0.5],
  [1281, 0.2],
])
  assert.equal(list.filter((p) => Math.hypot(p.x * 1720 - x, (p.y - y) * 350) < 3).length, 1);
assert.equal(E.visualize(tiled).length, tiled.src.length);
console.log(
  scenarios +
    " repair scenarios passed with crop, alpha, source selection, difference, profile, repeated detection and tile seam checks",
);

const lit = image(160, 120);
const stain = E.simulate(lit, [[0.5, 0.5, 6, 0.38]]);
const bright = 4 * (60 * 160 + 82);
stain.src.set([210, 220, 225, 255], bright);
const recovered = E.render(stain, [repair(0.5, 0.5, 0.1)]);
assert.deepEqual(recovered.src.slice(bright, bright + 4), stain.src.slice(bright, bright + 4));
assert(error(recovered, lit) < error(stain, lit));
console.log("Lift preserves the bright highlight inside the dark repair area");
