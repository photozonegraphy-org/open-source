"use strict";
const StickerEngine = (() => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  function dims(w, h, edge) {
    const k = Math.min(1, edge / Math.max(w, h));
    return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
  }
  function input(w, h, model) {
    if (model === "subject") return [320, 320];
    const k = Math.min(512 / Math.min(w, h), 768 / Math.max(w, h));
    return [w, h].map((n) => Math.max(32, Math.round((n * k) / 32) * 32));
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

  function opacity(value, s) {
    // Bias midtones without turning fully erased pixels into a veil.
    const a = s.invert ? 1 - value : value;
    const biased = s.edge === 0 ? a : Math.pow(a, Math.pow(2, -s.edge / 20));
    return clamp((biased - 0.5) * (1 + s.contrast / 20) + 0.5);
  }
  function bounds(data, w, h) {
    let left = w,
      top = h,
      right = -1,
      bottom = -1;
    for (let i = 0; i < w * h; i++) {
      if (data[i * 4 + 3] < 32) continue;
      const x = i % w,
        y = Math.floor(i / w);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    return right < 0
      ? null
      : { x: left / w, y: top / h, w: (right - left + 1) / w, h: (bottom - top + 1) / h };
  }
  function background(ctx, w, h, s, photo) {
    if (s.back === "transparent") return;
    if (s.back === "photo" && photo) {
      const k = Math.max(w / photo.width, h / photo.height);
      ctx.drawImage(
        photo,
        (w - k * photo.width) / 2,
        (h - k * photo.height) / 2,
        k * photo.width,
        k * photo.height,
      );
      return;
    }
    ctx.fillStyle = s.top;
    if (s.back === "gradient") {
      const a = (s.axis * Math.PI) / 180,
        x = Math.sin(a),
        y = Math.cos(a),
        r = (Math.abs(w * x) + Math.abs(h * y)) / 2;
      const gr = ctx.createLinearGradient(w / 2 - x * r, h / 2 - y * r, w / 2 + x * r, h / 2 + y * r);
      gr.addColorStop(0, s.top);
      gr.addColorStop(1, s.bottom);
      ctx.fillStyle = gr;
    }
    ctx.fillRect(0, 0, w, h);
  }

  const looks = {
    Classic: {},
    "Double line": { rim: 4, line: 1.3, ink: "#163249", shadow: 0 },
    Sunrise: { rim: 5, color: "#ffec87", gradient: true, second: "#f96963", line: 0.6, ink: "#ffffff" },
    Mint: { rim: 5, color: "#86ffdb", line: 1, ink: "#063734", shadow: 20 },
    Berry: { rim: 4, color: "#e0bafa", gradient: true, second: "#ed6192", shadow: 38 },
    Mono: { saturation: 0, rim: 3.5, line: 0.5, ink: "#131824", shadow: 0 },
    Stamp: { rim: 6, line: 1, ink: "#a93821", contrastPhoto: 135, saturation: 125, shadow: 0 },
    Cutout: { rim: 0, shadow: 0 },
  };
  function initial(n = "Classic") {
    return {
      rim: 3.6,
      line: 0,
      color: "#ffffff",
      ink: "#233648",
      gradient: false,
      second: "#89c8ff",
      shadow: 26,
      pad: 2,
      saturation: 100,
      contrastPhoto: 100,
      brightness: 100,
      fill: true,
      edge: 0,
      contrast: 0,
      invert: false,
      ...looks[n],
    };
  }
  // Mark the outside with a flood fill from the padded corner. Remaining
  // enclosed gaps can then be covered by the paper layer.
  function fillHoles(bits, w, h) {
    const queue = new Uint32Array(bits.length);
    let count = 0;
    function visit(i) {
      if (!bits[i]) {
        bits[i] = 2;
        queue[count++] = i;
      }
    }
    visit(0);
    for (let p = 0; p < count; p++) {
      const i = queue[p],
        x = i % w;
      if (x) visit(i - 1);
      if (x + 1 < w) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i + w < bits.length) visit(i + w);
    }
    for (let i = 0; i < bits.length; i++) bits[i] = bits[i] === 2 ? 0 : 1;
  }
  // Exact squared Euclidean distance via two one-dimensional passes.
  // Each pass builds the lower envelope of parabolas on one scanline.
  function distance(bits, w, h) {
    const n = Math.max(w, h),
      v = new Int32Array(n),
      z = new Float64Array(n + 1),
      f = new Float64Array(n);
    const out = Float32Array.from(bits, (b) => (b ? 0 : 1e9));
    function pass(start, stride, len) {
      for (let i = 0; i < len; i++) f[i] = out[start + i * stride];
      let k = 0;
      v[0] = 0;
      z[0] = -Infinity;
      z[1] = Infinity;
      for (let i = 1; i < len; i++) {
        let cross;
        while (true) {
          const j = v[k];
          cross = ((f[i] - f[j]) / (i - j) + i + j) / 2;
          if (cross > z[k]) break;
          k--;
        }
        v[++k] = i;
        z[k] = cross;
        z[k + 1] = Infinity;
      }
      k = 0;
      for (let i = 0; i < len; i++) {
        while (z[k + 1] < i) k++;
        const j = v[k];
        out[start + i * stride] = f[j] + (i - j) * (i - j);
      }
    }
    for (let y = 0; y < h; y++) pass(y * w, 1, w);
    for (let x = 0; x < w; x++) pass(x, w, h);
    return out;
  }
  function contour(alpha, w, h, b, fill) {
    const x = Math.round(b.x * w),
      y = Math.round(b.y * h),
      cw = Math.round(b.w * w),
      ch = Math.round(b.h * h);
    const unit = Math.max(cw, ch) / 100,
      margin = Math.ceil(unit * 16) + 2;
    const width = cw + margin * 2,
      height = ch + margin * 2;
    const bits = new Uint8Array(width * height);
    for (let j = 0; j < ch; j++)
      for (let i = 0; i < cw; i++)
        bits[(j + margin) * width + i + margin] = +(alpha[(j + y) * w + i + x] >= 32);
    if (fill) fillHoles(bits, width, height);
    const field = distance(bits, width, height);
    for (let i = 0; i < field.length; i++) field[i] = Math.sqrt(field[i]);
    return { x, y, cw, ch, unit, margin, width, height, field };
  }
  function layout(c, s, edge, square) {
    const padding = c.unit * (s.rim + s.line + s.pad + (s.shadow ? 6 : 0));
    const width = c.cw + 2 * padding,
      height = c.ch + 2 * padding,
      k = edge / Math.max(width, height);
    const w = square ? edge : Math.max(1, Math.round(width * k)),
      h = square ? edge : Math.max(1, Math.round(height * k));
    return { w, h, k, left: (w - c.cw * k) / 2, top: (h - c.ch * k) / 2 };
  }
  const papers = { A4: [210, 297], Letter: [215.9, 279.4], A5: [148, 210], Photo: [101.6, 152.4] };
  function sheet(paper, landscape, side, margin, gap, items, repeat) {
    const [w, h] = landscape ? [...papers[paper]].reverse() : papers[paper];
    const cols = Math.floor((w - 2 * margin + gap + 1e-6) / (side + gap)),
      rows = Math.floor((h - 2 * margin + gap + 1e-6) / (side + gap));
    const capacity = cols * rows,
      slots = [];
    if (!capacity || !items.length) return { w, h, cols, rows, slots, capacity };
    const left = (w - cols * side - (cols - 1) * gap) / 2,
      top = (h - rows * side - (rows - 1) * gap) / 2;
    const n = repeat ? capacity : Math.min(items.length, capacity);
    for (let i = 0; i < n; i++) {
      const id = i % items.length,
        item = items[id],
        scale = side / Math.max(item.width, item.height);
      const width = item.width * scale,
        height = item.height * scale;
      const x = left + (i % cols) * (side + gap),
        y = top + Math.floor(i / cols) * (side + gap);
      slots.push({
        id,
        x: x + (side - width) / 2,
        y: y + (side - height) / 2,
        width,
        height,
        boxX: x,
        boxY: y,
        side,
      });
    }
    return { w, h, cols, rows, slots, capacity };
  }
  // Keep the largest 8-connected component at the same threshold as the outline.
  function largest(a, w, h) {
    const labels = new Uint32Array(a.length),
      queue = new Uint32Array(a.length);
    let best = 0,
      max = 0;
    for (let i = 0; i < a.length; i++) {
      if (labels[i] || a[i] < 32) continue;
      let count = 1;
      queue[0] = i;
      labels[i] = i + 1;
      for (let j = 0; j < count; j++) {
        const p = queue[j],
          x = p % w,
          y = Math.floor(p / w);
        for (let row = Math.max(0, y - 1); row <= Math.min(y + 1, h - 1); row++) {
          for (let col = Math.max(0, x - 1); col <= Math.min(x + 1, w - 1); col++) {
            const k = row * w + col;
            if (!labels[k] && a[k] >= 32) {
              labels[k] = i + 1;
              queue[count++] = k;
            }
          }
        }
      }
      if (count > max) {
        max = count;
        best = i + 1;
      }
    }
    return Uint8Array.from(labels, (label) => Number(best !== 0 && label === best));
  }
  return {
    largest,
    clamp,
    input,
    dims,
    resample,
    opacity,
    bounds,
    looks,
    initial,
    fillHoles,
    distance,
    contour,
    layout,
    sheet,
    papers,
  };
})();
if (typeof module !== "undefined") module.exports = StickerEngine;
