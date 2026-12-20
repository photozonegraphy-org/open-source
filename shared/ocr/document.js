"use strict";
class DocumentReader {
  constructor(base, progress) {
    this.base = base;
    this.progress = progress;
  }
  release() {
    this.worker?.terminate();
    this.worker = null;
    this.fail?.(Error("Canceled."));
  }
  send(data, transfer = []) {
    return new Promise((ok, fail) => {
      const timer = setTimeout(() => {
        this.fail(Error("Document analysis timed out. Select a smaller region or choose Fast."));
        this.release();
      }, 180000);
      const done = () => {
        clearTimeout(timer);
        this.fail = null;
      };
      this.fail = (e) => {
        done();
        fail(e);
      };
      this.worker.onerror = (e) =>
        this.fail?.(Error(e.message || "Could not load document analysis. Try Fast or Best."));
      this.worker.onmessage = ({ data }) => {
        if (data.label) {
          this.progress(data.label);
          return;
        }
        if (data.error) {
          this.fail(Error(data.error));
          return;
        }
        done();
        ok(data.result);
      };
      try {
        this.worker.postMessage(data, transfer);
      } catch (e) {
        this.fail(e);
      }
    });
  }
  async prepare() {
    if (this.worker) return;
    if (!window.OffscreenCanvas) throw Error("This browser needs OffscreenCanvas. Choose Fast or Best.");
    const url = URL.createObjectURL(
      new Blob(["importScripts(" + JSON.stringify(this.base + "document-worker.js?v=2") + ")"], {
        type: "text/javascript",
      }),
    );
    try {
      this.worker = new Worker(url);
      await this.send({ base: this.base });
    } catch (e) {
      this.release();
      throw e;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async read(canvas, layout, frame = null) {
    const image = await createImageBitmap(canvas);
    if (!this.worker) {
      image.close();
      throw Error("Reading canceled.");
    }
    return this.send({ image, layout, frame }, frame ? [image, frame.mask.buffer] : [image]);
  }
}
// Mask only connected ink belonging to a large perimeter ornament. Keep the
// interior, white gaps and anything printed outside the frame (e.g. footnotes).
function frameMask(canvas, erase = false) {
  const scale = Math.min(1, 1560 / Math.max(canvas.width, canvas.height));
  const w = Math.round(canvas.width * scale),
    h = Math.round(canvas.height * scale);
  if (w < 120 || h < 120) return false;
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const ctx = el.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const image = ctx.getImageData(0, 0, w, h),
    p = image.data;
  const ink = new Uint8Array(w * h),
    mask = new Uint8Array(w * h);
  let paper = 0,
    count = 0;
  for (let i = 0; i < p.length; i += 64) {
    paper += p[i] + 2 * p[i + 1] + p[i + 2];
    count++;
  }
  const threshold = Math.min(838, paper / count - 124);
  if (threshold < 420) return false;
  for (let i = 0; i < ink.length; i++) ink[i] = p[4 * i] + 2 * p[4 * i + 1] + p[4 * i + 2] < threshold;
  const queue = new Int32Array(w * h),
    offsets = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  const band = Math.min(w, h) * 0.081;
  let found = false;
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue;
    let head = 0,
      n = 1,
      x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0;
    ink[i] = 0;
    queue[0] = i;
    while (head < n) {
      const j = queue[head++],
        x = j % w,
        y = (j - x) / w;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (const d of offsets) {
        const k = j + d;
        if (ink[k] && Math.abs((k % w) - x) <= 1) {
          ink[k] = 0;
          queue[n++] = k;
        }
      }
    }
    if (n < Math.min(w, h) * 0.6) continue;
    const wide = x1 - x0 > 0.63 * w,
      tall = y1 - y0 > 0.63 * h;
    const strip =
      (wide && y1 - y0 < band && (y1 < 0.17 * h || y0 > 0.83 * h)) ||
      (tall && x1 - x0 < band && (x1 < 0.17 * w || x0 > 0.83 * w));
    if (!strip && !(wide && tall)) continue;
    // A table or photo has too much interior ink. A single rule is not a decorative band.
    if (strip && n < 2.6 * Math.max(x1 - x0, y1 - y0)) continue;
    let interior = 0;
    if (!strip)
      for (let j = 0; j < n; j++) {
        const k = queue[j],
          x = k % w,
          y = (k - x) / w;
        if (Math.min(x - x0, x1 - x, y - y0, y1 - y) > band) interior++;
      }
    if (interior > n * 0.08) continue;
    for (let j = 0; j < n; j++) {
      const k = queue[j],
        x = k % w,
        y = (k - x) / w;
      if (!strip && Math.min(x - x0, x1 - x, y - y0, y1 - y) > band) continue;
      for (let t = Math.max(0, y - 2); t <= Math.min(h - 1, y + 2); t++)
        mask.fill(1, t * w + Math.max(0, x - 2), t * w + Math.min(w, x + 3));
    }
    found = true;
  }
  if (!found) return false;
  if (!erase) return { mask, w, h };
  p.fill(255);
  for (let i = 0; i < mask.length; i++) if (!mask[i]) p[i * 4 + 3] = 0;
  ctx.putImageData(image, 0, 0);
  const dst = canvas.getContext("2d");
  dst.save();
  dst.resetTransform();
  dst.drawImage(el, 0, 0, canvas.width, canvas.height);
  dst.restore();
  return true;
}
