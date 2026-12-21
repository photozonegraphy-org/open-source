"use strict";
const MultiSize = (() => {
  const presets = [
    ["Web gallery", 2048, 2048, "fit"],
    ["Square", 1080, 1080],
    ["Portrait", 1080, 1350],
    ["Story", 1080, 1920],
    ["Wide", 1920, 1080],
    ["Link preview", 1200, 630],
    ["Thumbnail", 480, 480],
    ["Portfolio", 2560, 2560, "fit"],
    ["Landscape", 1800, 1200],
    ["Headshot", 1200, 1500],
    ["Wallpaper", 3840, 2160],
    ["Profile", 800, 800],
    ["Email", 1200, 1200, "fit"],
    ["Print 4 × 6", 1200, 1800],
    ["Print 5 × 7", 1500, 2100],
    ["Print 8 × 10", 2400, 3000],
    ["Square mat", 1600, 1600, "pad"],
    ["Custom", 1600, 900],
  ].map(([name, w, h, mode = "crop"]) => ({
    name,
    w,
    h,
    mode,
    format: "jpeg",
    quality: 90,
    background: "#ffffff",
    alpha: false,
    upscale: false,
  }));
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  function valid(p) {
    return (
      p &&
      typeof p.name === "string" &&
      p.name.length <= 40 &&
      [p.w, p.h].every((v) => Number.isInteger(v) && v >= 1 && v <= 8192) &&
      p.w * p.h <= 16000000 &&
      ["fit", "crop", "pad"].includes(p.mode) &&
      ["jpeg", "png", "webp"].includes(p.format) &&
      Number.isInteger(p.quality) &&
      p.quality >= 1 &&
      p.quality <= 100 &&
      /^#[a-f0-9]{6}$/i.test(p.background) &&
      ["alpha", "upscale"].every((k) => typeof p[k] === "boolean")
    );
  }
  function frame(width, height, p, focus = { x: 0.5, y: 0.5, zoom: 1 }) {
    if (!valid(p) || !(width > 0 && height > 0))
      throw Error("Use dimensions of 1–8,192 px, up to 16 megapixels per version.");
    let { w, h } = p;
    let x = 0,
      y = 0,
      sw = width,
      sh = height,
      dx = 0,
      dy = 0,
      dw = w,
      dh = h;
    if (p.mode === "crop") {
      const scale = Math.max(w / width, h / height) * focus.zoom;
      sw = Math.min(width, w / scale);
      sh = Math.min(height, h / scale);
      x = clamp(focus.x * width - sw / 2, 0, width - sw);
      y = clamp(focus.y * height - sh / 2, 0, height - sh);
    } else {
      const scale = Math.min(w / width, h / height, p.upscale ? Infinity : 1);
      dw = Math.max(1, Math.round(width * scale));
      dh = Math.max(1, Math.round(height * scale));
      if (p.mode === "fit") {
        w = dw;
        h = dh;
      } else {
        dx = Math.floor((w - dw) / 2);
        dy = Math.floor((h - dh) / 2);
      }
    }
    return { w, h, x, y, sw, sh, dx, dy, dw, dh, enlarged: dw > sw + 0.001 || dh > sh + 0.001 };
  }
  function draw(canvas, image, p, f, cap = Infinity) {
    const scale = Math.min(1, cap / Math.max(f.w, f.h));
    canvas.width = Math.max(1, Math.round(f.w * scale));
    canvas.height = Math.max(1, Math.round(f.h * scale));
    const ctx = canvas.getContext("2d");
    ctx.scale(canvas.width / f.w, canvas.height / f.h);
    ctx.imageSmoothingQuality = "high";
    if (p.format === "jpeg" || !p.alpha) {
      ctx.fillStyle = p.background;
      ctx.fillRect(0, 0, f.w, f.h);
    }
    ctx.drawImage(image, f.x, f.y, f.sw, f.sh, f.dx, f.dy, f.dw, f.dh);
  }
  function encode(image, p, f) {
    const canvas = document.createElement("canvas");
    draw(canvas, image, p, f);
    const type = "image/" + p.format;
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => {
          canvas.width = canvas.height = 1;
          if (blob?.type === type) resolve(blob);
          else
            reject(
              Error("Could not encode " + p.format.toUpperCase() + ". Try a smaller size or another format."),
            );
        },
        type,
        p.quality / 100,
      ),
    );
  }
  function clean(name) {
    return (
      [
        ...name
          .normalize("NFC")
          .replace(/[\x00-\x1f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]+/g, "-")
          .trim()
          .replace(/\s+/g, "-"),
      ]
        .slice(0, 38)
        .join("")
        .replace(/^[.]+|[.]+$/g, "") || "Photo"
    );
  }
  function filename(file, p, f, index, version, job) {
    const num = (i) => String(i + 1).padStart(2, "0");
    const folder = num(version) + "-" + clean(p.name);
    const stem = job.trim() ? clean(job) : clean(file.replace(/\.[^.]*$/, ""));
    return (
      folder +
      "/" +
      num(index) +
      "-" +
      stem +
      "-" +
      num(version) +
      "-" +
      f.w +
      "x" +
      f.h +
      "." +
      (p.format === "jpeg" ? "jpg" : p.format)
    );
  }
  return { presets, valid, frame, draw, encode, filename, clamp };
})();
if (typeof module !== "undefined") module.exports = MultiSize;
