"use strict";
function photoWorker() {
  const E = photoGeometry();
  let source, small;
  function canvas(w, h) {
    const c = new OffscreenCanvas(w, h);
    return c.getContext("2d", { willReadFrequently: true });
  }
  function check(bitmap) {
    const { width: w, height: h } = bitmap;
    if (Math.min(w, h) < 12 || Math.max(w, h) > 16000 || w * h > 40000000)
      throw Error("Use an image from 12 px up to 40 MP and 16,000 px per side.");
  }
  function locate(proxy, w, h, options) {
    const { bg, quads } = E.detect(proxy, options);
    const frames = quads.map((q) =>
      E.scale(q, w / proxy.width, h / proxy.height).map(([x, y]) => [E.clamp(x, 0, w), E.clamp(y, 0, h)]),
    );
    return { bg, frames: frames.filter((q) => E.valid(q, w, h)) };
  }
  async function action(m) {
    if (m.op === "load") {
      const input = m.file ? await createImageBitmap(m.file) : m.bitmap;
      try {
        check(input);
        const { width: w, height: h } = input;
        const z = Math.min(1, 1440 / Math.max(w, h));
        const ctx = canvas(Math.round(w * z), Math.round(h * z));
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(input, 0, 0, ctx.canvas.width, ctx.canvas.height);
        const proxy = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
        const found = locate(proxy, w, h, m.settings);
        const big = canvas(w, h);
        big.drawImage(input, 0, 0);
        const pixels = big.getImageData(0, 0, w, h);
        big.canvas.width = 1;
        source = pixels;
        small = proxy;
        return { ...found, bitmap: input };
      } catch (e) {
        input.close();
        throw e;
      }
    }
    if (!source) throw Error("Open an image first.");
    if (m.op === "snap") return { match: E.snap(source, m.q) };
    if (m.op === "detect") return locate(small, source.width, source.height, m.settings);
    const preview = m.op === "preview";
    const { width, height, data } = E.warp(source, m.frame, preview ? m.cap : 0, !preview);
    const ctx = canvas(width, height);
    ctx.putImageData(new ImageData(data, width, height), 0, 0);
    if (preview) return { bitmap: ctx.canvas.transferToImageBitmap() };
    if (m.format === "jpeg") {
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
    }
    const type = "image/" + m.format;
    const blob = await ctx.canvas.convertToBlob({ type, quality: m.quality });
    if (!blob.size || blob.type !== type) throw Error("This encoder is unavailable. Choose PNG or JPEG.");
    return { blob, width, height };
  }
  self.onmessage = async ({ data }) => {
    const id = data.id;
    try {
      const r = await action(data);
      self.postMessage({ id, ...r }, r.bitmap ? [r.bitmap] : []);
    } catch (e) {
      self.postMessage({ id, error: e.message || "Could not process this image." });
    }
  };
}
