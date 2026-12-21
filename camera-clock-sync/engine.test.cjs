const A = require("node:assert/strict"),
  E = require("./engine.js");
function fixture(le) {
  const t = Buffer.alloc(164);
  const u16 = (at, n) => t[le ? "writeUInt16LE" : "writeUInt16BE"](n, at);
  const u32 = (at, n) => t[le ? "writeUInt32LE" : "writeUInt32BE"](n, at);
  t.write(le ? "II" : "MM");
  u16(2, 42);
  u32(4, 8);
  u16(8, 2);
  function entry(at, id, kind, count, value) {
    u16(at, id);
    u16(at + 2, kind);
    u32(at + 4, count);
    u32(at + 8, value);
  }
  entry(10, 0x132, 2, 20, 92);
  entry(22, 0x8769, 4, 1, 38);
  u16(38, 4);
  entry(40, 0x9003, 2, 20, 112);
  entry(52, 0x9004, 2, 20, 132);
  entry(64, 0x9291, 2, 4, 0);
  t.write("087", 72);
  entry(76, 0x9011, 2, 7, 152);
  t.write("+06:00", 152);
  t.write("2024:03:01 01:00:00", 92);
  t.write("2024:02:29 23:59:59", 112);
  t.write("2024:03:01 00:00:05", 132);
  return Buffer.concat([
    Buffer.from([255, 216, 255, 225, 0, 172, 69, 120, 105, 102, 0, 0]),
    t,
    Buffer.from([255, 218, 0, 8, 1, 1, 0, 0, 63, 0, 17, 255, 217]),
  ]);
}
for (const little of [true, false]) {
  const bytes = fixture(little);
  const info = E.inspect(bytes);
  A.equal(info.sub, "087");
  A.equal(info.zone, "+06:00");
  for (let delta = -100000; delta <= 100000; delta += 200) {
    const out = E.patch(bytes, delta);
    A.equal(E.inspect(out).time, info.time + delta);
    A.equal(out.length, bytes.length);
    A.deepEqual(Buffer.from(out.subarray(0, 124)), bytes.subarray(0, 124));
    A.deepEqual(Buffer.from(out.subarray(143)), bytes.subarray(143));
    const linked = E.inspect(E.patch(bytes, delta, true));
    for (const k of ["original", "digitized", "modified"])
      A.equal(linked.dates[k].time, info.dates[k].time + delta);
  }
  A.deepEqual(bytes, fixture(little));
  for (const i of [0, 5, 10, 37, 72, 150, 175]) A.throws(() => E.inspect(bytes.subarray(0, i)));
  const bad = fixture(little);
  bad.fill(255, 60, 64);
  A.throws(() => E.inspect(bad));
  const overlap = fixture(little);
  overlap.copy(overlap, 60, 72, 76);
  A.throws(() => E.inspect(overlap));
}
A.throws(() => E.parse("2025:02:29 01:02:03"));
A.equal(E.exif(E.parse("2026:12:31 23:59:59") + 1), "2027:01:01 00:00:00");
const drift = { first: 10000, last: 11000, offset: -6, endOffset: 6, drift: true };
for (const [t, delta] of [
  [9500, -12],
  [10000, -6],
  [10500, 0],
  [11000, 6],
  [12000, 18],
])
  A.equal(E.shift(t, drift), delta);
A.throws(() => E.shift(10000, { ...drift, last: 10000 }));
A.throws(() => E.shift(10000, { ...drift, endOffset: -2000 }));
const a = { time: 1, corrected: 1, name: "../a.jpg", camera: "=1", sub: "09", id: 1, zone: "", output: "ok" };
A.ok(E.order(a, { ...a, sub: "1" }) < 0);
A.ok(!E.filename(a, 0, true).includes("/"));
A.ok(E.csv([a]).includes("'=1"));
console.log("2002 round trips across both TIFF byte orders, drift, validation and file safety checks passed");
