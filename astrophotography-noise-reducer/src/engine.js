/* PhotoZone | multiscale residual estimator. Sample units are 0..255 at either depth. */
function buildAstro(accelerate) {
  const clip = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const defaults = {
    model: "classic",
    sigma: 0,
    luma: 72,
    color: 82,
    stars: 86,
    threshold: 3.5,
    detail: 35,
    shadows: 10,
    hot: 0,
    exposure: 0,
    stretch: 0,
    saturation: 100,
    black: 0,
  };
  function estimate(src, w, h, scale = 1) {
    // Diagonal Haar pairs can cancel almost perfectly on JPEGs and resampled skies.
    // Recheck weak channels across a wider baseline. The second difference cancels
    // linear gradients; a robust percentile and a cap limit the effect of structure.
    const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 180000)));
    const hist = Array.from({ length: 3 }, () => new Uint32Array(4096));
    let count = 0;
    function sample(i, j, k, m, den) {
      if (!src[i + 3] || !src[j + 3] || !src[k + 3] || !src[m + 3]) return;
      if (src[i] + src[i + 1] + src[i + 2] >= 762 * scale) return;
      // Black padding around a crop must not dominate the estimate.
      if (
        !src[i] &&
        !src[i + 1] &&
        !src[i + 2] &&
        !src[j] &&
        !src[j + 1] &&
        !src[j + 2] &&
        !src[k] &&
        !src[k + 1] &&
        !src[k + 2] &&
        !src[m] &&
        !src[m + 1] &&
        !src[m + 2]
      )
        return;
      const r = (src[i] - src[j] - src[k] + src[m]) / den,
        g = (src[i + 1] - src[j + 1] - src[k + 1] + src[m + 1]) / den,
        b = (src[i + 2] - src[j + 2] - src[k + 2] + src[m + 2]) / den;
      const l = (r + 2 * g + b) * 0.25;
      hist[0][Math.min(4095, Math.round(Math.abs(l) * 32))]++;
      hist[1][Math.min(4095, Math.round(Math.abs(r - l) * 32))]++;
      hist[2][Math.min(4095, Math.round(Math.abs(b - l) * 32))]++;
      count++;
    }
    function percentile(a, q, normal) {
      let i = 0,
        n = 0;
      while (i < a.length && (n += a[i]) < count * q) i++;
      return i / (32 * normal);
    }
    // Stagger both axes to avoid always measuring the same JPEG block phase.
    for (let y = 0, row = 0; y < h - 1; y += step, row++) {
      for (let x = row % step, col = 0; x < w - 1; x += step, col++) {
        const i = (Math.min(h - 2, y + (col % step)) * w + x) * 4,
          k = i + w * 4;
        sample(i, i + 4, k, k + 4, 2 * scale);
      }
    }
    const fine = hist.map((a) => percentile(a, 0.5, 0.67448975));
    if (fine[0] >= 3) return fine;
    hist.forEach((a) => a.fill(0));
    count = 0;
    const stride = Math.max(step, Math.floor(Math.sqrt((w * h) / 90000)));
    for (let y = 3, row = 0; y < h - 3; y += stride, row++) {
      for (let x = 3 + (row % stride); x < w - 3; x += stride) {
        const i = (y * w + x) * 4;
        sample(i - 12, i, i, i + 12, Math.sqrt(6) * scale);
        sample(i - w * 12, i, i, i + w * 12, Math.sqrt(6) * scale);
      }
    }
    return fine.map((value, k) => {
      const broad = percentile(hist[k], 0.65, 0.93458929);
      return Math.max(value, Math.min(3, broad * 0.84));
    });
  }
  function compile(model, kind) {
    const dims = { small: [6, 8, 1], medium: [12, 24, 12, 1], advanced: [20, 48, 32, 16, 1] }[kind];
    if (!dims || model.length !== dims.length - 1) throw Error("Incompatible model");
    const layers = model.map(({ w, b }, i) => {
      if (
        b.length !== dims[i + 1] ||
        w.length !== b.length ||
        w.some((r) => r.length !== dims[i]) ||
        ![...w.flat(), ...b].every(Number.isFinite)
      )
        throw Error("Invalid model data");
      return { w: new Float32Array(w.flat()), b: new Float32Array(b), out: new Float32Array(b.length) };
    });
    const kernel = accelerate?.(model, kind);
    const f = kernel?.features ?? new Float32Array(dims[0]);
    function predict(y, a, b, c, i, stride, inv) {
      f[0] = (y[i] - a[i]) * inv;
      f[1] = (y[i] - b[i]) * inv;
      const rings = f.length === 20 ? 2 : 1;
      for (let j = 0; j < rings; j++) {
        const base = j * 10 + 2;
        for (let k = 0; k < 4; k++) {
          const d = (k === 0 ? 1 : k === 1 ? stride : k === 2 ? stride + 1 : stride - 1) * (j + 1);
          f[base + k] = (y[i] - (y[i + d] + y[i - d]) * 0.5) * inv;
          if (f.length > 6) f[base + 4 + k] = Math.abs(y[i + d] - y[i - d]) * 0.5 * inv;
        }
      }
      if (f.length > 6) {
        f[10] = (a[i] - b[i]) * inv;
        f[11] = (b[i] - c[i]) * inv;
      }
      for (let k = 0; k < f.length; k++) f[k] = clip(f[k], -5, 5);
      if (kernel) return clip(kernel.predict(), -3, 3);
      let x = f;
      for (let j = 0; j < layers.length; j++) {
        const { w, b, out } = layers[j];
        for (let r = 0, t = 0; r < out.length; r++) {
          let v = b[r];
          for (let k = 0; k < x.length; k++) v += x[k] * w[t++];
          out[r] = v < 0 && out.length !== 1 ? v * 0.1 : v;
        }
        x = out;
      }
      return clip(x[0], -3, 3);
    }
    return predict;
  }
  function smooth(src, dst, tmp, w, h, s) {
    for (let y = 0; y < h; y++) {
      const end = (y + 1) * w - s;
      for (let i = y * w + s; i < end; i++) tmp[i] = (src[i - s] + 2 * src[i] + src[i + s]) * 0.25;
    }
    for (let i = w * s; i < w * (h - s); i++) dst[i] = (tmp[i - w * s] + 2 * tmp[i] + tmp[i + w * s]) * 0.25;
  }
  const shrink = (d, t) => {
    const q = (d * d) / (t * t);
    return d / (1 + q * q);
  };
  const reflect = (x, n) => (x < 0 ? -1 - x : x >= n ? 2 * n - 1 - x : x);
  // Halo covers the summed 1+2+4 wavelet radii. Never pad interior tile edges.
  function analyze(src, w, h, scale, stats, opt, net, cache, left, top, tw, th) {
    const W = tw + 16,
      H = th + 16;
    const [y, a, b, c, t, u, v, r1, r2, b1, b2] = Array.from({ length: 11 }, () => new Float32Array(W * H));
    const min = scale === 1 ? 0.38 : 0.01;
    const sig = clip(opt.sigma || Math.min(8, stats[0]), min, 60);
    const sr = clip(opt.sigma ? sig * 1.45 : Math.min(13, stats[1]), min, 90),
      sb = clip(opt.sigma ? sig * 1.45 : Math.min(13, stats[2]), min, 90);
    for (let j = 0, i = 0; j < H; j++)
      for (let k = 0; k < W; k++, i++) {
        const p = (reflect(top + j - 8, h) * w + reflect(left + k - 8, w)) * 4;
        const l = (src[p] + src[p + 1] * 2 + src[p + 2]) / (4 * scale);
        y[i] = l;
        u[i] = src[p] / scale - l;
        v[i] = src[p + 2] / scale - l;
      }
    smooth(y, a, t, W, H, 1);
    smooth(a, b, t, W, H, 2);
    smooth(b, c, t, W, H, 4);
    smooth(u, r1, t, W, H, 1);
    smooth(r1, r2, t, W, H, 2);
    smooth(v, b1, t, W, H, 1);
    smooth(b1, b2, t, W, H, 2);
    for (let j = 0; j < th; j++)
      for (let k = 0; k < tw; k++) {
        const i = (j + 8) * W + k + 8,
          p = ((top + j) * w + left + k) * 4;
        const hi = y[i] - a[i],
          mid = a[i] - b[i],
          lo = b[i] - c[i];
        const support = Math.max(0, ((a[i] - y[i] * 0.25) / 0.75 - c[i]) / (sig * 0.37));
        const strength = clip((support - opt.threshold + 1) / 2) * clip((y[i] - c[i]) / (2 * sig));
        const hot =
          opt.hot && y[i] - Math.max(y[i + 1], y[i - 1], y[i + W], y[i - W]) > opt.hot * sig && support < 2;
        const grad = (Math.abs(y[i - 1] - y[i + 1]) + Math.abs(y[i - W] - y[i + W])) / (sig * 2);
        const structure = clip(
          Math.max(Math.abs(mid) / sig - 0.45, Math.abs(lo) / sig - 0.25, (grad - 1.4) * 0.55),
        );
        const atten = (1 - opt.detail * 0.01 * structure) / (1 + 0.16 * Math.max(0, grad - 2.5) ** 2);
        let lum = net
          ? net(y, a, b, c, i, W, 1 / sig) * sig
          : shrink(hi, sig * 2.75) + shrink(mid, sig * 0.83) + shrink(lo, sig * 0.34);
        const red = shrink(u[i] - r1[i], sr * 3.5) + shrink(r1[i] - r2[i], sr * 1.25);
        const blue = shrink(v[i] - b1[i], sb * 3.5) + shrink(b1[i] - b2[i], sb * 1.25);
        cache[p] = hot ? hi / 0.75 : lum * atten;
        cache[p + 1] = hot ? (u[i] - r1[i]) / 0.75 : red;
        cache[p + 2] = hot ? (v[i] - b1[i]) / 0.75 : blue;
        cache[p + 3] = hot ? -1 : strength;
      }
  }
  function mix(src, scale, cache, out, mask, protection, opt, start = 0, end = src.length / 4) {
    const exposure = 2 ** opt.exposure,
      curve = opt.stretch,
      norm = Math.asinh(curve);
    const tone = curve || opt.exposure !== 0 || opt.saturation !== 100 || opt.black > 0;
    for (let n = start; n < end; n++) {
      const p = n * 4,
        hot = cache[p + 3] < 0;
      const weight = Math.max(0, cache[p + 3]) * opt.stars * 0.01;
      const hold = Math.max(weight, mask ? mask[n] / 255 : 0);
      if (protection) protection[n] = Math.round(hold * 255);
      const y = (src[p] + 2 * src[p + 1] + src[p + 2]) / (4 * scale);
      const gain = (1 - hold) * (1 - opt.shadows * 0.01 * clip(y / 125));
      const lum = cache[p] * (hot ? 1 : opt.luma * 0.01) * gain;
      const chroma = (hot ? 1 : opt.color * 0.01) * gain;
      const r = cache[p + 1] * chroma,
        b = cache[p + 2] * chroma;
      const l = (Math.max(0, y - lum - opt.black) * exposure) / 255;
      const ratio = curve && l > 0 ? Math.asinh(l * curve) / (l * norm) : 1;
      for (let k = 0; k < 3; k++) {
        let value = src[p + k] / scale - lum - (k === 0 ? r : k === 1 ? -(r + b) * 0.5 : b);
        if (tone) value = (l * 255 + (value - y + lum) * opt.saturation * 0.01 * exposure) * ratio;
        out[p + k] = Math.round(clip(value, 0, 255) * scale);
      }
      out[p + 3] = src[p + 3];
    }
  }
  function process(src, w, h, options = {}, net = null, mask = null, tile = 256) {
    const opt = { ...defaults, ...options },
      scale = src.BYTES_PER_ELEMENT === 2 ? 257 : 1;
    const stats = estimate(src, w, h, scale),
      cache = new Float32Array(src.length),
      out = new src.constructor(src.length);
    for (let y = 0; y < h; y += tile)
      for (let x = 0; x < w; x += tile)
        analyze(src, w, h, scale, stats, opt, net, cache, x, y, Math.min(tile, w - x), Math.min(tile, h - y));
    mix(src, scale, cache, out, mask, null, opt);
    return out;
  }
  return { defaults, estimate, compile, analyze, mix, process };
}
const Astro = buildAstro(typeof module !== "undefined" ? require("./simd.js") : undefined);
Astro.reference = buildAstro;
if (typeof module !== "undefined") module.exports = Astro;
