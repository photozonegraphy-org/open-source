"use strict";
// Offsets are UTF-16 indices, matching textarea selectionStart/selectionEnd.
const TextPrivacy = (() => {
  const groups = {
    email: ["Email", "EMAIL"],
    phone: ["Phone", "PHONE"],
    number: ["Long numbers", "NUMBER"],
    ip: ["IP addresses", "IP"],
    link: ["Web links", "LINK"],
    handle: ["@handles", "HANDLE"],
    date: ["Numeric dates", "DATE"],
    secret: ["Secret fields", "SECRET"],
    id: ["UUIDs", "ID"],
    custom: ["Custom terms", "TERM"],
  };
  const defaults = Object.keys(groups);
  const limit = 250000;
  function scan(source, options = {}) {
    if (source.length > limit) throw Error("Use up to 250,000 characters. Split the text and try again.");
    const enabled = new Set(options.enabled ?? defaults);
    const terms = [
      ...new Set(
        (options.terms || "")
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ];
    if (terms.length > 60 || terms.some((s) => s.length > 256))
      throw Error("Use up to 60 terms, each up to 256 characters.");
    const spans = [];
    function add(start, end, type) {
      if (spans.length >= 30000) throw Error("Too many matches. Split the input into smaller sections.");
      spans.push({ start, end, type });
    }
    function detect(key, re, test) {
      if (!enabled.has(key)) return;
      for (const m of source.matchAll(re)) {
        if (test && !test(m[0], m.index)) continue;
        add(m.index, m.index + m[0].length, key);
      }
    }
    // Bound repetitions on long unbroken input. The domain need not have a public suffix.
    detect("email", /[\p{L}\p{N}\p{M}.!#$%&'*+/=?^_{}|~-]{1,128}@[\p{L}\p{N}\p{M}_.-]*[\p{L}\p{N}]/gu);
    detect("link", /\b(?:https?:\/\/|ftp:\/\/|www\.)[^\s<>"']+/gi);
    detect("handle", /(?<![\p{L}\p{N}._%+-])@[\p{L}\p{N}_.-]+/gu);
    detect("date", /(?<!\d)(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})(?!\d)/g);
    detect("id", /\b[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}\b/gi);
    detect("ip", /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\d)/g, (s) => s.split(".").every((v) => +v <= 255));
    // IPv6 including compressed and IPv4-mapped forms.
    detect("ip", /(?<![\da-f:])[\da-f:]{2,39}(?:\.\d{1,3}){0,3}(?![\da-f:])/gi, (s) => {
      if (!s.includes(":")) return false;
      if (s.includes(".")) s = s.replace(/\d{1,3}(?:\.\d{1,3}){3}$/, "0:0");
      const halves = s.split("::");
      const parts = halves.flatMap((v) => (v ? v.split(":") : []));
      return (
        parts.every((x) => /^[a-f\d]{1,4}$/i.test(x)) &&
        (halves.length === 1 ? parts.length === 8 : halves.length === 2 && parts.length < 8)
      );
    });
    detect(
      "phone",
      /(?<!\d)(?:\(?\+[ \t]*)?(?:\(\d{1,5}\)[ .-]*)?\d(?:[(). \t-]{0,4}\d){5,14}(?:[ \t]*(?:ext\.?|x)[ \t]*\d+)?(?!\d)/gi,
      (s, index) =>
        s.replace(/\D/g, "").length >= 7 &&
        (!enabled.has("number") ||
          !/^\d{6,9}$/.test(s) ||
          /(?:phone|tel|call)[: ]*$/i.test(source.slice(Math.max(0, index - 16), index))) &&
        (!enabled.has("number") || s.replace(/\D/g, "").length <= 15 || /ext\.|x\d/i.test(s)) &&
        !/^(?:\d{4}[-.]\d{1,2}[-.]\d{1,2}|\d{1,2}[-.]\d{1,2}[-.]\d{4})$/.test(s) &&
        !/^(\d{1,3}\.){3}\d{1,3}$/.test(s),
    );
    detect(
      "number",
      /(?<!\d)\d(?:[ -]?\d){5,}(?!\d)/g,
      (s) => !/^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}-\d{1,2}-\d{4})$/.test(s),
    );
    if (enabled.has("secret")) {
      // Cover the complete assignment line to avoid leaking quoted values with spaces.
      let pos = 0;
      for (const line of source.split("\n")) {
        if (
          /(?:\b|_)(?:password|passwd|pwd|authorization|api[-_ ]?key|access[-_ ]?token|refresh[-_ ]?token|auth[-_ ]?token|token|secret|cookie|set-cookie|client[-_ ]?secret)["']?[ \t]*[:=]|\bbearer[ \t]+\S/i.test(
            line,
          )
        )
          add(pos, pos + line.length, "secret");
        pos += line.length + 1;
      }
    }
    if (enabled.has("custom"))
      for (const term of terms) {
        const escaped = term.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
        // Look ahead to include overlapping custom matches (e.g. ABABA).
        const re = new RegExp("(?=(" + escaped + "))", options.caseSensitive ? "gu" : "giu");
        for (const m of source.matchAll(re)) add(m.index, m.index + m[1].length, "custom");
      }
    // Coalesce overlaps before substitution so a smaller match cannot leave
    // the end of a longer match visible. Prefer the higher priority label.
    const priority = ["secret", "link", "email", "id", "ip", "custom", "date", "phone", "number", "handle"];
    spans.sort((a, b) => a.start - b.start || b.end - a.end);
    const merged = [];
    for (const s of spans) {
      const last = merged.at(-1);
      if (!last || s.start >= last.end) merged.push({ ...s });
      else {
        last.end = Math.max(last.end, s.end);
        if (priority.indexOf(s.type) < priority.indexOf(last.type)) last.type = s.type;
      }
    }
    if (merged.length > 5000) throw Error("More than 5,000 regions found. Split the input before exporting.");
    if (enabled.has("number"))
      for (const r of merged) {
        const raw = source.slice(r.start, r.end);
        if (r.type === "phone" && /^[0-9 -]+$/.test(raw) && raw.replace(/\D/g, "").length >= 16)
          r.type = "number";
      }
    return merged;
  }
  function render(source, regions, mode = "labels", kept = new Set()) {
    const counts = {},
      ids = new Map(),
      serial = {},
      ranges = [];
    let output = "",
      cursor = 0,
      covered = 0;
    for (const [i, m] of regions.entries()) {
      const original = source.slice(m.start, m.end);
      output += source.slice(cursor, m.start);
      cursor = m.end;
      const start = output.length;
      const keep = kept.has(i);
      if (keep) output += original;
      else {
        counts[m.type] = (counts[m.type] || 0) + 1;
        covered++;
        const key = m.type + "\0" + original;
        if (!ids.has(key)) {
          serial[m.type] = (serial[m.type] || 0) + 1;
          ids.set(key, serial[m.type]);
        }
        const tag = groups[m.type][1];
        output +=
          mode === "blocks"
            ? "████"
            : mode === "plain"
              ? "[REDACTED]"
              : mode === "remove"
                ? ""
                : "[" + tag + "_" + ids.get(key) + "]";
      }
      ranges.push({ start, end: output.length, keep });
    }
    output += source.slice(cursor);
    return { output, ranges, counts, covered };
  }
  return { groups, defaults, limit, scan, render };
})();
if (typeof module !== "undefined") module.exports = TextPrivacy;
