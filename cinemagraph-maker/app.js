"use strict";
(() => {
  const $ = (id) => document.getElementById("cg-" + id),
    panel = document.getElementById("lm"),
    board = $("board"),
    ctx = board.getContext("2d"),
    base = new URL(".", document.currentScript.src);
  const F = Cinemagraph,
    number = (id) => Number($(id).value),
    pause = () => new Promise((r) => setTimeout(r, 0));
  const msg = (s, bad = false) => {
    $("status").textContent = s;
    $("status").classList.toggle("bad", bad);
  };
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let current = null,
    busy = false,
    playing = false,
    view = "result",
    shape = "brush",
    erase = false,
    stroke = null,
    history = [],
    future = [],
    index = 0,
    anim = 0,
    epoch = 0;
  const fps = () => number("fps") * number("speed");
  function dimensions() {
    const cap = $("format").value === "gif" ? 640 : 1920;
    return F.size(current.w, current.h, Math.min(cap, number("size")));
  }
  function controls() {
    const s = current,
      lock = !s?.ready || busy;
    for (const e of panel.querySelectorAll("#cg-work :is(button,input,select)")) e.disabled = lock;
    $("open").disabled = $("example").disabled = busy;
    $("clear").disabled = !s || busy;
    $("reset").disabled = !s?.pts || busy;
    for (const id of ["start", "duration", "fps"]) $(id).disabled = !s?.pts || busy;
    $("progress").hidden = $("cancel").hidden = !busy && !s?.pending;
    $("cancel").disabled = false;
    $("retry").hidden = !s?.pts || s.pending || s.ready;
    $("retry").disabled = false;
    $("undo").disabled = lock || !history.length;
    $("redo").disabled = lock || !future.length;
    $("radius").disabled = lock || shape !== "brush";
    $("download").disabled = $("cloud").disabled = lock || !s.hasMask;
    $("download").textContent = "Download " + $("format").value.toUpperCase();
    $("fadeBox").hidden = $("mode").value !== "fade";
    for (const id of ["brush", "rect", "oval", "result", "mask", "source", "add", "erase"])
      $(id).setAttribute(
        "aria-pressed",
        String(id === shape || id === view || id === (erase ? "erase" : "add")),
      );
    for (const id of ["radius", "feather", "fade", "start", "duration"])
      $(id + "Val").textContent = $(id).value + (id === "start" || id === "duration" ? " s" : "%");
    $("play").textContent = playing ? "Pause" : "Play";
    $("badge").textContent = s?.pending
      ? "Preparing…"
      : view === "mask"
        ? "Green moves"
        : view === "source"
          ? "Original"
          : "Loop preview";
    $("resolution").textContent =
      s?.steps && s.ready
        ? dimensions().join(" × ") +
          " px · " +
          (s.steps.length / fps()).toFixed(2) +
          " s · Silent" +
          ($("format").value === "gif" ? " · 640 px max" : "")
        : "Silent animation";
    $("hint").textContent = !s?.hasMask
      ? "Paint over the part you want to move. The still frame fills the rest."
      : "Drag to edit. Motion mask shows the moving areas in green.";
    $("size")
      .querySelectorAll("option")
      .forEach((o) => (o.disabled = $("format").value === "gif" && +o.value > 640));
  }
  function stop() {
    cancelAnimationFrame(anim);
    playing = false;
    $("play").textContent = "Play";
  }
  function startPlay() {
    stop();
    if (!current?.ready || busy) return;
    playing = true;
    epoch = performance.now() - (index * 1000) / fps();
    $("play").textContent = "Pause";
    function tick(t) {
      if (!playing) return;
      const k = Math.floor((Math.max(0, t - epoch) * fps()) / 1000) % current.steps.length;
      if (k !== index) {
        index = k;
        draw();
      }
      anim = requestAnimationFrame(tick);
    }
    anim = requestAnimationFrame(tick);
  }
  function close() {
    const s = current;
    current = null;
    if (s) {
      s.controller.abort();
      clearTimeout(s.timer);
      s.input?.dispose();
    }
    stop();
    stroke = null;
    history = [];
    future = [];
    board.width = board.height = 1;
    $("strip").width = 1000;
    $("needle").style.left = "0";
    $("name").textContent = "Drop your clip here";
    $("spec").textContent = $("still").textContent = $("clock").textContent = "";
    $("state").textContent = "Waiting for video";
    $("cursor").hidden = true;
    msg("Open a video to begin.");
    controls();
  }
  function reset() {
    const s = current;
    stop();
    index = 0;
    view = "result";
    shape = "brush";
    erase = false;
    stroke = null;
    future = [];
    history = s.demo
      ? [
          {
            kind: "oval",
            points: [
              [99 / 1152, 62 / 648],
              [623 / 1152, 586 / 648],
            ],
          },
        ]
      : [];
    for (const el of panel.querySelectorAll("select"))
      el.selectedIndex = Math.max(
        0,
        [...el.options].findIndex((o) => o.defaultSelected),
      );
    for (const id of ["radius", "feather", "fade", "start", "duration"]) $(id).value = $(id).defaultValue;
    $("start").max = Math.max(0, Math.floor((s.span - 0.1) * 100) / 100);
    $("start").value = 0;
    $("duration").max = Math.min(6, s.span);
    $("duration").value = Math.min(3, s.span);
    queue();
  }
  async function open(file) {
    if (busy) return;
    close();
    const s = (current = { controller: new AbortController(), pending: true, rev: 0, demo: !file });
    $("progress").removeAttribute("value");
    $("name").textContent = file?.name || "Turntable";
    msg("Reading video…");
    controls();
    try {
      if (!window.CinemaMedia || !window.VideoDecoder)
        throw Error("Use Chrome or Edge with WebCodecs over HTTPS.");
      if (!file) {
        const r = await fetch(new URL("turntable.webm", base), { signal: s.controller.signal });
        if (!r.ok) throw Error("Example unavailable.");
        file = new File([await r.blob()], "Turntable.webm", { type: "video/webm" });
      }
      if (current !== s) return;
      const M = CinemaMedia,
        input = (s.input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(file) }));
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) throw Error("Unsupported video. Try an H.264 MP4 or VP8 WebM.");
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
      s.span = end - pts[0];
      if (s.span < 0.1) throw Error("Choose a clip at least 0.1 s long.");
      $("name").textContent = file.name;
      $("spec").textContent =
        w + " × " + h + " px · " + n.toLocaleString() + " frames · " + F.clock(end - pts[0]);

      reset();
    } catch (e) {
      if (s === current) {
        close();
        msg(e.message.slice(0, 160) + " Try another local video.", true);
      }
    }
  }

  function check(s, rev) {
    if (s !== current || s.rev !== rev) throw new DOMException("Canceled", "AbortError");
  }
  async function frames(s, ids, w, h, rev, progress = false) {
    const keys = [...new Set(ids)].sort((a, b) => a - b);
    const sink = new CinemaMedia.VideoSampleSink(s.track);
    const map = new Map();
    // Always request just inside the presentation interval and verify every returned sample.
    const ts = keys.map((i) => s.pts[i] + Math.min(0.0001, ((s.pts[i + 1] ?? s.end) - s.pts[i]) / 4));
    for await (const sample of sink.samplesAtTimestamps(ts)) {
      try {
        check(s, rev);
        const i = keys[map.size];
        if (!sample || Math.abs(sample.timestamp - s.pts[i]) > 0.000002)
          throw Error("Could not verify frame " + (i + 1) + ". Try a different range.");
        const c = canvas(w, h),
          g = c.getContext("2d", { alpha: false });
        sample.draw(g, 0, 0, w, h);
        if (g.isContextLost?.()) throw Error("Graphics memory exhausted. Reduce the clip size.");
        map.set(i, c);
        if (progress) $("progress").value = map.size / keys.length;
      } finally {
        sample?.close();
      }
      if (map.size % 8 === 0) await pause();
    }
    if (map.size !== keys.length) throw Error("The decoder returned an incomplete clip.");
    return map;
  }
  function queue() {
    const s = current;
    if (!s?.pts || busy) return;
    stop();
    stroke = null;
    s.ready = false;
    s.pending = true;
    index = 0;
    s.cache = null;
    s.steps = null;
    $("duration").max = Math.min(6, s.span - number("start"));
    clearTimeout(s.timer);
    const rev = ++s.rev;
    $("state").textContent = "Preparing frames";
    $("progress").max = 1;
    $("progress").value = 0;
    msg("Decoding the selected interval…");
    controls();
    s.timer = setTimeout(async () => {
      if (s.running) await s.running;
      if (s !== current || s.rev !== rev) return;
      s.running = prepare(s, rev);
    }, 160);
  }
  async function prepare(s, rev) {
    try {
      const ids = F.sample(s.pts, s.end, number("start"), number("duration"), number("fps"));
      const count = new Set(ids).size;
      const edge = Math.min(900, Math.sqrt(22000000 / count / (s.w * s.h)) * Math.max(s.w, s.h));
      const [w, h] = F.size(s.w, s.h, edge);
      const cache = await frames(s, ids, w, h, rev, true);
      check(s, rev);
      Object.assign(s, { ids, cache, steps: null, ref: ids[0], ready: true, layer: canvas(w, h) });
      board.width = w;
      board.height = h;
      remakeMask();
      plan();
      msg(
        s.demo
          ? "The record spins while the level meters stay frozen. Compare Original."
          : "Paint motion on the still or choose Move all.",
      );
      if (!reduced.matches) startPlay();
    } catch (e) {
      if (s === current && rev === s.rev) {
        s.ready = false;
        msg(e.message, true);
      }
    } finally {
      if (s === current && rev === s.rev) {
        s.pending = false;
        controls();
      }
    }
  }
  function plan() {
    const s = current,
      run = playing;
    if (!s?.ready) return;
    stop();
    s.steps = F.sequence(s.ids.length, $("mode").value, number("fade"));
    index = 0;
    $("scrub").max = s.steps.length - 1;
    const g = $("strip").getContext("2d");
    for (let i = 0; i < 10; i++) {
      const c = s.cache.get(s.ids[s.steps[Math.round((i * (s.steps.length - 1)) / 9)].a]);
      const k = Math.max(100 / c.width, 68 / c.height);
      g.drawImage(c, (c.width - 100 / k) / 2, (c.height - 68 / k) / 2, 100 / k, 68 / k, i * 100, 0, 100, 68);
    }
    draw();
    controls();
    if (run) startPlay();
  }
  function maskAt(w, h) {
    const raw = canvas(w, h),
      g = raw.getContext("2d");
    g.strokeStyle = g.fillStyle = "#27edb0";
    g.lineCap = g.lineJoin = "round";
    for (const item of stroke ? [...history, stroke] : history) {
      const { kind, points } = item;
      g.globalCompositeOperation = item.erase ? "destination-out" : kind === "invert" ? "xor" : "source-over";
      if (kind === "clear") {
        g.clearRect(0, 0, w, h);
        continue;
      }
      if (kind === "fill" || kind === "invert") {
        g.fillRect(0, 0, w, h);
        continue;
      }
      const x = points[0][0] * w,
        y = points[0][1] * h,
        dx = points.at(-1)[0] * w - x,
        dy = points.at(-1)[1] * h - y;
      g.beginPath();
      if (kind === "brush") {
        g.lineWidth = (item.size * Math.min(w, h)) / 100;
        if (points.length === 1) {
          g.arc(x, y, g.lineWidth / 2, 0, Math.PI * 2);
          g.fill();
        } else {
          g.moveTo(x, y);
          for (const [u, v] of points) g.lineTo(u * w, v * h);
          g.stroke();
        }
      } else if (kind === "rect") g.fillRect(x, y, dx, dy);
      else {
        g.ellipse(x + dx / 2, y + dy / 2, Math.abs(dx / 2), Math.abs(dy / 2), 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    const blur = (number("feather") * Math.min(w, h)) / 100;
    if (blur <= 0) return raw;
    // Extend edge pixels before blurring, including when the entire frame moves.
    const pad = Math.ceil(blur * 3),
      padded = canvas(w + pad * 2, h + pad * 2),
      p = padded.getContext("2d");
    for (const [sx, sw, x, dw] of [
      [0, 1, 0, pad],
      [0, w, pad, w],
      [w - 1, 1, w + pad, pad],
    ])
      for (const [sy, sh, y, dh] of [
        [0, 1, 0, pad],
        [0, h, pad, h],
        [h - 1, 1, h + pad, pad],
      ])
        p.drawImage(raw, sx, sy, sw, sh, x, y, dw, dh);
    g.globalCompositeOperation = "copy";
    g.filter = "blur(" + blur + "px)";
    g.drawImage(padded, -pad, -pad);
    return raw;
  }
  function remakeMask() {
    const s = current;
    if (!s?.ready) return;
    s.mask = maskAt(board.width, board.height);
    if (!stroke) {
      const pixels = s.mask.getContext("2d").getImageData(0, 0, board.width, board.height).data;
      s.hasMask = false;
      for (let i = 3; i < pixels.length; i += 4)
        if (pixels[i] > 1) {
          s.hasMask = true;
          break;
        }
      controls();
    }
    draw();
  }
  function compose(dst, layer, mask, ref, a, b, alpha, mode) {
    const g = layer.getContext("2d");
    g.globalCompositeOperation = "copy";
    g.drawImage(a, 0, 0);
    if (alpha) {
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = alpha;
      g.drawImage(b, 0, 0);
      g.globalAlpha = 1;
    }
    if (mode === "source") {
      dst.drawImage(layer, 0, 0);
      return;
    }
    dst.drawImage(ref, 0, 0);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(mask, 0, 0);
    dst.drawImage(layer, 0, 0);
    if (mode === "mask") {
      dst.globalAlpha = 0.45;
      dst.drawImage(mask, 0, 0);
      dst.globalAlpha = 1;
    }
  }
  function draw() {
    const s = current;
    if (!s?.ready || !s.steps) return;
    const { a, b, alpha } = s.steps[index];
    compose(
      ctx,
      s.layer,
      s.mask,
      s.cache.get(s.ref),
      s.cache.get(s.ids[a]),
      s.cache.get(s.ids[b]),
      alpha,
      stroke ? "mask" : view,
    );
    $("scrub").value = index;
    $("state").textContent = index + 1 + " / " + s.steps.length + " frames";
    $("clock").textContent = F.clock(s.pts[s.ids[a]] - s.pts[0]);
    $("still").textContent = "Frozen · " + F.clock(s.pts[s.ref] - s.pts[0]);
    $("needle").style.left = "calc(" + (100 * index) / Math.max(1, s.steps.length - 1) + "% - 1px)";
  }
  function edit(item) {
    if (history.length >= 250) {
      msg("Undo some edits before adding more strokes.", true);
      remakeMask();
      return;
    }
    history.push(item);
    future = [];
    remakeMask();
    if (!current.hasMask) msg("No motion selected. Paint an area to animate.");
    else msg("Motion mask updated. Use Undo to revert.");
  }
  function pointer(e) {
    const r = board.getBoundingClientRect();
    const p = F.point(e.clientX, e.clientY, r, board.width, board.height);
    if (!stroke && p.some((x) => x < 0 || x > 1)) return null;
    return p.map((x) => F.clamp(x, 0, 1));
  }
  board.onpointerdown = (e) => {
    if (!current?.ready || busy || e.button !== 0 || stroke) return;
    const p = pointer(e);
    if (!p) return;
    if (view === "source") view = "result";
    board.setPointerCapture(e.pointerId);
    stroke = { kind: shape, size: number("radius"), erase, points: [p], id: e.pointerId };
    remakeMask();
  };
  board.onpointermove = (e) => {
    if (!current?.ready || busy) return;
    const p = pointer(e),
      r = board.getBoundingClientRect(),
      cursor = $("cursor");
    cursor.hidden = !p || shape !== "brush";
    if (!p) return;
    cursor.style.left = e.clientX - r.left + "px";
    cursor.style.top = e.clientY - r.top + "px";
    const k = Math.min(r.width / board.width, r.height / board.height);
    cursor.style.width = cursor.style.height =
      (k * number("radius") * Math.min(board.width, board.height)) / 100 + "px";
    if (stroke && stroke.id === e.pointerId) {
      if (shape === "brush") stroke.points.push(p);
      else stroke.points[1] = p;
      if (!stroke.pending) {
        const line = stroke;
        line.pending = true;
        requestAnimationFrame(() => {
          line.pending = false;
          if (stroke === line) remakeMask();
        });
      }
    }
  };
  board.onpointerleave = () => ($("cursor").hidden = true);
  board.onpointerup = (e) => {
    if (!stroke || stroke.id !== e.pointerId) return;
    const item = stroke,
      p = pointer(e);
    if (item.kind !== "brush" || p.some((v, i) => v !== item.points.at(-1)[i])) item.points.push(p);
    stroke = null;
    edit(item);
  };
  board.onlostpointercapture = () => {
    if (stroke) {
      stroke = null;
      remakeMask();
    }
  };
  for (const id of ["result", "source", "mask"])
    $(id).onclick = () => {
      view = id;
      draw();
      controls();
    };
  for (const id of ["brush", "rect", "oval"])
    $(id).onclick = () => {
      shape = id;
      controls();
    };
  $("add").onclick = () => {
    erase = false;
    controls();
  };
  $("erase").onclick = () => {
    erase = true;
    controls();
  };
  $("undo").onclick = () => {
    future.push(history.pop());
    remakeMask();
  };
  $("redo").onclick = () => {
    history.push(future.pop());
    remakeMask();
  };
  for (const id of ["fill", "empty", "invert"])
    $(id).onclick = () => {
      view = "result";
      erase = id === "fill";
      edit({ kind: id === "empty" ? "clear" : id });
    };
  $("play").onclick = () => (playing ? stop() : startPlay());
  function seek(i) {
    stop();
    index = F.clamp(i, 0, current.steps.length - 1);
    draw();
  }
  $("scrub").oninput = () => seek(number("scrub"));
  $("prev").onclick = () => seek(index - 1);
  $("next").onclick = () => seek(index + 1);
  $("pin").onclick = () => {
    const s = current;
    s.ref = s.ids[s.steps[index].a];
    draw();
    msg("Updated the still frame outside the motion mask.");
  };
  $("feather").oninput = remakeMask;
  $("radius").oninput = controls;
  $("start").oninput = $("duration").oninput = $("fps").onchange = queue;
  $("speed").onchange = $("mode").onchange = $("fade").oninput = plan;
  $("size").onchange = controls;
  $("format").onchange = () => {
    if ($("format").value === "gif" && number("size") > 640) $("size").value = "640";
    controls();
  };
  async function save(cloud) {
    const s = current;
    if (!s?.ready || busy || !s.hasMask || stroke) return;
    const resume = playing,
      rev = ++s.rev;
    stop();
    busy = true;
    controls();
    const format = $("format").value,
      rate = fps(),
      quality = number("quality"),
      [w, h] = dimensions(),
      gif = format === "gif";
    let output;
    $("progress").max = s.steps.length;
    $("progress").value = 0;
    msg("Preparing " + format.toUpperCase() + "…");
    try {
      const lib = CinemaMedia;
      check(s, rev);
      const target = canvas(w, h),
        g = target.getContext("2d", { alpha: false, willReadFrequently: gif });
      const mask = maskAt(w, h),
        layer = canvas(w, h);
      const delays = F.delays(s.steps.length, rate);
      let source, writer, palette;
      if (gif) {
        writer = lib.GIFEncoder();
        // A shared palette prevents color changes in the frozen region between GIF frames.
        const sampler = canvas(80, 60 * Math.min(32, s.ids.length)),
          sg = sampler.getContext("2d");
        for (let j = 0; j < sampler.height / 60; j++)
          sg.drawImage(
            s.cache.get(s.ids[Math.round((j * (s.ids.length - 1)) / (sampler.height / 60 - 1))]),
            0,
            j * 60,
            80,
            60,
          );
        palette = lib.quantize(
          sg.getImageData(0, 0, sampler.width, sampler.height).data,
          [0, 64, 128, 256][quality],
        );
      } else {
        const mp4 = format === "mp4",
          codec = mp4 ? "avc" : "vp8",
          bitrate = Math.round(F.clamp(w * h * rate * [0, 0.08, 0.16, 0.28][quality], 450000, 24000000));
        if (!(await lib.canEncodeVideo(codec, { width: w, height: h, bitrate })))
          throw Error("This video encoder is unavailable. Try WebM or GIF.");
        output = new lib.Output({
          format: mp4 ? new lib.Mp4OutputFormat({ fastStart: "in-memory" }) : new lib.WebMOutputFormat(),
          target: new lib.BufferTarget(),
        });
        source = new lib.CanvasSource(target, { codec, bitrate, keyFrameInterval: 1 });
        output.addVideoTrack(source, { frameRate: rate });
        await output.start();
      }
      const cached = w === board.width && h === board.height;
      const ref = (cached ? s.cache : await frames(s, [s.ref], w, h, rev)).get(s.ref);
      // Decode bounded groups in chronological order even during reverse playback.
      const chunk = Math.max(2, Math.floor(12000000 / (w * h)));
      for (let start = 0; start < s.steps.length; start += chunk) {
        const group = s.steps.slice(start, start + chunk);
        const images = cached
          ? s.cache
          : await frames(
              s,
              group.flatMap((x) => [s.ids[x.a], s.ids[x.b]]),
              w,
              h,
              rev,
            );
        for (const [j, { a, b, alpha }] of group.entries()) {
          check(s, rev);
          const i = start + j;
          compose(g, layer, mask, ref, images.get(s.ids[a]), images.get(s.ids[b]), alpha, "result");
          if (g.isContextLost?.()) throw Error("Try a smaller export size.");
          if (gif) {
            const rgba = g.getImageData(0, 0, w, h).data;

            writer.writeFrame(lib.applyPalette(rgba, palette), w, h, {
              palette: i === 0 ? palette : undefined,
              delay: delays[i],
              repeat: 0,
            });
          } else await source.add(i / rate, 1 / rate);
          $("progress").value = i + 1;
          msg("Encoding " + format.toUpperCase() + " · " + (i + 1) + " of " + s.steps.length);
          if (gif || i % 4 === 0) await pause();
        }
        if (!cached) for (const c of images.values()) c.width = c.height = 1;
      }
      check(s, rev);
      if (gif) writer.finish();
      else await output.finalize();
      check(s, rev);
      const blob = new Blob([gif ? writer.bytes() : output.target.buffer], {
        type: gif ? "image/gif" : "video/" + format,
      });
      const name =
        (s.file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[^\p{L}\p{N}_-]/gu, "_")
          .slice(0, 70) || "video") +
        "-loop." +
        format;
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a local copy instead.");
        $("cancel").hidden = true;
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Cinemagraphs" });
        msg("Check your Cloud dialog for save status.");
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        msg("Exported " + w + " × " + h + " · " + (blob.size / 1048576).toFixed(2) + " MB");
      }
    } catch (e) {
      if (output?.state === "started") await output.cancel().catch(() => {});
      msg(e.name === "AbortError" ? "Export canceled." : e.message, e.name !== "AbortError");
    } finally {
      busy = false;
      controls();
      if (resume) startPlay();
    }
  }
  $("download").onclick = () => save(false);
  $("cloud").onclick = () => save(true);
  $("cancel").onclick = () => {
    if (!current?.pts) return close();
    current.rev++;
    current.pending = false;
    clearTimeout(current.timer);
    msg(busy ? "Canceling…" : "Preview paused. Change the clip or retry.");
    controls();
  };
  $("retry").onclick = queue;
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
      panel.classList.add("cg-drop");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) panel.classList.remove("cg-drop");
  });
  document.addEventListener("drop", (e) => {
    panel.classList.remove("cg-drop");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (!busy) open(e.dataTransfer.files[0]);
  });
  open();
})();
