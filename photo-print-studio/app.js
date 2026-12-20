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
  function snapshot() {
    return structuredClone({
      s,
      index,
      page,
      overview,
      unit,
      layouts,
      items: files.map((f) => ({ crop: f.crop, crops: f.crops, title: f.title })),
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
    ({ s, index, page, overview, layouts, unit } = state);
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
    $("color").disabled = busy || !current() || s.mono;
    $("band").disabled = busy || !current() || s.caption === "none";
    $("applyAll").disabled = busy || files.length < 2;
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
    for (const k of ["paper", "ink", "caption"]) $(k).value = s[k];
    for (const k of ["marks", "mono"]) $(k).checked = s[k];
    for (const k of sliders) range(k, s[k] ?? current()?.crop[k] ?? E.crop[k]);
    $("preset").value = preset(s.width, s.height);
    $("stock").value = preset(s.sw, s.sh);
    set("title", names[s.mode]);
    $("titleBox").hidden = s.caption !== "custom";
    if (skip !== "captionText") $("captionText").value = current()?.title || "";
    for (const [k, v] of Object.entries({
      mode: s.mode,
      units: unit,
      density: String(s.ppi),
      tab,
      fit: current()?.crop.fit,
    })) {
      for (const el of many("[data-" + k + "]")) press(el, el.dataset[k] === v);
    }
    for (const el of many("[data-photo]")) press(el, +el.dataset.photo === index);
    press($("mirror"), !!current()?.crop.mirror);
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
    const swapNative = current().crop.rot % 180 !== 0;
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
      if (s.mode === "poster") {
        if (plan.pages[page]?.cells[0].i !== index) page = index * plan.capacity;
      } else page = s.mode === "contact" ? Math.floor(index / plan.capacity) : index;
      const output = plan.pages[page];
      shown = s.mode === "poster" && overview ? plan.maps[index] : output;
      const px = E.resolution(output, s.ppi);
      const cell = shown.cells.find((c) => c.i === index);
      const pos = E.placement(cell, s, describe(current()));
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
      R.paint(ctx, c, s, describe(f), f.preview);
    }
    R.finish(ctx, shown, s);
    R.guides(ctx, shown, s, k, index, $("grid").checked, $("safe").checked);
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
      (k in s ? s : current().crop)[k] = +el.value;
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
      s[k] = $(k).type === "checkbox" ? $(k).checked : $(k).value;
      if (k === "caption" && s.caption !== "none" && !s.band) s.band = 8;
      sync();
    };
  }
  $("captionText").oninput = () => {
    record("captionText" + index);
    current().title = $("captionText").value;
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
    layouts[s.mode] = { ...s };
    for (const f of files) {
      f.crops[s.mode] = { ...f.crop };
      f.crop = f.crops[mode] || freshCrop(mode);
    }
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
  }
  function crop(values) {
    record();
    Object.assign(current().crop, values);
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
          if (v === "edge") Object.assign(s, { border: 0, line: 0, caption: "none" });
          else
            Object.assign(s, {
              paper: { white: "#ffffff", slate: "#344255", black: "#101317" }[v],
              ink: v === "white" ? "#172633" : "#ffffff",
              border: s.border || 5,
            });
        }
        sync();
      };

  function pick(i) {
    if (!files[i] || busy) return;
    index = i;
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
  click("rotate", () => crop({ rot: (current().crop.rot + 90) % 360 }));
  click("turnRight", () => $("rotate").click());
  click("turnLeft", () => crop({ rot: (current().crop.rot + 270) % 360 }));
  click("center", () => crop({ x: 50, y: 50 }));
  click("mirror", () => crop({ mirror: !current().crop.mirror }));
  click("cropReset", () => crop(freshCrop(s.mode)));
  click("applyAll", () => {
    record();
    for (const f of files) f.crop = { ...current().crop };
    sync();
    tell("Crop copied to all photos.");
  });
  click("neutral", () => {
    record();
    Object.assign(s, { color: 100, contrast: 100, brightness: 100, mono: false });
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
    Object.assign(s, { width, height, border: 0, line: 0, bleed: 0, caption: "none" });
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
    pick(c.i);
    cv.focus({ preventScroll: true });
    cv.setPointerCapture(e.pointerId);
    const pos = E.placement(c, s, describe(current()));
    drag = {
      x: e.clientX,
      y: e.clientY,
      a: (pos.box.w - pos.w) * stage.k,
      b: (pos.box.h - pos.h) * stage.k,
      start: { ...current().crop },
    };
  };
  cv.onpointermove = (e) => {
    if (!drag || !cv.hasPointerCapture(e.pointerId)) return;
    if (!drag.started) {
      record();
      drag.started = true;
    }
    const { x, y, a, b, start } = drag;
    if (Math.abs(a) > 0.1) current().crop.x = E.clamp(start.x + (100 * (e.clientX - x)) / a, 0, 100);
    if (Math.abs(b) > 0.1) current().crop.y = E.clamp(start.y + (100 * (e.clientY - y)) / b, 0, 100);
    sync();
  };
  cv.onlostpointercapture = () => {
    drag = null;
  };
  cv.onwheel = (e) => {
    const c = hit(e);
    if (!c || drag || e.ctrlKey || e.metaKey || !e.deltaY) return;
    const z = files[c.i].crop.zoom;
    if (e.deltaY > 0 && z === 100) return;
    e.preventDefault();
    if (index !== c.i) pick(c.i);
    record("wheel" + index);
    current().crop.zoom = E.clamp(z + (e.deltaY < 0 ? 5 : -5), 100, 400);
    sync();
  };
  document.addEventListener("keydown", (e) => {
    if (busy || !files.length || $("dialog").open || e.target.closest("input,select,textarea")) return;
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
      current().crop[k] = E.clamp(
        current().crop[k] + (/Left|Up/.test(e.key) ? -1 : 1) * (e.shiftKey ? 10 : 1),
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
        files = [];
        index = page = 0;
        tab = "size";
        overview = true;
        if (demo) {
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
    if (!$("dialog").open) return open([...e.dataTransfer.files]);
  });
  root.onpaste = safe((e) => {
    if (!$("dialog").open && !e.target.closest("input,textarea") && e.clipboardData.files.length) {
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
      new Blob([JSON.stringify({ type: "photozone.print.v1", settings: s, unit }, null, 2)], {
        type: "application/json",
      }),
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
    const next = E.settings(data.settings);
    E.plan(next, files.length);
    record();
    switchMode(next.mode);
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
      Math.min(...pages.flatMap((p) => p.cells.map((c) => E.placement(c, s, describe(files[c.i])).ppi))) +
        0.00001,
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
      for (const c of p.cells) R.paint(g, c, s, describe(files[c.i]), await load(c.i));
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
  safe(() => open())();
})();
