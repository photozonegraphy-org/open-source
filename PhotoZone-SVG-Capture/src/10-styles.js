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
