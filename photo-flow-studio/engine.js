"use strict";
// Stroke coordinates are fractions of the image. Brush radii use the short side.
const PhotoFlow = (() => {
  function dimensions(w, h, max) {
    const s = Math.min(1, max / Math.max(w, h));
    return [w, h].map((v) => Math.max(2, Math.round((v * s) / 2) * 2));
  }
  const tau = Math.PI * 2;
  function field(w, h, strokes) {
    const x = new Float32Array(w * h),
      y = new Float32Array(w * h),
      mask = new Float32Array(w * h);
    for (const stroke of strokes) {
      const { points, type } = stroke,
        r = stroke.radius * Math.min(w, h);
      const [x0, y0] = points[0],
        [x1, y1] = points[points.length - 1];
      const dx = (x1 - x0) * w,
        dy = (y1 - y0) * h,
        d = Math.hypot(dx, dy) || 1;
      const fx = dx / d,
        fy = dy / d;
      // A stroke covers the union of its segments. Repeated samples cannot compound the feather.
      const weights = new Float32Array(w * h);
      let minx = w,
        maxx = 0,
        miny = h,
        maxy = 0;
      for (let j = 0; j < Math.max(points.length - 1, 1); j++) {
        const a = points[j],
          b = points[j + 1] || a;
        const ax = a[0] * w - 0.5,
          ay = a[1] * h - 0.5,
          bx = b[0] * w - 0.5,
          by = b[1] * h - 0.5;
        const u = bx - ax,
          v = by - ay,
          k = 1 / (u * u + v * v || 1);
        const l = Math.max(0, Math.floor(Math.min(ax, bx) - r)),
          t = Math.max(0, Math.floor(Math.min(ay, by) - r));
        const right = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + r)),
          bottom = Math.min(h - 1, Math.ceil(Math.max(ay, by) + r));
        minx = Math.min(l, minx);
        miny = Math.min(t, miny);
        maxx = Math.max(right, maxx);
        maxy = Math.max(bottom, maxy);
        for (let row = t; row <= bottom; row++)
          for (let col = l; col <= right; col++) {
            const s = Math.max(0, Math.min(1, ((col - ax) * u + (row - ay) * v) * k));
            const du = col - ax - s * u,
              dv = row - ay - s * v;
            const q = Math.max(0, Math.min(1, (1 - Math.sqrt(du * du + dv * dv) / r) * 1.55));
            const i = row * w + col;
            weights[i] = Math.max(weights[i], q * q * (3 - 2 * q));
          }
      }
      for (let row = miny; row <= maxy; row++)
        for (let col = minx; col <= maxx; col++) {
          const i = row * w + col,
            z = weights[i];
          if (type === "hold") mask[i] = Math.max(mask[i], z);
          else if (type === "release") mask[i] *= 1 - z;
          else {
            x[i] = x[i] * (1 - z) + (type === "arrow" ? fx * z : 0);
            y[i] = y[i] * (1 - z) + (type === "arrow" ? fy * z : 0);
          }
        }
    }
    return { x, y, mask, w, h };
  }
  function prepare(src, w, h, f) {
    const dst = new Uint8ClampedArray(src);
    const offset = new Int32Array(w * h),
      vx = new Float32Array(w * h),
      vy = new Float32Array(w * h),
      sn = new Float32Array(w * h),
      cs = new Float32Array(w * h);
    let n = 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = Math.max(0, Math.min(f.w - 1.00001, ((i + 0.5) * f.w) / w - 0.5)),
          y = Math.max(0, Math.min(f.h - 1.00001, ((j + 0.5) * f.h) / h - 0.5));
        const a = x | 0,
          b = y | 0,
          k = b * f.w + a,
          s = x - a,
          t = y - b;
        const sample = (v) =>
          (v[k] * (1 - s) + v[k + 1] * s) * (1 - t) + (v[k + f.w] * (1 - s) + v[k + f.w + 1] * s) * t;
        const alpha = 1 - sample(f.mask);
        const dx = sample(f.x) * alpha,
          dy = sample(f.y) * alpha;
        if (Math.abs(dx) + Math.abs(dy) < 0.001) continue;
        offset[n] = j * w + i;
        vx[n] = dx;
        vy[n] = dy;
        const wave =
          ((j / h) * 16 + Math.sin((i / w) * 18 + (j / h) * 30) * 0.2 + Math.sin((j / h) * 74) * 0.45) * tau;
        sn[n] = Math.sin(wave);
        cs[n] = Math.cos(wave);
        n++;
      }
    function frame(phase, mode, amount, reverse = false) {
      const p = phase - Math.floor(phase),
        dir = reverse ? -1 : 1;
      const amp = (amount * Math.min(w, h)) / 100,
        angle = p * tau * dir;
      const flow = mode === "flow",
        wave = mode === "wave";
      const s = Math.sin(angle),
        c = Math.cos(angle),
        blend = (1 + Math.cos(Math.PI * p)) * 0.5;
      const alt = p - 1;
      const width = w * 4;
      function pixel(x, y, index, mix) {
        x = Math.max(0, Math.min(w - 1.000001, x));
        y = Math.max(0, Math.min(h - 1.000001, y));
        const l = x | 0,
          t = y | 0,
          dx = x - l,
          dy = y - t,
          k = (t * w + l) * 4;
        const a = (1 - dx) * (1 - dy),
          b = dx * (1 - dy),
          d = (1 - dx) * dy,
          e = dx * dy;
        for (let ch = 0; ch < 3; ch++) {
          const i = k + ch,
            z = src[i] * a + src[i + 4] * b + src[i + width] * d + src[i + width + 4] * e;
          dst[index + ch] = mix === 1 ? z : dst[index + ch] * (1 - mix) + z * mix;
        }
      }
      if (!amp || (!wave && p === 0)) {
        dst.set(src);
        return dst;
      }
      for (let j = 0; j < n; j++) {
        const i = offset[j],
          y = (i / w) | 0,
          x = i - y * w;
        const k = flow ? p * dir : wave ? (sn[j] * c + cs[j] * s) * 0.28 : s * 0.5;
        const dx = vx[j] * amp,
          dy = vy[j] * amp;
        pixel(x - dx * k, y - dy * k, i * 4, 1);
        if (flow) pixel(x - dx * alt * dir, y - dy * alt * dir, i * 4, 1 - blend);
      }
      return dst;
    }
    return { frame, count: n };
  }
  return { dimensions, field, prepare };
})();
if (typeof module !== "undefined") module.exports = PhotoFlow;

