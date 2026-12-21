"use strict";
const DepthType = (() => {
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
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

  // Convert relative depth or a soft subject matte to coverage of the foreground.
  function coverage(value, plane, feather, invert) {
    const a = feather ? clamp(0.5 + (value - plane) / feather) : +(value >= plane);
    const t = a * a * (3 - 2 * a);
    return invert ? 1 - t : t;
  }
  const layer = (text, overrides = {}) => ({
    text,
    font: "Anton",
    size: 25,
    x: 0.5,
    y: 0.32,
    angle: 0,
    tracking: 0,
    leading: 110,
    align: "center",
    color: "#ffffff",
    end: "#ffc964",
    gradient: false,
    stroke: "#14243a",
    outline: 0,
    fill: true,
    shadow: 15,
    opacity: 100,
    plane: 12,
    feather: 4,
    position: "front",
    hidden: false,
    ...overrides,
  });
  // Text layout uses a fixed coordinate space for matching preview and export.
  function layout(ctx, l, w, h) {
    const lines = l.text.split("\n"),
      em = l.size * 10;
    ctx.font = em + 'px "PZ ' + l.font + '", sans-serif';
    ctx.textAlign = l.align;
    ctx.textBaseline = "alphabetic";
    if ("letterSpacing" in ctx) ctx.letterSpacing = (l.tracking * em) / 100 + "px";
    const metrics = ctx.measureText("Hg");
    const step = (em * l.leading) / 100;
    const ascent = metrics.actualBoundingBoxAscent,
      descent = metrics.actualBoundingBoxDescent;
    const width = Math.max(1, ...lines.map((t) => ctx.measureText(t).width));
    const height = ascent + descent + (lines.length - 1) * step;
    const dx = { center: 0, left: -0.5, right: 0.5 }[l.align] * width;
    const angle = (l.angle * Math.PI) / 180;
    const scale = Math.min(w, h) / 1000;
    return {
      x: l.x * w,
      y: l.y * h,
      scale,
      angle,
      lines,
      width,
      height,
      dx,
      baseline: ascent - height / 2,
      step,
      em,
    };
  }
  function hit(b, x, y) {
    const u = (x - b.x) / b.scale,
      v = (y - b.y) / b.scale,
      c = Math.cos(b.angle),
      s = Math.sin(b.angle);
    return Math.abs(c * u + s * v) <= b.width / 2 + 6 && Math.abs(c * v - s * u) <= b.height / 2 + 6;
  }
  function write(ctx, l, w, h) {
    ctx.save();
    const b = layout(ctx, l, w, h);
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.scale(b.scale, b.scale);
    ctx.strokeStyle = l.stroke;
    ctx.lineWidth = (b.em * l.outline) / 100;
    ctx.lineJoin = "round";
    ctx.fillStyle = l.color;
    if (l.gradient) {
      const ramp = ctx.createLinearGradient(0, -b.height / 2, 0, b.height / 2);
      ramp.addColorStop(0, l.color);
      ramp.addColorStop(1, l.end);
      ctx.fillStyle = ramp;
    }
    const shadow = (b.em * b.scale * l.shadow) / 100;
    ctx.shadowColor = "rgba(0,0,0,.68)";
    ctx.shadowBlur = shadow;
    ctx.shadowOffsetY = shadow * 0.25;
    for (const [i, text] of b.lines.entries()) {
      let y = b.baseline + i * b.step;
      if (l.outline) ctx.strokeText(text, b.dx, y);
      if (l.fill) ctx.fillText(text, b.dx, y);
    }
    ctx.restore();
    return b;
  }
  return { clamp, dims, input, resample, coverage, layer, hit, write, layout };
})();
if (typeof module !== "undefined") module.exports = DepthType;
