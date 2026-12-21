const assert = require("node:assert/strict");
const { frame, presets, valid, filename } = require("./engine");
assert.equal(presets.length, 18);
let tests = 0;
for (const p of presets) {
  assert.ok(valid(p));
  for (const [width, height] of [
    [6000, 4000],
    [1200, 2400],
    [100, 100],
    [41, 6400],
    [8192, 257],
    [3, 2],
    [1, 1],
  ]) {
    for (const mode of ["crop", "fit", "pad"])
      for (const upscale of [true, false])
        for (const zoom of [1, 1.5, 3])
          for (const x of [0, 0.1, 0.5, 0.8, 1])
            for (const y of [0, 0.5, 1]) {
              const f = frame(width, height, { ...p, mode, upscale }, { x, y, zoom });
              assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.sw <= width + 1e-7 && f.y + f.sh <= height + 1e-7);
              assert.ok(f.w >= 1 && f.h >= 1 && f.w <= p.w && f.h <= p.h);
              assert.ok(f.dx >= 0 && f.dy >= 0 && f.dw + f.dx <= f.w && f.dh + f.dy <= f.h);
              if (mode !== "fit") assert.deepEqual([f.w, f.h], [p.w, p.h]);
              if (mode === "crop") {
                assert.ok(Math.abs(f.sw / f.sh - p.w / p.h) < 1e-7);
                assert.ok(x * width >= f.x - 1e-7 && x * width <= f.x + f.sw + 1e-7);
                assert.ok(y * height >= f.y - 1e-7 && y * height <= f.y + f.sh + 1e-7);
              } else if (!upscale) assert.ok(!f.enlarged);
              tests++;
            }
  }
}
const invalid = [
  { w: 0 },
  { h: -1 },
  { w: NaN },
  { h: 12.3 },
  { w: 8193 },
  { w: 8000, h: 8000 },
  { mode: "stretch" },
  { format: "bmp" },
  { quality: 101 },
];
for (const cfg of invalid) assert.throws(() => frame(100, 200, { ...presets[0], ...cfg }));
const paths = new Set();
for (let i = 0; i < 20; i++)
  for (let v = 0; v < 8; v++) {
    const name = filename("../.a.jpg", { ...presets[0], name: "../x:y" }, { w: 200, h: 300 }, i, v, "");
    assert.ok(!name.includes("..") && name.split("/").length === 2);
    paths.add(name);
  }
assert.equal(paths.size, 160);
console.log(tests, "framing combinations, invalid settings and 160 unique ZIP paths passed");
