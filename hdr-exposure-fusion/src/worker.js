"use strict";
function exposureWorker(root) {
  const E = exposureEngine(focusEngine()),
    codec = focusCodec();
  let frames = [],
    proxy,
    registration,
    cacheKey,
    previewCache;
  const phase = (message) => postMessage({ phase: message });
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
    if (/\.(cr2|cr3|arw|nef|raf|rw2|orf|dng|pef|srw)$/i.test(file.name)) {
      if (file.size > 120000000) throw Error("Camera file exceeds 120 MB.");
      const f = await camera(file);
      if (f.w * f.h > 24000000 || Math.max(f.w, f.h) > 16000)
        throw Error("Develop a smaller RAW file first. Maximum 24 MP.");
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
  async function open(files) {
    frames = [];
    registration = proxy = previewCache = null;
    cacheKey = "";
    if (!files) {
      files = await Promise.all(
        ["short", "middle", "long"].map(async (label, i) => {
          const response = await fetch(root + "hdr-exposure-fusion/assets/" + label + ".jpg", {
            credentials: "omit",
          });
          if (!response.ok) throw Error("Example unavailable. Open local photos to begin.");
          return new File(
            [await response.blob()],
            ["Short · ¼ s", "Middle · 2 s", "Long · 15 s"][i] + ".jpg",
            { type: "image/jpeg" },
          );
        }),
      );
    }
    {
      if (files.length < 2 || files.length > 12) throw Error("Choose 2 to 12 photographs together.");
      let total = 0;
      for (const file of files) {
        phase("Decoding " + (frames.length + 1) + " / " + files.length);
        let f;
        try {
          f = await decode(file);
        } catch (e) {
          throw Error(file.name + " · " + e.message);
        }
        if (Math.min(f.w, f.h) < 32) throw Error("Choose photographs at least 32 pixels on each side.");
        if (frames.length && (f.w !== frames[0].w || f.h !== frames[0].h))
          throw Error(
            file.name +
              " is " +
              f.w +
              " × " +
              f.h +
              ". All frames must match " +
              frames[0].w +
              " × " +
              frames[0].h +
              ".",
          );
        total += f.src.byteLength;
        if (total > 384000000)
          throw Error("This stack exceeds 384 MB decoded. Choose fewer frames or smaller copies.");
        frames.push(f);
      }
    }
    const { w, h } = frames[0],
      thumbs = frames.map((f, i) => {
        const s = Math.min(1, 136 / Math.max(w, h)),
          a = E.reduce(f, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
        const data = new Uint8ClampedArray(a.src.length),
          unit = a.src.BYTES_PER_ELEMENT === 2 ? 1 / 257 : 1;
        for (let p = 0; p < data.length; p++) data[p] = a.src[p] * unit;
        let light = 0;
        for (let k = 0; k < data.length; k += 4)
          light += 0.22 * data[k] + 0.71 * data[k + 1] + 0.07 * data[k + 2];
        return {
          data,
          w: a.w,
          h: a.h,
          name: files[i].name,
          brightness: (light / data.length) * 4,
          format: f.format,
        };
      });
    postMessage({ loaded: true, w, h, thumbs });
  }
  function align(o) {
    const key = [o.ref, o.align].join("/");
    if (cacheKey === key) return;
    if (o.align === "off") {
      registration = frames.map(E.identity);
      cacheKey = key;
      return;
    }
    const base = E.pyramid(frames[o.ref]);
    registration = frames.map((f, i) => {
      if (i === o.ref) return E.identity();
      phase("Aligning " + (i + 1) + " / " + frames.length);
      return E.align(base, E.pyramid(f), o.align);
    });
    cacheKey = key;
  }
  function render(m) {
    const { o, source, layer, tile, whole, limit } = m,
      save = m.action === "export";
    const { w, h } = frames[0],
      ts = E.transforms(o, registration);
    const wide = save && o.format === "png16" && layer === "result";
    const crop = whole ? [0, 0, w, h] : o.crop;
    const scale =
      save || tile ? 1 : Math.min(1, limit / Math.max(w, h), Math.sqrt(7800000 / (frames.length * w * h)));
    let list = frames,
      T = ts,
      bounds = tile || crop,
      config = o;
    if (scale < 1) {
      const pw = Math.max(2, Math.round(w * scale)),
        ph = Math.max(2, Math.round(h * scale));
      if (proxy?.w !== pw || proxy?.h !== ph)
        proxy = { w: pw, h: ph, frames: frames.map((a) => E.reduce(a, pw, ph)) };
      list = proxy.frames;
      T = ts.map((t) => ({ ...t, x: (t.x * pw) / w, y: (t.y * ph) / h }));
      const x = Math.min(pw - 1, Math.round((crop[0] * pw) / w)),
        y = Math.min(ph - 1, Math.round((crop[1] * ph) / h));
      bounds = [
        x,
        y,
        Math.max(1, Math.min(pw - x, Math.round((crop[2] * pw) / w))),
        Math.max(1, Math.min(ph - y, Math.round((crop[3] * ph) / h))),
      ];
      config = { ...o, depth: Math.max(1, o.depth + Math.round(Math.log2(scale))) };
    }
    if (save) {
      const result = E.fuse(list, T, config, {
        layer,
        wide,
        bounds,
        progress: (n) => phase("Blending · " + Math.round(100 * n) + "%"),
      });
      return E.resize(result, ...o.output, layer === "map");
    }
    // Keep a single merge in memory. Comparison, map, encoding and resize
    // changes do not invalidate the exposure blend.
    const key = JSON.stringify([
      bounds,
      scale,
      ...Object.entries(config).filter(
        ([key]) => !["format", "quality", "lock", "ratio", "output", "brush"].includes(key),
      ),
    ]);
    if (previewCache?.key !== key) {
      previewCache = null;
      previewCache = { key, source, result: E.fuse(list, T, config, { source, preview: true, bounds }) };
    }
    const result = previewCache.result;
    if (source !== previewCache.source) {
      result.original = E.sourceImage(list[source], T[source], bounds);
      previewCache.source = source;
    }
    let { original, counts, used, ambiguous, clipped, black } = result,
      width = result.w,
      height = result.h;
    let data = E.display(result, layer);
    if (!tile && !whole) {
      const z = Math.min(1, limit / Math.max(...o.output));
      width = Math.max(1, Math.round(o.output[0] * z));
      height = Math.max(1, Math.round(o.output[1] * z));
      data = E.resize({ ...result, src: data }, width, height, layer === "map").src;
      original = E.resize({ ...result, src: original }, width, height).src;
    }
    if (data === result.src) data = data.slice();
    if (original === result.original) original = original.slice();
    return { data, original, width, height, counts, used, ambiguous, clipped, black, ts, tile };
  }
  async function compressed(o, data, w, h) {
    const c = new OffscreenCanvas(w, h);
    c.getContext("2d").putImageData(new ImageData(data, w, h), 0, 0);
    const type = o.format === "jpg" ? "image/jpeg" : "image/webp";
    const blob = await c.convertToBlob({ type, quality: o.quality / 100 });
    if (blob.type !== type) throw Error("Encoding unavailable. Choose PNG.");
    return blob;
  }
  self.onmessage = async ({ data: m }) => {
    try {
      if (m.action === "open") return await open(m.files);
      const { o, layer } = m;
      align(o);
      const result = render(m);
      const compress = !o.format.startsWith("png") && layer === "result";
      if (m.action === "export") {
        phase("Encoding output…");
        const { src, w, h } = result;
        const blob = compress ? await compressed(o, src, w, h) : await codec.encode(src, w, h);
        return postMessage({ blob });
      }
      const { width: w, height: h } = result;
      if (compress && !m.quick && !m.whole && !m.tile) {
        const blob = await compressed(o, result.data, w, h);
        const bitmap = await createImageBitmap(blob);
        const c = new OffscreenCanvas(w, h).getContext("2d");
        c.drawImage(bitmap, 0, 0);
        bitmap.close();
        result.data = c.getImageData(0, 0, w, h).data;
      }
      const hist = new Uint32Array(256),
        oldHist = new Uint32Array(256);
      for (let i = 0; i < result.data.length; i += 4) {
        const l = (a) => Math.round(0.22 * a[i] + 0.71 * a[i + 1] + 0.07 * a[i + 2]);
        if (result.data[i + 3]) hist[l(result.data)]++;
        if (result.original[i + 3]) oldHist[l(result.original)]++;
      }
      postMessage({ ...result, hist, oldHist }, [result.data.buffer, result.original.buffer]);
    } catch (e) {
      if (m.action === "open") frames = [];
      postMessage({ error: e.message || "Try fewer or smaller photographs." });
    }
  };
}
