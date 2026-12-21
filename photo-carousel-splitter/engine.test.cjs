const { frame, tile, name, suggest } = require("./engine.js");
const assert = require("node:assert/strict");
const config = {
  cols: 3,
  rows: 1,
  ratio: "4:5",
  width: 1080,
  height: 1350,
  fit: "cover",
  turns: 0,
  x: 0,
  y: 0,
  zoom: 100,
};
let tests = 0;
for (let cols = 1; cols <= 20; cols++)
  for (let rows = 1; rows <= 6; rows++) {
    if (cols * rows < 2 || cols * rows > 20) continue;
    for (const turns of [0, 1, 2, 3])
      for (const x of [-100, 0, 100])
        for (const fit of ["cover", "contain"]) {
          const f = frame(2141, 1379, { ...config, cols, rows, turns, x, y: -x, fit });
          const width = (turns % 2 ? f.sh : f.sw) * f.scale,
            height = (turns % 2 ? f.sw : f.sh) * f.scale;
          assert(Math.abs(f.cx - f.W / 2) <= Math.abs(width - f.W) / 2 + 1e-6);
          assert(Math.abs(f.cy - f.H / 2) <= Math.abs(height - f.H) / 2 + 1e-6);
          if (fit === "cover") assert(width >= f.W - 1e-5 && height >= f.H - 1e-5);
          else assert(Math.abs(f.coverage - 1) < 1e-6);
          const areas = new Set();
          for (let i = 0; i < cols * rows; i++) {
            const t = tile(f, i);
            assert.deepEqual(tile(f, cols * rows - 1 - i, true), t);
            assert(t.left >= 0 && t.top >= 0 && t.left + t.width <= f.W && t.top + t.height <= f.H);
            areas.add(t.left + "," + t.top);
          }
          assert.equal(areas.size, cols * rows);
          tests++;
        }
  }
for (const invalid of [
  { width: 0 },
  { width: NaN },
  { cols: 1 },
  { cols: 21 },
  { rows: 7 },
  { cols: 20, width: 2160, ratio: "1:1" },
  { width: 127 },
  { width: 120.5 },
])
  assert.throws(() => frame(2000, 1000, { ...config, ...invalid }));
assert.equal(frame(3600, 1000, { ...config, ratio: "free" }).height, 900);
assert.equal(suggest(4800, 1200, 0.8), 5);
assert.equal(name("../../a", 1, "jpeg"), "a-02.jpg");
console.log(tests, "layouts passed plus invalid input, shape, suggestion and naming checks");
