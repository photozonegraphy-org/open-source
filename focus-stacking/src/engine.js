"use strict";
function focusEngine() {
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const colors = ["#0fb5a5", "#f99d44", "#537ed4", "#d46498", "#8eb448", "#9662cb", "#0ab1d9", "#bd7548"];
  const color = (i) =>
    colors[i] ||
    "#" +
      [0, 2, 4]
        .map((k) =>
          Math.round(140 + 86 * Math.sin(i * 2.4 + k))
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
  const defaults = {
    method: "hybrid",
    radius: 4,
    feather: 2,
    selectivity: 68,
    noise: 2,
    anchor: 14,
    normalize: true,
    align: "similarity",
    ev: 0,
    contrast: 0,
    sat: 100,
    warmth: 0,
    sharp: 0,
    lock: true,
    ratio: "free",
    format: "png",
    quality: 95,
    brush: 4,
  };
  function setup(count, w, h) {
    const ref = Math.floor((count - 1) / 2);
    return {
      ...defaults,
      ref,
      frames: Array.from({ length: count }, () => ({
        enabled: true,
        x: 0,
        y: 0,
        scale: 100,
        angle: 0,
        ev: 0,
      })),
      strokes: [],
      crop: [0, 0, w, h],
      output: [w, h],
    };
  }
  function reduce(frame, w, h) {
    const { w: W, h: H, src } = frame;
    if (w === W && h === H) return frame;
    const dst = new src.constructor(w * h * 4);
    for (let y = 0, p = 0; y < h; y++)
      for (let x = 0; x < w; x++, p += 4) {
        let a = 0,
          r = 0,
          g = 0,
          b = 0;
        const x0 = Math.round((x * W) / w),
          x1 = Math.round(((x + 1) * W) / w),
          y0 = Math.round((y * H) / h),
          y1 = Math.round(((y + 1) * H) / h);
        for (let j = y0; j < y1; j++)
          for (let k = x0; k < x1; k++) {
            const i = (j * W + k) * 4,
              t = src[i + 3];
            a += t;
            r += t * src[i];
            g += t * src[i + 1];
            b += t * src[i + 2];
          }
        if (a) {
          dst[p] = Math.round(r / a);
          dst[p + 1] = Math.round(g / a);
          dst[p + 2] = Math.round(b / a);
          dst[p + 3] = Math.round(a / ((x1 - x0) * (y1 - y0)));
        }
      }
    return { w, h, src: dst };
  }
  function pyramid({ w, h, src }) {
    const m = src.BYTES_PER_ELEMENT === 2 ? 1 / 257 : 1;
    let v = new Float32Array(w * h);
    for (let i = 0; i < v.length; i++)
      v[i] = (0.22 * src[i * 4] + 0.71 * src[i * 4 + 1] + 0.07 * src[i * 4 + 2]) * m;
    const levels = [];
    for (;;) {
      levels.unshift({ v, w, h });
      if (Math.max(w, h) <= 100 || Math.min(w, h) < 50) break;
      const a = w >> 1,
        b = h >> 1,
        data = new Float32Array(a * b);
      for (let j = 0; j < b; j++)
        for (let i = 0; i < a; i++) {
          const k = 2 * (j * w + i);
          data[j * a + i] = 0.25 * (v[k] + v[k + 1] + v[k + w] + v[k + w + 1]);
        }
      v = data;
      w = a;
      h = b;
    }
    return levels;
  }
  function sample(a, p, w, u, v) {
    return (1 - v) * ((1 - u) * a[p] + u * a[p + 1]) + v * ((1 - u) * a[p + w] + u * a[p + w + 1]);
  }
  function measure(A, B, t, spacing) {
    const { w, h, v } = A,
      b = B.v,
      cx = (w - 1) / 2,
      cy = (h - 1) / 2;
    let n = 0,
      l = 0,
      r = 0,
      ll = 0,
      rr = 0,
      lr = 0;
    for (let j = 2; j < h - 2; j += spacing)
      for (let i = 2; i < w - 2; i += spacing) {
        const x = i - cx,
          y = j - cy,
          u = t.a * x - t.b * y + t.x + cx,
          z = t.b * x + t.a * y + t.y + cy;
        if (u < 1 || z < 1 || u >= w - 2 || z >= h - 2) continue;
        const k = Math.floor(u),
          q = Math.floor(z),
          a = v[j * w + i],
          d = sample(b, q * w + k, w, u - k, z - q);
        l += a;
        r += d;
        ll += a * a;
        rr += d * d;
        lr += a * d;
        n++;
      }
    if (n < 12) return { quality: 0, gain: 1, offset: 0 };
    const varL = ll - (l * l) / n,
      varR = rr - (r * r) / n;
    const quality = (lr - (l * r) / n) / Math.sqrt(Math.max(1, varL * varR));
    const g = clamp(Math.sqrt(Math.max(1, varL) / Math.max(1, varR)), 0.6, 1.65);
    return { quality, gain: clamp((l + n * 5) / (r + n * 5), 0.62, 1.6), offset: (l - r * g) / n, g };
  }
  function solve(a, n) {
    for (let i = 0; i < n; i++) {
      a[i][i] += 1e-3;
      const diag = a[i][i];
      for (let k = i; k <= n; k++) a[i][k] /= diag;
      for (let j = 0; j < n; j++)
        if (j !== i) {
          const f = a[j][i];
          for (let k = i; k <= n; k++) a[j][k] -= f * a[i][k];
        }
    }
    return a.map((r) => r[n]);
  }
  // Refine a reference-to-frame transform at each image scale.
  function align(ref, other, mode = "similarity") {
    const full = mode === "similarity",
      d = full ? 4 : 2;
    let t = { x: 0, y: 0, a: 1, b: 0 },
      result;
    for (let level = 0; level < ref.length; level++) {
      const A = ref[level],
        B = other[level],
        { w, h, v } = A,
        source = B.v;
      const size = Math.max(w, h),
        cx = (w - 1) / 2,
        cy = (h - 1) / 2,
        step = Math.max(1, Math.floor(size / 160));
      if (level) {
        t.x *= 2;
        t.y *= 2;
      }
      let score = measure(A, B, t, step);
      if (!level && mode !== "off") {
        const n = Math.min(8, Math.ceil(size * 0.065));
        let best = score.quality;
        for (let y = -n; y <= n; y++)
          for (let x = -n; x <= n; x++) {
            const u = { x, y, a: 1, b: 0 },
              s = measure(A, B, u, Math.max(1, step));
            const rank = s.quality - 0.0005 * (x * x + y * y);
            if (rank > best) {
              t = u;
              best = rank;
              score = s;
            }
          }
      }
      if (mode !== "off" && score.quality > 0.28)
        for (let iter = 0; iter < 10; iter++) {
          const mat = Array.from({ length: d }, () => new Float64Array(d + 1)),
            row = new Float64Array(5);
          for (let j = 2; j < h - 2; j += step)
            for (let i = 2; i < w - 2; i += step) {
              const x = i - cx,
                y = j - cy,
                u = t.a * x - t.b * y + cx + t.x,
                z = t.b * x + t.a * y + cy + t.y;
              if (u < 1 || z < 1 || u >= w - 2 || z >= h - 2) continue;
              const k = u | 0,
                m = z | 0,
                p = m * w + k,
                dx = u - k,
                dy = z - m,
                i0 = j * w + i;
              const val = sample(source, p, w, dx, dy),
                err = v[i0] - val * score.g - score.offset;
              const gx =
                0.25 *
                (v[i0 + 1] -
                  v[i0 - 1] +
                  score.g * (sample(source, p + 1, w, dx, dy) - sample(source, p - 1, w, dx, dy)));
              const gy =
                0.25 *
                (v[i0 + w] -
                  v[i0 - w] +
                  score.g * (sample(source, p + w, w, dx, dy) - sample(source, p - w, w, dx, dy)));
              row[0] = gx;
              row[1] = gy;
              row[2] = (gx * x + gy * y) / size;
              row[3] = (gy * x - gx * y) / size;
              row[d] = err;
              const weight = 1 / (1 + (err / 22) ** 2);
              for (let h = 0; h < d; h++) for (let l = 0; l <= d; l++) mat[h][l] += weight * row[h] * row[l];
            }
          const inc = solve(mat, d);
          let accepted = false;
          for (const speed of [1, 0.4, 0.12]) {
            const cand = {
              x: clamp(t.x + inc[0] * speed, -0.12 * w, 0.12 * w),
              y: clamp(t.y + inc[1] * speed, -0.12 * h, 0.12 * h),
              a: clamp(t.a + ((inc[2] || 0) * speed) / size, 0.9, 1.1),
              b: clamp(t.b + ((inc[3] || 0) * speed) / size, -0.07, 0.07),
            };
            const next = measure(A, B, cand, step);
            if (next.quality > score.quality + 1e-7) {
              t = cand;
              score = next;
              accepted = true;
              break;
            }
          }
          if (!accepted) break;
        }
      result = score;
    }
    if (result.quality < 0.3) t = { x: 0, y: 0, a: 1, b: 0 };
    return { ...t, gain: result.gain, quality: result.quality };
  }
  const identity = () => ({ x: 0, y: 0, a: 1, b: 0, quality: 1, gain: 1 });
  function transforms(o, matches) {
    return o.frames.map((f, i) => {
      const m = matches[i],
        angle = (f.angle * Math.PI) / 180,
        c = (Math.cos(angle) * f.scale) / 100,
        s = (Math.sin(angle) * f.scale) / 100;
      return {
        a: m.a * c - m.b * s,
        b: m.b * c + m.a * s,
        x: m.x + f.x,
        y: m.y + f.y,
        gain: (o.normalize ? m.gain : 1) * 2 ** f.ev,
        quality: m.quality,
      };
    });
  }
  function common(w, h, ts, frames) {
    const cx = (w - 1) / 2,
      cy = (h - 1) / 2;
    let ratio = 1;
    ts.forEach(({ x, y, a, b }, i) => {
      if (!frames[i].enabled) return;
      ratio = Math.min(
        ratio,
        (cx - Math.abs(x)) / (Math.abs(a) * cx + Math.abs(b) * cy),
        (cy - Math.abs(y)) / (Math.abs(b) * cx + Math.abs(a) * cy),
      );
    });
    const x = Math.ceil(cx * (1 - ratio)),
      y = Math.ceil(cy * (1 - ratio));
    if (w <= 2 * x || h <= 2 * y) throw Error("No shared center. Reduce manual offsets.");
    return [x, y, w - 2 * x, h - 2 * y];
  }
  // Separable box filter. Tiles include a halo for all neighborhoods.
  function box(a, w, h, r, buffer) {
    if (!r) return;
    for (let y = 0; y < h; y++) {
      const start = y * w;
      let sum = r * a[start];
      for (let i = 0; i <= r; i++) sum += a[start + i];
      for (let x = 0; x < w; x++) {
        buffer[start + x] = sum / (2 * r + 1);
        sum += a[start + Math.min(w - 1, x + r + 1)] - a[start + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = r * buffer[x];
      for (let i = 0; i <= r; i++) sum += buffer[x + i * w];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = sum / (2 * r + 1);
        sum += buffer[x + w * Math.min(h - 1, y + r + 1)] - buffer[x + w * Math.max(0, y - r)];
      }
    }
  }
  function patch(frame, t, x0, y0, W, H) {
    const { w, h, src } = frame,
      unit = src.BYTES_PER_ELEMENT === 2 ? 1 / 257 : 1,
      cx = (w - 1) / 2,
      cy = (h - 1) / 2;
    const rgb = new Float32Array(W * H * 4),
      luma = new Float32Array(W * H);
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
  function focusScore(a, w, h, o, r, buffer) {
    const score = new Float32Array(a.length);
    for (let j = 2; j < h - 2; j++)
      for (let i = 2; i < w - 2; i++) {
        const k = j * w + i,
          c = a[k] * 2;
        const fine = Math.abs(c - a[k - 1] - a[k + 1]) + Math.abs(c - a[k - w] - a[k + w]);
        const wide = Math.abs(c - a[k - 2] - a[k + 2]) + Math.abs(c - a[k - w * 2] - a[k + w * 2]);
        const gradient = Math.hypot(a[k + 1] - a[k - 1], a[k + w] - a[k - w]);
        const v =
          o.method === "gradient"
            ? gradient
            : o.method === "laplace"
              ? fine
              : fine * 0.65 + wide * 0.35 + gradient * 0.18;
        score[k] = Math.max(0, v - o.noise);
      }
    box(score, w, h, r, buffer);
    return score;
  }
  // Brush coordinates are normalized against the original, even after cropping.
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
  function fuse(frames, ts, o, options = {}) {
    const { w, h } = frames[0];
    const {
      bounds = [0, 0, w, h],
      source = o.ref,
      layer = "result",
      wide = false,
      preview = false,
      progress,
    } = options;
    const [x0, y0, width, height] = bounds;
    if (
      !bounds.every(Number.isInteger) ||
      x0 < 0 ||
      y0 < 0 ||
      width < 1 ||
      height < 1 ||
      width + x0 > w ||
      height + y0 > h ||
      width * height > 24000000
    )
      throw Error("Check crop dimensions.");
    const indices = frames.map((f, i) => i).filter((i) => o.frames[i].enabled);
    if (indices.length < 2) throw Error("Keep at least two frames enabled.");
    const r = o.radius,
      f = o.feather,
      pad = r + f + 3,
      tile = indices.length > 9 ? 144 : 224;
    const power = 1.2 + o.selectivity * 0.095;
    const range = wide ? 257 : 1,
      Type = wide ? Uint16Array : Uint8ClampedArray;
    const data = new Type(width * height * 4),
      original = preview ? new Uint8ClampedArray(data.length) : null;
    const owners = preview ? new Uint8Array(width * height) : null,
      certainty = preview ? new Uint8ClampedArray(width * height) : null;
    const counts = new Uint32Array(frames.length),
      pal = frames.map((_, i) =>
        color(i)
          .slice(1)
          .match(/../g)
          .map((v) => parseInt(v, 16)),
      );
    let ambiguous = 0,
      used = 0;
    const exposure = 2 ** o.ev,
      contrast = 1 + o.contrast / 100,
      sat = o.sat / 100;
    for (let y = y0; y < y0 + height; y += tile) {
      for (let x = x0; x < x0 + width; x += tile) {
        const cw = Math.min(tile, width + x0 - x),
          ch = Math.min(tile, height + y0 - y);
        const W = cw + 2 * pad,
          H = ch + 2 * pad,
          size = W * H;
        const temp = new Float32Array(size),
          best = new Float32Array(size);
        const all = [];
        for (const id of indices) {
          const p = patch(frames[id], ts[id], x - pad, y - pad, W, H);
          const score = focusScore(p.luma, W, H, o, r, temp);
          for (let i = 0; i < size; i++) {
            if (!p.rgb[4 * i + 3]) score[i] = 0;
            if (score[i] > best[i]) best[i] = score[i];
          }
          all.push({ ...p, score, id });
        }
        const before = preview
          ? (all.find((a) => a.id === source) || patch(frames[source], ts[source], x - pad, y - pad, W, H))
              .rgb
          : null;
        for (const p of all) {
          const a = p.score;
          for (let i = 0; i < size; i++) {
            if (!p.rgb[4 * i + 3]) {
              a[i] = 0;
              continue;
            }
            const weight = (a[i] + 0.3) / (best[i] + 0.3);
            a[i] =
              (o.method === "hard" ? Number(weight >= 0.99999) : weight ** power) +
              (p.id === o.ref ? (o.anchor * 0.01) / (1 + best[i]) : 0);
          }
          box(a, W, H, f, temp);
        }
        const paint = labels(o.strokes, w, h, x, y, cw, ch, o.frames);
        for (let j = 0; j < ch; j++)
          for (let i = 0; i < cw; i++) {
            const k = (j + pad) * W + i + pad,
              t = k * 4,
              dest = ((y - y0 + j) * width + x - x0 + i) * 4;
            if (preview) for (let c = 0; c < 4; c++) original[dest + c] = before[t + c];
            const pin = paint ? paint[j * cw + i] - 1 : -1;
            let sum = 0,
              red = 0,
              green = 0,
              blue = 0,
              alpha = 0,
              first = 0,
              second = 0,
              winner = -1,
              unsharp = 0;
            for (const p of all) {
              const b = p.rgb,
                a = b[t + 3];
              if (!a) continue;
              const weight = pin === p.id ? 1 : (Math.max(1e-8, p.score[k]) * a) / 255;
              if (pin === p.id) {
                sum = red = green = blue = alpha = unsharp = first = second = 0;
              }
              if (weight > first || (weight === first && p.id === o.ref)) {
                second = first;
                first = weight;
                winner = p.id;
              } else if (weight > second) second = weight;
              sum += weight;
              red += weight * b[t];
              green += weight * b[t + 1];
              blue += weight * b[t + 2];
              alpha += weight * a;
              const a0 = p.luma;
              if (o.sharp)
                unsharp += weight * (a0[k] - 0.25 * (a0[k - 1] + a0[k + 1] + a0[k - W] + a0[k + W]));
              if (pin === p.id) break;
            }
            if (!sum) continue;
            if (o.method === "hard" && !f) {
              const chosen = all.find((p) => p.id === winner);
              sum = 1;
              red = chosen.rgb[t];
              green = chosen.rgb[t + 1];
              blue = chosen.rgb[t + 2];
              alpha = chosen.rgb[t + 3];
              const a = chosen.luma;
              unsharp = a[k] - 0.25 * (a[k - 1] + a[k + 1] + a[k - W] + a[k + W]);
            }
            const confidence = 1 - second / first;
            if (preview) {
              owners[dest / 4] = winner;
              certainty[dest / 4] = 255 * confidence;
            }
            counts[winner]++;
            used++;
            if (confidence < 0.3) ambiguous++;
            let rr, gg, bb;
            if (layer === "map") {
              [rr, gg, bb] = pal[winner];
            } else if (layer === "confidence") {
              rr = gg = bb = confidence * 255;
            } else {
              const light = (0.22 * red + 0.71 * green + 0.07 * blue) / sum;
              const offset =
                (light * exposure - 128) * contrast + 128 + (clamp(unsharp / sum, -24, 24) * o.sharp) / 100;
              const mult = contrast * exposure * sat;
              rr = offset + (red / sum - light) * mult + o.warmth * 0.48;
              gg = offset + (green / sum - light) * mult;
              bb = offset + (blue / sum - light) * mult - o.warmth * 0.48;
            }
            data[dest] = Math.round(clamp(rr, 0, 255) * range);
            data[dest + 1] = Math.round(clamp(gg, 0, 255) * range);
            data[dest + 2] = Math.round(clamp(bb, 0, 255) * range);
            data[dest + 3] = Math.round(clamp(alpha / sum, 0, 255) * range);
          }
      }
      if (progress) progress(Math.min(1, (y + tile - y0) / height));
    }
    return { w: width, h: height, src: data, original, counts, ambiguous, used, owners, certainty };
  }
  // Changing the comparison frame requires only one resampling pass.
  function sourceImage(frame, transform, [x, y, w, h]) {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let j = 0; j < h; j += 48) {
      const { rgb } = patch(frame, transform, x, y + j, w, Math.min(48, h - j));
      out.set(rgb, j * w * 4);
    }
    return out;
  }
  function display(result, layer) {
    if (layer === "result") return result.src;
    const out = new Uint8ClampedArray(result.src.length);
    const pal = Array.from(result.counts, (_, i) =>
      color(i)
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16)),
    );
    for (let i = 0, k = 0; i < result.owners.length; i++, k += 4) {
      if (!result.src[k + 3]) continue;
      if (layer === "map") out.set(pal[result.owners[i]], k);
      else out[k] = out[k + 1] = out[k + 2] = result.certainty[i];
      out[k + 3] = result.src[k + 3];
    }
    return out;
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
  function demo({ src, w, h }) {
    const blur = new Float32Array(w * h * 3),
      buf = new Float32Array(w * h);
    for (let channel = 0; channel < 3; channel++) {
      const plane = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) plane[i] = src[4 * i + channel];
      for (let pass = 0; pass < 3; pass++) box(plane, w, h, Math.min(7, Math.ceil(w / 175)), buf);
      for (let i = 0; i < w * h; i++) blur[i * 3 + channel] = plane[i];
    }
    return [0, 1, 2].map((k) => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let j = 0, i = 0; j < h; j++)
        for (let x = 0; x < w; x++, i++) {
          const depth = j / h + 0.12 * (x / w - 0.5);
          const blend = clamp((Math.abs(depth - [0.85, 0.53, 0.16][k]) - 0.205) * 9, 0, 1);
          for (let c = 0; c < 3; c++)
            data[4 * i + c] = src[4 * i + c] * (1 - blend) + blur[i * 3 + c] * blend;
          data[i * 4 + 3] = 255;
        }
      return { src: data, w, h, format: "Simulated focus" };
    });
  }
  return {
    sourceImage,
    display,
    setup,
    defaults,
    pyramid,
    align,
    identity,
    transforms,
    common,
    fuse,
    reduce,
    resize,
    color,
    demo,
  };
}
if (typeof module !== "undefined") module.exports = focusEngine();
