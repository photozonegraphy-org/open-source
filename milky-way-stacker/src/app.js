(() => {
  "use strict";
  const root = new URL("../../", document.currentScript.src).href,
    box = document.getElementById("milky"),
    $ = (id) => box.querySelector("#" + id),
    all = (s) => box.querySelectorAll(s),
    num = (id) => +$(id).value,
    canvas = $("viewport"),
    ctx = canvas.getContext("2d"),
    colors = ["ev", "temp", "sat", "stretch", "pollution", "black"],
    settings = [
      "threshold",
      "sigma",
      "floor",
      "minStars",
      "skyEV",
      "horizon",
      "radius",
      "feather",
      ...colors,
    ],
    files = { lights: [], darks: [], flats: [], bias: [] };
  let worker,
    busy = false,
    loaded = false,
    valid = false,
    demo = true,
    dirty = false,
    rendering = false,
    pending = false,
    sampleMask = false,
    timer,
    upload = false,
    w = 0,
    h = 0,
    sourceW,
    sourceH,
    names = [],
    stats = [],
    off = new Set(),
    count = 0,
    partial,
    total,
    ai,
    mask,
    strokes = [],
    brush = "pan",
    view = "Compare",
    ref = 0,
    before,
    after,
    reject,
    coverage,
    overlay,
    frame,
    inspection,
    drag,
    scale = 1,
    panX = 0,
    panY = 0;
  function status(message, error = false) {
    $("status").textContent = message;
    $("status").classList.toggle("problem", error);
  }
  function sync() {
    box.classList.toggle("busy", busy);
    for (const el of all("button,input,select")) el.disabled = busy;
    if (demo) {
      $("open").disabled = false;
      $("lights").disabled = false;
    }
    if (rendering) for (const id of colors) $(id).disabled = false;
    for (const el of all("[data-tab],#expand,#cancel,#fit,#actual,#split")) el.disabled = false;
    $("cancel").hidden = !busy;
    for (const el of all("[data-view],#ref,#run,#detect,#reset,[data-brush]")) el.disabled = busy || !loaded;
    for (const el of all("#save,#cloud")) el.disabled = busy || !valid || dirty;
    $("csv").disabled = busy || !stats.length || dirty;
    $("reload").disabled = busy || !files.lights.length;
    $("undo").disabled = busy || !strokes.length;
    $("run").textContent = dirty ? "Update stack" : "Align & stack";
    for (const el of all("[data-view]")) el.setAttribute("aria-pressed", el.dataset.view === view);
    for (const el of all("[data-brush]")) el.setAttribute("aria-pressed", el.dataset.brush === brush);
    $("clipControls").hidden = $("method").value !== "clip";
    $("methodNote").textContent = {
      clip: "Reject isolated trails using a median and MAD. Use at least 5 lights. Two samples use the mean.",
      mean: "Average every available sample. Best for clean sequences.",
      median: "Suppress transient lights by taking the middle value in each channel.",
    }[$("method").value];
    for (const el of all("[data-skip]")) el.disabled = true;
    for (const el of all("[data-off]")) el.disabled = busy || +el.dataset.off === ref;
    for (const id of ["bias", "flats", "darks"]) $(id + "Count").textContent = files[id].length + " files";
  }
  function stop() {
    clearTimeout(timer);
    rendering = pending = false;
    worker?.terminate();
    worker = null;
    loaded = busy = dirty = valid = false;
    stats = [];
    names = [];
    off.clear();
    strokes = [];
    ai = mask = before = after = frame = reject = coverage = overlay = inspection = drag = null;
    w = h = count = 0;
    $("metrics").replaceChildren();
    $("rows").replaceChildren();
    $("ref").replaceChildren();
    $("filename").textContent = "Choose 2–60 night exposures";
    $("quality").textContent = "";
    $("sourceInfo").textContent = "";
    sync();
    fit();
  }
  function launch() {
    const url = URL.createObjectURL(
      new Blob(
        [
          milkyEngine.toString(),
          "\n",
          milkyCodec.toString(),
          "\n(",
          milkyWorker.toString(),
          ")(",
          JSON.stringify(root),
          ")",
        ],
        { type: "text/javascript" },
      ),
    );
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    const active = worker;
    worker.onerror = (e) => {
      if (worker !== active) return;
      stop();
      status("Worker interrupted. Try fewer lights or a smaller working size. " + (e.message || ""), true);
    };
    worker.onmessage = (e) => {
      if (worker === active) receive(e.data);
    };
  }
  function options() {
    return {
      ...Object.fromEntries(settings.map((id) => [id, num(id)])),
      method: $("method").value,
      ground: $("ground").value,
      balance: $("balance").checked,
      affine: $("motion").value === "affine",
      off: [...off],
      ref,
      type: $("format").value,
    };
  }
  function send(action, extra = {}, message = "Working…") {
    if (!worker || busy) return;
    rendering = action === "render";
    clearTimeout(timer);
    busy = true;
    sync();
    status(message);
    worker.postMessage({ ...options(), action, ...extra });
  }
  function start(example) {
    if (!example && (files.lights.length < 2 || files.lights.length > 60)) {
      status("Choose between 2 and 60 light frames.", true);
      return;
    }
    stop();
    demo = example;
    view = "Compare";
    brush = "pan";
    resetSettings();
    sampleMask = demo;
    if (demo) $("ground").value = "mean";
    launch();
    send(
      "load",
      { ...(demo ? {} : files), demo, limit: num("limit") },
      demo ? "Simulating nine exposures…" : "Opening sequence…",
    );
  }
  function run() {
    if (!loaded || busy) return;
    valid = false;
    stats = [];
    frame = inspection = after = reject = coverage = null;
    dirty = false;
    $("metrics").replaceChildren();
    $("rows").replaceChildren();
    $("quality").textContent = "";
    view = "Compare";
    send("run", { mask }, "Looking for stars…");
    draw();
  }
  function surface(width = w, height = h) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    return c;
  }
  function paint(data) {
    const c = surface();
    c.getContext("2d").putImageData(new ImageData(data, w, h), 0, 0);
    return c;
  }
  function mapSurface(values, heat) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < values.length; i++) {
      const t = values[i] / count,
        k = 4 * i;
      if (heat && t) {
        data[k] = 255;
        data[k + 1] = 115 + 140 * t;
        data[k + 2] = 70;
        data[k + 3] = 240;
      }
      if (!heat) {
        data[k] = t * 40;
        data[k + 1] = t * 211;
        data[k + 2] = t * 196;
        data[k + 3] = t ? 255 : 0;
      }
    }
    return paint(data);
  }
  function receive(m) {
    if (m.phase) {
      status(m.phase);
      return;
    }
    if (m.stats) {
      stats = m.stats;
      before = paint(m.reference);
      report();
      draw();
      return;
    }
    if (m.coverage) {
      count = m.count;
      partial = m.partial;
      total = m.total;
      reject = mapSurface(m.rejected, true);
      coverage = mapSurface(m.coverage, false);
      return;
    }
    busy = false;
    rendering = false;
    if (pending && m.after) {
      pending = false;
      send("render", {}, "Updating preview…");
      return;
    }
    pending = false;
    if (m.error) {
      if (m.action === "run") {
        dirty = false;
        valid = false;
        view = "Stars";
      }
      if (m.action === "render") valid = false;
      sync();
      status(m.error, true);
      draw();
      return;
    }
    if (m.loaded) {
      ({ w, h, names, sourceW, sourceH } = m);
      loaded = true;
      ref = Math.floor(names.length / 2);
      names.forEach((name, i) => $("ref").add(new Option(i + 1 + " · " + name, i)));
      $("ref").value = ref;
      $("filename").textContent =
        (demo ? "Example · " : "") +
        names.length +
        " lights · " +
        w +
        " × " +
        h +
        (sourceW !== w ? " · reduced from " + sourceW + " × " + sourceH : "");
      $("sourceInfo").textContent =
        m.format + " · " + sourceW + " × " + sourceH + " → " + w + " × " + h + " px";
      buildMask();
      fit();
      run();
      return;
    }
    if (m.mask) {
      ai = m.mask;
      sampleMask = false;
      buildMask();
      setView("Mask");
      changed("AI boundary ready. Check the teal sky and update the stack.");
      return;
    }
    if (m.pixels) {
      frame = paint(m.pixels);
      inspection = m.index;
      view = "Stars";
      fit();
      status("Inspecting " + names[m.index] + " · " + stats[m.index].detected + " detections");
    } else if (m.after) {
      after = paint(m.after);
      before = paint(m.before);
      frame = inspection = null;
      valid = true;
      dirty = false;
      const good = stats.filter((r, i) => r.t && i !== ref),
        rms = Math.sqrt(good.reduce((s, r) => s + r.rms ** 2, 0) / good.length);
      $("metrics").replaceChildren();
      for (const [name, value] of [
        ["Lights used", count + " / " + names.length],
        ["Alignment RMS", rms.toFixed(2) + " px"],
        ["Samples rejected", total.toLocaleString()],
        ["Partial coverage", ((partial * 100) / (w * h)).toFixed(1) + "%"],
        [
          "Sky mask",
          sampleMask ? "Example" : (ai ? "AI" : num("horizon") + "%") + (strokes.length ? " + brush" : ""),
        ],
        ["Output", w + " × " + h],
      ]) {
        const div = document.createElement("div"),
          label = document.createElement("strong");
        label.textContent = value;
        div.append(label, name);
        $("metrics").append(div);
      }
      status(
        count < names.length
          ? "Stack complete. Review omitted exposures in the report."
          : count === 2 && $("method").value === "clip"
            ? "Two frames averaged. Add more lights to reject trails."
            : "Stack complete. Drag the divider or zoom in to inspect the stars.",
      );
    } else if (m.blob) deliver(m.blob);
    sync();
    draw();
  }
  function report() {
    const rows = $("rows");
    rows.replaceChildren();
    const values = [];
    stats.forEach((r, i) => {
      const tr = rows.insertRow(),
        check = document.createElement("input"),
        link = document.createElement("button");
      check.type = "checkbox";
      check.dataset.off = i;
      check.checked = !off.has(i);
      check.setAttribute("aria-label", "Use " + names[i]);
      check.onchange = () => {
        check.checked ? off.delete(i) : off.add(i);
        changed();
      };
      tr.insertCell().append(check);
      link.textContent = names[i];
      if (!r.stars) link.dataset.skip = "true";
      link.onclick = () => {
        if (r.stars) send("frame", { index: i }, "Loading exposure…");
      };
      tr.insertCell().append(link);
      const record = [
        r.detected,
        r.n,
        r.dx?.toFixed(2),
        r.dy?.toFixed(2),
        r.angle?.toFixed(3),
        r.rms?.toFixed(3),
        i === ref ? "Reference" : r.reason || "Aligned",
      ];
      record.forEach((s, j) => (tr.insertCell().textContent = s == null ? "—" : s + (j === 4 ? "°" : "")));
      values.push([names[i], ...record]);
    });
    $("quality").textContent = stats.filter((r) => r.t).length + " of " + names.length + " usable";
    $("csv").onclick = () => {
      const csv = [
        ["Exposure", "Detections", "Pairs", "X px", "Y px", "Rotation deg", "RMS px", "Status"],
        ...values,
      ]
        .map((row, i) =>
          row
            .map((v, j) => {
              let s = String(v ?? "");
              if (i && j === 0 && /^\s*[=+\-@]/.test(s)) s = "'" + s;
              return '"' + s.replaceAll('"', '""') + '"';
            })
            .join(","),
        )
        .join("\r\n");
      download(new Blob([csv], { type: "text/csv" }), "alignment.csv");
    };
    sync();
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function deliver(blob) {
    const name = "Milky-Way-" + count + "-frames." + ($("format").value === "jpg" ? "jpg" : "png");
    if (!upload) {
      download(blob, name);
      status(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
      return;
    }
    try {
      if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
      await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Milky Way Stacker" });
    } catch (e) {
      status(e.message, true);
    }
  }
  function buildMask() {
    const base = surface(),
      b = base.getContext("2d", { willReadFrequently: true });
    b.fillStyle = "black";
    b.fillRect(0, 0, w, h);
    b.fillStyle = "white";
    if (ai) {
      const small = surface(320, 320),
        g = small.getContext("2d"),
        d = g.createImageData(320, 320);
      for (let i = 0; i < ai.length; i++) {
        d.data[4 * i] = ai[i];
        d.data[4 * i + 3] = 255;
      }
      g.putImageData(d, 0, 0);
      b.drawImage(small, 0, 0, w, h);
    } else if (sampleMask) {
      const { ridge } = milkyEngine();
      for (let x = 0; x < w; x++) b.fillRect(x, 0, 1, Math.ceil(ridge(x, h)));
    } else b.fillRect(0, 0, w, Math.ceil((h * num("horizon")) / 100));
    for (const s of strokes) {
      b.lineCap = b.lineJoin = "round";
      b.strokeStyle = s.mode === "sky" ? "#fff" : "#000";
      b.lineWidth = s.radius * 2;
      b.beginPath();
      b.moveTo(...s.points[0]);
      for (const p of s.points) b.lineTo(...p);
      b.stroke();
    }
    const d = b.getImageData(0, 0, w, h),
      v = d.data;
    mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) mask[i] = v[4 * i];
    // Separable box feather with replicated edges so a full sky stays white.
    const r = num("feather");
    if (r) {
      const temp = new Uint8Array(w * h);
      for (const [a, z, n, m, inc, stride] of [
        [mask, temp, w, h, 1, w],
        [temp, mask, h, w, w, 1],
      ]) {
        for (let j = 0; j < m; j++) {
          const k = j * stride;
          let sum = r * a[k];
          for (let i = 0; i <= r; i++) sum += a[k + Math.min(n - 1, i) * inc];
          for (let i = 0; i < n; i++) {
            z[k + i * inc] = Math.round(sum / (2 * r + 1));
            sum += a[k + Math.min(n - 1, i + r + 1) * inc] - a[k + Math.max(0, i - r) * inc];
          }
        }
      }
    }
    for (let i = 0; i < w * h; i++) {
      v[4 * i] = 20;
      v[4 * i + 1] = 228;
      v[4 * i + 2] = 203;
      v[4 * i + 3] = mask[i] * 0.34;
    }
    b.putImageData(d, 0, 0);
    overlay = base;
  }

  function bounds() {
    const W = canvas.clientWidth,
      H = canvas.clientHeight,
      ratio = Math.min(W / w, H / h) * scale;
    panX = Math.min(Math.max(0, (w * ratio - W) / 2), Math.max(Math.min(0, (W - w * ratio) / 2), panX));
    panY = Math.min(Math.max(0, (h * ratio - H) / 2), Math.max(Math.min(0, (H - h * ratio) / 2), panY));
    return { W, H, ratio, x: (W - w * ratio) / 2 + panX, y: (H - h * ratio) / 2 + panY };
  }
  function draw() {
    const d = Math.min(devicePixelRatio || 1, 2),
      W = canvas.clientWidth,
      H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) {
      canvas.width = Math.round(W * d);
      canvas.height = Math.round(H * d);
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const split = view === "Compare" && !!after;
    $("rightBadge").hidden = $("splitRow").hidden = !split;
    $("badge").textContent = loaded ? "Aligning…" : busy ? "Preparing…" : "Open lights or try the example";
    if (!before) return;
    const { x, y, ratio } = bounds(),
      ww = w * ratio,
      hh = h * ratio,
      pos = (W * num("split")) / 100;
    ctx.imageSmoothingEnabled = ratio < 2;
    const place = (img) => {
      if (img) ctx.drawImage(img, x, y, ww, hh);
    };
    const base = frame || ((view === "Stack" || view === "Reject") && after ? after : before);
    place(base);
    let label = view;
    if (split) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(pos, 0, W, H);
      ctx.clip();
      place(after);
      ctx.restore();
      ctx.fillStyle = "#fff";
      ctx.fillRect(pos - 1, 0, 2, H);
      ctx.beginPath();
      ctx.arc(pos, H / 2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#12354b";
      ctx.fillRect(pos - 3, H / 2 - 5, 2, 10);
      ctx.fillRect(pos + 1, H / 2 - 5, 2, 10);
      label = "Reference";
    }
    if (view === "Mask") {
      place(overlay);
      label = "Teal · stack sky";
      if (drag?.mode === "paint") {
        const s = strokes.at(-1);
        ctx.beginPath();
        ctx.strokeStyle = s.mode === "sky" ? "#00ffe590" : "#fbab548f";
        ctx.lineJoin = ctx.lineCap = "round";
        ctx.lineWidth = 2 * s.radius * ratio;
        for (const [u, v] of s.points) ctx.lineTo(x + u * ratio, y + v * ratio);
        ctx.stroke();
      }
    }
    if (view === "Reject") {
      place(reject);
      label = "Orange · rejected samples";
    }
    if (view === "Coverage") {
      place(coverage);
      label = "Brighter teal · more lights";
    }
    if (view === "Stars") {
      const r = stats[inspection ?? ref],
        stars = r?.stars || [];
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "#68ffe0";
      ctx.beginPath();
      for (const s of stars) {
        const a = x + (s.x + 0.5) * ratio,
          b = y + (s.y + 0.5) * ratio,
          k = Math.max(4, s.width * ratio);
        ctx.moveTo(a + k, b);
        ctx.arc(a, b, k, 0, 2 * Math.PI);
      }
      ctx.stroke();
      label = stars.length + " stars · " + names[inspection ?? ref];
    }
    $("badge").textContent = label + " · " + Math.round(ratio * 100) + "%";
    canvas.style.cursor = view === "Mask" && brush !== "pan" ? "crosshair" : split ? "ew-resize" : "grab";
  }
  function fit() {
    panX = panY = 0;
    scale = 1;
    draw();
  }
  function zoom(next, u = canvas.clientWidth / 2, v = canvas.clientHeight / 2) {
    if (!w) return;
    const b = bounds();
    next = Math.max(1, Math.min(64, next));
    panX = u - b.W / 2 - ((u - b.W / 2 - panX) * next) / scale;
    panY = v - b.H / 2 - ((v - b.H / 2 - panY) * next) / scale;
    scale = next;
    draw();
  }
  function setView(v) {
    if (!after && ["Compare", "Stack", "Coverage", "Reject"].includes(v)) {
      status("Align at least two exposures to see this view.");
      return;
    }
    view = v;
    frame = inspection = null;
    sync();
    draw();
  }
  function tab(key) {
    for (const el of all("[data-tab]")) {
      const active = el.dataset.tab === key;
      $(el.dataset.tab).hidden = !active;
      el.setAttribute("aria-pressed", active);
    }
    if (loaded && key === "sky") setView("Mask");
    if (loaded && key === "adjust" && after) setView("Compare");
  }
  function changed(message = "Settings changed. Update the stack to apply them.") {
    dirty = true;
    sync();
    status(message);
    draw();
  }
  function resetSettings() {
    for (const id of settings) {
      $(id).value = $(id).defaultValue;
      $(id + "Out").value = $(id).value;
    }
    for (const id of ["method", "motion", "ground"]) $(id).selectedIndex = 0;
    $("balance").checked = false;
    $("split").value = 50;
  }
  function develop() {
    clearTimeout(timer);
    if (dirty || !valid) {
      status("Update the stack to apply these adjustments.");
      return;
    }
    $("save").disabled = true;
    if ($("cloud")) $("cloud").disabled = true;
    timer = setTimeout(() => send("render", {}, "Updating preview…"), 135);
  }
  for (const id of settings)
    $(id).oninput = () => {
      $(id + "Out").value = $(id).value;
      if (rendering && colors.includes(id)) {
        pending = true;
        return;
      }
      if (!loaded || busy) return;
      if (colors.includes(id)) {
        develop();
        return;
      }
      if (["radius", "skyEV"].includes(id)) return;
      if (id === "horizon" || id === "feather") {
        if (id === "horizon") {
          ai = null;
          sampleMask = false;
        }
        buildMask();
        setView("Mask");
      }
      changed();
    };
  for (const id of ["method", "motion", "ground", "balance"]) $(id).onchange = () => changed();
  $("ref").onchange = () => {
    ref = num("ref");
    off.delete(ref);
    ai = null;
    buildMask();
    run();
  };
  $("neutral").onclick = () => {
    for (const id of colors) {
      $(id).value = $(id).defaultValue;
      $(id + "Out").value = $(id).value;
    }
    develop();
  };
  $("reset").onclick = () => {
    resetSettings();
    ai = null;
    sampleMask = demo;
    if (demo) $("ground").value = "mean";
    strokes = [];
    off.clear();
    ref = Math.floor(names.length / 2);
    $("ref").value = ref;
    buildMask();
    fit();
    run();
  };
  $("detect").onclick = () => send("sky", {}, "Loading sky detector…");
  $("undo").onclick = () => {
    strokes.pop();
    buildMask();
    changed();
  };
  $("resetMask").onclick = () => {
    strokes = [];
    ai = null;
    sampleMask = false;
    $("horizon").value = $("horizonOut").value = 72;
    buildMask();
    setView("Mask");
    changed();
  };
  $("run").onclick = run;
  $("open").onclick = () => $("lights").click();
  function loadFiles(list) {
    if (list.length < 2 || list.length > 60) {
      status("Choose 2–60 night exposures together.", true);
      return;
    }
    files.lights = list;
    start(false);
  }
  $("lights").onchange = (e) => {
    loadFiles([...e.target.files]);
    e.target.value = "";
  };
  for (const id of ["darks", "flats", "bias"]) {
    $(id + "Open").onclick = () => $(id).click();
    $(id).onchange = (e) => {
      files[id] = [...e.target.files];
      e.target.value = "";
      sync();
      status("Open lights or reload to use these calibration files.");
    };
    $(id + "Clear").onclick = () => {
      files[id] = [];
      sync();
      status("Reload lights to update calibration.");
    };
  }
  $("limit").onchange = () => status("Resolution applies when you open or reload the lights.");
  $("reload").onclick = () => start(false);
  $("demo").onclick = () => start(true);
  $("clear").onclick = () => {
    for (const key in files) files[key] = [];
    stop();
    status("Files cleared.");
    tab("combine");
  };
  $("cancel").onclick = () => {
    stop();
    status("Canceled. Open lights or reload from Files to restart.");
  };
  $("save").onclick = () => {
    upload = false;
    send("save", {}, "Encoding download…");
  };
  if ($("cloud"))
    $("cloud").onclick = () => {
      upload = true;
      send("save", {}, "Preparing export…");
    };
  for (const el of all("[data-view]")) el.onclick = () => setView(el.dataset.view);
  for (const el of all("[data-tab]")) el.onclick = () => tab(el.dataset.tab);
  for (const el of all("[data-brush]"))
    el.onclick = () => {
      brush = el.dataset.brush;
      setView("Mask");
    };
  $("expand").onclick = () => {
    $("expand").textContent = box.classList.toggle("mw-expanded") ? "Exit" : "Expand";
    fit();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && box.classList.contains("mw-expanded")) $("expand").click();
  });
  $("fit").onclick = fit;
  $("actual").onclick = () => {
    if (w) zoom(scale / bounds().ratio);
  };
  $("split").oninput = draw;
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!w || (!e.ctrlKey && scale === 1 && e.deltaY > 0)) return;
      e.preventDefault();
      zoom(scale * Math.exp(-e.deltaY * 0.002), e.offsetX, e.offsetY);
    },
    { passive: false },
  );
  canvas.onkeydown = (e) => {
    if (e.key === "+" || e.key === "=") zoom(scale * 1.2);
    if (e.key === "-") zoom(scale / 1.2);
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      panX += 32 * ((e.key === "ArrowLeft") - (e.key === "ArrowRight"));
      panY += 32 * ((e.key === "ArrowUp") - (e.key === "ArrowDown"));
      draw();
    }
  };
  function point(e) {
    const b = bounds();
    return [(e.offsetX - b.x) / b.ratio, (e.offsetY - b.y) / b.ratio];
  }
  canvas.onpointerdown = (e) => {
    if (!before || busy || drag) return;
    const x = e.offsetX,
      y = e.offsetY;
    canvas.setPointerCapture(e.pointerId);
    const mode =
      view === "Mask" && brush !== "pan"
        ? "paint"
        : view === "Compare" && (scale === 1 || Math.abs(x - (canvas.clientWidth * num("split")) / 100) < 20)
          ? "split"
          : "pan";
    drag = { x, y, mode, id: e.pointerId };
    if (mode === "paint") {
      const p = point(e);
      strokes.push({ mode: brush, radius: num("radius"), points: [p, [p[0] + 0.01, p[1]]] });
    }
    canvas.onpointermove(e);
  };
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.mode === "paint") strokes.at(-1).points.push(point(e));
    else if (drag.mode === "split") $("split").value = (e.offsetX * 100) / canvas.clientWidth;
    else {
      panX += e.offsetX - drag.x;
      panY += e.offsetY - drag.y;
    }
    drag.x = e.offsetX;
    drag.y = e.offsetY;
    draw();
  };
  canvas.onlostpointercapture = () => {
    if (!drag) return;
    const paint = drag.mode === "paint";
    drag = null;
    if (paint) {
      buildMask();
      changed();
    }
  };
  box.ondragover = (e) => e.preventDefault();
  box.ondrop = (e) => {
    e.preventDefault();
    if (!busy || demo) loadFiles([...e.dataTransfer.files]);
  };
  new ResizeObserver(draw).observe(canvas);
  start(true);
})();
