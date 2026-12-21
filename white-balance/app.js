"use strict";
(() => {
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("wb-" + id),
    num = (id) => +$(id).value;
  const { defaults, estimate, combine, process, prepare, meter, size, factors, filename } = WhiteBalance;
  const example = new URL("../lens-correction/assets/station.jpg", document.currentScript.src);
  const canvas = () => document.createElement("canvas"),
    ctx = (c) => c.getContext("2d", { willReadFrequently: true });
  let photos = [],
    index = 0,
    bitmap = null,
    source = null,
    result = null,
    points = [],
    gains = [1, 1, 1],
    base = "Original balance",
    mode = "split",
    busy = false,
    ticket = 0,
    frame = 0;
  let cursor = null,
    drag = null,
    canceled = false;
  const values = Object.keys(defaults()).slice(1);
  const options = () => ({ gains, ...Object.fromEntries(values.map((k) => [k, num(k)])) });
  const text = (id, s) => ($(id).textContent = s);
  function say(msg, error = false) {
    text("message", msg);
    $("notice").classList.toggle("wb-error", error);
  }
  function lock(value, canStop = false) {
    busy = value;
    root.querySelector(".lm-bar").inert = value;
    root.querySelector(".wb-layout").inert = value;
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
    const top = Math.log1p(Math.max(1, ...stats.bins.map((b) => Math.max(...b))));
    x.globalCompositeOperation = "lighter";
    for (const [i, bin] of stats.bins.entries()) {
      x.fillStyle = ["#df514a", "#3fc284", "#4388ef"][i];
      for (let n = 0; n < 256; n++) x.fillRect(n * 2, 120, 2, (-115 * Math.log1p(bin[n])) / top);
    }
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
    $("seam").hidden = mode !== "split";
    $("seam").style.left = num("position") + "%";
    $("a").hidden = cut < w * 0.2;
    $("b").hidden = cut > w * 0.8;
  }
  function update() {
    cancelAnimationFrame(frame);
    const s = options();
    for (const k of values)
      text(k + "val", s[k] + (["saturation", "strength", "protect"].includes(k) ? "%" : ""));
    text(
      "gains",
      factors(s)
        .map((v, i) => "RGB"[i] + " " + v.toFixed(2))
        .join("   "),
    );
    text("base", base);
    $("auto").disabled = $("pick").disabled = $("clear").disabled = $("download").disabled = !bitmap;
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
      process(result.data, prepare(s), stats, $("warn").checked);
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
  function pointList() {
    $("points").replaceChildren();
    $("markers").replaceChildren();
    for (const [i, p] of points.entries()) {
      const btn = document.createElement("button"),
        sample = document.createElement("span");
      sample.style.background = "rgb(" + p.rgb.join(",") + ")";
      btn.append(sample, p.rgb.join(" / ") + "   ×");
      btn.setAttribute("aria-label", "Remove sample " + (i + 1) + " RGB " + p.rgb.join(" "));
      btn.onclick = () => {
        points.splice(i, 1);
        applyPoints();
      };
      $("points").append(btn);
      if (p.file === photos[index]) {
        const pin = document.createElement("span");
        pin.style.left = p.x * 100 + "%";
        pin.style.top = p.y * 100 + "%";
        pin.textContent = i + 1;
        $("markers").append(pin);
      }
    }
  }
  function applyPoints() {
    gains = combine(points);
    base = points.length ? "Neutral samples · " + points.length : "Original balance";
    pointList();
    update();
  }
  function resetTrim() {
    $("warmth").value = 0;
    $("tint").value = 0;
    $("strength").value = 100;
    if (mode === "before" || (mode === "split" && num("position") === 100)) mode = "after";
  }
  function reset() {
    for (const key of values) $(key).value = defaults()[key];
    points = [];
    gains = [1, 1, 1];
    base = "Original balance";
    $("warn").checked = false;
    pointList();
    update();
  }
  function auto() {
    try {
      const s = estimate(source.data, true);
      resetTrim();
      points = [];
      gains = s.gains;
      base = "Auto · " + s.count.toLocaleString("en-US") + " pixels";
      pointList();
      update();
      say("Estimated from the current frame. Check a neutral surface in the result.");
    } catch (e) {
      say(e.message, true);
    }
  }
  function sample(u, v) {
    if (!bitmap || $("pick").getAttribute("aria-pressed") !== "true") return;
    if ($("multi").checked && points.length >= 5)
      return say("Remove one sample before adding another.", true);
    const x = Math.min(bitmap.width - 1, Math.max(0, Math.floor(u * bitmap.width))),
      y = Math.min(bitmap.height - 1, Math.max(0, Math.floor(v * bitmap.height)));
    const d = Math.floor(num("area") / 2),
      left = Math.max(0, x - d),
      top = Math.max(0, y - d),
      c = canvas();
    c.width = Math.min(bitmap.width, x + d + 1) - left;
    c.height = Math.min(bitmap.height, y + d + 1) - top;
    try {
      const z = ctx(c);
      z.drawImage(bitmap, left, top, c.width, c.height, 0, 0, c.width, c.height);
      const p = estimate(z.getImageData(0, 0, c.width, c.height).data);
      if (!$("multi").checked) points = [];
      points.push({ ...p, x: (x + 0.5) / bitmap.width, y: (y + 0.5) / bitmap.height, file: photos[index] });
      resetTrim();
      applyPoints();
      say(
        "Sampled original RGB " +
          p.rgb.join(" / ") +
          " · " +
          p.count +
          " usable pixels. Click a sample to remove it.",
      );
    } catch (e) {
      say(e.message, true);
    }
  }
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
    pointList();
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
      mode = "split";
      $("position").value = 50;
      points = [];
      $("pick").setAttribute("aria-pressed", true);
      $("grid").classList.remove("inspect");
      selectBitmap(pic, 0);
      pic = null;
      reset();
      if (isExample) {
        auto();
        say("Example · Simulated warm cast on the left, auto correction on the right. Drag to compare.");
      } else
        say(
          "Opened " +
            batch.length +
            ". " +
            (issues.size
              ? "Skipped " + (files.length - batch.length) + " (" + [...issues].join(", ") + "). "
              : "") +
            "Use Auto balance or pick a neutral surface. Edits apply to every photo.",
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
      // Deliberately warm the demo only, so the comparison has a visible cast to correct.
      const pic = await createImageBitmap(await response.blob());
      let c;
      try {
        c = scaleImage(pic, 1280);
      } finally {
        pic.close();
      }
      const x = ctx(c),
        data = x.getImageData(0, 0, c.width, c.height);
      process(data.data, prepare({ ...defaults(), gains: [1.4, 0.97, 0.57] }));
      x.putImageData(data, 0, 0);
      const blob = await new Promise((resolve) => c.toBlob(resolve, "image/png"));
      if (!blob) throw Error();
      if (id === ticket) await open([new File([blob], "Grand Central.png", { type: "image/png" })], true);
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
          ". The same correction is active throughout the batch.",
      );
    } catch (e) {
      $("list").value = index;
      say("Could not reopen that photo. Check the source file.", true);
    } finally {
      lock(false);
    }
  }
  async function encode(pic, prepared, progress) {
    const c = scaleImage(pic, num("edge")),
      x = ctx(c),
      format = $("format").value;
    try {
      let last = performance.now();
      for (let y = 0; y < c.height; y += 128) {
        if (canceled) throw Error("Canceled");
        const part = x.getImageData(0, y, c.width, Math.min(128, c.height - y));
        process(part.data, prepared);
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
          blob = await encode(pic, prepared, progress);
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
        name = "white-balance.zip";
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
    reset();
    text("summary", "No photo");
    say("Choose up to 20 photos.");
  };
  $("pick").onclick = () => {
    const enabled = $("pick").getAttribute("aria-pressed") !== "true";
    $("pick").setAttribute("aria-pressed", enabled);
    $("grid").classList.toggle("inspect", !enabled);
    $("cross").hidden = true;
    say(enabled ? "Pick a neutral gray or white surface." : "Picker off. Enable Pick neutral to sample.");
  };
  $("auto").onclick = auto;
  $("neutral").onclick = () => {
    resetTrim();
    points = [];
    applyPoints();
    say("Balance cleared. Exposure, saturation and highlight roll-off retained.");
  };
  $("reset").onclick = () => {
    reset();
    say("All edits reset.");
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
      if (mode === "before") mode = "after";
      text(id + "val", num(id) + (["saturation", "strength", "protect"].includes(id) ? "%" : ""));
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    $(id).ondblclick = () => {
      $(id).value = defaults()[id];
      update();
    };
  }
  for (const btn of root.querySelectorAll("[data-look]"))
    btn.onclick = () => {
      const [w, t, s] = btn.dataset.look.split(",");
      $("warmth").value = w;
      $("tint").value = t;
      $("saturation").value = s;
      if (mode === "before") mode = "after";
      update();
    };
  const grid = $("grid");
  function coords(e) {
    const r = grid.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width];
  }
  function near(e) {
    const [x, , w] = coords(e);
    return mode === "split" && Math.abs(x - num("position") / 100) * w < 10;
  }
  grid.onpointerdown = (e) => {
    if (e.button || !bitmap || !e.isPrimary) return;
    if (near(e)) {
      drag = { x: e.clientX, y: e.clientY, moved: false };
      grid.setPointerCapture(e.pointerId);
    } else {
      const [x, y] = coords(e);
      sample(x, y);
    }
  };
  grid.onpointermove = (e) => {
    if (!e.isPrimary) return;
    grid.style.cursor = drag || near(e) ? "ew-resize" : "";
    if (drag && Math.abs(e.clientX - drag.x) > 3) drag.moved = true;
    if (drag?.moved) {
      $("position").value = Math.round(coords(e)[0] * 100);
      view();
    }
  };
  grid.onpointerup = (e) => {
    if (drag && !drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) {
      const [x, y] = coords(e);
      sample(x, y);
    }
    drag = null;
  };
  grid.onpointercancel = grid.onlostpointercapture = () => {
    drag = null;
  };
  grid.onblur = () => {
    $("cross").hidden = true;
  };
  grid.onkeydown = (e) => {
    if (!bitmap || e.ctrlKey || e.metaKey || e.altKey) return;
    const step = e.shiftKey ? 10 : 1;
    if (!cursor) cursor = [Math.floor(bitmap.width / 2), Math.floor(bitmap.height / 2)];
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", " "].includes(e.key)) return;
    e.preventDefault();
    cursor[0] = Math.min(
      bitmap.width - 1,
      Math.max(0, cursor[0] + step * ((e.key === "ArrowRight") - (e.key === "ArrowLeft"))),
    );
    cursor[1] = Math.min(
      bitmap.height - 1,
      Math.max(0, cursor[1] + step * ((e.key === "ArrowDown") - (e.key === "ArrowUp"))),
    );
    const u = (cursor[0] + 0.5) / bitmap.width,
      v = (cursor[1] + 0.5) / bitmap.height;
    $("cross").hidden = false;
    $("cross").style.left = u * 100 + "%";
    $("cross").style.top = v * 100 + "%";
    if (e.key === "Enter" || e.key === " ") sample(u, v);
  };
  update();
  examplePhoto();
})();
