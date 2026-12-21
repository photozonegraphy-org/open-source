"use strict";
const LensUsage = (() => {
  const fields = {
    mm: "Focal length",
    aperture: "Aperture",
    iso: "ISO",
    shutter: "Shutter speed",
    hour: "Time of day",
  };
  const round = (v, k = 2) => Number(v.toFixed(k));
  const positive = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  function raw(tag) {
    const v = tag?.value;
    return Array.isArray(v) && v.length === 1 ? v[0] : v;
  }
  function numeric(tag) {
    const v = raw(tag);
    if (Array.isArray(v)) return v.length === 2 ? positive(v[0] / v[1]) : null;
    return positive(Number(v));
  }
  function label(tag) {
    const v = raw(tag);
    return typeof v === "string"
      ? v
          .replace(/[\x00-\x1F\x7F]/g, " ")
          .trim()
          .replace(/\s+/g, " ")
          .slice(0, 160)
      : "";
  }
  function dateOf(v) {
    const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(v);
    if (!m || +m[1] < 1000 || +m[4] > 23 || +m[5] > 59 || +m[6] > 59) return "";
    const s = m.slice(1, 4).join("-");
    const d = new Date(s + "T00:00:00Z");
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s ? s + " " + v.slice(11) : "";
  }
  function read(name, t) {
    const make = label(t.Make),
      model = label(t.Model);
    const camera =
      make && model && !model.toLowerCase().startsWith(make.toLowerCase())
        ? make + " " + model
        : model || make;
    const lens = label(t.LensModel);
    const focal = numeric(t.FocalLength),
      equiv = numeric(t.FocalLengthIn35mmFilm);
    const iso = numeric(t.PhotographicSensitivity) || numeric(t.ISOSpeedRatings) || numeric(t.ISOSpeed);
    const aperture = numeric(t.FNumber),
      shutter = numeric(t.ExposureTime);
    const date = dateOf(label(t.DateTimeOriginal));
    return {
      name,
      camera,
      lens,
      focal,
      equiv,
      iso,
      aperture,
      shutter,
      date,
      hour: date ? +date.slice(11, 13) : null,
      status:
        camera || lens || focal || equiv || aperture || iso || shutter || date ? "Read" : "No shooting tags",
    };
  }
  function parse(name, buffer, reader) {
    try {
      return read(name, reader.load(buffer, { expanded: true }).exif || {});
    } catch {
      return { name, status: "Unreadable" };
    }
  }
  function select(rows, f) {
    const out = [];
    for (const r of rows) {
      if ((f.camera && r.camera !== f.camera) || (f.lens && r.lens !== f.lens)) continue;
      const d = r.date?.slice(0, 10);
      if ((f.start && (!d || d < f.start)) || (f.end && (!d || d > f.end))) continue;
      const mm = f.basis === "equiv" ? r.equiv : f.basis === "custom" ? r.focal * f.crop : r.focal;
      out.push({ ...r, mm: positive(mm) });
    }
    return out;
  }
  function distribution(rows, key) {
    const map = new Map();
    for (const r of rows) {
      let x = r[key];
      if (x == null || x === "") continue;
      if (key === "mm" || key === "aperture") x = round(x, 3);
      map.set(x, (map.get(x) || 0) + 1);
    }
    return [...map]
      .map(([value, n]) => ({ value, n }))
      .sort(
        (a, b) =>
          b.n - a.n || (typeof a.value === "string" ? a.value.localeCompare(b.value) : a.value - b.value),
      );
  }
  function summary(rows, key) {
    const groups = distribution(rows, key),
      total = groups.reduce((s, r) => s + r.n, 0);
    const bars = groups.slice(0, 12).sort((a, b) => a.value - b.value);
    return { groups, total, bars };
  }
  function median(data) {
    if (!data.length) return null;
    const a = [...data].sort((a, b) => a - b);
    return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2;
  }
  function format(v, k) {
    if (v == null) return "—";
    if (k === "hour") return String(v).padStart(2, "0") + ":00";
    if (k === "shutter") return v <= 0.5 ? "1/" + round(1 / v, 2) + " s" : round(v, 4) + " s";
    if (k === "aperture") return "f/" + round(v, 3);
    if (k === "mm" || k === "equiv" || k === "focal") return round(v, 3) + " mm";
    return String(v);
  }
  const near = (mm, f, tolerance) => mm != null && Math.abs(mm - f) <= (f * tolerance) / 100 + 1e-9;
  function primes(rows, tolerance) {
    const available = rows.filter((r) => r.mm != null);
    return [14, 20, 24, 28, 35, 40, 50, 56, 70, 85, 100, 105, 135, 200, 300, 400, 600]
      .map((value) => ({ value, n: available.filter((r) => near(r.mm, value, tolerance)).length }))
      .sort((a, b) => b.n - a.n || a.value - b.value);
  }
  function csv(rows, basis) {
    const cell = (v) => {
      const s = String(v ?? "");
      return '"' + (/^[\s\u0000-\u001f]*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
    };
    const lines = [
      [
        "Filename",
        "Status",
        "Camera",
        "Lens",
        "Capture time",
        "Focal length (mm)",
        "Reported 35mm equivalent (mm)",
        "Analysis mm",
        "Basis",
        "Aperture",
        "Exposure (seconds)",
        "ISO",
      ],
    ];
    for (const r of rows)
      lines.push([
        r.name,
        r.status,
        r.camera,
        r.lens,
        r.date,
        r.focal,
        r.equiv,
        r.mm,
        basis,
        r.aperture,
        r.shutter,
        r.iso,
      ]);
    return "\uFEFF" + lines.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
  }
  function demo() {
    let seed = 149;
    const pick = (a) => {
      seed = (seed * 16807) % 2147483647;
      return a[seed % a.length];
    };
    return Array.from({ length: 240 }, (_, i) => {
      const small = i % 4 === 3;
      const lens = small
        ? "16–55mm F2.8"
        : i % 5 === 0
          ? "70–200mm F2.8"
          : i % 3 === 0
            ? "35mm F1.8"
            : "24–70mm F2.8";
      const focal = small
        ? pick([16, 23, 23, 33, 35, 55])
        : i % 5 === 0
          ? pick([70, 85, 85, 105, 135, 200])
          : i % 3 === 0
            ? 35
            : pick([24, 24, 28, 35, 35, 40, 50, 50, 70]);
      const hour = pick([7, 8, 10, 12, 15, 16, 16, 17, 17, 18, 19]);
      const date =
        "2026-05-" +
        (12 + (i % 3)) +
        " " +
        String(hour).padStart(2, "0") +
        ":" +
        String(i % 60).padStart(2, "0") +
        ":00";
      return {
        name: "SAMPLE_" + (1001 + i) + ".JPG",
        camera: small ? "Camera B · APS-C" : "Camera A · Full frame",
        lens,
        focal,
        equiv: Math.round(focal * (small ? 1.5 : 1)),
        date,
        hour,
        status: "Read",
        shutter: 1 / pick([125, 250, 500, 500, 1000]),
        iso: pick([100, 100, 200, 200, 200, 400, 800, 1600]),
        aperture: pick([2.8, 2.8, 3.2, 4, 4, 5.6, 8]),
      };
    });
  }
  function kit(rows, str, t) {
    const values = str.split(",").map((s) => s.trim());
    if (values.length > 10 || values.some((s) => !/^\d+(?:\.\d+)?$/.test(s) || +s < 0.1 || +s > 10000))
      return null;
    const targets = [...new Set(values.map(Number))];
    const known = rows.filter((r) => r.mm != null);
    const inside = (r) => r.mm != null && targets.some((v) => near(r.mm, v, t));
    const outside = (r) => r.mm != null && !inside(r);
    return { targets, inside, outside, n: known.filter(inside).length, total: known.length };
  }
  return { kit, fields, read, parse, select, distribution, summary, median, format, near, primes, csv, demo };
})();
if (typeof module !== "undefined") module.exports = LensUsage;
