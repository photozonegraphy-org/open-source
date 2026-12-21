"use strict";
function paintThreads(canvas, d, z = 1, cx = 0.5, cy = 0.5) {
  const { s, path, shown, pts } = d;
  const ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w * (0.5 + z * (0.5 - cx)), h * (0.5 + z * (0.5 - cy)));
  ctx.scale(w * z * 0.92, h * z * 0.92);
  if (!s.clear) {
    ctx.fillStyle = s.paper;
    ctx.fillRect(-1, -1, 2, 2);
  }
  ctx.lineWidth = s.weight / 100 / 320;
  ctx.strokeStyle = s.ink;
  ctx.globalAlpha = s.strength / 100;
  for (let i = 1; i <= shown; i++) {
    ctx.beginPath();
    ctx.moveTo(...pts[path[i - 1]]);
    ctx.lineTo(...pts[path[i]]);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (s.showPins) {
    ctx.fillStyle = s.ink;
    for (const [x, y] of pts) {
      ctx.beginPath();
      ctx.arc(x, y, 0.0028, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (d.guide && shown < path.length - 1) {
    const a = pts[path[shown]],
      b = pts[path[shown + 1]];
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineWidth = 0.005;
    ctx.strokeStyle = "#f56b21";
    ctx.stroke();
    for (const [pt, color] of [
      [a, "#1269dc"],
      [b, "#e04e08"],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(...pt, 0.012, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "white";
      ctx.lineWidth = 0.002;
      ctx.stroke();
    }
  }
  ctx.restore();
}
function threadViewer(el, paint) {
  const $ = (k) => document.getElementById("sa-" + k);
  const box = el.parentElement,
    pointers = new Map();
  let d,
    z = 1,
    cx = 0.5,
    cy = 0.5,
    raf = 0,
    img = null,
    view = "art",
    split = 0.5;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function refresh() {
    if (!raf) raf = requestAnimationFrame(draw);
  }
  function draw() {
    raf = 0;
    if (!d) return;
    const k = Math.min(box.clientWidth, box.clientHeight) - 12;
    const sw = Math.max(1, k),
      sh = Math.max(1, k);
    el.style.width = sw + "px";
    el.style.height = sh + "px";
    const r = Math.min(2.5, Math.max(devicePixelRatio, 1.7), 2400 / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * r)),
      h = Math.max(1, Math.round(sh * r));
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    const c = el.getContext("2d");
    if (view !== "original") paint(el, d, z, cx, cy);
    if (view !== "art" && img) {
      c.save();
      if (view === "split") {
        c.beginPath();
        c.rect(0, 0, w * split, h);
        c.clip();
      }
      c.clearRect(0, 0, w, h);
      c.drawImage(img, w * (0.5 - z * cx), h * (0.5 - z * cy), w * z, h * z);
      c.restore();
      if (view === "split") {
        c.fillStyle = "white";
        c.fillRect(w * split, 0, 2 * r, h);
      }
    }
    $("level").textContent = Number(z.toFixed(1)) + "×";
    $("plus").disabled = z >= 32;
    $("minus").disabled = z <= 1;
  }
  function update(x, y, zoom) {
    z = clamp(zoom, 1, 32);
    cx = clamp(x, 0.5 / z, 1 - 0.5 / z);
    cy = clamp(y, 0.5 / z, 1 - 0.5 / z);
    refresh();
  }
  function zoom(next, u = 0.5, v = 0.5) {
    next = clamp(next, 1, 32);
    update(cx + (u - 0.5) * (1 / z - 1 / next), cy + (v - 0.5) * (1 / z - 1 / next), next);
  }
  function fit() {
    update(0.5, 0.5, 1);
  }
  function inspect(u, v) {
    update(cx + (u - 0.5) / z, cy + (v - 0.5) / z, 3);
  }
  function point(e) {
    const b = el.getBoundingClientRect();
    return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height];
  }
  $("fit").onclick = fit;
  $("plus").onclick = () => zoom(z * 1.6);
  $("minus").onclick = () => zoom(z / 1.6);
  el.onwheel = (e) => {
    e.preventDefault();
    zoom(z * Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -300, 300) * 0.0025), ...point(e));
  };
  el.ondblclick = (e) => {
    if (z > 1) fit();
    else inspect(...point(e));
  };
  el.onpointerdown = (e) => {
    if (e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, point(e));
  };
  function center() {
    const [a, b] = pointers.values();
    if (!b) return [...a, 0];
    return [
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      Math.hypot((a[0] - b[0]) * el.clientWidth, (a[1] - b[1]) * el.clientHeight),
    ];
  }
  el.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const [u, v, dist] = center();
    pointers.set(e.pointerId, point(e));
    const [x, y, newDist] = center();
    const next = dist > 2 ? clamp((z * newDist) / dist, 1, 32) : z;
    update(cx + (u - 0.5) / z - (x - 0.5) / next, cy + (v - 0.5) / z - (y - 0.5) / next, next);
  };
  el.onpointercancel = el.onpointerup = el.onlostpointercapture = (e) => pointers.delete(e.pointerId);
  el.onkeydown = (e) => {
    const move = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (move) update(cx + (move[0] * 0.14) / z, cy + (move[1] * 0.14) / z, z);
    else if (e.key === "+" || e.key === "=") zoom(z * 1.6);
    else if (e.key === "-") zoom(z / 1.6);
    else if (e.key === "0") fit();
    else return;
    e.preventDefault();
  };
  new ResizeObserver(refresh).observe(box);
  return {
    show(data, photo, reset) {
      d = data;
      img = photo;
      if (reset) fit();
      else refresh();
    },
    mode(v, s) {
      view = v;
      split = s;
      refresh();
    },
    fit,
  };
}

