(() => {
  "use strict";
  const $ = (k) => document.getElementById("es-" + k),
    root = document.getElementById("lm");
  const { fields, layouts, fonts, defaults, sample, template, team, style, build, documentHTML, vcard } =
    Signature;
  const set = (k, t) => ($(k).textContent = t);
  let layout = "classic",
    view = "rich",
    picture = null,
    png = "",
    rows = [],
    current = null,
    drag,
    loadId = 0,
    teamVersion = 0;
  const canvas = $("canvas"),
    ctx = canvas.getContext("2d");
  function message(t, bad = false) {
    set("status", t);
    $("status").classList.toggle("error", bad);
  }
  function guard(fn) {
    return async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        message(e.message, true);
      }
    };
  }
  function pressed(k) {
    return $(k).getAttribute("aria-pressed") === "true";
  }
  function contacts() {
    return Object.fromEntries(Object.keys(fields).map((k) => [k, $(k).value]));
  }
  function settings() {
    const o = { layout };
    for (const [k, v] of Object.entries(defaults))
      if (k !== "layout")
        o[k] = typeof v === "boolean" ? $(k).checked : typeof v === "number" ? Number($(k).value) : $(k).value;
    return o;
  }
  function apply(o) {
    layout = o.layout;
    for (const [k, v] of Object.entries(o))
      if (k !== "layout") {
        if (typeof v === "boolean") $(k).checked = v;
        else $(k).value = v;
      }
  }
  function fitFrame() {
    const d = $("frame").contentDocument;
    if (d?.body?.firstElementChild)
      $("frame").style.height = Math.ceil(d.body.firstElementChild.getBoundingClientRect().height + 4) + "px";
  }
  $("frame").onload = fitFrame;
  new ResizeObserver(fitFrame).observe($("letter"));
  function render() {
    const o = settings(),
      asset = o.mark === "url" ? $("remoteurl").value.trim() : png,
      person = rows[$("person").value] || contacts();
    const warnings = [];
    const left = ["name", "role", "company", "email", "phone", "website", "location", "portfolio", "link"].filter(
      (k) => person[k] === sample[k],
    );
    if (left.length && left.length < 9)
      warnings.push(
        "Review remaining sample fields before sharing. " + left.map((k) => fields[k]).join(", ") + ".",
      );
    if ($("person").value !== "" && o.mark === "image")
      warnings.push("The team ZIP uses this same image for everyone.");

    $("remote").hidden = o.mark !== "url";
    $("crop").hidden = !picture || o.mark !== "image";
    $("delete").hidden = !picture;
    $("batch").hidden = !rows.length;
    for (const k of ["size", "logoSize", "zoom", "x", "y"])
      set(k + "val", $(k).value + (k === "size" || k === "logoSize" ? " px" : "%"));
    root
      .querySelectorAll("[data-layout]")
      .forEach((b) => b.setAttribute("aria-pressed", b.dataset.layout === layout));
    root.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
    $("letter").classList.toggle("mobile", pressed("mobile"));
    $("letter").classList.toggle("dark", pressed("dark"));
    set("width", pressed("mobile") ? "Mobile" : "Desktop");
    $("copy").textContent =
      view === "code" ? "Copy HTML" : view === "text" ? "Copy plain text" : "Copy signature";
    $("copytext").hidden = view === "text";
    try {
      current = build(person, o, asset);
      const preview = build(
        person,
        pressed("hide") && ["image", "url"].includes(o.mark) ? { ...o, mark: "none" } : o,
        asset,
        true,
      );
      $("frame").srcdoc =
        '<html><head><meta http-equiv="Content-Security-Policy" content="default-src ' +
        "'none'; img-src data:; style-src 'unsafe-inline'" +
        '"><style>body{margin:0}a{pointer-events:none}table{max-width:100%}</style></head><body>' +
        preview.html +
        "</body></html>";
      set("plain", view === "code" ? current.html : current.text);
      set("info", current.html.length.toLocaleString() + " HTML characters");
      if (o.mark === "url")
        warnings.push("Hosted image preview uses initials. The exported signature references your URL.");
      if (o.mark === "image")
        warnings.push(
          "Some mail apps remove embedded images. Use a hosted image or insert the downloaded PNG directly in your mail app.",
        );
      if (current.html.length > 10000)
        warnings.push("Large signature. Reduce the image or use a hosted URL if your mail app rejects it.");
      if (current.ratio < 4.5)
        warnings.push(
          "Low contrast on " +
            (o.fill ? "your chosen paper." : "white paper.") +
            " Try darker text or accent colors.",
        );
      if (rows.length && $("person").value !== "")
        warnings.push(
          "Previewing " +
            person.name +
            " from your CSV. Select My details under Team or edit your contact fields to switch back.",
        );
      set("invalid", "");
    } catch (e) {
      current = null;
      set("invalid", e.message);
      set("info", "Check details");
      set("plain", "");
      $("frame").srcdoc = "";
    }
    $("invalid").hidden = !!current;
    $("frame").hidden = !current || view !== "rich";
    $("plain").hidden = !current || view === "rich";
    set("warn", warnings.join(" "));
    $("warn").hidden = !warnings.length;
    for (const id of ["copy", "copytext", "download"]) $(id).disabled = !current;
  }
  function select(k) {
    root.querySelectorAll("[data-tab]").forEach((b) => {
      b.setAttribute("aria-pressed", b.dataset.tab === k);
      $(b.dataset.tab).hidden = b.dataset.tab !== k;
    });
  }
  for (const k of Object.keys(fonts)) $("font").add(new Option(k, k));
  const icons = [
    "M4 9h19v19H4z M31 6h37v4H31z M31 17h29v3H31z M31 26h24v3H31z",
    "M4 1h13v13H4z M4 18h42v4H4z M4 27h57v3H4z",
    "M4 4h15v15H4z M26 5h41v4H26z M26 14h29v3H26z M4 26h54v3H4z",
    "M51 9h19v19H51z M4 6h38v4H4z M4 17h29v3H4z M4 26h24v3H4z",
    "M4 3h4v32H4z M15 5h43v4H15z M15 16h53v3H15z M15 26h31v3H15z",
    "M4 9h14v14H4z M24 9h33v4H24z M24 19h47v3H24z",
  ];
  Object.entries(layouts).forEach(([k, v], i) => {
    const b = document.createElement("button");
    b.dataset.layout = k;
    b.innerHTML =
      '<svg viewBox="0 0 74 38" aria-hidden="true"><path fill="currentColor" d="' + icons[i] + '"/></svg>';
    b.append(v);
    b.onclick = () => {
      layout = k;
      render();
    };
    $("choices").append(b);
  });
  for (const color of ["#166456", "#18273d", "#135fb4", "#1b667d", "#673aa4", "#95254b", "#924219", "#424448"]) {
    const b = document.createElement("button");
    b.style.background = color;
    b.title = "Use accent " + color;
    b.setAttribute("aria-label", b.title);
    b.onclick = () => {
      $("accent").value = color;
      render();
    };
    $("palette").append(b);
  }
  root
    .querySelectorAll("[data-tab],[data-go]")
    .forEach((b) => (b.onclick = () => select(b.dataset.tab || b.dataset.go)));
  root.querySelectorAll("[data-view]").forEach(
    (b) =>
      (b.onclick = () => {
        view = b.dataset.view;
        render();
      }),
  );
  for (const k of ["mobile", "dark", "hide"]) {
    $(k).setAttribute("aria-pressed", false);
    $(k).onclick = () => {
      $(k).setAttribute("aria-pressed", !pressed(k));
      render();
    };
  }
  for (const k of [...Object.keys(fields), ...Object.keys(defaults), "remoteurl", "person"]) {
    if (k === "layout") continue;
    $(k).oninput = () => {
      if (Object.hasOwn(fields, k)) $("person").value = "";
      if (k === "paper") $("fill").checked = true;
      message("");
      render();
    };
  }
  function forget() {
    teamVersion++;
    rows = [];
    $("person").replaceChildren(new Option("My details", ""));
  }
  function setContact(d) {
    for (const k in fields) $(k).value = d[k] || "";
  }
  function fresh(d) {
    loadId++;
    forget();
    picture?.close();
    picture = null;
    png = "";
    $("remoteurl").value = "";
    ctx.clearRect(0, 0, 240, 240);
    setContact(d);
    apply(defaults);
    view = "rich";
    for (const k of ["mobile", "dark", "hide"]) $(k).setAttribute("aria-pressed", false);
    select("contact");
    render();
    message(
      d.name ? "Ready. Replace the example with your details or start a new signature." : "Start with your name.",
    );
  }
  $("empty").onclick = () => {
    if (confirm("Start a blank signature and clear the current project and team list?")) fresh({});
  };
  $("example").onclick = () => {
    if (confirm("Replace the current project and team list with the example?")) fresh(sample);
  };
  $("reset").onclick = () => {
    apply({ ...defaults, mark: $("mark").value });
    render();
  };
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function files(result) {
    return { html: documentHTML(result.html), txt: result.text, vcf: vcard(result.data) };
  }
  $("download").onclick = () => {
    const ext = $("format").value;
    download(
      new Blob([files(current)[ext]], {
        type: { html: "text/html", txt: "text/plain", vcf: "text/vcard" }[ext] + ";charset=utf-8",
      }),
      "signature." + ext,
    );
  };
  async function copy(which) {
    try {
      if (which === "rich") {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([current.html], { type: "text/html" }),
            "text/plain": new Blob([current.text], { type: "text/plain" }),
          }),
        ]);
      } else await navigator.clipboard.writeText(which === "code" ? current.html : current.text);
      message(
        which === "rich"
          ? "Signature copied. Paste into your mail app and send yourself a test."
          : "Copied to clipboard.",
      );
    } catch {
      message("Clipboard access unavailable. Download HTML or select the plain text or code manually.", true);
    }
  }
  $("copy").onclick = () => copy(view);
  $("copytext").onclick = () => copy("text");
  function crop() {
    if (!picture) return;
    const scale =
      ((240 / ($("fit").value === "cover" ? Math.min : Math.max)(picture.width, picture.height)) *
        Number($("zoom").value)) /
      100;
    const w = picture.width * scale,
      h = picture.height * scale;
    ctx.clearRect(0, 0, 240, 240);
    ctx.save();
    if ($("circle").checked) {
      ctx.beginPath();
      ctx.arc(120, 120, 120, 0, 2 * Math.PI);
      ctx.clip();
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(picture, ((240 - w) * $("x").value) / 100, ((240 - h) * $("y").value) / 100, w, h);
    ctx.restore();
    png = canvas.toDataURL("image/png");
    render();
    return { w, h };
  }
  function center() {
    $("fit").value = "cover";
    $("zoom").value = 100;
    $("x").value = $("y").value = 50;
    $("circle").checked = false;
    crop();
  }
  for (const k of ["zoom", "x", "y", "fit", "circle"]) $(k).oninput = crop;
  canvas.onpointerdown = (e) => {
    if (!picture || !e.isPrimary || e.button !== 0) return;
    drag = { ...crop(), x: e.clientX, y: e.clientY, startX: Number($("x").value), startY: Number($("y").value) };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return;
    const factor = 24000 / canvas.clientWidth;
    if (Math.abs(240 - drag.w) > 1) $("x").value = drag.startX + ((e.clientX - drag.x) * factor) / (240 - drag.w);
    if (Math.abs(240 - drag.h) > 1) $("y").value = drag.startY + ((e.clientY - drag.y) * factor) / (240 - drag.h);
    crop();
  };
  canvas.onlostpointercapture = () => (drag = null);
  $("center").onclick = center;
  $("png").onclick = () =>
    canvas.toBlob((b) => {
      if (b) download(b, "signature-mark.png");
    });
  $("delete").onclick = () => {
    loadId++;
    picture?.close();
    picture = null;
    png = "";
    ctx.clearRect(0, 0, 240, 240);
    $("mark").value = "initials";
    render();
  };
  const loadImage = guard(async (file) => {
    const id = ++loadId;
    if (!file.size || file.size > 16 * 1048576 || !/^image\/(png|jpeg|webp|avif)$/i.test(file.type))
      throw Error("Choose a PNG, JPEG, WebP or AVIF image up to 16 MiB.");
    const image = await PZPhotoInput.decode(file);
    if (id !== loadId) {
      image.close();
      return;
    }
    if (image.width * image.height > 32000000) {
      image.close();
      throw Error("Image exceeds 32 megapixels.");
    }
    picture?.close();
    picture = image;
    $("mark").value = "image";
    center();
    select("logo");
    message("Image ready. Drag the crop or adjust its position.");
  });
  function picker(button, file, fn) {
    $(button).onclick = () => $(file).click();
    $(file).onchange = (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (f) fn(f);
    };
  }
  picker("upload", "image", loadImage);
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
    const f = e.dataTransfer.files[0];
    if (f) loadImage(f);
  };
  root.onpaste = (e) => {
    const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
    if (file) {
      e.preventDefault();
      loadImage(file);
    }
  };
  $("save").onclick = guard(() => {
    const opts = settings();
    const project = {
      version: 1,
      contact: contacts(),
      options: opts,
      hosted: opts.mark === "url" ? $("remoteurl").value : "",
      image: opts.mark === "image" ? png : "",
    };
    build(project.contact, opts, project.hosted || project.image);
    download(new Blob([JSON.stringify(project)], { type: "application/json" }), "signature-project.json");
    message("Saved your contact and style. Projects include the selected crop and exclude the team list.");
  });
  picker(
    "open",
    "json",
    guard(async (file) => {
      const id = ++loadId;
      if (file.size > 524288) throw Error("Choose a project under 512 KiB.");
      const p = JSON.parse(await file.text());
      if (p.version !== 1 || typeof p.image !== "string" || typeof p.hosted !== "string")
        throw Error("Invalid project.");
      const o = style(p.options);
      const result = build(p.contact, o, o.mark === "url" ? p.hosted : p.image);
      let image = null;
      if (o.mark === "image") {
        const bytes = Uint8Array.from(atob(p.image.split(",")[1]), (c) => c.charCodeAt(0));
        if (bytes[0] !== 137 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71)
          throw Error("Invalid project image.");
        image = await PZPhotoInput.decode(new Blob([bytes], { type: "image/png" }));
        if (image.width !== 240 || image.height !== 240) {
          image.close();
          throw Error("Invalid project crop.");
        }
      }
      if (loadId !== id) {
        image?.close();
        return;
      }
      fresh(result.data);
      apply(o);
      picture = image;
      $("remoteurl").value = o.mark === "url" ? p.hosted : "";
      if (image) center();
      render();
      message("Project opened. Saved crops are flattened.");
    }),
  );
  $("sample").onclick = () => download(new Blob([template], { type: "text/csv" }), "team-template.csv");
  picker(
    "import",
    "csv",
    guard(async (file) => {
      const id = ++teamVersion;
      if (file.size > 512000) throw Error("CSV limit is 500 KiB.");
      const contacts = team(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()));
      if (id !== teamVersion) return;
      rows = contacts;
      $("person").replaceChildren(
        new Option("My details", ""),
        ...rows.map((d, i) => new Option(i + 1 + " · " + d.name, String(i))),
      );
      $("person").value = "0";
      set("count", rows.length + " contacts ready. The ZIP contains personal contact details.");
      render();
      message("Review the team preview before downloading.");
    }),
  );
  $("forget").onclick = () => {
    forget();
    render();
    message("Team cleared.");
  };
  $("zip").onclick = guard(async () => {
    if (!window.JSZip) throw Error("ZIP support did not load. Reload the page.");
    const options = settings(),
      asset = options.mark === "url" ? $("remoteurl").value.trim() : png,
      group = rows.slice();
    const zip = new JSZip();
    if (!group.length) throw Error("Open a CSV first.");
    let bytes = 0;
    for (const [i, person] of group.entries()) {
      const result = build(person, options, asset);
      const prefix =
        String(i + 1).padStart(3, "0") + "-" + person.name.replace(/[^a-z0-9_-]/gi, "_").slice(0, 48);
      for (const [ext, value] of Object.entries(files(result))) {
        bytes += new TextEncoder().encode(value).length;
        if (bytes > 24 * 1048576)
          throw Error("Team output exceeds 24 MiB. Use smaller batches or a hosted logo.");
        zip.file(prefix + "." + ext, value);
      }
    }
    $("zip").disabled = true;
    try {
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" }, (m) =>
        message("Preparing ZIP · " + Math.round(m.percent) + "%"),
      );
      download(blob, "team-signatures.zip");
      message("Prepared " + group.length + " signatures. Keep the ZIP private.");
    } finally {
      $("zip").disabled = false;
    }
  });
  fresh(sample);
})();
