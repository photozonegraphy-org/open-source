"use strict";
(() => {
  const P = PDFPrivacy,
    $ = (id) => document.getElementById("pr-" + id),
    root = document.getElementById("lm");
  const base = new URL("../pdf-compressor/vendor/pdfjs/", document.currentScript.src);
  const layer = $("layer"),
    stage = $("stage"),
    sheet = $("sheet");
  let pdfjs,
    source = null,
    proof = null,
    marks = [],
    index = 0,
    selected = -1,
    zoom = 1,
    pan = false,
    drag = null,
    busy = false,
    canceled = false;
  let history = [],
    future = [],
    checked = new Set(),
    display = null,
    loaded = false;
  const say = (s, warn = false) => {
    $("message").textContent = s;
    $("status").classList.toggle("warn", warn);
  };
  const stop = () => {
    if (canceled) throw Error("Canceled.");
  };
  const current = () => marks[index]?.[selected];
  const reader = () => proof?.reader || source;
  async function task(action) {
    if (busy || drag) return;
    busy = true;
    canceled = false;
    $("work").inert = true;
    $("stop").hidden = false;
    try {
      await action();
    } catch (e) {
      say(canceled ? "Canceled." : e.message || "Could not finish this operation.", true);
    } finally {
      busy = false;
      $("work").inert = false;
      $("stop").hidden = true;
      sync();
    }
  }
  $("stop").onclick = () => {
    canceled = true;
    say("Canceling…");
  };
  async function parse(bytes) {
    if (!pdfjs) {
      pdfjs = await import(new URL("pdf.min.mjs", base).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", base).href;
    }
    const job = pdfjs.getDocument({
      data: bytes,
      isEvalSupported: false,
      stopAtErrors: true,
      cMapPacked: true,
      cMapUrl: new URL("cmaps/", base).href,
      standardFontDataUrl: new URL("standard_fonts/", base).href,
      wasmUrl: new URL("wasm/", base).href,
    });
    try {
      const doc = await job.promise;
      if (!doc.numPages || doc.numPages > 80) throw Error("limit");
      if (doc.isPureXfa) throw Error("xfa");
      return doc;
    } catch (e) {
      await job.destroy();
      throw Error(
        e.message === "limit"
          ? "Choose a PDF with 1–80 pages."
          : e.message === "xfa"
            ? "XFA forms are unsupported."
            : /password|encrypted/i.test(e.message)
              ? "Password-protected PDFs are unsupported."
              : "Unable to read this PDF. Check that it is complete.",
      );
    }
  }
  function reset() {
    source?.destroy().catch(() => {});
    proof?.reader.destroy().catch(() => {});
    source = proof = display = null;
    loaded = false;
    index = 0;
    selected = -1;
    marks = [];
    history = [];
    future = [];
    checked.clear();
    $("canvas").width = 1;
    $("query").value = "";
    $("summary").textContent = "";
    $("color").value = "#000000";
    pan = false;
    zoom = 1;
    sync();
  }
  function open(file, demo = false) {
    if ((!demo && !file) || proof) return;
    task(async () => {
      if (!window.PDFLib) throw Error("Reload to load the PDF library.");
      if (file && file.size > 40 * 1048576) throw Error("Use a PDF up to 40 MiB.");
      say("Opening PDF…");
      const next = await parse(demo ? await samplePDF() : new Uint8Array(await file.arrayBuffer()));
      if (canceled) {
        await next.destroy();
        return;
      }
      reset();
      source = next;
      marks = Array.from({ length: next.numPages }, () => []);
      if (demo)
        marks[0] = [257, 300].map((y) => ({
          x: 240 / 660,
          y: (y - 17) / 510,
          w: 223 / 660,
          h: 22 / 510,
          color: "#000000",
        }));
      $("summary").textContent = demo ? "Sample expense report" : file.name;
      await show(0);
      say(
        demo
          ? "Fictional example. Try searching for Sam Rivera or mark the bank reference on page 2."
          : "Inspect every page. Search may miss text or mark an entire line.",
      );
    });
  }
  $("open").onclick = $("empty").onclick = () => $("file").click();
  $("demo").onclick = () => open(null, true);
  $("file").onchange = (e) => {
    open(e.target.files[0]);
    e.target.value = "";
  };
  $("clear").onclick = () => {
    reset();
    say("Open one PDF or drag it here.");
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (e.dataTransfer.files.length !== 1) return say("Drop one PDF at a time.", true);
    open(e.dataTransfer.files[0]);
  };
  function layout() {
    if (!display || !loaded) return;
    const scale =
      Math.min((stage.clientWidth - 46) / display.width, (stage.clientHeight - 46) / display.height) * zoom;
    sheet.style.width = Math.max(1, display.width * scale) + "px";
    sheet.style.height = Math.max(1, display.height * scale) + "px";
    $("fit").textContent = zoom === 1 ? "Fit" : Math.round(zoom * 100) + "%";
  }
  new ResizeObserver(layout).observe(stage);
  function magnify(v) {
    const x = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth,
      y = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight;
    zoom = P.clamp(v, 1, 6);
    layout();
    stage.scrollLeft = stage.scrollWidth * x - stage.clientWidth / 2;
    stage.scrollTop = stage.scrollHeight * y - stage.clientHeight / 2;
  }
  $("fit").onclick = () => magnify(1);
  $("plus").onclick = () => magnify(zoom * 1.5);
  $("minus").onclick = () => magnify(zoom / 1.5);
  $("expand").onclick = () => {
    $("expand").textContent = root.classList.toggle("lm-big") ? "Collapse" : "Expand";
  };
  async function render(page, canvas, dpi) {
    const v = page.getViewport({ scale: 1 });
    if (!Number.isFinite(v.width + v.height) || Math.min(v.width, v.height) < 1)
      throw Error("Invalid page dimensions.");
    const { w, h } = dpi
      ? P.resolution(v, dpi)
      : P.resolution(v, Math.min(216, (72 * 3000) / Math.max(v.width, v.height)));
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d", { alpha: false });
    await page.render({
      canvasContext: g,
      viewport: v,
      transform: [w / v.width, 0, 0, h / v.height, 0, 0],
      background: "white",
      annotationMode: pdfjs.AnnotationMode.ENABLE,
    }).promise;
    return v;
  }
  async function show(i) {
    loaded = false;
    sheet.hidden = true;
    selected = -1;
    index = i;
    const page = await reader().getPage(i + 1);
    display = await render(page, $("canvas"));
    page.cleanup();
    loaded = true;
    sheet.hidden = false;
    layout();
    stage.scrollLeft = stage.scrollTop = 0;
    sync();
  }
  function go(i) {
    if (reader() && i >= 0 && i < marks.length)
      task(async () => {
        await show(i);
        say(
          proof
            ? "Check this page before confirming it."
            : "Drag over private details. Inspect text near the edges.",
        );
      });
  }
  $("prev").onclick = () => go(index - 1);
  $("next").onclick = () => go(index + 1);
  $("page").onchange = () => go(+$("page").value);
  function draw() {
    layer.replaceChildren();
    layer.classList.toggle("pan", pan || !!proof);
    if (proof || !loaded) return;
    marks[index].forEach((r, i) => {
      const el = document.createElement("div");
      el.dataset.id = i;
      Object.assign(el.style, {
        left: r.x * 100 + "%",
        top: r.y * 100 + "%",
        width: r.w * 100 + "%",
        height: r.h * 100 + "%",
        background: r.color,
      });
      if (i === selected && !pan) {
        el.classList.add("selected");
        for (let k = 0; k < 4; k++) {
          const handle = document.createElement("i");
          handle.dataset.corner = k;
          Object.assign(handle.style, {
            left: k & 1 ? "100%" : "0",
            top: k & 2 ? "100%" : "0",
            cursor: k === 0 || k === 3 ? "nwse-resize" : "nesw-resize",
          });
          el.append(handle);
        }
      }
      layer.append(el);
    });
  }
  function sync() {
    const m = current(),
      n = marks.flat().length;
    $("sheet").hidden = !loaded;
    $("empty").hidden = !!source;
    $("page").replaceChildren(
      ...marks.map(
        (list, i) =>
          new Option(
            "Page " +
              (i + 1) +
              (proof ? (checked.has(i) ? " · Checked" : "") : " · " + list.length + " covers"),
            i,
          ),
      ),
    );
    $("page").value = index;
    $("prev").disabled = index <= 0;
    $("next").disabled = index >= marks.length - 1;
    $("editbar").hidden = $("tools").hidden = !!proof;
    $("proofbar").hidden = $("check").hidden = !proof;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("clear").disabled = !source;
    for (const id of ["add", "scan", "pan", "page", "plus", "minus", "fit"]) $(id).disabled = !source;
    $("build").disabled = $("export").disabled = !n;
    $("geometry").hidden = !m;
    $("list").replaceChildren(
      new Option("No selection", "-1"),
      ...(marks[index] || []).map(
        (b, i) => new Option("Cover " + (i + 1) + " · " + Math.round(b.y * 100) + "% from top", i),
      ),
    );
    $("list").value = selected;
    if (m) {
      $("color").value = m.color;
      for (const k of "xywh") $(k).value = +(m[k] * 100).toFixed(3);
    }
    for (const b of root.querySelectorAll("[data-color]"))
      b.setAttribute("aria-pressed", b.dataset.color === $("color").value);
    $("pan").setAttribute("aria-pressed", pan);
    $("count").textContent = source ? marks.length + " pages · " + n + " covers" : "No PDF";
    $("hint").textContent = proof
      ? "Reviewing the rebuilt file"
      : pan
        ? "Drag to pan."
        : "Drag to cover. Use the corners to resize.";
    $("checked").textContent = checked.size + " of " + marks.length + " pages checked";
    $("confirm").disabled = !loaded || checked.has(index);
    $("download").disabled = !proof || checked.size !== marks.length;
    draw();
  }
  function remember(before) {
    history.push(before);
    if (history.length > 60) history.shift();
    future = [];
  }
  function commit(next, id = -1) {
    if (next.flat().length > 2000) {
      say("Too many covers. Use fewer than 2,001.", true);
      sync();
      return;
    }
    remember({ marks, index });
    marks = next;
    selected = id;
    sync();
  }
  function single(list, id) {
    const next = marks.slice();
    next[index] = list;
    commit(next, id);
  }
  function replace(r) {
    const list = marks[index].slice();
    list[selected] = r;
    single(list, selected);
  }
  function undo(from, to) {
    if (!from.length) return;
    task(async () => {
      to.push({ marks, index });
      const s = from.pop();
      marks = s.marks;
      selected = -1;
      if (s.index !== index) await show(s.index);
    });
  }
  $("undo").onclick = () => undo(history, future);
  $("redo").onclick = () => undo(future, history);
  $("pan").onclick = () => {
    pan = !pan;
    sync();
  };
  $("list").onchange = () => {
    selected = +$("list").value;
    pan = false;
    sync();
  };
  $("remove").onclick = () =>
    single(
      marks[index].filter((_, i) => i !== selected),
      -1,
    );
  $("add").onclick = () => {
    pan = false;
    single(
      [...marks[index], { x: 0.35, y: 0.45, w: 0.3, h: 0.08, color: $("color").value }],
      marks[index].length,
    );
  };
  $("repeat").onclick = () => {
    const m = current();
    commit(
      marks.map((list, i) =>
        i === index || list.some((r) => ["x", "y", "w", "h"].every((k) => r[k] === m[k]))
          ? list
          : [...list, { ...m }],
      ),
      selected,
    );
    say("Check the same relative position on every page, especially different page sizes.", true);
  };
  $("grow").onclick = () => {
    const m = current();
    replace({
      ...m,
      ...P.rect({ x: m.x - 0.005, y: m.y - 0.005 }, { x: m.x + m.w + 0.005, y: m.y + m.h + 0.005 }),
    });
  };
  for (const k of "xywh")
    $(k).onchange = () => {
      const m = current(),
        v = $(k).valueAsNumber / 100;
      if (!m || !Number.isFinite(v)) return sync();
      replace({
        ...m,
        [k]: P.clamp(v, "xy".includes(k) ? 0 : 0.0001, 1 - m[{ x: "w", y: "h", w: "x", h: "y" }[k]]),
      });
    };
  $("color").onchange = () => (current() ? replace({ ...current(), color: $("color").value }) : sync());
  for (const b of root.querySelectorAll("[data-color]")) {
    b.style.background = b.dataset.color;
    b.onclick = () => {
      $("color").value = b.dataset.color;
      $("color").onchange();
    };
  }
  function point(e) {
    const b = layer.getBoundingClientRect();
    return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height };
  }
  layer.onpointerdown = (e) => {
    if (busy || drag || !loaded || e.button !== 0 || !e.isPrimary) return;
    if ((proof || pan) && e.pointerType === "touch") return;
    const a = point(e),
      el = e.target.closest("[data-id]"),
      k = e.target.dataset.corner;
    const id = el ? +el.dataset.id : -1,
      m = marks[index][id];
    layer.focus({ preventScroll: true });
    layer.setPointerCapture(e.pointerId);
    drag = {
      a,
      before: marks,
      id,
      old: selected,
      m,
      pointer: e.pointerId,
      scroll: pan || !!proof,
      startX: e.clientX + stage.scrollLeft,
      startY: e.clientY + stage.scrollTop,
      opposite: k === undefined ? null : { x: m.x + (k & 1 ? 0 : m.w), y: m.y + (k & 2 ? 0 : m.h) },
    };
    if (!drag.scroll) {
      selected = id;
      draw();
    }
  };
  function motion(e) {
    if (drag?.pointer !== e.pointerId) return;
    const { before, a, m, id, opposite, startX, startY, scroll } = drag;
    if (scroll) {
      stage.scrollLeft = startX - e.clientX;
      stage.scrollTop = startY - e.clientY;
      return;
    }
    const p = point(e),
      list = before[index].slice();
    const r =
      m && !opposite
        ? P.move(m, p.x - a.x, p.y - a.y)
        : { ...P.rect(opposite || a, p), color: m?.color || $("color").value };
    if (r.w < 0.0001 || r.h < 0.0001) return;
    selected = id < 0 ? list.length : id;
    list[selected] = r;
    marks = before.slice();
    marks[index] = list;
    draw();
  }
  layer.onpointermove = motion;
  function end(e) {
    if (drag?.pointer !== e.pointerId) return;
    if (e.type === "pointerup" && marks !== drag.before) motion(e);
    if (e.type !== "pointerup" || marks.flat().length > 2000) {
      marks = drag.before;
      selected = drag.old;
      if (e.type === "pointerup") say("Limit of 2,000 covers reached.", true);
    } else if (marks !== drag.before) remember({ marks: drag.before, index });
    drag = null;
    sync();
  }
  layer.onpointerup = layer.onlostpointercapture = layer.onpointercancel = end;
  root.onkeydown = (e) => {
    if (busy || drag || e.target.matches("input,select")) return;
    if (e.key === "Escape" && root.classList.contains("lm-big")) $("expand").click();
    if (proof) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      $(e.shiftKey ? "redo" : "undo").click();
    }
    if (e.key === "Escape") {
      selected = -1;
      pan = false;
      sync();
    }
    if (!current() || e.target !== layer) return;
    if (e.key === "Delete" || e.key === "Backspace") $("remove").click();
    const step = e.shiftKey ? 0.01 : 0.001,
      d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) {
      e.preventDefault();
      replace(P.move(current(), ...d));
    }
  };

  $("pattern").onchange = () => {
    $("query").hidden = $("pattern").value !== "phrase";
  };
  $("pad").oninput = () => {
    $("padval").textContent = $("pad").value + " pt";
  };
  $("scan").onclick = () =>
    task(async () => {
      const mode = $("pattern").value,
        query = $("query").value.trim();
      if (mode === "phrase" && !query) throw Error("Enter a name or phrase first.");
      const next = marks.slice(),
        existing = marks.flat().length;
      let first = -1,
        last = -1,
        added = 0,
        empty = 0;
      for (let i = 0; i < marks.length; i++) {
        if (!$("every").checked && i !== index) continue;
        stop();
        say("Searching page " + (i + 1) + " of " + marks.length + "…");
        const page = await source.getPage(i + 1);
        const viewport = page.getViewport({ scale: 1 }),
          pad = +$("pad").value;
        let hits;
        if (mode === "fields") hits = P.widgets(await page.getAnnotations(), viewport, pad);
        else {
          const { items } = await page.getTextContent();
          if (!items.some((t) => t.str?.trim())) empty++;
          hits = P.find(items, viewport, pdfjs.Util.transform, mode, query, pad);
        }
        page.cleanup();
        const list = marks[i].slice();
        for (const b of hits) {
          if (list.some((r) => r.x <= b.x && r.y <= b.y && r.x + r.w >= b.x + b.w && r.y + r.h >= b.y + b.h))
            continue;
          if (first < 0) {
            first = i;
            last = list.length;
          }
          list.push({ ...b, color: $("color").value });
          if (++added + existing > 2000) throw Error("Too many matches. Try a narrower search.");
        }
        next[i] = list;
      }
      stop();
      if (added) {
        commit(next);
        pan = false;
        if (first !== index) await show(first);
        selected = last;
      }
      say(
        added +
          " covers added. " +
          (empty ? empty + " pages without searchable text. " : "") +
          "Check each match and cover any missed areas manually.",
        true,
      );
    });
  async function build() {
    const dpi = +$("dpi").value,
      encoding = $("encoding").value;
    const output = await PDFLib.PDFDocument.create({ updateMetadata: false });
    const c = document.createElement("canvas");
    let total = 0,
      size = 0,
      verified = null;
    try {
      for (let i = 0; i < marks.length; i++) {
        stop();
        say("Rebuilding page " + (i + 1) + " of " + marks.length + "…");
        const page = await source.getPage(i + 1),
          v = await render(page, c, dpi);
        page.cleanup();
        total += c.width * c.height;
        if (total > 120000000)
          throw Error("Over 120 megapixels total. Reduce resolution or use a shorter PDF.");
        const g = c.getContext("2d");
        g.save();
        g.resetTransform();
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
        for (const r of marks[i]) {
          g.fillStyle = r.color;
          g.fillRect(...P.pixels(r, c.width, c.height));
        }
        g.restore();
        const blob = await new Promise((resolve) => c.toBlob(resolve, "image/" + encoding, 0.94));
        if (!blob || !blob.size || blob.type !== "image/" + encoding)
          throw Error("Page encoding failed. Try lowering resolution.");
        size += blob.size;
        if (size > 100 * 1048576) throw Error("The output is too large. Choose JPEG or reduce resolution.");
        const bytes = await blob.arrayBuffer();
        const image = encoding === "png" ? await output.embedPng(bytes) : await output.embedJpg(bytes);
        output
          .addPage([v.width, v.height])
          .drawImage(image, { x: 0, y: 0, width: v.width, height: v.height });
        await image.embed();
        c.width = 1;
      }
      stop();
      say("Reopening the new PDF and checking each page…");
      const bytes = await output.save({ useObjectStreams: false });
      const file = new Blob([bytes], { type: "application/pdf" });
      verified = await parse(bytes);
      if (
        verified.numPages !== marks.length ||
        (await verified.getAttachments()) ||
        (await verified.getFieldObjects())
      )
        throw Error("Unexpected content in output. Download blocked.");
      for (let i = 1; i <= verified.numPages; i++) {
        stop();
        const p = await verified.getPage(i);
        if ((await p.getTextContent()).items.length || (await p.getAnnotations()).length)
          throw Error("Unexpected text or annotation. Download blocked.");
        p.cleanup();
      }
      stop();
      proof = { reader: verified, file, previous: index };
      checked.clear();
      pan = false;
      zoom = 1;
      $("info").textContent =
        marks.length + " pages · " + dpi + " dpi · " + (file.size / 1048576).toFixed(2) + " MiB";
      $("audit").textContent =
        "Reopened all pages. No selectable text, annotations, form fields or attachments found.";
      await show(0);
      say("Check all pages in this rebuilt copy to unlock the download.");
    } catch (error) {
      verified?.destroy().catch(() => {});
      if (proof) {
        index = proof.previous;
        proof = null;
        await show(index);
      }
      throw error;
    } finally {
      c.width = 1;
    }
  }
  $("build").onclick = $("export").onclick = () => task(build);
  $("confirm").onclick = () =>
    task(async () => {
      if (!proof || !loaded) return;
      checked.add(index);
      const next = marks.findIndex((_, i) => !checked.has(i));
      if (next >= 0) {
        await show(next);
        say("Inspect page " + (index + 1) + " of " + marks.length + ".");
      } else say("All pages checked. Share only the rebuilt copy.");
    });
  $("download").onclick = () => {
    if (!proof || checked.size !== marks.length) return;
    const a = document.createElement("a");
    a.download = "redacted.pdf";
    a.href = URL.createObjectURL(proof.file);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  $("back").onclick = () =>
    task(async () => {
      const old = proof;
      proof = null;
      checked.clear();
      old.reader.destroy().catch(() => {});
      zoom = 1;
      await show(old.previous);
      say("Editing resumed. Rebuild to review the updated document.");
    });
  sync();
  open(null, true);
})();
