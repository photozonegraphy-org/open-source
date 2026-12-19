"use strict";
function filmEngine() {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const controls = {
    curve: ["Density response", -100, 100, 1, 0],
    lift: ["Brightness", -60, 60, 1, 0],
    contrast: ["Contrast", -80, 80, 1, 0],
    shadow: ["Shadows", -100, 100, 1, 0],
    high: ["Highlights", -100, 100, 1, 0],
    fade: ["Black lift", 0, 40, 1, 0],
    warmth: ["Warmth", -100, 100, 1, 0],
    tint: ["Tint", -100, 100, 1, 0],
    sat: ["Saturation", 0, 200, 1, 100],
    red: ["Red response", 40, 180, 1, 100],
    green: ["Green response", 40, 180, 1, 100],
    blue: ["Blue response", 40, 180, 1, 100],
    trim: ["Ignore edges (%)", 0, 30, 1, 6],
    tail: ["Clip tails (%)", 0, 4, 0.1, 0.4],
  };
  const defaults = () => ({
    mode: "color",
    base: null,
    dense: null,
    gain: [1, 1, 1],
    ...Object.fromEntries(Object.entries(controls).map(([key, v]) => [key, v[4]])),
  });
  function profile(data) {
    if (!data || data.version !== 1 || !["color", "mono", "simple", "slide", "print"].includes(data.mode))
      throw Error("Choose a Film Negative Lab settings file.");
    const o = defaults();
    o.mode = data.mode;
    for (const [id, [name, min, max]] of Object.entries(controls)) {
      const v = data[id];
      if (!Number.isFinite(v) || v < min || v > max) throw Error("Invalid setting for " + name);
      o[id] = v;
    }
    for (const id of ["base", "dense", "gain"]) {
      const v = data[id];
      if (!v && v === null && id !== "gain") continue;
      if (
        !Array.isArray(v) ||
        v.length !== 3 ||
        !v.every((n) => Number.isFinite(n) && (id === "gain" ? n >= 0.25 && n <= 4 : n >= 0 && n <= 1))
      )
        throw Error("Check saved " + id + " values.");
      o[id] = v.slice();
    }
    return o;
  }
  function valid(w, h) {
    if (![w, h].every((n) => Number.isInteger(n) && n >= 1 && n <= 16000) || w * h > 24000000)
      throw Error("Use dimensions up to 24 MP and 16,000 pixels per side.");
  }
  const maxOf = (f) => (f.src.BYTES_PER_ELEMENT === 2 ? 65535 : 255);
  function analyze(frame, crop, o) {
    const [x, y, w, h] = crop,
      max = maxOf(frame);
    const mx = Math.floor((o.trim * w) / 100),
      my = Math.floor((o.trim * h) / 100);
    const hist = [0, 1, 2].map(() => new Uint32Array(4096));
    const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 400000)));
    let n = 0;
    for (let j = y + my; j < y + h - my; j += step)
      for (let i = x + mx; i < x + w - mx; i += step) {
        const p = (j * frame.w + i) * 4;
        if (!frame.src[p + 3]) continue;
        for (let c = 0; c < 3; c++) hist[c][Math.round((frame.src[p + c] * 4095) / max)]++;
        n++;
      }
    if (!n) throw Error("No visible pixels in the analysis area. Check the crop and ignored edges.");
    function percentile(a, tail) {
      let k = Math.floor((n - 1) * tail);
      for (let i = 0; i < a.length; i++) if ((k -= a[i]) < 0) return i / 4095;
      return 1;
    }
    let weak = false;
    const base = [],
      dense = [];
    for (let c = 0; c < 3; c++) {
      let a = percentile(hist[c], o.tail / 100),
        b = percentile(hist[c], 1 - o.tail / 100);
      if (b - a < 0.025) {
        weak = true;
        const mid = (b + a) / 2;
        a = Math.max(0, mid - 0.025);
        b = Math.min(1, mid + 0.025);
      }
      base.push(b);
      dense.push(a);
    }
    return { base, dense, weak };
  }
  // Use normalized log transmission between the clear film and dense image endpoints.
  // Build lookup tables at the source precision, keeping floats through the color stage.
  function tables(auto, o, max) {
    const simple = o.mode === "simple",
      positive = o.mode === "slide",
      print = o.mode === "print";
    const base = o.base || auto.base,
      dense = o.dense || auto.dense;
    const lut = [],
      k = o.curve * 0.028,
      divisor = Math.expm1(k);
    for (let c = 0; c < 3; c++) {
      const a = new Float32Array(max + 1),
        b = base[c] + 0.008,
        d = dense[c] + 0.008;
      if (!positive && !simple && !print && b - d < 0.005)
        throw Error(
          "The clear film must be brighter than the dense area in all channels. Reset the samples or choose another spot.",
        );
      const log = Math.log(b / d),
        exponent = o[["red", "green", "blue"][c]] / 100;
      for (let i = 0; i <= max; i++) {
        let value = positive ? i / max : simple ? 1 - i / max : clamp(Math.log(b / (i / max + 0.008)) / log);
        if (print) {
          const lo = auto.dense[c],
            hi = Math.max(lo + 0.08, auto.base[c]);
          value = (0.35 * i) / max + 0.65 * clamp((i / max - lo) / (hi - lo));
        }
        if (k) value = Math.expm1(value * k) / divisor;
        a[i] = value ** exponent * o.gain[c];
      }
      lut.push(a);
    }
    return lut;
  }
  function sample(f, x, y, r = 3) {
    const list = [[], [], []],
      max = maxOf(f);
    for (let j = Math.max(0, y - r); j <= Math.min(f.h - 1, y + r); j++)
      for (let i = Math.max(0, x - r); i <= Math.min(f.w - 1, x + r); i++) {
        const k = 4 * (f.w * j + i);
        if (f.src[k + 3]) for (let c = 0; c < 3; c++) list[c].push(f.src[k + c] / max);
      }
    if (!list[0].length) throw Error("Sample a visible part of the scan.");
    return list.map((a) => a.sort((a, b) => a - b)[a.length >> 1]);
  }
  function neutral(rgb, o, auto) {
    const lut = tables(auto, { ...o, gain: [1, 1, 1] }, 65535);
    const values = rgb.map((v, c) => lut[c][Math.round(65535 * v)]);
    if (Math.min(...values) < 0.035 || Math.max(...values) > 0.97)
      throw Error("Pick a neutral midtone away from clipped shadows or highlights.");
    const mean = values.reduce((a, b) => a + b) / 3;
    return values.map((v) => clamp(mean / v, 0.25, 4));
  }
  function size(crop, turn) {
    return turn % 2 ? [crop[3], crop[2]] : crop.slice(2);
  }
  // Continuous edge coordinates, with pixel centers at i + 0.5.
  function locate(x, y, { crop: [l, t, w, h], turn, flip }) {
    if (flip) x = (turn % 2 ? h : w) - x;
    switch (turn) {
      case 1:
        return [l + y, t + h - x];
      case 2:
        return [l + w - x, t + h - y];
      case 3:
        return [l + w - y, t + x];
      default:
        return [l + x, t + y];
    }
  }
  function rect(a, b) {
    const x = Math.round(Math.min(a[0], b[0])),
      y = Math.round(Math.min(a[1], b[1]));
    return [x, y, Math.round(Math.max(a[0], b[0])) - x, Math.round(Math.max(a[1], b[1])) - y];
  }
  function split(g, count, axis, gap) {
    const [w, h] = size(g.crop, g.turn);
    if (!Number.isInteger(count) || count < 2 || count > 12 || !Number.isInteger(gap) || gap < 0)
      throw Error("Choose 2–12 frames and a whole pixel gap.");
    const len = axis === "x" ? w : h,
      step = (len + gap) / count;
    if (step - gap < 16) throw Error("Reduce the gap or choose fewer frames.");
    return Array.from({ length: count }, (_, i) => {
      const a = Math.round(i * step),
        b = Math.round((i + 1) * step) - gap;
      const horizontal = axis === "x";
      return rect(
        locate(horizontal ? a : 0, horizontal ? 0 : a, g),
        locate(horizontal ? b : w, horizontal ? h : b, g),
      );
    });
  }
  // Reconstruct small dust spots from a ring outside each mark.
  function repairs(f, spots) {
    const max = maxOf(f),
      out = new Map();
    for (const [x, y, r] of spots) {
      const ring = [];
      for (let j = 0; j < 24; j++) {
        const angle = (j * Math.PI) / 12,
          xx = Math.round(x + (r + 1.5) * Math.cos(angle)),
          yy = Math.round(y + (r + 1.5) * Math.sin(angle));
        if (xx < 0 || xx >= f.w || yy < 0 || yy >= f.h) continue;
        const k = (yy * f.w + xx) * 4;
        if (f.src[k + 3]) ring.push([xx, yy, k]);
      }
      if (!ring.length) continue;
      for (let j = Math.max(0, y - r); j <= Math.min(f.h - 1, y + r); j++)
        for (let i = Math.max(0, x - r); i <= Math.min(f.w - 1, x + r); i++) {
          const mix = clamp((r + 0.5 - Math.hypot(i - x, j - y)) / Math.max(1, r * 0.25));
          if (!mix) continue;
          const p = 4 * (j * f.w + i),
            v = [0, 0, 0];
          let sum = 0;
          for (const [xx, yy, k] of ring) {
            const weight = 1 / ((i - xx) ** 2 + (j - yy) ** 2 + 1) ** 2;
            sum += weight;
            for (let c = 0; c < 3; c++) v[c] += weight * f.src[k + c];
          }
          out.set(
            p,
            v.map((z, c) => clamp(Math.round((z / sum) * mix + f.src[p + c] * (1 - mix)), 0, max)),
          );
        }
    }
    return out;
  }
  function render(f, g, o, auto, options = {}) {
    const [sw, sh] = size(g.crop, g.turn);
    const [x, y, w, h] = options.region || [0, 0, sw, sh];
    const [width, height] = options.dims || [w, h];
    valid(width, height);
    const [l, t, cw, ch] = g.crop;
    if (l < 0 || t < 0 || l + cw > f.w || t + ch > f.h || x < 0 || y < 0 || x + w > sw || y + h > sh)
      throw Error("Crop is outside this scan.");
    const max = maxOf(f),
      wide = options.wide,
      range = wide ? 65535 : 255;
    const lut = tables(auto, o, max),
      src = wide ? new Uint16Array(width * height * 4) : new Uint8ClampedArray(width * height * 4);
    const before = options.preview ? new Uint8ClampedArray(src.length) : null;
    const patch = g.spots.length ? repairs(f, g.spots) : null;
    const warm = o.warmth * 0.003,
      tint = o.tint * 0.002,
      sat = o.mode === "mono" ? 0 : o.sat / 100;
    const contrast = 1 + o.contrast / 100,
      fade = o.fade / 100;
    const ax = locate(x, y, g),
      bx = locate(x + w, y, g),
      by = locate(x, y + h, g);
    const dx = (bx[0] - ax[0]) / width,
      dy = (bx[1] - ax[1]) / width,
      ex = (by[0] - ax[0]) / height,
      ey = (by[1] - ax[1]) / height;
    for (let j = 0, p = 0; j < height; j++) {
      const u = ax[0] + (j + 0.5) * ex,
        v = ax[1] + (j + 0.5) * ey;
      for (let i = 0; i < width; i++, p += 4) {
        const q = 4 * (Math.floor(v + (i + 0.5) * dy) * f.w + Math.floor(u + (i + 0.5) * dx));
        if (before) for (let c = 0; c < 4; c++) before[p + c] = (f.src[q + c] * 255) / max;
        const fix = patch?.get(q);
        let r = lut[0][fix ? fix[0] : f.src[q]],
          a = lut[1][fix ? fix[1] : f.src[q + 1]],
          b = lut[2][fix ? fix[2] : f.src[q + 2]];
        r *= 1 + warm + tint;
        a *= 1 - tint;
        b *= 1 - warm + tint;
        const light = 0.2126 * r + 0.7152 * a + 0.0722 * b,
          mid = clamp(light);
        const adjusted =
          light + 4 * mid * (1 - mid) * (0.004 * o.lift + 0.005 * (o.shadow * (1 - mid) + o.high * mid));
        const v0 = ((adjusted - 0.5) * contrast + 0.5) * (1 - fade) + fade;
        const factor = contrast * (1 - fade) * sat;
        src[p] = Math.round(clamp(v0 + (r - light) * factor) * range);
        src[p + 1] = Math.round(clamp(v0 + (a - light) * factor) * range);
        src[p + 2] = Math.round(clamp(v0 + (b - light) * factor) * range);
        src[p + 3] = Math.round((f.src[q + 3] * range) / max);
      }
    }
    return { src, w: width, h: height, before };
  }
  function weights(length, count) {
    const scale = length / count;
    return Array.from({ length: count }, (_, i) => {
      const start = i * scale,
        end = Math.min(length, (i + 1) * scale);
      if (scale <= 1) {
        const center = clamp((start + end - 1) / 2, 0, length - 1),
          j = Math.floor(center);
        return j === center ? [j, 1] : [j, 1 - center + j, j + 1, center - j];
      }
      const row = [];
      for (let j = Math.floor(start); j < end; j++)
        row.push(j, (Math.min(end, j + 1) - Math.max(start, j)) / (end - start));
      return row;
    });
  }
  function resize(frame, w, h, discrete = false) {
    if (
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      Math.min(w, h) < 1 ||
      w * h > 24000000 ||
      Math.max(w, h) > 16000
    )
      throw Error("Output is limited to 24 MP and 16,000 px per side.");
    if (w === frame.w && h === frame.h) return frame;
    const data = frame.src,
      src = new data.constructor(w * h * 4);
    if (discrete) {
      for (let y = 0, k = 0; y < h; y++)
        for (let x = 0; x < w; x++, k += 4) {
          const p =
            4 * (Math.floor(((y + 0.5) * frame.h) / h) * frame.w + Math.floor(((x + 0.5) * frame.w) / w));
          for (let c = 0; c < 4; c++) src[k + c] = data[p + c];
        }
      return { w, h, src };
    }
    const xs = weights(frame.w, w),
      ys = weights(frame.h, h);
    for (let y = 0, k = 0; y < h; y++)
      for (let x = 0; x < w; x++, k += 4) {
        const row = ys[y],
          col = xs[x];
        let a = 0,
          r = 0,
          g = 0,
          b = 0;
        for (let j = 0; j < row.length; j += 2)
          for (let i = 0; i < col.length; i += 2) {
            const p = (row[j] * frame.w + col[i]) * 4,
              v = data[p + 3] * row[j + 1] * col[i + 1];
            a += v;
            r += data[p] * v;
            g += data[p + 1] * v;
            b += data[p + 2] * v;
          }
        if (a) {
          src[k] = Math.round(r / a);
          src[k + 1] = Math.round(g / a);
          src[k + 2] = Math.round(b / a);
          src[k + 3] = Math.round(a);
        }
      }
    return { src, w, h };
  }
  return {
    valid,
    analyze,
    render,
    resize,
    profile,
    controls,
    defaults,
    clamp,
    neutral,
    sample,
    size,
    locate,
    rect,
    split,
  };
}
if (typeof module !== "undefined") module.exports = filmEngine();
