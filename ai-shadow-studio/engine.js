"use strict";
const ShadowStudio = (() => {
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
    Softbox: {},
    "Low sun": {
      dx: 102,
      dy: -22,
      blur: 1,
      opacity: 52,
      ink: "#472847",
      top: "#ffdc9e",
      bottom: "#e08e52",
      x: 37,
    },
    Porcelain: { opacity: 15, blur: 7, contact: 30, mirror: 28, top: "#ffffff", bottom: "#dce9ed", y: 68 },
    Midnight: {
      top: "#4a5b79",
      bottom: "#10192c",
      opacity: 70,
      ink: "#060b1a",
      mirror: 50,
      dy: 10,
      dx: -54,
      x: 59,
      y: 66,
    },
    Paper: {
      kind: "drop",
      dx: 4,
      dy: 5,
      blur: 2,
      contact: 0,
      opacity: 46,
      back: "solid",
      top: "#eeeeea",
      x: 50,
      y: 80,
    },
    Floating: {
      opacity: 0,
      contact: 55,
      base: 18,
      width: 68,
      spread: 10,
      y: 64,
      top: "#ede3fa",
      bottom: "#a9b7dd",
    },
    Clear: { back: "transparent", contact: 0, opacity: 0, x: 50, y: 84, scale: 68 },
  };
  function initial(name = "Softbox") {
    return {
      x: 42,
      y: 73,
      scale: 52,
      kind: "floor",
      dx: 68,
      dy: -28,
      blur: 2.4,
      opacity: 40,
      fade: 58,
      ink: "#16243b",
      contact: 60,
      width: 102,
      spread: 9,
      base: 0,
      mirror: 0,
      reach: 38,
      reflectionBlur: 0.55,
      back: "gradient",
      top: "#f0f8fa",
      bottom: "#92bac4",
      axis: 0,
      ratio: "original",
      invert: false,
      edge: 0,
      contrast: 0,
      ...looks[name],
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
  function geometry(w, h, iw, ih, b, s) {
    const factor = (s.scale / 100) * Math.min(w / (iw * b.w), h / (ih * b.h));
    const width = iw * factor,
      height = ih * factor,
      cx = (w * s.x) / 100,
      foot = (h * s.y) / 100;
    const span = b.h * height;
    return {
      width,
      height,
      cx,
      foot,
      span,
      breadth: b.w * width,
      left: cx - (b.x + b.w * 0.5) * width,
      top: foot - (b.y + b.h) * height,
      ground: foot + (s.base * span) / 100,
    };
  }
  function projection(g, s) {
    const drop = s.kind === "drop";
    // Anchor the bottom of the silhouette at the contact line and
    // send its top to the requested displacement in subject heights.
    return drop
      ? [1, 0, 0, 1, g.cx + (g.span * s.dx) / 100, g.ground + (g.span * s.dy) / 100]
      : [1, 0, -s.dx / 100, -s.dy / 100, g.cx, g.ground];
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
  function contact(ctx, g, s) {
    if (!s.contact) return;
    ctx.save();
    ctx.translate(g.cx, g.ground);
    ctx.scale((g.breadth * s.width) / 180, (g.span * s.spread) / 100);
    const ramp = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    ramp.addColorStop(0, s.ink);
    ramp.addColorStop(0.5, s.ink + "99");
    ramp.addColorStop(1, s.ink + "00");
    ctx.globalAlpha = s.contact / 100;
    ctx.fillStyle = ramp;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  // Blur in a padded work canvas, away from the full-size output buffer.
  function effects(ctx, work, silhouette, s, g, w, h, part) {
    const k = Math.min(1, 1600 / Math.max(w, h)),
      cast = part === "shadow",
      radius = ((cast ? s.blur : s.reflectionBlur) * g.span * k) / 100;
    const pad = Math.ceil(radius * 3) + 2;
    const sw = Math.ceil(w * k) + pad * 2,
      sh = Math.ceil(h * k) + pad * 2;
    if (work.width !== sw || work.height !== sh) {
      work.width = sw;
      work.height = sh;
    }
    const c = work.getContext("2d");
    c.clearRect(0, 0, sw, sh);
    c.save();
    c.translate(pad, pad);
    c.scale(k, k);
    c.save();
    if (cast) c.transform(...projection(g, s));
    else c.transform(1, 0, 0, -1, g.cx, g.ground);
    c.drawImage(silhouette, g.left - g.cx, g.top - g.foot, g.width, g.height);
    c.restore();
    if (cast) {
      c.globalCompositeOperation = "source-in";
      c.fillStyle = s.ink;
      c.fillRect(-pad / k, -pad / k, sw / k, sh / k);
    }
    const fade = cast ? s.fade : 100;
    if (fade) {
      const dy = cast ? s.dy : s.reach;
      const start = cast && s.kind === "drop" ? g.ground + (g.span * dy) / 100 : g.ground;
      const end = cast && s.kind === "drop" ? start - g.span : start + (g.span * dy) / 100;
      if (end !== start) {
        const grad = c.createLinearGradient(0, start, 0, end);
        grad.addColorStop(0, "black");
        grad.addColorStop(1, "rgba(0,0,0," + (1 - fade / 100) + ")");
        c.globalCompositeOperation = "destination-in";
        c.fillStyle = grad;
        c.fillRect(-pad / k, -pad / k, sw / k, sh / k);
      }
    }
    if (!cast) c.clearRect(-pad / k, -pad / k, sw / k, Math.max(0, g.ground + pad / k));
    c.restore();
    ctx.save();
    ctx.globalAlpha = (cast ? s.opacity : s.mirror) / 100;
    if (radius > 0.05 && "filter" in ctx) {
      ctx.filter = "blur(" + radius / k + "px)";
    } else if (radius > 0.5) {
      // Approximate softness on browsers lacking Canvas 2D filters.
      const small = work.ownerDocument.createElement("canvas");
      small.width = Math.max(1, Math.round(sw / (radius * 2)));
      small.height = Math.max(1, Math.round(sh / (radius * 2)));
      const low = small.getContext("2d");
      low.imageSmoothingQuality = "high";
      low.drawImage(work, 0, 0, small.width, small.height);
      ctx.drawImage(small, -pad / k, -pad / k, sw / k, sh / k);
      small.width = 0;
      ctx.restore();
      return;
    }
    ctx.drawImage(work, -pad / k, -pad / k, sw / k, sh / k);
    ctx.restore();
  }
  return {
    looks,
    initial,
    dimensions,
    clamp,
    dims,
    input,
    resample,
    opacity,
    bounds,
    geometry,
    projection,
    background,
    contact,
    effects,
  };
})();
if (typeof module !== "undefined") module.exports = ShadowStudio;
