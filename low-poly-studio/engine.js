"use strict";
const LowPoly = (() => {
  const clamp = (v, l = 0, h = 1) => Math.min(h, Math.max(l, v));
  function random(seed) {
    let v = seed | 0;
    return () => (v = (Math.imul(1664525, v) + 1013904223) >>> 0) / 4294967296;
  }
  function generate({ width: w, height: h, data }, count, focus, seed) {
    const rng = random(seed),
      points = [
        { x: 0, y: 0 },
        { x: w, y: 0 },
        { x: w, y: h },
        { x: 0, y: h },
      ];
    const spacing = Math.sqrt((w * h) / count),
      columns = Math.ceil(w / spacing),
      rows = Math.ceil(h / spacing);
    const grid = Array.from({ length: columns * rows }, () => []);
    const cell = (x, y) =>
      Math.min(columns - 1, Math.floor(x / spacing)) + columns * Math.min(rows - 1, Math.floor(y / spacing));
    function add(x, y) {
      points.push({ x, y });
      grid[cell(x, y)].push({ x, y });
    }
    points.forEach((p) => grid[cell(p.x, p.y)].push(p));
    const nx = Math.min(Math.floor(count / 5), Math.ceil(w / (1.65 * spacing))),
      ny = Math.min(Math.floor(count / 5), Math.ceil(h / (1.65 * spacing)));
    for (let i = 1; i < nx; i++) {
      add((i * w) / nx, 0);
      add((i * w) / nx, h);
    }
    for (let i = 1; i < ny; i++) {
      add(0, (i * h) / ny);
      add(w, (i * h) / ny);
    }
    const d = Math.max(1, Math.floor(spacing * 0.23));
    const pixel = (x, y) => 4 * (clamp(x, 0, w - 1) + clamp(y, 0, h - 1) * w);
    function contrast(a, b) {
      let sum = 0;
      for (let k = 0; k < 3; k++) sum += Math.abs(data[a + k] * data[a + 3] - data[b + k] * data[b + 3]) / 255;
      return sum / 3 + Math.abs(data[a + 3] - data[b + 3]);
    }
    while (points.length < count) {
      let best = -1,
        bx,
        by;
      for (let attempt = 0; attempt < 9; attempt++) {
        const x = 0.025 * spacing + rng() * (w - 0.05 * spacing),
          y = 0.025 * spacing + rng() * (h - 0.05 * spacing);
        const i = Math.floor(x / spacing),
          j = Math.floor(y / spacing);
        let dist = spacing ** 2 * 2;
        for (let a = Math.max(0, i - 1); a <= Math.min(columns - 1, i + 1); a++)
          for (let b = Math.max(0, j - 1); b <= Math.min(rows - 1, j + 1); b++)
            for (const p of grid[a + b * columns]) dist = Math.min(dist, (p.x - x) ** 2 + (p.y - y) ** 2);
        const u = Math.floor(x),
          v = Math.floor(y);
        const edge = contrast(pixel(u - d, v), pixel(u + d, v)) + contrast(pixel(u, v - d), pixel(u, v + d));
        const score = dist * (1 + focus * 0.01 * Math.min(18, edge / 13));
        if (score > best) {
          best = score;
          bx = x;
          by = y;
        }
      }
      add(bx, by);
    }
    return points.map(({ x, y }) => ({ x: x / w, y: y / h }));
  }
  // Incrementally retriangulate the circumcircle cavity. Starting with both
  // halves of the photo avoids a finite super-triangle truncating thin edges.
  function triangulate(points, w, h) {
    const p = points.map(({ x, y }) => [x * w, y * h]),
      closed = [],
      ordered = p
        .map((_, i) => i)
        .slice(4)
        .sort((a, b) => p[a][0] - p[b][0]);
    let open = [];
    function triangle(a, b, c) {
      const [x, y] = p[a],
        u = p[b][0] - x,
        v = p[b][1] - y,
        s = p[c][0] - x,
        t = p[c][1] - y;
      const det = 2 * (u * t - v * s);
      if (Math.abs(det) < 1e-11) return;
      const e = u * u + v * v,
        f = s * s + t * t,
        dx = (t * e - v * f) / det,
        dy = (u * f - s * e) / det;
      open.push({ a, b, c, cx: x + dx, cy: y + dy, r2: dx * dx + dy * dy });
    }
    triangle(0, 1, 2);
    triangle(0, 2, 3);
    for (const id of ordered) {
      const [x, y] = p[id],
        edges = new Map(),
        keep = [];
      function edge(a, b) {
        const key = Math.min(a, b) * p.length + Math.max(a, b);
        if (edges.has(key)) edges.delete(key);
        else edges.set(key, [a, b]);
      }
      for (const tri of open) {
        const { a, b, c, cx, cy, r2 } = tri;
        const dx = x - cx,
          dy = y - cy;
        if (dx > 0 && dx * dx > r2 + 1e-8) closed.push([a, b, c]);
        else if (dx * dx + dy * dy > r2 + 1e-8) keep.push(tri);
        else {
          edge(a, b);
          edge(b, c);
          edge(c, a);
        }
      }
      open = keep;
      for (const [a, b] of edges.values()) triangle(a, b, id);
    }
    return closed.concat(open.map(({ a, b, c }) => [a, b, c]));
  }
  function mesh(img, points) {
    const { width: w, height: h, data } = img;
    return triangulate(points, w, h).map((ids) => {
      const [a, b, c] = ids.map((i) => points[i]);
      let r = 0,
        g = 0,
        blue = 0,
        alpha = 0,
        n = 0;
      // Equal-area barycentric lattice, alpha-weighted to avoid black fringes.
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++) {
          let u = (i + 1 / 3) / 5,
            v = (j + 1 / 3) / 5;
          if (i + j >= 5) {
            u = 1 - u;
            v = 1 - v;
          }
          const x = clamp(Math.floor(w * (a.x + u * (b.x - a.x) + v * (c.x - a.x))), 0, w - 1);
          const y = clamp(Math.floor(h * (a.y + u * (b.y - a.y) + v * (c.y - a.y))), 0, h - 1);
          const k = 4 * (y * w + x),
            al = data[k + 3];
          r += data[k] * al;
          g += data[k + 1] * al;
          blue += data[k + 2] * al;
          alpha += al;
          n++;
        }
      return { ids, mean: [r, g, blue].map((v) => v / (alpha || 1)), alpha: alpha / (255 * n) };
    });
  }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  function color({ mean, ids }, o) {
    const l = 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2];
    const delta = o.light * 2.55 + (random(ids[0] * 9173 + ids[1] * 373 + ids[2] * 17)() - 0.5) * o.shade * 2;
    const step = 255 / (o.levels - 1);
    return (
      "#" +
      mean
        .map((v, i) => {
          const raw = o.duo
            ? rgb(o.dark)[i] * (1 - l / 255) + (rgb(o.bright)[i] * l) / 255
            : l + ((v - l) * o.saturation) / 100;
          const k = clamp(((raw - 127.5) * o.contrast) / 100 + 127.5 + delta, 0, 255);
          return Math.round(Math.round(k / step) * step)
            .toString(16)
            .padStart(2, "0");
        })
        .join("")
    );
  }
  function paint(ctx, points, faces, o, w, h) {
    const svg = [],
      stroke = (o.stroke * Math.max(w, h)) / 1000;
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.lineJoin = "round";
    } else
      svg.push(
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          w +
          '" height="' +
          h +
          '" viewBox="0 0 ' +
          w +
          " " +
          h +
          '" stroke-linejoin="round">',
      );
    if (!o.clear) {
      if (ctx) {
        ctx.fillStyle = o.paper;
        ctx.fillRect(0, 0, w, h);
      } else svg.push('<rect width="100%" height="100%" fill="' + o.paper + '"/>');
    }
    for (const f of faces) {
      if (f.alpha === 0) continue;
      const fill = o.wire ? "none" : color(f, o),
        xy = f.ids.map((i) => [+(points[i].x * w).toFixed(4), +(points[i].y * h).toFixed(4)]);
      const line = stroke ? o.ink : fill,
        weight = stroke || (!o.wire && f.alpha === 1 && o.seal ? 0.55 : 0);
      if (ctx) {
        ctx.beginPath();
        ctx.moveTo(...xy[0]);
        ctx.lineTo(...xy[1]);
        ctx.lineTo(...xy[2]);
        ctx.closePath();
        ctx.globalAlpha = f.alpha;
        if (!o.wire) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (weight) {
          ctx.strokeStyle = line;
          ctx.lineWidth = weight;
          ctx.stroke();
        }
      } else
        svg.push(
          '<path d="M' +
            xy.join("L") +
            'Z" fill="' +
            fill +
            '" opacity="' +
            +f.alpha.toFixed(4) +
            '"' +
            (weight ? ' stroke="' + line + '" stroke-width="' + weight + '"' : "") +
            "/>",
        );
    }
    if (ctx) ctx.globalAlpha = 1;
    else return svg.join("\n") + "\n</svg>";
  }
  return { generate, triangulate, mesh, paint, color, clamp };
})();
if (typeof module !== "undefined") module.exports = LowPoly;
