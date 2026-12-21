// Original pixel illustration. Paint color and relief together.
function voxelVillage() {
  const layers = [0, 1].map(() => {
    const c = document.createElement("canvas");
    c.width = 80;
    c.height = 64;
    return c.getContext("2d");
  });
  function box(x, y, w, h, color, d) {
    for (const [i, g] of layers.entries()) {
      g.fillStyle = i ? "rgb(" + d + "," + d + "," + d + ")" : "#" + color;
      g.fillRect(x, y, w, h);
    }
  }
  for (let y = -9; y <= 9; y++) {
    let r = Math.round(Math.sqrt(85 - y * y));
    box(53 - r, 13 + y, 2 * r, 1, y < 4 ? "ffce63" : "ffa44a", 25);
  }
  function cloud(x, y) {
    box(x, y, 13, 2, "e6f8ff", 64);
    box(x + 3, y - 2, 8, 2, "ffffff", 64);
    box(x + 5, y - 4, 4, 2, "ffffff", 64);
  }
  cloud(14, 12);
  cloud(58, 19);
  for (let i = 0; i < 17; i++) {
    const r = 34 - Math.floor(i * 1.6);
    box(40 - r, 44 + i, 2 * r, 1, i < 3 ? "277051" : i < 8 ? "89493c" : "512f38", 200 - i * 7);
    for (let x = 40 - r + 1; x < 40 + r - 1; x += 4)
      if ((x * 43 + i * 7) % 11 < 3) box(x, 44 + i, 2, 1, i < 3 ? "91b849" : "b56846", 203 - i * 7);
  }
  box(5, 41, 70, 4, "71b94d", 215);
  box(8, 39, 64, 3, "c6e761", 183);
  function pine(x, y, h, d) {
    box(x - 1, y - 9, 3, 10, "643038", d);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < h; j++) {
        const r = Math.floor(j * 0.7),
          top = y - 4 - h + j - i * Math.floor(h * 0.6);
        box(x - r, top, 2 * r + 1, 1, ["126657", "15856c", "29aa83"][i], d);
        if (r) box(x - r, top, r, 1, ["123f48", "145957", "177465"][i], d + 14);
      }
  }
  pine(13, 41, 10, 105);
  pine(23, 40, 13, 54);
  pine(61, 42, 11, 92);
  pine(69, 41, 7, 132);
  box(27, 27, 28, 14, "ffd792", 151);
  box(43, 27, 12, 14, "c16b45", 129);
  box(46, 15, 4, 11, "872f2d", 106);
  box(45, 14, 6, 2, "522433", 115);
  for (let j = 0; j < 14; j++) {
    box(35 - j, 16 + j, 15 + j * 2, 1, j === 13 ? "82263c" : j % 4 === 1 ? "e33d32" : "ff6038", 157);
    box(35 - j, 16 + j, 1 + j * 2, 1, "94283c", 179);
    if (j > 3) box(38 - j, 16 + j, j * 2 - 5, 1, "ffdf99", 153);
  }
  box(34, 23, 3, 4, "203d50", 167);
  box(32, 32, 6, 9, "692637", 180);
  box(36, 36, 1, 1, "ffb737", 195);
  for (const x of [46, 51]) {
    box(x, 32, 3, 5, "433548", 152);
    box(x, 33, 2, 3, "ffae37", 159);
  }
  for (let j = 0; j < 4; j++) box(31 - j, 41 + j, 8 + 2 * j, 1, j % 2 ? "c5815c" : "fff6bd", 193 + j * 16);
  for (let x of [16, 20, 24, 47, 51, 56, 63]) box(x, 41 + (x % 3), 2, 2, x % 2 ? "ff7446" : "fff1ad", 234);
  return layers.map((g) => g.canvas);
}
