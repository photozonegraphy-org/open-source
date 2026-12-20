"use strict";
function trailEngine() {
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const length = (l) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
  const median = (a, b, c) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  function coords(l, k = 1, ox = 0, oy = 0) {
    return {
      ...l,
      x1: l.x1 * k - ox,
      y1: l.y1 * k - oy,
      x2: l.x2 * k - ox,
      y2: l.y2 * k - oy,
      width: l.width * k,
    };
  }
  // Find narrow bright ridges with darker samples on BOTH sides. Ordinary step edges fail this test.
  function detect(
    { data, width: w, height: h },
    { sensitivity = 60, min = 12, dashed = true, sky = 100 } = {},
  ) {
    const H = Math.round((h * sky) / 100),
      y = new Float32Array(w * h);
    for (let i = 0; i < y.length; i++) {
      const k = i * 4;
      y[i] = ((0.28 * data[k] + 0.54 * data[k + 1] + 0.18 * data[k + 2]) * data[k + 3]) / 255;
    }
    const limit = Math.max(3, Math.pow(2, 6 - sensitivity * 0.048)),
      points = [];
    const offsets = [1, w, w + 1, w - 1];
    for (let row = 4; row < H - 4; row++)
      for (let col = 4; col < w - 4; col++) {
        const n = row * w + col,
          mid = y[n];
        if (mid < limit) continue;
        let peak = 0;
        for (const d of offsets) {
          if (mid < y[n - d] || mid <= y[n + d]) continue;
          const v = mid - Math.max(y[n - 4 * d], y[n + 4 * d]);
          if (v > peak) peak = v;
        }
        if (peak >= limit) points.push({ x: col, y: row, v: peak });
      }
    if (points.length < 12) return [];
    // Bound the accumulator workload in textured scenes. Reserve points throughout the field.
    let sample = points;
    if (points.length > 24000) {
      sample = [];
      const stride = points.length / 24000;
      for (let i = 0; i < 24000; i++) sample.push(points[Math.floor(i * stride)]);
    }
    const diag = Math.ceil(Math.hypot(w, h)),
      bins = new Uint16Array(2 * diag + 8),
      peaks = [];
    const minLen = Math.max(26, (Math.max(w, h) * min) / 100);
    for (let j = 0; j < 360; j++) {
      const angle = (j * Math.PI) / 360,
        u = Math.cos(angle),
        v = Math.sin(angle);
      bins.fill(0);
      for (const p of sample) bins[Math.round(p.y * u - p.x * v) + diag]++;
      let best = 0;
      for (let k = 2; k < bins.length - 2; k++) {
        const votes = bins[k] * 2 + bins[k - 1] + bins[k + 1];
        if (votes < Math.max(14, minLen * 0.18) || bins[k] < bins[k - 1] || bins[k] <= bins[k + 1]) continue;
        if (best && votes < best * 0.22) continue;
        best = Math.max(best, votes);
        peaks.push({ votes, k: k - diag, u, v });
      }
    }
    peaks.sort((a, b) => b.votes - a.votes);
    const hits = [];
    for (const { u, v, k } of peaks.slice(0, 130)) {
      const line = [];
      for (const p of sample) {
        const r = p.y * u - p.x * v - k;
        if (Math.abs(r) < 3.7) line.push({ t: p.x * u + p.y * v, r, v: p.v });
      }
      line.sort((a, b) => a.t - b.t);
      const gap = dashed ? Math.max(11, diag * 0.021) : 7;
      for (let start = 0, end; start < line.length; start = end) {
        end = start + 1;
        while (end < line.length && line[end].t - line[end - 1].t <= gap) end++;
        if (end - start < 12) continue;
        const a = line[start].t,
          b = line[end - 1].t;
        if (b - a < minLen) continue;
        let offset = 0,
          slope = 0;
        for (const tolerance of [3.7, 1.85, 1.1]) {
          let n = 0,
            st = 0,
            sr = 0,
            str = 0,
            stt = 0;
          for (let i = start; i < end; i++) {
            const { t, r, v: strength } = line[i];
            if (Math.abs(r - offset - slope * t) > tolerance) continue;
            const weight = Math.min(3, Math.sqrt(strength / limit));
            n += weight;
            st += weight * t;
            sr += weight * r;
            str += weight * t * r;
            stt += weight * t * t;
          }
          if (n < 6 || stt * n - st * st < 1e-6) break;
          slope = (str * n - st * sr) / (stt * n - st * st);
          offset = (sr - st * slope) / n;
        }
        const valid = line.slice(start, end).filter((p) => Math.abs(p.r - offset - slope * p.t) < 1.05);
        if (valid.length < 12) continue;
        const occupied = new Set(valid.map((p) => Math.floor((p.t - a) / 2)));
        const fill = occupied.size / (1 + Math.floor((b - a) / 2));
        if (fill < (dashed ? 0.42 : 0.73)) continue;
        // Reject chains of point sources with very short lit sections.
        let adjacent = 0;
        for (const n of occupied) if (occupied.has(n - 1) && occupied.has(n + 1)) adjacent++;
        if (adjacent < occupied.size * 0.33) continue;
        const point = (t) => [
          clamp(t * u - (k + offset + t * slope) * v, 0, w - 1),
          clamp(t * v + (k + offset + t * slope) * u, 0, h - 1),
        ];
        const [x1, y1] = point(valid[0].t - 3),
          [x2, y2] = point(valid.at(-1).t + 3);
        const result = {
          x1,
          y1,
          x2,
          y2,
          width: 8,
          fill: Math.round(fill * 100),
          score: fill * occupied.size,
        };
        if (length(result) >= minLen) hits.push(result);
      }
    }
    const found = [];
    for (const item of hits.sort((a, b) => b.score - a.score)) {
      const cx = (item.x1 + item.x2) / 2,
        cy = (item.y1 + item.y2) / 2;
      if (
        found.some((l) => {
          const dx = l.x2 - l.x1,
            dy = l.y2 - l.y1,
            len = length(l);
          const parallel =
            Math.abs(dx * (item.y2 - item.y1) - dy * (item.x2 - item.x1)) / (len * length(item));
          return (
            parallel < 0.055 &&
            Math.abs(dx * (cy - l.y1) - dy * (cx - l.x1)) / len < 7 &&
            Math.hypot(cx - (l.x1 + l.x2) / 2, cy - (l.y1 + l.y2) / 2) < (len + length(item)) * 0.53
          );
        })
      )
        continue;
      found.push(item);
      if (found.length === 16) break;
    }
    return found;
  }
  // Visit the exact strip around a segment rather than its full bounding rectangle.
  function walk(w, h, l, fn) {
    const dx = l.x2 - l.x1,
      dy = l.y2 - l.y1,
      len = Math.hypot(dx, dy);
    const r = Math.max(0.65, l.width / 2),
      u = len ? dx / len : 1,
      v = len ? dy / len : 0;
    const horizontal = Math.abs(u) >= Math.abs(v),
      a = horizontal ? l.x1 : l.y1,
      b = horizontal ? l.x2 : l.y2;
    const low = Math.max(0, Math.floor(Math.min(a, b) - r)),
      high = Math.min((horizontal ? w : h) - 1, Math.ceil(Math.max(a, b) + r));
    for (let i = low; i <= high; i++) {
      const mid = horizontal ? l.y1 + ((i - a) * v) / u : l.x1 + ((i - a) * u) / v;
      const band = r / Math.max(Math.abs(u), Math.abs(v));
      const last = Math.min((horizontal ? h : w) - 1, Math.ceil(mid + band));
      for (let j = Math.max(0, Math.floor(mid - band)); j <= last; j++) {
        const x = horizontal ? i : j,
          y = horizontal ? j : i;
        const t = clamp((x - l.x1) * u + (y - l.y1) * v, 0, len);
        const dist = Math.hypot(x - l.x1 - u * t, y - l.y1 - v * t);
        if (dist <= r) fn(x, y, dist / r, (y - l.y1) * u - (x - l.x1) * v, u, v, r);
      }
    }
  }
  function repair({ data, width: w, height: h }, lines, guards, opt, maskOnly = false) {
    const mask = new Uint8Array(w * h),
      out = maskOnly ? null : new Uint8ClampedArray(data);
    for (const stroke of guards) {
      for (let n = 0; n < stroke.points.length; n++) {
        const [x1, y1] = stroke.points[Math.max(0, n - 1)],
          [x2, y2] = stroke.points[n];
        walk(w, h, { x1, y1, x2, y2, width: stroke.width }, (x, y) => (mask[y * w + x] = 255));
      }
    }
    function pixel(x, y) {
      return 4 * (clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1));
    }
    for (const line of lines) {
      if (!line.enabled || length(line) < 0.5) continue;
      walk(w, h, line, (x, y, dist, d, u, v, r) => {
        const n = y * w + x,
          j = n * 4;
        if (mask[n] === 255 || !data[j + 3]) return;
        const reach = r + Math.max(1, opt.gap),
          a = reach - d,
          b = reach + d;
        const ax = x - v * a,
          ay = y + u * a,
          bx = x + v * b,
          by = y - u * b;
        const validA = ax >= 0 && ay >= 0 && ax <= w - 1 && ay <= h - 1,
          validB = bx >= 0 && by >= 0 && bx <= w - 1 && by <= h - 1;
        if (!validA && !validB) return;
        let mix = validA ? (validB ? b / (reach * 2) : 1) : 0;
        const ia = pixel(ax, ay),
          ib = pixel(bx, by);
        const ia1 = pixel(ax - u * 2, ay - v * 2),
          ia2 = pixel(ax + u * 2, ay + v * 2),
          ib1 = pixel(bx - u * 2, by - v * 2),
          ib2 = pixel(bx + u * 2, by + v * 2);
        const strength = (opt.strength / 100) * clamp((1 - dist) / Math.max(0.0001, opt.feather / 100), 0, 1);
        if (!strength) return;
        let delta = 0;
        const span = Math.max(3, r * 1.6);
        const p1 = pixel(x - u * span, y - v * span),
          p2 = pixel(x + u * span, y + v * span),
          p3 = pixel(x - u * span * 2, y - v * span * 2),
          p4 = pixel(x + u * span * 2, y + v * span * 2);
        for (let c = 0; c < 3; c++) {
          const left = median(data[ia + c], data[ia1 + c], data[ia2 + c]),
            right = median(data[ib + c], data[ib1 + c], data[ib2 + c]);
          let target = left * mix + right * (1 - mix);
          const old = data[j + c];
          if (opt.mode === "subtract") {
            const profile = median(data[p1 + c], data[p2 + c], (data[p3 + c] + data[p4 + c]) * 0.5);
            target += Math.max(0, old - profile);
          }
          if (opt.mode === "texture") {
            const residual = (data[ia + c] - left) * mix + (data[ib + c] - right) * (1 - mix);
            target += clamp(residual, -8, 8);
          }
          if (opt.only) target = Math.min(old, target);
          const value = Math.round(old + (target - old) * strength);
          if (out && Math.abs(old - value) > Math.abs(old - out[j + c])) out[j + c] = value;
          delta = Math.max(delta, Math.abs(value - old));
        }
        if (delta) mask[n] = Math.max(mask[n], Math.round(254 * strength));
      });
    }
    for (let n = 0; n < mask.length; n++) if (mask[n] === 255) mask[n] = 0;
    return { out, mask };
  }
  return { detect, repair, coords, clamp, length };
}
if (typeof module !== "undefined") module.exports = trailEngine;
