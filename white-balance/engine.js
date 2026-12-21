"use strict";
const WhiteBalance = (() => {
  // sRGB transfer curve. All channel gains are applied to linear light.
  const linear = Float64Array.from({ length: 256 }, (_, i) => {
    const x = i / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  const codes = Uint8Array.from({ length: 65536 }, (_, i) => {
    const x = i / 65535;
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  });
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const encode = (x) => codes[clamp(Math.round(x * 65535), 0, 65535)];
  const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const defaults = () => ({
    gains: [1, 1, 1],
    strength: 100,
    warmth: 0,
    tint: 0,
    exposure: 0,
    saturation: 100,
    protect: 0,
  });
  function estimate(data, auto = false) {
    let r = 0,
      g = 0,
      b = 0,
      count = 0,
      opaque = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 245) continue;
      opaque++;
      const R = data[i],
        G = data[i + 1],
        B = data[i + 2];
      const high = Math.max(R, G, B),
        low = Math.min(R, G, B);
      if (high >= 251 || low <= 7 || high < 30 || (auto && (high - low) / high > 0.38)) continue;
      r += linear[R];
      g += linear[G];
      b += linear[B];
      count++;
    }
    const min = auto ? Math.min(40, Math.ceil(opaque * 0.05)) : Math.ceil(opaque * 0.25);
    if (!count || count < min)
      throw Error(
        auto
          ? "Too few low-saturation pixels. Sample a known gray area instead."
          : "Too dark, clipped or transparent. Try a different neutral area.",
      );
    const mean = [r / count, g / count, b / count];
    const target = luma(...mean);
    const gains = mean.map((v) => target / v);
    if (gains.some((v) => v < 0.25 || v > 4))
      throw Error("The sample is too colorful. Choose a gray or white surface.");
    return { gains, rgb: mean.map(encode), count };
  }
  function combine(points) {
    if (!points.length) return [1, 1, 1];
    return [0, 1, 2].map((c) =>
      Math.exp(points.reduce((sum, p) => sum + Math.log(p.gains[c]), 0) / points.length),
    );
  }
  function factors(s) {
    const w = s.warmth / 100,
      t = s.tint / 100;
    const trim = [2 ** (w + t * 0.5), 2 ** (-t * 0.5), 2 ** (-w + t * 0.5)];
    const norm = luma(...trim);
    return s.gains.map((v, c) => ((v ** (s.strength / 100) * trim[c]) / norm) * 2 ** s.exposure);
  }
  function prepare(s) {
    const tables = factors(s).map((multiplier) => linear.map((x) => x * multiplier));
    return { tables, sat: s.saturation / 100, protect: s.protect / 100 };
  }
  function meter() {
    return {
      bins: [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)],
      pixels: 0,
      high: 0,
      low: 0,
    };
  }
  function process(data, prepared, stats = null, warnings = false) {
    const {
      tables: [red, green, blue],
      sat,
      protect,
    } = prepared;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      let r = red[data[i]],
        g = green[data[i + 1]],
        b = blue[data[i + 2]];
      if (sat !== 1) {
        const y = luma(r, g, b);
        r = y + (r - y) * sat;
        g = y + (g - y) * sat;
        b = y + (b - y) * sat;
      }
      if (protect) {
        const peak = Math.max(r, g, b);
        if (peak > 0.8) {
          const d = peak - 0.8;
          const scale = 1 - protect + (protect * (0.8 + (0.2 * d) / (0.2 + d))) / peak;
          r *= scale;
          g *= scale;
          b *= scale;
        }
      }
      const R = encode(r),
        G = encode(g),
        B = encode(b);
      const high = R === 255 || G === 255 || B === 255,
        low = !R && !G && !B;
      if (stats) {
        stats.bins[0][R]++;
        stats.bins[1][G]++;
        stats.bins[2][B]++;
        stats.pixels++;
        if (high) stats.high++;
        if (low) stats.low++;
      }
      if (warnings && (high || low)) {
        data[i] = high ? 255 : 0;
        data[i + 1] = high ? 28 : 133;
        data[i + 2] = high ? 48 : 255;
      } else {
        data[i] = R;
        data[i + 1] = G;
        data[i + 2] = B;
      }
    }
    return data;
  }
  function size(w, h, edge) {
    const k = edge ? Math.min(1, edge / Math.max(w, h)) : 1;
    return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
  }
  function filename(name, index, type) {
    const base =
      name
        .replace(/\.[^.]*$/, "")
        .replace(/[^\p{L}\p{N} _-]/gu, "_")
        .trim()
        .slice(0, 90) || "photo";
    return String(index + 1).padStart(2, "0") + "_" + base + "-balanced." + (type === "jpeg" ? "jpg" : type);
  }
  return { defaults, estimate, combine, factors, prepare, process, meter, size, filename };
})();
if (typeof module !== "undefined") module.exports = WhiteBalance;
