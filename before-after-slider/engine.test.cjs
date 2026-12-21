"use strict";
const assert = require("node:assert/strict"),
  B = require("./engine.js");
const pair = [
  { width: 800, height: 600 },
  { width: 640, height: 960 },
];
assert.deepEqual(B.dimensions("Before", pair, 1200), [1200, 900]);
assert.deepEqual(B.dimensions("After", pair, 1200), [800, 1200]);
assert.deepEqual(B.dimensions("9:16", pair, 1920, true), [1080, 1920]);
assert.throws(() => B.dimensions("invalid", pair, 100));
const same = [
  { x: 10, y: 30 },
  { x: 10, y: 30 },
];
assert.throws(() => B.align(same, same, B.identity(), 100, 80));
let seed = 17;
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
for (let i = 0; i < 2000; i++) {
  const w = 300 + random() * 1300,
    h = 300 + random() * 1300;
  const source = [
    { x: 0.15 * w, y: 0.23 * h },
    { x: 0.83 * w, y: 0.64 * h },
  ];
  const o = {
    scale: 0.45 + random(),
    angle: random() * 360 - 180,
    x: random() * 0.32 - 0.16,
    y: random() * 0.32 - 0.16,
    fit: "Cover",
  };
  const t = random() * 2 * Math.PI,
    scale = 0.5 + random() * 0.9;
  function transform(p) {
    const X = p.x - w / 2,
      Y = p.y - h / 2;
    return {
      x: w * 0.46 + scale * (Math.cos(t) * X - Math.sin(t) * Y),
      y: h * 0.4 + scale * (Math.sin(t) * X + Math.cos(t) * Y),
    };
  }
  const target = source.map(transform),
    next = B.align(target, source, o, w, h);
  for (const p of [
    { x: random() * w, y: random() * h },
    { x: w / 2, y: h / 2 },
  ]) {
    const a = transform(B.project(p, o, w, h)),
      b = B.project(p, next, w, h);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-8);
  }
  const settings = { hold: random() * 0.3, ease: i % 2 ? "Linear" : "Smooth" };
  assert.equal(B.phase(0, settings), 0);
  assert.equal(B.phase(0.5, settings), 1);
  const p = random();
  assert.ok(Math.abs(B.phase(p, settings) - B.phase(1 - p, settings)) < 1e-10);
}
console.log("2,000 alignment and loop cases passed");
