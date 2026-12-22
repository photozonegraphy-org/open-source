const assert = require("node:assert/strict"),
  C = require("./engine.js"),
  Papa = require("../business-card-maker/vendor/papaparse.min.js");
const d = C.defaults("2028-02-20", true);
assert.equal(d.due, "2028-03-05");
assert.equal(C.calculate(d).balance, 121000n);
assert.equal(C.calculate({ ...d, kind: "Quote" }).balance, 151000n);
const bill = (qty, rate, extras = {}) => ({
  ...d,
  paid: "0",
  items: [{ description: "Service", qty, rate }],
  ...extras,
});
const sum = (qty, rate, extras) => C.calculate(bill(qty, rate, extras));
assert.equal(sum("0.1", "0.05").total, 1n);
assert.equal(sum(".05", "0.09").total, 0n);
assert.equal(sum("1.5", "85.05").total, 12758n);
assert.equal(sum("1", "100", { tax: "7.125" }).total, 10713n);
assert.equal(sum("1", "110", { tax: "10", mode: "included" }).tax, 1000n);
assert.equal(sum("1", "110", { tax: "10", mode: "included", discount: "50" }).balance, 5500n);
assert.equal(sum("1", "110", { tax: "10", mode: "included", discount: "50" }).tax, 500n);
assert.equal(sum("3", "40", { discount: "15", tax: "5", paid: "50" }).balance, 5710n);
assert.equal(sum("3", "40", { discount: "15", unit: "fixed", tax: "5", paid: "50" }).balance, 6025n);
assert.equal(sum("1.5", "15", { currency: "JPY" }).total, 23n);
assert.equal(sum("2", "0.123", { currency: "KWD" }).total, 246n);
assert.equal(C.format(1123456789n, "KWD"), "1,123,456.789");
assert.equal(C.format(5000n, "JPY"), "5,000");
assert.equal(C.format(22n, "EUR"), "0.22");
assert.equal(sum("1", "12.75", { paid: "12.75" }).balance, 0n);
for (const opts of [
  { discount: "101" },
  { unit: "fixed", discount: "15" },
  { paid: "20" },
  { tax: "-2" },
  { issued: "2028-02-30" },
  { due: "2027-01-01" },
  { tax: "1e2" },
  { paid: "0.001" },
])
  assert.throws(() => sum("1", "10", opts));
for (const pair of [
  ["0", "1"],
  [".3333", "150"],
  ["1", "-100"],
  ["1", "2,000"],
  ["1", "0.111"],
  [" ", "5"],
  ["1", ""],
  ["Infinity", "4"],
])
  assert.throws(() => sum(...pair));
assert.throws(() => C.ready(C.defaults("2026-01-01")));
assert.deepEqual(C.validate(JSON.parse(JSON.stringify(d))), d);
for (const changes of [
  { currency: "fake" },
  { items: [] },
  { logo: "https://invalid" },
  { theme: "bad" },
  { items: Array(101).fill(d.items[0]) },
])
  assert.throws(() => C.validate({ ...d, ...changes }));
const csv = C.importItems('Description,Quantity,Rate\n"Service, edited",1.2,500', Papa);
assert.equal(csv[0].description, "Service, edited");
assert.equal(C.importItems("Item\tQty\tPrice\nPortrait\t2\t99", Papa)[0].rate, "99");
assert.throws(() => C.importItems("A,B,C\nx,y,z", Papa));
assert.throws(() => C.importItems("Item,Qty,Price\n" + "x,1,2\n".repeat(101), Papa));
let tests = 0;
for (const currency of C.currencies)
  for (let i = 1; i <= 30; i++) {
    const scale = 10 ** C.digits(currency);
    const n = i * 39 + 1,
      rate = (n / scale).toFixed(C.digits(currency));
    const actual = sum(String(i * 2), rate, { currency, discount: "50", tax: "25" });
    const net = BigInt(n * i);
    assert.equal(actual.total, net + (net + 2n) / 4n);
    tests++;
  }
console.log(
  tests,
  "currency checks plus discounts, tax, rounding, logo validation, dates, payments and CSV passed",
);
