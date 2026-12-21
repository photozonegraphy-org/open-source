"use strict";
const WallView = (() => {
  function studio(g, wall) {
    const { w, h } = wall;
    const rect = (x, y, w, h, c) => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
    const grad = (x, y, x2, y2, ...colors) => {
      const a = g.createLinearGradient(x, y, x2, y2);
      colors.forEach((c, i) => a.addColorStop(i / (colors.length - 1), c));
      return a;
    };
    const ellipse = (x, y, rx, ry, c, a = 0) => {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
      g.fill();
    };
    g.save();
    g.translate(w / 2, h);
    const k = Math.min(w / 420, h / 260);
    g.scale(k, k);
    g.translate(-210, -260);
    const left = -w / k,
      wide = (w / k) * 2;
    rect(left, 260 - h / k, wide, h / k, grad(0, 0, 420, 210, "#ffffff35", "#ffffff05", "#0d18223d"));
    g.save();
    g.transform(1, 0, -0.48, 1, 0, 0);
    for (const x of [28, 133, 238])
      rect(x, -80, 99, 340, grad(0, 0, 0, 237, "#ffffffe0", "#ffffff36", "#ffffff00"));
    g.restore();
    rect(left, 229, wide, 8, "#e7e5e1");
    rect(left, 228, wide, 1, "#f7f7f5");
    rect(left, 237, wide, 23, grad(0, 237, 0, 260, "#786452", "#b09b86", "#c6b097"));
    for (let i = -5; i < 12; i++) {
      g.beginPath();
      g.moveTo(i * 48, 237);
      g.lineTo(i * 56 - 16, 260);
      g.lineWidth = 0.35;
      g.strokeStyle = "#47302333";
      g.stroke();
    }
    ellipse(216, 244, 119, 8, "#39261330");
    for (const x of [112, 295]) rect(x, 215, 5, 29, "#463124");
    rect(99, 181, 222, 47, grad(99, 0, 321, 0, "#81543b", "#956a48", "#604431"));
    for (let i = 0; i < 73; i++) {
      const x = 101 + i * 3;
      rect(x, 183, 2.6, 42, grad(x, 0, x + 2.6, 0, "#533522", "#ae805a", "#835635"));
    }
    for (const x of [172, 246]) rect(x, 182, 0.65, 45, "#463427");
    rect(96, 179, 228, 3, grad(0, 179, 0, 182, "#cba47e", "#8f6749"));
    rect(99, 227, 222, 1.5, "#483022");
    for (const [i, c] of ["#2c3f42", "#f5efe0", "#987a59"].entries()) {
      rect(128 + i * 2, 175 - i * 3.5, 32, 3.5, c);
      rect(131 + i * 2, 176 - i * 3.5, 1, 1.5, "#b5ae94");
    }
    ellipse(275, 178, 13, 1, "#38220d59");
    g.strokeStyle = "#4d513d";
    g.lineWidth = 0.55;
    for (let i = -2; i <= 2; i++) {
      const x = 276 + i * 10,
        y = 135 + 3 * Math.abs(i);
      g.beginPath();
      g.moveTo(276, 160);
      g.quadraticCurveTo(276 + i * 4, 146, x, y);
      g.stroke();
      for (let j = 0; j < 4; j++) {
        const dir = j % 2 === 0 ? -1 : 1;
        ellipse(
          276 + i * (10 - j * 2.1) + dir * 2.8,
          y + j * 4.7,
          4.4,
          1.45,
          ["#374e3e", "#697558", "#516340", "#647063"][j],
          dir * 0.67,
        );
      }
    }
    ellipse(276, 168, 10, 11, grad(266, 0, 286, 0, "#b7b5ab", "#eceae2", "#84847b"));
    rect(272, 155, 8, 5, grad(272, 0, 280, 0, "#e1e0da", "#a6a79f"));
    ellipse(246, 175, 6, 4, "#414644");
    g.restore();
  }
  function render(c, state, items, index, ui) {
    const { wall, scene, room, bg, shadow } = state;
    const g = c.getContext("2d"),
      k = c.width / wall.w;
    g.setTransform(k, 0, 0, c.height / wall.h, 0, 0);
    g.fillStyle = bg;
    g.fillRect(0, 0, wall.w, wall.h);
    if (scene === "studio") studio(g, wall);
    if (scene === "photo" && room) g.drawImage(room.img, 0, 0, wall.w, wall.h);
    g.imageSmoothingQuality = ui ? "medium" : "high";
    const zoom = ui ? c.width / Math.max(1, c.getBoundingClientRect().width) : 1;
    const px = zoom / k;
    const label = (str, x, y) => {
      g.font = "bold " + 12 * px + "px system-ui";
      g.textAlign = "center";
      g.textBaseline = "middle";
      const w = g.measureText(str).width + 12 * px;
      x = Math.max(w / 2, Math.min(wall.w - w / 2, x));
      y = Math.max(px * 12, Math.min(wall.h - px * 12, y));
      g.fillStyle = "#0d2939eb";
      g.fillRect(x - w / 2, y - 11 * px, w, 22 * px);
      g.fillStyle = "white";
      g.fillText(str, x, y);
    };
    items.forEach((p, i) => {
      const { x, y, w, h, edge, mat } = p;
      const b = GalleryWall.opening(p);
      g.save();
      g.fillStyle = p.rim;
      if (shadow) {
        g.shadowColor = "#10121868";
        g.shadowBlur = Math.min(k * 2.2, 90);
        g.shadowOffsetX = k * 1.2;
        g.shadowOffsetY = k * 2.3;
      }
      g.fillRect(x, y, w, h);
      g.restore();
      if (edge > 0) {
        g.fillStyle = "#ffffff38";
        g.fillRect(x, y, w, edge * 0.23);
        g.fillRect(x, y, edge * 0.2, h);
        g.fillStyle = "#0000003d";
        g.fillRect(x, y + h - edge * 0.21, w, edge * 0.21);
      }
      g.fillStyle = p.paper;
      g.fillRect(x + edge, y + edge, w - edge * 2, h - edge * 2);
      const rect = GalleryWall.crop(p, p.img.width, p.img.height);
      g.save();
      g.translate(x + edge + mat, y + edge + mat);
      g.beginPath();
      g.rect(0, 0, b.w, b.h);
      g.clip();
      g.drawImage(p.img, rect.x, rect.y, rect.w, rect.h);
      g.restore();
    });
    if (!ui) return;
    g.lineWidth = px * 1.6;
    if (!ui.mark) {
      const p = items[index];
      if (p) {
        g.strokeStyle = "#008d75";
        g.strokeRect(p.x - px * 2, p.y - px * 2, p.w + 4 * px, p.h + 4 * px);
      }
      if (ui.guide) items.forEach((f, i) => label(i + 1 + " · " + ui.dim(f), f.x + f.w / 2, f.y + f.h / 2));
      if (ui.gx != null) {
        g.fillStyle = "#139885";
        g.fillRect(ui.gx, 0, px, wall.h);
      }
      if (ui.gy != null) {
        g.fillStyle = "#139885";
        g.fillRect(0, ui.gy, wall.w, px);
      }
    } else if (ui.first) {
      const { first: a, cursor: b } = ui;
      g.strokeStyle = "#066a57";
      g.fillStyle = "#ffffff";
      if (b) {
        g.beginPath();
        g.moveTo(a.x * wall.w, a.y * wall.h);
        g.lineTo(b.x * wall.w, b.y * wall.h);
        g.stroke();
      }
      for (const point of [a, b])
        if (point) {
          g.beginPath();
          g.arc(point.x * wall.w, point.y * wall.h, 5 * px, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
    }
  }
  return { render };
})();
