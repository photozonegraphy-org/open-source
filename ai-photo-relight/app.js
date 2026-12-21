"use strict";
(() => {
  const R = Relight,
    $ = (id) => document.getElementById("rl-" + id),
    root = new URL("../", document.currentScript.src);
  const canvas = $("board"),
    g = canvas.getContext("2d");
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const pressed = (el, v) => el.setAttribute("aria-pressed", String(v));
  const light = () => settings.lights[active];
  const titles = ["Key", "Fill", "Accent"];
  let image,
    name,
    source,
    base,
    grid,
    surface,
    depth,
    mask,
    depthLabel = "",
    maskLabel = "",
    settings,
    active = 0,
    view = "edit",
    mode = "",
    drag;
  let history = [],
    future = [],
    last = "",
    when = 0,
    raf,
    job,
    ticket = 0,
    dirty = true,
    cached,
    fields,
    smooth = 3;
  const master = ["amount", "ambient", "relief", "subject", "background"];
  function say(s, bad = false) {
    $("status").textContent = s;
    $("status").classList.toggle("rl-bad", bad);
  }
  function snapshot() {
    return {
      settings: JSON.parse(JSON.stringify(settings)),
      depth,
      mask,
      depthLabel,
      maskLabel,
      smooth,
      active,
    };
  }
  function record(key) {
    if (!key || last !== key || Date.now() - when > 450) {
      history.push(snapshot());
      if (history.length > 24) history.shift();
    }
    future = [];
    last = key;
    when = Date.now();
  }
  function undo(a, b) {
    if (!a.length || job) return;
    b.push(snapshot());
    ({ settings, depth, mask, depthLabel, maskLabel, smooth, active } = a.pop());
    drag = null;
    mode = "";
    view = "edit";
    last = "";
    surface = null;
    sync();
  }
  function change(fn, key = "") {
    if (!image || job) return;
    record(key);
    fn();
    if (!mode && !["edit", "split"].includes(view)) view = "edit";
    sync();
  }
  function rebuild() {
    const [w, h] = grid;
    surface ??= R.surface(depth, w, h, smooth);
    fields = R.field(surface, mask, settings);
    const data = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height);
    R.apply(data.data, base.width, base.height, fields);
    cached.getContext("2d").putImageData(data, 0, 0);
    dirty = false;
  }
  function mapCanvas(which) {
    const [w, h] = grid,
      c = make(w, h),
      ctx = c.getContext("2d"),
      img = ctx.createImageData(w, h);
    const values = which === "depth" ? depth : mask;
    const normal =
      which === "normals"
        ? R.field((surface ??= R.surface(depth, w, h, smooth)), mask, settings, true).data
        : null;
    for (let i = 0; i < w * h; i++) {
      const v = values?.[i] || 0;
      const a = which === "mask" && settings.invert ? 1 - v : v;
      for (let ch = 0; ch < 3; ch++) img.data[4 * i + ch] = 255 * (normal ? normal[3 * i + ch] : a);
      img.data[4 * i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  function draw() {
    raf = 0;
    if (!image) return;
    const { width: w, height: h } = canvas;
    g.clearRect(0, 0, w, h);
    const scale = w / Math.max(1, canvas.getBoundingClientRect().width);
    if (view === "original") g.drawImage(source, 0, 0);
    else if (view === "mask" || view === "depth" || view === "normals") {
      const map = mapCanvas(view);
      if (mode) {
        g.drawImage(source, 0, 0);
        g.globalAlpha = 0.55;
      }
      g.drawImage(map, 0, 0, w, h);
      g.globalAlpha = 1;
      map.width = 0;
    } else {
      if (dirty) rebuild();
      g.drawImage(cached, 0, 0);
      if (view === "split") {
        const x = (w * +$("split").value) / 100;
        g.save();
        g.beginPath();
        g.rect(0, 0, x, h);
        g.clip();
        g.clearRect(0, 0, w, h);
        g.drawImage(source, 0, 0);
        g.restore();
        g.fillStyle = "white";
        g.fillRect(x - scale, 0, 2 * scale, h);
      }
      if ($("pins").checked && view === "edit") {
        settings.lights.forEach((l, i) => {
          if (!l.enabled && i !== active) return;
          g.save();
          g.translate(w * l.x, h * l.y);
          g.beginPath();
          g.arc(0, 0, (i === active ? 14 : 11) * scale, 0, 2 * Math.PI);
          g.fillStyle = "#0a192ae0";
          g.fill();
          g.strokeStyle = l.color;
          g.lineWidth = (i === active ? 3 : 2) * scale;
          g.stroke();
          if (i === active) {
            g.beginPath();
            g.arc(0, 0, 19 * scale, 0, 2 * Math.PI);
            g.strokeStyle = "#ffffffbd";
            g.lineWidth = 1.3 * scale;
            g.stroke();
          }
          g.font = "bold " + 12 * scale + "px system-ui";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillStyle = "white";
          g.fillText(i + 1, 0, 0);
          g.restore();
        });
      }
    }
    if (mode && drag) {
      g.strokeStyle = "#fff";
      g.lineWidth = scale;
      g.beginPath();
      g.arc(drag.x * w, drag.y * h, (+$("brush").value / 100) * Math.min(w, h), 0, Math.PI * 2);
      g.stroke();
    }
  }
  function queue(recalc = false) {
    dirty = dirty || recalc;
    if (!raf) raf = requestAnimationFrame(draw);
  }
  function choose(tab) {
    for (const k of ["lights", "ai", "tone", "export"]) {
      $(k + "Pane").hidden = tab !== k;
      pressed($(k + "Tab"), tab === k);
    }
    if (tab !== "tone" && mode) {
      mode = "";
      view = "edit";
      sync(false);
    }
  }
  function setView(next) {
    view = next;
    mode = "";
    drag = null;
    sync(false);
  }
  function sync(recalc = true) {
    if (!image) return;
    const l = light();
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("state").textContent = (depthLabel || "Flat lighting") + (maskLabel ? " · " + maskLabel : "");
    const [w, h] = R.dims(image.width, image.height, +$("res").value || Math.max(image.width, image.height));
    $("size").textContent = w + " × " + h + " px";
    $("compare").hidden = view !== "split";
    for (const b of $("views").children) {
      pressed(b, b.dataset.view === view);
      b.disabled = ["depth", "normals"].includes(b.dataset.view)
        ? !depth
        : b.dataset.view === "mask" && !mask;
    }
    $("pins").disabled = view !== "edit";
    canvas.style.cursor = mode
      ? "crosshair"
      : view === "edit"
        ? "move"
        : view === "split"
          ? "ew-resize"
          : "default";
    Array.from($("lights").children).forEach((b, i) => {
      const a = settings.lights[i];
      pressed(b, i === active);
      b.firstChild.style.background = a.color;
      b.lastChild.textContent = a.enabled ? a.power + "%" : "Off";
    });
    $("enabled").checked = l.enabled;
    $("type").value = l.type;
    $("color").value = l.color;
    $("target").value = l.target;
    for (const o of $("target").options) o.disabled = !mask && o.value !== "all";
    for (const k of ["power", "radius", "height", ...master, "smooth"]) {
      const v = k === "smooth" ? smooth : (l[k] ?? settings[k]);
      $(k).value = v;
      $(k + "Val").textContent = ["ambient", "subject", "background"].includes(k)
        ? (v / 100).toFixed(2) + " EV"
        : v + (k === "smooth" ? " px" : "%");
    }
    $("invert").checked = settings.invert;
    for (const k of ["invert", "subject", "background", "clearMask", "saveMask", "erase"])
      $(k).disabled = !mask;
    for (const k of ["relief", "smooth", "saveDepth"]) $(k).disabled = !depth;
    $("finish").disabled = !mode;
    for (const k of ["paint", "erase"]) pressed($(k), mode === k);
    $("maskHelp").textContent = mode
      ? "Brush the image to refine the white area. Select Finish to see the lighting."
      : mask
        ? "White targets the subject. Black targets the background."
        : "Isolate a subject under AI models or paint a mask by hand.";
    $("analyze").textContent = depth ? "Depth & subject models" : "Estimate depth with AI";
    $("modelNote").textContent =
      (!depth && l.type === "rim" ? "Rim light needs a depth map. " : "") +
      (depth
        ? "Depth ready. Use AI models to isolate a subject or change models."
        : ($("model").value === "fast" ? "27.3" : "99.1") +
          " MB + 12 MB runtime on first use. Runs locally.");
    $("save").textContent = "Download " + $("format").value.toUpperCase();
    $("qualityLabel").hidden = $("format").value === "png";
    queue(recalc);
  }
  for (const k of ["lights", "ai", "tone", "export"]) $(k + "Tab").onclick = () => choose(k);
  for (const b of $("views").children) b.onclick = () => setView(b.dataset.view);
  $("split").oninput = $("pins").onchange = () => queue();
  $("undo").onclick = () => undo(history, future);
  $("redo").onclick = () => undo(future, history);
  function button(label, parent, onClick) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = onClick;
    $(parent).append(b);
    return b;
  }
  function selectLight(i) {
    active = i;
    last = "";
    setView("edit");
  }
  titles.forEach((title, i) => {
    const b = button(i + 1 + " · " + title, "lights", () => selectLight(i));
    b.prepend(document.createElement("span"));
    b.append(document.createElement("small"));
  });
  for (const [label, c] of Object.entries({
    Daylight: "#ffffff",
    Warm: "#ffbc79",
    Blue: "#559fff",
    Rose: "#ff4b83",
    Aqua: "#47e1d7",
  })) {
    const b = button("", "gels", () =>
      change(() => {
        light().color = c;
        light().enabled = true;
      }),
    );
    b.title = label;
    b.setAttribute("aria-label", label);
    b.style.background = c;
  }
  function look(key) {
    mode = "";
    view = "edit";
    active = 0;
    change(() => (settings = R.preset(key)));
    say(
      key === "Neutral"
        ? "All lights off. Enable a light and increase its power."
        : key + " · Drag a light to reposition it.",
    );
  }
  for (const k of Object.keys(R.looks)) button(k, "presets", () => look(k));
  $("reset").onclick = () => look("Neutral");
  for (const k of ["power", "radius", "height", "enabled", "color", "type", "target"])
    $(k).oninput = (e) =>
      change(() => {
        const l = light();
        l[k] =
          k === "enabled"
            ? e.target.checked
            : ["power", "radius", "height"].includes(k)
              ? +e.target.value
              : e.target.value;
        if (k !== "enabled") l.enabled = true;
        if (k === "enabled" && l.enabled && !l.power) l.power = 100;
        if (k === "type" && l.type === "rim" && !depth)
          say("Estimate depth or import a depth map to activate rim lighting.");
      }, k + active);
  for (const k of [...master, "smooth", "invert"])
    $(k).oninput = (e) =>
      change(() => {
        if (k === "smooth") {
          smooth = +e.target.value;
          surface = null;
        } else settings[k] = k === "invert" ? e.target.checked : +e.target.value;
      }, k);
  for (const k of ["res", "format", "model"]) $(k).onchange = () => sync(false);
  $("quality").oninput = () => ($("qualityVal").textContent = $("quality").value + "%");
  $("brush").oninput = () => ($("brushVal").textContent = $("brush").value + "%");
  $("clearMask").onclick = () => {
    mode = "";
    view = "edit";
    change(() => {
      mask = null;
      maskLabel = "";
      settings.subject = settings.background = 0;
      settings.invert = false;
      settings.lights.forEach((l) => (l.target = "all"));
    });
  };
  $("finish").onclick = () => setView("edit");
  for (const k of ["paint", "erase"])
    $(k).onclick = () => {
      mode = k;
      view = "mask";
      sync(false);
    };
  function brush(x, y) {
    const [w, h] = grid,
      r = Math.max(1, (+$("brush").value / 100) * Math.min(w, h));
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot((x - drag.x) * w, (y - drag.y) * h) / Math.max(1, r * 0.35)),
    );
    const v = (mode === "paint") !== settings.invert ? 1 : 0;
    for (let j = 1; j <= steps; j++) {
      const cx = (drag.x + ((x - drag.x) * j) / steps) * w,
        cy = (drag.y + ((y - drag.y) * j) / steps) * h;
      for (let yy = Math.max(0, Math.floor(cy - r)); yy < Math.min(h, cy + r); yy++)
        for (let xx = Math.max(0, Math.floor(cx - r)); xx < Math.min(w, cx + r); xx++) {
          const a = R.clamp((1 - Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy) / r) * 3),
            i = yy * w + xx;
          mask[i] += (v - mask[i]) * a;
        }
    }
  }
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return { x: R.clamp((e.clientX - r.left) / r.width), y: R.clamp((e.clientY - r.top) / r.height), r };
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const { x, y } = point(e);
    if (view === "split") {
      $("split").value = x * 100;
      queue();
      return;
    }
    if (mode) brush(x, y);
    else Object.assign(light(), { x, y });
    drag.x = x;
    drag.y = y;
    queue(true);
  }
  canvas.onpointerdown = (e) => {
    if (job || !image || drag || e.button !== 0 || (!mode && !["edit", "split"].includes(view))) return;
    const { x, y, r } = point(e);
    if (view === "edit" && $("pins").checked) {
      let distance = 24;
      settings.lights.forEach((l, i) => {
        const d = Math.hypot((l.x - x) * r.width, (l.y - y) * r.height);
        if ((l.enabled || i === active) && d < distance) {
          active = i;
          distance = d;
        }
      });
    }
    if (view !== "split") record();
    if (mode) {
      if (!mask) light().target = "subject";
      mask = mask ? mask.slice() : new Float32Array(grid[0] * grid[1]);
      maskLabel = "Painted mask";
    }
    drag = { x, y, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    move(e);
    sync(false);
  };
  canvas.onpointermove = move;
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      () => {
        if (drag) {
          drag = null;
          sync(false);
        }
      };
  canvas.onkeydown = (e) => {
    if (mode || view !== "edit" || !image) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.05 : 0.005;
    change(() => {
      light().x = R.clamp(light().x + step * d[0]);
      light().y = R.clamp(light().y + step * d[1]);
    }, "arrow" + active);
  };
  window.addEventListener("resize", () => queue());
  function check() {
    if (job?.stop) throw Error("Cancelled.");
  }
  $("cancel").onclick = () => {
    job.stop = true;
    job.worker?.terminate();
    job.reject?.(Error("Cancelled."));
    $("task").textContent = "Cancelling…";
  };
  $("job").oncancel = (e) => {
    e.preventDefault();
    $("cancel").click();
  };
  async function run(action) {
    if (job) return;
    job = {};
    drag = null;
    ticket++;
    $("progress").removeAttribute("value");
    $("job").showModal();
    try {
      await action();
    } catch (e) {
      say(e.message || "Could not complete the operation.", true);
    } finally {
      job.worker?.terminate();
      $("job").close();
      job = null;
    }
  }
  function scaled(img, w, h) {
    const c = make(w, h),
      ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, w, h);
    return c;
  }
  async function decode(file) {
    if (file.size > 40 * 1048576) throw Error("Choose an image up to 40 MiB.");
    const sig = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    if (!/^(?:\xff\xd8\xff|\x89PNG\r\n\x1a\n|RIFF....WEBP)/s.test(sig))
      throw Error("Choose a JPEG, PNG or WebP image.");
    const img = await PZPhotoInput.decode(file);
    if (
      !img.width ||
      !img.height ||
      img.width * img.height > 24000000 ||
      Math.max(img.width, img.height) > 10000 ||
      Math.max(img.width, img.height) > 20 * Math.min(img.width, img.height)
    ) {
      img.close();
      throw Error("Use a photo up to 24 MP, 10,000 pixels per side and a 20:1 aspect ratio.");
    }
    return img;
  }
  function mapData(img, size) {
    const [w, h] = size,
      c = scaled(img, w, h);
    const rgba = c.getContext("2d").getImageData(0, 0, w, h).data;
    const d = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = rgba[i * 4] / 255;
    c.width = 0;
    return d;
  }
  function enable() {
    $("controls").inert = $("presets").inert = $("head").inert = !image;
    canvas.hidden = !image;
    $("empty").hidden = !!image;
    for (const k of ["reset", "save", "cloud"]) $(k).disabled = !image;
    if (!image) $("undo").disabled = $("redo").disabled = true;
  }
  async function openPhoto(file) {
    if (job) return;
    const id = ++ticket;
    $("work").inert = true;
    for (const k of ["save", "cloud", "reset", "undo", "redo"]) $(k).disabled = true;
    say("Opening photo…");
    let next, example;
    try {
      const demo = !file;
      if (demo) {
        const res = await fetch(new URL("depth-motion-studio/assets/lake.jpg", root));
        if (!res.ok) throw Error("Example unavailable. Choose your own photo.");
        file = new File([await res.blob()], "Moraine Lake.jpg", { type: "image/jpeg" });
      }
      next = await decode(file);
      if (demo) {
        const res = await fetch(new URL("depth-map-generator/assets/lake-depth.png", root));
        if (res.ok) example = await decode(await res.blob());
      }
      if (id !== ticket) return;
      const [w, h] = R.dims(next.width, next.height, 1280);
      const preview = scaled(next, w, h),
        raw = preview.getContext("2d").getImageData(0, 0, w, h);
      const newGrid = R.dims(next.width, next.height, 544),
        d = example ? mapData(example, newGrid) : null;
      image?.close();
      image = next;
      next = null;
      grid = newGrid;
      depth = d;
      mask = null;
      surface = null;
      depthLabel = d ? "Example · AI depth" : "";
      maskLabel = "";
      settings = R.preset(demo ? "Golden hour" : "Portrait");
      active = 0;
      mode = "";
      smooth = 3;
      drag = null;
      view = "edit";
      source = preview;
      base = raw;
      cached = make(w, h);
      canvas.width = w;
      canvas.height = h;
      history = [];
      future = [];
      last = "";
      name = demo ? "Moraine Lake" : file.name.replace(/\.[^.]*$/, "") || "photo";
      $("name").textContent = name + " · " + image.width + " × " + image.height;
      choose("lights");
      enable();
      sync();
      say(
        demo
          ? "Example uses a prepared AI depth map. Drop a photo or paste an image to begin."
          : "Preview uses flat lighting. Estimate depth to follow surfaces or select AI models to isolate a subject.",
      );
    } catch (e) {
      if (id === ticket) say(e.message, true);
    } finally {
      example?.close();
      next?.close();
      if (id === ticket) {
        $("work").inert = false;
        enable();
        if (image) sync(false);
      }
    }
  }
  $("example").onclick = () => openPhoto();
  $("open").onclick = $("empty").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) openPhoto(f);
  };
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files.length && !e.target.matches?.("input,textarea,[contenteditable]")) {
      e.preventDefault();
      openPhoto(e.clipboardData.files[0]);
    }
  });
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      $("stage").classList.add("rl-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("rl-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("rl-drag");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      if (e.dataTransfer.files.length !== 1) return say("Drop one photo at a time.", true);
      openPhoto(e.dataTransfer.files[0]);
    }
  });
  $("import").onclick = () => $("mapFile").click();
  $("mapFile").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    run(async () => {
      $("task").textContent = "Reading map…";
      const map = await decode(f);
      try {
        check();
        if (Math.abs((map.width * image.height) / (image.width * map.height) - 1) > 0.015)
          throw Error("Choose a map with the same proportions as the photo.");
        const d = mapData(map, grid);
        record();
        depth = d;
        surface = null;
        depthLabel = "Imported depth";
        setView("edit");
        sync();
        say("Imported depth. White is near.");
      } finally {
        map.close();
      }
    });
  };
  function infer(model) {
    run(async () => {
      $("task").textContent = "Starting local model…";
      const [w, h] = R.input(image.width, image.height, model, +$("detail").value);
      const c = scaled(image, w, h),
        pixels = c.getContext("2d").getImageData(0, 0, w, h).data;
      c.width = 0;
      if (typeof depthInference !== "function")
        throw Error("Model support could not load. Try again or import a map.");
      const url = URL.createObjectURL(
        new Blob(["(" + depthInference.toString() + ")()"], { type: "text/javascript" }),
      );
      let worker;
      try {
        worker = job.worker = new Worker(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const result = await new Promise((resolve, reject) => {
        job.reject = reject;
        worker.onerror = (e) =>
          reject(Error(e.message || "AI requires HTTPS or localhost and WebAssembly support."));
        worker.onmessage = ({ data }) => {
          if (data.status) $("task").textContent = data.status;
          else if (data.error) reject(Error(data.error));
          else resolve(data);
        };
        worker.postMessage(
          {
            model,
            w,
            h,
            pixels,
            mirror: $("mirror").checked,
            root: new URL("depth-map-generator/", root).href,
          },
          [pixels.buffer],
        );
      });
      check();
      if (result.d.length !== w * h || !result.d.every(Number.isFinite))
        throw Error("Invalid model output. Try another model.");
      const data = R.resample(result, ...grid);
      let lo = 1,
        hi = 0;
      for (const v of data) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      if (hi - lo < 0.01) throw Error("No clear separation. Try a different model or image.");
      record();
      if (model === "subject" || model === "portrait") {
        mask = data;
        maskLabel = model === "portrait" ? "MODNet" : "U²-NetP";
        settings.invert = false;
        light().target = "subject";
        say("Mask ready. " + titles[active] + " now lights the subject. Review Mask and adjust it in Scene.");
      } else {
        depth = data;
        surface = null;
        depthLabel = "V2 " + (model === "fast" ? "Quick" : "Float") + " · " + w + " × " + h;
        say("Depth ready. Move a light or inspect the Depth and Normals views.");
      }
      view = "edit";
      mode = "";
      choose("lights");
      sync();
    });
  }
  $("analyze").onclick = () => (depth ? choose("ai") : infer($("model").value));
  $("depthRun").onclick = () => infer($("model").value);
  $("maskRun").onclick = () => infer($("maskModel").value);
  async function save(kind) {
    if (!image) return;
    run(async () => {
      $("task").textContent = "Preparing image…";
      const map = kind === "depth" || kind === "mask";
      const fmt = map ? "png" : $("format").value,
        mime = "image/" + fmt;
      const fileName =
        name.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 80) +
        "-" +
        (map ? kind : "relit") +
        "." +
        (fmt === "jpeg" ? "jpg" : fmt);
      const [w, h] = R.dims(
        image.width,
        image.height,
        +$("res").value || Math.max(image.width, image.height),
      );
      const out = map ? mapCanvas(kind) : make(w, h);
      let blob;
      try {
        if (!map) {
          const ctx = out.getContext("2d", { willReadFrequently: true });
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(image, 0, 0, w, h);
          if (dirty) rebuild();
          $("progress").max = h;
          $("progress").value = 0;
          for (let y = 0; y < h; y += 192) {
            check();
            const rows = Math.min(192, h - y);
            const part = ctx.getImageData(0, y, w, rows);
            R.apply(part.data, w, h, fields, y);
            ctx.putImageData(part, 0, y);
            $("progress").value = y + rows;
            $("task").textContent = "Relighting · " + Math.round((100 * (y + rows)) / h) + "%";
            await new Promise((resolve) => setTimeout(resolve, 0));
          }
          if (fmt === "jpeg") {
            ctx.globalCompositeOperation = "destination-over";
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, w, h);
          }
        }
        check();
        $("task").textContent = "Encoding " + fmt.toUpperCase();
        blob = await new Promise((resolve) => out.toBlob(resolve, mime, +$("quality").value / 100));
      } finally {
        out.width = 0;
      }
      check();
      if (!blob?.size || blob.type !== mime) throw Error("Could not encode. Try a smaller size or PNG.");
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download the photo instead.");
        $("job").close();
        await window.PZCCloudSave.save([{ blob, name: fileName }], { folder: "Tools/Relit Photos" });
      } else {
        const a = document.createElement("a");
        a.download = fileName;
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      say(fileName + " · " + Math.ceil(blob.size / 1024).toLocaleString() + " KiB");
    });
  }
  $("save").onclick = () => save("photo");
  $("cloud").onclick = () => save("cloud");
  $("saveDepth").onclick = () => save("depth");
  $("saveMask").onclick = () => save("mask");
  enable();
  choose("lights");
  openPhoto();
})();
