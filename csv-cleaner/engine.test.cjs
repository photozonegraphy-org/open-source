const E = require("./engine.js"),
  assert = require("node:assert/strict");
const file = (name, text, d) => ({ name, ...E.parse(text, d) });
const options = (data, more = {}) => ({
  columns: data.names.map((name, id) => ({ name, id, include: true })),
  keep: "all",
  keys: [],
  blank: true,
  trim: true,
  ...more,
});
const data = E.merge([
  file("a", 'Name,Email,ID\n"A, B",TEST,001\n"X\nY",,002\n\n'),
  file("b", "email;Name;Score\ntest;C;3\n;D;4"),
]);
assert.deepEqual(data.names, ["Name", "Email", "ID", "Score"]);
const last = E.clean(data, options(data, { keep: "last", keys: [1], fold: true }));
assert.equal(last.blank, 1);
assert.equal(last.duplicate, 1);
assert.deepEqual(
  last.out.map((r) => r.values[0]),
  ["X\nY", "C", "D"],
);
assert.deepEqual(last.out[1].values, ["C", "test", "", "3"]);
assert.equal(last.out[0].line, 3);
const multi = E.merge([file("a", "name,name,,id\nA,B,C,D,E"), file("b", "id,name,name\n1,2,3")]);
assert.deepEqual(multi.names, ["name", "name (2)", "Column 3", "id", "Column 5"]);
assert.deepEqual(multi.rows[1].values, ["2", "3", "", "1", ""]);
assert.equal(multi.uneven, 1);
assert.equal(E.detect('x\ty\n"a,b"\t3'), "\t");
assert.equal(E.detect('A|B\n"x,y"|2'), "|");
assert.throws(() => E.parse('"x,y\n'), /Unclosed/);
assert.throws(() => E.parse('"x"z,b'), /Unexpected/);
assert.throws(() => E.decode(new Uint8Array([255])));
assert.equal(E.decode(new Uint8Array([255, 254, 65, 0])), "A");
assert.equal(E.decode(new Uint8Array([0x80]), "windows-1252"), "€");
assert.equal(E.merge([file("x", "001,0\n002,3")], false).rows[0].values[0], "001");
const csv = E.encode(
  ["a", "b"],
  [
    ["=4+2", "-300"],
    ["+1", " @test"],
  ],
  { format: "csv", protect: true },
);
assert.equal(csv.guarded, 3);
assert.deepEqual(E.parse(csv.text).rows[1].values, ["'=4+2", "-300"]);
assert.equal(JSON.parse(E.encode(["__proto__"], [["001"]], { format: "json" }).text)[0].__proto__, "001");
let seed = 120;
const random = (k) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % k;
const fields = [
  "ab",
  " comma,",
  '"quoted"',
  "\r\nnext",
  "a\nb",
  "1.2",
  "tab\t",
  "  ",
  "",
  "012",
  "সিলেট",
  "😄",
  "|",
  ";",
  'x"',
  '""',
  "1e100",
];
for (let i = 0; i < 1200; i++) {
  const sep = [",", "\t", ";"][i % 3],
    format = ["csv", "tsv", "semi"][i % 3];
  const width = 1 + random(9);
  const names = Array.from({ length: width }, (_, k) => "column " + k);
  const rows = Array.from({ length: random(12) + 1 }, () => names.map(() => fields[random(fields.length)]));
  const out = E.encode(names, rows, { format, protect: false, bom: i % 2 === 0 });
  assert.deepEqual(
    E.parse(out.text, sep).rows.map((r) => r.values),
    [names, ...rows],
  );
}
const stress = E.merge([
  file("wide", "id,phone\n" + Array.from({ length: 100000 }, (_, i) => i + ",000" + (i % 50000)).join("\n")),
]);
assert.equal(E.clean(stress, options(stress, { keys: [1], keep: "first" })).out.length, 50000);
console.log(
  "1,200 round trips, 100,000-row deduplication, quoting, Unicode, schema, encoding and export checks passed",
);
