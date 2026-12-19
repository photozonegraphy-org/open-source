(() => {
  "use strict";
  const E = colorStudioEngine();
  const root = new URL("../../", document.currentScript.src);
  const box = document.getElementById("cm-studio");
  const $ = (id) => box.querySelector("#cm-" + id),
    all = (q) => box.querySelectorAll(q);
  const canvas = $("canvas"),
    ctx = canvas.getContext("2d");
  const full = () => [0, 0, 1, 1],
    clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const start = (mode) => ({ mode, options: E.settings(mode), from: full(), to: full(), size: 33 });
  let state = start("pair"),
    source,
    reference,
    imported,
    result = null,
    analysis = null;
  let history = [],
    redo = [],
    lastEdit = "",
    time = 0,
    epoch = 0,
    busy = false;
  let worker,
    cachedSource,
    cachedRef,
    cachedLut,
    previewing = false,
    scheduled = false,
    rev = 0,
    valid = false;
  let cancelJob,
    timer,
    tab = "match",
    view = "compare",
    sampling = "",
    drag = null,
    zoom = 1,
    x = 0.5,
    y = 0.5;
  const help = {
    zones: "Match colors separately in darker and brighter areas of two different photographs.",
    global: "Match the overall palette and contrast across two photographs.",
    pair: "Use the same photograph before and after editing. Keep framing and dimensions identical.",
    manual: "Use Fine-tune to build a look from scratch. No reference is needed.",
    lut: "Choose an existing 3D .cube, then adjust its strength or refine the grade.",
  };
  const message = (text, error = false) => {
    $("status").textContent = text;
    $("status").classList.toggle("error", error);
  };
  function enable() {
    const waiting = scheduled || previewing;
    box.setAttribute("aria-busy", busy || waiting);
    for (const b of all("input,select,button")) b.disabled = busy;
    $("cancel").hidden = !busy;
    $("cancel").disabled = false;
    if (busy) return;
    $("undo").disabled = !history.length;
    $("redo").disabled = !redo.length;
    $("swap").disabled = !source || !reference;
    $("sampleSource").disabled = !source;
    $("sampleRef").disabled = !reference;
    for (const b of all("[data-needs-grade]")) b.disabled = !valid || waiting;
  }
  for (const group of all("[data-controls]")) {
    for (const id of group.dataset.controls.split(" ")) {
      const [title, min, max, defaultValue, step = 1] = E.controls[id];
      const label = document.createElement("label"),
        out = document.createElement("output"),
        input = document.createElement("input");
      Object.assign(input, { id: "cm-" + id, type: "range", min, max, value: defaultValue, step });
      input.setAttribute("aria-label", title);
      out.id = "cm-" + id + "Val";
      out.setAttribute("for", input.id);
      label.append(title, out, input);
      group.append(label);
      input.oninput = () => {
        remember(id);
        state.options[id] = Number(input.value);
        out.textContent = input.value;
        schedule();
      };
      input.ondblclick = () => {
        input.value = E.settings(state.mode)[id];
        input.oninput();
      };
      input.title = "Double-click to reset";
    }
  }
  function remember(key = "") {
    const now = performance.now();
    if (!key || key !== lastEdit || now - time > 480) {
      history.push(structuredClone(state));
      if (history.length > 60) history.shift();
    }
    lastEdit = key;
    time = now;
    redo = [];
  }
  function restore(a, b) {
    if (!a.length) return;
    b.push(state);
    state = a.pop();
    lastEdit = "";
    sampling = "";
    sync();
    schedule(0);
  }
  function resetView() {
    x = y = 0.5;
    zoom = 1;
    sampling = "";
    drag = null;
  }
  function resetSession() {
    history = [];
    redo = [];
    lastEdit = "";
    valid = false;
    result = analysis = null;
    resetView();
    view = "compare";
    tab = "match";
    $("split").value = 46;
    $("hist").getContext("2d").clearRect(0, 0, 620, 125);
    for (const key of ["swSource", "swResult", "swRef"]) $(key).replaceChildren();
  }
  function sync() {
    const { mode, from, to, options, size } = state;
    $("mode").value = mode;
    $("grid").value = size;
    $("help").textContent = help[mode];
    $("gridNote").textContent =
      (size ** 3).toLocaleString() + " color samples. The preview, photo and .cube use this same grid.";
    const direct = mode === "manual" || mode === "lut";
    $("samples").hidden = direct;
    $("sampleRef").hidden = mode === "pair";
    $("lutInfo").hidden = mode !== "lut";
    $("lutName").textContent = imported?.name || "No LUT loaded";
    $("transfer").hidden = $("protect").hidden = $("ranges").hidden = mode === "manual";
    for (const id of Object.keys(E.controls)) {
      $(id).value = options[id];
      $(id + "Val").textContent = options[id];
    }
    const percent = (v) => Math.round((v[2] - v[0]) * (v[3] - v[1]) * 1000) / 10 + "%";
    $("area").textContent =
      mode === "pair"
        ? "Paired area · " + percent(from)
        : "Source · " + percent(from) + "   Reference · " + percent(to);
    $("sampleSource").setAttribute("aria-pressed", sampling === "from");
    $("sampleRef").setAttribute("aria-pressed", sampling === "to");
    $("compare").hidden = view !== "compare" || !!sampling;
    $("after").hidden = $("compare").hidden || !result;
    for (const b of all("[data-tab]")) b.setAttribute("aria-pressed", b.dataset.tab === tab);
    for (const b of all("[data-panel]")) b.hidden = b.dataset.panel !== tab;
    for (const b of all("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === view);
    $("fileNote").textContent = source
      ? source.w + " × " + source.h + " px · 8-bit sRGB. Original metadata is omitted."
      : "Choose a photo to export.";
    $("qualityBox").hidden = $("format").value === "png";
    canvas.style.cursor = sampling
      ? "crosshair"
      : zoom > 1
        ? "grab"
        : view === "compare"
          ? "ew-resize"
          : "default";
    enable();
    draw();
  }
  function surface(frame) {
    const c = document.createElement("canvas");
    c.width = frame.width;
    c.height = frame.height;
    c.getContext("2d").putImageData(new ImageData(frame.data, frame.width, frame.height), 0, 0);
    return c;
  }
  async function decode(file, small) {
    if (file.size > 80000000) throw Error("Use a scan or photo under 80 MB.");
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (!(
      (header[0] === 255 && header[1] === 216) ||
      (header[0] === 137 && header[1] === 80 && header[2] === 78 && header[3] === 71) ||
      String.fromCharCode(...header.slice(8, 12)) === "WEBP"
    ))
      throw Error("Open a JPEG, PNG or WebP image.");
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw Error("Could not read the image. Choose an intact JPEG, PNG or WebP.");
    }
    try {
      const w = bitmap.width,
        h = bitmap.height;
      if (w * h > 24000000 || Math.max(w, h) > 16000)
        throw Error("Use an image up to 24 MP and 16,000 pixels per side.");
      const scale = small ? Math.min(1, 1440 / Math.max(w, h)) : 1;
      const el = document.createElement("canvas");
      el.width = Math.max(1, Math.round(w * scale));
      el.height = Math.max(1, Math.round(h * scale));
      const context = el.getContext("2d", { colorSpace: "srgb" });
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, el.width, el.height);
      const { width, height, data } = context.getImageData(0, 0, el.width, el.height);
      if (!small) {
        el.width = el.height = 1;
      }
      return { file, w, h, name: file.name || "Butterfly", canvas: el, frame: { width, height, data } };
    } finally {
      bitmap.close();
    }
  }
  function cards() {
    for (const [id, name, wh, pic] of [
      ["sourceThumb", "filename", "size", source],
      ["refThumb", "refname", "refsize", reference],
    ]) {
      const c = $(id),
        a = c.getContext("2d");
      a.clearRect(0, 0, c.width, c.height);
      $(name).textContent = pic?.name || "Choose photo";
      $(wh).textContent = pic ? pic.w + " × " + pic.h + " px" : "";
      if (!pic) continue;
      const f = pic.canvas,
        z = Math.min(c.width / f.width, c.height / f.height);
      a.drawImage(f, (c.width - f.width * z) / 2, (c.height - f.height * z) / 2, f.width * z, f.height * z);
    }
  }
  function stop() {
    epoch++;
    rev++;
    clearTimeout(timer);
    previewing = scheduled = busy = false;
    worker?.terminate();
    worker = cachedSource = cachedRef = cachedLut = null;
    cancelJob?.(Error("Canceled"));
    cancelJob = null;
    valid = false;
  }
  function rpc(job, transfer = []) {
    if (!worker) {
      const url = URL.createObjectURL(
        new Blob([colorStudioEngine.toString(), "\n(", colorWorker.toString(), ")()"], {
          type: "text/javascript",
        }),
      );
      try {
        worker = new Worker(url);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return new Promise((resolve, reject) => {
      cancelJob = reject;
      worker.onmessage = ({ data }) => {
        cancelJob = null;
        if (data.error) reject(Error(data.error));
        else resolve(data);
      };
      worker.onerror = () => {
        cancelJob = null;
        worker.terminate();
        worker = cachedSource = cachedRef = cachedLut = null;
        reject(Error("The processing worker stopped. Try a smaller photo or reload."));
      };
      worker.postMessage(job, transfer);
    });
  }
  function schedule(delay = 48) {
    valid = false;
    rev++;
    clearTimeout(timer);
    if (
      !source ||
      (!reference && !["manual", "lut"].includes(state.mode)) ||
      (state.mode === "lut" && !imported)
    ) {
      scheduled = false;
      result = analysis = null;
      $("hist").getContext("2d").clearRect(0, 0, 620, 125);
      for (const key of ["swSource", "swResult", "swRef"]) $(key).replaceChildren();
      message(
        !source
          ? "Open a source photo to begin."
          : state.mode === "lut"
            ? "Choose a 3D .cube file."
            : "Add a reference photo or choose Manual grading.",
      );
      sync();
      return;
    }
    scheduled = true;
    enable();
    timer = setTimeout(render, delay);
  }
  async function render() {
    if (previewing || busy || !scheduled) return;
    const ticket = rev,
      session = epoch;
    scheduled = false;
    previewing = true;
    enable();
    try {
      const job = {
        ...state,
        action: "preview",
        sameSize: source.w === reference?.w && source.h === reference?.h,
      };
      if (source !== cachedSource) job.source = source.frame;
      if (reference && reference !== cachedRef) job.reference = reference.frame;
      if (imported && imported !== cachedLut) job.cube = imported.text;
      const r = await rpc(job);
      if (session !== epoch) return;
      cachedSource = source;
      cachedRef = reference;
      cachedLut = imported;
      if (ticket !== rev) return;
      const data = r.result.data;
      result = surface(r.result);
      for (let i = 0; i < data.length; i += 4)
        for (let c = 0; c < 3; c++) data[i + c] = Math.abs(data[i + c] - source.frame.data[i + c]) * 4;
      analysis = { ...r, delta: surface(r.result) };
      valid = true;
      charts();
      hint();
      draw();
      if (errorNotice) {
        message(errorNotice, true);
        errorNotice = "";
      }
    } catch (e) {
      if (session === epoch && ticket === rev) {
        valid = false;
        analysis = result = null;
        message(e.message, true);
        draw();
        $("hist").getContext("2d").clearRect(0, 0, 620, 125);
        for (const key of ["swSource", "swResult", "swRef"]) $(key).replaceChildren();
      }
    } finally {
      if (session === epoch) {
        previewing = false;
        enable();
        if (scheduled) render();
      }
    }
  }
  function hint() {
    if (sampling) {
      message(
        "Drag a box over the " +
          (sampling === "to" ? "reference" : "source") +
          " to sample it. Escape cancels.",
      );
      return;
    }
    if (!valid) return;
    if (view === "delta") {
      message("Changes are amplified 4×. Black pixels are unchanged.");
      return;
    }
    if (analysis.flat && ["zones", "global"].includes(state.mode)) {
      message("Narrow tonal range. Sample a broader area for a more stable match.");
      return;
    }
    const prefix =
      state.mode === "pair"
        ? analysis.correlation < 0.84
          ? "Check alignment · "
          : "Paired estimate · "
        : state.mode === "lut"
          ? "Imported " + analysis.inputSize + "³ LUT · "
          : "";
    message(
      prefix +
        "Mean channel change " +
        analysis.change.toFixed(1) +
        " / 255 · Scroll to zoom. Drag to compare or pan.",
    );
  }
  function charts() {
    const { hist, from, to, graded } = analysis;
    const c = $("hist").getContext("2d"),
      peak = Math.max(1, ...hist.flatMap((a) => Array.from(a)));
    c.clearRect(0, 0, 620, 125);
    hist.forEach((a, i) => {
      c.beginPath();
      c.lineWidth = 2;
      c.strokeStyle = ["#ca4246", "#0a8c68", "#3469dc"][i];
      a.forEach((v, k) => c.lineTo(2 + k * 2.41, 121 - 118 * Math.sqrt(v / peak)));
      c.stroke();
    });
    for (const [key, colors] of [
      ["swSource", from],
      ["swResult", graded],
      ["swRef", to],
    ]) {
      $(key).replaceChildren();
      for (const value of colors || []) {
        const s = document.createElement("button");
        s.style.backgroundColor = value;
        s.title = "Copy " + value;
        s.setAttribute("aria-label", s.title);
        s.onclick = async () => {
          try {
            await navigator.clipboard.writeText(value);
            message("Copied " + value);
          } catch {
            message("Hex color " + value);
          }
        };
        $(key).append(s);
      }
    }
  }
  async function load(kind, file) {
    stop();
    errorNotice = "";
    const session = epoch;
    busy = true;
    enable();
    message("Opening " + (file?.name || "example") + "…");
    try {
      if (kind === "demo") {
        const res = await fetch(new URL("focus-stacking/assets/butterfly.jpg", root), {
          credentials: "omit",
        });
        if (!res.ok) throw Error("The example is unavailable. Open your own photo.");
        const photo = await decode(await res.blob(), true);
        if (epoch !== session) return;
        const grade = E.generate(33, (r, g, b) => [0.068 + r * 0.969, 0.04 + g * 0.91, 0.13 + b * 0.64]);
        const frame = E.apply(photo.frame, grade);
        source = photo;
        reference = { name: "Warm print · example", w: photo.w, h: photo.h, canvas: surface(frame), frame };
        imported = null;
        state = start("pair");
      } else if (kind === "lut") {
        if (file.size > 20000000) throw Error("Use a .cube file up to 20 MB.");
        const text = await file.text();
        if (epoch !== session) return;
        E.parseCube(text);
        imported = { text, name: file.name };
        state = start("lut");
      } else {
        const photo = await decode(file, true);
        if (epoch !== session) return;
        if (kind === "source") source = photo;
        else reference = photo;
        const keepLut = kind === "source" && state.mode === "lut" && imported;
        if (keepLut) state = { ...state, from: full(), to: full() };
        else {
          const hasDemo = (source && !source.file?.name) || (reference && !reference.file?.name);
          if (hasDemo) {
            if (kind === "source") reference = null;
            else source = null;
          }
          const keepPair = state.mode === "pair" && !!source && !!reference && !hasDemo;
          state = start(keepPair ? "pair" : reference ? "zones" : "manual");
        }
        if (keepLut && !reference?.file?.name) reference = null;
      }
      resetSession();
      cards();
    } catch (e) {
      if (epoch !== session) return;
      busy = false;
      sync();
      const msg = e.message;
      if (source) {
        errorNotice = msg;
        schedule(0);
      }
      message(msg, true);
      return;
    }
    busy = false;
    sync();
    schedule(0);
  }
  let errorNotice = "";
  function clear() {
    stop();
    source = reference = imported = null;
    errorNotice = "";
    resetSession();
    state = start("zones");
    cards();
    sync();
    schedule();
  }
  function boxRect() {
    const pic = (view === "reference" ? reference : source)?.canvas;
    if (!pic) return null;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const z = Math.min(w / pic.width, h / pic.height) * zoom;
    const a = pic.width * z,
      b = pic.height * z;
    const left = a < w ? (w - a) / 2 : clamp(w / 2 - x * a, w - a, 0);
    const top = b < h ? (h - b) / 2 : clamp(h / 2 - y * b, h - b, 0);
    return { left, top, a, b };
  }
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const rect = boxRect();
    $("badge").hidden = !rect;
    $("after").hidden = view !== "compare" || !result;
    if (!rect) {
      ctx.font = "600 15px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#eaf0f7";
      ctx.fillText(view === "reference" ? "Choose a reference" : "Choose a photo to begin", w / 2, h / 2);
      return;
    }
    const { left: l, top: t, a, b } = rect;
    const image =
      view === "reference"
        ? reference.canvas
        : view === "delta" && analysis
          ? analysis.delta
          : view === "original" || !result
            ? source.canvas
            : result;
    ctx.drawImage(image, l, t, a, b);
    const label =
      view === "reference"
        ? "Reference"
        : view === "compare" || !result
          ? "Original"
          : view === "delta"
            ? "Changes ×4"
            : view === "result"
              ? "Result"
              : "Original";
    $("badge").textContent = label + " · " + Math.round(zoom * 100) + "% of fit";
    if (view === "compare" && result) {
      const line = (w * +$("split").value) / 100;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, line, h);
      ctx.clip();
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(source.canvas, l, t, a, b);
      ctx.restore();
      ctx.fillStyle = "#fff";
      ctx.fillRect(line - 1, 0, 2, h);
      ctx.beginPath();
      ctx.arc(line, h / 2, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#163350";
      ctx.fillRect(line - 3, h / 2 - 5, 2, 10);
      ctx.fillRect(line + 1, h / 2 - 5, 2, 10);
    }
    if (sampling) {
      const [u, v, r, s] = drag?.area || state[sampling];
      ctx.fillStyle = "#0611248c";
      ctx.beginPath();
      ctx.rect(l, t, a, b);
      ctx.rect(l + u * a, t + v * b, (r - u) * a, (s - v) * b);
      ctx.fill("evenodd");
      ctx.lineWidth = 2;
      ctx.strokeStyle = "white";
      ctx.strokeRect(l + u * a, t + v * b, (r - u) * a, (s - v) * b);
    }
  }
  function pos(e) {
    const b = canvas.getBoundingClientRect(),
      rect = boxRect();
    if (!rect) return null;
    const X = e.clientX - b.left,
      Y = e.clientY - b.top;
    return { X, Y, u: clamp((X - rect.left) / rect.a), v: clamp((Y - rect.top) / rect.b), rect };
  }
  function magnify(amount, p) {
    if (!boxRect()) return;
    zoom = clamp(zoom * amount, 1, 10);
    if (zoom === 1) x = y = 0.5;
    else if (p) {
      x = clamp(p.u - (p.X - canvas.clientWidth / 2) / (p.rect.a * amount));
      y = clamp(p.v - (p.Y - canvas.clientHeight / 2) / (p.rect.b * amount));
    }
    draw();
  }
  canvas.onwheel = (e) => {
    if (!boxRect() || busy) return;
    e.preventDefault();
    magnify(Math.exp(-clamp(e.deltaY, -140, 140) * 0.003), pos(e));
  };
  canvas.onpointerdown = (e) => {
    const p = pos(e);
    if (busy || !p || drag || e.button !== 0) return;
    const split =
      view === "compare" &&
      (zoom === 1 || Math.abs(p.X - (canvas.clientWidth * Number($("split").value)) / 100) < 22);
    drag = { ...p, id: e.pointerId, kind: sampling ? "area" : split ? "split" : "pan" };
    canvas.setPointerCapture(e.pointerId);
    canvas.onpointermove(e);
  };
  canvas.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = pos(e);
    if (!p) return;
    if (drag.kind === "area") {
      drag.area = [
        Math.min(p.u, drag.u),
        Math.min(p.v, drag.v),
        Math.max(p.u, drag.u),
        Math.max(p.v, drag.v),
      ];
    } else if (drag.kind === "split") $("split").value = (100 * p.X) / canvas.clientWidth;
    else {
      x = clamp((canvas.clientWidth / 2 - drag.rect.left - p.X + drag.X) / drag.rect.a);
      y = clamp((canvas.clientHeight / 2 - drag.rect.top - p.Y + drag.Y) / drag.rect.b);
    }
    draw();
  };
  canvas.onpointercancel = () => {
    drag = null;
    draw();
  };
  canvas.onpointerup = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    canvas.onpointermove(e);
    const r = drag.area;
    drag = null;
    if (!r || !sampling) return;
    if (r[2] - r[0] < 0.01 || r[3] - r[1] < 0.01) {
      message("Drag a larger sample box.", true);
      draw();
      return;
    }
    remember();
    state[sampling] = r;
    resetView();
    view = "compare";
    sync();
    schedule(0);
  };
  function sample(key) {
    const same = sampling === key;
    resetView();
    sampling = same ? "" : key;
    view = same ? "compare" : key === "to" ? "reference" : "original";
    sync();
    hint();
    if (sampling && window.innerWidth <= 1080) canvas.parentElement.scrollIntoView({ block: "start" });
  }
  function download(blob, name) {
    const a = document.createElement("a"),
      url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function encode(frame, format) {
    const c = surface(frame);
    if (format === "jpg") {
      const a = c.getContext("2d");
      a.globalCompositeOperation = "destination-over";
      a.fillStyle = "white";
      a.fillRect(0, 0, c.width, c.height);
    }
    const type = format === "jpg" ? "image/jpeg" : "image/" + format;
    return new Promise((resolve, reject) =>
      c.toBlob(
        (blob) => {
          c.width = c.height = 1;
          if (!blob || blob.type !== type) reject(Error("Encoding unavailable. Choose PNG."));
          else resolve(blob);
        },
        type,
        Number($("quality").value) / 100,
      ),
    );
  }
  async function save(target, files) {
    if (!valid || busy || previewing || scheduled) return;
    if (files?.length > 30) {
      message("Select up to 30 photos for the batch.", true);
      return;
    }
    const session = epoch;
    busy = true;
    enable();
    try {
      if (target === "cube") {
        message("Writing the 3D LUT…");
        const { file } = await rpc({ action: "export", type: "cube" });
        if (session !== epoch) return;
        download(new Blob([file], { type: "text/plain" }), "photozone-" + state.size + ".cube");
        message("Exported " + state.size + "³ LUT.");
        return;
      }
      const format = $("format").value;
      if (files && !window.JSZip) throw Error("ZIP support did not load. Save one photo or reload.");
      const zip = files ? new window.JSZip() : null;
      const batch = files || [source.file];
      let bytes = 0;
      for (let i = 0; i < batch.length; i++) {
        message("Grading " + (i + 1) + " / " + batch.length + " · " + (batch[i]?.name || source.name));
        const pic = batch[i] ? await decode(batch[i], false) : source;
        if (session !== epoch) return;
        const frame = pic === source ? { ...pic.frame, data: pic.frame.data.slice() } : pic.frame;
        const { result: out } = await rpc({ action: "export", type: "image", frame }, [frame.data.buffer]);
        if (session !== epoch) return;
        const blob = await encode(out, format);
        if (session !== epoch) return;
        const stem = pic.name
          .replace(/\.[^.]+$/, "")
          .replace(/[^\p{L}\p{N} _-]/gu, "_")
          .slice(0, 85);
        const name = (stem || "photo") + "-graded." + format;
        if (zip) {
          bytes += blob.size;
          if (bytes > 192000000) throw Error("ZIP contents exceed 192 MB. Select fewer photos or use JPEG.");
          zip.file(String(i + 1).padStart(2, "0") + "-" + name, blob);
        } else if (target === "cloud") {
          if (!window.PZCCloudSave) throw Error("Cloud is unavailable. Download a local copy.");
          $("cancel").hidden = true;
          await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Color Match" });
          message("Cloud save completed.");
        } else {
          download(blob, name);
          message(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
        }
      }
      if (zip) {
        const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
        if (session !== epoch) return;
        download(blob, "photozone-graded.zip");
        message("Saved " + batch.length + " photos in a ZIP.");
      }
    } catch (e) {
      if (session === epoch) message(e.message, true);
    } finally {
      if (session === epoch) {
        busy = false;
        enable();
      }
    }
  }
  for (const b of all("[data-tab]"))
    b.onclick = () => {
      tab = b.dataset.tab;
      if (sampling) {
        view = "compare";
        resetView();
      }
      sync();
      hint();
    };
  for (const b of all("[data-view]"))
    b.onclick = () => {
      if ((view === "reference") !== (b.dataset.view === "reference")) resetView();
      view = b.dataset.view;
      sampling = "";
      sync();
      hint();
    };
  for (const b of all("[data-preset]"))
    b.onclick = () => {
      remember();
      const styles = {
        clean: {},
        warm: { warmth: 35, tint: 8, contrast: 8 },
        cool: { warmth: -34, saturation: 92 },
        matte: { fade: 10, contrast: -7, saturation: 87 },
        bw: { saturation: 0, contrast: 18 },
      };
      const defaults = E.settings();
      for (const key of ["exposure", "contrast", "saturation", "warmth", "tint", "fade"])
        state.options[key] = defaults[key];
      Object.assign(state.options, styles[b.dataset.preset]);
      sync();
      schedule(0);
    };
  $("mode").onchange = () => {
    remember();
    const next = start($("mode").value);
    next.size = state.size;
    state = next;
    view = "compare";
    resetView();
    sync();
    schedule(0);
    if (state.mode === "lut" && !imported) $("cube").click();
  };
  $("grid").onchange = () => {
    remember();
    state.size = Number($("grid").value);
    sync();
    schedule(0);
  };
  $("fit").onclick = () => magnify(1 / zoom);
  $("less").onclick = () => magnify(1 / 1.4);
  $("more").onclick = () => magnify(1.4);
  $("split").oninput = draw;
  $("expand").onclick = () => {
    $("expand").textContent = box.classList.toggle("cm-full") ? "Exit" : "Expand";
    draw();
  };
  $("sampleSource").onclick = () => sample("from");
  $("sampleRef").onclick = () => sample("to");
  $("sampleReset").onclick = () => {
    remember();
    state.from = full();
    state.to = full();
    resetView();
    view = "compare";
    sync();
    schedule(0);
  };
  $("reset").onclick = () => {
    remember();
    state = start(state.mode);
    resetView();
    view = "compare";
    sync();
    schedule(0);
  };
  $("undo").onclick = () => restore(history, redo);
  $("redo").onclick = () => restore(redo, history);
  $("clear").onclick = clear;
  $("cancel").onclick = () => {
    stop();
    sync();
    schedule(0);
  };
  $("swap").onclick = () => {
    stop();
    [source, reference] = [reference, source];
    resetSession();
    state = start(state.mode === "pair" ? "pair" : "zones");
    cards();
    sync();
    schedule(0);
  };
  $("example").onclick = () => load("demo");
  $("open").onclick = $("sourceCard").onclick = () => $("file").click();
  $("choose").onclick = $("refCard").onclick = () => $("ref").click();
  $("import").onclick = $("chooseLut").onclick = () => $("cube").click();
  for (const [id, kind] of [
    ["file", "source"],
    ["ref", "reference"],
    ["cube", "lut"],
  ])
    $(id).onchange = (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (file) load(kind, file);
    };
  $("format").onchange = sync;
  $("quality").oninput = () => ($("qualityOut").textContent = $("quality").value + "%");
  $("lut").onclick = () => save("cube");
  $("save").onclick = () => save("photo");
  if ($("cloud")) $("cloud").onclick = () => save("cloud");
  $("applyBatch").onclick = () => $("batch").click();
  $("batch").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (files.length) save("batch", files);
  };
  box.ondragover = (e) => e.preventDefault();
  box.ondrop = (e) => {
    e.preventDefault();
    if (busy) return;
    const file = e.dataTransfer.files[0];
    if (!file) return;
    load(/\.cube$/i.test(file.name) ? "lut" : e.target.closest("#cm-refCard") ? "reference" : "source", file);
  };
  document.addEventListener("keydown", (e) => {
    if (busy) return;
    if (e.key === "Escape") {
      if (sampling) {
        resetView();
        view = "compare";
        sync();
        hint();
      } else if (box.classList.contains("cm-full")) $("expand").click();
    }
    if (e.target.matches("input,textarea,select,[contenteditable]")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && box.contains(e.target)) {
      e.preventDefault();
      $(e.shiftKey ? "redo" : "undo").click();
    }
    if (e.target !== canvas) return;
    if (e.key === "+" || e.key === "=") magnify(1.4);
    if (e.key === "-") magnify(1 / 1.4);
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      x = clamp(x + (0.05 * ((e.key === "ArrowRight") - (e.key === "ArrowLeft"))) / zoom);
      y = clamp(y + (0.05 * ((e.key === "ArrowDown") - (e.key === "ArrowUp"))) / zoom);
      draw();
    }
  });
  new ResizeObserver(draw).observe(canvas);
  sync();
  load("demo");
})();
