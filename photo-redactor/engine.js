"use strict";
const Redactor = (() => {
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  function box(a, b, W, H) {
    const x = clamp(Math.floor(Math.min(a.x, b.x)), 0, W - 1),
      y = clamp(Math.floor(Math.min(a.y, b.y)), 0, H - 1);
    return {
      x,
      y,
      w: clamp(Math.ceil(Math.max(a.x, b.x)) - x, 1, W - x),
      h: clamp(Math.ceil(Math.max(a.y, b.y)) - y, 1, H - y),
    };
  }
  function move(m, dx, dy, W, H) {
    const x = clamp(Math.round(m.x + dx), 0, W - m.w),
      y = clamp(Math.round(m.y + dy), 0, H - m.h);
    return { ...m, x, y };
  }
  function expand(m, n, W, H) {
    return { ...m, ...box({ x: m.x - n, y: m.y - n }, { x: m.x + m.w + n, y: m.y + m.h + n }, W, H) };
  }
  function corners({ x, y, w, h }) {
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  }
  function marker(points, r, W, H, color) {
    let left = W,
      top = H,
      right = 0,
      bottom = 0;
    for (const { x, y } of points) {
      left = Math.min(left, x - r);
      right = Math.max(right, x + r);
      top = Math.min(top, y - r);
      bottom = Math.max(bottom, y + r);
    }
    const b = box({ x: left, y: top }, { x: right, y: bottom }, W, H);
    return { ...b, type: "Brush", r, color, points: points.map((p) => [p.x - b.x, p.y - b.y]) };
  }
  function hits(m, p) {
    const x = p.x - m.x,
      y = p.y - m.y;
    if (x < 0 || x > m.w || y < 0 || y > m.h) return false;
    if (m.type === "Oval") return ((2 * x) / m.w - 1) ** 2 + ((2 * y) / m.h - 1) ** 2 <= 1;
    if (m.points)
      return m.points.some(([a, b], i, pts) => {
        const [c, d] = pts[i - 1] || pts[i],
          dx = a - c,
          dy = b - d;
        const t = clamp(((x - c) * dx + (y - d) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        return Math.hypot(x - c - t * dx, y - d - t * dy) <= m.r;
      });
    return true;
  }
  function paint(g, m) {
    const { x, y, w, h, color } = m;
    g.fillStyle = color;
    if (m.type === "Oval") {
      g.beginPath();
      g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      g.fill();
    } else if (m.points) {
      g.beginPath();
      g.lineWidth = m.r * 2;
      g.lineCap = g.lineJoin = "round";
      g.strokeStyle = color;
      const [a, b] = m.points[0];
      g.moveTo(x + a, y + b);
      for (const [px, py] of m.points) g.lineTo(x + px, y + py);
      g.stroke();
      g.beginPath();
      g.arc(x + a, y + b, m.r, 0, Math.PI * 2);
      g.fill();
    } else g.fillRect(x, y, w, h);
  }
  // Keep the detector's 4:3 input undistorted, including portrait shots.
  function letterbox(w, h) {
    const s = Math.min(320 / w, 240 / h);
    return { s, left: (320 - w * s) / 2, top: (240 - h * s) / 2 };
  }
  function face(f, tile, W, H, pad, color) {
    const { x, y, w, h } = tile,
      { s, left, top } = letterbox(w, h);
    const cx = (f.x - left) / s + x,
      cy = (f.y - top) / s + y;
    if (cx < x || cx > x + w || cy < y || cy > y + h) return null;
    const rx = (f.w * (0.5 + pad)) / s,
      ry = (f.h * (0.5 + pad)) / s;
    return { ...box({ x: cx - rx, y: cy - ry }, { x: cx + rx, y: cy + ry }, W, H), color, type: "Face" };
  }
  function overlap(a, b) {
    const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    return (w * h) / Math.min(a.w * a.h, b.w * b.h);
  }
  function tiles(W, H, detail) {
    const all = [{ x: 0, y: 0, w: W, h: H }];
    if (detail)
      for (const x of [0, 0.4])
        for (const y of [0, 0.4]) all.push({ x: x * W, y: y * H, w: 0.6 * W, h: 0.6 * H });
    return all;
  }
  return { box, move, expand, corners, marker, hits, paint, letterbox, face, overlap, tiles, clamp };
})();
if (typeof module !== "undefined") module.exports = Redactor;
