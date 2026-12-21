"use strict";
const SelectiveColor = (() => {
  const names = ["Red", "Orange", "Yellow", "Green", "Aqua", "Blue", "Purple", "Magenta", "Sample"];
  const centers = [0, 30, 58, 114, 178, 225, 270, 320, 200];
  const widths = [32, 26, 34, 58, 47, 48, 43, 40, 24];
  const bounds = {
    center: [0, 359],
    width: [1, 180],
    soft: [0, 100],
    hue: [-180, 180],
    sat: [-100, 100],
    light: [-100, 100],
  };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x) => x * x * (3 - 2 * x);
  function defaults() {
    return {
      version: 1,
      strength: 100,
      neutral: 10,
      tone: "All tones",
      isolate: -1,
      bands: centers.map((center, i) => ({ center, width: widths[i], soft: 70, hue: 0, sat: 0, light: 0 })),
    };
  }
  const presets = {
    "Deep blues": { 4: [12, 20, -10], 5: [-6, 22, -30] },
    "Autumn foliage": { 2: [-23, 18, 2], 3: [-65, 30, 0], 4: [-12, -30, 0] },
    "Muted greens": { 2: [5, -18, 3], 3: [8, -55, -12] },
    "Teal & amber": { 0: [6, 5, 0], 1: [-5, 10, 7], 3: [18, -50, -6], 4: [-6, 5, 0], 5: [-28, 12, -14] },
    Wildflower: { 1: [-8, 28, 8], 3: [9, -35, -12], 6: [-38, 12, -12], 7: [-25, 8, -9] },
    "Soft portrait": { 0: [5, -12, 7], 1: [0, -8, 11], 2: [0, -16, 0], 3: [0, -26, 0], 5: [0, -22, 0] },
    "Cool shadows": { 4: [13, 18, -10], 5: [-12, 24, 0], 6: [-18, 0, 0] },
    "Keep reds": { 0: [0, 12, 0] },
  };
  function preset(name) {
    const v = defaults();
    if (!Object.hasOwn(presets, name)) throw Error("Unknown look.");
    for (const [i, [hue, sat, light]] of Object.entries(presets[name]))
      Object.assign(v.bands[i], { hue, sat, light });
    if (name === "Keep reds") v.isolate = 0;
    if (name === "Cool shadows") v.tone = "Shadows";
    return v;
  }
  const tones = ["All tones", "Shadows", "Midtones", "Highlights"];
  function validate(v) {
    const out = defaults();
    function check(ok) {
      if (!ok) throw Error("Choose a valid Selective Color preset.");
    }
    function number(n, lo, hi) {
      check(Number.isInteger(n) && n >= lo && n <= hi);
      return n;
    }
    check(v?.version === 1 && Array.isArray(v.bands) && v.bands.length === 9 && tones.includes(v.tone));
    out.strength = number(v.strength, 0, 100);
    out.neutral = number(v.neutral, 0, 50);
    out.isolate = number(v.isolate, -1, 8);
    out.tone = v.tone;
    for (let i = 0; i < 9; i++)
      for (const [key, range] of Object.entries(bounds))
        out.bands[i][key] = number(v.bands[i]?.[key], ...range);
    return out;
  }
  function weight(h, b) {
    const a = Math.abs(h - b.center),
      distance = Math.min(a, 360 - a);
    if (distance > b.width) return 0;
    if (!b.soft) return 1;
    return smooth(clamp(((1 - distance / b.width) * 100) / b.soft));
  }
  function hue(r, g, b, hi = Math.max(r, g, b), d = hi - Math.min(r, g, b)) {
    if (!d) return 0;
    const x = hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d;
    return (x < 0 ? x + 6 : x) * 60;
  }
  function compile(settings, index) {
    const v = validate(settings),
      table = new Float32Array(3600 * 5);
    for (let n = 0; n < 3600; n++) {
      const h = n / 10,
        k = n * 5;
      for (let j = 0; j < 9; j++) {
        const b = v.bands[j],
          w = weight(h, b);
        table[k] += w * b.hue;
        table[k + 1] += (w * b.sat) / 100;
        table[k + 2] += (w * b.light) / 100;
        if (j === index) table[k + 3] = w;
        if (j === v.isolate) table[k + 4] = w;
      }
    }
    return { v, table, tone: tones.indexOf(v.tone) };
  }
  function channel(h, c, m) {
    h = (h + 12) % 6;
    return (m + c * clamp(Math.abs(h - 3) - 1)) * 255;
  }
  // Evaluate all bands on original sRGB values, then blend once.
  function apply(src, out, compiled, protect = null, mask = false) {
    const { v, table, tone } = compiled;
    for (let i = 0; i < src.length; i += 4) {
      const r = src[i],
        g = src[i + 1],
        b = src[i + 2],
        a = src[i + 3];
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = a;
      if (!a) continue;
      const hi = Math.max(r, g, b),
        lo = Math.min(r, g, b),
        d = hi - lo;
      const h = hue(r, g, b, hi, d),
        k = (Math.round(h * 10) % 3600) * 5;
      let l = (hi + lo) / 510;
      const mid = smooth(clamp(1 - Math.abs(2 * l - 1)));
      const range =
        tone === 0
          ? 1
          : tone === 2
            ? mid
            : tone === 1
              ? smooth(clamp(1.3 - 2 * l))
              : smooth(clamp(2 * l - 0.7));
      const available = range * (protect ? 1 - protect[i + 3] / 255 : 1);
      const chroma = d ? (v.neutral ? smooth(clamp(d / (2.55 * v.neutral))) : 1) : 0;
      if (mask) {
        out[i] = out[i + 1] = out[i + 2] = 255 * table[k + 3] * available * chroma;
        continue;
      }
      const mix = (available * v.strength) / 100;
      if (!mix || !d) continue;
      let R = r,
        G = g,
        B = b;
      const dh = table[k],
        ds = clamp(table[k + 1], -1, 1),
        dl = clamp(table[k + 2], -1, 1);
      if (dh || ds || dl) {
        let s = d / (255 - Math.abs(hi + lo - 255));
        s += ds * (ds > 0 ? 1 - s : s);
        l += dl * (dl > 0 ? 1 - l : l);
        const c = (1 - Math.abs(2 * l - 1)) * s,
          m = l - c / 2,
          t = ((((h + dh) % 360) + 360) % 360) / 60;
        R += chroma * (channel(t, c, m) - r);
        G += chroma * (channel(t - 2, c, m) - g);
        B += chroma * (channel(t - 4, c, m) - b);
      }
      if (v.isolate >= 0) {
        const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b,
          w = table[k + 4] * chroma;
        R = gray + w * (R - gray);
        G = gray + w * (G - gray);
        B = gray + w * (B - gray);
      }
      out[i] = r + mix * (R - r);
      out[i + 1] = g + mix * (G - g);
      out[i + 2] = b + mix * (B - b);
    }
    return out;
  }
  return { names, tones, bounds, defaults, presets, preset, validate, weight, hue, compile, apply };
})();
if (typeof module !== "undefined") module.exports = SelectiveColor;
