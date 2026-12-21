"use strict";
const Exposure = (() => {
  const clock = (t) => {
    let ms = Math.round(t * 1000);
    const pad = (n) => String(Math.floor(n)).padStart(2, "0");
    return (
      pad(ms / 3600000) +
      ":" +
      pad((ms / 60000) % 60) +
      ":" +
      pad((ms / 1000) % 60) +
      "." +
      String(ms % 1000).padStart(3, "0")
    );
  };
  // A packet iterator returns decode order. The scrubber follows presentation order.
  function timeline(times) {
    const pts = Float64Array.from(times).sort();
    if (!pts.length) throw Error("No frames found.");
    for (let i = 0; i < pts.length; i++)
      if (!Number.isFinite(pts[i]) || pts[i] === pts[i - 1])
        throw Error("Ambiguous video timestamps. Try remuxing the clip.");
    return pts;
  }
  function locate(pts, elapsed) {
    let lo = 0,
      hi = pts.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid] - pts[0] <= elapsed + 1e-7) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const linear = Float32Array.from({ length: 256 }, (_, i) => {
    const x = i / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  const srgb = Uint8ClampedArray.from({ length: 65536 }, (_, i) => {
    const x = i / 65535;
    return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
  });
  function plan(pts, end, start, stop, limit) {
    if (!(
      Number.isInteger(start) &&
      Number.isInteger(stop) &&
      Number.isInteger(limit) &&
      limit >= 2 &&
      limit <= 240 &&
      start >= 0 &&
      stop < pts.length &&
      stop > start
    ))
      throw Error("Select at least two frames.");
    const count = Math.min(limit, stop - start + 1);
    const at = (k) => start + Math.round((k * (stop - start)) / (count - 1));
    // Assign contiguous groups of source frame durations to the closest retained index.
    const cut = (k) => (k === 0 ? start : k === count ? stop + 1 : Math.floor((at(k - 1) + at(k)) / 2) + 1);
    const time = (i) => pts[i] ?? end;
    const span = time(stop + 1) - time(start);
    return Array.from({ length: count }, (_, k) => {
      const i = at(k),
        gap = pts[i + 1] - pts[i];
      const weight = (time(cut(k + 1)) - time(cut(k))) / span;
      if (!(weight > 0)) throw Error("Invalid frame timing.");
      return { i, weight, t: pts[i] + (gap > 0 ? Math.min(0.0001, gap / 4) : 0.000001) };
    });
  }
  class Stack {
    constructor(size, mode) {
      this.mode = mode;
      this.average = mode === "mean" || mode === "linear";
      this.values = this.average ? new Float32Array(size) : new Uint8ClampedArray(size);
      this.count = 0;
    }
    add(pixels, weight) {
      const v = this.values,
        mode = this.mode;
      if (v.length !== pixels.length) throw Error("Changing frame dimensions are unsupported.");
      if (this.average) {
        const useCurve = mode === "linear";
        for (let i = 0; i < v.length; i++) v[i] += weight * (useCurve ? linear[pixels[i]] : pixels[i]);
      } else if (!this.count) v.set(pixels);
      else if (mode === "max") {
        for (let i = 0; i < v.length; i++) if (v[i] < pixels[i]) v[i] = pixels[i];
      } else {
        const sign = mode === "dark" ? -1 : 1;
        for (let i = 0; i < v.length; i += 4) {
          const delta =
            54 * (pixels[i] - v[i]) + 183 * (pixels[i + 1] - v[i + 1]) + 19 * (pixels[i + 2] - v[i + 2]);
          if (delta * sign > 0) {
            v[i] = pixels[i];
            v[i + 1] = pixels[i + 1];
            v[i + 2] = pixels[i + 2];
          }
        }
      }
      this.count++;
    }
    finish() {
      if (!this.count) throw Error("No frames decoded.");
      if (!this.average) return this.values;
      const out = new Uint8ClampedArray(this.values.length);
      if (this.mode === "linear") {
        for (let i = 0; i < out.length; i++)
          out[i] = srgb[clamp(Math.round(this.values[i] * 65535), 0, 65535)];
      } else out.set(this.values);
      return out;
    }
  }
  // Blend against the chosen reference frame. Feather inward so the mask cannot affect its surroundings.
  function compose(
    { base, stack, width, height },
    { amount, ev, saturation, threshold, box, feather },
    out = new Uint8ClampedArray(base.length),
  ) {
    const gain = 2 ** ev,
      mix = amount / 100,
      sat = saturation / 100;
    const edge =
      box &&
      Math.min(
        feather * 0.01 * Math.min(width, height),
        0.5 * (box.x1 - box.x0) * width,
        0.5 * (box.y1 - box.y0) * height,
      );
    for (let p = 0; p < out.length; p += 4) {
      let f = mix;
      if (box) {
        const x = ((p / 4) % width) + 0.5,
          y = Math.floor(p / 4 / width) + 0.5;
        const d = Math.min(x - box.x0 * width, box.x1 * width - x, y - box.y0 * height, box.y1 * height - y);
        if (d >= 0) f *= edge > 0 ? 1 - Math.min(1, d / edge) : 0;
      }
      if (threshold) {
        const diff = Math.max(
          Math.abs(stack[p] - base[p]),
          Math.abs(stack[p + 1] - base[p + 1]),
          Math.abs(stack[p + 2] - base[p + 2]),
        );
        f *= clamp((diff - threshold) / 12, 0, 1);
      }
      const r = base[p] + (stack[p] - base[p]) * f,
        g = base[p + 1] + (stack[p + 1] - base[p + 1]) * f,
        b = base[p + 2] + (stack[p + 2] - base[p + 2]) * f;
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      for (let j = 0; j < 3; j++) {
        const val = y + ((j === 0 ? r : j === 1 ? g : b) - y) * sat;
        out[p + j] = ev
          ? srgb[clamp(Math.round(linear[clamp(Math.round(val), 0, 255)] * gain * 65535), 0, 65535)]
          : val;
      }
      out[p + 3] = 255;
    }
    return out;
  }
  return { clock, locate, timeline, plan, Stack, compose, clamp };
})();
if (typeof module !== "undefined") module.exports = Exposure;
