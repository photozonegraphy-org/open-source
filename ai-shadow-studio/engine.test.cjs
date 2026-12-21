const R = require("./engine.js"),
  assert = require("node:assert/strict");
const close = (a, b) => assert(Math.abs(a - b) < 1e-7);
for (let n = 1; n <= 3000; n++) {
  const w = n * 2,
    h = n + 5;
  const s = R.initial(),
    b = { x: 0.05, y: 0.19, w: 0.8, h: 0.55 };
  const g = R.geometry(w, h, w, h, b, s);
  close(g.left + g.width * (b.x + b.w / 2), g.cx);
  close(g.top + g.height * (b.y + b.h), g.foot);
  s.dx = (n % 301) - 150;
  s.dy = (n % 221) - 110;
  const [a, v, x, y, k, l] = R.projection(g, s);
  close(k - x * g.span, g.cx + (g.span * s.dx) / 100);
  close(l - y * g.span, g.ground + (g.span * s.dy) / 100);
  const dims = R.dimensions(w, h, "1:1", 0);
  assert(dims[0] === dims[1] && dims[0] <= 4900);
  const [u, j] = R.input(w, h, "portrait");
  assert(u % 32 === 0 && j % 32 === 0 && u <= 768 && j <= 768);
  const t = n / 3000;
  close(R.opacity(t, s), t);
  s.invert = true;
  close(R.opacity(t, s), 1 - t);
}
assert.equal(R.bounds(new Uint8Array(16), 2, 2), null);
const px = new Uint8Array(16);
px[7] = 255;
assert.deepEqual(R.bounds(px, 2, 2), { x: 0.5, y: 0, w: 0.5, h: 0.5 });
assert.deepEqual(R.input(300, 450, "subject"), [320, 320]);
console.log("3000 projection, placement, matte and canvas checks passed");

for (let n = -40; n <= 40; n++) {
  const s = R.initial();
  s.edge = n;
  for (const inverse of [true, false]) {
    s.invert = inverse;
    assert.equal(R.opacity(0, s), Number(inverse));
    assert.equal(R.opacity(1, s), Number(!inverse));
  }
}
