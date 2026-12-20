const A = require("node:assert/strict"),
  E = require("./engine.js");
function close(a, b) {
  A.ok(Math.abs(a - b) < 1e-8 * Math.max(1, b), a + " vs " + b);
}
const ff = E.sensor(36, 24);
close(ff.coc, 0.03);
close(E.factor("ft"), 304.8);
const x = E.optics(50, 8, ff, 3000);
close(x.hyper, 10466.666666666666);
close(x.near, 7500000 / (2500 + 708));
close(x.far, 7500000 / (2500 - 708));
close(x.width, 2124);
close(E.optics(50, 8, ff, Infinity).near, 2500 / 0.24);
A.throws(() => E.optics(100, 1.4, ff, 100));
A.throws(() => E.sensor(0, 10));
A.throws(() => E.solve(50, ff, 1000, 500));
A.deepEqual(
  E.settings({
    FNumber: { value: [28, 10] },
    FocalLength: { value: [50, 1] },
    SubjectDistance: { value: [3, 1] },
  }),
  { n: 2.8, f: 50, s: 3000 },
);
A.equal(E.settings({ SubjectDistance: { value: [4294967295, 1] } }).s, null);
let cases = 0;
for (const [, w, h] of E.formats) {
  const sensor = E.sensor(w, h);
  for (const f of [8, 14, 24, 35, 50, 85, 135, 200, 400, 600]) {
    for (const n of [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22]) {
      const hyper = E.optics(f, n, sensor, "hyper");
      A.equal(hyper.far, Infinity);
      close(hyper.near, hyper.s / 2);
      for (const focus of [f * 2, f * 20, f * 100, 10000, Infinity]) {
        const r = E.optics(f, n, sensor, focus);
        // Independently project each subject to its image plane using the thin-lens equation.
        function diameter(d) {
          const plane = (s) => 1 / (1 / f - 1 / s);
          return (f / n) * Math.abs(1 - plane(focus) / plane(d));
        }
        close(diameter(r.near), sensor.coc);
        if (r.far !== Infinity) close(diameter(r.far), sensor.coc);
        else A.ok(diameter(Infinity) <= sensor.coc + 1e-9);
        close(E.blur(r, 2000), diameter(2000));
        A.ok(r.near <= focus && r.far >= focus);
        cases++;
      }
    }
    for (const a of [1000, 3000, 10000, 30000])
      for (const b of [a * 1.05, a * 2, Infinity]) {
        const q = E.solve(f, sensor, a, b);
        if (q.stop) {
          const r = E.optics(f, q.stop, sensor, q.s);
          A.ok(r.near <= a + 1e-6 && r.far >= b - 1e-6);
        }
        cases++;
      }
  }
}
console.log(cases, "optics cases plus input validation passed");
