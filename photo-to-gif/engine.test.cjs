const assert = require("node:assert/strict"),
  B = require("./engine.js");
let cases = 0;
for (const n of [1, 2, 3, 5, 25, 60])
  for (const order of ["forward", "reverse", "bounce"])
    for (const effect of ["cut", "fade", "wipe", "slide"])
      for (const loop of [true, false])
        for (const steps of [1, 4, 8])
          for (const delay of [40, 50, 80, 100, 130, 160, 360, 750, 1330, 3000]) {
            const list = Array.from({ length: n }, (_, i) => ({ ms: i % 3 === 1 ? 1250 : 0 }));
            const seq = B.timeline(list, { order, effect, loop, steps, delay });
            const ids = Array.from(list.keys());
            if (order === "reverse") ids.reverse();
            if (order === "bounce") ids.push(...ids.slice(1, -1).reverse(), ...(!loop && n > 1 ? [0] : []));
            const starts = seq.steps.filter((f) => !f.t);
            assert.deepEqual(
              starts.map((f) => f.a),
              ids,
            );
            assert.equal(
              seq.duration,
              ids.reduce((r, i) => r + (list[i].ms || delay), 0),
            );
            let k = -1,
              end = 0;
            for (const f of seq.steps) {
              if (f.t === 0) k++;
              assert.equal(f.start, end);
              assert.equal(f.a, ids[k]);
              assert.equal(f.b, ids[k + 1] ?? (loop ? ids[0] : ids[k]));
              assert(f.delay % 10 === 0 && f.delay >= 40 && f.t >= 0 && f.t < 1);
              assert.equal(B.at(seq, f.start), f);
              assert.equal(B.at(seq, f.start + f.delay - 1), f);
              end += f.delay;
            }
            assert.equal(end, seq.duration);
            assert.equal(B.at(seq, seq.duration), seq.steps[0]);
            cases++;
          }
for (let i = 1; i < 301; i++)
  for (const fit of [true, false])
    for (const turn of [0, 1, 2, 3]) {
      const p = { w: i * 5, h: 1700 - i, fit, turn, zoom: 2, x: 0.8, y: 0.2 };
      const r = B.box(B.move(p, 920, 540, i * 42, -i), 920, 540);
      assert(fit ? r.w <= 920.000001 && r.h <= 540.000001 : r.w >= 919.99999 && r.h >= 539.99999);
      assert(Math.abs(r.w / r.h - (turn % 2 ? p.h / p.w : p.w / p.h)) < 1e-6);
    }
assert.deepEqual(B.reorder([1, 2, 3], 0, 2), [2, 3, 1]);
assert(B.sizeOK(1600, 1000));
assert(!B.sizeOK(1600, 1001));
assert(!B.sizeOK(320, 63));
assert.equal(B.stem("../a b"), "a-b");
console.log(cases, "timelines and 2400 framing cases passed");
