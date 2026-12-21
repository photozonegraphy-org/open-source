"use strict";
(() => {
  const example = new URL("../saliency-map-generator/assets/lake.jpg", document.currentScript.src);
  const $ = (id) => document.getElementById("sc-" + id),
    root = document.getElementById("lm");
  const { frame, draw, tile, name, clamp, suggest } = Carousel;
  let image = null,
    thumb = null,
    current = null,
    turns = 0,
    flip = false,
    active = 0,
    swipe = false,
    busy = false,
    request = 0,
    drag = null,
    cancel = false,
    raf = 0;
  const txt = (id, value) => {
    $(id).textContent = value;
  };
  const say = (s, err = false) => {
    txt("message", s);
    $("message").classList.toggle("error", err);
  };
  const val = (id) => $(id).value,
    num = (id) => +val(id);
  const settings = () => ({
    cols: num("cols"),
    rows: num("rows"),
    width: num("width"),
    height: num("height"),
    ratio: val("ratio"),
    turns,
    flip,
    fit: val("fit"),
    zoom: num("zoom"),
    x: num("x"),
    y: num("y"),
  });
  const reversed = () => $("reverse").checked;
  const bg = () => (val("bg") === "solid" ? val("color") : null);
  const count = () => num("cols") * num("rows");
  function centered() {
    $("x").value = $("y").value = 0;
  }
  function layout(cols, rows, ratio) {
    $("cols").value = cols;
    $("rows").value = rows;
    $("ratio").value = ratio;
    $("zoom").value = 100;
    centered();
    active = 0;
  }
  // Keep the preset usable when the previous width would make the tiles too tall.
  function matchSize() {
    if (!image || val("ratio") !== "free") return;
    const aspect = turns % 2 ? image.height / image.width : image.width / image.height;
    const r = num("cols") / (num("rows") * aspect);
    const min = Math.max(128, Math.ceil(128 / r));
    let max = Math.min(2160, Math.floor(2160 / r), Math.floor(Math.sqrt(60000000 / count() / r)));
    while (max >= min && max * Math.round(max * r) * count() > 60000000) max--;
    if (min <= max) $("width").value = clamp(num("width") || 1080, min, max);
  }
  function reset() {
    turns = 0;
    flip = false;
    swipe = false;
    layout(3, 1, "4:5");
    for (const id of [
      "width",
      "height",
      "fit",
      "format",
      "quality",
      "color",
      "bg",
      "name",
      "reverse",
      "guides",
      "thirds",
    ]) {
      const input = $(id);
      if (input.tagName === "SELECT") input.selectedIndex = 0;
      else if (input.type === "checkbox") input.checked = input.defaultChecked;
      else input.value = input.defaultValue;
    }
    render();
  }
  function guide(ctx, f) {
    const { width: w, height: h } = ctx.canvas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    for (const vertical of [true, false]) {
      const n = vertical ? f.cols : f.rows,
        parts = $("thirds").checked ? 3 : 1;
      for (let k = 1; k < n * parts; k++) {
        if (k % parts === 0 && !$("guides").checked) continue;
        if (vertical) {
          const x = Math.round((w * k) / (n * parts));
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
        } else {
          const y = Math.round((h * k) / (n * parts));
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
        }
      }
    }
    const unit = Math.max(1, w / 1024);
    ctx.lineWidth = 3 * unit;
    ctx.strokeStyle = "#0c223460";
    ctx.stroke();
    ctx.lineWidth = 1.5 * unit;
    ctx.strokeStyle = "#ffffffdb";
    ctx.stroke();
    if ($("guides").checked && w / f.cols > 44 * unit && h / f.rows > 38 * unit) {
      ctx.font = "600 " + 14 * unit + "px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let i = 0; i < count(); i++) {
        const t = tile(f, i, reversed()),
          x = (t.left / f.W) * w + 20 * unit,
          y = (t.top / f.H) * h + 18 * unit;
        ctx.fillStyle = "#101a25d9";
        ctx.fillRect(x - 14 * unit, y - 11 * unit, 28 * unit, 22 * unit);
        ctx.fillStyle = "#fff";
        ctx.fillText(String(i + 1).padStart(2, "0"), x, y);
      }
    }
  }
  function select(i) {
    active = clamp(i, 0, count() - 1);
    txt("index", current ? "Tile " + (active + 1) + " of " + count() : "Tiles");
    $("prev").disabled = !current || !active;
    $("next").disabled = !current || active >= count() - 1;
    const buttons = $("grid").children;
    for (let j = 0; j < buttons.length; j++) buttons[j].setAttribute("aria-pressed", j === active);
    if (!current) return;
    if (swipe) draw($("swipe").firstChild, thumb, current, tile(current, active, reversed()), bg(), 1000);
    const el = buttons[active],
      row = $("grid");
    if (el.offsetLeft < row.scrollLeft) row.scrollLeft = el.offsetLeft;
    else if (el.offsetLeft + el.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollLeft = el.offsetLeft + el.offsetWidth - row.clientWidth;
  }
  function render() {
    cancelAnimationFrame(raf);
    const s = settings();
    $("height").disabled = s.ratio !== "custom";
    $("quality").disabled = val("format") === "png";
    $("color").disabled = !bg();
    $("flip").setAttribute("aria-pressed", flip);
    $("preview").setAttribute("aria-pressed", swipe);
    $("edit").setAttribute("aria-pressed", !swipe);
    for (const id of ["guides", "thirds"]) $(id).disabled = swipe;
    for (const id of ["zoom", "x", "y", "quality"])
      txt(id + "val", id === "quality" && $("quality").disabled ? "Lossless" : num(id) + "%");
    txt("total", count() + " tiles");
    current = null;
    let error = "";
    try {
      const f = frame(image?.width || 2048, image?.height || 1536, s);
      if (s.ratio !== "custom") $("height").value = f.height;
      if (image) current = f;
    } catch (e) {
      error = e.message;
      if (s.ratio !== "custom") $("height").value = "";
    }
    $("clear").disabled = !image;
    $("canvas").hidden = !current || swipe;
    $("swipe").hidden = !current || !swipe;
    $("empty").hidden = !!image;
    for (const id of ["download", "single", "preview"]) $(id).disabled = !current;
    $("suggest").disabled = !image;
    txt(
      "hint",
      swipe
        ? "Swipe left or right, or use the arrow keys to preview the numbered sequence."
        : "Drag to reframe. Use the arrow keys to nudge and + or − to zoom. Select a tile to save it separately.",
    );
    if (!current) {
      $("grid").replaceChildren();
      select(0);
      txt("dim", error || "Open a photo to start");
      $("empty").hidden = false;
      txt("empty", error || "Choose or drop a photo here");
      $("empty").disabled = !!error && !!image;
      txt("detail", error ? "" : "50 MB · 60 MP maximum");
      return;
    }
    const f = current;
    txt("dim", f.W + " × " + f.H + " px  ·  " + f.width + " × " + f.height + " per tile");
    txt(
      "detail",
      Math.round(100 * f.coverage) +
        "% of photo visible · " +
        (f.scale > 1.001 ? "Enlarged " : "Scale ") +
        Math.round(100 * f.scale) +
        "%",
    );
    $("detail").classList.toggle("enlarged", f.scale > 1.001);

    $("stage").style.setProperty("--ar", swipe ? f.width / f.height : f.W / f.H);
    if (!swipe) guide(draw($("canvas"), thumb, f, { width: f.W, height: f.H }, bg(), 2160), f);
    if ($("grid").childElementCount !== count()) {
      $("grid").replaceChildren();
      for (let i = 0; i < count(); i++) {
        const btn = document.createElement("button");
        btn.innerHTML = "<canvas></canvas><span>" + String(i + 1).padStart(2, "0") + "</span>";
        btn.setAttribute("aria-label", "Select tile " + (i + 1));
        btn.onclick = () => select(i);
        $("grid").append(btn);
      }
    }
    for (const [i, btn] of [...$("grid").children].entries())
      draw(btn.firstChild, thumb, f, tile(f, i, reversed()), bg(), 220);
    select(active);
  }
  function schedule() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  }
  async function open(file) {
    const token = ++request;
    say("Opening photo…");
    let next;
    try {
      if (!file) {
        const response = await fetch(example);
        if (!response.ok) throw Error("Example unavailable. Open a local photo.");
        file = new File([await response.blob()], "Moraine Lake.jpg", { type: "image/jpeg" });
      }
      if (file.size > 50000000) throw Error("Choose a file up to 50 MB.");
      if (!/\.(jpe?g|webp|avif|png)$/i.test(file.name) && !/^image\/(jpeg|png|webp|avif)$/.test(file.type))
        throw Error("Choose a JPEG, PNG, WebP or AVIF photo.");
      next = await createImageBitmap(file);
      if (token !== request) return;
      if (next.width * next.height > 60000000) throw Error("Choose an image up to 60 megapixels.");
      const proxy = document.createElement("canvas"),
        k = Math.min(1, 2600 / Math.max(next.width, next.height));
      proxy.width = Math.max(1, Math.round(k * next.width));
      proxy.height = Math.max(1, Math.round(k * next.height));
      const ctx = proxy.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(next, 0, 0, proxy.width, proxy.height);
      image?.close();
      image = next;
      next = null;
      thumb = proxy;
      turns = 0;
      flip = false;
      centered();
      active = 0;
      $("zoom").value = 100;
      swipe = false;
      matchSize();
      txt("summary", file.name + " · " + image.width + " × " + image.height);
      render();
      say("Ready. Drop another photo to replace this one.");
    } catch (e) {
      if (token === request)
        say(e.name === "Error" ? e.message : "Could not decode this photo. Try a JPEG, PNG or WebP.", true);
    } finally {
      next?.close();
    }
  }
  $("file").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file && !busy) open(file);
  };
  $("open").onclick = $("empty").onclick = () => $("file").click();
  $("demo").onclick = () => open();
  $("clear").onclick = () => {
    request++;
    image?.close();
    image = null;
    thumb = null;
    swipe = false;
    for (const c of [$("canvas"), $("swipe").firstChild]) c.width = 0;
    txt("summary", "No photo");
    render();
    say("Photo cleared.");
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("lm-drop");
  };
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (!busy && e.dataTransfer.files[0]) open(e.dataTransfer.files[0]);
  };
  $("controls").oninput = (e) => {
    const id = e.target.id;
    if (id === "sc-bg" && !bg() && val("format") === "jpeg") $("format").value = "png";
    if (id === "sc-format" && val("format") === "jpeg") $("bg").value = "solid";
    if (id === "sc-cols" || id === "sc-rows") {
      const other = id === "sc-cols" ? $("rows") : $("cols");
      if (count() > 20) other.value = Math.floor(20 / +e.target.value);
      if (count() === 1) other.value = 2;
      active = 0;
    }
    if (["sc-cols", "sc-rows", "sc-ratio"].includes(id)) matchSize();
    if (id === "sc-reverse") active = count() - 1 - active;
    if (id === "sc-fit") {
      $("zoom").value = 100;
      centered();
    }
    if (e.target.type === "range" || e.target.type === "color") schedule();
    else render();
  };
  for (const btn of root.querySelectorAll("[data-set]"))
    btn.onclick = () => {
      layout(...btn.dataset.set.split(","));
      $("width").value = 1080;
      render();
    };
  $("suggest").onclick = () => {
    const w = turns % 2 ? image.height : image.width,
      h = turns % 2 ? image.width : image.height;
    const ratio = val("ratio");
    const aspect =
      ratio === "custom"
        ? num("width") / num("height")
        : ratio === "free"
          ? 1
          : ratio.split(":").reduce((a, b) => a / b);
    if (!Number.isFinite(aspect) || !aspect) return say("Enter both tile dimensions first.", true);
    layout(suggest(w, h, aspect), 1, ratio === "free" ? "1:1" : ratio);
    render();
    say("Closest single-row split for this shape. Check framing before saving.");
  };
  $("reset").onclick = () => {
    reset();
    say("Default layout restored.");
  };
  $("rotate").onclick = () => {
    turns = (turns + 1) % 4;
    matchSize();
    centered();
    render();
  };
  $("flip").onclick = () => {
    flip = !flip;
    render();
  };
  $("prev").onclick = () => select(active - 1);
  $("next").onclick = () => select(active + 1);
  $("center").onclick = () => {
    centered();
    render();
  };
  $("guides").onchange = $("thirds").onchange = render;
  $("preview").onclick = () => {
    swipe = true;
    render();
    $("swipe").focus({ preventScroll: true });
  };
  $("edit").onclick = () => {
    swipe = false;
    render();
  };
  $("swipe").append(document.createElement("canvas"));
  function shift(x, y, sx, sy) {
    for (const [id, d, start, limit] of [
      ["x", x, sx, current.dx],
      ["y", y, sy, current.dy],
    ])
      if (limit > 0.001) $(id).value = clamp(start + (100 * d) / limit, -100, 100);
    schedule();
  }
  for (const el of [$("canvas"), $("swipe")]) {
    el.onpointerdown = (e) => {
      if (!current || e.button !== 0 || drag) return;
      el.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: num("x"), sy: num("y") };
    };
    el.onpointermove = (e) => {
      if (!current || swipe || drag?.id !== e.pointerId) return;
      const r = el.getBoundingClientRect();
      shift(
        ((e.clientX - drag.x) * current.W) / r.width,
        ((e.clientY - drag.y) * current.H) / r.height,
        drag.sx,
        drag.sy,
      );
    };
    el.onpointerup = (e) => {
      if (drag?.id !== e.pointerId) return;
      if (swipe && Math.abs(e.clientX - drag.x) > 30) select(active + Math.sign(drag.x - e.clientX));
      drag = null;
    };
    el.onlostpointercapture = el.onpointercancel = () => {
      drag = null;
    };
    el.onkeydown = (e) => {
      if (!current || e.ctrlKey || e.metaKey || e.altKey) return;
      const dx = +(e.key === "ArrowRight") - +(e.key === "ArrowLeft"),
        dy = +(e.key === "ArrowDown") - +(e.key === "ArrowUp");
      if (dx || dy) {
        e.preventDefault();
        if (swipe) select(active + dx + dy);
        else {
          const step = e.shiftKey ? 40 : 5;
          shift(step * dx, step * dy, num("x"), num("y"));
        }
      } else if (["+", "=", "-"].includes(e.key)) {
        $("zoom").value = num("zoom") + (e.key === "-" ? -5 : 5);
        schedule();
      }
    };
  }
  async function exportTiles(all) {
    if (busy) return;
    render();
    if (!current) return;
    busy = true;
    request++;
    for (const el of [root.firstElementChild, root.querySelector(".sc-layout")]) el.inert = true;
    $("cancel").hidden = false;
    cancel = false;
    const format = val("format"),
      mime = "image/" + format,
      canvas = document.createElement("canvas");
    let renderer;
    try {
      renderer = Carousel.exporter(image, current, bg());
      const zip = all ? new JSZip() : null;
      let result, filename;
      for (let i = all ? 0 : active; i < (all ? count() : active + 1); i++) {
        if (cancel) return;
        txt(all ? "download" : "single", all ? "Packing " + (i + 1) + " / " + count() : "Saving…");
        say("Encoding tile " + (i + 1) + " of " + count() + "…");
        renderer.render(canvas, i, reversed());
        result = await new Promise((resolve) => canvas.toBlob(resolve, mime, num("quality") / 100));
        if (!result || result.type !== mime)
          throw Error("Encoding unavailable. Try PNG or lower dimensions.");
        filename = name(val("name"), i, format);
        if (zip) zip.file(filename, result);
      }
      if (cancel) return;
      if (zip) {
        say("Packaging tiles…");
        result = await zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: true });
        filename = filename.replace(/-\d+\.\w+$/, ".zip");
      }
      if (cancel) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(result);
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      say(filename + " · " + (result.size / 1e6).toFixed(2) + " MB");
    } catch (e) {
      say(e.message, true);
    } finally {
      renderer?.close();
      canvas.width = 0;
      busy = false;
      txt("download", "Download ZIP");
      txt("single", "Save tile");
      root.firstElementChild.inert = false;
      root.querySelector(".sc-layout").inert = false;
      $("cancel").hidden = true;
      if (cancel) say("Export canceled.");
    }
  }
  $("single").onclick = () => exportTiles(false);
  $("download").onclick = () => exportTiles(true);
  $("cancel").onclick = () => {
    cancel = true;
    say("Canceling…");
  };
  render();
  open();
})();
