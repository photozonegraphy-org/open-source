"use strict";
(() => {
  const E = trailEngine(),
    root = document.getElementById("lm"),
    $ = (s) => document.getElementById("sc-" + s);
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
  const defaults = () => ({
    lines: [],
    guards: [],
    index: -1,
    mode: "blend",
    only: true,
    gap: 3,
    strength: 100,
    feather: 28,
    width: 8,
  });
  let s = defaults(),
    image = null,
    busy = false,
    worker = null,
    cancelScan = null,
    view = "split",
    tool = "line",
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
    pane = "find";
  const line = () => s.lines[s.index],
    enabled = () => s.lines.filter((l) => l.enabled);
  function demo() {
    const c = make(1800, 1125),
      p = c.getContext("2d");
    let seed = 193;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const sky = p.createLinearGradient(0, 0, 0, 1020);
    for (const [t, color] of [
      [0, "#071328"],
      [0.42, "#142c50"],
      [0.75, "#384a68"],
      [0.91, "#865f63"],
      [1, "#e99261"],
    ])
      sky.addColorStop(t, color);
    p.fillStyle = sky;
    p.fillRect(0, 0, c.width, c.height);
    p.globalCompositeOperation = "screen";
    for (let i = 0; i < 175; i++) {
      const y = rand() * 1000,
        x = 1480 - y * 0.91 + (rand() - 0.5) * 420,
        r = rand() * 170 + 50;
      const haze = p.createRadialGradient(x, y, 0, x, y, r);
      haze.addColorStop(0, i % 3 ? "#669fd713" : "#fed6ae1c");
      haze.addColorStop(1, "#9ca5f800");
      p.fillStyle = haze;
      p.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    for (let i = 0; i < 8800; i++) {
      const y = rand() * 1000,
        x = i < 5000 ? rand() * 1800 : 1480 - y * 0.91 + (rand() + rand() + rand() - 1.5) * 345;
      const r = 0.28 + Math.pow(rand(), 10) * 1.6;
      p.globalAlpha = 0.23 + rand() * 0.77;
      p.fillStyle = ["#8dbdfd", "#ffe3c2", "#ddddff", "#fff"][i % 4];
      if (r > 1.72) {
        p.shadowBlur = 9;
        p.shadowColor = "#acdaff";
      }
      p.beginPath();
      p.arc(x, y, r, 0, Math.PI * 2);
      p.fill();
      p.shadowBlur = 0;
    }
    p.globalAlpha = 1;
    p.globalCompositeOperation = "source-over";
    for (let j = 0; j < 3; j++) {
      p.fillStyle = ["#2d354c", "#182338", "#0a1220"][j];
      p.beginPath();
      p.moveTo(0, 1125);
      let noise = 0;
      for (let x = 0; x <= 1802; x += 2) {
        noise = 0.96 * noise + 8 * (rand() - 0.5);
        const h =
          875 +
          j * 74 +
          48 * Math.sin(x / 165 + j * 2) +
          27 * Math.cos(x / 57) +
          7 * Math.sin(x / 11) +
          noise;
        p.lineTo(x, h);
        if (j === 2 && rand() > 0.57) {
          p.lineTo(x + 2, h - rand() * 39);
          p.lineTo(x + 4, h);
        }
      }
      p.lineTo(1800, 1125);
      p.fill();
    }
    const pixels = p.getImageData(0, 0, c.width, c.height);
    for (let k = 0; k < pixels.data.length; k += 4) {
      const n = rand() * 8 - 4;
      for (let a = 0; a < 3; a++) pixels.data[k + a] += n;
    }
    p.putImageData(pixels, 0, 0);
    const lines = [
      { x1: 95, y1: 621, x2: 1670, y2: 134, width: 11 },
      { x1: 415, y1: 132, x2: 1320, y2: 703, width: 9 },
    ];
    lines.forEach((l, j) => {
      p.strokeStyle = j ? "#ffd3b5" : "#e5f5ff";
      p.shadowBlur = 3;
      p.shadowColor = p.strokeStyle;
      p.lineWidth = j ? 2 : 2.6;
      p.setLineDash(j ? [22, 11] : []);
      p.beginPath();
      p.moveTo(l.x1, l.y1);
      p.lineTo(l.x2, l.y2);
      p.stroke();
      l.enabled = true;
      l.kind = "Example";
    });
    return { c, lines };
  }
  function state() {
    for (const b of all("button,select,input")) b.disabled = !b.dataset.pane && (busy || !image);
    for (const id of ["file", "open", "demo"]) $(id).disabled = busy;
    $("cancel").hidden = !cancelScan;
    $("cancel").disabled = !cancelScan;
    $("undo").disabled = busy || !undo.length;
    $("redo").disabled = busy || !redo.length;
    for (const key of ["enabled", "shrink", "extend", "locate", "delete", "current", "same"])
      $(key).disabled = busy || !line();
    for (const key of ["accept", "hide", "reject"]) $(key).disabled = busy || !s.lines.length;
    $("unprotect").disabled = busy || !s.guards.length;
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
    queue(true);
  }
  function changeImage(img, name, lines = []) {
    geom = null;
    image?.close?.();
    image = img;
    s = defaults();
    s.lines = lines;
    s.index = lines.length ? 0 : -1;
    undo = [];
    redo = [];
    drag = null;
    cursor = null;
    view = lines.length ? "split" : "edit";
    tool = "line";
    split = 0.5;
    document.getElementById("lm-name").textContent = name;
    document.getElementById("lm-detail").textContent = img
      ? img.width + " × " + img.height + " px · " + ((img.width * img.height) / 1e6).toFixed(1) + " MP"
      : "JPEG, PNG, WebP or AVIF";
    tab("find");
    fit();
    sync();
  }
  function open(file) {
    job(async () => {
      if (!file) {
        const { c, lines } = demo();
        changeImage(c, "Example · Mountain sky", lines);
        tell(
          "Two simulated streaks are already marked. Drag the divider, or Reset and scan the example yourself.",
        );
        return;
      }
      if (
        !/^(image\/(jpeg|png|webp|avif))$/i.test(file.type) &&
        !/[.](jpe?g|jfif|png|webp|avif)$/i.test(file.name)
      )
        throw Error("Choose a JPEG, PNG, WebP or AVIF image.");
      if (file.size > 100e6) throw Error("Choose a file up to 100 MB.");
      tell("Decoding photo…");
      let img;
      try {
        img = await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(file);
      } catch {
        throw Error("Cannot decode this file. Try a JPEG or PNG.");
      }
      if (
        img.width * img.height > 32e6 ||
        Math.min(img.width, img.height) < 32 ||
        Math.max(img.width, img.height) > 16000
      ) {
        img.close();
        throw Error("Use an image up to 32 MP with sides between 32 and 16,000 px.");
      }
      changeImage(img, file.name);
      tell("Scan the sky or draw from one end of a bright streak to the other.");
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
  function describe(l, i) {
    return i + 1 + " · " + l.kind + " · " + Math.round(E.length(l)) + " px";
  }
  function choose(j) {
    s.index = j;
    last = "";
    view = "edit";
    tool = "line";
    sync();
  }
  function list() {
    $("list").replaceChildren();
    $("current").replaceChildren();
    s.lines.forEach((l, j) => {
      const row = document.createElement("div"),
        b = document.createElement("button"),
        box = document.createElement("input");
      box.type = "checkbox";
      box.checked = l.enabled;
      box.setAttribute("aria-label", "Enable repair " + (j + 1));
      box.onchange = () => {
        record();
        l.enabled = box.checked;
        choose(j);
      };
      b.textContent = describe(l, j);
      press(b, j === s.index);
      b.onclick = () => choose(j);
      row.append(box, b);
      $("list").append(row);
      $("current").add(new Option(describe(l, j), j));
    });
    $("current").value = s.index;
    set(
      "notes",
      s.lines.length
        ? enabled().length + " enabled out of " + s.lines.length + ". Select a line to edit its endpoints."
        : "No lines yet. Scan the photo or mark a line manually.",
    );
  }
  function summary() {
    const fmt = $("format").value;
    $("quality").parentElement.hidden = !["jpeg", "webp"].includes(fmt);
    set(
      "summary",
      fmt === "csv"
        ? "Includes marked lines, endpoints and widths in source pixels."
        : image
          ? image.width +
            " × " +
            image.height +
            " px · " +
            enabled().length +
            " repairs. " +
            (!enabled().length ? "No repairs are enabled." : "")
          : "",
    );
  }
  function controls() {
    const l = line();
    set("count", enabled().length + " / " + s.lines.length);
    set("length", l ? Math.round(E.length(l)) + " px" : "—");
    set("angle", l ? ((Math.atan2(l.y2 - l.y1, l.x2 - l.x1) * 180) / Math.PI).toFixed(1) + "°" : "—");
    set("strokes", s.guards.length);
    for (const key of ["mode", "gap", "strength", "feather", "width"])
      $(key).value = key === "width" ? (l?.width ?? s.width) : s[key];
    $("only").checked = s.only;
    for (const key of [
      "strength",
      "feather",
      "sensitivity",
      "sky",
      "min",
      "gap",
      "width",
      "brush",
      "quality",
    ])
      set(key + "Out", $(key).value + (["gap", "width", "brush"].includes(key) ? " px" : "%"));
    set("enabled", l?.enabled ? "Disable repair" : "Enable repair");
    set(
      "method",
      {
        blend: "Use clean samples on either side of the streak.",
        texture: "Blend the repair with fine texture sampled nearby.",
        subtract: "Keep local brightness peaks above the trail. Inspect gaps on dashed lines.",
      }[s.mode],
    );
    for (const key of ["tool", "view"])
      for (const b of all("[data-" + key + "]")) press(b, b.dataset[key] === (key === "view" ? view : tool));
    $("left").hidden = $("right").hidden = view !== "split";
    set(
      "hint",
      view === "split"
        ? "Drag to compare. Scroll to zoom around the pointer. Hold Shift and drag to pan."
        : view === "mask"
          ? "White marks changed pixels. The soft edges follow repair strength and feather."
          : view === "edit"
            ? {
                pan: "Drag to pan. Double-click to fit the image.",
                protect: "Paint over any stars or foreground detail to restore the original pixels.",
                line: "Drag to mark a streak. Drag an endpoint to adjust it or the center to move the line. Cyan is enabled, amber is off.",
              }[tool]
            : "Scroll to zoom. Drag to pan. Double-click to fit.",
    );
    cv.style.cursor =
      view === "split" ? "ew-resize" : view === "edit" && tool !== "pan" ? "crosshair" : "grab";
    summary();
  }
  function sync() {
    list();
    controls();
    state();
    queue(true);
  }
  function queue(dirty = false) {
    if (dirty) cache = null;
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        paint();
      });
  }
  function scaled(k, ox, oy) {
    return [
      s.lines.map((l) => E.coords(l, k, ox, oy)),
      s.guards.map((st) => ({
        width: st.width * k,
        points: st.points.map(([x, y]) => [x * k - ox, y * k - oy]),
      })),
      { ...s, gap: s.gap * k },
    ];
  }
  // Render the visible source region with a halo for repair samples. At 1:1 this uses the same pixels as export.
  function tile(mask) {
    const { k, x, y } = geom,
      d = Math.min(1, k),
      ratio = d / k;
    const pad = Math.ceil(Math.max(12, ...s.lines.map((l) => l.width * 2 + s.gap)) * d) + 8;
    const ox = Math.max(0, Math.floor(-x * ratio) - pad),
      oy = Math.max(0, Math.floor(-y * ratio) - pad);
    const w = Math.min(Math.ceil(image.width * d), Math.ceil((cv.width - x) * ratio) + pad) - ox;
    const h = Math.min(Math.ceil(image.height * d), Math.ceil((cv.height - y) * ratio) + pad) - oy;
    const c = make(w, h),
      p = c.getContext("2d", { willReadFrequently: true });
    p.drawImage(image, -ox, -oy, image.width * d, image.height * d);
    const pixels = p.getImageData(0, 0, w, h);
    const res = E.repair(pixels, ...scaled(d, ox, oy), mask);
    if (mask) {
      for (let j = 0; j < res.mask.length; j++) {
        const n = j * 4;
        pixels.data[n] = pixels.data[n + 1] = pixels.data[n + 2] = Math.round((255 * res.mask[j]) / 254);
        pixels.data[n + 3] = 255;
      }
    } else pixels.data.set(res.out);
    p.putImageData(pixels, 0, 0);
    return { c, left: x + ox / ratio, top: y + oy / ratio, ratio, mask };
  }
  function paint() {
    const d = Math.min(2, window.devicePixelRatio || 1),
      w = Math.round(cv.clientWidth * d),
      h = Math.round(cv.clientHeight * d);
    if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
      cache = null;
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
    if (!cache || cache.mask !== mask) cache = tile(mask);
    if (view === "split")
      split = E.clamp(split, Math.max(0.01, (12 * d - x) / iw), Math.min(0.99, (w - 12 * d - x) / iw));
    const edge = x + split * iw;
    g.save();
    g.beginPath();
    g.rect(x, y, iw, ih);
    g.clip();
    if (view === "original" || view === "split") g.drawImage(image, x, y, iw, ih);
    if (view !== "original") {
      g.save();
      if (view === "split") {
        g.beginPath();
        g.rect(edge, 0, iw, h);
        g.clip();
        g.clearRect(0, 0, w, h);
      }
      g.imageSmoothingEnabled = k <= 1;
      g.drawImage(cache.c, cache.left, cache.top, cache.c.width / cache.ratio, cache.c.height / cache.ratio);
      g.restore();
    }
    if (view === "edit") {
      const path = (l, active) => {
        const a = x + l.x1 * k,
          b = y + l.y1 * k,
          c = x + l.x2 * k,
          f = y + l.y2 * k;
        g.lineCap = "round";
        g.strokeStyle = l.enabled ? "#4cf7c6" : "#ffc65f";
        g.beginPath();
        g.moveTo(a, b);
        g.lineTo(c, f);
        g.globalAlpha = 0.2;
        g.lineWidth = Math.max(l.width * k, d * 3);
        g.stroke();
        g.globalAlpha = 1;
        g.lineWidth = 1.5 * d;
        g.setLineDash(active ? [] : [5 * d, 5 * d]);
        g.stroke();
        g.setLineDash([]);
        if (active)
          for (const [px, py] of [
            [a, b],
            [c, f],
          ]) {
            g.fillStyle = "#132e42";
            g.beginPath();
            g.arc(px, py, 6 * d, 0, Math.PI * 2);
            g.fill();
            g.lineWidth = 2 * d;
            g.stroke();
          }
      };
      s.lines.forEach((l, n) => path(l, n === s.index));
      if (drag?.draft) path(drag.draft, true);
      g.lineCap = g.lineJoin = "round";
      g.strokeStyle = "#ff599d88";
      for (const st of s.guards) {
        g.lineWidth = Math.max(1, st.width * k);
        g.beginPath();
        for (const [u, v] of st.points) g.lineTo(x + u * k, y + v * k);
        if (st.points.length === 1) g.lineTo(x + st.points[0][0] * k + 0.01, y + st.points[0][1] * k);
        g.stroke();
      }
      if (tool === "protect" && cursor) {
        g.strokeStyle = "white";
        g.lineWidth = d;
        g.beginPath();
        g.arc(cursor[0], cursor[1], (+$("brush").value * k) / 2, 0, Math.PI * 2);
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
    queue(true);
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
  function find(p) {
    const tol = (11 * geom.d) / geom.k;
    for (const [j, l] of s.lines.entries())
      for (const key of [1, 2])
        if (Math.hypot(p.x - l["x" + key], p.y - l["y" + key]) < tol) return { j, key };
    for (const [j, l] of s.lines.entries()) {
      const u = l.x2 - l.x1,
        v = l.y2 - l.y1,
        t = E.clamp(((p.x - l.x1) * u + (p.y - l.y1) * v) / (u * u + v * v || 1), 0, 1);
      if (Math.hypot(l.x1 + t * u - p.x, l.y1 + t * v - p.y) < Math.max(l.width * 0.5, tol * 0.6))
        return { j, key: 0 };
    }
  }
  function mode(t) {
    tool = t;
    view = "edit";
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
    if (!image || !geom || busy || drag || e.button > 1 || !e.isPrimary) return;
    const p = point(e);
    if (!p.inside && view === "edit" && tool !== "pan") return;
    cv.setPointerCapture(e.pointerId);
    cv.focus({ preventScroll: true });
    drag = { p };
    if (e.shiftKey || e.button === 1 || (view !== "split" && (view !== "edit" || tool === "pan")))
      drag.pan = [panX, panY];
    else if (view === "split") {
      drag.split = true;
      split = p.x / image.width;
    } else if (tool === "protect") {
      if (s.guards.length >= 150) {
        drag = null;
        tell("Up to 150 protection strokes. Undo or clear strokes to continue.");
        return;
      }
      record();
      const st = { points: [[p.x, p.y]], width: +$("brush").value };
      s.guards.push(st);
      drag.st = st;
      queue(true);
    } else {
      const found = e.altKey ? null : find(p);
      if (found) {
        s.index = found.j;
        drag.hit = found;
        drag.original = { ...line() };
        list();
        controls();
      } else {
        if (s.lines.length >= 60) {
          drag = null;
          tell("Remove a line before adding more. The limit is 60.");
          return;
        }
        drag.draft = {
          x1: p.x,
          y1: p.y,
          x2: p.x,
          y2: p.y,
          width: +$("width").value,
          enabled: true,
          kind: "Manual",
        };
      }
    }
    queue();
  };
  cv.onpointermove = (e) => {
    if (!geom || busy || !image) return;
    const p = point(e);
    cursor = [p.a, p.b];
    if (!drag) {
      if (tool === "protect") queue();
      return;
    }
    const start = drag.p;
    if (drag.pan) {
      panX = drag.pan[0] + p.a - start.a;
      panY = drag.pan[1] + p.b - start.b;
      queue(true);
      return;
    }
    if (drag.split) split = E.clamp(p.x / image.width, 0, 1);
    else if (drag.st) {
      const [a, b] = drag.st.points.at(-1);
      if (Math.hypot(p.x - a, p.y - b) >= Math.max(1, drag.st.width * 0.12) && drag.st.points.length < 3000)
        drag.st.points.push([p.x, p.y]);
      queue(true);
      return;
    } else if (drag.hit) {
      if (!drag.edited) {
        record();
        drag.edited = true;
      }
      const l = drag.original,
        n = drag.hit.key;
      if (n) {
        line()["x" + n] = p.x;
        line()["y" + n] = p.y;
      } else {
        const dx = E.clamp(p.x - start.x, -Math.min(l.x1, l.x2), image.width - 1 - Math.max(l.x1, l.x2));
        const dy = E.clamp(p.y - start.y, -Math.min(l.y1, l.y2), image.height - 1 - Math.max(l.y1, l.y2));
        Object.assign(line(), { x1: l.x1 + dx, x2: l.x2 + dx, y1: l.y1 + dy, y2: l.y2 + dy });
      }
      queue(true);
      return;
    } else if (drag.draft) Object.assign(drag.draft, { x2: p.x, y2: p.y });
    queue();
  };
  cv.onpointerleave = () => {
    cursor = null;
    queue();
  };
  cv.onlostpointercapture = () => {
    if (!drag) return;
    const l = drag.draft;
    if (l && E.length(l) >= 2) {
      record();
      s.index = s.lines.push(l) - 1;
      tab("repair");
      tell("Manual line added. Check Result without the overlay.");
    } else if (drag.hit && E.length(line()) < 2) Object.assign(line(), drag.original);
    drag = null;
    sync();
  };
  function scan() {
    job(async () => {
      tell("Scanning bright ridges…");
      const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
      const c = make(Math.round(image.width * scale), Math.round(image.height * scale)),
        p = c.getContext("2d");
      p.drawImage(image, 0, 0, c.width, c.height);
      const pixels = p.getImageData(0, 0, c.width, c.height);
      const opts = {
        sensitivity: +$("sensitivity").value,
        sky: +$("sky").value,
        min: +$("min").value,
        dashed: $("dashed").checked,
      };
      const candidates = await new Promise((resolve, reject) => {
        let url;
        try {
          url = URL.createObjectURL(
            new Blob(
              ["const E=(" + trailEngine.toString() + ")();onmessage=e=>postMessage(E.detect(...e.data))"],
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
            reject(Error("Scan cancelled."));
          };
          worker.onmessage = (e) => {
            close();
            resolve(e.data);
          };
          worker.onerror = (e) => {
            e.preventDefault();
            close();
            reject(Error("Scan unavailable. Mark a line manually."));
          };
          state();
          worker.postMessage([pixels, opts]);
        } catch {
          if (url) URL.revokeObjectURL(url);
          try {
            resolve(E.detect(pixels, opts));
          } catch (e) {
            reject(e);
          }
        }
      });
      const keep = s.lines.filter((l) => l.enabled || l.kind !== "Scan");
      const fresh = candidates
        .map((l) => {
          const item = E.coords(l, 1 / scale);
          item.width = Math.min(100, Math.round(item.width * 2) / 2);
          return { ...item, kind: "Scan", enabled: false };
        })
        .filter(
          (l) =>
            !keep.some((a) => {
              const near = (a, b) => Math.abs(a - b) < Math.max(8 / scale, E.length(l) * 0.04);
              return (
                near(a.x1 + a.x2, l.x1 + l.x2) &&
                near(a.y1 + a.y2, l.y1 + l.y2) &&
                near(E.length(l), E.length(a))
              );
            }),
        )
        .slice(0, 60 - keep.length);
      record();
      s.lines = keep.concat(fresh);
      s.index = fresh.length ? keep.length : keep.length - 1;
      view = "edit";
      tool = "line";
      fit();
      sync();
      tell(
        fresh.length
          ? fresh.length +
              " suggested streaks. Enable only unwanted lines. Amber lines are excluded from exports."
          : "No new streaks found. Adjust sensitivity or draw a line manually.",
      );
    });
  }
  function resizeLine(amount) {
    const l = line(),
      len = E.length(l),
      k = Math.max(amount, (2 - len) / 2) / len;
    const dx = (l.x2 - l.x1) * k,
      dy = (l.y2 - l.y1) * k;
    record();
    for (const n of [1, 2]) {
      l["x" + n] = E.clamp(l["x" + n] + dx * (n === 1 ? -1 : 1), 0, image.width - 1);
      l["y" + n] = E.clamp(l["y" + n] + dy * (n === 1 ? -1 : 1), 0, image.height - 1);
    }
    sync();
  }
  function remove(off = false) {
    record();
    s.lines = off ? enabled() : s.lines.filter((_, i) => i !== s.index);
    s.index = Math.min(s.index, s.lines.length - 1);
    sync();
  }
  function enable(flag) {
    record();
    for (const l of s.lines) l.enabled = flag;
    view = flag ? "result" : "edit";
    sync();
  }
  function save(cloud) {
    job(async () => {
      tell("Preparing full-resolution export…");
      await new Promise((r) => setTimeout(r, 30));
      const format = $("format").value,
        mask = format === "mask";
      let blob,
        name = mask ? "repair-mask.png" : "cleaned." + (format === "jpeg" ? "jpg" : format);
      if (format === "csv") {
        name = "trail-lines.csv";
        const csv = [
          "line,x1,y1,x2,y2,width_px,enabled,source,method,strength,feather,gap_px",
          ...s.lines.map((l, i) =>
            [
              i + 1,
              ...[l.x1, l.y1, l.x2, l.y2, l.width].map((v) => v.toFixed(2)),
              l.enabled,
              l.kind,
              s.mode,
              s.strength,
              s.feather,
              s.gap,
            ].join(","),
          ),
        ];
        blob = new Blob([csv.join("\r\n")], { type: "text/csv" });
      } else {
        const c = make(image.width, image.height),
          p = c.getContext("2d", { willReadFrequently: true });
        // Process strips with overlap so the sampling neighborhood is intact at each seam.
        const halo = Math.ceil(Math.max(0, ...s.lines.map((l) => 2 * l.width + s.gap))) + 8;
        const rows = Math.min(512, Math.max(64, Math.floor(3000000 / c.width) - halo * 2));
        const src = make(c.width, Math.min(c.height, rows + halo * 2)),
          q = src.getContext("2d", { willReadFrequently: true });
        for (let y = 0; y < c.height; y += rows) {
          const y0 = Math.max(0, y - halo),
            h = Math.min(rows, c.height - y),
            height = Math.min(c.height, y + h + halo) - y0;
          q.clearRect(0, 0, c.width, height);
          q.drawImage(image, 0, -y0);
          const pixels = q.getImageData(0, 0, c.width, height),
            res = E.repair(pixels, ...scaled(1, 0, y0), mask);
          if (mask) {
            for (let j = 0; j < res.mask.length; j++) {
              const n = j * 4;
              pixels.data[n] =
                pixels.data[n + 1] =
                pixels.data[n + 2] =
                  Math.round((255 * res.mask[j]) / 254);
              pixels.data[n + 3] = 255;
            }
          } else pixels.data.set(res.out);
          p.putImageData(pixels, 0, y0, 0, y - y0, c.width, h);
          tell("Rendering " + Math.round((100 * (y + h)) / c.height) + "%");
          await new Promise((r) => setTimeout(r, 0));
        }
        src.width = 1;
        const mime = "image/" + (mask ? "png" : format);
        blob = await new Promise((resolve) => c.toBlob(resolve, mime, +$("quality").value / 100));
        c.width = 1;
        if (!blob || blob.type !== mime) throw Error("Encoding failed. Choose PNG or a smaller photo.");
      }
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Star Trails Cleaner" });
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
  for (const b of all("[data-pane]")) b.onclick = () => tab(b.dataset.pane);
  for (const b of all("[data-tool]")) b.onclick = () => mode(b.dataset.tool);
  $("current").onchange = () => choose(+$("current").value);
  for (const id of [
    "gap",
    "strength",
    "feather",
    "width",
    "mode",
    "only",
    "quality",
    "brush",
    "sensitivity",
    "sky",
    "min",
    "format",
  ]) {
    $(id).oninput = () => {
      if (id in s) {
        record(id + s.index);
        const b = $(id);
        if (id === "width" && line()) line().width = +b.value;
        s[id] = id === "mode" ? b.value : id === "only" ? b.checked : +b.value;
        if (id === "width" && line() && !line().enabled)
          tell("Preview line width in Edit. Enable repair to include it.");
        queue(true);
        state();
      }
      controls();
    };
  }
  const actions = {
    open: () => $("file").click(),
    demo: () => open(),
    clear: () => {
      changeImage(null, "Open a night photo");
      tell("Drop a night photo or open the example.");
    },
    reset: () => {
      record();
      s = defaults();
      view = "edit";
      tool = "line";
      fit();
      sync();
      tell("All repairs cleared. Undo restores them.");
    },
    scan,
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
    enabled: () => {
      record();
      line().enabled = !line().enabled;
      sync();
    },
    delete: () => remove(),
    reject: () => remove(true),
    accept: () => enable(true),
    hide: () => enable(false),
    protect: () => mode("protect"),
    unprotect: () => {
      record();
      s.guards = [];
      sync();
    },
    extend: () => resizeLine(6),
    shrink: () => resizeLine(-6),
    same: () => {
      record();
      for (const l of s.lines) l.width = line().width;
      sync();
    },
    locate: () => {
      const l = line(),
        k = Math.max(geom.fitScale * 2, 1);
      zoom = k / geom.fitScale;
      panX = ((image.width - l.x1 - l.x2) * k) / 2;
      panY = ((image.height - l.y1 - l.y2) * k) / 2;
      view = "edit";
      sync();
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
    if (e.dataTransfer.files.length) open(e.dataTransfer.files[0]);
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("lm-big")) {
      actions.full();
      return;
    }
    if (busy || !image || !root.contains(e.target) || drag || e.target.matches("input,select")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? actions.redo() : actions.undo();
    }
    if (e.target === cv && e.key === "Delete" && line()) remove();
    if (e.target === cv && line() && ["ArrowUp", "ArrowLeft", "ArrowRight", "ArrowDown"].includes(e.key)) {
      e.preventDefault();
      record("nudge");
      const dim = ["ArrowUp", "ArrowDown"].includes(e.key) ? "y" : "x";
      const step = (e.shiftKey ? 10 : 1) * (["ArrowUp", "ArrowLeft"].includes(e.key) ? -1 : 1);
      const max = (dim === "x" ? image.width : image.height) - 1,
        l = line();
      if ([1, 2].every((n) => l[dim + n] + step >= 0 && l[dim + n] + step <= max))
        for (const n of [1, 2]) l[dim + n] += step;
      sync();
    }
  });
  new ResizeObserver(() => queue(true)).observe($("stage"));
  open();
})();
