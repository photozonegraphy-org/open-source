"use strict";
const Cinemagraph = (() => {
  const clock = (t) => {
    let ms = Math.round(t * 1000);
    const pad = (n) => String(Math.floor(n)).padStart(2, "0");
    return (
      pad(ms / 3600000) +
      ":" +
      pad((ms / 60000) % 60) +
      ":" +
      pad((ms / 1000) % 60) +
      "." +
      String(ms % 1000).padStart(3, "0")
    );
  };
  // A packet iterator returns decode order. The scrubber follows presentation order.
  function timeline(times) {
    const pts = Float64Array.from(times).sort();
    if (!pts.length) throw Error("No frames found.");
    for (let i = 0; i < pts.length; i++)
      if (!Number.isFinite(pts[i]) || pts[i] === pts[i - 1])
        throw Error("Ambiguous video timestamps. Try remuxing the clip.");
    return pts;
  }
  function locate(pts, elapsed) {
    let lo = 0,
      hi = pts.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid] - pts[0] <= elapsed + 1e-7) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function sample(pts, end, start, duration, fps) {
    const span = Math.min(end - pts[0] - start, duration);
    if (!(span > 0 && span <= 6 && start >= 0 && fps >= 1 && fps <= 24))
      throw Error("Choose a clip up to six seconds.");
    const n = Math.max(2, Math.round(span * fps));
    const ids = Array.from({ length: n }, (_, k) => locate(pts, start + (span * k) / n));
    if (ids[0] === ids.at(-1))
      throw Error("This range contains one sampled frame. Move the start or extend the clip.");
    return ids;
  }
  function sequence(n, mode, fade) {
    // Each entry selects a sample and, optionally, a second sample to dissolve into.
    const k = mode === "fade" && n > 2 ? clamp(Math.round((n * fade) / 100), 1, Math.floor(n / 2)) : 0;
    const steps = [];
    for (let i = k; i < n; i++) {
      const b = i - n + k;
      steps.push({ a: i, b: b >= 0 ? b : i, alpha: b >= 0 ? (b + 1) / (k + 1) : 0 });
    }
    if (mode === "bounce") for (let i = n - 2; i > 0; i--) steps.push({ a: i, b: i, alpha: 0 });
    if (mode === "reverse") steps.reverse();
    return steps;
  }
  function size(w, h, edge) {
    const k = Math.min(1, edge / Math.max(w, h));
    return [w, h].map((n) => Math.max(2, 2 * Math.round((n * k) / 2)));
  }
  function point(x, y, r, w, h) {
    const k = Math.min(r.width / w, r.height / h);
    return [(x - r.left - r.width / 2) / (w * k) + 0.5, (y - r.top - r.height / 2) / (h * k) + 0.5];
  }
  function delays(count, fps) {
    const t = (i) => Math.round((100 * i) / fps);
    return Array.from({ length: count }, (_, i) => 10 * (t(i + 1) - t(i)));
  }
  return { sample, sequence, size, clamp, point, clock, timeline, locate, delays };
})();
if (typeof module !== "undefined") module.exports = Cinemagraph;
