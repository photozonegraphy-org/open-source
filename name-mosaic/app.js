"use strict";
// The same renderer is serialized into the optional offline viewer.
// Its only image inputs are low-resolution row colors, never the source file.
function paintNames(canvas, d, z = 1, cx = 0.5, cy = 0.5) {
  const ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  const sx = (w * z) / d.width,
    sy = (h * z) / d.height,
    ox = w * (0.5 - z * cx),
    oy = h * (0.5 - z * cy);
  const stepX = d.dx * sx,
    stepY = d.dy * sy;
  const y0 = Math.max(0, Math.floor(-oy / stepY)),
    y1 = Math.min(d.rows, Math.ceil((h - oy) / stepY));
  const x0 = Math.max(0, Math.floor(-ox / stepX) - 1),
    x1 = Math.min(d.cols, Math.ceil((w - ox) / stepX) + 1);
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.direction = d.dir;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = "100px MosaicFace, sans-serif";
  ctx.scale(sx * d.scale, sy * d.scale);
  // Only paint visible words. Each row uses a color ramp along the
  // baseline, so a long name still carries fine horizontal detail.
  for (let row = y0; row < y1; row++) {
    const shift = d.stagger && row % 2 ? 1 : 0,
      py = oy + (row + 0.5) * stepY + sy * d.oy * d.scale;
    for (let x = x0; x < Math.min(x1, d.cols - shift); x++) {
      const px = ox + (x + 0.5 + shift * 0.5) * stepX + sx * d.ox * d.scale;
      ctx.fillText(d.text, px / (sx * d.scale), py / (sy * d.scale));
    }
  }
  ctx.restore();

  // Color the text mask in one pass. Nearest on Y keeps each row distinct.
  // Bilinear on X lets a single long name carry many different colors.
  const strips = (paintNames.strips ??= document.createElement("canvas"));
  if (paintNames.samples !== d.rgba) {
    const ramp = (paintNames.ramp ??= document.createElement("canvas"));
    ramp.width = d.nx;
    ramp.height = d.rows;
    const data = new Uint8ClampedArray(d.rgba.buffer, d.rgba.byteOffset, d.rgba.byteLength);
    ramp.getContext("2d").putImageData(new ImageData(data, d.nx, d.rows), 0, 0);
    paintNames.samples = d.rgba;
  }
  if (strips.width !== d.nx) strips.width = d.nx;
  if (strips.height !== h) strips.height = h;
  const sc = strips.getContext("2d");
  sc.imageSmoothingEnabled = false;
  sc.clearRect(0, 0, strips.width, h);
  sc.drawImage(paintNames.ramp, 0, oy, d.nx, h * z);
  ctx.save();
  ctx.globalCompositeOperation = "source-in";
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(strips, ox, 0, w * z, h);
  ctx.restore();
  if (h > 2400) strips.height = 1;
  if (!d.clear) {
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = d.paper;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}
function mosaicViewer(el, paint) {
  const $ = (k) => document.getElementById("nm-" + k);
  const box = el.parentElement,
    pointers = new Map();
  let d,
    z = 1,
    cx = 0.5,
    cy = 0.5,
    raf = 0,
    img = null,
    view = "art",
    split = 0.5;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function refresh() {
    if (!raf) raf = requestAnimationFrame(draw);
  }
  function draw() {
    raf = 0;
    if (!d) return;
    const k = Math.min((box.clientWidth - 12) / d.width, (box.clientHeight - 12) / d.height);
    const sw = Math.max(1, d.width * k),
      sh = Math.max(1, d.height * k);
    el.style.width = sw + "px";
    el.style.height = sh + "px";
    const r = Math.min(2.5, Math.max(devicePixelRatio, 1.7), 2400 / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * r)),
      h = Math.max(1, Math.round(sh * r));
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    const c = el.getContext("2d");
    if (view !== "original") paint(el, d, z, cx, cy);
    if (view !== "art" && img) {
      c.save();
      if (view === "split") {
        c.beginPath();
        c.rect(0, 0, w * split, h);
        c.clip();
      }
      c.clearRect(0, 0, w, h);
      c.drawImage(img, w * (0.5 - z * cx), h * (0.5 - z * cy), w * z, h * z);
      c.restore();
      if (view === "split") {
        c.fillStyle = "white";
        c.fillRect(w * split, 0, 2 * r, h);
      }
    }
    $("level").textContent = Number(z.toFixed(1)) + "×";
    $("plus").disabled = z >= 256;
    $("minus").disabled = z <= 1;
  }
  function update(x, y, zoom) {
    z = clamp(zoom, 1, 256);
    cx = clamp(x, 0.5 / z, 1 - 0.5 / z);
    cy = clamp(y, 0.5 / z, 1 - 0.5 / z);
    refresh();
  }
  function zoom(next, u = 0.5, v = 0.5) {
    next = clamp(next, 1, 256);
    update(cx + (u - 0.5) * (1 / z - 1 / next), cy + (v - 0.5) * (1 / z - 1 / next), next);
  }
  function fit() {
    update(0.5, 0.5, 1);
  }
  function inspect(u = 0.5, v = 0.5) {
    if (!d) return;
    const level = clamp((38 * d.height) / (d.inkHeight * d.scale * Math.max(1, el.clientHeight)), 2, 256);
    update(cx + (u - 0.5) / z, cy + (v - 0.5) / z, level);
  }
  function point(e) {
    const b = el.getBoundingClientRect();
    return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
  }
  $("fit").onclick = fit;
  $("read").onclick = () => {
    // Aim at a full cell so long names can be read across a narrow screen.
    if (!d) return;
    const row = clamp(Math.floor(cy * d.rows), 0, d.rows - 1);
    const shift = d.stagger && row % 2 ? 1 : 0;
    const col = clamp(Math.floor(cx * d.cols - shift / 2), 0, d.cols - shift - 1);
    const target = (38 * d.height) / (d.inkHeight * d.scale * Math.max(1, el.clientHeight));
    update((col + 0.5 + shift / 2) / d.cols, (row + 0.5) / d.rows, clamp(Math.min(target, d.cols), 1, 256));
  };
  $("plus").onclick = () => zoom(z * 1.6);
  $("minus").onclick = () => zoom(z / 1.6);
  el.onwheel = (e) => {
    e.preventDefault();
    zoom(z * Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -300, 300) * 0.0025), ...point(e));
  };
  el.ondblclick = (e) => {
    if (z > 1) fit();
    else inspect(...point(e));
  };
  el.onpointerdown = (e) => {
    if (e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, point(e));
  };
  function center() {
    const [a, b] = pointers.values();
    if (!b) return [...a, 0];
    return [
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      Math.hypot((a[0] - b[0]) * el.clientWidth, (a[1] - b[1]) * el.clientHeight),
    ];
  }
  el.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const [u, v, dist] = center();
    pointers.set(e.pointerId, point(e));
    const [x, y, newDist] = center();
    const next = dist > 2 ? clamp((z * newDist) / dist, 1, 256) : z;
    update(cx + (u - 0.5) / z - (x - 0.5) / next, cy + (v - 0.5) / z - (y - 0.5) / next, next);
  };
  el.onpointercancel = el.onpointerup = el.onlostpointercapture = (e) => pointers.delete(e.pointerId);
  el.onkeydown = (e) => {
    const move = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (move) update(cx + (move[0] * 0.14) / z, cy + (move[1] * 0.14) / z, z);
    else if (e.key === "+" || e.key === "=") zoom(z * 1.6);
    else if (e.key === "-") zoom(z / 1.6);
    else if (e.key === "0") fit();
    else return;
    e.preventDefault();
  };
  new ResizeObserver(refresh).observe(box);
  return {
    show(data, photo, reset) {
      d = data;
      img = photo;
      if (reset) fit();
      else refresh();
    },
    mode(v, s) {
      view = v;
      split = s;
      refresh();
    },
    fit,
  };
}

