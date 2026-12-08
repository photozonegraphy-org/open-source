(function(){
/*!
 * PhotoZone SVG Capture. MIT License. https://github.com/photozonegraphy-org/open-source
 * Turns any part of a rendered web page into a faithful SVG, then into PNG, JPG or WebP.
 */
const PZ = (globalThis.PhotoZoneSvgCapture = globalThis.PhotoZoneSvgCapture || {});
PZ.version = "1.0.1";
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

/* Computed style capture. Only the properties that differ from the element's default or from its parent's inherited value are written, then identical rule sets share one class. */
PZ.INHERITED = /^(color|cursor|direction|font(-(family|size|style|weight|stretch|kerning|feature-settings|variation-settings|optical-sizing|size-adjust|synthesis.*|variant.*|palette|language-override|width))?|letter-spacing|line-height|list-style(-.*)?|orphans|widows|quotes|tab-size|text-(align|align-last|indent|justify|shadow|transform|rendering|size-adjust|underline-position|underline-offset|decoration-skip-ink|emphasis.*|wrap.*|spacing-trim|autospace)|white-space(-collapse)?|word-(break|spacing)|overflow-wrap|hyphens|hyphenate-.*|line-break|visibility|writing-mode|text-orientation|-webkit-(text-fill-color|text-stroke.*|font-smoothing|locale|text-security|rtl-ordering)|caret-color|color-scheme|border-collapse|border-spacing|empty-cells|caption-side|fill.*|stroke.*|paint-order|shape-rendering|color-interpolation.*|image-rendering|forced-color-adjust|print-color-adjust|ruby-position|hanging-punctuation|math-.*)$/;
PZ.FORM_TAGS = /^(input|select|textarea|button|optgroup|option)$/;
PZ.SKIP = /^(d|x|y|cx|cy|r|rx|ry|animation.*|transition.*|-webkit-transition.*|-webkit-animation.*|cursor|pointer-events|user-select|-webkit-user-select|-webkit-user-drag|-webkit-user-modify|scroll-.*|overscroll-.*|will-change|view-transition-.*|anchor-.*|position-anchor|position-area|position-try.*|position-visibility|caret-color|-webkit-tap-highlight-color|-webkit-app-region|container(-.*)?|counter-.*|timeline-scope|scroll-timeline.*|view-timeline.*|interactivity|interest-.*|speak.*|touch-action|resize|zoom|content|-webkit-highlight|-webkit-print-color-adjust|app-region)$|(^|-)(block|inline)(-|$)|^border-(start|end)-(start|end)-radius$/;
PZ.URL_PROPS = /^(background-image|mask-image|-webkit-mask-image|mask-border-source|-webkit-mask-box-image-source|border-image-source|list-style-image|shape-outside|-webkit-box-reflect)$/;
PZ.REF_PROPS = /^(filter|clip-path|mask|-webkit-mask|fill|stroke|marker-.*|backdrop-filter)$/;

PZ.createStyleContext = function (topDoc, resources, warn) {
  const frame = topDoc.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "all:initial!important;position:fixed!important;left:-99999px!important;top:0!important;width:300px!important;height:300px!important;border:0!important;visibility:hidden!important";
  (topDoc.body || topDoc.documentElement).appendChild(frame);
  const sdoc = frame.contentDocument;
  sdoc.open();
  sdoc.write("<!doctype html><html><head></head><body></body></html>");
  sdoc.close();
  const defaultCache = new Map(), classes = new Map(), placeholderRules = [];
  const refIds = new Set();
  let n = 0;

  function defaultsFor(tag, ns) {
    const key = (ns === PZ.NS.svg ? "svg:" : "") + tag;
    let d = defaultCache.get(key);
    if (d) return d;
    const el = ns === PZ.NS.svg ? sdoc.createElementNS(ns, tag) : sdoc.createElement(tag);
    sdoc.body.appendChild(el);
    const cs = sdoc.defaultView.getComputedStyle(el);
    d = new Map();
    for (let i = 0; i < cs.length; i++) d.set(cs[i], cs.getPropertyValue(cs[i]));
    el.remove();
    defaultCache.set(key, d);
    return d;
  }

  function decl(cs, parentCs, tag, extra, ns) {
    const def = defaultsFor(tag, ns), out = [];
    for (let i = 0; i < cs.length; i++) {
      const p = cs[i];
      if (PZ.SKIP.test(p)) continue;
      let v = cs.getPropertyValue(p);
      if (extra && p in extra) v = extra[p];
      if (parentCs && PZ.INHERITED.test(p) && !PZ.FORM_TAGS.test(tag)) {
        if (v === parentCs.getPropertyValue(p)) continue;
      } else if (def.get(p) === v) continue;
      if (!v) continue;
      if (PZ.URL_PROPS.test(p) && v.includes("url(")) v = v.replace(/url\(\s*(["']?)(.*?)\1\s*\)/g, (m, q, u) => (u.startsWith("#") ? (refIds.add(u.slice(1)), m) : u.startsWith("data:") ? m : "url(" + resources.token(u) + ")"));
      else if (PZ.REF_PROPS.test(p) && v.includes("url(")) v = v.replace(/url\(\s*["']?[^"')]*#([^"')]+)["']?\s*\)/g, (m, id) => (refIds.add(id), "url(#" + id + ")"));
      out.push(p + ":" + v);
    }
    if (extra) for (const p of Object.keys(extra)) if (!cs.getPropertyValue(p) && !out.some((x) => x.startsWith(p + ":"))) out.push(p + ":" + extra[p]);
    return out.join(";");
  }

  /* Returns a class name for the declaration list of an element or pseudo element. */
  function classFor(cs, parentCs, tag, extra, placeholderCs, ns, markerCs) {
    let d = decl(cs, parentCs, tag, extra, ns);
    if (placeholderCs) {
      const h = [];
      for (const p of ["color", "opacity", "font-style", "font-weight", "letter-spacing", "text-transform", "-webkit-text-fill-color"]) {
        const v = placeholderCs.getPropertyValue(p);
        if (v) h.push(p + ":" + v);
      }
      d += "\u0002" + h.join(";");
    }
    if (markerCs) {
      const h = [];
      for (const p of ["color", "font-weight", "font-size", "font-family", "font-style"]) {
        const v = markerCs.getPropertyValue(p);
        if (v && v !== cs.getPropertyValue(p)) h.push(p + ":" + v);
      }
      if (h.length) d += "\u0003" + h.join(";");
    }
    if (!d) return "";
    let c = classes.get(d);
    if (!c) classes.set(d, (c = "z" + (++n).toString(36)));
    return c;
  }

  function css() {
    const out = [];
    for (const [d, c] of classes) {
      const [pre, mk] = d.split("\u0003"), [base, ph] = pre.split("\u0002");
      if (mk) out.push("." + c + " li::marker,." + c + "::marker{" + mk + "}");
      if (base) out.push("." + c + "{" + base + "}");
      if (ph) out.push("." + c + "::placeholder{" + ph + "}");
    }
    return out.join("\n");
  }

  function dispose() {
    frame.remove();
  }
  return { classFor, css, dispose, refIds, defaultsFor, sdoc };
};

/* Fetching and embedding images and fonts. Everything ends up as data URLs so the SVG is a single self-contained file. */
PZ.BLANK_GIF = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

PZ.sniff = function (bytes) {
  const h = (i, s) => s.split("").every((c, k) => bytes[i + k] === c.charCodeAt(0));
  if (bytes[0] === 0x89 && h(1, "PNG")) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (h(0, "GIF8")) return "image/gif";
  if (h(0, "RIFF") && h(8, "WEBP")) return "image/webp";
  if (h(4, "ftypavif") || h(4, "ftypavis")) return "image/avif";
  if (h(0, "wOF2")) return "font/woff2";
  if (h(0, "wOFF")) return "font/woff";
  if (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0) return "font/ttf";
  if (h(0, "OTTO")) return "font/otf";
  const head = new TextDecoder().decode(bytes.subarray(0, 400)).trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "image/svg+xml";
  return "";
};

PZ.createResources = function (o, warn, signal) {
  const tokens = new Map(), byToken = new Map(), cache = new Map(), queue = [];
  let active = 0, count = 0, bytes = 0;
  const LIMIT = 8;
  function run(fn) {
    return new Promise((ok, no) => {
      queue.push(() => fn().then(ok, no));
      pump();
    });
  }
  function pump() {
    while (active < LIMIT && queue.length) {
      active++;
      queue.shift()().finally(() => {
        active--;
        pump();
      });
    }
  }
  async function download(url, kind) {
    if (url.startsWith("data:")) return PZ.dataURLToBlob(url);
    let blob = null;
    try {
      const res = await fetch(url, { cache: "force-cache", referrerPolicy: "no-referrer", signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(15000)].filter(Boolean)) : signal });
      if (res.ok) blob = await res.blob();
    } catch (e) {
      if (signal && signal.aborted) throw e;
    }
    if (!blob && typeof o.fetchResource === "function") {
      try {
        const r = await o.fetchResource(url, kind);
        if (r) blob = r instanceof Blob ? r : r.dataURL ? PZ.dataURLToBlob(r.dataURL) : new Blob([r.bytes], { type: r.type || "" });
      } catch (e) {}
    }
    if (blob && blob.size > 40e6) return null;
    return blob;
  }
  async function toData(blob, kind, url) {
    let type = (blob.type || "").split(";")[0].toLowerCase();
    if (!type || type === "application/octet-stream" || type === "binary/octet-stream" || type === "text/plain") {
      const head = new Uint8Array(await blob.slice(0, 512).arrayBuffer());
      type = PZ.sniff(head) || type || "application/octet-stream";
    }
    if (kind === "image" && /^image\/(png|jpeg|webp|avif)$/.test(type) && o.images === "optimize") {
      const smaller = await shrink(blob, type);
      if (smaller) {
        blob = smaller;
        type = smaller.type;
      }
    }
    const data = await PZ.blobToDataURL(blob);
    return { dataURL: data.replace(/^data:[^;,]*/, "data:" + type), type, size: blob.size };
  }
  async function shrink(blob, type) {
    try {
      const bmp = await createImageBitmap(blob), edge = Math.max(bmp.width, bmp.height), max = o.imageMaxEdge || 2400;
      if (edge <= max && blob.size < 150000) {
        bmp.close();
        return null;
      }
      const k = Math.min(1, max / edge), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(bmp, 0, 0, w, h);
      bmp.close();
      const out = await new Promise((r) => c.toBlob(r, type === "image/jpeg" ? "image/jpeg" : "image/webp", o.imageQuality || 0.86));
      return out && out.size < blob.size * 0.95 ? out : null;
    } catch (e) {
      return null;
    }
  }
  async function get(url, kind = "image") {
    if (o.images === "none" && kind === "image") return { dataURL: PZ.BLANK_GIF, type: "image/gif", size: 0, blank: true };
    const key = kind + "|" + url;
    if (!cache.has(key))
      cache.set(
        key,
        run(async () => {
          PZ.abortCheck(signal);
          try {
            const blob = await download(url, kind);
            if (!blob) return null;
            const r = await toData(blob, kind, url);
            count++;
            bytes += r.size;
            return r;
          } catch (e) {
            if (e && e.name === "AbortError") throw e;
            return null;
          }
        }),
      );
    return cache.get(key);
  }
  /* Text resources (cross-origin stylesheets for font discovery). */
  async function text(url) {
    try {
      const blob = await download(url, "text");
      return blob ? await blob.text() : null;
    } catch (e) {
      return null;
    }
  }
  function token(url) {
    let t = tokens.get(url);
    if (!t) {
      t = "\u0001R" + tokens.size.toString(36) + "\u0001";
      tokens.set(url, t);
      byToken.set(t, url);
    }
    return t;
  }
  const resolved = new Map();
  async function resolveTokens() {
    const urls = [...tokens.keys()];
    await Promise.all(
      urls.map(async (u) => {
        const r = await get(u, "image");
        resolved.set(tokens.get(u), r ? r.dataURL : null);
        if (!r) warn("Background or mask image could not be read and was kept as an external link");
      }),
    );
  }
  const apply = (s) => s.replace(/\u0001R[0-9a-z]+\u0001/g, (t) => resolved.get(t) || byToken.get(t) || "");
  return { get, text, token, resolveTokens, apply, stats: () => ({ images: count, imageBytes: bytes }) };
};

/* ---------- fonts ---------- */
PZ.unquote = (s) => String(s).trim().replace(/^["']|["']$/g, "").trim();
PZ.weightRange = function (w) {
  w = String(w || "400").trim().toLowerCase();
  if (w === "normal") return [400, 400];
  if (w === "bold") return [700, 700];
  const m = w.match(/^(\d+)(?:\s+(\d+))?$/);
  return m ? [+m[1], +(m[2] || m[1])] : [400, 400];
};
PZ.rangeHits = function (ur, chars) {
  if (!ur) return true;
  return ur.split(",").some((part) => {
    const m = part.trim().match(/^U\+([0-9a-f?]+)(?:-([0-9a-f]+))?$/i);
    if (!m) return true;
    let a, b;
    if (m[1].includes("?")) {
      a = parseInt(m[1].replace(/\?/g, "0"), 16);
      b = parseInt(m[1].replace(/\?/g, "f"), 16);
    } else {
      a = parseInt(m[1], 16);
      b = m[2] ? parseInt(m[2], 16) : a;
    }
    for (const c of chars) if (c >= a && c <= b) return true;
    return false;
  });
};

PZ.parseFontFaces = function (text, base) {
  const out = [], re = /@font-face\s*\{([^}]*)\}/gi;
  let m;
  while ((m = re.exec(text))) {
    const props = {};
    for (const part of m[1].split(/;(?![^(]*\))/)) {
      const i = part.indexOf(":");
      if (i > 0) props[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
    }
    if (props["font-family"] && props.src) out.push({ family: PZ.unquote(props["font-family"]), src: props.src, weight: props["font-weight"], style: props["font-style"], stretch: props["font-stretch"], range: props["unicode-range"], base });
  }
  return out;
};

PZ.collectFaceRules = async function (doc, res, warn) {
  const faces = [], seen = new Set();
  async function walkSheet(sheet, depth) {
    if (!sheet || seen.has(sheet)) return;
    seen.add(sheet);
    let rules = null;
    try {
      rules = sheet.cssRules;
    } catch (e) {}
    const base = sheet.href || doc.baseURI;
    if (!rules) {
      if (sheet.href && depth < 3) {
        const css = await res.text(sheet.href);
        if (css) await walkText(css, sheet.href, depth + 1);
        else warn("A cross-origin stylesheet could not be read, so its fonts may be missing");
      }
      return;
    }
    for (const r of rules) await walkRule(r, base, depth);
  }
  async function walkRule(r, base, depth) {
    if (r.type === 5 || (r.constructor && r.constructor.name === "CSSFontFaceRule")) {
      const st = r.style;
      faces.push({ family: PZ.unquote(st.getPropertyValue("font-family")), src: st.getPropertyValue("src"), weight: st.getPropertyValue("font-weight"), style: st.getPropertyValue("font-style"), stretch: st.getPropertyValue("font-stretch"), range: st.getPropertyValue("unicode-range"), base: (r.parentStyleSheet && r.parentStyleSheet.href) || base });
    } else if (r.type === 3 && r.styleSheet) await walkSheet(r.styleSheet, depth + 1);
    else if (r.cssRules && (r.type === 4 || r.type === 12 || r.constructor.name === "CSSLayerBlockRule")) {
      if (r.type === 4 && r.media && !doc.defaultView.matchMedia(r.media.mediaText).matches) return;
      for (const c of r.cssRules) await walkRule(c, base, depth);
    }
  }
  async function walkText(css, href, depth) {
    faces.push(...PZ.parseFontFaces(css, href));
    const re = /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/gi;
    let m;
    while ((m = re.exec(css)) && depth < 3) {
      try {
        const u = new URL(m[1], href).href, sub = await res.text(u);
        if (sub) await walkText(sub, u, depth + 1);
      } catch (e) {}
    }
  }
  for (const s of doc.styleSheets) await walkSheet(s, 0);
  for (const s of doc.adoptedStyleSheets || []) await walkSheet(s, 0);
  return faces;
};

PZ.embedFonts = async function (doc, used, chars, res, warn) {
  const faces = await PZ.collectFaceRules(doc, res, warn), byFamily = new Map();
  for (const f of faces) {
    const k = f.family.toLowerCase();
    if (!byFamily.has(k)) byFamily.set(k, []);
    byFamily.get(k).push(f);
  }
  const chosen = new Set(), generic = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|fangsong|inherit|initial|unset)$/;
  const missing = new Set();
  for (const u of used.values()) {
    let firstMissing = null, hit = false;
    for (const fam of u.families) {
      if (generic.test(fam)) break;
      const list = byFamily.get(fam);
      if (!list) {
        if (!firstMissing) firstMissing = fam;
        continue;
      }
      hit = true;
      const wantItalic = /italic|oblique/.test(u.style);
      let pool = list.filter((f) => /italic|oblique/.test(f.style || "") === wantItalic);
      if (!pool.length) pool = list;
      let best = Infinity;
      const dist = (f) => {
        const [a, b] = PZ.weightRange(f.weight);
        return u.weight >= a && u.weight <= b ? 0 : Math.min(Math.abs(u.weight - a), Math.abs(u.weight - b));
      };
      for (const f of pool) best = Math.min(best, dist(f));
      for (const f of pool) if (dist(f) === best && PZ.rangeHits(f.range, chars)) chosen.add(f);
      break;
    }
    if (!hit && firstMissing) missing.add(firstMissing);
  }
  const rules = [];
  let total = 0;
  for (const f of chosen) {
    const entries = [...f.src.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)(?:\s*format\(\s*["']?([^"')]+)["']?\s*\))?/gi)].map((m) => ({ url: m[2], fmt: (m[3] || "").toLowerCase() }));
    const order = (e) => ({ woff2: 0, woff: 1, truetype: 2, opentype: 2, ttf: 2, otf: 2 }[e.fmt] ?? 3);
    entries.sort((a, b) => order(a) - order(b));
    let ok = null;
    for (const e of entries) {
      let abs;
      try {
        abs = e.url.startsWith("data:") ? e.url : new URL(e.url, f.base || doc.baseURI).href;
      } catch (err) {
        continue;
      }
      const r = await res.get(abs, "font");
      if (r) {
        const mime = { woff2: "font/woff2", woff: "font/woff", truetype: "font/ttf", opentype: "font/otf" }[e.fmt] || r.type || "font/woff2";
        ok = { data: r.dataURL.replace(/^data:[^;,]*/, "data:" + mime), fmt: e.fmt || mime.split("/")[1], size: r.size };
        break;
      }
    }
    if (!ok) {
      warn("A web font could not be downloaded: " + f.family);
      continue;
    }
    total += ok.size;
    rules.push("@font-face{font-family:" + JSON.stringify(f.family) + ";" + (f.style ? "font-style:" + f.style + ";" : "") + (f.weight ? "font-weight:" + f.weight + ";" : "") + (f.stretch && f.stretch !== "normal" ? "font-stretch:" + f.stretch + ";" : "") + (f.range ? "unicode-range:" + f.range + ";" : "") + "src:url(" + ok.data + ")" + (ok.fmt ? ' format("' + (ok.fmt === "ttf" ? "truetype" : ok.fmt === "otf" ? "opentype" : ok.fmt) + '")' : "") + "}");
  }
  for (const m of missing) if (!/^(-apple-system|blinkmacsystemfont|segoe ui|arial|helvetica|times new roman|georgia|courier new|verdana|tahoma|trebuchet ms|roboto|ubuntu|cantarell|menlo|consolas|monaco)$/.test(m)) warn("System font used, not embedded: " + m + ". Other computers will substitute it");
  return { css: rules.join("\n"), count: rules.length, bytes: total };
};

/* The exact engine. The page itself is the renderer: every element is cloned with its resolved styles, images and fonts are embedded,
   and the result is wrapped in an SVG foreignObject. Opening or rasterizing that SVG in a browser reproduces the page pixel for pixel. */
PZ.splitFamilies = (s) => String(s).split(/,(?=(?:[^"']|"[^"]*"|'[^']*')*$)/).map((x) => PZ.unquote(x).toLowerCase()).filter(Boolean);

PZ.resolveTarget = function (target, doc) {
  const win = doc.defaultView, de = doc.documentElement;
  if (target === "viewport") return { roots: [de], rect: { x: 0, y: 0, width: de.clientWidth || win.innerWidth, height: de.clientHeight || win.innerHeight }, canvas: true };
  if (target === "page") {
    const w = Math.ceil(Math.max(de.scrollWidth, doc.body ? doc.body.scrollWidth : 0, de.clientWidth)), h = Math.ceil(Math.max(de.scrollHeight, doc.body ? doc.body.scrollHeight : 0, de.clientHeight));
    return { roots: [de], rect: { x: -win.scrollX, y: -win.scrollY, width: w, height: h }, canvas: true };
  }
  if (target && typeof target === "object" && !target.nodeType && !Array.isArray(target) && "width" in target)
    return { roots: [de], rect: { x: target.x || 0, y: target.y || 0, width: target.width, height: target.height }, canvas: true };
  const list = (Array.isArray(target) ? target : [target]).filter((e) => e && e.nodeType === 1);
  if (!list.length) throw new Error("Nothing to capture. Pass an element, a list of elements, 'viewport', 'page' or a region.");
  const rs = list.map((e) => e.getBoundingClientRect()), x = Math.min(...rs.map((r) => r.left)), y = Math.min(...rs.map((r) => r.top));
  return { roots: list, rect: { x, y, width: Math.max(...rs.map((r) => r.right)) - x, height: Math.max(...rs.map((r) => r.bottom)) - y }, canvas: list.length === 1 && (list[0] === de || list[0] === doc.body) };
};

PZ.captureExact = async function (target, o, warn, signal) {
  const began = performance.now();
  const doc = (Array.isArray(target) ? target[0] : target) && (Array.isArray(target) ? target[0] : target).ownerDocument ? (Array.isArray(target) ? target[0] : target).ownerDocument : document;
  const win = doc.defaultView;
  const T = PZ.resolveTarget(target, doc);
  const rect = { x: T.rect.x, y: T.rect.y, width: Math.ceil(T.rect.width * 1000) / 1000, height: Math.ceil(T.rect.height * 1000) / 1000 };
  if (!(rect.width > 0 && rect.height > 0)) throw new Error("The selection has no visible area.");
  if (rect.width * rect.height > 2e8) throw new Error("The selection is too large. Capture a smaller area.");
  const progress = (stage, extra) => o.onProgress && o.onProgress(Object.assign({ stage }, extra));

  progress("fonts");
  if (doc.fonts && doc.fonts.status === "loading") await Promise.race([doc.fonts.ready, PZ.sleep(2500)]);
  await PZ.tick();
  PZ.abortCheck(signal);

  const res = PZ.createResources(o, warn, signal), st = PZ.createStyleContext(doc, res, warn);
  const used = new Map(), chars = new Set(), idsDone = new Set(), pendingJobs = [], svgDefs = [];
  let visits = 0, elements = 0;
  const X = PZ.NS.html, S = PZ.NS.svg;
  const mk = (tag) => doc.createElementNS(X, tag), mkS = (tag) => doc.createElementNS(S, tag);
  const gcs = (el, pe) => el.ownerDocument.defaultView.getComputedStyle(el, pe || null);
  const valid = (sel) => {
    if (!sel || !sel.trim()) return "";
    try {
      doc.createDocumentFragment().querySelector(sel);
      return sel;
    } catch (e) {
      warn("A CSS selector in the settings was invalid and ignored");
      return "";
    }
  };
  const redactSel = valid(o.redact), hideSel = valid(o.exclude);
  const SKIPTAGS = new Set(["script", "style", "link", "meta", "title", "head", "template", "noscript", "base", "source", "track", "param", "datalist", "map", "area"]);
  const TEXTUAL = /^(text|search|email|url|tel|number|date|datetime-local|month|week|time|password|)$/;

  function register(cs, text) {
    if (!text) return;
    const fam = PZ.splitFamilies(cs.fontFamily), w = parseInt(cs.fontWeight, 10) || 400, k = fam.join("|") + "|" + w + "|" + cs.fontStyle;
    if (!used.has(k)) used.set(k, { families: fam, weight: w, style: cs.fontStyle });
    for (const ch of text) chars.add(ch.codePointAt(0));
  }

  function attrsCopy(src, el, names) {
    for (const n of names) if (src.hasAttribute(n)) el.setAttribute(n, src.getAttribute(n));
  }

  /* Where does an absolutely positioned clone find its containing block? Mirrors the browser rule on the source tree. */
  const shifted = new WeakSet();
  function containingRect(src, rootEl) {
    let p = src.parentElement;
    while (p) {
      const c = gcs(p);
      if (p === rootEl || shifted.has(p) || c.position !== "static" || c.transform !== "none" || c.perspective !== "none" || (c.filter && c.filter !== "none") || /transform|filter|perspective/.test(c.willChange) || /paint|layout|strict|content/.test(c.contain)) {
        const r = p.getBoundingClientRect();
        return p === rootEl ? { left: r.left + p.clientLeft, top: r.top + p.clientTop, root: true } : { left: r.left + p.clientLeft, top: r.top + p.clientTop };
      }
      p = p.parentElement;
    }
    return { left: 0, top: 0 };
  }

  function pseudoParts(content) {
    const parts = [];
    const re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([a-z-]+\([^)]*\))|([a-z-]+)/gi;
    let m;
    while ((m = re.exec(content))) {
      if (m[1] !== undefined || m[2] !== undefined) parts.push({ text: (m[1] ?? m[2]).replace(/\\([0-9a-f]{1,6})\s?/gi, (a, h) => String.fromCodePoint(parseInt(h, 16) || 0xfffd)).replace(/\\(.)/g, "$1") });
      else if (m[3] && /^url\(/i.test(m[3])) {
        const u = m[3].replace(/^url\(\s*["']?|["']?\s*\)$/g, "");
        parts.push({ url: u });
      } else if (m[4] === "open-quote") parts.push({ text: "“" });
      else if (m[4] === "close-quote") parts.push({ text: "”" });
      else if (m[3] || m[4]) warn("Generated counter or function content was approximated");
    }
    return parts;
  }

  function addPseudo(src, cs, parent, which) {
    const pcs = gcs(src, which), content = pcs.content;
    if (!content || content === "none" || content === "normal" || pcs.display === "none") return;
    const parts = pseudoParts(content), span = mk("span");
    const cls = st.classFor(pcs, cs, "span", null);
    if (cls) span.setAttribute("class", cls);
    let any = false;
    for (const p of parts) {
      if (p.text !== undefined) {
        if (p.text) {
          span.append(doc.createTextNode(PZ.cleanXml(p.text)));
          register(pcs, p.text);
        }
        any = true;
      } else if (p.url) {
        const img = mk("img");
        pendingJobs.push(res.get(new URL(p.url, doc.baseURI).href, "image").then((r) => r && img.setAttribute("src", r.dataURL)));
        span.append(img);
        any = true;
      }
    }
    if (!any && !cls) return;
    if (which === "::before") parent.insertBefore(span, parent.firstChild);
    else parent.append(span);
  }

  function cloneSvgNode(src, parent, parentCs, forceShow, depth) {
    const tag = src.localName;
    if (/^(script|style|title|desc|metadata|animate|animateMotion|animateTransform|set|foreignObject)$/.test(tag) && tag !== "foreignObject") return;
    if (tag === "foreignObject") {
      const fo = mkS("foreignObject");
      for (const a of ["x", "y", "width", "height"]) if (src.hasAttribute(a)) fo.setAttribute(a, src.getAttribute(a));
      parent.append(fo);
      const cs = gcs(src);
      pendingJobs.push((async () => { for (const ch of src.childNodes) await visit(ch, fo, cs, null, null); })());
      return;
    }
    const cs = gcs(src);
    if (!forceShow && cs.display === "none") return;
    const el = mkS(tag);
    for (const a of src.attributes) {
      const n = a.name;
      if (/^on/i.test(n) || n === "class" || n === "style") continue;
      if ((n === "href" || n === "xlink:href") && /^\s*javascript:/i.test(a.value)) continue;
      if ((n === "href" || n === "xlink:href") && tag === "image" && !a.value.startsWith("data:") && !a.value.startsWith("#")) {
        const u = new URL(a.value, src.baseURI).href;
        pendingJobs.push(res.get(u, "image").then((r) => el.setAttribute("href", r ? r.dataURL : u)));
        continue;
      }
      if ((n === "href" || n === "xlink:href") && tag === "use" && !a.value.startsWith("#")) {
        useExternal(a.value, src, el);
        continue;
      }
      if (n === "href" || n === "xlink:href") {
        el.setAttribute("href", a.value);
        if (tag === "use") needId(a.value.slice(1), src);
        continue;
      }
      try {
        el.setAttributeNS(a.namespaceURI, n, a.value);
      } catch (e) {}
    }
    const cls = st.classFor(cs, parentCs, tag, null, null, S);
    if (cls) el.setAttribute("class", cls);
    parent.append(el);
    elements++;
    if (tag === "text" || tag === "tspan" || tag === "textPath") register(cs, src.textContent);
    for (const ch of src.childNodes) {
      if (ch.nodeType === 3) {
        if (/^(text|tspan|textPath|title)$/.test(tag)) el.append(doc.createTextNode(PZ.cleanXml(ch.data)));
      } else if (ch.nodeType === 1) cloneSvgNode(ch, el, cs, forceShow, (depth || 0) + 1);
    }
    if (el.getAttribute("id")) idsDone.add(el.getAttribute("id"));
  }
  const pendingIds = new Set();
  function needId(id, from) {
    if (id) pendingIds.add(id);
  }
  function useExternal(href, src, el) {
    try {
      const u = new URL(href, src.baseURI), id = u.hash.slice(1);
      u.hash = "";
      if (!id) return;
      if (u.href === doc.URL.split("#")[0]) {
        el.setAttribute("href", "#" + id);
        needId(id, src);
        return;
      }
      pendingJobs.push(
        res.text(u.href).then((txt) => {
          if (!txt) return warn("An external SVG sprite could not be read");
          const d = new DOMParser().parseFromString(txt, "image/svg+xml"), target = d.getElementById(id);
          if (!target) return;
          const nid = "pzx" + svgDefs.length + "_" + id;
          const copy = target.cloneNode(true);
          copy.setAttribute("id", nid);
          copy.querySelectorAll("script,foreignObject,style").forEach((n) => n.remove());
          copy.querySelectorAll("*").forEach((n) => [...n.attributes].forEach((a) => /^on/i.test(a.name) && n.removeAttribute(a.name)));
          svgDefs.push(new XMLSerializer().serializeToString(copy));
          el.setAttribute("href", "#" + nid);
        }),
      );
    } catch (e) {}
  }

  function cloneSvgRoot(src, parent, parentCs, cs, extra) {
    const el = mkS("svg");
    for (const a of src.attributes) {
      if (/^on/i.test(a.name) || a.name === "class" || a.name === "style") continue;
      if (a.name.startsWith("xmlns")) continue;
      try {
        el.setAttributeNS(a.namespaceURI, a.name, a.value);
      } catch (e) {}
    }
    const cls = st.classFor(cs, parentCs, "svg", extra, null, S);
    if (cls) el.setAttribute("class", cls);
    parent.append(el);
    elements++;
    if (src.hasAttribute("id")) idsDone.add(src.getAttribute("id"));
    for (const ch of src.childNodes) {
      if (ch.nodeType === 1) cloneSvgNode(ch, el, cs, false, 1);
    }
  }

  /* Text that sits on one line in the page must stay on one line in the SVG, even when another machine measures a glyph a fraction wider. */
  function singleLine(src, cs) {
    if (cs.display === "none" || cs.display === "contents" || cs.whiteSpace !== "normal" || PZ.FORM_TAGS.test(src.localName) || src.namespaceURI !== X) return false;
    let has = false;
    for (const c of src.children) {
      if (c.localName === "br" || gcs(c).display !== "inline") return false;
    }
    const w = src.ownerDocument.createTreeWalker(src, 4);
    const range = src.ownerDocument.createRange();
    let top = null, n = 0;
    while (w.nextNode()) {
      const t = w.currentNode;
      if (!t.data.trim()) continue;
      if ((n += t.data.length) > 240) return false;
      has = true;
      range.selectNodeContents(t);
      for (const q of range.getClientRects()) {
        if (!q.width) continue;
        if (top === null) top = q.top;
        else if (Math.abs(q.top - top) > 3) return false;
      }
    }
    return has && top !== null;
  }

  function* flat(nodes) {
    for (const n of nodes) {
      if (n.nodeType === 1 && n.localName === "slot" && n.assignedNodes) {
        const a = n.assignedNodes({ flatten: true });
        yield* a.length ? a : flat(n.childNodes);
      } else yield n;
    }
  }

  async function visit(src, parent, parentCs, shift, rootInfo) {
    if (src.nodeType === 3) {
      const d = PZ.cleanXml(src.data);
      if (!d) return;
      parent.append(doc.createTextNode(d));
      if (/\S/.test(d) && parentCs) register(parentCs, d);
      return;
    }
    if (src.nodeType !== 1) return;
    const tag = src.localName;
    if (SKIPTAGS.has(tag) || src.hasAttribute("data-pz-capture-ui")) return;
    if (src.namespaceURI === S && tag !== "svg") return;
    const cs = gcs(src);
    if (cs.display === "none") return;
    if (++visits > o.maxElements) throw new Error("This page is very large. Capture a smaller area or raise maxElements.");
    if (visits % 250 === 0) {
      progress("clone", { elements: visits });
      await PZ.tick();
      PZ.abortCheck(signal);
    }
    const r = src.getBoundingClientRect(), extra = {};
    if (cs.contentVisibility && cs.contentVisibility !== "visible") extra["content-visibility"] = "visible";
    const pos = cs.position;
    const hidden = (hideSel && src.matches(hideSel)) || (o.hideFixed && (pos === "fixed" || pos === "sticky"));
    const redacted = !!(redactSel && src.matches(redactSel));
    if (rootInfo && rootInfo.root) {
      Object.assign(extra, { position: "absolute", left: PZ.fmt(rootInfo.x) + "px", top: PZ.fmt(rootInfo.y) + "px", right: "auto", bottom: "auto", "margin-top": "0px", "margin-left": "0px", "margin-right": "0px", "margin-bottom": "0px", "box-sizing": "border-box", width: PZ.fmt(r.width) + "px", height: PZ.fmt(r.height) + "px", "min-width": "0px", "min-height": "0px", "max-width": "none", "max-height": "none" });
      if (cs.display === "inline" || cs.display === "contents" || cs.display === "inline-block") extra.display = "block";
      if (tag === "html") extra["overflow"] = "hidden";
    } else if (pos === "fixed") {
      const cb = containingRect(src, rootInfo && rootInfo.rootEl);
      Object.assign(extra, { position: "absolute", left: PZ.fmt(r.left - cb.left - (parseFloat(cs.marginLeft) || 0)) + "px", top: PZ.fmt(r.top - cb.top - (parseFloat(cs.marginTop) || 0)) + "px", right: "auto", bottom: "auto" });
    } else if (pos === "sticky") {
      const keep = [src.style.getPropertyValue("position"), src.style.getPropertyPriority("position")];
      const sides = ["top", "left", "right", "bottom"].map((k) => [k, src.style.getPropertyValue(k), src.style.getPropertyPriority(k)]);
      src.style.setProperty("position", "relative", "important");
      for (const [k] of sides) src.style.setProperty(k, "auto", "important");
      const n = src.getBoundingClientRect();
      for (const [k, v, pr] of sides) v ? src.style.setProperty(k, v, pr) : src.style.removeProperty(k);
      if (keep[0]) src.style.setProperty("position", keep[0], keep[1]);
      else src.style.removeProperty("position");
      Object.assign(extra, { position: "relative", top: PZ.fmt(r.top - n.top) + "px", left: PZ.fmt(r.left - n.left) + "px", right: "auto", bottom: "auto" });
    }
    if (shift && pos !== "fixed" && !(rootInfo && rootInfo.root)) {
      shifted.add(src);
      extra.transform = "translate(" + -shift.x + "px," + -shift.y + "px)" + (cs.transform && cs.transform !== "none" ? " " + cs.transform : "");
    }

    if (tag === "svg" && src.namespaceURI === S) {
      elements++;
      if (hidden) return;
      cloneSvgRoot(src, parent, parentCs, cs, extra);
      return;
    }
    const outTag = tag === "html" || tag === "body" || tag === "iframe" || tag === "frame" ? "div" : tag === "canvas" || tag === "video" ? "img" : tag;
    const el = mk(outTag);
    elements++;
    const styleTag = el.localName;
    let placeholderCs = null;
    if ((tag === "input" || tag === "textarea") && src.getAttribute("placeholder")) placeholderCs = gcs(src, "::placeholder");
    if (/(auto|scroll)/.test(cs.overflowX)) extra["overflow-x"] = "hidden";
    if (/(auto|scroll)/.test(cs.overflowY)) extra["overflow-y"] = "hidden";
    if (!hidden && !redacted && singleLine(src, cs)) extra["text-wrap-mode"] = "nowrap";
    if (hidden) extra.visibility = "hidden";
    if (redacted) Object.assign(extra, { "background-color": "#e4e7ec", "background-image": "none", color: "transparent", "border-color": "#e4e7ec", "box-shadow": "none", "text-shadow": "none", display: cs.display === "inline" ? "inline-block" : cs.display, width: PZ.fmt(r.width) + "px", height: PZ.fmt(r.height) + "px" });
    const markerCs = cs.display === "list-item" && cs.listStyleType !== "none" ? gcs(src, "::marker") : null;
    const cls = st.classFor(cs, rootInfo && rootInfo.root ? null : parentCs, styleTag, extra, placeholderCs, undefined, markerCs);
    if (cls) el.setAttribute("class", cls);
    parent.append(el);
    if (hidden || redacted) {
      if (redacted) warn("Private content replaced by a blank box");
      return;
    }

    /* replaced and special elements */
    if (tag === "img") {
      attrsCopy(src, el, ["alt", "width", "height"]);
      const url = src.currentSrc || src.src;
      if (url && !/^about:/.test(url)) {
        pendingJobs.push(
          res.get(url, "image").then((got) => {
            if (got) return el.setAttribute("src", got.dataURL);
            try {
              if (src.complete && src.naturalWidth) {
                const c = doc.createElement("canvas");
                c.width = src.naturalWidth;
                c.height = src.naturalHeight;
                c.getContext("2d").drawImage(src, 0, 0);
                return el.setAttribute("src", c.toDataURL("image/png"));
              }
            } catch (e) {}
            el.setAttribute("src", url);
            warn("An image could not be read and was kept as an external link");
          }),
        );
      }
      return;
    }
    if (tag === "canvas") {
      try {
        el.setAttribute("src", src.toDataURL("image/png"));
      } catch (e) {
        warn("A canvas could not be read (cross-origin pixels)");
      }
      return;
    }
    if (tag === "video") {
      try {
        const c = doc.createElement("canvas");
        c.width = src.videoWidth || r.width;
        c.height = src.videoHeight || r.height;
        if (src.readyState < 2) throw new Error("no frame");
        c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
        el.setAttribute("src", c.toDataURL("image/png"));
      } catch (e) {
        if (src.poster) pendingJobs.push(res.get(new URL(src.poster, doc.baseURI).href, "image").then((g) => g && el.setAttribute("src", g.dataURL)));
        else warn("A video frame could not be read");
      }
      return;
    }
    if (tag === "audio") return;
    if (tag === "iframe" || tag === "frame") {
      let inner = null;
      try {
        inner = src.contentDocument;
      } catch (e) {}
      if (!inner || !inner.documentElement) {
        warn("A cross-origin frame was replaced by an empty box");
        return;
      }
      const w = inner.defaultView, bodyBg = gcs(inner.documentElement).backgroundColor;
      const holder = mk("div");
      holder.setAttribute("style", "position:absolute;left:0;top:0;width:" + PZ.fmt(src.clientWidth) + "px;height:" + PZ.fmt(src.clientHeight) + "px;overflow:hidden;background:" + (PZ.safeColor(bodyBg) || "#fff"));
      el.setAttribute("style", "position:relative;overflow:hidden");
      el.append(holder);
      const ir = inner.documentElement.getBoundingClientRect();
      await visit(inner.documentElement, holder, null, null, { root: true, x: ir.left, y: ir.top, rootEl: inner.documentElement });
      return;
    }
    if (tag === "object" || tag === "embed") {
      warn("An embedded object was left empty");
      return;
    }
    if (tag === "input") {
      const type = (src.getAttribute("type") || "text").toLowerCase();
      if (type === "hidden") return el.remove();
      attrsCopy(src, el, ["placeholder", "min", "max", "step"]);
      el.setAttribute("type", type);
      if (type === "checkbox" || type === "radio") {
        if (src.checked) el.setAttribute("checked", "");
        if (src.indeterminate) warn("Indeterminate checkbox shown as unchecked");
      } else if (type === "file") {
        /* nothing: file inputs have no readable value */
      } else if (type === "image" || type === "button" || type === "submit" || type === "reset") {
        el.setAttribute("value", src.value || "");
        register(cs, src.value || "");
      } else if (src.value) {
        const maskIt = type === "password" || (o.mask === "values" && TEXTUAL.test(type));
        if (maskIt) {
          el.setAttribute("type", "text");
          el.setAttribute("value", "•".repeat(Math.min(src.value.length, 64)));
          register(cs, "•");
        } else {
          el.setAttribute("value", src.value);
          register(cs, src.value);
        }
      }
      if (src.getAttribute("placeholder")) register(placeholderCs || cs, src.getAttribute("placeholder"));
      el.setAttribute("readonly", "");
      return;
    }
    if (tag === "textarea") {
      const v = o.mask === "values" ? "•".repeat(Math.min(src.value.length, 400)).replace(/(.{40})/g, "$1\n") : src.value;
      el.append(doc.createTextNode(PZ.cleanXml(src.value ? v : "")));
      attrsCopy(src, el, ["placeholder"]);
      el.setAttribute("readonly", "");
      register(cs, v);
      if (src.getAttribute("placeholder")) register(placeholderCs || cs, src.getAttribute("placeholder"));
      return;
    }
    if (tag === "select") {
      const multi = src.multiple || src.size > 1;
      for (const opt of src.options) {
        if (!multi && !opt.selected) continue;
        const oe = mk("option");
        oe.append(doc.createTextNode(PZ.cleanXml(opt.label || opt.text)));
        if (opt.selected) oe.setAttribute("selected", "");
        el.append(oe);
        register(cs, opt.label || opt.text);
      }
      if (multi) el.setAttribute("multiple", "");
      return;
    }
    if (tag === "details" && src.open) el.setAttribute("open", "");
    if (tag === "li" && src.hasAttribute("value")) el.setAttribute("value", src.getAttribute("value"));
    if (tag === "ol") attrsCopy(src, el, ["start", "reversed", "type"]);
    if (tag === "td" || tag === "th") attrsCopy(src, el, ["colspan", "rowspan"]);
    if (tag === "col" || tag === "colgroup") attrsCopy(src, el, ["span"]);
    if (tag === "meter" || tag === "progress") attrsCopy(src, el, ["value", "max", "min", "low", "high", "optimum"]);
    if (tag === "option") return;
    if (tag === "a" && src.hasAttribute("href")) {
      /* links stay readable but inert */
    }
    const dir = src.getAttribute("dir");
    if (dir) el.setAttribute("dir", dir);

    if (o.pseudo) addPseudo(src, cs, el, "::before");
    const sx = src.scrollLeft, sy = src.scrollTop, scrolled = (sx || sy) && /(auto|scroll|hidden|clip)/.test(cs.overflowX + cs.overflowY) ? { x: sx, y: sy } : null;
    const kids = flat(src.shadowRoot ? src.shadowRoot.childNodes : src.childNodes);
    for (const ch of kids) await visit(ch, el, cs, scrolled, rootInfo && rootInfo.root ? { rootEl: rootInfo.rootEl } : rootInfo);
    if (o.pseudo) addPseudo(src, cs, el, "::after");
  }

  /* Canvas background for page-level captures */
  const canvasBg = () => {
    if (o.background === "transparent") return "transparent";
    if (o.background && o.background !== "auto") return PZ.safeColor(o.background) || "transparent";
    const clear = (c) => !c || c === "transparent" || /rgba\(.*,\s*0\)$/.test(c);
    const de = gcs(doc.documentElement).backgroundColor, bd = doc.body ? gcs(doc.body).backgroundColor : "";
    if (!clear(de)) return de;
    if (!clear(bd)) return bd;
    return T.canvas ? "#ffffff" : "transparent";
  };

  progress("clone", { elements: 0 });
  const wrap = mk("div");
  wrap.setAttribute("style", "position:relative;overflow:hidden;width:" + PZ.fmt(rect.width) + "px;height:" + PZ.fmt(rect.height) + "px;background:" + canvasBg());
  try {
    for (const rootEl of T.roots) {
      const rr = rootEl.getBoundingClientRect();
      await visit(rootEl, wrap, null, null, { root: true, x: rr.left - rect.x, y: rr.top - rect.y, rootEl });
    }
    await Promise.all(pendingJobs);
    PZ.abortCheck(signal);

    /* referenced SVG definitions that live outside the cloned subtree (sprites, shared gradients, filters) */
    for (const id of [...pendingIds, ...st.refIds]) {
      if (idsDone.has(id)) continue;
      idsDone.add(id);
      const t = doc.getElementById(id);
      if (!t || t.namespaceURI !== S) continue;
      const holder = mkS("g");
      cloneSvgNode(t, holder, null, true, 0);
      if (holder.firstChild) svgDefs.push(new XMLSerializer().serializeToString(holder.firstChild));
    }
    await Promise.all(pendingJobs);

    progress("resources");
    await res.resolveTokens();
    let fontCss = "", fontInfo = { count: 0, bytes: 0 };
    if (o.fonts === "embed") {
      const f = await PZ.embedFonts(doc, used, chars, res, warn);
      fontCss = f.css;
      fontInfo = f;
    }
    const classCss = res.apply(st.css());
    const cdata = (s) => "<![CDATA[" + s.replace(/\]\]>/g, "]]]]><![CDATA[>") + "]]>";
    const body = new XMLSerializer().serializeToString(wrap);
    const W = PZ.fmt(rect.width), H = PZ.fmt(rect.height);
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" data-generator="PhotoZone SVG Capture ' + PZ.version + '">' +
      "<defs><style>" + cdata(fontCss + "\n" + classCss) + "</style>" + svgDefs.join("") + "</defs>" +
      '<foreignObject x="0" y="0" width="' + W + '" height="' + H + '">' + res.apply(body) + "</foreignObject></svg>";
    const rs = res.stats();
    return { svg, width: rect.width, height: rect.height, stats: { engine: "exact", elements, ms: Math.round(performance.now() - began), bytes: svg.length, fonts: fontInfo.count, fontBytes: fontInfo.bytes, images: rs.images, imageBytes: rs.imageBytes } };
  } finally {
    st.dispose();
  }
};

/* Presentation: padding, background, rounded corners, shadow, browser frame and a fixed canvas, all as plain SVG so PNG, JPG and WebP exports match the SVG. */
PZ.composeDefaults = { frame: "none", padding: 0, radius: 0, shadow: false, background: "transparent", colorA: "#e8eef7", colorB: "#f5f1ea", angle: 135, canvas: "auto", canvasWidth: 1200, canvasHeight: 630, title: "" };

PZ.compose = function (cap, options) {
  const c = Object.assign({}, PZ.composeDefaults, options || {});
  const plain = c.frame === "none" && !c.padding && !c.radius && !c.shadow && c.background === "transparent" && c.canvas === "auto";
  if (plain) return { svg: cap.svg, width: cap.width, height: cap.height };
  const ok = (v) => PZ.safeColor(v) || "#ffffff", num = (v, d, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(+v) ? +v : d));
  const w = cap.width, h = cap.height, pad = num(c.padding, 0, 0, 800), rad = num(c.radius, 0, 0, 400);
  const bar = c.frame === "browser" || c.frame === "window" ? 40 : 0;
  const boxW = w, boxH = h + bar, totalW = boxW + pad * 2, totalH = boxH + pad * 2;
  let W = totalW, H = totalH, k = 1;
  if (c.canvas === "fixed") {
    W = num(c.canvasWidth, 1200, 16, 8000);
    H = num(c.canvasHeight, 630, 16, 8000);
    k = Math.min(W / totalW, H / totalH);
  }
  const ox = (W - totalW * k) / 2, oy = (H - totalH * k) / 2;
  const inner = cap.svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const f = PZ.fmt, out = [];
  out.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + f(W) + '" height="' + f(H) + '" viewBox="0 0 ' + f(W) + " " + f(H) + '" data-generator="PhotoZone SVG Capture ' + PZ.version + '">');
  out.push("<defs>");
  if (c.background === "linear" || c.background === "radial") {
    if (c.background === "linear") {
      const a = (num(c.angle, 135, 0, 360) * Math.PI) / 180, dx = Math.sin(a) / 2, dy = -Math.cos(a) / 2;
      out.push('<linearGradient id="pzbg" x1="' + f(0.5 - dx) + '" y1="' + f(0.5 - dy) + '" x2="' + f(0.5 + dx) + '" y2="' + f(0.5 + dy) + '">');
    } else out.push('<radialGradient id="pzbg" cx="50%" cy="50%" r="75%">');
    out.push('<stop offset="0" stop-color="' + ok(c.colorA) + '"/><stop offset="1" stop-color="' + ok(c.colorB) + '"/></' + (c.background === "linear" ? "linearGradient" : "radialGradient") + ">");
  }
  out.push('<clipPath id="pzclip"><rect x="0" y="0" width="' + f(boxW) + '" height="' + f(boxH) + '" rx="' + f(rad) + '"/></clipPath>');
  if (c.shadow) out.push('<filter id="pzsh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="' + f(Math.max(6, pad / 5)) + '" stdDeviation="' + f(Math.max(10, pad / 3)) + '" flood-color="#0a1020" flood-opacity="0.28"/></filter>');
  out.push("</defs>");
  if (c.background === "solid") out.push('<rect width="100%" height="100%" fill="' + ok(c.colorA) + '"/>');
  else if (c.background === "linear" || c.background === "radial") out.push('<rect width="100%" height="100%" fill="url(#pzbg)"/>');
  else if (c.background === "white") out.push('<rect width="100%" height="100%" fill="#ffffff"/>');
  out.push('<g transform="translate(' + f(ox + pad * k) + " " + f(oy + pad * k) + ") scale(" + f(k) + ')">');
  if (c.shadow) out.push('<rect width="' + f(boxW) + '" height="' + f(boxH) + '" rx="' + f(rad) + '" fill="#ffffff" filter="url(#pzsh)"/>');
  out.push('<g clip-path="url(#pzclip)">');
  if (bar) {
    const dark = c.frame === "window";
    out.push('<rect width="' + f(boxW) + '" height="' + bar + '" fill="' + (dark ? "#20242c" : "#eef0f3") + '"/>');
    out.push('<circle cx="20" cy="20" r="6" fill="#ff5f57"/><circle cx="40" cy="20" r="6" fill="#febc2e"/><circle cx="60" cy="20" r="6" fill="#28c840"/>');
    if (c.title) {
      const tw = Math.min(boxW - 220, 520);
      if (tw > 80) out.push('<rect x="' + f((boxW - tw) / 2) + '" y="9" width="' + f(tw) + '" height="22" rx="11" fill="' + (dark ? "#2e333d" : "#ffffff") + '"/><text x="' + f(boxW / 2) + '" y="24.5" text-anchor="middle" font-family="system-ui,Segoe UI,Arial,sans-serif" font-size="12" fill="' + (dark ? "#c9ced8" : "#4b5563") + '">' + PZ.esc(String(c.title).slice(0, 90)) + "</text>");
    }
    out.push('<rect y="' + (bar - 1) + '" width="' + f(boxW) + '" height="1" fill="' + (dark ? "#14171c" : "#d9dde3") + '"/>');
  } else if (c.radius || c.shadow) out.push('<rect width="' + f(boxW) + '" height="' + f(boxH) + '" fill="#ffffff" opacity="0"/>');
  out.push('<svg x="0" y="' + bar + '" width="' + f(w) + '" height="' + f(h) + '" viewBox="0 0 ' + f(w) + " " + f(h) + '">' + inner + "</svg>");
  out.push("</g></g></svg>");
  return { svg: out.join(""), width: W, height: H };
};

/* SVG to PNG, JPG or WebP with exact scale, pixel size or a target file size. */
PZ.MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
PZ.EXT = { png: "png", jpg: "jpg", jpeg: "jpg", webp: "webp", svg: "svg" };

PZ.loadSvgImage = async function (svg, signal) {
  const img = new Image();
  img.decoding = "sync";
  const url = "data:image/svg+xml;base64," + PZ.bytesToBase64(new TextEncoder().encode(svg));
  await new Promise((ok, no) => {
    img.onload = ok;
    img.onerror = () => no(new Error("The browser could not render this SVG. It may be too large or contain invalid markup."));
    img.src = url;
  });
  if (img.decode) await img.decode().catch(() => {});
  PZ.abortCheck(signal);
  return img;
};

PZ.crc32 = (function () {
  let t;
  return function (bytes, crc = 0xffffffff) {
    if (!t) {
      t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
      }
    }
    for (let i = 0; i < bytes.length; i++) crc = t[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
    return crc;
  };
})();

PZ.setDpi = async function (blob, dpi) {
  if (!(dpi > 0)) return blob;
  const b = new Uint8Array(await blob.arrayBuffer());
  if (blob.type === "image/png" && b[0] === 0x89) {
    const ppm = Math.round(dpi / 0.0254), chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4);
    dv.setUint32(8, ppm);
    dv.setUint32(12, ppm);
    chunk[16] = 1;
    dv.setUint32(17, (PZ.crc32(chunk.subarray(4, 17)) ^ 0xffffffff) >>> 0);
    const at = 33, out = new Uint8Array(b.length + 21);
    out.set(b.subarray(0, at));
    out.set(chunk, at);
    out.set(b.subarray(at), at + 21);
    return new Blob([out], { type: "image/png" });
  }
  if (blob.type === "image/jpeg" && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a) {
    b[13] = 1;
    b[14] = dpi >> 8;
    b[15] = dpi & 255;
    b[16] = dpi >> 8;
    b[17] = dpi & 255;
    return new Blob([b], { type: "image/jpeg" });
  }
  return blob;
};

/* Returns { blob, width, height, scale, quality, bytes, notes } */
PZ.rasterize = async function (svg, options) {
  const o = Object.assign({ format: "png", scale: 2, quality: 0.92, background: "auto", maxBytes: 0, maxDimension: 16384, maxPixels: 134217728, dpi: 0 }, options || {});
  const fmt = o.format === "jpg" ? "jpeg" : o.format, mime = PZ.MIME[fmt];
  if (!mime) throw new Error("Unsupported image format: " + o.format);
  let m = svg.match(/<svg[^>]*?\swidth="([\d.]+)"[^>]*?\sheight="([\d.]+)"/);
  if (!m) {
    const n = PZ.normalizeSvg(svg);
    svg = n.svg;
    m = [0, n.width, n.height];
  }
  const bw = +m[1], bh = +m[2], notes = [];
  const img = await PZ.loadSvgImage(svg, o.signal);
  let scale = o.width > 0 ? o.width / bw : o.height > 0 ? o.height / bh : o.scale > 0 ? o.scale : 1;
  const limit = Math.min(o.maxDimension / Math.max(bw, bh), Math.sqrt(o.maxPixels / (bw * bh)));
  if (scale > limit) {
    scale = limit;
    notes.push("Scale reduced to " + (+limit.toFixed(2)) + "x to stay inside the browser canvas limit");
  }
  const bg = o.background === "auto" ? (fmt === "jpeg" ? "#ffffff" : "transparent") : o.background;
  const draw = (s) => {
    const W = Math.max(1, Math.round(bw * s)), H = Math.max(1, Math.round(bh * s)), c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d", { alpha: bg === "transparent" });
    g.imageSmoothingQuality = "high";
    if (bg !== "transparent") {
      g.fillStyle = PZ.safeColor(bg) || "#ffffff";
      g.fillRect(0, 0, W, H);
    }
    g.drawImage(img, 0, 0, W, H);
    return c;
  };
  const enc = (c, q) => new Promise((ok) => c.toBlob(ok, mime, q));
  let q = Math.min(1, Math.max(0.05, o.quality)), canvas = draw(scale), blob = await enc(canvas, q);
  if (!blob) throw new Error("The browser could not encode this image. Try a smaller scale.");
  if (o.maxBytes > 0 && blob.size > o.maxBytes) {
    if (fmt === "png") {
      for (let i = 0; i < 8 && blob.size > o.maxBytes; i++) {
        scale *= Math.max(0.45, Math.sqrt(o.maxBytes / blob.size) * 0.93);
        canvas = draw(scale);
        blob = await enc(canvas, q);
      }
      notes.push("PNG has no quality setting, so the image size was reduced to fit the file limit");
    } else {
      for (let round = 0; round < 6; round++) {
        let lo = 0.05, hi = q, best = null;
        const floor = await enc(canvas, lo);
        if (floor.size <= o.maxBytes) {
          best = floor;
          for (let i = 0; i < 7; i++) {
            const mid = (lo + hi) / 2, b = await enc(canvas, mid);
            if (b.size <= o.maxBytes) {
              best = b;
              lo = mid;
            } else hi = mid;
          }
          blob = best;
          q = lo;
          break;
        }
        scale *= Math.max(0.5, Math.sqrt(o.maxBytes / floor.size) * 0.92);
        canvas = draw(scale);
        q = Math.min(q, 0.7);
        blob = floor;
        if (round === 5) notes.push("The file limit could not be reached");
      }
    }
    if (blob.size > o.maxBytes) notes.push("The file limit could not be reached");
  }
  const outW = canvas.width, outH = canvas.height;
  canvas.width = canvas.height = 0;
  if (o.dpi) blob = await PZ.setDpi(blob, o.dpi);
  return { blob, width: outW, height: outH, scale: +scale.toFixed(3), quality: fmt === "png" ? null : +q.toFixed(2), bytes: blob.size, notes };
};

/* ---------- zip (store) ---------- */
PZ.zip = async function (files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const now = new Date(), dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const data = f.bytes || new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.name), crc = (PZ.crc32(data) ^ 0xffffffff) >>> 0;
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 0x0800, true);
    head.setUint16(10, dosTime, true);
    head.setUint16(12, dosDate, true);
    head.setUint32(14, crc, true);
    head.setUint32(18, data.length, true);
    head.setUint32(22, data.length, true);
    head.setUint16(26, name.length, true);
    parts.push(head.buffer, name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(12, dosTime, true);
    c.setUint16(14, dosDate, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true);
    c.setUint32(42, offset, true);
    central.push(c.buffer, name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + (p.byteLength ?? p.length), 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end.buffer], { type: "application/zip" });
};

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

if (typeof module === 'object' && module.exports) module.exports = PZ;
})();
