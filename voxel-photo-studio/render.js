"use strict";
// Orthographic scan conversion. Shared edges use the same half-open pixel rule.
function drawVoxel(canvas, m, settings) {
  const { width: w, height: h } = canvas,
    ctx = canvas.getContext("2d");
  const { yaw, pitch, zoom, light, bg } = settings;
  const a = (yaw * Math.PI) / 180,
    b = (pitch * Math.PI) / 180,
    s = Math.sin(a),
    c = Math.cos(a),
    p = Math.sin(b),
    q = Math.cos(b);
  const frame = ctx.createImageData(w, h),
    pixels = new Uint32Array(frame.data.buffer);
  const pack = (r, g, b) => r | (g << 8) | (b << 16) | (255 << 24);
  if (bg)
    pixels.fill(pack(parseInt(bg.slice(1, 3), 16), parseInt(bg.slice(3, 5), 16), parseInt(bg.slice(5), 16)));
  const scale =
    zoom *
    0.88 *
    Math.min(w / Math.hypot(m.w, m.d), h / (m.h * Math.abs(q) + Math.hypot(m.w, m.d) * Math.abs(p)));
  const paints = m.colors.map((rgb) =>
    [1, 0.7, 0.62, 0.79, 1.2, 0.48].map((f) =>
      pack(...rgb.map((k) => Math.min(255, Math.round(k * (1 + (f - 1) * light))))),
    ),
  );
  const X = new Float64Array(4),
    Y = new Float64Array(4);
  VoxelPhoto.faces(
    m,
    (index, side, x, y, z, A, B, C, D, E, F) => {
      x -= m.w / 2;
      y -= m.h / 2;
      z -= m.d / 2;
      X[0] = w / 2 + scale * (x * c + z * s);
      Y[0] = h / 2 + scale * ((z * c - x * s) * p - y * q);
      X[1] = X[0] + scale * (A * c + C * s);
      Y[1] = Y[0] + scale * ((C * c - A * s) * p - B * q);
      X[3] = X[0] + scale * (D * c + F * s);
      Y[3] = Y[0] + scale * ((F * c - D * s) * p - E * q);
      X[2] = X[1] + X[3] - X[0];
      Y[2] = Y[1] + Y[3] - Y[0];
      const start = Math.max(0, Math.ceil(Math.min(Y[0], Y[1], Y[2], Y[3]) - 0.5));
      const stop = Math.min(h, Math.ceil(Math.max(Y[0], Y[1], Y[2], Y[3]) - 0.5));
      for (let row = start; row < stop; row++) {
        let left = w,
          right = 0;
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) & 3;
          if (Y[i] <= row + 0.5 === Y[j] <= row + 0.5) continue;
          const ix = Math.ceil(X[i] + ((row + 0.5 - Y[i]) * (X[j] - X[i])) / (Y[j] - Y[i]) - 0.5);
          left = Math.min(left, ix);
          right = Math.max(right, ix);
        }
        if (right > 0 && left < w)
          pixels.fill(paints[index][side], row * w + Math.max(0, left), row * w + Math.min(w, right));
      }
    },
    [-s * q, p, c * q],
  );
  ctx.putImageData(frame, 0, 0);
}
