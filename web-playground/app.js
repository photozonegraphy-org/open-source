"use strict";
(() => {
  const $ = (id) => document.getElementById("wp-" + id);
  if (!window.PZEditor || typeof Playground === "undefined" || typeof webExamples === "undefined") {
    $("state").textContent = "Editor files could not load. Check the connection and reload.";
    return;
  }
  const F = Playground,
    C = window.PZEditor;
  const root = document.getElementById("lm"),
    base = new URL(".", document.currentScript.src);
  const key = "photozone-playground-v1",
    day = 86400000;
  let project,
    active,
    editor,
    states = new Map(),
    page,
    frame,
    runID = "",
    timer,
    draftTimer,
    drawer = "",
    logs = [],
    checks = [],
    rotated = false,
    dirty = false,
    adding = false;
  const dark = new C.Compartment(),
    wrap = new C.Compartment();
  const node = (tag, label) => {
    const n = document.createElement(tag);
    if (label !== undefined) n.textContent = label;
    return n;
  };
  const status = (s, bad = false) => {
    const t = $("modal").open ? $("notice") : $("state");
    t.textContent = s;
    t.classList.toggle("wp-error", bad);
  };
  const safely =
    (fn) =>
    async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        status(String(e.message || e).slice(0, 210), true);
      }
    };
  function tabs() {
    const bar = $("tabs");
    bar.replaceChildren();
    for (const name of F.names(project.files)) {
      if (F.image(name)) continue;
      const b = node("button", name);
      b.setAttribute("aria-pressed", String(name === active));
      b.onclick = () => chooseFile(name);
      bar.append(b);
    }
    const button = bar.querySelector('[aria-pressed="true"]');
    if (button) bar.scrollLeft = button.offsetLeft - 10;
  }
  function pages() {
    const names = F.names(project.files).filter((n) => F.ext(n) === "html");
    if (!names.includes(page)) page = "index.html";
    $("page").replaceChildren(...names.map((n) => node("option", n)));
    $("page").value = page;
  }
  function position(state) {
    const pos = state.selection.main.head,
      line = state.doc.lineAt(pos);
    $("position").textContent = "Ln " + line.number + " · Col " + (pos - line.from + 1);
  }
  function sourceState(name) {
    const lang = F.ext(name);
    return C.EditorState.create({
      doc: project.files[name],
      extensions: [
        C.basicSetup,
        C[lang](),
        C.keymap.of([C.indentWithTab]),
        C.EditorView.contentAttributes.of({
          "aria-label": "Editing " + name,
          spellcheck: "false",
          "data-track": "Code editor",
        }),
        wrap.of($("wrap").checked ? C.EditorView.lineWrapping : []),
        dark.of($("dark").checked ? C.oneDark : []),
        C.EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            project.files[name] = update.state.doc.toString();
            changed();
          }
          if (update.selectionSet || update.docChanged) position(update.state);
        }),
      ],
    });
  }
  function openTab(name, focus = true) {
    if (editor && active) states.set(active, editor.state);
    active = name;
    const state = states.get(name) || sourceState(name);
    if (!editor) editor = new C.EditorView({ state, parent: $("editor") });
    else editor.setState(state);
    editor.dispatch({
      effects: [
        dark.reconfigure($("dark").checked ? C.oneDark : []),
        wrap.reconfigure($("wrap").checked ? C.EditorView.lineWrapping : []),
      ],
    });
    $("lang").textContent = { html: "HTML", css: "CSS", js: "JavaScript" }[F.ext(name)];
    position(editor.state);
    tabs();
    if (focus) editor.focus();
  }
  function changed() {
    dirty = true;
    saveSoon();
    clearTimeout(timer);
    if ($("live").checked) timer = setTimeout(run, 400);
    else status("Edited · Run to refresh");
  }
  function stop() {
    clearTimeout(timer);
    runID = "";
    frame = null;
    $("stage").replaceChildren(node("p", "Preview stopped. Press Run to start."));
    $("stop").disabled = true;
  }
  function run() {
    clearTimeout(timer);
    try {
      F.validate(project);
      const id = crypto.getRandomValues(new Uint32Array(3)).join("-");
      const scripts = $("scripts").checked,
        remote = $("remote").checked;
      const preview = F.build(project, page, C, { id, scripts, remote });
      runID = id;
      logs = [];
      checks = preview.checks;
      drawLog();
      frame = node("iframe");
      frame.title = "Website preview";
      frame.setAttribute("sandbox", scripts ? "allow-scripts" : "");
      frame.setAttribute("referrerpolicy", "no-referrer");
      frame.setAttribute(
        "allow",
        "camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'",
      );
      frame.srcdoc = preview.src;
      $("stage").replaceChildren(frame);
      $("stop").disabled = false;
      $("isolation").textContent = remote ? "HTTPS allowed" : "Local resources";
      resize();
      status((scripts ? "Preview updated" : "Scripts off") + " · " + page);
    } catch (e) {
      stop();
      status(e.message, true);
    }
  }
  function resize() {
    if (!frame) return;
    const stage = $("stage"),
      width = stage.clientWidth,
      height = stage.clientHeight;
    if (!width || !height) return;
    let [w, h] = $("device").value === "fit" ? [width, height] : $("device").value.split("x").map(Number);
    if (rotated) [w, h] = [h, w];
    const scale = Math.min(width / w, height / h, 1);
    Object.assign(frame.style, {
      width: w + "px",
      height: h + "px",
      transform: "scale(" + scale + ")",
      left: (width - w * scale) / 2 + "px",
      top: (height - h * scale) / 2 + "px",
    });
    $("size").textContent = w + " × " + h + " · " + Math.round(scale * 100) + "%";
  }
  new ResizeObserver(resize).observe($("stage"));
  $("device").onchange = () => {
    rotated = false;
    resize();
  };
  $("rotate").onclick = () => {
    rotated = !rotated;
    resize();
  };
  $("page").onchange = () => {
    page = $("page").value;
    if ($("live").checked || frame) run();
    else status("Press Run to preview " + page);
  };
  $("run").onclick = run;
  $("stop").onclick = () => {
    stop();
    $("live").checked = false;
    status("Live refresh paused");
  };
  $("live").onchange = () => {
    if ($("live").checked) run();
    else {
      clearTimeout(timer);
      status("Live refresh paused");
    }
  };
  $("scripts").onchange = () => {
    if (frame || $("live").checked) run();
  };
  $("remote").onchange = () => {
    if (frame) run();
  };
  $("auto").onchange = () => {
    project.auto = $("auto").checked;
    changed();
  };
  $("name").oninput = () => {
    project.name = $("name").value;
    dirty = true;
    saveSoon();
  };
  function drawLog() {
    const errors = logs.filter((l) => l.level === "error").length;
    $("console").textContent = "Console (" + logs.length + ")";
    $("console").classList.toggle("wp-error", errors > 0);
    $("checks").textContent = "Page checks (" + checks.length + ")";
    for (const id of ["checks", "console"]) $(id).setAttribute("aria-expanded", String(drawer === id));
    const out = $("log");
    out.hidden = !drawer;
    if (!drawer) return;
    const lines = drawer === "console" ? logs : checks.map((text) => ({ level: "check", text }));
    const nodes = lines.map(({ level, text }) => {
      const r = node("div", level + "  " + text);
      r.className = "wp-" + level;
      return r;
    });
    out.replaceChildren(
      ...(nodes.length
        ? nodes
        : [
            node(
              "p",
              drawer === "console"
                ? "No messages from this preview."
                : "No issues found by the basic HTML checks.",
            ),
          ]),
    );
    if (drawer === "console") out.scrollTop = out.scrollHeight;
  }
  window.addEventListener("message", (e) => {
    const d = e.data;
    if (
      !frame ||
      e.source !== frame.contentWindow ||
      e.origin !== "null" ||
      !d ||
      d.id !== runID ||
      typeof d.text !== "string"
    )
      return;
    if (d.kind === "page" && Object.hasOwn(project.files, d.text) && F.ext(d.text) === "html") {
      page = d.text;
      $("page").value = page;
      run();
      return;
    }
    if (d.kind !== "log" || logs.length >= 120 || !["log", "error", "info", "warn", "debug"].includes(d.level))
      return;
    logs.push({ level: d.level, text: d.text.slice(0, 2400) });
    if (d.level === "error") drawer = "console";
    drawLog();
  });
  for (const id of ["console", "checks"])
    $(id).onclick = () => {
      drawer = drawer === id ? "" : id;
      drawLog();
    };
  $("wipe").onclick = () => {
    logs = [];
    drawLog();
  };
  function layout(view) {
    $("work").dataset.view = view;
    for (const button of $("layout").children)
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    editor?.requestMeasure();
  }
  for (const b of $("layout").children) b.onclick = () => layout(b.dataset.view);
  function expand(on) {
    root.classList.toggle("wp-expanded", on);
    $("expand").textContent = on ? "Exit" : "Expand";
    $("expand").setAttribute("aria-pressed", String(on));
    document.documentElement.classList.toggle("wp-fixed", on);
  }
  $("expand").onclick = () => expand(!root.classList.contains("wp-expanded"));
  const divider = $("divider");
  function adjust(n) {
    const v = Math.round(Math.max(25, Math.min(n, 75)));
    $("work").style.setProperty("--wp-split", v + "%");
    divider.setAttribute("aria-valuenow", v);
  }
  divider.onpointerdown = (e) => {
    divider.setPointerCapture(e.pointerId);
    root.classList.add("wp-moving");
  };
  divider.onlostpointercapture = () => root.classList.remove("wp-moving");
  divider.onpointermove = (e) => {
    if (divider.hasPointerCapture(e.pointerId)) {
      const r = $("work").getBoundingClientRect();
      adjust(((e.clientX - r.left) * 100) / r.width);
    }
  };
  divider.ondblclick = () => adjust(50);
  divider.onkeydown = (e) => {
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      adjust(Number(divider.getAttribute("aria-valuenow")) + (e.key === "ArrowLeft" ? -3 : 3));
    }
  };
  $("dark").onchange = $("wrap").onchange = () => {
    root.classList.toggle("wp-light", !$("dark").checked);
    openTab(active, false);
  };
  $("font").oninput = () => {
    $("fontSize").textContent = $("font").value + " px";
    $("editor").style.fontSize = $("font").value + "px";
    editor.requestMeasure();
  };
  for (const [name, fn] of Object.entries({
    undo: C.undo,
    redo: C.redo,
    find: C.openSearchPanel,
    comment: C.toggleComment,
  }))
    $(name).onclick = () => {
      editor.focus();
      fn(editor);
    };
  $("copy").onclick = safely(async () => {
    await navigator.clipboard.writeText(editor.state.doc.toString());
    status("Copied current source");
  });
  $("format").onclick = safely(async () => {
    const file = active,
      snapshot = editor.state;
    if (!window.PZFormat)
      await new Promise((resolve, reject) => {
        const s = node("script");
        s.src = new URL("vendor/format.js", base);
        s.onload = resolve;
        s.onerror = () => reject(Error("Formatter unavailable."));
        document.head.append(s);
      });
    const formatted = await PZFormat.pretty(snapshot.doc.toString(), F.ext(file));
    if (file !== active || editor.state.doc !== snapshot.doc) return status("File changed. Format again.");
    editor.dispatch({ changes: { from: 0, to: snapshot.doc.length, insert: formatted } });
    status("Formatted " + file);
  });

  function saveSoon() {
    clearTimeout(draftTimer);
    if ($("draft").checked) {
      $("draftState").textContent = "Saving…";
      draftTimer = setTimeout(saveDraft, 550);
    } else $("draftState").textContent = "Tab only";
  }
  function saveDraft() {
    if (!$("draft").checked) return;
    try {
      localStorage.setItem(key, JSON.stringify({ expires: Date.now() + day, project: F.validate(project) }));
      $("draftState").textContent = "Draft saved · 24 h";
    } catch {
      $("draftState").textContent = "Draft failed · Save project";
      status("Draft could not be saved. Download a project file.", true);
    }
  }
  function readDraft() {
    try {
      const record = JSON.parse(localStorage.getItem(key));
      if (!record) return null;
      if (!Number.isFinite(record.expires) || record.expires <= Date.now()) {
        localStorage.removeItem(key);
        return null;
      }
      return F.validate(record.project);
    } catch {
      return null;
    }
  }
  function replaceProject(p, trusted) {
    const next = F.validate(p);
    clearTimeout(draftTimer);
    stop();
    project = next;
    active = null;
    states.clear();
    page = "index.html";
    dirty = false;
    drawer = "";
    checks = [];
    logs = [];
    drawLog();
    $("name").value = project.name;
    $("auto").checked = project.auto;
    $("live").checked = trusted;
    $("scripts").checked = true;
    $("remote").checked = false;
    $("isolation").textContent = "Local resources";
    $("draft").checked = false;
    $("draftState").textContent = readDraft() ? "Draft in Settings" : "Tab only";
    pages();
    openTab(page, false);
    layout("split");
    if (trusted) run();
    else status("Paused · Review imported code before running");
  }
  function proceed() {
    return !dirty || confirm("Replace your current edits? Save a project file first to keep them.");
  }
  $("examples").onchange = (e) => {
    const name = e.target.value;
    e.target.value = "";
    if (webExamples[name] && proceed()) replaceProject(webExamples[name], true);
  };
  function modal(which) {
    const names = { manage: "Project files", prefs: "Settings", publish: "Publish a static site" };
    for (const id in names) $(id).hidden = id !== which;
    $("heading").textContent = names[which];
    $("notice").textContent = "";
    $("restore").disabled = !readDraft();
    if (which === "manage") fileList();
    $("modal").showModal();
  }
  $("files").onclick = () => modal("manage");
  $("settings").onclick = () => modal("prefs");
  $("host").onclick = () => modal("publish");
  $("close").onclick = () => $("modal").close();
  $("modal").onclick = (e) => {
    if (e.target !== $("modal")) return;
    const r = e.target.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
  };
  $("draft").onchange = () => {
    clearTimeout(draftTimer);
    if ($("draft").checked) {
      if (readDraft() && !confirm("Replace the existing local draft with this project?")) {
        $("draft").checked = false;
        return;
      }
      saveDraft();
      $("restore").disabled = !readDraft();
    } else {
      saveSoon();
      status("Draft updates off. Delete draft to remove the saved copy.");
    }
  };
  $("restore").onclick = () => {
    const p = readDraft();
    if (!p) return status("No current draft found.", true);
    if (proceed()) {
      $("modal").close();
      replaceProject(p, false);
    }
  };
  $("forget").onclick = safely(() => {
    clearTimeout(draftTimer);
    $("draft").checked = false;
    localStorage.removeItem(key);
    $("restore").disabled = true;
    saveSoon();
    status("Local draft removed.");
  });
  function chooseFile(name) {
    if ($("modal").open) $("modal").close();
    if ($("work").dataset.view === "preview") layout("split");
    openTab(name);
    if (F.ext(name) === "html" && page !== name) {
      page = name;
      pages();
      if ($("live").checked) run();
    }
  }
  function fileList() {
    const list = $("list");
    list.replaceChildren();
    for (const name of F.names(project.files)) {
      const row = node("div");
      row.className = "wp-line";
      const open = node("button", name);
      row.append(open);
      if (F.image(name)) {
        const picture = node("img");
        picture.alt = "";
        picture.src = project.files[name];
        row.prepend(picture);
        open.title = "Insert image reference at cursor";
        open.onclick = () => {
          const text =
            F.ext(active) === "html"
              ? '<img src="' + name + '" alt="">'
              : F.ext(active) === "css"
                ? 'url("' + name + '")'
                : JSON.stringify(name);
          $("modal").close();
          editor.dispatch(editor.state.replaceSelection(text));
          editor.focus();
        };
      } else open.onclick = () => chooseFile(name);
      const dl = node("button", "Save");
      dl.onclick = () =>
        download(
          F.image(name) ? project.files[name] : new Blob([project.files[name]], { type: "text/plain" }),
          name,
        );
      row.append(dl);
      if (name !== "index.html") {
        const remove = node("button", "Remove");
        remove.onclick = () => {
          if (!confirm("Remove " + name + " from this project?")) return;
          delete project.files[name];
          states.delete(name);
          if (active === name) {
            active = null;
            openTab("index.html", false);
          }
          tabs();
          pages();
          fileList();
          changed();
        };
        row.append(remove);
      }
      list.append(row);
    }
  }
  $("create").onclick = safely(() => {
    const name = $("new").value.trim();
    if (!F.valid(name) || F.image(name)) throw Error("Use a name such as contact.html, main.css or cart.js.");
    if (Object.hasOwn(project.files, name)) throw Error("This file already exists.");
    project = F.validate({
      ...project,
      files: { ...project.files, [name]: F.ext(name) === "html" ? webExamples.blank.files["index.html"] : "" },
    });
    $("new").value = "";
    pages();
    chooseFile(name);
    changed();
  });
  function pick(add) {
    adding = add;
    $("input").click();
  }
  $("import").onclick = () => pick(false);
  $("add").onclick = () => pick(true);
  const readImage = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(Error("Unable to read image."));
      reader.readAsDataURL(
        new Blob([file], { type: "image/" + (F.ext(file.name) === "jpg" ? "jpeg" : F.ext(file.name)) }),
      );
    });
  async function loadFiles(files, add) {
    if (!files.length) return;
    if (files.length > 40 || files.reduce((n, f) => n + f.size, 0) > 18000000)
      throw Error("Select up to 40 files, under 18 MB total.");
    let p;
    if (files.length === 1 && F.ext(files[0].name) === "json") {
      if (add) throw Error("Use Open files to restore a JSON project.");
      p = F.validate(JSON.parse(await files[0].text()));
    } else {
      const incoming = {};
      for (const f of files) {
        if (!F.valid(f.name) || Object.hasOwn(incoming, f.name))
          throw Error("Choose distinct HTML, CSS, JS or image names without spaces or folders.");
        incoming[f.name] = F.image(f.name)
          ? await readImage(f)
          : new TextDecoder("utf-8", { fatal: true }).decode(await f.arrayBuffer());
      }
      if (add) {
        const duplicate = F.names(incoming).find((k) => Object.hasOwn(project.files, k));
        if (duplicate && !confirm("Replace matching files including " + duplicate + "?")) return;
        p = F.validate({ ...project, files: { ...project.files, ...incoming } });
      } else {
        const pages = F.names(incoming).filter((n) => F.ext(n) === "html");
        if (!Object.hasOwn(incoming, "index.html") && pages.length === 1) {
          incoming["index.html"] = incoming[pages[0]];
          delete incoming[pages[0]];
        }
        p = F.validate({ name: "Imported site", files: incoming, version: 1, auto: false });
      }
    }
    if (!add && !proceed()) return;
    $("modal").close();
    replaceProject(p, false);
    dirty = true;
  }
  $("input").onchange = safely(async (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    await loadFiles(files, adding);
  });
  root.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
  });
  root.addEventListener(
    "drop",
    safely(async (e) => {
      const files = Array.from(e.dataTransfer.files);
      if (!files.length) return;
      e.preventDefault();
      e.stopPropagation();
      await loadFiles(
        files,
        files.every((f) => F.image(f.name)),
      );
    }),
    true,
  );
  function download(data, name) {
    const link = node("a"),
      object = data instanceof Blob;
    link.href = object ? URL.createObjectURL(data) : data;
    link.download = name;
    link.click();
    if (object) setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  $("save").onclick = safely(() => {
    const p = F.validate(project);
    download(new Blob([JSON.stringify(p)], { type: "application/json" }), F.cleanName(p.name) + ".json");
    dirty = false;
    status("Project downloaded. Reopen it with Open files.");
  });
  $("zip").onclick = safely(async () => {
    if (!window.JSZip) throw Error("ZIP library unavailable. Save a project file instead.");
    $("zip").disabled = true;
    const name = F.cleanName(project.name);
    try {
      const blob = await F.zip(project, C, JSZip);
      download(blob, name + ".zip");
      status("ZIP ready · See Hosting guide to publish");
    } finally {
      $("zip").disabled = false;
    }
  });
  document.addEventListener(
    "keydown",
    (e) => {
      if ($("modal").open) return;
      if (e.key === "Escape" && root.classList.contains("wp-expanded") && !e.defaultPrevented) {
        expand(false);
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || !root.contains(e.target)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        run();
      }
      if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        $("save").click();
      }
    },
    true,
  );
  window.addEventListener("pagehide", () => {
    clearTimeout(draftTimer);
    saveDraft();
  });
  window.addEventListener("beforeunload", (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  replaceProject(webExamples.portfolio, true);
})();
