"use strict";
function cubeScreen(canvas) {
  const g = canvas.getContext("2d"),
    n = canvas.width,
    layer = document.createElement("canvas");
  layer.width = layer.height = n;
  const ctx = layer.getContext("2d"),
    frame = ctx.createImageData(n, n),
    engine = CubeGeometry();
  return function draw(textures, state, t = 0, alpha = false) {
    engine.raster(frame.data, n, textures, state, t);
    ctx.putImageData(frame, 0, 0);
    g.clearRect(0, 0, n, n);
    if (!alpha) {
      g.fillStyle = state.bg;
      g.fillRect(0, 0, n, n);
      if (state.shadow) {
        g.save();
        g.translate(n * 0.5, n * 0.91);
        g.scale(n * 0.37, n * 0.052);
        const blur = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        blur.addColorStop(0, "#05132345");
        blur.addColorStop(1, "#05132300");
        g.fillStyle = blur;
        g.fillRect(-1, -1, 2, 2);
        g.restore();
      }
    }
    g.drawImage(layer, 0, 0);
  };
}
function cubeOffline(config, photos) {
  const c = document.querySelector("canvas"),
    btn = document.querySelector("button"),
    draw = cubeScreen(c);
  Promise.all(
    photos.map(async (url) => {
      const im = new Image();
      im.src = url;
      await im.decode();
      const a = document.createElement("canvas");
      a.width = a.height = im.width;
      const g = a.getContext("2d");
      g.drawImage(im, 0, 0);
      return g.getImageData(0, 0, a.width, a.height);
    }),
  )
    .then((textures) => {
      let start = 0,
        phase = config.phase || 0,
        drag,
        playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      const toggle = () => (btn.textContent = playing ? "Pause" : "Play");
      function tick(t) {
        if (playing && t - start > 39) {
          phase = (phase + Math.min(100, t - start) / 1000 / config.seconds) % 1;
          start = t;
          draw(textures, config, phase);
        }
        requestAnimationFrame(tick);
      }
      btn.onclick = () => {
        playing = !playing;
        toggle();
      };
      c.onpointerdown = (e) => {
        if (!e.isPrimary) return;
        playing = false;
        toggle();
        drag = [e.clientX, e.clientY, config.yaw, config.pitch];
        c.setPointerCapture(e.pointerId);
      };
      c.onpointermove = (e) => {
        if (!drag || !e.isPrimary) return;
        config.yaw = drag[2] + ((e.clientX - drag[0]) * 180) / c.clientWidth;
        config.pitch = drag[3] + ((e.clientY - drag[1]) * 180) / c.clientWidth;
        draw(textures, config, phase);
      };
      c.onlostpointercapture = () => (drag = null);
      c.onkeydown = (e) => {
        if (!e.key.startsWith("Arrow")) return;
        e.preventDefault();
        playing = false;
        toggle();
        config.yaw += 5 * ((e.key === "ArrowRight") - (e.key === "ArrowLeft"));
        config.pitch += 5 * ((e.key === "ArrowDown") - (e.key === "ArrowUp"));
        draw(textures, config, phase);
      };
      document.body.style.background = config.bg;
      toggle();
      draw(textures, config, phase);
      requestAnimationFrame(tick);
    })
    .catch(() => (btn.textContent = "Unable to load cube"));
}
function cubeHTML(config, photos) {
  const script =
    [CubeGeometry, cubeScreen, cubeOffline].map((f) => f.toString()).join("\n") +
    "\ncubeOffline(" +
    JSON.stringify(config).replaceAll("<", "\\u003c") +
    "," +
    JSON.stringify(photos) +
    ")";
  const html =
    "<!doctype html><!--" +
    'MIT License\n\nCopyright (c) 2026 PhotoZone Graphy\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n' +
    '--><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'"><title>Photo Cube · PhotoZone Graphy</title><style>body{margin:0;display:grid;place-items:center;align-content:center;height:100dvh}canvas{width:min(100vw,90dvh);touch-action:none;cursor:grab}button{background:white;color:#132840;border:1px solid #b1bfc8;border-radius:5px;padding:9px 24px;cursor:pointer}</style></head><body><canvas width="720" height="720" tabindex="0" aria-label="Drag or use the arrow keys to rotate"></canvas><button>Play</button><script>' +
    script +
    "<" +
    "/script></body></html>";
  return new Blob([html], { type: "text/html" });
}
function cubeSheet(faces) {
  const c = document.createElement("canvas"),
    s = 768,
    m = 168,
    f = 0.15;
  c.width = s * 4 + 2 * m;
  c.height = s * 3 + 2 * m;
  const g = c.getContext("2d");
  g.fillStyle = "white";
  g.fillRect(0, 0, c.width, c.height);
  g.translate(m, m);
  g.scale(s, s);
  const cells = [
    [1, 1],
    [2, 1],
    [3, 1],
    [0, 1],
    [1, 0],
    [1, 2],
  ];
  for (const [i, [x, y]] of cells.entries()) g.drawImage(faces[i], x, y, 1, 1);
  // A strip around the sides and two caps. Each unjoined edge gets exactly one tab.
  const tabs = new Set(["4:0", "4:1", "4:3", "5:1", "5:2", "5:3", "2:1"]);
  const sides = [
    [0, 0, 1, 0],
    [1, 0, 0, 1],
    [1, 1, -1, 0],
    [0, 1, 0, -1],
  ];
  const segment = (a, b, dashed) => {
    g.setLineDash(dashed ? [0.019, 0.012] : []);
    for (const [ink, w] of [
      ["white", 0.005],
      ["#162334", 0.002],
    ]) {
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(...b);
      g.strokeStyle = ink;
      g.lineWidth = w;
      g.stroke();
    }
  };
  for (const [i, [x, y]] of cells.entries())
    for (const [k, [ox, oy, dx, dy]] of sides.entries()) {
      const adjacent = cells.findIndex(([a, b]) => a === x + dy && b === y - dx);
      if (adjacent >= 0 && adjacent < i) continue;
      const p = (a, b) => [x + ox + a * dx + b * dy, y + oy + a * dy - b * dx];
      const tab = tabs.has(i + ":" + k);
      segment(p(0, 0), p(1, 0), tab || adjacent >= 0);
      if (tab) {
        const a = p(f, f),
          b = p(1 - f, f);
        segment(p(0, 0), a);
        segment(a, b);
        segment(b, p(1, 0));
      }
    }
  return c;
}
