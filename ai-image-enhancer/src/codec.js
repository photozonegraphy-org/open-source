function enhanceCodec() {
  const limit = 24_000_000;
  function check(w, h) {
    if (
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      Math.min(w, h) < 16 ||
      Math.max(w, h) > 16000 ||
      w * h > limit
    )
      throw Error("Choose a photo up to 24 megapixels, with each side between 16 and 16,000 px.");
  }
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const table = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let j = 0; j < 8; j++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1;
    return i >>> 0;
  });
  function crc(a) {
    let c = -1;
    for (let i = 0; i < a.length; i++) c = table[(c ^ a[i]) & 255] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  }
  function chunk(type, data) {
    const a = new Uint8Array(data.length + 12),
      v = new DataView(a.buffer);
    v.setUint32(0, data.length);
    a.set(new TextEncoder().encode(type), 4);
    a.set(data, 8);
    v.setUint32(data.length + 8, crc(a.subarray(4, -4)));
    return a;
  }
  async function encode(data, w, h, mask = false) {
    const wide = data.BYTES_PER_ELEMENT === 2;
    const header = new Uint8Array(13),
      view = new DataView(header.buffer);
    view.setUint32(0, w);
    view.setUint32(4, h);
    header[8] = wide ? 16 : 8;
    header[9] = mask ? 0 : 6;
    const row = w * (mask ? 1 : 4);
    let i = 0;
    const stream = new ReadableStream({
      pull(controller) {
        if (i === h) {
          controller.close();
          return;
        }
        const raw = new Uint8Array(1 + row * (wide ? 2 : 1));
        if (wide)
          for (let j = 0; j < row; j++) {
            const v = data[i * row + j];
            raw[1 + 2 * j] = v >> 8;
            raw[2 + 2 * j] = v & 255;
          }
        else raw.set(data.subarray(i * row, (i + 1) * row), 1);
        controller.enqueue(raw);
        i++;
      },
    });
    const bytes = new Uint8Array(
      await new Response(stream.pipeThrough(new CompressionStream("deflate"))).arrayBuffer(),
    );
    return new Blob([sig, chunk("IHDR", header), chunk("IDAT", bytes), chunk("IEND", new Uint8Array())], {
      type: "image/png",
    });
  }
  function paeth(x, y, z) {
    const a = Math.abs(y - z),
      b = Math.abs(x - z),
      c = Math.abs(x + y - 2 * z);
    return a <= b && a <= c ? x : b <= c ? y : z;
  }
  async function read16(file) {
    const data = new Uint8Array(await file.arrayBuffer()),
      v = new DataView(data.buffer);
    const w = v.getUint32(16),
      h = v.getUint32(20);
    check(w, h);
    const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[data[25]];
    if (!channels || data[28] || data[26] || data[27])
      throw Error("Choose a non-interlaced grayscale or RGB 16-bit PNG.");
    const chunks = [];
    let end = false;
    for (let i = 8; i + 12 <= data.length;) {
      const len = v.getUint32(i),
        id = String.fromCharCode(...data.subarray(i + 4, i + 8));
      if (i + 12 + len > data.length || crc(data.subarray(i + 4, i + 8 + len)) !== v.getUint32(i + 8 + len))
        throw Error("Damaged PNG chunk");
      if (id === "tRNS" || id === "acTL")
        throw Error("Convert color-key transparency or animation to a static RGBA PNG first.");
      if (id === "IDAT") chunks.push(data.subarray(i + 8, i + 8 + len));
      if (id === "IEND") {
        end = true;
        break;
      }
      i += 12 + len;
    }
    if (!end) throw Error("Truncated PNG");
    const reader = new Blob(chunks).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
    const step = 2 * channels,
      row = step * w + 1,
      buf = new Uint8Array(h * row);
    let pos = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length + pos > buf.length) {
        await reader.cancel();
        throw Error("Invalid PNG length");
      }
      buf.set(value, pos);
      pos += value.length;
    }
    if (pos !== buf.length) throw Error("Incomplete PNG image");
    const src = new Uint16Array(w * h * 4),
      raw = new DataView(buf.buffer);
    for (let y = 0, p = 0; y < h; y++) {
      const base = y * row,
        filter = buf[base];
      if (filter > 4) throw Error("Invalid PNG predictor");
      for (let x = 1; x < row; x++) {
        const i = base + x,
          l = x > step ? buf[i - step] : 0,
          t = y ? buf[i - row] : 0,
          d = y && x > step ? buf[i - row - step] : 0;
        buf[i] +=
          filter === 0
            ? 0
            : filter === 1
              ? l
              : filter === 2
                ? t
                : filter === 3
                  ? (l + t) >> 1
                  : paeth(l, t, d);
      }
      for (let x = 1; x < row; x += step) {
        const i = base + x;
        src[p++] = raw.getUint16(i);
        src[p++] = raw.getUint16(channels < 3 ? i : i + 2);
        src[p++] = raw.getUint16(channels < 3 ? i : i + 4);
        src[p++] = channels % 2 === 0 ? raw.getUint16(i + step - 2) : 65535;
      }
    }
    return { w, h, src, format: "16-bit PNG · raw samples" };
  }
  function fits(data) {
    const fields = {},
      decoder = new TextDecoder("ascii");
    let i = 0;
    for (; i + 80 <= Math.min(1048576, data.byteLength); i += 80) {
      const line = decoder.decode(new Uint8Array(data, i, 80)),
        k = line.slice(0, 8).trim();
      if (k === "END") break;
      if (line[8] === "=") fields[k] = line.slice(10).split("/")[0].trim();
    }
    const w = +fields.NAXIS1,
      h = +fields.NAXIS2,
      start = Math.ceil((i + 80) / 2880) * 2880;
    if (
      fields.SIMPLE !== "T" ||
      +fields.NAXIS !== 2 ||
      +fields.BITPIX !== 16 ||
      fields.BZERO === undefined ||
      +fields.BZERO !== 32768 ||
      +(fields.BSCALE ?? 1) !== 1 ||
      fields.BLANK ||
      fields.BAYERPAT ||
      fields.GROUPS === "T" ||
      i >= 1048576
    )
      throw Error(
        "FITS support is limited to unsigned 16-bit mono primary images (BZERO 32768, BSCALE 1) without Bayer patterns or missing values.",
      );
    check(w, h);
    if (data.byteLength < start + 2 * w * h) throw Error("Incomplete FITS image");
    const v = new DataView(data, start),
      src = new Uint16Array(w * h * 4);
    for (let y = 0, p = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const sample = v.getInt16(((h - 1 - y) * w + x) * 2) + 32768;
        src[p++] = sample;
        src[p++] = sample;
        src[p++] = sample;
        src[p++] = 65535;
      }
    return { w, h, src, format: "FITS · 16-bit mono · bottom row first" };
  }
  async function decode(file, offerResize) {
    if (file.size > 80_000_000) throw Error("File exceeds 80 MB.");
    const a = new Uint8Array(await file.slice(0, 32).arrayBuffer());
    if (sig.every((v, i) => a[i] === v)) {
      if (a[24] === 16) return read16(file);
    } else if (String.fromCharCode(...a.subarray(0, 8)) === "SIMPLE  ") return fits(await file.arrayBuffer());
    else if (!(a[0] === 255 && a[1] === 216) && String.fromCharCode(...a.subarray(8, 12)) !== "WEBP")
      throw Error("Open JPEG, PNG, WebP or supported mono FITS.");
    const im = await createImageBitmap(file);
    try {
      let w = im.width,
        h = im.height,
        format = "8-bit RGB";
      if (w * h > limit && w * h <= 64000000 && offerResize) {
        const ratio = Math.min(Math.sqrt(24000000 / (w * h)), 16000 / Math.max(w, h));
        w = Math.floor(w * ratio);
        h = Math.floor(h * ratio);
        check(w, h);
        if (!(await offerResize(im.width, im.height, w, h)))
          throw Error("Import canceled. No file was changed.");
        format = "8-bit copy from " + im.width + " × " + im.height;
      }
      check(w, h);
      const c = new OffscreenCanvas(w, h),
        ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(im, 0, 0, w, h);
      return { w, h, src: ctx.getImageData(0, 0, w, h).data, format };
    } finally {
      im.close();
    }
  }
  return { decode, encode };
}
if (typeof module !== "undefined") module.exports = enhanceCodec;
