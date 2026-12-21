"use strict";
(() => {
  const S = Scopes,
    $ = (id) => document.getElementById("es-" + id),
    root = document.getElementById("lm"),
    base = new URL("../", document.currentScript.src);
  const text = (id, v) => ($(id).textContent = v);
  const say = (s, warn = false) => {
    text("status", s);
    $("status").classList.toggle("warn", warn);
  };
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  const photo = $("photo"),
    sample = make(1, 1).getContext("2d", { willReadFrequently: true });
  const next = () => new Promise((r) => setTimeout(r, 0));
  let src = null,
    proxy = null,
    stats = null,
    roi = null,
    view = "warnings",
    original = false,
    pin = null,
    drag = null,
    revision = 0,
    loading = 0,
    opening = false,
    renderId = 0,
    saving = false;
  const bounds = () => roi || { x: 0, y: 0, w: src.width, h: src.height };
  function settings() {
    return original
      ? {
          ...S.defaults,
          rule: $("rule").value,
          view: "adjusted",
          low: +$("low").value,
          high: +$("high").value,
        }
      : {
          view,
          ev: +$("ev").value,
          rule: $("rule").value,
          low: +$("low").value,
          high: +$("high").value,
          opacity: +$("opacity").value,
        };
  }
  function legend() {
    const o = settings(),
      el = $("legend");
    el.replaceChildren();
    function item(color, label) {
      const s = document.createElement("span"),
        i = document.createElement("i");
      i.style.background = color;
      s.append(i, label);
      el.append(s);
    }
    if (original) el.textContent = "Original photo and readings · 0 EV";
    else if (o.view === "false")
      S.colors.forEach((rgb, i) =>
        item("rgb(" + rgb.join(",") + ")", S.breaks[i] + "–" + ((S.breaks[i + 1] ?? 256) - 1)),
      );
    else if (o.view === "warnings" || o.view === "zebra") {
      item("#1478ff", "Shadows ≤ " + o.low);
      item("#ff2332", "Highlights ≥ " + o.high);
      if (o.rule === "any") item("#ff23ff", "Both limits");
    } else
      el.textContent =
        o.view === "gray" ? "Luma · weighted red, green and blue" : "Adjusted photo · overlays off";
  }
  function fit() {
    if (!src) return;
    const stage = $("stage"),
      k = Math.min((stage.clientWidth - 20) / src.width, (stage.clientHeight - 20) / src.height);
    $("wrap").style.width = Math.max(1, src.width * k) + "px";
    $("wrap").style.height = Math.max(1, src.height * k) + "px";
  }
  new ResizeObserver(fit).observe($("stage"));
  function showArea(r) {
    $("box").hidden = !r;
    if (!r) return;
    Object.assign($("box").style, {
      left: (r.x / src.width) * 100 + "%",
      top: (r.y / src.height) * 100 + "%",
      width: (r.w / src.width) * 100 + "%",
      height: (r.h / src.height) * 100 + "%",
    });
  }
  function inspect(point) {
    if (!src) return;
    const p = pin || point;
    $("cross").hidden = !pin;
    if (!p) {
      text("rgb", "Point at a pixel");
      text("xy", "");
      $("swatch").style.background = "";
      return;
    }
    const x = Math.min(src.width - 1, Math.max(0, Math.floor(p.x))),
      y = Math.min(src.height - 1, Math.max(0, Math.floor(p.y)));
    if (pin)
      Object.assign($("cross").style, {
        left: ((x + 0.5) * 100) / src.width + "%",
        top: ((y + 0.5) * 100) / src.height + "%",
      });
    sample.clearRect(0, 0, 1, 1);
    sample.drawImage(src, x, y, 1, 1, 0, 0, 1, 1);
    const [r, g, b, a] = sample.getImageData(0, 0, 1, 1).data,
      map = S.exposure(settings().ev),
      rgb = [map[r], map[g], map[b]];
    $("swatch").style.background = "rgb(" + rgb.join(",") + ")";
    text("rgb", a ? "RGB " + rgb.join(" · ") + "    Y " + S.yOf(...rgb) : "Transparent");
    text("xy", "x " + x + " · y " + y + (pin ? " · locked" : ""));
  }
  function preview() {
    renderId = 0;
    if (!src) return;
    const d = new Uint8ClampedArray(proxy.data);
    S.render(d, photo.width, settings());
    photo.getContext("2d").putImageData(new ImageData(d, photo.width, photo.height), 0, 0);
    inspect(pin);
  }
  function strips(r) {
    const c = make(r.w, Math.max(1, Math.min(r.h, Math.floor(360000 / r.w))));
    const g = c.getContext("2d", { willReadFrequently: true });
    return {
      step: c.height,
      read(y) {
        const h = Math.min(c.height, r.h - y);
        g.clearRect(0, 0, r.w, h);
        g.drawImage(src, r.x, r.y + y, r.w, h, 0, 0, r.w, h);
        return g.getImageData(0, 0, r.w, h);
      },
    };
  }
  async function analyze(id) {
    if (id !== revision || !src) return;
    try {
      const r = bounds(),
        s = S.create(r.w, settings()),
        buffer = strips(r);
      let last = performance.now();
      for (let y = 0; y < r.h; y += buffer.step) {
        S.scan(s, buffer.read(y).data);
        if (performance.now() - last > 18) {
          say("Measuring · " + Math.floor((y / r.h) * 100) + "%");
          await next();
          if (id !== revision) return;
          last = performance.now();
        }
      }
      stats = s;
      metrics();
      $("save").disabled = opening;
      say(
        s.n
          ? "Full-resolution readings" + (s.both ? " · " + number(s.both) + " pixels at both limits" : "")
          : "No visible pixels in this area.",
        !s.n,
      );
    } catch (e) {
      say("Analysis failed. Try a smaller image.", true);
    }
  }
  function refresh(rescan = true) {
    const o = settings();
    for (const b of $("views").children) b.setAttribute("aria-pressed", !original && b.dataset.view === view);
    $("original").setAttribute("aria-pressed", original);
    $("original").textContent = original ? "Return to edit" : "Original";
    text("ev-out", original ? "Original · 0 EV" : (o.ev > 0 ? "+" : "") + o.ev.toFixed(2) + " EV");
    for (const k of ["low", "high", "opacity"]) text(k + "-out", $(k).value + (k === "opacity" ? "%" : ""));
    legend();
    if (!src) return;
    if (!renderId) renderId = requestAnimationFrame(preview);
    if (!rescan) return;
    const r = bounds();
    $("area").disabled = !roi;
    showArea(roi);
    text("region", (roi ? "Area" : "Frame") + " · " + r.w + " × " + r.h + " px");
    say("Measuring…");
    stats = null;
    metrics();
    $("save").disabled = true;
    const id = ++revision;
    setTimeout(() => analyze(id), 95);
  }
  function reset() {
    for (const k of ["ev", "low", "high", "opacity", "rule"]) $(k).value = S.defaults[k];
    view = "warnings";
    original = false;
    roi = null;
    pin = null;
    drag = null;
    $("scope").value = "luma";
    $("channel").value = "rgb";
    $("log").checked = true;
    refresh();
  }
  function install(image, name = "") {
    ++revision;
    src?.close();
    src = image;
    stats = null;
    pin = null;
    roi = null;
    proxy = null;
    drag = null;
    original = false;
    $("save").disabled = true;
    $("clear").disabled = $("reset").disabled = !image;
    $("area").disabled = true;
    $("wrap").hidden = !image;
    $("empty").hidden = !!image;
    $("cross").hidden = $("box").hidden = true;
    text("name", name);
    text("region", "");
    text("xy", "");
    text("rgb", "Point at a pixel");
    $("swatch").style.background = "";
    if (!image) {
      photo.width = photo.height = 1;
      metrics();
      text("legend", "Choose a JPEG, PNG or WebP.");
      say("Open or drop a photo to start.");
      return;
    }
    const z = Math.min(1, 1440 / Math.max(image.width, image.height));
    photo.width = Math.max(1, Math.round(image.width * z));
    photo.height = Math.max(1, Math.round(image.height * z));
    const g = photo.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.drawImage(image, 0, 0, photo.width, photo.height);
    proxy = g.getImageData(0, 0, photo.width, photo.height);
    fit();
    reset();
    preview();
  }
  async function load(file, example = null) {
    if (saving) return;
    const id = ++loading;
    opening = true;
    $("save").disabled = true;
    say("Opening photo…");
    try {
      if (example !== null) {
        const [path, name] = [
          ["saliency-map-generator/assets/lake.jpg", "Moraine Lake"],
          ["focus-stacking/assets/butterfly.jpg", "Butterfly"],
          ["sensor-dust-remover/assets/arch.jpg", "Delicate Arch"],
          ["lens-correction/assets/station.jpg", "Grand Central"],
        ][example];
        const r = await fetch(new URL(path, base));
        if (!r.ok) throw Error("Example unavailable. Choose a local photo.");
        file = new File([await r.blob()], name, { type: "image/jpeg" });
      }
      if (id !== loading) return;
      if (!file.size || file.size > 40 * 1048576) throw Error("Choose a nonempty file up to 40 MiB.");
      if (typeof Delivery === "undefined") throw Error("Image reader missing. Reload to try again.");
      const head = Delivery.header(new Uint8Array(await file.arrayBuffer()));
      if (head.animated || head.broken || !head.w || !head.h) throw Error("Choose a complete still image.");
      if (head.w * head.h > 32e6 || Math.max(head.w, head.h) > 12000)
        throw Error("Maximum 32 MP and 12,000 pixels per side.");
      const image = await PZPhotoInput.decode(file);
      if (id !== loading || saving) {
        image.close();
        return;
      }
      if (image.width * image.height > 32e6 || Math.max(image.width, image.height) > 12000) {
        image.close();
        throw Error("Image too large.");
      }
      install(image, file.name);
    } catch (e) {
      if (id === loading) say(e.message || "Could not open photo.", true);
    } finally {
      if (id === loading) {
        opening = false;
        $("save").disabled = !stats;
      }
    }
  }
  $("open").onclick = $("empty").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) load(file);
  };
  $("example").onchange = (e) => {
    if (e.target.value !== "") load(null, +e.target.value);
    e.target.value = "";
  };
  $("clear").onclick = () => {
    ++loading;
    opening = false;
    install(null);
  };
  $("reset").onclick = reset;
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (e.dataTransfer.files.length === 1) load(e.dataTransfer.files[0]);
    else say("Drop one photo at a time.", true);
  };
  document.addEventListener("paste", (e) => {
    if (e.target.closest?.("input,textarea,[contenteditable=true]")) return;
    const f = [...e.clipboardData.files].find((file) => file.type.startsWith("image/"));
    if (f) {
      e.preventDefault();
      load(f);
    }
  });
  function pos(e) {
    const r = photo.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(src.width, ((e.clientX - r.left) * src.width) / r.width)),
      y: Math.max(0, Math.min(src.height, ((e.clientY - r.top) * src.height) / r.height)),
    };
  }
  photo.onpointerdown = (e) => {
    if (!src || e.button !== 0 || drag) return;
    photo.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, p: pos(e), x: e.clientX, y: e.clientY };
  };
  photo.onpointermove = (e) => {
    if (!src) return;
    if (drag && drag.id === e.pointerId) showArea(S.area(drag.p, pos(e), src.width, src.height));
    if (!pin) inspect(pos(e));
  };
  photo.onpointerup = (e) => {
    if (!src || drag?.id !== e.pointerId) return;
    if (Math.hypot(drag.x - e.clientX, drag.y - e.clientY) >= 4) {
      roi = S.area(drag.p, pos(e), src.width, src.height);
      pin = null;
      refresh();
    } else {
      pin = pin ? null : pos(e);
      inspect(pos(e));
      showArea(roi);
    }
    drag = null;
  };
  photo.onpointercancel = photo.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) {
      drag = null;
      showArea(roi);
    }
  };
  photo.onkeydown = (e) => {
    if (!src) return;
    if (e.key === "Escape") {
      pin = null;
      roi = null;
      refresh();
      return;
    }
    const n = e.shiftKey ? 10 : 1,
      d = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
    if (!d) return;
    e.preventDefault();
    const p = pin || { x: Math.floor(src.width / 2), y: Math.floor(src.height / 2) };
    pin = {
      x: Math.min(src.width - 1, Math.max(0, p.x + d[0])),
      y: Math.min(src.height - 1, Math.max(0, p.y + d[1])),
    };
    inspect(pin);
  };
  $("area").onclick = () => {
    roi = null;
    refresh();
  };
  $("expand").onclick = () => text("expand", root.classList.toggle("lm-big") ? "Collapse" : "Expand");
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("lm-big")) $("expand").click();
  });
  for (const b of $("views").children)
    b.onclick = () => {
      view = b.dataset.view;
      const wasOriginal = original;
      original = false;
      refresh(wasOriginal);
    };
  $("original").onclick = () => {
    original = !original;
    refresh();
  };
  for (const id of ["low", "high", "rule", "ev", "opacity"])
    $(id).oninput = () => {
      const changed = original && ["ev", "opacity"].includes(id);
      if (changed) original = false;
      refresh(id !== "opacity" || changed);
    };
  $("zero").onclick = () => {
    $("ev").value = 0;
    original = false;
    refresh();
  };
  for (const id of ["exact", "margin"])
    $(id).onclick = () => {
      $("low").value = id === "exact" ? 0 : 10;
      $("high").value = id === "exact" ? 255 : 245;
      refresh();
    };

  const ink = ["#f3f8ff", "#ff6878", "#36eda5", "#5fa1ff"];
  function graph(c) {
    const g = c.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#101e2b";
    g.fillRect(0, 0, c.width, c.height);
    g.font = "21px Arial";
    g.fillStyle = "#d6e2ee";
    g.textAlign = "right";
    for (let k = 0; k < 5; k++) {
      const y = 16 + ((c.height - 35) * k) / 4;
      g.fillText(Math.round(255 - (255 * k) / 4), 48, y + 8);
      g.fillStyle = "#314459";
      g.fillRect(c === $("hist") ? 16 : 59, y, c === $("hist") ? 805 : 762, 2);
      g.fillStyle = "#d6e2ee";
    }
    return g;
  }
  function histogram() {
    if (!stats) return;
    const c = $("hist"),
      g = graph(c),
      key = $("channel").value;
    const keys = key === "rgb" ? [1, 2, 3] : [+key],
      val = $("log").checked ? Math.log1p : (v) => v;
    const max = Math.max(1e-6, ...keys.map((k) => val(Math.max(...stats.hist[k]))));
    g.clearRect(0, 0, 54, c.height);
    g.fillStyle = "#101e2b";
    g.fillRect(0, 0, 56, c.height);
    const X = (i) => 16 + i * 3.15;
    for (const i of [0, 64, 128, 192, 255]) {
      g.fillStyle = "#314459";
      g.fillRect(X(i), 15, 2, 235);
      g.fillStyle = "#d6e2ee";
      g.textAlign = "center";
      g.fillText(i, X(i), 281);
    }
    g.globalCompositeOperation = "screen";
    for (const k of keys) {
      g.fillStyle = ink[k];
      g.strokeStyle = ink[k];
      g.lineWidth = 2.4;
      g.beginPath();
      for (let i = 0; i < 256; i++) {
        const x = X(i),
          h = (230 * val(stats.hist[k][i])) / max;
        if (h) {
          g.globalAlpha = 0.58;
          g.fillRect(x - 1.6, 249 - h, 3.3, h);
        }
        if (!i) g.moveTo(x, 249 - h);
        else g.lineTo(x, 249 - h);
      }
      g.globalAlpha = 1;
      g.stroke();
    }
    g.globalCompositeOperation = "source-over";
    g.setLineDash([7, 7]);
    g.strokeStyle = "#e8f0fa";
    g.beginPath();
    for (const i of [stats.o.low, stats.o.high]) {
      g.moveTo(X(i), 12);
      g.lineTo(X(i), 249);
    }
    g.stroke();
    g.setLineDash([]);
    binLabel();
  }
  function binLabel() {
    const i = +$("bin").value;
    text(
      "readout",
      stats
        ? "Level " + i + " · " + stats.hist.map((a, k) => ["Y", "R", "G", "B"][k] + " " + a[i]).join(" · ")
        : "Inspect a level",
    );
  }
  $("hist").onpointermove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    $("bin").value = Math.round((((e.clientX - r.left) * 840) / r.width - 16) / 3.15);
    binLabel();
  };
  $("bin").oninput = binLabel;
  $("log").oninput = $("channel").oninput = histogram;
  function waveform() {
    if (!stats) return;
    const c = $("wave"),
      parade = $("scope").value === "parade",
      g = graph(c);
    const keys = parade ? [1, 2, 3] : [0],
      bw = 762 / keys.length;
    const max = keys.reduce((best, k) => stats.wave[k].reduce((a, v) => Math.max(a, v), best), 1);
    g.globalCompositeOperation = "screen";
    for (const [j, k] of keys.entries()) {
      const start = 60 + j * bw,
        arr = stats.wave[k];
      g.fillStyle = parade ? ink[k] : "#9ff3ed";
      for (let x = 0; x < S.width; x++)
        for (let y = 0; y < 256; y++) {
          const n = arr[x * 256 + y];
          if (!n) continue;
          g.globalAlpha = 0.19 + (0.81 * Math.log1p(n)) / Math.log1p(max);
          g.fillRect(
            start + (x * bw) / S.width,
            16 + ((255 - y) * 301) / 255,
            Math.max(bw / S.width, 1.1),
            1.6,
          );
        }
      g.globalAlpha = 1;
      if (j) {
        g.fillStyle = "#8394a7";
        g.fillRect(start, 12, 1.5, 311);
      }
    }
    g.globalCompositeOperation = "source-over";
    text("scope-title", parade ? "RGB parade" : "Waveform");
    text(
      "wave-note",
      parade
        ? "Red, green and blue each span the selected width."
        : "Left to right follows the selected area. Brighter values sit higher.",
    );
  }
  $("scope").oninput = waveform;
  const number = (v) => v.toLocaleString("en-US");
  const percent = (v, n) =>
    !n ? "—" : v > 0 && v / n < 0.0001 ? "<0.01%" : ((v * 100) / n).toFixed(2) + "%";
  function metrics() {
    const s = stats;
    const q = (p) => (s?.n ? S.quantile(s.hist[0], s.n, p) : "—");
    const vals = s ? [percent(s.low, s.n), percent(s.high, s.n), q(0.5), q(0.05) + " – " + q(0.95)] : [];
    const subs = s
      ? [number(s.low) + " pixels", number(s.high) + " pixels", "8-bit level", number(s.n) + " counted"]
      : [];
    for (let i = 0; i < 4; i++) {
      text("stat" + i, vals[i] ?? "—");
      text("sub" + i, subs[i] ?? "");
    }
    $("readings").replaceChildren();
    if (s) {
      for (const [k, h] of s.hist.entries()) {
        const tr = document.createElement("tr"),
          e = S.ends(h, s.o);
        for (const v of [
          S.tracks[k],
          percent(e.low, s.n),
          S.quantile(h, s.n, 0.5) ?? "—",
          percent(e.high, s.n),
        ]) {
          const td = document.createElement("td");
          td.textContent = v;
          tr.append(td);
        }
        $("readings").append(tr);
      }
      histogram();
      waveform();
    } else {
      for (const id of ["hist", "wave"]) {
        const c = $(id);
        c.getContext("2d").clearRect(0, 0, c.width, c.height);
      }
      binLabel();
    }
  }
  function report() {
    const c = make(1800, 1210),
      g = c.getContext("2d");
    function rect(x, y, w, h, color) {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    }
    function label(s, x, y, px, color = "#172b3c", max = 1600) {
      g.font = "600 " + px + "px ManropeLM, Arial";
      g.fillStyle = color;
      g.fillText(s, x, y, max);
    }
    rect(0, 0, c.width, c.height, "#fff");
    rect(0, 0, c.width, 170, "#142f42");
    label("Photo Exposure Scopes", 65, 82, 48, "#fff");
    label("PhotoZone Graphy", 1410, 80, 32, "#a2f1db");
    const r = bounds(),
      o = settings();
    label(
      [
        original ? "Original" : $("views").querySelector('[aria-pressed="true"]').textContent,
        $("ev-out").textContent,
        $("rule").selectedOptions[0].textContent,
        "Low ≤ " + o.low,
        "High ≥ " + o.high,
      ].join("     /     "),
      65,
      135,
      25,
      "#e6f3fc",
    );
    rect(65, 212, 940, 648, "#162533");
    const z = Math.min(940 / src.width, 648 / src.height),
      x = 535 - (src.width * z) / 2,
      y = 536 - (src.height * z) / 2;
    g.drawImage(photo, x, y, src.width * z, src.height * z);
    if (roi) {
      g.strokeStyle = "#112835";
      g.lineWidth = 6;
      g.strokeRect(x + r.x * z, y + r.y * z, r.w * z, r.h * z);
      g.strokeStyle = "#fff";
      g.lineWidth = 3;
      g.strokeRect(x + r.x * z, y + r.y * z, r.w * z, r.h * z);
    }
    label(
      $("channel").selectedOptions[0].textContent + " histogram" + ($("log").checked ? " · log" : ""),
      1050,
      235,
      28,
    );
    g.drawImage($("hist"), 1050, 255, 685, 238);
    label($("scope-title").textContent, 1050, 557, 28);
    g.drawImage($("wave"), 1050, 577, 685, 283);
    label(
      $("region").textContent +
        "    /    Origin " +
        r.x +
        ", " +
        r.y +
        "    /    " +
        number(stats.n) +
        " pixels counted",
      65,
      921,
      26,
    );
    root.querySelectorAll(".es-stats>div").forEach((el, i) => {
      const x = 65 + i * 425;
      label(el.firstChild.textContent.trim(), x, 996, 25, "#506677");
      label($("stat" + i).textContent, x, 1055, 46, "#006752");
      label($("sub" + i).textContent, x, 1100, 23);
    });
    label(
      "Measured in decoded 8-bit sRGB. A warning marks a threshold crossing, regardless of artistic intent.",
      65,
      1170,
      23,
      "#506677",
    );
    return c;
  }
  function encode(c, type) {
    return new Promise((resolve, reject) =>
      c.toBlob(
        (blob) =>
          blob && blob.type === type ? resolve(blob) : reject(Error("Export failed. Try a smaller photo.")),
        type,
        0.96,
      ),
    );
  }
  async function full(format) {
    const w = src.width,
      h = src.height,
      c = make(w, h),
      g = c.getContext("2d");
    const o = settings();
    if (format !== "overlay") {
      o.view = "adjusted";
    }
    const buffer = strips({ x: 0, y: 0, w, h });
    for (let y = 0; y < h; y += buffer.step) {
      const d = buffer.read(y);
      S.render(d.data, w, o, y);
      g.putImageData(d, 0, y);
      say("Preparing full image · " + Math.floor((y / h) * 100) + "%");
      await next();
    }
    if (format === "jpeg") {
      g.globalCompositeOperation = "destination-over";
      g.fillStyle = "#fff";
      g.fillRect(0, 0, w, h);
    }
    try {
      return await encode(c, format === "jpeg" ? "image/jpeg" : "image/png");
    } finally {
      c.width = c.height = 1;
    }
  }
  $("save").onclick = async () => {
    if (!stats || saving || drag || opening) return;
    saving = true;
    root.inert = true;
    try {
      const format = $("format").value;
      let blob;
      if (format === "csv") blob = new Blob([S.csv(stats, bounds())], { type: "text/csv;charset=utf-8" });
      else if (format === "report") {
        preview();
        blob = await encode(report(), "image/png");
      } else blob = await full(format);
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download =
        "exposure-" + format + "." + (format === "csv" ? "csv" : format === "jpeg" ? "jpg" : "png");
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      say("Download prepared · " + Math.ceil(blob.size / 1000) + " KB");
    } catch (e) {
      say(e.message || "Export failed", true);
    } finally {
      saving = false;
      root.inert = false;
    }
  };
  install(null);
  load(null, 0);
})();
