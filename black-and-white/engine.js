"use strict";
const Darkroom = (() => {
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

  const defaults = () => ({
    red: 21,
    green: 72,
    blue: 7,
    exposure: 0,
    contrast: 0,
    shadows: 0,
    highlights: 0,
    fade: 0,
    grain: 0,
    vignette: 0,
    tone: 0,
  });
  const looks = [
    ["Neutral", {}],
    ["Silver", { red: 30, green: 55, blue: 15, contrast: 40, highlights: -14, grain: 14 }],
    ["High key", { exposure: 0.55, shadows: 38, highlights: 10, contrast: 10 }],
    [
      "Noir",
      { red: 45, green: 45, blue: 10, contrast: 78, exposure: -0.35, shadows: -32, vignette: 38, grain: 18 },
    ],
    ["Red glass", { red: 92, green: 7, blue: 1, contrast: 35 }],
    ["Green glass", { red: 10, green: 85, blue: 5, contrast: 26 }],
    ["Blue glass", { red: 5, green: 12, blue: 83, contrast: 18 }],
    ["Soft portrait", { red: 52, green: 44, blue: 4, highlights: -22, shadows: 18, contrast: -15 }],
    ["Matte", { fade: 16, shadows: 12, highlights: -18, contrast: 35, grain: 26 }],
    ["Split silver", { tone: -28, contrast: 48, shadows: -6, highlights: -22 }],
    ["Sepia", { tone: 80, red: 40, green: 48, blue: 12, fade: 6, grain: 15, vignette: 17 }],
    ["Newsprint", { contrast: 93, grain: 48, shadows: -12, highlights: 20 }],
  ];
  function prepare(s) {
    const weights = [s.red, s.green, s.blue];
    const sum = weights.reduce((a, b) => a + b, 0);
    const tables = weights.map((v) => linear.map((x) => x * (sum ? v / sum : 1 / 3) * 2 ** s.exposure));
    const curve = Float32Array.from({ length: 256 }, (_, k) => {
      const x = k / 255;
      const adjusted =
        x + x * (1 - x) * (((2 * x - 1) * s.contrast) / 65 + (s.shadows * (1 - x) + s.highlights * x) / 100);
      return 255 * (s.fade / 100 + (1 - s.fade / 100) * clamp(adjusted, 0, 1));
    });
    const local = Float64Array.from({ length: 256 }, (_, i) => 2 ** ((i - 128) / 64));
    return { tables, curve, local, grain: s.grain * 0.55, tone: s.tone / 100, vignette: s.vignette / 100 };
  }
  // Noise is indexed by output position so export strip boundaries are invisible.
  function noise(n) {
    let x = Math.imul(n + 13579, 0x45d9f3b);
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296 - 0.5;
  }
  function meter() {
    return { bins: new Uint32Array(256), pixels: 0, high: 0, low: 0 };
  }
  function process(data, prepared, width, height, startRow = 0, mask = null, stats = null, warnings = false) {
    const {
      tables: [red, green, blue],
      curve,
      grain,
      tone,
      vignette,
      local,
    } = prepared;
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      let energy = red[data[i]] + green[data[i + 1]] + blue[data[i + 2]];
      if (mask) energy *= local[mask[i]];
      let v = curve[encode(energy)];
      const n = (i >> 2) + startRow * width;
      if (vignette) {
        const x = (2 * ((n % width) + 0.5)) / width - 1,
          y = (2 * (Math.floor(n / width) + 0.5)) / height - 1;
        const r = (x * x + y * y) * 0.5;
        v *= 1 - vignette * r * r;
      }
      if (grain) v = clamp(v + (grain * noise(n) * v * (255 - v)) / 16256, 0, 255);
      const amount = (tone * v * (255 - v)) / 510;
      const r = clamp(Math.round(v + amount), 0, 255),
        g = Math.round(v),
        b = clamp(Math.round(v - amount), 0, 255);
      const high = Math.max(r, g, b) === 255,
        low = !r && !g && !b;
      if (stats) {
        stats.bins[Math.round(v)]++;
        stats.pixels++;
        if (high) stats.high++;
        if (low) stats.low++;
      }
      if (warnings && (high || low)) {
        data[i] = high ? 255 : 0;
        data[i + 1] = high ? 38 : 128;
        data[i + 2] = high ? 38 : 255;
      } else {
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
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
    return String(index + 1).padStart(2, "0") + "_" + base + "-mono." + (type === "jpeg" ? "jpg" : type);
  }

  return { defaults, looks, prepare, process, meter, size, filename };
})();
if (typeof module !== "undefined") module.exports = Darkroom;
