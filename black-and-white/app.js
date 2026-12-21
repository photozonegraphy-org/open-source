"use strict";
(() => {
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("dk-" + id),
    num = (id) => +$(id).value;
  const { defaults, looks, process, prepare, meter, size, filename } = Darkroom;
  const example = new URL("../saliency-map-generator/assets/lake.jpg", document.currentScript.src);
  const canvas = () => document.createElement("canvas"),
    ctx = (c) => c.getContext("2d", { willReadFrequently: true });
  let photos = [],
    index = 0,
    bitmap = null,
    source = null,
    result = null,
    mode = "split",
    busy = false,
    ticket = 0,
    frame = 0;
  let cursor = null,
    drag = null,
    canceled = false,
    activeLook = 0;
  const values = Object.keys(defaults());
  const options = () => Object.fromEntries(values.map((k) => [k, num(k)]));
  const text = (id, s) => ($(id).textContent = s);
  function say(msg, error = false) {
    text("message", msg);
    $("notice").classList.toggle("dk-error", error);
  }
  function lock(value, canStop = false) {
    busy = value;
    root.querySelector(".lm-bar").inert = value;
    root.querySelector(".dk-layout").inert = value;
    $("stop").hidden = !canStop;
  }
  function scaleImage(pic, edge) {
    const c = canvas();
    [c.width, c.height] = size(pic.width, pic.height, edge);
    const x = ctx(c);
    x.imageSmoothingQuality = "high";
    x.drawImage(pic, 0, 0, c.width, c.height);
    return c;
  }
  function hist(stats) {
    const c = $("hist"),
      x = c.getContext("2d");
    x.clearRect(0, 0, 512, 120);
    const top = Math.log1p(Math.max(1, ...stats.bins));
    x.fillStyle = "#cbd7df";
    for (let n = 0; n < 256; n++) x.fillRect(n * 2, 120, 2, (-115 * Math.log1p(stats.bins[n])) / top);
    const percent = (n) => (stats.pixels ? ((n * 100) / stats.pixels).toFixed(2) + "%" : "—");
    text("high", percent(stats.high));
    text("low", percent(stats.low));
  }
  function view() {
    $("divider").hidden = mode !== "split" || !bitmap;
    for (const id of ["before", "after", "split"]) $(id).setAttribute("aria-pressed", id === mode);
    if (!source) return;
    const grid = $("grid"),
      x = ctx(grid),
      w = grid.width,
      h = grid.height;
    const cut = mode === "before" ? w : mode === "after" ? 0 : Math.round((w * num("position")) / 100);
    if (cut) x.putImageData(source, 0, 0, 0, 0, cut, h);
    if (cut < w) x.putImageData(result, 0, 0, cut, 0, w - cut, h);
    grid.classList.toggle("compare", mode === "split");
    $("seam").hidden = mode !== "split";
    $("seam").style.left = num("position") + "%";
    $("a").hidden = cut < w * 0.2;
    $("b").hidden = cut > w * 0.8;
  }
  function update() {
    cancelAnimationFrame(frame);
    const s = options();

    for (const k of values) text(k + "val", s[k]);
    const sum = s.red + s.green + s.blue;
    text(
      "gains",
      sum
        ? ["red", "green", "blue"]
            .map((k) => k[0].toUpperCase() + " " + Math.round((100 * s[k]) / sum) + "%")
            .join("  ")
        : "Equal weights",
    );
    text("active", activeLook < 0 ? "Custom" : looks[activeLook][0]);
    for (const [i, btn] of [...$("strip").children].entries())
      btn.setAttribute("aria-pressed", activeLook === i);
    brushState();
    $("clear").disabled = $("download").disabled = !bitmap;
    $("zip").disabled = photos.length < 2;
    $("track").hidden = photos.length < 2;
    $("prev").disabled = !index;
    $("next").disabled = index >= photos.length - 1;
    $("list").value = index;
    $("empty").hidden = !!bitmap;
    $("photo").hidden = !bitmap;
    const stats = meter();
    if (source) {
      result.data.set(source.data);
      process(
        result.data,
        prepare(s),
        result.width,
        result.height,
        0,
        localPixels(),
        stats,
        $("warn").checked,
      );
    }
    hist(stats);
    view();
    exportInfo();
  }
  function exportInfo() {
    const type = $("format").value;
    $("quality").disabled = type === "png";
    text("qualityval", type === "png" ? "Lossless" : num("quality") + "%");
    text("download", "Download " + type.toUpperCase());
    text(
      "dim",
      bitmap
        ? size(bitmap.width, bitmap.height, num("edge")).join(" × ") + " px · " + photos.length + " in batch"
        : "",
    );
  }
  function presets() {
    $("strip").replaceChildren();
    if (!bitmap) return;
    const img = scaleImage(bitmap, 144),
      data = ctx(img).getImageData(0, 0, img.width, img.height);
    for (const [i, [name, params]] of looks.entries()) {
      const button = document.createElement("button"),
        preview = canvas();
      preview.width = img.width;
      preview.height = img.height;
      const pixels = new ImageData(data.data.slice(), img.width, img.height);
      process(pixels.data, prepare({ ...defaults(), ...params }), img.width, img.height);
      ctx(preview).putImageData(pixels, 0, 0);
      button.append(preview, name);
      button.onclick = () => look(i);
      $("strip").append(button);
    }
    $("strip").hidden = false;
  }
  function look(i) {
    activeLook = i;
    const params = { ...defaults(), ...looks[i][1] };
    for (const k of values) $(k).value = params[k];
    if (mode === "before" || (mode === "split" && num("position") === 100)) mode = "after";
    update();
  }
  function reset() {
    $("warn").checked = false;
    look(0);
  }
  $("left").onclick = () => $("strip").scrollBy(-Math.max(125, $("strip").clientWidth * 0.8), 0);
  $("right").onclick = () => $("strip").scrollBy(Math.max(125, $("strip").clientWidth * 0.8), 0);
  const edits = new WeakMap();
  let brush = "",
    mask = null,
    stroke = null,
    maskBytes = null;
  const grid = $("grid");
  function historyFor(file) {
    if (!edits.has(file)) edits.set(file, { actions: [], redo: [] });
    return edits.get(file);
  }
  function grayMask(m) {
    const x = ctx(m);
    x.fillStyle = "#808080";
    x.fillRect(0, 0, m.width, m.height);
  }
  function dab(m, s, x, y) {
    const radius = Math.max(1, (s.diameter * Math.min(m.width, m.height)) / 200);
    const c = ctx(m),
      v = s.tool === "dodge" ? 255 : s.tool === "burn" ? 0 : 128;
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    const a = s.strength / 100;
    g.addColorStop(0, "rgba(" + [v, v, v, a] + ")");
    g.addColorStop(1, "rgba(" + [v, v, v, 0] + ")");
    c.fillStyle = g;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  function segment(m, s, i) {
    const [u, v] = s.path[i],
      x = u * m.width,
      y = v * m.height;
    if (!i) {
      dab(m, s, x, y);
      return;
    }
    const [prevU, prevV] = s.path[i - 1];
    const dx = x - prevU * m.width,
      dy = y - prevV * m.height;
    const count = Math.ceil(
      Math.hypot(dx, dy) / Math.max(1, (s.diameter * Math.min(m.width, m.height)) / 400),
    );
    for (let k = 0; k < count; k++) dab(m, s, x - (dx * k) / count, y - (dy * k) / count);
  }
  function buildMask(file, pic) {
    const h = historyFor(file);
    if (!h.actions.length) return null;
    const m = canvas();
    [m.width, m.height] = size(pic.width, pic.height, 1280);
    grayMask(m);
    const lastClear = h.actions.findLastIndex((s) => s.tool === "clear");
    for (const s of h.actions.slice(lastClear + 1)) for (let i = 0; i < s.path.length; i++) segment(m, s, i);
    return m;
  }
  function rebuild() {
    mask = bitmap ? buildMask(photos[index], bitmap) : null;
    maskBytes = null;
  }
  function localPixels() {
    if (!mask) return null;
    if (!maskBytes) maskBytes = ctx(mask).getImageData(0, 0, mask.width, mask.height).data;
    return maskBytes;
  }
  function setBrush(next) {
    brush = next;
    drag = null;
    stroke = null;
    for (const k of ["dodge", "burn", "erase"]) $(k).setAttribute("aria-pressed", brush === k);
    $("brush").hidden = !brush;
    grid.classList.toggle("painting", !!brush);
    $("cross").hidden = true;
    if (brush) {
      mode = "after";
      say("Paint on this photo only. Each pass builds up the effect. Use Erase to soften edits.");
    }
    view();
  }
  function brushState() {
    for (const k of ["dodge", "burn", "erase"]) $(k).disabled = !bitmap;
    const h = bitmap && historyFor(photos[index]);
    $("undo").disabled = !h?.actions.length;
    $("redo").disabled = !h?.redo.length;
    $("wipe").disabled = !h?.actions.length || h.actions.at(-1).tool === "clear";
    for (const key of ["radius", "flow"]) text(key + "val", num(key) + "%");
  }
  function start(point) {
    if (!bitmap || !brush) return;
    const h = historyFor(photos[index]);
    if (!mask) {
      mask = canvas();
      mask.width = source.width;
      mask.height = source.height;
      grayMask(mask);
    }
    h.redo = [];
    stroke = { tool: brush, diameter: num("radius"), strength: num("flow"), path: [] };
    h.actions.push(stroke);
    extend(point);
  }
  function extend(point) {
    const prev = stroke.path.at(-1);
    if (
      prev &&
      Math.hypot((point[0] - prev[0]) * mask.width, (point[1] - prev[1]) * mask.height) <
        Math.max(1, (stroke.diameter * Math.min(mask.width, mask.height)) / 500)
    )
      return;
    stroke.path.push(point);
    segment(mask, stroke, stroke.path.length - 1);
    maskBytes = null;
    schedule();
  }
  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  }
  for (const key of ["undo", "redo", "wipe"])
    $(key).onclick = () => {
      const h = historyFor(photos[index]);
      if (key === "undo") h.redo.push(h.actions.pop());
      else if (key === "redo") h.actions.push(h.redo.pop());
      else {
        h.actions.push({ tool: "clear" });
        h.redo = [];
      }
      rebuild();
      update();
    };
  for (const k of ["dodge", "burn", "erase"]) $(k).onclick = () => setBrush(brush === k ? "" : k);
  $("done").onclick = () => {
    setBrush("");
    say("Local edits retained for this frame.");
  };
  $("radius").oninput = $("flow").oninput = brushState;
  function coords(e) {
    const r = grid.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    ];
  }
  function ring(point) {
    cursor = point;
    const el = $("cross"),
      d = (num("radius") * Math.min(grid.clientWidth, grid.clientHeight)) / 100;
    el.hidden = false;
    el.style.width = el.style.height = d + "px";
    el.style.left = point[0] * 100 + "%";
    el.style.top = point[1] * 100 + "%";
  }
  grid.onpointerdown = (e) => {
    if (!bitmap || e.button || !e.isPrimary) return;
    if (!brush && mode !== "split") return;
    grid.setPointerCapture(e.pointerId);
    drag = e.pointerId;
    if (brush) {
      ring(coords(e));
      start(cursor);
    } else {
      $("position").value = coords(e)[0] * 100;
      view();
    }
  };
  grid.onpointermove = (e) => {
    if (!e.isPrimary) return;
    if (brush) ring(coords(e));
    if (e.pointerId !== drag) return;
    if (stroke) extend(cursor);
    else {
      $("position").value = coords(e)[0] * 100;
      view();
    }
  };
  grid.onpointerup =
    grid.onlostpointercapture =
    grid.onpointercancel =
      (e) => {
        if (drag !== e.pointerId) return;
        drag = null;
        stroke = null;
        $("cross").hidden = true;
        update();
      };
  grid.onpointerleave = grid.onblur = () => {
    $("cross").hidden = true;
  };
  grid.onkeydown = (e) => {
    if (e.key === "Escape") {
      setBrush("");
      return;
    }
    if (!brush || !bitmap || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", " "].includes(e.key)) return;
    e.preventDefault();
    const [x, y] = cursor || [0.5, 0.5],
      d = e.shiftKey ? 0.05 : 0.01;
    ring([
      Math.max(0, Math.min(1, x + d * ((e.key === "ArrowRight") - (e.key === "ArrowLeft")))),
      Math.max(0, Math.min(1, y + d * ((e.key === "ArrowDown") - (e.key === "ArrowUp")))),
    ]);
    if (e.key === "Enter" || e.key === " ") {
      start(cursor);
      stroke = null;
      update();
    }
  };
  function selectBitmap(pic, i) {
    const proxy = scaleImage(pic, 1280);
    const input = ctx(proxy).getImageData(0, 0, proxy.width, proxy.height);
    bitmap?.close();
    bitmap = pic;
    index = i;
    source = input;
    result = new ImageData(proxy.width, proxy.height);
    $("grid").width = proxy.width;
    $("grid").height = proxy.height;
    $("photo").style.setProperty("--ar", proxy.width / proxy.height);
    cursor = null;
    $("cross").hidden = true;
    text("summary", photos[i].name + " · " + pic.width + " × " + pic.height);
    rebuild();
    presets();
    update();
  }
  async function decode(file) {
    if (!/\.(jpe?g|webp|avif|png)$/i.test(file.name) && !/^image\/(jpeg|png|webp|avif)$/.test(file.type))
      throw Error("Unsupported format");
    if (file.size > 4e7) throw Error("Over 40 MB");
    const pic = await createImageBitmap(file);
    if (pic.width * pic.height > 4e7 || Math.max(pic.width, pic.height) > 16384) {
      pic.close();
      throw Error("Over 40 MP or 16,384 pixels per side");
    }
    return pic;
  }
  async function open(files, isExample = false) {
    if (busy || !files.length) return;
    ticket++;
    lock(true);
    const batch = [],
      issues = new Set();
    let bytes = 0,
      pic = null;
    try {
      for (const [i, f] of files.entries()) {
        if (batch.length >= 20) {
          issues.add("20 photo limit");
          break;
        }
        if (bytes + f.size > 3e8) {
          issues.add("300 MB batch limit");
          continue;
        }
        say("Opening " + (i + 1) + " of " + files.length + "…");
        try {
          const next = await decode(f);
          if (!pic) pic = next;
          else next.close();
          batch.push(f);
          bytes += f.size;
        } catch (e) {
          issues.add(e.name === "Error" ? e.message : "Unable to decode");
        }
      }
      if (!batch.length) throw Error("No usable images. " + [...issues].join(", ") + ".");
      photos = batch;
      $("list").replaceChildren(...photos.map((f, i) => new Option(i + 1 + " · " + f.name, i)));
      setBrush("");
      mode = "split";
      $("position").value = 50;
      selectBitmap(pic, 0);
      pic = null;
      reset();
      if (isExample) {
        look(1);
        say("Example · Original at left, Silver at right. Drag the divider to compare.");
      } else
        say(
          "Opened " +
            batch.length +
            ". " +
            (issues.size
              ? "Skipped " + (files.length - batch.length) + " (" + [...issues].join(", ") + "). "
              : "") +
            "Looks apply to all photos. Brush edits stay on this frame.",
          !!issues.size,
        );
    } catch (e) {
      say(e.message, true);
    } finally {
      pic?.close();
      lock(false);
    }
  }
  async function examplePhoto() {
    if (busy) return;
    const id = ++ticket;
    say("Loading example…");
    try {
      const response = await fetch(example);
      if (!response.ok) throw Error();
      const blob = await response.blob();
      if (id === ticket) await open([new File([blob], "Moraine Lake.jpg", { type: "image/jpeg" })], true);
    } catch {
      if (id === ticket) say("Example unavailable. Open a local photo.", true);
    }
  }
  async function change(i, remove = false) {
    if (busy || i < 0 || i >= photos.length) return;
    lock(true);
    try {
      const next = await decode(photos[i]);
      if (remove) {
        photos.splice(index, 1);
        $("list").replaceChildren(...photos.map((f, j) => new Option(j + 1 + " · " + f.name, j)));
        if (i > index) i--;
      }
      selectBitmap(next, i);
      say(
        "Showing photo " +
          (i + 1) +
          " of " +
          photos.length +
          ". Looks are shared. Brush edits stay on this frame.",
      );
    } catch (e) {
      $("list").value = index;
      say("Could not reopen that photo. Check the source file.", true);
    } finally {
      lock(false);
    }
  }
  async function encode(pic, prepared, progress, i) {
    const c = scaleImage(pic, num("edge")),
      x = ctx(c),
      format = $("format").value;
    try {
      const m = i === index ? mask : buildMask(photos[i], pic);
      const band = canvas();
      if (m) {
        band.width = c.width;
        band.height = 128;
      }
      let last = performance.now();
      for (let y = 0; y < c.height; y += 128) {
        if (canceled) throw Error("Canceled");
        const part = x.getImageData(0, y, c.width, Math.min(128, c.height - y));
        let local = null;
        if (m) {
          const layer = ctx(band);
          layer.drawImage(m, 0, -y, c.width, c.height);
          local = layer.getImageData(0, 0, c.width, part.height).data;
        }
        process(part.data, prepared, c.width, c.height, y, local);
        x.putImageData(part, 0, y);
        if (performance.now() - last > 45) {
          progress(Math.round((100 * (y + part.height)) / c.height));
          await new Promise((resolve) => setTimeout(resolve, 0));
          last = performance.now();
        }
      }
      if (format === "jpeg") {
        x.globalCompositeOperation = "destination-over";
        x.fillStyle = "#fff";
        x.fillRect(0, 0, c.width, c.height);
      }
      const mime = "image/" + format;
      const blob = await new Promise((resolve) => c.toBlob(resolve, mime, num("quality") / 100));
      if (blob?.type !== mime)
        throw Error("This browser could not encode the image. Try PNG or reduce the long edge.");
      return blob;
    } finally {
      c.width = 0;
    }
  }
  async function save(batch) {
    if (!bitmap || busy) return;
    lock(true, true);
    canceled = false;
    ticket++;
    try {
      const prepared = prepare(options()),
        zip = batch ? new JSZip() : null;
      let blob,
        name,
        total = 0;
      for (const i of batch ? photos.keys() : [index]) {
        if (canceled) return;
        const progress = (p) => say("Processing " + photos[i].name + " · " + p + "%");
        progress(0);
        const pic = i === index ? bitmap : await decode(photos[i]);
        try {
          blob = await encode(pic, prepared, progress, i);
        } finally {
          if (pic !== bitmap) pic.close();
        }
        name = filename(photos[i].name, i, $("format").value);
        if (zip) {
          total += blob.size;
          if (total > 3e8) throw Error("ZIP exceeds 300 MB. Choose a smaller long edge or a smaller batch.");
          zip.file(name, blob);
        }
      }
      if (canceled) return;
      if (zip) {
        name = "darkroom.zip";
        say("Packing " + photos.length + " photos…");
        blob = await zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: true });
      }
      if (canceled) return;
      const a = document.createElement("a");
      a.download = name;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      say(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
    } catch (e) {
      say(e.message, true);
    } finally {
      lock(false);
      if (canceled) say("Export canceled.");
    }
  }
  $("open").onclick = $("empty").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    open(files);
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
    open([...e.dataTransfer.files]);
  };
  $("demo").onclick = examplePhoto;
  $("clear").onclick = () => {
    ticket++;
    photos = [];
    index = 0;
    bitmap?.close();
    bitmap = source = result = null;
    $("grid").width = 1;
    $("list").replaceChildren();
    mask = maskBytes = null;
    setBrush("");
    $("strip").replaceChildren();
    reset();
    text("summary", "No photo");
    say("Choose up to 20 photos.");
  };
  $("reset").onclick = () => {
    reset();
    say("Standard monochrome restored. Local brush edits retained.");
  };
  $("download").onclick = () => save(false);
  $("zip").onclick = () => save(true);
  $("stop").onclick = () => {
    canceled = true;
    say("Canceling…");
  };
  $("prev").onclick = () => change(index - 1);
  $("next").onclick = () => change(index + 1);
  $("list").onchange = () => change(num("list"));
  $("remove").onclick = () => change(index === photos.length - 1 ? index - 1 : index + 1, true);
  for (const id of ["before", "after", "split"])
    $(id).onclick = () => {
      setBrush("");
      mode = id;
      view();
    };
  $("position").oninput = view;
  $("warn").onchange = () => {
    if (mode === "before") mode = "after";
    update();
  };
  for (const id of ["edge", "quality", "format"]) $(id).oninput = exportInfo;

  for (const id of values) {
    $(id).oninput = () => {
      activeLook = -1;
      if (mode === "before") mode = "after";
      text(id + "val", num(id));
      schedule();
    };
    $(id).ondblclick = () => {
      $(id).value = defaults()[id];
      $(id).oninput();
    };
  }
  for (const btn of root.querySelectorAll("[data-mix]"))
    btn.onclick = () => {
      const [r, g, b] = btn.dataset.mix.split(",");
      $("red").value = r;
      $("green").value = g;
      $("blue").value = b;
      activeLook = -1;
      if (mode === "before") mode = "after";
      update();
    };
  update();
  examplePhoto();
})();
