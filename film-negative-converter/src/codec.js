function filmCodec() {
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
  async function decode(file) {
    if (file.size > 160_000_000) throw Error("File exceeds 160 MB.");
    const a = new Uint8Array(await file.slice(0, 32).arrayBuffer());
    if (sig.every((v, i) => a[i] === v)) {
      if (a[24] === 16) return read16(file);
    } else if ((a[0] === 73 && a[1] === 73) || (a[0] === 77 && a[1] === 77))
      return tiff(await file.arrayBuffer());
    else if (!(a[0] === 255 && a[1] === 216) && String.fromCharCode(...a.subarray(8, 12)) !== "WEBP")
      throw Error("Open JPEG, PNG, WebP or uncompressed TIFF.");
    const im = await createImageBitmap(file);
    try {
      let w = im.width,
        h = im.height,
        format = "8-bit RGB";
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
  function tiff(buffer) {
    const dv = new DataView(buffer),
      little = dv.getUint8(0) === 73;
    const u16 = (i) => dv.getUint16(i, little),
      u32 = (i) => dv.getUint32(i, little);
    const start = u32(4);
    if (u16(2) !== 42 || start < 8 || u16(start) > 1024) throw Error("Use a standard uncompressed TIFF.");
    const tags = new Map();
    for (let i = 0; i < u16(start); i++) {
      const k = start + 2 + i * 12,
        type = u16(k + 2),
        n = u32(k + 4),
        tag = u16(k);
      if (![256, 257, 258, 259, 262, 273, 274, 277, 278, 279, 284, 317, 339].includes(tag)) continue;
      const step = type === 3 ? 2 : 4;
      if (![3, 4].includes(type) || n < 1 || n > 16000) throw Error("Unsupported TIFF fields.");
      const offset = n * step <= 4 ? k + 8 : u32(k + 8);
      tags.set(
        tag,
        Array.from({ length: n }, (_, i) => (step === 2 ? u16(offset + step * i) : u32(offset + step * i))),
      );
    }
    const get = (key, fallback) => tags.get(key)?.[0] ?? fallback;
    const w = get(256),
      h = get(257),
      bits = get(258),
      ch = get(277, 1),
      photo = get(262),
      rows = get(278, h);
    check(w, h);
    if (
      get(259, 1) !== 1 ||
      get(284, 1) !== 1 ||
      get(274, 1) !== 1 ||
      get(317, 1) !== 1 ||
      ![8, 16].includes(bits) ||
      tags.get(258).some((b) => b !== bits) ||
      tags.get(339)?.some((n) => n !== 1) ||
      !((photo === 2 && ch === 3) || ([0, 1].includes(photo) && ch === 1)) ||
      !rows
    )
      throw Error("Use uncompressed, upright 8/16-bit RGB or grayscale TIFF without alpha.");
    const offsets = tags.get(273),
      lengths = tags.get(279),
      count = Math.ceil(h / rows);
    if (offsets?.length !== count || lengths?.length !== count)
      throw Error("Invalid TIFF strips. Save as a non-tiled TIFF.");
    const src = bits === 16 ? new Uint16Array(w * h * 4) : new Uint8ClampedArray(w * h * 4);
    const max = bits === 16 ? 65535 : 255;
    for (let s = 0, p = 0; s < count; s++) {
      let j = offsets[s];
      const pixels = Math.min(h - s * rows, rows) * w,
        len = pixels * ch * (bits / 8);
      if (lengths[s] < len || j + len > buffer.byteLength) throw Error("Incomplete TIFF data.");
      for (let i = 0; i < pixels; i++, p += 4) {
        for (let c = 0; c < ch; c++, j += bits / 8) src[p + c] = bits === 16 ? u16(j) : dv.getUint8(j);
        if (ch === 1) src[p] = src[p + 1] = src[p + 2] = photo === 0 ? max - src[p] : src[p];
        src[p + 3] = max;
      }
    }
    return { w, h, src, format: bits + "-bit TIFF · first image" };
  }
  function writeTiff({ w, h, src }) {
    check(w, h);
    const bytes = w * h * 6;
    const out = new Uint8Array(192 + bytes),
      dv = new DataView(out.buffer);
    const u16 = (i, v) => dv.setUint16(i, v, true),
      u32 = (i, v) => dv.setUint32(i, v, true);
    u16(0, 0x4949);
    u16(2, 42);
    u32(4, 8);
    const fields = [
      [256, 4, w],
      [257, 4, h],
      [258, 3, 172, 3],
      [259, 3, 1],
      [262, 3, 2],
      [273, 4, 192],
      [277, 3, 3],
      [278, 4, h],
      [279, 4, bytes],
      [282, 5, 180],
      [283, 5, 180],
      [284, 3, 1],
      [296, 3, 2],
    ];
    u16(8, fields.length);
    fields.forEach(([id, type, value, count], i) => {
      const p = 10 + 12 * i;
      u16(p, id);
      u16(p + 2, type);
      u32(p + 4, count || 1);
      u32(p + 8, value);
    });
    u16(172, 16);
    u16(174, 16);
    u16(176, 16);
    u32(180, 300);
    u32(184, 1);
    for (let i = 0, p = 192; i < src.length; i += 4) {
      const alpha = src[i + 3] / 65535;
      for (let c = 0; c < 3; c++, p += 2) u16(p, Math.round(src[i + c] * alpha));
    }
    return new Blob([out], { type: "image/tiff" });
  }
  return { decode, encode, writeTiff };
}
if (typeof module !== "undefined") module.exports = filmCodec;
