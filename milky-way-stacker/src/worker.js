"use strict";
function milkyWorker(root) {
  const E = milkyEngine(),
    codec = milkyCodec(),
    phase = (phase) => postMessage({ phase });
  let session;
  async function sky({ image, base, runtime, exposure, index }) {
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
    postMessage({ mask, ref: index }, [mask.buffer]);
  }

  let frames = [],
    w,
    h,
    sourceW,
    sourceH,
    format,
    ref,
    result,
    mask,
    plane,
    matching,
    interrupted = false;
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
  function dimensions(iw, ih, opt) {
    if (w) {
      if (iw !== sourceW || ih !== sourceH)
        throw Error("Every exposure and calibration frame must have identical dimensions.");
      return;
    }
    sourceW = iw;
    sourceH = ih;
    if (iw * ih > 64000000 || Math.min(iw, ih) < 48 || Math.max(iw, ih) > 16000)
      throw Error("Choose source frames from 48 px up to 64 MP.");
    const ratio = Math.min(
      1,
      Math.sqrt(Math.min(8000000, 36000000 / opt.lights.length) / (iw * ih)),
      (opt.limit || 6000) / Math.max(iw, ih),
    );
    if (opt.limit === -1) {
      if (iw * ih > Math.min(8000000, 36000000 / opt.lights.length) || Math.max(iw, ih) > 6000)
        throw Error("Original exceeds the working limit. Select Auto or reduce the frame count.");
      w = iw;
      h = ih;
    } else {
      w = Math.floor(iw * ratio);
      h = Math.floor(ih * ratio);
    }
    if (Math.min(w, h) < 32) throw Error("Working image is too narrow.");
  }
  // Area-average 16-bit data without an intermediate 8-bit canvas.
  function convert({ src, w: iw, h: ih, rgb }) {
    const data = new Uint16Array(w * h * 3),
      stride = rgb ? 3 : 4,
      scale = src.BYTES_PER_ELEMENT === 2 ? 1 : 257;
    if (iw === w && ih === h) {
      for (let i = 0, j = 0; i < src.length; i += stride) {
        const a = rgb ? 1 : (src[i + 3] * scale) / 65535;
        for (let c = 0; c < 3; c++) data[j++] = Math.round(src[i + c] * scale * a);
      }
      return data;
    }
    const sx = iw / w,
      sy = ih / h;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const x0 = x * sx,
          x1 = Math.min(iw, (x + 1) * sx),
          y0 = y * sy,
          y1 = Math.min(ih, (y + 1) * sy);
        let r = 0,
          g = 0,
          b = 0;
        for (let v = Math.floor(y0); v < y1; v++)
          for (let u = Math.floor(x0); u < x1; u++) {
            const p = (v * iw + u) * stride,
              a =
                (((Math.min(u + 1, x1) - Math.max(u, x0)) * (Math.min(v + 1, y1) - Math.max(v, y0)) * scale) /
                  (sx * sy)) *
                (rgb ? 1 : (src[p + 3] * scale) / 65535);
            r += src[p] * a;
            g += src[p + 1] * a;
            b += src[p + 2] * a;
          }
        const j = (y * w + x) * 3;
        data[j] = Math.round(r);
        data[j + 1] = Math.round(g);
        data[j + 2] = Math.round(b);
      }
    return data;
  }
  async function decode(file, opt) {
    try {
      if (!file.size || file.size > 120000000) throw Error("File must be between 1 byte and 120 MB.");
      const header = new Uint8Array(await file.slice(0, 32).arrayBuffer());
      let frame;
      if (/\.(cr2|cr3|dng|nef|arw|raf|rw2|orf|pef|srw)$/i.test(file.name)) frame = await camera(file);
      else if (
        (header[0] === 137 && header[24] === 16) ||
        String.fromCharCode(...header.slice(0, 8)) === "SIMPLE  "
      )
        frame = await codec.decode(file);
      else {
        if (!(
          (header[0] === 255 && header[1] === 216) ||
          header[0] === 137 ||
          String.fromCharCode(...header.slice(8, 12)) === "WEBP"
        ))
          throw Error("Unsupported format.");
        const image = await createImageBitmap(file);
        try {
          dimensions(image.width, image.height, opt);
          const ctx = new OffscreenCanvas(w, h).getContext("2d");
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(image, 0, 0, w, h);
          frame = { src: ctx.getImageData(0, 0, w, h).data, w, h, format: "Browser RGB8" };
        } finally {
          image.close();
        }
      }
      if (frame.format !== "Browser RGB8") dimensions(frame.w, frame.h, opt);
      if (format && format !== frame.format)
        throw Error("Use a consistent file type and bit depth across the sequence.");
      format = frame.format;
      return convert(frame);
    } catch (e) {
      throw Error(file.name + " · " + e.message);
    }
  }
  async function master(list, opt, key) {
    if (!list.length) return null;
    let sum;
    for (let i = 0; i < list.length; i++) {
      phase("Combining " + key + " · " + (i + 1) + " / " + list.length);
      const data = await decode(list[i], opt);
      if (!sum) sum = new Float32Array(data.length);
      for (let j = 0; j < data.length; j++) sum[j] += data[j] / list.length;
    }
    return sum;
  }
  async function load(o) {
    frames = [];
    result = mask = plane = matching = null;
    w = h = 0;
    format = "";
    if (o.demo) {
      w = sourceW = 1080;
      h = sourceH = 720;
      format = "Simulated RGB16";
      for (let i = 0; i < 9; i++) {
        phase("Simulating exposure " + (i + 1) + " of 9…");
        frames.push({ name: "Night pass 0" + (i + 1), data: E.demo(i, w, h) });
      }
    } else {
      if (o.lights.length < 2 || o.lights.length > 60) throw Error("Choose 2 to 60 lights.");
      for (const key of ["darks", "bias", "flats"])
        if (o[key].length > 24) throw Error("Use up to 24 frames per calibration set.");
      let dark = await master(o.darks, o, "darks"),
        bias = await master(o.bias, o, "bias"),
        flat = await master(o.flats, o, "flats");
      if (flat) E.normalizeFlat(flat, bias);
      if (dark) bias = null;
      for (let i = 0; i < o.lights.length; i++) {
        phase("Reading lights · " + (i + 1) + " / " + o.lights.length);
        const file = o.lights[i],
          data = await decode(file, o);
        frames.push({ name: file.name, data: E.calibrate(data, dark, bias, flat) });
      }
    }
    postMessage({ loaded: true, w, h, sourceW, sourceH, format, names: frames.map((f) => f.name) });
  }
  function preview(index, o) {
    const data = frames[index].data;
    return E.tone(data, w, h, mask, plane, o);
  }
  // Only changes to the source frames, star controls or sky mask invalidate
  // registration. Excluded frames keep their fits so they can be restored.
  async function run(o) {
    interrupted = false;
    result = null;
    ref = o.ref;
    if (o.mask) mask = o.mask;
    if (!mask || mask.length !== w * h) throw Error("The sky mask needs to be redrawn.");
    const key = [o.maskVersion, ref, o.threshold, o.minStars, o.affine].join("/");
    if (matching?.key !== key) matching = { key, fits: [] };
    const { fits } = matching;
    const order = [ref, ...frames.map((_, i) => i).filter((i) => i !== ref)],
      stats = [],
      accepted = [];
    // Give the worker message loop time to receive a newer edit. Never publish
    // a partially processed image or allow it to become the export source.
    let last = performance.now();
    async function checkpoint() {
      if (performance.now() - last > 40) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        last = performance.now();
      }
      if (interrupted) return true;
    }
    for (const i of order) {
      const { data } = frames[i];
      if (o.off.includes(i) && i !== ref) {
        stats[i] = { reason: "Excluded" };
        continue;
      }
      if (!fits[i]) {
        if (await checkpoint()) return postMessage({ interrupted: true });
        phase("Matching stars · " + (i + 1) + " / " + frames.length);
        const stars = E.find(data, w, h, mask, o.threshold);
        const fit =
          i === ref
            ? { t: E.identity, n: stars.length, angle: 0, rms: 0, dx: 0, dy: 0 }
            : E.align(fits[ref].stars, stars, w, h, o);
        fits[i] = { ...fit, detected: stars.length, stars };
      }
      const fit = (stats[i] = fits[i]);
      if (fit.t) accepted.push({ data, t: fit.t });
    }
    if (accepted.length < 2) {
      plane = E.gradient(frames[ref].data, w, h, mask);
      const reference = preview(ref, o);
      postMessage(
        {
          stats,
          reference,
          action: "run",
          error:
            "No matching exposures. Check the sky mask, lower the detection threshold or include more frames.",
        },
        [reference.buffer],
      );
      return;
    }
    const draft = o.action === "draft";
    const step = draft ? Math.max(1, Math.ceil(Math.sqrt((w * h * accepted.length) / 900000))) : 1;
    const rows = E.stackRows(accepted, w, h, mask, o, step);
    for (;;) {
      if (await checkpoint()) return postMessage({ interrupted: true });
      const row = rows.next();
      if (row.done) {
        result = row.value;
        break;
      }
      phase("Stacking " + accepted.length + " frames · " + Math.round(row.value * 100) + "%");
    }
    if (draft) {
      const width = Math.ceil(w / step),
        height = Math.ceil(h / step);
      const sky = new Uint8Array(width * height);
      for (let y = 0, k = 0; y < h; y += step) for (let x = 0; x < w; x += step) sky[k++] = mask[y * w + x];
      const field = o.pollution
        ? E.gradient(result.out, width, height, sky)
        : [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
          ];
      const pixels = E.tone(result.out, width, height, sky, field, o);
      const { rejected, coverage } = result;
      result = null;
      postMessage(
        {
          draft: true,
          width,
          height,
          pixels,
          coverage,
          rejected,
          count: accepted.length,
          stars: fits[ref].stars,
          ref,
        },
        [pixels.buffer, coverage.buffer, rejected.buffer],
      );
      return;
    }
    plane = E.gradient(result.out, w, h, mask);
    render(o, {
      stats,
      coverage: result.coverage,
      rejected: result.rejected,
      total: result.totalRejected,
      partial: result.partial,
      count: accepted.length,
    });
  }
  function render(o, analysis) {
    if (!result) throw Error("No completed stack.");
    const after = E.tone(result.out, w, h, mask, plane, o),
      before = preview(ref, o);
    const transfer = [after.buffer, before.buffer];
    if (analysis) transfer.push(analysis.coverage.buffer, analysis.rejected.buffer);
    postMessage({ after, before, analysis }, transfer);
  }
  async function save(o) {
    if (!result) throw Error("Stack frames first.");
    const data = E.tone(result.out, w, h, mask, plane, o, o.type === "png16");
    let blob;
    if (o.type === "jpg") {
      const canvas = new OffscreenCanvas(w, h);
      canvas.getContext("2d").putImageData(new ImageData(data, w, h), 0, 0);
      blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.98 });
    } else blob = await codec.encode(data, w, h);
    postMessage({ blob });
  }
  self.onmessage = async ({ data: o }) => {
    try {
      switch (o.action) {
        case "load":
          await load(o);
          break;
        case "interrupt":
          interrupted = true;
          break;
        case "draft":
        case "run":
          await run(o);
          break;
        case "render":
          render(o);
          break;
        case "save":
          await save(o);
          break;
        case "frame": {
          const pixels = preview(o.index, o);
          postMessage({ pixels, index: o.index }, [pixels.buffer]);
          break;
        }
        case "sky": {
          const data = frames[o.ref].data,
            image = new Uint8ClampedArray(320 * 320 * 4);
          for (let i = 0; i < 320 * 320; i++) {
            const k =
              3 * (Math.floor(((i % 320) * w) / 320) + w * Math.floor((Math.floor(i / 320) * h) / 320));
            for (let c = 0; c < 3; c++) image[4 * i + c] = data[k + c] / 257;
          }
          await sky({
            image,
            base: root + "star-trail-stacking/",
            runtime: root + "bg-remover/vendor/",
            exposure: o.skyEV,
            index: o.ref,
          });
          break;
        }
      }
    } catch (e) {
      postMessage({ error: e.message || "Processing failed.", action: o.action });
    }
  };
}
