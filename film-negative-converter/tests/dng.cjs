// Small uncompressed Bayer DNG exercises the optional LibRaw path without a camera sample.
function dng() {
  const w = 160,
    h = 128,
    offset = 1024;
  const raw = Buffer.alloc(offset + w * h * 2);
  raw.write("II");
  raw.writeUInt16LE(42, 2);
  raw.writeUInt32LE(8, 4);
  let entry = 10,
    extra = 512;
  function tag(id, type, values) {
    const bytes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 10: 8 }[type];
    const data =
      typeof values === "string" ? Buffer.from(values + "\0") : Buffer.alloc(values.length * bytes);
    if (typeof values !== "string")
      values.forEach((val, k) => {
        if (bytes === 8) {
          data.writeInt32LE(val, k * 8);
          data.writeInt32LE(1, k * 8 + 4);
        } else data.writeUIntLE(val, k * bytes, bytes);
      });
    raw.writeUInt16LE(id, entry);
    raw.writeUInt16LE(type, entry + 2);
    raw.writeUInt32LE(data.length / bytes, entry + 4);
    if (data.length > 4) {
      raw.writeUInt32LE(extra, entry + 8);
      data.copy(raw, extra);
      extra += (data.length + 1) & ~1;
    } else data.copy(raw, entry + 8);
    entry += 12;
  }
  tag(254, 4, [0]);
  tag(256, 4, [w]);
  tag(257, 4, [h]);
  tag(258, 3, [16]);
  tag(259, 3, [1]);
  tag(262, 3, [32803]);
  tag(271, 2, "PhotoZone");
  tag(272, 2, "Test Bayer");
  tag(273, 4, [offset]);
  tag(274, 3, [1]);
  tag(277, 3, [1]);
  tag(278, 4, [h]);
  tag(279, 4, [w * h * 2]);
  tag(284, 3, [1]);
  tag(33421, 3, [2, 2]);
  tag(33422, 1, [0, 1, 1, 2]);
  tag(50706, 1, [1, 4, 0, 0]);
  tag(50707, 1, [1, 1, 0, 0]);
  tag(50708, 2, "PhotoZone Test Bayer");
  tag(50714, 3, [0]);
  tag(50717, 4, [65535]);
  tag(50721, 10, [1, 0, 0, 0, 1, 0, 0, 0, 1]);
  tag(50728, 5, [1, 1, 1]);
  tag(50778, 3, [21]);
  raw.writeUInt16LE((entry - 10) / 12, 8);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) raw.writeUInt16LE(1200 + 300 * x + 45 * y, offset + 2 * (y * w + x));
  return raw;
}

module.exports = dng;
