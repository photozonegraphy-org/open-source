(() => {
  "use strict";
  const box = document.getElementById("pg"),
    multi = box.dataset.tool === "split",
    E = photoGeometry();
  const root = new URL("../../", document.currentScript.src).href;
  const $ = (id) => box.querySelector("#pg-" + id),
    all = (s) => box.querySelectorAll(s);
  const put = (id, t) => ($(id).textContent = t);
  const drawCanvas = (w, h) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    return canvas.getContext("2d", { willReadFrequently: true });
  };
  const message = (text, bad = false) => {
    put("status", text);
    $("status").classList.toggle("error", bad);
  };
  const safe =
    (fn) =>
    async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        message(e.message, true);
      }
    };
  const action = (id, fn) => {
    if ($(id)) $(id).onclick = safe(fn);
  };
  let source = null,
    result = null,
    worker = null,
    counter = 0,
    pending = new Map(),
    busy = false,
    stop = false;
  let contact = null,
    thumbs = new WeakMap();
  let frames = [],
    initial = [],
    selected = 0,
    corner = 0,
    past = [],
    future = [],
    drag = null,
    tool = "edit",
    view = "both",
    tab = "geometry";
  let revision = 0,
    rendering = false,
    queued = false,
    drawId = 0,
    upload = 0,
    dirty = false;
  const current = () => frames[selected];
  const fresh = (q) => ({ ...E.defaults, q });
  const look = ["mode", "auto", "light", "contrast", "color", "warm", "sharp", "cutoff"];
  const snapshot = () => structuredClone({ frames, selected });
  const zoom = { source: { s: 1, x: 0.5, y: 0.5 }, result: { s: 1, x: 0.5, y: 0.5 } };
  const fit = () => {
    for (const v of Object.values(zoom)) Object.assign(v, { s: 1, x: 0.5, y: 0.5 });
    schedule();
  };
  function rpc(job, transfer = []) {
    if (!worker) {
      const url = URL.createObjectURL(
        new Blob([photoGeometry.toString(), "\n(", photoWorker.toString(), ")()"], {
          type: "text/javascript",
        }),
      );
      try {
        worker = new Worker(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      worker.onmessage = ({ data }) => {
        const pair = pending.get(data.id);
        pending.delete(data.id);
        if (!pair) {
          data.bitmap?.close();
          return;
        }
        if (data.error) pair.reject(Error(data.error));
        else pair.resolve(data);
      };
      worker.onerror = () => {
        kill();
        message("Processing stopped. Reopen the photo or try a smaller file.", true);
      };
    }
    return new Promise((resolve, reject) => {
      const id = ++counter;
      pending.set(id, { resolve, reject });
      try {
        worker.postMessage({ ...job, id }, transfer);
      } catch (e) {
        pending.delete(id);
        reject(e);
      }
    });
  }
  function kill() {
    worker?.terminate();
    worker = null;
    for (const item of pending.values()) item.reject(Error("Processing stopped."));
    pending.clear();
  }
  function resetImages() {
    contact = null;
    thumbs = new WeakMap();
    revision++;
    source?.close();
    source = null;
    result?.close();
    result = null;
    kill();
    frames = [];
    selected = corner = 0;
    initial = [];
    past = [];
    future = [];
    dirty = false;
    fit();
  }
  const pressed = (el, test) => el.setAttribute("aria-pressed", String(test));
  function enable() {
    const f = current(),
      can = !!source;
    for (const el of all("button,select,input")) el.disabled = busy || !can;
    $("cancel").disabled = false;
    if (busy) return;
    for (const id of ["open", "demo", "file"]) $(id).disabled = false;
    $("expand").disabled = false;
    if (!can) return;
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    for (const id of [
      "snap",
      "allTrim",
      "left",
      "right",
      "flip",
      "export",
      "single",
      "cloud",
      "savePlan",
      "x",
      "y",
      "corner",
      "trim",
      "aspect",
      "apply",
      "clean",
      "restore",
      "paper",
      ...look,
    ])
      if ($(id)) $(id).disabled = !f;
    if (multi) {
      $("prev").disabled = $("earlier").disabled = !selected;
      $("next").disabled = $("later").disabled = selected >= frames.length - 1;
      $("delete").disabled = !f;
      $("draw").disabled = frames.length >= 60;
    }
    const mode = f?.mode;
    for (const k of ["warm", "color"]) $(k).parentElement.hidden = mode !== "color";
    $("sharp").parentElement.hidden = mode === "ink";
    $("cutoff").parentElement.hidden = mode !== "ink";
    $("quality").parentElement.hidden = $("format").value === "png";
    $("colorLabel").hidden = $("bed").value !== "custom";
  }
  function lock(v) {
    if (v) clearTimeout(delayed);
    busy = v;
    if (v) {
      drag = null;
      $("loupe").hidden = true;
    }
    $("progress").hidden = $("cancel").hidden = true;
    box.setAttribute("aria-busy", String(v));
    enable();
  }
  const num = (id) => {
    const el = $(id),
      n = el.valueAsNumber;
    if (!Number.isFinite(n) || n < +el.min || n > +el.max || (el.step === "1" && !Number.isInteger(n)))
      throw Error(
        "Enter a value from " +
          el.min +
          " to " +
          el.max +
          " for " +
          el.parentElement.firstChild.textContent +
          ".",
      );
    return n;
  };
  function settings() {
    return {
      background: $("bed").value === "custom" ? $("bg").value : $("bed").value,
      threshold: num("threshold"),
      min: num("minimum"),
      skew: $("skew").checked,
    };
  }
  function size(f) {
    const edge = num("size");
    if (edge > 0 && edge < 8) throw Error("Use at least 8 pixels, or 0 for the original size.");
    const base = { ...f, edge: 0 };
    try {
      const { w, h } = E.layout(f.q, base);
      if (!edge || Math.max(w, h) <= edge) return base;
    } catch (e) {
      if (!edge) throw e;
    }
    return { ...f, edge };
  }
  function request() {
    revision++;
    box.dataset.ready = "false";
    queued = true;
    if (!current()) {
      result?.close();
      result = null;
      put("dims", "");
      queued = false;
      box.dataset.ready = "true";
      schedule();
      return;
    }
    pump();
  }
  async function pump() {
    if (rendering || !queued || busy) return;
    const stamp = revision;
    queued = false;
    rendering = true;
    try {
      const f = size(current()),
        { w, h } = E.layout(f.q, f);
      put("dims", w + " × " + h + " px");
      const { bitmap } = await rpc({ op: "preview", frame: f, cap: 1100 });
      if (stamp !== revision) {
        bitmap.close();
        return;
      }
      result?.close();
      result = bitmap;
      schedule();
      const canvas = multi && $("strip").children[selected]?.querySelector("canvas");
      if (canvas) thumbnail(current(), canvas, bitmap);
    } catch (e) {
      if (stamp === revision) {
        result?.close();
        result = null;
        put("dims", "Size unavailable");
        message(e.message, true);
        schedule();
      }
    } finally {
      rendering = false;
      if (queued) pump();
      else box.dataset.ready = "true";
    }
  }
  function remember(before = snapshot()) {
    pauseDetection();
    past.push(before);
    if (past.length > 60) past.shift();
    future = [];
    dirty = true;
  }
  function history(from, to) {
    if (!from.length) return;
    pauseDetection();
    to.push(snapshot());
    const prev = from.pop();
    frames = prev.frames;
    selected = prev.selected;
    dirty = true;
    changeTool("edit");
    refresh();
    message("Layout restored.");
  }
  function changeTool(next) {
    tool = next;
    for (const id of ["pan", "draw", "level"]) if ($(id)) pressed($(id), id === next);
    box.dataset.mode = tool;
    if (["draw", "level"].includes(next) && view === "out") setView("both");
  }
  function setView(next) {
    view = next;
    $("before").hidden = view === "out";
    $("after").hidden = view === "in";
    for (const name of ["both", "in", "out"]) pressed($(name), view === name);
    schedule();
  }
  function setTab(next) {
    tab = next;
    for (const b of all("[data-tab]")) pressed(b, b.dataset.tab === next);
    for (const p of all("[data-panel]")) p.hidden = p.dataset.panel !== next;
  }
  function updatePoints() {
    const f = current();
    $("corner").value = corner;
    if (f) {
      $("x").value = f.q[corner][0].toFixed(1);
      $("y").value = f.q[corner][1].toFixed(1);
    }
  }
  function sliders() {
    for (const el of all('input[type="range"]')) put(el.id.slice(3) + "Val", el.value);
  }
  // Reuse small previews when only the current print changes.
  function thumbnail(f, canvas, preview) {
    const ctx = canvas.getContext("2d");
    if (!contact) {
      const factor = Math.min(1, 1280 / Math.max(source.width, source.height));
      const c = drawCanvas(
        Math.max(1, Math.round(source.width * factor)),
        Math.max(1, Math.round(source.height * factor)),
      );
      c.drawImage(source, 0, 0, c.canvas.width, c.canvas.height);
      contact = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
    }
    const key = JSON.stringify(f);
    let saved = thumbs.get(f);
    if (preview || !saved || saved.key !== key) {
      let img = preview;
      if (!img) {
        const q = E.scale(f.q, contact.width / source.width, contact.height / source.height);
        const { data, width, height } = E.warp(contact, { ...f, q, edge: 140 }, 140);
        const target = drawCanvas(width, height);
        target.putImageData(new ImageData(data, width, height), 0, 0);
        img = target.canvas;
      }
      const small = drawCanvas(140, 96),
        z = Math.min(140 / img.width, 96 / img.height);
      small.drawImage(
        img,
        (140 - z * img.width) / 2,
        (96 - z * img.height) / 2,
        z * img.width,
        z * img.height,
      );
      saved = { key, img: small.canvas };
      thumbs.set(f, saved);
    }
    ctx.clearRect(0, 0, 140, 96);
    ctx.drawImage(saved.img, 0, 0);
  }
  function makeStrip() {
    if (!multi) return;
    put("count", current() ? "Print " + (selected + 1) + " of " + frames.length : "No frames");
    const strip = $("strip");
    strip.replaceChildren();
    for (const [i, f] of frames.entries()) {
      const b = document.createElement("button");
      pressed(b, i === selected);
      const ctx = drawCanvas(140, 96);
      thumbnail(f, ctx.canvas);
      b.append(ctx.canvas, document.createTextNode(String(i + 1).padStart(2, "0")));
      b.setAttribute("aria-label", "Print " + (i + 1));
      b.onclick = () => select(i);
      strip.append(b);
    }
    if (current()) {
      const b = strip.children[selected];
      strip.scrollLeft = b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2;
    }
  }
  function sync() {
    const f = current();
    if (f) {
      for (const k of [...look, "trim"])
        $(k).type === "checkbox" ? ($(k).checked = f[k]) : ($(k).value = f[k]);
      $("aspect").value = String(f.aspect);
      $("ratio").hidden = !!$("aspect").value;
      if (!$("ratio").hidden) {
        $("aspect").value = "custom";
        $("rw").value = +(f.aspect * 100).toFixed(2);
        $("rh").value = 100;
      }
      pressed($("flip"), f.mirror);
    }
    updatePoints();
    sliders();
    enable();
  }
  function refresh() {
    sync();
    makeStrip();
    schedule();
    request();
  }
  function select(i) {
    if (!frames[i]) return;
    selected = i;
    corner = 0;
    changeTool("edit");
    refresh();
  }
  function edit(obj) {
    if (!current()) return;
    if (obj.q && !E.valid(obj.q, source.width, source.height))
      throw Error("Keep a convex frame at least six pixels across inside the photo.");
    remember();
    Object.assign(current(), obj);
    refresh();
  }
  function replaceFrames(values) {
    if (!values.length) throw Error("No separate edges found. Try a lower tolerance or draw a frame.");
    remember();
    frames = values;
    select(0);
  }
  async function example() {
    const paths = [
      "saliency-map-generator/assets/lake.jpg",
      "focus-stacking/assets/butterfly.jpg",
      "saliency-map-generator/assets/earthrise.jpg",
      "film-negative-converter/assets/iris.jpg",
    ];
    const images = [];
    try {
      for (const file of paths.slice(0, multi ? 4 : 1)) {
        const r = await fetch(root + file, { credentials: "omit" });
        if (!r.ok) throw Error("Example not available. Open your own photo.");
        images.push(await createImageBitmap(await r.blob()));
      }
      const cover = (ctx, img, x, y, w, h) => {
        const s = Math.max(w / img.width, h / img.height);
        ctx.drawImage(img, (img.width - w / s) / 2, (img.height - h / s) / 2, w / s, h / s, x, y, w, h);
      };
      const ctx = drawCanvas(1500, 1150);
      ctx.fillStyle = multi ? "#ebeff0" : "#263a47";
      ctx.fillRect(0, 0, 1500, 1150);
      if (multi)
        images.forEach((img, i) => {
          ctx.save();
          ctx.translate(395 + 710 * (i % 2), 320 + 510 * Math.floor(i / 2));
          ctx.rotate([-0.063, 0.087, 0.055, -0.076][i]);
          ctx.fillStyle = "#24323b";
          ctx.fillRect(-314, -212, 628, 424);
          if (i === 3) ctx.drawImage(img, 1086, 53, 542, 364, -311, -209, 622, 418);
          else cover(ctx, img, -311, -209, 622, 418);
          ctx.restore();
        });
      else {
        const print = drawCanvas(1200, 900);
        print.fillStyle = "#fff";
        print.fillRect(0, 0, 1200, 900);
        cover(print, images[0], 42, 42, 1116, 680);
        print.fillStyle = "#15374a";
        print.font = "bold 58px Georgia, serif";
        print.fillText("Moraine Lake", 45, 803);
        print.font = "600 20px sans-serif";
        print.fillText("B A N F F     /     C A N A D I A N   R O C K I E S", 48, 852);
        print.font = "28px Georgia, serif";
        print.fillText("01   /   03", 1010, 808);
        const input = print.getImageData(0, 0, 1200, 900),
          output = ctx.getImageData(0, 0, 1500, 1150);
        const m = E.inverse(
          E.projection([
            [275, 155],
            [1244, 72],
            [1400, 940],
            [92, 1080],
          ]),
        );
        for (let y = 0; y < 1150; y++)
          for (let x = 0; x < 1500; x++) {
            const [u, v] = E.at(m, x + 0.5, y + 0.5);
            if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
            const k = (y * 1500 + x) * 4,
              j = (Math.floor(v * 900) * 1200 + Math.floor(u * 1200)) * 4;
            for (let i = 0; i < 3; i++) output.data[k + i] = input.data[j + i];
          }
        ctx.putImageData(output, 0, 0);
      }
      return createImageBitmap(ctx.canvas);
    } finally {
      images.forEach((img) => img.close());
    }
  }
  function candidates(r) {
    return (multi ? E.readingOrder(r.frames) : r.frames.slice(0, 1)).map((q) => ({
      ...fresh(q),
      trim: multi ? 0.5 : 0,
    }));
  }
  function mayReplace() {
    return (
      !dirty || confirm("Replace the current edits? Save a plan under Export first if you want to keep them.")
    );
  }
  async function load(file) {
    if (busy || !mayReplace()) return;
    if (file && (!/\.(jpe?g|png|webp)$/i.test(file.name) || file.size > 120e6))
      throw Error("Choose one JPEG, PNG or WebP up to 120 MB.");
    lock(true);
    message("Opening image and checking edges…");
    try {
      if (file) {
        const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        if (!(
          (b[0] === 255 && b[1] === 216) ||
          (b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71) ||
          String.fromCharCode(...b.slice(8, 12)) === "WEBP"
        ))
          throw Error("This file is not a supported image.");
      }
      const bitmap = file ? null : await example();
      const r = await rpc(
        {
          op: "load",
          file,
          bitmap,
          settings: file ? settings() : { threshold: 12, min: multi ? 1 : 8, skew: !multi },
        },
        bitmap ? [bitmap] : [],
      );
      source?.close();
      source = r.bitmap;
      result?.close();
      result = null;
      upload++;
      contact = null;
      thumbs = new WeakMap();
      const { width: w, height: h } = source;
      $("x").max = w;
      $("y").max = h;
      $("size").value = 0;
      frames = candidates(r);
      const detected = frames.length;
      if (!detected) frames = [fresh(E.rect(0, 0, w, h))];

      if (!file) {
        $("threshold").value = 12;
        $("minimum").value = multi ? 1 : 8;
        $("bed").value = "auto";
        $("skew").checked = !multi;
        if (!multi) frames[0].aspect = 4 / 3;
      }
      initial = structuredClone(frames);
      $("live").checked = true;
      selected = corner = 0;
      past = [];
      future = [];
      dirty = false;
      $("prefix").value = file
        ? file.name.replace(/\.[^.]+$/, "").slice(0, 60)
        : multi
          ? "prints"
          : "moraine-lake";
      put("fileinfo", (file?.name || "Example") + " · " + w + " × " + h + " px");
      setView("both");
      setTab("geometry");
      changeTool("edit");
      fit();
      message(
        !detected
          ? "No clear edges found. Showing the entire image. Draw a crop or adjust detection."
          : multi
            ? detected +
              (detected === 1 ? " print found." : " prints found.") +
              " Check each frame before export."
            : "Page candidate found. Verify the four corners and the output proportions.",
      );
    } finally {
      lock(false);
      refresh();
    }
  }
  function map(id) {
    const el = $(id),
      v = zoom[id],
      img = id === "source" ? source : result;
    if (!img || !el.clientWidth || !el.clientHeight) return null;
    const w = el.clientWidth,
      h = el.clientHeight;
    const s = Math.min((w - 42) / img.width, (h - 42) / img.height) * v.s,
      dx = img.width * s,
      dy = img.height * s;
    const x = dx <= w ? (w - dx) / 2 : E.clamp(w / 2 - dx * v.x, w - dx - 18, 18),
      y = dy <= h ? (h - dy) / 2 : E.clamp(h / 2 - dy * v.y, h - dy - 18, 18);
    return {
      w,
      h,
      s,
      x,
      y,
      img,
      dx,
      dy,
      screen: ([a, b]) => [a * s + x, b * s + y],
      image: ([a, b]) => [E.clamp((a - x) / s, 0, img.width), E.clamp((b - y) / s, 0, img.height)],
    };
  }
  const line = (ctx, a, b, color, width = 1) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  };
  const path = (ctx, q) => {
    ctx.moveTo(...q[0]);
    for (const p of q.slice(1)) ctx.lineTo(...p);
    ctx.closePath();
  };
  function gridLines(ctx, q) {
    const m = E.projection(q);
    for (let i = 1; i < 3; i++) {
      line(ctx, E.at(m, 0, i / 3), E.at(m, 1, i / 3), "#ffffffad");
      line(ctx, E.at(m, i / 3, 0), E.at(m, i / 3, 1), "#ffffffad");
    }
  }
  const midpoints = (q) => q.map(([x, y], i) => [(x + q[(i + 1) % 4][0]) / 2, (y + q[(i + 1) % 4][1]) / 2]);
  function paint(id) {
    const c = $(id);
    if (!c.clientWidth) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(c.clientWidth * ratio),
      height = Math.round(c.clientHeight * ratio);
    if (c.width !== width || c.height !== height) {
      c.width = width;
      c.height = height;
    }
    const ctx = c.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
    const f = map(id),
      input = id === "source";
    if (!f) {
      ctx.fillStyle = "#d2dee6";
      ctx.font = "600 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        !source ? "Drop a photo here" : !current() ? "Draw a frame to begin" : "Preparing…",
        c.clientWidth / 2,
        c.clientHeight / 2,
      );
      put(input ? "z1" : "z2", "");
      return;
    }
    const { img, x, y, dx, dy } = f;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, x, y, dx, dy);
    const zoomText = zoom[id].s === 1 ? "Fit" : Math.round(zoom[id].s * 100) + "% of fit";
    if (!input) {
      put("z2", $("dims").textContent + " · " + zoomText);
      if ($("guides").checked) gridLines(ctx, E.rect(x, y, dx, dy));
      return;
    }
    put("z1", zoomText);
    const outlines = frames.map((frame) => frame.q.map(f.screen));
    if (outlines.length) {
      ctx.beginPath();
      ctx.rect(x, y, dx, dy);
      for (const q of outlines) path(ctx, q);
      ctx.fillStyle = "rgba(4,16,24,.43)";
      ctx.fill("evenodd");
    }
    for (const [i, q] of outlines.entries()) {
      const active = i === selected;
      ctx.beginPath();
      path(ctx, q);
      ctx.lineWidth = active ? 2.2 : 1.35;
      ctx.strokeStyle = active ? "#64f3c5" : "#f5faff";
      ctx.stroke();
      if (multi) {
        const [a, b] = E.center(q);
        ctx.fillStyle = active ? "#005e49" : "#0f2130e6";
        ctx.beginPath();
        ctx.arc(a, b, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 13px sans-serif";
        ctx.textBaseline = "middle";
        ctx.textAlign = "center";
        ctx.fillText(i + 1, a, b);
      }
    }
    if (current()) {
      const q = outlines[selected];
      if ($("guides").checked) gridLines(ctx, q);
      for (const [i, p] of q.concat(midpoints(q)).entries()) {
        ctx.fillStyle = i === corner ? "#62ffcb" : "#fff";
        ctx.strokeStyle = "#005849";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (i < 4) ctx.arc(...p, 6.7, 0, Math.PI * 2);
        else ctx.rect(p[0] - 3.5, p[1] - 3.5, 7, 7);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (drag?.kind === "level") line(ctx, f.screen(drag.start), f.screen(drag.end), "#ffd363", 2);
    if (drag?.kind === "draw") {
      const [a, b] = f.screen(drag.start),
        [u, v] = f.screen(drag.end);
      ctx.strokeStyle = "#64ffcf";
      ctx.lineWidth = 2;
      ctx.strokeRect(a, b, u - a, v - b);
    }
  }
  function schedule() {
    if (drawId) return;
    drawId = requestAnimationFrame(() => {
      drawId = 0;
      paint("source");
      paint("result");
    });
  }
  new ResizeObserver(schedule).observe($("stage"));
  function magnify(f, p) {
    if (!$("magnify").checked) return;
    const el = $("loupe"),
      ctx = el.getContext("2d");
    el.hidden = false;
    el.style.right = f.screen(p)[0] < f.w / 2 ? "10px" : "auto";
    el.style.left = f.screen(p)[0] >= f.w / 2 ? "10px" : "auto";
    const scale = Math.max(2, f.s * 5);
    ctx.fillStyle = "#1a2931";
    ctx.fillRect(0, 0, 160, 160);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 80 - p[0] * scale, 80 - p[1] * scale, source.width * scale, source.height * scale);
    for (const s of [-1, 1]) {
      line(ctx, [80 + s * 3, 80], [80 + s * 60, 80], "#20ffad", 1.5);
      line(ctx, [80, 80 + s * 3], [80, 80 + s * 60], "#20ffad", 1.5);
    }
  }
  function enlarge(id, factor, point) {
    const v = zoom[id],
      f = map(id);
    if (!f) return;
    const z = E.clamp(v.s * factor, 1, 24),
      s = (f.s * z) / v.s;
    if (z === 1) v.x = v.y = 0.5;
    else if (point) {
      const [x, y] = f.image(point);
      v.x = E.clamp((x + (f.w / 2 - point[0]) / s) / f.img.width, 0, 1);
      v.y = E.clamp((y + (f.h / 2 - point[1]) / s) / f.img.height, 0, 1);
    }
    v.s = z;
    schedule();
  }
  function position(el, e) {
    const b = el.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  }
  function hit(f, p) {
    if (!current()) return { kind: "pan" };
    const q = current().q.map(f.screen);
    const nearest = q
      .concat(midpoints(q))
      .map((u, i) => ({ i, d: E.dist(u, p) }))
      .sort((a, b) => a.d - b.d)[0];
    if (nearest.d <= 14) return { kind: "handle", i: nearest.i };
    const inside = (q) =>
      q.every(([x, y], i) => {
        const [a, b] = q[(i + 1) % 4];
        return (a - x) * (p[1] - y) - (b - y) * (p[0] - x) >= 0;
      });
    const index = frames.findIndex((r) => inside(r.q.map(f.screen)));
    return index < 0 ? { kind: "pan" } : { kind: "move", index };
  }
  function shift(q, dx, dy, indices) {
    const moved = q.filter((_, i) => indices.includes(i));
    const x = moved.map((v) => v[0]),
      y = moved.map((v) => v[1]);
    dx = E.clamp(dx, -Math.min(...x), source.width - Math.max(...x));
    dy = E.clamp(dy, -Math.min(...y), source.height - Math.max(...y));
    return q.map((p, i) => (indices.includes(i) ? [p[0] + dx, p[1] + dy] : p));
  }
  for (const id of ["source", "result"]) {
    const el = $(id);
    el.onwheel = (e) => {
      if (!source || busy || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      enlarge(id, Math.exp(-E.clamp(e.deltaY, -170, 170) * 0.003), position(el, e));
    };
    el.ondblclick = (e) => {
      if (!busy && tool === "edit") enlarge(id, zoom[id].s > 1 ? 0.02 : 2.5, position(el, e));
    };
    el.onpointerdown = (e) => {
      if (busy || drag || e.button > 1) return;
      const f = map(id);
      if (!f) return;
      const p = position(el, e),
        start = f.image(p);
      const h =
        id === "result" || e.button === 1 || e.altKey
          ? { kind: "pan" }
          : tool !== "edit"
            ? { kind: tool }
            : hit(f, p);
      if (h.kind === "move" && h.index !== selected) select(h.index);
      if (h.kind === "handle" && h.i < 4) {
        corner = h.i;
        updatePoints();
        magnify(f, current().q[corner]);
        schedule();
      }
      drag = { ...h, id, pid: e.pointerId, p, f, start, end: start, before: snapshot(), changed: false };
      el.setPointerCapture(e.pointerId);
    };
    el.onpointermove = (e) => {
      if (!drag || drag.id !== id || drag.pid !== e.pointerId) {
        const f = map(id);
        if (f && !drag && tool === "edit") {
          const kind = id === "result" ? "pan" : hit(f, position(el, e)).kind;
          el.style.cursor = kind === "handle" ? "crosshair" : kind === "pan" ? "grab" : "move";
        }
        return;
      }
      const { f, start, kind, i, p } = drag;
      const point = position(el, e);
      const [x, y] = (drag.end = f.image(point));
      if (kind === "pan") {
        const a = zoom[id];
        if (f.dx > f.w) a.x = E.clamp((f.w / 2 - f.x + p[0] - point[0]) / f.dx, 0, 1);
        if (f.dy > f.h) a.y = E.clamp((f.h / 2 - f.y + p[1] - point[1]) / f.dy, 0, 1);
      } else if (kind === "move" || kind === "handle") {
        if (!drag.changed && E.dist(point, p) < 1) return;
        const indices = kind === "move" ? [0, 1, 2, 3] : i < 4 ? [i] : [i - 4, (i - 3) % 4];
        const q = shift(drag.before.frames[selected].q, x - start[0], y - start[1], indices);
        if (E.valid(q, source.width, source.height)) {
          current().q = q;
          drag.changed = true;
          updatePoints();
          request();
          if (kind === "handle" && i < 4) magnify(f, q[i]);
        }
      }
      schedule();
    };
    function end(e, cancel = false) {
      if (!drag || drag.pid !== e.pointerId || drag.id !== id) return;
      const { kind, start, end, before, changed } = drag;
      drag = null;
      $("loupe").hidden = true;
      if (cancel) {
        frames = before.frames;
        selected = before.selected;
        refresh();
        return;
      }
      try {
        if (changed) {
          remember(before);
          refresh();
        }
        if (kind === "draw") {
          const q = E.rect(
            Math.min(start[0], end[0]),
            Math.min(start[1], end[1]),
            Math.abs(end[0] - start[0]),
            Math.abs(end[1] - start[1]),
          );
          if (!E.valid(q, source.width, source.height)) throw Error("Drag a larger rectangle on the source.");
          if (multi) {
            if (frames.length >= 60) throw Error("Limit of 60 frames.");
            remember();
            frames.push(fresh(q));
            select(frames.length - 1);
          } else edit({ q });
          changeTool("edit");
          message("Drag the corners to refine this frame.");
        }
        if (kind === "level") {
          if (E.dist(start, end) < 12) throw Error("Draw a longer reference line.");
          let a = (Math.atan2(end[1] - start[1], end[0] - start[0]) * 180) / Math.PI;
          a -= 90 * Math.round(a / 90);
          const w = source.width,
            h = source.height;
          edit({ q: E.rotate(E.rect(0, 0, w, h), a, w, h), aspect: 0, trim: 0 });
          message("Leveled by " + a.toFixed(2) + "°. The crop stays inside the original.");
          changeTool("edit");
        }
      } catch (err) {
        message(err.message, true);
      }
      schedule();
    }
    el.onpointerup = (e) => end(e);
    el.onpointercancel = (e) => end(e, true);
    el.onlostpointercapture = (e) => end(e, true);
  }
  function save(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function prefix() {
    return (
      $("prefix")
        .value.trim()
        .replace(/[^\p{Letter}\p{Number}_ -]/gu, "_") || "photo"
    );
  }
  async function exportFiles(allFrames, cloud = false) {
    if (!current() || busy) return;
    const list = allFrames ? frames : [current()];
    const todo = list.map(size),
      format = $("format").value,
      quality = num("quality") / 100;
    const start = multi ? num("start") : 1;
    if (allFrames && !window.JSZip)
      throw Error("ZIP support unavailable. Download individual prints instead.");
    const zip = allFrames ? new JSZip() : null;
    lock(true);
    stop = false;
    const progress = $("progress");
    progress.max = todo.length;
    progress.value = 0;
    progress.hidden = false;
    $("cancel").hidden = todo.length < 2;
    let name,
      blob,
      bytes = 0;
    try {
      for (const [i, frame] of todo.entries()) {
        if (stop) return;
        message("Rendering " + (i + 1) + " of " + todo.length + "…");
        const r = await rpc({ op: "export", frame, format, quality });
        if (stop) return;
        blob = r.blob;
        bytes += blob.size;
        name =
          prefix() +
          (multi ? "-" + String(start + (allFrames ? i : selected)).padStart(3, "0") : "-corrected") +
          "." +
          (format === "jpeg" ? "jpg" : format);
        if (zip) {
          if (bytes > 256e6) throw Error("Over 256 MB. Reduce the size or download individual prints.");
          zip.file(name, blob);
        }
        progress.value = i + 1;
      }
      if (zip) {
        message("Packing images…");
        name = prefix() + "-prints.zip";
        blob = await zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: true });
        if (stop) return;
      }
      $("cancel").hidden = true;
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download the file instead.");
        await window.PZCCloudSave.save([{ name, blob }], {
          folder: multi ? "Tools/Photo Scan Splitter" : "Tools/Perspective Studio",
        });
      } else save(name, blob);
      message(name + " · " + (blob.size / 1e6).toFixed(2) + " MB prepared.");
    } finally {
      lock(false);
      if (queued) pump();
    }
  }
  action("cancel", () => {
    stop = true;
    message("Export canceled.");
    $("cancel").disabled = true;
  });
  action("open", () => $("file").click());
  $("file").onchange = safe(async () => {
    const file = $("file").files[0];
    $("file").value = "";
    if (file) await load(file);
  });
  action("demo", () => load());
  box.ondragover = (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      box.classList.add("drop");
    }
  };
  box.ondragleave = (e) => {
    if (!box.contains(e.relatedTarget)) box.classList.remove("drop");
  };
  box.ondrop = safe(async (e) => {
    e.preventDefault();
    box.classList.remove("drop");
    if (e.dataTransfer.files.length !== 1) throw Error("Drop one image at a time.");
    await load(e.dataTransfer.files[0]);
  });
  action("clear", () => {
    if (!mayReplace()) return;
    resetImages();
    put("fileinfo", "No photo");
    $("prefix").value = "";
    changeTool("edit");
    refresh();
    message("Drop a photo or choose Example.");
  });
  action("reset", () => {
    remember();
    frames = structuredClone(initial);
    $("live").checked = true;
    $("size").value = 0;
    select(0);
    fit();
    message("Original layout restored.");
  });
  action("undo", () => history(past, future));
  action("redo", () => history(future, past));
  for (const id of ["both", "in", "out"]) action(id, () => setView(id));
  for (const b of all("[data-tab]")) b.onclick = () => setTab(b.dataset.tab);
  action("fit", fit);
  for (const [key, n] of [
    ["plus", 1.45],
    ["minus", 1 / 1.45],
  ])
    action(key, () => {
      if (view !== "out") enlarge("source", n);
      if (view !== "in") enlarge("result", n);
    });
  action("expand", () => {
    const full = box.classList.toggle("expanded");
    pressed($("expand"), full);
    put("expand", full ? "Exit" : "Expand");
  });
  $("guides").onchange = schedule;
  for (const key of ["pan", "draw", "level"])
    action(key, () => {
      changeTool(tool === key ? "edit" : key);
      message(
        tool === "draw"
          ? "Drag a rectangle over the source."
          : tool === "level"
            ? "Trace a horizontal or vertical reference on the source."
            : tool === "pan"
              ? "Drag to move the zoomed view."
              : "Drag a corner to adjust the frame.",
      );
    });
  action("detect", async () => {
    lock(true);
    try {
      const r = await rpc({ op: "detect", settings: settings() });
      const live = $("live").checked;
      replaceFrames(candidates(r));
      $("live").checked = live;
      message(
        (multi ? frames.length + (frames.length === 1 ? " frame" : " frames") : "Page") +
          " detected. Review the corners before saving.",
      );
    } finally {
      lock(false);
      if (queued) pump();
    }
  });
  action("grid", () => {
    replaceFrames(
      E.grid(source.width, source.height, num("cols"), num("rows"), num("margin"), num("gap")).map(fresh),
    );
    message("Grid created. Adjust any frame separately.");
  });
  action("delete", () => {
    remember();
    frames.splice(selected, 1);
    selected = E.clamp(selected, 0, Math.max(0, frames.length - 1));
    changeTool("edit");
    refresh();
    if (!frames.length) message("Draw a new frame or run detection.");
  });
  action("prev", () => select(selected - 1));
  action("next", () => select(selected + 1));
  for (const [key, d] of [
    ["earlier", -1],
    ["later", 1],
  ])
    action(key, () => {
      const i = selected + d;
      if (!frames[i]) return;
      remember();
      [frames[selected], frames[i]] = [frames[i], frames[selected]];
      select(i);
    });
  action("flip", () => edit({ mirror: !current().mirror }));
  for (const [key, amount] of [
    ["left", 3],
    ["right", 1],
  ])
    action(key, () => {
      const { turn, aspect } = current();
      edit({ turn: (turn + amount) % 4, aspect: aspect ? 1 / aspect : 0 });
    });
  for (const id of ["full", "bounds"])
    action(id, () => edit({ q: E.rect(0, 0, source.width, source.height), trim: 0, aspect: 0 }));
  action("inset", () => {
    const m = E.projection(current().q);
    edit({ q: E.rect(0.05, 0.05, 0.9, 0.9).map((p) => E.at(m, ...p)) });
  });
  for (const [key, d] of [
    ["wide", 1],
    ["narrow", -1],
  ])
    action(key, () => {
      const q = structuredClone(current().q),
        step = Math.max(1, 0.025 * source.width);
      q[0][0] = E.clamp(q[0][0] - step * d, 0, source.width);
      q[1][0] = E.clamp(q[1][0] + step * d, 0, source.width);
      if (q[0][0] === current().q[0][0] && q[1][0] === current().q[1][0])
        throw Error("No more room. Inset the corners first.");
      edit({ q });
    });
  action("square", () => {
    const x = current().q.map((p) => p[0]),
      y = current().q.map((p) => p[1]);
    edit({
      q: E.rect(
        Math.min(...x),
        Math.min(...y),
        Math.max(...x) - Math.min(...x),
        Math.max(...y) - Math.min(...y),
      ),
    });
  });
  $("corner").onchange = () => {
    corner = +$("corner").value;
    updatePoints();
    schedule();
  };
  for (const k of ["x", "y"])
    $(k).onchange = safe(() => {
      try {
        const q = structuredClone(current().q);
        q[corner][k === "x" ? 0 : 1] = num(k);
        edit({ q });
      } finally {
        updatePoints();
      }
    });
  $("aspect").onchange = safe(() => {
    if ($("aspect").value === "custom") {
      $("ratio").hidden = false;
      return ratio();
    }
    edit({ aspect: +$("aspect").value });
  });
  function ratio() {
    const r = num("rw") / num("rh");
    if (r < 0.1 || r > 10) throw Error("Choose proportions between 1:10 and 10:1.");
    remember();
    current().aspect = r;
    enable();
    request();
  }
  for (const k of ["rw", "rh"]) $(k).onchange = safe(ratio);
  $("format").onchange = enable;
  $("size").oninput = () => {
    message("Previewing output size.");
    request();
  };
  let delayed;
  function pauseDetection() {
    clearTimeout(delayed);
    $("live").checked = false;
  }
  function delayedDetection() {
    clearTimeout(delayed);
    if (!$("live").checked || busy || !source) return;
    delayed = setTimeout(() => {
      if ($("live").checked && !busy && !drag) $("detect").click();
    }, 280);
  }
  for (const id of ["minimum", "threshold", "quality", "bg"])
    $(id).oninput = () => {
      sliders();
      if (id !== "quality") delayedDetection();
    };
  for (const id of ["skew", "bed", "live"])
    $(id).onchange = () => {
      enable();
      if (id !== "live") delayedDetection();
    };
  action("snap", async () => {
    lock(true);
    try {
      const { match } = await rpc({ op: "snap", q: current().q });
      if (!match) throw Error("No clear edges nearby. Place the corners closer or adjust them by hand.");
      edit({ q: match.q });
      message(
        "Snapped " +
          match.hits +
          (match.hits === 1 ? " edge" : " edges") +
          " within " +
          match.bound +
          " px. Check the result or undo.",
      );
    } finally {
      lock(false);
      if (queued) pump();
    }
  });
  action("allTrim", () => {
    remember();
    const trim = current().trim;
    for (const f of frames) f.trim = trim;
    refresh();
    message("Trim set to " + trim + "% on all prints.");
  });

  for (const k of [...look, "trim"]) {
    const el = $(k);
    if (k === "auto" || k === "mode") el.onchange = () => edit({ [k]: k === "auto" ? el.checked : el.value });
    else {
      let adjusting = false;
      el.oninput = () => {
        if (!adjusting) {
          remember();
          adjusting = true;
        }
        current()[k] = +el.value;
        sliders();
        enable();
        request();
      };
      el.onchange = el.onblur = () => {
        adjusting = false;
      };
    }
  }
  const finish = (f) => Object.fromEntries(look.map((k) => [k, f[k]]));
  action("clean", () => edit(finish(E.defaults)));
  action("restore", () => edit({ ...finish(E.defaults), auto: true, contrast: 8, color: 12, sharp: 15 }));
  action("paper", () => edit({ ...finish(E.defaults), mode: "ink", cutoff: 155, contrast: 18 }));
  action("apply", () => {
    remember();
    const values = finish(current());
    for (const f of frames) Object.assign(f, values);
    refresh();
    message("Applied this finish to all frames.");
  });
  action("savePlan", () => {
    const text = JSON.stringify(
      { format: "photozone-frames-1", width: source.width, height: source.height, frames },
      null,
      2,
    );
    save(prefix() + "-plan.json", new Blob([text], { type: "application/json" }));
  });
  action("loadPlan", () => $("plan").click());
  $("plan").onchange = safe(async () => {
    const file = $("plan").files[0],
      stamp = upload;
    $("plan").value = "";
    if (!file) return;
    if (file.size > 500000) throw Error("File too large for a layout.");
    const text = await file.text();
    if (!source || busy || stamp !== upload) return;
    replaceFrames(E.restore(text, source.width, source.height, multi));
    message("Loaded the layout. Review alignment before export.");
  });
  action("export", () => exportFiles(multi));
  action("single", () => exportFiles(false));
  action("cloud", () => exportFiles(multi, true));
  document.addEventListener(
    "keydown",
    safe((e) => {
      if (e.key === "Escape" && box.classList.contains("expanded")) {
        $("expand").click();
        return;
      }
      if (
        e.defaultPrevented ||
        busy ||
        !source ||
        drag ||
        !box.contains(e.target) ||
        e.target.closest("input,select,textarea,[contenteditable=true]")
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        $(e.shiftKey ? "redo" : "undo").click();
      }
      if (e.target !== $("source") || !current()) return;
      const d = e.shiftKey ? 10 : 1;
      const xy = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
      if (xy) {
        e.preventDefault();
        edit({ q: shift(current().q, ...xy, [corner]) });
      }
    }),
  );
  if (
    typeof Worker === "undefined" ||
    typeof OffscreenCanvas === "undefined" ||
    typeof createImageBitmap === "undefined"
  ) {
    lock(true);
    message("Open this tool in a browser with OffscreenCanvas and Web Workers.", true);
  } else safe(load)();
})();
