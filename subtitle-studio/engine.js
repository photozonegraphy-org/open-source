"use strict";
const Subtitles = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    ms = (t) => Math.round(1000 * t) / 1000;
  const maxTime = 359999999;
  function clock(t, separator = ".") {
    const pad = (v) => String(Math.floor(v)).padStart(2, "0");
    return (
      pad(t / 3600000) +
      ":" +
      pad((t / 60000) % 60) +
      ":" +
      pad((t / 1000) % 60) +
      separator +
      String(t % 1000).padStart(3, "0")
    );
  }
  function parseTime(s) {
    const m = /^(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})$/.exec(s);
    if (!m || +m[2] >= 60 || +m[3] >= 60) throw Error("Invalid timestamp " + s.slice(0, 32));
    return (Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000 + Number(m[4]);
  }
  const clean = (text) =>
    text
      .replace(/\r/g, "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join("\n");
  function plain(s) {
    const entities = {
      lt: "<",
      gt: ">",
      amp: "&",
      nbsp: "\u00a0",
      lrm: "\u200e",
      rlm: "\u200f",
      quot: '"',
      apos: "'",
    };
    return clean(
      s
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/?(?:b|i|u|c|ruby|rt|v|lang|font)(?=[. >])[^>]*>|<\d[\d:.]*>/gi, "")
        .replace(/&(\w+);/g, (full, k) => entities[k] ?? full),
    );
  }
  function validate(cues) {
    if (cues.length > 3000) throw Error("Use up to 3,000 captions per file.");
    let total = 0;
    for (const [i, c] of cues.entries()) {
      if (
        !Number.isInteger(c.start) ||
        !Number.isInteger(c.end) ||
        c.start < 0 ||
        c.end > maxTime ||
        c.start >= c.end
      )
        throw Error("Check caption " + (i + 1) + ". End must follow start, within 100 hours.");
      if (c.text.length > 1000) throw Error("Caption " + (i + 1) + " exceeds 1,000 characters.");
      total += c.text.length;
    }
    if (total > 400000) throw Error("Limit the track to 400,000 characters.");
    return cues;
  }
  function parse(text) {
    const blocks = text
      .replace(/^\uFEFF/, "")
      .replace(/\r\n?/g, "\n")
      .trim()
      .split(/\n(?:[ \t]*\n)+/);
    const vtt = /^WEBVTT(?:\s|$)/.test(blocks[0]);
    const cues = [];
    for (const [i, block] of blocks.entries()) {
      if (vtt && i === 0 && !block.includes("-->")) continue;
      if (vtt && /^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue;
      const rows = block.split("\n");
      if (!rows[0].includes("-->")) rows.shift();
      const timing = /^\s*(\S+)\s*-->\s*(\S+)(?:\s+.*)?$/.exec(rows.shift() || "");
      if (!timing || rows.some((l) => /^\s*\d[\d:.,]*\s*-->/.test(l)))
        throw Error("Check the timing or blank line at block " + (i + 1) + ".");
      const value = plain(rows.join("\n"));
      if (!value) throw Error("Missing text in block " + (i + 1) + ".");
      cues.push({ start: parseTime(timing[1]), end: parseTime(timing[2]), text: value });
    }
    if (!cues.length) throw Error("No captions found.");
    return validate(cues).sort((a, b) => a.start - b.start);
  }
  function script(text, start, seconds) {
    const lines = clean(text).split("\n").filter(Boolean);
    if (!lines.length || !Number.isFinite(seconds) || seconds < 0.1 || seconds > 60)
      throw Error("Enter text and 0.1 to 60 seconds per line.");
    const step = Math.round(seconds * 1000);
    return validate(lines.map((text, i) => ({ text, start: start + i * step, end: start + (i + 1) * step })));
  }
  function serialize(cues, kind) {
    validate(cues);
    if (!cues.length || cues.some((c) => !clean(c.text)))
      throw Error("Fill or delete empty captions before exporting.");
    const vtt = kind === "vtt",
      fmt = (t) => clock(t, vtt ? "." : ",");
    const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    return (
      (vtt ? "WEBVTT\n\n" : "") +
      cues
        .map((c, i) => {
          const text = clean(c.text);
          return kind === "txt"
            ? text
            : (vtt ? "" : i + 1 + "\n") + fmt(c.start) + " --> " + fmt(c.end) + "\n" + escape(text);
        })
        .join(kind === "txt" ? "\n" : "\n\n") +
      "\n"
    );
  }
  function retime(cues, offset, scale, from = 0) {
    if (!Number.isFinite(scale) || scale <= 0) throw Error("Choose a positive timing scale.");
    const t = (n) => Math.round((n - from) * scale + from + offset);
    return validate(cues.map((c) => ({ ...c, start: t(c.start), end: t(c.end) })));
  }
  function index(cues) {
    let end = 0;
    const max = cues.map((c) => (end = Math.max(c.end, end)));
    return (time) => {
      let lo = 0,
        hi = cues.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (cues[m].start <= time) lo = m + 1;
        else hi = m;
      }
      const result = [];
      for (let i = lo - 1; i >= 0 && max[i] > time; i--) if (time < cues[i].end) result.push(cues[i]);
      return result.reverse();
    };
  }
  function review(cues, duration) {
    let far = -1,
      last = -1;
    const warnings = cues.map(() => []);
    cues.forEach((c, i) => {
      const list = warnings[i],
        text = clean(c.text);
      if (!text) list.push("Empty");
      if (c.start < far) {
        list.push("Overlap");
        if (!warnings[last].includes("Overlap")) warnings[last].push("Overlap");
      }
      if (c.end > far) {
        far = c.end;
        last = i;
      }
      if (c.end > duration) list.push("Beyond video");
      if (([...text].length * 1000) / (c.end - c.start) > 20) list.push("Fast");
      if (text.split("\n").length > 2) list.push("Over two lines");
    });
    return warnings;
  }
  function wrap(text, width, measure) {
    const lines = [];
    for (const paragraph of clean(text).split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        const next = line ? line + " " + word : word;
        if (measure(next) <= width) {
          line = next;
          continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const ch of word) {
          if (line && measure(line + ch) > width) {
            lines.push(line);
            line = "";
          }
          line += ch;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }
  return {
    clock,
    ms,
    clamp,
    parseTime,
    parse,
    clean,
    validate,
    serialize,
    retime,
    index,
    review,
    wrap,
    script,
    maxTime,
  };
})();
if (typeof module !== "undefined") module.exports = Subtitles;
