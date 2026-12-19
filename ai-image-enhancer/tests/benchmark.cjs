// Use 160 x 160 RGBA8 center crops as documented in README.
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  E = require("../src/engine.js");
const folder = process.argv[2],
  files = fs
    .readdirSync(folder)
    .filter((f) => f.endsWith(".rgba"))
    .sort();
assert(files.length > 0);
let seed = 1235;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
const noise = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
const fixed = {
  ...E.defaults,
  light: 0,
  shadows: 0,
  highlights: 0,
  contrast: 0,
  vibrance: 0,
  clarity: 0,
  sharp: 0,
};
const compare = {};
function rmse(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (i % 4 !== 3) d += (a[i] - b[i]) ** 2;
  return Math.sqrt(d / (a.length * 0.75));
}
function report(task, truth, a, b) {
  const r = (compare[task] ??= { before: 0, after: 0, wins: 0 }),
    x = rmse(truth, a),
    y = rmse(truth, b);
  r.before += x;
  r.after += y;
  r.wins += Number(y < x);
}
for (const f of files) {
  const src = new Uint8ClampedArray(fs.readFileSync(path.join(folder, f)));
  assert.equal(src.length, 160 * 160 * 4);
  for (const sigma of [10, 20]) {
    const data = src.map((v, i) => (i % 4 === 3 ? 255 : v + sigma * noise()));
    const frame = { w: 160, h: 160, src: data },
      fit = E.estimate(frame);
    report("RGB " + sigma, src, data, E.render(frame, null, fit, fixed, { save: true }).data);
  }
  const frame = { w: 160, h: 160, src },
    fit = E.estimate(frame);
  const low = E.render(frame, null, fit, { ...fixed, output: [80, 80], strength: 0 }, { save: true }).data;
  const small = { w: 80, h: 80, src: low },
    sf = E.estimate(small);
  const up = (o) => E.render(small, null, sf, { ...fixed, output: [160, 160], ...o }, { save: true }).data;
  const base = up({ neural: false, strength: 0 });
  report("2x detail", src, base, up({ repair: 0, chroma: 0 }));
  report("2x restoration", src, base, up({}));
  const dark = { ...frame, src: src.map((v, i) => (i % 4 === 3 ? v : v * 0.55)) };
  report(
    "Dimmed default",
    src,
    dark.src,
    E.render(dark, null, E.estimate(dark), E.defaults, { save: true }).data,
  );
}
for (const [name, r] of Object.entries(compare)) {
  console.log(name, files.length, r.wins, r.before / files.length, r.after / files.length);
}
