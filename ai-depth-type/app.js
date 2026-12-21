"use strict";
(() => {
  const R = DepthType,
    $ = (id) => document.getElementById("dt-" + id),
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
  let image,
    name,
    source,
    grid,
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
    cached;
  function say(s, bad = false) {
    $("status").textContent = s;
    $("status").classList.toggle("dt-bad", bad);
  }
  function snapshot() {
    return {
      settings: JSON.parse(JSON.stringify(settings)),
      depth,
      mask,
      depthLabel,
      maskLabel,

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
    if (!a.length || job || $("work").inert) return;
    b.push(snapshot());
    ({ settings, depth, mask, depthLabel, maskLabel, active } = a.pop());
    drag = null;
    mode = "";
    view = "edit";
    last = "";

    sync();
  }
  function change(fn, key = "") {
    if (!image || job) return;
    record(key);
    fn();
    if (!mode && !["edit", "split"].includes(view)) view = "edit";
    sync();
  }
  const fonts = [
    "Anton",
    "Archivo Black",
    "Bebas Neue",
    "Alfa Slab One",
    "Abril Fatface",
    "Alegreya",
    "Alex Brush",
    "Allura",
    "Amatic SC",
    "Architects Daughter",
    "Arvo",
    "Bangers",
    "Barlow Condensed",
    "Black Ops One",
    "Bodoni Moda",
    "Bungee",
    "Caveat",
    "Cinzel",
    "Comfortaa",
    "Baloo Da 2",
    "Amiri",
  ];
  const fontLoads = new Map();
  function loadFont(f) {
    if (!fontLoads.has(f)) {
      const script = f === "Baloo Da 2" ? "bengali" : f === "Amiri" ? "arabic" : "latin";
      const url = new URL(
        "watermark/fonts/" + f.toLowerCase().replaceAll(" ", "-") + "-" + script + ".woff2",
        root,
      );
      const face = new FontFace("PZ " + f, 'url("' + url + '")');
      document.fonts.add(face);
      fontLoads.set(
        f,
        face.load().then(
          () => {
            queue();
            return true;
          },
          () => {
            say(f + " could not load. Choose another font.", true);
            return false;
          },
        ),
      );
    }
    return fontLoads.get(f);
  }
  for (const f of fonts) $("font").add(new Option(f, f));
  const layer = () => settings.layers[active];
  const styles = {
    Cover: { font: "Anton", size: 26 },
    Editorial: { font: "Bodoni Moda", size: 19, tracking: 3 },
    Outline: { font: "Archivo Black", size: 20, outline: 2, stroke: "#ffffff", fill: false },
    Sunset: { font: "Bebas Neue", size: 30, color: "#fff2a3", end: "#ff583c", gradient: true },
    Script: { font: "Alex Brush", size: 25 },
    Ink: { font: "Bungee", size: 16, color: "#ffce48", outline: 8, stroke: "#191427" },
    Wide: { font: "Barlow Condensed", size: 16, tracking: 18 },
  };
  function initial(demo) {
    return {
      invert: false,
      layers: demo
        ? [
            R.layer("ALPINE", { position: "depth", y: 0.147, size: 25, plane: 3, feather: 1, shadow: 5 }),
            R.layer("MORAINE LAKE", { font: "Archivo Black", size: 4, tracking: 28, y: 0.87, shadow: 45 }),
          ]
        : [R.layer("TITLE", { y: 0.36 })],
    };
  }
  let boxes = [],
    matteCache = new WeakMap();
  function mapCanvas(which, l) {
    const data = which === "depth" ? depth : mask;
    const [w, h] = grid;
    const key = l
      ? [which, l.plane, l.feather, settings.invert].join("-")
      : "raw" + (which === "mask" && settings.invert);
    const found = matteCache.get(data);
    if (found?.has(key)) return found.get(key);
    const c = make(w, h),
      ctx = c.getContext("2d"),
      im = ctx.createImageData(w, h);
    for (let i = 0; i < data.length; i++) {
      const v = R.clamp(data[i]),
        j = i * 4;
      if (l)
        im.data[j + 3] = Math.round(
          255 * R.coverage(v, l.plane / 100, l.feather / 100, which === "mask" && settings.invert),
        );
      else {
        im.data[j] =
          im.data[j + 1] =
          im.data[j + 2] =
            Math.round(255 * (which === "mask" && settings.invert ? 1 - v : v));
        im.data[j + 3] = 255;
      }
    }
    ctx.putImageData(im, 0, 0);
    const cache = found || new Map();
    if (cache.size >= 9) cache.delete(cache.keys().next().value);
    cache.set(key, c);
    matteCache.set(data, cache);
    return c;
  }
  function compose(target, photo, scratch) {
    const { width: w, height: h } = target,
      ctx = target.getContext("2d"),
      ink = scratch.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    if (photo) {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(photo, 0, 0, w, h);
    }
    return settings.layers.map((l) => {
      if (l.hidden || !l.text.trim() || !l.opacity) return null;
      ink.clearRect(0, 0, w, h);
      const b = R.write(ink, l, w, h);
      if (l.position !== "front") {
        ink.save();
        ink.globalCompositeOperation = l.position === "inside" ? "destination-in" : "destination-out";
        ink.drawImage(mapCanvas(l.position === "depth" ? "depth" : "mask", l), 0, 0, w, h);
        ink.restore();
      }
      ctx.globalAlpha = l.opacity / 100;
      ctx.drawImage(scratch, 0, 0);
      ctx.globalAlpha = 1;
      return b;
    });
  }
  function draw() {
    raf = 0;
    if (!image) return;
    const { width: w, height: h } = canvas;
    g.clearRect(0, 0, w, h);
    if (view === "original") g.drawImage(source, 0, 0);
    else if (view === "depth") g.drawImage(mapCanvas("depth"), 0, 0, w, h);
    else if (view === "mask") {
      g.drawImage(source, 0, 0);
      if (mask) {
        g.globalAlpha = 0.6;
        g.drawImage(mapCanvas("mask"), 0, 0, w, h);
        g.globalAlpha = 1;
      }
    } else {
      boxes = compose(canvas, source, cached);
      if (view === "split") {
        const x = (+$("split").value * w) / 100;
        g.save();
        g.beginPath();
        g.rect(0, 0, x, h);
        g.clip();
        g.clearRect(0, 0, x, h);
        g.drawImage(source, 0, 0);
        g.restore();
        g.fillStyle = "white";
        g.fillRect(x, 0, 2, h);
      } else if ($("pins").checked && boxes[active]) {
        const b = boxes[active];
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.angle);
        g.strokeStyle = "#ffffff";
        g.shadowColor = "#132432";
        g.shadowBlur = 3;
        g.lineWidth = 2;
        g.setLineDash([8, 6]);
        g.strokeRect(
          (-b.width * b.scale) / 2 - 5,
          (-b.height * b.scale) / 2 - 5,
          b.width * b.scale + 10,
          b.height * b.scale + 10,
        );
        g.restore();
      }
    }
  }
  function queue() {
    if (!raf) raf = requestAnimationFrame(draw);
  }

  function choose(tab) {
    for (const k of ["type", "ai", "tone", "export"]) {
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
  const ranges = {
    size: "%",
    angle: "°",
    tracking: "%",
    leading: "%",
    outline: "%",
    shadow: "%",
    opacity: "%",
    plane: "%",
    feather: "%",
  };
  const fields = [
    "text",
    "font",
    "position",
    "align",
    "stroke",
    "color",
    "end",
    "gradient",
    "fill",
    "hidden",
    ...Object.keys(ranges),
  ];
  function sync() {
    if (!image) return;
    const l = layer(),
      layers = settings.layers;
    $("layers").replaceChildren(
      ...layers.map(
        (t, i) =>
          new Option(
            i + 1 + " · " + (t.hidden ? "Hidden · " : "") + (t.text.trim().slice(0, 32) || "Empty"),
            i,
          ),
      ),
    );
    $("layers").value = active;
    $("add").disabled = $("duplicate").disabled = layers.length >= 8;
    $("remove").disabled = layers.length === 1;
    $("raise").disabled = active === layers.length - 1;
    $("lower").disabled = active === 0;
    for (const t of layers) loadFont(t.font);
    for (const k of fields) {
      const el = $(k);
      if (el.type === "checkbox") el.checked = l[k];
      else if (el.value !== String(l[k])) el.value = l[k];
      if (k in ranges) $(k + "Val").textContent = l[k] + ranges[k];
    }
    for (const o of $("position").options)
      o.disabled = o.value === "depth" ? !depth : o.value !== "front" && !mask;
    $("edge").hidden = l.position === "front";
    $("end").disabled = !l.gradient;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("state").textContent = (depthLabel || "2D text") + (maskLabel ? " · " + maskLabel : "");
    const [w, h] = R.dims(image.width, image.height, +$("res").value || Math.max(image.width, image.height));
    $("dimensions").textContent = w + " × " + h + " px";
    $("compare").hidden = view !== "split";
    for (const b of $("views").children) {
      pressed(b, b.dataset.view === view);
      b.disabled = b.dataset.view === "depth" ? !depth : b.dataset.view === "mask" && !mask && !mode;
    }
    canvas.style.cursor = mode
      ? "crosshair"
      : view === "edit"
        ? "move"
        : view === "split"
          ? "ew-resize"
          : "default";
    for (const k of ["invert", "clearMask", "saveMask", "erase"]) $(k).disabled = !mask;
    $("saveDepth").disabled = $("toMask").disabled = !depth;
    $("invert").checked = settings.invert;
    $("finish").disabled = !mode;
    for (const k of ["paint", "erase"]) pressed($(k), mode === k);
    $("maskHelp").textContent = mode
      ? "Brush the foreground, then choose Finish."
      : mask
        ? "The lighter areas mark the subject. Edits affect every layer using the subject mask."
        : "Run an AI model, use a depth cut or paint a new subject mask.";
    $("save").textContent = "Download " + $("format").value.toUpperCase();
    $("qualityLabel").hidden = $("format").value === "png";
    queue();
  }
  // Choose a starting plane that keeps most of the title readable.
  function estimatePlane(l) {
    if (!depth) return 18;
    g.save();
    const box = R.layout(g, l, canvas.width, canvas.height);
    g.restore();
    const hist = new Uint32Array(1001);
    let n = 0;
    for (let y = 0; y < grid[1]; y += 3)
      for (let x = 0; x < grid[0]; x += 3) {
        if (R.hit(box, ((x + 0.5) * canvas.width) / grid[0], ((y + 0.5) * canvas.height) / grid[1])) {
          hist[Math.round(R.clamp(depth[y * grid[0] + x]) * 1000)]++;
          n++;
        }
      }
    if (!n) return 18;
    let count = 0;
    for (let i = 0; i <= 1000; i++) {
      count += hist[i];
      if (count >= n * 0.78) return Math.min(100, (i + 5) / 10);
    }
    return 18;
  }
  function position(l, p) {
    l.position = p;
    l.plane = p === "depth" ? estimatePlane(l) : 50;
    l.feather = p === "depth" ? 2 : 90;
  }
  for (const k of fields)
    $(k).oninput = (e) =>
      change(() => {
        const l = layer(),
          el = e.target;
        if (k === "position") position(l, el.value);
        else l[k] = el.type === "checkbox" ? el.checked : k in ranges ? +el.value : el.value;
        if (!l.fill && !l.outline) {
          if (k === "outline") l.fill = true;
          else l.outline = 2;
        }
      }, active + k);
  for (const [n, v] of Object.entries(styles)) {
    const btn = document.createElement("button");
    btn.textContent = n;
    btn.onclick = () =>
      change(() => {
        const t = layer();
        settings.layers[active] = R.layer(t.text, {
          ...v,
          x: t.x,
          y: t.y,
          angle: t.angle,
          position: t.position,
          plane: t.plane,
          feather: t.feather,
        });
      });
    $("presets").append(btn);
  }
  $("layers").onchange = (e) => {
    active = +e.target.value;
    last = "";
    setView("edit");
  };
  for (const k of ["add", "duplicate"])
    $(k).onclick = () =>
      change(() => {
        const l = layer();
        settings.layers.push(
          k === "add"
            ? R.layer("Subtitle", { size: 8, y: 0.74, font: "Archivo Black" })
            : { ...l, y: l.y > 0.85 ? l.y - 0.09 : l.y + 0.09 },
        );
        active = settings.layers.length - 1;
      });
  $("remove").onclick = () =>
    change(() => {
      settings.layers.splice(active, 1);
      active = Math.max(0, active - 1);
    });
  for (const [k, n] of [
    ["raise", 1],
    ["lower", -1],
  ])
    $(k).onclick = () =>
      change(() => {
        const a = settings.layers;
        [a[active], a[active + n]] = [a[active + n], a[active]];
        active += n;
      });
  $("centerText").onclick = () =>
    change(() => {
      layer().x = layer().y = 0.5;
    });
  $("reset").onclick = () => {
    mode = "";
    change(() => {
      settings = initial(false);
      active = 0;
      view = "edit";
    });
    choose("type");
  };
  $("invert").onchange = () => change(() => (settings.invert = $("invert").checked));
  $("toMask").onclick = () =>
    change(() => {
      const l = layer();
      const plane = l.position === "depth" ? l.plane / 100 : estimatePlane(l) / 100,
        feather = l.position === "depth" ? l.feather / 100 : 0.02;
      mask = depth.map((v) => R.coverage(v, plane, feather, false));
      settings.invert = false;
      maskLabel = "Depth cut";
      position(l, "behind");
      say("Depth cut copied to the shared subject mask. Paint or erase to refine it.");
    });
  $("clearMask").onclick = () => {
    mode = "";
    change(() => {
      mask = null;
      maskLabel = "";
      settings.invert = false;
      for (const l of settings.layers) if (["inside", "behind"].includes(l.position)) position(l, "front");
    });
  };
  $("analyze").onclick = () => choose("ai");
  for (const k of ["res", "format"]) $(k).onchange = () => sync();

  for (const k of ["type", "ai", "tone", "export"]) $(k + "Tab").onclick = () => choose(k);
  for (const b of $("views").children) b.onclick = () => setView(b.dataset.view);
  $("split").oninput = $("pins").onchange = () => queue();
  $("undo").onclick = () => undo(history, future);
  $("redo").onclick = () => undo(future, history);
  $("quality").oninput = () => ($("qualityVal").textContent = $("quality").value + "%");
  $("brush").oninput = () => ($("brushVal").textContent = $("brush").value + "%");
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
    if (!drag || drag.id !== e.pointerId) return;
    const { x, y } = point(e);
    if (mode) {
      brush(x, y);
      drag.x = x;
      drag.y = y;
      matteCache.delete(mask);
    } else if (view === "split") $("split").value = x * 100;
    else {
      const l = layer();
      l.x = R.clamp(x - drag.dx);
      l.y = R.clamp(y - drag.dy);
      if ($("snap").checked) {
        if (Math.abs(l.x - 0.5) < 0.009) l.x = 0.5;
        if (Math.abs(l.y - 0.5) < 0.009) l.y = 0.5;
      }
    }
    queue();
  }
  canvas.onpointerdown = (e) => {
    if (drag || e.button !== 0 || (!mode && view !== "edit" && view !== "split")) return;
    const { x, y } = point(e);
    canvas.setPointerCapture(e.pointerId);
    drag = { x, y, id: e.pointerId };
    if (mode) {
      record();
      if (mask) matteCache.delete(mask);
      mask = mask ? mask.slice() : new Float32Array(grid[0] * grid[1]);
      maskLabel = "Painted mask";
      if (!["inside", "behind"].includes(layer().position)) position(layer(), "behind");
    } else if (view === "edit") {
      for (let i = boxes.length - 1; i >= 0; i--)
        if (boxes[i] && R.hit(boxes[i], x * canvas.width, y * canvas.height)) {
          active = i;
          drag.dx = x - layer().x;
          drag.dy = y - layer().y;
          break;
        }
      drag.dx ??= 0;
      drag.dy ??= 0;
      record();
    }
    move(e);
    sync();
  };
  canvas.onpointermove = move;
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (drag?.id === e.pointerId) drag = null;
      };
  canvas.onkeydown = (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || view !== "edit") return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    change(() => {
      const l = layer();
      l.x = R.clamp(l.x + (d[0] * step) / image.width);
      l.y = R.clamp(l.y + (d[1] * step) / image.height);
    }, "move" + active);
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
    if (job || $("work").inert) return;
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
      const preview = scaled(next, w, h);
      const newGrid = R.dims(next.width, next.height, 960),
        d = example ? mapData(example, newGrid) : null;
      image?.close();
      image = next;
      next = null;
      grid = newGrid;
      matteCache = new WeakMap();
      depth = d;
      mask = null;

      depthLabel = d ? "Example · AI depth" : "";
      maskLabel = "";
      settings = initial(!!d);
      active = 0;
      mode = "";

      drag = null;
      view = "edit";
      source = preview;

      cached = make(w, h);
      canvas.width = w;
      canvas.height = h;
      history = [];
      future = [];
      last = "";
      name = demo ? "Moraine Lake" : file.name.replace(/\.[^.]*$/, "") || "photo";
      $("name").textContent = name + " · " + image.width + " × " + image.height;
      choose("type");
      enable();
      sync();
      say(
        demo
          ? "Example uses a prepared AI depth map. Drop a photo or paste an image to begin."
          : "Drag the title into place. Choose AI models to place it behind a subject or between surfaces.",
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
      $("stage").classList.add("dt-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("dt-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("dt-drag");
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

        depthLabel = "Imported depth";
        position(layer(), "depth");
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
        position(layer(), "behind");
        say("Text placed behind the subject. Use Mask to refine the edge.");
      } else {
        depth = data;

        depthLabel = "V2 " + (model === "fast" ? "Quick" : "Float") + " · " + w + " × " + h;
        position(layer(), "depth");
        say("Move the depth slider to bring the text forward or push it back.");
      }
      view = "edit";
      mode = "";
      choose("type");
      sync();
    });
  }
  $("depthRun").onclick = () => infer($("model").value);
  $("maskRun").onclick = () => infer($("maskModel").value);
  async function save(kind) {
    if (!image) return;
    run(async () => {
      $("task").textContent = "Preparing image…";
      const map = kind === "depth" || kind === "mask";
      const overlay = kind === "overlay";
      const fmt = map || overlay ? "png" : $("format").value,
        mime = "image/" + fmt;
      const fileName =
        name.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 80) +
        "-" +
        (map ? kind : overlay ? "overlay" : "poster") +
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
          if (
            !(await Promise.all(settings.layers.filter((l) => !l.hidden).map((l) => loadFont(l.font)))).every(
              Boolean,
            )
          )
            throw Error("A font failed to load. Choose a different typeface.");
          check();
          const scratch = make(w, h);
          try {
            compose(out, overlay ? null : image, scratch);
          } finally {
            scratch.width = 0;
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
        if (!map) out.width = 0;
      }
      check();
      if (!blob?.size || blob.type !== mime) throw Error("Could not encode. Try a smaller size or PNG.");
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download the photo instead.");
        $("job").close();
        await window.PZCCloudSave.save([{ blob, name: fileName }], { folder: "Tools/Depth Type" });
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
  $("overlay").onclick = () => save("overlay");
  enable();
  choose("type");
  openPhoto();
})();
