"use strict";
// Original, periodic landscape illustration for the projection demo.
function panoramaDemo() {
  const c = document.createElement("canvas"),
    w = (c.width = 4096),
    h = (c.height = 2048),
    g = c.getContext("2d", { willReadFrequently: true });
  let seed = 583;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const gradient = (y, end, stops) => {
    const a = g.createLinearGradient(0, y, 0, end);
    for (const [p, color] of stops) a.addColorStop(p, color);
    return a;
  };
  g.fillStyle = gradient(0, 1100, [
    [0, "#07224c"],
    [0.38, "#236aab"],
    [0.63, "#78bfd9"],
    [0.83, "#ffcf99"],
    [1, "#f97657"],
  ]);
  g.fillRect(0, 0, w, h);
  const sun = 2210;
  const haze = g.createRadialGradient(sun, 787, 20, sun, 787, 467);
  haze.addColorStop(0, "#fffad8");
  haze.addColorStop(0.4, "#ffd4889c");
  haze.addColorStop(1, "#ffbe5b00");
  g.fillStyle = haze;
  g.fillRect(sun - 500, 287, 1000, 1000);
  g.beginPath();
  g.arc(sun, 787, 55, 0, Math.PI * 2);
  g.fillStyle = "#ffffe4";
  g.fill();
  for (let i = 0; i < 150; i++) {
    const x = random() * w,
      y = 515 + random() * 348,
      r = 20 + 130 * random();
    g.fillStyle = "rgba(255,239,216," + random() * 0.22 + ")";
    for (let j = -1; j <= 1; j++) {
      g.beginPath();
      g.ellipse(x + j * w, y, r, 1 + random() * 4, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  function ridge(scale) {
    const a = new Float32Array(w + 1);
    for (let step = 512; step >= 2; step /= 2) {
      let q = random() - 0.5,
        first = q;
      for (let i = 0; i < w; i += step) {
        const r = i + step === w ? first : random() - 0.5;
        for (let j = 0; j < step; j++) a[i + j] += scale * Math.pow(step, 0.75) * (q + ((r - q) * j) / step);
        q = r;
      }
    }
    a[w] = a[0];
    return a;
  }
  for (let n = 0; n < 4; n++) {
    const p = ridge(2.3 - 0.34 * n);
    for (let x = 0; x <= w; x++) {
      const t = (x / w) * 2 * Math.PI;
      p[x] +=
        834 + n * 64 + Math.cos(7 * t + 0.1 + n) * 38 + Math.cos(3 * t + 2.3) * 48 + Math.cos(t + 2.9) * 50;
    }
    const fill = ["#99769b", "#575e89", "#264a69", "#0f3549"][n];
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x++) g.lineTo(x, p[x]);
    g.lineTo(w, h);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    for (let x = 0; x < w; x++) {
      const slope = p[x] - p[(x + 13) % w];
      if (n < 2) {
        const depth = Math.max(0, (814 - p[x]) * 0.61 + random() * 9 + slope * 0.26);
        g.fillStyle = slope < 0 ? "#ffd7b6" : "#d2c6d7";
        g.fillRect(x, p[x], 1, depth);
      }
      if (n >= 2 && random() < 0.35) {
        const sz = (n === 2 ? 13 : 43) * (0.3 + random());
        g.fillStyle = fill;
        for (let j = -1; j <= 1; j++) {
          const a = x + j * w,
            b = p[x];
          g.beginPath();
          g.moveTo(a, b - sz);
          g.lineTo(a + sz * 0.23, b + 10);
          g.lineTo(a - sz * 0.23, b + 10);
          g.fill();
        }
      }
    }
  }
  g.fillStyle = gradient(1040, 1790, [
    [0, "#ffb28b"],
    [0.07, "#8897ac"],
    [0.21, "#3c748a"],
    [0.65, "#0a455d"],
    [1, "#052b43"],
  ]);
  g.fillRect(0, 1040, w, h - 1040);
  for (let i = 0; i < 24000; i++) {
    const y = 1040 + random() ** 1.65 * 687,
      x = random() * w;
    g.fillStyle =
      Math.abs(x - sun) < (y - 1000) * 0.25 + random() * 85
        ? "#ffe2b27a"
        : random() > 0.4
          ? "#05385c1c"
          : "#97dbe635";
    g.fillRect(x, y, random() * 68 + 2, random() * 2 + 1);
  }
  const land = ridge(1.9);
  for (let x = 0; x < w; x++) {
    const t = (x / w) * Math.PI * 2,
      y = 1320 + 110 * Math.cos(t + 2.5) + 75 * Math.cos(t * 4 + 1) + land[x];
    g.fillStyle = "#0b303a";
    g.fillRect(x, y, 1, h - y);
    if (random() < 0.12) {
      const sz = random() ** 2 * 202 + 14;
      for (let b = -1; b <= 1; b++) {
        const a = x + w * b;
        g.fillRect(a - 1.8, y - sz, 4, sz + 12);
        for (let j = 0; j < 19; j++) {
          const q = (j + 1) / 20,
            ww = sz * q * (0.08 + 0.17 * random()),
            yy = y - sz + q * sz * 0.84;
          g.beginPath();
          g.moveTo(a, yy - sz * 0.1);
          g.lineTo(a + ww, yy + sz * 0.06);
          g.lineTo(a, yy);
          g.lineTo(a - ww, yy + sz * 0.065);
          g.fill();
        }
      }
    }
  }
  g.fillStyle = gradient(1190, 1730, [
    [0, "#01203100"],
    [1, "#021e33"],
  ]);
  g.fillRect(0, 1190, w, h - 1190);
  return c;
}
