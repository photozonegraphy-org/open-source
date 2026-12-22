"use strict";
const Reflection = (() => {
  const defaults = {
    side: "bottom",
    layout: "replace",
    line: 66,
    extra: 48,
    stretch: 100,
    opacity: 95,
    fade: 20,
    amount: 38,
    density: 45,
    wind: 12,
    detail: 65,
    shine: 23,
    shadow: 12,
    blur: 4,
    light: 90,
    saturation: 112,
    tint: 14,
    color: "#116f86",
    floor: "#092837",
    alpha: false,
    duration: 5,
    speed: 1,
    reverse: false,
  };
  const ranges = {
    line: [15, 96],
    extra: [10, 100],
    stretch: [50, 180],
    opacity: [0, 100],
    fade: [0, 100],
    amount: [0, 100],
    density: [5, 100],
    wind: [-70, 70],
    detail: [0, 100],
    shine: [0, 100],
    shadow: [0, 100],
    blur: [0, 100],
    light: [10, 180],
    saturation: [0, 200],
    tint: [0, 100],
    duration: [2, 12],
    speed: [1, 4],
  };
  const looks = [
    ["Alpine", {}],
    ["Still lake", { amount: 8, shine: 7, detail: 20, tint: 5, light: 98, fade: 6, blur: 1 }],
    ["Open sea", { amount: 76, density: 63, wind: -22, shine: 53, fade: 34, detail: 94, blur: 7 }],
    ["Sunset", { color: "#fd844d", floor: "#581f32", amount: 45, shine: 54, tint: 31, fade: 35, light: 109 }],
    [
      "Moonlit",
      {
        color: "#85a4fc",
        floor: "#09132e",
        amount: 28,
        wind: 30,
        tint: 28,
        saturation: 40,
        light: 55,
        shine: 48,
        fade: 50,
      },
    ],
    [
      "Soft glass",
      {
        layout: "extend",
        amount: 0,
        extra: 48,
        opacity: 60,
        fade: 98,
        tint: 0,
        blur: 12,
        shadow: 0,
        light: 100,
        floor: "#ffffff",
        saturation: 90,
        shine: 0,
      },
    ],
    [
      "Black glass",
      {
        layout: "extend",
        amount: 0,
        extra: 55,
        opacity: 64,
        fade: 95,
        tint: 0,
        blur: 3,
        shadow: 0,
        floor: "#10151b",
        saturation: 106,
        shine: 0,
      },
    ],
    [
      "Mirror",
      {
        amount: 0,
        line: 50,
        extra: 100,
        opacity: 100,
        fade: 0,
        light: 100,
        saturation: 100,
        blur: 0,
        shine: 0,
        shadow: 0,
        tint: 0,
        alpha: true,
      },
    ],
  ];
  function preset(i, prior = defaults) {
    const preserve = {
      line: prior.line,
      side: prior.side,
      duration: prior.duration,
      layout: prior.layout,
      extra: prior.extra,
    };
    return { ...defaults, ...preserve, ...looks[i][1] };
  }
  function validate(raw) {
    const p = { ...defaults };
    for (const [k, [min, max]] of Object.entries(ranges)) {
      if (!Number.isInteger(raw[k]) || raw[k] < min || raw[k] > max) throw Error("Invalid " + k);
      p[k] = raw[k];
    }
    for (const k of ["alpha", "reverse"]) {
      if (typeof raw[k] !== "boolean") throw Error("Invalid switch");
      p[k] = raw[k];
    }
    for (const k of ["floor", "color"]) {
      if (typeof raw[k] !== "string" || !/^#[0-9a-f]{6}$/i.test(raw[k])) throw Error("Invalid color");
      p[k] = raw[k];
    }
    if (!["left", "right", "top", "bottom"].includes(raw.side) || !["replace", "extend"].includes(raw.layout))
      throw Error("Invalid direction");
    p.side = raw.side;
    p.layout = raw.layout;
    return p;
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const swap = (p) => p.side === "left" || p.side === "right";
  const flip = (p) => p.side === "top" || p.side === "left";
  const fraction = (p) => (p.layout === "extend" ? 100 / (100 + p.extra) : p.line / 100);
  function boundary(p) {
    return flip(p) ? 1 - fraction(p) : fraction(p);
  }
  function dimensions(src, p, edge = 0, video = false) {
    const k = p.layout === "extend" ? 1 + p.extra / 100 : 1;
    const w = src.width * (swap(p) ? k : 1),
      h = src.height * (swap(p) ? 1 : k);
    const scale = (edge || Math.min(4096, Math.max(w, h))) / Math.max(w, h);
    const d = video ? 2 : 1;
    return [w, h].map((x) => Math.max(2, Math.round((x * scale) / d) * d));
  }
  const toRGB = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  // Each component travels an integer number of periods per loop. Projected
  // wavelengths compress near the shoreline. Two independent slopes bend the image.
  const tau = 2 * Math.PI,
    table = Float32Array.from({ length: 4096 }, (_, i) => Math.sin((tau * i) / 4096));
  const wave = (t) => table[Math.floor(t * 4096) & 4095];
  function surface(input, out, w, h, line, p, phase) {
    const rows = h - line;
    const color = toRGB(p.color),
      floor = toRGB(p.floor);
    const brightness = p.light / 100,
      sat = p.saturation / 100,
      alpha = p.opacity / 100,
      amount = p.amount / 100;
    const cycles = (phase - Math.floor(phase)) * p.speed * (p.reverse ? -1 : 1);
    const freq = 0.42 + p.density * 0.026,
      wind = p.wind / 80,
      detail = p.detail / 100;
    const strength = p.tint / 100,
      span = Math.min(line, Math.max(1, (rows * 100) / p.stretch));
    for (let j = 0; j < rows; j++) {
      const t = (j + 0.5) / rows;
      const z = Math.log1p(5 * t) * freq;
      const gap = (j * span) / rows;
      const reach = Math.min(gap * 0.7, amount * (0.005 + 0.06 * t) * h);
      const base = line - 1 - gap;
      const scale = (freq * 4) / (w * (0.46 + t));
      const a = z * 4.47 + cycles,
        b = z * 8.3 - 2 * cycles + 0.3,
        c = z * 14.75 + 3 * cycles,
        d = z * 27.41 - 4 * cycles;
      const fade = 1 - Math.min(1, (t * p.fade) / 100);
      const intensity = alpha * fade;
      const shadow = 1 - (p.shadow / 100) * Math.exp(-t * 26);
      for (let x = 0; x < w; x++) {
        let sx = x,
          sy = base,
          glint = 0;
        if (amount) {
          const u = (x - w * 0.5) * scale;
          const wa = wave(a + u * (0.28 + wind * 0.48) + 0.12 * wave(u * 0.31 + cycles));
          const wb = wave(b + u * (-0.38 + wind * 0.74) + wa * 0.19);
          const wc = wave(c + u * (1.1 + wind) + 0.17 * wb);
          const wd = wave(d - 1.89 * u + wc * 0.22);
          const fine = wave(z * 45.7 + 5 * cycles + u * (2.7 + wind) + 0.39 * wd);
          const slope = wa * 0.41 + wb * 0.31 + detail * (wc * 0.35 + wd * 0.29 + fine * 0.24);
          sx += reach * (wb * 0.24 - wa * 0.09 + wind * slope * 0.43 + detail * 0.17 * wd);
          sy += reach * slope;
          const sparkle = Math.max(0, slope - 0.35);
          glint = p.shine * amount * (sparkle * sparkle * 3.3 + wc * 0.14) * Math.min(1, t * 7);
        }
        sx = clamp(sx, 0, w - 1);
        sy = clamp(sy, 0, line - 1);
        const x0 = Math.floor(sx),
          y0 = Math.floor(sy),
          fx = sx - x0,
          fy = sy - y0;
        const l = (y0 * w + x0) * 4,
          r = x0 === w - 1 ? l : l + 4;
        const off = y0 === line - 1 ? 0 : w * 4;
        const ia = (1 - fx) * (1 - fy) * input[l + 3],
          ib = fx * (1 - fy) * input[r + 3],
          ic = (1 - fx) * fy * input[l + off + 3],
          id = fx * fy * input[r + off + 3];
        const sum = ia + ib + ic + id;
        const idx = (j * w + x) * 4;
        const blend = (intensity * sum) / 255;
        const lumScale = sum ? 1 / sum : 0;
        const red = (ia * input[l] + ib * input[r] + ic * input[l + off] + id * input[r + off]) * lumScale;
        const green =
          (ia * input[l + 1] + ib * input[r + 1] + ic * input[l + off + 1] + id * input[r + off + 1]) * lumScale;
        const blue =
          (ia * input[l + 2] + ib * input[r + 2] + ic * input[l + off + 2] + id * input[r + off + 2]) * lumScale;
        const gray = red * 0.2126 + green * 0.7152 + blue * 0.0722;
        for (let k = 0; k < 3; k++) {
          const v = k === 0 ? red : k === 1 ? green : blue;
          const pixel =
            (((v - gray) * sat + gray) * brightness * (1 - strength) + color[k] * strength + glint) * shadow;
          out[idx + k] = p.alpha ? pixel : floor[k] * (1 - blend) + pixel * blend;
        }
        out[idx + 3] = p.alpha ? 255 * blend : 255;
      }
    }
  }
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  function oriented(ctx, p, h) {
    const dir = flip(p) ? -1 : 1,
      shift = flip(p) ? h : 0;
    if (swap(p)) ctx.setTransform(0, 1, dir, 0, shift, 0);
    else ctx.setTransform(1, 0, 0, dir, 0, shift);
  }
  function prepare(src, w, h, line, p) {
    const sh = p.layout === "extend" ? line : h;
    const orig = canvas(w, sh),
      ctx = orig.getContext("2d", { willReadFrequently: true });
    const dir = flip(p) ? -1 : 1,
      shift = flip(p) ? sh : 0;
    if (swap(p)) ctx.setTransform(0, dir, 1, 0, 0, shift);
    else ctx.setTransform(1, 0, 0, dir, 0, shift);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, swap(p) ? sh : w, swap(p) ? w : sh);
    ctx.resetTransform();
    let source = orig;
    if (p.blur > 0) {
      const radius = p.blur * 0.00025 * Math.min(w, h);
      source = canvas(w, line);
      const s = source.getContext("2d", { willReadFrequently: true });
      // Pad the strip before blurring to avoid color leaking across the waterline.
      const pad = Math.ceil(3 * radius);
      const padded = canvas(w + 2 * pad, line + 2 * pad),
        padCtx = padded.getContext("2d");
      padCtx.drawImage(orig, 0, 0, w, line, pad, pad, w, line);
      padCtx.drawImage(orig, 0, 0, w, 1, pad, 0, w, pad);
      padCtx.drawImage(orig, 0, line - 1, w, 1, pad, pad + line, w, pad);
      padCtx.drawImage(padded, pad, 0, 1, padded.height, 0, 0, pad, padded.height);
      padCtx.drawImage(padded, w + pad - 1, 0, 1, padded.height, w + pad, 0, pad, padded.height);
      if ("filter" in s) {
        s.filter = "blur(" + radius + "px)";
        s.drawImage(padded, -pad, -pad);
      } else {
        const tmp = canvas(
          Math.max(1, Math.round(w / (1 + radius))),
          Math.max(1, Math.round(line / (1 + radius))),
        );
        tmp.getContext("2d").drawImage(orig, 0, 0, w, line, 0, 0, tmp.width, tmp.height);
        s.drawImage(tmp, 0, 0, w, line);
      }
      padded.width = 1;
    }
    const input = source.getContext("2d").getImageData(0, 0, w, line).data;
    const strip = canvas(w, h - line);
    return { orig, input, strip, frame: strip.getContext("2d").createImageData(w, h - line) };
  }
  function renderer() {
    let cache, photo, signature, layer, maskKey;
    function render(target, src, p, phase, W, H, options = {}) {
      if (target.width !== W) target.width = W;
      if (target.height !== H) target.height = H;
      const w = swap(p) ? H : W,
        h = swap(p) ? W : H,
        line = clamp(Math.round(h * fraction(p)), 1, h - 1);
      const key = [w, h, line, p.side, p.layout, p.blur].join();
      if (src !== photo || key !== signature) {
        cache = prepare(src, w, h, line, p);
        signature = key;
        photo = src;
        maskKey = null;
      }
      const ctx = target.getContext("2d");
      ctx.resetTransform();
      ctx.clearRect(0, 0, W, H);
      if (!p.alpha || options.flatten) {
        ctx.fillStyle = p.floor;
        ctx.fillRect(0, 0, W, H);
      }
      oriented(ctx, p, h);
      ctx.drawImage(cache.orig, 0, 0);
      if (!options.original) {
        surface(cache.input, cache.frame.data, w, h, line, p, phase);
        cache.strip.getContext("2d").putImageData(cache.frame, 0, 0);
        ctx.clearRect(0, line, w, h - line);
        if (options.flatten) {
          ctx.fillStyle = p.floor;
          ctx.fillRect(0, line, w, h - line);
        }
        ctx.drawImage(cache.strip, 0, line);
      }
      ctx.resetTransform();
      if (options.mask && p.layout === "replace" && !options.original) {
        if (maskKey !== options.mask) {
          layer = canvas(W, H);
          const m = layer.getContext("2d");
          m.drawImage(options.mask, 0, 0, W, H);
          m.globalCompositeOperation = "source-in";
          oriented(m, p, h);
          m.drawImage(cache.orig, 0, 0);
          maskKey = options.mask;
        }
        if (p.alpha && !options.flatten) {
          ctx.globalCompositeOperation = "destination-out";
          ctx.drawImage(options.mask, 0, 0, W, H);
          ctx.globalCompositeOperation = "source-over";
        }
        ctx.drawImage(layer, 0, 0);
      }
    }
    function release() {
      cache = photo = layer = maskKey = signature = null;
    }
    return { render, release };
  }
  return {
    renderer,
    defaults,
    looks,
    ranges,
    dimensions,
    boundary,
    swap,
    flip,
    preset,
    validate,
    surface,
    clamp,
  };
})();
if (typeof module !== "undefined") module.exports = Reflection;
