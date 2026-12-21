const assert = require("node:assert/strict");
const lib = require("../pdf-compressor/vendor/pdf-lib.min.js");
const P = require("./engine.js");
const pages = (n) =>
  Array.from({ length: n }, (_, i) => ({ source: i % 2, id: i + 1, number: Math.floor(i / 2) + 1, turn: 0 }));
assert.deepEqual(P.range("1, 4–2, 3,3", 4), [0, 3, 2, 1, 2, 2]);
for (const v of ["", ",", "1,", "-1", "1-", "1.1", "3-0", "0", "01 - 05", "1, 3-6", "2e0", "a"])
  assert.throws(() => P.range(v, 4));
assert.throws(() => P.range("1-300,1", 300));
assert.throws(() => P.parts(pages(101), "fixed", 1));
assert.throws(() => P.parts(pages(10), "fixed", 0));
assert.throws(() => P.parts(pages(2), "selected", null, new Set()));
assert.throws(() => P.parts(pages(300), "ranges", "1-300;1"));
assert.throws(() => P.parts(pages(2), "ranges", "1;"));
assert.throws(() => P.duplex(pages(1), true));
assert.throws(() => P.duplex([...pages(4), { source: 2 }], true));
assert.throws(() => P.duplex([{ source: 0 }, { source: 1 }, { source: 1 }], false));
assert.throws(() => P.move(pages(3), new Set([2]), 3));
for (let n = 1; n <= 300; n++) {
  const a = pages(n);
  assert.deepEqual(P.range(n + "-1", n), a.map((p) => p.id - 1).reverse());
  const width = Math.max(3, n % 27);
  const chunks = P.parts(a, "fixed", width);
  assert.equal(chunks.length, Math.ceil(n / width));
  assert.deepEqual(chunks.flat(), a);
  const selected = a.filter((p) => p.id % 3 === 1),
    ids = new Set(selected.map((p) => p.id));
  const rest = a.filter((p) => !ids.has(p.id));
  assert.deepEqual(P.parts(a, "selected", "", ids), [selected]);
  for (const b of [0, Math.floor(n / 2), n]) {
    const dest = rest.filter((p) => p.id <= b).length;
    assert.deepEqual(P.drop(a, ids, b), [...rest.slice(0, dest), ...selected, ...rest.slice(dest)]);
  }
  if (n >= 2) {
    const fronts = a.filter((p) => p.source === 0),
      backs = a.filter((p) => p.source === 1);
    assert.deepEqual(P.duplex([...fronts, ...backs], false), a);
    assert.deepEqual(P.duplex([...fronts, ...backs.reverse()], true), a);
  }
}
async function test() {
  const doc = await lib.PDFDocument.create();
  assert.throws(() => P.validate(doc, lib));
  doc.addPage([240, 350]).setRotation(lib.degrees(270));
  doc.addPage([540, 220]);
  P.validate(doc, lib);
  const data = await P.build(
    [
      { source: 1, number: 1, turn: 90 },
      { source: 1, number: 2, turn: 270 },
      { source: 1, number: 1, turn: 0 },
    ],
    new Map([[1, { doc }]]),
    lib,
  );
  const out = await lib.PDFDocument.load(data);
  assert.deepEqual(
    out.getPages().map((pg) => [pg.getWidth(), pg.getHeight(), pg.getRotation().angle]),
    [
      [240, 350, 0],
      [540, 220, 270],
      [240, 350, 270],
    ],
  );
  assert.equal(doc.getPage(0).getRotation().angle, 270);
  doc.getForm().createTextField("field");
  assert.throws(() => P.validate(doc, lib), /Forms/);
  assert.throws(() => P.validate({ isEncrypted: true }, lib), /Encrypted/);
  const signed = await lib.PDFDocument.create();
  signed.addPage();
  signed.catalog.set(lib.PDFName.of("Perms"), signed.context.obj({}));
  assert.throws(() => P.validate(signed, lib), /Certified/);
  console.log("Page operations passed for lengths 1–300, plus validation and PDF round-trip checks");
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
