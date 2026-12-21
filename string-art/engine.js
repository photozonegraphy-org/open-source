"use strict";
// Unit diameter in board coordinates. The first pin is at 12 o'clock.
function threadEngine() {
  const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
  function points(n) {
    return Array.from({ length: n }, (_, i) => [
      0.5 * Math.sin((i * 2 * Math.PI) / n),
      -0.5 * Math.cos((i * 2 * Math.PI) / n),
    ]);
  }
  function lineLength(a, b, n, mm) {
    return mm * Math.sin((Math.PI * Math.abs(a - b)) / n);
  }
  function length(path, n, mm) {
    let total = 0;
    for (let i = 1; i < path.length; i++) total += lineLength(path[i - 1], path[i], n, mm);
    return total / 1000;
  }
  function target(pixels, size, s) {
    const l = new Float32Array(size * size),
      out = new Float32Array(l.length);
    for (let j = 0; j < l.length; j++) {
      const i = j * 4;
      const tone = (pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722) / 255;
      l[j] = s.invert ? tone : 1 - tone;
    }
    for (let i = 0; i < l.length; i++) {
      const x = i % size,
        y = Math.floor(i / size);
      if (Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) > size / 2) continue;
      const edge = Math.abs(
        l[i] -
          (l[x ? i - 1 : i] +
            l[x + 1 < size ? i + 1 : i] +
            l[y ? i - size : i] +
            l[y + 1 < size ? i + size : i]) /
            4,
      );
      out[i] =
        (pixels[4 * i + 3] / 255) *
        clamp(0.5 + ((l[i] - 0.5) * s.contrast) / 100 + s.density / 100 + (edge * s.detail) / 12);
    }
    return out;
  }
  // Incremental solver. Cache each unoriented chord once. A tick has a
  // bounded amount of work so the UI can cancel or replace a calculation.
  function solver(pixels, size, s) {
    const n = s.pins,
      pts = points(n).map((p) => p.map((v) => (0.5 + v) * (size - 1)));
    const residual = target(pixels, size, s),
      cache = new Array(n * n),
      path = [0];
    let stopped = false;
    function chord(a, b) {
      const key = Math.min(a, b) * n + Math.max(a, b);
      if (cache[key]) return cache[key];
      const [ax, ay] = pts[a],
        [bx, by] = pts[b],
        dx = bx - ax,
        dy = by - ay;
      const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
      const samples = new Uint32Array(steps - 1);
      // Ignore the shared nail endpoints during optimization.
      for (let i = 1; i < steps; i++)
        samples[i - 1] = Math.round(ay + (dy * i) / steps) * size + Math.round(ax + (dx * i) / steps);
      const item = { samples, used: false, weight: 1 / Math.sqrt(steps) };
      cache[key] = item;
      return item;
    }
    const amount = s.strength / 100;
    function advance(count) {
      while (!stopped && path.length <= s.lines && count-- > 0) {
        const a = path[path.length - 1];
        let best = 0,
          to = -1;
        for (let k = s.skip; k <= n - s.skip; k++) {
          const b = (a + k) % n,
            edge = chord(a, b);
          if (edge.used) continue;
          // Squared-error improvement for a constant ink deposit, moderated
          // by the chord length to avoid favoring only diameters.
          const sample = edge.samples;
          let gain = -sample.length * amount * 0.5;
          for (let j = 0; j < sample.length; j++) gain += residual[sample[j]];
          gain *= edge.weight;
          if (gain > best) {
            best = gain;
            to = b;
          }
        }
        if (to < 0) {
          stopped = true;
          break;
        }
        const chosen = chord(a, to);
        chosen.used = true;
        for (const i of chosen.samples) residual[i] -= amount;
        path.push(to);
      }
      return stopped || path.length > s.lines;
    }
    return { advance, path };
  }
  return { points, target, solver, lineLength, length };
}
const ThreadArt = threadEngine();
if (typeof module !== "undefined") module.exports = ThreadArt;
