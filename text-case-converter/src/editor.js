/* PhotoZone Text Case Converter. MIT. */
(function (root) {
  "use strict";
  const letters = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}\p{N}]+)*/gu;
  const protectedPart =
    /\b(?:https?:\/\/|www\.)[^\s<>"“”]+|[\w.%+-]{1,128}@[\w.-]+\.[a-z]{2,}|(?:@|#)[\p{L}\p{M}\d_]+|`[^`\n]+`/giu;
  function mask(text) {
    return text.replace(protectedPart, (w) => " ".repeat(w.length));
  }
  function transform(text, mode, { locale = "en", protect = true, acronyms = false } = {}) {
    const upper = (s) => s.toLocaleUpperCase(locale),
      lower = (s) => s.toLocaleLowerCase(locale);
    const cap = (s) => s.replace(/\p{L}/u, upper);
    const keep = (w) => acronyms && /^\p{Lu}{2,6}$/u.test(w);
    const clean = {
      trim: (s) =>
        s
          .split("\n")
          .map((l) => l.trim())
          .join("\n"),
      spaces: (s) => s.replace(/[ \t\u00a0]+/g, " ").replace(/^ | $/gm, ""),
      blank: (s) =>
        s
          .split("\n")
          .filter((l) => l.trim())
          .join("\n"),
      join: (s) =>
        s
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .join(" "),
      unique: (s) => [...new Set(s.split("\n"))].join("\n"),
      sort: (s) =>
        s
          .split("\n")
          .sort(new Intl.Collator(locale, { numeric: true, sensitivity: "base" }).compare)
          .join("\n"),
      reverse: (s) => s.split("\n").reverse().join("\n"),
      plain: (s) =>
        s
          .replace(/[“”]/g, '"')
          .replace(/[‘’]/g, "'")
          .replace(/…/g, "...")
          .replace(/[–—]/g, "-")
          .replace(/\u00a0/g, " "),
      normalize: (s) => s.normalize("NFC"),
    };
    if (Object.hasOwn(clean, mode)) return clean[mode](text);
    if (["camel", "pascal", "snake", "constant", "kebab", "dot", "slug"].includes(mode)) {
      return text
        .split("\n")
        .map((line) => {
          if (mode === "slug") line = line.normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1");
          const pieces =
            line
              .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
              .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
              .replace(/['’]/g, "")
              .match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu) || [];
          return pieces
            .map((w, i) =>
              mode === "constant"
                ? upper(w)
                : mode === "pascal" || (mode === "camel" && i)
                  ? cap(lower(w))
                  : lower(w),
            )
            .join({ snake: "_", constant: "_", kebab: "-", slug: "-", dot: "." }[mode] || "");
        })
        .join("\n");
    }
    const protectedRanges = protect ? [...text.matchAll(protectedPart)] : [];
    let pos = 0,
      output = "",
      start = true,
      alternate = 0;
    const headline = /^(?:a|an|and|as|at|but|by|for|in|of|on|or|the|to|via|with)$/i;
    function segment(s) {
      if (mode === "upper") return upper(s);
      if (mode === "lower" && !acronyms) return lower(s);
      if (mode === "swap" || mode === "alternate")
        return s.replace(/[\p{Ll}\p{Lu}\p{Lt}]/gu, (c) =>
          (mode === "alternate" ? alternate++ % 2 === 0 : c === lower(c)) ? upper(c) : lower(c),
        );
      let end = 0;
      const result = s.replace(letters, (w, offset) => {
        const gap = s.slice(end, offset);
        if (/[\n.!?。！？]/u.test(gap) || (mode === "headline" && gap.includes(":"))) start = true;
        end = offset + w.length;
        const first = start;
        start = false;
        if (keep(w)) return w;
        const low = lower(w);
        if (mode === "lower") return low;
        if (mode === "sentence") {
          if (locale.startsWith("en") && /^i(?:['’](?:ve|ll|d|m))?$/.test(low)) return cap(low);
          return first ? cap(low) : low;
        }
        if (mode === "initials") return cap(w);
        if (
          mode === "headline" &&
          !first &&
          headline.test(low) &&
          !/^([^\p{L}\p{N}\n]*)(?:\n|$)/u.test(s.slice(end))
        )
          return low;
        return cap(low);
      });
      if (/[.!?。！？\n]/u.test(s.slice(end))) start = true;
      return result;
    }
    for (const m of protectedRanges) {
      output += segment(text.slice(pos, m.index)) + m[0];
      start = /[.!?。！？]$/u.test(m[0]);
      pos = m.index + m[0].length;
    }
    return output + segment(text.slice(pos));
  }
  function stats(text, locale = "en") {
    const freq = new Map();
    let count = 0,
      sentences = 0,
      characters = 0;
    const add = (s) => {
      count++;
      const key = s.toLocaleLowerCase(locale);
      freq.set(key, (freq.get(key) || 0) + 1);
    };
    const native = typeof Intl.Segmenter === "function" && text.length <= 30000;
    if (native) {
      const parts = (granularity) => new Intl.Segmenter(locale, { granularity }).segment(text);
      for (const item of parts("word")) if (item.isWordLike) add(item.segment);
      for (const item of parts("sentence")) if (item.segment.trim()) sentences++;
      for (const item of parts("grapheme")) characters++;
    } else {
      for (const item of text.matchAll(letters)) add(item[0]);
      sentences = text.split(/[.!?。！？\n]+/u).filter((s) => s.trim()).length;
      characters = Array.from(text).length;
    }
    return {
      words: count,
      characters,
      sentences,
      lines: text ? text.split("\n").length : 0,
      paragraphs: text.trim() ? text.trim().split(/\n[ \t]*\n+/).length : 0,
      unique: freq.size,
      bytes: new TextEncoder().encode(text).length,
      seconds: Math.ceil((count * 60) / 220),
      frequent: [...freq].sort((a, b) => b[1] - a[1]).slice(0, 12),
      native,
    };
  }
  function matches(text, find, exact = false, whole = false) {
    if (!find) return [];
    const literal = find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(
      whole ? "(?<![\\p{L}\\p{M}\\p{N}_])" + literal + "(?![\\p{L}\\p{M}\\p{N}_])" : literal,
      exact ? "gu" : "giu",
    );
    return Array.from(text.matchAll(regex), (m) => ({ start: m.index, end: m.index + m[0].length }));
  }
  const api = { transform, stats, matches, mask };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PhotoZoneEditor = api;
})(globalThis);
