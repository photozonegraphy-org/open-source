const R = require("./engine.js"),
  assert = require("node:assert/strict");
const close = (a, b) => assert(Math.abs(a - b) < 1e-7);
for (let n = 1; n <= 3000; n++) {
  const s = R.initial(Object.keys(R.looks)[n % 8]);
  const w = 1 + n,
    h = 10 + 3 * n,
    iw = w + 55,
    ih = h + 15;
  const g = R.geometry(w, h, iw, ih, s);
  close(g.left + g.width / 2, w / 2);
  close(g.top + g.height / 2, h / 2);
  close(g.width / g.height, iw / ih);
  assert(g.width >= w - 1e-8 && g.height >= h - 1e-8);
  close(g.a * 2, (w * s.width) / 100);
  close(g.b * 2, (h * s.height) / 100);
  close(g.x, (w * s.x) / 100);
  const t = n / 3000;
  close(R.opacity(t, s), t);
  s.invert = true;
  close(R.opacity(t, s), 1 - t);
  const [a, b] = R.dimensions(w, h, "1:1", 0);
  assert(a === b && a <= 4900);
  const [u, v] = R.input(iw, ih, "portrait");
  assert(u % 32 === 0 && v % 32 === 0 && u <= 768 && v <= 768);
}
const px = new Uint8Array(16);
px[7] = 255;
assert.deepEqual(R.bounds(px, 2, 2), { x: 0.5, y: 0, w: 0.5, h: 0.5 });
assert.deepEqual(R.input(300, 450, "subject"), [320, 320]);
console.log("3000 frame, placement, matte and canvas checks passed");

for (let n = -40; n <= 40; n++) {
  const s = R.initial();
  s.edge = n;
  for (const inverse of [true, false]) {
    s.invert = inverse;
    assert.equal(R.opacity(0, s), Number(inverse));
    assert.equal(R.opacity(1, s), Number(!inverse));
  }
}
