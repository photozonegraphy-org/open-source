"use strict";
function deflickerEngine() {
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const linear = Float64Array.from({ length: 256 }, (_, i) => {
    const v = i / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const encode = (v) =>
    Math.round(255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055, 0, 1));
  function meter({ data, width, height }) {
    const values = new Uint16Array(width * height);
    for (let i = 0; i < values.length; i++) {
      const j = i * 4;
      if (data[j + 3] < 128) {
        values[i] = 65535;
        continue;
      }
      const y = 0.2126 * linear[data[j]] + 0.7152 * linear[data[j + 1]] + 0.0722 * linear[data[j + 2]];
      values[i] = Math.round(y * 65534);
    }
    return { width, height, values };
  }
  // Fractional histogram trimming avoids sudden changes when a bin crosses a percentile.
  function measure({ values, width, height }, box = [0, 0, 1, 1], method = "trim") {
    const [x, y, r, b] = box,
      hist = new Uint32Array(2049);
    const x0 = clamp(Math.floor(width * x), 0, width - 1),
      x1 = clamp(Math.ceil(width * r), x0 + 1, width);
    const y0 = clamp(Math.floor(height * y), 0, height - 1),
      y1 = clamp(Math.ceil(height * b), y0 + 1, height);
    let n = 0,
      sum = 0,
      black = 0,
      white = 0;
    for (let row = y0; row < y1; row++)
      for (let col = x0; col < x1; col++) {
        const v = values[row * width + col];
        if (v === 65535) continue;
        if (v < 60) black++;
        if (v > 64500) white++;
        sum += v;
        n++;
        hist[clamp(Math.round(2048 + 128 * Math.log2(Math.max(1, v) / 65534)), 0, 2048)]++;
      }
    if (!n) return { ev: null, warning: true };
    let ev = Math.log2(Math.max(1, sum / n) / 65534);
    if (method !== "average") {
      const fraction = method === "median" ? 0.49 : 0.15;
      let count = 0,
        total = 0;
      for (let k = 0; k < hist.length; k++) {
        const end = count + hist[k];
        const weight = Math.max(0, Math.min(end, n * (1 - fraction)) - Math.max(count, n * fraction));
        total += (weight * (k - 2048)) / 128;
        count = end;
      }
      ev = total / (n * (1 - 2 * fraction));
    }
    return { ev, warning: (black + white) / n > 0.8 };
  }
  const median = (a) => {
    const t = a.slice().sort((a, b) => a - b);
    return (t[t.length >> 1] + t[(t.length - 1) >> 1]) / 2;
  };
  // Robust local straight-line fit in stops. Asymmetric windows at either end keep a linear ramp intact.
  function smooth(points, i, radius) {
    const a = points.filter((p) => Math.abs(p.i - i) <= radius);
    if (a.length < 3)
      return a.length
        ? median(a.map((p) => p.ev))
        : points.reduce((u, v) => (Math.abs(u.i - i) <= Math.abs(v.i - i) ? u : v)).ev;
    let slope = 0,
      base = median(a.map((p) => p.ev)),
      scale = Infinity;
    for (let pass = 0; pass < 3; pass++) {
      let w = 0,
        x = 0,
        y = 0,
        xx = 0,
        xy = 0;
      for (const p of a) {
        const d = p.i - i,
          err = Math.abs(p.ev - base - slope * d);
        const k = (1 - 0.5 * (d / (radius + 1)) ** 2) * Math.min(1, scale / Math.max(err, 0.00001));
        w += k;
        x += d * k;
        y += p.ev * k;
        xx += d * d * k;
        xy += d * p.ev * k;
      }
      slope = (w * xy - x * y) / (w * xx - x * x);
      base = (y - slope * x) / w;
      scale = Math.max(0.012, 1.7 * median(a.map((p) => Math.abs(p.ev - base - slope * (p.i - i)))));
    }
    return base;
  }
  function solve(frames, s) {
    const out = [];
    for (let start = 0, end; start < frames.length; start = end) {
      end = start + 1;
      while (end < frames.length && !frames[end].cut) end++;
      const segment = frames.slice(start, end).map((f, n) => ({ ...f, i: start + n }));
      const points = segment.filter((p) => p.ev != null && !p.ignore);
      const ref = points.find((p) => p.reference) || points[0];
      const anchors = segment.filter((p) => p.key != null);
      let left = anchors[0],
        right = left,
        j = 0;
      for (const f of segment) {
        while (right && right.i < f.i && j < anchors.length - 1) {
          left = right;
          right = anchors[++j];
        }
        const key = left
          ? left === right
            ? left.key
            : left.key + (right.key - left.key) * clamp((f.i - left.i) / (right.i - left.i), 0, 1)
          : 0;
        let target = f.ev;
        if (points.length && f.ev != null) {
          if (s.mode === "lock") target = ref.ev;
          else if (s.mode === "flat") target = median(points.map((p) => p.ev));
          else if (s.mode === "smooth") target = smooth(points, f.i, s.radius);
        }
        const raw = target == null ? 0 : ((target - f.ev) * s.strength) / 100;
        const auto = clamp(raw, -s.limit, s.limit);
        const delta = f.ev == null ? 0 : clamp(auto + key + s.bias, -5, 5);
        out.push({
          delta,
          auto,
          key,
          limited: Math.abs(raw) > s.limit + 1e-6,
          after: f.ev == null ? null : f.ev + delta,
        });
      }
    }
    return out;
  }
  function lookup(ev, protect) {
    const gain = 2 ** ev,
      lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      let v = linear[i] * gain;
      if (gain > 1 && protect > 0) {
        const knee = 1 - ((0.48 * protect) / 100) * Math.min(1, gain - 1);
        if (v > knee) v = knee + (1 - knee) * (1 - Math.exp(-(v - knee) / (1 - knee)));
      }
      lut[i] = encode(v);
    }
    return lut;
  }
  function apply(data, lut) {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = lut[data[i]];
      data[i + 1] = lut[data[i + 1]];
      data[i + 2] = lut[data[i + 2]];
    }
  }
  return { meter, measure, solve, lookup, apply, clamp, encode, linear };
}
if (typeof module !== "undefined") module.exports = deflickerEngine;
