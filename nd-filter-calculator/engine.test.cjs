const A = require("node:assert/strict"),
  E = require("./engine.js");
function close(a, b) {
  A.ok(Math.abs(a - b) < 1e-9 * Math.max(1, b), a + " vs " + b);
}
const run = (p) =>
  E.calculate({ base: "1/30", fromN: 8, toN: 8, fromISO: 100, toISO: 100, nd: 10, extra: 0, ev: 0, ...p });
close(run().seconds, 1024 / 30);
close(run({ nd: 6, extra: 4 }).seconds, 1024 / 30);
close(run({ nd: E.stops(3, "density") }).seconds, 1000 / 30);
close(run({ nd: E.stops(1000, "factor") }).seconds, 1000 / 30);
close(run({ toN: 16, toISO: 200, ev: -1 }).seconds, 1024 / 30);
close(E.parse(" 1 / 125 "), 0.008);
for (const s of ["1/0", "-1", "", "1/2/3", "86401", "0", "0x11", "1e-2", "=10"]) A.throws(() => E.parse(s));
for (const p of [
  { fromN: 0 },
  { toN: NaN },
  { toISO: 0 },
  { fromISO: Infinity },
  { nd: 31 },
  { extra: -1 },
  { ev: -12 },
])
  A.throws(() => run(p));
A.equal(E.solve(run(), "1/60").rounded, -1);
A.equal(E.timer(5, 2, 100, 2099).phase, "delay");
A.equal(E.timer(5, 2, 100, 2100).phase, "running");
A.equal(E.timer(5, 2, 100, 7100).phase, "finished");
A.equal(E.timer(5, 2, 100, 49000).left, 0);
close(E.timer(5, 2, 100, 4350).left, 2.75);
A.equal(E.clock(86400), "24:00:00.0");
let count = 0;
for (const base of E.shutters)
  for (const n of [1.4, 2.8, 5.6, 8, 16, 22])
    for (const nd of [0, 1, 2, 3, 6, 8, 10, 12, 15, 20]) {
      const r = run({ base, nd, fromN: n, toISO: 400, extra: 1, ev: 1 });
      const amount = (E.parse(base) * 100) / n ** 2;
      close((r.seconds * 400) / 64 / r.factor, amount * 2);
      close(r.factor, 10 ** r.density);
      close(r.transmission * r.factor, 100);
      if (r.seconds <= 86400 && r.seconds >= 0.00001) {
        const q = E.solve(r, String(r.seconds));
        close(q.required, nd + 1);
        close(q.seconds, r.seconds);
      }
      count++;
    }
console.log(count, "equivalent exposure cases plus timer and validation checks passed");
