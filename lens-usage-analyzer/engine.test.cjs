const assert = require("node:assert/strict"),
  L = require("./engine.js");
const tags = {
  Make: { value: ["Canon"] },
  Model: { value: ["Canon Example"] },
  LensModel: { value: ["  XF   16-55mm  "] },
  FocalLength: { value: [350, 10] },
  FocalLengthIn35mmFilm: { value: 53 },
  DateTimeOriginal: { value: ["2024:02:29 00:10:05"] },
  FNumber: { value: [28, 10] },
  ExposureTime: { value: [1, 125] },
  ISOSpeedRatings: { value: 800 },
};
const row = L.read("photo.jpg", tags);
assert.deepEqual(row, {
  name: "photo.jpg",
  camera: "Canon Example",
  lens: "XF 16-55mm",
  focal: 35,
  equiv: 53,
  iso: 800,
  aperture: 2.8,
  shutter: 0.008,
  date: "2024-02-29 00:10:05",
  hour: 0,
  status: "Read",
});
assert.equal(L.read("x", { DateTimeOriginal: { value: ["2023:02:29 03:05:01"] } }).date, "");
assert.equal(L.read("x", { FocalLength: { value: [50, 0] } }).focal, null);
assert.equal(L.read("x", { FocalLengthIn35mmFilm: { value: 0 } }).equiv, null);
assert.equal(L.read("x", {}).status, "No shooting tags");
assert.equal(L.format(0.008, "shutter"), "1/125 s");
assert.equal(L.format(0, "hour"), "00:00");
assert.equal(L.median([3, 1, 4, 2]), 2.5);
assert.equal(L.median([]), null);
assert.equal(L.select([row], { basis: "custom", crop: 1.5 })[0].mm, 52.5);
assert.equal(L.select([row], { basis: "equiv" })[0].mm, 53);
assert.equal(L.select([row], { start: "2024-03-01" }).length, 0);
assert.equal(L.select([row], { start: "2024-02-29", end: "2024-02-29" }).length, 1);
assert.equal(L.select([row], { camera: "other" }).length, 0);
assert.equal(L.summary([row], "hour").total, 1);
assert.equal(L.summary([row, {}], "iso").total, 1);
assert.match(L.csv([{ ...row, name: '=LINK("test").jpg' }], "mm"), /"'=LINK\(""test""\).jpg"/);
const batch = Array.from({ length: 5000 }, (_, i) => ({
  ...row,
  focal: i % 5 === 0 ? null : (i % 250) + 1,
  equiv: null,
}));
const actual = L.select(batch, { basis: "focal" });
assert.equal(L.summary(actual, "mm").total, 4000);
assert.equal(L.summary(L.select(batch, { basis: "equiv" }), "mm").total, 0);
for (let t = 0; t <= 30; t++) {
  for (const { n, value } of L.primes(actual, t)) {
    const expected = actual.filter(
      (r) => r.focal && r.focal * 100 >= value * (100 - t) && r.focal * 100 <= value * (100 + t),
    ).length;
    assert.equal(n, expected);
  }
}
assert.equal(L.near(45, 50, 10), true);
assert.equal(L.near(55, 50, 10), true);
assert.equal(L.near(55.01, 50, 10), false);
assert.equal(L.near(null, 50, 10), false);
console.log(
  "Passed EXIF, missing data, dates, medians, CSV escaping and 527 prime comparisons across 5,000 files",
);
const k = L.kit([{ mm: 35 }, { mm: 40 }, { mm: 38 }, { mm: 85 }, { mm: null }], "35, 40", 10);
assert.equal(k.n, 3);
assert.equal(k.total, 4);
assert.equal(k.outside({ mm: null }), false);
assert.equal(k.outside({ mm: 85 }), true);
assert.equal(L.kit([], "25, hello", 5), null);
const ex = require("../exif-extractor/vendor/exif-reader.js"),
  px = require("../exif-extractor/vendor/piexif.js");
const tiff = Buffer.from(
  px.dump({
    "0th": { 271: "Mock", 272: "Camera" },
    Exif: {
      33434: [1, 125],
      33437: [28, 10],
      34855: 800,
      36867: "2025:11:24 15:12:09",
      37386: [350, 10],
      41989: 53,
      42036: "XF 16-55mm",
    },
  }),
  "binary",
).subarray(6);
assert.equal(L.parse("test.tif", tiff, ex).focal, 35);
