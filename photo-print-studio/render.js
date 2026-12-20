"use strict";
function printRenderer(E) {
  const D = typeof printDesigns === "function" ? printDesigns() : require("./designs.js")();
  function rectangle(g, r) {
    g.beginPath();
    g.rect(r.x, r.y, r.w, r.h);
  }
  function marks(g, c, length) {
    if (length <= 0) return;
    g.save();
    g.strokeStyle = "#303840";
    g.lineWidth = 0.15;
    g.beginPath();
    for (const u of [0, 1])
      for (const v of [0, 1]) {
        const x = c.x + c.w * u,
          y = c.y + c.h * v;
        const a = u ? 1 : -1,
          b = v ? 1 : -1;
        g.moveTo(x + 0.15 * a, y);
        g.lineTo(x + length * a, y);
        g.moveTo(x, y + 0.15 * b);
        g.lineTo(x, y + length * b);
      }
    g.stroke();
    g.restore();
  }
  function label(g, text, x, y, w, h, color) {
    if (!text || w <= 0 || h <= 0) return;
    g.save();
    g.fillStyle = color;
    g.textBaseline = "middle";
    g.textAlign = "center";
    const size = Math.min(h * 0.48, 5);
    g.font = "500 " + size + "px ManropeLM, sans-serif";
    let clean = text.replace(/[\x00-\x1f]+/g, " ").trim();
    if (g.measureText(clean).width > w) {
      const letters = Array.from(clean);
      while (letters.length > 1 && g.measureText(letters.join("") + "…").width > w) letters.pop();
      clean = letters.join("") + "…";
    }
    g.fillText(clean, x, y, w);
    g.restore();
  }
  function start(g, page, s) {
    g.save();
    g.fillStyle = page.tile ? "#ffffff" : s.paper;
    g.fillRect(0, 0, page.w, page.h);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    if (page.tile) {
      rectangle(g, page.tile);
      g.clip();
      g.fillStyle = s.paper;
      g.fillRect(0, 0, page.w, page.h);
    }
  }
  function paint(g, c, s, file, img, logo) {
    s = { ...D.defaults, ...s };
    g.save();
    g.fillStyle = s.paper;
    g.fillRect(c.x - c.bleed, c.y - c.bleed, c.w + c.bleed * 2, c.h + c.bleed * 2);
    g.beginPath();
    g.rect(c.x - c.bleed, c.y - c.bleed, c.w + c.bleed * 2, c.h + c.bleed * 2);
    g.clip();
    const pos = E.placement(c, s, file),
      b = pos.box;
    g.save();
    D.decorate(g, c, s, b);
    D.path(g, b, s.shape);
    g.clip();
    g.translate(pos.x + pos.w / 2, pos.y + pos.h / 2);
    if (file.mirror) g.scale(-1, 1);
    g.rotate((file.rot * Math.PI) / 180);
    const swap = file.rot % 180 !== 0,
      w = swap ? pos.h : pos.w,
      h = swap ? pos.w : pos.h;
    if (s.brightness !== 100 || s.contrast !== 100 || s.color !== 100 || s.mono) {
      g.filter =
        "brightness(" +
        s.brightness +
        "%) contrast(" +
        s.contrast +
        "%) saturate(" +
        (s.mono ? 0 : s.color) +
        "%)";
    }
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.restore();
    if (s.line > 0) {
      g.save();
      g.strokeStyle = s.ink;
      g.lineWidth = s.line;
      D.path(g, b, s.shape);
      g.clip();
      g.lineWidth = s.line * 2;
      g.stroke();
      g.restore();
    }
    if (b.band) {
      const v =
        s.caption === "name"
          ? file.name.replace(/\.[^.]+$/, "")
          : s.caption === "number"
            ? String(c.i + 1).padStart(2, "0")
            : file.title;
      D.caption(g, c, s, pos, v);
    }
    D.logo(g, c, s, logo);
    g.restore();
    if (s.mode === "copies" && s.marks) marks(g, c, Math.min(3, s.gap * 0.46, s.margin * 0.8));
  }
  function finish(g, page, s) {
    g.restore();
    const t = page.tile;
    if (!t) return;
    if (s.marks) marks(g, t, 3);
    const center = page.w / 2,
      y = t.y + t.h + 4;
    label(
      g,
      "Photo " +
        (page.cells[0].i + 1) +
        "   /   Row " +
        (t.row + 1) +
        " of " +
        t.ny +
        "   /   Column " +
        (t.col + 1) +
        " of " +
        t.nx,
      center,
      y,
      page.w - 8,
      5,
      "#1c2732",
    );
    if (page.w >= 90) {
      g.save();
      g.strokeStyle = "#202b33";
      g.lineWidth = 0.18;
      g.beginPath();
      for (const x of [center - 25, center + 25]) {
        g.moveTo(x, t.y - 5);
        g.lineTo(x, t.y - 3);
      }
      g.moveTo(center - 25, t.y - 4);
      g.lineTo(center + 25, t.y - 4);
      g.stroke();
      label(g, "50 mm", center + 34, t.y - 4, 15, 4, "#202b33");
      g.restore();
    }
  }
  function guides(g, page, s, k, active, grid, safe, look = () => s, slot = 0, select = false) {
    g.save();
    if (page.tile) {
      rectangle(g, page.tile);
      g.clip();
    }
    const box = (r, color, dash = []) => {
      g.lineWidth = 1.25 / k;
      g.strokeStyle = color;
      g.setLineDash(dash.map((v) => v / k));
      g.strokeRect(r.x, r.y, r.w, r.h);
    };
    for (const c of page.cells) {
      if (safe && c.bleed) box(c, "#ef505d", [6, 4]);
      const b = E.frame(c, look(c));
      if (safe && Math.min(c.w, c.h) > 10)
        box({ x: c.x + 4, y: c.y + 4, w: c.w - 8, h: c.h - 8 }, "#02cfab", [5, 4]);
      const selected = c.i === active && (c.slot || 0) === slot;
      if ((s.mode === "contact" || (s.mode === "copies" && select)) && selected) box(c, "#0bcdaa");
      if (grid && selected) {
        g.beginPath();
        g.setLineDash([]);
        g.strokeStyle = "#ffffffe6";
        g.lineWidth = 0.8 / k;
        g.shadowColor = "#000";
        g.shadowBlur = 2;
        for (const n of [1 / 3, 2 / 3]) {
          g.moveTo(b.x + b.w * n, b.y);
          g.lineTo(b.x + b.w * n, b.y + b.h);
          g.moveTo(b.x, b.y + b.h * n);
          g.lineTo(b.x + b.w, b.y + b.h * n);
        }
        g.stroke();
        g.shadowBlur = 0;
      }
    }
    if (page.tiles)
      for (const tile of page.tiles) {
        const { u, v, w, h, row, col } = tile;
        g.fillStyle = "#1ae2ba55";
        if (row) g.fillRect(u, v, w, s.overlap);
        if (col) g.fillRect(u, v, s.overlap, h);
        box({ x: u, y: v, w, h }, "#ffffffdb", [5, 4]);
        const text = row + 1 + " · " + (col + 1);
        if (w * k > 48 && h * k > 26) {
          g.fillStyle = "#0d1d2ada";
          g.fillRect(u + 4 / k, v + 4 / k, 39 / k, 20 / k);
          g.fillStyle = "white";
          g.font = "bold " + 11 / k + "px sans-serif";
          g.textBaseline = "middle";
          g.fillText(text, u + 10 / k, v + 14 / k);
        }
      }
    g.restore();
  }
  return { start, paint, finish, guides };
}
if (typeof module !== "undefined") module.exports = printRenderer;
