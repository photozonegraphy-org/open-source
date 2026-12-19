(() => {
  "use strict";
  const root = new URL("../../", document.currentScript.src).href,
    box = document.getElementById("filmLab");
  const $ = (id) => box.querySelector("#" + id),
    all = (q) => box.querySelectorAll(q),
    E = filmEngine(),
    clone = structuredClone;
  const canvas = $("viewport"),
    ctx = canvas.getContext("2d"),
    clamp = E.clamp;
  let roll = [],
    idx = 0,
    uid = 0,
    tab = "film",
    view = "compare",
    picker = "",
    ready = false,
    locked = false,
    drag = null;
  let actualSmall = false,
    last = null,
    zoom = 1,
    cx = 0.5,
    cy = 0.5,
    worker,
    revision = 0,
    timer,
    pending = false,
    rendering = false,
    serial = 0;
  let undo = [],
    redo = [],
    group = "",
    time = 0;
  const cur = () => roll[idx],
    whole = () => tab === "frame" || picker === "base" || picker === "dense";
  const geometry = () => ({ ...cur().g, crop: whole() ? [0, 0, cur().w, cur().h] : cur().g.crop });
  const size = () => {
    const g = geometry();
    return E.size(g.crop, g.turn);
  };
  const frameSize = () => E.size(cur().g.crop, cur().g.turn);
  const say = (txt, error = false) => {
    $("status").textContent = txt;
    $("status").classList.toggle("problem", error);
  };
  function initControls() {
    for (const panel of all("[data-controls]"))
      for (const id of panel.dataset.controls.split(" ")) {
        const [name, min, max, step, start] = E.controls[id];
        const label = document.createElement("label"),
          input = document.createElement("input"),
          out = document.createElement("output");
        Object.assign(input, {
          id,
          type: "range",
          min,
          max,
          step,
          value: start,
          title: "Double-click to reset",
        });
        input.setAttribute("aria-label", name);
        out.id = id + "Text";
        out.setAttribute("for", id);
        label.append(name, out, input);
        panel.append(label);
        input.oninput = () => {
          history(id);
          cur().o[id] = +input.value;
          out.textContent = input.value;
          update();
        };
        input.ondblclick = () => {
          input.value = start;
          input.oninput();
        };
      }
  }
  function entry(file, id = ++uid) {
    return {
      id,
      file,
      name: file?.name || "Iris • Example",
      o: E.defaults(),
      g: { turn: 0, flip: false, crop: null, spots: [] },
    };
  }
  const snapshot = () => ({ roll: roll.map((r) => ({ ...r, g: clone(r.g), o: clone(r.o) })), idx });
  function history(key = "") {
    const now = performance.now();
    if (!key || group !== key || now - time > 450) {
      undo.push(snapshot());
      if (undo.length > 40) undo.shift();
    }
    group = key;
    time = now;
    redo = [];
  }
  function restore(a, b) {
    if (!a.length || locked) return;
    b.push(snapshot());
    ({ roll, idx } = a.pop());
    activate(idx);
  }
  function enabled() {
    const busy = locked || rendering || pending;
    box.classList.toggle("busy", busy);
    $("cancel").hidden = !locked;
    for (const el of all("button,input,select")) {
      el.disabled = locked ? el.id !== "cancel" : !ready;
    }
    if (locked) return;
    for (const id of ["open", "file", "demo", "clear", "expand"]) $(id).disabled = false;
    $("prev").disabled = idx === 0;
    $("next").disabled = idx >= roll.length - 1;
    $("remove").disabled = !roll.length;
    for (const b of all("#strip button")) b.disabled = false;
    $("undo").disabled = !undo.length;
    $("redo").disabled = !redo.length;
    for (const id of ["zip", "sync", "rollSettings"]) $(id).disabled = !ready || roll.length < 2;
    if (!ready) return;
    for (const id of ["download", "cloud", "saveOne", "zip", "lock"])
      if ($(id)) $(id).disabled = busy || !last || last.rev !== revision || (id === "zip" && roll.length < 2);
    $("clearDust").disabled = !cur().g.spots.length;
    $("ow").disabled = $("oh").disabled = $("resize").value === "original";
    for (const id of ["trim", "tail"]) $(id).disabled = !!(cur().o.base && cur().o.dense);
    $("lock").disabled ||= !!(cur().o.base && cur().o.dense);
  }
  function makeWorker() {
    const url = URL.createObjectURL(
      new Blob(
        [
          filmEngine.toString(),
          "\n",
          filmCodec.toString(),
          "\n(",
          filmWorker.toString(),
          ")(",
          JSON.stringify(root),
          ")",
        ],
        { type: "text/javascript" },
      ),
    );
    try {
      return new Worker(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  let rejectJob;
  function stop() {
    serial++;
    revision++;
    clearTimeout(timer);
    pending = rendering = locked = false;
    drag = null;
    worker?.terminate();
    worker = null;
    rejectJob?.(Error("Canceled"));
    rejectJob = null;
  }
  function rpc(r, action, props = {}) {
    worker ??= makeWorker();
    return new Promise((resolve, reject) => {
      rejectJob = reject;
      worker.onmessage = ({ data }) => {
        rejectJob = null;
        data.error ? reject(Error(data.error)) : resolve(data);
      };
      worker.onerror = () => {
        rejectJob = null;
        worker.terminate();
        worker = null;
        reject(Error("The worker stopped. Try a smaller file or reload."));
      };
      worker.postMessage({ file: r.file, id: r.id, o: r.o, g: r.g, action, ...props });
    });
  }
  function strip() {
    $("count").textContent = roll.length ? "Frame " + (idx + 1) + " of " + roll.length : "Film roll";
    $("strip").replaceChildren();
    roll.forEach((r, i) => {
      const b = document.createElement("button"),
        name = document.createElement("span"),
        c = document.createElement("canvas");
      c.width = 148;
      c.height = 94;
      const a = c.getContext("2d");
      if (r.thumb) a.drawImage(r.thumb, 0, 0);
      else {
        a.fillStyle = "#ccd9e5";
        a.font = "26px sans-serif";
        a.textAlign = "center";
        a.fillText(String(i + 1).padStart(2, "0"), 74, 58);
      }
      name.textContent = r.name;
      b.append(c, name);
      b.title = r.name;
      b.setAttribute("aria-label", "Frame " + (i + 1) + " " + r.name);
      b.setAttribute("aria-pressed", i === idx);
      b.onclick = () => {
        if (idx !== i) activate(i);
      };
      $("strip").append(b);
    });
    const active = $("strip").children[idx];
    if (active)
      $("strip").scrollLeft =
        active.offsetLeft - $("strip").offsetLeft - $("strip").clientWidth / 2 + active.offsetWidth / 2;
  }
  function clear() {
    stop();
    roll = [];
    idx = 0;
    undo = [];
    redo = [];
    last = null;
    ready = false;
    picker = "";
    strip();
    $("filename").textContent = "No scan open";
    $("levels").textContent = "";
    $("hist").getContext("2d").clearRect(0, 0, 800, 108);
    $("ring").hidden = true;
    for (const id of ["base", "dense"]) {
      $(id + "Value").textContent = "";
      $(id + "Color").style.background = "transparent";
    }
    say("Open a scan or try the example.");
    enabled();
    draw();
  }
  function open(files) {
    if (files && (!files.length || files.length > 36)) {
      say("Choose 1–36 scans at a time.", true);
      return;
    }
    clear();
    roll = files ? files.map((f) => entry(f)) : [entry(null)];
    view = "compare";
    $("split").value = files ? 50 : 35;
    tab = "film";
    activate(0);
  }
  async function activate(i) {
    stop();
    idx = i;
    group = "";
    ready = false;
    last = null;
    picker = "";
    resetZoom();
    strip();
    enabled();
    draw();
    $("ring").hidden = true;
    $("levels").textContent = "";
    $("hist").getContext("2d").clearRect(0, 0, 800, 108);
    const r = cur(),
      stamp = serial;
    $("filename").textContent = r.name;
    say("Opening " + r.name + "…");
    box.classList.add("busy");
    try {
      const meta = await rpc(r, "open");
      if (stamp !== serial) return;
      Object.assign(r, meta);
      if (Math.min(r.w, r.h) < 16) throw Error("Use a scan of at least 16 × 16 pixels.");
      r.g.crop ??= [0, 0, r.w, r.h];
      $("filename").textContent = r.name + " · " + r.w + " × " + r.h + " · " + r.format;
      ready = true;
      sync();
      update(0);
    } catch (e) {
      if (stamp === serial) {
        say(e.message, true);
        enabled();
      }
    }
  }
  function sync() {
    const { o, g } = cur();
    for (const [id] of Object.entries(E.controls)) {
      $(id).value = o[id];
      $(id + "Text").textContent = o[id];
    }
    $("mode").value = o.mode;
    $("endpoints").hidden = ["simple", "slide", "print"].includes(o.mode);
    ["cx", "cy", "cw", "ch"].forEach((id, i) => ($(id).value = g.crop[i]));
    $("mirror").setAttribute("aria-pressed", g.flip);
    $("dustCount").textContent = g.spots.length + " of 100 spots used";
    for (const b of all("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === view);
    for (const b of all("[data-tab]")) b.setAttribute("aria-pressed", b.dataset.tab === tab);
    for (const b of all("[data-panel]")) b.hidden = b.dataset.panel !== tab;
    for (const b of all("[data-picker]")) b.setAttribute("aria-pressed", b.dataset.picker === picker);
    $("splitRow").hidden = view !== "compare" || !!picker;
    $("rightBadge").hidden = $("splitRow").hidden;
    canvas.style.cursor = picker || tab === "frame" || tab === "dust" ? "crosshair" : "grab";
    $("ring").hidden = true;
    output();
    enabled();
  }
  function output() {
    const custom = $("resize").value === "custom",
      long = $("resize").value === "long",
      format = $("format").value;
    $("qualRow").hidden = !["webp", "jpg"].includes(format);
    $("qualityText").textContent = $("quality").value + "%";
    $("download").textContent =
      "Download " + (format === "png16" ? "PNG 16" : format === "tif" ? "TIFF" : format.toUpperCase());
    $("widthLabel").firstElementChild.textContent = long ? "Longest side (px)" : "Width (px)";
    $("heightLabel").hidden = long;
    if (!ready) return;
    if (!custom && !long) [$("ow").value, $("oh").value] = frameSize();
    try {
      $("outInfo").textContent =
        (dims() || frameSize()).join(" × ") + " px · " + $("format").selectedOptions[0].textContent;
    } catch (e) {
      $("outInfo").textContent = e.message;
    }
  }
  function dims() {
    const how = $("resize").value;
    if (how === "original") return null;
    let w = +$("ow").value,
      h = +$("oh").value;
    if (how === "long") {
      if (!Number.isInteger(w) || w < 16 || w > 16000)
        throw Error("Choose a long side between 16 and 16,000 px.");
      const s = frameSize(),
        z = Math.min(1, w / Math.max(...s));
      [w, h] = s.map((n) => Math.round(n * z));
    }
    E.valid(w, h);
    if (Math.min(w, h) < 16) throw Error("Keep both sides at least 16 pixels.");
    return [w, h];
  }
  function resetZoom() {
    actualSmall = false;
    zoom = 1;
    cx = cy = 0.5;
  }
  function area() {
    const [w, h] = size(),
      a = Math.max(1, Math.round(w / zoom)),
      b = Math.max(1, Math.round(h / zoom));
    const x = clamp(Math.round(cx * w - a / 2), 0, w - a),
      y = clamp(Math.round(cy * h - b / 2), 0, h - b);
    return [x, y, a, b];
  }
  function update(delay = 28) {
    if (!ready || locked) return;
    revision++;
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(pump, delay);
    enabled();
  }
  async function pump() {
    if (!ready || rendering || locked || !pending) return;
    pending = false;
    rendering = true;
    const rev = revision,
      stamp = serial;
    try {
      const result = await rpc(cur(), "render", {
        whole: whole(),
        region: area(),
        limit: Math.max(1400, Math.min(2400, Math.round(canvas.clientWidth * devicePixelRatio))),
        clips: view === "clip" && !picker,
      });
      if (stamp !== serial || rev !== revision) return;
      last = {
        ...result,
        rev,
        positive: surface(result.pixels, ...result.dims),
        scan: surface(result.before, ...result.dims),
      };
      figures();
      draw();
      hint();
    } catch (e) {
      if (stamp === serial && rev === revision) {
        last = null;
        draw();
        say(e.message, true);
      }
    } finally {
      if (stamp === serial) {
        rendering = false;
        enabled();
        if (pending) pump();
      }
    }
  }
  function surface(data, w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").putImageData(new ImageData(data, w, h), 0, 0);
    return c;
  }
  function hint() {
    if (picker) {
      say(
        {
          base: "Click clear, unexposed film on the scan.",
          dense: "Click a dense part of the scan that should print white.",
          neutral: "Click a neutral midtone in the positive.",
        }[picker] + " Esc cancels.",
      );
      return;
    }
    if (tab === "frame") {
      say("Drag a box to crop. Enable frame boundaries to preview the split.");
      return;
    }
    if (tab === "dust") {
      say("Click a dust spot to repair it. Drag to pan or use Ctrl / ⌘ Z to undo.");
      return;
    }
    if (view === "clip") {
      say("Red shows a clipped highlight channel. Blue shows a clipped shadow channel.");
      return;
    }
    if (cur().o.mode === "print") {
      say("Faded print stretches the scan’s color range and keeps the original polarity.");
      return;
    }
    if (last.auto.weak && ["color", "mono"].includes(cur().o.mode) && (!cur().o.base || !cur().o.dense)) {
      say("Little contrast in one or more channels. Check levels or sample the film manually.", true);
      return;
    }
    say(
      (view === "compare" ? "Drag to compare. " : "") +
        "Scroll over the photo to zoom. Double-click a slider to reset it.",
    );
  }
  function figures() {
    const { auto, hist, n, shadows, highlights, positive } = last;
    for (const id of ["base", "dense"]) {
      const v = cur().o[id] || auto[id],
        hex =
          "#" +
          v
            .map((n) =>
              Math.round(n * 255)
                .toString(16)
                .padStart(2, "0"),
            )
            .join("");
      $(id + "Color").style.background = hex;
      $(id + "Value").textContent = (cur().o[id] ? "Fixed " : "Auto ") + hex.toUpperCase();
    }
    const c = $("hist").getContext("2d");
    c.clearRect(0, 0, 800, 108);
    const peak = Math.max(1, ...hist.flatMap((a) => Array.from(a)));
    hist.forEach((a, i) => {
      c.strokeStyle = ["#cd484c", "#08895c", "#266bd0"][i];
      c.lineWidth = 2;
      c.beginPath();
      a.forEach((v, k) => c.lineTo(2 + k * 3.12, 106 - 100 * Math.sqrt(v / peak)));
      c.stroke();
    });
    const pct = (v) => ((100 * v) / Math.max(n, 1)).toFixed(1) + "%";
    $("levels").textContent = pct(shadows) + " low · " + pct(highlights) + " high";
    if (zoom === 1 && view !== "clip" && !whole()) {
      const c = $("strip").children[idx]?.querySelector("canvas");
      if (c) {
        const z = Math.min(c.width / positive.width, c.height / positive.height),
          w = positive.width * z,
          h = positive.height * z;
        const a = c.getContext("2d");
        a.clearRect(0, 0, c.width, c.height);
        a.drawImage(positive, (c.width - w) / 2, (c.height - h) / 2, w, h);
        cur().thumb = c;
      }
    }
  }
  function layout() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const [a, b] = last.dims,
      z = Math.min(actualSmall ? 1 : Infinity, w / a, h / b);
    return { x: (w - a * z) / 2, y: (h - b * z) / 2, w: a * z, h: b * z };
  }
  function fitScale() {
    const [w, h] = size();
    return Math.min(canvas.clientWidth / w, canvas.clientHeight / h);
  }
  function draw() {
    const dpr = Math.min(2, devicePixelRatio || 1),
      w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    $("badge").hidden = !last;
    $("rightBadge").hidden = !last || view !== "compare" || !!picker;
    if (!last || !ready) return;
    const b = layout(),
      which = picker ? (picker === "neutral" ? "positive" : "scan") : view;
    const xx = b.x + (b.w * +$("split").value) / 100;
    ctx.drawImage(which === "scan" ? last.scan : last.positive, b.x, b.y, b.w, b.h);
    if (which === "compare") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, xx - b.x, b.h);
      ctx.clip();
      ctx.clearRect(b.x, b.y, b.w, b.h);
      ctx.drawImage(last.scan, b.x, b.y, b.w, b.h);
      ctx.restore();
      ctx.fillStyle = "white";
      ctx.fillRect(xx - 1, b.y, 2, b.h);
      ctx.beginPath();
      ctx.arc(xx, h / 2, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#163350";
      ctx.fillRect(xx - 3, h / 2 - 5, 2, 10);
      ctx.fillRect(xx + 1, h / 2 - 5, 2, 10);
    }
    $("badge").textContent =
      { positive: "Positive", scan: "Scan", clip: "Clipping", compare: "Scan" }[which] +
      " · " +
      Math.round((b.w / last.area[2]) * 100) +
      "%";
    if (tab === "frame") {
      const geom = geometry();
      function project([x, y]) {
        const [a, t] = E.locate(0, 0, geom),
          [c, d] = E.locate(1, 0, geom),
          [u, v] = E.locate(0, 1, geom);
        return [
          b.x + (((x - a) * (c - a) + (y - t) * (d - t) - last.area[0]) * b.w) / last.area[2],
          b.y + (((x - a) * (u - a) + (y - t) * (v - t) - last.area[1]) * b.h) / last.area[3],
        ];
      }
      function guide([x, y, w, h], outer) {
        const [l, t, c, d] = E.rect(project([x, y]), project([x + w, y + h]));
        if (outer) {
          ctx.fillStyle = "#01122491";
          ctx.beginPath();
          ctx.rect(b.x, b.y, b.w, b.h);
          ctx.rect(l, t, c, d);
          ctx.fill("evenodd");
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 2;
        } else {
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = "#53ffe3";
          ctx.lineWidth = 1;
        }
        ctx.strokeRect(l, t, c, d);
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.clip();
      guide(drag?.box || cur().g.crop, true);
      if (!drag && $("guides").checked)
        try {
          for (const crop of parts()) guide(crop, false);
        } catch {}
      ctx.restore();
    }
  }
  function point(e, clip = false) {
    const r = canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top,
      b = layout();
    const u = (x - b.x) / b.w,
      v = (y - b.y) / b.h;
    if (!clip && (u < 0 || v < 0 || u > 1 || v > 1)) return null;
    const a = last.area,
      px = a[0] + clamp(u) * a[2],
      py = a[1] + clamp(v) * a[3];
    const raw = E.locate(px, py, geometry());
    return { x, y, u: clamp(u), v: clamp(v), px, py, raw };
  }
  function zoomTo(value, p, actual = false) {
    if (!ready || locked) return;
    const [w, h] = size(),
      old = area();
    zoom = clamp(value, 1, Math.max(4, Math.min(w, h) / 8, 1 / fitScale()));
    cx = p ? p.px / w + (0.5 - p.u) / zoom : (old[0] + old[2] / 2) / w;
    cy = p ? p.py / h + (0.5 - p.v) / zoom : (old[1] + old[3] / 2) / h;
    if (zoom === 1) resetZoom();
    actualSmall = actual && value < 1;
    update(0);
  }
  function pan(dx, dy) {
    const [w, h] = size(),
      a = area();
    cx = clamp((a[0] + a[2] / 2 + dx) / w, a[2] / (2 * w), 1 - a[2] / (2 * w));
    cy = clamp((a[1] + a[3] / 2 + dy) / h, a[3] / (2 * h), 1 - a[3] / (2 * h));
    update(0);
  }
  canvas.onwheel = (e) => {
    if (!last || locked) return;
    e.preventDefault();
    zoomTo(zoom * Math.exp(-clamp(e.deltaY, -150, 150) * 0.003), point(e, true));
  };
  canvas.onpointerdown = (e) => {
    if (!last || locked || drag || e.button !== 0 || last.rev !== revision) return;
    const p = point(e);
    if (!p) return;
    const type = picker
      ? "pick"
      : tab === "frame"
        ? "crop"
        : tab === "dust"
          ? "dust"
          : view === "compare" && (zoom === 1 || Math.abs(p.u - $("split").value / 100) * layout().w < 22)
            ? "slider"
            : "pan";
    drag = { ...p, type, id: e.pointerId, previous: p };
    canvas.setPointerCapture(e.pointerId);
    if (type === "slider") {
      $("split").value = 100 * p.u;
      draw();
    }
  };
  canvas.onpointermove = (e) => {
    if (!last || locked) return;
    const p = point(e, true),
      b = layout();
    if (tab === "dust") {
      const r = ($("radius").value * b.w) / last.area[2],
        el = $("ring");
      el.hidden = false;
      Object.assign(el.style, {
        top: p.y + "px",
        left: p.x + "px",
        width: 2 * r + "px",
        height: 2 * r + "px",
      });
    }
    if (!drag || drag.id !== e.pointerId) return;
    const prev = drag.previous;
    if (drag.type === "dust" && Math.hypot(drag.x - p.x, drag.y - p.y) > 4) drag.type = "pan";
    if (drag.type === "pan" && zoom > 1)
      pan(((prev.x - p.x) * last.area[2]) / b.w, ((prev.y - p.y) * last.area[3]) / b.h);
    if (drag.type === "slider") {
      $("split").value = 100 * p.u;
      draw();
    }
    if (drag.type === "crop") {
      drag.box = E.rect(drag.raw, p.raw);
      draw();
    }
    drag.previous = p;
  };
  canvas.onpointercancel = () => {
    drag = null;
    draw();
  };
  canvas.onpointerleave = () => ($("ring").hidden = true);
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId || !last) return;
    const p = point(e, true),
      type = drag.type,
      start = drag.raw;
    drag = null;
    const pair = [clamp(Math.floor(p.raw[0]), 0, cur().w - 1), clamp(Math.floor(p.raw[1]), 0, cur().h - 1)];
    if (type === "pick") probe(pair);
    if (type === "dust") {
      if (cur().g.spots.length >= 100) {
        say("This frame already has 100 repairs.", true);
        return;
      }
      history();
      cur().g.spots.push([...pair, +$("radius").value]);
      sync();
      update(0);
    }
    if (type === "crop") crop(E.rect(start, p.raw));
  };
  async function probe(point) {
    if (!picker || rendering || pending || locked) return;
    const stamp = serial;
    locked = true;
    enabled();
    try {
      const result = await rpc(cur(), "sample", { picker, point });
      if (stamp !== serial) return;
      history();
      if (picker === "neutral") {
        cur().o.gain = result.gain;
        cur().o.warmth = cur().o.tint = 0;
      } else cur().o[picker] = result.rgb;
      picker = "";
      sync();
    } catch (e) {
      if (stamp === serial) say(e.message + " Esc cancels.", true);
    } finally {
      if (stamp === serial) {
        locked = false;
        enabled();
        if (!picker) update(0);
      }
    }
  }
  function crop(rect) {
    const [x, y, w, h] = rect;
    if (
      !rect.every(Number.isInteger) ||
      x < 0 ||
      y < 0 ||
      w < 16 ||
      h < 16 ||
      x + w > cur().w ||
      y + h > cur().h
    ) {
      say("Keep the box inside the scan and at least 16 × 16 px.", true);
      sync();
      draw();
      return;
    }
    history();
    cur().g.crop = rect;
    sync();
    update(0);
  }
  function parts() {
    return E.split(cur().g, +$("parts").value, $("axis").value, +$("gap").value);
  }
  function divide(copy) {
    try {
      const r = cur(),
        crops = copy ? [r.g.crop, r.g.crop] : parts();
      if (roll.length + crops.length - 1 > 36) throw Error("A roll holds up to 36 frames.");
      history();
      // Give every split frame a preview immediately, without opening extra RAW decoders.
      const preview = (i) => {
        if (copy) return r.thumb;
        if (!last || last.rev !== revision || zoom !== 1 || view === "clip") return null;
        const source = last.positive,
          xAxis = $("axis").value === "x";
        const [w, h] = size(),
          [sw, sh] = frameSize();
        const [l, t, cw, ch] = r.g.crop,
          [a, b] = E.locate(0, 0, geometry());
        const ox =
          r.g.turn % 2
            ? Math.min(Math.abs(t - b), Math.abs(t + ch - b))
            : Math.min(Math.abs(l - a), Math.abs(l + cw - a));
        const oy =
          r.g.turn % 2
            ? Math.min(Math.abs(l - a), Math.abs(l + cw - a))
            : Math.min(Math.abs(t - b), Math.abs(t + ch - b));
        const gap = +$("gap").value,
          step = ((xAxis ? sw : sh) + gap) / crops.length;
        const x = ox + (xAxis ? i * step : 0),
          y = oy + (xAxis ? 0 : i * step),
          [ww, hh] = E.size(crops[i], r.g.turn);
        const out = document.createElement("canvas");
        out.width = 148;
        out.height = 94;
        const scale = Math.min(148 / ww, 94 / hh);
        out
          .getContext("2d")
          .drawImage(
            source,
            (x * source.width) / w,
            (y * source.height) / h,
            (ww * source.width) / w,
            (hh * source.height) / h,
            (148 - ww * scale) / 2,
            (94 - hh * scale) / 2,
            ww * scale,
            hh * scale,
          );
        return out;
      };
      roll.splice(
        idx,
        1,
        ...crops.map((crop, i) => ({
          ...r,
          name: r.name + " · " + (i + 1),
          o: clone(r.o),
          g: { ...clone(r.g), crop: crop.slice() },
          thumb: preview(i),
        })),
      );
      tab = "film";
      view = "positive";
      activate(copy ? idx + 1 : idx);
    } catch (e) {
      say(e.message, true);
    }
  }
  function panel(next) {
    const wasWhole = whole();
    picker = "";
    tab = next;
    if (wasWhole !== whole()) resetZoom();
    if (tab === "dust" || tab === "frame") view = "positive";
    sync();
    update(0);
  }
  function setView(v) {
    const reset = whole() && tab !== "frame";
    picker = "";
    view = v;
    if (reset) resetZoom();
    sync();
    update(0);
  }
  function look(data) {
    history();
    Object.assign(cur().o, data);
    sync();
    update(0);
  }
  function applyRoll() {
    history();
    const o = cur().o;
    roll.forEach((r) => {
      r.o = clone(o);
      r.thumb = null;
    });
    strip();
    enabled();
    say("Conversion settings applied to " + roll.length + " frames. Undo restores individual edits.");
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  async function save(target) {
    if (!ready || locked || rendering || pending || last?.rev !== revision) return;
    const fmt = $("format").value,
      ext = fmt === "png16" ? "png" : fmt;
    const zip = target === "zip" ? new JSZip() : null,
      stamp = serial;
    locked = true;
    enabled();
    let bytes = 0,
      position = idx;
    try {
      for (const i of zip ? roll.keys() : [idx]) {
        position = i;
        const r = roll[i];
        say("Rendering " + (i + 1) + " / " + roll.length + " · " + r.name);
        const stem = (r.file?.name || "iris")
          .replace(/\.[^.]*$/, "")
          .replace(/[^\p{L}\p{N} _-]/gu, "_")
          .slice(0, 90);
        const name = String(i + 1).padStart(2, "0") + "-" + stem + "-positive." + ext;
        const { blob } = await rpc(r, "save", {
          format: fmt,
          quality: +$("quality").value,
          dims: dimsFor(r),
        });
        if (stamp !== serial) return;
        if (zip) {
          bytes += blob.size;
          if (bytes > 192000000)
            throw Error("ZIP would exceed 192 MB. Use smaller groups, JPEG or a shorter long side.");
          zip.file(name, blob);
        } else if (target === "cloud") {
          if (!window.PZCCloudSave) throw Error("Cloud is unavailable. Download a local copy.");
          $("cancel").hidden = true;
          await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Film Negative Lab" });
          say("Cloud save completed.");
        } else {
          download(blob, name);
          say(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
        }
      }
      if (zip) {
        const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
        if (stamp !== serial) return;
        download(blob, "photozone-film-roll.zip");
        say("Saved " + roll.length + " positives in a ZIP.");
      }
    } catch (e) {
      if (stamp === serial) say((zip ? "Frame " + (position + 1) + " · " : "") + e.message, true);
    } finally {
      if (stamp === serial) {
        locked = false;
        enabled();
      }
    }
  }
  function dimsFor(r) {
    if ($("resize").value !== "long" || r === cur()) return dims();
    return { long: +$("ow").value };
  }
  initControls();
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (files.length) open(files);
  };
  $("demo").onclick = () => open();
  $("clear").onclick = clear;
  $("undo").onclick = () => restore(undo, redo);
  $("redo").onclick = () => restore(redo, undo);
  $("prev").onclick = () => activate(idx - 1);
  $("next").onclick = () => activate(idx + 1);
  $("remove").onclick = () => {
    if (roll.length <= 1) return clear();
    history();
    roll.splice(idx, 1);
    activate(Math.min(idx, roll.length - 1));
  };
  $("reset").onclick = () => {
    history();
    const r = cur();
    r.o = E.defaults();
    r.g = { turn: 0, flip: false, crop: [0, 0, r.w, r.h], spots: [] };
    tab = "film";
    view = "compare";
    picker = "";
    resetZoom();
    sync();
    update(0);
  };
  $("fit").onclick = () => zoomTo(1);
  $("minus").onclick = () => zoomTo(zoom / 1.5);
  $("plus").onclick = () => zoomTo(zoom * 1.5);
  $("actual").onclick = () => zoomTo(1 / fitScale(), null, true);
  $("expand").onclick = () => {
    $("expand").textContent = box.classList.toggle("lg-expanded") ? "Exit" : "Expand";
    draw();
  };
  $("split").oninput = draw;
  for (const b of all("[data-view]")) b.onclick = () => setView(b.dataset.view);
  for (const b of all("[data-tab]")) b.onclick = () => panel(b.dataset.tab);
  for (const b of all("[data-picker]"))
    b.onclick = () => {
      picker = picker === b.dataset.picker ? "" : b.dataset.picker;
      sync();
      update(0);
    };
  $("mode").onchange = (e) => {
    picker = "";
    look({ mode: e.target.value });
  };
  $("auto").onclick = () => {
    picker = "";
    look({ base: null, dense: null });
  };
  $("lock").onclick = () =>
    look({ base: cur().o.base || last.auto.base, dense: cur().o.dense || last.auto.dense });
  $("wbReset").onclick = () => look({ gain: [1, 1, 1] });
  $("sync").onclick = $("rollSettings").onclick = applyRoll;
  $("saveProfile").onclick = () =>
    download(
      new Blob([JSON.stringify({ version: 1, ...cur().o }, null, 2)], { type: "application/json" }),
      "film-calibration.json",
    );
  $("readProfile").onclick = () => $("profile").click();
  $("profile").onchange = async (e) => {
    const file = e.target.files[0],
      stamp = serial;
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 16000) throw Error("Choose a small calibration file.");
      const o = E.profile(JSON.parse(await file.text()));
      if (stamp === serial && !locked) {
        picker = "";
        look(o);
      }
    } catch {
      say("This is not a valid Film Negative Lab settings file.", true);
    }
  };
  for (const b of all("[data-look]"))
    b.onclick = () => {
      const { mode, base, dense, gain, trim, tail } = cur().o;
      look({
        ...E.defaults(),
        mode,
        base,
        dense,
        gain,
        trim,
        tail,
        ...({
          soft: { contrast: -15, fade: 4, sat: 90, lift: 8 },
          warm: { warmth: 36, shadow: 14, fade: 2 },
          bold: { contrast: 28, sat: 115, curve: 10 },
        }[b.dataset.look] || {}),
      });
    };
  for (const id of ["cx", "cy", "cw", "ch"])
    $(id).onchange = () => crop(["cx", "cy", "cw", "ch"].map((k) => +$(k).value));
  $("uncrop").onclick = () => crop([0, 0, cur().w, cur().h]);
  for (const id of ["parts", "gap", "axis", "guides"])
    $(id).oninput = () => {
      if (id !== "guides") $("guides").checked = true;
      draw();
    };
  $("divide").onclick = () => divide(false);
  $("duplicate").onclick = () => divide(true);
  for (const id of ["left", "right", "mirror"])
    $(id).onclick = () => {
      history();
      const g = cur().g;
      if (id === "mirror") g.flip = !g.flip;
      else g.turn = (g.turn + ((id === "right") !== g.flip ? 1 : 3)) % 4;
      resetZoom();
      sync();
      update(0);
    };
  $("doneCrop").onclick = $("doneDust").onclick = () => panel("film");
  $("radius").oninput = () => ($("sizeText").textContent = $("radius").value + " px");
  $("clearDust").onclick = () => {
    history();
    cur().g.spots = [];
    sync();
    update(0);
  };
  for (const id of ["ow", "oh", "quality", "format"]) $(id).oninput = output;
  $("resize").onchange = () => {
    if ($("resize").value === "long") $("ow").value = Math.max(...frameSize());
    else [$("ow").value, $("oh").value] = frameSize();
    output();
    enabled();
  };
  $("download").onclick = $("saveOne").onclick = () => save("download");
  if ($("cloud")) $("cloud").onclick = () => save("cloud");
  $("zip").onclick = () => save("zip");
  $("cancel").onclick = () => {
    activate(idx);
  };
  box.ondragover = (e) => e.preventDefault();
  box.ondrop = (e) => {
    e.preventDefault();
    if (!locked && e.dataTransfer.files.length) open([...e.dataTransfer.files]);
  };
  document.addEventListener("keydown", (e) => {
    if (locked) return;
    if (e.key === "Escape") {
      if (picker) return panel("film");
      if (box.classList.contains("lg-expanded")) $("expand").click();
    }
    if (!ready || e.target.matches("input,textarea,select,[contenteditable]")) return;
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === "z" &&
      (box.contains(e.target) || e.target === document.body)
    ) {
      e.preventDefault();
      $(e.shiftKey ? "redo" : "undo").click();
    }
    if (e.target === canvas) {
      if (e.key === "+" || e.key === "=") $("plus").click();
      if (e.key === "-") $("minus").click();
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        pan(
          32 * ((e.key === "ArrowRight") - (e.key === "ArrowLeft")),
          32 * ((e.key === "ArrowDown") - (e.key === "ArrowUp")),
        );
      }
    }
  });
  new ResizeObserver(draw).observe(canvas);
  open();
})();
