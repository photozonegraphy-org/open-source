const assert = require("node:assert/strict");
const { box, move, expand, hits, marker, face, tiles, overlap, letterbox, corners } = require("./engine.js");
const b = box({ x: 800, y: 900 }, { x: 10.6, y: -4 }, 600, 400);
assert.deepEqual(b, { x: 10, y: 0, w: 590, h: 400 });
assert.deepEqual(expand(b, 15, 600, 400), { x: 0, y: 0, w: 600, h: 400 });
assert.deepEqual(move(b, -20, 300, 600, 400), { ...b, x: 0 });
assert.equal(hits({ ...b, type: "Oval" }, { x: 10, y: 0 }), false);
assert.equal(hits({ ...b, type: "Oval" }, { x: 300, y: 200 }), true);
const m = marker(
  [
    { x: 5, y: 10 },
    { x: 405, y: 10 },
  ],
  6,
  600,
  400,
  "#000000",
);
assert.ok(hits(m, { x: 200, y: 14 }));
assert.ok(!hits(m, { x: 200, y: 17 }));
assert.ok(hits(move(m, 30, 40, 600, 400), { x: 230, y: 50 }));
assert.equal(overlap(m, m), 1);
assert.equal(overlap(m, move(m, 0, 50, 600, 400)), 0);
assert.equal(tiles(50, 70, false).length, 1);
assert.equal(face({ x: 0, y: 0, w: 4, h: 4 }, tiles(320, 800, false)[0], 320, 800, 0.25, "black"), null);
for (let i = 1; i <= 1000; i++) {
  const w = ((i * 31) % 9200) + 2,
    h = ((i * 73) % 6100) + 2;
  for (const tile of tiles(w, h, true)) {
    const b = face({ x: 160, y: 120, w: 20, h: 40 }, tile, w, h, 0.25, "#111111");
    assert.ok(b && b.w >= 1 && b.h >= 1);
    assert.ok(hits(b, { x: tile.x + tile.w / 2, y: tile.y + tile.h / 2 }));
    for (const p of corners(b)) assert.ok(p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h);
    const t = letterbox(tile.w, tile.h);
    assert.ok(t.left >= -1e-8 && t.top >= -1e-8);
  }
}
console.log("Passed mask, hit testing and 5,000 face projection checks");
