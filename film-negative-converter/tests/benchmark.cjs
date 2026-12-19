const E = require("../src/engine.js"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const dir = process.argv[2];
let count = 0,
  improved = 0,
  total = 0,
  raw = 0,
  calibrated = 0;
const error = (a, b) => {
  let sum = 0;
  for (let k = 0; k < a.length; k++) if (k % 4 !== 3) sum += (a[k] - b[k]) ** 2;
  return Math.sqrt(sum / (a.length * 0.75));
};
for (const name of fs
  .readdirSync(dir)
  .filter((n) => n.endsWith(".rgba"))
  .sort()) {
  const src = new Uint8ClampedArray(fs.readFileSync(path.join(dir, name)));
  assert.equal(src.length, 160 * 160 * 4);
  const base = [0.88, 0.45 + 0.025 * (count % 8), 0.24 + 0.012 * (count % 12)],
    dense = [0.105, 0.08, 0.034];
  const film = Uint8ClampedArray.from(src, (v, i) => {
    const c = i % 4;
    if (c === 3) return 255;
    return 255 * ((base[c] + 0.008) * Math.pow((dense[c] + 0.008) / (base[c] + 0.008), v / 255) - 0.008);
  });
  const f = { w: 160, h: 160, src: film },
    g = { crop: [0, 0, 160, 160], turn: 0, flip: false, spots: [] },
    o = E.defaults(),
    auto = E.analyze(f, g.crop, o);
  const naive = error(src, E.render(f, g, { ...o, mode: "simple" }, auto).src);
  const result = error(src, E.render(f, g, o, auto).src);
  const known = error(src, E.render(f, g, { ...o, base, dense }, auto).src);
  raw += naive;
  total += result;
  calibrated += known;
  count++;
  if (result < naive) improved++;
}
console.log({ count, improved, simple: raw / count, auto: total / count, known: calibrated / count });
assert(count && total < raw && calibrated / count < 3);
