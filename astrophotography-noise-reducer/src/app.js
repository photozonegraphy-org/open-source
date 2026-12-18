(() => {
  "use strict";
  const root = new URL("../", document.currentScript.src).href;
  const box = document.getElementById("astro"),
    $ = (id) => box.querySelector("#" + id),
    all = (s) => box.querySelectorAll(s);
  const { defaults } = Astro,
    clamp = (a, b, c) => Math.min(c, Math.max(b, a));
  const sliders = {
    luma: ["Luminance", 0, 100, 1, "%"],
    color: ["Color noise", 0, 100, 1, "%"],
    detail: ["Preserve texture", 0, 100, 1, "%"],
    shadows: ["Favor shadows", 0, 100, 1, "%"],
    sigma: ["Noise σ", 0, 40, 0.1, ""],
    hot: ["Hot pixels", 0, 15, 0.5, " σ"],
    stars: ["Star protection", 0, 100, 1, "%"],
    threshold: ["Detection threshold", 1, 10, 0.25, " σ"],
    exposure: ["Exposure", -3, 3, 0.05, " EV"],
    black: ["Black point", 0, 30, 0.1, ""],
    stretch: ["Asinh stretch", 0, 60, 0.5, ""],
    saturation: ["Saturation", 0, 180, 1, "%"],
  };
  const presets = {
    default: {},
    faint: { stars: 100, threshold: 1.75, luma: 52, detail: 70 },
    milky: { luma: 76, shadows: 55, detail: 56, stars: 92 },
    nebula: { detail: 85, color: 54, luma: 58, threshold: 2.75 },
    compressed: { luma: 92, color: 95, detail: 28, stars: 93, sigma: 3 },
    grain: { luma: 95, color: 95, detail: 22, stars: 90 },
    color: { luma: 0, color: 98 },
    mono: { luma: 85, color: 0 },
  };
  $("preset").add(
    new Option("Compressed sky · σ 3", "compressed"),
    $("preset").querySelector("[value=custom]"),
  );
  const advice = {
    classic: "Three spatial scales. No download. Start here to compare sky grain and faint detail.",
    small: "Quick local estimate from six brightness features. Downloads on selection.",
    medium: "Two hidden layers use local gradients and structure. A balance of speed and detail.",
    advanced:
      "Three hidden layers compare 20 features per pixel. Slowest on large images. Inspect before exporting.",
  };
  for (const div of all("[data-controls]"))
    for (const key of div.dataset.controls.split(" ")) {
      const [name, min, max, step] = sliders[key];
      div.insertAdjacentHTML(
        "beforeend",
        "<label>" +
          name +
          '<output id="v-' +
          key +
          '"></output><input type="range" min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '" data-param="' +
          key +
          '"></label>',
      );
    }
  const create = () => document.createElement("canvas");
  const base = create(),
    result = create(),
    mark = create(),
    special = create(),
    brush = create();
  const screen = $("view"),
    ctx = screen.getContext("2d"),
    brushCtx = brush.getContext("2d", { willReadFrequently: true });
  let w = 0,
    h = 0,
    wide = false,
    worker,
    waiting,
    busy = false,
    saving = false,
    cloud = false;
  let opt = { ...defaults },
    view = "split",
    mode = "pan",
    pct = 0.5,
    fit = true,
    z = 1,
    cx = 0,
    cy = 0,
    hold = false,
    drag = null;
  let history = [],
    future = [],
    strokes = [],
    actionKey = "",
    dirtyMask = false;
  let id = 0,
    done = -1,
    timer,
    stats,
    metrics,
    name = "",
    requestFrame;
  function status(s) {
    $("status").textContent = s;
  }
  function buttons() {
    const disabled = busy || saving || !w || done !== id;
    for (const key of ["download", "cloud", "report"]) if ($(key)) $(key).disabled = disabled;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
  }
  function showProgress(label, value = 0) {
    $("progress").value = value;
    $("busy").hidden = !label;
    $("busy").textContent = label || "";
  }
  function snapshot() {
    return { opt: { ...opt }, strokes: strokes.slice() };
  }
  function checkpoint(key = "") {
    if (!key || actionKey !== key) {
      history.push(snapshot());
      if (history.length > 25) history.shift();
    }
    actionKey = key;
    future = [];
    buttons();
  }
  function restore(from, to) {
    if (!from.length) return;
    actionKey = "";
    to.push(snapshot());
    ({ opt, strokes } = from.pop());
    redrawMask();
    sync();
    schedule();
  }
  function sync() {
    for (const el of all("[data-param]")) {
      const key = el.dataset.param;
      el.value = opt[key];
      if (key === "model") continue;
      const label =
        key === "sigma" && !opt[key]
          ? "Auto"
          : key === "hot" && !opt[key]
            ? "Off"
            : opt[key] + sliders[key][4];
      $("v-" + key).textContent = label;
      el.setAttribute("aria-valuetext", label);
    }
    $("advice").textContent = advice[opt.model];
    $("preset").value =
      Object.keys(presets).find((p) =>
        ["luma", "color", "stars", "detail", "threshold", "shadows", "sigma"].every(
          (k) => opt[k] === (presets[p][k] ?? defaults[k]),
        ),
      ) || "custom";
    buttons();
  }
  function schedule(delay = 0) {
    clearTimeout(timer);
    id++;
    buttons();
    if (!worker) return;
    showProgress("Updating…");
    inspection.setAttribute("aria-busy", "true");
    $("changed").textContent = "Updating…";
    timer = setTimeout(() => {
      const data = { id, type: "render", opt };
      if (dirtyMask) {
        data.mask = null;
        if (strokes.length) {
          const pixels = brushCtx.getImageData(0, 0, w, h).data;
          data.mask = new Uint8Array(w * h);
          for (let i = 0; i < data.mask.length; i++) data.mask[i] = pixels[i * 4 + 3];
        }
        dirtyMask = false;
      }
      worker.postMessage(data, data.mask ? [data.mask.buffer] : []);
    }, delay);
  }
  function layer(canvas, data) {
    canvas.getContext("2d").putImageData(new ImageData(data, w, h), 0, 0);
  }
  // Matched regions stay at the same scale regardless of the fit preview.
  const inspection = document.createElement("div");
  inspection.id = "inspection";
  inspection.hidden = true;
  inspection.innerHTML = `<div class="an-detailhead"><strong>Same area · 2×</strong><span id="changed"></span></div>
    <div class="an-pair"><div><canvas id="originalPixels" aria-label="Original detail"></canvas><span>Original</span></div>
    <div><canvas id="resultPixels" aria-label="Result detail"></canvas><span>Result</span></div></div>`;
  box.querySelector(".an-meter").before(inspection);
  let patch = null,
    patchFrame;
  function inspectPair() {
    if (patchFrame || !metrics || !w || inspection.hidden) return;
    patchFrame = requestAnimationFrame(() => {
      patchFrame = null;
      if (!metrics || !w || inspection.hidden) return;
      const width = Math.min(w, Math.max(1, Math.floor($("originalPixels").clientWidth / 2)));
      const height = Math.min(h, 44);
      const left = clamp(Math.round((patch?.x ?? cx) - width / 2), 0, w - width);
      const top = clamp(Math.round((patch?.y ?? cy) - height / 2), 0, h - height);
      for (const [canvas, source] of [
        [$("originalPixels"), base],
        [$("resultPixels"), result],
      ]) {
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const context = canvas.getContext("2d");
        context.clearRect(0, 0, width, height);
        context.drawImage(source, left, top, width, height, 0, 0, width, height);
      }
    });
  }
  function metricsView(d) {
    inspection.hidden = false;
    const percent = (100 * d.changed) / (d.pixels || 1);
    $("changed").textContent =
      d.changed == null
        ? ""
        : d.changed.toLocaleString("en-US") +
          " pixels changed · " +
          (percent > 0 && percent < 0.1 ? "<0.1" : percent.toFixed(1)) +
          "%";
    inspection.removeAttribute("aria-busy");
    metrics = d;
    $("noise").textContent = stats[0].toFixed(2) + " → " + d.after[0].toFixed(2);
    $("coverage").textContent = (d.held * 100).toFixed(1) + "%";
    $("diff").textContent = d.change.toFixed(2);
    $("clipInfo").textContent = d.clipped.toLocaleString("en-US") + " white pixels in the 8-bit preview.";
    const a = $("hist"),
      c = a.getContext("2d");
    c.clearRect(0, 0, a.width, a.height);
    const max = Math.max(1, ...d.hist);
    c.fillStyle = "#157267";
    for (let i = 0; i < 256; i++) {
      const v = (Math.log1p(d.hist[i]) / Math.log1p(max)) * 98;
      c.fillRect((i * a.width) / 256, 100 - v, 2, v);
    }
  }
  function allocate(el) {
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
  }
  function overlay(protect) {
    if (view !== "mask") return;
    allocate(mark);
    const im = new ImageData(w, h);
    for (let i = 0; i < protect.length; i++) {
      im.data[i * 4 + 1] = 236;
      im.data[i * 4 + 2] = 193;
      im.data[i * 4 + 3] = protect[i] * 0.77;
    }
    mark.getContext("2d").putImageData(im, 0, 0);
  }
  $("divider").insertAdjacentHTML(
    "afterend",
    '<label class="push" id="diffLabel" hidden>Difference gain <select id="diffGain"><option value="4">4×</option><option value="16">16×</option><option value="32">32×</option></select></label>',
  );
  $("diffGain").onchange = () => {
    box.querySelector('[data-view="delta"]').textContent = "Difference ×" + $("diffGain").value;
    if (w) {
      difference();
      draw();
    }
  };
  function difference() {
    const gain = +$("diffGain").value;
    allocate(special);
    const a = base.getContext("2d").getImageData(0, 0, w, h);
    const b = result.getContext("2d").getImageData(0, 0, w, h);
    for (let i = 0; i < a.data.length; i += 4) {
      for (let j = 0; j < 3; j++) a.data[i + j] = Math.abs(a.data[i + j] - b.data[i + j]) * gain;
    }
    special.getContext("2d").putImageData(a, 0, 0);
  }
  function fileInfo() {
    const f = $("format").value;
    $("download").textContent = "Download " + { png: "PNG", jpeg: "JPEG", webp: "WebP", mask: "mask" }[f];
    $("qlabel").hidden = !["jpeg", "webp"].includes(f);
    $("fileinfo").textContent =
      w + " × " + h + " px · " + (wide && f === "png" ? "16" : "8") + " bits per channel";
  }
  function download(blob, file) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function endSave() {
    saving = false;
    for (const el of box.children) el.inert = false;
    showProgress();
    buttons();
  }
  async function deliver({ blob, format }) {
    const file =
      name +
      (format === "mask"
        ? "-protection.png"
        : "-denoised." + { png: "png", jpeg: "jpg", webp: "webp" }[format]);
    endSave();
    try {
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        await window.PZCCloudSave.save([{ name: file, blob }], {
          folder: "Tools/Astrophotography Noise Reducer",
        });
      } else download(blob, file);
      status(file + " · " + (blob.size / 1e6).toFixed(2) + " MB");
    } catch (e) {
      status(e.message);
    }
  }
  function exportImage(upload) {
    if (done !== id || saving || busy || !worker) return;
    saving = true;
    cloud = upload;
    buttons();
    for (const el of box.children) el.inert = true;
    showProgress("Encoding full resolution…", 100);
    worker.postMessage({ type: "save", format: $("format").value, quality: +$("quality").value, id });
  }
  function fail(message) {
    if (saving) endSave();
    busy = false;
    buttons();
    showProgress();
    inspection.hidden = true;
    status(message || "Could not process this photo. Open a smaller file or try Wavelet.");
  }
  function open(file) {
    if (saving) return;
    waiting?.terminate();
    const url = URL.createObjectURL(
      new Blob(
        [
          fastNet.toString(),
          "\n",
          buildAstro.toString(),
          "\n",
          astroCodec.toString(),
          "\n(",
          astroWorker.toString(),
          ")(",
          JSON.stringify(root),
          ")",
        ],
        { type: "text/javascript" },
      ),
    );
    let candidate;
    try {
      candidate = new Worker(url);
    } catch (e) {
      fail(e.message);
      return;
    } finally {
      URL.revokeObjectURL(url);
    }
    waiting = candidate;
    busy = true;
    buttons();
    showProgress("Reading pixels…");
    function error(msg) {
      if (candidate === waiting) {
        candidate.terminate();
        waiting = null;
      } else if (candidate !== worker) return;
      fail(msg);
    }
    candidate.onerror = (e) => error(e.message);
    candidate.onmessage = ({ data: d }) => {
      if (candidate !== worker && candidate !== waiting) return;
      if (d.type === "resize") {
        const ok = confirm(
          "This photo is " +
            d.width +
            " × " +
            d.height +
            " px. Full-resolution editing supports up to 12 MP. Open a smaller copy? The preview and export will both be " +
            d.w +
            " × " +
            d.h +
            " px. Your original stays unchanged.",
        );
        candidate.postMessage({ type: "resize", ok });
        return;
      }
      if (d.type === "source") {
        worker?.terminate();
        worker = candidate;
        waiting = null;
        busy = false;
        history = [];
        future = [];
        strokes = [];
        actionKey = "";
        dirtyMask = false;
        drag = null;
        hold = false;
        ({ w, h, wide, stats } = d);
        name = file ? file.name.replace(/\.[^.]+$/, "") : "photozone-night";
        $("filename").textContent = (file ? file.name : "Example") + " · " + w + " × " + h + " · " + d.format;
        for (const el of [base, result]) {
          el.width = w;
          el.height = h;
        }
        for (const el of [brush, special, mark]) el.width = 0;
        layer(base, d.rgba);
        layer(result, d.rgba);
        $("measurement").textContent = "";
        split(0.5);
        metrics = null;
        inspection.hidden = true;
        patch = null;
        opt = { ...defaults };
        fit = true;
        cx = w / 2;
        cy = h / 2;
        for (const k of ["diff", "noise", "coverage"]) $(k).textContent = "—";
        $("hist").getContext("2d").clearRect(0, 0, 420, 100);
        $("clipInfo").textContent = "";
        fileInfo();
        setPanel("reduce");
        setView("split");
        sync();
        schedule();
        return;
      }
      if (d.type === "sample") {
        checkpoint();
        opt.sigma = clamp(Math.round(d.sigma * 10) / 10, 0.1, 40);
        $("measurement").textContent =
          d.size + " × " + d.size + " px · measured σ " + d.sigma.toFixed(2) + " · applied " + opt.sigma;
        sync();
        setView("split");
        schedule();
        return;
      }
      if (d.id !== undefined && d.id !== id) return;
      if (d.type === "error") {
        error(d.message);
        return;
      }
      if (d.type === "progress") {
        showProgress(d.label + " · " + d.value + "%", d.value);
        return;
      }
      if (d.type === "file") {
        deliver(d);
        return;
      }
      if (d.type === "result") {
        layer(result, d.rgba);
        overlay(d.protect);
        d.rgba = null;
        metricsView(d);
        if (view === "delta") difference();
        done = id;
        buttons();
        showProgress("", 100);
        draw();
        const warn =
          d.changed === 0
            ? "No pixels changed. Check the strengths, mask or try Compressed sky. "
            : d.visible === 0
              ? "Changes are below 8-bit preview precision. Export 16-bit PNG to keep them. "
              : d.change < 0.45
                ? "Subtle change. Check the 2× detail or try Compressed sky. "
                : stats[0] > 8 && !opt.sigma
                  ? "High texture or noise. Auto σ capped at 8. "
                  : stats[0] === 0 && !opt.sigma
                    ? "Very low estimated noise. Inspect at 100%. "
                    : "";
        status(
          warn +
            "Ready · " +
            d.elapsed +
            " ms · " +
            (mode === "pan"
              ? "Point at the image to compare details. Hold Space for original."
              : "Paint on the photo to adjust protection."),
        );
      }
    };
    candidate.postMessage({ type: "load", file });
  }
  function draw() {
    if (requestFrame) return;
    requestFrame = requestAnimationFrame(() => {
      requestFrame = null;
      if (!w) return;
      const W = screen.width,
        H = screen.height,
        dpr = screen.width / screen.clientWidth;
      if (!W || !H) return;
      if (fit) {
        z = Math.min(W / w, H / h);
        cx = w / 2;
        cy = h / 2;
      }
      const xedge = Math.min(w / 2, W / (2 * z)),
        yedge = Math.min(h / 2, H / (2 * z));
      cx = clamp(cx, xedge, w - xedge);
      cy = clamp(cy, yedge, h - yedge);
      const x = Math.round(W / 2 - cx * z),
        y = Math.round(H / 2 - cy * z);
      const line = W / 2 + (pct - 0.5) * Math.min(W, w * z);
      inspectPair();
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = z < 1;
      ctx.imageSmoothingQuality = "high";
      function show(el) {
        if (!el.width) return;
        ctx.drawImage(el, x, y, w * z, h * z);
      }
      const v = hold ? "before" : view;
      if (v === "delta") show(special);
      else if (v === "after") show(result);
      else show(base);
      if (v === "mask") {
        show(mark);
        if (drag?.kind === "brush") {
          ctx.globalAlpha = 0.52;
          show(brush);
          ctx.globalAlpha = 1;
        }
      }
      if (v === "split") {
        ctx.save();
        ctx.beginPath();
        ctx.rect(line, 0, W - line, H);
        ctx.clip();
        ctx.clearRect(line, 0, W - line, H);
        show(result);
        ctx.restore();
        ctx.fillStyle = "#fff";
        ctx.fillRect(line - dpr, Math.max(0, y), 2 * dpr, Math.min(H, h * z));
        ctx.beginPath();
        ctx.arc(line, H / 2, 14 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.textAlign = "center";
        ctx.font = "bold " + 15 * dpr + "px Arial";
        ctx.fillStyle = "#13233a";
        ctx.fillText("↔", line, H / 2 + 5 * dpr);
        for (const [label, pos] of [
          ["Original", Math.max(0, x) + 45 * dpr],
          ["Result", Math.min(W, x + w * z) - 45 * dpr],
        ]) {
          if (label === "Original" ? line < pos + 33 * dpr : line > pos - 33 * dpr) continue;
          const top = Math.max(0, y) + 12 * dpr;
          ctx.fillStyle = "#0b1426df";
          ctx.fillRect(pos - 34 * dpr, top, 68 * dpr, 24 * dpr);
          ctx.fillStyle = "white";
          ctx.font = "bold " + 12 * dpr + "px Arial";
          ctx.fillText(label, pos, top + 16 * dpr);
        }
      }
      $("scale").textContent = Math.round(z * 100) + "%";
    });
  }
  function resize() {
    const W = Math.round(screen.clientWidth * devicePixelRatio),
      H = Math.round(screen.clientHeight * devicePixelRatio);
    if (W && H) {
      screen.width = W;
      screen.height = H;
      draw();
    }
  }
  new ResizeObserver(resize).observe(screen);
  function zoom(next, px = 0, py = 0) {
    if (!w) return;
    patch = null;
    fit = false;
    next = clamp(next, Math.min(screen.width / w, screen.height / h, 0.1), 32);
    cx += px * (1 / z - 1 / next);
    cy += py * (1 / z - 1 / next);
    z = next;
    draw();
  }
  function press(key, value) {
    for (const el of all("[data-" + key + "]"))
      el.setAttribute("aria-pressed", String(el.dataset[key] === value));
  }
  function setTool(key) {
    mode = key;
    press("tool", key);
    screen.style.cursor = key === "pan" ? "grab" : "crosshair";
    $("cursor").hidden = true;
    $("sample").setAttribute("aria-pressed", key === "sample");
  }
  function setPanel(key) {
    press("panel", key);
    for (const s of all(".an-options section")) s.hidden = s.id !== key;
    if ((key === "reduce" || key === "tone") && view === "mask") setView("split");
    if (key !== "protect" || mode === "sample") setTool("pan");
  }
  function setView(key) {
    if (key !== "mask") setTool("pan");
    press("view", key);
    view = key;
    $("divider").hidden = key !== "split";
    $("diffLabel").hidden = key !== "delta";
    if (w && key === "delta") difference();
    else if (special.width) special.width = 0;
    if (metrics && key === "mask") overlay(metrics.protect);
    else if (mark.width) mark.width = 0;
    draw();
  }
  for (const b of all("[data-view]")) b.onclick = () => setView(b.dataset.view);
  for (const b of all("[data-tool]"))
    b.onclick = () => {
      setTool(b.dataset.tool);
      if (mode !== "pan") setView("mask");
    };
  for (const b of all("[data-panel]")) b.onclick = () => setPanel(b.dataset.panel);
  function point(e) {
    const r = screen.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width - 0.5) * screen.width,
      py = ((e.clientY - r.top) / r.height - 0.5) * screen.height;
    const span = Math.min(screen.width, w * z);
    return {
      px,
      py,
      x: cx + px / z,
      y: cy + py / z,
      ratio: 0.5 + px / span,
      dividerDistance: Math.abs(px - (pct - 0.5) * span),
    };
  }
  function stroke(s, i) {
    allocate(brush);
    const [x, y] = s.points[i];
    brushCtx.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
    brushCtx.lineWidth = s.diameter;
    brushCtx.lineCap = "round";
    brushCtx.fillStyle = brushCtx.strokeStyle = "#04dcb1";
    brushCtx.beginPath();
    if (i === 0) {
      brushCtx.arc(x, y, s.diameter / 2, 0, 2 * Math.PI);
      brushCtx.fill();
    } else {
      brushCtx.moveTo(...s.points[i - 1]);
      brushCtx.lineTo(x, y);
      brushCtx.stroke();
    }
  }
  function redrawMask() {
    brushCtx.clearRect(0, 0, w, h);
    for (const s of strokes) for (let i = 0; i < s.points.length; i++) stroke(s, i);
    dirtyMask = true;
    draw();
  }
  function split(value) {
    pct = clamp(value, 0, 1);
    $("split").value = pct * 100;
    draw();
  }
  screen.onpointerdown = (e) => {
    if (drag || !w || e.button > 1) return;
    const p = point(e);
    patch = p;
    inspectPair();
    if (mode === "sample") {
      if (p.x < 0 || p.y < 0 || p.x >= w || p.y >= h) return;
      worker.postMessage({ type: "sample", x: Math.floor(p.x), y: Math.floor(p.y) });
      setTool("pan");
      return;
    }
    let kind = view === "split" && p.dividerDistance < 20 * devicePixelRatio ? "split" : "pan";
    if (mode !== "pan" && !e.shiftKey && e.button === 0) {
      checkpoint();
      kind = "brush";
      const s = { points: [[p.x, p.y]], erase: mode === "erase", diameter: +$("radius").value };
      strokes.push(s);
      stroke(s, 0);
      draw();
    }
    drag = { kind, ...p, pid: e.pointerId };
    screen.setPointerCapture(e.pointerId);
    screen.focus({ preventScroll: true });
  };
  $("sample").onclick = () => {
    if (!w) return;
    if (mode === "sample") {
      setTool("pan");
      status("Sampling canceled.");
      return;
    }
    setView("before");
    setTool("sample");
    status("Click an even patch of sky, away from stars or edges.");
  };
  screen.onpointerleave = () => {
    $("cursor").hidden = true;
  };
  screen.onpointermove = (e) => {
    if (mode !== "pan" && w) {
      const cur = $("cursor"),
        bounds = screen.getBoundingClientRect();
      cur.hidden = false;
      const dpr = screen.width / bounds.width;
      const sample = mode === "sample";
      const size = Math.max(4, ((sample ? Math.min(w, h, 96) : +$("radius").value) * z) / dpr);
      Object.assign(cur.style, {
        width: size + "px",
        height: size + "px",
        left: e.clientX - bounds.left + "px",
        top: e.clientY - bounds.top + "px",
        borderRadius: sample ? "2px" : "50%",
      });
    }
    const p = point(e);
    if (!drag) {
      if (w && p.x >= 0 && p.y >= 0 && p.x < w && p.y < h) {
        patch = p;
        inspectPair();
      }
      if (mode === "pan")
        screen.style.cursor =
          view === "split" && p.dividerDistance < 20 * devicePixelRatio ? "ew-resize" : "grab";
      return;
    }
    if (e.pointerId !== drag.pid) return;
    if (drag.kind === "split") split(p.ratio);
    else if (drag.kind === "brush") {
      const s = strokes.at(-1);
      s.points.push([p.x, p.y]);
      stroke(s, s.points.length - 1);
    } else {
      fit = false;
      patch = null;
      cx += (drag.px - p.px) / z;
      cy += (drag.py - p.py) / z;
      drag.px = p.px;
      drag.py = p.py;
    }
    draw();
  };
  screen.onlostpointercapture = () => {
    if (drag?.kind === "brush") {
      dirtyMask = true;
      schedule();
    }
    drag = null;
    draw();
  };
  screen.addEventListener(
    "wheel",
    (e) => {
      if (!w || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const { px, py } = point(e);
      zoom(z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), px, py);
    },
    { passive: false },
  );
  $("fit").onclick = () => {
    patch = null;
    fit = true;
    draw();
  };
  $("one").onclick = () => zoom(1);
  $("minus").onclick = () => zoom(z / 1.35);
  $("plus").onclick = () => zoom(z * 1.35);
  $("split").oninput = (e) => split(+e.target.value / 100);
  $("expand").onclick = () => {
    const state = box.classList.toggle("an-expanded");
    $("expand").textContent = state ? "Restore" : "Expand";
    $("expand").setAttribute("aria-pressed", state);
  };
  screen.onkeydown = (e) => {
    if (e.code === "Space") {
      hold = true;
      draw();
    } else if (e.key === "+" || e.key === "=") zoom(z * 1.35);
    else if (e.key === "-") zoom(z / 1.35);
    else if (e.key.startsWith("Arrow")) {
      fit = false;
      cx += (((e.key === "ArrowRight") - (e.key === "ArrowLeft")) * 50) / z;
      cy += (((e.key === "ArrowDown") - (e.key === "ArrowUp")) * 50) / z;
      draw();
    } else return;
    e.preventDefault();
  };
  screen.onblur = () => {
    hold = false;
    draw();
  };
  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") {
      hold = false;
      draw();
    }
  });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && box.classList.contains("an-expanded")) $("expand").click();
    if (!drag && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      $(e.shiftKey ? "redo" : "undo").click();
    }
  });
  $("undo").onclick = () => restore(history, future);
  $("redo").onclick = () => restore(future, history);
  $("reset").onclick = () => {
    checkpoint();
    opt = { ...defaults };
    strokes = [];
    redrawMask();
    sync();
    schedule();
  };
  $("clearMask").onclick = () => {
    checkpoint();
    strokes = [];
    redrawMask();
    schedule();
  };
  $("neutral").onclick = () => {
    checkpoint();
    for (const k of ["exposure", "black", "stretch", "saturation"]) opt[k] = defaults[k];
    sync();
    schedule();
  };
  for (const el of all("[data-param]")) {
    el.oninput = () => {
      const key = el.dataset.param;
      checkpoint(key);
      if (key === "sigma") $("measurement").textContent = "";
      if (view === "before" && mode !== "sample") setView("split");
      if (view === "split" && pct === 1) split(0.5);
      opt[key] = key === "model" ? el.value : +el.value;
      sync();
      schedule(["detail", "threshold", "sigma", "hot"].includes(key) ? 230 : 65);
    };
    el.onchange = () => {
      actionKey = "";
    };
  }
  $("preset").onchange = (e) => {
    checkpoint();
    const preset = presets[e.target.value];
    $("measurement").textContent = "";
    if (view === "before" || view === "mask") setView("split");
    if (pct === 1) split(0.5);
    for (const k of ["luma", "color", "stars", "detail", "threshold", "shadows", "sigma"])
      opt[k] = preset[k] ?? defaults[k];
    sync();
    schedule();
  };
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    if (e.target.files[0]) open(e.target.files[0]);
    e.target.value = "";
  };
  $("demo").onclick = () => open();
  box.ondragover = (e) => {
    e.preventDefault();
  };
  box.ondrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files[0]) open(e.dataTransfer.files[0]);
  };
  window.addEventListener("paste", (e) => {
    if (e.clipboardData.files[0] && !saving) open(e.clipboardData.files[0]);
  });
  $("format").onchange = fileInfo;
  $("quality").oninput = (e) => ($("qtext").textContent = e.target.value + "%");
  $("download").onclick = () => exportImage(false);
  if ($("cloud")) $("cloud").onclick = () => exportImage(true);
  $("saveRecipe").onclick = () =>
    download(
      new Blob([JSON.stringify({ version: 1, settings: opt }, null, 2)], { type: "application/json" }),
      "photozone-denoise.json",
    );
  $("loadRecipe").onclick = () => $("recipe").click();
  $("recipe").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 4096) throw Error();
      const { version, settings } = JSON.parse(await file.text());
      if (version !== 1 || !Object.hasOwn(advice, settings.model) || typeof settings.model !== "string")
        throw Error();
      const next = { model: settings.model };
      for (const [key, [, min, max, step]] of Object.entries(sliders)) {
        const v = settings[key];
        if (!Number.isFinite(v) || v < min || v > max || Math.abs(v / step - Math.round(v / step)) > 1e-6)
          throw Error();
        next[key] = v;
      }
      if (
        next.model !== "classic" &&
        next.model !== opt.model &&
        !confirm("Load the " + next.model + " model for these settings?")
      )
        return;
      checkpoint();
      opt = next;
      sync();
      schedule();
    } catch {
      status("Invalid settings. Choose a PhotoZone denoise JSON file.");
    }
  };
  $("report").onclick = () => {
    const lines = [
      "measurement,value",
      ...Object.entries(opt).map(([k, v]) => k + "," + v),
      "width," + w,
      "height," + h,
      "estimated_y_before," + stats[0],
      "estimated_y_after," + metrics.after[0],
      "changed_pixels," + metrics.changed,
      "mean_absolute_change," + metrics.change,
      "protection_fraction," + metrics.held,
      "white_preview_pixels," + metrics.clipped,
      "",
      "brightness,pixel_count",
      ...Array.from(metrics.hist, (n, i) => i + "," + n),
    ];
    download(new Blob([lines.join("\r\n")], { type: "text/csv" }), name + "-analysis.csv");
  };
  $("clearPhoto").onclick = () => {
    if (saving) return;
    clearTimeout(timer);
    id++;
    done = -1;
    worker?.terminate();
    waiting?.terminate();
    worker = waiting = metrics = drag = null;
    busy = dirtyMask = false;
    w = h = 0;
    inspection.hidden = true;
    patch = null;
    name = "";
    strokes = [];
    history = [];
    future = [];
    for (const el of [base, result, mark, special, brush]) el.width = 0;
    for (const k of ["diff", "noise", "coverage", "scale"]) $(k).textContent = "—";
    $("measurement").textContent = $("clipInfo").textContent = "";
    $("filename").textContent = "Open a photo or drop it here";
    $("hist").getContext("2d").clearRect(0, 0, 420, 100);
    ctx.clearRect(0, 0, screen.width, screen.height);
    opt = { ...defaults };
    setTool("pan");
    setPanel("reduce");
    sync();
    fileInfo();
    showProgress();
    status("Photo cleared. Choose Open photo or Example to start again.");
  };
  sync();
  resize();
  open();
})();
