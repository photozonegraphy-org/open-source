const assert = require("node:assert/strict");
const core = require("./engine.js");
const fixture = [
  "Subject: =?UTF-8?Q?Caf=C3=A9_proofs?=",
  "From: AliceFixture <alice@example.com>",
  "To: Studio <studio@example.net>",
  "Reply-To: Alex <alex@example.net>",
  "Received: from a.example",
  "Received: from b.example",
  "MIME-Version: 1.0",
  'Content-Type: multipart/mixed; boundary="part"',
  "",
  "--part",
  'Content-Type: multipart/alternative; boundary="choice"',
  "",
  "--choice",
  "Content-Type: text/plain; charset=UTF-8",
  "Content-Transfer-Encoding: quoted-printable",
  "",
  "Read =E2=9C=93",
  "--choice",
  "Content-Type: text/html; charset=UTF-8",
  "",
  '<script>window.bad=1</script><base href="https://alicefixture.test/"><style>body{background:url(https://alicefixture.test/bg)}</style><iframe src="https://alicefixture.test/"></iframe><img src="https://alicefixture.test/track" onerror="window.bad=1"><svg onload="window.bad=1"></svg><a href="javascript:window.bad=1"><b>Read HTML</b></a><form action="https://alicefixture.test"><input type="submit"></form><table><tr><td>Test</td></tr></table>',
  "--choice--",
  ...["../proof.txt", "proof.txt", "secret.exe"].flatMap((name) => [
    "--part",
    "Content-Type: application/octet-stream",
    'Content-Disposition: attachment; filename="' + name + '"',
    "Content-Transfer-Encoding: base64",
    "",
    "QUJDAP8=",
  ]),
  "--part--",
  "",
].join("\r\n");
module.exports = fixture;
async function run() {
  const m = await core.parse(fixture);
  assert.equal(m.subject, "Café proofs");
  assert.equal(m.sender, "AliceFixture");
  assert.equal(m.text.trim(), "Read ✓");
  assert.equal(m.headers.filter((h) => h.key === "Received").length, 2);
  assert.deepEqual(
    m.parts.map((p) => p.name),
    ["proof.txt", "proof (2).txt", "secret.exe.bin"],
  );
  assert.deepEqual(Array.from(new Uint8Array(m.parts[0].content)), [65, 66, 67, 0, 255]);
  m.body = m.text;
  m.file = { name: "proof.eml" };
  m.index = core.index(m);
  assert.equal(core.filter([m], "studio café proof.txt", true).length, 1);
  assert.equal(core.filter([m], "absent", false).length, 0);
  assert.match(core.transcript(m), /Reply-To: Alex/);
  assert.equal(core.report(m).attachments[0].content, undefined);
  await assert.rejects(core.parse("NOT EMAIL\n\nbody"), /headers/);
  await assert.rejects(core.parse(""), /non-empty/);
  await assert.rejects(core.parse(new Uint8Array(core.limits.file + 1)), /25 MiB/);
  await assert.rejects(
    core.parse(
      "Subject: x\nContent-Type: multipart/mixed; boundary=test\n\n" +
        "--test\nContent-Type: text/plain\n\nx\n".repeat(351) +
        "--test--\n",
    ),
    (err) => err.code === "EMAXPARTCOUNT",
  );
  const special = core.filenames(
    [
      "CON.txt",
      "../..",
      "abc\u202Etxt.exe",
      "a/b.jpg",
      "C:\\CON.txt",
      "data.html",
      "c.zip",
      "Link.lnk",
      "www.svg",
    ].map((filename) => ({ filename })),
  );
  assert.equal(special[0], "_CON.txt");
  assert.equal(special[4], "_CON (2).txt");
  assert(special.every((s) => !/[\\/\u202e:]/.test(s)));
  for (const item of special.slice(-4)) assert(item.endsWith(".bin"));
  const copies = core.filenames(Array(350).fill({ filename: "File.pdf" }));
  assert.equal(new Set(copies).size, 350);
  for (const word of ["বাংলা", "日本語", "مرحبا", "München", "🏞️"])
    for (let i = 0; i < 25; i++) {
      const payload = Buffer.from(word + i).toString("base64");
      const a = await core.parse(
        "Subject: =?UTF-8?B?" +
          payload +
          "?=\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" +
          payload,
      );
      assert.equal(a.subject, word + i);
      assert.equal(a.text.trim(), word + i);
    }
  console.log("MIME, exports, limits, 125 Unicode messages and 350 filename collisions passed");
}
if (require.main === module)
  run().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
