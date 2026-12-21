"use strict";
const PopFrame = (() => {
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

  const looks = {
    Gallery: {},
    Instant: {
      shape: "instant",
      width: 58,
      height: 63,
      angle: -6,
      x: 41,
      y: 46,
      rim: 3,
      side: "#bbc2cc",
      top: "#dec6b0",
      bottom: "#8c766a",
    },
    Orbit: {
      shape: "ellipse",
      width: 57,
      height: 87,
      x: 41,
      rim: 1.4,
      top: "#1a354b",
      bottom: "#11152a",
      paper: "#ffdea3",
      side: "#ae7542",
    },
    Arch: {
      shape: "arch",
      angle: 0,
      width: 52,
      height: 78,
      x: 43,
      y: 52,
      top: "#e4e2fa",
      bottom: "#adacd7",
      depth: 2,
    },
    Cinema: {
      shape: "rect",
      width: 80,
      height: 44,
      x: 50,
      y: 53,
      angle: 0,
      rim: 1,
      paper: "#152029",
      top: "#94b5bd",
      bottom: "#e6eef5",
      depth: 0,
    },
    Prism: {
      shape: "hex",
      width: 56,
      height: 81,
      angle: 5,
      rim: 2.3,
      depth: 2.8,
      top: "#ffecb0",
      bottom: "#ef9a5a",
      side: "#bd542a",
    },
    Portal: {
      shape: "perspective",
      angle: -4,
      width: 62,
      height: 72,
      rim: 1.8,
      depth: 1.9,
      top: "#314968",
      bottom: "#111a2d",
      side: "#7895aa",
    },
    Clear: { back: "transparent", depth: 0, drop: 0, lift: 0, angle: 0, shape: "round" },
  };
  function initial(n = "Gallery") {
    return {
      shape: "round",
      x: 41,
      y: 50,
      width: 61,
      height: 77,
      angle: -3,
      rim: 2.3,
      paper: "#ffffff",
      side: "#abb5bd",
      depth: 1.1,
      drop: 38,
      lift: 42,
      direction: "all",
      back: "gradient",
      top: "#e7f3ed",
      bottom: "#adcbc5",
      axis: 23,
      ratio: "original",
      invert: false,
      edge: 0,
      contrast: 0,
      zoom: 100,
      px: 50,
      py: 50,
      saturation: 100,
      dim: 0,
      ...looks[n],
    };
  }
  function dimensions(w, h, ratio, limit) {
    if (ratio === "original") return dims(w, h, limit || Math.max(w, h));
    const [a, b] = ratio.split(":").map(Number);
    const k = Math.min((limit || Math.max(w, h)) / Math.max(a, b), Math.sqrt(24000000 / (a * b)));
    return [Math.max(1, Math.round(k * a)), Math.max(1, Math.round(k * b))];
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

  function geometry(w, h, iw, ih, s) {
    const scale = (Math.max(w / iw, h / ih) * s.zoom) / 100;
    const width = iw * scale,
      height = ih * scale;
    return {
      left: (w * s.px) / 100 - width / 2,
      top: (h * s.py) / 100 - height / 2,
      width,
      height,
      x: (w * s.x) / 100,
      y: (h * s.y) / 100,
      a: (w * s.width) / 200,
      b: (h * s.height) / 200,
      theta: (s.angle * Math.PI) / 180,
      unit: Math.min(w, h) / 100,
    };
  }
  // Coordinates are local to the rotated frame. The photo stays upright.
  function trace(ctx, g, shape) {
    const a = g.a,
      b = g.b;
    ctx.beginPath();
    if (shape === "ellipse") ctx.ellipse(0, 0, a, b, 0, 0, 2 * Math.PI);
    else if (shape === "round") ctx.roundRect(-a, -b, 2 * a, 2 * b, Math.min(a, b) * 0.16);
    else if (shape === "arch") {
      ctx.moveTo(-a, b);
      ctx.lineTo(-a, 0);
      ctx.ellipse(0, 0, a, b, 0, Math.PI, 2 * Math.PI);
      ctx.lineTo(a, b);
    } else if (shape === "hex") {
      for (let j = 0; j < 6; j++) {
        const t = (j * Math.PI) / 3;
        ctx.lineTo(a * Math.cos(t), b * Math.sin(t));
      }
    } else if (shape === "perspective") {
      ctx.moveTo(-a, -b);
      ctx.lineTo(a, -b * 0.73);
      ctx.lineTo(a, b * 0.73);
      ctx.lineTo(-a, b);
    } else ctx.rect(-a, -b, 2 * a, 2 * b);
    ctx.closePath();
  }
  function frame(ctx, photo, g, s) {
    const rim = s.rim * g.unit,
      depth = s.depth * g.unit;
    const mount = (offset, color) => {
      ctx.save();
      ctx.translate(g.x + offset * 0.45, g.y + offset);
      ctx.rotate(g.theta);
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.lineJoin = "round";
      if (s.shape === "instant")
        ctx.fillRect(-g.a - rim, -g.b - rim, 2 * (g.a + rim), 2 * (g.b + rim) + g.b * 0.26);
      else {
        trace(ctx, g, s.shape);
        ctx.fill();
        if (rim) {
          ctx.lineWidth = 2 * rim;
          ctx.stroke();
        }
      }
      ctx.restore();
    };
    if (s.drop) {
      ctx.save();
      ctx.shadowColor = "rgba(7,18,33," + s.drop / 100 + ")";
      ctx.shadowOffsetX = g.unit * 1.1;
      ctx.shadowOffsetY = g.unit * 2.4;
      ctx.shadowBlur = g.unit * 4;
      mount(depth, s.side);
      ctx.restore();
    }
    if (depth) {
      // Bridge the side faces with a bounded number of intermediate silhouettes.
      const steps = Math.min(32, Math.ceil(depth));
      for (let i = steps; i > 0; i--) mount((depth * i) / steps, s.side);
    }
    mount(0, s.paper);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.theta);
    trace(ctx, g, s.shape);
    ctx.clip();
    ctx.rotate(-g.theta);
    ctx.translate(-g.x, -g.y);
    if (s.saturation !== 100) ctx.filter = "saturate(" + s.saturation + "%)";
    ctx.drawImage(photo, g.left, g.top, g.width, g.height);
    if (s.dim) {
      ctx.fillStyle = "rgba(0,0,0," + s.dim / 100 + ")";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }
    ctx.restore();
  }
  function reveal(ctx, g, dir) {
    if (dir === "all") return;
    const m = 3 * Math.max(ctx.canvas.width, ctx.canvas.height);
    ctx.translate(g.x, g.y);
    ctx.rotate(g.theta);
    ctx.beginPath();
    if (dir === "top") ctx.rect(-m, -m, 2 * m, m);
    if (dir === "bottom") ctx.rect(-m, 0, 2 * m, m);
    if (dir === "left") ctx.rect(-m, -m, m, 2 * m);
    if (dir === "right") ctx.rect(0, -m, m, 2 * m);
    ctx.clip();
    ctx.rotate(-g.theta);
    ctx.translate(-g.x, -g.y);
  }
  return {
    clamp,
    dims,
    input,
    resample,
    dimensions,
    bounds,
    opacity,
    looks,
    initial,
    geometry,
    background,
    frame,
    reveal,
  };
})();
if (typeof module !== "undefined") module.exports = PopFrame;
