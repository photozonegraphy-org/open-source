"use strict";
const StudioRender = (() => {
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };
  const rgb = (s) => (s ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : [0, 0, 0]);
  const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x));
  function fit(w, h, limit) {
    const k = limit ? Math.min(1, limit / Math.max(w, h)) : 1;
    return make(w * k, h * k);
  }
  function scaled(src, w, h, limit) {
    const out = fit(w, h, limit),
      c = out.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(src, 0, 0, out.width, out.height);
    return out;
  }
  function gaussian(src, r) {
    const w = src.width,
      h = src.height,
      a = make(w, h),
      ctx = a.getContext("2d");
    // Extend each edge to keep the blur opaque at the frame boundary.
    const p = Math.ceil(r * 3),
      pad = make(w + p * 2, h + p * 2),
      c = pad.getContext("2d");
    for (const [x, X, W, A] of [
      [0, 0, 1, p],
      [0, p, w, w],
      [w - 1, w + p, 1, p],
    ])
      for (const [y, Y, H, B] of [
        [0, 0, 1, p],
        [0, p, h, h],
        [h - 1, h + p, 1, p],
      ])
        c.drawImage(src, x, y, W, H, X, Y, A, B);
    if ("filter" in ctx) {
      ctx.filter = "blur(" + r + "px)";
      ctx.drawImage(pad, -p, -p);
    } else {
      const small = scaled(src, Math.max(1, w / r), Math.max(1, h / r));
      ctx.drawImage(small, 0, 0, w, h);
    }
    pad.width = 0;
    return a;
  }
  function toneMap(d, id) {
    const bins = Array.from({ length: 4 }, () => new Uint32Array(256)),
      sum = [0, 0, 0, 0];
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      n++;
      for (let k = 0; k < 4; k++) {
        const x = k === 3 ? Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) : d[i + k];
        sum[k] += x;
        bins[k][x]++;
      }
    }
    return bins.map((bin, k) => {
      let a = 0,
        b = 255,
        j = 0;
      while (a < 255 && (j += bin[a]) < n * 0.005) a++;
      j = 0;
      while (b > 0 && (j += bin[b]) < n * 0.005) b--;
      const scale =
        id === "autowb"
          ? clamp((sum[0] + sum[1] + sum[2]) / Math.max(1, 3 * sum[k]), 0.5, 2)
          : id === "autoexpose"
            ? clamp((118 * n) / Math.max(1, sum[3]), 0.25, 4)
            : null;
      return [scale ?? (b - a > 10 ? 255 / (b - a) : 1), scale || b - a <= 10 ? 0 : a];
    });
  }
  function pixel(out, o) {
    const { id } = o,
      w = out.width,
      h = out.height,
      ctx = out.getContext("2d"),
      image = ctx.getImageData(0, 0, w, h),
      d = image.data;
    const a = o.amount / 100,
      z = (o.strength ?? 100) / 100,
      t = ((o.angle || 0) * Math.PI) / 180,
      m = Math.min(w, h);
    const dark = rgb(o.dark || o.source || o.color),
      light = rgb(o.light || o.color);
    const auto = id.startsWith("auto") ? toneMap(d, id) : null;
    const detail = ["sharp", "clarity", "smooth", "high", "tilt"].includes(id);
    const blurred = detail
      ? gaussian(
          out,
          Math.max(
            0.6,
            m *
              (id === "sharp"
                ? o.radius / 21000
                : id === "clarity"
                  ? 0.016
                  : id === "smooth"
                    ? 0.004
                    : o.radius / 2500),
          ),
        )
      : null;
    const copy = blurred
      ? blurred.getContext("2d").getImageData(0, 0, w, h).data
      : ["rgb", "glitch", "emboss", "sketch", "barrel", "twist", "wave", "prism"].includes(id)
        ? d.slice()
        : null;
    const X = ((o.x ?? 50) * w) / 100,
      Y = ((o.y ?? 50) * h) / 100,
      cos = Math.cos(t),
      sin = Math.sin(t);
    let seed = 2197;
    for (let y = 0; y < h; y++) {
      const shift =
        id === "glitch"
          ? Math.round(
              Math.sin(Math.floor(y / Math.max(2, h / 66)) * 421) *
                w *
                0.067 *
                z *
                (y % Math.max(5, Math.floor(h / 5)) < h * 0.035 ? 1 : 0.09),
            )
          : 0;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4,
          r = d[i],
          g = d[i + 1],
          b = d[i + 2],
          L = 0.2126 * r + 0.7152 * g + 0.0722 * b,
          l = L / 255;
        const dx = (x - X) / m,
          dy = (y - Y) / m,
          q = dx * dx + dy * dy;
        if (["barrel", "twist", "wave", "prism"].includes(id)) {
          let u = dx,
            v = dy;
          if (id === "barrel") {
            const k = 1 / (1 + a * 0.9 * Math.min(q, 1));
            u *= k;
            v *= k;
          } else {
            const dist = Math.sqrt(q),
              phi = Math.atan2(dy, dx);
            let theta = phi,
              R = dist;
            if (id === "twist") theta += t * Math.exp(-6 * q);
            if (id === "wave") R += z * 0.025 * Math.sin(90 * dist);
            if (id === "prism") {
              const step = (Math.PI * 2) / o.sides;
              theta = Math.abs(((phi + Math.PI * 2) % step) - step / 2);
            }
            u = Math.cos(theta) * R;
            v = Math.sin(theta) * R;
          }
          const j = (clamp(Math.round(v * m + Y), 0, h - 1) * w + clamp(Math.round(u * m + X), 0, w - 1)) * 4;
          for (let k = 0; k < 4; k++) d[i + k] = copy[j + k];
          continue;
        }
        if (id === "hue") {
          const A = (1 - cos) / 3,
            C = sin / Math.sqrt(3);
          d[i] = (cos + A) * r + (A - C) * g + (A + C) * b;
          d[i + 1] = (A + C) * r + (cos + A) * g + (A - C) * b;
          d[i + 2] = (A - C) * r + (A + C) * g + (cos + A) * b;
          continue;
        }
        if (id === "sepia") {
          d[i] = r * (1 - z) + z * (0.393 * r + 0.769 * g + 0.189 * b);
          d[i + 1] = g * (1 - z) + z * (0.349 * r + 0.686 * g + 0.168 * b);
          d[i + 2] = b * (1 - z) + z * (0.272 * r + 0.534 * g + 0.131 * b);
          continue;
        }
        if (id === "grain") seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const step = Math.max(1, Math.round(m * z * 0.025));
        for (let k = 0; k < 3; k++) {
          const p = i + k,
            v = d[p];
          let value = v;
          switch (id) {
            case "exposure":
              value = v * 2 ** (a * 3);
              break;
            case "brightness":
              value = v + a * 130;
              break;
            case "contrast":
              value = 127.5 + (v - 127.5) * 2 ** (a * 2);
              break;
            case "shadows":
              value = v + a * 125 * (1 - l) ** 2;
              break;
            case "highlights":
              value = v + a * 125 * l * l;
              break;
            case "whites":
              value = v + a * 180 * Math.max(0, l - 0.55);
              break;
            case "blacks":
              value = v + a * 190 * Math.max(0, 0.45 - l);
              break;
            case "gamma":
              value = 255 * (v / 255) ** (2 ** -a);
              break;
            case "fade":
              value = 45 * z + v * (1 - 0.27 * z);
              break;
            case "levels":
              value = (255 * (v - o.low)) / (o.high - o.low);
              break;
            case "warmth":
              value = v + a * (k === 0 ? 60 : k === 1 ? 8 : -62);
              break;
            case "tint":
              value = v + a * (k === 1 ? -58 : 24);
              break;
            case "saturation":
              value = L + (v - L) * (1 + a);
              break;
            case "vibrance":
              value = v + a * (v - L) * (1 - (Math.max(r, g, b) - Math.min(r, g, b)) / 255) * 1.7;
              break;
            case "balance":
              value = v + (k === 0 ? o.r : k === 1 ? o.g : o.b);
              break;
            case "split":
              value = v + z * ((1 - l) * (dark[k] - 128) + l * (light[k] - 128)) * 0.55;
              break;
            case "replace":
            case "splash": {
              const match = clamp(
                1 - ((r - dark[0]) ** 2 + (g - dark[1]) ** 2 + (b - dark[2]) ** 2) / (o.radius * 4.42) ** 2,
              );
              value = id === "replace" ? v + (light[k] - v) * match : L + (v - L) * match;
              break;
            }
            case "mono":
              value = (o.r * r + o.g * g + o.b * b) / (o.r + o.g + o.b);
              break;
            case "sharp":
            case "clarity":
              value = v + (v - copy[p]) * z * (id === "sharp" ? 3 : 1.4);
              break;
            case "grain":
              value = v + (seed / 4294967296 - 0.5) * 95 * z;
              break;
            case "tilt":
              value = v + (copy[p] - v) * clamp((Math.abs(y - Y) / h - 0.08) * 5);
              break;
            case "smooth":
              value = v + (copy[p] - v) * z * clamp(1 - Math.abs(copy[p] - v) / 60);
              break;
            case "high":
              value = 128 + v - copy[p];
              break;
            case "vignette":
              value = v * (1 - z * clamp(q * 1.85));
              break;
            case "grad":
              value = v + (dark[k] - v) * z * clamp(0.5 + dx * cos + dy * sin);
              break;
            case "rgb":
              value = copy[(y * w + clamp(x + (k - 1) * step, 0, w - 1)) * 4 + k];
              break;
            case "invert":
              value = v + (255 - 2 * v) * z;
              break;
            case "solar":
              value = v > o.threshold ? 255 - v : v;
              break;
            case "poster":
              value = (Math.round((v * (o.steps - 1)) / 255) * 255) / (o.steps - 1);
              break;
            case "binary":
              value = L >= o.threshold ? 255 : 0;
              break;
            case "duo":
              value = dark[k] + (light[k] - dark[k]) * l;
              break;
            case "emboss":
              value = 128 + (v - copy[Math.max(k, p - 4 * w - 4)]) * z * 3;
              break;
            case "sketch":
              value =
                255 - z * 4 * (Math.abs(v - copy[x ? p - 4 : p]) + Math.abs(v - copy[y ? p - w * 4 : p]));
              break;
            case "glitch":
              value = copy[(y * w + clamp(x + shift + (k - 1) * Math.round(z * 3), 0, w - 1)) * 4 + k];
              break;
            case "autolevel":
            case "autowb":
            case "autoexpose":
            case "autocontrast": {
              const [scale, base] = auto[id === "autocontrast" ? 3 : k];
              value = v + z * ((v - base) * scale - v);
              break;
            }
            default:
              throw Error("Unknown adjustment " + id);
          }
          d[p] = value;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
    if (blurred) blurred.width = 0;
  }
  function drawGraphics(c, w, h, o) {
    const m = Math.min(w, h),
      s = Math.max(1, (m * o.size) / 100),
      x = (w * o.x) / 100,
      y = (h * o.y) / 100;
    c.save();
    c.globalAlpha = (o.opacity ?? 100) / 100;
    c.fillStyle = c.strokeStyle = o.color;
    c.lineWidth = Math.max(1, s * 0.12);
    c.lineCap = "round";
    if (o.font) {
      c.font = s + 'px "pw-' + o.font + '",sans-serif';
      c.textAlign = "center";
      c.textBaseline = "middle";
    }
    switch (o.id) {
      case "text":
        c.translate(x, y);
        c.rotate((o.angle * Math.PI) / 180);
        c.fillText(o.text, 0, 0, w * 0.96);
        break;
      case "caption": {
        const top = o.side === "Bottom" ? h - 1.6 * s : 0;
        c.fillStyle = o.background;
        c.fillRect(0, top, w, 1.6 * s);
        c.fillStyle = o.color;
        c.fillText(o.text, w / 2, top + 0.8 * s, w * 0.95);
        break;
      }
      case "water": {
        c.translate(w / 2, h / 2);
        c.rotate((o.angle * Math.PI) / 180);
        const R = Math.hypot(w, h) / 2,
          dy = Math.max(2.3 * s, R / 30),
          dx = Math.max(5 * s, R / 25);
        for (let i = -Math.ceil(R / dy); i <= R / dy; i++)
          for (let j = -Math.ceil(R / dx); j <= R / dx; j++) c.fillText(o.text, j * dx, i * dy, dx * 0.86);
        break;
      }
      case "speech": {
        const W = Math.min(0.92 * w, c.measureText(o.text).width + s);
        c.fillStyle = o.background;
        c.beginPath();
        c.roundRect(x - W / 2, y - 0.8 * s, W, 1.6 * s, 0.32 * s);
        c.fill();
        c.beginPath();
        c.moveTo(x - s * 0.25, y + 0.7 * s);
        c.lineTo(x, y + 1.3 * s);
        c.lineTo(x + s * 0.25, y + 0.7 * s);
        c.fill();
        c.fillStyle = o.color;
        c.fillText(o.text, x, y, W * 0.92);
        break;
      }
      case "logo": {
        if (!o.logo) throw Error("Choose a logo to place on the photo.");
        const k = s / Math.max(o.logo.width, o.logo.height),
          a = o.logo.width * k,
          b = o.logo.height * k;
        c.drawImage(o.logo, x - a / 2, y - b / 2, a, b);
        break;
      }
      case "arrow":
      case "line": {
        c.translate(x, y);
        c.rotate((o.angle * Math.PI) / 180);
        c.beginPath();
        c.moveTo(-s, 0);
        c.lineTo(s, 0);
        if (o.id === "arrow") {
          c.lineTo(s * 0.54, -s * 0.32);
          c.moveTo(s, 0);
          c.lineTo(s * 0.54, s * 0.32);
        }
        c.stroke();
        break;
      }
      case "box":
        c.fillRect(x - s, y - s * 0.6, s * 2, s * 1.2);
        break;
      case "ring":
      case "tag":
        c.beginPath();
        c.arc(x, y, s * 0.65, 0, Math.PI * 2);
        if (o.id === "ring") c.stroke();
        else {
          c.fill();
          c.fillStyle = "#fff";
          c.font = "bold " + s * 0.68 + "px sans-serif";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(o.number, x, y);
        }
        break;
    }
    c.restore();
  }
  function paths(c, w, h, o) {
    c.lineWidth = Math.max(1, (Math.min(w, h) * o.size) / 100);
    c.lineJoin = c.lineCap = "round";
    for (const line of o.paths) {
      c.beginPath();
      if (line.length === 1) {
        c.arc(line[0][0] * w, line[0][1] * h, c.lineWidth / 2, 0, Math.PI * 2);
        c.fill();
      } else {
        for (const [x, y] of line) c.lineTo(x * w, y * h);
        c.stroke();
      }
    }
  }
  function drawBrush(c, w, h, o, src) {
    const mask = make(w, h),
      g = mask.getContext("2d");
    g.fillStyle = g.strokeStyle = o.color || "#000";
    paths(g, w, h, o);
    if (o.id === "erase") c.globalCompositeOperation = "destination-out";
    else if (o.id === "marker") c.globalCompositeOperation = "multiply";
    else if (o.id === "dye") c.globalCompositeOperation = "color";
    else if (!o.color) {
      const fx = {
        soft: "blur",
        gray: "mono",
        mosaic: "pixel",
        detail: "sharp",
        dodge: "exposure",
        burn: "exposure",
      }[o.id];
      const next = render(src, { ...Workbench.create(fx, w, h), amount: o.id === "burn" ? -40 : 40 }, w, h);
      g.globalCompositeOperation = "source-in";
      g.drawImage(next, 0, 0);
      next.width = 0;
    }
    c.globalAlpha = o.opacity / 100;
    c.drawImage(mask, 0, 0);
    mask.width = 0;
  }
  function ai(c, w, h, o, src) {
    if (!o.mask) throw Error("Run a model first.");
    const subject = scaled(src, w, h),
      s = subject.getContext("2d");
    if (o.id === "relight") pixel(subject, { id: "exposure", amount: o.amount });
    s.globalCompositeOperation = "destination-in";
    s.drawImage(o.mask, 0, 0, w, h);
    c.clearRect(0, 0, w, h);
    if (o.id === "defocus") {
      const blur = gaussian(src, Math.max(0.5, (Math.min(w, h) * o.radius) / 2300));
      c.drawImage(blur, 0, 0);
      blur.width = 0;
    }
    if (o.id === "back") {
      c.fillStyle = o.color;
      c.fillRect(0, 0, w, h);
    }
    if (o.id === "pop") {
      c.drawImage(src, 0, 0);
      const g = c.getImageData(0, 0, w, h),
        d = g.data;
      for (let i = 0; i < d.length; i += 4) {
        const L = d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
        for (let k = i; k < i + 3; k++) d[k] += ((L - d[k]) * o.strength) / 100;
      }
      c.putImageData(g, 0, 0);
    }
    if (o.id === "relight" || o.id === "rim") c.drawImage(src, 0, 0);
    if (o.id === "rim") {
      const ring = make(w, h),
        g = ring.getContext("2d"),
        r = (Math.min(w, h) * o.size) / 500;
      for (let i = 0; i < 24; i++) {
        const t = (i * Math.PI) / 12;
        g.drawImage(o.mask, r * Math.cos(t), r * Math.sin(t), w, h);
      }
      g.globalCompositeOperation = "source-in";
      g.fillStyle = o.color;
      g.fillRect(0, 0, w, h);
      c.drawImage(ring, 0, 0);
      ring.width = 0;
    }
    c.drawImage(subject, 0, 0);
    subject.width = 0;
  }
  function render(src, o, W, H, limit = 0) {
    const id = o.id,
      [A, B] = Workbench.dims(W, H, o);
    if (!Workbench.valid(A, B)) throw Error("Use 1–10,000 pixels per side and no more than 24 MP.");
    const out = fit(A, B, limit),
      w = out.width,
      h = out.height,
      m = Math.min(w, h),
      c = out.getContext("2d");
    const a = (o.angle * Math.PI) / 180,
      z = o.strength / 100,
      r = Math.max(0.5, (m * o.radius) / 2500),
      s = Math.max(1, (m * o.size) / 100);
    const group = Workbench.tools[id].group;
    c.imageSmoothingQuality = "high";
    const full = () => c.drawImage(src, 0, 0, w, h);
    const fill = () => {
      c.fillStyle = o.color;
      c.fillRect(0, 0, w, h);
    };
    switch (id) {
      case "crop":
        if (o.x < 0 || o.y < 0 || o.x + A > W || o.y + B > H) throw Error("Keep the crop inside the photo.");
        c.drawImage(
          src,
          (o.x * src.width) / W,
          (o.y * src.height) / H,
          (A * src.width) / W,
          (B * src.height) / H,
          0,
          0,
          w,
          h,
        );
        break;
      case "resize":
      case "compress":
        full();
        break;
      case "rotate": {
        const half = o.turn === "180°",
          u = half ? w : h,
          v = half ? h : w;
        c.translate(w / 2, h / 2);
        c.rotate(half ? Math.PI : o.turn === "90° left" ? -Math.PI / 2 : Math.PI / 2);
        c.drawImage(src, -u / 2, -v / 2, u, v);
        break;
      }
      case "flip":
        if (o.axis === "Left to right") {
          c.translate(w, 0);
          c.scale(-1, 1);
        } else {
          c.translate(0, h);
          c.scale(1, -1);
        }
        full();
        break;
      case "level": {
        const t = (o.degrees * Math.PI) / 1800,
          K = Math.cos(t) + Math.abs(Math.sin(t)) * Math.max(w / h, h / w);
        c.translate(w / 2, h / 2);
        c.rotate(t);
        c.scale(K, K);
        c.drawImage(src, -w / 2, -h / 2, w, h);
        break;
      }
      case "skew":
        c.translate(w / 2, h / 2);
        c.transform(1, o.vertical / 200, o.horizontal / 200, 1, 0, 0);
        c.drawImage(src, -w / 2, -h / 2, w, h);
        break;
      case "round":
      case "oval":
        c.beginPath();
        if (id === "round") c.roundRect(0, 0, w, h, s);
        else c.ellipse(w / 2, h / 2, w * (0.5 - o.inset / 100), h * (0.5 - o.inset / 100), 0, 0, Math.PI * 2);
        c.clip();
        full();
        break;
      case "pad":
      case "instant":
      case "film":
      case "shadow": {
        fill();
        const u = (W * w) / A,
          v = (H * h) / B,
          y = id === "instant" ? (h - v) / 4 : (h - v) / 2;
        if (id === "shadow") {
          c.shadowColor = "#0009";
          c.shadowBlur = (m * (o.radius + 1)) / 1600;
          c.shadowOffsetY = m * 0.03;
        }
        c.drawImage(src, (w - u) / 2, y, u, v);
        if (id === "film") {
          c.fillStyle = "#eee";
          const n = clamp(Math.round((1.4 * w) / y), 2, 100);
          for (let i = 0; i < n; i++)
            for (const t of [0.25 * y, h - 0.75 * y])
              c.fillRect(((i + 0.2) * w) / n, t, (0.6 * w) / n, 0.5 * y);
        }
        break;
      }
      case "blur": {
        const img = gaussian(src, r);
        c.drawImage(img, 0, 0, w, h);
        img.width = 0;
        break;
      }
      case "motion":
      case "zoom": {
        c.globalCompositeOperation = "lighter";
        c.globalAlpha = 1 / 16;
        for (let i = 0; i < 16; i++) {
          const k = ((i - 7.5) * r) / 3,
            zoom = id === "zoom" ? 1 + i * 0.012 * z : 1;
          c.drawImage(
            src,
            id === "zoom" ? ((w * o.x) / 100) * (1 - zoom) : k * Math.cos(a),
            id === "zoom" ? ((h * o.y) / 100) * (1 - zoom) : k * Math.sin(a),
            w * zoom,
            h * zoom,
          );
        }
        c.globalAlpha = 1;
        c.globalCompositeOperation = "destination-over";
        full();
        break;
      }
      case "pixel":
      case "dots": {
        const step = Math.max(2, Math.round((m * (o.radius + 3)) / 1800));
        const small = scaled(src, w / step, h / step),
          u = small.width,
          v = small.height;
        if (id === "pixel") {
          c.imageSmoothingEnabled = false;
          c.drawImage(small, 0, 0, w, h);
        } else {
          const d = small.getContext("2d").getImageData(0, 0, u, v).data;
          c.fillStyle = "white";
          c.fillRect(0, 0, w, h);
          c.fillStyle = o.color;
          for (let j = 0; j < v; j++)
            for (let i = 0; i < u; i++) {
              const k = (j * u + i) * 4;
              c.beginPath();
              c.arc(
                ((i + 0.5) * w) / u,
                ((j + 0.5) * h) / v,
                step * 0.63 * (1 - (d[k] + d[k + 1] + d[k + 2]) / 765),
                0,
                Math.PI * 2,
              );
              c.fill();
            }
        }
        small.width = 0;
        break;
      }
      case "flare": {
        full();
        const x = (w * o.x) / 100,
          y = (h * o.y) / 100,
          gradient = c.createRadialGradient(x, y, 0, x, y, m * 0.55);
        gradient.addColorStop(0, "white");
        gradient.addColorStop(0.14, o.color);
        gradient.addColorStop(1, o.color + "00");
        c.globalCompositeOperation = "screen";
        c.globalAlpha = z;
        c.fillStyle = gradient;
        c.fillRect(0, 0, w, h);
        break;
      }
      case "mirror": {
        full();
        const horiz = o.axis === "Left" || o.axis === "Right";
        c.beginPath();
        c.rect(
          o.axis === "Left" ? w / 2 : 0,
          o.axis === "Top" ? h / 2 : 0,
          horiz ? w / 2 : w,
          horiz ? h : h / 2,
        );
        c.clip();
        c.translate(horiz ? w : 0, horiz ? 0 : h);
        c.scale(horiz ? -1 : 1, horiz ? 1 : -1);
        full();
        break;
      }
      case "bloom": {
        full();
        const g = gaussian(src, m * 0.016);
        c.globalCompositeOperation = "screen";
        c.globalAlpha = z;
        c.drawImage(g, 0, 0, w, h);
        g.width = 0;
        break;
      }
      case "border":
      case "double": {
        full();
        c.strokeStyle = o.color;
        c.lineWidth = id === "border" ? 2 * s : s * 0.35;
        c.strokeRect(0, 0, w, h);
        if (id === "double") {
          c.strokeStyle = o.accent;
          c.lineWidth = s * 0.08;
          c.strokeRect(s * 0.34, s * 0.34, w - 0.68 * s, h - 0.68 * s);
        }
        break;
      }
      case "reflect": {
        const u = (h * H) / B;
        c.drawImage(src, 0, 0, w, u);
        c.save();
        c.translate(0, 2 * u);
        c.scale(1, -1);
        c.drawImage(src, 0, 0, w, u);
        c.restore();
        const g = c.createLinearGradient(0, u, 0, h);
        g.addColorStop(0, "rgba(0,0,0," + (1 - z) + ")");
        g.addColorStop(1, "black");
        c.fillStyle = g;
        c.fillRect(0, u, w, h - u);
        break;
      }
      case "mat": {
        const zoom = Math.max(w / src.width, h / src.height),
          img = gaussian(src, r / zoom);
        c.drawImage(
          img,
          (w - img.width * zoom) / 2,
          (h - img.height * zoom) / 2,
          img.width * zoom,
          img.height * zoom,
        );
        img.width = 0;
        const k = 0.92 * Math.min(w / src.width, h / src.height);
        c.drawImage(src, (w - src.width * k) / 2, (h - src.height * k) / 2, src.width * k, src.height * k);
        break;
      }
      case "grid":
        for (let j = 0; j < o.count; j++)
          for (let i = 0; i < o.count; i++)
            c.drawImage(src, (i * w) / o.count, (j * h) / o.count, w / o.count, h / o.count);
        break;
      case "stamp":
      case "torn": {
        full();
        if (id === "stamp") {
          c.strokeStyle = o.color;
          c.lineWidth = s;
          c.strokeRect(0, 0, w, h);
        }
        c.globalCompositeOperation = "destination-out";
        c.fillStyle = "black";
        const step = id === "stamp" ? Math.max(3, s * 0.37) : Math.max(1, m / 240);
        for (let j = 0; j < 4; j++) {
          c.save();
          c.translate(j === 1 || j === 2 ? w : 0, j > 1 ? h : 0);
          c.rotate((j * Math.PI) / 2);
          for (let i = 0; i <= (j % 2 ? h : w); i += step) {
            if (id === "stamp") {
              c.beginPath();
              c.arc(i, 0, 0.34 * step, 0, Math.PI * 2);
              c.fill();
            } else
              c.fillRect(
                i,
                0,
                step + 1,
                s * (0.17 + 0.13 * Math.sin((i * 65) / m) + 0.1 * Math.cos((i * 1234) / m)),
              );
          }
          c.restore();
        }
        break;
      }
      default:
        if (group === "AI & auto" && !id.startsWith("auto")) ai(c, w, h, o, src);
        else {
          full();
          if (group === "Brushes") drawBrush(c, w, h, o, src);
          else if (group === "Text & graphics") drawGraphics(c, w, h, o);
          else pixel(out, o);
        }
    }
    return out;
  }
  return { make, fit, scaled, render };
})();
