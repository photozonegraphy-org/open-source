"use strict";
const CsvCleaner = (() => {
  const MAX = 8 * 1024 * 1024,
    CELLS = 600000,
    MAX_ROWS = 100000,
    MAX_COLS = 250;
  const delimiters = [",", "\t", ";", "|"];
  function decode(buffer, encoding = "auto") {
    const bytes = new Uint8Array(buffer);
    if (encoding === "auto")
      encoding =
        bytes[0] === 255 && bytes[1] === 254
          ? "utf-16le"
          : bytes[0] === 254 && bytes[1] === 255
            ? "utf-16be"
            : "utf-8";
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
      if (text.includes("\0")) throw Error();
      return text;
    } catch {
      throw Error(
        "Cannot read this encoding. Try Windows-1252 or UTF-16. For Excel workbooks, first save as CSV.",
      );
    }
  }
  // Count delimiters outside quoted fields across complete records.
  function detect(text) {
    let quoted = false,
      counts = [0, 0, 0, 0],
      lines = [];
    for (let i = 0; i < text.length && lines.length < 32; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') i++;
        else quoted = !quoted;
      } else if (!quoted) {
        if (c === "\r" || c === "\n") {
          if (counts.some(Boolean)) lines.push(counts);
          counts = [0, 0, 0, 0];
        } else {
          const k = delimiters.indexOf(c);
          if (k >= 0) counts[k]++;
        }
      }
    }
    if (counts.some(Boolean)) lines.push(counts);
    let winner = ",",
      best = 0;
    for (const [i, d] of delimiters.entries()) {
      const freq = new Map();
      for (const row of lines) if (row[i]) freq.set(row[i], 1 + (freq.get(row[i]) || 0));
      for (const [size, n] of freq) {
        const score = n * 1000 + Math.min(size, 250) + (lines[0]?.[i] === size ? 500 : 0);
        if (score > best) {
          best = score;
          winner = d;
        }
      }
    }
    return winner;
  }
  function parse(text, delimiter = "auto") {
    text = text.replace(/^\uFEFF/, "");
    if (!text.length) throw Error("This file is empty.");
    if (text.includes("\0")) throw Error("Unexpected binary content. Choose a plain text file.");
    if (delimiter === "auto") delimiter = detect(text);
    const rows = [];
    let row = [],
      start = 0,
      quoted = false,
      closed = false,
      cell = "",
      line = 1,
      first = 1,
      width = 0,
      count = 0;
    function fail(message) {
      throw Error("Line " + line + " · " + message);
    }
    function push(end) {
      if (++count > CELLS || row.length >= MAX_COLS)
        fail("File exceeds the cell or column limit. Check the delimiter.");
      row.push(closed ? cell : text.slice(start, end));
      closed = false;
      cell = "";
    }
    function record() {
      if (rows.length > MAX_ROWS) fail("More than 100,000 records.");
      width = Math.max(width, row.length);
      rows.push({ values: row, line: first });
      row = [];
    }
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            i++;
            continue;
          }
          cell = text.slice(start + 1, i).replaceAll('""', '"');
          quoted = false;
          closed = true;
        } else if (c === "\n" || (c === "\r" && text[i + 1] !== "\n")) line++;
        continue;
      }
      if (c === delimiter) {
        push(i);
        start = i + 1;
      } else if (c === "\n" || c === "\r") {
        push(i);
        record();
        if (c === "\r" && text[i + 1] === "\n") i++;
        first = ++line;
        start = i + 1;
      } else if (closed) {
        if (c !== " " && c !== "\t") fail("Unexpected text after a quoted field. Check the delimiter.");
      } else if (c === '"') {
        if (i !== start)
          fail("Unexpected quote. Double quotes inside a quoted field must be escaped in pairs.");
        quoted = true;
      }
    }
    if (quoted) fail("Unclosed quoted field starting in the record on line " + first + ".");
    if (row.length || start < text.length) {
      push(text.length);
      record();
    }
    return { rows, width, delimiter };
  }
  function unique(names) {
    const used = new Set();
    return names.map((name, i) => {
      const base = name.trim() || "Column " + (i + 1);
      let label = base,
        n = 2;
      while (used.has(label.toLowerCase())) label = base + " (" + n++ + ")";
      used.add(label.toLowerCase());
      return label;
    });
  }
  function merge(files, header = true) {
    const names = [],
      index = new Map(),
      records = [];
    let cells = 0,
      uneven = 0;
    for (const f of files) {
      const first = f.rows[0].values,
        occ = new Map(),
        map = [];
      const expected = header ? first.length : f.width;
      for (let i = 0; i < f.width; i++) {
        const raw = header ? (first[i] || "").trim() : "";
        const key = raw ? "name:" + raw.toLowerCase() : "position:" + i;
        if (raw.length > 4096)
          throw Error(
            "Header too long. Turn off the first-row header option if the file contains only data.",
          );
        const nth = (occ.get(key) || 0) + 1;
        occ.set(key, nth);
        const id = JSON.stringify([key, nth]);
        if (!index.has(id)) {
          index.set(id, names.length);
          names.push(raw || "Column " + (i + 1));
        }
        map.push(index.get(id));
      }
      for (let i = header ? 1 : 0; i < f.rows.length; i++) {
        const r = f.rows[i];
        if (
          records.length >= MAX_ROWS ||
          names.length > MAX_COLS ||
          (records.length + 1) * names.length > CELLS
        )
          throw Error("Merged table exceeds 100,000 rows, 250 columns or 600,000 cells.");
        const ragged = r.values.length !== expected;
        if (ragged) uneven++;
        records.push({ file: f.name, line: r.line, row: r.values, map, ragged });
      }
      cells += f.rows.length * f.width;
      if (cells > CELLS || names.length > MAX_COLS)
        throw Error("Too many cells or columns. Split the files into smaller sets.");
    }
    return {
      names: unique(names),
      rows: records.map(({ file, line, row, map, ragged }) => {
        const values = Array(names.length).fill("");
        row.forEach((v, i) => (values[map[i]] = v));
        return { file, line, values, ragged };
      }),
      uneven,
    };
  }
  function clean(data, opt) {
    const { columns, keys } = opt;
    const seen = new Set(),
      kept = [],
      removed = [];
    let blank = 0,
      duplicate = 0,
      changed = 0;
    const col = columns.filter((c) => c.include);
    if (!col.length) throw Error("Keep at least one column.");
    let volume = 0;
    for (const r of data.rows) {
      if (opt.blank && r.values.every((x) => !x.trim())) {
        blank++;
        removed.push({ ...r, reason: "Empty" });
        continue;
      }
      const values = r.values.slice();
      for (const c of columns) {
        if (!c.include) continue;
        let v = values[c.id];
        if (opt.trim) v = v.trim();
        if (opt.collapse) v = v.replace(/[ \t]+/g, " ");
        if (c.casing === "lower") v = v.toLowerCase();
        if (c.casing === "upper") v = v.toUpperCase();
        if (!v && c.fill) v = c.fill;
        volume += v.length;
        if (volume > 16000000)
          throw Error("Cleaned data is too large. Shorten fill values or split your files.");
        values[c.id] = v;
      }
      kept.push({ ...r, original: r.values, values });
    }
    const ids = keys.length ? keys : col.map((c) => c.id);
    const out = [];
    if (opt.keep === "last") kept.reverse();
    for (const r of kept) {
      if (opt.keep !== "all") {
        const fields = ids.map((i) => r.values[i]);
        const key = JSON.stringify(opt.fold ? fields.map((v) => v.toLowerCase()) : fields);
        // Incomplete identifiers are never evidence of a match.
        if (!keys.length || ids.every((i) => r.original[i].trim() && r.values[i].trim())) {
          if (seen.has(key)) {
            duplicate++;
            removed.push({ ...r, values: r.original, reason: "Duplicate" });
            continue;
          }
          seen.add(key);
        }
      }
      for (const c of col) if (r.original[c.id] !== r.values[c.id]) changed++;
      out.push(r);
    }
    if (opt.keep === "last") out.reverse();
    return { out, removed, blank, duplicate, changed, col };
  }
  function encode(headers, rows, opts) {
    const { format, protect, bom } = opts;
    let guarded = 0,
      volume = 0;
    const json = format === "json";
    const delim = format === "tsv" ? "\t" : format === "semi" ? ";" : ",";
    function quote(text) {
      if (protect && /^(?:[\t\r\n]|\s*[=+@-])/.test(text) && !/^-\d+(?:\.\d+)?$/.test(text)) {
        text = "'" + text;
        guarded++;
      }
      return text.includes(delim) || /["\r\n]|^\s|\s$/.test(text)
        ? '"' + text.replaceAll('"', '""') + '"'
        : text;
    }
    const lines = [];
    function add(line) {
      if ((volume += line.length + 2) > 24000000)
        throw Error("Output is too large. Export fewer columns or rows.");
      lines.push(line);
    }
    if (!json) add(headers.map(quote).join(delim));
    for (const row of rows) {
      if (json) add(JSON.stringify(Object.fromEntries(headers.map((h, i) => [h, row[i]]))));
      else add(row.map(quote).join(delim));
    }
    const text = json ? "[" + lines.join(",\n") + "]" : (bom ? "\uFEFF" : "") + lines.join("\r\n") + "\r\n";
    return { text, guarded };
  }
  return { MAX, decode, parse, detect, merge, unique, clean, encode };
})();
if (typeof module !== "undefined") module.exports = CsvCleaner;
