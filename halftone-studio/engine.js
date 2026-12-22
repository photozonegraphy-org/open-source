"use strict";
const Halftone = (() => {
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const defaults = {
    mode: "mono",
    shape: "round",
    density: 84,
    brightness: 0,
    contrast: 110,
    gamma: 100,
    invert: false,
    gain: 0,
    low: 0,
    high: 100,
    blur: 100,
    key: 100,
    saturation: 100,
    clear: false,
    paper: "#ffffff",
    multiply: true,
    ink0: "#152635",
    ink1: "#fc4b39",
    ink2: "#ffea00",
    ink3: "#10121a",
    angle0: 45,
    angle1: 15,
    angle2: 0,
    angle3: 45,
    shift: 0,
  };
  const processInks = {
    mode: "process",
    ink0: "#00aeef",
    ink1: "#ec008c",
    ink2: "#fff000",
    ink3: "#161623",
    angle0: 15,
    angle1: 75,
    angle2: 0,
    angle3: 45,
  };
  const presets = {
    Newsprint: {},
    Comic: { ...processInks, density: 74, gain: 6, saturation: 135, contrast: 118 },
    Indigo: { mode: "duo", ink0: "#25429e", ink1: "#fc5246", angle0: 25, angle1: 72, shift: 12, contrast: 125 },
    Etched: { shape: "line", angle0: 26, density: 120, contrast: 134 },
    Pop: {
      mode: "duo",
      ink0: "#421176",
      ink1: "#ff3591",
      paper: "#ffdf46",
      multiply: false,
      shape: "square",
      angle0: 0,
      angle1: 45,
      density: 50,
    },
    Offset: { ...processInks, shift: 38, density: 96, contrast: 102, key: 74 },
    Blueprint: {
      multiply: false,
      ink0: "#e2f7ff",
      paper: "#0e386c",
      invert: true,
      shape: "diamond",
      angle0: 0,
      contrast: 128,
    },
    Carbon: { shape: "square", angle0: 0, density: 64, ink0: "#171a21", contrast: 146, gain: -6 },
  };
  const names = (mode) =>
    mode === "process"
      ? ["Cyan", "Magenta", "Yellow", "Black"]
      : mode === "duo"
        ? ["Shadows", "Midtones"]
        : ["Ink"];
  // Each summed-area plane stores one alpha-weighted channel. A cell can
  // sample a larger or smaller neighborhood in constant time.
  function prepare({ data, width: w, height: h }) {
    const stride = w + 1,
      planes = Array.from({ length: 4 }, () => new Float64Array(stride * (h + 1)));
    for (let k = 0; k < 4; k++) {
      const plane = planes[k];
      for (let y = 0; y < h; y++) {
        let total = 0;
        for (let x = 0; x < w; x++) {
          const j = 4 * (y * w + x),
            i = (y + 1) * stride + x + 1;
          total += data[j + 3] * (k === 3 ? 1 : data[j + k]);
          plane[i] = plane[i - stride] + total;
        }
      }
    }
    const long = Math.max(w, h),
      width = (w * 1000) / long,
      height = (h * 1000) / long;
    function sample(x, y, r) {
      x = ((x + width / 2) * long) / 1000;
      y = ((y + height / 2) * long) / 1000;
      r *= long / 1000;
      const x0 = clamp(Math.floor(x - r), 0, w - 1),
        y0 = clamp(Math.floor(y - r), 0, h - 1),
        x1 = clamp(Math.ceil(x + r), x0 + 1, w),
        y1 = clamp(Math.ceil(y + r), y0 + 1, h);
      const a = y0 * stride + x0,
        b = y0 * stride + x1,
        c = y1 * stride + x0,
        d = y1 * stride + x1;
      function sum(k) {
        const p = planes[k];
        return p[d] - p[c] - p[b] + p[a];
      }
      const alpha = sum(3),
        factor = 1 / ((alpha || 1) * 255);
      return [sum(0) * factor, sum(1) * factor, sum(2) * factor, alpha / (255 * (x1 - x0) * (y1 - y0))];
    }
    return { sample, width, height };
  }
  // In the shadows a circle extends past its cell. Invert the area of
  // a circle clipped by a unit square to keep solid ink reachable.
  const radii = Array.from({ length: 4097 }, (_, i) => {
    const t = i / 4096;
    if (t <= Math.PI / 4) return Math.sqrt(t / Math.PI);
    let l = 0.5,
      h = Math.SQRT1_2;
    for (let k = 0; k < 22; k++) {
      const r = (l + h) / 2,
        s = r * r;
      if (Math.PI * s - 4 * (s * Math.acos(0.5 / r) - 0.5 * Math.sqrt(s - 0.25)) < t) l = r;
      else h = r;
    }
    return t === 1 ? Math.SQRT1_2 : (l + h) / 2;
  });
  function radius(shape, t) {
    if (shape === "round") return radii[Math.round(t * 4096)];
    if (shape === "line") return t / 2;
    if (shape === "diamond") return t < 0.5 ? Math.sqrt(0.5 * t) : 1 - Math.sqrt(0.5 * (1 - t));
    return Math.sqrt(t) / 2;
  }
  function amount([r, g, b, alpha], o, k) {
    if (!alpha) return 0;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    function adjust(v) {
      const t = clamp(((v - 0.5) * o.contrast) / 100 + 0.5 + o.brightness / 100) ** (100 / o.gamma);
      return o.invert ? 1 - t : t;
    }
    let t;
    if (o.mode === "process") {
      const channel = (v) => adjust(lum + ((v - lum) * o.saturation) / 100);
      const c = 1 - channel(r),
        m = 1 - channel(g),
        y = 1 - channel(b),
        black = (Math.min(c, m, y) * o.key) / 100;
      t = k === 3 ? black : ([c, m, y][k] - black) / Math.max(1e-8, 1 - black);
    } else {
      const dark = 1 - adjust(lum);
      t = o.mode === "mono" ? dark : k === 0 ? clamp((dark - 0.32) / 0.68) : clamp(dark * 1.6);
    }
    if (t <= 0 || t * 100 < o.low) return 0;
    return clamp(t + (o.gain / 100) * 4 * t * (1 - t), 0, o.high / 100) * alpha;
  }
  function screen(source, o) {
    const { width: w, height: h } = source,
      pitch = 1000 / o.density;
    const plates = names(o.mode).map((name, k) => {
      const angle = o["angle" + k],
        radians = (angle * Math.PI) / 180,
        c = Math.cos(radians),
        s = Math.sin(radians);
      const offset = (o.shift * pitch) / 100,
        dx = [0, offset, -offset, 0][k],
        dy = [0, -offset * 0.5, -offset * 0.5, 0][k];
      const bound = Math.ceil(Math.hypot(w, h) / (pitch * 2)) + 2,
        marks = [];
      let coverage = 0,
        samples = 0;
      for (let j = -bound; j <= bound; j++) {
        for (let i = -bound; i <= bound; i++) {
          const u = i * pitch,
            v = j * pitch,
            x = c * u - s * v,
            y = s * u + c * v;
          if (Math.abs(x + dx) > w / 2 + pitch || Math.abs(y + dy) > h / 2 + pitch) continue;
          const t = amount(source.sample(x, y, (pitch * o.blur) / 200), o, k);
          if (Math.abs(x) <= w / 2 && Math.abs(y) <= h / 2) {
            coverage += t;
            samples++;
          }
          const size = radius(o.shape, t) * pitch;
          if (size > 0) marks.push([u, v, size]);
        }
      }
      return { name, angle, dx, dy, marks, coverage: coverage / Math.max(1, samples), ink: o["ink" + k] };
    });
    return { width: w, height: h, pitch, plates, style: { ...o } };
  }
  function render(ctx, job, w, h, solo = -1) {
    const { width, height, plates, pitch, style: o } = job;
    const vector = !ctx,
      svg = [],
      f = (n) => +n.toFixed(4);
    if (vector)
      svg.push(
        '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          w +
          '" height="' +
          h +
          '" viewBox="0 0 ' +
          width +
          " " +
          height +
          '" preserveAspectRatio="none" style="isolation:isolate;overflow:hidden">',
      );
    else {
      ctx.save();
      ctx.scale(w / width, h / height);
    }
    if (!o.clear) {
      const paper = solo >= 0 ? "#ffffff" : o.paper;
      if (vector) svg.push('<rect width="100%" height="100%" fill="' + paper + '"/>');
      else {
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, width, height);
      }
    }
    // In two-ink knockout mode, print shadow detail above midtones.
    const order = o.mode === "duo" ? [1, 0] : plates.map((_, i) => i);
    for (const k of order) {
      if (solo >= 0 && solo !== k) continue;
      const p = plates[k],
        ink = solo >= 0 ? "#000000" : p.ink,
        multi = solo < 0 && o.multiply;
      const tx = width / 2 + p.dx,
        ty = height / 2 + p.dy;
      if (vector)
        svg.push(
          '<g id="' +
            p.name +
            '" fill="' +
            ink +
            '" transform="translate(' +
            tx +
            " " +
            ty +
            ") rotate(" +
            p.angle +
            ')"' +
            (multi ? ' style="mix-blend-mode:multiply"' : "") +
            ">",
        );
      else {
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate((p.angle * Math.PI) / 180);
        ctx.fillStyle = ink;
        if (multi) ctx.globalCompositeOperation = "multiply";
      }
      // Combine equal-ink marks into one fill so overlapping dots cannot
      // multiply their own ink, even with very dark tones.
      if (!vector) ctx.beginPath();
      const paths = [];
      for (const [x, y, r] of p.marks) {
        if (o.shape === "round") {
          if (vector) svg.push('<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '"/>');
          else {
            ctx.moveTo(x + r, y);
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.closePath();
          }
        } else if (o.shape === "diamond") {
          if (vector)
            paths.push(
              "M" +
                f(x) +
                " " +
                f(y - r) +
                "l" +
                f(r) +
                " " +
                f(r) +
                " " +
                f(-r) +
                " " +
                f(r) +
                " " +
                f(-r) +
                " " +
                f(-r) +
                "Z",
            );
          else {
            ctx.moveTo(x, y - r);
            ctx.lineTo(x + r, y);
            ctx.lineTo(x, y + r);
            ctx.lineTo(x - r, y);
            ctx.closePath();
          }
        } else {
          const half = o.shape === "line" ? pitch / 2 + 0.001 : r;
          if (vector)
            paths.push(
              "M" + f(x - half) + " " + f(y - r) + "h" + f(2 * half) + "v" + f(2 * r) + "h-" + f(2 * half) + "Z",
            );
          else ctx.rect(x - half, y - r, half * 2, 2 * r);
        }
      }
      if (vector) {
        if (paths.length) svg.push('<path d="' + paths.join("") + '"/>');
        svg.push("</g>");
      } else {
        ctx.fill();
        ctx.restore();
      }
    }
    if (vector) return svg.join("") + "</svg>";
    ctx.restore();
  }
  return { defaults, presets, names, clamp, prepare, radius, amount, screen, render };
})();
if (typeof module !== "undefined") module.exports = Halftone;
