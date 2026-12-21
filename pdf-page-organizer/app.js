"use strict";
(() => {
  const P = PageTools,
    $ = (id) => document.getElementById("po-" + id),
    root = document.getElementById("lm");
  const base = new URL("../pdf-compressor/vendor/pdfjs/", document.currentScript.src);
  const make = (tag, s) => {
    const e = document.createElement(tag);
    if (s != null) e.textContent = s;
    return e;
  };
  const text = (id, s) => ($(id).textContent = s);
  const say = (s, error = false) => {
    text("message", s);
    $("message").classList.toggle("warn", error);
  };
  const palette = ["#007457", "#3157b1", "#9b4412", "#854492", "#176981", "#a5294c"];
  let docs = new Map(),
    pages = [],
    ids = new Set(),
    past = [],
    future = [],
    anchor = null,
    serial = 0,
    demo = false,
    busy = false,
    canceled = false,
    drag = null;
  let pdfjs,
    previewIndex = 0,
    previewToken = 0;
  const allIds = (list) => new Set(list.map((p) => p.id));
  const pos = (id) => pages.findIndex((p) => p.id === id);
  const state = () => ({ pages, ids });
  const stopCheck = () => {
    if (canceled) throw Error("Canceled.");
  };
  async function task(fn) {
    if (busy) return;
    busy = true;
    canceled = false;
    function lock(v) {
      $("work").inert = v;
      root.querySelector(".lm-bar").inert = v;
      $("stop").hidden = !v;
    }
    lock(true);
    try {
      await fn();
    } catch (e) {
      say(canceled ? "Canceled." : e.message || "Unable to finish. Try a smaller PDF.", !canceled);
    } finally {
      busy = false;
      lock(false);
    }
  }
  $("stop").onclick = () => {
    canceled = true;
    say("Canceling…");
  };
  function run(action) {
    try {
      action();
    } catch (e) {
      say(e.message, true);
    }
  }
  function dispose(map) {
    for (const { reader } of map.values()) reader.destroy().catch(() => {});
  }
  async function loadSource(file, number) {
    if (!file.size) throw Error("The file is empty.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const lib = window.PDFLib;
    const doc = await lib.PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    P.validate(doc, lib);
    if (doc.getPageCount() > P.limit) throw Error("Use up to 300 pages.");
    if (!pdfjs) {
      const module = await import(new URL("pdf.min.mjs", base).href);
      module.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", base).href;
      pdfjs = module;
    }
    const task = pdfjs.getDocument({
      data: bytes.slice(),
      isEvalSupported: false,
      cMapPacked: true,
      cMapUrl: new URL("cmaps/", base).href,
      standardFontDataUrl: new URL("standard_fonts/", base).href,
      wasmUrl: new URL("wasm/", base).href,
    });
    try {
      const reader = await task.promise;
      if (reader.numPages !== doc.getPageCount()) throw Error("The page count could not be verified.");
      return {
        doc,
        reader,
        name: file.name,
        bytes: file.size,
        label: String.fromCharCode(65 + number),
        color: palette[number % palette.length],
      };
    } catch (e) {
      await task.destroy();
      throw e;
    }
  }
  async function add(files, sample = false) {
    if (!files.length) return;
    if (!window.PDFLib) throw Error("The PDF editor could not load. Reload this page.");
    const replace = demo || sample,
      previous = replace ? [] : [...docs.values()];
    if (files.length + previous.length > 20)
      throw Error("Use up to 20 PDFs. Clear to start another project.");
    if (files.reduce((n, f) => n + f.size, 0) + previous.reduce((n, d) => n + d.bytes, 0) > 80 * 1048576)
      throw Error("Use up to 80 MiB in total.");
    let count = previous.reduce((n, d) => n + d.reader.numPages, 0);
    const fresh = new Map(),
      extra = [];
    try {
      for (const [i, f] of files.entries()) {
        stopCheck();
        say("Reading " + (i + 1) + " of " + files.length + " · " + f.name);
        let entry;
        try {
          entry = await loadSource(f, previous.length + i);
        } catch (e) {
          throw Error(
            f.name +
              " · " +
              (/encrypt|password/i.test(e.message)
                ? "Encrypted PDFs are unsupported."
                : /static copy|Certified|300 pages/.test(e.message)
                  ? e.message
                  : "Could not read this PDF. Try an ordinary, unprotected PDF.") +
              " No files added.",
          );
        }
        const source = ++serial;
        fresh.set(source, entry);
        count += entry.reader.numPages;
        if (count > 300 || extra.length + entry.reader.numPages + (replace ? 0 : pages.length) > 300)
          throw Error("Limit of 300 pages exceeded. No files added.");
        for (let n = 1; n <= entry.reader.numPages; n++)
          extra.push({ source, id: ++serial, number: n, turn: 0 });
      }
      stopCheck();
    } catch (e) {
      dispose(fresh);
      throw e;
    }
    if (replace) {
      dispose(docs);
      docs.clear();
      pages = [];
    }
    fresh.forEach((v, k) => docs.set(k, v));
    pages = pages.concat(extra);
    past = [];
    future = [];
    ids = new Set();
    anchor = null;
    demo = sample;
    $("format").value = "all";
    $("range").value = "";
    $("groups").value = "";
    redraw();
    say(
      sample
        ? "Example · Two sample PDFs. Add your files to replace them."
        : extra.length +
            (extra.length === 1 ? " page" : " pages") +
            " added. Check the order before downloading.",
    );
  }
  function clear() {
    dispose(docs);
    docs.clear();
    pages = [];
    ids = new Set();
    past = [];
    future = [];
    anchor = null;
    demo = false;
    $("range").value = $("groups").value = "";
    $("name").value = "organized";
    $("format").value = "all";
    $("fixed").value = "1";
    redraw();
    say("Add PDFs or drop them here.");
  }
  function commit(next, selection, notice) {
    if (next.length > P.limit) throw Error("Keep the layout within 300 pages.");
    if (!next.length) throw Error("Keep at least one page or use Clear.");
    past.push(state());
    if (past.length > 50) past.shift();
    future = [];
    pages = next;
    ids = selection;
    anchor = null;
    redraw();
    say(notice + " Undo is available.");
  }
  function history(from, to) {
    if (!from.length) return;
    to.push(state());
    ({ pages, ids } = from.pop());
    anchor = null;
    redraw();
    say("Layout restored.");
  }
  function grouped() {
    const mode = $("format").value;
    return P.parts(pages, mode, mode === "fixed" ? $("fixed").value : $("groups").value, ids);
  }
  function plan() {
    const mode = $("format").value,
      zip = ["fixed", "ranges"].includes(mode);
    $("fixed-row").hidden = mode !== "fixed";
    $("groups-row").hidden = mode !== "ranges";
    for (const k of ["save", "download"]) text(k, zip ? "Download ZIP" : "Download PDF");
    let error = false;
    try {
      const groups = grouped(),
        n = groups.reduce((s, g) => s + g.length, 0);
      text(
        "plan",
        groups.length +
          " PDF" +
          (groups.length === 1 ? "" : "s") +
          " · " +
          n +
          (n === 1 ? " page" : " pages"),
      );
    } catch (e) {
      error = true;
      text("plan", e.message);
    }
    $("plan").classList.toggle("warn", error && pages.length > 0);
    $("save").disabled = $("download").disabled = error;
  }
  function sync() {
    text("count", ids.size + " selected");
    text(
      "summary",
      docs.size +
        (docs.size === 1 ? " file · " : " files · ") +
        pages.length +
        (pages.length === 1 ? " page" : " pages"),
    );
    for (const k of ["ccw", "cw", "remove", "none", "first", "last", "move"]) $(k).disabled = !ids.size;
    $("copy").disabled = !ids.size || pages.length + ids.size > 300;
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    $("demo").disabled = docs.size > 0 && !demo;
    $("clear").disabled = !docs.size;
    $("dest").max = pages.length - ids.size + 1;
    for (const k of ["odd", "even", "select", "keep", "all", "invert", "reverse"])
      $(k).disabled = !pages.length;
    $("weave").disabled = new Set(pages.map((p) => p.source)).size !== 2;
    for (const el of $("grid").children) {
      const selected = ids.has(+el.dataset.id);
      el.firstChild.setAttribute("aria-pressed", selected);
      el.querySelector(".po-tick").textContent = selected ? "✓" : "";
    }
    plan();
  }
  function choose(set) {
    ids = set;
    anchor = null;
    sync();
  }
  function toggle(id, range) {
    const next = new Set(ids);
    if (range && anchor != null && pos(anchor) >= 0) {
      const a = pos(anchor),
        b = pos(id);
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) next.add(pages[i].id);
    } else {
      if (next.has(id)) next.delete(id);
      else next.add(id);
      anchor = id;
    }
    ids = next;
    sync();
  }
  function marks() {
    for (const card of $("grid").children) card.classList.remove("before", "after");
  }
  function card(p, i) {
    const d = docs.get(p.source),
      el = make("div"),
      tile = make("button"),
      tick = make("span"),
      sheet = make("span"),
      caption = make("span"),
      dot = make("i"),
      view = make("button");
    const title = d.name + " · page " + p.number;
    el.className = "po-card";
    el.dataset.id = p.id;
    el.style.setProperty("--file", d.color);
    tile.className = "po-tile";
    sheet.className = "po-sheet";
    tick.className = "po-tick";
    dot.className = "po-dot";
    tile.draggable = true;
    tile.title = title;
    tile.setAttribute("aria-label", "Position " + (i + 1) + ", " + title);
    caption.append(make("b", i + 1), dot, d.label + " · " + p.number);
    tile.append(sheet, tick, caption);
    view.className = "po-preview-btn";
    view.title = "Preview";
    view.setAttribute("aria-label", "Preview position " + (i + 1));
    view.innerHTML =
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6M10 7v6"/></svg>';
    el.append(tile, view);
    tile.onclick = (e) => toggle(p.id, e.shiftKey);
    view.onclick = () => preview(i);
    tile.ondragstart = (e) => {
      if (!ids.has(p.id)) choose(new Set([p.id]));
      drag = p.id;
      e.dataTransfer.setData("text/plain", "page " + (i + 1));
      e.dataTransfer.effectAllowed = "move";
    };
    const after = (e) => {
      const r = el.getBoundingClientRect();
      return e.clientX > r.left + r.width / 2;
    };
    el.ondragover = (e) => {
      if (!drag) return;
      e.preventDefault();
      marks();
      el.classList.add(after(e) ? "after" : "before");
    };
    el.ondrop = (e) => {
      if (!drag) return;
      e.preventDefault();
      e.stopPropagation();
      marks();
      drag = null;
      if (ids.has(p.id)) return;
      commit(P.drop(pages, ids, i + Number(after(e))), ids, "Moved selection.");
    };
    tile.ondragend = () => {
      drag = null;
      marks();
    };
    observer.observe(el);
    return el;
  }
  function redraw() {
    observer.disconnect();
    queue.clear();
    drag = null;
    $("grid").replaceChildren(...pages.map(card));
    $("empty").hidden = !!pages.length;
    $("sources").hidden = !pages.length;
    const tags = [];
    for (const [k, d] of docs) {
      const group = pages.filter((p) => p.source === k);
      if (!group.length) continue;
      const b = make("button"),
        dot = make("i");
      dot.className = "po-dot";
      dot.style.setProperty("--file", d.color);
      b.append(dot, make("span", d.label + " · " + d.name), String(group.length));
      b.title = "Select all pages from " + d.name;
      b.onclick = () => choose(allIds(group));
      tags.push(b);
    }
    $("sources").replaceChildren(...tags);
    sync();
  }
  async function example() {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const files = [];
    const palette = [
      rgb(0.02, 0.38, 0.32),
      rgb(0.16, 0.29, 0.54),
      rgb(0.74, 0.31, 0.12),
      rgb(0.11, 0.34, 0.43),
    ];
    const topics = [
      [
        "Field guide",
        "Riverside weekend",
        "A two-day walking itinerary",
        [
          "Meet at the old station",
          "Follow the river north",
          "Stop at the ferry terminal",
          "Return by the market road",
        ],
      ],
      [
        "Day one",
        "The river walk",
        "Saturday   /   8 km",
        [
          "09:00   Station square",
          "10:30   Riverside gardens",
          "12:00   Lunch at the pier",
          "15:00   Old town museum",
        ],
      ],
      [
        "Day two",
        "The hill route",
        "Sunday   /   6 km",
        [
          "08:00   Walk to the ridge",
          "10:00   Viewpoint stop",
          "11:00   Botanical gardens",
          "14:00   Train home",
        ],
      ],
      [
        "Packing",
        "What to bring",
        "Keep the day pack light",
        ["Walking shoes", "Water bottle and snacks", "A light jacket", "Camera and spare battery"],
      ],
      [
        "Travel",
        "Connections",
        "Tickets and departure times",
        [
          "08:00   Central Station",
          "08:45   Riverside Station",
          "14:00   North Terminal",
          "14:50   Central Station",
        ],
      ],
      [
        "Budget",
        "Trip expenses",
        "Estimated costs per person",
        [
          "Train tickets                   48",
          "Lunch and coffee            26",
          "Ferry crossing                 12",
          "Museum entry                 15",
        ],
      ],
    ];
    for (const [start, end, name] of [
      [0, 4, "Weekend guide.pdf"],
      [4, 6, "Travel details.pdf"],
    ]) {
      const doc = await PDFDocument.create(),
        font = await doc.embedFont(StandardFonts.Helvetica),
        bold = await doc.embedFont(StandardFonts.HelveticaBold);
      for (let i = start; i < end; i++) {
        const p = doc.addPage([440, 596]),
          color = palette[i % 4],
          white = rgb(1, 1, 1),
          ink = rgb(0.07, 0.17, 0.24);
        const rect = (x, y, width, height, color) => p.drawRectangle({ x, y, width, height, color });
        const write = (s, x, y, size, c = ink, f = font) => p.drawText(s, { x, y, size, color: c, font: f });
        const [label, title, note, lines] = topics[i];
        rect(0, 590, 440, 6, color);
        write("NORTH    /    " + label.toUpperCase(), 30, 546, 14, color, bold);
        write("0" + (i + 1), 378, 546, 16, color, bold);
        write(title, 30, 481, 34, ink, bold);
        write(note, 30, 449, 17);
        rect(30, 284, 380, 135, color);
        if (i === 0 || i === 2) {
          p.drawCircle({ x: 302, y: 378, size: 24, color: rgb(0.98, 0.8, 0.39) });
          p.drawSvgPath("M0 0 L120 -96 L206 -34 L254 -65 L380 0 Z", {
            x: 30,
            y: 284,
            color: rgb(0.52, 0.78, 0.73),
          });
          p.drawSvgPath("M0 0 L78 -35 L169 -14 L268 -45 L380 -14 L380 0 Z", { x: 30, y: 284, color: ink });
        } else if (i === 1 || i === 4) {
          for (let j = 0; j < 4; j++) {
            const point = (k) => ({ x: 66 + k * 102, y: 330 + [0, 46, -9, 33][k] });
            if (j < 3) p.drawLine({ start: point(j), end: point(j + 1), thickness: 4, color: white });
            p.drawCircle({ ...point(j), size: 9, color: white });
          }
        } else {
          for (let j = 0; j < 6; j++) rect(58 + 56 * j, 305, 34, [52, 86, 63, 36, 74, 96][j], white);
        }
        lines.forEach((s, k) => {
          const y = 225 - 43 * k;
          rect(30, y, 8, 8, color);
          write(s, 55, y - 2, 17);
          rect(30, y - 18, 380, 1, rgb(0.79, 0.84, 0.86));
        });
        write("WEEKEND SERIES     /     SAMPLE", 30, 27, 11, color, bold);
      }
      files.push(new File([await doc.save()], name, { type: "application/pdf" }));
    }
    return files;
  }
  const queue = new Set();
  let rendering = false;
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (!entry.isIntersecting || !el.isConnected) queue.delete(el);
        else if (!el.querySelector("img")) queue.add(el);
      }
      pump();
    },
    { root: $("board"), rootMargin: "260px" },
  );
  async function draw(p, max) {
    const d = docs.get(p.source);
    // This PDF.js version shares a page count across readers. Restore it before the synchronous bounds check.
    pdfjs.PagesMapper.instance.pagesNumber = d.reader.numPages;
    const pg = await d.reader.getPage(p.number),
      rotation = P.angle(pg.rotate + p.turn);
    const v = pg.getViewport({ scale: 1, rotation });
    if (!Number.isFinite(v.width + v.height) || Math.min(v.width, v.height) <= 0)
      throw Error("Invalid page size");
    const viewport = pg.getViewport({ scale: max / Math.max(v.width, v.height), rotation });
    const c = make("canvas");
    c.width = Math.ceil(viewport.width);
    c.height = Math.ceil(viewport.height);
    await pg.render({ canvasContext: c.getContext("2d"), viewport }).promise;
    return c;
  }
  async function pump() {
    if (rendering) return;
    rendering = true;
    try {
      while (queue.size) {
        const el = queue.values().next().value;
        queue.delete(el);
        if (!el.isConnected) continue;
        const p = pages[pos(+el.dataset.id)],
          sheet = el.querySelector(".po-sheet");
        try {
          const c = await draw(p, 440);
          if (!el.isConnected) continue;
          const im = make("img");
          im.src = c.toDataURL("image/jpeg", 0.9);
          im.alt = "";
          im.draggable = false;
          sheet.replaceChildren(im);
          c.width = c.height = 1;
        } catch {
          sheet.textContent = "No preview";
        }
      }
    } finally {
      rendering = false;
    }
  }
  async function preview(i) {
    if (!pages[i]) return;
    previewIndex = i;
    const token = ++previewToken,
      p = pages[i],
      d = docs.get(p.source);
    text("caption", i + 1 + " of " + pages.length + " · " + d.name + " · p. " + p.number);
    $("next").disabled = i === pages.length - 1;
    $("prev").disabled = !i;
    text("preview", "Rendering…");
    if (!$("dialog").open) $("dialog").showModal();
    try {
      const c = await draw(p, 1800);
      if (token === previewToken) $("preview").replaceChildren(c);
    } catch {
      if (token === previewToken) text("preview", "Preview unavailable. Check this source in a PDF viewer.");
    }
  }
  $("next").onclick = () => preview(previewIndex + 1);
  $("prev").onclick = () => preview(previewIndex - 1);
  $("close").onclick = () => $("dialog").close();
  $("dialog").onclose = () => {
    previewToken++;
    $("preview").replaceChildren();
  };
  $("dialog").onclick = (e) => {
    if (e.target === $("dialog")) $("dialog").close();
  };
  $("dialog").onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      preview(previewIndex + (e.key === "ArrowLeft" ? -1 : 1));
    }
  };
  $("size").oninput = () => $("grid").style.setProperty("--size", $("size").value + "px");
  $("open").onclick = $("empty").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    task(() => add(files));
  };
  $("demo").onclick = () =>
    task(async () => {
      say("Preparing sample PDFs…");
      await add(await example(), true);
    });
  $("clear").onclick = clear;
  root.ondragover = (e) => {
    e.preventDefault();
    if (!drag) root.classList.add("lm-drop");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("lm-drop");
  };
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    const files = [...e.dataTransfer.files];
    if (files.length) task(() => add(files));
  };
  $("undo").onclick = () => history(past, future);
  $("redo").onclick = () => history(future, past);
  $("all").onclick = () => choose(allIds(pages));
  $("none").onclick = () => choose(new Set());
  $("invert").onclick = () => choose(allIds(pages.filter((p) => !ids.has(p.id))));
  $("odd").onclick = () => choose(allIds(pages.filter((_, i) => i % 2 === 0)));
  $("even").onclick = () => choose(allIds(pages.filter((_, i) => i % 2 === 1)));
  $("select").onclick = () =>
    run(() => choose(new Set(P.range($("range").value, pages.length).map((i) => pages[i].id))));
  $("keep").onclick = () =>
    run(() => {
      const next = P.range($("range").value, pages.length).map((i) => ({ ...pages[i], id: ++serial }));
      commit(next, new Set(), "Applied the requested page order.");
    });
  $("reverse").onclick = () => commit([...pages].reverse(), ids, "Reversed the layout.");
  $("remove").onclick = () =>
    run(() =>
      commit(
        pages.filter((p) => !ids.has(p.id)),
        new Set(),
        "Removed selection.",
      ),
    );
  $("copy").onclick = () => {
    const copies = [];
    const next = pages.flatMap((p) => {
      if (!ids.has(p.id)) return [p];
      const other = { ...p, id: ++serial };
      copies.push(other);
      return [p, other];
    });
    commit(next, allIds(copies), "Placed each duplicate after its original.");
  };
  for (const k of ["ccw", "cw"])
    $(k).onclick = () =>
      commit(
        pages.map((p) => (ids.has(p.id) ? { ...p, turn: P.angle(p.turn + (k === "cw" ? 90 : -90)) } : p)),
        ids,
        "Rotated selection.",
      );
  for (const k of ["first", "last", "move"])
    $(k).onclick = () =>
      run(() => {
        const dest = k === "first" ? 0 : k === "last" ? pages.length - ids.size : $("dest").valueAsNumber - 1;
        commit(P.move(pages, ids, dest), ids, "Moved selection.");
      });
  $("weave").onclick = () =>
    run(() => commit(P.duplex(pages, $("flip").checked), new Set(), "Interleaved both stacks."));
  for (const k of ["format", "fixed", "groups"]) $(k).oninput = plan;
  async function download() {
    const batches = grouped(),
      zip = ["fixed", "ranges"].includes($("format").value);
    const stem =
      Array.from(
        $("name")
          .value.trim()
          .replace(/\.(pdf|zip)$/i, "")
          .replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, "_"),
      )
        .slice(0, 70)
        .join("") || "organized";
    let total = 0,
      blob;
    const chunks = [];
    let done = false,
      problem;
    const archive = zip
      ? new fflate.Zip((err, chunk, last) => {
          if (err) problem = err;
          else chunks.push(new Blob([chunk]));
          if (last) done = true;
        })
      : null;
    try {
      for (const [i, group] of batches.entries()) {
        stopCheck();
        say("Preparing PDF " + (i + 1) + " of " + batches.length + "…");
        await new Promise((resolve) => setTimeout(resolve, 0));
        const data = await P.build(group, docs, PDFLib);
        stopCheck();
        total += data.length;
        if (total > 120 * 1048576) throw Error("Output exceeds 120 MiB. Export fewer pages at a time.");
        if (zip) {
          const entry = new fflate.ZipPassThrough(stem + "-" + String(i + 1).padStart(3, "0") + ".pdf");
          archive.add(entry);
          entry.push(data, true);
          if (problem) throw problem;
        } else blob = new Blob([data], { type: "application/pdf" });
      }
      if (zip) {
        archive.end();
        if (!done || problem) throw problem || Error("Unable to finish ZIP.");
        blob = new Blob(chunks, { type: "application/zip" });
      }
      stopCheck();
      const link = make("a"),
        url = URL.createObjectURL(blob);
      link.href = url;
      link.download = stem + (zip ? ".zip" : ".pdf");
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      say(
        "Prepared " +
          link.download +
          " · " +
          Math.ceil(blob.size / 1024) +
          " KiB. Check the pages before sharing.",
      );
    } finally {
      if (archive && !done) archive.terminate();
    }
  }
  $("save").onclick = $("download").onclick = () => task(download);
  clear();
  if (window.PDFLib) $("demo").click();
  else say("PDF library unavailable. Reload to try again.", true);
})();
