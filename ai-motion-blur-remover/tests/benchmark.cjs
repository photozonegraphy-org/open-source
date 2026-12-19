const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  E = require("../src/engine.js"),
  dir = process.argv[2];
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".rgba"))
  .sort();
const source = (f) => ({ w: 160, h: 160, src: new Uint8ClampedArray(fs.readFileSync(path.join(dir, f))) });
function error(a, b) {
  let delta = 0;
  for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 3; c++) delta += (a[i + c] - b[i + c]) ** 2;
  return Math.sqrt(delta / (160 * 160 * 3));
}
for (const mode of ["clean", "jpeg"]) {
  let results = {
      mode,
      total: 0,
      estimated: 0,
      improved: 0,
      worse: 0,
      unchanged: 0,
      before: 0,
      after: 0,
      weak: 0,
      falsePositive: 0,
    },
    examples = [];
  for (let i = 0; i < files.length; i++) {
    const file = files[i],
      a = source(file),
      b = source("motion/" + mode + "-" + file),
      fit = E.estimate(b);
    const out = E.render(b, null, fit, E.defaults, { save: true }).data;
    const before = error(a.src, b.src),
      after = error(a.src, out);
    const { length, angle, score } = fit.motion,
      d = Math.abs(angle - ((i * 37) % 180)),
      l = [4, 6, 8, 11, 15, 20, 27][i % 7];
    if (Math.min(d, 180 - d) <= 6 && Math.abs(length - l) <= 1.5) results.estimated++;
    if (score <= 0.105) results.weak++;
    if (mode === "clean" && E.estimate(a).motion.score > 0.105) results.falsePositive++;
    results.before += before;
    results.after += after;
    results.total++;
    assert(Number.isFinite(after));
    if (after < before) results.improved++;
    else if (after > before) {
      results.worse++;
      if (examples.length < 4)
        examples.push([i, l, angle, length, +score.toFixed(3), +before.toFixed(2), +after.toFixed(2)]);
    } else results.unchanged++;
  }
  if (mode !== "clean") delete results.falsePositive;
  results.before /= results.total;
  results.after /= results.total;
  console.log(results, examples);
  assert(results.total > 0 && results.after < results.before);
}
