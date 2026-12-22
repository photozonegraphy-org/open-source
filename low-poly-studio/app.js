(() => {
  "use strict";
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("lp-" + id),
    base = new URL("../", document.currentScript.src);
  const examples = [
    "focus-stacking/assets/butterfly.jpg",
    "saliency-map-generator/assets/lake.jpg",
    "sensor-dust-remover/assets/arch.jpg",
    "lens-correction/assets/station.jpg",
  ];
  const text = (id, t) => ($(id).textContent = t);
  function setMessage(msg, error = false) {
    text("message", msg);
    $("message").classList.toggle("lp-error", error);
  }
  const { mesh, generate, paint, clamp } = LowPoly;
  const defaults = {
    saturation: 100,
    contrast: 100,
    light: 0,
    levels: 256,
    shade: 0,
    duo: false,
    dark: "#151d44",
    bright: "#ffc565",
    stroke: 0,
    ink: "#ffffff",
    seal: true,
    wire: false,
    paper: "#ffffff",
    clear: true,
  };
  const looks = {
    Natural: {},
    Jewel: { saturation: 145, contrast: 117, shade: 14 },
    Paper: { levels: 8, contrast: 108, light: 8, saturation: 85 },
    Frost: { duo: true, dark: "#132950", bright: "#a1faf4", contrast: 134, shade: 12 },
    Stained: { stroke: 1.7, ink: "#142438", saturation: 155 },
    Graphite: { saturation: 0, contrast: 138, shade: 16 },
    Ember: { duo: true, contrast: 130, shade: 10 },
    Blueprint: { wire: true, stroke: 1, ink: "#a4ecff", paper: "#113351", clear: false },
  };
  const initial = { ...defaults, shade: 14, saturation: 145, contrast: 117, count: 1300, focus: 78, seed: 4711 };
  const art = document.createElement("canvas"),
    view = $("view"),
    ctx = view.getContext("2d", { willReadFrequently: true });
  let o = { ...initial },
    points = [],
    faces = [],
    photo,
    img,
    sourceName,
    sourceSize,
    history = [],
    future = [],
    drag,
    selected = -1,
    mode = "edit",
    show = false,
    tab = "art",
    loadId = 0,
    busy = false,
    scheduled = 0,
    changed = 0;
  $("radius").value = 9;
  $("quality").value = 96;
  function snapshot() {
    return { options: { ...o }, points };
  }
  function remember(s = snapshot()) {
    history.push(s);
    if (history.length > 32) history.shift();
    future = [];
    buttons();
  }
  function buttons() {
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    for (const id of ["reset", "download", "save", "recipe", "import", "cloud", "rebuild", "shuffle"])
      if ($(id)) $(id).disabled = !photo || busy;
  }
  function restore(s) {
    o = { ...s.options };
    points = s.points;
    selected = -1;
    drag = null;
    sync();
    render(2);
  }
  function travel(back) {
    const from = back ? history : future,
      to = back ? future : history;
    if (!from.length) return;
    flush();
    to.push(snapshot());
    restore(from.pop());
    setMessage(back ? "Edit undone." : "Edit restored.");
  }
  $("undo").onclick = () => travel(true);
  $("redo").onclick = () => travel(false);
  function rebuild() {
    points = generate(img, o.count, o.focus, o.seed);
    selected = -1;
  }
  function render(level = 1) {
    if (!photo) return;
    if (level >= 3) rebuild();
    if (level >= 2) faces = mesh(img, points);
    paint(art.getContext("2d", { willReadFrequently: true }), points, faces, o, art.width, art.height);
    text("summary", points.length.toLocaleString() + " points · " + faces.length.toLocaleString() + " triangles");
    draw();
  }
  function request(level) {
    changed = Math.max(changed, level);
    if (!scheduled) scheduled = requestAnimationFrame(flush);
  }
  function flush() {
    if (scheduled) cancelAnimationFrame(scheduled);
    scheduled = 0;
    const k = changed;
    changed = 0;
    if (k) render(k);
  }
  function draw() {
    if (!photo) return;
    const w = view.width,
      h = view.height,
      scale = w / Math.max(1, view.getBoundingClientRect().width);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(tab === "source" ? photo : art, 0, 0);
    if (tab === "split") {
      const x = (w * Number($("split").value)) / 100;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, x, h);
      ctx.clip();
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(photo, 0, 0);
      ctx.restore();
      ctx.fillStyle = "white";
      ctx.fillRect(x - scale, 0, scale * 2, h);
    } else if (tab === "art" && (show || selected >= 0 || mode === "remove")) {
      for (let i = 0; i < points.length; i++) {
        if ((!show && mode !== "remove" && i !== selected) || fixed(points[i])) continue;
        const p = points[i];
        ctx.fillStyle = i === selected ? "#14e6a7" : mode === "remove" ? "#ff9978" : "#fff";
        ctx.strokeStyle = "#152a40";
        ctx.lineWidth = scale * 0.8;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, scale * (i === selected ? 5 : 1.9), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  function fit() {
    if (!photo) return;
    const k = Math.min($("stage").clientWidth / view.width, $("stage").clientHeight / view.height);
    $("frame").style.width = view.width * k + "px";
    $("frame").style.height = view.height * k + "px";
    draw();
  }
  new ResizeObserver(fit).observe($("stage"));
  function display(value) {
    tab = value;
    selected = -1;
    root.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === tab));
    $("splitrow").hidden = tab !== "split";
    $("edit").setAttribute("aria-pressed", tab === "art" && mode === "edit");
    $("remove").setAttribute("aria-pressed", tab === "art" && mode === "remove");
    $("guides").setAttribute("aria-pressed", tab === "art" && (show || mode === "remove"));
    view.style.cursor = tab === "split" ? "ew-resize" : tab === "source" ? "default" : "crosshair";
    draw();
  }
  root.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => display(b.dataset.view)));
  $("split").oninput = draw;
  for (const m of ["edit", "remove"])
    $(m).onclick = () => {
      mode = m;
      display("art");
      setMessage(
        m === "edit"
          ? "Click to insert a point. Drag to reshape a facet."
          : "Click a visible point to simplify that part of the image.",
      );
    };
  $("guides").onclick = () => {
    show = tab !== "art" || !(show || mode === "remove");
    mode = "edit";
    display("art");
  };
  $("expand").onclick = () => {
    text("expand", root.classList.toggle("lp-big") ? "Collapse" : "Expand");
  };
  const fixed = (p) => p.x === 0 || p.y === 0 || p.x === 1 || p.y === 1;
  function position(e) {
    const r = view.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / r.width, 0.0001, 0.9999),
      y: clamp((e.clientY - r.top) / r.height, 0.0001, 0.9999),
    };
  }
  function near(p) {
    let best = Number($("radius").value) ** 2,
      idx = -1;
    const r = view.getBoundingClientRect();
    points.forEach((q, i) => {
      if (fixed(q)) return;
      const d = ((p.x - q.x) * r.width) ** 2 + ((p.y - q.y) * r.height) ** 2;
      if (d < best) {
        idx = i;
        best = d;
      }
    });
    return idx;
  }
  function remove(i) {
    if (i < 4 || !points[i] || fixed(points[i])) return;
    remember();
    points = points.filter((_, k) => i !== k);
    selected = -1;
    render(2);
  }
  function move(p) {
    if (points.some((q, i) => i !== selected && Math.hypot(q.x - p.x, q.y - p.y) < 0.00008)) return;
    points = points.slice();
    points[selected] = p;
    request(2);
  }
  view.onpointerdown = (e) => {
    if (!photo || !e.isPrimary || e.button !== 0 || tab === "source") return;
    flush();
    view.focus({ preventScroll: true });
    const p = position(e);
    if (tab === "art") {
      selected = near(p);
      if (mode === "remove") {
        remove(selected);
        return;
      }
      if (selected < 0) {
        if (points.length >= 5000) return setMessage("Remove a point before adding more. Limit 5,000.", true);
        remember();
        points = points.concat(p);
        selected = points.length - 1;
        request(2);
        drag = { saved: true };
      } else {
        drag = { saved: false };
        draw();
      }
    } else {
      drag = { split: true };
      $("split").value = Math.round(100 * p.x);
      draw();
    }
    view.setPointerCapture(e.pointerId);
  };
  view.onpointermove = (e) => {
    if (!drag || !view.hasPointerCapture(e.pointerId)) return;
    const p = position(e);
    if (drag.split) {
      $("split").value = Math.round(100 * p.x);
      draw();
      return;
    }
    if (!drag.saved) {
      remember();
      drag.saved = true;
    }
    move(p);
  };
  view.onlostpointercapture = () => {
    drag = null;
    flush();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("lp-big")) $("expand").click();
    if (!root.contains(e.target) || e.target.matches("input,select,textarea") || drag) return;
    if ((e.ctrlKey || e.metaKey) && ["z", "y"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      travel(e.key.toLowerCase() === "z" && !e.shiftKey);
      return;
    }
    if (e.target !== view || tab !== "art" || selected < 0) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(selected);
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const p = points[selected],
        step = e.shiftKey ? 10 : 1;
      remember();
      move({
        x: clamp(p.x + (step * ((e.key === "ArrowRight") - (e.key === "ArrowLeft"))) / img.width, 0.0001, 0.9999),
        y: clamp(p.y + (step * ((e.key === "ArrowDown") - (e.key === "ArrowUp"))) / img.height, 0.0001, 0.9999),
      });
    }
  });
  const panels = Array.from(root.querySelectorAll("[data-panel]"));
  panels.forEach(
    (b) =>
      (b.onclick = () =>
        panels.forEach((btn) => {
          btn.setAttribute("aria-pressed", btn === b);
          $(btn.dataset.panel).hidden = btn !== b;
        })),
  );
  panels[0].click();
  function thumbnails() {
    const pts = generate(img, 230, 65, 55),
      tri = mesh(img, pts);
    for (const b of $("looks").children) {
      const c = b.firstChild,
        scale = 220 / Math.max(img.width, img.height);
      c.width = Math.max(1, img.width * scale);
      c.height = Math.max(1, img.height * scale);
      paint(c.getContext("2d"), pts, tri, { ...defaults, ...looks[b.dataset.look] }, c.width, c.height);
    }
  }
  for (const name of Object.keys(looks)) {
    const b = document.createElement("button");
    b.dataset.look = name;
    b.append(document.createElement("canvas"), name);
    b.onclick = () => {
      if (!photo) return;
      flush();
      remember();
      Object.assign(o, defaults, looks[name]);
      sync();
      display("art");
      render();
    };
    $("looks").append(b);
  }
  function sync() {
    for (const [k, v] of Object.entries(o)) {
      if (k === "seed") continue;
      if (typeof v === "boolean") $(k).checked = v;
      else $(k).value = v;
      if ($(k + "val"))
        text(k + "val", v + (["focus", "contrast", "light", "saturation"].includes(k) ? "%" : ""));
    }
    $("tones").hidden = !o.duo;
    $("saturation").disabled = o.duo;
    $("seal").disabled = o.stroke > 0;
    for (const b of $("looks").children) {
      const style = { ...defaults, ...looks[b.dataset.look] };
      b.setAttribute(
        "aria-pressed",
        Object.keys(style).every((k) => o[k] === style[k]),
      );
    }
    buttons();
    dimensions();
  }
  for (const k of Object.keys(initial)) {
    if (k === "seed") continue;
    const el = $(k);
    let editing = false;
    el.oninput = () => {
      if (!photo) {
        sync();
        return;
      }
      if (!editing) {
        flush();
        remember();
        editing = true;
      }
      o[k] = el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value;
      if (o.wire && !o.stroke) {
        if (k === "wire") o.stroke = 1;
        else o.wire = false;
      }
      if (tab === "source") display("art");
      sync();
      request(k === "focus" || k === "count" ? 3 : 1);
    };
    el.onchange = () => {
      editing = false;
      flush();
    };
  }
  $("radius").oninput = () => text("radiusval", $("radius").value);
  $("radius").oninput();
  for (const k of ["shuffle", "reset", "rebuild"])
    $(k).onclick = () => {
      flush();
      remember();
      if (k === "reset") {
        o = { ...initial };
        show = false;
        mode = "edit";
      }
      if (k === "shuffle") o.seed = (o.seed + 1) % 1000000;
      sync();
      display("art");
      render(3);
      setMessage("Mesh regenerated. Undo restores the previous points and style.");
    };
  async function loadPhoto(input) {
    if (busy) return;
    const id = ++loadId;
    let bitmap;
    try {
      setMessage("Opening photo…");
      let file = input;
      if (typeof input === "number") {
        const res = await fetch(new URL(examples[input], base));
        if (!res.ok) throw Error("Could not load the sample. Open your own photo.");
        file = new File(
          [await res.blob()],
          ["Butterfly", "Moraine Lake", "Delicate Arch", "Grand Central"][input] + ".jpg",
          { type: "image/jpeg" },
        );
      }
      if (
        !file.size ||
        file.size > 40 * 1048576 ||
        (!/^image\/(jpeg|png|webp|avif)$/i.test(file.type) &&
          !(!file.type && /\.(jpe?g|png|webp|avif)$/i.test(file.name)))
      )
        throw Error("Choose a JPEG, PNG, WebP or AVIF up to 40 MiB.");
      bitmap = await PZPhotoInput.decode(file);
      if (id !== loadId) return;
      if (bitmap.width * bitmap.height > 48000000) throw Error("Photo exceeds 48 megapixels.");
      const scale = Math.min(1, 1152 / Math.max(bitmap.width, bitmap.height));
      if (Math.max(bitmap.width, bitmap.height) / Math.min(bitmap.width, bitmap.height) > 20)
        throw Error("Choose a photo with an aspect ratio up to 20:1.");
      const img = document.createElement("canvas");
      img.width = Math.max(1, Math.round(bitmap.width * scale));
      img.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = img.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, img.width, img.height);
      startPhoto(img, { width: bitmap.width, height: bitmap.height });
      sourceName =
        file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]/g, "_")
          .slice(0, 60) || "photo";
      text("name", file.name + " · " + bitmap.width + " × " + bitmap.height);
      setMessage("Photo ready. Drop or paste another image, or click the artwork to refine it.");
      sync();
      thumbnails();
    } catch (e) {
      if (id === loadId)
        setMessage(
          e.name === "InvalidStateError"
            ? "Could not decode this photo. Try a different JPEG or PNG."
            : e.message,
          true,
        );
    } finally {
      bitmap?.close();
    }
  }
  $("example").onchange = (e) => {
    if (e.target.value !== "") loadPhoto(Number(e.target.value));
    e.target.value = "";
  };
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) loadPhoto(f);
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("lm-drop");
  };
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (e.dataTransfer.files[0]) loadPhoto(e.dataTransfer.files[0]);
  };
  document.addEventListener("paste", (e) => {
    const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
    if (file) {
      e.preventDefault();
      loadPhoto(file);
    }
  });

  function download(blob, name) {
    const a = document.createElement("a");
    a.download = name;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  function startPhoto(canvas, dimensions) {
    flush();
    photo = canvas;
    sourceSize = dimensions;
    img = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    history = [];
    future = [];
    drag = null;
    o = { ...initial };
    mode = "edit";
    show = false;
    selected = -1;
    view.width = art.width = img.width;
    view.height = art.height = img.height;
    display("art");
    fit();
    render(3);
  }
  $("recipe").onclick = () => {
    flush();
    download(
      new Blob([JSON.stringify({ version: "lp1", ...snapshot() })], { type: "application/json" }),
      "low-poly-settings.json",
    );
  };
  $("import").onclick = () => $("json").click();
  $("json").onchange = async (e) => {
    const file = e.target.files[0],
      id = loadId;
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 600000) throw Error();
      const { version, options, points: p } = JSON.parse(await file.text());
      if (id !== loadId) return;
      if (version !== "lp1" || !Array.isArray(p) || p.length < 4 || p.length > 5000) throw Error();
      const opts = {};
      for (const [k, d] of Object.entries(initial)) {
        const v = options[k];
        if (typeof v !== typeof d) throw Error();
        if (typeof v === "string" && !/^#[0-9a-f]{6}$/i.test(v)) throw Error();
        if (
          typeof v === "number" &&
          (!Number.isFinite(v) ||
            v < (k === "seed" ? 0 : Number($(k).min)) ||
            v > (k === "seed" ? 999999 : Number($(k).max)) ||
            (k === "stroke" ? !Number.isInteger(v * 10) : !Number.isInteger(v)))
        )
          throw Error();
        opts[k] = v;
      }
      if ((opts.wire && !opts.stroke) || opts.count % 10) throw Error();
      const seen = new Set();
      const clean = p.map(({ x, y }, i) => {
        if (
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          x < 0 ||
          x > 1 ||
          y < 0 ||
          y > 1 ||
          (i < 4 && (x !== [0, 1, 1, 0][i] || y !== [0, 0, 1, 1][i]))
        )
          throw Error();
        const key = x + "," + y;
        if (seen.has(key)) throw Error();
        seen.add(key);
        return { x, y };
      });
      flush();
      remember();
      restore({ options: opts, points: clean });
      display("art");
      setMessage("Mesh and style loaded.");
    } catch {
      setMessage("Invalid settings. Choose a JSON file from Low Poly Studio.", true);
    }
  };
  function dimensions() {
    const format = $("format").value,
      quality = Number($("quality").value) / 100;
    text("qualityval", $("quality").value + "%");
    $("qualityrow").hidden = !["jpeg", "webp"].includes(format);
    text("download", "Download " + format.toUpperCase());
    if (!photo) return;
    const scale =
      (Number($("size").value) || Math.min(Math.max(sourceSize.width, sourceSize.height), 4096)) /
      Math.max(sourceSize.width, sourceSize.height);
    const w = Math.max(1, Math.round(sourceSize.width * scale)),
      h = Math.max(1, Math.round(sourceSize.height * scale));
    text(
      "dim",
      w +
        " × " +
        h +
        (format === "svg" ? " · scalable vector paths" : " px") +
        (format === "jpeg" ? " · opaque" : ""),
    );
    return { format, w, h, quality };
  }
  for (const id of ["format", "size", "quality"]) $(id).oninput = dimensions;
  async function output(cloud) {
    if (!photo || busy) return;
    busy = true;
    buttons();
    flush();
    try {
      const { format, w, h, quality } = dimensions();
      const name = sourceName + "-low-poly." + (format === "jpeg" ? "jpg" : format);
      let blob;
      if (format === "svg") {
        blob = new Blob([paint(null, points, faces, o, w, h)], { type: "image/svg+xml" });
      } else {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const type = "image/" + format;
        paint(canvas.getContext("2d"), points, faces, format === "jpeg" ? { ...o, clear: false } : o, w, h);
        // Antialiasing two adjacent polygons can leave a fractional alpha
        // seam even when an opaque photograph covers the entire canvas.
        if (format !== "jpeg" && o.clear && !o.wire && o.seal && faces.every((f) => f.alpha === 1)) {
          const outputCtx = canvas.getContext("2d");
          for (let row = 0; row < h; row += 256) {
            const strip = outputCtx.getImageData(0, row, w, Math.min(h - row, 256));
            for (let i = 3; i < strip.data.length; i += 4) strip.data[i] = 255;
            outputCtx.putImageData(strip, 0, row);
          }
        }
        blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
        if (!blob || blob.type !== type) throw Error("This export is unavailable here. Try PNG.");
      }
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a local copy.");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Low Poly Studio" });
      } else {
        download(blob, name);
        setMessage("Download prepared · " + name + " · " + Math.ceil(blob.size / 1024) + " KB");
      }
    } catch (e) {
      setMessage(e.message, true);
    } finally {
      busy = false;
      buttons();
    }
  }
  $("save").onclick = $("download").onclick = () => output(false);
  if ($("cloud")) $("cloud").onclick = () => output(true);
  sync();
  display("art");
  loadPhoto(0);
})();
