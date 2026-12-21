const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { scan, compare, parse, serialize, list, csv, kind, block } = require("./engine.js");
const check = (files) => scan(list(files), new AbortController().signal, () => {});
const fake = (path, key) => ({ path, size: 1, parts: [String(key).padStart(64, "0")] });
async function test() {
  const data = new Uint8Array(block + 3);
  data.set([1, 2, 3], block);
  const a = await check([new File([data], "a.CR3")]);
  const [h1, h2] = a[0].parts;
  assert.equal(h1, createHash("sha256").update(data.subarray(0, block)).digest("hex"));
  assert.equal(h2, createHash("sha256").update(data.subarray(block)).digest("hex"));
  data[block + 2] = 4;
  const b = await check([new File([data], "a.CR3")]);
  assert.equal(compare(a, b)[0].status, "changed");
  assert.equal(b[0].parts[0], h1);
  assert.notEqual(b[0].parts[1], h2);
  assert.equal(compare(parse(serialize(a)), a)[0].status, "match");
  assert.throws(() => parse(serialize(a).replace(h1, "bad")));
  assert.throws(() => parse(serialize(a).replace("a.CR3", "../..")));
  assert.throws(() => parse(serialize([a[0], a[0]])));
  assert.throws(() => list([{ name: "a" }, { name: "a" }]));
  assert.throws(() => list(Array(20001).fill({ name: "a" })));
  const bad = await scan(
    [
      {
        file: {
          slice() {
            throw Error("cannot read");
          },
        },
        size: 5,
        path: "bad.raw",
      },
    ],
    new AbortController().signal,
    () => {},
  );
  assert.equal(compare(bad, bad)[0].status, "error");
  assert.throws(() => serialize(bad));
  const empty = await check([new File([], "empty")]);
  assert.equal(compare(empty, empty)[0].status, "empty");
  const stop = new AbortController();
  await assert.rejects(
    scan(list([new File([data], "stop")]), stop.signal, () => stop.abort()),
    { name: "AbortError" },
  );
  const repeated = compare([fake("renamed", 1), fake("exact", 1)], [fake("exact", 1)]);
  assert.deepEqual(
    repeated.map((x) => x.status),
    ["missing", "match"],
  );
  assert.equal(repeated[0].a.copies, 2);
  const swapped = compare([fake("A", 1), fake("B", 2)], [fake("B", 1), fake("A", 2)]);
  assert.deepEqual(
    swapped.map((x) => x.status),
    ["moved", "moved"],
  );
  assert.equal(kind("test.NEF"), "RAW");
  assert.equal(kind("test.xmp"), "Sidecar");
  assert(csv(compare([fake("=danger", 1)])).includes("'=danger"));
  for (let i = 1; i <= 500; i++) {
    const originals = Array.from({ length: (i % 43) + 1 }, (_, j) => fake("IMG" + j, j % 7));
    const backup = Array.from({ length: (i % 37) + 1 }, (_, j) => fake("IMG" + (j + (i % 9)), (j + i) % 7));
    const rows = compare(originals, backup);
    assert.equal(new Set(rows.map((r) => r.a).filter(Boolean)).size, originals.length);
    assert.equal(rows.filter((r) => r.a).length, originals.length);
    assert.equal(new Set(rows.map((r) => r.b).filter(Boolean)).size, backup.length);
    assert.equal(rows.filter((r) => r.b).length, backup.length);
    const expected = Array.from({ length: 7 }, (_, k) =>
      Math.min(
        originals.filter((x) => Number(x.parts[0]) === k).length,
        backup.filter((x) => Number(x.parts[0]) === k).length,
      ),
    ).reduce((sum, n) => sum + n, 0);
    assert.equal(rows.filter((r) => ["match", "moved"].includes(r.status)).length, expected);
  }
  const entries = Array.from({ length: 20000 }, (_, i) => fake("DCIM/" + i + ".nef", i));
  assert.equal(compare(entries, parse(serialize(entries))).filter((x) => x.status === "match").length, 20000);
  console.log(
    "Passed 500 pairing cases, 20,000 entries, second-chunk changes, validation, cancellation and error checks",
  );
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
