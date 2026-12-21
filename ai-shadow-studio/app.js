"use strict";
(() => {
  const R = ShadowStudio,
    $ = (id) => document.getElementById("ss-" + id),
    root = new URL("../", document.currentScript.src),
    canvas = $("board"),
    g = canvas.getContext("2d");
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const work = make(1, 1);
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
    backdrop,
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
    $("status").classList.toggle("ss-bad", bad);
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
    for (const k of ["cut", "shadow", "scene", "export"]) {
      $(k + "Pane").hidden = k !== tab;
      pressed($(k + "Tab"), k === tab);
    }
    if (tab !== "cut" && (mode || view === "mask")) setView("edit");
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
    const cut = mask ? scaled(source, source.width, source.height) : source;
    if (mask) {
      const ct = cut.getContext("2d");
      ct.globalCompositeOperation = "destination-in";
      ct.drawImage(c, 0, 0, cut.width, cut.height);
      ct.globalCompositeOperation = "source-over";
    }
    return (cache = { mask, key, cut, b, grayscale, matte: c });
  }
  function subject(ctx, w, h, data, geo, full) {
    ctx.save();
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(full ? image : data.cut, geo.left, geo.top, geo.width, geo.height);
    if (full && mask) {
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(data.matte, geo.left, geo.top, geo.width, geo.height);
    }
    ctx.restore();
  }
  function size() {
    return R.dimensions(image.width, image.height, settings.ratio, +$("res").value);
  }
  function render(target, part, full = false) {
    const ctx = target.getContext("2d"),
      w = target.width,
      h = target.height,
      s = settings;
    ctx.clearRect(0, 0, w, h);
    const data = prepare();
    if (!data.b) return;
    const geo = R.geometry(w, h, image.width, image.height, data.b, s);
    if (part === "photo") R.background(ctx, w, h, s, backdrop);
    if (part === "photo" || part === "effects" || part === "reflection") {
      if (s.mirror) R.effects(ctx, work, data.cut, s, geo, w, h, "reflection");
    }
    if (part === "photo" || part === "effects" || part === "shadow") {
      if (s.opacity) R.effects(ctx, work, data.cut, s, geo, w, h, "shadow");
      R.contact(ctx, geo, s);
    }
    if (part === "photo" || part === "cutout") {
      if (full && mask && part === "photo") {
        const over = make(w, h);
        try {
          subject(over.getContext("2d"), w, h, data, geo, true);
          ctx.drawImage(over, 0, 0);
        } finally {
          over.width = 0;
        }
      } else subject(ctx, w, h, data, geo, full);
    }
  }
  function draw() {
    raf = 0;
    if (!image) return;
    const [w, h] =
      view === "mask" || view === "original" || !isolated()
        ? [source.width, source.height]
        : R.dims(...size(), 1280);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    g.clearRect(0, 0, w, h);
    if (view === "mask") {
      g.drawImage(source, 0, 0);
      g.globalAlpha = 0.65;
      g.drawImage(prepare().grayscale, 0, 0, w, h);
      g.globalAlpha = 1;
    } else if (!isolated() || view === "original") g.drawImage(source, 0, 0);
    else {
      render(canvas, view === "effects" ? "effects" : "photo");
      if (view === "split" && prepare().b) {
        const x = (w * +$("split").value) / 100;
        g.save();
        g.beginPath();
        g.rect(0, 0, x, h);
        g.clip();
        g.clearRect(0, 0, x, h);
        R.background(g, w, h, settings, backdrop);
        subject(
          g,
          w,
          h,
          prepare(),
          R.geometry(w, h, image.width, image.height, prepare().b, settings),
          false,
        );
        g.restore();
        g.fillStyle = "#fff";
        g.fillRect(x, 0, 2, h);
      }
    }
  }
  const ranges = {
    dx: "%",
    dy: "%",
    blur: "%",
    opacity: "%",
    fade: "%",
    contact: "%",
    width: "%",
    spread: "%",
    base: "%",
    mirror: "%",
    reach: "%",
    reflectionBlur: "%",
    x: "%",
    y: "%",
    scale: "%",
    axis: "°",
    edge: "%",
    contrast: "%",
  };
  function sync() {
    if (!image) return;
    const ok = isolated(),
      visible = !!prepare().b;
    for (const k of Object.keys(settings)) {
      const el = $(k);
      if (el.type === "checkbox") el.checked = settings[k];
      else el.value = settings[k];
      if (k in ranges) $(k + "Val").textContent = settings[k] + ranges[k];
    }
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("state").textContent =
      (maskLabel || (hasAlpha ? "Original transparency" : "Original · isolate a subject")) +
      (visible ? "" : " · mask empty");
    $("size").textContent = size().join(" × ") + " px";
    $("compare").hidden = view !== "split";
    $("notice").hidden = ok && visible;
    $("notice").textContent = !ok
      ? "Isolate the subject or paint a mask to enable shadows."
      : "Mask is empty. Paint the subject or undo.";
    for (const b of $("views").children) {
      pressed(b, b.dataset.view === view);
      b.disabled = !ok && ["split", "effects"].includes(b.dataset.view);
    }
    const both = ok && visible;
    $("presets").inert = !both;
    for (const btn of $("presets").children) btn.disabled = !both;
    for (const id of ["save", "cloud", "cutout", "shadowOnly", "reflectionOnly", "effects"])
      $(id).disabled = !both;
    $("shadowOnly").disabled = !both || (!settings.opacity && !settings.contact);
    $("reflectionOnly").disabled = !both || !settings.mirror;
    $("effects").disabled = !both || !(settings.mirror || settings.opacity || settings.contact);
    $("controls").querySelector('[value="photo"]').disabled = !backdrop;
    $("top").disabled = !["solid", "gradient"].includes(settings.back);
    $("bottom").disabled = $("axis").disabled = settings.back !== "gradient";
    $("saveMask").disabled = !ok;
    for (const id of ["invert", "edge", "contrast", "clearMask", "clean", "soft"]) $(id).disabled = !mask;
    $("finish").disabled = !mode;
    for (const k of ["paint", "erase"]) pressed($(k), mode === k);
    $("save").textContent = "Download " + $("format").value.toUpperCase();
    $("qualityLabel").hidden = $("format").value === "png";
    canvas.style.cursor = mode
      ? "crosshair"
      : view === "split"
        ? "ew-resize"
        : ok && ["edit", "effects"].includes(view)
          ? "move"
          : "default";
    $("drag").disabled = !ok;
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
      const { ratio, invert, edge, contrast } = settings;
      settings = { ...R.initial(n), ratio, invert, edge, contrast };
    });
  }
  for (const n of Object.keys(R.looks)) {
    const b = document.createElement("button");
    b.textContent = n;
    b.onclick = () => look(n);
    $("presets").append(b);
  }
  for (const k of ["cut", "shadow", "scene", "export"]) $(k + "Tab").onclick = () => choose(k);
  for (const b of $("views").children) b.onclick = () => setView(b.dataset.view);
  $("reset").onclick = () => {
    mode = "";
    view = "edit";
    look("Softbox");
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
    choose("shadow");
    say("Drag across the canvas to aim the shadow. Use Cutout to refine the mask.");
  }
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
    } else {
      const a = drag.move ? "x" : "dx",
        b = drag.move ? "y" : "dy";
      settings[a] = Math.round(R.clamp(drag.a + (x - drag.x) * 100 * drag.sx, +$(a).min, +$(a).max));
      settings[b] = Math.round(R.clamp(drag.b + (y - drag.y) * 100 * drag.sy, +$(b).min, +$(b).max));
      sync();
    }
  }
  canvas.onpointerdown = (e) => {
    if (
      drag ||
      e.button !== 0 ||
      (!mode && (!isolated() || !prepare().b || !["edit", "effects", "split"].includes(view)))
    )
      return;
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
    else {
      record();
      drag.move = $("drag").value === "move" || e.shiftKey;
      const { width: w, height: h } = canvas;
      const geo = R.geometry(w, h, image.width, image.height, prepare().b, settings);
      drag.sx = drag.move ? 1 : w / geo.span;
      drag.sy = drag.move ? 1 : h / geo.span;
      drag.a = drag.move ? settings.x : settings.dx;
      drag.b = drag.move ? settings.y : settings.dy;
    }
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
  canvas.onkeydown = (e) => {
    const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!v || !isolated() || !["edit", "effects"].includes(view)) return;
    e.preventDefault();
    const move = $("drag").value === "move" || e.shiftKey;
    change(() => {
      for (const [i, k] of (move ? ["x", "y"] : ["dx", "dy"]).entries())
        settings[k] = R.clamp(settings[k] + v[i], +$(k).min, +$(k).max);
    }, "nudge");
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
      cache = mask = drag = backdrop = null;
      history = [];
      future = [];
      last = maskLabel = mode = "";
      view = "edit";
      settings = R.initial();
      $("drag").value = "cast";
      name = file ? file.name.replace(/\.[^.]*$/, "") || "photo" : "Studio camera";
      $("name").textContent = name + " · " + image.width + " × " + image.height;
      choose(hasAlpha ? "shadow" : "cut");
      say(
        !file
          ? "Example with transparency. Drag to change the shadow or open your own photo."
          : hasAlpha
            ? "Transparency detected. Adjust the shadow directly or refine your cutout."
            : "Choose an AI model or use Paint to mark your subject.",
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
      $("stage").classList.add("ss-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("ss-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("ss-drag");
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

  $("upload").onclick = () => $("backgroundFile").click();
  $("backgroundFile").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    run(async () => {
      $("task").textContent = "Preparing backdrop…";
      const img = await decode(f);
      try {
        check();
        const next = scaled(img, ...R.dims(img.width, img.height, 4096));
        record();
        backdrop = next;
        settings.back = "photo";
        setView("edit");
        say("Backdrop loaded. Uploading a new backdrop replaces this image across undo history.");
      } finally {
        img.close();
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
      $("task").textContent = "Preparing image…";
      const map = kind === "mask";
      const fmt = ["photo", "cloud"].includes(kind) ? $("format").value : "png",
        mime = "image/" + fmt;
      const fileName =
        name.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 80) +
        "-" +
        (kind === "cloud" ? "photo" : kind) +
        "." +
        (fmt === "jpeg" ? "jpg" : fmt);
      const [w, h] = size(),
        out = map ? prepare().grayscale : make(w, h);
      let blob;
      try {
        if (!map) {
          const ctx = out.getContext("2d", { willReadFrequently: true });
          await new Promise((resolve) => setTimeout(resolve, 0));
          check();
          render(out, kind === "cloud" ? "photo" : kind, true);
          if (fmt === "jpeg") {
            ctx.globalCompositeOperation = "destination-over";
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, w, h);
          }
        }
        check();
        $("task").textContent = "Encoding " + fmt.toUpperCase();
        blob = await new Promise((resolve) => out.toBlob(resolve, mime, +$("quality").value / 100));
      } finally {
        if (!map) out.width = 0;
      }
      check();
      if (!blob?.size || blob.type !== mime) throw Error("Could not encode. Try a smaller size or PNG.");
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download the photo instead.");
        $("job").close();
        await window.PZCCloudSave.save([{ blob, name: fileName }], { folder: "Tools/Shadow Studio" });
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
    reflectionOnly: "reflection",
    shadowOnly: "shadow",
    effects: "effects",
  }))
    $(id).onclick = () => save(kind);
  enable();
  openPhoto();
})();
