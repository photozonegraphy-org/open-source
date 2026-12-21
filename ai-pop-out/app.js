"use strict";
(() => {
  const R = PopFrame,
    $ = (id) => document.getElementById("po-" + id),
    root = new URL("../", document.currentScript.src),
    canvas = $("board"),
    g = canvas.getContext("2d");
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const demoMask = new URL("butterfly-mask.png", document.currentScript.src);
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
    $("status").classList.toggle("po-bad", bad);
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
    for (const k of ["cut", "frame", "scene", "export"]) {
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

  function size() {
    return R.dimensions(image.width, image.height, settings.ratio, +$("res").value);
  }
  function render(target, part, full = false) {
    const ctx = target.getContext("2d"),
      w = target.width,
      h = target.height,
      s = settings;
    const geo = R.geometry(w, h, image.width, image.height, s);
    const data = prepare(),
      photo = full ? image : source;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    if (["photo", "flat", "split", "background"].includes(part)) R.background(ctx, w, h, s, backdrop);
    if (!["background", "cutout"].includes(part)) R.frame(ctx, photo, geo, s);
    if (!isolated() || !data.b || ["background", "flat", "frame"].includes(part)) return;
    let cut = data.cut;
    if (full && mask) {
      cut = make(w, h);
      const c = cut.getContext("2d");
      c.imageSmoothingQuality = "high";
      c.drawImage(photo, geo.left, geo.top, geo.width, geo.height);
      c.globalCompositeOperation = "destination-in";
      c.drawImage(data.matte, geo.left, geo.top, geo.width, geo.height);
    } else if (full) cut = photo;
    ctx.save();
    if (part === "split") {
      const x = (w * +$("split").value) / 100;
      ctx.beginPath();
      ctx.rect(x, 0, w - x, h);
      ctx.clip();
    }
    R.reveal(ctx, geo, s.direction);
    if (s.lift) {
      ctx.shadowColor = "rgba(10,18,28," + s.lift / 100 + ")";
      ctx.shadowOffsetX = geo.unit * 0.7;
      ctx.shadowOffsetY = geo.unit * 1.6;
      ctx.shadowBlur = geo.unit * 2.1;
    }
    if (full && mask) {
      ctx.drawImage(cut, 0, 0);
      cut.width = 0;
    } else ctx.drawImage(cut, geo.left, geo.top, geo.width, geo.height);
    ctx.restore();
    if (part === "split") {
      ctx.fillStyle = "#fff";
      ctx.fillRect((w * +$("split").value) / 100, 0, 2, h);
    }
  }
  function draw() {
    raf = 0;
    if (!image) return;
    const [w, h] =
      view === "mask" || view === "original" ? [source.width, source.height] : R.dims(...size(), 1280);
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
    } else if (view === "original") g.drawImage(source, 0, 0);
    else render(canvas, view === "edit" ? "photo" : view);
  }
  const ranges = {
    x: "%",
    y: "%",
    height: "%",
    width: "%",
    angle: "°",
    depth: "%",
    rim: "%",
    lift: "%",
    drop: "%",
    axis: "°",
    edge: "%",
    contrast: "%",
    zoom: "%",
    px: "%",
    py: "%",
    saturation: "%",
    dim: "%",
  };

  function sync() {
    if (!image) return;
    $("saturation").disabled = !("filter" in g);
    const ok = isolated(),
      visible = !!prepare().b;
    $("fit").disabled = !ok || !visible;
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
      ? "Isolate a subject to bring it through the frame."
      : "Empty selection. Choose Paint or undo.";
    for (const b of $("views").children) {
      pressed(b, b.dataset.view === view);
      b.disabled = (!ok || !visible) && ["split", "cutout"].includes(b.dataset.view);
    }
    for (const id of ["save", "cloud", "frameOnly"]) $(id).disabled = false;
    $("cutout").disabled = !ok || !visible;
    $("background").disabled = settings.back === "transparent";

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
        : ["edit", "flat", "cutout"].includes(view)
          ? "move"
          : "default";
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
      const { ratio, invert, edge, contrast, px, py, zoom } = settings;
      settings = { ...R.initial(n), ratio, invert, edge, contrast, px, py, zoom };
    });
  }
  for (const n of Object.keys(R.looks)) {
    const b = document.createElement("button");
    b.textContent = n;
    b.onclick = () => look(n);
    $("presets").append(b);
  }
  for (const k of ["cut", "frame", "scene", "export"]) $(k + "Tab").onclick = () => choose(k);
  for (const b of $("views").children) b.onclick = () => setView(b.dataset.view);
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
    const portrait = label === "MODNet" && !mask && !history.length;
    record();
    mask = m;
    maskLabel = label;
    resetEdge();
    if (label === "U²-NetP") settings.contrast = 2;
    if (portrait && prepare().b) fitPortrait();
    setView("edit");
    choose("frame");
    say("Adjust the frame until the subject crosses its edge. Use Cutout to refine the mask.");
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
  function fitPortrait() {
    const b = prepare().b;
    if (!b) return;
    // Keep the base behind the print. Use a cropped head's original top
    // edge rather than exposing a hard cut against the backdrop.
    const [w, h] = size();
    const factor = Math.max(w / image.width, h / image.height);
    const head = b.y < 0.005 ? 0 : 0.045;
    const scale = R.clamp(
      Math.max((0.83 * h) / (image.height * b.h), (0.84 * w) / image.width) / factor,
      0.35,
      3,
    );
    settings.zoom = Math.round(scale * 100);
    const sw = (factor * settings.zoom * image.width) / w,
      sh = (factor * settings.zoom * image.height) / h;
    settings.px = R.clamp(Math.round(50 + (0.5 - b.x - b.w / 2) * sw), -100, 200);
    settings.py = R.clamp(Math.floor(head * 100 + (0.5 - b.y) * sh), -100, 200);
    settings.x = 50;
    settings.y = 54;
    settings.width = 70;
    settings.height = 60;
    settings.angle = 0;
    settings.direction = "top";
  }
  $("fit").onclick = () =>
    change(() => {
      if (maskLabel === "MODNet" || settings.direction === "top") return fitPortrait();
      const b = prepare().b;
      if (!b || !isolated()) return;
      const [w, h] = size();
      const factor = Math.max(w / image.width, h / image.height);
      const z = R.clamp(
        Math.min((0.76 * w) / (image.width * b.w), (0.84 * h) / (image.height * b.h)) / factor,
        0.35,
        3,
      );
      settings.zoom = Math.round(z * 100);
      settings.px = R.clamp(
        Math.round(50 + ((0.5 - b.x - b.w / 2) * factor * settings.zoom * image.width) / w),
        -100,
        200,
      );
      settings.py = R.clamp(
        Math.round(50 + ((0.5 - b.y - b.h / 2) * factor * settings.zoom * image.height) / h),
        -100,
        200,
      );
      settings.x = settings.direction === "left" ? 58 : 42;
      settings.y = settings.direction === "bottom" ? 41 : 52;
      settings.width = 55;
      settings.height = 66;
    });
  $("resetPhoto").onclick = () =>
    change(() => {
      settings.px = settings.py = 50;
      settings.zoom = 100;
    });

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
      const a = drag.move ? "px" : "x",
        b = drag.move ? "py" : "y";
      settings[a] = Math.round(R.clamp(drag.a + (x - drag.x) * 100 * drag.sx, +$(a).min, +$(a).max));
      settings[b] = Math.round(R.clamp(drag.b + (y - drag.y) * 100 * drag.sy, +$(b).min, +$(b).max));
      sync();
    }
  }
  canvas.onpointerdown = (e) => {
    if (drag || e.button !== 0 || (!mode && !["edit", "flat", "cutout", "split"].includes(view))) return;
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
      drag.move = $("drag").value === "move" || e.shiftKey || view === "cutout";
      drag.sx = drag.sy = 1;
      drag.a = drag.move ? settings.px : settings.x;
      drag.b = drag.move ? settings.py : settings.y;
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
    if (!v || !["edit", "flat", "cutout"].includes(view)) return;
    e.preventDefault();
    const move = $("drag").value === "move" || e.shiftKey || view === "cutout";
    change(() => {
      for (const [i, k] of (move ? ["px", "py"] : ["x", "y"]).entries())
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
    let next, example;
    try {
      if (file) next = await decode(file);
      else {
        const [raw, map] = await Promise.all([
          fetch(new URL("focus-stacking/assets/butterfly.jpg", root)),
          fetch(demoMask),
        ]);
        if (!raw.ok || !map.ok) throw Error("Example unavailable. Open your own photo.");
        next = await decode(await raw.blob());
        example = await decode(await map.blob());
      }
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
      if (example) {
        mask = mapData(example, dims);
        maskLabel = "Example · U²-NetP";
      }
      $("drag").value = "frame";
      name = file ? file.name.replace(/\.[^.]*$/, "") || "photo" : "Butterfly";
      $("name").textContent = name + " · " + image.width + " × " + image.height;
      choose(isolated() ? "frame" : "cut");
      say(
        !file
          ? "Example with a prepared mask. Drag the frame or drop a photo to begin."
          : hasAlpha
            ? "Using original transparency."
            : "Choose a local model or paint the area that should cross the border.",
      );
    } catch (e) {
      if (id === ticket) say(e.message, true);
    } finally {
      example?.close();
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
      $("stage").classList.add("po-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("po-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("po-drag");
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
        await window.PZCCloudSave.save([{ blob, name: fileName }], { folder: "Tools/Pop-Out Photos" });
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
    frameOnly: "frame",
    background: "background",
  }))
    $(id).onclick = () => save(kind);
  enable();
  openPhoto();
})();
