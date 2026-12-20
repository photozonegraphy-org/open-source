"use strict";
(() => {
  const E = stereoEngine(),
    root = document.getElementById("lm"),
    $ = (id) => document.getElementById("st-" + id);
  const set = (id, t) => ($(id).textContent = t),
    all = (q) => Array.from(root.querySelectorAll(q)),
    press = (el, v) => el.setAttribute("aria-pressed", String(v)),
    tell = (t) => (document.getElementById("lm-status").textContent = t);
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const ctx = (c) => c.getContext("2d", { willReadFrequently: true, alpha: false });
  const cv = $("screen"),
    delay = () => new Promise((r) => setTimeout(r, 0));
  const library = new URL("../depth-motion-studio/vendor/encoder.mjs", document.currentScript.src).href;
  const styles = {
    red: "Full color with red over the left eye and cyan over the right.",
    mono: "Red and cyan from brightness only. Useful for photos with saturated colors.",
    half: "Left brightness in red, right color in green and blue.",
    green: "Green over the left eye, magenta over the right.",
    amber: "Red and green from the left eye and blue from the right.",
    parallel: "Left image first. Use a parallel-view stereo viewer.",
    cross: "Right image first for cross-eyed viewing.",
    vertical: "Left image on top. Right image below.",
    rows: "Alternating horizontal stripes. The first band belongs to the left eye.",
    columns: "Alternating vertical stripes. The first band belongs to the left eye.",
    wiggle: "Alternate the two views without glasses. Download a two-frame looping GIF.",
  };
  let media = null,
    names = [],
    s = E.defaults(),
    view = "result",
    pane = "studio",
    undo = [],
    redo = [],
    last = "",
    when = 0,
    grid = false,
    busy = false,
    cancel = null;
  let task = 0,
    pending = 0,
    fast = false,
    geom = null,
    drag = null,
    matching = null,
    replace = -1,
    playing = false,
    interval = 0,
    phase = 0,
    cache = null;
  const eyes = () => (s.swap ? [media[1], media[0]] : media);
  const dims = () => [media[0].width, media[0].height];
  function state() {
    for (const el of all("input,button,select")) el.disabled = busy || !media;
    for (const id of ["open", "file", "single", "demo", "inputLayout", "split", "one", "dismiss"])
      $(id).disabled = busy;
    $("undo").disabled = busy || !undo.length;
    $("redo").disabled = busy || !redo.length;
    $("cancel").hidden = !cancel;
    $("cancel").disabled = !cancel;
    root.setAttribute("aria-busy", String(busy));
  }
  function stop() {
    playing = false;
    phase = 0;
    clearTimeout(interval);
    set("play", "Play preview");
  }
  function play() {
    if (playing) {
      stop();
      queue();
      return;
    }
    view = "result";
    playing = true;
    set("play", "Pause preview");
    function tick() {
      if (!playing) return;
      phase = 1 - phase;
      queue();
      interval = setTimeout(tick, s.delay);
    }
    tick();
    sync();
  }
  async function job(fn) {
    if (busy) return;
    busy = true;
    drag = null;
    if (matching) view = "result";
    matching = null;
    stop();
    state();
    try {
      await fn();
    } catch (e) {
      tell(e.message || "Could not finish. Try a smaller image.");
    } finally {
      busy = false;
      cancel = null;
      state();
      queue();
    }
  }
  function record(k = "") {
    if (!k || k !== last || Date.now() - when > 500) {
      undo.push({ ...s });
      if (undo.length > 48) undo.shift();
    }
    last = k;
    when = Date.now();
    redo = [];
  }
  function restore(a, b) {
    if (!a.length) return;
    stop();
    matching = null;
    b.push(s);
    s = a.pop();
    last = "";
    view = "result";
    thumbs();
    sync();
  }
  function tab(id) {
    pane = id;
    for (const b of all("[data-pane]")) {
      const yes = b.dataset.pane === id;
      press(b, yes);
      $(b.dataset.pane).hidden = !yes;
    }
  }
  function thumbs() {
    for (const [i, k] of ["left", "right"].entries()) {
      const c = $(k + "Thumb"),
        g = ctx(c);
      g.fillStyle = "#091221";
      g.fillRect(0, 0, c.width, c.height);
      set(k + "Name", media ? names[s.swap ? 1 - i : i] : "");
      if (!media) continue;
      const img = eyes()[i],
        t = Math.min(c.width / img.width, c.height / img.height);
      g.drawImage(
        img,
        (c.width - img.width * t) / 2,
        (c.height - img.height * t) / 2,
        img.width * t,
        img.height * t,
      );
    }
  }
  function install(pair, titles = []) {
    for (const img of media || []) if (!pair?.includes(img)) img.close?.();
    stop();
    drag = matching = geom = cache = null;
    media = pair;
    names = titles;
    undo = [];
    redo = [];
    last = "";
    s = E.defaults();
    view = "result";
    document.getElementById("lm-name").textContent = pair ? "Stereo pair" : "Open two viewpoints";
    document.getElementById("lm-detail").textContent = pair
      ? dims().join(" × ") + " px per eye"
      : "Two photos or one combined image";
    $("import").hidden = true;
    set("feedback", "Match details vertically while keeping horizontal depth.");
    $("target").value = "result";
    tab("studio");
    thumbs();
    state();
    if (pair) sync();
    else {
      cv.width = 1;
      set("label", "");
      set("summary", "");
      tell("Cleared both photographs.");
    }
  }
  async function decode(f) {
    if (!/^image\/(jpeg|png|webp|avif)$/i.test(f.type) && !/[.](jpe?g|jfif|webp|png|avif)$/i.test(f.name))
      throw Error("Choose JPEG, PNG, WebP or supported AVIF.");
    if (f.size > 120e6) throw Error("Use files up to 120 MB.");
    try {
      return await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(f);
    } catch {
      throw Error("Could not decode " + f.name + ".");
    }
  }
  function check(w, h) {
    if (Math.min(w, h) < 64 || Math.max(w, h) > 12000 || w * h > 24000000)
      throw Error("Use 64–12,000 pixels per side and up to 24 MP per eye.");
  }
  function open(files, slot = -1) {
    job(async () => {
      tell("Reading views…");
      await delay();
      if (!files) {
        install(balloonPair(), ["Alpine flight · L", "Alpine flight · R"]);
        tell("Example · Compare the balloons in Overlay or choose Wiggle GIF to see the depth.");
        return;
      }
      const created = [];
      try {
        if (slot < 0 && files.length !== 2)
          throw Error("Choose two files together, or use Split image for a combined pair.");
        let pair = [],
          titles = [];
        if (slot === 2) {
          const src = await decode(files[0]);
          created.push(src);
          const order = $("inputLayout").value,
            wide = order === "lr" || order === "rl";
          const w = src.width / (wide ? 2 : 1),
            h = src.height / (wide ? 1 : 2);
          if (!Number.isInteger(w) || !Number.isInteger(h)) throw Error("The split dimension must be even.");
          check(w, h);
          for (const i of order === "rl" || order === "bt" ? [1, 0] : [0, 1]) {
            const img = await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(src, wide ? i * w : 0, wide ? 0 : i * h, w, h);
            created.push(img);
            pair.push(img);
            titles.push(files[0].name + " · " + (i + 1));
          }
        } else {
          if (slot >= 0) {
            pair = [...eyes()];
            titles = s.swap ? [names[1], names[0]] : [...names];
          }
          for (const [i, file] of files.entries()) {
            const img = await decode(file);
            created.push(img);
            check(img.width, img.height);
            const j = slot >= 0 ? slot : i;
            pair[j] = img;
            titles[j] = file.name;
          }
        }
        if (pair[0].width !== pair[1].width || pair[0].height !== pair[1].height)
          throw Error("Both views must have identical dimensions. The previous pair is unchanged.");
        install(pair, titles);
        tell("Check the left and right thumbnails. Use Swap if needed.");
      } finally {
        for (const img of created) if (!media?.includes(img)) img.close();
      }
    });
  }
  function layout(mode, cap) {
    return E.layout(...dims(), { ...s, mode }, cap);
  }
  function target() {
    return $("target").value === "result" ? s.mode : $("target").value;
  }
  function outputSpec() {
    const mode = target(),
      gif = mode === "wiggle",
      cap = Math.min(+$("size").value, gif ? 1200 : 8192);
    return { mode, gif, cap, ...layout(mode, cap) };
  }
  function sync(low = false) {
    if (!media) return;
    const [w, h] = dims();
    for (const [k, [a, b]] of Object.entries(E.limits)) {
      const el = $(k);
      el.min = a;
      el.max = b;
      el.step =
        k === "angle" ? 0.05 : k === "scale" ? 0.1 : k === "x" || k === "y" ? "any" : k === "delay" ? 10 : 1;
      el.value = s[k];
      let v = s[k] + (k === "delay" ? " ms" : k === "band" ? " px" : k === "angle" ? "°" : "%");
      if (k === "x" || k === "y") v = ((s[k] * (k === "x" ? w : h)) / 100).toFixed(1) + " px";
      set(k + "Out", v);
    }
    $("depth").min = -25;
    $("depth").max = 25;
    $("depth").step = "any";
    $("depth").value = s.x;
    set("depthOut", $("xOut").textContent);
    $("quality").min = 40;
    $("quality").max = 100;
    set("qualityOut", $("quality").value + "%");
    $("ratio").value = s.ratio;
    for (const b of all("[data-mode]")) press(b, b.dataset.mode === s.mode);
    for (const b of all("[data-view]")) press(b, b.dataset.view === view);
    press($("guide"), grid);
    press($("swap"), s.swap);
    $("sat").parentElement.hidden = !["red", "green", "amber", "half"].includes(s.mode);
    $("delay").parentElement.hidden = $("play").hidden = s.mode !== "wiggle";
    $("band").parentElement.hidden = !["rows", "columns"].includes(s.mode);
    const out = outputSpec();
    $("format").parentElement.hidden = out.gif;
    $("quality").parentElement.hidden = out.gif || $("format").value === "png";
    set(
      "summary",
      out.outWidth + " × " + out.outHeight + " px · " + (out.gif ? "GIF" : $("format").value.toUpperCase()),
    );
    set("desc", styles[s.mode]);
    set(
      "tip",
      matching
        ? "Click a distinct feature in the " + (matching.first ? "right" : "left") + " view. Escape cancels."
        : view === "result"
          ? "Drag to adjust the right eye. Click a thumbnail to replace that photograph."
          : "Drag to position the right eye. Select Result to review the output.",
    );
    set(
      "label",
      matching
        ? "Match · " + (matching.first ? "Right eye" : "Left eye")
        : view === "result"
          ? ""
          : view[0].toUpperCase() + view.slice(1),
    );
    state();
    cache = null;
    queue(low);
  }
  function queue(low = false) {
    fast = low;
    clearTimeout(pending);
    if (low) pending = setTimeout(() => queue(), 140);
    if (!task)
      task = requestAnimationFrame(() => {
        task = 0;
        if (media) paint();
      });
  }
  function aligned(img, right, geo) {
    const { W, H, cx, cy, width, height, theta, z, dx, dy } = geo,
      c = make(W, H),
      g = ctx(c);
    g.imageSmoothingQuality = fast && !busy ? "low" : "high";
    g.translate(W / 2, H / 2);
    g.scale(W / width, H / height);
    g.translate(-cx, -cy);
    if (right) {
      g.translate(img.width / 2 + dx, img.height / 2 + dy);
      g.rotate(theta);
      g.scale(z, z);
      g.translate(-img.width / 2, -img.height / 2);
    }
    g.drawImage(img, 0, 0);
    return c;
  }
  function render(mode, cap) {
    const geo = layout(mode, cap),
      { W, H, outWidth, outHeight } = geo;
    const [a, b] = eyes();
    if (mode === "left") return [aligned(a, false, geo)];
    const R = aligned(b, true, geo),
      L = mode === "right" ? null : aligned(a, false, geo);
    const rg = ctx(R);
    if (s.balance) {
      const d = rg.getImageData(0, 0, W, H),
        gain = 2 ** (s.balance / 50);
      for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] *= gain;
      rg.putImageData(d, 0, 0);
    }
    if (mode === "wiggle") return [L, R];
    if (mode === "right") return [R];
    if (outWidth !== W || outHeight !== H) {
      const out = make(outWidth, outHeight),
        g = ctx(out);
      g.drawImage(mode === "cross" ? R : L, 0, 0);
      g.drawImage(mode === "cross" ? L : R, outWidth - W, outHeight - H);
      L.width = R.width = 1;
      return [out];
    }
    const lg = ctx(L),
      d = lg.getImageData(0, 0, W, H);
    E.combine(d.data, rg.getImageData(0, 0, W, H).data, W, { ...s, balance: 0 }, mode);
    lg.putImageData(d, 0, 0);
    R.width = 1;
    return [L];
  }
  function paint() {
    const mode = view === "result" ? s.mode : view;
    const w = (cv.width = Math.max(1, Math.round(cv.clientWidth))),
      h = (cv.height = Math.max(1, Math.round(cv.clientHeight)));
    const cap = Math.round(Math.min(fast ? 480 : 1280, Math.max(w, h)));
    if (!cache || cache.mode !== mode || cache.cap !== cap) cache = { mode, cap, frames: render(mode, cap) };
    const img = cache.frames[phase] || cache.frames[0],
      k = Math.min(w / img.width, h / img.height);
    const a = img.width * k,
      b = img.height * k,
      x = (w - a) / 2,
      y = (h - b) / 2;
    geom = { x, y, a, b, geo: layout(mode, cap) };
    const g = cv.getContext("2d");
    g.drawImage(img, x, y, a, b);
    if (grid || matching) {
      g.fillStyle = "#ffffff75";
      for (let j = 1; j < 6; j++) {
        g.fillRect(x + (j * a) / 6, y, 1, b);
        g.fillRect(x, y + (j * b) / 6, a, 1);
      }
    }
    if (matching?.first) {
      const q = matching.first;
      g.strokeStyle = "#ffb432";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x + q.u * a, y + q.v * b, 10, 0, Math.PI * 2);
      g.stroke();
    }
  }
  function align(center) {
    job(async () => {
      tell("Comparing image details…");
      await delay();
      const [W, H] = dims(),
        k = Math.min(1, 256 / Math.max(W, H)),
        w = Math.round(W * k),
        h = Math.round(H * k);
      const [L, R] = eyes().map((img) => {
        const g = ctx(make(w, h));
        g.imageSmoothingQuality = "high";
        g.drawImage(img, 0, 0, w, h);
        return g.getImageData(0, 0, w, h).data;
      });
      const res = await new Promise((resolve, reject) => {
        let url, worker;
        const close = () => {
          worker?.terminate();
          if (url) URL.revokeObjectURL(url);
        };
        try {
          url = URL.createObjectURL(
            new Blob(
              ["const E=(" + stereoEngine.toString() + ")();onmessage=e=>postMessage(E.estimate(...e.data))"],
              { type: "text/javascript" },
            ),
          );
          worker = new Worker(url);
          cancel = () => {
            close();
            reject(Error("Alignment cancelled."));
          };
          state();
          worker.onmessage = (e) => {
            close();
            resolve(e.data);
          };
          worker.onerror = (e) => {
            e.preventDefault();
            close();
            reject(Error("Automatic alignment unavailable. Match a point manually."));
          };
          worker.postMessage([L, R, w, h], [L.buffer, R.buffer]);
        } catch {
          close();
          resolve(E.estimate(L, R, w, h));
        }
      });
      if (!res) {
        const msg = "No reliable match. Use Match a point on a sharp feature.";
        set("feedback", msg);
        tell(msg);
        return;
      }
      record();
      s.y = res.y;
      if (center) s.x = res.x;
      s.angle = 0;
      s.scale = 100;
      const msg =
        res.count +
        " matching patches · " +
        ((s.y * H) / 100).toFixed(1) +
        " px vertical shift. Rotation and scale reset.";
      set("feedback", msg);
      tell(msg);
      view = "overlay";
      sync();
    });
  }
  function shift(x, y) {
    s.x = E.clamp(x, -25, 25);
    s.y = E.clamp(y, -20, 20);
  }
  function nudge(x, y) {
    if (!media || busy) return;
    stop();
    matching = null;
    record("nudge");
    const [w, h] = dims();
    shift(s.x + (x * 100) / w, s.y + (y * 100) / h);
    if (view === "left" || view === "right") view = "overlay";
    sync(true);
  }
  function match() {
    stop();
    matching = {};
    view = "left";
    sync();
  }
  cv.onpointerdown = (e) => {
    if (!media || !geom || busy || !e.isPrimary || e.button !== 0) return;
    const { a, b, x, y, geo } = geom,
      r = cv.getBoundingClientRect(),
      u = (e.clientX - r.left - x) / a,
      v = (e.clientY - r.top - y) / b;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    cv.focus({ preventScroll: true });
    if (matching) {
      if (!matching.first) {
        matching.first = { u, v };
        view = "right";
        sync();
        return;
      }
      const [W, H] = dims(),
        dx = s.x + ((matching.first.u - u) * geo.width * 100) / W,
        dy = s.y + ((matching.first.v - v) * geo.height * 100) / H;
      matching = null;
      view = "overlay";
      if (Math.abs(dx) > 25 || Math.abs(dy) > 20)
        tell("That offset is outside the adjustment range. Try closer viewpoints.");
      else {
        record();
        shift(dx, dy);
        tell("Point aligned. Check Overlay and Result.");
      }
      sync();
      return;
    }
    stop();
    record();
    cv.setPointerCapture(e.pointerId);
    if (view !== "overlay" && view !== "difference") view = "overlay";
    drag = {
      x: e.clientX,
      y: e.clientY,
      dx: s.x,
      dy: s.y,
      base: Math.min(cv.clientWidth / geom.geo.width, cv.clientHeight / geom.geo.height),
    };
    sync();
  };
  cv.onpointermove = (e) => {
    if (!drag || !geom) return;
    const [w, h] = dims();
    shift(
      drag.dx + (((e.clientX - drag.x) / drag.base) * 100) / w,
      drag.dy + (((e.clientY - drag.y) / drag.base) * 100) / h,
    );
    sync(true);
  };
  cv.onlostpointercapture = () => {
    drag = null;
    queue();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (matching) {
        matching = null;
        view = "result";
        sync();
      } else if (root.classList.contains("lm-big")) actions.full();
      return;
    }
    if (!media || busy || drag || !root.contains(e.target) || e.target.matches("input,select")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? actions.redo() : actions.undo();
    }
    const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir && e.target === cv) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      nudge(dir[0] * step, dir[1] * step);
    }
  });
  function download(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function encodeGIF(frames) {
    let lib;
    try {
      lib = await import(library);
    } catch {
      throw Error("The GIF encoder could not load. Check your connection or download a still.");
    }
    const enc = lib.GIFEncoder();
    for (const c of frames) {
      const { width: w, height: h } = c,
        bytes = ctx(c).getImageData(0, 0, w, h).data;
      const palette = lib.quantize(bytes, 256);
      enc.writeFrame(lib.applyPalette(bytes, palette), w, h, { palette, delay: s.delay, repeat: 0 });
      await delay();
    }
    enc.finish();
    return new Blob([enc.bytes()], { type: "image/gif" });
  }
  function save(cloud) {
    job(async () => {
      tell("Rendering both views…");
      await delay();
      const { mode, gif, cap } = outputSpec();
      const frames = render(mode, cap);
      const fmt = gif ? "gif" : $("format").value,
        mime = "image/" + fmt;
      const name = "stereo-" + mode + "." + (fmt === "jpeg" ? "jpg" : fmt);
      const blob = gif
        ? await encodeGIF(frames)
        : await new Promise((r) => frames[0].toBlob(r, mime, +$("quality").value / 100));
      frames.forEach((c) => (c.width = 1));
      if (!blob || blob.type !== mime) throw Error("Encoding failed. Try a smaller size or PNG.");
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Stereo Photo Studio" });
      } else download(name, blob);
      tell(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
    });
  }
  for (const b of all("[data-mode]"))
    b.onclick = () => {
      stop();
      matching = null;
      record();
      s.mode = b.dataset.mode;
      view = "result";
      $("target").value = "result";
      if (s.mode === "wiggle" && !matchMedia("(prefers-reduced-motion: reduce)").matches) play();
      else sync();
    };
  for (const b of all("[data-view]"))
    b.onclick = () => {
      stop();
      matching = null;
      view = b.dataset.view;
      sync();
    };
  for (const b of all("[data-pane]"))
    b.onclick = () => {
      stop();
      matching = null;
      tab(b.dataset.pane);
      view = pane === "align" ? "overlay" : "result";
      sync();
    };
  for (const id of [...Object.keys(E.limits), "ratio", "depth"]) {
    const key = id === "depth" ? "x" : id;
    $(id).oninput = () => {
      matching = null;
      record(key);
      s[key] = key === "ratio" ? $(id).value : +$(id).value;
      if (view === "left" || view === "right") view = "overlay";
      sync(true);
    };
  }
  for (const id of ["size", "quality", "format", "target"]) $(id).oninput = () => sync();
  const choose = (i) => {
    replace = i;
    $("one").click();
  };
  const actions = {
    open: () => $("file").click(),
    demo: () => open(),
    clear: () => install(null),
    single: () => {
      $("import").hidden = !$("import").hidden;
    },
    dismiss: () => ($("import").hidden = true),
    split: () => choose(2),
    leftFile: () => choose(0),
    rightFile: () => choose(1),
    swap: () => {
      stop();
      matching = null;
      record();
      s.swap = !s.swap;
      s.x = s.y = s.angle = 0;
      s.scale = 100;
      thumbs();
      sync();
      tell("Swapped eyes. Alignment reset.");
    },
    reset: () => {
      stop();
      matching = null;
      record();
      s = E.defaults();
      view = "result";
      $("target").value = "result";
      thumbs();
      sync();
      tell("Default camera settings restored.");
    },
    undo: () => restore(undo, redo),
    redo: () => restore(redo, undo),
    guide: () => {
      grid = !grid;
      press($("guide"), grid);
      queue();
    },
    full: () => set("full", root.classList.toggle("lm-big") ? "Exit" : "Expand"),
    auto: () => align(false),
    center: () => align(true),
    cancel: () => cancel?.(),
    play,
    match,
    correspond: match,
    west: () => nudge(-1, 0),
    east: () => nudge(1, 0),
    north: () => nudge(0, -1),
    south: () => nudge(0, 1),
    zero: () => {
      matching = null;
      record();
      s.x = s.y = s.angle = 0;
      s.scale = 100;
      sync();
    },
    export: () => {
      stop();
      matching = null;
      view = "result";
      tab("save");
      sync();
      $("download").scrollIntoView({ block: "nearest" });
    },
    download: () => save(false),
    cloud: () => save(true),
    preset: () =>
      download(
        "stereo-settings.json",
        new Blob([JSON.stringify({ type: "pz.stereo.1", settings: s }, null, 2)], {
          type: "application/json",
        }),
      ),
    restore: () => $("json").click(),
  };
  for (const [id, fn] of Object.entries(actions)) if ($(id)) $(id).onclick = fn;
  $("file").onchange = () => {
    const fs = [...$("file").files];
    $("file").value = "";
    if (fs.length) open(fs);
  };
  $("one").onchange = () => {
    const file = $("one").files[0];
    $("one").value = "";
    if (file) open([file], replace);
  };
  $("json").onchange = () => {
    const file = $("json").files[0];
    $("json").value = "";
    if (!file) return;
    job(async () => {
      if (file.size > 16000) throw Error("Choose a Stereo Photo Studio settings file.");
      const data = JSON.parse(await file.text());
      if (data?.type !== "pz.stereo.1") throw Error("Unknown preset.");
      const cfg = E.validate(data.settings);
      record();
      s = cfg;
      thumbs();
      view = "result";
      $("target").value = "result";
      sync();
      tell("Stereo settings restored.");
    });
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (!busy) open([...e.dataTransfer.files]);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stop();
      queue();
    }
  });
  new ResizeObserver(() => queue()).observe($("stage"));
  $("quality").min = 40;
  $("quality").max = 100;
  $("quality").value = 94;
  $("size").value = "8192";
  open();
})();
