"use strict";
(() => {
  const $ = (id) => document.getElementById("le-" + id),
    board = $("board"),
    ctx = board.getContext("2d"),
    v = $("movie"),
    base = new URL(".", document.currentScript.src);
  const R = Exposure,
    F = Exposure,
    number = (id) => Number($(id).value),
    panel = document.getElementById("lm");
  const msg = (s, bad = false) => {
    $("status").textContent = s;
    $("status").classList.toggle("bad", bad);
  };
  const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
  let current = null,
    mode = "result",
    frozen = null,
    drawing = false,
    drag = null,
    busy = false;
  const tips = {
    light: "Keep the brightest color at each pixel. Try headlights, fireworks or lightning.",
    linear: "Average in linear light to soften moving water and keep bright highlights visible.",
    mean: "Average display colors for softer motion and less visible noise on stationary scenes.",
    dark: "Keep the darkest color at each pixel. Try birds against a bright sky.",
    max: "Combine the strongest red, green and blue channels across the interval.",
  };
  const opts = () => ({
    amount: number("amount"),
    threshold: number("threshold"),
    ev: number("ev"),
    saturation: number("saturation"),
    box: frozen,
    feather: number("feather"),
  });
  const settings = () => ({
    start: number("start") - 1,
    stop: number("stop") - 1,
    mode: $("mode").value,
    limit: number("limit"),
    ref: $("ref").value,
  });
  function dims(s, size) {
    const k = size ? Math.min(1, size / Math.max(s.w, s.h)) : 1;
    return [Math.max(1, Math.round(s.w * k)), Math.max(1, Math.round(s.h * k))];
  }
  function controls() {
    const s = current,
      empty = !s?.pts,
      lock = empty || busy;
    for (const e of panel.querySelectorAll(
      "#le-tools button,#le-tools input,#le-tools select,#le-timeline button,#le-timeline input,#le-transport button",
    ))
      e.disabled = lock;
    $("clear").disabled = !s || busy;
    $("reset").disabled = lock;
    $("open").disabled = $("example").disabled = busy;
    $("download").disabled = $("cloud").disabled = lock || !s.ready;
    $("retry").hidden = lock || s.ready || s.pending;
    $("cancel").hidden = $("progress").hidden = !(s?.pending || busy);
    $("unfreeze").disabled = lock || !frozen;
    $("soften").hidden = !frozen;
    $("watch").disabled = lock || s.noPlayback;
    $("freeze").setAttribute("aria-pressed", String(drawing));
    $("hint").hidden = !drawing;
    board.classList.toggle("draw", drawing);
    $("tip").textContent = tips[$("mode").value];
    $("lossy").hidden = $("format").value === "png";
    $("download").textContent = "Download " + $("format").selectedOptions[0].textContent;
    $("resolution").textContent = empty
      ? "Exports the complete exposure."
      : dims(s, number("size")).join(" × ") + " px · Exposure only";
    for (const id of ["ev", "amount", "threshold", "feather", "saturation", "quality"])
      $(id + "Value").textContent = $(id).value + (["threshold", "ev"].includes(id) ? "" : "%");
  }
  function show(which) {
    mode = which;
    if (mode !== "watch") v.pause();
    if (mode !== "result") {
      drawing = false;
      drag = null;
    }
    for (const k of ["result", "source", "split", "watch"])
      $(k).setAttribute("aria-pressed", String(k === mode));
    $("compare").hidden = mode !== "split";
    $("cues").hidden = v.hidden = mode !== "watch";
    board.hidden = $("badge").hidden = !v.hidden;
    controls();
    draw();
  }
  function draw() {
    const s = current;
    if (mode === "watch" || !s?.image) return;
    const { image, reference } = s;
    if (board.width !== image.width || board.height !== image.height) {
      board.width = image.width;
      board.height = image.height;
    }
    ctx.putImageData(mode === "source" ? reference : image, 0, 0);
    if (mode === "split") {
      const x = Math.round((board.width * number("wipe")) / 100);
      if (x > 0) ctx.putImageData(reference, 0, 0, 0, 0, x, board.height);
      if (x > 0 && x < board.width) {
        ctx.fillStyle = "white";
        ctx.fillRect(x, 0, 2, board.height);
      }
    }
    const box = drag ? rect(drag.start, drag.end) : frozen;
    if (box && drawing) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#51ffda";
      ctx.setLineDash([7, 4]);
      ctx.strokeRect(
        box.x0 * board.width,
        box.y0 * board.height,
        (box.x1 - box.x0) * board.width,
        (box.y1 - box.y0) * board.height,
      );
    }
  }
  function finish() {
    const s = current;
    controls();
    if (!s?.data) return;
    R.compose(s.data, opts(), s.image.data);
    draw();
  }
  function reset() {
    frozen = drag = null;
    drawing = false;
    for (const id of [
      "mode",
      "limit",
      "ref",
      "amount",
      "threshold",
      "ev",
      "saturation",
      "feather",
      "quality",
      "format",
      "size",
      "wipe",
    ]) {
      const el = $(id);
      if (el.tagName === "SELECT")
        el.selectedIndex = Math.max(
          0,
          [...el.options].findIndex((o) => o.defaultSelected),
        );
      else el.value = el.defaultValue;
    }
    show("result");
    if (current?.pts) range(0, Math.min(current.pts.length - 1, 95));
  }
  function close() {
    const s = current;
    current = null;
    if (s) {
      s.controller.abort();
      clearTimeout(s.timer);
      s.input?.dispose();
      if (s.url) URL.revokeObjectURL(s.url);
    }
    v.removeAttribute("src");
    v.load();
    board.width = board.height = 1;
    $("state").textContent = "Waiting for video";
    $("name").textContent = "Drop your video here";
    for (const id of ["time", "duration", "sampling", "spec"]) $(id).textContent = "";
    for (const id of ["start", "stop", "startN", "stopN"]) $(id).value = 1;
    $("badge").textContent = "Preview";
    reset();
    msg("Open a video to begin.");
  }
  async function open(file) {
    if (busy) return;
    close();
    const s = (current = { controller: new AbortController(), pending: true, rev: 0 });
    $("progress").removeAttribute("value");
    $("name").textContent = file?.name || "City example";
    msg("Reading video…");
    controls();
    try {
      if (!window.ExposureMedia || !window.VideoDecoder)
        throw Error("Use Chrome or Edge with WebCodecs over HTTPS.");
      if (!file) {
        const r = await fetch(new URL("city.webm", base), { signal: s.controller.signal });
        if (!r.ok) throw Error("Example unavailable.");
        file = new File([await r.blob()], "City lights.webm", { type: "video/webm" });
      }
      if (current !== s) return;
      const M = ExposureMedia,
        input = (s.input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(file) }));
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode()))
        throw Error("Unsupported video. Try an H.264 MP4 or VP8 WebM.");
      const w = await track.getDisplayWidth(),
        h = await track.getDisplayHeight();
      if (current !== s) return;
      if (!w || !h || w * h > 12000000 || Math.max(w, h) > 8192)
        throw Error("Choose a video up to 12 MP per frame and 8192 px per side.");
      const times = [];
      let end = -Infinity;
      for await (const p of new M.EncodedPacketSink(track).packets(undefined, undefined, {
        metadataOnly: true,
      })) {
        if (current !== s) return;
        times.push(p.timestamp);
        end = Math.max(end, p.timestamp + (p.duration || 0));
        if (times.length > 500000) throw Error("Trim the video to 500,000 frames or fewer.");
        if (times.length % 4000 === 0) {
          msg("Indexed " + times.length.toLocaleString() + " frames…");
          await pause();
        }
      }
      if (s !== current) return;
      const pts = F.timeline(times),
        n = pts.length;
      if (n < 2) throw Error("Choose a video with two or more frames.");
      if (end <= pts[n - 1]) end = pts[n - 1] + (pts[n - 1] - pts[n - 2]);
      Object.assign(s, { file, pts, end, w, h, track });
      v.src = s.url = URL.createObjectURL(file);
      $("name").textContent = file.name;
      $("spec").textContent =
        w + " × " + h + " px · " + n.toLocaleString() + " frames · " + F.clock(end - pts[0]);
      for (const id of ["start", "startN", "stop", "stopN"]) $(id).max = n;
      reset();
    } catch (e) {
      if (s === current) {
        close();
        msg(e.message.slice(0, 160) + " Try another local video.", true);
      }
    }
  }
  function range(a, b) {
    const n = current.pts.length;
    a = R.clamp(Math.round(a), 0, n - 2);
    b = R.clamp(Math.round(b), a + 1, n - 1);
    $("start").value = $("startN").value = a + 1;
    $("stop").value = $("stopN").value = b + 1;
    queue();
  }
  function queue() {
    const s = current;
    if (!s?.pts || busy) return;
    const o = settings(),
      { start, stop, limit } = o;
    const n = stop - start + 1,
      t0 = s.pts[start],
      end = s.pts[stop + 1] ?? s.end;
    $("state").textContent = Math.min(n, limit) + " / " + n + " frames";
    $("time").textContent = F.clock(t0 - s.pts[0]) + " – " + F.clock(end - s.pts[0]);
    $("duration").textContent = (end - t0).toFixed(3) + " s";
    $("sampling").textContent = n <= limit ? "Using every frame" : "Sampled · Shorten range for denser trails";
    s.ready = false;
    s.cached = null;
    s.pending = true;
    s.rev++;
    clearTimeout(s.timer);
    $("badge").textContent = "Updating…";
    msg("Preparing exposure…");
    $("progress").value = 0;
    controls();
    const rev = s.rev;
    s.timer = setTimeout(async () => {
      if (s.running) await s.running;
      if (s !== current || rev !== s.rev) return;
      s.running = preview(s, o, rev);
    }, 140);
  }
  async function stackVideo(s, o, rev, size, verb) {
    const [width, height] = dims(s, size);
    const list = R.plan(s.pts, s.end, o.start, o.stop, o.limit);
    const chosen =
      o.ref === "first" ? o.start : o.ref === "last" ? o.stop : Math.floor((o.start + o.stop) / 2);
    // Include the exact reference even when the sample budget skips it.
    if (!list.some((p) => p.i === chosen)) {
      list.push({ i: chosen, t: s.pts[chosen] + 0.000001, weight: 0 });
      list.sort((a, b) => a.i - b.i);
    }
    const sink = new ExposureMedia.VideoSampleSink(s.track);
    // Keep readback on the same canvas path throughout a pass. Dynamic GPU to CPU
    // switches can change channel rounding and which pixels win a luminance comparison.
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    const stack = new R.Stack(width * height * 4, o.mode);
    let i = 0,
      basePixels,
      last = performance.now();
    $("progress").max = list.length;
    $("progress").value = 0;
    for await (const sample of sink.samplesAtTimestamps(list.map((p) => p.t))) {
      let a;
      const step = list[i];
      try {
        if (s !== current || s.rev !== rev) return;
        if (!sample || Math.abs(sample.timestamp - s.pts[step.i]) > 0.000002)
          throw Error("Could not verify frame " + (step.i + 1) + ". Try a shorter range or a different clip.");
        g.clearRect(0, 0, width, height);
        sample.draw(g, 0, 0, width, height);
        if (canvas.width !== width || canvas.height !== height || g.isContextLost?.())
          throw Error("Unable to read frame at this size.");
        a = g.getImageData(0, 0, width, height).data;
      } finally {
        sample?.close();
      }
      if (step.i === chosen) basePixels = a;
      if (step.weight) stack.add(a, step.weight);
      $("progress").value = ++i;
      if (performance.now() - last > 40 || i === 1) {
        msg(verb + " · " + i + " of " + list.length);
        await pause();
        last = performance.now();
        if (s !== current || s.rev !== rev) return;
      }
    }
    if (i !== list.length || !basePixels) throw Error("Incomplete video decode. Try a shorter interval.");
    return { width, height, base: basePixels, stack: stack.finish(), chosen };
  }
  async function preview(s, o, rev) {
    try {
      const data = await stackVideo(s, o, rev, 960, "Blending");
      if (s !== current || rev !== s.rev || !data) return;
      s.data = data;
      s.reference = new ImageData(data.base, data.width, data.height);
      s.image = new ImageData(data.width, data.height);
      finish();
      s.ready = true;
      $("badge").textContent = "Preview · " + data.width + " × " + data.height;
      msg("Exposure ready. Still frame " + (data.chosen + 1) + " · Drag the interval sliders to refine.");
    } catch (e) {
      if (s === current && rev === s.rev) {
        $("badge").textContent = "Preview unavailable";
        msg(e.message, true);
      }
    } finally {
      if (s === current && rev === s.rev) {
        s.pending = false;
        controls();
      }
    }
  }
  async function save(cloud) {
    const s = current;
    if (!s?.ready || busy) return;
    busy = true;
    const rev = ++s.rev;
    const type = $("format").value,
      mime = "image/" + type,
      quality = number("quality") / 100,
      size = number("size"),
      o = settings(),
      style = opts();
    const [w, h] = dims(s, size);
    controls();
    msg("Rendering " + w + " × " + h + "…");
    const c = document.createElement("canvas");
    try {
      if (s.cached && (s.cached.width !== w || s.cached.height !== h)) s.cached = null;
      const data =
        w === s.data.width && h === s.data.height
          ? s.data
          : s.cached || (await stackVideo(s, o, rev, size, "Rendering"));
      if (s.rev !== rev || !data) return;
      if (w * h <= 3000000) s.cached = data;
      c.width = w;
      c.height = h;
      const g = c.getContext("2d");
      g.putImageData(new ImageData(R.compose(data, style), w, h), 0, 0);
      if (g.isContextLost?.()) throw Error("Try a smaller export size.");
      msg("Encoding " + type.toUpperCase() + "…");
      const blob = await new Promise((r) => c.toBlob(r, mime, quality));
      if (s.rev !== rev) return;
      if (!blob || blob.type !== mime) throw Error("Encoding failed. Try PNG or reduce the size.");
      const stem =
        s.file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[^\p{L}\p{N}_-]/gu, "_")
          .slice(0, 72) || "clip";
      const name =
        stem +
        "-" +
        o.mode +
        "-" +
        (o.start + 1) +
        "-" +
        (o.stop + 1) +
        "." +
        (type === "jpeg" ? "jpg" : type);
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a local copy instead.");
        $("cancel").hidden = true;
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Long Exposures" });
        msg("Check the Cloud dialog for your save status.");
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        msg("Exported " + w + " × " + h + " · " + (blob.size / 1048576).toFixed(2) + " MB");
      }
    } catch (e) {
      if (rev === s.rev) msg(e.message, true);
    } finally {
      c.width = c.height = 1;
      busy = false;
      controls();
    }
  }
  $("cancel").onclick = () => {
    const s = current;
    if (!s?.pts) return close();
    s.rev++;
    s.pending = false;
    clearTimeout(s.timer);
    if (!busy) $("badge").textContent = "Preview paused";
    msg(busy ? "Export canceled." : "Preview canceled. Change the interval or retry.");
    controls();
  };
  $("retry").onclick = queue;
  for (const id of ["start", "stop"]) {
    const set = (value) => {
      const { start, stop } = settings();
      if (id === "start") range(Math.min(value - 1, stop - 1), stop);
      else range(start, Math.max(value - 1, start + 1));
    };
    $(id).oninput = () => set(number(id));
    $(id + "N").onchange = () => set(number(id + "N") || number(id));
  }
  $("all").onclick = () => range(0, current.pts.length - 1);
  $("watch").onclick = () => show(mode === "watch" ? "result" : "watch");
  v.onerror = () => {
    if (current?.pts && v.hasAttribute("src")) {
      current.noPlayback = true;
      show("result");
      msg("Clip playback unavailable. Use the frame sliders.");
    }
  };
  for (const id of ["in", "out"])
    $(id).onclick = () => {
      v.pause();
      const i = F.locate(current.pts, v.currentTime + 0.000001);
      const { start, stop } = settings();
      if (id === "in") range(i, Math.max(i + 1, stop));
      else range(Math.min(start, i - 1), i);
    };
  for (const k of ["source", "split", "result"]) $(k).onclick = () => show(k);
  for (const id of ["mode", "limit", "ref"]) $(id).onchange = queue;
  for (const id of ["ev", "threshold", "amount", "saturation", "feather"]) $(id).oninput = finish;
  $("wipe").oninput = draw;
  $("size").onchange = $("format").onchange = $("quality").oninput = controls;
  $("download").onclick = () => save(false);
  $("cloud").onclick = () => save(true);
  $("freeze").onclick = () => {
    const on = !drawing;
    show("result");
    drawing = on;
    drag = null;
    controls();
    draw();
  };
  $("unfreeze").onclick = () => {
    frozen = drag = null;
    drawing = false;
    finish();
  };
  function rect(a, b) {
    return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
  }
  function coord(e) {
    const r = board.getBoundingClientRect(),
      scale = Math.min(r.width / board.width, r.height / board.height);
    return {
      x: R.clamp((e.clientX - r.left - r.width / 2) / (board.width * scale) + 0.5, 0, 1),
      y: R.clamp((e.clientY - r.top - r.height / 2) / (board.height * scale) + 0.5, 0, 1),
    };
  }
  board.onpointerdown = (e) => {
    if (!drawing || busy || !current?.ready || e.button !== 0) return;
    board.setPointerCapture(e.pointerId);
    drag = { start: coord(e), end: coord(e) };
  };
  board.onpointermove = (e) => {
    if (drag) {
      drag.end = coord(e);
      draw();
    }
  };
  board.onpointercancel = () => {
    drag = null;
    draw();
  };
  board.onpointerup = (e) => {
    if (!drag) return;
    const box = rect(drag.start, coord(e));
    drag = null;
    if (box.x1 - box.x0 > 0.005 && box.y1 - box.y0 > 0.005) {
      frozen = box;
      drawing = false;
    }
    finish();
  };
  $("reset").onclick = reset;
  $("clear").onclick = close;
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) open(f);
  };
  $("example").onclick = () => open();
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      panel.classList.add("le-drop");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) panel.classList.remove("le-drop");
  });
  document.addEventListener("drop", (e) => {
    panel.classList.remove("le-drop");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (!busy) open(e.dataTransfer.files[0]);
  });
  open();
})();
