"use strict";
const Carousel = (() => {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  function suggest(w, h, ratio) {
    let best = 2,
      score = Infinity;
    for (let n = 2; n <= 20; n++) {
      const error = Math.abs(Math.log(w / h / (ratio * n)));
      if (error < score) {
        best = n;
        score = error;
      }
    }
    return best;
  }
  function frame(sw, sh, s) {
    const { cols, rows, width, ratio, turns, zoom, x, y } = s;
    if (
      ![cols, rows, width, turns, sw, sh].every(Number.isInteger) ||
      sw <= 0 ||
      sh <= 0 ||
      cols < 1 ||
      rows < 1 ||
      cols > 20 ||
      rows > 6 ||
      cols * rows > 20 ||
      cols * rows < 2
    )
      throw Error("Choose between 2 and 20 tiles in total.");
    const w = turns % 2 ? sh : sw,
      h = turns % 2 ? sw : sh;
    let height = s.height;
    if (ratio === "free") height = Math.round((width * cols * h) / (w * rows));
    else if (ratio !== "custom") {
      const [a, b] = ratio.split(":").map(Number);
      height = Math.round((width * b) / a);
    }
    if (![width, height].every((n) => Number.isInteger(n) && n >= 128 && n <= 2160))
      throw Error("Each tile side must be 128–2,160 px. Adjust the width or shape.");
    const W = width * cols,
      H = height * rows;
    if (W * H > 60000000) throw Error("Over 60 MP total. Reduce the tile width or count.");
    const scale = ((s.fit === "contain" ? Math.min : Math.max)(W / w, H / h) * zoom) / 100;
    const dw = w * scale,
      dh = h * scale;
    const dx = Math.abs(dw - W) / 2,
      dy = Math.abs(dh - H) / 2;
    const cx = W / 2 + (dx * clamp(x, -100, 100)) / 100,
      cy = H / 2 + (dy * clamp(y, -100, 100)) / 100;
    return {
      sw,
      sh,
      width,
      height,
      cols,
      rows,
      W,
      H,
      scale,
      cx,
      cy,
      dx,
      dy,
      turns,
      flip: s.flip,
      coverage: (Math.min(W, dw) * Math.min(H, dh)) / (dw * dh),
    };
  }
  function tile(f, index, reverse = false) {
    const i = reverse ? f.cols * f.rows - 1 - index : index;
    return {
      left: (i % f.cols) * f.width,
      top: Math.floor(i / f.cols) * f.height,
      width: f.width,
      height: f.height,
    };
  }
  // Every tile uses the same image transform, offset by a whole number of pixels.
  function draw(canvas, image, f, area, bg, maxEdge = Infinity) {
    const { width, height, left = 0, top = 0 } = area;
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.imageSmoothingQuality = maxEdge === Infinity ? "high" : "medium";
    ctx.scale(canvas.width / width, canvas.height / height);
    ctx.translate(f.cx - left, f.cy - top);
    ctx.scale(f.flip ? -f.scale : f.scale, f.scale);
    ctx.rotate((f.turns * Math.PI) / 2);
    ctx.drawImage(image, -f.sw / 2, -f.sh / 2, f.sw, f.sh);
    return ctx;
  }
  // Reuse one raster when it fits a 64 MB RGBA budget. Large strips and
  // grids are rendered directly to each tile to avoid oversized canvases.
  function exporter(image, f, bg) {
    const master = document.createElement("canvas");
    if (f.W <= 16384 && f.H <= 16384 && f.W * f.H <= 16000000) {
      master.getContext("2d", { willReadFrequently: true });
      draw(master, image, f, { width: f.W, height: f.H }, bg);
    } else master.width = 0;
    return {
      render(canvas, index, reverse) {
        const area = tile(f, index, reverse);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!master.width) return draw(canvas, image, f, area, bg);
        canvas.width = f.width;
        canvas.height = f.height;
        ctx.drawImage(master, area.left, area.top, f.width, f.height, 0, 0, f.width, f.height);
        return ctx;
      },
      close() {
        master.width = 0;
      },
    };
  }
  function name(prefix, index, format) {
    const safe =
      prefix
        .normalize("NFC")
        .replace(/[^\p{L}\p{N}_ -]/gu, "")
        .trim()
        .slice(0, 45) || "carousel";
    return safe + "-" + String(index + 1).padStart(2, "0") + "." + (format === "jpeg" ? "jpg" : format);
  }
  return { clamp, suggest, frame, tile, draw, exporter, name };
})();
if (typeof module !== "undefined") module.exports = Carousel;
