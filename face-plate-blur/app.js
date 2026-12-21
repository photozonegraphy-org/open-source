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
  let crop = null,
    turn = 0,
    effect = "solid",
    preview = null,
    previous = null,
    styleStart = null;
  const style = () => ({
    effect,
    opacity: +$("opacity").value,
    density: +$("density").value,
    color: color(),
  });
  function meter() {
    const { n, total, percent } = Privacy.score(masks);
    txt("score", total ? percent + "%" : "—");
    $("meter").value = percent || 0;
    $("rating").classList.toggle("partial", n < total);
    txt(
      "note",
      total
        ? n +
            " of " +
            total +
            " masks replace the original pixels. " +
            (n < total ? "Use Make all solid for sensitive details." : "Check every edge before sharing.")
        : "Draw masks or run a local scan.",
    );
  }
  function styles() {
    const m = current();
    if (m) {
      effect = m.effect;
      $("density").value = m.density;
      $("opacity").value = m.opacity;
    }
    txt(
      "target",
      m
        ? "Editing mask " + (selected + 1) + " and the style for new masks."
        : "Choose a style for new masks.",
    );
    for (const el of root.querySelectorAll("[data-effect]"))
      el.setAttribute("aria-pressed", el.dataset.effect === effect);
    $("soft").hidden = effect === "solid";
    $("swatches").hidden = effect !== "solid";
    $("metric").hidden = !m || effect === "solid";
    txt("kind", effect === "blur" ? "Blur density" : "Block size");
    txt("densityout", $("density").value + " px");
    txt("opacityout", $("opacity").value + "%");
    $("secure").disabled = !masks.some((m) => m.effect !== "solid");
    meter();
  }
  for (const b of root.querySelectorAll("[data-effect]"))
    b.onclick = () => {
      effect = b.dataset.effect;
      if (current()) replace({ ...current(), ...style() });
      else styles();
    };
  for (const id of ["opacity", "density"]) {
    $(id).oninput = () => {
      if (current()) {
        styleStart ??= state();
        masks = masks.slice();
        masks[selected] = { ...current(), ...style() };
      }
      styles();
      draw();
    };
    $(id).onchange = () => {
      if (styleStart) {
        remember(styleStart);
        styleStart = null;
        sync();
      }
    };
  }
  $("secure").onclick = () => {
    effect = "solid";
    commit(
      masks.map((m) => ({ ...m, effect: "solid", opacity: 100 })),
      selected,
    );
  };
  $("new").onclick = () => {
    selected = -1;
    setMode("Rectangle");
    sync();
  };
  $("all").onclick = () =>
    commit(
      masks.map((m) => ({ ...m, ...style() })),
      selected,
    );
  function updateCrop() {
    for (const id of ["turn", "mirror", "limit", "crop", "full"]) $(id).disabled = !src;
    $("cropfields").hidden = !src;
    if (!src) {
      txt("sizeinfo", "");
      return;
    }
    for (const k of "xywh") {
      const v = $("c" + k);
      v.value = crop[k];
      v.min = "xy".includes(k) ? 0 : 1;
      v.max = { x: W - crop.w, y: H - crop.h, w: W - crop.x, h: H - crop.y }[k];
    }
    const size = Privacy.frame(crop, +$("limit").value, turn);
    txt("sizeinfo", size.w + " × " + size.h + " px · " + turn * 90 + "°");
  }
  $("limit").oninput = () => {
    if (src && $("limit").validity.valid) updateCrop();
  };
  $("limit").onchange = () => {
    if (!$("limit").validity.valid) $("limit").value = "";
    updateCrop();
  };
  $("turn").onclick = () => {
    remember(state());
    turn = (turn + 1) % 4;
    updateCrop();
    sync();
  };
  $("crop").onclick = () => setMode("Crop");
  $("full").onclick = () => {
    remember(state());
    crop = { x: 0, y: 0, w: W, h: H };
    sync();
  };
  for (const k of "xywh")
    $("c" + k).onchange = (e) => {
      const el = e.target;
      if (el.value !== "") {
        remember(state());
        crop = { ...crop, [k]: clamp(Math.round(+el.value), +el.min, +el.max) };
      }
      sync();
    };
  let measured = null;
  function editingImage() {
    if (!masks.length) return src;
    if (masks !== previous) {
      if (preview) preview.width = 1;
      preview = Privacy.raster(src, { x: 0, y: 0, w: W, h: H }, masks, 1850);
      previous = masks;
      measured = null;
    }
    const target = current();
    if (!drag && target && target.effect !== "solid" && target !== measured) {
      const value = Privacy.detail(src, preview, target);
      txt("loss", value == null ? "Too little detail to measure" : value + "%");
      measured = target;
    }
    return preview;
  }
  function cropOutline(g) {
    const { x, y, w, h } = crop;
    if (w === W && h === H) return;
    g.fillStyle = "rgba(8,20,34,.67)";
    g.beginPath();
    g.rect(0, 0, W, H);
    g.rect(x, y, w, h);
    g.fill("evenodd");
    g.lineWidth = 2 / scale;
    g.strokeStyle = "#fff";
    g.strokeRect(x, y, w, h);
  }

  const state = () => ({ masks, selected, crop, turn });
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
    ({ masks, selected, crop, turn } = from.pop());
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
    g.drawImage(review?.image || editingImage(), 0, 0, W, H);
    if (!review) cropOutline(g);
    g.restore();
    const m = current();
    if (!review && m && mode !== "Pan" && mode !== "Crop") {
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
    measured = null;
    $("empty").hidden = !!src;
    styles();
    updateCrop();
    $("review2").disabled = $("review").disabled = !masks.length;
    $("undo").disabled = !undo.length;
    $("redo").disabled = !redo.length;
    $("delete").disabled = !m;
    $("all").disabled = !masks.length;
    $("plates").disabled = $("detect").disabled = $("center").disabled = !src || masks.length >= limit;
    $("clear").disabled = !src;
    $("list").replaceChildren(
      new Option("No selection", "-1"),
      ...masks.map(
        (r, i) => new Option(i + 1 + " · " + r.type + " · " + r.effect + " · " + r.w + " × " + r.h, i),
      ),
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
            : mode === "Crop"
              ? "Drag around the area to keep."
              : mode === "Brush"
                ? "Drag to paint a mask."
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
      ...style(),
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
      if (mode !== "Crop" && masks.length >= limit) return say("200 masks reached.", true);
      selected = mode === "Crop" ? -1 : masks.length;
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
    if (kind === "Crop") {
      if (Math.abs(dx) >= 3 && Math.abs(dy) >= 3) {
        crop = box(a, p, W, H);
        drag.changed = true;
        draw();
      }
      return;
    }
    if (kind === "Move") next = move(m, dx / scale, dy / scale, W, H);
    else if (kind === "Resize") next = { ...m, ...box(a.opposite, p, W, H) };
    else if (kind === "Brush") {
      if (pts.length === 6000) say("Stroke limit reached. Release and start another stroke.", true);
      if (pts.length < 6000) pts.push({ x: clamp(p.x, 0, W), y: clamp(p.y, 0, H) });
      next = { ...marker(pts, +$("size").value / 2, W, H, ink), ...style() };
    } else {
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2 && !drag.changed) return;
      next = { ...box(a, p, W, H), ...style(), type: kind };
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
      ({ masks, selected, crop, turn } = drag.before);
    } else if (drag.changed) remember(drag.before);
    else if (!current()) selected = masks.findLastIndex((m) => hits(m, drag.a));
    if (drag.kind === "Crop" && drag.changed) setMode("Select");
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
    const image = Privacy.canvas(1440, 900),
      g = image.getContext("2d");
    const box = (x, y, w, h, c, r = 0) => {
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fill();
    };
    const disk = (x, y, r, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    };
    const shape = (points, c) => {
      g.fillStyle = c;
      g.beginPath();
      for (const pt of points) g.lineTo(...pt);
      g.closePath();
      g.fill();
    };
    const sky = g.createLinearGradient(0, 0, 0, 650);
    sky.addColorStop(0, "#79b7da");
    sky.addColorStop(1, "#ffead7");
    box(0, 0, 1440, 900, sky);
    disk(1140, 154, 81, "#fff4ce");
    for (let j = 0; j < 3; j++) {
      const points = [[0, 610]];
      for (let i = -1; i < 18; i++)
        points.push([i * 90, 287 + Math.sin(i * 0.86 + j) * 75 + Math.cos(i * 1.92) * 44 + 83 * j]);
      shape([...points, [1440, 630]], ["#7296ad", "#48768b", "#244e62"][j]);
    }
    box(0, 550, 1440, 350, "#485662");
    box(0, 574, 1440, 13, "#e8b86d");
    for (let i = 0; i < 5; i++) box(i * 320, 825, 236, 13, "#d6dadc");
    box(142, 744, 1110, 42, "#233645", 21);
    const ink = "#142b3c",
      body = "#1e968b";
    for (const x of [336, 895]) {
      box(x, 550, 136, 222, ink, 30);
      box(x, 672, 136, 23, "#0d2232");
    }
    shape(
      [
        [326, 489],
        [425, 240],
        [488, 218],
        [890, 218],
        [950, 245],
        [1034, 489],
      ],
      body,
    );
    shape(
      [
        [374, 455],
        [454, 253],
        [923, 253],
        [985, 455],
      ],
      ink,
    );
    shape(
      [
        [410, 439],
        [480, 269],
        [894, 269],
        [945, 439],
      ],
      "#486477",
    );
    shape(
      [
        [410, 439],
        [480, 269],
        [765, 269],
        [590, 439],
      ],
      "#638398",
    );
    for (const x of [263, 991]) box(x, 396, 114, 50, body, 19);
    box(300, 435, 765, 275, body, 62);
    box(322, 466, 720, 10, "#61cbbb", 4);
    box(328, 506, 710, 111, ink, 31);
    for (const x of [393, 968]) {
      disk(x, 561, 47, "#c8dce3");
      disk(x, 561, 33, "#fff6ce");
    }
    for (let i = 0; i < 4; i++) box(495, 525 + i * 22, 372, 6, "#536879", 3);
    box(298, 643, 769, 78, "#243746", 21);
    box(509, 609, 348, 91, "#fefefe", 10);
    g.fillStyle = ink;
    g.font = "bold 60px Arial";
    g.textAlign = "center";
    g.fillText("PZG 4827", 683, 674);
    for (const x of [1117, 1204]) {
      box(x, 716, 76, 53, ink, 12);
      box(x - 9, 742, 91, 27, "#f6f9ed", 7);
    }
    box(1103, 514, 183, 218, "#263950", 25);
    box(1181, 627, 20, 116, "#485662");
    box(1065, 341, 266, 208, "#df6b36", 66);
    box(1109, 311, 177, 234, "#f8a34d", 45);
    box(1179, 328, 9, 213, "#eb7437");
    box(1151, 268, 87, 84, "#c67c50", 23);
    disk(1191, 225, 95, "#462b2b");
    box(1115, 175, 151, 143, "#e9a774", 59);
    for (const x of [1156, 1223]) disk(x, 238, 7, ink);
    box(1179, 277, 34, 6, "#8b4936", 3);
    box(1098, 141, 179, 68, "#12344a", 31);
    box(1068, 190, 213, 20, "#18667b", 9);
    return {
      image,
      masks: [
        [503, 603, 360, 104, "Plate"],
        [1099, 144, 183, 190, "Face"],
      ].map(([x, y, w, h, type]) => ({
        x,
        y,
        w,
        h,
        type,
        effect: "solid",
        color: "#000000",
        opacity: 100,
        density: 32,
      })),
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
    crop = { x: 0, y: 0, w: W, h: H };
    turn = 0;
    effect = "solid";
    styleStart = null;
    if (preview) preview.width = 1;
    previous = preview = null;
    $("limit").value = "";
    $("mirror").checked = false;
    $("opacity").value = 100;
    $("density").value = 32;
    $("color").value = "#000000";
    selected = demo ? 0 : -1;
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
        ? "Sample scene. Select a mask to try blur or pixelation, or open your own photo."
        : image
          ? "Drag to cover private details or try a local scan."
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
    install(x.image, "Sample street", x.masks, true);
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
          if (
            !b ||
            masks.some(
              (a) =>
                a.type === "Face" &&
                a.x <= b.x &&
                a.y <= b.y &&
                a.x + a.w >= b.x + b.w &&
                a.y + a.h >= b.y + b.h,
            )
          )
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
          else added.push({ ...b, ...style() });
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
  async function plates() {
    const url = URL.createObjectURL(
      new Blob(["(" + window.plateWorker.toString() + ")()"], { type: "text/javascript" }),
    );
    let worker;
    try {
      worker = new Worker(url);
      const list = tiles(W, H, $("detail").checked),
        added = [];
      for (const [i, tile] of list.entries()) {
        say("Finding possible plate text · " + (i + 1) + " of " + list.length);
        const f = Math.min(1, 1200 / Math.max(tile.w, tile.h));
        const c = Privacy.canvas(Math.max(1, Math.round(tile.w * f)), Math.max(1, Math.round(tile.h * f)));
        const g = c.getContext("2d");
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(src, tile.x, tile.y, tile.w, tile.h, 0, 0, c.width, c.height);
        const image = await createImageBitmap(c);
        c.width = 1;
        const lines = await new Promise((resolve, reject) => {
          const fail = () => {
            clearTimeout(timer);
            reject(Error("Plate text scan unavailable. Draw covers by hand or retry."));
          };
          const timer = setTimeout(fail, 60000);
          worker.onerror = fail;
          worker.onmessage = ({ data }) => {
            clearTimeout(timer);
            if (data.lines) resolve(data.lines);
            else fail();
          };
          worker.postMessage({ root: base.href, image }, [image]);
        });
        for (const line of lines) {
          const m = Privacy.plate(line, tile, W, H, +$("pad").value / 100);
          if (
            m.w < 1 ||
            m.h < 1 ||
            masks.some(
              (a) =>
                a.type === "Plate / text" &&
                a.x <= m.x &&
                a.y <= m.y &&
                a.x + a.w >= m.x + m.w &&
                a.y + a.h >= m.y + m.h,
            )
          )
            continue;
          const same = added.find((a) => overlap(a, m) > 0.6);
          if (same)
            Object.assign(
              same,
              box(
                { x: Math.min(m.x, same.x), y: Math.min(m.y, same.y) },
                { x: Math.max(m.x + m.w, same.x + same.w), y: Math.max(m.y + m.h, same.y + same.h) },
                W,
                H,
              ),
            );
          else added.push({ ...m, ...style(), type: "Plate / text" });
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
          " possible plate or text regions added. Check for missed plates and unrelated signs.",
        true,
      );
    } finally {
      worker?.terminate();
      URL.revokeObjectURL(url);
    }
  }
  $("plates").onclick = () => task(plates);
  function reviewMode(on) {
    for (const el of [root.querySelector(".lm-bar"), $("tools"), $("controls")]) el.hidden = on;
    $("check").hidden = !on;
    $("ok").checked = false;
    $("download").disabled = true;
    setMode(on ? "Pan" : "Select");
    fitted = true;
    layout();
    render();
    if (innerWidth <= 930) $("stage").scrollIntoView({ block: "center" });
  }
  $("review2").onclick = $("review").onclick = () =>
    task(async () => {
      if (!src || !masks.length || review) return;
      if (!masks.some((m) => Privacy.portion(m, crop)))
        return say("No mask intersects this crop. Check the crop or draw a new mask.", true);
      say("Encoding the masked pixels…");
      const type = "image/" + $("format").value;
      let raw, out;
      try {
        raw = Privacy.raster(src, crop, masks);
        out = Privacy.output(raw, crop, +$("limit").value, turn, $("mirror").checked);
        if (raw !== out) raw.width = 1;
        const file = await new Promise((resolve) => out.toBlob(resolve, type, +$("quality").value / 100));
        if (!file || !file.size || file.type !== type)
          throw Error("Encoding unavailable. Try PNG or a smaller file.");
        const image = await createImageBitmap(file);
        if (image.width !== out.width || image.height !== out.height) {
          image.close();
          throw Error("Invalid output size.");
        }
        review = { file, image, W, H };
        W = image.width;
        H = image.height;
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
        const risk = masks.some((m) => m.effect !== "solid");
        $("accept").checked = false;
        $("risk").hidden = !risk;
        reviewMode(true);
        say(
          risk
            ? "Blur and pixelation can reveal details. Return to editing to make all masks solid."
            : "Review the encoded image at 100% before downloading.",
          risk,
        );
      } finally {
        if (raw) raw.width = 1;
        if (out) out.width = 1;
      }
    });
  $("ok").onchange = $("accept").onchange = () =>
    ($("download").disabled = !$("ok").checked || (!$("risk").hidden && !$("accept").checked));
  $("back").onclick = () => {
    W = review.W;
    H = review.H;
    review.image.close();
    review = null;
    reviewMode(false);
    say("Editing resumed. Review again after making changes.");
  };
  $("download").onclick = () => {
    if (!review || $("download").disabled || !$("ok").checked) return;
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
