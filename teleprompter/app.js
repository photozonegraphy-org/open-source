/* PhotoZone Teleprompter | MIT */
(() => {
  "use strict";
  const E = window.PZPrompter,
    root = document.getElementById("lm"),
    $ = (id) => document.getElementById("tp-" + id),
    val = (id) => $(id).value,
    num = (id) => Number(val(id)),
    yes = (id) => $(id).checked;
  const deck = $("deck"),
    screen = $("screen"),
    paper = $("paper"),
    scroll = $("scroll"),
    field = $("text");
  const sample =
    "The best light often arrives before the sun clears the horizon.\n\nToday, we’ll start with a wide shot of the shoreline. Watch how the color changes as the waves move across the sand.\n\nNow step closer. Lower the camera until the reflection fills the frame.\n\nTake one more picture before you leave. Sometimes the last frame is the one you keep.";
  let doc = E.parse(""),
    timing = E.timeline(doc, 140, 1),
    points = [],
    rows = [],
    position = 0,
    state = "paused",
    last = 0,
    deadline = 0,
    raf = 0,
    layoutId = 0,
    version = 0,
    pending = null;
  const status = (message, error = false) => {
    $("status").textContent = message;
    $("status").dataset.error = String(error);
  };
  const pace = () => Number(num("pace").toFixed(2)) + " WPM";
  function tab(name) {
    for (const b of root.querySelectorAll("[data-tab]")) {
      const active = b.dataset.tab === name;
      b.setAttribute("aria-pressed", String(active));
      $(b.dataset.tab).hidden = !active;
    }
  }
  for (const b of root.querySelectorAll("[data-tab]")) b.onclick = () => tab(b.dataset.tab);
  function draw() {
    const y = (screen.clientHeight * num("eye")) / 100 - E.offset(points, position);
    scroll.style.transform = "translate3d(0," + y + "px,0)";
    const now = position >= timing.duration ? E.clock(Math.ceil(timing.duration - 1e-7)) : E.clock(position);
    if ($("now").textContent !== now) $("now").textContent = now;
    const value = timing.duration ? Math.round((position / timing.duration) * 10000) : 0;
    if (num("position") !== value) $("position").value = String(value);
    const index = doc.cues.length ? E.lookup(timing.cues, position, "start") : -1;
    if (index !== $("cue").selectedIndex) $("cue").selectedIndex = index;
    $("prev").disabled = index <= 0;
    $("next").disabled = index < 0 || index >= doc.cues.length - 1;
  }
  function measure() {
    cancelAnimationFrame(layoutId);
    layoutId = requestAnimationFrame(() => {
      const range = document.createRange(),
        base = scroll.getBoundingClientRect();
      rows = doc.cues.map((cue, i) => {
        const node = scroll.children[i].firstChild,
          lines = [];
        for (let word = 0; word < cue.marks.length; word++) {
          const j = cue.marks[word];
          const end = cue.marks[word + 1] ?? cue.text.length;
          range.setStart(node, j);
          range.setEnd(node, j + (cue.text.slice(j, end).trimEnd().length || 1));
          const rects = range.getClientRects();
          for (let part = 0; part < rects.length; part++) {
            const r = rects[part],
              center = (r.top + r.bottom) / 2;
            if (!r.height) continue;
            const y = yes("vertical") ? base.bottom - center : center - base.top;
            if (!lines.length || Math.abs(lines.at(-1).y - y) > num("size") * 0.5)
              lines.push({ word: word + part / rects.length, y });
          }
        }
        return lines.length ? lines : [{ word: 0, y: 0 }];
      });
      points = E.anchors(rows, timing);
      draw();
    });
  }
  function playLabel() {
    $("play").textContent =
      state === "count"
        ? "Cancel"
        : state === "play"
          ? "Pause"
          : position >= timing.duration && timing.duration
            ? "Replay"
            : position
              ? "Resume"
              : "Play";
    $("countdown").hidden = state !== "count";
  }
  function pause(note) {
    cancelAnimationFrame(raf);
    state = "paused";
    playLabel();
    if (note) status(note);
  }
  function tick(now) {
    if (state === "paused") return;
    if (state === "count") {
      if (now < deadline) {
        const remaining = String(Math.ceil((deadline - now) / 1000));
        if ($("countdown").textContent !== remaining) $("countdown").textContent = remaining;
        raf = requestAnimationFrame(tick);
        return;
      }
      last = deadline;
      state = "play";
      playLabel();
      status("Playing · Click the script to pause.");
    }
    position += Math.max(0, now - last) / 1000;
    last = now;
    if (position >= timing.duration) {
      if (yes("loop")) position %= timing.duration;
      else {
        position = timing.duration;
        draw();
        pause("End of script. Replay to start another take.");
        return;
      }
    }
    draw();
    raf = requestAnimationFrame(tick);
  }
  function toggle() {
    if (state !== "paused") {
      pause(state === "count" ? "Countdown canceled." : "Paused.");
      return;
    }
    if (!timing.duration) return;
    if (position >= timing.duration) position = 0;
    const delay = position === 0 ? num("delay") : 0;
    last = performance.now();
    state = delay ? "count" : "play";
    deadline = last + delay * 1000;
    if (delay) $("countdown").textContent = String(delay);
    status(delay ? "Get ready…" : "Playing · Click the script to pause.");
    draw();
    playLabel();
    raf = requestAnimationFrame(tick);
  }
  function seek(t, note) {
    pause();
    position = E.clamp(t, 0, timing.duration);
    draw();
    playLabel();
    status(note || "Paused at " + E.clock(position) + ".");
  }
  function jump(index) {
    if (!timing.cues.length) return;
    const i = E.clamp(index, 0, timing.cues.length - 1);
    seek(timing.cues[i].start, "Cue " + (i + 1) + " of " + timing.cues.length + ". Press Play to continue.");
  }
  function updateTiming(reset = false) {
    const next = E.timeline(doc, num("pace"), num("gap"));
    position = reset ? 0 : E.remap(timing, next, position);
    timing = next;
    points = E.anchors(rows, timing);
    $("speed").textContent = pace();
    $("pace-value").textContent = pace();
    $("end").textContent = E.clock(Math.ceil(timing.duration - 1e-7));
    draw();
    playLabel();
  }
  function rebuild(note) {
    pause();
    version++;
    pending = null;
    $("confirm").hidden = true;
    let error = "";
    try {
      doc = E.parse(field.value);
    } catch (e) {
      doc = E.parse("");
      error = e.message;
    }
    rows = [];
    points = [];
    scroll.replaceChildren();
    $("cue").replaceChildren();
    doc.cues.forEach((c, i) => {
      const p = document.createElement("p");
      p.dir = "auto";
      p.textContent = c.text;
      scroll.append(p);
      $("cue").add(new Option(i + 1 + " · " + c.text.substring(0, 45), String(i)));
    });
    $("count").textContent =
      doc.total.toLocaleString() + " words · " + doc.cues.length + (doc.cues.length === 1 ? " cue" : " cues");
    for (const id of ["cue", "play", "reset", "position", "fit"]) $(id).disabled = !doc.total;
    $("save").disabled = !field.value;
    updateTiming(true);
    measure();
    status(error || (doc.total ? note : "Paste a script or choose a file."), !!error);
  }
  function display() {
    const font = {
      sans: "ManropeLM, system-ui, sans-serif",
      serif: "Georgia, serif",
      mono: "ui-monospace, monospace",
    }[val("font")];
    Object.assign(scroll.style, {
      fontFamily: font,
      fontSize: num("size") + "px",
      lineHeight: val("height"),
      width: num("width") + "%",
      color: val("fg"),
      textAlign: val("align"),
    });
    screen.style.backgroundColor = val("bg");
    paper.style.transform = "scale(" + (yes("mirror") ? -1 : 1) + "," + (yes("vertical") ? -1 : 1) + ")";
    $("flip").setAttribute("aria-pressed", String(yes("mirror")));
    $("guide").hidden = !yes("line");
    $("guide").style.top = (yes("vertical") ? 100 - num("eye") : num("eye")) + "%";
    $("guide").style.height = num("size") * num("height") + "px";
    for (const [name, suffix] of [
      ["size", " px"],
      ["height", "×"],
      ["width", "%"],
      ["eye", "%"],
    ])
      $(name + "-value").textContent = val(name) + suffix;
    measure();
  }
  $("display").oninput = display;
  $("flip").onclick = () => {
    $("mirror").checked = !yes("mirror");
    display();
  };
  for (const b of root.querySelectorAll("[data-theme]"))
    b.onclick = () => {
      const colors = {
        day: ["#162938", "#ffffff"],
        night: ["#f5f8ff", "#101c2b"],
        amber: ["#ffdb82", "#181511"],
      }[b.dataset.theme];
      $("fg").value = colors[0];
      $("bg").value = colors[1];
      display();
    };
  $("defaults").onclick = () => {
    for (const el of $("display").querySelectorAll("input")) {
      if (el.type === "checkbox") el.checked = el.defaultChecked;
      else el.value = el.defaultValue;
    }
    for (const el of $("display").querySelectorAll("select")) el.selectedIndex = 0;
    display();
  };
  $("pace").oninput = () => updateTiming();
  $("gap").onchange = () => updateTiming();
  function setSpeed(n) {
    $("pace").value = String(E.clamp(n, 30, 400));
    updateTiming();
  }
  for (const b of root.querySelectorAll("[data-pace]")) b.onclick = () => setSpeed(+b.dataset.pace);
  $("slower").onclick = () => setSpeed(num("pace") - 5);
  $("faster").onclick = () => setSpeed(num("pace") + 5);
  $("fit").onclick = () => {
    try {
      if (["min", "sec"].some((id) => !val(id) || !$(id).checkValidity()))
        throw Error("Enter whole minutes and seconds from 0 to 59 in the seconds field.");
      setSpeed(E.fit(doc, num("min") * 60 + num("sec"), num("gap")));
      status("Pace set to " + pace() + ".");
    } catch (e) {
      status(e.message, true);
    }
  };
  $("play").onclick = toggle;
  $("reset").onclick = () => seek(0, "Ready to start.");
  $("position").oninput = () => seek((num("position") * timing.duration) / 10000);
  $("cue").onchange = () => jump($("cue").selectedIndex);
  $("prev").onclick = () => jump($("cue").selectedIndex - 1);
  $("next").onclick = () => jump($("cue").selectedIndex + 1);
  screen.onclick = toggle;
  function fullLabel() {
    const active = !!document.fullscreenElement || deck.classList.contains("tp-expanded");
    $("full").textContent = active ? "Exit view" : "Fullscreen";
    measure();
  }
  function expand() {
    deck.classList.toggle("tp-expanded");
    fullLabel();
  }
  $("full").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (deck.classList.contains("tp-expanded") || !document.fullscreenEnabled || !deck.requestFullscreen)
        expand();
      else await deck.requestFullscreen();
    } catch {
      if (!document.fullscreenElement) expand();
    }
  };
  document.addEventListener("fullscreenchange", fullLabel);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && deck.classList.contains("tp-expanded")) {
      expand();
      return;
    }
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.matches("input,select,textarea") ||
      (e.key === " " && e.target.matches("button"))
    )
      return;
    const controls = {
      " ": toggle,
      ArrowLeft: () => $("prev").click(),
      ArrowRight: () => $("next").click(),
      Home: () => $("reset").click(),
      ArrowUp: () => $("faster").click(),
      ArrowDown: () => $("slower").click(),
      f: () => $("full").click(),
    };
    if (Object.hasOwn(controls, e.key)) {
      e.preventDefault();
      if (!e.repeat || e.key.startsWith("Arrow")) controls[e.key]();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state !== "paused") pause("Paused when the tab was hidden.");
  });
  window.addEventListener("pagehide", () => pause());
  field.onfocus = () => {
    if (field.value === sample) field.select();
  };
  field.oninput = () => rebuild("Script updated. Ready from the start.");
  function replace(text, note) {
    pause();
    tab("script");
    if (field.value.trim() && field.value !== sample && field.value !== text) {
      pending = { text, note };
      $("confirm").hidden = false;
      status("Choose whether to replace your current draft.");
      return;
    }
    field.value = text;
    rebuild(note);
  }
  $("yes").onclick = () => {
    if (pending) {
      field.value = pending.text;
      rebuild(pending.note);
    }
  };
  $("no").onclick = () => {
    pending = null;
    $("confirm").hidden = true;
    status("Current script kept.");
  };
  $("sample").onclick = () => replace(sample, "Ready · Example script.");
  $("clear").onclick = () => replace("", "");
  $("save").onclick = () => {
    const a = document.createElement("a"),
      url = URL.createObjectURL(new Blob([field.value], { type: "text/plain;charset=utf-8" }));
    a.download = "teleprompter-script.txt";
    a.href = url;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
  };
  async function load(file) {
    if (!file) return;
    pause();
    const id = ++version;
    pending = null;
    $("confirm").hidden = true;
    try {
      if (file.size > 500000) throw Error("Choose a file up to 500 KB.");
      const bytes = await file.arrayBuffer();
      if (id !== version) return;
      let raw;
      try {
        raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        throw Error("Use a UTF-8 text file.");
      }
      const text = E.decode(file.name, raw);
      E.parse(text);
      replace(
        text,
        /\.(srt|vtt)$/i.test(file.name)
          ? "Imported as text. Playback follows the selected pace."
          : "Ready · File loaded.",
      );
    } catch (e) {
      if (id === version) status(e.message, true);
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    load(e.target.files[0]);
    e.target.value = "";
  };
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
  });
  document.addEventListener("drop", (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (e.dataTransfer.files.length === 1) load(e.dataTransfer.files[0]);
    else status("Drop one script at a time.", true);
  });
  new ResizeObserver(measure).observe(screen);
  document.fonts.ready.then(measure);
  if (parent !== window && document.body.classList.contains("tp-frame")) {
    const resize = () =>
      parent.postMessage(
        { type: "pz-prompt-size", height: Math.ceil(root.getBoundingClientRect().height) },
        "https://photozonegraphy.com",
      );
    new ResizeObserver(resize).observe(root);
    resize();
  }
  field.value = sample;
  display();
  rebuild("Ready · Example script. Press Play to rehearse.");
})();
