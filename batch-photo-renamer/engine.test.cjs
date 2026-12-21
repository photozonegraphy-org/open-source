const assert = require("node:assert/strict");
const { split, stamp, plan, defaults, tokens, csv, metadata } = require("./engine");
function file(path, props = {}) {
  return { ...split(path), path, modified: new Date(2022, 11, 7, 9, 20, 45).getTime(), size: 1, ...props };
}
const run = (files, o = {}, limit) =>
  plan(
    files.map((x) => (typeof x === "string" ? file(x) : x)),
    { ...defaults(), ...o },
    limit,
  );
const names = (...args) => run(...args).rows.map((r) => r.out);
assert.equal(split("file.JPG.exe"), null);
assert.equal(split("file"), null);
assert.equal(split("x.y.JPG").stem, "x.y");
assert.equal(split("x.y.CR3.xmp").stem, "x.y");
assert.equal(split("x.y.CR3.xmp").ext, "CR3.xmp");
assert.equal(stamp("2024:02:29 11:22:44"), "20240229112244");
for (const bad of [
  "2023:02:29 12:00:00",
  "2020:02:10 24:00:00",
  "2020:04:31 23:01:00",
  "0000:00:00 00:00:00",
  "",
  undefined,
])
  assert.equal(stamp(bad), "");
assert.deepEqual(metadata(null, {}), {});
for (const bad of [
  { pad: 0 },
  { start: NaN },
  { pattern: "{bad}" },
  { pattern: "..." },
  { pattern: "{seq" },
  { step: -1 },
  { fallback: "manual", manual: "2025-02-29" },
])
  assert.throws(() => run(["x.jpg"], bad));
const set = [
  "A/Test001.CR3",
  "A/TEST001.CR3.xmp",
  file("A/test001.JPG", { capture: "20251107111532", camera: "Canon R6", lens: "RF 50mm" }),
  "A/test001.AAE",
];
assert.equal(run(set).sets, 1);
assert.equal(run(set, { group: false }).sets, 4);
assert.equal(run([...set, "B/test001.png"]).sets, 2);
assert.equal(run([file("DCIM/001.jpg", { batch: 1 }), file("DCIM/001.CR3", { batch: 2 })]).sets, 2);
assert.ok(run([...set, file("A/Test001.DNG", { capture: "20251107111530" })]).rows.every((r) => r.conflict));
for (const t of tokens)
  assert.ok(run(set, { pattern: "{" + t + "}", author: "Ana" }).rows.every((r) => !r.out.includes("{")));
assert.deepEqual(
  names(set, { pattern: "{date}_{time}_{num}", folders: "camera", extension: "lower" }),
  ["cr3", "cr3.xmp", "jpg", "aae"].map((ext) => "Canon-R6/20251107_111532_001." + ext),
);
assert.deepEqual(names(["t.jpg"], { pattern: "{date}_{time}", fallback: "modified" }), [
  "20221207_092045.jpg",
]);
assert.deepEqual(names(["t.jpg"], { pattern: "{date}_{time}", fallback: "manual", manual: "2024-01-24" }), [
  "20240124_No-time.jpg",
]);
assert.deepEqual(
  names(["x10.jpg", "x2.jpg"], {
    pattern: "{original}-{seq}",
    find: "x",
    replacement: "Y",
    pad: 2,
    step: 3,
    start: 0,
  }),
  ["Y2-00.jpg", "Y10-03.jpg"],
);
assert.equal(
  run(["a.jpg", file("z.jpg", { capture: "20100101000000" })], { order: "time" }).rows[0].item.path,
  "z.jpg",
);
assert.equal(run(["a.jpg", "b.jpg"], { order: "reverse" }).rows[0].item.path, "b.jpg");
assert.deepEqual(names(["one.jpg", "two.jpg"], { pattern: "CON" }), ["_CON.jpg", "_CON-02.jpg"]);
assert.equal(names(["one.jpg"], { pattern: "../x:bad*?name" })[0], "_x_bad_name.jpg");
assert.ok(csv(run(['=abc"def.jpg']).rows).includes('"\'=abc""def.jpg"'));
assert.deepEqual(
  run(["x.jpg", "y.NEF", "y.xmp", "z.jpg"], {}, 2).rows.map((r) => r.part),
  [1, 2, 2, 3],
);
assert.deepEqual(
  run(set, {}, 2).rows.map((r) => r.part),
  [1, 1, 2, 2],
);
const many = Array.from({ length: 2000 }, (_, i) => file("IMG_" + i + ".jpg", { size: 24 * 1024 * 1024 }));
for (const pattern of ["Same", "{date}", "{seq}", "{original}", "🚀".repeat(90) + "{seq}"]) {
  const report = run(many, { pattern });
  assert.equal(report.parts, 200);
  assert.equal(new Set(report.rows.map((r) => r.out.toUpperCase())).size, 2000);
  assert.equal(report.renumbered, ["{seq}", "{original}"].includes(pattern) ? 0 : 1999);
}
console.log("Passed pairing, timestamp, ordering, pattern, cleanup, archive and 5 × 2,000-file tests");
