"use strict";
(() => {
  const E = deflickerEngine(),
    root = document.getElementById("lm"),
    $ = (id) => document.getElementById("tl-" + id),
    set = (id, v) => ($(id).textContent = v),
    all = (q) => Array.from(root.querySelectorAll(q)),
    tell = (v) => (document.getElementById("lm-status").textContent = v),
    press = (el, v) => el.setAttribute("aria-pressed", String(v));
  const base = new URL("../", document.currentScript.src);
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const defaults = {
    mode: "smooth",
    method: "trim",
    strength: 100,
    radius: 8,
    limit: 1.5,
    bias: 0,
    protect: 45,
    box: [0, 0, 1, 1],
    sort: "natural",
    reverse: false,
  };
  const presets = {
    natural: ["smooth", 100, 8, 1.5],
    sunset: ["smooth", 85, 5, 0.85],
    studio: ["flat", 100, 8, 2],
    strong: ["smooth", 100, 22, 2.5],
  };
  const screen = $("screen"),
    graph = $("graph"),
    ctx = screen.getContext("2d"),
    strip = $("strip");
  const fmt = (v) => (v >= 0 ? "+" : "") + v.toFixed(2) + " EV";
  let files = [],
    frames = [],
    results = [],
    s = { ...defaults },
    i = 0,
    busy = false,
    cancel = false,
    undo = [],
    redo = [],
    last = "",
    lastTime = 0;
  let view = "split",
    split = 0.5,
    drawing = false,
    drag = null,
    playing = false,
    timer,
    source = null,
    serial = 0,
    rendered = null,
    example = null,
    pane = "correct";
  const raf = () => new Promise((r) => setTimeout(r, 0));
  const current = () => files[frames[i].id];
  const guard = () => {
    if (cancel) throw Error("Cancelled.");
  };
  function stop() {
    if (playing && frames.length) {
      playing = false;
      source = null;
      preview();
      state();
    }
    playing = false;
    clearTimeout(timer);
    set("play", "▶ Play");
  }
  function state() {
    for (const el of all("button,select,input")) {
      const off = !el.dataset.pane && (busy || !frames.length);
      if (el.disabled !== off) el.disabled = off;
    }
    $("cancel").hidden = !busy;
    $("cancel").disabled = false;
    $("progress").hidden = !busy;
    for (const id of ["open", "file", "demo"]) $(id).disabled = busy;
    $("undo").disabled = busy || !undo.length;
    $("redo").disabled = busy || !redo.length;
    $("cut").disabled = busy || (!i && !frames[i]?.cut);
    $("unpin").disabled = busy || frames[i]?.key == null;
    root.setAttribute("aria-busy", String(busy));
  }
  function progress(msg, k, n) {
    $("progress").max = n;
    $("progress").value = k;
    tell(msg + " · " + k + " / " + n);
  }
  async function job(callback) {
    if (busy) return;
    stop();
    busy = true;
    cancel = false;
    drawing = false;
    drag = null;
    state();
    try {
      await callback();
    } catch (e) {
      tell(e.message || "Operation failed. Try a smaller sequence.");
    } finally {
      busy = false;
      state();
      paint();
    }
  }
  function snapshot() {
    return structuredClone({ s, frames, i });
  }
  function record(key = "") {
    stop();
    const now = Date.now();
    if (!key || key !== last || now - lastTime > 450) {
      undo.push(snapshot());
      if (undo.length > 40) undo.shift();
    }
    last = key;
    lastTime = now;
    redo = [];
  }
  function restore(a, b) {
    if (!a.length) return;
    stop();
    b.push(snapshot());
    ({ s, frames, i } = a.pop());
    last = "";
    refresh(true, true);
    tell("Sequence settings restored.");
  }
  function clear() {
    stop();
    serial++;
    example = source = rendered = null;
    files = [];
    frames = [];
    undo = [];
    redo = [];
    results = [];
    i = 0;
    strip.replaceChildren();
    drag = null;
    drawing = false;
    document.getElementById("lm-name").textContent = "Open a photo sequence";
    document.getElementById("lm-detail").textContent = "3 to 300 images";
    for (const id of ["counter", "measure", "info", "markers", "filename", "estimate"]) set(id, "");
    for (const c of [screen, graph]) c.width = 1;
    $("position").value = 1;
    $("before").hidden = $("after").hidden = true;
    state();
    tell("Drop a sequence here or choose Open sequence.");
  }
  function scaled(w, h, max) {
    const k = max ? Math.min(1, max / Math.max(w, h)) : 1;
    return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
  }
  async function decode(file) {
    try {
      return await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(file);
    } catch {
      throw Error("Cannot open " + file.name + ". Use a supported JPEG, PNG, WebP or AVIF photo.");
    }
  }
  function drawPhoto(f, bitmap, w, h) {
    const c = canvas(w, h),
      g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.fillStyle = "black";
    g.fillRect(0, 0, w, h);
    if (f.demo) {
      const t = f.id / 47,
        z = 1.05 + 0.12 * t,
        bw = bitmap.width / z,
        bh = (bw * h) / w;
      g.drawImage(bitmap, (bitmap.width - bw) * t, (bitmap.height - bh) * 0.47, bw, bh, 0, 0, w, h);
      const pix = g.getImageData(0, 0, w, h);
      E.apply(
        pix.data,
        E.lookup(-0.35 - 0.65 * t + 0.39 * Math.sin(2.6 * f.id) + 0.16 * Math.cos(f.id * 4.2), 0),
      );
      g.putImageData(pix, 0, 0);
    } else g.drawImage(bitmap, 0, 0, w, h);
    return c;
  }
  async function raster(f, max, video = false) {
    const bitmap = f.demo ? example : await decode(f.file);
    try {
      let [w, h] = scaled(f.w, f.h, max);
      if (video) {
        w -= w % 2;
        h -= h % 2;
      }
      return drawPhoto(f, bitmap, w, h);
    } finally {
      if (!f.demo) bitmap.close();
    }
  }
  const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  function sort() {
    frames.sort((a, b) => {
      const u = files[a.id],
        v = files[b.id];
      const d =
        s.sort === "natural" ? collator.compare(u.name, v.name) : s.sort === "date" ? u.time - v.time : 0;
      return (d || a.id - b.id) * (s.reverse ? -1 : 1);
    });
    i = 0;
  }
  function open(list) {
    return job(async () => {
      const demo = !list,
        n = demo ? 48 : list.length;
      if (n < 3 || n > 300) throw Error("Choose between 3 and 300 still images.");
      if (
        !demo &&
        list.some(
          (f) => !/^image\/(jpeg|png|webp|avif)$/i.test(f.type) && !/[.](jpe?g|jfif|png|webp|avif)$/i.test(f.name),
        )
      )
        throw Error("Select JPEG, PNG, WebP or AVIF stills. Develop RAW photos first.");
      let sample;
      const next = [];
      progress("Reading photos", 0, n);
      if (demo) {
        const res = await fetch(new URL("saliency-map-generator/assets/lake.jpg", base), {
          credentials: "omit",
        });
        if (!res.ok) throw Error("Example unavailable. Choose your own photos.");
        sample = await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(await res.blob());
      }
      try {
        for (let id = 0; id < n; id++) {
          guard();
          const file = list?.[id],
            bitmap = sample || (await decode(file));
          try {
            const f = {
              id,
              file,
              demo,
              name: demo ? "Moraine_" + String(id + 1).padStart(3, "0") + ".jpg" : file.name,
              time: file?.lastModified,
              w: demo ? 1280 : bitmap.width,
              h: demo ? 720 : bitmap.height,
            };
            if (f.w * f.h > 32e6 || Math.max(f.w, f.h) > 16000 || Math.min(f.w, f.h) < 16)
              throw Error(f.name + " exceeds the 32 MP limit or has a side outside 16–16,000 px.");
            const c = drawPhoto(f, bitmap, ...scaled(f.w, f.h, 224)),
              g = c.getContext("2d");
            f.meter = E.meter(g.getImageData(0, 0, c.width, c.height));
            // Keep playback lightweight, with a fixed pixel budget for the entire sequence.
            const thumb = canvas(...scaled(f.w, f.h, 130));
            thumb.getContext("2d").drawImage(c, 0, 0, thumb.width, thumb.height);
            f.thumb = thumb;
            const edge = Math.min(768, Math.floor(Math.sqrt(16e6 / n)));
            f.preview = drawPhoto(f, bitmap, ...scaled(f.w, f.h, edge));
            c.width = 1;
            next.push(f);
          } finally {
            if (!demo) bitmap.close();
          }
          progress("Reading photos", id + 1, n);
          if (id % 5 === 0) await raf();
        }
        guard();
      } catch (e) {
        sample?.close();
        throw e;
      }
      example?.close();
      example = sample;
      files = next;
      frames = next.map(({ id }) => ({ id }));
      s = { ...defaults };
      sort();
      undo = [];
      redo = [];
      last = "";
      split = 0.5;
      view = "split";
      source = null;
      rendered = null;
      $("format").value = "zip";
      $("size").value = "0";
      $("original").checked = false;
      tab("correct");
      refresh(true, true);
      tell(
        demo
          ? "Example · Simulated exposure changes on one photo. Press Play to compare."
          : "Check the sequence order. Draw a meter area on stable detail for scenes with movement.",
      );
    });
  }
  function shelf() {
    strip.replaceChildren(
      ...frames.map((f, j) => {
        const b = document.createElement("button"),
          photo = files[f.id];
        b.title = photo.name;
        b.setAttribute("aria-label", "Frame " + (j + 1) + " · " + photo.name);
        b.append(photo.thumb, document.createTextNode(j + 1));
        b.onclick = () => seek(j);
        return b;
      }),
    );
  }
  function refresh(meter = false, rebuild = false) {
    if (meter) for (const f of frames) Object.assign(f, E.measure(files[f.id].meter, s.box, s.method));
    results = E.solve(frames, s);
    if (rebuild) shelf();
    for (const k in defaults) if ($(k) && k !== "reverse") $(k).value = s[k];
    for (const k of ["strength", "radius", "limit", "bias", "protect"])
      set(
        k + "Out",
        k === "radius"
          ? s[k] + " frames"
          : k === "limit"
            ? s[k].toFixed(2) + " EV"
            : k === "bias"
              ? fmt(s[k])
              : s[k] + "%",
      );
    for (const b of all("[data-preset]"))
      press(
        b,
        presets[b.dataset.preset].every((v, j) => v === s[["mode", "strength", "radius", "limit"][j]]),
      );
    $("radius").parentElement.hidden = s.mode !== "smooth";
    for (const k of ["strength", "limit"]) $(k).parentElement.hidden = s.mode === "manual";
    set(
      "explain",
      {
        smooth: "Keep slow changes in light. Increase the radius to smooth longer fluctuations.",
        flat: "Use one median brightness level for each scene.",
        lock: "Use the chosen reference in each scene, or its first included frame.",
        manual: "Only overall exposure and keyframes affect the sequence.",
      }[s.mode],
    );
    const [x, y, r, b] = s.box;
    set(
      "area",
      (x === 0 && y === 0 && r === 1 && b === 1
        ? "Whole frame"
        : Math.round(100 * (r - x)) + "% wide × " + Math.round(100 * (b - y)) + "% high") +
        " · Choose a stable surface away from moving subjects.",
    );
    press($("reverse"), s.reverse);
    $("position").max = frames.length;
    set("markers", "");
    frames.forEach((f, j) => {
      if (f.key == null && !f.cut && !f.reference && !f.ignore) return;
      const marker = document.createElement("button");
      marker.textContent =
        j +
        1 +
        " " +
        [
          f.cut ? "Scene" : "",
          f.reference ? "Ref" : "",
          f.ignore ? "Excluded" : "",
          f.key == null ? "" : fmt(f.key),
        ]
          .filter(Boolean)
          .join(" ");
      marker.onclick = () => seek(j);
      $("markers").append(marker);
    });
    update();
    estimate();
  }
  function update() {
    const f = frames[i],
      file = current(),
      r = results[i];
    document.getElementById("lm-name").textContent = file.name;
    document.getElementById("lm-detail").textContent =
      file.w + " × " + file.h + " px · " + frames.length + " frames";
    set("filename", file.name);
    set(
      "info",
      (f.warning ? "Low detail in the meter area. " : "") +
        "Automatic " +
        fmt(r.auto) +
        " · Total " +
        fmt(r.delta) +
        (r.limited ? " · Correction limited" : ""),
    );
    set("counter", i + 1 + " / " + frames.length);
    $("position").value = i + 1;
    set("measure", fmt(r.delta) + (r.limited ? " · Limited" : f.warning ? " · Check area" : ""));
    $("key").value = r.key;
    set("keyOut", fmt(r.key));
    for (const k of ["ignore", "reference", "cut"]) press($(k), !!f[k]);
    const active = strip.children[i];
    for (const b of strip.querySelectorAll("[aria-pressed=true]")) press(b, false);
    press(active, true);
    const offset = active.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    if (offset < 0 || offset + active.offsetWidth > strip.clientWidth)
      strip.scrollLeft += offset - strip.clientWidth * 0.45;
    if (!playing) state();
    else {
      $("cut").disabled = !i && !f.cut;
      $("unpin").disabled = f.key == null;
    }
    plot();
    preview();
  }
  function seek(j) {
    if (!frames.length || busy) return;
    stop();
    last = "";
    i = E.clamp(j, 0, frames.length - 1);
    update();
  }
  // Coalesce scrubbing and allow only one high-resolution decode at a time.
  let sharpTimer,
    pendingSharp,
    decoding = false;
  function requestSharp(f, token) {
    clearTimeout(sharpTimer);
    sharpTimer = setTimeout(async () => {
      if (token !== serial) return;
      pendingSharp = { f, token };
      if (decoding) return;
      decoding = true;
      while (pendingSharp) {
        const request = pendingSharp;
        pendingSharp = null;
        if (request.token !== serial) continue;
        try {
          const c = await raster(request.f, 1200);
          if (request.token === serial) {
            rendered = c;
            paint();
          }
        } catch (e) {
          if (request.token === serial) tell(e.message);
        }
      }
      decoding = false;
    }, 85);
  }
  function preview() {
    const f = current();
    if (source !== f) {
      const token = ++serial;
      source = f;
      rendered = f.preview;
      paint();
      if (!playing) requestSharp(f, token);
    } else paint();
  }
  function play() {
    if (playing) {
      stop();
      return;
    }
    drawing = false;
    playing = true;
    set("play", "Ⅱ Pause");
    function step() {
      if (!playing) return;
      i = (i + 1) % frames.length;
      update();
      timer = setTimeout(step, 1000 / +$("speed").value);
    }
    step();
  }
  function fit(c) {
    const d = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(c.clientWidth * d),
      h = Math.round(c.clientHeight * d);
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    return [w, h, d];
  }
  let geom;
  function paint() {
    if (!frames.length || !rendered) return;
    const [w, h, d] = fit(screen);
    if (!w || !h) return;
    const k = Math.min(w / current().w, h / current().h);
    const a = Math.max(1, Math.round(current().w * k)),
      b = Math.max(1, Math.round(current().h * k));
    const x = Math.round((w - a) / 2),
      y = Math.round((h - b) / 2);
    geom = { x, y, a, b, d };
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(rendered, x, y, a, b);
    const p = Math.round(a * split);
    if (view !== "original" && results[i].delta !== 0) {
      const l = view === "split" ? p : 0;
      if (l < a) {
        const pixels = ctx.getImageData(x + l, y, a - l, b);
        E.apply(pixels.data, E.lookup(results[i].delta, s.protect));
        ctx.putImageData(pixels, x + l, y);
      }
    }
    if (view === "split") {
      ctx.fillStyle = "white";
      ctx.fillRect(x + p - d, y, 2 * d, b);
      ctx.beginPath();
      ctx.arc(x + p, h / 2, 15 * d, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1c3041";
      ctx.font = "bold " + 16 * d + "px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("↔", x + p, h / 2 + 5 * d);
    }
    const [u, v, r, t] = drag?.box || s.box;
    if (drawing || u || v || r < 1 || t < 1) {
      ctx.strokeStyle = "#54ffd6";
      ctx.lineWidth = d * 1.6;
      ctx.setLineDash([6 * d, 3 * d]);
      ctx.strokeRect(x + a * u, y + b * v, a * (r - u), b * (t - v));
      ctx.setLineDash([]);
    }
    $("before").hidden = view === "corrected";
    $("after").hidden = view === "original";
    for (const el of all("[data-view]")) press(el, el.dataset.view === view);
    for (const key of ["box", "select"]) press($(key), drawing);
    screen.style.cursor = drawing ? "crosshair" : view === "split" ? "ew-resize" : "default";
  }
  function plot() {
    if (!frames.length) return;
    const [w, h, d] = fit(graph),
      g = graph.getContext("2d");
    if (!w || !h) return;
    const vals = frames.flatMap((f, k) => [f.ev, results[k].after]).filter((x) => x != null);
    const hi = vals.length ? Math.max(...vals) + 0.15 : 1,
      lo = vals.length ? Math.min(...vals) - 0.15 : 0;
    const x = (j) => d * 45 + (j * (w - 55 * d)) / (frames.length - 1),
      y = (v) => 10 * d + ((hi - v) * (h - 20 * d)) / (hi - lo);
    g.clearRect(0, 0, w, h);
    g.font = 11 * d + "px sans-serif";
    for (let n = 0; n < 3; n++) {
      const v = lo + ((hi - lo) * n) / 2;
      g.fillStyle = "#516678";
      g.fillText(v.toFixed(2), 0, y(v) + 3 * d);
      g.fillStyle = "#dce4ea";
      g.fillRect(x(0), y(v), w - x(0), d);
    }
    for (const [values, color] of [
      [frames.map((f) => f.ev), "#b36028"],
      [results.map((r) => r.after), "#00745a"],
    ]) {
      g.beginPath();
      g.lineWidth = 2 * d;
      g.strokeStyle = color;
      let gap = true;
      values.forEach((v, j) => {
        if (v == null) {
          gap = true;
          return;
        }
        if (gap || frames[j].cut) g.moveTo(x(j), y(v));
        else g.lineTo(x(j), y(v));
        gap = false;
      });
      g.stroke();
    }
    frames.forEach((f, j) => {
      if (f.cut || j === i) {
        g.fillStyle = j === i ? "#1f3d52" : "#8c9eae";
        g.fillRect(x(j), 0, d * 1.5, h);
      }
      if (f.key != null || f.ignore || f.reference || j === i) {
        g.fillStyle = f.ignore ? "#ab3718" : f.reference ? "#6543b2" : "#00745a";
        g.beginPath();
        g.arc(x(j), y(results[j].after ?? lo), 4 * d, 0, Math.PI * 2);
        g.fill();
      }
    });
  }
  function point(e) {
    const rect = screen.getBoundingClientRect(),
      { x, y, a, b, d } = geom;
    return [
      E.clamp(((e.clientX - rect.left) * d - x) / a, 0, 1),
      E.clamp(((e.clientY - rect.top) * d - y) / b, 0, 1),
    ];
  }
  screen.onpointerdown = (e) => {
    if (busy || !frames.length || e.button || !geom || !e.isPrimary) return;
    stop();
    screen.setPointerCapture(e.pointerId);
    drag = { start: point(e) };
    screen.onpointermove(e);
  };
  screen.onpointermove = (e) => {
    if (!drag || busy) return;
    const [x, y] = point(e),
      [a, b] = drag.start;
    if (drawing) drag.box = [Math.min(x, a), Math.min(y, b), Math.max(x, a), Math.max(y, b)];
    else if (view === "split") split = E.clamp(x, 0.02, 0.98);
    paint();
  };
  screen.onpointerup = () => {
    if (!drag) return;
    const box = drag.box;
    drag = null;
    if (box) {
      if (box[2] - box[0] < 0.035 || box[3] - box[1] < 0.035) {
        tell("Draw a larger area inside the image.");
        paint();
        return;
      }
      meterArea(box);
    } else {
      source = null;
      preview();
    }
  };
  screen.onpointercancel = () => {
    drag = null;
    paint();
  };
  function meterArea(box) {
    record();
    drawing = false;
    s.box = box;
    refresh(true);
    tell("Metering updated for the whole sequence.");
  }
  function scrub(e) {
    if (e.buttons === 1)
      seek(
        Math.round(
          ((e.clientX - graph.getBoundingClientRect().left - 45) / (graph.clientWidth - 55)) *
            (frames.length - 1),
        ),
      );
  }
  graph.onpointerdown = (e) => {
    graph.setPointerCapture(e.pointerId);
    scrub(e);
  };
  graph.onpointermove = scrub;
  function tab(name) {
    pane = name;
    for (const b of all("[data-pane]")) {
      const selected = b.dataset.pane === name;
      press(b, selected);
      $(b.dataset.pane).hidden = !selected;
    }
    if (name === "output") estimate();
  }
  for (const b of all("[data-pane]")) b.onclick = () => tab(b.dataset.pane);
  for (const b of all("[data-view]"))
    b.onclick = () => {
      view = b.dataset.view;
      drawing = false;
      paint();
    };
  for (const b of all("[data-preset]"))
    b.onclick = () => {
      record();
      [s.mode, s.strength, s.radius, s.limit] = presets[b.dataset.preset];
      refresh();
    };
  for (const k of ["mode", "method", "radius", "strength", "limit", "bias", "protect", "sort", "key"]) {
    $(k).oninput = () => {
      record(k + i);
      const v = $(k).value;
      if (k === "key") frames[i].key = +v;
      else s[k] = typeof defaults[k] === "number" ? +v : v;
      if (k === "sort") {
        s.reverse = false;
        sort();
      }
      refresh(k === "method", k === "sort");
    };
  }
  function toggle(k) {
    record();
    const f = frames[i];
    if (k === "reference") {
      let start = i,
        end = i + 1;
      while (start && !frames[start].cut) start--;
      while (end < frames.length && !frames[end].cut) end++;
      for (const p of frames.slice(start, end)) p.reference = false;
      f.ignore = false;
      f.reference = true;
      s.mode = "lock";
    } else if (k === "pin") f.key = results[i].key;
    else if (k === "unpin") delete f.key;
    else {
      f[k] = !f[k];
      if (k === "ignore" && f.ignore) f.reference = false;
    }
    refresh();
  }
  for (const id of ["pin", "unpin", "reference", "ignore", "cut"]) $(id).onclick = () => toggle(id);
  const selectBox = () => {
    stop();
    drawing = !drawing;
    paint();
    tell(drawing ? "Drag across a stable part of the image." : "Area selection cancelled.");
  };
  const actions = {
    open: () => $("file").click(),
    demo: () => open(),
    clear: () => {
      example?.close();
      clear();
    },
    undo: () => restore(undo, redo),
    redo: () => restore(redo, undo),
    reset: () => {
      record();
      frames = files.map(({ id }) => ({ id }));
      s = { ...defaults };
      sort();
      drawing = false;
      split = 0.5;
      view = "split";
      refresh(true, true);
      tell("Default corrections restored.");
    },
    full: () => {
      press($("full"), root.classList.toggle("lm-big"));
      set("full", root.classList.contains("lm-big") ? "Exit" : "Expand");
    },
    whole: () => meterArea([0, 0, 1, 1]),
    center: () => meterArea([0.25, 0.25, 0.75, 0.75]),
    box: selectBox,
    select: selectBox,
    prev: () => seek(i - 1),
    next: () => seek(i + 1),
    play,
    reverse: () => {
      record();
      s.reverse = !s.reverse;
      sort();
      refresh(false, true);
    },
    export: () => {
      stop();
      tab("output");
      $("download").scrollIntoView({ block: "nearest" });
    },
    cancel: () => {
      cancel = true;
      tell("Stopping after this frame…");
    },
    download: () => save(false),
    cloud: () => save(true),
  };
  for (const [id, fn] of Object.entries(actions)) if ($(id)) $(id).onclick = fn;
  $("position").oninput = () => seek(+$("position").value - 1);
  $("file").onchange = () => {
    const list = [...$("file").files];
    $("file").value = "";
    if (list.length) open(list);
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    open([...e.dataTransfer.files]);
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (drawing) {
        drawing = false;
        drag = null;
        paint();
      } else if (root.classList.contains("lm-big")) actions.full();
      else stop();
      return;
    }
    if (!frames.length || busy || !root.contains(e.target) || e.target.matches("input,select,textarea"))
      return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      seek(i + (e.key === "ArrowLeft" ? -1 : 1));
    }
    if (e.code === "Space" && e.target === screen) {
      e.preventDefault();
      play();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? actions.redo() : actions.undo();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  new ResizeObserver(() => {
    paint();
    plot();
  }).observe($("stage"));
  function options() {
    const format = $("format").value,
      video = ["mp4", "webm"].includes(format),
      size = +$("size").value;
    return {
      format,
      video,
      max: video ? Math.min(size || 1920, 1920) : size,
      quality: +$("quality").value / 100,
      original: $("original").checked,
      fps: +$("fps").value,
      bitrate: +$("rate").value * 1e6,
    };
  }
  function estimate() {
    if (!frames.length) return;
    const { format, video, max, quality, fps } = options(),
      csv = format === "csv",
      one = ["jpg", "still"].includes(format);
    for (const k of ["rate", "fps"]) $(k).parentElement.hidden = !video;
    $("quality").parentElement.hidden = !["jpg", "zip"].includes(format);
    set("qualityOut", Math.round(quality * 100) + "%");
    $("original").parentElement.hidden = csv;
    $("size").parentElement.hidden = csv;
    const f = one ? current() : files[frames[0].id],
      dim = scaled(f.w, f.h, max);
    if (video) dim.forEach((v, k) => (dim[k] = v - (v % 2)));
    set(
      "estimate",
      csv
        ? "Includes source filenames, metered EV, corrections and markers."
        : video
          ? dim.join(" × ") +
            " px · " +
            (frames.length / fps).toFixed(2) +
            " seconds. Silent video, up to 1,920 px on the long edge. Codec availability depends on your browser."
          : (one ? "Current frame" : frames.length + " numbered frames · First frame") +
            " · " +
            dim.join(" × ") +
            " px. " +
            (one ? "" : "ZIP includes an exposure report. Limit 256 MB of encoded frames."),
    );
  }
  for (const k of ["format", "fps", "quality", "size", "original"]) $(k).oninput = estimate;
  function report(bypass = false) {
    const rows = [
      "frame,filename,measured_ev,automatic_ev,key_ev,applied_ev,scene_start,excluded,reference,low_detail",
    ];
    frames.forEach((f, j) => {
      const name = files[f.id].name.replace(/^[\s=+@-]/, (c) => "'" + c).replaceAll('"', '""');
      const r = results[j];
      rows.push(
        [
          j + 1,
          '"' + name + '"',
          f.ev?.toFixed(5) ?? "",
          r.auto.toFixed(5),
          r.key.toFixed(5),
          bypass ? 0 : r.delta.toFixed(5),
          +!!f.cut,
          +!!f.ignore,
          +!!f.reference,
          +!!f.warning,
        ].join(","),
      );
    });
    return rows.join("\r\n");
  }
  async function adjusted(j, opt) {
    guard();
    const c = await raster(files[frames[j].id], opt.max, opt.video);
    if (opt.original || !results[j].delta) return c;
    const g = c.getContext("2d"),
      lut = E.lookup(results[j].delta, s.protect);
    for (let y = 0; y < c.height; y += 256) {
      const data = g.getImageData(0, y, c.width, Math.min(256, c.height - y));
      E.apply(data.data, lut);
      g.putImageData(data, 0, y);
      if (y % 1024 === 0) {
        await raf();
        guard();
      }
    }
    return c;
  }
  async function movie(opt) {
    const { fps, format, bitrate } = opt,
      mp4 = format === "mp4";
    const dims = frames.map((f) => {
      const p = files[f.id];
      return scaled(p.w, p.h, opt.max).map((v) => v - (v % 2));
    });
    const [w, h] = dims[0];
    if (w < 2 || h < 2) throw Error("Frame is too narrow for video.");
    if (dims.some(([a, b]) => a !== w || b !== h))
      throw Error("Choose a smaller output size so all frames have matching dimensions, or use a ZIP.");
    if (!window.VideoEncoder) throw Error("Video encoding needs WebCodecs over HTTPS. Choose a ZIP instead.");
    const lib = await import(new URL("depth-motion-studio/vendor/encoder.mjs", base).href);
    let codec;
    for (const k of mp4 ? ["avc"] : ["vp9", "vp8"])
      if (await lib.canEncodeVideo(k, { width: w, height: h, bitrate })) {
        codec = k;
        break;
      }
    if (!codec) throw Error("This video encoder is unavailable. Try a smaller size or another format.");
    const c = canvas(w, h),
      g = c.getContext("2d");
    const output = new lib.Output({
      format: mp4 ? new lib.Mp4OutputFormat({ fastStart: "in-memory" }) : new lib.WebMOutputFormat(),
      target: new lib.BufferTarget(),
    });
    const source = new lib.CanvasSource(c, { codec, bitrate, keyFrameInterval: 2 });
    output.addVideoTrack(source, { frameRate: fps });
    await output.start();
    try {
      for (let j = 0; j < frames.length; j++) {
        const img = await adjusted(j, opt);
        g.drawImage(img, 0, 0);
        img.width = 1;
        await source.add(j / fps, 1 / fps);
        progress("Encoding video", j + 1, frames.length);
      }
      guard();
      await output.finalize();
      return new Blob([output.target.buffer], { type: "video/" + format });
    } catch (e) {
      try {
        await output.cancel();
      } catch {}
      throw e;
    }
  }
  async function save(cloud) {
    return job(async () => {
      const opt = options(),
        { format, video } = opt;
      let blob,
        name = "timelapse." + format;
      progress("Preparing export", 0, frames.length);
      if (format === "csv") blob = new Blob([report()], { type: "text/csv;charset=utf-8" });
      else if (video) blob = await movie(opt);
      else {
        const png = ["png", "still"].includes(format),
          zip = ["zip", "png"].includes(format),
          archive = zip ? new JSZip() : null;
        let bytes = 0;
        for (let j = zip ? 0 : i; j < (zip ? frames.length : i + 1); j++) {
          const c = await adjusted(j, opt);
          blob = await new Promise((resolve) =>
            c.toBlob(resolve, png ? "image/png" : "image/jpeg", opt.quality),
          );
          c.width = 1;
          if (!blob) throw Error("Cannot encode the frame. Choose a smaller size.");
          guard();
          name = "frame-" + String(j + 1).padStart(4, "0") + (png ? ".png" : ".jpg");
          if (zip) {
            bytes += blob.size;
            if (bytes > 256e6) throw Error("ZIP exceeds 256 MB. Reduce size or choose JPEG.");
            archive.file(name, blob);
            progress("Exporting photos", j + 1, frames.length);
          }
        }
        if (zip) {
          archive.file("exposure.csv", report(opt.original));
          name = "timelapse.zip";
          tell("Building ZIP…");
          blob = await archive.generateAsync({ type: "blob" });
        }
      }
      guard();
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Time-Lapse Deflicker" });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      tell(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
    });
  }
  open();
})();
