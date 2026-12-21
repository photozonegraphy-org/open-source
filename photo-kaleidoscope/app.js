"use strict";
(() => {
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("kl-" + id),
    text = (id, value) => ($(id).textContent = value);
  const { looks, defaults, ranges, dimensions, validate, renderer } = Kaleido;
  const base = new URL("../", document.currentScript.src);
  const examples = [
    "focus-stacking/assets/butterfly.jpg",
    "saliency-map-generator/assets/lake.jpg",
    "sensor-dust-remover/assets/arch.jpg",
    "lens-correction/assets/station.jpg",
  ];
  const engine = renderer(),
    c = $("view"),
    src = $("source");
  let photo = null,
    p = { ...defaults },
    phase = 0,
    playing = false,
    busy = false,
    cancel = false,
    request = 0,
    dirty = false,
    last = 0,
    start = 0,
    history = [],
    future = [],
    loadId = 0,
    sourceName = "kaleidoscope",
    drag = null,
    previewTimer;
  const setMessage = (s, error = false) => {
    text("message", s);
    $("message").classList.toggle("kl-error", error);
  };
  const moving = () => ["gif", "mp4", "webm"].includes($("format").value);
  const state = () => ({ values: { ...p }, ratio: $("ratio").value, fps: $("fps").value, phase });
  const apply = (st) => {
    p = { ...st.values };
    $("ratio").value = st.ratio;
    $("fps").value = st.fps;
    phase = st.phase;
    sync();
  };
  function record() {
    history.push(state());
    if (history.length > 50) history.shift();
    future = [];
    buttons();
  }
  function buttons() {
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("play").disabled = $("download").disabled = !photo;
  }
  function sizes() {
    const f = $("format").value,
      video = moving();
    const options =
      f === "gif"
        ? [256, 384, 480, 640]
        : video
          ? [480, 720, 1080, 1440, 1920]
          : [512, 1080, 1600, 2048, 3072, 4096];
    $("size").replaceChildren(...options.map((v) => new Option(v + " px", v)));
    $("size").value = f === "gif" ? 480 : video ? 1080 : 2048;
    summary();
  }
  function summary() {
    if (!photo) return;
    const [w, h] = dimensions(+$("size").value, $("ratio").value);
    text(
      "summary",
      w +
        " × " +
        h +
        " px · " +
        (moving() ? p.duration + " s loop" : "Still image") +
        " · " +
        (engine.fast ? "WebGL" : "CPU"),
    );
  }
  function source() {
    if (!photo) return;
    const k = Math.min(640 / photo.width, 440 / photo.height);
    src.width = Math.max(1, Math.round(photo.width * k));
    src.height = Math.max(1, Math.round(photo.height * k));
    const ctx = src.getContext("2d");
    ctx.drawImage(photo, 0, 0, src.width, src.height);
    ctx.translate((src.width * p.x) / 100, (src.height * p.y) / 100);
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.moveTo(-28, 0);
    ctx.lineTo(28, 0);
    ctx.moveTo(0, -28);
    ctx.lineTo(0, 28);
    ctx.strokeStyle = "#112334";
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  function thumbnails() {
    if (!photo) return;
    for (const [i, [, look]] of looks.entries()) {
      const a = { ...defaults, ...look, x: p.x, y: p.y };
      engine.render($("looks").children[i].firstChild, photo, a, 0, 132, 100);
    }
  }
  function draw() {
    if (!photo || busy) return;
    const edge = engine.fast
      ? playing
        ? 800
        : root.classList.contains("kl-big")
          ? 1600
          : 1160
      : playing || drag
        ? 380
        : 720;
    engine.render(c, photo, p, phase, ...dimensions(edge, $("ratio").value));
    $("time").value = Math.round(phase * 1000);
    text("clock", (phase * p.duration).toFixed(1) + " / " + p.duration + " s");
  }
  function tick(now) {
    request = 0;
    if (busy) return;
    if (playing && now >= start && now - last >= 1000 / (engine.fast ? 30 : 15) - 1) {
      phase = ((now - start) / (1000 * p.duration)) % 1;
      last = now;
      dirty = true;
    }
    if (dirty) {
      draw();
      dirty = false;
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
    playing = !!value && !!photo && !busy;
    text("play", playing ? "Pause" : "Play");
    $("play").setAttribute("aria-pressed", playing);
    start = performance.now() - phase * 1000 * p.duration;
    update();
  }
  function sync() {
    for (const k of Object.keys(ranges)) {
      if (!$(k)) continue;
      $(k).value = p[k];
      const unit = ["twist", "angle", "direction", "hue"].includes(k)
        ? "°"
        : ["petals", "rings", "spin"].includes(k)
          ? ""
          : k === "duration"
            ? " s"
            : "%";
      text(k + "-out", p[k] + unit);
    }
    const keys = [
      "petals",
      "zoom",
      "direction",
      "angle",
      "twist",
      "rings",
      "saturation",
      "hue",
      "contrast",
      "shade",
    ];
    for (const [i, [, look]] of looks.entries()) {
      const v = { ...defaults, ...look };
      $("looks").children[i].setAttribute(
        "aria-pressed",
        keys.every((k) => p[k] === v[k]),
      );
    }
    buttons();
    summary();
    source();
    update();
    clearTimeout(previewTimer);
    previewTimer = setTimeout(thumbnails, 150);
    if (playing) start = performance.now() - phase * 1000 * p.duration;
  }
  for (const [name, look] of looks) {
    const b = document.createElement("button");
    b.append(document.createElement("canvas"), name);
    b.onclick = () => {
      record();
      p = { ...defaults, ...look, x: p.x, y: p.y, duration: p.duration };
      phase = 0;
      sync();
    };
    $("looks").append(b);
  }
  for (const k of Object.keys(ranges)) {
    const el = $(k);
    if (!el) continue;
    let editing = false;
    el.oninput = () => {
      if (!editing) {
        record();
        editing = true;
      }
      p[k] = el.valueAsNumber;
      sync();
    };
    el.onchange = el.onblur = () => {
      editing = false;
    };
  }
  function move(x, y) {
    p.x = Math.min(100, Math.max(0, Math.round(x)));
    p.y = Math.min(100, Math.max(0, Math.round(y)));
    source();
    update();
  }
  for (const el of [src, c]) {
    const point = (e) => {
      if (e.pointerId !== drag?.id) return;
      const rect = el.getBoundingClientRect();
      if (el === src)
        move((100 * (e.clientX - rect.left)) / rect.width, (100 * (e.clientY - rect.top)) / rect.height);
      else {
        const scale = Math.min(rect.width / c.width, rect.height / c.height);
        move(
          drag.x + ((e.clientX - drag.left) * 100) / (scale * c.width),
          drag.y + ((e.clientY - drag.top) * 100) / (scale * c.height),
        );
      }
    };
    el.onpointerdown = (e) => {
      if (e.button !== 0 || !photo || busy || drag) return;
      record();
      el.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: p.x, y: p.y, left: e.clientX, top: e.clientY };
      point(e);
    };
    el.onpointermove = point;
    el.onlostpointercapture = () => {
      drag = null;
      sync();
    };
    el.onkeydown = (e) => {
      if (!/^Arrow/.test(e.key) || !photo) return;
      e.preventDefault();
      if (!e.repeat) record();
      const d = e.shiftKey ? 5 : 1;
      move(
        p.x + (e.key === "ArrowRight" ? d : e.key === "ArrowLeft" ? -d : 0),
        p.y + (e.key === "ArrowDown" ? d : e.key === "ArrowUp" ? -d : 0),
      );
      sync();
    };
  }
  $("play").onclick = () => play(!playing);
  $("time").oninput = (e) => {
    play(false);
    phase = e.target.value / 1000;
    update();
  };
  $("format").onchange = sizes;
  $("size").onchange = summary;
  $("ratio").onchange = () => {
    update();
    summary();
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
    phase = 0;
    p = { ...defaults };
    $("ratio").value = "1:1";
    $("fps").value = "15";
    sync();
  };
  $("shuffle").onclick = () => {
    record();
    const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
    Object.assign(p, {
      petals: rnd(3, 16),
      zoom: rnd(55, 175),
      x: rnd(15, 85),
      y: rnd(15, 85),
      direction: rnd(-180, 180),
      twist: rnd(-120, 120),
      rings: rnd(0, 3),
      hue: rnd(-135, 135),
      saturation: rnd(90, 160),
    });
    sync();
  };
  function tab(motion) {
    $("animate").hidden = !motion;
    $("shape").hidden = motion;
    $("motion").setAttribute("aria-pressed", motion);
    $("pattern").setAttribute("aria-pressed", !motion);
  }
  $("motion").onclick = () => tab(true);
  $("pattern").onclick = () => tab(false);
  function expand() {
    const on = root.classList.toggle("kl-big");
    update();
    $("expand").title = on ? "Close expanded preview" : "Expand preview";
    $("expand").setAttribute("aria-label", $("expand").title);
  }
  $("expand").onclick = expand;
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("kl-big")) expand();
  });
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
      bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      if (id !== loadId) return;
      if (bitmap.width * bitmap.height > 48000000) throw Error("Photo exceeds 48 megapixels.");
      const scale = Math.min(1, 3072 / Math.max(bitmap.width, bitmap.height));
      const img = document.createElement("canvas");
      img.width = Math.max(1, Math.round(bitmap.width * scale));
      img.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = img.getContext("2d");
      ctx.fillStyle = "#111b26";
      ctx.fillRect(0, 0, img.width, img.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, img.width, img.height);
      photo = img;
      sourceName =
        file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]/g, "_")
          .slice(0, 60) || "photo";
      text("name", file.name + " · " + bitmap.width + " × " + bitmap.height);
      setMessage("Drag to move the sample point. Press Play to preview a loop.");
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
  $("recipe").onclick = () =>
    download(
      new Blob([JSON.stringify({ version: "photozone-kaleidoscope-v1", ...state() }, null, 2)], {
        type: "application/json",
      }),
      "kaleidoscope-recipe.json",
    );
  $("load").onclick = () => $("settings").click();
  $("settings").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 16000) throw Error();
      const st = JSON.parse(await file.text());
      if (busy) return;
      if (
        st.version !== "photozone-kaleidoscope-v1" ||
        !["1:1", "4:5", "9:16", "16:9", "3:2"].includes(st.ratio) ||
        !["10", "15", "20", "24", "30"].includes(st.fps) ||
        !Number.isFinite(st.phase) ||
        st.phase < 0 ||
        st.phase > 1
      )
        throw Error();
      st.values = validate(st.values);
      record();
      play(false);
      apply(st);
      setMessage("Loaded recipe. Your photo stays in place.");
    } catch {
      setMessage("Choose a valid PhotoZone kaleidoscope recipe.", true);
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
        if (!codec)
          throw Error("This browser cannot encode that video size. Try a smaller size, WebM or GIF.");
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
        engine.render(surface, photo, p, phase + i / n, width, height);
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
  $("download").onclick = async () => {
    if (!photo || busy) return;
    play(false);
    busy = true;
    cancel = false;
    loadId++;
    const format = $("format").value,
      video = moving();
    const lock = (value) => {
      root.querySelector(".lm-bar").inert = value;
      root.querySelector(".kl-layout").inert = value;
      $("stop").hidden = $("progress").hidden = !value || !video;
    };
    lock(true);
    $("progress").value = 0;
    const surface = document.createElement("canvas");
    try {
      setMessage("Preparing " + format.toUpperCase() + "…");
      if (video && !p.spin && !p.orbit && !p.pulse)
        throw Error("Set steps, drift or zoom pulse in Motion to animate the pattern.");
      const [w, h] = dimensions(+$("size").value, $("ratio").value);
      surface.width = w;
      surface.height = h;
      surface.getContext("2d", { willReadFrequently: format === "gif" });
      let blob;
      if (video) blob = await animation(surface, format);
      else {
        engine.render(surface, photo, p, phase, w, h);
        blob = await new Promise((resolve) => surface.toBlob(resolve, "image/" + format, 0.96));
        if (blob?.type !== "image/" + format)
          throw Error("Cannot encode that format. Try PNG or a smaller size.");
      }
      check();
      if (!blob?.size) throw Error("Empty export. Try a smaller size.");
      download(blob, sourceName + "-kaleidoscope." + (format === "jpeg" ? "jpg" : format));
      setMessage(format.toUpperCase() + " · " + w + " × " + h + " · " + Math.ceil(blob.size / 1024) + " KiB");
    } catch (e) {
      setMessage(e.message || "Export unavailable. Try another size or format.", !cancel);
    } finally {
      surface.width = surface.height = 1;
      busy = false;
      lock(false);
      update();
      summary();
    }
  };
  sizes();
  sync();
  loadPhoto(0);
})();
