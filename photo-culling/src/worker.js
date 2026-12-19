"use strict";
function cullWorker(root) {
  const E = cullingEngine();
  async function camera(file) {
    const blob = URL.createObjectURL(
      new Blob(
        [
          `
      // LibRaw can return an image after reporting a partial decode on stderr.
      const stderr=console.error.bind(console)
      console.error=(...args)=>{
        stderr(...args)
        if(/data corrupted|unexpected end of file|premature end/i.test(args.join(" "))) self.postMessage({warning:true})
      }
      import(${JSON.stringify(root + "image-converter/vendor/raw/worker.js")})
        .then(()=>self.postMessage({ready:true}))
        .catch(()=>self.postMessage({error:"LibRaw could not start"}))
    `,
        ],
        {
          type: "text/javascript",
        },
      ),
    );
    const worker = new Worker(blob, { type: "module" });
    let warning = false;
    function rpc(id, fn, args, transfer = []) {
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(Error("Camera decoder timed out"));
        }, 90000);
        worker.onmessage = ({ data }) => {
          if (data.warning) {
            warning = true;
            return;
          }
          clearTimeout(timeout);
          if (data.error) reject(Error(data.error));
          else resolve(data.out);
        };
        worker.onerror = () => {
          clearTimeout(timeout);
          reject(Error("LibRaw could not start"));
        };
        if (id) worker.postMessage({ id, fn, args }, transfer);
      });
    }
    try {
      await rpc(0);
      const buf = new Uint8Array(await file.arrayBuffer());
      await rpc(
        1,
        "open",
        [
          buf,
          {
            useCameraWb: true,
            useAutoWb: false,
            noAutoBright: false,
            halfSize: true,
            outputBps: 8,
            outputColor: 1,
            bright: 1,
          },
        ],
        [buf.buffer],
      );
      const out = await rpc(2, "imageData", []);

      if (
        !out ||
        out.bits !== 8 ||
        out.colors !== 3 ||
        !out.data ||
        out.data.byteLength !== out.width * out.height * 3
      )
        throw Error("Unsupported camera RAW layout");
      if (out.width * out.height > 24000000) throw Error("The RAW preview exceeds 24 MP");
      const bytes = new Uint8Array(out.data.buffer, out.data.byteOffset, out.data.byteLength);
      const src = new Uint8ClampedArray(out.width * out.height * 4);
      for (let i = 0, j = 0; i < src.length; i += 4, j += 3) {
        src[i] = bytes[j];
        src[i + 1] = bytes[j + 1];
        src[i + 2] = bytes[j + 2];
        src[i + 3] = 255;
      }
      return { w: out.width, h: out.height, src, warning };
    } finally {
      worker.terminate();
      URL.revokeObjectURL(blob);
    }
  }

  function metadata(buffer) {
    try {
      if (!self.ExifReader) importScripts(root + "exif-extractor/vendor/exif-reader.js");
      const tags = ExifReader.load(buffer);
      const tag = (...names) => {
        for (const name of names) {
          const d = tags[name]?.description;
          if (typeof d === "string" || typeof d === "number") return String(d).slice(0, 100);
        }
        return "";
      };
      const taken = tag("DateTimeOriginal", "DateTimeDigitized");
      const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(taken);
      const time = match ? Date.UTC(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], +match[6]) : 0;
      return {
        taken,
        time,
        camera: tag("Model"),
        lens: tag("LensModel", "Lens"),
        iso: tag("ISOSpeedRatings", "PhotographicSensitivity"),
        shutter: tag("ExposureTime"),
        f: tag("FNumber"),
        focal: tag("FocalLength"),
      };
    } catch {
      return {};
    }
  }
  function resize(image, max) {
    const factor = Math.min(1, max / Math.max(image.width, image.height));
    const c = new OffscreenCanvas(
      Math.max(1, Math.round(image.width * factor)),
      Math.max(1, Math.round(image.height * factor)),
    );
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, c.width, c.height);
    return c;
  }
  function pixels(c) {
    return c.getContext("2d").getImageData(0, 0, c.width, c.height);
  }
  async function open(file) {
    if (file.size > 120e6) throw Error("File exceeds 120 MB");
    const raw = /\.(cr2|cr3|arw|nef|raf|rw2|orf|dng|pef|srw)$/i.test(file.name);
    if (raw) {
      const image = await camera(file);
      const c = new OffscreenCanvas(image.w, image.h);
      c.getContext("2d").putImageData(new ImageData(image.src, image.w, image.h), 0, 0);
      return { image: c, raw, warning: image.warning };
    }
    const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (!(
      (b[0] === 255 && b[1] === 216) ||
      (b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71) ||
      String.fromCharCode(...b.slice(8, 12)) === "WEBP"
    ))
      throw Error("Choose JPEG, PNG, WebP or a supported camera RAW file");
    const image = await createImageBitmap(file);
    if (image.width * image.height > 48000000 || Math.max(image.width, image.height) > 16000) {
      image.close();
      throw Error("Use a photo up to 48 MP and 16,000 pixels per side");
    }
    return { image, raw };
  }
  async function process(m) {
    const { file, action } = m;
    if (file.size > 120e6) throw Error("File exceeds 120 MB");
    let hash, exif;
    if (action === "scan") {
      if (!self.crypto?.subtle)
        throw Error("Open the tool over HTTPS or localhost for duplicate verification.");
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      hash = Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
      exif = metadata(await file.slice(0, 1024 * 1024).arrayBuffer());
    }
    const { image, raw, warning } = await open(file);
    try {
      const w = image.width,
        h = image.height;
      if (action === "view") {
        const factor = Math.min(1, Math.sqrt(24000000 / (w * h)));
        const c = resize(image, Math.floor(factor * Math.max(w, h)));
        return { bitmap: c.transferToImageBitmap() };
      }
      if (action === "proof") {
        const c = resize(image, 1920);
        return { blob: await c.convertToBlob({ type: "image/jpeg", quality: 0.91 }) };
      }
      const reduced = resize(image, 768);
      const summary = E.analyze(pixels(reduced));
      const thumb = await resize(reduced, 320).convertToBlob({ type: "image/jpeg", quality: 0.86 });
      return { row: { ...summary, hash, ...exif, w, h, raw, warning, thumb } };
    } finally {
      image.close?.();
    }
  }
  self.onmessage = async ({ data }) => {
    try {
      const r = await process(data);
      postMessage(r, r.bitmap ? [r.bitmap] : []);
    } catch (e) {
      postMessage({ error: e.message || "Cannot open this photograph" });
    }
  };
}
