(() => {
  "use strict";
  const root = document.getElementById("lm"),
    $ = (k) => root.querySelector("#lm-" + k),
    many = (s) => root.querySelectorAll(s);
  const E = dustEngine(),
    { clamp } = E,
    cv = $("canvas"),
    ctx = cv.getContext("2d");
  const base = new URL("../", document.currentScript.src).href;
  const url = URL.createObjectURL(
    new Blob(
      [
        [dustEngine, focusEngine, focusCodec, dustWorker].map((fn) => fn.toString()).join("\n"),
        "\ndustWorker(" + JSON.stringify(base) + ")",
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
      $("scanning").value = $("progress").value = (part + d.progress) / parts;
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
    busy = false,
    rendering = false;
  let view = "split",
    tab = "find",
    tool = "pan",
    split = 0.5,
    zoom = 1,
    panX = 0,
    panY = 0,
    drag,
    point;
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
  let manualShared = false,
    spots = [],
    selected = -1,
    prefs = { ...E.defaults, r: 0.015 },
    ignored = new Set(),
    mode = "single",
    queue = [],
    pos = 0,
    reference = "",
    groups = {};
  const active = (i = index) => spots.filter((p) => p.scope === -1 || p.scope === i);
  const current = () => spots[selected] || null;
  const short = () => Math.min(source.w, source.h);
  const pixels = (p) => Math.max(1, Math.round(p.r * short()));
  const samples = (p) => p?.method === "heal" || p?.method === "clone";
  const isNear = (a, b) => E.distance(a, b, source.w, source.h) < 0.75 * Math.max(a.r, b.r) * short();
  const copy = () => structuredClone({ spots, selected });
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
  function record(k = "") {
    const now = Date.now();
    if (!k || key !== k || now - lastTime > 650) {
      history.push(copy());
      if (history.length > 50) history.shift();
    }
    key = k;
    lastTime = now;
    future = [];
  }

  function restore(from, to) {
    if (!from.length || busy) return;
    to.push(copy());
    ({ spots, selected } = from.pop());
    if (!active().includes(current())) selected = -1;
    key = "";
    tool = "pan";
    point = null;
    sync();
    refresh();
    tell("Repairs restored.");
  }
  function actionState() {
    root.setAttribute("aria-busy", String(busy));
    for (const b of many("button,input,select")) b.disabled = busy || !source;
    $("example").disabled = $("open").disabled = $("file").disabled = busy;
    if (!source) return;
    const p = current(),
      all = active();
    $("undo").disabled = busy || !history.length;
    $("redo").disabled = busy || !future.length;
    $("prev").disabled = busy || !index;
    $("next").disabled = busy || index >= files.length - 1;
    $("detailScan").disabled = busy || Math.max(source.w, source.h) <= 1550 || source.detailed;
    $("detailScan").hidden = Math.max(source.w, source.h) <= 1550;
    $("scan").disabled = $("recur").disabled = busy || files.length < 2;
    for (const k of ["source", "auto"]) $(k).disabled = busy || !samples(p);
    root.querySelector('[data-tool="sample"]').disabled = busy || !samples(p);
    for (const k of ["locate", "skip", "approve", "approveAll", "previous", "forward"])
      $(k).disabled = busy || !queue.length;
    for (const k of ["beforeSpot", "afterSpot", "saveProfile", "maskFile"])
      $(k).disabled = busy || !all.length;
    $("delete").disabled = busy || !p;
    $("removeLocal").disabled = busy || !spots.some((q) => q.scope === index);
    $("removeShared").disabled = busy || !spots.some((q) => q.scope === -1);
    $("mode").querySelector('[value="set"]').disabled = files.length < 2;
  }
  function lock(yes, text) {
    busy = yes;
    actionState();
    if (text) tell(text);
    $("wait").hidden = !yes;
    set("wait", yes ? text || "Processing…" : "Rendering…");
  }

  function range(k, v) {
    const el = $(k);
    el.value = v;
    set(k + "Out", el.value + el.dataset.unit);
    el.style.setProperty("--pct", (100 * (el.value - el.min)) / (el.max - el.min) + "%");
  }
  const hints = {
    heal: "Blend a clean patch into the surrounding color. Check edges near detailed subjects.",
    lift: "Brighten concentric rings while keeping the original texture. Best for soft shadows on even light.",
    smooth: "Interpolate across the spot from the surrounding edges. Best for plain backgrounds.",
    clone: "Copy a nearby patch without changing its color. Pick a source to match detail.",
  };
  function review() {
    const all = active(),
      list = groups[mode] || [];
    queue = list.filter(
      (p) => p.score >= +$("score").value && !ignored.has(p) && !all.some((q) => isNear(p, q)),
    );
    pos = clamp(pos, 0, Math.max(queue.length - 1, 0));
    const p = queue[pos];
    set("queue", p ? "Spot " + (pos + 1) + " of " + queue.length : "Spot review");
    set("found", queue.length);
    set("repairs", all.length);
    if (!all.length && tab === "review")
      set("items", "Choose Add spot or approve a suggestion in Find to start.");
    set(
      "origin",
      mode === "single"
        ? source.detailed
          ? "Fine scan complete. Includes full-resolution marks on this photo."
          : Math.max(source.w, source.h) > 1550
            ? "Quick scan complete. Use Scan fine detail for smaller marks at full resolution."
            : "Scanned on open. For a set, open up to 16 matching photos together."
        : mode === "set"
          ? "Repeated in at least two frames. Repairs here apply to the set."
          : "Reference · " + reference + " · Repairs here apply to the set.",
    );
    $("preview").hidden = !p;
    $("restore").hidden = !ignored.size;
    $("approveAll").textContent = "Repair listed (" + queue.length + ")";
    if (!p) {
      set(
        "info",
        !files.length && spots.length === 6
          ? "Six example repairs are ready. Choose Reset to try detection or Review to edit each repair."
          : list.length
            ? "No more suggestions at this score. Try Dust view or lower the score."
            : "No matches found. Use Dust view to check manually.",
      );
      return;
    }
    set(
      "info",
      "Score " +
        Math.floor(p.score) +
        " / 100 · radius " +
        pixels(p) +
        " px" +
        (p.hits ? " · " + p.hits + " frames" : ""),
    );
    const g = $("detailView").getContext("2d"),
      c = source.canvas;
    const f = 56 / Math.max(1, p.r * Math.min(c.width, c.height));
    g.fillStyle = "#132333";
    g.fillRect(0, 0, 540, 214);
    g.drawImage(c, 270 - p.x * c.width * f, 107 - p.y * c.height * f, c.width * f, c.height * f);
    ring(g, 270, 107, 56, "#ffcb61", 3);
  }
  function sync() {
    for (const el of many("[data-view]")) press(el, el.dataset.view === view);
    for (const el of many("[data-tab]")) press(el, el.dataset.tab === tab);
    for (const el of many("[data-tool]")) press(el, el.dataset.tool === tool);
    for (const el of many("[data-panel]")) el.hidden = el.dataset.panel !== tab;
    cv.style.cursor = tool === "pan" ? "grab" : "crosshair";
    $("current").value = index;
    for (const el of many("[data-file]")) press(el, +el.dataset.file === index);
    set("count", index + 1 + " / " + files.length);
    if (!source) {
      actionState();
      return;
    }
    const p = current(),
      v = p || prefs,
      all = active();
    $("mode").value = mode;
    $("method").value = v.method;
    set("help", hints[v.method]);
    set("active", p ? "Repair " + (all.indexOf(p) + 1) + " of " + all.length : "New repair");
    $("radius").max = Math.max(1, Math.floor(short() * 0.12));
    range("radius", pixels(v));
    for (const k of ["feather", "strength"]) range(k, v[k]);
    $("shared").checked = p ? p.scope === -1 : manualShared;
    set(
      "donor",
      samples(p)
        ? p.donor
          ? "Custom source. Switch to Auto source for a new match."
          : "Automatic. Choose Pick source to sample a clean area."
        : "Select a Heal or Clone repair to choose a source.",
    );
    if (tab === "review") {
      $("items").replaceChildren(
        ...all.map((q, i) => {
          const el = document.createElement("button");
          el.textContent =
            i + 1 + " · " + q.method + " · " + pixels(q) + " px · " + (q.scope === -1 ? "Shared" : "Local");
          press(el, p === q);
          el.onclick = () => selectSpot(q, true);
          return el;
        }),
      );
    }
    review();
    actionState();
    schedule();
  }
  function edit(k, value) {
    const p = current();
    if (p) record(k + "-" + selected);
    if (k === "scope") {
      if (p) p.scope = value;
      else manualShared = value === -1;
    } else {
      prefs[k] = value;
      if (p) {
        p[k] = value;
        if (k === "method" && !samples(p)) p.donor = null;
      }
    }
    if (tool === "sample" && !samples(p)) tool = "pan";
    if (p && ["dust", "original"].includes(view)) view = "result";
    sync();
    if (p) refresh(true);
  }
  for (const k of ["radius", "strength", "feather", "gain", "score"]) {
    const el = $(k);
    el.oninput = () => {
      range(k, el.value);
      if (k === "gain") {
        view = "dust";
        sync();
        refresh(true);
        return;
      }
      if (k === "score") {
        pos = 0;
        sync();
        return;
      }
      edit(k === "radius" ? "r" : k, k === "radius" ? +el.value / short() : +el.value);
    };
    el.ondblclick = () => {
      el.value = k === "radius" ? Math.round(short() * 0.015) : el.defaultValue;
      el.oninput();
    };
    range(k, el.value);
  }
  $("method").onchange = () => edit("method", $("method").value);
  $("shared").onchange = () => edit("scope", $("shared").checked ? -1 : index);
  $("pins").onchange = schedule;
  $("split").oninput = () => {
    split = +$("split").value / 100;
    if (view !== "split") changeView("split");
    schedule();
  };
  function ring(g, x, y, r, color, line = 1.75) {
    g.save();
    g.beginPath();
    g.arc(x, y, Math.max(5, r), 0, 2 * Math.PI);
    g.lineWidth = line;
    g.shadowColor = "#121f2c";
    g.shadowBlur = 3;
    g.strokeStyle = color;
    g.stroke();
    g.restore();
  }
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
    const [, , rw, rh] = region || [0, 0, W, H];
    if (region && Math.abs(a - W) < 0.001) for (let i = 0; i < 4; i++) region[i] = Math.round(region[i]);
    const k = Math.min(1, (draft ? 720 : region ? Math.max(w, h, 1570) : 1570) / Math.max(rw, rh));
    return { region, width: Math.max(1, Math.round(rw * k)), height: Math.max(1, Math.round(rh * k)) };
  }
  async function render() {
    if (rendering || !source || revision === displayed) return;
    rendering = true;
    const id = revision,
      current = source,
      mode = ["dust", "changes", "mask"].includes(view) ? view : "result";
    const delay = setTimeout(() => {
      $("wait").hidden = false;
    }, 240);
    try {
      const v = await ask("render", { spots: active(), gain: +$("gain").value, view: mode, ...renderBox() });
      if (current !== source) return;
      const { width, height, region } = v;
      last = {
        mode,
        donors: v.donors,
        region,
        corrected: surface(v.src, width, height),
        raw: v.original ? surface(v.original, width, height) : null,
      };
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
        {
          result: "Repaired",
          original: "Original",
          dust: "Dust · original",
          changes: "Changes ×5",
          mask: "Repair mask",
        }[view],
        12,
        12,
      );

    $("split").value = split * 100;
    const pins = $("pins").checked,
      all = active();
    function pin(p, color) {
      ring(ctx, x + p.x * a, y + p.y * b, p.r * Math.min(a, b), color);
    }
    if (tab === "find" && (pins || view === "dust")) {
      for (const p of queue) pin(p, p === queue[pos] ? "#ffb73b" : "#ffdb8c99");
    }
    if (pins) {
      for (const p of all) pin(p, p === current() ? "#7affdb" : "#38e2beaa");
      const p = current(),
        donor = p?.donor || last?.donors?.[all.indexOf(p)];
      if (samples(p) && donor && tab === "edit") {
        ctx.save();
        ctx.strokeStyle = "#63c6ff";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x + a * p.x, y + b * p.y);
        ctx.lineTo(x + a * donor.x, y + b * donor.y);
        ctx.stroke();
        ctx.restore();
        pin({ ...donor, r: p.r }, "#63c6ff");
      }
    }
    if (point && tool !== "pan" && !drag)
      ring(ctx, ...point, (tool === "add" ? prefs : current() || prefs).r * Math.min(a, b), "#fff");
    set("fit", zoom === 1 ? "Fit" : "Fit · " + Math.round(100 * s) + "%");
    press($("actual"), Math.abs(s - 1) < 0.001);
    set("probe", W + " × " + H + " px");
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
    point = null;
    sync();
    refresh();
    tell(
      {
        dust: "Dark marks in the original appear bright. Adjust contrast in Find.",
        changes: "Difference from the original amplified 5×.",
        mask: "White marks show where repairs apply.",
        split: "Drag the divider to compare. Scroll to zoom.",
        original: "Original photo with no repairs.",
        result: "Repaired photo. Choose Add spot for a manual repair.",
      }[v],
    );
  }
  function locate(p) {
    const { w, h } = mapping();
    zoom = clamp(Math.min(w, h) / Math.max(1, 10 * pixels(p)) / (mapping().s / zoom), 1, 128);
    const { a, b } = mapping();
    panX = (0.5 - p.x) * a;
    panY = (0.5 - p.y) * b;
    last = null;
    $("pins").checked = true;
    schedule();
    refresh();
  }
  function selectSpot(p, focus = false) {
    selected = spots.indexOf(p);
    tab = "edit";
    tool = "pan";
    view = "result";
    $("pins").checked = true;
    key = "";
    if (focus) locate(p);
    sync();
    refresh();
    tell("Drag the green ring to move the repair.");
  }
  function chooseTool(k) {
    point = null;
    tool = k;
    if (k === "add") {
      if (current())
        prefs = {
          ...E.defaults,
          ...Object.fromEntries(["method", "r", "strength", "feather"].map((key) => [key, current()[key]])),
        };
      selected = -1;
      tab = "edit";
      $("pins").checked = true;
      if (view !== "dust") view = "result";
      tell("Click a mark or drag to position the repair. Use the radius control to adjust its size.");
    } else if (k === "sample") {
      tab = "edit";
      view = "original";
      $("pins").checked = true;
      tell("Click the center of a clean patch to use as the source.");
    } else tell("Scroll to zoom or drag to pan. Turn on pins to move a spot.");
    sync();
    refresh();
  }
  for (const el of many("[data-tab]"))
    el.onclick = () => {
      tab = el.dataset.tab;
      tool = "pan";
      point = null;
      if (tab === "review" || tab === "edit") $("pins").checked = true;
      sync();
    };
  for (const el of many("[data-view]")) el.onclick = () => changeView(el.dataset.view);
  for (const el of many("[data-tool]")) el.onclick = () => chooseTool(el.dataset.tool);
  function limit(n) {
    if (spots.length + n > 160) {
      tell("Up to 160 repairs in one project. Remove a repair or accept fewer spots.", true);
      return true;
    }
    return false;
  }
  function accept(list) {
    if (!list.length || limit(list.length)) return;
    record();
    for (const { x, y, r } of list) spots.push({ ...prefs, x, y, r, scope: mode === "single" ? index : -1 });
    selected = spots.length - 1;
    tool = "pan";
    view = "result";
    $("pins").checked = false;
    sync();
    refresh();
    tell(
      "Applied " +
        list.length +
        " " +
        (mode === "single" ? "local" : "shared") +
        " repairs. Check at 100% or undo.",
    );
  }
  function discard(test) {
    record();
    spots = spots.filter((p) => !test(p));
    selected = -1;
    tool = "pan";
    sync();
    refresh();
    tell("Repairs removed. Undo to restore.");
  }
  function cycle(i) {
    const list = active();
    if (list.length)
      selectSpot(list[(list.length + Math.max(0, list.indexOf(current())) + i) % list.length], true);
  }
  function cycleCandidate(i = 0) {
    if (!queue.length) return;
    pos = (pos + queue.length + i) % queue.length;
    view = "original";
    tool = "pan";
    locate(queue[pos]);
    sync();
    tell("Gold ring · inspect this mark before approving.");
  }
  click("locate", () => cycleCandidate());
  click("previous", () => cycleCandidate(-1));
  click("forward", () => cycleCandidate(1));
  click("beforeSpot", () => cycle(-1));
  click("afterSpot", () => cycle(1));
  click("skip", () => {
    ignored.add(queue[pos]);
    sync();
    if (zoom > 1 && queue.length) cycleCandidate();
  });
  click("restore", () => {
    ignored.clear();
    sync();
  });
  click("approve", () => accept([queue[pos]]));
  click("approveAll", () => accept(queue));
  click("inspect", () => {
    tab = "find";
    $("pins").checked = true;
    changeView("dust");
  });
  click("new", () => chooseTool("add"));
  click("source", () => chooseTool("sample"));
  click("auto", () => {
    record();
    current().donor = null;
    changeView("result");
  });
  click("delete", () => discard((p) => p === current()));
  click("removeLocal", () => discard((p) => p.scope === index));
  click("removeShared", () => discard((p) => p.scope === -1));
  click("reset", () => {
    record();
    spots = [];
    selected = -1;
    prefs = { ...E.defaults, r: 0.015 };
    ignored.clear();
    manualShared = false;
    mode = "single";
    pos = 0;
    split = 0.5;
    tab = "find";
    $("pins").checked = false;
    $("shared").checked = false;
    range("score", 70);
    range("gain", 6);
    changeView("split");
    fit();
    tell("All repairs cleared. Undo to restore.");
  });
  function useList(name) {
    mode = name;
    tab = "find";
    pos = 0;
    fit();
    $("pins").checked = true;
    changeView("dust");
    tell("Review the gold rings. Only approved repairs will be applied.");
  }
  async function scan(file) {
    lock(true, file ? "Scanning reference…" : "Finding repeated marks…");
    const bar = $("scanning");
    bar.hidden = !!file;
    bar.value = 0;
    part = 0;
    parts = 1;
    try {
      const result = await ask("scan", { files, index, file });
      const name = file ? "ref" : "set";
      groups[name] = result.spots;
      if (file) reference = file.name;
      useList(name);
    } finally {
      bar.hidden = true;
      lock(false);
    }
  }
  click("detailScan", async () => {
    lock(true, "Checking fine detail…");
    const bar = $("scanning");
    bar.hidden = false;
    bar.value = 0;
    part = 0;
    parts = 1;
    try {
      const { spots: list } = await ask("detail", {});
      const blocked = groups.single.filter((p) => ignored.has(p));
      for (const p of groups.single) ignored.delete(p);
      for (const p of list) if (blocked.some((q) => isNear(p, q))) ignored.add(p);
      source.detailed = true;
      groups.single = list;
      useList("single");
    } finally {
      bar.hidden = true;
      lock(false);
    }
  });
  click("scan", () => scan());
  click("recur", () => scan());
  click("ref", () => $("flat").click());
  $("flat").onchange = safe(async () => {
    const file = $("flat").files[0];
    $("flat").value = "";
    if (file) await scan(file);
  });
  $("mode").onchange = safe(() => {
    const next = $("mode").value;
    $("mode").value = mode;
    if (!groups[next]) return $(next === "set" ? "scan" : "ref").click();
    useList(next);
  });
  cv.onpointerdown = (e) => {
    if (!source || busy || drag || e.button > 1 || !e.isPrimary) return;
    const [u, v] = coords(e),
      [x, y] = point;
    cv.focus({ preventScroll: true });
    cv.setPointerCapture(e.pointerId);
    if (e.button === 0 && u >= 0 && u <= 1 && v >= 0 && v <= 1) {
      if (tool === "sample" && current()) {
        record();
        current().donor = { x: u, y: v };
        changeView("result");
        tell("Custom source applied.");
        return;
      }
      if (
        $("pins").checked &&
        tool === "pan" &&
        (view !== "split" || Math.abs(x - cv.clientWidth * split) > 20)
      ) {
        const dist = (p) => E.distance(p, { x: u, y: v }, source.w, source.h) * mapping().s;
        const hit = (list) =>
          list
            .filter((p) => dist(p) <= Math.max(9, pixels(p) * mapping().s))
            .sort((p, q) => dist(p) - dist(q))[0];
        const candidate = tab === "find" && hit(queue);
        if (candidate) {
          pos = queue.indexOf(candidate);
          sync();
          tell("Spot selected. Repair or ignore this suggestion.");
          return;
        }
        const p = hit(active());
        if (p) {
          selectSpot(p);
          drag = { kind: "move", p, dx: p.x - u, dy: p.y - v };
          return;
        }
      }
      if (tool === "add") {
        if (limit(1)) return;
        record();
        const p = { ...prefs, x: u, y: v, scope: $("shared").checked ? -1 : index };
        spots.push(p);
        selected = spots.length - 1;
        drag = { kind: "move", p, dx: 0, dy: 0, recorded: true };
        view = "result";
        sync();
        refresh();
        return;
      }
    }
    const kind =
      e.button === 0 && view === "split" && (zoom === 1 || Math.abs(x - cv.clientWidth * split) < 22)
        ? "split"
        : "pan";
    drag = { x, y, kind, px: panX, py: panY };
    if (kind === "split") {
      split = clamp(x / cv.clientWidth);
      schedule();
    }
  };
  cv.onpointermove = (e) => {
    if (!source || busy || !e.isPrimary) return;
    const [u, v] = coords(e);
    if (drag && cv.hasPointerCapture(e.pointerId)) {
      if (drag.kind === "move") {
        if (!drag.recorded) {
          record();
          drag.recorded = true;
        }
        drag.p.x = clamp(u + drag.dx);
        drag.p.y = clamp(v + drag.dy);
        refresh(true);
      }
      if (drag.kind === "pan") {
        panX = drag.px + point[0] - drag.x;
        panY = drag.py + point[1] - drag.y;
        refresh(true);
      }
      if (drag.kind === "split") split = clamp(point[0] / cv.clientWidth);
    }
    if (drag || tool !== "pan") schedule();
  };
  cv.onpointerup = cv.onlostpointercapture = () => {
    if (!drag) return;
    const kind = drag.kind;
    drag = null;
    if (kind === "move") {
      tool = "pan";
      sync();
      tell("Repair placed. Drag it to refine or choose Add spot again.");
    }
    if (kind !== "split") refresh();
    schedule();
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
  new ResizeObserver(() => {
    schedule();
    if (source && zoom > 1) refresh(true);
  }).observe(cv);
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
      const next = await ask("open", { file, keep });
      const { w, h, src, pw, ph, format } = next;
      source = { w, h, canvas: surface(src, pw, ph) };
      files = list;
      index = at;

      if (!keep) {
        manualShared = false;
        prefs = { ...E.defaults, r: 0.015 };
        tab = "find";
        selected = -1;
        spots = [];
        history = [];
        future = [];
        groups = {};
        mode = "single";
        ignored.clear();
        reference = "";
        $("shared").checked = false;
        range("score", 70);
        range("gain", 6);
        if (!file)
          spots = E.marks.map(([x, y, r]) => ({
            ...E.defaults,
            x,
            y,
            r: (r * 1.65) / short(),
            method: "lift",
            scope: -1,
          }));
      } else {
        selected = -1;
        for (const p of groups.single) ignored.delete(p);
      }
      groups.single = next.candidates;
      pos = 0;
      tool = "pan";
      view = "split";
      split = 0.5;
      last = null;
      key = "";
      drag = point = null;
      $("pins").checked = false;
      set("name", file ? file.name : "Delicate Arch · Example");
      set("detail", w + " × " + h + " px · " + format);
      fileList();
      fit();
      sync();
      tell(
        !file
          ? "Six simulated spots in the sky. Drag the divider or reset to try the scan."
          : keep
            ? "Check any shared repairs over this scene."
            : list.length > 1
              ? "Choose Scan set for marks that repeat in several frames."
              : "Review suggestions in Find or place a repair with Add spot.",
      );
    } finally {
      lock(false);
    }
  }
  click("clear", async () => {
    lock(true, "Clearing photos…");
    clearTimeout(timer);
    source = last = point = drag = null;
    files = [];
    index = 0;
    spots = [];
    history = [];
    future = [];
    groups = {};
    queue = [];
    ignored.clear();
    selected = -1;
    reference = "";
    view = "split";
    tab = "find";
    tool = "pan";
    zoom = 1;
    $("file").value = "";
    $("current").replaceChildren();
    $("list").replaceChildren();
    $("items").replaceChildren();
    $("files").hidden = $("preview").hidden = true;
    cv.width = cv.width;
    $("detailView").width = $("detailView").width;
    for (const k of ["detail", "probe", "repairs", "found", "queue", "info", "origin", "exportStatus"])
      set(k, "");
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

  click("maskFile", async () => {
    lock(true, "Rendering coverage mask…");
    try {
      const result = await ask("save", { format: "png", spots: active(), mask: true });
      const stem = (files[index]?.name || "delicate-arch").replace(/\.[^.]+$/, "");
      download(result.blob, stem + "-dust-mask.png");
      tell("Saved the full-resolution repair mask.");
    } finally {
      lock(false);
    }
  });
  click("saveProfile", () =>
    download(
      new Blob(
        [
          JSON.stringify(
            { type: "photozone.dust.1", width: source.w, height: source.h, repairs: active() },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      "photozone-dust.json",
    ),
  );
  click("loadProfile", () => $("recipe").click());
  $("recipe").onchange = safe(async () => {
    const f = $("recipe").files[0];
    $("recipe").value = "";
    if (!f) return;
    if (f.size > 120000) throw Error("Choose a small JSON dust map.");
    const imported = E.profile(JSON.parse(await f.text()), source.w, source.h);
    const local = spots.filter(
      (p) =>
        p.scope !== -1 &&
        !imported.some(
          (q) =>
            p.x === q.x &&
            p.y === q.y &&
            p.r === q.r &&
            p.method === q.method &&
            p.feather === q.feather &&
            p.strength === q.strength &&
            JSON.stringify(p.donor || null) === JSON.stringify(q.donor || null),
        ),
    );
    if (imported.length + local.length > 160) throw Error("Map exceeds the remaining repair limit.");
    record();
    spots = [...imported, ...local];
    selected = -1;
    changeView("result");
    tell("Shared dust map loaded. Check each photo before exporting.");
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
          (file?.name || "delicate-arch")
            .replace(/\.[^.]+$/, "")
            .replace(/[^\p{L}\d _-]/gu, "_")
            .slice(0, 90) +
          "-corrected." +
          ext;
        set("exportStatus", "Rendering " + (part + 1) + " of " + parts + " · " + name);
        const r = await ask("save", { ...q, spots: active(i), other: i === index ? null : file });
        blob = r.blob;
        total += blob.size;
        if (zip && total > 200000000)
          throw Error("This ZIP exceeds 200 MB. Reduce the longest side or export fewer photos.");
        if (zip) zip.file(String(i + 1).padStart(2, "0") + "-" + name, blob);
      }
      if (zip) {
        set("exportStatus", "Packing ZIP…");
        blob = await zip.generateAsync({ type: "blob" });
        name = "dust-repairs.zip";
      }
      $("progress").value = 1;
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        $("dialog").close();
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Sensor Dust Remover" });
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
      $("pins").checked = !$("pins").checked;
      schedule();
    }
    if (k === "a") chooseTool("add");
    if (k === "d") $("inspect").click();
    if (k === "delete" && current()) $("delete").click();
    if (k === "[" || k === "]") {
      e.preventDefault();
      const v = $("radius");
      v.value = +v.value + (k === "[" ? -1 : 1) * (e.shiftKey ? 10 : 1);
      v.oninput();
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
