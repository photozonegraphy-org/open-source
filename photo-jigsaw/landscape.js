"use strict";
function panorama(mode) {
  const c = document.createElement("canvas");
  c.width = 1800;
  c.height = 1200;
  const g = c.getContext("2d");
  g.scale(1.5, 1.5);
  let seed = 127 + mode;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const gradient = (y, h, colors) => {
    const a = g.createLinearGradient(0, y, 0, h);
    colors.forEach((v, i) => a.addColorStop(i / (colors.length - 1), v));
    return a;
  };
  const box = (x, y, w, h, color) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  function poly(p, col) {
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.closePath();
    g.fill();
  }
  function oval(x, y, w, h, col) {
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.fill();
  }
  const night = mode === 1,
    autumn = mode === 2;
  const sun = night ? "#eefaff" : "#fff3bb";
  const blue = night ? "#202859" : autumn ? "#a74e52" : "#225e78";
  const ink = night ? "#081634" : autumn ? "#441f36" : "#062c41";
  box(
    0,
    0,
    1200,
    490,
    gradient(
      0,
      480,
      night
        ? ["#0d1038", "#33549b", "#53dbbe", "#f5caaf"]
        : autumn
          ? ["#42428f", "#fa8377", "#ffc985", "#fff0aa"]
          : ["#157db2", "#68cecf", "#ffe1ad", "#ff986c"],
    ),
  );
  const sx = night ? 350 : autumn ? 642 : 876,
    sy = night ? 158 : autumn ? 273 : 195;
  for (let i = 0; i < 150; i++) {
    const x = rand() * 1200,
      y = rand() * 355;
    if (night) oval(x, y, 1.6, 1.6, "#ffffffb0");
    else if (i % 6 === 0)
      for (let j = 0; j < 6; j++)
        oval(x + rand() * 145, y + rand() * 16, 32 + rand() * 68, 2 + rand() * 6, "#fff2ce53");
  }
  if (night)
    for (let i = 0; i < 195; i++) {
      const x = i * 7,
        y = 130 + 60 * Math.sin(i * 0.045) + 25 * Math.sin(i * 0.1);
      box(
        x,
        y - 120,
        8,
        145,
        gradient(y - 120, y + 25, ["#51faef00", "#6afae82c", "#9fffd787", "#56eece00"]),
      );
    }
  for (const [r, col] of [
    [124, "#fff5bc1a"],
    [99, "#fff4b72b"],
    [76, sun],
  ])
    oval(sx, sy, r, r, col);
  for (let i = 0; i < 15; i++) {
    const x = -50 + i * 90,
      y = 228 + rand() * 152;
    poly([x - 255, 491, x, y, x + 264, 491], night ? "#466698" : autumn ? "#d77661" : "#80a6ac");
    poly([x, y, x + 264, 491, x + 48, 491], night ? "#304777" : autumn ? "#ae5658" : "#638297");
  }
  function peak(x, y, w, col, shadow) {
    const h = 490 - y;
    poly([x - w, 490, x, y, x + w, 490], col);
    poly(
      [x, y, x + w, 490, x + 0.16 * w, 490, x - 0.04 * w, y + 0.46 * h, x + 0.07 * w, y + 0.34 * h],
      shadow,
    );
    poly(
      [
        x - 0.38 * w,
        y + h * 0.38,
        x,
        y,
        x + 0.33 * w,
        y + h * 0.33,
        x + 0.09 * w,
        y + h * 0.22,
        x + 0.04 * w,
        y + h * 0.33,
        x - 0.08 * w,
        y + h * 0.19,
        x - 0.19 * w,
        y + h * 0.32,
        x - 0.2 * w,
        y + h * 0.27,
      ],
      night ? "#bad8f6" : "#fff2dd",
    );
  }
  peak(1010, 227, 369, blue, ink);
  peak(324, 203, 408, blue, ink);
  peak(106, 305, 318, blue, ink);
  function pine(x, y, h, col) {
    box(x - h * 0.025, y - h, h * 0.05, h, col);
    for (let j = 0; j < 4; j++) {
      const w = h * (0.111 + 0.036 * j),
        yy = y - h + j * h * 0.167;
      poly([x, yy, x + w, yy + h * 0.42, x, yy + h * 0.36, x - w, yy + h * 0.42], col);
    }
  }
  for (let i = 0; i < 220; i++) {
    const x = i * 5.5,
      v = 42 * (1 + Math.cos(x * 0.011)) + rand() * 31;
    pine(x, 495, 15 + v, night ? "#173054" : autumn ? "#7b3d42" : "#125161");
  }
  box(
    0,
    480,
    1200,
    320,
    gradient(
      480,
      800,
      night
        ? ["#5f9ed4", "#175387", "#0b234a"]
        : autumn
          ? ["#ff9985", "#b25866", "#4a3959"]
          : ["#76e5d1", "#1185a0", "#094770"],
    ),
  );
  for (let i = 0; i < 340; i++) {
    const x = rand() * 1200,
      y = 481 + rand() * 320;
    box(x, y, 10 + rand() * 80, 1 + rand() * 4, i % 2 ? "#ffffff30" : "#12244827");
  }
  for (let i = 0; i < 100; i++)
    box(sx + (rand() - 0.6) * 172, 486 + rand() * 287, rand() * 86 + 6, rand() * 4 + 1, "#ffeda76e");
  for (const [x, y, s] of [
    [735, 570, 1],
    [850, 533, 0.48],
    [485, 651, 0.65],
  ]) {
    poly([x - 41 * s, y, x + 50 * s, y, x + 30 * s, y + 12 * s, x - 22 * s, y + 12 * s], ink);
    box(x, y - 86 * s, 3 * s, 90 * s, ink);
    poly([x - 3 * s, y - 83 * s, x - 3 * s, y - 5 * s, x - 36 * s, y - 5 * s], "#fff7db");
    poly([x + 7 * s, y - 65 * s, x + 7 * s, y - 5 * s, x + 35 * s, y - 5 * s], "#ff875d");
  }
  poly([0, 497, 170, 528, 402, 630, 229, 659, 0, 627], ink);
  box(98, 485, 118, 58, "#f69b51");
  poly([216, 485, 259, 442, 308, 485, 308, 543, 216, 543], "#bb4f39");
  poly([80, 490, 123, 437, 263, 437, 216, 490], "#ec5c38");
  poly([208, 491, 259, 432, 317, 491, 302, 491, 259, 451, 222, 491], ink);
  for (let i = 0; i < 3; i++) box(110 + 34 * i, 502, 20, 20, sun);
  box(253, 498, 16, 45, ink);
  box(162, 412, 16, 36, ink);
  for (let i = 0; i < 6; i++) oval(169 - i * 10, 400 - i * 14, 7 + i * 3, 6 + i, "#ffeed69c");
  for (const [x, y, h] of [
    [26, 578, 335],
    [83, 560, 168],
    [326, 596, 153],
    [364, 615, 104],
  ])
    pine(x, y, h, ink);
  if (!night) {
    function balloon(x, y, s, a, b) {
      g.save();
      g.translate(x, y);
      g.scale(s, s);
      box(-10, 76, 20, 15, "#733747");
      for (let j = -1; j <= 1; j += 2) poly([j * 10, 80, j * 20, 50, j * 17, 50, j * 8, 80], ink);
      g.beginPath();
      g.moveTo(-13, 63);
      g.bezierCurveTo(-125, -36, -27, -98, 28, -67);
      g.bezierCurveTo(67, -46, 74, 0, 13, 63);
      g.closePath();
      g.fillStyle = a;
      g.fill();
      g.clip();
      oval(0, -8, 35, 82, b);
      oval(0, -8, 12, 82, a);
      g.restore();
    }
    balloon(autumn ? 809 : 550, autumn ? 134 : 165, 1.15, "#e84935", "#ffe6aa");
    balloon(autumn ? 690 : 684, 255, 0.57, "#f5ab28", "#fff3d2");
    balloon(autumn ? 960 : 109, 108, 0.45, "#3c4a86", "#fff1c4");
  }
  for (let i = 0; i < 7; i++) {
    const x = 96 + i * 137 + rand() * 43,
      y = 44 + rand() * 156;
    poly([x - 17, y - 6, x - 6, y - 5, x, y, x + 10, y - 5, x + 18, y - 4, x, y + 4], ink);
  }
  poly([0, 800, 0, 745, 152, 711, 389, 800, 695, 800, 971, 675, 1200, 614, 1200, 800], ink);
  for (let i = 0; i < 27; i++) {
    const x = 920 + rand() * 300;
    pine(x, 754 - (x - 920) * 0.19, 50 + rand() * 270, i % 2 ? ink : blue);
  }
  for (let i = 0; i < 210; i++) {
    const x = rand() * 1200,
      y = rand() * 90 + 717;
    if (x < 212 || x > 955)
      oval(x, y, rand() * 6 + 2, rand() * 7 + 2, ["#ff8956", "#ffbe38", "#c6324f", "#008879"][i % 4]);
  }
  return c;
}
