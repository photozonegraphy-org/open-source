"use strict";
const E = require("./engine.js"),
  assert = require("node:assert/strict");
// Independent patch reader. Check both coordinate ranges and all context lines.
function apply(input, patch) {
  if (!patch) return input;
  const source = input.match(/[^\n]*\n|[^\n]+$/g) || [],
    out = [],
    lines = patch.slice(0, -1).split("\n");

  assert.match(lines[0], /^--- a\//);
  assert.match(lines[1], /^\+\+\+ b\//);
  let pos = 0,
    i = 2;
  while (i < lines.length) {
    const head = lines[i++].match(/^@@ -(\d+),(\d+) \+(\d+),(\d+) @@$/);
    assert.ok(head);
    const [, x, n, y, m] = head.map(Number),
      start = x - (n ? 1 : 0);
    assert.ok(start >= pos);
    out.push(...source.slice(pos, start));
    pos = start;
    const before = out.length;
    assert.equal(before, y - (m ? 1 : 0));
    while (i < lines.length && !lines[i].startsWith("@@ ")) {
      const mark = lines[i][0],
        body = lines[i++].slice(1);
      assert.ok(["+", "-", " "].includes(mark));
      const eof = lines[i] === "\\ No newline at end of file";
      if (eof) i++;
      const value = body + (eof ? "" : "\n");
      if (mark !== "+") assert.equal(value, source[pos++]);
      if (mark !== "-") out.push(value);
    }
    assert.equal(pos - start, n);
    assert.equal(out.length - before, m);
  }
  return [...out, ...source.slice(pos)].join("");
}
const samples = [
  "",
  " one ",
  "one",
  "one\n",
  "a\nb\nc",
  "a\nb\nc\n",
  "\n\n",
  "\n",
  "\t",
  "a\n\nb\n",
  "🍉\n国\n",
  "> a \n",
  "--- a/foo\n+++ b/foo\n",
];
function check(a, b) {
  const d = E.diff(a, b);
  assert.equal(E.merge(d), b);
  assert.equal(
    E.merge(
      d,
      d.changes.map(() => "a"),
    ),
    a,
  );
  const mixed = d.changes.map((_, i) => ["both", "a", "b"][i % 3]);
  for (const picks of [[], mixed]) {
    const expected = E.merge(d, picks);
    for (const context of [0, 3, 10])
      assert.equal(apply(a, E.patch(d, picks, "test.txt", context)), expected);
  }
}
for (const a of samples) for (const b of samples) check(a, b);
let seed = 375;
const rand = (n) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
const random = () => Array.from({ length: rand(25) }, () => samples[rand(samples.length)]).join("");
for (let i = 0; i < 1000; i++) check(random(), random());
const ignored = E.diff(" A b\n", "ab\n", { fold: true, space: "all" });
assert.equal(ignored.ignored, 1);
assert.equal(E.merge(ignored), " A b\n");
assert.equal(E.patch(ignored), "");
assert.equal(E.merge(E.diff("x", "y"), ["both"]), "x\ny");
assert.equal(E.merge(E.diff("x\r\ny\r", "x\r\nz\r")), "x\nz\n");
assert.match(E.patch(E.diff("abc", "def"), [], "../file.txt"), /^--- a\/document.txt/);
assert.equal(E.inline("hello world", "hello there")[1].find((p) => p.changed).text, "there");
assert.throws(() => E.diff("a\n".repeat(50001), ""));
assert.throws(() => E.diff("", "x".repeat(E.maxBytes + 1)));
const big = Array.from({ length: 50000 }, (_, i) => "line " + i + "\n");
const x = big.join("");
big[2] = "alpha\n";
big[49997] = "beta\n";
const d = E.diff(x, big.join(""));
assert.equal(d.changes.length, 2);
assert.equal(E.merge(d), big.join(""));
assert.equal(apply(x, E.patch(d)), big.join(""));
const repetitive = E.diff("a\n".repeat(5000), "b\n".repeat(5000));
assert.equal(repetitive.coarse, true);
assert.equal(E.merge(repetitive), "b\n".repeat(5000));
console.log(
  "1,169 text pairs, 3 patch contexts, mixed merges, 50,000 lines, repetition, whitespace and size limits passed",
);
