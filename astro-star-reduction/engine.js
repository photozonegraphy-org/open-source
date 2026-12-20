"use strict";
function starEngine() {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const directions = Array.from({ length: 16 }, (_, j) => [
    Math.cos((j * Math.PI) / 8),
    Math.sin((j * Math.PI) / 8),
  ]);
  const median = (a) => a.sort((a, b) => a - b)[a.length >> 1];
  const defaults = () => ({
    shrink: 38,
    dim: 22,
    halo: 12,
    blend: 100,
    sensitivity: 64,
    min: 1.4,
    max: 16,
    round: 55,
    sky: 100,
    bright: 0,
    disabled: [],
    manual: [],
  });
  function detect({ width: w, height: h, data }, progress = () => {}) {
    const y = new Uint8Array(w * h);
    for (let i = 0; i < y.length; i++) {
      const p = i * 4;
      y[i] = data[p + 3] < 128 ? 0 : (data[p] * 54 + data[p + 1] * 183 + data[p + 2] * 19 + 128) >> 8;
    }
    const bins = Array.from({ length: 256 }, () => []);
    // Keep a bounded pool of local maxima ranked by contrast with the surrounding field.
    let total = 0,
      floor = 7;
    for (let row = 2; row < h - 2; row++) {
      if (row % 256 === 0) progress((0.4 * row) / h);
      for (let x = 2, k = row * w + 2; x < w - 2; x++, k++) {
        const v = y[k];
        if (
          v < floor ||
          v <= y[k - 1] ||
          v < y[k + 1] ||
          v <= y[k - w] ||
          v < y[k + w] ||
          v <= y[k - w - 1] ||
          v <= y[k - w + 1] ||
          v < y[k + w + 1] ||
          v < y[k + w - 1]
        )
          continue;
        const dx = Math.min(12, x, w - 1 - x),
          dy = w * Math.min(12, row, h - 1 - row);
        const contrast = Math.round(v - (y[k - dx] + y[k + dx] + y[k - dy] + y[k + dy]) * 0.25);
        if (contrast < floor) continue;
        const shoulder = (y[k - 1] + y[k + 1] + y[k - w] + y[k + w]) * 0.25;
        if (shoulder < v - contrast * 0.86) continue;
        bins[contrast].push(k);
        total++;
        if (total > 90000) {
          while (floor < 255 && !bins[floor].length) floor++;
          if (floor === 255) {
            bins[255].pop();
            total--;
          } else {
            total -= bins[floor].length;
            bins[floor++] = [];
          }
        }
      }
    }
    const stars = [],
      used = new Uint8Array(w * h);
    const at = (x, y) => clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1);
    function ring(x, v, r) {
      const ids = directions.map(([a, b]) => at(x + a * r, v + b * r));
      const values = ids.map((k) => y[k]),
        base = median(values);
      return { ids, base, noise: median(values.map((g) => Math.abs(g - base))) };
    }
    let done = 0;
    for (let score = 255; score >= floor; score--)
      for (const pos of bins[score]) {
        if (++done % 1024 === 0) progress(0.4 + (0.6 * done) / total);
        if (used[pos]) continue;
        const px = pos % w,
          py = Math.floor(pos / w),
          peak = y[pos];
        let sample = ring(px, py, 12);
        if (peak - sample.base < 7) continue;
        // Estimate the center including flat cores, then measure opposed half-height crossings.
        let x = px,
          v = py;
        for (const r of [2, 4, 8, 12]) {
          if (r >= 8 && y[at(x + r * 0.48, v)] < sample.base + 0.28 * (peak - sample.base)) break;
          let sum = 0,
            sx = 0,
            sy = 0;
          for (let j = Math.max(0, Math.round(v) - r); j <= Math.min(h - 1, Math.round(v) + r); j++)
            for (let i = Math.max(0, Math.round(x) - r); i <= Math.min(w - 1, Math.round(x) + r); i++) {
              const m = Math.max(0, y[j * w + i] - (sample.base + 0.45 * (peak - sample.base)));
              sx += i * m;
              sy += j * m;
              sum += m;
            }
          if (sum) {
            x = Math.round((1e4 * sx) / sum) / 1e4;
            v = Math.round((1e4 * sy) / sum) / 1e4;
          }
        }
        if (used[at(x, v)]) continue;
        function shape(base) {
          const half = (peak + base) * 0.5;
          const radii = directions.map(([a, b]) => {
            let prev = peak;
            for (let d = 1; d <= 16; d++) {
              const xx = x + a * d,
                yy = v + b * d;
              if (xx < 0 || xx > w - 1 || yy < 0 || yy > h - 1) return 20;
              const ix = Math.floor(xx),
                iy = Math.floor(yy),
                fx = xx - ix,
                fy = yy - iy,
                n = iy * w + ix;
              const val =
                (y[n] * (1 - fx) + y[n + 1] * fx) * (1 - fy) + (y[n + w] * (1 - fx) + y[n + w + 1] * fx) * fy;
              if (val <= half) return d - 1 + clamp((prev - half) / (prev - val || 1), 0, 1);
              prev = val;
            }
            return 20;
          });
          const diameters = radii
            .slice(0, 8)
            .map((a, j) => a + radii[j + 8])
            .sort((a, b) => a - b);
          return {
            width: (diameters[3] + diameters[4]) / 2,
            round: Math.round((100 * diameters[1]) / diameters[6]),
          };
        }
        const initial = shape(sample.base);
        if (initial.width < 1.15 || initial.width > 24 || initial.round < 30) continue;
        sample = ring(x, v, Math.max(4, initial.width * 1.65));
        const excess = peak - sample.base;
        if (excess < 7 || excess < sample.noise * 3) continue;
        const { width, round } = shape(sample.base);
        if (width < 1.2 || width > 24 || round < 32 || Math.hypot(x - px, v - py) > width * 0.65) continue;
        if (Math.min(x, v, w - 1 - x, h - 1 - v) < width * 0.72) continue;
        const bg = [0, 1, 2].map((c) => median(sample.ids.map((k) => data[4 * k + c])));
        const star = { x, v, width, round, bg, excess, peak, noise: sample.noise };
        stars.push(star);
        const r = Math.max(2, Math.ceil(width * 0.85));
        for (let yy = Math.max(0, py - r); yy <= Math.min(h - 1, py + r); yy++)
          for (let xx = Math.max(0, px - r); xx <= Math.min(w - 1, px + r); xx++)
            if ((x - xx) ** 2 + (v - yy) ** 2 <= r * r) used[yy * w + xx] = 1;
        if (stars.length >= 20000) return stars;
      }
    return stars;
  }
  function include(p, s, h) {
    if (p.manual) return true;
    const limit = 7 + Math.pow((100 - s.sensitivity) / 100, 2) * 106;
    return (
      p.v < (h * s.sky) / 100 &&
      p.width >= s.min &&
      p.width <= s.max &&
      p.round >= s.round &&
      p.excess >= Math.max(limit, (6 - (3 * s.sensitivity) / 100) * p.noise) &&
      (!s.bright || p.peak < s.bright)
    );
  }
  function select(catalog, s, h) {
    const disabled = new Set(s.disabled);
    return catalog.concat(s.manual).filter((p) => !disabled.has(p.id) && include(p, s, h));
  }
  // Apply a radial gain to positive local signal only. A Gaussian profile contracts without a flat eroded center.
  function apply({ data, width: w, height: h }, stars, s, mode = "result", ox = 0, oy = 0) {
    const mask = new Uint8Array(w * h),
      shrink = 1 / (1 - s.shrink / 100) ** 2 - 1;
    // A protected star keeps its core even where a second reduction footprint overlaps it.
    for (const p of s.locked || []) {
      const r = Math.max(1.5, p.width),
        x = p.x - ox,
        v = p.v - oy;
      for (let j = Math.max(0, Math.ceil(v - r)); j <= Math.min(h - 1, Math.floor(v + r)); j++) {
        const span = Math.sqrt(Math.max(0, r * r - (j - v) ** 2));
        const start = Math.max(0, Math.ceil(x - span)),
          stop = Math.min(w, Math.floor(x + span) + 1);
        if (stop > start) mask.fill(255, j * w + start, j * w + stop);
      }
    }
    for (const p of stars) {
      const radius = p.width * 1.9,
        x = p.x - ox,
        v = p.v - oy;
      if (x + radius < 0 || v + radius < 0 || x - radius >= w || v - radius >= h) continue;
      const x0 = Math.max(0, Math.floor(x - radius)),
        x1 = Math.min(w - 1, Math.ceil(x + radius));
      const y0 = Math.max(0, Math.floor(v - radius)),
        y1 = Math.min(h - 1, Math.ceil(v + radius));
      const f = p.width * p.width;
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          const r2 = ((i - x) ** 2 + (j - v) ** 2) / f;
          if (r2 > 3.61) continue;
          const n = j * w + i,
            k = n * 4;
          if (data[k + 3] === 0 || mask[n] === 255) continue;
          const taper = clamp((1.9 - Math.sqrt(r2)) / 0.85, 0, 1);
          const edge = taper * taper * (3 - 2 * taper);
          const loss =
            (((1 -
              (1 - s.dim / 100) *
                Math.exp(-2.77258872 * r2 * shrink) *
                (1 - (s.halo / 100) * Math.min(1, r2 * 2))) *
              s.blend) /
              100) *
            edge;
          const gain = Math.round(254 * loss);
          if (gain <= mask[n]) continue;
          // Where footprints meet, take the strongest reduction without compounding gains.
          const amount = (gain - mask[n]) / (255 - mask[n]);
          let changed = false;
          for (let c = 0; c < 3; c++) {
            const old = data[k + c];
            const value = old - Math.round(amount * Math.max(0, old - p.bg[c]));
            if (old !== value) changed = true;
            data[k + c] = value;
          }
          if (changed) mask[n] = gain;
        }
    }
    if (mode === "mask")
      for (let i = 0; i < mask.length; i++) {
        data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = mask[i] === 255 ? 0 : mask[i];
        data[i * 4 + 3] = 255;
      }
    return data;
  }
  return { clamp, defaults, detect, include, select, apply };
}
if (typeof module !== "undefined") module.exports = starEngine;
