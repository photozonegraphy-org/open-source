(() => {
  "use strict";
  const E = printEngine(),
    R = printRenderer(E),
    root = document.getElementById("lm");
  const $ = (id) => root.querySelector("#lm-" + id),
    many = (q) => root.querySelectorAll(q),
    set = (id, t) => ($(id).textContent = t);
  const base = new URL("../", document.currentScript.src).href;
  const cv = $("canvas"),
    ctx = cv.getContext("2d");
  const tell = (text, bad = false) => {
    set("status", text);
    $("status").classList.toggle("lm-bad", bad);
  };
  const safe =
    (fn) =>
    async (...args) => {
      try {
        await fn(...args);
      } catch (err) {
        tell(err.message || "Could not complete that action.", true);
      }
    };
  const click = (k, fn) => ($(k).onclick = safe(fn));
  const press = (el, v) => el.setAttribute("aria-pressed", String(v));
  const round = (n) => Math.round(n * 1000) / 1000;
  const units = { in: 25.4, cm: 10, mm: 1 };
  const names = {
    print: "Print size",
    copies: "Print copies",
    contact: "Contact sheet",
    poster: "Tiled poster",
  };
  const lengths = ["width", "height", "sw", "sh", "margin", "gap", "overlap", "bleed"];
  const sliders = ["band", "border", "line", "color", "brightness", "contrast", "zoom", "x", "y"];
  const fields = [...lengths, "columns", "rows", "copies", "ppi"];
  const raw = /\.(cr2|cr3|nef|arw|rw2|orf|raf|dng|pef|srw)$/i;
  let layouts = {},
    s = { ...E.defaults },
    files = [],
    index = 0,
    page = 0,
    tab = "size",
    unit = "in",
    overview = true,
    busy = false,
    plan,
    shown,
    stage,
    drag,
    raf;
  let undo = [],
    redo = [],
    lastKey = "",
    lastTime = 0,
    invalid = "";
  const current = () => files[index];
  const measure = (w, h) => round(w / units[unit]) + " × " + round(h / units[unit]) + " " + unit;
  const describe = (file, i) => ({ name: file.name, w: file.w, h: file.h, ...file.crop, title: file.title });
  const D = printDesigns();
  let zoomFrame = false,
    slot = 0,
    individual = false,
    logoSeq = 0;
  const logos = new Map();
  const appearance = [
    "paper",
    "ink",
    "color",
    "brightness",
    "contrast",
    "mono",
    "band",
    "caption",
    "border",
    "line",
    ...Object.keys(D.defaults),
  ];
  const brand = ["logoId", "opacity", "logoX", "logoY", "logoWidth", "plate"];
  function frameKey(n = slot) {
    return s.mode + ":" + (s.mode === "copies" ? n : 0);
  }
  function overrides(file = current(), n = slot) {
    return file?.frames?.[frameKey(n)] || {};
  }
  function mutable(file = current(), n = slot) {
    return (file.frames[frameKey(n)] ??= {});
  }
  function look(c) {
    return { ...D.defaults, ...s, ...overrides(files[c.i], c.slot || 0) };
  }
  function controls() {
    return { ...D.defaults, ...s, ...(individual ? overrides() : {}) };
  }
  function selectedCrop(edit = false) {
    if (!current()) return E.crop;
    if (s.mode !== "copies" || !individual) return current().crop;
    if (edit) return (mutable().crop ??= { ...current().crop });
    return overrides().crop || current().crop;
  }
  function photo(c) {
    const f = files[c.i],
      o = overrides(f, c.slot || 0);
    return { ...describe(f), ...o.crop, title: o.title ?? f.title };
  }
  function applyLook(values) {
    if (individual) Object.assign(mutable(), values);
    else {
      Object.assign(s, values);
      for (const f of files)
        for (const [key, props] of Object.entries(f.frames)) {
          if (key.startsWith(s.mode + ":")) for (const field in values) delete props[field];
        }
    }
  }
  function setAll(keys) {
    record();
    const from = { ...D.defaults, ...s, ...overrides() };
    individual = false;
    applyLook(Object.fromEntries(keys.map((k) => [k, from[k]])));
    sync();
  }
  function resetFrames() {
    for (const f of files)
      for (const k of Object.keys(f.frames)) if (k.startsWith(s.mode + ":")) delete f.frames[k];
  }
  function resetLogos() {
    for (const logo of logos.values()) logo.close();
    logos.clear();
    $("logos").replaceChildren();
    $("logoFile").value = "";
  }
  function syncDesign(skip) {
    const cfg = controls();
    const copies =
      s.mode === "copies" ? plan?.capacity || Math.max(slot + 1, Number($("slot").dataset.copies) || 1) : 1;
    if (slot >= copies) slot = 0;
    const total = files.length * copies;
    $("scope").hidden = !files.length;
    $("focusFrame").hidden = !(s.mode === "copies" || s.mode === "contact");
    set("focusFrame", zoomFrame ? "Full sheet" : "Enlarge frame");
    press($("focusFrame"), zoomFrame);
    for (const el of many("[data-mat]"))
      press(
        el,
        el.dataset.mat === "edge"
          ? !cfg.border && !cfg.line && cfg.caption === "none"
          : cfg.border > 0 &&
              cfg.paper === { white: "#ffffff", slate: "#344255", black: "#101317" }[el.dataset.mat],
      );
    $("slot").hidden = total < 2;
    if (total > 1 && ($("slot").options.length !== total || +$("slot").dataset.copies !== copies)) {
      $("slot").dataset.copies = copies;
      $("slot").replaceChildren(
        ...Array.from(
          { length: total },
          (_, n) =>
            new Option(
              (copies > 1
                ? "Photo " + (1 + Math.floor(n / copies)) + " · Copy " + (1 + (n % copies))
                : "Photo " + (n + 1)) +
                " / " +
                total,
              n,
            ),
        ),
      );
    }
    $("slot").value = index * copies + slot;
    for (const el of many("[data-scope]")) press(el, el.dataset.scope === (individual ? "one" : "all"));
    for (const k of ["edge", "shape", "accent", "font", "align", "plate"]) $(k).value = cfg[k];
    for (const k of ["logoWidth", "logoX", "logoY", "opacity", "typeScale"]) range(k, cfg[k]);
    $("logoPanel").hidden = !cfg.logoId;
    $("removeLogo").disabled = busy || !cfg.logoId;
    $("broadcast").disabled = busy || !individual;
    $("revert").disabled = busy || !individual;
    for (const el of many("[data-logo]")) press(el, +el.dataset.logo === cfg.logoId);
  }
  for (const k of ["edge", "shape"]) {
    const list = k === "edge" ? D.edges : D.shapes;
    for (const v of list) $(k).add(new Option(v.charAt(0).toUpperCase() + v.slice(1), v));
  }
  for (const el of many("[data-scope]"))
    el.onclick = () => {
      individual = el.dataset.scope === "one";
      lastKey = "";
      sync();
      tell(
        individual
          ? "Finish and logo edits apply to this frame."
          : "Changes to a finish or logo control now apply to every frame in this layout.",
      );
    };
  $("slot").onchange = () => {
    const n = +$("slot").value,
      cap = s.mode === "copies" ? plan?.capacity || Number($("slot").dataset.copies) || 1 : 1;
    individual = true;
    pick(Math.floor(n / cap), n % cap);
  };
  for (const k of [
    "edge",
    "shape",
    "accent",
    "font",
    "align",
    "plate",
    "logoWidth",
    "logoX",
    "logoY",
    "opacity",
    "typeScale",
  ]) {
    $(k).oninput = () => {
      record(k + slot);
      const value = $(k).type === "range" ? +$(k).value : $(k).value;
      applyLook({
        [k]: value,
        ...(k === "edge" && value !== "plain" && !controls().border ? { border: 2 } : {}),
      });
      sync();
    };
  }
  click("focusFrame", () => {
    zoomFrame = !zoomFrame;
    if (zoomFrame) individual = true;
    sync();
    tell(zoomFrame ? "Editing one frame. Export includes the full sheet." : "Showing the complete sheet.");
  });
  click("broadcast", () => setAll(appearance));
  click("repeatLogo", () => setAll(brand));
  click("revert", () => {
    record();
    delete current().frames[frameKey()];
    sync();
  });
  click("removeLogo", () => {
    record();
    applyLook({ logoId: 0 });
    sync();
  });
  click("uploadLogo", () => $("logoFile").click());
  for (let i = 0; i < 9; i++) {
    const el = document.createElement("button");
    el.type = "button";
    el.title = ["Top", "Middle", "Bottom"][Math.floor(i / 3)] + " " + ["left", "center", "right"][i % 3];
    el.setAttribute("aria-label", el.title);
    el.onclick = () => {
      record();
      applyLook({ logoX: [5, 50, 95][i % 3], logoY: [5, 50, 95][Math.floor(i / 3)] });
      sync();
    };
    $("anchors").append(el);
  }
  async function readLogo(file) {
    if (file.size > 12000000) throw Error("Logos must be 12 MB or smaller.");
    // Decode in image mode only. An SVG never enters the page DOM.
    const svg = /\.svg$/i.test(file.name) || file.type === "image/svg+xml";
    const url = URL.createObjectURL(svg ? file.slice(0, file.size, "image/svg+xml") : file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const w = image.naturalWidth,
        h = image.naturalHeight;
      if (!w || !h || w * h > 40000000) throw Error("Use a logo with valid dimensions under 40 MP.");
      const ratio = Math.min(svg ? 8 : 1, 2400 / Math.max(w, h), Math.sqrt(3200000 / (w * h)));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * ratio));
      c.height = Math.max(1, Math.round(h * ratio));
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(image, 0, 0, c.width, c.height);
      g.getImageData(0, 0, 1, 1);
      return await createImageBitmap(c);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  $("logoFile").onchange = safe(async () => {
    const file = $("logoFile").files[0];
    $("logoFile").value = "";
    if (!file) return;
    if (logos.size >= 12)
      throw Error("This session already has 12 logos. Clear the project to start a new set.");
    lock(true, "Opening logo…");
    try {
      const image = await readLogo(file),
        id = ++logoSeq;
      const b = document.createElement("button"),
        c = document.createElement("canvas");
      c.width = 130;
      c.height = 78;
      const z = Math.min(124 / image.width, 72 / image.height);
      c.getContext("2d").drawImage(
        image,
        (130 - image.width * z) / 2,
        (78 - image.height * z) / 2,
        image.width * z,
        image.height * z,
      );
      logos.set(id, image);
      b.dataset.logo = id;
      b.type = "button";
      b.title = file.name;
      b.setAttribute("aria-label", file.name);
      b.append(c);
      b.onclick = () => {
        record();
        applyLook({ logoId: id });
        sync();
      };
      $("logos").append(b);
      record();
      applyLook({ logoId: id, opacity: 100 });
      tell("Drag your logo on the print to position it.");
    } finally {
      lock(false);
      sync();
    }
  });
  function logoDrag(c, e) {
    if (tab !== "logo") return false;
    const cfg = look(c),
      b = D.logoBox(c, cfg, logos.get(cfg.logoId));
    if (!b) return false;
    const rect = cv.getBoundingClientRect(),
      x = (e.clientX - rect.left - stage.x) / stage.k,
      y = (e.clientY - rect.top - stage.y) / stage.k;
    if (x < b.x - b.pad || x > b.x + b.w + b.pad || y < b.y - b.pad || y > b.y + b.h + b.pad) return false;
    drag = { logo: true, x: e.clientX, y: e.clientY, a: b.dx * stage.k, b: b.dy * stage.k, start: cfg };
    return true;
  }

  function snapshot() {
    return structuredClone({
      s,
      index,
      page,
      overview,
      unit,
      layouts,
      slot,
      individual,
      zoomFrame,
      items: files.map((f) => ({ crop: f.crop, crops: f.crops, frames: f.frames, title: f.title })),
    });
  }
  function record(key = "") {
    const t = Date.now();
    if (!key || lastKey !== key || t - lastTime > 600) {
      undo.push(snapshot());
      if (undo.length > 50) undo.shift();
    }
    lastKey = key;
    lastTime = t;
    redo = [];
  }
  function clearHistory() {
    undo = [];
    redo = [];
    lastKey = "";
  }
  function restore(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    const state = from.pop();
    ({ s, index, page, overview, layouts, unit, slot, individual, zoomFrame } = state);
    files.forEach((f, i) => Object.assign(f, state.items[i]));
    lastKey = "";
    sync();
    tell("Settings restored.");
  }
  function lock(on, msg = "Working…") {
    busy = on;
    root.setAttribute("aria-busy", String(on));
    $("wait").hidden = !on;
    set("wait", msg);
    state();
  }
  function state() {
    for (const el of many("button,select,input")) el.disabled = busy || !files.length;
    for (const id of ["file", "open", "example", "add"]) $(id).disabled = busy;
    $("undo").disabled = busy || !undo.length;
    $("redo").disabled = busy || !redo.length;
    $("export").disabled = busy || !plan || !!invalid;
    $("prev").disabled = busy || !plan || page <= 0;
    $("next").disabled = busy || !plan || page >= plan.pages.length - 1;
    $("earlier").disabled = busy || !index;
    $("later").disabled = busy || index === files.length - 1;
    $("map").disabled = busy || !plan;
    $("natural").disabled = busy || !current() || s.mode === "contact" || s.mode === "copies";
    $("color").disabled = busy || !current() || controls().mono;
    $("band").disabled = busy || !current() || controls().caption === "none";
    $("applyAll").disabled = busy || (files.length < 2 && s.mode !== "copies");
    syncDesign();
  }
  function range(k, v) {
    const el = $(k);
    el.value = v;
    el.style.setProperty("--pct", (100 * (el.value - el.min)) / (el.max - el.min) + "%");
    set(k + "Out", el.value + el.dataset.unit);
  }
  for (const k of ["preset", "stock"]) {
    const el = $(k);
    el.add(new Option("Custom size", "custom"));
    for (const [key, [w, h]] of Object.entries(E.sizes)) {
      if (k === "stock" && h < 60) continue;
      const suffix = /^[\d]+ ×/.test(key)
        ? " in"
        : /^[AB]\d/.test(key)
          ? " · " + h + " × " + w + " mm"
          : " · " + round(h / 25.4) + " × " + round(w / 25.4) + " in";
      el.add(new Option(key + suffix, key));
    }
    const [a, b] = k === "stock" ? ["sw", "sh"] : ["width", "height"];
    el.onchange = () => {
      if (el.value === "custom") {
        $(a).focus();
        $(a).select();
        return;
      }
      record();
      const [w, h] = E.sizes[el.value];
      [s[a], s[b]] = s[a] >= s[b] ? [w, h] : [h, w];
      if (k === "stock" && s.mode === "copies") s.copies = 0;
      sync();
    };
    click("swap" + k, () => {
      record();
      [s[a], s[b]] = [s[b], s[a]];
      sync();
    });
  }
  function preset(w, h) {
    return (
      Object.keys(E.sizes).find(
        (k) =>
          Math.abs(E.sizes[k][0] - Math.max(w, h)) < 0.001 &&
          Math.abs(E.sizes[k][1] - Math.min(w, h)) < 0.001,
      ) || "custom"
    );
  }
  function sync(skip) {
    invalid = "";
    for (const el of many("[data-modes]")) el.hidden = !el.dataset.modes.split(" ").includes(s.mode);
    for (const el of many("[data-panel]")) el.hidden = el.dataset.panel !== tab;
    for (const el of many(".vp-unit")) el.textContent = unit;
    for (const k of fields) {
      const el = $(k),
        mult = lengths.includes(k) ? units[unit] : 1;
      const [lo, hi] = E.limits[k];
      el.min = Math.floor((lo / mult) * 1000) / 1000;
      el.max = Math.ceil((hi / mult) * 1000) / 1000;
      if (k !== skip) el.value = round(s[k] / mult);
      el.removeAttribute("aria-invalid");
    }
    const active = controls();
    for (const k of ["paper", "ink", "caption"]) $(k).value = active[k];
    for (const k of ["marks", "mono"]) $(k).checked = active[k];
    for (const k of sliders) range(k, active[k] ?? selectedCrop()[k]);
    $("preset").value = preset(s.width, s.height);
    $("stock").value = preset(s.sw, s.sh);
    set("title", names[s.mode]);
    $("titleBox").hidden = active.caption !== "custom";
    if (skip !== "captionText")
      $("captionText").value = (individual ? overrides().title : null) ?? current()?.title ?? "";
    for (const [k, v] of Object.entries({
      mode: s.mode,
      units: unit,
      density: String(s.ppi),
      tab,
      fit: selectedCrop().fit,
    })) {
      for (const el of many("[data-" + k + "]")) press(el, el.dataset[k] === v);
    }
    for (const el of many("[data-photo]")) press(el, +el.dataset.photo === index);
    press($("mirror"), !!selectedCrop().mirror);
    $("add").textContent = current()?.demo ? "Choose photos" : "+ Add photos";
    $("map").hidden = s.mode !== "poster";
    $("map").textContent = overview ? "Sheet preview" : "Poster overview";
    if (!files.length) {
      plan = shown = null;
      state();
      draw();
      return;
    }
    set("name", current().name);
    set("detail", current().w + " × " + current().h + " px · " + (index + 1) + " / " + files.length);
    const swapNative = selectedCrop().rot % 180 !== 0;
    set(
      "native",
      measure(
        ((swapNative ? current().h : current().w) * E.mm) / s.ppi,
        ((swapNative ? current().w : current().h) * E.mm) / s.ppi,
      ) +
        " before cropping or borders at " +
        s.ppi +
        " PPI.",
    );
    try {
      plan = E.plan(s, files.length);
      if (s.mode !== "copies" || slot >= plan.capacity) {
        if (slot) {
          slot = 0;
          return sync();
        }
      }
      for (const p of plan.pages)
        for (const [n, c] of p.cells.entries()) {
          c.slot = s.mode === "copies" ? n : 0;
          try {
            E.frame(c, look(c));
          } catch {
            throw Error(
              "Reduce the border or caption for photo " +
                (c.i + 1) +
                (s.mode === "copies" ? ", copy " + (n + 1) : "") +
                ".",
            );
          }
        }
      if (s.mode === "poster") {
        if (plan.pages[page]?.cells[0].i !== index) page = index * plan.capacity;
      } else page = s.mode === "contact" ? Math.floor(index / plan.capacity) : index;
      const output = plan.pages[page];
      shown = s.mode === "poster" && overview ? plan.maps[index] : output;
      const px = E.resolution(output, s.ppi);
      const cell = shown.cells.find((c) => c.i === index && (c.slot || 0) === slot);
      if (zoomFrame && (s.mode === "copies" || s.mode === "contact"))
        shown = { w: cell.w, h: cell.h, cells: [{ ...cell, x: 0, y: 0 }] };
      const pos = E.placement(cell, look(cell), photo(cell));
      const ppi = Math.floor(pos.ppi + 0.00001);
      set("page", page + 1 + " / " + plan.pages.length);
      set("sourcePpi", ppi + " PPI");
      set("sheet", measure(output.w, output.h));
      set("pixels", px.w + " × " + px.h);
      set(
        "plan",
        plan.info +
          (s.mode === "copies" && s.marks && (!s.margin || !s.gap)
            ? " Cut marks need a gap and margin."
            : ""),
      );
      set(
        "retained",
        Math.round(pos.retained * 100) + "% of the selected image area remains inside the photo frame.",
      );
      $("check").parentElement.classList.toggle("warn", ppi < s.ppi || !px.valid);
      if (!px.valid)
        invalid =
          "This sheet exceeds 32 MP or 16,000 px. Lower PPI, select a smaller sheet or choose Poster.";
      set(
        "check",
        invalid
          ? "Sheet too large"
          : ppi >= s.ppi
            ? "Enough pixels at " + s.ppi + " PPI"
            : "Upsampling · " + ppi + " PPI available",
      );
      const pct = 100 * (s.ppi / pos.ppi - 1);
      set(
        "advice",
        invalid ||
          (ppi >= s.ppi
            ? "The selected photo can fill this frame at the requested resolution."
            : "The selected photo needs " +
              (pct < 1 ? "less than 1" : Math.round(pct)) +
              "% enlargement. Reduce the crop or print size to retain more detail."),
      );
    } catch (err) {
      plan = shown = null;
      invalid = err.message;
      set("plan", invalid);
      set("check", "Check the layout");
      set("advice", invalid);
      for (const k of ["page", "sourcePpi", "sheet", "pixels", "retained"]) set(k, "—");
    }
    $("warning").hidden = !!shown;
    set("warning", invalid);
    state();
    schedule();
  }
  function schedule() {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = null;
        draw();
      });
  }
  function draw() {
    const w = cv.clientWidth,
      h = cv.clientHeight,
      d = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h) return;
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
    if (!shown) {
      stage = null;
      return;
    }
    const pad = w < 500 ? 23 : 38;
    const k = Math.max(0.01, Math.min((w - 2 * pad) / shown.w, (h - 2 * pad) / shown.h));
    const x = (w - k * shown.w) / 2,
      y = (h - k * shown.h) / 2;
    stage = { x, y, k };
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.save();
    ctx.shadowColor = "#1b2b4038";
    ctx.shadowBlur = 16 * d;
    ctx.shadowOffsetY = 4 * d;
    ctx.fillStyle = "white";
    ctx.fillRect(x, y, k * shown.w, k * shown.h);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = "#475d70";
    ctx.font = "600 11px ManropeLM, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(round(shown.w / units[unit]) + " " + unit, w / 2, y - pad * 0.46);
    ctx.translate(x - pad * 0.46, h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(round(shown.h / units[unit]) + " " + unit, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    R.start(ctx, shown, s);
    for (const c of shown.cells) {
      const f = files[c.i];
      const cfg = look(c);
      R.paint(ctx, c, cfg, photo(c), f.preview, logos.get(cfg.logoId));
    }
    R.finish(ctx, shown, s);
    R.guides(ctx, shown, s, k, index, $("grid").checked, $("safe").checked, look, slot, individual);
    ctx.restore();
  }
  new ResizeObserver(schedule).observe(cv);
  document.fonts.ready.then(schedule);
  for (const k of fields) {
    const el = $(k);
    el.oninput = () => {
      const mult = lengths.includes(k) ? units[unit] : 1;
      let v = el.valueAsNumber * mult;
      const [lo, hi] = E.limits[k];
      if (v < lo && lo - v <= mult * 0.00051) v = lo;
      if (v > hi && v - hi <= mult * 0.00051) v = hi;
      if (
        !Number.isFinite(v) ||
        v < lo ||
        v > hi ||
        (mult === 1 && !lengths.includes(k) && !Number.isInteger(v))
      ) {
        invalid =
          "Enter " +
          round(lo / mult) +
          " to " +
          round(hi / mult) +
          (lengths.includes(k) ? " " + unit : " as a whole number") +
          ".";
        el.setAttribute("aria-invalid", "true");
        tell(invalid, true);
        state();
        return;
      }
      record(k);
      s[k] = v;
      sync(k);
      tell("Preview updated.");
    };
    el.onblur = () => {
      if (el.getAttribute("aria-invalid"))
        tell("Value outside the range. Restored the last valid setting.", true);
      sync();
    };
  }
  for (const k of sliders) {
    const el = $(k);
    el.oninput = () => {
      record(k + index);
      if (k in E.crop) selectedCrop(true)[k] = +el.value;
      else applyLook({ [k]: +el.value });
      sync();
    };
    el.ondblclick = () => {
      el.value = E.defaults[k] ?? E.crop[k] ?? 10;
      el.oninput();
    };
  }
  for (const k of ["paper", "ink", "marks", "mono", "caption"]) {
    $(k).oninput = () => {
      record(k);
      const v = $(k).type === "checkbox" ? $(k).checked : $(k).value;
      if (k === "marks") s.marks = v;
      else if (k === "paper") {
        const light = [1, 3, 5].reduce(
          (sum, n, i) => sum + parseInt(v.slice(n, n + 2), 16) * [0.213, 0.715, 0.072][i],
          0,
        );
        applyLook({ paper: v, ink: light > 145 ? "#172633" : "#ffffff" });
      } else
        applyLook({ [k]: v, ...(k === "caption" && v !== "none" && !controls().band ? { band: 8 } : {}) });
      sync();
    };
  }
  $("captionText").oninput = () => {
    record("captionText" + index);
    if (individual) mutable().title = $("captionText").value;
    else
      for (const file of files) {
        file.title = $("captionText").value;
        for (const [k, v] of Object.entries(file.frames)) if (k.startsWith(s.mode + ":")) delete v.title;
      }
    sync("captionText");
  };
  for (const k of ["grid", "safe"])
    $(k).onchange = () => {
      schedule();
      tell(
        $("safe").checked
          ? "Green marks 4 mm inside trim. Red shows trim when bleed is enabled. Guides stay out of exports."
          : "Guides stay out of exports.",
      );
    };
  const freshCrop = (mode) => ({ ...E.crop, fit: mode === "contact" ? "fit" : "fill" });
  function switchMode(mode) {
    if (s.mode === mode) return;
    zoomFrame = false;
    slot = 0;
    individual = false;
    layouts[s.mode] = { ...s };
    for (const f of files) {
      f.crops[s.mode] = { ...f.crop };
      f.crop = f.crops[mode] || freshCrop(mode);
    }
    const previous = s;
    s = layouts[mode]
      ? { ...layouts[mode] }
      : {
          ...E.defaults,
          mode,
          ppi: s.ppi,
          sw: s.sw,
          sh: s.sh,
          brightness: s.brightness,
          contrast: s.contrast,
          color: s.color,
          mono: s.mono,
        };
    if (!layouts[mode]) for (const k of brand) if (previous[k] != null) s[k] = previous[k];
  }
  function crop(values) {
    record();
    Object.assign(selectedCrop(true), values);
    sync();
  }
  for (const k of ["units", "mode", "tab", "fit", "density", "mat"])
    for (const el of many("[data-" + k + "]"))
      el.onclick = () => {
        const v = el.dataset[k];
        if (k === "units") unit = v;
        if (k === "tab") tab = v;
        if (k === "fit") return crop({ fit: v, x: 50, y: 50, zoom: 100 });
        if (k === "density") {
          record();
          s.ppi = +v;
        }
        if (k === "mode" && s.mode !== v) {
          record();
          switchMode(v);
          tab = "size";
          page = 0;
          overview = true;
          if (!layouts[v]) {
            if (v === "copies")
              Object.assign(s, {
                width: 88.9,
                height: 63.5,
                copies: 0,
                border: 0,
                band: 0,
                caption: "none",
                gap: 4,
                margin: 10,
              });
            if (v === "poster")
              Object.assign(s, {
                width: 609.6,
                height: 406.4,
                border: 0,
                caption: "none",
                margin: 10,
                overlap: 8,
              });
            if (v === "contact")
              Object.assign(s, { border: 1, band: 6, caption: "name", gap: 3, margin: 10 });
          }
          tell(
            v === "poster"
              ? "Overview bands show overlap. Choose Sheet preview for print pages."
              : v === "contact"
                ? "Click any frame to edit its crop. Filenames print below each photo."
                : "Drag a photo inside its frame to adjust the crop.",
          );
        }
        if (k === "mat") {
          record();
          if (v === "edge") applyLook({ border: 0, line: 0, caption: "none", shape: "rect", edge: "plain" });
          else
            applyLook({
              paper: { white: "#ffffff", slate: "#344255", black: "#101317" }[v],
              ink: v === "white" ? "#172633" : "#ffffff",
              border: controls().border || 5,
            });
        }
        sync();
      };

  function pick(i, n = 0) {
    if (!files[i] || busy) return;
    index = i;
    slot = n;
    lastKey = "";
    sync();
    const el = $("strip").children[i];
    if (el)
      $("strip").scrollLeft =
        el.offsetLeft - $("strip").offsetLeft - $("strip").clientWidth / 2 + el.offsetWidth / 2;
  }
  function navigate(step) {
    const p = plan.pages[page + step];
    if (!p) return;
    page += step;
    overview = false;
    pick(p.cells[0].i);
  }
  click("prev", () => navigate(-1));
  click("next", () => navigate(1));
  click("map", () => {
    overview = !overview;
    sync();
  });
  click("rotate", () => crop({ rot: (selectedCrop().rot + 90) % 360 }));
  click("turnRight", () => $("rotate").click());
  click("turnLeft", () => crop({ rot: (selectedCrop().rot + 270) % 360 }));
  click("center", () => crop({ x: 50, y: 50 }));
  click("mirror", () => crop({ mirror: !selectedCrop().mirror }));
  click("cropReset", () => crop(freshCrop(s.mode)));
  click("applyAll", () => {
    record();
    const from = selectedCrop();
    for (const f of files) {
      f.crop = { ...from };
      for (const [k, v] of Object.entries(f.frames)) if (k.startsWith(s.mode + ":")) delete v.crop;
    }
    sync();
    tell("Crop copied to all photos.");
  });
  click("neutral", () => {
    record();
    applyLook({ color: 100, contrast: 100, brightness: 100, mono: false });
    sync();
  });
  click("gridFit", () => {
    const grid = E.autoGrid(s, files.map(describe));
    record();
    Object.assign(s, grid);
    sync();
    tell("Grid and paper orientation adjusted for this collection. Undo to restore.");
  });
  click("natural", () => {
    const f = current(),
      swap = f.crop.rot % 180 !== 0;
    const width = ((swap ? f.h : f.w) * 25.4) / s.ppi,
      height = ((swap ? f.w : f.h) * 25.4) / s.ppi;
    if (Math.min(width, height) < 20 || Math.max(width, height) > 2500)
      throw Error("Native dimensions fall outside the print size limits.");
    record();
    s.width = width;
    s.height = height;
    s.bleed = 0;
    individual = false;
    applyLook({ border: 0, line: 0, caption: "none", edge: "plain", shape: "rect" });
    Object.assign(f.crop, { x: 50, y: 50, zoom: 100 });
    sync();
    tell("Matched the rotated source without a mat or bleed.");
  });
  click("reset", () => {
    record();
    layouts = {};
    s = { ...E.defaults };
    for (const f of files) {
      f.crops = {};
      f.frames = {};
      individual = false;
      slot = 0;
      zoomFrame = false;
      f.crop = { ...E.crop };
    }
    tab = "size";
    sync();
    tell("Default layout and crops restored.");
  });
  click("undo", () => restore(undo, redo));
  click("redo", () => restore(redo, undo));
  click("expand", () => {
    press($("expand"), root.classList.toggle("lm-big"));
    schedule();
  });
  function hit(e) {
    if (!stage || !shown || busy) return;
    const rect = cv.getBoundingClientRect(),
      x = (e.clientX - rect.left - stage.x) / stage.k,
      y = (e.clientY - rect.top - stage.y) / stage.k;
    function inside(c) {
      return x >= c.x && y >= c.y && x <= c.x + c.w && y <= c.y + c.h;
    }
    if (shown.tile && !inside(shown.tile)) return;
    return shown.cells.find(inside);
  }
  cv.onpointerdown = (e) => {
    const c = hit(e);
    if (!c || !e.isPrimary || e.button !== 0) return;
    if (s.mode === "contact" || s.mode === "copies") individual = true;
    pick(c.i, c.slot || 0);
    cv.focus({ preventScroll: true });
    cv.setPointerCapture(e.pointerId);
    if (logoDrag(c, e)) return;
    const pos = E.placement(c, look(c), photo(c));
    drag = {
      x: e.clientX,
      y: e.clientY,
      a: (pos.box.w - pos.w) * stage.k,
      b: (pos.box.h - pos.h) * stage.k,
      start: { ...selectedCrop() },
    };
  };
  cv.onpointermove = (e) => {
    if (!drag || !cv.hasPointerCapture(e.pointerId)) return;
    if (!drag.started) {
      record();
      drag.started = true;
    }
    const { x, y, a, b, start } = drag;
    if (drag.logo) {
      applyLook({
        logoX: E.clamp(start.logoX + (100 * (e.clientX - x)) / a, 0, 100),
        logoY: E.clamp(start.logoY + (100 * (e.clientY - y)) / b, 0, 100),
      });
      sync();
      return;
    }
    if (Math.abs(a) > 0.1) selectedCrop(true).x = E.clamp(start.x + (100 * (e.clientX - x)) / a, 0, 100);
    if (Math.abs(b) > 0.1) selectedCrop(true).y = E.clamp(start.y + (100 * (e.clientY - y)) / b, 0, 100);
    sync();
  };
  cv.onlostpointercapture = () => {
    drag = null;
  };
  cv.onwheel = (e) => {
    const c = hit(e);
    if (!c || drag || e.ctrlKey || e.metaKey || !e.deltaY) return;
    const z = photo(c).zoom;
    if (e.deltaY > 0 && z === 100) return;
    e.preventDefault();
    if (s.mode === "copies") individual = true;
    if (index !== c.i || slot !== (c.slot || 0)) pick(c.i, c.slot || 0);
    record("wheel" + index);
    selectedCrop(true).zoom = E.clamp(z + (e.deltaY < 0 ? 5 : -5), 100, 400);
    sync();
  };
  document.addEventListener("keydown", (e) => {
    if (
      busy ||
      !files.length ||
      $("gallery").open ||
      $("dialog").open ||
      e.target.closest("input,select,textarea")
    )
      return;
    if (e.key === "Escape" && root.classList.contains("lm-big")) $("expand").click();
    if (!root.contains(e.target)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      $(e.shiftKey ? "redo" : "undo").click();
    }
    if (e.target !== cv) return;
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const k = /Left|Right/.test(e.key) ? "x" : "y";
      record("arrow" + k);
      selectedCrop(true)[k] = E.clamp(
        selectedCrop()[k] + (/Left|Up/.test(e.key) ? -1 : 1) * (e.shiftKey ? 10 : 1),
        0,
        100,
      );
      sync();
    }
  });
  function film() {
    $("list").replaceChildren();
    $("strip").replaceChildren();
    files.forEach((f, i) => {
      for (const k of ["strip", "list"]) {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.photo = i;
        b.onclick = () => pick(i);
        b.title = f.name;
        b.setAttribute("aria-label", "Photo " + (i + 1) + " · " + f.name);
        if (k === "list") b.textContent = i + 1 + ". " + f.name;
        else {
          const c = document.createElement("canvas");
          c.width = 124;
          c.height = 86;
          const m = Math.max(c.width / f.w, c.height / f.h);
          c.getContext("2d").drawImage(f.preview, (124 - m * f.w) / 2, (86 - m * f.h) / 2, m * f.w, m * f.h);
          b.append(c);
        }
        $(k).append(b);
      }
    });
  }
  function reorder(d) {
    const i = index + d;
    if (!files[i]) return;
    [files[i], files[index]] = [files[index], files[i]];
    clearHistory();
    film();
    pick(i);
  }
  click("earlier", () => reorder(-1));
  click("later", () => reorder(1));
  click("remove", () => {
    if (files.length === 1) return $("clear").click();
    files.splice(index, 1)[0].preview.close();
    clearHistory();
    film();
    pick(Math.min(index, files.length - 1));
  });
  click("clear", () => {
    resetLogos();
    zoomFrame = false;
    slot = 0;
    individual = false;
    files.forEach((f) => f.preview.close());
    files = [];
    index = page = 0;
    drag = null;
    s = { ...E.defaults };
    layouts = {};
    tab = "size";
    clearHistory();
    film();
    $("warning").hidden = true;
    for (const k of [
      "detail",
      "pixels",
      "sheet",
      "sourcePpi",
      "page",
      "plan",
      "check",
      "advice",
      "native",
      "retained",
      "exportStatus",
    ])
      set(k, "");
    set("name", "Open a photo to begin");
    sync();
    tell("Photos cleared.");
  });
  async function decode(file) {
    if (file.size > 120000000) throw Error("File exceeds 120 MB.");
    if (raw.test(file.name)) return readCamera(file, base);
    const img = await createImageBitmap(file);
    if (img.width * img.height > 64000000 || Math.max(img.width, img.height) > 16000) {
      img.close();
      throw Error("Use an image up to 64 MP and 16,000 px per side.");
    }
    return img;
  }
  async function open(list, append = false) {
    if (busy || (list && list.length === 0)) return;
    const demo = !list;
    if (files[0]?.demo) append = false;
    if ((list?.length || 1) + (append ? files.length : 0) > 32)
      throw Error("Choose up to 32 photos together.");
    lock(true, "Opening photos…");
    const added = [];
    try {
      if (demo) {
        const res = await fetch(base + "saliency-map-generator/assets/lake.jpg", { credentials: "omit" });
        if (!res.ok) throw Error("Example unavailable. Open a local photograph.");
        list = [new File([await res.blob()], "Moraine Lake.jpg", { type: "image/jpeg" })];
      }
      for (const file of list) {
        set("wait", "Opening " + (added.length + 1) + " / " + list.length);
        let img;
        try {
          img = await decode(file);
          const w = img.width,
            h = img.height,
            factor = Math.min(1, 1200 / Math.max(w, h));
          const preview = await createImageBitmap(img, {
            resizeWidth: Math.max(1, Math.round(w * factor)),
            resizeHeight: Math.max(1, Math.round(h * factor)),
            resizeQuality: "high",
          });
          added.push({
            file,
            w,
            h,
            preview,
            demo,
            frames: {},
            crops: {},
            crop: freshCrop(demo ? "print" : s.mode),
            name: file.name,
            title: demo
              ? "MORAINE LAKE    /    BANFF NATIONAL PARK"
              : file.name.replace(/\.[^.]+$/, "").slice(0, 160),
          });
        } catch (err) {
          throw Error(file.name + " · " + (err.message || "Unable to decode photo."));
        } finally {
          img?.close();
        }
      }
      if (!append || !files.length) {
        files.forEach((f) => f.preview.close());
        const wasExample = files[0]?.demo;
        zoomFrame = false;
        slot = 0;
        individual = false;
        files = [];
        index = page = 0;
        tab = "size";
        overview = true;
        if (demo) {
          resetLogos();
          layouts = {};
          s = { ...E.defaults };
        } else if (wasExample) {
          for (const conf of [s, ...Object.values(layouts)])
            if (conf.caption === "custom") conf.caption = "none";
        }
        if (demo) Object.assign(s, { caption: "custom", band: 10 });
      }
      files.push(...added);
      clearHistory();
      film();
      sync();
      tell(
        demo
          ? "Drag to reframe. Scroll over the print to zoom, or choose Crop."
          : "Photos opened. Layout applies to the set. Each photo keeps its own crop.",
      );
    } catch (e) {
      for (const f of added) f.preview.close();
      throw e;
    } finally {
      lock(false);
    }
  }
  let append = false;
  for (const k of ["add", "open"])
    click(k, () => {
      append = k === "add";
      $("file").click();
    });
  $("file").onchange = safe(() => {
    const list = [...$("file").files];
    $("file").value = "";
    return open(list, append);
  });
  click("example", () => open());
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
    if (!$("gallery").open && !$("dialog").open) return open([...e.dataTransfer.files]);
  });
  root.onpaste = safe((e) => {
    if (
      !$("gallery").open &&
      !$("dialog").open &&
      !e.target.closest("input,textarea") &&
      e.clipboardData.files.length
    ) {
      e.preventDefault();
      return open([...e.clipboardData.files]);
    }
  });
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  click("saveProfile", () => {
    E.plan(s, files.length);
    download(
      new Blob(
        [
          JSON.stringify(
            { type: "photozone.print.v1", settings: { ...s, logoId: undefined }, unit },
            null,
            2,
          ),
        ],
        {
          type: "application/json",
        },
      ),
      "print-layout.json",
    );
  });
  click("loadProfile", () => $("recipe").click());
  $("recipe").onchange = safe(async () => {
    const f = $("recipe").files[0];
    $("recipe").value = "";
    if (!f) return;
    if (f.size > 8192) throw Error("Choose a small JSON print layout.");
    const data = JSON.parse(await f.text());
    if (data?.type !== "photozone.print.v1" || !data.settings || !Object.hasOwn(units, data.unit))
      throw Error("Invalid layout.");
    const next = { ...E.settings(data.settings), ...D.normalize(data.settings) };
    E.plan(next, files.length);
    record();
    switchMode(next.mode);
    resetFrames();
    individual = false;
    zoomFrame = false;
    slot = 0;
    s = next;
    unit = data.unit;
    overview = true;
    page = 0;
    sync();
    tell("Layout loaded. Check each crop before printing.");
  });

  function selectedPages() {
    return $("which").value === "all" ? plan.pages : [plan.pages[page]];
  }
  function options() {
    const format = $("format").value,
      pages = selectedPages(),
      total = pages.length;
    const { w, h } = E.check(pages[0], s);
    const min = Math.floor(
      Math.min(...pages.flatMap((p) => p.cells.map((c) => E.placement(c, look(c), photo(c)).ppi))) + 0.00001,
    );
    $("quality").closest("label").hidden = format === "png";
    $("which").closest("label").hidden = plan.pages.length === 1;
    range("quality", +$("quality").value);
    set(
      "summary",
      total +
        " page" +
        (total > 1 ? "s" : "") +
        " · " +
        measure(pages[0].w, pages[0].h) +
        " · " +
        w +
        " × " +
        h +
        " px at " +
        s.ppi +
        " PPI. " +
        (min < s.ppi ? "Lowest available detail is " + min + " PPI. Some images will be enlarged. " : "") +
        (format === "pdf"
          ? "Pages are flattened to JPEG in the PDF."
          : total > 1
            ? "Images will download as a ZIP."
            : "Density metadata included."),
    );
  }
  for (const id of ["format", "which", "quality"]) $(id).oninput = options;
  click("export", () => {
    $("which").value = "all";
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
  async function paintPage(p, load, format, quality) {
    const { w, h } = E.check(p, s),
      canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    try {
      const g = canvas.getContext("2d", { alpha: false });
      if (!g) throw Error("Canvas unavailable. Try a lower PPI.");
      g.scale(w / p.w, h / p.h);
      R.start(g, p, s);
      for (const c of p.cells) {
        const cfg = look(c);
        R.paint(g, c, cfg, photo(c), await load(c.i), logos.get(cfg.logoId));
      }
      R.finish(g, p, s);
      const image = await new Promise((resolve) =>
        canvas.toBlob(resolve, format === "png" ? "image/png" : "image/jpeg", quality),
      );
      if (!image) throw Error("This browser could not encode the sheet. Lower the PPI.");
      return new Uint8Array(await image.arrayBuffer());
    } finally {
      canvas.width = canvas.height = 1;
    }
  }
  async function save(cloud) {
    const format = $("format").value,
      pages = selectedPages(),
      quality = +$("quality").value / 100;
    const ext = format === "jpeg" ? "jpg" : format;
    const name = "photozone-" + s.mode;
    let last = -1,
      img,
      out,
      total = 0;
    async function load(i) {
      if (i !== last) {
        img?.close();
        img = await decode(files[i].file);
        last = i;
      }
      return img;
    }
    lock(true, "Preparing print…");
    $("progress").hidden = false;
    $("progress").value = 0;
    try {
      await document.fonts.ready;
      const doc = format === "pdf" ? await PDFLib.PDFDocument.create() : null;
      const zip = !doc && pages.length > 1 ? new JSZip() : null;
      if (doc) {
        doc.setCreator("PhotoZone Print Studio");
        doc.setTitle(names[s.mode]);
      }
      for (const [i, p] of pages.entries()) {
        set("exportStatus", "Rendering page " + (i + 1) + " of " + pages.length);
        const data = await paintPage(p, load, format, quality);
        total += data.byteLength;
        if (total > 200000000)
          throw Error("This export exceeds 200 MB. Lower the resolution or export fewer photos.");
        if (doc) {
          const w = p.w * E.pt,
            h = p.h * E.pt,
            b = s.mode === "print" ? s.bleed * E.pt : 0;
          const sheet = doc.addPage([w, h]);
          sheet.setTrimBox(b, b, w - 2 * b, h - 2 * b);
          sheet.setBleedBox(0, 0, w, h);
          sheet.drawImage(await doc.embedJpg(data), { x: 0, y: 0, width: w, height: h });
        } else {
          const dense = E.density(data, s.ppi);
          if (zip) zip.file(name + "-" + String(i + 1).padStart(3, "0") + "." + ext, dense);
          else out = new Blob([dense], { type: "image/" + format });
        }
        $("progress").value = (i + 1) / pages.length;
      }
      if (doc) out = new Blob([await doc.save()], { type: "application/pdf" });
      if (zip) out = await zip.generateAsync({ type: "blob" });
      const filename =
        name +
        (pages.length === 1 && plan.pages.length > 1 ? "-" + (page + 1) : "") +
        "." +
        (zip ? "zip" : ext);
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        $("dialog").close();
        await window.PZCCloudSave.save([{ name: filename, blob: out }], {
          folder: "Tools/Photo Print Studio",
        });
      } else {
        download(out, filename);
        $("dialog").close();
      }
      tell(filename + " · " + (out.size / 1e6).toFixed(2) + " MB");
    } catch (e) {
      set("exportStatus", e.message);
      tell(e.message, true);
    } finally {
      img?.close();
      lock(false);
      $("progress").hidden = true;
    }
  }
  click("download", () => save(false));
  if ($("cloud")) click("cloud", () => save(true));
  // Only create preview canvases for the visible page of designs.
  const modal = $("gallery"),
    perPage = 36;
  let catalog,
    results = [],
    favorites = new Set(),
    savedOnly = false,
    browsePage = 0,
    chosen,
    drawToken = 0,
    scrollAt = 0;
  const favoritesKey = "pz-print-stars-v1";
  try {
    favorites = new Set(JSON.parse(localStorage.getItem(favoritesKey) || "[]"));
  } catch {}
  function filters(key, label, entries) {
    $(key).add(new Option(label, ""));
    for (const entry of entries) $(key).add(new Option(entry[1], entry[0]));
    $(key).onchange = search;
  }
  filters("kind", "All layouts", Object.entries(names));
  filters(
    "genre",
    "All collections",
    [...new Set(D.styles.map((t) => t[1]))].map((x) => [x, x]),
  );
  filters(
    "palette",
    "All colors",
    D.palettes.map(([n], i) => [String(i), n]),
  );
  function layoutFor(t) {
    const base = {
      ...E.defaults,
      ...t.config,
      ppi: s.ppi,
      brightness: s.brightness,
      contrast: s.contrast,
      color: s.color,
      mono: s.mono,
      border: 0,
    };
    for (const name of brand) base[name] = s[name] ?? D.defaults[name];
    const cell = E.plan(base, 1).pages[0].cells[0];
    return { ...base, ...D.scaled(t, cell) };
  }
  function templatePhoto(f, mode) {
    const pose = mode === s.mode ? f.crop : f.crops[mode] || freshCrop(mode);
    return { ...describe(f), ...pose };
  }
  function thumbnail(canvas, t, large = false) {
    const cfg = layoutFor(t),
      p = E.plan(cfg, cfg.mode === "contact" ? Math.max(files.length, cfg.columns * cfg.rows) : 1);
    const sheet = p.maps[0] || p.pages[0];
    const width = large ? 900 : 340,
      height = large ? 600 : 228;
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext("2d");
    const k = Math.min((width - 36) / sheet.w, (height - 32) / sheet.h);
    g.translate((width - sheet.w * k) / 2, (height - sheet.h * k) / 2);
    g.scale(k, k);
    g.shadowBlur = large ? 14 : 7;
    g.shadowColor = "#15233335";
    g.fillStyle = cfg.paper;
    g.fillRect(0, 0, sheet.w, sheet.h);
    g.shadowBlur = 0;
    R.start(g, sheet, cfg);
    for (const c of sheet.cells) {
      const f = cfg.mode === "contact" ? files[c.i] : current();
      if (!f) {
        g.save();
        g.globalAlpha = 0.22;
        g.fillStyle = cfg.ink;
        g.fillRect(c.x + cfg.border, c.y + cfg.border, c.w - 2 * cfg.border, c.h - 2 * cfg.border);
        g.restore();
        continue;
      }
      const local = f.frames[cfg.mode + ":" + (cfg.mode === "copies" ? sheet.cells.indexOf(c) : 0)] || {};
      const adjusted = { ...cfg };
      for (const k of brand) if (k in local) adjusted[k] = local[k];
      R.paint(
        g,
        c,
        adjusted,
        { ...templatePhoto(f, cfg.mode), ...local.crop, title: local.title ?? f.title },
        f.preview,
        logos.get(adjusted.logoId),
      );
    }
    R.finish(g, sheet, cfg);
  }
  function card(t) {
    const el = document.createElement("button"),
      canvas = document.createElement("canvas"),
      strong = document.createElement("strong"),
      small = document.createElement("small");
    el.type = "button";
    el.dataset.design = t.id;
    strong.textContent = (favorites.has(t.id) ? "★ " : "") + t.name;
    small.textContent = t.format + " · " + names[t.mode];
    el.append(canvas, strong, small);
    el.onclick = () => detail(t);
    return el;
  }
  function tiles(el, entries) {
    const token = ++drawToken;
    const buttons = entries.map(card);
    el.replaceChildren(...buttons);
    let i = 0;
    function paint() {
      if (token !== drawToken || !modal.open) return;
      const end = performance.now() + 10;
      while (i < entries.length && performance.now() < end) {
        thumbnail(buttons[i].firstChild, entries[i]);
        i++;
      }
      if (i < entries.length) requestAnimationFrame(paint);
    }
    requestAnimationFrame(paint);
  }
  function listing() {
    $("browser").hidden = false;
    $("detailPanel").hidden = true;
    const pages = Math.max(1, Math.ceil(results.length / perPage));
    browsePage = E.clamp(browsePage, 0, pages - 1);
    set(
      "templateCount",
      results.length.toLocaleString("en-US") +
        " matches · " +
        D.styles.length +
        " frame designs × " +
        D.palettes.length +
        " palettes × " +
        D.layouts.length +
        " formats in the full library",
    );
    set(
      "pageInfo",
      results.length
        ? "Page " + (browsePage + 1) + " of " + pages
        : "No matches. Try another color or reset the filters.",
    );
    $("backPage").disabled = browsePage === 0;
    $("nextPage").disabled = browsePage >= pages - 1;
    press($("saved"), savedOnly);
    tiles($("cards"), results.slice(browsePage * perPage, (browsePage + 1) * perPage));
    modal.scrollTop = 0;
  }
  function search() {
    const q = $("query")
      .value.toLowerCase()
      .trim()
      .replace(/(\d)\s*[x×]\s*(\d)/g, "$1x$2")
      .split(/\s+/)
      .filter((x) => !["the", "a", "print", "template", "photo", "with"].includes(x));
    const kind = $("kind").value,
      genre = $("genre").value,
      palette = $("palette").value;
    results = catalog.filter(
      (t) =>
        (!savedOnly || favorites.has(t.id)) &&
        (!kind || t.mode === kind) &&
        (!genre || t.genre === genre) &&
        (!palette || +palette === t.palette) &&
        q.every((w) => t.index.includes(w)),
    );
    browsePage = 0;
    listing();
  }
  function detail(t) {
    if (!$("browser").hidden) scrollAt = modal.scrollTop;
    chosen = t;
    $("browser").hidden = true;
    $("detailPanel").hidden = false;
    set("designName", t.name);
    set("designInfo", t.genre + " · " + names[t.mode] + " · " + t.format + " · #" + (t.id + 1));
    set("favorite", favorites.has(t.id) ? "★ Saved" : "☆ Save favorite");
    set("templateError", "");
    set(
      "target",
      "Use the full template for all photos, or keep your paper size and apply the finish to " +
        (individual ? "the selected frame." : "all frames."),
    );
    set("templateCount", "Preview with your photos");
    const cfg = layoutFor(t);
    if (t.mode === "contact" && files.length < cfg.columns * cfg.rows)
      set("target", $("target").textContent + " Shaded empty slots stay blank in print.");
    $("swatches").replaceChildren(
      ...[cfg.paper, cfg.ink, cfg.accent].map((v) => {
        const el = document.createElement("span");
        el.style.backgroundColor = v;
        el.title = v;
        return el;
      }),
    );
    thumbnail($("sample"), t, true);
    const peers = catalog.filter(
      (v) => v.id !== t.id && v.layout === t.layout && (v.style === t.style || v.palette === t.palette),
    );
    tiles($("related"), peers);
    modal.scrollTop = 0;
    $("backGrid").focus({ preventScroll: true });
  }
  click("templates", () => {
    catalog ??= Array.from({ length: D.total }, (_, i) => D.design(i));
    modal.showModal();
    search();
    $("query").focus();
  });
  $("query").oninput = search;
  click("saved", () => {
    savedOnly = !savedOnly;
    search();
  });
  click("clearFilter", () => {
    for (const k of ["query", "kind", "palette", "genre"]) $(k).value = "";
    savedOnly = false;
    search();
  });
  click("dismiss", () => modal.close());
  click("backPage", () => {
    browsePage--;
    listing();
  });
  click("nextPage", () => {
    browsePage++;
    listing();
  });
  click("backGrid", () => {
    if (savedOnly) results = results.filter((t) => favorites.has(t.id));
    listing();
    modal.scrollTop = scrollAt;
  });
  click("favorite", () => {
    if (favorites.has(chosen.id)) favorites.delete(chosen.id);
    else favorites.add(chosen.id);
    set("favorite", favorites.has(chosen.id) ? "★ Saved" : "☆ Save favorite");
    try {
      localStorage.setItem(favoritesKey, JSON.stringify([...favorites]));
    } catch {
      set("templateError", "Favorites are available for this visit only.");
    }
  });
  modal.onclick = (e) => {
    if (e.target !== modal) return;
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close();
  };
  modal.onclose = () => {
    drawToken++;
    $("cards").replaceChildren();
    $("related").replaceChildren();
    $("sample").width = 1;
  };
  function useTemplate(finishOnly) {
    try {
      const t = chosen;
      if (finishOnly) {
        if (!plan) throw Error("Fix the current layout or choose Use this template.");
        const style = D.scaled(t, plan.pages[0].cells[0]);
        record();
        applyLook(style);
      } else {
        const config = layoutFor(t);
        const output = E.plan(config, files.length);
        if (!E.resolution(output.pages[0], config.ppi).valid) config.ppi = 240;
        record();
        switchMode(t.mode);
        s = config;
        for (const file of files)
          for (const [k, props] of Object.entries(file.frames)) {
            if (k.startsWith(s.mode + ":"))
              for (const field of Object.keys({ ...t.look, border: 0, band: 0 })) delete props[field];
          }
        slot = 0;
        individual = false;
        zoomFrame = false;
        page = 0;
        overview = true;
      }
      tab = "style";
      modal.close();
      sync();
      tell(t.name + " applied. Undo to restore the previous design.");
    } catch (err) {
      set("templateError", err.message);
    }
  }
  click("useDesign", () => useTemplate(false));
  click("useStyle", () => useTemplate(true));

  safe(() => open())();
})();
