"use strict";
(() => {
  const E = slitEngine(),
    root = document.getElementById("lm"),
    $ = (id) => document.getElementById("ss-" + id);
  const set = (id, t) => ($(id).textContent = t),
    all = (q) => Array.from(root.querySelectorAll(q)),
    press = (b, on) => b.setAttribute("aria-pressed", String(on)),
    tell = (t) => (document.getElementById("lm-status").textContent = t);
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const cv = $("screen"),
    film = $("film"),
    graph = $("graph");
  const colors = { neutral: [0, 100, 100], rich: [0.1, 116, 134], soft: [0.2, 83, 78], mono: [0, 108, 0] };
  let project = null,
    s = E.defaults(120),
    cursor = 0,
    split = 0.5,
    view = "result",
    playing = false,
    timer = 0,
    pane = "scan",
    frame = 0;
  let undo = [],
    redo = [],
    key = "",
    when = 0,
    output = null,
    geom = null,
    dirty = true,
    drag = null,
    anchor = 32,
    busy = false,
    controller = null;
  const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  const delay = () => new Promise((r) => setTimeout(r, 0));
  function state() {
    for (const el of all("button,select,input")) el.disabled = !el.dataset.pane && (busy || !project);
    for (const id of ["open", "file", "demo"]) $(id).disabled = busy;
    $("undo").disabled = busy || !undo.length;
    $("redo").disabled = busy || !redo.length;
    $("cancel").disabled = !busy;
    $("cancel").hidden = !busy;
    $("progress").hidden = !busy;
    root.setAttribute("aria-busy", String(busy));
  }
  function progress(k, n, t) {
    $("progress").max = n;
    $("progress").value = k;
    tell(t + " · " + k + " / " + n);
  }
  function guard() {
    if (controller.signal.aborted) throw Error("Cancelled.");
  }
  async function job(fn) {
    if (busy) return;
    pause();
    busy = true;
    controller = new AbortController();
    drag = null;
    state();
    progress(0, 1, "Preparing");
    try {
      await fn();
    } catch (e) {
      tell(e.message || "Could not finish. Try a smaller file.");
    } finally {
      busy = false;
      controller = null;
      state();
      queue();
    }
  }
  function record(id = "") {
    const now = Date.now();
    if (!id || key !== id || now - when > 500) {
      undo.push(structuredClone(s));
      if (undo.length > 40) undo.shift();
    }
    redo = [];
    key = id;
    when = now;
  }
  function restore(a, b) {
    if (!a.length) return;
    pause();
    b.push(s);
    s = a.pop();
    key = "";
    sync();
  }
  function close(p) {
    if (!p) return;
    if (p.video) {
      p.video.removeAttribute("src");
      p.video.load();
      URL.revokeObjectURL(p.url);
    }
    if (p.panorama) p.panorama.width = 1;
    for (const item of p.items) item.proxy.width = 1;
  }
  function reset() {
    const w = project.w,
      h = project.h,
      k = Math.min(1, 1920 / Math.max(w, h));
    s = E.defaults(project.items.length);
    s.width = Math.max(32, Math.round(w * k));
    s.height = Math.max(32, Math.round(h * k));
    cursor = 0;
    split = 0.5;
    view = "result";
    anchor = 32;
  }
  function install(p) {
    pause();
    drag = null;
    if (project?.video && p?.video === project.video) {
      project.video = null;
    }
    close(project);
    project = p;
    output = null;
    undo = [];
    redo = [];
    key = "";
    if (!p) {
      state();
      document.getElementById("lm-name").textContent = "Choose a video or photos";
      document.getElementById("lm-detail").textContent = "2–300 photos or one video";
      for (const c of [cv, film, graph]) c.width = 1;
      for (const id of ["counter", "span", "clock", "summary", "sequence", "hint"]) set(id, "");
      $("label").hidden = true;
      geom = null;
      tell("Cleared the sequence.");
      return;
    }
    reset();
    tab("scan");
    document.getElementById("lm-name").textContent = p.name;
    document.getElementById("lm-detail").textContent =
      p.w + " × " + p.h + " px · " + p.items.length + " samples";
    $("videoOptions").hidden = !p.video;
    $("sortBox").hidden = p.type !== "photos";
    if (p.video) {
      $("from").value = p.start;
      $("to").value = p.stop;
      $("from").max = $("to").max = p.video.duration;
      $("samples").value = p.items.length;
    }
    $("order").value = "name";
    sync();
    tell(
      p.type === "demo"
        ? "Example · A moving light sculpture sampled at the center. Choose the Source view to move the slit."
        : p.type === "video"
          ? "Video sampled locally. Use Time to change the interval or sample count."
          : "Photos sorted by filename. Change the order under Time.",
    );
  }
  function validate(w, h) {
    if (!w || !h || Math.min(w, h) < 32 || Math.max(w, h) > 16000 || w * h > 32000000)
      throw Error("Use source frames up to 32 MP and between 32 and 16,000 px per side.");
  }
  async function decode(file) {
    try {
      return await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(file);
    } catch {
      throw Error("Cannot open " + file.name + ". Use supported JPEG, PNG, WebP or AVIF stills.");
    }
  }
  function proxy(img, w, h, n, offset = 0) {
    const k = Math.min(1, 640 / Math.max(w, h), Math.sqrt(18500000 / (n * w * h)));
    const c = make(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "black";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, offset, 0, w, h, 0, 0, c.width, c.height);
    return c;
  }
  function sort(order) {
    project.items.sort(
      (a, b) =>
        (order === "name"
          ? collator.compare(a.file.name, b.file.name)
          : order === "date"
            ? a.file.lastModified - b.file.lastModified
            : 0) || a.index - b.index,
    );
  }
  function ready(v, event, run) {
    return new Promise((resolve, reject) => {
      const signal = controller.signal;
      const fail = () =>
        finish(
          Error("This browser could not read the video. Try another codec or a numbered photo sequence."),
        );
      const abort = () => finish(Error("Cancelled.")),
        ok = () => finish(),
        id = setTimeout(fail, 18000);
      function finish(e) {
        clearTimeout(id);
        v.removeEventListener(event, ok);
        v.removeEventListener("error", fail);
        signal.removeEventListener("abort", abort);
        if (e) reject(e);
        else resolve();
      }
      v.addEventListener(event, ok);
      v.addEventListener("error", fail);
      signal.addEventListener("abort", abort);
      try {
        guard();
        run();
      } catch (e) {
        finish(e);
      }
    });
  }
  function timestamp(v) {
    if (typeof VideoFrame !== "function") return null;
    try {
      const frame = new VideoFrame(v);
      const t = frame.timestamp / 1000000;
      frame.close();
      return Number.isFinite(t) ? t : null;
    } catch {
      return null;
    }
  }
  // Some browsers snap a seek near a keyframe to a later presentation time.
  // Step back only on measured overshoot. Keep the corrected seek for export.
  async function seek(v, time, position = time) {
    let pts;
    for (let attempt = 0; attempt < 5; attempt++) {
      guard();
      if (v.readyState < 2 || v.seeking || Math.abs(v.currentTime - position) > 1e-6)
        await ready(v, "seeked", () => {
          v.currentTime = position;
        });
      guard();
      pts = timestamp(v);
      if (pts === null || pts <= time + 0.0001 || position === 0 || attempt === 4) break;
      position = Math.max(0, position - Math.max(0.0005, (pts - position) * 0.5));
    }
    return { pts, position };
  }
  async function sample(p, start, stop, n) {
    if (
      !Number.isFinite(stop) ||
      !Number.isFinite(start) ||
      start < 0 ||
      stop > p.video.duration + 0.00001 ||
      start >= stop ||
      !Number.isInteger(n) ||
      n < 2 ||
      n > 300
    )
      throw Error("Choose a valid video interval and 2–300 samples.");
    const items = [];
    for (let i = 0; i < n; i++) {
      const time = start + ((i + 0.5) * (stop - start)) / n;
      const sample = await seek(p.video, time);
      items.push({ time, ...sample, proxy: proxy(p.video, p.w, p.h, n) });
      progress(i + 1, n, "Sampling video");
    }
    install({ ...p, start, stop, items });
  }
  function open(files) {
    job(async () => {
      if (!files) {
        tell("Drawing example…");
        await delay();
        guard();
        const panorama = lightPanorama(),
          n = 240,
          items = [];
        for (let i = 0; i < n; i++) {
          guard();
          const offset = Math.floor(((i + 0.5) * 1920) / n);
          items.push({ offset, proxy: proxy(panorama, 1920, 1080, n, offset) });
          if (i % 30 === 0) {
            progress(i, n, "Preparing example");
            await delay();
          }
        }
        guard();
        install({ type: "demo", panorama, items, w: 1920, h: 1080, name: "Example · Light ribbons" });
        return;
      }
      const video = (f) => f.type.startsWith("video/") || /\.(mov|webm|mp4|m4v|ogv)$/i.test(f.name);
      if (files.some(video)) {
        if (files.length !== 1) throw Error("Open one video at a time, or choose only still images.");
        const v = document.createElement("video"),
          url = URL.createObjectURL(files[0]);
        v.muted = true;
        v.playsInline = true;
        v.preload = "auto";
        try {
          await ready(v, "loadedmetadata", () => (v.src = url));
          const w = v.videoWidth,
            h = v.videoHeight;
          validate(w, h);
          if (!Number.isFinite(v.duration) || v.duration <= 0)
            throw Error("The video must have a known duration.");
          await sample(
            { type: "video", name: files[0].name, w, h, url, video: v },
            0,
            v.duration,
            Math.max(2, Math.min(80, Math.ceil(v.duration * 24))),
          );
        } catch (e) {
          if (project?.video !== v) close({ video: v, url, items: [] });
          throw e;
        }
        return;
      }
      if (files.length < 2 || files.length > 300) throw Error("Choose 2–300 photos or one video.");
      const p = { type: "photos", items: [], name: files.length + " photographs" };
      for (const [index, file] of files.entries()) {
        if (
          !/^image\/(jpeg|png|webp|avif)$/i.test(file.type) &&
          !/[.](jpe?g|jfif|png|webp|avif)$/i.test(file.name)
        )
          throw Error("Choose JPEG, PNG, WebP or AVIF photos.");
        guard();
        const im = await decode(file);
        try {
          validate(im.width, im.height);
          if (!index) {
            p.w = im.width;
            p.h = im.height;
          }
          if (im.width !== p.w || im.height !== p.h)
            throw Error("All photos need identical dimensions. Check " + file.name + ".");
          p.items.push({ index, file, proxy: proxy(im, p.w, p.h, files.length) });
        } finally {
          im.close();
        }
        progress(index + 1, files.length, "Reading photos");
        if (index % 6 === 0) await delay();
      }
      guard();
      p.items.sort((a, b) => collator.compare(a.file.name, b.file.name));
      install(p);
    });
  }
  // Assemble only the requested columns of each decoded frame. A transpose handles rows.
  function compositor(cfg) {
    const horizontal = cfg.axis === "y",
      map = E.plan(cfg),
      span = horizontal ? cfg.width : cfg.height;
    const c = make(cfg.width, cfg.height),
      g = c.getContext("2d", { willReadFrequently: true });
    const pixels = g.createImageData(c.width, c.height),
      scratch = make(1, span),
      p = scratch.getContext("2d", { willReadFrequently: true });
    const max = Math.max(1, ...map.groups.map((l) => l.length));
    const constant = cfg.mode === "fixed";
    scratch.width = constant ? 1 : max;
    function frame(img, w, h, offset, lines) {
      const count = constant ? 1 : lines.length;
      p.setTransform(1, 0, 0, 1, 0, 0);
      p.fillStyle = "black";
      p.fillRect(0, 0, count, span);
      if (horizontal) p.setTransform(0, 1, 1, 0, 0, 0);
      p.imageSmoothingEnabled = false;
      for (let j = 0; j < count; j++) {
        const pos = E.index(lines[j].p, horizontal ? h : w);
        if (horizontal) p.drawImage(img, offset, pos, w, 1, 0, j, span, 1);
        else p.drawImage(img, offset + pos, 0, 1, h, j, 0, 1, span);
      }
      const data = p.getImageData(0, 0, count, span).data;
      E.apply(pixels.data, data, lines, constant ? 0 : count, cfg);
    }
    function finish() {
      E.grade(pixels.data, cfg);
      g.putImageData(pixels, 0, 0);
      scratch.width = 1;
      return c;
    }
    return { map, frame, finish };
  }
  function preview() {
    const k = Math.min(1, 1152 / Math.max(s.width, s.height));
    const cfg = {
      ...s,
      width: Math.max(1, Math.round(s.width * k)),
      height: Math.max(1, Math.round(s.height * k)),
    };
    const comp = compositor(cfg);
    comp.map.groups.forEach((lines, index) => {
      if (!lines.length) return;
      if (project.panorama) {
        comp.frame(project.panorama, project.w, project.h, project.items[index].offset, lines);
        return;
      }
      const c = project.items[index].proxy;
      comp.frame(c, c.width, c.height, 0, lines);
    });
    output = comp.finish();
    dirty = false;
  }
  function tab(name) {
    pane = name;
    for (const b of all("[data-pane]")) {
      const on = b.dataset.pane === name;
      press(b, on);
      $(b.dataset.pane).hidden = !on;
    }
    queue();
  }
  function sync(skip = "") {
    if (!project) return;
    cursor = E.clamp(cursor, s.start - 1, s.end - 1);
    for (const k of Object.keys(s)) {
      const el = $(k);
      if (!el) continue;
      if (el.type === "checkbox") el.checked = s[k];
      else if (skip !== k) el.value = s[k];
    }
    for (const k of [
      "slit",
      "wave",
      "cycles",
      "travel",
      "repeats",
      "exposure",
      "contrast",
      "sat",
      "quality",
    ]) {
      set(k + "Out", $(k).value + ({ exposure: " EV", cycles: "", repeats: "×" }[k] ?? "%"));
    }
    $("start").max = project.items.length - 1;
    $("end").max = project.items.length;
    $("cursor").min = s.start;
    $("cursor").max = s.end;
    for (const b of all("[data-mode]")) press(b, b.dataset.mode === s.mode);
    for (const b of all("[data-grade]"))
      press(
        b,
        colors[b.dataset.grade].every((v, j) => v === s[["exposure", "contrast", "sat"][j]]),
      );
    $("slit").parentElement.hidden = !["fixed", "sweep"].includes(s.mode);
    for (const k of ["wave", "cycles", "travel"]) $(k).parentElement.hidden = s.mode !== "sweep";
    set(
      "description",
      {
        fixed: "Sample the same line in each frame. Drag on Source to place it across moving subjects.",
        slice:
          "Read each position of the scene at a different moment. Try passing cars, dancers or moving water.",
        sweep: "Move the sampling line over time. Change the travel distance or add a wave.",
        draw: "Sketch your sampling path on the graph below. The bottom of the graph represents the last row or column.",
      }[s.mode],
    );
    const key = s.width + "x" + s.height;
    $("size").value = [...$("size").options].some((v) => v.value === key) ? key : "custom";
    $("quality").parentElement.hidden = !["jpeg", "webp"].includes($("format").value);
    set(
      "summary",
      s.width +
        " × " +
        s.height +
        " px · " +
        ((s.width * s.height) / 1e6).toFixed(2) +
        " MP · " +
        (s.axis === "x" ? s.width + " columns" : s.height + " rows"),
    );
    set("span", s.start + " – " + s.end + " · " + (s.end - s.start + 1) + " frames");
    const distinct =
      project.video && project.items.every((i) => i.pts != null)
        ? new Set(project.items.slice(s.start - 1, s.end).map((i) => i.pts)).size
        : null;
    set(
      "sequence",
      project.video
        ? "Selected video interval · " +
            project.start.toFixed(3) +
            " to " +
            project.stop.toFixed(3) +
            " seconds" +
            (distinct == null ? "" : " · " + distinct + " distinct frame times in selection")
        : project.type === "demo"
          ? "The example pans over an original light painting."
          : project.items[s.start - 1].file.name + " → " + project.items[s.end - 1].file.name,
    );
    state();
    queue(true);
  }
  function queue(update = false) {
    if (update) dirty = true;
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (project) paint();
      });
  }
  function fit(c) {
    const d = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(c.clientWidth * d)),
      h = Math.max(1, Math.round(c.clientHeight * d));
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    const g = c.getContext("2d");
    g.clearRect(0, 0, w, h);
    return { w, h, d, g };
  }
  function stripe(g, x, y, w, h, p, color, d) {
    g.fillStyle = color;
    if (s.axis === "x") g.fillRect(x + p * w - d, y, 2 * d, h);
    else g.fillRect(x, y + p * h - d, w, 2 * d);
  }
  function pathGraph() {
    if (pane !== "scan") return;
    const { g, w, h, d } = fit(graph);
    g.fillStyle = "#dae3eb";
    for (let j = 1; j < 8; j++) {
      g.fillRect((w * j) / 8, 0, d, h);
      if (j % 2 === 0) g.fillRect(0, (h * j) / 8, w, d);
    }
    g.lineWidth = d * 2;
    g.strokeStyle = "#007058";
    g.beginPath();
    for (let j = 0; j <= 256; j++) g.lineTo((j * w) / 256, d * 2 + E.path(j / 256, s) * (h - 4 * d));
    g.stroke();
    g.fillStyle = "#00634b";
    g.beginPath();
    g.arc((anchor * w) / 64, d * 2 + E.path(anchor / 64, s) * (h - 4 * d), 4 * d, 0, Math.PI * 2);
    g.fill();
  }
  function timeline() {
    const { g, w, h, d } = fit(film),
      count = Math.ceil(w / (84 * d)),
      n = project.items.length;
    for (let j = 0; j < count; j++) {
      const item = project.items[Math.round((j * (n - 1)) / Math.max(1, count - 1))].proxy;
      const a = Math.round((w * j) / count),
        b = Math.round((w * (j + 1)) / count),
        scale = Math.max((b - a) / item.width, h / item.height);
      g.save();
      g.beginPath();
      g.rect(a, 0, b - a - d, h);
      g.clip();
      g.drawImage(
        item,
        (a + b - item.width * scale) / 2,
        (h - item.height * scale) / 2,
        item.width * scale,
        item.height * scale,
      );
      g.restore();
    }
    const x = (w * (s.start - 1)) / n,
      r = (w * s.end) / n;
    g.fillStyle = "#091321b5";
    g.fillRect(0, 0, x, h);
    g.fillRect(r, 0, w - r, h);
    g.strokeStyle = "#078566";
    g.lineWidth = 2 * d;
    g.strokeRect(x + d, d, r - x - 2 * d, h - 2 * d);
    g.fillStyle = "#fff";
    g.fillRect(((cursor + 0.5) * w) / n - 1.5 * d, 0, 3 * d, h);
    $("cursor").value = cursor + 1;
    set("counter", cursor + 1 + " / " + n);
    const item = project.items[cursor];
    set(
      "clock",
      item.time != null ? item.time.toFixed(3) + " s" : item.file ? item.file.name.slice(-24) : "Light study",
    );
  }
  function paint() {
    if (dirty || !output) preview();
    const { w, h, d, g } = fit(cv),
      source = project.items[cursor].proxy;
    const ref = view === "source" ? source : output,
      k = Math.min(w / ref.width, h / ref.height);
    const a = Math.max(1, Math.round(ref.width * k)),
      b = Math.max(1, Math.round(ref.height * k)),
      x = Math.round((w - a) / 2),
      y = Math.round((h - b) / 2);
    geom = { x, y, a, b, d };
    const t = (cursor - s.start + 1.5) / (s.end - s.start + 1);
    let v = s.reverse ? 1 - t : t;
    if (s.curve === "in") v = Math.sqrt(v);
    if (s.curve === "out") v = 1 - Math.sqrt(1 - v);
    if (s.curve === "ease") {
      let lo = 0,
        hi = 1;
      for (let j = 0; j < 14; j++) {
        const m = (lo + hi) / 2;
        if (m * m * (3 - 2 * m) < v) lo = m;
        else hi = m;
      }
      v = lo;
    }
    if (view === "map") {
      const len = s.axis === "x" ? a : b;
      for (let j = 0; j < len; j++) {
        const v = E.time((j + 0.5) / len, s);
        g.fillStyle = "hsl(" + (211 - 183 * v) + ",75%," + (25 + 44 * v) + "%)";
        if (s.axis === "x") g.fillRect(x + j, y, 1, b);
        else g.fillRect(x, y + j, a, 1);
      }
    } else if (view === "source") {
      g.drawImage(source, x, y, a, b);
      for (let i = 0; i < s.repeats; i++)
        stripe(g, x, y, a, b, E.path((i + (s.bounce && i % 2 ? 1 - v : v)) / s.repeats, s), "#70ffcc", d);
    } else {
      g.drawImage(output, x, y, a, b);
      if (view === "split") {
        const z = x + split * a;
        g.save();
        g.beginPath();
        g.rect(x, y, split * a, b);
        g.clip();
        const m = Math.min(a / source.width, b / source.height);
        g.fillStyle = "#0b121d";
        g.fillRect(x, y, a, b);
        g.drawImage(
          source,
          x + (a - source.width * m) / 2,
          y + (b - source.height * m) / 2,
          source.width * m,
          source.height * m,
        );
        g.restore();
        g.fillStyle = "white";
        g.fillRect(z - d, y, d * 2, b);
        g.beginPath();
        g.arc(z, h / 2, 14 * d, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#10283b";
        g.font = "bold " + 16 * d + "px sans-serif";
        g.textAlign = "center";
        g.fillText("↔", z, h / 2 + 5 * d);
      }
    }
    if ((drag === "seek" || playing || drag === "film") && (view === "result" || view === "map")) {
      // Show every repeat of this instant, including alternating passes.
      for (let i = 0; i < s.repeats; i++)
        stripe(g, x, y, a, b, (i + (s.bounce && i % 2 ? 1 - v : v)) / s.repeats, "#ffffffba", d * 0.7);
    }
    $("label").hidden = view === "result";
    set(
      "label",
      view === "source"
        ? "Source · " + (cursor + 1)
        : view === "map"
          ? "Blue · Earlier     /     Gold · Later"
          : "Source    /    Composite",
    );
    set(
      "hint",
      {
        result: "Drag across the image to find the contributing frames. Play shows the source sequence.",
        source: "Drag the green line to set a fixed slit. Press Play to follow motion.",
        map: "Cool colors represent earlier frames and warm colors represent later frames.",
        split:
          "Drag to compare the current source frame with the composite. Press Play to animate the source.",
      }[view],
    );
    for (const el of all("[data-view]")) press(el, el.dataset.view === view);
    pathGraph();
    timeline();
  }
  function pause() {
    playing = false;
    clearTimeout(timer);
    set("play", "▶ Play");
  }
  function play() {
    if (playing) {
      pause();
      queue();
      return;
    }
    if (view !== "split") view = "source";
    playing = true;
    set("play", "Ⅱ Pause");
    function step() {
      if (!playing) return;
      cursor = cursor >= s.end - 1 ? s.start - 1 : cursor + 1;
      queue();
      timer = setTimeout(step, 1000 / +$("speed").value);
    }
    step();
  }
  function drawPath(pt, begin = false) {
    if (s.mode !== "draw") {
      s.knots = s.knots.map((v, j) => E.path(j / 64, s));
      s.mode = "draw";
    }
    E.draw(s.knots, begin ? pt : drag.last, pt);
    anchor = Math.round(pt.x * 64);
    if (drag && drag.kind === "draw") drag.last = pt;
    sync();
  }
  function pointer(el, e) {
    const r = el.getBoundingClientRect();
    return { x: E.clamp((e.clientX - r.left) / r.width), y: E.clamp((e.clientY - r.top) / r.height) };
  }
  function move(el, e, begin = false) {
    let p = pointer(el, e);
    if (el === graph) {
      drawPath(p, begin);
      return;
    }
    if (el === film) cursor = E.clamp(E.index(p.x, project.items.length), s.start - 1, s.end - 1);
    else {
      if (!geom) return;
      const { x, y, a, b } = geom;
      const u = E.clamp((p.x * cv.width - x) / a),
        v = E.clamp((p.y * cv.height - y) / b),
        pos = s.axis === "x" ? u : v;
      if (view === "split") split = u;
      else if (view === "source") {
        s.mode = "fixed";
        s.slit = Math.round(1000 * pos) / 10;
        sync();
      } else cursor = s.start - 1 + E.index(E.time(pos, s), s.end - s.start + 1);
    }
    queue();
  }
  for (const el of [cv, film, graph]) {
    el.onpointerdown = (e) => {
      if (!project || busy || e.button || !e.isPrimary) return;
      pause();
      el.setPointerCapture(e.pointerId);
      if (el === graph || (el === cv && view === "source")) record();
      drag = el === graph ? { kind: "draw" } : el === film ? "film" : "seek";
      move(el, e, true);
    };
    el.onpointermove = (e) => {
      if (drag && el.hasPointerCapture(e.pointerId)) move(el, e);
    };
    el.onlostpointercapture = () => {
      drag = null;
      queue();
    };
  }
  graph.onkeydown = (e) => {
    if (busy || !project || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    if (["ArrowRight", "ArrowLeft"].includes(e.key))
      anchor = E.clamp(anchor + (e.key === "ArrowRight" ? 1 : -1), 0, 64);
    else {
      record("path");
      drawPath(
        { x: anchor / 64, y: E.clamp(E.path(anchor / 64, s) + (e.key === "ArrowUp" ? -0.03 : 0.03)) },
        true,
      );
    }
    queue();
  };
  async function original(comp, index, lines) {
    const p = project,
      entry = p.items[index];
    if (p.video) {
      const { pts } = await seek(p.video, entry.time, entry.position);
      if (pts != null && entry.pts != null && Math.abs(pts - entry.pts) > 0.0001)
        throw Error("Video frame changed during export. Try a shorter clip or a numbered photo sequence.");
      comp.frame(p.video, p.w, p.h, 0, lines);
    } else if (p.type === "demo") comp.frame(p.panorama, p.w, p.h, entry.offset, lines);
    else {
      const img = await decode(entry.file);
      try {
        comp.frame(img, p.w, p.h, 0, lines);
      } finally {
        img.close();
      }
    }
  }
  function report() {
    const rows = [
      "output_line,axis,source_line,sample_a,sample_b,weight_b,seconds_a,seconds_b,decoded_seconds_a,decoded_seconds_b",
    ];
    const dim = s.axis === "x" ? project.w : project.h;
    for (const row of E.plan(s).rows) {
      rows.push(
        [
          row.dst + 1,
          s.axis,
          E.index(row.p, dim) + 1,
          row.a + 1,
          row.b + 1,
          (row.mix / 255).toFixed(8),
          project.items[row.a].time?.toFixed(6) ?? "",
          project.items[row.b].time?.toFixed(6) ?? "",
          project.items[row.a].pts?.toFixed(6) ?? "",
          project.items[row.b].pts?.toFixed(6) ?? "",
        ].join(","),
      );
    }
    return new Blob([rows.join("\r\n")], { type: "text/csv" });
  }
  function download(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function save(cloud) {
    job(async () => {
      E.settings(s, project.items.length);
      const fmt = $("format").value,
        name = "slit-scan." + (fmt === "jpeg" ? "jpg" : fmt);
      let blob;
      if (fmt === "csv") blob = report();
      else {
        const comp = compositor(s);
        const jobs = comp.map.groups.map((lines, index) => ({ lines, index })).filter((j) => j.lines.length);
        for (const [k, j] of jobs.entries()) {
          guard();
          await original(comp, j.index, j.lines);
          progress(k + 1, jobs.length, "Rendering full size");
          if (k % 6 === 0) await delay();
        }
        guard();
        tell("Encoding still image…");
        const c = comp.finish(),
          mime = "image/" + fmt;
        blob = await new Promise((r) => c.toBlob(r, mime, +$("quality").value / 100));
        c.width = 1;
        if (!blob || blob.type !== mime)
          throw Error("Cannot encode this size or format. Choose a smaller PNG.");
      }
      guard();
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        $("cancel").disabled = true;
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Slit-Scan Studio" });
      } else download(name, blob);
      tell(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
    });
  }
  function dimensions(w, h) {
    if (
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      Math.min(w, h) < 32 ||
      Math.max(w, h) > 8192 ||
      w * h > 16e6
    ) {
      tell("Use whole pixels, 32–8,192 on each side, up to 16 megapixels.");
      sync();
      return;
    }
    record();
    s.width = w;
    s.height = h;
    sync();
    tell("Output size updated.");
  }
  function trim(id, n) {
    if (
      !Number.isInteger(n) ||
      n < 1 ||
      n > project.items.length ||
      (id === "start" && n >= s.end) ||
      (id === "end" && n <= s.start)
    ) {
      tell("Keep at least two frames in the selection.");
      sync();
      return;
    }
    record();
    s[id] = n;
    sync();
  }
  for (const b of all("[data-view]"))
    b.onclick = () => {
      pause();
      view = b.dataset.view;
      queue();
    };
  for (const b of all("[data-pane]")) b.onclick = () => tab(b.dataset.pane);
  for (const b of all("[data-mode]"))
    b.onclick = () => {
      record();
      pause();
      const m = b.dataset.mode;
      if (m === "draw" && s.mode !== "draw") s.knots = s.knots.map((_, j) => E.path(j / 64, s));
      if (m === "sweep" && !s.wave) s.wave = 13;
      s.mode = m;
      view = "result";
      sync();
    };
  for (const b of all("[data-grade]"))
    b.onclick = () => {
      record();
      [s.exposure, s.contrast, s.sat] = colors[b.dataset.grade];
      view = "result";
      sync();
    };
  for (const id of [
    "slit",
    "travel",
    "cycles",
    "wave",
    "axis",
    "blend",
    "repeats",
    "bounce",
    "curve",
    "reverse",
    "exposure",
    "contrast",
    "sat",
    "format",
    "quality",
  ]) {
    $(id).oninput = () => {
      const el = $(id);
      if (!(id in s)) {
        sync();
        return;
      }
      record(id);
      s[id] = el.type === "checkbox" ? el.checked : typeof s[id] === "number" ? +el.value : el.value;
      if (id !== "slit" && view === "source") {
        pause();
        view = "result";
      }
      sync(id);
    };
  }
  $("cursor").oninput = () => {
    pause();
    cursor = +$("cursor").value - 1;
    queue();
  };
  for (const id of ["start", "end"]) $(id).onchange = () => trim(id, +$(id).value);
  for (const id of ["width", "height"])
    $(id).onchange = () => dimensions(+$("width").value, +$("height").value);
  $("size").onchange = () => {
    const v = $("size").value;
    if (v === "custom") {
      $("width").focus();
      return;
    }
    if (v === "source") dimensions(project.w, project.h);
    else dimensions(...v.split("x").map(Number));
  };
  $("order").onchange = () => {
    pause();
    sort($("order").value);
    sync();
    tell("Reordered by " + $("order").selectedOptions[0].text + ".");
  };
  const actions = {
    open: () => $("file").click(),
    demo: () => open(),
    clear: () => install(null),
    reset: () => {
      pause();
      record();
      reset();
      sync();
      tell("Scan controls reset. Media order is unchanged.");
    },
    undo: () => restore(undo, redo),
    redo: () => restore(redo, undo),
    play,
    prev: () => {
      pause();
      cursor = Math.max(s.start - 1, cursor - 1);
      queue();
    },
    next: () => {
      pause();
      cursor = Math.min(s.end - 1, cursor + 1);
      queue();
    },
    in: () => trim("start", cursor + 1),
    out: () => trim("end", cursor + 1),
    all: () => {
      record();
      s.start = 1;
      s.end = project.items.length;
      sync();
    },
    straight: () => {
      record();
      s.mode = "fixed";
      s.slit = 50;
      sync();
    },
    full: () => {
      press($("full"), root.classList.toggle("lm-big"));
      set("full", root.classList.contains("lm-big") ? "Exit" : "Expand");
    },
    export: () => {
      pause();
      tab("save");
      $("download").scrollIntoView({ block: "nearest" });
    },
    download: () => save(false),
    cloud: () => save(true),
    cancel: () => controller?.abort(),
    preset: () =>
      download(
        "slit-scan.json",
        new Blob(
          [JSON.stringify({ type: "photozone.slit.v1", count: project.items.length, settings: s }, null, 2)],
          { type: "application/json" },
        ),
      ),
    restore: () => $("json").click(),
    resample: () => job(() => sample(project, +$("from").value, +$("to").value, +$("samples").value)),
  };
  for (const [id, f] of Object.entries(actions)) if ($(id)) $(id).onclick = f;
  $("file").onchange = () => {
    const list = [...$("file").files];
    $("file").value = "";
    if (list.length) open(list);
  };
  $("json").onchange = () => {
    const file = $("json").files[0];
    $("json").value = "";
    if (!file) return;
    job(async () => {
      if (file.size > 32000) throw Error("Select a saved Slit-Scan Studio settings file.");
      const obj = JSON.parse(await file.text());
      if (
        obj?.type !== "photozone.slit.v1" ||
        !Number.isInteger(obj.count) ||
        obj.count < 2 ||
        obj.count > 300
      )
        throw Error("Unrecognized settings file.");
      const next = E.settings(obj.settings, obj.count),
        n = project.items.length;
      next.start = E.clamp(Math.floor(((next.start - 1) * n) / obj.count) + 1, 1, n - 1);
      next.end = E.clamp(Math.ceil((next.end * n) / obj.count), next.start + 1, n);
      guard();
      record();
      s = next;
      sync();
      tell("Settings applied. Trim positions follow the length of this sequence.");
    });
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    const list = [...e.dataTransfer.files];
    if (list.length) open(list);
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("lm-big")) {
      actions.full();
      return;
    }
    if (!project || busy || drag || !root.contains(e.target) || e.target.matches("input,select")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? actions.redo() : actions.undo();
    }
    if (e.target === cv) {
      if (e.code === "Space") {
        e.preventDefault();
        play();
      }
      if (e.key === "ArrowRight") actions.next();
      if (e.key === "ArrowLeft") actions.prev();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pause();
      queue();
    }
  });
  new ResizeObserver(() => queue()).observe($("stage"));
  open();
})();
