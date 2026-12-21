"use strict";
function documentScan(E) {
  const defaults = { mode: "color", paper: 85, contrast: 10, light: 0, threshold: 78, trim: 0, turn: 0 };
  const rect = (w, h) => E.rect(0, 0, w, h);
  function detect(image) {
    const { width: w, height: h } = image;
    // A plain, contrasting surround is needed to distinguish paper from text blocks.
    for (const threshold of [20, 12, 7]) {
      const { quads } = E.detect(image, { threshold, min: 12, skew: true });
      const q = quads.find((q) => E.area(q) > 0.14 * w * h && E.area(q) < 0.989 * w * h && E.valid(q, w, h));
      if (q) return q;
    }
    return null;
  }
  // Estimate paper brightness using the upper part of each tile's tone distribution.
  // Interpolation prevents visible seams. Avoid boosting dense ink to white.
  function clean(img, opts) {
    const { width: w, height: h, data: d } = img;
    const block = Math.max(12, Math.round(Math.max(w, h) / 25)),
      nx = Math.ceil(w / block),
      ny = Math.ceil(h / block);
    const paper = new Float32Array(nx * ny),
      hist = new Uint32Array(256);
    const amount = opts.paper / 100,
      slope = 1 + opts.contrast / 100;
    const offset = opts.light * 2.55 + 128 * (1 - slope);
    const lum = (i) => (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        hist.fill(0);
        let n = 0;
        for (let j = y * block; j < Math.min((y + 1) * block, h); j++)
          for (let i = x * block; i < Math.min((x + 1) * block, w); i++) {
            hist[lum((j * w + i) * 4)]++;
            n++;
          }
        let k = 255,
          sum = hist[k];
        while (k > 0 && sum < n * 0.13) sum += hist[--k];
        paper[y * nx + x] = Math.max(k, 100);
      }
    for (let y = 0; y < h; y++) {
      const v = Math.max(0, (y + 0.5) / block - 0.5),
        t = Math.floor(v),
        top = t * nx,
        bottom = Math.min(t + 1, ny - 1) * nx,
        fy = v - t;
      for (let x = 0; x < w; x++) {
        const u = Math.max(0, (x + 0.5) / block - 0.5),
          l = Math.floor(u),
          r = Math.min(l + 1, nx - 1),
          fx = u - l;
        const bg =
          (paper[top + l] * (1 - fx) + paper[top + r] * fx) * (1 - fy) +
          (paper[bottom + l] * (1 - fx) + paper[bottom + r] * fx) * fy;
        const gain = (1 + amount * (255 / bg - 1)) * slope;
        const i = (w * y + x) * 4;
        if (opts.mode === "color") {
          for (let k = i; k < i + 3; k++) d[k] = d[k] * gain + offset;
        } else {
          const g = lum(i) * gain + offset;
          d[i] = d[i + 1] = d[i + 2] = opts.mode === "ink" ? (g >= opts.threshold * 2.55 ? 255 : 0) : g;
        }
      }
    }
    return img;
  }
  function project(src, q, o, cap, quality = false) {
    if (!E.valid(q, src.width, src.height)) throw Error("Adjust the four corners to make a valid page.");
    const img = E.warp(src, { ...E.defaults, q, turn: o.turn, trim: o.trim }, cap, quality);
    return clean(img, o);
  }
  function paperSize(w, h, kind, mm) {
    const pts = 72 / 25.4;
    const [a, b] =
      kind === "letter"
        ? [612, 792]
        : kind === "a4"
          ? [210 * pts, 297 * pts]
          : [Math.min(w, h) * 0.36, Math.max(w, h) * 0.36];
    const [pw, ph] = w > h ? [b, a] : [a, b];
    const margin = kind === "auto" ? 0 : mm * pts,
      k = Math.min((pw - 2 * margin) / w, (ph - 2 * margin) / h);
    return { pw, ph, box: { x: (pw - k * w) / 2, y: (ph - k * h) / 2, width: k * w, height: k * h } };
  }
  return { defaults, rect, detect, clean, project, paperSize };
}
if (typeof module !== "undefined")
  module.exports = documentScan(require("../shared/photo-geometry/geometry.js"));
