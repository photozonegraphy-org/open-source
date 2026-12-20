"use strict";
const M = require("./engine.js"),
  assert = require("node:assert/strict");
const ny = "America/New_York",
  uk = "Europe/London",
  dhaka = "Asia/Dhaka";
const minute = (s) => Date.parse(s + "Z") / 60000;
const gap = M.parse("2026-03-08", "02:30");
assert.deepEqual(M.candidates(gap, ny), []);
const repeat = M.parse("2026-11-01", "01:30");
assert.deepEqual(M.candidates(repeat, ny), [minute("2026-11-01T05:30"), minute("2026-11-01T06:30")]);
for (const [t, z, hours] of [
  ["2026-03-08T13:00", ny, 23],
  ["2026-11-01T12:00", ny, 25],
  ["2026-03-29T14:00", uk, 23],
  ["2026-10-25T12:00", uk, 25],
  ["2026-04-05T00:00", "Australia/Lord_Howe", 24.5],
  ["2026-10-04T00:00", "Australia/Lord_Howe", 23.5],
]) {
  const [from, to] = M.bounds(minute(t), z);
  assert.equal(to - from, hours * 60);
  const rule = { zone: z, start: 100, end: 170, days: 127 };
  const table = M.schedule(rule, from, to - from);
  for (let k = 0; k < to - from; k++)
    assert.equal(M.outside(table, from + k, 1), +!M.working(M.wall(from + k, z), rule));
}
const monday = minute("2027-01-11T00:00");
const overnight = { zone: "UTC", start: 1320, end: 360, days: 2 };
for (const [t, ok] of [
  [1319, false],
  [1320, true],
  [1440, true],
  [1799, true],
  [1800, false],
  [1440 + 1320, false],
])
  assert.equal(M.working(monday + t, overnight), ok);
const full = { zone: "UTC", start: 0, end: 0, days: 127 };
const table = M.schedule(full, monday, 8 * 1440);
assert.equal(M.outside(table, monday, 480), 0);
const work = [uk, ny].map((zone) => M.schedule({ zone, days: 62, start: 540, end: 1020 }, monday, 8 * 1440));
const results = M.suggest(work, monday, 60);
assert.equal(results[0].t, monday + 14 * 60);
assert.equal(results[0].conflicts, 0);
assert.equal(M.outside(work[0], monday + 990, 60), 30);
const east = M.schedule({ zone: dhaka, start: 540, end: 1020, days: 62 }, monday, 8 * 1440);
assert.ok(M.suggest([...work, east], monday, 60).every((r) => r.conflicts > 0));
assert.equal(M.iso(M.wall(monday, "Asia/Kathmandu")), "2027-01-11T05:45");
assert.equal(M.iso(M.wall(monday, "Pacific/Kiritimati")), "2027-01-11T14:00");
assert.equal(M.iso(M.wall(monday, "Pacific/Pago_Pago")), "2027-01-10T13:00");
assert.throws(() => M.parse("2026-02-29", "15:00"));
assert.throws(() => M.validate({ t: monday, rules: [{ ...full, days: 0 }], duration: 30 }));
assert.throws(() => M.validate({ t: monday, rules: [full, full], duration: 30 }));
const data = M.calendar({
  t: monday,
  duration: 45,
  title: "Call, A; B",
  location: "Team\\Room",
  notes: "জরুরি 🙂".repeat(30) + "\r\nEND:VEVENT",
  uid: "test",
  stamp: monday,
});
assert.ok(data.endsWith("END:VCALENDAR\r\n"));
assert.ok(data.includes("SUMMARY:Call\\, A\\; B\r\n"));
assert.ok(data.includes("DTEND:20270111T004500Z"));
assert.equal(data.split("\r\nEND:VEVENT").length, 2);
for (const line of data.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75);
assert.ok(data.replaceAll("\r\n ", "").includes("জরুরি 🙂".repeat(30)));
let runs = 0;
for (const z of Intl.supportedValuesOf("timeZone")) {
  for (const t of [minute("2028-02-29T04:17"), minute("2027-07-03T16:28"), minute("2027-12-31T23:54")]) {
    const local = M.wall(t, z);
    assert.ok(M.candidates(local, z).includes(t), z);
    const [start, end] = M.bounds(t, z);
    assert.ok(start <= t && t < end, z);
    runs++;
  }
}
console.log(
  runs,
  "time zone round trips, gaps, folds, half-hour DST, overnight work, full-duration overlap and calendar tests passed",
);
