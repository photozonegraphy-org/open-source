(() => {
  "use strict";
  const root = document.getElementById("lm"),
    $ = (k) => root.querySelector("#lm-" + k),
    many = (s) => root.querySelectorAll(s);
  const E = luminosityEngine(),
    codec = focusCodec(),
    { clamp } = E;
  const base = new URL("../", document.currentScript.src);
  const makeCanvas = (w = 1, h = 1) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const original = makeCanvas(),
    edited = makeCanvas(),
    gray = makeCanvas(),
    overlay = makeCanvas(),
    mini = makeCanvas(152, 94),
    cv = $("canvas"),
    ctx = cv.getContext("2d");
  const url = URL.createObjectURL(
    new Blob(
      [
        [luminosityEngine.toString(), focusCodec.toString(), maskWorker.toString(), "maskWorker()"].join(
          "\n",
        ),
      ],
      { type: "text/javascript" },
    ),
  );
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  let nextId = 0,
    pending = new Map(),
    fatal = false;
  function ask(op, data, transfer = []) {
    if (fatal) return Promise.reject(Error("The image worker stopped. Reload to continue."));
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      try {
        worker.postMessage({ op, id, ...data }, transfer);
      } catch (error) {
        pending.delete(id);
        reject(error);
      }
    });
  }
  worker.onmessage = ({ data: d }) => {
    const t = pending.get(d.id);
    if (!t) return;
    if (d.progress != null) {
      $("progress").value = (part + d.progress) / parts;
      return;
    }
    pending.delete(d.id);
    if (d.error) t.reject(Error(d.error));
    else t.resolve(d);
  };
  worker.onerror = () => {
    fatal = true;
    for (const t of pending.values())
      t.reject(Error("Image processing stopped. Reload or choose a smaller photo."));
    pending.clear();
  };
  let layers = [E.layer()],
    active = 0,
    back = [],
    forward = [],
    dirty = false,
    busy = false,
    rendering = false,
    revision = 0,
    painted = 0;
  let source = null,
    frame = null,
    last = null,
    fileName = "",
    view = "split",
    tool = "pan",
    tab = "mask",
    split = 0.54,
    zoom = 1,
    panX = 0,
    panY = 0,
    drag = null,
    point = null,
    animation = 0,
    part = 0,
    parts = 1,
    thumbChannel = "";
  const layer = () => layers[active];
  const set = (id, v) => ($(id).textContent = v);
  const pressed = (e, v) => e.setAttribute("aria-pressed", String(!!v));
  const tell = (v, error = false) => {
    set("status", v);
    $("status").classList.toggle("lm-bad", error);
  };
  const safe =
    (fn) =>
    async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        tell(e.message || "Could not process that file.", true);
      }
    };
  const action = (key, fn) => ($(key).onclick = safe(fn));
  function lock(value) {
    busy = value;
    root.setAttribute("aria-busy", String(value));
    for (const el of many(".lm-layout button,.lm-layout input,.lm-layout select,.lm-bar button"))
      el.disabled = value || !source;
    $("open").disabled = $("example").disabled = value;
    controls();
  }
  function controls() {
    $("undo").disabled = busy || !back.length;
    $("redo").disabled = busy || !forward.length;
    $("new").disabled = $("duplicate").disabled = busy || layers.length >= 6;
    $("remove").disabled = busy || layers.length === 1;
    $("up").disabled = busy || !active;
    $("down").disabled = busy || active === layers.length - 1;
    $("position").disabled = $("flip").disabled = busy || layer().gradient === "none";
  }
  const snapshot = () => ({ layers: layers.slice(), active });
  // Layers are replaced on edit. Committed paths are immutable and shared by undo states.
  function record() {
    back.push(snapshot());
    if (back.length > 50) back.shift();
    forward = [];
    dirty = true;
    layers[active] = { ...layer() };
    controls();
  }
  function step(from, to) {
    if (!from.length || busy || drag) return;
    to.push(snapshot());
    ({ layers, active } = from.pop());
    drag = null;
    setTool("pan");
    sync();
    refresh();
  }
  function assignCanvas(c, bytes, w, h) {
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    c.getContext("2d").putImageData(new ImageData(bytes, w, h), 0, 0);
  }
  function tint() {
    if (!last) return;
    const n = parseInt($("overlayColor").value.slice(1), 16);
    const a = new Uint8ClampedArray(last.mask.length * 4);
    for (let i = 0; i < last.mask.length; i++) {
      const j = i * 4;
      a[j] = n >> 16;
      a[j + 1] = (n >> 8) & 255;
      a[j + 2] = n & 255;
      a[j + 3] = last.mask[i];
    }
    assignCanvas(overlay, a, last.w, last.h);
  }
  let settleTimer,
    draft = false;
  function refresh(interactive = false) {
    if (!source) return;
    clearTimeout(settleTimer);
    draft = interactive;
    if (interactive) settleTimer = setTimeout(() => refresh(), 180);
    revision++;
    if (!rendering) requestAnimationFrame(render);
  }
  async function render() {
    if (rendering || !source || painted === revision) return;
    rendering = true;
    const id = revision,
      current = source;
    const timer = setTimeout(() => ($("wait").hidden = false), 230);
    try {
      const v = await ask("preview", { layers, active, draft });
      if (source !== current) return;
      last = v;
      const a = new Uint8ClampedArray(v.mask.length * 4);
      for (let i = 0; i < v.mask.length; i++) {
        const j = i * 4;
        a[j] = a[j + 1] = a[j + 2] = v.mask[i];
        a[j + 3] = 255;
      }
      assignCanvas(gray, a, v.w, v.h);
      assignCanvas(edited, v.image, v.w, v.h);
      if (view === "overlay") tint();
      set("coverage", (100 * v.coverage).toFixed(1) + "%");
      set("clip", (100 * v.clipped).toFixed(1) + "%");
      histogram();
      schedule();
    } catch (e) {
      tell(e.message, true);
    } finally {
      clearTimeout(timer);
      $("wait").hidden = true;
      rendering = false;
      painted = id;
      if (revision !== id) requestAnimationFrame(render);
    }
  }
  function histogram() {
    if (!last) return;
    const c = $("hist").getContext("2d"),
      h = last.hist,
      max = Math.max(1, ...h),
      l = layer();
    c.clearRect(0, 0, 512, 100);
    for (let i = 0; i < 256; i++) {
      const a = Math.sqrt(h[i] / max);
      c.fillStyle = "rgb(" + [51 + i * 0.62, 71 + i * 0.58, 96 + i * 0.53].join(",") + ")";
      c.fillRect(2 * i, 100 - 94 * a, 2, 94 * a);
    }
    c.strokeStyle = "#007d65";
    c.lineWidth = 3;
    c.beginPath();
    for (let i = 0; i < 256; i++) {
      const a = E.response(l, i / 255);
      c.lineTo(i * 2, 97 - (94 * (l.invert ? 1 - a : a) * l.density) / 100);
    }
    c.stroke();
    set(
      "histTitle",
      "Source · " + $("channel").selectedOptions[0].textContent.split(" · ")[0] + " / tonal curve",
    );
  }
  function thumbnails() {
    if (!frame || thumbChannel === layer().channel) return;
    thumbChannel = layer().channel;
    const c = mini.getContext("2d", { willReadFrequently: true });
    c.drawImage(original, 0, 0, 152, 94);
    const { data } = c.getImageData(0, 0, 152, 94);
    const values = Array.from({ length: 152 * 94 }, (_, k) =>
      E.channel(thumbChannel, data[4 * k] / 255, data[4 * k + 1] / 255, data[4 * k + 2] / 255),
    );
    for (const b of many("[data-tone]")) {
      const l = { tone: b.dataset.tone, power: +b.dataset.power, gamma: 1 },
        a = new Uint8ClampedArray(data.length);
      for (let k = 0; k < values.length; k++) {
        const j = k * 4;
        a[j] = a[j + 1] = a[j + 2] = Math.round(E.response(l, values[k]) * data[j + 3]);
        a[j + 3] = 255;
      }
      assignCanvas(b.querySelector("canvas"), a, 152, 94);
    }
  }
  function showRange(input) {
    const v = +input.value;
    set(input.id.slice(3) + "Out", v + (input.dataset.unit || ""));
    input.style.setProperty("--pct", ((v - input.min) / (input.max - input.min)) * 100 + "%");
  }
  function sync() {
    const l = layer();
    for (const k of Object.keys(E.limits)) {
      if (k === "power") continue;
      $(k).value = l[k];
      showRange($(k));
    }
    for (const k of ["channel", "colorMode", "color", "gradient"]) $(k).value = l[k];
    $("invert").checked = l.invert;
    pressed($("flip"), l.reverse);
    $("bounds").hidden = l.tone !== "range";
    for (const b of many("[data-tone]"))
      pressed(b, l.tone === b.dataset.tone && l.power === +b.dataset.power);
    for (const t of ["range", "all"]) pressed($(t), t === l.tone);
    $("title").value = l.name;
    set("strokes", l.strokes.length + " brush strokes on this layer.");
    $("current").replaceChildren(
      ...layers.map((v, i) => new Option(i + 1 + " / " + v.name + (v.enabled ? "" : " · off"), i)),
    );
    $("current").value = active;
    $("list").replaceChildren();
    layers.forEach((v, i) => {
      const row = document.createElement("div"),
        b = document.createElement("button"),
        ck = document.createElement("input");
      ck.type = "checkbox";
      ck.checked = v.enabled;
      ck.setAttribute("aria-label", "Enable " + v.name);
      ck.onchange = () => {
        record();
        layers[i] = { ...layers[i], enabled: ck.checked };
        sync();
        refresh();
      };
      b.textContent = i + 1 + "  " + v.name;
      pressed(b, i === active);
      b.onclick = () => selectLayer(i);
      row.append(ck, b);
      $("list").append(row);
    });
    thumbnails();
    controls();
  }
  function setGroup(k, value) {
    for (const b of many("[data-" + k + "]")) pressed(b, b.dataset[k] === value);
  }
  function setView(value) {
    if (value === "original" && ["add", "erase", "gradient"].includes(tool)) setTool("pan");
    view = value;
    setGroup("view", value);
    $("splitWrap").hidden = value !== "split";
    $("overlayWrap").hidden = value !== "overlay";
    if (view === "overlay") tint();
    schedule();
  }
  function setTab(value) {
    tab = value;
    setGroup("tab", value);
    for (const el of many("[data-panel]")) el.hidden = el.dataset.panel !== value;
    if (tool === "gradient") setTool("pan");
    if (value === "edit") {
      setView("edit");
      $("pair").value = "edit";
    }
    if (value === "mask" && view === "original") setView("mask");
    if (value === "layers") setView("edit");
    schedule();
  }
  function setTool(value) {
    tool = value;
    setGroup("tool", value);
    pressed($("position"), value === "gradient");
    $("brush").hidden = !["add", "erase"].includes(value);
    if (!source) return;
    if (value === "pan") tell("Scroll to zoom. Drag to pan or move the split.");
    else if (value === "sample" || value === "color") {
      setView("original");
      tell(value === "color" ? "Click the color to isolate." : "Click the photo to select a tonal range.");
    } else {
      if (view !== "mask") setView("overlay");
      tell(
        value === "gradient"
          ? "Draw from full strength to zero."
          : "Drag over the photo. Use [ and ] for brush size.",
      );
    }
    schedule();
  }
  function selectLayer(i) {
    drag = null;
    active = i;
    setTool("pan");
    sync();
    refresh();
  }
  function edit(change) {
    if (busy || !source || drag) return;
    record();
    change(layer());
    sync();
    refresh();
  }
  function chooseTone(tone, power = 1) {
    if (view === "original" || view === "edit" || (view === "split" && $("pair").value === "edit"))
      setView("mask");
    edit((l) => {
      l.tone = tone;
      l.power = power;
    });
  }

  function schedule() {
    if (!animation)
      animation = requestAnimationFrame(() => {
        animation = 0;
        draw();
      });
  }
  function mapping() {
    const w = cv.clientWidth,
      h = cv.clientHeight,
      s = Math.min((w - 22) / source.w, (h - 22) / source.h) * zoom;
    const a = s * source.w,
      b = s * source.h;
    const bx = Math.max(0, (a - w) / 2),
      by = Math.max(0, (b - h) / 2);
    panX = clamp(panX, -bx, bx);
    panY = clamp(panY, -by, by);
    return { x: (w - a) / 2 + panX, y: (h - b) / 2 + panY, a, b, s, w, h };
  }
  function draw() {
    if (!source || !cv.clientHeight || !cv.clientWidth) return;
    const { x, y, a, b, w, h, s } = mapping(),
      d = Math.min(2, devicePixelRatio);
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    const picture = (c) => ctx.drawImage(c, x, y, a, b);
    const compare = $("pair").value === "mask";
    const label = (t, u, v) => {
      ctx.font = "600 12px ManropeLM, sans-serif";
      ctx.fillStyle = "#102131de";
      ctx.beginPath();
      ctx.roundRect(u, v, ctx.measureText(t).width + 20, 26, 5);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(t, u + 10, v + 17);
    };
    const handle = (u, v, r) => {
      ctx.beginPath();
      ctx.arc(u, v, r, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.strokeStyle = "#1b3447";
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    if (view === "split" && last) {
      const seam = split * w;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, seam, h);
      ctx.clip();
      picture(original);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(seam, 0, w - seam, h);
      ctx.clip();
      picture(compare ? gray : edited);
      ctx.restore();
      ctx.fillStyle = "#fff";
      ctx.fillRect(seam - 1, 0, 2, h);
      handle(seam, h / 2, 16);
      ctx.beginPath();
      for (const dir of [-1, 1]) {
        ctx.moveTo(seam + dir * 4, h / 2 - 4);
        ctx.lineTo(seam + dir * 8, h / 2);
        ctx.lineTo(seam + dir * 4, h / 2 + 4);
      }
      ctx.lineWidth = 1.8;
      ctx.stroke();
      if (split * w > 95) label(compare ? "Original" : "Before", 14, 14);
      if ((1 - split) * w > 95) label(compare ? "Mask" : "After", w - 67, 14);
    } else {
      picture(!last ? original : view === "mask" ? gray : view === "edit" ? edited : original);
      if (view === "overlay" && last) {
        ctx.globalAlpha = +$("opacity").value / 100;
        picture(overlay);
        ctx.globalAlpha = 1;
      }
    }
    if (tool === "gradient" && layer().gradient !== "none") {
      const [u, v, r, t] = layer().points;
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.shadowBlur = 3;
      ctx.shadowColor = "#000";
      ctx.beginPath();
      ctx.moveTo(x + a * u, y + b * v);
      ctx.lineTo(x + a * r, y + b * t);
      ctx.stroke();
      if (layer().gradient === "radial") {
        ctx.beginPath();
        ctx.arc(x + a * u, y + b * v, Math.hypot(a * (r - u), b * (t - v)), 0, 2 * Math.PI);
        ctx.stroke();
      }
      handle(x + a * u, y + b * v, 6);
      handle(x + a * r, y + b * t, 5);
      ctx.restore();
    }
    if (point && ["add", "erase"].includes(tool)) {
      const R = s * +$("radius").value;
      ctx.beginPath();
      ctx.arc(...point, R, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#111a";
      ctx.stroke();
      ctx.strokeStyle = "white";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(...point, (R * +$("hardness").value) / 100, 0, Math.PI * 2);
      ctx.stroke();
    }
    set("fit", zoom === 1 ? "Fit" : Math.round(100 * zoom) + "%");
    cv.style.cursor =
      tool !== "pan"
        ? "crosshair"
        : view === "split" && point && Math.abs(point[0] - split * w) < 18
          ? "ew-resize"
          : zoom > 1
            ? "grab"
            : "zoom-in";
    cv.style.touchAction = tool === "pan" && zoom === 1 && view !== "split" ? "pan-y" : "none";
  }
  new ResizeObserver(schedule).observe(cv);
  // Drag a tonal band directly on the source histogram.
  const graph = $("hist");
  let mark = null;
  function graphX(e) {
    const rect = graph.getBoundingClientRect();
    return Math.round(clamp((e.clientX - rect.left) / rect.width) * 100);
  }
  function band(end) {
    const l = layer();
    l.tone = "range";
    l.invert = false;
    l.low = Math.max(0, Math.min(mark, end) - (mark === end ? 5 : 0));
    l.high = Math.min(100, Math.max(mark, end) + (mark === end ? 5 : 0));
    for (const k of ["low", "high"]) {
      $(k).value = l[k];
      showRange($(k));
    }
    refresh(true);
  }
  graph.onpointerdown = (e) => {
    if (busy || !source || drag || e.button !== 0) return;
    graph.setPointerCapture(e.pointerId);
    record();
    mark = graphX(e);
    setTab("mask");
    setTool("pan");
    showMask();
    band(mark);
    sync();
  };
  graph.onpointermove = (e) => {
    if (mark !== null && graph.hasPointerCapture(e.pointerId)) band(graphX(e));
  };
  graph.onlostpointercapture = () => {
    mark = null;
  };

  function fit() {
    zoom = 1;
    panX = panY = 0;
    schedule();
  }
  function scale(f, anchor) {
    if (!source || drag) return;
    const { w, h } = mapping(),
      old = zoom;
    zoom = clamp(zoom * f, 1, 16);
    if (anchor) {
      panX = ((panX + w / 2 - anchor[0]) * zoom) / old - w / 2 + anchor[0];
      panY = ((panY + h / 2 - anchor[1]) * zoom) / old - h / 2 + anchor[1];
    } else {
      panX *= zoom / old;
      panY *= zoom / old;
    }
    schedule();
  }
  function coords(e) {
    const r = cv.getBoundingClientRect();
    point = [e.clientX - r.left, e.clientY - r.top];
    const { x, y, a, b } = mapping();
    return [(point[0] - x) / a, (point[1] - y) / b];
  }
  function probe(u, v) {
    const { w, h, src } = frame;
    const k = Math.min(w - 1, Math.floor(u * w)) + w * Math.min(h - 1, Math.floor(v * h)),
      div = src.BYTES_PER_ELEMENT === 2 ? 65535 : 255;
    const rgb = [0, 1, 2].map((i) => src[k * 4 + i] / div);
    const level = E.channel(layer().channel, ...rgb);
    const color =
      "#" +
      rgb
        .map((x) =>
          Math.round(x * 255)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
    set(
      "probe",
      color.toUpperCase() +
        " · Tone " +
        Math.round(level * 100) +
        "%" +
        (last
          ? " · Mask " +
            Math.round(
              last.mask[
                Math.min(last.w - 1, Math.floor(u * last.w)) +
                  last.w * Math.min(last.h - 1, Math.floor(v * last.h))
              ] / 2.55,
            ) +
            "%"
          : ""),
    );
    return { level, color };
  }
  cv.onwheel = (e) => {
    if (!source || busy || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    coords(e);
    scale(Math.exp(-clamp(e.deltaY, -150, 150) * 0.002), point);
  };
  cv.ondblclick = (e) => {
    if (!source || busy || tool !== "pan") return;
    coords(e);
    zoom > 1 ? fit() : scale(2.5, point);
  };
  cv.onpointerdown = safe(async (e) => {
    if (!source || busy || drag || e.button > 1) return;
    const [u, v] = coords(e);
    const inside = u >= 0 && u <= 1 && v >= 0 && v <= 1;
    let mode = e.button === 1 ? "pan" : tool;
    if (mode === "pan" && view === "split" && Math.abs(point[0] - split * cv.clientWidth) < 20)
      mode = "divider";
    if (!inside && mode !== "pan" && mode !== "divider") return;
    if (mode === "sample" || mode === "color") {
      const current = source,
        target = layer();
      const { rgb } = await ask("sample", { x: u, y: v });
      if (busy || current !== source || target !== layer() || mode !== tool) return;
      const level = E.channel(layer().channel, ...rgb);
      const color =
        "#" +
        rgb
          .map((x) =>
            Math.round(x * 255)
              .toString(16)
              .padStart(2, "0"),
          )
          .join("");
      if (mode === "sample") {
        edit((l) => {
          const k = Math.round(100 * level);
          l.low = Math.max(0, k - 8);
          l.high = Math.min(100, k + 8);
          l.soft = 12;
          l.tone = "range";
          l.invert = false;
        });
        setTab("mask");
      } else
        edit((l) => {
          l.color = color;
          if (l.colorMode === "none") l.colorMode = "include";
        });
      setTool("pan");
      setView("overlay");
      return;
    }
    if (["add", "erase"].includes(mode)) {
      if (
        layer().strokes.length >= 250 ||
        layers.reduce((n, l) => n + l.strokes.reduce((m, s) => m + s.path.length, 0), 0) > 115000
      ) {
        tell("Stroke limit reached. Start a new layer or clear strokes.", true);
        return;
      }
      record();
      const stroke = {
        radius: Math.min(0.4, +$("radius").value / Math.min(source.w, source.h)),
        strength: +$("strength").value / 100,
        hardness: +$("hardness").value / 100,
        erase: mode === "erase",
        path: [u, v],
      };
      layer().strokes = [...layer().strokes, stroke];
      refresh();
    }
    let endpoint = 2;
    if (mode === "gradient") {
      record();
      const p = layer().points.slice(),
        { a, b } = mapping();
      if (Math.hypot((p[0] - u) * a, (p[1] - v) * b) < 15) endpoint = 0;
      else if (Math.hypot((p[2] - u) * a, (p[3] - v) * b) > 15) {
        p[0] = u;
        p[1] = v;
      }
      layer().points = p;
    }
    cv.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, mode, panX, panY, point, endpoint };
  });
  cv.onpointermove = (e) => {
    if (busy || !source) return;
    const [u, v] = coords(e),
      x = clamp(u),
      y = clamp(v);
    if (x === u && y === v) probe(u, v);
    else set("probe", "");
    if (drag && e.pointerId === drag.id) {
      switch (drag.mode) {
        case "pan":
          panX = drag.panX + point[0] - drag.point[0];
          panY = drag.panY + point[1] - drag.point[1];
          break;
        case "divider":
          split = clamp(point[0] / cv.clientWidth, 0.03, 0.97);
          break;
        case "gradient":
          layer().points.splice(drag.endpoint, 2, x, y);
          refresh(true);
          break;
        default: {
          const path = layer().strokes.at(-1).path;
          if (path.length < 5000) {
            path.push(x, y);
            refresh(true);
          }
        }
      }
    }
    schedule();
  };
  cv.onpointercancel =
    cv.onlostpointercapture =
    cv.onpointerup =
      (e) => {
        if (drag?.id === e.pointerId) {
          drag = null;
          set("strokes", layer().strokes.length + " brush strokes on this layer.");
          schedule();
        }
      };
  cv.onpointerleave = () => {
    if (!drag) {
      point = null;
      set("probe", "");
      schedule();
    }
  };

  for (const b of many("[data-tone]")) b.onclick = () => chooseTone(b.dataset.tone, +b.dataset.power);
  for (const [k, fn] of Object.entries({ tab: setTab, view: setView, tool: setTool }))
    for (const b of many("[data-" + k + "]")) b.onclick = () => fn(b.dataset[k]);
  action("all", () => chooseTone("all"));
  action("range", () => chooseTone("range"));
  action("fit", fit);
  action("minus", () => scale(1 / 1.4));
  action("plus", () => scale(1.4));
  action("expand", () => {
    pressed($("expand"), root.classList.toggle("lm-big"));
    schedule();
  });
  action("undo", () => step(back, forward));
  action("redo", () => step(forward, back));
  $("pair").onchange = schedule;
  $("opacity").oninput = schedule;
  $("overlayColor").oninput = () => {
    tint();
    schedule();
  };
  $("current").onchange = () => selectLayer(+$("current").value);
  $("title").onchange = () => edit((l) => (l.name = $("title").value.trim() || "Mask " + (active + 1)));
  const edits = Object.keys(E.effects);
  function showEdits() {
    layer().enabled = true;
    if (view === "split") $("pair").value = "edit";
    else if (view !== "edit") setView("edit");
  }
  function showMask() {
    if (view === "original" || view === "edit" || (view === "split" && $("pair").value === "edit"))
      setView("mask");
  }
  for (const input of many('input[type="range"]')) {
    const key = input.id.slice(3);
    if (key === "opacity") continue;
    showRange(input);
    let started = false;
    input.oninput = () => {
      if (key in E.limits) {
        if (!started) {
          record();
          started = true;
        }
        const l = layer();
        if (edits.includes(key)) showEdits();
        else showMask();
        l[key] = +input.value;
        if (l.low > l.high) {
          const other = key === "low" ? "high" : "low";
          l[other] = +input.value;
          $(other).value = input.value;
          showRange($(other));
        }
        refresh(true);
      }
      showRange(input);
      schedule();
    };
    input.onchange = input.onblur = () => {
      started = false;
    };
    input.ondblclick = () => {
      input.value = input.defaultValue;
      input.oninput();
      started = false;
    };
  }
  for (const key of ["invert", "channel", "colorMode", "gradient", "color"])
    $(key).onchange = () => {
      edit((l) => {
        l[key] = key === "invert" ? $(key).checked : $(key).value;
        if (key === "color" && l.colorMode === "none") l.colorMode = "include";
      });
      showMask();
      if (key === "gradient") setTool(layer().gradient === "none" ? "pan" : "gradient");
    };
  action("position", () => setTool(tool === "gradient" ? "pan" : "gradient"));
  action("flip", () => edit((l) => (l.reverse = !l.reverse)));
  action("pickColor", () => setTool("color"));
  action("clearPaint", () => edit((l) => (l.strokes = [])));
  action("clearRefine", () => {
    edit((l) =>
      Object.assign(l, {
        colorMode: "none",
        gamma: 1,
        gradient: "none",
        reverse: false,
        points: E.layer().points,
        strokes: [],
      }),
    );
    setTool("pan");
  });
  const looks = [
    { ev: 0.8 },
    { ev: -0.8 },
    { ev: 0.25, warmth: 55, tint: 10, saturation: 14 },
    { warmth: -48, tint: -15, contrast: 10 },
    { saturation: -100, contrast: 14 },
    { fade: 30, saturation: -22, warmth: 22, contrast: -16 },
  ];
  many("[data-look]").forEach(
    (b, i) =>
      (b.onclick = () =>
        edit((l) => {
          showEdits();
          Object.assign(l, E.effects, looks[i]);
        })),
  );
  action("neutral", () => edit((l) => Object.assign(l, E.effects)));
  function changeStack(fn) {
    if (busy || drag || !source) return;
    record();
    fn();
    setTool("pan");
    sync();
    refresh();
  }
  action("new", () => {
    changeStack(() => {
      active = layers.length;
      layers.push(E.layer("Mask " + (active + 1)));
    });
    setTab("mask");
    setView("mask");
  });
  action("duplicate", () =>
    changeStack(() => {
      const copy = { ...layer(), name: layer().name.slice(0, 40) + " copy" };
      layers.splice(++active, 0, copy);
    }),
  );
  action("remove", () =>
    changeStack(() => {
      layers.splice(active, 1);
      active = Math.min(active, layers.length - 1);
    }),
  );
  for (const [k, dir] of [
    ["up", -1],
    ["down", 1],
  ])
    action(k, () =>
      changeStack(() => {
        const l = layers.splice(active, 1)[0];
        active += dir;
        layers.splice(active, 0, l);
      }),
    );
  action("reset", () => {
    changeStack(() => {
      layers = [E.layer()];
      active = 0;
    });
    $("pair").value = "mask";
    split = 0.54;
    setTab("mask");
    setView("split");
    fit();
  });
  async function open(file) {
    if (
      busy ||
      drag ||
      (dirty && !confirm("Replace the current photo and edits? Save a recipe to keep this setup."))
    )
      return;
    lock(true);
    tell("Opening photo…");
    try {
      if (!file) {
        const r = await fetch(new URL("saliency-map-generator/assets/lake.jpg", base));
        if (!r.ok) throw Error("Example unavailable. Choose a local photo.");
        file = new File([await r.blob()], "Moraine Lake.jpg", { type: "image/jpeg" });
      }
      const decoded = await codec.decode(file, (w, h, a, b) =>
        confirm("This file exceeds 24 MP. Work on a " + a + " × " + b + " copy?"),
      );
      revision++;
      const next = await ask("load", { frame: decoded }, [decoded.src.buffer]);
      frame = next;
      source = { w: decoded.w, h: decoded.h };
      fileName = file.name;
      const pixels =
        frame.src.BYTES_PER_ELEMENT === 2 ? Uint8ClampedArray.from(frame.src, (x) => x / 257) : frame.src;
      assignCanvas(original, pixels, frame.w, frame.h);
      set("name", fileName);
      set("detail", source.w + " × " + source.h + " · " + decoded.format);
      active = 0;
      layers = [E.layer()];
      back = [];
      forward = [];
      drag = null;
      dirty = false;
      last = null;
      thumbChannel = "";
      $("pair").value = "mask";
      split = 0.54;
      setTab("mask");
      setTool("pan");
      setView("split");
      fit();
      const max = Math.max(1, Math.min(240, Math.floor(Math.min(source.w, source.h) * 0.4)));
      $("radius").max = max;
      $("radius").value = Math.min(50, max);
      showRange($("radius"));
      tell("Choose a mask or sample a tone in the photo.");
      sync();
      refresh();
    } finally {
      lock(false);
    }
  }
  action("open", () => $("file").click());
  action("example", () => open());
  $("file").onchange = safe(async () => {
    const f = $("file").files[0];
    $("file").value = "";
    if (f) await open(f);
  });
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("lm-drop");
  };
  root.ondrop = safe((e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (e.dataTransfer.files.length) return open(e.dataTransfer.files[0]);
  });
  document.addEventListener(
    "paste",
    safe((e) => {
      if ($("dialog").open || e.target.closest("input,textarea,[contenteditable=true]")) return;
      const f = e.clipboardData.files[0];
      if (f?.type.startsWith("image/")) {
        e.preventDefault();
        return open(f);
      }
    }),
  );
  const stem = () =>
    fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[^\p{L}\d _-]/gu, "_")
      .slice(0, 90) || "photo";
  function download(blob, name) {
    const a = document.createElement("a");
    a.download = name;
    a.href = URL.createObjectURL(blob);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  action("saveRecipe", () => {
    const data = { type: "photozone.luminosity.1", layers };
    E.validate(data);
    download(new Blob([JSON.stringify(data)], { type: "application/json" }), stem() + "-masks.json");
  });
  action("loadRecipe", () => $("recipe").click());
  $("recipe").onchange = safe(async () => {
    const f = $("recipe").files[0];
    $("recipe").value = "";
    if (!f) return;
    if (f.size > 5000000) throw Error("Recipes must be smaller than 5 MB.");
    const data = E.validate(JSON.parse(await f.text()));
    changeStack(() => {
      layers = data;
      active = 0;
    });
    setView("edit");
    tell("Recipe applied. Undo to revert.");
  });
  function options() {
    const kind = $("kind").value;
    for (const op of $("format").options) op.disabled = kind !== "edit" && !op.value.startsWith("png");
    if ($("format").selectedOptions[0].disabled) $("format").value = "png16";
    const format = $("format").value;
    const edge = { full: 0, large: 3840, medium: 2048, small: 1080 }[$("edge").value];
    const ratio = edge ? Math.min(1, edge / Math.max(source.w, source.h)) : 1;
    const w = Math.max(1, Math.round(source.w * ratio)),
      h = Math.max(1, Math.round(source.h * ratio));
    $("quality").parentElement.hidden = format.startsWith("png");
    $("edge").querySelector('[value="full"]').textContent = "Original · " + source.w + " × " + source.h;
    set(
      "summary",
      w +
        " × " +
        h +
        " px · " +
        {
          edit: "Enabled adjustments",
          cut: "Original RGB with selected mask as alpha",
          mask: "White selects, black protects · " + layer().name,
          zip: layers.length + " grayscale masks including bypassed layers",
        }[kind] +
        ". Original metadata is omitted.",
    );
    return {
      kind,
      format: format.startsWith("png") ? "png" : format,
      depth: format === "png16" ? 16 : 8,
      edge,
      quality: +$("quality").value,
    };
  }
  for (const k of ["kind", "format", "edge"]) $(k).onchange = options;
  action("export", () => {
    options();
    set("exportStatus", "");
    $("dialog").showModal();
  });
  action("close", () => $("dialog").close());
  $("dialog").oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  $("dialog").onclick = (e) => {
    if (e.target !== $("dialog") || busy) return;
    const r = e.target.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      e.target.close();
  };
  async function save(cloud) {
    if (!source || busy) return;
    const q = options(),
      zip = q.kind === "zip";
    if (zip && (source.w * source.h * layers.length * q.depth) / 8 > 180e6 && !q.edge) {
      set("exportStatus", "For this many layers choose a smaller size or export masks individually.");
      return;
    }
    const lockSave = (v) => {
      lock(v);
      $("progress").hidden = !v;
      for (const el of many("dialog button,dialog input,dialog select")) el.disabled = v;
    };
    lockSave(true);
    $("progress").value = 0;
    try {
      let blob;
      const name =
        stem() +
        "-" +
        (zip ? "masks" : q.kind === "edit" ? "edited" : q.kind + "-" + (active + 1)) +
        "." +
        (zip ? "zip" : q.format === "jpeg" ? "jpg" : q.format);
      parts = zip ? layers.length : 1;
      const pack = zip ? new JSZip() : null;
      for (part = 0; part < parts; part++) {
        set("exportStatus", zip ? "Preparing mask " + (part + 1) + " of " + parts : "Rendering…");
        const result = await ask("save", {
          ...q,
          kind: zip ? "mask" : q.kind,
          layers,
          active: zip ? part : active,
        });
        if (zip) pack.file("mask-" + (part + 1) + ".png", result.blob);
        else blob = result.blob;
      }
      if (zip) blob = await pack.generateAsync({ type: "blob" });
      $("progress").value = 1;
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        set("exportStatus", "Opening Cloud…");
        $("dialog").close();
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Luminosity Masks" });
      } else {
        download(blob, name);
        $("dialog").close();
      }
      tell(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
    } catch (e) {
      set("exportStatus", e.message);
      tell(e.message, true);
    } finally {
      lockSave(false);
      options();
    }
  }
  action("download", () => save(false));
  if ($("cloud")) action("cloud", () => save(true));
  document.addEventListener("keydown", (e) => {
    if (
      busy ||
      drag ||
      !source ||
      $("dialog").open ||
      e.target.closest("input,select,textarea,[contenteditable=true]")
    )
      return;
    if (e.key === "Escape") {
      setTool("pan");
      if (root.classList.contains("lm-big")) $("expand").click();
      return;
    }
    if (!root.contains(e.target) && !root.classList.contains("lm-big")) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === "z" || k === "y") {
        e.preventDefault();
        $(e.shiftKey || k === "y" ? "redo" : "undo").click();
      }
      return;
    }
    if (k === "[" || k === "]") {
      $("radius").value = +$("radius").value + (k === "[" ? -5 : 5);
      showRange($("radius"));
      schedule();
    }
    if (k === "m") setView("mask");
    if (k === "o") setView("overlay");
    if (k === "b") setTool("add");
    if (k === "e") setTool("erase");
    if (k === "0") fit();
  });
  safe(open)();
})();
