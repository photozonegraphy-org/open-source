"use strict";
function exposureEngine() {
  function size(w, h, edge) {
    const scale = Math.min(1, edge / Math.max(w, h), Math.sqrt(16000000 / (w * h)));
    return [Math.max(1, Math.floor(w * scale)), Math.max(1, Math.floor(h * scale))];
  }
  function coverage(w, h, W, H, degrees, zoom) {
    const a = (degrees * Math.PI) / 180,
      c = Math.abs(Math.cos(a)),
      s = Math.abs(Math.sin(a));
    return (Math.max((w * c + h * s) / W, (h * c + w * s) / H) * zoom) / 100;
  }
  function tonal(pixels, light, mid, soft) {
    const band = Math.max(1, soft * 2.55);
    for (let i = 0; i < pixels.length; i += 4) {
      const v = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
      const t = Math.min(1, Math.max(0, (v - mid * 2.55) / band + 0.5));
      const a = t * t * (3 - 2 * t);
      pixels[i + 3] = Math.round(255 * (light ? a : 1 - a));
    }
  }
  function grade(data, ev, sat, contrast) {
    const gain = 2 ** (ev / 100),
      s = sat / 100,
      k = contrast / 100;
    for (let i = 0; i < data.length; i += 4) {
      const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      for (let z = i; z < i + 3; z++) data[z] = ((l + (data[z] - l) * s) * gain - 127.5) * k + 127.5;
    }
  }
  return { size, coverage, tonal, grade };
}
if (typeof module !== "undefined") module.exports = exposureEngine();
