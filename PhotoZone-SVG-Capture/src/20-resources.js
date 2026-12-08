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
