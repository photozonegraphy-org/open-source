(() => {
  "use strict";
  const root = new URL("../../", document.currentScript.src).href,
    box = document.getElementById("night"),
    $ = (id) => box.querySelector("#" + id),
    all = (q) => box.querySelectorAll(q),
    canvas = $("viewport"),
    ctx = canvas.getContext("2d"),
    E = glowEngine(glowWeights());
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
    clone = (v) => structuredClone(v);
  const sliders = {
    strength: ["Glow removal", 0, 100, 1, "%"],
    color: ["Color cast correction", 0, 100, 1, "%"],
    uniform: ["Uniform glow", 0, 100, 1, "%"],
    star: ["Highlight protection", 0, 100, 1, "%"],
    smooth: ["Smoothing", 0, 100, 1, "%"],
    density: ["Sampling grid", 8, 32, 1, ""],
    protect: ["Reject bright samples", 0, 100, 1, "%"],
    floor: ["Shadow roll-off", 0, 30, 1, ""],
    skyEV: ["AI input exposure", 0, 4, 0.25, " EV"],
    edge: ["AI edge offset", -20, 20, 0.25, "%"],
    horizon: ["Sky above horizon", 1, 100, 0.5, "%"],
    feather: ["Edge feather", 0, 6, 0.1, "%"],
    radius: ["Brush radius", 0.25, 20, 0.25, "%"],
    ev: ["Exposure", -3, 4, 0.05, " EV"],
    contrast: ["Contrast", -60, 80, 1, ""],
    black: ["Black point", -20, 30, 0.25, ""],
    stretch: ["Asinh stretch", 0, 45, 0.25, ""],
    sat: ["Saturation", 0, 200, 1, "%"],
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
  const presets = {
    gentle: { strength: 58, color: 75, uniform: 25, star: 92, protect: 93, smooth: 78 },
    city: { strength: 96, color: 100, uniform: 83, star: 80, protect: 56, smooth: 34 },
    moon: { strength: 80, color: 45, uniform: 24, star: 95, protect: 80, smooth: 78 },
    cast: { strength: 78, color: 100, uniform: 75, star: 84, protect: 64, smooth: 53 },
  };
  let o,
    worker,
    w,
    h,
    view = "Compare",
    tab = "remove",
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
    for (const el of all("#download,#cloud,#saveGlow,#saveMask,#csv"))
      el.disabled = !ready || busy || !last || last.rev !== rev;
    $("undo").disabled = !past.length || locked;
    $("redo").disabled = !future.length || locked;
    $("open").disabled = $("example").disabled = $("clear").disabled = locked;
    $("clearBrush").disabled = !o?.strokes.length || locked;
    $("clearPins").disabled = !o?.pins.length || locked;
  }
  function sync(skip) {
    if (!o) return;
    for (const id of Object.keys(sliders)) {
      $(id).value = o[id];
      $(id + "Out").value = o[id] + sliders[id][4];
    }
    for (const id of ["mode", "format", "ratio"]) $(id).value = o[id];
    for (const id of ["skyOnly", "adaptive", "lock"]) $(id).checked = o[id];
    for (const id of ["skyEV", "edge"]) $(id).closest("label").hidden = !o.ai;
    $("horizon").closest("label").hidden = o.ai;
    $("smooth").closest("label").hidden = !["ai", "local"].includes(o.mode);
    $("quality").closest("label").hidden = o.format.startsWith("png");
    $("modelNote").textContent =
      o.mode === "ai"
        ? "A small on-device neural network estimates glow from the colors and texture of sky samples. Double-click a slider to reset it."
        : "The background is estimated from dim pixels. Local handles uneven light, while a plane is best for a gentle directional gradient.";
    $("detect").setAttribute("aria-pressed", o.ai);
    $("detect").textContent = o.ai ? "AI sky mask on" : "Enable AI sky mask";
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
      (o.output.some((v, i) => v > o.crop[2 + i]) ? " · Enlarged from crop" : "");
    for (const el of all("[data-tab]")) {
      const selected = el.dataset.tab === tab;
      $(el.dataset.tab).hidden = !selected;
      el.setAttribute("aria-pressed", selected);
    }
    for (const el of all("[data-view]")) el.setAttribute("aria-pressed", el.dataset.view === view);
    for (const el of all("[data-tool]")) el.setAttribute("aria-pressed", el.dataset.tool === tool);
    $("tip").textContent = {
      pan: "Teal shows the sky. Drag to pan when zoomed.",
      protect: "Paint to preserve land, clouds or bright objects.",
      include: "Paint to include areas missed by the sky mask.",
      exclude: "Paint to ignore stars or nebulae when estimating glow. Corrections still apply here.",
      pin: "Click clean sky to give it extra weight. Click a gold anchor again to remove it.",
    }[tool];
    enabled();
  }
  function stop() {
    clearTimeout(settle);
    worker?.terminate();
    worker = last = drag = null;
    active = "";
    pending = brief = ready = false;
    past = [];
    future = [];
    notice = "";
    rev++;
    $("filename").textContent = "Drop a night photo here";
    $("metrics").replaceChildren();
    $("hist").getContext("2d").clearRect(0, 0, $("hist").width, $("hist").height);
    $("ring").hidden = true;
    enabled();
    draw();
  }
  function fresh(demo, ai = false) {
    return { ...clone(E.defaults), crop: [0, 0, w, h], output: [w, h], ridge: demo, lock: true, ai };
  }
  let example = true;
  function open(file) {
    const ai = !!(ready && o.ai);
    stop();
    example = !file;
    active = "load";
    tab = "remove";
    tool = "pan";
    view = "Compare";
    zoom = 1;
    panX = panY = 0;
    $("split").value = 50;
    enabled();
    say(file ? "Opening your photograph…" : "Building an example sky…");
    const url = URL.createObjectURL(
      new Blob(
        [
          glowWeights.toString(),
          "\n",
          glowEngine.toString(),
          "\n",
          glowCodec.toString(),
          "\n(",
          glowWorker.toString(),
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
        w = m.w;
        h = m.h;
        o = fresh(example, ai);
        ready = true;
        const name = (example ? "Example" : file.name) + " · " + w + " × " + h + " · " + m.format;
        $("filename").textContent = $("filename").title = name;
        sync();
        update();
      } else if (m.error) {
        if (m.error.startsWith("Sky detection failed") && o?.ai) {
          o.ai = false;
          notice = "Sky detector unavailable. Using the manual boundary.";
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
            rev: job.rev,
            view: job.view,
            rect: job.rect,
            draft: job.quick,
            original: surface(m.original, m.width, m.height),
            data: surface(m.data, m.width, m.height),
          };
          figures();
          draw();
        }
        if (!pending && !brief) {
          if (m.weak)
            say(
              "Too few usable sky samples. Check the mask or increase the sampling grid. Glow removal is inactive.",
              true,
            );
          else if (notice) say(notice, true);
          else if (
            view !== "Sky" &&
            view !== "Samples" &&
            view !== "Crop" &&
            m.layer === "result" &&
            !m.data.some((v, i) => v !== m.original[i])
          )
            say(
              o.strength === 0
                ? "Glow removal is at zero. Increase it to apply a correction."
                : "No visible change at this preview depth. Check the mask or try Local gradient. A dark sky may need little correction.",
            );
          else
            say(
              {
                Glow: "Light removed before color adjustments. Look for useful sky detail here.",
                Sky: "Teal shows the corrected area. The brush overrides the boundary.",
                Samples:
                  "Green samples carry more weight. Gray samples have less influence. Gold points are your anchors.",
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
    return ["Crop", "Sky", "Samples"].includes(view);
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
  function pump() {
    if (active || !pending || !ready) return;
    pending = false;
    active = "preview";
    const layer = view === "Glow" ? "glow" : "result",
      rect = whole() ? [0, 0, w, h] : o.crop.slice();
    job = { rev, view, key: geometry(), rect, quick: brief };
    if (!last) say("Measuring sky background…");
    worker.postMessage({
      action: "preview",
      o,
      layer,
      showMask: view === "Sky" || view === "Samples",
      whole: whole(),
      limit: brief ? 760 : Math.max(1600, Math.min(2800, Math.round(zoom * 1150))),
    });
  }
  function save(layer = "result", toCloud = false) {
    if (!ready || active || pending || brief || last?.rev !== rev || drag) return;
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
      { result: "night-sky", mask: "sky-mask", glow: "removed-glow" }[layer] +
      "." +
      (o.format === "png16" ? "png" : o.format);
    if (!cloud) {
      download(blob, name);
      say(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
      return;
    }
    try {
      if (!window.PZCCloudSave) throw Error("Cloud is unavailable. Download a local copy.");
      await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Light Pollution Remover" });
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
      ["Samples", last.samples.length],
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
    const ratio = last.width / last.height,
      ww = Math.min(W, H * ratio) * zoom,
      hh = ww / ratio;
    const dx = Math.max(0, (ww - W) / 2),
      dy = Math.max(0, (hh - H) / 2);
    panX = clamp(panX, -dx, dx);
    panY = clamp(panY, -dy, dy);
    return { W, H, ww, hh, x: (W - ww) / 2 + panX, y: (H - hh) / 2 + panY };
  }
  function fit() {
    zoom = 1;
    panX = panY = 0;
    draw();
  }
  function zoomAt(next, u = canvas.clientWidth / 2, v = canvas.clientHeight / 2) {
    if (!last) return;
    next = clamp(next, 1, 16);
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
    const split = last && view === "Compare";
    $("splitRow").hidden = $("rightBadge").hidden = !split;
    $("badge").textContent = active ? "Preparing…" : "Open a photo or try the example";
    if (!last) return;
    const b = bounds(),
      { x, y, ww, hh } = b,
      line = (+$("split").value * W) / 100;
    const place = (c) => ctx.drawImage(c, x, y, ww, hh);
    const label = split ? "Original" : view === "Glow" ? "Removed glow" : view;
    $("badge").textContent =
      label + " · " + Math.round(zoom * 100) + "% of fit" + (last.draft ? " · Preview" : "");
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
    if ((view === "Sky" || view === "Samples") && last.mask) {
      if (!last.overlay) {
        const { sky, exclude, w: mw, h: mh } = last.mask,
          data = new Uint8ClampedArray(mw * mh * 4);
        for (let i = 0; i < sky.length; i++) {
          const skip = exclude && exclude[i] > 120;
          data[4 * i] = skip ? 255 : 15;
          data[4 * i + 1] = skip ? 147 : 227;
          data[4 * i + 2] = skip ? 30 : 195;
          data[4 * i + 3] = skip ? 135 : sky[i] * (view === "Sky" ? 0.35 : 0.07);
        }
        last.overlay = surface(data, mw, mh);
      }
      place(last.overlay);
      if (view === "Samples")
        for (const [u, v, wt, pin] of last.samples) {
          ctx.beginPath();
          ctx.arc(x + u * ww, y + v * hh, pin ? 6 : 3, 0, Math.PI * 2);
          ctx.fillStyle = pin ? "#ffbd45" : wt > 0.2 ? "#7ef6ac" : "#c4ccdc99";
          ctx.fill();
          ctx.strokeStyle = "#173047";
          ctx.lineWidth = 1;
          ctx.stroke();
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
    const old = whole();
    view = v;
    $("ring").hidden = true;
    if (old !== whole()) {
      zoom = 1;
      panX = panY = 0;
    }
    sync();
    draw();
    update();
  }
  function panel(key) {
    tab = key;
    if (key !== "sky") tool = "pan";
    show(
      key === "sky"
        ? "Sky"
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
      drag ||
      active === "export" ||
      e.button !== 0 ||
      (whole() && last.rect.join(",") !== [0, 0, w, h].join(","))
    )
      return;
    const X = e.offsetX,
      Y = e.offsetY,
      [u, v] = movePoint(e),
      b = bounds();
    let kind = "pan",
      corners;
    if (view === "Crop") {
      const [a, t, c, d] = cropBox(b);
      const right = X > a + c / 2,
        bottom = Y > t + d / 2;
      if (Math.abs(X - (a + (right ? c : 0))) < 20 && Math.abs(Y - (t + (bottom ? d : 0))) < 20) {
        kind = "corner";
        corners = [right, bottom];
      } else if (X >= a && X <= a + c && Y >= t && Y <= t + d) kind = "move";
    } else if (view === "Compare" && (zoom === 1 || Math.abs(X - (b.W * $("split").value) / 100) < 22))
      kind = "split";
    else if ((view === "Sky" || view === "Samples") && tool !== "pan") {
      if (X < b.x || Y < b.y || X > b.x + b.ww || Y > b.y + b.hh) return;
      if (tool === "pin") {
        history();
        const i = o.pins.findIndex(([x, y]) => Math.hypot((u - x) * b.ww, (v - y) * b.hh) < 14);
        if (i >= 0) o.pins.splice(i, 1);
        else if (o.pins.length < 128) o.pins.push([u, v]);
        else {
          say("Up to 128 anchors. Click an existing anchor to remove it.", true);
          return;
        }
        update();
        sync();
        return;
      }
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
    if ((view === "Sky" || view === "Samples") && !["pan", "pin"].includes(tool)) ring(e.offsetX, e.offsetY);
    if (!drag || e.pointerId !== drag.id) return;
    const [u, v] = movePoint(e),
      [x, y, c, d] = drag.crop;
    if (drag.kind === "split") $("split").value = (e.offsetX * 100) / canvas.clientWidth;
    else if (drag.kind === "pan") {
      panX += e.offsetX - drag.x;
      panY += e.offsetY - drag.y;
    } else if (drag.kind === "brush") drag.stroke.points.push(u, v);
    else {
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
    if (drag.kind === "brush") {
      history();
      o.strokes.push(drag.stroke);
    }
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
      if (!last || (!e.ctrlKey && zoom === 1 && e.deltaY > 0)) return;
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
      o[id] = v;
      if (id === "horizon") o.ridge = false;
      update(true);
    };
    $(id).ondblclick = () => {
      $(id).value = E.defaults[id];
      $(id).oninput();
    };
  }
  for (const id of ["mode", "format"]) $(id).onchange = () => remember({ [id]: $(id).value });
  for (const id of ["adaptive", "skyOnly", "lock"])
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
      if (v === "Sky" || v === "Samples") {
        tab = "sky";
        tool = "pan";
      } else if (tab === "crop") tab = "remove";
      show(v);
    };
  for (const el of all("[data-tool]"))
    el.onclick = () => {
      tool = el.dataset.tool;
      show(["pin", "exclude"].includes(tool) ? "Samples" : "Sky");
    };
  for (const el of all("[data-preset]"))
    el.onclick = () => {
      remember(presets[el.dataset.preset]);
      if (view === "Original") show("Compare");
    };
  $("detect").onclick = () => {
    notice = "";
    remember({ ai: !o.ai });
    show("Sky");
  };
  $("clearBrush").onclick = () => remember({ strokes: [] });
  $("clearPins").onclick = () => remember({ pins: [] });
  $("inspectSamples").onclick = () => {
    tab = "sky";
    tool = "pin";
    show("Samples");
  };
  $("neutral").onclick = () =>
    remember(
      Object.fromEntries(
        "ev contrast black stretch sat temp tint".split(" ").map((id) => [id, E.defaults[id]]),
      ),
    );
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
        f = v > 1 ? v / Math.max(c, d) : v;
      history();
      resize(Math.round(c * f), Math.round(d * f));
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
    o = fresh(example, o.ai);
    tool = "pan";
    tab = "remove";
    zoom = 1;
    panX = panY = 0;
    $("split").value = 50;
    show("Compare");
  };
  $("undo").onclick = () => travel(past, future);
  $("redo").onclick = () => travel(future, past);
  $("download").onclick = () => save();
  if ($("cloud")) $("cloud").onclick = () => save("result", true);
  $("saveGlow").onclick = () => save("glow");
  $("saveMask").onclick = () => save("mask");
  $("csv").onclick = () => {
    const rows = last.samples.map(([x, y, v, p]) =>
      [Math.floor(x * w), Math.floor(y * h), v.toFixed(4), p ? "anchor" : "auto"].join(","),
    );
    download(
      new Blob(["source_x,source_y,fit_weight,origin\r\n" + rows.join("\r\n")], { type: "text/csv" }),
      "sky-samples.csv",
    );
  };
  $("split").oninput = draw;
  $("compare").onclick = () => {
    if (tab === "crop") tab = "remove";
    show("Compare");
  };
  $("fit").onclick = fit;
  $("actual").onclick = () => zoomAt(2);
  $("plus").onclick = () => zoomAt(zoom * 1.5);
  $("minus").onclick = () => zoomAt(zoom / 1.5);
  $("expand").onclick = () => {
    $("expand").textContent = box.classList.toggle("lg-expanded") ? "Exit" : "Expand";
    draw();
  };
  document.addEventListener("keydown", (e) => {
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
  new ResizeObserver(draw).observe(canvas);
  open();
})();
