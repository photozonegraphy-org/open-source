const H = require("./engine.js"),
  assert = require("node:assert/strict");
const example = [
  "Received: from relay.test (by fake.test) by inbox.test; Tue, 15 Dec 2026 14:03:14 +0000",
  "Authentication-Results: inbox.test (ignore; spf=fail);",
  " spf=pass smtp.mailfrom=hello@sender.test;",
  " dkim=pass (one; (two; dmarc=fail)) header.d=sender.test;",
  ' dkim=fail reason="forged; spf=pass" header.d=other.test;',
  " dmarc=fail header.from=sender.test",
  "Authentication-Results: relay.test; spf=softfail; arc=pass",
  "Received: from sender.test by relay.test; Tue, 15 Dec 2026 09:02:43 -0500",
  'From: "Accounts, Accounts" <private@Sender.Test>',
  "Return-Path: <bounce@relay.test>",
  "Reply-To: client@other.test",
  "DKIM-Signature: v=1; d=sender.test; s=myselector; b=private",
  "Subject: private",
  "",
  "Authentication-Results: fake.test; spf=fail",
  "<img src='https://example.test/'>",
];
for (const sep of ["\r\n", "\n", "\r"]) {
  const data = H.analyze(example.join(sep), "sender.test");
  assert.equal(data.list.length, 9);
  assert.equal(data.sender, "sender.test");
  assert.equal(data.route[1].delta, 31);
  assert.equal(data.route[1].by, "inbox.test");
  assert.equal(data.reports.length, 2);
  assert.deepEqual(
    data.reports[0].tests.map((t) => t.result),
    ["pass", "pass", "fail", "fail"],
  );
  assert.equal(data.reports[0].tests[0].domain, "sender.test");
  assert.equal(data.reports[1].tests[1].result, "pass");
  assert.deepEqual(data.bounce.domains, ["relay.test"]);
  assert.deepEqual(data.signed, ["sender.test"]);
  assert(data.notes.some((n) => n.title.includes("Replies")));
  const json = JSON.stringify(H.summary(data));
  for (const text of ["private", "sender.test", "other.test", "relay.test", "inbox.test", "2026", "@"])
    assert(!json.includes(text));
}
assert.throws(() => H.analyze("no email"));
assert.throws(() => H.analyze("From: " + "a".repeat(H.limit)));
assert.throws(() => H.analyze("From: me@one.test", "x@y.test"));
assert.equal(H.analyze("From: first@one.test\nFrom: next@other.test").sender, "");
assert.equal(H.analyze("From: first@one.test, next@other.test").sender, "");
assert.equal(H.analyze("From: me@one.test\nReceived: not a date").route[0].time, null);
assert.equal(
  H.analyze("Authentication-Results: server.test; spf=studiofixture").reports[0].tests[0].result,
  "other",
);
assert.equal(
  H.analyze("From: example@example.test\nARC-Authentication-Results: i=1; sender.test; spf=pass").reports.length,
  0,
);
assert(
  H.analyze(
    "Received: by sender.test; 1 Jan 2026 10:30:00 +0000\nReceived: by forward.test; 1 Jan 2026 10:31:00 +0000",
  ).notes.some((n) => n.title.includes("timestamps")),
);
for (let i = 0; i < 250; i++) {
  const d = H.analyze(
    "From: Test <user" +
      i +
      "@host" +
      i +
      ".test>\nAuthentication-Results: mx" +
      i +
      ".test; spf=pass;\n dmarc=fail\n\nignored",
  );
  assert.equal(d.sender, "host" + i + ".test");
  assert.equal(d.reports[0].service, "mx" + i + ".test");
  assert.equal(d.reports[0].tests.length, 2);
  assert(!JSON.stringify(H.summary(d)).includes(".test"));
}
console.log("Passed 250 generated headers plus parsing, routing, limits and summary tests");
