"use strict";
function maskWorker() {
  const E = luminosityEngine(),
    codec = focusCodec();
  let source, preview, quick;
  self.onmessage = async ({ data: q }) => {
    const { id, op } = q;
    const send = (value, transfer = []) => postMessage({ id, ...value }, transfer);
    try {
      if (op === "load") {
        const small = E.resize(q.frame, 1550);
        quick = E.resize(q.frame, 740);
        source = q.frame;
        preview = small;
        const src = small.src.slice();
        send({ w: small.w, h: small.h, src }, [src.buffer]);
        return;
      }
      if (op === "sample") {
        const { src, w, h } = source;
        const i = 4 * (Math.min(w - 1, Math.floor(q.x * w)) + w * Math.min(h - 1, Math.floor(q.y * h)));
        const max = src.BYTES_PER_ELEMENT === 2 ? 65535 : 255;
        send({ rgb: [src[i] / max, src[i + 1] / max, src[i + 2] / max] });
        return;
      }
      const layers = q.layers;
      if (op === "preview") {
        const { image, mask, coverage, clipped, hist, w, h } = E.render(
          q.draft ? quick : preview,
          layers,
          q.active,
        );
        send({ image, mask, coverage, clipped, hist, w, h }, [image.buffer, mask.buffer]);
        return;
      }
      const { kind, depth, format, edge, quality } = q;
      const frame = edge ? E.resize(source, edge) : source;
      const { w, h, mask, image } = E.render(frame, layers, q.active, kind, depth, (x) =>
        send({ progress: x * 0.8 }),
      );
      send({ progress: 0.83 });
      let blob;
      if (format === "png") blob = await codec.encode(mask || image, w, h, kind === "mask");
      else {
        const c = new OffscreenCanvas(w, h),
          ctx = c.getContext("2d");
        ctx.putImageData(new ImageData(image, w, h), 0, 0);
        if (format === "jpeg") {
          ctx.globalCompositeOperation = "destination-over";
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, w, h);
        }
        blob = await c.convertToBlob({ type: "image/" + format, quality: quality / 100 });
        if (blob.type !== "image/" + format)
          throw Error("This browser cannot encode " + format + ". Try PNG.");
      }
      send({ blob, w, h });
    } catch (e) {
      send({ error: e.message || "Processing failed. Try a smaller photo." });
    }
  };
}
