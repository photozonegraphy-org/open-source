const assert = require("node:assert/strict");
const { defaults, header, audit, report, metadata, fit, printInfo } = require("./engine.js");
const row = {
  path: "a.jpg",
  key: "A.JPG",
  type: "jpeg",
  ext: "jpeg",
  hash: "a",
  size: 5000000,
  w: 3000,
  h: 2000,
};
const check = (props = {}, rules = {}) => audit([{ ...row, ...props }], { ...defaults, ...rules })[0];
assert.equal(check().status, "Pass");
for (const [props, issue] of [
  [{ size: 5000001 }, "size"],
  [{ w: 3001 }, "dimensions"],
  [{ w: 500, h: 800 }, "dimensions"],
  [{ ext: "png" }, "format"],
  [{ gps: true }, "metadata"],
  [{ unknown: true }, "metadata"],
  [{ hash: null }, "duplicate"],
]) {
  assert.equal(check(props).issues[0].code, issue);
}
assert.equal(check({ unknown: true }, { gps: false }).status, "Pass");
assert.equal(check({ author: true }, { author: true }).status, "Review");
assert.equal(check({ animated: true }).status, "Blocked");
assert.equal(check({ error: "bad" }).status, "Blocked");
for (const rule of [
  { maxMB: -1 },
  { minEdge: 5000 },
  { maxEdge: NaN },
  { minEdge: 2.1 },
  { paper: true, width: 0 },
  { paper: true, ppi: Infinity },
])
  assert.throws(() => check({}, rule));
const batch = Array.from({ length: 500 }, (_, i) => ({
  ...row,
  key: String(i % 250),
  hash: String(i % 100),
}));
assert.ok(audit(batch, defaults).every((r) => r.issues.map((x) => x.code).join() === "duplicate,name"));
assert.ok(audit(batch, { ...defaults, dupes: false, names: false }).every((r) => r.status === "Pass"));
assert.match(report([check({ path: '=A,"B".jpg' })]), /"'=A,""B""\.jpg"/);
const tags = metadata(
  null,
  { load: () => ({ xmp: { GPSLongitude: 12 }, iptc: { "By-line": "Name" } }) },
  true,
);
assert.deepEqual(tags, { gps: true, author: true, unknown: false });
assert.equal(
  metadata(
    null,
    {
      load() {
        throw Error();
      },
    },
    true,
  ).unknown,
  true,
);
assert.equal(check({ w: 1800, h: 1200 }, { paper: true }).status, "Pass");
assert.equal(check({ w: 1200, h: 1799 }, { paper: true }).issues[0].code, "print");
assert.equal(check({ w: 2000, h: 2000 }, { paper: true }).issues[0].code, "crop");
assert.equal(printInfo(1800, 1200, defaults).ppi, 300);
assert.ok(Math.abs(printInfo(2000, 2000, defaults).crop - 1 / 3) < 1e-10);
for (let i = 1; i <= 3000; i++) {
  const w = ((i * 67) % 7901) + 1,
    h = ((i * 17) % 6901) + 1,
    limit = i % 2500;
  const [x, y] = fit(w, h, limit);
  assert.ok(x <= w && y <= h && x > 0 && y > 0);
  assert.equal(Math.max(x, y), Math.min(limit || Infinity, Math.max(w, h)));
  assert.deepEqual(printInfo(w, h, defaults), printInfo(h, w, { width: 4, height: 6 }));
  const { crop, ppi } = printInfo(w, h, defaults);
  assert.ok(crop >= 0 && crop < 1 && ppi > 0);
}
assert.throws(() => header(Buffer.alloc(0)));
assert.throws(() => header(Buffer.from("not a real picture")));
const jpeg = Buffer.from("ffd8ffe10006ffd90102ffc000080800c8014001ffda000400003322ffd9", "hex");
assert.deepEqual(header(jpeg), { type: "jpeg", w: 320, h: 200, meta: true, broken: false });
assert.equal(header(jpeg.subarray(0, -2)).broken, true);
const png = Buffer.from(
  "89504e470d0a1a0a0000000d494844520000002000000010080600000000000000000000006163544c000000000000000049454e4400000000",
  "hex",
);
assert.equal(header(png).animated, true);
assert.equal(header(png.subarray(0, -2)).broken, true);
console.log(
  "Passed batch, metadata, CSV, malformed file, print and resize checks including 3,000 dimension pairs",
);
