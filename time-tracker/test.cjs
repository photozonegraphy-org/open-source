const T = require("./engine.js"),
  I = require("../invoice-maker/engine.js"),
  assert = require("node:assert/strict");
const date = "2024-02-29";
const row = {
  date,
  client: "A",
  project: "B",
  task: "C",
  rate: "65.45",
  seconds: 9000,
  billable: true,
  billed: false,
};
const log = { type: "photozone-timesheet", version: 1, currency: "USD", rows: [row], timer: null };
assert.deepEqual(T.validate(log), log);
assert.equal(T.week("2024-03-03"), "2024-02-26");
assert.equal(T.week("2024-03-04"), "2024-03-04");
assert.equal(T.span("23:00", "02:00", 30), 9000);
assert.equal(T.span("09:00", "17:00", 60), 25200);
assert.equal(T.elapsed({ since: 1000, ms: 240 }, 4200), 3440);
assert.equal(T.elapsed({ since: null, ms: 240 }, 9000), 240);
assert.throws(() => T.elapsed({ since: 1000, ms: 0 }, 5));
assert.throws(() => T.span("09:00", "09:30", 30));
assert.throws(() => T.span("09:00", "09:00", 0));
for (const s of ["1.2", "1234:00:00", "1:60", "2:30:63", "-1:00"]) assert.throws(() => T.duration(s));
for (let i = 0; i < 3600000; i += 283) assert.equal(T.duration(T.clock(i)), i);
for (const change of [
  { task: " " },
  { date: "2026-02-29" },
  { billable: false, billed: true },
  { rate: "1.111" },
  { rate: "NaN" },
  { seconds: 0 },
  { seconds: 0.5 },
  { seconds: 3600000 },
])
  assert.throws(() => T.validate({ ...log, rows: [{ ...row, ...change }] }));
assert.throws(() => T.validate({ ...log, rows: Array(5001).fill(row) }));
assert.throws(() => T.validate({ ...log, currency: "TRY!" }));
assert.throws(() => T.validate({ ...log, timer: { row, ms: -1, since: null } }));
const jobs = [row, { ...row, billed: true }, { ...row, billable: false }];
assert.deepEqual(T.totals(jobs, "USD"), { seconds: 27000, billable: 18000, total: 32726n, open: 16363n });
assert.equal(T.invoice(jobs, "USD", date).document.items.length, 1);
for (const a of [[], [{ ...row, client: "" }], [row, { ...row, client: "a" }], Array(101).fill(row)])
  assert.throws(() => T.invoice(a, "USD", date));
assert.equal(T.csv([{ ...row, task: "=1+1" }], "USD")[1][3], "'=1+1");
for (const code of I.currencies) {
  const digits = I.digits(code);
  const rates = Array.from({ length: 100 }, (_, i) => ({
    ...row,
    seconds: i * 603 + 1,
    rate: ((502 + i) / 10 ** digits).toFixed(digits),
  }));
  for (const [i, r] of rates.entries())
    assert.equal(T.charge(r, code), BigInt(Math.round(((502 + i) * r.seconds) / 3600)));
  const draft = T.invoice(rates, code, date);
  assert.equal(I.calculate(I.validate(draft.document)).total, T.totals(rates, code).open);
}
console.log("Engine passed, currencies", I.currencies.length);
