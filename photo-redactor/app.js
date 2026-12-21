"use strict";
(() => {
  const { box, corners, move, expand, marker, hits, paint, letterbox, face, overlap, tiles, clamp } =
    Redactor;
  const $ = (id) => document.getElementById("rr-" + id),
    root = document.getElementById("lm"),
    canvas = $("view"),
    base = new URL("../", document.currentScript.src);
  const txt = (id, s) => ($(id).textContent = s);
  const say = (s, warn = false) => {
    txt("message", s);
    $("message").classList.toggle("rr-warn", warn);
  };
  const limit = 200;
  let src = null,
    W = 0,
    H = 0,
    masks = [],
    selected = -1,
    undo = [],
    redo = [],
    mode = "Rectangle",
    busy = false,
    drag = null,
    review = null;
  let scale = 1,
    ox = 0,
    oy = 0,
    vw = 0,
    vh = 0,
    fitted = true,
    raf = 0;
  const color = () => $("color").value;
  const current = () => masks[selected];
  const state = () => ({ masks, selected });
  const remember = (before) => {
    undo.push(before);
    if (undo.length > 70) undo.shift();
    redo = [];
  };
  function commit(next, index) {
    remember(state());
    masks = next;
    selected = index;
    sync();
  }
  function replace(mask) {
    const next = masks.slice();
    next[selected] = mask;
    commit(next, selected);
  }
  function append(m) {
    if (masks.length >= limit) return say("200 masks reached.", true);
    commit([...masks, m], masks.length);
  }
  function history(from, to) {
    if (!from.length) return;
    to.push(state());
    ({ masks, selected } = from.pop());
    sync();
  }
  function remove() {
    if (current())
      commit(
        masks.filter((m, i) => i !== selected),
        -1,
      );
  }
  function render() {
    const d = canvas.width / vw,
      g = canvas.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (!src || !vw || !vh) return;
    g.setTransform(d * scale, 0, 0, d * scale, d * ox, d * oy);
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    g.fillStyle = "white";
    g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = scale < 3;
    g.drawImage(review?.image || src, 0, 0);
    if (!review) for (const m of masks) paint(g, m);
    g.restore();
    const m = current();
    if (!review && m && mode !== "Pan") {
      g.lineWidth = 2 / scale;
      g.strokeStyle = "#0a7fff";
      g.strokeRect(m.x, m.y, m.w, m.h);
      if (!m.points)
        for (const p of corners(m)) {
          const a = 5 / scale;
          g.fillStyle = "white";
          g.fillRect(p.x - a, p.y - a, 2 * a, 2 * a);
          g.strokeRect(p.x - a, p.y - a, 2 * a, 2 * a);
        }
    }
  }
  function draw() {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        render();
      });
  }
  function layout() {
    const nextW = canvas.clientWidth,
      nextH = canvas.clientHeight;
    if (!nextW || !nextH) return;
    ox += (nextW - vw) / 2;
    oy += (nextH - vh) / 2;
    vw = nextW;
    vh = nextH;
    const d = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * d);
    canvas.height = Math.round(vh * d);
    if (fitted && src) {
      scale = Math.min((vw - 30) / W, (vh - 30) / H, 2);
      ox = (vw - W * scale) / 2;
      oy = (vh - H * scale) / 2;
    }
    constrain();
  }
  function constrain() {
    ox = clamp(ox, Math.min(20, vw / 2) - W * scale, vw - 20);
    oy = clamp(oy, Math.min(20, vh / 2) - H * scale, vh - 20);
    txt("zoom", src ? Math.round(scale * 100) + "%" : "");
    draw();
  }
  function zoom(s, x = vw / 2, y = vh / 2) {
    if (!src || drag) return;
    fitted = false;
    s = clamp(s, Math.min(0.05, (vw - 30) / W, (vh - 30) / H), 24);
    ox = x - ((x - ox) * s) / scale;
    oy = y - ((y - oy) * s) / scale;
    scale = s;
    constrain();
  }
  new ResizeObserver(layout).observe(canvas);
  $("fit").onclick = () => {
    fitted = true;
    layout();
  };
  $("plus").onclick = () => zoom(scale * 1.4);
  $("minus").onclick = () => zoom(scale / 1.4);
  $("actual").onclick = () => zoom(1);
  function fullscreen() {
    txt("expand", root.classList.toggle("lm-big") ? "Collapse" : "Expand");
  }
  $("expand").onclick = fullscreen;
  canvas.onwheel = (e) => {
    if (!src || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    zoom(scale * Math.exp(clamp(-e.deltaY * 0.003, -0.6, 0.6)), e.offsetX, e.offsetY);
  };
  function sync() {
    const m = current();
    $("empty").hidden = !!src;
    $("review").disabled = !masks.length;
    $("undo").disabled = !undo.length;
    $("redo").disabled = !redo.length;
    $("delete").disabled = !m;
    $("all").disabled = !masks.length;
    $("detect").disabled = $("center").disabled = !src || masks.length >= limit;
    $("clear").disabled = !src;
    $("list").replaceChildren(
      new Option("No selection", "-1"),
      ...masks.map((r, i) => new Option(i + 1 + " · " + r.type + " · " + r.w + " × " + r.h, i)),
    );
    $("list").value = selected;
    $("geometry").hidden = !m;
    if (m) {
      $("color").value = m.color;
      $("grow").disabled = !!m.points;
      for (const k of "xywh") {
        $(k).value = m[k];
        $(k).disabled = !!m.points && "wh".includes(k);
        $(k).min = "xy".includes(k) ? 0 : 1;
        $(k).max = { x: W - m.w, y: H - m.h, w: W - m.x, h: H - m.y }[k];
      }
    }
    for (const b of root.querySelectorAll("[data-fill]"))
      b.setAttribute("aria-pressed", b.dataset.fill === color());
    txt("count", src ? masks.length + " / 200 masks" : "No image");
    setMode(mode);
    draw();
  }
  function setMode(next) {
    mode = next;
    for (const b of root.querySelectorAll("[data-mode]"))
      b.setAttribute("aria-pressed", mode === b.dataset.mode);
    $("pan").setAttribute("aria-pressed", mode === "Pan");
    $("diameter").hidden = mode !== "Brush";
    canvas.style.cursor = mode === "Pan" ? "grab" : mode === "Select" ? "default" : "crosshair";
    txt(
      "hint",
      review
        ? "Reviewing the exported file"
        : mode === "Pan"
          ? "Drag to pan."
          : mode === "Select"
            ? "Drag to move, use the corners to resize."
            : mode === "Brush"
              ? "Drag to paint an opaque stroke."
              : "Drag to cover an area. Switch to Select to adjust it.",
    );
    draw();
  }
  for (const b of root.querySelectorAll("[data-mode]")) b.onclick = () => setMode(b.dataset.mode);
  $("pan").onclick = () => setMode(mode === "Pan" && !review ? "Select" : "Pan");
  $("undo").onclick = () => history(undo, redo);
  $("redo").onclick = () => history(redo, undo);
  $("delete").onclick = remove;
  $("list").onchange = () => {
    selected = +$("list").value;
    const m = current();
    if (m) {
      fitted = false;
      ox = vw / 2 - (m.x + m.w / 2) * scale;
      oy = vh / 2 - (m.y + m.h / 2) * scale;
      constrain();
    }
    setMode("Select");
    sync();
  };
  $("center").onclick = () => {
    setMode("Select");
    append({
      ...box({ x: W * 0.35, y: H * 0.45 }, { x: W * 0.65, y: H * 0.55 }, W, H),
      color: color(),
      type: "Rectangle",
    });
    fitted = true;
    layout();
  };
  $("grow").onclick = () => replace(expand(current(), 5, W, H));
  $("copy").onclick = () => append(move(current(), 15, 15, W, H));
  for (const k of "xywh")
    $(k).onchange = () => {
      const el = $(k);
      if (!current() || !Number.isFinite(el.valueAsNumber)) {
        sync();
        return;
      }
      replace({ ...current(), [k]: clamp(Math.round(el.valueAsNumber), +el.min, +el.max) });
    };
  function recolor(v) {
    $("color").value = v;
    if (current()) replace({ ...current(), color: v });
    else sync();
  }
  for (const b of root.querySelectorAll("[data-fill]")) {
    b.style.background = b.dataset.fill;
    b.onclick = () => recolor(b.dataset.fill);
  }
  $("color").onchange = () => recolor(color());
  $("all").onclick = () =>
    commit(
      masks.map((m) => ({ ...m, color: color() })),
      selected,
    );
  for (const [input, out, unit] of [
    ["pad", "padout", "%"],
    ["quality", "qout", "%"],
    ["size", "sizeout", " px"],
  ])
    $(input).oninput = () => txt(out, $(input).value + unit);
  $("format").onchange = () => ($("qualityrow").hidden = $("format").value === "png");
  function pointer(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
  }
  canvas.onpointerdown = (e) => {
    if (!src || drag || busy || e.button > 1) return;
    const a = pointer(e),
      m = current(),
      before = state();
    let kind = mode;
    if (mode === "Pan" || e.button === 1 || review) kind = "Pan";
    else if (mode === "Select") {
      const corner =
        m && !m.points ? corners(m).findIndex((p) => Math.hypot(p.x - a.x, p.y - a.y) * scale < 12) : -1;
      if (corner >= 0) {
        kind = "Resize";
        a.opposite = corners(m)[(corner + 2) % 4];
      } else {
        selected = masks.findLastIndex((r) => hits(r, a));
        sync();
        if (selected < 0) return;
        kind = "Move";
      }
    } else {
      if (a.x < 0 || a.x > W || a.y < 0 || a.y > H) return;
      if (masks.length >= limit) return say("200 masks reached.", true);
      selected = masks.length;
    }
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    drag = { kind, a, before, id: e.pointerId, x: e.clientX, y: e.clientY, ox, oy, pts: [a], ink: color() };
    if (kind === "Brush") update(e);
  };
  function update(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const { kind, a, before, pts, ink } = drag,
      dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (kind === "Pan") {
      fitted = false;
      ox = drag.ox + dx;
      oy = drag.oy + dy;
      constrain();
      return;
    }
    const p = pointer(e),
      m = before.masks[selected];
    let next;
    if (kind === "Move") next = move(m, dx / scale, dy / scale, W, H);
    else if (kind === "Resize") next = { ...m, ...box(a.opposite, p, W, H) };
    else if (kind === "Brush") {
      if (pts.length === 6000) say("Stroke limit reached. Release and start another stroke.", true);
      if (pts.length < 6000) pts.push({ x: clamp(p.x, 0, W), y: clamp(p.y, 0, H) });
      next = marker(pts, +$("size").value / 2, W, H, ink);
    } else {
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2 && !drag.changed) return;
      next = { ...box(a, p, W, H), color: ink, type: kind };
    }
    masks = before.masks.slice();
    masks[selected] = next;
    drag.changed = true;
    draw();
  }
  canvas.onpointermove = update;
  function end(e) {
    if (!drag || drag.id !== e.pointerId) return;
    if (e.type === "pointerup" && (drag.changed || e.clientX !== drag.x || e.clientY !== drag.y)) update(e);
    if (e.type !== "pointerup") {
      ({ masks, selected } = drag.before);
    } else if (drag.changed) remember(drag.before);
    else if (!current()) selected = -1;
    drag = null;
    sync();
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = end;
  root.addEventListener("keydown", (e) => {
    if (busy || drag) return;
    if (e.key === "Escape" && root.classList.contains("lm-big")) {
      fullscreen();
      return;
    }
    if (review || e.target.matches("input,select,textarea")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? history(redo, undo) : history(undo, redo);
      return;
    }
    if (e.key === "Escape") {
      selected = -1;
      sync();
    }
    if (e.target !== canvas || !current()) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove();
    }
    const n = e.shiftKey ? 10 : 1,
      delta = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
    if (delta) {
      e.preventDefault();
      replace(move(current(), ...delta, W, H));
    }
  });

  function example() {
    const c = document.createElement("canvas");
    c.width = 1520;
    c.height = 930;
    const g = c.getContext("2d");
    const rect = (x, y, w, h, color) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    };
    const ink = "#112d42",
      gray = "#51697b",
      blue = "#0951a9";
    function label(s, x, y, size, color = ink, weight = 600) {
      g.fillStyle = color;
      g.font = weight + " " + size + "px Arial";
      g.fillText(s, x, y);
    }
    rect(0, 0, 1520, 930, "#c8d8e6");
    g.shadowColor = "#09294844";
    g.shadowBlur = 34;
    g.shadowOffsetY = 14;
    rect(96, 92, 1328, 746, "white");
    g.shadowColor = "transparent";
    rect(96, 92, 1328, 122, ink);
    label("NORTHLINE   /   RAIL", 152, 169, 41, "white", 700);
    label("E-TICKET     •     SAMPLE", 1004, 167, 28, "#ade7fc");
    label("London", 152, 355, 84);
    label("York", 794, 355, 84);
    rect(505, 325, 221, 5, blue);
    g.fillStyle = blue;
    g.beginPath();
    g.moveTo(730, 328);
    g.lineTo(696, 306);
    g.lineTo(696, 349);
    g.fill();
    label("KING’S CROSS", 155, 405, 26, gray);
    label("YORK STATION", 796, 405, 26, gray);
    rect(152, 460, 1216, 2, "#cad9e3");
    const field = (x, y, key, val) => {
      label(key, x, y, 23, gray);
      label(val, x, y + 56, 39);
    };
    field(152, 531, "PASSENGER", "Morgan Reed");
    field(582, 531, "DEPARTURE", "14 May   09:30");
    field(152, 691, "BOOKING REFERENCE", "NL78259134");
    field(582, 691, "COACH    /    SEAT", "B    /    24");
    rect(1040, 498, 2, 275, "#cad9e3");
    for (let i = 0; i < 21; i++)
      for (let j = 0; j < 21; j++)
        if ((i * 17 + j * 13 + i * j * 23) % 31 < 15) rect(1114 + i * 11, 510 + j * 11, 11, 11, ink);
    label("SAMPLE", 1173, 781, 25, gray);
    return {
      image: c,
      masks: [
        [143, 544, 290, 58],
        [1096, 492, 269, 266],
      ].map(([x, y, w, h]) => ({ x, y, w, h, type: "Rectangle", color: "#10151c" })),
    };
  }
  async function task(action) {
    if (busy || drag) return;
    busy = true;
    root.inert = true;
    try {
      await action();
    } catch (error) {
      say(error.message || "Unable to finish. Try a smaller image.", true);
    } finally {
      busy = false;
      root.inert = false;
    }
  }
  function install(image, name, initial = [], demo = false) {
    src?.close?.();
    src = image;
    W = image?.width || 0;
    H = image?.height || 0;
    selected = -1;
    masks = initial;
    undo = [];
    redo = [];
    fitted = true;
    txt("summary", image ? W + " × " + H + " · " + name : "");
    setMode("Rectangle");
    sync();
    layout();
    render();
    say(
      demo
        ? "Practice on this fictional ticket. Cover the booking reference before sharing."
        : image
          ? "Drag to cover private details or try Find faces."
          : "Drop a still JPEG, PNG or WebP, or paste a screenshot.",
    );
  }
  function open(file) {
    if (!file || review || busy || drag) return;
    task(async () => {
      say("Opening image…");
      if (file.size > 40 * 1048576) throw Error("Choose an image under 40 MiB.");
      let h;
      if (typeof Delivery === "undefined")
        throw Error("Image reader failed to load. Reload the page to try again.");
      try {
        h = Delivery.header(new Uint8Array(await file.arrayBuffer()));
      } catch {
        throw Error("Choose a still JPEG, PNG or WebP.");
      }
      if (h.broken || h.animated || !h.w || !h.h) throw Error("Choose a complete still image.");
      if (h.w * h.h > 32000000 || Math.max(h.w, h.h) > 12000)
        throw Error("Maximum 32 MP and 12,000 pixels per side.");
      let image;
      try {
        image = await createImageBitmap(file, { imageOrientation: "from-image" });
      } catch {
        throw Error("Your browser could not decode this image.");
      }
      if (image.width * image.height > 32000000 || Math.max(image.width, image.height) > 12000) {
        image.close();
        throw Error("Image exceeds the pixel limits.");
      }
      install(image, file.name);
    });
  }
  function demo() {
    const x = example();
    install(x.image, "Sample ticket", x.masks, true);
  }
  $("demo").onclick = demo;
  $("clear").onclick = () => install(null);
  $("empty").onclick = $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    open(e.target.files[0]);
    e.target.value = "";
  };
  root.ondragover = (e) => {
    e.preventDefault();
    if (!review) root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (review || busy) return;
    if (e.dataTransfer.files.length !== 1) return say("Drop one photo at a time.", true);
    open(e.dataTransfer.files[0]);
  };
  document.addEventListener("paste", (e) => {
    if (e.target.closest?.("input,textarea,[contenteditable=true]") || review || busy) return;
    const f = [...e.clipboardData.files].find((file) => file.type.startsWith("image/"));
    if (f) {
      e.preventDefault();
      open(f);
    }
  });
  async function detect() {
    const workerURL = URL.createObjectURL(
      new Blob(["(" + window.photoFaceWorker.toString() + ")()"], { type: "text/javascript" }),
    );
    let worker;
    try {
      worker = new Worker(workerURL);
      const regions = tiles(W, H, $("detail").checked),
        added = [];
      const c = document.createElement("canvas");
      c.width = 320;
      c.height = 240;
      const g = c.getContext("2d", { willReadFrequently: true });
      for (const [i, tile] of regions.entries()) {
        say("Looking for faces · " + (i + 1) + " of " + regions.length);
        const { s, left, top } = letterbox(tile.w, tile.h);
        g.fillStyle = "#808080";
        g.fillRect(0, 0, 320, 240);
        g.drawImage(src, tile.x, tile.y, tile.w, tile.h, left, top, tile.w * s, tile.h * s);
        const pixels = g.getImageData(0, 0, 320, 240).data;
        const faces = await new Promise((resolve, reject) => {
          const fail = () => {
            clearTimeout(timer);
            reject(Error("Face detection unavailable. Check the model connection or cover faces manually."));
          };
          const timer = setTimeout(fail, 45000);
          worker.onerror = fail;
          worker.onmessage = (e) => {
            clearTimeout(timer);
            e.data.faces ? resolve(e.data.faces) : fail();
          };
          worker.postMessage(
            {
              runtime: new URL("bg-remover/vendor/", base).href,
              url: new URL("passport-photo/vendor/face.onnx", base).href,
              pixels,
            },
            [pixels.buffer],
          );
        });
        for (const f of faces) {
          const b = face(f, tile, W, H, +$("pad").value / 100, color());
          if (!b || masks.some((a) => a.type === "Face" && overlap(a, b) > 0.92 && a.w * a.h >= b.w * b.h))
            continue;
          const same = added.find((a) => overlap(a, b) > 0.7);
          if (same)
            Object.assign(
              same,
              box(
                { x: Math.min(b.x, same.x), y: Math.min(b.y, same.y) },
                { x: Math.max(b.x + b.w, same.x + same.w), y: Math.max(b.y + b.h, same.y + same.h) },
                W,
                H,
              ),
            );
          else added.push(b);
        }
      }
      const n = Math.min(added.length, limit - masks.length);
      if (n) {
        commit(masks.concat(added.slice(0, n)), masks.length);
        setMode("Select");
      }
      say(
        (n < added.length ? "Mask limit reached. " : "") +
          n +
          (n === 1 ? " new face mask." : " new face masks.") +
          " Check every face and add any missed boxes.",
        true,
      );
    } finally {
      worker?.terminate();
      URL.revokeObjectURL(workerURL);
    }
  }
  $("detect").onclick = () => task(detect);
  // Rasterize curves away from the original. Convert fractional coverage to
  // solid pixels before compositing. Bound scratch memory even for long strokes.
  function flatten(g) {
    const tile = document.createElement("canvas");
    const size = 1024;
    tile.width = tile.height = size;
    const ctx = tile.getContext("2d", { willReadFrequently: true });
    for (const m of masks) {
      if (!m.points && m.type !== "Oval") {
        paint(g, m);
        continue;
      }
      const rgb = parseInt(m.color.slice(1), 16);
      for (let y = m.y; y < m.y + m.h; y += size)
        for (let x = m.x; x < m.x + m.w; x += size) {
          const w = Math.min(size, m.x + m.w - x),
            h = Math.min(size, m.y + m.h - y);
          ctx.clearRect(0, 0, w, h);
          ctx.save();
          ctx.translate(-x, -y);
          paint(ctx, m);
          ctx.restore();
          const pixels = ctx.getImageData(0, 0, w, h),
            a = pixels.data;
          for (let i = 0; i < a.length; i += 4) {
            if (a[i + 3] === 0) continue;
            a[i] = rgb >> 16;
            a[i + 1] = (rgb >> 8) & 255;
            a[i + 2] = rgb & 255;
            a[i + 3] = 255;
          }
          ctx.putImageData(pixels, 0, 0);
          g.drawImage(tile, 0, 0, w, h, x, y, w, h);
        }
    }
    tile.width = tile.height = 1;
  }
  function reviewMode(on) {
    for (const el of [root.querySelector(".lm-bar"), $("tools"), $("controls")]) el.hidden = on;
    $("check").hidden = !on;
    $("ok").checked = false;
    $("download").disabled = true;
    setMode(on ? "Pan" : "Select");
    fitted = true;
    layout();
    render();
  }
  $("review").onclick = () =>
    task(async () => {
      if (!src || !masks.length) return;
      say("Preparing full-size preview…");
      const c = document.createElement("canvas"),
        type = "image/" + $("format").value;
      try {
        c.width = W;
        c.height = H;
        const g = c.getContext("2d", { alpha: false, willReadFrequently: true });
        g.fillStyle = "white";
        g.fillRect(0, 0, W, H);
        g.drawImage(src, 0, 0);
        flatten(g);
        const file = await new Promise((resolve) => c.toBlob(resolve, type, +$("quality").value / 100));
        if (!file || !file.size || file.type !== type)
          throw Error("Encoding unavailable. Try PNG or a smaller file.");
        const image = await createImageBitmap(file);
        if (image.width !== W || image.height !== H) {
          image.close();
          throw Error("Export dimensions changed. Try a smaller file.");
        }
        review = { file, image };
        txt(
          "details",
          W +
            " × " +
            H +
            " · " +
            $("format").value.toUpperCase() +
            " · " +
            Math.ceil(file.size / 1000) +
            " KB",
        );
        reviewMode(true);
        say("Previewing the encoded file. Confirm your review to enable download.");
      } finally {
        c.width = c.height = 1;
      }
    });
  $("ok").onchange = () => ($("download").disabled = !$("ok").checked);
  $("back").onclick = () => {
    review.image.close();
    review = null;
    reviewMode(false);
    say("Editing resumed. Review again after making changes.");
  };
  $("download").onclick = () => {
    if (!review || !$("ok").checked) return;
    const a = document.createElement("a"),
      url = URL.createObjectURL(review.file);
    a.href = url;
    a.download =
      "redacted." + { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[review.file.type];
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  demo();
})();
