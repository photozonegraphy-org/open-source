(() => {
  "use strict";
  const root = new URL("../../", document.currentScript.src).href,
    box = document.getElementById("focusStudio"),
    $ = (id) => box.querySelector("#" + id),
    all = (q) => box.querySelectorAll(q),
    canvas = $("viewport"),
    ctx = canvas.getContext("2d"),
    E = exposureEngine(focusEngine());
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
    clone = (v) => structuredClone(v);
  const sliders = {
    stability: ["Tone stability", 0, 100, 1, "%"],
    depth: ["Blend scales", 1, 5, 1, ""],
    priority: ["Exposure priority", 0, 100, 1, "%"],
    target: ["Target brightness", 24, 76, 1, "%"],
    detail: ["Local detail weight", 0, 100, 1, "%"],
    colorWeight: ["Color weight", 0, 100, 1, "%"],
    anchor: ["Reference bias", 0, 100, 1, "%"],
    deghost: ["Motion protection", 0, 100, 1, "%"],
    sensitivity: ["Motion sensitivity", 0, 100, 1, "%"],
    shadows: ["Shadows", -80, 80, 1, ""],
    highlights: ["Highlights", -80, 80, 1, ""],
    brush: ["Brush radius", 0.25, 20, 0.25, "%"],
    ev: ["Exposure", -2, 2, 0.05, " EV"],
    contrast: ["Contrast", -60, 80, 1, ""],
    sat: ["Saturation", 0, 200, 1, "%"],
    warmth: ["Warmth", -80, 80, 1, ""],
    sharp: ["Sharpen", 0, 150, 1, "%"],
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
  const recipe = (method, depth, priority, target, detail, colorWeight, anchor, deghost, sensitivity) => ({
    method,
    depth,
    stability: 65,
    priority,
    target,
    detail,
    colorWeight,
    anchor,
    deghost,
    sensitivity,
  });
  const presets = {
    balanced: recipe("pyramid", 4, 77, 49, 28, 15, 6, 0, 48),
    interior: recipe("pyramid", 5, 85, 55, 18, 12, 4, 0, 45),
    landscape: recipe("pyramid", 4, 74, 46, 48, 30, 10, 10, 42),
    night: recipe("pyramid", 4, 65, 39, 12, 10, 22, 0, 30),
    action: recipe("pyramid", 3, 65, 49, 28, 12, 18, 100, 70),
    subtle: recipe("pyramid", 5, 41, 48, 5, 0, 45, 0, 48),
  };
  function initial() {
    const settings = E.setup(thumbs.length, w, h);
    const ordered = thumbs.map((t, i) => i).sort((a, b) => thumbs[a].brightness - thumbs[b].brightness);
    settings.ref = ordered[Math.floor((ordered.length - 1) / 2)];

    return settings;
  }
  let example = false;
  let thumbs = [],
    source = 0;
  let o,
    worker,
    w,
    h,
    view = "Compare",
    tab = "stack",
    tool = "pan",
    ready = false,
    active = "",
    pending = false,
    rev = 0,
    job,
    settle,
    brief = false,
    last,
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
      ? "Open a stack"
      : busy
        ? "Processing…"
        : last
          ? "Live preview"
          : "Preview unavailable";
    $("cancel").hidden = !busy;
    for (const el of all(
      "aside button,aside select,aside input,#strip button,[data-view],#expand,#actual,#minus,#plus,#fit,#reset",
    ))
      el.disabled = !ready || locked;
    for (const el of all("#download,#cloud,#saveMap,#saveMotion,#saveClipping,#report,#common"))
      el.disabled = !ready || busy || !last || last.rev !== rev;
    $("undo").disabled = !past.length || locked;
    $("redo").disabled = !future.length || locked;
    $("open").disabled = $("example").disabled = $("clear").disabled = locked;
    $("clearBrush").disabled = !ready || !o?.strokes.length || locked;
    if (ready) {
      $("resetFrame").disabled = locked || source === o.ref;
      $("include").disabled = locked || source === o.ref;
      for (const el of all("[data-shift]")) el.disabled = locked || source === o.ref;
    }
  }
  function buildStrip() {
    $("strip").replaceChildren();
    $("source").replaceChildren();
    thumbs.forEach((t, i) => {
      const button = document.createElement("button");
      button.append(surface(t.data, t.w, t.h), document.createElement("span"));
      button.title = t.name;
      button.style.setProperty("--frame", E.color(i));
      button.onclick = () => select(i);
      $("strip").append(button);
      $("source").add(new Option(i + 1 + " · " + t.name, i));
    });
  }
  function select(index) {
    if (!ready || active === "export") return;
    source = index;
    sync();
    update();
  }
  function sync(skip) {
    if (!ready) return;
    for (const id of Object.keys(sliders)) {
      $(id).value = o[id];
      $(id + "Out").value = o[id] + sliders[id][4];
    }
    for (const id of ["method", "align", "format", "ratio"]) $(id).value = o[id];
    for (const id of ["lock"]) $(id).checked = o[id];
    $("quality").closest("label").hidden = o.format.startsWith("png");
    $("stability").closest("label").hidden = o.method !== "pyramid";
    $("depth").closest("label").hidden = o.method !== "pyramid";
    $("weights").hidden = o.method === "mean";
    for (const el of all("[data-preset]"))
      el.setAttribute(
        "aria-pressed",
        Object.entries(presets[el.dataset.preset]).every(([k, v]) => o[k] === v),
      );

    $("source").value = source;
    const f = o.frames[source];
    $("include").checked = f.enabled;
    $("reference").textContent = o.ref === source ? "Reference frame" : "Set as reference";
    $("reference").setAttribute("aria-pressed", o.ref === source);
    $("selected").textContent = "Frame " + (source + 1) + " · " + thumbs[source].name;
    for (const el of all("[data-shift]")) if (el.id !== skip) el.value = f[el.dataset.shift];
    [...$("strip").children].forEach((b, i) => {
      b.setAttribute("aria-pressed", i === source);
      b.lastChild.textContent =
        i +
        1 +
        (i === o.ref
          ? " · Ref"
          : o.frames[i].enabled
            ? " · " + Math.round(thumbs[i].brightness / 2.55) + "%"
            : " · Off");
      b.title = thumbs[i].name + " · Mean brightness " + Math.round(thumbs[i].brightness / 2.55) + "%";
      b.setAttribute(
        "aria-label",
        "Compare frame " + (i + 1) + " " + thumbs[i].name + (i === o.ref ? ", reference" : ""),
      );
      b.classList.toggle("excluded", !o.frames[i].enabled);
    });
    $("brushSource").textContent = "Paint from frame " + (source + 1) + " · " + thumbs[source].name;
    $("download").textContent = "Download " + (o.format === "png16" ? "PNG 16" : o.format.toUpperCase());
    $("exportNote").textContent =
      o.format === "jpg" ? "JPEG flattens transparency onto black." : "Output omits source metadata.";
    const vals = [...o.crop, ...o.output];
    ["left", "top", "cw", "ch", "ow", "oh"].forEach((id, i) => {
      if (id !== skip) $(id).value = vals[i];
    });
    $("outInfo").textContent =
      o.output.join(" × ") + " px · " + ((o.output[0] * o.output[1]) / 1e6).toFixed(2) + " MP · Up to 24 MP";
    for (const el of all("[data-tab]")) {
      const selected = el.dataset.tab === tab;
      $(el.dataset.tab).hidden = !selected;
      el.setAttribute("aria-pressed", selected);
    }
    for (const el of all("[data-view]")) el.setAttribute("aria-pressed", el.dataset.view === view);
    for (const el of all("[data-tool]")) el.setAttribute("aria-pressed", el.dataset.tool === tool);
    enabled();
  }
  function stop() {
    clearTimeout(settle);
    worker?.terminate();
    worker = last = drag = o = null;
    active = "";
    pending = brief = ready = false;
    past = [];
    future = [];
    thumbs = [];
    rev++;
    $("filename").textContent = "Drop an exposure bracket here";
    $("metrics").replaceChildren();
    $("strip").replaceChildren();
    $("source").replaceChildren();
    $("legend").replaceChildren();
    $("alignment").textContent = "";
    $("selected").textContent = "";
    $("brushSource").textContent = "";
    $("hist").getContext("2d").clearRect(0, 0, $("hist").width, $("hist").height);
    $("ring").hidden = true;
    enabled();
    draw();
  }
  function open(files) {
    if (files && (files.length < 2 || files.length > 12)) {
      say("Choose 2–12 photos in the same selection.", true);
      return;
    }
    stop();
    example = !files;
    active = "load";
    inspect = false;
    tab = "stack";
    tool = "pan";
    view = "Compare";
    zoom = 1;
    source = 0;
    panX = panY = 0;
    $("split").value = files ? 50 : 45;
    enabled();
    say(files ? "Opening photos…" : "Opening the St. Louis exposure bracket…");
    const url = URL.createObjectURL(
      new Blob(
        [
          focusEngine.toString(),
          "\n",
          exposureEngine.toString(),
          "\n",
          focusCodec.toString(),
          "\n(",
          exposureWorker.toString(),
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
        say("Processing stopped. Try a smaller stack. " + (e.message || ""), true);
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
        thumbs = m.thumbs;
        o = initial();
        ready = true;
        $("filename").textContent =
          thumbs.length +
          " frames · " +
          w +
          " × " +
          h +
          " · " +
          (example ? "St. Louis · Kevin McCoy" : thumbs[0].format);
        buildStrip();
        sync();
        update();
      } else if (m.error) {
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
            draft: job.quick,
            source: job.source,
            original: surface(m.original, m.width, m.height),
            data: surface(m.data, m.width, m.height),
          };
          figures();
          draw();
        }
        if (!pending && !brief) {
          const low = m.ts.flatMap((t, i) => (o.frames[i].enabled && t.quality < 0.6 ? [i + 1] : []));
          if (low.length)
            say("Check alignment of frame " + low.join(", ") + ". Refine it in Frames or exclude it.", true);
          else
            say(
              {
                Map: "Each color identifies the dominant frame. See the legend below.",
                Motion:
                  "White marks likely differences. Check moving edges and sets with large exposure gaps.",
                Clipping: "Red marks a clipped RGB channel. Blue marks near-black pixels.",
                Brush:
                  "Choose a frame below and paint it into the stack. Erase restores the automatic blend.",
                Crop: "Drag the corners or move the crop. The export uses these bounds.",
              }[view] ||
                (m.tile
                  ? "Native detail. Drag to pan. Choose Fit to see the entire stack."
                  : "Select a frame below to compare it with the stack. Scroll over the photo to zoom."),
            );
        }
        pump();
        enabled();
      }
    };
    current.postMessage({ action: "open", files });
  }
  function whole() {
    return ["Crop", "Brush"].includes(view);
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
    const [width, height] = o.crop.slice(2),
      cw = Math.max(1, Math.min(canvas.clientWidth, width)),
      ch = Math.max(1, Math.min(canvas.clientHeight, height));
    const x = clamp(Math.round((width - cw) / 2 - panX), 0, width - cw),
      y = clamp(Math.round((height - ch) / 2 - panY), 0, height - ch);
    return [x + o.crop[0], y + o.crop[1], cw, ch];
  }
  function pump() {
    if (active || !pending || !ready) return;
    pending = false;
    active = "preview";
    const layer =
      view === "Map" ? "map" : view === "Motion" ? "motion" : view === "Clipping" ? "clipping" : "result";
    job = { rev, view, source, key: geometry(), quick: brief };
    worker.postMessage({
      action: "preview",
      o,
      layer,
      source,
      quick: brief,
      tile: inspection(),
      whole: whole(),
      limit: brief ? 440 : Math.min(2200, Math.round(1380 * Math.max(zoom, 1))),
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
      { result: "exposure-fusion", map: "exposure-map", motion: "motion-mask", clipping: "clipping" }[layer] +
      "." +
      (layer !== "result" || o.format === "png16" ? "png" : o.format);
    if (!cloud) {
      download(blob, name);
      say(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
      return;
    }
    try {
      if (!window.PZCCloudSave) throw Error("Cloud is unavailable. Download a local copy.");
      await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/HDR Exposure Fusion" });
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
    const t = last.ts[source],
      percent = (n) => Math.round((100 * n) / Math.max(1, last.used)) + "%";
    $("alignment").textContent =
      "Sample offset " +
      t.x.toFixed(1) +
      ", " +
      t.y.toFixed(1) +
      " px · " +
      (Math.hypot(t.a, t.b) * 100).toFixed(2) +
      "% · " +
      ((Math.atan2(t.b, t.a) * 180) / Math.PI).toFixed(2) +
      "° · gain " +
      t.gain.toFixed(2);
    $("legend").replaceChildren();
    last.counts.forEach((n, i) => {
      if (!o.frames[i].enabled) return;
      const el = document.createElement("span");
      el.style.setProperty("--frame", E.color(i));
      el.textContent = "Frame " + (i + 1) + " · " + percent(n);
      $("legend").append(el);
    });
    $("metrics").replaceChildren();
    for (const [key, text] of [
      ["Active frames", o.frames.filter((f) => f.enabled).length],
      ["Selected coverage", percent(last.counts[source])],
      ["Motion estimate", percent(last.ambiguous)],
      ["Clipped RGB", percent(last.clipped)],
      ["Near black", percent(last.black)],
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
    const ratio = inspect ? o.crop[2] / o.crop[3] : last.width / last.height,
      ww = inspect ? o.crop[2] : Math.min(W, H * ratio) * zoom,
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
    $("badge").textContent = active ? "Preparing…" : "Open a stack or try the example";
    if (!last) return;
    const b = bounds(),
      { x, y, ww, hh } = b,
      line = (+$("split").value * W) / 100;
    const place = (c) =>
      last.tile
        ? ctx.drawImage(c, Math.round(x + last.tile[0] - o.crop[0]), Math.round(y + last.tile[1] - o.crop[1]))
        : ctx.drawImage(c, x, y, ww, hh);
    const label =
      split || view === "Source" ? "Frame " + (last.source + 1) : view === "Map" ? "Blend map" : view;
    $("badge").textContent =
      label +
      (inspect ? " · 100% source" : " · " + Math.round(zoom * 100) + "% of fit") +
      (last.draft ? " · Preview" : "");
    canvas.style.cursor = split
      ? "ew-resize"
      : view === "Crop" || (whole() && tool !== "pan")
        ? "crosshair"
        : "grab";
    place(split || view === "Source" ? last.original : last.data);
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
    if (view === "Brush" && drag?.kind === "brush") {
      const stroke = drag.stroke;
      ctx.save();
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.globalAlpha = 0.65;
      ctx.strokeStyle = stroke.id < 0 ? "white" : E.color(stroke.id);
      ctx.lineWidth = 2 * stroke.radius * Math.min(ww, hh);
      ctx.beginPath();
      for (let i = 0; i < stroke.points.length; i += 2)
        ctx.lineTo(x + stroke.points[i] * ww, y + stroke.points[i + 1] * hh);
      ctx.stroke();
      ctx.restore();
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
    tool = key === "retouch" ? "paint" : "pan";
    show(
      key === "retouch"
        ? "Brush"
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
    el.style.width = el.style.height = (2 * Math.min(b.ww, b.hh) * o.brush) / 100 + "px";
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.hidden = false;
    clearTimeout(ringTimer);
    ringTimer = setTimeout(() => (el.hidden = true), 900);
  }
  canvas.onpointerdown = (e) => {
    if (!last || (whole() && last.view !== view) || drag || active === "export" || e.button !== 0) return;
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
    } else if (
      view === "Compare" &&
      ((!inspect && zoom <= 1) || Math.abs(X - (b.W * $("split").value) / 100) < 22)
    )
      kind = "split";
    else if (view === "Brush" && tool !== "pan") {
      if (X < b.x || Y < b.y || X > b.x + b.ww || Y > b.y + b.hh) return;
      if (tool === "paint" && !o.frames[source].enabled) {
        say("Include this photo before painting from it.", true);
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
      stroke: { id: tool === "paint" ? source : -1, radius: o.brush / 100, points: [u, v, u + 0.00001, v] },
    };
    if (kind === "corner" || kind === "move") history();
    if (kind === "split" || kind === "brush") canvas.onpointermove(e);
  };
  canvas.onpointermove = (e) => {
    if (!last) return;
    if (view === "Brush" && tool !== "pan") ring(e.offsetX, e.offsetY);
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
      if (id === "brush") {
        o.brush = v;
        ring(canvas.clientWidth / 2, canvas.clientHeight / 2);
        return;
      }
      history(id);
      o[id] = v;
      for (const b of all("[data-preset]"))
        b.setAttribute(
          "aria-pressed",
          Object.entries(presets[b.dataset.preset]).every(([k, n]) => o[k] === n),
        );
      if (view === "Source") {
        view = "Compare";
        sync();
      }
      update(true);
    };
    $(id).ondblclick = () => {
      $(id).value = E.defaults[id];
      $(id).oninput();
    };
  }
  $("source").onchange = () => select(+$("source").value);
  $("include").onchange = () => {
    if (!o.frames[source].enabled || o.frames.filter((f) => f.enabled).length > 2) {
      history();
      o.frames[source].enabled = $("include").checked;
      sync();
      update();
    } else {
      sync();
      say("Keep at least two frames enabled.", true);
    }
  };
  $("reference").onclick = () => {
    if (source === o.ref) return;
    history();
    o.ref = source;
    o.frames[source] = { enabled: true, x: 0, y: 0, scale: 100, angle: 0, ev: 0 };
    sync();
    update();
  };
  $("resetFrame").onclick = () => {
    history();
    o.frames[source] = { enabled: o.frames[source].enabled, x: 0, y: 0, scale: 100, angle: 0, ev: 0 };
    sync();
    update();
  };
  for (const el of all("[data-shift]")) {
    el.oninput = () => {
      if (!el.value || !Number.isFinite(el.valueAsNumber)) return;
      history(el.id + source);
      o.frames[source][el.dataset.shift] = clamp(el.valueAsNumber, +el.min, +el.max);
      update(true);
    };
    el.onblur = () => sync();
  }
  for (const id of ["method", "format", "align"]) $(id).onchange = () => remember({ [id]: $(id).value });
  for (const id of ["lock"])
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
      if (tab === "crop") tab = "stack";
      show(el.dataset.view);
    };
  for (const el of all("[data-tool]"))
    el.onclick = () => {
      tool = el.dataset.tool;
      show("Brush");
    };
  for (const el of all("[data-preset]"))
    el.onclick = () => {
      remember(presets[el.dataset.preset]);
      if (view === "Source") show("Compare");
    };
  $("saveClipping").onclick = () => save("clipping");
  $("inspectMotion").onclick = () => show(view === "Motion" ? "Result" : "Motion");
  $("clearBrush").onclick = () => remember({ strokes: [] });
  $("neutral").onclick = () =>
    remember({ ev: 0, contrast: 0, sharp: 0, sat: 100, warmth: 0, shadows: 0, highlights: 0 });
  $("common").onclick = () => {
    try {
      const crop = E.common(w, h, last.ts, o.frames);
      remember({ crop, output: crop.slice(2), ratio: "free" });
      draw();
    } catch (e) {
      say(e.message, true);
    }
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
    if (e.target.files.length) open([...e.target.files]);
    e.target.value = "";
  };
  $("example").onclick = () => open();
  $("cancel").onclick = $("clear").onclick = () => {
    stop();
    say("Open a stack to begin.");
  };
  $("reset").onclick = () => {
    history();
    o = initial();
    source = 0;
    inspect = false;
    tool = "pan";
    tab = "stack";
    zoom = 1;
    panX = panY = 0;
    $("split").value = example ? 45 : 50;
    show("Compare");
  };
  $("undo").onclick = () => travel(past, future);
  $("redo").onclick = () => travel(future, past);
  $("download").onclick = () => save();
  if ($("cloud")) $("cloud").onclick = () => save("result", true);
  $("saveMap").onclick = () => save("map");
  $("saveMotion").onclick = () => save("motion");
  $("report").onclick = () => {
    const report = {
      width: w,
      height: h,
      settings: o,
      frames: thumbs.map((t, i) => ({
        name: t.name,
        format: t.format,
        meanBrightness: t.brightness,
        color: E.color(i),
        alignment: last.ts[i],
        dominantPreviewPixels: last.counts[i],
      })),
      previewPixels: last.used,
      motionPixels: last.ambiguous,
      clippedPixels: last.clipped,
      nearBlackPixels: last.black,
      example: example
        ? "St. Louis · Kevin McCoy · CC BY-SA 3.0 · https://creativecommons.org/licenses/by-sa/3.0/"
        : undefined,
    };
    download(
      new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
      "exposure-fusion.json",
    );
  };
  $("split").oninput = draw;
  $("compare").onclick = () => {
    if (tab === "crop") tab = "stack";
    show("Compare");
  };
  $("fit").onclick = fit;
  $("actual").onclick = () => {
    if (!last) return;
    if (whole()) {
      zoomAt((zoom * w) / bounds().ww);
      return;
    }
    const ratio = o.crop[2] / bounds().ww;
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
    if (e.dataTransfer.files.length && active !== "export") open([...e.dataTransfer.files]);
  };
  new ResizeObserver(() => {
    draw();
    if (inspect) update(true);
  }).observe(canvas);
  open();
})();
