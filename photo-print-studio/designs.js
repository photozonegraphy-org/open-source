"use strict";
function printDesigns() {
  const styles = [
    ["Gallery", "Minimal", "plain", "rect", 5],
    ["Fine rule", "Minimal", "rule", "rect", 6],
    ["Double mat", "Gallery", "double", "rect", 9],
    ["Corner register", "Editorial", "corners", "rect", 6],
    ["Instant", "Retro", "plain", "rect", 5, "sans"],
    ["Contact strip", "Film", "film", "rect", 8, "mono"],
    ["Darkroom", "Film", "ticks", "rect", 6, "mono"],
    ["Viewfinder", "Film", "register", "soft", 7],
    ["Arcade", "Portrait", "plain", "arch", 6, "serif"],
    ["Cameo", "Portrait", "double", "oval", 8, "serif"],
    ["Postcard", "Travel", "airmail", "rect", 6, "mono"],
    ["Keepsake", "Wedding", "diamonds", "soft", 8, "serif"],
    ["Broadside", "Editorial", "bars", "rect", 7, "bold"],
    ["Split spine", "Editorial", "spine", "rect", 7, "sans"],
    ["Journal", "Travel", "cross", "cut", 6, "mono"],
    ["Salon", "Gallery", "inlay", "rect", 10],
    ["Botanical", "Wedding", "leaves", "soft", 8, "serif"],
    ["Deco", "Gallery", "steps", "cut", 9, "serif"],
    ["Portrait study", "Portrait", "rule", "round", 7],
    ["Scallop", "Retro", "dots", "scallop", 7],
    ["Side light", "Minimal", "shadow", "rect", 7],
    ["Waves", "Travel", "wave", "soft", 7, "sans"],
    ["Exhibition", "Editorial", "tag", "rect", 7, "bold"],
    ["Linen", "Wedding", "stitch", "arch", 8, "serif"],
  ];
  const palettes = [
    ["Carbon", "15191f", "f7f9fa", "c6a872", "black gold"],
    ["Porcelain", "ffffff", "1d2a34", "44525b", "white gray minimalist"],
    ["Pine", "153e37", "f3faf2", "aecbb4", "green forest"],
    ["Atlantic", "102441", "edf5ff", "d3ad6f", "blue navy gold"],
    ["Oxblood", "652736", "fff3ef", "d7a287", "red wine"],
    ["Cloud", "e6edf3", "23374a", "617c98", "light blue"],
    ["Sage", "dce9df", "163f33", "487563", "green mint"],
    ["Clay", "ae4b36", "ffffff", "efc1a2", "orange terracotta"],
    ["Cobalt", "193f95", "ffffff", "a1c9ff", "royal blue"],
    ["Stone", "dad9d6", "2b3034", "666469", "grey gray neutral"],
    ["Plum", "452844", "fff5fd", "d89bca", "purple"],
    ["Rose", "f8dfe4", "612c38", "ab5367", "pink"],
    ["Silver", "292e37", "f8f9fc", "c5cfde", "charcoal gray"],
    ["Ochre", "e1ab42", "2c2115", "71461c", "yellow gold"],
    ["Lagoon", "075364", "f7ffff", "82d5db", "teal cyan"],
    ["Scarlet", "b31f35", "fffafa", "ffc0ae", "red"],
  ];
  const layouts = [
    ["7 × 5", "print", 177.8, 127],
    ["5 × 7", "print", 127, 177.8],
    ["8 × 10", "print", 203.2, 254],
    ["10 × 8", "print", 254, 203.2],
    ["6 × 4", "print", 152.4, 101.6],
    ["4 × 6", "print", 101.6, 152.4],
    ["12 × 12", "print", 304.8, 304.8],
    ["8 × 8", "print", 203.2, 203.2],
    ["A4 portrait", "print", 210, 297],
    ["A4 landscape", "print", 297, 210],
    ["Letter", "print", 215.9, 279.4],
    ["12 × 6 panorama", "print", 304.8, 152.4],
    ["Wallet · A4", "copies", 88.9, 63.5],
    ["Mini square · A4", "copies", 58, 58],
    ["4 × 6 · Letter", "copies", 152.4, 101.6],
    ["Proof 3 × 4", "contact", 3, 4],
    ["Portfolio 2 × 2", "contact", 2, 2],
    ["Index 4 × 6", "contact", 4, 6],
    ["24 × 16", "poster", 609.6, 406.4],
    ["20 × 30", "poster", 508, 762],
  ];
  const fonts = {
    sans: "ManropeLM, sans-serif",
    serif: "Georgia, serif",
    mono: "'Courier New', monospace",
    bold: "ManropeLM, sans-serif",
  };
  const shapes = ["rect", "soft", "arch", "oval", "round", "cut", "scallop"];
  const edges = [...new Set(styles.map((x) => x[2]))];
  const defaults = {
    edge: "plain",
    shape: "rect",
    accent: "#a77837",
    font: "sans",
    align: "center",
    typeScale: 100,
    logoId: 0,
    logoX: 96,
    logoY: 94,
    logoWidth: 20,
    opacity: 100,
    plate: "none",
  };
  const total = styles.length * palettes.length * layouts.length;
  function design(id) {
    if (!Number.isInteger(id) || id < 0 || id >= total) throw Error("Unknown print template.");
    const style = id % styles.length,
      variant = Math.floor(id / styles.length),
      palette = (style * 5 + variant) % palettes.length;
    const layout = (style * 7 + Math.floor(variant / palettes.length)) % layouts.length;
    const [label, genre, edge, shape, pct, font] = styles[style];
    const [color, paper, ink, accent, tags] = palettes[palette];
    const [format, mode, w, h] = layouts[layout];
    const config = {
      mode,
      margin: 10,
      sw: layout === 14 ? 215.9 : 210,
      sh: layout === 14 ? 279.4 : 297,
      gap: 3,
      copies: 0,
      overlap: 8,
      bleed: 0,
      marks: true,
    };
    if (mode === "contact") Object.assign(config, { columns: w, rows: h });
    else Object.assign(config, { width: w, height: h });
    const name = label + " · " + color;
    const ratio = mode === "contact" ? (0.68 * h) / w : w / h;
    const index = [
      label,
      genre,
      edge,
      shape,
      color,
      tags,
      format,
      mode,
      ratio > 1.15 ? "landscape horizontal" : ratio < 0.9 ? "portrait vertical" : "square",
      mode === "contact" ? "sheet proof" : "",
      mode === "copies" ? "multiple" : "",
      mode === "poster" ? "wall tiled" : "",
      id + 1,
    ]
      .join(" ")
      .toLowerCase()
      .replace(/\s*×\s*/g, "x");
    return {
      id,
      name,
      genre,
      config,
      mode,
      palette,
      layout,
      style,
      color,
      format,
      index,
      look: {
        paper: "#" + paper,
        ink: "#" + ink,
        accent: "#" + accent,
        edge,
        shape,
        font: font || "sans",
        align: edge === "spine" || edge === "tag" ? "left" : "center",
        typeScale: 100,
        caption: font ? "name" : "none",
        line: 0,
      },
      pct,
      band: style === 4 ? 12 : 7,
    };
  }
  function scaled(t, c) {
    const n = Math.min(c.w, c.h);
    return {
      ...t.look,
      border: Math.min(80, Math.round((n * t.pct) / 50) / 2),
      band: Math.min(50, Math.max(2, Math.round((n * t.band) / 50) / 2)),
    };
  }
  function normalize(obj = {}) {
    const d = { ...defaults };
    for (const [k, v] of Object.entries({
      edge: edges,
      shape: shapes,
      font: Object.keys(fonts),
      align: ["left", "center", "right"],
      plate: ["none", "light", "dark"],
    })) {
      if (obj[k] != null && !v.includes(obj[k])) throw Error("Invalid frame preset.");
      if (obj[k] != null) d[k] = obj[k];
    }
    if (/^#[0-9a-f]{6}$/i.test(obj.accent)) d.accent = obj.accent;
    for (const [k, min, max] of [
      ["logoWidth", 3, 85],
      ["logoX", 0, 100],
      ["logoY", 0, 100],
      ["opacity", 0, 100],
      ["typeScale", 50, 165],
    ])
      if (Number.isFinite(obj[k])) d[k] = Math.max(min, Math.min(max, obj[k]));
    return d;
  }
  function path(g, b, shape) {
    const { x, y, w, h } = b,
      t = Math.min(w, h),
      r = t * 0.09;
    g.beginPath();
    switch (shape) {
      case "soft":
        g.roundRect(x, y, w, h, r);
        break;
      case "arch":
        g.roundRect(x, y, w, h, [Math.min(w / 2, h * 0.65), Math.min(w / 2, h * 0.65), 0, 0]);
        break;
      case "round":
      case "oval":
        g.ellipse(
          x + w / 2,
          y + h / 2,
          (shape === "round" ? t : w) / 2,
          (shape === "round" ? t : h) / 2,
          0,
          0,
          Math.PI * 2,
        );
        break;
      case "cut":
        for (const [a, c] of [
          [r, 0],
          [w - r, 0],
          [w, r],
          [w, h - r],
          [w - r, h],
          [r, h],
          [0, h - r],
          [0, r],
        ])
          g.lineTo(x + a, y + c);
        break;
      case "scallop": {
        const n = Math.min(240, Math.round((12 * (w + h)) / t));
        g.save();
        g.translate(x, y);
        for (const [l, d] of [
          [w, h],
          [h, w],
          [w, h],
          [h, w],
        ]) {
          const count = Math.max(2, Math.round((n * l) / (2 * (l + d)))),
            step = l / count;
          for (let i = 0; i < count; i++) {
            g.lineTo(step * i, 0);
            g.quadraticCurveTo(step * (i + 0.5), step * 0.58, step * (i + 1), 0);
          }
          g.translate(l, 0);
          g.rotate(Math.PI / 2);
        }
        g.restore();
        break;
      }
      default:
        g.rect(x, y, w, h);
    }
    g.closePath();
  }
  function decorate(g, c, s, b) {
    const m = s.border;
    if (!m || s.edge === "plain") return;
    const { x, y, w, h } = c,
      t = Math.min(w, h),
      a = m * 0.44;
    g.save();
    g.translate(x, y);
    g.strokeStyle = g.fillStyle = s.accent;
    g.lineWidth = Math.max(0.12, Math.min(m * 0.14, t * 0.003));
    const line = (...points) => {
      g.beginPath();
      for (const [u, v] of points) g.lineTo(u, v);
      g.stroke();
    };
    const dot = (u, v, r) => {
      g.beginPath();
      g.arc(u, v, r, 0, 2 * Math.PI);
      g.fill();
    };
    const box = (k) => g.strokeRect(k, k, w - 2 * k, h - 2 * k);
    const kind = s.edge;
    if (["rule", "double", "inlay", "stitch"].includes(kind)) {
      if (kind === "stitch") g.setLineDash([a * 0.7, a * 0.5]);
      box(a);
      if (kind === "double") box(a * 1.4);
      if (kind === "inlay") {
        g.lineWidth = m * 0.14;
        box(m * 0.72);
        g.fillStyle = s.ink;
      }
    }
    if (kind === "spine") g.fillRect(0, 0, m * 0.58, h);
    if (kind === "bars") {
      g.fillRect(0, 0, w, m * 0.45);
      g.fillRect(0, h - m * 0.45, w, m * 0.45);
    }
    if (kind === "shadow") {
      g.fillRect(m * 1.35, m * 1.35, b.w, b.h);
      g.fillStyle = s.paper;
      g.fillRect(m, m, b.w, b.h);
    }
    if (kind === "tag") {
      g.fillRect(m, 0, Math.min(t * 0.24, w - 2 * m), a);
      g.fillRect(w - 2 * m, 0, m, a);
    }
    if (kind === "film" || kind === "ticks") {
      for (const u of [a, w - a]) {
        const n = Math.min(160, Math.ceil(h / (m * 1.04)));
        for (let i = 0; i < n; i++) {
          const v = (h * (i + 0.5)) / n;
          if (kind === "film") {
            g.beginPath();
            g.roundRect(u - a * 0.48, v - (h / n) * 0.27, a * 0.96, (h / n) * 0.54, m * 0.08);
            g.fill();
          } else line([u, v], [u + (u < w / 2 ? 1 : -1) * a * (i % 4 ? 0.42 : 1), v]);
        }
      }
    }
    if (["airmail", "dots", "wave"].includes(kind)) {
      g.save();
      for (const l of [w, h, w, h]) {
        const n = Math.max(4, Math.min(180, Math.ceil(l / (m * 1.15)))),
          step = l / n;
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) * step;
          if (kind === "dots") dot(u, a, a * 0.29);
          if (kind === "airmail") {
            g.strokeStyle = i % 2 ? s.ink : s.accent;
            g.lineWidth = step * 0.32;
            line([u - step * 0.12, 0.1 * m], [u + step * 0.12, 0.69 * m]);
          }
          if (kind === "wave") {
            g.beginPath();
            g.moveTo(i * step, a);
            g.quadraticCurveTo(u, a + (i % 2 ? 1 : -1) * a, step * (i + 1), a);
            g.stroke();
          }
        }
        g.translate(l, 0);
        g.rotate(Math.PI / 2);
      }
      g.restore();
    }
    for (const u of [0, 1])
      for (const v of [0, 1]) {
        g.save();
        g.translate(w * u, h * v);
        g.scale(u ? -1 : 1, v ? -1 : 1);
        if (kind === "corners" || kind === "register") {
          g.lineWidth = kind === "register" ? m * 0.18 : g.lineWidth;
          line([a, t * 0.22], [a, a], [t * 0.22, a]);
          if (kind === "register") dot(1.25 * m, 1.25 * m, m * 0.14);
        }
        if (kind === "cross") {
          line([0, a], [m, a]);
          line([a, 0], [a, m]);
        }
        if (kind === "steps")
          for (let j = 0; j < 3; j++) {
            const p = m * (0.24 + j * 0.21);
            line([p, m * 2.35 - j * a], [p, p], [m * 2.35 - j * a, p]);
          }
        if (kind === "diamonds" || kind === "inlay") {
          g.translate(a, a);
          g.rotate(Math.PI / 4);
          g.fillRect(-a * 0.46, -a * 0.46, a * 0.92, a * 0.92);
        }
        if (kind === "leaves") {
          line([a, t * 0.32], [a, a], [t * 0.32, a]);
          for (let j = 0; j < 3; j++)
            for (let k = 0; k < 2; k++) {
              g.save();
              if (k) g.transform(0, 1, 1, 0, 0, 0);
              g.beginPath();
              g.ellipse(m * (1.1 + 0.74 * j), a, a * 0.69, a * 0.25, -0.6, 0, 2 * Math.PI);
              g.fill();
              g.restore();
            }
        }
        g.restore();
      }
    g.restore();
  }

  function logoBox(c, s, img) {
    if (!img) return null;
    const scale = Math.min((c.w * s.logoWidth) / 100 / img.width, (c.h * 0.8) / img.height);
    const w = img.width * scale,
      h = img.height * scale,
      pad = s.plate === "none" ? 0 : Math.min(Math.min(w, h) * 0.1, (c.w - w) * 0.45, (c.h - h) * 0.45);
    const dx = c.w - w - pad * 2,
      dy = c.h - h - pad * 2;
    return { x: c.x + pad + (dx * s.logoX) / 100, y: c.y + pad + (dy * s.logoY) / 100, w, h, dx, dy, pad };
  }
  function logo(g, c, s, img) {
    const b = logoBox(c, s, img);
    if (!b) return;
    const { x, y, w, h, pad } = b;
    g.save();
    g.globalAlpha = s.opacity / 100;
    if (pad) {
      g.fillStyle = s.plate === "dark" ? "#101921" : "#ffffff";
      g.beginPath();
      g.roundRect(x - pad, y - pad, w + 2 * pad, h + 2 * pad, pad * 0.5);
      g.fill();
    }
    g.drawImage(img, x, y, w, h);
    g.restore();
  }
  function caption(g, c, s, pos, v) {
    const b = pos.box;
    const edge = s.mode === "contact" && !s.line ? Math.min(b.y + b.h, pos.y + pos.h) : b.y + b.h;
    const band = b.band,
      pad = Math.max(s.border, 1),
      w = c.w - pad * 2;
    if (!v || !band || w <= 0) return;
    g.save();
    const size = Math.min(band * 0.72, (Math.min(band * 0.47, 5) * s.typeScale) / 100);
    // Large font units keep canvas text metrics stable on small sheets.
    g.translate(
      c.x + (s.align === "left" ? pad : s.align === "right" ? c.w - pad : c.w / 2),
      edge + band / 2,
    );
    g.scale(size / 64, size / 64);
    g.font = (s.font === "bold" ? "800 " : "500 ") + "64px " + fonts[s.font];
    g.fillStyle = s.ink;
    g.textAlign = s.align;
    g.textBaseline = "middle";
    const clean = v.replace(/[\x00-\x1f]+/g, " ").trim();
    const letters = Array.from(clean);
    const max = (64 * w) / size;
    let txt = clean;
    if (g.measureText(txt).width > max) {
      while (letters.length > 1 && g.measureText(letters.join("") + "…").width > max) letters.pop();
      txt = letters.join("") + "…";
    }
    g.fillText(txt, 0, 0, max);
    g.restore();
  }
  return {
    defaults,
    normalize,
    styles,
    palettes,
    layouts,
    shapes,
    edges,
    fonts,
    total,
    design,
    scaled,
    path,
    decorate,
    logoBox,
    logo,
    caption,
  };
}
if (typeof module !== "undefined") module.exports = printDesigns;
