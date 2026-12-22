const C = require("./engine.js"),
  assert = require("node:assert/strict"),
  Papa = require("../business-card-maker/vendor/papaparse.min.js"),
  vc = require("../contact-converter/engine.js");
const close = (a, b) => assert(Math.abs(a - b) < 1e-6);
let cases = 0;
for (const preset of Object.values(C.stock)) {
  const g = C.geometry(preset);
  for (let i = 1; i <= 100; i++) {
    const skips = Array.from({ length: i % g.slots }, (_, j) => j);
    const count = Math.min(100, Math.floor(g.slots * 10), i);
    const copies = 1 + (i % 3);
    const pages = C.plan(g, count, copies, skips);
    assert.equal(pages.length, Math.ceil((count * copies + skips.length) / g.slots));
    const ids = pages
      .flat()
      .filter((v) => v.index !== null)
      .map((v) => v.index);
    assert.deepEqual(
      ids,
      Array.from({ length: count * copies }, (_, j) => Math.floor(j / copies)),
    );
    for (const [n, page] of pages.entries())
      for (const [j, pos] of page.entries()) {
        assert.equal(pos.skip, n === 0 && skips.includes(j));
        assert(pos.x >= 0 && pos.y >= 0 && pos.x + g.w <= g.width + 0.0001 && pos.y + g.h <= g.height + 0.0001);
      }
    cases++;
  }
}
const a = C.geometry(C.stock.a21),
  b = C.geometry(C.stock.us30);
close(a.x, 7.25);
close(a.y, 15.15);
close(b.x, 4.7625);
close(b.y, 12.7);
close(C.geometry({ ...C.stock.a21, offsetX: -2, offsetY: 3 }).x, 5.25);
assert.equal(C.plan(a, 500, 1).length, 24);
assert.throws(() => C.geometry({ ...C.stock.a21, offsetX: 8 }));
close(C.geometry({ ...C.stock.a21, w: 68 }).x, 0.5);
assert.throws(() => C.geometry({ ...C.stock.a21, w: 69 }));
assert.throws(() => C.plan(a, 501, 1));
assert.throws(() =>
  C.plan(
    a,
    1,
    1,
    Array.from({ length: 21 }, (_, i) => i),
  ),
);
assert.throws(() => C.plan(C.geometry(C.stock.single), 41, 1));
assert.throws(() => C.plan(a, 1, 1.5));
const table = C.parse('Name,Street,City,Zip\n"Alex, A.","Road 2\nUnit 1",Boston,00012\n写真,,Kyoto,00009', Papa);
const labels = C.labelData(table, C.suggest(table.headers, "address"), "asset-{{#}}");
assert.equal(labels[0].text, "Alex, A.\nRoad 2\nUnit 1\nBoston 00012");
assert.equal(labels[1].text, "写真\nKyoto 00009");
assert.equal(labels[1].code, "asset-2");
const imported = C.parse(
  C.fromCards(vc.card({ first: "Test", last: "Name", street: "1 Example", notes: "PRIVATE" }), vc, Papa),
  Papa,
);
assert.equal(imported.rows[0].get("name"), "Test Name");
assert(![...imported.rows[0].values()].includes("PRIVATE"));
const book = C.parse(vc.exportCsv([{ first: "Lina", last: "Park", street: "West" }], Papa), Papa);
assert.equal(C.labelData(book, C.suggest(book.headers, "address"), "")[0].text, "Lina Park\nWest");
assert.equal(C.parse("Name\tCode\nAlex\t0012", Papa).rows[0].get("code"), "0012");
assert.equal(C.parse("Name;Code\nAlex;0012", Papa).rows[0].get("code"), "0012");
for (const text of ["", "Name\n", "Name,Name\nA,B", "Name,Age\nA,B,C", "#\n1", "Name\n" + "A\n".repeat(501)])
  assert.throws(() => C.parse(text, Papa));
assert.throws(() => C.labelData(table, "{{Nope}}", ""));
assert.throws(() => C.labelData(table, "{{street}}", ""));
assert.throws(() => C.labelData(table, "{{name}}", "{{street}}"));
assert.equal(C.fill("{{x}}", new Map([["x", "{{hello}}"]]), 0), "{{hello}}");
console.log(cases, "layout checks plus CSV, VCF, fields, offsets, bounds and pagination passed");
