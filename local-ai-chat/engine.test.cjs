const assert = require("node:assert/strict"),
  F = require("./engine");
for (let n = 1; n < 1000; n++) {
  assert.equal(F.quick("(" + n + " + 2) * 4").text.split(" = ")[1], String((n + 2) * 4));
  assert.equal(F.quick(n + " m in cm").text.split(" = ")[1], n * 100 + " cm");
  assert.equal(F.quick("25% of " + n).text.split(" = ")[1], String(n / 4));
}
for (const [q, r] of [
  ["What is 0.1 + 0.2?", /0.3$/],
  ["(6+7)*9", /117$/],
  ["40% off 250", /150$/],
  ["20 - -4", /24$/],
  ["72 F to C", /22.222/],
  ["32 F to C", /0 c$/],
  ["1/0", /zero/],
  ["5 km to hours", /different/],
  ["1 + (9 * 3", /expression/],
])
  assert.match(F.quick(q).text, r);
for (const q of [
  "Who is the current president?",
  "What's the weather today?",
  "Show the latest news",
  "What is the exchange rate?",
  "Read https://example.org",
])
  assert.equal(F.quick(q).source, "Live information");
for (const q of [
  "Say hello",
  "Give me a recipe for lunch",
  "Draft an email today",
  "How do I resize an image?",
  "1+alert(3)",
])
  assert.equal(F.quick(q), null);
assert.equal(F.quick("what time is it?").source, "Device clock");
assert.match(F.notes("item\nname 山川", "山川").text, /Line 2/);
assert.match(F.notes("Boston\nThe dog runs", "dog").text, /Line 2/);
assert.match(F.notes("Boston", "dog").text, /couldn’t find/);
const turns = [
  { complete: true, question: "hi", text: "hello", source: "AI" },
  { complete: false, question: "oops", text: "bad" },
  { complete: true, source: "Notes only", text: "private" },
];
const c = F.context(turns, "ok", "brief");
assert.equal(c.length, 4);
assert.equal(c[2].content, "hello");
assert(!JSON.stringify(c).includes("private"));
console.log("Local tools and conversation checks passed");

assert.match(F.quick("What time is it in Tokyo?").text, /Asia\/Tokyo/);
assert.match(F.quick("How many days between 2024-02-28 and 2024-03-01?").text, /2 days after/);
assert.match(F.quick("1 day after 2024-02-28").text, /Thursday, February 29, 2024/);
assert.match(F.quick("What day is 2023-02-29?").text, /Check/);
assert.match(F.quick("What day is 2025-01-01?").text, /Wednesday/);
assert.match(F.quick("7 days from today", new Date(2024, 2, 9, 21)).text, /March 16/);
assert.match(F.quick("1.5 liters to ml").text, /1500 ml/);
assert.match(F.quick("1,000 + 30").text, /1030$/);
assert.match(F.quick("0.1+0.2-0.3").text, / = 0$/);
