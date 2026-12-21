"use strict";
const GalleryWall = (() => {
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const factor = (u) => (u === "in" ? 2.54 : 1);
  const unit = (cm, u) => +(cm / factor(u)).toFixed(2);
  function opening(f) {
    const inset = f.edge + f.mat;
    return { w: f.w - 2 * inset, h: f.h - 2 * inset };
  }
  function valid(f) {
    const { w, h } = opening(f);
    return (
      [f.w, f.h].every((n) => Number.isFinite(n) && n >= 5 && n <= 400) &&
      [f.edge, f.mat].every((n) => Number.isFinite(n) && n >= 0 && n <= 50) &&
      w >= 2 &&
      h >= 2
    );
  }
  function bounds(list) {
    if (!list.length) return { x: 0, y: 0, w: 0, h: 0 };
    const x = Math.min(...list.map((f) => f.x)),
      y = Math.min(...list.map((f) => f.y));
    return {
      x,
      y,
      w: Math.max(...list.map((f) => f.x + f.w)) - x,
      h: Math.max(...list.map((f) => f.y + f.h)) - y,
    };
  }
  function issues(list, wall) {
    const outside = [],
      overlap = [];
    list.forEach((f, i) => {
      if (f.x < -0.0001 || f.y < -0.0001 || f.x + f.w > wall.w + 0.0001 || f.y + f.h > wall.h + 0.0001)
        outside.push(i + 1);
      list.slice(i + 1).forEach((b, k) => {
        if (
          Math.min(f.x + f.w, b.x + b.w) - Math.max(f.x, b.x) > 0.0001 &&
          Math.min(f.y + f.h, b.y + b.h) - Math.max(f.y, b.y) > 0.0001
        )
          overlap.push([i + 1, k + i + 2]);
      });
    });
    return { outside, overlap };
  }
  function arrange(list, wall, style, cols, gap, centerY) {
    const rows = [];
    const n = style === "row" ? list.length : style === "column" ? 1 : cols;
    if (!list.length) return [];
    for (let i = 0; i < list.length; i += n) {
      const items = list.slice(i, i + n);
      rows.push({
        items,
        w: items.reduce((a, f) => a + f.w, 0) + gap * (items.length - 1),
        h: Math.max(...items.map((f) => f.h)),
      });
    }
    const height = rows.reduce((a, r) => a + r.h, 0) + gap * (rows.length - 1);
    let y = clamp(wall.h * centerY - height / 2, 0, Math.max(wall.h - height, 0));
    const out = [];
    for (const r of rows) {
      let x = (wall.w - r.w) / 2;
      for (const f of r.items) {
        out.push({ ...f, x, y: y + (r.h - f.h) / 2 });
        x += f.w + gap;
      }
      y += r.h + gap;
    }
    return out;
  }
  function suggest(list, wall, gap) {
    let best = 1,
      score = Infinity;
    for (let cols = 1; cols <= list.length; cols++) {
      const b = bounds(arrange(list, wall, "grid", cols, gap, 0.5));
      const x = b.w / wall.w,
        y = b.h / wall.h;
      const value =
        100 * (Math.max(0, x - 1) + Math.max(0, y - 1)) +
        Math.max(x, y * 1.45) +
        0.08 * (Math.ceil(list.length / cols) * cols - list.length);
      if (value < score) {
        score = value;
        best = cols;
      }
    }
    return best;
  }
  function scale(a, b, length, ratio) {
    const d = Math.hypot(a.x - b.x, (a.y - b.y) / ratio),
      w = length / d,
      h = w / ratio;
    if (!(d >= 0.015 && length > 0 && [w, h].every((n) => n >= 30 && n <= 3000)))
      throw Error("Check your reference. Use a longer line and a wall between 30 and 3,000 cm per side.");
    return { w, h };
  }
  function move(f, x, y, wall, peers, threshold) {
    function axis(start, size, limit, key, dim) {
      const targets = [0, limit / 2, limit];
      for (const p of peers) targets.push(p[key], p[key] + p[dim] / 2, p[key] + p[dim]);
      let delta = threshold,
        guide = null;
      for (const t of targets)
        for (const d of [0, size / 2, size]) {
          if (Math.abs(t - d - start) < Math.abs(delta)) {
            delta = t - d - start;
            guide = t;
          }
        }
      const adjusted = guide === null ? start : start + delta;
      const result = size > limit ? (limit - size) / 2 : clamp(adjusted, 0, limit - size);
      return [result, result === adjusted ? guide : null];
    }
    const [left, gx] = axis(x, f.w, wall.w, "x", "w"),
      [top, gy] = axis(y, f.h, wall.h, "y", "h");
    return { x: left, y: top, gx, gy };
  }
  function crop(p, w, h) {
    const b = opening(p);
    const k = Math.max(b.w / w, b.h / h) * p.zoom;
    return { w: w * k, h: h * k, x: (b.w - w * k) * p.fx, y: (b.h - h * k) * p.fy };
  }
  function table(list, u) {
    return [
      [
        "Frame",
        "Left",
        "Top",
        "Width",
        "Height",
        "Center X",
        "Center Y",
        "Opening W",
        "Opening H",
        "Edge",
        "Mat",
      ].map((v, i) => (i ? v + " (" + u + ")" : v)),
      ...list.map((f, i) => [
        i + 1,
        ...[f.x, f.y, f.w, f.h, f.x + f.w / 2, f.y + f.h / 2, opening(f).w, opening(f).h, f.edge, f.mat].map(
          (v) => unit(v, u),
        ),
      ]),
    ];
  }
  function svg(list, wall, u) {
    const k = Math.min(1120 / wall.w, 650 / wall.h),
      w = k * wall.w,
      h = k * wall.h;
    const y = h + 175;
    const text = (x, y, str, size = 14, anchor = "start") =>
      '<text x="' +
      x +
      '" y="' +
      y +
      '" font-size="' +
      size +
      '" text-anchor="' +
      anchor +
      '" fill="#183247">' +
      str +
      "</text>";
    let s =
      '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="' +
      Math.ceil(y + list.length * 32 + 115) +
      '" font-family="Arial,sans-serif"><rect width="100%" height="100%" fill="white"/>';
    s += text(40, 42, "Gallery wall   /   " + unit(wall.w, u) + " × " + unit(wall.h, u) + " " + u, 26);
    s += text(
      40,
      69,
      "Positions are measured from the upper-left corner of the wall view. Frame sizes include mat and rim.",
      16,
    );
    s +=
      '<g transform="translate(40 88)"><rect width="' +
      w +
      '" height="' +
      h +
      '" fill="#f1f5f8" stroke="#6b8191"/>';
    list.forEach((f, i) => {
      s +=
        '<rect x="' +
        f.x * k +
        '" y="' +
        f.y * k +
        '" width="' +
        f.w * k +
        '" height="' +
        f.h * k +
        '" fill="#def1ed" stroke="#076651" stroke-width="2"/>';
      s += text(
        (f.x + f.w / 2) * k,
        (f.y + f.h / 2) * k + 5,
        i + 1,
        Math.min(22, f.w * k * 0.6, f.h * k * 0.6),
        "middle",
      );
    });
    s += "</g>";
    table(list, u).forEach((row, i) => {
      if (i % 2) s += '<rect x="28" y="' + (y + i * 32 - 20) + '" width="1144" height="30" fill="#f1f5f8"/>';
      row.forEach((v, j) => {
        s += text([40, 106, 188, 270, 360, 464, 575, 688, 821, 962, 1070][j], y + i * 32, v, i ? 15 : 13);
      });
    });
    return (
      s +
      text(
        40,
        y + list.length * 32 + 60,
        "PhotoZone Graphy   /   Verify dimensions on site. Centers describe frames, not mounting hardware.",
        15,
      ) +
      "</svg>"
    );
  }
  return {
    valid,
    clamp,
    unit,
    factor,
    opening,
    bounds,
    issues,
    arrange,
    suggest,
    scale,
    move,
    crop,
    table,
    svg,
  };
})();
if (typeof module !== "undefined") module.exports = GalleryWall;
