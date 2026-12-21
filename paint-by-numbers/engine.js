"use strict";
function makePaintEngine() {
  const hex = (c) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
  function dimensions(w, h, max) {
    const k = max / Math.max(w, h);
    return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
  }
  // Quantize a weighted histogram, then classify each sample just once.
  function palette(data, count) {
    const hist = new Map(),
      keys = [];
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] / 255,
        r = 255 + (data[i] - 255) * a,
        g = 255 + (data[i + 1] - 255) * a,
        b = 255 + (data[i + 2] - 255) * a;
      const id = (r >> 3) * 1024 + (g >> 3) * 32 + (b >> 3);
      if (!hist.has(id)) hist.set(id, { rgb: [0, 0, 0], n: 0, dist: Infinity });
      const q = hist.get(id);
      q.n++;
      q.rgb[0] += r;
      q.rgb[1] += g;
      q.rgb[2] += b;
      keys.push(q);
    }
    const entries = [...hist.values()].sort((a, b) => b.n - a.n);
    for (const q of entries) q.rgb = q.rgb.map((c) => c / q.n);
    const colors = [entries[0].rgb];
    while (colors.length < count) {
      let next,
        score = 0;
      for (const q of entries) {
        q.dist = Math.min(q.dist, dist(q.rgb, colors[colors.length - 1]));
        const v = q.dist * Math.sqrt(q.n);
        if (v > score) {
          score = v;
          next = q;
        }
      }
      if (score === 0) break;
      colors.push(next.rgb);
    }
    for (let t = 0; t < 10; t++) {
      const sums = colors.map(() => [0, 0, 0, 0]);
      let changed = false;
      for (const q of entries) {
        let best = Infinity,
          k = 0;
        for (let j = 0; j < colors.length; j++) {
          const cost = dist(q.rgb, colors[j]);
          if (cost < best) {
            best = cost;
            k = j;
          }
        }
        if (q.k !== k) changed = true;
        q.k = k;
        const v = sums[k];
        v[3] += q.n;
        for (let i = 0; i < 3; i++) v[i] += q.rgb[i] * q.n;
      }
      for (let k = 0; k < colors.length; k++)
        if (sums[k][3]) colors[k] = sums[k].slice(0, 3).map((x) => x / sums[k][3]);
      if (!changed) break;
    }
    return { colors, labels: Uint8Array.from(keys, (q) => q.k) };
  }
  function dist(a, b) {
    return 2 * (a[0] - b[0]) ** 2 + 3 * (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  }
  function smooth(labels, w, h, repeats) {
    const freq = new Uint8Array(32);
    for (let t = 0; t < repeats; t++) {
      const out = labels.slice();
      for (let i = 0; i < labels.length; i++) {
        const x = i % w;
        freq.fill(0);
        for (let y = i - w; y <= i + w; y += w) {
          if (y < 0 || y >= labels.length) continue;
          freq[labels[y]]++;
          if (x) freq[labels[y - 1]]++;
          if (x < w - 1) freq[labels[y + 1]]++;
        }
        let best = freq[labels[i]];
        for (let k = 0; k < 32; k++)
          if (freq[k] > best) {
            out[i] = k;
            best = freq[k];
          }
      }
      labels = out;
    }
    return labels;
  }
  function regions(labels, w, h) {
    const ids = new Int32Array(w * h).fill(-1),
      queue = new Int32Array(w * h),
      parts = [];
    for (let i = 0; i < ids.length; i++) {
      if (ids[i] !== -1) continue;
      const id = parts.length,
        color = labels[i];
      let n = 1;
      queue[0] = i;
      ids[i] = id;
      function add(j) {
        if (ids[j] === -1 && labels[j] === color) {
          queue[n++] = j;
          ids[j] = id;
        }
      }
      for (let head = 0; head < n; head++) {
        const j = queue[head];
        if (j % w) add(j - 1);
        if (j % w < w - 1) add(j + 1);
        if (j >= w) add(j - w);
        if (j + w < ids.length) add(j + w);
      }
      parts.push({ id, color, n, side: 0, neighbors: new Map() });
    }
    // Largest inscribed square. The center and an explicit font bound keep
    // each number inside its own region, including rings with a hole.
    const sizes = new Uint16Array(ids.length);
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i],
        p = parts[id],
        x = i % w,
        y = Math.floor(i / w);
      const side = (sizes[i] =
        x && y && ids[i - 1] === id && ids[i - w] === id && ids[i - w - 1] === id
          ? 1 + Math.min(sizes[i - 1], sizes[i - w], sizes[i - w - 1])
          : 1);
      if (side > p.side) {
        p.side = side;
        p.x = x + 1 - side / 2;
        p.y = y + 1 - side / 2;
      }
      function join(j) {
        if (ids[j] === id) return;
        const other = parts[ids[j]];
        p.neighbors.set(other.id, (p.neighbors.get(other.id) || 0) + 1);
        other.neighbors.set(id, (other.neighbors.get(id) || 0) + 1);
      }
      if (x) join(i - 1);
      if (y) join(i - w);
    }
    return { ids, parts };
  }
  function simplify(labels, w, h, colors, min) {
    for (;;) {
      const { ids, parts } = regions(labels, w, h);
      let merged = 0;
      const taken = new Uint8Array(parts.length);
      // Separate donors and recipients avoid swapping two islands back and forth.
      for (const p of [...parts].sort((a, b) => a.n - b.n)) {
        if (taken[p.id] || (p.n >= min && p.side >= Math.min(4, Math.ceil(Math.sqrt(min) / 2)))) continue;
        let best = 0,
          to;
        for (const [id, len] of p.neighbors) {
          if (taken[id] === 1) continue;
          const score = len / (500 + dist(colors[p.color], colors[parts[id].color]));
          if (score > best) {
            best = score;
            to = id;
          }
        }
        if (to !== undefined) {
          p.color = parts[to].color;
          taken[p.id] = 1;
          taken[to] = 2;
          merged++;
        }
      }
      if (!merged) return { ids, parts };
      for (let i = 0; i < ids.length; i++) labels[i] = parts[ids[i]].color;
    }
  }
  // Orient every exposed cell edge clockwise. Reverse edges of adjacent
  // regions meet at the same midpoints. Keep three-way junctions fixed.
  function outline(ids, parts, w, h) {
    const stride = w + 1,
      edges = parts.map(() => new Map()),
      degree = new Uint8Array((h + 1) * stride);
    for (let i = 0; i < ids.length; i++) {
      const x = i % w,
        y = Math.floor(i / w),
        v = i + y,
        id = ids[i],
        map = edges[id];
      function edge(a, b) {
        if (!map.has(a)) map.set(a, []);
        map.get(a).push(b);
        degree[a]++;
      }
      if (!y || ids[i - w] !== id) edge(v, v + 1);
      if (x === w - 1 || ids[i + 1] !== id) edge(v + 1, v + 1 + stride);
      if (y === h - 1 || ids[i + w] !== id) edge(v + 1 + stride, v + stride);
      if (!x || ids[i - 1] !== id) edge(v + stride, v);
    }
    function xy(i) {
      return [i % stride, Math.floor(i / stride)];
    }
    function mid(a, b) {
      return [((a % stride) + (b % stride)) / 2, (Math.floor(a / stride) + Math.floor(b / stride)) / 2];
    }
    for (const part of parts) {
      const map = edges[part.id];
      let path = "";
      for (const [start, list] of map)
        while (list.length) {
          const loop = [];
          let v = start;
          do {
            loop.push(v);
            v = map.get(v).pop();
          } while (v !== start);
          path += "M" + mid(loop[loop.length - 1], start);
          for (let j = 0; j < loop.length; j++) {
            const a = loop[(j + loop.length - 1) % loop.length],
              b = loop[j],
              c = loop[(j + 1) % loop.length];
            if (a + c === 2 * b) continue;
            path += "L" + mid(a, b);
            path += (degree[b] === 2 ? "Q" + xy(b) + " " : "L" + xy(b) + " ") + mid(b, c);
          }
          path += "Z";
        }
      part.path = path;
      delete part.neighbors;
    }
  }
  function build(data, w, h, s) {
    const { colors, labels } = palette(data, s.colors);
    const { ids, parts } = simplify(smooth(labels, w, h, s.smooth), w, h, colors, s.min);
    outline(ids, parts, w, h);
    const used = [...new Set(parts.map((p) => p.color))].sort(
      (a, b) => colors[a].reduce((n, x) => n + x, 0) - colors[b].reduce((n, x) => n + x, 0),
    );
    const key = used.map((i) => ({ hex: hex(colors[i]), area: 0, count: 0 }));
    for (const p of parts) {
      p.color = used.indexOf(p.color);
      key[p.color].count++;
      key[p.color].area += p.n;
    }
    return { width: w, height: h, parts, ids, key };
  }
  return { build, dimensions };
}
const PaintEngine = makePaintEngine();
if (typeof module !== "undefined") module.exports = PaintEngine;
