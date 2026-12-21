const R = require("./engine.js"),
  assert = require("node:assert/strict");
for (let n = 1; n <= 3000; n++) {
  const w = (n % 15) + 1,
    h = (n % 13) + 1,
    mask = new Uint8Array(w * h),
    seeds = [];
  for (let i = 1; i <= 6; i++) {
    const j = (n * i * 7 + i * i) % mask.length;
    mask[j] = 1;
    seeds.push([j % w, Math.floor(j / w)]);
  }
  const d = R.distance(mask, w, h);
  for (let i = 0; i < d.length; i++)
    assert.equal(d[i], Math.min(...seeds.map(([x, y]) => ((i % w) - x) ** 2 + (Math.floor(i / w) - y) ** 2)));
  const p = R.sheet(
    Object.keys(R.papers)[n % 4],
    n % 3 === 0,
    15 + (n % 106),
    3 + (n % 23),
    n % 16,
    [
      { width: (n % 70) + 1, height: 70 },
      { width: 80, height: 40 },
    ],
    true,
  );
  assert.equal(p.slots.length, p.capacity);
  for (const t of p.slots) {
    assert(t.x >= 2.9999 && t.y >= 2.9999 && t.x + t.width <= p.w - 2.9999 && t.y + t.height <= p.h - 2.9999);
    assert(t.width <= t.side + 0.0001 && t.height <= t.side + 0.0001);
  }
}
const hole = Uint8Array.from("0000001110010100111000000", Number);
R.fillHoles(hole, 5, 5);
assert.equal(hole[12], 1);
assert.equal(hole[24], 0);
assert.equal(R.sheet("A4", false, 50, 10, 4, [], true).capacity, 15);
console.log("3000 outline distance and print geometry cases passed");

assert.deepEqual([...R.largest([255, 0, 255, 0, 0, 255, 0, 0, 255], 3, 3)], [0, 0, 1, 0, 0, 1, 0, 0, 1]);
assert.deepEqual([...R.largest([0, 0, 0, 0], 2, 2)], [0, 0, 0, 0]);
