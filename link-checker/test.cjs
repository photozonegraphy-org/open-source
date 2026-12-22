const assert = require("node:assert/strict"),
  { inspect } = require("./engine.js");
for (const bad of [
  "",
  "https://",
  "file:///folder/foo",
  "mailto:guest@example.test",
  "https:////mail.example",
  "example.test\nmail.example",
  "https://example..test",
  "data:text/plain,hello",
  "otpauth://totp/account",
  "javascript:alert(1)",
  "https://example.test:99999",
  "https://example.test/" + "q".repeat(8192),
])
  assert.throws(() => inspect(bad));
for (const bad of [
  "https://mail.example",
  "foo",
  "foo:8080",
  "name@host.test",
  "host.test/path",
  "bad\\host.test",
])
  assert.throws(() => inspect("https://host.test", bad));
const has = (url, title) =>
  assert(
    inspect(url).issues.some((i) => i.title === title),
    title,
  );
has("http://example.test", "Unencrypted HTTP");
has("https://127.1", "IP address");
has("http://[::1]/", "IP address");
has("https://mail.example@other.test/", "Text before @");
has("https://t.co/foo", "Short-link service");
has("https://foo.example:8443", "Custom port");
has("https://www.bücher.example", "Internationalized hostname");
has("https://%65xample.test", "Encoded address");
has("https://mail.test/\u202eabc", "Hidden or ambiguous characters");
has("https://mail.test/data.exe", "Possible software download");
has("mail.test/path", "Protocol missing");
assert.equal(inspect("https://mail.example@other.test", "mail.example").host, "other.test");
assert.equal(inspect("https://mail.example:443/a", "MAIL.EXAMPLE.").match, "exact");
assert.equal(inspect("https://maIL.example.evil.test", "mail.example", true).match, "mismatch");
assert.equal(inspect("https://xxmail.example", "mail.example", true).match, "mismatch");
assert.equal(inspect("https://xn--bcher-kva.example", "bücher.example").match, "exact");
assert.equal(inspect("https://mail.example/a?utm_campaign=test&gclid=1&code=345").tracking, 2);
const secret = "do-not-share-this";
const r = inspect("https://user:" + secret + "@example.test/" + secret + "?token=" + secret + "#" + secret);
assert(!JSON.stringify(r).includes(secret));
assert(r.issues.some((i) => i.title === "Possible private link"));
let nested = "https://other.test/?token=" + secret;
for (let i = 0; i < 6; i++) nested = "https://outer.test/?next=" + encodeURIComponent(nested);
assert.equal(inspect(nested).embedded.length, 3);
assert(inspect(nested).issues.some((i) => i.title === "Partial parameter inspection"));
assert.equal(inspect("https://outer.test/?url=https%253A%252F%252Fother.test").embedded[0].host, "other.test");
assert.equal(inspect("https://outer.test/#//inner.example").embedded[0].host, "inner.example");
for (let i = 0; i < 200; i++) {
  const name = "host" + i + ".example";
  assert.equal(inspect("https://login." + name, name, true).match, "subdomain");
  assert.equal(inspect("https://login." + name, name, false).match, "mismatch");
  assert.equal(inspect("https://" + name + ".test", name, true).match, "mismatch");
  assert.equal(inspect("https://" + name + "@other.test/path", name).level, "alert");
}
console.log("Passed parser and privacy checks plus 800 hostname comparisons");
