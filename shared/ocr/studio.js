(() => {
  "use strict";
  const box = document.getElementById("ot"),
    pdf = box.dataset.tool === "pdf",
    base = new URL("./", document.currentScript.src).href,
    root = new URL("../../", base).href;
  const E = textEngine(),
    $ = (id) => box.querySelector("#ot-" + id),
    all = (q) => box.querySelectorAll(q);
  const put = (id, text) => ($(id).textContent = text);
  const make = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const option = (text, value) => new Option(text, value);
  const info = (s, bad = false) => {
    put("status", s);
    $("status").classList.toggle("error", bad);
  };
  const safe =
    (fn) =>
    async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        info(e?.message || "The operation failed. Try a smaller file.", true);
      }
    };
  const action = (id, fn) => {
    if ($(id)) $(id).onclick = safe(fn);
  };
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };
  const context = (c) => c.getContext("2d", { willReadFrequently: true });
  const langs = {
    eng: "English",
    ben: "Bengali",
    hin: "Hindi",
    urd: "Urdu",
    ara: "Arabic",
    fra: "French",
    deu: "German",
    spa: "Spanish",
    por: "Portuguese",
    rus: "Russian",
    jpn: "Japanese",
    chi_sim: "Chinese (Simplified)",
  };
  const orders = { auto: "Automatic", visual: "Rows & tabs", columns: "Two columns", stream: "File order" };
  const defaults = () => ({
    angle: 0,
    resolution: pdf ? 0 : 1,
    filter: "original",
    threshold: 140,
    invert: false,
    turn: 0,
    crop: null,
  });
  const row = (n, name) => ({
    n,
    name,
    versions: [],
    active: 0,
    image: defaults(),
    needs: true,
    error: "",
    order: "auto",
    native: null,
  });
  const reading = (name, text, other = {}) => ({ name, original: text, text, words: [], ...other });
  let rows = [],
    index = 0,
    doc = null,
    sourceName = "",
    total = 0,
    manifest = {},
    library,
    busy = false,
    stopped = false,
    loading = null,
    waitPassword,
    dirty = false,
    runLabel = "",
    abort;
  let history = [],
    future = [],
    typing,
    view = "both",
    prevKey = "",
    lastSearch = "";
  const active = () => rows[index];
  const result = (r) => r?.versions[r.active];
  const settings = () => [...new Set([$("language").value, $("second").value].filter(Boolean))];
  const tiers = () => ($("tier").value === "both" ? ["fast", "best"] : [$("tier").value]);
  const model = new PhotoZoneReader(base, (status, p) => {
    if (!busy || stopped) return;
    const label = {
      "loading tesseract core": "Loading runtime",
      "loading language traineddata": "Loading language",
      "initializing api": "Starting engine",
      "recognizing text": "Reading text",
    };
    info(
      runLabel +
        " · " +
        (label[status] || status) +
        (Number.isFinite(p) ? " " + Math.round(p * 100) + "%" : ""),
    );
  });
  const documents = new DocumentReader(base, (label) => {
    if (busy && !stopped) info(runLabel + " · " + label);
  });
  function check() {
    if (stopped) throw Error("Canceled. Finished readings are still available.");
  }
  const selected = (spec) => {
    const numbers = E.pages(spec, total),
      list = rows.filter((r) => numbers.includes(r.n));
    if (list.length !== numbers.length)
      throw Error("Some pages are not loaded. Enter a range within the open pages.");
    return list;
  };
  function needs(r) {
    return r.needs && !r.versions.some((v) => v.model && v.text.trim());
  }
  function weak(r) {
    const v = result(r);
    return v?.words.filter((w) => w.confidence < +$("limit").value) || [];
  }
  function stale(r) {
    const v = result(r);
    return v?.settings && JSON.stringify(v.settings) !== JSON.stringify(r.image);
  }
  function review(r) {
    return (
      needs(r) ||
      !!r.error ||
      stale(r) ||
      !!weak(r).length ||
      !!compare(r).length ||
      !result(r)?.text.trim() ||
      !!(r.sparse && result(r)?.native)
    );
  }
  function type(r) {
    if (r.error) return "Check page";
    if (stale(r)) return "Image changed";
    const v = result(r);
    if (!v?.text.trim()) return "Unread";
    return v.model
      ? v.name + " · " + v.confidence + "%"
      : v.native
        ? r.sparse
          ? "Mixed · review"
          : "PDF text"
        : "Edited";
  }
  function resetEdit() {
    history = [];
    future = [];
    typing = null;
    dirty = false;
  }
  function track(changes, group = false) {
    if (!changes.length) return;
    if (!group || typing !== changes[0][0]) {
      history.push(changes.map(([v]) => [v, v.text]));
      if (history.length > 40) history.shift();
    }
    typing = group ? changes[0][0] : null;
    for (const [v, text] of changes) v.text = text;
    future = [];
    dirty = true;
  }
  function step(from, to) {
    if (!from.length) return;
    typing = null;
    const edits = from.pop();
    to.push(edits.map(([v]) => [v, v.text]));
    for (const [v, t] of edits) v.text = t;
    const r = rows.find((x) => x.versions.includes(edits[0][0]));
    if (r && edits.length === 1) {
      r.active = r.versions.indexOf(edits[0][0]);
      go(rows.indexOf(r));
    } else update();
    info("Updated " + edits.length + " reading" + (edits.length === 1 ? "" : "s") + ".");
  }
  function modelSize() {
    const keys = settings();
    const english = keys.length === 1 && keys[0] === "eng";
    const docOption = $("tier").querySelector('[value="document"]');
    docOption.disabled = !english;
    if (!english && $("tier").value === "document") $("tier").value = "best";
    const isDoc = $("tier").value === "document";
    $("psm").parentElement.hidden = isDoc;
    $("structure").hidden = !isDoc;
    if (isDoc) {
      put(
        "bytes",
        "Finds printed lines before reading them. English only. First use downloads 12.68 MB of models and an 11.29 MB runtime.",
      );
      return;
    }
    let bytes = 0;
    for (const lang of keys) for (const tier of tiers()) bytes += manifest[lang]?.[tier]?.bytes || 0;
    const mb = (n) => (n / 1e6).toFixed(2) + " MB";
    const text = bytes
      ? keys
          .map(
            (lang) =>
              langs[lang] +
              " " +
              tiers()
                .map((t) => mb(manifest[lang][t].bytes))
                .join(" + "),
          )
          .join(" · ") + ". "
      : "";
    put(
      "bytes",
      text +
        (bytes
          ? "First use up to " + mb(bytes + 4070000) + " including runtime."
          : "Runtime and selected weights download on demand.") +
        (keys.length > 1 ? " For mixed scripts, try Best and verify numbers." : ""),
    );
  }
  function allow() {
    const r = active(),
      has = !!r;
    for (const el of all("button,select,textarea,input")) el.disabled = busy || !has;
    $("stop").disabled = false;
    if (waitPassword) for (const id of ["password", "unlock", "skip"]) $(id).disabled = false;
    if (busy) return;
    for (const id of ["open", "demo", "file", "openrange", "expand", "release"])
      if ($(id)) $(id).disabled = false;
    if (!r) return;
    $("prev").disabled = index === 0;
    $("next").disabled = index === rows.length - 1;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("whole").disabled = !r.image.crop;
    $("version").disabled = r.versions.length < 2;
    if (pdf) $("order").disabled = !r.native;
    $("unread").disabled = !rows.some((x) => !result(x).text.trim());
    $("review").disabled = !rows.some(review);
    $("copy").disabled = !result(r).text;
    const empty = !rows.some((x) => result(x).text.trim());
    for (const key of ["download", "copyAll", "save", "copyRange", "cloud"])
      if ($(key)) $(key).disabled = empty;
  }
  function lock(v, cancel = true) {
    busy = v;
    box.setAttribute("aria-busy", String(v));
    $("stop").hidden = !v || !cancel;
    $("meter").hidden = !v;
    if (v) {
      typing = null;
      drag = null;
      abort = new AbortController();
      stopped = false;
      $("meter").removeAttribute("value");
    } else {
      abort = null;
      stopped = false;
    }
    allow();
  }
  function progress(i, n, text) {
    $("meter").max = n;
    $("meter").value = i;
    info(text + " · " + i + " / " + n);
  }
  function closePassword() {
    $("password").value = "";
    $("passwordBox").hidden = true;
    waitPassword = null;
  }
  function cancel() {
    stopped = true;
    abort?.abort();
    model.release();
    documents.release();
    if (loading) {
      loading.destroy().catch(() => {});
      loading = null;
    }
    closePassword();
    info("Stopping…");
  }
  action("unlock", () => {
    if (!$("password").value || !waitPassword) return;
    const password = $("password").value,
      resolve = waitPassword;
    closePassword();
    resolve(password);
    info("Opening the document…");
  });
  $("password").onkeydown = (e) => {
    if (e.key === "Enter") $("unlock").click();
  };
  action("skip", cancel);
  action("stop", cancel);
  async function getPDF(file, numbers) {
    const path = root + "pdf-to-image/vendor/pdfjs/";
    library ??= await import(path + "pdf.min.mjs");
    library.GlobalWorkerOptions.workerSrc = path + "pdf.worker.min.mjs";
    const data = new Uint8Array(await file.arrayBuffer());
    check();
    const task = (loading = library.getDocument({
      data,
      isEvalSupported: false,
      enableXfa: false,
      cMapUrl: path + "cmaps/",
      cMapPacked: true,
      standardFontDataUrl: path + "standard_fonts/",
      wasmUrl: path + "wasm/",
    }));
    let documentPDF;
    try {
      const denied = new Promise((_, reject) =>
        abort.signal.addEventListener("abort", () => reject(Error("Canceled.")), { once: true }),
      );
      task.onPassword = (fn, reason) => {
        if (stopped) return;
        waitPassword = fn;
        $("passwordBox").hidden = false;
        allow();
        info(
          reason === 2 ? "Incorrect password. Try again." : "Enter the PDF opening password.",
          reason === 2,
        );
        $("password").focus();
      };
      documentPDF = await Promise.race([task.promise, denied]);
      const count = documentPDF.numPages;
      const list = E.pages(numbers, count);
      if (list.length > 250)
        throw Error(
          "This selection has " +
            list.length +
            " pages. Set Pages to a range of up to 250 and open it again.",
        );
      const items = [];
      for (const n of list) {
        check();
        progress(items.length, list.length, "Reading embedded text");
        const r = row(n, "Page " + n);
        let page;
        try {
          page = await documentPDF.getPage(n);
          const content = await page.getTextContent();
          const native = E.extract(content.items, page.getViewport({ scale: 1 }));
          r.native = native;
          r.needs = native.needs;
          r.versions.push(reading("PDF · Automatic", native.auto, { native: true, order: "auto" }));
          if (native.auto.trim() && native.auto.length < 350) {
            const list = await page.getOperatorList();
            r.sparse = list.fnArray.some(
              (id, i) =>
                (id === library.OPS.paintImageXObject &&
                  (list.argsArray[i]?.[1] || 0) * (list.argsArray[i]?.[2] || 0) > 30000) ||
                id === library.OPS.paintInlineImageXObject,
            );
            if (r.sparse && native.auto.length < 90) r.needs = true;
          }
        } catch (e) {
          r.error = "Could not read the text layer. Check the page or try OCR.";
        } finally {
          page?.cleanup();
        }
        if (!r.versions.length) r.versions.push(reading("Manual", ""));
        items.push(r);
      }
      check();
      return { items, doc: documentPDF, count };
    } catch (e) {
      await task.destroy().catch(() => {});
      throw e;
    } finally {
      loading = null;
      closePassword();
    }
  }
  async function fromImages(files) {
    const items = [],
      failed = [];
    for (const file of files) {
      check();
      let bmp;
      try {
        const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        if (!(
          (b[0] === 255 && b[1] === 216) ||
          (b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71) ||
          String.fromCharCode(...b.slice(8, 12)) === "WEBP" ||
          (b[0] === 66 && b[1] === 77)
        ))
          throw Error("Unsupported format");
        bmp = await createImageBitmap(file);
        if (bmp.width * bmp.height > 40000000 || Math.max(bmp.width, bmp.height) > 16000)
          throw Error("Over 40 MP or 16,000 px");
        const r = row(items.length + 1, file.name);
        r.file = file;
        r.versions.push(reading("Manual", ""));
        items.push(r);
      } catch (e) {
        failed.push(file.name + " · " + e.message);
      } finally {
        bmp?.close();
      }
    }
    if (!items.length) throw Error(failed[0] || "Choose an image.");
    return { items, count: items.length, failed };
  }
  const mayReplace = () =>
    !dirty || confirm("Replace this document? Download your results first to keep them.");
  async function load(input) {
    if (busy || !mayReplace()) return;
    const isDemo = !input;
    if (
      input &&
      (!input.length || input.length > (pdf ? 1 : 40) || input.reduce((v, f) => v + f.size, 0) > 120e6)
    )
      throw Error("Choose " + (pdf ? "one PDF" : "1–40 images") + " up to 120 MB in total.");
    lock(true);
    info("Opening " + (isDemo ? "the example" : "your selection") + "…");
    try {
      if (isDemo) {
        const name = pdf ? "sample.pdf" : "sample.png";
        const response = await fetch(base + name, { signal: abort.signal });
        if (!response.ok) throw Error("Example unavailable. Choose a local file.");
        input = [new File([await response.blob()], name, { type: pdf ? "application/pdf" : "image/png" })];
      }
      const next = pdf ? await getPDF(input[0], isDemo ? "" : $("openrange").value) : await fromImages(input);
      if (!pdf && isDemo) {
        const data = await (await fetch(base + "sample.json", { signal: abort.signal })).json();
        const r = next.items[0];
        r.versions = [
          reading("Sample · Fast", data.text, {
            model: "fast",
            languages: ["eng"],
            confidence: data.confidence,
            words: data.words,
            settings: structuredClone(r.image),
          }),
        ];
      }
      check();
      invalidate();
      doc?.destroy().catch(() => {});
      doc = next.doc;
      rows = next.items;
      total = next.count;
      index = 0;
      sourceName = input[0].name;
      put(
        "filename",
        (isDemo ? "Example · " : "") + sourceName + (input.length > 1 ? " + " + (input.length - 1) : ""),
      );
      resetEdit();
      $("page").replaceChildren(...rows.map((r, i) => option(r.name, i)));
      $("scope").value = pdf && rows.some(needs) ? "pending" : pdf ? "current" : "all";
      $("saveScope").value = "all";
      $("runrange").hidden = $("saverange").hidden = true;
      $("pages").value = $("range").value = "";
      setTab("read");
      setView("both");
      if (next.failed?.length) info(next.failed.length + " skipped. " + next.failed[0], true);
      else
        info(
          pdf
            ? rows.filter((r) => !needs(r)).length +
                " pages read directly · " +
                rows.filter(needs).length +
                " flagged for OCR. Review mixed pages."
            : isDemo
              ? "Sample reading prepared with Fast English. Run OCR to compare a model."
              : "Choose a language and Run OCR. Images stay on this device.",
        );
    } catch (e) {
      info(stopped ? "Opening canceled." : e.message || "Cannot read the document.", !stopped);
    } finally {
      lock(false);
      go(index);
    }
  }
  let currentCanvas = null,
    serial = 0,
    drag,
    selecting = false,
    zoom = 1,
    x = 0.5,
    y = 0.5,
    drawId,
    angleTimer,
    spot;
  let renderQueue = Promise.resolve();
  function invalidate() {
    serial++;
    currentCanvas = null;
    prevKey = "";
    spot = null;
    drag = null;
    clearTimeout(angleTimer);
    fit();
  }
  function fit() {
    zoom = 1;
    x = y = 0.5;
    schedule();
  }
  // A scan in a PDF may already contain all available pixels. Rendering it
  // at an unrelated DPI can blur tiny type and introduce edge artifacts.
  async function scanSize(page, w, h) {
    const O = library.OPS,
      ops = await page.getOperatorList();
    let size;
    for (let i = 0; i < ops.fnArray.length; i++) {
      const op = ops.fnArray[i];
      if (op === O.paintImageXObject || op === O.paintInlineImageXObject) {
        if (size) return null;
        const args = ops.argsArray[i];
        const iw = op === O.paintImageXObject ? args[1] : args[0]?.width;
        const ih = op === O.paintImageXObject ? args[2] : args[0]?.height;
        if (!iw || !ih || Math.max(iw, ih) < 800 || Math.abs(((iw / ih) * h) / w - 1) > 0.012) return null;
        size = [iw, ih];
      } else if (
        ![
          O.save,
          O.restore,
          O.transform,
          O.dependency,
          O.beginMarkedContent,
          O.beginMarkedContentProps,
          O.endMarkedContent,
        ].includes(op)
      )
        return null;
    }
    return size || null;
  }
  async function render(r, preview = false) {
    const o = structuredClone(r.image),
      turn = o.turn % 2,
      rad = (o.angle * Math.PI) / 180;
    let page, bmp;
    try {
      let w, h;
      if (pdf) {
        page = await doc.getPage(r.n);
        const v = page.getViewport({ scale: 1 });
        w = v.width;
        h = v.height;
        if (o.resolution === 0 && r.scanSize === undefined) {
          try {
            r.scanSize = await scanSize(page, w, h);
          } catch {
            r.scanSize = null;
          }
        }
      } else {
        bmp = await createImageBitmap(r.file);
        w = bmp.width;
        h = bmp.height;
      }
      const cw = turn ? h : w,
        ch = turn ? w : h;
      const width = cw * Math.abs(Math.cos(rad)) + ch * Math.abs(Math.sin(rad)),
        height = ch * Math.abs(Math.cos(rad)) + cw * Math.abs(Math.sin(rad));
      const native = pdf && !o.resolution && r.scanSize;
      const scale = Math.min(
        pdf ? (native ? native[0] / w : (o.resolution || 300) / 72) : o.resolution,
        Math.sqrt((preview ? 3000000 : 12000000) / (width * height)),
        (preview ? 2300 : 6500) / Math.max(width, height),
      );
      if (!Number.isFinite(scale) || scale <= 0) throw Error("Invalid page size.");
      const exact = native && !o.turn && !o.angle && scale === native[0] / w;
      const out = exact ? canvas(native[0], native[1]) : canvas(width * scale, height * scale),
        ctx = context(out);
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, out.width, out.height);
      const angle = rad + (o.turn * Math.PI) / 2,
        c = Math.cos(angle),
        s = Math.sin(angle);
      const tx = (out.width - scale * (w * c - h * s)) / 2,
        ty = (out.height - scale * (w * s + h * c)) / 2;
      if (pdf) {
        await page.render({
          canvasContext: ctx,
          viewport: page.getViewport({ scale }),
          transform: exact ? [1, 0, 0, native[1] / (h * scale), 0, 0] : [c, s, -s, c, tx, ty],
          background: "#ffffff",
        }).promise;
      } else {
        ctx.setTransform(c, s, -s, c, tx, ty);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(bmp, 0, 0, w * scale, h * scale);
        ctx.resetTransform();
      }
      if (o.filter !== "original" || o.invert) {
        if (o.filter === "adaptive" && o.angle) E.maskPadding(ctx, angle, w * scale, h * scale);
        const data = ctx.getImageData(0, 0, out.width, out.height);
        ctx.putImageData(E.filter(data, { mode: o.filter, invert: o.invert, threshold: o.threshold }), 0, 0);
      }
      if (!preview && o.crop) {
        const [a, b, w, h] = o.crop,
          part = canvas(out.width * w, out.height * h);
        context(part).drawImage(
          out,
          Math.round(a * out.width),
          Math.round(b * out.height),
          part.width,
          part.height,
          0,
          0,
          part.width,
          part.height,
        );
        out.width = 1;
        return part;
      }
      return out;
    } finally {
      bmp?.close();
      page?.cleanup();
    }
  }
  function preview() {
    const r = active(),
      key = r && r.n + JSON.stringify(r.image);
    const id = ++serial;
    if (key === prevKey && currentCanvas) {
      box.dataset.ready = "true";
      schedule();
      return;
    }
    box.dataset.ready = "false";
    if (!r) {
      currentCanvas = null;
      box.dataset.ready = "true";
      schedule();
      return;
    }
    const work = async () => {
      if (id !== serial) return;
      try {
        const c = await render(r, true);
        if (id !== serial) return;
        currentCanvas = c;
        prevKey = key;
      } catch (e) {
        if (id === serial) {
          currentCanvas = null;
          info("Cannot render this preview. " + e.message, true);
        }
      } finally {
        if (id === serial) {
          box.dataset.ready = "true";
          schedule();
        }
      }
    };
    renderQueue = renderQueue.then(work, work);
  }
  function map() {
    const c = $("canvas"),
      img = currentCanvas;
    if (!img || !c.clientWidth || !c.clientHeight) return null;
    const w = c.clientWidth,
      h = c.clientHeight,
      s = Math.min((w - 26) / img.width, (h - 26) / img.height) * zoom;
    const a = img.width * s,
      b = img.height * s;
    const left = a <= w ? (w - a) / 2 : Math.max(w - a, Math.min(0, w / 2 - a * x)),
      top = b <= h ? (h - b) / 2 : Math.max(h - b, Math.min(0, h / 2 - b * y));
    return { w, h, a, b, left, top };
  }
  function draw() {
    box.classList.toggle("zoomed", zoom > 1);
    const c = $("canvas"),
      f = map();
    $("placeholder").hidden = !!f;
    if (!f) {
      put("pixels", "");
      if (!currentCanvas) context(c).clearRect(0, 0, c.width, c.height);
      return;
    }
    const { w, h, a, b, left, top } = f,
      dpr = Math.min(devicePixelRatio, 2);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = context(c);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(currentCanvas, left, top, a, b);
    const r = active(),
      v = result(r);
    const crop = drag?.crop || r.image.crop;
    if (crop) {
      const [u, t, rw, rh] = crop;
      ctx.beginPath();
      ctx.rect(left, top, a, b);
      ctx.rect(left + u * a, top + t * b, rw * a, rh * b);
      ctx.fillStyle = "#0820347a";
      ctx.fill("evenodd");
      ctx.strokeStyle = "#00a986";
      ctx.lineWidth = 2;
      ctx.strokeRect(left + u * a, top + t * b, rw * a, rh * b);
    }
    if (v?.words?.length && !stale(r) && !drag?.crop) {
      const [u, t, rw, rh] = crop || [0, 0, 1, 1];
      for (const item of spot
        ? [spot]
        : $("coverage").checked
          ? v.words
          : $("boxes").checked
            ? weak(r)
            : []) {
        const [x0, y0, x1, y1] = item.box;
        const rect = [
          left + a * (u + rw * x0),
          top + b * (t + rh * y0),
          a * rw * (x1 - x0),
          b * rh * (y1 - y0),
        ];
        const amber = $("boxes").checked && item.confidence < +$("limit").value;
        ctx.fillStyle = spot ? "#0dba9240" : amber ? "#e1851428" : "#087f7815";
        ctx.fillRect(...rect);
        ctx.strokeStyle = spot ? "#008565" : amber ? "#c86a12" : "#15736a85";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(...rect);
      }
    }
    put("pixels", zoom === 1 ? "Fit" : Math.round(zoom * 100) + "% of fit");
  }
  function schedule() {
    if (drawId) return;
    drawId = requestAnimationFrame(() => {
      drawId = 0;
      draw();
    });
  }
  new ResizeObserver(schedule).observe($("preview"));
  function setView(value) {
    view = value;
    for (const id of ["both", "src", "txt"]) $(id).setAttribute("aria-pressed", id === value);
    $("left").hidden = value === "txt";
    $("right").hidden = value === "src";
    schedule();
  }
  function enlarge(z, point) {
    const f = map();
    if (!f) return;
    const n = Math.max(1, Math.min(12, zoom * z));
    if (n === 1) {
      fit();
      return;
    }
    if (point) {
      const [u, v] = point;
      x = (u - f.left + ((f.w / 2 - u) * zoom) / n) / f.a;
      y = (v - f.top + ((f.h / 2 - v) * zoom) / n) / f.b;
    }
    zoom = n;
    schedule();
  }
  function areaMode(on) {
    selecting = on;
    box.classList.toggle("selecting", on);
    $("region").setAttribute("aria-pressed", on);
  }
  function imageChanged(repaint = true) {
    spot = null;
    if (repaint) preview();
    else schedule();
    metrics();
    reviewWords();
    info("Image settings changed. Run OCR on this page to update its reading.");
    $("scope").value = "current";
    $("runrange").hidden = true;
  }
  const source = $("canvas");
  const pos = (e) => {
    const rect = source.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const clamp = (a) => Math.min(1, Math.max(0, a));
  source.onwheel = (e) => {
    if (!currentCanvas || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    enlarge(Math.exp(-Math.max(-160, Math.min(160, e.deltaY)) * 0.003), pos(e));
  };
  source.onpointerdown = (e) => {
    const f = map();
    if (!f || busy || drag || e.button !== 0) return;
    source.setPointerCapture(e.pointerId);
    drag = { f, p: pos(e), id: e.pointerId };
  };
  source.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const { f, p } = drag;
    const [a, b] = pos(e);
    if (selecting) {
      const l = clamp((p[0] - f.left) / f.a),
        u = clamp((a - f.left) / f.a),
        t = clamp((p[1] - f.top) / f.b),
        v = clamp((b - f.top) / f.b);
      drag.crop = [Math.min(l, u), Math.min(t, v), Math.abs(l - u), Math.abs(t - v)];
    } else {
      x = clamp((f.w / 2 - f.left + p[0] - a) / f.a);
      y = clamp((f.h / 2 - f.top + p[1] - b) / f.b);
    }
    schedule();
  };
  source.onpointercancel = () => {
    drag = null;
    schedule();
  };
  source.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    if (selecting) {
      const crop = drag.crop;
      if (crop && crop[2] * currentCanvas.width > 8 && crop[3] * currentCanvas.height > 8) {
        active().image.crop = crop;
        areaMode(false);
        imageChanged(false);
      } else info("Drag a larger area on the source.", true);
    }
    drag = null;
    schedule();
  };
  action("region", () => {
    areaMode(!selecting);
    info(selecting ? "Drag a rectangle around the text to read." : "Selection tool closed.");
  });
  action("whole", () => {
    active().image.crop = null;
    areaMode(false);
    imageChanged(false);
  });
  action("fit", fit);
  action("plus", () => enlarge(1.45));
  action("minus", () => enlarge(0.69));
  for (const id of ["both", "src", "txt"]) action(id, () => setView(id));
  $("coverage").onchange = $("boxes").onchange = () => {
    spot = null;
    schedule();
  };
  function imageControls() {
    const r = active();
    if (!r) return;
    for (const id of ["resolution", "filter", "threshold", "angle"]) $(id).value = r.image[id];
    $("invert").checked = r.image.invert;
    $("threshold").parentElement.hidden = r.image.filter !== "manual";
    for (const el of all('input[type="range"]')) put(el.id.slice(3) + "Value", el.value);
  }
  for (const id of ["resolution", "filter", "threshold", "angle", "invert"])
    $(id).oninput = () => {
      const r = active();
      r.image[id] = id === "invert" ? $(id).checked : id === "filter" ? $(id).value : +$(id).value;
      if (id === "angle") r.image.crop = null;
      imageControls();
      clearTimeout(angleTimer);
      if (["angle", "threshold"].includes(id)) {
        imageChanged(false);
        angleTimer = setTimeout(preview, 150);
      } else imageChanged();
    };
  action("rotate", () => {
    const o = active().image;
    o.turn = (o.turn + 1) % 4;
    o.crop = null;
    fit();
    imageChanged();
  });
  action("reset", () => {
    active().image = defaults();
    imageControls();
    fit();
    imageChanged();
  });
  action("propagate", () => {
    const { crop, ...settings } = active().image;
    for (const r of rows) {
      if (r.image.angle !== settings.angle || r.image.turn !== settings.turn) r.image.crop = null;
      Object.assign(r.image, settings);
    }
    $("scope").value = "all";
    $("runrange").hidden = true;
    metrics();
    info("Applied settings to all pages. Crops reset on pages with a new angle.");
  });
  action("level", async () => {
    await renderQueue;
    if (!currentCanvas) return;
    const r = active(),
      c = currentCanvas,
      f = Math.min(1, 900 / Math.max(c.width, c.height));
    const small = canvas(c.width * f, c.height * f),
      ctx = context(small);
    ctx.drawImage(c, 0, 0, small.width, small.height);
    const a = E.level(ctx.getImageData(0, 0, small.width, small.height));
    r.image.angle = Math.max(-10, Math.min(10, Math.round((r.image.angle + a) * 10) / 10));
    r.image.crop = null;
    imageControls();
    imageChanged();
  });
  function setTab(next) {
    for (const b of all("[data-tab]")) b.setAttribute("aria-pressed", b.dataset.tab === next);
    for (const el of all("[data-panel]")) el.hidden = el.dataset.panel !== next;
  }
  function metrics() {
    const v = result(active());
    const text = v?.text || "";
    if (v && $("version").selectedIndex >= 0)
      $("version").selectedOptions[0].textContent = versionName(v, active().active);
    put(
      "count",
      (text.trim() ? text.trim().split(/\s+/).length : 0).toLocaleString() +
        " words · " +
        text.length.toLocaleString() +
        " chars",
    );
    put(
      "confidence",
      v && stale(active())
        ? "Image changed"
        : v?.model
          ? "Word score " + v.confidence + "%"
          : v?.native
            ? "Embedded text"
            : "",
    );
    const ready = rows.filter((r) => result(r).text.trim()).length;
    const count = rows.length - ready;
    put("metrics", ready + " with text · " + count + " unread · " + rows.filter(review).length + " to check");
    put(
      "exportInfo",
      count
        ? "There are " + count + " empty readings in the document. Check your selection before exporting."
        : "All loaded pages have text.",
    );
    if ($("items").parentElement.open) list();
    allow();
  }
  function list() {
    $("items").replaceChildren();
    for (const [i, r] of rows.entries()) {
      const b = make("button", "");
      b.append(
        make("span", r.name),
        make("b", type(r)),
        make("small", r.error || result(r).text.slice(0, 90)),
      );
      b.onclick = () => {
        go(i);
        box.scrollIntoView({ block: "center" });
      };
      b.disabled = busy;
      b.setAttribute("aria-pressed", i === index);
      $("items").append(b);
    }
  }
  $("items").parentElement.ontoggle = list;
  const differenceCache = new WeakMap();
  function compare(r) {
    const v = result(r);
    if (!v?.psm || stale(r)) return [];
    const other = r.versions.findLast(
      (o) =>
        o.model &&
        o.model !== v.model &&
        o.psm === v.psm &&
        o.frame === v.frame &&
        o.languages.join() === v.languages.join() &&
        JSON.stringify(o.settings) === JSON.stringify(v.settings),
    );
    if (!other) return [];
    const cached = differenceCache.get(v);
    if (cached?.other === other) return cached.diff;
    const diff = E.disagreements(v.words, other.words);
    differenceCache.set(v, { other, diff });
    return diff;
  }
  function inspectWord(r, item) {
    if (view === "txt") setView("both");
    spot = spot === item ? null : item;
    if (spot) {
      const [u, t, w, h] = r.image.crop || [0, 0, 1, 1];
      x = u + (w * (item.box[0] + item.box[2])) / 2;
      y = t + (h * (item.box[1] + item.box[3])) / 2;
      zoom = 3;
      const v = result(r),
        idx = v.words.indexOf(item);
      if (idx >= 0) {
        const prior = v.words.slice(0, idx).filter((z) => z.text === item.text).length;
        let n = -1;
        for (let i = 0; i <= prior; i++) {
          n = v.text.indexOf(item.text, n + 1);
          if (n < 0) break;
        }
        if (n >= 0) {
          $("output").focus();
          $("output").setSelectionRange(n, n + item.text.length);
        }
      }
    } else fit();
    schedule();
  }
  function reviewWords() {
    const r = active(),
      words = r && !stale(r) ? weak(r) : [],
      diff = compare(r);
    const show = (id, word, label) => {
      const b = make("button", label);
      b.onclick = () => inspectWord(r, word);
      b.disabled = busy;
      $(id).append(b);
    };
    $("comparisons").replaceChildren();
    $("differences").hidden = !diff.length;
    if (diff.length) {
      const first = result(r).model === "fast";
      put(
        "mismatch",
        diff.length +
          " OCR difference" +
          (diff.length === 1 ? "" : "s") +
          (diff.length > 80 ? " · First 80" : "") +
          " · " +
          (first ? "Fast / Best" : "Best / Fast"),
      );
      for (const d of diff.slice(0, 80))
        show("comparisons", d.word, (d.current || "—") + " / " + (d.other || "—"));
    }
    $("words").replaceChildren();
    $("lowConfidence").hidden = !words.length;
    if (!words.length) return;
    put(
      "risk",
      words.length + " below " + $("limit").value + "%" + (words.length > 80 ? " · First 80 shown" : ""),
    );
    for (const item of words.slice(0, 80)) show("words", item, item.text + " · " + item.confidence + "%");
  }
  function versionName(v, i) {
    return i + 1 + ". " + v.name + (v.original !== v.text ? " · Edited" : "");
  }
  function update() {
    const r = active(),
      v = result(r);
    typing = null;
    spot = null;
    $("version").replaceChildren(...(r?.versions || []).map((a, i) => option(versionName(a, i), i)));
    $("version").value = r?.active ?? 0;
    $("retryDoc").hidden = !(
      v?.model &&
      v.model !== "document" &&
      v.languages?.join() === "eng" &&
      (v.frameFound || v.confidence < 85)
    );
    $("frameInfo").hidden = !v?.model || (!v.frameFound && v.confidence >= 75);
    const count = v?.excluded?.length || 0;
    put(
      "frameInfo",
      (v?.frameFound
        ? (count
            ? count + " possible frame fragments excluded. "
            : v.model === "document"
              ? "Frame checked. "
              : "Frame filtered. ") + "To check the edges, turn off frame filtering and retry. "
        : "") +
        (v?.model && v.confidence < 75
          ? "Low confidence. Check the source and try a different reading or a smaller area."
          : ""),
    );
    $("output").value = v?.text || "";
    $("output").placeholder = r ? "Choose Run OCR to read this page, or type here." : "Open a file to begin.";
    if (pdf) $("order").value = v?.order || r?.order || "auto";
    $("page").value = index;
    put("total", r ? "of " + rows.length : "No pages");
    imageControls();
    reviewWords();
    metrics();
    schedule();
  }
  function go(i) {
    clearTimeout(angleTimer);
    areaMode(false);
    if (i !== index) {
      currentCanvas = null;
      prevKey = "";
      fit();
    }
    index = i;
    update();
    preview();
    const r = active();
    if (r?.error) info(r.error, true);
    else if (r?.sparse && result(r)?.native)
      info("Mixed page detected. Check the text layer and use OCR for any missing content.");
  }
  function alternative(r, v) {
    const same = r.versions.findIndex(
      (a) =>
        a.name === v.name &&
        a.text === a.original &&
        a.native === v.native &&
        a.psm === v.psm &&
        a.frame === v.frame &&
        JSON.stringify(a.settings) === JSON.stringify(v.settings) &&
        (!a.text.trim() || v.text.trim()),
    );
    if (same >= 0) {
      r.versions[same] = v;
      r.active = same;
    } else {
      r.versions.push(v);
      r.active = r.versions.length - 1;
    }
  }
  if (pdf)
    $("order").onchange = () => {
      const r = active(),
        choice = $("order").value;
      if (!r.native) return;
      r.order = choice;
      const n = r.versions.findIndex((v) => v.native && v.order === choice);
      if (n >= 0) r.active = n;
      else
        alternative(r, reading("PDF · " + orders[choice], r.native[choice], { native: true, order: choice }));
      update();
    };
  $("version").onchange = () => {
    active().active = +$("version").value;
    update();
  };
  $("output").oninput = () => {
    const v = result(active());
    track([[v, $("output").value]], true);
    metrics();
  };
  $("output").onblur = () => (typing = null);
  $("page").onchange = () => go(+$("page").value);
  action("prev", () => go(index - 1));
  action("next", () => go(index + 1));
  for (const id of ["unread", "review"])
    action(id, () => {
      for (let j = 1; j <= rows.length; j++) {
        const i = (index + j) % rows.length;
        if (id === "unread" ? !result(rows[i]).text.trim() : review(rows[i])) {
          go(i);
          break;
        }
      }
    });
  for (const b of all("[data-tab]")) b.onclick = () => setTab(b.dataset.tab);
  action("optionsLink", () => {
    setTab("read");
    $("options").scrollIntoView({ block: "start" });
    $("language").focus({ preventScroll: true });
  });
  action("resultLink", () => {
    $("status").parentElement.scrollIntoView({ block: "start" });
    $("page").focus({ preventScroll: true });
  });
  action("expand", () => {
    const expanded = box.classList.toggle("expanded");
    put("expand", expanded ? "Exit" : "Expand");
    $("expand").setAttribute("aria-pressed", expanded);
  });
  for (const [k, v] of Object.entries(langs)) {
    $("language").add(option(v, k));
    $("second").add(option(v, k));
  }
  for (const id of ["tier", "language", "second"])
    $(id).onchange = () => {
      if ($("second").value === $("language").value) $("second").value = "";
      if (id !== "tier" && $("second").value) $("tier").value = "best";
      if (id !== "tier" && $("language").value === "eng" && !$("second").value) $("tier").value = "document";
      modelSize();
      if ($("scope").value === "pending" && !rows.some(needs)) $("scope").value = "current";
    };
  for (const k of ["frame", "layout", "psm"])
    $(k).onchange = () => {
      if ($("scope").value === "pending" && !rows.some(needs)) $("scope").value = "current";
    };
  $("scope").onchange = () => ($("runrange").hidden = $("scope").value !== "custom");
  $("saveScope").onchange = () => ($("saverange").hidden = $("saveScope").value !== "custom");
  action("release", () => {
    model.release();
    documents.release();
    info("Model memory released. The browser can cache model files.");
  });
  action("retryDoc", () => {
    $("language").value = "eng";
    $("second").value = "";
    $("tier").value = "document";
    $("layout").value = "forms";
    $("scope").value = "current";
    $("runrange").hidden = true;
    $("frame").checked = true;
    modelSize();
    $("run").click();
  });
  action("run", async () => {
    const scope = $("scope").value;
    const todo =
      scope === "pending"
        ? rows.filter(needs)
        : scope === "custom"
          ? selected($("range").value)
          : scope === "current"
            ? [active()]
            : rows.slice();
    if (!todo.length) {
      info("No pages flagged. Choose Current page or a range to recognize again.");
      return;
    }
    const models = tiers(),
      languages = settings(),
      psm = $("tier").value === "document" ? $("layout").value : $("psm").value,
      frame = $("frame").checked;
    let processed = 0,
      failed = 0,
      empty = 0,
      firstError = "",
      first = todo[0];
    const jobs = models.length * todo.length;
    clearTimeout(angleTimer);
    preview();
    lock(true);
    if (matchMedia("(max-width:980px)").matches) $("status").parentElement.scrollIntoView({ block: "start" });
    try {
      await renderQueue;
      check();
      for (const tier of models) {
        const isDoc = tier === "document";
        const name = isDoc ? "Document AI" : tier === "fast" ? "Fast" : "Best";
        runLabel = name + " · " + languages.map((code) => langs[code]).join(" + ");
        info(runLabel + " · Loading OCR");
        if (isDoc) {
          model.release();
          await documents.prepare();
        } else {
          documents.release();
          await model.prepare(tier, languages);
        }
        for (const r of todo) {
          check();
          runLabel = name + " · " + r.name;
          progress(processed, jobs, runLabel);
          let c;
          try {
            c = await render(r);
            check();
            const mask = frame && frameMask(c, !isDoc);
            const data = isDoc
              ? await documents.read(c, psm, mask)
              : await model.read(c, psm, pdf ? r.image.resolution || 300 : 300);
            check();
            const v = reading(
              name + " · " + (isDoc ? psm : languages.join("+")) + (frame ? "" : " · unfiltered"),
              data.text,
              {
                frame,
                frameFound: !!mask,
                excluded: data.excluded || [],
                model: tier,
                settings: structuredClone(r.image),
                languages,
                psm,
                words: data.words,
                confidence: data.confidence,
                width: c.width,
                height: c.height,
              },
            );
            // Never replace a nonempty reading with an empty recognition.
            const old = result(r);
            alternative(r, v);
            if (!data.text) {
              empty++;
              if (old.text.trim() && r.versions.includes(old)) r.active = r.versions.indexOf(old);
            }
            r.error = "";
            dirty = true;
            if (r === active()) update();
          } catch (e) {
            check();
            r.error = e.message || "Recognition failed";
            failed++;
            if (!firstError) firstError = r.name + " · " + r.error;
          } finally {
            if (c) c.width = 1;
          }
          progress(++processed, jobs, runLabel);
        }
      }
      check();
      if (!todo.includes(active())) go(rows.indexOf(first));
      if (scope === "pending" && !rows.some(needs)) $("scope").value = "current";
      info(
        processed -
          failed +
          " of " +
          jobs +
          " OCR passes complete" +
          (empty ? " · " + empty + " empty" : "") +
          (failed
            ? " · " + firstError
            : models.length > 1
              ? " · Switch between Fast and Best above the text."
              : " · Check highlighted words."),
        !!failed,
      );
    } catch (e) {
      model.release();
      documents.release();
      info(stopped ? "Canceled. Completed readings are available." : e.message, true);
    } finally {
      lock(false);
      go(index);
    }
  });
  action("undo", () => step(history, future));
  action("redo", () => step(future, history));
  const editSet = () => ($("edits").value === "current" ? [result(active())] : rows.map(result));
  function applyEdits(fn) {
    const changes = editSet()
      .map((v) => [v, fn(v.text, v)])
      .filter(([v, text]) => text !== v.text);
    track(changes);
    update();
    info(changes.length ? changes.length + " readings updated. Undo to revert." : "No changes.");
  }
  action("clean", () =>
    applyEdits((t) =>
      E.clean(t, { join: $("join").checked, spaces: $("spaces").checked, flow: $("flow").checked }),
    ),
  );
  action("original", () => {
    const v = result(active());
    track([[v, v.original]]);
    update();
  });
  function searchPattern() {
    const term = $("find").value;
    if (!term) throw Error("Enter text to find.");
    return new RegExp(term.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, "\\$&"), $("case").checked ? "gu" : "giu");
  }
  action("replaceAll", () => {
    const pattern = searchPattern();
    applyEdits((t) => t.replace(pattern, () => $("replace").value));
  });
  action("search", () => {
    const pattern = searchPattern(),
      term = $("find").value;
    const start = lastSearch === term ? $("output").selectionEnd : 0;
    lastSearch = term;
    const num = $("edits").value === "current" ? 1 : rows.length;
    for (let j = 0; j <= num; j++) {
      const i = (index + (j % num)) % rows.length;
      pattern.lastIndex = j === 0 ? start : 0;
      const match = pattern.exec(result(rows[i]).text);
      if (match) {
        if (index !== i) go(i);
        if (view === "src") setView("both");
        $("output").focus();
        $("output").setSelectionRange(match.index, match.index + match[0].length);
        info("Found on " + active().name);
        return;
      }
    }
    info("No matches.");
  });
  $("font").oninput = () => {
    $("output").style.fontSize = $("font").value + "px";
    imageControls();
  };
  $("wrap").onchange = () => ($("output").wrap = $("wrap").checked ? "soft" : "off");
  $("limit").oninput = () => {
    imageControls();
    spot = null;
    reviewWords();
    metrics();
    schedule();
  };
  function include() {
    const mode = $("saveScope").value;
    return mode === "current" ? [active()] : mode === "custom" ? selected($("pages").value) : rows;
  }
  function records(items) {
    const texts = items.map((r) => result(r).text);
    if (!texts.some((t) => t.trim())) throw Error("This selection has no text. Run OCR or enter a reading.");
    const out = $("headers").checked ? E.removeRepeats(texts) : texts;
    return items.map((r, i) => {
      const v = result(r);
      return {
        page: r.n,
        name: r.name,
        text: out[i],
        source: v.name,
        confidence: v.confidence ?? null,
        edited: v.text !== v.original,
        changed: !!stale(r),
      };
    });
  }
  function joined(data, markdown = false) {
    return data
      .map((r) => ($("titles").checked ? (markdown ? "## " : "") + r.name + "\n\n" : "") + r.text)
      .join("\n\n");
  }
  async function exportFile(cloud) {
    const items = include(),
      data = records(items),
      format = $("format").value;
    const empty = data.filter((r) => !r.text.trim());
    const changed = data.filter((r) => r.changed);
    if (
      (empty.length || changed.length) &&
      !confirm(
        empty.length +
          " empty pages and " +
          changed.length +
          " readings with changed image settings. Export anyway?",
      )
    )
      return;
    const name =
      (sourceName
        .replace(/\.[^.]+$/, "")
        .replace(/[\\/:*?"<>|\x00-\x1f]/g, "_")
        .slice(0, 80) || "document") +
      "-text." +
      format;
    lock(true, false);
    try {
      let blob;
      if (format === "docx" || format === "zip") {
        if (!window.JSZip) throw Error("Archive library is unavailable. Choose TXT.");
        const zip = new JSZip();
        if (format === "docx") blob = await E.wordDoc(zip, data, $("titles").checked);
        else {
          for (const { page, text } of data) zip.file("page-" + String(page).padStart(4, "0") + ".txt", text);
          blob = await zip.generateAsync({ type: "blob" });
        }
      } else if (format === "json") {
        blob = new Blob(
          [
            JSON.stringify(
              data.map((v, i) => ({ ...v, active: items[i].active, readings: items[i].versions })),
              null,
              2,
            ),
          ],
          { type: "application/json" },
        );
      } else if (format === "csv") {
        blob = new Blob(
          [
            E.CSV([
              ["Page", "Name", "Text", "Reading", "Confidence", "Edited", "Image changed"],
              ...data.map((o) => Object.values(o)),
            ]),
          ],
          { type: "text/csv;charset=utf-8" },
        );
      } else
        blob = new Blob([joined(data, format === "md")], {
          type: format === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8",
        });
      if (cloud) {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download the file locally.");
        await window.PZCCloudSave.save([{ name, blob }], {
          folder: pdf ? "Tools/PDF to Text" : "Tools/Image to Text",
        });
      } else {
        const a = make("a", "");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      info(name + " prepared · " + data.length + " pages");
    } finally {
      lock(false);
    }
  }
  async function copy(s) {
    if (!s.trim()) throw Error("No text to copy.");
    try {
      await navigator.clipboard.writeText(s);
    } catch {
      const el = make("textarea", "");
      el.value = s;
      box.append(el);
      el.select();
      const ok = document.execCommand("copy");
      el.remove();
      if (!ok) throw Error("Clipboard unavailable. Select the text and press Ctrl or Cmd C.");
    }
    info("Copied " + s.length.toLocaleString() + " characters.");
  }
  $("format").onchange = () => {
    for (const k of ["save", "download"]) put(k, "Download " + $("format").value.toUpperCase());
  };
  action("copy", () => copy(result(active()).text));
  action("copyRange", () => copy(joined(records(include()))));
  action("copyAll", () => copy(joined(records(rows))));
  action("cloud", () => exportFile(true));
  action("save", () => exportFile(false));
  action("download", () => exportFile(false));
  action("open", () => $("file").click());
  $("file").onchange = safe(() => {
    const files = Array.from($("file").files);
    $("file").value = "";
    if (files.length) return load(files);
  });
  action("demo", () => load());
  action("clear", () => {
    if (!mayReplace()) return;
    invalidate();
    model.release();
    documents.release();
    doc?.destroy().catch(() => {});
    doc = null;
    rows = [];
    index = total = 0;
    sourceName = "";
    resetEdit();
    $("page").replaceChildren();
    for (const k of ["range", "pages", "openrange", "find", "replace"]) if ($(k)) $(k).value = "";
    put("filename", "No document");
    $("items").replaceChildren();
    go(0);
    info("Cleared the current document.");
  });
  box.ondragover = (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      box.classList.add("drop");
    }
  };
  box.ondragleave = (e) => {
    if (!box.contains(e.relatedTarget)) box.classList.remove("drop");
  };
  box.ondrop = safe((e) => {
    e.preventDefault();
    box.classList.remove("drop");
    return load(Array.from(e.dataTransfer.files));
  });
  if (!pdf)
    document.addEventListener(
      "paste",
      safe((e) => {
        if (busy || e.target.closest("input,textarea,[contenteditable=true]")) return;
        const images = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
        if (images.length) {
          e.preventDefault();
          return load(images);
        }
      }),
    );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && box.classList.contains("expanded")) {
      $("expand").click();
      return;
    }
    if (busy || !box.contains(e.target) || e.target.closest("input,select,textarea")) return;
    if (e.key === "ArrowRight") $("next").click();
    if (e.key === "ArrowLeft") $("prev").click();
  });
  modelSize();
  fetch(base + "models/manifest.json")
    .then((r) => r.json())
    .then((v) => {
      manifest = v;
      modelSize();
    })
    .catch(() => {});
  setView("both");
  safe(load)();
})();
