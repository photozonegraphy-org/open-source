const assert = require("node:assert/strict"),
  C = require("./engine.js"),
  Papa = require("../business-card-maker/vendor/papaparse.min.js");
const base = {
  ...C.blank("2027-03-07", "America/New_York"),
  title: "Studio",
  repeat: "weekly",
  count: "4",
  alarm: "30",
};
const schedule = (e) => C.schedule([{ ...base, ...e }]);
assert.deepEqual(
  schedule({}).map((e) => new Date(e.a).getUTCHours()),
  [15, 14, 14, 14],
);
assert.throws(() => C.instant("2027-03-14", "02:30", base.zone), /does not exist/);
assert.throws(() => C.instant("2027-11-07", "01:30", base.zone), /twice/);
assert.equal(
  C.instant("2027-11-07", "01:30", base.zone, "later") - C.instant("2027-11-07", "01:30", base.zone, "earlier"),
  3600000,
);
assert.equal(C.instant("2027-01-15", "10:00", "Asia/Kathmandu"), Date.parse("2027-01-15T04:15Z"));
assert.throws(() => C.instant("2027-10-03", "02:15", "Australia/Lord_Howe"), /does not exist/);
assert.equal(
  schedule({ endDate: "2027-03-08", start: "23:50", end: "00:15" })[0].b -
    schedule({ start: "23:50", end: "00:15", endDate: "2027-03-08" })[0].a,
  25 * 60000,
);
assert.deepEqual(
  schedule({ date: "2028-01-31", endDate: "2028-01-31", repeat: "monthly" }).map((e) => e.date),
  ["2028-01-31", "2028-03-31", "2028-05-31", "2028-07-31"],
);
assert.equal(
  schedule({ date: "2028-02-28", endDate: "2028-02-29", allDay: true })[0].b,
  Date.parse("2028-03-01"),
);
for (const change of [
  { zone: "invalid" },
  { url: "javascript:alert(1)" },
  { url: "https://user:secret@example.com" },
  { count: 101 },
  { end: "10:00" },
  { date: "2027-02-29" },
  { title: " " },
  { id: "\nBEGIN:VEVENT" },
  { alarm: "4" },
])
  assert.throws(() => schedule(change));
const pair = [base, { ...base, id: C.id() }];
assert(C.schedule(pair).every((e) => e.conflict));
assert(C.schedule([base, { ...pair[1], busy: "free" }]).every((e) => !e.conflict));
assert.throws(() => C.schedule([base, base]), /Duplicate/);
assert.throws(() => C.schedule(Array.from({ length: 3 }, () => ({ ...base, id: C.id(), count: "100" }))), /250/);
const csv = C.importCsv(
  'title,date,start,end,location\r\n"Coffee, together",2028-01-01,00:00,00:30,"Room 1"',
  Papa,
  "UTC",
);
assert.equal(csv[0].title, "Coffee, together");
assert.equal(csv[0].endDate, "2028-01-01");
for (const input of [
  "title,date\nX,2028-01-01",
  "title,date,start,end\nTest,2027-01-01,11:00,09:00",
  "date,date,title\n1,2,3",
])
  assert.throws(() => C.importCsv(input, Papa, "UTC"));
const examples = [
  {
    ...base,
    title: "A, B; C \\ 📸 বাংলা".repeat(8),
    notes: "Test\r\nBEGIN:VEVENT\nEND:VCALENDAR",
    url: "https://example.org/test?a=3&b=4",
  },
  { ...base, id: C.id(), date: "2028-02-29", endDate: "2028-02-29", allDay: true, repeat: "none" },
];
const ics = C.calendar(examples);
assert(ics.endsWith("END:VCALENDAR\r\n"));
assert(ics.split("\r\n").every((s) => Buffer.byteLength(s) <= 75));
assert.equal(ics.match(/\r\nBEGIN:VEVENT\r\n/g).length, 5);
assert.match(ics, /DTEND;VALUE=DATE:20280301/);
assert.match(ics, /TRIGGER:-PT30M/);
const ids = (s) => s.match(/^UID:.+$/gm);
assert.deepEqual(ids(ics), ids(C.calendar(examples)));
assert.equal(new Set(ids(ics)).size, 5);
let cases = 0;
for (const zone of Intl.supportedValuesOf("timeZone")) {
  for (const date of ["2027-01-05", "2027-07-05"]) {
    const utc = C.instant(date, "13:15", zone);
    assert.equal(C.localStamp(utc, zone), C.day(date) + 795 * 60000);
    cases++;
  }
}
console.log("Calendar, CSV, DST, limits, injection, Unicode and", cases, "time zone round trips passed");
if (process.env.CAL_ICAL) {
  const { pathToFileURL } = require("node:url");
  import(pathToFileURL(process.env.CAL_ICAL))
    .then(({ default: ICAL }) => {
      const events = new ICAL.Component(ICAL.parse(ics)).getAllSubcomponents("vevent");
      assert.equal(events.length, 5);
      for (const [i, item] of events.entries()) {
        const source = C.schedule(examples)[i];
        assert.equal(item.getFirstPropertyValue("summary"), source.title);
        assert.equal(item.getFirstPropertyValue("dtstart").toUnixTime() * 1000, source.a);
        assert.equal(item.getFirstPropertyValue("dtend").toUnixTime() * 1000, source.b);
        assert.equal(item.getAllSubcomponents("valarm").length, 1);
      }
      console.log("Independent ical.js parsing passed");
    })
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
}
