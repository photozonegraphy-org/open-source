"use strict";
const LensDOF = (() => {
  const formats = [
    ["Full frame", 36, 24],
    ["APS-C · 1.5×", 23.6, 15.7],
    ["Canon APS-C", 22.3, 14.9],
    ["Micro Four Thirds", 17.3, 13],
    ["1-inch type", 13.2, 8.8],
    ["Medium format · 44 × 33", 44, 33],
    ["Medium format · 54 × 40", 54, 40],
    ["Super 35", 24.89, 18.66],
  ];
  const stops = [
    0.7, 1, 1.2, 1.4, 1.8, 2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20,
    22, 25, 29, 32, 36, 40, 45, 51, 57, 64,
  ];
  const factor = (unit) => (unit === "ft" ? 304.8 : 1000);
  function range(v, min, max, name) {
    if (!Number.isFinite(v) || v < min || v > max)
      throw Error(name + " must be between " + min + " and " + max + ".");
    return v;
  }
  function sensor(width, height, coc) {
    range(width, 1, 300, "Sensor width in mm");
    range(height, 1, 300, "Sensor height in mm");
    const crop = Math.hypot(36, 24) / Math.hypot(width, height);
    return { width, height, crop, coc: range(coc ?? 0.03 / crop, 0.0001, 1, "Circle of confusion in mm") };
  }
  function distance(s, f) {
    if (s !== Infinity && (!Number.isFinite(s) || s <= f || s > 1e10))
      throw Error("Distance must exceed the focal length and be at most 10,000 km.");
  }
  // All internal distances are in mm from the lens principal plane.
  function optics(f, n, format, s) {
    range(f, 1, 2000, "Focal length in mm");
    range(n, 0.5, 128, "Aperture f-number");
    const { coc, width, height, crop } = format;
    const h = (f * f) / (n * coc),
      hyper = h + f;
    if (s === "hyper") s = hyper;
    distance(s, f);
    const near = s === Infinity ? h : (s * h) / (h + s - f);
    const far = s >= hyper * (1 - 1e-13) ? Infinity : (s * h) / (hyper - s);
    const mag = s === Infinity ? 0 : f / (s - f);
    return {
      s,
      f,
      n,
      hyper,
      near,
      far,
      depth: far - near,
      front: s - near,
      back: far === Infinity ? Infinity : far - s,
      width: width / mag,
      height: height / mag,
      mag,
      equivalent: f * crop,
      angle: (2 * Math.atan(width / (2 * f)) * 180) / Math.PI,
    };
  }
  function blur(r, d) {
    distance(d, r.f);
    return r.s === Infinity
      ? (r.f * r.f) / (r.n * d)
      : (r.f * r.f * Math.abs(1 - r.s / d)) / (r.n * (r.s - r.f));
  }
  function solve(f, format, near, far) {
    range(f, 1, 2000, "Focal length in mm");
    distance(near, f);
    distance(far, f);
    if (!Number.isFinite(near) || far <= near) throw Error("Set the far subject beyond the near subject.");
    const s = 2 / (1 / near + 1 / far);
    distance(s, f);
    const n = (f * f * (s / near - 1)) / (format.coc * (s - f));
    const stop = stops.find((v) => v >= n - 1e-12);
    return { s, n, stop };
  }
  function settings(tags) {
    function read(key) {
      let x = tags?.[key]?.value;
      if (Array.isArray(x) && x.length === 2) x = x[0] / x[1];
      return typeof x === "number" && Number.isFinite(x) ? x : null;
    }
    const f = read("FocalLength"),
      n = read("FNumber"),
      d = read("SubjectDistance");
    return {
      f: f >= 1 && f <= 2000 ? f : null,
      n: n >= 0.5 && n <= 128 ? n : null,
      s: d > 0 && d <= 1e7 && d * 1000 > f ? d * 1000 : null,
    };
  }
  return { formats, stops, factor, sensor, optics, blur, solve, settings };
})();
if (typeof module !== "undefined") module.exports = LensDOF;
