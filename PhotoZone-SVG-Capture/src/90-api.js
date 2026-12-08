/* Public API */
PZ.capture = async function (target, options) {
  const o = PZ.opts(options), warnings = new Map(), warn = PZ.makeWarn(warnings);
  const ctl = new AbortController(), signal = ctl.signal;
  if (o.signal) o.signal.aborted ? ctl.abort() : o.signal.addEventListener("abort", () => ctl.abort(), { once: true });
  const timer = setTimeout(() => ctl.abort(), o.timeout);
  try {
    const run = o.engine === "vector" && PZ.captureVector ? PZ.captureVector : PZ.captureExact;
    const r = await run(target, o, warn, signal);
    r.warnings = Object.fromEntries(warnings);
    return r;
  } finally {
    clearTimeout(timer);
  }
};

/* One call from element to image blob: capture, present, rasterize. */
PZ.captureImage = async function (target, options) {
  const o = options || {}, cap = await PZ.capture(target, o), view = PZ.compose(cap, o.compose);
  if (!o.format || o.format === "svg") return { blob: new Blob([view.svg], { type: "image/svg+xml" }), width: view.width, height: view.height, capture: cap, bytes: view.svg.length };
  const out = await PZ.rasterize(view.svg, Object.assign({}, o.raster, { format: o.format, signal: o.signal }));
  out.capture = cap;
  return out;
};

PZ.filename = function (template, ctx) {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  const map = { site: ctx.site || "page", title: ctx.title || "capture", date: d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()), time: p(d.getHours()) + "-" + p(d.getMinutes()) + "-" + p(d.getSeconds()), width: Math.round(ctx.width || 0), height: Math.round(ctx.height || 0), scale: ctx.scale || 1, format: ctx.ext || "" };
  const name = String(template || "{site}-{date}").replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 120) || "capture";
};

PZ.download = function (blob, name) {
  const a = document.createElement("a"), url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  document.documentElement.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

/* Light cleanup that never changes rendering: comments, blank runs between tags and duplicate whitespace outside text. */
PZ.minifySvg = function (svg) {
  return svg.replace(/<!--[\s\S]*?-->/g, "").replace(/>\s+</g, "><");
};

/* Makes sure an outside SVG file has a pixel width and height, using its viewBox when needed. Returns { svg, width, height }. */
PZ.normalizeSvg = function (text) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml"), root = doc.documentElement;
  if (!root || root.localName !== "svg" || doc.querySelector("parsererror")) throw new Error("This file is not a valid SVG.");
  const len = (v) => {
    const m = String(v || "").trim().match(/^([\d.]+)\s*(px|pt|pc|mm|cm|in|em|rem|)$/i);
    if (!m) return 0;
    return +m[1] * ({ pt: 96 / 72, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, em: 16, rem: 16 }[m[2].toLowerCase()] || 1);
  };
  let w = len(root.getAttribute("width")), h = len(root.getAttribute("height"));
  const vb = (root.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
    if (!w && !h) { w = vb[2]; h = vb[3]; }
    else if (!w) w = (h * vb[2]) / vb[3];
    else if (!h) h = (w * vb[3]) / vb[2];
  }
  if (!(w > 0 && h > 0)) { w = w || 300; h = h || 150; }
  w = Math.round(w * 100) / 100;
  h = Math.round(h * 100) / 100;
  root.setAttribute("width", w);
  root.setAttribute("height", h);
  if (!root.getAttribute("viewBox")) root.setAttribute("viewBox", "0 0 " + w + " " + h);
  if (!root.getAttribute("xmlns")) root.setAttribute("xmlns", PZ.NS.svg);
  return { svg: new XMLSerializer().serializeToString(root), width: w, height: h };
};
