const E = require("../src/engine.js"),
  assert = require("node:assert/strict"),
  codec = require("../src/codec.js")();
let seed = 72;
function random() {
  return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function sample(w, h, wide = false) {
  const Type = wide ? Uint16Array : Uint8ClampedArray,
    max = wide ? 65535 : 255;
  const src = Type.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? max : Math.round(random() * max)));
  return { src, w, h };
}
async function test() {
  const f = sample(48, 32),
    s = E.estimate(f),
    d = { ...E.defaults, manual: true, angle: 42, repair: 12, sharp: 22, chroma: 25, clarity: 9, light: 48 };
  const run = (o, m = null, r = {}) => E.render(f, m, s, { ...d, ...o }, r);
  assert.deepEqual(run({ strength: 0 }).data, f.src);
  const empty = { values: new Uint8Array(12), w: 4, h: 3 };
  assert.deepEqual(run({}, empty).data, f.src);
  assert.deepEqual(run({ output: [96, 64] }, empty).data, run({ strength: 0, output: [96, 64] }).data);
  assert.deepEqual(run({}).data, run({}, null, { save: true }).data);
  let orient = {
      ...d,
      crop: [4, 3, 32, 20],
      output: [64, 40],
      ratio: "4:3",
      strokes: [{ mode: "protect", radius: 0.05, points: [0.5, 0.25, 0.125, 0.5] }],
    },
    current = f;
  const initial = structuredClone(orient);
  const positions = new Set();
  for (const action of [
    "right",
    "right",
    "right",
    "right",
    "horizontal",
    "right",
    "right",
    "right",
    "right",
    "horizontal",
    "vertical",
    "vertical",
    "left",
    "right",
  ]) {
    const o = E.orientSettings(orient, current.w, current.h, action);
    const next = E.reorient(current, orient, o);
    assert.deepEqual(E.reorient(f, d, o), next);
    assert.deepEqual(E.reorient(next, o, orient), current);
    const [x, y, cw, ch] = o.crop;
    assert(x >= 0 && y >= 0 && cw + x <= next.w && ch + y <= next.h);
    assert.deepEqual(o.output, [cw * 2, ch * 2]);
    const [px, py] = o.strokes[0].points;
    assert(px * next.w >= x && px * next.w <= x + cw && py * next.h >= y && py * next.h <= y + ch);
    positions.add(o.turn + ":" + o.mirror);
    current = next;
    orient = o;
  }
  assert.equal(positions.size, 8);
  assert.deepEqual(orient, initial);
  assert.deepEqual(current, f);
  const raw = f.src.slice();
  for (const k of [
    "refine",
    "deblur",
    "angle",
    "damping",
    "repair",
    "sharp",
    "threshold",
    "clarity",
    "halo",
    "light",
    "highlights",
    "shadows",
    "chroma",
    "black",
    "white",
    "sat",
    "ev",
    "contrast",
    "temp",
    "tint",
    "vibrance",
    "mono",
  ]) {
    const v = k === "mono" ? true : k === "ev" ? 1 : d[k] === 100 ? 50 : d[k] === 0 ? 20 : 0;
    assert.notDeepEqual(run({ [k]: v }).data, run({}).data, k);
  }
  assert.deepEqual(raw, f.src);
  for (const crop of [
    [0, 0, 0, 8],
    [1, 0, 48, 30],
    [0, 0, 4.1, 4],
    [-1, 1, 2, 3],
  ])
    assert.throws(() => run({ crop }));
  for (const output of [
    [0, 8],
    [1, 16001],
    [8000, 4000],
    [NaN, 2],
  ])
    assert.throws(() => run({ output }));
  assert.throws(() => run({}, null, { tile: [45, 0, 4, 8] }));
  for (const wide of [false, true]) {
    const frame = sample(63, 53, wide),
      stats = E.estimate(frame);
    const result = E.render(frame, null, stats, { ...d, strength: 0 }, { wide, save: true });
    assert.deepEqual(result.data, frame.src);
    const blob = await codec.encode(result.data, 63, 53);
    if (wide) assert.deepEqual((await codec.decode(blob)).src, frame.src);
  }
  const photo = sample(418, 358);
  for (const shape of ["line", "arc", "double", "adaptive"]) {
    const fit = E.estimate(photo),
      o = {
        ...d,
        shape,
        blind: shape === "adaptive",
        angle: 172,
        length: 31,
        crop: [15, 12, 389, 329],
        output: [480, 400],
      };
    const area = [133, 164, 179, 84];
    const slice = E.render(photo, null, fit, o, { tile: area });
    const full = E.render(photo, null, E.estimate(photo), o, { save: true });
    for (let i = 0; i < 84; i++) {
      const offset = ((164 + i) * 480 + 133) * 4;
      assert.deepEqual(slice.data.subarray(i * 716, (i + 1) * 716), full.data.subarray(offset, offset + 716));
    }
  }
  const flat = sample(240, 250);
  flat.src.fill(255);
  const stats = E.estimate(flat);
  assert.equal(stats.motion.score, 0);
  assert.deepEqual(E.render(flat, null, stats, E.defaults).data, flat.src);
  assert.deepEqual(E.render(flat, null, stats, { ...E.defaults, blind: true }).data, flat.src);
  const alpha = { src: new Uint8ClampedArray([255, 0, 0, 0, 0, 255, 0, 255]), w: 2, h: 1 };
  const center = E.render(alpha, null, E.estimate(alpha), { ...d, strength: 0, output: [1, 1] });
  assert.deepEqual(Array.from(center.data), [0, 255, 0, 128]);
  const transparent = sample(48, 48);
  for (let i = 3; i < transparent.src.length; i += 4) transparent.src[i] = 0;
  assert(!E.render(transparent, null, E.estimate(transparent), d).data.some((v) => v));
  for (let i = 0; i < 240; i++) {
    const crop = [
      Math.floor(random() * 7),
      Math.floor(random() * 6),
      1 + Math.floor(random() * 40),
      1 + Math.floor(random() * 26),
    ];
    const output =
      i % 3 === 0
        ? crop.slice(2).map((n) => n * 2)
        : [1 + Math.floor(random() * 81), 1 + Math.floor(random() * 53)];
    const [w, h] = output,
      dx = Math.floor(random() * w),
      dy = Math.floor(random() * h);
    const tile = [dx, dy, w - dx, h - dy];
    const o = {
      crop,
      output,
      ev: random() * 6 - 3,
      sat: random() * 200,
      autoNoise: false,
      noise: random() * 26,
      mono: i % 4 === 0,
      sharp: random() * 150,
    };
    const mask = { values: Uint8Array.from({ length: 15 }, () => random() * 255), w: 5, h: 3 };
    const layer = ["result", "mask", "clipping", "difference"][i % 4],
      wide = i % 5 === 0;
    const full = run(o, mask, { layer, wide, save: true }),
      view = run(o, mask, { layer, wide, tile });
    assert.equal(full.data.length, 4 * w * h);
    for (let j = 0; j < tile[3]; j++) {
      const start = 4 * ((dy + j) * w + dx);
      assert.deepEqual(
        view.data.subarray(4 * j * tile[2], 4 * (j + 1) * tile[2]),
        full.data.subarray(start, start + 4 * tile[2]),
        "Inspect at 100%, case " + i,
      );
    }
  }
  console.log("Control, precision, mask, alpha, bounds and 240 viewport comparisons passed");
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
