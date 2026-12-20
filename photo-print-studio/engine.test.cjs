"use strict";
const E = require("./engine.js"),
  assert = require("node:assert/strict");
const close = (a, b) => assert(Math.abs(a - b) < 0.000001, a + " vs " + b);
const first = E.plan(E.defaults, 1).pages[0];
assert.deepEqual(E.check(first, E.defaults), { w: 2100, h: 1500, valid: true });
let cases = 0;
for (let n = 0; n < 360; n++) {
  const s = {
    ...E.defaults,
    sw: 200 + (n % 33),
    sh: 290 + (n % 75),
    margin: 8 + (n % 19),
    overlap: n % 22,
    gap: n % 6,
    width: 95 + (n % 19),
    height: 58 + (n % 17),
    bleed: n % 8,
    border: n % 5,
    columns: (n % 5) + 1,
    rows: 1 + (n % 6),
  };
  const count = (n % 32) + 1;
  for (const mode of E.modes) {
    s.mode = mode;
    const poster = mode === "poster";
    const opts = poster ? { ...s, width: 300 + n * 2, height: 440 + n } : s;
    const plan = E.plan(opts, poster ? 1 : count);
    assert(plan.pages.length && plan.pages.length <= 120);
    const ids = [];
    for (const p of plan.pages) {
      assert(p.cells.length);
      if (p.tile) {
        const t = p.tile;
        assert(t.x >= s.margin - 1e-8 && t.y >= s.margin - 1e-8);
        if (t.row === 0) close(t.v, 0);
        if (t.col === 0) close(t.u, 0);
        if (t.row === t.ny - 1) close(t.v + t.h, opts.height);
        if (t.col === t.nx - 1) close(t.u + t.w, opts.width);
        if (t.col > 0) close(plan.pages[t.row * t.nx + t.col - 1].tile.u + t.w - t.u, s.overlap);
        if (t.row > 0) close(plan.pages[(t.row - 1) * t.nx + t.col].tile.v + t.h - t.v, s.overlap);
      }
      for (const c of p.cells) {
        ids.push(c.i);
        if (!p.tile) {
          assert(c.x >= -1e-8 && c.y >= -1e-8 && c.x + c.w <= p.w + 1e-8 && c.y + c.h <= p.h + 1e-8);
        }
        const f = { ...E.crop, w: 3456, h: 2304, rot: (n % 4) * 90, x: n % 101, y: 100 - (n % 101) };
        const { box, x, y, w, h, ppi, retained } = E.placement(c, opts, f);
        assert(
          x <= box.x + 1e-8 &&
            y <= box.y + 1e-8 &&
            x + w >= box.x + box.w - 1e-8 &&
            y + h >= box.y + box.h - 1e-8,
        );
        assert(ppi > 0 && retained > 0 && retained <= 1);
        const fit = E.placement(c, opts, { ...f, fit: "fit" });
        close(fit.retained, 1);
        if (mode === "print") {
          close(c.w, p.w - 2 * s.bleed);
          close(c.h, p.h - 2 * s.bleed);
        }
      }
    }
    if (mode === "contact" || mode === "print")
      assert.deepEqual(
        ids,
        Array.from({ length: count }, (_, i) => i),
      );
    if (mode === "copies") assert.equal(ids.length, plan.capacity * count);
    cases++;
  }
}
for (const extra of [
  { margin: -4 },
  { width: NaN },
  { mode: "invalid" },
  { rows: 1.3 },
  { paper: "invalid" },
  { mode: "poster", margin: 0 },
  { mode: "copies", copies: 99 },
  { mode: "poster", width: 2499, height: 2499 },
  { border: 80 },
])
  assert.throws(() => E.plan({ ...E.defaults, ...extra }, 1));
assert.throws(() => E.check({ w: 999, h: 1000 }, E.defaults));
const noApp = E.density(Uint8Array.of(255, 216, 255, 217), 360);
assert.equal(noApp[13], 1);
assert.equal(noApp[15], 104);
assert.deepEqual(E.density(noApp, 360), noApp);
console.log(cases + " layout cases passed including page coverage, overlaps, crop geometry and limits.");

for (let count = 1; count <= 32; count++) {
  const items = Array.from({ length: count }, (_, i) => ({
    ...E.crop,
    fit: "fit",
    w: 4000,
    h: 3000,
    rot: (i % 2) * 90,
  }));
  const s = { ...E.defaults, mode: "contact", caption: "name", band: 6, border: 1 };
  const grid = E.autoGrid(s, items);
  const out = E.plan({ ...s, ...grid }, count);
  assert.equal(out.pages.length, 1);
  assert.equal(out.pages[0].cells.length, count);
}
console.log("Automatic contact grids passed for 1 to 32 mixed orientations.");
const designs = require("./designs.js")(),
  unique = new Set();
for (let id = 0; id < designs.total; id++) {
  const t = designs.design(id);
  const layout = { ...E.defaults, ...t.config, border: 0 };
  const c = E.plan(layout, 1).pages[0].cells[0];
  const cfg = { ...layout, ...designs.scaled(t, c) };
  E.plan(cfg, 1);
  E.frame(c, cfg);
  unique.add(JSON.stringify(cfg));
}
assert.equal(unique.size, 7680);
console.log(unique.size, "distinct template configurations passed");
for (const [width, height] of [
  [1, 1],
  [110, 90],
  [1, 20],
  [30, 1],
]) {
  for (const [w, h] of [
    [60, 40],
    [40, 60],
    [40, 40],
  ]) {
    for (const offset of [0, 50, 100]) {
      const b = designs.logoBox(
        { x: 0, y: 0, w, h },
        { ...designs.defaults, plate: "dark", logoWidth: 85, logoX: offset, logoY: offset },
        { width, height },
      );
      assert(b.dx > 0 && b.dy > 0);
      assert(b.x >= b.pad && b.y >= b.pad && b.x + b.w + b.pad <= w + 1e-7 && b.y + b.h + b.pad <= h + 1e-7);
    }
  }
}
console.log("Logo bounds passed for 36 combinations");
