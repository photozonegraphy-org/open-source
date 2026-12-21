"use strict";
const Compare = (() => {
  const identity = () => ({ scale: 1, x: 0, y: 0, angle: 0, fit: "Cover" });
  function dimensions(ratio, sources, limit, even = false) {
    const shape =
      ratio === "Before"
        ? sources[0].width / sources[0].height
        : ratio === "After"
          ? sources[1].width / sources[1].height
          : ratio.split(":").reduce((x, y) => +x / +y);
    if (!(shape > 0 && Number.isFinite(shape) && limit > 0 && limit <= 12000))
      throw Error("Invalid frame size.");
    const step = even ? 2 : 1,
      round = (x) => Math.max(step, Math.round(x / step) * step);
    return shape >= 1 ? [round(limit), round(limit / shape)] : [round(limit * shape), round(limit)];
  }
  function project(p, o, w, h) {
    const x = p.x - w / 2,
      y = p.y - h / 2,
      t = (o.angle * Math.PI) / 180;
    return {
      x: w * (0.5 + o.x) + o.scale * (x * Math.cos(t) - y * Math.sin(t)),
      y: h * (0.5 + o.y) + o.scale * (x * Math.sin(t) + y * Math.cos(t)),
    };
  }
  // Solve the similarity transform from two corresponding points in frame pixels.
  function align(target, source, o, w, h) {
    const dx = source[1].x - source[0].x,
      dy = source[1].y - source[0].y;
    const u = target[1].x - target[0].x,
      v = target[1].y - target[0].y;
    const a = Math.hypot(dx, dy),
      b = Math.hypot(u, v);
    if (Math.min(a, b) < 0.025 * Math.min(w, h))
      throw Error("Choose two points farther apart on each image.");
    const factor = b / a,
      t = Math.atan2(v, u) - Math.atan2(dy, dx);
    const offset = project(
      { x: w * (0.5 + o.x), y: h * (0.5 + o.y) },
      { x: 0, y: 0, scale: factor, angle: (t * 180) / Math.PI },
      w,
      h,
    );
    const first = project(source[0], { x: 0, y: 0, scale: factor, angle: (t * 180) / Math.PI }, w, h);
    const next = {
      fit: o.fit,
      scale: o.scale * factor,
      angle: ((o.angle + (t * 180) / Math.PI + 900) % 360) - 180,
      x: (target[0].x + offset.x - first.x) / w - 0.5,
      y: (target[0].y + offset.y - first.y) / h - 0.5,
    };
    if (next.scale < 0.1 || next.scale > 8 || Math.max(Math.abs(next.x), Math.abs(next.y)) > 2)
      throw Error("The match needs too much scaling or offset. Check the point order.");
    return next;
  }
  function frame(c, photo, o, color) {
    const w = c.width,
      h = c.height,
      g = c.getContext("2d");
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    const z = (o.fit === "Cover" ? Math.max : Math.min)(w / photo.width, h / photo.height) * o.scale;
    g.save();
    g.translate(w * (0.5 + o.x), h * (0.5 + o.y));
    g.rotate((o.angle * Math.PI) / 180);
    g.imageSmoothingQuality = "high";
    g.drawImage(photo, (-photo.width * z) / 2, (-photo.height * z) / 2, photo.width * z, photo.height * z);
    g.restore();
  }
  function phase(t, s) {
    const triangle = 1 - Math.abs(2 * (t % 1) - 1),
      u = Math.max(0, Math.min(1, (triangle - s.hold) / (1 - 2 * s.hold)));
    return s.ease === "Linear" ? u : 0.5 - 0.5 * Math.cos(Math.PI * u);
  }
  function draw(out, images, s, pos) {
    const c = out.getContext("2d"),
      w = out.width,
      h = out.height,
      a = images[0],
      b = images[1];
    const horizontal = s.axis === "Horizontal",
      m = Math.min(w, h),
      size = (m * s.size) / 100;
    const x = horizontal ? w / 2 : w * pos,
      y = horizontal ? h * pos : h / 2;
    c.save();
    c.drawImage(b, 0, 0, w, h);
    if (s.mode === "Dissolve") {
      c.globalAlpha = pos;
      c.drawImage(a, 0, 0, w, h);
      c.globalAlpha = 1;
    } else {
      c.save();
      c.beginPath();
      if (s.mode === "Spotlight") c.arc(w / 2, h / 2, (pos * Math.hypot(w, h)) / 2, 0, Math.PI * 2);
      else c.rect(0, 0, horizontal ? w : x, horizontal ? y : h);
      c.clip();
      c.drawImage(a, 0, 0, w, h);
      c.restore();
      if (s.line && pos > 0 && pos < 1) {
        c.strokeStyle = s.color;
        c.lineWidth = Math.max(1, (s.line * m) / 600);
        c.beginPath();
        if (s.mode === "Spotlight") c.arc(w / 2, h / 2, (pos * Math.hypot(w, h)) / 2, 0, Math.PI * 2);
        else if (horizontal) {
          c.moveTo(0, y);
          c.lineTo(w, y);
        } else {
          c.moveTo(x, 0);
          c.lineTo(x, h);
        }
        c.stroke();
        if (s.handle && s.mode === "Wipe") {
          c.save();
          c.translate(x, y);
          if (horizontal) c.rotate(Math.PI / 2);
          const r = m * 0.034;
          c.beginPath();
          c.arc(0, 0, r, 0, Math.PI * 2);
          c.fillStyle = "#122431df";
          c.fill();
          c.lineWidth = m * 0.002;
          c.stroke();
          c.lineWidth = m * 0.003;
          for (const sign of [-1, 1]) {
            c.beginPath();
            c.moveTo(sign * 0.2 * r, -0.35 * r);
            c.lineTo(sign * 0.58 * r, 0);
            c.lineTo(sign * 0.2 * r, 0.35 * r);
            c.stroke();
          }
          c.restore();
        }
      }
    }
    function caption(label, side, bottom, credit = false) {
      if (!label) return;
      const em = credit ? size * 0.8 : size,
        margin = m * 0.03;
      c.font = "600 " + em + "px Arial,sans-serif";
      const width = Math.min(w * (credit ? 0.46 : 0.4), c.measureText(label).width + em * 1.35);
      const height = 1.85 * em,
        px = credit || side ? w - margin - width : margin,
        py = bottom ? h - height - margin : margin;
      if (
        !credit &&
        s.mode === "Wipe" &&
        (horizontal ? h : w) * (label === s.before && !side && !bottom ? pos : 1 - pos) <
          (horizontal ? height : width) + margin
      )
        return;
      c.fillStyle = "#0f1a26d9";
      c.beginPath();
      c.roundRect(px, py, width, height, em * 0.28);
      c.fill();
      c.fillStyle = "#fff";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(label, px + width / 2, py + height * 0.52, Math.max(1, width - em * 0.7));
    }
    if (s.labels) {
      if (pos > 0.02) caption(s.before, false, false);
      if (pos < 0.98) caption(s.after, !(horizontal && s.mode === "Wipe"), horizontal && s.mode === "Wipe");
    }
    caption(s.credit, false, true, true);
    c.restore();
  }
  function viewer(s, urls, w, h) {
    const out = document.querySelector("canvas"),
      range = document.querySelector("input"),
      play = document.querySelector("button");
    out.width = w;
    out.height = h;
    const photos = urls.map((url) => {
      const im = new Image();
      im.src = url;
      return im;
    });
    let frameId = 0;
    function stop() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      play.textContent = "Play";
    }
    function render(pos) {
      range.value = Math.round(pos * 1000);
      draw(out, photos, s, pos);
    }
    function set(e) {
      stop();
      const r = out.getBoundingClientRect(),
        p = s.axis === "Horizontal" ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
      render(Math.min(1, Math.max(0, p)));
    }
    Promise.all(photos.map((im) => im.decode()))
      .then(() => {
        render(s.pos);
        range.disabled = play.disabled = false;
        range.oninput = () => {
          stop();
          render(+range.value / 1000);
        };
        out.onpointerdown = (e) => {
          out.setPointerCapture(e.pointerId);
          set(e);
        };
        out.onpointermove = (e) => {
          if (out.hasPointerCapture(e.pointerId)) set(e);
        };
        play.onclick = () => {
          if (frameId) {
            stop();
            return;
          }
          play.textContent = "Pause";
          const start = performance.now();
          function step(now) {
            render(phase((now - start) / 1000 / s.seconds, s));
            frameId = requestAnimationFrame(step);
          }
          frameId = requestAnimationFrame(step);
        };
      })
      .catch(() => (play.textContent = "Image unavailable"));
  }
  function html(s, urls, w, h) {
    const data = JSON.stringify([s, urls, w, h]).replaceAll("<", "\\u003c");
    return (
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Before and after</title><style>body{margin:0;background:#121c25;color:white;display:grid;place-content:center;height:100dvh;font:15px system-ui}canvas{display:block;max-width:100vw;max-height:calc(100dvh - 74px);width:auto;height:auto;touch-action:none;cursor:crosshair;margin:auto}div{display:flex;gap:12px;padding:12px;align-items:center}input{min-width:0;flex:1;accent-color:#83dfca}button{font:inherit;color:white;border:1px solid #77909e;background:#142a35;padding:8px 16px;border-radius:5px}</style><canvas aria-label="Photo comparison"></canvas><div><button disabled>Play</button><input disabled type="range" min="0" max="1000" aria-label="Comparison position"></div><script>' +
      draw.toString() +
      "\n" +
      phase.toString() +
      "\n(" +
      viewer.toString() +
      ")(..." +
      data +
      ")<\/script></html>"
    );
  }
  return { identity, dimensions, align, project, phase, frame, draw, html };
})();
if (typeof module !== "undefined") module.exports = Compare;
