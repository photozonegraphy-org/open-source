"use strict";
const assert = require("node:assert/strict"),
  E = require("./engine.js");
const pixel = [255, 60, 30, 255],
  opts = { layers: 8, colors: 8, mode: "flat" };
assert.equal(E.build(1, 1, [0, 0, 0, 0], opts), null);
assert.equal(E.build(1, 1, [255, 255, 255, 255], { ...opts, white: 245 }), null);
assert.throws(() => E.build(1, 1, pixel, { ...opts, mode: "map" }));
assert.throws(() => E.build(129, 1, [], opts));
const pair = [...pixel, 0, 255, 0, 255];
const mono = E.build(2, 1, pair, { ...opts, mode: "map" }, [0, 0, 0, 255, 255, 255, 255, 255]);
assert.deepEqual([...mono.z], [1, 8]);
const reverse = E.build(
  2,
  1,
  pair,
  { ...opts, mode: "map", invert: true },
  [0, 0, 0, 255, 255, 255, 255, 255],
);
assert.deepEqual([...reverse.z], [8, 1]);
let seed = 21;
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed >>> 24;
}
function validate(m) {
  const bytes = Buffer.from(E.vox(m)),
    u = (i) => bytes.readUInt32LE(i);
  assert.equal(u(4), 150);
  assert.equal(u(16), bytes.length - 20);
  assert.deepEqual([u(32), u(36), u(40)], [m.w, m.d, m.h]);
  assert.equal(u(56), m.count);
  const chunk = 60 + 4 * m.count;
  assert.equal(bytes.toString("ascii", chunk, chunk + 4), "RGBA");
  assert.equal(chunk + 12 + 1024, bytes.length);
  const used = new Set();
  let area = 0;
  for (let i = 60; i < chunk; i += 4) {
    const x = bytes[i],
      y = bytes[i + 1],
      z = bytes[i + 2],
      id = bytes[i + 3];
    const pos = (m.h - 1 - z) * m.w + x;
    assert(x < m.w && y < m.d && z < m.h && m.d - y <= m.z[pos]);
    assert.equal(m.index[pos], id);
    const k = chunk + 12 + 4 * (id - 1);
    const rgb = m.colors[id - 1];
    for (let c = 0; c < 3; c++) assert.equal(bytes[k + c], rgb[c]);
    const key = x + y * 256 + z * 65536;
    used.add(key);
    area += 6;
    for (const offset of [1, 256, 65536]) if (used.has(key - offset) || used.has(key + offset)) area -= 2;
  }
  assert.equal(used.size, m.count);
  const mesh = Buffer.from(E.glb(m)),
    len = mesh.readUInt32LE(12),
    start = len + 28;
  assert.equal(mesh.readUInt32LE(8), mesh.length);
  const spec = JSON.parse(mesh.toString("utf8", 20, len + 20));
  assert.equal(spec.buffers[0].byteLength, mesh.length - start);
  const count = spec.accessors[0].count;
  assert.equal(count * 1.5, spec.accessors[3].count);
  const coord = (i, k) => mesh.readFloatLE(start + 36 * i + k * 4);
  let measured = 0;
  for (let j = 0; j < count; j += 4) {
    const [a, b, c] = [0, 1, 2].map((k) => coord(j + 1, k) - coord(j, k));
    const [d, e, f] = [0, 1, 2].map((k) => coord(j + 3, k) - coord(j, k));
    const dot = (b * f - c * e) * coord(j, 3) + (c * d - a * f) * coord(j, 4) + (a * e - b * d) * coord(j, 5);
    assert(dot > 0);
    measured += dot;
    for (const [r, idx] of [0, 1, 2, 0, 2, 3].entries())
      assert.equal(mesh.readUInt32LE(start + 36 * count + 6 * j + 4 * r), j + idx);
  }
  assert.equal(measured, area);
}
validate(mono);
validate(reverse);
for (let i = 0; i < 240; i++) {
  const w = 1 + (rand() % 20),
    h = 1 + (rand() % 20),
    p = Uint8Array.from({ length: 4 * w * h }, rand);
  const m = E.build(w, h, p, {
    ...opts,
    mode: "light",
    layers: 1 + (rand() % 48),
    colors: 2 + (rand() % 254),
    alpha: rand(),
    invert: i % 2,
  });
  if (m) validate(m);
}
const max = E.build(128, 128, new Uint8Array(128 * 128 * 4).fill(255), { ...opts, layers: 48 });
assert.equal(max.count, 786432);
validate(max);
console.log(
  "Voxel coordinates, colors, surface areas, normals and binary layouts passed. 240 random grids plus boundary cases.",
);
