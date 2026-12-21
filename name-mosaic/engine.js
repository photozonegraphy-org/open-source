"use strict";
// All layout measurements are in 100 px type units. A cell always
// contains one complete shaped name, including in the final column.
const NameMosaic = (() => {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  function clean(s) {
    return s
      .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufffe\uffff]/g, " ")
      .replace(/\s+/gu, " ")
      .trim()
      .normalize("NFC");
  }
  function dimensions(w, h, edge) {
    const scale = Math.min(edge / Math.max(w, h), Math.sqrt(34000000 / (w * h)));
    return [Math.max(1, Math.floor(w * scale + 1e-6)), Math.max(1, Math.floor(h * scale + 1e-6))];
  }
  function layout(aspect, m, s) {
    const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const ih = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    if (!(ink > 0 && ih > 0 && m.width > 0)) throw Error("Enter a name with visible letters.");
    const line = ih * (1 + s.leading / 100) + 2,
      cell = Math.max(m.width, ink) + s.gap;
    const ratio = (aspect * line) / cell;
    // Keep enough space for a complete name, even on narrow photos.
    let rows = Math.min(s.rows, Math.max(1, Math.floor(Math.sqrt(85000 / ratio))));
    rows = Math.max(rows, Math.ceil(1 / ratio));
    const cols = Math.max(1, Math.round(rows * ratio));
    const dy = 100,
      dx = (dy * aspect * rows) / cols;
    const scale = Math.min(dx / cell, dy / line);
    const width = dx * cols,
      height = dy * rows;
    const stagger = s.stagger && cols >= 5;
    const nx = Math.max(1, Math.min(870, Math.ceil(1.45 * rows * aspect), Math.floor(165000 / rows)));
    return {
      width,
      height,
      cols,
      rows,
      dx,
      dy,
      scale,
      stagger,
      nx,
      count: cols * rows - (stagger ? Math.floor(rows / 2) : 0),
      ox: (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
      oy: (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
      advance: m.width,
      inkHeight: ih,
    };
  }
  const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  function tones(data, w, h, s) {
    const a = rgb(s.low),
      b = rgb(s.high),
      out = new Uint8ClampedArray(data.length);
    const lum = new Float32Array(w * h);
    for (let i = 0; i < lum.length; i++)
      lum[i] = (data[4 * i] * 0.2126 + data[4 * i + 1] * 0.7152 + data[4 * i + 2] * 0.0722) / 255;
    for (let i = 0; i < lum.length; i++) {
      const x = i % w,
        y = Math.floor(i / w),
        l = lum[i];
      const mean =
        (lum[x ? i - 1 : i] + lum[x + 1 < w ? i + 1 : i] + lum[y ? i - w : i] + lum[y + 1 < h ? i + w : i]) /
        4;
      const t =
        clamp(((l + ((l - mean) * s.detail) / 50 - 0.5) * s.contrast) / 100 + 0.5 + s.exposure / 100) **
        (100 / s.gamma);
      for (let j = 0; j < 3; j++) {
        let v =
          s.mode === "color"
            ? 255 * clamp(t + ((data[4 * i + j] / 255 - l) * s.sat) / 100)
            : a[j] + t * (b[j] - a[j]);
        const floor = s.floor / 100;
        out[4 * i + j] = v * (1 - floor) + (s.paper === "#ffffff" ? 0 : 255) * floor;
      }
      out[4 * i + 3] = data[4 * i + 3];
    }
    return out;
  }
  function escapeXML(v) {
    return v
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&apos;");
  }
  function svg(d, style, credit, edge) {
    const f = (v) => Number(v.toFixed(4)),
      n = escapeXML(d.text),
      hex = (v) => v.toString(16).padStart(2, "0");
    const [w, h] = dimensions(d.width, d.height, edge);
    const parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        w +
        '" height="' +
        h +
        '" viewBox="0 0 ' +
        f(d.width) +
        " " +
        f(d.height) +
        '"><title>Name mosaic</title><metadata>' +
        escapeXML(credit) +
        "</metadata><style>" +
        style +
        "</style>",
    ];
    if (!d.clear) parts.push('<rect width="100%" height="100%" fill="' + d.paper + '"/>');
    parts.push(
      '<g font-family="MosaicFace, sans-serif" font-size="100" text-anchor="middle" xml:space="preserve">',
    );
    for (let y = 0; y < d.rows; y++) {
      const shift = d.stagger && y % 2 ? 1 : 0;
      parts.push(
        '<defs><linearGradient id="r' +
          y +
          '" gradientUnits="userSpaceOnUse" x1="0" x2="' +
          f(d.width) +
          '" y1="0" y2="0">',
      );
      for (let x = 0; x < d.nx; x++) {
        const i = 4 * (y * d.nx + x),
          c = d.rgba;
        parts.push(
          '<stop offset="' +
            f((x + 0.5) / d.nx) +
            '" stop-color="#' +
            hex(c[i]) +
            hex(c[i + 1]) +
            hex(c[i + 2]) +
            '"' +
            (c[i + 3] < 255 ? ' stop-opacity="' + f(c[i + 3] / 255) + '"' : "") +
            "/>",
        );
      }
      parts.push('</linearGradient></defs><g fill="url(#r' + y + ')">');
      const yy = f((y + 0.5) * d.dy + d.oy * d.scale);
      for (let x = 0; x < d.cols - shift; x++) {
        const xx = f((x + 0.5 + shift * 0.5) * d.dx + d.ox * d.scale);
        parts.push(
          '<text direction="' +
            d.dir +
            '" x="' +
            xx +
            '" y="' +
            yy +
            '" font-size="' +
            f(100 * d.scale) +
            '" textLength="' +
            f(d.advance * d.scale) +
            '" lengthAdjust="spacingAndGlyphs">' +
            n +
            "</text>",
        );
      }
      parts.push("</g>");
    }
    parts.push("</g></svg>");
    return parts.join("");
  }
  return { clean, dimensions, layout, tones, escapeXML, svg };
})();
if (typeof module !== "undefined") module.exports = NameMosaic;
