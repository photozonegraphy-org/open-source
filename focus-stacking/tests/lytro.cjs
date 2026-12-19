const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  E = require("../src/engine.js");
const dir = process.argv[2];
let count = 0,
  frames = 0,
  wins = 0,
  mutual = 0,
  low = 0;
function focus(f) {
  const a = E.pyramid(f).at(-1).v;
  let s = 0;
  for (let j = 10; j < 510; j++)
    for (let i = 10; i < 510; i++) {
      const k = j * 520 + i;
      s += Math.abs(4 * a[k] - a[k + 1] - a[k - 1] - a[k + 520] - a[k - 520]);
    }
  return s / 250000;
}
for (let i = 1; i <= 20; i++) {
  const p = "lytro-" + String(i).padStart(2, "0") + "-";
  const paths = ["A", "B", "C"].map((k) => path.join(dir, p + k + ".rgba")).filter((f) => fs.existsSync(f));
  if (!paths.length) continue;
  assert(paths.length >= 2);
  const list = paths.map((f) => ({ w: 520, h: 520, src: new Uint8ClampedArray(fs.readFileSync(f)) }));
  const o = E.setup(list.length, 520, 520),
    a = E.pyramid(list[o.ref]);
  const ts = list.map((f, i) => (i === o.ref ? E.identity() : E.align(a, E.pyramid(f))));
  if (ts.some((t) => t.quality < 0.6)) low++;
  const result = E.fuse(list, E.transforms(o, ts), o);
  assert.equal(result.src.length, 520 * 520 * 4);
  assert(result.used > 260000);
  if (result.counts.filter((x) => x > 2600).length >= 2) mutual++;
  const base = Math.max(...list.map(focus)),
    merged = focus(result);
  if (merged > base) wins++;
  count++;
  frames += list.length;
}
console.log({ count, frames, wins, mutual, low });
assert(count > 0);
