"use strict";
function luminosityEngine() {
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
  const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const tones = ["lights", "darks", "mid", "range", "all"];
  const channels = ["luma", "linear", "red", "green", "blue", "saturation", "max", "min"];
  const effects = { ev: 0, contrast: 0, warmth: 0, tint: 0, saturation: 0, fade: 0 };
  const limits = {
    power: [1, 4],
    low: [0, 100],
    high: [0, 100],
    soft: [0, 60],
    gamma: [0.2, 3],
    density: [0, 100],
    tolerance: [1, 100],
    ev: [-3, 3],
    contrast: [-100, 100],
    warmth: [-100, 100],
    tint: [-100, 100],
    saturation: [-100, 100],
    fade: [0, 100],
  };
  function layer(name = "Mask 1") {
    return {
      name,
      enabled: true,
      channel: "luma",
      tone: "lights",
      power: 1,
      low: 25,
      high: 75,
      soft: 15,
      gamma: 1,
      invert: false,
      density: 100,
      color: "#00798c",
      colorMode: "none",
      tolerance: 25,
      gradient: "none",
      points: [0.5, 0.22, 0.5, 0.72],
      reverse: false,
      strokes: [],
      ...effects,
    };
  }
  function validate(obj) {
    if (
      obj?.type !== "photozone.luminosity.1" ||
      !Array.isArray(obj.layers) ||
      !obj.layers.length ||
      obj.layers.length > 6
    )
      throw Error("Choose a PhotoZone mask recipe with 1–6 layers.");
    let count = 0;
    const verify = (test) => {
      if (!test) throw Error("Invalid or unsupported mask recipe.");
    };
    const unit = (v) => Number.isFinite(v) && v >= 0 && v <= 1;
    return obj.layers.map((v) => {
      const l = layer();
      for (const k of Object.keys(l)) l[k] = v[k];
      verify(typeof l.name === "string" && l.name.length <= 48 && /^#[0-9a-f]{6}$/i.test(l.color));
      for (const [k, [lo, hi]] of Object.entries(limits))
        verify(Number.isFinite(l[k]) && l[k] >= lo && l[k] <= hi);
      verify(
        l.low <= l.high &&
          Number.isInteger(l.power) &&
          tones.includes(l.tone) &&
          channels.includes(l.channel),
      );
      verify(["enabled", "invert", "reverse"].every((k) => typeof l[k] === "boolean"));
      verify(
        ["none", "include", "exclude"].includes(l.colorMode) &&
          ["none", "linear", "radial"].includes(l.gradient),
      );
      verify(Array.isArray(l.points) && l.points.length === 4 && l.points.every(unit));
      verify(Array.isArray(l.strokes) && l.strokes.length <= 250);
      for (const s of l.strokes) {
        verify(
          Array.isArray(s.path) &&
            s.path.length >= 2 &&
            s.path.length % 2 === 0 &&
            s.path.every(unit) &&
            unit(s.strength) &&
            unit(s.hardness) &&
            unit(s.radius) &&
            s.radius > 0 &&
            s.radius <= 0.4 &&
            typeof s.erase === "boolean",
        );
        count += s.path.length;
        verify(count <= 120000);
      }
      return l;
    });
  }
  const linear = new Float32Array(65536),
    srgb = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) {
    const v = i / 65535;
    linear[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    srgb[i] = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  }
  const lin = (x) => linear[Math.round(clamp(x) * 65535)];
  function channel(k, r, g, b) {
    switch (k) {
      case "linear":
        return luma(lin(r), lin(g), lin(b));
      case "red":
        return r;
      case "green":
        return g;
      case "blue":
        return b;
      case "max":
        return Math.max(r, g, b);
      case "min":
        return Math.min(r, g, b);
      case "saturation":
        return Math.max(r, g, b) - Math.min(r, g, b);
      default:
        return luma(r, g, b);
    }
  }
  function response(l, x) {
    let y = 1;
    if (l.tone === "range") {
      const a = l.low / 100,
        b = l.high / 100,
        d = l.soft / 100;
      y = x < a ? (d ? smooth(1 - (a - x) / d) : 0) : x > b ? (d ? smooth(1 - (x - b) / d) : 0) : 1;
    } else if (l.tone !== "all") {
      y = l.tone === "lights" ? x : l.tone === "darks" ? 1 - x : 4 * x * (1 - x);
      y = y ** l.power;
    }
    return clamp(y) ** (1 / l.gamma);
  }
  function prepare(l, w, h) {
    const hex = parseInt(l.color.slice(1), 16),
      R = (hex >> 16) / 255,
      G = ((hex >> 8) & 255) / 255,
      B = (hex & 255) / 255;
    const [u, v, s, t] = l.points,
      dx = (s - u) * w,
      dy = (t - v) * h,
      dist = Math.max(0.001, dx * dx + dy * dy);
    const gain = 2 ** l.ev;
    return {
      l,
      dirty: Object.keys(effects).some((k) => l[k] !== 0),
      gain,
      red: gain * 2 ** (l.warmth * 0.006 + l.tint * 0.002),
      green: gain * 2 ** (-l.tint * 0.004),
      blue: gain * 2 ** (-l.warmth * 0.006 + l.tint * 0.002),
      dx,
      dy,
      x: u * w,
      y: v * h,
      dist,
      R,
      G,
      B,
      tol: l.tolerance / 100,
    };
  }
  function weight(m, x, y, r, g, b) {
    const l = m.l;
    let a = response(l, channel(l.channel, r, g, b));
    if (l.invert) a = 1 - a;
    if (l.colorMode !== "none") {
      const d = Math.hypot(r - m.R, g - m.G, b - m.B) / 1.7320508;
      const v = smooth((m.tol - d) / (0.6 * m.tol));
      a *= l.colorMode === "include" ? v : 1 - v;
    }
    if (l.gradient !== "none") {
      const u = x - m.x,
        v = y - m.y;
      const k =
        l.gradient === "radial" ? Math.sqrt((u * u + v * v) / m.dist) : (u * m.dx + v * m.dy) / m.dist;
      const f = smooth(k);
      a *= l.reverse ? f : 1 - f;
    }
    return a;
  }
  // Store brush paths in normalized source coordinates. Accumulate maximum
  // coverage within each stroke so pointer event frequency cannot change opacity.
  function paint(mask, l, w, h, start, end) {
    if (!l.strokes.length) return;
    const coverage = new Float32Array(mask.length),
      short = Math.min(w, h);
    for (const stroke of l.strokes) {
      const p = stroke.path,
        radius = stroke.radius * short,
        r2 = radius * radius,
        edge = Math.max(0.00001, 1 - stroke.hardness);
      let top = end,
        bottom = start,
        left = w,
        right = 0;
      for (let j = 0; j < p.length; j += 2) {
        const x1 = p[j] * w,
          y1 = p[j + 1] * h,
          x0 = j ? p[j - 2] * w : x1,
          y0 = j ? p[j - 1] * h : y1;
        const a = Math.max(0, Math.floor(Math.min(x0, x1) - radius)),
          b = Math.min(w, Math.ceil(Math.max(x0, x1) + radius));
        const c = Math.max(start, Math.floor(Math.min(y0, y1) - radius)),
          d = Math.min(end, Math.ceil(Math.max(y0, y1) + radius));
        if (c >= d || a >= b) continue;
        top = Math.min(top, c);
        bottom = Math.max(bottom, d);
        left = Math.min(left, a);
        right = Math.max(right, b);
        const dx = x1 - x0,
          dy = y1 - y0,
          den = dx * dx + dy * dy || 1;
        for (let y = c; y < d; y++)
          for (let x = a; x < b; x++) {
            const u = x + 0.5 - x0,
              v = y + 0.5 - y0,
              f = clamp((u * dx + v * dy) / den),
              sq = (u - dx * f) ** 2 + (v - dy * f) ** 2;
            if (sq >= r2) continue;
            const k = (y - start) * w + x;
            coverage[k] = Math.max(
              coverage[k],
              smooth((1 - Math.sqrt(sq) / radius) / edge) * stroke.strength,
            );
          }
      }
      for (let y = top; y < bottom; y++)
        for (let x = left; x < right; x++) {
          const k = (y - start) * w + x,
            a = coverage[k];
          mask[k] += ((stroke.erase ? 0 : 1) - mask[k]) * a;
          coverage[k] = 0;
        }
    }
  }

  // Each mask is derived from the unmodified source. Edits build up in layer order.
  function render(frame, layers, active, kind = "preview", depth = 8, progress = () => {}) {
    const { w, h, src } = frame,
      den = src.BYTES_PER_ELEMENT === 2 ? 65535 : 255;
    const arr = depth === 16 ? Uint16Array : Uint8ClampedArray,
      max = depth === 16 ? 65535 : 255;
    const preview = kind === "preview",
      cut = kind === "cut",
      only = kind === "mask" || cut;
    const image = kind !== "mask" ? new arr(w * h * 4) : null,
      mask = preview || kind === "mask" ? new arr(w * h) : null;
    const stack = layers.map((l) => prepare(l, w, h)),
      hist = new Uint32Array(256);
    let sum = 0,
      transparent = 0,
      clipped = 0;
    const stripe = Math.max(1, Math.floor(360000 / w));
    for (let start = 0; start < h; start += stripe) {
      const end = Math.min(h, start + stripe),
        n = (end - start) * w,
        base = start * w;
      const data = only ? null : new Float32Array(n * 3);
      if (data)
        for (let k = 0; k < n; k++) {
          const j = (base + k) * 4;
          data[3 * k] = src[j] / den;
          data[3 * k + 1] = src[j + 1] / den;
          data[3 * k + 2] = src[j + 2] / den;
        }
      const band = new Float32Array(n);
      for (let index = 0; index < stack.length; index++) {
        const m = stack[index],
          l = m.l,
          pick = index === active,
          edit = !only && l.enabled && m.dirty;
        if (!edit && !(pick && (mask || cut))) continue;
        for (let k = 0; k < n; k++) {
          const j = (base + k) * 4,
            r = src[j] / den,
            g = src[j + 1] / den,
            b = src[j + 2] / den;
          if (preview && pick && src[j + 3]) hist[Math.round(channel(l.channel, r, g, b) * 255)]++;
          band[k] = weight(m, (k % w) + 0.5, start + Math.floor(k / w) + 0.5, r, g, b);
        }
        paint(band, l, w, h, start, end);
        for (let k = 0; k < n; k++) {
          const p = base + k,
            j = p * 4,
            a = (band[k] * l.density) / 100,
            alpha = src[j + 3] / den;
          if (pick && mask) {
            mask[p] = Math.round(a * alpha * max);
            sum += a * alpha;
          }
          if (cut) {
            for (let c = 0; c < 3; c++) image[j + c] = Math.round((src[j + c] / den) * max);
            image[j + 3] = Math.round(a * alpha * max);
          }
          if (!edit || a <= 0 || alpha === 0) continue;
          const i = 3 * k;
          let r = data[i],
            g = data[i + 1],
            b = data[i + 2];
          if (l.ev || l.warmth || l.tint) {
            r = srgb[Math.round(clamp(lin(r) * m.red) * 65535)];
            g = srgb[Math.round(clamp(lin(g) * m.green) * 65535)];
            b = srgb[Math.round(clamp(lin(b) * m.blue) * 65535)];
          }
          const center = luma(r, g, b),
            s = 1 + l.saturation / 100,
            c = 2 ** (l.contrast / 100),
            f = l.fade * 0.003;
          const offset = (center * (1 - s) - 0.5) * c + 0.5;
          for (let ch = 0; ch < 3; ch++) {
            const v = ch === 0 ? r : ch === 1 ? g : b;
            const z = clamp((v * s * c + offset) * (1 - f) + f);
            data[i + ch] += (z - data[i + ch]) * a;
          }
        }
      }
      if (data)
        for (let k = 0; k < n; k++) {
          const p = base + k,
            j = p * 4,
            i = k * 3;
          image[j] = Math.round(data[i] * max);
          image[j + 1] = Math.round(data[i + 1] * max);
          image[j + 2] = Math.round(data[i + 2] * max);
          image[j + 3] = Math.round((src[j + 3] / den) * max);
          if (preview) {
            if (!image[j + 3]) transparent++;
            else if (image[j] === 255 || image[j + 1] === 255 || image[j + 2] === 255) clipped++;
          }
        }
      progress(end / h);
    }
    return {
      w,
      h,
      image,
      mask,
      hist,
      coverage: sum / (w * h),
      clipped: clipped / Math.max(1, w * h - transparent),
    };
  }
  function resize({ src, w, h }, bound) {
    const f = Math.min(1, bound / Math.max(w, h)),
      a = Math.max(1, Math.round(w * f)),
      b = Math.max(1, Math.round(h * f));
    if (a === w && b === h) return { src, w, h };
    const output = new src.constructor(a * b * 4);
    for (let y = 0; y < b; y++)
      for (let x = 0; x < a; x++) {
        const u = ((x + 0.5) * w) / a - 0.5,
          v = ((y + 0.5) * h) / b - 0.5,
          x0 = Math.floor(u),
          y0 = Math.floor(v),
          dx = u - x0,
          dy = v - y0;
        const k = (y0 * w + x0) * 4,
          right = x0 + 1 < w ? 4 : 0,
          down = y0 + 1 < h ? w * 4 : 0;
        for (let c = 0; c < 4; c++) {
          const j = k + c;
          output[(y * a + x) * 4 + c] = Math.round(
            (src[j] * (1 - dx) + src[j + right] * dx) * (1 - dy) +
              (src[j + down] * (1 - dx) + src[j + right + down] * dx) * dy,
          );
        }
      }
    return { src: output, w: a, h: b };
  }
  return { render, resize, layer, channel, tones, channels, effects, limits, response, validate, clamp };
}
if (typeof module !== "undefined") module.exports = luminosityEngine();
