const R = require("./engine.js"),
  assert = require("node:assert/strict");
const swatch = (n, t) => ({ ...R.describe(new Uint8ClampedArray(32 * 18 * 4).fill(n)), t });
assert.equal(R.clock(3600.051), "01:00:00.051");
assert.equal(R.clock(59.9999), "00:01:00.000");
let runs = 0;
for (const period of [4, 5, 9, 10, 15, 22])
  for (let reps = 1; reps <= 20; reps++) {
    const frames = Array.from({ length: period * reps }, (_, i) =>
      swatch((Math.floor(i / period) % 2) * 215 + (i % 5), i / 10),
    );
    const length = frames.length / 10;
    const edits = R.choose(R.candidates(frames), length, 60, 0.2);
    assert.equal(edits.length, reps - 1);
    const rows = R.rows([{ t: 0 }, ...edits], length);
    for (const [i, r] of rows.entries()) {
      assert(Math.abs(r.length - period / 10) < 1e-8);
      assert.equal(R.shotIndex(rows, r.mid), i);
      assert.equal(R.shotIndex(rows, r.t), i);
    }
    assert(Math.abs(R.summary(rows).median - period / 10) < 1e-8);
    runs++;
  }
const flash = Array.from({ length: 25 }, (_, i) => swatch(i === 12 ? 255 : 0, i / 10));
assert.equal(R.choose(R.candidates(flash), 2.5, 60, 0.1).length, 0);
const list = R.rows(
  [
    { t: 0, note: " =1,2", star: true },
    { t: 1.05, note: "<Hi> -->" },
  ],
  3,
);
assert.match(R.csv(list), /' =1,2/);
assert.match(R.vtt(list), /&lt;Hi&gt;/);
console.log(runs, "synthetic sequences, isolated flash, timestamps and escaping passed");
