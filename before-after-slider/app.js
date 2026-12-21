"use strict";
(() => {
  const C = Compare,
    $ = (k) => document.getElementById("ba-" + k),
    lm = document.getElementById("lm");
  const root = new URL("../", document.currentScript.src),
    out = $("canvas"),
    ctx = out.getContext("2d");
  const site = !$("cloud").hidden;
  const make = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  };
  let sources = [],
    poses = [C.identity(), C.identity()],
    frames = [],
    side = 1,
    selection = -1,
    version = 0,
    tab = "style",
    view = "result",
    animation = 0,
    drag = null,
    matching = null,
    backup = null,
    busy = false,
    job = null;
  const byIndex = (i) => sources[i].image;
  const active = () => sources.length === 2 && !busy;
  function status(text, error = false) {
    $("status").textContent = text;
    $("status").classList.toggle("error", error);
  }
  function settings() {
    const s = {};
    for (const key of ["mode", "axis", "ease", "color", "before", "after", "credit", "bg", "ratio"])
      s[key] = $(key).value;
    for (const key of ["line", "size", "seconds"]) s[key] = +$(key).value;
    s.pos = +$("pos").value / 1000;
    s.hold = +$("hold").value / 100;
    s.labels = $("labels").checked;
    s.handle = $("handle").checked;
    return s;
  }
  function dimensions(edge, even = false) {
    return C.dimensions(
      $("ratio").value,
      sources.map((s) => s.image),
      edge,
      even,
    );
  }
  function build(i, w, h) {
    const f = make(w, h);
    C.frame(f, byIndex(i), poses[i], $("bg").value);
    return f;
  }
  function paint() {
    if (frames.length !== 2) return;
    const s = settings();
    const w = out.width,
      h = out.height;
    if (matching) {
      const n = matching.length,
        i = n < 2 ? 0 : 1;
      ctx.drawImage(frames[i], 0, 0);
      ctx.save();
      const radius = Math.max(7, Math.min(w, h) * 0.017);
      for (const [k, p] of matching.slice(i * 2).entries()) {
        ctx.fillStyle = "#102d42";
        ctx.strokeStyle = "white";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.font = "bold " + radius + "px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(k + 1, p.x, p.y);
      }
      ctx.restore();
    } else if (view === "result") C.draw(out, frames, s, s.pos);
    else {
      ctx.save();
      ctx.drawImage(frames[0], 0, 0);
      if (view === "diff") ctx.globalCompositeOperation = "difference";
      else ctx.globalAlpha = 0.5;
      ctx.drawImage(frames[1], 0, 0);
      ctx.restore();
    }
    $("percent").textContent = Math.round(s.pos * 100) + "%";
  }
  function update(which = -1) {
    if (!sources.length) return;
    const [w, h] = dimensions(1400);
    if (w !== out.width || h !== out.height) {
      out.width = w;
      out.height = h;
      which = -1;
    }
    for (let i = 0; i < 2; i++) {
      if (which !== -1 && which !== i) continue;
      if (!frames[i] || frames[i].width !== w || frames[i].height !== h) frames[i] = make(w, h);
      C.frame(frames[i], byIndex(i), poses[i], $("bg").value);
    }
    paint();
  }
  function stop() {
    cancelAnimationFrame(animation);
    animation = 0;
    $("play").textContent = "Play";
    $("preview").textContent = "Preview loop";
  }
  function play() {
    if (!active()) return;
    if (animation) {
      stop();
      return;
    }
    chooseTab("motion");
    $("play").textContent = $("preview").textContent = "Pause";
    const start = performance.now();
    function tick(now) {
      const s = settings();
      $("pos").value = Math.round(1000 * C.phase((now - start) / 1000 / s.seconds, s));
      paint();
      animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }
  function cancelMatch() {
    if (matching && $("status").textContent.includes("Tap landmark")) status("Point matching stopped.");
    matching = null;
    drag = null;
    $("match").textContent = "Match two points";
    $("adjust").inert = false;
    $("fit").disabled = false;
    for (const key of ["a", "b", "restore", "revert"]) $(key).disabled = false;
  }
  function chooseView(key) {
    stop();
    cancelMatch();
    view = key;
    for (const k of ["result", "ghost", "diff"]) $(k).setAttribute("aria-pressed", k === key);
    out.style.cursor =
      tab === "align" ? "move" : $("axis").value === "Horizontal" ? "ns-resize" : "ew-resize";
    paint();
  }
  function chooseTab(key) {
    tab = key;
    for (const [k, box] of [
      ["style", "design"],
      ["align", "position"],
      ["motion", "animation"],
    ]) {
      $(k).setAttribute("aria-pressed", k === key);
      $(box).hidden = k !== key;
    }
    chooseView(key === "align" ? "ghost" : "result");
  }
  function setPos() {
    chooseView("result");
    if (tab === "align") chooseTab("style");
  }
  $("pos").oninput = setPos;
  $("center").onclick = () => {
    $("pos").value = 500;
    setPos();
  };
  $("play").onclick = $("preview").onclick = play;
  for (const k of ["style", "align", "motion"]) $(k).onclick = () => chooseTab(k);
  for (const k of ["result", "ghost", "diff"])
    $(k).onclick = () => {
      if (k === "result" && tab === "align") chooseTab("style");
      if (k !== "result" && tab !== "align") chooseTab("align");
      chooseView(k);
    };
  function updateDesign() {
    $("axis").disabled = $("mode").value !== "Wipe";
    $("line").disabled = $("color").disabled = $("mode").value === "Dissolve";
    $("handle").disabled = $("mode").value !== "Wipe" || +$("line").value === 0;
    if (view !== "result") chooseView("result");
    out.style.cursor = $("axis").value === "Horizontal" ? "ns-resize" : "ew-resize";
    paint();
  }
  for (const input of $("design").querySelectorAll("input,select"))
    input.oninput = () => {
      if (input === $("ratio") || input === $("bg")) {
        if (input === $("ratio")) invalidate();
        update();
      }
      updateDesign();
    };
  function invalidate() {
    backup = null;
    $("revert").hidden = true;
  }
  const params = {
    scale: ["Scale", 10, 800, 0.1, 100, "%"],
    x: ["Horizontal offset", -200, 200, 0.1, 100, "%"],
    y: ["Vertical offset", -200, 200, 0.1, 100, "%"],
    angle: ["Rotation", -180, 180, 0.1, 1, "°"],
  };
  function sync() {
    const o = poses[side];
    $("a").setAttribute("aria-pressed", !side);
    $("b").setAttribute("aria-pressed", !!side);
    $("fit").value = o.fit;
    for (const [key, [, , , , suffix]] of Object.entries(params)) {
      $(key).value = o[key] * params[key][4];
      $(key + "val").textContent = Math.round(o[key] * params[key][4] * 10) / 10 + suffix;
    }
  }
  for (const [key, [label, min, max, step, factor]] of Object.entries(params)) {
    const wrap = document.createElement("label"),
      range = document.createElement("input"),
      v = document.createElement("output");
    wrap.textContent = label;
    range.type = "range";
    range.id = "ba-" + key;
    v.id = "ba-" + key + "val";
    range.min = min;
    range.max = max;
    range.step = step;
    wrap.append(v, range);
    $("adjust").append(wrap);
    range.oninput = () => {
      invalidate();
      poses[side][key] = +range.value / factor;
      sync();
      update(side);
    };
    range.ondblclick = () => {
      range.value = C.identity()[key] * factor;
      range.oninput();
    };
  }
  $("a").onclick = () => {
    side = 0;
    sync();
  };
  $("b").onclick = () => {
    side = 1;
    sync();
  };
  $("fit").onchange = () => {
    invalidate();
    poses[side].fit = $("fit").value;
    update(side);
  };
  $("restore").onclick = () => {
    invalidate();
    poses[side] = C.identity();
    sync();
    update(side);
  };
  function guide() {
    const n = matching.length;
    status(
      (n < 2 ? "Before" : "After") +
        " · Tap landmark " +
        ((n % 2) + 1) +
        " of 2" +
        (n >= 2 ? " in the same order." : "."),
    );
    paint();
  }
  $("match").onclick = () => {
    if (matching) {
      cancelMatch();
      chooseView("ghost");
      status("Point matching cancelled.");
      return;
    }
    chooseView("ghost");
    matching = [];
    out.style.cursor = "crosshair";
    $("match").textContent = "Cancel matching";
    $("adjust").inert = true;
    $("fit").disabled = true;
    for (const k of ["a", "b", "restore", "revert"]) $(k).disabled = true;
    guide();
  };
  $("revert").onclick = () => {
    if (backup) {
      poses[1] = backup;
      invalidate();
      sync();
      update(1);
      status("Match undone.");
    }
  };
  function point(e) {
    const b = out.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * out.width,
      y: Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)) * out.height,
    };
  }
  function move(e) {
    if (drag?.id !== e.pointerId) return;
    const p = point(e);
    if (tab === "align") {
      const o = poses[side];
      invalidate();
      o.x = Math.max(-2, Math.min(2, drag.x + (p.x - drag.p.x) / out.width));
      o.y = Math.max(-2, Math.min(2, drag.y + (p.y - drag.p.y) / out.height));
      sync();
      update(side);
    } else {
      $("pos").value = 1000 * ($("axis").value === "Horizontal" ? p.y / out.height : p.x / out.width);
      paint();
    }
  }
  out.onpointerdown = (e) => {
    if (!active() || e.button !== 0 || drag) return;
    stop();
    if (matching) {
      matching.push(point(e));
      if (matching.length !== 4) {
        guide();
        return;
      }
      try {
        const next = C.align(matching.slice(0, 2), matching.slice(2), poses[1], out.width, out.height);
        backup = poses[1];
        poses[1] = next;
        side = 1;
        $("revert").hidden = false;
        status("After aligned. Inspect matching edges in Overlay or Difference.");
      } catch (error) {
        status(error.message, true);
      }
      chooseView("ghost");
      sync();
      update(1);
      return;
    }
    drag = { id: e.pointerId, p: point(e), x: poses[side].x, y: poses[side].y };
    out.setPointerCapture(e.pointerId);
    move(e);
  };
  out.onpointermove = move;
  out.onpointerup =
    out.onpointercancel =
    out.onlostpointercapture =
      (e) => {
        if (e.pointerId === drag?.id) drag = null;
      };
  $("expand").onclick = () => {
    $("expand").textContent = lm.classList.toggle("lm-big") ? "Collapse" : "Expand";
  };
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || $("modal").open) return;
    if (matching) $("match").click();
    else if (animation) stop();
    else if (lm.classList.contains("lm-big")) $("expand").click();
  });
  function info() {
    sources.forEach(({ image, name }, i) => {
      const t = make(104, 78);
      C.frame(t, image, C.identity(), "#142f40");
      $("img" + i).src = t.toDataURL("image/jpeg");
      $("name" + i).textContent = name;
      $("size" + i).textContent = image.width + " × " + image.height + " px";
    });
    invalidate();
    sync();
    chooseTab("style");
    update();
  }
  function reset() {
    for (const input of $("panel").querySelectorAll("input,select")) {
      if (input.tagName === "SELECT") input.selectedIndex = 0;
      else if (input.type === "checkbox") input.checked = input.defaultChecked;
      else input.value = input.defaultValue;
    }
    $("seconds").value = 4;
    $("pos").value = 500;
    poses = [C.identity(), C.identity()];
    side = 1;
    invalidate();
    sync();
    chooseTab("style");
    updateDesign();
    update();
  }
  $("reset").onclick = () => {
    reset();
    status("Design and alignment reset.");
  };
  $("swap").onclick = () => {
    if (!active()) return;
    sources.reverse();
    poses.reverse();
    const ratio = $("ratio").value;
    if (["Before", "After"].includes(ratio)) $("ratio").value = ratio === "Before" ? "After" : "Before";
    info();
    status("Photos swapped. Captions stay on their original sides.");
  };
  function release(source) {
    source?.image.close?.();
  }
  async function read(file) {
    if (!file || file.size > 40 * 1024 * 1024)
      throw Error("Choose a JPEG, PNG or WebP up to 40 MiB per file.");
    const b = new Uint8Array(await file.slice(0, 12).arrayBuffer()),
      m = String.fromCharCode(...b);
    if (!(
      (b[0] === 255 && b[1] === 216 && b[2] === 255) ||
      m.startsWith("\x89PNG\r\n\x1a\n") ||
      (m.startsWith("RIFF") && m.slice(8) === "WEBP")
    ))
      throw Error("Choose still JPEG, PNG or WebP photos.");
    const image = await PZPhotoInput.decode(file);
    if (image.width * image.height > 24000000 || Math.max(image.width, image.height) > 10000) {
      image.close();
      throw Error("Choose photos up to 24 MP and 10,000 pixels per side.");
    }
    return { image, name: file.name || "Photo" };
  }
  async function load(files = [], i = -1, example = false) {
    if (job || $("modal").open) return;
    const n = ++version,
      pending = [];
    stop();
    cancelMatch();
    busy = true;
    $("grid").inert = true;
    $("export").disabled = true;
    status("Opening photos…");
    try {
      if (example) {
        const res = await fetch(new URL("saliency-map-generator/assets/lake.jpg", root));
        if (!res.ok) throw Error("Example unavailable. Open two local photos.");
        const src = await read(await res.blob());
        const c = make(src.image.width, src.image.height),
          g = c.getContext("2d");
        g.drawImage(src.image, 0, 0);
        const pixels = g.getImageData(0, 0, c.width, c.height),
          d = pixels.data;
        for (let k = 0; k < d.length; k += 4) {
          const gray = (d[k] * 0.2126 + d[k + 1] * 0.7152 + d[k + 2] * 0.0722) * 0.82 + 12;
          d[k] = d[k + 1] = d[k + 2] = gray;
        }
        g.putImageData(pixels, 0, 0);
        pending.push(
          { image: c, name: "Moraine Lake · monochrome" },
          { ...src, name: "Moraine Lake · original" },
        );
      } else {
        if (files.length === 1 && i < 0 && sources.length) i = 0;
        if (files.length !== (i < 0 ? 2 : 1) || (!sources.length && i >= 0))
          throw Error("Select two photos to start a comparison.");
        for (const f of files) pending.push(await read(f));
      }
      if (n !== version) return;
      if (i < 0) {
        sources.forEach(release);
        sources = pending.splice(0);
        reset();
      } else {
        release(sources[i]);
        sources[i] = pending.pop();
        poses[i] = C.identity();
      }
      info();
      status(
        example
          ? "Example · Monochrome and original versions of the same photograph."
          : i < 0
            ? "Pair ready. Swap sides if needed, then align or drag to compare."
            : (i ? "After" : "Before") + " replaced. Check the other side before exporting.",
      );
    } catch (e) {
      if (n === version) {
        status(e.message, true);
        paint();
      }
    } finally {
      pending.forEach(release);
      if (n === version) {
        busy = false;
        $("grid").inert = false;
        $("export").disabled = !sources.length;
      }
    }
  }
  for (const [key, i] of [
    ["open", -1],
    ["left", 0],
    ["right", 1],
  ])
    $(key).onclick = () => {
      selection = i;
      $("files").multiple = i < 0;
      $("files").click();
    };
  $("files").onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (files.length) load(files, selection);
  };
  $("example").onclick = () => load([], -1, true);
  lm.ondragover = (e) => {
    e.preventDefault();
    lm.classList.add("lm-drop");
  };
  lm.ondragleave = () => lm.classList.remove("lm-drop");
  lm.ondrop = (e) => {
    e.preventDefault();
    lm.classList.remove("lm-drop");
    load(
      [...e.dataTransfer.files],
      e.target.closest("#ba-right") ? 1 : e.target.closest("#ba-left") ? 0 : -1,
    );
  };
  const animated = (format) => ["GIF", "MP4", "WebM"].includes(format);
  let previousLimit = 0;
  function options() {
    const fmt = $("format").value,
      motion = animated(fmt),
      embed = fmt === "html";
    const max = fmt === "GIF" ? 720 : motion ? 1920 : embed ? 2560 : 6000;
    if (previousLimit !== max) {
      $("edge").value = Math.min(+$("edge").value || 1600, max);
      previousLimit = max;
    }
    $("edge").max = max;
    $("qrow").hidden = !["jpeg", "webp", "html"].includes(fmt);
    $("frow").hidden = !motion || fmt === "GIF";
    $("cloud").hidden = !site || motion || embed;
    $("info").textContent = embed
      ? "Both framed photos are embedded in the HTML file. Anyone with the file can access them."
      : motion
        ? "One complete loop · " +
          $("seconds").value +
          " s · " +
          (fmt === "GIF" ? "12 fps · 256 colors" : "Requires browser video encoding")
        : "Saves the current divider position. Alignment guides are excluded.";
    const limit = +$("edge").value;
    const ok = $("edge").validity.valid && limit >= 128 && limit <= max;
    const [w, h] = ok ? dimensions(limit, motion) : [0, 0];
    const valid = ok && w * h <= 24000000;
    $("progress").textContent = valid
      ? w + " × " + h + " px"
      : ok
        ? "Use a smaller size, up to 24 MP."
        : "Choose a long edge of 128–" + max + " px.";
    $("save").disabled = $("cloud").disabled = !valid;
    return valid ? [w, h] : null;
  }
  $("format").onchange = $("edge").oninput = options;
  $("export").onclick = () => {
    if (!active()) return;
    chooseTab("style");
    options();
    $("modal").showModal();
  };
  $("close").onclick = () => {
    if (job) job.cancelled = true;
    else $("modal").close();
  };
  $("modal").oncancel = (e) => {
    if (job) {
      e.preventDefault();
      job.cancelled = true;
    }
  };
  const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
  async function gif(canvas, images, render, s, notify) {
    const lib = await import(new URL("depth-motion-studio/vendor/encoder.mjs", root).href);
    const encoder = lib.GIFEncoder(),
      fps = 12,
      count = fps * s.seconds;
    const w = canvas.width,
      h = canvas.height,
      c = canvas.getContext("2d", { willReadFrequently: true });
    // Quantize both photos together to keep the palette stable across the wipe.
    const thumb = make(256, 256),
      g = thumb.getContext("2d");
    images.forEach((img, i) => g.drawImage(img, 0, i * 128, 256, 128));
    const palette = lib.quantize(g.getImageData(0, 0, 256, 256).data, 253);
    palette.push(
      [255, 255, 255],
      [15, 26, 38],
      [1, 3, 5].map((n) => parseInt(s.color.slice(n, n + 2), 16)),
    );
    for (let i = 0; i < count; i++) {
      if (job.cancelled) throw Error("Export cancelled.");
      render(i / count);
      const rgba = c.getImageData(0, 0, w, h).data;
      encoder.writeFrame(lib.applyPalette(rgba, palette), w, h, {
        palette: i ? undefined : palette,
        delay: 10 * (Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps)),
        repeat: 0,
      });
      notify(i + 1, count);
      if (i % 2 === 0) await pause();
    }
    encoder.finish();
    return new Blob([encoder.bytes()], { type: "image/gif" });
  }
  async function save(cloud) {
    if (job) return;
    const dims = options();
    if (!dims) return;
    const [w, h] = dims,
      fmt = $("format").value,
      s = settings(),
      quality = +$("quality").value / 100;
    const controls = $("modal").querySelectorAll("input,select,button:not(#ba-close)");
    controls.forEach((t) => (t.disabled = true));
    job = { cancelled: false };
    $("close").textContent = "Cancel";
    $("progress").textContent = "Preparing comparison…";
    const images = [];
    let frame;
    try {
      await pause();
      for (let i = 0; i < 2; i++) images.push(build(i, w, h));
      const notify = (i, n) => ($("progress").textContent = "Encoding · " + i + " / " + n + " frames");
      let blob;
      if (fmt === "html") {
        const urls = images.map((img) => img.toDataURL("image/jpeg", quality));
        if (urls.some((u) => !u.startsWith("data:image/jpeg"))) throw Error("Reduce the size and try again.");
        blob = new Blob([C.html(s, urls, w, h)], { type: "text/html;charset=utf-8" });
      } else {
        frame = make(w, h);
        if (animated(fmt)) {
          const render = (t) => C.draw(frame, images, s, C.phase(t, s));
          blob =
            fmt === "GIF"
              ? await gif(frame, images, render, s, notify)
              : await depthEncode(
                  new URL("depth-motion-studio/", root).href,
                  frame,
                  render,
                  { format: fmt, seconds: s.seconds, fps: +$("fps").value, rate: 16 },
                  job,
                  notify,
                );
        } else {
          C.draw(frame, images, s, s.pos);
          blob = await new Promise((resolve) => frame.toBlob(resolve, "image/" + fmt, quality));
          if (!blob || blob.type !== "image/" + fmt)
            throw Error("This size or format is unavailable. Try a smaller PNG.");
        }
      }
      if (job.cancelled) throw Error("Export cancelled.");
      const name = "before-after." + (fmt === "jpeg" ? "jpg" : fmt.toLowerCase());
      if (cloud) {
        if (!window.PZCCloudSave?.save) throw Error("Cloud unavailable. Download a copy instead.");
        $("modal").close();
        await window.PZCCloudSave.save([{ blob, name }], { folder: "Tools/Before and After" });
      } else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        $("progress").textContent = name + " · " + (blob.size / 1048576).toFixed(2) + " MiB";
      }
    } catch (e) {
      const note = job.cancelled ? "Export cancelled." : e.message || "Export failed. Try a smaller frame.";
      $("progress").textContent = note;
      if (!$("modal").open) status(note, true);
    } finally {
      job = null;
      controls.forEach((t) => (t.disabled = false));
      $("close").textContent = "Close";
      for (const img of images) img.width = 0;
      if (frame) frame.width = 0;
    }
  }
  $("save").onclick = () => save(false);
  $("cloud").onclick = () => save(true);
  load([], -1, true);
})();
