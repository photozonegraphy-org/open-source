"use strict";
// A single viewpoint from the Stereo Photo Studio example.
function mosaicSubject() {
  function eye(eyeX) {
    const c = document.createElement("canvas"),
      w = (c.width = 1800),
      h = (c.height = 1125);
    const g = c.getContext("2d");
    let seed = 386;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const gradient = (x, y, u, v, stops) => {
      const m = g.createLinearGradient(x, y, u, v);
      stops.forEach(([k, col]) => m.addColorStop(k, col));
      return m;
    };
    const layer = (distance, draw) => {
      g.save();
      g.translate(eyeX * (1 - 1 / distance) * 13, 0);
      draw();
      g.restore();
    };
    const line = (x, y, X, Y, w, col) => {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(X, Y);
      g.lineWidth = w;
      g.strokeStyle = col;
      g.stroke();
    };
    g.fillStyle = gradient(0, 0, 0, 950, [
      [0, "#24648d"],
      [0.45, "#9ed1db"],
      [0.78, "#ffce9e"],
      [1, "#ff944e"],
    ]);
    g.fillRect(0, 0, w, h);
    layer(12, () => {
      const haze = g.createRadialGradient(1300, 544, 55, 1300, 544, 510);
      haze.addColorStop(0, "#fff4d8");
      haze.addColorStop(0.3, "#ffdc9a8c");
      haze.addColorStop(1, "#fff8ce00");
      g.fillStyle = haze;
      g.fillRect(710, 0, 1090, 1050);
      g.fillStyle = "#fffce7";
      g.beginPath();
      g.arc(1300, 544, 67, 0, 2 * Math.PI);
      g.fill();
      for (let i = 0; i < 170; i++) {
        const x = rand() * 1900,
          y = 90 + rand() * 515;
        g.fillStyle = "rgba(255,249,235," + rand() * 0.33 + ")";
        g.beginPath();
        g.ellipse(x, y, rand() * 172 + 24, rand() * 7 + 1, -0.03, 0, 2 * Math.PI);
        g.fill();
      }
    });
    for (let n = 0; n < 5; n++)
      layer([6, 4, 2.7, 1.8, 1.2][n], () => {
        let noise = 0;
        g.beginPath();
        g.moveTo(-60, h);
        for (let x = -60; x <= 1860; x += 3) {
          noise = noise * 0.94 + rand() * 12 - 6;
          const y =
            628 +
            n * 96 +
            65 * Math.sin(x / 151 + n * 2) +
            39 * Math.sin(x / 83 + n * 1.7) +
            17 * Math.sin(x / 39) +
            noise;
          g.lineTo(x, y);
        }
        g.lineTo(1860, h);
        g.closePath();
        g.fillStyle = ["#b18482", "#826883", "#555777", "#274662", "#15324a"][n];
        g.fill();
      });
    function balloon(x, y, size, d, palette) {
      layer(d, () => {
        g.save();
        g.translate(x, y);
        g.scale(size, size);
        for (let i = -1; i <= 1; i += 2) line(i * 39, 115, i * 14, 214, 1.8, "#462e34");
        g.fillStyle = "#492d28";
        g.fillRect(-16, 210, 32, 23);
        g.fillStyle = "#b46739";
        g.fillRect(-14, 213, 25, 17);
        const profile = [
          [0, -152],
          [68, -139],
          [115, -100],
          [137, -47],
          [138, 3],
          [124, 53],
          [93, 100],
          [56, 146],
          [34, 181],
          [29, 194],
        ];
        function panel(i) {
          const a = Math.sin((i * Math.PI) / 14);
          for (const [r, y] of profile) g.lineTo(r * a, y);
          const b = Math.sin(((i + 1) * Math.PI) / 14);
          for (const [r, y] of profile.slice().reverse()) g.lineTo(r * b, y);
        }
        for (let i = -7; i < 7; i++) {
          g.beginPath();
          panel(i);
          g.closePath();
          g.fillStyle = palette[(i + 7) % palette.length];
          g.strokeStyle = g.fillStyle;
          g.lineWidth = 1;
          g.stroke();
          g.fill();
          g.fillStyle = gradient(-138, 0, 138, 0, [
            [0, "#011639bb"],
            [0.42, "#4d183515"],
            [0.76, "#ffefae4f"],
            [1, "#4223456b"],
          ]);
          g.fill();
          g.strokeStyle = "#5c2b2936";
          g.lineWidth = 1;
          g.stroke();
        }
        g.fillStyle = "#542d2b";
        g.fillRect(-28, 192, 56, 8);
        g.restore();
      });
    }
    const red = ["#cc3228", "#ff7645", "#ffe8ab", "#f15428"],
      navy = ["#042954", "#427692", "#ffedbf", "#f6a437"];
    balloon(267, 444, 0.28, 3.8, navy);
    balloon(1512, 384, 0.35, 2.8, red);
    balloon(1104, 409, 0.21, 3.2, red);
    balloon(397, 636, 0.63, 1.55, red);
    balloon(1426, 748, 0.75, 0.66, navy);
    balloon(812, 398, 1.81, 1, red);
    layer(0.45, () => {
      for (let i = 0; i < 130; i++) {
        const x = rand() * 1950 - 65,
          bottom = h + 100,
          top = 880 + rand() * 280 + 130 * Math.sin(x / 370);
        g.fillStyle = "#091e30";
        g.fillRect(x - 3, top, 6, bottom - top);
        for (let j = 1; j < 16; j++) {
          const y = top + j * 17,
            r = 5 + j * (3 + rand() * 2.5);
          g.beginPath();
          g.moveTo(x, y - 24);
          g.lineTo(x + r, y + 32);
          g.lineTo(x, y + 13);
          g.lineTo(x - r, y + 32);
          g.fill();
        }
      }
    });
    return c;
  }
  return eye(0);
}
function landscape(i) {
  const c = document.createElement("canvas"),
    w = (c.width = c.height = 160),
    g = c.getContext("2d");
  const hue = [201, 224, 184, 348, 19, 34, 48, 95, 156, 285, 12, 212][i % 12],
    l = 15 + Math.floor(i / 12) * 10;
  const color = (d, s = 68) => "hsl(" + hue + " " + s + "% " + Math.min(99, Math.max(2, l + d)) + "%)";
  g.fillStyle = color(10);
  g.fillRect(0, 0, w, w);
  g.fillStyle = color(40, 95);
  g.beginPath();
  g.arc(34 + ((i * 71) % 94), 35 + ((i * 37) % 51), 13 + (i % 21), 0, Math.PI * 2);
  g.fill();
  for (let j = 0; j < 3; j++) {
    g.fillStyle = color(-j * 10, 45 + ((i * 11) % 40));
    g.beginPath();
    g.moveTo(0, w);
    for (let x = 0; x <= w; x += 2)
      g.lineTo(x, 81 + j * 31 + 17 * Math.sin(x / 27 + i * 3 + j * 4) + 9 * Math.cos(x / 11 + i));
    g.lineTo(w, w);
    g.fill();
  }
  return c;
}
