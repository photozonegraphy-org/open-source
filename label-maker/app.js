(() => {
  "use strict";
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("lb-" + id),
    val = (id) => $(id).value;
  root.dataset.track = "Label maker";
  const L = window.LabelMaker;
  function error(message = "") {
    $("error").textContent = message;
    $("error").hidden = !message;
  }
  if (!L || !window.Papa) {
    error("The editor did not load. Reload to try again.");
    return;
  }
  const { px } = L,
    canvas = $("canvas"),
    tile = document.createElement("canvas"),
    pt = 72 / 25.4;
  const examples = {
    badge: [
      ["Name", "Role", "Studio"],
      ["Maya Chen", "Exhibitions director", "North Pier Gallery"],
      ["Elliot Brooks", "Photographer", "Daylight Studio"],
      ["Amara Okafor", "Photo editor", "Field Journal"],
      ["Noor Ali", "Creative producer", "Atelier Seven"],
      ["Lucas Silva", "Print specialist", "Frame Lab"],
      ["Sana Malik", "Curator", "West End Arts"],
      ["Theo Martin", "Cinematographer", "Coast Films"],
      ["Jules Park", "Art director", "Sunday Studio"],
    ],
    address: [
      ["Name", "Company", "Street", "City", "Region", "Postal code"],
      ["Maya Chen", "North Pier Gallery", "24 Harbor Walk", "Portland", "ME", "04101"],
      ["Elliot Brooks", "Daylight Studio", "16 Studio Lane", "Albany", "NY", "12207"],
      ["Amara Okafor", "Field Journal", "7 Paper Street", "Austin", "TX", "78701"],
    ],
    asset: [
      ["Item", "Code", "Team"],
      ...[
        "Camera body",
        "Portrait lens",
        "Zoom lens",
        "Travel tripod",
        "Light stand",
        "Flash head",
        "Softbox",
        "Audio kit",
        "Battery pack",
        "Memory cards",
        "Field monitor",
        "Video light",
      ].map((v, i) => [v, "PZ-" + (1031 + i), "STUDIO 02"]),
    ],
  };
  const dims = ["paper", "columns", "rows", "w", "h", "gapX", "gapY", "offsetX", "offsetY"];
  let page = 0,
    marking = false,
    dirty = false,
    busy = false,
    timer = 0,
    headers = [],
    last = null;
  for (const [k, v] of Object.entries(L.stock)) $("preset").add(new Option(v.name, k));
  $("preset").add(new Option("Custom", "custom"));
  function preset(k) {
    if (!L.stock[k]) return;
    $("preset").value = k;
    for (const d of dims) $(d).value = L.stock[k][d] ?? 0;
    $("skip").value = "";
    page = 0;
  }
  function design(style) {
    const badge = style === "badge",
      asset = style === "asset";
    $("style").value = style;
    $("align").value = badge ? "center" : "left";
    $("size").value = badge ? 14 : asset ? 9 : 10;
    $("pad").value = badge ? 4 : asset ? 2 : 2.5;
    $("caption").value = badge ? "FRAME   /   PHOTO SUMMIT" : asset ? "STUDIO EQUIPMENT" : "";
    $("bold").checked = style !== "plain";
    $("border").checked = badge || asset;
    $("accent").value = asset ? "#254f83" : "#006657";
    $("qr").checked = asset;
    $("qsize").value = 18;
    $("value").value = headers.includes("Code") ? "{{Code}}" : headers.length ? "{{" + headers[0] + "}}" : "";
  }
  function example(style) {
    const data = examples[style];
    headers = data[0];
    $("source").value = Papa.unparse(data);
    preset({ badge: "badges", address: "a21", asset: "tags" }[style]);
    design(style);
    $("template").value = style === "asset" ? "{{Item}}\n{{Code}}\n{{Team}}" : L.suggest(headers, style);
    $("ink").value = "#142d43";
    $("bg").value = "#ffffff";
    $("font").value = "Arial";
    $("copies").value = 1;
    dirty = false;
    marking = false;
    render();
  }
  function rawGeometry() {
    return L.geometry(Object.fromEntries(dims.map((d) => [d, val(d)])));
  }
  function skips(g) {
    if (!val("skip").trim()) return [];
    return [
      ...new Set(
        val("skip")
          .trim()
          .split(/[,\s]+/)
          .map((s) => L.number(s, 1, g.slots, "Skipped position", true) - 1),
      ),
    ];
  }
  function settings() {
    const style = val("style");
    return {
      style,
      font: val("font"),
      size: L.number(val("size"), 6, 60, "Text size"),
      pad: L.number(val("pad"), 0, 25, "Padding"),
      qsize: $("qr").checked ? L.number(val("qsize"), 9, 90, "QR size") : 0,
      caption: style === "badge" || style === "asset" ? val("caption").trim() : "",
      ink: val("ink"),
      bg: val("bg"),
      accent: val("accent"),
      align: val("align"),
      bold: $("bold").checked,
      border: $("border").checked,
    };
  }
  function build() {
    const g = rawGeometry();
    $("margins").textContent =
      "First label starts " + g.x.toFixed(2) + " mm from the left and " + g.y.toFixed(2) + " mm from the top.";
    const table = L.parse(val("source"), Papa);
    fields(table.headers);
    const style = settings();
    if (style.qsize && !val("value").trim()) throw Error("Enter a QR value in Design.");
    const labels = L.labelData(table, val("template"), style.qsize ? val("value") : "");
    const omitted = skips(g),
      pages = L.plan(g, labels.length, val("copies"), omitted);
    return { g, labels, style, omitted, pages, total: labels.length * Number(val("copies")) };
  }
  function fields(names) {
    headers = names;
    for (const [id, target] of [
      ["fields", "template"],
      ["qrfields", "value"],
    ]) {
      const box = $(id),
        signature = JSON.stringify(names);
      if (box.dataset.signature === signature) continue;
      box.dataset.signature = signature;
      box.replaceChildren();
      for (const name of [...names, "#"]) {
        const b = document.createElement("button");
        b.textContent = name === "#" ? "Row number" : name;
        b.dataset.track = "Insert label field";
        b.onclick = () => {
          const el = $(target);
          el.setRangeText("{{" + name + "}}", el.selectionStart, el.selectionEnd, "end");
          el.focus();
          dirty = true;
          render();
        };
        box.append(b);
      }
    }
  }
  function drawTile(state, index) {
    const { g, style: s } = state,
      { text, code } = state.labels[index];
    const w = (tile.width = px(g.w)),
      h = (tile.height = px(g.h));
    const ctx = tile.getContext("2d"),
      pad = px(s.pad);
    const stop = (m) => {
      throw Error("Record " + (index + 1) + " · " + m);
    };
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, 0, w, h);
    let left = pad,
      top = pad,
      right = w - pad,
      bottom = h - pad;
    if (s.border) {
      ctx.strokeStyle = s.accent;
      ctx.lineWidth = px(0.3);
      ctx.strokeRect(2, 2, w - 4, h - 4);
    }
    if (s.caption) {
      const band = Math.round(Math.min(h * 0.24, px(s.style === "asset" ? 6 : 12)));
      ctx.fillStyle = s.accent;
      ctx.fillRect(0, 0, w, band);
      ctx.font = "700 " + Math.floor(band * 0.49) + "px " + s.font;
      const light = s.accent
        .slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16));
      ctx.fillStyle = light[0] * 0.299 + light[1] * 0.587 + light[2] * 0.114 > 158 ? "#112334" : "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (ctx.measureText(s.caption).width > w - 2 * pad) stop("Shorten the heading or reduce padding.");
      ctx.fillText(s.caption, w / 2, band / 2);
      top += band;
    }
    if (right <= left || bottom <= top) stop("Reduce padding or enlarge the label.");
    if (code) {
      if (!window.QRCode) stop("QR encoder unavailable. Reload to retry.");
      let m;
      try {
        m = QRCode.create(code, { errorCorrectionLevel: "M" }).modules;
      } catch {
        stop("Shorten the QR value.");
      }
      const step = Math.floor(px(s.qsize) / (m.size + 8));
      if (step < 4) stop("Increase QR size or shorten its value for a clearer print.");
      const side = step * (m.size + 8);
      if (side > bottom - top || side > right - left) stop("Reduce QR size or padding.");
      const x = text ? right - side : Math.round((w - side) / 2),
        y = Math.round((top + bottom - side) / 2);
      ctx.fillStyle = "#fff";
      ctx.fillRect(x, y, side, side);
      ctx.fillStyle = "#000";
      for (let r = 0; r < m.size; r++)
        for (let c = 0; c < m.size; c++)
          if (m.get(r, c)) ctx.fillRect(x + (c + 4) * step, y + (r + 4) * step, step, step);
      right = x - px(1.5);
    }
    if (text) {
      const lines = text.split("\n"),
        available = right - left;
      const font = (i, size) => (!i && s.bold ? "700 " : "400 ") + size + "px " + s.font;
      const sizes = lines.map((_, i) =>
        Math.round(
          ((s.size * L.dpi) / 72) *
            (i === 0 && s.style === "badge" ? 1.65 : i === 0 && s.style === "asset" ? 1.25 : 1),
        ),
      );
      let scale = Math.min(1, (bottom - top) / (sizes.reduce((a, b) => a + b, 0) * 1.32));
      for (let i = 0; i < lines.length; i++) {
        ctx.font = font(i, sizes[i]);
        scale = Math.min(scale, available / Math.max(1, ctx.measureText(lines[i]).width));
      }
      const fitted = sizes.map((v) => Math.floor(v * scale));
      if (fitted.some((v) => v < Math.floor((6 * L.dpi) / 72)))
        stop("Text would be smaller than 6 pt. Shorten a line or enlarge the label.");
      const heights = fitted.map((v) => v * 1.32);
      let y = top + (bottom - top - heights.reduce((a, b) => a + b, 0)) / 2;
      ctx.textBaseline = "middle";
      ctx.textAlign = s.align;
      ctx.fillStyle = s.ink;
      const x = s.align === "left" ? left : s.align === "right" ? right : (left + right) / 2;
      lines.forEach((line, i) => {
        ctx.font = font(i, fitted[i]);
        ctx.fillText(line, x, y + heights[i] / 2, available);
        y += heights[i];
      });
    }
    return tile;
  }
  function paintSheet(state, p, preview) {
    const out = preview ? canvas : document.createElement("canvas"),
      { g } = state;
    out.width = px(g.width);
    out.height = px(g.height);
    const ctx = out.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, out.width, out.height);
    let previous = null;
    for (const slot of state.pages[p]) {
      const x = px(slot.x),
        y = px(slot.y),
        w = px(g.w),
        h = px(g.h);
      if (slot.index !== null) {
        if (previous !== slot.index) drawTile(state, slot.index);
        ctx.drawImage(tile, x, y);
        previous = slot.index;
      }
      if (preview) {
        if (slot.skip) {
          ctx.fillStyle = "#e1e7ec";
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = "#526578";
          ctx.textAlign = "center";
          ctx.font = "bold " + Math.min(48, h * 0.22, w * 0.18) + "px Arial";
          ctx.fillText("SKIP", x + w / 2, y + h / 2 + 8);
        }
        ctx.strokeStyle = "#98a8b6";
        ctx.setLineDash([10, 6]);
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
      }
    }
    return out;
  }
  function resize() {
    if (!last) return;
    const box = $("stage"),
      g = last.g;
    const w =
      (Number(val("zoom")) * g.width * 96) / 25.4 ||
      Math.min(box.clientWidth - 32, ((box.clientHeight - 32) * g.width) / g.height);
    canvas.style.width = Math.max(1, Math.floor(w)) + "px";
  }
  new ResizeObserver(resize).observe($("stage"));
  function render() {
    clearTimeout(timer);
    last = null;
    error();
    $("qrbox").hidden = !$("qr").checked;
    $("captionbox").hidden = !["asset", "badge"].includes(val("style"));
    $("mark").setAttribute("aria-pressed", String(marking));
    $("reset").disabled = !val("skip");
    $("margins").textContent = "";
    $("meta").textContent = "";
    $("hint").textContent = marking
      ? "Click a position to skip it or restore it. Only sheet 1 is affected."
      : "Dashed preview guides do not print. Print the PDF at actual size.";
    try {
      const state = build(),
        { pages, g, omitted } = state;
      page = marking ? 0 : Math.min(page, pages.length - 1);
      paintSheet(state, page, true);
      last = state;
      $("page").textContent = "Sheet " + (page + 1) + " of " + pages.length;
      $("status").textContent =
        state.total +
        (state.total === 1 ? " label" : " labels") +
        " · " +
        pages.length +
        (pages.length === 1 ? " sheet" : " sheets");
      $("meta").textContent =
        g.width +
        " × " +
        g.height +
        " mm · " +
        g.cols +
        " × " +
        g.rows +
        " grid · " +
        omitted.length +
        " skipped";
    } catch (e) {
      $("page").textContent = "Sheet preview";
      $("status").textContent = "Check settings";
      if (!val("source").trim()) fields([]);
      error(e.message);
    }
    canvas.hidden = !last;
    $("empty").hidden = !!last;
    $("prev").disabled = !last || page === 0;
    $("next").disabled = !last || marking || page >= last.pages.length - 1;
    $("pdf").disabled = $("png").disabled = !last;
    canvas.style.cursor = marking ? "pointer" : "default";
    resize();
  }
  function panel(tab) {
    for (const b of root.querySelectorAll("[data-tab]")) {
      const on = b.dataset.tab === tab;
      b.setAttribute("aria-pressed", String(on));
      $(b.dataset.tab).hidden = !on;
    }
  }
  for (const b of root.querySelectorAll("[data-tab]")) b.onclick = () => panel(b.dataset.tab);
  $("mark").onclick = () => {
    marking = !marking;
    page = 0;
    render();
  };
  $("reset").onclick = () => {
    $("skip").value = "";
    dirty = true;
    render();
  };
  canvas.onclick = (e) => {
    if (!marking || !last) return;
    const r = canvas.getBoundingClientRect(),
      { g } = last;
    const x = ((e.clientX - r.left) * g.width) / r.width,
      y = ((e.clientY - r.top) * g.height) / r.height;
    const i = last.pages[0].findIndex(
      (slot) => x >= slot.x && x < slot.x + g.w && y >= slot.y && y < slot.y + g.h,
    );
    if (i < 0) return;
    const set = new Set(last.omitted);
    if (set.has(i)) set.delete(i);
    else if (set.size + 1 === g.slots) {
      error("Keep one position available.");
      return;
    } else set.add(i);
    $("skip").value = [...set]
      .sort((a, b) => a - b)
      .map((n) => n + 1)
      .join(", ");
    dirty = true;
    render();
  };
  $("prev").onclick = () => {
    page--;
    render();
  };
  $("next").onclick = () => {
    page++;
    render();
  };
  $("zoom").onchange = resize;
  $("auto").onclick = () => {
    $("template").value = L.suggest(headers, val("style"));
    dirty = true;
    render();
  };
  $("source").addEventListener("paste", (e) => {
    const el = $("source");
    if (el.selectionStart !== 0 || el.selectionEnd !== el.value.length) return;
    const text = e.clipboardData?.getData("text/plain");
    if (!text) return;
    try {
      const table = L.parse(text, Papa);
      if (!dirty || !val("template").trim()) {
        const address = table.headers.some((n) => /street|address|postcode|postal code/i.test(n));
        fields(table.headers);
        preset(address ? "a21" : "badges");
        design(address ? "address" : "plain");
        $("template").value = L.suggest(table.headers, val("style"));
      }
    } catch {
      /* The input handler displays any parsing error. */
    }
  });
  for (const el of root.querySelectorAll(".lb-panel input,.lb-panel select,.lb-panel textarea")) {
    el.addEventListener("input", () => {
      dirty = true;
      page = 0;
      if (el === $("preset")) preset(el.value);
      if (dims.includes(el.id.slice(3))) $("preset").value = "custom";
      if (el === $("style")) design(el.value);
      if (el === $("source") && !el.value.trim()) fields([]);
      clearTimeout(timer);
      timer = setTimeout(render, 110);
    });
  }

  function save(name, blob) {
    const a = document.createElement("a");
    a.download = name;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("sample").onclick = () =>
    save(
      "example-labels.csv",
      new Blob(["\ufeff", Papa.unparse(examples[val("style")] || examples.address)], {
        type: "text/csv;charset=utf-8",
      }),
    );
  $("example").onchange = () => {
    const style = val("example");
    $("example").value = "";
    if (style && (!dirty || confirm("Replace this list and layout with an example?"))) {
      example(style);
      panel("data");
    }
  };
  $("clear").onclick = () => {
    if (dirty && !confirm("Clear the current list and label text?")) return;
    $("source").value = $("template").value = $("value").value = $("caption").value = $("skip").value = "";
    canvas.width = tile.width = 1;
    $("source").defaultValue = "";
    dirty = false;
    marking = false;
    panel("data");
    render();
    $("source").focus();
  };
  function lock(on) {
    busy = on;
    $("controls").inert = on;
    for (const key of ["open", "example", "clear", "png", "pdf"]) $(key).disabled = on;
    if (!on) $("pdf").disabled = $("png").disabled = !last;
  }
  async function openFiles(files) {
    if (busy || !files.length) return;
    lock(true);
    try {
      const file = files[0];
      if (
        files.length !== 1 ||
        !file.size ||
        file.size > 2 * 1024 * 1024 ||
        !/\.(csv|tsv|vcf|vcard)$/i.test(file.name)
      )
        throw Error("Choose one nonempty CSV, TSV or VCF file up to 2 MiB.");
      let text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      const cards = /\.(vcf|vcard)$/i.test(file.name);
      if (cards) text = L.fromCards(text, window.PZContacts, Papa);
      const { headers: names } = L.parse(text, Papa);
      if (dirty && !confirm("Replace the list and label template with fields from this file?")) return;
      const address = cards || names.some((n) => /street|address|postcode|postal code/i.test(n));
      $("source").value = text;
      fields(names);
      const style = address ? "address" : "plain";
      preset(address ? "a21" : "badges");
      design(style);
      $("template").value = L.suggest(names, style);
      $("copies").value = 1;
      page = 0;
      dirty = true;
      marking = false;
      panel("data");
      render();
    } catch (e) {
      error(e.message);
    } finally {
      lock(false);
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const list = Array.from(e.target.files);
    e.target.value = "";
    openFiles(list);
  };
  for (const type of ["dragover", "drop"])
    document.addEventListener(type, (e) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      root.classList.toggle("lm-drop", type === "dragover");
      if (type === "drop") openFiles(Array.from(e.dataTransfer.files));
    });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) root.classList.remove("lm-drop");
  });
  function png(c) {
    return new Promise((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(Error("Unable to create the PNG."))), "image/png"),
    );
  }
  $("png").onclick = async () => {
    render();
    if (!last) return;
    lock(true);
    try {
      save("labels-" + (page + 1) + ".png", await png(paintSheet(last, page, false)));
    } catch (e) {
      error(e.message);
    } finally {
      lock(false);
    }
  };
  async function pdf(proof) {
    render();
    if (!proof && !last) return;
    const state = last;
    lock(true);
    error();
    const prior = $("status").textContent;
    try {
      if (!window.PDFLib) throw Error("PDF library unavailable. Reload to retry.");
      const g = proof ? rawGeometry() : state.g;
      const doc = await PDFLib.PDFDocument.create();
      const pages = proof ? [L.plan(g, g.slots, 1)[0]] : state.pages;
      let previous = null,
        image = null;
      for (let p = 0; p < pages.length; p++) {
        $("status").textContent = "Preparing sheet " + (p + 1) + " of " + pages.length + "…";
        await new Promise((resolve) => setTimeout(resolve, 0));
        const sheet = doc.addPage([g.width * pt, g.height * pt]);
        for (const slot of pages[p]) {
          if (slot.index === null) continue;
          const rect = { x: slot.x * pt, y: (g.height - slot.y - g.h) * pt, width: g.w * pt, height: g.h * pt };
          if (proof) sheet.drawRectangle({ ...rect, borderWidth: 0.45, borderColor: PDFLib.rgb(0.2, 0.3, 0.36) });
          else {
            if (previous !== slot.index) {
              const blob = await png(drawTile(state, slot.index));
              image = await doc.embedPng(await blob.arrayBuffer());
              await image.embed();
              previous = slot.index;
            }
            sheet.drawImage(image, rect);
          }
        }
      }
      save(
        proof ? "alignment-proof.pdf" : "labels.pdf",
        new Blob([await doc.save()], { type: "application/pdf" }),
      );
    } catch (e) {
      error(e.message);
    } finally {
      $("status").textContent = prior;
      lock(false);
    }
  }
  $("pdf").onclick = () => pdf(false);
  $("proof").onclick = () => pdf(true);
  example("badge");
})();
