"use strict";
const Relight = (() => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const light = (x, y, color, power, radius, type = "soft") => ({
    x,
    y,
    color,
    power,
    radius,
    type,
    height: 44,
    enabled: power > 0,
    target: "all",
  });
  const looks = {
    "Golden hour": [
      -65,
      light(0.21, 0.22, "#ffbf7e", 210, 63),
      light(0.93, 0.65, "#89c8ff", 84, 74),
      light(0.69, 0.1, "#ffcf9b", 85, 55, "rim"),
    ],
    Portrait: [
      -38,
      light(0.34, 0.28, "#fff1db", 135, 62),
      light(0.76, 0.54, "#d3e5ff", 64, 62),
      light(0.83, 0.18, "#fff2cf", 82, 55, "rim"),
    ],
    Window: [
      -96,
      light(0.11, 0.32, "#fffdfa", 285, 64),
      light(0.36, 0.83, "#c4d5eb", 56, 72),
      light(0.8, 0.5, "#fff1ce", 0, 50, "rim"),
    ],
    "Cool dusk": [
      -105,
      light(0.67, 0.23, "#87baff", 225, 75),
      light(0.19, 0.69, "#7de7ff", 75, 53),
      light(0.88, 0.48, "#f6ab67", 172, 57, "rim"),
    ],
    "Two gels": [
      -120,
      light(0.1, 0.55, "#38dfff", 310, 73),
      light(0.94, 0.32, "#ff407a", 320, 69),
      light(0.49, 0.12, "#ffdeb5", 104, 58, "rim"),
    ],
    Spotlight: [
      -160,
      light(0.5, 0.43, "#fff3dc", 364, 39, "spot"),
      light(0.12, 0.5, "#b5daff", 0, 50),
      light(0.8, 0.32, "#ffdf9d", 52, 63, "rim"),
    ],
    Neutral: [
      0,
      light(0.25, 0.25, "#ffffff", 0, 66),
      light(0.75, 0.5, "#ffffff", 0, 66),
      light(0.8, 0.2, "#ffffff", 0, 50, "rim"),
    ],
  };
  function preset(name) {
    const [ambient, ...lights] = looks[name];
    return {
      ambient,
      lights: lights.map((l) => ({ ...l })),
      amount: 100,
      relief: 55,
      subject: 0,
      background: 0,
      invert: false,
    };
  }
  function dims(w, h, edge) {
    const k = Math.min(1, edge / Math.max(w, h));
    return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
  }
  function input(w, h, model, detail) {
    if (model === "subject") return [320, 320];
    const portrait = model === "portrait",
      m = portrait ? 32 : 14;
    const k = Math.min((portrait ? 512 : detail) / Math.min(w, h), (portrait ? 768 : 770) / Math.max(w, h));
    return [w, h].map((n) => Math.max(m, Math.round((n * k) / m) * m));
  }
  function resample(map, w, h) {
    const d = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const sy = clamp(((y + 0.5) * map.h) / h - 0.5, 0, map.h - 1),
        iy = Math.floor(sy),
        a = iy * map.w,
        b = Math.min(iy + 1, map.h - 1) * map.w,
        fy = sy - iy;
      for (let x = 0; x < w; x++) {
        const sx = clamp(((x + 0.5) * map.w) / w - 0.5, 0, map.w - 1),
          ix = Math.floor(sx),
          j = Math.min(ix + 1, map.w - 1),
          fx = sx - ix;
        d[y * w + x] =
          (map.d[a + ix] * (1 - fx) + map.d[a + j] * fx) * (1 - fy) +
          (map.d[b + ix] * (1 - fx) + map.d[b + j] * fx) * fy;
      }
    }
    return d;
  }
  // Separable edge-clamped box filter for stable surface gradients.
  function soften(src, w, h, r) {
    if (!r) return src;
    const a = new Float32Array(src.length),
      b = new Float32Array(src.length);
    function pass(data, out, n, m, stride, row) {
      for (let j = 0; j < m; j++) {
        const start = j * row;
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += data[start + clamp(k, 0, n - 1) * stride];
        for (let i = 0; i < n; i++) {
          out[start + i * stride] = sum / (2 * r + 1);
          sum +=
            data[start + Math.min(i + r + 1, n - 1) * stride] - data[start + Math.max(i - r, 0) * stride];
        }
      }
    }
    pass(src, a, w, h, 1, w);
    pass(a, b, h, w, w, 1);
    return b;
  }
  function surface(depth, w, h, smooth = 3) {
    const z = depth ? soften(depth, w, h, smooth) : new Float32Array(w * h);
    const data = new Float32Array(3 * w * h);
    const k = Math.max(w, h) * 0.5;
    for (let i = 0; i < z.length; i++) {
      const x = i % w;
      data[i * 3] = z[i];
      data[i * 3 + 1] = (z[x ? i - 1 : i] - z[x < w - 1 ? i + 1 : i]) * k;
      data[i * 3 + 2] = (z[i >= w ? i - w : i] - z[i < z.length - w ? i + w : i]) * k;
    }
    return { w, h, data };
  }
  const linear = Float32Array.from({ length: 256 }, (_, i) =>
    i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
  );
  const srgb = Uint8ClampedArray.from({ length: 65536 }, (_, i) => {
    const v = i / 65535;
    return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  });
  function field(surface, mask, settings, normals = false) {
    const { w, h, data } = surface;
    const lights = settings.lights
      .filter((l) => l.enabled && l.power)
      .map((l) => {
        const rgb = [1, 3, 5].map((i) => linear[parseInt(l.color.slice(i, i + 2), 16)]);
        return {
          ...l,
          x: l.x * w,
          y: l.y * h,
          z: l.height / 100,
          r: 1 / (l.radius / 100) ** 2,
          rgb,
          p: l.power / 100,
        };
      });
    const out = new Float32Array(data.length),
      mix = settings.amount / 100;
    const near = 2 ** ((settings.ambient + (mask ? settings.subject : 0)) / 100);
    const far = 2 ** ((settings.ambient + (mask ? settings.background : 0)) / 100);
    const relief = settings.relief / 100,
      scale = 1 / Math.max(w, h);
    for (let i = 0, j = 0; i < w * h; i++, j += 3) {
      const m = mask ? (settings.invert ? 1 - mask[i] : mask[i]) : 0;
      // A large depth jump is likely an occlusion, not a steep patch of surface.
      // Suppress those gradients to avoid drawing dark contours around subjects.
      const ax = data[j + 1],
        ay = data[j + 2],
        weight = relief / (1 + (ax * ax + ay * ay) / 7);
      const sx = ax * weight,
        sy = ay * weight;
      const nz = 1 / Math.sqrt(1 + sx * sx + sy * sy),
        nx = sx * nz,
        ny = sy * nz;
      if (normals) {
        out[j] = nx * 0.5 + 0.5;
        out[j + 1] = ny * 0.5 + 0.5;
        out[j + 2] = nz * 0.5 + 0.5;
        continue;
      }
      const x = (i % w) + 0.5,
        y = Math.floor(i / w) + 0.5;
      let r = far + (near - far) * m,
        g = r,
        b = r;
      for (let n = 0; n < lights.length; n++) {
        const l = lights[n];
        const dx = (l.x - x) * scale,
          dy = (l.y - y) * scale,
          d2 = dx * dx + dy * dy;
        const dz = l.z + (1 - data[j]) * 0.36 * relief;
        const distance = Math.sqrt(d2 + dz * dz),
          dot = (dx * nx + dy * ny + dz * nz) / distance;
        const t = d2 * l.r;
        const falloff = l.type === "spot" ? Math.exp(-3 * t) : 1 / (1 + 2 * t);
        const diffuse =
          l.type === "rim" ? Math.max(0, dot - (dz * nz) / distance) * 2.4 : Math.max(0, (dot + 0.16) / 1.16);
        const scope = l.target === "all" ? 1 : !mask ? 0 : l.target === "subject" ? m : 1 - m;
        const gain = l.p * falloff * diffuse * scope;
        r += gain * l.rgb[0];
        g += gain * l.rgb[1];
        b += gain * l.rgb[2];
      }
      out[j] = 1 + mix * (r - 1);
      out[j + 1] = 1 + mix * (g - 1);
      out[j + 2] = 1 + mix * (b - 1);
    }
    return { w, h, data: out };
  }
  // Interpolate the light field, leaving photograph detail at output resolution.
  function apply(pixels, width, height, field, start = 0) {
    const { w, h, data } = field;
    for (let i = 0; i < pixels.length; i += 4 * width) {
      const y = clamp(((start + i / 4 / width + 0.5) * h) / height - 0.5, 0, h - 1),
        iy = Math.floor(y);
      const a = iy * w * 3,
        b = Math.min(iy + 1, h - 1) * w * 3,
        fy = y - iy;
      for (let x = 0; x < width; x++) {
        const u = clamp(((x + 0.5) * w) / width - 0.5, 0, w - 1),
          ix = Math.floor(u),
          fx = u - ix;
        const j = ix * 3,
          k = Math.min(ix + 1, w - 1) * 3;
        for (let c = 0; c < 3; c++) {
          const f =
            (data[a + j + c] * (1 - fx) + data[a + k + c] * fx) * (1 - fy) +
            (data[b + j + c] * (1 - fx) + data[b + k + c] * fx) * fy;
          const idx = i + x * 4 + c,
            v = linear[pixels[idx]];
          // An exposure curve with a soft shoulder retains texture in bright areas.
          const mapped = f > 1 ? (v * f) / (1 + (f - 1) * v) : v * f;
          pixels[idx] = srgb[Math.round(clamp(mapped) * 65535)];
        }
      }
    }
    return pixels;
  }
  return { clamp, preset, looks, dims, input, resample, surface, field, apply };
})();
if (typeof module !== "undefined") module.exports = Relight;
