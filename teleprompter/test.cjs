const E = require("./engine.js"),
  assert = require("node:assert/strict");
const doc = E.parse("One two.\nNext word.\n\nThird line.");
assert.equal(doc.total, 6);
assert.equal(doc.cues.length, 2);
const old = E.timeline(doc, 60, 2),
  next = E.timeline(doc, 120, 1);
assert.equal(old.duration, 8);
assert.equal(next.duration, 4);
assert.equal(E.fit(doc, 4, 1), 120);
assert.equal(E.remap(old, next, 2), 1);
assert.equal(E.remap(old, next, 5), 2.5);
assert.equal(E.remap(old, next, 7), 3.5);
assert.equal(E.remap(old, next, 8), 4);
assert.throws(() => E.fit(doc, 1, 1));
assert.throws(() => E.fit(doc, 100, 1));
assert.throws(() => E.timeline(doc, 0, 1));
assert.equal(E.clock(3605), "60:05");
assert.equal(E.parse("  ").total, 0);
assert.equal(E.parse("নতুন ছবি\n\nHello world").cues.length, 2);
assert.throws(() => E.parse("a ".repeat(5001)));
assert.throws(() => E.parse("a".repeat(30001)));
assert.throws(() => E.parse("a\n\n".repeat(501)));
assert.equal(
  E.decode(
    "take.SRT",
    "1\r\n00:00:00,000 --> 00:00:02,000\r\n<i>One</i> &amp; two\r\n\r\n2\r\n00:00:02,000 --> 00:00:04,000\r\nLast line",
  ),
  "One & two\n\nLast line",
);
assert.equal(
  E.decode("take.vtt", "WEBVTT\n\nNOTE notes\n\n00:00.000 --> 00:02.000 align:start\n<v Name>Hey\nthere"),
  "Hey there",
);
assert.equal(E.decode("x.md", "\uFEFF# Title\r\n\r\nHello"), "# Title\n\nHello");
for (const [file, s] of [
  ["x.srt", "bad"],
  ["x.vtt", "WEBVTT"],
  ["x.pdf", "hello"],
  ["x.txt", "\0"],
  ["x.txt", ""],
])
  assert.throws(() => E.decode(file, s));
const rows = [
  [
    { word: 0, y: 12 },
    { word: 2, y: 50 },
  ],
  [{ word: 0, y: 140 }],
];
const points = E.anchors(rows, old);
assert.equal(E.offset(points, 0), 12);
assert.equal(E.offset(points, 5), 50);
assert.equal(E.offset(points, 8), 140);
for (let i = 30; i <= 400; i++) {
  const t = E.timeline(doc, i, 1.5);
  assert.equal(E.fit(doc, t.duration, 1.5), i);
  const path = E.anchors(rows, t);
  let last = 0;
  for (let k = 0; k <= 100; k++) {
    const p = (t.duration * k) / 100,
      y = E.offset(path, p);
    assert(y >= last && y <= 140);
    last = y;
    const scaled = E.remap(t, old, p);
    assert(Math.abs(E.remap(old, t, scaled) - p) < 1e-6);
  }
}
console.log("All 371 whole-number paces, mapping, line movement, subtitle and limit tests passed");
