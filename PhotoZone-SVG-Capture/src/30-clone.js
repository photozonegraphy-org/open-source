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
