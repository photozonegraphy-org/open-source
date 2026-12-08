const { api, Settings, Store } = PZX, PZ = PhotoZoneSvgCapture;
const $ = (id) => document.getElementById(id);
let S = {}, cap = null, composed = null, previewUrl = "", last = null, timer = 0, token = 0, saveTimer = 0;

const toast = (t) => {
  const el = $("toast");
  el.textContent = t;
  el.classList.add("on");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("on"), 2400);
};
const fmtBytes = (n) => (n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB" : (n / 1048576).toFixed(2) + " MB");
const px = (n) => Math.round(n).toLocaleString("en-US");

/* ---------- settings <-> controls ---------- */
const FIELDS = { scale: "num", width: "str", quality: "num", maxSize: "str", maxUnit: "str", dpi: "num", background: "str", bgColor: "str", frame: "str", title: "str", padding: "num", radius: "num", shadow: "bool", bgStyle: "str", colorA: "str", colorB: "str", angle: "num", filename: "str", minify: "bool" };
function fill() {
  for (const k in FIELDS) {
    const el = $(k);
    if (FIELDS[k] === "bool") el.checked = !!S[k];
    else el.value = S[k] ?? "";
  }
  document.querySelectorAll("#format button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === S.format));
  const preset = S.canvas === "auto" ? "auto" : S.canvas === "fixed" ? (["1200x630", "1080x1080", "1080x1350", "1920x1080"].includes(S.canvasWidth + "x" + S.canvasHeight) ? S.canvasWidth + "x" + S.canvasHeight : "custom") : "auto";
  $("canvas").value = preset;
  $("cw").value = S.canvasWidth;
  $("ch").value = S.canvasHeight;
  sync();
}
function read(e) {
  const k = e.target.id;
  if (k in FIELDS) S[k] = FIELDS[k] === "bool" ? e.target.checked : FIELDS[k] === "num" ? +e.target.value : e.target.value;
  if (k === "canvas") {
    const v = e.target.value;
    if (v === "auto") S.canvas = "auto";
    else {
      S.canvas = "fixed";
      if (v !== "custom") [S.canvasWidth, S.canvasHeight] = v.split("x").map(Number);
    }
    fill();
  }
  if (k === "cw" || k === "ch") {
    S.canvas = "fixed";
    S[k === "cw" ? "canvasWidth" : "canvasHeight"] = +e.target.value || 1200;
  }
  sync();
  refresh(k === "quality" || k === "scale" || k === "width" || k === "maxSize" || k === "maxUnit" || k === "dpi" || k === "background" || k === "bgColor" || k === "filename" ? "export" : "all");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => Settings.set("studio", S), 400);
}
function sync() {
  const f = S.format, raster = f !== "svg";
  document.querySelectorAll("[data-for]").forEach((el) => {
    const w = el.dataset.for;
    el.classList.toggle("hide", (w === "raster" && !raster) || (w === "lossy" && !(f === "jpg" || f === "webp")) || (w === "dpi" && !(f === "png" || f === "jpg")) || (w === "svg" && raster));
  });
  $("qv").textContent = Math.round(S.quality * 100) + "%";
  $("padv").textContent = S.padding + " px";
  $("radv").textContent = S.radius + " px";
  $("angv").textContent = S.angle + "°";
  $("bgColorWrap").classList.toggle("hide", S.background !== "custom" || !raster);
  $("colors").classList.toggle("hide", !/^(solid|linear|radial)$/.test(S.bgStyle));
  $("angleWrap").classList.toggle("hide", S.bgStyle !== "linear");
  $("customCanvas").classList.toggle("hide", $("canvas").value !== "custom");
  $("title").disabled = S.frame === "none";
  $("width").disabled = !raster;
}

/* ---------- compose and export ---------- */
function composeOpts() {
  return { frame: S.frame, title: S.title || (cap && cap.site) || "", padding: S.padding, radius: S.radius, shadow: S.shadow, background: S.bgStyle, colorA: S.colorA, colorB: S.colorB, angle: S.angle, canvas: S.canvas === "fixed" ? "fixed" : "auto", canvasWidth: S.canvasWidth, canvasHeight: S.canvasHeight };
}
function rasterOpts(format) {
  const o = { format, scale: S.scale, quality: S.quality, dpi: S.dpi };
  if (+S.width > 0) o.width = +S.width;
  if (+S.maxSize > 0) o.maxBytes = Math.round(+S.maxSize * (S.maxUnit === "MB" ? 1048576 : 1024));
  o.background = S.background === "white" ? "#ffffff" : S.background === "custom" ? S.bgColor : "auto";
  return o;
}
async function build(format) {
  if (format === "svg") {
    const text = S.minify ? PZ.minifySvg(composed.svg) : composed.svg;
    return { blob: new Blob([text], { type: "image/svg+xml" }), width: composed.width, height: composed.height, bytes: text.length, notes: [], scale: 1 };
  }
  return PZ.rasterize(composed.svg, rasterOpts(format));
}
const keyOf = () => JSON.stringify([S.format, S.minify, S.scale, S.width, S.quality, S.maxSize, S.maxUnit, S.dpi, S.background, S.bgColor, composeOpts()]);

function refresh(what) {
  if (!cap) return;
  if (what !== "export") {
    composed = PZ.compose(cap, composeOpts());
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(new Blob([composed.svg], { type: "image/svg+xml" }));
    $("img").src = previewUrl;
  }
  clearTimeout(timer);
  $("status").dataset.busy = "1";
  timer = setTimeout(estimate, 350);
  status(null);
}
async function estimate() {
  const my = ++token, key = keyOf();
  try {
    const r = await build(S.format);
    if (my !== token) return;
    last = { key, r };
    status(r);
  } catch (e) {
    if (my === token) status(null, e.message);
  }
}
function status(r, err) {
  const el = $("status"), parts = [];
  if (!composed) return;
  parts.push("<span>Source <b>" + px(cap.width) + " × " + px(cap.height) + "</b> px</span>");
  if (r) {
    parts.push("<span>" + S.format.toUpperCase() + " <b>" + px(r.width) + " × " + px(r.height) + "</b> px · <b>" + fmtBytes(r.bytes) + "</b>" + (r.quality ? " · quality " + Math.round(r.quality * 100) + "%" : "") + "</span>");
    for (const n of r.notes || []) parts.push('<span class="warn">' + esc(n) + "</span>");
  } else if (err) parts.push('<span class="warn">' + esc(err) + "</span>");
  else parts.push('<span class="mut">Calculating size…</span>');
  const w = Object.keys(cap.warnings || {});
  if (w.length) parts.push('<span class="warn" title="' + esc(w.join("\n")) + '">' + w.length + " notice" + (w.length > 1 ? "s" : "") + " · " + esc(w[0].slice(0, 80)) + "</span>");
  parts.push('<span style="margin-left:auto"><button class="btn sm" id="zoom">' + ($("holder").classList.contains("zoom") ? "Fit to window" : "Actual size") + "</button></span>");
  el.innerHTML = parts.join("");
  $("zoom").onclick = () => {
    $("holder").classList.toggle("zoom");
    status(r, err);
  };
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const nameFor = (ext, r) => PZ.filename(S.filename, { site: cap.site, title: cap.title, width: r ? r.width : composed.width, height: r ? r.height : composed.height, scale: r && r.scale, ext }) + "." + PZ.EXT[ext];
async function current() {
  const key = keyOf();
  if (last && last.key === key) return last.r;
  return build(S.format);
}

/* ---------- actions ---------- */
async function busy(btn, fn) {
  btn.disabled = true;
  try {
    await fn();
  } catch (e) {
    toast(e.message || "Something went wrong");
  }
  btn.disabled = false;
}
$("download").onclick = (e) => busy(e.currentTarget, async () => {
  const r = await current();
  PZ.download(r.blob, nameFor(S.format, r));
  toast("Downloaded " + fmtBytes(r.bytes));
});
$("copy").onclick = (e) => busy(e.currentTarget, async () => {
  const r = await build("png");
  await navigator.clipboard.write([new ClipboardItem({ "image/png": r.blob })]);
  toast("Copied as PNG");
});
$("zip").onclick = (e) => busy(e.currentTarget, async () => {
  const files = [];
  for (const f of ["svg", "png", "jpg", "webp"]) {
    const r = await build(f);
    files.push({ name: nameFor(f, r), blob: r.blob });
  }
  const zip = await PZ.zip(files);
  PZ.download(zip, PZ.filename(S.filename, { site: cap.site, title: cap.title, width: composed.width, height: composed.height, scale: S.scale }) + ".zip");
  toast("ZIP downloaded");
});
$("reset").onclick = async () => {
  S = Object.assign({}, Settings.DEFAULTS.studio);
  await Settings.set("studio", S);
  fill();
  refresh("all");
};

/* ---------- loading ---------- */
function show(c) {
  cap = c;
  $("empty").classList.add("hide");
  $("holder").classList.remove("hide");
  $("panel").classList.remove("hide");
  document.title = (c.site || "Capture") + " · SVG Capture Studio";
  refresh("all");
}
async function openFile(file) {
  try {
    const text = await file.text(), n = PZ.normalizeSvg(text);
    show({ svg: n.svg, width: n.width, height: n.height, warnings: /<image[^>]+href=["'](?!data:|#)/i.test(text) ? { "This file links to outside images, which a browser cannot load while converting. Embed them first": 1 } : {}, stats: {}, title: file.name.replace(/\.svg$/i, ""), site: file.name.replace(/\.svg$/i, ""), mode: "file" });
  } catch (e) {
    toast(e.message);
  }
}
$("openBtn").onclick = $("openBtn2").onclick = () => $("file").click();
$("file").onchange = (e) => e.target.files[0] && openFile(e.target.files[0]);
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("drop"); });
addEventListener("dragleave", () => document.body.classList.remove("drop"));
addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("drop");
  const f = [...e.dataTransfer.files].find((x) => /svg/i.test(x.type) || /\.svg$/i.test(x.name));
  if (f) openFile(f);
  else toast("Drop an SVG file");
});
document.querySelectorAll("#format button").forEach((b) => b.addEventListener("click", () => {
  S.format = b.dataset.v;
  fill();
  refresh("export");
  Settings.set("studio", S);
}));
document.querySelectorAll(".panel input,.panel select").forEach((el) => el.addEventListener(el.type === "range" || el.type === "text" || el.type === "number" ? "input" : "change", read));

(async () => {
  S = await Settings.get("studio");
  fill();
  const id = +new URLSearchParams(location.search).get("id");
  if (id) {
    const rec = await Store.get(id);
    if (rec) show(rec);
    else toast("This capture is no longer stored. Capture the page again.");
  }
})();
