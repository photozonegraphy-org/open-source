"use strict";
const assert = require("node:assert/strict");
const B = require("./engine.js");
function project(n = 3, currency = "USD") {
  return {
    version: 1,
    currency,
    title: "House",
    people: Array.from({ length: n }, (_, i) => "Guest " + i),
    items: [B.expense(n, "Rent", "10")],
  };
}
let p = project(),
  v = p.items[0];
assert.deepEqual(B.calculate(p).owed, [334, 333, 333]);
for (let i = 0; i < 4; i++)
  assert.deepEqual(
    B.allocate(1, [1, 1, 1, 1], i),
    [0, 1, 2, 3].map((j) => Number(i === j)),
  );
assert.equal(B.units("0,05", 2), 5);
for (const raw of ["", "-1", "1e2", "NaN", "1.2,5", "1.000", "1234567890", "1 000"])
  assert.throws(() => B.units(raw, 2));
v.shares = ["0", "1", "1"];
assert.deepEqual(B.calculate(p).net, [1000, -500, -500]);
v.shares = ["0", "0", "0"];
assert.throws(() => B.calculate(p));
v.mode = "exact";
v.shares = ["1", "3", "6"];
v.discount.value = "10";
v.tax.value = "5";
v.tip = { kind: "fixed", value: "0.55" };
assert.deepEqual(B.calculate(p).owed, [100, 300, 600]);
v.amount = "10.01";
assert.throws(() => B.calculate(p), /exact/);
for (const bad of [
  { currency: "XXX" },
  { people: ["A", " a ", "B"] },
  { people: [" ", "B", "C"] },
  { items: [] },
  { items: [null] },
  { items: [{ ...v, payer: 3 }] },
  { version: 2 },
  { people: Array(31).fill("A") },
])
  assert.throws(() => B.calculate({ ...project(), ...bad }));
for (const field of ["discount", "tip", "tax"]) {
  p = project();
  p.items[0][field].value = "100.01";
  assert.throws(() => B.calculate(p));
}
p = project();
p.items[0].discount = { kind: "fixed", value: "10.01" };
assert.throws(() => B.calculate(p));
p = project(2);
p.people[1] = '=X,"test"';
p.items[0].title = " +1";
const escaped = B.csv(B.calculate(p));
assert.ok(escaped.includes('"\'=X,""test"""') && escaped.includes('"\'+1"'));
p = project(2);
p.items[0].amount = ".05";
p.items[0].tax.value = "10";
assert.equal(B.calculate(p).total, 6);
p = project(30, "KWD");
p.items = Array.from({ length: 100 }, (_, i) => {
  const e = B.expense(30, "Goods", "999999999.999", i % 30);
  e.tax.value = e.tip.value = "100";
  return e;
});
assert.equal(B.calculate(p).total, 299999999999700);
let seed = 7;
const rand = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed * n) / 2 ** 32);
};
const sum = (l) => l.reduce((a, b) => a + b, 0);
let count = 0;
for (let i = 0; i < 5000; i++) {
  const n = 2 + rand(29),
    currency = B.currencies[i % B.currencies.length],
    d = B.decimals(currency),
    format = (x) => (x / 10 ** d).toFixed(d);
  p = project(n, currency);
  const expectedPaid = Array(n).fill(0),
    expectedOwed = expectedPaid.slice();
  const N = 1 + rand(7),
    expected = [];
  p.items = Array.from({ length: N }, (_, j) => {
    const weights = p.people.map(() => rand(10));
    weights[rand(n)] = 1;
    const mode = ["equal", "weights", "exact"][rand(3)];
    const base = mode === "exact" ? sum(weights) : rand(1000000);
    const payer = rand(n),
      e = B.expense(n, "Cost", format(base), payer);
    e.mode = mode;
    const shares = weights.map((w) => (mode === "equal" ? Number(w > 0) : w));
    e.shares = shares.map((w) => (mode === "exact" ? format(w) : String(w)));
    function change(k, amount) {
      const rate = rand(10001);
      const rounded = Math.floor((amount * rate + 5000) / 10000);
      e[k] = rand(2)
        ? { kind: "pct", value: (rate / 100).toFixed(2) }
        : { kind: "fixed", value: format(rounded) };
      return rounded;
    }
    const reduced = base - change("discount", base);
    const total = reduced + change("tax", reduced) + change("tip", reduced);
    expectedPaid[payer] += total;
    const denom = sum(shares);
    const out = shares.map((w) => Math.floor((total * w) / denom));
    const spare = total - sum(out);
    const order = out
      .map((_, k) => (k + j) % n)
      .sort((a, b) => ((total * shares[b]) % denom) - ((total * shares[a]) % denom));
    for (const index of order.slice(0, spare)) out[index]++;
    out.forEach((a, k) => (expectedOwed[k] += a));
    expected.push(out);
    count++;
    return e;
  });
  const r = B.calculate(p);
  assert.deepEqual(r.paid, expectedPaid);
  assert.deepEqual(r.owed, expectedOwed);
  assert.deepEqual(
    r.lines.map((line) => line.shares),
    expected,
  );
  assert.equal(r.total, sum(expectedPaid));
  const net = r.net.slice();
  assert.ok(r.payments.length < n);
  for (const { from, to, value } of r.payments) {
    assert.ok(Number.isSafeInteger(value) && value > 0 && net[from] <= -value && net[to] >= value);
    net[from] += value;
    net[to] -= value;
  }
  assert.ok(net.every((x) => x === 0));
}
console.log(
  "Boundary tests and 5,000 randomized groups passed,",
  count,
  "expenses across",
  B.currencies.length,
  "currencies",
);
