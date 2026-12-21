"use strict";
const PageTools = (() => {
  const limit = 300;
  function range(s, n) {
    const out = [];
    for (const token of s.trim().split(",")) {
      const m = /^\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*$/.exec(token);
      if (!m) throw Error("Enter page numbers or ranges, such as 1, 3-5, 8.");
      const a = Number(m[1]),
        b = Number(m[2] ?? m[1]);
      if (a < 1 || a > n || b < 1 || b > n) throw Error("Use positions from 1 to " + n + ".");
      for (let v = a; ; v += a > b ? -1 : 1) {
        if (out.length >= limit) throw Error("Use up to " + limit + " page positions.");
        out.push(v - 1);
        if (v === b) break;
      }
    }
    return out;
  }
  function move(pages, ids, start) {
    const group = pages.filter((p) => ids.has(p.id)),
      rest = pages.filter((p) => !ids.has(p.id));
    if (!group.length || !Number.isInteger(start) || start < 0 || start > rest.length)
      throw Error("Choose a starting position between 1 and " + (rest.length + 1) + ".");
    return [...rest.slice(0, start), ...group, ...rest.slice(start)];
  }
  function drop(pages, ids, boundary) {
    const start = pages.slice(0, boundary).filter((p) => !ids.has(p.id)).length;
    return move(pages, ids, start);
  }
  function duplex(pages, flip) {
    const files = [...new Set(pages.map((p) => p.source))];
    if (files.length !== 2)
      throw Error("Interleave needs two sources. Add a PDF of fronts and a PDF of backs.");
    const fronts = pages.filter((p) => p.source === files[0]),
      backs = pages.filter((p) => p.source === files[1]);
    if (fronts.length < backs.length || fronts.length > backs.length + 1)
      throw Error("The first stack should have the same number of pages as the second, or one more.");
    if (flip) backs.reverse();
    return fronts.flatMap((p, i) => (backs[i] ? [p, backs[i]] : [p]));
  }
  function parts(pages, mode, param, ids) {
    let groups = [];
    if (!pages.length) throw Error("Add at least one page.");
    if (mode === "all") groups = [pages];
    else if (mode === "selected") {
      const wanted = pages.filter((p) => ids.has(p.id));
      if (!wanted.length) throw Error("Select at least one page to extract.");
      groups = [wanted];
    } else if (mode === "fixed") {
      const count = Number(param);
      if (!Number.isInteger(count) || count < 1 || count > limit)
        throw Error("Choose 1 to 300 pages per file.");
      for (let i = 0; i < pages.length; i += count) groups.push(pages.slice(i, i + count));
    } else if (mode === "ranges") {
      groups = param.split(";").map((s) => range(s, pages.length).map((i) => pages[i]));
    } else throw Error("Choose a download option.");
    if (groups.length > 100 || groups.reduce((n, g) => n + g.length, 0) > limit)
      throw Error("Use up to 100 output files and 300 pages per download.");
    return groups;
  }
  const angle = (n) => ((n % 360) + 360) % 360;
  function validate(doc, lib) {
    const { PDFName } = lib;
    if (doc.isEncrypted) throw Error("Encrypted PDFs cannot be imported.");
    const form = doc.catalog.lookup(PDFName.of("AcroForm"));
    if (
      form &&
      (form.has(PDFName.of("XFA")) ||
        form.has(PDFName.of("SigFlags")) ||
        form.lookup(PDFName.of("Fields"))?.size())
    )
      throw Error("Forms and signed PDFs require a static copy first.");
    if (doc.catalog.has(PDFName.of("Perms"))) throw Error("Certified PDFs cannot be imported.");
    if (!doc.getPageCount()) throw Error("This PDF has no pages.");
  }
  async function build(pages, docs, lib) {
    const out = await lib.PDFDocument.create();
    const batches = new Map();
    for (const [i, p] of pages.entries()) {
      if (!batches.has(p.source)) batches.set(p.source, []);
      batches.get(p.source).push({ i, p });
    }
    const ordered = [],
      expectedAngles = [];
    // Copy one batch per input to share fonts and graphics across its pages.
    for (const [key, batch] of batches) {
      const source = docs.get(key).doc;
      const copied = await out.copyPages(
        source,
        batch.map(({ p }) => p.number - 1),
      );
      batch.forEach(({ p, i }, j) => {
        const copy = copied[j];
        expectedAngles[i] = angle(source.getPage(p.number - 1).getRotation().angle + p.turn);
        copy.setRotation(lib.degrees(expectedAngles[i]));
        ordered[i] = copy;
      });
    }
    for (const page of ordered) out.addPage(page);
    const data = await out.save({ addDefaultPage: false, updateFieldAppearances: false });
    const check = await lib.PDFDocument.load(data, { updateMetadata: false });
    if (
      check.getPageCount() !== pages.length ||
      check.getPages().some((p, i) => angle(p.getRotation().angle) !== expectedAngles[i])
    )
      throw Error("Output verification failed. Try exporting fewer pages.");
    return data;
  }
  return { limit, range, move, drop, duplex, parts, angle, validate, build };
})();
if (typeof module !== "undefined") module.exports = PageTools;
