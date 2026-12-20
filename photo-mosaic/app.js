"use strict";
(() => {
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("mo-" + id),
    all = (q) => [...root.querySelectorAll(q)],
    E = mosaicEngine();
  const screen = $("screen"),
    status = (s) => (document.getElementById("lm-status").textContent = s),
    clamp = (x, l, h) => Math.max(l, Math.min(x, h));
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  function sample(img, n, m) {
    const g = canvas(n * 2, m * 2).getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, n * 2, m * 2);
    return E.signatures(g.getImageData(0, 0, n * 2, m * 2).data, n, m);
  }
  function tile(img, name) {
    return { img, name, sig: sample(img, 1, 1) };
  }
  const examples = Array.from({ length: 108 }, (_, i) => tile(landscape(i), "Hills " + (i + 1)));
  let tiles = examples,
    source,
    subjectName,
    n,
    m,
    target,
    layout,
    selected = -1,
    view = "result",
    zoom = 1,
    dx = 0,
    dy = 0,
    drag,
    box,
    frame,
    dirty = true,
    busy = false,
    cancel = false;
  const controls = all(".tl-panel input,.tl-panel select").filter((x) => x !== $("action"));
  const defaults = { seed: 321, pins: {} };
  for (const e of controls) defaults[e.id.slice(3)] = read(e);
  function read(e) {
    return e.type === "checkbox" ? e.checked : e.type === "range" ? +e.value : e.value;
  }
  let s = { ...defaults },
    undo = [],
    redo = [],
    last = "";
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function commit(next, key = "") {
    if (equal(s, next)) return;
    if (!key || last !== key) {
      undo.push(s);
      if (undo.length > 50) undo.shift();
    }
    redo = [];
    last = key;
    apply(next);
  }
  function apply(next) {
    if (next.cells !== s.cells) {
      target = null;
      selected = -1;
    }
    if (["cells", "noise", "detail", "variety", "avoid", "seed", "pins"].some((k) => s[k] !== next[k]))
      dirty = true;
    s = next;
    sync();
    request();
  }
  function pane(id) {
    for (const el of all("[data-pane]")) {
      const on = el.dataset.pane === id;
      el.setAttribute("aria-pressed", on);
      $(el.dataset.pane).hidden = !on;
    }
  }
  function setView(id) {
    view = id;
    sync();
    for (const el of all("[data-view]")) el.setAttribute("aria-pressed", id === el.dataset.view);
    request();
  }
  function output() {
    return E.size(source.width, source.height, { s: 1200, m: 2400, l: 4000, xl: 6000, xxl: 8192 }[s.size]);
  }
  function sync() {
    for (const e of controls) {
      const k = e.id.slice(3);
      if (e.type === "checkbox") e.checked = s[k];
      else e.value = s[k];
      if (e.type === "range") $(k + "Out").textContent = s[k] + (k === "cells" ? "" : "%");
    }
    $("quality").parentElement.hidden = s.format === "png";
    $("undo").disabled = !undo.length;
    $("redo").disabled = !redo.length;
    $("mix").disabled = !source || !s.noise || tiles.length < 2;
    $("tip").textContent = !source
      ? "Open a photo to begin."
      : view === "source"
        ? "Choose Mosaic to select individual cells."
        : view === "split"
          ? "Drag the divider to compare the original and the mosaic."
          : "Click a tile to replace it. Zoom in to see the individual photos.";
    $("cancel").hidden = !busy;
    for (const k of ["download", "cloud", "csv", "export"]) if ($(k)) $(k).disabled = !source;
    $("label").textContent = source
      ? { source: "Original", split: "Original  /  Mosaic", result: "Mosaic" }[view] +
        " · " +
        Math.round(zoom * 100) +
        "%"
      : "Open a photo to begin";
    $("count").textContent = tiles.length + " " + (tiles === examples ? "sample tiles" : "photo tiles");
    document.getElementById("lm-name").textContent = subjectName || "No photo";
    document.getElementById("lm-detail").textContent = source
      ? source.width + " × " + source.height + " px"
      : "";
    if (source) {
      const [w, h] = output(),
        dpi = { high: 300, medium: 240, poster: 150 }[s.dpi];
      $("summary").textContent = w + " × " + h + " px · " + s.format.toUpperCase();
      $("print").textContent =
        (w / dpi).toFixed(1) +
        " × " +
        (h / dpi).toFixed(1) +
        " in · " +
        ((w * 2.54) / dpi).toFixed(1) +
        " × " +
        ((h * 2.54) / dpi).toFixed(1) +
        " cm";
    } else $("summary").textContent = $("print").textContent = $("stats").textContent = "";
  }
  function inspect() {
    const id = selected >= 0 ? layout.ids[selected] : -1,
      pinned = s.pins[selected] !== undefined;
    $("selected").textContent =
      id < 0
        ? "Select a cell on the mosaic"
        : "Row " +
          (1 + Math.floor(selected / n)) +
          " · Column " +
          (1 + (selected % n)) +
          (pinned ? " · Pinned" : "");
    $("inspect").textContent =
      id < 0
        ? "Then choose its replacement below."
        : tiles[id].name + " · used " + layout.uses[id] + " times";
    $("release").disabled = !pinned;
    $("releaseAll").disabled = !Object.keys(s.pins).length;
    for (const el of $("thumbs").children) el.setAttribute("aria-pressed", +el.dataset.index === id);
  }
  function library() {
    $("thumbs").replaceChildren();
    tiles.forEach(({ img, name }, i) => {
      const b = document.createElement("button");
      b.dataset.index = i;
      b.title = name;
      b.setAttribute("aria-label", i + 1 + " · " + name);
      b.append(img);
      $("thumbs").append(b);
    });
    $("action").value = "pick";
    $("action").querySelector('[value="delete"]').disabled = tiles === examples;
    $("rail").replaceChildren(
      ...tiles.slice(0, 16).map(({ img }) => {
        const c = canvas(72, 72);
        c.getContext("2d").drawImage(img, 0, 0, 72, 72);
        return c;
      }),
    );
  }
  function arrange() {
    if (!source || !dirty) return;
    [n, m] = E.grid(source.width, source.height, s.cells);
    if (!target) target = sample(source, n, m);
    const data = new Float32Array(tiles.length * 7);
    tiles.forEach((t, i) => data.set(t.sig, i * 7));
    layout = E.plan(n, m, target, data, s);
    $("stats").textContent =
      n +
      " × " +
      m +
      " · " +
      (n * m).toLocaleString() +
      " cells · " +
      layout.uses.filter((x) => x > 0).length +
      " of " +
      tiles.length +
      " tiles used";
    dirty = false;
    inspect();
  }
  function paint(g, x, y, w, h, preview) {
    g.save();
    g.fillStyle = s.paper;
    g.fillRect(x, y, w, h);
    const cw = w / n,
      ch = h / m,
      pad = s.gap / 200;
    const first = (v, d) => (preview ? Math.max(0, Math.floor(-v / d)) : 0);
    const end = (z, v, d, len) => (preview ? Math.min(len, Math.ceil((z - v) / d)) : len);
    for (let j = first(y, ch); j < end(g.canvas.height, y, ch, m); j++)
      for (let i = first(x, cw); i < end(g.canvas.width, x, cw, n); i++) {
        const k = j * n + i,
          t = tiles[layout.ids[k]].img;
        const left = Math.round(x + cw * (i + pad)),
          top = Math.round(y + ch * (j + pad)),
          tw = Math.round(x + cw * (i + 1 - pad)) - left,
          th = Math.round(y + ch * (j + 1 - pad)) - top;
        if (tw <= 0 || th <= 0) continue;
        if (s.shape !== "square") {
          g.save();
          g.beginPath();
          if (s.shape === "circle") g.arc(left + tw / 2, top + th / 2, Math.min(tw, th) / 2, 0, Math.PI * 2);
          else if (s.shape === "diamond") {
            g.moveTo(left + tw / 2, top);
            g.lineTo(left + tw, top + th / 2);
            g.lineTo(left + tw / 2, top + th);
            g.lineTo(left, top + th / 2);
            g.closePath();
          } else g.roundRect(left, top, tw, th, Math.min(tw, th) * 0.18);
          g.clip();
        }
        const crop = t.width / Math.max(tw, th);
        g.drawImage(
          t,
          (t.width - tw * crop) / 2,
          (t.height - th * crop) / 2,
          tw * crop,
          th * crop,
          left,
          top,
          tw,
          th,
        );
        if (s.tint) {
          const a = k * 7;
          g.fillStyle =
            "rgba(" + target[a] + "," + target[a + 1] + "," + target[a + 2] + "," + s.tint / 100 + ")";
          g.fillRect(left, top, tw, th);
        }
        if (s.shape !== "square") g.restore();
      }
    if (s.blend) {
      g.globalAlpha = s.blend / 100;
      g.drawImage(source, x, y, w, h);
    }
    g.restore();
  }
  function grayscale(g) {
    const im = g.getImageData(0, 0, g.canvas.width, g.canvas.height),
      a = im.data;
    for (let i = 0; i < a.length; i += 4)
      a[i] = a[i + 1] = a[i + 2] = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
    g.putImageData(im, 0, 0);
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function draw() {
    frame = 0;
    const d = Math.min(
        2,
        Math.max(window.devicePixelRatio || 1, Math.min(2, (8 * s.cells) / Math.max(1, screen.clientWidth))),
      ),
      W = (screen.width = Math.round(screen.clientWidth * d)),
      H = (screen.height = Math.round(screen.clientHeight * d));
    if (!source || !W || !H) {
      box = null;
      return;
    }
    arrange();
    const k = zoom * Math.min(W / source.width, H / source.height),
      w = Math.round(source.width * k),
      h = Math.round(source.height * k);
    dx = clamp(dx, -Math.max(0, w - W) / 2, Math.max(0, w - W) / 2);
    dy = clamp(dy, -Math.max(0, h - H) / 2, Math.max(0, h - H) / 2);
    const x = Math.round((W - w) / 2 + dx),
      y = Math.round((H - h) / 2 + dy),
      g = screen.getContext("2d");
    box = { x, y, w, h };
    if (view !== "source") {
      paint(g, x, y, w, h, true);
      if (s.mono) grayscale(g);
    }
    if (view !== "result") {
      const a = view === "split" ? s.split / 100 : 1;
      g.save();
      g.beginPath();
      g.rect(0, 0, W * a, H);
      g.clip();
      g.drawImage(source, x, y, w, h);
      g.restore();
      if (view === "split") {
        g.fillStyle = "#fff";
        g.fillRect(W * a - 1, 0, 2, H);
      }
    }
    if (selected >= 0 && view !== "source") {
      const l = x + ((selected % n) * w) / n,
        t = y + (Math.floor(selected / n) * h) / m;
      for (const [color, width] of [
        ["#102335", 4],
        ["#fff", 2],
      ]) {
        g.strokeStyle = color;
        g.lineWidth = d * width;
        g.strokeRect(l, t, w / n, h / m);
      }
    }
  }

  function resetProject(photo, name, librarySet) {
    source = photo;
    subjectName = name;
    tiles = librarySet;
    undo = [];
    redo = [];
    last = "";
    selected = -1;
    target = null;
    dirty = true;
    zoom = 1;
    dx = dy = 0;
    drag = null;
    layout = null;
    library();
    setView("result");
    pane("layout");
    apply({ ...defaults });
    inspect();
  }
  function replaceTiles(next, pins = {}) {
    tiles = next;
    undo = [];
    redo = [];
    last = "";
    dirty = true;
    library();
    apply({ ...s, pins });
    arrange();
    inspect();
  }
  function lock(on, importing = false) {
    busy = on;
    root.setAttribute("aria-busy", String(on));
    for (const el of all(".lm-bar,.tl-grid")) el.inert = on;
    $("cancel").hidden = !importing;
  }
  async function decode(file, small) {
    if ((!/^image\/(jpeg|png|webp|avif)$/i.test(file.type) && !/[.](jpe?g|jfif|webp|png|avif)$/i.test(file.name)) || file.size > 64 * 1024 * 1024)
      throw Error("Choose a JPEG, PNG, WebP or AVIF up to 64 MB.");
    const b = await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(file);
    try {
      const w = b.width,
        h = b.height,
        a = Math.min(w, h);
      if (w * h > 32000000 || Math.max(w, h) > 16384 || Math.max(w, h) > a * 12)
        throw Error("Use up to 32 MP, 16384 px per side and a ratio within 12:1.");
      const c = small ? canvas(192, 192) : canvas(w, h),
        g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = "high";
      if (small) g.drawImage(b, (w - a) / 2, (h - a) / 2, a, a, 0, 0, 192, 192);
      else g.drawImage(b, 0, 0);
      return c;
    } finally {
      b.close();
    }
  }
  async function importPhotos(files, small) {
    if (!files.length || busy) return;
    cancel = false;
    lock(true, true);
    try {
      if (!small) {
        status("Reading photo…");
        const img = await decode(files[0], false);
        if (cancel) return;
        resetProject(img, files[0].name, tiles);
        status(
          tiles === examples
            ? "Using sample landscapes. Add tiles to use your own photos."
            : "Main photo updated.",
        );
      } else {
        const existing = tiles === examples ? [] : tiles,
          add = [];
        for (const f of files) {
          if (cancel || existing.length + add.length >= 300) break;
          status("Reading " + f.name + " · " + add.length + " added");
          try {
            add.push(tile(await decode(f, true), f.name));
          } catch {
            continue;
          }
        }
        if (cancel) return;
        if (add.length) {
          replaceTiles(existing.concat(add), existing.length ? s.pins : {});
          pane("tiles");
        }
        const skipped = files.length - add.length;
        status(
          add.length +
            " tiles imported." +
            (skipped ? " " + skipped + " skipped. Check format, size or the 300 tile limit." : "") +
            (add.length ? " Library changes start a new undo history." : ""),
        );
      }
    } catch (e) {
      status(e.message || "Could not open this photo.");
    } finally {
      if (cancel) status("Import canceled.");
      lock(false);
    }
  }
  function example() {
    resetProject(mosaicSubject(), "Balloon valley", examples);
    status("Example · Open a photo and add your own tiles.");
  }
  function on(id, fn) {
    $(id).onclick = fn;
  }
  on("demo", example);
  on("clear", () => {
    resetProject(null, "", examples);
    status("Cleared. Open a main photo or try Example.");
  });
  on("open", () => $("file").click());
  for (const id of ["add", "more"]) on(id, () => $("library").click());
  for (const id of ["file", "library"])
    $(id).onchange = (e) => {
      const files = [...e.target.files];
      e.target.value = "";
      importPhotos(files, id === "library");
    };
  on("cancel", () => (cancel = true));
  root.ondragover = (e) => {
    e.preventDefault();
    if (busy) return;
    root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    const files = [...e.dataTransfer.files];
    importPhotos(files, files.length > 1 || !$("tiles").hidden);
  };
  on("samples", () => {
    replaceTiles(examples);
    status("Sample tiles restored. Pins and undo history cleared.");
  });
  on("release", () => {
    const pins = { ...s.pins };
    delete pins[selected];
    commit({ ...s, pins });
  });
  on("releaseAll", () => commit({ ...s, pins: {} }));
  on("thumbs", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const id = +b.dataset.index;
    if ($("action").value === "delete") {
      if (tiles.length === 1) {
        status("Keep one tile or restore the sample set.");
        return;
      }
      const pins = {};
      for (const [cell, old] of Object.entries(s.pins)) if (old !== id) pins[cell] = old > id ? old - 1 : old;
      replaceTiles(
        tiles.filter((_, i) => i !== id),
        pins,
      );
      status("Tile removed. Undo history cleared.");
    } else if (selected < 0) status("Select a cell on the mosaic first.");
    else {
      commit({ ...s, pins: { ...s.pins, [selected]: id } });
      setView("result");
      status("Pinned " + tiles[id].name + ".");
    }
  });
  on("mix", () => {
    commit({ ...s, seed: (s.seed + 10007) >>> 0 });
    setView("result");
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
    commit({ ...defaults });
    setView("result");
    fit();
  });
  for (const b of all("[data-pane]")) b.onclick = () => pane(b.dataset.pane);
  for (const b of all("[data-view]")) b.onclick = () => setView(b.dataset.view);
  for (const b of all("[data-grid]"))
    b.onclick = () => {
      commit({ ...s, cells: +b.dataset.grid, pins: +b.dataset.grid === s.cells ? s.pins : {} });
      setView("result");
    };
  for (const el of controls) {
    const k = el.id.slice(3);
    el.oninput = () => {
      const next = { ...s, [k]: read(el) };
      if (k === "cells" && s.cells !== next.cells) next.pins = {};
      if (k === "split") setView("split");
      else if (view === "source" && !["size", "dpi", "format", "quality"].includes(k)) setView("result");
      commit(next, k);
    };
    el.onchange = () => (last = "");
  }
  function fit() {
    zoom = 1;
    dx = dy = 0;
    sync();
    request();
  }
  function magnify(f, x = screen.width / 2, y = screen.height / 2) {
    if (!source) return;
    const prev = zoom;
    zoom = clamp(prev * f, 1, 16);
    dx = (dx * zoom) / prev + (x - screen.width / 2) * (1 - zoom / prev);
    dy = (dy * zoom) / prev + (y - screen.height / 2) * (1 - zoom / prev);
    sync();
    request();
  }
  function position(e) {
    const r = screen.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * screen.width) / r.width,
      ((e.clientY - r.top) * screen.height) / r.height,
    ];
  }
  function choose(i) {
    selected = i;
    setView("result");
    pane("tiles");
    inspect();
  }
  screen.onpointerdown = (e) => {
    if (!source || e.button !== 0 || !box) return;
    screen.setPointerCapture(e.pointerId);
    drag = {
      xy: position(e),
      dx,
      dy,
      divider: view === "split" && Math.abs(position(e)[0] / screen.width - s.split / 100) < 0.05,
    };
  };
  screen.onpointermove = (e) => {
    if (!drag) return;
    const [x, y] = position(e),
      mx = x - drag.xy[0],
      my = y - drag.xy[1];
    if (Math.hypot(mx, my) > 5) drag.moved = true;
    if (!drag.moved) return;
    if (drag.divider) commit({ ...s, split: clamp(Math.round((x / screen.width) * 100), 0, 100) }, "split");
    else {
      dx = drag.dx + mx;
      dy = drag.dy + my;
      request();
    }
  };
  screen.onpointerup = (e) => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    last = "";
    if (!box || moved || view === "source") return;
    const [x, y] = position(e),
      col = Math.floor(((x - box.x) / box.w) * n),
      row = Math.floor(((y - box.y) / box.h) * m);
    if (col >= 0 && row >= 0 && col < n && row < m) choose(row * n + col);
  };
  screen.onpointercancel = () => (drag = null);
  screen.onwheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      magnify(e.deltaY < 0 ? 1.25 : 0.8, ...position(e));
    }
  };
  screen.onkeydown = (e) => {
    if (!source) return;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -n, ArrowDown: n }[e.key];
    if (step) {
      e.preventDefault();
      choose(clamp(selected < 0 ? 0 : selected + step, 0, n * m - 1));
    } else if (e.key === "+" || e.key === "=") magnify(1.5);
    else if (e.key === "-") magnify(1 / 1.5);
  };
  on("plus", () => magnify(1.5));
  on("minus", () => magnify(1 / 1.5));
  on("fit", fit);
  $("plus").ariaLabel = "Zoom in";
  $("minus").ariaLabel = "Zoom out";
  function expand(on) {
    root.classList.toggle("lm-big", on);
    $("full").textContent = on ? "Close" : "Expand";
  }
  on("full", () => expand(!root.classList.contains("lm-big")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (busy) {
        cancel = true;
        return;
      }
      expand(false);
      selected = -1;
      inspect();
      request();
    }
  });
  new ResizeObserver(request).observe(screen);

  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function csvField(raw) {
    const value = /^(?:[\s\u0000-\u001f]*[=+@-]|[\r\n\t])/.test(raw) ? "'" + raw : raw;
    return '"' + value.replaceAll('"', '""') + '"';
  }
  on("csv", () => {
    arrange();
    const rows = ["Row,Column,Tile,Filename,Pinned"];
    layout.ids.forEach((id, i) =>
      rows.push(
        [
          1 + Math.floor(i / n),
          1 + (i % n),
          id + 1,
          csvField(tiles[id].name),
          s.pins[i] === undefined ? "No" : "Yes",
        ].join(","),
      ),
    );
    download(new Blob(["\ufeff", rows.join("\r\n")], { type: "text/csv;charset=utf-8" }), "mosaic-map.csv");
  });
  async function save(cloud) {
    if (!source || busy) return;
    lock(true);
    status("Rendering full mosaic…");
    let c;
    try {
      await new Promise((r) => setTimeout(r, 25));
      arrange();
      const [w, h] = output(),
        mime = "image/" + s.format;
      c = canvas(w, h);
      const g = c.getContext("2d");
      paint(g, 0, 0, w, h, false);
      if (s.mono) grayscale(g);
      const blob = await new Promise((r) => c.toBlob(r, mime, s.quality / 100));
      if (!blob || blob.type !== mime)
        throw Error("Cannot encode this format or size. Try PNG or a smaller size.");
      const name = "photo-mosaic." + (s.format === "jpeg" ? "jpg" : s.format);
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a local copy instead.");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Photo Mosaic Studio" });
      } else download(blob, name);
      status(cloud ? "Sent to Save to Cloud." : "Mosaic ready · " + w + " × " + h + " px");
    } catch (e) {
      status(e.message || "Export failed. Try a smaller size.");
    } finally {
      if (c) c.width = 0;
      lock(false);
    }
  }
  on("export", () => {
    pane("save");
    $("save").scrollIntoView({ block: "nearest" });
  });
  on("download", () => save(false));
  if ($("cloud")) on("cloud", () => save(true));
  example();
  lock(false);
})();