(() => {
  const R = ThreadArt,
    $ = (id) => document.getElementById("sa-" + id),
    root = new URL("../", document.currentScript.src),
    board = $("board"),
    viewer = threadViewer(board, paintThreads);
  function make(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  const defaults = () => ({
    pins: 240,
    lines: 3500,
    strength: 9,
    skip: 12,
    crop: 100,
    x: 50,
    y: 50,
    contrast: 180,
    density: -16,
    detail: 62,
    invert: false,
    ink: "#102436",
    paper: "#ffffff",
    weight: 120,
    showPins: true,
    clear: false,
    diameter: 400,
    extra: 12,
  });
  const presets = {
    Graphite: { ink: "#151719", paper: "#ffffff", invert: false },
    Midnight: { ink: "#fffbee", paper: "#111e37", invert: true },
    Cobalt: { ink: "#143da0", paper: "#f8fbff", invert: false },
    Copper: { ink: "#ffad74", paper: "#221918", invert: true },
    Forest: { ink: "#005749", paper: "#f4fff8", invert: false },
  };
  let s = defaults(),
    art,
    image,
    name,
    history = [],
    future = [],
    last = "",
    when = 0,
    mode = "art",
    ticket = 0,
    job,
    loading = false,
    source,
    version = 0,
    timer,
    worker,
    play = 0;
  const downloads = ["save", "cloud", "html", "csv", "template", "png"];
  const units = {
    strength: "%",
    crop: "%",
    x: "%",
    y: "%",
    contrast: "%",
    density: "%",
    detail: "%",
    weight: "%",
    diameter: " mm",
    extra: "%",
  };
  function say(message, bad = false) {
    $("status").textContent = message;
    $("status").classList.toggle("sa-bad", bad);
  }
  function buttons() {
    for (const k of downloads)
      $(k).disabled = !art || !!job || loading || (art.path.length < 2 && k !== "template");
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
  }
  function sync() {
    for (const [k, v] of Object.entries(s)) {
      const el = $(k);
      if (el.type === "checkbox") el.checked = v;
      else if (el.value !== String(v)) el.value = v;
      if ($(k + "Val")) $(k + "Val").textContent = v + (units[k] || "");
    }
    buttons();
  }
  function setView(next) {
    if (next === "original") stop();
    mode = next;
    for (const b of $("views").children) b.setAttribute("aria-pressed", String(next === b.dataset.view));
    $("compare").hidden = mode !== "split";
    viewer.mode(mode, +$("split").value / 100);
  }
  function update(change, key = "") {
    if (job) return;
    if (!key || last !== key || Date.now() - when > 500) {
      history.push({ ...s });
      if (history.length > 35) history.shift();
    }
    future = [];
    last = key;
    when = Date.now();
    change();
    if (mode === "original") setView("art");
    sync();
    schedule();
  }
  function undo(from, to) {
    if (!from.length || job) return;
    to.push(s);
    s = from.pop();
    last = "";
    sync();
    schedule();
  }
  $("undo").onclick = () => undo(history, future);
  $("redo").onclick = () => undo(future, history);
  $("reset").onclick = () => update(() => (s = defaults()));
  for (const k of Object.keys(s)) {
    const el = $(k);
    el.oninput = (e) => {
      if (e.isComposing) return;
      update(() => {
        s[k] = el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value;
      }, k);
    };
  }
  for (const [label, p] of Object.entries(presets)) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => update(() => Object.assign(s, p, { clear: false }));
    $("presets").append(b);
  }
  for (const tab of ["type", "tone", "export"])
    $(tab + "Tab").onclick = () => {
      for (const t of ["type", "tone", "export"]) {
        $(t + "Pane").hidden = t !== tab;
        $(t + "Tab").setAttribute("aria-pressed", String(t === tab));
      }
      $("controls").scrollTop = 0;
    };
  for (const b of $("views").children) b.onclick = () => setView(b.dataset.view);

  $("split").oninput = () => viewer.mode(mode, +$("split").value / 100);
  function check() {
    if (job?.stop) throw Error("Cancelled.");
  }
  $("cancel").onclick = () => {
    job.stop = true;

    $("task").textContent = "Cancelling…";
  };
  $("job").oncancel = (e) => {
    e.preventDefault();
    $("cancel").click();
  };
  async function run(action) {
    if (job || $("work").inert) return;
    job = {};

    ticket++;
    buttons();
    $("progress").removeAttribute("value");
    $("job").showModal();
    try {
      await action();
    } catch (e) {
      say(e.message || "Could not complete the operation.", true);
    } finally {
      $("job").close();
      job = null;
      buttons();
    }
  }
  function scaled(img, w, h) {
    const c = make(w, h),
      ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, w, h);
    return c;
  }
  async function decode(file) {
    if (file.size > 40 * 1048576) throw Error("Choose an image up to 40 MiB.");
    const sig = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    if (!/^(?:\xff\xd8\xff|\x89PNG\r\n\x1a\n|RIFF....WEBP)/s.test(sig))
      throw Error("Choose a JPEG, PNG or WebP image.");
    const img = await PZPhotoInput.decode(file);
    if (
      !img.width ||
      !img.height ||
      img.width * img.height > 24000000 ||
      Math.max(img.width, img.height) > 10000 ||
      Math.max(img.width, img.height) > 20 * Math.min(img.width, img.height)
    ) {
      img.close();
      throw Error("Use a photo up to 24 MP, 10,000 pixels per side and a 20:1 aspect ratio.");
    }
    return img;
  }
  async function openPhoto(file) {
    if (job) return;
    const id = ++ticket;
    loading = true;
    buttons();
    say("Opening photo…");
    let next;
    try {
      const demo = !file;
      if (demo) {
        const r = await fetch(new URL("sensor-dust-remover/assets/arch.jpg", root));
        if (!r.ok) throw Error("Example unavailable. Open your own photo.");
        file = new File([await r.blob()], "Delicate Arch.jpg", { type: "image/jpeg" });
      }
      next = await decode(file);
      if (id !== ticket) return;
      const [w, h] = [next.width, next.height].map((v) =>
        Math.max(1, Math.round(v * Math.min(1, 2560 / Math.max(next.width, next.height)))),
      );
      const preview = scaled(next, w, h);
      image?.close();
      image = next;
      next = null;
      source = preview;
      art = null;
      s = { ...s, x: 50, y: 50, crop: 100 };
      history = [];
      future = [];
      last = "";
      sync();
      name = file.name.replace(/\.[^.]*$/, "") || "photo";
      $("name").textContent = name + " · " + image.width + " × " + image.height;
      $("empty").hidden = true;
      setView("art");
      viewer.fit();
      schedule();
    } catch (e) {
      if (id === ticket) say(e.message, true);
    } finally {
      next?.close();
      if (id === ticket) {
        loading = false;
        buttons();
      }
    }
  }
  $("example").onclick = () => openPhoto();
  $("open").onclick = $("empty").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) openPhoto(f);
  };
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files.length && !e.target.matches?.("input,textarea,[contenteditable]")) {
      e.preventDefault();
      openPhoto(e.clipboardData.files[0]);
    }
  });
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      $("stage").classList.add("sa-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("sa-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("sa-drag");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      if (e.dataTransfer.files.length !== 1) return say("Drop one photo at a time.", true);
      openPhoto(e.dataTransfer.files[0]);
    }
  });

  function stop() {
    cancelAnimationFrame(play);
    play = 0;
    $("read").textContent = "Replay";
  }
  function show(count, guide = false) {
    if (!art) return;
    const max = art.path.length - 1;
    art.shown = Math.min(max, Math.max(0, count));
    art.guide = guide;
    $("step").max = max;
    $("step").value = art.shown;
    $("count").textContent = art.shown + " / " + max;
    const i = art.shown;
    $("move").textContent = !max
      ? "No path yet"
      : i < max
        ? "Pin " + (art.path[i] + 1) + " → " + (art.path[i + 1] + 1) + " · move " + (i + 1)
        : "Finished at pin " + (art.path[i] + 1);
    $("back").disabled = !i;
    $("next").disabled = i === max;
    viewer.show(art, art.photo, false);
  }
  function seek(i) {
    if (!art) return;
    stop();
    setView("art");
    show(i, true);
  }
  $("start").onclick = () => seek(0);
  $("end").onclick = () => seek(Infinity);
  $("step").oninput = () => seek(+$("step").value);
  $("next").onclick = () => seek(art?.shown + 1);
  $("back").onclick = () => seek(art?.shown - 1);
  $("read").onclick = () => {
    if (!art || play) return stop();
    setView("art");
    if (art.shown === art.path.length - 1) show(0, true);
    let t = performance.now(),
      pos = art.shown;
    $("read").textContent = "Pause";
    function frame(now) {
      pos += (Math.max(0, now - t) * Number($("speed").value)) / 1000;
      t = now;
      const i = Math.floor(pos);
      if (i !== art.shown) show(i, true);
      if (i >= art.path.length - 1) stop();
      else play = requestAnimationFrame(frame);
    }
    play = requestAnimationFrame(frame);
  };
  function dimensions() {
    const n = art.path.length - 1,
      m = R.length(art.path, s.pins, s.diameter);
    $("state").textContent = n.toLocaleString("en-US") + " lines · " + s.pins + " pins";
    $("size").textContent = m.toFixed(1) + " m of straight runs";
    const pitch = R.lineLength(0, 1, s.pins, s.diameter);
    $("estimate").textContent =
      "Pin spacing " +
      pitch.toFixed(2) +
      " mm. Plan for " +
      (m * (1 + s.extra / 100)).toFixed(1) +
      " m including allowance." +
      (pitch < 4 ? " Check that your pins will fit." : "");
    $("read").disabled = n === 0;
  }
  function crop(size) {
    const c = make(size, size),
      ctx = c.getContext("2d");
    const span = (Math.min(source.width, source.height) * 100) / s.crop;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      source,
      ((source.width - span) * s.x) / 100,
      ((source.height - span) * s.y) / 100,
      span,
      span,
      0,
      0,
      size,
      size,
    );
    return c;
  }
  function schedule() {
    stop();
    const id = ++version;
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    if (!image) return;
    const key = [
      name,
      s.pins,
      s.lines,
      s.strength,
      s.skip,
      s.crop,
      s.x,
      s.y,
      s.contrast,
      s.density,
      s.detail,
      s.invert,
    ].join("/");
    if (art && key === art.key) {
      art.s = { ...s };
      dimensions();
      show(art.shown, art.guide);
      buttons();
      return;
    }
    art = null;
    buttons();
    $("state").textContent = "Planning path…";
    $("size").textContent = "";
    $("estimate").textContent = "";
    $("move").textContent = "Planning…";
    $("count").textContent = "";
    $("step").max = 0;
    for (const k of ["back", "next", "read"]) $(k).disabled = true;
    say("Finding a continuous route…");
    const photo = make(1200, 1200),
      ctx = photo.getContext("2d");
    ctx.fillStyle = "#e1e8ec";
    ctx.fillRect(0, 0, 1200, 1200);
    ctx.beginPath();
    ctx.arc(600, 600, 552, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(crop(1104), 48, 48, 1104, 1104);
    const draft = { s: { ...s }, photo, key, pts: R.points(s.pins), path: [0], shown: 0 };
    board.hidden = false;
    viewer.show(draft, photo, false);
    function receive(path, done) {
      if (id !== version) return;
      draft.path = path;
      draft.shown = path.length - 1;
      viewer.show(draft, photo, false);
      if (!done) {
        $("state").textContent = "Planning · " + draft.shown + " / " + s.lines;
        return;
      }
      worker?.terminate();
      worker = null;
      art = draft;
      dimensions();
      show(art.shown);
      buttons();
      say(
        !art.shown
          ? "No useful lines found. Increase density, change the crop or invert the tones."
          : (art.shown < s.lines ? "Stopped at the last improving move. " : "") +
              "Choose Replay to watch the thread or Build for instructions.",
        !art.shown,
      );
    }
    timer = setTimeout(() => {
      if (version !== id) return;
      const size = 320;
      const pixels = crop(size).getContext("2d").getImageData(0, 0, size, size).data;
      function fallback() {
        if (id !== version) return;
        worker?.terminate();
        worker = null;
        const solve = R.solver(pixels, size, s);
        let last = 0;
        function runChunk() {
          if (id !== version) return;
          const done = solve.advance(24);
          if (done || performance.now() - last > 95) {
            receive(solve.path.slice(), done);
            last = performance.now();
          }
          if (!done) timer = setTimeout(runChunk, 0);
        }
        runChunk();
      }
      let url;
      try {
        // The website loads this tool cross-origin. Bundle just the pure solver
        // into a local worker so no worker script has to cross origins.
        const code =
          threadEngine.toString() +
          "\nonmessage=({data})=>{const route=threadEngine().solver(...data);let t=0;for(;;){const done=route.advance(48);if(done||performance.now()-t>95){postMessage([route.path,done]);t=performance.now()}if(done)break}}";
        url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
        worker = new Worker(url);
        worker.onmessage = (e) => receive(...e.data);
        worker.onerror = (e) => {
          e.preventDefault();
          fallback();
        };
        worker.postMessage([pixels, size, s]);
      } catch {
        fallback();
      } finally {
        if (url) URL.revokeObjectURL(url);
      }
    }, 95);
  }
  function svg(d, template) {
    const { s, path, pts } = d;
    const mm = s.diameter,
      w = template ? mm + 40 : 2000,
      h = template ? w + 15 : w,
      r = template ? mm : 0.92 * w;
    const f = (x) => Number(x.toFixed(4));
    const points = pts.map((p) => p.map((v) => f(w / 2 + v * r)));
    let data =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      w +
      (template ? "mm" : "") +
      '" height="' +
      h +
      (template ? "mm" : "") +
      '" viewBox="0 0 ' +
      w +
      " " +
      h +
      '">';
    if (template || !s.clear)
      data += '<rect width="100%" height="100%" fill="' + (template ? "white" : s.paper) + '"/>';
    if (template) {
      data +=
        '<g font-family="sans-serif" text-anchor="middle" fill="black" font-size="3"><circle cx="' +
        w / 2 +
        '" cy="' +
        w / 2 +
        '" r="' +
        r / 2 +
        '" fill="none" stroke="#aaa" stroke-width=".2"/>';
      points.forEach(([x, y], i) => {
        const scale = 1 + (2 * (5 + (i % 4) * 3.6)) / r;
        const xx = f(w / 2 + (x - w / 2) * scale),
          yy = f(w / 2 + (y - w / 2) * scale);
        data +=
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r=".45"/><path fill="none" d="M' +
          x +
          " " +
          y +
          "L" +
          xx +
          " " +
          yy +
          '" stroke="#aaa" stroke-width=".13"/><text x="' +
          xx +
          '" y="' +
          f(yy + 1) +
          '" stroke="white" stroke-width=".6" paint-order="stroke">' +
          (i + 1) +
          "</text>";
      });
      data +=
        '<text x="' +
        w / 2 +
        '" y="' +
        (w + 2) +
        '">' +
        s.pins +
        " pins · " +
        mm +
        ' mm diameter · clockwise from top</text><path stroke="black" stroke-width=".2" d="M' +
        (w / 2 - 25) +
        " " +
        (w + 6) +
        'v4m0 -2h50m0 -2v4"/><text x="' +
        w / 2 +
        '" y="' +
        (w + 13) +
        '">50 mm</text></g>';
    } else {
      data +=
        '<g fill="none" stroke="' +
        s.ink +
        '" stroke-opacity="' +
        s.strength / 100 +
        '" stroke-width="' +
        f(((s.weight / 100) * r) / 320) +
        '">';
      for (let j = 1; j < path.length; j++)
        data += '<path d="M' + points[path[j - 1]].join(" ") + "L" + points[path[j]].join(" ") + '"/>';
      data += "</g>";
      if (s.showPins)
        for (const [x, y] of points)
          data += '<circle cx="' + x + '" cy="' + y + '" r="' + r * 0.0028 + '" fill="' + s.ink + '"/>';
    }
    return data + "</svg>";
  }
  function csv(d) {
    const { path, s } = d,
      lines = ["Move,From pin,To pin,Distance mm,Pin count,Diameter mm"];
    for (let i = 1; i < path.length; i++)
      lines.push(
        [
          i,
          path[i - 1] + 1,
          path[i] + 1,
          R.lineLength(path[i - 1], path[i], s.pins, s.diameter).toFixed(2),
          s.pins,
          s.diameter,
        ].join(","),
      );
    return lines.join("\r\n");
  }
  function offline(d) {
    // Serialize only board geometry, colors and the pin sequence.
    const json = JSON.stringify({
      s: d.s,
      path: d.path,
      pts: d.pts,
      shown: d.shown === d.path.length - 1 ? 0 : d.shown,
      guide: true,
    }).replaceAll("<", "\\u003c");
    function guide(art) {
      const get = (id) => document.getElementById(id),
        n = art.path.length - 1;
      get("step").max = n;
      get("desc").textContent =
        art.s.pins + " pins · " + art.s.diameter + " mm · Start at pin 1, count clockwise.";
      function show(i) {
        const j = (art.shown = Math.min(n, Math.max(0, Math.floor(Number(i) || 0))));
        get("step").value = j;
        get("count").textContent = j + " of " + n + " lines completed";
        get("back").disabled = j === 0;
        get("next").disabled = j === n;
        get("move").textContent =
          j === n
            ? "Finish at pin " + (art.path[j] + 1)
            : "Pin " + (art.path[j] + 1) + " → " + (art.path[j + 1] + 1);
        get("after").textContent =
          j < n - 1 ? "Then to pin " + (art.path[j + 2] + 1) : j === n ? "All lines complete" : "Last line";
        paintThreads(get("board"), art);
      }
      get("step").onchange = (e) => show(e.target.value);
      get("back").onclick = () => show(art.shown - 1);
      get("next").onclick = () => show(art.shown + 1);
      document.onkeydown = (e) => {
        if (e.target === get("step") || e.repeat) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          show(art.shown + (e.key === "ArrowRight" ? 1 : -1));
        }
      };
      show(art.shown);
    }
    return (
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Thread guide · PhotoZone</title><style>body{font:16px system-ui;color:#132538;text-align:center;margin:12px}canvas{width:min(100%,50vh,640px);background:#c1cbd4}h1{font-size:clamp(24px,6vw,45px);margin:8px}button,input{font:inherit;padding:10px;border:1px solid #8d9daf;border-radius:5px}button{background:#105b50;color:#fff;min-width:105px;margin:6px}button:disabled{opacity:.4}input{width:80px}p{margin:8px}</style><p><strong>PhotoZone · Winding guide</strong></p><p id="desc"></p><canvas id="board" width="1180" height="1180"></canvas><h1 aria-live="polite" id="move"></h1><p id="after"></p><button id="back">Back</button><button id="next">Next</button><p id="count"></p><label>Resume after line <input id="step" type="number" min="0"></label><p>Use the arrow keys to move. Keep the completed count to resume later.</p><script>' +
      paintThreads.toString() +
      "\n(" +
      guide.toString() +
      ")(" +
      json +
      ")</script></html>"
    );
  }
  async function save(kind) {
    if (!art || loading) return;
    stop();
    const d = art,
      edge = +$("res").value;
    run(async () => {
      $("task").textContent = "Rendering all " + (d.path.length - 1).toLocaleString() + " lines…";
      await new Promise((r) => setTimeout(r, 0));
      check();
      const fmt = kind === "cloud" ? "png" : kind;
      const filename =
        name.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 80) +
        (fmt === "template" ? "-pin-layout.svg" : "-string-art." + fmt);
      let blob;
      if (fmt === "template" || fmt === "svg")
        blob = new Blob([svg(d, fmt === "template")], { type: "image/svg+xml;charset=utf-8" });
      else if (fmt === "html") blob = new Blob([offline(d)], { type: "text/html;charset=utf-8" });
      else if (fmt === "csv") blob = new Blob([csv(d)], { type: "text/csv;charset=utf-8" });
      else {
        const out = make(edge, edge);
        try {
          paintThreads(out, { ...d, shown: d.path.length - 1, guide: false });
          check();
          blob = await new Promise((r) => out.toBlob(r, "image/" + fmt, 0.98));
        } finally {
          out.width = 0;
        }
        if (!blob?.size || blob.type !== "image/" + fmt)
          throw Error("Encoding failed. Try a smaller size or PNG.");
      }
      check();
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download the PNG instead.");
        $("job").close();
        await window.PZCCloudSave.save([{ blob, name: filename }], { folder: "Tools/String Art" });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      say(filename + " · " + Math.ceil(blob.size / 1024).toLocaleString() + " KiB");
    });
  }
  for (const k of downloads) $(k).onclick = () => save(k === "save" ? "svg" : k);
  board.hidden = true;
  sync();
  setView("art");
  openPhoto();
})();
