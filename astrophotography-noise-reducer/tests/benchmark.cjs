// Usage: node tests/benchmark.cjs <directory of 160x160 RGBA reference crops>
const A = require("../src/engine.js"),
  fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const ids = fs
  .readFileSync(
    path.join(
      __dirname,
      process.argv[3] === "eso"
        ? "../training/observatories.txt"
        : process.argv[3] === "holdout"
          ? "../training/holdout.txt"
          : "../training/sources.txt",
    ),
    "utf8",
  )
  .trim()
  .split(/\s+/);
const nets = { classic: null };
for (const n of ["small", "medium", "advanced"]) nets[n] = A.compile(require("../models/" + n + ".json"), n);
let seed = process.argv[3] === "eso" ? 2113 : process.argv[3] === "holdout" ? 843 : 232;
function rnd() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return (seed + 0.5) / 4294967296;
}
const gaussian = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.2831853 * rnd());
function mse(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) if (i % 4 !== 3) sum += (a[i] - b[i]) ** 2;
  return sum / (a.length * 0.75);
}
const summary = {};
for (const id of ids) {
  const ref = new Uint8ClampedArray(fs.readFileSync(path.join(process.argv[2], id + ".rgba")));
  assert.equal(ref.length, 160 * 160 * 4);
  for (const kind of ["gray", "rgb", "shot"]) {
    const input = ref.slice();
    for (let i = 0; i < ref.length; i += 4) {
      const d = gaussian() * 6;
      for (let k = 0; k < 3; k++)
        input[i + k] +=
          kind === "gray" ? d : gaussian() * (kind === "rgb" ? 12 : Math.sqrt(9 + ref[i + k] * 0.6));
    }
    const before = mse(input, ref);
    for (const [name, net] of Object.entries(nets)) {
      const output = A.process(input, 160, 160, {}, net);
      const change = 10 * Math.log10(before / mse(output, ref));
      assert(Number.isFinite(change));
      const key = name + "-" + kind;
      (summary[key] ??= []).push(change);
    }
  }
}
for (const [group, a] of Object.entries(summary)) {
  a.sort((x, y) => x - y);
  console.log(
    group,
    a.filter((x) => x > 0).length + "/" + a.length,
    "median dB",
    a[a.length >> 1].toFixed(3),
    "min",
    a[0].toFixed(3),
  );
}
