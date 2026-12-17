// All calculations are in analysis-grid coordinates. No browser APIs required.
(function (root) {
  "use strict";
  function compute({ data, width: w, height: h }, settings = {}) {
    const count = w * h,
      { method = "blend", color = 1, detail = 1, center = 0, smooth = 2 } = settings;
    if (!w || !h || data.length !== count * 4) throw Error("Invalid image grid");
    const array = () => new Float32Array(count);
    const L = array(),
      a = array(),
      b = array(),
      alpha = array();
    const linear = Float64Array.from({ length: 256 }, (_, i) =>
      i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
    );
    const f = (t) => (t > 0.00885645168 ? Math.cbrt(t) : 7.787037 * t + 16 / 116);
    let mass = 0,
      lm = 0,
      am = 0,
      bm = 0;
    for (let i = 0; i < count; i++) {
      const k = i * 4;
      const r = linear[data[k]],
        g = linear[data[k + 1]],
        blue = linear[data[k + 2]];
      const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * blue) / 0.95047);
      const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * blue);
      const z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * blue) / 1.08883);
      const weight = (alpha[i] = data[k + 3] / 255);
      L[i] = 116 * y - 16;
      a[i] = 500 * (x - y);
      b[i] = 200 * (y - z);
      mass += weight;
      lm += weight * L[i];
      am += weight * a[i];
      bm += weight * b[i];
    }
    if (!mass) return array();
    lm /= mass;
    am /= mass;
    bm /= mass;
    // Weighted box means via integral images. Ignore transparent pixels even at mask edges.
    const stride = w + 1;
    function integral(channel) {
      const plane = new Float64Array(stride * (h + 1));
      for (let y = 0; y < h; y++) {
        let sum = 0;
        for (let x = 0; x < w; x++) {
          const i = y * w + x,
            j = i + y + stride + 1;
          sum += alpha[i] * (channel ? channel[i] : 1);
          plane[j] = sum + plane[j - stride];
        }
      }
      return plane;
    }
    const weights = integral();
    function blur(channel, r) {
      if (!r) return channel;
      const plane = integral(channel),
        out = array();
      for (let y = 0; y < h; y++) {
        const top = Math.max(y - r, 0) * stride,
          bot = Math.min(h, y + r + 1) * stride;
        for (let x = 0; x < w; x++) {
          const left = Math.max(0, x - r),
            right = Math.min(w, x + r + 1);
          const p = top + left,
            q = top + right,
            s = bot + left,
            t = bot + right;
          const n = weights[t] - weights[s] - weights[q] + weights[p];
          if (n > 0.0001) out[y * w + x] = (plane[t] - plane[s] - plane[q] + plane[p]) / n;
        }
      }
      return out;
    }
    const global = array(),
      local = array(),
      edge = array();
    const unit = Math.max(1, Math.min(w, h) / 300);
    const fine = Math.max(1, Math.round(unit));
    for (const [channel, mean, factor] of [
      [L, lm, 1],
      [a, am, color],
      [b, bm, color],
    ]) {
      if (!factor) continue;
      const base = blur(blur(channel, fine), fine);
      for (let i = 0; i < count; i++) global[i] += ((base[i] - mean) * factor) ** 2;
      for (const radius of [5, 19, 55]) {
        const surround = blur(channel, Math.round(radius * unit));
        for (let i = 0; i < count; i++) local[i] += ((base[i] - surround[i]) * factor) ** 2;
      }
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x,
            left = x ? i - 1 : i,
            right = x < w - 1 ? i + 1 : i,
            top = y ? i - w : i,
            bot = y < h - 1 ? i + w : i;
          const dx = (alpha[left] ? base[left] : base[i]) - (alpha[right] ? base[right] : base[i]);
          const dy = (alpha[top] ? base[top] : base[i]) - (alpha[bot] ? base[bot] : base[i]);
          edge[i] += (dx * dx + dy * dy) * factor * factor;
        }
    }
    // Scale each channel by its high percentile with a floor for very small isolated details.
    function scale(c) {
      let high = 0,
        low = Infinity,
        valid = 0;
      for (let i = 0; i < count; i++)
        if (alpha[i]) {
          high = Math.max(high, c[i]);
          low = Math.min(low, c[i]);
          valid++;
        }
      if (high - low < 0.0001) return c.fill(0);
      const hist = new Uint32Array(2049);
      for (let i = 0; i < count; i++) if (alpha[i]) hist[Math.floor(((c[i] - low) / (high - low)) * 2048)]++;
      let top = 2048,
        total = 0;
      while (top > 0 && (total += hist[top]) < valid * 0.005) top--;
      // A narrow outline can sit below a nearly uniform background. Use the low
      // percentile as baseline but preserve a dark feature on a flat light field.
      let floor = 0,
        seen = 0;
      while (floor < top && (seen += hist[floor]) < valid * 0.04) floor++;
      const span = high - low;
      const baseline = Math.min(0.2, floor / 2048);
      low += span * baseline;
      const range = span * Math.max(0.32, top / 2048 - baseline);
      for (let i = 0; i < count; i++) c[i] = alpha[i] ? Math.min(1, Math.max(0, (c[i] - low) / range)) : 0;
      return c;
    }
    for (let i = 0; i < count; i++) {
      global[i] = Math.sqrt(global[i]);
      local[i] = Math.sqrt(local[i]);
      edge[i] = Math.sqrt(edge[i]);
    }
    scale(global);
    scale(local);
    const texture = scale(blur(edge, Math.round(4 * unit)));
    const out = array();
    for (let i = 0; i < count; i++) {
      const dx = ((i % w) + 0.5) / w - 0.5,
        dy = (Math.floor(i / w) + 0.5) / h - 0.5;
      const bias = 1 - center * (1 - Math.exp(-5 * (dx * dx + dy * dy)));
      const value =
        method === "global"
          ? global[i]
          : method === "local"
            ? local[i]
            : method === "edge"
              ? texture[i]
              : 0.46 * global[i] + 0.34 * local[i] + 0.2 * detail * texture[i];
      out[i] = bias * value;
    }
    const radius = Math.round(smooth * unit);
    const result = blur(blur(out, radius), radius);
    let max = 0;
    for (let i = 0; i < count; i++) {
      result[i] *= alpha[i];
      max = Math.max(max, result[i]);
    }
    if (max > 0.0001) for (let i = 0; i < count; i++) result[i] /= max;
    return result;
  }
  function summarize(map, w, h, threshold, box = { x: 0, y: 0, w, h }) {
    const hist = new Uint32Array(20),
      regions = new Float64Array(9);
    let sum = 0,
      above = 0,
      peak = 0,
      pos = -1,
      cx = 0,
      cy = 0,
      part = 0,
      n = 0,
      regionPeak = 0;
    for (let i = 0; i < map.length; i++) {
      const x = i % w,
        y = Math.floor(i / w),
        v = map[i];
      sum += v;
      cx += (x + 0.5) * v;
      cy += (y + 0.5) * v;
      hist[Math.min(19, Math.floor(v * 20))]++;
      if (v >= threshold) above++;
      if (v > peak) {
        peak = v;
        pos = i;
      }
      regions[Math.floor((y * 3) / h) * 3 + Math.floor((x * 3) / w)] += v;
      if (x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h) {
        n++;
        part += v;
        regionPeak = Math.max(regionPeak, v);
      }
    }
    return {
      hist: [...hist],
      thirds: Array.from(regions, (v) => (sum ? v / sum : 0)),
      mean: sum / map.length,
      coverage: above / map.length,
      peak,
      pos,
      centroid: sum ? [cx / sum, cy / sum] : null,
      regionMean: n ? part / n : 0,
      regionShare: sum ? part / sum : 0,
      regionPeak,
    };
  }
  // Maximize retained saliency at a fixed aspect and scale. Break ties toward the image center.
  function crop(map, w, h, ratio, zoom = 1) {
    const cw = Math.min(w, Math.max(1, Math.round(Math.min(w, h * ratio) / zoom)));
    const ch = Math.min(h, Math.max(1, Math.round(Math.min(h, w / ratio) / zoom)));
    const col = new Float64Array(w);
    let best = -1,
      distance = Infinity,
      rect;
    for (let y = 0; y < h; y++) {
      let total = 0;
      for (let x = 0; x < w; x++) {
        col[x] += map[y * w + x] - (y >= ch ? map[(y - ch) * w + x] : 0);
        total += col[x] - (x >= cw ? col[x - cw] : 0);
        if (y + 1 < ch || x + 1 < cw) continue;
        const d = (2 * (x + 1) - cw - w) ** 2 + (2 * (y + 1) - ch - h) ** 2;
        if (total > best + 1e-8 || (Math.abs(total - best) <= 1e-8 && d < distance)) {
          best = total;
          distance = d;
          rect = { x: x + 1 - cw, y: y + 1 - ch, w: cw, h: ch };
        }
      }
    }
    return rect;
  }
  const api = { compute, summarize, crop };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PZSaliency = api;
})(globalThis);
