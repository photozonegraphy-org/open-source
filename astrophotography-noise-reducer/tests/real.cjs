// Invariants on unmodified real samples. No clean reference is assumed.
const A = require("../src/engine.js");
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const seen = new Set();
let runs = 0;
const kernels = [
  null,
  ...["small", "medium", "advanced"].map((k) => A.compile(require("../models/" + k + ".json"), k)),
];
for (const list of ["sources", "holdout", "observatories"]) {
  for (const id of fs
    .readFileSync(path.resolve(__dirname, "../training/", list + ".txt"), "utf8")
    .trim()
    .split(/\s+/)) {
    const raw = fs.readFileSync(path.join(process.argv[2], id + ".rgba"));
    const hash = crypto.createHash("sha256").update(raw).digest("hex");
    assert(!seen.has(hash));
    seen.add(hash);
    const src = new Uint8ClampedArray(raw);
    assert.equal(src.length, 160 * 160 * 4);
    for (const net of kernels) {
      const output = A.process(src, 160, 160, {}, net);
      assert.equal(output.length, src.length);
      assert.deepEqual(src, new Uint8ClampedArray(raw));
      assert(A.estimate(output, 160, 160).every(Number.isFinite));
      for (let i = 3; i < output.length; i += 4) assert.equal(output[i], src[i]);
      runs++;
    }
  }
}
console.log(runs, "unmodified crop runs passed across", seen.size, "unique samples");
