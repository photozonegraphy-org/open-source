"use strict";
// Original cylindrical product mock-up. Project a full label onto the visible half of the can.
function sampleSpin() {
  const surface = (w, h) => {
    const a = document.createElement("canvas");
    a.width = w;
    a.height = h;
    return a;
  };
  const label = surface(2400, 920),
    g = label.getContext("2d");
  const ink = "#0c2932",
    paper = "#ffedca",
    accent = "#e89c51",
    tau = 2 * Math.PI;
  function box(x, y, w, h, col) {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  }
  function type(s, x, y, sz, font = "Georgia", c = paper, weight = 700) {
    g.fillStyle = c;
    g.font = weight + " " + sz + "px " + font;
    g.textAlign = "center";
    g.fillText(s, x, y);
  }
  const sky = g.createLinearGradient(0, 0, 0, 770);
  sky.addColorStop(0, "#073340");
  sky.addColorStop(0.44, "#175961");
  sky.addColorStop(0.64, "#ce8161");
  sky.addColorStop(0.94, "#ffd580");
  box(0, 0, 2400, 920, sky);
  let seed = 19;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function disk(x, y, r, c) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    g.fill();
  }
  for (let i = 0; i < 400; i++) disk(2400 * rnd(), 500 * rnd(), 2 * rnd(), paper + "97");
  for (const [x, y] of [
    [600, 487],
    [1800, 482],
  ]) {
    for (let j = 0; j < 72; j++) {
      const a = (j * tau) / 72;
      g.strokeStyle = "#ffdc914d";
      g.lineWidth = 2;
      g.beginPath();
      for (const r of [104, j % 2 ? 171 : 137]) g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
      g.stroke();
    }
    disk(x, y, 89, "#ffcf76");
  }
  for (let layer = 0; layer < 5; layer++) {
    const color = ["#c56143", "#8c4540", "#483847", "#1e4248", ink][layer];
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 920);
    for (let x = 0; x <= 2400; x += 6) {
      const t = (x / 2400) * tau;
      const y =
        506 +
        65 * layer +
        58 * Math.sin(t * 4 + layer * 2.1) +
        31 * Math.cos(t * 9 + layer * 4) +
        24 * Math.sin(t * 14 + 1.6 * layer) +
        rnd() * 10;
      g.lineTo(x, y);
    }
    g.lineTo(2400, 920);
    g.fill();
    if (layer > 2)
      for (let j = 0; j < 400; j++) {
        const x = 2400 * rnd(),
          t = (x / 2400) * tau,
          h = 14 + 92 * rnd();
        const y =
          514 +
          65 * layer +
          58 * Math.sin(t * 4 + layer * 2.1) +
          31 * Math.cos(t * 9 + layer * 4) +
          24 * Math.sin(t * 14 + 1.6 * layer);
        for (let m = 0; m < 3; m++) {
          const w = h * (0.12 + m * 0.05);
          g.beginPath();
          g.moveTo(x - w, y - m * h * 0.21);
          g.lineTo(x, y - h * (0.58 + m * 0.21));
          g.lineTo(x + w, y - m * h * 0.21);
          g.fill();
        }
      }
  }
  box(0, 842, 2400, 78, ink);
  for (const y of [29, 39, 876, 886]) box(0, y, 2400, 2, accent);
  type("S I N G L E   O R I G I N", 600, 132, 24, "Arial");
  type("SUMMIT", 600, 263, 126);
  type("C  O  F  F  E  E", 600, 334, 36, "Arial");
  type("W H O L E   B E A N     /     2 5 0  g", 600, 835, 21, "Arial");
  type("ROAST NOTES", 1800, 196, 63);
  type("Cocoa   /   Pear   /   Honey", 1800, 277, 33);
  type("M E D I U M    R O A S T", 1800, 347, 24, "Arial");
  type("2 5 0  g     •     A R A B I C A", 1800, 836, 24, "Arial");
  for (const [x, heading, lines] of [
    [1200, "BREW", ["18 g coffee", "300 ml water", "3 minutes"]],
    [0, "ORIGIN", ["High altitude", "Small farms", "Washed process"]],
    [2400, "ORIGIN", ["High altitude", "Small farms", "Washed process"]],
  ]) {
    box(x - 194, 154, 388, 416, ink);
    g.lineWidth = 2;
    g.strokeStyle = accent;
    g.strokeRect(x - 181, 167, 362, 390);
    type(heading, x, 264, 45);
    lines.forEach((line, i) => type(line, x, 345 + i * 63, 26, "Arial", paper, 400));
  }
  return function frame(index, n = 36) {
    const c = surface(960, 960),
      ctx = c.getContext("2d");
    const x = 480,
      r = 250,
      ry = 57,
      y = 196,
      bottom = 794;
    ctx.save();
    ctx.translate(507, 823);
    ctx.scale(415, 91);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, "#09212b99");
    shade.addColorStop(0.5, "#142c3455");
    shade.addColorStop(1, "#12232c00");
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    function oval(cx, cy, rx, dy, fill) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, dy, 0, 0, tau);
      ctx.fill();
    }
    function gradient(stops) {
      const v = ctx.createLinearGradient(x - r, 0, x + r, 0);
      stops.forEach((color, i) => v.addColorStop(i / (stops.length - 1), color));
      return v;
    }
    const metal = gradient([
      "#723e28",
      "#f4bb7d",
      "#ffe7b5",
      "#e4a96b",
      "#b87043",
      "#a35a31",
      "#ca8752",
      "#6c3820",
    ]);
    function band(cy, h, w, col) {
      oval(x, cy + h, w, ry, col);
      ctx.fillStyle = col;
      ctx.fillRect(x - w, cy, w * 2, h);
      oval(x, cy, w, ry, col);
    }
    band(bottom - 18, 20, r - 2, metal);
    const wrap = gradient([
      "#00000075",
      "#ffffff12",
      "#ffffff21",
      "#ffffff00",
      "#00122914",
      "#00122548",
      "#00000081",
      "#ffffff12",
    ]);
    for (let col = -r; col < r; col++) {
      const u = (col + 0.5) / r,
        v = Math.sqrt(1 - u * u);
      const shift = ry * v,
        tx = ((0.25 + index / n + Math.asin(u) / tau) % 1) * label.width;
      const sy = y + shift;
      ctx.drawImage(label, tx, 0, Math.min(label.width - tx, 1.55 / v), 920, x + col, sy, 1, bottom - y - 9);
      ctx.fillStyle = wrap;
      ctx.fillRect(x + col, sy, 1, bottom - y - 9);
    }
    band(y - 32, 40, r + 3, metal);
    band(y - 32, 3, r + 3, "#ffce8d");
    oval(x, y - 34, r + 3, ry, "#fce0a5");
    oval(x, y - 34, r - 3, ry - 2, "#ac673b");
    oval(x, y - 32, r - 9, ry - 4, metal);
    oval(x, y - 34, r - 24, ry - 8, "#b77b4c");
    oval(x, y - 32, r - 26, ry - 9, "#e5b37b");
    ctx.save();
    ctx.translate(x, y - 32);
    ctx.scale(1, ry / r);
    ctx.rotate((-index / n) * tau);
    ctx.fillStyle = "#855133";
    ctx.textAlign = "center";
    ctx.font = "bold 54px Georgia";
    ctx.fillText("SUMMIT", 0, 18);
    ctx.restore();
    return c;
  };
}
