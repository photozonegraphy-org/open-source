const assert = require("node:assert/strict");
const { index, parse, proof, match, csv, split } = require("./engine.js");
const item = (path, batch = 1, hash = null) => {
  const name = path.split("/").pop();
  return { batch, path, file: { name, size: 3 }, hash, dir: path.slice(0, -name.length), ...split(name) };
};
const run = (files, picks, opts = {}, choices = new Map(), limit) =>
  match(index(files.map((x) => (typeof x === "string" ? item(x) : x))), parse(picks), opts, choices, limit);
assert.equal(split("bad.jpg.exe"), null);
assert.equal(split("IMG.cr3.xmp").stem, "IMG");
assert.equal(split("a.b.JPG").stem, "a.b");
assert.equal(split("IMG.cr3.xmp").extension, "cr3.xmp");
assert.deepEqual(
  parse('one.jpg, "two,three.jpg";four\tfive\r\nsix').map((x) => x.name),
  ["one.jpg", "two,three.jpg", "four", "five", "six"],
);
assert.deepEqual(
  parse('Filename\tSelected\tStars\tFeedback\r\nA.jpg\tYes\t4\t"Excellent\nlight"\r\nB.jpg\tNo\t1\tno'),
  [{ name: "A.jpg", rating: "4", note: "Excellent\nlight" }],
);
assert.throws(() => parse("Filename,Selected\nA,maybe"));
assert.throws(() => parse('"Oops'));
assert.throws(() => proof('{"version":"photozone-proofs-v1","photos":[{}]}'));
const files = [
  "DCIM/IMG_0042.CR3",
  "DCIM/IMG_0042.JPG",
  "DCIM/IMG_0042.CR3.xmp",
  "DCIM/IMG_0042.xmp",
  "DCIM/DSC_0042.NEF",
  "DCIM/IMG_9999.xmp",
];
assert.equal(run(files, "42").sets, 0);
assert.equal(run(files, "42", { numbers: true }).results[0].status, "Choose");
assert.equal(run(files, "IMG_9999").sets, 0);
assert.equal(run(files, "img_0042.webp").results[0].files.length, 4);
assert.equal(run(files, "IMG_0042", { kind: "raw" }).results[0].files.length, 3);
assert.equal(run(files, "IMG_0042", { kind: "image", side: false }).results[0].files.length, 1);
assert.equal(run(files, "Proof-IMG_0042-edit.jpg", { prefix: "proof-", suffix: "-EDIT" }).sets, 1);
assert.deepEqual(
  run(files, "IMG_0042\nimg_0042.jpg\nIMG_0043").results.map((x) => x.status),
  ["Ready", "Repeat", "Missing"],
);
const dup = [item("C/001.ARW", 1), item("C/001.ARW", 2)];
const choices = run(dup, "001").results[0];
assert.equal(choices.status, "Choose");
assert.equal(run(dup, "001", {}, new Map([[0, choices.groups[1].id]])).results[0].files[0].item.batch, 2);
assert.equal(run(dup, "001", {}, new Map([[0, "stale"]])).sets, 0);
const h = "a".repeat(64);
const list = proof(
  JSON.stringify({ version: "photozone-proofs-v1", photos: [{ id: h, pick: true, rating: 3, note: "ok" }] }),
);
assert.equal(match(index(dup), list).results[0].status, "Unverified");
const pairs = index([item("proofs/X.jpg", 1, h), item("raw/X.CR2")]);
assert.equal(match(pairs, list, { kind: "raw" }).results[0].reason, "Proof → stem");
assert.equal(match(pairs, list, { kind: "image" }).results[0].reason, "Fingerprint");
assert.match(csv(run(["=test.jpg"], "=test").results), /"'=test"/);
const set = run(["A.jpg", "B.CR2", "B.xmp", "C.cr2"], "A,B,C", {}, new Map(), 6);
assert.deepEqual(
  set.archives.map((a) => a.bytes),
  [3, 6, 3],
);
assert.deepEqual(
  run(files, "IMG_0042", {}, new Map(), 6).archives.map((a) => a.bytes),
  [6, 6],
);
const large = index(Array.from({ length: 10000 }, (_, i) => item("Card/IMG_" + i + ".NEF")));
const requests = Array.from({ length: 1000 }, (_, i) => ({ name: "img_" + i * 10 + ".jpg" }));
const picks = match(large, requests);
assert.equal(picks.sets, 1000);
assert.equal(new Set(picks.archives[0].files.map((f) => f.path)).size, 1000);
assert.throws(() => match(large, [...requests, requests[0]]));
console.log(
  "Passed parsing, selection, conflicts, ZIP planning, proof identity and 1,000 picks against 10,000 files",
);
