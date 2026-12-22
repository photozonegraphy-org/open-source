const { summarize, group, csv, result, ip, unpack } = require("./engine.js"),
  assert = require("node:assert/strict");
const zlib = require("node:zlib"),
  JSZip = require("../business-card-maker/vendor/jszip.min.js");
async function test() {
  for (const a of ["pass", "fail", "unknown"])
    for (const b of ["pass", "fail", "unknown"]) {
      assert.equal(result(a, b), [a, b].includes("pass") ? "pass" : a === b && a === "fail" ? "fail" : "unknown");
    }
  for (let i = 0; i < 256; i++) {
    const item = {
      ip: "192.0.2." + i,
      count: i + 1,
      dkim: "fail",
      spf: "fail",
      result: "fail",
      signatures: [{ result: "pass" }],
      senders: [],
      disposition: "none",
    };
    const rows = [item, { ...item, count: 2, dkim: "pass", result: "pass", disposition: "reject" }];
    assert.deepEqual(summarize(rows), {
      count: i + 3,
      pass: 2,
      dkim: 2,
      spf: 0,
      fail: i + 1,
      reject: 2,
      quarantine: 0,
      unknown: 0,
      raw: i + 1,
    });
    assert.equal(group(rows, (r) => r.ip).length, 1);
    assert.equal(ip(item.ip), item.ip);
  }
  assert.equal(ip("2001:0DB8:0::1"), "2001:db8::1");
  for (const invalid of ["", "[::1]", "010.10.1.1", "300.1.2.3", "abc::ffff::1", "10.1.2"])
    assert.throws(() => ip(invalid));
  const row = { report: { org: "=SUM(1,2)", id: "+test" }, from: "@example", ip: "1.2.3.4" };
  assert(csv([row]).includes("'=SUM(1,2)"));
  const file = (buffer) => new File([buffer], "test");
  const budget = () => ({ entries: 0, left: 1024 * 1024 });
  for (const alg of ["STORE", "DEFLATE"]) {
    const zip = new JSZip();
    zip.file("a.xml", "one");
    zip.file("b.xml", "two");
    const data = await zip.generateAsync({ type: "uint8array", compression: alg });
    const texts = [];
    await unpack(file(data), budget(), (xml) => texts.push(xml));
    assert.deepEqual(texts, ["one", "two"]);
    await assert.rejects(unpack(file(data.subarray(0, 45)), budget(), () => {}));
    data[35] ^= 3;
    await assert.rejects(unpack(file(data), budget(), () => {}));
  }
  await assert.rejects(unpack(file(zlib.gzipSync("a".repeat(1048577))), budget(), () => {}));
  await assert.rejects(unpack(file(new Uint8Array([31, 139, 2])), budget(), () => {}));
  console.log("Passed alignment, 256 weighted rollups, IP, CSV, ZIP integrity and compression limits");
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
