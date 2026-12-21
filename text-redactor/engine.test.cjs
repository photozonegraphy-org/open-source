"use strict";
const assert = require("node:assert/strict"),
  p = require("./engine.js");
const redact = (s, o = {}, mode = "labels") => p.render(s, p.scan(s, o), mode).output;
const examples = {
  email: ["name+home@sample.org", "用户@例子.测试", "hello@example.co.uk"],
  phone: ["+1 (202) 555-0172 ext 42", "020 7946 0911", "018-555-3344"],
  number: ["4111 1111 1111 1111", "70981235"],
  ip: ["127.0.0.1", "2001:db8::2", "::ffff:192.0.2.4", "2001:0db8:0000:0000:0000:ff00:0042:8329"],
  link: ["https://example.org/?email=one@example.net", "www.example.com/data"],
  date: ["2001-02-23", "12/08/2026"],
  id: ["abcdef19-abcd-4242-bcde-dbacfaf91cdc"],
  handle: ["@customer_2"],
  secret: [
    "password = example test",
    "Authorization: Bearer sample123",
    "key=value api_key=sample",
    "set-cookie: id=1; path=/",
    "DB_PASSWORD=sample",
    '"token":"sample"',
  ],
};
for (const [key, items] of Object.entries(examples))
  for (const s of items) assert.equal(redact(s), "[" + p.groups[key][1] + "_1]", key + " " + s);
assert.equal(redact("xyXYxy", { terms: "xyx" }), "[TERM_1]y");
assert.equal(redact("a=a + (a)", { terms: "a=a\n(a)" }), "[TERM_1] + [TERM_2]");
assert.equal(redact("Sam SAM", { terms: "Sam", caseSensitive: true }), "[TERM_1] SAM");
assert.equal(redact("a@b.com and a@b.com"), "[EMAIL_1] and [EMAIL_1]");
assert.equal(redact("x y x", { terms: "x" }, "blocks"), "████ y ████");
assert.equal(redact("x y x", { terms: "x" }, "remove"), " y ");
assert.equal(redact("🌳Mara", { terms: "Mara" }), "🌳[TERM_1]");
assert.equal(redact("mail me x@a.b", { enabled: [] }), "mail me x@a.b");
assert.equal(redact("z".repeat(250000)).length, 250000);
assert.throws(() => p.scan("z".repeat(250001)));
assert.throws(() => p.scan("x ".repeat(5001), { terms: "x" }));
assert.throws(() => p.scan("ok", { terms: "xx".repeat(129) }));
for (let i = 0; i < 1500; i++) {
  const s = "A" + i + "@example.org",
    v = "case " + i + " | " + s + " | " + s;
  const spans = p.scan(v, { terms: "example.org" });
  assert.equal(spans.length, 2);
  const kept = p.render(v, spans, "labels", new Set([1]));
  assert.equal(kept.output, "case " + i + " | [EMAIL_1] | " + s);
  const output = p.render(v, spans);
  assert(!output.output.includes(s));
  for (const r of output.ranges) assert.equal(output.output.slice(r.start, r.end), "[EMAIL_1]");
}
console.log("Passed all 10 rule categories, limits, Unicode, overlaps and 1,500 repeated-match cases");