function validateFlowPreset(d) {
  const valid = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
  if (
    d?.version !== 1 ||
    !["flow", "wave", "swing"].includes(d.mode) ||
    typeof d.reverse !== "boolean" ||
    !Number.isInteger(d.seconds) ||
    d.seconds < 1 ||
    d.seconds > 8 ||
    !Number.isFinite(d.amount) ||
    d.amount < 0 ||
    d.amount > 16 ||
    !Number.isInteger(d.amount * 2) ||
    !Array.isArray(d.strokes) ||
    d.strokes.length > 80
  )
    throw Error();
  let samples = 0;
  const strokes = d.strokes.map(({ points, type, radius }) => {
    if (
      !["arrow", "hold", "erase", "release"].includes(type) ||
      !valid(radius) ||
      radius < 0.02 ||
      radius > 0.4 ||
      !Array.isArray(points) ||
      !points.length ||
      points.length > 400 ||
      (type === "arrow" && points.length !== 2)
    )
      throw Error();
    let previous;
    for (const p of points) {
      if (!Array.isArray(p) || p.length !== 2 || !p.every(valid)) throw Error();
      if (previous) samples += Math.hypot(previous[0] - p[0], previous[1] - p[1]);
      previous = p;
    }
    if (samples > 400) throw Error();
    return { points, type, radius };
  });
  return { strokes, mode: d.mode, seconds: d.seconds, amount: d.amount, reverse: d.reverse };
}
if (typeof module !== "undefined") module.exports.validateFlowPreset = validateFlowPreset;
