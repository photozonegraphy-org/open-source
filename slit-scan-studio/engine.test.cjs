"use strict";
const assert = require("node:assert/strict"),
  E = require("./engine.js")();
let count = 0;
for (const n of [2, 3, 8, 25, 120, 300])
  for (const axis of ["x", "y"])
    for (const blend of [true, false])
      for (const repeats of [1, 2, 3])
        for (const reverse of [false, true])
          for (const mode of ["fixed", "slice", "sweep", "draw"])
            for (const curve of ["linear", "in", "ease", "out"]) {
              const s = {
                ...E.defaults(n),
                width: 351,
                height: 325,
                axis,
                blend,
                repeats,
                reverse,
                mode,
                curve,
                wave: 28,
                bounce: true,
              };
              const map = E.plan(E.settings(s, n));
              const sums = new Uint16Array(axis === "x" ? 351 : 325);
              for (const group of map.groups)
                for (const ref of group) {
                  assert(ref.p >= 0 && ref.p <= 1);
                  sums[ref.dst] += ref.weight;
                }
              assert(sums.every((v) => v === 255));
              for (const row of map.rows) assert(row.a >= 0 && row.a <= row.b && row.b < n);
              count++;
            }
for (const axis of ["x", "y"]) {
  const s = { ...E.defaults(4), width: 32, height: 32, axis, blend: false, mode: "slice" };
  const out = new Uint8ClampedArray(32 * 32 * 4);
  E.plan(s).groups.forEach((group, j) => {
    const data = new Uint8ClampedArray(group.length * 32 * 4);
    for (let i = 0; i < group.length; i++)
      for (let k = 0; k < 32; k++) {
        const offset = (k * group.length + i) * 4;
        data.set([j, E.index(group[i].p, 32), k, 255], offset);
      }
    E.apply(out, data, group, group.length, s);
  });
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const k = (y * 32 + x) * 4,
        a = axis === "x" ? x : y,
        b = axis === "x" ? y : x;
      assert.deepEqual([...out.slice(k, k + 4)], [Math.floor(a / 8), a, b, 255]);
    }
}
const s = E.defaults(6);
s.width = 96;
s.start = 2;
s.end = 5;
s.reverse = true;
s.blend = false;
const map = E.plan(s);
assert.deepEqual(
  map.rows.filter((_, i) => i % 24 === 0).map((r) => r.a),
  [4, 3, 2, 1],
);
E.draw(s.knots, { x: 1, y: 1 }, { x: 0, y: 0 });
assert(s.knots.every((v, i) => v === i / 64));
assert.throws(() => E.settings({ ...s, width: 8192, height: 8192 }, 6));
assert.throws(() => E.settings({ ...s, knots: [1] }, 6));
assert.throws(() => E.settings({ ...s, end: 7 }, 6));
console.log(
  count,
  "scan combinations, exact row and column sampling, trim, reverse, paths and limits passed",
);
