"use strict";
function spinSequence(n, first, reverse, bounce) {
  const order = Array.from({ length: n }, (_, i) => (first + (reverse ? -i : i) + n) % n);
  return bounce ? order.concat(order.slice(1, -1).reverse()) : order;
}
function spinFrame(order, phase) {
  return order[Math.min(order.length - 1, Math.floor((phase - Math.floor(phase)) * order.length + 1e-10))];
}
function spinFormat(width, ratio) {
  const height = Math.round(width / ratio / 2) * 2;
  return [width, height];
}
function spinCenter(data, w, h, tolerance) {
  // Estimate a solid backdrop from the perimeter. Use a trimmed bounding box to reject specks.
  const rows = new Uint32Array(h),
    columns = new Uint32Array(w),
    edge = [[], [], [], []];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (x && y && x < w - 1 && y < h - 1) continue;
      const p = (y * w + x) * 4;
      for (let k = 0; k < 4; k++) edge[k].push(data[p + k]);
    }
  const bg = edge.map((a) => a.sort((a, b) => a - b)[Math.floor(a.length / 2)]);
  let total = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const dist = bg[3] < 64 ? data[p + 3] : Math.max(...bg.map((v, k) => Math.abs(data[p + k] - v)));
      if (dist < tolerance) continue;
      rows[y]++;
      columns[x]++;
      total++;
    }
  if (total < w * h * 0.01 || total > w * h * 0.87) return null;
  function center(a) {
    let left = 0,
      right = a.length - 1,
      l = 0,
      r = 0;
    while (l + a[left] < total * 0.01) l += a[left++];
    while (r + a[right] < total * 0.01) r += a[right--];
    return (left + right + 1) / 2 / a.length;
  }
  return { x: center(columns), y: center(rows) };
}
function spinPosition(src, w, h, mode, zoom) {
  const scale = (mode === "fit" ? Math.min : Math.max)(w / src.width, h / src.height) * zoom;
  return [scale * src.width, scale * src.height];
}
function spinMove(items, from, to) {
  const copy = items.slice();
  if (!Number.isInteger(from) || !Number.isInteger(to) || !copy[from] || !copy[to]) return copy;
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}
function spinEncodeText(text) {
  return JSON.stringify(text)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
}
if (typeof module !== "undefined")
  module.exports = {
    spinSequence,
    spinFrame,
    spinFormat,
    spinCenter,
    spinPosition,
    spinMove,
    spinEncodeText,
  };
