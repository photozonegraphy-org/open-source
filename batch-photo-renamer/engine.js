"use strict";
const Rename = (() => {
  const limit = 250 * 1024 * 1024;
  const allowed = new Set(
    "jpg jpeg jpe png webp heic heif avif tif tiff gif bmp jxl hif psd psb 3fr arw cr2 cr3 crw dng erf fff iiq kdc mef mos mrw nef nrw orf pef raf raw rw2 rwl sr2 srf srw x3f xmp aae dop pp3 thm cos".split(
      " ",
    ),
  );
  const side = new Set("xmp aae dop pp3 thm cos".split(" "));
  const tokens = [
    "job",
    "seq",
    "date",
    "time",
    "year",
    "month",
    "day",
    "camera",
    "lens",
    "folder",
    "original",
    "num",
    "author",
  ];
  const key = (s) => s.normalize("NFC").toUpperCase();
  const pad = (n) => String(n).padStart(2, "0");
  function split(path) {
    const dir = path.slice(0, path.lastIndexOf("/") + 1),
      name = path.slice(dir.length);
    const parts = name.split(".");
    if (parts.length < 2) return null;
    let ext = parts.pop();
    const last = ext.toLowerCase();
    if (!allowed.has(last)) return null;
    const inner = parts.at(-1).toLowerCase();
    if (side.has(last) && parts.length >= 2 && allowed.has(inner) && !side.has(inner))
      ext = parts.pop() + "." + ext;
    return { dir, stem: parts.join("."), ext, side: side.has(last) };
  }
  function stamp(raw) {
    const m = String(raw || "").match(/^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d):(\d\d):(\d\d)$/);
    if (!m) return "";
    const [, y, mo, d, h, mi, s] = m;
    if (
      +y < 1000 ||
      +mo < 1 ||
      +mo > 12 ||
      +d < 1 ||
      +d > new Date(Date.UTC(+y, +mo, 0)).getUTCDate() ||
      +h > 23 ||
      +mi > 59 ||
      +s > 59
    )
      return "";
    return y + mo + d + h + mi + s;
  }
  function localDate(ms) {
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) return "";
    return (
      String(d.getFullYear()) +
      [d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join("")
    );
  }
  function metadata(buffer, reader) {
    try {
      const tags = reader.load(buffer, { expanded: true }).exif || {};
      const get = (tag) =>
        String(tags[tag]?.description || "")
          .replace(/\0/g, "")
          .trim()
          .slice(0, 120);
      return { capture: stamp(get("DateTimeOriginal")), camera: get("Model"), lens: get("LensModel") };
    } catch {
      return {};
    }
  }
  function clean(s, opt, max = 110) {
    let v = s.normalize("NFC").replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, "_");
    if (opt.letter === "lower") v = v.toLowerCase();
    if (opt.letter === "upper") v = v.toUpperCase();
    v = v.trim().replace(/\s+/g, opt.spaces === "keep" ? " " : opt.spaces === "dash" ? "-" : "_");
    let cut = "",
      bytes = 0;
    for (const ch of v) {
      const cp = ch.codePointAt(0);
      bytes += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
      if (bytes > max) break;
      cut += ch;
    }
    cut = cut.replace(/^[. ]+|[. ]+$/g, "");
    if (/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:[ .]|$)/i.test(cut)) cut = "_" + cut;
    return cut;
  }
  const defaults = () => ({
    pattern: "{job}_{seq}",
    job: "Studio",
    author: "",
    start: 1,
    step: 1,
    pad: 4,
    group: true,
    order: "name",
    fallback: "undated",
    manual: "",
    letter: "keep",
    spaces: "dash",
    extension: "keep",
    folders: "flat",
    find: "",
    replacement: "",
  });
  function groups(entries, opt) {
    const grouped = [],
      slots = new Map();
    for (const item of entries) {
      const sig = JSON.stringify([item.batch || 0, item.dir, key(item.stem)]);
      let g = opt.group ? slots.get(sig) : null;
      if (!g || g.extensions.has(key(item.ext))) {
        g = { items: [], extensions: new Set(), index: grouped.length };
        grouped.push(g);
        slots.set(sig, g);
      }
      g.items.push(item);
      g.extensions.add(key(item.ext));
    }
    for (const g of grouped) {
      const main = g.items.find((e) => !e.side && e.capture) || g.items.find((e) => !e.side) || g.items[0];
      const capture = g.items.find((e) => e.capture)?.capture;
      g.main = main;
      g.date =
        capture ||
        (opt.fallback === "modified"
          ? localDate(main.modified)
          : opt.fallback === "manual"
            ? opt.manual.replaceAll("-", "") + "000000"
            : "");
      g.source = capture ? "EXIF" : g.date ? (opt.fallback === "manual" ? "Manual" : "Modified") : "No date";
      g.camera = g.items.find((e) => e.camera)?.camera || "";
      g.lens = g.items.find((e) => e.lens)?.lens || "";
      g.conflict = g.items.some((e) => e.capture && e.capture !== capture);
    }
    const collate = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
    if (opt.order !== "input")
      grouped.sort((a, b) => {
        if (opt.order === "time") {
          if (a.date !== b.date) return (a.date || "~") < (b.date || "~") ? -1 : 1;
        }
        const n = collate.compare(a.main.path, b.main.path);
        return (opt.order === "reverse" ? -n : n) || a.index - b.index;
      });
    return grouped;
  }
  function plan(entries, opt, partLimit = limit) {
    if (!opt.pattern.trim()) throw Error("Enter a filename pattern.");
    if (/[{}]/.test(opt.pattern.replace(/\{(\w+)\}/g, (m, t) => (tokens.includes(t) ? "" : m))))
      throw Error("Unknown field. Use the token buttons below the pattern.");
    for (const k of ["step", "start", "pad"]) {
      const max = k === "pad" ? 9 : k === "step" ? 9999 : 99999999;
      if (!Number.isInteger(opt[k]) || opt[k] < (k === "start" ? 0 : 1) || opt[k] > max)
        throw Error("Check sequence numbers and digit width.");
    }
    if (opt.fallback === "manual" && !stamp(opt.manual + " 00:00:00"))
      throw Error("Select the shoot date for missing EXIF.");
    const list = groups(entries, opt),
      used = new Map(),
      paths = new Set(),
      rows = [];
    let part = 1,
      bytes = 0,
      renumbered = 0;
    for (const [i, g] of list.entries()) {
      const { main, date } = g;
      const seq = String(opt.start + i * opt.step).padStart(opt.pad, "0");
      const original = opt.find ? main.stem.replaceAll(opt.find, () => opt.replacement) : main.stem;
      const fields = {
        job: opt.job,
        author: opt.author,
        seq,
        original,
        folder: main.dir.split("/").at(-2) || "Loose",
        camera: g.camera || "Unknown-camera",
        lens: g.lens || "Unknown-lens",
        date: date.slice(0, 8) || "Undated",
        time: g.source === "Manual" ? "No-time" : date.slice(8) || "No-time",
        year: date.slice(0, 4) || "Undated",
        month: date.slice(4, 6) || "00",
        day: date.slice(6, 8) || "00",
        num: main.stem.match(/\d+(?!.*\d)/)?.[0] || "No-number",
      };
      const base = clean(
        opt.pattern.replace(/\{(\w+)\}/g, (_, k) => fields[k]),
        opt,
      );
      if (!base) throw Error("This pattern produces an empty name. Add a sequence or project name.");
      const prefix = opt.folders === "flat" ? "" : (clean(fields[opt.folders], opt, 68) || "Photos") + "/";
      const root = key(prefix + base);
      let n = used.get(root) || 1,
        out = base;
      while (used.has(key(prefix + out)) || g.items.some((e) => paths.has(key(prefix + out + "." + e.ext))))
        out = base + "-" + String(++n).padStart(2, "0");
      used.set(root, n);
      used.set(key(prefix + out), 1);
      if (out !== base) renumbered++;
      const sum = g.items.reduce((v, e) => v + e.size, 0);
      if (bytes && bytes + sum > partLimit) {
        part++;
        bytes = 0;
      }
      for (const e of g.items) {
        if (bytes && bytes + e.size > partLimit) {
          part++;
          bytes = 0;
        }
        bytes += e.size;
        const ext =
          opt.extension === "lower"
            ? e.ext.toLowerCase()
            : opt.extension === "upper"
              ? e.ext.toUpperCase()
              : e.ext;
        paths.add(key(prefix + out + "." + ext));
        rows.push({
          item: e,
          out: prefix + out + "." + ext,
          part,
          seq,
          source: g.source,
          date,
          paired: g.items.length > 1,
          conflict: g.conflict,
          suffix: out !== base,
          camera: g.camera,
          lens: g.lens,
        });
      }
    }
    return { rows, parts: rows.length ? part : 0, renumbered, sets: list.length };
  }
  function csv(rows) {
    const quote = (x) =>
      '"' + (/^\s*[=+@\-\t\r\n]/.test(String(x)) ? "'" : "") + String(x).replaceAll('"', '""') + '"';
    return (
      "\uFEFFOriginal,Output,ZIP part,Bytes,Sequence,Date source,Timestamp,Camera,Lens,Grouped,Adjusted,Conflicting times\r\n" +
      rows
        .map((r) =>
          [
            r.item.path,
            r.out,
            r.part,
            r.item.size,
            r.seq,
            r.source,
            r.date,
            r.camera,
            r.lens,
            r.paired,
            r.suffix,
            r.conflict,
          ]
            .map(quote)
            .join(","),
        )
        .join("\r\n") +
      "\r\n"
    );
  }
  return { limit, tokens, split, stamp, metadata, defaults, plan, csv };
})();
if (typeof module !== "undefined") module.exports = Rename;
