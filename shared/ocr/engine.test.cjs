const E = require("./engine.js");
const assert = require("node:assert/strict");
const doc = { transform: [1, 0, 0, -1, 0, 800], width: 600 };
function text(str, x, y, h = 12, width = str.length * 6) {
  return { str, width, height: h, transform: [h, 0, 0, h, x, 800 - y], dir: "ltr", hasEOL: true };
}
assert.deepEqual(E.pages("1,3–5, last, 3", 6), [1, 3, 4, 5, 6]);
assert.deepEqual(E.pages("even", 7), [2, 4, 6]);
assert.deepEqual(E.pages("odd", 7), [1, 3, 5, 7]);
assert.deepEqual(E.pages("", 4), [1, 2, 3, 4]);
for (const x of ["0", "-1", "3-2", "1,", "1x", "7", "last-2", "2-2000000"])
  assert.throws(() => E.pages(x, 6));
for (let k = 0; k < 200; k++) {
  const nodes = [text("Heading", 45, 20, 20, 450)];
  for (let i = 0; i < 8; i++) {
    nodes.push(
      text("L" + i, 45, 80 + 18 * i, 12, 140 + (k % 20)),
      text("R" + i, 330, 80 + 18 * i + (k % 8) * 0.5, 11, 190),
    );
  }
  nodes.push(text("Footer", 45, 700, 12, 430));
  const a = E.extract(nodes, doc);
  assert(a.hasColumns);
  assert.equal(a.auto, "Heading\nL0\nL1\nL2\nL3\nL4\nL5\nL6\nL7\nR0\nR1\nR2\nR3\nR4\nR5\nR6\nR7\nFooter");
  assert(a.visual.includes("L0\tR0"));
}
assert(E.extract([], doc).needs);
assert(E.extract([text("\ufffd\ufffd\0", 0, 0)], doc).needs);
assert.equal(
  E.extract([text("Test", 20, 10), text("Test", 20, 10), text("word", 59, 10)], doc).auto,
  "Test word",
);
assert.equal(E.extract([text("বাংলা", 20, 10)], doc).auto, "বাংলা");
assert.equal(
  E.clean("hyphen-\nated   words\nmerged\n\nnew", { join: true, spaces: true, flow: true }),
  "hyphenated words merged\n\nnew",
);
assert.deepEqual(E.removeRepeats(["Same\nA\nPage 1", "Same\nB\nPage 2", "Same\nC\nPage 3"]), ["A", "B", "C"]);
assert.match(E.CSV([["=1+1", 'quoted "title"']]), /["]'=1\+1","quoted ""title"""/);
const w = 480,
  h = 300;
for (const angle of [-4, -2, 0, 1.5, 3, 5]) {
  const a = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) };
  for (let j = 0; j < 7; j++)
    for (let x = 38; x < 440; x++)
      if (x % 19 < 15) {
        const line = 60 + j * 28 + Math.round(x * Math.tan((angle * Math.PI) / 180));
        for (let i = 0; i < 7; i++) a.data.fill(0, 4 * ((i + line) * w + x), 4 * ((i + line) * w + x) + 3);
      }
  assert(Math.abs(E.level(a) + angle) < 0.25);
}
console.log(
  "200 two-column layouts, six tilt fixtures, ranges, Unicode, duplicates, cleanup and spreadsheet checks passed",
);

const words = (t) =>
  t
    .split(" ")
    .filter(Boolean)
    .map((text) => ({ text }));
for (const [a, b, x, y] of [
  ["A B C", "A B D C", "", "D"],
  ["A C D", "A B D", "C", "B"],
  ["A B", "A", "B", ""],
  ["", "A", "", "A"],
  ["Price 22.00 CZK", "Price 27.00 CZK", "22.00", "27.00"],
]) {
  const changes = E.disagreements(words(a), words(b));
  assert.equal(changes.length, 1);
  assert.equal(changes[0].current, x);
  assert.equal(changes[0].other, y);
  assert(changes[0].word);
}
assert.deepEqual(E.disagreements(words("A B C"), words("A B C")), []);
