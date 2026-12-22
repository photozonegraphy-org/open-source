(() => {
  "use strict";
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("ht-" + id),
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
    $("message").classList.toggle("ht-error", error);
  }

  const { prepare, presets, defaults, names, screen, render, clamp } = Halftone;
  const view = $("view"),
    ctx = view.getContext("2d"),
    proof = document.createElement("canvas");
  const initial = { ...defaults, ...presets.Comic };
  let o = { ...initial },
    photo,
    source,
    job,
    sourceName,
    sourceSize,
    history = [],
    future = [],
    loadId = 0,
    busy = false,
    solo = -1,
    tab = "art",
    drag = null,
    raf = 0;
  let zoom = 1,
    px = 0.5,
    py = 0.5;
  $("quality").value = 96;
  function buttons() {
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    for (const id of ["reset", "download", "save", "recipe", "import", "cloud"])
      if ($(id)) $(id).disabled = !photo || busy;
  }
  function remember() {
    history.push({ ...o });
    if (history.length > 40) history.shift();
    future = [];
    buttons();
  }
  function restore(options) {
    o = { ...options };
    solo = -1;
    display("art");
    sync();
    refresh();
  }
  function travel(back) {
    const from = back ? history : future,
      to = back ? future : history;
    if (!from.length) return;
    to.push({ ...o });
    restore(from.pop());
    setMessage(back ? "Edit undone." : "Edit restored.");
  }
  $("undo").onclick = () => travel(true);
  $("redo").onclick = () => travel(false);
  $("reset").onclick = () => {
    remember();
    $("zoom").value = "1";
    zoom = 1;
    px = py = 0.5;
    restore(initial);
  };
  function request() {
    if (!raf) raf = requestAnimationFrame(refresh);
  }
  function flush() {
    if (raf) refresh();
  }
  function refresh() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!photo) return;
    job = screen(source, o);
    renderProof();
  }
  function renderProof() {
    if (!job) return;
    const w = proof.width,
      h = proof.height,
      g = proof.getContext("2d");
    g.clearRect(0, 0, w, h);
    g.save();
    transform(g);
    render(g, job, w, h, solo);
    g.restore();
    draw();
    const layers = solo < 0 ? job.plates : [job.plates[solo]];
    text(
      "summary",
      solo < 0
        ? layers.reduce((sum, p) => sum + p.marks.length, 0).toLocaleString() +
            " marks · " +
            layers.length +
            (layers.length > 1 ? " inks" : " ink")
        : Math.round(layers[0].coverage * 100) + "% mean coverage",
    );
    dimensions();
  }
  function transform(g) {
    g.translate(view.width / 2, view.height / 2);
    g.scale(zoom, zoom);
    g.translate(-px * view.width, -py * view.height);
  }
  function draw() {
    if (!photo) return;
    const w = view.width,
      h = view.height;
    ctx.clearRect(0, 0, w, h);
    if (tab !== "source") ctx.drawImage(proof, 0, 0);
    if (tab !== "art") {
      const x = tab === "split" ? Math.round((w * Number($("split").value)) / 100) : w;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, x, h);
      ctx.clip();
      ctx.clearRect(0, 0, w, h);
      transform(ctx);
      ctx.drawImage(photo, 0, 0, w, h);
      ctx.restore();
      if (tab === "split") {
        const d = w / Math.max(view.clientWidth, 1);
        ctx.fillStyle = "#182532";
        ctx.fillRect(x - 2 * d, 0, 4 * d, h);
        ctx.fillStyle = "#fff";
        ctx.fillRect(x - d, 0, 2 * d, h);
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
    root.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === tab));
    $("splitrow").hidden = tab !== "split";
    view.style.cursor = tab === "split" ? "ew-resize" : zoom > 1 ? "grab" : "default";
    view.style.touchAction = tab === "split" || zoom > 1 ? "none" : "pan-y";
    draw();
  }
  root.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => display(b.dataset.view)));
  $("split").oninput = draw;
  $("expand").onclick = () => {
    text("expand", root.classList.toggle("ht-big") ? "Collapse" : "Expand");
  };
  function pan(x, y) {
    const margin = 0.5 / zoom;
    px = clamp(x, margin, 1 - margin);
    py = clamp(y, margin, 1 - margin);
    renderProof();
  }
  $("zoom").onchange = () => {
    zoom = Number($("zoom").value);
    pan(px, py);
    display(tab);
  };
  view.onpointerdown = (e) => {
    if (!photo || !e.isPrimary || e.button !== 0 || (tab !== "split" && zoom === 1)) return;
    drag = { x: e.clientX, y: e.clientY, px, py };
    view.setPointerCapture(e.pointerId);
    if (tab === "split") view.onpointermove(e);
  };
  let moveFrame = 0;
  view.onpointermove = (e) => {
    if (!drag || !view.hasPointerCapture(e.pointerId)) return;
    const r = view.getBoundingClientRect();
    if (tab === "split") {
      $("split").value = (100 * (e.clientX - r.left)) / r.width;
      draw();
      return;
    }
    const x = drag.px - (e.clientX - drag.x) / (zoom * r.width),
      y = drag.py - (e.clientY - drag.y) / (zoom * r.height);
    cancelAnimationFrame(moveFrame);
    moveFrame = requestAnimationFrame(() => pan(x, y));
  };
  view.onlostpointercapture = () => (drag = null);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("ht-big")) $("expand").click();
    if (!root.contains(e.target) || e.target.matches("input,select,textarea")) return;
    if ((e.ctrlKey || e.metaKey) && ["z", "y"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      travel(e.key.toLowerCase() === "z" && !e.shiftKey);
      return;
    }
    if (e.target !== view || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    if (tab === "split") {
      $("split").value = Number($("split").value) + (e.key === "ArrowLeft" ? -2 : 2);
      draw();
      return;
    }
    pan(
      px + (((e.key === "ArrowRight") - (e.key === "ArrowLeft")) * 0.1) / zoom,
      py + (((e.key === "ArrowDown") - (e.key === "ArrowUp")) * 0.1) / zoom,
    );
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
    for (const b of $("looks").children) {
      const c = b.firstChild,
        scale = 220 / Math.max(photo.width, photo.height);
      c.width = Math.max(1, photo.width * scale);
      c.height = Math.max(1, photo.height * scale);
      const job = screen(source, { ...defaults, ...presets[b.dataset.look], density: 32 });
      render(c.getContext("2d"), job, c.width, c.height);
    }
  }
  for (const name of Object.keys(presets)) {
    const b = document.createElement("button");
    b.dataset.look = name;
    b.append(document.createElement("canvas"), name);
    b.onclick = () => {
      if (photo) {
        remember();
        restore({ ...defaults, ...presets[name] });
      }
    };
    $("looks").append(b);
  }
  function plates() {
    const labels = ["Composite", ...names(o.mode)];
    const row = $("plates");
    if (row.dataset.mode !== o.mode) {
      row.dataset.mode = o.mode;
      row.replaceChildren();
      labels.forEach((s, i) => {
        const b = document.createElement("button");
        if (i) b.append(document.createElement("i"));
        b.append(s);
        b.dataset.plate = i - 1;
        b.onclick = () => {
          if (!photo) return;
          flush();
          solo = i - 1;
          display("art");
          plates();
          renderProof();
        };
        row.append(b);
      });
    }
    Array.from(row.children).forEach((b, i) => {
      b.setAttribute("aria-pressed", i - 1 === solo);
      if (i) b.firstChild.style.background = o["ink" + (i - 1)];
    });
  }
  function sync() {
    for (const [k, v] of Object.entries(o)) {
      if (typeof v === "boolean") $(k).checked = v;
      else $(k).value = v;
      if ($(k + "val"))
        text(
          k + "val",
          k === "gamma" ? (v / 100).toFixed(2) : v + (k.startsWith("angle") ? "°" : k === "density" ? "" : "%"),
        );
    }
    const labels = names(o.mode);
    for (let i = 0; i < 4; i++) {
      $("channel" + i).hidden = i >= labels.length;
      text("label" + i, labels[i] || "");
    }
    $("offset").hidden = o.mode === "mono";
    $("cmyk").hidden = o.mode !== "process";
    for (const b of $("looks").children) {
      const style = { ...defaults, ...presets[b.dataset.look] };
      b.setAttribute(
        "aria-pressed",
        Object.keys(style).every((k) => o[k] === style[k]),
      );
    }
    plates();
    buttons();
    dimensions();
  }
  for (const k of Object.keys(defaults)) {
    const el = $(k);
    let editing = false;
    el.oninput = () => {
      if (!photo) {
        sync();
        return;
      }
      if (!editing) {
        remember();
        editing = true;
      }
      o[k] = el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value;
      if (k === "mode") {
        solo = -1;
        const base = { ...defaults, ...presets[{ mono: "Newsprint", duo: "Indigo", process: "Comic" }[o.mode]] };
        for (const key of Object.keys(o)) if (/^(ink|angle|multiply|shift)/.test(key)) o[key] = base[key];
      }
      if (tab === "source") display("art");
      sync();
      request();
    };
    el.onchange = () => {
      editing = false;
      flush();
    };
  }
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
      setMessage(
        "Photo ready. Drop or paste your photo, or choose an ink below the preview to inspect its plate.",
      );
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

  function startPhoto(canvas, size) {
    cancelAnimationFrame(moveFrame);
    photo = canvas;
    sourceSize = size;
    source = prepare(canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height));
    history = [];
    future = [];
    drag = null;
    solo = -1;
    zoom = 1;
    px = py = 0.5;
    $("zoom").value = "1";
    const scale = 1400 / Math.max(canvas.width, canvas.height);
    view.width = proof.width = Math.round(canvas.width * scale);
    view.height = proof.height = Math.round(canvas.height * scale);
    fit();
    restore(initial);
  }
  $("recipe").onclick = () =>
    download(
      new Blob([JSON.stringify({ version: "ht1", options: o })], { type: "application/json" }),
      "halftone-style.json",
    );
  $("import").onclick = () => $("json").click();
  $("json").onchange = async (e) => {
    const file = e.target.files[0],
      id = loadId;
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 16384) throw Error();
      const { version, options } = JSON.parse(await file.text());
      if (id !== loadId) return;
      if (version !== "ht1") throw Error();
      const opts = {};
      for (const [k, d] of Object.entries(defaults)) {
        const v = options[k],
          el = $(k);
        if (typeof v !== typeof d) throw Error();
        if (el.tagName === "SELECT" && ![...el.options].some((a) => a.value === v)) throw Error();
        if (el.type === "color" && !/^#[0-9a-f]{6}$/i.test(v)) throw Error();
        if (typeof v === "number" && (!Number.isInteger(v) || v < Number(el.min) || v > Number(el.max)))
          throw Error();
        opts[k] = v;
      }
      remember();
      restore(opts);
      setMessage("Print style loaded.");
    } catch {
      setMessage("Invalid settings. Choose a JSON file from Halftone Studio.", true);
    }
  };
  function dimensions() {
    const format = $("format").value,
      quality = Number($("quality").value) / 100;
    text("qualityval", $("quality").value + "%");
    $("qualityrow").hidden = !["jpeg", "webp"].includes(format);
    text("download", "Download " + format.toUpperCase());
    if (!photo) return;
    const long = Math.max(sourceSize.width, sourceSize.height);
    const scale = (Number($("size").value) || Math.min(long, 4096)) / long;
    const w = Math.max(1, Math.round(sourceSize.width * scale)),
      h = Math.max(1, Math.round(sourceSize.height * scale));
    const label =
      format === "zip" ? "All plates and proof" : solo < 0 ? "Composite" : names(o.mode)[solo] + " plate";
    text(
      "dim",
      label +
        " · " +
        w +
        " × " +
        h +
        " px · " +
        (Math.max(w, h) / o.density).toFixed(1) +
        " px per cell" +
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
      const plate = solo >= 0 && format !== "zip" ? "-" + job.plates[solo].name.toLowerCase() : "";
      const name = sourceName + "-halftone" + plate + "." + (format === "jpeg" ? "jpg" : format);
      let blob;
      if (format === "zip") {
        if (!window.JSZip) throw Error("ZIP library unavailable. Download individual SVG plates.");
        const zip = new JSZip();
        zip.file("composite.svg", render(null, job, w, h));
        job.plates.forEach((p, k) => zip.file(k + 1 + "-" + p.name + ".svg", render(null, job, w, h, k)));
        zip.file("style.json", JSON.stringify({ version: "ht1", options: o }));
        setMessage("Preparing plates…");
        blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      } else if (format === "svg") {
        blob = new Blob([render(null, job, w, h, solo)], { type: "image/svg+xml" });
      } else {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const type = "image/" + format;
        const out = format === "jpeg" ? { ...job, style: { ...o, clear: false } } : job;
        render(canvas.getContext("2d"), out, w, h, solo);
        blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
        if (!blob || blob.type !== type) throw Error("This export is unavailable here. Try PNG.");
      }
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a local copy.");
        setMessage("Opening Cloud save…");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Halftone Studio" });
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
