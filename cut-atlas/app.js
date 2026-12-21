"use strict";
(() => {
  const R = CutAtlas,
    $ = (id) => document.getElementById("ca-" + id),
    player = $("board");
  const base = new URL(".", document.currentScript.src);
  const limits = 1800,
    minTime = 0.035;
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const tiny = canvas(32, 18),
    ctx = tiny.getContext("2d", { willReadFrequently: true }),
    thumb = canvas(288, 162),
    thumbCtx = thumb.getContext("2d");
  let project = null,
    job = null,
    loop = null,
    index = -1,
    history = [],
    future = [],
    cards = [],
    adjusting = false,
    noteStart = null;
  const exports = ["csv", "vtt", "strip", "png", "html", "cloud", "boardExport", "frame"];
  const settings = () => ({ sensitivity: +$("sens").value, gap: +$("gap").value, flash: $("flash").checked });
  const message = (s, bad = false) => {
    $("status").textContent = s;
    $("status").classList.toggle("bad", bad);
  };
  const sec = (t) => Math.round(t * 1000) / 1000;
  const pad = (x) => String(x).padStart(2, "0");
  const label = (i) => "Shot " + pad(i + 1);
  function buttons() {
    const busy = !!job,
      locked = !project || busy;
    for (const k of [...exports, "split", "note", "star", "loop", "mid", "in", "scan", "scrub"])
      $(k).disabled = locked;
    for (const k of ["sens", "gap", "flash", "rate"]) $(k).disabled = busy;
    for (const k of ["merge", "prev", "earlier", "later", "move"]) $(k).disabled = locked || index <= 0;
    $("next").disabled = locked || index >= project.shots.length - 1;
    $("undo").disabled = locked || !history.length;
    $("redo").disabled = locked || !future.length;
    $("cancel").hidden = !busy;
    $("progress").hidden = !busy;
    $("shots").inert = busy;
  }
  function tab(key) {
    for (const t of ["scan", "edit", "save"]) {
      $(t + "Tab").setAttribute("aria-pressed", String(key === t));
      $(t + "Pane").hidden = key !== t;
    }
  }
  for (const t of ["scan", "edit", "save"]) $(t + "Tab").onclick = () => tab(t);
  function report(s, fraction) {
    message(s);
    $("progress").value = fraction;
  }
  function wait(v, event, signal, start) {
    return new Promise((resolve, reject) => {
      let timer;
      function done(error) {
        clearTimeout(timer);
        v.removeEventListener(event, ok);
        v.removeEventListener("error", fail);
        signal.removeEventListener("abort", cancel);
        if (error) reject(Error(error));
        else resolve();
      }
      const ok = () => done(),
        cancel = () => done("Cancelled."),
        fail = () => done("This video could not be decoded. Try a seekable H.264 MP4 or WebM.");
      if (signal.aborted) return cancel();
      signal.addEventListener("abort", cancel);
      v.addEventListener(event, ok);
      v.addEventListener("error", fail);
      timer = setTimeout(() => done("Decoder timed out. Try a smaller proxy video."), 18000);
      try {
        start();
      } catch (e) {
        done(e.message);
      }
    });
  }
  async function seek(v, t, signal) {
    signal.throwIfAborted();
    if (v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - t) < 0.0001) return;
    await wait(v, "seeked", signal, () => (v.currentTime = t));
    if (v.readyState < 2) await wait(v, "loadeddata", signal, () => {});
  }
  function descriptor(v) {
    ctx.drawImage(v, 0, 0, 32, 18);
    return R.describe(ctx.getImageData(0, 0, 32, 18).data);
  }
  function thumbnail(v) {
    const k = Math.min(288 / v.videoWidth, 162 / v.videoHeight),
      w = v.videoWidth * k,
      h = v.videoHeight * k;
    thumbCtx.fillStyle = "#101821";
    thumbCtx.fillRect(0, 0, 288, 162);
    thumbCtx.drawImage(v, (288 - w) / 2, (162 - h) / 2, w, h);
    return thumb.toDataURL("image/jpeg", 0.82);
  }
  function blank(t, manual = false) {
    return { t, note: "", star: false, manual };
  }
  async function analyze(v, signal) {
    const duration = sec(v.duration);
    if (!Number.isFinite(duration) || duration < 0.08 || duration > 7200 || !v.videoWidth)
      throw Error("Choose a seekable video between 0.08 seconds and two hours.");
    const n = Math.min(limits, Math.max(2, Math.ceil(duration * +$("rate").value) + 1));
    const dt = (duration - Math.min(0.024, duration / 10)) / (n - 1),
      samples = [];
    for (let i = 0; i < n; i++) {
      const t = i * dt;
      await seek(v, t, signal);
      const feature = descriptor(v);
      const slice = [];
      for (let y = 0; y < 18; y++) {
        const sum = [0, 0, 0];
        for (let x = 0; x < 32; x++) for (let k = 0; k < 3; k++) sum[k] += feature.data[(32 * y + x) * 4 + k];
        slice.push("rgb(" + sum.map((n) => Math.round(n / 32)).join(",") + ")");
      }
      samples.push({ ...feature, t, slice, thumb: thumbnail(v) });
      if (i % 4 === 0) {
        const preview = $("scanning");
        preview.hidden = false;
        const g = preview.getContext("2d"),
          scale = Math.min(preview.width / v.videoWidth, preview.height / v.videoHeight);
        g.clearRect(0, 0, preview.width, preview.height);
        g.drawImage(
          v,
          (preview.width - v.videoWidth * scale) / 2,
          (preview.height - v.videoHeight * scale) / 2,
          v.videoWidth * scale,
          v.videoHeight * scale,
        );
      }
      if (i % 4 === 0)
        report("Reading sample " + (i + 1) + " of " + n + " · " + R.clock(t), (0.84 * (i + 1)) / n);
    }
    const cuts = R.candidates(samples);
    const strong = cuts
      .filter((c) => c.score >= 0.08)
      .sort((a, b) => b.score - a.score)
      .slice(0, 150);
    for (let j = 0; j < strong.length; j++) {
      const c = strong[j],
        a = samples[c.i - 1],
        b = samples[c.i];
      let lo = a.t,
        hi = b.t;
      for (let k = 0; k < 9 && hi - lo > 0.012; k++) {
        const t = (lo + hi) / 2;
        await seek(v, t, signal);
        const f = descriptor(v);
        if (R.change(a, f) <= R.change(b, f)) lo = t;
        else hi = t;
      }
      c.t = sec(hi);
      report(
        "Checking transition " + (j + 1) + " of " + strong.length,
        0.84 + (0.16 * (j + 1)) / strong.length,
      );
    }
    return {
      duration,
      dt,
      cuts,
      samples: samples.map(({ t, thumb, color, slice }) => ({ t, thumb, color, slice })),
    };
  }
  function suggested(data, protectedShots = []) {
    const opt = settings(),
      auto = R.choose(data.cuts, data.duration, opt.sensitivity, opt.gap, opt.flash);
    const fixed = protectedShots.filter((s) => s.manual || s.note || s.star || s.t === 0);
    if (!fixed.length) fixed.push(blank(0));
    return fixed
      .concat(
        auto.filter((c) => !fixed.some((s) => Math.abs(s.t - c.t) < opt.gap)).map((c) => blank(sec(c.t))),
      )
      .sort((a, b) => a.t - b.t);
  }
  function stopLoop() {
    loop = null;
    $("loop").setAttribute("aria-pressed", "false");
  }
  async function open(file, rescan = false) {
    if (job && !job.scan) return;
    if (
      !rescan &&
      project?.modified &&
      !confirm("Open another video? Export your notes first if you need to keep them.")
    )
      return;
    job?.abort();
    const task = (job = new AbortController()),
      signal = task.signal;
    task.scan = true;
    const v = document.createElement("video");
    v.muted = true;
    v.preload = "auto";
    v.playsInline = true;
    let url;
    buttons();
    stopLoop();
    player.pause();
    report("Opening video…", 0);
    try {
      if (!file) {
        const r = await fetch(new URL("example.webm", base), { signal });
        if (!r.ok) throw Error("Example unavailable. Open a local video.");
        file = new File([await r.blob()], "Field notes.webm", { type: "video/webm" });
      }
      if (!file.size || file.size > 4294967296) throw Error("Choose a nonempty local video up to 4 GiB.");
      url = URL.createObjectURL(file);
      await wait(v, "loadeddata", signal, () => {
        v.src = url;
        v.load();
      });
      const result = await analyze(v, signal);
      signal.throwIfAborted();
      const shots = suggested(result, rescan ? project.shots : []);
      const prev = project?.url;
      const oldTime = rescan ? player.currentTime : 0;
      project = { ...result, url, file, shots, modified: rescan && project.modified, opts: settings() };
      url = null;
      player.src = project.url;
      player.load();
      if (prev) URL.revokeObjectURL(prev);
      if (rescan) player.currentTime = oldTime;
      history = [];
      future = [];
      adjusting = false;
      noteStart = null;
      $("filter").checked = false;
      $("only").checked = false;
      $("name").textContent = file.name + " · " + v.videoWidth + " × " + v.videoHeight;
      $("scrub").max = result.duration;
      $("duration").textContent = R.clock(result.duration);
      $("info").textContent =
        result.samples.length +
        " samples · " +
        result.dt.toFixed(3) +
        " s apart. Up to 150 strong changes get closer checks. Review rapid cuts and fades by hand.";
      render(oldTime);
      message("Scan complete. Click a shot to review it. Timing is approximate.");
    } catch (e) {
      if (job === task) message(signal.aborted ? "Scan cancelled." : e.message, !signal.aborted);
    } finally {
      v.removeAttribute("src");
      v.load();
      if (url) URL.revokeObjectURL(url);
      if (job === task) {
        $("scanning").hidden = true;
        job = null;
        buttons();
      }
    }
  }
  $("cancel").onclick = () => job?.abort();
  $("open").onclick = () => $("file").click();
  $("example").onclick = () => open();
  $("scan").onclick = () => open(project.file, true);
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) open(f);
  };
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      document.getElementById("lm").classList.add("ca-drop");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) document.getElementById("lm").classList.remove("ca-drop");
  });
  document.addEventListener("drop", (e) => {
    document.getElementById("lm").classList.remove("ca-drop");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (e.dataTransfer.files.length === 1) open(e.dataTransfer.files[0]);
    else message("Drop one video at a time.", true);
  });
  function snapshot() {
    return {
      shots: project.shots.map((x) => ({ ...x })),
      opts: { ...project.opts },
      time: player.currentTime,
    };
  }
  function record() {
    history.push(snapshot());
    if (history.length > 60) history.shift();
    future = [];
    project.modified = true;
  }
  function restore(from, to) {
    if (!project || job || !from.length) return;
    stopLoop();
    to.push(snapshot());
    const s = from.pop();
    project.shots = s.shots;
    project.opts = s.opts;
    $("sens").value = s.opts.sensitivity;
    $("gap").value = s.opts.gap;
    $("flash").checked = s.opts.flash;
    readOptions();
    player.pause();
    player.currentTime = s.time;
    render(s.time);
    message("Shot list updated.");
  }
  $("undo").onclick = () => restore(history, future);
  $("redo").onclick = () => restore(future, history);
  function readOptions() {
    $("sensVal").textContent = $("sens").value;
    $("gapVal").textContent = Number($("gap").value).toFixed(1) + " s";
  }
  for (const k of ["sens", "gap", "flash"]) {
    $(k).oninput = () => {
      readOptions();
      if (!project || job) return;
      stopLoop();
      if (!adjusting) record();
      adjusting = true;
      project.opts = settings();
      project.shots = suggested(project, project.shots);
      render(player.currentTime);
      message("Updated automatic cuts. Manual starts, selects and notes kept.");
    };
    $(k).onchange = () => (adjusting = false);
  }
  function sample(row) {
    const list = project.samples;
    const nearest = Math.min(list.length - 1, Math.round(row.mid / project.dt));
    return list[nearest];
  }
  $("look").onchange = () => {
    if (project) band($("band"), true);
  };
  function band(c, markers) {
    const g = c.getContext("2d"),
      n = project.samples.length;
    project.samples.forEach((v, i) => {
      const x = Math.floor((i * c.width) / n),
        w = Math.ceil(c.width / n) + 1;
      if ($("look").value === "mean") {
        g.fillStyle = v.color;
        g.fillRect(x, 0, w, c.height);
      } else {
        const gradient = g.createLinearGradient(0, 0, 0, c.height);
        v.slice.forEach((color, y) => gradient.addColorStop((y + 0.5) / v.slice.length, color));
        g.fillStyle = gradient;
        g.fillRect(x, 0, w, c.height);
      }
    });
    if (markers) {
      $("markers").replaceChildren();
      for (const shot of project.shots.slice(1)) {
        const tick = document.createElement("i");
        tick.style.left = (100 * shot.t) / project.duration + "%";
        $("markers").append(tick);
      }
    }
  }
  function populate() {
    const grid = $("shots");
    grid.replaceChildren();
    cards = [];
    let total = 0;
    for (const row of project.rows) {
      if (row.star) total++;
      if ($("filter").checked && !row.star) continue;
      const i = row.id - 1,
        b = document.createElement("button"),
        img = new Image(),
        title = document.createElement("b"),
        desc = document.createElement("small");
      img.alt = "";
      img.loading = "lazy";
      img.src = row.still || sample(row).thumb;
      title.textContent = (row.star ? "★ " : "") + label(i) + " · " + row.length.toFixed(2) + " s";
      desc.textContent = R.clock(row.t) + (row.note ? " · " + row.note : "");
      b.title = desc.textContent;
      b.append(img, title, desc);
      b.setAttribute("aria-pressed", String(i === index));
      b.onclick = () => {
        go(i);
        tab("edit");
      };
      grid.append(b);
      cards[i] = b;
    }
    $("count").textContent = total + " selected";
    if (!grid.childElementCount) grid.textContent = "Mark shots as selects in the Shot tab.";
  }
  function render(t) {
    project.rows = R.rows(project.shots, project.duration);
    const summary = R.summary(project.rows);
    $("state").textContent = project.rows.length + (project.rows.length === 1 ? " shot" : " shots");
    $("mean").textContent = "Mean " + summary.average.toFixed(2) + " s";
    $("median").textContent = "Median " + summary.median.toFixed(2) + " s";
    $("limits").textContent = "Range " + summary.short.toFixed(2) + "–" + summary.long.toFixed(2) + " s";
    band($("band"), true);
    index = -1;
    populate();
    tick(t);
  }
  function tick(t) {
    if (!project) return;
    $("clock").textContent = R.clock(t);
    $("scrub").value = t;
    $("needle").style.left = Math.min(100, (100 * t) / project.duration) + "%";
    const next = R.shotIndex(project.shots, t);
    if (index === next) return;
    cards[index]?.setAttribute("aria-pressed", "false");
    index = next;
    cards[index]?.setAttribute("aria-pressed", "true");
    const row = project.rows[index];
    $("badge").textContent = label(index) + " / " + project.shots.length;
    $("shotTitle").textContent = label(index) + " · " + row.length.toFixed(2) + " s";
    $("range").textContent = R.clock(row.t) + " → " + R.clock(row.end);
    $("note").value = row.note;
    $("star").checked = row.star;
    buttons();
  }
  function go(i, mid = false) {
    if (!project?.rows[i]) return;
    stopLoop();
    player.pause();
    const r = project.rows[i];
    const t = mid ? r.mid : r.t;
    player.currentTime = t;
    tick(t);
  }
  $("filter").onchange = () => {
    if (project) populate();
  };
  $("prev").onclick = () => go(index - 1);
  $("next").onclick = () => go(index + 1);
  $("mid").onclick = () => go(index, true);
  $("in").onclick = () => go(index);
  $("scrub").oninput = (e) => {
    stopLoop();
    player.currentTime = +e.target.value;
    tick(+e.target.value);
  };
  $("note").onfocus = () => {
    stopLoop();
    player.pause();
    noteStart = null;
  };
  $("note").onblur = () => (noteStart = null);
  $("note").oninput = () => {
    if (noteStart !== index) {
      record();
      noteStart = index;
    }
    project.shots[index].note = project.rows[index].note = $("note").value;
    const card = cards[index];
    if (card)
      card.title = card.lastChild.textContent = R.clock(project.rows[index].t) + " · " + $("note").value;
    buttons();
  };
  $("star").onchange = () => {
    record();
    project.shots[index].star = project.rows[index].star = $("star").checked;
    populate();
    buttons();
  };
  function reposition(i, t) {
    if (i <= 0 || i >= project.shots.length) return;
    const { shots, duration } = project;
    t = sec(t);
    if (t < shots[i - 1].t + minTime || t > (shots[i + 1]?.t ?? duration) - minTime)
      return message("Keep at least 35 ms on both sides of a cut.", true);
    record();
    stopLoop();
    player.pause();
    shots[i].manual = true;
    shots[i].t = t;
    player.currentTime = t;
    render(t);
    message("Shot starts at " + R.clock(t));
  }
  $("earlier").onclick = () => reposition(index, project.shots[index].t - 0.05);
  $("later").onclick = () => reposition(index, project.shots[index].t + 0.05);
  $("move").onclick = () => reposition(index, player.currentTime);
  $("split").onclick = () => {
    const t = sec(player.currentTime),
      i = R.shotIndex(project.shots, t);
    if (t < project.rows[i].t + minTime || t > project.rows[i].end - minTime)
      return message("Place the playhead at least 35 ms from either shot edge.", true);
    stopLoop();
    player.pause();
    record();
    project.shots.splice(i + 1, 0, blank(t, true));
    player.currentTime = t;
    render(t);
    tab("edit");
    message("Manual cut added at " + R.clock(t));
  };
  $("merge").onclick = () => {
    if (index < 1) return;
    stopLoop();
    player.pause();
    record();
    const a = project.shots[index - 1],
      b = project.shots[index];
    a.note = [a.note, b.note].filter(Boolean).join(" / ");
    a.star ||= b.star;
    project.shots.splice(index, 1);
    render(player.currentTime);
    message("Merged with the previous shot. Changing detection settings may restore an automatic cut.");
  };
  let raf = 0;
  function follow() {
    cancelAnimationFrame(raf);
    if (loop && player.currentTime >= loop.end - 0.004) {
      player.currentTime = loop.t;
    }
    tick(player.currentTime);
    if (!player.paused) raf = requestAnimationFrame(follow);
  }
  player.onplay = follow;
  player.onseeked = player.ontimeupdate = () => tick(player.currentTime);
  player.onended = () => {
    if (loop) {
      player.currentTime = loop.t;
      player.play().catch(stopLoop);
    }
  };
  $("loop").onclick = () => {
    if (loop) {
      stopLoop();
      player.pause();
      return;
    }
    loop = project.rows[index];
    $("loop").setAttribute("aria-pressed", "true");
    player.currentTime = loop.t;
    player.play().catch(() => {
      stopLoop();
      message("Press play to begin playback.", true);
    });
  };
  function printable(items, cols) {
    const escape = (s) =>
      s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
    const list = items
      .map(
        (r) =>
          '<article><img alt="" src="' +
          (r.still || sample(r).thumb) +
          '"><strong>' +
          (r.star ? "★ " : "") +
          label(r.id - 1) +
          " · " +
          r.length.toFixed(3) +
          " s</strong><small>" +
          R.clock(r.t) +
          " → " +
          R.clock(r.end) +
          "</small><p>" +
          escape(r.note) +
          "</p></article>",
      )
      .join("");
    return (
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cut Atlas · Storyboard</title><style>body{font:14px system-ui,sans-serif;max-width:1280px;margin:24px auto;color:#15293b;padding:16px;overflow-wrap:anywhere}h1{font-size:22px}main{display:grid;grid-template-columns:repeat(' +
      cols +
      ",minmax(0,1fr));gap:18px}img{display:block;width:100%;margin-bottom:7px}article{break-inside:avoid}small{display:block;font-variant-numeric:tabular-nums}p{margin-top:6px}header{border-bottom:2px solid #156c63;margin-bottom:20px}@media screen and (max-width:760px){main{grid-template-columns:repeat(2,minmax(0,1fr))}}@media print{body{margin:0;font-size:10px}main{gap:10px}small{font-size:8px}}</style><header>PHOTOZONE GRAPHY / CUT ATLAS<h1>" +
      escape(project.file.name) +
      "</h1><p>" +
      items.length +
      " shots · Sampled frames · Source time in hours, minutes, seconds and milliseconds</p></header><main>" +
      list +
      "</main></html>"
    );
  }
  async function sheet(items, cols, signal) {
    if (items.length > 60) throw Error("The PNG sheet holds 60 shots. Mark selects or export HTML.");
    cols = Math.min(cols, items.length);
    const c = canvas(cols * 480 + 40, Math.ceil(items.length / cols) * 342 + 122),
      g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#096851";
    g.font = "bold 18px Arial";
    g.fillText("PHOTOZONE GRAPHY    /    CUT ATLAS", 32, 38);
    g.fillStyle = "#14293c";
    g.font = "bold 25px Arial";
    g.fillText(project.file.name, 32, 76, c.width - 64);
    for (let i = 0; i < items.length; i++) {
      signal.throwIfAborted();
      const r = items[i],
        x = 32 + (i % cols) * 480,
        y = 104 + Math.floor(i / cols) * 342;
      const img = new Image();
      img.src = r.still || sample(r).thumb;
      await img.decode();
      g.drawImage(img, x, y, 456, 256.5);
      g.fillStyle = "#14293c";
      g.font = "bold 20px Arial";
      g.fillText((r.star ? "★ " : "") + label(r.id - 1) + "   /   " + r.length.toFixed(2) + " s", x, y + 285);
      g.font = "18px monospace";
      g.fillStyle = "#465669";
      g.fillText(R.clock(r.t) + " – " + R.clock(r.end), x, y + 312);
      report("Rendering shot " + (i + 1) + " of " + items.length, (i + 1) / items.length);
    }
    return c;
  }
  function png(c) {
    return new Promise((resolve, reject) =>
      c.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Unable to encode image. Try a smaller selection."))),
        "image/png",
      ),
    );
  }
  // If a manual split falls between two samples, the nearest thumbnail can
  // belong to another shot. Recheck those frames before sharing the board.
  async function ensureFrames(items, signal) {
    let v;
    try {
      for (const row of items) {
        const frame = sample(row);
        if (row.still || (frame.t >= row.t && frame.t < row.end)) continue;
        if (!v) {
          v = document.createElement("video");
          v.muted = true;
          v.preload = "auto";
          v.playsInline = true;
          await wait(v, "loadeddata", signal, () => {
            v.src = project.url;
            v.load();
          });
        }
        await seek(v, row.mid, signal);
        row.still = thumbnail(v);
        if (cards[row.id - 1]) cards[row.id - 1].firstChild.src = row.still;
      }
    } finally {
      if (v) {
        v.removeAttribute("src");
        v.load();
      }
    }
  }
  async function save(kind) {
    if (!project || job) return;
    const task = (job = new AbortController());
    stopLoop();
    player.pause();
    buttons();
    report("Preparing export…", 0);
    try {
      const items = project.rows.filter((r) => !$("only").checked || r.star),
        cols = +$("cols").value;
      if (!items.length && !["frame", "strip"].includes(kind))
        throw Error("Mark at least one select or disable Export selects only.");
      if (["png", "cloud", "html"].includes(kind)) await ensureFrames(items, task.signal);
      const ext = ["html", "csv", "vtt"].includes(kind) ? kind : "png";
      const stem =
        project.file.name
          .replace(/\.[^./]*$/, "")
          .replace(/[^\p{L}\p{N}_-]+/gu, "-")
          .slice(0, 72) || "video";
      const filename =
        stem +
        "-" +
        (kind === "frame"
          ? "frame-" + Math.round(player.currentTime * 1000)
          : kind === "cloud"
            ? "sheet"
            : kind) +
        "." +
        ext;
      let blob;
      if (kind === "html") blob = new Blob([printable(items, cols)], { type: "text/html;charset=utf-8" });
      else if (kind === "csv") blob = new Blob([R.csv(items)], { type: "text/csv;charset=utf-8" });
      else if (kind === "vtt") blob = new Blob([R.vtt(items)], { type: "text/vtt;charset=utf-8" });
      else if (kind === "strip") {
        const c = canvas(3600, 640);
        band(c, false);
        blob = await png(c);
      } else if (kind === "frame") {
        if (player.seeking) await wait(player, "seeked", task.signal, () => {});
        if (player.readyState < 2) throw Error("Wait for the preview to load and try again.");
        if (player.videoWidth * player.videoHeight > 36000000)
          throw Error("Frame export supports up to 36 megapixels.");
        const c = canvas(player.videoWidth, player.videoHeight);
        c.getContext("2d").drawImage(player, 0, 0);
        blob = await png(c);
      } else blob = await png(await sheet(items, cols, task.signal));
      task.signal.throwIfAborted();
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud is unavailable. Download the PNG instead.");
        $("cancel").hidden = true;
        await window.PZCCloudSave.save([{ name: filename, blob }], { folder: "Tools/Cut Atlas" });
      } else {
        const a = document.createElement("a");
        a.download = filename;
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      message(filename + " · " + Math.ceil(blob.size / 1024) + " KiB");
    } catch (e) {
      message(task.signal.aborted ? "Export cancelled." : e.message, true);
    } finally {
      job = null;
      buttons();
    }
  }
  for (const k of exports) $(k).onclick = () => save(k === "boardExport" ? "html" : k);
  readOptions();
  buttons();
  open();
})();
