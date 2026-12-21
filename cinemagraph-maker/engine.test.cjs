const assert = require("node:assert/strict"),
  F = require("./engine");
const pts = F.timeline([4, 2, 2.4, 3]);
assert.deepEqual([...pts], [2, 2.4, 3, 4]);
assert.throws(() => F.timeline([0, 0]));
assert.throws(() => F.sample(pts, 5, 1, 0.1, 10));
assert.deepEqual(F.sample(pts, 5, 0, 3, 2), [0, 1, 2, 2, 3, 3]);
assert.deepEqual(F.size(3840, 2160, 1920), [1920, 1080]);
assert.deepEqual(F.point(50, 50, { left: 0, top: 0, width: 100, height: 100 }, 320, 160), [0.5, 0.5]);
assert.deepEqual(F.point(100, 25, { left: 0, top: 0, width: 100, height: 100 }, 320, 160), [1, 0]);
let n = 0;
for (let length = 2; length <= 144; length++) {
  for (const mode of ["repeat", "reverse", "bounce", "fade"])
    for (const fade of [5, 20, 45]) {
      const plan = F.sequence(length, mode, fade);
      assert(plan.length >= 2);
      assert(
        plan.every((p) => p.a >= 0 && p.a < length && p.b >= 0 && p.b < length && p.alpha >= 0 && p.alpha <= 1),
      );
      if (mode === "bounce") {
        assert.equal(plan.length, length * 2 - 2);
        assert(plan.every((v, i) => Math.abs(v.a - plan[(i + 1) % plan.length].a) === 1));
      }
      if (mode === "fade" && length > 2) {
        assert.equal(plan.at(-1).b, plan[0].a - 1);
        assert(plan.at(-1).alpha > 0);
      }
      if (mode === "reverse") assert.equal(plan[0].a, length - 1);
      n++;
    }
  for (const fps of [4, 8, 12, 15, 16, 20, 24, 30, 48]) {
    const times = F.delays(length, fps);
    assert(times.every((t) => t >= 20));
    assert(Math.abs(times.reduce((a, b) => a + b, 0) - (length * 1000) / fps) <= 5.001);
  }
}
console.log(n, "loop plans, timing, aspect ratio and coordinate tests passed");
