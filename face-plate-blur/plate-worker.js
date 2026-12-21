"use strict";
// Detection-only version of PhotoZone shared/ocr/document-worker.js.
// Never recognize or return the characters inside a text region.
window.plateWorker = function plateWorker() {
  let detector;
  function context(w, h) {
    return new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
  }
  async function infer(session, input, w, h) {
    const tensor = new ort.Tensor("float32", input, [1, 3, h, w]);
    const outputs = await session.run({ [session.inputNames[0]]: tensor });
    return outputs[session.outputNames[0]];
  }
  // DB probability map to oriented line regions. Use eight-connected foreground,
  // estimate the center line by regression, then restore the shrunk text margin.
  function regions(data, w, h) {
    const offsets = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1],
      queue = new Int32Array(w * h),
      found = [];
    for (let i = 0; i < data.length; i++) {
      if (!(data[i] > 0.3)) continue;
      let head = 0,
        n = 1,
        sum = data[i],
        left = w,
        right = 0,
        top = h,
        bottom = 0,
        X = 0,
        Y = 0,
        XX = 0,
        XY = 0;
      data[i] = 0;
      queue[0] = i;
      while (head < n) {
        const j = queue[head++],
          x = j % w,
          y = (j - x) / w;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        X += x;
        Y += y;
        XX += x * x;
        XY += x * y;
        for (const delta of offsets) {
          const k = j + delta;
          if (data[k] > 0.3 && Math.abs((k % w) - x) <= 1) {
            sum += data[k];
            data[k] = 0;
            queue[n++] = k;
          }
        }
      }
      const ww = right - left + 1,
        hh = bottom - top + 1;
      if (n < 8 || ww < 3 || hh < 2 || sum / n < 0.54 || hh > ww * 4) continue;
      const slope = ww > hh * 3 ? (n * XY - X * Y) / (n * XX - X * X) : 0;
      const skew = Math.abs(slope) < 0.27 ? slope : 0,
        cx = (left + right + 1) / 2;
      let low = h,
        high = -h;
      for (let j = 0; j < n; j++) {
        const a = queue[j],
          x = a % w,
          y = (a - x) / w - skew * (x + 0.5 - cx);
        low = Math.min(low, y);
        high = Math.max(high, y + 1);
      }
      const thickness = high - low;
      const pad = (0.72 * ww * thickness) / (ww + thickness);
      found.push({
        x: cx / w,
        y: (high + low) / 2 / h,
        width: (ww + 2 * pad) / w,
        height: (thickness + 1.85 * pad) / h,
        skew: (skew * w) / h,
        score: sum / n,
      });
    }
    return found;
  }
  async function detect(image, limit) {
    const scale = Math.min(limit / Math.max(image.width, image.height), 2);
    const round = (n) => Math.max(32, Math.round((n * scale) / 32) * 32);
    const w = round(image.width),
      h = round(image.height),
      n = w * h;
    const ctx = context(w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, w, h);
    const bytes = ctx.getImageData(0, 0, w, h).data,
      input = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      input[i] = (bytes[4 * i + 2] / 255 - 0.485) / 0.229;
      input[i + n] = (bytes[4 * i + 1] / 255 - 0.456) / 0.224;
      input[i + 2 * n] = (bytes[4 * i] / 255 - 0.406) / 0.225;
    }
    const out = await infer(detector, input, w, h);
    const lines = regions(out.data, w, h);
    out.dispose();
    return lines;
  }

  self.onmessage = async ({ data: { root, image } }) => {
    try {
      if (!detector) {
        const runtime = root + "content-aware-fill/vendor/";
        importScripts(runtime + "ort.wasm.min.js");
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.wasmPaths = runtime;
        ort.env.logLevel = "error";
        detector = await ort.InferenceSession.create(root + "shared/ocr/models/paddle/detect.onnx", {
          executionProviders: ["wasm"],
        });
      }
      postMessage({ lines: await detect(image, 960) });
    } catch {
      postMessage({ error: true });
    } finally {
      image.close();
    }
  };
};
