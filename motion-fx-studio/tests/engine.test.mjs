import assert from "node:assert/strict";
import { phase, Hold, seeded, flight, pose, match } from "../engine.mjs";
for (const ending of ["return", "vanish", "reverse"]) {
  assert.equal(phase(0, ending), ending === "reverse" ? 1 : 0);
  assert.equal(phase(1, ending), ending === "vanish" ? 1 : 0);
}
assert.equal(phase(0.5, "return"), 1);
const timer = new Hold();
assert.equal(timer.update(true, 100, 600), 0);
assert.equal(timer.update(true, 400, 600), 0.5);
assert.equal(timer.update(false, 500, 600), 0);
assert.equal(timer.update(true, 600, 600), 0);
assert.equal(timer.update(true, 1200, 600), 1);
assert.equal(timer.update(true, 3000, 600), 0);
const mask = new Uint8Array(120 * 90);
for (let i = 0; i < mask.length; i++) mask[i] = i % 120 < 85 && i % 120 > 37 && i >= 120 * 3 ? 255 : 0;
for (const axis of ["up", "right", "down", "left", "radial"]) {
  const a = flight(mask, 120, 90, 123, axis, 220);
  assert.deepEqual(a, flight(mask, 120, 90, 123, axis, 220));
  for (const item of a.flock) {
    assert.equal(mask[Math.floor(item.y * 90) * 120 + Math.floor(item.x * 120)], 255);
    assert(item.delay >= 0 && item.delay < 0.55);
  }
}
const rng = seeded(124);
const h = Array.from({ length: 21 }, () => ({ x: rng(), y: rng() }));
const reference = pose([h], 1.5);
const moved = h.map((p) => ({ x: 0.3 + p.x * 0.56, y: 0.2 + p.y * 0.56 }));
assert(match([moved], 1.5, "custom", reference, 0.001));
assert(!match([moved, h], 1.5, "custom", reference, 0.1));
assert(!match([], 1, "palm", null, 0.2));
function hand(ext, x = 0.4) {
  const pts = Array.from({ length: 21 }, (_, i) => ({ x: x + 0.01 * Math.floor(i / 4), y: 0.6 }));
  pts[0] = { x, y: 0.8 };
  for (let j = 0; j < 4; j++) pts[8 + j * 4].y = ext[j] ? 0.38 : 0.68;
  return pts;
}
const palm = hand([1, 1, 1, 1]),
  two = hand([1, 1, 0, 0]),
  fist = hand([]);
assert(match([palm], 1, "palm"));
assert(match([two], 1, "two"));
assert(match([fist], 1, "fist"));
assert(!match([palm], 1, "fist"));
assert(!match([two], 1, "seal"));
assert(match([two, hand([1], 0.51)], 1, "seal"));
assert(!match([two, hand([1], 0.91)], 1, "seal"));
console.log("PASS timing, seeds, 1,100 masked launch positions, gesture holds, finger and custom poses");
