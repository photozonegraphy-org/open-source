(() => {
  "use strict";
  const root = document.getElementById("lm"),
    $ = (k) => root.querySelector("#lm-" + k),
    many = (s) => root.querySelectorAll(s);
  const E = lensEngine(),
    { clamp } = E,
    cv = $("canvas"),
    ctx = cv.getContext("2d");
  const base = new URL("../", document.currentScript.src).href;
  const url = URL.createObjectURL(
    new Blob(
      [
        [lensEngine, focusEngine, focusCodec, lensWorker].map((fn) => fn.toString()).join("\n"),
        "\nlensWorker(" + JSON.stringify(base) + ")",
      ],
      { type: "text/javascript" },
    ),
  );
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  let nextId = 0,
    pending = new Map(),
    fatal = false,
    part = 0,
    parts = 1;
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

  let files = [],
    index = 0,
    source = null,
    settings = { ...E.defaults },
    busy = false,
    rendering = false;
  let view = "split",
    tab = "shape",
    tool = "pan",
    split = 0.5,
    zoom = 1,
    panX = 0,
    panY = 0,
    drag,
    point,
    lines = [],
    points = [];
  let revision = 0,
    displayed = -1,
    last,
    draft = false,
    timer,
    animation,
    history = [],
    future = [],
    key = "",
    lastTime = 0;
  const set = (k, v) => ($(k).textContent = v);
  const press = (el, yes) => el.setAttribute("aria-pressed", String(yes));
  const tell = (v, bad = false) => {
    set("status", v);
    $("status").classList.toggle("lm-bad", bad);
  };
  const safe =
    (fn) =>
    async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        tell(e.message || "Could not complete that action.", true);
      }
    };
  const click = (k, fn) => ($(k).onclick = safe(fn));
  const steps = {
    distortion: 0.01,
    complex: 0.01,
    rotate: 0.01,
    cx: 0.1,
    cy: 0.1,
    red: 0.005,
    blue: 0.005,
    falloff: 0.1,
    exposure: 0.05,
    corners: 0.05,
  };
  const fmt = (k) => (value) => +value.toFixed(steps[k] === 0.005 ? 3 : 2);
  const presets = {
    barrel: { distortion: -14, complex: 1.5 },
    neutral: { distortion: 0, complex: 0 },
    pincushion: { distortion: 9, complex: 0 },
  };
  const snapshot = () => structuredClone({ settings, lines });
  function record(k = "") {
    const now = Date.now();
    if (!k || key !== k || now - lastTime > 650) {
      history.push(snapshot());
      if (history.length > 50) history.shift();
    }
    key = k;
    lastTime = now;
    future = [];
  }
  function restore(from, to) {
    if (!from.length || busy) return;
    to.push(snapshot());
    ({ settings, lines } = from.pop());
    key = "";
    points = [];
    tool = "pan";
    view = "split";
    point = null;
    set("match", "Analyze the original file to check channel alignment.");
    sync();
    refresh();
    tell("Settings restored.");
  }
  function apply(values, message) {
    if (busy || !source) return;
    record();
    Object.assign(settings, values);
    tool = "pan";
    points = [];
    if (view !== "split") view = "result";
    sync();
    refresh();
    if (message) tell(message);
  }
  function actionState() {
    root.setAttribute("aria-busy", String(busy));
    for (const b of many("button,input,select")) b.disabled = busy || !source;
    $("example").disabled = $("open").disabled = $("file").disabled = busy;
    $("undo").disabled = busy || !history.length;
    $("redo").disabled = busy || !future.length;
    $("remove").disabled = $("clearLines").disabled = busy || (!lines.length && !points.length);
    $("solve").disabled = busy || !lines.length;
    $("prev").disabled = busy || !index;
    $("next").disabled = busy || index >= files.length - 1;
  }
  function lock(yes, text) {
    busy = yes;
    actionState();
    if (text) tell(text);
    $("wait").hidden = !yes;
    set("wait", yes ? text || "Processing…" : "Rendering…");
  }
  function field(k, skip) {
    const v = settings[k],
      range = $(k),
      [min, max] = E.limits[k];
    range.value = v;
    if (skip !== k) $(k + "Value").value = v;
    range.style.setProperty("--pct", (100 * (v - min)) / (max - min) + "%");
  }
  function sync(skip) {
    for (const k of Object.keys(E.limits)) field(k, skip);
    $("auto").checked = settings.auto;
    for (const el of many("[data-preset]"))
      press(
        el,
        Object.entries(presets[el.dataset.preset]).every(([k, v]) => settings[k] === v),
      );
    for (const el of many("[data-view]")) press(el, el.dataset.view === view);
    for (const el of many("[data-tab]")) press(el, el.dataset.tab === tab);
    for (const el of many("[data-tool]")) press(el, el.dataset.tool === tool);
    for (const el of many("[data-panel]")) el.hidden = el.dataset.panel !== tab;
    set("guides", lines.length ? lines.length + " of 8 lines marked" : "No lines yet");
    cv.style.cursor = tool === "pan" ? "grab" : "crosshair";
    $("current").value = index;
    for (const el of many("[data-file]")) press(el, +el.dataset.file === index);
    set("count", index + 1 + " / " + files.length);
    actionState();
    schedule();
  }
  function changing(k) {
    if (tool !== "pan") {
      tool = "pan";
      points = [];
    }
    if (view === "original") view = "result";
    if (["purple", "green"].includes(k) && view === "fringe") view = "split";
    if (["cx", "cy", "red", "blue"].includes(k)) set("match", "Check the result at 100% or analyze again.");
  }
  for (const k of Object.keys(E.limits)) {
    const slider = $(k),
      number = $(k + "Value"),
      [min, max] = E.limits[k];
    for (const input of [slider, number]) {
      input.min = min;
      input.max = max;
      input.step = steps[k] || 1;
      input.oninput = () => {
        const v = input.valueAsNumber;
        if (!Number.isFinite(v) || v < min || v > max) return;
        record(k);
        settings[k] = fmt(k)(v);
        changing(k);
        sync(input === number ? k : null);
        refresh(true);
      };
      input.onchange = () => {
        field(k);
        refresh();
      };
      input.onblur = () => field(k);
    }
    slider.ondblclick = () => {
      slider.value = E.defaults[k];
      slider.oninput();
    };
  }
  $("auto").onchange = () => apply({ auto: $("auto").checked });
  for (const el of many("[data-preset]"))
    el.onclick = () => apply(presets[el.dataset.preset], "Adjust the sliders to match a straight edge.");
  function surface(src, w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").putImageData(new ImageData(src, w, h), 0, 0);
    return c;
  }
  function refresh(quick = false) {
    if (!source) return;
    clearTimeout(timer);
    draft = quick;
    if (quick) timer = setTimeout(() => refresh(), 165);
    revision++;
    if (!rendering) requestAnimationFrame(render);
  }
  function renderBox() {
    const { x, y, a, b, w, h } = mapping();
    const W = source.w,
      H = source.h;
    const xmin = clamp(-x / a),
      ymin = clamp(-y / b),
      xmax = clamp((w - x) / a),
      ymax = clamp((h - y) / b);
    const region = zoom > 1 ? [xmin * W, ymin * H, (xmax - xmin) * W, (ymax - ymin) * H] : null;
    if (region && Math.abs(a - W) < 0.001) for (let i = 0; i < 4; i++) region[i] = Math.round(region[i]);
    const [, , rw, rh] = region || [0, 0, W, H];
    const k = Math.min(1, (draft ? 560 : region ? Math.max(w, h, 1570) : 1570) / Math.max(rw, rh));
    return { region, width: Math.max(1, Math.round(rw * k)), height: Math.max(1, Math.round(rh * k)) };
  }
  async function render() {
    if (rendering || !source || revision === displayed) return;
    rendering = true;
    const id = revision,
      current = source,
      mode = ["fringe", "shading"].includes(view) ? view : "photo";
    const delay = setTimeout(() => {
      $("wait").hidden = false;
    }, 240);
    try {
      const v = await ask("render", { o: settings, view: mode, ...renderBox() });
      if (current !== source) return;
      const { width, height, region } = v;
      last = {
        mode,
        region,
        corrected: surface(v.src, width, height),
        raw: v.original ? surface(v.original, width, height) : null,
      };
      const n = width * height;
      set("statLabel", v.clear ? "Empty area" : mode === "photo" ? "RGB clipping" : "Preview");
      set(
        "coverage",
        v.clear
          ? ((100 * v.clear) / n).toFixed(1) + "%"
          : mode === "photo"
            ? ((100 * v.clipped) / n).toFixed(1) + "%"
            : mode === "fringe"
              ? "Edges"
              : "EV",
      );
      graph();
      schedule();
    } catch (e) {
      tell(e.message, true);
    } finally {
      displayed = id;
      clearTimeout(delay);
      if (!busy) $("wait").hidden = true;
      rendering = false;
      if (revision !== id) requestAnimationFrame(render);
    }
  }
  function graph() {
    const graph = $("hist"),
      g = graph.getContext("2d"),
      m = E.model(source.w, source.h, settings);
    set("zoom", (100 * m.zoom).toFixed(1) + "%");
    const values = Array.from({ length: 201 }, (_, i) => {
      const r = i / 200;
      return (E.radial(m, r * r) - 1) * r * m.D;
    });
    const high = Math.max(1, ...values.map(Math.abs));
    const width = (graph.width = 2 * Math.max(100, graph.clientWidth)),
      height = (graph.height = 2 * Math.max(32, graph.clientHeight));
    g.scale(width / 520, height / 106);
    g.lineWidth = 2;
    g.strokeStyle = "#cedae0";
    g.beginPath();
    g.moveTo(0, 54);
    g.lineTo(515, 54);
    g.stroke();
    g.lineWidth = 4;
    g.strokeStyle = "#006c55";
    g.beginPath();
    values.forEach((d, i) => g.lineTo(2 * i, 54 - (46 * d) / high));
    g.stroke();
    g.resetTransform();
    g.fillStyle = "#30475e";
    g.font = "bold 22px sans-serif";
    g.textAlign = "right";
    g.fillText((values[200] > 0 ? "+" : "") + values[200].toFixed(1), width - 4, 24);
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
      d = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.imageSmoothingQuality = "high";
    const W = source.w,
      H = source.h;
    const label = (t, u, v) => {
      ctx.font = "600 12px ManropeLM, sans-serif";
      ctx.fillStyle = "#102131e8";
      ctx.beginPath();
      ctx.roundRect(u, v, ctx.measureText(t).width + 20, 26, 5);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(t, u + 10, v + 17);
    };
    function picture(before) {
      const c = before ? last?.raw || source.canvas : last?.corrected || source.canvas;
      const r = last?.region;
      if (r && (!before || last.raw)) {
        ctx.drawImage(c, x + r[0] * s, y + r[1] * s, r[2] * s, r[3] * s);
      } else ctx.drawImage(c, x, y, a, b);
    }
    if (view === "split") {
      const seam = split * w;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, seam, h);
      ctx.clip();
      picture(true);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(seam, 0, w - seam, h);
      ctx.clip();
      picture(false);
      ctx.restore();
    } else picture(view === "original");
    const grid = +$("grid").value;
    if (grid) {
      ctx.save();
      ctx.globalAlpha = 0.68;
      ctx.strokeStyle = $("gridColor").value;
      ctx.shadowColor = "black";
      ctx.shadowBlur = 1.3;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < grid; i++) {
        ctx.moveTo(x + (i * a) / grid, y);
        ctx.lineTo(x + (i * a) / grid, y + b);
        ctx.moveTo(x, y + (i * b) / grid);
        ctx.lineTo(x + a, y + (i * b) / grid);
      }
      ctx.stroke();
      ctx.restore();
    }
    if (view === "split") {
      const seam = split * w;
      ctx.fillStyle = "#fff";
      ctx.fillRect(seam - 1, 0, 2, h);
      ctx.beginPath();
      ctx.arc(seam, h / 2, 16, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = "#20384b";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (const z of [-1, 1]) {
        ctx.moveTo(seam + z * 4, h / 2 - 4);
        ctx.lineTo(seam + z * 8, h / 2);
        ctx.lineTo(seam + z * 4, h / 2 + 4);
      }
      ctx.stroke();
      if (seam > 90) label("Before", 12, 12);
      if (w - seam > 92) label("After", w - 78, 12);
    } else
      label(
        { result: "Corrected", original: "Original", fringe: "Fringe candidates", shading: "Light map" }[
          view
        ],
        12,
        12,
      );
    if ((view === "original" && tab === "shape") || tool !== "pan") {
      for (const line of [...lines, points]) {
        ctx.save();
        ctx.strokeStyle = "#3ff9d5";
        ctx.lineWidth = 2;
        ctx.shadowColor = "#00141a";
        ctx.shadowBlur = 3;
        ctx.beginPath();
        for (const [u, v] of line) ctx.lineTo(x + (u + 0.5) * s, y + (v + 0.5) * s);
        ctx.stroke();
        for (const [u, v] of line) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(x + (u + 0.5) * s, y + (v + 0.5) * s, 4, 0, 2 * Math.PI);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    if (point && tool !== "pan") {
      const [px, py] = point;
      const u = (px - x) / a,
        v = (py - y) / b;
      if (u >= 0 && v >= 0 && u <= 1 && v <= 1) {
        const lx = px > w / 2 ? px - 74 : px + 74,
          ly = clamp(py - 40, 55, h - 55);
        ctx.save();
        ctx.beginPath();
        ctx.arc(lx, ly, 46, 0, 2 * Math.PI);
        ctx.clip();
        ctx.fillStyle = "#142635";
        ctx.fillRect(lx - 46, ly - 46, 92, 92);
        ctx.drawImage(source.canvas, lx - u * a * 3, ly - v * b * 3, a * 3, b * 3);
        ctx.lineWidth = 2;
        ctx.strokeStyle = "white";
        ctx.stroke();
        ctx.beginPath();
        ctx.lineWidth = 1;
        ctx.moveTo(lx - 10, ly);
        ctx.lineTo(lx + 10, ly);
        ctx.moveTo(lx, ly - 10);
        ctx.lineTo(lx, ly + 10);
        ctx.stroke();
        ctx.restore();
      }
    }
    set("fit", zoom === 1 ? "Fit" : "Fit · " + Math.round(100 * s) + "%");
    press($("actual"), Math.abs(s - 1) < 0.001);
    set("probe", Math.round(W) + " × " + Math.round(H) + " px");
  }
  function fit() {
    zoom = 1;
    panX = panY = 0;
    last = last?.region ? null : last;
    schedule();
    refresh();
  }
  function scale(f, anchor) {
    if (!source || busy || drag) return;
    const { w, h } = mapping(),
      old = zoom;
    zoom = clamp(zoom * f, Math.min(1, zoom / mapping().s), Math.max(128, zoom / mapping().s));
    const [u, v] = anchor || [w / 2, h / 2];
    panX = ((panX + w / 2 - u) * zoom) / old - w / 2 + u;
    panY = ((panY + h / 2 - v) * zoom) / old - h / 2 + v;
    schedule();
    refresh(true);
  }
  function coords(e) {
    const r = cv.getBoundingClientRect();
    point = [e.clientX - r.left, e.clientY - r.top];
    const { x, y, a, b } = mapping();
    return [(point[0] - x) / a, (point[1] - y) / b];
  }
  function changeView(v) {
    view = v;
    tool = "pan";
    points = [];
    sync();
    refresh();
    if (v === "fringe")
      tell("Purple and green mark candidate fringe pixels. Inspect real colors before reducing them.");
    else if (v === "shading") tell("Amber areas are lifted, blue areas are darkened.");
    else tell("Drag to pan when zoomed. Scroll over the image to zoom.");
  }
  function chooseTool(k) {
    points = [];
    tool = k;
    point = null;
    if (k !== "pan") {
      view = "original";
      tab = "shape";
      tell(
        k === "line"
          ? "Click the start, middle and end of a curved edge."
          : "Mark two points on a horizontal or vertical edge.",
      );
    } else tell("Drag the divider or scroll over the photo to zoom.");
    sync();
    refresh();
  }
  for (const el of many("[data-tab]"))
    el.onclick = () => {
      tab = el.dataset.tab;
      tool = "pan";
      points = [];
      if (["original", "fringe", "shading"].includes(view)) changeView("split");
      sync();
    };
  for (const el of many("[data-view]")) el.onclick = () => changeView(el.dataset.view);
  for (const el of many("[data-tool]")) el.onclick = () => chooseTool(el.dataset.tool);
  function solve() {
    const result = E.solve(source.w, source.h, settings, lines);
    apply(
      { distortion: result.distortion },
      "Fit " +
        result.count +
        " line" +
        (result.count === 1 ? "" : "s") +
        " · RMS bend " +
        result.before.toFixed(2) +
        " → " +
        result.after.toFixed(2) +
        " px",
    );
    view = "split";
    sync();
  }
  function mark(u, v) {
    if (tool === "pan" || u < 0 || v < 0 || u > 1 || v > 1) return;
    if (tool === "line" && lines.length >= 8) {
      tell("Remove a line to add another.", true);
      return;
    }
    points.push([u * source.w - 0.5, v * source.h - 0.5]);
    if (tool === "level" && points.length === 2) {
      const p = points;
      points = [];
      const rotate = E.level(source.w, source.h, settings, p);
      apply({ rotate }, "Leveled by " + rotate + "°.");
    } else if (tool === "line" && points.length === 3) {
      const p = points;
      points = [];
      E.solve(source.w, source.h, settings, [p]);
      record();
      lines.push(p);
      tell("Drag a point to refine it, trace another edge or choose Fit lines.");
    } else
      tell(
        tool === "level"
          ? "Click the second point."
          : points.length === 1
            ? "Mark the middle of the curve."
            : "Mark the far end of the same edge.",
      );
    sync();
  }
  cv.onpointerdown = (e) => {
    if (!source || busy || drag || e.button > 1) return;
    coords(e);
    cv.setPointerCapture(e.pointerId);
    const [x, y] = point;
    if (tool === "line" && e.button === 0) {
      const area = mapping();
      for (const line of lines)
        for (const target of line) {
          const dx = area.x + (target[0] + 0.5) * area.s - x,
            dy = area.y + (target[1] + 0.5) * area.s - y;
          if (Math.hypot(dx, dy) < 10) {
            record();
            drag = { kind: "adjust", target };
            tell("Drag to refine the point, then choose Fit lines.");
            return;
          }
        }
    }
    const kind =
      e.button === 1
        ? "pan"
        : tool !== "pan"
          ? "mark"
          : view === "split" && (zoom === 1 || Math.abs(x - cv.clientWidth * split) < 22)
            ? "split"
            : "pan";
    drag = { x, y, kind, px: panX, py: panY };
    if (kind === "split") {
      split = clamp(x / cv.clientWidth, 0.01, 0.99);
      schedule();
    }
  };
  cv.onpointermove = (e) => {
    if (!source || busy) return;
    coords(e);
    if (drag && cv.hasPointerCapture(e.pointerId)) {
      if (drag.kind === "adjust") {
        const area = mapping();
        drag.target[0] = clamp((point[0] - area.x) / area.s - 0.5, 0, source.w - 1);
        drag.target[1] = clamp((point[1] - area.y) / area.s - 0.5, 0, source.h - 1);
      }
      if (drag.kind === "pan") {
        panX = drag.px + point[0] - drag.x;
        panY = drag.py + point[1] - drag.y;
        refresh(true);
      }
      if (drag.kind === "split") split = clamp(point[0] / cv.clientWidth, 0.01, 0.99);
    }
    if (drag || tool !== "pan") schedule();
  };
  cv.onpointerup = safe((e) => {
    if (!drag) return;
    const end = drag;
    drag = null;
    if (end.kind === "adjust") sync();
    if (end.kind === "pan") refresh();
    if (end.kind === "mark") mark(...coords(e));
    schedule();
  });
  cv.onlostpointercapture = () => {
    drag = null;
  };
  cv.onpointerleave = () => {
    point = null;
    schedule();
  };
  cv.onwheel = (e) => {
    if (!source || busy || (zoom <= 1 && e.deltaY > 0 && !e.ctrlKey)) return;
    e.preventDefault();
    coords(e);
    scale(Math.exp(-e.deltaY * 0.0017), point);
  };
  $("grid").onchange = () => {
    $("gridBox").hidden = +$("grid").value === 0;
    schedule();
  };
  $("gridColor").oninput = schedule;
  new ResizeObserver(() => {
    schedule();
    if (source && zoom > 1) refresh(true);
  }).observe(cv);
  click("solve", solve);
  click("remove", () => {
    if (points.length) points.pop();
    else {
      record();
      lines.pop();
    }
    sync();
  });
  click("clearLines", () => {
    record();
    points = [];
    lines = [];
    sync();
  });
  click("minus", () => scale(1 / 1.5));
  click("plus", () => scale(1.5));
  click("fit", fit);
  click("actual", () => scale(1 / mapping().s));
  click("expand", () => {
    press($("expand"), root.classList.toggle("lm-big"));
    schedule();
  });
  click("undo", () => restore(history, future));
  click("redo", () => restore(future, history));
  click("reset", () => {
    apply(E.defaults, "Neutral lens settings. Undo to restore the prior correction.");
    lines = [];
    view = "split";
    split = 0.5;
    sync();
    fit();
  });
  click("recenter", () => apply({ cx: 0, cy: 0 }));
  click("lift", () => apply({ corners: 1, falloff: 2, protect: 45 }));
  click("vignette", () => apply({ corners: -1.2, falloff: 2.8, protect: 0 }));
  click("resetLight", () => apply({ corners: 0, falloff: 2, protect: 0, exposure: 0, saturation: 100 }));
  click("resetColor", () => {
    apply({ red: 0, blue: 0, purple: 0, green: 0 });
    set("match", "Color corrections reset.");
  });
  click("estimate", async () => {
    lock(true, "Measuring channel edges…");
    let match;
    try {
      ({ match } = await ask("estimate", { o: settings }));
    } finally {
      lock(false);
    }
    if (!match || (!match.red.pass && !match.blue.pass)) {
      const msg = match
        ? "No reliable improvement found. Existing settings are unchanged."
        : "Too few distinct edges to estimate. Use the sliders.";
      set("match", msg);
      tell(msg);
      return;
    }
    const changes = {};
    for (const c of ["red", "blue"]) if (match[c].pass) changes[c] = match[c].value;
    const msg =
      match.points +
      " edges sampled. " +
      ["red", "blue"].map((c) => c + " " + (match[c].pass ? match[c].value + "%" : "unchanged")).join(" · ") +
      ". Check at 100%.";
    apply(changes, "Estimated from the original photo. Undo to revert.");
    set("match", msg);
  });
  function fileList() {
    $("files").hidden = files.length < 2;
    $("current").replaceChildren(...files.map((f, i) => new Option(f.name, i)));
    $("list").replaceChildren(
      ...files.map((f, i) => {
        const b = document.createElement("button");
        b.dataset.file = i;
        b.textContent = i + 1 + ". " + f.name;
        b.onclick = safe(() => switchFile(i));
        return b;
      }),
    );
    $("which").value = "current";
    $("which").closest("label").hidden = files.length < 2;
  }
  async function open(list = [], at = 0, keep = false) {
    if (busy) return;
    if (list.length > 16) throw Error("Open up to 16 photos together.");
    lock(true, "Opening photograph…");
    try {
      const file = list[at];
      const next = await ask("open", { file });
      const { w, h, src, pw, ph, format } = next;
      source = { w, h, canvas: surface(src, pw, ph) };
      files = list;
      index = at;
      if (!keep) {
        settings = { ...(file ? E.defaults : E.demoProfile) };
        tab = "shape";
      }
      tool = "pan";
      view = "split";
      split = 0.5;
      lines = [];
      points = [];
      history = [];
      future = [];
      last = null;
      key = "";
      drag = null;
      set("name", file ? file.name : "Grand Central Terminal · Example");
      set("detail", w + " × " + h + " px · " + format);
      set("match", "Analysis uses the original image before corrections.");
      fileList();
      fit();
      sync();
      tell(
        !file
          ? "Simulated barrel distortion, color fringing and dark corners. Drag the divider."
          : list.length > 1
            ? "One correction applies to the entire set. Switch photos below to check it."
            : "Start with a preset or trace a curved edge.",
      );
    } finally {
      lock(false);
    }
  }
  async function switchFile(i) {
    if (i !== index && files[i])
      try {
        await open(files, i, true);
      } finally {
        $("current").value = index;
      }
  }
  click("open", () => $("file").click());
  click("batch", () => $("file").click());
  click("example", () => open());
  click("clear", async () => {
    lock(true, "Clearing photos…");
    clearTimeout(timer);
    source = last = point = drag = null;
    files = [];
    index = 0;
    points = [];
    lines = [];
    history = [];
    future = [];
    settings = { ...E.defaults };
    view = "split";
    tab = "shape";
    tool = "pan";
    zoom = 1;
    $("file").value = "";
    $("current").replaceChildren();
    $("list").replaceChildren();
    $("files").hidden = true;
    cv.width = cv.width;
    $("hist").width = $("hist").width;
    for (const k of ["name", "detail", "probe", "coverage", "zoom", "match", "exportStatus"]) set(k, "");
    set("name", "Open a photo or try the example");
    set("fit", "Fit");
    press($("actual"), false);
    sync();
    try {
      await ask("clear", {});
      tell("Photos cleared.");
    } finally {
      lock(false);
    }
  });
  click("prev", () => switchFile(index - 1));
  click("next", () => switchFile(index + 1));
  $("current").onchange = safe(() => switchFile(+$("current").value));
  $("file").onchange = safe(() => {
    const list = [...$("file").files];
    $("file").value = "";
    if (list.length) return open(list);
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
    if (!$("dialog").open && e.dataTransfer.files.length) return open([...e.dataTransfer.files]);
  });
  root.onpaste = safe((e) => {
    if ($("dialog").open || e.target.closest("input,textarea")) return;
    const file = e.clipboardData.files[0];
    if (file) {
      e.preventDefault();
      return open([file]);
    }
  });
  function download(blob, name) {
    const a = document.createElement("a");
    a.download = name;
    a.href = URL.createObjectURL(blob);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  click("saveProfile", () =>
    download(
      new Blob([JSON.stringify({ type: "photozone.lens.v1", settings }, null, 2)], {
        type: "application/json",
      }),
      "photozone-lens.json",
    ),
  );
  click("loadProfile", () => $("recipe").click());
  $("recipe").onchange = safe(async () => {
    const f = $("recipe").files[0];
    $("recipe").value = "";
    if (!f) return;
    if (f.size > 32000) throw Error("Choose a small JSON lens profile.");
    const state = E.profile(JSON.parse(await f.text()));
    apply(state, "Profile applied to the current set.");
  });
  function options() {
    const format = $("format").value,
      edge = +$("edge").value,
      quality = +$("quality").value,
      all = $("which").value === "all" && files.length > 1;
    const ratio = edge ? Math.min(1, edge / Math.max(source.w, source.h)) : 1;
    $("quality").closest("label").hidden = format.startsWith("png");
    set("qualityOut", quality + "%");
    $("quality").style.setProperty("--pct", (quality - 25) / 0.75 + "%");
    set("heading", all ? "Export " + files.length + " photos" : "Export photo");
    set(
      "summary",
      (all
        ? "ZIP · " + (edge ? "Up to " + edge + " px each" : "Original dimensions per photo")
        : Math.max(1, Math.round(source.w * ratio)) +
          " × " +
          Math.max(1, Math.round(source.h * ratio)) +
          " px") +
        ". " +
        (format === "jpeg" ? "Transparency becomes white. " : "") +
        "Photos only. Guides, maps and metadata are omitted.",
    );
    return { format, edge, quality, all };
  }
  for (const k of ["which", "format", "quality", "edge"]) $(k).oninput = options;
  click("export", () => {
    options();
    set("exportStatus", "");
    $("dialog").showModal();
  });
  click("close", () => $("dialog").close());
  $("dialog").oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  $("dialog").onclick = (e) => {
    if (e.target !== $("dialog") || busy) return;
    const r = $("dialog").getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      $("dialog").close();
  };
  async function save(cloud) {
    const q = options(),
      zip = q.all ? new JSZip() : null;
    const ext = q.format.startsWith("png") ? "png" : q.format === "jpeg" ? "jpg" : "webp";
    lock(true, "Exporting…");
    $("progress").value = 0;
    $("progress").hidden = false;
    parts = zip ? files.length : 1;
    let name = "",
      blob,
      total = 0;
    try {
      for (part = 0; part < parts; part++) {
        const i = zip ? part : index,
          file = files[i];
        name =
          (file?.name || "grand-central")
            .replace(/\.[^.]+$/, "")
            .replace(/[^\p{L}\d _-]/gu, "_")
            .slice(0, 90) +
          "-corrected." +
          ext;
        set("exportStatus", "Rendering " + (part + 1) + " of " + parts + " · " + name);
        const r = await ask("save", { ...q, o: settings, other: i === index ? null : file });
        blob = r.blob;
        total += blob.size;
        if (zip && total > 200000000)
          throw Error("This ZIP exceeds 200 MB. Reduce the longest side or export fewer photos.");
        if (zip) zip.file(String(i + 1).padStart(2, "0") + "-" + name, blob);
      }
      if (zip) {
        set("exportStatus", "Packing ZIP…");
        blob = await zip.generateAsync({ type: "blob" });
        name = "lens-corrections.zip";
      }
      $("progress").value = 1;
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        $("dialog").close();
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Lens Correction" });
      } else {
        download(blob, name);
        $("dialog").close();
      }
      tell(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
    } catch (e) {
      const msg = (zip && files[part] ? files[part].name + " · " : "") + e.message;
      set("exportStatus", msg);
      tell(msg, true);
    } finally {
      lock(false);
      $("progress").hidden = true;
    }
  }
  click("download", () => save(false));
  if ($("cloud")) click("cloud", () => save(true));
  document.addEventListener("keydown", (e) => {
    if (busy || drag || !source || $("dialog").open || e.target.closest("input,textarea,select")) return;
    if (e.key === "Escape") {
      if (tool !== "pan") chooseTool("pan");
      else if (root.classList.contains("lm-big")) $("expand").click();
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
    if (k === "0") fit();
    if (k === "1") $("actual").click();
    if (k === "+" || k === "=") scale(1.5);
    if (k === "-") scale(1 / 1.5);
    if (k === "g") {
      $("grid").value = $("grid").value === "0" ? "6" : "0";
      $("grid").onchange();
    }
    if (k === "s") changeView("split");
    if (k.startsWith("arrow") && view === "split") {
      e.preventDefault();
      split = clamp(split + (k === "arrowleft" || k === "arrowdown" ? -0.02 : 0.02), 0, 1);
      schedule();
    }
  });
  safe(open)();
})();
