"use strict";
const Workbench = (() => {
  const groups = {};
  const slider = (label, min, max, value) => ({ label, min, max, value }),
    select = (label, values) => ({ label, values, value: values[0] }),
    color = (label, value) => ({ label, value, type: "color" });
  const c = color("Color", "#ffffff"),
    ink = color("Ink", "#163144"),
    amount = slider("Amount", -100, 100, 25),
    strength = slider("Strength", 0, 100, 65),
    angle = slider("Angle", -180, 180, 25),
    opacity = slider("Opacity", 1, 100, 90);
  const pos = { x: slider("Horizontal position", 0, 100, 50), y: slider("Vertical position", 0, 100, 50) };
  const size = slider("Size (%)", 1, 50, 10),
    radius = slider("Radius", 1, 100, 30);
  const text = {
    text: { label: "Text", type: "text", value: "PhotoZone" },
    font: { label: "Typeface", type: "font", value: "alegreya" },
    color: c,
    size,
    opacity,
  };
  const brush = { size, opacity };
  let group;
  function add(id, title, controls = { strength }) {
    groups[group][id] = { id, title, controls, group };
  }
  function start(name) {
    group = name;
    groups[name] = {};
  }
  start("Essentials");
  add("crop", "Crop", {});
  add("resize", "Resize", {});
  add("compress", "Compress", {});
  add("rotate", "Rotate", { turn: select("Rotation", ["90° right", "90° left", "180°"]) });
  add("flip", "Flip", { axis: select("Reflect across", ["Left to right", "Top to bottom"]) });
  add("level", "Straighten", { degrees: slider("Angle (tenths of a degree)", -450, 450, 25) });
  add("skew", "Skew", { horizontal: amount, vertical: slider("Vertical", -100, 100, 0) });
  add("round", "Round corners", { size });
  add("oval", "Ellipse cutout", { inset: slider("Inset (%)", 0, 40, 0) });
  add("pad", "Canvas padding", { horizontal: size, vertical: slider("Vertical (%)", 0, 50, 6), color: c });
  start("Light");
  for (const key of [
    "Exposure",
    "Brightness",
    "Contrast",
    "Shadows",
    "Highlights",
    "Whites",
    "Blacks",
    "Gamma",
    "Fade",
  ])
    add(key.toLowerCase(), key, key === "Fade" ? { strength } : { amount });
  add("levels", "Levels", {
    low: slider("Black point", 0, 125, 20),
    high: slider("White point", 130, 255, 240),
  });
  start("Color");
  for (const key of ["Warmth", "Tint", "Saturation", "Vibrance"]) add(key.toLowerCase(), key, { amount });
  add("hue", "Hue shift", { angle });
  add("balance", "Channel balance", {
    r: slider("Red", -100, 100, 18),
    g: slider("Green", -100, 100, 0),
    b: slider("Blue", -100, 100, -10),
  });
  add("split", "Split tone", {
    dark: color("Shadows", "#115894"),
    light: color("Highlights", "#ffbe5a"),
    strength,
  });
  add("replace", "Replace color", {
    source: color("Source · pick on photo", "#6191bb"),
    color: color("New color", "#ff9a43"),
    radius,
  });
  add("splash", "Color splash", { source: color("Keep · pick on photo", "#e69145"), radius });
  add("mono", "Monochrome mixer", {
    r: slider("Red weight", 1, 100, 40),
    g: slider("Green weight", 1, 100, 45),
    b: slider("Blue weight", 1, 100, 15),
  });
  start("Detail");
  add("sharp", "Sharpen", { strength, radius });
  add("clarity", "Clarity");
  add("grain", "Film grain");
  add("blur", "Gaussian blur", { radius });
  add("motion", "Motion blur", { angle, radius });
  add("zoom", "Zoom blur", { strength, ...pos });
  add("tilt", "Tilt shift", { radius, y: pos.y });
  add("pixel", "Pixelate", { radius });
  add("smooth", "Surface smoothing");
  add("high", "High pass", { radius });
  start("Lens");
  add("vignette", "Vignette", { strength, ...pos });
  add("grad", "Graduated filter", { angle, color: ink, strength });
  add("flare", "Lens flare", { ...pos, strength, color: color("Light", "#ffcc88") });
  add("rgb", "Chromatic shift", { strength });
  add("barrel", "Barrel distortion", { amount, ...pos });
  add("twist", "Swirl", { angle, ...pos });
  add("wave", "Ripple", { strength, ...pos });
  add("mirror", "Mirror symmetry", { axis: select("Copy", ["Left", "Right", "Top", "Bottom"]) });
  add("prism", "Kaleidoscope", { sides: slider("Segments", 3, 16, 6) });
  add("bloom", "Highlight bloom");
  start("Effects");
  add("sepia", "Sepia");
  add("invert", "Negative");
  add("solar", "Solarize", { threshold: slider("Threshold", 0, 255, 125) });
  add("poster", "Posterize", { steps: slider("Levels", 2, 16, 5) });
  add("binary", "Threshold", { threshold: slider("Cutoff", 0, 255, 125) });
  add("duo", "Duotone", { dark: ink, light: color("Paper", "#ffdba0") });
  add("dots", "Halftone", { radius, color: ink });
  add("sketch", "Pencil sketch");
  add("emboss", "Emboss");
  add("glitch", "Glitch");
  start("AI & auto");
  add("cut", "AI cutout", {});
  add("back", "AI background color", { color: c });
  add("defocus", "AI background blur", { radius });
  add("pop", "AI subject color");
  add("relight", "AI subject light", { amount });
  add("rim", "AI outline", { color: c, size: slider("Thickness", 1, 20, 5) });
  add("autolevel", "Auto levels");
  add("autowb", "Auto white balance");
  add("autocontrast", "Auto contrast");
  add("autoexpose", "Auto exposure");
  start("Brushes");
  add("paint", "Paint", { color: ink, ...brush });
  add("marker", "Highlighter", {
    color: color("Color", "#ffcf22"),
    size,
    opacity: slider("Opacity", 1, 100, 40),
  });
  for (const [id, name] of Object.entries({
    soft: "Blur brush",
    dodge: "Dodge",
    burn: "Burn",
    erase: "Erase",
    mosaic: "Mosaic brush",
    gray: "Desaturate brush",
    detail: "Sharpen brush",
  }))
    add(id, name, brush);
  add("dye", "Color tint brush", { ...brush, color: color("Tint", "#da7534") });
  start("Text & graphics");
  add("text", "Text", { ...text, ...pos, angle: slider("Angle", -180, 180, 0) });
  add("caption", "Caption bar", { ...text, background: ink, side: select("Edge", ["Bottom", "Top"]) });
  add("water", "Tiled watermark", { ...text, opacity: slider("Opacity", 1, 100, 35), angle });
  add("logo", "Logo overlay", { ...pos, size, opacity });
  add("arrow", "Arrow", { ...pos, angle, size, color: c });
  add("line", "Line", { ...pos, angle, size, color: c });
  add("box", "Rectangle", { ...pos, size, color: c, opacity });
  add("ring", "Circle outline", { ...pos, size, color: c });
  add("tag", "Number badge", { ...pos, size, color: ink, number: slider("Number", 1, 99, 1) });
  add("speech", "Speech bubble", { ...pos, ...text, background: ink });
  start("Frames");
  add("border", "Inside border", { size, color: c });
  add("double", "Double keyline", { size, color: c, accent: ink });
  add("instant", "Instant print", { size, color: c });
  add("film", "Film strip", { size, color: ink });
  add("reflect", "Floor reflection", { strength });
  add("shadow", "Drop shadow", { color: c, radius });
  add("mat", "Blurred fit", {
    ratio: select("Shape", ["Square", "Portrait 4:5", "Story 9:16", "Wide 16:9"]),
    radius,
  });
  add("grid", "Tile grid", { count: slider("Rows and columns", 2, 6, 3) });
  add("stamp", "Perforated edge", { color: c, size });
  add("torn", "Torn paper", { size });
  const tools = Object.assign({}, ...Object.values(groups));
  const keys = Object.keys(tools);
  function create(id, w, h) {
    const op = {
      id,
      ...Object.fromEntries(Object.entries(tools[id].controls).map(([k, v]) => [k, v.value])),
    };
    if (id === "crop" || id === "resize") Object.assign(op, { x: 0, y: 0, w, h });
    if (tools[id].group === "Brushes") op.paths = [];
    return op;
  }
  function dims(w, h, o) {
    const m = Math.min(w, h),
      a = Math.round((m * o.size) / 100);
    switch (o.id) {
      case "crop":
      case "resize":
        return [o.w, o.h];
      case "rotate":
        return o.turn === "180°" ? [w, h] : [h, w];
      case "pad":
        return [w + 2 * Math.round((w * o.horizontal) / 100), h + 2 * Math.round((h * o.vertical) / 100)];
      case "instant":
        return [w + 2 * a, h + 4 * a];
      case "film":
        return [w, h + 2 * a];
      case "shadow":
        return [w + Math.ceil(m * 0.2), h + Math.ceil(m * 0.2)];
      case "reflect":
        return [w, h + Math.ceil(h * 0.35)];
      case "mat": {
        const r = { Square: 1, "Portrait 4:5": 0.8, "Story 9:16": 9 / 16, "Wide 16:9": 16 / 9 }[o.ratio];
        return w / h > r ? [w, Math.round(w / r)] : [Math.round(h * r), h];
      }
      default:
        return [w, h];
    }
  }
  function valid(w, h) {
    return (
      Number.isInteger(w) &&
      Number.isInteger(h) &&
      w > 0 &&
      h > 0 &&
      w <= 10000 &&
      h <= 10000 &&
      w * h <= 24000000
    );
  }
  return { groups, tools, keys, create, dims, valid };
})();
if (typeof module !== "undefined") module.exports = Workbench;
