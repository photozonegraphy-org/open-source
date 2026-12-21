const assert = require("node:assert/strict");
const {
  spinFrame,
  spinSequence,
  spinFormat,
  spinCenter,
  spinPosition,
  spinMove,
  spinEncodeText,
} = require("./engine.js");
let total = 0;
for (let n = 2; n <= 72; n++)
  for (const reverse of [false, true])
    for (const bounce of [false, true]) {
      for (const start of [0, n - 1, Math.floor(n / 2)]) {
        const order = spinSequence(n, start, reverse, bounce);
        assert.equal(new Set(order).size, n);
        assert.equal(order[0], start);
        assert.equal(order.length, bounce ? 2 * n - 2 : n);
        assert.equal(spinFrame(order, 1), order[0]);
        for (let i = 0; i < order.length; i++) {
          assert.equal(spinFrame(order, (i + 0.5) / order.length), order[i]);
          const delta = Math.abs(order[i] - order[(i + 1) % order.length]);
          assert.ok(delta === 1 || delta === n - 1);
        }
        total++;
      }
    }
for (const alpha of [0, 255])
  for (let i = 0; i < 24; i++) {
    const data = new Uint8ClampedArray(100 * 100 * 4).fill(alpha);
    for (let y = 30; y < 80; y++)
      for (let x = 10 + i; x < 50 + i; x++) {
        const k = 4 * (y * 100 + x);
        data[k] = 200;
        data[k + 1] = 20;
        data[k + 2] = 10;
        data[k + 3] = 255;
      }
    assert.deepEqual(spinCenter(data, 100, 100, 30), { x: (30 + i) / 100, y: 0.55 });
  }
assert.equal(spinCenter(new Uint8ClampedArray(400), 10, 10, 20), null);
assert.deepEqual(spinPosition({ width: 100, height: 200 }, 300, 300, "fit", 1), [150, 300]);
assert.deepEqual(spinPosition({ width: 100, height: 200 }, 300, 300, "fill", 1), [300, 600]);
assert.deepEqual(spinFormat(480, 16 / 9), [480, 270]);
assert.deepEqual(spinMove([1, 2, 3], 2, 0), [3, 1, 2]);
const label = "</script> & test";
assert.equal(JSON.parse(spinEncodeText(label)), label);
assert.ok(!spinEncodeText(label).includes("<"));
console.log(total + " playback sequences and 48 backdrop alignment cases passed");
