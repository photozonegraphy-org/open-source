/* PhotoZone Teleprompter | MIT */
(function (root) {
  "use strict";
  const limit = 30000;
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const fail = (m) => {
    throw Error(m);
  };
  function decode(name, raw) {
    if (!/\.(txt|md|srt|vtt)$/i.test(name)) fail("Choose a TXT, MD, SRT or VTT file.");
    const input = raw
      .replace(/^\uFEFF/, "")
      .replace(/\r\n?/g, "\n")
      .trim();
    if (input.includes("\0")) fail("Choose a UTF-8 text file.");
    let result = input;
    if (/\.(srt|vtt)$/i.test(name)) {
      const time = /^(?:\d+:)?[0-5]\d:[0-5]\d[.,]\d{3}\s+-->\s+(?:\d+:)?[0-5]\d:[0-5]\d[.,]\d{3}(?:\s+.*)?$/;
      const blocks = input.split(/\n[ \t]*\n+/),
        parts = [];
      for (const block of blocks) {
        const lines = block.split("\n").map((s) => s.trim());
        if (/^(WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0])) continue;
        const i = lines.findIndex((l) => time.test(l));
        if (i < 0 || i > 1) fail("Check subtitle timestamps and blank lines between cues.");
        const cleaned = lines
          .slice(i + 1)
          .join(" ")
          .replace(/<\/?(?:i|b|u|v|lang|c|ruby|rt|font)(?:[\s.][^<>]*)?>/gi, "")
          .replace(/<[\d:.]+>/g, "")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&nbsp;/g, " ")
          .replace(/&amp;/g, "&")
          .trim();
        if (cleaned) parts.push(cleaned);
      }
      result = parts.join("\n\n");
    }
    if (!result) fail("No script text found.");
    if (result.length > limit) fail("Use up to 30,000 characters. Your original script is unchanged.");
    return result;
  }
  function parse(script) {
    if (script.length > limit) fail("Use up to 30,000 characters.");
    const segmenter =
      typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;
    const cues = [];
    let total = 0;
    for (const paragraph of script.replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/)) {
      const text = paragraph.trim();
      if (!text) continue;
      const marks = segmenter
        ? Array.from(segmenter.segment(text))
            .filter((p) => p.isWordLike)
            .map((p) => p.index)
        : Array.from(text.matchAll(/\S+/gu), (m) => m.index);
      if (!marks.length) marks.push(0);
      total += marks.length;
      if (total > 5000 || cues.length >= 500) fail("Use up to 5,000 words and 500 paragraphs per script.");
      cues.push({ text, marks });
    }
    return { cues, total };
  }
  function timeline(doc, wpm, gap) {
    if (!Number.isFinite(wpm) || wpm < 30 || wpm > 400 || !Number.isFinite(gap) || gap < 0 || gap > 10)
      fail("Check pace and pause settings.");
    let time = 0;
    const cues = doc.cues.map((cue, i) => {
      const start = time,
        stop = start + (cue.marks.length * 60) / wpm;
      time = stop + (i < doc.cues.length - 1 ? gap : 0);
      return { start, stop, end: time };
    });
    return { duration: time, cues, wpm, gap };
  }
  function fit(doc, target, gap) {
    const available = target - Math.max(0, doc.cues.length - 1) * gap;
    const pace = (doc.total * 60) / available;
    if (!doc.total || !Number.isFinite(target) || available <= 0 || pace < 30 - 1e-8 || pace > 400 + 1e-8)
      fail("Choose a duration that fits 30–400 WPM after paragraph pauses.");
    return Math.round(pace * 100) / 100;
  }
  function lookup(items, x, key) {
    let lo = 0,
      hi = items.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (items[mid][key] <= x) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(0, lo - 1);
  }
  function remap(old, next, position) {
    if (!old?.duration || !next.duration) return 0;
    if (position >= old.duration) return next.duration;
    const i = lookup(old.cues, position, "start"),
      a = old.cues[i],
      b = next.cues[i];
    if (!b) return 0;
    if (position > a.stop) return b.stop + ((position - a.stop) / old.gap) * next.gap;
    return b.start + ((position - a.start) / (a.stop - a.start)) * (b.stop - b.start);
  }
  // Anchor each visual line to its share of the spoken words. Blank-line pauses hold the last line.
  function anchors(rows, timing) {
    const points = [];
    for (const [i, lines] of rows.entries()) {
      const cue = timing.cues[i];
      const step = 60 / timing.wpm;
      if (i === 0) points.push({ at: 0, y: lines[0].y });
      for (let j = 0; j < lines.length; j++) {
        const start = cue.start + lines[j].word * step;
        const finish = j + 1 < lines.length ? cue.start + lines[j + 1].word * step : cue.stop;
        points.push({ at: (start + finish) / 2, y: lines[j].y });
      }
      if (cue.end > cue.stop) points.push({ at: cue.end, y: lines.at(-1).y });
    }
    if (points.length) points.push({ at: timing.duration, y: points.at(-1).y });
    return points;
  }
  function offset(points, position) {
    if (!points.length) return 0;
    const i = lookup(points, position, "at"),
      a = points[i],
      b = points[i + 1];
    return b ? a.y + (b.y - a.y) * clamp((position - a.at) / (b.at - a.at), 0, 1) : a.y;
  }
  function clock(time) {
    const s = Math.max(0, Math.floor(time + 1e-7));
    return [Math.floor(s / 60), s % 60].map((x) => String(x).padStart(2, "0")).join(":");
  }
  const api = { limit, decode, parse, timeline, fit, lookup, remap, anchors, offset, clock, clamp };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PZPrompter = api;
})(globalThis);
