const assert = require("node:assert/strict");
const lib = require("../src/text-case-converter.js");
assert.equal(lib.upper("Hello"), "HELLO");
assert.equal(lib.lower("HELLO"), "hello");
assert.equal(lib.title("hello WORLD"), "Hello World");
assert.equal(lib.sentence("HELLO. WORLD!"), "Hello. World!");
assert.equal(lib.upper(""), "");
console.log("All five tests passed.");

const E = require("../src/editor.js"),
  P = require("../assets/js/proof.js");
const tests = {
  upper: ["Hello", "HELLO"],
  lower: ["HELLO", "hello"],
  sentence: ["HELLO! HOW are you? i AM well.", "Hello! How are you? I am well."],
  title: ["I'M HERE", "I'm Here"],
  headline: ["THE ART OF LIGHT", "The Art of Light"],
  swap: ["Aa", "aA"],
  alternate: ["ab cd", "Ab Cd"],
  initials: ["aBC dEf", "ABC DEf"],
  camel: ["XMLHttp response", "xmlHttpResponse"],
  pascal: ["one two", "OneTwo"],
  snake: ["oneTwo", "one_two"],
  constant: ["one two", "ONE_TWO"],
  kebab: ["one two", "one-two"],
  dot: ["one two", "one.two"],
  slug: ["Café Life", "cafe-life"],
  trim: ["  first  \n last ", "first\nlast"],
  spaces: ["two   words", "two words"],
  blank: ["a\n \nb", "a\nb"],
  join: ["a\nb", "a b"],
  unique: ["a\na\nb", "a\nb"],
  sort: ["2\n10\n1", "1\n2\n10"],
  reverse: ["A\nB", "B\nA"],
  plain: ["“Hello…”", '"Hello..."'],
  normalize: ["e\u0301", "é"],
};
for (const [mode, [from, to]] of Object.entries(tests)) assert.equal(E.transform(from, mode), to, mode);
assert.equal(E.transform("i ı", "upper", { locale: "tr" }), "İ I");
assert.equal(
  E.transform("see https://Example.org/A @User mail@Example.org", "upper"),
  "SEE https://Example.org/A @User mail@Example.org",
);
assert.equal(E.transform("NASA in SPACE", "title", { acronyms: true }), "NASA In SPACE");
assert.equal(E.matches("hello hello. shellO", "hello", false, true).length, 2);
assert.equal(E.matches("foo[x]. $", "[x].", true).length, 1);
assert.equal(E.stats("one two\n\nthree").paragraphs, 2);
assert.equal(E.stats("a a A").unique, 1);
assert.equal(E.stats("👩‍💻").characters, 1);
assert(P.alternatives("Good").includes("Helpful"));
assert(!P.alternatives("constructor").length);
for (const [phrase, replacement] of [
  ["We was here.", "We were"],
  ["She have it.", "She has"],
  ["A apple.", "An"],
  ["He could of left.", "could have"],
  ["In order to write", "To"],
  ["the the", "the"],
  ["Hello,there", ", "],
])
  assert(
    P.review(phrase).some((i) => i.choices.includes(replacement)),
    phrase,
  );
assert(!P.review("https://sample.test/we?hello,there").length);
assert(!P.review("A university. An hour.").length);
const vm = require("node:vm"),
  fs = require("node:fs"),
  path = require("node:path");
const dir = path.join(__dirname, "../assets/js");
let result;
const scope = vm.createContext({
  postMessage: (data) => {
    result = data;
  },
  importScripts: (file) => vm.runInContext(fs.readFileSync(path.join(dir, file), "utf8"), scope),
});
scope.self = scope;
scope.importScripts("spell-worker.js");
for (const locale of ["us", "gb"]) {
  scope.onmessage({ data: { version: 1, locale, text: "recieve speling teh clever", ignore: [] } });
  assert(!result.error);
  for (const correction of ["receive", "spelling", "the"])
    assert(
      result.issues.some((i) => i.choices.includes(correction)),
      correction,
    );
  assert(!result.issues.some((i) => i.original === "clever"));
}
console.log("Passed all transformations, locale, grammar, literal search and spelling checks.");
