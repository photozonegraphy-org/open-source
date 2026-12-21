"use strict";
(() => {
  const $ = (id) => document.getElementById("mx-" + id),
    root = document.getElementById("lm"),
    text = (id, s) => ($(id).textContent = s);
  const { frame, draw, encode, filename, clamp, valid, presets } = MultiSize;
  const demoURL = new URL("../focus-stacking/assets/butterfly.jpg", document.currentScript.src);
  const center = () => ({ x: 0.5, y: 0.5, zoom: 1 });
  const initial = () => [2, 1, 3, 0].map((i) => ({ ...presets[i] }));
  let files = [],
    sizes = initial(),
    index = 0,
    version = 0,
    source = null,
    outputs = [],
    busy = false,
    canceled = false,
    result = false,
    revision = 0,
    timer,
    link = "",
    preview = null,
    processing = false,
    pending = false,
    drag = null;
  const active = () => sizes[version],
    current = () => files[index],
    focus = (item, p) => item.own.get(p) || item.focus;
  const message = (s, error = false) => {
    text("message", s);
    $("message").parentElement.classList.toggle("mx-error", error);
  };
  const bytes = (n) => (n >= 1048576 ? (n / 1048576).toFixed(2) + " MiB" : Math.ceil(n / 1024) + " KiB");
  const dimensions = (f) => f.w + " × " + f.h;
  const later = () => new Promise((r) => setTimeout(r, 0));
  const nameFor = (i, v, f) => filename(files[i].file.name, sizes[v], f, i, v, $("job").value);
  function mode(show) {
    result = show;
    $("source").setAttribute("aria-pressed", !show);
    $("result").setAttribute("aria-pressed", show);
    $("canvas").hidden = !source || show;
    $("output").hidden = !source || !show || !preview;
    $("grid").disabled = show || !source;
  }
  function expire() {
    clearTimeout(timer);
    revision++;
    pending = false;
    preview = null;
    if (link) URL.revokeObjectURL(link);
    link = "";
    $("output").hidden = true;
    $("output").removeAttribute("src");
  }
  async function refresh() {
    if (processing) {
      pending = true;
      return;
    }
    const rev = revision;
    processing = true;
    try {
      const p = active(),
        f = outputs[version];
      const blob = await encode(source, p, f);
      if (rev !== revision) return;
      preview = blob;
      link = URL.createObjectURL(blob);
      $("output").src = link;
      $("output").hidden = !result;
      text("bytes", p.format.toUpperCase() + " · " + bytes(blob.size));
    } catch (e) {
      if (rev === revision) {
        text("bytes", "Encoding failed");
        message(e.message, true);
        mode(false);
      }
    } finally {
      processing = false;
      if (pending) {
        pending = false;
        refresh();
      }
    }
  }
  let scaled = null,
    original = null;
  function updateScaled() {
    if (original === source) return;
    original = source;
    scaled = null;
    if (!source) return;
    scaled = document.createElement("canvas");
    const k = Math.min(1, 1800 / Math.max(source.width, source.height));
    scaled.width = Math.max(1, Math.round(source.width * k));
    scaled.height = Math.max(1, Math.round(source.height * k));
    const ctx = scaled.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, scaled.width, scaled.height);
  }
  function paint() {
    const c = $("canvas"),
      p = active(),
      f = outputs[version];
    const s = Math.min(1, 1800 / Math.max(source.width, source.height));
    c.width = Math.max(1, Math.round(source.width * s));
    c.height = Math.max(1, Math.round(source.height * s));
    const ctx = c.getContext("2d");
    ctx.drawImage(scaled, 0, 0);
    if (p.mode !== "crop" || !f) return;
    const x = f.x * s,
      y = f.y * s,
      w = f.sw * s,
      h = f.sh * s,
      weight = Math.max(1, Math.max(c.width, c.height) / 800);
    ctx.fillStyle = "rgba(3,12,22,.66)";
    ctx.beginPath();
    ctx.rect(0, 0, c.width, c.height);
    ctx.rect(x, y, w, h);
    ctx.fill("evenodd");
    ctx.strokeStyle = "white";
    ctx.lineWidth = weight;
    ctx.strokeRect(x, y, w, h);
    if ($("grid").checked) {
      ctx.strokeStyle = "rgba(255,255,255,.55)";
      ctx.beginPath();
      for (const n of [1 / 3, 2 / 3]) {
        ctx.moveTo(x + n * w, y);
        ctx.lineTo(x + n * w, y + h);
        ctx.moveTo(x, y + n * h);
        ctx.lineTo(x + w, y + n * h);
      }
      ctx.stroke();
    }
    const a = focus(current(), p);
    ctx.beginPath();
    ctx.arc(a.x * c.width, a.y * c.height, 8 * weight, 0, Math.PI * 2);
    ctx.strokeStyle = "#102533";
    ctx.lineWidth = 4 * weight;
    ctx.stroke();
    ctx.lineWidth = 2 * weight;
    ctx.strokeStyle = "white";
    ctx.stroke();
    ctx.fillStyle = "#00d09c";
    ctx.beginPath();
    ctx.arc(a.x * c.width, a.y * c.height, 3.5 * weight, 0, Math.PI * 2);
    ctx.fill();
  }
  function render() {
    updateScaled();
    expire();
    const p = active(),
      item = current(),
      ok = sizes.every(valid);
    $("empty").hidden = !!source;
    $("focus").hidden = !item || p.mode !== "crop";
    $("center").disabled = !item || p.mode !== "crop";
    $("canvas").classList.toggle("mx-crop", p.mode === "crop");
    $("remove").disabled = $("clear").disabled = $("source").disabled = !item;
    $("save").disabled = $("result").disabled = !item || !valid(p);
    $("zip").disabled = !item || !ok;
    $("delete").disabled = sizes.length === 1;
    $("add").disabled = sizes.length === 8;
    $("transparent").hidden = p.format === "jpeg";
    $("background").disabled = p.format !== "jpeg" && p.alpha;
    $("lossy").hidden = p.format === "png";
    text("q", p.quality + "%");
    $("enlarge").hidden = p.mode === "crop";
    text(
      "summary",
      files.length +
        (files.length === 1 ? " photo · " : " photos · ") +
        sizes.length +
        (sizes.length === 1 ? " size" : " sizes"),
    );
    const count =
      $("scope").value === "size"
        ? files.length
        : $("scope").value === "one"
          ? item
            ? sizes.length
            : 0
          : files.length * sizes.length;
    text("zip", count ? "Download ZIP (" + count + ")" : "Download ZIP");
    text(
      "current",
      item
        ? index +
            1 +
            " / " +
            files.length +
            " · " +
            item.file.name +
            " · " +
            source.width +
            " × " +
            source.height
        : "",
    );
    $("strip").hidden = !item;
    const list = $("list");
    if (list.children.length !== sizes.length)
      list.replaceChildren(
        ...sizes.map((_, v) => {
          const b = document.createElement("button");
          b.innerHTML = "<canvas></canvas><b></b><small></small>";
          b.onclick = () => {
            version = v;
            fields();
            render();
          };
          return b;
        }),
      );
    outputs = sizes.map((preset, v) => {
      const button = list.children[v];
      button.setAttribute("aria-pressed", v === version);
      const [c, label, desc] = button.children;
      label.textContent = preset.name || "Untitled";
      let f = null;
      if (valid(preset) && item) f = frame(source.width, source.height, preset, focus(item, preset));
      c.hidden = !f;
      if (f)
        draw(
          c,
          scaled,
          preset,
          {
            ...f,
            x: (f.x * scaled.width) / source.width,
            y: (f.y * scaled.height) / source.height,
            sw: (f.sw * scaled.width) / source.width,
            sh: (f.sh * scaled.height) / source.height,
          },
          220,
        );
      desc.textContent = valid(preset) ? dimensions(f || preset) + (f?.enlarged ? " ↑" : "") : "Check size";
      button.title =
        desc.textContent + (f?.enlarged ? " · Enlarged" : "") + " · " + preset.format.toUpperCase();
      return f;
    });
    const f = outputs[version];
    if (!ok) message("Check sizes. Use whole pixels from 1 to 8,192, up to 16 MP per version.", true);
    else
      message(
        item
          ? (item.demo ? "Example photo · Add photos to replace it. " : "") +
              (outputs.some((o) => o.enlarged)
                ? "↑ Enlarged versions may look softer."
                : "Select a size to check its framing.")
          : "Drop, paste or add up to 20 photos.",
      );
    text(
      "info",
      f
        ? dimensions(f) +
            " px · " +
            (f.enlarged ? "Enlarged" : p.mode === "crop" ? "Fill" : p.mode === "fit" ? "Fit" : "Pad")
        : "",
    );
    text("bytes", f ? "Encoding…" : "");
    mode(!!f && result);
    if (!item) return;
    const a = focus(item, p);
    $("own").checked = item.own.has(p);
    $("zoom").value = Math.round(a.zoom * 100);
    text("scale", $("zoom").value + "%");
    paint();
    if (f) timer = setTimeout(refresh, 180);
  }
  function fields() {
    for (const [k, v] of Object.entries(active())) {
      const el = $(k);
      if (typeof v === "boolean") el.checked = v;
      else el.value = v;
    }
  }
  function strip() {
    $("strip").replaceChildren(
      ...files.map((file, i) => {
        const b = document.createElement("button"),
          img = document.createElement("img");
        b.setAttribute("aria-pressed", i === index);
        b.title = file.file.name;
        img.alt = file.file.name;
        img.src = file.thumb;
        b.append(img);
        b.onclick = () => run(() => choose(i));
        return b;
      }),
    );
    const selected = $("strip").children[index];
    if (selected) $("strip").scrollLeft = selected.offsetLeft;
  }
  async function bitmap(file) {
    const b = await createImageBitmap(file, { imageOrientation: "from-image" });
    if (b.width * b.height > 64e6) {
      b.close();
      throw Error("over 64 MP");
    }
    return b;
  }
  async function choose(i) {
    const img = await bitmap(files[i].file);
    if (canceled) {
      img.close();
      return;
    }
    index = i;
    source?.close();
    source = img;
    strip();
    render();
  }
  function clear() {
    files = [];
    index = 0;
    source?.close();
    source = null;
    $("skips").hidden = true;
    strip();
    render();
  }
  async function run(task) {
    if (busy) return;
    busy = true;
    canceled = false;
    const lock = (v) => {
      root.querySelector(".lm-bar").inert = v;
      root.querySelector(".mx-layout").inert = v;
      $("stop").hidden = !v;
    };
    lock(true);
    try {
      await task();
    } catch (e) {
      message(e.message || "Could not process this file.", true);
    } finally {
      busy = false;
      lock(false);
      if (canceled) message("Canceled.");
    }
  }
  $("stop").onclick = () => {
    canceled = true;
    message("Canceling…");
  };
  async function add(input, demo = false) {
    const next = current()?.demo || demo ? [] : files.slice(),
      skips = [];
    const start = next.length;
    for (const [i, file] of input.entries()) {
      if (next.length === 20) {
        skips.push(input.length - i + " over the 20-photo limit");
        break;
      }
      if (canceled) return;
      message("Reading photo " + (i + 1) + " of " + input.length);
      let img;
      try {
        if (!file.size || file.size > 50 * 1048576) throw Error("empty or over 50 MiB");
        if (
          !/^image\/(jpeg|png|webp|avif)$/i.test(file.type) &&
          !(/\.(jpe?g|png|webp|avif)$/i.test(file.name) && !file.type)
        )
          throw Error("unsupported type");
        img = await bitmap(file);
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 88;
        const k = Math.max(128 / img.width, 88 / img.height);
        c.getContext("2d").drawImage(
          img,
          (128 - img.width * k) / 2,
          (88 - img.height * k) / 2,
          img.width * k,
          img.height * k,
        );
        next.push({ file, demo, thumb: c.toDataURL("image/jpeg", 0.84), focus: center(), own: new Map() });
      } catch (e) {
        skips.push(file.name + " · " + (e.name === "InvalidStateError" ? "cannot decode" : e.message));
      } finally {
        img?.close();
      }
    }
    if (canceled) return;
    if (next.length > start) {
      const img = await bitmap(next[start].file);
      if (canceled) {
        img.close();
        return;
      }
      files = next;
      source?.close();
      source = img;
      index = start;
      result = false;
      strip();
      render();
    }
    $("skips").hidden = !skips.length;
    $("skips").querySelector("summary").textContent = "Skipped files";
    $("skips").querySelector("p").textContent = skips.slice(0, 25).join(" / ");
    if (skips.length) message("Some files could not be added. See Skipped files below the thumbnails.", true);
  }

  $("open").onclick = $("empty").onclick = () => $("files").click();
  $("files").onchange = (e) => {
    const list = [...e.target.files];
    e.target.value = "";
    if (list.length) run(() => add(list));
  };
  $("demo").onclick = () =>
    run(async () => {
      if (
        files.length &&
        !current().demo &&
        !confirm("Replace the current photos and their focal points with the example?")
      )
        return;
      const r = await fetch(demoURL);
      if (!r.ok) throw Error("Could not load example. Choose a photo instead.");
      await add([new File([await r.blob()], "Butterfly.jpg", { type: "image/jpeg" })], true);
    });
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
    const list = [...e.dataTransfer.files];
    if (list.length) run(() => add(list));
  };
  document.addEventListener("paste", (e) => {
    if (e.target.closest("input,textarea,[contenteditable]")) return;
    const list = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (list.length) {
      e.preventDefault();
      run(() => add(list));
    }
  });
  $("clear").onclick = clear;
  $("remove").onclick = () =>
    run(async () => {
      if (files.length === 1) return clear();
      const other = index === files.length - 1 ? index - 1 : index + 1;
      const img = await bitmap(files[other].file);
      if (canceled) {
        img.close();
        return;
      }
      files.splice(index, 1);
      index = Math.min(files.length - 1, index);
      source.close();
      source = img;
      strip();
      render();
    });
  $("source").onclick = () => mode(false);
  $("result").onclick = () => mode(true);
  $("grid").oninput = paint;
  $("expand").onclick = () => {
    const open = root.classList.toggle("lm-big");
    text("expand", open ? "Collapse" : "Expand");
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("lm-big")) $("expand").click();
  });
  const c = $("canvas");
  function move(e) {
    if (e.pointerId !== drag || !source || busy) return;
    const rect = c.getBoundingClientRect(),
      a = focus(current(), active());
    a.x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    a.y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    render();
  }
  c.onpointerdown = (e) => {
    if (active().mode !== "crop" || e.button !== 0) return;
    c.setPointerCapture(e.pointerId);
    drag = e.pointerId;
    move(e);
  };
  c.onpointermove = move;
  c.onlostpointercapture = () => {
    drag = null;
  };
  c.onkeydown = (e) => {
    if (!/^Arrow/.test(e.key) || active().mode !== "crop") return;
    e.preventDefault();
    const a = focus(current(), active()),
      d = e.shiftKey ? 0.05 : 0.005;
    a.x = clamp(a.x + (e.key === "ArrowRight" ? d : e.key === "ArrowLeft" ? -d : 0), 0, 1);
    a.y = clamp(a.y + (e.key === "ArrowDown" ? d : e.key === "ArrowUp" ? -d : 0), 0, 1);
    render();
  };
  $("zoom").oninput = (e) => {
    focus(current(), active()).zoom = e.target.value / 100;
    render();
  };
  $("center").onclick = () => {
    Object.assign(focus(current(), active()), center());
    render();
  };
  $("own").oninput = (e) => {
    if (e.target.checked) current().own.set(active(), { ...current().focus });
    else current().own.delete(active());
    render();
  };
  $("scope").oninput = render;
  presets.forEach((p, i) => $("preset").add(new Option(p.name + " · " + dimensions(p), i)));
  $("preset").value = 4;
  $("fields").oninput = (e) => {
    const el = e.target,
      key = el.id.slice(3);
    if (!(key in active())) return;
    active()[key] =
      el.type === "checkbox"
        ? el.checked
        : ["range", "number"].includes(el.type)
          ? el.valueAsNumber
          : el.value;
    render();
  };
  $("add").onclick = () => {
    if (sizes.length >= 8) return;
    sizes.push({ ...presets[+$("preset").value] });
    version = sizes.length - 1;
    fields();
    render();
  };
  $("delete").onclick = () => {
    if (sizes.length <= 1) return;
    for (const file of files) file.own.delete(active());
    sizes.splice(version, 1);
    version = Math.min(version, sizes.length - 1);
    fields();
    render();
  };
  $("copy").onclick = () => {
    for (const p of sizes) {
      p.quality = active().quality;
      p.format = active().format;
    }
    render();
  };
  $("swap").onclick = () => {
    const p = active();
    [p.w, p.h] = [p.h, p.w];
    fields();
    render();
  };
  function replaceSizes(set) {
    if (files.some((f) => f.own.size) && !confirm("Replace sizes and clear individual size adjustments?"))
      return;
    files.forEach((f) => f.own.clear());
    sizes = set;
    version = 0;
    fields();
    render();
  }
  $("reset").onclick = () => replaceSizes(initial());
  const key = "pz.multisize.sizes.1";
  $("store").onclick = () => {
    if (!sizes.every(valid)) return text("stored", "Check sizes before saving.");
    try {
      localStorage.setItem(key, JSON.stringify(sizes));
      text("stored", "Saved in this browser.");
    } catch {
      text("stored", "Browser storage unavailable.");
    }
  };
  $("load").onclick = () => {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (!Array.isArray(data) || !data.length || data.length > 8 || !data.every(valid)) throw Error();
      const safe = data.map((row) => Object.fromEntries(Object.keys(presets[0]).map((k) => [k, row[k]])));
      text("stored", "");
      replaceSizes(safe);
    } catch {
      text("stored", "No usable size set saved.");
    }
  };
  $("forget").onclick = () => {
    try {
      localStorage.removeItem(key);
      text("stored", "Size set removed.");
    } catch {
      text("stored", "Storage unavailable.");
    }
  };
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("save").onclick = () =>
    run(async () => {
      const blob = preview || (await encode(source, active(), outputs[version]));
      if (!canceled) download(blob, nameFor(index, version, outputs[version]).split("/")[1]);
    });
  $("zip").onclick = () =>
    run(async () => {
      const scope = $("scope").value;
      const chunks = [];
      let error,
        done = false,
        bytesUsed = 0,
        count = 0;
      const zip = new fflate.Zip((err, chunk, last) => {
        if (err) error = err;
        else chunks.push(new Blob([chunk]));
        if (last) done = true;
      });
      try {
        for (const [i, file] of files.entries()) {
          if (scope === "one" && i !== index) continue;
          if (canceled) return;
          const image = i === index ? source : await bitmap(file.file);
          try {
            for (const [v, p] of sizes.entries()) {
              if (scope === "size" && v !== version) continue;
              if (canceled) return;
              const f = frame(image.width, image.height, p, focus(file, p));
              message("Exporting " + ++count + " · " + file.file.name + " · " + dimensions(f));
              const blob = i === index && v === version && preview ? preview : await encode(image, p, f);
              bytesUsed += blob.size;
              if (bytesUsed > 240 * 1048576)
                throw Error("ZIP exceeds 240 MiB. Choose fewer photos or a smaller export scope.");
              const entry = new fflate.ZipPassThrough(nameFor(i, v, f));
              zip.add(entry);
              entry.push(new Uint8Array(await blob.arrayBuffer()), true);
              if (error) throw error;
              await later();
            }
          } finally {
            if (image !== source) image.close();
          }
        }
        zip.end();
        if (error || !done) throw error || Error("Archive incomplete. Try fewer photos.");
        if (canceled) return;
        const zipFile = new Blob(chunks, { type: "application/zip" });
        download(zipFile, "photo-exports.zip");
        message(count + " versions exported · " + bytes(zipFile.size));
      } finally {
        if (!done) zip.terminate();
      }
    });
  fields();
  render();
})();
