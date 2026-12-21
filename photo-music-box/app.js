"use strict";
(() => {
  const { defaults, voices, presets, scales, names, note, zone, score, sound, rate, render, wav, midi } =
    MusicBox;
  const $ = (id) => document.getElementById("mb-" + id),
    root = document.getElementById("lm");
  const text = (id, s) => ($(id).textContent = s);
  const base = new URL("../", document.currentScript.src);
  const samples = [
    "saliency-map-generator/assets/lake.jpg",
    "focus-stacking/assets/butterfly.jpg",
    "sensor-dust-remover/assets/arch.jpg",
    "lens-correction/assets/station.jpg",
  ];
  const addOptions = (k, keys, numeric = false) =>
    keys.forEach((v, i) => $(k).add(new Option(v, numeric ? i : v)));
  addOptions("root", names, true);
  addOptions("scale", Object.keys(scales));
  addOptions("voice", Object.keys(voices));
  addOptions("preset", Object.keys(presets));
  $("preset").add(new Option("Custom", ""));
  let p = { ...defaults },
    edits = {},
    undo = [],
    seq,
    photo,
    image,
    loadId = 0,
    title = "",
    current = 0,
    focus = 0,
    row = 5,
    step = -1;
  let ctx,
    master,
    node,
    offset = 0,
    started = 0,
    looping = true,
    raf = 0,
    timer,
    playing = false,
    cache = null,
    token = 0;
  const roll = $("roll"),
    view = $("view"),
    band = $("region"),
    cursor = $("cursor");
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function message(s, err = false) {
    text("message", s);
    $("message").classList.toggle("mb-error", err);
  }
  const horizontal = () => ["right", "left"].includes(p.direction);
  const clock = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
  const label = () => names[p.root] + " " + p.scale + " · " + p.tempo + " BPM";
  function controls() {
    for (const [k, v] of Object.entries(p)) {
      const el = $(k);
      if (typeof v === "boolean") el.checked = v;
      else el.value = v;
      if ($(k + "-out")) text(k + "-out", k === "tempo" ? v + " BPM" : v + "%");
    }
    $("undo").disabled = !undo.length;
    $("revert").disabled = !Object.keys(edits).length;
  }
  function resizePhoto() {
    if (!photo) return;
    const k = Math.min(
      ($("stage").clientWidth - 24) / photo.width,
      ($("stage").clientHeight - 22) / photo.height,
    );
    $("image").style.width = Math.max(1, photo.width * k) + "px";
    $("image").style.height = Math.max(1, photo.height * k) + "px";
  }
  function box(el, x, y, w, h) {
    Object.assign(el.style, {
      left: x * 100 + "%",
      top: y * 100 + "%",
      width: w * 100 + "%",
      height: h * 100 + "%",
    });
  }
  function showStep(i) {
    if (!seq || step === i) return;
    step = i;
    const col = seq.columns[i],
      [l, t, r, b] = zone(p, i);
    if (horizontal()) {
      box(band, 0, t, 1, b - t);
      box($("line"), l, 0, r - l, 1);
    } else {
      box(band, l, 0, r - l, 1);
      box($("line"), 0, t, 1, b - t);
    }
    const W = $("wrap").clientWidth;
    if (W) {
      const left = 38 + ((W - 38) * i) / p.steps,
        width = (W - 38) / p.steps;
      box(cursor, left / W, 0, width / W, 1);
      const viewport = $("scroll");
      if (
        playing &&
        document.activeElement !== roll &&
        (left < viewport.scrollLeft || left + width > viewport.scrollLeft + viewport.clientWidth)
      ) {
        viewport.scrollLeft = Math.max(0, left - 38);
      }
    }
    $("color").style.background = col.color;
    text(
      "note",
      i +
        1 +
        " / " +
        p.steps +
        " · " +
        (col.row < 0 ? "Rest" : note(col.pitch)) +
        " · " +
        col.color.toUpperCase(),
    );
  }
  function position() {
    if (!node) return current;
    const x = offset + Math.max(0, ctx.currentTime - started) / node.buffer.duration;
    return looping ? x % 1 : Math.min(x, 1);
  }
  function showTime() {
    if (!seq) return;
    $("seek").value = Math.round(current * 1000);
    text("clock", clock(current * seq.seconds) + " / " + clock(seq.seconds));
    const tick = current * seq.ticks;
    let i = Math.min(p.steps - 1, Math.floor(tick / 240));
    if (i && tick < seq.columns[i].at) i--;
    showStep(i);
  }
  function tick() {
    if (!playing) return;
    current = position();
    showTime();
    raf = requestAnimationFrame(tick);
  }
  function drawGrid(g, w, h, selected = false) {
    const x0 = 38,
      top = 23,
      d = (w - x0) / p.steps,
      rh = (h - top) / 12;
    g.fillStyle = "#122336";
    g.fillRect(0, 0, w, h);
    g.font = "bold 11px system-ui";
    g.textBaseline = "middle";
    g.textAlign = "center";
    for (let i = 0; i < p.steps; i++) {
      const x = x0 + i * d,
        a = seq.columns[i];
      g.fillStyle = a.color;
      g.fillRect(x, 0, d + 0.5, 17);
      if (i % 8 < 4) {
        g.fillStyle = "#193046";
        g.fillRect(x, top, d + 0.25, h - top);
      }
      g.fillStyle = i % 8 === 0 ? "#688196" : "#304459";
      g.fillRect(x, top, 1, h - top);
    }
    for (let j = 0; j < 12; j++) {
      const y = top + (11 - j) * rh;
      g.fillStyle = "#9fb6c9";
      g.fillText(note(seq.notes[j]), 18, y + rh / 2);
      g.fillStyle = "#2c4255";
      g.fillRect(x0, y, w - x0, 1);
    }
    for (const [i, col] of seq.columns.entries()) {
      if (col.row < 0) continue;
      const x = x0 + i * d,
        y = top + (11 - col.row) * rh;
      g.fillStyle = edits[i] === undefined ? "#71e2c1" : "#ffca75";
      g.fillRect(x + 1.5, y + 2, d - 3, rh - 4);
      g.fillStyle = "#0b393d";
      g.fillRect(x + 2, y + rh - 4, ((d - 4) * col.velocity) / 127, 2);
    }
    if (selected) {
      g.strokeStyle = "white";
      g.lineWidth = 2;
      g.strokeRect(x0 + focus * d + 1, top + (11 - row) * rh + 1, d - 2, rh - 2);
    }
  }
  function grid() {
    if (!seq) return;
    $("wrap").style.minWidth = p.steps * 15 + 38 + "px";
    const w = $("wrap").clientWidth,
      h = 238;
    roll.width = w * 2;
    roll.height = h * 2;
    const g = roll.getContext("2d");
    g.scale(2, 2);
    drawGrid(g, w, h, document.activeElement === roll);
    step = -1;
    showTime();
  }
  function ensure() {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = $("volume").value / 100;
      master.connect(ctx.destination);
    }
    return ctx.resume();
  }
  function stopNode() {
    if (node) {
      const old = node;
      node = null;
      old.onended = null;
      old.envelope.gain.cancelScheduledValues(ctx.currentTime);
      old.envelope.gain.setTargetAtTime(0, ctx.currentTime, 0.004);
      old.stop(ctx.currentTime + 0.03);
    }
  }
  function stop(reset = false) {
    token++;
    clearTimeout(timer);
    timer = 0;
    cancelAnimationFrame(raf);
    if (!reset) current = position();
    else current = 0;
    playing = false;
    stopNode();
    text("label", "Play");
    $("icon").setAttribute("d", "M3 1v14L15 8Z");
    showTime();
  }
  function buffer(data) {
    const buf = ctx.createBuffer(1, data.length, rate);
    buf.copyToChannel(data, 0);
    return buf;
  }
  function start() {
    clearTimeout(timer);
    timer = 0;
    if (!playing || !ctx) return;
    try {
      cache ??= render(seq, p);
      const next = ctx.createBufferSource();
      next.buffer = buffer(cache);
      next.envelope = ctx.createGain();
      next.envelope.gain.value = 0;
      next.envelope.gain.setTargetAtTime(1, ctx.currentTime, 0.004);
      next.connect(next.envelope);
      next.envelope.connect(master);
      current = position();
      stopNode();
      node = next;
      looping = $("loop").checked;
      next.loop = looping;
      offset = current >= 1 ? 0 : current;
      started = ctx.currentTime;
      next.onended = () => {
        if (node === next) {
          node = null;
          stop(true);
        }
      };
      next.start(0, offset * next.buffer.duration);
      cancelAnimationFrame(raf);
      tick();
    } catch {
      stop();
      message("Audio playback failed. Try downloading the WAV.", true);
    }
  }
  $("play").onclick = async () => {
    if (playing) {
      stop();
      return;
    }
    const id = ++token;
    try {
      await ensure();
    } catch {
      message("Sound is unavailable here. You can still download the track.", true);
      return;
    }
    if (id !== token) return;
    playing = true;
    text("label", "Pause");
    $("icon").setAttribute("d", "M3 1h4v14H3zM10 1h4v14h-4z");
    start();
  };
  $("stop").onclick = () => stop(true);
  $("loop").onchange = () => {
    if (playing) start();
  };
  $("volume").oninput = (e) => {
    if (master) master.gain.setTargetAtTime(e.target.value / 100, ctx.currentTime, 0.015);
  };
  function seek(f) {
    current = f;
    if (playing) {
      stopNode();
      start();
    } else showTime();
  }
  $("seek").oninput = (e) => seek(e.target.value / 1000);
  function refresh() {
    controls();
    if (!image) return;
    cache = null;
    seq = score(image, p, edits);
    focus = Math.min(focus, p.steps - 1);
    text("summary", label());
    grid();
    if (playing && !timer)
      timer = setTimeout(() => {
        timer = 0;
        start();
      }, 85);
    const audible = seq.events.length > 0;
    message(
      audible
        ? seq.columns.filter((a) => a.row >= 0).length +
            " melody notes · " +
            p.steps +
            " steps · " +
            seq.seconds.toFixed(1) +
            " seconds. Changes are heard during playback."
        : "Silent track. Add a note or raise density, bass or drums.",
      !audible,
    );
  }
  const custom = () => {
    $("preset").value = "";
    refresh();
  };
  for (const [k, v] of Object.entries(defaults)) {
    $(k).oninput = (e) => {
      p[k] =
        typeof v === "boolean"
          ? e.target.checked
          : typeof v === "number"
            ? Number(e.target.value)
            : e.target.value;
      custom();
    };
  }
  $("preset").onchange = (e) => {
    if (!e.target.value) return;
    const { position, band, direction, steps } = p;
    p = { ...defaults, ...presets[e.target.value], position, band, direction, steps };
    refresh();
  };
  $("random").onclick = () => {
    const choose = (a) => a[Math.floor(Math.random() * a.length)];
    Object.assign(p, {
      voice: choose(Object.keys(voices)),
      scale: choose(Object.keys(scales)),
      mode: choose(["light", "edge", "color"]),
      root: choose([0, 2, 4, 5, 7, 9]),
      position: Math.floor(Math.random() * 81) + 10,
      tempo: choose([74, 88, 96, 110, 120, 132]),
      beat: choose([0, 28, 50]),
      density: choose([66, 80, 90, 100]),
    });
    custom();
  };
  function clearNotes() {
    edits = {};
    undo = [];
  }
  $("reset").onclick = () => {
    stop(true);
    clearNotes();
    p = { ...defaults };
    $("preset").selectedIndex = 0;
    refresh();
  };
  $("revert").onclick = () => {
    undo.push({ ...edits });
    edits = {};
    refresh();
  };
  $("undo").onclick = () => {
    edits = undo.pop();
    refresh();
  };
  async function edit(rest = false) {
    if (!seq) return;
    undo.push({ ...edits });
    if (undo.length > 64) undo.shift();
    const next = rest || seq.columns[focus].row === row ? -1 : row;
    edits[focus] = next;
    refresh();
    const name = next < 0 ? "Rest" : note(seq.notes[row]);
    message("Step " + (focus + 1) + " · " + name + ". Manual edits are gold.");
    if (!playing && next >= 0) {
      try {
        const wave = sound(p.voice, seq.notes[row], Math.round(rate * 0.7));
        await ensure();
        const n = ctx.createBufferSource();
        n.buffer = buffer(wave.map((x) => x * 0.25));
        n.connect(master);
        n.start();
      } catch {}
    }
  }
  roll.onclick = (e) => {
    if (!seq) return;
    const b = roll.getBoundingClientRect(),
      x = e.clientX - b.left - 38,
      y = e.clientY - b.top - 23;
    if (x < 0) return;
    focus = Math.min(p.steps - 1, Math.floor((x * p.steps) / (b.width - 38)));
    if (y < 0) {
      seek(seq.columns[focus].at / seq.ticks);
      return;
    }
    row = clamp(11 - Math.floor((y * 12) / (b.height - 23)), 0, 11);
    edit();
  };
  roll.onfocus = roll.onblur = grid;
  roll.onkeydown = (e) => {
    if (
      !seq ||
      !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Delete", "Backspace", " "].includes(
        e.key,
      )
    )
      return;
    e.preventDefault();
    if (!e.key.startsWith("Arrow")) {
      edit(["Delete", "Backspace"].includes(e.key));
      return;
    }
    focus = clamp(focus + (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0), 0, p.steps - 1);
    row = clamp(row + (e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0), 0, 11);
    $("scroll").scrollLeft =
      38 + ((focus + 0.5) * (roll.clientWidth - 38)) / p.steps - $("scroll").clientWidth / 2;
    grid();
    message("Step " + (focus + 1) + " · " + note(seq.notes[row]) + " · Enter to edit.");
  };
  function move(e) {
    if (!photo || !view.hasPointerCapture(e.pointerId)) return;
    const b = view.getBoundingClientRect();
    p.position = clamp(
      Math.round(100 * (horizontal() ? (e.clientY - b.top) / b.height : (e.clientX - b.left) / b.width)),
      0,
      100,
    );
    custom();
  }
  view.onpointerdown = (e) => {
    if (e.button === 0) {
      view.setPointerCapture(e.pointerId);
      move(e);
    }
  };
  view.onpointermove = move;
  view.onkeydown = (e) => {
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    p.position = clamp(p.position + (/Up|Left/.test(e.key) ? -1 : 1) * (e.shiftKey ? 10 : 1), 0, 100);
    custom();
  };

  async function loadPhoto(input) {
    const id = ++loadId;
    let img;
    try {
      message("Opening photo…");
      let f = input;
      if (typeof input === "number") {
        const response = await fetch(new URL(samples[input], base));
        if (!response.ok) throw Error("Example unavailable. Open a local photo.");
        f = new File([await response.blob()], $("example").options[input + 1].text + ".jpg", {
          type: "image/jpeg",
        });
      }
      if (
        !f.size ||
        f.size > 40 * 1048576 ||
        !(
          /^image\/(jpeg|png|webp|avif)$/i.test(f.type) ||
          (!f.type && /\.(jpg|jpeg|png|avif|webp)$/i.test(f.name))
        )
      )
        throw Error("Choose a JPEG, PNG, WebP or AVIF up to 40 MiB.");
      img = await createImageBitmap(f, { imageOrientation: "from-image" });
      if (id !== loadId) return;
      if (img.width * img.height > 48000000) throw Error("Choose a photo up to 48 megapixels.");
      const canvas = document.createElement("canvas"),
        k = Math.min(1, 1920 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * k));
      canvas.height = Math.max(1, Math.round(img.height * k));
      const g = canvas.getContext("2d");
      g.fillStyle = "#122336";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      stop(true);
      clearNotes();
      photo = canvas;
      title = f.name;
      text("name", title);
      view.width = photo.width;
      view.height = photo.height;
      view.getContext("2d").drawImage(photo, 0, 0);
      const small = document.createElement("canvas");
      small.width = Math.min(512, photo.width);
      small.height = Math.min(512, photo.height);
      const context = small.getContext("2d");
      context.drawImage(photo, 0, 0, small.width, small.height);
      image = context.getImageData(0, 0, small.width, small.height);
      $("play").disabled = $("download").disabled = false;
      resizePhoto();
      refresh();
    } catch (e) {
      if (id === loadId)
        message(
          e.name === "InvalidStateError" ? "Cannot decode this photo. Try JPEG or PNG." : e.message,
          true,
        );
    } finally {
      img?.close();
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) loadPhoto(f);
  };
  $("example").onchange = (e) => {
    if (e.target.value !== "") loadPhoto(+e.target.value);
    e.target.value = "";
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
    const f = e.dataTransfer.files[0];
    if (f) loadPhoto(f);
  };
  document.addEventListener("paste", (e) => {
    const f = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
    if (f) {
      e.preventDefault();
      loadPhoto(f);
    }
  });
  async function poster() {
    const card = document.createElement("canvas");
    card.width = 1800;
    card.height = 1600;
    const g = card.getContext("2d");
    g.fillStyle = "#101e2d";
    g.fillRect(0, 0, 1800, 1600);
    const k = Math.min(1680 / photo.width, 940 / photo.height);
    g.drawImage(
      photo,
      900 - (photo.width * k) / 2,
      520 - (photo.height * k) / 2,
      photo.width * k,
      photo.height * k,
    );
    g.fillStyle = "#ffffff";
    g.font = "bold 38px system-ui";
    g.fillText(p.voice + "  /  " + label(), 60, 1070);
    g.fillStyle = "#8de1c8";
    g.font = "28px system-ui";
    g.textAlign = "right";
    g.fillText("PhotoZone Music Box", 1740, 1070);
    g.scale(1.75, 1.75);
    g.translate(60 / 1.75, 1120 / 1.75);
    drawGrid(g, 960, 240);
    return new Promise((resolve) => card.toBlob(resolve, "image/png"));
  }
  $("download").onclick = async () => {
    const format = $("format").value;
    const name = title
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-z0-9_-]/gi, "_")
      .slice(0, 60);
    try {
      let blob;
      if (format === "png") blob = await poster();
      else if (format === "mid") blob = new Blob([midi(seq, p)], { type: "audio/midi" });
      else {
        cache ??= render(seq, p);
        blob = new Blob([wav(cache)], { type: "audio/wav" });
      }
      if (!blob?.size) throw Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name + "-music-box." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      message(
        format.toUpperCase() +
          " · " +
          Math.ceil(blob.size / 1024) +
          " KiB · " +
          (format === "png" ? "The score includes the photo." : "Audio data only."),
      );
    } catch {
      message("Could not create this download. Try a shorter sequence.", true);
    }
  };
  new ResizeObserver(() => {
    resizePhoto();
    grid();
  }).observe($("stage"));
  controls();
  loadPhoto(0);
})();
