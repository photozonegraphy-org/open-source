(() => {
  "use strict";
  const $ = (id) => document.getElementById("aj-" + id),
    root = document.getElementById("lm"),
    player = $("audio"),
    canvas = $("wave"),
    ctx = canvas.getContext("2d");
  const { rate, maxClips, limit, example, schedule, stamp, chapters } = PhotoZoneJoin;
  let resumeAt = 0;
  const worker = new Worker("./worker.js?v=1");
  let clips = [],
    selected = 0,
    nextKey = 1,
    demo = true,
    loading = false,
    history = [],
    future = [],
    plan = null,
    peaks = null,
    url = null,
    revision = 0,
    busy = false,
    queued = false,
    timer,
    animation,
    dragIndex = null,
    stopAt = Infinity;
  const error = (s) => ($("error").textContent = s),
    status = (s) => ($("status").textContent = s);
  const seconds = (n) => Number((n / rate).toFixed(6));
  const title = (clip) => clip.name || "Untitled";
  function snapshot() {
    return { clips: clips.map((c) => ({ ...c })), selected };
  }
  function record() {
    history.push(snapshot());
    if (history.length > 32) history.shift();
    future = [];
  }
  function travel(back) {
    const from = back ? history : future,
      to = back ? future : history;
    if (!from.length) return;
    to.push(snapshot());
    const previous = from.pop();
    clips = previous.clips;
    selected = previous.selected;
    refresh();
  }
  function retain() {
    const keys = new Set(
      [...clips, ...history.flatMap((x) => x.clips), ...future.flatMap((x) => x.clips)].map((c) => c.key),
    );
    worker.postMessage({ retain: [...keys] });
  }
  function resetPlayer() {
    player.pause();
    stopAt = Infinity;
    if (url) {
      player.removeAttribute("src");
      player.load();
      URL.revokeObjectURL(url);
      url = null;
    }
    peaks = null;
    for (const key of ["save", "chapters", "hear", "split"]) $(key).disabled = true;
  }
  function options() {
    return {
      bits: Number($("bits").value),
      mono: $("mono").checked,
      level: $("level").value,
      fadeIn: $("in").valueAsNumber,
      fadeOut: $("out").valueAsNumber,
    };
  }
  function request() {
    if (!queued || busy || !plan) return;
    queued = false;
    busy = true;
    worker.postMessage({ id: revision, clips, options: options() });
  }
  function update(keepPosition = false) {
    if (!keepPosition) resumeAt = 0;
    else if (url) resumeAt = player.currentTime;
    clearTimeout(timer);
    revision++;
    queued = false;
    resetPlayer();
    error("");
    plan = null;
    try {
      if (!clips.length) {
        status("No audio loaded.");
        return;
      }
      plan = schedule(clips);
      status("Mixing…");
      timer = setTimeout(() => {
        queued = true;
        request();
      }, 120);
    } catch (e) {
      error(e.message);
      status("Check clip settings.");
    } finally {
      $("summary").textContent =
        clips.length + " clip" + (clips.length === 1 ? "" : "s") + (plan ? " · " + stamp(plan.frames) : "");
      $("undo").disabled = !history.length;
      $("redo").disabled = !future.length;
      draw();
      describe();
    }
  }
  worker.onerror = () => {
    resetPlayer();
    status("Audio processing stopped.");
    error("Reload the editor to restart the audio worker.");
  };
  worker.onmessage = ({ data }) => {
    busy = false;
    if (data.id !== revision) {
      request();
      return;
    }
    if (data.error) {
      status("Mix unavailable.");
      error(data.error);
      return;
    }
    peaks = data.peaks;
    const wav = new Blob([data.buffer], { type: "audio/wav" });
    url = URL.createObjectURL(wav);
    player.src = url;
    if (resumeAt > 0 && resumeAt < plan.frames / rate) player.currentTime = resumeAt;
    $("save").disabled = $("chapters").disabled = false;
    $("split").disabled = clips.length >= maxClips;
    $("hear").disabled = clips.length < 2;
    const peak = data.peak ? (20 * Math.log10(data.peak)).toFixed(1) + " dBFS" : "silent";
    status(
      (demo ? "Example · " : "") +
        "Ready · " +
        ($("mono").checked ? "Mono" : "Stereo") +
        " · Peak " +
        peak +
        " · " +
        (wav.size / 1e6).toFixed(2) +
        " MB WAV" +
        (Math.abs(data.db) > 0.01 ? " · Master adjustment " + data.db.toFixed(1) + " dB" : ""),
    );
    if (data.peak > 1.00001) error("The mix clips. Lower clip gain or enable peak control in Output.");
    draw();
  };
  function addSource(name, channels) {
    const key = nextKey++,
      length = channels[0].length;
    worker.postMessage(
      { add: { key, channels } },
      channels.map((c) => c.buffer),
    );
    return {
      key,
      length,
      from: 0,
      to: length,
      name: name.slice(0, 100) || "Untitled",
      gain: 0,
      mode: "cut",
      ms: 500,
    };
  }
  function resetOutput() {
    for (const id of ["bits", "level"]) $(id).selectedIndex = 0;
    $("in").value = $("out").value = 0;
    $("mono").checked = false;
  }
  function replaceExample() {
    if (
      !demo &&
      clips.length &&
      !confirm("Replace this mix with the example? Your current edits will be cleared.")
    )
      return;
    clips = ["Opening theme", "Main passage", "Closing theme"].map((name, i) => ({
      ...addSource(name, example(i)),
      mode: i === 0 ? "power" : i === 1 ? "gap" : "cut",
      ms: i === 1 ? 250 : 500,
    }));
    demo = true;
    history = [];
    future = [];
    selected = 0;
    resetOutput();
    $("warning").textContent = "";
    refresh();
  }
  async function importFiles(files) {
    if (loading || !files.length) return;
    loading = true;
    root.inert = true;
    player.pause();
    const added = [],
      skipped = [];
    const before = demo ? [] : clips;
    let length = [...new Map(before.map((c) => [c.key, c.length])).values()].reduce((a, b) => a + b, 0);
    try {
      for (const file of files) {
        if (before.length + added.length === maxClips) {
          skipped.push("Clip limit reached. Remaining files skipped.");
          break;
        }
        if (!file.size || file.size > 50000000) {
          skipped.push(file.name + " is empty or over 50 MB.");
          continue;
        }
        status("Reading " + file.name + "…");
        try {
          const decoder = new OfflineAudioContext(1, 1, rate);
          const audio = await decoder.decodeAudioData(await file.arrayBuffer());
          if (!audio.length || audio.numberOfChannels > 2 || audio.length + length > limit) {
            skipped.push(file.name + " exceeds the mono/stereo or 5-minute source limit.");
            continue;
          }
          const channels = Array.from({ length: audio.numberOfChannels }, (_, i) =>
            audio.getChannelData(i).slice(),
          );
          added.push(addSource(file.name.replace(/\.[^.]+$/, ""), channels));
          length += audio.length;
        } catch {
          skipped.push("Could not decode " + file.name + ". Try WAV or MP3.");
        }
      }
      if (added.length) {
        history = [];
        future = [];
        selected = before.length;
        if (demo) resetOutput();
        demo = false;
        clips = before.concat(added);
        tab("clip");
        refresh();
      } else update();
    } finally {
      loading = false;
      root.inert = false;
      $("warning").textContent =
        skipped.slice(0, 3).join(" ") + (skipped.length > 3 ? " More files skipped." : "");
    }
  }
  function tab(id) {
    for (const b of root.querySelectorAll("[data-tab]")) {
      const active = b.dataset.tab === id;
      b.setAttribute("aria-pressed", active);
      $(b.dataset.tab).hidden = !active;
    }
  }
  function describe() {
    const c = clips[selected];
    if (!c) return;
    $("db").textContent = c.gain + " dB";
    $("ms").disabled = c.mode === "cut";
    const part = plan?.parts[selected];
    $("note").textContent =
      selected === clips.length - 1
        ? "Last clip. This transition will apply if another clip follows."
        : !part
          ? "Check trim or transition times."
          : c.mode === "gap"
            ? "Adds " + c.ms + " ms of silence."
            : c.mode === "cut"
              ? "Starts the next clip immediately."
              : "Overlap " + Math.round(part.overlap / 48) + " ms. Limited to half of the shorter clip.";
  }
  function inspector() {
    const c = clips[selected];
    for (const el of $("clip").querySelectorAll("input,button,select")) el.disabled = !c;
    for (const id of ["name", "from", "to", "gain", "mode", "ms"]) {
      $(id).value = c ? (id === "from" || id === "to" ? seconds(c[id]) : c[id]) : "";
    }
    $("original").textContent = c ? "Source " + stamp(c.length) : "Select a clip";
    $("duplicate").disabled = !c || clips.length >= maxClips;
    $("split").disabled = !url || clips.length >= maxClips;
    if (!c) {
      $("note").textContent = "";
      $("db").textContent = "";
    }
    describe();
  }
  function move(from, to) {
    if (!Number.isInteger(from) || from === to || to < 0 || to >= clips.length) return;
    record();
    clips.splice(to, 0, clips.splice(from, 1)[0]);
    selected = to;
    refresh();
  }
  function rowInfo(c, i) {
    const at = plan?.parts[i];
    return (
      (at ? "At " + stamp(at.start) + " · " : "") +
      (c.to > c.from ? stamp(c.to - c.from) + " long" : "Check trim") +
      (i === clips.length - 1
        ? ""
        : " · " + { cut: "Cut", gap: "Silence", linear: "Linear", power: "Equal power" }[c.mode])
    );
  }
  function rows() {
    $("list").replaceChildren();
    $("empty").hidden = !!clips.length;
    clips.forEach((c, i) => {
      const li = document.createElement("li");
      li.draggable = true;
      li.classList.toggle("current", i === selected);
      const button = document.createElement("button"),
        index = document.createElement("strong"),
        label = document.createElement("span"),
        details = document.createElement("small");
      button.className = "aj-choose";
      index.textContent = String(i + 1).padStart(2, "0");
      label.textContent = title(c);
      details.textContent = rowInfo(c, i);
      button.append(index, label, details);
      li.append(button);
      button.setAttribute("aria-current", i === selected ? "true" : "false");
      button.onclick = () => {
        selected = i;
        tab("clip");
        inspector();
        for (const [j, row] of Array.from($("list").children).entries()) {
          row.classList.toggle("current", j === selected);
          row.firstChild.setAttribute("aria-current", String(j === selected));
        }
        draw();
      };
      for (const dir of [-1, 1]) {
        const b = document.createElement("button");
        b.textContent = dir === -1 ? "↑" : "↓";
        b.setAttribute("aria-label", "Move clip " + (i + 1) + (dir === -1 ? " earlier" : " later"));
        b.disabled = !clips[i + dir];
        b.onclick = () => {
          move(i, i + dir);
          $("list").children[selected].firstChild.focus();
        };
        li.append(b);
      }
      li.ondragstart = (e) => {
        dragIndex = i;
        e.dataTransfer.setData("text/plain", String(i));
        e.dataTransfer.effectAllowed = "move";
      };
      li.ondragover = (e) => {
        if (dragIndex !== null) {
          e.preventDefault();
          li.classList.add("over");
        }
      };
      li.ondragleave = () => li.classList.remove("over");
      li.ondragend = () => {
        dragIndex = null;
        li.classList.remove("over");
      };
      li.ondrop = (e) => {
        if (dragIndex !== null) {
          e.preventDefault();
          e.stopPropagation();
          move(dragIndex, i);
          dragIndex = null;
          li.classList.remove("over");
        }
      };
      $("list").append(li);
    });
  }
  function refresh() {
    update();
    inspector();
    rows();
    retain();
  }
  for (const id of ["name", "from", "to", "gain", "ms", "mode"]) {
    const el = $(id);
    el.oninput = () => {
      const c = clips[selected];
      if (!c) return;
      if (!el.dataset.editing) {
        record();
        el.dataset.editing = "1";
      }
      c[id] =
        id === "name" || id === "mode"
          ? el.value
          : id === "gain" || id === "ms"
            ? el.valueAsNumber
            : Math.round(el.valueAsNumber * rate);
      if (id === "mode" && c.mode === "cut" && (!Number.isInteger(c.ms) || c.ms < 0 || c.ms > 5000)) {
        c.ms = 500;
        $("ms").value = 500;
      }
      if (id === "name") {
        $("undo").disabled = false;
        $("redo").disabled = true;
        rows();
        return;
      }
      update(true);
      rows();
    };
    el.onblur = el.onchange = () => delete el.dataset.editing;
  }
  $("full").onclick = () => {
    record();
    const c = clips[selected];
    c.from = 0;
    c.to = c.length;
    refresh();
  };
  $("all").onclick = () => {
    record();
    const { mode, ms } = clips[selected];
    for (const c of clips) Object.assign(c, { mode, ms });
    refresh();
  };
  $("remove").onclick = () => {
    record();
    clips.splice(selected, 1);
    selected = Math.max(0, Math.min(selected, clips.length - 1));
    refresh();
  };
  $("duplicate").onclick = () => {
    if (clips.length >= maxClips) return;
    record();
    clips.splice(selected + 1, 0, { ...clips[selected] });
    selected++;
    refresh();
  };
  $("split").onclick = () => {
    if (!plan || clips.length >= maxClips) return;
    const c = clips[selected],
      pos = Math.round(player.currentTime * rate) - plan.parts[selected].start + c.from;
    if (pos <= c.from || pos >= c.to) {
      error("Seek inside the selected clip to split it.");
      return;
    }
    record();
    clips.splice(selected + 1, 0, { ...c, from: pos, name: title(c) + " (2)" });
    c.to = pos;
    c.mode = "cut";
    selected++;
    refresh();
  };
  $("undo").onclick = () => travel(true);
  $("redo").onclick = () => travel(false);
  $("clear").onclick = () => {
    if (!demo && clips.length && !confirm("Clear all clips and edit history?")) return;
    clips = [];
    selected = 0;
    history = [];
    future = [];
    demo = false;
    $("warning").textContent = "";
    resetOutput();
    refresh();
  };

  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!plan) return;
    const x = (n) => (w * n) / plan.frames;
    const colors = ["#78e5c8", "#acbaff", "#ffc478"];
    const mid = h * 0.52;
    ctx.textAlign = "left";
    ctx.font = "bold 12px system-ui";
    for (const [i, part] of plan.parts.entries()) {
      const left = x(part.start),
        width = x(part.end - part.start);
      ctx.fillStyle = colors[i % 3] + (i === selected ? "35" : "16");
      ctx.fillRect(left, 0, width, h);
      ctx.fillStyle = colors[i % 3];
      ctx.fillRect(left, 0, width, i === selected ? 4 : 2);
      if (width > 34) ctx.fillText(String(i + 1).padStart(2, "0"), left + 8, 22);
      if (part.overlap) {
        ctx.strokeStyle = "#ffffff87";
        ctx.beginPath();
        for (const y of [32, h - 27]) {
          ctx.moveTo(x(part.end - part.overlap), y);
          ctx.lineTo(x(part.end), h + 5 - y);
        }
        ctx.stroke();
      }
    }
    if (peaks) {
      let i = 0;
      for (let p = 0; p < w; p++) {
        while (i + 1 < clips.length && p >= x(plan.parts[i + 1].start)) i++;
        let peak = 0;
        for (let k = Math.floor((p * peaks.length) / w); k < Math.ceil(((p + 1) * peaks.length) / w); k++)
          peak = Math.max(peak, peaks[k]);
        const half = Math.max(0.6, (peak * (h - 62)) / 2);
        ctx.fillStyle = colors[i % 3];
        ctx.fillRect(p, mid - half, 1, 2 * half);
      }
    }
    const n = Math.max(1, Math.floor(w / 95));
    ctx.fillStyle = "#d9e7f3";
    ctx.font = "12px system-ui";
    for (let i = 0; i <= n; i++) {
      ctx.textAlign = i === 0 ? "left" : i === n ? "right" : "center";
      ctx.fillText(stamp((plan.frames * i) / n), i === 0 ? 6 : i === n ? w - 6 : (w * i) / n, h - 8);
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(x(player.currentTime * rate), 0, 2, h);
  }
  canvas.onclick = (e) => {
    if (url && plan) {
      stopAt = Infinity;
      player.currentTime =
        (((e.clientX - canvas.getBoundingClientRect().left) / canvas.clientWidth) * plan.frames) / rate;
      draw();
    }
  };
  function animate() {
    if (player.currentTime >= stopAt) {
      player.pause();
      stopAt = Infinity;
    }
    draw();
    if (!player.paused) animation = requestAnimationFrame(animate);
  }
  player.onplay = () => {
    cancelAnimationFrame(animation);
    animate();
  };
  player.onpause = () => {
    if (player.paused) stopAt = Infinity;
    draw();
  };
  player.onseeked = draw;
  player.onerror = () => {
    if (url) error("Cannot play this WAV. Try 16-bit output.");
  };
  $("loop").onchange = () => (player.loop = $("loop").checked);
  $("hear").onclick = async () => {
    const i = Math.min(selected, clips.length - 2);
    const a = plan.parts[i],
      b = plan.parts[i + 1];
    player.loop = $("loop").checked = false;
    player.currentTime = Math.max(a.start, Math.min(a.end, b.start) - rate * 1.5) / rate;
    stopAt = Math.min(b.end, Math.max(a.end, b.start) + rate * 1.5) / rate;
    try {
      await player.play();
    } catch (e) {
      if (url) error("Press Play to hear the transition.");
    }
  };
  function download(href, ext) {
    const link = document.createElement("a");
    link.href = href;
    link.download =
      ($("filename")
        .value.replace(/[\\/:*?"<>|]/g, "-")
        .trim() || "joined-audio") + ext;
    link.click();
  }
  $("save").onclick = () => {
    if (url) download(url, ".wav");
  };
  $("chapters").onclick = () => {
    const href = URL.createObjectURL(
      new Blob([chapters(clips.map((c) => ({ ...c, name: title(c) })))], { type: "text/plain;charset=utf-8" }),
    );
    download(href, "-chapters.txt");
    setTimeout(() => URL.revokeObjectURL(href), 10000);
  };
  for (const b of root.querySelectorAll("[data-tab]")) b.onclick = () => tab(b.dataset.tab);
  for (const id of ["in", "out", "level", "bits", "mono"]) $(id).oninput = () => update(true);
  $("defaults").onclick = () => {
    resetOutput();
    update();
  };
  $("example").onclick = replaceExample;
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    importFiles([...e.target.files]);
    e.target.value = "";
  };
  document.onpaste = (e) => {
    if (e.clipboardData?.files.length) {
      e.preventDefault();
      importFiles([...e.clipboardData.files]);
    }
  };
  document.ondragover = (e) => {
    e.preventDefault();
    if (dragIndex === null) root.classList.add("lm-drop");
  };
  document.ondragleave = (e) => {
    if (!e.relatedTarget) root.classList.remove("lm-drop");
  };
  document.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    importFiles([...e.dataTransfer.files]);
  };
  new ResizeObserver(draw).observe(canvas);
  if (parent !== window)
    new ResizeObserver(() =>
      parent.postMessage(
        { type: "pz-join-size", height: Math.ceil(root.getBoundingClientRect().height) },
        "https://photozonegraphy.com",
      ),
    ).observe(root);
  replaceExample();
})();
