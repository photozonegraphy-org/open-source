"use strict";
function lensWorker(root) {
  const E = lensEngine(),
    codec = focusCodec(),
    core = focusEngine();
  let source, small;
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

  const size = (f, edge) => {
    const s = edge ? Math.min(1, edge / Math.max(f.w, f.h)) : 1;
    return [Math.max(1, Math.round(f.w * s)), Math.max(1, Math.round(f.h * s))];
  };
  const proxy = (f, edge) => core.reduce(f, ...size(f, edge));
  async function read(file) {
    const photo = await decode(file);
    if (Math.min(photo.w, photo.h) < 16) throw Error("Photos must be at least 16 px on each side.");
    return photo;
  }
  async function pack(data, format, quality) {
    const { src, w, h } = data;
    if (format === "png" || format === "png16") return codec.encode(src, w, h);
    const canvas = new OffscreenCanvas(w, h),
      g = canvas.getContext("2d");
    g.putImageData(new ImageData(src, w, h), 0, 0);
    if (format === "jpeg") {
      g.globalCompositeOperation = "destination-over";
      g.fillStyle = "white";
      g.fillRect(0, 0, w, h);
    }
    const type = "image/" + format,
      blob = await canvas.convertToBlob({ type, quality: quality / 100 });
    if (blob.type !== type) throw Error("This browser cannot encode " + format + ". Try PNG.");
    return blob;
  }
  self.onmessage = async ({ data: q }) => {
    const { id, op, o } = q;
    const send = (r, transfer = []) => postMessage({ id, ...r }, transfer);
    try {
      if (op === "clear") {
        source = small = null;
        send({});
        return;
      }
      if (op === "open") {
        let f;
        if (q.file) f = await read(q.file);
        else {
          const request = await fetch(root + "lens-correction/assets/station.jpg", { credentials: "omit" });
          if (!request.ok) throw Error("Example unavailable. Open a local photo.");
          f = E.demo(await read(await request.blob()));
        }
        const reduced = proxy(f, 1550);
        const src =
          reduced.src.BYTES_PER_ELEMENT === 2
            ? Uint8ClampedArray.from(reduced.src, (x) => x / 257)
            : reduced.src.slice();
        source = f;
        small = reduced;
        send({ w: f.w, h: f.h, format: f.format, src, pw: small.w, ph: small.h }, [src.buffer]);
        return;
      }
      if (!source) throw Error("Open a photograph first.");
      if (op === "estimate") {
        send({ match: E.estimate(source, o) });
        return;
      }
      if (op === "render") {
        const { width, height, region, view } = q;
        const frame = region ? source : small;
        const opts = { width, height, view, region: region || undefined };
        const v = E.render(frame, o, opts);
        const original = region ? E.render(frame, E.defaults, { ...opts, view: "photo" }).src : null;
        send(
          { src: v.src, original, width, height, region, clear: v.clear, clipped: v.clipped },
          original ? [v.src.buffer, original.buffer] : [v.src.buffer],
        );
        return;
      }
      if (op === "save") {
        const f = q.other ? await read(q.other) : source;
        const data = E.render(f, o, {
          wide: q.format === "png16",
          progress: (p) => send({ progress: p * 0.82 }),
        });
        send({ progress: 0.85 });
        const output = proxy(data, q.edge);
        const blob = await pack(output, q.format, q.quality);
        send({ blob, w: output.w, h: output.h });
        return;
      }
      throw Error("Unknown editor action.");
    } catch (e) {
      send({ error: e.message || "Unable to process the image. Try a smaller photo." });
    }
  };
}
