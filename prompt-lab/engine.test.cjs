"use strict";
const P = require("./engine.js"),
  assert = require("node:assert/strict");
for (let i = 0; i < 6; i++) {
  const p = P.validate(P.examples(i));
  assert(P.names(p).length);
  assert(P.rows(p).length === p.cases.length * 2);
}
assert.deepEqual(
  P.rows(P.examples(0)).map((x) => x.status),
  ["Fail", "Pass", "Pass", "Pass", "Fail", "Pass"],
);
assert.deepEqual(P.fill("Hi {{ who }}, {{missing}}", { who: "{{other}}" }), {
  text: "Hi {{other}}, {{missing}}",
  missing: ["missing"],
});
assert.deepEqual(P.compare(P.rows(P.examples(0))), { a: 0, b: 2, both: 1, neither: 0, unpaired: 0 });
const one = P.examples(0);
delete one.cases[0].answers.B;
assert.equal(P.compare(P.rows(one)).unpaired, 1);
const rule = (text, checks, values = {}) =>
  P.assess({ text }, { ...P.examples(5).rules, ...checks }, values).status;
for (const [text, checks, s] of [
  ["Hi", { include: "hi" }, "Pass"],
  ["Hi", { include: "hi", sensitive: true }, "Fail"],
  ["A", { exclude: "a" }, "Fail"],
  ["abc", { prefix: "b" }, "Fail"],
  ["abc", { exact: "ab" }, "Fail"],
  ["x", { exact: "{{missing}}" }, "Missing input"],
  ["", {}, "Pending"],
  ["ok", {}, "Unscored"],
  ["[]", { json: true }, "Pass"],
  ["[]", { keys: "length" }, "Fail"],
  ['{"ok":false}', { keys: "ok" }, "Pass"],
  ["{}", { keys: "toString" }, "Fail"],
  ["null", { keys: "city" }, "Fail"],
  ["[{]", { json: true }, "Fail"],
  ["two\nwords", { limit: 1 }, "Fail"],
])
  assert.equal(rule(text, checks), s);
assert.deepEqual(P.parseCSV('\uFEFFcase_name,input\r\n"one","he said ""hi"",\nthen left"\r\n')[0].values, {
  input: 'he said "hi",\nthen left',
});
for (const s of [
  "x,x\n1,1",
  "constructor\nok",
  "__proto__\na",
  'input\n"unterminated',
  "input\n1,2",
  "x\n" + "1\n".repeat(51),
])
  assert.throws(() => P.parseCSV(s));
assert(P.csv([["=1+1", "@test"]]).includes('"\'=1+1"'));
const q = P.examples(5);
q.cases = P.parseCSV("input\n" + "input\n".repeat(50));
assert.equal(P.rows(P.validate(q)).length, 100);
assert.throws(() => P.validate({ ...q, rules: { limit: 5.2 } }));
for (let n = 1; n <= 100; n++) {
  assert.equal(rule("a ".repeat(n), { limit: n }), "Pass");
  assert.equal(rule("a ".repeat(n + 1), { limit: n }), "Fail");
}
console.log("Engine checks passed");
