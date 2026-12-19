"use strict";
function motionTools(weights, detail) {
  const local = detail.map((v) => Float32Array.from(v));
  const [W, B, U, C] = weights.map((v) => Float32Array.from(v));
  const pi = Math.PI,
    cap = (v, a, b) => Math.min(b, Math.max(a, v)),
    clamp = (x) => cap(x, -4, 4);
  const plans = new Map();
  // In-place radix-2 transforms, sharing bit reversal and twiddles across tiles.
  function fft(re, im, n, inverse = false) {
    if (!plans.has(n)) {
      const order = new Uint16Array(n),
        cos = new Float64Array(n),
        sin = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        order[i] = (order[i >> 1] >> 1) + ((i % 2) * n) / 2;
        cos[i] = Math.cos((2 * pi * i) / n);
        sin[i] = Math.sin((2 * pi * i) / n);
      }
      plans.set(n, { order, cos, sin });
    }
    const { order, cos, sin } = plans.get(n),
      sign = inverse ? 1 : -1;
    for (let axis = 0; axis < 2; axis++) {
      const step = axis ? n : 1;
      for (let j = 0; j < n; j++) {
        const start = axis ? j : j * n;
        for (let i = 0; i < n; i++)
          if (order[i] > i) {
            const p = start + i * step,
              q = start + order[i] * step;
            let temp = re[p];
            re[p] = re[q];
            re[q] = temp;
            temp = im[p];
            im[p] = im[q];
            im[q] = temp;
          }
        for (let size = 2; size <= n; size *= 2) {
          const stride = n / size,
            half = size / 2;
          for (let i = 0; i < n; i += size)
            for (let k = 0; k < half; k++) {
              const p = start + (i + k) * step,
                q = p + half * step,
                a = cos[k * stride],
                b = sin[k * stride] * sign;
              const r = a * re[q] - b * im[q],
                s = b * re[q] + a * im[q];
              re[q] = re[p] - r;
              im[q] = im[p] - s;
              re[p] += r;
              im[p] += s;
            }
        }
      }
    }
    if (inverse)
      for (let i = 0; i < n * n; i++) {
        re[i] /= n * n;
        im[i] /= n * n;
      }
  }
  function reflect(i, n) {
    if (n <= 1) return 0;
    const period = 2 * n - 2,
      k = ((i % period) + period) % period;
    return k < n ? k : period - k;
  }
  function kernel(n, length, angle, shape = "line", bend = 0) {
    const re = new Float64Array(n * n),
      im = new Float64Array(n * n);
    const count = Math.ceil(length * 4),
      rad = (angle * pi) / 180,
      c = Math.cos(rad),
      s = Math.sin(rad);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count - 0.5;
      const a = (shape === "double" ? Math.sign(t) * 0.5 : t) * length;
      const b = shape === "arc" ? (length * (4 * t * t - 1 / 3) * bend) / 100 : 0;
      const x = n + c * a - s * b,
        y = n + s * a + c * b;
      for (let j = Math.floor(y); j <= Math.floor(y) + 1; j++)
        for (let k = Math.floor(x); k <= Math.floor(x) + 1; k++) {
          re[(j % n) * n + (k % n)] += ((1 - Math.abs(x - k)) * (1 - Math.abs(y - j))) / count;
        }
    }
    return { re, im };
  }
  // Average log spectra of windowed patches at native resolution. A straight
  // exposure creates a sequence of troughs perpendicular to its direction.
  function softness(L, w, h) {
    let sum = 0,
      broad = 0;
    const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 60000)));
    for (let y = 4; y < h - 4; y += step)
      for (let x = 4; x < w - 4; x += step) {
        const p = y * w + x;
        sum += Math.abs(4 * L[p] - L[p - 1] - L[p + 1] - L[p - w] - L[p + w]);
        broad += Math.abs(4 * L[p] - L[p - 4] - L[p + 4] - L[p - 4 * w] - L[p + 4 * w]);
      }
    return broad ? sum / broad : 1;
  }
  function detect(L, w, h, region = null) {
    const n = 128,
      N = n * n;
    const [left, top, width, height] = region || [0, 0, w, h];
    const xs = Math.min(4, Math.max(1, Math.ceil(width / n))),
      ys = Math.min(4, Math.max(1, Math.ceil(height / n)));
    const log = new Float64Array(N),
      re = new Float64Array(N),
      im = new Float64Array(N);
    const hann = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * pi * i) / (n - 1)));
    let count = 0;
    for (let row = 0; row < ys; row++)
      for (let col = 0; col < xs; col++) {
        const sx = Math.round(((width - n) * (col + 0.5)) / xs),
          sy = Math.round(((height - n) * (row + 0.5)) / ys);
        let total = 0,
          sq = 0;
        for (let j = 0, k = 0; j < n; j++)
          for (let i = 0; i < n; i++, k++) {
            const y = top + reflect(sy + j, height),
              x = left + reflect(sx + i, width);
            const a = (re[k] = L[y * w + x]);
            total += a;
            sq += a * a;
          }
        if (sq / N - (total / N) ** 2 < 9) continue;
        for (let j = 0, k = 0; j < n; j++)
          for (let i = 0; i < n; i++, k++) re[k] = (re[k] - total / N) * hann[i] * hann[j];
        im.fill(0);
        fft(re, im, n);
        for (let i = 0; i < N; i++) log[i] += Math.log(12 + re[i] * re[i] + im[i] * im[i]);
        count++;
      }
    if (!count || Math.min(width, height) < 32) return { angle: 0, length: 0, score: 0 };
    // Whiten the natural radial frequency falloff before finding cepstral peaks.
    for (let j = 0, k = 0; j < n; j++)
      for (let i = 0; i < n; i++, k++) {
        const x = Math.min(i, n - i),
          y = Math.min(j, n - j);
        re[k] = log[k] / count + Math.log(2 + x * x + y * y);
      }
    const logGrid = re.slice();
    im.fill(0);
    fft(re, im, n, true);
    const at = (x, y) => -re[((y + n) % n) * n + ((x + n) % n)];
    let best = 0,
      X = 0,
      Y = 0;
    for (let y = 0; y <= 32; y++)
      for (let x = y ? -32 : 3; x <= 32; x++) {
        const r = Math.hypot(x, y);
        if (r < 2.8 || r > 32) continue;
        const score =
          (at(x, y) +
            0.48 * (at(x + 1, y) + at(x - 1, y) + at(x, y + 1) + at(x, y - 1)) +
            0.13 * (at(x + 1, y - 1) + at(x - 1, y + 1) + at(x + 1, y + 1) + at(x - 1, y - 1))) *
          Math.min(1, r / 5);
        if (score > best) {
          best = score;
          X = x;
          Y = y;
        }
      }
    if (!best) return { angle: 0, length: 0, score: 0 };
    // Refine a discrete peak by fitting a local centroid.
    let dx = 0,
      dy = 0,
      mass = 0;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const a = Math.max(0, at(X + i, Y + j));
        dx += i * a;
        dy += j * a;
        mass += a;
      }
    const u = X + dx / (mass || 1),
      v = Y + dy / (mass || 1);
    // A real uniform trail should also have a spectral minimum one cycle
    // across the estimated exposure, with energy on each side of it.
    const span = Math.hypot(u, v);
    function response(cycles) {
      let result = 0,
        weight = 0;
      for (let q = -0.32; q <= 0.32; q += 1 / 128) {
        const x = (((u * cycles) / span - v * q) * n) / span,
          y = (((v * cycles) / span + u * q) * n) / span;
        if (Math.hypot(x, y) > n * 0.46) continue;
        const a = Math.floor(x),
          b = Math.floor(y);
        for (let i = a; i <= a + 1; i++)
          for (let j = b; j <= b + 1; j++) {
            const f = (1 - Math.abs(x - i)) * (1 - Math.abs(y - j));
            result += logGrid[((j + n) % n) * n + ((i + n) % n)] * f;
            weight += f;
          }
      }
      return result / (weight || 1);
    }
    const notch = span >= 3.25 ? (response(0.62) + response(1.38)) * 0.5 - response(1) : 0;
    const soft = softness(L, w, h);
    return {
      soft,
      local: cap((0.265 - soft) / 0.06, 0, 1),
      notch,
      angle: (Math.round((((Math.atan2(v, u) * 180) / pi + 180) % 180) * 2) / 2) % 180,
      length: Math.round(Math.hypot(u, v) * 4) / 4,
      score: Math.min(best * 1.4, Math.max(0, notch - 0.61) * 0.3),
    };
  }
  // Create simulated motion only for the explicitly labeled local demo and tests.
  function simulate(frame, length, angle, shape = "line", bend = 0) {
    const n = 128,
      { re } = kernel(n, length, angle, shape, bend),
      { src, w, h } = frame,
      data = new src.constructor(src.length);
    const taps = [];
    for (let i = 0; i < re.length; i++)
      if (re[i] > 0) {
        let x = i % n,
          y = i >> 7;
        taps.push([x > 64 ? x - n : x, y > 64 ? y - n : y, re[i]]);
      }
    for (let y = 0, p = 0; y < h; y++)
      for (let x = 0; x < w; x++, p += 4) {
        let r = 0,
          g = 0,
          b = 0;
        for (const [dx, dy, s] of taps) {
          const q = 4 * (reflect(y - dy, h) * w + reflect(x - dx, w));
          r += src[q] * s;
          g += src[q + 1] * s;
          b += src[q + 2] * s;
        }
        data[p] = Math.round(r);
        data[p + 1] = Math.round(g);
        data[p + 2] = Math.round(b);
        data[p + 3] = src[p + 3];
      }
    return { ...frame, src: data };
  }
  // A second network restores local details when a single trajectory is unreliable.
  function adaptive(frame, fit, o, amount) {
    if (!amount || !o.refine) return null;
    const [matrix, bias, out, offset] = local,
      [v, w, h] = [fit.luma, frame.w, frame.h];
    const f = new Float32Array(16),
      mix = amount * o.deblur * 0.01 * o.refine * 0.01;
    return function localCorrection(x, y) {
      const p = y * w + x,
        l = v[p];
      let range = 0;
      for (let k = 0, r = 1; k < 16; k += 4, r = k === 12 ? 7 : r * 2) {
        const a = cap(x - r, 0, w - 1),
          b = cap(x + r, 0, w - 1),
          c = cap(y - r, 0, h - 1) * w,
          d = cap(y + r, 0, h - 1) * w;
        const u = v[a + c] - l,
          z = v[x + c] - l,
          j = v[b + c] - l,
          i = v[y * w + a] - l,
          m = v[y * w + b] - l,
          t = v[d + a] - l,
          s = v[d + x] - l,
          q = v[d + b] - l;
        const low = Math.min(u, z, j, i, m, t, s, q),
          high = Math.max(u, z, j, i, m, t, s, q);
        f[k] = clamp(low / 32);
        f[k + 1] = clamp(high / 32);
        f[k + 2] = clamp((u + z + j + i + m + t + s + q) / 256);
        f[k + 3] = clamp(
          (Math.abs(u) +
            Math.abs(z) +
            Math.abs(j) +
            Math.abs(i) +
            Math.abs(m) +
            Math.abs(t) +
            Math.abs(s) +
            Math.abs(q)) /
            256,
        );
        range = Math.max(range, high - low);
      }
      let value = offset[0];
      for (let j = 0, k = 0; j < 24; j++) {
        let hidden = bias[j];
        for (let a = 0; a < 16; a++) hidden += matrix[k++] * f[a];
        value += Math.max(0, hidden) * out[j];
      }
      const ceiling = 5 + range * (0.85 - 0.005 * o.ringing);
      return mix * cap(value * 32, -ceiling, ceiling) * cap(range / 9, 0, 1) * 2 ** ((50 - o.damping) / 80);
    };
  }

  function parameters(fit, o) {
    const found = fit.motion;
    const angle = o.manual ? o.angle : found.angle;
    const length = o.manual ? o.length : found.length;
    const confidence = o.manual ? 1 : cap((found.score - 0.105) / 0.1, 0, 1);
    return { angle, length, confidence, score: found.score };
  }
  // Tile padding keeps the periodic transform boundary away from the output.
  // Only the requested crop and its refinement halo need to be reconstructed.
  function restore(frame, fit, o, bounds) {
    const { w, h, src } = frame,
      L = fit.luma;
    const { angle, length, confidence } = parameters(fit, o);
    if (!o.deblur || !o.strength) return null;
    if (o.blind || (!o.manual && !confidence)) return adaptive(frame, fit, o, o.blind ? 1 : fit.motion.local);
    if (!length) return null;
    const span = length * (fit.proxy || 1),
      sigma = o.autoNoise ? fit.noise : o.noise;
    if (span < 0.65) return null;
    const n = 256,
      halo = 48,
      block = n - halo * 2,
      side = Math.ceil(w / block);
    const dx = Math.round((Math.cos((angle * pi) / 180) * span) / 2),
      dy = Math.round((Math.sin((angle * pi) / 180) * span) / 2);
    const [x0, y0, x1, y1] = bounds,
      ext = Math.ceil(span / 2) + 3;
    const key = [angle, span, o.shape, o.bend, o.damping, sigma].join("/");
    if (fit.cache?.key !== key) {
      const { re, im } = kernel(n, span, angle, o.manual ? o.shape : "line", o.bend);
      fft(re, im, n);
      const factor = 2 ** ((o.damping - 50) / 15);
      for (let i = 0, p = 0; i < n; i++)
        for (let j = 0; j < n; j++, p++) {
          const r2 = (Math.min(i, n - i) ** 2 + Math.min(j, n - j) ** 2) / (n * n);
          const reg = (0.0015 + 0.045 * r2 + (0.001 + 0.005 * r2) * sigma ** 1.7) * factor;
          const gain = (1 + reg) / (re[p] ** 2 + im[p] ** 2 + reg);
          re[p] *= gain;
          im[p] *= -gain;
        }
      fit.cache = { key, re, im, tiles: new Set(), raw: fit.cache?.raw || new Float32Array(w * h) };
    }
    const { re: hr, im: hi, tiles, raw } = fit.cache;
    let re, im;
    for (let y = Math.floor(Math.max(0, y0 - ext) / block) * block; y < Math.min(h, y1 + ext); y += block) {
      for (let x = Math.floor(Math.max(0, x0 - ext) / block) * block; x < Math.min(w, x1 + ext); x += block) {
        const tile = (y / block) * side + x / block;
        if (tiles.has(tile)) continue;
        if (!re) {
          re = new Float64Array(n * n);
          im = new Float64Array(n * n);
        }
        let sum = 0,
          count = 0;
        for (let j = 0, k = 0; j < n; j++) {
          const row = reflect(y + j - halo, h) * w;
          for (let i = 0; i < n; i++, k++) {
            const index = row + reflect(x + i - halo, w);
            if (src[4 * index + 3]) {
              re[k] = L[index];
              sum += re[k];
              count++;
            } else re[k] = NaN;
          }
        }
        const mean = sum / (count || 1);
        for (let j = 0, k = 0; j < n; j++)
          for (let i = 0; i < n; i++, k++) {
            const edge = Math.min(i, j, n - 1 - i, n - 1 - j);
            re[k] = Number.isFinite(re[k]) ? (re[k] - mean) * Math.min(1, edge / 16) : 0;
          }
        im.fill(0);
        fft(re, im, n);
        for (let i = 0; i < n * n; i++) {
          const a = re[i],
            b = im[i];
          re[i] = a * hr[i] - b * hi[i];
          im[i] = a * hi[i] + b * hr[i];
        }
        fft(re, im, n, true);
        for (let j = 0; j < block && j + y < h; j++)
          for (let i = 0; i < block && i + x < w; i++)
            raw[(j + y) * w + i + x] = re[(j + halo) * n + i + halo] + mean;
        tiles.add(tile);
      }
    }
    const mix = ((confidence * o.deblur) / 100) * Math.min(1, (12 / span) ** 0.75),
      neural = o.refine / 100,
      guard = o.ringing / 100,
      features = new Float32Array(12);
    return function correction(x, y) {
      const p = x + w * y,
        v = L[p],
        z = raw[p];
      const a = x ? p - 1 : p,
        b = x + 1 < w ? p + 1 : p,
        c = y ? p - w : p,
        d = y + 1 < h ? p + w : p;
      const e = cap(x + dx, 0, w - 1) + cap(y + dy, 0, h - 1) * w,
        f = cap(x - dx, 0, w - 1) + cap(y - dy, 0, h - 1) * w;
      const low = Math.min(L[a], L[b], L[c], L[d]),
        high = Math.max(L[a], L[b], L[c], L[d]);
      let diff = z - v;
      if (neural) {
        features[0] = clamp(diff / 32);
        features[1] = clamp(((L[a] + L[b] + L[c] + L[d]) * 0.25 - v) / 32);
        features[2] = clamp(((raw[a] + raw[b] + raw[c] + raw[d]) * 0.25 - z) / 32);
        features[3] = clamp((high - v) / 32);
        features[4] = clamp((low - v) / 32);
        features[5] = clamp((Math.max(raw[a], raw[b], raw[c], raw[d]) - z) / 32);
        features[6] = clamp((Math.min(raw[a], raw[b], raw[c], raw[d]) - z) / 32);
        features[7] = clamp(((L[e] + L[f]) * 0.5 - v) / 32);
        features[8] = clamp(((raw[e] + raw[f]) * 0.5 - z) / 32);
        features[9] = clamp(Math.abs(L[e] - L[f]) / 32);
        features[10] = clamp(Math.abs(raw[e] - raw[f]) / 32);
        features[11] = clamp(sigma / 8);
        let answer = C[0];
        for (let j = 0, i = 0; j < 24; j++) {
          let h = B[j];
          for (let k = 0; k < 12; k++) h += features[k] * W[i++];
          answer += Math.max(0, h) * U[j];
        }
        diff += (answer * 32 - diff) * neural;
      }
      const contrast = Math.max(high, L[e], L[f], v) - Math.min(low, L[e], L[f], v);
      const ceiling = 5 + contrast * 1.4;
      diff += (cap(diff, -ceiling, ceiling) - diff) * guard;
      const border = Math.min(x, w - 1 - x, y, h - 1 - y);
      return (
        cap(diff, -112, 112) * mix * Math.min(1, contrast / 2) * Math.min(1, 0.15 + border / (span * 1.2))
      );
    };
  }
  return { simulate, detect, parameters, restore };
}
if (typeof module !== "undefined")
  module.exports = motionTools(require("./motion-weights.js")(), require("./local-weights.js")());
