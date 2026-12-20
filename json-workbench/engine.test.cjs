"use strict";
const E = require("./engine.js"),
  assert = require("node:assert/strict");
const read = (s) => E.parse(s).root,
  ast = (v) => read(JSON.stringify(v));
const exact = '{"id":12345678912345678901234567890123,"exp":1.2000e+60,"zero":-0,"hi":1e5000}';
assert.equal(E.format(read(exact), ""), exact);
assert.equal(
  E.format(read('{"10":1,"2":0,"a":false,"__proto__":null}'), ""),
  '{"10":1,"2":0,"a":false,"__proto__":null}',
);
for (const v of [
  "",
  "1 2",
  "01",
  "1.",
  "-",
  "1e+",
  "TRUE",
  "[1,]",
  "[1,,2]",
  "{}{}",
  "{a:1}",
  '{"x":1,"\\u0078":3}',
  '"\\x01"',
  '"\\uZZZZ"',
  '"a\nb"',
  "[",
  '"',
  "[1 2]",
  "[".repeat(102) + "]".repeat(102),
])
  assert.throws(() => read(v));
assert.throws(
  () => read('{\n"x": 1,\n"x":2}'),
  (e) => e.line === 3 && e.column === 1,
);
assert.throws(() => read('"' + "a".repeat(E.limit) + '"'));
assert.throws(() => read("[" + "0,".repeat(75000) + "0]"));
assert.equal(E.at(ast({ "a/b": { "~": [false] } }), "/a~1b/~0/0").raw, "false");
assert.throws(() => E.at(ast({}), "/~2"));
assert.throws(() => E.at(ast({}), "missing"));
assert.equal(E.format(E.parse('{"a":1}\r\n\n"two"\n', true).root, ""), '[{"a":1},"two"]');
assert.throws(() => E.parse('{\n"x":1\n}', true));
assert.equal(E.compare(read('{"a":1,"z":"\\u0061"}'), read('{"z":"a","a":1}')).length, 0);
const masked = E.mask(ast({ "api-Key": "hidden", nested: [{ API_KEY: 123 }] }), ["apiKey"]);
assert.equal(masked.total, 2);
assert.ok(!E.format(masked.root).includes("hidden"));
assert.equal(E.csv(ast([{ a: "=test", b: 'q"x' }, { b: false }])), '"a","b"\r\n"\'=test","q""x"\r\n,"false"');
assert.ok(E.typeScript(ast({ list: [1, "x", 1] })).includes("Array<number | string>"));
function apply(value, ops) {
  for (const op of ops) {
    if (!op.path) {
      value = op.value;
      continue;
    }
    const parts = op.path
      .slice(1)
      .split("/")
      .map((x) => x.replaceAll("~1", "/").replaceAll("~0", "~"));
    const key = parts.pop(),
      target = parts.reduce((n, k) => n[k], value);
    if (Array.isArray(target) && op.op !== "replace") {
      if (op.op === "add") target.splice(+key, 0, op.value);
      else target.splice(+key, 1);
    } else if (op.op === "remove") delete target[key];
    else
      Object.defineProperty(target, key, {
        value: op.value,
        writable: true,
        configurable: true,
        enumerable: true,
      });
  }
  return value;
}
let seed = 351;
const rand = (n) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
function make(depth = 0) {
  if (depth > 4 || rand(4) === 1) return [null, true, false, rand(300) - 20, 'a"b\\c', "🍐", "\r\n"][rand(7)];
  return rand(2)
    ? Array.from({ length: rand(5) }, () => make(depth + 1))
    : Object.fromEntries(
        Array.from({ length: rand(6) }, () => [
          ["x", "y", "/", "/a~", "~0", "", "3", "__proto__"][rand(8)],
          make(depth + 1),
        ]),
      );
}
for (let i = 0; i < 700; i++) {
  const a = { data: make(), items: [i, make(), make()] },
    b = { data: make(), items: i % 2 ? [make()] : [2, make(), false, 1] };
  const aa = ast(a),
    bb = ast(b);
  assert.deepEqual(JSON.parse(E.format(aa, "  ", true)), a);
  const ops = JSON.parse(E.format(E.patch(E.compare(aa, bb)), ""));
  assert.deepEqual(apply(a, ops), b);
}
console.log(
  "700 patch round trips, formatting, malformed input, precision, CSV, redaction, JSONL and type tests passed",
);
