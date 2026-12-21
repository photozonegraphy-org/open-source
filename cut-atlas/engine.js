"use strict";
const CutAtlas = (() => {
  function clock(sec) {
    const ms = Math.max(0, Math.round(sec * 1000)),
      two = (n) => String(n).padStart(2, "0");
    return (
      two(Math.floor(ms / 3600000)) +
      ":" +
      two(Math.floor(ms / 60000) % 60) +
      ":" +
      two(Math.floor(ms / 1000) % 60) +
      "." +
      String(ms % 1000).padStart(3, "0")
    );
  }
  function describe(data) {
    const hist = new Uint16Array(512),
      n = data.length / 4,
      avg = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      avg[0] += r;
      avg[1] += g;
      avg[2] += b;
      hist[(r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)]++;
    }
    return {
      hist,
      data,
      color:
        "#" +
        avg
          .map((v) =>
            Math.round(v / n)
              .toString(16)
              .padStart(2, "0"),
          )
          .join(""),
    };
  }
  function change(a, b) {
    let diff = 0,
      h = 0;
    for (let i = 0; i < a.data.length; i += 4)
      for (let j = 0; j < 3; j++) diff += Math.abs(a.data[i + j] - b.data[i + j]);
    for (let i = 0; i < a.hist.length; i++) h += Math.abs(a.hist[i] - b.hist[i]);
    const n = a.data.length / 4;
    // Balance spatial change and change in the overall color distribution.
    return Math.sqrt((diff / (765 * n)) * (0.2 + (0.8 * h) / (2 * n)));
  }
  function candidates(samples) {
    const scores = samples.map((v, i) => (i ? change(samples[i - 1], v) : 0));
    return samples
      .map((v, i) => {
        if (!i) return null;
        const local = scores
          .slice(Math.max(1, i - 4), i)
          .concat(scores.slice(i + 1, i + 5))
          .sort((a, b) => a - b);
        const base = local[Math.floor((local.length - 1) * 0.5)] || 0;
        const flash =
          (i > 1 && change(samples[i - 2], v) < scores[i] * 0.24) ||
          (i + 1 < samples.length && change(samples[i - 1], samples[i + 1]) < scores[i] * 0.24);
        return { i, t: v.t, score: scores[i] - 0.65 * base, flash };
      })
      .filter(Boolean);
  }
  function choose(cuts, duration, sensitivity, gap, suppress = true) {
    const threshold = 0.58 - sensitivity * 0.005,
      order = cuts
        .filter((v) => v.score >= threshold && (!suppress || !v.flash))
        .sort((a, b) => b.score - a.score);
    const kept = [];
    for (const c of order) {
      if (c.t < gap || duration - c.t < gap || kept.some((v) => Math.abs(v.t - c.t) < gap)) continue;
      kept.push(c);
    }
    return kept.sort((a, b) => a.t - b.t);
  }
  function shotIndex(shots, time) {
    let lo = 0,
      hi = shots.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (shots[mid].t <= time) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  function rows(shots, duration) {
    return shots.map((s, i) => {
      const end = shots[i + 1]?.t ?? duration;
      return { ...s, id: i + 1, end, length: end - s.t, mid: (end + s.t) / 2 };
    });
  }
  function summary(rows) {
    const times = rows.map((v) => v.length).sort((a, b) => a - b),
      n = times.length;
    return {
      average: times.reduce((x, y) => x + y, 0) / n,
      median: (times[(n - 1) >> 1] + times[n >> 1]) / 2,
      short: times[0],
      long: times[n - 1],
    };
  }
  function csv(items) {
    const field = (s) =>
      '"' +
      String(s)
        .replace(/^[\s]*[=+@-]/, (m) => "'" + m)
        .replaceAll('"', '""') +
      '"';
    return [
      "Shot,In,Out,Duration seconds,Select,Note",
      ...items.map((v) =>
        [v.id, clock(v.t), clock(v.end), v.length.toFixed(3), v.star ? "Yes" : "No", field(v.note)].join(","),
      ),
    ].join("\r\n");
  }
  function vtt(items) {
    return (
      "WEBVTT\n\n" +
      items
        .map(
          (v) =>
            v.id +
            "\n" +
            clock(v.t) +
            " --> " +
            clock(v.end) +
            "\nShot " +
            v.id +
            (v.star ? " [Select]" : "") +
            " " +
            v.note
              .replace(/\s+/g, " ")
              .replaceAll("&", "&amp;")
              .replaceAll("<", "&lt;")
              .replaceAll(">", "&gt;"),
        )
        .join("\n\n") +
      "\n"
    );
  }
  return { clock, describe, change, candidates, choose, rows, shotIndex, summary, csv, vtt };
})();
if (typeof module !== "undefined") module.exports = CutAtlas;
