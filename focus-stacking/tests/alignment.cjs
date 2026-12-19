const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  E = require("../src/engine.js");
const dir = process.argv[2];
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".rgba"))
  .sort();
let worst = 0,
  count = 0,
  subpixel = 0;
for (const name of files.slice(0, 60)) {
  const w = 160,
    h = 160,
    src = new Uint8ClampedArray(fs.readFileSync(path.join(dir, name)));
  const f = { w, h, src },
    x = 3.3 * Math.cos(count * 1.4),
    y = 2.6 * Math.sin(count),
    scale = 1 + 0.023 * Math.cos(count),
    angle = 0.017 * Math.sin(count * 2.3);
  const a = scale * Math.cos(angle),
    b = scale * Math.sin(angle),
    u = a / (scale * scale),
    v = -b / (scale * scale);
  const inverse = { a: u, b: v, x: -u * x + v * y, y: -v * x - u * y, gain: 1 };
  const o = E.setup(2, w, h);
  o.sharp = 0;
  const moved = E.fuse([f, f], [inverse, inverse], o);
  const match = E.align(E.pyramid(f), E.pyramid(moved));
  const error = Math.hypot(x - match.x, y - match.y, 80 * (a - match.a), 80 * (b - match.b));
  if (error < 0.5) subpixel++;
  if (error > 0.55 && count < 10) console.log(name, match, error);
  worst = Math.max(worst, error);
  count++;
}
console.log({ count, subpixel, worst });
assert(subpixel > count * 0.9);
