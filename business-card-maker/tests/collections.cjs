const assert = require("node:assert/strict"),
  L = require("../src/collections.js"),
  fs = require("node:fs");
const seq = L.sequence({ seed: 7939 }),
  seen = new Uint8Array(L.count);
assert.equal(seq.count, 2.3e6);
assert.equal(L.palettes.length, 100);
assert.equal(new Set(L.palettes.map((x) => x.a + x.b)).size, 100);
for (let j = 0; j < L.count; j++) {
  const id = seq.at(j);
  assert(Number.isInteger(id) && id >= 0 && id < 2.3e6);
  assert(!seen[id]);
  seen[id] = 1;
  const a = L.tuple(id);
  assert.equal(id < 500000 ? L.encode(...a) : L.index(...a), id);
}
console.log("2,300,000 unique, reversible design IDs");
for (const [q, len] of [
  ["red photography", null],
  ["hosting", 72000],
  ["#2000000", 1],
  ["#2300001", 0],
  ["photography circle", null],
  ["codeSpace", 72000],
]) {
  const a = L.sequence({ q });
  if (len != null) assert.equal(a.count, len, q);
  else assert(a.count > 0, q);
  const ids = new Set(Array.from({ length: a.count }, (_, i) => a.at(i)));
  assert.equal(ids.size, a.count);
}
const fonts = new Set(require("../fonts/catalog.json").map((x) => x[0]));
assert.deepEqual(
  L.portraits.map((p) => p.name),
  ["Istiak Ahmed Mozumder", "Shifaty Tasmim Riya"],
);
for (const p of L.portraits) assert(fs.existsSync(__dirname + "/../" + p.file));
for (const [kind, total] of [
  ["photo", 1500000],
  ["plain", 800000],
  ["type", 300000],
])
  assert.equal(L.sequence({ kind }).count, total);
for (let i = 0; i < 600; i += 60) {
  const group = Array.from({ length: 60 }, (_, j) => seq.at(i + j));
  assert.deepEqual(
    new Set(group.map((id) => (L.info(id).photo ? L.sample(id).name : null))),
    new Set([null, ...L.portraits.map((p) => p.name)]),
  );
}
for (const p of L.portraits) {
  const seq = L.sequence({ q: p.name });
  assert.equal(seq.count, 750000);
  assert.equal(L.sequence({ kind: p.file }).count, seq.count);
  for (let i = 0; i < 60; i++) assert.equal(L.sample(seq.at(i)).name, p.name);
}
assert.equal(L.sequence({ q: "without photos" }).count, 800000);
let count = 0;
for (const [w, h] of Object.values(L.sizes))
  for (let l = 0; l < 24; l++)
    for (let v = 0; v < 30; v++)
      for (let sector = 0; sector < 25; sector++) {
        const id = L.index(l, v, (v + l + sector) % 100, sector),
          doc = L.template(id, w, h);
        const photo = doc.faces[0].layers.find((t) => t.type === "image");
        assert.equal(!!photo, l < 20);
        if (photo) assert.equal(L.portraits[photo.asset].name, L.sample(id).name);
        for (const f of doc.faces) {
          const text = f.layers.filter((t) => t.type === "text");
          for (const [j, t] of text.entries()) {
            assert(fonts.has(t.font), t.font);
            assert(t.x >= t.w / 2 && t.x + t.w / 2 <= w && t.y >= t.h / 2 && t.y + t.h / 2 <= h);
            const visiblePhotos = f.layers.filter((x) => x.type === "image");
            for (const b of [...text.slice(j + 1), ...visiblePhotos])
              assert(
                Math.abs(b.x - t.x) * 2 + 0.001 >= b.w + t.w || Math.abs(b.y - t.y) * 2 + 0.001 >= b.h + t.h,
                [w, h, id, b.name, t.name].join(","),
              );
          }
        }
        count++;
      }
console.log(count, "layout/size checks passed");

assert.equal(L.sequence({ q: "ai" }).count, 72000);
assert.equal(L.sequence({ q: "photogrphy" }).count, L.sequence({ q: "photography" }).count);
const ranked = L.sequence({ rank: [0, 2, 3].map((k) => L.labels[k].map((_, i) => i)) });
seen.fill(0);
for (let j = 0; j < ranked.count; j++) {
  const id = ranked.at(j);
  assert(!seen[id]);
  seen[id] = 1;
}
assert.equal(
  seen.reduce((a, b) => a + b),
  L.count,
);
console.log("Ranked traversal, short words and spelling checks passed");
