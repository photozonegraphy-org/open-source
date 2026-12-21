"use strict";
const NDExposure = (() => {
  const shutters = [
    ...[
      32000, 16000, 8000, 6400, 5000, 4000, 3200, 2500, 2000, 1600, 1250, 1000, 800, 640, 500, 400, 320, 250,
      200, 160, 125, 100, 80, 60, 50, 40, 30, 25, 20, 15, 13, 10, 8, 6, 5, 4, 3,
    ].map((d) => "1/" + d),
    "0.4",
    "0.5",
    "0.6",
    "0.8",
    "1",
    "1.3",
    "1.6",
    "2",
    "2.5",
    "3.2",
    "4",
    "5",
    "6",
    "8",
    "10",
    "13",
    "15",
    "20",
    "25",
    "30",
  ];
  function range(value, lo, hi, label) {
    if (!Number.isFinite(value) || value < lo || value > hi)
      throw Error(label + " must be between " + lo + " and " + hi + ".");
    return value;
  }
  function parse(raw) {
    const parts = String(raw)
      .trim()
      .split(/\s*\/\s*/);
    if (parts.length > 2 || parts.some((s) => !/^(\d+\.?\d*|\.\d+)$/.test(s)))
      throw Error("Enter a shutter time such as 1/125 or 1.5 seconds.");
    return range(+parts[0] / (parts.length === 2 ? +parts[1] : 1), 1 / 100000, 86400, "Time in seconds");
  }
  function stops(amount, unit) {
    switch (unit) {
      case "stops":
        return range(amount, 0, 30, "Filter stops");
      case "density":
        return range(amount, 0, 9, "Optical density") * Math.LOG2E * Math.LN10;
      case "factor":
        return Math.log2(range(amount, 1, 1e9, "Filter factor"));
      default:
        throw Error("Choose a filter unit.");
    }
  }
  function calculate({ base, fromN, toN, fromISO, toISO, nd, extra, ev }) {
    const shutter = parse(base);
    for (const n of [fromN, toN]) range(n, 0.5, 128, "Aperture");
    for (const i of [fromISO, toISO]) range(i, 1, 10000000, "ISO");
    range(ev, -10, 10, "Exposure adjustment");
    const filter = range(nd, 0, 30, "First filter") + range(extra, 0, 30, "Second filter");
    const factor = 2 ** filter;
    const unfiltered = shutter * (toN / fromN) ** 2 * (fromISO / toISO) * 2 ** ev;
    const seconds = unfiltered * factor;
    return {
      seconds,
      unfiltered,
      filter,
      factor,
      transmission: 100 / factor,
      density: filter * Math.LOG10E * Math.LN2,
      change: Math.log2(seconds / shutter),
    };
  }
  function solve(result, target) {
    const required = Math.log2(parse(target) / result.unfiltered);
    const rounded = Math.round(required);
    return { required, rounded, seconds: result.unfiltered * 2 ** rounded };
  }
  function settings(tags) {
    function read(names, min, max) {
      for (const key of names) {
        let v = tags?.[key]?.value;
        if (Array.isArray(v)) v = v.length === 1 ? v[0] : v[0] / v[1];
        if (typeof v === "number" && v >= min && v <= max) return v;
      }
      return null;
    }
    return {
      shutter: read(["ExposureTime"], 1 / 100000, 86400),
      n: read(["FNumber"], 0.5, 128),
      iso: read(["ISOSpeedRatings", "PhotographicSensitivity", "ISO"], 1, 1e7),
    };
  }
  function display(s) {
    if (s < 0.25) return "1/" + Number((1 / s).toPrecision(5)) + " s";
    if (s < 60) return +s.toFixed(3) + " s";
    if (s >= 86400) return +Number(s / 86400).toPrecision(5) + " days";
    const ticks = Math.round(s * 10),
      h = Math.floor(ticks / 36000),
      m = Math.floor((ticks % 36000) / 600);
    return (h ? h + "h " : "") + m + "m " + (ticks % 600) / 10 + "s";
  }
  function clock(seconds, precise = false) {
    const scale = precise ? 1000 : 10;
    const n = Math.max(0, Math.round(seconds * scale));
    const whole = Math.floor(n / scale);
    return (
      [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60]
        .map((v) => String(v).padStart(2, "0"))
        .join(":") +
      "." +
      String(n % scale).padStart(precise ? 3 : 1, "0")
    );
  }
  // Recompute from the start instant so late browser callbacks never add exposure time.
  function timer(seconds, delay, start, now) {
    const elapsed = Math.max(0, (now - start) / 1000);
    if (elapsed < delay) return { phase: "delay", left: delay - elapsed, progress: 0 };
    const left = seconds + delay - elapsed;
    return left > 0
      ? { phase: "running", left, progress: 1 - left / seconds }
      : { phase: "finished", left: 0, progress: 1 };
  }
  return { shutters, parse, stops, calculate, solve, settings, display, clock, timer };
})();
if (typeof module !== "undefined") module.exports = NDExposure;
