"use strict";
// The demo slides a window over an original light painting. The composite uses the same
// frame sampler as imported footage. Drawing once keeps playback independent of scene cost.
function lightPanorama() {
  const c = document.createElement("canvas");
  c.width = 3840;
  c.height = 1080;
  const g = c.getContext("2d", { willReadFrequently: true });
  let seed = 19;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const pi = Math.PI;
  g.fillStyle = "#050c1c";
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = "lighter";
  function glow(x, y, w, h, col, alpha) {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    let m = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    m.addColorStop(0, "rgba(" + col + "," + alpha + ")");
    m.addColorStop(1, "rgba(" + col + ",0)");
    g.fillStyle = m;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  glow(1380, 470, 790, 630, "0,82,146", 0.42);
  glow(2460, 640, 880, 520, "135,15,58", 0.45);
  const bands = [
    [
      [0, "#245ee3"],
      [0.24, "#00d9ef"],
      [0.46, "#3ca4ff"],
      [0.68, "#ff358b"],
      [0.88, "#ff661b"],
      [1, "#ffc563"],
    ],
    [
      [0, "#00dea7"],
      [0.21, "#3d91ff"],
      [0.48, "#9140f9"],
      [0.68, "#ff7d22"],
      [0.81, "#ffb744"],
      [1, "#ed373b"],
    ],
    [
      [0, "#00acc8"],
      [0.22, "#18f0ff"],
      [0.48, "#3282ff"],
      [0.62, "#bc5eff"],
      [0.85, "#fa2267"],
      [1, "#ff8031"],
    ],
  ];
  function y(t, j, q) {
    const a = t * pi * 2;
    const base = [
      544 + 260 * Math.cos(a * 1.15 + 0.18) - 105 * Math.sin(a * 1.95),
      574 + 208 * Math.sin(a * 1.43 - 1.62),
      550 + 158 * Math.sin(a * 1.99 - 1.4),
    ][j];
    return (
      base +
      q * (75 + 102 * Math.sin(a * (1.82 + j * 0.17) + j * 2.3)) +
      q * q * 55 * Math.cos(a * 1.3 + j) +
      21 * Math.sin(q * 3.5 + a * 2)
    );
  }
  for (let j = 2; j >= 0; j--) {
    const grad = g.createLinearGradient(960, 0, 2880, 0);
    for (const [n, color] of bands[j]) grad.addColorStop(n, color);
    g.strokeStyle = grad;
    for (let k = 0; k < 80; k++) {
      const q = (k / 79) * 2 - 1,
        bias = rand() * 6;
      g.lineWidth = k % 17 === 0 ? 7 : 1 + rand() * 2;
      g.globalAlpha = k % 17 === 0 ? 0.06 : 0.06 + rand() ** 3 * 0.65;
      g.beginPath();
      for (let x = 0; x <= 3840; x += 9) g.lineTo(x, y(x / 1920 - 0.5, j, q) + bias);
      g.stroke();
    }
    for (let i = 0; i < 2400; i++) {
      const x = rand() * 3840,
        t = x / 1920 - 0.5,
        cy = y(t, j, rand() * 2 - 1) + (rand() + rand() - 1) * 120;
      const r = rand() ** 5 * 2.3 + 0.5;
      g.globalAlpha = rand() * 0.55;
      g.fillStyle = grad;
      g.fillRect(x, cy, r * 1.9, r);
    }
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  return c;
}
