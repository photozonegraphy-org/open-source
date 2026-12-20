"use strict";
function dustEngine() {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(x, b));
  const luminance = (a, i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];
  const methods = ["heal", "smooth", "lift", "clone"];
  const defaults = { method: "lift", strength: 100, feather: 35 };
  const unit = (a) => (a.BYTES_PER_ELEMENT === 2 ? 65535 : 255);
  const directions = Array.from({ length: 24 }, (_, i) => [
    Math.cos((i * Math.PI) / 12),
    Math.sin((i * Math.PI) / 12),
  ]);
  const distance = (p, q, w, h) => Math.hypot((p.x - q.x) * w, (p.y - q.y) * h);
  function integral({ w, h, src }) {
    const stride = w + 1,
      table = new Float64Array(stride * (h + 1)),
      scale = 255 / unit(src);
    for (let y = 0, i = 0; y < h; y++) {
      let sum = 0;
      for (let x = 1; x <= w; x++, i += 4) {
        sum += src[i + 3] ? scale * luminance(src, i) : 255;
        table[(y + 1) * stride + x] = table[y * stride + x] + sum;
      }
    }
    return function mean(x, y, r) {
      const a = Math.max(0, x - r),
        b = Math.min(w, x + r + 1),
        c = Math.max(0, y - r),
        d = Math.min(h, y + r + 1);
      return (
        (table[d * stride + b] - table[c * stride + b] - table[d * stride + a] + table[c * stride + a]) /
        ((b - a) * (d - c))
      );
    };
  }
  // Compare the dark core with the surrounding annulus on several scales.
  // Opposing samples cancel a linear illumination ramp. Irregular neighborhoods
  // lose weight so that texture and long edges rarely pass as circular marks.
  function detect(frame, maxRadius = 58) {
    const { src, w, h } = frame,
      short = Math.min(w, h),
      mean = integral(frame),
      results = [];
    for (const r of [3, 5, 8, 12, 18, 27, 40, 58]) {
      if (r > maxRadius || r > 0.075 * short) break;
      const a = Math.max(1, Math.round(0.28 * r)),
        stride = Math.max(1, Math.floor(r * 0.27)),
        margin = Math.ceil(1.35 * r);
      const delta = (x, y) => mean(x, y, r) - mean(x, y, a);
      const bins = [];
      for (let y = margin; y < h - margin; y += stride)
        for (let x = margin; x < w - margin; x += stride) {
          let d = delta(x, y);
          if (d < 1.55 || !src[4 * (y * w + x) + 3]) continue;
          if (
            d <= delta(x - stride, y) ||
            d < delta(x + stride, y) ||
            d <= delta(x, y - stride) ||
            d < delta(x, y + stride)
          )
            continue;
          let u = x,
            v = y;
          for (let step = stride >> 1; step > 0; step >>= 1) {
            const X = u,
              Y = v;
            for (let i = -step; i <= step; i += step)
              for (let j = -step; j <= step; j += step) {
                const score = delta(X + i, Y + j);
                if (score > d) {
                  u = X + i;
                  v = Y + j;
                  d = score;
                }
              }
          }
          const center = mean(u, v, a);
          if (center < 19) continue;
          let sum = 0,
            square = 0,
            inner = 0,
            rough = 0,
            opp = 0;
          const small = Math.max(0, Math.round(0.12 * r));
          for (let k = 0; k < 12; k++) {
            const [dx, dy] = directions[k];
            const X = Math.round(dx * r),
              Y = Math.round(dy * r);
            const pa = mean(u + X, v + Y, small),
              pb = mean(u - X, v - Y, small),
              p = (pa + pb) / 2;
            const xx = Math.round(0.52 * r * dx),
              yy = Math.round(0.52 * r * dy);
            const q = (mean(u + xx, v + yy, small) + mean(u - xx, v - yy, small)) / 2;
            sum += p;
            square += p * p;
            inner += q;
            if (p - center > d * 0.48) opp++;
            rough += Math.abs(pa - pb);
          }
          const bg = sum / 12,
            contrast = bg - center;
          if (opp < 10 || contrast < 2.25 || bg < 32 || contrast > bg * 0.72) continue;
          const sd = Math.sqrt(Math.max(0, square / 12 - bg * bg)),
            texture = rough / 12;
          const ratio = (inner / 12 - center) / contrast;
          if (ratio < 0.08 || ratio > 1.18 || sd > 0.6 * contrast + 1.5 || texture > contrast * 1.75 + 3)
            continue;
          const strength = contrast / (bg + 12);
          const quality = 1 / (1 + (sd * 2.8 + texture * 0.58) / (contrast + 1));
          const likeness = Math.exp(-3.4 * (ratio - 0.64) ** 2);
          // Check unsmoothed samples too. A sharp speck or granular surface can
          // look deceptively round once the neighborhoods have been averaged.
          let roughness = 0;
          for (const [dx, dy] of directions) {
            const X = u + Math.round(0.8 * r * dx),
              Y = v + Math.round(0.8 * r * dy);
            const local = mean(X, Y, 1);
            roughness += Math.abs(mean(X, Y, 0) - local);
          }
          const weight =
            1 /
            (1 +
              Math.max(0, roughness / 24 - 1.25 - contrast / (r * r)) * 0.32 +
              Math.max(0, strength - 0.3) * 3);
          const base =
            weight * quality * likeness * clamp(Math.sqrt(strength) * 2.55 + 0.2) * clamp((contrast + 1) / 8);
          if (base < 0.075) continue;
          // Fit an illumination plane through the surroundings. Test whether
          // the shadow stays circular after allowing for a sloping background.
          let slopeX = 0,
            slopeY = 0,
            residual = 0;
          const rad = Math.max(1, Math.round(r * 0.15));
          for (const [dx, dy] of directions) {
            const v0 = mean(u + Math.round(dx * r), v + Math.round(dy * r), rad);
            slopeX += (dx * v0) / 12;
            slopeY += (dy * v0) / 12;
          }
          for (const factor of [0.52, 1, 1.24]) {
            const expected = factor === 0.52 ? inner / 12 : bg;
            for (let j = 0; j < 24; j += 2) {
              const [dx, dy] = directions[j];
              const value = mean(u + Math.round(dx * r * factor), v + Math.round(dy * r * factor), rad);
              residual += (value - expected - factor * (slopeX * dx + slopeY * dy)) ** 2;
            }
          }
          const symmetry = 1 / (1 + (2.5 * Math.sqrt(residual / 36)) / (contrast + 1));
          const score =
            100 *
            (0.46 * base +
              0.54 *
                symmetry *
                weight *
                likeness *
                clamp(Math.sqrt(strength) * 3.3 + 0.28) *
                clamp((contrast + 1) / 7));
          if (score < 10) continue;
          if (bins.length > 4000) {
            bins.sort((a, b) => b.score - a.score);
            bins.length = 160;
          }
          bins.push({
            x: (u + 0.5) / w,
            y: (v + 0.5) / h,
            r: Math.min(0.1, (1.32 * r) / short),
            score,
            contrast: strength,
          });
        }
      bins.sort((a, b) => b.score - a.score);
      results.push(...bins.slice(0, 160));
    }
    const accepted = [];
    for (const p of results.sort((a, b) => b.score - a.score)) {
      if (!accepted.some((q) => distance(p, q, w, h) < 0.96 * short * Math.max(q.r, p.r))) accepted.push(p);
      if (accepted.length >= 140) break;
    }
    return accepted;
  }
  // Search the original in overlapping tiles so a small mark on a high
  // resolution file does not have to survive the fit-to-screen reduction.
  function detail(frame, existing = [], progress = () => {}) {
    const { src, w, h } = frame,
      step = 640,
      pad = 48,
      marks = existing.slice();
    const total = Math.ceil(w / step) * Math.ceil(h / step);
    let count = 0;
    for (let y = 0; y < h; y += step)
      for (let x = 0; x < w; x += step) {
        const u = Math.max(x - pad, 0),
          v = Math.max(y - pad, 0);
        const width = Math.min(x + step + pad, w) - u,
          height = Math.min(y + step + pad, h) - v;
        const patch = new src.constructor(width * height * 4);
        for (let j = 0; j < height; j++) {
          const start = 4 * ((v + j) * w + u);
          patch.set(src.subarray(start, start + 4 * width), 4 * j * width);
        }
        for (const p of detect({ w: width, h: height, src: patch }, 27)) {
          const X = u + p.x * width,
            Y = v + p.y * height;
          if (X < x || X >= x + step || Y < y || Y >= y + step) continue;
          marks.push({ ...p, x: X / w, y: Y / h, r: (p.r * Math.min(width, height)) / Math.min(w, h) });
        }
        progress(++count / total);
      }
    const filtered = [];
    for (const p of marks.sort((a, b) => b.score - a.score)) {
      if (!filtered.some((q) => distance(p, q, w, h) < 0.96 * Math.min(w, h) * Math.max(q.r, p.r)))
        filtered.push(p);
      if (filtered.length >= 140) break;
    }
    return filtered;
  }
  function repeated(groups, w, h) {
    const short = Math.min(w, h),
      clusters = [];
    groups.forEach((list, i) => {
      for (const p of list) {
        const found = clusters.find(
          (q) =>
            q.last !== i &&
            distance(p, q, w, h) <= Math.max(1.8, 0.42 * Math.max(p.r, q.r) * short) &&
            Math.max(p.r, q.r) < Math.min(p.r, q.r) * 2.8,
        );
        if (found) {
          const t = 1 / (found.hits + 1);
          for (const k of ["x", "y", "r", "score", "contrast"]) found[k] += t * (p[k] - found[k]);
          found.hits++;
          found.last = i;
        } else clusters.push({ ...p, hits: 1, last: i });
      }
    });
    return clusters
      .filter((p) => p.hits >= 2)
      .map((p) => ({ ...p, score: Math.min(100, p.score + 10 * (p.hits - 1)) }))
      .sort((a, b) => b.hits - a.hits || b.score - a.score)
      .slice(0, 140);
  }
  function visualize(frame, gain = 5) {
    const { src, w, h } = frame,
      mean = integral(frame),
      out = new Uint8ClampedArray(src.length),
      r = Math.max(4, Math.round(Math.min(w, h) / 45));
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i += 4) {
        const d = mean(x, y, r) - mean(x, y, 1);
        out[i] = out[i + 1] = out[i + 2] = clamp(50 + d * gain, 0, 255);
        out[i + 3] = src[i + 3] ? 255 : 0;
      }
    return out;
  }
  function profile(data, w, h) {
    if (
      data?.type !== "photozone.dust.1" ||
      data.width !== w ||
      data.height !== h ||
      !Array.isArray(data.repairs) ||
      data.repairs.length > 160
    )
      throw Error("Choose a dust map made for the same image dimensions.");
    const fraction = (v) => Number.isFinite(v) && v >= 0 && v <= 1;
    return data.repairs.map(({ x, y, r, strength, feather, method, donor }) => {
      if (
        !fraction(x) ||
        !fraction(y) ||
        !Number.isFinite(r) ||
        r <= 0 ||
        r > 0.12 ||
        !methods.includes(method) ||
        !Number.isFinite(strength) ||
        strength < 0 ||
        strength > 100 ||
        !Number.isFinite(feather) ||
        feather < 0 ||
        feather > 100 ||
        (donor != null && (!fraction(donor.x) || !fraction(donor.y)))
      )
        throw Error("Invalid repair in dust map.");
      return {
        x,
        y,
        r,
        strength,
        feather,
        method,
        donor: donor ? { x: donor.x, y: donor.y } : null,
        scope: -1,
      };
    });
  }
  function prepare(frame, spot, spots) {
    const { src, w, h } = frame,
      cx = spot.x * w - 0.5,
      cy = spot.y * h - 0.5,
      r = Math.max(1, spot.r * Math.min(w, h)),
      max = unit(src);
    const at = (x, y) => 4 * (clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1));
    const method = spot.method;
    const ring = (x, y) => directions.map(([u, v]) => at(x + u * r * 1.07, y + v * r * 1.07));
    const rim = ring(cx, cy);
    const offsets = [0, 0, 0];
    let dx = 0,
      dy = 0;
    if (method === "heal" || method === "clone") {
      // Rank clean patches by their color and boundary match around the repair.
      let best = Infinity;
      const consider = (a, b, manual = false) => {
        const x = cx + a,
          y = cy + b;
        if (!manual && (x < r || y < r || x + r >= w || y + r >= h)) return;
        const other = ring(x, y),
          diff = [0, 0, 0];
        for (let j = 0; j < rim.length; j++) {
          if (!manual && !src[other[j] + 3]) return;
          for (let c = 0; c < 3; c++) diff[c] += src[rim[j] + c] - src[other[j] + c];
        }
        for (let c = 0; c < 3; c++) diff[c] /= rim.length;
        let error = 0;
        for (let j = 0; j < rim.length; j++)
          for (let c = 0; c < 3; c++) {
            const delta = src[rim[j] + c] - src[other[j] + c];
            error += (delta - diff[c]) ** 2 + 0.2 * delta * delta;
          }
        error = error / (rim.length * max * max) + (0.000025 * Math.hypot(a, b)) / r;
        if (!manual)
          for (const p of spots) {
            if (p !== spot && Math.hypot(x + 0.5 - p.x * w, y + 0.5 - p.y * h) < r + p.r * Math.min(w, h))
              error += 50;
          }
        if (error < best) {
          best = error;
          dx = a;
          dy = b;
          for (let c = 0; c < 3; c++) offsets[c] = method === "heal" ? diff[c] : 0;
        }
      };
      if (spot.donor)
        consider(Math.round(spot.donor.x * w - 0.5 - cx), Math.round(spot.donor.y * h - 0.5 - cy), true);
      else
        for (const d of [2.35, 3.35, 4.7])
          for (const [u, v] of directions) consider(Math.round(d * u * r), Math.round(d * v * r));
      if (!Number.isFinite(best)) consider(Math.round((cx < w / 2 ? 1 : -1) * 2.4 * r), 0, true);
    }
    // Estimate attenuation in concentric rings rather than replacing texture.
    const lift = new Float32Array(17);
    let sky = 0,
      slopeX = 0,
      slopeY = 0;
    if (method === "lift") {
      const target = rim.reduce((sum, i) => sum + luminance(src, i), 0) / rim.length;
      sky = target;
      // Estimate the local slope so an asymmetric stain cannot brighten
      // intact highlights on one side of a repair.
      for (let k = 0; k < directions.length; k++) {
        const deviation = luminance(src, rim[k]) - target;
        slopeX += (deviation * directions[k][0]) / (12 * r * 1.07);
        slopeY += (deviation * directions[k][1]) / (12 * r * 1.07);
      }
      for (let k = 0; k < 16; k++) {
        let v = 0;
        for (const [a, b] of directions)
          v += luminance(src, at(cx + (r * a * k) / 16, cy + (r * b * k) / 16));
        lift[k] = clamp(target / Math.max(v / 24, max * 0.035) - 1, 0, 1.4);
      }
      for (let k = 1; k < 16; k++) lift[k] = 0.2 * lift[k - 1] + 0.6 * lift[k] + 0.2 * lift[k + 1];
    }
    return {
      cx,
      cy,
      r,
      dx,
      dy,
      offsets,
      lift,
      sky,
      slopeX,
      slopeY,
      at,
      donor: { x: (cx + dx + 0.5) / w, y: (cy + dy + 0.5) / h },
    };
  }
  function render(
    frame,
    spots,
    {
      wide = false,
      width = frame.w,
      height = frame.h,
      region = [0, 0, frame.w, frame.h],
      view = "result",
      progress,
    } = {},
  ) {
    const { src, w, h } = frame,
      max = unit(src),
      outputMax = wide ? 65535 : 255,
      scale = outputMax / max;
    const out = wide ? new Uint16Array(width * height * 4) : new Uint8ClampedArray(width * height * 4);
    const [left, top, rw, rh] = region,
      sx = rw / width,
      sy = rh / height;
    const donors = [],
      mask = view === "mask",
      changes = view === "changes";
    const index = (x, y) =>
      4 *
      (clamp(Math.floor(top + (y + 0.5) * sy), 0, h - 1) * w +
        clamp(Math.floor(left + (x + 0.5) * sx), 0, w - 1));
    if (
      !mask &&
      sx === 1 &&
      sy === 1 &&
      left === 0 &&
      top === 0 &&
      width === w &&
      height === h &&
      scale === 1
    )
      out.set(src);
    else
      for (let y = 0, j = 0; y < height; y++)
        for (let x = 0; x < width; x++, j += 4) {
          const p = index(x, y);
          if (!mask) for (let c = 0; c < 3; c++) out[j + c] = Math.round(src[p + c] * scale);
          out[j + 3] = mask ? outputMax : Math.round(src[p + 3] * scale);
        }
    for (const [id, spot] of spots.entries()) {
      const { cx, cy, r, dx, dy, offsets, lift, sky, slopeX, slopeY, at, donor } = prepare(
        frame,
        spot,
        spots,
      );
      donors.push(donor);
      const startX = Math.max(0, Math.floor((cx - r - left - 1) / sx)),
        endX = Math.min(width, Math.ceil((cx + r - left + 2) / sx));
      const startY = Math.max(0, Math.floor((cy - r - top - 1) / sy)),
        endY = Math.min(height, Math.ceil((cy + r - top + 2) / sy));
      const feather = spot.feather / 100,
        opacity = spot.strength / 100;
      for (let y = startY; y < endY; y++)
        for (let x = startX; x < endX; x++) {
          const p = index(x, y),
            j = (y * width + x) * 4;
          if (!src[p + 3]) continue;
          const u = (p / 4) % w,
            v = Math.floor(p / 4 / w),
            a = u - cx,
            b = v - cy,
            q = (a * a + b * b) / (r * r);
          if (q >= 1) continue;
          const distance = Math.sqrt(q);
          const t = feather ? clamp((1 - distance) / feather) : 1,
            amount = t * t * (3 - 2 * t) * opacity;
          if (mask) {
            const value = Math.max(out[j], Math.round(amount * outputMax));
            out[j] = out[j + 1] = out[j + 2] = value;
            continue;
          }
          const patch = at(u + dx, v + dy);
          let gain = 1;
          if (spot.method === "lift") {
            const k = Math.floor(distance * 16),
              base = lift[k] + (lift[k + 1] - lift[k]) * (distance * 16 - k);
            const light = luminance(src, p),
              target = sky + slopeX * a + slopeY * b;
            gain += Math.min(
              base,
              Math.max(0, (target + max * 0.005 - light) / Math.max(light, max * 0.035)),
            );
          }
          let aa, bb, cc, dd, fx, fy;
          if (spot.method === "smooth") {
            const halfX = Math.sqrt((r + 1) ** 2 - b * b),
              halfY = Math.sqrt((r + 1) ** 2 - a * a);
            aa = at(cx - halfX, v);
            bb = at(cx + halfX, v);
            cc = at(u, cy - halfY);
            dd = at(u, cy + halfY);
            fx = 0.5 + (0.5 * a) / halfX;
            fy = 0.5 + (0.5 * b) / halfY;
          }
          for (let c = 0; c < 3; c++) {
            const value = src[p + c];
            let next;
            if (spot.method === "smooth")
              next =
                0.5 * (src[aa + c] * (1 - fx) + src[bb + c] * fx + src[cc + c] * (1 - fy) + src[dd + c] * fy);
            else if (spot.method === "lift") next = value * gain;
            else next = src[patch + 3] ? src[patch + c] + offsets[c] : value;
            const previous = out[j + c];
            const v2 = previous + amount * (clamp(next, 0, max) * scale - previous);
            out[j + c] = Math.round(v2);
          }
        }
      if (progress) progress((id + 1) / spots.length);
    }
    if (changes)
      for (let y = 0, j = 0; y < height; y++)
        for (let x = 0; x < width; x++, j += 4) {
          const p = index(x, y);
          for (let c = 0; c < 3; c++)
            out[j + c] = Math.min(outputMax, Math.abs(out[j + c] - Math.round(src[p + c] * scale)) * 5);
        }
    return { src: out, w: width, h: height, donors };
  }
  const marks = [
    [0.125, 0.14, 16, 0.36],
    [0.266, 0.235, 10, 0.29],
    [0.69, 0.095, 14, 0.38],
    [0.894, 0.118, 18, 0.32],
    [0.183, 0.075, 8, 0.23],
    [0.775, 0.282, 11, 0.32],
  ];
  function simulate(frame, dots = marks) {
    const { w, h } = frame,
      src = frame.src.slice();
    for (const [x, y, r, loss] of dots) {
      const sigma = r / 2;
      for (let j = Math.max(0, Math.floor(h * y - 2 * r)); j < Math.min(h, h * y + 2 * r); j++)
        for (let i = Math.max(0, Math.floor(w * x - 2 * r)); i < Math.min(w, w * x + 2 * r); i++) {
          const a =
            1 - loss * Math.exp(-((i + 0.5 - w * x) ** 2 + (j + 0.5 - h * y) ** 2) / (2 * sigma * sigma));
          for (let c = 0; c < 3; c++) src[4 * (j * w + i) + c] = Math.round(src[4 * (j * w + i) + c] * a);
        }
    }
    return { src, w, h, format: "Simulated dust" };
  }
  return {
    defaults,
    methods,
    clamp,
    distance,
    profile,
    simulate,
    marks,
    detect,
    detail,
    repeated,
    visualize,
    render,
  };
}
if (typeof module !== "undefined") module.exports = dustEngine();
