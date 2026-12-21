"use strict";
(() => {
  const $ = (id) => document.getElementById("fx-" + id),
    R = FrameTools,
    v = $("movie"),
    board = $("board"),
    view = $("view"),
    base = new URL(".", document.currentScript.src);
  const msg = (s, bad = false) => {
    $("status").textContent = s;
    $("status").classList.toggle("bad", bad);
  };
  let current,
    busy = false,
    playing = false,
    exportJob = null;
  const buttons = document.querySelectorAll("#fx-transport [data-step]");
  function update() {
    const s = current,
      ready = !!s?.pts,
      blocked = busy || !ready,
      frozen = ready && s.at === s.want && !playing && !busy;
    for (const id of ["play", "number", "time", "scrub", "zoom", "empty", "zip", "burst", "best"])
      $(id).disabled = blocked || playing;
    for (const f of ["jump", "seek"]) $(f).querySelector("button").disabled = blocked || playing;
    $("play").disabled = blocked || s.noPlayback;
    $("play").textContent = playing ? "Pause" : "Play";
    $("scrub").disabled = blocked || s.pts.length === 1;
    for (const b of buttons)
      b.disabled = blocked || playing || (+b.dataset.step < 0 ? s.want === 0 : s.want === s.pts.length - 1);
    for (const id of ["download", "mark", "cloud"]) $(id).disabled = !frozen;
    $("best").disabled = !frozen || s.scores?.index !== s.at;
    $("burst").disabled = !frozen;
    $("empty").disabled = $("zip").disabled = !frozen || !s.picks.size;
    $("clear").disabled = !current || busy;
    $("open").disabled = $("example").disabled = $("format").disabled = $("quality").disabled = busy;
    $("cancel").hidden = $("progress").hidden = !busy && !s?.loading;
    $("count").textContent = "Kept frames · " + (s?.picks?.size || 0);
    $("mark").textContent = s?.picks?.has(s.at) ? "Remove pick" : "+ Keep frame";
    for (const b of document.querySelectorAll("#fx-strip button,#fx-picks button")) {
      b.disabled = blocked || playing;
      b.setAttribute("aria-pressed", String(frozen && Number(b.dataset.index) === s.at));
    }
  }
  function clear() {
    const old = current;
    current = null;
    playing = false;
    if (old) {
      if (old.callback != null) v.cancelVideoFrameCallback(old.callback);
      clearTimeout(old.timer);
      old.controller.abort();
      old.input?.dispose();
      if (old.url) URL.revokeObjectURL(old.url);
    }
    v.pause();
    v.removeAttribute("src");
    v.load();
    v.hidden = true;
    view.hidden = false;
    board.width = 1;
    board.height = 1;
    $("name").textContent = "Drop a video here";
    $("badge").textContent = "Preview";
    $("spec").textContent = $("duration").textContent = "";
    $("state").textContent = "Waiting for video";
    $("resolution").textContent = "Full decoded resolution";
    $("strip").replaceChildren();
    $("picks").replaceChildren();
    $("zoom").value = "0";
    zoom();
    $("clock").textContent = $("time").value = "00:00:00.000";
    $("number").value = 1;
    $("scrub").value = 0;
    msg("Open or drop a video to begin.");
    update();
  }
  async function open(file) {
    if (busy) return;
    clear();
    const s = (current = {
      controller: new AbortController(),
      loading: true,
      noPlayback: false,
      picks: new Set(),
      want: 0,
      at: -1,
    });
    $("progress").removeAttribute("value");
    $("name").textContent = file?.name || "Example";
    msg("Reading video…");
    update();
    try {
      if (!window.FrameMedia || !window.VideoDecoder)
        throw Error("Video decoding unavailable. Use a current Chrome or Edge browser on HTTPS.");
      if (!file) {
        const r = await fetch(new URL("../cut-atlas/example.webm", base), { signal: s.controller.signal });
        if (!r.ok) throw Error("Example unavailable. Open a local video.");
        file = new File([await r.blob()], "Field notes.webm", { type: "video/webm" });
      }
      if (current !== s) return;
      s.file = file;
      const M = FrameMedia,
        input = (s.input = new M.Input({ formats: M.ALL_FORMATS, source: new M.BlobSource(file) }));
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode()))
        throw Error("No supported video track. Try an H.264 MP4 or VP8 WebM.");
      const w = await track.getDisplayWidth(),
        h = await track.getDisplayHeight();
      if (current !== s) return;
      if (!w || !h || w * h > 36000000 || Math.max(w, h) > 16384)
        throw Error("Choose a video up to 36 MP per frame and 16,384 pixels on either side.");
      msg("Indexing frame timestamps…");
      const times = [];
      let end = -Infinity;
      for await (const p of new M.EncodedPacketSink(track).packets(undefined, undefined, {
        metadataOnly: true,
      })) {
        if (current !== s) return;
        times.push(p.timestamp);
        end = Math.max(end, p.timestamp + (p.duration || 0));
        if (times.length > 500000) throw Error("More than 500,000 frames. Trim the video first.");
        if (times.length % 4000 === 0) {
          msg("Indexed " + times.length.toLocaleString() + " frames…");
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      if (current !== s) return;
      const pts = R.timeline(times);
      const scale = Math.min(1, 256 / Math.max(w, h));
      s.full = new M.CanvasSink(track, { poolSize: 1 });
      s.small = new M.CanvasSink(track, { poolSize: 1, width: Math.max(1, Math.round(w * scale)) });
      s.max = Math.min(32, Math.floor(64000000 / (w * h)));
      $("burst").textContent = s.max < Math.min(7, pts.length) ? "Keep nearest " + s.max : "Keep nearby";
      s.end = end - pts[0];
      s.pts = pts;
      s.loading = false;
      v.src = s.url = URL.createObjectURL(file);
      $("name").textContent = file.name;
      $("spec").textContent = w + " × " + h + " px · " + pts.length.toLocaleString() + " frames";
      $("duration").textContent = R.clock(s.end);
      $("number").max = pts.length;
      $("scrub").max = pts.length - 1;
      $("count").title = "Up to " + s.max + " frames at this resolution";
      choose(0);
    } catch (e) {
      if (current !== s) return;
      clear();
      msg(e.message.slice(0, 145) + " Try another local video.", true);
    }
  }
  const stamp = (s, i) => s.pts[i] - s.pts[0];
  function readout(s, i) {
    $("number").value = i + 1;
    $("scrub").value = i;
    $("clock").textContent = $("time").value = R.clock(stamp(s, i));
    $("state").textContent = "Frame " + (i + 1) + " / " + s.pts.length;
  }
  function choose(i) {
    const s = current;
    if (!s?.pts || busy) return;
    if (playing) {
      if (s.callback != null) v.cancelVideoFrameCallback(s.callback);
      playing = false;
      v.pause();
      v.hidden = true;
      view.hidden = false;
      msg("Paused. Use the arrows to refine your choice.");
    }
    s.want = Math.max(0, Math.min(i, s.pts.length - 1));
    readout(s, s.want);
    clearTimeout(s.timer);
    if (s.at !== s.want) {
      $("badge").textContent = "Decoding…";
      msg("Seeking frame " + (s.want + 1) + "…");
    }
    update();
    if (!s.seeking) render(s);
  }
  // Never export a decoder fallback from the wrong presentation interval.
  function sampleTime(s, i) {
    const pts = s.pts,
      t = pts[i],
      gap = pts[i + 1] - t;
    return t + (gap > 0 ? Math.min(gap / 4, 0.0001) : 0.000001);
  }
  async function decode(s, i, sink) {
    return verified(s, i, await sink.getCanvas(sampleTime(s, i)));
  }
  function verified(s, i, wrap) {
    const t = s.pts[i];
    if (!wrap || Math.abs(wrap.timestamp - t) > 0.000002)
      throw Error("Could not verify frame " + (i + 1) + ". Try another frame or re-encode the video.");
    return wrap.canvas;
  }
  async function render(s) {
    s.seeking = true;
    try {
      while (current === s && s.at !== s.want && !playing) {
        const i = s.want;
        let c;
        try {
          c = await decode(s, i, s.full);
        } catch (e) {
          if (s.want !== i) continue;
          throw e;
        }
        if (s !== current || playing) return;
        if (i !== s.want) continue;
        if (board.width !== c.width || board.height !== c.height) {
          board.width = c.width;
          board.height = c.height;
          zoom();
        }
        const ctx = board.getContext("2d");
        ctx.globalCompositeOperation = "copy";
        ctx.drawImage(c, 0, 0);
        if (ctx.isContextLost?.()) throw Error("Frame exceeds available graphics memory.");
        s.at = i;
        $("resolution").textContent = c.width + " × " + c.height + " px · Full resolution";
        msg("Frame " + (i + 1) + " ready. Zoom affects the preview only.");
      }
      if (s !== current || playing) return;
      $("badge").textContent = "Frame " + (s.at + 1);
      if (s.scores?.index !== s.at) s.timer = setTimeout(() => strip(s), 140);
    } catch (e) {
      if (s === current) {
        $("badge").textContent = "Unavailable";
        msg(e.message, true);
      }
    } finally {
      s.seeking = false;
      if (s === current) update();
    }
  }
  async function strip(s) {
    if (s !== current || playing || busy || s.at !== s.want) return;
    if (s.thumbing) {
      s.timer = setTimeout(() => strip(s), 150);
      return;
    }
    s.thumbing = true;
    const index = s.at,
      entries = [];
    try {
      const ids = R.nearby(s.pts.length, index);
      // Sequential requests share a decoding pass from the previous keyframe.
      for await (const wrap of s.small.canvasesAtTimestamps(ids.map((i) => sampleTime(s, i)))) {
        const i = ids[entries.length];
        if (s !== current || s.want !== index || busy || playing) return;
        const source = verified(s, i, wrap);
        const c = document.createElement("canvas"),
          b = document.createElement("button");
        c.width = source.width;
        c.height = source.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(source, 0, 0);
        const score = R.detail(ctx.getImageData(0, 0, c.width, c.height));
        b.dataset.index = i;
        b.title = R.clock(stamp(s, i));
        b.append(c, String(i + 1));
        b.onclick = () => choose(i);
        entries.push({ b, i, score });
      }
      if (s !== current || s.want !== index || playing) return;
      if (entries.length !== ids.length) throw Error("Incomplete strip");
      s.scores = { index, entries };
      $("strip").replaceChildren(...entries.map((x) => x.b));
      const selected = entries.find((x) => x.i === index).b;
      $("strip").scrollLeft =
        selected.offsetLeft - entries[0].b.offsetLeft - ($("strip").clientWidth - selected.clientWidth) / 2;
      update();
    } catch (e) {
      if (s === current && s.want === index) {
        $("strip").replaceChildren();
        s.scores = null;
        msg("Adjacent previews unavailable. Try stepping one frame at a time.", true);
        update();
      }
    } finally {
      s.thumbing = false;
    }
  }
  function zoom() {
    const k = Number($("zoom").value);
    view.classList.toggle("inspect", !!k);
    const cx = (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth,
      cy = (view.scrollTop + view.clientHeight / 2) / view.scrollHeight;
    board.style.width = k ? board.width * k + "px" : "";
    board.style.height = k ? board.height * k + "px" : "";
    view.scrollLeft = cx * view.scrollWidth - view.clientWidth / 2;
    view.scrollTop = cy * view.scrollHeight - view.clientHeight / 2;
  }
  $("zoom").onchange = zoom;
  view.onpointerdown = (e) => {
    if (!$("zoom").selectedIndex || e.button !== 0) return;
    view.setPointerCapture(e.pointerId);
    const x = e.clientX + view.scrollLeft,
      y = e.clientY + view.scrollTop;
    view.onpointermove = (m) => {
      view.scrollLeft = x - m.clientX;
      view.scrollTop = y - m.clientY;
    };
    view.onlostpointercapture = () => (view.onpointermove = null);
  };
  $("play").onclick = async () => {
    const s = current;
    if (playing) return choose(playbackFrame(s));
    playing = true;
    v.hidden = false;
    view.hidden = true;
    $("badge").textContent = "Playback";
    msg("Pause to inspect and save a frame.");
    update();
    try {
      v.currentTime = s.want === s.pts.length - 1 ? 0 : stamp(s, s.want);
      s.presented = null;
      const observe = (_, meta) => {
        if (current !== s || !playing) return;
        s.presented = meta.mediaTime;
        s.callback = v.requestVideoFrameCallback(observe);
      };
      if (v.requestVideoFrameCallback) s.callback = v.requestVideoFrameCallback(observe);
      await v.play();
    } catch {
      if (s === current && playing) playError();
    }
  };
  function playError() {
    if (!current?.pts || !v.hasAttribute("src")) return;
    current.noPlayback = true;
    if (playing) choose(current.want);
    update();
    msg("Playback unavailable. Use the frame controls to inspect the video.");
  }
  v.onerror = playError;
  v.ontimeupdate = () => {
    if (playing) readout(current, R.locate(current.pts, v.currentTime));
  };
  function playbackFrame(s) {
    if (v.ended) return s.pts.length - 1;
    const time =
      s.presented != null && Math.abs(s.presented - v.currentTime) < 0.25 ? s.presented : v.currentTime;
    return R.locate(s.pts, time + 0.000001);
  }
  v.onpause = () => {
    if (playing && v.paused) choose(playbackFrame(current));
  };
  $("scrub").oninput = () => choose(+$("scrub").value);
  buttons.forEach((b) => (b.onclick = () => choose(current.want + Number(b.dataset.step))));
  document.addEventListener("keydown", (e) => {
    if (
      !current?.pts ||
      playing ||
      busy ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.closest("input,textarea,select,[contenteditable]")
    )
      return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      choose(current.want + (e.shiftKey ? 10 : 1) * (e.key === "ArrowLeft" ? -1 : 1));
    }
  });
  $("jump").onsubmit = (e) => {
    e.preventDefault();
    choose(+$("number").value - 1);
  };
  $("seek").onsubmit = (e) => {
    e.preventDefault();
    const t = R.parse($("time").value);
    if (!Number.isFinite(t) || t > current.end + 0.0005)
      return msg("Enter seconds or a time within this clip, such as 00:00:01.250.", true);
    // Keep a displayed millisecond value stable on tracks with finer timestamps.
    choose(t === R.parse(R.clock(stamp(current, current.want))) ? current.want : R.locate(current.pts, t));
  };
  $("best").onclick = () => {
    const s = current;
    const winner = s.scores.entries.reduce((a, b) =>
      a.score > b.score || (a.score === b.score && Math.abs(a.i - s.at) <= Math.abs(b.i - s.at)) ? a : b,
    );
    choose(winner.i);
    msg(
      "Frame " +
        (winner.i + 1) +
        " has the strongest edges in this set. Inspect noise and subject focus at 100%.",
    );
  };
  function mark(ids, remove = false) {
    const s = current;
    const set = new Set([...s.picks, ...ids]);
    if (remove) set.delete(s.at);
    if (set.size > s.max)
      return msg(
        "Up to " + s.max + " picks at this resolution. Download your picks or remove some first.",
        true,
      );
    s.picks = set;
    $("picks").replaceChildren(
      ...[...set]
        .sort((a, b) => a - b)
        .map((i) => {
          const b = document.createElement("button");
          b.dataset.index = i;
          b.textContent = "#" + (i + 1) + " · " + R.clock(stamp(s, i));
          b.onclick = () => choose(i);
          return b;
        }),
    );
    update();
    msg(set.size + " of " + s.max + " picks kept for this video.");
  }
  $("mark").onclick = () => mark([current.at], current.picks.has(current.at));
  $("burst").onclick = () =>
    mark(
      R.nearby(current.pts.length, current.at)
        .sort((a, b) => Math.abs(a - current.at) - Math.abs(b - current.at))
        .slice(0, current.max),
    );
  $("empty").onclick = () => {
    current.picks.clear();
    mark([]);
  };
  $("format").onchange = () => {
    $("qualityRow").hidden = $("format").value === "png";
    $("download").textContent = "Download " + $("format").selectedOptions[0].textContent.split(" ")[0];
  };
  $("quality").oninput = () => ($("q").textContent = $("quality").value + "%");
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function save(mode) {
    const s = current,
      zip = mode === "zip",
      cloud = mode === "cloud";
    if (!s || busy || playing || (!zip && s.at !== s.want)) return;
    busy = true;
    const task = (exportJob = new AbortController());
    const type = $("format").value,
      quality = +$("quality").value / 100;
    const ids = zip ? [...s.picks].sort((a, b) => a - b) : [s.at];
    $("progress").max = ids.length;
    $("progress").value = 0;
    update();
    try {
      const archive = zip ? new JSZip() : null;
      for (const [n, i] of ids.entries()) {
        msg("Encoding frame " + (i + 1) + " · " + (n + 1) + " of " + ids.length);
        const name = R.filename(s.file.name, i, stamp(s, i), type);
        const c = i === s.at ? board : await decode(s, i, s.full);
        task.signal.throwIfAborted();
        const mime = "image/" + type;
        const blob = c.convertToBlob
          ? await c.convertToBlob({ type: mime, quality })
          : await new Promise((resolve) => c.toBlob(resolve, mime, quality));
        if (!blob || blob.type !== mime) throw Error("This format or image size is unavailable. Try PNG.");
        task.signal.throwIfAborted();
        if (zip) archive.file(name, await blob.arrayBuffer());
        else if (cloud) {
          if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a local copy instead.");
          $("cancel").hidden = true;
          await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Video Frames" });
        } else download(blob, name);
        $("progress").value = n + 1;
      }
      if (zip) {
        msg("Preparing ZIP…");
        const blob = await archive.generateAsync({ type: "blob" });
        task.signal.throwIfAborted();
        download(blob, "PhotoZone-frames.zip");
      }
      msg(
        cloud
          ? "Cloud dialog finished. Check your Cloud save status."
          : ids.length + " frame" + (ids.length > 1 ? "s" : "") + " ready for download.",
      );
    } catch (e) {
      msg(task.signal.aborted ? "Export canceled." : e.message, !task.signal.aborted);
    } finally {
      busy = false;
      exportJob = null;
      update();
      if (s.scores?.index !== s.at) choose(s.want);
    }
  }
  for (const k of ["zip", "download", "cloud"]) $(k).onclick = () => save(k);
  $("cancel").onclick = () => {
    if (exportJob) exportJob.abort();
    else clear();
  };
  $("clear").onclick = clear;
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) open(f);
  };
  $("example").onclick = () => open();
  const panel = document.getElementById("lm");
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      panel.classList.add("fx-drop");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) panel.classList.remove("fx-drop");
  });
  document.addEventListener("drop", (e) => {
    panel.classList.remove("fx-drop");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (!busy) open(e.dataTransfer.files[0]);
  });
  open();
})();
