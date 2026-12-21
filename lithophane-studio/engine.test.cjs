const assert = require("node:assert/strict"),
  L = require("./engine.js");
const input = { width: 3, height: 3, data: new Float32Array([1, 0.9, 0.6, 0.8, 0.5, 0.3, 0.2, 0.1, 0]) };
const base = {
  width: 102,
  shape: "flat",
  angle: 90,
  pitch: 0.5,
  min: 0.8,
  max: 3.2,
  border: 0,
  contrast: 1,
  brightness: 0,
  gamma: 1,
};
function check(m) {
  const { tri, vertices: v } = m,
    n = v.length / 3;
  const edges = new Map();
  let volume = 0;
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i],
      b = tri[i + 1],
      c = tri[i + 2];
    const j = a * 3,
      k = b * 3,
      l = c * 3;
    const ax = v[k] - v[j],
      ay = v[k + 1] - v[j + 1],
      az = v[k + 2] - v[j + 2];
    const bx = v[l] - v[j],
      by = v[l + 1] - v[j + 1],
      bz = v[l + 2] - v[j + 2];
    const x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx;
    assert.ok(Math.hypot(x, y, z) > 0);
    volume += (v[j] * x + v[j + 1] * y + v[j + 2] * z) / 6;
    for (const [u, w] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      assert.ok(u !== w && u < n && w < n);
      const key = Math.min(u, w) * n + Math.max(u, w);
      const sign = u < w ? 1 : -1;
      if (edges.has(key)) {
        assert.equal(edges.get(key), -sign);
        edges.set(key, 0);
      } else edges.set(key, sign);
    }
  }
  for (const e of edges.values()) assert.equal(e, 0);
  assert.ok(volume > 0);
  return { volume, chi: n - edges.size + tri.length / 3 };
}
function test() {
  let n = 0;
  for (const shape of ["flat", "arc", "tube"])
    for (const width of [40, 102, 300])
      for (const angle of [15, 120, 240])
        for (const pair of [false, true])
          for (const border of [0, 10])
            for (const aspect of [0.25, 1, 4]) {
              const s = { ...base, shape, width, angle, pair, border };
              const p = L.plan(s, aspect, 34),
                v = L.thickness(s, p, input);
              assert.equal(v.length, p.count);
              for (const t of v) assert.ok(t > s.min - 0.0001 && t < s.max + 0.0001);
              const m = L.build(s, p, v);
              assert.deepEqual(L.bounds(p, v), { min: m.min, max: m.max });
              assert.equal(m.tri.length, 3 * p.faces);
              assert.equal(check(m).chi, shape === "tube" ? 0 : 2);
              const bytes = L.stl(m);
              assert.equal(bytes.byteLength, 84 + 50 * p.faces);
              assert.equal(new DataView(bytes).getUint32(80, true), p.faces);
              n++;
            }
  const p = L.plan(base, 1),
    v = L.thickness(base, p, input);
  assert.ok(Math.abs(v[0] - 0.8) < 0.001 && Math.abs(v.at(-1) - 3.2) < 0.001);
  assert.ok(Math.abs(L.thickness({ ...base, invert: true }, p, input)[0] - 3.2) < 0.001);
  const m = L.build(base, p, v.fill(2));
  assert.ok(Math.abs(check(m).volume - base.width ** 2 * 2) < 0.01);
  for (const item of [{ min: 4 }, { width: 0 }, { pitch: 0 }, { angle: 400 }, { border: 20 }])
    assert.throws(() => L.plan({ ...base, ...item }, 1));
  console.log(n + " closed meshes, edge winding, topology, volume, thickness and STL checks passed");
}
if (require.main === module) test();
module.exports = check;
