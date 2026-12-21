"use strict";
const FrameTools = (() => {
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
  function parse(s) {
    const parts = s.trim().split(":");
    if (
      parts.length > 3 ||
      !parts.every((p, i) => (i === parts.length - 1 ? /^(?:\d+|\d*\.\d+)$/.test(p) : /^\d+$/.test(p))) ||
      parts.slice(1).some((v) => +v >= 60)
    )
      return NaN;
    return parts.reduce((n, v) => 60 * n + Number(v), 0);
  }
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
  function nearby(n, i) {
    const start = Math.max(0, Math.min(n - 7, i - 3));
    return Array.from({ length: Math.min(7, n) }, (_, k) => k + start);
  }
  function detail({ data, width: w, height: h }) {
    const l = new Float32Array(w * h);
    for (let i = 0; i < l.length; i++)
      l[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
    let sum = 0;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        sum += (4 * l[p] - l[p - 1] - l[p + 1] - l[p - w] - l[p + w]) ** 2;
      }
    return sum / Math.max(1, (w - 2) * (h - 2));
  }
  function filename(name, i, t, type) {
    const stem =
      name
        .replace(/\.[^.]+$/, "")
        .replace(/[^\p{L}\p{N}_-]/gu, "_")
        .slice(0, 75) || "video";
    return (
      stem +
      "-f" +
      String(i + 1).padStart(6, "0") +
      "-" +
      clock(t).replace(/[:.]/g, "-") +
      "." +
      (type === "jpeg" ? "jpg" : type)
    );
  }
  return { parse, clock, timeline, locate, nearby, detail, filename };
})();
if (typeof module !== "undefined") module.exports = FrameTools;
