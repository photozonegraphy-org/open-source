"use strict";
(() => {
  const B = Workbench,
    R = StudioRender,
    root = new URL("../", document.currentScript.src);
  const $ = (k) => document.getElementById("pw-" + k),
    lm = document.getElementById("lm");
  const stage = $("stage"),
    canvas = $("canvas"),
    ctx = canvas.getContext("2d");
  const examples = {
    Lake: "saliency-map-generator/assets/lake.jpg",
    Butterfly: "focus-stacking/assets/butterfly.jpg",
    Station: "lens-correction/assets/station.jpg",
    Arch: "sensor-dust-remover/assets/arch.jpg",
  };
  const node = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text != null) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const button = (title, fn) => {
    const b = node("button", title);
    b.onclick = fn;
    return b;
  };
  const status = (s, error = false) => {
    $("status").textContent = s;
    $("status").classList.toggle("error", error);
  };
  const fonts = new Map(),
    max = 1050;
  let original,
    base,
    result,
    W,
    H,
    name = "",
    ops = [],
    redo = [],
    id = "crop",
    draft,
    selectedGroup = "Essentials";
  let pan = false;
  let token = 0,
    revision = 0,
    raf = 0,
    gesture = null,
    mode = "",
    worker,
    workerUrl,
    busy = false,
    maskCache = {},
    fontPending = false,
    valid = false;
  const spec = () => B.tools[id],
    aiTool = () => spec().group === "AI & auto" && !id.startsWith("auto"),
    brush = () => spec().group === "Brushes";
  function pending() {
    return (
      draft &&
      id !== "compress" &&
      (!brush() || draft.paths.length) &&
      !(id === "crop" && draft.w === W && draft.h === H) &&
      !(id === "resize" && draft.w === W && draft.h === H)
    );
  }
  const labels = {
    crop: "Drag to crop, pull a corner to resize or drag inside to move. You can also enter pixels.",
    resize: "Set the output dimensions in pixels. Turn off linked proportions to stretch the image.",
    compress:
      "Choose a quality limit or a target file size. The original dimensions are kept unless you resize first.",
    replace: "Tap the photo to sample a color to replace.",
    splash: "Tap the photo to choose the color to retain.",
    logo: "Choose an image, then click the photo to position it.",
  };
  const keywords = {
    cut: "remove background transparent",
    defocus: "bokeh",
    mono: "grayscale black white",
    resize: "dimensions scale pixels",
    compress: "reduce size export quality kb jpeg webp",
    text: "font typography write",
    water: "copyright logo",
    level: "horizon rotate",
    pad: "margin",
    back: "replace background",
    paint: "draw pencil freehand",
    balance: "rgb",
    erase: "transparency",
  };
  function menu() {
    const search = $("search").value.trim().toLowerCase().split(/\s+/);
    const nav = $("menu");
    nav.replaceChildren();
    let count = 0;
    for (const [group, entries] of Object.entries(B.groups)) {
      const matches = Object.values(entries).filter((t) =>
        search.every((x) => (group + " " + t.title + " " + (keywords[t.id] || "")).toLowerCase().includes(x)),
      );
      if (!matches.length) continue;
      count += matches.length;
      const open = !!search[0] || group === selectedGroup;
      const header = button(group, () => {
        selectedGroup = group;
        $("search").value = "";
        menu();
      });
      header.className = "pw-cat";
      header.append(node("span", open ? "−" : "+"));
      header.setAttribute("aria-expanded", open);
      nav.append(header);
      if (open)
        for (const t of matches) {
          const b = button(t.title, () => {
            choose(t.id);
            lm.classList.remove("pw-show");
          });
          b.dataset.tool = t.id;
          b.setAttribute("aria-pressed", t.id === id);
          nav.append(b);
        }
    }
    if (!count) nav.append(node("p", "No matching tools. Try a shorter search."));
    $("num").textContent = count + " tools";
  }
  $("search").oninput = menu;
  $("browse").onclick = () => lm.classList.add("pw-show");
  $("hide").onclick = () => lm.classList.remove("pw-show");
  function control(label, input) {
    const wrap = node("label", label);
    wrap.append(input);
    $("fields").append(wrap);
    return wrap;
  }
  function select(options) {
    const e = node("select");
    for (const v of options) e.add(new Option(v, v));
    return e;
  }
  function updateBox() {
    for (const k of ["x", "y", "w", "h"]) {
      const el = $("v-" + k);
      if (el) el.value = draft[k];
    }
  }
  function boxControls() {
    const crop = id === "crop";
    const pair = node("div", null, "pw-pair");
    const lock = node("input");
    lock.type = "checkbox";
    lock.checked = true;
    for (const k of crop ? ["x", "y", "w", "h"] : ["w", "h"]) {
      const input = node("input");
      input.type = "number";
      input.id = "pw-v-" + k;
      input.min = "xy".includes(k) ? 0 : 1;
      input.value = draft[k];
      input.max = 10000;
      const label = node("label", { x: "Left", y: "Top", w: "Width", h: "Height" }[k] + " (px)");
      label.append(input);
      pair.append(label);
      input.oninput = () => {
        draft[k] = Number(input.value);
        if (crop && ratioValue() && (k === "w" || k === "h")) {
          const other = k === "w" ? "h" : "w";
          draft[other] = Math.max(1, Math.round(draft[k] * (k === "w" ? 1 / ratioValue() : ratioValue())));
          $("v-" + other).value = draft[other];
        }
        if (!crop && lock.checked) {
          const other = k === "w" ? "h" : "w";
          draft[other] = Math.max(1, Math.round(draft[k] * (k === "w" ? H / W : W / H)));
          $("v-" + other).value = draft[other];
        }
        queue();
      };
    }
    $("fields").append(pair);
    if (crop) {
      const ratio = select(["Free crop", "1:1", "4:5", "3:2", "2:3", "16:9", "9:16", "4:3"]);
      ratio.id = "pw-ratio";
      control("Aspect ratio", ratio);
      ratio.onchange = () => {
        const r = ratioValue() || W / H;
        draft.w = Math.min(W, Math.round(H * r));
        draft.h = Math.min(H, Math.round(W / r));
        draft.x = Math.floor((W - draft.w) / 2);
        draft.y = Math.floor((H - draft.h) / 2);
        updateBox();
        queue();
      };
      $("fields").append(
        button("Use full photo", () => {
          ratio.value = "Free crop";
          ratio.onchange();
        }),
      );
    } else {
      control("Link proportions", lock).className = "pw-check";
      const line = node("div", null, "pw-row");
      for (const pct of [25, 50, 75, 100, 150, 200])
        line.append(
          button(pct + "%", () => {
            draft.w = Math.max(1, Math.round((W * pct) / 100));
            draft.h = Math.max(1, Math.round((H * pct) / 100));
            updateBox();
            queue();
          }),
        );
      $("fields").append(line);
    }
  }
  function ratioValue() {
    const [a, b] = $("ratio").value.split(":").map(Number);
    return a / b;
  }
  async function loadFont() {
    const slug = draft.font,
      owner = draft;
    fontPending = true;
    queue();
    try {
      if (!fonts.has(slug)) {
        const f = WMFonts.find((x) => x.slug === slug);
        fonts.set(
          slug,
          Promise.all(
            f.subsets.map(async (s) => {
              const url = new URL("watermark/fonts/" + slug + "-" + s + ".woff2", root);
              const face = await new FontFace("pw-" + slug, 'url("' + url.href + '")').load();
              document.fonts.add(face);
            }),
          ),
        );
      }
      await fonts.get(slug);
      if (owner === draft && draft.font === slug) {
        fontPending = false;
        queue();
      }
    } catch {
      fonts.delete(slug);
      if (owner === draft && draft.font === slug) {
        fontPending = false;
        draft.font = "";
        status("Font unavailable. Choose another family.", true);
        queue();
      }
    }
  }
  function controls() {
    $("fields").replaceChildren();
    $("group").textContent = spec().group;
    $("heading").textContent = spec().title;
    $("help").textContent =
      labels[id] ||
      (aiTool()
        ? "Choose a model to find the subject locally. Check the edges before applying."
        : brush()
          ? "Paint on the photo. Each stroke uses the current brush settings."
          : "x" in draft && "y" in draft
            ? "Click the photo to set the position."
            : "Check the preview, then apply this tool or export directly.");
    $("apply").textContent = id === "compress" ? "Check output size" : "Apply edit";
    if (id === "crop" || id === "resize") boxControls();
    if (aiTool()) {
      const model = node("select");
      model.id = "pw-model";
      model.add(new Option("General · U²-NetP · 4.6 MB", "u2netp"));
      model.add(new Option("Portrait · MODNet · 6.6 MB", "modnet"));
      control("AI model", model);
      const run = button("Run on device", () => infer(model.value));
      run.id = "pw-run";
      $("fields").append(
        run,
        node("p", "First use loads a shared 10.7 MB runtime. The photo stays on your device."),
      );
      model.onchange = () => {
        draft.mask = maskCache[model.value];
        queue();
      };
      draft.mask = maskCache[model.value];
    }
    if (id === "logo") {
      const f = node("input");
      f.type = "file";
      f.accept = "image/jpeg,image/png,image/webp";
      control("Logo file", f);
      f.onchange = async () => {
        const owner = draft;
        try {
          const image = await decode(f.files[0]);
          if (owner === draft) {
            owner.logo = R.scaled(image, image.width, image.height, 2000);
            queue();
          }
          image.close();
        } catch (e) {
          status(e.message, true);
        }
      };
    }
    for (const [k, field] of Object.entries(spec().controls)) {
      let e = node("input");
      if (field.values) e = select(field.values);
      else if (field.type === "font") {
        const search = node("input");
        search.type = "search";
        search.placeholder = "Find a font";
        control(WMFonts.length + " local fonts", search);
        e = node("select");
        const refresh = () => {
          const list = WMFonts.filter((f) =>
            f.name.toLowerCase().includes(search.value.trim().toLowerCase()),
          );
          e.replaceChildren(
            new Option(list.length ? "Choose a family" : "No matches", ""),
            ...list.map((f) => new Option(f.name, f.slug)),
          );
          e.value = list.some((f) => f.slug === draft.font) ? draft.font : "";
        };
        search.oninput = refresh;
        refresh();
      } else if (field.type) {
        e.type = field.type;
        if (e.type === "text") e.maxLength = 140;
      } else {
        e.type = "range";
        e.min = field.min;
        e.max = field.max;
      }
      e.id = "pw-v-" + k;
      e.value = draft[k];
      const label = control(field.label, e);
      if (e.type === "range") {
        label.className = "pw-slider";
        label.append(node("output", e.value));
      }
      e.oninput = () => {
        if (field.type === "font" && !e.value) return;
        draft[k] = e.type === "range" ? +e.value : e.value;
        if (e.type === "range") label.lastChild.textContent = e.value;
        if (field.type === "font") loadFont();
        queue();
      };
    }
    if (draft.font) loadFont();
    if (brush())
      $("fields").append(
        button("Undo stroke", () => {
          draft.paths.pop();
          queue();
        }),
      );
  }
  function choose(next) {
    if (!original || busy) return;
    revision++;
    gesture = null;
    mode = "";
    pan = false;
    fontPending = false;
    id = next;
    selectedGroup = spec().group;
    draft = B.create(id, W, H);
    controls();
    menu();
    queue();
  }
  function fit() {
    if (canvas.width < 1) return;
    const k =
      Math.min((stage.clientWidth - 24) / canvas.width, (stage.clientHeight - 24) / canvas.height) *
      +$("zoom").value;
    canvas.style.width = canvas.width * k + "px";
    canvas.style.height = canvas.height * k + "px";
  }
  new ResizeObserver(fit).observe(stage);
  $("zoom").onchange = () => {
    fit();
    stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
    stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
  };
  $("expand").onclick = () => {
    $("expand").textContent = lm.classList.toggle("lm-big") ? "Collapse" : "Expand";
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("modal").open) {
      if (lm.classList.contains("pw-show")) lm.classList.remove("pw-show");
      else if (lm.classList.contains("lm-big")) $("expand").click();
    }
  });
  function display() {
    if (!base) return;
    const img = mode === "before" || (id === "crop" && !mode) ? base : result || base;
    canvas.width = img.width;
    canvas.height = img.height;
    const w = canvas.width,
      h = canvas.height;
    ctx.drawImage(img, 0, 0);
    $("compare").hidden = mode !== "split";
    for (const key of ["before", "split"]) $(key).setAttribute("aria-pressed", mode === key);
    if (mode === "split") {
      const x = Math.round((w * +$("divider").value) / 100);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, x, h);
      ctx.clip();
      ctx.clearRect(0, 0, x, h);
      const scale = Math.min(w / base.width, h / base.height);
      ctx.drawImage(
        base,
        (w - base.width * scale) / 2,
        (h - base.height * scale) / 2,
        base.width * scale,
        base.height * scale,
      );
      ctx.restore();
      ctx.fillStyle = "#fff";
      ctx.fillRect(x, 0, 1, h);
    }
    if (!mode && id === "crop" && valid) {
      const x = (draft.x * w) / W,
        y = (draft.y * h) / H,
        a = (draft.w * w) / W,
        b = (draft.h * h) / H;
      ctx.fillStyle = "#091d2a99";
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(x, y, a, b);
      ctx.fill("evenodd");
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, a, b);
      ctx.strokeStyle = "#ffffff99";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const t of [1 / 3, 2 / 3]) {
        ctx.moveTo(x + a * t, y);
        ctx.lineTo(x + a * t, y + b);
        ctx.moveTo(x, y + b * t);
        ctx.lineTo(x + a, y + b * t);
      }
      ctx.stroke();
      ctx.fillStyle = "white";
      const size = Math.max(4, Math.min(w, h) * 0.015);
      for (const X of [x, x + a])
        for (const Y of [y, y + b]) ctx.fillRect(X - size / 2, Y - size / 2, size, size);
    }
    $("pan").setAttribute("aria-pressed", pan);
    canvas.style.cursor = pan
      ? "grab"
      : mode
        ? "default"
        : brush() || id === "crop" || "source" in draft || "x" in draft
          ? "crosshair"
          : "default";
    fit();
  }
  function render() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (!base || !draft) return;
    valid = false;
    try {
      if (fontPending) throw Error("Loading typeface…");
      if ("font" in draft && !draft.font) throw Error("Select a typeface.");
      if (draft.text !== undefined && !draft.text.trim()) throw Error("Enter text to place on the photo.");
      if (id === "crop" && (!Number.isInteger(draft.x) || !Number.isInteger(draft.y)))
        throw Error("Use whole pixels.");
      if (result && result !== base) result.width = 0;
      result = null;
      if (!pending()) result = base;
      else result = R.render(base, draft, W, H, max);
      const [w, h] = B.dims(W, H, draft);
      $("dims").textContent = w + " × " + h + " px";
      valid = true;
      $("note").textContent = "";
    } catch (e) {
      $("note").textContent = e.message;
      result = base;
      $("dims").textContent = W + " × " + H + " px";
    }
    $("apply").disabled = busy || !valid || (!pending() && id !== "compress");
    $("export").disabled = busy || $("grid").inert || !valid;
    $("undo").disabled = busy || $("grid").inert || !ops.length;
    $("redo").disabled = busy || $("grid").inert || !redo.length;
    $("steps").textContent =
      ops.length + " applied" + (pending() && valid ? " · Previewing " + spec().title : "");
    display();
  }
  function queue() {
    if (!raf) raf = requestAnimationFrame(render);
  }
  for (const key of ["before", "split"])
    $(key).onclick = () => {
      mode = mode === key ? "" : key;
      display();
    };
  $("divider").oninput = display;
  $("pan").onclick = () => {
    pan = !pan;
    if (pan && $("zoom").value === "1") {
      $("zoom").value = "2";
      $("zoom").onchange();
    }
    display();
  };
  function position(e) {
    const b = canvas.getBoundingClientRect(),
      unit = (v) => Math.min(1, Math.max(0, v));
    return [unit((e.clientX - b.left) / b.width), unit((e.clientY - b.top) / b.height)];
  }
  function point(e) {
    if (gesture.pan) {
      stage.scrollLeft = gesture.left - e.clientX;
      stage.scrollTop = gesture.top - e.clientY;
      return;
    }
    const [x, y] = position(e);
    if (id === "crop") {
      const left = gesture.point[0] * W,
        top = gesture.point[1] * H;
      let u = x * W,
        v = y * H;
      if (gesture.move) {
        draft.x = Math.min(W - draft.w, Math.max(0, Math.round(gesture.x + u - left)));
        draft.y = Math.min(H - draft.h, Math.max(0, Math.round(gesture.y + v - top)));
      } else {
        const ratio = ratioValue();
        if (ratio) {
          const a = Math.min(Math.abs(left - u), Math.abs(top - v) * ratio);
          u = left + Math.sign(u - left) * a;
          v = top + (Math.sign(v - top) * a) / ratio;
        }
        draft.x = Math.min(W - 1, Math.round(Math.min(left, u)));
        draft.y = Math.min(H - 1, Math.round(Math.min(top, v)));
        draft.w = Math.max(1, Math.min(W - draft.x, Math.round(Math.abs(left - u))));
        draft.h = Math.max(1, Math.min(H - draft.y, Math.round(Math.abs(top - v))));
      }
      updateBox();
    } else if (brush()) draft.paths.at(-1).push([x, y]);
    else if ("source" in draft) {
      const d = base
        .getContext("2d")
        .getImageData(
          Math.min(base.width - 1, Math.floor(x * base.width)),
          Math.min(base.height - 1, Math.floor(y * base.height)),
          1,
          1,
        ).data;
      draft.source = $("v-source").value =
        "#" + [...d.slice(0, 3)].map((v) => v.toString(16).padStart(2, "0")).join("");
    } else if ("x" in draft && "y" in draft && id !== "resize") {
      for (const k of ["x", "y"]) {
        const e = $("v-" + k);
        e.value = draft[k] = Math.round(100 * (k === "x" ? x : y));
        e.parentNode.lastChild.textContent = e.value;
      }
    }
    queue();
  }
  canvas.onpointerdown = (e) => {
    if (busy || gesture || !draft || e.button !== 0) return;
    if (pan) {
      gesture = {
        pan: true,
        id: e.pointerId,
        left: stage.scrollLeft + e.clientX,
        top: stage.scrollTop + e.clientY,
      };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (mode) return;
    const p = position(e),
      x = p[0] * W,
      y = p[1] * H;
    gesture = {
      id: e.pointerId,
      point: p,
      x: draft.x,
      y: draft.y,
      move:
        id === "crop" &&
        pending() &&
        x > draft.x &&
        x < draft.x + draft.w &&
        y > draft.y &&
        y < draft.y + draft.h,
    };
    if (id === "crop" && pending()) {
      const b = canvas.getBoundingClientRect();
      for (const u of [0, 1])
        for (const v of [0, 1]) {
          const cornerX = draft.x + u * draft.w,
            cornerY = draft.y + v * draft.h;
          if ((Math.abs(x - cornerX) * b.width) / W <= 12 && (Math.abs(y - cornerY) * b.height) / H <= 12) {
            gesture.move = false;
            gesture.point = [(draft.x + (1 - u) * draft.w) / W, (draft.y + (1 - v) * draft.h) / H];
          }
        }
    }
    canvas.setPointerCapture(e.pointerId);
    if (brush()) draft.paths.push([]);
    if (id !== "crop") point(e);
  };
  canvas.onpointermove = (e) => {
    if (gesture?.id === e.pointerId) point(e);
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (gesture?.id === e.pointerId) gesture = null;
      };
  function history() {
    const h = $("history");
    h.replaceChildren(node("small", "History"));
    ops.forEach((op, i) => {
      const b = button(i + 1 + " · " + B.tools[op.id].title, () => {
        if (busy || i === ops.length - 1) return;
        while (ops.length > i + 1) redo.push(ops.pop());
        rebuild();
      });
      h.append(b);
    });
    h.scrollLeft = h.scrollWidth;
  }
  function rebuild() {
    maskCache = {};
    if (base) base.width = 0;
    W = original.width;
    H = original.height;
    base = R.scaled(original, W, H, max);
    for (const op of ops) {
      const next = R.render(base, op, W, H, max);
      base.width = 0;
      base = next;
      [W, H] = B.dims(W, H, op);
    }
    result = null;
    history();
    choose("crop");
  }
  $("apply").onclick = () => {
    render();
    if (!valid) return;
    if (id === "compress") {
      openExport();
      return;
    }
    if (!pending()) return;
    if (ops.length >= 50) {
      status("The 50-edit history is full. Export and reopen to continue.", true);
      return;
    }
    ops.push(draft);
    redo = [];
    maskCache = {};
    [W, H] = B.dims(W, H, draft);
    base.width = 0;
    base = result;
    result = null;
    status(spec().title + " applied. Choose your next tool.");
    history();
    choose("crop");
  };
  $("undo").onclick = () => {
    if (!busy && ops.length) {
      redo.push(ops.pop());
      rebuild();
    }
  };
  $("redo").onclick = () => {
    if (!busy && redo.length) {
      ops.push(redo.pop());
      rebuild();
    }
  };
  $("discard").onclick = () => choose("crop");
  $("reset").onclick = () => {
    if (!busy && original) {
      redo = ops.slice().reverse();
      ops = [];
      rebuild();
      status("Original restored. Redo to replay edits.");
    }
  };
  async function decode(f) {
    if (!f || f.size > 40 * 1024 * 1024) throw Error("Use a JPEG, PNG or WebP up to 40 MiB.");
    const b = new Uint8Array(await f.slice(0, 12).arrayBuffer()),
      m = String.fromCharCode(...b);
    if (!(
      (b[0] === 255 && b[1] === 216 && b[2] === 255) ||
      m.startsWith("\x89PNG\r\n\x1a\n") ||
      (m.startsWith("RIFF") && m.slice(8) === "WEBP")
    ))
      throw Error("Choose a still JPEG, PNG or WebP.");
    const img = await PZPhotoInput.decode(f);
    if (!B.valid(img.width, img.height)) {
      img.close();
      throw Error("Maximum 24 MP and 10,000 pixels per side.");
    }
    return img;
  }
  async function openPhoto(file, example) {
    if ((!file && !example) || $("modal").open || busy) return;
    const n = ++token;
    $("grid").inert = true;
    for (const key of ["export", "undo", "redo", "reset"]) $(key).disabled = true;
    status("Opening photo…");
    try {
      if (example) {
        const response = await fetch(new URL(examples[example], root));
        if (!response.ok) throw Error("Example unavailable. Open a photo from your device.");
        file = await response.blob();
      }
      const img = await decode(file);
      if (n !== token || busy || $("modal").open) {
        img.close();
        return;
      }
      if (
        original &&
        (ops.length || (pending() && id !== "crop")) &&
        !confirm("Replace your photo and its edit history? Export first to keep a copy.")
      ) {
        img.close();
        status("Current photo kept.");
        return;
      }
      original?.close();
      original = img;
      name = example || file.name || "Photo";
      $("name").textContent = name + " · " + (file.size / 1048576).toFixed(2) + " MiB";
      $("zoom").value = 1;
      ops = [];
      redo = [];
      $("search").value = "";
      rebuild();
      if (example) {
        const h = Math.round(Math.min(W / 1.5, H) * 0.86),
          w = Math.round(h * 1.5);
        Object.assign(draft, { x: Math.floor((W - w) / 2), y: Math.floor((H - h) / 2), w, h });
        updateBox();
      }
      status(
        example
          ? "Example crop · Drag inside to move it, or start outside to redraw."
          : "Drag to crop, or choose a tool. Apply an edit to keep it.",
      );
    } catch (e) {
      if (n === token) status(e.message, true);
    } finally {
      if (n === token) {
        $("grid").inert = false;
        $("reset").disabled = false;
        queue();
      }
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    openPhoto(f);
  };
  $("ex").onchange = (e) => {
    openPhoto(null, e.target.value);
    e.target.value = "";
  };
  document.addEventListener("pointerdown", (e) => {
    if (lm.classList.contains("pw-show") && !$("nav").contains(e.target)) lm.classList.remove("pw-show");
  });
  lm.ondragover = (e) => {
    e.preventDefault();
    lm.classList.add("lm-drop");
  };
  lm.ondragleave = () => lm.classList.remove("lm-drop");
  lm.ondrop = (e) => {
    e.preventDefault();
    lm.classList.remove("lm-drop");
    openPhoto(e.dataTransfer.files[0]);
  };
  document.addEventListener("paste", (e) => {
    if (e.target.closest?.("input,textarea,[contenteditable]")) return;
    const f = e.clipboardData?.files[0];
    if (f) {
      e.preventDefault();
      openPhoto(f);
    }
  });
  function infer(model) {
    if (busy) return;
    if (maskCache[model]) {
      draft.mask = maskCache[model];
      queue();
      return;
    }
    busy = true;
    render();
    $("run").textContent = "Cancel detection";
    $("run").onclick = () => finish("Detection cancelled.", true);
    $("model").disabled = true;
    function finish(message, stop = false) {
      if (stop) {
        worker?.terminate();
        worker = null;
      }
      busy = false;
      $("run").textContent = "Run on device";
      $("run").onclick = () => infer($("model").value);
      $("model").disabled = false;
      status(message, stop);
      queue();
    }
    try {
      workerUrl ??= URL.createObjectURL(
        new Blob(["(" + window.photoZoneInference.toString() + ")()"], { type: "text/javascript" }),
      );
      worker ??= new Worker(workerUrl);
      const n = model === "modnet" ? 512 : 320;
      const w =
        model === "modnet"
          ? Math.max(32, Math.round((base.width * n) / Math.max(base.width, base.height) / 32) * 32)
          : n;
      const h =
        model === "modnet"
          ? Math.max(32, Math.round((base.height * n) / Math.max(base.width, base.height) / 32) * 32)
          : n;
      const pixels = R.scaled(base, w, h).getContext("2d").getImageData(0, 0, w, h).data;
      worker.onerror = () => finish("AI could not start. Check the local runtime and retry.", true);
      worker.onmessage = ({ data }) => {
        if (data.error) return finish(data.error, true);
        if (data.status) {
          status(data.status);
          $("note").textContent = data.status;
          return;
        }
        const mask = R.make(data.w, data.h),
          g = mask.getContext("2d"),
          im = g.createImageData(data.w, data.h);
        data.mask.forEach((v, i) => (im.data[i * 4 + 3] = v));
        g.putImageData(im, 0, 0);
        maskCache[model] = draft.mask = mask;
        finish("Subject detected on this device. Check the edges before applying.");
      };
      worker.postMessage({ model, pixels, w, h, base: new URL("bg-remover/vendor/", root).href }, [
        pixels.buffer,
      ]);
    } catch (e) {
      finish(e.message, true);
    }
  }
  let output,
    encoded,
    formatName,
    serial = 0,
    timer;
  const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
  function refresh() {
    const run = ++serial;
    clearTimeout(timer);
    encoded = null;
    $("cloud").disabled = $("download").disabled = true;
    const format = $("format").value,
      mime = "image/" + format,
      quality = +$("quality").value / 100;
    $("lossy").hidden = format === "png";
    $("qv").textContent = $("quality").value + "%";
    if (!output) return;
    $("report").textContent = "Checking file size…";
    const goal = format === "png" ? 0 : +$("target").value * 1024;
    if (format !== "png" && !$("target").validity.valid) {
      $("report").textContent = "Enter a whole target between 1 and 100,000 KiB.";
      return;
    }
    timer = setTimeout(async () => {
      try {
        const solid = format === "jpeg" ? R.make(output.width, output.height) : output;
        if (solid !== output) {
          const c = solid.getContext("2d");
          c.fillStyle = "white";
          c.fillRect(0, 0, solid.width, solid.height);
          c.drawImage(output, 0, 0);
        }
        const encode = (q) =>
          new Promise((resolve, reject) =>
            solid.toBlob(
              (b) => (b && b.type === mime ? resolve(b) : reject(Error("Format unavailable. Try PNG."))),
              mime,
              q,
            ),
          );
        let q = quality,
          blob = await encode(q);
        if (goal && blob.size > goal) {
          let lo = 1,
            hi = Math.round(q * 100) - 1;
          blob = await encode(0.01);
          q = 0.01;
          while (run === serial && lo <= hi && blob.size <= goal) {
            const mid = (lo + hi) >> 1,
              b = await encode(mid / 100);
            if (b.size <= goal) {
              q = mid / 100;
              blob = b;
              lo = mid + 1;
            } else hi = mid - 1;
          }
        }
        if (solid !== output) solid.width = 0;
        if (run !== serial) return;
        const size = (blob.size / 1024).toFixed(2) + " KiB";
        if (goal && blob.size > goal) {
          $("report").textContent =
            "At 1% quality the file is " + size + ". Resize the image or increase the target.";
          return;
        }
        encoded = blob;
        formatName = name.replace(/\.[^.]+$/, "") + "-edited." + (format === "jpeg" ? "jpg" : format);
        $("report").textContent =
          size + (format === "png" ? " · Lossless" : " · " + Math.round(q * 100) + "% quality");
        $("cloud").disabled = $("download").disabled = false;
      } catch (e) {
        if (run === serial) $("report").textContent = e.message;
      }
    }, 160);
  }
  async function openExport() {
    render();
    if (!valid || busy) return;
    const edits = pending() ? [...ops, draft] : ops.slice();
    const modal = $("modal");
    modal.showModal();
    output = null;
    refresh();
    $("size").textContent = "Rendering full resolution…";
    $("report").textContent = "";
    const ticket = revision;
    try {
      await pause();
      let w = original.width,
        h = original.height,
        img = R.scaled(original, w, h);
      for (const [i, op] of edits.entries()) {
        if (!modal.open || ticket !== revision) {
          img.width = 0;
          return;
        }
        $("size").textContent = "Rendering " + (i + 1) + " of " + edits.length + " · " + B.tools[op.id].title;
        await pause();
        const next = R.render(img, op, w, h);
        img.width = 0;
        img = next;
        [w, h] = B.dims(w, h, op);
      }
      if (!modal.open || ticket !== revision) {
        img.width = 0;
        return;
      }
      output = img;
      $("size").textContent = w + " × " + h + " px · " + edits.length + " edits";
      refresh();
    } catch (e) {
      $("report").textContent = e.message || "Try a smaller image.";
    }
  }
  $("format").onchange = $("quality").oninput = $("target").oninput = refresh;
  $("export").onclick = openExport;
  $("close").onclick = () => $("modal").close();
  $("modal").onclose = () => {
    revision++;
    serial++;
    clearTimeout(timer);
    if (output) output.width = 0;
    output = encoded = null;
  };
  $("download").onclick = () => {
    if (!encoded) return;
    const link = node("a");
    link.download = formatName;
    link.href = URL.createObjectURL(encoded);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  $("cloud").onclick = async () => {
    if (!encoded) return;
    if (!window.PZCCloudSave?.save) {
      $("report").textContent = "Cloud unavailable. Download a copy instead.";
      return;
    }
    const item = { blob: encoded, name: formatName };
    $("modal").close();
    try {
      await window.PZCCloudSave.save([item], { folder: "Tools/Photo Workbench" });
    } catch (e) {
      status(e.message, true);
    }
  };
  $("export").disabled = $("undo").disabled = $("redo").disabled = $("apply").disabled = true;
  menu();
  openPhoto(null, "Lake");
})();
