"use strict";
function enhanceWorker(root) {
  const E = enhanceEngine(photoWeights()),
    codec = enhanceCodec(),
    clamp = (x) => Math.min(65535, Math.max(0, x));
  let orientation = E.defaults,
    frame,
    maskKey,
    mask,
    fit,
    aiKey,
    aiData;
  // Adapted from PhotoZone Graphy bg-remover/src/ai.js (MIT).
  let session, loaded;
  async function subject(base, pixels, w, h, model) {
    if (!self.ort) {
      postMessage({ phase: "Loading local AI runtime…" });
      importScripts(base + "ort.wasm.min.js");
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.simd = true;
      ort.env.wasm.wasmPaths = base;
    }
    const portrait = model === "modnet";
    if (!session || loaded !== model) {
      if (session) {
        await session.release();
        session = null;
      }
      postMessage({ phase: portrait ? "Loading portrait model…" : "Loading general model…" });
      const response = await fetch(base + model + ".onnx", { credentials: "omit" });
      if (!response.ok) throw Error("Model download failed.");
      const file = await response.arrayBuffer();
      if (file.byteLength !== (portrait ? 6632188 : 4574861)) throw Error("Incomplete model file.");
      session = await ort.InferenceSession.create(new Uint8Array(file), {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      });
      loaded = model;
    }
    postMessage({ phase: "Finding the subject on this device…" });
    const n = w * h,
      input = new Float32Array(3 * n);
    const mean = portrait ? [0.5, 0.5, 0.5] : [0.485, 0.456, 0.406],
      std = portrait ? [0.5, 0.5, 0.5] : [0.229, 0.224, 0.225];
    let scale = 255;
    if (!portrait) {
      scale = 1;
      for (let p = 0; p < pixels.length; p += 4)
        scale = Math.max(scale, pixels[p], pixels[p + 1], pixels[p + 2]);
    }
    for (let i = 0; i < n; i++)
      for (let c = 0; c < 3; c++) input[c * n + i] = (pixels[4 * i + c] / scale - mean[c]) / std[c];
    const outputs = await session.run(
      { [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, h, w]) },
      [session.outputNames[0]],
    );
    const tensor = outputs[session.outputNames[0]],
      raw = tensor.data;
    let lo = 1,
      hi = 0;
    for (const v of raw) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    if (!Number.isFinite(hi) || hi - lo < 0.001)
      throw Error("No distinct subject found. Try the other model or manual selection.");
    if (portrait) {
      lo = 0;
      hi = 1;
    }
    const mask = new Uint8ClampedArray(raw.length);
    for (let i = 0; i < raw.length; i++) mask[i] = (255 * (raw[i] - lo)) / (hi - lo);
    return mask;
  }
  async function camera(file) {
    const blob = URL.createObjectURL(
      new Blob(["import " + JSON.stringify(root + "image-converter/vendor/raw/worker.js")], {
        type: "text/javascript",
      }),
    );
    const worker = new Worker(blob, { type: "module" });
    function rpc(id, fn, args, transfer = []) {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(Error("Camera decoder timed out"));
        }, 90000);
        worker.onmessage = ({ data }) => {
          clearTimeout(timeout);
          if (data.error) reject(Error(data.error));
          else resolve(data.out);
        };
        worker.onerror = () => {
          clearTimeout(timeout);
          reject(Error("LibRaw could not start"));
        };
        worker.postMessage({ id, fn, args }, transfer);
      });
    }
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      await rpc(
        1,
        "open",
        [
          buf,
          {
            useCameraWb: true,
            useAutoWb: false,
            noAutoBright: true,
            halfSize: false,
            outputBps: 16,
            outputColor: 1,
            bright: 1,
          },
        ],
        [buf.buffer],
      );
      const out = await rpc(2, "imageData", []);
      if (
        !out ||
        out.colors !== 3 ||
        out.bits !== 16 ||
        !out.data ||
        out.data.byteLength !== out.width * out.height * 6
      )
        throw Error("Unsupported RAW layout");
      return {
        w: out.width,
        h: out.height,
        src: new Uint16Array(out.data.buffer, out.data.byteOffset, out.width * out.height * 3),
        format: "LibRaw RGB16",
        rgb: true,
      };
    } finally {
      worker.terminate();
      URL.revokeObjectURL(blob);
    }
  }

  function rgba16(f) {
    const src = new Uint16Array(f.w * f.h * 4);
    for (let i = 0, j = 0; i < f.src.length; i += 3, j += 4) {
      src[j] = f.src[i];
      src[j + 1] = f.src[i + 1];
      src[j + 2] = f.src[i + 2];
      src[j + 3] = 65535;
    }
    return { ...f, src };
  }
  async function open(file) {
    orientation = E.defaults;
    frame = mask = fit = maskKey = aiKey = aiData = null;
    if (!file) {
      const response = await fetch(root + "ai-image-enhancer/assets/chelsea.png", { credentials: "omit" });
      if (!response.ok) throw Error("Example unavailable. Open your own photo.");
      frame = await codec.decode(await response.blob());
      let state = 47;
      function random() {
        return (state = Math.imul(state, 16807) >>> 0) / 4294967296;
      }
      for (let i = 0; i < frame.src.length; i++)
        if (i % 4 !== 3) {
          frame.src[i] = frame.src[i] * 0.58 + (random() + random() + random() - 1.5) * 23;
        }
      frame.format = "Simulated low light + noise";
    } else if (/\.(cr2|cr3|arw|nef|raf|rw2|orf|dng|pef|srw)$/i.test(file.name)) {
      if (file.size > 120000000) throw Error("Camera files must be under 120 MB.");
      postMessage({ phase: "Developing RAW with LibRaw…" });
      const f = await camera(file);
      if (f.w * f.h > 24000000 || Math.max(f.w, f.h) > 16000)
        throw Error("RAW exceeds 24 MP. Develop a smaller copy with Image Converter.");
      frame = rgba16(f);
    } else {
      frame = await codec.decode(file, async (iw, ih, w, h) => true);
    }
    if (Math.min(frame.w, frame.h) < 32) throw Error("Use an image at least 32 pixels on each side.");
    fit = E.estimate(frame);
    postMessage({ loaded: true, w: frame.w, h: frame.h, format: frame.format });
  }
  function modelInput() {
    const { src, w, h } = frame,
      a = new Uint8ClampedArray(320 * 320 * 4),
      unit = src.BYTES_PER_ELEMENT === 2 ? 1 / 257 : 1;
    for (let i = 0; i < 320 * 320; i++) {
      const p =
        4 *
        (Math.floor((((i % 320) + 0.5) * w) / 320) + w * Math.floor(((Math.floor(i / 320) + 0.5) * h) / 320));
      for (let c = 0; c < 3; c++) a[4 * i + c] = src[p + c] * unit;
    }
    return a;
  }
  function makeMask(o) {
    if (!o.ai && !o.strokes.length && !o.invert) return null;
    const width = frame.w,
      height = frame.h,
      ratio = Math.min(1, 2048 / Math.max(width, height));
    const w = Math.max(1, Math.round(width * ratio)),
      h = Math.max(1, Math.round(height * ratio));
    const layer = new OffscreenCanvas(w, h),
      g = layer.getContext("2d", { willReadFrequently: true });
    if (o.ai) {
      const tiny = new OffscreenCanvas(320, 320),
        b = tiny.getContext("2d"),
        pixels = b.createImageData(320, 320);
      for (let i = 0; i < aiData.length; i++) {
        const v = (aiData[i] - 127.5) * (1 + o.edge / 20) + 127.5;
        pixels.data[4 * i] = o.invert ? 255 - v : v;
        pixels.data[4 * i + 3] = 255;
      }
      b.putImageData(pixels, 0, 0);
      g.drawImage(tiny, 0, 0, w, h);
    } else {
      g.fillStyle = o.invert ? "black" : "white";
      g.fillRect(0, 0, w, h);
    }
    for (const s of o.strokes) {
      g.strokeStyle = s.mode === "protect" ? "black" : "white";
      g.lineJoin = g.lineCap = "round";
      g.lineWidth = 2 * s.radius * Math.min(w, h);
      g.beginPath();
      g.moveTo(s.points[0] * w, s.points[1] * h);
      for (let j = 2; j < s.points.length; j += 2) g.lineTo(s.points[j] * w, s.points[j + 1] * h);
      g.stroke();
    }
    const pixels = g.getImageData(0, 0, w, h).data,
      values = new Uint8Array(w * h);
    for (let i = 0; i < values.length; i++) values[i] = pixels[4 * i];
    const radius = Math.round((Math.min(w, h) * o.feather) / 100);
    if (radius) {
      const temp = new Uint8Array(w * h);
      for (const [a, z, n, m, dx, dy] of [
        [values, temp, w, h, 1, w],
        [temp, values, h, w, w, 1],
      ]) {
        for (let j = 0; j < m; j++) {
          const k = j * dy;
          let sum = radius * a[k];
          for (let i = 0; i <= radius; i++) sum += a[k + Math.min(n - 1, i) * dx];
          for (let i = 0; i < n; i++) {
            z[k + i * dx] = Math.round(sum / (radius * 2 + 1));
            sum += a[k + Math.min(n - 1, i + radius + 1) * dx] - a[k + Math.max(0, i - radius) * dx];
          }
        }
      }
    }
    return { values, w, h };
  }
  async function prepare(o) {
    if (o.turn !== orientation.turn || o.mirror !== orientation.mirror) {
      frame = E.reorient(frame, orientation, o);
      orientation = { turn: o.turn, mirror: o.mirror };
      fit = E.estimate(frame);
      maskKey = aiKey = null;
    }
    if (o.ai && aiKey !== o.model) {
      try {
        aiData = await subject(root + "bg-remover/vendor/", modelInput(), 320, 320, o.model);
        if (aiData.length !== 320 * 320) throw Error("Unexpected mask shape.");
        aiKey = o.model;
      } catch (e) {
        throw Error("Subject detection failed. " + e.message);
      }
    }
    const key = JSON.stringify([o.ai, o.model, o.invert, o.edge, o.feather, o.strokes]);
    if (maskKey !== key) {
      mask = makeMask(o);
      maskKey = key;
    }
  }
  async function exportFile(o, layer) {
    const wide = o.format === "png16";
    const { data, width, height } = E.render(frame, mask, fit, o, { save: true, wide, layer });
    if (wide || o.format === "png") return codec.encode(data, width, height);
    return compress(data, width, height, o);
  }
  async function compress(data, width, height, o) {
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
    const type = o.format === "jpg" ? "image/jpeg" : "image/webp";
    const file = await canvas.convertToBlob({ type, quality: o.quality / 100 });
    if (file.type !== type) throw Error("This browser cannot encode " + type + ". Choose PNG.");
    return file;
  }
  self.onmessage = async ({ data: m }) => {
    try {
      if (m.action === "open") return await open(m.file);
      const { o, layer } = m;
      await prepare(o);
      if (m.action === "export") {
        const blob = await exportFile(o, layer);
        postMessage({ blob });
        return;
      }
      const res = E.render(frame, mask, fit, o, { layer, whole: m.whole, limit: m.limit, tile: m.tile });
      if (!m.whole && !m.fast && layer === "result" && !o.format.startsWith("png")) {
        const blob = await compress(res.data, res.width, res.height, o);
        const bitmap = await createImageBitmap(blob);
        const ctx = new OffscreenCanvas(res.width, res.height).getContext("2d");
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        res.data = ctx.getImageData(0, 0, res.width, res.height).data;
        res.bytes = blob.size;
        res.hist.fill(0);
        let visible = 0,
          delta = 0,
          clipped = 0;
        for (let i = 0; i < res.data.length; i += 4) {
          if (!res.data[i + 3]) continue;
          const l = (a) => Math.round(0.22 * a[i] + 0.71 * a[i + 1] + 0.07 * a[i + 2]);
          const v = l(res.data);
          res.hist[v]++;
          visible++;
          delta += l(res.original) - v;
          if (v === 0 || v === 255) clipped++;
        }
        res.delta = delta / (visible || 1);
        res.clipped = clipped / (visible || 1);
      }
      postMessage({ ...res, noise: fit.noise, mask: m.showMask ? mask : null }, [
        res.original.buffer,
        res.data.buffer,
      ]);
    } catch (e) {
      postMessage({ error: e.message || "Processing failed. Try a smaller image." });
    }
  };
}
