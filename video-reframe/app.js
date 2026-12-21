"use strict";
(() => {
  const F = Reframe,
    M = window.ReframeMedia,
    $ = (id) => document.getElementById("vr-" + id),
    number = (id) => Number($(id).value);
  const root = new URL(".", document.currentScript.src),
    panel = document.getElementById("lm"),
    board = $("board"),
    out = $("out"),
    ctx = board.getContext("2d"),
    result = out.getContext("2d");
  const msg = (text, bad = false) => {
    $("status").textContent = text;
    $("status").classList.toggle("bad", bad);
  };
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const formats = panel.querySelectorAll("[data-aspect]");
  let current,
    model,
    history = [],
    future = [],
    busy = false,
    drag = null,
    job = null,
    view = "both",
    anim = 0;
  const dimensions = () => F.size(model.ratio, number("size"));
  const at = (t) => F.pose(model.keys, model.fixed, t, model.ease);
  const pose = () => at(current.time);
  function cropAt(t, w, h) {
    const [a, b] = dimensions();
    return F.crop(w, h, a / b, at(t));
  }
  function controls() {
    const s = current,
      locked = busy || !s?.ready;
    for (const e of panel.querySelectorAll("#vr-work :is(button,input,select)")) e.disabled = locked;
    $("open").disabled = $("example").disabled = busy;
    $("reset").disabled = locked;
    $("clear").disabled = busy || !s;
    $("undo").disabled = locked || !history.length;
    $("redo").disabled = locked || !future.length;
    $("cancel").hidden = $("progress").hidden = !busy && !s?.loading;
    $("cancel").disabled = false;
    if (locked) return;
    const n = model.keys.length;
    $("audio").disabled = $("mute").disabled = !s.audio;
    $("mute").textContent = s.audio ? (s.video.muted ? "Unmute" : "Mute") : "No audio";
    $("prev").disabled = $("next").disabled = $("clearKeys").disabled = !n;
    $("hint").textContent = n
      ? "Drag at another time to add a keyframe. Click a time below the preview to edit that point."
      : "Drag for a fixed crop. Add a keyframe to start moving the crop over time.";
    $("ease").value = model.ease;
    $("download").textContent = "Download " + $("format").value.toUpperCase();

    $("state").textContent = dimensions().join(" × ") + " px";
    $("summary").textContent =
      (model.end - model.start).toFixed(3) +
      " s · " +
      dimensions().join(" × ") +
      " px · " +
      ($("audio").value === "keep" ? "With audio" : "Silent");
    for (const e of formats) e.setAttribute("aria-pressed", e.dataset.aspect === model.ratio);
    for (const id of ["both", "source", "result"]) $(id).setAttribute("aria-pressed", id === view);
    $("stage").dataset.view = view;
  }
  function refresh() {
    const s = current;
    if (!s?.ready) return;
    // Only model edits populate the trim fields. A seek can finish while the user is typing.
    $("start").value = model.start;
    $("end").value = model.end;
    const percent = (t) => (100 * t) / s.duration + "%";
    $("region").style.left = percent(model.start);
    $("region").style.right = percent(s.duration - model.end);
    $("chips").replaceChildren();
    $("pins").replaceChildren();
    for (const k of model.keys) {
      const pin = document.createElement("i");
      pin.style.left = percent(k.t);
      $("pins").append(pin);
      const b = document.createElement("button");
      b.textContent = "◆ " + k.t.toFixed(3) + " s";
      b.title = "Jump to keyframe · " + Math.round(k.z * 100) + "% zoom";
      b.dataset.time = k.t;
      b.onclick = () => seek(k.t);
      $("chips").append(b);
    }
    $("chips").hidden = !model.keys.length;
    controls();
    paint();
  }
  function paint() {
    const s = current;
    if (!s?.ready || s.video.readyState < 2) return;
    const v = s.video,
      w = board.width,
      h = board.height,
      r = cropAt(s.time, w, h);
    const [ow, oh] = dimensions(),
      k = Math.min(1, 800 / Math.max(ow, oh));
    if (out.width !== Math.round(ow * k) || out.height !== Math.round(oh * k)) {
      out.width = Math.max(1, Math.round(ow * k));
      out.height = Math.max(1, Math.round(oh * k));
    }
    const actual = cropAt(s.time, s.w, s.h);
    result.drawImage(v, actual.x, actual.y, actual.width, actual.height, 0, 0, out.width, out.height);
    ctx.drawImage(v, 0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.rect(r.x, r.y, r.width, r.height);
    ctx.fillStyle = "rgba(7,15,28,.62)";
    ctx.fill("evenodd");
    const unit = Math.max(w, h) / 640;
    ctx.strokeStyle = "#64ffcb";
    ctx.lineWidth = 2 * unit;
    ctx.strokeRect(r.x, r.y, r.width, r.height);
    ctx.lineWidth = unit;
    ctx.strokeStyle = "#ffffffc2";
    const guide = $("guide").value;
    if (guide === "safe") {
      ctx.setLineDash([5 * unit, 4 * unit]);
      ctx.strokeRect(r.x + r.width * 0.1, r.y + r.height * 0.1, r.width * 0.8, r.height * 0.8);
    } else
      for (const a of guide === "thirds" ? [1 / 3, 2 / 3] : guide === "center" ? [0.5] : []) {
        ctx.beginPath();
        ctx.moveTo(r.x + r.width * a, r.y);
        ctx.lineTo(r.x + r.width * a, r.y + r.height);
        ctx.moveTo(r.x, r.y + r.height * a);
        ctx.lineTo(r.x + r.width, r.y + r.height * a);
        ctx.stroke();
      }
    ctx.restore();
    $("clock").textContent = F.clock(s.time);
    $("scrub").value = s.time;
    $("needle").style.left = "calc(" + (100 * s.time) / s.duration + "% - 1px)";
    $("play").textContent = v.paused ? "Play" : "Pause";
    const here = model.keys.some((k) => k.t === s.time);
    $("key").textContent = here ? "Remove keyframe" : "+ Keyframe";
    for (const e of $("chips").children) e.setAttribute("aria-pressed", Number(e.dataset.time) === s.time);
    const p = pose();
    for (const [id, value] of [
      ["x", r.cx],
      ["y", r.cy],
      ["zoom", p.z],
    ]) {
      const val = Math.round(value * 1000) / 10;
      $(id).value = val;
      $(id + "Val").textContent = val + "%";
    }
    $("x").disabled = busy || r.width >= w - 0.01;
    $("y").disabled = busy || r.height >= h - 0.01;
  }
  function stop() {
    cancelAnimationFrame(anim);
    current?.video?.pause();
    $("play").textContent = "Play";
  }
  function seek(t) {
    const s = current;
    if (!s?.ready || busy) return;
    stop();
    s.time = F.clamp(F.ms(t), 0, s.duration);
    s.video.currentTime = s.time;
    $("clock").textContent = F.clock(s.time);
    $("scrub").value = s.time;
    paint();
  }
  function play() {
    const s = current,
      v = s.video;
    if (!v.paused) return stop();
    if (s.time >= model.end - 0.002 || s.time < model.start) seek(model.start);
    function tick() {
      if (current !== s || v.paused) return;
      if (v.currentTime >= model.end) {
        seek(model.end);
        return;
      }
      s.time = F.ms(v.currentTime);
      paint();
      anim = requestAnimationFrame(tick);
    }
    v.play()
      .then(() => {
        if (s === current) {
          cancelAnimationFrame(anim);
          tick();
        }
      })
      .catch((e) => {
        if (s === current && e.name !== "AbortError")
          msg("Playback unavailable. Try a compatible MP4 or WebM.", true);
      });
  }
  function remember() {
    const prev = JSON.stringify(model);
    if (history.at(-1) !== prev) history.push(prev);
    if (history.length > 100) history.shift();
    future = [];
    controls();
  }
  function revert(from, to) {
    if (!from.length) return;
    stop();
    to.push(JSON.stringify(model));
    model = JSON.parse(from.pop());
    refresh();
  }
  function setPose(p) {
    const s = current,
      [a, b] = dimensions();
    const r = F.crop(s.w, s.h, a / b, p);
    const position = { x: r.cx, y: r.cy, z: p.z };
    if (model.keys.length) model.keys = F.put(model.keys, s.time, position);
    else model.fixed = position;
    refresh();
  }
  function reset(demo = false) {
    const s = current;
    history = [];
    future = [];
    drag = null;
    view = "both";
    $("size").value = "1920";
    $("format").value = "mp4";
    $("quality").value = "2";
    $("guide").value = "thirds";
    $("audio").value = s.audio ? "keep" : "mute";
    model = {
      ratio: "9:16",
      fixed: { x: 0.5, y: 0.5, z: 1 },
      keys: [],
      ease: "smooth",
      start: 0,
      end: Math.min(60, s.duration),
    };
    if (demo) {
      model.keys = [
        { t: 0, x: 0.23, y: 0.5, z: 1 },
        { t: 2.5, x: 0.5, y: 0.39, z: 1.3 },
        { t: 5, x: 0.77, y: 0.5, z: 1 },
      ];
      model.ease = "linear";
    }
    seek(0);
    refresh();
  }
  function close() {
    stop();
    const s = current;
    current = null;
    if (s) {
      s.controller.abort();
      s.input?.dispose();
      if (s.video) {
        s.video.removeAttribute("src");
        s.video.load();
      }
      if (s.url) URL.revokeObjectURL(s.url);
    }
    history = [];
    future = [];
    drag = null;
    board.width = 16;
    board.height = 9;
    out.width = 9;
    out.height = 16;
    $("strip").width = 1200;
    $("chips").replaceChildren();
    $("pins").replaceChildren();
    $("name").textContent = "Drop a clip here";
    $("state").textContent = "Output";
    $("clock").textContent = "00:00:00.000";
    $("spec").textContent = $("summary").textContent = "";
    $("scrub").value = 0;
    $("needle").style.left = $("region").style.left = $("region").style.right = "0";
    $("start").value = $("end").value = 0;
    msg("Open or drop a video to begin.");
    controls();
  }
  async function film(s) {
    const g = $("strip").getContext("2d");
    try {
      const sink = new M.VideoSampleSink(s.track);
      const times = Array.from({ length: 12 }, (_, i) => (s.duration * (i + 0.5)) / 12);
      let i = 0;
      for await (const f of sink.samplesAtTimestamps(times)) {
        if (s !== current) {
          f?.close();
          return;
        }
        if (f)
          try {
            const k = Math.max(100 / s.w, 68 / s.h);
            g.save();
            g.beginPath();
            g.rect(i * 100, 0, 100, 68);
            g.clip();
            f.draw(g, i * 100 + (100 - s.w * k) / 2, (68 - s.h * k) / 2, s.w * k, s.h * k);
          } finally {
            g.restore();
            f.close();
          }
        i++;
      }
    } catch {
      /* Native preview remains available without thumbnails. */
    }
  }
  async function open(file) {
    if (busy) return;
    close();
    const demo = !file,
      s = (current = { loading: true, controller: new AbortController(), time: 0 });
    $("progress").removeAttribute("value");
    $("name").textContent = file?.name || "Balloon example";
    msg("Reading video…");
    controls();
    try {
      if (!M || !window.VideoDecoder) throw Error("Use Chrome or Edge over HTTPS with WebCodecs enabled.");
      if (demo) {
        const r = await fetch(new URL("balloons.webm", root), { signal: s.controller.signal });
        if (!r.ok) throw Error("Example unavailable.");
        file = new File([await r.blob()], "Moraine Lake.webm", { type: "video/webm" });
      }
      if (s !== current) return;
      const input = (s.input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(file) }));
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) throw Error("No supported video track.");
      const w = await track.getDisplayWidth(),
        h = await track.getDisplayHeight(),
        audio = await input.getPrimaryAudioTrack();
      if (s !== current) return;
      if (!w || !h || w * h > 12000000 || Math.max(w, h) > 8192)
        throw Error("Choose footage up to 12 MP and 8192 px per side.");
      const v = (s.video = document.createElement("video"));
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error("Video preview timed out.")), 20000);
        const done = (fn) => {
          clearTimeout(timeout);
          v.onloadeddata = v.onerror = null;
          fn();
        };
        v.onloadeddata = () => done(resolve);
        v.onerror = () => done(() => reject(Error("This browser cannot play the video.")));
        s.controller.signal.addEventListener("abort", () => done(() => reject(Error("Canceled."))), {
          once: true,
        });
        v.src = s.url = URL.createObjectURL(file);
      });
      if (s !== current) return;
      const duration = F.ms(v.duration);
      if (!Number.isFinite(duration) || duration < 0.1)
        throw Error("Choose a seekable clip at least 0.1 s long.");
      Object.assign(s, {
        ready: true,
        file,
        track,
        w: v.videoWidth,
        h: v.videoHeight,
        duration,
        audio,
        loading: false,
      });
      const scale = Math.min(1, 1280 / Math.max(s.w, s.h));
      board.width = Math.round(s.w * scale);
      board.height = Math.round(s.h * scale);
      $("start").max = $("end").max = $("scrub").max = duration;
      $("name").textContent = file.name;
      $("spec").textContent = s.w + " × " + s.h + " px · " + F.clock(duration);
      v.onseeked = () => {
        if (current === s) paint();
      };
      v.onended = () => {
        if (current === s) {
          stop();
          s.time = duration;
          paint();
        }
      };
      reset(demo);
      msg(
        demo
          ? "Press Play to follow the balloon. Drag the crop to change its path."
          : duration > 60
            ? "First 60 seconds selected. Set the in and out points for another interval."
            : "Drag the frame to place your subject.",
      );
      film(s);
    } catch (e) {
      if (s === current) {
        close();
        msg(e.message + " Try another local video.", true);
      }
    }
  }
  function pointer(e) {
    const r = board.getBoundingClientRect(),
      k = Math.min(r.width / board.width, r.height / board.height);
    return {
      x: 0.5 + (e.clientX - r.left - r.width / 2) / (board.width * k),
      y: 0.5 + (e.clientY - r.top - r.height / 2) / (board.height * k),
    };
  }
  board.onpointerdown = (e) => {
    if (!current?.ready || busy || e.button !== 0 || drag) return;
    const p = pointer(e);
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
    stop();
    remember();
    board.setPointerCapture(e.pointerId);
    const r = cropAt(current.time, board.width, board.height);
    const inside =
      Math.abs(p.x - r.cx) < r.width / board.width / 2 && Math.abs(p.y - r.cy) < r.height / board.height / 2;
    drag = { id: e.pointerId, x: inside ? r.cx - p.x : 0, y: inside ? r.cy - p.y : 0, z: pose().z };
    if (!inside) setPose({ ...p, z: drag.z });
  };
  board.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const p = pointer(e);
    setPose({ x: p.x + drag.x, y: p.y + drag.y, z: drag.z });
  };
  board.onlostpointercapture = () => {
    drag = null;
  };
  board.onkeydown = (e) => {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!delta || !current?.ready || busy) return;
    e.preventDefault();
    stop();
    remember();
    const r = cropAt(current.time, current.w, current.h),
      step = e.shiftKey ? 20 : 1;
    setPose({ x: r.cx + (delta[0] * step) / current.w, y: r.cy + (delta[1] * step) / current.h, z: pose().z });
  };
  for (const id of ["x", "y", "zoom"]) {
    const input = $(id);
    input.oninput = () => {
      stop();
      if (!input.dataset.editing) {
        remember();
        input.dataset.editing = "1";
      }
      const a = pose();
      setPose({ x: a.x, y: a.y, z: a.z, [id === "zoom" ? "z" : id]: number(id) / 100 });
    };
    input.onchange = input.onblur = () => delete input.dataset.editing;
  }
  $("center").onclick = () => {
    stop();
    remember();
    setPose({ x: 0.5, y: 0.5, z: pose().z });
  };
  $("clearKeys").onclick = () => {
    stop();
    remember();
    model.fixed = { ...pose() };
    model.keys = [];
    refresh();
  };
  $("key").onclick = () => {
    stop();
    remember();
    const t = current.time,
      p = pose();
    if (model.keys.some((k) => k.t === t)) {
      model.keys = model.keys.filter((k) => k.t !== t);
      if (!model.keys.length) model.fixed = { ...p };
    } else model.keys = F.put(model.keys, t, p);
    refresh();
  };
  $("prev").onclick = () =>
    seek([...model.keys].reverse().find((k) => k.t < current.time)?.t ?? model.keys.at(-1).t);
  $("next").onclick = () => seek(model.keys.find((k) => k.t > current.time)?.t ?? model.keys[0].t);
  $("play").onclick = play;
  $("mute").onclick = () => {
    current.video.muted = !current.video.muted;
    controls();
  };
  $("scrub").oninput = () => seek(number("scrub"));
  $("guide").onchange = paint;
  $("ease").onchange = () => {
    const ease = $("ease").value;
    remember();
    model.ease = ease;
    refresh();
  };
  for (const b of formats)
    b.onclick = () => {
      remember();
      model.ratio = b.dataset.aspect;
      refresh();
    };
  for (const id of ["both", "source", "result"])
    $(id).onclick = () => {
      view = id;
      controls();
      paint();
    };
  function trim(a, b) {
    try {
      const change = F.trim(F.ms(a), F.ms(b), current.duration);
      stop();
      remember();
      Object.assign(model, change);
      refresh();
      if (current.time < a || current.time > b) seek(a);
      msg(b - a > 60 ? "Select 60 seconds or less to export." : "Video interval updated.", b - a > 60);
    } catch (e) {
      refresh();
      msg(e.message, true);
    }
  }
  $("start").onchange = () => trim($("start").valueAsNumber, model.end);
  $("end").onchange = () => trim(model.start, $("end").valueAsNumber);
  $("in").onclick = () =>
    trim(current.time, model.end > current.time ? model.end : Math.min(current.duration, current.time + 60));
  $("finish").onclick = () =>
    trim(model.start < current.time ? model.start : Math.max(0, current.time - 60), current.time);
  $("all").onclick = () => trim(0, current.duration);
  $("undo").onclick = () => revert(history, future);
  $("redo").onclick = () => revert(future, history);
  $("size").onchange =
    $("format").onchange =
    $("audio").onchange =
      () => {
        controls();
        paint();
      };
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function filename(extension) {
    const stem =
      current.file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[^\p{L}\p{N}_-]/gu, "_")
        .slice(0, 75) || "video";
    return stem + "-" + model.ratio.replace(":", "x") + "." + extension;
  }
  async function snapshot() {
    const s = current;
    stop();
    if (s.video.seeking || s.video.readyState < 2) return msg("Wait for the frame to finish seeking.", true);
    const [w, h] = dimensions(),
      r = cropAt(s.time, s.w, s.h),
      c = canvas(w, h);
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(s.video, r.x, r.y, r.width, r.height, 0, 0, w, h);
    const name = filename("png");
    const blob = await new Promise((resolve) => c.toBlob(resolve));
    if (s !== current) return;
    if (!blob) return msg("Still export failed. Reduce the output dimensions.", true);
    download(blob, name);
    msg("Saved a " + w + " × " + h + " PNG without guides.");
  }
  async function save(cloud) {
    const s = current;
    if (!s?.ready || busy || drag) return;
    const { start, end } = model,
      duration = end - start;
    if (duration > 60.000001) return msg("Choose an interval up to 60 seconds for export.", true);
    stop();
    busy = true;
    const task = (job = { canceled: false });
    const [w, h] = dimensions(),
      format = $("format").value,
      mp4 = format === "mp4",
      audio = !!s.audio && $("audio").value === "keep";
    const bitrate = Math.round(F.clamp(w * h * [0, 2, 5, 9][number("quality")], 500000, 20000000));
    $("progress").max = 1;
    $("progress").value = 0;
    controls();
    msg("Checking video and audio support…");
    try {
      const output = new M.Output({
        target: new M.BufferTarget(),
        format: mp4 ? new M.Mp4OutputFormat({ fastStart: "in-memory" }) : new M.WebMOutputFormat(),
      });
      const c = canvas(w, h),
        g = c.getContext("2d", { alpha: false });
      g.imageSmoothingQuality = "high";
      let rendered = 0;
      const conversion = (task.conversion = await M.Conversion.init({
        input: s.input,
        output,
        tracks: "primary",
        trim: { start, end },
        tags: {},
        showWarnings: false,
        video: {
          codec: mp4 ? "avc" : "vp8",
          bitrate,
          allowTransformationMetadata: false,
          processedWidth: w,
          processedHeight: h,
          process(sample) {
            // Conversion passes trim-relative timestamps. The path is in source seconds.
            const r = cropAt(start + sample.timestamp, sample.displayWidth, sample.displayHeight);
            sample.draw(g, r.x, r.y, r.width, r.height, 0, 0, w, h);
            if (g.isContextLost?.()) throw Error("Graphics memory exhausted. Choose a smaller size.");
            rendered++;
            return c;
          },
        },
        audio: audio ? { codec: mp4 ? "aac" : "opus" } : { discard: true },
      }));
      if (task.canceled) return;
      if (!conversion.utilizedTracks.some((t) => t.type === "video"))
        throw Error("Cannot encode this video. Try another format or a smaller size.");
      if (audio && !conversion.utilizedTracks.some((t) => t.type === "audio"))
        throw Error(
          "Cannot preserve the audio in this format. Try a different format or choose Mute under Sound.",
        );
      if (!conversion.isValid) throw Error("Unsupported conversion. Try another format.");
      conversion.onProgress = (p) => {
        $("progress").value = p;
        msg("Rendering " + format.toUpperCase() + " · " + Math.round(p * 100) + "%");
      };
      await conversion.execute();
      if (task.canceled) return;
      if (!rendered || !output.target.buffer?.byteLength)
        throw Error("No video frames encoded. Try another interval.");
      const blob = new Blob([output.target.buffer], { type: "video/" + format }),
        name = filename(format);
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a copy instead.");
        $("cancel").hidden = true;
        await window.PZCCloudSave.save([{ blob, name }], { folder: "Tools/Video Reframes" });
        msg("Check the Cloud dialog for save status.");
      } else {
        download(blob, name);
        msg(
          "Exported " +
            w +
            " × " +
            h +
            " · " +
            (blob.size / 1048576).toFixed(2) +
            " MB" +
            (audio ? " · With audio" : " · Silent"),
        );
      }
    } catch (e) {
      if (!task.canceled) msg(e.message.slice(0, 210), true);
    } finally {
      if (task.canceled) msg("Export canceled.");
      job = null;
      busy = false;
      controls();
      paint();
    }
  }
  $("download").onclick = () => save(false);
  $("cloud").onclick = () => save(true);
  $("photo").onclick = snapshot;
  $("cancel").onclick = () => {
    if (!job) return close();
    job.canceled = true;
    if (job.conversion?.state === "executing") job.conversion.cancel().catch(() => {});
    msg("Canceling…");
  };
  $("reset").onclick = () => {
    reset();
    msg("Framing, timing and export settings reset.");
  };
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
      panel.classList.add("vr-drop");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) panel.classList.remove("vr-drop");
  });
  document.addEventListener("drop", (e) => {
    panel.classList.remove("vr-drop");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (!busy) open(e.dataTransfer.files[0]);
  });
  open();
})();
