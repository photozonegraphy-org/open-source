"use strict";
// Registration and resampling use the PhotoZone Focus Stacking engine.
function exposureEngine(core) {
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const defaults = {
    method: "pyramid",
    depth: 4,
    stability: 65,
    priority: 77,
    detail: 28,
    colorWeight: 15,
    target: 49,
    anchor: 6,
    deghost: 0,
    sensitivity: 48,
    shadows: 0,
    highlights: 0,
    ev: 0,
    contrast: 0,
    sat: 100,
    warmth: 0,
    sharp: 0,
    lock: true,
    ratio: "free",
    format: "png",
    quality: 95,
    brush: 3,
    align: "shift",
  };
  function setup(n, w, h) {
    const { frames, ref, crop, output } = core.setup(n, w, h);
    return { ...defaults, frames, ref, crop, output, strokes: [] };
  }
  // Softly equalize tones for registration only. Keep all input exposures intact.
  function pyramid(f) {
    const levels = core.pyramid(f);
    for (const { v } of levels) {
      const bins = new Uint32Array(256);
      for (let i = 0; i < v.length; i++) bins[Math.round(v[i])]++;
      const curve = new Float32Array(256);
      for (let k = 0, t = 0; k < 256; k++) {
        curve[k] = 0.48 * k + (0.52 * 255 * (t + bins[k] / 2)) / v.length;
        t += bins[k];
      }
      for (let i = 0; i < v.length; i++) v[i] = curve[Math.round(v[i])];
    }
    return levels;
  }
  function transforms(o, registration) {
    return core
      .transforms({ ...o, normalize: false }, registration)
      .map((t, i) => ({ ...t, gain: 2 ** (o.frames[i].ev / 2.2) }));
  }
  function patch(frame, t, x0, y0, W, H) {
    const { w, h, src } = frame,
      unit = src.BYTES_PER_ELEMENT === 2 ? 1 / 257 : 1,
      cx = (w - 1) / 2,
      cy = (h - 1) / 2;
    const rgb = new Float32Array(W * H * 4),
      luma = new Float32Array(W * H);
    if (
      t.a === 1 &&
      t.b === 0 &&
      t.x === 0 &&
      t.y === 0 &&
      x0 >= 0 &&
      y0 >= 0 &&
      x0 + W <= w &&
      y0 + H <= h
    ) {
      const m = unit * t.gain;
      for (let y = 0, d = 0; y < H; y++) {
        for (let x = 0, k = ((y + y0) * w + x0) * 4; x < W; x++, k += 4, d += 4) {
          rgb[d] = src[k] * m;
          rgb[d + 1] = src[k + 1] * m;
          rgb[d + 2] = src[k + 2] * m;
          rgb[d + 3] = src[k + 3] * unit;
          luma[d >> 2] = 0.22 * rgb[d] + 0.71 * rgb[d + 1] + 0.07 * rgb[d + 2];
        }
      }
      return { rgb, luma };
    }
    for (let j = 0, p = 0; j < H; j++)
      for (let i = 0; i < W; i++, p++) {
        const x = x0 + i - cx,
          y = y0 + j - cy,
          u = cx + t.x + t.a * x - t.b * y,
          v = cy + t.y + t.b * x + t.a * y;
        const a = clamp(u, 0, w - 1),
          b = clamp(v, 0, h - 1),
          left = Math.min(Math.floor(a), w - 2),
          top = Math.min(Math.floor(b), h - 2);
        const dx = a - left,
          dy = b - top,
          q = 4 * (top * w + left),
          s = q + 4 * w;
        const r0 = src[q + 3] * (1 - dx) * (1 - dy),
          r1 = src[q + 7] * dx * (1 - dy),
          r2 = src[s + 3] * (1 - dx) * dy,
          r3 = src[s + 7] * dx * dy;
        const alpha = r0 + r1 + r2 + r3,
          k = 4 * p,
          m = alpha ? (unit * t.gain) / alpha : 0;
        for (let c = 0; c < 3; c++)
          rgb[k + c] = (r0 * src[q + c] + r1 * src[q + 4 + c] + r2 * src[s + c] + r3 * src[s + 4 + c]) * m;
        rgb[k + 3] = u < -0.0001 || v < -0.0001 || u > w - 0.9999 || v > h - 0.9999 ? 0 : alpha * unit;
        luma[p] = 0.22 * rgb[k] + 0.71 * rgb[k + 1] + 0.07 * rgb[k + 2];
      }
    return { rgb, luma };
  }

  function labels(strokes, w, h, x, y, W, H, frames) {
    if (!strokes.length) return null;
    const map = new Uint8Array(W * H);
    for (const s of strokes) {
      if (s.id >= 0 && !frames[s.id].enabled) continue;
      const r = s.radius * Math.min(w, h),
        v = s.points;
      for (let i = 0; i < v.length; i += 2) {
        const a = v[Math.max(0, i - 2)] * w - x,
          b = v[Math.max(0, i - 2) + 1] * h - y,
          c = v[i] * w - x,
          d = v[i + 1] * h - y;
        const dx = c - a,
          dy = d - b,
          n = dx * dx + dy * dy;
        const x1 = Math.min(W - 1, Math.ceil(Math.max(a, c) + r)),
          y1 = Math.min(H - 1, Math.ceil(Math.max(b, d) + r));
        for (let j = Math.max(0, Math.floor(Math.min(b, d) - r)); j <= y1; j++)
          for (let k = Math.max(0, Math.floor(Math.min(a, c) - r)); k <= x1; k++) {
            const t = clamp(((k - a) * dx + (j - b) * dy) / (n || 1), 0, 1);
            if ((k - a - t * dx) ** 2 + (j - b - t * dy) ** 2 <= r * r) map[j * W + k] = s.id + 1;
          }
      }
    }
    return map;
  }

  const rankCache = new WeakMap();
  // Rank intervals describe corresponding brightness in different exposures.
  // Include neighboring bins and clipped ends, where many ranks share a value.
  function ranks({ src }) {
    const bins = new Uint32Array(256),
      step = src.BYTES_PER_ELEMENT === 2 ? 1 / 257 : 1;
    let n = 0;
    for (let i = 0; i < src.length; i += 4) {
      if (!src[i + 3]) continue;
      bins[Math.round((0.22 * src[i] + 0.71 * src[i + 1] + 0.07 * src[i + 2]) * step)]++;
      n++;
    }
    const sum = new Float32Array(257);
    for (let i = 0; i < 256; i++) sum[i + 1] = sum[i] + bins[i] / (n || 1);
    const lo = new Float32Array(256),
      hi = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      lo[i] = sum[Math.max(0, i - 4)];
      hi[i] = sum[Math.min(256, i + 5)];
    }
    return { lo, hi };
  }
  function motion(layers, ref, curves, n, settings) {
    const diff = new Float32Array(n),
      base = layers[ref],
      A = curves[ref];
    const threshold = 0.035 + 0.29 * (1 - settings.sensitivity / 100);
    for (const layer of layers) {
      if (!layer || layer === base) continue;
      const B = curves[layer.index];
      for (let i = 0; i < n; i++) {
        if (!base.rgb[i * 4 + 3] || !layer.rgb[i * 4 + 3]) continue;
        const a = Math.round(base.luma[i] / base.gain),
          b = Math.round(layer.luma[i] / layer.gain);
        const d = Math.max(A.lo[a] - B.hi[b], B.lo[b] - A.hi[a]);
        const t = clamp((d - threshold) / 0.09, 0, 1);
        diff[i] = Math.max(diff[i], t * t * (3 - 2 * t));
      }
    }
    return diff;
  }
  // Separable five-tap Gaussian followed by even decimation.
  function down(src, w, h, c) {
    const W = (w + 1) >> 1,
      H = (h + 1) >> 1,
      row = W * c;
    const tmp = new Float32Array(row * h),
      out = new Float32Array(row * H);
    for (let y = 0, p = 0; y < h; y++)
      for (let x = 0; x < w; x += 2) {
        const a = c * (y * w + x),
          l = Math.min(2, x) * c,
          r = Math.min(2, w - x - 1) * c;
        for (let k = a; k < a + c; k++)
          tmp[p++] =
            (src[k - l] +
              4 * src[k - Math.min(c, l)] +
              6 * src[k] +
              4 * src[k + Math.min(c, r)] +
              src[k + r]) /
            16;
      }
    for (let y = 0, p = 0; y < h; y += 2) {
      const a = row * y,
        b = row * Math.max(0, y - 2),
        d = row * Math.max(0, y - 1),
        e = row * Math.min(h - 1, y + 1),
        f = row * Math.min(h - 1, y + 2);
      for (let x = 0; x < row; x++)
        out[p++] = (tmp[b + x] + 4 * tmp[d + x] + 6 * tmp[a + x] + 4 * tmp[e + x] + tmp[f + x]) / 16;
    }
    return out;
  }
  // Bilinear expansion on the same even grid for both analysis and collapse.
  function expand(a, w, h, out, sign) {
    const stride = ((w + 1) >> 1) * 4;
    for (let y = 0, p = 0; y < h; y++) {
      const row = (y >> 1) * stride,
        v = y % 2 && y + 1 < h ? stride : 0;
      for (let x = 0; x < w; x++) {
        const j = row + 4 * (x >> 1),
          u = x % 2 && x + 1 < w ? 4 : 0;
        for (let k = j; k < j + 3; k++) out[p++] += sign * 0.25 * (a[k] + a[k + u] + a[k + v] + a[k + u + v]);
        p++;
      }
    }
  }
  function blend(layers, w, h, depth, stability) {
    const share = 1 / layers.filter(Boolean).length;
    const bands = [];
    for (let i = 0, W = w, H = h; i <= depth; i++) {
      bands.push({ w: W, h: H, data: new Float32Array(W * H * 4) });
      W = (W + 1) >> 1;
      H = (H + 1) >> 1;
    }
    for (const layer of layers) {
      if (!layer) continue;
      let rgb = depth ? layer.rgb.slice() : layer.rgb,
        weight = layer.weights;
      for (let level = 0; level <= depth; level++) {
        const { w, h, data } = bands[level];
        let next;
        if (level < depth) {
          next = down(rgb, w, h, 4);
          expand(next, w, h, rgb, -1);
        }
        // Keep broad tone changes restrained while local features retain their exposure weights.
        const stable = depth ? stability * 0.01 * (level / depth) ** 2 : 0;
        for (let i = 0, p = 0; i < weight.length; i++, p += 4) {
          const a = weight[i] * (1 - stable) + stable * share;
          data[p] += a * rgb[p];
          data[p + 1] += a * rgb[p + 1];
          data[p + 2] += a * rgb[p + 2];
        }
        if (next) {
          rgb = next;
          weight = down(weight, w, h, 1);
        }
      }
    }
    for (let i = depth - 1; i >= 0; i--) expand(bands[i + 1].data, bands[i].w, bands[i].h, bands[i].data, 1);
    return bands[0].data;
  }
  function score(layer, w, h, o) {
    const { rgb, luma, index } = layer,
      weights = (layer.weights = new Float32Array(w * h));
    const target = o.target / 100,
      falloff = 0.36 - (0.225 * o.priority) / 100,
      inv = -0.5 / (255 * 255 * falloff * falloff);
    const bias = index === o.ref ? 1 + o.anchor * 0.04 : 1;
    for (let i = 0, p = 0; i < weights.length; i++, p += 4) {
      const a = rgb[p + 3] / 255;
      if (!a) continue;
      if (o.method === "mean") {
        weights[i] = a;
        continue;
      }
      const r = rgb[p],
        g = rgb[p + 1],
        b = rgb[p + 2],
        v = luma[i];
      const max = Math.max(r, g, b),
        min = Math.min(r, g, b);
      const lap =
        i >= w && i < w * (h - 1) && i % w && i % w !== w - 1
          ? Math.abs(4 * v - luma[i - w] - luma[i + w] - luma[i - 1] - luma[i + 1])
          : 0;
      const detail = 1 + Math.min(5, lap / 10) * o.detail * 0.01;
      const chroma = 1 + ((max - min) * o.colorWeight) / 17000;
      const clip = 1 - 0.985 * clamp(Math.max((max - 242) / 13, (12 - v) / 12), 0, 1);
      const d = v - 255 * target;
      weights[i] = a * bias * (0.00001 + Math.exp(inv * d * d) * chroma * detail * clip);
    }
  }

  function fuse(
    frames,
    ts,
    o,
    { source = o.ref, preview = false, wide = false, bounds = o.crop, layer = "result", progress } = {},
  ) {
    const [ox, oy, width, height] = bounds,
      { w, h } = frames[0];
    const ids = frames.flatMap((_, i) => (o.frames[i].enabled ? [i] : []));
    if (!ids.includes(o.ref)) throw Error("Enable the reference exposure.");
    const depth = o.method === "pyramid" ? clamp(Math.round(o.depth), 1, 5) : 0;
    const step = 1 << depth,
      pad = 4 * step,
      tile = ids.length > 6 ? 256 : 448;
    const size = width * height,
      counts = new Uint32Array(frames.length);
    const owners = new Uint8Array(size),
      certainty = new Uint8ClampedArray(size);
    const src = wide ? new Uint16Array(size * 4) : new Uint8ClampedArray(size * 4);
    const original = preview ? core.sourceImage(frames[source], ts[source], bounds) : null;
    const curves = frames.map((f, i) => {
      if (!o.frames[i].enabled) return null;
      if (!rankCache.has(f.src)) rankCache.set(f.src, ranks(f));
      return rankCache.get(f.src);
    });
    const factor = wide ? 257 : 1,
      exposure = 2 ** (o.ev / 2.2),
      contrast = 2 ** (o.contrast / 100),
      sat = o.sat / 100;
    let used = 0,
      ambiguous = 0,
      clipped = 0,
      black = 0;
    for (let y = oy; y < oy + height; y += tile) {
      for (let x = ox; x < ox + width; x += tile) {
        const endX = Math.min(ox + width, x + tile),
          endY = Math.min(oy + height, y + tile);
        // Align tiles with the global pyramid phase, even when exporting a crop.
        const X = Math.max(0, x - (x % step) - pad),
          Y = Math.max(0, y - (y % step) - pad);
        const W = Math.min(w, endX + pad) - X,
          H = Math.min(h, endY + pad) - Y,
          n = W * H;
        const layers = frames.map((f, i) => {
          if (!o.frames[i].enabled) return null;
          const l = { ...patch(f, ts[i], X, Y, W, H), index: i, gain: ts[i].gain };
          score(l, W, H, o);
          return l;
        });
        const base = layers[o.ref],
          moving = motion(layers, o.ref, curves, n, o);
        const chosen = new Uint8Array(n),
          alpha = new Float32Array(n);
        const brush = labels(o.strokes, w, h, X, Y, W, H, o.frames);
        for (let j = 0, p = 0; j < n; j++, p += 4) {
          let sum = 0,
            max = 0,
            best = o.ref;
          for (const id of ids) {
            const a = layers[id].weights[j];
            sum += a;
            if (a > max) {
              max = a;
              best = id;
            }
          }
          if (!sum) continue;
          const lock = brush ? brush[j] - 1 : -1,
            forced = lock >= 0 && layers[lock].weights[j] > 0;
          const protect = moving[j] * o.deghost * 0.01;
          let top = -1;
          for (const id of ids) {
            const l = layers[id];
            const standard = o.method === "best" ? +(id === best) : l.weights[j] / sum;
            const a = forced ? +(lock === id) : standard * (1 - protect) + (id === o.ref ? protect : 0);
            l.weights[j] = a;
            if (a > top) {
              top = a;
              chosen[j] = id;
            }
            alpha[j] += l.rgb[p + 3] * a;
            // Extend through a transparent registration edge before filtering.
            if (!l.rgb[p + 3]) {
              for (let c = 0; c < 3; c++) l.rgb[p + c] = layers[best].rgb[p + c];
            }
          }
        }
        const mixed = blend(layers, W, H, depth, o.stability);
        for (let j = 0, p = 0; j < n; j++, p += 4) {
          const lock = brush ? brush[j] - 1 : -1;
          const manual = lock >= 0 && layers[lock].rgb[p + 3] > 0;
          const ref = manual ? layers[lock] : base;
          const amount = manual ? 1 : moving[j] * o.deghost * 0.01;
          for (let c = 0; c < 3; c++) mixed[p + c] += amount * (ref.rgb[p + c] - mixed[p + c]);
        }
        const light = (p) => 0.22 * mixed[p] + 0.71 * mixed[p + 1] + 0.07 * mixed[p + 2];
        for (let r = y; r < endY; r++)
          for (let c = x; c < endX; c++) {
            const k = (r - Y) * W + c - X,
              p = k * 4,
              j = (r - oy) * width + c - ox,
              d = j * 4;
            if (!alpha[k]) continue;
            owners[j] = chosen[k];
            counts[chosen[k]]++;
            used++;
            certainty[j] = 255 * moving[k];
            if (moving[k] > 0.5) ambiguous++;
            const l = light(p),
              t = clamp(l / 255, 0, 1);
            const edge = o.sharp
              ? l -
                0.25 *
                  (light(p - (c ? 4 : 0)) +
                    light(p + (c < w - 1 ? 4 : 0)) +
                    light(p - (r ? W * 4 : 0)) +
                    light(p + (r < h - 1 ? W * 4 : 0)))
              : 0;
            const tone = 4 * t * (1 - t) * (o.shadows * (1 - t) + o.highlights * t);
            const mid =
              (l * exposure - 127.5) * contrast + 127.5 + tone + (clamp(edge, -22, 22) * o.sharp) / 100;
            for (let ch = 0; ch < 3; ch++) {
              const v = mid + (mixed[p + ch] - l) * exposure * contrast * sat + (1 - ch) * o.warmth * 0.45;
              src[d + ch] = Math.round(clamp(v, 0, 255) * factor);
            }
            src[d + 3] = Math.round(alpha[k] * factor);
            const peak = Math.max(src[d], src[d + 1], src[d + 2]);
            if (peak >= 255 * factor) clipped++;
            if (peak <= factor) black++;
          }
      }
      if (progress) progress(Math.min(1, (y + tile - oy) / height));
    }
    const result = {
      w: width,
      h: height,
      src,
      original,
      counts,
      used,
      ambiguous,
      clipped,
      black,
      owners,
      certainty,
    };
    if (!preview && layer !== "result") result.src = display(result, layer);
    return result;
  }
  function display(result, layer) {
    if (layer !== "clipping") return core.display(result, layer);
    const a = result.src.slice();
    for (let i = 0; i < a.length; i += 4) {
      const peak = Math.max(a[i], a[i + 1], a[i + 2]);
      if (peak === 255) {
        a[i] = 255;
        a[i + 1] = 46;
        a[i + 2] = 41;
      } else if (peak <= 1) {
        a[i] = 23;
        a[i + 1] = 112;
        a[i + 2] = 255;
      }
    }
    return a;
  }
  return { ...core, setup, defaults, transforms, pyramid, fuse, display };
}
if (typeof module !== "undefined")
  module.exports = exposureEngine(require("../../focus-stacking/src/engine.js"));
