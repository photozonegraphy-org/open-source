const L = require("../src/catalog.js"),
  fs = require("node:fs"),
  hash = (x) => require("node:crypto").createHash("sha256").update(x).digest("hex"),
  assert = require("node:assert/strict");
process.chdir(__dirname + "/..");
const fonts = require("../fonts/catalog.json"),
  names = new Set(),
  files = new Set();
for (const [id, name, genre, version, base] of fonts) {
  const data = fs.readFileSync("fonts/" + id + ".woff");
  const face = require("../vendor/opentype.min.js").parse(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  );
  assert(face.getPath("Xyp 023", 0, 0, 100).commands.length, id);
  names.add(id);
  files.add(hash(data));
  assert(fs.existsSync("fonts/" + (base || id) + ".txt"), id);
}
assert.equal(names.size, 4000);
assert.equal(new Set(fonts.map(([id, , , , family]) => family || id)).size, 1470);
assert.equal(files.size, 4000);
console.log(files.size, "distinct files with notices");
for (let i = 0; i < 500000; i++) {
  assert.equal(L.encode(...L.decode(i)), i);
  if (i < 500) {
    for (const size of Object.values(L.sizes)) {
      const d = L.template(i, ...size);
      const mark = d.faces[0].layers[0];
      for (const f of d.faces) {
        const texts = f.layers.filter((e) => e.type === "text");
        for (const [j, e] of texts.entries()) {
          assert(
            e.x >= e.w / 2 && e.x + e.w / 2 <= d.w && e.y >= e.h / 2 && e.y + e.h / 2 <= d.h,
            [i, ...size, e.name].join(" "),
          );
          for (const other of [...texts.slice(j + 1), f.layers[0]]) {
            assert(
              Math.abs(e.x - other.x) * 2 >= e.w + other.w - 0.00001 ||
                Math.abs(e.y - other.y) * 2 >= e.h + other.h - 0.00001,
              [i, ...size, e.name, other.name].join(" "),
            );
          }
        }
      }
      for (const f of d.faces) for (const a of f.layers) if (a.font) assert(names.has(a.font), a.font);
    }
  }
}
console.log("500,000 reversible template IDs");
const paths = new Set();
for (let i = 0; i < 250000; i++) {
  const d = L.art(i);
  assert(!/NaN|undefined|Infinity/.test(d));
  const key = hash(d);
  assert(!paths.has(key), String(i));
  paths.add(key);
}
console.log(paths.size, "distinct paths");
