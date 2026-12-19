"use strict";
function photoGeometry() {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const rect = (x, y, w, h) => [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const area = (q) =>
    q.reduce((v, p, i) => v + p[0] * q[(i + 1) % q.length][1] - p[1] * q[(i + 1) % q.length][0], 0) / 2;
  const center = (q) => [0, 1].map((k) => q.reduce((v, p) => v + p[k], 0) / q.length);
  const scale = (q, x, y = x) => q.map((p) => [p[0] * x, p[1] * y]);
  const valid = (q, w, h) =>
    Array.isArray(q) &&
    q.length === 4 &&
    q.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every(Number.isFinite) &&
        p[0] >= 0 &&
        p[1] >= 0 &&
        p[0] <= w &&
        p[1] <= h,
    ) &&
    q.every((p, i) => dist(p, q[(i + 1) % 4]) >= 6 && cross(p, q[(i + 1) % 4], q[(i + 2) % 4]) > 24);
  // Map the unit square to a convex quadrilateral. Coordinates describe edges, not pixel centers.
  function projection([[a, b], [c, d], [e, f], [g, h]]) {
    const dx = c - e,
      dy = d - f,
      ux = g - e,
      uy = h - f,
      vx = a - c + e - g,
      vy = b - d + f - h;
    const det = dx * uy - dy * ux;
    if (Math.abs(det) < 1e-9) throw Error("Separate the four corners.");
    const r = (vx * uy - vy * ux) / det,
      s = (dx * vy - dy * vx) / det;
    return [c - a + r * c, g - a + s * g, a, d - b + r * d, h - b + s * h, b, r, s, 1];
  }
  function inverse([a, b, c, d, e, f, g, h, i]) {
    return [
      e * i - f * h,
      c * h - b * i,
      b * f - c * e,
      f * g - d * i,
      a * i - c * g,
      c * d - a * f,
      d * h - e * g,
      b * g - a * h,
      a * e - b * d,
    ];
  }
  function at([a, b, c, d, e, f, g, h, k], x, y) {
    const z = g * x + h * y + k;
    return [(a * x + b * y + c) / z, (d * x + e * y + f) / z];
  }
  function rotate(q, degrees, w, h) {
    const [cx, cy] = center(q),
      a = (degrees * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    const deltas = q.map(([x, y]) => [(x - cx) * c - (y - cy) * s, (y - cy) * c + (x - cx) * s]);
    let z = 1;
    for (const [x, y] of deltas)
      z = Math.min(z, x > 0 ? (w - cx) / x : x < 0 ? -cx / x : 1, y > 0 ? (h - cy) / y : y < 0 ? -cy / y : 1);
    return deltas.map(([x, y]) => [clamp(cx + x * z, 0, w), clamp(cy + y * z, 0, h)]);
  }
  function grid(w, h, cols, rows, edge, gap) {
    if (
      ![cols, rows].every(Number.isInteger) ||
      cols * rows > 60 ||
      cols < 1 ||
      rows < 1 ||
      !Number.isFinite(edge + gap) ||
      edge < 0 ||
      gap < 0
    )
      throw Error("Choose 1 to 60 cells with non-negative margins.");
    const a = (w - edge * 2 - gap * (cols - 1)) / cols,
      b = (h - edge * 2 - gap * (rows - 1)) / rows;
    if (Math.min(a, b) < 8) throw Error("Reduce the margins, gap or number of cells.");
    return Array.from({ length: cols * rows }, (_, i) =>
      rect(edge + (i % cols) * (a + gap), edge + Math.floor(i / cols) * (b + gap), a, b).map(([x, y]) => [
        Math.min(w, x),
        Math.min(h, y),
      ]),
    );
  }
  function layout(q, o) {
    const matrix = projection(q),
      t = o.trim / 100;
    const pts = rect(t, t, 1 - 2 * t, 1 - 2 * t).map((p) => at(matrix, ...p));
    const rotated = pts.map((_, i) => pts[(i + 4 - o.turn) % 4]);
    const corners = o.mirror ? [rotated[1], rotated[0], rotated[3], rotated[2]] : rotated;
    const [a, b, c, d] = corners;
    let w = (dist(a, b) + dist(c, d)) / 2,
      h = (dist(a, d) + dist(b, c)) / 2;
    if (o.aspect > 0) {
      const ratio = o.aspect;
      if (w / h > ratio) h = w / ratio;
      else w = h * ratio;
    }
    if (o.edge > 0) {
      const factor = o.edge / Math.max(w, h);
      w *= factor;
      h *= factor;
    }
    w = Math.max(1, Math.round(w));
    h = Math.max(1, Math.round(h));
    if (!Number.isFinite(w * h) || w * h > 40000000 || Math.max(w, h) > 16000)
      throw Error("Output too large. Reduce the long edge to stay within 40 MP and 16,000 px per side.");
    return { w, h, m: projection(corners) };
  }
  function levels(src, m) {
    const hist = [0, 1, 2].map(() => new Uint32Array(256));
    let n = 0;
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 100; x++) {
        const [u, v] = at(m, (x + 0.5) / 100, (y + 0.5) / 100);
        const i =
          4 * (clamp(Math.floor(v), 0, src.height - 1) * src.width + clamp(Math.floor(u), 0, src.width - 1));
        if (src.data[i + 3] < 128) continue;
        for (let k = 0; k < 3; k++) hist[k][src.data[i + k]]++;
        n++;
      }
    return hist.map((h) => {
      let a = 0,
        b = 255,
        na = 0,
        nb = 0;
      while (a < 255 && (na += h[a]) <= n * 0.008) a++;
      while (b > 0 && (nb += h[b]) <= n * 0.008) b--;
      return b - a < 55 ? [0, 1] : [a, 255 / (b - a)];
    });
  }
  // Inverse-map output pixel centers. Interpolate premultiplied colors to avoid dark fringes.
  function warp(src, frame, cap = 0, quality = false) {
    const o = frame,
      { w, h, m } = layout(o.q, o);
    const z = cap ? Math.min(1, cap / Math.max(w, h)) : 1;
    const W = Math.max(1, Math.round(w * z)),
      H = Math.max(1, Math.round(h * z));
    const sw = src.width,
      sh = src.height,
      p = src.data,
      out = new Uint8ClampedArray(4 * W * H);
    const [a, b, c, d, e, f, g, j] = m;
    const [[ar, br], [ag, bg], [ab, bb]] = o.auto
      ? levels(src, m)
      : [
          [0, 1],
          [0, 1],
          [0, 1],
        ];
    const tone = 1 + o.contrast / 100,
      offset = 127.5 * (1 - tone) + o.light * 2.55,
      sat = 1 + o.color / 100;
    const s = quality ? clamp(Math.round(Math.sqrt(area(o.q) / (W * H)) * (1 - o.trim * 0.02)), 1, 4) : 1;
    const samples = s * s;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let r = 0,
          v = 0,
          bv = 0,
          alpha = 0;
        for (let yy = 0; yy < s; yy++)
          for (let xx = 0; xx < s; xx++) {
            const X = (x + (xx + 0.5) / s) / W,
              Y = (y + (yy + 0.5) / s) / H,
              D = g * X + j * Y + 1;
            const u = clamp((a * X + b * Y + c) / D - 0.5, 0, sw - 1),
              t = clamp((d * X + e * Y + f) / D - 0.5, 0, sh - 1);
            const ix = Math.floor(u),
              iy = Math.floor(t),
              rx = u - ix,
              ry = t - iy;
            const i = 4 * (iy * sw + ix),
              k = i + (ix + 1 < sw ? 4 : 0),
              l = i + (iy + 1 < sh ? sw * 4 : 0),
              n = l + k - i;
            const p0 = (1 - rx) * (1 - ry) * p[i + 3],
              p1 = rx * (1 - ry) * p[k + 3],
              p2 = (1 - rx) * ry * p[l + 3],
              p3 = rx * ry * p[n + 3];
            alpha += p0 + p1 + p2 + p3;
            r += p[i] * p0 + p[k] * p1 + p[l] * p2 + p[n] * p3;
            v += p[i + 1] * p0 + p[k + 1] * p1 + p[l + 1] * p2 + p[n + 1] * p3;
            bv += p[i + 2] * p0 + p[k + 2] * p1 + p[l + 2] * p2 + p[n + 2] * p3;
          }
        if (!alpha) continue;
        r = (r / alpha - ar) * br;
        v = (v / alpha - ag) * bg;
        bv = (bv / alpha - ab) * bb;
        const Y = 0.2126 * r + 0.7152 * v + 0.0722 * bv;
        const idx = 4 * (y * W + x);
        if (o.mode === "ink") {
          const ink = Y * tone + offset >= o.cutoff ? 255 : 0;
          out[idx] = out[idx + 1] = out[idx + 2] = ink;
        } else if (o.mode === "mono") {
          out[idx] = out[idx + 1] = out[idx + 2] = Y * tone + offset;
        } else {
          out[idx] = (Y + (r - Y) * sat) * tone + offset + o.warm;
          out[idx + 1] = (Y + (v - Y) * sat) * tone + offset;
          out[idx + 2] = (Y + (bv - Y) * sat) * tone + offset - o.warm;
        }
        out[idx + 3] = alpha / samples;
      }
    if (o.sharp > 0 && o.mode !== "ink") {
      const base = out.slice(),
        stride = W * 4,
        amount = o.sharp / 200;
      for (let y = 1; y < H - 1; y++)
        for (let x = 1; x < W - 1; x++) {
          const i = 4 * (y * W + x);
          if (
            Math.min(base[i + 3], base[i - 1], base[i + 7], base[i + 3 - stride], base[i + 3 + stride]) < 250
          )
            continue;
          for (let k = i; k < i + 3; k++)
            out[k] =
              base[k] +
              amount * (4 * base[k] - base[k - 4] - base[k + 4] - base[k - stride] - base[k + stride]);
        }
    }
    return { width: W, height: H, data: out };
  }
  // Vote for a long, continuous edge near each side of the user's frame.
  // Every sample column contributes at most one vote to a candidate line.
  function snap(src, q) {
    const { data, width, height } = src;
    const bound = Math.round(clamp(Math.sqrt(area(q)) * 0.04, 4, 60));
    const samples = 72;
    function index(x, y) {
      return (clamp(Math.floor(y), 0, height - 1) * width + clamp(Math.floor(x), 0, width - 1)) * 4;
    }
    let hits = 0;
    const lines = q.map(([x, y], i) => {
      const [u, v] = q[(i + 1) % 4],
        len = Math.hypot(u - x, v - y),
        c = (u - x) / len,
        s = (v - y) / len;
      const gradient = new Float32Array(samples * (2 * bound + 1));
      const stride = 2 * bound + 1;
      for (let k = 0; k < samples; k++) {
        const t = (k + 0.5) / samples;
        for (let j = -bound; j <= bound; j++) {
          const a = x + (u - x) * t - s * j,
            b = y + (v - y) * t + c * j;
          const l = index(a + s * 0.95, b - c * 0.95),
            r = index(a - s * 0.95, b + c * 0.95);
          let diff = 0;
          for (let b = 0; b < 4; b++) diff = Math.max(diff, Math.abs(data[l + b] - data[r + b]));
          gradient[k * stride + j + bound] = clamp((diff - 12) / 80, 0, 1);
        }
      }
      let best = 0.32,
        d1 = 0,
        d2 = 0;
      // Search the two endpoint offsets in single-pixel steps.
      function vote(start, end) {
        if (Math.abs(start) > bound || Math.abs(end) > bound) return;
        let score = 0;
        for (let k = 0; k < samples; k++) {
          const j = Math.round(start + ((end - start) * (k + 0.5)) / samples);
          score += gradient[k * stride + j + bound];
        }
        score = score / samples - (0.055 * (Math.abs(start) + Math.abs(end))) / bound;
        if (score > best) {
          best = score;
          d1 = start;
          d2 = end;
        }
      }
      for (let a = -bound; a <= bound; a++) for (let b = -bound; b <= bound; b++) vote(a, b);
      if (best > 0.32) {
        hits++;
        // Average the peak for subpixel stability on antialiased edges.
        let n = 0,
          t0 = 0,
          t1 = 0,
          j0 = 0,
          j1 = 0;
        for (let k = 0; k < samples; k++) {
          const t = (k + 0.5) / samples,
            d = Math.round(d1 + (d2 - d1) * t);
          for (let j = Math.max(-bound, d - 1); j <= Math.min(bound, d + 1); j++) {
            const w = gradient[k * stride + j + bound];
            n += w;
            t0 += w * t;
            t1 += w * t * t;
            j0 += w * j;
            j1 += w * j * t;
          }
        }
        if (n * t1 - t0 * t0 > 1e-6) {
          const slope = (n * j1 - t0 * j0) / (n * t1 - t0 * t0);
          d1 = (j0 - t0 * slope) / n;
          d2 = d1 + slope;
        }
      }
      return [x - s * d1, y + c * d1, u - x - s * (d2 - d1), v - y + c * (d2 - d1)];
    });
    const corners = lines.map(([x, y, dx, dy], i) => {
      const [a, b, u, v] = lines[(i + 3) % 4];
      const t = ((a - x) * v - (b - y) * u) / (dx * v - dy * u);
      return [clamp(x + dx * t, 0, width), clamp(y + dy * t, 0, height)];
    });
    if (!hits || !valid(corners, width, height) || corners.some((p, i) => dist(p, q[i]) > 2 * bound + 1))
      return null;
    return { q: corners, hits, bound };
  }
  const defaults = {
    turn: 0,
    mirror: false,
    aspect: 0,
    edge: 0,
    trim: 0,
    mode: "color",
    auto: false,
    light: 0,
    contrast: 0,
    color: 0,
    warm: 0,
    sharp: 0,
    cutoff: 160,
  };
  function restore(json, w, h, multi) {
    const data = JSON.parse(json);
    if (
      data?.format !== "photozone-frames-1" ||
      !Array.isArray(data.frames) ||
      !data.frames.length ||
      data.frames.length > (multi ? 60 : 1)
    )
      throw Error("Choose a compatible frame plan.");
    return data.frames.map((v) => {
      if (
        !valid(v?.q, data.width, data.height) ||
        ![data.width, data.height].every((n) => Number.isInteger(n) && n >= 8 && n <= 16000)
      )
        throw Error("Invalid saved corners.");
      const q = scale(v.q, w / data.width, h / data.height).map(([x, y]) => [clamp(x, 0, w), clamp(y, 0, h)]);
      if (!valid(q, w, h)) throw Error("Frame too small for this image.");
      const values = { ...defaults, q };
      for (const [key, value] of Object.entries(defaults)) {
        if (typeof v[key] !== typeof value) throw Error("Invalid frame settings.");
        values[key] = v[key];
      }
      const bounds = {
        trim: [0, 20],
        turn: [0, 3],
        aspect: [0, 10],
        edge: [0, 16000],
        light: [-60, 60],
        contrast: [-100, 100],
        color: [-100, 100],
        warm: [-60, 60],
        sharp: [0, 100],
        cutoff: [0, 255],
      };
      for (const [k, [lo, hi]] of Object.entries(bounds))
        if (!Number.isFinite(v[k]) || v[k] < lo || v[k] > hi) throw Error("Invalid " + k);
      if (
        !Number.isInteger(v.turn) ||
        !["color", "mono", "ink"].includes(v.mode) ||
        (v.edge !== 0 && v.edge < 8) ||
        (v.aspect > 0 && v.aspect < 0.1)
      )
        throw Error("Invalid output settings.");
      layout(q, values);
      return values;
    });
  }
  // Retain horizontal extrema for every scanline of the connected component.
  function hull(points) {
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const chain = (list) => {
      const a = [];
      for (const p of list) {
        while (a.length > 1 && cross(a[a.length - 2], a[a.length - 1], p) <= 0) a.pop();
        a.push(p);
      }
      a.pop();
      return a;
    };
    return chain(points).concat(chain(points.reverse()));
  }
  function quad(outline, skew) {
    // Remove shallow bends first. For regular prints prefer an oriented rectangle.
    const p = outline.slice();
    while (p.length > 4) {
      let best = Infinity,
        index = -1;
      for (let i = 0; i < p.length; i++) {
        const cost = cross(p[(i + p.length - 1) % p.length], p[i], p[(i + 1) % p.length]);
        if (cost < best) {
          best = cost;
          index = i;
        }
      }
      p.splice(index, 1);
    }
    let q = p;
    if (!skew || area(p) < 0.86 * area(outline)) {
      let best = Infinity;
      for (let i = 0; i < outline.length; i++) {
        const [x, y] = outline[i],
          [x1, y1] = outline[(i + 1) % outline.length];
        const rad = Math.atan2(y1 - y, x1 - x),
          c = Math.cos(rad),
          s = Math.sin(rad);
        let l = Infinity,
          r = -Infinity,
          t = Infinity,
          b = -Infinity;
        for (const [px, py] of outline) {
          const u = c * px + s * py,
            v = c * py - s * px;
          l = Math.min(l, u);
          r = Math.max(r, u);
          t = Math.min(t, v);
          b = Math.max(b, v);
        }
        const size = (r - l) * (b - t);
        if (size < best) {
          best = size;
          q = rect(l, t, r - l, b - t).map(([u, v]) => [c * u - s * v, s * u + c * v]);
        }
      }
    }
    const i = q.reduce((k, v, i) => (v[0] + v[1] < q[k][0] + q[k][1] ? i : k), 0);
    return q.slice(i).concat(q.slice(0, i));
  }
  // Fit a line to each side, rejecting local gaps caused by pale corners.
  function refine(q, queue, count, width) {
    const lines = q.map(([x, y], i) => {
      const [u, v] = q[(i + 1) % 4],
        len = Math.hypot(u - x, v - y),
        c = (u - x) / len,
        s = (v - y) / len;
      const nearest = new Float32Array(Math.ceil(len)).fill(Infinity);
      for (let k = 0; k < count; k++) {
        const a = (queue[k] % width) + 0.5 - x,
          b = Math.floor(queue[k] / width) + 0.5 - y;
        const t = Math.floor(a * c + b * s);
        if (t >= 0 && t < len) nearest[t] = Math.min(nearest[t], b * c - a * s);
      }
      let m = 0,
        h = 0;
      for (const band of [Math.max(6, len * 0.09), 3, 1.3]) {
        let n = 0,
          sum = 0,
          ss = 0,
          out = 0,
          cross = 0;
        for (let t = 0; t < nearest.length; t++) {
          const a = t + 0.5,
            b = nearest[t];
          if (a < 0.06 * len || a > 0.94 * len || Math.abs(b - m * a - h) > band) continue;
          n++;
          sum += a;
          ss += a * a;
          out += b;
          cross += a * b;
        }
        if (n < Math.max(5, 0.28 * len)) break;
        m = (cross * n - sum * out) / (n * ss - sum * sum);
        h = (out - m * sum) / n;
      }
      return [x - s * h, y + c * h, c - s * m, s + c * m];
    });
    return lines.map(([x, y, dx, dy], i) => {
      const [a, b, u, v] = lines[(i + 3) % 4];
      const t = ((a - x) * v - (b - y) * u) / (dx * v - dy * u);
      const p = [x + dx * t, y + dy * t];
      return dist(p, q[i]) < dist(q[i], q[(i + 1) % 4]) * 0.18 ? p : q[i];
    });
  }
  function detect(src, { threshold = 12, min = 0.75, background = "auto", skew = true } = {}) {
    const { width: w, height: h, data } = src;
    const samples = [[], [], []];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (Math.min(x, y, w - 1 - x, h - 1 - y) > 1) continue;
        const i = (y * w + x) * 4;
        if (data[i + 3] < 100) continue;
        for (let k = 0; k < 3; k++) samples[k].push(data[i + k]);
      }
    const bg = samples.map((s, k) =>
      background === "auto"
        ? (s.sort((a, b) => a - b)[s.length >> 1] ?? 255)
        : parseInt(background.slice(k * 2 + 1, k * 2 + 3), 16),
    );
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const j = i * 4;
      mask[i] =
        data[j + 3] > 100 &&
        Math.max(Math.abs(data[j] - bg[0]), Math.abs(data[j + 1] - bg[1]), Math.abs(data[j + 2] - bg[2])) >
          threshold
          ? 1
          : 0;
    }
    const found = [],
      queue = new Int32Array(w * h),
      left = new Int32Array(h),
      right = new Int32Array(h);
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      let size = 1,
        top = h,
        bottom = 0;
      queue[0] = i;
      mask[i] = 0;
      for (let k = 0; k < size; k++) {
        const idx = queue[k],
          x = idx % w,
          y = Math.floor(idx / w);
        if (!right[y]) left[y] = x;
        else left[y] = Math.min(left[y], x);
        right[y] = Math.max(right[y], x + 1);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nb = idx + dy * w + dx;
            if (x + dx >= 0 && x + dx < w && mask[nb]) {
              mask[nb] = 0;
              queue[size++] = nb;
            }
          }
      }
      const keep = bottom - top >= 6 && size > (w * h * min) / 400;
      const points = [];
      for (let y = top; y <= bottom; y++) {
        if (keep) points.push([left[y] + 0.5, y + 0.5], [right[y] - 0.5, y + 0.5]);
        right[y] = 0;
      }
      if (!keep) continue;
      const outline = hull(points),
        a = area(outline);
      if (outline.length < 4 || a < (w * h * min) / 100 || size < 0.28 * a) continue;
      let q = quad(outline, skew);
      if (skew) q = refine(q, queue, size, w);
      const [cx, cy] = center(q);
      // Expand from the centers of edge pixels to their outer boundaries.
      q = q.map(([x, y]) => [
        clamp(x + 0.5 * Math.sign(x - cx), 0, w),
        clamp(y + 0.5 * Math.sign(y - cy), 0, h),
      ]);
      if (valid(q, w, h) && a > 0.68 * area(q)) found.push(q);
    }
    return { bg, quads: found.sort((a, b) => area(b) - area(a)).slice(0, 60) };
  }
  function readingOrder(list) {
    const ordered = [],
      pending = list.slice().sort((a, b) => center(a)[1] - center(b)[1]);
    while (pending.length) {
      const q = pending[0],
        limit = center(q)[1] + dist(q[0], q[3]) * 0.46;
      const row = [];
      while (pending.length && center(pending[0])[1] <= limit) row.push(pending.shift());
      ordered.push(...row.sort((a, b) => center(a)[0] - center(b)[0]));
    }
    return ordered;
  }
  return {
    snap,
    clamp,
    dist,
    area,
    center,
    scale,
    rect,
    valid,
    projection,
    inverse,
    at,
    rotate,
    grid,
    layout,
    warp,
    defaults,
    restore,
    detect,
    readingOrder,
  };
}
if (typeof module !== "undefined") module.exports = photoGeometry();
