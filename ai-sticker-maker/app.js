"use strict";
(() => {
  const R = StickerEngine,
    $ = (id) => document.getElementById("sk-" + id),
    root = new URL("../", document.currentScript.src),
    canvas = $("board"),
    g = canvas.getContext("2d");
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const pressed = (el, v) => el.setAttribute("aria-pressed", String(v));
  let image,
    source,
    name,
    grid,
    mask,
    maskLabel,
    settings,
    alpha,
    hasAlpha,
    cache,
    raf,
    job,
    ticket = 0,
    drag,
    mode = "",
    view = "edit",
    history = [],
    future = [],
    last = "",
    when = 0;
  function say(s, bad = false) {
    $("status").textContent = s;
    $("status").classList.toggle("sk-bad", bad);
  }
  function snapshot() {
    return { mask, maskLabel, settings: { ...settings } };
  }
  function record(key) {
    if (!key || last !== key || Date.now() - when > 450) {
      history.push(snapshot());
      if (history.length > 20) history.shift();
    }
    future = [];
    last = key;
    when = Date.now();
  }
  function undo(a, b) {
    if (!a.length || job || $("work").inert) return;
    b.push(snapshot());
    ({ mask, maskLabel, settings } = a.pop());
    last = mode = "";
    drag = null;
    view = "edit";
    sync();
  }
  function change(fn, key) {
    if (!image || job || $("work").inert) return;
    record(key);
    fn();
    if (!mode && !["edit", "split"].includes(view)) view = "edit";
    sync();
  }
  function choose(tab) {
    for (const k of ["cut", "frame", "sheet", "export"]) {
      $(k + "Pane").hidden = k !== tab;
      pressed($(k + "Tab"), k === tab);
    }
    if (tab === "sheet" && tray.length) setView("sheet");
    else if (view === "sheet" || (tab !== "cut" && (mode || view === "mask"))) setView("edit");
    $("controls").scrollTop = 0;
  }
  function setView(v) {
    view = v;
    mode = "";
    drag = null;
    sync();
  }
  function queue() {
    if (!raf) raf = requestAnimationFrame(draw);
  }
  const isolated = () => hasAlpha || !!mask;
  function prepare() {
    const key = [settings.edge, settings.invert, settings.contrast].join(",");
    if (cache && mask === cache.mask && cache.key === key) return cache;
    const [w, h] = grid,
      c = make(w, h),
      ct = c.getContext("2d"),
      px = ct.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const a = mask ? R.opacity(mask[i], settings) : 1;
      px.data[i * 4 + 3] = Math.round(a * 255);
    }
    ct.putImageData(px, 0, 0);
    for (let i = 0; i < w * h; i++) {
      const a = Math.round((px.data[i * 4 + 3] * alpha[i]) / 255);
      px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = a;
      px.data[i * 4 + 3] = a;
    }
    const b = R.bounds(px.data, w, h);
    for (let i = 3; i < px.data.length; i += 4) px.data[i] = 255;
    const grayscale = make(w, h);
    grayscale.getContext("2d").putImageData(px, 0, 0);
    return (cache = { mask, key, b, grayscale, matte: c });
  }
  function shape() {
    const data = prepare();
    if (!data.b) return null;
    if (!data.c || data.fill !== settings.fill) {
      const px = data.grayscale.getContext("2d").getImageData(0, 0, ...grid).data;
      const a = new Uint8Array(px.length / 4);
      for (let i = 0; i < a.length; i++) a[i] = px[i * 4];
      data.c = R.contour(a, ...grid, data.b, settings.fill);
      data.fill = settings.fill;
      data.paper = null;
    }
    return data.c;
  }
  function paper(c) {
    const s = settings,
      key = [s.rim, s.line, s.ink, s.color, s.gradient, s.second].join(":");
    if (cache.paper && cache.paperKey === key) return cache.paper;
    const tile = make(c.width, c.height),
      ctx = tile.getContext("2d");
    const pixels = ctx.createImageData(c.width, c.height),
      rgba = pixels.data;
    const rgb = (str) => [1, 3, 5].map((i) => parseInt(str.slice(i, i + 2), 16));
    const first = rgb(s.color),
      last = rgb(s.gradient ? s.second : s.color),
      outer = rgb(s.ink);
    const r = c.unit * s.rim,
      q = c.unit * (s.rim + s.line);
    for (let y = 0; y < c.height; y++) {
      const t = R.clamp((y - c.margin + q) / (c.ch + 2 * q)),
        color = first.map((v, i) => v + (last[i] - v) * t);
      for (let i = y * c.width; i < (y + 1) * c.width; i++) {
        const d = c.field[i];
        if (d > q + 0.5) continue;
        const mix = !s.line ? 1 : !s.rim ? 0 : R.clamp(r + 0.5 - d);
        const j = i * 4;
        for (let p = 0; p < 3; p++) rgba[j + p] = outer[p] + mix * (color[p] - outer[p]);
        rgba[j + 3] = 255 * R.clamp(q + 0.5 - d);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    cache.paper = tile;
    cache.paperKey = key;
    return tile;
  }
  function sticker(edge, part = "sticker", full = false) {
    const s = settings,
      c = shape();
    if (!c || !isolated()) throw Error("Select a subject first.");
    const { w, h, k, left, top } = R.layout(c, s, edge, $("square").checked);
    const piece = make(w, h),
      ctx = piece.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    if (part !== "outline") {
      const box = [left - c.x * k, top - c.y * k, grid[0] * k, grid[1] * k];
      ctx.save();
      if (s.saturation !== 100 || s.brightness !== 100 || s.contrastPhoto !== 100)
        ctx.filter =
          "saturate(" +
          s.saturation +
          "%) brightness(" +
          s.brightness +
          "%) contrast(" +
          s.contrastPhoto +
          "%)";
      ctx.drawImage(full ? image : source, ...box);
      ctx.restore();
      if (mask) {
        ctx.globalCompositeOperation = "destination-in";
        ctx.drawImage(cache.matte, ...box);
        ctx.globalCompositeOperation = "source-over";
      }
    }
    if (part !== "cutout" && (s.rim || s.line)) {
      ctx.globalCompositeOperation = "destination-over";
      ctx.drawImage(paper(c), left - c.margin * k, top - c.margin * k, c.width * k, c.height * k);
      ctx.globalCompositeOperation = "source-over";
    }
    if (!s.shadow || part !== "sticker") return piece;
    const out = make(w, h),
      d = out.getContext("2d");
    d.shadowColor = "rgba(14,25,38," + s.shadow / 100 + ")";
    d.shadowOffsetY = k * c.unit * 1.8;
    d.shadowBlur = k * c.unit * 2.3;
    d.drawImage(piece, 0, 0);
    piece.width = 0;
    return out;
  }
  function display(c) {
    if (canvas.width !== c.width || canvas.height !== c.height) {
      canvas.width = c.width;
      canvas.height = c.height;
    }
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(c, 0, 0);
  }
  function draw() {
    raf = 0;
    if (!image) return;
    if (view === "sheet") {
      display(sheetCanvas(900));
      return;
    }
    if (view === "mask") {
      display(source);
      g.globalAlpha = 0.65;
      g.drawImage(prepare().grayscale, 0, 0, canvas.width, canvas.height);
      g.globalAlpha = 1;
      return;
    }
    if (view === "original" || !isolated() || !prepare().b) {
      display(source);
      return;
    }
    const edge = Math.min(960, +$("res").value);
    const piece = sticker(edge, view === "outline" ? "outline" : "sticker");
    display(piece);
    piece.width = 0;
    if (view === "split") {
      const cut = sticker(edge, "cutout"),
        x = (canvas.width * +$("split").value) / 100;
      g.save();
      g.beginPath();
      g.rect(0, 0, x, canvas.height);
      g.clip();
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.drawImage(cut, 0, 0);
      g.restore();
      g.fillStyle = "#1d847c";
      g.fillRect(x, 0, 2, canvas.height);
      cut.width = 0;
    }
  }
  const tray = [];
  function plan() {
    return R.sheet(
      $("paper").value,
      $("landscape").checked,
      +$("side").value,
      +$("margin").value,
      +$("gap").value,
      tray,
      $("repeat").checked,
    );
  }
  function sheetCanvas(edge) {
    const p = plan(),
      k = edge / Math.max(p.w, p.h),
      c = make(Math.round(k * p.w), Math.round(k * p.h)),
      ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(k, k);
    ctx.imageSmoothingQuality = "high";
    ctx.lineWidth = 0.15;
    ctx.strokeStyle = "#adbac0";
    for (const t of p.slots) {
      ctx.drawImage(tray[t.id], t.x, t.y, t.width, t.height);
      if ($("guideLines").checked) ctx.strokeRect(t.boxX, t.boxY, t.side, t.side);
    }
    return c;
  }
  function updateSheet() {
    const p = plan(),
      n = tray.length;
    const invalid = !n || p.capacity < n;
    $("print").disabled = $("sheetPng").disabled = invalid;
    $("tray").replaceChildren();
    tray.forEach((item, i) => {
      const button = document.createElement("button");
      button.title = "Remove " + item.label;
      button.setAttribute("aria-label", button.title);
      const thumb = scaled(
        item,
        Math.max(1, Math.round((70 * item.width) / Math.max(item.width, item.height))),
        Math.max(1, Math.round((70 * item.height) / Math.max(item.width, item.height))),
      );
      button.append(thumb, "×");
      button.onclick = () => {
        tray.splice(i, 1);
        item.width = 0;
        updateSheet();
        setView(tray.length ? "sheet" : "edit");
      };
      $("tray").append(button);
    });
    $("plan").textContent = !n
      ? "Add a sticker, then open another photo to mix designs."
      : invalid
        ? "Only " + p.capacity + " fit. Reduce size or margins to fit all " + n + " stickers."
        : p.cols + " × " + p.rows + " grid · " + p.slots.length + " stickers · " + p.w + " × " + p.h + " mm";
    for (const k of ["gap", "side", "margin"]) $(k + "Val").textContent = $(k).value + " mm";
    $("sheetCount").textContent = "Sheet (" + n + ")";
    $("clear").disabled = !n;
  }
  function updateBoard() {
    $("board").dataset.surface = view === "sheet" ? "light" : $("surface").value;
  }
  for (const k of ["gap", "side", "margin", "repeat", "guideLines", "landscape", "paper"])
    $(k).oninput = () => {
      updateSheet();
      setView("sheet");
    };
  $("surface").onchange = updateBoard;
  $("add").onclick = () => {
    if (tray.length >= 12) return say("Remove a sticker to make room.", true);
    const item = sticker(1200, "sticker", true);
    item.label = name + " " + (tray.length + 1);
    tray.push(item);
    updateSheet();
    choose("sheet");
    setView("sheet");
    say("Sheet copy added. You can edit a new photo without changing this copy.");
  };
  $("clear").onclick = () => {
    if (!confirm("Remove all stickers from this sheet?")) return;
    for (const c of tray) c.width = 0;
    tray.length = 0;
    updateSheet();
    setView("edit");
  };

  async function pdfBlob() {
    if (!window.PDFLib) throw Error("PDF support unavailable. Try the sheet PNG.");
    const p = plan(),
      pt = 72 / 25.4;
    const doc = await PDFLib.PDFDocument.create(),
      page = doc.addPage([p.w * pt, p.h * pt]),
      assets = [];
    for (const item of tray) {
      check();
      const blob = await new Promise((r) => item.toBlob(r, "image/png"));
      if (!blob) throw Error("Could not encode the sticker.");
      assets.push(await doc.embedPng(await blob.arrayBuffer()));
    }
    for (const t of p.slots) {
      check();
      page.drawImage(assets[t.id], {
        x: t.x * pt,
        y: (p.h - t.y - t.height) * pt,
        width: t.width * pt,
        height: t.height * pt,
      });
      if ($("guideLines").checked)
        page.drawRectangle({
          x: t.boxX * pt,
          y: (p.h - t.boxY - t.side) * pt,
          width: t.side * pt,
          height: t.side * pt,
          borderWidth: 0.15 * pt,
          borderColor: PDFLib.rgb(0.68, 0.73, 0.75),
        });
    }
    return new Blob([await doc.save()], { type: "application/pdf" });
  }

  const ranges = {
    rim: 1,
    line: 1,
    edge: 1,
    contrast: 1,
    brightness: 1,
    saturation: 1,
    contrastPhoto: 1,
    shadow: 1,
    pad: 1,
  };
  function sync() {
    if (!image) return;
    if (view === "outline" && !settings.rim && !settings.line) view = "edit";
    const ok = isolated(),
      visible = !!prepare().b,
      ready = ok && visible;
    for (const k of Object.keys(settings)) {
      const el = $(k);
      if (el.type === "checkbox") el.checked = settings[k];
      else el.value = settings[k];
      if (k in ranges) $(k + "Val").textContent = settings[k] + "%";
    }
    for (const k of ["brightness", "saturation", "contrastPhoto"]) $(k).disabled = !("filter" in g);
    $("second").disabled = !settings.gradient;
    $("ink").disabled = !settings.line;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("state").textContent =
      view === "sheet"
        ? "Print sheet"
        : (maskLabel || (hasAlpha ? "Original transparency" : "Original · isolate a subject")) +
          (visible ? "" : " · mask empty");
    const shapeData = ready && !mode ? shape() : null;
    const size = shapeData ? R.layout(shapeData, settings, +$("res").value, $("square").checked) : null;
    const p = plan();
    $("size").textContent =
      view === "sheet" ? p.w + " × " + p.h + " mm" : size ? size.w + " × " + size.h + " px" : "";
    $("compare").hidden = view !== "split";
    $("notice").hidden = ready || view === "sheet";
    $("notice").textContent = ok
      ? "Selection empty. Paint a subject or undo."
      : "Isolate your subject to make a sticker.";
    for (const b of $("views").children) {
      pressed(b, b.dataset.view === view);
      b.disabled =
        b.dataset.view === "sheet"
          ? !tray.length
          : (!ready && ["split", "outline"].includes(b.dataset.view)) ||
            (b.dataset.view === "outline" && !settings.line && !settings.rim);
    }
    for (const id of ["save", "cloud", "cutout", "saveMask", "add", "outlineOnly"]) $(id).disabled = !ready;
    $("largest").disabled = !ready;
    $("add").disabled = !ready || tray.length >= 12;
    $("outlineOnly").disabled = !ready || (!settings.line && !settings.rim);
    for (const b of $("presets").children) b.disabled = !ready;
    for (const id of ["invert", "edge", "contrast", "clearMask", "clean", "soft"]) $(id).disabled = !mask;
    $("finish").disabled = !mode;
    for (const k of ["paint", "erase"]) pressed($(k), mode === k);
    $("save").textContent = "Sticker " + $("format").value.toUpperCase();
    $("qualityLabel").hidden = $("format").value === "png";
    canvas.style.cursor = mode ? "crosshair" : view === "split" ? "ew-resize" : "default";
    updateBoard();
    queue();
  }

  for (const k of Object.keys(R.initial())) {
    const el = $(k);
    el.oninput = () =>
      change(() => {
        settings[k] = el.type === "checkbox" ? el.checked : k in ranges ? +el.value : el.value;
      }, k);
  }
  function look(n) {
    mode = "";
    view = "edit";
    change(() => {
      const { invert, edge, contrast } = settings;
      settings = { ...R.initial(n), invert, edge, contrast };
    });
  }
  for (const n of Object.keys(R.looks)) {
    const b = document.createElement("button");
    b.textContent = n;
    b.onclick = () => look(n);
    $("presets").append(b);
  }
  for (const k of ["cut", "frame", "sheet", "export"]) $(k + "Tab").onclick = () => choose(k);
  for (const b of $("views").children)
    b.onclick = () => {
      if (b.dataset.view === "sheet") choose("sheet");
      setView(b.dataset.view);
    };
  $("square").onchange = () => sync();
  $("reset").onclick = () => {
    mode = "";
    view = "edit";
    change(() => {
      const { invert, edge, contrast } = settings;
      settings = { ...R.initial(), invert, edge, contrast };
    });
  };
  $("undo").onclick = () => undo(history, future);
  $("redo").onclick = () => undo(future, history);
  $("res").onchange = $("format").onchange = sync;
  $("split").oninput = queue;
  $("quality").oninput = () => ($("qualityVal").textContent = $("quality").value + "%");
  $("brush").oninput = () => ($("brushVal").textContent = $("brush").value + "%");
  $("clearMask").onclick = () => {
    mode = "";
    view = "edit";
    change(() => {
      mask = null;
      maskLabel = "";
      resetEdge();
    });
  };
  $("clean").onclick = () =>
    change(() => {
      settings.edge = -6;
      settings.contrast = 5;
    });
  $("soft").onclick = () =>
    change(() => {
      settings.edge = 0;
      settings.contrast = 0;
    });
  function resetEdge() {
    settings.invert = false;
    settings.contrast = settings.edge = 0;
    cache = null;
  }
  function setMask(m, label) {
    record();
    mask = m;
    maskLabel = label;
    resetEdge();
    if (label === "U²-NetP") settings.contrast = 2;
    setView("edit");
    choose("frame");
    say("Subject isolated. Use Cutout to paint or erase any missed areas.");
  }
  $("largest").onclick = () => {
    const data = prepare(),
      pixels = data.grayscale.getContext("2d").getImageData(0, 0, ...grid).data;
    const a = Uint8Array.from(alpha, (_, i) => pixels[i * 4]);
    const keep = R.largest(a, ...grid);
    const refined = Float32Array.from(keep, (v, i) => (v ? (mask ? R.opacity(mask[i], settings) : 1) : 0));
    setMask(refined, "Largest area");
    say("Kept the largest connected area. Undo restores the previous selection.");
  };
  $("notice").onclick = () => {
    choose("cut");
    setView("edit");
  };
  $("finish").onclick = () => setView("edit");
  for (const k of ["paint", "erase"])
    $(k).onclick = () => {
      mode = k;
      view = "mask";
      sync();
    };
  // Original transparent camera illustration, generated locally for the demo.
  function exampleCamera() {
    const c = make(1800, 1200),
      ctx = c.getContext("2d");
    ctx.scale(2, 2);
    function grad(a, b, colors, x = false) {
      const v = x ? ctx.createLinearGradient(a, 0, b, 0) : ctx.createLinearGradient(0, a, 0, b);
      colors.forEach((color, i) => v.addColorStop(i / (colors.length - 1), color));
      return v;
    }
    const box = (x, y, w, h, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
    };
    const circle = (x, y, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    const metal = grad(100, 180, ["#fafafa", "#7b8a95", "#eef4fa", "#919fa7", "#535d68"]);
    const body = grad(136, 493, ["#455568", "#182733", "#19232a", "#10161c"]);
    box(155, 98, 104, 48, 9, body);
    box(163, 91, 88, 10, 4, "#c8d2da");
    box(270, 99, 43, 36, 8, "#26323c");
    box(276, 93, 31, 10, 4, "#bd562f");
    for (let x = 159; x < 258; x += 5) box(x, 105, 2, 20, 0, "#73818b");
    box(363, 65, 171, 40, 6, "#303c49");
    box(375, 60, 148, 6, 3, "#cdd8dc");
    box(131, 126, 638, 378, 32, body);
    box(131, 126, 638, 83, 21, grad(131, 769, ["#6d7d8b", "#eaf0f3", "#94a4af", "#e9f0f4", "#a0adb8"], true));
    box(131, 195, 638, 21, 2, "#10181e");
    box(132, 474, 636, 24, 10, grad(131, 769, ["#556775", "#ecf4f7", "#687681", "#d8e2eb", "#768795"], true));
    box(146, 205, 151, 275, 18, grad(146, 297, ["#162630", "#435360", "#1e2a33", "#0d141a"], true));
    for (let x = 155; x < 290; x += 5) for (let y = 220; y < 467; y += 5) circle(x, y, 1, "#ffffff1c");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(290, 215);
    ctx.lineTo(349, 86);
    ctx.lineTo(546, 86);
    ctx.lineTo(602, 215);
    ctx.fill();
    box(354, 81, 188, 8, 3, "#687783");
    ctx.font = "bold 29px Arial";
    ctx.fillStyle = "#f3f7fe";
    ctx.textAlign = "center";
    ctx.fillText("PhotoZone", 448, 146);
    box(643, 141, 96, 42, 9, "#12212b");
    box(651, 148, 80, 27, 3, "#94aab2");
    for (let x = 654; x < 730; x += 5) box(x, 149, 2, 25, 1, "#caddde");
    circle(205, 162, 22, "#4c5960");
    circle(205, 162, 16, "#14242d");
    circle(200, 159, 4, "#96b2c6");
    box(670, 232, 64, 33, 4, "#d46436");
    ctx.fillStyle = "white";
    ctx.font = "bold 18px Arial";
    ctx.fillText("PZ-1", 702, 255);
    const x = 457,
      y = 329;
    for (const [r, col] of [
      [174, "#0a1116"],
      [169, grad(160, 490, ["#dce7ec", "#5e717a", "#a8b5be", "#212c38"])],
      [163, body],
      [156, "#080d11"],
      [150, body],
      [123, "#070d12"],
      [118, "#717b85"],
      [116, "#12151b"],
      [107, "#425360"],
      [105, "#101c27"],
    ])
      circle(x, y, r, col);
    for (let i = 0; i < 140; i++) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((i * Math.PI) / 70);
      box(0, 151, 1.3, 10, 0, "#929eaa");
      ctx.restore();
    }
    const glass = ctx.createRadialGradient(438, 302, 12, x, y, 103);
    ["#080e16", "#264751", "#14262b", "#17182e", "#352953", "#3c7775", "#070e16"].forEach((v, i) =>
      glass.addColorStop(i / 6, v),
    );
    circle(x, y, 103, glass);
    circle(x, y, 59, "#101824");
    circle(x, y, 42, "#060a12");
    circle(422, 282, 22, "#b2faff85");
    circle(404, 299, 8, "#ffffffae");
    circle(496, 376, 29, "#d89eff40");
    ctx.font = "bold 13px Arial";
    ctx.fillStyle = "#e8eff3";
    function arcLabel(t, angle, dir) {
      for (let i = 0; i < t.length; i++) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle + (i - (t.length - 1) / 2) * 0.083 * dir);
        ctx.fillText(t[i], 0, -132 * dir);
        ctx.restore();
      }
    }
    arcLabel("PHOTOZONE   OPTICS", 0, 1);
    arcLabel("1 : 1.8    50 mm", 0, -1);
    c.close = () => {
      c.width = 0;
    };
    return c;
  }
  function brush(x, y) {
    const [w, h] = grid,
      r = Math.max(1, (+$("brush").value / 100) * Math.min(w, h));
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot((x - drag.x) * w, (y - drag.y) * h) / Math.max(1, r * 0.35)),
    );
    const v = (mode === "paint") !== settings.invert ? 1 : 0;
    for (let j = 1; j <= steps; j++) {
      const cx = (drag.x + ((x - drag.x) * j) / steps) * w,
        cy = (drag.y + ((y - drag.y) * j) / steps) * h;
      for (let yy = Math.max(0, Math.floor(cy - r)); yy < Math.min(h, cy + r); yy++)
        for (let xx = Math.max(0, Math.floor(cx - r)); xx < Math.min(w, cx + r); xx++) {
          const a = R.clamp((1 - Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy) / r) * 3),
            i = yy * w + xx;
          mask[i] += (v - mask[i]) * a;
        }
    }
  }
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return { x: R.clamp((e.clientX - r.left) / r.width), y: R.clamp((e.clientY - r.top) / r.height), r };
  }

  function move(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const { x, y } = point(e);
    if (mode) {
      brush(x, y);
      drag.x = x;
      drag.y = y;
      cache = null;
      queue();
    } else if (view === "split") {
      $("split").value = x * 100;
      queue();
    }
  }
  canvas.onpointerdown = (e) => {
    if (drag || e.button !== 0 || (!mode && view !== "split")) return;
    const { x, y } = point(e);
    canvas.setPointerCapture(e.pointerId);
    drag = { x, y, id: e.pointerId };
    if (mode) {
      record();
      if (!mask) {
        mask = new Float32Array(grid[0] * grid[1]).fill(mode === "erase" || hasAlpha ? 1 : 0);
        resetEdge();
      } else mask = mask.slice();
      maskLabel = "Manual mask";
      move(e);
      sync();
    } else if (view === "split") move(e);
  };
  canvas.onpointermove = move;
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (drag?.id === e.pointerId) {
          drag = null;
          sync();
        }
      };
  function check() {
    if (job?.stop) throw Error("Cancelled.");
  }
  $("cancel").onclick = () => {
    job.stop = true;
    job.worker?.terminate();
    job.reject?.(Error("Cancelled."));
    $("task").textContent = "Cancelling…";
  };
  $("job").oncancel = (e) => {
    e.preventDefault();
    $("cancel").click();
  };
  async function run(action) {
    if (job || $("work").inert) return;
    job = {};
    drag = null;
    ticket++;
    $("progress").removeAttribute("value");
    $("job").showModal();
    try {
      await action();
    } catch (e) {
      say(e.message || "Could not complete the operation.", true);
    } finally {
      job.worker?.terminate();
      $("job").close();
      job = null;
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
  function mapData(img, size) {
    const [w, h] = size,
      c = scaled(img, w, h);
    const rgba = c.getContext("2d").getImageData(0, 0, w, h).data;
    const d = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = rgba[i * 4] / 255;
    c.width = 0;
    return d;
  }

  function enable() {
    $("controls").inert = $("presets").inert = $("head").inert = !image;
    canvas.hidden = !image;
    $("empty").hidden = !!image;
    $("reset").disabled = !image;
    if (!image) for (const k of ["save", "cloud", "undo", "redo"]) $(k).disabled = true;
  }
  async function openPhoto(file) {
    if (job) return;
    const id = ++ticket;
    $("work").inert = true;
    for (const k of ["save", "cloud", "reset", "undo", "redo"]) $(k).disabled = true;
    say("Opening photo…");
    let next;
    try {
      next = file ? await decode(file) : exampleCamera();

      if (id !== ticket) return;
      const preview = scaled(next, ...R.dims(next.width, next.height, 1280));
      const dims = R.dims(next.width, next.height, 1024);
      const tiny = scaled(preview, ...dims);
      const data = tiny.getContext("2d").getImageData(0, 0, ...dims).data;
      if (!R.bounds(data, ...dims)) throw Error("No visible subject in this file.");
      const chan = new Uint8Array(dims[0] * dims[1]);
      let count = 0;
      for (let i = 0; i < chan.length; i++) {
        chan[i] = data[i * 4 + 3];
        if (chan[i] < 16) count++;
      }
      image?.close();
      image = next;
      next = null;
      source = preview;
      grid = dims;
      alpha = chan;
      hasAlpha = count > chan.length * 0.001;
      settings = R.initial();
      cache = mask = drag = null;
      history = [];
      future = [];
      last = maskLabel = mode = "";
      view = "edit";

      name = file ? file.name.replace(/\.[^.]*$/, "") || "photo" : "Camera";
      $("name").textContent = name + " · " + image.width + " × " + image.height;
      choose(isolated() ? "frame" : "cut");
      say(
        !file
          ? "Example · transparent camera. Try an outline or drop your own photo."
          : hasAlpha
            ? "Using original transparency."
            : "Choose a local model, import a mask or paint your own selection.",
      );
    } catch (e) {
      if (id === ticket) say(e.message, true);
    } finally {
      next?.close();
      if (id === ticket) {
        $("work").inert = false;
        enable();
        sync();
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
      $("stage").classList.add("sk-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("sk-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("sk-drag");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      if (e.dataTransfer.files.length !== 1) return say("Drop one photo at a time.", true);
      openPhoto(e.dataTransfer.files[0]);
    }
  });
  $("import").onclick = () => $("mapFile").click();
  $("mapFile").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    run(async () => {
      $("task").textContent = "Reading map…";
      const map = await decode(f);
      try {
        check();
        if (Math.abs((map.width * image.height) / (image.width * map.height) - 1) > 0.015)
          throw Error("Choose a map with the same proportions as the photo.");
        const d = mapData(map, grid);
        record();
        mask = d;
        resetEdge();

        maskLabel = "Imported mask";
        setView("edit");
        sync();
        say("Imported mask. White keeps the subject.");
      } finally {
        map.close();
      }
    });
  };

  function infer(model) {
    run(async () => {
      $("task").textContent = "Starting local model…";
      const [w, h] = R.input(image.width, image.height, model);
      const c = scaled(image, w, h),
        pixels = c.getContext("2d").getImageData(0, 0, w, h).data;
      c.width = 0;
      if (typeof depthInference !== "function")
        throw Error("Model support could not load. Try again or import a map.");
      const url = URL.createObjectURL(
        new Blob(["(" + depthInference.toString() + ")()"], { type: "text/javascript" }),
      );
      let worker;
      try {
        worker = job.worker = new Worker(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const result = await new Promise((resolve, reject) => {
        job.reject = reject;
        worker.onerror = (e) =>
          reject(Error(e.message || "AI requires HTTPS or localhost and WebAssembly support."));
        worker.onmessage = ({ data }) => {
          if (data.status) $("task").textContent = data.status;
          else if (data.error) reject(Error(data.error.replace("No distinct depth", "No distinct subject")));
          else resolve(data);
        };
        worker.postMessage(
          {
            model,
            w,
            h,
            pixels,
            mirror: false,
            root: new URL("depth-map-generator/", root).href,
          },
          [pixels.buffer],
        );
      });
      check();
      if (result.d.length !== w * h || !result.d.every(Number.isFinite))
        throw Error("Invalid model output. Try another model.");
      const data = R.resample(result, ...grid);
      let lo = 1,
        hi = 0;
      for (const v of data) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      if (hi - lo < 0.01) throw Error("No clear separation. Try a different model or image.");

      setMask(data, model === "portrait" ? "MODNet" : "U²-NetP");
    });
  }
  $("maskRun").onclick = () => infer($("maskModel").value);

  async function save(kind) {
    if (!image) return;
    run(async () => {
      const sheet = kind === "pdf" || kind === "sheet";
      $("task").textContent = sheet ? "Preparing print sheet…" : "Preparing sticker…";
      await new Promise((resolve) => setTimeout(resolve, 0));
      check();
      const fmt = kind === "pdf" ? "pdf" : ["photo", "cloud"].includes(kind) ? $("format").value : "png";
      const mime = fmt === "pdf" ? "application/pdf" : "image/" + fmt;
      const fileName = sheet
        ? "sticker-sheet." + fmt
        : name.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 80) +
          "-" +
          (["photo", "cloud"].includes(kind) ? "sticker" : kind) +
          "." +
          fmt;
      let blob;
      if (kind === "pdf") blob = await pdfBlob();
      else {
        const p = plan();
        const out = sheet
          ? sheetCanvas(Math.round((Math.max(p.w, p.h) * 300) / 25.4))
          : kind === "mask"
            ? prepare().grayscale
            : sticker(+$("res").value, kind === "cutout" || kind === "outline" ? kind : "sticker", true);
        try {
          blob = await new Promise((resolve) => out.toBlob(resolve, mime, +$("quality").value / 100));
        } finally {
          if (kind !== "mask") out.width = 0;
        }
      }

      check();
      if (!blob?.size || blob.type !== mime) throw Error("Could not encode. Try a smaller size or PNG.");
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download the photo instead.");
        $("job").close();
        await window.PZCCloudSave.save([{ blob, name: fileName }], { folder: "Tools/Stickers" });
      } else {
        const a = document.createElement("a");
        a.download = fileName;
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      say(fileName + " · " + Math.ceil(blob.size / 1024).toLocaleString() + " KiB");
    });
  }
  $("save").onclick = () => save("photo");
  $("cloud").onclick = () => save("cloud");

  for (const [id, kind] of Object.entries({
    saveMask: "mask",
    cutout: "cutout",
    outlineOnly: "outline",
    print: "pdf",
    sheetPng: "sheet",
  }))
    $(id).onclick = () => save(kind);
  updateSheet();
  enable();
  openPhoto();
})();
