"use strict";
function spinPlayer(photos, settings) {
  const img = document.querySelector("img"),
    btn = document.querySelector("button"),
    slider = document.querySelector("input"),
    caption = document.querySelector("output");
  const lang = settings.lang,
    play = ["Play", "播放", "Reproducir"][lang],
    pause = ["Pause", "暂停", "Pausar"][lang];
  const order = spinSequence(photos.length, 0, false, settings.bounce);
  let phase = 0,
    playing = settings.auto && !matchMedia("(prefers-reduced-motion: reduce)").matches,
    last = 0,
    drag;
  slider.max = photos.length - 1;
  document.body.style.background = settings.bg;
  const images = photos.map((src) => {
    const im = new Image();
    im.src = src;
    return im;
  });
  const set = (i) => {
    const id = ((i % images.length) + images.length) % images.length;
    if (img.dataset.index !== String(id)) {
      img.src = images[id].src;
      img.dataset.index = id;
      slider.value = id;
      caption.textContent = id + 1 + " / " + photos.length;
    }
    btn.textContent = playing ? pause : play;
  };
  const go = (i) => {
    playing = false;
    phase = (((i % photos.length) + photos.length) % photos.length) / order.length;
    set(i);
  };
  img.ondragstart = () => false;
  img.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    img.setPointerCapture(e.pointerId);
    drag = [e.clientX, +slider.value];
    go(+slider.value);
  };
  img.onpointermove = (e) => {
    if (drag && e.isPrimary)
      go(drag[1] + Math.round(((drag[0] - e.clientX) * photos.length) / img.clientWidth));
  };
  img.onlostpointercapture = img.onpointercancel = () => (drag = null);
  btn.onclick = () => {
    playing = !playing;
    last = performance.now();
    set(+slider.value);
  };
  slider.oninput = () => go(+slider.value);
  img.onkeydown = (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      go(+slider.value + (e.key === "ArrowRight" ? 1 : -1));
    }
  };
  function tick(t) {
    if (playing) {
      phase = (phase + Math.min(100, t - last) / (settings.seconds * 1000)) % 1;
      set(spinFrame(order, phase));
    }
    last = t;
    requestAnimationFrame(tick);
  }
  set(0);
  requestAnimationFrame(tick);
}
function spinHTML(photos, settings) {
  const script =
    [spinSequence, spinFrame, spinPlayer].map((fn) => fn.toString()).join("\n") +
    "\nspinPlayer(" +
    spinEncodeText(photos) +
    "," +
    spinEncodeText(settings) +
    ")";
  const html =
    '<!doctype html><!--MIT License  Copyright (c) 2026 PhotoZone Graphy  Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:  The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE. --><html lang="' +
    ["en", "zh", "es"][settings.lang] +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'"><title>360° Product Spin · PhotoZone</title><style>*{box-sizing:border-box}body{margin:0;display:flex;flex-direction:column;height:100dvh;font:14px system-ui}img{width:100%;min-height:0;flex:1;object-fit:contain;cursor:grab;touch-action:pan-y;user-select:none}div{display:flex;align-items:center;gap:12px;padding:9px 4%;background:white;color:#183040}input{min-width:0;flex:1;accent-color:#006e56}button{font:inherit;background:#006e56;color:white;padding:7px 18px;border-radius:5px;border:0;cursor:pointer}</style></head><body><img tabindex="0" alt="360°"><div><button>Play</button><input type="range" min="0" value="0" aria-label="Frame"><output></output></div><script>' +
    script +
    "<" +
    "/script></body></html>";
  return new Blob([html], { type: "text/html" });
}
