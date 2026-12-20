"use strict";
// All coordinates count LF-delimited text lines. Keep final newline information.
const DiffEngine = (() => {
  const maxBytes = 2 * 1024 * 1024,
    maxLines = 50000;
  function normalize(text) {
    return text.replace(/\r\n?/g, "\n");
  }
  function lines(text) {
    if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes)
      throw Error("Choose text up to 2 MiB per side.");
    const out = [];
    let start = 0;
    while (start < text.length) {
      if (out.length === maxLines) throw Error("Use at most 50,000 lines per side.");
      let end = text.indexOf("\n", start);
      end = end < 0 ? text.length : end + 1;
      out.push(text.slice(start, end));
      start = end;
    }
    return out;
  }
  function key(line, opts) {
    let s = line.replace(/\n$/, "");
    if (opts.space === "trim") s = s.trim();
    if (opts.space === "all") s = s.replace(/\s+/gu, "");
    if (opts.fold) s = s.toLowerCase();
    return s + (line.endsWith("\n") ? "\n" : "");
  }
  // Unique shared lines in increasing order provide anchors for large regions.
  function anchors(a, b, x, X, y, Y) {
    const unique = (v, s, e) => {
      const map = new Map();
      for (let i = s; i < e; i++) map.set(v[i], map.has(v[i]) ? -1 : i);
      return map;
    };
    const left = unique(a, x, X),
      right = unique(b, y, Y),
      tails = [];
    for (const [value, i] of left) {
      const j = right.get(value);
      if (i < 0 || !(j >= 0)) continue;
      let lo = 0,
        hi = tails.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (tails[mid].j < j) lo = mid + 1;
        else hi = mid;
      }
      tails[lo] = { i, j, prev: tails[lo - 1] };
    }
    const hits = [];
    for (let p = tails.at(-1); p; p = p.prev) hits.push([p.i, p.j]);
    return hits.reverse();
  }
  // Cap the quadratic work across all partitions, including repetitive inputs.
  function align(a, b, budget = 5000000) {
    const matches = [];
    let coarse = false;
    function part(x, X, y, Y, depth) {
      while (x < X && y < Y && a[x] === b[y]) matches.push([x++, y++]);
      let suffix = 0;
      while (x < X && y < Y && a[X - 1] === b[Y - 1]) {
        X--;
        Y--;
        suffix++;
      }
      if (x < X && y < Y) {
        const w = Y - y + 1,
          cost = (X - x + 1) * w;
        if (cost <= budget && cost <= 2000000) {
          budget -= cost;
          const length = new Uint32Array(cost);
          for (let i = X - 1; i >= x; i--)
            for (let j = Y - 1; j >= y; j--) {
              const k = (i - x) * w + j - y;
              length[k] = a[i] === b[j] ? 1 + length[k + w + 1] : Math.max(length[k + w], length[k + 1]);
            }
          let i = x,
            j = y;
          while (i < X && j < Y) {
            const k = (i - x) * w + j - y;
            if (a[i] === b[j]) matches.push([i++, j++]);
            else if (length[k + w] >= length[k + 1]) i++;
            else j++;
          }
        } else {
          const pairs = depth < 8 ? anchors(a, b, x, X, y, Y) : [];
          if (!pairs.length) coarse = true;
          else {
            for (const [i, j] of pairs) {
              part(x, i, y, j, depth + 1);
              matches.push([i, j]);
              x = i + 1;
              y = j + 1;
            }
            part(x, X, y, Y, depth + 1);
          }
        }
      }
      for (let k = 0; k < suffix; k++) matches.push([X + k, Y + k]);
    }
    part(0, a.length, 0, b.length, 0);
    return { matches, coarse };
  }
  function diff(original, revised, opts = {}) {
    const a = lines(normalize(original)),
      b = lines(normalize(revised));
    const { matches, coarse } = align(
      a.map((v) => key(v, opts)),
      b.map((v) => key(v, opts)),
    );
    let x = 0,
      y = 0,
      added = 0,
      removed = 0,
      ignored = 0;
    const blocks = [],
      changes = [];
    for (const [i, j] of [...matches, [a.length, b.length]]) {
      if (i > x || j > y) {
        const item = { x, y, a: a.slice(x, i), b: b.slice(y, j), id: changes.length };
        changes.push(item);
        blocks.push(item);
        removed += i - x;
        added += j - y;
      }
      if (i < a.length) {
        if (a[i] !== b[j]) ignored++;
        const last = blocks.at(-1);
        if (last?.same) {
          last.a.push(a[i]);
          last.b.push(b[j]);
        } else blocks.push({ x: i, y: j, same: true, a: [a[i]], b: [b[j]] });
      }
      x = i + 1;
      y = j + 1;
    }
    return { blocks, changes, added, removed, ignored, coarse };
  }
  function merge(model, picks = []) {
    return model.blocks
      .map((t) => {
        if (t.same || picks[t.id] === "a") return t.a.join("");
        if (picks[t.id] === "both" && t.a.length && t.b.length) {
          const left = t.a.join("");
          return left + (left.endsWith("\n") ? "" : "\n") + t.b.join("");
        }
        return t.b.join("");
      })
      .join("");
  }
  function patch(model, picks = [], file = "document.txt", context = 3) {
    // Build hunks from the selected blocks. Rejected edits count as context.
    const ops = [];
    for (const t of model.blocks) {
      if (t.same || picks[t.id] === "a") {
        for (const v of t.a) ops.push([" ", v]);
        continue;
      }
      for (const v of t.a) ops.push(["-", v]);
      if (picks[t.id] === "both" && t.a.length && t.b.length) {
        for (const v of t.a) ops.push(["+", v.endsWith("\n") ? v : v + "\n"]);
      }
      for (const v of t.b) ops.push(["+", v]);
    }
    const ranges = [];
    for (let k = 0; k < ops.length; k++)
      if (ops[k][0] !== " ") {
        const start = Math.max(0, k - context),
          end = Math.min(ops.length, k + context + 1);
        const prev = ranges.at(-1);
        if (prev && start <= prev[1]) prev[1] = end;
        else ranges.push([start, end]);
      }
    if (!ranges.length) return "";
    const safe = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,149}$/.test(file) ? file : "document.txt";
    const out = ["--- a/" + safe + "\n", "+++ b/" + safe + "\n"];
    let pos = 0,
      x = 0,
      y = 0;
    const location = (first, len) => (len ? first + 1 : first) + "," + len;
    for (const [start, end] of ranges) {
      x += start - pos;
      y += start - pos;
      const old = x,
        now = y;
      for (let k = start; k < end; k++) {
        if (ops[k][0] !== "+") x++;
        if (ops[k][0] !== "-") y++;
      }
      out.push("@@ -" + location(old, x - old) + " +" + location(now, y - now) + " @@\n");
      for (let k = start; k < end; k++) {
        const [mark, v] = ops[k];
        out.push(mark + v);
        if (!v.endsWith("\n")) out.push("\n\\ No newline at end of file\n");
      }
      pos = end;
    }
    return out.join("");
  }
  function inline(a, b) {
    if (a.length + b.length > 3000) return null;
    const words = (v) => v.match(/[\p{L}\p{M}\p{N}_]+|\s+|./gu) || [];
    const x = words(a),
      y = words(b);
    if (x.length * y.length > 30000) return null;
    const { matches } = align(x, y, 30000);
    return [x, y].map((tokens, side) => {
      const same = new Set(matches.map((t) => t[side]));
      const parts = [];
      tokens.forEach((s, i) => {
        const changed = !same.has(i),
          last = parts.at(-1);
        if (last && last.changed === changed) last.text += s;
        else parts.push({ text: s, changed });
      });
      return parts;
    });
  }
  return { maxBytes, normalize, lines, diff, merge, patch, inline };
})();
if (typeof module !== "undefined") module.exports = DiffEngine;
