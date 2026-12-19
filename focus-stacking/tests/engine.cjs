const E = require("../src/engine.js"),
  codec = require("../src/codec.js")(),
  assert = require("node:assert/strict");
let state = 23;
const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
const make = (w, h, wide = false) => {
  const type = wide ? Uint16Array : Uint8ClampedArray,
    max = wide ? 65535 : 255;
  return { w, h, src: type.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? max : random() * max)) };
};
async function tests() {
  const f = make(261, 243, true);
  const identical = E.fuse([f, f], [E.identity(), E.identity()], E.setup(2, f.w, f.h), { wide: true });
  assert.deepEqual(identical.src, f.src);
  const decoded = await codec.decode(await codec.encode(identical.src, f.w, f.h));
  assert.deepEqual(decoded.src, f.src);
  const a = make(422, 348),
    b = make(422, 348),
    c = make(422, 348);
  const o = E.setup(3, a.w, a.h),
    frames = [a, b, c],
    ts = frames.map(E.identity);
  assert.throws(() => E.fuse(frames, ts, o, { bounds: [5, 5, 420, 330] }));
  assert.throws(() => E.resize(a, 12000, 15000));
  assert.throws(() => E.resize(a, 0, 30));
  const control = E.fuse(frames, ts, o);
  o.strokes.push({ id: 0, points: [0.1, 0.15, 0.9, 0.82], radius: 0.09 });
  const fixed = E.fuse(frames, ts, o);
  const at = (x, y) => 4 * (Math.floor(y * a.h) * a.w + Math.floor(x * a.w));
  const k = at(0.5, 0.5);
  assert.deepEqual(fixed.src.slice(k, k + 4), a.src.slice(k, k + 4));
  o.strokes.push({ id: -1, points: [0.5, 0.5], radius: 0.045 });
  const erased = E.fuse(frames, ts, o);
  assert.deepEqual(erased.src.slice(k, k + 4), control.src.slice(k, k + 4));
  o.frames[0].enabled = false;
  assert.equal(E.fuse(frames, ts, o).counts[0], 0);
  o.frames[2].enabled = false;
  assert.throws(() => E.fuse(frames, ts, o));
  o.frames.forEach((f) => (f.enabled = true));
  const t = [E.identity(), { ...E.identity(), x: 5.1, y: -2.6 }, { ...E.identity(), b: 0.018, a: 1.02 }];
  const common = E.common(a.w, a.h, t, o.frames);
  for (const m of t)
    for (const x of [common[0], common[0] + common[2] - 1])
      for (const y of [common[1], common[1] + common[3] - 1]) {
        const cx = (a.w - 1) / 2,
          cy = (a.h - 1) / 2;
        assert(Math.abs(m.a * (x - cx) - m.b * (y - cy) + m.x) <= cx);
        assert(Math.abs(m.b * (x - cx) + m.a * (y - cy) + m.y) <= cy);
      }
  const cropTests = 12;
  for (const method of ["hybrid", "gradient", "laplace", "hard"]) {
    const params = {
      ...o,
      method,
      radius: method === "hard" ? 16 : 5,
      feather: method === "laplace" ? 0 : 6,
      sharp: 42,
      ev: -0.1,
    };
    const full = E.fuse(frames, t, params);
    for (let test = 0; test < cropTests; test++) {
      const x = Math.floor(random() * 355),
        y = Math.floor(random() * 300);
      const tile = E.fuse(frames, t, params, { bounds: [x, y, 64, 48] });
      for (let j = 0; j < 48; j++) {
        const start = ((y + j) * a.w + x) * 4;
        for (let i = 0; i < 64 * 4; i++)
          assert(Math.abs(tile.src[j * 256 + i] - full.src[start + i]) <= 1, method + " seam");
      }
    }
  }
  const hard = E.fuse(frames, t, { ...o, method: "hard", feather: 0, strokes: [] });
  const sources = frames.map((f, i) => E.sourceImage(f, t[i], [0, 0, f.w, f.h]));
  for (let k = 0; k < hard.src.length; k += 196)
    assert(
      sources.some(
        (s) => s[k] === hard.src[k] && s[k + 1] === hard.src[k + 1] && s[k + 2] === hard.src[k + 2],
      ),
    );
  const map = E.fuse(frames, t, o, { layer: "map" });
  const discrete = E.resize(map, 139, 107, true);
  const colors = frames.map((_, i) => parseInt(E.color(i).slice(1), 16));
  for (let k = 0; k < discrete.src.length; k += 4)
    assert(colors.includes(discrete.src[k] * 65536 + discrete.src[k + 1] * 256 + discrete.src[k + 2]));
  const alpha = { w: 2, h: 1, src: new Uint8ClampedArray([0, 255, 0, 0, 255, 0, 0, 255]) };
  assert.deepEqual([...E.resize(alpha, 1, 1).src], [255, 0, 0, 128]);
  const clear = make(42, 42);
  clear.src.fill(0);
  assert.equal(E.fuse([clear, clear], ts.slice(0, 2), E.setup(2, 42, 42)).used, 0);
  console.log("16-bit, alpha, bounds, common area, masks, exclusion and 48 native tile tests passed");
}
tests().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
