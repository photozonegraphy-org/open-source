"use strict";
const PhotoGif = (() => {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sizeOK = (w, h) =>
    [w, h].every((n) => Number.isInteger(n) && n >= 64 && n <= 1600) && w * h <= 1600000;
  const tick = (ms) => clamp(Math.round(ms / 10), 4, 1000) * 10;
  function timeline(photos, s) {
    const ids = Array.from(photos.keys());
    if (s.order === "reverse") ids.reverse();
    if (s.order === "bounce") ids.push(...ids.slice(1, -1).reverse());
    if (s.order === "bounce" && !s.loop && photos.length > 1) ids.push(0);
    const steps = [];
    let duration = 0;
    for (let i = 0; i < ids.length; i++) {
      const a = ids[i],
        b = ids[i + 1] ?? (s.loop ? ids[0] : a);
      const ms = tick(photos[a].ms || s.delay);
      // GIF uses centiseconds. Split each hold into exact ticks including transition samples.
      const n = a === b || s.effect === "cut" ? 0 : Math.min(s.steps, Math.floor(ms / 80));
      const fade = n ? Math.max(4, Math.floor(ms / 20 / n)) * 10 : 0;
      for (let j = 0; j <= n; j++) {
        const delay = j ? fade : ms - n * fade;
        steps.push({ a, b, t: j / (n + 1), start: duration, delay });
        duration += delay;
      }
    }
    return { steps, duration };
  }
  function at(seq, ms) {
    if (!seq.duration) return;
    const t = ((ms % seq.duration) + seq.duration) % seq.duration;
    let l = 0,
      r = seq.steps.length;
    while (r - l > 1) {
      const m = (l + r) >> 1;
      if (seq.steps[m].start <= t) l = m;
      else r = m;
    }
    return seq.steps[l];
  }
  function box(p, w, h) {
    const [a, b] = p.turn % 2 ? [p.h, p.w] : [p.w, p.h];
    const scale = p.fit ? Math.min(w / a, h / b) : Math.max(w / a, h / b) * p.zoom;
    const width = a * scale,
      height = b * scale;
    return {
      w: width,
      h: height,
      x: (w - width) * (p.fit ? 0.5 : p.x),
      y: (h - height) * (p.fit ? 0.5 : p.y),
      scale,
    };
  }
  function move(p, w, h, x, y) {
    const r = box(p, w, h);
    if (p.fit) return p;
    return {
      ...p,
      x: r.w > w + 0.001 ? clamp(p.x - x / (r.w - w), 0, 1) : p.x,
      y: r.h > h + 0.001 ? clamp(p.y - y / (r.h - h), 0, 1) : p.y,
    };
  }
  function reorder(list, i, j) {
    const copy = list.slice();
    copy.splice(j, 0, ...copy.splice(i, 1));
    return copy;
  }
  function dither(rgba, width) {
    const levels = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let i = 0; i < rgba.length; i += 4) {
      const off = (levels[(((i / 4 / width) | 0) & 3) * 4 + ((i >> 2) & 3)] - 7.5) * 1.7;
      for (let j = i; j < i + 3; j++) rgba[j] = clamp(rgba[j] + off, 0, 255);
    }
    return rgba;
  }
  const stem = (name) =>
    name
      .replace(/[^\p{L}\p{N}_-]+/gu, "-")
      .slice(0, 70)
      .replace(/^-+|-+$/g, "") || "animation";
  return { clamp, sizeOK, tick, timeline, at, box, move, reorder, dither, stem };
})();
if (typeof module !== "undefined") module.exports = PhotoGif;
