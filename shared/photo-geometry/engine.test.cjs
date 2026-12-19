const E = require("./geometry.js"),
  assert = require("node:assert/strict");
const frame = (q, v = {}) => ({ ...E.defaults, q, ...v });
const w = 108,
  h = 81,
  img = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) img.data.set([x, y, (x * y) % 255, 255], 4 * (y * w + x));
const full = E.rect(0, 0, w, h);
assert.deepEqual(E.warp(img, frame(full), 0, true), img);
const q = E.rect(2, 3, 50, 60);
const pixel = (img, x, y) => Array.from(img.data.slice((img.width * y + x) * 4, (img.width * y + x) * 4 + 4));
for (const quality of [true, false]) {
  const out = E.warp(img, frame(q), 0, quality);
  assert.deepEqual(pixel(out, 0, 0), pixel(img, 2, 3));
  assert.deepEqual(pixel(out, 49, 59), pixel(img, 51, 62));
  const rotated = E.warp(img, frame(q, { turn: 1 }), 0, quality);
  assert.equal(rotated.width, 60);
  assert.equal(rotated.height, 50);
  assert.deepEqual(pixel(rotated, 0, 0), pixel(img, 2, 62));
  assert.deepEqual(pixel(rotated, 59, 49), pixel(img, 51, 3));
  const mirrored = E.warp(img, frame(q, { mirror: true }));
  assert.deepEqual(pixel(mirrored, 0, 0), pixel(img, 51, 3));
  const ink = E.warp(img, frame(q, { mode: "ink", cutoff: 75 }));
  assert(ink.data.every((n) => n === 0 || n === 255));
}
const adjusted = E.warp(img, frame(q, { trim: 10, aspect: 2, edge: 32 }));
assert.equal(adjusted.width, 32);
assert.equal(adjusted.height, 16);
const alpha = img.data.slice();
alpha[3] = 0;
alpha[0] = 255;
assert.equal(E.warp({ ...img, data: alpha }, frame(full, { edge: 54 }), 0, true).data[0], 1);
for (let i = 0; i < 1200; i++) {
  const a = E.rotate(E.rect(0, 0, 1500, 1100), (i - 600) / 15, 1500, 1100);
  const x = ((i * 19) % 107) / 107,
    y = ((i * 7) % 97) / 97;
  a[0][0] += 30;
  a[1][1] += 68;
  assert(E.valid(a, 1500, 1100));
  const m = E.projection(a),
    inv = E.inverse(m);
  for (const [k, pt] of E.rect(0, 0, 1, 1).entries()) assert(E.dist(E.at(m, ...pt), a[k]) < 1e-6);
  assert(E.dist(E.at(inv, ...E.at(m, x, y)), [x, y]) < 1e-8);
}
const grid = E.grid(106, 106, 2, 2, 2, 2);
assert.deepEqual(grid[3], E.rect(54, 54, 50, 50));
assert.equal(E.grid(1080, 1080, 10, 6, 2, 2).length, 60);
assert.throws(() => E.grid(400, 400, 10, 7, 0, 0));
assert.throws(() => E.grid(20, 20, 3, 2, 2, 8));
assert.deepEqual(E.detect({ ...img, data: new Uint8ClampedArray(img.data.length) }).quads, []);
const save = (frames) => JSON.stringify({ format: "photozone-frames-1", width: w, height: h, frames });
assert.deepEqual(E.restore(save([frame(q)]), 2 * w, 2 * h, false), [frame(E.scale(q, 2))]);
for (const problem of [
  frame(q, { turn: 4 }),
  frame(q, { color: 500 }),
  frame(q.slice().reverse()),
  frame(q, { trim: -1 }),
  frame(q, { mode: "bad" }),
  frame(E.rect(0, 0, 2, 3)),
]) {
  assert.throws(() => E.restore(save([problem]), w, h, false));
}
assert.throws(() => E.restore(save([frame(q), frame(q)]), w, h, false));
assert.throws(() => E.layout(full, frame(full, { edge: 16000 })));
console.log(
  "1,200 projective round trips, corner maps, exact crop, rotation, mirror, resize, transparency, grid and invalid plan checks passed",
);

const block = { width: 400, height: 400, data: new Uint8ClampedArray(400 * 400 * 4).fill(255) };
const points = E.rect(100, 100, 200, 200);
assert.equal(E.snap(block, points), null);
for (let y = 100; y < 300; y++)
  for (let x = 100; x < 300; x++) block.data.fill(0, (y * 400 + x) * 4, (y * 400 + x) * 4 + 3);
const snapped = E.snap(block, [
  [104, 96],
  [297, 100],
  [304, 304],
  [102, 298],
]);
assert.equal(snapped.hits, 4);
assert(snapped.q.every((p, i) => E.dist(p, points[i]) < 0.5));
console.log("Edge snapping and uniform background checks passed");
