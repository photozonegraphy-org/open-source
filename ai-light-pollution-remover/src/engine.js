"use strict";
function glowEngine(weights) {
  const clamp = (x, hi = 1) => Math.max(0, Math.min(x, hi));
  const defaults = {
    mode: "ai",
    strength: 88,
    color: 90,
    uniform: 58,
    adaptive: true,
    protect: 75,
    smooth: 48,
    density: 16,
    floor: 7,
    star: 70,
    horizon: 100,
    feather: 1.2,
    skyEV: 1,
    edge: 0,
    ai: false,
    radius: 4,
    strokes: [],
    pins: [],
    ev: 0,
    contrast: 0,
    black: 0,
    sat: 100,
    temp: 0,
    tint: 0,
    stretch: 0,
    skyOnly: true,
    crop: null,
    output: null,
    ratio: "free",
    format: "png16",
    quality: 96,
  };
  function dense(x, W, b, activate) {
    return b.map((v, j) => {
      for (let k = 0; k < x.length; k++) v += x[k] * W[k][j];
      return activate ? Math.tanh(v) : v;
    });
  }
  function infer(low, mid, high) {
    const x = [
      ...low.map((v) => v / 128),
      ...mid.map((v, c) => (v - low[c]) / 24),
      ...high.map((v, c) => (v - low[c]) / 36),
    ].map((v) => clamp(v, 2));
    const [w, b, u, c, v, d] = weights;
    return dense(dense(dense(x, w, b, true), u, c, true), v, d, false);
  }
  function median(values) {
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[sorted.length >> 1] || 0;
  }
  function lum(c) {
    return 0.22 * c[0] + 0.71 * c[1] + 0.07 * c[2];
  }
  function bilinear(a, w, h, x, y) {
    x = clamp(x) * (w - 1);
    y = clamp(y) * (h - 1);
    const i = Math.floor(x),
      j = Math.floor(y),
      p = i + j * w,
      dx = x - i,
      dy = y - j,
      s = i < w - 1 ? 1 : 0,
      t = j < h - 1 ? w : 0;
    return (a[p] + dx * (a[p + s] - a[p])) * (1 - dy) + (a[p + t] + dx * (a[p + t + s] - a[p + t])) * dy;
  }
  function coverage(mask, x, y) {
    return mask ? bilinear(mask.sky, mask.w, mask.h, x, y) / 255 : 1;
  }
  // A pivoted solve for degree 1 or 2 fits, with a small penalty on curvature.
  function regress(samples, degree) {
    const size = degree === 1 ? 3 : 6;
    const mat = Array.from({ length: size }, () => new Float64Array(size + 3));
    for (const s of samples) {
      const p = s.row;
      for (let i = 0; i < size; i++) {
        const a = p[i] * s.weight;
        for (let j = 0; j < size; j++) mat[i][j] += a * p[j];
        for (let c = 0; c < 3; c++) mat[i][size + c] += a * s.glow[c];
      }
    }
    for (let i = 0; i < size; i++) mat[i][i] += i >= 3 ? 0.03 : 0.00001;
    for (let k = 0; k < size; k++) {
      let pivot = k;
      for (let i = k + 1; i < size; i++) if (Math.abs(mat[i][k]) > Math.abs(mat[pivot][k])) pivot = i;
      [mat[pivot], mat[k]] = [mat[k], mat[pivot]];
      const d = mat[k][k];
      for (let j = k; j < size + 3; j++) mat[k][j] /= d;
      for (let i = 0; i < size; i++) {
        if (i === k) continue;
        const f = mat[i][k];
        for (let j = k; j < size + 3; j++) mat[i][j] -= f * mat[k][j];
      }
    }
    return mat.map((a) => a.slice(size));
  }
  function terms(x, y) {
    x = 2 * x - 1;
    y = 2 * y - 1;
    return [1, x, y, x * x, y * y, x * y];
  }
  function evaluate(model, row) {
    const rgb = [0, 0, 0];
    for (let j = 0; j < model.length; j++) for (let c = 0; c < 3; c++) rgb[c] += row[j] * model[j][c];
    return rgb;
  }
  function estimate(frame, mask, o) {
    const { w, h, src } = frame,
      samples = [],
      wide = src.BYTES_PER_ELEMENT === 2,
      unit = wide ? 1 / 257 : 1;
    const nx = Math.max(5, Math.round((o.density * w) / Math.max(w, h))),
      ny = Math.max(5, Math.round((o.density * h) / Math.max(w, h)));
    function collect(x, y, pin) {
      const ch = [[], [], []];
      let cx = 0,
        cy = 0;
      for (let a = -5; a <= 5; a++)
        for (let b = -5; b <= 5; b++) {
          const u = x + a / (nx * (pin ? 24 : 11)),
            v = y + b / (ny * (pin ? 24 : 11));
          if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
          const k = (Math.floor(v * h) * w + Math.floor(u * w)) * 4;
          if (src[k + 3] * unit < 235 || coverage(mask, u, v) < 0.82) continue;
          if (mask?.exclude && bilinear(mask.exclude, mask.w, mask.h, u, v) > 35) continue;
          for (let c = 0; c < 3; c++) ch[c].push(src[k + c] * unit);
          cx += u;
          cy += v;
        }
      const n = ch[0].length;
      if (n < 36) return;
      for (const a of ch) a.sort((u, v) => u - v);
      const q = (p) => ch.map((a) => a[Math.floor(n * p)]);
      const low = q(0.25),
        mid = q(0.5),
        high = q(0.75);
      if (!pin && (lum(mid) < 1 || lum(low) > 224)) return;
      const pred = o.mode === "ai" ? infer(low, mid, high) : null;
      const prior = pred ? clamp(pred[3] * 2) : 1 / (1 + (lum(high) - lum(low)) ** 2 / 380);
      const base = pin ? 6 : 0.04 + 0.96 * Math.pow(prior, 1 + o.protect / 55);
      const glow = low.map((v, c) => (pred ? clamp(pred[c] * 128, Math.max(0, v - 1)) : v));
      x = cx / n;
      y = cy / n;
      samples.push({ x, y, glow, low, row: terms(x, y), base, weight: base, pin });
    }
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) collect((x + 0.5) / nx, (y + 0.5) / ny, false);
    for (const [x, y] of o.pins) collect(x, y, true);
    const size = 49,
      field = [0, 1, 2].map(() => new Float32Array(size * size)),
      base = [0, 0, 0];
    if (samples.length < 6) return { samples, field, size, base, weak: true };
    let model;
    for (let round = 0; round < 5; round++) {
      model = regress(samples, o.mode === "plane" || samples.length < 15 ? 1 : 2);
      const errors = samples.map((s) => {
        const pred = evaluate(model, s.row);
        s.residual = s.glow.map((v, c) => v - pred[c]);
        return Math.hypot(...s.residual);
      });
      const scale = Math.max(3, median(errors) * (2.9 - o.protect / 65));
      samples.forEach((s, i) => {
        const positive = lum(s.residual) > 0;
        s.weight = s.pin
          ? s.base
          : s.base / (1 + ((errors[i] / scale) * (positive ? 1 + o.protect / 120 : 1)) ** 2);
      });
    }
    const limit = [0, 1, 2].map((c) => {
      const a = samples.map((s) => s.glow[c]).sort((a, b) => a - b);
      base[c] = a[Math.floor(0.05 * a.length)];
      return a[Math.floor(0.96 * a.length)] + 10;
    });
    const local = o.mode === "ai" || o.mode === "local",
      radius = 0.048 + (0.19 * o.smooth) / 100;
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = i / (size - 1),
          y = j / (size - 1),
          value = evaluate(model, terms(x, y));
        if (local) {
          let sum = 0;
          const delta = [0, 0, 0];
          for (const s of samples) {
            const distance = ((x - s.x) ** 2 + (y - s.y) ** 2) / (radius * radius);
            if (distance > 16) continue;
            const wt = s.weight * Math.exp(-distance * 0.5);
            sum += wt;
            for (let c = 0; c < 3; c++) delta[c] += wt * s.residual[c];
          }
          for (let c = 0; c < 3; c++) value[c] += delta[c] / (sum + 0.03);
        }
        for (let c = 0; c < 3; c++) field[c][j * size + i] = clamp(value[c], limit[c]);
      }
    // Diffuse emission and foreground texture can bias a smooth fit. Estimate
    // confidence from spatial coherence, local variation and the dark-end level.
    const brightness = samples.map((s) => lum(s.low)).sort((a, b) => a - b);
    const level = (p) => brightness[Math.floor(brightness.length * p)];
    const rough = median(samples.map((s) => Math.abs(lum(s.residual))));
    const spread = Math.max(0, level(0.85) - level(0.15));
    const confidence = clamp(1.07 - rough / (spread * 0.58 + 8) - Math.max(0, level(0.1) - 35) / 155, 0.99);
    // Bright fields have little headroom to distinguish a diffuse subject from
    // an additive offset. Avoid a full sky subtraction in that regime.
    const headroom = clamp((164 - level(0.5)) / 84);
    const gain = Math.max(0.16, confidence) * (0.35 + 0.65 * headroom);
    const mono = samples.every((s) => s.low[0] === s.low[1] && s.low[1] === s.low[2]);
    return { samples, field, base, size, gain, mono, weak: false };
  }
  function corrector(mask, fit, o) {
    const { field, size, base } = fit;
    const strength = (o.strength / 100) * (o.adaptive ? (fit.gain ?? 1) : 1),
      neutral = fit.mono ? 0 : o.color / 100,
      retain = 1 - o.uniform / 100,
      sat = o.sat / 100,
      gain = 2 ** o.ev,
      slope = 2 ** (o.contrast / 100),
      stretch = o.stretch,
      norm = stretch ? 255 / Math.asinh(stretch) : 1,
      tune = [1 + o.temp * 0.004, 1 - o.tint * 0.004, 1 - o.temp * 0.004];
    const rgb = [0, 0, 0],
      d = [0, 0, 0],
      out = [0, 0, 0];
    const grade = o.ev || o.temp || o.tint || o.contrast || o.stretch || o.black || o.sat !== 100;
    return function pixel(r, g, b, x, y, layer) {
      rgb[0] = r;
      rgb[1] = g;
      rgb[2] = b;
      const sky = coverage(mask, x, y);
      if (layer === "mask") {
        out.fill(sky * 255);
        return out;
      }
      const highlights = clamp((lum(rgb) - 126) / 115);
      const alpha = sky * strength * (1 - o.star * 0.01 * highlights * highlights);
      for (let c = 0; c < 3; c++) {
        const value = bilinear(field[c], size, size, x, y);
        d[c] = Math.max(0, value - base[c] * retain);
      }
      const common = lum(d);
      for (let c = 0; c < 3; c++) {
        const removed = alpha * (common + (d[c] - common) * neutral);
        // Continuous shadow toe avoids a hard black cutoff.
        const v = rgb[c],
          k = o.floor + removed;
        const z = v >= k ? v - removed : (v * o.floor) / k;
        if (layer === "glow") out[c] = v - z;
        else out[c] = z;
      }
      if (!grade || layer === "glow") return out;
      const factor = o.skyOnly ? sky : 1;
      const l = lum(out);
      for (let c = 0; c < 3; c++) {
        const z = Math.max(0, (l + (out[c] - l) * sat - o.black) * gain * tune[c]);
        const v = stretch ? Math.asinh((z * stretch) / 255) * norm : z;
        out[c] += factor * (clamp((v - 48) * slope + 48, 255) - out[c]);
      }
      return out;
    };
  }

  // Resize after correction in source space. Each axis uses pixel-area
  // integration for reduction and linear interpolation for enlargement.
  function filters(start, length, count, fast) {
    const scale = length / count;
    return Array.from({ length: count }, (_, i) => {
      const a = i * scale,
        b = Math.min(length, (i + 1) * scale),
        p = (a + b) / 2;
      if (scale <= 1) {
        const v = clamp(p - 0.5, length - 1),
          k = Math.floor(v);
        return k === v ? [start + k, 1] : [start + k, 1 - (v - k), start + k + 1, v - k];
      }
      if (fast && scale > 1.8) return [start + Math.floor(p), 1];
      const out = [];
      for (let j = Math.floor(a); j < b; j++)
        out.push(start + j, (Math.min(j + 1, b) - Math.max(j, a)) / (b - a));
      return out;
    });
  }
  function render(frame, mask, fit, o, options = {}) {
    const { src, w, h } = frame;
    const { layer = "result", save = false, wide = false, limit = 1600, whole = false } = options;
    const [x0, y0, cw, ch] = whole ? [0, 0, w, h] : o.crop || [0, 0, w, h];
    const [ow, oh] = whole ? [cw, ch] : o.output || [cw, ch];
    if (
      ![x0, y0, cw, ch, ow, oh].every(Number.isInteger) ||
      Math.min(ow, oh, cw, ch) < 1 ||
      Math.min(x0, y0) < 0 ||
      cw + x0 > w ||
      ch + y0 > h ||
      ow * oh > 24000000 ||
      Math.max(ow, oh) > 16000
    )
      throw Error("Check crop and output size. Maximum 24 MP and 16,000 px per side.");
    const scale = save ? 1 : Math.min(1, limit / Math.max(ow, oh));
    const width = Math.max(1, Math.round(ow * scale)),
      height = Math.max(1, Math.round(oh * scale));
    const fast = !save && scale < 1 && (cw * ch > 1600000 || scale < 0.45);
    const cols = filters(x0, cw, width, fast),
      rows = filters(y0, ch, height, fast);
    const adjust = corrector(mask, fit, o),
      unit = src.BYTES_PER_ELEMENT === 2 ? 1 / 257 : 1;
    const ArrayType = wide ? Uint16Array : Uint8ClampedArray,
      range = wide ? 257 : 1;
    const data = new ArrayType(width * height * 4);
    const original = save ? null : new Uint8ClampedArray(data.length);
    const hist = new Uint32Array(256),
      oldHist = new Uint32Array(256);
    let delta = 0,
      clipped = 0,
      visible = 0;
    for (let y = 0, k = 0; y < height; y++) {
      const row = rows[y];
      for (let x = 0; x < width; x++, k += 4) {
        const col = cols[x];
        let a = 0,
          r = 0,
          g = 0,
          b = 0,
          red = 0,
          green = 0,
          blue = 0;
        for (let j = 0; j < row.length; j += 2)
          for (let i = 0; i < col.length; i += 2) {
            const u = col[i],
              v = row[j],
              idx = (v * w + u) * 4;
            const weight = (col[i + 1] * row[j + 1] * src[idx + 3] * unit) / 255;
            const R = src[idx] * unit,
              G = src[idx + 1] * unit,
              B = src[idx + 2] * unit;
            const result = adjust(R, G, B, (u + 0.5) / w, (v + 0.5) / h, layer);
            a += weight;
            r += result[0] * weight;
            g += result[1] * weight;
            b += result[2] * weight;
            red += R * weight;
            green += G * weight;
            blue += B * weight;
          }
        if (!a) continue;
        const f = range / a;
        data[k] = Math.round(r * f);
        data[k + 1] = Math.round(g * f);
        data[k + 2] = Math.round(b * f);
        data[k + 3] = Math.round(255 * range * a);
        if (!save) {
          original[k] = red / a;
          original[k + 1] = green / a;
          original[k + 2] = blue / a;
          original[k + 3] = a * 255;
          const l = clamp(Math.round((r * 0.22 + g * 0.71 + b * 0.07) / a), 255),
            old = clamp(Math.round((red * 0.22 + green * 0.71 + blue * 0.07) / a), 255);
          hist[l]++;
          oldHist[old]++;
          visible++;
          delta += old - l;
          if (l === 0 || l === 255) clipped++;
        }
      }
    }
    return {
      width,
      height,
      data,
      original,
      hist,
      oldHist,
      delta: delta / (visible || 1),
      clipped: clipped / (visible || 1),
      layer,
    };
  }
  return { defaults, estimate, corrector, render, coverage, infer };
}
if (typeof module !== "undefined") module.exports = glowEngine(require("./model.js")());
