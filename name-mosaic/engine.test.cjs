const R = require("./engine.js"),
  assert = require("node:assert/strict");
assert.equal(R.clean("  Zoe\u0308 \n L "), "Zoë L");
assert.throws(() => R.layout(1, { width: 0 }, {}));
let n = 0;
for (const aspect of [0.05, 0.3, 0.75, 1, 1.25, 1.6, 2, 4, 10, 20])
  for (const width of [22, 45, 66, 102, 340, 701, 1500, 3800, 5000])
    for (const rows of [20, 50, 134, 210, 360])
      for (const gap of [4, 20, 120])
        for (const leading of [4, 90])
          for (const stagger of [true, false]) {
            const m = {
              width,
              actualBoundingBoxLeft: width / 2,
              actualBoundingBoxRight: width / 2,
              actualBoundingBoxAscent: 75,
              actualBoundingBoxDescent: 20,
            };
            const l = R.layout(aspect, m, { rows, gap, leading, stagger });
            assert(l.count >= 1 && l.count < 86500);
            assert(l.nx * l.rows <= 165000);
            assert(Math.abs(l.width / l.height - aspect) < 1e-8);
            assert(width * l.scale <= l.dx && l.inkHeight * l.scale <= l.dy);
            assert.equal(l.count, l.cols * l.rows - (l.stagger ? Math.floor(l.rows / 2) : 0));
            const [w, h] = R.dimensions(l.width, l.height, 8192);
            assert(w * h <= 34000000 && Math.max(w, h) <= 8192);
            n++;
          }
const neutral = {
  mode: "color",
  contrast: 100,
  gamma: 100,
  sat: 100,
  detail: 0,
  exposure: 0,
  floor: 0,
  low: "#000000",
  high: "#ffffff",
};
const data = Uint8ClampedArray.of(230, 120, 45, 255, 100, 55, 200, 90, 0, 0, 0, 0);
assert.deepEqual(R.tones(data, 3, 1, neutral), data);
assert.deepEqual([...R.tones(data, 3, 1, { ...neutral, mode: "duo" })].slice(3, 4), [255]);
assert.match(
  R.svg(
    {
      text: "<Anna & Ren>",
      count: 1,
      cols: 1,
      rows: 1,
      width: 100,
      height: 100,
      dir: "ltr",
      nx: 3,
      rgba: data,
      dx: 100,
      dy: 100,
      advance: 100,
      ox: 0,
      oy: 0,
      scale: 1,
      clear: true,
    },
    "",
    "",
    1600,
  ),
  /&lt;Anna &amp; Ren&gt;/,
);
console.log(n, "layouts, dimensions, colors, normalization and XML escaping passed");
