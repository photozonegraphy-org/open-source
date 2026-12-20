"use strict";
function dustWorker(root) {
  const E = dustEngine(),
    codec = focusCodec(),
    core = focusEngine();
  let source, candidates;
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
  function check(f) {
    if (f.w !== source.w || f.h !== source.h)
      throw Error(
        "The set and reference must share the same pixel dimensions and orientation. Open this photo separately.",
      );
    return f;
  }
  const scan = (f) => E.detect(proxy(f, 1550));
  self.onmessage = async ({ data: q }) => {
    const { id, op } = q,
      send = (r, transfer = []) => postMessage({ id, ...r }, transfer);
    try {
      if (op === "clear") {
        source = candidates = null;
        send({});
        return;
      }
      if (op === "open") {
        let f;
        if (q.file) f = await read(q.file);
        else {
          const request = await fetch(root + "sensor-dust-remover/assets/arch.jpg", { credentials: "omit" });
          if (!request.ok) throw Error("Example unavailable. Open a local photo.");
          f = E.simulate(await read(await request.blob()));
        }
        if (q.keep) check(f);
        const reduced = proxy(f, 1550);
        const src =
          reduced.src.BYTES_PER_ELEMENT === 2
            ? Uint8ClampedArray.from(reduced.src, (x) => x / 257)
            : reduced.src.slice();
        candidates = E.detect(reduced);
        source = f;
        send({ w: f.w, h: f.h, format: f.format, src, pw: reduced.w, ph: reduced.h, candidates }, [
          src.buffer,
        ]);
        return;
      }
      if (!source) throw Error("Open a photograph first.");
      if (op === "detail") {
        candidates = E.detail(source, candidates, (progress) => send({ progress }));
        send({ spots: candidates });
        return;
      }
      if (op === "scan") {
        if (q.file) {
          send({ spots: scan(check(await read(q.file))) });
          return;
        }
        const groups = [];
        for (const [i, file] of q.files.entries()) {
          try {
            groups.push(i === q.index ? candidates : scan(check(await read(file))));
          } catch (err) {
            throw Error(file.name + " · " + err.message);
          }
          send({ progress: (i + 1) / q.files.length });
        }
        send({ spots: E.repeated(groups, source.w, source.h) });
        return;
      }
      if (op === "render") {
        const { width, height, region, view, spots, gain } = q;
        const opts = { width, height, view, region: region || undefined };
        const v = E.render(source, view === "dust" ? [] : spots, opts);
        if (view === "dust") v.src = E.visualize(v, gain);
        const original =
          region || view === "result" ? E.render(source, [], { ...opts, view: "result" }).src : null;
        send(
          { src: v.src, original, width, height, region, donors: v.donors },
          original ? [v.src.buffer, original.buffer] : [v.src.buffer],
        );
        return;
      }
      if (op === "save") {
        const f = q.other ? check(await read(q.other)) : source;
        const data = E.render(f, q.spots, {
          wide: q.format === "png16",
          view: q.mask ? "mask" : "result",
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
