"use strict";
const Reframe = (() => {
  const clock = (t) => {
    let ms = Math.round(t * 1000);
    const pad = (n) => String(Math.floor(n)).padStart(2, "0");
    return (
      pad(ms / 3600000) +
      ":" +
      pad((ms / 60000) % 60) +
      ":" +
      pad((ms / 1000) % 60) +
      "." +
      String(ms % 1000).padStart(3, "0")
    );
  };

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const ms = (t) => Math.round(t * 1000) / 1000;
  const even = (n) => Math.max(2, 2 * Math.round(n / 2));
  function size(ratio, edge) {
    const [w, h] = ratio.split(":").map(Number);
    if (!(w > 0 && h > 0 && Number.isFinite(edge) && edge >= 2)) throw Error("Invalid output dimensions.");
    return w >= h ? [even(edge), even((edge * h) / w)] : [even((edge * w) / h), even(edge)];
  }
  function crop(w, h, aspect, p) {
    const width = Math.min(w, h * aspect) / p.z,
      height = width / aspect;
    const x = clamp(p.x * w - width / 2, 0, Math.max(0, w - width));
    const y = clamp(p.y * h - height / 2, 0, Math.max(0, h - height));
    return { x, y, width, height, cx: (x + width / 2) / w, cy: (y + height / 2) / h };
  }
  function put(keys, t, p) {
    const item = { x: p.x, y: p.y, z: p.z, t: ms(t) };
    return [...keys.filter((k) => k.t !== item.t), item].sort((a, b) => a.t - b.t);
  }
  function pose(keys, fixed, t, ease) {
    if (!keys.length) return fixed;
    const i = keys.findIndex((k) => k.t > t);
    if (i < 0) return keys.at(-1);
    if (i === 0 || ease === "hold") return keys[Math.max(0, i - 1)];
    const a = keys[i - 1],
      b = keys[i],
      p = (t - a.t) / (b.t - a.t);
    const u = ease === "smooth" ? p * p * (3 - 2 * p) : p;
    const lerp = (key) => a[key] + (b[key] - a[key]) * u;
    return { x: lerp("x"), y: lerp("y"), z: lerp("z") };
  }
  function trim(start, end, duration) {
    if (!(
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start >= 0 &&
      end <= duration &&
      end - start >= 0.099999
    ))
      throw Error("Select at least 0.1 s within the video.");
    return { start, end };
  }
  return { clock, ms, clamp, size, crop, put, pose, trim };
})();
if (typeof module !== "undefined") module.exports = Reframe;
