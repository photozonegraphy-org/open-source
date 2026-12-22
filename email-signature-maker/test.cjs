const S = require("./engine.js"),
  assert = require("node:assert/strict");
let n = 0;
for (const layout in S.layouts)
  for (const font in S.fonts)
    for (const mark of ["initials", "none", "url"])
      for (const fill of [false, true]) {
        const o = { ...S.defaults, layout, font, mark, fill };
        const record = S.build(
          { ...S.sample, name: '<hi> & "test"', note: "art\nand design" },
          o,
          "https://example.org/mark.jpg",
        );
        assert(!record.html.includes("<hi>"));
        assert(record.html.includes("&lt;hi&gt;"));
        assert(record.html.includes('href="tel:+12125550148"'));
        assert.equal((record.html.match(/<table/g) || []).length, (record.html.match(/<\/table>/g) || []).length);
        assert.equal(record.html.includes("<img"), mark === "url");
        assert(!S.build(S.sample, o, "https://example.org/mark.jpg", true).html.includes("mark.jpg"));
        n++;
      }
for (const bad of [
  "javascript:alert(1)",
  "file:///tmp/test",
  "data:text/html,hello",
  "https://u:p@site.org",
  "//host.com",
  "http://test.org",
  "https://example.org/%0afoo",
  "a b.com",
])
  assert.throws(() => S.https(bad));
assert.throws(() => S.style({ ...S.defaults, font: '" onload="alert(1)' }));
assert.throws(() => S.build({ ...S.sample, email: "a@b.com\nBCC:x@y.test" }, S.defaults));
assert.throws(() => S.style({ ...S.defaults, accent: "#000000;" }));
assert.equal(S.team(S.template).length, 2);
assert.equal(S.team('name,email,note\r\n"abc, ""X""",a@b.com,"one\r\ntwo"')[0].note, "one\ntwo");
for (const bad of [
  "name,email\nXX,",
  "name,email\nbad",
  "name,name,email\na,a,b@c.com",
  'name,email\n"a,b@c.com',
  "name,email\n" + "A,b@c.com\n".repeat(101),
])
  assert.throws(() => S.team(bad));
const list = S.team("name,email\n" + "A,b@c.com\n".repeat(100));
assert.equal(list.length, 100);
assert.equal(list[0].phone, "");
const vc = S.vcard({ ...S.sample, name: "Māya ☀, 李;".repeat(18) });
assert(vc.includes("\\;"));
assert(vc.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
console.log(n, "layout × font × image × background checks, URLs, CSV and Unicode vCard passed");
