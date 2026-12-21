"use strict";
(() => {
  const B = PhotoCollage,
    $ = (id) => document.getElementById("pc-" + id),
    root = new URL("../", document.currentScript.src);
  const canvas = $("board"),
    make = (w, h) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    };
  const defaults = () => ({
    style: "auto",
    w: 2400,
    h: 1800,
    lead: 55,
    cols: 2,
    margin: 40,
    gap: 24,
    radius: 0,
    bg: "#ffffff",
    alpha: false,
    label: "manual",
  });
  const initial = () => ({ zoom: 1, x: 0.5, y: 0.5, fit: false, turn: 0, flip: false });
  let opt = defaults(),
    photos = [],
    index = 0,
    example = false,
    swap = false,
    from = -1,
    drag = null,
    cells = [],
    past = [],
    future = [],
    last = "",
    time = 0,
    job = null,
    sequence = 0,
    invalid = false,
    frame;
  const selected = () => photos[index];
  function say(message, bad = false) {
    $("status").textContent = message;
    $("status").classList.toggle("pc-bad", bad);
  }
  function snapshot() {
    return { opt: { ...opt }, photos: photos.map((p) => ({ ...p })), index };
  }
  function record(key) {
    if (!key || key !== last || Date.now() - time > 550) {
      past.push(snapshot());
      if (past.length > 50) past.shift();
    }
    time = Date.now();
    last = key;
    future = [];
  }
  function undo(a, b) {
    if (!a.length || job) return;
    b.push(snapshot());
    ({ opt, photos, index } = a.pop());
    last = "";
    from = -1;
    drag = null;
    sync(true);
    say("Layout restored.");
  }
  function edit(fn, key = "", rebuild = false) {
    if (job) return;
    record(key);
    fn();
    from = -1;
    sync(rebuild);
  }
  function emptyHistory() {
    past = [];
    future = [];
    last = "";
    from = -1;
    drag = null;
  }
  function framePath(g, b) {
    const r = Math.min(opt.radius, b.w / 2, b.h / 2);
    g.beginPath();
    if (g.roundRect) g.roundRect(b.x, b.y, b.w, b.h, r);
    else g.rect(b.x, b.y, b.w, b.h);
  }
  function paper(c, scale) {
    const g = c.getContext("2d");
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, opt.w, opt.h);
    if (!opt.alpha || $("format").value === "jpeg") {
      g.fillStyle = opt.bg;
      g.fillRect(0, 0, opt.w, opt.h);
    }
    return g;
  }
  function paint(g, i, img, full) {
    const p = photos[i],
      b = cells[i],
      r = B.plan(p, b);
    g.save();
    framePath(g, b);
    g.clip();
    g.save();
    g.imageSmoothingQuality = full ? "high" : "medium";
    g.translate(r.x + r.w / 2, r.y + r.h / 2);
    if (p.flip) g.scale(-1, 1);
    g.rotate((Math.PI * p.turn) / 2);
    const w = p.turn % 2 ? r.h : r.w,
      h = p.turn % 2 ? r.w : r.h;
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.restore();
    const text =
      opt.label === "manual"
        ? p.caption
        : opt.label === "file"
          ? p.file.name
          : opt.label === "number"
            ? String(i + 1).padStart(2, "0")
            : "";
    if (text) {
      const size = Math.min(Math.min(opt.w, opt.h) * 0.026, b.h * 0.17, b.w * 0.14);
      g.font = "700 " + size + "px ManropeLM, sans-serif";
      const height = size * 1.8;
      g.fillStyle = "#081b2ac7";
      g.fillRect(b.x, b.y + b.h - height, b.w, height);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#fff";
      const chars = Array.from(text).slice(0, 140);
      while (chars.length && g.measureText(chars.join("") + "…").width > b.w * 0.9) chars.pop();
      g.fillText(
        chars.join("") + (chars.length < Array.from(text).length ? "…" : ""),
        b.x + b.w / 2,
        b.y + b.h - height / 2,
        b.w * 0.9,
      );
    }
    g.restore();
  }
  function render(c, clean) {
    const scale = Math.min(1, (clean ? 2000 : 1560) / Math.max(opt.w, opt.h));
    const w = Math.round(opt.w * scale),
      h = Math.round(opt.h * scale);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = paper(c, scale);
    photos.forEach((p, i) => paint(g, i, p.mini, false));
    if (clean || photos.length < 2) return;
    const i = from >= 0 ? from : index,
      b = cells[i];
    framePath(g, b);
    const s = Math.max(1, Math.min(opt.w, opt.h) / 480);
    g.save();
    g.clip();
    g.lineWidth = s * 4;
    g.strokeStyle = "white";
    g.stroke();
    g.lineWidth = s * 2;
    g.strokeStyle = from >= 0 ? "#ffba44" : "#00775f";
    g.stroke();
    g.restore();
  }
  function draw() {
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      render(canvas, false);
    });
  }
  function thumbs() {
    $("thumbs").replaceChildren();
    photos.forEach((p, i) => {
      const b = document.createElement("button"),
        c = make(94, 74);
      const s = Math.max(94 / p.mini.width, 74 / p.mini.height);
      const w = p.mini.width * s,
        h = p.mini.height * s;
      c.getContext("2d").drawImage(p.mini, (94 - w) / 2, (74 - h) / 2, w, h);
      b.title = p.file.name;
      b.setAttribute("aria-label", "Photo " + (i + 1) + " " + b.title);
      b.append(c);
      b.onclick = () => pick(i);
      $("thumbs").append(b);
    });
  }
  function press(el, on) {
    el.setAttribute("aria-pressed", String(on));
  }
  function active() {
    const p = selected();
    Array.from($("thumbs").children).forEach((b, i) => press(b, i === index));
    $("photo").textContent = p ? index + 1 + ". " + p.file.name : "";
    $("photo").title = $("photo").textContent;
    $("up").disabled = index === 0;
    $("down").disabled = index >= photos.length - 1;
    $("selected").hidden = $("actions").hidden = $("thumbs").hidden = !p;
    if (!p) return;
    const strip = $("thumbs"),
      button = strip.children[index];
    if (button) {
      const r = button.getBoundingClientRect(),
        s = strip.getBoundingClientRect();
      if (r.right > s.right) strip.scrollLeft += r.right - s.right + 10;
      if (r.left < s.left) strip.scrollLeft += r.left - s.left - 10;
    }
    $("current").textContent = "Photo " + (index + 1);
    $("zoom").disabled = p.fit;
    $("zoom").value = p.zoom * 100;
    $("zoomVal").textContent = Math.round(p.zoom * 100) + "%";
    $("every").textContent = p.fit ? "Fit all" : "Fill all";
    if ($("caption").value !== p.caption) $("caption").value = p.caption;
    press($("fit"), p.fit);
    press($("fill"), !p.fit);
    press($("flip"), p.flip);
  }
  function range(id, v, max) {
    const el = $(id);
    if (max != null) el.max = max;
    el.value = v;
    $(id + "Val").textContent = v + (id === "lead" || id === "quality" ? "%" : " px");
  }
  function buttons() {
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    const ready = photos.length > 0 && !invalid;
    for (const k of ["download", "cloud", "preview"]) $(k).disabled = !ready;
    $("clear").disabled = !photos.length && !past.length;
    $("shuffle").disabled = $("swap").disabled = photos.length < 2;
  }
  function sync(rebuild = false) {
    invalid = false;
    $("warning").textContent = "";
    const n = photos.length;
    if (n < 2) swap = false;

    $("board").hidden = !n;
    $("empty").hidden = !!n;
    $("count").textContent = (example && n ? "Example · " : "") + n + (n === 1 ? " photo" : " photos");
    press($("swap"), swap);
    press($("pan"), !swap);
    canvas.style.cursor = swap ? "pointer" : "grab";
    $("w").value = opt.w;
    $("h").value = opt.h;
    const match = opt.w + "x" + opt.h;
    $("preset").value = Array.from($("preset").options).some((a) => a.value === match) ? match : "custom";
    $("columns").hidden = opt.style !== "grid";
    $("cols").value = opt.cols;
    $("feature").hidden = !["left", "top"].includes(opt.style);
    for (const b of $("layout").children) press(b, b.dataset.layout === opt.style);
    const min = Math.min(opt.w, opt.h);
    opt.margin = Math.min(opt.margin, Math.floor(min * 0.16));
    opt.gap = Math.min(opt.gap, Math.floor(min * 0.08));
    opt.radius = Math.min(opt.radius, Math.floor(min * 0.2));
    range("margin", opt.margin, Math.floor(min * 0.16));
    range("radius", opt.radius, Math.floor(min * 0.2));
    const arrangement = B.layout(photos, opt);
    cells = arrangement.cells;
    range("gap", opt.gap, Math.floor(min * 0.08));
    if (n && arrangement.gap !== opt.gap) $("gapVal").textContent = arrangement.gap + " px max";
    range("lead", opt.lead);
    $("alpha").checked = opt.alpha;
    $("bg").value = opt.bg;
    $("label").value = opt.label;
    $("size").textContent = opt.w + " × " + opt.h + " px";
    const count = photos.filter((p, i) => B.plan(p, cells[i]).scale > 1.00001).length;
    $("report").textContent =
      (count ? count + " enlarged. Check detail before sharing. " : "") +
      (opt.alpha && $("format").value === "jpeg" ? "JPEG fills transparency with the paper color." : "");
    $("compress").hidden = $("format").value === "png";
    $("download").textContent = "Download " + $("format").value.toUpperCase();
    if (rebuild) thumbs();
    active();
    buttons();
    draw();
  }
  const styles = {
    auto: [
      "Auto",
      [
        [0, 0, 19, 13],
        [21, 0, 15, 13],
        [0, 15, 12, 9],
        [14, 15, 22, 9],
      ],
    ],
    grid: [
      "Grid",
      [
        [0, 0, 17, 11],
        [19, 0, 17, 11],
        [0, 13, 17, 11],
        [19, 13, 17, 11],
      ],
    ],
    left: [
      "Lead left",
      [
        [0, 0, 21, 24],
        [23, 0, 13, 11],
        [23, 13, 13, 11],
      ],
    ],
    top: [
      "Lead top",
      [
        [0, 0, 36, 13],
        [0, 15, 17, 9],
        [19, 15, 17, 9],
      ],
    ],
    strip: [
      "Side by side",
      [
        [0, 0, 11, 24],
        [13, 0, 10, 24],
        [25, 0, 11, 24],
      ],
    ],
    stack: [
      "Stack",
      [
        [0, 0, 36, 7],
        [0, 9, 36, 6],
        [0, 17, 36, 7],
      ],
    ],
  };
  for (const [key, [title, boxes]] of Object.entries(styles)) {
    const b = document.createElement("button");
    b.dataset.layout = key;
    b.innerHTML =
      '<svg viewBox="0 0 36 24" width="36" height="24" aria-hidden="true">' +
      boxes
        .map(
          ([x, y, w, h]) =>
            '<rect fill="currentColor" x="' +
            x +
            '" y="' +
            y +
            '" width="' +
            w +
            '" height="' +
            h +
            '" rx="1"/>',
        )
        .join("") +
      "</svg>" +
      title;
    b.onclick = () =>
      edit(() => {
        opt.style = key;
        opt.chosen = true;
      });
    $("layout").append(b);
  }
  for (let i = 1; i <= 20; i++) $("cols").add(new Option(i, i));
  $("cols").onchange = (e) => edit(() => (opt.cols = +e.target.value));
  for (const id of ["lead", "gap", "radius", "margin", "bg", "alpha", "label"])
    $(id).oninput = (e) =>
      edit(() => {
        opt[id] =
          id === "alpha" ? e.target.checked : ["bg", "label"].includes(id) ? e.target.value : +e.target.value;
        if (id === "alpha" && opt.alpha && $("format").value === "jpeg") $("format").value = "png";
      }, id);
  $("format").onchange = () => sync();
  $("quality").oninput = () => range("quality", +$("quality").value);
  range("quality", 94);
  function resize(w, h) {
    if (!B.valid(w, h)) {
      invalid = true;
      $("warning").textContent = "Use whole numbers from 320 to 8,000 and at most 24 megapixels.";
      buttons();
      return;
    }
    edit(() => {
      const ratio = Math.min(w, h) / Math.min(opt.w, opt.h);
      for (const k of ["margin", "gap", "radius"]) opt[k] = Math.round(opt[k] * ratio);
      opt.w = w;
      opt.h = h;
    }, "size");
  }
  $("preset").onchange = (e) => {
    if (e.target.value === "custom") {
      $("w").select();
      return;
    }
    resize(...e.target.value.split("x").map(Number));
  };
  $("w").onchange = $("h").onchange = () => resize(+$("w").value, +$("h").value);
  $("undo").onclick = () => undo(past, future);
  $("redo").onclick = () => undo(future, past);
  $("shuffle").onclick = () =>
    edit(
      () => {
        for (let i = photos.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * i);
          [photos[i], photos[j]] = [photos[j], photos[i]];
        }
        index = 0;
      },
      "",
      true,
    );
  function exchange(i, j) {
    if (i !== j)
      edit(
        () => {
          [photos[i], photos[j]] = [photos[j], photos[i]];
          index = j;
        },
        "",
        true,
      );
    from = -1;
    draw();
    say("Select two photos to swap or drag one onto another.");
  }
  function pick(i) {
    if (swap && from >= 0) return exchange(from, i);
    index = i;
    last = "";
    active();
    if (swap) {
      from = i;
      say("Select the second photo.");
    }
    draw();
  }
  $("swap").onclick = () => {
    swap = true;
    from = -1;
    sync();
    say("Select two photos or drag one onto another.");
  };
  $("pan").onclick = () => {
    swap = false;
    from = -1;
    sync();
    say("Drag within a frame to crop.");
  };
  for (const [id, d] of [
    ["up", -1],
    ["down", 1],
  ])
    $(id).onclick = () => {
      exchange(index, index + d);
      say("Photo moved.");
    };
  $("remove").onclick = () =>
    edit(
      () => {
        photos.splice(index, 1);
        index = Math.max(0, Math.min(index, photos.length - 1));
      },
      "",
      true,
    );
  $("clear").onclick = () => {
    sequence++;
    photos = [];
    index = 0;
    example = false;
    emptyHistory();
    sync(true);
    say("Drop photos, paste images or choose files.");
  };
  for (const id of ["fill", "fit", "reset", "rotate", "flip", "every", "caption", "zoom"]) {
    const action = () =>
      edit(
        () => {
          const p = selected();
          if (id === "reset") Object.assign(p, initial());
          if (id === "fit" || id === "fill") p.fit = id === "fit";
          if (id === "rotate") {
            p.turn = (p.turn + 1) % 4;
            p.x = p.y = 0.5;
          }
          if (id === "flip") p.flip = !p.flip;
          if (id === "every") photos.forEach((a) => (a.fit = p.fit));
          if (id === "zoom") p.zoom = +$("zoom").value / 100;
          if (id === "caption") {
            opt.label = "manual";
            p.caption = $("caption").value;
          }
        },
        ["zoom", "caption"].includes(id) ? id + index : "",
      );
    if (id === "zoom" || id === "caption") $(id).oninput = action;
    else $(id).onclick = action;
  }
  function pointer(e) {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) * opt.w) / r.width, ((e.clientY - r.top) * opt.h) / r.height];
  }
  canvas.onpointerdown = (e) => {
    if (drag || job || e.button !== 0) return;
    const [x, y] = pointer(e),
      i = B.hit(cells, x, y);
    if (i < 0) return;
    if (!swap) pick(i);
    canvas.setPointerCapture(e.pointerId);
    drag = { x, y, i, id: e.pointerId, p: photos[i], moved: false };
  };
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId || swap || drag.p.fit) return;
    const [x, y] = pointer(e),
      { i, p } = drag;
    const next = B.move(p, cells[i], x - drag.x, y - drag.y);
    if (next.x === photos[i].x && next.y === photos[i].y) return;
    if (!drag.moved) {
      record();
      drag.moved = true;
      buttons();
    }
    photos[i] = next;
    draw();
  };
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const i = drag.i;
    drag = null;
    if (swap) {
      const j = B.hit(cells, ...pointer(e));
      if (j === i) pick(i);
      else if (j >= 0) exchange(i, j);
    } else sync();
  };
  canvas.onpointercancel = canvas.onlostpointercapture = () => {
    drag = null;
  };
  canvas.onkeydown = (e) => {
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!delta || !photos.length) return;
    e.preventDefault();
    if (swap) return pick(B.clamp(index + delta[0] + delta[1], 0, photos.length - 1));
    const b = cells[index],
      d = e.shiftKey ? 10 : 1;
    if (!selected().fit)
      edit(() => (photos[index] = B.move(selected(), b, d * delta[0], d * delta[1])), "arrow");
  };
  $("preview").onclick = () => {
    render($("clean"), true);
    $("dialog").showModal();
  };
  $("close").onclick = () => $("dialog").close();
  $("dialog").onclose = () => {
    $("clean").width = 0;
  };
  document.getElementById("lm").addEventListener("keydown", (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      !e.target.matches("input,select") &&
      e.key.toLowerCase() === "z" &&
      !$("dialog").open
    ) {
      e.preventDefault();
      $(e.shiftKey ? "redo" : "undo").click();
    }
  });
  function check() {
    if (job?.cancelled) throw Error("Cancelled.");
  }
  $("cancel").onclick = () => {
    job.cancelled = true;
    $("task").textContent = "Cancelling…";
  };
  $("progress").oncancel = (e) => {
    e.preventDefault();
    $("cancel").click();
  };
  async function run(n, action) {
    if (job) return;
    job = { cancelled: false };
    drag = null;
    sequence++;
    $("meter").max = n;
    $("meter").value = 0;
    $("progress").showModal();
    try {
      await action();
    } catch (e) {
      say(e.message || "Try a smaller image or canvas.", true);
    } finally {
      $("progress").close();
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
      const s = Math.min(1, 1000 / Math.max(w, h));
      const mini = make(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
      mini.getContext("2d").drawImage(image, 0, 0, mini.width, mini.height);
      return { file, mini, w, h, caption: "", ...initial() };
    } finally {
      image.close();
    }
  }
  async function add(files, replace = false) {
    if (!files.length || job || $("dialog").open) return;
    sequence++;
    const list = example && !replace ? [] : photos.slice();
    if (!replace && list.length + files.length > 20) {
      say("Use up to 20 photos. Remove some or clear the canvas first.", true);
      return;
    }
    const bytes =
      list.reduce((s, p, i) => s + (replace && i === index ? 0 : p.file.size), 0) +
      files.reduce((s, f) => s + f.size, 0);
    if (bytes > 200 * 1048576) return say("The combined files exceed 200 MiB.", true);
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
        $("meter").value = fresh.length;
      }
      check();
      if (example && !replace && !opt.chosen) opt.style = "auto";

      if (replace) {
        fresh[0].caption = list[index].caption;
        list[index] = fresh[0];
        photos = list;
      } else {
        index = list.length;
        photos = list.concat(fresh);
      }
      emptyHistory();
      example = false;
      sync(true);
      say("Drag a photo to reframe or use Swap to change positions.");
    });
  }
  async function sample() {
    if (job) return;
    const ticket = ++sequence;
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
        if (ticket !== sequence) return;
        fresh.push(await read(file));
      }
      if (ticket !== sequence) return;
      opt = defaults();
      opt.style = "left";
      fresh[1].y = 0.16;
      index = 0;
      photos = fresh;
      example = true;
      emptyHistory();
      sync(true);
      say("Drop photos here or paste images to replace this example.");
    } catch {
      if (ticket === sequence) say("Example unavailable. Choose your own photos.", true);
    }
  }
  $("example").onclick = () => {
    if (example || !photos.length || confirm("Replace this collage and its history with the example?"))
      sample();
  };
  for (const [button, field] of [
    ["open", "file"],
    ["replace", "new"],
  ]) {
    $(button).onclick = () => $(field).click();
    $(field).onchange = (e) => {
      const list = Array.from(e.target.files);
      e.target.value = "";
      add(list, field === "new");
    };
  }
  document.addEventListener("paste", (e) => {
    if (e.clipboardData?.files?.length && !e.target.matches?.("input,textarea,[contenteditable]")) {
      e.preventDefault();
      add([...e.clipboardData.files]);
    }
  });
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      $("stage").classList.add("pc-drag");
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) $("stage").classList.remove("pc-drag");
  });
  document.addEventListener("drop", (e) => {
    $("stage").classList.remove("pc-drag");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      add([...e.dataTransfer.files]);
    }
  });
  async function save(cloud) {
    if (!photos.length || invalid) return;
    await run(photos.length + 1, async () => {
      const fmt = $("format").value,
        mime = "image/" + fmt;
      const name = B.stem($("name").value) + "." + (fmt === "jpeg" ? "jpg" : fmt);
      const c = make(opt.w, opt.h);
      let blob;
      try {
        const g = paper(c, 1);
        if (document.fonts) await document.fonts.ready;
        for (let i = 0; i < photos.length; i++) {
          check();
          $("task").textContent = "Rendering " + (i + 1) + " of " + photos.length;
          const img = await PZPhotoInput.decode(photos[i].file);
          try {
            paint(g, i, img, true);
          } finally {
            img.close();
          }
          $("meter").value = i + 1;
        }
        check();
        $("task").textContent = "Encoding " + fmt.toUpperCase();
        blob = await new Promise((resolve) => c.toBlob(resolve, mime, +$("quality").value / 100));
        if (!blob || !blob.size || blob.type !== mime)
          throw Error("Could not encode that image. Try JPEG or smaller dimensions.");
      } finally {
        c.width = 0;
      }
      check();
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a copy instead.");
        $("progress").close();
        await window.PZCCloudSave.save([{ blob, name }], { folder: "Tools/Photo Collages" });
      } else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      }
      say(name + " · " + (blob.size / 1048576).toFixed(2) + " MiB");
    });
  }
  $("download").onclick = () => save(false);
  $("cloud").onclick = () => save(true);
  sync(true);
  sample();
})();
