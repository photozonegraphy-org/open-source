"use strict";
const Delivery = (() => {
  const MiB = 1048576;
  const presets = {
    "Client gallery": { type: "jpeg", maxMB: 5, minEdge: 1200, maxEdge: 3000 },
    "Full resolution": { type: "any", maxMB: 0, minEdge: 3000, maxEdge: 0 },
    "Web portfolio": { type: "any", maxMB: 1, minEdge: 0, maxEdge: 2048 },
    "Email proofs": { type: "jpeg", maxMB: 1, minEdge: 0, maxEdge: 1600 },
    "Print 4 × 6": {
      type: "jpeg",
      maxMB: 0,
      minEdge: 0,
      maxEdge: 0,
      paper: true,
      width: 6,
      height: 4,
      ppi: 300,
    },
    "Print 8 × 10": {
      type: "jpeg",
      maxMB: 0,
      minEdge: 0,
      maxEdge: 0,
      paper: true,
      width: 10,
      height: 8,
      ppi: 300,
    },
    "Basic checks": { type: "any", maxMB: 0, minEdge: 0, maxEdge: 0 },
  };
  const defaults = {
    ...presets["Client gallery"],
    gps: true,
    author: false,
    dupes: true,
    names: true,
    paper: false,
    width: 6,
    height: 4,
    ppi: 300,
  };
  const bounds = {
    maxMB: [0, 50],
    minEdge: [0, 32000],
    maxEdge: [0, 32000],
    width: [0.1, 200],
    height: [0.1, 200],
    ppi: [1, 1200],
  };
  function validate(p) {
    for (const [k, [min, max]] of Object.entries(bounds)) {
      if (!p.paper && ["width", "height", "ppi"].includes(k)) continue;
      const x = p[k];
      if (
        !Number.isFinite(x) ||
        x < min ||
        x > max ||
        (["maxEdge", "minEdge", "ppi"].includes(k) && !Number.isInteger(x))
      )
        throw Error("Check the limits and print dimensions.");
    }
    if (p.maxEdge && p.minEdge > p.maxEdge) throw Error("Minimum long edge exceeds maximum.");
  }
  function header(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const read = (i, n) => String.fromCharCode(...bytes.subarray(i, i + n));
    const len = bytes.length;
    if (len < 12) throw Error("Empty or incomplete file");
    if (bytes[0] === 255 && bytes[1] === 216) {
      let w = 0,
        h = 0,
        meta = false,
        scan = 0;
      for (let i = 2; i + 3 < len;) {
        if (bytes[i++] !== 255) break;
        while (bytes[i] === 255) i++;
        const marker = bytes[i++];
        if (marker === 217 || i + 2 > len) break;
        const n = v.getUint16(i);
        if (n < 2 || i + n > len) break;
        if (marker === 218) {
          scan = i + n;
          break;
        }
        if (marker === 225 || marker === 237) meta = true;
        if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker) && n >= 8) {
          h = v.getUint16(i + 3);
          w = v.getUint16(i + 5);
        }
        i += n;
      }
      if (!w || !h) throw Error("Invalid JPEG dimensions");
      let end = false;
      for (let i = len - 1; scan && i > scan; i--)
        if (bytes[i] === 217 && bytes[i - 1] === 255) {
          end = true;
          break;
        }
      return { type: "jpeg", w, h, meta, broken: !end };
    }
    if (read(0, 8) === "\x89PNG\r\n\x1a\n" && len >= 33 && read(12, 4) === "IHDR") {
      let meta = false,
        animated = false,
        end = false;
      for (let i = 8; i + 12 <= len;) {
        const n = v.getUint32(i),
          tag = read(i + 4, 4);
        if (i + n + 12 > len) break;
        if (["eXIf", "iTXt", "tEXt", "zTXt"].includes(tag)) meta = true;
        if (tag === "acTL") animated = true;
        if (tag === "IEND") {
          end = n === 0;
          break;
        }
        i += n + 12;
      }
      return { type: "png", w: v.getUint32(16), h: v.getUint32(20), meta, animated, broken: !end };
    }
    if (read(0, 4) === "RIFF" && read(8, 4) === "WEBP" && len >= 30) {
      let w = 0,
        h = 0,
        meta = false,
        animated = false;
      const tag = read(12, 4);
      if (tag === "VP8X") {
        w = 1 + (v.getUint32(24, true) & 0xffffff);
        h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
        meta = !!(bytes[20] & 12);
        animated = !!(bytes[20] & 2);
      } else if (tag === "VP8 ") {
        w = v.getUint16(26, true) & 16383;
        h = v.getUint16(28, true) & 16383;
      } else if (tag === "VP8L") {
        const bits = v.getUint32(21, true);
        w = 1 + (bits & 16383);
        h = 1 + ((bits >>> 14) & 16383);
      }
      return { type: "webp", w, h, meta, animated, broken: v.getUint32(4, true) + 8 > len };
    }
    throw Error("Unsupported or invalid file");
  }
  function metadata(buffer, reader, hasTags) {
    try {
      const tags = reader.load(buffer, { expanded: true });
      const entries = [tags.exif, tags.xmp, tags.iptc].filter(Boolean);
      const fields = entries.flatMap(Object.keys);
      const gps = !!(tags.gps && Object.keys(tags.gps).length) || fields.some((k) => /^gps/i.test(k));
      const author = fields.some((k) =>
        /^(artist|creator|copyright|by-line|ownername|cameraownername|bodyserialnumber|lensserialnumber|serialnumber)$/i.test(
          k,
        ),
      );
      return { gps, author, unknown: hasTags && !fields.length };
    } catch {
      return { gps: false, author: false, unknown: hasTags };
    }
  }
  function printInfo(w, h, p) {
    const long = Math.max(w, h),
      short = Math.min(w, h),
      a = Math.max(p.width, p.height),
      b = Math.min(p.width, p.height);
    const ppi = Math.min(long / a, short / b);
    return { ppi, crop: Math.max(0, 1 - (ppi * ppi * a * b) / (w * h)) };
  }
  function counts(rows, field) {
    const m = new Map();
    for (const row of rows) if (row[field]) m.set(row[field], (m.get(row[field]) || 0) + 1);
    return m;
  }
  function audit(rows, p) {
    validate(p);
    const hashes = counts(rows, "hash"),
      names = counts(rows, "key");
    return rows.map((row) => {
      const issues = [],
        add = (code, label) => issues.push({ code, label });
      let print = null;
      if (row.error) add("read", row.error);
      else {
        const edge = Math.max(row.w, row.h);
        if (row.broken) add("read", "Incomplete file structure");
        if (row.animated) add("read", "Animation detected");
        if (row.ext !== row.type) add("format", "Extension mismatch");
        if (p.type === "jpeg" && row.type !== "jpeg") add("format", "JPEG required");
        if (p.maxMB && row.size > p.maxMB * 1e6) add("size", "Over " + p.maxMB + " MB");
        if (edge < p.minEdge) add("dimensions", "Below " + p.minEdge + " px");
        if (p.maxEdge && edge > p.maxEdge) add("dimensions", "Above " + p.maxEdge + " px");
        if (p.paper) {
          print = printInfo(row.w, row.h, p);
          if (print.ppi < p.ppi) add("print", "Below " + p.ppi + " PPI");
          if (print.crop > 0.010000001) add("crop", "Print crop " + (print.crop * 100).toFixed(1) + "%");
        }
        if (p.gps && row.gps) add("metadata", "GPS tags");
        if (p.author && row.author) add("metadata", "Owner or serial tags");
        if ((p.gps || p.author) && row.unknown) add("metadata", "Metadata unverified");
        if (p.dupes && !row.hash) add("duplicate", "Hash unavailable");
        if (p.dupes && hashes.get(row.hash) > 1) add("duplicate", "Identical content");
      }
      if (p.names && names.get(row.key) > 1) add("name", "Repeated filename");
      return {
        row,
        print,
        issues,
        status: issues.some((i) => i.code === "read") ? "Blocked" : issues.length ? "Review" : "Pass",
      };
    });
  }
  function fit(w, h, limit) {
    const k = limit ? Math.min(limit / Math.max(w, h), 1) : 1;
    return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
  }
  function report(results) {
    const cell = (x) =>
      '"' + (/^\s*[=+@-]/.test(String(x)) ? "'" : "") + String(x).replaceAll('"', '""') + '"';
    const lines = [
      "File,Bytes,Format,Width,Height,GPS tags,Owner or serial tags,Print PPI,Crop percent,Result,Findings,Prepared copy",
    ];
    for (const { row: r, print, issues, status } of results) {
      const tag = (value) =>
        r.error || r.unknown || r.broken || r.animated ? "Unknown" : value ? "Detected" : "Not detected";
      lines.push(
        [
          r.path,
          r.size,
          r.type || "",
          r.w || "",
          r.h || "",
          tag(r.gps),
          tag(r.author),
          print ? Math.floor(print.ppi) : "",
          print ? (print.crop * 100).toFixed(2) : "",
          status,
          issues.map((i) => i.label).join(" | "),
          r.out || "",
        ]
          .map(cell)
          .join(","),
      );
    }
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }
  return { MiB, presets, defaults, header, metadata, printInfo, validate, audit, fit, report };
})();
if (typeof module !== "undefined") module.exports = Delivery;
