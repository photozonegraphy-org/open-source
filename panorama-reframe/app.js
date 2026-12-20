"use strict";
(() => {
  const E = panoramaEngine(),
    root = document.getElementById("lm"),
    $ = (id) => document.getElementById("pr-" + id);
  const all = (q) => [...root.querySelectorAll(q)],
    set = (k, v) => ($(k).textContent = v),
    press = (b, v) => b.setAttribute("aria-pressed", String(v));
  const tell = (v) => (document.getElementById("lm-status").textContent = v),
    cv = $("screen"),
    map = $("map");
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const pause = () => new Promise((r) => setTimeout(r, 0));
  const profiles = {
    neutral: [0, 100, 100, 0],
    sunset: [0.15, 110, 125, 48],
    cool: [-0.1, 116, 91, -40],
    mono: [0, 115, 0, 0],
  };
  const presets = {
    perspective: [0, 95, 1920, 1080],
    planet: [-90, 278, 2048, 2048],
    hole: [90, 278, 2048, 2048],
    fisheye: [0, 180, 2048, 2048],
    cylinder: [0, 270, 3000, 1000],
    cube: [0, 90, 1920, 1080],
  };
  const info = {
    perspective: "Straight lines stay straight. Narrow the angle for a closer portrait or a distant detail.",
    planet:
      "A stereographic view. Tilt down for a planet or up to wrap the sky. A wider view shrinks the center.",
    fisheye: "An equidistant fisheye bends lines near the edges. Angles beyond the sphere appear black.",
    cylinder: "Wrap the scene around a cylinder. At 360° the edges meet.",
    cube: "Six square faces with a 90° field of view. Choose an individual face or the full atlas in Export.",
  };
  let s = E.defaults(),
    src = null,
    strip = null,
    view = "result",
    split = 0.5,
    grid = false,
    busy = false,
    cancel = false,
    drag = null,
    geom = null;
  let history = [],
    future = [],
    last = "",
    when = 0,
    views = [],
    raf = 0,
    timer = 0,
    fast = false;
  function stamp(k = "") {
    if (!k || k !== last || Date.now() - when > 450) {
      history.push({ ...s });
      if (history.length > 60) history.shift();
    }
    when = Date.now();
    last = k;
    future = [];
  }
  function restore(a, b) {
    if (!a.length) return;
    b.push(s);
    s = a.pop();
    last = "";
    view = "result";
    sync();
  }
  function state() {
    for (const el of all("button,input,select")) el.disabled = busy || !src;
    for (const k of ["open", "demo", "file"]) $(k).disabled = busy;
    $("undo").disabled = busy || !history.length;
    $("redo").disabled = busy || !future.length;
    $("cancel").hidden = $("progress").hidden = !busy;
    $("cancel").disabled = !busy;
    root.setAttribute("aria-busy", String(busy));
  }
  function check() {
    if (cancel) throw Error("Cancelled.");
  }
  async function job(fn) {
    if (busy) return;
    cancel = false;
    busy = true;
    drag = null;
    state();
    $("progress").removeAttribute("value");
    try {
      await fn();
    } catch (e) {
      tell(e.message || "Cannot complete this operation. Try a smaller panorama.");
    } finally {
      busy = false;
      state();
    }
  }
  function tab(id) {
    for (const b of all("[data-pane]")) {
      const on = b.dataset.pane === id;
      press(b, on);
      $(b.dataset.pane).hidden = !on;
    }
  }
  function clear() {
    clearTimeout(timer);
    src = strip = geom = null;
    views = [];
    history = [];
    future = [];
    last = "";
    drag = null;
    cv.width = map.width = 1;
    $("list").replaceChildren();
    for (const k of ["label", "angle", "summary"]) set(k, "");
    document.getElementById("lm-name").textContent = "Choose a panorama";
    document.getElementById("lm-detail").textContent = "Full sphere · 2:1";
    state();
    tell("Cleared the panorama and all saved views.");
  }
  function open(file) {
    job(async () => {
      tell(file ? "Opening panorama…" : "Drawing example…");
      await pause();
      check();
      let img;
      try {
        if (file) {
          if (
            !/^image\/(png|jpeg|avif|webp)$/i.test(file.type) &&
            !/[.](png|jpe?g|jfif|webp|avif)$/i.test(file.name)
          )
            throw Error("Choose a JPEG, PNG, WebP or AVIF panorama.");
          try {
            img = await (window.PZPhotoInput?.decode ?? window.createImageBitmap)(file);
          } catch {
            throw Error("This image could not be decoded. Try a JPEG or PNG panorama.");
          }
        } else img = panoramaDemo();
        check();
        const w = img.width,
          h = img.height;
        if (w < 64 || h < 32 || w > 16384 || w * h > 64000000)
          throw Error("Choose a panorama from 64 px to 16,384 px wide, up to 64 MP.");
        if (Math.abs(w - 2 * h) > 2)
          throw Error("Use a stitched 2:1 panorama. This file is " + w + " × " + h + " px.");
        const c = make(w, h),
          g = c.getContext("2d", { willReadFrequently: true, alpha: false });
        g.drawImage(img, 0, 0);
        const data = g.getImageData(0, 0, w, h),
          small = make(1536, 768);
        small.getContext("2d").drawImage(c, 0, 0, 1536, 768);
        c.width = 1;
        check();
        clear();
        src = data;
        strip = small;
        document.getElementById("lm-name").textContent = file ? file.name : "Example · Alpine dusk";
        document.getElementById("lm-detail").textContent = w + " × " + h + " px · 360° × 180°";
        view = "result";
        split = 0.5;
        s = E.defaults();
        tab("camera");
        $("face").value = "all";
        if (!file) lens("planet");
        else sync();
        tell(
          file
            ? "Drag to explore the sphere. Try Perspective for straight lines."
            : "Example · Explore a mountain panorama. Choose Perspective for a natural view.",
        );
      } finally {
        img?.close?.();
      }
    });
  }
  function lens(k) {
    const [pitch, fov, width, height] = presets[k];
    Object.assign(s, { mode: k === "hole" ? "planet" : k, pitch, fov, width, height, roll: 0 });
    $("face").value = "all";
    view = "result";
    sync();
  }
  function dims() {
    if (s.mode !== "cube") return [s.width, s.height];
    return $("face").value === "all" ? [3 * s.edge, 2 * s.edge] : [s.edge, s.edge];
  }
  function angle(id, v) {
    return v.toFixed(1).replace(/\.0$/, "") + "°";
  }
  function sync(low = false) {
    const cube = s.mode === "cube";
    $("zip").hidden = !cube;
    $("normal").hidden = cube;
    $("cube").hidden = !cube;
    $("ratio").parentElement.hidden = $("fov").parentElement.hidden = cube;
    $("vignette").parentElement.hidden = cube;
    $("quality").parentElement.hidden = $("format").value === "png";
    const [a, b] = E.limits[s.mode];
    $("fov").min = a;
    $("fov").max = b;
    for (const k of Object.keys(s)) {
      if (!$(k)) continue;
      $(k).value = s[k];
      if ($(k + "Out"))
        set(
          k + "Out",
          ["pitch", "yaw", "roll", "fov"].includes(k)
            ? angle(k, s[k])
            : s[k] + (k === "exposure" ? " EV" : k === "edge" ? " px" : k === "warmth" ? "" : "%"),
        );
    }
    set("qualityOut", $("quality").value + "%");
    for (const b of all("[data-lens]"))
      press(b, b.dataset.lens === (s.mode === "planet" && s.pitch > 0 ? "hole" : s.mode));
    for (const b of all("[data-view]")) press(b, b.dataset.view === view);
    for (const b of all("[data-grade]"))
      press(
        b,
        profiles[b.dataset.grade].every((v, i) => v === [s.exposure, s.contrast, s.sat, s.warmth][i]),
      );
    press($("grid"), grid);
    set("desc", info[s.mode]);
    const size = s.width + "x" + s.height;
    $("size").value = [...$("size").options].some((v) => v.value === size) ? size : "custom";
    $("ratio").value =
      [...$("ratio").options].find((v) => {
        const [a, b] = v.value.split("x");
        return Math.abs((s.width * b) / a - s.height) < 1;
      })?.value || "custom";
    const [w, h] = dims();
    set("summary", w + " × " + h + " px · " + ((w * h) / 1e6).toFixed(2) + " MP");
    set("angle", angle("", s.yaw) + " pan · " + angle("", s.pitch) + " tilt");
    set("label", view === "source" ? "Original · 2:1" : view === "split" ? "Original   /   Reframe" : "");
    set(
      "tip",
      view === "source"
        ? "Click on the panorama to frame that direction."
        : view === "split"
          ? "Drag the divider to compare the original with this view."
          : cube
            ? "Drag to rotate the cube. Choose a single face in Export."
            : "Drag to look around. Click the strip to aim. Scroll over the image to zoom.",
    );
    state();
    queue(low);
  }
  function queue(low = false) {
    fast = low;
    clearTimeout(timer);
    if (low) timer = setTimeout(() => queue(), 150);
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (src) paint();
      });
  }
  function paint() {
    const [w, h] = dims(),
      cube = s.mode === "cube",
      face = cube ? E.faces.findIndex((v) => v.toLowerCase() === $("face").value) : -1;
    const ratio = view === "source" ? 2 : w / h;
    let cw = Math.max(1, Math.round(cv.clientWidth)),
      ch = Math.max(1, Math.round(cv.clientHeight));
    const d = Math.min(cw / ratio, ch),
      sc = Math.min(1, (fast ? 440 : 1152) / Math.max(d * ratio, d));
    let W = Math.max(1, Math.round(d * ratio * sc)),
      H = Math.max(1, Math.round(d * sc));
    if (cube && face === -1 && view !== "source") {
      W = Math.max(3, 3 * Math.floor(W / 3));
      H = (2 * W) / 3;
    }
    const a = Math.round(d * ratio),
      b = Math.round(d),
      x = Math.round((cw - a) / 2),
      y = Math.round((ch - b) / 2);
    geom = { x, y, a, b };
    cv.width = cw;
    cv.height = ch;
    const g = cv.getContext("2d");
    if (view !== "source") {
      const out = make(W, H),
        o = out.getContext("2d"),
        pixels = o.createImageData(W, H);
      E.renderer(src, s, W, H, face)(pixels.data, 0, H);
      o.putImageData(pixels, 0, 0);
      g.drawImage(out, x, y, a, b);
    }
    if (view !== "result") {
      g.save();
      if (view === "split") {
        g.beginPath();
        g.rect(x, y, a * split, b);
        g.clip();
      }
      g.fillStyle = "#0b121d";
      g.fillRect(x, y, a, b);
      const t = Math.min(a / 2, b);
      g.drawImage(strip, x + a / 2 - t, y + (b - t) / 2, 2 * t, t);
      g.restore();
      if (view === "split") {
        g.fillStyle = "#fff";
        g.fillRect(x + split * a - 1, y, 2, b);
        g.beginPath();
        g.arc(x + split * a, y + b / 2, 13, 0, 2 * Math.PI);
        g.fill();
        g.fillStyle = "#101e2e";
        g.font = "bold 16px sans-serif";
        g.textAlign = "center";
        g.fillText("↔", x + split * a, y + b / 2 + 5);
      }
    }
    if (grid && view !== "source") {
      g.fillStyle = "#ffffff90";
      for (const i of [1, 2]) {
        g.fillRect(x + (a * i) / 3, y, 1, b);
        g.fillRect(x, y + (b * i) / 3, a, 1);
      }
    }
    navigatorMap(w, h, face);
  }
  function navigatorMap(w, h, face) {
    const W = (map.width = Math.max(1, map.clientWidth)),
      H = (map.height = Math.max(1, map.clientHeight)),
      g = map.getContext("2d");
    g.drawImage(strip, 0, 0, W, H);
    g.fillStyle = "#07162a45";
    g.fillRect(0, 0, W, H);
    const uv = [],
      fn = E.camera(s, w, h, face);
    if (s.mode !== "cube" || face !== -1) {
      g.beginPath();
      let old = null;
      for (let i = 0; i <= 256; i++) {
        const t = i / 64;
        if (!fn(w * E.clamp(Math.min(t, 3 - t), 0, 1), h * E.clamp(Math.min(t - 1, 4 - t), 0, 1), uv)) {
          old = null;
          continue;
        }
        const x = uv[0] * W,
          y = uv[1] * H;
        if (old === null || Math.abs(x - old) > W / 2) g.moveTo(x, y);
        else g.lineTo(x, y);
        old = x;
      }
      g.lineWidth = 2;
      g.strokeStyle = "#fff";
      g.stroke();
    }
    fn(w / 2, h / 2, uv);
    if (s.mode === "cube" && face === -1) {
      uv[0] = s.yaw / 360 + 0.5;
      uv[1] = 0.5 - s.pitch / 180;
    }
    g.beginPath();
    g.arc(uv[0] * W, E.clamp(uv[1] * H, 6, H - 6), 5, 0, Math.PI * 2);
    g.fillStyle = "#0b7";
    g.fill();
    g.strokeStyle = "#fff";
    g.lineWidth = 2;
    g.stroke();
  }
  function bookmark() {
    if (views.length >= 12) {
      tell("Remove a saved view to add another.");
      return;
    }
    const cfg = { ...s },
      face = $("face").value,
      [w, h] = dims();
    const c = make(120, Math.max(1, Math.min(300, Math.round((120 * h) / w))));
    const g = c.getContext("2d"),
      pixels = g.createImageData(c.width, c.height);
    E.renderer(
      src,
      cfg,
      c.width,
      c.height,
      cfg.mode === "cube" ? E.faces.findIndex((v) => v.toLowerCase() === face) : -1,
    )(pixels.data, 0, c.height);
    g.putImageData(pixels, 0, 0);
    const row = document.createElement("div"),
      show = document.createElement("button"),
      remove = document.createElement("button");
    row.className = "lm-row";
    show.append(
      c,
      (s.mode === "cube"
        ? "Cube · " + face
        : s.mode === "planet"
          ? s.pitch > 0
            ? "Rabbit hole"
            : "Tiny planet"
          : s.mode) +
        " · " +
        angle("", s.yaw),
    );
    show.onclick = () => {
      stamp();
      s = { ...cfg };
      $("face").value = face;
      view = "result";
      sync();
    };
    remove.textContent = "Remove";
    remove.onclick = () => {
      views = views.filter((v) => v !== row);
      row.remove();
    };
    row.append(show, remove);
    $("list").append(row);
    views.push(row);
    tab("views");
    tell("View saved in this session.");
  }
  function download(name, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function detectBands() {
    const { width: w, height: h, data } = src;
    function band(start, step) {
      let n = 0;
      for (; n < Math.floor(h * 0.4); n++) {
        const row = start + n * step;
        let lit = 0;
        for (let x = 0; x < w; x++) {
          const k = 4 * (w * row + x);
          if (Math.max(data[k], data[k + 1], data[k + 2]) > 9 && ++lit > w * 0.015) break;
        }
        if (lit > w * 0.015) break;
      }
      return n < 2 || n === Math.floor(h * 0.4) ? 0 : Math.min(40, Math.ceil((1000 * (n + 1)) / h) / 10);
    }
    const sky = band(0, 1),
      ground = band(h - 1, -1);
    if (!sky && !ground) {
      tell("No clear black bands detected. Use the fill sliders for manual adjustments.");
      return;
    }
    stamp();
    s.sky = sky;
    s.ground = ground;
    view = "result";
    sync();
    tell("Estimated missing sky " + sky + "% and ground " + ground + "%. Review the fill or undo.");
  }
  async function bundle(c, edge, mime, ext) {
    if (!window.JSZip) throw Error("ZIP unavailable. Download the atlas or an individual face.");
    const zip = new window.JSZip(),
      tile = make(edge, edge),
      g = tile.getContext("2d");
    for (let i = 0; i < 6; i++) {
      check();
      tell("Encoding " + E.faces[i].toLowerCase() + " face…");
      g.drawImage(c, (i % 3) * edge, Math.floor(i / 3) * edge, edge, edge, 0, 0, edge, edge);
      const blob = await new Promise((r) => tile.toBlob(r, mime, +$("quality").value / 100));
      if (!blob || blob.type !== mime) throw Error("Could not encode the face. Try PNG.");
      zip.file(E.faces[i].toLowerCase() + "." + ext, blob);
    }
    tile.width = 1;
    check();
    return zip.generateAsync({ type: "blob", compression: "STORE" });
  }
  function save(cloud, zip = false) {
    job(async () => {
      const [w, h] = zip ? [s.edge * 3, s.edge * 2] : dims(),
        cfg = E.validate(s),
        face =
          !zip && cfg.mode === "cube" ? E.faces.findIndex((v) => v.toLowerCase() === $("face").value) : -1;
      const fmt = $("format").value,
        mime = "image/" + fmt,
        name = zip
          ? "cube-faces.zip"
          : "reframe-" +
            cfg.mode +
            (face < 0 ? "" : "-" + E.faces[face].toLowerCase()) +
            "." +
            (fmt === "jpeg" ? "jpg" : fmt);
      const c = make(w, h),
        g = c.getContext("2d"),
        pixels = g.createImageData(w, h),
        fine = $("fine").checked;
      const rows = E.renderer(src, cfg, w, h, face),
        step = Math.max(1, Math.floor((fine ? 50000 : 160000) / w));
      $("progress").max = h;
      for (let y = 0; y < h; y += step) {
        check();
        const end = Math.min(h, y + step);
        rows(pixels.data, y, end, fine);
        $("progress").value = end;
        tell("Rendering " + Math.round((end * 100) / h) + "%");
        await pause();
      }
      check();
      g.putImageData(pixels, 0, 0);
      tell("Encoding…");
      const blob = zip
        ? await bundle(c, s.edge, mime, fmt === "jpeg" ? "jpg" : fmt)
        : await new Promise((r) => c.toBlob(r, mime, +$("quality").value / 100));
      c.width = 1;
      check();
      if (!blob || (!zip && blob.type !== mime))
        throw Error("Cannot encode this size or format. Try a smaller PNG.");
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download a local copy.");
        $("cancel").disabled = true;
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/360 Reframe Studio" });
      } else download(name, blob);
      tell(name + " · " + (blob.size / 1e6).toFixed(2) + " MB");
    });
  }
  function dimensions(width, height) {
    try {
      const cfg = E.validate({ ...s, width, height });
      stamp();
      s = cfg;
      view = "result";
    } catch (e) {
      tell(e.message);
    }
    sync();
  }
  function rotate(x, y) {
    s.yaw = +E.wrap(x).toFixed(1);
    s.pitch = +E.clamp(y, -90, 90).toFixed(1);
  }
  function zoom(delta) {
    if (s.mode === "cube") return;
    stamp("zoom");
    s.fov = E.clamp(s.fov + delta, ...E.limits[s.mode]);
    sync(true);
  }
  for (const el of [cv, map]) {
    const pos = (e) => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    function move(e) {
      if (!drag || busy || drag.el !== el) return;
      const [x, y] = pos(e);
      const { a, b } = geom;
      if (drag.kind === "aim") {
        const X = el === map ? x / map.clientWidth : (x - geom.x) / a,
          Y = el === map ? y / map.clientHeight : (y - geom.y) / b;
        rotate((E.clamp(X, 0, 1) - 0.5) * 360, (0.5 - Y) * 180);
      } else if (drag.kind === "split") split = E.clamp((x - geom.x) / a, 0, 1);
      else {
        const speed = Math.min(s.fov, 180) / Math.max(80, a);
        rotate(drag.yaw - (x - drag.x) * speed, drag.pitch + (y - drag.y) * speed);
      }
      sync(true);
    }
    el.onpointerdown = (e) => {
      if (!src || !geom || busy || e.button || !e.isPrimary) return;
      const [x, y] = pos(e);
      const kind = el === map || view === "source" ? "aim" : view === "split" ? "split" : "rotate";
      if (kind !== "split") stamp();
      el.setPointerCapture(e.pointerId);
      drag = { el, kind, x, y, yaw: s.yaw, pitch: s.pitch };
      move(e);
    };
    el.onpointermove = move;
    el.onlostpointercapture = () => {
      if (!drag) return;
      if (drag.kind === "aim") view = "result";
      drag = null;
      sync();
    };
  }
  cv.addEventListener(
    "wheel",
    (e) => {
      if (!src || busy || view === "source" || s.mode === "cube" || e.ctrlKey) return;
      e.preventDefault();
      zoom(Math.sign(e.deltaY) * 4);
    },
    { passive: false },
  );
  cv.onkeydown = (e) => {
    if (!src || busy) return;
    if (["+", "=", "-"].includes(e.key)) {
      e.preventDefault();
      zoom(e.key === "-" ? 3 : -3);
      return;
    }
    const dir = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!dir) return;
    e.preventDefault();
    stamp("keys");
    const step = e.shiftKey ? 10 : 1;
    rotate(s.yaw + dir[0] * step, s.pitch + dir[1] * step);
    view = "result";
    sync(true);
  };
  for (const b of all("[data-pane]")) b.onclick = () => tab(b.dataset.pane);
  for (const b of all("[data-view]"))
    b.onclick = () => {
      view = b.dataset.view;
      sync();
    };
  for (const b of all("[data-lens]"))
    b.onclick = () => {
      stamp();
      lens(b.dataset.lens);
    };
  for (const b of all("[data-grade]"))
    b.onclick = () => {
      stamp();
      [s.exposure, s.contrast, s.sat, s.warmth] = profiles[b.dataset.grade];
      view = "result";
      sync();
    };
  for (const el of all('input[type="range"]')) {
    const k = el.id.slice(3);
    el.oninput = () => {
      if (k === "quality") {
        set("qualityOut", el.value + "%");
        return;
      }
      stamp(k);
      s[k] = +el.value;
      if (view === "source") view = "result";
      sync(true);
    };
  }
  $("face").onchange = () => {
    view = "result";
    sync();
  };
  $("format").onchange = () => sync();
  for (const k of ["width", "height"])
    $(k).onchange = () => dimensions(+$("width").value, +$("height").value);
  for (const k of ["size", "ratio"])
    $(k).onchange = () => {
      const v = $(k).value;
      if (v === "custom") {
        tab("save");
        $("width").focus();
        return;
      }
      const [w, h] = v.split("x").map(Number);
      if (k === "size") dimensions(w, h);
      else {
        const n = Math.max(s.width, s.height),
          scale = Math.min(n / Math.max(w, h), Math.sqrt(16e6 / (w * h)));
        dimensions(Math.max(32, Math.floor(w * scale)), Math.max(32, Math.floor(h * scale)));
      }
    };
  const actions = {
    open: () => $("file").click(),
    demo: () => open(),
    clear,
    undo: () => restore(history, future),
    redo: () => restore(future, history),
    reset: () => {
      stamp();
      s = E.defaults();
      view = "result";
      sync();
    },
    mark: bookmark,
    add: bookmark,
    level: () => {
      stamp();
      s.roll = 0;
      if (s.mode !== "planet") s.pitch = 0;
      sync();
    },
    grid: () => {
      grid = !grid;
      sync();
    },
    full: () => set("full", root.classList.toggle("lm-big") ? "Exit" : "Expand"),
    export: () => {
      tab("save");
      $("download").scrollIntoView({ block: "nearest" });
    },
    detect: detectBands,
    noFill: () => {
      stamp();
      s.sky = s.ground = 0;
      sync();
    },
    zip: () => save(false, true),
    download: () => save(false),
    cloud: () => save(true),
    cancel: () => {
      cancel = true;
    },
    preset: () =>
      download(
        "reframe.json",
        new Blob([JSON.stringify({ type: "pz.reframe.1", settings: s, face: $("face").value }, null, 2)], {
          type: "application/json",
        }),
      ),
    restore: () => $("json").click(),
  };
  for (const [id, f] of Object.entries(actions)) if ($(id)) $(id).onclick = f;
  for (const [k, v] of [
    ["left", -90],
    ["right", 90],
    ["turn", 180],
  ])
    $(k).onclick = () => {
      stamp();
      rotate(s.yaw + v, s.pitch);
      sync();
    };
  function upload(files) {
    if (files.length === 1) open(files[0]);
    else if (files.length) tell("Choose one panorama at a time.");
  }
  $("file").onchange = () => {
    upload([...$("file").files]);
    $("file").value = "";
  };
  $("json").onchange = () => {
    const file = $("json").files[0];
    $("json").value = "";
    if (!file) return;
    job(async () => {
      if (file.size > 20000) throw Error("Choose saved settings.");
      const obj = JSON.parse(await file.text());
      if (obj?.type !== "pz.reframe.1" || ![...$("face").options].some((o) => o.value === obj.face))
        throw Error("Choose saved settings.");
      const next = E.validate(obj.settings);
      check();
      stamp();
      s = next;
      $("face").value = obj.face;
      view = "result";
      sync();
      tell("Settings restored.");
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
    if (!busy) upload([...e.dataTransfer.files]);
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("lm-big")) {
      actions.full();
      return;
    }
    if (!src || busy || drag || !root.contains(e.target) || e.target.matches("input,select")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? actions.redo() : actions.undo();
    }
  });
  new ResizeObserver(() => queue()).observe($("stage"));
  $("quality").value = 94;
  open();
})();
