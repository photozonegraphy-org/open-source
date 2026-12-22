"use strict";
// Resolve references against a virtual deployment. No site markup enters the live document.
const SiteCheck = (() => {
  const html = (p) => /\.html?$/i.test(p);
  const css = (p) => /\.css$/i.test(p);
  const pathURL = (p) => p.split("/").map(encodeURIComponent).join("/");
  function baseURL(raw) {
    let u;
    try {
      u = new URL(raw.trim() || "https://preview.invalid/");
    } catch {}
    if (!u || !/^https?:$/.test(u.protocol) || u.username || u.password || u.search || u.hash)
      throw Error("Use an HTTP or HTTPS folder URL without credentials, query or fragment.");
    if (!u.pathname.endsWith("/")) u.pathname += "/";
    return u;
  }
  function pagePath(p) {
    return pathURL(p.replace(/(^|\/)index\.html?$/, "$1"));
  }
  function cssURLs(source, callback) {
    // Skip quoted strings and comments, and retain offsets for line references.
    const token =
      /\/\*[\s\S]*?\*\/|@import\s+["']([^"']+)["']|url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"]*?))\s*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/gi;
    let m;
    while ((m = token.exec(source))) {
      const value = m[1] ?? m[2] ?? m[3] ?? m[4];
      if (value && !value.startsWith("#")) callback(value, m.index);
    }
  }
  function srcset(text) {
    const urls = [];
    let i = 0;
    while (i < text.length) {
      while (/[\s,]/.test(text[i] || "")) i++;
      const start = i;
      while (i < text.length && !/\s/.test(text[i])) i++;
      const value = text.slice(start, i);
      if (value) urls.push(value.replace(/,+$/, ""));
      if (!value.endsWith(",")) while (i < text.length && text[i] !== ",") i++;
    }
    return urls;
  }
  function* elements(doc) {
    const stack = [doc];
    while (stack.length) {
      const n = stack.pop();
      if (n.tagName) yield n;
      for (let i = (n.childNodes?.length || 0) - 1; i >= 0; i--) stack.push(n.childNodes[i]);
    }
  }
  async function audit(files, parser, { base = "", clean = false, progress = () => {} } = {}) {
    const root = baseURL(base),
      map = new Map(files.map((file) => [file.path, file]));
    if (!files.some((f) => html(f.path)))
      throw Error("Include at least one .html or .htm page from your built website.");
    if (map.size !== files.length)
      throw Error("Two files have the same path. Choose a single site folder or ZIP.");
    const folded = new Map(),
      pages = new Map(),
      refs = [],
      issues = [],
      external = [],
      assets = [],
      counts = new Map(),
      titles = new Map(),
      edges = new Map();
    const home = ["index.html", "index.htm"].find((p) => map.has(p));
    function issue(level, type, file, line, message, fix, target = "") {
      if (issues.length >= 15000) throw Error("Over 15,000 findings. Check a smaller folder.");
      issues.push({ level, type, file, line, message, fix, target: target.slice(0, 500) });
    }
    if (!home)
      issue(
        "Error",
        "Hosting",
        "",
        0,
        "No index.html at the root",
        "Choose the published folder or add a lowercase index.html as the start page.",
      );
    let i = 0;
    for (const { path: file, text = "", size } of files) {
      if (i++ % 10 === 0) await progress(i, files.length);
      const lower = file.toLowerCase();
      if (folded.has(lower))
        issue(
          "Warning",
          "Hosting",
          file,
          0,
          "Filenames differ only by case",
          "Rename one file and update references to avoid overwriting it on case-insensitive systems.",
          folded.get(lower),
        );
      else folded.set(lower, file);
      if (size > 1024 * 1024)
        issue(
          "Info",
          "Performance",
          file,
          0,
          "File larger than 1 MiB",
          "Check whether the page needs the full resolution or bundle size.",
        );
      if (!html(file)) assets.push({ file, size });
      if (!html(file) && !css(file)) continue;
      const page = new URL(pathURL(file), root);
      let context = page;
      function add(value, line, kind = "asset") {
        if (!value || !value.trim() || /^(data|blob|mailto|tel|javascript|sms):/i.test(value.trim())) return;
        if (refs.length >= 50000 || value.length > 8192)
          throw Error("Too many references or an unusually long URL. Check a smaller project.");
        refs.push({ file, line, kind, context, value: value.trim() });
      }
      function style(source, line) {
        let offset = 0;
        cssURLs(source, (url, at) => {
          line += source.slice(offset, at).split("\n").length - 1;
          offset = at;
          add(url, line);
        });
      }
      if (css(file)) {
        style(text, 1);
        continue;
      }
      const doc = parser.parse(text, { sourceCodeLocationInfo: true });
      const nodes = [...elements(doc)];
      const get = (n, k) => n?.attrs?.find((a) => a.name === k)?.value;
      const first = (tag) =>
        nodes.find((n) => n.tagName === tag && n.namespaceURI === "http://www.w3.org/1999/xhtml");
      const baseNode = nodes.find((n) => n.tagName === "base" && get(n, "href") != null);
      if (baseNode)
        try {
          context = new URL(get(baseNode, "href"), page);
        } catch {
          issue(
            "Error",
            "Links",
            file,
            baseNode.sourceCodeLocation?.startLine || 1,
            "Invalid base URL",
            "Fix or remove the base href.",
          );
        }
      const ids = new Set(),
        anchors = new Set();
      const title =
        first("title")
          ?.childNodes?.map((n) => n.value || "")
          .join("")
          .trim() || "";
      const meta = (name) => nodes.find((n) => n.tagName === "meta" && get(n, "name")?.toLowerCase() === name);
      const content = (name) => get(meta(name), "content")?.trim() || "";
      const noindex = nodes.some(
        (n) =>
          n.tagName === "meta" &&
          get(n, "name")?.toLowerCase() === "robots" &&
          /(?:^|[,\s])(noindex|none)(?:[,\s]|$)/i.test(get(n, "content") || ""),
      );
      const item = {
        file,
        title: title.slice(0, 300),
        url: new URL(pagePath(file), root).href,
        noindex,
        anchors,
        size,
        links: 0,
      };
      pages.set(file, item);
      const note = (type, msg, fix, level = "Warning") => issue(level, type, file, 0, msg, fix);
      if (!title) note("SEO", "Missing page title", "Add a descriptive <title> inside <head>.");
      else {
        const key = title.toLowerCase().replace(/\s+/g, " ");
        if (titles.has(key))
          issue(
            "Warning",
            "SEO",
            file,
            first("title")?.sourceCodeLocation?.startLine || 0,
            "Repeated page title",
            "Use a title distinct from " + titles.get(key) + ".",
          );
        else titles.set(key, file);
      }
      if (!content("description"))
        note(
          "SEO",
          "Missing meta description",
          'Add <meta name="description" content="A short summary of this page">.',
          "Info",
        );
      if (noindex)
        note(
          "SEO",
          "Page marked noindex",
          "Excluded from the generated sitemap. Keep this if the page should stay out of search results.",
          "Info",
        );
      if (!get(first("html"), "lang")?.trim())
        note("Accessibility", "Missing document language", 'Set lang on <html>, for example lang="en".');
      if (!first("h1"))
        note("Structure", "No main heading", "Consider an <h1> that introduces the page.", "Info");
      if (!content("viewport"))
        note(
          "Layout",
          "Missing viewport setting",
          'Add <meta name="viewport" content="width=device-width, initial-scale=1">.',
        );
      for (const n of nodes) {
        const tag = n.tagName,
          loc = n.sourceCodeLocation,
          line = loc?.startLine || 1;
        const id = get(n, "id");
        if (id) {
          if (ids.has(id))
            issue(
              "Warning",
              "Accessibility",
              file,
              line,
              "Duplicate ID",
              "Use a unique ID and update links and labels.",
              id,
            );
          ids.add(id);
          anchors.add(id);
        }
        if (tag === "a" && get(n, "name")) anchors.add(get(n, "name"));
        if (tag === "img" && get(n, "alt") == null)
          issue(
            "Warning",
            "Accessibility",
            file,
            line,
            "Missing image alt text",
            'Describe the image or use alt="" for decoration.',
            get(n, "src") || "",
          );
        const collect = (key, kind) => add(get(n, key), loc?.attrs?.[key]?.startLine || line, kind);
        if (["a", "area"].includes(tag)) {
          collect("href", "link");
          item.links++;
        }
        if (["link", "use", "image"].includes(tag))
          collect("href", tag === "link" && /\bcanonical\b/i.test(get(n, "rel") || "") ? "canonical" : "asset");
        if (["img", "script", "iframe", "source", "audio", "video", "track", "input", "embed"].includes(tag))
          collect("src", "asset");
        if (tag === "video") collect("poster", "asset");
        if (tag === "object") collect("data", "asset");
        for (const v of srcset(get(n, "srcset") || get(n, "imagesrcset") || "")) add(v, line);
        if (tag === "style")
          style(n.childNodes.map((c) => c.value || "").join(""), loc?.startTag?.endLine || line);
        if (get(n, "style")) style(get(n, "style"), loc?.attrs?.style?.startLine || line);
      }
    }
    let local = 0;
    for (const { file, line, value, context, kind } of refs) {
      let u;
      try {
        u = new URL(value, context);
      } catch {
        issue("Error", "Links", file, line, "Invalid URL", "Check the URL syntax and base path.", value);
        continue;
      }
      if (!/^https?:$/.test(u.protocol)) continue;
      if (u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) {
        external.push({ file, line, url: u.href.slice(0, 600) });
        if (u.origin === root.origin)
          issue(
            "Warning",
            "Links",
            file,
            line,
            "Outside the deployment folder",
            "This path leaves " + root.pathname + ". Check your root-relative links.",
            value,
          );
        else if (base.trim() && root.protocol === "https:" && u.protocol === "http:" && kind === "asset")
          issue(
            "Warning",
            "Links",
            file,
            line,
            "HTTP resource on an HTTPS site",
            "Use HTTPS for this dependency where supported.",
            value,
          );
        continue;
      }
      local++;
      let key, hash;
      try {
        key = decodeURIComponent(u.pathname.slice(root.pathname.length));
        hash = decodeURIComponent(u.hash.slice(1).split(":~:")[0]);
      } catch {
        issue(
          "Error",
          "Links",
          file,
          line,
          "Invalid URL encoding",
          "Check percent escapes in the path and fragment.",
          value,
        );
        continue;
      }
      const folder = key === "" || key.endsWith("/"),
        prefix = key + (folder ? "" : "/");
      const options = folder ? [] : [key];
      if (!folder && clean && !/\.[^/]+$/.test(key)) options.push(key + ".html", key + ".htm");
      options.push(prefix + "index.html", prefix + "index.htm");
      const found = options.find((k) => map.has(k));
      if (!found) {
        const similar = options.map((k) => folded.get(k.toLowerCase())).find(Boolean);
        if (similar)
          issue(
            "Error",
            "Links",
            file,
            line,
            "Filename case mismatch",
            "Match the exact spelling of " + similar + " on the server.",
            value,
          );
        else
          issue(
            "Error",
            "Links",
            file,
            line,
            kind === "asset" ? "Missing local resource" : "Broken local link",
            "Add " + (folder ? prefix + "index.html" : key) + " or update the reference.",
            value,
          );
        continue;
      }
      counts.set(found, (counts.get(found) || 0) + 1);
      if (kind === "link" && pages.has(found)) {
        if (!edges.has(file)) edges.set(file, new Set());
        edges.get(file).add(found);
      }
      if (hash && pages.has(found) && !pages.get(found).anchors.has(hash) && hash.toLowerCase() !== "top")
        issue(
          "Warning",
          "Links",
          file,
          line,
          "Fragment does not exist",
          "Add the matching ID to " + found + " or change the link.",
          value,
        );
    }
    const visited = new Set(home ? [home] : []);
    for (const from of visited) for (const to of edges.get(from) || []) visited.add(to);
    for (const p of pages.values()) {
      delete p.anchors;
      p.reachable = home ? visited.has(p.file) : null;
      if (p.reachable === false && !p.noindex && !/(^|\/)404\.html?$/i.test(p.file))
        issue(
          "Info",
          "Structure",
          p.file,
          0,
          "No link path from home",
          "Check whether visitors can reach this page through HTML links.",
        );
    }
    for (const a of assets) a.references = counts.get(a.file) || 0;
    assets.sort((a, b) => b.size - a.size);
    const rank = { Error: 0, Warning: 1, Info: 2 };
    issues.sort((a, b) => rank[a.level] - rank[b.level] || a.file.localeCompare(b.file) || a.line - b.line);
    return {
      base: base.trim() ? root.href : "",
      clean,
      local,
      files: files.length,
      bytes: files.reduce((sum, f) => sum + f.size, 0),
      pages: [...pages.values()],
      assets,
      external,
      issues,
    };
  }
  function sitemap(result) {
    if (!result.base) throw Error("Enter your public site URL and recheck before exporting.");
    const urls = [
      ...new Set(
        result.pages.filter((p) => !p.noindex && !/(^|\/)(404|500)\.html?$/i.test(p.file)).map((p) => p.url),
      ),
    ].sort();
    if (!urls.length) throw Error("No eligible pages for the sitemap.");
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (url) => "  <url><loc>" + url.replaceAll("&", "&amp;").replaceAll("'", "&apos;") + "</loc></url>",
      ),
      "</urlset>",
      "",
    ].join("\n");
  }
  return { audit, baseURL, sitemap, html, css };
})();
if (typeof module !== "undefined") module.exports = SiteCheck;
