const assert = require("node:assert/strict");
const { size, validate, csv, filename } = require("./engine.js");
for (let w = 1; w <= 5000; w += 17)
  for (const h of [1, 457, 1200, 6080]) {
    const [x, y] = size(w, h, 1200);
    assert(x >= 1 && y >= 1 && x <= w && y <= h);
    assert.equal(Math.max(x, y), Math.min(1200, Math.max(w, h)));
  }
const a = { id: "a", pick: true, rating: 4, note: "=1" },
  b = { id: "b", pick: false, rating: 0, note: "" };
const read = (photos, limit = 1) =>
  validate(JSON.stringify({ version: "photozone-proofs-v1", photos }), ["b", "a"], limit);
const replies = read([a, b]);
assert.equal(replies.get("a").rating, 4);
assert(csv([{ id: "a", name: "+name.jpg" }], replies).includes('"\'+name.jpg",Yes,4,"\'=1"'));
for (const bad of [
  [],
  [a],
  [b, b],
  [a, { ...b, pick: true }],
  [a, null],
  ...[{ pick: 1 }, { rating: 1.1 }, { rating: 6 }, { note: [] }, { note: "a".repeat(501) }, { id: "c" }].map(
    (x) => [a, { ...b, ...x }],
  ),
])
  assert.throws(() => read(bad));
assert(!filename("../file.jpg", 1).includes("/"));
assert.notEqual(filename("file.jpg", 0), filename("file.jpg", 1));
console.log("Passed dimensions, reply validation, filenames and CSV escaping");
