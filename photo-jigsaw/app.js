"use strict";
function play(root, challenge, art, base) {
  root.innerHTML = `
 <div class="j-controls">
 <button id="j-open" class="j-primary" type="button">Open photo</button><input id="j-file" hidden type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp">
 <select id="j-scene" aria-label="Sample illustration"><option value="0">Alpine morning</option><option value="1">Northern lights</option><option value="2">Autumn sunset</option><option value="custom" hidden>Your photo</option></select>
 <select id="j-level" aria-label="Puzzle difficulty"><option value="6">6 pieces</option><option value="12" selected>12 pieces</option><option value="24">24 pieces</option><option value="48">48 pieces</option><option value="96">96 pieces</option></select>
 <button id="j-daily" title="Same 24-piece puzzle for everyone today (UTC)">Daily puzzle</button><button id="j-new">Restart</button>
 <span class="j-gap"></span>
 <button id="j-print">Cut sheet PNG</button><button id="j-share">Save playable puzzle</button>
 </div>
 <div class="j-stats">
 <strong id="j-count">0 / 12</strong><progress id="j-progress" max="12" value="0" aria-label="Pieces placed"></progress>
 <span id="j-clock">00:00</span><button id="j-pause">Pause</button>
 <span class="j-gap"></span>
 <label>Guide <input id="j-guide" type="range" min="0" max="85" value="58" aria-label="Guide opacity"></label>
 <button id="j-peek" aria-pressed="false">See photo</button>
 <button id="j-hint">Hint</button>
 </div>
 <div class="j-space">
 <div class="j-stage"><canvas id="j-board" tabindex="0" aria-label="Puzzle board. Choose a piece, then use arrow keys and Enter."></canvas>
 <div id="j-cover" hidden><strong id="j-result"></strong><button id="j-resume">Resume</button></div></div>
 <div class="j-side">
 <div class="j-options"><strong id="j-left">Pieces</strong><span class="j-gap"></span><button id="j-edges" aria-pressed="false">Edges</button><button id="j-mix">Shuffle</button></div>
 <div id="j-tray" aria-label="Available pieces"></div>
 <div class="j-options"><label><input type="checkbox" id="j-audio"> Sound</label><span class="j-gap"></span><span id="j-help">0 hints</span></div></div>
 </div>
 <div class="j-feedback"><span role="status" id="j-status"></span><button id="j-fit">Place one</button></div>
 <div id="j-crop" hidden><label>Crop position <input id="j-position" aria-label="Crop position" type="range" value="50"></label> <button id="j-crop-apply">Apply crop and restart</button><canvas id="j-small" width="130" height="90"></canvas></div>
 <div class="j-foot" id="j-details">Drop or paste a photo to replace the puzzle. A playable file includes the cropped picture. Only share photos you have permission to use.</div>
 `;
  const $ = (key) => root.querySelector("#j-" + key);
  const board = $("board"),
    tray = $("tray"),
    ctx = board.getContext("2d"),
    status = (t) => ($("status").textContent = t);
  const button = (k, f) => ($(k).onclick = f);
  const text = (k, v) => ($(k).textContent = v);
  const press = (k, v) => $(k).setAttribute("aria-pressed", String(v));
  const can = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const time = (t) =>
    [Math.floor(t / 60000), Math.floor(t / 1000) % 60].map((n) => String(n).padStart(2, "0")).join(":");
  const fresh = () => Math.floor(Math.random() * 4294967296);
  let game,
    source,
    image,
    seed,
    paths,
    selected = null,
    focus = -1,
    hint = -1,
    edges = false,
    peek = false,
    paused = false,
    drag = null;
  let hints = 0,
    helps = 0,
    start = null,
    elapsed = 0,
    audio,
    loading = 0,
    daily = "",
    locked = !!challenge;
  const finished = () => game && game.placed.size === game.size;
  const blocked = () => !game || paused || finished();
  const duration = () => elapsed + (start === null ? 0 : performance.now() - start);
  function clock() {
    text("clock", time(duration()));
  }
  function begin() {
    if (start === null && !blocked()) start = performance.now();
  }
  function freeze() {
    elapsed = duration();
    start = null;
    clock();
  }
  setInterval(() => {
    if (start !== null) clock();
  }, 300);
  function tone(win) {
    if (!$("audio").checked) return;
    try {
      audio ??= new AudioContext();
      if (audio.state === "suspended") audio.resume().catch(() => {});
      for (const [i, hz] of (win ? [392, 494, 587, 784] : [587, 880]).entries()) {
        const t = audio.currentTime + i * (win ? 0.11 : 0.047),
          o = audio.createOscillator(),
          a = audio.createGain();
        o.frequency.value = hz;
        a.gain.setValueAtTime(0.055, t);
        a.gain.exponentialRampToValueAtTime(0.0001, t + 0.23);
        o.connect(a).connect(audio.destination);
        o.start(t);
        o.stop(t + 0.25);
      }
    } catch {
      $("audio").checked = false;
    }
  }
  function clip(p, w, h, x, y) {
    const r = w / h;
    const sw = Math.min(p.width, p.height * r),
      sh = Math.min(p.height, p.width / r);
    return [(p.width - sw) * x, (p.height - sh) * y, sw, sh];
  }
  function crop() {
    const ratio = Math.max(2 / 3, Math.min(1.5, source.width / source.height));
    const w = ratio > 1 ? 1800 : Math.round(1800 * ratio),
      h = ratio > 1 ? Math.round(1800 / ratio) : 1800;
    const c = can(w, h),
      g = c.getContext("2d"),
      k = +$("position").value / 100;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = "high";
    g.drawImage(source, ...clip(source, w, h, k, k), 0, 0, w, h);
    return c;
  }
  function cropPreview() {
    const c = $("small"),
      p = crop();
    c.width = Math.round((90 * p.width) / p.height);
    c.getContext("2d").drawImage(p, 0, 0, c.width, c.height);
  }
  function imageLayer(g) {
    g.drawImage(image, 0, 0, game.cols, game.rows);
  }
  function paint() {
    if (!game) return;
    const w = board.width / game.cols,
      h = board.height / game.rows;
    ctx.setTransform(w, 0, 0, h, 0, 0);
    ctx.fillStyle = "#142d40";
    ctx.fillRect(0, 0, game.cols, game.rows);
    if (peek || finished()) {
      imageLayer(ctx);
      return;
    }
    ctx.globalAlpha = +$("guide").value / 100;
    imageLayer(ctx);
    ctx.globalAlpha = 1;
    for (const i of game.placed) {
      ctx.save();
      ctx.clip(paths[i]);
      imageLayer(ctx);
      ctx.restore();
    }
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ffffff99";
    ctx.lineWidth = 0.009;
    for (const path of paths) ctx.stroke(path);
    for (const [id, color] of [
      [focus, "#fff"],
      [hint, "#ffcf47"],
    ]) {
      if (id < 0) continue;
      ctx.fillStyle = color + "36";
      ctx.fill(paths[id]);
      ctx.lineWidth = 0.032;
      ctx.strokeStyle = color;
      ctx.stroke(paths[id]);
    }
  }
  function tile(id) {
    const p = game.pieces[id],
      ratio = image.width / game.cols / (image.height / game.rows);
    const c = can(Math.round(222 * ratio), 222),
      g = c.getContext("2d");
    g.scale(c.width / 1.5, c.height / 1.5);
    g.translate(0.25 - p.x, 0.25 - p.y);
    g.save();
    g.clip(paths[id]);
    imageLayer(g);
    g.restore();
    g.lineWidth = 0.011;
    g.strokeStyle = "#fff";
    g.stroke(paths[id]);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "j-piece";
    b.dataset.piece = id;
    b.setAttribute("aria-label", "Piece " + (game.order.indexOf(id) + 1) + (p.edge ? ", edge" : ""));
    b.setAttribute("aria-pressed", "false");
    b.append(c);
    b.onpointerdown = (e) => grab(e, id, b);
    b.onclick = (e) => {
      if (!e.detail && !blocked()) {
        choose(id);
        focus = 0;
        board.focus();
        paint();
      }
    };
    return b;
  }
  const tiles = new Map();
  function refresh() {
    for (const [id, b] of tiles) {
      b.hidden = game.placed.has(id) || (edges && !game.pieces[id].edge);
      b.setAttribute("aria-pressed", String(id === selected));
    }
    const n = game.placed.size;
    text("count", n + " / " + game.size);
    $("progress").value = n;
    text("left", game.size - n + " left");
    text("help", hints + (hints === 1 ? " hint" : " hints") + " · " + helps + " assisted");
    for (const k of ["edges", "mix", "fit", "hint", "peek"]) $(k).disabled = blocked();
    $("pause").disabled = finished();
    tray.inert = blocked();
    press("edges", edges);
    press("peek", peek);
    text("peek", peek ? "Back to puzzle" : "See photo");
    paint();
  }
  function reset(key = fresh()) {
    stopDrag();
    seed = key;
    const n = +$("level").value;
    let [cols, rows] = { 6: [3, 2], 12: [4, 3], 24: [6, 4], 48: [8, 6], 96: [12, 8] }[n];
    if (image.width < image.height) [cols, rows] = [rows, cols];
    game = Jigsaw(cols, rows, key);
    paths = game.pieces.map((p) => game.path(p.id));
    board.width = image.width;
    board.height = image.height;
    board.style.setProperty("--jr", image.width / image.height);
    $("progress").max = n;
    focus = hint = -1;
    selected = null;
    edges = peek = paused = false;
    hints = helps = elapsed = 0;
    start = null;
    clock();
    $("cover").hidden = true;
    text("pause", "Pause");
    tiles.clear();
    for (const id of game.order) tiles.set(id, tile(id));
    tray.replaceChildren(...tiles.values());
    tray.scrollTop = 0;
    refresh();
    status(
      (daily ? "Daily puzzle · " + daily + " UTC. " : "") +
        "Drag a piece onto the picture, or tap a piece and then its spot.",
    );
  }
  function show(p, k, key) {
    source = p;
    daily = "";
    press("daily", false);
    $("scene").value = k;
    $("position").value = "50";
    $("crop").hidden = locked || k !== "custom" || (p.width / p.height >= 2 / 3 && p.width / p.height <= 1.5);
    if (!$("crop").hidden) cropPreview();
    image = locked ? p : crop();
    reset(key);
  }
  function choose(id) {
    if (blocked()) return;
    begin();
    selected = id;
    hint = -1;
    focus = -1;
    peek = false;
    refresh();
    status("Choose the matching spot. Use Hint to highlight it.");
  }
  function togglePause() {
    if (!game || finished()) return;
    stopDrag();
    paused = !paused;
    if (paused) {
      freeze();
      $("cover").classList.remove("j-done");
      text("result", "Puzzle paused");
      text("resume", "Resume");
    } else if (elapsed > 0) begin();
    $("cover").hidden = !paused;
    text("pause", paused ? "Resume" : "Pause");
    refresh();
  }
  function playAt(target, assist = false) {
    if (blocked()) return;
    if (peek) {
      peek = false;
      refresh();
      return;
    }
    if (selected === null) {
      status("Pick a piece from the tray first.");
      return;
    }
    if (!game.put(selected, target)) {
      status("That piece fits somewhere else. Try another spot.");
      focus = -1;
      paint();
      return;
    }
    if (assist) helps++;
    tone(finished());
    focus = hint = -1;
    selected = null;
    if (edges && !available().length) edges = false;
    if (finished()) {
      freeze();
      $("cover").classList.add("j-done");
      text("result", "Solved in " + time(elapsed));
      text("resume", "Play again");
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        for (let j = 0; j < 36; j++) {
          const bit = document.createElement("i");
          bit.className = "j-bit";
          bit.style.background = ["#ffb232", "#57f5c9", "#fe7643", "#ffefbe"][j % 4];
          bit.style.left = ((j * 23) % 100) + "%";
          board.parentElement.append(bit);
          const fall = bit.animate(
            [{ transform: "translateY(0) rotate(0deg)" }, { transform: "translateY(80vh) rotate(580deg)" }],
            { duration: 1050 + (j % 8) * 110, delay: (j % 7) * 45 },
          );
          fall.onfinish = () => bit.remove();
        }
      }
      $("cover").hidden = false;
      status(
        "All " + game.size + " pieces placed. " + hints + " hints and " + helps + " assisted placements.",
      );
    } else status("It fits! Choose another piece.");
    refresh();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      board.animate([{ filter: "brightness(1.14)" }, { filter: "none" }], { duration: 240 });
  }
  const available = () => game.order.filter((i) => !game.placed.has(i) && (!edges || game.pieces[i].edge));
  function needPiece() {
    if (blocked()) return false;
    if (selected === null) choose(available()[0]);
    peek = false;
    begin();
    return true;
  }
  button("hint", () => {
    if (!needPiece()) return;
    if (hint !== selected) hints++;
    hint = selected;
    const p = game.pieces[hint];
    tiles.get(selected).scrollIntoView({ block: "nearest" });
    status("Highlighted spot · row " + (p.y + 1) + ", column " + (p.x + 1) + ".");
    refresh();
  });
  button("fit", () => {
    if (needPiece()) playAt(selected, true);
  });
  button("edges", () => {
    edges = !edges;
    if (edges && !available().length) {
      edges = false;
      status("All edge pieces are in place.");
    }
    if (edges && selected !== null && !game.pieces[selected].edge) {
      selected = null;
      hint = focus = -1;
    }
    tray.scrollTop = 0;
    refresh();
  });
  button("mix", () => {
    game.shuffle();
    tray.replaceChildren(...game.order.map((id) => tiles.get(id)));
    tray.scrollTop = 0;
  });
  button("peek", () => {
    peek = !peek;
    refresh();
  });
  button("pause", togglePause);
  button("resume", () => (finished() ? reset(locked || daily ? seed : undefined) : togglePause()));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && start !== null) togglePause();
  });
  $("guide").oninput = paint;
  button("new", () => {
    if (game) reset(locked || daily ? seed : undefined);
  });
  $("level").onchange = () => {
    daily = "";
    press("daily", false);
    reset();
  };
  button("crop-apply", () => {
    image = crop();
    reset();
  });
  $("position").oninput = cropPreview;
  function locationAt(e, offset = 0) {
    const r = board.getBoundingClientRect();
    const u = (e.clientX - r.left) / r.width,
      v = (e.clientY - r.top - offset) / r.height;
    if (selected !== null && ctx.isPointInPath(paths[selected], u * board.width, v * board.height))
      return selected;
    return game.cell(u * game.cols, v * game.rows);
  }
  board.onclick = (e) => {
    if (!blocked() && e.detail) playAt(locationAt(e));
  };
  board.onkeydown = (e) => {
    if (blocked()) return;
    if (e.key === "Escape") {
      peek = false;
      focus = hint = -1;
      selected = null;
      refresh();
      return;
    }
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", " "].includes(e.key)) return;
    e.preventDefault();
    if (["Enter", " "].includes(e.key)) {
      playAt(focus);
      if (selected === null) tray.querySelector("button:not([hidden])")?.focus();
      return;
    }
    if (focus < 0) focus = 0;
    const p = game.pieces[focus],
      dx = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"),
      dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
    const id = game.cell(p.x + dx, p.y + dy);
    if (id >= 0) focus = id;
    const u = game.pieces[focus];
    status("Row " + (u.y + 1) + ", column " + (u.x + 1) + (game.placed.has(focus) ? ", filled" : ", empty"));
    paint();
  };
  function stopDrag() {
    if (!drag) return;
    drag.ghost?.remove();
    drag = null;
    focus = -1;
    paint();
  }
  function grab(e, id, b) {
    if (e.button !== 0 || blocked() || drag || !e.isPrimary) return;
    b.setPointerCapture(e.pointerId);
    choose(id);
    drag = { id, x: e.clientX, y: e.clientY, key: e.pointerId };
    b.onpointermove = (ev) => {
      if (!drag || drag.key !== ev.pointerId) return;
      if (!drag.ghost) {
        if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 5) return;
        const r = board.getBoundingClientRect(),
          c = b.firstChild;
        const ghost = can(c.width, c.height);
        ghost.getContext("2d").drawImage(c, 0, 0);
        ghost.className = "j-float";
        ghost.style.width = (r.width * 1.5) / game.cols + "px";
        ghost.style.height = (r.height * 1.5) / game.rows + "px";
        document.body.append(ghost);
        drag.ghost = ghost;
      }
      const t = locationAt(ev);
      if (t !== focus) {
        focus = t;
        paint();
      }
      drag.ghost.style.left = ev.clientX + "px";
      drag.ghost.style.top = ev.clientY + "px";
    };
    b.onpointerup = (ev) => {
      if (!drag || drag.key !== ev.pointerId) return;
      const moved = !!drag.ghost,
        target = locationAt(ev);
      stopDrag();
      if (moved && target >= 0) playAt(target);
    };
    b.onlostpointercapture = b.onpointercancel = (ev) => {
      if (drag?.key === ev.pointerId) stopDrag();
    };
  }
  function save(blob, name) {
    if (!blob) {
      status("Unable to save this file.");
      return;
    }
    const a = document.createElement("a"),
      url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  button("print", () => {
    const c = can(image.width, image.height),
      g = c.getContext("2d");
    g.scale(c.width / game.cols, c.height / game.rows);
    imageLayer(g);
    for (const [color, width] of [
      ["white", 0.018],
      ["#182431", 0.006],
    ]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      for (const p of paths) g.stroke(p);
    }
    c.toBlob((b) => save(b, "photo-jigsaw-cut-sheet.png"));
  });
  if (locked) {
    for (const k of ["scene", "open", "share", "level", "details", "daily"]) $(k).hidden = true;
    const picture = new Image();
    picture.onload = () => {
      $("level").value = String(challenge.size);
      show(picture, "custom", challenge.seed);
    };
    picture.onerror = () => status("The puzzle image could not be decoded.");
    picture.src = challenge.src;
    return;
  }
  async function read(file) {
    if (!file) return;
    const token = ++loading;
    let url;
    try {
      if (file.size > 32 * 1048576 || file.type === "image/svg+xml" || /\.svgz?$/i.test(file.name))
        throw Error();
      const picture = new Image();
      url = URL.createObjectURL(file);
      picture.src = url;
      await picture.decode();
      if (token !== loading) return;
      const w = picture.naturalWidth,
        h = picture.naturalHeight;
      if (w * h > 64000000 || !w || !h) throw Error();
      const scale = Math.min(1, 3200 / Math.max(w, h)),
        p = can(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
      p.getContext("2d").drawImage(picture, 0, 0, p.width, p.height);
      show(p, "custom");
      if (!$("crop").hidden) status("Photo cropped to fit. Adjust Crop position below the puzzle.");
    } catch {
      if (token === loading)
        status("Could not open that image. Try a JPEG, PNG or WebP up to 32 MiB and 64 megapixels.");
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  }
  button("daily", () => {
    loading++;
    const day = Math.floor(Date.now() / 86400000),
      k = String(day % 3);
    $("level").value = "24";
    show(art(Number(k)), k, Math.imul(day, 2654435761) >>> 0);
    daily = new Date(day * 86400000).toISOString().slice(0, 10);
    press("daily", true);
    status("Daily puzzle · " + daily + " UTC. Compare times on the same 24 pieces.");
  });
  button("open", () => $("file").click());
  $("file").onchange = (e) => {
    read(e.target.files[0]);
    e.target.value = "";
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("j-drop");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("j-drop");
  };
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("j-drop");
    read(e.dataTransfer.files[0]);
  };
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files.length) read(e.clipboardData.files[0]);
  });
  $("scene").onchange = (e) => {
    loading++;
    show(art(Number(e.target.value)), e.target.value);
  };
  button("share", async () => {
    $("share").disabled = true;
    try {
      const data = JSON.stringify({ size: game.size, seed, src: image.toDataURL("image/png") });
      const res = await fetch(new URL("game.css?v=1", base));
      if (!res.ok) throw Error();
      const style = await res.text();
      if (!style.includes(".j-stage") || style.includes("<")) throw Error();
      const script =
        Jigsaw.toString() +
        "\n" +
        play.toString() +
        "\nplay(document.getElementById('jigsaw')," +
        data +
        ");";
      const html =
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:"><title>Photo Jigsaw · PhotoZone Graphy</title><style>' +
        style +
        '</style></head><body class="j-offline"><main><h1>Photo Jigsaw</h1><div id="jigsaw"></div></main><script>' +
        script +
        "<" +
        "/script></body></html>";
      save(new Blob([html], { type: "text/html" }), "photo-jigsaw.html");
      status(
        "Puzzle saved. Open the HTML file in a browser to play offline. It includes the cropped picture.",
      );
    } catch {
      status("Could not build the puzzle. Check your connection and try again.");
    } finally {
      $("share").disabled = false;
    }
  });
  show(art(0), "0");
}
play(document.getElementById("jigsaw"), null, panorama, document.currentScript.src);
