"use strict";
const PhotoCollage = (() => {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const valid = (w, h) =>
    [w, h].every((x) => Number.isInteger(x) && x >= 320 && x <= 8000) && w * h <= 24000000;
  function size(o) {
    return o.turn % 2 ? [o.h, o.w] : [o.w, o.h];
  }
  function aspect(o) {
    const [w, h] = size(o);
    return w / h;
  }
  function split(box, lengths, vertical, gap) {
    const total = lengths.reduce((s, v) => s + v, 0);
    const axis = vertical ? "y" : "x",
      dim = vertical ? "h" : "w";
    const available = box[dim] - gap * (lengths.length - 1);
    let offset = 0;
    return lengths.map((v, i) => {
      const start = offset;
      offset += v;
      const a = Math.round((available * start) / total),
        b = Math.round((available * offset) / total);
      return { ...box, [axis]: box[axis] + a + gap * i, [dim]: b - a };
    });
  }
  // Partition consecutive photos into rows whose natural heights are close to a target.
  // Also try the transposed problem for tall compositions.
  function rows(box, ratios, count, gap, vertical) {
    const n = ratios.length,
      H = vertical ? box.w : box.h,
      W = vertical ? box.h : box.w;
    const target = (H - (count - 1) * gap) / count;
    const best = Array.from({ length: count + 1 }, () => Array(n + 1).fill(Infinity));
    const cut = best.map((a) => a.slice());
    best[0][0] = 0;
    for (let r = 1; r <= count; r++)
      for (let end = r; end <= n; end++) {
        let sum = 0;
        for (let start = end - 1; start >= r - 1; start--) {
          sum += ratios[start];
          const natural = (W - gap * (end - start - 1)) / sum;
          if (natural < 1) break;
          const cost = best[r - 1][start] + (end - start) * Math.log(natural / target) ** 2;
          if (cost < best[r][end]) {
            best[r][end] = cost;
            cut[r][end] = start;
          }
        }
      }
    if (!Number.isFinite(best[count][n])) return [];
    const groups = [];
    let end = n;
    for (let r = count; r > 0; r--) {
      const start = cut[r][end];
      groups.unshift(ratios.slice(start, end));
      end = start;
    }
    const heights = groups.map((row) => (W - (row.length - 1) * gap) / row.reduce((a, b) => a + b, 0));
    return split(box, heights, !vertical, gap).flatMap((b, i) => split(b, groups[i], vertical, gap));
  }
  function grid(b, n, cols, gap) {
    const nr = Math.ceil(n / cols);
    return split(b, Array(nr).fill(1), true, gap).flatMap((row, i) =>
      split(row, Array(Math.min(cols, n - i * cols)).fill(1), false, gap),
    );
  }
  function layout(photos, opt) {
    if (!photos.length) return { cells: [], gap: 0 };
    const { w, h, style, margin } = opt,
      n = photos.length;
    const area = { x: margin, y: margin, w: w - margin * 2, h: h - margin * 2 };
    const gap = Math.min(
      opt.gap,
      Math.floor((Math.min(area.w, area.h) * (opt.style === "top" || opt.style === "left" ? 0.2 : 0.7)) / n),
    );
    const ratios = photos.map((p) => aspect(p));
    const prefer = (b, list) => {
      let result,
        lowest = Infinity;
      function consider(cells) {
        if (cells.length !== list.length || cells.some((c) => c.w < 2 || c.h < 2)) return;
        const cost = cells.reduce((s, c, i) => {
          const portion = (c.w * c.h * list.length) / (b.w * b.h);
          const loss = 1 - Math.exp(-Math.abs(Math.log(c.w / c.h / list[i])));
          return s + loss * loss + 0.055 * Math.log(portion) ** 2;
        }, 0);
        if (cost < lowest) {
          result = cells;
          lowest = cost;
        }
      }
      for (let k = 1; k <= list.length; k++) consider(grid(b, list.length, k, gap));
      for (const vertical of [false, true]) {
        const a = list.map((v) => clamp(vertical ? 1 / v : v, 0.33, 3));
        for (let k = 1; k <= Math.min(7, list.length); k++) consider(rows(b, a, k, gap, vertical));
      }
      return result;
    };
    let cells;
    if (style === "grid") cells = grid(area, n, clamp(opt.cols, 1, n), gap);
    else if (style === "strip" || style === "stack")
      cells = split(area, Array(n).fill(1), style === "stack", gap);
    else if (n > 1 && (style === "left" || style === "top")) {
      const [first, rest] = split(area, [opt.lead, 100 - opt.lead], style === "top", gap);
      cells = [first, ...prefer(rest, ratios.slice(1))];
    } else cells = prefer(area, ratios);
    return { cells, gap };
  }
  function plan(p, box) {
    const [w, h] = size(p);
    const scale = p.fit ? Math.min(box.w / w, box.h / h) : Math.max(box.w / w, box.h / h) * p.zoom;
    const width = w * scale,
      height = h * scale;
    return {
      x: box.x + (box.w - width) * (p.fit ? 0.5 : p.x),
      y: box.y + (box.h - height) * (p.fit ? 0.5 : p.y),
      w: width,
      h: height,
      scale,
    };
  }
  function move(p, box, dx, dy) {
    if (p.fit) return p;
    const f = plan(p, box);
    return {
      ...p,
      x: f.w - box.w > 0.001 ? clamp(p.x - dx / (f.w - box.w), 0, 1) : p.x,
      y: f.h - box.h > 0.001 ? clamp(p.y - dy / (f.h - box.h), 0, 1) : p.y,
    };
  }
  function hit(cells, x, y) {
    return cells.findIndex((b) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h);
  }
  function stem(name) {
    return (
      name
        .replace(/[^\p{L}\p{N}_-]+/gu, "-")
        .slice(0, 80)
        .replace(/^-+|-+$/g, "") || "collage"
    );
  }
  return { clamp, valid, layout, plan, move, hit, stem };
})();
if (typeof module !== "undefined") module.exports = PhotoCollage;
