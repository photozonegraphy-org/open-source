"use strict";
// Orthographic projection and depth buffering use the same triangle order as the print model.
function drawLitho(canvas, mesh, values, state) {
  const { vertices, tri, min, max } = mesh;
  const n = vertices.length / 3,
    w = canvas.width,
    h = canvas.height;
  const out = canvas.getContext("2d"),
    frame = out.createImageData(w, h),
    data = frame.data;
  const depth = new Float32Array(w * h).fill(-Infinity);
  const projected = new Float32Array(vertices.length),
    levels = new Float32Array(n);
  const [mx, my, mz] = min.map((v, i) => (v + max[i]) * 0.5);
  const a = (state.yaw * Math.PI) / 180,
    b = (state.pitch * Math.PI) / 180;
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b);
  let extentX = 0,
    extentY = 0;
  for (let i = 0; i < n; i++) {
    const k = i * 3,
      x = vertices[k] - mx,
      y = vertices[k + 1] - my,
      z = vertices[k + 2] - mz,
      d = x * sa - y * ca;
    const u = x * ca + y * sa,
      v = z * cb - d * sb;
    projected[k] = u;
    projected[k + 1] = -v;
    projected[k + 2] = d * cb + z * sb;
    extentX = Math.max(extentX, Math.abs(u));
    extentY = Math.max(extentY, Math.abs(v));
    levels[i] = Math.min(1, 2.16 * state.power * Math.exp(-0.95 * values[i % values.length]));
  }
  const scale = 0.431 * state.zoom * Math.min(w / extentX, h / extentY);
  for (let k = 0; k < projected.length; k += 3) {
    projected[k] = w / 2 + projected[k] * scale;
    projected[k + 1] = h / 2 + projected[k + 1] * scale;
    projected[k + 2] *= scale;
  }
  const color = state.tint,
    lit = state.lit;
  for (let t = 0; t < tri.length; t += 3) {
    const i = tri[t],
      j = tri[t + 1],
      k = tri[t + 2];
    const A = i * 3,
      B = j * 3,
      C = k * 3;
    const x = projected[A],
      y = projected[A + 1],
      z = projected[A + 2];
    const ux = projected[B] - x,
      uy = projected[B + 1] - y,
      uz = projected[B + 2] - z;
    const vx = projected[C] - x,
      vy = projected[C + 1] - y,
      vz = projected[C + 2] - z;
    const det = ux * vy - uy * vx;
    if (det >= -1e-7) continue;
    const left = Math.max(0, Math.ceil(x + Math.min(0, ux, vx) - 0.5)),
      right = Math.min(w - 1, Math.floor(x + Math.max(0, ux, vx) - 0.5));
    const top = Math.max(0, Math.ceil(y + Math.min(0, uy, vy) - 0.5)),
      bottom = Math.min(h - 1, Math.floor(y + Math.max(0, uy, vy) - 0.5));
    const nx = uz * vy - uy * vz,
      ny = ux * vz - uz * vx;
    const face = -det / Math.sqrt(nx * nx + ny * ny + det * det);
    const light = 0.22 + 0.78 * Math.max(0, ((-0.38 * nx - 0.49 * ny - 0.77 * det) * face) / -det);
    const m = levels[i],
      du = levels[j] - m,
      dv = levels[k] - m;
    for (let row = top; row <= bottom; row++)
      for (let col = left; col <= right; col++) {
        const dx = col + 0.5 - x,
          dy = row + 0.5 - y;
        const u = (dx * vy - dy * vx) / det,
          v = (ux * dy - uy * dx) / det;
        if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
        const index = row * w + col,
          d = z + u * uz + v * vz;
        if (d <= depth[index]) continue;
        depth[index] = d;
        const value = lit ? 0.038 + (m + du * u + dv * v) * (0.93 + 0.07 * face) : light;
        const q = index * 4;
        data[q] = value * (lit ? color[0] : 240);
        data[q + 1] = value * (lit ? color[1] : 238);
        data[q + 2] = value * (lit ? color[2] : 232);
        data[q + 3] = 255;
      }
  }
  out.putImageData(frame, 0, 0);
  out.save();
  out.globalCompositeOperation = "destination-over";
  const bg = out.createRadialGradient(w * 0.5, h * 0.45, 1, w * 0.5, h * 0.5, Math.max(w, h) * 0.69);
  bg.addColorStop(0, lit ? "#463528" : "#42566b");
  bg.addColorStop(1, "#0b1420");
  out.fillStyle = bg;
  out.fillRect(0, 0, w, h);
  out.restore();
}
