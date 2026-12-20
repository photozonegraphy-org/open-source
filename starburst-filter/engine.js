"use strict";
function burstEngine() {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const directions = Array.from({ length: 16 }, (_, j) => [
    Math.cos((j * Math.PI) / 8),
    Math.sin((j * Math.PI) / 8),
  ]);
  const median = (a) => a.sort((a, b) => a - b)[a.length >> 1];
  const defaults = () => ({
    rays: 6,
    angle: 17,
    length: 92,
    thickness: 1.6,
    glow: 38,
    fade: 56,
    secondary: 78,
    spectrum: 22,
    blend: 87,
    color: "source",
    tint: "#ffd79c",
    response: 68,
    limit: 23,
    threshold: 158,
    sensitivity: 64,
    min: 1.4,
    max: 18,
    round: 55,
    sky: 100,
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
        const star = {
          x,
          v,
          width,
          round,
          excess,
          peak,
          noise: sample.noise,
          rgb: [0, 1, 2].map((c) => Math.max(0, data[4 * pos + c] - bg[c])),
        };
        stars.push(star);
        const r = Math.max(2, Math.ceil(width * 0.85));
        for (let yy = Math.max(0, py - r); yy <= Math.min(h - 1, py + r); yy++)
          for (let xx = Math.max(0, px - r); xx <= Math.min(w - 1, px + r); xx++)
            if ((x - xx) ** 2 + (v - yy) ** 2 <= r * r) used[yy * w + xx] = 1;
        if (stars.length >= 20000) return stars;
      }
    return stars;
  }

  function select(catalog, s, h) {
    const disabled = new Set(s.disabled);
    const manual = s.manual.filter((p) => !disabled.has(p.id));
    if (!s.limit) return manual;
    const limit = 7 + ((100 - s.sensitivity) / 100) ** 2 * 106;
    const score = (p) => p.excess * Math.sqrt(p.width) * (0.4 + p.peak / 255);
    const ranked = catalog.filter(
      (p) =>
        p.peak >= s.threshold &&
        p.v < (h * s.sky) / 100 &&
        p.width >= s.min &&
        p.width <= s.max &&
        p.round >= s.round &&
        p.excess >= Math.max(limit, (6 - (3 * s.sensitivity) / 100) * p.noise),
    );
    ranked.sort((a, b) => score(b) - score(a));
    // Exclude after ranking so masking a star never lights a different one.
    return manual.concat(
      ranked
        .slice(0, s.limit)
        .filter(
          (p) =>
            !disabled.has(p.id) &&
            !manual.some((q) => Math.hypot(p.x - q.x, p.v - q.v) < Math.max(2, p.width * 0.6)),
        ),
    );
  }
  function style(p, s) {
    const strength = p.manual
      ? clamp(Math.sqrt(p.width / 5), 0.4, 1.45)
      : clamp((Math.sqrt(p.width / 7) * Math.sqrt(p.excess / 180) * p.peak) / 215, 0.14, 1.55);
    const f = 1 + ((strength - 1) * s.response) / 100;
    const rgb =
      s.color === "tint"
        ? s.tint
            .slice(1)
            .match(/../g)
            .map((c) => parseInt(c, 16))
        : s.color === "white"
          ? [255, 255, 255]
          : p.rgb;
    const peak = Math.max(...rgb);
    return {
      length: s.length * f,
      gain: s.blend * 0.01 * Math.min(1, f),
      rgb: rgb.map((v) => (peak ? 0.28 + (0.72 * v) / peak : 1)),
    };
  }
  // Rasterize one line in its dominant direction. This visits only a narrow band
  // around each ray, including fractional centers and angles near vertical.
  function draw({ width: w, height: h, data }, stars, s, scale = 1) {
    if (!s.blend) return;
    const unit = clamp(Math.min(w, h) / scale / 1100, 0.28, 2.5) * scale;
    const paint = (x, y, amount, r, g, b) => {
      if (x < 0 || x >= w || y < 0 || y >= h || amount < 0.001) return;
      const i = (y * w + x) * 4;
      data[i] += (255 - data[i]) * Math.min(1, amount * r);
      data[i + 1] += (255 - data[i + 1]) * Math.min(1, amount * g);
      data[i + 2] += (255 - data[i + 2]) * Math.min(1, amount * b);
    };
    for (const p of stars) {
      const { length, gain, rgb } = style(p, s),
        cx = (p.x + 0.5) * scale - 0.5,
        cy = (p.v + 0.5) * scale - 0.5;
      const radius = Math.max(0.7, p.width * scale * 0.38);
      const [r, g, b] = rgb;
      const halo = Math.min(96 * scale, Math.max(1, 0.14 * unit * length + radius));
      const extent = Math.ceil(3 * (s.glow ? Math.max(halo, radius) : radius));
      for (let y = Math.max(0, Math.floor(cy) - extent); y <= Math.min(h - 1, cy + extent); y++)
        for (let x = Math.max(0, Math.floor(cx) - extent); x <= Math.min(w - 1, cx + extent); x++) {
          const d = (x - cx) ** 2 + (y - cy) ** 2;
          const light =
            0.85 * Math.exp(-d / (2 * radius * radius)) +
            ((0.54 * s.glow) / 100) * Math.exp(-d / (2 * halo * halo));
          paint(x, y, light * gain, r, g, b);
        }
      for (let j = 0; j < s.rays / 2; j++) {
        const angle = ((s.angle + (360 * j) / s.rays) * Math.PI) / 180;
        const dx = Math.cos(angle),
          dy = Math.sin(angle),
          flip = Math.abs(dx) < Math.abs(dy);
        const a = flip ? dy : dx,
          beta = flip ? dx : dy,
          u = flip ? cy : cx,
          v = flip ? cx : cy;
        const len = length * unit * (j % 2 ? s.secondary / 100 : 1);
        if (len <= 0) continue;
        const sigma = Math.max(0.42, s.thickness * unit * 0.45),
          reach = Math.ceil((3.1 * sigma) / Math.abs(a));
        const strength = gain * Math.min(1, (s.thickness * unit) / 0.78);
        for (let k = Math.ceil(u - Math.abs(a) * len); k <= u + Math.abs(a) * len; k++) {
          const t = (k - u) / a,
            dist = Math.abs(t) / len,
            mid = v + t * beta;
          const light = strength * (1 - dist) ** (1 + s.fade / 24);
          if (light < 0.002) continue;
          const phase = dist * 18,
            amt = s.spectrum * 0.01 * Math.min(1, dist * 6);
          const cr = r * (1 - amt * 0.5 * (1 - Math.cos(phase))),
            cg = g * (1 - amt * 0.5 * (1 - Math.cos(phase - 2.094))),
            cb = b * (1 - amt * 0.5 * (1 - Math.cos(phase + 2.094)));
          for (let l = Math.ceil(mid - reach); l <= mid + reach; l++) {
            const q = ((l - mid) * a) / sigma;
            paint(flip ? l : k, flip ? k : l, light * Math.exp(-0.5 * q * q), cr, cg, cb);
          }
        }
      }
    }
  }
  // The light layer stores brightness on black. For transparent PNG, normalize
  // RGB by peak intensity so compositing over black recovers the same radiance.
  function finish(data, transparent) {
    for (let i = 0; i < data.length; i += 4) {
      const a = transparent ? Math.max(data[i], data[i + 1], data[i + 2]) : 255;
      data[i + 3] = a;
      if (a && a !== 255) for (let j = 0; j < 3; j++) data[i + j] = (data[i + j] * 255) / a;
    }
  }
  return { defaults, clamp, detect, select, style, draw, finish };
}
if (typeof module !== "undefined") module.exports = burstEngine;
