const assert = require("node:assert/strict"),
  E = require("../src/engine.js"),
  codec = require("../src/codec.js")();
const g = { crop: [0, 0, 65, 48], turn: 0, flip: false, spots: [] },
  o = E.defaults();
async function tests() {
  const src = Uint16Array.from({ length: 65 * 48 * 4 }, (_, i) => (i % 4 === 3 ? 65535 : (i * 391) % 65536));
  const f = { src, w: 65, h: 48 },
    auto = E.analyze(f, g.crop, o);
  assert.deepEqual((await codec.decode(codec.writeTiff(f))).src, src);
  assert.deepEqual((await codec.decode(await codec.encode(src, 65, 48))).src, src);
  assert.deepEqual(E.render(f, g, { ...o, mode: "slide" }, auto, { wide: true }).src, src);
  const negative = E.render(f, g, { ...o, mode: "simple" }, auto, { wide: true });
  for (let i = 0; i < src.length; i += 4) assert.equal(negative.src[i], 65535 - src[i]);
  for (let turn = 0; turn < 4; turn++)
    for (let flip of [true, false]) {
      const geom = { ...g, turn, flip };
      const whole = E.render(f, geom, o, auto),
        parts = E.split(geom, 3, "x", 0);
      let offset = 0;
      for (const crop of parts) {
        const tile = E.render(f, { ...geom, crop }, o, auto);
        for (let y = 0; y < tile.h; y++) {
          const p = 4 * (offset + y * whole.w);
          assert.deepEqual(
            tile.src.slice(4 * y * tile.w, 4 * (y + 1) * tile.w),
            whole.src.slice(p, p + 4 * tile.w),
          );
        }
        offset += tile.w;
      }
      assert.equal(offset, whole.w);
    }
  const s = E.render(f, g, { ...o, mode: "mono" }, auto);
  for (let i = 0; i < s.src.length; i += 4) assert(s.src[i] === s.src[i + 1] && s.src[i] === s.src[i + 2]);
  assert.throws(() => E.valid(9000, 9000));
  assert.throws(() => E.split(g, 3, "y", 24));
  assert.throws(() => E.profile({ ...o, version: 1, tint: "bad" }));
  assert.deepEqual(E.profile({ ...o, version: 1 }), o);
  const repair = { ...f, src: f.src.slice().fill(40000) };
  const p = 4 * (10 * 65 + 15);
  repair.src.fill(0, p, p + 3);
  const fixed = E.render(repair, { ...g, spots: [[15, 10, 4]] }, { ...o, mode: "slide" }, auto, {
    wide: true,
  });
  assert.equal(fixed.src[p], 40000);
  const alpha = { src: new Uint8ClampedArray([0, 0, 0, 0, 123, 90, 0, 255]), w: 2, h: 1 };
  assert.deepEqual([...E.resize(alpha, 1, 1).src], [123, 90, 0, 128]);
  console.log(
    "TIFF, PNG16, polarity, orientation, strip splitting, monochrome, dust, profiles and bounds passed",
  );
}
tests().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
