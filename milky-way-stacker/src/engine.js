"use strict";
// Interleaved RGB16 in working coordinates. Maps below go from reference to input.
function milkyEngine() {
  const max = 65535,
    clamp = (v, hi = max) => Math.min(hi, Math.max(0, v)),
    identity = [1, 0, 0, 0, 1, 0];
  function median(a, n = a.length) {
    // Insertion sort pays off on the small sample arrays reused by each pixel.
    for (let i = 1; i < n; i++) {
      let v = a[i],
        j = i;
      while (j && a[j - 1] > v) {
        a[j] = a[j - 1];
        j--;
      }
      a[j] = v;
    }
    return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : 0;
  }
  function find(data, w, h, mask, threshold = 5) {
    const l = new Float32Array(w * h),
      samples = [];
    for (let i = 0; i < l.length; i++)
      l[i] = 0.27 * data[3 * i] + 0.56 * data[3 * i + 1] + 0.17 * data[3 * i + 2];
    for (let i = w + 1; i < l.length; i += Math.max(1, Math.floor((w * h) / 18000)))
      if (!mask || mask[i] > 190) samples.push(Math.abs(l[i] - l[i - w - 1]));
    samples.sort((a, b) => a - b);
    const noise = Math.max(4, samples[samples.length >> 1] || 0),
      min = threshold * noise;
    const cells = new Map(),
      ring = [-3 * w - 3, -3 * w, -3 * w + 3, -3, 3, 3 * w - 3, 3 * w, 3 * w + 3],
      r = new Float32Array(8);
    for (let y = 4; y < h - 4; y++)
      for (let x = 4; x < w - 4; x++) {
        const i = y * w + x,
          p = l[i];
        if (
          (mask && mask[i] < 200) ||
          p <= l[i - 1] ||
          p <= l[i - w] ||
          p < l[i + 1] ||
          p < l[i + w] ||
          p < l[i - w - 1] ||
          p < l[i - w + 1] ||
          p < l[i + w - 1] ||
          p < l[i + w + 1]
        )
          continue;
        for (let k = 0; k < 8; k++) r[k] = l[i + ring[k]];
        const bg = median(r),
          amp = p - bg;
        if (amp < min || r[6] - r[1] > amp * 0.77) continue;
        let sum = 0,
          sx = 0,
          sy = 0,
          xx = 0,
          yy = 0,
          xy = 0,
          near = 0;
        for (let v = -2; v <= 2; v++)
          for (let u = -2; u <= 2; u++) {
            const m = Math.max(0, l[i + v * w + u] - bg - amp * 0.07);
            if ((u || v) && m > amp * 0.07 && Math.abs(u) + Math.abs(v) <= 2) near++;
            sum += m;
            sx += m * u;
            sy += m * v;
            xx += u * u * m;
            yy += v * v * m;
            xy += u * v * m;
          }
        // A bright skyline, leaves and masonry usually have texture beyond
        // the point spread function. Penalize peaks in these regions.
        let texture = 0;
        for (let dy = -4; dy <= 4; dy += 2)
          for (let dx = -4; dx <= 4; dx += 2)
            if (Math.max(Math.abs(dx), Math.abs(dy)) === 4) texture += Math.abs(l[i + dy * w + dx] - bg);
        if (texture > amp * 4 + noise * 15) continue;
        if (near < 2 || sum < 1.22 * amp || sum > 14 * amp) continue;
        sx /= sum;
        sy /= sum;
        xx = xx / sum - sx * sx;
        yy = yy / sum - sy * sy;
        xy = xy / sum - sx * sy;
        if (Math.hypot(sx, sy) > 1.15 || Math.hypot(xx - yy, 2 * xy) > 0.8 * (xx + yy)) continue;
        const star = {
          x: x + sx,
          y: y + sy,
          p: Math.sqrt(amp * sum) / (1 + texture / (amp + 1)),
          width: 2.355 * Math.sqrt((xx + yy) / 2),
        };
        const key = Math.floor((x * 12) / w) + 12 * Math.floor((y * 12) / h);
        let a = cells.get(key);
        if (!a) cells.set(key, (a = []));
        if (a.length === 6 && a[5].p > star.p) continue;
        a.push(star);
        a.sort((a, b) => b.p - a.p);
        if (a.length > 6) a.pop();
      }
    const stars = [];
    for (let j = 0; j < 6; j++)
      for (const cell of cells.values()) {
        const s = cell[j];
        if (s && stars.every((t) => (s.x - t.x) ** 2 + (s.y - t.y) ** 2 > 20)) stars.push(s);
      }
    return stars.sort((a, b) => b.p - a.p).slice(0, 160);
  }
  // Weighted least squares via pivoted elimination on small normal systems.
  function solve(rows, y, weights) {
    const n = rows[0].length;
    const m = Array.from({ length: n }, () => new Float64Array(n + 1));
    for (let k = 0; k < rows.length; k++)
      for (let i = 0; i < n; i++) {
        const z = rows[k][i] * (weights ? weights[k] : 1);
        for (let j = 0; j < n; j++) m[i][j] += z * rows[k][j];
        m[i][n] += z * y[k];
      }
    for (let j = 0; j < n; j++) {
      let p = j;
      for (let i = j + 1; i < n; i++) if (Math.abs(m[i][j]) > Math.abs(m[p][j])) p = i;
      if (Math.abs(m[p][j]) < 1e-9) return null;
      [m[j], m[p]] = [m[p], m[j]];
      const d = m[j][j];
      for (let k = j; k <= n; k++) m[j][k] /= d;
      for (let i = 0; i < n; i++)
        if (i !== j) {
          const f = m[i][j];
          for (let k = j; k <= n; k++) m[i][k] -= m[j][k] * f;
        }
    }
    return m.map((a) => a[n]);
  }
  function fit(pairs, affine) {
    if (affine) {
      const r = pairs.map(([a]) => [a.x, a.y, 1]),
        x = solve(
          r,
          pairs.map((p) => p[1].x),
        ),
        y = solve(
          r,
          pairs.map((p) => p[1].y),
        );
      if (x && y) return x.concat(y);
    }
    let x = 0,
      y = 0,
      u = 0,
      v = 0,
      n = pairs.length;
    for (const [a, b] of pairs) {
      x += a.x / n;
      y += a.y / n;
      u += b.x / n;
      v += b.y / n;
    }
    let c = 0,
      s = 0,
      d = 0;
    for (const [a, b] of pairs) {
      const X = a.x - x,
        Y = a.y - y;
      c += X * (b.x - u) + Y * (b.y - v);
      s += X * (b.y - v) - Y * (b.x - u);
      d += X * X + Y * Y;
    }
    c /= d;
    s /= d;
    return [c, -s, u - c * x + s * y, s, c, v - s * x - c * y];
  }
  function align(A, B, w, h, opt = {}) {
    const need = Math.max(6, opt.minStars || 6),
      fail = (reason) => ({ reason, n: 0 });
    if (Math.min(A.length, B.length) < need) return fail("Too few stars");
    const side = Math.hypot(w, h),
      tol = Math.min(4, Math.max(1.7, side * 0.0014)),
      cell = tol * 2,
      grid = new Map(),
      key = (x, y) => Math.floor(x / cell) + 65536 * Math.floor(y / cell);
    for (const b of B) {
      const k = key(b.x, b.y);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(b);
    }
    function match(t, r, limit = A.length) {
      const pairs = [],
        used = new Set();
      for (let i = 0; i < limit; i++) {
        const a = A[i],
          x = t[0] * a.x + t[1] * a.y + t[2],
          y = t[3] * a.x + t[4] * a.y + t[5],
          k = key(x, y);
        let best,
          d = r * r;
        for (let j = -1; j <= 1; j++)
          for (let z = -1; z <= 1; z++) {
            const list = grid.get(k + j * 65536 + z);
            if (list)
              for (const b of list) {
                const e = (b.x - x) ** 2 + (b.y - y) ** 2;
                if (e < d && !used.has(b)) {
                  best = b;
                  d = e;
                }
              }
          }
        if (best) {
          used.add(best);
          pairs.push([a, best, d]);
        }
      }
      return pairs;
    }
    let winner = [],
      score = 0;
    function consider(t) {
      const limit = Math.min(A.length, 48),
        pairs = match(t, tol * 1.5, limit);
      if (pairs.length < 4) return;
      let q = 0;
      for (const p of pairs) q += 1 - (0.5 * p[2]) / (tol * 1.5) ** 2;
      if (q > score) {
        winner = pairs;
        score = q;
      }
    }
    // Vote for transformations from bright star pairs of similar length, then
    // verify the strongest hypotheses against independent, fainter detections.
    const votes = new Map(),
      bins = new Map(),
      step = Math.max(1, side * 0.003);
    function baselines(list, cb) {
      for (let i = 0; i < Math.min(40, list.length); i++)
        for (let j = i + 1; j < Math.min(40, list.length); j++) {
          let a = list[i],
            b = list[j];
          if (a.x > b.x) [a, b] = [b, a];
          const x = b.x - a.x,
            y = b.y - a.y,
            d = Math.hypot(x, y);
          if (d > side * 0.085) cb(a, b, x, y, d);
        }
    }
    baselines(B, (a, b, x, y, d) => {
      const k = Math.floor(d / step);
      if (!bins.has(k)) bins.set(k, []);
      bins.get(k).push({ a, b, x, y, d });
    });
    baselines(A, (a, b, x, y, d) => {
      const delta = tol * 1.6 + d * 0.018;
      for (let k = Math.floor((d - delta) / step); k <= Math.floor((d + delta) / step); k++)
        for (const z of bins.get(k) || []) {
          if (Math.abs(z.d - d) > delta) continue;
          let c = (z.x * x + z.y * y) / (d * d),
            s = (z.y * x - z.x * y) / (d * d),
            p = z.a;
          if (c < 0) {
            s = -s;
            c = -c;
            p = z.b;
          }
          if (Math.abs(s) > 0.4) continue;
          const u = p.x - c * a.x + s * a.y,
            v = p.y - s * a.x - c * a.y;
          if (Math.hypot(u, v) > side * 0.52) continue;
          const id = [
            Math.round(u / (tol * 3)),
            Math.round(v / (tol * 3)),
            Math.round((s * side) / (tol * 5)),
          ].join(",");
          const hit = votes.get(id);
          if (hit) hit.n++;
          else votes.set(id, { n: 1, t: [c, -s, u, s, c, v] });
        }
    });
    consider(identity);
    for (const v of [...votes.values()].sort((a, b) => b.n - a.n).slice(0, 140)) {
      consider(v.t);
      if (score > 40) break;
    }
    if (winner.length < 4) return fail("No consistent star pattern");
    let t;
    for (let k = 0; k < 5; k++) {
      const affine = opt.affine && k >= 2 && winner.length >= 12;
      t = fit(winner, affine);
      winner = match(t, k < 2 ? tol * 1.45 : tol);
      if (winner.length < 4) return fail("Unstable star fit");
    }
    const n = winner.length,
      rms = Math.sqrt(winner.reduce((s, p) => s + p[2], 0) / n);
    if (
      n < Math.max(need, Math.ceil(Math.min(A.length, B.length) * 0.125)) ||
      rms > tol * (n < 13 ? 0.49 : 0.7)
    )
      return fail("Weak match · " + n + " pairs");
    if (Math.abs(t[0] * t[4] - t[1] * t[3] - 1) > 0.07 || Math.hypot(t[0] - t[4], t[1] + t[3]) > 0.06)
      return fail("Inconsistent scale");
    const [a, b, c, d, e, f] = t;
    return {
      t,
      n,
      rms,
      dx: ((a - 1) * w) / 2 + (b * h) / 2 + c,
      dy: (d * w) / 2 + ((e - 1) * h) / 2 + f,
      angle: (Math.atan2(d, a) * 180) / Math.PI,
      matched: winner.map((p) => p[0]),
    };
  }

  function calibrate(data, dark, bias, flat) {
    // Darks include the offset. Flats get only a bias correction here.
    const offset = dark || bias;
    for (let i = 0; i < data.length; i++) {
      const v = data[i] - (offset ? offset[i] : 0);
      data[i] = clamp(Math.round(flat ? v * flat[i] : v));
    }
    return data;
  }
  function normalizeFlat(flat, bias) {
    const mean = [0, 0, 0],
      n = flat.length / 3;
    for (let i = 0; i < flat.length; i++) {
      flat[i] = Math.max(0, flat[i] - (bias ? bias[i] : 0));
      mean[i % 3] += flat[i] / n;
    }
    if (mean.some((x) => x < 10)) throw Error("Flat is too dark after bias correction.");
    let bad = 0;
    for (let i = 0; i < flat.length; i++) {
      if (flat[i] < mean[i % 3] * 0.08) {
        bad++;
        flat[i] = 1;
      } else flat[i] = mean[i % 3] / flat[i];
    }
    if (bad > flat.length * 0.05) throw Error("Too many unusable flat pixels. Check the exposure.");
    return flat;
  }
  function background(data, mask) {
    const samples = [[], [], []];
    for (let i = 0; i < mask.length; i += Math.max(1, Math.floor(mask.length / 15000)))
      if (mask[i] > 220) for (let c = 0; c < 3; c++) samples[c].push(data[i * 3 + c]);
    return samples.map((s) => s.sort((a, b) => a - b)[s.length >> 1] || 0);
  }
  // Median diagonal difference divided by sqrt(2) * Phi^-1(0.75).
  // One common lower bound prevents low small-sample MADs clipping real noise.
  function noiseFloor(data, w, mask) {
    const d = [];
    for (let i = w + 1; i < mask.length; i += Math.max(1, Math.floor(mask.length / 14000))) {
      if (mask[i] < 240 || !(i % w)) continue;
      const j = i * 3 + 1;
      d.push(Math.abs(data[j] - data[j - 3 * w - 3]));
    }
    return d.sort((a, b) => a - b)[d.length >> 1] / 0.954 || 0;
  }
  // The browser can yield between strips to abandon obsolete edits. Keep the
  // synchronous entry point for other callers and the numerical tests.
  function stack(frames, w, h, mask, opt = {}, progress = () => {}) {
    const rows = stackRows(frames, w, h, mask, opt);
    for (;;) {
      const step = rows.next();
      if (step.done) return step.value;
      progress(step.value);
    }
  }
  function* stackRows(frames, w, h, mask, opt = {}, step = 1) {
    const n = frames.length,
      m = Math.ceil(w / step) * Math.ceil(h / step),
      out = new Uint16Array(3 * m),
      rejected = new Uint8Array(m),
      coverage = new Uint8Array(m);
    const vals = [new Float64Array(n), new Float64Array(n), new Float64Array(n)],
      tmp = new Float64Array(n),
      bad = new Uint8Array(n);
    const ref = frames[0].data,
      sigma = opt.sigma ?? 3.2,
      method = opt.method || "clip",
      bias = opt.balance ? background(ref, mask) : null;
    const floor = Math.max(opt.floor ?? 350, noiseFloor(ref, w, mask));
    const shifts = frames.map((f) =>
      bias ? background(f.data, mask).map((v, i) => bias[i] - v) : [0, 0, 0],
    );
    let totalRejected = 0,
      partial = 0;
    // Interactive drafts sample the same source coordinates and rejection
    // rules as the full pass. Export always uses every pixel.
    let dst = 0;
    for (let y = 0; y < h; y += step) {
      if ((y / step) % 32 === 0) yield y / h;
      for (let x = 0; x < w; x += step, dst++) {
        const i = y * w + x,
          j = i * 3,
          sky = mask[i] / 255;
        let used = 0;
        if (sky > 0) {
          for (let c = 0; c < 3; c++) vals[c][0] = ref[j + c];
          used = 1;
          for (let k = 1; k < n; k++) {
            const { t, data } = frames[k],
              X = t[0] * x + t[1] * y + t[2],
              Y = t[3] * x + t[4] * y + t[5];
            if (X < 0 || Y < 0 || X > w - 1 || Y > h - 1) continue;
            const u = Math.min(w - 2, X | 0),
              v = Math.min(h - 2, Y | 0),
              a = X - u,
              b = Y - v,
              p = v * w + u;
            if (Math.min(mask[p], mask[p + 1], mask[p + w], mask[p + w + 1]) < 128) continue;
            for (let c = 0; c < 3; c++) {
              const r = p * 3 + c,
                s = r + w * 3;
              vals[c][used] =
                shifts[k][c] +
                (data[r] * (1 - a) + data[r + 3] * a) * (1 - b) +
                (data[s] * (1 - a) + data[s + 3] * a) * b;
            }
            used++;
          }
          coverage[dst] = used;
          if (used < n) partial++;
          bad.fill(0, 0, used);
          let cut = 0;
          if (method === "clip" && used >= 3) {
            for (let c = 0; c < 3; c++) {
              const a = vals[c];
              for (let k = 0; k < used; k++) tmp[k] = a[k];
              const mid = median(tmp, used);
              for (let k = 0; k < used; k++) tmp[k] = Math.abs(a[k] - mid);
              const range = sigma * Math.max(1.4826 * median(tmp, used), floor);
              for (let k = 0; k < used; k++)
                if (Math.abs(a[k] - mid) > range && !bad[k]) {
                  bad[k] = 1;
                  cut++;
                }
            }
            if (cut > used / 2) {
              bad.fill(0, 0, used);
              cut = 0;
            }
            rejected[dst] = cut;
            totalRejected += cut;
          }
          for (let c = 0; c < 3; c++) {
            let value = 0;
            if (method === "median") value = median(vals[c], used);
            else {
              for (let k = 0; k < used; k++) if (!bad[k]) value += vals[c][k];
              value /= used - cut;
            }
            out[3 * dst + c] = clamp(Math.round(value));
          }
        }
        if (sky < 1)
          for (let c = 0; c < 3; c++) {
            let fixed = ref[j + c];
            if (opt.ground === "mean") {
              for (let k = 1; k < n; k++) fixed += frames[k].data[j + c];
              fixed /= n;
            }
            out[3 * dst + c] = Math.round(fixed * (1 - sky) + out[3 * dst + c] * sky);
          }
      }
    }
    return { out, coverage, rejected, totalRejected, partial };
  }
  // Fit a robust color plane through low sky quantiles. Iterative reweighting
  // limits leverage from the Galactic core and bright clouds.
  function gradient(data, w, h, mask) {
    const rows = [],
      values = [[], [], []],
      step = Math.max(8, Math.round(Math.max(w, h) / 16));
    for (let y = 0; y < h; y += step)
      for (let x = 0; x < w; x += step) {
        const s = [[], [], []],
          stride = Math.max(1, step >> 4);
        for (let j = y; j < Math.min(h, y + step); j += stride)
          for (let i = x; i < Math.min(w, x + step); i += stride) {
            const k = j * w + i;
            if (mask[k] > 240) for (let c = 0; c < 3; c++) s[c].push(data[3 * k + c]);
          }
        if (s[0].length < 24) continue;
        rows.push([(x + step / 2) / w, (y + step / 2) / h, 1]);
        s.forEach((a, c) => values[c].push(a.sort((x, y) => x - y)[Math.floor(0.28 * a.length)]));
      }
    return values.map((v) => {
      let p = [0, 0, 0],
        weights;
      if (rows.length >= 6)
        for (let j = 0; j < 5; j++) {
          p = solve(rows, v, weights) || [0, 0, 0];
          const e = rows.map(([x, y], i) => Math.abs(v[i] - p[0] * x - p[1] * y - p[2])),
            scale = Math.max(12, median(e.slice()) * 2);
          weights = e.map((d) => 1 / (1 + (d / scale) ** 2));
        }
      const base = rows.length ? Math.min(...rows.map(([x, y]) => x * p[0] + y * p[1] + p[2])) : 0;
      return [p[0], p[1], p[2] - base];
    });
  }
  function tone(data, w, h, mask, plane, o = {}, wide = false) {
    const out = wide ? new Uint16Array(w * h * 4) : new Uint8ClampedArray(w * h * 4),
      gain = 2 ** (o.ev || 0),
      s = o.stretch || 0,
      denom = s ? 1 / Math.asinh(s) : 1,
      sat = (o.sat ?? 100) / 100,
      temp = (o.temp || 0) / 200;
    const rgb = [0, 0, 0],
      power = (o.pollution || 0) / 100,
      black = (o.black || 0) * 257;
    for (let i = 0; i < w * h; i++) {
      const a = (mask[i] * power) / 255,
        x = (i % w) / w,
        y = Math.floor(i / w) / h;
      for (let c = 0; c < 3; c++) {
        const p = plane[c],
          v = Math.max(
            0,
            ((data[3 * i + c] - black - a * Math.max(0, p[0] * x + p[1] * y + p[2])) * gain) / max,
          );
        rgb[c] = s ? Math.asinh(v * s) * denom : v;
      }
      const l = 0.27 * rgb[0] + 0.56 * rgb[1] + 0.17 * rgb[2];
      for (let c = 0; c < 3; c++)
        out[4 * i + c] = Math.round(
          clamp((l + (rgb[c] - l) * sat) * (1 + (1 - c) * temp), 1) * (wide ? max : 255),
        );
      out[4 * i + 3] = wide ? max : 255;
    }
    return out;
  }
  // The example repeatedly samples the same lattice coordinates.
  const lattice = new Float64Array(460 * 360).fill(NaN);
  function field(x, y) {
    const id = (y + 40) * 460 + (x + 40);
    if (Number.isFinite(lattice[id])) return lattice[id];
    const k = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return (lattice[id] = k - Math.floor(k));
  }
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j;
    return (
      (field(i, j) * (1 - u) + field(i + 1, j) * u) * (1 - v) +
      (field(i, j + 1) * (1 - u) + field(i + 1, j + 1) * u) * v
    );
  }
  function ridge(x, h) {
    return (
      h *
      (0.81 +
        0.038 * Math.sin(x / 82) +
        0.032 * Math.sin(x / 39) +
        0.037 * noise(x / 20, 1) +
        0.012 * noise(x / 3, 0))
    );
  }

  function demo(index, w = 1080, h = 720) {
    let seed = 3938201;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const data = new Uint16Array(w * h * 3),
      a = (index - 4) * 0.0021,
      c = Math.cos(a),
      s = Math.sin(a),
      dx = (index - 4) * 3.3,
      dy = (index - 4) * 0.95;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const X = (x - dx) * c + (y - dy) * s,
          Y = (y - dy) * c - (x - dx) * s,
          off = X + 0.79 * Y - w * 0.8;
        const v = y / h,
          k =
            0.5 * noise(X / 85, Y / 85) +
            0.26 * noise(X / 28, Y / 28) +
            0.15 * noise(X / 11, Y / 11) +
            0.09 * noise(X / 3, Y / 3);
        const band =
          Math.exp(-(off * off) / 17500) *
          k *
          k *
          200 *
          (1 - 0.85 * Math.exp(-((off + 33 * Math.sin(Y / 58) + 40 * k) ** 2) / 690));
        const glow = 55 * v * v + 24 * v * (1 - x / w),
          j = (y * w + x) * 3;
        data[j] = (10 + glow * 1.55 + band) * 257;
        data[j + 1] = (19 + glow + band * 0.88) * 257;
        data[j + 2] = (43 + glow * 0.7 + band * 0.96) * 257;
      }
    for (let i = 0; i < 6400; i++) {
      const X = random() * (w + 60) - 30,
        Y = random() * h,
        x = X * c - Y * s + dx,
        y = Y * c + X * s + dy;
      const p = random() ** 5,
        lum = (0.08 + p) * 58000,
        r = 0.39 + 0.64 * p,
        t = random() - 0.5;
      for (let v = Math.round(y) - 3; v <= y + 3; v++)
        for (let u = Math.round(x) - 3; u <= x + 3; u++)
          if (u >= 0 && v >= 0 && u < w && v < h) {
            const j = (v * w + u) * 3,
              q = lum * Math.exp(-((u - x) ** 2 + (v - y) ** 2) / (2 * r * r));
            for (let b = 0; b < 3; b++) data[j + b] = clamp(data[j + b] + q * (1 + (1 - b) * t));
          }
    }
    seed += index * 982913;
    for (let x = 0; x < w; x++) {
      const horizon = ridge(x, h);
      for (let y = 0; y < h; y++) {
        const j = (y * w + x) * 3,
          trail = index === 4 && x > 120 && x < w * 0.74 && Math.abs(y - 86 - x * 0.41) < 1.25;
        const grain = (random() + random() + random() - 1.5) * 4400;
        for (let b = 0; b < 3; b++) {
          const v = y >= horizon ? (6 + b * 5) * 257 : data[j + b] + (trail ? 32000 : 0);
          data[j + b] = clamp(v + grain + (random() - 0.5) * 4100);
        }
      }
    }
    return data;
  }
  return {
    ridge,
    demo,
    find,
    align,
    fit,
    identity,
    stack,
    stackRows,
    gradient,
    tone,
    normalizeFlat,
    calibrate,
    median,
  };
}
if (typeof module !== "undefined") module.exports = milkyEngine();
