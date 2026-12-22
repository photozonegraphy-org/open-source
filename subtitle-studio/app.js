"use strict";
(() => {
  const F = Subtitles,
    M = window.ReframeMedia,
    $ = (id) => document.getElementById("ss-" + id),
    number = (id) => $(id).valueAsNumber;
  const root = new URL(".", document.currentScript.src),
    panel = document.getElementById("lm"),
    board = $("board"),
    ctx = board.getContext("2d");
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
  const tabs = panel.querySelectorAll("[data-tab]"),
    sections = panel.querySelectorAll("#ss-tools section");
  let current = null,
    busy = false,
    job = null,
    anim = 0,
    time = 0,
    limit = null,
    selected = null,
    cues = [],
    warnings = [],
    history = [],
    future = [],
    page = 0,
    issues = false,
    hidden = false;
  let active = F.index([]),
    demoTrack = false,
    baseName = "captions",
    fileRev = 0;
  const sample = [
    [0, 2400, "At first light, the lake is still."],
    [2500, 4150, "Wind carves the sandstone."],
    [4250, 6400, "The city is already awake."],
    [6500, 7950, "A pause in the garden."],
    [8000, 10150, "A view from the Moon."],
    [10250, 12000, "And back to the water."],
  ].map(([start, end, text]) => ({ start, end, text }));
  const span = () =>
    current?.ready ? Math.round(current.duration * 1000) : Math.max(10000, ...cues.map((c) => c.end));
  const tick = () => Math.round(time * 1000);
  const fmt = (t) => F.clock(t);
  const clone = (obj) => JSON.parse(JSON.stringify(obj));
  function tab(i) {
    tabs.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    sections.forEach((el, k) => (el.hidden = k !== i));
  }
  tabs.forEach((b, i) => (b.onclick = () => tab(i)));
  function controls() {
    const s = current,
      lock = busy || !!s?.loading,
      ready = !!s?.ready;
    for (const e of panel.querySelectorAll("button,select,textarea,input")) e.disabled = lock;
    $("cancel").hidden = $("progress").hidden = !lock;
    $("cancel").disabled = false;
    if (!busy) {
      for (const id of ["file", "sub", "open", "import"]) $(id).disabled = false;
    }
    if (lock) return;
    for (const id of ["play", "speed", "close", "download", "cloud", "from", "to", "edge", "format"])
      $(id).disabled = !ready;
    $("mute").disabled = $("audio").disabled = !s?.audio;
    $("mute").textContent = !s?.audio ? "No audio" : s.video.muted ? "Unmute" : "Mute";
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    for (const id of ["text", "start", "end", "in", "out", "back", "forward", "remove", "split"])
      $(id).disabled = !selected;
    $("merge").disabled = !selected || selected === cues.at(-1);
    $("preview").disabled = !selected || !ready || selected.start >= span();
    for (const id of ["clear", "apply", "srt", "vtt", "txt"]) $(id).disabled = !cues.length;
    $("prev").disabled = page === 0;
    $("next").disabled = (page + 1) * 40 >= matches().length;
    $("hide").setAttribute("aria-pressed", String(hidden));
    $("hide").textContent = hidden ? "Show captions" : "Hide captions";
    $("issues").setAttribute("aria-pressed", String(issues));
  }
  function style() {
    return {
      face: $("font").value,
      bold: $("weight").value,
      color: $("color").value,
      bg: $("bg").value,
      opacity: number("opacity") / 100,
      size: number("size") / 100,
      y: number("position") / 100,
      outline: number("outline") / 100,
    };
  }
  // Use proportional layout so the same typography fits preview and export.
  let lastLayout;
  function captions(g, w, h, at, settings, strict = false) {
    const items = active(at);
    if (!items.length) return;
    const text = items.map((c) => c.text).join("\n");
    if (!text.trim()) return;
    if (text.length > 4000) {
      if (strict) throw Error("Too many simultaneous captions. Check overlapping times.");
      return "Too many overlapping captions";
    }
    const unit = Math.min(h, w * 1.4),
      st = settings;
    let px = unit * st.size,
      lines,
      lh,
      pad;
    g.save();
    const key = JSON.stringify([w, h, text, st.size, st.face, st.bold]);
    if (lastLayout?.key === key) {
      ({ px, lines, lh, pad } = lastLayout);
      g.font = st.bold + " " + px + "px " + st.face;
    } else {
      for (let k = 0; k <= 12; k++) {
        g.font = st.bold + " " + px + "px " + st.face;
        lines = F.wrap(text, w * 0.88, (s) => g.measureText(s).width);
        lh = px * 1.22;
        pad = px * 0.23;
        if (lh * lines.length + pad * 2 <= h * 0.92) break;
        if (k === 12) {
          g.restore();
          if (strict) throw Error("Text does not fit at " + fmt(at) + ". Split the caption.");
          return "Text too long · Split the caption";
        }
        px *= 0.84;
      }
      lastLayout = { key, px, lines, lh, pad };
    }
    const box = lines.length * lh + pad * 2,
      top = (h - box) * st.y;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    const width = Math.min(w * 0.97, Math.max(...lines.map((l) => g.measureText(l).width)) + pad * 3);
    g.globalAlpha = st.opacity;
    g.fillStyle = st.bg;
    g.fillRect((w - width) / 2, top, width, box);
    g.globalAlpha = 1;
    g.fillStyle = st.color;
    g.strokeStyle = "#000";
    g.lineWidth = Math.max(0.5, px * st.outline * 2);
    for (const [i, line] of lines.entries()) {
      const y = top + pad + (i + 0.53) * lh;
      if (st.outline) g.strokeText(line, w / 2, y, w * 0.91);
      g.fillText(line, w / 2, y, w * 0.91);
    }
    g.restore();
  }
  function paint() {
    const s = current,
      t = tick(),
      w = board.width,
      h = board.height;
    if (s?.ready && s.video.readyState >= 2) ctx.drawImage(s.video, 0, 0, w, h);
    else if (!s?.ready) {
      ctx.fillStyle = "#142638";
      ctx.fillRect(0, 0, w, h);
    } else return;
    const notice = hidden ? null : captions(ctx, w, h, t, style());
    $("badge").textContent = notice || (hidden ? "Captions hidden" : s?.ready ? "Preview" : "Subtitle preview");
    $("clock").textContent = fmt(t);
    $("scrub").value = t;
    $("needle").style.left = "calc(" + (100 * t) / span() + "% - 1px)";
    for (const b of $("list").children)
      if (b.dataset.i !== undefined) {
        const c = cues[+b.dataset.i];
        b.classList.toggle("active", c.start <= t && c.end > t);
      }
  }
  function stop() {
    cancelAnimationFrame(anim);
    limit = null;
    current?.video?.pause();
    $("play").textContent = "Play";
  }
  function seek(t) {
    stop();
    time = F.clamp(Math.round(t), 0, span()) / 1000;
    if (current?.ready) current.video.currentTime = time;
    paint();
  }
  function play(until = null) {
    const s = current,
      v = s.video;
    if (until === null && !v.paused) return stop();
    if (tick() >= span() - 1) seek(0);
    limit = until;
    function loop() {
      if (current !== s || v.paused) return;
      time = v.currentTime;
      if (limit !== null && tick() >= limit) {
        seek(limit - 1);
        return;
      }
      paint();
      anim = requestAnimationFrame(loop);
    }
    v.play()
      .then(() => {
        if (s === current && !v.paused) {
          $("play").textContent = "Pause";
          cancelAnimationFrame(anim);
          loop();
        }
      })
      .catch((e) => {
        if (s === current && e.name !== "AbortError") msg("Playback unavailable.", true);
      });
  }
  function matches() {
    const query = $("search").value.trim().toLowerCase();
    return cues
      .map((c, i) => i)
      .filter((i) => (!issues || warnings[i].length) && (!query || cues[i].text.toLowerCase().includes(query)));
  }
  function list() {
    const ids = matches();
    page = F.clamp(page, 0, Math.max(0, Math.ceil(ids.length / 40) - 1));
    $("page").textContent = ids.length
      ? page * 40 + 1 + "–" + Math.min(ids.length, (page + 1) * 40) + " of " + ids.length
      : "No results";
    const frag = document.createDocumentFragment();
    for (const i of ids.slice(page * 40, page * 40 + 40)) {
      const c = cues[i],
        b = document.createElement("button");
      b.dataset.i = i;
      b.setAttribute("aria-pressed", String(c === selected));
      for (const [tag, value] of [
        ["b", i + 1],
        ["time", fmt(c.start) + " – " + fmt(c.end)],
        ["span", c.text || "Empty caption"],
        ["small", warnings[i].join(" · ")],
      ]) {
        const el = document.createElement(tag);
        el.textContent = value;
        el.dir = "auto";
        b.append(el);
      }
      b.onclick = () => {
        selected = c;
        tab(0);
        seek(c.start);
        refresh();
      };
      frag.append(b);
    }
    if (!ids.length) {
      const p = document.createElement("p");
      p.textContent = cues.length
        ? "No matches. Try another search."
        : "Import subtitles or add your first caption.";
      frag.append(p);
    }
    $("list").replaceChildren(frag);
    const g = $("band").getContext("2d"),
      w = g.canvas.width,
      max = span();
    g.clearRect(0, 0, w, 56);
    for (const [i, c] of cues.entries()) {
      g.fillStyle = c === selected ? "#55dfb7" : warnings[i].length ? "#fbbd69" : "#649eb6";
      g.fillRect((w * c.start) / max, 9, Math.max(1, ((c.end - c.start) * w) / max - 2), 38);
    }
  }
  function refresh(typing = false) {
    cues.sort((a, b) => a.start - b.start);
    active = F.index(cues);
    warnings = F.review(cues, current?.ready ? span() : Infinity);
    const i = cues.indexOf(selected);
    if (!typing) {
      $("text").value = selected?.text || "";
      $("start").value = selected ? selected.start / 1000 : "";
      $("end").value = selected ? selected.end / 1000 : "";
    }
    $("title").textContent = selected ? "Caption " + (i + 1) : "Caption";
    const count = warnings.filter((x) => x.length).length;
    $("state").textContent = cues.length + " captions · " + count + " to review";
    $("duration").textContent = fmt(span());
    $("info").classList.toggle("warn", !!warnings[i]?.length);
    $("info").textContent = selected
      ? ((selected.end - selected.start) / 1000).toFixed(3) +
        " s · " +
        Math.ceil(([...selected.text].length * 1000) / (selected.end - selected.start)) +
        " chars/s" +
        (warnings[i].length ? " · " + warnings[i].join(" · ") : "")
      : "Add a caption or select one below.";
    $("scrub").max = span();
    if (!current?.ready) time = Math.min(time, span() / 1000);
    list();
    controls();
    paint();
  }
  function focusRow() {
    $("search").value = "";
    issues = false;
    page = Math.max(0, Math.floor(cues.indexOf(selected) / 40));
  }
  function snapshot() {
    return JSON.stringify([cues, cues.indexOf(selected), baseName, demoTrack]);
  }
  function remember() {
    history.push(snapshot());
    while (history.length > 60 || history.reduce((n, v) => n + v.length, 0) > 4000000) history.shift();
    future = [];
  }
  function revert(from, to) {
    if (!from.length) return;
    stop();
    to.push(snapshot());
    let i;
    [cues, i, baseName, demoTrack] = JSON.parse(from.pop());
    selected = cues[i] || null;
    focusRow();
    refresh();
    if (selected) seek(selected.start);
  }
  function edit(items, chosen) {
    F.validate(items);
    stop();
    remember();
    demoTrack = false;
    cues = items.sort((a, b) => a.start - b.start);
    selected = chosen;
    focusRow();
    refresh();
    msg("Track updated. Undo to revert.");
  }
  function attempt(fn) {
    try {
      fn();
    } catch (e) {
      refresh();
      msg(e.message, true);
    }
  }

  let typing = false;
  $("text").onblur = () => (typing = false);
  $("text").oninput = () => {
    if (!selected) return;
    const text = $("text").value;
    try {
      F.validate(cues.map((c) => (c === selected ? { ...c, text } : c)));
    } catch (e) {
      $("text").value = selected.text;
      return msg(e.message, true);
    }
    if (!typing) {
      remember();
      typing = true;
    }
    selected.text = text;
    demoTrack = false;
    refresh(true);
  };
  function change(props) {
    const item = { ...selected, ...props };
    edit(
      cues.map((c) => (c === selected ? item : c)),
      item,
    );
    seek(item.start);
  }
  for (const field of ["start", "end"])
    $(field).onchange = () => attempt(() => change({ [field]: Math.round(number(field) * 1000) }));
  $("in").onclick = () => attempt(() => change({ start: tick() }));
  $("out").onclick = () => attempt(() => change({ end: tick() }));
  for (const [id, delta] of [
    ["back", -100],
    ["forward", 100],
  ])
    $(id).onclick = () => attempt(() => change(F.retime([selected], delta, 1)[0]));
  $("add").onclick = () =>
    attempt(() => {
      const start = tick(),
        end = Math.min(
          start + 2000,
          cues.find((c) => c.start > start)?.start ?? F.maxTime,
          current ? span() : F.maxTime,
        );
      if (end <= start) throw Error("Move the playhead before the end.");
      const c = { start, end, text: "" };
      edit([...cues, c], c);
      tab(0);
      $("text").focus();
    });
  $("split").onclick = () =>
    attempt(() => {
      const c = selected,
        t = tick();
      if (t <= c.start || t >= c.end) throw Error("Seek inside this caption before splitting.");
      let i = $("text").selectionStart;
      if (i <= 0 || i >= c.text.length) {
        const target = ((t - c.start) / (c.end - c.start)) * c.text.length;
        const spaces = Array.from(c.text.matchAll(/\s+/g), (m) => m.index);
        i =
          spaces.sort((a, b) => Math.abs(target - a) - Math.abs(target - b))[0] ??
          F.clamp(Math.round(target), 1, c.text.length - 1);
      }
      if (/[\uDC00-\uDFFF]/.test(c.text[i])) i++;
      const a = { ...c, end: t, text: c.text.slice(0, i).trim() },
        b = { ...c, start: t, text: c.text.slice(i).trim() };
      if (!a.text || !b.text) throw Error("Place the text cursor between two words.");
      edit(
        cues.flatMap((x) => (x === c ? [a, b] : [x])),
        b,
      );
    });
  $("merge").onclick = () =>
    attempt(() => {
      const a = selected,
        b = cues[cues.indexOf(a) + 1],
        c = { ...a, end: Math.max(a.end, b.end), text: F.clean(a.text + "\n" + b.text) };
      edit(
        cues.filter((x) => x !== b).map((x) => (x === a ? c : x)),
        c,
      );
      seek(c.start);
    });
  $("remove").onclick = () => {
    const i = cues.indexOf(selected),
      items = cues.filter((x) => x !== selected);
    edit(items, items[i] || items.at(-1) || null);
  };
  $("preview").onclick = () => {
    seek(selected.start);
    play(selected.end);
  };
  $("clear").onclick = () => {
    edit([], null);
    seek(0);
  };
  $("undo").onclick = () => revert(history, future);
  $("redo").onclick = () => revert(future, history);
  $("issues").onclick = () => {
    issues = !issues;
    page = 0;
    list();
    controls();
  };
  $("search").oninput = () => {
    page = 0;
    list();
    controls();
  };
  $("prev").onclick = () => {
    page--;
    list();
    controls();
  };
  $("next").onclick = () => {
    page++;
    list();
    controls();
  };
  $("insert").onclick = () =>
    attempt(() => {
      const items = F.script($("script").value, tick(), number("seconds"));
      edit([...cues, ...items], items[0]);
      tab(0);
    });
  $("apply").onclick = () =>
    attempt(() => {
      if (!(number("scale") >= 1 && number("scale") <= 500 && Number.isFinite(number("offset"))))
        throw Error("Set a shift and a scale from 1 to 500%.");
      const items = F.retime(cues, number("offset"), number("scale") / 100);
      edit(items, items[cues.indexOf(selected)] || null);
      if (selected) seek(selected.start);
      $("offset").value = 0;
      $("scale").value = 100;
    });
  function updateStyle() {
    for (const id of ["size", "position", "outline", "opacity"]) $(id + "Val").textContent = $(id).value + "%";
    paint();
  }
  $("preset").onchange = () => {
    const values = [
      ["sans-serif", 700, "#ffffff", "#090e18", 78, 6, 90, 0],
      ["serif", 400, "#ffffff", "#14282e", 90, 6, 86, 0],
      ["sans-serif", 700, "#ffda36", "#000000", 0, 7, 91, 7],
      ["sans-serif", 400, "#ffffff", "#000000", 0, 5, 94, 4],
    ][$("preset").selectedIndex];
    ["font", "weight", "color", "bg", "opacity", "size", "position", "outline"].forEach(
      (id, i) => ($(id).value = values[i]),
    );
    updateStyle();
  };
  sections[1].oninput = updateStyle;
  function place(e) {
    if (!board.hasPointerCapture(e.pointerId) || busy || current?.loading) return;
    const r = board.getBoundingClientRect(),
      height = Math.min(r.height, (r.width * board.height) / board.width);
    $("position").value = Math.round(50 + (100 * (e.clientY - r.top - r.height / 2)) / height);
    updateStyle();
  }
  board.onpointerdown = (e) => {
    if (e.button === 0 && !busy && !current?.loading) {
      board.setPointerCapture(e.pointerId);
      place(e);
    }
  };
  board.onpointermove = place;
  $("play").onclick = () => play();
  $("scrub").oninput = () => seek(number("scrub"));
  $("speed").onchange = () => (current.video.playbackRate = +$("speed").value);
  $("mute").onclick = () => {
    current.video.muted = !current.video.muted;
    controls();
  };
  $("hide").onclick = () => {
    hidden = !hidden;
    controls();
    paint();
  };
  function stem(file) {
    return (
      file.name
        .replace(/\.[^.]+$/, "")
        .replace(/[^\p{L}\p{N}_-]/gu, "_")
        .slice(0, 75) || "captions"
    );
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  for (const kind of ["srt", "vtt", "txt"])
    $(kind).onclick = () =>
      attempt(() => {
        const text = F.serialize(cues, kind);
        download(
          new Blob([text], { type: (kind === "vtt" ? "text/vtt" : "text/plain") + ";charset=utf-8" }),
          baseName + "." + kind,
        );
        msg("Exported " + cues.length + " captions.");
      });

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
    board.width = 960;
    board.height = 540;
    time = 0;
    $("name").textContent = "Drop a video or subtitles";
    $("to").value = "";
    $("from").value = 0;
    refresh();
    msg("Open a video or edit subtitles on their own.");
  }
  async function open(file) {
    if (busy) return;
    close();
    const demo = !file,
      s = (current = { loading: true, controller: new AbortController(), demo });
    $("progress").removeAttribute("value");
    $("name").textContent = file?.name || "Subtitle example";
    msg("Reading video…");
    controls();
    try {
      if (!M || !window.VideoDecoder) throw Error("Use Chrome or Edge over HTTPS with WebCodecs enabled.");
      if (demo) {
        const r = await fetch(new URL("../cut-atlas/example.webm", root), { signal: s.controller.signal });
        if (!r.ok) throw Error("Example unavailable.");
        file = new File([await r.blob()], "Six scenes.webm", { type: "video/webm" });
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
      if (
        !v.videoWidth ||
        !v.videoHeight ||
        v.videoWidth * v.videoHeight > 12000000 ||
        Math.max(v.videoWidth, v.videoHeight) > 8192
      )
        throw Error("Choose footage up to 12 MP and 8192 px per side.");
      const duration = F.ms(v.duration);
      if (!Number.isFinite(duration) || duration < 0.1 || duration >= 360000)
        throw Error("Choose a seekable clip between 0.1 seconds and 100 hours.");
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
      board.width = Math.max(1, Math.round(s.w * scale));
      board.height = Math.max(1, Math.round(s.h * scale));
      $("from").max = $("to").max = duration;
      $("from").value = 0;
      $("to").value = Math.min(60, duration);
      $("name").textContent = file.name + " · " + s.w + " × " + s.h;
      v.playbackRate = +$("speed").value;
      v.onseeked = () => {
        if (current === s) paint();
      };
      v.onended = () => {
        if (current === s) {
          stop();
          time = duration;
          paint();
        }
      };
      if (demo || demoTrack) {
        if (cues.length) remember();
        cues = demo ? clone(sample) : [];
        selected = cues[0] || null;
        demoTrack = demo;
        focusRow();
      }
      if (demo || !cues.length) baseName = stem(file);
      hidden = false;
      refresh();
      msg(
        demo
          ? "Play the example or choose a caption below to edit."
          : cues.length
            ? "Check subtitle timing against your video."
            : "Import subtitles, paste a script in Sync or add a caption.",
      );
    } catch (e) {
      if (s === current) {
        close();
        msg(e.message + " Try another local video.", true);
      }
    }
  }
  async function save(cloud) {
    const s = current;
    if (!s?.ready || busy) return;
    const start = number("from"),
      end = number("to"),
      duration = end - start;
    if (!(start >= 0 && end <= s.duration && start < end))
      return msg("Set a valid interval within the video.", true);
    const items = cues.filter((c) => c.start < Math.round(end * 1000) && c.end > Math.round(start * 1000));
    if (!items.length || items.some((c) => !F.clean(c.text)))
      return msg("Include at least one caption and fill any empty captions in the interval.", true);
    if (duration > 60.000001) return msg("Choose an interval up to 60 seconds for export.", true);
    stop();
    busy = true;
    const task = (job = { canceled: false });
    const factor = Math.min(1, +$("edge").value / Math.max(s.w, s.h)),
      settings = style();
    const [w, h] = [s.w, s.h].map((n) => Math.max(2, 2 * Math.round((n * factor) / 2))),
      format = $("format").value,
      mp4 = format === "mp4",
      audio = !!s.audio && $("audio").value === "keep";
    const bitrate = Math.round(F.clamp(w * h * 5, 500000, 20000000));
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
            // Conversion passes trim-relative timestamps. Caption times are absolute.
            sample.draw(g, 0, 0, w, h);
            captions(g, w, h, Math.round((start + sample.timestamp) * 1000), settings, true);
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
        name = stem(s.file) + "-captioned." + format;
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a copy instead.");
        $("cancel").hidden = true;
        await window.PZCCloudSave.save([{ blob, name }], { folder: "Tools/Captioned Videos" });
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

  $("cancel").onclick = () => {
    if (!job) {
      fileRev++;
      return close();
    }
    job.canceled = true;
    if (job.conversion?.state === "executing") job.conversion.cancel().catch(() => {});
    msg("Canceling…");
  };

  async function load(files) {
    if (busy || !files.length) return;
    const rev = ++fileRev;
    const subs = files.filter((f) => /\.(srt|vtt|txt)$/i.test(f.name)),
      videos = files.filter((f) => !subs.includes(f));
    if (videos.length > 1 || subs.length > 1)
      return msg("Choose one video and one subtitle file at a time.", true);
    const f = subs[0];
    try {
      let items;
      if (f) {
        if (f.size > 2097152) throw Error("Use a subtitle file up to 2 MiB.");
        const text = new TextDecoder("utf-8", { fatal: true }).decode(await f.arrayBuffer());
        if (rev !== fileRev || busy) return;
        items = /\.txt$/i.test(f.name) ? F.script(text, 0, 3) : F.parse(text);
      }
      if (videos.length) await open(videos[0]);
      if (!items || rev !== fileRev || busy) return;
      if (!videos.length && (current?.demo || current?.loading)) close();
      edit(items, items[0]);
      baseName = stem(f);
      hidden = false;
      seek(selected.start);
      tab(0);
      controls();
      msg(
        "Loaded " +
          f.name +
          " · " +
          items.length +
          " captions." +
          (videos.length && !current ? " Video unavailable. Open another video." : ""),
      );
    } catch (e) {
      msg(e.message + " Check your UTF-8 subtitle file.", true);
    }
  }
  $("close").onclick = close;
  for (const [id, input] of [
    ["open", "file"],
    ["import", "sub"],
  ]) {
    $(id).onclick = () => $(input).click();
    $(input).onchange = (e) => {
      const files = Array.from(e.target.files);
      e.target.value = "";
      load(files);
    };
  }
  $("example").onclick = () => {
    fileRev++;
    open();
  };
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      panel.classList.add("ss-drop");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) panel.classList.remove("ss-drop");
  });
  document.addEventListener("drop", (e) => {
    panel.classList.remove("ss-drop");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    load(Array.from(e.dataTransfer.files));
  });
  updateStyle();
  refresh();
  open();
})();
