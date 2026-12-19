"use strict";
function deblurEngine(weights, motion) {
  const [W, B, U, C] = weights.map((a) => Float32Array.from(a));
  const defaults = {
    turn: 0,
    mirror: false,
    manual: false,
    blind: false,
    region: false,
    angle: 0,
    length: 9,
    shape: "line",
    bend: 20,
    deblur: 100,
    refine: 95,
    ringing: 65,
    damping: 50,
    strength: 100,
    repair: 0,
    autoNoise: true,
    noise: 10,
    chroma: 0,
    sharp: 0,
    threshold: 3,
    clarity: 0,
    halo: 70,
    light: 0,
    shadows: 0,
    highlights: 0,
    ev: 0,
    contrast: 0,
    black: 0,
    white: 0,
    sat: 100,
    vibrance: 0,
    temp: 0,
    tint: 0,
    mono: false,
    neural: true,
    model: "u2netp",
    ai: false,
    invert: false,
    edge: 0,
    feather: 0.5,
    radius: 4,
    strokes: [],
    ratio: "free",
    lock: true,
    format: "png",
    quality: 94,
  };
  const clamp = (x, max = 1) => Math.max(0, Math.min(max, x)),
    sym = (x, max = 1) => Math.max(-max, Math.min(max, x));
  function estimate({ src, w, h }) {
    const unit = src.BYTES_PER_ELEMENT === 2 ? 1 / 257 : 1,
      luma = new Float32Array(w * h);
    const hist = new Uint32Array(256),
      hh = new Uint32Array(256);
    let count = 0,
      blocks = 0;
    for (let p = 0; p < w * h; p++) {
      const i = p * 4,
        l = (src[i] * 0.22 + src[i + 1] * 0.71 + src[i + 2] * 0.07) * unit;
      luma[p] = l;
      if (src[i + 3]) {
        hist[Math.round(l)]++;
        count++;
      }
    }
    // Median absolute value of a diagonal high-pass band, in input luma levels.
    const step = Math.max(2, Math.round(Math.sqrt((w * h) / 150000)));
    for (let y = 1; y < h; y += step)
      for (let x = 1; x < w; x += step) {
        const p = y * w + x;
        if (!src[p * 4 + 3] || !src[(p - w - 1) * 4 + 3] || !src[(p - 1) * 4 + 3] || !src[(p - w) * 4 + 3])
          continue;
        const d = luma[p] - luma[p - 1] - luma[p - w] + luma[p - w - 1];
        hh[clamp(Math.round(Math.abs(d) * 3), 255)]++;
        blocks++;
      }
    function percentile(a, n, q) {
      let v = n * q;
      for (let i = 0; i < a.length; i++) if ((v -= a[i]) <= 0) return i;
      return 255;
    }
    const noise = clamp(percentile(hh, blocks, 0.5) / (3 * 1.349), 26);
    const mid = percentile(hist, count, 0.5),
      lo = percentile(hist, count, 0.01),
      hi = percentile(hist, count, 0.99);
    const lift = sym((115 - mid) / 105) * clamp((hi - lo) / 80);
    return { luma, noise, mid, lo, hi, lift, motion: motion.detect(luma, w, h) };
  }
  function coverage(mask, u, v) {
    if (!mask) return 1;
    const { values, w, h } = mask;
    const x = clamp(u * w - 0.5, w - 1),
      y = clamp(v * h - 0.5, h - 1),
      a = Math.floor(x),
      b = Math.floor(y),
      dx = x - a,
      dy = y - b;
    const p = b * w + a,
      q = Math.min(h - 1, b + 1) * w + a,
      r = a < w - 1 ? 1 : 0;
    return (
      ((values[p] * (1 - dx) + values[p + r] * dx) * (1 - dy) +
        (values[q] * (1 - dx) + values[q + r] * dx) * dy) /
      255
    );
  }
  function corrector(mask, fit, o, frame, double, layer, bounds) {
    const restore = layer === "mask" ? null : motion.restore(frame, fit, o, bounds);
    const { src, w, h } = frame,
      { luma: L } = fit,
      unit = src.BYTES_PER_ELEMENT === 2 ? 1 / 257 : 1;
    const sigma = o.autoNoise ? fit.noise : o.noise,
      level = sigma / 20,
      pre = o.ev,
      exp = 2 ** pre;
    const radius = Math.max(3, Math.min(24, Math.round(Math.min(w, h) / 110)));
    const gain = o.strength / 100,
      repair = o.repair / 100,
      sharp = o.sharp / 100,
      clarity = o.clarity / 100;
    const bright = (fit.lift * o.light) / 100;
    // Luma curve with smooth highlight roll-off, interpolated for 16-bit sources.
    const tone = new Float32Array(4097);
    for (let i = 0; i <= 4096; i++) {
      let l = i / 4096;
      if (pre !== 0) l = (l * exp) / (1 + l * (exp - 1));
      const m = l * (1 - l);
      l += m * (bright * 1.42 + o.shadows * 0.022 * (1 - l) - o.highlights * 0.022 * l);
      l += l * (1 - l) * (l - 0.5) * o.contrast * 0.04;
      tone[i] = l * 255 + o.white * l + o.black * (1 - l);
    }
    // Cache corrected source rows so enlargement evaluates a patch only once.
    const lines = Array.from({ length: 3 }, () => ({
      y: -1,
      v: new Float32Array(w * (double ? 7 : 3)),
      valid: new Uint8Array(w),
    }));
    const size = double ? 7 : 3,
      features = new Float32Array(9),
      hidden = new Float32Array(24);
    function evaluate(x, y) {
      const line = lines[y % 3],
        out = line.v,
        i = x * size;
      if (line.y !== y) {
        line.y = y;
        line.valid.fill(0);
      }
      if (line.valid[x]) return out;
      line.valid[x] = 1;
      const p = y * w + x,
        t = p * 4,
        Y = L[p],
        R = src[t] * unit,
        G = src[t + 1] * unit,
        Bl = src[t + 2] * unit;
      const coverageAt = coverage(mask, (x + 0.5) / w, (y + 0.5) / h),
        mix = coverageAt * gain;
      if (layer === "mask" || !mix) {
        const m = coverageAt * 255;
        out[i] = layer === "mask" ? m : R;
        out[i + 1] = layer === "mask" ? m : G;
        out[i + 2] = layer === "mask" ? m : Bl;
        if (double) for (let a = 3; a < 7; a++) out[i + a] = 0;
        return out;
      }
      let sum = 0,
        cr = 0,
        cb = 0,
        den = 0,
        min = Y,
        max = Y,
        idx = 0;
      for (let j = -1; j <= 1; j++) {
        let base = clamp(y + j, h - 1) * w;
        for (let a = -1; a <= 1; a++) {
          if (!j && !a) continue;
          const u = base + clamp(x + a, w - 1),
            z = u * 4,
            valid = src[z + 3] > 0,
            l = valid ? L[u] : Y,
            d = l - Y;
          features[idx++] = sym(d / 48, 3);
          sum += d;
          min = Math.min(l, min);
          max = Math.max(l, max);
          if (valid && o.chroma) {
            const a = d / (16 + sigma * 2),
              k = 1 / (1 + a * a);
            cr += ((src[z] - src[t]) * unit - d) * k;
            cb += ((src[z + 2] - src[t + 2]) * unit - d) * k;
            den += k;
          }
        }
      }
      let residual = 0;
      if (repair || double) {
        const a = features[0],
          b = features[1],
          c = features[2],
          d = features[3],
          e = features[4],
          f = features[5],
          g = features[6],
          h = features[7];
        for (let k = 0, m = 0; k < 24; k++, m += 9) {
          hidden[k] = Math.max(
            0,
            B[k] +
              a * W[m] +
              b * W[m + 1] +
              c * W[m + 2] +
              d * W[m + 3] +
              e * W[m + 4] +
              f * W[m + 5] +
              g * W[m + 6] +
              h * W[m + 7] +
              level * W[m + 8],
          );
        }
        // Suppress a learned bias on completely smooth regions.
        const envelope = clamp((max - min) / 6);
        for (let a = 0; a < (double ? 5 : 1); a++) {
          let v = C[a];
          for (let k = 0; k < 24; k++) v += U[a * 24 + k] * hidden[k];
          if (a === 0) residual = sym(v * 24, Math.max(10, sigma * 2.5)) * envelope * repair;
          else out[i + 2 + a] = sym(v * 24, 22) * envelope * mix;
        }
      }
      const smooth = (o.chroma * 0.01 * clamp(0.22 + sigma / 11)) / (1 + den);
      cr *= smooth;
      cb *= smooth;
      const cg = -(cr * 0.22 + cb * 0.07) / 0.71;
      let detail = Y + residual - (Y + sum / 9);
      detail = Math.sign(detail) * Math.max(0, Math.abs(detail) - o.threshold - sigma * 0.5);
      let sharpen = sym(detail * sharp, 32);
      if (clarity) {
        let surround = 0,
          n = 0;
        for (let offset = -radius; offset <= radius; offset += 2 * radius) {
          const a = y * w + clamp(x + offset, w - 1),
            b = clamp(y + offset, h - 1) * w + x;
          if (src[a * 4 + 3]) {
            surround += L[a];
            n++;
          }
          if (src[b * 4 + 3]) {
            surround += L[b];
            n++;
          }
        }
        if (n) sharpen += sym((Y + residual - surround / n) * 0.65, 32) * clarity;
      }
      const v = Y + residual + sharpen;
      const adjusted =
        v + ((Math.min(max, Math.max(min, v)) - v) * o.halo) / 100 + (restore ? restore(x, y) : 0);
      const pos = clamp(adjusted * (4096 / 255), 4096),
        base = Math.min(4095, Math.floor(pos)),
        f = pos - base;
      const l = tone[base] * (1 - f) + tone[base + 1] * f;
      const vivid = 1 - clamp((Math.max(R, G, Bl) - Math.min(R, G, Bl)) / 190);
      const sat = o.mono
        ? 0
        : o.sat *
          0.01 *
          (1 + o.vibrance * 0.01 * vivid) *
          clamp(1 + ((l - adjusted) / (Y + 60)) * 0.75, 1.65);
      const warm = o.temp * 0.52,
        tint = o.tint * 0.38;
      out[i] = R + (clamp(l + (R - Y + cr) * sat + warm + tint * 0.5, 255) - R) * mix;
      out[i + 1] = G + (clamp(l + (G - Y + cg) * sat - tint * 0.5, 255) - G) * mix;
      out[i + 2] = Bl + (clamp(l + (Bl - Y + cb) * sat - warm + tint * 0.5, 255) - Bl) * mix;
      return out;
    }
    return { evaluate, size };
  }

  // Resize after correction in source space. Each axis uses pixel-area
  // integration for reduction and linear interpolation for enlargement.
  function filters(start, length, count, fast, offset = 0, parts = count) {
    const scale = length / count;
    return Array.from({ length: parts }, (_, index) => {
      const i = index + offset;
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
    const {
      layer = "result",
      save = false,
      wide = false,
      limit = 1600,
      whole = false,
      tile = null,
    } = options;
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
    const scale = save || tile ? 1 : Math.min(1, limit / Math.max(ow, oh));
    const nx = Math.max(1, Math.round(ow * scale)),
      ny = Math.max(1, Math.round(oh * scale));
    const [dx, dy, width, height] = tile || [0, 0, nx, ny];
    if (
      tile &&
      (!tile.every(Number.isInteger) ||
        dx < 0 ||
        dy < 0 ||
        width < 1 ||
        height < 1 ||
        dx + width > nx ||
        dy + height > ny)
    )
      throw Error("Invalid inspection bounds.");
    const fast = !save && !tile && (cw * ch > 1600000 || scale < 0.45);
    const cols = filters(x0, cw, nx, fast, dx, width),
      rows = filters(y0, ch, ny, fast, dy, height);
    const double = o.neural && scale === 1 && ow === cw * 2 && oh === ch * 2 && layer !== "mask";
    const bounds = [cols[0][0], rows[0][0], cols.at(-1).at(-2) + 1, rows.at(-1).at(-2) + 1];
    const { evaluate, size } = corrector(mask, fit, o, frame, double, layer, bounds),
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
            const result = evaluate(u, v),
              id = u * size;
            a += weight;
            r += result[id] * weight;
            g += result[id + 1] * weight;
            b += result[id + 2] * weight;
            red += R * weight;
            green += G * weight;
            blue += B * weight;
          }
        if (!a) continue;
        if (double) {
          const u = x0 + ((x + dx) >> 1),
            v = y0 + ((y + dy) >> 1),
            d = evaluate(u, v)[u * size + 3 + ((x + dx) % 2) + ((y + dy) % 2) * 2] * a;
          r = clamp(r + d, 255 * a);
          g = clamp(g + d, 255 * a);
          b = clamp(b + d, 255 * a);
        }
        if (layer === "difference") {
          r = clamp(Math.abs(r - red) * 4, 255 * a);
          g = clamp(Math.abs(g - green) * 4, 255 * a);
          b = clamp(Math.abs(b - blue) * 4, 255 * a);
        } else if (layer === "clipping") {
          const hi = Math.max(r, g, b) >= 254.5 * a,
            lo = Math.min(r, g, b) < 0.5 * a;
          if (hi || lo) {
            r = hi ? 255 * a : 0;
            g = lo ? 80 * a : 0;
            b = lo ? 255 * a : 0;
          }
        }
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
      tile,
      data,
      original,
      hist,
      oldHist,
      delta: delta / (visible || 1),
      clipped: clipped / (visible || 1),
      layer,
    };
  }
  // The canonical orientation is a horizontal reflection followed by clockwise turns.
  function reorient(frame, from, to) {
    const flip = from.mirror !== to.mirror;
    const turns = (to.turn + (flip ? from.turn : -from.turn) + 4) % 4;
    if (!flip && !turns) return frame;
    const { w, h, src } = frame,
      data = new src.constructor(src.length);
    for (let y = 0, p = 0; y < h; y++)
      for (let x = 0; x < w; x++, p += 4) {
        const u = flip ? w - 1 - x : x;
        const index =
          turns === 0
            ? y * w + u
            : turns === 1
              ? u * h + (h - 1 - y)
              : turns === 2
                ? (h - 1 - y) * w + w - 1 - u
                : (w - 1 - u) * h + y;
        const q = index * 4;
        data[q] = src[p];
        data[q + 1] = src[p + 1];
        data[q + 2] = src[p + 2];
        data[q + 3] = src[p + 3];
      }
    return { ...frame, w: turns % 2 ? h : w, h: turns % 2 ? w : h, src: data };
  }
  function orientSettings(o, w, h, action) {
    const rotate = action === "right" || action === "left";
    const point = (u, v) =>
      action === "right"
        ? [1 - v, u]
        : action === "left"
          ? [v, 1 - u]
          : action === "horizontal"
            ? [1 - u, v]
            : [u, 1 - v];
    const [x, y, a, b] = o.crop;
    const [l, t] = point(x / w, y / h),
      [r, z] = point((x + a) / w, (y + b) / h);
    const crop = [
      Math.round(Math.min(l, r) * (rotate ? h : w)),
      Math.round(Math.min(t, z) * (rotate ? w : h)),
      rotate ? b : a,
      rotate ? a : b,
    ];
    const strokes = o.strokes.map((s) => {
      const points = [];
      for (let i = 0; i < s.points.length; i += 2) points.push(...point(s.points[i], s.points[i + 1]));
      return { ...s, points };
    });
    const turn = rotate
      ? (o.turn + (action === "right" ? 1 : 3)) % 4
      : ((action === "horizontal" ? 4 : 6) - o.turn) % 4;
    const ratio = rotate && o.ratio.includes(":") ? o.ratio.split(":").reverse().join(":") : o.ratio;
    const angle = rotate ? (o.angle + 90) % 180 : (180 - o.angle) % 180;
    const bend = rotate
      ? (action === "right" ? o.angle >= 90 : o.angle < 90)
        ? -o.bend
        : o.bend
      : (action === "horizontal" ? o.angle !== 0 : o.angle === 0)
        ? -o.bend
        : o.bend;
    return {
      ...o,
      angle,
      bend,
      turn,
      mirror: rotate ? o.mirror : !o.mirror,
      crop,
      strokes,
      ratio,
      output: rotate ? [o.output[1], o.output[0]] : o.output,
    };
  }
  return { motion, reorient, orientSettings, defaults, estimate, corrector, render, coverage };
}
if (typeof module !== "undefined")
  module.exports = deblurEngine(require("./model.js")(), require("./motion.js"));
