"use strict";
const Scopes = (() => {
  const defaults = { ev: 0, low: 4, high: 251, rule: "all", view: "warnings", opacity: 85 };
  const colors = [
    [40, 39, 121],
    [46, 98, 195],
    [30, 163, 189],
    [98, 191, 147],
    [159, 163, 171],
    [241, 198, 65],
    [244, 124, 48],
    [231, 48, 81],
  ];
  const breaks = [0, 6, 31, 65, 103, 165, 215, 250];
  const tracks = ["Luma", "Red", "Green", "Blue"];
  const width = 320;
  function exposure(ev) {
    const table = new Uint8Array(256);
    for (let i = 0; i <= 255; i++) {
      const s = i / 255;
      const l = Math.min(1, (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4) * 2 ** ev);
      table[i] = Math.round(255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055));
    }
    return table;
  }
  const yOf = (r, g, b) => Math.floor((2126 * r + 7152 * g + 722 * b + 5000) / 10000);
  function flag(r, g, b, y, o) {
    const a = Math.min(r, g, b),
      z = Math.max(r, g, b);
    const lo = o.rule === "luma" ? y : o.rule === "any" ? a : z;
    const hi = o.rule === "luma" ? y : o.rule === "any" ? z : a;
    return (lo <= o.low ? 1 : 0) | (hi >= o.high ? 2 : 0);
  }
  function area(a, b, w, h) {
    const x = Math.max(0, Math.min(w - 1, Math.floor(Math.min(a.x, b.x))));
    const y = Math.max(0, Math.min(h - 1, Math.floor(Math.min(a.y, b.y))));
    return {
      x,
      y,
      w: Math.max(1, Math.min(w, Math.ceil(Math.max(a.x, b.x))) - x),
      h: Math.max(1, Math.min(h, Math.ceil(Math.max(a.y, b.y))) - y),
    };
  }
  function create(w, o) {
    return {
      n: 0,
      low: 0,
      high: 0,
      both: 0,
      w,
      o,
      map: exposure(o.ev),
      hist: tracks.map(() => new Uint32Array(256)),
      wave: tracks.map(() => new Uint32Array(width * 256)),
    };
  }
  // Each strip spans the entire selected width, with x relative to the left edge.
  function scan(s, d) {
    const { wave, hist, map, w, o } = s;
    for (let i = 0, x = 0; i < d.length; i += 4, x++) {
      if (x === w) x = 0;
      if (!d[i + 3]) continue;
      const r = map[d[i]],
        g = map[d[i + 1]],
        b = map[d[i + 2]],
        y = yOf(r, g, b);
      const f = flag(r, g, b, y, o),
        k = Math.floor((x * width) / w) * 256;
      s.n++;
      s.low += f & 1;
      s.high += f >> 1;
      if (f === 3) s.both++;
      hist[0][y]++;
      hist[1][r]++;
      hist[2][g]++;
      hist[3][b]++;
      wave[0][k + y]++;
      wave[1][k + r]++;
      wave[2][k + g]++;
      wave[3][k + b]++;
    }
  }
  function quantile(hist, n, p) {
    if (!n) return null;
    let target = Math.max(1, Math.ceil(p * n));
    for (let i = 0; i < 256; i++) {
      target -= hist[i];
      if (target <= 0) return i;
    }
    return null;
  }
  function ends(hist, o) {
    let low = 0,
      high = 0;
    for (let i = 0; i <= o.low; i++) low += hist[i];
    for (let i = o.high; i < 256; i++) high += hist[i];
    return { low, high };
  }
  function render(d, w, o, startRow = 0) {
    const map = exposure(o.ev),
      mix = o.opacity / 100;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = map[d[i]],
        g = map[d[i + 1]],
        b = map[d[i + 2]],
        y = yOf(r, g, b);
      let R = r,
        G = g,
        B = b;
      if (o.view === "gray") R = G = B = y;
      else if (o.view === "false") {
        let j = 7;
        while (y < breaks[j]) j--;
        [R, G, B] = colors[j];
      } else if (o.view === "warnings" || o.view === "zebra") {
        const f = flag(r, g, b, y, o),
          stripe = (((i / 4) % w) + Math.floor(i / 4 / w) + startRow) % 12 < 6;
        if (f && (o.view !== "zebra" || stripe)) {
          R = r + (f === 1 ? 20 - r : 255 - r) * mix;
          G = g + (f === 1 ? 120 - g : 35 - g) * mix;
          B = b + (f === 2 ? 50 - b : 255 - b) * mix;
        }
      }
      d[i] = R;
      d[i + 1] = G;
      d[i + 2] = B;
    }
    return d;
  }
  function csv(s, roi) {
    const head =
      "Level,Luma,Red,Green,Blue,Exposure EV,Low inclusive,High inclusive,Rule,Left,Top,Width,Height,Pixels,Shadow pixels,Highlight pixels,Both";
    const lines = [head];
    for (let i = 0; i < 256; i++)
      lines.push(
        [
          i,
          ...s.hist.map((h) => h[i]),
          s.o.ev,
          s.o.low,
          s.o.high,
          s.o.rule,
          roi.x,
          roi.y,
          roi.w,
          roi.h,
          s.n,
          s.low,
          s.high,
          s.both,
        ].join(","),
      );
    return lines.join("\r\n") + "\r\n";
  }
  return {
    exposure,
    yOf,
    flag,
    area,
    create,
    scan,
    quantile,
    ends,
    render,
    csv,
    defaults,
    width,
    tracks,
    breaks,
    colors,
  };
})();
if (typeof module !== "undefined") module.exports = Scopes;
