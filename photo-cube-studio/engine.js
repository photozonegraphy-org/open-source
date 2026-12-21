"use strict";
// Local right, up and outward axes for each face. +Y is up. Camera looks down -Z.
function CubeGeometry() {
  const X = [1, 0, 0],
    Y = [0, 1, 0],
    Z = [0, 0, 1],
    L = [-1, 0, 0],
    D = [0, -1, 0],
    B = [0, 0, -1];
  const axes = [
    [X, Y, Z],
    [B, Y, X],
    [L, Y, B],
    [Z, Y, L],
    [X, B, Y],
    [X, Z, D],
  ];
  const names = ["Front", "Right", "Back", "Left", "Top", "Base"];
  const views = [
    [0, 0],
    [-90, 0],
    [180, 0],
    [90, 0],
    [0, 90],
    [0, -90],
  ];
  const rad = Math.PI / 180;
  function rotate(yaw, pitch, roll) {
    const [a, b, c] = [yaw * rad, pitch * rad, roll * rad];
    const ca = Math.cos(a),
      sa = Math.sin(a),
      cb = Math.cos(b),
      sb = Math.sin(b),
      cc = Math.cos(c),
      sc = Math.sin(c);
    return ([x, y, z]) => {
      const u = ca * x + sa * z,
        v = ca * z - sa * x,
        t = cb * y - sb * v;
      return [cc * u - sc * t, sc * u + cc * t, sb * y + cb * v];
    };
  }
  function pose(s, t) {
    const k = (s.reverse ? -1 : 1) * t * 2 * Math.PI;
    const a = s.yaw,
      b = s.pitch,
      c = s.roll;
    if (s.path === "nod") return [a + 35 * Math.sin(k), b + 18 * (Math.cos(k) - 1), c];
    if (s.path === "flipmove") return [a, b + k / rad, c];
    if (s.path === "tumble") return [a + k / rad, b + k / rad, c + 24 * Math.sin(k)];
    return [a + k / rad, b, c];
  }
  function camera(s, size, t) {
    const r = rotate(...pose(s, t)),
      d = s.distance,
      f = 0.5 * size * Math.sqrt((d * d) / 3 - 1) * s.zoom;
    const visible = [];
    for (let i = 0; i < 6; i++) {
      const [u, v, n] = axes[i].map(r);
      if (n[2] * d <= 1 + 1e-8) continue;
      const corners = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ].map(([a, b]) => {
        const p = n.map((z, k) => z + a * u[k] + b * v[k]);
        return [size / 2 + (f * p[0]) / (d - p[2]), size / 2 - (f * p[1]) / (d - p[2])];
      });
      visible.push({ i, u, v, n, corners });
    }
    return { d, f, visible };
  }
  function raster(pixels, size, textures, s, t) {
    pixels.fill(0);
    const { d, f, visible } = camera(s, size, t),
      mid = size * 0.5;
    for (const { i, u, v, n, corners } of visible) {
      const xx = corners.map((p) => p[0]),
        yy = corners.map((p) => p[1]);
      const l = Math.max(0, Math.floor(Math.min(...xx))),
        r = Math.min(size, Math.ceil(Math.max(...xx)));
      const top = Math.max(0, Math.floor(Math.min(...yy))),
        bottom = Math.min(size, Math.ceil(Math.max(...yy)));
      const { data, width: w } = textures[i];
      const light = 1 + s.light * (0.39 * Math.max(0, -0.46 * n[0] + 0.62 * n[1] + 0.63 * n[2]) - 0.32);
      const numerator = d * n[2] - 1;
      // Intersect camera rays with visible planes, then project into each face basis.
      for (let row = top; row < bottom; row++) {
        const y = (mid - row - 0.5) / f,
          h = n[2] - n[1] * y,
          m = y * u[1] - u[2],
          b = y * v[1] - v[2];
        for (let col = l; col < r; col++) {
          const x = (col + 0.5 - mid) / f,
            q = h - n[0] * x;
          if (q <= 0) continue;
          const depth = numerator / q;
          const a = d * u[2] + depth * (m + x * u[0]),
            z = d * v[2] + depth * (b + x * v[0]);
          if (Math.abs(a) > 1.000001 || Math.abs(z) > 1.000001) continue;
          const tx = Math.max(0, Math.min(w - 1.000001, (a + 1) * w * 0.5 - 0.5)),
            ty = Math.max(0, Math.min(w - 1.000001, (1 - z) * w * 0.5 - 0.5));
          const sx = tx | 0,
            sy = ty | 0,
            dx = tx - sx,
            dy = ty - sy;
          const src = (sy * w + sx) * 4,
            j = (row * size + col) * 4;
          const k0 = (1 - dx) * (1 - dy) * light,
            k1 = dx * (1 - dy) * light,
            k2 = (1 - dx) * dy * light,
            k3 = dx * dy * light;
          for (let ch = 0; ch < 3; ch++) {
            const e = src + ch;
            pixels[j + ch] =
              data[e] * k0 + data[e + 4] * k1 + data[e + w * 4] * k2 + data[e + w * 4 + 4] * k3;
          }
          pixels[j + 3] = 255;
        }
      }
    }
  }
  return { axes, names, views, rotate, pose, camera, raster };
}
function cubeGLB(textures) {
  if (textures.length !== 6) throw Error("Six faces required.");
  const { axes, names } = CubeGeometry();
  const bin = [],
    views = [],
    accessors = [],
    materials = [],
    images = [],
    primitives = [];
  let length = 0;
  function append(bytes, target) {
    const b = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      pad = -b.length & 3;
    const id = views.push({ buffer: 0, byteOffset: length, byteLength: b.length, target }) - 1;
    bin.push(b, new Uint8Array(pad));
    length += b.length + pad;
    return id;
  }
  function attr(data, type, count, range = {}) {
    const index = data instanceof Uint16Array;
    return (
      accessors.push({
        bufferView: append(data, index ? 34963 : 34962),
        componentType: index ? 5123 : 5126,
        count,
        type,
        ...range,
      }) - 1
    );
  }
  const uv = attr(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), "VEC2", 4);
  const indices = attr(new Uint16Array([0, 2, 1, 0, 3, 2]), "SCALAR", 6);
  for (const [i, [u, v, n]] of axes.entries()) {
    const vertices = [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ].map(([a, b]) => n.map((z, k) => (z + a * u[k] + b * v[k]) * 0.5));
    const lo = n.map((_, k) => Math.min(...vertices.map((p) => p[k]))),
      hi = n.map((_, k) => Math.max(...vertices.map((p) => p[k])));
    const position = attr(new Float32Array(vertices.flat()), "VEC3", 4, { min: lo, max: hi });
    const normal = attr(new Float32Array([...n, ...n, ...n, ...n]), "VEC3", 4);
    images.push({ name: names[i], bufferView: append(textures[i]), mimeType: "image/png" });
    materials.push({
      name: names[i],
      pbrMetallicRoughness: { baseColorTexture: { index: i }, metallicFactor: 0, roughnessFactor: 0.85 },
    });
    primitives.push({
      attributes: { POSITION: position, NORMAL: normal, TEXCOORD_0: uv },
      indices,
      material: i,
    });
  }
  const scene = {
    asset: { version: "2.0", generator: "PhotoZone Graphy" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ name: "Photo cube", primitives }],
    buffers: [{ byteLength: length }],
    bufferViews: views,
    accessors,
    materials,
    images,
    textures: images.map((_, source) => ({ source, sampler: 0 })),
    samplers: [{ wrapS: 33071, wrapT: 33071 }],
  };
  const json = new TextEncoder().encode(JSON.stringify(scene)),
    pad = -json.length & 3;
  const header = new ArrayBuffer(20),
    v = new DataView(header);
  [0x46546c67, 2, 28 + json.length + pad + length, json.length + pad, 0x4e4f534a].forEach((n, i) =>
    v.setUint32(i * 4, n, true),
  );
  const chunk = new DataView(new ArrayBuffer(8));
  chunk.setUint32(0, length, true);
  chunk.setUint32(4, 0x004e4942, true);
  return new Blob([header, json, new Uint8Array(pad).fill(32), chunk, ...bin], { type: "model/gltf-binary" });
}
if (typeof module !== "undefined") module.exports = { CubeGeometry, cubeGLB };
