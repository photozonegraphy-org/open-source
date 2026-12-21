"use strict";
(() => {
  const B = SelectiveColor,
    $ = (key) => document.getElementById("sc-" + key),
    lm = document.getElementById("lm");
  const off = document.createElement("button");
  off.id = "sc-off";
  off.textContent = "Show all colors";
  off.onclick = () => {
    remember();
    state.isolate = -1;
    view = "Result";
    sync();
  };
  $("isolated").after(off);
  const base = new URL("../", document.currentScript.src);
  const examples = {
    Butterfly: "focus-stacking/assets/butterfly.jpg",
    "Moraine Lake": "saliency-map-generator/assets/lake.jpg",
    "Delicate Arch": "sensor-dust-remover/assets/arch.jpg",
    "Grand Central": "lens-correction/assets/station.jpg",
  };
  const canvas = $("canvas"),
    ctx = canvas.getContext("2d"),
    stage = $("stage");
  function surface(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  let photo = null,
    filename = "",
    preview,
    src,
    target,
    protection,
    protectedPixels,
    compiled;
  let state = B.defaults(),
    index = 0,
    strokes = [],
    past = [],
    future = [],
    editing = null,
    view = "Result",
    tool = "Sample color";
  let token = 0,
    loading = false,
    frame = 0,
    painting = null,
    exporting = false,
    abort = false;
  const selected = () => state.bands[index];
  function status(text, error = false) {
    $("status").textContent = text;
    $("status").classList.toggle("error", error);
  }
  const snapshot = () => ({ state: structuredClone(state), index, strokes: strokes.slice() });
  function remember() {
    past.push(snapshot());
    if (past.length > 50) past.shift();
    future = [];
    buttons();
  }
  function travel(a, b) {
    if (!a.length) return;
    b.push(snapshot());
    const saved = a.pop();
    state = saved.state;
    index = saved.index;
    strokes = saved.strokes;
    painting = null;
    protectedPixels = null;
    sync();
  }
  function buttons() {
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    $("clear").disabled = !strokes.length;
    $("save").disabled = !photo || loading;
  }
  function stroke(c, s, w, h, offset = 0) {
    const points = s.points;
    c.save();
    c.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
    c.lineWidth = s.size * Math.min(w, h);
    c.lineJoin = "round";
    c.lineCap = "round";
    c.strokeStyle = c.fillStyle = "#fd5065";
    c.beginPath();
    if (points.length === 1) {
      c.arc(points[0][0] * w, points[0][1] * h - offset, c.lineWidth / 2, 0, Math.PI * 2);
      c.fill();
    } else {
      c.moveTo(points[0][0] * w, points[0][1] * h - offset);
      for (let j = 1; j < points.length; j++) c.lineTo(points[j][0] * w, points[j][1] * h - offset);
      c.stroke();
    }
    c.restore();
  }
  function brushMap(c, w, h, start, rows) {
    c.clearRect(0, 0, w, rows);
    for (const s of strokes) stroke(c, s, w, h, start);
    return c.getImageData(0, 0, w, rows).data;
  }
  function draw() {
    frame = 0;
    if (!photo) return;
    const w = canvas.width,
      h = canvas.height;
    if (!protectedPixels && strokes.length)
      protectedPixels = brushMap(protection.getContext("2d"), w, h, 0, h);
    ctx.clearRect(0, 0, w, h);
    if (view === "Original") {
      ctx.drawImage(preview, 0, 0);
      return;
    }
    compiled ??= B.compile(state, index);
    B.apply(src.data, target.data, compiled, protectedPixels, view === "Mask");
    ctx.putImageData(target, 0, 0);
    if (view === "Split") {
      const pos = Math.round((w * +$("split").value) / 100);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, pos, h);
      ctx.clip();
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(preview, 0, 0);
      ctx.restore();
      if (pos > 0 && pos < w) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(pos - 1, 0, 2, h);
      }
    }
    if (
      protectedPixels &&
      $("overlay").checked &&
      (tool === "Protect" || tool === "Restore") &&
      view !== "Mask"
    ) {
      ctx.globalAlpha = 0.52;
      ctx.drawImage(protection, 0, 0);
      ctx.globalAlpha = 1;
    }
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function fit() {
    if (!photo) return;
    const w = stage.clientWidth,
      h = stage.clientHeight,
      scale = Math.min((w - 24) / canvas.width, (h - 24) / canvas.height) * +$("zoom").value;
    canvas.style.width = canvas.width * scale + "px";
    canvas.style.height = canvas.height * scale + "px";
  }
  new ResizeObserver(fit).observe(stage);
  $("zoom").onchange = () => {
    fit();
    stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
    stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
  };
  $("expand").onclick = () => {
    $("expand").textContent = lm.classList.toggle("lm-big") ? "Collapse" : "Expand";
    requestAnimationFrame(fit);
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lm.classList.contains("lm-big") && !$("modal").open) $("expand").click();
  });
  function spectrum() {
    const c = $("spectrum"),
      g = c.getContext("2d");
    for (let x = 0; x < c.width; x++) {
      const h = (360 * x) / c.width;
      g.fillStyle = "hsl(" + h + " 82% 53%)";
      g.fillRect(x, 0, 1, c.height);
      g.fillStyle = "rgba(18,32,45," + 0.76 * (1 - B.weight(h, selected())) + ")";
      g.fillRect(x, 0, 1, c.height);
    }
    g.fillStyle = "#fff";
    g.fillRect(selected().center * 2, 0, 3, c.height);
  }
  function mode() {
    for (const e of $("views").children) e.setAttribute("aria-pressed", e.textContent === view);
    for (const e of $("tools").children)
      if (!e.id && e.tagName === "BUTTON") e.setAttribute("aria-pressed", e.textContent === tool);
    $("divider").hidden = view !== "Split";
    const brush = tool === "Protect" || tool === "Restore";
    $("brush").hidden = !brush;
    $("tip").textContent = brush
      ? "Paint to " +
        (tool === "Protect"
          ? "keep the original colors. Red shows protected areas."
          : "remove protection. Red shows areas still protected.")
      : tool === "Pan"
        ? "Zoom in, then drag to inspect details."
        : view === "Mask"
          ? "White shows the selected hue and tone range. Black areas are outside this selection."
          : "Click a color in the photo to set the Sample range. The original color is used.";
    canvas.style.touchAction = tool === "Sample color" ? "pan-y" : "none";
    canvas.style.cursor = tool === "Pan" ? "grab" : "crosshair";
    queue();
  }
  for (const e of $("views").children)
    e.onclick = () => {
      view = e.textContent;
      mode();
    };
  for (const e of $("tools").querySelectorAll("button:not([id])"))
    e.onclick = () => {
      tool = e.textContent;
      if (tool === "Protect" || tool === "Restore") view = "Result";
      mode();
    };
  $("overlay").onchange = queue;
  $("size").oninput = () => {
    $("diameter").textContent = $("size").value + "%";
  };
  $("split").oninput = queue;
  $("clear").onclick = () => {
    remember();
    strokes = [];
    protectedPixels = null;
    sync();
  };
  const fields = {
    hue: "Hue",
    sat: "Saturation",
    light: "Lightness",
    center: "Center hue",
    width: "Half-width",
    soft: "Feather",
    strength: "Strength",
    neutral: "Protect neutrals",
  };
  function sync() {
    compiled = null;
    for (const k in fields) {
      const v = k in selected() ? selected()[k] : state[k];
      $(k).value = v;
      $(k + "val").textContent =
        (["hue", "sat", "light"].includes(k) && v > 0 ? "+" : "") +
        v +
        (["center", "width", "hue"].includes(k) ? "°" : "%");
    }
    for (const [i, b] of [...$("colors").children].entries()) {
      const band = state.bands[i];
      b.style.setProperty("--chip", "hsl(" + band.center + " 78% 50%)");
      b.classList.toggle("changed", !!(band.hue || band.sat || band.light));
      b.setAttribute("aria-pressed", i === index);
    }
    $("current").textContent = B.names[index] + " · " + selected().center + "°";
    off.hidden = state.isolate < 0 || state.isolate === index;
    $("only").checked = state.isolate === index;
    $("isolated").textContent =
      state.isolate >= 0
        ? "Keeping " + B.names[state.isolate].toLowerCase() + " in color. Other hues fade to monochrome."
        : "";
    $("tone").value = state.tone;
    const c = selected().center;
    $("hue").style.backgroundImage =
      "linear-gradient(90deg," +
      [-180, -120, -60, 0, 60, 120, 180].map((n) => "hsl(" + (c + n) + " 75% 52%)").join(",") +
      ")";
    $("sat").style.backgroundImage = "linear-gradient(90deg,#999,hsl(" + c + " 100% 50%))";
    $("light").style.backgroundImage = "linear-gradient(90deg,#111,hsl(" + c + " 72% 50%),#fff)";
    spectrum();
    buttons();
    mode();
  }
  for (const [k, label] of Object.entries(fields)) {
    const global = !B.bounds[k];
    const wrap = document.createElement("label"),
      range = document.createElement("input"),
      out = document.createElement("output");
    range.type = "range";
    range.id = "sc-" + k;
    out.id = range.id + "val";
    range.setAttribute("aria-label", label);
    const [lo, hi] = B.bounds[k] || [0, k === "neutral" ? 50 : 100];
    range.min = lo;
    range.max = hi;
    wrap.className = "sc-slider";
    wrap.append(label, out, range);
    $(global ? "global" : ["hue", "sat", "light"].includes(k) ? "faders" : "range").append(wrap);
    range.oninput = () => {
      if (editing !== k) {
        remember();
        editing = k;
      }
      if (global) state[k] = +range.value;
      else selected()[k] = +range.value;
      if (view === "Original" || (view === "Mask" && ["hue", "sat", "light", "strength"].includes(k)))
        view = "Result";
      sync();
    };
    range.onchange = range.onblur = () => {
      editing = null;
    };
    range.ondblclick = () => {
      range.value = global ? B.defaults()[k] : B.defaults().bands[index][k];
      range.oninput();
      editing = null;
    };
  }
  B.names.forEach((name, i) => {
    const b = document.createElement("button");
    b.title = name;
    b.setAttribute("aria-label", name);
    b.onclick = () => {
      index = i;
      sync();
    };
    $("colors").append(b);
  });
  for (const name of Object.keys(B.presets)) $("look").add(new Option(name, name));
  for (const name of B.tones) $("tone").add(new Option(name, name));
  $("look").onchange = (e) => {
    if (!e.target.value) return;
    remember();
    state = B.preset(e.target.value);
    index = +Object.keys(B.presets[e.target.value])[0];
    e.target.value = "";
    view = "Result";
    sync();
  };
  $("tone").onchange = (e) => {
    remember();
    state.tone = e.target.value;
    sync();
  };
  $("only").onchange = (e) => {
    remember();
    state.isolate = e.target.checked ? index : -1;
    view = "Result";
    sync();
  };
  $("undo").onclick = () => travel(past, future);
  $("redo").onclick = () => travel(future, past);
  $("reset").onclick = () => {
    remember();
    state = B.defaults();
    index = 0;
    strokes = [];
    protectedPixels = null;
    view = "Result";
    sync();
  };
  $("bandreset").onclick = () => {
    remember();
    state.bands[index] = B.defaults().bands[index];
    if (state.isolate === index) state.isolate = -1;
    sync();
  };
  function point(e) {
    const rect = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    ];
  }
  canvas.onpointerdown = (e) => {
    if (!photo || loading || e.button !== 0 || painting) return;
    const [x, y] = point(e);
    if (tool === "Sample color") {
      const i =
        4 *
        (Math.min(canvas.height - 1, Math.floor(y * canvas.height)) * canvas.width +
          Math.min(canvas.width - 1, Math.floor(x * canvas.width)));
      const [r, g, b, a] = src.data.subarray(i, i + 4);
      if (!a || Math.max(r, g, b) - Math.min(r, g, b) < 3) {
        status("Choose a colored pixel. Transparent and gray pixels have no reliable hue.", true);
        return;
      }
      remember();
      index = 8;
      selected().center = Math.round(B.hue(r, g, b)) % 360;
      status(
        "Sampled RGB " + [r, g, b].join(", ") + " · " + selected().center + "°. Adjust the Sample sliders.",
      );
      sync();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    if (tool === "Pan") {
      painting = { id: e.pointerId, x: e.clientX + stage.scrollLeft, y: e.clientY + stage.scrollTop };
      return;
    }
    remember();
    const s = { points: [[x, y]], erase: tool === "Restore", size: +$("size").value / 100 };
    strokes.push(s);
    painting = { id: e.pointerId, s };
    protectedPixels = null;
    buttons();
    queue();
  };
  canvas.onpointermove = (e) => {
    if (painting?.id !== e.pointerId) return;
    if (!painting.s) {
      stage.scrollLeft = painting.x - e.clientX;
      stage.scrollTop = painting.y - e.clientY;
      return;
    }
    painting.s.points.push(point(e));
    protectedPixels = null;
    queue();
  };
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      (e) => {
        if (painting?.id === e.pointerId) painting = null;
      };

  async function openPhoto(file, example = "") {
    if (exporting || $("modal").open || (!file && !example)) return;
    const ticket = ++token;
    let next;
    loading = true;
    buttons();
    status("Opening photo…");
    try {
      if (example) {
        const response = await fetch(new URL(examples[example], base));
        if (!response.ok) throw Error("Example unavailable. Open a local photo instead.");
        file = await response.blob();
      }
      if (ticket !== token) return;
      if (file.size > 40 * 1024 * 1024) throw Error("Choose a photo up to 40 MiB.");
      const sig = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const magic = String.fromCharCode(...sig);
      if (!(
        (sig[0] === 255 && sig[1] === 216 && sig[2] === 255) ||
        magic.startsWith("\x89PNG\r\n\x1a\n") ||
        (magic.startsWith("RIFF") && magic.slice(8) === "WEBP")
      ))
        throw Error("Choose a still JPEG, PNG or WebP photo.");
      next = await PZPhotoInput.decode(file);
      if (ticket !== token) return;
      const W = next.width,
        H = next.height;
      if (W * H > 32000000 || Math.max(W, H) > 12000)
        throw Error("Choose a photo up to 32 MP and 12,000 pixels per side.");
      const factor = Math.min(1, 1320 / Math.max(W, H)),
        w = Math.max(1, Math.round(W * factor)),
        h = Math.max(1, Math.round(H * factor));
      const small = surface(w, h),
        c = small.getContext("2d");
      c.imageSmoothingQuality = "high";
      c.drawImage(next, 0, 0, w, h);
      const data = c.getImageData(0, 0, w, h);
      photo?.close();
      photo = next;
      next = null;
      filename = example || file.name || "Photo";
      preview = small;
      src = data;
      target = c.createImageData(w, h);
      canvas.width = w;
      canvas.height = h;
      protection = surface(w, h);
      protectedPixels = null;
      strokes = [];
      past = [];
      future = [];
      painting = null;
      state = example
        ? B.preset(
            {
              Butterfly: "Wildflower",
              "Moraine Lake": "Deep blues",
              "Delicate Arch": "Teal & amber",
              "Grand Central": "Cool shadows",
            }[example],
          )
        : B.defaults();
      index = example
        ? { Butterfly: 6, "Moraine Lake": 5, "Delicate Arch": 1, "Grand Central": 4 }[example]
        : 0;
      view = example ? "Split" : "Result";
      tool = "Sample color";
      $("split").value = 50;
      $("zoom").value = 1;
      $("name").textContent = filename + " · " + W + " × " + H;
      status(
        example
          ? "Example edit · Open your photo to start with unchanged colors."
          : "Photo ready · Changes stay in this tab until you export.",
      );
      sync();
      fit();
    } catch (e) {
      if (ticket === token) status(e.message || "Could not open the photo.", true);
    } finally {
      next?.close();
      if (ticket === token) {
        loading = false;
        buttons();
      }
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    openPhoto(file);
  };
  $("example").onchange = (e) => {
    openPhoto(null, e.target.value);
    e.target.value = "";
  };
  lm.ondragover = (e) => {
    e.preventDefault();
    lm.classList.add("lm-drop");
  };
  lm.ondragleave = () => lm.classList.remove("lm-drop");
  lm.ondrop = (e) => {
    e.preventDefault();
    lm.classList.remove("lm-drop");
    openPhoto(e.dataTransfer.files[0]);
  };
  document.addEventListener("paste", (e) => {
    if (e.target.closest?.("input,textarea,[contenteditable]")) return;
    const file = e.clipboardData?.files[0];
    if (file) {
      e.preventDefault();
      openPhoto(file);
    }
  });
  function download(blob, name) {
    const a = document.createElement("a");
    a.download = name;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("write").onclick = () =>
    download(
      new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }),
      "selective-color.json",
    );
  $("read").onclick = () => $("json").click();
  $("json").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 32768) throw Error();
      const current = token,
        next = B.validate(JSON.parse(await file.text()));
      if (current !== token || exporting) return;
      remember();
      state = next;
      view = "Result";
      sync();
      status("Preset applied.");
    } catch {
      status("Unable to read the preset. Choose a Selective Color JSON file.", true);
    }
  };
  $("save").onclick = () => {
    if (!photo || loading) return;
    $("outsize").textContent = photo.width + " × " + photo.height + " px · sRGB";
    $("progress").textContent = "";
    $("modal").showModal();
  };
  $("quality").oninput = () => ($("qv").textContent = $("quality").value + "%");
  $("format").onchange = () => ($("qualityrow").hidden = $("format").value === "png");
  $("cancel").onclick = () => {
    if (exporting) abort = true;
    else $("modal").close();
  };
  $("modal").oncancel = (e) => {
    if (exporting) {
      abort = true;
      e.preventDefault();
    }
  };
  $("download").onclick = async () => {
    if (exporting || !photo) return;
    exporting = true;
    abort = false;
    const format = $("format").value,
      mime = "image/" + format,
      q = +$("quality").value / 100;
    const w = photo.width,
      h = photo.height;
    const out = surface(w, h),
      mask = surface(w, Math.min(h, 192));
    $("download").disabled = $("format").disabled = $("quality").disabled = true;
    try {
      const c = out.getContext("2d", { willReadFrequently: true }),
        mc = mask.getContext("2d", { willReadFrequently: true });
      c.drawImage(photo, 0, 0);
      const config = B.compile(state, index);
      let then = 0;
      for (let y = 0; y < h; y += 192) {
        if (performance.now() - then > 28) {
          $("progress").textContent = "Applying edits · " + Math.floor((100 * y) / h) + "%";
          await new Promise((resolve) => setTimeout(resolve, 0));
          then = performance.now();
        }
        if (abort) break;
        const rows = Math.min(192, h - y),
          pixels = c.getImageData(0, y, w, rows);
        const map = strokes.length ? brushMap(mc, w, h, y, rows) : null;
        B.apply(pixels.data, pixels.data, config, map);
        c.putImageData(pixels, 0, y);
      }
      if (!abort) {
        if (format === "jpeg") {
          c.globalCompositeOperation = "destination-over";
          c.fillStyle = "#fff";
          c.fillRect(0, 0, w, h);
        }
        $("progress").textContent = "Encoding photo…";
        const blob = await new Promise((resolve) => out.toBlob(resolve, mime, q));
        if (!blob || blob.type !== mime)
          throw Error("This browser could not encode the selected format. Try PNG or a smaller photo.");
        if (!abort)
          download(blob, filename.replace(/\.[^.]*$/, "") + "-color." + (format === "jpeg" ? "jpg" : format));
      }
      $("modal").close();
      status(abort ? "Export cancelled." : "Export ready · " + w + " × " + h + " px");
    } catch (e) {
      $("progress").textContent = e.message || "Export failed. Try a smaller photo.";
    } finally {
      exporting = false;
      out.width = mask.width = 0;
      $("download").disabled = $("format").disabled = $("quality").disabled = false;
    }
  };
  sync();
  openPhoto(null, "Butterfly");
})();
