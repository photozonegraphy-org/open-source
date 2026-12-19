const E = require("../src/engine.js"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const dir = process.argv[2];
let count = 0,
  improved = 0,
  before = 0,
  after = 0;
const files = fs
  .readdirSync(dir)
  .filter((n) => n.endsWith(".rgba"))
  .sort();
function rmse(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) if (i % 4 !== 3) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum / (a.length * 0.75));
}
for (const name of files) {
  const src = new Uint8ClampedArray(fs.readFileSync(path.join(dir, name)));
  assert.equal(src.length, 160 * 160 * 4);
  const frames = E.demo({ src, w: 160, h: 160 }),
    o = E.setup(3, 160, 160);
  const merged = E.fuse(frames, frames.map(E.identity), o);
  const b = Math.min(...frames.map((f) => rmse(f.src, src))),
    a = rmse(merged.src, src);
  if (a < b) improved++;
  count++;
  before += b;
  after += a;
}
console.log({ count, improved, before: before / count, after: after / count });
assert(count && after < before);
