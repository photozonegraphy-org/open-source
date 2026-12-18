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
      "edgeOffset",
      "horizon",
      "radius",
      "feather",
      ...colors,
    ],
    files = { lights: [], darks: [], flats: [], bias: [] };
  let worker,
    loaded = false,
    valid = false,
    demo = true,
    autoSky = false,
    sampleMask = false,
    active = "",
    pending = "",
    timer,
    draftTimer,
    draft,
    maskVersion = 0,
    sentMask = -1,
    nextAnalysis,
    fallbackView,
    skyWarning = "",
    interrupted = false,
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
    const busy = !!(active || pending),
      locked = active === "save";
    box.classList.toggle("busy", busy);
    $("live").textContent = busy ? "Updating preview…" : valid ? "Live preview" : "Waiting for a stack";
    $("live").classList.toggle("updating", busy);
    $("cancel").hidden = !busy;
    for (const el of all(".mw-options input,.mw-options select,.mw-options button,[data-brush],#reset")) {
      el.disabled = locked || (!loaded && !el.closest("#inputs"));
    }
    for (const el of all("#open,#lights,#clear,#demo,#format")) el.disabled = locked;
    for (const el of all("[data-view]")) el.disabled = !loaded;
    for (const el of all("#save,#cloud")) el.disabled = busy || !valid;
    for (const el of all("#rows button")) el.disabled = busy || !loaded;
    $("csv").disabled = busy || !stats.length || !loaded;
    $("undo").disabled = locked || !strokes.length || !loaded;
    $("detect").setAttribute("aria-pressed", autoSky);
    $("detect").textContent = autoSky ? "AI sky mask on" : "Enable AI sky mask";
    $("skyEV").disabled = !autoSky || !loaded || locked;
    $("edgeOffset").closest("label").hidden = !autoSky;
    $("horizon").closest("label").hidden = autoSky;
    $("retry").hidden = !!(loaded || busy || demo || !files.lights.length);
    for (const el of all("[data-view]")) el.setAttribute("aria-pressed", el.dataset.view === view);
    for (const el of all("[data-brush]")) el.setAttribute("aria-pressed", el.dataset.brush === brush);
    $("clipControls").hidden = $("method").value !== "clip";
    $("methodNote").textContent = {
      clip: "Reject isolated trails using a median and MAD. Use at least 5 lights. Two samples use the mean.",
      mean: "Average every available sample. Best for clean sequences.",
      median: "Suppress transient lights by taking the middle value in each channel.",
    }[$("method").value];
    for (const el of all("[data-skip]")) el.disabled = true;
    for (const el of all("[data-off]")) {
      const i = +el.dataset.off;
      el.disabled = locked || !loaded || i === ref;
      el.checked = !off.has(i);
    }
    for (const id of ["bias", "flats", "darks"]) $(id + "Count").textContent = files[id].length + " files";
  }
  function stop(keepWorker = false) {
    clearTimeout(timer);
    clearTimeout(draftTimer);
    draftTimer = draft = null;
    timer = null;
    if (!keepWorker || active) {
      worker?.terminate();
      worker = null;
    }
    active = pending = skyWarning = "";
    nextAnalysis = fallbackView = null;
    sentMask = -1;
    loaded = valid = false;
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
  // One active job and one coalesced request. Earlier pipeline stages include
  // every later stage, so a tone edit can never replace a pending mask or load.
  const priority = { load: 4, sky: 3, run: 2, render: 1 };
  function queue(action, delay = 0) {
    if (!worker) return;
    if (!pending || priority[action] > priority[pending]) pending = action;
    else if (priority[pending] > priority[action]) {
      sync();
      return;
    }
    if (active === "run" && priority[pending] >= priority.run && !interrupted) {
      interrupted = true;
      worker.postMessage({ action: "interrupt" });
    }
    clearTimeout(timer);
    timer = null;
    if (delay)
      timer = setTimeout(() => {
        timer = null;
        flush();
      }, delay);
    // A sustained drag gets intermediate samples. A single click goes
    // straight to the full pass once the short input window has elapsed.
    if (pending === "run" && delay && after && !draftTimer) {
      draftTimer = setTimeout(() => {
        draftTimer = null;
        if (timer && pending === "run" && !active && drag?.mode !== "paint")
          send("draft", maskOptions(), "Previewing adjustments…");
      }, 190);
    }
    sync();
    if (!active) status("Updating preview…");
    flush();
  }
  function maskOptions() {
    const update = sentMask !== maskVersion;
    sentMask = maskVersion;
    return { maskVersion, mask: update ? mask : undefined };
  }
  function flush() {
    if (active || !pending || timer || !worker || drag?.mode === "paint") return;
    clearTimeout(draftTimer);
    draftTimer = null;
    let action = pending;
    pending = "";
    if (action === "sky" && !autoSky) action = "run";
    if (action === "render" && !valid && !nextAnalysis) action = "run";
    if (action === "load") {
      send(
        "load",
        { ...(demo ? {} : files), demo, limit: num("limit") },
        demo ? "Simulating nine exposures…" : "Reading exposures…",
      );
    } else if (action === "sky") {
      send("sky", {}, "Updating the AI sky mask…");
    } else if (action === "run") {
      nextAnalysis = null;
      send("run", maskOptions(), "Updating the stack…");
    } else send("render", {}, "Updating preview…");
  }
  function send(action, extra = {}, message = "Working…") {
    if (!worker || active) return;
    active = action;
    interrupted = false;
    sync();
    status(message);
    worker.postMessage({ ...options(), action, ...extra });
  }
  function start(example) {
    if (!example && (files.lights.length < 2 || files.lights.length > 60)) {
      status("Choose between 2 and 60 light frames.", true);
      return;
    }
    stop(true);
    demo = example;
    view = "Compare";
    brush = "pan";
    const exposure = num("skyEV");
    resetSettings();
    if (autoSky) $("skyEV").value = $("skyEVOut").value = exposure;
    sampleMask = demo;
    if (demo) $("ground").value = "mean";
    if (!worker) launch();
    queue("load");
  }
  function fileChanged() {
    sync();
    if (demo || !files.lights.length) {
      status("File settings will apply when you open your lights.");
      return;
    }
    if (!worker) launch();
    queue("load", 180);
  }
  function surface(width = w, height = h) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    return c;
  }
  function paint(data, width = w, height = h) {
    const c = surface(width, height);
    c.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
    return c;
  }
  function mapSurface(values, heat, width = w, height = h, numFrames = count) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < values.length; i++) {
      const t = values[i] / numFrames,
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
    return paint(data, width, height);
  }
  function receive(m) {
    if (m.phase) {
      if (!pending) status(m.phase);
      return;
    }
    const finished = active;
    active = "";
    if (finished === "draft") {
      if (m.draft && pending === "run" && ref === m.ref) {
        draft = {
          image: paint(m.pixels, m.width, m.height),
          stars: m.stars,
          reject: mapSurface(m.rejected, true, m.width, m.height, m.count),
          coverage: mapSurface(m.coverage, false, m.width, m.height, m.count),
        };
        draw();
      }
      flush();
      return;
    }
    if (finished === "sky" && pending === "sky" && autoSky && m.mask && m.ref === ref) {
      // While dragging AI exposure, show the latest available boundary.
      // Only the final boundary can trigger the exportable stack.
      ai = m.mask;
      buildMask();
      draw();
    }
    if (pending === "load" || (finished === "sky" && (pending === "sky" || !autoSky)) || m.interrupted) {
      flush();
      return;
    }
    if (m.loaded) {
      // Resolution changes reuse the edit session, including coordinates of
      // painted strokes, the reference, exclusions and the viewport.
      if (w && h && (m.w !== w || m.h !== h)) {
        const dx = m.w / w,
          dy = m.h / h;
        for (const stroke of strokes) {
          stroke.radius *= dx;
          for (const point of stroke.points) {
            point[0] *= dx;
            point[1] *= dy;
          }
        }
      }
      ({ w, h, names, sourceW, sourceH } = m);
      if (!loaded && !stats.length) ref = Math.floor(names.length / 2);
      loaded = true;
      valid = false;
      nextAnalysis = null;
      sentMask = -1;
      $("ref").replaceChildren();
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
      ai = null;
      if (!autoSky) buildMask();
      queue(autoSky ? "sky" : "run");
      return;
    }
    if (finished === "sky") {
      if (m.error) {
        autoSky = false;
        ai = null;
        skyWarning = "AI unavailable. Using the manual mask. " + m.error;
      } else {
        ai = m.mask;
        skyWarning = "";
      }
      buildMask();
      draw();
      queue("run");
      return;
    }
    if (m.analysis) nextAnalysis = m.analysis;
    if (pending === "render" && m.after) {
      // Paint intermediate tones during a drag. Keep export locked until
      // the latest tone settings have been rendered.
      draft = null;
      after = paint(m.after);
      before = paint(m.before);
      draw();
    }
    if (pending && finished !== "load" && !m.blob) {
      if (m.error && finished === "run") valid = false;
      flush();
      return;
    }
    draft = null;
    if (m.error) {
      if (finished === "load") {
        // A failed re-read leaves the worker with an incomplete sequence.
        // A corrected file setting will start a fresh load.
        clearTimeout(timer);
        clearTimeout(draftTimer);
        timer = draftTimer = null;
        pending = "";
        loaded = valid = false;
        nextAnalysis = null;
      }
      if (finished === "run" || finished === "render") {
        valid = false;
        nextAnalysis = null;
        after = coverage = reject = frame = inspection = null;
        $("metrics").replaceChildren();
        if (m.stats) {
          stats = m.stats;
          before = paint(m.reference);
          report();
        }
        if (view !== "Mask" && view !== "Stars") {
          fallbackView = view;
          view = "Stars";
        }
      }
      sync();
      status(m.error, true);
      draw();
      return;
    }
    if (m.pixels) {
      frame = paint(m.pixels);
      inspection = m.index;
      view = "Stars";
      fit();
      status("Inspecting " + names[m.index] + " · " + stats[m.index].detected + " detections");
    } else if (m.after) {
      if (nextAnalysis) {
        const data = nextAnalysis;
        nextAnalysis = null;
        count = data.count;
        partial = data.partial;
        total = data.total;
        stats = data.stats;
        reject = mapSurface(data.rejected, true);
        coverage = mapSurface(data.coverage, false);
        report();
      }
      after = paint(m.after);
      before = paint(m.before);
      frame = inspection = null;
      if (fallbackView) {
        view = fallbackView;
        fallbackView = null;
      }
      valid = true;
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
          (ai ? "AI" : sampleMask ? "Example" : num("horizon") + "%") + (strokes.length ? " + brush" : ""),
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
        skyWarning ||
          (count < names.length
            ? "Stack complete. Review omitted exposures in the report."
            : count === 2 && $("method").value === "clip"
              ? "Two frames averaged. Add more lights to reject trails."
              : "Preview up to date. Drag the divider or zoom in to inspect the stars."),
      );
    } else if (m.blob) deliver(m.blob);
    sync();
    draw();
  }
  function report() {
    const rows = $("rows");
    const focus = rows.contains(document.activeElement)
      ? document.activeElement.closest("tr")?.sectionRowIndex
      : null;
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
    if (focus != null) rows.rows[focus]?.querySelector("input")?.focus({ preventScroll: true });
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
    maskVersion++;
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
      const offset = Math.round((h * num("edgeOffset")) / 100);
      if (offset > 0) b.fillRect(0, 0, w, offset);
      b.drawImage(small, 0, offset, w, h);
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
    $("badge").textContent = loaded
      ? "Aligning…"
      : active || pending
        ? "Preparing…"
        : "Open lights or try the example";
    if (!before) return;
    const { x, y, ratio } = bounds(),
      ww = w * ratio,
      hh = h * ratio,
      pos = (W * num("split")) / 100;
    ctx.imageSmoothingEnabled = ratio < 2;
    const place = (img) => {
      if (img) ctx.drawImage(img, x, y, ww, hh);
    };
    const current = draft?.image || after;
    const base = frame || (["Stack", "Reject", "Mask"].includes(view) && current ? current : before);
    place(base);
    let label = view;
    if (split) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(pos, 0, W, H);
      ctx.clip();
      place(current);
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
      place(draft?.reject || reject);
      label = "Orange · rejected samples";
    }
    if (view === "Coverage") {
      place(draft?.coverage || coverage);
      label = "Brighter teal · more lights";
    }
    if (view === "Stars") {
      const r = stats[inspection ?? ref],
        stars = (inspection == null && draft?.stars) || r?.stars || [];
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
    if (draft && !frame && view !== "Reference") label += " · Preview";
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
    fallbackView = null;
    view = v;
    ring.hidden = true;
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
    if (loaded && after && (key === "adjust" || key === "combine") && view === "Mask") setView("Compare");
  }
  function changed() {
    queue("run", 150);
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
    if (loaded) queue("render");
  }
  for (const id of settings)
    $(id).oninput = () => {
      $(id + "Out").value = $(id).value;
      if (!loaded) return;
      if (colors.includes(id)) {
        develop();
        return;
      }
      if (id === "radius") {
        showRadius(canvas.clientWidth / 2, canvas.clientHeight / 2);
        return;
      }
      if (id === "skyEV") {
        if (autoSky && pending !== "sky") queue("sky", 120);
        return;
      }
      if (["horizon", "edgeOffset", "feather"].includes(id)) {
        if (id === "horizon") sampleMask = false;
        buildMask();
      }
      changed();
    };
  for (const id of ["method", "motion", "ground", "balance"]) $(id).onchange = changed;
  $("ref").onchange = () => {
    ref = num("ref");
    off.delete(ref);
    frame = inspection = null;
    queue(autoSky ? "sky" : "run", 80);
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
    sampleMask = demo;
    if (demo) $("ground").value = "mean";
    strokes = [];
    off.clear();
    ref = Math.floor(names.length / 2);
    $("ref").value = ref;
    view = "Compare";
    fallbackView = null;
    fit();
    if (!autoSky) buildMask();
    queue(autoSky ? "sky" : "run");
  };
  $("detect").onclick = () => {
    autoSky = !autoSky;
    skyWarning = "";
    ai = null;
    if (autoSky) queue("sky");
    else {
      buildMask();
      queue("run");
      draw();
    }
  };
  $("undo").onclick = () => {
    strokes.pop();
    buildMask();
    changed();
  };
  $("resetMask").onclick = () => {
    strokes = [];
    sampleMask = demo;
    for (const id of ["horizon", "edgeOffset", "feather"])
      $(id).value = $(id + "Out").value = $(id).defaultValue;
    buildMask();
    changed();
  };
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
      fileChanged();
    };
    $(id + "Clear").onclick = () => {
      files[id] = [];
      fileChanged();
    };
  }
  $("limit").onchange = fileChanged;
  $("retry").onclick = () => start(false);
  $("demo").onclick = () => start(true);
  $("clear").onclick = () => {
    for (const key in files) files[key] = [];
    autoSky = false;
    stop();
    status("Files cleared.");
    tab("combine");
  };
  $("cancel").onclick = () => {
    stop();
    status("Canceled. Open lights or retry from Files.");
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
  const ring = document.createElement("span");
  ring.className = "mw-brush";
  ring.hidden = true;
  ring.setAttribute("aria-hidden", "true");
  $("stage").append(ring);
  let hideRing;
  function showRadius(x, y) {
    clearTimeout(hideRing);
    if (view !== "Mask" || !loaded) return;
    ring.style.width = ring.style.height = 2 * num("radius") * bounds().ratio + "px";
    ring.style.left = x + "px";
    ring.style.top = y + "px";
    ring.hidden = false;
    hideRing = setTimeout(() => (ring.hidden = true), 850);
  }
  canvas.onpointerleave = () => (ring.hidden = true);
  function point(e) {
    const b = bounds();
    return [(e.offsetX - b.x) / b.ratio, (e.offsetY - b.y) / b.ratio];
  }
  canvas.onpointerdown = (e) => {
    if (!before || !loaded || active === "save" || drag) return;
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
    if (view === "Mask" && brush !== "pan") showRadius(e.offsetX, e.offsetY);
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
    if (active !== "save") loadFiles([...e.dataTransfer.files]);
  };
  new ResizeObserver(draw).observe(canvas);
  start(true);
})();
