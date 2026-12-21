"use strict";
(() => {
  const B = SocialFrames,
    $ = (id) => document.getElementById("sr-" + id),
    lm = document.getElementById("lm");
  const root = new URL("../", document.currentScript.src);
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const node = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text != null) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  function button(text, action, label) {
    const b = node("button", text);
    b.onclick = action;
    if (label) b.setAttribute("aria-label", label);
    return b;
  }
  const dims = (p) => p.w + " × " + p.h;
  const title = (p) => p.platform + " · " + p.label;
  const initial = B.packs.Everyday.map((i) => B.presets[i]);
  let image,
    preview,
    baseName,
    selected = initial,
    custom = [],
    shared = B.fresh(),
    overrides = new Map(),
    subject = null,
    modeAI = false,
    token = 0,
    loading = false,
    job = null,
    worker,
    aiURL;
  let editing,
    temp,
    choices,
    customDraft,
    drag,
    focused = null,
    raf;
  const cards = new Map();
  function say(s, error = false) {
    $("message").textContent = s;
    $("message").classList.toggle("error", error);
  }
  function frame(p) {
    if (overrides.has(p.id)) return overrides.get(p.id);
    if (modeAI && subject && shared.mode === "Crop")
      return subject.best(image.width, image.height, p, shared);
    return shared;
  }
  function resizeCanvas(canvas, w, h) {
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  function paint(canvas, p, c, edge) {
    const scale = edge ? edge / Math.max(p.w, p.h) : 1;
    const w = Math.max(1, Math.round(p.w * scale)),
      h = Math.max(1, Math.round(p.h * scale));
    resizeCanvas(canvas, w, h);
    const g = canvas.getContext("2d"),
      pic = edge ? preview : image;
    const W = image.width,
      H = image.height;
    const { src, dst, up, kept } = B.plan(W, H, p, c),
      fx = pic.width / W,
      fy = pic.height / H;
    g.clearRect(0, 0, w, h);
    g.save();
    g.imageSmoothingQuality = edge ? "medium" : "high";
    if (c.mode === "Matte" || c.mode === "Blur" || $("format").value === "jpeg") {
      g.fillStyle = $("matte").value;
      g.fillRect(0, 0, w, h);
    }
    if (c.mode === "Blur") {
      const source = B.box(W, H, p, { ...c, zoom: 1 });
      const small = make(
        Math.max(1, Math.round((64 * w) / Math.max(w, h))),
        Math.max(1, Math.round((64 * h) / Math.max(w, h))),
      );
      small
        .getContext("2d")
        .drawImage(
          pic,
          source.x * fx,
          source.y * fy,
          source.w * fx,
          source.h * fy,
          0,
          0,
          small.width,
          small.height,
        );
      g.save();
      const blur = Math.max(1, Math.min(w, h) * 0.036);
      g.filter = "blur(" + blur + "px)";
      g.drawImage(small, -blur * 3, -blur * 3, w + blur * 6, h + blur * 6);
      g.restore();
      g.fillStyle = "#061c332e";
      g.fillRect(0, 0, w, h);
    }
    g.drawImage(
      pic,
      src.x * fx,
      src.y * fy,
      src.w * fx,
      src.h * fy,
      (dst.x * w) / p.w,
      (dst.y * h) / p.h,
      (dst.w * w) / p.w,
      (dst.h * h) / p.h,
    );
    if (edge && $("guides").checked) {
      if (p.label === "Profile") {
        g.fillStyle = "#00112599";
        g.beginPath();
        g.rect(0, 0, w, h);
        g.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
        g.fill("evenodd");
      }
      if (canvas === $("single")) {
        g.beginPath();
        g.strokeStyle = "#ffffff99";
        g.lineWidth = 1.5;
        for (const k of [1 / 3, 2 / 3]) {
          g.moveTo(w * k, 0);
          g.lineTo(w * k, h);
          g.moveTo(0, h * k);
          g.lineTo(w, h * k);
        }
        g.stroke();
      }
    }
    g.restore();
    canvas.style.cursor = c.mode === "Crop" ? "grab" : "default";
    return { up, kept };
  }
  function source() {
    if (!image) return;
    const canvas = $("main"),
      w = canvas.width,
      h = canvas.height,
      g = canvas.getContext("2d");
    g.clearRect(0, 0, w, h);
    g.drawImage(preview, 0, 0, w, h);
    if (focused && $("guides").checked && frame(focused).mode === "Crop") {
      const r = B.box(w, h, focused, frame(focused));
      g.fillStyle = "#07142399";
      g.beginPath();
      g.rect(0, 0, w, h);
      g.rect(r.x, r.y, r.w, r.h);
      g.fill("evenodd");
      g.strokeStyle = "#fff";
      g.lineWidth = 3;
      g.strokeRect(r.x, r.y, r.w, r.h);
    }
    const x = shared.x * w,
      y = shared.y * h;
    g.beginPath();
    g.arc(x, y, Math.min(w, h) * 0.036, 0, 2 * Math.PI);
    g.fillStyle = "#0d283b77";
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = "#102234";
    g.stroke();
    g.lineWidth = 3;
    g.strokeStyle = "white";
    g.stroke();
    g.beginPath();
    g.arc(x, y, 4, 0, Math.PI * 2);
    g.fillStyle = "white";
    g.fill();
  }
  function refresh() {
    if (!image) return;
    const count = selected.length;
    let scaled = 0;
    for (const p of selected) {
      const card = cards.get(p.id);
      if (!card) continue;
      for (const btn of card.canvas.closest("article").querySelectorAll("button")) btn.disabled = !!worker;
      const c = frame(p),
        independent = overrides.has(p.id);
      const { up, kept } = paint(card.canvas, p, c, 440);
      if (up) scaled++;
      card.detail.textContent =
        (c.mode === "Crop"
          ? kept + "% kept"
          : c.mode === "Clear"
            ? $("format").value === "jpeg"
              ? "Matte · JPEG"
              : "Transparent"
            : c.mode + " fit") + (up ? " · Enlarged" : "");
      card.detail.classList.toggle("warn", up);
      card.link.hidden = !independent;
      card.badge.textContent = independent ? "Custom" : modeAI && c.mode === "Crop" ? "AI" : "Linked";
    }
    $("count").textContent = count + (count === 1 ? " version" : " versions");
    $("stats").textContent = scaled
      ? scaled + " need enlargement · Review detail before sharing"
      : "No enlargement needed";
    $("zip").textContent = "Download ZIP (" + count + ")";
    $("zoom").disabled = shared.mode !== "Crop";
    $("zval").textContent = Math.round(shared.zoom * 100) + "%";
    $("mode").value = shared.mode;
    $("zoom").value = shared.zoom * 100;
    $("lossy").hidden = $("format").value === "png";
    $("qval").textContent = $("quality").value + "%";
    $("ai").textContent = worker ? "Cancel detection" : modeAI ? "Use manual focus" : "Find subject with AI";
    source();
  }
  function draw() {
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      raf = 0;
      refresh();
    });
  }
  function interactive(canvas, p = null, single = false) {
    const change = (next) => {
      if (single) {
        temp = next;
        editPaint();
      } else if (p) {
        overrides.set(p.id, next);
        draw();
      } else {
        modeAI = false;
        shared = next;
        draw();
      }
    };
    function move(e) {
      if (!drag || drag.canvas !== canvas || drag.id !== e.pointerId) return;
      const r = canvas.getBoundingClientRect();
      if (!p) {
        if (worker) $("ai").click();
        change({
          ...shared,
          x: B.clamp((e.clientX - r.left) / r.width, 0, 1),
          y: B.clamp((e.clientY - r.top) / r.height, 0, 1),
        });
      } else {
        const dx = (e.clientX - drag.x) / r.width,
          dy = (e.clientY - drag.y) / r.height;
        if (!dx && !dy && !drag.moved) return;
        drag.moved = true;
        change(B.drag(image.width, image.height, p, drag.c, dx, dy));
      }
    }
    canvas.onpointerdown = (e) => {
      if (loading || job || !image || e.button !== 0 || drag) return;
      const c = single ? temp : p ? frame(p) : shared;
      if (p && c.mode !== "Crop") return;
      drag = { id: e.pointerId, canvas, c, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      move(e);
    };
    canvas.onpointermove = move;
    canvas.onpointercancel =
      canvas.onpointerup =
      canvas.onlostpointercapture =
        (e) => {
          if (drag?.id === e.pointerId) drag = null;
        };
    canvas.onkeydown = (e) => {
      if (!image || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      if (!p && worker) $("ai").click();
      const c = single ? temp : p ? frame(p) : shared;
      if (p && c.mode !== "Crop") return;
      const d = e.shiftKey ? 0.05 : 0.01,
        x = e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0,
        y = e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0;
      change(
        p
          ? B.drag(image.width, image.height, p, c, x, y)
          : { ...c, x: B.clamp(c.x + x, 0, 1), y: B.clamp(c.y + y, 0, 1) },
      );
    };
  }
  interactive($("main"));
  function rebuild() {
    drag = null;
    cards.clear();
    focused = null;
    $("cards").replaceChildren();
    for (const p of selected) {
      const article = node("article"),
        row = node("div", null, "sr-row"),
        badge = node("small", "", "sr-badge");
      const group = node("span", p.platform, "sr-brand");
      group.dataset.site = p.platform;
      row.append(group, node("span", null, "lm-gap"), badge);
      const canvas = make(1, 1),
        box = node("div", null, "sr-frame");
      canvas.tabIndex = 0;
      canvas.setAttribute("aria-label", title(p) + " · drag or use arrow keys");
      box.append(canvas);
      interactive(canvas, p);
      const detail = node("small"),
        heading = node("div", null, "sr-heading");
      heading.append(node("strong", p.label), node("span", dims(p)));
      const actions = node("div", null, "sr-row");
      const link = button(
        "Relink",
        () => {
          overrides.delete(p.id);
          refresh();
        },
        "Relink " + title(p),
      );
      actions.append(
        button("Edit", () => edit(p), "Edit " + title(p)),
        link,
        node("div", null, "lm-gap"),
        button("Save", () => save([p], "single"), "Save " + title(p)),
      );
      article.append(row, box, heading, detail, actions);
      article.onpointerenter = () => {
        focused = p;
        source();
      };
      article.onpointerleave = () => {
        focused = null;
        source();
      };
      cards.set(p.id, { canvas, detail, link, badge });
      $("cards").append(article);
    }
    const match = Object.keys(B.packs).find(
      (k) => B.packs[k].length === selected.length && selected.every((p) => B.packs[k].includes(p.id)),
    );
    $("pack").value = match || "";
    refresh();
  }
  function editPaint() {
    const { up, kept } = paint($("single"), editing, temp, 920);
    $("fit").value = temp.mode;
    $("mag").value = temp.zoom * 100;
    $("zoomed").textContent = Math.round(temp.zoom * 100) + "%";
    $("mag").disabled = temp.mode !== "Crop";
    $("info").textContent =
      dims(editing) +
      " px · " +
      (up ? "Enlarged · " : "") +
      kept +
      "% of photo retained. " +
      (temp.mode === "Crop" ? "Drag to reframe." : "Entire photo visible.");
  }
  function edit(p) {
    if (!image || worker) return;
    editing = p;
    temp = { ...frame(p) };
    $("label").textContent = title(p);
    interactive($("single"), p, true);
    editPaint();
    $("edit").showModal();
  }
  $("edit").onclose = () => {
    drag = null;
    editing = null;
  };
  $("fit").innerHTML = $("mode").innerHTML;
  $("fit").onchange = (e) => {
    temp.mode = e.target.value;
    editPaint();
  };
  $("mag").oninput = (e) => {
    temp.zoom = +e.target.value / 100;
    editPaint();
  };
  $("mid").onclick = () => {
    temp = { ...temp, x: 0.5, y: 0.5 };
    editPaint();
  };
  $("abort").onclick = () => $("edit").close();
  $("done").onclick = () => {
    overrides.set(editing.id, temp);
    $("edit").close();
    refresh();
  };
  $("link").onclick = () => {
    overrides.delete(editing.id);
    $("edit").close();
    refresh();
  };
  $("mode").onchange = (e) => {
    shared.mode = e.target.value;
    refresh();
  };
  $("zoom").oninput = (e) => {
    shared.zoom = +e.target.value / 100;
    draw();
  };
  for (const k of ["matte", "guides", "format", "quality"]) $(k).oninput = draw;
  $("center").onclick = () => {
    modeAI = false;
    shared.x = shared.y = 0.5;
    refresh();
  };
  $("reset").onclick = () => {
    overrides.clear();
    refresh();
    say("All versions use the shared framing.");
  };
  for (const key of Object.keys(B.packs)) $("pack").add(new Option(key, key));
  $("pack").add(new Option("Custom selection", ""));
  $("pack").onchange = (e) => {
    if (e.target.value) {
      selected = B.packs[e.target.value].map((i) => B.presets[i]);
      rebuild();
    } else {
      $("sizes").click();
      rebuild();
    }
  };
  function sayChoice(message = "") {
    $("choiceNote").textContent = message;
    $("use").textContent = "Use " + choices.size + " sizes";
    $("use").disabled = $("store").disabled = !choices.size;
  }
  function choicesUI() {
    const q = $("search").value.toLowerCase().replace(/\s/g, "").replace(/×/g, "x");
    const container = $("choices");
    container.replaceChildren();
    for (const platform of new Set([...B.presets, ...customDraft].map((p) => p.platform))) {
      const group = node("div");
      group.append(node("h3", platform));
      for (const p of [...B.presets, ...customDraft].filter((p) => p.platform === platform)) {
        if (!(title(p) + dims(p)).toLowerCase().replace(/\s/g, "").replace(/×/g, "x").includes(q)) continue;
        const check = node("input");
        check.type = "checkbox";
        check.checked = choices.has(p.id);
        check.onchange = () => {
          if (check.checked) choices.add(p.id);
          else choices.delete(p.id);
          sayChoice();
        };
        const label = node("label");
        label.append(check, node("span", p.label), node("small", dims(p)));
        group.append(label);
      }
      if (group.children.length > 1) container.append(group);
    }
    if (!container.children.length) container.append(node("p", "No matching sizes."));
    sayChoice();
  }
  $("sizes").onclick = () => {
    choices = new Set(selected.map((p) => p.id));
    customDraft = custom.slice();
    $("search").value = "";
    choicesUI();
    $("chooser").showModal();
  };
  $("search").oninput = choicesUI;
  $("all").onclick = () => {
    choices = new Set([...B.presets, ...customDraft].map((p) => p.id));
    choicesUI();
  };
  $("none").onclick = () => {
    choices.clear();
    choicesUI();
  };
  $("cancel").onclick = () => $("chooser").close();
  $("add").onclick = () => {
    const w = +$("w").value,
      h = +$("h").value;
    if (!B.valid(w, h)) return sayChoice("Use 64–6,000 whole pixels per side and at most 12 MP.");
    const existing = customDraft.find((p) => p.w === w && p.h === h);
    if (existing) choices.add(existing.id);
    else {
      if (customDraft.length >= 8)
        return sayChoice(
          "A set supports up to 8 custom sizes. Uncheck unused sizes and apply your set first.",
        );
      const id = B.presets.length + customDraft.length;
      customDraft.push({ id, platform: "Custom", label: "Custom " + (customDraft.length + 1), w, h });
      choices.add(id);
    }
    $("search").value = "";
    choicesUI();
    $("choices").scrollTop = $("choices").scrollHeight;
  };
  const storage = "photozone-social-sizes-v1";
  $("store").onclick = () => {
    try {
      localStorage.setItem(
        storage,
        JSON.stringify({
          ids: B.presets.filter((p) => choices.has(p.id)).map((p) => p.id),
          extra: customDraft.filter((p) => choices.has(p.id)).map((p) => [p.w, p.h]),
        }),
      );
      sayChoice("Size set saved on this device.");
    } catch {
      sayChoice("Local storage is unavailable.");
    }
  };
  $("recall").onclick = () => {
    try {
      const { ids, extra } = JSON.parse(localStorage.getItem(storage));
      if (
        !Array.isArray(ids) ||
        !Array.isArray(extra) ||
        !ids.every((k) => Number.isInteger(k) && !!B.presets[k]) ||
        extra.length > 8 ||
        !extra.every((a) => Array.isArray(a) && B.valid(...a))
      )
        throw Error();
      customDraft = extra.map(([w, h], i) => ({
        id: B.presets.length + i,
        platform: "Custom",
        label: "Custom " + (i + 1),
        w,
        h,
      }));
      choices = new Set([...ids, ...customDraft.map((p) => p.id)]);
      $("search").value = "";
      choicesUI();
      sayChoice("Saved set loaded.");
    } catch {
      sayChoice("No valid size set found on this device.");
    }
  };
  $("use").onclick = () => {
    const remap = new Map();
    custom = customDraft
      .filter((p) => choices.has(p.id))
      .map((p, i) => {
        const id = B.presets.length + i;
        const old = custom.find((o) => o.w === p.w && o.h === p.h);
        if (old && overrides.has(old.id)) remap.set(id, overrides.get(old.id));
        return { ...p, id, label: "Custom " + (i + 1) };
      });
    for (const k of overrides.keys()) if (k >= B.presets.length) overrides.delete(k);
    for (const [k, c] of remap) overrides.set(k, c);
    selected = [...B.presets.filter((p) => choices.has(p.id)), ...custom];
    $("chooser").close();
    rebuild();
  };

  $("settings").onclick = () => {
    const expanded = $("controls").classList.toggle("sr-expanded");
    $("settings").setAttribute("aria-expanded", String(expanded));
    $("settings").textContent = expanded ? "Hide framing & export settings" : "Framing & export settings";
  };
  function halt() {
    worker?.terminate();
    worker = null;
    if (aiURL) URL.revokeObjectURL(aiURL);
    aiURL = null;
  }
  function enable() {
    for (const k of ["zip", "cloud", "sizes"]) $(k).disabled = loading || !image || !!worker;
    $("shell").inert = loading || !image;
  }
  async function open(file) {
    if (job || lm.querySelector("dialog[open]")) return;
    forgetDownload();
    const ticket = ++token;
    loading = true;
    drag = null;
    halt();
    enable();
    say("Opening photo…");
    try {
      if (!file) {
        const r = await fetch(new URL("focus-stacking/assets/butterfly.jpg", root));
        if (!r.ok) throw Error("Example unavailable. Drop your own photo.");
        file = new File([await r.blob()], "Butterfly.jpg", { type: "image/jpeg" });
      }
      if (file.size > 40 * 1048576) throw Error("Choose an image up to 40 MiB.");
      const sig = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
      if (!/^(?:\xff\xd8\xff|\x89PNG\r\n\x1a\n|RIFF....WEBP)/s.test(sig))
        throw Error("Choose a JPEG, PNG or WebP image.");
      if (ticket !== token) return;
      const next = await PZPhotoInput.decode(file);
      if (ticket !== token) {
        next.close();
        return;
      }
      const { width: w, height: h } = next;
      if (w * h > 32000000 || Math.max(w, h) > 12000 || !w || !h) {
        next.close();
        throw Error("Use up to 32 MP and 12,000 px per side.");
      }
      const s = Math.min(1, 1600 / Math.max(w, h));
      preview = make(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
      preview.getContext("2d").drawImage(next, 0, 0, preview.width, preview.height);
      image?.close();
      image = next;
      overrides.clear();
      subject = null;
      modeAI = false;
      shared = B.fresh();
      baseName = file.name.replace(/\.[^.]+$/, "");
      $("name").textContent = file.name + " · " + w + " × " + h;
      const k = 760 / Math.max(w, h);
      resizeCanvas($("main"), Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
      rebuild();
      say("");
    } catch (e) {
      if (ticket === token) {
        say(e.message, true);
        if (image) refresh();
      }
    } finally {
      if (ticket === token) {
        loading = false;
        enable();
      }
    }
  }
  $("open").onclick = () => $("file").click();
  $("example").onclick = () => open();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) open(f);
  };
  document.addEventListener("paste", (e) => {
    const f = e.clipboardData?.files[0];
    if (f) {
      e.preventDefault();
      open(f);
    }
  });
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      lm.classList.add("sr-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) lm.classList.remove("sr-drag");
  });
  document.addEventListener("drop", (e) => {
    lm.classList.remove("sr-drag");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (e.dataTransfer.files.length !== 1) return say("Drop one photo at a time.", true);
    open(e.dataTransfer.files[0]);
  });
  $("ai").onclick = () => {
    if (worker) {
      halt();
      enable();
      refresh();
      say("Detection cancelled.");
      return;
    }
    if (modeAI) {
      modeAI = false;
      refresh();
      say("Using the focus point on your original.");
      return;
    }
    function apply() {
      halt();
      modeAI = true;
      shared = { ...shared, x: subject.x, y: subject.y, mode: "Crop" };
      enable();
      refresh();
      say("AI framed the linked crops. Review each subject before saving.");
    }
    function fail(message) {
      halt();
      enable();
      refresh();
      say(message, true);
    }
    if (subject) return apply();
    try {
      const g = make(320, 320).getContext("2d");
      g.drawImage(preview, 0, 0, 320, 320);
      const pixels = g.getImageData(0, 0, 320, 320).data;
      aiURL = URL.createObjectURL(
        new Blob(["(" + window.photoZoneInference.toString() + ")()"], { type: "text/javascript" }),
      );
      const own = (worker = new Worker(aiURL));
      enable();
      refresh();
      say("Starting detection…");
      own.onerror = () => {
        if (worker === own) fail("Detection unavailable. Try manual focus.");
      };
      own.onmessage = ({ data }) => {
        if (worker !== own) return;
        if (data.error) return fail(data.error);
        if (data.status) return say(data.status);
        try {
          subject = B.analyze(data.mask, data.w, data.h);
          apply();
        } catch (e) {
          fail(e.message);
        }
      };
      own.postMessage(
        { model: "u2netp", pixels, w: 320, h: 320, base: new URL("bg-remover/vendor/", root).href },
        [pixels.buffer],
      );
    } catch (e) {
      fail("Detection unavailable. Try manual focus.");
    }
  };
  let previous, expiry;
  function forgetDownload() {
    if (!previous) return;
    clearTimeout(expiry);
    URL.revokeObjectURL(previous.href);
    previous.remove();
    previous = null;
  }
  function download(blob, name) {
    forgetDownload();
    previous = node("a", "Download last export again");
    previous.download = name;
    previous.href = URL.createObjectURL(blob);
    previous.title = name;
    $("message").after(previous);
    previous.click();
    expiry = setTimeout(forgetDownload, 120000);
  }
  function check() {
    if (job?.stop) throw Error("Export cancelled.");
  }
  async function encode(c, fmt, budget) {
    const at = async (quality) => {
      check();
      const mime = "image/" + fmt;
      const blob = await new Promise((resolve) => c.toBlob(resolve, mime, quality / 100));
      if (!blob || !blob.size || blob.type !== mime)
        throw Error("Cannot encode this format here. Try JPEG or PNG.");
      return blob;
    };
    const max = +$("quality").value,
      first = await at(max);
    if (!budget || first.size <= budget) return first;
    let lo = 1,
      hi = max - 1,
      result;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1,
        candidate = await at(mid);
      if (candidate.size <= budget) {
        result = candidate;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    if (!result) throw Error("Target too small. Increase KiB or choose a smaller size.");
    return result;
  }
  $("job").oncancel = (e) => {
    e.preventDefault();
    $("stop").click();
  };
  async function save(list, kind) {
    if (!image || loading || job || worker) return;
    const fmt = $("format").value;
    if (fmt !== "png" && !$("limit").checkValidity()) {
      if (!$("controls").classList.contains("sr-expanded")) $("settings").click();
      $("limit").reportValidity();
      return;
    }
    const budget = fmt === "png" ? 0 : +$("limit").value * 1024;
    const name = $("prefix").value.trim() || baseName;
    const files = [];
    drag = null;
    job = { stop: false };
    $("progress").value = 0;
    $("progress").max = list.length + (kind === "zip" ? 1 : 0);
    $("action").textContent = "Preparing files";
    $("stop").textContent = "Cancel";
    $("stop").onclick = () => {
      if (job) {
        job.stop = true;
        $("detail").textContent = "Cancelling…";
      }
    };
    $("job").showModal();
    // Reuse identical pixels within this export. Each placement still gets its own file.
    const rendered = new Map();
    let total = 0,
      current = "";
    try {
      for (const p of list) {
        check();
        current = title(p);
        $("detail").textContent = current + " · " + dims(p);
        const crop = frame(p);
        const key = JSON.stringify([p.w, p.h, crop.mode, crop.zoom, crop.x, crop.y]);
        let blob = rendered.get(key);
        if (!blob) {
          const c = make(p.w, p.h);
          try {
            paint(c, p, crop);
            blob = await encode(c, fmt, budget);
            rendered.set(key, blob);
          } finally {
            c.width = 0;
          }
        }
        total += blob.size;
        if (total > 200 * 1048576) throw Error("Over 200 MiB. Try fewer sizes or JPEG.");
        files.push({ name: B.filename(p, name, fmt), blob });
        $("progress").value = files.length;
      }
      check();
      current = "";
      if (kind === "zip") {
        if (!window.JSZip) throw Error("ZIP library unavailable. Use Save on individual cards.");
        const zip = new JSZip();
        files.forEach((f, i) => zip.file(list[i].platform + "/" + f.name, f.blob));
        $("detail").textContent = "Packing " + files.length + " files…";
        const blob = await zip.generateAsync({ type: "blob", compression: "STORE" }, (data) => {
          $("progress").value = files.length + data.percent / 100;
        });
        check();
        download(blob, B.stem(name) + "-social.zip");
      } else if (kind === "single") download(files[0].blob, files[0].name);
      else {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a ZIP instead.");
        $("job").close();
        await window.PZCCloudSave.save(files, { folder: "Tools/Social Images" });
      }
      $("job").close();
      say(
        files.length +
          " " +
          (files.length === 1 ? "file" : "files") +
          " prepared · " +
          (total / 1048576).toFixed(2) +
          " MiB",
      );
    } catch (e) {
      if (job.stop) {
        $("job").close();
        say("Export cancelled.");
      } else {
        $("action").textContent = "Export stopped";
        $("detail").textContent = (current ? current + " · " : "") + e.message;
        $("stop").textContent = "Close";
        $("stop").onclick = () => $("job").close();
        if (!$("job").open) $("job").showModal();
      }
    } finally {
      job = null;
    }
  }
  $("zip").onclick = () => save(selected, "zip");
  $("cloud").onclick = () => save(selected, "cloud");
  open();
})();
