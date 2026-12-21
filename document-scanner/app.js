"use strict";
(() => {
  const E = photoGeometry(),
    S = documentScan(E);
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("ds-" + id),
    text = (id, v) => ($(id).textContent = v);
  const source = $("source"),
    output = $("result"),
    loupe = $("loupe");
  const presets = {
    color: [85, 10, 0, 78],
    gray: [90, 14, 0, 78],
    ink: [100, 0, 0, 78],
    faint: [100, 65, -4, 85],
    natural: [0, 0, 0, 78],
  };
  const keys = ["paper", "contrast", "light", "threshold"];
  const current = () => pages[index];
  let pages = [],
    index = 0,
    active = null,
    busy = false,
    cancel = false,
    drag = null,
    corner = 0,
    timer,
    abort = null;
  const makeCanvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  function say(s, warn = false) {
    text("message", s);
    $("message").classList.toggle("warn", warn);
  }
  function encode(c, type, quality) {
    return new Promise((resolve, reject) =>
      c.toBlob(
        (blob) =>
          blob && blob.type === type
            ? resolve(blob)
            : reject(Error("Could not encode the image. Try a smaller output.")),
        type,
        quality,
      ),
    );
  }
  function check() {
    if (cancel) throw Error("Canceled.");
  }
  async function task(fn, stoppable = false) {
    if (busy || drag) return;
    busy = true;
    cancel = false;
    const lock = (v) => {
      root.querySelector(".lm-bar").inert = v;
      root.querySelector(".ds-layout").inert = v;
      $("stop").hidden = !v || !stoppable;
    };
    lock(true);
    try {
      await fn();
    } catch (e) {
      say(cancel ? "Canceled." : e.message || "Could not complete this action.", !cancel);
    } finally {
      abort = null;
      busy = false;
      lock(false);
    }
  }
  $("stop").onclick = () => {
    cancel = true;
    say("Canceling…");
    abort?.();
  };
  function canvasCopy(pic, max) {
    const z = Math.min(1, max / Math.max(pic.width, pic.height));
    const c = makeCanvas(Math.max(1, Math.round(pic.width * z)), Math.max(1, Math.round(pic.height * z)));
    const g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(pic, 0, 0, c.width, c.height);
    return c;
  }
  async function read(file) {
    if (file.size > 40 * 1048576) throw Error("Over 40 MiB");
    if (typeof Delivery === "undefined") throw Error("Image reader unavailable");
    const h = Delivery.header(new Uint8Array(await file.arrayBuffer()));
    if (h.animated || h.broken || !h.w || !h.h) throw Error("Use a complete still image");
    if (h.w * h.h > 32e6 || Math.max(h.w, h.h) > 12000 || Math.min(h.w, h.h) < 32)
      throw Error("Use 32–12,000 px per side and up to 32 MP");
    const image = await PZPhotoInput.decode(file);
    try {
      const w = image.width,
        h = image.height,
        c = canvasCopy(image, 1100);
      if (Math.min(c.width, c.height) < 12) throw Error("Page is too narrow");
      const src = c.getContext("2d").getImageData(0, 0, c.width, c.height);
      const found = S.detect(src);
      const p = {
        file,
        w,
        h,
        thumb: canvasCopy(c, 144).toDataURL("image/jpeg", 0.86),
        found,
        q: found || S.rect(c.width, c.height),
        o: { ...S.defaults, preset: "color" },
        sw: c.width,
        sh: c.height,
        past: [],
        future: [],
      };
      return { p, src };
    } finally {
      image.close();
    }
  }
  function select(i, src) {
    index = i;
    active = src;
    corner = 0;
    const p = current();
    if (p) {
      source.width = p.sw;
      source.height = p.sh;
    } else {
      source.width = output.width = 1;
      source.height = output.height = 1;
    }
    sync();
    strip();
  }
  async function choose(i) {
    const p = pages[i];
    if (!p) return;
    const pic = await PZPhotoInput.decode(p.file);
    try {
      const c = canvasCopy(pic, 1100);
      if (c.width !== p.sw || c.height !== p.sh) throw Error("The file has changed. Add it again.");
      select(i, c.getContext("2d").getImageData(0, 0, p.sw, p.sh));
      say(
        p.found
          ? "Check the page edges and text."
          : "Automatic detection was inconclusive. Check the corners.",
        !p.found,
      );
    } finally {
      pic.close();
    }
  }
  async function add(files, demo = false) {
    if (!files.length) return;
    const previous = pages[0]?.demo || demo ? [] : pages;
    if (previous.length + files.length > 30) throw Error("Select up to 30 photos in total.");
    const list = [],
      failed = [];
    let first;
    for (let i = 0; i < files.length; i++) {
      check();
      say("Opening photo " + (i + 1) + " of " + files.length + "…");
      try {
        const { p, src } = await read(files[i]);
        p.demo = demo;
        list.push(p);
        first ??= src;
      } catch (e) {
        failed.push(files[i].name + " · " + e.message);
      }
    }
    check();
    if (!list.length) throw Error(failed[0] || "No photos could be read.");
    pages = previous.concat(list);
    select(previous.length, first);
    const manual = list.filter((p) => !p.found).length;
    const message = manual
      ? manual + " full-image selections. Check the corners."
      : "Check the corners before exporting.";
    say(
      (failed.length ? failed.length + " skipped. " + failed[0] + ". " : "") +
        (demo ? "Example · Add your own photos to replace it. " : list.length + " added. ") +
        message,
      !!(manual || failed.length),
    );
  }
  function strip() {
    $("pages").replaceChildren(
      ...pages.map((p, i) => {
        const b = document.createElement("button"),
          im = document.createElement("img");
        im.src = p.thumb;
        im.alt = "";
        im.style.transform = "rotate(" + p.o.turn * 90 + "deg)";
        b.append(im, "Page " + (i + 1));
        b.title = p.file.name;
        b.setAttribute("aria-pressed", i === index);
        b.onclick = () => task(() => choose(i));
        return b;
      }),
    );
    const b = $("pages").children[index];
    if (b) {
      const r = b.getBoundingClientRect(),
        parent = $("pages").getBoundingClientRect();
      if (r.left < parent.left || r.right > parent.right) $("pages").scrollLeft += r.left - parent.left - 14;
    }
  }
  function sync() {
    const p = current();
    text("summary", p ? "Page " + (index + 1) + " of " + pages.length : "No pages");
    $("demo").disabled = !!pages.length && !pages[0].demo;
    for (const id of ["left", "right", "remove", "download", "clear", "undo", "redo"]) $(id).disabled = !p;
    root.querySelector("aside").inert = !p;
    $("input").hidden = $("output").hidden = !p;
    $("empty").hidden = !!p;
    if (!p) return;
    $("left").disabled = index === 0;
    $("right").disabled = index === pages.length - 1;
    $("undo").disabled = !p.past.length;
    $("redo").disabled = !p.future.length;
    $("apply").disabled = pages.length === 1;
    text("name", p.file.name);
    $("preset").value = p.o.preset;
    for (const k of [...keys, "trim"]) {
      $(k).value = p.o[k];
      text(k + "-out", p.o[k] + "%");
    }
    $("threshold").parentElement.hidden = p.o.mode !== "ink";
    paint();
    queue();
  }
  function snapshot(p) {
    return { q: p.q, o: p.o };
  }
  function remember(p) {
    p.past.push(snapshot(p));
    if (p.past.length > 60) p.past.shift();
    p.future = [];
  }
  function change(next) {
    const p = current();
    remember(p);
    Object.assign(p, next);
    sync();
  }
  function history(which, other) {
    const p = current();
    if (!p?.[which].length) return;
    p[other].push(snapshot(p));
    Object.assign(p, p[which].pop());
    sync();
    strip();
  }
  function paint() {
    const p = current();
    if (!p) return;
    const g = source.getContext("2d");
    g.putImageData(active, 0, 0);
    const displayWidth = source.getBoundingClientRect().width;
    if (!displayWidth) return;
    const z = p.sw / displayWidth;
    if (drag) {
      const [x, y] = p.q[corner],
        ctx = loupe.getContext("2d"),
        mag = E.clamp(6 / z, 2, 12);
      loupe.hidden = false;
      loupe.style.left = x > p.sw / 2 ? "10px" : "auto";
      loupe.style.right = x > p.sw / 2 ? "auto" : "10px";
      ctx.fillStyle = "#1d3144";
      ctx.fillRect(0, 0, 196, 196);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source, 98 - x * mag, 98 - y * mag, p.sw * mag, p.sh * mag);
      ctx.beginPath();
      ctx.moveTo(0, 98);
      ctx.lineTo(196, 98);
      ctx.moveTo(98, 0);
      ctx.lineTo(98, 196);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#143053";
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#36ffbc";
      ctx.stroke();
    }
    g.beginPath();
    g.rect(0, 0, p.sw, p.sh);
    g.moveTo(...p.q[0]);
    for (const v of p.q.slice(1)) g.lineTo(...v);
    g.closePath();
    g.fillStyle = "#00162f88";
    g.fill("evenodd");
    g.beginPath();
    g.moveTo(...p.q[0]);
    for (const v of p.q.slice(1)) g.lineTo(...v);
    g.closePath();
    g.lineWidth = 2.2 * z;
    g.strokeStyle = "#14edbf";
    g.stroke();
    for (const [i, [x, y]] of p.q.entries()) {
      const r = Math.min(11 * z, Math.min(p.sw, p.sh) / 10);
      g.fillStyle = i === corner ? "#00ca97" : "white";
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 1.6 * z;
      g.strokeStyle = "#005e52";
      g.stroke();
      g.font = "bold " + r * 1.2 + "px Arial";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#092d2b";
      g.fillText(i + 1, x, y);
    }
  }
  function originalQuad(p) {
    return E.scale(p.q, p.w / p.sw, p.h / p.sh).map(([x, y]) => [Math.min(p.w, x), Math.min(p.h, y)]);
  }
  function queue() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const p = current();
      if (!p) return;
      try {
        const result = S.project(active, p.q, p.o, Math.min(1000, +$("limit").value));
        output.width = result.width;
        output.height = result.height;
        output.getContext("2d").putImageData(new ImageData(result.data, result.width, result.height), 0, 0);
        const { w, h } = E.layout(originalQuad(p), { ...E.defaults, turn: p.o.turn, trim: p.o.trim }),
          z = Math.min(1, +$("limit").value / Math.max(w, h));
        text("dims", Math.round(w * z) + " × " + Math.round(h * z) + " px");
        $("download").disabled = false;
      } catch (e) {
        output.width = 1;
        $("download").disabled = true;
        say(e.message, true);
      }
    }, 45);
  }
  async function example() {
    const c = makeCanvas(1150, 1440),
      g = c.getContext("2d");
    const rect = (x, y, w, h, color) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    };
    const ink = "#193649",
      teal = "#00796c",
      gray = "#496478";
    const label = (s, x, y, size, color = ink, weight = 500) => {
      g.fillStyle = color;
      g.font = weight + " " + size + "px Arial";
      g.fillText(s, x, y);
    };
    rect(0, 0, 1150, 1440, "#465660");
    g.translate(575, 720);
    g.rotate(-0.085);
    g.translate(-450, -600);
    rect(0, 0, 900, 1200, "#fff");
    rect(66, 70, 48, 48, teal);
    rect(78, 82, 24, 24, "white");
    rect(85, 89, 10, 10, teal);
    label("FIELD NOTES", 132, 107, 34, teal, 700);
    label("SESSION  04", 639, 105, 26, gray, 700);
    rect(66, 157, 768, 3, teal);
    label("Coastal landscapes", 63, 278, 76, ink, 700);
    label("Photography workshop    /    Day plan", 68, 338, 35, gray);
    const lines = [
      ["06:15", "Blue hour", "Tripod setup and manual focus"],
      ["07:00", "First light", "Meter for highlights on the water"],
      ["08:30", "Long exposures", "Compare shutter speeds and filters"],
      ["10:00", "Group review", "Select three frames for feedback"],
    ];
    lines.forEach(([time, title, note], i) => {
      const y = 475 + i * 140;
      label(time, 68, y, 36, teal, 700);
      label(title, 260, y, 37, ink, 700);
      label(note, 260, y + 48, 30, gray);
      rect(68, y + 83, 760, 2, "#95adb9");
    });
    label("Bring a charged battery and an empty memory card.", 66, 1100, 30, ink, 600);
    const shadow = g.createLinearGradient(30, 1120, 840, 200);
    shadow.addColorStop(0, "#24344477");
    shadow.addColorStop(0.5, "#24344420");
    shadow.addColorStop(0.82, "#24344452");
    shadow.addColorStop(1, "#24344408");
    rect(0, 0, 900, 1200, shadow);
    return new File([await encode(c, "image/png")], "Workshop notes.png", { type: "image/png" });
  }
  function pointer(e) {
    const r = source.getBoundingClientRect(),
      p = current();
    return [
      E.clamp(((e.clientX - r.left) * p.sw) / r.width, 0, p.sw),
      E.clamp(((e.clientY - r.top) * p.sh) / r.height, 0, p.sh),
    ];
  }
  source.onpointerdown = (e) => {
    if (drag || e.button !== 0 || busy) return;
    const p = current(),
      pt = pointer(e);
    corner = p.q.reduce((a, v, i) => (E.dist(v, pt) < E.dist(p.q[a], pt) ? i : a), 0);
    drag = { id: e.pointerId, q: p.q, pt };
    source.setPointerCapture(e.pointerId);
    source.focus({ preventScroll: true });
    paint();
  };
  function updateCorner(x, y) {
    const p = current(),
      q = p.q.slice();
    q[corner] = [E.clamp(x, 0, p.sw), E.clamp(y, 0, p.sh)];
    if (E.valid(q, p.sw, p.sh)) {
      p.q = q;
      paint();
      queue();
    }
  }
  source.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [x, y] = pointer(e),
      v = drag.q[corner];
    updateCorner(v[0] + x - drag.pt[0], v[1] + y - drag.pt[1]);
  };
  source.onpointercancel =
    source.onlostpointercapture =
    source.onpointerup =
      (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const p = current(),
          q = p.q;
        p.q = drag.q;
        drag = null;
        loupe.hidden = true;
        if (q !== p.q && e.type === "pointerup") change({ q });
        else sync();
      };
  source.onkeydown = (e) => {
    const p = current();
    if (!p || drag) return;
    if (/^[1-4]$/.test(e.key)) {
      corner = +e.key - 1;
      paint();
      return;
    }
    const d = e.shiftKey ? 10 : 1,
      v = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowDown: [0, d], ArrowUp: [0, -d] }[e.key];
    if (!v) return;
    e.preventDefault();
    const q = p.q.slice(),
      [x, y] = q[corner];
    q[corner] = [E.clamp(x + (v[0] * p.sw) / p.w, 0, p.sw), E.clamp(y + (v[1] * p.sh) / p.h, 0, p.sh)];
    if (E.valid(q, p.sw, p.sh)) change({ q });
  };
  new ResizeObserver(paint).observe(source);
  function view(key) {
    $("stage").dataset.view = key;
    for (const b of $("views").children) b.setAttribute("aria-pressed", b.dataset.view === key);
    paint();
  }
  for (const b of $("views").children) b.onclick = () => view(b.dataset.view);
  $("expand").onclick = () => text("expand", root.classList.toggle("lm-big") ? "Collapse" : "Expand");
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("lm-big")) $("expand").click();
  });
  $("undo").onclick = () => history("past", "future");
  $("redo").onclick = () => history("future", "past");
  $("full").onclick = () => change({ q: S.rect(current().sw, current().sh) });
  $("detect").onclick = () => {
    if (current().found) {
      change({ q: current().found });
      say("Check the detected corners.");
    } else say("No reliable page boundary. Adjust the four corners manually.", true);
  };
  for (const id of ["cw", "ccw"])
    $(id).onclick = () => {
      const o = current().o;
      change({ o: { ...o, turn: (o.turn + (id === "cw" ? 1 : 3)) % 4 } });
      strip();
    };
  function preset(name) {
    const [paper, contrast, light, threshold] = presets[name];
    change({
      o: {
        ...current().o,
        paper,
        contrast,
        light,
        threshold,
        preset: name,
        mode: name === "ink" ? "ink" : name === "gray" || name === "faint" ? "gray" : "color",
      },
    });
  }
  $("preset").onchange = () => preset($("preset").value);
  $("reset").onclick = () => preset("color");
  for (const k of [...keys, "trim"]) {
    let editing = null;
    $(k).oninput = () => {
      const p = current();
      if (editing !== p) {
        remember(p);
        editing = p;
      }
      p.o = { ...p.o, [k]: +$(k).value, preset: k === "trim" ? p.o.preset : "" };
      sync();
    };
    $(k).onchange = $(k).onblur = () => (editing = null);
  }
  $("apply").onclick = () => {
    const o = current().o;
    for (const p of pages)
      if (p !== current()) {
        remember(p);
        p.o = { ...o, turn: p.o.turn, trim: p.o.trim };
      }
    say("Cleanup applied to every page. Each page keeps its own crop and rotation.");
  };
  for (const id of ["left", "right"])
    $(id).onclick = () => {
      const next = index + (id === "left" ? -1 : 1);
      if (!pages[next]) return;
      [pages[next], pages[index]] = [pages[index], pages[next]];
      index = next;
      strip();
      sync();
    };
  $("remove").onclick = () =>
    task(async () => {
      if (pages.length === 1) return clear();
      const old = index;
      await choose(index ? index - 1 : 1);
      pages.splice(old, 1);
      if (old === 0) index = 0;
      strip();
      sync();
    });
  function clear() {
    pages = [];
    select(0, null);
    say("Add photos, paste a screenshot or drop files here.");
  }
  $("clear").onclick = clear;
  $("open").onclick = $("empty").onclick = () => $("files").click();
  $("camera").onclick = () => $("shot").click();
  for (const id of ["files", "shot"])
    $(id).onchange = (e) => {
      const files = [...e.target.files];
      e.target.value = "";
      task(() => add(files), true);
    };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    const files = [...e.dataTransfer.files];
    task(() => add(files), true);
  };
  document.addEventListener("paste", (e) => {
    if (e.target.closest?.("input,textarea,[contenteditable=true]")) return;
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (files.length) {
      e.preventDefault();
      task(() => add(files), true);
    }
  });
  $("limit").onchange = queue;
  function formats() {
    const format = $("format").value;
    text("download", "Download " + format.toUpperCase());
    $("paperType").parentElement.hidden = format !== "pdf";
    $("margin").parentElement.hidden = format !== "pdf" || $("paperType").value === "auto";
    $("quality").parentElement.hidden = format === "png";
  }
  $("format").onchange = $("paperType").onchange = formats;
  for (const id of ["margin", "quality"])
    $(id).oninput = () => text(id + "-out", $(id).value + (id === "margin" ? " mm" : "%"));
  function exportWorker() {
    const S = documentScan(photoGeometry());
    self.onmessage = async ({ data: { file, q, o, edge, type, quality } }) => {
      let pic;
      try {
        pic = await createImageBitmap(file);
        const c = new OffscreenCanvas(pic.width, pic.height);
        const g = c.getContext("2d", { willReadFrequently: true });
        g.fillStyle = "white";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(pic, 0, 0);
        pic.close();
        const src = g.getImageData(0, 0, c.width, c.height);
        c.width = c.height = 1;
        const out = S.project(src, q, o, edge, true);
        c.width = out.width;
        c.height = out.height;
        g.putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
        const blob = await c.convertToBlob({ type, quality });
        if (!blob.size || blob.type !== type) throw Error("Could not encode this page.");
        self.postMessage({ blob, w: out.width, h: out.height });
      } catch (e) {
        self.postMessage({ error: e.message || "Could not render page." });
      } finally {
        pic?.close();
      }
    };
  }
  function renderFile(args) {
    if (
      typeof Worker === "undefined" ||
      typeof OffscreenCanvas === "undefined" ||
      typeof createImageBitmap === "undefined"
    )
      return fallback(args);
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(
        new Blob(
          [photoGeometry.toString(), "\n", documentScan.toString(), "\n(", exportWorker.toString(), ")()"],
          { type: "text/javascript" },
        ),
      );
      let worker, timeout;
      const stop = () => {
        clearTimeout(timeout);
        worker?.terminate();
        URL.revokeObjectURL(url);
        abort = null;
      };
      abort = () => {
        stop();
        reject(Error("Canceled."));
      };
      const alternative = () => {
        stop();
        resolve(fallback(args));
      };
      try {
        worker = new Worker(url);
        worker.onerror = alternative;
        worker.onmessage = ({ data }) => {
          stop();
          if (data.error) reject(Error(data.error));
          else resolve(data);
        };
        timeout = setTimeout(() => {
          stop();
          reject(Error("Page timed out. Try a smaller image."));
        }, 90000);
        worker.postMessage(args);
      } catch {
        alternative();
      }
    });
  }
  async function fallback({ file, q, o, edge, type, quality }) {
    const pic = await PZPhotoInput.decode(file);
    try {
      const c = canvasCopy(pic, 12000),
        g = c.getContext("2d");
      const out = S.project(g.getImageData(0, 0, c.width, c.height), q, o, edge, true);
      c.width = out.width;
      c.height = out.height;
      g.putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
      return { blob: await encode(c, type, quality), w: c.width, h: c.height };
    } finally {
      pic.close();
    }
  }
  $("download").onclick = () =>
    task(async () => {
      const format = $("format").value,
        pdf = format === "pdf",
        list = pdf ? pages : [current()];
      if (pdf && !window.PDFLib)
        throw Error("PDF library could not load. Reload or export individual pages.");
      const doc = pdf ? await PDFLib.PDFDocument.create() : null;
      let bytes = 0,
        blob;
      for (const [i, p] of list.entries()) {
        check();
        say("Rendering page " + (i + 1) + " of " + list.length + "…");
        const result = await renderFile({
          file: p.file,
          q: originalQuad(p),
          o: p.o,
          edge: +$("limit").value,
          type: format === "png" ? "image/png" : "image/jpeg",
          quality: +$("quality").value / 100,
        });
        check();
        blob = result.blob;
        if (pdf) {
          bytes += blob.size;
          if (bytes > 100 * 1048576) throw Error("Over 100 MiB of scans. Reduce the output size or quality.");
          const image = await doc.embedJpg(await blob.arrayBuffer());
          const { pw, ph, box } = S.paperSize(result.w, result.h, $("paperType").value, +$("margin").value);
          doc.addPage([pw, ph]).drawImage(image, box);
        }
      }
      if (pdf) {
        say("Building PDF…");
        blob = new Blob([await doc.save()], { type: "application/pdf" });
      }
      check();
      const a = document.createElement("a"),
        url = URL.createObjectURL(blob);
      a.href = url;
      a.download = pdf ? "scans.pdf" : "scan-" + (index + 1) + (format === "png" ? ".png" : ".jpg");
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      say("Download prepared · " + (blob.size / 1e6).toFixed(2) + " MB");
    }, true);
  $("demo").onclick = () => task(async () => add([await example()], true));
  view("both");
  formats();
  sync();
  $("demo").click();
})();
