(() => {
  "use strict";
  const root = document.querySelector(".pzs-map"),
    $ = (id) => root.querySelector("#" + id),
    on = (id, fn) => {
      if ($(id)) $(id).onclick = fn;
    };
  const api = window.PZSaliency;
  const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
  const screen = $("canvas"),
    viewport = $("viewport"),
    holder = $("holder"),
    sample = canvas(1, 1),
    layer = canvas(1, 1);
  const palettes = {
    thermal: ["#11183a", "#2138a8", "#225fce", "#a73594", "#ee4147", "#ff8d22", "#fff283"],
    viridis: ["#440154", "#414487", "#2a788e", "#22a884", "#7ad151", "#fde725"],
    inferno: ["#000004", "#410967", "#932667", "#dd513a", "#fca50a", "#fcffa4"],
    ocean: ["#061629", "#11568c", "#16b2ca", "#deffff"],
    mono: ["#000000", "#ffffff"],
  };
  const methods = {
    blend: "Combines global contrast, local differences and fine detail.",
    global: "Compares each smoothed color with the image average in CIELAB.",
    local: "Looks for differences from the surrounding image at three scales.",
    edge: "Shows concentrations of edges and texture.",
  };
  const clamp = (n, l, h) => Math.min(h, Math.max(l, n)),
    pct = (n) => (100 * n).toFixed(1) + "%";
  let original,
    filename = "",
    sourceToken = 0,
    revision = 0,
    worker,
    timer,
    map,
    stats,
    w,
    h,
    box = null,
    point,
    drag,
    view = "overlay",
    tool = "region",
    auto = false,
    locked = false;
  const say = (message, err = false) => {
    $("notice").textContent = message;
    $("notice").classList.toggle("error", err);
  };
  const fail = (e) => say(e.message || String(e), true);
  function addControls(parent, rows) {
    for (const [id, name, min, max, value, unit] of rows) {
      const el = document.createElement("label"),
        control = document.createElement("input"),
        readout = document.createElement("output");
      Object.assign(control, { id, type: "range", min, max, value, defaultValue: value });
      control.setAttribute("aria-label", name);
      el.append(name, readout, control);
      $(parent).append(el);
      control.update = () => {
        readout.value = control.value + unit;
      };
      control.update();
      control.oninput = () => {
        control.update();
        if (parent === "weights") schedule();
        else if (parent === "scale") suggest();
        else {
          if (id === "threshold" && view !== "mask") setView("mask");
          refresh();
        }
      };
    }
  }
  addControls("weights", [
    ["color", "Color influence", 0, 200, 100, "%"],
    ["detail", "Detail weight", 0, 200, 100, "%"],
    ["smooth", "Smoothing", 0, 12, 2, ""],
    ["center", "Center preference", 0, 100, 0, "%"],
  ]);
  addControls("display", [
    ["opacity", "Overlay opacity", 0, 100, 65, "%"],
    ["threshold", "Mask threshold", 1, 100, 65, "%"],
  ]);
  addControls("scale", [["zoomCrop", "Crop zoom", 100, 300, 100, "%"]]);
  function settings() {
    return {
      method: $("method").value,
      color: +$("color").value / 100,
      detail: +$("detail").value / 100,
      smooth: +$("smooth").value,
      center: +$("center").value / 100,
    };
  }
  function available() {
    for (const id of ["save", "download", "cloud", "json", "csv", "suggest", "cropSave", "unselect"]) {
      if ($(id)) $(id).disabled = locked || !map || (["cropSave", "unselect"].includes(id) && !box);
    }
    $("only").disabled = !box;
    if (!box) $("only").checked = false;
  }
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    revision++;
  }
  function schedule() {
    stop();
    map = null;
    available();
    $("detail").parentElement.hidden = $("method").value !== "blend";
    $("explain").textContent = methods[$("method").value];
    if (!original) return;
    const epoch = revision;
    say("Computing saliency locally…");
    timer = setTimeout(() => {
      try {
        const ratio = Math.min(1, +$("resolution").value / Math.max(original.width, original.height));
        const nw = Math.max(1, Math.round(original.width * ratio)),
          nh = Math.max(1, Math.round(original.height * ratio));
        if (box && w && h)
          box = rect(
            (box.x * nw) / w,
            (box.y * nh) / h,
            ((box.x + box.w) * nw) / w,
            ((box.y + box.h) * nh) / h,
            nw,
            nh,
          );
        w = nw;
        h = nh;
        point = null;
        sample.width = w;
        sample.height = h;
        const g = sample.getContext("2d", { willReadFrequently: true });
        g.imageSmoothingQuality = "high";
        g.drawImage(original, 0, 0, w, h);
        const pixels = g.getImageData(0, 0, w, h),
          options = settings();
        function done(result) {
          if (epoch !== revision) return;
          worker?.terminate();
          worker = null;
          map = result;
          layer.width = w;
          layer.height = h;
          if (auto) suggest();
          else refresh();
          fit();
          say(
            w +
              " × " +
              h +
              " analysis grid · " +
              (stats.peak ? "Drag a rectangle to measure a region." : "No distinct contrast detected."),
          );
        }
        function fallback() {
          if (epoch !== revision || map) return;
          worker?.terminate();
          worker = null;
          try {
            done(api.compute(pixels, options));
          } catch (e) {
            fail(e);
          }
        }
        // Serialize only the self-contained scoring function. Strict CSP can use the same synchronous fallback.
        try {
          const url = URL.createObjectURL(
            new Blob(
              [
                "const compute=",
                api.compute.toString(),
                ";onmessage=e=>{const map=compute(...e.data);postMessage(map,[map.buffer])}",
              ],
              { type: "text/javascript" },
            ),
          );
          try {
            worker = new Worker(url);
          } finally {
            URL.revokeObjectURL(url);
          }
          worker.onmessage = (e) => done(e.data);
          worker.onerror = (e) => {
            e.preventDefault();
            fallback();
          };
          worker.postMessage([pixels, options]);
        } catch {
          fallback();
        }
      } catch (e) {
        fail(e);
      }
    }, 90);
  }
  function rgb(colors) {
    const stops = colors.map((s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)));
    return Array.from({ length: 256 }, (_, i) => {
      const f = (i / 255) * (stops.length - 1),
        n = Math.min(stops.length - 2, Math.floor(f));
      return stops[n].map((v, j) => Math.round(v + (stops[n + 1][j] - v) * (f - n)));
    });
  }
  function paintLayer(mode) {
    const g = layer.getContext("2d"),
      out = g.createImageData(w, h),
      p = out.data;
    const stops = mode === "gray" || mode === "mask" ? palettes.mono : palettes[$("palette").value],
      lut = rgb(stops);
    const cut = +$("threshold").value / 100;
    for (let i = 0, j = 0; i < map.length; i++, j += 4) {
      const c = lut[mode === "mask" ? (map[i] >= cut ? 255 : 0) : Math.round(map[i] * 255)];
      p[j] = c[0];
      p[j + 1] = c[1];
      p[j + 2] = c[2];
      p[j + 3] = mode === "cut" ? (map[i] >= cut ? 255 : 0) : 255;
    }
    g.putImageData(out, 0, 0);
  }
  function compose(target, mode, area) {
    const g = target.getContext("2d"),
      sw = target.width,
      sh = target.height;
    const draw = (src) =>
      g.drawImage(
        src,
        area.x * src.width,
        area.y * src.height,
        area.w * src.width,
        area.h * src.height,
        0,
        0,
        sw,
        sh,
      );
    g.save();
    g.clearRect(0, 0, sw, sh);
    const mix = mode === "overlay" || mode === "split";
    if (mix || mode === "original" || mode === "cut") draw(original);
    if (mode !== "original") {
      paintLayer(mode);
      if (mode === "split") {
        const at = ((+$("divider").value / 100 - area.x) / area.w) * sw;
        g.beginPath();
        g.rect(at, 0, sw - at, sh);
        g.clip();
      }
      if (mix) g.globalAlpha = +$("opacity").value / 100;
      if (mode === "cut") g.globalCompositeOperation = "destination-in";
      g.imageSmoothingEnabled = mode !== "cut" && mode !== "mask";
      draw(layer);
    }
    g.restore();
  }
  function fit() {
    if (!original) return;
    const zoom = +$("zoom").value;
    const scale =
      Math.min(viewport.clientWidth / original.width, viewport.clientHeight / original.height) * zoom;
    const cw = Math.max(1, Math.floor(original.width * scale)),
      ch = Math.max(1, Math.floor(original.height * scale));
    holder.style.width = cw + "px";
    holder.style.height = ch + "px";
    const k = Math.min(devicePixelRatio || 1, 2, 2400 / Math.max(cw, ch));
    screen.width = Math.max(1, Math.round(cw * k));
    screen.height = Math.max(1, Math.round(ch * k));
    draw();
  }
  function guides() {
    $("box").hidden = !box;
    if (box)
      Object.assign($("box").style, {
        left: (box.x / w) * 100 + "%",
        top: (box.y / h) * 100 + "%",
        width: (box.w / w) * 100 + "%",
        height: (box.h / h) * 100 + "%",
      });
    $("grid").hidden = !$("thirds").checked;
    $("dot").hidden = !$("peak").checked || !map || stats?.pos < 0;
    if (!$("dot").hidden)
      Object.assign($("dot").style, {
        left: (((stats.pos % w) + 0.5) / w) * 100 + "%",
        top: ((Math.floor(stats.pos / w) + 0.5) / h) * 100 + "%",
      });
    $("splitLine").hidden = view !== "split";
    $("splitLine").style.left = $("divider").value + "%";
  }
  function draw() {
    if (!original || !map) return;
    compose(screen, view, { x: 0, y: 0, w: 1, h: 1 });
    guides();
    const stops = view === "gray" || view === "mask" ? palettes.mono : palettes[$("palette").value];
    $("legend").style.background = "linear-gradient(to right," + stops.join(",") + ")";
    $("legend").parentNode.hidden = view === "original";
  }
  function sourceRect(b) {
    if (!b) return { x: 0, y: 0, w: original.width, h: original.height };
    const x = Math.round((b.x * original.width) / w),
      y = Math.round((b.y * original.height) / h);
    return {
      x,
      y,
      w: Math.round(((b.x + b.w) * original.width) / w) - x,
      h: Math.round(((b.y + b.h) * original.height) / h) - y,
    };
  }
  function measure() {
    if (!map) return;
    stats = api.summarize(map, w, h, +$("threshold").value / 100, box || undefined);
    const r = sourceRect(box);
    $("measure").textContent = (box ? "Selected area" : "Full image") + " · " + r.w + " × " + r.h + " px";
    $("summary").textContent =
      "Mean score " +
      (stats.regionMean * 100).toFixed(1) +
      " / 100 · Peak " +
      (stats.regionPeak * 100).toFixed(1);
    $("share").textContent = box
      ? pct(stats.regionShare) + " of total score · " + pct((box.w * box.h) / (w * h)) + " of image"
      : pct(stats.coverage) + " of the grid meets the mask threshold.";
    const loc = (i) =>
      Math.min(original.width - 1, Math.floor((((i % w) + 0.5) * original.width) / w)) +
      ", " +
      Math.min(original.height - 1, Math.floor(((Math.floor(i / w) + 0.5) * original.height) / h));
    $("stats").replaceChildren();
    for (const [k, v] of [
      ["Mean score", (stats.mean * 100).toFixed(1)],
      ["Above threshold", pct(stats.coverage)],
      ["Peak (x, y)", stats.pos < 0 ? "—" : loc(stats.pos)],
      [
        "Weighted center",
        stats.centroid
          ? stats.centroid
              .map((n, i) => Math.floor(n * (i ? original.height / h : original.width / w)))
              .join(", ")
          : "—",
      ],
    ]) {
      const el = document.createElement("div"),
        b = document.createElement("b");
      b.textContent = v;
      el.append(k, b);
      $("stats").append(el);
    }
    const tiles = $("tiles");
    tiles.replaceChildren();
    stats.thirds.forEach((v) => {
      const el = document.createElement("span");
      el.textContent = pct(v);
      el.style.background = "rgba(0,109,89," + Math.min(0.53, v * 1.5) + ")";
      tiles.append(el);
    });
    const g = $("hist").getContext("2d"),
      max = Math.max(...stats.hist);
    g.clearRect(0, 0, 560, 154);
    const lut = rgb(palettes[$("palette").value]);
    stats.hist.forEach((n, i) => {
      g.fillStyle = "rgb(" + lut[Math.round((i / 19) * 255)] + ")";
      g.fillRect(i * 28, 154, 25, (-150 * n) / max);
    });
    available();
    dimensions();
    guides();
  }
  function refresh() {
    measure();
    draw();
    if (point) inspect(point);
  }
  function setView(next) {
    view = next;
    for (const b of root.querySelectorAll("[data-view]"))
      b.setAttribute("aria-pressed", view === b.dataset.view);
    $("compare").hidden = view !== "split";
    draw();
  }
  for (const b of root.querySelectorAll("[data-view]")) b.onclick = () => setView(b.dataset.view);
  for (const b of root.querySelectorAll("[data-tab]"))
    b.onclick = () => {
      for (const tab of root.querySelectorAll("[data-tab]")) {
        tab.setAttribute("aria-pressed", tab === b);
        $(tab.dataset.tab).hidden = tab !== b;
      }
    };
  function rect(x0, y0, x1, y1, W = w, H = h) {
    const x = clamp(Math.round(Math.min(x0, x1)), 0, W - 1),
      y = clamp(Math.round(Math.min(y0, y1)), 0, H - 1);
    return {
      x,
      y,
      w: clamp(Math.round(Math.max(x0, x1)) - x, 1, W - x),
      h: clamp(Math.round(Math.max(y0, y1)) - y, 1, H - y),
    };
  }
  function coords(e) {
    const r = screen.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - r.left) / r.width) * w, 0, w),
      y: clamp(((e.clientY - r.top) / r.height) * h, 0, h),
    };
  }
  function inspect(p) {
    if (!map) return;
    point = p;
    const x = clamp(Math.floor(p.x), 0, w - 1),
      y = clamp(Math.floor(p.y), 0, h - 1);
    $("probe").textContent =
      "x " +
      Math.floor(((x + 0.5) * original.width) / w) +
      " · y " +
      Math.floor(((y + 0.5) * original.height) / h) +
      " · Score " +
      (100 * map[x + y * w]).toFixed(1);
  }
  function mode(next) {
    tool = next;
    for (const id of ["region", "pan"]) $(id).setAttribute("aria-pressed", id === tool);
    screen.style.cursor = tool === "pan" ? "grab" : "crosshair";
  }
  on("region", () => mode("region"));
  on("pan", () => mode("pan"));
  screen.onpointerdown = (e) => {
    if (!map || e.button !== 0) return;
    screen.setPointerCapture(e.pointerId);
    const p = coords(e);
    drag = {
      ...p,
      id: e.pointerId,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
      clientX: e.clientX,
      clientY: e.clientY,
    };
    inspect(p);
  };
  screen.onpointermove = (e) => {
    if (!map) return;
    const p = coords(e);
    inspect(p);
    if (!drag || drag.id !== e.pointerId) return;
    if (tool === "pan") {
      viewport.scrollTo(drag.left + drag.clientX - e.clientX, drag.top + drag.clientY - e.clientY);
      return;
    }
    auto = false;
    box = rect(drag.x, drag.y, p.x, p.y);
    guides();
  };
  screen.onpointerup =
    screen.onpointercancel =
    screen.onlostpointercapture =
      (e) => {
        if (!drag || drag.id !== e.pointerId) return;
        drag = null;
        measure();
      };
  screen.onkeydown = (e) => {
    const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!dir || !map) return;
    e.preventDefault();
    const p = point || { x: w / 2, y: h / 2 };
    inspect({ x: clamp(p.x + dir[0], 0, w - 1), y: clamp(p.y + dir[1], 0, h - 1) });
  };
  function suggest() {
    if (!map) return;
    auto = true;
    box = api.crop(map, w, h, +$("ratio").value, +$("zoomCrop").value / 100);
    measure();
  }
  on("suggest", suggest);
  $("ratio").onchange = suggest;
  on("unselect", () => {
    box = null;
    auto = false;
    measure();
  });
  function outputSize(cropOnly = false) {
    const b = (cropOnly || $("only").checked) && box ? box : null;
    const r = sourceRect(b),
      size = cropOnly ? "full" : $("size").value;
    const scale = size === "1920" ? Math.min(1, 1920 / Math.max(r.w, r.h)) : 1;
    return {
      width: size === "grid" ? b?.w || w : Math.max(1, Math.round(r.w * scale)),
      height: size === "grid" ? b?.h || h : Math.max(1, Math.round(r.h * scale)),
      area: {
        x: r.x / original.width,
        y: r.y / original.height,
        w: r.w / original.width,
        h: r.h / original.height,
      },
    };
  }
  function dimensions() {
    if (!map) return;
    const { width, height } = outputSize();
    $("dims").textContent = width + " × " + height + " px · PNG";
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function save(cloud = false, cropOnly = false) {
    if (!map || locked) return;
    try {
      locked = true;
      available();
      say("Preparing PNG…");
      const { width, height, area } = outputSize(cropOnly),
        target = canvas(width, height);
      const mode = cropOnly ? "original" : $("output").value === "view" ? view : $("output").value;
      if (mode === "split" && area.w < 1) area.x = Math.min(area.x, 1 - area.w);
      compose(target, mode, area);
      const name = filename + "-" + mode + (area.w < 1 || area.h < 1 ? "-crop" : "") + ".png";
      const blob = await new Promise((resolve) => target.toBlob(resolve, "image/png"));
      target.width = 1;
      if (!blob) throw Error("Export failed. Try a smaller output size.");
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download the PNG instead.");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Saliency Map Generator" });
      } else download(blob, name);
      say((cloud ? "Cloud request complete" : "Download prepared") + " · " + width + " × " + height + " px");
    } catch (e) {
      fail(e);
    } finally {
      locked = false;
      available();
    }
  }
  on("save", () => save());
  on("download", () => save());
  on("cropSave", () => save(false, true));
  on("cloud", () => save(true));
  on("csv", () => {
    if (!map) return;
    const rows = [];
    for (let y = 0; y < h; y++)
      rows.push(Array.from(map.subarray(y * w, (y + 1) * w), (v) => v.toFixed(6)).join(","));
    download(new Blob([rows.join("\r\n")], { type: "text/csv" }), filename + "-scores.csv");
  });
  on("json", () => {
    if (!map) return;
    const data = {
      version: 1,
      sourcePixels: [original.width, original.height],
      grid: [w, h],
      settings: settings(),
      threshold: +$("threshold").value / 100,
      scoreRange: [0, 1],
      regionPixels: sourceRect(box),
      regionGrid: box,
      measurements: stats,
      coordinates:
        "Position is a row-major grid index. Centroid uses grid units from the top left. Thirds and 20 histogram bins are in reading order.",
    };
    download(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      filename + "-saliency.json",
    );
  });
  function reset() {
    for (const input of root.querySelectorAll("input[type=range]")) {
      input.value = input.defaultValue;
      input.update?.();
    }
    for (const select of root.querySelectorAll("select"))
      select.selectedIndex = select.id === "resolution" ? 1 : 0;
    for (const input of root.querySelectorAll("input[type=checkbox]")) input.checked = false;
    point = box = drag = null;
    auto = false;
    mode("region");
    setView("overlay");
    $("probe").textContent = "Point to inspect";
    root.querySelector('[data-tab="map"]').click();
    fit();
    schedule();
  }
  function clear() {
    ++sourceToken;
    stop();
    original?.close?.();
    original = map = box = stats = null;
    auto = false;
    for (const c of [sample, screen, layer]) c.width = 1;
    $("holder").hidden = true;
    $("empty").hidden = false;
    for (const id of ["name", "summary", "measure", "share", "stats", "tiles", "dims", "probe"])
      $(id).textContent = "";
    $("hist").getContext("2d").clearRect(0, 0, 560, 154);
    reset();
    say("Open an image, drop a file or paste from the clipboard.");
  }
  on("clear", clear);
  on("reset", reset);
  async function openImage(file, example) {
    const token = ++sourceToken;
    let image;
    try {
      if (file && (!/^image\/(jpeg|png|avif|webp)$/.test(file.type) || file.size > 64 * 1024 * 1024))
        throw Error("Choose a JPEG, PNG, WebP or AVIF up to 64 MB.");
      say("Opening image locally…");
      if (example) {
        image = new Image();
        image.crossOrigin = "anonymous";
        image.src = root.dataset.base + "assets/" + example + ".jpg";
        await image.decode();
      } else image = await createImageBitmap(file, { imageOrientation: "from-image" });
      if (token !== sourceToken) {
        image.close?.();
        return;
      }
      if (
        !image.width ||
        !image.height ||
        image.width * image.height > 32000000 ||
        Math.max(image.width, image.height) > 12288
      )
        throw Error("Use an image up to 32 MP and 12,288 pixels per side.");
      stop();
      original?.close?.();
      original = image;
      map = null;
      const title = example ? (example === "lake" ? "Moraine Lake" : "Earthrise") : file.name;
      filename =
        title
          .replace(/\.[^.]+$/, "")
          .replace(/[^\p{L}\p{N} _-]/gu, "")
          .slice(0, 90) || "image";
      $("name").textContent = title + " · " + image.width + " × " + image.height + " px";
      $("holder").hidden = false;
      $("empty").hidden = true;
      reset();
    } catch (e) {
      image?.close?.();
      if (token === sourceToken) {
        if (!original) clear();
        say(example ? "Example unavailable. Choose a local image." : e.message || "Unsupported image.", true);
      }
    }
  }
  on("open", () => $("file").click());
  on("empty", () => $("file").click());
  $("file").onchange = (e) => {
    if (e.target.files[0]) openImage(e.target.files[0]);
    e.target.value = "";
  };
  $("example").onchange = (e) => {
    if (e.target.value) openImage(null, e.target.value);
    e.target.selectedIndex = 0;
  };
  for (const type of ["dragover", "drop"])
    root.addEventListener(type, (e) => {
      e.preventDefault();
      viewport.classList.toggle("over", type === "dragover");
      if (type === "drop" && e.dataTransfer.files[0]) openImage(e.dataTransfer.files[0]);
    });
  root.ondragleave = () => viewport.classList.remove("over");
  document.addEventListener("paste", (e) => {
    if (e.target.closest("input,textarea,[contenteditable]")) return;
    const file = e.clipboardData?.files[0];
    if (file) {
      e.preventDefault();
      openImage(file);
    }
  });
  $("resolution").onchange = $("method").onchange = schedule;
  $("palette").onchange = refresh;
  $("opacity").oninput = () => {
    $("opacity").update();
    if (!["overlay", "split"].includes(view)) setView("overlay");
    else draw();
  };
  $("thirds").onchange = $("peak").onchange = guides;
  $("zoom").onchange = () => {
    fit();
    viewport.scrollTo(
      (viewport.scrollWidth - viewport.clientWidth) / 2,
      (viewport.scrollHeight - viewport.clientHeight) / 2,
    );
  };
  $("divider").oninput = draw;
  $("size").onchange = $("only").onchange = dimensions;
  new ResizeObserver(fit).observe(viewport);
  reset();
  openImage(null, "earthrise");
})();
