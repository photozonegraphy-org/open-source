"use strict";
function stereoEngine() {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const defaults = () => ({
    x: 0,
    y: 0,
    angle: 0,
    scale: 100,
    trim: 0,
    ratio: "native",
    mode: "red",
    sat: 100,
    balance: 0,
    band: 1,
    swap: false,
    delay: 320,
  });
  const modes = [
    "red",
    "mono",
    "half",
    "green",
    "amber",
    "parallel",
    "cross",
    "vertical",
    "rows",
    "columns",
    "left",
    "right",
    "wiggle",
  ];
  const limits = {
    x: [-25, 25],
    y: [-20, 20],
    angle: [-10, 10],
    scale: [85, 115],
    trim: [0, 40],
    sat: [0, 100],
    balance: [-50, 50],
    band: [1, 16],
    delay: [120, 1200],
  };
  const ratios = { native: 0, square: 1, classic: 1.5, wide: 16 / 9, portrait: 4 / 5, story: 9 / 16 };
  function validate(data) {
    const s = defaults();
    if (
      !data ||
      typeof data.swap !== "boolean" ||
      !modes.includes(data.mode) ||
      !Object.hasOwn(ratios, data.ratio)
    )
      throw Error("Invalid stereo settings.");
    for (const [k, [a, b]] of Object.entries(limits)) {
      const v = data[k];
      if (!Number.isFinite(v) || v < a || v > b || (["band", "delay"].includes(k) && !Number.isInteger(v)))
        throw Error("Invalid " + k + " setting.");
      s[k] = v;
    }
    return { ...s, mode: data.mode, ratio: data.ratio, swap: data.swap };
  }
  // Center the crop between both source centers. Bound the four corners in
  // each eye's coordinate system, including the inverse rotation and scale.
  function geometry(w, h, s) {
    const dx = (s.x * w) / 100,
      dy = (s.y * h) / 100,
      theta = (s.angle * Math.PI) / 180,
      z = s.scale / 100;
    const cos = Math.cos(theta),
      sin = Math.sin(theta),
      a = Math.abs(cos),
      b = Math.abs(sin);
    const aspect = ratios[s.ratio] || w / h;
    const rx = Math.abs(dx * cos + dy * sin),
      ry = Math.abs(dy * cos - dx * sin);
    const span = Math.min(
      (w - Math.abs(dx)) / aspect,
      h - Math.abs(dy),
      (w * z - rx) / (aspect * a + b),
      (h * z - ry) / (aspect * b + a),
    );
    const height = span * (1 - s.trim / 100);
    return { cx: (w + dx) / 2, cy: (h + dy) / 2, width: height * aspect, height, dx, dy, theta, z };
  }
  function layout(w, h, s, cap = 8192) {
    const g = geometry(w, h, s);
    const cols = ["parallel", "cross"].includes(s.mode) ? 2 : 1,
      rows = s.mode === "vertical" ? 2 : 1;
    const scale = Math.min(
      1,
      cap / Math.max(g.width * cols, g.height * rows),
      Math.sqrt(16e6 / (g.width * g.height * cols * rows)),
    );
    const W = Math.max(1, Math.floor(g.width * scale + 1e-7)),
      H = Math.max(1, Math.floor(g.height * scale + 1e-7));
    return { ...g, W, H, outWidth: W * cols, outHeight: H * rows };
  }
  function luma(d, i) {
    return (54 * d[i] + 183 * d[i + 1] + 19 * d[i + 2] + 128) >> 8;
  }
  function combine(a, b, w, s, mode = s.mode) {
    const gain = 2 ** (s.balance / 50),
      sat = s.sat / 100;
    for (let i = 0; i < a.length; i += 4) {
      const x = (i / 4) % w,
        y = Math.floor(i / (4 * w));
      const l = luma(a, i),
        r = luma(b, i);
      let take = 0;
      if (mode === "rows" || mode === "columns") take = Math.floor((mode === "rows" ? y : x) / s.band) % 2;
      for (let k = 0; k < 3; k++) {
        const A = a[i + k],
          B = b[i + k] * gain;
        let v;
        if (mode === "left") v = A;
        else if (mode === "right") v = B;
        else if (mode === "overlay") v = (A + B) * 0.5;
        else if (mode === "difference") v = Math.abs(A - B);
        else if (mode === "rows" || mode === "columns") v = take ? B : A;
        else {
          const left = mode === "green" ? k === 1 : mode === "amber" ? k !== 2 : k === 0;
          const f = mode === "mono" || (mode === "half" && left) ? 0 : sat;
          v = left ? l + (A - l) * f : (r + (b[i + k] - r) * f) * gain;
        }
        a[i + k] = v;
      }
      a[i + 3] = 255;
    }
    return a;
  }
  // Normalized patch correlation is invariant to affine brightness changes.
  // Discard ambiguous and low-texture patches before voting for vertical offset.
  function estimate(L, R, w, h) {
    if (Math.min(w, h) < 32) return null;
    const A = new Float32Array(w * h),
      B = new Float32Array(w * h);
    for (let i = 0; i < A.length; i++) {
      A[i] = luma(L, 4 * i);
      B[i] = luma(R, 4 * i);
    }
    const mx = Math.floor(w * 0.14),
      my = Math.floor(h * 0.07),
      votes = [];
    for (let j = 0; j < 5; j++)
      for (let k = 0; k < 7; k++) {
        const x = Math.round(5 + mx + ((w - 11 - 2 * mx) * k) / 6),
          y = Math.round(5 + my + ((h - 11 - 2 * my) * j) / 4);
        const offsets = [],
          ref = [];
        let sum = 0,
          sq = 0;
        for (let yy = -5; yy <= 5; yy += 2)
          for (let xx = -5; xx <= 5; xx += 2) {
            const i = (y + yy) * w + x + xx;
            offsets.push(i);
            ref.push(A[i]);
            sum += A[i];
            sq += A[i] ** 2;
          }
        const n = ref.length,
          energy = sq - (sum * sum) / n;
        if (energy < 25 * n) continue;
        for (let i = 0; i < n; i++) ref[i] -= sum / n;
        function corr(dx, dy) {
          let sum = 0,
            sq = 0,
            cross = 0;
          const shift = dy * w + dx;
          for (let i = 0; i < n; i++) {
            const v = B[offsets[i] + shift];
            sum += v;
            sq += v * v;
            cross += v * ref[i];
          }
          const den = sq - (sum * sum) / n;
          return den < 9 * n ? -1 : cross / Math.sqrt(den * energy);
        }
        let best = -1,
          bx = 0,
          by = 0;
        const scores = [];
        for (let dy = -my; dy <= my; dy++)
          for (let dx = -mx; dx <= mx; dx++) {
            const v = corr(dx, dy);
            scores.push(v);
            if (v > best) {
              best = v;
              bx = dx;
              by = dy;
            }
          }
        if (best < 0.72 || Math.abs(by) === my || Math.abs(bx) === mx) continue;
        let alt = -1;
        for (let i = 0; i < scores.length; i++) {
          if (
            Math.abs((i % (2 * mx + 1)) - mx - bx) > 2 ||
            Math.abs(Math.floor(i / (2 * mx + 1)) - my - by) > 2
          )
            alt = Math.max(alt, scores[i]);
        }
        if (best - alt < 0.035) continue;
        const sub = (a, b) => clamp((0.5 * (a - b)) / (a + b - 2 * best || 1), -0.5, 0.5);
        votes.push({
          x: bx + sub(corr(bx - 1, by), corr(bx + 1, by)),
          y: by + sub(corr(bx, by - 1), corr(bx, by + 1)),
        });
      }
    if (votes.length < 4) return null;
    const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
    const middle = median(votes.map((v) => v.y)),
      good = votes.filter((v) => Math.abs(v.y - middle) < 1.6);
    if (good.length < Math.max(4, 0.55 * votes.length)) return null;
    return {
      x: (-100 * median(good.map((v) => v.x))) / w,
      y: (-100 * median(good.map((v) => v.y))) / h,
      count: good.length,
    };
  }
  return { defaults, validate, limits, layout, geometry, combine, estimate, clamp };
}
if (typeof module !== "undefined") module.exports = stereoEngine;
