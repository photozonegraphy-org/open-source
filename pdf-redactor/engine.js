"use strict";
const PDFPrivacy = (() => {
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function rect(a, b) {
    const x = clamp(Math.min(a.x, b.x), 0, 1),
      y = clamp(Math.min(a.y, b.y), 0, 1);
    return { x, y, w: clamp(Math.max(a.x, b.x), 0, 1) - x, h: clamp(Math.max(a.y, b.y), 0, 1) - y };
  }
  function move(r, dx, dy) {
    return { ...r, x: clamp(r.x + dx, 0, 1 - r.w), y: clamp(r.y + dy, 0, 1 - r.h) };
  }
  function pixels(r, w, h) {
    const x = Math.floor(r.x * w),
      y = Math.floor(r.y * h);
    return [x, y, Math.ceil((r.x + r.w) * w) - x, Math.ceil((r.y + r.h) * h) - y];
  }
  const patterns = {
    email: /[\p{L}\d._%+-]+@[\p{L}\d.-]+\.[\p{L}]{2,}/iu,
    phone: /(?:\+?\d[\s().-]*){7,16}/,
    number: /\d(?:[ -]?\d){5,}/,
    web: /(?:https?:\/\/|www\.)\S+/i,
  };
  function matches(str, mode, query) {
    const s = str.normalize("NFKC").toLowerCase();
    if (mode === "email" && !s.includes("@")) return false;
    if (mode === "phrase")
      return (
        !!query.trim() &&
        s.replace(/\s+/g, "").includes(query.normalize("NFKC").toLowerCase().replace(/\s+/g, ""))
      );
    return patterns[mode].test(s) || patterns[mode].test(s.replace(/\s/g, ""));
  }
  // PDF.js viewport transforms include page crop and rotation. Cover complete
  // runs with a margin, avoiding guesses about individual character widths.
  function bounds(item, viewport, matrix, pad) {
    const [a, b, c, d, e, f] = matrix,
      H = Math.hypot(c, d),
      L = Math.hypot(a, b);
    if (!(H > 0 && L > 0 && item.width > 0)) return null;
    const width = item.width * viewport.scale;
    const xs = [],
      ys = [];
    for (const u of [0, width])
      for (const v of [-0.35, 1.08]) {
        xs.push(e + (a * u) / L + c * v);
        ys.push(f + (b * u) / L + d * v);
      }
    return rect(
      { x: (Math.min(...xs) - pad) / viewport.width, y: (Math.min(...ys) - pad) / viewport.height },
      { x: (Math.max(...xs) + pad) / viewport.width, y: (Math.max(...ys) + pad) / viewport.height },
    );
  }
  function widgets(annotations, viewport, pad) {
    const result = [];
    for (const a of annotations) {
      if (a.subtype !== "Widget" || !a.rect) continue;
      const [x0, y0, x1, y1] = viewport.convertToViewportRectangle(a.rect);
      const b = rect(
        { x: (Math.min(x0, x1) - pad) / viewport.width, y: (Math.min(y0, y1) - pad) / viewport.height },
        { x: (Math.max(x0, x1) + pad) / viewport.width, y: (Math.max(y0, y1) + pad) / viewport.height },
      );
      if (b.w > 0 && b.h > 0) result.push(b);
    }
    return result;
  }
  function find(items, viewport, transform, mode, query, pad) {
    const found = [];
    let line = [];
    function flush() {
      if (!line.length) return;
      const hits = line.filter(({ str }) => matches(str, mode, query));
      if (matches(line.map((i) => i.str).join(""), mode, query) || hits.length) {
        const candidates = hits.length ? hits : line;
        for (const i of candidates) {
          const b = bounds(i, viewport, transform(viewport.transform, i.transform), pad);
          if (b && b.w > 0 && b.h > 0) found.push(b);
        }
      }
      line = [];
    }
    for (const item of items) {
      if (!item.str && !item.hasEOL) continue;
      if (item.str?.trim()) line.push(item);
      if (item.hasEOL || line.length >= 120) flush();
    }
    flush();
    return found;
  }
  function resolution(v, dpi) {
    const w = Math.ceil((v.width * dpi) / 72),
      h = Math.ceil((v.height * dpi) / 72);
    if (!(w > 0 && h > 0) || Math.max(w, h) > 10000 || w * h > 12000000)
      throw Error("Page too large. Choose a lower resolution or a smaller document.");
    return { w, h };
  }
  return { rect, move, pixels, matches, find, widgets, resolution, clamp };
})();
if (typeof module !== "undefined") module.exports = PDFPrivacy;