(() => {
  const R = NameMosaic,
    $ = (id) => document.getElementById("nm-" + id),
    root = new URL("../", document.currentScript.src),
    board = $("board"),
    viewer = mosaicViewer(board, paintNames);
  function make(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  const measure = make(1, 1).getContext("2d");
  const faces = {
    "Archivo Black": "archivo-black",
    Anton: "anton",
    "Alfa Slab One": "alfa-slab-one",
    "Abril Fatface": "abril-fatface",
    "Bebas Neue": "bebas-neue",
    Bungee: "bungee",
    "JetBrains Mono": "jetbrains-mono",
    "Rubik Mono One": "rubik-mono-one",
    "Baloo Da 2 · বাংলা": "baloo-da-2",
    "Amiri · العربية": "amiri",
  };
  for (const [label, key] of Object.entries(faces)) $("font").add(new Option(label, key));
  const presets = {
    "True color": {},
    Newsprint: {
      mode: "duo",
      low: "#101722",
      high: "#ffffff",
      paper: "#ffffff",
      floor: 6,
      contrast: 132,
      gamma: 83,
    },
    Noir: { mode: "duo", low: "#000000", high: "#ffffff", paper: "#05060a", contrast: 130 },
    Blueprint: { mode: "duo", low: "#0d2849", high: "#8df0ff", paper: "#031329" },
    Copper: { mode: "duo", low: "#5a1620", high: "#ffdc86", paper: "#130810" },
    Vivid: { sat: 160, contrast: 133, detail: 65 },
    Mint: { mode: "duo", low: "#072036", high: "#71ffd0", paper: "#071621" },
  };
  function colors() {
    return {
      mode: "color",
      paper: "#070c14",
      low: "#151c2a",
      high: "#fff9f1",
      sat: 114,
      contrast: 112,
      exposure: 1,
      gamma: 119,
      detail: 36,
      floor: 12,
    };
  }
  function defaults() {
    return {
      text: "PhotoZone",
      font: "archivo-black",
      rows: 134,
      leading: 10,
      gap: 20,
      stagger: true,
      upper: false,
      clear: false,
      ...colors(),
    };
  }
  let s = defaults(),
    art,
    image,
    name,
    history = [],
    future = [],
    last = "",
    when = 0,
    mode = "art",
    ticket = 0,
    version = 0,
    job,
    loading = false,
    frame,
    face,
    source;
  const downloads = ["save", "cloud", "svg", "html", "png", "webp"];
  function say(message, bad = false) {
    $("status").textContent = message;
    $("status").classList.toggle("nm-bad", bad);
  }
  function buttons() {
    for (const k of downloads) $(k).disabled = !art || !!job || loading;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
  }
  function sync() {
    for (const [k, v] of Object.entries(s)) {
      const el = $(k);
      if (el.type === "checkbox") el.checked = v;
      else if (el.value !== String(v)) el.value = v;
      if ($(k + "Val")) $(k + "Val").textContent = v + (k === "rows" ? "" : "%");
    }
    $("low").disabled = $("high").disabled = s.mode !== "duo";
    $("sat").disabled = s.mode === "duo";
    buttons();
  }
  function setView(next) {
    mode = next;
    for (const b of $("views").children) b.setAttribute("aria-pressed", String(next === b.dataset.view));
    $("compare").hidden = mode !== "split";
    viewer.mode(mode, +$("split").value / 100);
  }
  function update(change, key = "") {
    if (job) return;
    if (!key || last !== key || Date.now() - when > 500) {
      history.push({ ...s });
      if (history.length > 35) history.shift();
    }
    future = [];
    last = key;
    when = Date.now();
    change();
    if (mode === "original") setView("art");
    sync();
    schedule();
  }
  function undo(from, to) {
    if (!from.length || job) return;
    to.push(s);
    s = from.pop();
    last = "";
    sync();
    schedule();
  }
  $("undo").onclick = () => undo(history, future);
  $("redo").onclick = () => undo(future, history);
  $("reset").onclick = () => update(() => (s = { ...defaults(), text: s.text }));
  for (const k of Object.keys(s)) {
    const el = $(k);
    el.oninput = (e) => {
      if (e.isComposing) return;
      update(() => {
        s[k] = el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value;
      }, k);
    };
  }
  $("text").oncompositionend = () => $("text").dispatchEvent(new Event("input"));
  for (const [label, p] of Object.entries(presets)) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => update(() => Object.assign(s, colors(), p));
    $("presets").append(b);
  }
  for (const tab of ["type", "tone", "export"])
    $(tab + "Tab").onclick = () => {
      for (const t of ["type", "tone", "export"]) {
        $(t + "Pane").hidden = t !== tab;
        $(t + "Tab").setAttribute("aria-pressed", String(t === tab));
      }
      $("controls").scrollTop = 0;
    };
  for (const b of $("views").children) b.onclick = () => setView(b.dataset.view);
  $("read").addEventListener("click", () => setView("art"));
  $("split").oninput = () => viewer.mode(mode, +$("split").value / 100);
  const fonts = new Map();
  async function fontData(key) {
    if (!Object.values(faces).includes(key)) throw Error("Choose a typeface.");
    const suffix = key === "amiri" ? "arabic" : key === "baloo-da-2" ? "bengali" : "latin";
    const url = new URL("watermark/fonts/" + key, root);
    const r = await fetch(url.href + "-" + suffix + ".woff2");
    if (!r.ok) throw Error("Could not load the font. Try another typeface.");
    const bytes = await r.arrayBuffer(),
      font = new FontFace("MosaicFace", bytes);
    await font.load();
    return { key, bytes, font };
  }
  function schedule() {
    version++;
    art = null;
    buttons();
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => build(version));
  }
  function metrics() {
    if (!art) return;
    const [w, h] = R.dimensions(art.width, art.height, +$("res").value);
    const px = (art.inkHeight * art.scale * h) / art.height;
    $("size").textContent = w + " × " + h + " px";
    $("advice").textContent =
      "Letter height at this size is about " +
      px.toFixed(1) +
      " px. " +
      (px < 12
        ? "Choose SVG or the zoom viewer for clearer lettering, or reduce rows."
        : "Use the zoom viewer to share a close-up experience.");
  }
  $("res").onchange = metrics;
  async function build(id) {
    if (!image) return;
    try {
      const text = R.clean(s.upper ? s.text.toUpperCase() : s.text);
      if (!text) throw Error("Enter your name or a short phrase.");
      let key = s.font;
      if (/[\u0980-\u09ff]/u.test(text)) key = "baloo-da-2";
      else if (/[\u0600-\u06ff]/u.test(text)) key = "amiri";
      if (!fonts.has(key))
        fonts.set(
          key,
          fontData(key).catch((e) => {
            fonts.delete(key);
            throw e;
          }),
        );
      const loaded = await fonts.get(key);
      if (id !== version) return;
      if (face !== loaded) {
        if (face) document.fonts.delete(face.font);
        face = loaded;
        document.fonts.add(face.font);
      }
      const dir = /^[^a-zA-Z\u0980-\u09ff]*[\u0590-\u08ff]/u.test(text) ? "rtl" : "ltr";
      measure.textAlign = "center";
      measure.textBaseline = "alphabetic";
      measure.direction = dir;
      measure.font = "100px MosaicFace, sans-serif";
      const layout = R.layout(image.width / image.height, measure.measureText(text), s);
      const sample = scaled(source, layout.nx, layout.rows);
      const data = sample.getContext("2d").getImageData(0, 0, layout.nx, layout.rows).data;
      art = {
        ...layout,
        text,
        dir,
        paper: s.paper,
        clear: s.clear,
        rgba: R.tones(data, layout.nx, layout.rows, s),
      };
      board.hidden = false;
      viewer.show(art, source, false);
      $("state").textContent = art.count.toLocaleString("en-US") + " repetitions · " + art.rows + " rows";
      $("auto").textContent =
        key === s.font ? "" : "Script detected. Using " + (key === "amiri" ? "Amiri" : "Baloo Da 2") + ".";
      $("auto").hidden = key === s.font;
      metrics();
      buttons();
      say("Scroll or pinch to zoom. Drag to explore. Choose Read name to see the letters.");
    } catch (e) {
      if (id !== version) return;
      art = null;
      board.hidden = true;
      buttons();
      $("state").textContent = "Waiting for text";
      $("size").textContent = "";
      say(e.message, true);
    }
  }
  function check() {
    if (job?.stop) throw Error("Cancelled.");
  }
  $("cancel").onclick = () => {
    job.stop = true;

    $("task").textContent = "Cancelling…";
  };
  $("job").oncancel = (e) => {
    e.preventDefault();
    $("cancel").click();
  };
  async function run(action) {
    if (job || $("work").inert) return;
    job = {};

    ticket++;
    buttons();
    $("progress").removeAttribute("value");
    $("job").showModal();
    try {
      await action();
    } catch (e) {
      say(e.message || "Could not complete the operation.", true);
    } finally {
      $("job").close();
      job = null;
      buttons();
    }
  }
  function scaled(img, w, h) {
    const c = make(w, h),
      ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, w, h);
    return c;
  }
  async function decode(file) {
    if (file.size > 40 * 1048576) throw Error("Choose an image up to 40 MiB.");
    const sig = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    if (!/^(?:\xff\xd8\xff|\x89PNG\r\n\x1a\n|RIFF....WEBP)/s.test(sig))
      throw Error("Choose a JPEG, PNG or WebP image.");
    const img = await PZPhotoInput.decode(file);
    if (
      !img.width ||
      !img.height ||
      img.width * img.height > 24000000 ||
      Math.max(img.width, img.height) > 10000 ||
      Math.max(img.width, img.height) > 20 * Math.min(img.width, img.height)
    ) {
      img.close();
      throw Error("Use a photo up to 24 MP, 10,000 pixels per side and a 20:1 aspect ratio.");
    }
    return img;
  }
  async function openPhoto(file) {
    if (job) return;
    const id = ++ticket;
    loading = true;
    buttons();
    say("Opening photo…");
    let next;
    try {
      const demo = !file;
      if (demo) {
        const r = await fetch(new URL("focus-stacking/assets/butterfly.jpg", root));
        if (!r.ok) throw Error("Example unavailable. Open your own photo.");
        file = new File([await r.blob()], "Butterfly.jpg", { type: "image/jpeg" });
      }
      next = await decode(file);
      if (id !== ticket) return;
      const [w, h] = R.dimensions(next.width, next.height, Math.min(2048, Math.max(next.width, next.height)));
      const preview = scaled(next, w, h);
      image?.close();
      image = next;
      next = null;
      source = preview;
      name = file.name.replace(/\.[^.]*$/, "") || "photo";
      $("name").textContent = name + " · " + image.width + " × " + image.height;
      $("empty").hidden = true;
      setView("art");
      viewer.fit();
      schedule();
    } catch (e) {
      if (id === ticket) say(e.message, true);
    } finally {
      next?.close();
      if (id === ticket) {
        loading = false;
        buttons();
      }
    }
  }
  $("example").onclick = () => openPhoto();
  $("open").onclick = $("empty").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) openPhoto(f);
  };
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files.length && !e.target.matches?.("input,textarea,[contenteditable]")) {
      e.preventDefault();
      openPhoto(e.clipboardData.files[0]);
    }
  });
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      $("stage").classList.add("nm-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("nm-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("nm-drag");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      if (e.dataTransfer.files.length !== 1) return say("Drop one photo at a time.", true);
      openPhoto(e.dataTransfer.files[0]);
    }
  });

  function base64(data) {
    let raw = "";
    for (let i = 0; i < data.length; i += 16384) raw += String.fromCharCode(...data.subarray(i, i + 16384));
    return btoa(raw);
  }
  function offline(d, style, license) {
    const json = JSON.stringify({ ...d, rgba: base64(d.rgba) }).replaceAll("<", "\\u003c");
    return (
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Name mosaic · PhotoZone Graphy</title><style>' +
      style +
      'body{margin:0;background:#111923;color:white;font:14px system-ui;display:flex;flex-direction:column;height:100vh;height:100dvh}header,footer{padding:10px;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px}button{cursor:pointer;border:0;background:white;color:#142431;padding:10px;border-radius:5px}button:disabled{opacity:.55}main{display:grid;place-items:center;min-height:0;flex:1;overflow:hidden}canvas{touch-action:none;cursor:grab;max-width:100%}details{max-height:25vh;overflow:auto}pre{white-space:pre-wrap}</style><header><strong>PhotoZone · Name Mosaic</strong><button id="nm-fit">Fit</button><button id="nm-minus" aria-label="Zoom out">−</button><output id="nm-level"></output><button id="nm-plus" aria-label="Zoom in">+</button><button id="nm-read">Read name</button></header><main><canvas tabindex="0" aria-label="Name mosaic"></canvas></main><footer>Scroll or pinch to zoom. Drag or use arrows to pan.<details><summary>Font license</summary><pre>' +
      R.escapeXML(license) +
      "</pre></details></footer><script>" +
      paintNames.toString() +
      "\n" +
      mosaicViewer.toString() +
      "\nconst art=" +
      json +
      ';art.rgba=Uint8Array.from(atob(art.rgba),v=>v.charCodeAt(0));document.fonts.load("100px MosaicFace",art.text).then(()=>mosaicViewer(document.querySelector("canvas"),paintNames).show(art,null,true));</script></html>'
    );
  }
  async function save(kind) {
    if (!art || loading) return;
    const d = art,
      chosen = face,
      edge = +$("res").value;
    run(async () => {
      $("task").textContent = "Rendering all " + d.count.toLocaleString() + " repetitions…";
      await new Promise((r) => setTimeout(r, 0));
      check();
      const fmt = kind === "cloud" ? "png" : kind;
      const filename = name.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 80) + "-name-mosaic." + fmt;
      let blob;
      if (fmt === "svg" || fmt === "html") {
        const r = await fetch(new URL("watermark/fonts/" + chosen.key + ".txt", root));
        if (!r.ok) throw Error("Font license unavailable. Retry or choose PNG.");
        const license = await r.text();
        if (!license.includes("Copyright")) throw Error("Unable to include font license.");
        check();
        const style =
          "@font-face{font-family:MosaicFace;src:url(data:font/woff2;base64," +
          base64(new Uint8Array(chosen.bytes)) +
          ") format('woff2')}";
        blob =
          fmt === "svg"
            ? new Blob([R.svg(d, style, license, edge)], { type: "image/svg+xml;charset=utf-8" })
            : new Blob([offline(d, style, license)], { type: "text/html;charset=utf-8" });
      } else {
        const out = make(...R.dimensions(d.width, d.height, edge));
        try {
          paintNames(out, d);
          check();
          blob = await new Promise((r) => out.toBlob(r, "image/" + fmt, 0.98));
        } finally {
          out.width = 0;
        }
        if (!blob?.size || blob.type !== "image/" + fmt)
          throw Error("Encoding failed. Try a smaller size or PNG.");
      }
      check();
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download the PNG instead.");
        $("job").close();
        await window.PZCCloudSave.save([{ blob, name: filename }], { folder: "Tools/Name Mosaics" });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      say(filename + " · " + Math.ceil(blob.size / 1024).toLocaleString() + " KiB");
    });
  }
  for (const k of downloads) $(k).onclick = () => save(k === "save" ? "svg" : k);
  board.hidden = true;
  board.hidden = true;
  sync();
  setView("art");
  openPhoto();
})();
