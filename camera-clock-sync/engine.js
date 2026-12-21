"use strict";
const CameraSync = (() => {
  function check(ok, msg = "Unsupported or damaged EXIF data.") {
    if (!ok) throw Error(msg);
  }
  function stamp(t) {
    const d = new Date(t * 1000);
    check(
      Number.isInteger(t) && d.getUTCFullYear() >= 1000 && d.getUTCFullYear() <= 9999,
      "Date is outside the supported years 1000–9999.",
    );
    return d.toISOString().slice(0, 19).replace("T", " ");
  }
  // Treat EXIF times as wall-clock readings. Never apply the browser's time zone.
  function parse(raw) {
    const s = raw.replace("T", " ").replace(/^(\d{4}):(\d\d):/, "$1-$2-");
    const time = Date.parse(s.replace(" ", "T") + "Z") / 1000;
    check(
      /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(s) && Number.isInteger(time) && stamp(time) === s,
      "Invalid capture time.",
    );
    return time;
  }
  const exif = (t) => stamp(t).replace(/^(\d{4})-(\d\d)-/, "$1:$2:");
  function inspect(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const text = (start, size) => String.fromCharCode(...bytes.subarray(start, start + size));
    check(bytes[0] === 255 && bytes[1] === 216, "Choose an original JPEG file.");
    let start = 0,
      end = 0,
      scan = false;
    for (let i = 2; i + 4 <= bytes.length;) {
      check(bytes[i] === 255, "Malformed JPEG header.");
      while (bytes[i] === 255) i++;
      const marker = bytes[i++];
      if (marker === 217) break;
      const len = v.getUint16(i);
      check(len >= 2 && i + len <= bytes.length, "Truncated JPEG header.");
      if (marker === 218) {
        scan = true;
        break;
      }
      if (marker === 225 && len >= 8 && text(i + 2, 6) === "Exif\0\0") {
        check(!start, "Multiple EXIF blocks. Review this JPEG separately.");
        start = i + 8;
        end = i + len;
      }
      i += len;
    }
    check(scan, "Missing JPEG image scan.");
    check(start, "No EXIF data. Choose an original camera JPEG.");
    const valid = (at, size) => check(at >= start && at + size <= end);
    const order = text(start, 2),
      little = order === "II";
    const u16 = (i) => {
      valid(i, 2);
      return v.getUint16(i, little);
    };
    const u32 = (i) => {
      valid(i, 4);
      return v.getUint32(i, little);
    };
    check((little || order === "MM") && u16(start + 2) === 42);
    const reserved = [[start, start + 8]],
      fields = [];
    function directory(offset) {
      const pos = start + offset;
      check(offset >= 8);
      const count = u16(pos),
        size = 6 + 12 * count;
      valid(pos, size);
      reserved.push([pos, pos + size]);
      const entries = new Map();
      for (let j = 0; j < count; j++) {
        const at = pos + 2 + j * 12,
          id = u16(at),
          kind = u16(at + 2),
          qty = u32(at + 4);
        const length = qty * ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4][kind] || 1);
        const location = length <= 4 ? at + 8 : start + u32(at + 8);
        const entry = { id, kind, qty, location, length };
        check(
          !entries.has(id) || ![0x8769, 0x9003, 0x9004, 0x132].includes(id),
          "Duplicate EXIF date or directory tag.",
        );
        entries.set(id, entry);
        fields.push(entry);
      }
      return entries;
    }
    const root = directory(u32(start + 4)),
      pointer = root.get(0x8769);
    check(pointer && pointer.kind === 4 && pointer.qty === 1, "Missing EXIF capture directory.");
    const tags = directory(u32(pointer.location));
    function ascii(e, max) {
      if (!e || e.kind !== 2 || e.qty < 1 || e.qty > max) return "";
      valid(e.location, e.qty);
      return text(e.location, e.qty).split("\0")[0].trim();
    }
    const dates = {};
    for (const [key, e] of [
      ["original", tags.get(0x9003)],
      ["digitized", tags.get(0x9004)],
      ["modified", root.get(0x132)],
    ]) {
      if (!e) continue;
      if (e.kind !== 2 || e.qty !== 20) {
        check(key !== "original", "Unsupported capture time format.");
        continue;
      }
      const a = e.location;
      valid(a, 20);
      check(bytes[a + 19] === 0);
      check(!reserved.some(([x, y]) => a < y && x < a + 20));
      for (const other of fields) {
        if (other === e || other.length <= 4) continue;
        const x = other.location;
        if (x < a + 20 && x + other.length > a)
          check(false, "Overlapping metadata fields. Skipped to preserve the file.");
      }
      const raw = text(a, 19);
      if (!/^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d$/.test(raw) && key !== "original") continue;
      dates[key] = { at: a, time: parse(raw) };
    }
    check(dates.original, "Missing DateTimeOriginal. File time is not a capture time.");
    const sub = ascii(tags.get(0x9291), 20);
    return {
      dates,
      time: dates.original.time,
      model: ascii(root.get(0x110), 128),
      zone: ascii(tags.get(0x9011), 8),
      sub: /^\d+$/.test(sub) ? sub : "",
    };
  }
  function shift(t, rule) {
    const { offset, first, last, endOffset } = rule;
    check(Number.isSafeInteger(offset), "Enter a whole-second correction.");
    let delta = offset;
    if (rule.drift) {
      check(
        Number.isInteger(first) && Number.isInteger(last) && first < last,
        "Choose a later second reference.",
      );
      check(
        Number.isSafeInteger(endOffset) && last + endOffset > first + offset,
        "Corrected references must stay in time order.",
      );
      delta = Math.round(offset + ((t - first) * (endOffset - offset)) / (last - first));
    }
    stamp(t + delta);
    return delta;
  }
  function patch(bytes, delta, linked = false) {
    const info = inspect(bytes);
    const out = new Uint8Array(bytes);
    for (const [key, field] of Object.entries(info.dates)) {
      if (key !== "original" && !linked) continue;
      const s = exif(field.time + delta);
      for (let j = 0; j < 19; j++) out[field.at + j] = s.charCodeAt(j);
    }
    check(inspect(out).time === info.time + delta, "Could not verify corrected time.");
    return out;
  }
  function order(a, b) {
    const diff = a.corrected - b.corrected;
    if (diff) return diff;
    const x = a.sub.padEnd(20, "0"),
      y = b.sub.padEnd(20, "0");
    return x < y ? -1 : x > y ? 1 : a.id - b.id;
  }
  function filename(row, i, prefix) {
    const clean =
      row.name
        .replace(/\.[^.]+$/, "")
        .replace(/[^\p{L}\p{N} ._-]/gu, "_")
        .replace(/^[. ]+/, "")
        .slice(0, 80) || "image";
    const sequence = String(i + 1).padStart(4, "0");
    return (
      sequence +
      "_" +
      (prefix ? stamp(row.corrected).replace(/[-:]/g, "").replace(" ", "_") + "_" : "") +
      clean +
      ".jpg"
    );
  }
  function csv(rows) {
    const quote = (x) =>
      '"' + (/^\s*[=+@-]/.test(String(x)) ? "'" : "") + String(x).replaceAll('"', '""') + '"';
    return (
      "\uFEFFCamera,Input,Original,Corrected,Shift seconds,Subsecond digits,EXIF offset,Output\r\n" +
      rows
        .map((r) =>
          [r.camera, r.name, stamp(r.time), stamp(r.corrected), r.corrected - r.time, r.sub, r.zone, r.output]
            .map(quote)
            .join(","),
        )
        .join("\r\n") +
      "\r\n"
    );
  }
  return { stamp, parse, exif, inspect, shift, patch, order, filename, csv };
})();
if (typeof module !== "undefined") module.exports = CameraSync;
