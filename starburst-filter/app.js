"use strict";
(() => {
  const E = burstEngine(),
    root = document.getElementById("lm"),
    $ = (s) => document.getElementById("sb-" + s);
  const all = (q) => Array.from(root.querySelectorAll(q)),
    set = (id, t) => ($(id).textContent = t),
    press = (b, on) => b.setAttribute("aria-pressed", String(on)),
    tell = (t) => (document.getElementById("lm-status").textContent = t);
  const cv = $("screen"),
    g = cv.getContext("2d");
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };

  const defaults = E.defaults;
  let catalog = [],
    active = [],
    locked = [],
    manualId = 0;
  const presets = {
    cross: [4, 25, 134, 1.8, 35, 47, 100, 0, 91, 75],
    prism: [8, 18, 138, 2.1, 32, 34, 64, 94, 100, 70],
    night: [6, 17, 92, 1.6, 38, 56, 78, 22, 87, 68],
    soft: [6, 30, 42, 3.6, 95, 78, 100, 0, 62, 70],
    flare: [2, 0, 245, 2.8, 33, 38, 100, 11, 96, 50],
    snow: [12, 15, 112, 1.5, 32, 60, 60, 14, 96, 76],
  };
  const keys = [
    "rays",
    "angle",
    "length",
    "thickness",
    "glow",
    "fade",
    "secondary",
    "spectrum",
    "blend",
    "response",
  ];
  let s = defaults(),
    image = null,
    busy = false,
    worker = null,
    cancelScan = null,
    view = "split",
    tool = "pan",
    split = 0.5,
    zoom = 1,
    panX = 0,
    panY = 0;
  let undo = [],
    redo = [],
    last = "",
    lastTime = 0,
    drag = null,
    geom = null,
    cache = null,
    frame = 0,
    cursor = null,
    pane = "filter";
  function state() {
    for (const b of all("button,select,input")) b.disabled = !b.dataset.pane && (busy || !image);
    for (const id of ["file", "open", "demo", "skyDemo"]) $(id).disabled = busy;
    $("cancel").hidden = !cancelScan;
    $("cancel").disabled = !cancelScan;
    $("undo").disabled = busy || !undo.length;
    $("redo").disabled = busy || !redo.length;
    $("clearLocks").disabled = busy || !s.disabled.length;
    $("clearManual").disabled = busy || !s.manual.length;
    $("inspect").disabled = busy || !active.length;
    root.setAttribute("aria-busy", String(busy));
  }
  async function job(fn) {
    if (busy || drag) return;
    busy = true;
    drag = null;
    state();
    try {
      await fn();
    } catch (e) {
      tell(e.message || "Could not complete the operation. Try a smaller photo.");
    } finally {
      busy = false;
      cancelScan = null;
      state();
    }
  }
  function record(key = "") {
    const now = Date.now();
    if (!key || last !== key || now - lastTime > 450) {
      undo.push(structuredClone(s));
      if (undo.length > 35) undo.shift();
    }
    last = key;
    lastTime = now;
    redo = [];
  }
  function restore(a, b) {
    if (!a.length) return;
    b.push(s);
    s = a.pop();
    last = "";
    sync();
    tell("Edit restored.");
  }
  function fit() {
    zoom = 1;
    panX = panY = 0;
    queue();
  }

  function changeImage(img, name, stars = []) {
    image?.close?.();
    image = img;
    geom = null;
    cache = null;
    catalog = stars;
    manualId = 0;
    s = defaults();
    undo = [];
    redo = [];
    last = "";
    view = "split";
    split = 0.5;
    tool = "pan";
    cursor = null;
    document.getElementById("lm-name").textContent = name;
    document.getElementById("lm-detail").textContent = img
      ? img.width + " × " + img.height + " px · " + ((img.width * img.height) / 1e6).toFixed(1) + " MP"
      : "JPEG, PNG, WebP or AVIF";
    fit();
    tab("filter");
    sync();
  }
  async function detect(img) {
    const c = make(img.width, img.height),
      p = c.getContext("2d", { willReadFrequently: true });
    p.drawImage(img, 0, 0);
    const sample = p.getImageData(0, 0, c.width, c.height);
    c.width = 1;
    return new Promise((resolve, reject) => {
      let url;
      try {
        url = URL.createObjectURL(
          new Blob(
            [
              "const E=(" +
                burstEngine.toString() +
                ")();onmessage=e=>postMessage(E.detect(e.data,v=>postMessage(v)))",
            ],
            { type: "text/javascript" },
          ),
        );
        worker = new Worker(url);
        const close = () => {
          worker.terminate();
          worker = null;
          URL.revokeObjectURL(url);
        };
        cancelScan = () => {
          close();
          reject(Error("Detection cancelled."));
        };
        worker.onmessage = (e) => {
          if (typeof e.data === "number") {
            tell("Finding lights · " + Math.round(e.data * 100) + "%");
            return;
          }
          close();
          resolve(e.data);
        };
        worker.onerror = (e) => {
          e.preventDefault();
          close();
          reject(Error("Detection unavailable. Try a smaller image or allow worker scripts."));
        };
        state();
        worker.postMessage(sample, [sample.data.buffer]);
      } catch {
        if (url) URL.revokeObjectURL(url);
        worker?.terminate();
        worker = null;
        try {
          resolve(E.detect(sample));
        } catch (e) {
          reject(e);
        }
      }
    });
  }
  function open(file, sky = false) {
    job(async () => {
      tell("Reading image and finding lights…");
      await new Promise((r) => setTimeout(r, 25));
      let img;
      if (file) {
        if (
          !/^image\/(jpeg|png|avif|webp)$/i.test(file.type) &&
          !/[.](jpe?g|jfif|png|webp|avif)$/i.test(file.name)
        )
          throw Error("Use JPEG, PNG, WebP or AVIF.");
        if (file.size > 100e6) throw Error("Choose an image up to 100 MB.");
        try {
          img = await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(file);
        } catch {
          throw Error("Could not decode this image. Try JPEG or PNG.");
        }
        if (
          img.width * img.height > 32e6 ||
          Math.min(img.width, img.height) < 32 ||
          Math.max(img.width, img.height) > 16000
        ) {
          img.close();
          throw Error("Use an image up to 32 MP with sides from 32 to 16,000 pixels.");
        }
      } else img = burstExample(sky);
      let stars;
      try {
        stars = await detect(img);
      } catch (e) {
        img.close?.();
        throw e;
      }
      stars.forEach((p, i) => (p.id = i));
      changeImage(img, file?.name || "Example · " + (sky ? "Mountain sky" : "Harbor lights"), stars);
      tell(
        catalog.length === 20000
          ? "Detection reached the 20,000 candidate limit. Crop the sky for denser fields."
          : !active.length
            ? "No lights selected. Lower the peak cutoff or use Add light."
            : file
              ? "Detection complete. Check Lights to fine-tune the selection."
              : "Example · Drag the divider to compare. Select Lights to inspect the bright points.",
      );
    });
  }
  function tab(name) {
    pane = name;
    for (const b of all("[data-pane]")) {
      const on = b.dataset.pane === name;
      press(b, on);
      $(b.dataset.pane).hidden = !on;
    }
  }

  function controls() {
    for (const key of [
      ...keys,
      "limit",
      "threshold",
      "round",
      "sky",
      "min",
      "max",
      "sensitivity",
      "brush",
      "manualWidth",
      "quality",
    ]) {
      if (key in s) $(key).value = s[key];
      set(
        key + "Out",
        $(key).value +
          (["min", "max", "brush", "manualWidth"].includes(key)
            ? " px"
            : key === "angle"
              ? "°"
              : ["limit", "threshold", "rays", "length", "thickness"].includes(key)
                ? ""
                : "%"),
      );
    }
    $("colorMode").value = s.color;
    $("tint").value = s.tint;
    for (const el of all("[data-tint]")) press(el, s.color === "tint" && s.tint === el.dataset.tint);
    set("total", catalog.length.toLocaleString("en-US"));
    set("count", active.length.toLocaleString("en-US"));
    set("locked", locked.length);
    const widths = active.map((p) => p.width).sort((a, b) => a - b);
    set("median", widths.length ? widths[widths.length >> 1].toFixed(1) + " px" : "—");
    for (const el of all("[data-preset]"))
      press(
        el,
        presets[el.dataset.preset].every((v, j) => v === s[keys[j]]),
      );
    for (const key of ["tool", "view"])
      for (const b of all("[data-" + key + "]")) press(b, b.dataset[key] === (key === "view" ? view : tool));
    $("left").hidden = $("right").hidden = view !== "split";
    $("quality").parentElement.hidden = !["jpeg", "webp"].includes($("format").value);
    set(
      "summary",
      image
        ? image.width +
            " × " +
            image.height +
            " px · " +
            active.length +
            " selected. " +
            ($("format").value === "csv" ? "Coordinates are in pixels from the upper left." : "")
        : "",
    );
    set(
      "hint",
      view === "split"
        ? "Drag to compare. Scroll over the photo to zoom. Shift-drag to pan."
        : view === "mask"
          ? "Rays on black · use Screen blending to apply this layer."
          : view === "edit"
            ? tool === "add"
              ? "Click any point to add a light. Click a manual mark again to remove it."
              : "Cyan marks selected lights. Gold marks protected lights. Brush over the centers to change protection."
            : "Scroll to zoom. Drag to pan. Double-click to fit.",
    );
    cv.style.cursor =
      view === "split" ? "ew-resize" : view === "edit" && tool !== "pan" ? "crosshair" : "grab";
  }
  function sync() {
    const disabled = new Set(s.disabled);
    active = E.select(catalog, s, image?.height || 0);
    locked = catalog.concat(s.manual).filter((p) => disabled.has(p.id));
    controls();
    state();
    queue(true);
  }
  function queue(dirty = false) {
    if (dirty && cache) {
      cache.c.width = 1;
      cache = null;
    }
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        paint();
      });
  }

  // Use the same projection for preview and export. The full-size light layer
  // is generated on demand at 1:1 or for a download.
  function render(mask, full = false, alpha = false) {
    const scale = full ? 1 : Math.min(1, Math.max(1700 / Math.max(image.width, image.height), geom?.k || 0));
    const w = Math.max(1, Math.round(image.width * scale)),
      h = Math.max(1, Math.round(image.height * scale));
    const c = make(w, h),
      p = c.getContext("2d", { willReadFrequently: true }),
      layer = p.createImageData(w, h);
    E.draw(layer, active, s, scale);
    E.finish(layer.data, alpha || !mask);
    p.putImageData(layer, 0, 0);
    if (!mask) {
      p.globalCompositeOperation = "screen";
      p.drawImage(image, 0, 0, w, h);
    }
    return { c, mask, scale };
  }
  function paint() {
    const d = Math.min(2, window.devicePixelRatio || 1),
      w = Math.round(cv.clientWidth * d),
      h = Math.round(cv.clientHeight * d);
    if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    g.clearRect(0, 0, w, h);
    if (!image) {
      geom = null;
      set("scale", "—");
      return;
    }
    const fitScale = Math.min(w / image.width, h / image.height);
    const k = zoom * fitScale,
      iw = image.width * k,
      ih = image.height * k;
    const maxX = Math.max(0, (iw - w) / 2),
      maxY = Math.max(0, (ih - h) / 2);
    panX = E.clamp(panX, -maxX, maxX);
    panY = E.clamp(panY, -maxY, maxY);
    const x = Math.round((w - iw) / 2 + panX),
      y = Math.round((h - ih) / 2 + panY);
    geom = { x, y, k, d, fitScale };
    set("scale", Math.round(k * 100) + "%");
    const mask = view === "mask";
    if (
      view !== "original" &&
      view !== "edit" &&
      (!cache || cache.mask !== mask || cache.scale < Math.min(1, k) - 0.001)
    )
      cache = render(mask);
    if (view === "split")
      split = E.clamp(split, Math.max(0.001, (12 * d - x) / iw), Math.min(0.999, (w - 12 * d - x) / iw));
    const edge = x + split * iw;
    g.save();
    g.beginPath();
    g.rect(x, y, iw, ih);
    g.clip();
    if (view === "original" || view === "edit" || view === "split") g.drawImage(image, x, y, iw, ih);
    if (view !== "original" && view !== "edit") {
      g.save();
      if (view === "split") {
        g.beginPath();
        g.rect(edge, 0, iw, h);
        g.clip();
        g.clearRect(0, 0, w, h);
      }
      g.imageSmoothingEnabled = k <= 1;
      g.drawImage(cache.c, x, y, iw, ih);
      g.restore();
    }
    if (view === "edit") {
      // Scale marks in dense wide fields so the original sky remains visible.
      const spacing = Math.sqrt((iw * ih) / Math.max(1, active.length + locked.length)) / d;
      const radius = E.clamp(spacing * 0.17, 0.9, 2.7) * d;
      if (s.sky < 100) {
        const horizon = y + (ih * s.sky) / 100;
        g.fillStyle = "#08142177";
        g.fillRect(x, horizon, iw, ih);
        g.fillStyle = "#fff";
        g.fillRect(x, horizon, iw, d);
      }
      g.lineWidth = E.clamp(spacing * 0.11, 0.6, 1.1) * d;
      for (const [group, color] of [
        [active, "#45ffcf"],
        [locked, "#ffbf51"],
      ]) {
        g.globalAlpha = group === locked ? 1 : E.clamp(spacing / 16, 0.42, 0.9);
        g.strokeStyle = color;
        g.beginPath();
        for (const p of group) {
          const cx = x + (p.x + 0.5) * k,
            cy = y + (p.v + 0.5) * k,
            r = Math.max(group === locked ? 2.8 * d : radius, p.width * k * 0.86);
          if (cx + r < 0 || cy + r < 0 || cx - r > w || cy - r > h) continue;
          g.moveTo(cx + r, cy);
          g.arc(cx, cy, r, 0, Math.PI * 2);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      g.lineWidth = d;
      if (cursor && tool !== "pan") {
        g.strokeStyle = "white";
        g.beginPath();
        g.arc(
          cursor[0],
          cursor[1],
          Math.max(3 * d, (k * +$(tool === "add" ? "manualWidth" : "brush").value) / 2),
          0,
          Math.PI * 2,
        );
        g.stroke();
      }
    }
    if (view === "split") {
      g.fillStyle = "white";
      g.fillRect(edge - d, y, d * 2, ih);
      g.beginPath();
      g.arc(edge, h / 2, 15 * d, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#132439";
      g.font = "bold " + d * 17 + "px sans-serif";
      g.textAlign = "center";
      g.fillText("↔", edge, h / 2 + 6 * d);
    }
    g.restore();
  }
  function zoomAt(mult, cx = cv.width / 2, cy = cv.height / 2) {
    if (!geom || busy || !image) return;
    const next = E.clamp(zoom * mult, Math.min(1, 1 / geom.fitScale), Math.max(8, 8 / geom.fitScale));
    panX = cx - cv.width / 2 - ((cx - cv.width / 2 - panX) * next) / zoom;
    panY = cy - cv.height / 2 - ((cy - cv.height / 2 - panY) * next) / zoom;
    zoom = next;
    queue();
  }
  function point(e) {
    const rect = cv.getBoundingClientRect(),
      a = (e.clientX - rect.left) * geom.d,
      b = (e.clientY - rect.top) * geom.d;
    const x = (a - geom.x) / geom.k,
      y = (b - geom.y) / geom.k;
    return {
      a,
      b,
      x: E.clamp(x, 0, image.width - 1),
      y: E.clamp(y, 0, image.height - 1),
      inside: x >= 0 && y >= 0 && x < image.width && y < image.height,
    };
  }

  function manual(p) {
    const x = Math.floor(p.x),
      v = Math.floor(p.y),
      width = +$("manualWidth").value;
    const close = (q) => Math.hypot(q.x - x, q.v - v) < Math.max(q.width * 0.5, 3 / geom.k);
    const found = s.manual.find(close);
    if (found) {
      record();
      s.disabled = s.disabled.filter((id) => id !== found.id);
      s.manual = s.manual.filter((q) => q !== found);
      sync();
      return;
    }
    if (s.manual.length >= 80) {
      tell("The manual limit is 80 lights.");
      return;
    }
    const c = make(1, 1),
      painter = c.getContext("2d");
    painter.drawImage(image, -x, -v);
    const data = painter.getImageData(0, 0, 1, 1).data;
    const peak = Math.round(data[0] * 0.2126 + data[1] * 0.7152 + data[2] * 0.0722);
    record();
    s.manual.push({ id: --manualId, x, v, width, peak, rgb: Array.from(data.slice(0, 3)), manual: true });
    sync();
  }
  function brush(p) {
    const disabled = new Set(s.disabled),
      r = +$("brush").value / 2;
    const start = drag.last || p,
      u = p.x - start.x,
      v = p.y - start.y;
    let changed = false;
    for (const q of catalog.concat(s.manual)) {
      const t = E.clamp(((q.x - start.x) * u + (q.v - start.y) * v) / (u * u + v * v || 1), 0, 1);
      if ((q.x - start.x - u * t) ** 2 + (q.v - start.y - v * t) ** 2 > r * r) continue;
      const block = tool === "protect";
      if (disabled.has(q.id) === block) continue;
      changed = true;
      if (block) disabled.add(q.id);
      else disabled.delete(q.id);
    }
    drag.last = p;
    if (changed) {
      if (!drag.started) {
        record();
        drag.started = true;
      }
      s.disabled = [...disabled];
      sync();
    }
  }
  function mode(t) {
    tool = t;
    view = t === "pan" ? "result" : "edit";
    if (t !== "pan") tab("find");
    controls();
    queue();
  }
  cv.onwheel = (e) => {
    if (!geom || !image || busy || e.ctrlKey || drag) return;
    e.preventDefault();
    const p = point(e);
    zoomAt(e.deltaY > 0 ? 0.8 : 1.25, p.a, p.b);
  };
  cv.ondblclick = () => {
    if (image && !busy) fit();
  };

  cv.onpointerdown = (e) => {
    if (!geom || busy || !image || drag || e.button > 1 || !e.isPrimary) return;
    const p = point(e);
    if (!p.inside && view === "edit") return;
    cv.setPointerCapture(e.pointerId);
    cv.focus({ preventScroll: true });
    drag = {};
    if (e.shiftKey || e.button === 1 || (view !== "split" && (view !== "edit" || tool === "pan")))
      drag.pan = [panX - p.a, panY - p.b];
    else if (view === "split") {
      drag.split = true;
      split = p.x / image.width;
    } else if (tool === "add") manual(p);
    else {
      drag.brush = true;
      brush(p);
    }
    queue();
  };
  cv.onpointermove = (e) => {
    if (!image || busy || !geom) return;
    const p = point(e);
    cursor = [p.a, p.b];
    if (drag?.pan) {
      panX = drag.pan[0] + p.a;
      panY = drag.pan[1] + p.b;
    } else if (drag?.split) split = p.x / image.width;
    else if (drag?.brush && p.inside) brush(p);
    if (drag || view === "edit") queue();
  };
  cv.onlostpointercapture = () => {
    drag = null;
  };
  cv.onpointerleave = () => {
    cursor = null;
    queue();
  };
  function save(cloud) {
    job(async () => {
      tell("Preparing full-resolution export…");
      await new Promise((r) => setTimeout(r, 30));
      const format = $("format").value,
        mask = format === "mask" || format === "alpha";
      let blob,
        name = mask
          ? format === "alpha"
            ? "starburst-transparent.png"
            : "starburst-black.png"
          : "starburst." + (format === "jpeg" ? "jpg" : format);
      if (format === "csv") {
        name = "light-catalog.csv";
        const selection = new Set(active.map((p) => p.id)),
          protectedSet = new Set(locked.map((p) => p.id));
        const csv = [
          "id,x_px,y_px,width_px,peak_8bit,roundness_pct,source,selected,protected",
          ...catalog
            .concat(s.manual)
            .map((p) =>
              [
                p.id,
                p.x.toFixed(2),
                p.v.toFixed(2),
                p.width.toFixed(2),
                p.peak,
                p.round ?? "",
                p.manual ? "manual" : "auto",
                selection.has(p.id),
                protectedSet.has(p.id),
              ].join(","),
            ),
        ];
        blob = new Blob([csv.join("\r\n")], { type: "text/csv" });
      } else {
        const reuse = cache && cache.scale === 1 && cache.mask === mask && format !== "alpha";
        if (!reuse && cache) {
          cache.c.width = 1;
          cache = null;
        }
        const output = reuse ? cache : render(mask, true, format === "alpha");
        const mime = "image/" + (mask ? "png" : format);
        blob = await new Promise((resolve) => output.c.toBlob(resolve, mime, +$("quality").value / 100));
        if (!reuse) output.c.width = 1;
        queue();
        if (!blob || blob.type !== mime) throw Error("Encoding failed. Choose PNG or a smaller photo.");
      }
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Starburst Filter Studio" });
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
  for (const b of all("[data-view]"))
    b.onclick = () => {
      view = b.dataset.view;
      if (view === "split" && geom && image) {
        const screenCenter = (cv.width / 2 - geom.x) / (geom.k * image.width);
        if (Math.abs(split - screenCenter) * geom.k * image.width > cv.width * 0.45) split = screenCenter;
        split = E.clamp(split, 0.01, 0.99);
      }
      controls();
      queue();
    };
  for (const b of all("[data-pane]"))
    b.onclick = () => {
      tab(b.dataset.pane);
      if (pane === "find") view = "edit";
      else if (view === "edit" || view === "original") view = "result";
      controls();
      queue();
    };
  for (const b of all("[data-tool]")) b.onclick = () => mode(b.dataset.tool);

  for (const b of all("[data-preset]"))
    b.onclick = () => {
      record();
      keys.forEach((k, j) => (s[k] = presets[b.dataset.preset][j]));
      if (view !== "split") view = "result";
      sync();
    };
  for (const id of [
    ...keys,
    "limit",
    "threshold",
    "sensitivity",
    "sky",
    "min",
    "max",
    "round",
    "quality",
    "manualWidth",
    "brush",
    "format",
  ]) {
    $(id).oninput = () => {
      if (!(id in s)) {
        controls();
        queue();
        return;
      }
      record(id);
      s[id] = +$(id).value;
      if (id === "sky") view = "edit";
      else if (view === "original" || (view === "edit" && keys.includes(id))) view = "result";
      if (s.min > s.max) {
        if (id === "min") s.max = s.min;
        else s.min = s.max;
      }
      sync();
    };
  }
  function color(mode, tint = s.tint) {
    record("tint");
    s.color = mode;
    s.tint = tint;
    if (view === "edit" || view === "original") view = "result";
    sync();
  }
  $("colorMode").oninput = () => color($("colorMode").value);
  $("tint").oninput = () => color("tint", $("tint").value);
  for (const b of all("[data-tint]")) b.onclick = () => color("tint", b.dataset.tint);
  function savePreset() {
    const obj = { type: "pz.starburst.1", color: s.color, tint: s.tint };
    for (const k of keys) obj[k] = s[k];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }));
    a.download = "starburst.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  $("json").onchange = () => {
    const f = $("json").files[0];
    $("json").value = "";
    if (!f) return;
    job(async () => {
      const invalid = () => {
        throw Error("Choose a saved Starburst Filter file.");
      };
      if (f.size > 12000) invalid();
      const obj = JSON.parse(await f.text());
      if (
        obj?.type !== "pz.starburst.1" ||
        !["source", "tint", "white"].includes(obj.color) ||
        typeof obj.tint !== "string" ||
        !/^#[a-f0-9]{6}$/i.test(obj.tint)
      )
        invalid();
      const next = { ...s, color: obj.color, tint: obj.tint };
      for (const k of keys) {
        const v = obj[k],
          el = $(k);
        if (
          !Number.isFinite(v) ||
          v < +el.min ||
          v > +el.max ||
          Math.abs((v - el.min) / el.step - Math.round((v - el.min) / el.step)) > 1e-6
        )
          invalid();
        next[k] = v;
      }
      record();
      s = next;
      view = "result";
      sync();
      tell("Loaded filter settings.");
    });
  };
  const actions = {
    random: () => {
      record();
      s.angle = (s.angle + 37.5) % 180;
      view = "result";
      sync();
    },
    preset: savePreset,
    load: () => $("json").click(),
    open: () => $("file").click(),
    demo: () => open(),
    skyDemo: () => open(null, true),
    clear: () => {
      changeImage(null, "Open a night photo");
      tell("Drop a night photo or open the example.");
    },
    reset: () => {
      record();
      s = defaults();
      view = "split";
      split = 0.5;
      tool = "pan";
      fit();
      sync();
      tell("Default starburst filter restored.");
    },
    cancel: () => cancelScan?.(),
    fit,
    actual: () => {
      if (geom) zoomAt(1 / geom.k);
    },
    minus: () => zoomAt(0.8),
    plus: () => zoomAt(1.25),
    undo: () => restore(undo, redo),
    redo: () => restore(redo, undo),
    full: () => {
      press($("full"), root.classList.toggle("lm-big"));
      set("full", root.classList.contains("lm-big") ? "Exit" : "Expand");
    },
    clearLocks: () => {
      record();
      s.disabled = [];
      sync();
    },
    clearManual: () => {
      record();
      s.manual = [];
      s.disabled = s.disabled.filter((id) => id >= 0);
      sync();
    },
    inspect: () => {
      if (!geom || !active.length) return;
      const p = active.reduce((a, b) => (a.peak > b.peak ? a : b)),
        k = Math.max(geom.fitScale, 4);
      zoom = k / geom.fitScale;
      panX = (image.width / 2 - p.x) * k;
      panY = (image.height / 2 - p.v) * k;
      view = "split";
      split = (p.x + 0.5) / image.width;
      controls();
      queue();
    },
    export: () => {
      tab("save");
      $("download").scrollIntoView({ block: "nearest" });
    },
    download: () => save(false),
    cloud: () => save(true),
  };
  for (const [id, fn] of Object.entries(actions)) if ($(id)) $(id).onclick = fn;
  $("file").onchange = () => {
    const file = $("file").files[0];
    $("file").value = "";
    if (file) open(file);
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (e.dataTransfer.files.length === 1) open(e.dataTransfer.files[0]);
    else tell("Drop one photo at a time.");
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("lm-big")) {
      actions.full();
      return;
    }
    if (busy || !image || !root.contains(e.target) || drag || e.target.matches("input,select")) return;
    if (e.target === cv && geom) {
      const key = e.key;
      if (key === "+" || key === "=" || key === "-") {
        e.preventDefault();
        zoomAt(key === "-" ? 0.8 : 1.25);
      }
      if (key === "0") {
        e.preventDefault();
        fit();
      }
      const dir = { ArrowRight: [-1, 0], ArrowLeft: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] }[key];
      if (dir) {
        e.preventDefault();
        if (view === "split" && !e.shiftKey) split -= dir[0] * 0.03;
        else {
          panX += dir[0] * 40 * geom.d;
          panY += dir[1] * 40 * geom.d;
        }
        queue();
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? actions.redo() : actions.undo();
    }
  });
  new ResizeObserver(() => queue()).observe($("stage"));
  open();
})();
