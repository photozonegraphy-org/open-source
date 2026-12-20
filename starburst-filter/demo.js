"use strict";
// Original procedural examples. Both pass through the same detector as uploads.
function burstExample(sky) {
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  function skyDemo() {
    const c = make(1800, 1125),
      p = c.getContext("2d", { willReadFrequently: true });
    let seed = 193;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const sky = p.createLinearGradient(0, 0, 0, 1020);
    for (const [t, color] of [
      [0, "#071328"],
      [0.42, "#142c50"],
      [0.75, "#384a68"],
      [0.91, "#865f63"],
      [1, "#e99261"],
    ])
      sky.addColorStop(t, color);
    p.fillStyle = sky;
    p.fillRect(0, 0, c.width, c.height);
    p.globalCompositeOperation = "screen";
    for (let i = 0; i < 175; i++) {
      const y = rand() * 1000,
        x = 1480 - y * 0.91 + (rand() - 0.5) * 420,
        r = rand() * 170 + 50;
      const haze = p.createRadialGradient(x, y, 0, x, y, r);
      haze.addColorStop(0, i % 3 ? "#669fd713" : "#fed6ae1c");
      haze.addColorStop(1, "#9ca5f800");
      p.fillStyle = haze;
      p.fillRect(x - r, y - r, 2 * r, 2 * r);
    }

    // A repeatable star field with warm and cool stars over a faint dust band.
    for (let j = 0; j < 600; j++) {
      const y = rand() * 900,
        x = 1360 - y * 0.88 + (rand() - 0.5) * 230,
        r = rand() * 72 + 15;
      const fog = p.createRadialGradient(x, y, 0, x, y, r);
      fog.addColorStop(0, j % 2 ? "#b44b430f" : "#306dad17");
      fog.addColorStop(1, "#56120000");
      p.fillStyle = fog;
      p.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    p.globalCompositeOperation = "source-over";
    for (let j = 0; j < 260; j++) {
      const y = rand() * 900,
        x = 1350 - y * 0.92 + Math.sin(y / 37) * 18 + (rand() - 0.5) * 65,
        r = rand() * 62 + 10;
      const dark = p.createRadialGradient(x, y, 0, x, y, r);
      dark.addColorStop(0, "#04132920");
      dark.addColorStop(1, "#01061600");
      p.fillStyle = dark;
      p.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    p.globalCompositeOperation = "screen";
    for (let j = 0; j < 4650; j++) {
      const y = rand() * 1000,
        x = j < 2900 ? rand() * 1800 : 1470 - y * 0.9 + (rand() + rand() - 1) * 370;
      const w = 1.45 + rand() ** 4 * 7.8,
        r = w * 1.65;
      const light = p.createRadialGradient(x, y, 0, x, y, r);
      const color = ["156,202,255", "255,220,188", "210,225,255", "254,254,255"][j % 4];
      const flux = Math.min(0.98, 0.23 + rand() * 0.57 + w * 0.04);
      for (let i = 0; i <= 12; i++)
        light.addColorStop(
          i / 12,
          "rgba(" + color + "," + flux * Math.exp(-2.77259 * ((i / 12) * 1.65) ** 2) + ")",
        );
      p.fillStyle = light;
      p.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    p.globalAlpha = 1;
    p.globalCompositeOperation = "source-over";
    for (let j = 0; j < 3; j++) {
      p.fillStyle = ["#2d354c", "#182338", "#0a1220"][j];
      p.beginPath();
      p.moveTo(0, 1125);
      let noise = 0;
      for (let x = 0; x <= 1802; x += 2) {
        noise = 0.96 * noise + 8 * (rand() - 0.5);
        const h =
          875 +
          j * 74 +
          48 * Math.sin(x / 165 + j * 2) +
          27 * Math.cos(x / 57) +
          7 * Math.sin(x / 11) +
          noise;
        p.lineTo(x, h);
        if (j === 2 && rand() > 0.57) {
          p.lineTo(x + 2, h - rand() * 39);
          p.lineTo(x + 4, h);
        }
      }
      p.lineTo(1800, 1125);
      p.fill();
    }
    const pixels = p.getImageData(0, 0, c.width, c.height);
    for (let k = 0; k < pixels.data.length; k += 4) {
      const n = rand() * 8 - 4;
      for (let a = 0; a < 3; a++) pixels.data[k + a] += n;
    }
    p.putImageData(pixels, 0, 0);
    return c;
  }

  if (sky) return skyDemo();
  const c = make(1920, 1200),
    p = c.getContext("2d", { willReadFrequently: true });
  let seed = 195;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const rect = (x, y, w, h, col) => {
    p.fillStyle = col;
    p.fillRect(x, y, w, h);
  };
  const line = (x, y, a, b, w, col) => {
    p.beginPath();
    p.moveTo(x, y);
    p.lineTo(a, b);
    p.strokeStyle = col;
    p.lineWidth = w;
    p.stroke();
  };
  const grad = (y, b, stops) => {
    const g = p.createLinearGradient(0, y, 0, b);
    stops.forEach(([v, t]) => g.addColorStop(v, t));
    return g;
  };
  const skyColor = grad(0, 840, [
    [0, "#020d2a"],
    [0.36, "#1a3678"],
    [0.68, "#715998"],
    [0.9, "#fb927c"],
    [1, "#ffc284"],
  ]);
  rect(0, 0, 1920, 1200, skyColor);
  function lamp(x, y, r, col) {
    const d = r * 8,
      g = p.createRadialGradient(x, y, 0, x, y, d);
    for (const [t, a] of [
      [0, 1],
      [0.054, 1],
      [0.117, 0.89],
      [0.17, 0.35],
      [0.35, 0.1],
      [1, 0],
    ])
      g.addColorStop(t, "rgba(" + col + "," + a + ")");
    rect(x - d, y - d, 2 * d, 2 * d, g);
  }
  const warm = "255,227,162",
    ice = "148,234,255",
    pearl = "255,246,234";
  for (let i = 0; i < 700; i++) rect(1920 * random(), random() * 520, random() * 2, 1.6, "#b4cdff88");
  for (let j = 0; j < 2; j++) {
    for (let x = -10; x < 1920;) {
      const w = 34 + Math.floor(random() * 116),
        height = 60 + random() * 212 + (x > 400 && x < 1200 ? random() * 224 : 0),
        y = 843 - height;
      const shade = j ? "#091834" : "#292b52";
      rect(x, y, w, height, shade);
      rect(x + 10, y - 12, w * 0.6, 13, shade);
      rect(x + w * 0.78, y, w * 0.22, height, "#0f1739");
      const gate = random() * 0.58 + 0.25;
      for (let k = x + 5; k < x + w - 4; k += 9)
        for (let l = y + 8; l < 840; l += 13) {
          if (random() > gate) rect(k, l, 5, 6, random() > 0.38 ? "#70b8ce8a" : "#ffbd75c0");
        }
      if (random() < 0.23) {
        line(x + w / 2, y - 62, x + w / 2, y, 3, shade);
        lamp(x + w / 2, y - 64, 4, "255,99,108");
      }
      x += w + random() * 6;
    }
  }
  rect(0, 819, 1920, 35, "#060d25");
  for (let i = 0; i < 120; i++) lamp(random() * 1920, 818, 1 + random() * 2, random() > 0.5 ? warm : ice);
  // Suspension bridge and tower beacons.
  for (const x of [355, 1455]) {
    for (const a of [x - 32, x + 17]) {
      rect(a, 282, 16, 561, "#091331");
      rect(a, 282, 3, 561, "#6d7098");
    }
    for (let y = 306; y < 815; y += 100) {
      rect(x - 32, y, 64, 13, "#0b1430");
      line(x - 20, y + 10, x + 20, y + 101, 5, "#111c3b");
    }
    rect(x - 42, 270, 84, 16, "#0a1024");
    rect(x - 61, 798, 122, 56, "#090f22");
    lamp(x, 263, 7.5, pearl);
  }
  for (const center of [-745, 355, 1455]) {
    const cable = (u) => 314 + 4 * 324 * u * (1 - u);
    for (let j = 0; j < 1100; j += 5) {
      const x = center + j,
        y = cable(j / 1100);
      if (x < 0 || x > 1920) continue;
      line(x, y, x + 5, cable((j + 5) / 1100), 6, "#111b35");
      if (j % 25 === 0) {
        line(x, y, x, 710, 2, "#132343");
        lamp(x, y, 2.2, ice);
      }
      if (j % 175 === 0 && j > 0) lamp(x, y, 7.2, ice);
    }
  }
  rect(0, 707, 1920, 33, "#091126");
  rect(0, 707, 1920, 2, "#f8b245");
  for (let x = 20; x < 1920; x += 155) {
    line(x, 667, x, 707, 3, "#071126");
    lamp(x, 666, 6, warm);
  }
  const scene = make(1920, 854);
  scene.getContext("2d").drawImage(c, 0, 0);
  rect(0, 854, 1920, 346, "#071636");
  for (let j = 0; j < 346; j++) {
    const offset = (random() - 0.5) * (3 + j * 0.13);
    p.globalAlpha = 0.59 * random() + 0.26;
    p.drawImage(scene, 0, 851 - j, 1920, 1, offset, 854 + j, 1920, 1);
  }
  p.globalAlpha = 1;
  for (let j = 0; j < 2300; j++) {
    const y = random() * 346,
      x = random() * 1920;
    rect(x, 854 + y, 2 + random() * 40, random() * 2, j % 4 ? "#02082470" : "#5fa8cb38");
  }
  for (let x = 20; x < 1920; x += 155)
    for (let i = 0; i < 64; i++) {
      const y = random() * 300;
      rect(x + random() * (12 + y * 0.2) - y * 0.1, 854 + y, random() * 19 + 2, random() * 2, "#f5ab5860");
    }
  return c;
}
