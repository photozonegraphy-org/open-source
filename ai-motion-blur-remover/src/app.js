(() => {
  "use strict";
  const root = new URL("../../", document.currentScript.src).href,
    box = document.getElementById("motionStudio"),
    $ = (id) => box.querySelector("#" + id),
    all = (q) => box.querySelectorAll(q),
    canvas = $("viewport"),
    ctx = canvas.getContext("2d"),
    E = deblurEngine(photoWeights(), motionTools(motionWeights(), detailWeights()));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
    clone = (v) => structuredClone(v);
  const sliders = {
    angle: ["Direction", 0, 179.5, 0.5, "°"],
    length: ["Blur distance", 1, 40, 0.25, " px"],
    bend: ["Arc bend", -55, 55, 1, "%"],
    deblur: ["Motion recovery", 0, 120, 1, "%"],
    refine: ["AI refinement", 0, 100, 1, "%"],
    damping: ["Stabilization", 0, 100, 1, "%"],
    ringing: ["Ringing control", 0, 100, 1, "%"],
    strength: ["Overall strength", 0, 100, 1, "%"],
    repair: ["Luminance denoise", 0, 100, 1, "%"],
    light: ["Auto lighting", 0, 100, 1, "%"],
    sharp: ["Sharpen", 0, 150, 1, "%"],
    noise: ["Input noise", 0, 26, 0.5, ""],
    chroma: ["Color noise", 0, 100, 1, "%"],
    clarity: ["Clarity", -100, 100, 1, "%"],
    threshold: ["Detail threshold", 0, 20, 0.5, ""],
    halo: ["Halo protection", 0, 100, 1, "%"],
    edge: ["Mask contrast", 0, 100, 1, "%"],
    feather: ["Edge feather", 0, 6, 0.1, "%"],
    radius: ["Brush radius", 0.25, 20, 0.25, "%"],
    ev: ["Exposure", -3, 3, 0.05, " EV"],
    contrast: ["Contrast", -60, 80, 1, ""],
    black: ["Blacks", -40, 40, 1, ""],
    white: ["Whites", -40, 40, 1, ""],
    shadows: ["Lift shadows", -80, 100, 1, ""],
    highlights: ["Recover highlights", -80, 100, 1, ""],
    sat: ["Saturation", 0, 200, 1, "%"],
    vibrance: ["Vibrance", -100, 100, 1, "%"],
    temp: ["Warmth", -80, 80, 1, ""],
    tint: ["Green / magenta", -70, 70, 1, ""],
    quality: ["Encoding quality", 10, 100, 1, "%"],
  };
  for (const group of all("[data-controls]"))
    for (const id of group.dataset.controls.split(" ")) {
      const [name, min, max, step] = sliders[id],
        label = document.createElement("label"),
        out = document.createElement("output"),
        input = document.createElement("input");
      label.append(name, out, input);
      out.id = id + "Out";
      out.setAttribute("for", id);
      Object.assign(input, {
        id,
        type: "range",
        min,
        max,
        step,
        title: "Double-click to reset " + name.toLowerCase(),
      });
      input.setAttribute("aria-label", name);
      group.append(label);
    }
  const colorKeys = "ev shadows highlights contrast black white sat vibrance temp tint mono".split(" ");
  const keys = [
    ...colorKeys,
    ..."deblur refine damping ringing strength repair light sharp autoNoise noise chroma clarity threshold halo".split(
      " ",
    ),
  ];
  const values = (obj, list = keys) => Object.fromEntries(list.map((k) => [k, obj[k]]));
  const presets = {
    auto: {},
    detail: { sharp: 32, threshold: 1, damping: 40, clarity: 12 },
    portrait: { deblur: 72, repair: 30, chroma: 45, ringing: 93, damping: 65 },
    dim: { light: 58, shadows: 18, repair: 65, chroma: 85, damping: 78 },
    print: { deblur: 112, sharp: 35, clarity: 18, damping: 34 },
    neutral: { deblur: 0, repair: 95, chroma: 78 },
    film: { temp: 18, tint: 8, black: 10, white: -7, sat: 87, contrast: 14, mono: false },
    bw: { mono: true, temp: 0, tint: 0, contrast: 30, black: -8 },
  };
  const presetKey = "pz-deblur-look-v1";
  let tracing = false,
    o,
    worker,
    w,
    h,
    sourceW,
    sourceH,
    view = "Compare",
    tab = "enhance",
    tool = "pan",
    ready = false,
    active = "",
    pending = false,
    rev = 0,
    job,
    settle,
    brief = false,
    last,
    notice = "",
    cloud = false,
    past = [],
    future = [],
    lastKey = "",
    lastTime = 0,
    inspect = false,
    zoom = 1,
    panX = 0,
    panY = 0,
    drag,
    ringTimer;
  function say(msg, bad = false) {
    $("status").textContent = msg;
    $("status").classList.toggle("problem", bad);
  }
  function history(key = "") {
    const time = Date.now();
    if (!key || key !== lastKey || time - lastTime > 600) {
      past.push(clone(o));
      if (past.length > 35) past.shift();
    }
    lastKey = key;
    lastTime = time;
    future = [];
  }
  function remember(next, key) {
    history(key);
    Object.assign(o, next);
    sync();
    update();
  }
  function travel(a, b) {
    if (!a.length) return;
    b.push(clone(o));
    o = a.pop();
    lastKey = "";
    sync();
    update();
    draw();
  }
  function enabled() {
    const busy = !!(active || pending || brief),
      locked = active === "export";
    box.classList.toggle("busy", busy);
    $("live").textContent = !ready
      ? "Open a photo"
      : busy
        ? "Processing…"
        : last
          ? "Live preview"
          : "Preview unavailable";
    $("cancel").hidden = !busy;
    for (const el of all(
      "aside button,aside select,aside input,[data-view],#expand,#actual,#minus,#plus,#fit,#reset",
    ))
      el.disabled = !ready || locked;
    for (const el of all("#download,#cloud,#saveDiff,#saveMask"))
      el.disabled = !ready || busy || !last || last.rev !== rev;
    $("undo").disabled = !past.length || locked;
    $("redo").disabled = !future.length || locked;
    $("open").disabled = $("example").disabled = $("clear").disabled = locked;
    $("clearBrush").disabled = !o?.strokes.length || locked;
    if (ready) $("upscale").disabled = locked || !canDouble();
  }
  function canDouble() {
    return o.crop[2] * o.crop[3] <= 6000000 && Math.max(o.crop[2], o.crop[3]) <= 8000;
  }
  function estimateSettings() {
    const f = last?.analysis;
    return f?.score > 0.105 ? { angle: f.angle, length: clamp(f.length, 1, 40) } : { angle: 0, length: 9 };
  }
  function motionUI() {
    if (!o) return;
    const a = last?.analysis,
      strong = a?.score >= 0.205,
      available = !o.blind && a?.score > 0.105,
      adaptive = o.blind || (!o.manual && !available && a?.local > 0);
    const { angle, length } = o.manual ? o : estimateSettings();
    for (const id of ["angle", "length"]) {
      const v = id === "angle" ? angle : length;
      $(id).value = v;
      $(id + "Out").value = v + sliders[id][4];
    }
    $("region").checked = o.region;
    $("shape").value = o.shape;
    $("bend").closest("label").hidden = o.shape !== "arc";
    $("automatic").setAttribute("aria-pressed", !o.manual && !o.blind);
    $("blind").setAttribute("aria-pressed", o.blind);
    $("manual").setAttribute("aria-pressed", o.manual);
    $("trace").setAttribute("aria-pressed", tracing);
    $("found").textContent = tracing
      ? "Trace one streak"
      : o.manual
        ? "Manual path"
        : adaptive
          ? "Local AI detail"
          : !a
            ? "Analyzing motion…"
            : available
              ? strong
                ? "Motion detected"
                : "Possible motion"
              : "No clear trail";
    $("evidence").textContent = tracing
      ? "Drag across a streak on the photo."
      : adaptive
        ? "Multiple directions · no fixed path"
        : o.manual || available
          ? length + " px · " + angle + "°" + (!o.manual && !strong ? " · Reduced strength" : "")
          : a
            ? "Recovery paused. Try Local AI or trace a streak."
            : "Checking the image";
    const g = $("trajectory").getContext("2d");
    g.clearRect(0, 0, 160, 160);
    g.save();
    g.translate(80, 80);
    g.strokeStyle = "#adc6cd";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, 69, 0, Math.PI * 2);
    g.moveTo(-75, 0);
    g.lineTo(75, 0);
    g.moveTo(0, -75);
    g.lineTo(0, 75);
    g.stroke();
    if (adaptive) {
      g.lineWidth = 5;
      g.strokeStyle = "#016550";
      for (const r of [14, 31, 48]) {
        g.beginPath();
        g.arc(0, 0, r, 0, 2 * Math.PI);
        g.stroke();
      }
    }
    if (available || o.manual) {
      g.rotate((angle * Math.PI) / 180);
      g.lineCap = "round";
      g.lineWidth = 8;
      g.strokeStyle = g.fillStyle = "#016550";
      const x = Math.min(50, 22 + length * 1.2);
      g.beginPath();
      for (let i = -1; i <= 1.001; i += 0.05) {
        const y = o.shape === "arc" ? (2 * x * (i * i - 1 / 3) * o.bend) / 100 : 0;
        if (o.shape !== "double") g.lineTo(x * i, y);
      }
      g.stroke();
      for (const k of [-1, 1]) {
        g.beginPath();
        g.arc(x * k, o.shape === "arc" ? (4 * x * o.bend) / 300 : 0, 8, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  }
  $("blind").onclick = () => {
    tracing = false;
    remember({ manual: false, blind: true, shape: "line", deblur: o.deblur || 100, refine: o.refine || 95 });
    if (view === "Original") show("Compare");
  };
  $("automatic").onclick = () => {
    tracing = false;
    remember({ manual: false, blind: false, shape: "line", deblur: o.deblur || 100 });
    if (view === "Original") show("Compare");
  };
  $("manual").onclick = () => {
    tracing = false;
    remember({
      ...(o.manual ? {} : estimateSettings()),
      manual: true,
      blind: false,
      deblur: o.deblur || 100,
    });
    if (view === "Original") show("Compare");
  };
  $("shape").onchange = () => {
    remember({
      ...(o.manual ? {} : estimateSettings()),
      manual: true,
      blind: false,
      shape: $("shape").value,
      deblur: o.deblur || 100,
    });
    if (view === "Original") show("Compare");
  };
  $("trace").onclick = () => {
    const next = !tracing;
    show(next ? "Original" : "Compare");
    tracing = next;
    motionUI();
    draw();
  };
  function sync(skip) {
    if (!o) return;
    w = o.turn % 2 ? sourceH : sourceW;
    h = o.turn % 2 ? sourceW : sourceH;
    for (const id of Object.keys(sliders)) {
      $(id).value = o[id];
      $(id + "Out").value = o[id] + sliders[id][4];
    }
    if (!Array.from($("ratio").options).some((opt) => opt.value === o.ratio))
      $("ratio").add(new Option(o.ratio, o.ratio));
    for (const id of ["model", "format", "ratio"]) $(id).value = o[id];
    for (const id of ["autoNoise", "mono", "invert", "neural", "lock"]) $(id).checked = o[id];
    motionUI();
    $("noise").closest("label").hidden = o.autoNoise;
    $("edge").closest("label").hidden = !o.ai;
    $("quality").closest("label").hidden = o.format.startsWith("png");
    $("detect").setAttribute("aria-pressed", o.ai);
    $("detect").textContent = o.ai ? "Disable subject detection" : "Enable AI subject mask";
    $("upscale").textContent = canDouble() ? "Enlarge 2× with AI" : "Crop to 6 MP or less for 2×";
    $("download").textContent = "Download " + (o.format === "png16" ? "PNG 16" : o.format.toUpperCase());
    $("exportNote").textContent =
      o.format === "jpg"
        ? "JPEG flattens transparency onto black. Choose PNG to preserve alpha."
        : "Export uses the current crop. Source metadata is omitted.";
    const vals = [...o.crop, ...o.output];
    ["left", "top", "cw", "ch", "ow", "oh"].forEach((id, i) => {
      if (id !== skip) $(id).value = vals[i];
    });
    $("outInfo").textContent =
      o.output.join(" × ") +
      " px · " +
      ((o.output[0] * o.output[1]) / 1e6).toFixed(2) +
      " MP" +
      (o.output.some((v, i) => v > o.crop[2 + i])
        ? o.neural && o.output.every((v, i) => v === 2 * o.crop[2 + i])
          ? " · Neural 2× active"
          : " · Standard resize"
        : "") +
      " · Up to 24 MP";
    for (const el of all("[data-tab]")) {
      const selected = el.dataset.tab === tab;
      $(el.dataset.tab).hidden = !selected;
      el.setAttribute("aria-pressed", selected);
    }
    for (const el of all("[data-view]")) el.setAttribute("aria-pressed", el.dataset.view === view);
    for (const el of all("[data-tool]")) el.setAttribute("aria-pressed", el.dataset.tool === tool);
    $("tip").textContent = {
      pan: "Teal marks areas that receive edits. Invert the base for a background or a blank selection.",
      protect: "Paint over areas to keep their original appearance.",
      include: "Paint to add areas to the selection.",
    }[tool];
    enabled();
  }
  function stop() {
    tracing = false;
    clearTimeout(settle);
    worker?.terminate();
    worker = last = drag = null;
    active = "";
    pending = brief = ready = false;
    past = [];
    future = [];
    notice = "";
    rev++;
    $("filename").textContent = "Drop a photo here";
    $("metrics").replaceChildren();
    $("hist").getContext("2d").clearRect(0, 0, $("hist").width, $("hist").height);
    $("ring").hidden = true;
    enabled();
    draw();
  }
  function fresh(demo, ai = false) {
    return {
      ...clone(E.defaults),
      crop: [0, 0, sourceW, sourceH],
      output: [sourceW, sourceH],
      lock: true,
      ai,
      model: ai ? o.model : E.defaults.model,
    };
  }
  let example = true;
  function open(file) {
    const ai = !!(ready && o.ai);
    stop();
    example = !file;
    active = "load";
    inspect = false;
    tab = "enhance";
    tool = "pan";
    view = "Compare";
    zoom = 1;
    panX = panY = 0;
    $("split").value = 50;
    enabled();
    say(file ? "Opening your photograph…" : "Preparing a motion blur example…");
    const url = URL.createObjectURL(
      new Blob(
        [
          photoWeights.toString(),
          "\n",
          detailWeights.toString(),
          "\n",
          motionWeights.toString(),
          "\n",
          motionTools.toString(),
          "\n",
          deblurEngine.toString(),
          "\n",
          enhanceCodec.toString(),
          "\n(",
          deblurWorker.toString(),
          ")(",
          JSON.stringify(root),
          ")",
        ],
        { type: "text/javascript" },
      ),
    );
    const current = (worker = new Worker(url));
    URL.revokeObjectURL(url);
    current.onerror = (e) => {
      if (current === worker) {
        stop();
        say("The worker stopped. Try a smaller image. " + (e.message || ""), true);
      }
    };
    current.onmessage = ({ data: m }) => {
      if (current !== worker) return;
      if (m.phase) {
        say(m.phase);
        return;
      }
      const finished = active;
      active = "";
      if (m.loaded) {
        sourceW = w = m.w;
        sourceH = h = m.h;
        o = fresh(example, ai);
        ready = true;
        const name = (example ? "Example" : file.name) + " · " + w + " × " + h + " · " + m.format;
        $("filename").textContent = $("filename").title = name;
        sync();
        update();
      } else if (m.error) {
        if (m.error.startsWith("Subject detection failed") && o?.ai && job?.model === o.model) {
          o.ai = false;
          o.invert = false;
          notice = m.error + " Showing the manual mask.";
          sync();
          update();
          return;
        }
        if (pending) {
          pump();
          return;
        }
        brief = false;
        clearTimeout(settle);
        if (finished === "load") stop();
        say(m.error, true);
        enabled();
      } else if (m.blob) {
        deliver(m.blob, job.layer);
        enabled();
      } else {
        if (job.rev === rev || (job.view === view && job.key === geometry() && brief)) {
          last = {
            ...m,
            turn: job.turn,
            mirror: job.mirror,
            rev: job.rev,
            view: job.view,
            rect: job.rect,
            draft: job.quick,
            original: surface(m.original, m.width, m.height),
            data: surface(m.data, m.width, m.height),
          };
          motionUI();
          figures();
          draw();
        }
        if (!pending && !brief) {
          $("outInfo").textContent =
            $("outInfo").textContent.split(" · Encoded")[0] +
            (m.bytes
              ? " · Encoded " + m.width + " × " + m.height + " preview " + (m.bytes / 1000).toFixed(1) + " KB"
              : "");
          if (notice) say(notice, true);
          else if (tracing) say("Drag across the full length of a streak. Escape cancels.");
          else if (m.tile)
            say("Actual output pixels. Drag to inspect another area. Choose Fit for the full image.");
          else
            say(
              {
                Difference: "Absolute channel changes, magnified 4×.",
                Mask: "Teal marks the enhanced area. Brushes override the base selection.",
                Clipping: "Red indicates maximum channel values. Blue indicates zero. Magenta means both.",
                Crop: "Drag corners to crop. The main download always uses these bounds.",
              }[view] || "Drag the divider to compare. Use the wheel to zoom or drop another photo.",
            );
        }
        pump();
        enabled();
      }
    };
    current.postMessage({ action: "open", file });
  }
  function whole() {
    return ["Crop", "Mask"].includes(view);
  }
  function geometry() {
    return whole() ? "full" : [...o.crop, ...o.output].join(",");
  }
  function update(quick = false) {
    if (!ready || active === "export") return;
    rev++;
    pending = true;
    brief = quick;
    clearTimeout(settle);
    if (quick)
      settle = setTimeout(() => {
        brief = false;
        pending = true;
        pump();
      }, 170);
    enabled();
    pump();
  }
  function inspection() {
    if (!inspect || whole()) return null;
    const [width, height] = o.output,
      w = Math.max(1, Math.min(canvas.clientWidth, width)),
      h = Math.max(1, Math.min(canvas.clientHeight, height));
    const x = clamp(Math.round((width - w) / 2 - panX), 0, width - w),
      y = clamp(Math.round((height - h) / 2 - panY), 0, height - h);
    return [x, y, w, h];
  }
  function pump() {
    if (active || !pending || !ready) return;
    pending = false;
    active = "preview";
    const layer = view === "Difference" ? "difference" : view === "Clipping" ? "clipping" : "result",
      rect = whole() ? [0, 0, w, h] : o.crop.slice();
    job = { rev, turn: o.turn, mirror: o.mirror, model: o.model, view, key: geometry(), rect, quick: brief };
    if (!last) say("Measuring noise and tone…");
    worker.postMessage({
      action: "preview",
      o,
      layer,
      fast: brief,
      tile: inspection(),
      showMask: view === "Mask",
      whole: whole(),
      limit: brief ? 550 : Math.max(1250, Math.min(2700, Math.round(zoom * 980))),
    });
  }
  function save(layer = "result", toCloud = false) {
    if (!ready || active || pending || brief || last?.rev !== rev) return;
    active = "export";
    cloud = toCloud;
    job = { layer };
    enabled();
    say("Rendering " + o.output.join(" × ") + " pixels…");
    worker.postMessage({ action: "export", o, layer });
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob),
      link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function deliver(blob, layer) {
    const name =
      { result: "motion-restored", mask: "selection", difference: "difference" }[layer] +
      "." +
      (o.format === "png16" ? "png" : o.format);
    if (!cloud) {
      download(blob, name);
      say(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
      return;
    }
    try {
      if (!window.PZCCloudSave) throw Error("Cloud is unavailable. Download a local copy.");
      await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/AI Motion Blur Remover" });
      say("Cloud save completed.");
    } catch (e) {
      say(e.message, true);
    }
  }
  function surface(data, width, height) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    c.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
    return c;
  }
  function figures() {
    $("metrics").replaceChildren();
    for (const [key, text] of [
      ["Noise estimate", last.noise.toFixed(1) + " / 255"],
      ["Mean change", (-last.delta).toFixed(1) + " / 255"],
      ["Black or white", (100 * last.clipped).toFixed(2) + "%"],
      ["Output", o.output.join(" × ")],
    ]) {
      const a = document.createElement("div"),
        b = document.createElement("strong");
      b.textContent = text;
      a.append(b, key);
      $("metrics").append(a);
    }
    const c = $("hist"),
      g = c.getContext("2d");
    c.width = 768;
    c.height = 118;
    const max = Math.log1p(Math.max(...last.hist, ...last.oldHist));
    for (const [hist, color] of [
      [last.oldHist, "#afbdd3"],
      [last.hist, "#007761bd"],
    ]) {
      g.fillStyle = color;
      hist.forEach((n, i) => g.fillRect(i * 3, c.height, 3, (-Math.log1p(n) * 114) / (max || 1)));
    }
  }

  function bounds() {
    const W = canvas.clientWidth,
      H = canvas.clientHeight;
    const ratio = inspect ? o.output[0] / o.output[1] : last.width / last.height,
      ww = inspect ? o.output[0] : Math.min(W, H * ratio) * zoom,
      hh = ww / ratio;
    const dx = Math.max(0, (ww - W) / 2),
      dy = Math.max(0, (hh - H) / 2);
    panX = clamp(panX, -dx, dx);
    panY = clamp(panY, -dy, dy);
    return { W, H, ww, hh, x: (W - ww) / 2 + panX, y: (H - hh) / 2 + panY };
  }
  function fit() {
    inspect = false;
    zoom = 1;
    panX = panY = 0;
    update();
    draw();
  }
  function zoomAt(next, u = canvas.clientWidth / 2, v = canvas.clientHeight / 2) {
    if (!last) return;
    inspect = false;
    next = clamp(next, 0.05, 32);
    const a = u - canvas.clientWidth / 2,
      b = v - canvas.clientHeight / 2;
    panX = a - ((a - panX) * next) / zoom;
    panY = b - ((b - panY) * next) / zoom;
    zoom = next;
    draw();
    update(true);
  }
  function cropBox(b) {
    return [
      b.x + (o.crop[0] * b.ww) / w,
      b.y + (o.crop[1] * b.hh) / h,
      (o.crop[2] * b.ww) / w,
      (o.crop[3] * b.hh) / h,
    ];
  }
  function draw() {
    const d = Math.min(2, devicePixelRatio || 1);
    const W = canvas.clientWidth,
      H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) {
      canvas.width = Math.round(W * d);
      canvas.height = Math.round(H * d);
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, W, H);
    $("actual").setAttribute("aria-pressed", inspect);
    const split = last && view === "Compare";
    $("splitRow").hidden = $("rightBadge").hidden = !split;
    $("badge").textContent = active ? "Preparing…" : "Open a photo or try the example";
    if (!last) return;
    const b = bounds(),
      { x, y, ww, hh } = b,
      line = (+$("split").value * W) / 100;
    const place = (c) =>
      last.tile
        ? ctx.drawImage(c, Math.round(x + last.tile[0]), Math.round(y + last.tile[1]))
        : ctx.drawImage(c, x, y, ww, hh);
    const label = split ? "Original" : view;
    $("badge").textContent =
      label +
      (inspect ? " · 100% pixels" : " · " + Math.round(zoom * 100) + "% of fit") +
      (last.draft ? " · Preview" : "");
    canvas.style.cursor = split
      ? "ew-resize"
      : view === "Crop" || (whole() && tool !== "pan")
        ? "crosshair"
        : "grab";
    place(split || view === "Original" ? last.original : last.data);
    if (split) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(line, 0, W, H);
      ctx.clip();
      ctx.clearRect(0, 0, W, H);
      place(last.data);
      ctx.restore();
      ctx.fillStyle = "white";
      ctx.fillRect(line - 1, 0, 2, H);
      ctx.beginPath();
      ctx.arc(line, H / 2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#10364c";
      ctx.fillRect(line - 3, H / 2 - 5, 2, 10);
      ctx.fillRect(line + 1, H / 2 - 5, 2, 10);
    }
    if (tracing) {
      canvas.style.cursor = "crosshair";
      if (drag?.kind === "trace") {
        const p = x + drag.u * ww,
          q = y + drag.v * hh;
        ctx.save();
        ctx.strokeStyle = "white";
        ctx.shadowColor = "black";
        ctx.shadowBlur = 3;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p, q);
        ctx.lineTo(drag.x, drag.y);
        ctx.stroke();
        const d = Math.hypot(((drag.x - p) * o.crop[2]) / ww, ((drag.y - q) * o.crop[3]) / hh);
        ctx.fillStyle = "white";
        ctx.font = "bold 14px sans-serif";
        ctx.fillText(d.toFixed(1) + " px", drag.x + 6, drag.y - 10);
        ctx.restore();
      }
    }
    if (view === "Mask" && last.view === "Mask") {
      if (!last.mask) {
        ctx.fillStyle = "#12dcc046";
        ctx.fillRect(x, y, ww, hh);
      } else {
        if (!last.overlay) {
          const { values, w: mw, h: mh } = last.mask,
            data = new Uint8ClampedArray(mw * mh * 4);
          for (let i = 0; i < values.length; i++) {
            data[4 * i] = 15;
            data[4 * i + 1] = 227;
            data[4 * i + 2] = 195;
            data[4 * i + 3] = values[i] * 0.34;
          }
          last.overlay = surface(data, mw, mh);
        }
        place(last.overlay);
      }
      if (drag?.kind === "brush") {
        const s = drag.stroke;
        ctx.save();
        ctx.lineCap = ctx.lineJoin = "round";
        ctx.strokeStyle = { protect: "#f8515188", include: "#26f5d87a", exclude: "#ff9e297a" }[s.mode];
        ctx.lineWidth = 2 * s.radius * Math.min(ww, hh);
        ctx.beginPath();
        for (let i = 0; i < s.points.length; i += 2)
          ctx.lineTo(x + s.points[i] * ww, y + s.points[i + 1] * hh);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (view === "Crop") {
      const [a, b0, c, e] = cropBox(b);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.rect(a, b0, c, e);
      ctx.fillStyle = "#020810ab";
      ctx.fill("evenodd");
      ctx.strokeStyle = "white";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(a, b0, c, e);
      ctx.strokeStyle = "#ffffff80";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const t of [1 / 3, 2 / 3]) {
        ctx.moveTo(a + t * c, b0);
        ctx.lineTo(a + t * c, b0 + e);
        ctx.moveTo(a, b0 + t * e);
        ctx.lineTo(a + c, b0 + t * e);
      }
      ctx.stroke();
      ctx.fillStyle = "white";
      for (const i of [a, a + c]) for (const j of [b0, b0 + e]) ctx.fillRect(i - 6, j - 6, 12, 12);
      ctx.restore();
    }
  }
  function show(v) {
    tracing = false;
    const old = whole();
    view = v;
    $("ring").hidden = true;
    if (old !== whole()) {
      inspect = false;
      zoom = 1;
      panX = panY = 0;
    }
    sync();
    draw();
    update();
  }
  function panel(key) {
    tab = key;
    if (key !== "mask") tool = "pan";
    show(
      key === "mask"
        ? "Mask"
        : key === "crop"
          ? "Crop"
          : key === "export"
            ? "Result"
            : view === "Result"
              ? "Result"
              : "Compare",
    );
  }
  function aspect() {
    if (o.ratio === "free") return 0;
    if (o.ratio === "source") return w / h;
    const [a, b] = o.ratio.split(":").map(Number);
    return a / b;
  }
  function cropTo(x, y, width, height) {
    width = clamp(Math.round(width), 1, w);
    height = clamp(Math.round(height), 1, h);
    o.crop = [clamp(Math.round(x), 0, w - width), clamp(Math.round(y), 0, h - height), width, height];
    o.output = [width, height];
  }
  function sized(width, height, maxW, maxH, vertical = false) {
    const a = aspect();
    if (a) {
      if (vertical) width = height * a;
      else height = width / a;
      const f = Math.min(1, maxW / width, maxH / height);
      width *= f;
      height *= f;
    }
    return [clamp(Math.round(width), 1, maxW), clamp(Math.round(height), 1, maxH)];
  }
  function resize(width, height) {
    const s = Math.min(1, Math.sqrt(24000000 / (width * height)), 16000 / Math.max(width, height));
    const out = [width, height].map((v) => Math.max(1, Math.floor(v * s)));
    o.output = out;
  }
  function movePoint(e) {
    const b = bounds();
    return [clamp((e.offsetX - b.x) / b.ww, 0, 1), clamp((e.offsetY - b.y) / b.hh, 0, 1)];
  }
  function ring(x, y) {
    if (!last) return;
    const b = bounds();
    const el = $("ring");
    el.style.width = el.style.height = (2 * Math.min(b.ww, b.hh) * o.radius) / 100 + "px";
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.hidden = false;
    clearTimeout(ringTimer);
    ringTimer = setTimeout(() => (el.hidden = true), 900);
  }
  canvas.onpointerdown = (e) => {
    if (
      !last ||
      (whole() && (last.view !== view || last.turn !== o.turn || last.mirror !== o.mirror)) ||
      drag ||
      active === "export" ||
      e.button !== 0
    )
      return;
    const X = e.offsetX,
      Y = e.offsetY,
      [u, v] = movePoint(e),
      b = bounds();
    let kind = "pan",
      corners;
    if (tracing) {
      if (X < b.x || Y < b.y || X > b.x + b.ww || Y > b.y + b.hh) return;
      kind = "trace";
    } else if (view === "Crop") {
      const [a, t, c, d] = cropBox(b);
      const right = X > a + c / 2,
        bottom = Y > t + d / 2;
      if (Math.abs(X - (a + (right ? c : 0))) < 20 && Math.abs(Y - (t + (bottom ? d : 0))) < 20) {
        kind = "corner";
        corners = [right, bottom];
      } else if (X >= a && X <= a + c && Y >= t && Y <= t + d) kind = "move";
    } else if (
      view === "Compare" &&
      ((!inspect && zoom <= 1) || Math.abs(X - (b.W * $("split").value) / 100) < 22)
    )
      kind = "split";
    else if (view === "Mask" && tool !== "pan") {
      if (X < b.x || Y < b.y || X > b.x + b.ww || Y > b.y + b.hh) return;
      kind = "brush";
    }
    canvas.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      kind,
      x: X,
      y: Y,
      u,
      v,
      corners,
      crop: o.crop.slice(),
      stroke: { mode: tool, radius: o.radius / 100, points: [u, v, u + 0.00001, v] },
    };
    if (kind === "corner" || kind === "move") history();
    if (kind === "split" || kind === "brush") canvas.onpointermove(e);
  };
  canvas.onpointermove = (e) => {
    if (!last) return;
    if (view === "Mask" && tool !== "pan") ring(e.offsetX, e.offsetY);
    if (!drag || e.pointerId !== drag.id) return;
    const [u, v] = movePoint(e),
      [x, y, c, d] = drag.crop;
    if (drag.kind === "split") $("split").value = (e.offsetX * 100) / canvas.clientWidth;
    else if (drag.kind === "pan") {
      panX += e.offsetX - drag.x;
      panY += e.offsetY - drag.y;
    } else if (drag.kind === "brush") drag.stroke.points.push(u, v);
    else if (drag.kind === "trace") {
      drag.dx = (u - drag.u) * c;
      drag.dy = (v - drag.v) * d;
    } else {
      if (drag.kind === "move") {
        o.crop[0] = clamp(Math.round(x + (u - drag.u) * w), 0, w - c);
        o.crop[1] = clamp(Math.round(y + (v - drag.v) * h), 0, h - d);
      } else {
        const [right, bottom] = drag.corners,
          ax = right ? x : x + c,
          ay = bottom ? y : y + d;
        const [cw, ch] = sized(
          Math.max(1, (u * w - ax) * (right ? 1 : -1)),
          Math.max(1, (v * h - ay) * (bottom ? 1 : -1)),
          right ? w - ax : ax,
          bottom ? h - ay : ay,
        );
        cropTo(right ? ax : ax - cw, bottom ? ay : ay - ch, cw, ch);
      }
      sync();
      $("outInfo").textContent = o.output.join(" × ") + " px";
      $("metrics").lastElementChild?.querySelector("strong")?.replaceChildren(o.output.join(" × "));
    }
    drag.x = e.offsetX;
    drag.y = e.offsetY;
    draw();
  };
  canvas.onlostpointercapture = () => {
    if (!drag) return;
    if (drag.kind === "trace") {
      const { dx, dy } = drag;
      drag = null;
      if (!tracing) return;
      const length = Math.hypot(dx, dy);
      if (!(length >= 1 && length <= 40)) {
        draw();
        say("Trace a streak between 1 and 40 source pixels. Zoom in for short trails.", true);
        return;
      }
      const angle = (Math.round((((Math.atan2(dy, dx) * 180) / Math.PI + 180) % 180) * 2) / 2) % 180;
      history();
      Object.assign(o, {
        manual: true,
        blind: false,
        length: Math.round(length * 4) / 4,
        angle,
        shape: "line",
        deblur: o.deblur || 100,
      });
      show("Compare");
      return;
    }
    if (drag.kind === "brush") {
      history();
      o.strokes.push(drag.stroke);
    }
    if (drag.kind === "pan" && inspect) update();
    if (["brush", "move", "corner"].includes(drag.kind)) {
      sync();
      update();
    }
    drag = null;
  };
  canvas.onpointerleave = () => ($("ring").hidden = true);
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!last || (!e.ctrlKey && zoom <= 1 && e.deltaY > 0)) return;
      e.preventDefault();
      zoomAt(zoom * Math.exp(-e.deltaY * 0.002), e.offsetX, e.offsetY);
    },
    { passive: false },
  );

  for (const id of Object.keys(sliders)) {
    $(id).oninput = () => {
      const v = +$(id).value;
      $(id + "Out").value = v + sliders[id][4];
      if (id === "radius") {
        o.radius = v;
        ring(canvas.clientWidth / 2, canvas.clientHeight / 2);
        return;
      }
      history(id);
      if (id === "angle" || id === "length") {
        if (!o.manual) Object.assign(o, estimateSettings());
        o.manual = true;
        o.blind = false;
        if (!o.deblur) {
          o.deblur = 100;
          $("deblur").value = 100;
          $("deblurOut").value = "100%";
        }
      }
      o[id] = v;
      tracing = false;
      motionUI();
      if (view === "Original") view = "Compare";
      if (view === "Compare")
        for (const el of all("[data-view]")) el.setAttribute("aria-pressed", el.dataset.view === view);
      update(true);
    };
    $(id).ondblclick = () => {
      $(id).value = E.defaults[id];
      $(id).oninput();
    };
  }
  for (const id of ["model", "format"]) $(id).onchange = () => remember({ [id]: $(id).value });
  for (const id of ["region", "autoNoise", "mono", "invert", "neural", "lock"])
    $(id).onchange = () => {
      history();
      o[id] = $(id).checked;
      if (id === "lock" && o.lock)
        resize(o.output[0], Math.max(1, Math.round((o.output[0] * o.crop[3]) / o.crop[2])));
      sync();
      update();
    };
  for (const el of all("[data-tab]")) el.onclick = () => panel(el.dataset.tab);
  for (const el of all("[data-view]"))
    el.onclick = () => {
      const v = el.dataset.view;
      if (v === "Mask") {
        tab = "mask";
        tool = "pan";
      } else if (tab === "crop") tab = "enhance";
      show(v);
    };
  for (const el of all("[data-tool]"))
    el.onclick = () => {
      tool = el.dataset.tool;
      show("Mask");
    };
  for (const el of all("[data-preset]"))
    el.onclick = () => {
      const name = el.dataset.preset;
      remember({ ...values(E.defaults, ["bw", "film"].includes(name) ? colorKeys : keys), ...presets[name] });
      if (view === "Original") show("Compare");
    };
  $("detect").onclick = () => {
    notice = "";
    remember({ ai: !o.ai, invert: false });
    show("Mask");
  };
  $("clearBrush").onclick = () => remember({ strokes: [] });
  $("clearMask").onclick = () => remember({ strokes: [], ai: false, invert: false });
  $("neutral").onclick = () => remember(values(E.defaults, colorKeys));
  $("upscale").onclick = () => {
    if (!canDouble()) return;
    remember({ neural: true, output: o.crop.slice(2).map((x) => x * 2) });
    panel("export");
  };
  $("keep").onclick = () => {
    try {
      localStorage.setItem(presetKey, JSON.stringify(values(o)));
      say("Preset saved on this device.");
    } catch {
      say("Browser storage is unavailable.", true);
    }
  };
  $("forget").onclick = () => {
    try {
      localStorage.removeItem(presetKey);
      say("Saved preset cleared.");
    } catch {
      say("Browser storage is unavailable.", true);
    }
  };
  $("reuse").onclick = () => {
    try {
      const v = values(JSON.parse(localStorage.getItem(presetKey)));
      if (
        keys.some(
          (k) =>
            typeof v[k] !== typeof E.defaults[k] ||
            (sliders[k] && !(v[k] >= sliders[k][1] && v[k] <= sliders[k][2])),
        )
      )
        throw Error();
      remember(v);
      show("Compare");
    } catch {
      say("Save a preset in this browser first.", true);
    }
  };
  for (const el of all("[data-orient]"))
    el.onclick = () => {
      history();
      o = E.orientSettings(o, w, h, el.dataset.orient);
      zoom = 1;
      panX = panY = 0;
      inspect = false;
      sync();
      update();
    };
  $("ratio").onchange = () => {
    history();
    o.ratio = $("ratio").value;
    if (aspect()) {
      const [c, d] = sized(w, h, w, h);
      cropTo((w - c) / 2, (h - d) / 2, c, d);
    }
    sync();
    draw();
    update();
  };
  $("center").onclick = () => {
    const [, , c, d] = o.crop;
    remember({ crop: [Math.floor((w - c) / 2), Math.floor((h - d) / 2), c, d] });
    draw();
  };
  $("full").onclick = () => {
    remember({ ratio: "free", crop: [0, 0, w, h], output: [w, h] });
    draw();
  };
  for (const id of ["left", "top", "cw", "ch", "ow", "oh"]) {
    $(id).oninput = () => {
      if (!$(id).value) return;
      const v = clamp(Math.round(+$(id).value), id === "left" || id === "top" ? 0 : 1, 16000);
      history(id);
      const [x, y, c, d] = o.crop;
      if (id === "left") o.crop[0] = Math.min(w - c, v);
      else if (id === "top") o.crop[1] = Math.min(h - d, v);
      else if (id === "cw" || id === "ch") {
        const [a, b] = sized(id === "cw" ? v : c, id === "ch" ? v : d, w, h, id === "ch");
        cropTo(x, y, a, b);
      } else {
        let [a, b] = o.output;
        if (id === "ow") {
          a = v;
          if (o.lock) b = Math.max(1, Math.round((a * d) / c));
        } else {
          b = v;
          if (o.lock) a = Math.max(1, Math.round((b * c) / d));
        }
        resize(a, b);
      }
      sync(id);
      draw();
      update(true);
    };
    $(id).onblur = () => sync();
  }
  for (const el of all("[data-size]"))
    el.onclick = () => {
      const [, , c, d] = o.crop,
        v = +el.dataset.size,
        f = v > 4 ? v / Math.max(c, d) : v;
      if (v <= 4 && (c * d * v * v > 24000000 || Math.max(c, d) * v > 16000)) {
        say("Choose a smaller crop for " + v + "×. Maximum 24 MP and 16,000 px per side.", true);
        return;
      }
      history();
      resize(Math.max(1, Math.round(c * f)), Math.max(1, Math.round(d * f)));
      sync();
      update();
    };
  $("toExport").onclick = () => panel("export");
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    if (e.target.files.length) open(e.target.files[0]);
    e.target.value = "";
  };
  $("example").onclick = () => open();
  $("cancel").onclick = $("clear").onclick = () => {
    stop();
    say("Open a photo to begin.");
  };
  $("reset").onclick = () => {
    history();
    o = fresh(example, false);
    inspect = false;
    notice = "";
    tool = "pan";
    tab = "enhance";
    zoom = 1;
    panX = panY = 0;
    $("split").value = 50;
    show("Compare");
  };
  $("undo").onclick = () => travel(past, future);
  $("redo").onclick = () => travel(future, past);
  $("download").onclick = () => save();
  if ($("cloud")) $("cloud").onclick = () => save("result", true);
  $("saveDiff").onclick = () => save("difference");
  $("saveMask").onclick = () => save("mask");
  $("split").oninput = draw;
  $("compare").onclick = () => {
    if (tab === "crop") tab = "enhance";
    show("Compare");
  };
  $("fit").onclick = fit;
  $("actual").onclick = () => {
    if (!last) return;
    if (whole()) {
      zoomAt((zoom * w) / bounds().ww);
      return;
    }
    const ratio = o.output[0] / bounds().ww;
    panX *= ratio;
    panY *= ratio;
    zoom *= ratio;
    inspect = true;
    draw();
    update();
  };
  $("plus").onclick = () => zoomAt(zoom * 1.5);
  $("minus").onclick = () => zoomAt(zoom / 1.5);
  $("expand").onclick = () => {
    $("expand").textContent = box.classList.toggle("lg-expanded") ? "Exit" : "Expand";
    draw();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && tracing) {
      show("Compare");
      return;
    }
    if (e.key === "Escape" && box.classList.contains("lg-expanded")) $("expand").click();
    if (!ready || active === "export" || e.target.matches("input,textarea,select,[contenteditable]")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      $(e.shiftKey ? "redo" : "undo").click();
    }
    if (e.target === canvas) {
      if (e.key === "+" || e.key === "=") $("plus").click();
      if (e.key === "-") $("minus").click();
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        panX += 32 * ((e.key === "ArrowLeft") - (e.key === "ArrowRight"));
        panY += 32 * ((e.key === "ArrowUp") - (e.key === "ArrowDown"));
        draw();
        if (inspect) update(true);
      }
    }
  });
  box.ondragover = (e) => e.preventDefault();
  box.ondrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length && active !== "export") open(e.dataTransfer.files[0]);
  };
  document.addEventListener("paste", (e) => {
    const file = e.clipboardData?.files?.[0];
    if (
      file?.type.startsWith("image/") &&
      active !== "export" &&
      !e.target.matches("input,textarea,[contenteditable]")
    )
      open(file);
  });
  new ResizeObserver(() => {
    draw();
    if (inspect) update(true);
  }).observe(canvas);
  open();
})();
