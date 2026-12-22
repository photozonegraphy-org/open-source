const H = require("./engine.js"),
  assert = require("node:assert/strict");
const opts = { ...H.defaults, contrast: 100 };
for (const shape of ["round", "line", "square", "diamond"]) {
  let prev = -1;
  for (let i = 0; i <= 100; i++) {
    const t = i / 100,
      r = H.radius(shape, t);
    assert(r > prev);
    prev = r;
    const area =
      shape === "square"
        ? 4 * r * r
        : shape === "line"
          ? 2 * r
          : shape === "diamond"
            ? r < 0.5
              ? 2 * r * r
              : 1 - 2 * (1 - r) ** 2
            : Math.PI * r * r - (r > 0.5 ? 4 * (r * r * Math.acos(0.5 / r) - 0.5 * Math.sqrt(r * r - 0.25)) : 0);
    assert(Math.abs(area - t) < 0.00013);
  }
}
const cm = { ...opts, mode: "process" };
for (const [pixel, inks] of [
  [
    [1, 0, 0, 1],
    [0, 1, 1, 0],
  ],
  [
    [0, 0, 0, 1],
    [0, 0, 0, 1],
  ],
  [
    [1, 1, 1, 1],
    [0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  [
    [0, 0, 0, 0.5],
    [0, 0, 0, 0.5],
  ],
]) {
  assert.deepEqual(
    inks.map((_, i) => H.amount(pixel, cm, i)),
    inks,
  );
}
const src = H.prepare({ width: 2, height: 1, data: [255, 0, 0, 255, 0, 0, 255, 0] });
assert.deepEqual(src.sample(0, 0, 500), [1, 0, 0, 0.5]);
assert.deepEqual(src.sample(240, 0, 12), [0, 0, 0, 0]);
for (const [w, h] of [
  [1, 1],
  [12, 7],
  [28, 200],
  [60, 3],
  [5, 13],
]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i++) data[i] = i % 4 === 3 ? 255 : (i * 57) % 256;
  const src = H.prepare({ width: w, height: h, data });
  for (const preset of Object.values(H.presets)) {
    for (const density of [24, 43, 72, 90, 120]) {
      const job = H.screen(src, { ...H.defaults, ...preset, density });
      for (const p of job.plates) assert(p.coverage >= 0 && p.coverage <= 1);
      const svg = H.render(null, job, w, h);
      assert(!/NaN|Infinity|image|data:/.test(svg));
      assert.equal((svg.match(/<g /g) || []).length, job.plates.length);
    }
  }
}
console.log("404 area checks, 200 screen layouts, alpha, color separations and SVG passed");
