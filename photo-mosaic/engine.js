"use strict";
// A signature holds mean RGB and four quadrant luminances relative to the mean.
function mosaicEngine() {
  function grid(w, h, n) {
    const unit = Math.max(w, h) / n;
    return [Math.max(1, Math.round(w / unit)), Math.max(1, Math.round(h / unit))];
  }
  function size(w, h, limit) {
    const k = Math.min(limit / Math.max(w, h), Math.sqrt(16000000 / (w * h)));
    return [Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k))];
  }
  function signatures(bytes, n, m) {
    const result = new Float32Array(n * m * 7);
    for (let y = 0; y < m; y++)
      for (let x = 0; x < n; x++) {
        const j = 7 * (y * n + x);
        for (let dy = 0; dy < 2; dy++)
          for (let dx = 0; dx < 2; dx++) {
            const i = 4 * ((2 * y + dy) * 2 * n + x * 2 + dx),
              r = bytes[i],
              g = bytes[i + 1],
              b = bytes[i + 2];
            result[j] += r / 4;
            result[j + 1] += g / 4;
            result[j + 2] += b / 4;
            result[j + 3 + dy * 2 + dx] = 0.3 * r + 0.6 * g + 0.1 * b;
          }
        const mean = 0.3 * result[j] + 0.6 * result[j + 1] + 0.1 * result[j + 2];
        for (let i = 3; i < 7; i++) result[j + i] -= mean;
      }
    return result;
  }
  function plan(n, m, targets, tiles, { detail, variety, avoid, seed, noise, pins }) {
    const count = tiles.length / 7;
    if (!count) throw new Error("Choose at least one tile.");
    const ids = new Uint16Array(n * m),
      uses = new Uint32Array(count);
    let random = seed >>> 0;
    const reserved = new Uint32Array(count);
    for (let i = 0; i < ids.length; i++) {
      let best = Infinity,
        chosen = pins[i],
        x = i % n;
      // Respect fixed cells, including neighbors to the right or below.
      if (chosen === undefined) {
        if (avoid)
          for (let row = -1; row <= 1; row++)
            for (let col = -1; col <= 1; col++) {
              if (x + col < 0 || x + col >= n) continue;
              const near = i + row * n + col;
              if (near >= 0 && near < i) reserved[ids[near]] = i + 1;
              else if (pins[near] !== undefined) reserved[pins[near]] = i + 1;
            }
        const t = i * 7;
        for (let k = 0; k < count; k++) {
          const p = k * 7,
            r = targets[t] - tiles[p],
            g = targets[t + 1] - tiles[p + 1],
            b = targets[t + 2] - tiles[p + 2];
          let score = 0.3 * r * r + 0.6 * g * g + 0.1 * b * b;
          if (detail)
            for (let a = 3; a < 7; a++) {
              const delta = targets[t + a] - tiles[p + a];
              score += detail * 0.0025 * delta * delta;
            }
          score += (uses[k] * variety * variety * 0.35 * count) / ids.length;
          if (avoid && reserved[k] === i + 1) score += 1e9;
          random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
          score += (random / 4294967296) * noise * noise;
          if (score < best) {
            best = score;
            chosen = k;
          }
        }
      }
      ids[i] = chosen;
      uses[chosen]++;
    }
    return { ids, uses };
  }
  return { grid, size, signatures, plan };
}
if (typeof module !== "undefined") module.exports = mosaicEngine();
