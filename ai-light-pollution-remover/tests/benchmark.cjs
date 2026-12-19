const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  E = require("../src/engine.js");
const root = process.argv[2];
const files = fs
  .readdirSync(root)
  .filter((n) => n.endsWith(".rgba"))
  .sort();
assert.equal(files.length, 200);
const w = 160,
  h = 160;
let regressions = [];
for (const kind of ["warm", "cool", "dome", "original"]) {
  const stats = { hubble: [], eso: [] };
  for (const file of files) {
    const source = fs.readFileSync(path.join(root, file));
    assert.equal(source.length, w * h * 4);
    const src = new Uint8ClampedArray(source.length);
    for (let i = 0; i < w * h; i++) {
      const x = (i % w) / w,
        y = Math.floor(i / w) / h;
      const power =
        kind === "warm"
          ? 18 + 70 * y
          : kind === "cool"
            ? 10 + 68 * x
            : kind === "dome"
              ? 9 + 100 * Math.exp(-((x - 0.35) ** 2 + (1 - y) ** 2) * 3.8)
              : 0;
      const color = kind === "cool" ? [0.78, 0.92, 1] : [1, 0.69, 0.38];
      for (let j = 0; j < 3; j++) src[4 * i + j] = source[4 * i + j] + power * color[j];
      src[4 * i + 3] = 255;
    }
    const frame = { src, w, h },
      opt = E.defaults,
      fit = E.estimate(frame, null, opt),
      res = E.render(frame, null, fit, opt);
    let before = 0,
      after = 0;
    for (let i = 0; i < src.length; i++)
      if (i % 4 !== 3) {
        before += (src[i] - source[i]) ** 2;
        after += (res.data[i] - source[i]) ** 2;
      }
    stats[file.startsWith("eso-") ? "eso" : "hubble"].push({
      before: Math.sqrt(before / (3 * w * h)),
      after: Math.sqrt(after / (3 * w * h)),
      file,
    });
  }
  for (const [set, rows] of Object.entries(stats)) {
    const mean = (key) => (rows.reduce((s, r) => s + r[key], 0) / rows.length).toFixed(2);
    if (kind !== "original")
      regressions.push(
        ...rows
          .filter((row) => row.after >= row.before)
          .map((r) => [kind, r.file, +r.before.toFixed(2), +r.after.toFixed(2)]),
      );
    const wins = rows.filter((r) => r.after < r.before).length;
    console.log(
      kind,
      set,
      wins,
      rows.length,
      mean("before"),
      mean("after"),
      "worst",
      rows.sort((a, b) => b.after - b.before - (a.after - a.before))[0].file,
    );
  }
}
console.log("Regressions", JSON.stringify(regressions));
assert(regressions.length < 30);
