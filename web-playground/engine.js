"use strict";
const Playground = (() => {
  const ext = (name) => name.split(".").pop()?.toLowerCase();
  const image = (name) => /^(png|jpe?g|webp|gif|avif)$/.test(ext(name));
  const names = (files) => Object.keys(files);
  const cleanName = (s) =>
    s
      .trim()
      .replace(/[^\w-]+/g, "-")
      .slice(0, 60) || "website";
  const valid = (name) =>
    /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,75}\.(?:html|css|js|png|jpe?g|webp|gif|avif)$/i.test(name) &&
    !name.includes("..") &&
    !/^(?:con|nul|aux|prn|com[1-9]|lpt[1-9])\./i.test(name);
  function validate(p) {
    if (
      !p ||
      p.version !== 1 ||
      typeof p.name !== "string" ||
      !p.files ||
      Array.isArray(p.files) ||
      typeof p.files !== "object" ||
      !Object.hasOwn(p.files, "index.html")
    )
      throw Error("Include index.html at the project root.");
    const keys = names(p.files);
    if (keys.length > 40) throw Error("Use up to 40 files.");
    if (new Set(keys.map((k) => k.toLowerCase())).size !== keys.length)
      throw Error("File names must be unique even when letter case is ignored.");
    let size = 0;
    for (const name of keys) {
      if (!valid(name))
        throw Error("Use simple file names without spaces or folders. Check " + name.slice(0, 85));
      const s = p.files[name];
      if (typeof s !== "string") throw Error("Invalid file data.");
      if (image(name)) {
        const type = ext(name) === "jpg" ? "jpeg" : ext(name);
        if (
          !s.startsWith("data:image/" + type + ";base64,") ||
          !/^[a-zA-Z0-9+/]+={0,2}$/.test(s.split(",")[1]) ||
          s.split(",").length !== 2
        )
          throw Error("Invalid image data for " + name);
      } else if (s.length > 250000 || s.includes("\0"))
        throw Error("Keep each UTF-8 source file under 250,000 characters. Check " + name);
      size += s.length;
    }
    if (size > 16000000) throw Error("Project too large. Use fewer images or smaller files.");
    return { version: 1, name: p.name.slice(0, 60), auto: p.auto === true, files: { ...p.files } };
  }
  const local = (s) =>
    s
      .trim()
      .split(/[?#]/)[0]
      .replace(/^\.?\//, "");
  function* nodes(root) {
    for (const n of root.childNodes || []) {
      if (n.tagName) {
        yield n;
        yield* nodes(n);
      }
    }
  }
  const attr = (node, key) => node.attrs.find((a) => a.name === key);
  const get = (node, key) => attr(node, key)?.value || "";
  function cssImages(text, files, account) {
    return text.replace(/url\(\s*(["']?)([^()"'\s]+)\1\s*\)/gi, (all, q, url) => {
      const key = local(url);
      return image(key) && Object.hasOwn(files, key) ? 'url("' + account(files[key]) + '")' : all;
    });
  }
  function linked(p, page, parser) {
    const src = p.files[page];
    if (!p.auto) return src;
    const doc = parser.parse(src, { sourceCodeLocationInfo: true });
    let head,
      body,
      css = false,
      js = false;
    for (const n of nodes(doc)) {
      if (n.tagName === "head") head = n.sourceCodeLocation;
      if (n.tagName === "body") body = n.sourceCodeLocation;
      if (
        n.tagName === "link" &&
        local(get(n, "href")) === "styles.css" &&
        get(n, "rel").toLowerCase().split(/\s+/).includes("stylesheet")
      )
        css = true;
      if (n.tagName === "script" && local(get(n, "src")) === "script.js") js = true;
    }
    const changes = [];
    if (!css && p.files["styles.css"]) {
      const pos =
        head?.endTag?.startOffset ??
        head?.startTag?.endOffset ??
        body?.startTag?.endOffset ??
        doc.childNodes.find((n) => n.nodeName === "#documentType")?.sourceCodeLocation?.endOffset ??
        0;
      changes.push([pos, '\n<link rel="stylesheet" href="styles.css">\n']);
    }
    if (!js && p.files["script.js"])
      changes.push([body?.endTag?.startOffset ?? src.length, '\n<script src="script.js" defer></script>\n']);
    let html = src;
    for (const [i, tag] of changes.sort((a, b) => b[0] - a[0])) html = html.slice(0, i) + tag + html.slice(i);
    return html;
  }
  // This function is serialized into the opaque-origin preview only.
  function bridge(id, pages) {
    let left = 120;
    function send(kind, level, text) {
      if (kind === "log" && --left < 0) return;
      parent.postMessage({ id, kind, level, text: String(text).slice(0, 2400) }, "*");
    }
    const printable = (v) => {
      try {
        return v instanceof Error ? v.message : typeof v === "string" ? v : (JSON.stringify(v) ?? String(v));
      } catch {
        return "[unprintable value]";
      }
    };
    for (const level of ["log", "info", "warn", "error", "debug"]) {
      console[level] = (...args) => send("log", level, args.map(printable).join(" "));
    }
    window.addEventListener(
      "error",
      (e) => {
        if (e.message) send("log", "error", e.message + (e.lineno ? " · line " + e.lineno : ""));
        else if (e.target?.tagName)
          send("log", "warn", "Could not load " + e.target.tagName.toLowerCase() + " resource.");
      },
      true,
    );
    window.addEventListener("unhandledrejection", (e) => send("log", "error", printable(e.reason)));
    document.addEventListener("securitypolicyviolation", (e) =>
      send("log", "warn", "Preview blocked " + e.violatedDirective),
    );
    document.addEventListener("click", (e) => {
      const a = e.target.closest?.("a[href]");
      if (!a || e.defaultPrevented) return;
      const href = a.getAttribute("href").trim();
      if (href.startsWith("#")) return;
      e.preventDefault();
      const page = href.replace(/^\.?\//, "");
      if (pages.includes(page)) send("page", "", page);
      else send("log", "info", "Link navigation is disabled in preview.");
    });
  }
  function build(p, page, parser, { scripts = true, remote = false, id = "" } = {}) {
    // Bound repeated inlining of the same asset in a preview.
    let remaining = 32000000;
    const account = (value) => {
      remaining -= value.length;
      if (remaining < 0)
        throw Error("Preview size limit reached. Reduce repeated image references or use smaller files.");
      return value;
    };
    const html = linked(p, page, parser);
    const doc = parser.parse(html);
    const elements = Array.from(nodes(doc));
    const head = elements.find((n) => n.tagName === "head");
    if (!head) throw Error("Use a standard HTML document.");
    const checks = new Set(),
      seen = new Set();
    const warn = (text) => {
      if (checks.size < 50) checks.add(text);
    };
    if (!elements.some((n) => n.tagName === "title" && n.childNodes.some((c) => c.value?.trim())))
      warn("Add a descriptive page title.");
    if (!elements.some((n) => n.tagName === "meta" && get(n, "name").toLowerCase() === "viewport"))
      warn("Add a mobile viewport meta tag.");
    if (!get(elements[0], "lang")) warn("Declare the page language on <html>.");
    const encode = (type, s) => "data:" + type + ";charset=utf-8," + encodeURIComponent(s);
    for (const n of elements) {
      const tag = n.tagName;
      const key = get(n, "id");
      if (key && seen.has(key)) warn("Duplicate ID: " + key.slice(0, 60));
      if (key) seen.add(key);
      if (tag === "img" && !attr(n, "alt")) warn("Give each image alt text or an empty alt for decoration.");
      if (tag === "base" || (tag === "meta" && attr(n, "http-equiv"))) {
        n.parentNode.childNodes = n.parentNode.childNodes.filter((c) => c !== n);
        warn("Base tags and HTTP-equivalent meta tags are ignored by the preview.");
        continue;
      }
      if (tag === "style") for (const c of n.childNodes) c.value = cssImages(c.value, p.files, account);
      const style = attr(n, "style");
      if (style) style.value = cssImages(style.value, p.files, account);
      const ref = attr(n, tag === "link" || tag === "a" ? "href" : "src");
      if (!ref || !ref.value || ref.value.startsWith("#")) continue;
      if (/^(?:https?:)?\/\//i.test(ref.value)) {
        if (tag !== "a" && !remote) warn("External resources are off. Check the Network setting.");
        continue;
      }
      if (/^[a-z][\w+.-]*:/i.test(ref.value)) continue;
      const name = local(ref.value);
      if (!Object.hasOwn(p.files, name)) {
        if (name) warn("File not found: " + name.slice(0, 90));
        continue;
      }
      if (ref.value.startsWith("/")) warn("Use relative paths to support hosting in a subfolder.");
      const src = account(p.files[name]);
      if (tag === "script" && ext(name) === "js")
        ref.value = encode("text/javascript", src + "\n//# sourceURL=" + name);
      else if (tag === "link" && ext(name) === "css")
        ref.value = encode("text/css", cssImages(src, p.files, account));
      else if (image(name) && tag !== "a") ref.value = src;
    }
    const net = remote ? " https:" : "";
    const policy =
      "default-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; script-src " +
      (scripts ? "'unsafe-inline' data:" + net : "'none'") +
      "; style-src 'unsafe-inline' data:" +
      net +
      "; img-src data: blob:" +
      net +
      "; font-src data:" +
      net +
      "; media-src data: blob:" +
      net +
      "; connect-src " +
      (remote ? "https:" : "'none'");
    const code = scripts
      ? "<script>(" +
        bridge.toString() +
        ")(" +
        JSON.stringify(id) +
        "," +
        JSON.stringify(names(p.files).filter((n) => ext(n) === "html")) +
        ")</script>"
      : "";
    const guard = parser.parseFragment(
      '<meta http-equiv="Content-Security-Policy" content="' +
        policy +
        '"><meta name="referrer" content="no-referrer">' +
        code,
    );
    head.childNodes.unshift(...guard.childNodes);
    return { src: parser.serialize(doc), checks: [...checks] };
  }
  async function zip(project, parser, Zip) {
    const p = validate(project),
      z = new Zip();
    for (const [name, src] of Object.entries(p.files)) {
      if (image(name)) z.file(name, src.split(",")[1], { base64: true });
      else z.file(name, ext(name) === "html" ? linked(p, name, parser) : src);
    }
    return z.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 5 } });
  }
  return { ext, image, names, cleanName, valid, validate, linked, build, zip };
})();
if (typeof module !== "undefined") module.exports = Playground;
