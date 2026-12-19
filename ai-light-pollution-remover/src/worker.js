"use strict";
function glowWorker(root) {
  const E = glowEngine(glowWeights()),
    codec = glowCodec(),
    clamp = (x) => Math.min(65535, Math.max(0, x));
  let frame, maskKey, mask, fitKey, fit, aiKey, skyData;
  let session;
  async function sky({ image, base, runtime, exposure }) {
    if (!session) {
      postMessage({ phase: "Loading sky detector · 55 MB on first use" });
      importScripts(runtime + "ort.wasm.min.js");
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      ort.env.wasm.simd = true;
      ort.env.wasm.wasmPaths = runtime;
      const r = await fetch(base + "vendor/skyseg-u8.onnx", {
        credentials: "omit",
        cache: "force-cache",
      });
      if (!r.ok) throw Error("Sky model unavailable. Use the horizon or brush.");
      const bytes = await r.arrayBuffer();
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (x) =>
        x.toString(16).padStart(2, "0"),
      ).join("");
      if (hash !== "a0cd515e2895f3cb6b1f57efbade3415a3872efffc80ea5c7e55d4b80ecbc0c9")
        throw Error("Sky model integrity check failed.");
      session = await ort.InferenceSession.create(new Uint8Array(bytes), {
        executionProviders: ["wasm"],
      });
    }
    postMessage({ phase: "Analyzing the horizon on this device…" });
    const n = 320 * 320,
      d = new Float32Array(n * 3),
      avg = [0.485, 0.456, 0.406],
      std = [0.229, 0.224, 0.225];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 3; j++)
        d[n * j + i] = (Math.min(1, (image[4 * i + j] * 2 ** exposure) / 255) - avg[j]) / std[j];
    const outputs = await session.run(
      { [session.inputNames[0]]: new ort.Tensor("float32", d, [1, 3, 320, 320]) },
      [session.outputNames[0]],
    );
    const mask = Uint8ClampedArray.from(outputs[session.outputNames[0]].data, (v) => 255 * v);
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

  // The example repeatedly samples the same lattice coordinates.
  const lattice = new Float64Array(460 * 360).fill(NaN);
  function field(x, y) {
    const id = (y + 40) * 460 + (x + 40);
    if (Number.isFinite(lattice[id])) return lattice[id];
    const k = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return (lattice[id] = k - Math.floor(k));
  }
  function noise(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j;
    return (
      (field(i, j) * (1 - u) + field(i + 1, j) * u) * (1 - v) +
      (field(i, j + 1) * (1 - u) + field(i + 1, j + 1) * u) * v
    );
  }
  function ridge(x, h) {
    return (
      h *
      (0.81 +
        0.038 * Math.sin(x / 82) +
        0.032 * Math.sin(x / 39) +
        0.037 * noise(x / 20, 1) +
        0.012 * noise(x / 3, 0))
    );
  }

  function demo(index, w = 1080, h = 720) {
    let seed = 3938201;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const data = new Uint16Array(w * h * 3),
      a = (index - 4) * 0.0021,
      c = Math.cos(a),
      s = Math.sin(a),
      dx = (index - 4) * 3.3,
      dy = (index - 4) * 0.95;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const X = (x - dx) * c + (y - dy) * s,
          Y = (y - dy) * c - (x - dx) * s,
          off = X + 0.79 * Y - w * 0.8;
        const v = y / h,
          k =
            0.5 * noise(X / 85, Y / 85) +
            0.26 * noise(X / 28, Y / 28) +
            0.15 * noise(X / 11, Y / 11) +
            0.09 * noise(X / 3, Y / 3);
        const band =
          Math.exp(-(off * off) / 17500) *
          k *
          k *
          200 *
          (1 - 0.85 * Math.exp(-((off + 33 * Math.sin(Y / 58) + 40 * k) ** 2) / 690));
        const glow = 17 + 64 * v * v + 29 * v * (1 - x / w),
          j = (y * w + x) * 3;
        data[j] = clamp((6 + glow * 1.48 + band) * 257);
        data[j + 1] = clamp((12 + glow + band * 0.88) * 257);
        data[j + 2] = clamp((27 + glow * 0.5 + band * 0.96) * 257);
      }
    for (let i = 0; i < 6400; i++) {
      const X = random() * (w + 60) - 30,
        Y = random() * h,
        x = X * c - Y * s + dx,
        y = Y * c + X * s + dy;
      const p = random() ** 5,
        lum = (0.08 + p) * 58000,
        r = 0.39 + 0.64 * p,
        t = random() - 0.5;
      for (let v = Math.round(y) - 3; v <= y + 3; v++)
        for (let u = Math.round(x) - 3; u <= x + 3; u++)
          if (u >= 0 && v >= 0 && u < w && v < h) {
            const j = (v * w + u) * 3,
              q = lum * Math.exp(-((u - x) ** 2 + (v - y) ** 2) / (2 * r * r));
            for (let b = 0; b < 3; b++) data[j + b] = clamp(data[j + b] + q * (1 + (1 - b) * t));
          }
    }
    seed += index * 982913;
    for (let x = 0; x < w; x++) {
      const horizon = ridge(x, h);
      for (let y = 0; y < h; y++) {
        const j = (y * w + x) * 3,
          trail = index === 4 && x > 120 && x < w * 0.74 && Math.abs(y - 86 - x * 0.41) < 1.25;
        const grain = (random() + random() + random() - 1.5) * 4400;
        for (let b = 0; b < 3; b++) {
          const v = y >= horizon ? (6 + b * 5) * 257 : data[j + b] + (trail ? 32000 : 0);
          data[j + b] = clamp(v + grain + (random() - 0.5) * 4100);
        }
      }
    }
    return data;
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
    frame = mask = fit = maskKey = fitKey = aiKey = skyData = null;
    if (!file) {
      frame = rgba16({ src: demo(3), w: 1080, h: 720, format: "Simulated RGB16", demo: true });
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
    const width = frame.w,
      height = frame.h,
      ratio = Math.min(1, 1536 / Math.max(width, height));
    const w = Math.max(1, Math.round(width * ratio)),
      h = Math.max(1, Math.round(height * ratio));
    const layer = new OffscreenCanvas(w, h),
      g = layer.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "black";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "white";
    if (o.ai) {
      const tiny = new OffscreenCanvas(320, 320),
        b = tiny.getContext("2d"),
        pixels = b.createImageData(320, 320);
      for (let i = 0; i < skyData.length; i++) {
        pixels.data[4 * i] = skyData[i];
        pixels.data[4 * i + 3] = 255;
      }
      b.putImageData(pixels, 0, 0);
      const edge = Math.round((h * o.edge) / 100);
      if (edge > 0) g.fillRect(0, 0, w, edge);
      g.drawImage(tiny, 0, edge, w, h);
    } else if (o.ridge) {
      for (let x = 0; x < w; x++) g.fillRect(x, 0, 1, ridge(x, h));
    } else g.fillRect(0, 0, w, Math.round((h * o.horizon) / 100));
    function paint(exclusion) {
      for (const s of o.strokes) {
        if (exclusion !== (s.mode === "exclude")) continue;
        g.strokeStyle = s.mode === "protect" ? "black" : "white";
        g.lineJoin = g.lineCap = "round";
        g.lineWidth = 2 * s.radius * Math.min(w, h);
        g.beginPath();
        g.moveTo(s.points[0] * w, s.points[1] * h);
        for (let j = 2; j < s.points.length; j += 2) g.lineTo(s.points[j] * w, s.points[j + 1] * h);
        g.stroke();
      }
      const pixels = g.getImageData(0, 0, w, h).data,
        res = new Uint8Array(w * h);
      for (let i = 0; i < res.length; i++) res[i] = pixels[4 * i];
      return res;
    }
    const sky = paint(false);
    let exclude;
    if (o.strokes.some((s) => s.mode === "exclude")) {
      g.fillStyle = "black";
      g.fillRect(0, 0, w, h);
      exclude = paint(true);
    }
    const radius = Math.round((Math.min(w, h) * o.feather) / 100);
    if (radius) {
      const temp = new Uint8Array(w * h);
      for (const [a, z, n, m, dx, dy] of [
        [sky, temp, w, h, 1, w],
        [temp, sky, h, w, w, 1],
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
    return { sky, exclude, w, h };
  }
  async function prepare(o) {
    if (o.ai && aiKey !== o.skyEV) {
      try {
        skyData = await sky({
          image: modelInput(),
          base: root + "star-trail-stacking/",
          runtime: root + "bg-remover/vendor/",
          exposure: o.skyEV,
        });
        aiKey = o.skyEV;
      } catch (e) {
        throw Error("Sky detection failed. " + e.message);
      }
    }
    const key = JSON.stringify([o.ai, o.ridge, o.skyEV, o.horizon, o.edge, o.feather, o.strokes]);
    if (maskKey !== key) {
      mask = makeMask(o);
      maskKey = key;
      fitKey = null;
    }
    const settings = JSON.stringify([o.pins, o.mode, o.protect, o.smooth, o.density]);
    if (settings !== fitKey) {
      fit = E.estimate(frame, mask, o);
      fitKey = settings;
    }
  }
  async function exportFile(o, layer) {
    const wide = o.format === "png16";
    const { data, width, height } = E.render(frame, mask, fit, o, { save: true, wide, layer });
    if (wide || o.format === "png") return codec.encode(data, width, height);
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
      const res = E.render(frame, mask, fit, o, { layer, whole: m.whole, limit: m.limit });
      const samples = fit.samples.map((s) => [s.x, s.y, s.weight, !!s.pin]);
      postMessage({ ...res, samples, weak: fit.weak, mask: m.showMask ? mask : null }, [
        res.original.buffer,
        res.data.buffer,
      ]);
    } catch (e) {
      postMessage({ error: e.message || "Processing failed. Try a smaller image." });
    }
  };
}
