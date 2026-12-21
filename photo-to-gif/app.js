"use strict";
(() => {
  const B = PhotoGif,
    $ = (id) => document.getElementById("pg-" + id),
    root = new URL("../", document.currentScript.src);
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const board = $("board"),
    current = () => photos[index];
  const framing = () => ({ x: 0.5, y: 0.5, turn: 0, flip: false, fit: false, zoom: 1 });
  const defaults = () => ({
    order: "forward",
    loop: true,
    delay: 800,
    effect: "fade",
    steps: 4,
    w: 640,
    h: 480,
    bg: "#132432",
  });
  let photos = [],
    s = defaults(),
    index = 0,
    seq,
    example = false,
    serial = 0,
    job,
    drag,
    playing = false,
    pos = 0,
    raf,
    started,
    tab = "loop",
    past = [],
    future = [],
    last = "",
    when = 0,
    invalid = false;
  const sec = (ms) => (ms / 1000).toFixed(2) + " s";
  const press = (el, on) => el.setAttribute("aria-pressed", String(on));
  function say(msg, bad = false) {
    $("status").textContent = msg;
    $("status").classList.toggle("pg-error", bad);
  }
  function layer(g, p, pic) {
    g.save();
    g.beginPath();
    g.rect(0, 0, s.w, s.h);
    g.clip();
    g.fillStyle = s.bg;
    g.fillRect(0, 0, s.w, s.h);
    const r = B.box(p, s.w, s.h);
    g.save();
    g.translate(r.x + r.w / 2, r.y + r.h / 2);
    if (p.flip) g.scale(-1, 1);
    g.rotate((Math.PI * p.turn) / 2);
    const w = p.turn % 2 ? r.h : r.w,
      h = p.turn % 2 ? r.w : r.h;
    g.drawImage(pic, -w / 2, -h / 2, w, h);
    g.restore();
    if (p.caption) {
      const px = Math.min(s.w * 0.058, s.h * 0.072);
      g.font = "750 " + px + "px ManropeLM, sans-serif";
      const chars = Array.from(p.caption);
      while (chars.length && g.measureText(chars.join("") + "…").width > s.w * 0.9) chars.pop();
      const text = chars.join("") + (chars.length < Array.from(p.caption).length ? "…" : "");
      g.fillStyle = "#071623c9";
      g.fillRect(0, s.h - px * 2, s.w, px * 2);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#ffffff";
      g.fillText(text, s.w / 2, s.h - px, s.w * 0.94);
    }
    g.restore();
  }
  function paint(c, step, img, next, overlay = false) {
    const { a, b, t } = step,
      g = c.getContext("2d", { willReadFrequently: c !== board });
    g.setTransform(c.width / s.w, 0, 0, c.height / s.h, 0, 0);
    g.imageSmoothingQuality = c === board ? "medium" : "high";
    g.save();
    if (t && s.effect === "slide") g.translate(-Math.round(t * s.w), 0);
    layer(g, photos[a], img);
    g.restore();
    if (t) {
      g.save();
      if (s.effect === "fade") {
        // Blend the fully composited photo so the paper and image do not fade separately.
        const surface = make(c.width, c.height),
          ctx = surface.getContext("2d");
        ctx.setTransform(c.width / s.w, 0, 0, c.height / s.h, 0, 0);
        ctx.imageSmoothingQuality = g.imageSmoothingQuality;
        layer(ctx, photos[b], next);
        g.globalAlpha = t;
        g.drawImage(surface, 0, 0, s.w, s.h);
        surface.width = 0;
      } else {
        if (s.effect === "wipe") {
          g.beginPath();
          g.rect(0, 0, Math.round(t * s.w), s.h);
          g.clip();
        }
        if (s.effect === "slide") g.translate(s.w - Math.round(t * s.w), 0);
        layer(g, photos[b], next);
      }
      g.restore();
    } else if (overlay && a > 0) {
      const prev = make(c.width, c.height),
        ctx = prev.getContext("2d");
      ctx.setTransform(c.width / s.w, 0, 0, c.height / s.h, 0, 0);
      layer(ctx, photos[a - 1], photos[a - 1].mini);
      g.save();
      g.globalAlpha = 0.38;
      g.drawImage(prev, 0, 0, s.w, s.h);
      g.restore();
      prev.width = 0;
    }
  }
  function show(step) {
    if (!step) return;
    paint(board, step, photos[step.a].mini, photos[step.b].mini, !playing && $("onion").checked);
    $("seek").value = pos;
    $("time").textContent = sec(pos);
  }
  function stop() {
    cancelAnimationFrame(raf);
    playing = false;
    $("play").textContent = "Play";
  }
  function animate(now) {
    if (!playing) return;
    let t = Math.max(0, now - started);
    if (t >= seq.duration && !s.loop) {
      stop();
      select(seq.steps.at(-1).a);
      pos = seq.duration - 1;
      $("time").textContent = sec(seq.duration);
      $("seek").value = pos;
      return;
    }
    pos = Math.floor(t % seq.duration);
    const st = B.at(seq, pos);
    if (st === animate.shown) return;
    animate.shown = st;
    if (index !== st.a) {
      index = st.a;
      active();
    }
    show(st);
    raf = requestAnimationFrame(animate);
  }
  function toggle() {
    if (photos.length < 2) return;
    if (playing) {
      stop();
      show(B.at(seq, pos));
      return;
    }
    if (pos >= seq.duration - 10 || (!s.loop && pos === seq.steps.at(-1).start)) pos = 0;
    animate.shown = null;
    playing = true;
    $("play").textContent = "Pause";
    started = performance.now() - pos;
    raf = requestAnimationFrame(animate);
  }
  $("play").onclick = toggle;
  $("seek").oninput = (e) => {
    stop();
    pos = +e.target.value;
    const st = B.at(seq, pos);
    index = st.a;
    active();
    show(st);
  };
  $("onion").onchange = () => {
    stop();
    select(index);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  function select(i) {
    stop();
    index = i;
    last = "";
    pos = seq.steps.find((step) => step.a === index)?.start || 0;
    active();
    show(B.at(seq, pos));
  }
  function snapshot() {
    return { photos: photos.map((p) => ({ ...p })), s: { ...s }, index };
  }
  function record(key) {
    stop();
    if (!key || last !== key || Date.now() - when > 600) {
      past.push(snapshot());
      if (past.length > 40) past.shift();
    }
    future = [];
    last = key;
    when = Date.now();
  }
  function change(fn, key = "", list = false) {
    if (job) return;
    record(key);
    fn();
    sync(list);
  }
  function undo(a, b) {
    if (job || !a.length) return;
    stop();
    drag = null;
    last = "";
    b.push(snapshot());
    ({ photos, s, index } = a.pop());
    sync(true);
  }
  $("undo").onclick = () => undo(past, future);
  $("redo").onclick = () => undo(future, past);
  function forget() {
    stop();
    past = [];
    future = [];
    last = "";
    drag = null;
  }
  function shift(i, j) {
    if (i === j || j < 0 || j >= photos.length) return;
    change(
      () => {
        photos = B.reorder(photos, i, j);
        index = j;
      },
      "",
      true,
    );
  }
  let dragged = -1;
  function strip() {
    $("strip").replaceChildren();
    photos.forEach((p, i) => {
      const btn = document.createElement("button"),
        thumb = make(144, 96),
        num = document.createElement("span"),
        hold = document.createElement("small");
      const k = Math.max(144 / p.mini.width, 96 / p.mini.height),
        w = p.mini.width * k,
        h = p.mini.height * k;
      thumb.getContext("2d").drawImage(p.mini, (144 - w) / 2, (96 - h) / 2, w, h);
      btn.append(thumb, num, hold);
      num.textContent = i + 1;
      btn.title = p.file.name;
      btn.setAttribute("aria-label", "Frame " + (i + 1) + " · " + p.file.name);
      btn.onclick = () => select(i);
      btn.draggable = true;
      btn.ondragstart = (e) => {
        dragged = i;
        e.dataTransfer.setData("text/plain", String(i));
        e.dataTransfer.effectAllowed = "move";
      };
      btn.ondragend = () => (dragged = -1);
      btn.ondragover = (e) => {
        if (dragged >= 0) e.preventDefault();
      };
      btn.ondrop = (e) => {
        if (dragged >= 0) {
          e.preventDefault();
          e.stopPropagation();
          shift(dragged, i);
          dragged = -1;
        }
      };
      $("strip").append(btn);
    });
  }
  function active() {
    const p = current(),
      n = photos.length;
    $("actions").hidden = $("panel").hidden = !n;
    $("prev").disabled = $("earlier").disabled = index === 0;
    $("next").disabled = $("later").disabled = index >= n - 1;
    $("copy").disabled = n >= 60;
    if (!p) return;
    $("name").textContent = p.file.name;
    $("name").title = p.file.name;
    $("current").textContent = "Frame " + (index + 1);
    $("ms").value = p.ms || "";
    $("ms").placeholder = s.delay + " ms · default";
    $("zoom").disabled = p.fit;
    $("zoom").value = Math.round(p.zoom * 100);
    $("zoomVal").textContent = $("zoom").value + "%";
    press($("fit"), p.fit);
    press($("fill"), !p.fit);
    press($("flip"), p.flip);
    if ($("caption").value !== p.caption) $("caption").value = p.caption;
    Array.from($("strip").children).forEach((b, i) => {
      press(b, i === index);
      b.lastChild.textContent = (photos[i].ms || s.delay) + " ms";
    });
    const el = $("strip").children[index];
    if (el) {
      const r = el.getBoundingClientRect(),
        parent = $("strip").getBoundingClientRect();
      if (r.right > parent.right) $("strip").scrollLeft += r.right - parent.right + 6;
      else if (r.left < parent.left) $("strip").scrollLeft -= parent.left - r.left + 6;
    }
  }
  function choose(k) {
    tab = k;
    for (const key of ["loop", "frame", "export"]) {
      $(key).hidden = k !== key;
      press($(key + "Tab"), k === key);
    }
  }
  for (const key of ["loop", "frame", "export"])
    $(key + "Tab").onclick = () => {
      stop();
      choose(key);
      if (key === "frame") select(index);
    };
  function limits() {
    const n = photos.length,
      large = s.w * s.h * seq.steps.length > 120000000;
    $("warning").textContent = invalid
      ? "Use whole numbers between 64 and 1,600, up to 1.6 MP."
      : large
        ? "Reduce output size or transition frames to stay under 120 million total pixels."
        : n === 1
          ? "Add another photo to make a GIF."
          : "";
    $("download").disabled = $("cloud").disabled = n < 2 || invalid || large;
    $("still").disabled = !n || invalid;
  }
  function sync(rebuild = false) {
    stop();
    invalid = false;
    const n = photos.length;
    seq = B.timeline(photos, s);
    pos = seq.steps.find((e) => e.a === index)?.start || 0;
    $("seek").max = Math.max(0, seq.duration - 10);
    $("seek").disabled = $("play").disabled = n < 2;
    $("frameTab").disabled = !n;
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    $("clear").disabled = !n && !past.length;
    $("board").hidden = !n;
    $("empty").hidden = !!n;
    $("count").textContent = (example && n ? "Example · " : "") + n + (n === 1 ? " photo" : " photos");
    $("stats").textContent =
      s.w + " × " + s.h + " px · " + seq.steps.length + " frames · " + sec(seq.duration);
    if (!n) {
      $("time").textContent = sec(0);
      $("seek").value = 0;
      if (tab === "frame") choose("loop");
    }
    for (const k of ["order", "delay", "effect", "steps", "w", "h", "bg"]) $(k).value = s[k];
    $("delayVal").textContent = s.delay + " ms";
    $("stepsVal").textContent = s.steps;
    $("repeat").checked = s.loop;
    $("blends").hidden = s.effect === "cut";
    const preset = s.w + "x" + s.h;
    $("preset").value = Array.from($("preset").options).some((o) => o.value === preset) ? preset : "custom";
    const k = Math.min(1, 1000 / Math.max(s.w, s.h));
    board.width = Math.round(s.w * k);
    board.height = Math.round(s.h * k);
    if (rebuild) strip();
    active();
    limits();
    show(B.at(seq, pos));
  }
  $("prev").onclick = () => select(index - 1);
  $("next").onclick = () => select(index + 1);
  $("earlier").onclick = () => shift(index, index - 1);
  $("later").onclick = () => shift(index, index + 1);
  $("copy").onclick = () =>
    change(
      () => {
        photos.splice(index + 1, 0, { ...current() });
        index++;
      },
      "",
      true,
    );
  $("remove").onclick = () =>
    change(
      () => {
        photos.splice(index, 1);
        index = Math.max(0, Math.min(index, photos.length - 1));
      },
      "",
      true,
    );
  $("sort").onclick = () =>
    change(
      () => {
        photos.sort((a, b) => a.file.name.localeCompare(b.file.name, undefined, { numeric: true }));
        index = s.order === "reverse" ? photos.length - 1 : 0;
      },
      "",
      true,
    );
  $("reverse").onclick = () =>
    change(
      () => {
        photos.reverse();
        index = s.order === "reverse" ? photos.length - 1 : 0;
      },
      "",
      true,
    );
  $("all").onclick = () => change(() => photos.forEach((p) => (p.ms = 0)));
  for (const b of $("speeds").children) b.onclick = () => change(() => (s.delay = +b.dataset.ms));
  for (const k of ["delay", "steps", "order", "effect", "bg", "repeat"])
    $(k).oninput = (e) =>
      change(() => {
        if (k === "repeat") s.loop = e.target.checked;
        else s[k] = ["steps", "delay"].includes(k) ? +e.target.value : e.target.value;
        if (k === "order") index = s.order === "reverse" ? Math.max(0, photos.length - 1) : 0;
      }, k);
  $("ms").onchange = (e) => change(() => (current().ms = e.target.value ? B.tick(+e.target.value) : 0));
  $("zoom").oninput = (e) => change(() => (current().zoom = +e.target.value / 100), "zoom");
  $("caption").oninput = (e) => change(() => (current().caption = e.target.value), "caption");
  $("reset").onclick = () => change(() => Object.assign(current(), framing()));
  $("fill").onclick = () => change(() => (current().fit = false));
  $("fit").onclick = () => change(() => (current().fit = true));
  $("rotate").onclick = () => change(() => (current().turn = (current().turn + 1) % 4));
  $("flip").onclick = () => change(() => (current().flip = !current().flip));
  $("apply").onclick = () =>
    change(() => {
      for (const p of photos) for (const key of Object.keys(framing())) p[key] = current()[key];
    });
  function resize(w, h) {
    if (!B.sizeOK(w, h)) {
      invalid = true;
      limits();
      return;
    }
    change(() => {
      s.w = w;
      s.h = h;
    });
  }
  $("preset").onchange = (e) =>
    e.target.value === "custom" ? $("w").select() : resize(...e.target.value.split("x").map(Number));
  $("w").onchange = $("h").onchange = () => resize(+$("w").value, +$("h").value);
  board.onpointerdown = (e) => {
    if (!photos.length || e.button !== 0 || drag) return;
    select(index);
    if (current().fit) return;
    board.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, p: current() };
  };
  board.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const r = board.getBoundingClientRect(),
      p = B.move(
        drag.p,
        s.w,
        s.h,
        ((e.clientX - drag.x) * s.w) / r.width,
        ((e.clientY - drag.y) * s.h) / r.height,
      );
    if (p.x === current().x && p.y === current().y) return;
    if (!drag.moved) {
      record();
      drag.moved = true;
    }
    photos[index] = p;
    show(B.at(seq, pos));
  };
  board.onpointercancel =
    board.onpointerup =
    board.onlostpointercapture =
      () => {
        if (drag) {
          drag = null;
          sync();
        }
      };
  board.onkeydown = (e) => {
    if (e.key === " ") {
      e.preventDefault();
      toggle();
      return;
    }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!dir || !photos.length) return;
    e.preventDefault();
    const d = e.shiftKey ? 10 : 1;
    change(() => (photos[index] = B.move(current(), s.w, s.h, d * dir[0], d * dir[1])), "arrow");
  };
  function check() {
    if (job?.cancelled) throw Error("Cancelled.");
  }
  $("cancel").onclick = () => {
    job.cancelled = true;
    job.interrupt?.();
    $("task").textContent = "Cancelling…";
  };
  $("dialog").oncancel = (e) => {
    e.preventDefault();
    $("cancel").click();
  };
  async function run(n, action) {
    if (job) return;
    stop();
    job = { cancelled: false };
    drag = null;
    serial++;
    $("progress").max = n;
    $("progress").value = 0;
    $("dialog").showModal();
    try {
      await action();
    } catch (e) {
      say(e.message || "Try a smaller image or canvas.", true);
    } finally {
      $("dialog").close();
      job = null;
    }
  }
  async function read(file) {
    if (file.size > 40 * 1048576) throw Error("File exceeds 40 MiB.");
    const header = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    if (!/^(?:\xff\xd8\xff|\x89PNG\r\n\x1a\n|RIFF....WEBP)/s.test(header))
      throw Error("Choose JPEG, PNG or WebP.");
    const image = await PZPhotoInput.decode(file);
    try {
      const w = image.width,
        h = image.height;
      if (!w || !h || w * h > 32000000 || Math.max(w, h) > 12000)
        throw Error("Use up to 32 MP and 12,000 pixels per side.");
      const s = Math.min(1, 760 / Math.max(w, h));
      const mini = make(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
      mini.getContext("2d").drawImage(image, 0, 0, mini.width, mini.height);
      return { file, mini, w, h, caption: "", ms: 0, ...framing() };
    } finally {
      image.close();
    }
  }
  async function add(files) {
    if (!files.length || job || $("dialog").open) return;
    serial++;
    const list = example ? [] : photos.slice();
    if (list.length + files.length > 60) {
      say("Use up to 60 photos. Remove some or clear the canvas first.", true);
      return;
    }
    const bytes =
      [...new Set(list.map((p) => p.file))].reduce((s, f) => s + f.size, 0) +
      files.reduce((s, f) => s + f.size, 0);
    if (bytes > 240 * 1048576) return say("The combined files exceed 240 MiB.", true);
    await run(files.length, async () => {
      const fresh = [];
      for (const file of files) {
        check();
        $("task").textContent = "Opening " + (fresh.length + 1) + " of " + files.length;
        try {
          fresh.push(await read(file));
        } catch (e) {
          throw Error(file.name + " · " + e.message + " Current set unchanged.");
        }
        $("progress").value = fresh.length;
      }
      check();
      photos = list.concat(fresh);
      index = s.order === "reverse" ? photos.length - 1 : 0;
      forget();
      example = false;
      sync(true);
      say("Drag thumbnails to reorder. Select Frame to adjust a photo.");
    });
  }
  async function sample() {
    if (job) return;
    const ticket = ++serial;
    say("Opening example…");
    try {
      const fresh = [];
      for (const path of [
        "saliency-map-generator/assets/lake.jpg",
        "sensor-dust-remover/assets/arch.jpg",
        "focus-stacking/assets/butterfly.jpg",
        "lens-correction/assets/station.jpg",
      ]) {
        const response = await fetch(new URL(path, root));
        if (!response.ok) throw Error();
        const file = new File([await response.blob()], path.split("/").pop(), { type: "image/jpeg" });
        if (ticket !== serial) return;
        fresh.push(await read(file));
      }
      if (ticket !== serial) return;
      s = defaults();
      index = 0;
      photos = fresh;
      example = true;
      forget();
      sync(true);
      say("Drop photos here or paste images to replace this example.");
    } catch {
      if (ticket === serial) say("Example unavailable. Choose your own photos.", true);
    }
  }
  $("example").onclick = () => {
    if (example || !photos.length || confirm("Replace the photos and its history with the example?"))
      sample();
  };
  $("open").onclick = $("empty").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    add(files);
  };
  $("clear").onclick = () => {
    serial++;
    forget();
    index = 0;
    photos = [];
    example = false;
    sync(true);
    say("Drop photos here or paste images.");
  };
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files?.length && !e.target.matches?.("input,textarea,[contenteditable]")) {
      e.preventDefault();
      add([...e.clipboardData.files]);
    }
  });
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      $("stage").classList.add("pg-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("pg-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("pg-drag");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      add([...e.dataTransfer.files]);
    }
  });
  // Keep palette construction and GIF compression off the playback thread.
  function encoderWorker() {
    let lib, gif, options, globalPalette;
    function palette(data) {
      const colors = lib.quantize(data, options.colors - 2);
      colors.push([255, 255, 255], [0, 0, 0]);
      return colors;
    }
    self.onmessage = async ({ data }) => {
      try {
        if (data.init) {
          options = data.init;
          lib = await import(options.url);
          gif = lib.GIFEncoder();
          if (data.sample) globalPalette = palette(data.sample);
        } else if (data.done) {
          gif.finish();
          const result = gif.bytes();
          self.postMessage({ result }, [result.buffer]);
          return;
        } else {
          const colors = globalPalette || palette(data.rgba);
          const indices = lib.applyPalette(data.rgba, colors);
          gif.writeFrame(indices, options.w, options.h, {
            palette: !globalPalette || data.first ? colors : undefined,
            delay: data.delay,
            repeat: options.loop ? 0 : -1,
          });
        }
        self.postMessage({ ok: true });
      } catch (e) {
        self.postMessage({ error: e.message });
      }
    };
  }
  function sampleColors() {
    // Include blended frames so the shared palette represents colors between shots.
    const frames = s.effect === "fade" ? seq.steps : seq.steps.filter((f) => !f.t);
    const edge = Math.min(128, Math.floor(Math.sqrt(524288 / frames.length)));
    const thumb = make(edge, edge),
      ctx = thumb.getContext("2d", { willReadFrequently: true });
    const pixels = new Uint8ClampedArray(frames.length * edge * edge * 4);
    frames.forEach((st, i) => {
      paint(thumb, st, photos[st.a].mini, photos[st.b].mini);
      pixels.set(ctx.getImageData(0, 0, edge, edge).data, i * edge * edge * 4);
    });
    return pixels;
  }
  async function encode() {
    const url = URL.createObjectURL(
      new Blob(["(" + encoderWorker.toString() + ")()"], { type: "text/javascript" }),
    );
    const cache = new Map(),
      c = make(s.w, s.h);
    let worker;
    async function original(p) {
      if (cache.has(p.file)) return cache.get(p.file);
      const image = await PZPhotoInput.decode(p.file);
      cache.set(p.file, image);
      return image;
    }
    function request(data, transfer = []) {
      check();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => fail("The encoder timed out. Try a smaller canvas."), 60000);
        const finish = () => {
          clearTimeout(timer);
          job.interrupt = null;
        };
        const fail = (message) => {
          finish();
          reject(Error(message));
        };
        job.interrupt = () => fail("Cancelled.");
        worker.onerror = () => fail("GIF encoder unavailable. Check that the encoder module can load.");
        worker.onmessage = ({ data }) => {
          finish();
          if (data.error) reject(Error(data.error));
          else resolve(data.result);
        };
        try {
          worker.postMessage(data, transfer);
        } catch (e) {
          fail(e.message);
        }
      });
    }
    try {
      worker = new Worker(url);
      const sample = $("palette").value === "shared" ? sampleColors() : null;
      await request(
        {
          init: {
            w: s.w,
            h: s.h,
            loop: s.loop,
            colors: +$("colors").value,
            url: new URL("depth-motion-studio/vendor/encoder.mjs", root).href,
          },
          sample,
        },
        sample ? [sample.buffer] : [],
      );
      for (const [i, st] of seq.steps.entries()) {
        check();
        $("task").textContent = "Encoding frame " + (i + 1) + " of " + seq.steps.length;
        const a = photos[st.a],
          b = st.t ? photos[st.b] : a;
        for (const [file, img] of cache)
          if (file !== a.file && file !== b.file) {
            img.close();
            cache.delete(file);
          }
        const src = await original(a);
        check();
        const next = await original(b);
        check();
        paint(c, st, src, next);
        const rgba = c.getContext("2d").getImageData(0, 0, s.w, s.h).data;
        if ($("dither").checked) B.dither(rgba, s.w);
        await request({ rgba, delay: st.delay, first: i === 0 }, [rgba.buffer]);
        $("progress").value = i + 1;
      }
      const bytes = await request({ done: true });
      return new Blob([bytes], { type: "image/gif" });
    } finally {
      worker?.terminate();
      URL.revokeObjectURL(url);
      c.width = 0;
      for (const img of cache.values()) img.close();
    }
  }
  async function still() {
    const c = make(s.w, s.h),
      image = await PZPhotoInput.decode(current().file);
    try {
      paint(c, { a: index, t: 0 }, image);
      const blob = await new Promise((resolve) => c.toBlob(resolve));
      if (!blob) throw Error("Could not save this frame. Reduce the canvas size.");
      return blob;
    } finally {
      c.width = 0;
      image.close();
    }
  }
  async function save(kind) {
    if (job || invalid || !photos.length || (kind !== "png" && $("download").disabled)) return;
    const single = kind === "png";
    await run(single ? 1 : seq.steps.length, async () => {
      $("task").textContent = single ? "Rendering frame…" : "Preparing GIF encoder…";
      if (document.fonts) await document.fonts.ready;
      check();
      const name = B.stem($("prefix").value) + (single ? "-" + (index + 1) + ".png" : ".gif");
      const blob = await (single ? still() : encode());
      check();
      if (kind === "cloud") {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download the GIF instead.");
        $("dialog").close();
        await window.PZCCloudSave.save([{ blob, name }], { folder: "Tools/Animated GIFs" });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      say(name + " · " + Math.max(1, Math.round(blob.size / 1024)).toLocaleString() + " KiB");
    });
  }
  $("download").onclick = () => save("gif");
  $("cloud").onclick = () => save("cloud");
  $("still").onclick = () => save("png");
  choose("loop");
  sync(true);
  sample();
})();
