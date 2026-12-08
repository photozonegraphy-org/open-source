/*!
 * PhotoZone SVG Capture. MIT License. https://github.com/photozonegraphy-org/open-source
 * Turns any part of a rendered web page into a faithful SVG, then into PNG, JPG or WebP.
 */
const PZ = (globalThis.PhotoZoneSvgCapture = globalThis.PhotoZoneSvgCapture || {});
PZ.version = "1.0.0";
PZ.NS = { svg: "http://www.w3.org/2000/svg", html: "http://www.w3.org/1999/xhtml", xlink: "http://www.w3.org/1999/xlink" };

PZ.defaults = {
  engine: "exact", // exact | vector
  fonts: "embed", // embed | none
  images: "original", // original | optimize | none
  imageQuality: 0.86,
  imageMaxEdge: 2400,
  mask: "values", // off | values
  redact: "[data-private],[data-sensitive]",
  exclude: "", // CSS selector: removed from the layout box (box stays, content hidden)
  hideFixed: false, // hide position:fixed and sticky elements (cookie bars, sticky headers)
  background: "auto", // auto | transparent | any CSS color
  pseudo: true,
  freeze: true, // freeze animations and transitions at the captured frame
  maxElements: 60000,
  timeout: 120000,
};

PZ.fmt = (n) => (Number.isFinite(n) ? +n.toFixed(3) : 0);
PZ.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
PZ.tick = () => new Promise((r) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => setTimeout(r, 0)) : setTimeout(r, 0)));

PZ.bytesToBase64 = function (bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x4000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x4000));
  return btoa(s);
};
PZ.blobToDataURL = (blob) =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
PZ.dataURLToBlob = function (url) {
  const i = url.indexOf(","), head = url.slice(5, i), mime = head.split(";")[0] || "application/octet-stream";
  const body = url.slice(i + 1);
  if (/;base64/i.test(head)) {
    const bin = atob(body), out = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) out[k] = bin.charCodeAt(k);
    return new Blob([out], { type: mime });
  }
  return new Blob([decodeURIComponent(body)], { type: mime });
};
PZ.cleanXml = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
PZ.esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
PZ.safeColor = (c) => (typeof c === "string" && /^[#\w\s.,%()/-]{1,80}$/.test(c) ? c : "");
PZ.opts = (o) => Object.assign({}, PZ.defaults, o || {});
PZ.abortCheck = (signal) => {
  if (signal && signal.aborted) throw new DOMException("Capture cancelled.", "AbortError");
};
PZ.fmtBytes = (n) => (n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB" : (n / 1048576).toFixed(n < 10485760 ? 2 : 1) + " MB");

/* Warnings are counted by message so the studio can list them without flooding. */
PZ.makeWarn = (map) => (msg) => map.set(msg, (map.get(msg) || 0) + 1);
