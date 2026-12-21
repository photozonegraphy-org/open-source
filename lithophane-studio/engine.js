"use strict";
const Litho = (() => {
  const pi = Math.PI,
    clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  function plan(s, aspect, cap = 520) {
    const round = s.shape === "tube",
      arc = s.shape === "arc";
    if (
      !Number.isFinite(aspect) ||
      aspect <= 0 ||
      ![s.width, s.pitch, s.min, s.max, s.border, s.angle].every(Number.isFinite) ||
      s.width < 40 ||
      s.width > 300 ||
      s.pitch < 0.1 ||
      s.pitch > 2 ||
      s.min < 0.2 ||
      s.max > 8 ||
      s.max <= s.min ||
      s.border < 0 ||
      s.border > 10 ||
      s.angle < 15 ||
      s.angle > 240
    )
      throw Error("Invalid dimensions");
    const theta = round ? 2 * pi : arc ? (s.angle * pi) / 180 : 0;
    const w = s.width,
      r = theta ? w / theta : 0,
      b = s.border;
    const repeats = round && s.pair ? 2 : 1;
    const span = (round ? w : w - 2 * b) / repeats;
    const height = span / clamp(aspect, 0.4, 2.5) + 2 * b;
    const step = Math.max(s.pitch, w / cap, height / cap, Math.sqrt((w * height) / 150000));
    const nx = 2 * Math.ceil(Math.max(round ? 64 : 18, w / step) / 2),
      ny = Math.max(12, Math.ceil(height / step));
    const cols = round ? nx : nx + 1,
      count = (ny + 1) * cols;
    const faces = 4 * (nx * ny + nx + (round ? 0 : ny));
    return {
      w,
      h: height,
      nx,
      ny,
      cols,
      round,
      r,
      theta,
      repeats,
      span,
      b,
      count,
      faces,
      spacing: Math.max(w / nx, height / ny),
    };
  }
  function sample(image, u, v) {
    const { data, width, height } = image;
    const x = clamp(u, 0, 1) * (width - 1),
      y = clamp(v, 0, 1) * (height - 1),
      i = x | 0,
      j = y | 0;
    const k = j * width + i,
      l = k + (i < width - 1 ? 1 : 0),
      d = j < height - 1 ? width : 0;
    const a = x - i,
      b = y - j;
    return (data[k] * (1 - a) + data[l] * a) * (1 - b) + (data[k + d] * (1 - a) + data[l + d] * a) * b;
  }
  function thickness(s, p, image) {
    const { w, h, nx, ny, cols, span, round, b, repeats } = p;
    const values = new Float32Array(p.count);
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i < cols; i++) {
        const x = (w * i) / nx,
          y = (h * j) / ny;
        const frame = b > 0 && (y <= b || y >= h - b || (!round && (x <= b || x >= w - b)));
        let u = round ? i / nx : (x - b) / span;
        // Each half of a paired shade faces outward with its own upright image.
        if (repeats === 2) u = (u * 2 + 0.5) % 1;
        else if (round) u = u % 1;
        const v = (y - b) / (h - 2 * b);
        let gray = sample(image, s.mirror ? 1 - u : u, v);
        gray = clamp((gray - 0.5) * s.contrast + 0.5 + s.brightness, 0, 1) ** s.gamma;
        const t = s.invert ? gray : 1 - gray;
        values[j * cols + i] = frame ? s.max : s.min + (s.max - s.min) * t;
      }
    return values;
  }
  function build(s, p, values) {
    const { w, h, nx, ny, round, r, theta, count: n, cols } = p;
    const vertices = new Float32Array(n * 6),
      tri = new Uint32Array(p.faces * 3);
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < cols; i++) {
      const f = i / nx,
        angle = (f - 0.5) * theta,
        sa = Math.sin(angle),
        ca = Math.cos(angle);
      for (let j = 0; j <= ny; j++) {
        const k = j * cols + i;
        for (let side = 0; side < 2; side++) {
          const t = side ? 0 : values[k],
            offset = (k + n * side) * 3;
          vertices[offset] = theta ? (r + t) * sa : w * (f - 0.5);
          vertices[offset + 1] = theta ? r - (r + t) * ca : -t;
          vertices[offset + 2] = h * (1 - j / ny);
          for (let a = 0; a < 3; a++) {
            min[a] = Math.min(min[a], vertices[offset + a]);
            max[a] = Math.max(max[a], vertices[offset + a]);
          }
        }
      }
    }
    let cursor = 0;
    function face(a, b, c) {
      tri[cursor++] = a;
      tri[cursor++] = b;
      tri[cursor++] = c;
    }
    function wall(a, b) {
      face(b, a, n + a);
      face(b, n + a, n + b);
    }
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const a = y * cols + x,
          b = y * cols + ((x + 1) % cols),
          c = a + cols,
          d = b + cols;
        face(a, c, b);
        face(b, c, d);
        face(a + n, b + n, c + n);
        face(b + n, d + n, c + n);
        if (!y) wall(b, a);
        if (y === ny - 1) wall(c, d);
        if (!round) {
          if (x === 0) wall(a, c);
          if (x === nx - 1) wall(d, b);
        }
      }
    if (cursor !== tri.length) throw Error("Unexpected triangle count");
    return { vertices, tri, min, max };
  }
  function stl({ vertices: v, tri }) {
    const buffer = new ArrayBuffer(84 + (tri.length / 3) * 50),
      a = new DataView(buffer);
    a.setUint32(80, tri.length / 3, true);
    let offset = 84;
    function put(x) {
      a.setFloat32(offset, x, true);
      offset += 4;
    }
    for (let i = 0; i < tri.length; i += 3) {
      const j = tri[i] * 3,
        k = tri[i + 1] * 3,
        l = tri[i + 2] * 3;
      const ax = v[k] - v[j],
        ay = v[k + 1] - v[j + 1],
        az = v[k + 2] - v[j + 2];
      const bx = v[l] - v[j],
        by = v[l + 1] - v[j + 1],
        bz = v[l + 2] - v[j + 2];
      const x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx,
        len = Math.hypot(x, y, z);
      if (!(len > 0)) throw Error("Zero area triangle");
      put(x / len);
      put(y / len);
      put(z / len);
      for (let q = i; q < i + 3; q++) {
        const o = tri[q] * 3;
        put(v[o]);
        put(v[o + 1]);
        put(v[o + 2]);
      }
      offset += 2;
    }
    return buffer;
  }
  async function threeMF({ vertices: v, tri }, zip, progress) {
    const chunks = [],
      enc = new TextEncoder();
    let error,
      done = false;
    const archive = new zip.Zip((e, part, last) => {
      if (e) error = e;
      else chunks.push(part);
      done = last;
    });
    function entry(name) {
      const f = new zip.ZipDeflate(name, { level: 3 });
      archive.add(f);
      return f;
    }
    const header = '<?xml version="1.0" encoding="UTF-8"?>';
    entry("[Content_Types].xml").push(
      enc.encode(
        header +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
      ),
      true,
    );
    entry("_rels/.rels").push(
      enc.encode(
        header +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
      ),
      true,
    );
    const model = entry("3D/3dmodel.model");
    let xml =
      header +
      '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>';
    const flush = async (i) => {
      model.push(enc.encode(xml), false);
      xml = "";
      if (error) throw error;
      await progress(i / (tri.length + v.length));
    };
    try {
      for (let i = 0; i < v.length; i += 3) {
        xml +=
          '<vertex x="' +
          v[i].toFixed(6) +
          '" y="' +
          v[i + 1].toFixed(6) +
          '" z="' +
          v[i + 2].toFixed(6) +
          '"/>';
        if (i % 24576 === 0) await flush(i);
      }
      xml += "</vertices><triangles>";
      for (let i = 0; i < tri.length; i += 3) {
        xml += '<triangle v1="' + tri[i] + '" v2="' + tri[i + 1] + '" v3="' + tri[i + 2] + '"/>';
        if (i % 24576 === 0) await flush(i + v.length);
      }
      model.push(
        enc.encode(
          xml + '</triangles></mesh></object></resources><build><item objectid="1"/></build></model>',
        ),
        true,
      );
      archive.end();
      if (!done || error) throw error || Error("Incomplete archive");
      return new Blob(chunks, { type: "model/3mf" });
    } finally {
      if (!done) archive.terminate();
    }
  }
  // The back and the outermost vertex bound each column along its radial axis.
  function bounds(p, values) {
    const { w, h, nx, ny, cols, r, theta } = p,
      min = [Infinity, Infinity, 0],
      max = [-Infinity, -Infinity, Math.fround(h)];
    const peak = new Float32Array(cols);
    for (let i = 0; i < values.length; i++) peak[i % cols] = Math.max(peak[i % cols], values[i]);
    for (let i = 0; i < cols; i++) {
      const angle = (i / nx - 0.5) * theta;
      for (const t of [0, peak[i]]) {
        const x = Math.fround(theta ? (r + t) * Math.sin(angle) : w * (i / nx - 0.5));
        const y = Math.fround(theta ? r - (r + t) * Math.cos(angle) : -t);
        min[0] = Math.min(min[0], x);
        min[1] = Math.min(min[1], y);
        max[0] = Math.max(max[0], x);
        max[1] = Math.max(max[1], y);
      }
    }
    return { min, max };
  }
  return { plan, sample, thickness, build, stl, threeMF, bounds };
})();
if (typeof module !== "undefined") module.exports = Litho;
