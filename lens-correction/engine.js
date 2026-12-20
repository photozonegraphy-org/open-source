"use strict";
function lensEngine() {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b));
  const limits = {
    distortion: [-26, 35],
    complex: [-12, 12],
    rotate: [-15, 15],
    scale: [100, 170],
    cx: [-12, 12],
    cy: [-12, 12],
    red: [-1.2, 1.2],
    blue: [-1.2, 1.2],
    purple: [0, 100],
    green: [0, 100],
    corners: [-3, 3],
    falloff: [1, 6],
    protect: [0, 100],
    exposure: [-2, 2],
    saturation: [0, 180],
  };
  const defaults = {
    distortion: 0,
    complex: 0,
    rotate: 0,
    scale: 100,
    cx: 0,
    cy: 0,
    auto: true,
    red: 0,
    blue: 0,
    purple: 0,
    green: 0,
    corners: 0,
    falloff: 2,
    protect: 0,
    exposure: 0,
    saturation: 100,
  };
  function profile(obj) {
    if (obj?.type !== "photozone.lens.v1" || typeof obj.settings?.auto !== "boolean")
      throw Error("Choose a PhotoZone lens profile.");
    const s = { auto: obj.settings.auto };
    for (const [k, [lo, hi]] of Object.entries(limits)) {
      const value = obj.settings[k];
      if (!Number.isFinite(value) || value < lo || value > hi)
        throw Error("Invalid profile setting for " + k + ".");
      s[k] = value;
    }
    return s;
  }
  function optical(w, h, o) {
    const a = o.distortion / 100,
      b = o.complex / 100;
    const X = (w - 1) * 0.5,
      Y = (h - 1) * 0.5,
      angle = (o.rotate * Math.PI) / 180;
    const cx = X * (1 + o.cx / 50),
      cy = Y * (1 + o.cy / 50),
      D = Math.hypot(X, Y);
    // Continue at a positive slope before the polynomial would fold back on itself.
    const disc = 9 * a * a - 17 * b;
    const denom = disc >= 0 ? Math.sqrt(disc) - 3 * a : 0;
    const edge = denom > 0 ? 1.7 / denom : Infinity;
    const offset = Number.isFinite(edge) ? Math.sqrt(edge) * (0.85 + edge * (a + b * edge)) : 0;
    return {
      a,
      b,
      cx,
      cy,
      X,
      Y,
      D,
      d2: D * D,
      c: Math.cos(angle),
      s: Math.sin(angle),
      edge,
      offset,
      red: 1 + o.red / 100,
      blue: 1 + o.blue / 100,
    };
  }
  function radial(m, q) {
    return q > m.edge ? 0.15 + m.offset / Math.sqrt(q) : 1 + q * (m.a + m.b * q);
  }
  function inverse(m, r) {
    let lo = 0,
      hi = 12;
    for (let k = 0; k < 34; k++) {
      const u = (lo + hi) / 2;
      if (u * radial(m, u * u) < r) lo = u;
      else hi = u;
    }
    return (lo + hi) * 0.5;
  }
  function forward(m, x, y, zoom = 1) {
    const u = x - m.X,
      v = y - m.Y,
      dx = (m.c * u + m.s * v) / zoom + m.X - m.cx,
      dy = (m.c * v - m.s * u) / zoom + m.Y - m.cy;
    const k = radial(m, (dx * dx + dy * dy) / m.d2);
    return [m.cx + dx * k, m.cy + dy * k];
  }
  function straighten(m, [x, y], zoom = 1) {
    const u = x - m.cx,
      v = y - m.cy,
      r = Math.hypot(u, v) / m.D,
      t = r ? inverse(m, r) / r : 1;
    const a = m.cx + u * t - m.X,
      b = m.cy + v * t - m.Y;
    return [m.X + zoom * (m.c * a - m.s * b), m.Y + zoom * (m.s * a + m.c * b)];
  }
  function autoZoom(m) {
    const right = m.X * 2,
      bottom = m.Y * 2,
      worst = Math.max(1, m.red, m.blue);
    function inside(x, y, z) {
      const [u, v] = forward(m, x, y, z);
      const a = m.cx + (u - m.cx) * worst,
        b = m.cy + (v - m.cy) * worst;
      return a >= -1e-7 && b >= -1e-7 && a <= right + 1e-7 && b <= bottom + 1e-7;
    }
    function valid(z) {
      for (let i = 0; i <= 256; i++) {
        const x = (right * i) / 256,
          y = (bottom * i) / 256;
        if (!inside(x, 0, z) || !inside(x, bottom, z) || !inside(0, y, z) || !inside(right, y, z))
          return false;
      }
      return true;
    }
    if (valid(1)) return 1;
    let lo = 1,
      hi = 2;
    while (hi < 1024 && !valid(hi)) hi *= 2;
    for (let i = 0; i < 22; i++) {
      const z = (lo + hi) / 2;
      if (valid(z)) hi = z;
      else lo = z;
    }
    return hi * 1.0002;
  }
  function model(w, h, o) {
    const m = optical(w, h, o);
    m.zoom = ((o.auto ? autoZoom(m) : 1) * o.scale) / 100;
    return m;
  }
  // Minimize the distance of middle points to their corrected chords. A line
  // through the optical center cannot constrain a radial coefficient.
  function deviation(m, line) {
    const [[x, y], [a, b], [u, v]] = line.map((p) => straighten(m, p));
    return ((a - x) * (v - y) - (b - y) * (u - x)) / (Math.hypot(u - x, v - y) || 1);
  }
  function solve(w, h, o, lines) {
    const low = optical(w, h, { ...o, distortion: -12 }),
      high = optical(w, h, { ...o, distortion: 14 });
    const good = lines.filter((l) => {
      const [[x, y], [a, b], [u, v]] = l,
        d = (u - x) ** 2 + (v - y) ** 2,
        t = ((a - x) * (u - x) + (b - y) * (v - y)) / d;
      return (
        d > (0.18 * low.D) ** 2 &&
        t > 0.08 &&
        t < 0.92 &&
        Math.abs(deviation(low, l) - deviation(high, l)) > low.D * 0.002
      );
    });
    if (!good.length)
      throw Error("Mark a longer edge away from the center. Put the second point between the two ends.");
    const error = (k) => {
      const m = optical(w, h, { ...o, distortion: k });
      return Math.sqrt(good.reduce((v, l) => v + deviation(m, l) ** 2, 0) / good.length);
    };
    let best = o.distortion,
      loss = error(best);
    for (let k = -26; k <= 35; k += 0.5) {
      const d = error(k);
      if (d < loss) {
        loss = d;
        best = k;
      }
    }
    const center = best;
    for (let j = -50; j <= 50; j++) {
      const k = clamp(center + 0.01 * j, -26, 35),
        d = error(k);
      if (d < loss) {
        loss = d;
        best = k;
      }
    }
    return { distortion: +best.toFixed(2), before: error(o.distortion), after: loss, count: good.length };
  }
  function level(w, h, o, points) {
    const m = optical(w, h, { ...o, rotate: 0 });
    const [[x, y], [u, v]] = points.map((p) => straighten(m, p));
    if (Math.hypot(x - u, y - v) < m.D * 0.1) throw Error("Choose two points farther apart.");
    const angle = (Math.atan2(v - y, u - x) * 180) / Math.PI,
      delta = 90 * Math.round(angle / 90) - angle;
    if (Math.abs(delta) > 15) throw Error("Choose a line within 15° of horizontal or vertical.");
    return +delta.toFixed(2);
  }
  function sample(src, w, h, x, y, c) {
    const u = clamp(x, 0, w - 1),
      v = clamp(y, 0, h - 1),
      i = Math.min(w - 2, u | 0),
      j = Math.min(h - 2, v | 0);
    const a = u - i,
      b = v - j,
      p = 4 * (j * w + i) + c,
      q = p + 4 * w;
    return (1 - b) * ((1 - a) * src[p] + a * src[p + 4]) + b * ((1 - a) * src[q] + a * src[q + 4]);
  }
  function pixel(src, w, h, x, y, c, opaque) {
    if (opaque) return sample(src, w, h, x, y, c);
    const u = clamp(x, 0, w - 1),
      v = clamp(y, 0, h - 1),
      i = Math.min(w - 2, u | 0),
      j = Math.min(h - 2, v | 0);
    const a = u - i,
      b = v - j,
      p = 4 * (j * w + i),
      q = p + 4 * w;
    const A = (1 - b) * (1 - a) * src[p + 3],
      B = (1 - b) * a * src[p + 7],
      C = b * (1 - a) * src[q + 3],
      D = b * a * src[q + 7],
      sum = A + B + C + D;
    return sum ? (A * src[p + c] + B * src[p + 4 + c] + C * src[q + c] + D * src[q + 4 + c]) / sum : 0;
  }
  const opaqueCache = new WeakMap();
  function isOpaque(src, max) {
    if (!opaqueCache.has(src)) {
      let yes = true;
      for (let i = 3; i < src.length; i += 4)
        if (src[i] !== max) {
          yes = false;
          break;
        }
      opaqueCache.set(src, yes);
    }
    return opaqueCache.get(src);
  }
  // Native coordinates always describe pixel centers. A viewport can request
  // the same samples as an export without allocating the full image again.
  function render(
    frame,
    o,
    {
      wide = false,
      width = frame.w,
      height = frame.h,
      region = [0, 0, frame.w, frame.h],
      view = "photo",
      progress,
    } = {},
  ) {
    const { src, w, h } = frame,
      m = model(w, h, o),
      { cx, cy, X, Y, zoom } = m;
    const [left, top, rw, rh] = region,
      dx = rw / width,
      dy = rh / height,
      den = src.BYTES_PER_ELEMENT === 2 ? 65535 : 255;
    const max = wide ? 65535 : 255,
      output = wide ? new Uint16Array(width * height * 4) : new Uint8ClampedArray(width * height * 4);
    const opaque = isOpaque(src, den),
      outer = Math.max(1, m.red, m.blue),
      scale = 1 / zoom;
    const linear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    const encode = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
    let clipped = 0,
      clear = 0;
    for (let j = 0, k = 0; j < height; j++) {
      const y = top + (j + 0.5) * dy - 0.5 - Y;
      for (let i = 0; i < width; i++, k += 4) {
        const x = left + (i + 0.5) * dx - 0.5 - X;
        const a = (m.c * x + m.s * y) * scale + X - cx,
          b = (m.c * y - m.s * x) * scale + Y - cy;
        const f = radial(m, (a * a + b * b) / m.d2),
          u = a * f,
          v = b * f;
        if (
          cx + outer * u < -0.00001 ||
          cx + outer * u > w - 1 + 0.00001 ||
          cy + outer * v < -0.00001 ||
          cy + outer * v > h - 1 + 0.00001
        ) {
          clear++;
          continue;
        }
        const alpha = opaque ? 1 : sample(src, w, h, cx + u, cy + v, 3) / den;
        if (!alpha) {
          clear++;
          continue;
        }
        let r = pixel(src, w, h, cx + u * m.red, cy + v * m.red, 0, opaque) / den;
        let g = pixel(src, w, h, cx + u, cy + v, 1, opaque) / den;
        let bl = pixel(src, w, h, cx + u * m.blue, cy + v * m.blue, 2, opaque) / den;
        let L = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
        const edge =
          o.purple || o.green || view === "fringe"
            ? Math.abs(g - sample(src, w, h, cx + u + 1, cy + v, 1) / den) +
              Math.abs(g - sample(src, w, h, cx + u - 1, cy + v, 1) / den) +
              Math.abs(g - sample(src, w, h, cx + u, cy + v - 1, 1) / den) +
              Math.abs(g - sample(src, w, h, cx + u, cy + v + 1, 1) / den)
            : 0;
        const purple = clamp((Math.min(r, bl) - g - 0.015) * 7) * clamp(edge * 4);
        const green = clamp((g - Math.max(r, bl) - 0.015) * 7) * clamp(edge * 4);
        const ev =
          o.exposure +
          o.corners * clamp((u * u + v * v) / m.d2) ** (o.falloff / 2) * (1 - o.protect * 0.01 * L * L);
        if (view === "fringe") {
          const l = L * 0.32;
          r = l + purple;
          g = l + green;
          bl = l + purple;
        } else if (view === "shading") {
          const v = clamp(Math.abs(ev) / 2);
          r = 0.23 + (ev >= 0 ? 0.77 : 0.03) * v;
          g = 0.23 + 0.35 * v;
          bl = 0.23 + (ev < 0 ? 0.77 : 0) * v;
        } else {
          const sat = o.saturation * 0.01 * (1 - 0.01 * (purple * o.purple + green * o.green));
          if (sat !== 1) {
            r = L + sat * (r - L);
            g = L + sat * (g - L);
            bl = L + sat * (bl - L);
          }
          if (ev) {
            const gain = 2 ** ev;
            r = encode(gain * linear(r));
            g = encode(gain * linear(g));
            bl = encode(gain * linear(bl));
          }
        }
        if (Math.max(r, g, bl) >= 1 - 0.5 / max) clipped++;
        output[k] = Math.round(clamp(r) * max);
        output[k + 1] = Math.round(clamp(g) * max);
        output[k + 2] = Math.round(clamp(bl) * max);
        output[k + 3] = Math.round(alpha * max);
      }
      if (progress && j % 96 === 0) progress(j / height);
    }
    return { src: output, w: width, h: height, clipped, clear, zoom };
  }
  // Search magnification separately per channel using radial contrast pairs at
  // outer edges. Work in sensor coordinates, independent of the geometry sliders.
  function estimate(frame, o) {
    const { src, w, h } = frame,
      { cx, cy, D } = optical(w, h, o),
      den = src.BYTES_PER_ELEMENT === 2 ? 65535 : 255;
    const stride = Math.max(1, Math.round(Math.sqrt((w * h) / 130000)));
    const points = [];
    for (let y = 3; y < h - 3; y += stride)
      for (let x = 3; x < w - 3; x += stride) {
        const p = 4 * (y * w + x),
          dx = x - cx,
          dy = y - cy,
          r = Math.hypot(dx, dy);
        if (src[p + 3] !== den || r < D * 0.36 || Math.min(x, y, w - 1 - x, h - 1 - y) < 0.013 * r + 2)
          continue;
        const u = dx / r,
          v = dy / r;
        const g0 = sample(src, w, h, x - u, y - v, 1) / den,
          g1 = sample(src, w, h, x + u, y + v, 1) / den;
        const contrast = Math.abs(g1 - g0);
        if (contrast < 0.1) continue;
        points.push({ x, y, u, v, dx, dy, g0, g1, contrast });
      }
    if (points.length < 36) return null;
    const candidates = [];
    for (let i = 0; i < points.length; i += Math.max(1, points.length / 1400))
      candidates.push(points[Math.floor(i)]);
    function search(c) {
      const score = (shift) => {
        let sum = 0;
        for (const p of candidates) {
          const x = p.x + p.dx * shift * 0.01,
            y = p.y + p.dy * shift * 0.01;
          const a = sample(src, w, h, x - p.u, y - p.v, c) / den - p.g0,
            b = sample(src, w, h, x + p.u, y + p.v, c) / den - p.g1;
          sum += Math.min(0.22, Math.abs(a - b) + 0.25 * Math.abs(a + b));
        }
        return sum / candidates.length;
      };
      const raw = score(0);
      let best = 0,
        error = raw;
      const step = Math.max(0.01, Math.min(0.12, 56 / D));
      const trial = (x) => {
        if (Math.abs(x) > 1.2) return;
        const v = score(x);
        if (v < error) {
          best = x;
          error = v;
        }
      };
      for (let j = 1; j * step <= 1.2; j++) {
        trial(j * step);
        trial(-j * step);
      }
      for (let inc = step / 4; inc >= 0.0008; inc /= 4) {
        const mid = best;
        for (let n = -4; n <= 4; n++) trial(mid + n * inc);
      }
      const gain = (raw - error) / (raw || 1),
        pass = gain >= 0.075 && Math.abs(best) < 1.199;
      return { value: pass ? Math.round(best * 200) / 200 : 0, gain, pass };
    }
    return { red: search(0), blue: search(2), points: candidates.length };
  }
  const demoProfile = { ...defaults, distortion: -21, complex: 4.5, corners: 1.55, red: 0.37, blue: -0.32 };
  // Simulate a lens on the local sample only. Use the inverse of the editor map.
  function demo(frame) {
    const { w, h, src } = frame,
      o = demoProfile,
      m = optical(w, h, o),
      out = new Uint8ClampedArray(w * h * 4);
    const lut = new Float32Array(8193);
    for (let i = 0; i < lut.length; i++) {
      const r = i / 8000;
      lut[i] = r ? inverse(m, r) / r : 1;
    }
    const factor = 1 / lut[8090];
    for (let y = 0, k = 0; y < h; y++)
      for (let x = 0; x < w; x++, k += 4) {
        const u = x - m.X,
          v = y - m.Y,
          q = (u * u + v * v) / m.d2;
        for (let c = 0; c < 3; c++) {
          const d = c === 0 ? m.red : c === 2 ? m.blue : 1,
            t = (Math.sqrt(q) / d) * 8000,
            j = t | 0;
          const s = (factor * (lut[j] + (lut[j + 1] - lut[j]) * (t - j))) / d;
          const a = sample(src, w, h, m.X + u * s, m.Y + v * s, c) / 255;
          const light = (a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4) * 2 ** (-o.corners * q);
          out[k + c] = Math.round(
            255 * (light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055),
          );
        }
        out[k + 3] = 255;
      }
    return { src: out, w, h, format: "Simulated lens defects" };
  }
  return {
    limits,
    defaults,
    profile,
    model,
    forward,
    straighten,
    solve,
    level,
    render,
    estimate,
    demo,
    demoProfile,
    clamp,
    radial,
  };
}
if (typeof module !== "undefined") module.exports = lensEngine();
