"use strict";
// Model coordinates are right, up, toward the viewer. Image rows run downward.
const VoxelPhoto = (() => {
  const byte = (v) => Math.min(255, Math.max(0, Math.round(v)));
  function palette(pixels, limit, ids) {
    // Median cut weighted by the number of occupied cells. Avoid splitting identical values.
    function box(list) {
      const lo = [255, 255, 255],
        hi = [0, 0, 0];
      for (const i of list)
        for (let c = 0; c < 3; c++) {
          const v = pixels[i * 4 + c];
          lo[c] = Math.min(lo[c], v);
          hi[c] = Math.max(hi[c], v);
        }
      const spans = hi.map((v, c) => v - lo[c]),
        span = Math.max(...spans);
      return { list, c: spans.indexOf(span), score: span * Math.sqrt(list.length) };
    }
    let boxes = [box(ids)];
    while (boxes.length < limit) {
      let b = boxes.reduce((a, b) => (a.score > b.score ? a : b));
      if (!b.score) break;
      const { list, c } = b,
        val = (i) => pixels[list[i] * 4 + c];
      list.sort((a, b) => pixels[a * 4 + c] - pixels[b * 4 + c]);
      let m = list.length >> 1,
        k = m;
      while (k < list.length && val(k) === val(k - 1)) k++;
      while (m > 0 && val(m) === val(m - 1)) m--;
      if (m && list.length - m < k) k = m;
      boxes[boxes.indexOf(b)] = box(list.slice(0, k));
      boxes.push(box(list.slice(k)));
    }
    const index = new Uint8Array(pixels.length / 4);
    const colors = boxes.map(({ list }, j) => {
      const sum = [0, 0, 0];
      for (const i of list) {
        index[i] = j + 1;
        for (let c = 0; c < 3; c++) sum[c] += pixels[4 * i + c];
      }
      return sum.map((v) => byte(v / list.length));
    });
    return { colors, index };
  }
  function build(w, h, rgba, o, depth) {
    if (
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      w < 1 ||
      h < 1 ||
      w > 128 ||
      h > 128 ||
      rgba.length !== 4 * w * h ||
      !(o.layers >= 1 && o.layers <= 48) ||
      !Number.isInteger(o.layers) ||
      !(o.colors >= 2 && o.colors <= 255) ||
      !Number.isInteger(o.colors) ||
      (o.mode === "map" && depth?.length !== rgba.length)
    )
      throw Error("Invalid grid or depth settings");
    const z = new Uint8Array(w * h),
      rgb = new Uint8Array(rgba.length),
      ids = [];
    let count = 0,
      d = 0;
    const lum = (a, i) => a[i] * 0.2126 + a[i + 1] * 0.7152 + a[i + 2] * 0.0722;
    for (let i = 0; i < w * h; i++) {
      const j = i * 4,
        v = lum(rgba, j);
      if (
        rgba[j + 3] < Math.max(1, o.alpha ?? 1) ||
        (o.white && Math.min(rgba[j], rgba[j + 1], rgba[j + 2]) >= o.white)
      )
        continue;
      const light = o.mode === "map" ? lum(depth, j) : v;
      let f = o.mode === "flat" ? 1 : o.invert ? 1 - light / 255 : light / 255;
      const height = 1 + Math.round((o.layers - 1) * Math.pow(Math.min(1, Math.max(0, f)), o.gamma ?? 1));
      count += height;
      z[i] = height;
      d = Math.max(height, d);
      for (let c = 0; c < 3; c++) rgb[j + c] = byte(v + (rgba[j + c] - v) * (o.saturation ?? 1));
      ids.push(i);
    }
    if (!count) return null;
    return { w, h, d, z, count, ...palette(rgb, o.colors, ids) };
  }
  // Emit only outward surfaces. Merge vertical runs between neighboring heights.
  const normals = [
    [0, 0, 1],
    [0, 0, -1],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ];
  function faces(m, emit, view) {
    const { w, h, z, index } = m;
    const see = normals.map((n) => !view || n[0] * view[0] + n[1] * view[1] + n[2] * view[2] > 1e-8);
    for (let row = 0; row < h; row++) {
      const y = view && view[1] < 0 ? h - row - 1 : row;
      for (let col = 0; col < w; col++) {
        // Draw columns back to front for the orthographic preview.
        const x = view && view[0] < 0 ? w - col - 1 : col,
          i = (h - y - 1) * w + x,
          k = z[i],
          id = index[i] - 1;
        if (!k) continue;
        const l = x ? z[i - 1] : 0,
          r = x < w - 1 ? z[i + 1] : 0,
          t = y < h - 1 ? z[i - w] : 0,
          b = y ? z[i + w] : 0;
        // Origin and two edge vectors. Their cross product points outwards.
        if (see[0]) emit(id, 0, x, y, k, 1, 0, 0, 0, 1, 0);
        if (see[1]) emit(id, 1, x + 1, y, 0, -1, 0, 0, 0, 1, 0);
        if (see[2] && r < k) emit(id, 2, x + 1, y, r, 0, 1, 0, 0, 0, k - r);
        if (see[3] && l < k) emit(id, 3, x, y, l, 0, 0, k - l, 0, 1, 0);
        if (see[4] && t < k) emit(id, 4, x, y + 1, t, 0, 0, k - t, 1, 0, 0);
        if (see[5] && b < k) emit(id, 5, x, y, b, 1, 0, 0, 0, 0, k - b);
      }
    }
  }
  function vox(m) {
    const { w, h, d, z, count, colors, index } = m;
    const buf = new Uint8Array(1096 + 4 * count),
      view = new DataView(buf.buffer);
    let offset = 0;
    function int(n) {
      view.setUint32(offset, n, true);
      offset += 4;
    }
    function tag(s) {
      for (const c of s) buf[offset++] = c.charCodeAt(0);
    }
    function chunk(s, n, children = 0) {
      tag(s);
      int(n);
      int(children);
    }
    tag("VOX ");
    int(150);
    chunk("MAIN", 0, buf.length - 20);
    chunk("SIZE", 12);
    int(w);
    int(d);
    int(h);
    chunk("XYZI", 4 + count * 4);
    int(count);
    for (let i = 0; i < z.length; i++)
      for (let j = 0; j < z[i]; j++) {
        buf[offset++] = i % w;
        buf[offset++] = d - 1 - j;
        buf[offset++] = h - 1 - Math.floor(i / w);
        buf[offset++] = index[i];
      }
    chunk("RGBA", 1024);
    for (const rgb of colors) {
      buf.set(rgb, offset);
      buf[offset + 3] = 255;
      offset += 4;
    }
    return buf;
  }
  function glb(m) {
    let n = 0;
    faces(m, () => n++);
    const vertices = 4 * n,
      bytes = vertices * 36,
      bin = bytes + 24 * n;
    const data = new Float32Array(vertices * 9),
      tri = new Uint32Array(n * 6);
    const linear = m.colors.map((row) =>
      row.map((v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4)),
    );
    const min = [Infinity, Infinity, Infinity],
      max = min.map((v) => -v);
    let j = 0;
    faces(m, (id, side, x, y, z, a, b, c, e, f, g) => {
      const v = j * 4;
      for (let i = 0; i < 4; i++) {
        const u = +(i === 1 || i === 2),
          t = +(i > 1),
          k = (v + i) * 9;
        data[k] = x + a * u + e * t - m.w / 2;
        data[k + 1] = y + b * u + f * t - m.h / 2;
        data[k + 2] = z + c * u + g * t - m.d / 2;
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis], data[k + axis]);
          max[axis] = Math.max(max[axis], data[k + axis]);
        }
        data.set(normals[side], k + 3);
        data.set(linear[id], k + 6);
      }
      tri.set([v, v + 1, v + 2, v, v + 2, v + 3], 6 * j++);
    });
    const doc = {
      asset: { version: "2.0", generator: "PhotoZone 3D Voxel Photo Studio" },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, scale: [0.01, 0.01, 0.01] }],
      meshes: [
        { primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, indices: 3, material: 0 }] },
      ],
      materials: [{ pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.88 } }],
      buffers: [{ byteLength: bin }],
      bufferViews: [
        { buffer: 0, byteLength: bytes, byteStride: 36, target: 34962 },
        { buffer: 0, byteOffset: bytes, byteLength: bin - bytes, target: 34963 },
      ],
      accessors: [
        ...[0, 12, 24].map((byteOffset) => ({
          bufferView: 0,
          byteOffset,
          componentType: 5126,
          count: vertices,
          type: "VEC3",
          ...(!byteOffset ? { min, max } : {}),
        })),
        { bufferView: 1, componentType: 5125, count: n * 6, type: "SCALAR" },
      ],
    };
    const json = new TextEncoder().encode(JSON.stringify(doc)),
      len = (json.length + 3) & ~3;
    const out = new Uint8Array(28 + len + bin);
    new Uint32Array(out.buffer, 0, 5).set([0x46546c67, 2, out.length, len, 0x4e4f534a]);
    out.fill(32, 20, 20 + len);
    out.set(json, 20);
    new Uint32Array(out.buffer, 20 + len, 2).set([bin, 0x004e4942]);
    out.set(new Uint8Array(data.buffer), 28 + len);
    out.set(new Uint8Array(tri.buffer), 28 + len + bytes);
    return out;
  }
  return { build, faces, normals, vox, glb };
})();
if (typeof module !== "undefined") module.exports = VoxelPhoto;
