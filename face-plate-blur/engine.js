"use strict";
const Privacy = (() => {
  function frame(crop, limit, turn) {
    const scale = Math.min(1, (limit || Infinity) / Math.max(crop.w, crop.h));
    const w = Math.max(1, Math.round(crop.w * scale)),
      h = Math.max(1, Math.round(crop.h * scale));
    return turn % 2 ? { w: h, h: w } : { w, h };
  }
  function portion(m, c) {
    const x = Math.max(m.x, c.x),
      y = Math.max(m.y, c.y);
    const w = Math.min(m.x + m.w, c.x + c.w) - x,
      h = Math.min(m.y + m.h, c.y + c.h) - y;
    return w > 0 && h > 0 ? { x, y, w, h } : null;
  }
  function score(masks) {
    const n = masks.filter((m) => m.effect === "solid").length;
    return { n, total: masks.length, percent: masks.length ? Math.floor((100 * n) / masks.length) : null };
  }
  function plate(line, tile, W, H, pad) {
    const cx = tile.x + line.x * tile.w,
      cy = tile.y + line.y * tile.h;
    const width = line.width * tile.w,
      height = line.height * tile.h;
    // Add skew, space for plate edges and a margin on each side.
    const dx = width * (0.5 + pad) + height * 0.32,
      dy = height * (0.72 + pad) + (Math.abs(line.skew) * line.width * tile.h) / 2;
    const x = Math.max(0, Math.floor(cx - dx)),
      y = Math.max(0, Math.floor(cy - dy));
    return { x, y, w: Math.min(W, Math.ceil(cx + dx)) - x, h: Math.min(H, Math.ceil(cy + dy)) - y };
  }
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  // Three separable box passes on a reduced grid approximate Gaussian blur.
  function soften(ctx, w, h, radius) {
    const frame = ctx.getImageData(0, 0, w, h),
      p = frame.data,
      scratch = new Uint8ClampedArray(p.length);
    function pass(input, output, lines, length, stride, step) {
      const window = radius * 2 + 1;
      for (let l = 0; l < lines; l++)
        for (let channel = 0; channel < 3; channel++) {
          const origin = l * step + channel;
          let sum = 0;
          for (let j = -radius; j <= radius; j++)
            sum += input[origin + Math.min(length - 1, Math.max(0, j)) * stride];
          for (let i = 0; i < length; i++) {
            output[origin + i * stride] = sum / window;
            sum +=
              input[origin + Math.min(length - 1, i + radius + 1) * stride] -
              input[origin + Math.max(0, i - radius) * stride];
          }
        }
    }
    for (let i = 0; i < 3; i++) {
      pass(p, scratch, h, w, 4, w * 4);
      pass(scratch, p, w, h, 4 * w, 4);
    }
    ctx.putImageData(frame, 0, 0);
  }
  function raster(source, crop, masks, cap = 0) {
    const { w, h } = frame(crop, cap, 0),
      surface = canvas(w, h);
    const g = surface.getContext("2d", { alpha: false, willReadFrequently: true });
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    g.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    const sx = w / crop.w,
      sy = h / crop.h;
    const tile = canvas(768, 768),
      mask = tile.getContext("2d", { willReadFrequently: true });
    // Remove protected pixels before any effect can sample them, then restore
    // the opaque masks above overlaps. Never resize the unmasked export.
    function apply(m) {
      const r = portion(crop, m);
      if (!r) return;
      const x = Math.floor((r.x - crop.x) * sx),
        y = Math.floor((r.y - crop.y) * sy);
      const rw = Math.ceil((r.x + r.w - crop.x) * sx) - x,
        rh = Math.ceil((r.y + r.h - crop.y) * sy) - y;
      const soft = m.effect !== "solid";
      let texture;
      if (soft) {
        // Downsample, then interpolate for soft blur or keep hard mosaic cells.
        const scale = Math.min(sx, sy),
          block = Math.max(1, (m.density * scale) / (m.effect === "blur" ? 4 : 1));
        const tw = Math.max(1, Math.min(1536, Math.floor(rw / block))),
          th = Math.max(1, Math.min(1536, Math.floor(rh / block)));
        texture = canvas(tw, th);
        const ctx = texture.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(surface, x, y, rw, rh, 0, 0, tw, th);
        if (m.effect === "blur")
          soften(ctx, tw, th, Math.max(1, Math.min(8, Math.round(((m.density * scale * tw) / rw) * 0.6))));
      }
      function draw(ctx) {
        if (!soft) {
          ctx.fillStyle = m.color;
          ctx.fillRect(x, y, rw, rh);
          return;
        }
        ctx.globalAlpha = m.opacity / 100;
        ctx.imageSmoothingEnabled = m.effect === "blur";
        ctx.drawImage(texture, x, y, rw, rh);
      }
      if (m.type !== "Oval" && !m.points) {
        g.save();
        draw(g);
        g.restore();
      } else
        for (let j = y; j < y + rh; j += 768)
          for (let i = x; i < x + rw; i += 768) {
            const dx = Math.min(768, x + rw - i),
              dy = Math.min(768, y + rh - j);
            mask.clearRect(0, 0, dx, dy);
            mask.save();
            mask.scale(sx, sy);
            mask.translate(-crop.x - i / sx, -crop.y - j / sy);
            Redactor.paint(mask, m);
            mask.restore();
            const pixels = mask.getImageData(0, 0, dx, dy),
              a = pixels.data;
            for (let k = 3; k < a.length; k += 4) if (a[k]) a[k] = 255;
            mask.putImageData(pixels, 0, 0);
            mask.save();
            mask.globalCompositeOperation = "source-in";
            mask.translate(-i, -j);
            draw(mask);
            mask.restore();
            g.drawImage(tile, 0, 0, dx, dy, i, j, dx, dy);
          }
      if (texture) texture.width = 1;
    }
    const hard = masks.filter((m) => m.effect === "solid"),
      soft = masks.filter((m) => m.effect !== "solid");
    hard.forEach(apply);
    soft.forEach(apply);
    if (soft.length) hard.forEach(apply);
    tile.width = 1;
    return surface;
  }
  // Compare local RGB edge energy in the mask interior at preview scale.
  // A smoothed image can still contain readable text even with large reductions.
  function detail(source, preview, m) {
    const f = Math.min(
      1,
      preview.width / source.width,
      preview.height / source.height,
      420 / Math.max(m.w, m.h),
    );
    const w = Math.max(1, Math.round(m.w * f)),
      h = Math.max(1, Math.round(m.h * f));
    const c = canvas(w, h),
      ctx = c.getContext("2d", { willReadFrequently: true });
    function sample(img) {
      const sx = img.width / source.width,
        sy = img.height / source.height;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, m.x * sx, m.y * sy, m.w * sx, m.h * sy, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h).data;
    }
    const a = sample(source),
      b = sample(preview);
    ctx.clearRect(0, 0, w, h);
    ctx.scale(w / m.w, h / m.h);
    ctx.translate(-m.x, -m.y);
    Redactor.paint(ctx, m);
    const mask = ctx.getImageData(0, 0, w, h).data;
    c.width = 1;
    let edges = 0,
      before = 0,
      after = 0;
    function edge(i, j) {
      if (mask[i + 3] !== 255 || mask[j + 3] !== 255) return;
      edges++;
      for (let k = 0; k < 3; k++) {
        before += Math.abs(a[i + k] - a[j + k]);
        after += Math.abs(b[i + k] - b[j + k]);
      }
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = 4 * (x + w * y);
        if (x) edge(i, i - 4);
        if (y) edge(i, i - 4 * w);
      }
    return edges < 12 || before < edges ? null : Math.max(0, Math.floor(100 * (1 - after / before)));
  }
  function output(image, crop, limit, turn, mirror) {
    const { w, h } = frame(crop, limit, turn);
    if (!mirror && !turn && w === image.width && h === image.height) return image;
    const result = canvas(w, h),
      g = result.getContext("2d", { alpha: false });
    g.translate(w / 2, h / 2);
    g.scale(mirror ? -1 : 1, 1);
    g.rotate((turn * Math.PI) / 2);
    g.imageSmoothingQuality = "high";
    const a = turn % 2 ? h : w,
      b = turn % 2 ? w : h;
    g.drawImage(image, -a / 2, -b / 2, a, b);
    return result;
  }
  return { frame, portion, score, plate, raster, detail, output, canvas };
})();
if (typeof module !== "undefined") module.exports = Privacy;
