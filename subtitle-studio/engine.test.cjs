const F = require("./engine"),
  assert = require("node:assert/strict");
const cues = F.parse(
  "\ufeffWEBVTT - track\r\n\r\nNOTE author\r\nnotes\r\n\r\nSTYLE\r\n::cue {color:white}\r\n\r\nintro\r\n00:00.100 --> 00:02.345 align:start\r\n<v Alex><b>Hello</b> &amp; bye</v>\r\nSecond line\r\n",
);
assert.deepEqual(cues, [{ start: 100, end: 2345, text: "Hello & bye\nSecond line" }]);
const track = F.parse(
  "2\n00:01:00,000 --> 00:01:02,010\nI ❤️ captions\n\n1\n00:00:00,000 --> 00:00:01,000\n4 &lt; 5<br>中文",
);
assert.equal(track[0].text, "4 < 5\n中文");
for (let i = 0; i <= F.maxTime; i += 17231) {
  const x = [{ start: i, end: Math.min(F.maxTime, i + 1444), text: "A & B <tag> العربية বাংলা 🎥" }];
  for (const kind of ["vtt", "srt"]) assert.deepEqual(F.parse(F.serialize(x, kind)), x);
}
for (const text of [
  "",
  "WEBVTT",
  "bad\ntext",
  "00:01.001 --> 00:01.001\nno",
  "00:00.000 --> 60:00.000\nno",
  "00:01.000 --> 00:00.100\nno",
  "00:00.000 --> 00:00.500\nmissing blank\n00:01.001 --> 00:03.029\nno",
])
  assert.throws(() => F.parse(text));
const lines = F.script("abc\n\ndef\nghi", 100, 1);
assert.deepEqual(F.retime(lines, 10, 1.5, 100)[1], { start: 1610, end: 3110, text: "def" });
assert.throws(() => F.retime(lines, -101, 1));
assert.throws(() => F.script("x\n".repeat(3001), 0, 1));
assert.throws(() => F.serialize([{ start: 0, end: 123, text: " " }], "srt"));
assert.deepEqual(
  F.wrap("abc def\nabcdef", 4, (s) => s.length),
  ["abc", "def", "abcd", "ef"],
);
lines[0].end = 4000;
assert.deepEqual(F.review(lines, 3500), [["Beyond video", "Overlap"], ["Overlap"], ["Overlap"]]);
const find = F.index(lines);
for (let i = 0; i < 4500; i++)
  assert.deepEqual(
    find(i),
    lines.filter((c) => c.start <= i && c.end > i),
  );
console.log("Timing, overlapping intervals, Unicode, limits and file conversion passed");
