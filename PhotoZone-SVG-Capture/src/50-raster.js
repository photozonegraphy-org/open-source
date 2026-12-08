/* SVG to PNG, JPG or WebP with exact scale, pixel size or a target file size. */
PZ.MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
PZ.EXT = { png: "png", jpg: "jpg", jpeg: "jpg", webp: "webp", svg: "svg" };

PZ.loadSvgImage = async function (svg, signal) {
  const img = new Image();
  img.decoding = "sync";
  const url = "data:image/svg+xml;base64," + PZ.bytesToBase64(new TextEncoder().encode(svg));
  await new Promise((ok, no) => {
    img.onload = ok;
    img.onerror = () => no(new Error("The browser could not render this SVG. It may be too large or contain invalid markup."));
    img.src = url;
  });
  if (img.decode) await img.decode().catch(() => {});
  PZ.abortCheck(signal);
  return img;
};

PZ.crc32 = (function () {
  let t;
  return function (bytes, crc = 0xffffffff) {
    if (!t) {
      t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
      }
    }
    for (let i = 0; i < bytes.length; i++) crc = t[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    return crc;
  };
})();

PZ.setDpi = async function (blob, dpi) {
  if (!(dpi > 0)) return blob;
  const b = new Uint8Array(await blob.arrayBuffer());
  if (blob.type === "image/png" && b[0] === 0x89) {
    const ppm = Math.round(dpi / 0.0254), chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4);
    dv.setUint32(8, ppm);
    dv.setUint32(12, ppm);
    chunk[16] = 1;
    dv.setUint32(17, (PZ.crc32(chunk.subarray(4, 17)) ^ 0xffffffff) >>> 0);
    const at = 33, out = new Uint8Array(b.length + 21);
    out.set(b.subarray(0, at));
    out.set(chunk, at);
    out.set(b.subarray(at), at + 21);
    return new Blob([out], { type: "image/png" });
  }
  if (blob.type === "image/jpeg" && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a) {
    b[13] = 1;
    b[14] = dpi >> 8;
    b[15] = dpi & 255;
    b[16] = dpi >> 8;
    b[17] = dpi & 255;
    return new Blob([b], { type: "image/jpeg" });
  }
  return blob;
};

/* Returns { blob, width, height, scale, quality, bytes, notes } */
PZ.rasterize = async function (svg, options) {
  const o = Object.assign({ format: "png", scale: 2, quality: 0.92, background: "auto", maxBytes: 0, maxDimension: 16384, maxPixels: 134217728, dpi: 0 }, options || {});
  const fmt = o.format === "jpg" ? "jpeg" : o.format, mime = PZ.MIME[fmt];
  if (!mime) throw new Error("Unsupported image format: " + o.format);
  let m = svg.match(/<svg[^>]*?\swidth="([\d.]+)"[^>]*?\sheight="([\d.]+)"/);
  if (!m) {
    const n = PZ.normalizeSvg(svg);
    svg = n.svg;
    m = [0, n.width, n.height];
  }
  const bw = +m[1], bh = +m[2], notes = [];
  const img = await PZ.loadSvgImage(svg, o.signal);
  let scale = o.width > 0 ? o.width / bw : o.height > 0 ? o.height / bh : o.scale > 0 ? o.scale : 1;
  const limit = Math.min(o.maxDimension / Math.max(bw, bh), Math.sqrt(o.maxPixels / (bw * bh)));
  if (scale > limit) {
    scale = limit;
    notes.push("Scale reduced to " + (+limit.toFixed(2)) + "x to stay inside the browser canvas limit");
  }
  const bg = o.background === "auto" ? (fmt === "jpeg" ? "#ffffff" : "transparent") : o.background;
  const draw = (s) => {
    const W = Math.max(1, Math.round(bw * s)), H = Math.max(1, Math.round(bh * s)), c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d", { alpha: bg === "transparent" });
    g.imageSmoothingQuality = "high";
    if (bg !== "transparent") {
      g.fillStyle = PZ.safeColor(bg) || "#ffffff";
      g.fillRect(0, 0, W, H);
    }
    g.drawImage(img, 0, 0, W, H);
    return c;
  };
  const enc = (c, q) => new Promise((ok) => c.toBlob(ok, mime, q));
  let q = Math.min(1, Math.max(0.05, o.quality)), canvas = draw(scale), blob = await enc(canvas, q);
  if (!blob) throw new Error("The browser could not encode this image. Try a smaller scale.");
  if (o.maxBytes > 0 && blob.size > o.maxBytes) {
    if (fmt === "png") {
      for (let i = 0; i < 8 && blob.size > o.maxBytes; i++) {
        scale *= Math.max(0.45, Math.sqrt(o.maxBytes / blob.size) * 0.93);
        canvas = draw(scale);
        blob = await enc(canvas, q);
      }
      notes.push("PNG has no quality setting, so the image size was reduced to fit the file limit");
    } else {
      for (let round = 0; round < 6; round++) {
        let lo = 0.05, hi = q, best = null;
        const floor = await enc(canvas, lo);
        if (floor.size <= o.maxBytes) {
          best = floor;
          for (let i = 0; i < 7; i++) {
            const mid = (lo + hi) / 2, b = await enc(canvas, mid);
            if (b.size <= o.maxBytes) {
              best = b;
              lo = mid;
            } else hi = mid;
          }
          blob = best;
          q = lo;
          break;
        }
        scale *= Math.max(0.5, Math.sqrt(o.maxBytes / floor.size) * 0.92);
        canvas = draw(scale);
        q = Math.min(q, 0.7);
        blob = floor;
        if (round === 5) notes.push("The file limit could not be reached");
      }
    }
    if (blob.size > o.maxBytes) notes.push("The file limit could not be reached");
  }
  const outW = canvas.width, outH = canvas.height;
  canvas.width = canvas.height = 0;
  if (o.dpi) blob = await PZ.setDpi(blob, o.dpi);
  return { blob, width: outW, height: outH, scale: +scale.toFixed(3), quality: fmt === "png" ? null : +q.toFixed(2), bytes: blob.size, notes };
};

/* ---------- zip (store) ---------- */
PZ.zip = async function (files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const now = new Date(), dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const data = f.bytes || new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.name), crc = (PZ.crc32(data) ^ 0xffffffff) >>> 0;
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 0x0800, true);
    head.setUint16(10, dosTime, true);
    head.setUint16(12, dosDate, true);
    head.setUint32(14, crc, true);
    head.setUint32(18, data.length, true);
    head.setUint32(22, data.length, true);
    head.setUint16(26, name.length, true);
    parts.push(head.buffer, name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(12, dosTime, true);
    c.setUint16(14, dosDate, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    central.push(c.buffer, name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + (p.byteLength ?? p.length), 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: "application/zip" });
};
