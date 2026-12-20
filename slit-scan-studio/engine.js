"use strict";
function slitEngine() {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  function defaults(n) {
    return {
      axis: "x",
      mode: "fixed",
      slit: 50,
      travel: 72,
      wave: 0,
      cycles: 2,
      knots: Array(65).fill(0.5),
      start: 1,
      end: n,
      reverse: false,
      blend: true,
      curve: "linear",
      repeats: 1,
      bounce: false,
      width: 1920,
      height: 1080,
      exposure: 0,
      contrast: 100,
      sat: 100,
    };
  }
  const choices = {
    axis: ["x", "y"],
    mode: ["fixed", "sweep", "slice", "draw"],
    curve: ["linear", "in", "out", "ease"],
  };
  const ranges = {
    slit: [0, 100],
    travel: [-100, 100],
    wave: [0, 45],
    cycles: [1, 12],
    repeats: [1, 8],
    width: [32, 8192],
    height: [32, 8192],
    exposure: [-2, 2],
    contrast: [0, 200],
    sat: [0, 200],
  };
  function settings(obj, n) {
    const s = defaults(n);
    for (const k of Object.keys(s)) {
      const v = obj[k];
      if (k === "knots") {
        if (!Array.isArray(v) || v.length !== 65 || !v.every((a) => Number.isFinite(a) && a >= 0 && a <= 1))
          throw Error("Invalid scan path.");
        s.knots = v.slice();
        continue;
      }
      if (k in choices) {
        if (!choices[k].includes(v)) throw Error("Invalid scan option.");
      } else if (typeof s[k] === "boolean") {
        if (typeof v !== "boolean") throw Error("Invalid switch.");
      } else {
        const [a, b] = ranges[k] || [1, n];
        if (
          !Number.isFinite(v) ||
          v < a ||
          v > b ||
          (k !== "exposure" && k !== "slit" && !Number.isInteger(v))
        )
          throw Error("Check " + k + " in the scan settings.");
      }
      s[k] = v;
    }
    if (s.start >= s.end) throw Error("Select at least two frames.");
    if (s.width * s.height > 16000000) throw Error("Keep the output within 16 megapixels.");
    return s;
  }
  function time(x, s) {
    const z = clamp(x) * s.repeats,
      k = Math.min(s.repeats - 1, Math.floor(z));
    let t = z - k;
    if (s.bounce && k % 2) t = 1 - t;
    if (s.curve === "ease") t = t * t * (3 - 2 * t);
    if (s.curve === "in") t = t * t;
    if (s.curve === "out") t = 1 - (1 - t) ** 2;
    return s.reverse ? 1 - t : t;
  }
  function path(x, s) {
    if (s.mode === "slice") return x;
    if (s.mode === "draw") {
      const z = clamp(x) * 64,
        j = Math.min(63, Math.floor(z));
      return s.knots[j] + (z - j) * (s.knots[j + 1] - s.knots[j]);
    }
    const p = s.slit / 100;
    return s.mode === "fixed"
      ? p
      : clamp(p + (s.travel / 100) * (x - 0.5) + (s.wave / 100) * Math.sin(x * Math.PI * 2 * s.cycles));
  }
  function draw(knots, from, to) {
    const a = Math.round(clamp(from.x) * 64),
      b = Math.round(clamp(to.x) * 64);
    for (let j = Math.min(a, b); j <= Math.max(a, b); j++)
      knots[j] = clamp(b === a ? to.y : from.y + ((to.y - from.y) * (j - a)) / (b - a));
  }
  // Each destination line belongs to one frame or a weighted pair. Group references by
  // frame so full-size export only needs to decode a given source once.
  function plan(s) {
    const length = s.axis === "x" ? s.width : s.height,
      n = s.end - s.start + 1;
    const groups = Array.from({ length: s.end }, () => []),
      rows = [];
    for (let dst = 0; dst < length; dst++) {
      const x = (dst + 0.5) / length,
        q = time(x, s),
        p = path(x, s);
      const t = clamp(q * n - 0.5, 0, n - 1) + s.start - 1;
      const a = s.blend ? Math.floor(t) : Math.min(s.end - 1, s.start - 1 + Math.floor(q * n)),
        b = Math.min(s.end - 1, a + 1);
      const mix = s.blend ? Math.round((t - a) * 255) : 0;
      if (mix !== 255) groups[a].push({ dst, p, weight: 255 - mix });
      if (mix) groups[b].push({ dst, p, weight: mix });
      rows.push({ dst, p, a: mix === 255 ? b : a, b: mix ? b : a, mix: mix === 255 ? 0 : mix });
    }
    return { groups, rows };
  }
  function index(p, length) {
    return Math.min(length - 1, Math.floor(clamp(p) * length));
  }
  function apply(out, bytes, lines, step, s) {
    const across = s.axis === "x",
      span = across ? s.height : s.width;
    for (let i = 0; i < lines.length; i++) {
      const { dst, weight } = lines[i];
      let a = 4 * (across ? dst : dst * s.width),
        b = step ? 4 * i : 0;
      for (let k = 0; k < span; k++, a += across ? 4 * s.width : 4, b += 4 * (step || 1)) {
        for (let c = 0; c < 3; c++) out[a + c] += Math.round((bytes[b + c] * weight) / 255);
        out[a + 3] = 255;
      }
    }
  }
  function grade(data, s) {
    if (s.exposure === 0 && s.contrast === 100 && s.sat === 100) return;
    const gain = 2 ** s.exposure,
      ct = s.contrast / 100,
      sat = s.sat / 100;
    for (let j = 0; j < data.length; j += 4) {
      const y = 0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2];
      for (let c = 0; c < 3; c++) data[j + c] = ((y + (data[j + c] - y) * sat) * gain - 127.5) * ct + 127.5;
    }
  }
  return { settings, defaults, path, time, plan, index, apply, grade, clamp, draw };
}
if (typeof module !== "undefined") module.exports = slitEngine;
