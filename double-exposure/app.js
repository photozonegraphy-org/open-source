"use strict";
(() => {
  const $ = (k) => document.getElementById("dx-" + k),
    root = document.getElementById("lm"),
    all = (q) => Array.from(root.querySelectorAll(q)),
    screen = $("screen"),
    engine = exposureEngine();
  function status(t, error = false) {
    document.getElementById("lm-status").textContent = t;
    $("notice").hidden = !error;
    $("notice").textContent = error ? t : "";
  }
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  const fields = all(".tl-panel input,.tl-panel select");
  function read(e) {
    return e.type === "checkbox" ? e.checked : e.type === "range" ? +e.value : e.value;
  }
  const defaults = { strokes: [], swapped: false };
  for (const el of fields) defaults[el.id.slice(3)] = read(el);
  let s = defaults,
    photos = [],
    demo = false,
    undo = [],
    redo = [],
    last = "",
    pending = 0,
    drag = null,
    view = "result",
    tool = "move",
    busy = false,
    slot = 0;
  const item = (i) => photos[s.swapped ? 1 - i : i];
  function output() {
    const { width, height } = item(0).img;
    return engine.size(width, height, { full: 8192, large: 3840, medium: 2048, small: 1200 }[s.size]);
  }
  function drawStroke(ctx, stroke, w, h) {
    const size = (Math.min(w, h) * stroke.radius) / 100;
    ctx.save();
    ctx.globalAlpha = stroke.strength / 100;
    ctx.fillStyle = ctx.strokeStyle = stroke.show ? "white" : "black";
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = size;
    const [[x, y]] = stroke.points;
    ctx.beginPath();
    if (stroke.points.length === 1) {
      ctx.arc(x * w, y * h, size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(x * w, y * h);
      for (const [u, v] of stroke.points) ctx.lineTo(u * w, v * h);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Each strip uses full-image coordinates, including gradients and stroke widths.
  function makeMask(ctx, base, w, h, y, rows) {
    const kind = s.mask;
    if (kind === "light" || kind === "dark") {
      const im = base.getImageData(0, 0, w, rows);
      engine.tonal(im.data, kind === "light", s.mid, s.soft);
      for (let i = 0; i < im.data.length; i += 4) {
        im.data[i] = im.data[i + 1] = im.data[i + 2] = im.data[i + 3];
        im.data[i + 3] = 255;
      }
      ctx.putImageData(im, 0, 0);
    } else {
      if (kind === "all" || kind === "none") ctx.fillStyle = kind === "all" ? "white" : "black";
      else {
        const vertical = kind === "top" || kind === "bottom",
          rev = kind === "right" || kind === "bottom";
        const g = ctx.createLinearGradient(0, 0, vertical ? 0 : w, vertical ? h : 0);
        g.addColorStop(Math.max(0, (s.mid - s.soft / 2) / 100), rev ? "black" : "white");
        g.addColorStop(Math.min(1, (s.mid + s.soft / 2) / 100), rev ? "white" : "black");
        ctx.fillStyle = g;
      }
      ctx.fillRect(0, y, w, rows);
    }
    for (const stroke of s.strokes) drawStroke(ctx, stroke, w, h);
    if (drag?.stroke) drawStroke(ctx, drag.stroke, w, h);
  }
  function render(out, mode, rows) {
    const w = out.width,
      h = out.height,
      base = item(0).img,
      over = item(1)?.img;
    const g = out.getContext("2d"),
      m = canvas(w, rows),
      l = canvas(w, rows);
    const layer = l.getContext("2d", { willReadFrequently: true }),
      mask = m.getContext("2d", { willReadFrequently: true });
    function strip(y, len) {
      layer.setTransform(1, 0, 0, 1, 0, -y);
      layer.fillStyle = "#fff";
      layer.fillRect(0, y, w, len);
      layer.drawImage(base, 0, 0, w, h);
      g.drawImage(l, 0, 0, w, len, 0, y, w, len);
      if (mode === "base" || !over) return;
      const useMask = mode === "mask" || s.mask !== "all" || s.strokes.length || drag?.stroke;
      if (useMask) {
        mask.setTransform(1, 0, 0, 1, 0, -y);
        makeMask(mask, layer, w, h, y, len);
        if (mode === "mask") {
          g.drawImage(m, 0, 0, w, len, 0, y, w, len);
          return;
        }
      }
      if (s.gray) {
        const data = layer.getImageData(0, 0, w, len);
        engine.grade(data.data, 0, 0, 100);
        g.putImageData(data, 0, y);
      }
      layer.clearRect(0, y, w, len);
      const z = engine.coverage(w, h, over.width, over.height, s.angle, s.scale);
      layer.save();
      layer.translate((0.5 + s.x / 100) * w, (0.5 + s.y / 100) * h);
      layer.rotate((s.angle * Math.PI) / 180);
      layer.scale(s.flipX ? -z : z, s.flipY ? -z : z);
      layer.drawImage(over, -over.width / 2, -over.height / 2);
      layer.restore();
      if (useMask || s.ev || s.sat !== 100 || s.contrast !== 100) {
        const data = layer.getImageData(0, 0, w, len);
        if (s.ev || s.sat !== 100 || s.contrast !== 100) engine.grade(data.data, s.ev, s.sat, s.contrast);
        if (useMask) {
          const a = mask.getImageData(0, 0, w, len).data;
          for (let i = 0; i < a.length; i += 4) data.data[i + 3] *= a[i] / 255;
        }
        layer.putImageData(data, 0, 0);
      }
      g.save();
      g.globalCompositeOperation = s.mode;
      g.globalAlpha = s.opacity / 100;
      g.drawImage(l, 0, 0, w, len, 0, y, w, len);
      g.restore();
    }
    for (let y = 0; y < h; y += rows) strip(y, Math.min(rows, h - y));
    l.width = m.width = 0;
    if (mode === "compare") {
      const x = Math.round((w * s.split) / 100);
      g.save();
      g.beginPath();
      g.rect(0, 0, x, h);
      g.clip();
      g.fillStyle = "white";
      g.fillRect(0, 0, w, h);
      g.drawImage(base, 0, 0, w, h);
      g.restore();
      g.fillStyle = "white";
      g.fillRect(x - 1, 0, 2, h);
    }
  }
  function fit() {
    if (!item(0)) return;
    const k = Math.min($("stage").clientWidth / screen.width, $("stage").clientHeight / screen.height);
    screen.style.width = screen.width * k + "px";
    screen.style.height = screen.height * k + "px";
  }
  function preview() {
    pending = 0;
    if (!item(0)) return;
    const { width, height } = item(0).img;
    const [w, h] = engine.size(width, height, 1400);
    if (screen.width !== w || screen.height !== h) {
      screen.width = w;
      screen.height = h;
    }
    fit();
    render(screen, view, h);
  }
  function request() {
    if (!pending) pending = requestAnimationFrame(preview);
  }
  function pane(name) {
    for (const b of all("[data-pane]")) {
      const on = b.dataset.pane === name;
      b.setAttribute("aria-pressed", on);
      $(b.dataset.pane).hidden = !on;
    }
  }
  function sync() {
    const valid = photos.length === 2;
    for (const e of fields) {
      const k = e.id.slice(3);
      if (e.type === "checkbox") e.checked = s[k];
      else e.value = s[k];
      if (e.type === "range")
        $(k + "Out").textContent =
          k === "ev"
            ? (s.ev / 100).toFixed(2) + " EV"
            : Number(s[k].toFixed(2)) + (k === "angle" ? "°" : "%");
    }
    $("quality").parentElement.hidden = s.format === "png";
    for (const k of ["mid", "soft"]) $(k).parentElement.hidden = ["all", "none"].includes(s.mask);
    $("summary").textContent = valid
      ? output().join(" × ") + " px · " + s.format.toUpperCase()
      : "Choose two photos to export.";
    $("undo").disabled = !undo.length;
    $("redo").disabled = !redo.length;
    for (const id of ["swap", "export", "download", "cloud", "maskFile", "move", "brush", "hide", "reveal"])
      if ($(id)) $(id).disabled = !valid;
    $("clean").disabled = !s.strokes.length;
    $("empty").hidden = !!photos.length;
    screen.hidden = !photos.length;
    for (const b of all("[data-view]")) {
      b.disabled = !valid && b.dataset.view !== "base";
      b.setAttribute("aria-pressed", b.dataset.view === view);
    }
    for (const id of ["move", "hide", "reveal", "brush"]) {
      $(id).setAttribute("aria-pressed", id === "brush" ? tool !== "move" : tool === id);
    }
    screen.classList.toggle("paint", tool !== "move");
    if (tool === "move" || view === "base" || view === "compare") $("ring").hidden = true;
    $("label").hidden = !photos.length;
    $("label").textContent =
      view === "compare"
        ? "Original / Result"
        : view === "base"
          ? "Base photo"
          : view === "mask"
            ? "Mask"
            : tool === "move"
              ? "Composite"
              : tool === "hide"
                ? "Hide overlay"
                : "Reveal overlay";
    $("tip").textContent = !valid
      ? "Select two pictures, or add one at a time. You can also drop or paste photos."
      : view === "compare"
        ? "Drag to compare your photos."
        : tool === "move"
          ? "Drag to position the overlay. Click a thumbnail to replace an image."
          : "Paint on the photo to " + tool + " the overlay. Use Undo to remove the last stroke.";
  }
  function thumbs() {
    for (let i = 0; i < 2; i++) {
      const c = $("thumb" + i),
        g = c.getContext("2d"),
        v = item(i);
      g.clearRect(0, 0, c.width, c.height);
      $("name" + i).textContent = v?.name || "Choose photo";
      if (v) {
        const im = v.img,
          z = Math.min(c.width / im.width, c.height / im.height);
        g.drawImage(
          im,
          (c.width - im.width * z) / 2,
          (c.height - im.height * z) / 2,
          im.width * z,
          im.height * z,
        );
      }
    }
    document.getElementById("lm-name").textContent = item(0)?.name || "No photo";
    document.getElementById("lm-detail").textContent = photos.length
      ? item(0).img.width + " × " + item(0).img.height + " px · " + photos.length + " / 2"
      : "";
  }
  function apply(next) {
    const swap = next.swapped !== s.swapped;
    s = next;
    if (swap) thumbs();
    sync();
    request();
  }
  function edit(changes, key = "") {
    if (!key || key !== last) {
      undo.push(s);
      if (undo.length > 50) undo.shift();
    }
    redo = [];
    last = key;
    apply({ ...s, ...changes });
  }
  function mode(t) {
    tool = t;
    if (view !== "mask" || t === "move") view = "result";
    sync();
    request();
  }
  function display(next) {
    view = next;
    sync();
    request();
  }
  function lock(b) {
    busy = b;
    $("loading").hidden = !b;
    $("loading").textContent = b ? "Processing…" : "";
    root.setAttribute("aria-busy", String(b));
    for (const el of all(".lm-bar,.tl-grid")) el.inert = b;
  }
  function replace(list, example = false, keep = false) {
    const prev = photos;
    photos = list;
    demo = example;
    for (const v of prev) if (!list.includes(v)) v.img.close?.();
    drag = null;
    last = "";
    undo = [];
    redo = [];
    tool = "move";
    view = photos.length === 2 ? "result" : "base";
    s = keep ? { ...s, swapped: false } : defaults;
    if (!photos.length) {
      screen.width = 1;
      screen.height = 1;
    }
    thumbs();
    sync();
    preview();
    pane("blend");
  }
  async function decode(f) {
    if (!f.size || f.size > 100000000) throw Error("Use a nonempty image up to 100 MB.");
    if (!/^image\/(jpeg|png|webp|avif)$/i.test(f.type) && !/[.](jpe?g|jfif|webp|png|avif)$/i.test(f.name))
      throw Error("Use JPEG, PNG, WebP or AVIF. Convert HEIC or RAW with Image Converter first.");
    let img;
    try {
      img = await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(f);
    } catch {
      throw Error("Cannot decode " + f.name + ". Try a JPEG or PNG.");
    }
    if (img.width * img.height > 48e6 || Math.max(img.width, img.height) > 16384) {
      img.close?.();
      throw Error("Photo too large. Use at most 48 MP and 16,384 px per side.");
    }
    return { img, name: f.name };
  }
  async function open(files, index) {
    if (!files.length || busy) return;
    if (files.length > 2) {
      status("Choose only one or two photos at a time.", true);
      return;
    }
    lock(true);
    const loaded = [];
    try {
      for (const f of files) {
        status("Opening " + f.name + "…");
        loaded.push(await decode(f));
      }
      if (loaded.length === 2 || !photos.length || index === 2) replace(loaded);
      else if (index === 1) replace([item(0), loaded[0]], false, photos.length === 2);
      else replace([loaded[0], item(1)].filter(Boolean));
      status(
        photos.length === 1
          ? "Base loaded. Choose Add overlay or paste a second image."
          : "Photos opened. Editing history starts with this pair.",
      );
    } catch (e) {
      for (const v of loaded) if (!photos.includes(v)) v.img.close?.();
      status(e.message || "Image could not be opened.", true);
    } finally {
      lock(false);
    }
  }

  function choose(i) {
    slot = i;
    $("file").click();
  }
  function on(id, fn) {
    $(id).onclick = fn;
  }
  on("open", () => choose(2));
  on("choose", () => choose(2));
  on("add", () => choose(1));
  for (let i = 0; i < 2; i++) on("slot" + i, () => choose(i));
  $("file").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    open(files, slot);
  };
  function receive(files, node) {
    const tile = node.closest?.("#dx-slot0,#dx-slot1");
    open([...files], tile ? Number(tile.id.slice(-1)) : demo || !photos.length ? 2 : 1);
  }
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    receive(e.dataTransfer.files, e.target);
  };
  document.addEventListener("paste", (e) => {
    if (
      e.defaultPrevented ||
      !e.clipboardData?.files.length ||
      e.target.closest?.('textarea,[contenteditable="true"],input:not([type=range])')
    )
      return;
    e.preventDefault();
    receive(e.clipboardData.files, root);
  });
  function example() {
    replace(
      exposureExample().map((img, i) => ({ img, name: i ? "Sunset ridge" : "Profile" })),
      true,
    );
    status("Illustrated example · Open photos to start with your own pictures.");
  }
  on("demo", example);
  on("clear", () => {
    replace([]);
    status("Cleared. Choose or drop a photo.");
  });
  on("swap", () => {
    edit({ swapped: !s.swapped });
    display("result");
  });
  on("undo", () => {
    if (undo.length) {
      redo.push(s);
      last = "";
      apply(undo.pop());
    }
  });
  on("redo", () => {
    if (redo.length) {
      undo.push(s);
      last = "";
      apply(redo.pop());
    }
  });
  on("reset", () => {
    edit(defaults);
    mode("move");
  });
  for (const b of all("[data-pane]"))
    b.onclick = () => {
      pane(b.dataset.pane);
      if (b.dataset.pane === "place") mode("move");
    };
  for (const b of all("[data-view]")) b.onclick = () => display(b.dataset.view);
  for (const b of all("[data-look]"))
    b.onclick = () => {
      edit(
        [
          {
            mode: "screen",
            opacity: 100,
            mask: "dark",
            mid: 60,
            soft: 64,
            gray: true,
            sat: 110,
            contrast: 110,
            ev: 0,
          },
          { mode: "lighter", opacity: 57, mask: "all", gray: false, sat: 75, contrast: 85, ev: -35 },
          { mode: "multiply", opacity: 80, mask: "all", gray: false, sat: 70, contrast: 115, ev: 28 },
        ][+b.dataset.look],
      );
      display("result");
    };
  for (const el of fields) {
    const k = el.id.slice(3);
    el.oninput = () => {
      if (k === "split") view = "compare";
      else if (["mask", "mid", "soft", "radius", "strength"].includes(k)) {
        if (view !== "mask") view = "result";
      } else if (!["size", "format", "quality"].includes(k)) view = "result";
      edit({ [k]: read(el) }, k);
    };
    el.onchange = () => (last = "");
  }
  on("move", () => mode("move"));
  on("brush", () => {
    mode("hide");
    pane("paint");
  });
  on("hide", () => mode("hide"));
  on("reveal", () => mode("reveal"));
  on("clean", () => edit({ strokes: [] }));
  on("align", () => {
    edit({ angle: 0, scale: 100, x: 0, y: 0, flipX: false, flipY: false });
    mode("move");
  });
  function point(e) {
    const r = screen.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }
  screen.onpointerdown = (e) => {
    if (photos.length < 2 || drag || view === "base" || e.button !== 0) return;
    const [x, y] = point(e);
    screen.setPointerCapture(e.pointerId);
    drag = { x, y, state: s, id: e.pointerId };
    if (view === "compare") apply({ ...s, split: Math.round(x * 100) });
    else if (tool !== "move") {
      drag.stroke = { points: [[x, y]], show: tool === "reveal", radius: s.radius, strength: s.strength };
      request();
    } else if (view === "mask") display("result");
  };
  screen.onpointerleave = () => ($("ring").hidden = true);
  screen.onpointermove = (e) => {
    const circle = $("ring");
    circle.hidden = tool === "move" || view === "base" || view === "compare" || !item(1);
    if (!circle.hidden) {
      const r = screen.getBoundingClientRect(),
        stage = $("stage").getBoundingClientRect();
      circle.style.left = e.clientX - stage.left + "px";
      circle.style.top = e.clientY - stage.top + "px";
      circle.style.width = circle.style.height = (Math.min(r.width, r.height) * s.radius) / 100 + "px";
    }
    if (drag?.id !== e.pointerId) return;
    const [x, y] = point(e);
    if (drag.stroke) {
      drag.stroke.points.push([x, y]);
      request();
    } else if (view === "compare") apply({ ...s, split: clamp(Math.round(x * 100), 0, 100) });
    else
      apply({
        ...s,
        x: clamp(drag.state.x + 100 * (x - drag.x), -100, 100),
        y: clamp(drag.state.y + 100 * (y - drag.y), -100, 100),
      });
  };
  function finish(cancel) {
    if (!drag) return;
    const { stroke, state } = drag;
    drag = null;
    if (cancel) {
      apply(state);
      return;
    }
    if (stroke) edit({ strokes: [...s.strokes, stroke] });
    else if (s !== state) {
      const next = s;
      s = state;
      edit(next);
    }
  }
  screen.onpointerup = () => finish(false);
  screen.onpointercancel = () => finish(true);
  screen.onlostpointercapture = () => finish(true);
  screen.onkeydown = (e) => {
    if (!item(1)) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!d) return;
    e.preventDefault();
    mode("move");
    const step = e.shiftKey ? 1000 : 100;
    edit({
      x: clamp(s.x + (d[0] * step) / item(0).img.width, -100, 100),
      y: clamp(s.y + (d[1] * step) / item(0).img.height, -100, 100),
    });
  };
  function expand(on) {
    root.classList.toggle("lm-big", on);
    $("full").textContent = on ? "Close" : "Expand";
  }
  on("full", () => expand(!root.classList.contains("lm-big")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      finish(true);
      expand(false);
    }
  });
  new ResizeObserver(fit).observe($("stage"));
  async function save(kind) {
    if (busy || !item(1)) return;
    let c;
    lock(true);
    status("Rendering…");
    try {
      await new Promise((r) => setTimeout(r, 30));
      const [w, h] = output(),
        format = kind === "mask" ? "png" : s.format,
        mime = "image/" + format;
      c = canvas(w, h);
      render(c, kind, Math.min(512, h));
      const blob = await new Promise((r) => c.toBlob(r, mime, s.quality / 100));
      if (!blob || blob.type !== mime) throw Error("Cannot encode this format or size. Try a smaller PNG.");
      const name =
        "double-exposure" + (kind === "mask" ? "-mask" : "") + "." + (format === "jpeg" ? "jpg" : format);
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud is unavailable. Download a local copy.");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Double Exposure Studio" });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
      status(kind === "cloud" ? "Sent to Save to Cloud." : "Ready · " + name + " · " + w + " × " + h + " px");
    } catch (e) {
      status(e.message || "Could not export. Try a smaller size.");
    } finally {
      if (c) c.width = 0;
      lock(false);
    }
  }
  on("export", () => {
    pane("save");
    $("save").scrollIntoView({ block: "nearest" });
  });
  on("download", () => save("result"));
  on("maskFile", () => save("mask"));
  if ($("cloud")) on("cloud", () => save("cloud"));
  example();
  lock(false);
})();
