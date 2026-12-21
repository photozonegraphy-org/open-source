"use strict";
function renderPaint(canvas, d, z = 1, cx = 0.5, cy = 0.5, kind = d.kind, preview = true) {
  const ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  ctx.save();
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w * (0.5 - cx * z), h * (0.5 - cy * z));
  ctx.scale((w * z) / d.width, (h * z) / d.height);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  for (const p of d.parts) {
    const item = style(d, p, kind, preview);
    ctx.fillStyle = item.fill;
    ctx.fill(p.curve, "evenodd");
    ctx.strokeStyle = item.line;
    ctx.lineWidth = item.stroke;
    ctx.stroke(p.curve);
  }
  for (const p of d.parts) {
    const item = style(d, p, kind, preview);
    if (!item.label) continue;
    ctx.fillStyle = d.s.ink;
    ctx.font = "600 " + item.font + "px Arial, sans-serif";
    ctx.fillText(String(p.color + 1), p.x, p.y + 0.04 * item.font);
  }
  ctx.restore();
}
function style(d, p, kind, preview) {
  const ref = kind === "art",
    paint = kind === "paint",
    filled = ref || (paint && d.filled[p.id]);
  const focus = preview && paint && d.s.highlight && !filled && d.selected === p.color;
  const label = kind === "sheet" || (paint && !filled);
  const font = Math.min(0.65 * p.side, (Math.max(d.width, d.height) * d.s.size) / 5700);
  const fill = filled ? d.key[p.color].hex : focus ? "#a8f0de" : "#ffffff";
  const line = ref && !d.s.edges ? fill : d.s.ink;
  const stroke =
    ref && !d.s.edges ? 0.12 : Math.min(0.32, (Math.max(d.width, d.height) * d.s.weight) / 125000);
  return { fill, line, label, font, stroke };
}
function patternViewer(el, paint, tap) {
  const $ = (k) => document.getElementById("pn-" + k);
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
    const k = Math.min((box.clientWidth - 12) / d.width, (box.clientHeight - 12) / d.height);
    const sw = Math.max(1, d.width * k),
      sh = Math.max(1, d.height * k);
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
    if ((view === "original" || view === "split") && img) {
      c.save();
      if (view === "split") {
        c.beginPath();
        c.rect(0, 0, w * split, h);
        c.clip();
      }
      c.clearRect(0, 0, w, h);
      if (view === "split") paint(el, d, z, cx, cy, "sheet");
      else c.drawImage(img, w * (0.5 - z * cx), h * (0.5 - z * cy), w * z, h * z);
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
  let down = null;
  function inspect(u, v) {
    update(cx + (u - 0.5) / z, cy + (v - 0.5) / z, 4);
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
    if (view === "paint") return;
    if (z > 1) fit();
    else inspect(...point(e));
  };
  el.onpointerdown = (e) => {
    if (e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, point(e));
    down = pointers.size === 1 ? [e.clientX, e.clientY] : null;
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
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) down = null;
    const [u, v, dist] = center();
    pointers.set(e.pointerId, point(e));
    const [x, y, newDist] = center();
    const next = dist > 2 ? clamp((z * newDist) / dist, 1, 32) : z;
    update(cx + (u - 0.5) / z - (x - 0.5) / next, cy + (v - 0.5) / z - (y - 0.5) / next, next);
  };
  el.onpointercancel = el.onlostpointercapture = (e) => {
    pointers.delete(e.pointerId);
    down = null;
  };
  el.onpointerup = (e) => {
    if (pointers.delete(e.pointerId) && down && d && view === "paint") {
      const [u, v] = point(e);
      tap((cx + (u - 0.5) / z) * d.width, (cy + (v - 0.5) / z) * d.height);
    }
    down = null;
  };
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
    focus: (x, y) => update(x, y, Math.max(z, 3)),
  };
}
(() => {
  const R = PaintEngine,
    $ = (id) => document.getElementById("pn-" + id),
    root = new URL("../", document.currentScript.src),
    board = $("board"),
    viewer = patternViewer(board, renderPaint, tap);
  function make(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  const presets = { easy: [7, 120, 104, 4], normal: [16, 260, 44, 2], fine: [20, 300, 24, 1] };
  const s = {
    colors: 16,
    detail: 260,
    min: 44,
    smooth: 2,
    size: 100,
    weight: 100,
    ink: "#485668",
    edges: false,
    highlight: true,
    assist: false,
  };
  let image,
    source,
    name,
    art,
    mode = "art",
    job,
    loading = false,
    ticket = 0,
    timer,
    worker,
    version = 0,
    erase = false,
    history = [],
    future = [];
  const downloads = ["save", "cloud", "html", "csv", "svg", "png", "pdf"];
  function say(message, bad = false) {
    $("status").textContent = message;
    $("status").classList.toggle("pn-bad", bad);
  }
  function buttons() {
    for (const k of downloads) $(k).disabled = !art || !!job || loading;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
  }
  function choices() {
    for (const k of ["fill", "find", "erase", "clear", "restore", "color"]) $(k).disabled = !art || !!job;
    buttons();
  }
  function setView(next) {
    mode = next;
    for (const b of $("views").children) b.setAttribute("aria-pressed", String(next === b.dataset.view));
    $("compare").hidden = mode !== "split";
    board.classList.toggle("paint", mode === "paint");
    if (art) art.kind = mode === "split" || mode === "original" ? "art" : mode;
    viewer.mode(mode, +$("split").value / 100);
  }
  function sync() {
    for (const [k, v] of Object.entries(s)) {
      const el = $(k);
      if (el.type === "checkbox") el.checked = v;
      else el.value = v;
      if ($(k + "Val")) $(k + "Val").textContent = v + (["weight", "size"].includes(k) ? "%" : "");
    }
  }
  function hasWork() {
    return art && (art.filled.some(Boolean) || art.key.some((v) => v.hex !== v.original));
  }
  function allow() {
    return !hasWork() || confirm("Start a new pattern? This will clear your painting and palette edits.");
  }
  function tab(key) {
    for (const k of ["type", "tone", "export"]) {
      $(k + "Pane").hidden = k !== key;
      $(k + "Tab").setAttribute("aria-pressed", String(k === key));
    }
    $("controls").scrollTop = 0;
    if (key === "tone") setView("paint");
  }
  for (const k of ["type", "tone", "export"]) $(k + "Tab").onclick = () => tab(k);
  for (const b of $("views").children)
    b.onclick = () => {
      setView(b.dataset.view);
      if (mode === "paint") tab("tone");
    };
  $("split").oninput = () => setView("split");
  for (const k of Object.keys(s))
    $(k).oninput = (e) => {
      const el = e.target,
        pattern = ["colors", "detail", "min", "smooth"].includes(k);
      if (pattern && !allow()) {
        sync();
        return;
      }
      s[k] = el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value;
      sync();
      if (pattern) schedule();
      else if (art) {
        if (["ink", "weight", "size"].includes(k)) setView("sheet");
        else if (k === "edges") setView("art");
        else setView("paint");
        refresh();
      }
    };
  function preset(k) {
    if (!allow()) return;
    [s.colors, s.detail, s.min, s.smooth] = presets[k];
    sync();
    schedule();
  }
  for (const k of Object.keys(presets)) $(k).onclick = () => preset(k);
  $("reset").onclick = () => {
    if (!allow()) return;
    Object.assign(s, {
      ink: "#485668",
      size: 100,
      weight: 100,
      edges: false,
      highlight: true,
      assist: false,
    });
    [s.colors, s.detail, s.min, s.smooth] = presets.normal;
    sync();
    viewer.fit();
    setView("art");
    schedule();
  };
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
        const r = await fetch(new URL("focus-stacking/assets/butterfly.jpg", root));
        if (!r.ok) throw Error("Example unavailable. Open your own photo.");
        file = new File([await r.blob()], "Butterfly.jpg", { type: "image/jpeg" });
      }
      next = await decode(file);
      if (id !== ticket || !allow()) return;
      const [w, h] = R.dimensions(next.width, next.height, Math.min(2048, Math.max(next.width, next.height)));
      const preview = scaled(next, w, h);
      image?.close();
      image = next;
      next = null;
      source = preview;
      tab("type");
      name = file.name.replace(/\.[^.]*$/, "") || "photo";
      $("name").textContent = name + " · " + image.width + " × " + image.height;
      $("empty").hidden = true;
      setView("split");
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
      $("stage").classList.add("pn-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("pn-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("pn-drag");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      if (e.dataTransfer.files.length !== 1) return say("Drop one photo at a time.", true);
      openPhoto(e.dataTransfer.files[0]);
    }
  });

  function schedule() {
    if (!source) return;
    const id = ++version;
    worker?.terminate();
    worker = null;
    clearTimeout(timer);
    history = [];
    future = [];
    art = null;
    erase = false;
    choices();
    $("presets").replaceChildren();
    $("state").textContent = "Tracing areas…";
    $("stat").textContent = "";
    $("summary").textContent = "";
    $("meter").value = 0;
    board.hidden = true;
    say("Building the palette and placing numbers…");
    if (mode === "original") setView("art");
    timer = setTimeout(() => {
      const [w, h] = R.dimensions(source.width, source.height, s.detail);
      const input = scaled(source, w, h).getContext("2d").getImageData(0, 0, w, h).data;
      const args = [input, w, h, { ...s }];
      function complete(data) {
        if (id !== version) return;
        worker?.terminate();
        worker = null;
        for (const p of data.parts) p.curve = new Path2D(p.path);
        art = { ...data, s, filled: new Uint8Array(data.parts.length), selected: 0 };
        data.key.forEach((color, i) => {
          color.original = color.hex;
          const swatch = document.createElement("button");
          swatch.className = "swatch";
          swatch.append(document.createElement("i"), String(i + 1));
          swatch.onclick = () => {
            art.selected = i;
            erase = false;
            tab("tone");
            refresh();
          };
          $("presets").append(swatch);
        });
        board.hidden = false;
        setView(mode);
        refresh();
        say("Select Paint to color individual regions. Switch to Numbers for the printable outline.");
      }
      function local() {
        if (id !== version) return;
        worker?.terminate();
        worker = null;
        try {
          complete(R.build(...args));
        } catch (e) {
          say("Could not process this image. Try Easy or a smaller photo.", true);
          $("state").textContent = "Pattern unavailable";
        }
      }
      let url;
      try {
        const code =
          makePaintEngine.toString() + "\nonmessage=e=>postMessage(makePaintEngine().build(...e.data))";
        url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
        worker = new Worker(url);
        worker.onmessage = (e) => complete(e.data);
        worker.onerror = (e) => {
          e.preventDefault();
          local();
        };
        worker.postMessage(args);
      } catch {
        local();
      } finally {
        if (url) URL.revokeObjectURL(url);
      }
    }, 115);
  }
  function refresh() {
    if (!art) return;
    const { key, selected, parts, filled } = art;
    const remaining = key.map((c) => c.count);
    let count = 0;
    for (const p of parts)
      if (filled[p.id]) {
        count++;
        remaining[p.color]--;
      }
    for (const [i, b] of Array.from($("presets").children).entries()) {
      b.firstChild.style.background = key[i].hex;
      b.setAttribute("aria-pressed", String(selected === i));
      b.title = "Paint " + (i + 1) + " · " + key[i].hex + " · " + remaining[i] + " remaining";
      b.setAttribute("aria-label", b.title);
      b.classList.toggle("complete", remaining[i] === 0);
    }
    $("color").value = key[selected].hex;
    $("summary").textContent =
      "Paint " +
      (selected + 1) +
      " · " +
      key[selected].hex.toUpperCase() +
      " · " +
      remaining[selected] +
      " left";
    $("meter").max = parts.length;
    $("meter").value = count;
    $("stat").textContent = count + " / " + parts.length + " painted";
    $("state").textContent = parts.length + " regions · " + key.length + " colors";
    $("erase").setAttribute("aria-pressed", String(erase));
    $("hint").textContent = parts.some((p) => p.side < 4)
      ? "Some labels are small. Try Easy or choose A3 for printing."
      : "Choose Numbers to inspect label sizes before printing.";
    viewer.show(art, source, false);
    choices();
    $("find").disabled = $("fill").disabled = remaining[selected] === 0;
    $("clear").disabled = !count;
  }
  function change(record, back = false) {
    if (record.hex) art.key[record.i].committed = art.key[record.i].hex = back ? record.old : record.hex;
    else for (const i of record.ids) art.filled[i] = back ? 1 - record.value : record.value;
    art.selected = record.i;
    refresh();
  }
  function commit(record) {
    if (!art || record.ids?.length === 0) return;
    history.push(record);
    if (history.length > 100) history.shift();
    future = [];
    change(record);
  }
  function undo(from, to, back) {
    if (!art || !from.length) return;
    const record = from.pop();
    to.push(record);
    setView("paint");
    change(record, back);
  }
  $("undo").onclick = () => undo(history, future, true);
  $("redo").onclick = () => undo(future, history, false);
  function tint(hex) {
    if (!art) return;
    const i = art.selected,
      old = art.key[i].hex;
    if (old !== hex) commit({ hex, old, i });
  }
  $("color").oninput = (e) => {
    if (art) {
      art.key[art.selected].hex = e.target.value;
      viewer.show(art, source, false);
    }
  };
  $("color").onchange = (e) => {
    if (!art) return;
    const i = art.selected;
    const old = art.key[i].committed ?? art.key[i].original;
    art.key[i].hex = old;
    tint(e.target.value);
  };
  $("restore").onclick = () => tint(art.key[art.selected].original);
  $("erase").onclick = () => {
    erase = !erase;
    setView("paint");
    refresh();
  };
  $("clear").onclick = () => {
    if (art && confirm("Clear all painted areas?"))
      commit({ i: art.selected, ids: art.parts.filter((p) => art.filled[p.id]).map((p) => p.id), value: 0 });
  };
  $("fill").onclick = () => {
    if (art) {
      setView("paint");
      commit({
        i: art.selected,
        ids: art.parts.filter((p) => p.color === art.selected && !art.filled[p.id]).map((p) => p.id),
        value: 1,
      });
    }
  };
  $("find").onclick = () => {
    if (!art) return;
    const p = art.parts.find((p) => p.color === art.selected && !art.filled[p.id]);
    if (p) {
      setView("paint");
      viewer.focus(p.x / art.width, p.y / art.height);
    }
  };
  const hit = make(1, 1).getContext("2d");
  function tap(x, y) {
    if (!art || x < 0 || y < 0 || x >= art.width || y >= art.height) return;
    let p = art.parts[art.ids[Math.floor(y) * art.width + Math.floor(x)]];
    if (!hit.isPointInPath(p.curve, x, y, "evenodd"))
      p = art.parts.find((q) => hit.isPointInPath(q.curve, x, y, "evenodd"));
    if (!p) return;
    if (!erase && !s.assist && p.color !== art.selected) {
      say("Choose paint " + (p.color + 1) + " for this region.");
      return;
    }
    const value = erase ? 0 : 1;
    if (art.filled[p.id] === value) return;
    commit({ ids: [p.id], value, i: p.color });
    say(
      art.filled.every(Boolean)
        ? "Painting complete. Export My painting to keep it."
        : erase
          ? "Paint removed."
          : "Painted area " + (p.color + 1) + ".",
    );
  }

  function svg(d, kind, edge) {
    const [w, h] = R.dimensions(d.width, d.height, edge);
    let body = "",
      numbers = "";
    for (const p of d.parts) {
      const v = style(d, p, kind, false);
      body +=
        '<path d="' +
        p.path +
        '" fill="' +
        v.fill +
        '" stroke="' +
        v.line +
        '" stroke-linejoin="round" stroke-width="' +
        v.stroke +
        '" fill-rule="evenodd"/>';
      if (v.label)
        numbers +=
          '<text x="' +
          p.x +
          '" y="' +
          (p.y + 0.34 * v.font) +
          '" font-size="' +
          v.font +
          '">' +
          (p.color + 1) +
          "</text>";
    }
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      w +
      '" height="' +
      h +
      '" viewBox="0 0 ' +
      d.width +
      " " +
      d.height +
      '">' +
      body +
      '<g text-anchor="middle" font-family="Arial, sans-serif" font-weight="600" fill="' +
      d.s.ink +
      '">' +
      numbers +
      "</g></svg>"
    );
  }
  function rgb(hex) {
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  }
  function csv(d) {
    return [
      "Number,Hex,Red,Green,Blue,Regions,Area percent",
      ...d.key.map((c, i) =>
        [i + 1, c.hex, ...rgb(c.hex), c.count, ((100 * c.area) / d.ids.length).toFixed(2)].join(","),
      ),
    ].join("\r\n");
  }
  async function png(d, kind, edge) {
    const c = make(...R.dimensions(d.width, d.height, edge));
    try {
      renderPaint(c, d, 1, 0.5, 0.5, kind, false);
      const blob = await new Promise((r) => c.toBlob(r, "image/png"));
      if (!blob) throw Error("Choose a smaller image size.");
      return blob;
    } finally {
      c.width = 0;
    }
  }
  async function kit(d) {
    if (!window.PDFLib) throw Error("PDF support unavailable. Try SVG.");
    const { PDFDocument, StandardFonts, rgb: color, PageSizes } = PDFLib;
    const doc = await PDFDocument.create();
    doc.setTitle("Paint by Numbers | PhotoZone Graphy");
    const bold = await doc.embedFont(StandardFonts.HelveticaBold),
      regular = await doc.embedFont(StandardFonts.Helvetica);
    const dark = color(0.08, 0.15, 0.22),
      green = color(0.01, 0.39, 0.31),
      muted = color(0.29, 0.37, 0.45);
    const size = PageSizes[$("paper").value];
    for (const [i, title] of ["Numbered worksheet", "Color reference", "Paint key"].entries()) {
      check();
      $("task").textContent = "Preparing page " + (i + 1) + " of 3…";
      const [w, h] = i < 2 && d.width > d.height ? [size[1], size[0]] : size;
      const page = doc.addPage([w, h]);
      function text(value, x, y, size = 10, font = regular, color = dark) {
        page.drawText(value, { x, y, size, font, color });
      }
      text("PHOTOZONE GRAPHY    /    PAINT BY NUMBERS", 32, h - 35, 9, bold, green);
      text(title, 32, h - 65, 21, bold);
      text("0" + (i + 1) + "   /   03", w - 84, h - 35, 10, bold, muted);
      text(d.parts.length + " regions     /     " + d.key.length + " colors", 32, 24, 9, regular, muted);
      text("photozonegraphy.com", w - 130, 24, 9, regular, muted);
      if (i < 2) {
        const bitmap = await png(d, i === 0 ? "sheet" : "art", 3600);
        const img = await doc.embedPng(await bitmap.arrayBuffer());
        const scale = Math.min((w - 64) / img.width, (h - 130) / img.height);
        page.drawImage(img, {
          x: (w - img.width * scale) / 2,
          y: 46 + (h - 130 - img.height * scale) / 2,
          width: img.width * scale,
          height: img.height * scale,
        });
      } else {
        text(
          "Match each number to its swatch. Area estimates show how much of the picture uses each color.",
          32,
          h - 90,
          10,
        );
        text(
          "RGB values describe screen colors. Printed colors and mixed paints may vary.",
          32,
          h - 106,
          10,
          regular,
          muted,
        );
        const dy = Math.min(62, (h - 164) / 12);
        d.key.forEach((c, k) => {
          const x = 32 + (Math.floor(k / 12) * (w - 60)) / 2,
            y = h - 151 - (k % 12) * dy;
          page.drawRectangle({
            x,
            y: y - 11,
            width: 29,
            height: 29,
            color: color(...rgb(c.hex).map((v) => v / 255)),
            borderColor: muted,
            borderWidth: 0.4,
          });
          text(String(k + 1).padStart(2, "0"), x + 40, y + 6, 12, bold);
          text(c.hex.toUpperCase(), x + 65, y + 6, 11, bold);
          text("RGB " + rgb(c.hex).join(" "), x + 131, y + 6, 9, regular, muted);
          text(
            c.count +
              (c.count === 1 ? " region   /   " : " regions   /   ") +
              ((100 * c.area) / d.ids.length).toFixed(1) +
              "% of area",
            x + 40,
            y - 9,
            9,
            regular,
            muted,
          );
        });
      }
    }
    check();
    return new Blob([await doc.save()], { type: "application/pdf" });
  }
  function activity(d) {
    // Only SVG paths, color values and completion flags are shared.
    function start() {
      const paths = [...document.querySelectorAll("svg path")],
        labels = document.querySelectorAll("svg text");
      const buttons = [...document.querySelectorAll("nav button")];
      const get = (id) => document.getElementById(id);
      let color = 1;
      function select(n) {
        color = n;
        buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i + 1 === color)));
      }
      function refresh() {
        let done = 0;
        paths.forEach((p, i) => {
          const on = p.dataset.filled === "1";
          const n = Number(labels[i].textContent);
          p.setAttribute("fill", on ? buttons[n - 1].dataset.color : "#ffffff");
          labels[i].style.display = on ? "none" : "";
          if (on) done++;
        });
        get("count").textContent =
          done === paths.length ? "Painting complete" : done + " / " + paths.length + " painted";
      }
      paths.forEach((p, i) => {
        p.onclick = () => {
          const n = Number(labels[i].textContent);
          if (p.dataset.filled === "1") p.dataset.filled = "0";
          else if (n === color || get("assist").checked) {
            p.dataset.filled = "1";
            select(n);
          } else {
            get("count").textContent = "Choose paint " + n;
            return;
          }
          refresh();
        };
      });
      buttons.forEach((b, i) => (b.onclick = () => select(i + 1)));
      get("reset").onclick = () => {
        if (confirm("Clear this painting?")) {
          for (const p of paths) p.dataset.filled = "0";
          refresh();
        }
      };
      get("save").onclick = () => {
        const url = URL.createObjectURL(
          new Blob(["<!doctype html>", document.documentElement.outerHTML], {
            type: "text/html;charset=utf-8",
          }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = "my-painting.html";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      };
      select(1);
      refresh();
    }
    let i = 0;
    const drawing = svg(d, "sheet", 2000).replaceAll(
      "<path ",
      () => '<path data-filled="' + d.filled[i++] + '" ',
    );
    const paints = d.key
      .map(
        (c, j) =>
          '<button data-color="' +
          c.hex +
          '"><i style="background:' +
          c.hex +
          '"></i>' +
          (j + 1) +
          "</button>",
      )
      .join("");
    return (
      '<!doctype html><html lang="en"><meta charset="utf-8"><title>Paint by Numbers | PhotoZone</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{background:#edf2f6;color:#132639;font:15px system-ui;margin:0 auto;text-align:center;max-width:1200px}header{padding:10px 5px;background:white}nav{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;padding:10px}svg{width:100%;height:auto;max-height:68vh;background:white}path,button{cursor:pointer}text{pointer-events:none;user-select:none}button{background:white;color:inherit;border:1px solid #afc1cf;padding:8px;border-radius:5px;font:inherit}button[aria-pressed=true]{outline:2px solid #056947}i{display:inline-block;border:1px solid #c4ccd7;width:20px;height:20px;border-radius:50%;vertical-align:middle;margin-right:5px}</style><header><strong>PhotoZone · Paint by Numbers</strong> &nbsp; <output id="count" aria-live="polite"></output></header><nav>' +
      paints +
      "</nav>" +
      drawing +
      '<p><label><input type="checkbox" id="assist"> Auto color</label> <button id="reset">Clear</button> <button id="save">Save progress</button></p><p>Choose a number and tap a matching region. Tap a painted area to erase. Save a new HTML copy to resume later.</p><script>(' +
      start.toString() +
      ")()</script></html>"
    );
  }
  async function save(kind) {
    if (!art || loading) return;
    const d = art,
      edge = +$("res").value,
      view = $("kind").value;
    run(async () => {
      $("task").textContent = "Preparing download…";
      await new Promise((r) => setTimeout(r, 0));
      check();
      const fmt = kind === "cloud" ? "png" : kind;
      const filename =
        name.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 70) +
        "-paint-" +
        (fmt === "pdf" ? "kit" : fmt === "csv" ? "key" : fmt === "html" ? "activity" : view) +
        "." +
        fmt;
      const blob =
        fmt === "pdf"
          ? await kit(d)
          : fmt === "html"
            ? new Blob([activity(d)], { type: "text/html;charset=utf-8" })
            : fmt === "svg"
              ? new Blob([svg(d, view, edge)], { type: "image/svg+xml;charset=utf-8" })
              : fmt === "csv"
                ? new Blob([csv(d)], { type: "text/csv;charset=utf-8" })
                : await png(d, view, edge);
      check();
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download the PNG instead.");
        $("job").close();
        await window.PZCCloudSave.save([{ blob, name: filename }], { folder: "Tools/Paint by Numbers" });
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
  for (const k of downloads) $(k).onclick = () => save(k === "save" ? "pdf" : k);
  board.hidden = true;
  choices();
  sync();
  setView("art");
  openPhoto();
})();
