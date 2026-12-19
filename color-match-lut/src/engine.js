"use strict";

// All image samples are display-referred sRGB. Arrays of pixels use straight RGBA.
function colorStudioEngine() {
  const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
  const mix = (a, b, t) => a + t * (b - a);
  const ramp = (a, b, v) => {
    const x = clamp((v - a) / (b - a));
    return x * x * (3 - 2 * x);
  };
  const linear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  const display = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);

  // Oklab in D65, with the sRGB transfer function at the boundary.
  function lab(r, g, b) {
    r = linear(r);
    g = linear(g);
    b = linear(b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function rgb(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      display(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      display(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      display(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ];
  }
  const inGamut = (v) => v.every((x) => x >= -0.000005 && x <= 1.000005);
  function gamut(L, a, b) {
    L = clamp(L);
    const v = rgb(L, a, b);
    if (inGamut(v)) return v.map((x) => clamp(x));
    let lo = 0,
      hi = 1;
    for (let n = 0; n < 13; n++) {
      const t = (lo + hi) / 2;
      if (inGamut(rgb(L, a * t, b * t))) lo = t;
      else hi = t;
    }
    return rgb(L, a * lo, b * lo).map((x) => clamp(x));
  }
  const whole = [0, 0, 1, 1];
  function bounds(frame, region = whole) {
    const { width: w, height: h } = frame;
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || frame.data.length !== w * h * 4)
      throw Error("Invalid image dimensions.");
    const [x, y, u, v] = region;
    if (!region.every(Number.isFinite) || u <= x || v <= y) throw Error("Draw a larger sample box.");
    const left = clamp(Math.floor(x * w), 0, w - 1),
      top = clamp(Math.floor(y * h), 0, h - 1);
    return [left, top, clamp(Math.ceil(u * w), left + 1, w), clamp(Math.ceil(v * h), top + 1, h)];
  }
  function samples(frame, region, callback) {
    const [l, t, r, b] = bounds(frame, region);
    const step = Math.max(1, Math.ceil(Math.sqrt(((r - l) * (b - t)) / 115000)));
    let count = 0;
    for (let y = t; y < b; y += step)
      for (let x = l; x < r; x += step) {
        const p = 4 * (y * frame.width + x);
        if (frame.data[p + 3] >= 128 && callback(p) !== false) count++;
      }
    if (!count) throw Error("No opaque samples. Choose another area.");
    return count;
  }
  const quantiles = [0.01, 0.05, 0.15, 0.3, 0.5, 0.7, 0.85, 0.95, 0.99];
  function stats(frame, region) {
    const hist = new Uint32Array(1024);
    const bands = Array.from({ length: 7 }, () => [0, 0, 0, 0, 0]);
    const mean = [0, 0, 0],
      sq = [0, 0, 0];
    const count = samples(frame, region, (p) => {
      const d = frame.data;
      const v = lab(d[p] / 255, d[p + 1] / 255, d[p + 2] / 255);
      for (let c = 0; c < 3; c++) {
        mean[c] += v[c];
        sq[c] += v[c] * v[c];
      }
      hist[Math.round(1023 * clamp(v[0]))]++;
      const z = clamp(v[0]) * 6,
        j = Math.floor(z);
      for (let i = j; i <= Math.min(j + 1, 6); i++) {
        const a = bands[i],
          w = 1 - Math.abs(z - i);
        a[0] += w;
        a[1] += w * v[1];
        a[2] += w * v[2];
        a[3] += w * v[1] * v[1];
        a[4] += w * v[2] * v[2];
      }
    });
    const sd = mean.map((v, c) => Math.sqrt(Math.max(0, sq[c] / count - (v / count) ** 2)));
    for (let c = 0; c < 3; c++) mean[c] /= count;
    // Sparse luminance bands borrow the global color estimate.
    const centers = bands.map(([w, a, b]) => {
      const prior = count * 0.022;
      return [(a + mean[1] * prior) / (w + prior), (b + mean[2] * prior) / (w + prior)];
    });
    const knots = quantiles.map((q) => {
      let n = (count - 1) * q;
      for (let i = 0; i < hist.length; i++) if ((n -= hist[i]) < 0) return i / 1023;
      return 1;
    });
    return { count, mean, sd, centers, knots };
  }
  function center(s, L, c) {
    const x = clamp(L) * 6,
      i = Math.floor(x);
    return mix(s.centers[i][c], s.centers[Math.min(i + 1, 6)][c], x - i);
  }
  function toneTable(src, ref) {
    // Keep near-flat regions from becoming steep steps in the transfer curve.
    const points = [[0, 0]];
    for (let i = 0; i < quantiles.length; i++) {
      const x = src.knots[i],
        y = ref.knots[i];
      if (x - points.at(-1)[0] > 0.035 && x < 0.975) points.push([x, y]);
    }
    points.push([1, 1]);
    const factor = clamp((ref.sd[0] + 0.02) / (src.sd[0] + 0.02), 0.55, 1.8);
    const weight = 0.72 * ramp(0.025, 0.095, src.sd[0]);
    return (L) => {
      let j = 1;
      while (j < points.length - 1 && L > points[j][0]) j++;
      const [x, y] = points[j - 1],
        [u, v] = points[j];
      const affine = ref.mean[0] + (L - src.mean[0]) * factor;
      const mapped = mix(affine, mix(y, v, clamp((L - x) / (u - x))), weight);
      return L + clamp(mapped - L, -0.29, 0.29);
    };
  }
  function referenceMap(source, target, zoned = true) {
    const tone = toneTable(source, target);
    const scale = [1, 2].map((i) => clamp((target.sd[i] + 0.025) / (source.sd[i] + 0.025), 0.56, 1.8));
    return ([L, a, b]) => {
      const outL = tone(L);
      const result = [outL];
      for (let c = 0; c < 2; c++) {
        const from = source.mean[c + 1],
          to = target.mean[c + 1];
        const x = zoned ? mix(from, center(source, L, c), 0.8) : from;
        const y = zoned ? mix(to, center(target, outL, c), 0.8) : to;
        const input = c ? b : a;
        result.push(input + clamp(y + (input - x) * scale[c] - input, -0.16, 0.16));
      }
      return result;
    };
  }

  // Red varies fastest. The same trilinear sampler is used for display and export.
  function interpolate(cube, r, g, b, out) {
    const { size: n, data, low, high } = cube,
      m = n - 1;
    const x = clamp((r - low[0]) / (high[0] - low[0])) * m;
    const y = clamp((g - low[1]) / (high[1] - low[1])) * m;
    const z = clamp((b - low[2]) / (high[2] - low[2])) * m;
    const i = Math.min(m - 1, x | 0),
      j = Math.min(m - 1, y | 0),
      k = Math.min(m - 1, z | 0);
    const p = 3 * (i + n * (j + n * k)),
      row = n * 3,
      plane = row * n;
    for (let c = 0; c < 3; c++) {
      const q = p + c,
        h = q + plane;
      const a = mix(data[q], data[q + 3], x - i);
      const d = mix(data[q + row], data[q + row + 3], x - i);
      const e = mix(data[h], data[h + 3], x - i);
      const f = mix(data[h + row], data[h + row + 3], x - i);
      out[c] = mix(mix(a, d, y - j), mix(e, f, y - j), z - k);
    }
    return out;
  }
  const empty = (n) => ({ size: n, low: [0, 0, 0], high: [1, 1, 1], data: new Float32Array(3 * n ** 3) });
  function generate(n, map) {
    if (!Number.isInteger(n) || n < 2 || n > 65) throw Error("Choose a 3D grid between 2 and 65.");
    const lut = empty(n);
    let p = 0;
    for (let b = 0; b < n; b++)
      for (let g = 0; g < n; g++)
        for (let r = 0; r < n; r++) {
          const value = map(r / (n - 1), g / (n - 1), b / (n - 1));
          for (let i = 0; i < 3; i++) lut.data[p++] = clamp(value[i]);
        }
    return lut;
  }
  function apply(frame, lut) {
    bounds(frame);
    const { width, height, data: source } = frame;
    const data = new Uint8ClampedArray(source.length),
      tmp = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      interpolate(lut, source[i] / 255, source[i + 1] / 255, source[i + 2] / 255, tmp);
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(clamp(tmp[c]) * 255);
      data[i + 3] = source[i + 3];
    }
    return { width, height, data };
  }

  function parseCube(text) {
    if (typeof text !== "string" || text.length > 20000000) throw Error("Use a .cube file up to 20 MB.");
    let lut,
      p = 0;
    const seen = new Set(),
      overrides = {};
    for (const line of text.replace(/^\uFEFF/, "").split(/\r\n?|\n/)) {
      const s = line.split("#", 1)[0].trim();
      if (!s) continue;
      const tokens = s.split(/\s+/),
        key = tokens[0];
      if (key === "TITLE") continue;
      if (key === "LUT_1D_SIZE") throw Error("Use a single 3D LUT without a 1D shaper.");
      if (["LUT_3D_SIZE", "DOMAIN_MIN", "DOMAIN_MAX", "LUT_3D_INPUT_RANGE"].includes(key)) {
        if (p || seen.has(key)) throw Error("Invalid or repeated .cube header.");
        seen.add(key);
        const v = tokens.slice(1).map(Number);
        if (!v.every(Number.isFinite)) throw Error("Invalid .cube header value.");
        if (key === "LUT_3D_SIZE") {
          if (v.length !== 1 || !Number.isInteger(v[0]) || v[0] < 2 || v[0] > 65)
            throw Error("Use a 2–65 point 3D cube.");
          lut = empty(v[0]);
        } else if (key === "LUT_3D_INPUT_RANGE") {
          if (v.length !== 2 || overrides.low || overrides.high) throw Error("Ambiguous LUT input range.");
          overrides.low = Array(3).fill(v[0]);
          overrides.high = Array(3).fill(v[1]);
        } else {
          if (v.length !== 3 || seen.has("LUT_3D_INPUT_RANGE")) throw Error("Invalid LUT domain.");
          overrides[key === "DOMAIN_MIN" ? "low" : "high"] = v;
        }
        continue;
      }
      if (!lut || tokens.length !== 3 || p >= lut.data.length)
        throw Error("Check the .cube header and number of rows.");
      for (const token of tokens) {
        const x = Number(token);
        if (!Number.isFinite(x) || Math.abs(x) > 65536) throw Error("Invalid LUT sample.");
        lut.data[p++] = x;
      }
    }
    if (!lut || p !== lut.data.length) throw Error("The LUT is incomplete.");
    Object.assign(lut, overrides);
    if (lut.low.some((x, i) => lut.high[i] <= x || !Number.isFinite(lut.high[i] - x)))
      throw Error("Invalid input range.");
    return lut;
  }
  function serialize(lut) {
    const lines = [
      'TITLE "PhotoZone Color Match"',
      "LUT_3D_SIZE " + lut.size,
      "DOMAIN_MIN " + lut.low.join(" "),
      "DOMAIN_MAX " + lut.high.join(" "),
    ];
    for (let i = 0; i < lut.data.length; i += 3) {
      lines.push(
        lut.data[i].toFixed(7) + " " + lut.data[i + 1].toFixed(7) + " " + lut.data[i + 2].toFixed(7),
      );
    }
    return lines.join("\n") + "\n";
  }

  function paired(source, ref, region) {
    if (source.width !== ref.width || source.height !== ref.height)
      throw Error("Before and after images need identical dimensions and framing.");
    // Accumulate local RGB displacement at the eight corners surrounding each observed color.
    const n = 13,
      m = n - 1,
      delta = empty(n),
      weight = new Float64Array(n ** 3);
    const a = source.data,
      b = ref.data;
    let sx = 0,
      sy = 0,
      xx = 0,
      yy = 0,
      xy = 0;
    const count = samples(source, region, (p) => {
      if (b[p + 3] < 128) return false;
      const x = (a[p] * m) / 255,
        y = (a[p + 1] * m) / 255,
        z = (a[p + 2] * m) / 255;
      const i = Math.min(x | 0, m - 1),
        j = Math.min(y | 0, m - 1),
        k = Math.min(z | 0, m - 1);
      const u = (a[p] + 2 * a[p + 1] + a[p + 2]) / 1020,
        v = (b[p] + 2 * b[p + 1] + b[p + 2]) / 1020;
      sx += u;
      sy += v;
      xx += u * u;
      yy += v * v;
      xy += u * v;
      for (let t = 0; t < 8; t++) {
        const l = t & 1,
          h = (t >> 1) & 1,
          f = t >> 2;
        const w = (l ? x - i : i + 1 - x) * (h ? y - j : j + 1 - y) * (f ? z - k : k + 1 - z);
        const slot = i + l + n * (j + h + n * (k + f));
        weight[slot] += w;
        for (let c = 0; c < 3; c++) delta.data[slot * 3 + c] += (w * (b[p + c] - a[p + c])) / 255;
      }
    });
    const corr =
      (xy - (sx * sy) / count) /
      Math.sqrt(Math.max(1e-12, (xx - (sx * sx) / count) * (yy - (sy * sy) / count)));
    if (corr < 0.5)
      throw Error(
        "The before and after samples have too little matching detail. Check alignment or use a reference match.",
      );
    const amounts = [0, 0, 0];
    for (let i = 0; i < weight.length; i++)
      for (let c = 0; c < 3; c++) amounts[c] += delta.data[3 * i + c] / count;
    const prior = Math.max(0.008, count * 0.000004);
    for (let i = 0; i < weight.length; i++)
      for (let c = 0; c < 3; c++) {
        const q = i * 3 + c;
        delta.data[q] = (delta.data[q] + prior * amounts[c]) / (weight[i] + prior);
      }
    // Diffuse offsets through empty cells. Strongly supported samples stay anchored.
    for (let pass = 0; pass < 10; pass++) {
      const next = new Float32Array(delta.data);
      for (let i = 0; i < weight.length; i++) {
        const blend = 0.9 / (1 + weight[i] / prior);
        for (let c = 0; c < 3; c++) {
          let sum = 0,
            neighbors = 0;
          for (const step of [1, n, n * n]) {
            const axis = Math.floor(i / step) % n;
            if (axis > 0) {
              sum += delta.data[3 * (i - step) + c];
              neighbors++;
            }
            if (axis < m) {
              sum += delta.data[3 * (i + step) + c];
              neighbors++;
            }
          }
          next[i * 3 + c] = mix(delta.data[i * 3 + c], sum / neighbors, blend);
        }
      }
      delta.data = next;
    }
    return { delta, correlation: corr, count };
  }

  const controls = {
    strength: ["Overall match", 0, 100, 85],
    color: ["Color transfer", 0, 130, 100],
    light: ["Tone transfer", 0, 130, 80],
    shadows: ["Shadows", 0, 100, 100],
    mids: ["Midtones", 0, 100, 100],
    highlights: ["Highlights", 0, 100, 100],
    neutral: ["Protect grays", 0, 100, 15],
    skin: ["Protect warm skin hues", 0, 100, 25],
    exposure: ["Exposure (EV)", -2, 2, 0, 0.05],
    contrast: ["Contrast", -60, 60, 0],
    saturation: ["Saturation", 0, 180, 100],
    warmth: ["Warmth", -100, 100, 0],
    tint: ["Tint", -100, 100, 0],
    fade: ["Lift blacks", 0, 30, 0],
  };
  function settings(mode = "zones") {
    const opts = Object.fromEntries(Object.entries(controls).map(([k, v]) => [k, v[3]]));
    if (mode === "pair" || mode === "lut")
      Object.assign(opts, { strength: 100, light: 100, neutral: 0, skin: 0 });
    return opts;
  }
  function compute(model, o, n) {
    const match = model.from && referenceMap(model.from, model.to, model.mode === "zones");
    const draft = [0, 0, 0];
    const clean =
      o.exposure === 0 &&
      o.contrast === 0 &&
      o.saturation === 100 &&
      o.warmth === 0 &&
      o.tint === 0 &&
      o.fade === 0;
    const exact =
      clean &&
      o.strength === 100 &&
      o.light === 100 &&
      o.color === 100 &&
      o.neutral === 0 &&
      o.skin === 0 &&
      o.shadows === 100 &&
      o.mids === 100 &&
      o.highlights === 100;
    return generate(n, (r, g, b) => {
      if (clean && (o.strength === 0 || model.mode === "manual")) return [r, g, b];
      let dest;
      if (model.mode === "lut") dest = interpolate(model.lut, r, g, b, draft).map((v) => clamp(v));
      if (model.mode === "pair") {
        const d = interpolate(model.delta, r, g, b, draft);
        dest = [clamp(r + d[0]), clamp(g + d[1]), clamp(b + d[2])];
      }
      if (exact && dest) return dest;
      const src = lab(r, g, b),
        [L, a, q] = src;
      const target = dest ? lab(...dest) : match ? match(src) : src;
      const chroma = Math.hypot(a, q),
        hue = (Math.atan2(q, a) * 180) / Math.PI;
      const skin =
        ramp(0.025, 0.06, chroma) *
        (1 - ramp(0.16, 0.24, chroma)) *
        ramp(10, 32, hue) *
        (1 - ramp(59, 80, hue)) *
        ramp(0.13, 0.4, L) *
        (1 - ramp(0.89, 1, L));
      const protect =
        (1 - (skin * o.skin) / 100) * (1 - ((1 - ramp(0.008, 0.065, chroma)) * o.neutral) / 100);
      const low = 1 - ramp(0.18, 0.54, L),
        high = ramp(0.55, 0.91, L);
      const strength =
        (o.strength * (low * o.shadows + (1 - low - high) * o.mids + high * o.highlights)) / 10000;
      const amount = (strength * protect * o.color) / 100;
      const light = mix(L, target[0], (strength * o.light) / 100);
      const adjusted = (light * 2 ** (o.exposure / 3) - 0.55) * (1 + o.contrast / 100) + 0.55;
      const y = mix(adjusted, 1, o.fade / 100);
      const tint = 4 * clamp(y) * (1 - clamp(y));
      return gamut(
        y,
        (mix(a, target[1], amount) * o.saturation) / 100 + tint * o.tint * 0.00065,
        (mix(q, target[2], amount) * o.saturation) / 100 + tint * o.warmth * 0.00073,
      );
    });
  }
  function palette(info) {
    return [0.2, 0.35, 0.5, 0.65, 0.8].map((L) => {
      const x = clamp(info.mean[0] + (L - 0.5) * Math.max(0.3, info.sd[0] * 4));
      return (
        "#" +
        gamut(x, center(info, x, 0), center(info, x, 1))
          .map((v) =>
            Math.round(v * 255)
              .toString(16)
              .padStart(2, "0"),
          )
          .join("")
      );
    });
  }
  return {
    lab,
    rgb,
    stats,
    paired,
    generate,
    interpolate,
    apply,
    parseCube,
    serialize,
    controls,
    settings,
    compute,
    palette,
  };
}
if (typeof module !== "undefined") module.exports = colorStudioEngine();
