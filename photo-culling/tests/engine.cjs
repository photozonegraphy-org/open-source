const E = require("../src/engine.js");
const assert = require("node:assert/strict");
const sample = (fn, w = 96, h = w) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = fn(x, y);
      data.set(typeof a === "number" ? [a, a, a, 255] : a, 4 * (y * w + x));
    }
  return E.analyze({ data, width: w, height: h });
};
const white = sample(() => 255),
  black = sample(() => 0);
assert.equal(white.bright, 1);
assert.equal(black.dark, 1);
assert.equal(white.hist[255], 96 ** 2);
assert.equal(white.detail, 0);
assert.equal(E.similarity(white, black), 0);
assert.throws(() => sample(() => [0, 0, 0, 0]), /opaque/);
assert.throws(() => sample(() => 80, 7), /8 × 8/);
function frame(id, k = id) {
  return {
    ...sample((x, y) => (x % 22 < 11 !== y % 22 < 11 ? 185 : 35)),
    id,
    hash: "hash" + k,
    time: 1000 * (id + 1),
    name: "photo-" + id + ".NEF",
    flag: "open",
    rating: 0,
    label: "",
    note: "",
  };
}
const a = frame(0),
  b = frame(1),
  c = frame(2),
  copy = frame(3, 0),
  d = { ...frame(4), ...white };
assert.equal(E.similarity(a, copy), 1);
assert(E.similarity(a, b) > 0.98);
const rows = [a, b, c, copy, d];
assert.equal(E.group(rows, 1).length, 4);
assert.equal(E.group(rows, 0.875, 1).length, 3);
assert.equal(E.group(rows, 0.875, 5).length, 2);
b.time = 0;
assert.equal(E.group(rows, 0.875, 5).length, 3);
const groups = E.group(rows);
b.flag = "reject";
c.rating = 5;
assert.deepEqual(E.suggest(groups, 2), [c, d]);
a.flag = "pick";
assert.deepEqual(E.suggest(groups, 1), []);
assert.deepEqual(E.suggest(groups, 5), [d, c]);
assert.equal(E.rank({ ...a, useFaces: false, faces: [1], faceDetail: 0 }), E.rank(a));
assert(E.rank({ ...a, faces: [1], faceDetail: 0 }) < E.rank(a));
assert.match(E.xmp(a), /Rating="1"/);
assert.match(E.xmp(b), /Rating="-1"/);
assert.match(E.xmp({ ...c, label: 'A&B"' }), /Label="A&amp;B&quot;"/);
assert.match(E.csv([{ ...a, name: " =42", note: '@cmd,"test"' }]), /['"]' =42"/);
assert.match(E.csv([{ ...a, note: '@cmd,"test"' }]), /"'@cmd,""test"""/);
const review = E.project(rows);
assert.equal(E.restore(rows, review).length, 5);
assert.equal(E.restore([{ ...b, hash: "different" }], review).length, 0);
assert.equal(E.restore([{ ...b, name: "different" }], review).length, 0);
assert.equal(E.restore([b], E.project([b, b])).length, 1);
for (const invalid of [{ rating: 99 }, { flag: "missing" }, { note: [] }, { label: "invalid" }])
  assert.throws(() => E.restore(rows, E.project([{ ...a, ...invalid }])));
const damaged = { ...frame(9), warning: true };
assert.equal(E.group([damaged])[0].best, null);
assert.equal(E.suggest(E.group([damaged]), 1).length, 0);
assert.deepEqual(E.suggest(E.group([damaged, c]), 2), [c]);
// 500 frames in 250 distinct duplicate pairs.
const batch = Array.from({ length: 500 }, (_, id) => ({ ...a, id, hash: "h" + (id % 250), flag: "open" }));
const exact = E.group(batch, 1);
assert.equal(exact.length, 250);
assert.equal(E.suggest(exact, 500).length, 250);
console.log("Analysis, grouping, shortlist, sidecar, CSV, project and 500-frame tests passed");
