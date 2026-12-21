"use strict";
const Proofs = (() => {
  function validate(raw, ids, limit = 0) {
    const reply = JSON.parse(raw);
    if (
      reply?.version !== "photozone-proofs-v1" ||
      !Array.isArray(reply.photos) ||
      !reply.photos.length ||
      reply.photos.length > 100
    )
      throw Error("Choose a PhotoZone shortlist JSON file.");
    const expected = new Set(ids),
      items = new Map();
    for (const p of reply.photos) {
      if (!expected.has(p?.id) || items.has(p.id))
        throw Error("Photos do not match. Reopen the same original files and try again.");
      if (
        typeof p.pick !== "boolean" ||
        !Number.isInteger(p.rating) ||
        p.rating < 0 ||
        p.rating > 5 ||
        typeof p.note !== "string" ||
        p.note.length > 500
      )
        throw Error("One or more selections are invalid.");
      items.set(p.id, { pick: p.pick, rating: p.rating, note: p.note });
    }
    if (items.size !== expected.size) throw Error("This shortlist belongs to a different set of photos.");
    if (limit && [...items.values()].filter((x) => x.pick).length > limit)
      throw Error("This file exceeds the gallery pick limit.");
    return items;
  }
  function csv(items, review) {
    const cell = (value) => '"' + (/^\s*[=+@-]/.test(value) ? "'" : "") + value.replaceAll('"', '""') + '"';
    return (
      "\uFEFFOriginal filename,Selected,Stars,Feedback\r\n" +
      items
        .map((item) => {
          const entry = review.get(item.id);
          return [cell(item.name), entry.pick ? "Yes" : "No", entry.rating, cell(entry.note)].join(",");
        })
        .join("\r\n") +
      "\r\n"
    );
  }
  function filename(name, index) {
    return (
      String(index + 1).padStart(3, "0") +
      "_" +
      name
        .replace(/[^\p{L}\p{N} ._-]/gu, "_")
        .replace(/^[. ]+|[. ]+$/g, "")
        .slice(-100)
    );
  }
  function size(w, h, edge) {
    const scale = Math.min(1, edge / Math.max(w, h));
    return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
  }
  function paint(ctx, label, placement, alpha) {
    const { width: w, height: h } = ctx.canvas;
    if (!label || !alpha) return;
    ctx.save();
    const base = Math.min(w, h);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(0,0,0,.8)";
    ctx.shadowBlur = base / 160;
    ctx.font = "600 " + Math.max(1, base * 0.043) + "px system-ui";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    if (placement === "repeat") {
      const gap = Math.max(1, base * 0.31);
      for (let y = gap / 2; y < h; y += gap)
        for (let x = gap * 0.85; x < w; x += gap * 1.65) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(-0.35);
          ctx.fillText(label, 0, 0, gap * 1.4);
          ctx.restore();
        }
    } else ctx.fillText(label, w / 2, placement === "center" ? h / 2 : h - base * 0.065, w * 0.86);
    ctx.restore();
  }
  return { validate, csv, filename, size, paint };
})();
if (typeof module !== "undefined") module.exports = Proofs;
