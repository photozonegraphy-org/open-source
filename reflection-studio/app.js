"use strict";
(() => {
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("rf-" + id),
    text = (id, value) => ($(id).textContent = value);
  const { defaults, looks, preset, ranges, dimensions, renderer, swap, flip, boundary, validate, clamp } =
    Reflection;
  const base = new URL("../", document.currentScript.src);
  const examples = [
    "focus-stacking/assets/butterfly.jpg",
    "saliency-map-generator/assets/lake.jpg",
    "sensor-dust-remover/assets/arch.jpg",
    "lens-correction/assets/station.jpg",
  ];
  const c = $("view"),
    engine = renderer();
  let originalPhoto = null,
    photo = null,
    p = { ...defaults },
    phase = 0,
    playing = false,
    busy = false,
    cancel = false,
    loadId = 0,
    drag = null,
    sourceName = "reflection",
    history = [],
    future = [],
    strokes = [],
    mask = null,
    brush = "move",
    showMask = false,
    guide = true,
    before = false,
    dirty = false,
    request = 0,
    start = 0,
    last = 0,
    editing = "",
    timer,
    low = false;
  const setMessage = (s, error = false) => {
    text("message", s);
    $("message").classList.toggle("rf-error", error);
  };
  const moving = () => ["gif", "webm", "mp4"].includes($("format").value);
  const dims = () => dimensions(photo, p, +$("size").value, moving());
  const state = () => ({ values: { ...p }, fps: $("fps").value, phase, strokes, photo });
  function record() {
    history.push(state());
    if (history.length > 40) history.shift();
    future = [];
  }
  function apply(st) {
    const changed = st.photo && st.photo !== photo;
    if (changed) {
      photo = st.photo;
      thumbnails();
    }
    p = { ...st.values };
    phase = st.phase;
    strokes = st.strokes || [];
    $("fps").value = st.fps;
    mask = null;
    leaveOriginal();
    sync();
  }
  function buttons() {
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("download").disabled = $("save").disabled = !photo;
    if ($("cloud")) $("cloud").disabled = !photo;
    $("play").disabled = !photo || !p.amount || !p.opacity;
    $("clearmask").disabled = !strokes.length;
    $("before").disabled = !photo;
  }
  function summary() {
    const f = $("format").value;
    const name = "Download " + (f === "jpeg" ? "JPG" : f.toUpperCase());
    text("download", name);
    text("save", name);
    $("qualityrow").hidden = !["jpeg", "webp"].includes(f);
    $("fpsrow").hidden = !moving();
    const still = "Stills use the selected frame. Increasing size cannot recover missing detail.";
    text(
      "notes",
      f === "gif"
        ? "GIF uses up to 256 colors per frame and 20 fps."
        : moving()
          ? "Video encoding depends on your browser. Use GIF if a codec is unavailable."
          : still,
    );
    if (!photo) return;
    const [w, h] = dims();
    text(
      "summary",
      w +
        " × " +
        h +
        " px · " +
        (moving()
          ? p.duration + " s · " + Math.min(+$("fps").value, f === "gif" ? 20 : 30) + " fps"
          : f.toUpperCase()),
    );
  }
  function sizes() {
    const f = $("format").value;
    const options =
      f === "gif"
        ? [256, 384, 480, 640]
        : moving()
          ? [480, 720, 1080, 1440, 1920]
          : [0, 512, 1080, 1600, 2048, 3072, 4096];
    $("size").replaceChildren(...options.map((n) => new Option(n ? n + " px" : "Working dimensions", n)));
    $("size").value = f === "gif" ? 480 : moving() ? 1080 : 0;
    summary();
  }
  function fit() {
    if (!photo) return;
    const [w, h] = dimensions(photo, p);
    const stage = $("stage"),
      s = Math.min((stage.clientWidth - 24) / w, (stage.clientHeight - 24) / h);
    $("frame").style.width = Math.max(1, Math.round(w * s)) + "px";
    $("frame").style.height = Math.max(1, Math.round(h * s)) + "px";
    $("frame").classList.toggle("rf-horizontal", swap(p));
    $("frame").classList.toggle("rf-paint", brush !== "move");
    $("mark").style.left = swap(p) ? boundary(p) * 100 + "%" : "0";
    $("mark").style.top = swap(p) ? "0" : boundary(p) * 100 + "%";
    $("mark").hidden = !guide || before || brush !== "move" || playing;
  }
  new ResizeObserver(fit).observe($("stage"));
  function maskForPhoto() {
    if (p.layout !== "replace" || !strokes.length || !photo) return null;
    if (mask) return mask;
    mask = document.createElement("canvas");
    const s = Math.min(1, 1600 / Math.max(photo.width, photo.height));
    mask.width = Math.max(1, Math.round(s * photo.width));
    mask.height = Math.max(1, Math.round(s * photo.height));
    const ctx = mask.getContext("2d");
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.strokeStyle = "#ee3372";
    for (const stroke of strokes) {
      ctx.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
      ctx.lineWidth = stroke.d * Math.min(mask.width, mask.height);
      ctx.beginPath();
      const pts = stroke.pts;
      ctx.moveTo(pts[0] * mask.width, pts[1] * mask.height);
      ctx.lineTo(pts[0] * mask.width + 0.01, pts[1] * mask.height);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i] * mask.width, pts[i + 1] * mask.height);
      ctx.stroke();
    }
    return mask;
  }
  function draw() {
    if (!photo || busy) return;
    const edge = playing ? 690 : drag || low ? 760 : root.classList.contains("rf-big") ? 1800 : 1280;
    const [w, h] = dimensions(photo, p, edge);
    const m = maskForPhoto();
    engine.render(c, photo, p, phase, w, h, { original: before, mask: m });
    if (m && showMask && brush !== "move" && !before) {
      const ctx = c.getContext("2d");
      ctx.globalAlpha = 0.52;
      ctx.drawImage(m, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    $("time").value = Math.round(phase * 1000);
    text("clock", (phase * p.duration).toFixed(1) + " / " + p.duration + " s");
  }
  function tick(now) {
    request = 0;
    if (busy) return;
    if (playing && now - last >= 40) {
      phase = ((now - start) / (p.duration * 1000)) % 1;
      last = now;
      dirty = true;
    }
    if (dirty) {
      dirty = false;
      draw();
    }
    if (playing) queue();
  }
  function queue() {
    if (!request) request = requestAnimationFrame(tick);
  }
  function update() {
    dirty = true;
    queue();
  }
  function play(value) {
    playing = !!value && !!photo && !busy && !!p.amount && !!p.opacity;
    if (playing) {
      leaveOriginal();
      setBrush("move");
    }
    text("play", playing ? "Pause" : "Play");
    $("play").setAttribute("aria-pressed", playing);
    start = performance.now() - phase * 1000 * p.duration;
    fit();
    update();
  }
  function leaveOriginal() {
    before = false;
    $("before").setAttribute("aria-pressed", false);
  }
  function setBrush(id) {
    brush = id;
    for (const k of ["move", "protect", "erase"]) $(k).setAttribute("aria-pressed", k === id);
    $("brushbar").hidden = id === "move";
    $("cursor").hidden = true;
    fit();
    update();
  }
  const labels = {
    line: "Reflection line",
    extra: "Extra canvas",
    stretch: "Reflection height",
    opacity: "Opacity",
    fade: "Fade toward edge",
    amount: "Ripple strength",
    density: "Wave density",
    wind: "Wind direction",
    detail: "Fine ripples",
    shine: "Water highlights",
    speed: "Wave cycles",
    duration: "Loop length",
    light: "Brightness",
    saturation: "Saturation",
    blur: "Softness",
    shadow: "Contact shadow",
    tint: "Tint strength",
  };
  for (const container of root.querySelectorAll("[data-controls]")) {
    for (const k of container.dataset.controls.split(" ")) {
      const label = document.createElement("label"),
        span = document.createElement("span"),
        out = document.createElement("output"),
        input = document.createElement("input");
      label.id = "rf-row-" + k;
      span.className = "rf-label";
      span.textContent = labels[k];
      out.id = "rf-" + k + "-out";
      span.append(out);
      input.id = "rf-" + k;
      input.type = "range";
      input.setAttribute("aria-label", labels[k]);
      [input.min, input.max] = ranges[k];
      label.append(span, input);
      container.append(label);
    }
  }
  function sync() {
    if (p.layout === "extend" && brush !== "move") setBrush("move");
    $("protect").disabled = $("erase").disabled = p.layout === "extend";
    $("row-line").hidden = p.layout === "extend";
    $("row-extra").hidden = p.layout !== "extend";
    text(
      "hint",
      p.layout === "extend"
        ? "The complete photo stays in frame. Use Extra canvas to adjust the reflection area. Protection strokes are kept for inside mode."
        : "Drag the line or use the arrow keys. Paint with Protect to restore original foreground details.",
    );
    for (const k of Object.keys(p)) {
      const el = $(k);
      if (el.type === "checkbox") el.checked = p[k];
      else el.value = p[k];
      if (ranges[k])
        text(k + "-out", p[k] + (k === "duration" ? " s" : k === "speed" ? "×" : k === "wind" ? "°" : "%"));
    }
    for (const [i, b] of Array.from($("looks").children).entries()) {
      const target = preset(i, p);
      b.setAttribute(
        "aria-pressed",
        Object.keys(target).every((k) => target[k] === p[k]),
      );
    }
    if (playing && (!p.amount || !p.opacity)) play(false);
    if (playing) start = performance.now() - phase * 1000 * p.duration;
    fit();
    buttons();
    summary();
    update();
  }
  for (const k of Object.keys(p)) {
    const el = $(k);
    el.oninput = () => {
      if (editing !== k) {
        record();
        editing = k;
      }
      p[k] = el.type === "checkbox" ? el.checked : el.type === "range" ? el.valueAsNumber : el.value;
      low = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        low = false;
        update();
      }, 130);
      leaveOriginal();
      sync();
    };
    el.onchange = el.onblur = () => {
      editing = "";
    };
  }
  function thumbnails() {
    const e = renderer();
    for (const [i, b] of Array.from($("looks").children).entries()) {
      const look = preset(i, { ...defaults, line: 60 });
      const dim = dimensions(photo, look, 180);
      e.render(b.firstChild, photo, look, 0.3, ...dim);
    }
    e.release();
  }
  looks.forEach(([name], i) => {
    const b = document.createElement("button");
    b.append(document.createElement("canvas"), name);
    b.onclick = () => {
      record();
      p = preset(i, p);
      phase = 0;
      leaveOriginal();
      sync();
    };
    $("looks").append(b);
  });
  for (const b of root.querySelectorAll("[data-panel]"))
    b.onclick = () => {
      for (const other of root.querySelectorAll("[data-panel]")) {
        other.setAttribute("aria-pressed", other === b);
        $(other.dataset.panel).hidden = other !== b;
      }
    };
  function position(e) {
    const box = c.getBoundingClientRect();
    const x = clamp((e.clientX - box.left) / box.width, 0, 1),
      y = clamp((e.clientY - box.top) / box.height, 0, 1);
    if (brush !== "move") {
      const cursor = $("cursor"),
        diam = +$("diameter").value / 100;
      cursor.hidden = false;
      cursor.style.left = x * 100 + "%";
      cursor.style.top = y * 100 + "%";
      cursor.style.height = cursor.style.width = diam * Math.min(box.width, box.height) + "px";
    }
    if (drag?.id !== e.pointerId) return;
    if (brush === "move") {
      const value = swap(p) ? x : y,
        f = flip(p) ? 1 - value : value;
      if (p.layout === "extend") p.extra = clamp(Math.round(100 * (1 / Math.max(0.5, f) - 1)), 10, 100);
      else p.line = clamp(Math.round(f * 100), 15, 96);
      sync();
    } else {
      if (drag.stroke.pts.length < 4000) drag.stroke.pts.push(x, y);
      mask = null;
      update();
    }
  }
  c.onpointerdown = (e) => {
    if (!photo || busy || drag || e.button !== 0) return;
    play(false);
    leaveOriginal();
    record();
    c.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId };
    if (brush !== "move") {
      if (strokes.length >= 120) {
        setMessage("Mask limit reached. Undo a stroke or clear the mask.", true);
        drag = null;
        return;
      }
      drag.stroke = { erase: brush === "erase", d: +$("diameter").value / 100, pts: [] };
      strokes = [...strokes, drag.stroke];
      buttons();
    }
    position(e);
  };
  c.onpointermove = position;
  c.onpointerleave = () => {
    $("cursor").hidden = true;
  };
  c.onlostpointercapture = () => {
    drag = null;
    sync();
  };
  c.onkeydown = (e) => {
    if (!photo || busy || !e.key.startsWith("Arrow")) return;
    e.preventDefault();
    if (!e.repeat) record();
    const k = p.layout === "extend" ? "extra" : "line";
    const delta =
      (e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1) *
      (flip(p) ? -1 : 1) *
      (k === "extra" ? -1 : 1) *
      (e.shiftKey ? 5 : 1);
    p[k] = clamp(p[k] + delta, ...ranges[k]);
    leaveOriginal();
    sync();
  };
  for (const id of ["move", "protect", "erase"])
    $(id).onclick = () => {
      play(false);
      leaveOriginal();
      setBrush(id);
    };
  $("before").onclick = () => {
    play(false);
    before = !before;
    $("before").setAttribute("aria-pressed", before);
    fit();
    update();
  };
  $("guide").onclick = () => {
    guide = !guide;
    $("guide").setAttribute("aria-pressed", guide);
    fit();
  };
  $("maskview").onclick = () => {
    showMask = !showMask;
    $("maskview").setAttribute("aria-pressed", showMask);
    update();
  };
  $("diameter").oninput = () => text("px", $("diameter").value + "%");
  $("clearmask").onclick = () => {
    record();
    mask = null;
    strokes = [];
    sync();
  };
  $("undo").onclick = () => {
    future.push(state());
    apply(history.pop());
  };
  $("redo").onclick = () => {
    history.push(state());
    apply(future.pop());
  };
  $("reset").onclick = () => {
    record();
    play(false);
    setBrush("move");
    apply({ photo: originalPhoto, values: defaults, fps: "15", phase: 0, strokes: [] });
  };
  $("play").onclick = () => play(!playing);
  $("time").oninput = (e) => {
    play(false);
    leaveOriginal();
    phase = +e.target.value / 1000;
    fit();
    update();
  };
  $("expand").onclick = () => {
    const on = root.classList.toggle("rf-big");
    text("expand", on ? "Close" : "Expand");
    $("expand").setAttribute("aria-pressed", on);
    fit();
    update();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("rf-big")) $("expand").click();
  });
  $("format").onchange = sizes;
  $("size").onchange = summary;
  $("quality").oninput = () => text("qualityval", $("quality").value + "%");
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
      const scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
      const img = document.createElement("canvas");
      img.width = Math.max(1, Math.round(bitmap.width * scale));
      img.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = img.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, img.width, img.height);
      originalPhoto = photo = img;
      history = [];
      future = [];
      strokes = [];
      mask = null;
      drag = null;
      play(false);
      setBrush("move");
      leaveOriginal();
      engine.release();
      sourceName =
        file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]/g, "_")
          .slice(0, 60) || "photo";
      text("name", file.name + " · " + bitmap.width + " × " + bitmap.height);
      setMessage("Photo ready. Try a preset, move the line or switch to Extend for a full-frame reflection.");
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

  function trimPadding() {
    if (!photo || busy) return;
    const { width: w, height: h } = photo;
    const ctx = photo.getContext("2d");
    let top = h,
      bottom = -1,
      left = w,
      right = -1;
    // Read short strips so large cutouts don't need a second full-resolution buffer.
    for (let y = 0; y < h; y += 96) {
      const n = Math.min(96, h - y);
      const bytes = ctx.getImageData(0, y, w, n).data;
      for (let r = 0; r < n; r++) {
        const offset = r * w * 4 + 3;
        let a = 0,
          b = w - 1;
        while (a < w && !bytes[offset + 4 * a]) a++;
        if (a === w) continue;
        while (b > a && !bytes[offset + 4 * b]) b--;
        left = Math.min(left, a);
        right = Math.max(right, b);
        top = Math.min(top, r + y);
        bottom = r + y;
      }
    }
    if (right < 0) {
      setMessage("This image is completely transparent.", true);
      return;
    }
    if (!top && !left && right === w - 1 && bottom === h - 1) {
      setMessage("There is no transparent outer padding to remove.");
      return;
    }
    const crop = document.createElement("canvas");
    crop.width = right - left + 1;
    crop.height = bottom - top + 1;
    crop.getContext("2d").drawImage(photo, -left, -top);
    record();
    play(false);
    photo = crop;
    mask = null;
    strokes = [];
    leaveOriginal();
    sync();
    thumbnails();
    setMessage(
      "Trimmed to " + crop.width + " × " + crop.height + " px. Undo restores the full photo and previous mask.",
    );
  }
  $("trim").onclick = trimPadding;
  $("fps").onchange = summary;
  $("recipe").onclick = () =>
    download(
      new Blob(
        [JSON.stringify({ version: "photozone-reflection-v1", values: p, phase, fps: $("fps").value }, null, 2)],
        { type: "application/json" },
      ),
      "reflection-recipe.json",
    );
  $("load").onclick = () => $("settings").click();
  $("settings").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 12000) throw Error();
      const x = JSON.parse(await file.text());
      if (busy) return;
      if (
        x.version !== "photozone-reflection-v1" ||
        !["10", "15", "20", "24", "30"].includes(x.fps) ||
        !Number.isFinite(x.phase) ||
        x.phase < 0 ||
        x.phase > 1
      )
        throw Error();
      const values = validate(x.values);
      record();
      play(false);
      apply({ values, phase: x.phase, fps: x.fps, strokes });
      setMessage("Recipe loaded. The photo and brush strokes stay in place.");
    } catch {
      setMessage("Choose a Reflection Studio recipe JSON file.", true);
    }
  };
  function check() {
    if (cancel) throw Error("Export canceled.");
  }
  async function animation(surface, format) {
    const lib = await import(new URL("depth-motion-studio/vendor/encoder.mjs", base).href);
    check();
    const gif = format === "gif",
      mp4 = format === "mp4",
      fps = Math.min(+$("fps").value, gif ? 20 : 30);
    const n = p.duration * fps,
      { width, height } = surface;
    let output, track, encoder;
    try {
      if (gif) encoder = lib.GIFEncoder();
      else {
        const bitrate = Math.round(Math.max(800000, width * height * fps * 0.23));
        let codec;
        for (const candidate of mp4 ? ["avc"] : ["vp9", "vp8"]) {
          if (await lib.canEncodeVideo(candidate, { width, height, bitrate })) {
            codec = candidate;
            break;
          }
        }
        if (!codec) throw Error("This browser cannot encode that video size. Try a smaller size, WebM or GIF.");
        output = new lib.Output({
          format: mp4 ? new lib.Mp4OutputFormat({ fastStart: "in-memory" }) : new lib.WebMOutputFormat(),
          target: new lib.BufferTarget(),
        });
        track = new lib.CanvasSource(surface, { codec, bitrate, keyFrameInterval: 2 });
        output.addVideoTrack(track, { frameRate: fps });
        await output.start();
      }
      for (let i = 0; i < n; i++) {
        check();
        engine.render(surface, photo, p, phase + i / n, width, height, { mask: maskForPhoto(), flatten: true });
        if (gif) {
          const rgba = surface.getContext("2d").getImageData(0, 0, width, height).data;
          const palette = lib.quantize(rgba, 256);
          encoder.writeFrame(lib.applyPalette(rgba, palette), width, height, {
            palette,
            delay: 10 * (Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps)),
            repeat: 0,
          });
        } else await track.add(i / fps, 1 / fps);
        $("progress").value = (i + 1) / n;
        if (gif || i % 3 === 0) {
          setMessage("Rendering frame " + (i + 1) + " of " + n);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      check();
      if (gif) {
        encoder.finish();
        return new Blob([encoder.bytes()], { type: "image/gif" });
      }
      track.close();
      await output.finalize();
      return new Blob([output.target.buffer], { type: mp4 ? "video/mp4" : "video/webm" });
    } catch (e) {
      if (output?.state === "started") await output.cancel();
      throw e;
    }
  }
  $("stop").onclick = () => {
    cancel = true;
    setMessage("Canceling…");
  };
  async function save(cloud = false) {
    if (!photo || busy) return;
    play(false);
    busy = true;
    cancel = false;
    loadId++;
    const format = $("format").value,
      video = moving();
    const lock = (value) => {
      root.querySelector(".lm-bar").inert = value;
      root.querySelector(".rf-layout").inert = value;
      $("stop").hidden = $("progress").hidden = !value || !video;
    };
    lock(true);
    $("progress").value = 0;
    const surface = document.createElement("canvas");
    try {
      setMessage("Preparing " + format.toUpperCase() + "…");
      if (video && (!p.amount || !p.opacity))
        throw Error("Increase ripple strength and opacity before exporting a loop.");
      const [w, h] = dims();
      surface.width = w;
      surface.height = h;
      surface.getContext("2d", { willReadFrequently: format === "gif" });
      let blob;
      if (video) blob = await animation(surface, format);
      else {
        engine.render(surface, photo, p, phase, w, h, { mask: maskForPhoto(), flatten: format === "jpeg" });
        blob = await new Promise((resolve) =>
          surface.toBlob(resolve, "image/" + format, +$("quality").value / 100),
        );
        if (blob?.type !== "image/" + format)
          throw Error("Cannot encode that format. Try PNG or a smaller size.");
      }
      check();
      if (!blob?.size) throw Error("Empty export. Try a smaller size.");
      const name = sourceName + "-reflection." + (format === "jpeg" ? "jpg" : format);
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud is unavailable. Download a local copy.");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Reflection Studio" });
      } else download(blob, name);
      setMessage(format.toUpperCase() + " · " + w + " × " + h + " · " + Math.ceil(blob.size / 1024) + " KiB");
    } catch (e) {
      setMessage(e.message || "Export unavailable. Try another size or format.", !cancel);
    } finally {
      surface.width = surface.height = 1;
      engine.release();
      busy = false;
      lock(false);
      update();
      summary();
    }
  }
  $("download").onclick = $("save").onclick = () => save();
  if ($("cloud")) $("cloud").onclick = () => save(true);
  sizes();
  sync();
  loadPhoto(1);
})();
