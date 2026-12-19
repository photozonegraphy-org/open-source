"use strict";
function filmWorker(root) {
  const codec = filmCodec(),
    E = filmEngine();
  let current = null,
    index = -1,
    calibration = null,
    key = "";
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

  async function decode(file) {
    if (!file) {
      const r = await fetch(root + "film-negative-converter/assets/iris.jpg", { credentials: "omit" });
      if (!r.ok) throw Error("Example unavailable. Open your own scan.");
      // The original image is a triptych. Read the left panel only.
      const f = await codec.decode(await r.blob());
      if (f.w !== 1628 || f.h !== 470) throw Error("Example dimensions changed.");
      const w = 540,
        src = new Uint8ClampedArray(w * f.h * 4);
      for (let j = 0; j < f.h; j++) src.set(f.src.subarray(j * f.w * 4, (j * f.w + w) * 4), j * w * 4);
      return { src, w, h: f.h, format: "Color negative" };
    }
    if (/\.(cr2|cr3|arw|nef|raf|rw2|orf|dng|pef|srw)$/i.test(file.name)) {
      if (file.size > 120000000) throw Error("Camera file exceeds 120 MB.");
      const f = await camera(file);
      E.valid(f.w, f.h);
      const src = new Uint16Array(f.w * f.h * 4);
      for (let i = 0, j = 0; i < src.length; i += 4, j += 3) {
        src[i] = f.src[j];
        src[i + 1] = f.src[j + 1];
        src[i + 2] = f.src[j + 2];
        src[i + 3] = 65535;
      }
      return { ...f, src };
    }
    return codec.decode(file);
  }
  async function encode(result, format, quality) {
    const { src, w, h } = result;
    if (format === "tif") return codec.writeTiff(result);
    if (format.startsWith("png")) return codec.encode(src, w, h);
    const c = new OffscreenCanvas(w, h);
    c.getContext("2d").putImageData(new ImageData(src, w, h), 0, 0);
    const type = format === "jpg" ? "image/jpeg" : "image/webp",
      blob = await c.convertToBlob({ type, quality: quality / 100 });
    if (blob.type !== type) throw Error("Encoding unavailable. Choose PNG.");
    return blob;
  }
  self.onmessage = async ({ data: m }) => {
    try {
      if (index !== m.id || !current) {
        current = null;
        key = "";
        current = await decode(m.file);
        index = m.id;
      }
      const { w, h, format } = current,
        { o, g } = m;
      if (!g.crop) g.crop = [0, 0, w, h];
      if (m.action === "open") return postMessage({ w, h, format });
      const k = [o.trim, o.tail, ...g.crop].join(":");
      if (k !== key) {
        calibration = E.analyze(current, g.crop, o);
        key = k;
      }
      const auto = calibration;
      if (m.action === "sample") {
        const rgb = E.sample(current, ...m.point);
        if (m.picker === "neutral") return postMessage({ gain: E.neutral(rgb, o, auto) });
        const other = m.picker === "base" ? o.dense || auto.dense : o.base || auto.base;
        if (rgb.some((v, i) => (m.picker === "base" ? v - other[i] : other[i] - v) < 0.005))
          throw Error("Use a brighter clear base or a darker dense patch with separation in every channel.");
        return postMessage({ rgb });
      }
      if (m.action === "save") {
        let result = E.render(current, g, o, auto, { wide: ["png16", "tif"].includes(m.format) });
        const dims = m.dims?.long
          ? [result.w, result.h].map((n) =>
              Math.round(n * Math.min(1, m.dims.long / Math.max(result.w, result.h))),
            )
          : m.dims || [result.w, result.h];
        if (Math.min(...dims) < 16) throw Error("Keep both sides at least 16 pixels.");
        result = E.resize(result, ...dims);
        return postMessage({ blob: await encode(result, m.format, m.quality) });
      }
      if (m.whole) g.crop = [0, 0, w, h];
      const [sw, sh] = E.size(g.crop, g.turn);
      const area = m.region || [0, 0, sw, sh];
      const scale = Math.min(1, m.limit / Math.max(area[2], area[3]));
      const dims = area.slice(2).map((v) => Math.max(1, Math.round(v * scale)));
      const result = E.render(current, g, o, auto, { preview: true, dims, region: area });
      const pixels = result.src,
        hist = [0, 1, 2].map(() => new Uint32Array(256));
      let shadows = 0,
        highlights = 0,
        n = 0;
      for (let k = 0; k < pixels.length; k += 4)
        if (pixels[k + 3]) {
          let dark = false,
            bright = false;
          for (let c = 0; c < 3; c++) {
            const v = pixels[k + c];
            hist[c][v]++;
            dark ||= v === 0;
            bright ||= v === 255;
          }
          n++;
          if (dark) shadows++;
          if (bright) highlights++;
          if (m.clips && (dark || bright)) pixels.set(bright ? [255, 46, 56] : [32, 119, 255], k);
        }
      postMessage({ pixels, before: result.before, area, dims, auto, hist, n, shadows, highlights }, [
        pixels.buffer,
        result.before.buffer,
      ]);
    } catch (e) {
      postMessage({ error: e.message || "Could not process this scan." });
    }
  };
}
