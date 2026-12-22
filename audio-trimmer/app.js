(() => {
  "use strict";
  const $ = (id) => document.getElementById("au-" + id),
    root = document.getElementById("lm"),
    player = $("player"),
    canvas = $("canvas"),
    ctx = canvas.getContext("2d");
  const { rate, plan, sourceAt } = PhotoZoneAudio;
  const fields = [
    "shorten",
    "edges",
    "threshold",
    "minGap",
    "keep",
    "normalize",
    "gain",
    "fadeIn",
    "fadeOut",
    "mono",
    "bits",
  ];
  let worker,
    analysis,
    edit,
    options,
    filename = "",
    example = false,
    loading = false,
    dry = false,
    revision = 0,
    timer,
    queued = false,
    busy = false,
    blobURL,
    ready = false,
    drag,
    animation;
  const status = (s) => ($("status").textContent = s),
    report = (s) => ($("error").textContent = s);
  const time = (n) => (n / rate).toFixed(3).replace(/0{1,2}$/, "") + " s";
  function release() {
    ready = false;
    player.pause();
    player.removeAttribute("src");
    player.load();
    if (blobURL) URL.revokeObjectURL(blobURL);
    blobURL = null;
    $("save").disabled = true;
  }
  function send() {
    if (!queued || busy || !analysis || loading) return;
    queued = false;
    busy = true;
    worker.postMessage({ id: revision, options, dry });
  }
  function startWorker() {
    worker = new Worker("./worker.js?v=1");
    worker.onerror = () => {
      worker.terminate();
      worker = null;
      busy = false;
      analysis = null;
      setLoading(false);
      report("Audio processing stopped. Try a shorter recording or reload the editor.");
      status("Unable to process audio.");
    };
    worker.onmessage = ({ data }) => {
      busy = false;
      if (data.id !== revision) {
        send();
        return;
      }
      if (data.error) {
        setLoading(false);
        report(data.error);
        status("Unable to process audio.");
        return;
      }
      if (data.analysis) {
        analysis = data.analysis;
        setLoading(false);
        $("name").textContent = filename;
        $("info").textContent =
          (analysis.count === 1 ? "Mono" : "Stereo") + " · 48 kHz · " + time(analysis.length);
        reset();
        return;
      }
      const blob = new Blob([data.buffer], { type: "audio/wav" });
      blobURL = URL.createObjectURL(blob);
      player.src = blobURL;
      ready = true;
      $("save").disabled = dry;
      const peak = data.peak ? (20 * Math.log10(data.peak)).toFixed(1) + " dBFS" : "silent";
      status(
        (example ? "Example · " : "") +
          (dry
            ? "Original selection · Switch to Edited preview to download."
            : "Edited · " +
              edit.cuts.length +
              " cuts · Peak " +
              peak +
              " · " +
              (blob.size / 1e6).toFixed(2) +
              " MB WAV" +
              (options.normalize ? " · Gain " + data.db.toFixed(1) + " dB" : "")),
      );
      if (data.clipped) report("Clipping in " + data.clipped + " frames. Reduce gain or enable peak matching.");
      else if (edit.quiet && !dry) report("The entire selection is quiet. No cuts made. Try a lower threshold.");
      draw();
    };
  }
  function setLoading(value) {
    loading = value;
    for (const id of ["open", "example", "reset", "full", "dry", "wet", "start", "end"])
      $(id).disabled = value || (!analysis && id !== "example" && id !== "open");
  }
  async function open(file) {
    if (loading) return;
    if (file && (!file.size || file.size > 50000000)) {
      report("Choose a nonempty audio file up to 50 MB.");
      return;
    }
    setLoading(true);
    report("");
    status("Decoding audio…");
    player.pause();
    $("save").disabled = true;
    let channels;
    try {
      if (file) {
        const decoder = new OfflineAudioContext(1, 1, rate);
        const audio = await decoder.decodeAudioData(await file.arrayBuffer());
        if (audio.numberOfChannels > 2 || audio.length > rate * 300) throw Error("limit");
        channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i).slice());
      }
    } catch (e) {
      setLoading(false);
      report(
        e.message === "limit"
          ? "Choose mono or stereo audio up to five minutes."
          : "Cannot decode this file. Try a WAV or MP3 supported by your browser.",
      );
      status(analysis ? "Previous track retained." : "Open a supported file.");
      $("save").disabled = dry || !ready;
      send();
      return;
    }
    clearTimeout(timer);
    queued = false;
    release();
    if (worker) worker.terminate();
    busy = false;
    analysis = edit = drag = null;
    draw();
    example = !file;
    filename = file?.name || "Example · Keys";
    try {
      startWorker();
      worker.postMessage({ id: ++revision, example, channels }, channels?.map((c) => c.buffer) || []);
    } catch (e) {
      setLoading(false);
      status("Worker unavailable.");
      report("Load the editor from an HTTP or HTTPS server.");
    }
  }
  function sync() {
    for (const id of ["edges", "threshold", "minGap", "keep"]) $(id).disabled = !$("shorten").checked;
    $("gain").disabled = $("normalize").checked;
    for (const input of root.querySelectorAll("input[type=range]"))
      input.previousElementSibling.textContent = input.value + " " + input.dataset.unit;
    $("dry").setAttribute("aria-pressed", dry);
    $("wet").setAttribute("aria-pressed", !dry);
  }
  function update(delay = 140) {
    sync();
    if (!analysis || loading) return;
    revision++;
    clearTimeout(timer);
    queued = false;
    if (blobURL) release();
    report("");
    const value = (id) =>
      $(id).type === "checkbox" ? $(id).checked : ($(id).valueAsNumber ?? Number($(id).value));
    options = Object.fromEntries(fields.map((id) => [id, value(id)]));
    const frame = (id) => Math.round($(id).valueAsNumber * rate);
    options.start = frame("start");
    options.end = frame("end");
    try {
      edit = plan(analysis, options);
    } catch (e) {
      edit = null;
      draw();
      report(e.message);
      status("Check selection.");
      for (const id of ["duration", "removed", "length"]) $(id).textContent = "—";
      return;
    }
    $("duration").textContent = time(edit.end - edit.start);
    $("removed").textContent = time(edit.end - edit.start - edit.frames);
    $("length").textContent = time(edit.frames);
    draw();
    status("Preparing preview…");
    timer = setTimeout(() => {
      queued = true;
      send();
    }, delay);
  }
  function times(a, b) {
    const show = (n) => Number((n / rate).toFixed(6));
    $("start").value = show(a);
    $("end").value = show(b);
  }
  function reset() {
    if (!analysis || loading) return;
    for (const id of fields) {
      const el = $(id);
      if (el.type === "checkbox") el.checked = el.defaultChecked;
      else if (el.tagName === "SELECT") el.selectedIndex = 0;
      else el.value = el.defaultValue;
    }
    dry = false;
    for (const id of ["start", "end"]) $(id).max = Number((analysis.length / rate).toFixed(6));
    times(0, analysis.length);
    update(0);
  }
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!analysis) return;
    const { length, peaks, step } = analysis,
      x = (n) => (n * w) / length;
    const rect = (a, b, y, height, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(a, y, b - a, height);
    };
    if (edit) {
      rect(x(edit.start), x(edit.end), 0, h, "#173f50");
      for (const [a, b] of edit.cuts) rect(x(a), x(b), 0, h, "#755339");
    }
    const ticks = Math.max(2, Math.floor(w / 92));
    ctx.font = "12px system-ui";
    for (let i = 0; i <= ticks; i++) {
      const pos = (w * i) / ticks;
      rect(pos, pos + 1, 28, h - 28, "#ffffff18");
      ctx.fillStyle = "#d5e8ed";
      ctx.textAlign = i === ticks ? "right" : i ? "center" : "left";
      ctx.fillText(((length * i) / ticks / rate).toFixed(2) + "s", i === 0 ? 10 : i === ticks ? w - 10 : pos, 19);
    }
    const mid = h / 2 + 10;
    for (let i = 0; i < w; i++) {
      const from = Math.floor((i * length) / w / step),
        to = Math.min(peaks.length, Math.ceil(((i + 1) * length) / w / step));
      let v = 0;
      for (let j = from; j < to; j++) v = Math.max(v, peaks[j]);
      const size = Math.max(1, (Math.min(1, v) * (h - 54)) / 2);
      rect(i, i + 1, mid - size, 2 * size, edit && i >= x(edit.start) && i < x(edit.end) ? "#75e6cb" : "#587489");
    }
    if (!edit) return;
    for (const n of [edit.start, edit.end]) {
      const p = x(n);
      rect(p - 2, p + 2, 0, h, "#a9fce7");
      rect(p - 7, p + 7, mid - 19, 38, "#a9fce7");
      rect(p - 1, p + 1, mid - 11, 22, "#143446");
    }
    if (ready && player.currentTime > 0) {
      const n = player.currentTime * rate,
        p = x(dry ? edit.start + n : sourceAt(edit, n));
      rect(p - 1, p + 1, 0, h, "white");
    }
  }
  function animate() {
    draw();
    if (!player.paused) animation = requestAnimationFrame(animate);
  }
  player.onplay = () => {
    cancelAnimationFrame(animation);
    animate();
  };
  player.onseeked = draw;
  player.onerror = () => {
    if (blobURL) report("Your browser could not play this WAV. Try 16-bit output.");
  };
  function point(e) {
    return Math.max(
      0,
      Math.min(
        analysis.length,
        Math.round(((e.clientX - canvas.getBoundingClientRect().left) * analysis.length) / canvas.clientWidth),
      ),
    );
  }
  canvas.onpointerdown = (e) => {
    if (!analysis || loading || drag || e.button !== 0) return;
    const n = point(e),
      a = edit?.start ?? 0,
      b = edit?.end ?? analysis.length;
    const near = (Math.min(Math.abs(n - a), Math.abs(n - b)) * canvas.clientWidth) / analysis.length < 14;
    drag = { id: e.pointerId, anchor: near ? (Math.abs(n - a) < Math.abs(n - b) ? b : a) : n };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (drag?.id !== e.pointerId || loading) return;
    const a = drag.anchor,
      b = point(e);
    if (a === b) return;
    times(Math.min(a, b), Math.max(a, b));
    update(200);
  };
  canvas.onlostpointercapture = () => (drag = null);
  $("full").onclick = () => {
    times(0, analysis.length);
    update(0);
  };
  $("reset").onclick = reset;
  for (const id of fields.concat("start", "end"))
    $(id).oninput = () => {
      dry = false;
      update();
    };
  for (const id of ["dry", "wet"])
    $(id).onclick = () => {
      dry = id === "dry";
      update(0);
    };
  $("loop").onchange = () => (player.loop = $("loop").checked);
  for (const id of ["voice", "tight", "music"])
    $(id).onclick = () => {
      $("shorten").checked = id !== "music";
      $("edges").checked = true;
      $("threshold").value = id === "tight" ? -38 : -42;
      $("minGap").value = id === "tight" ? 350 : 600;
      $("keep").value = id === "tight" ? 100 : 240;
      dry = false;
      update();
    };
  for (const btn of root.querySelectorAll("[data-tab]"))
    btn.onclick = () => {
      for (const b of root.querySelectorAll("[data-tab]")) {
        b.setAttribute("aria-pressed", b === btn);
        $(b.dataset.tab).hidden = b !== btn;
      }
    };
  $("save").onclick = () => {
    if (!ready || dry || loading) return;
    const a = document.createElement("a");
    a.href = blobURL;
    a.download = filename.replace(/\.[^.]+$/, "") + "-edited.wav";
    a.click();
  };
  $("example").onclick = () => open();
  $("open").onclick = () => $("file").click();
  function files(list) {
    if (list.length === 1) open(list[0]);
    else report("Please open one file at a time.");
  }
  $("file").onchange = (e) => {
    files(e.target.files);
    e.target.value = "";
  };
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files.length) {
      e.preventDefault();
      files(e.clipboardData.files);
    }
  });
  document.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  document.ondragleave = (e) => {
    if (!e.relatedTarget) root.classList.remove("lm-drop");
  };
  document.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    files(e.dataTransfer.files);
  };
  new ResizeObserver(draw).observe(canvas);
  if (parent !== window)
    new ResizeObserver(() =>
      parent.postMessage(
        { type: "pz-audio-size", height: Math.ceil(root.getBoundingClientRect().height) },
        "https://photozonegraphy.com",
      ),
    ).observe(root);
  open();
})();
