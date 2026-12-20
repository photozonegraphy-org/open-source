"use strict";
(() => {
  const E = DiffEngine,
    root = document.getElementById("lm"),
    $ = (id) => document.getElementById("dm-" + id),
    all = (q) => [...root.querySelectorAll(q)];
  const on = (id, fn) => ($(id).onclick = fn),
    checked = (id) => $(id).checked;
  const el = (tag, cls = "", text = "") => {
    const n = document.createElement(tag);
    n.className = cls;
    n.textContent = text;
    return n;
  };
  const status = (s) => (document.getElementById("lm-status").textContent = s);
  const error = (s) => {
    $("alert").hidden = !s;
    $("alert").textContent = s;
  };
  const size = (s) => new TextEncoder().encode(s).length.toLocaleString() + " bytes";
  const mobile = matchMedia("(max-width:675px)");
  const box = $("display"),
    limit = 150;
  const demoA = [
    "project: Alpine Journal",
    "version: 1.4",
    "",
    "output:",
    "  format: jpeg",
    "  quality: 82",
    "  width: 1600",
    "",
    "gallery:",
    "  layout: grid",
    "  columns: 3",
    "  showCaptions: false",
    "",
    "delivery:",
    "  public: false",
    "  notify: true",
    "  keepOriginals: true",
    "",
  ].join("\n");
  const demoB = demoA
    .replace("1.4", "1.5")
    .replace("jpeg", "webp")
    .replace("82", "90")
    .replace("1600", "2400")
    .replace("columns: 3", "columns: 4")
    .replace("showCaptions: false", "showCaptions: true\n  lazyLoad: true")
    .replace("  notify: true\n", "");
  let docs = [],
    pane = "compare",
    model,
    selected = 0,
    picks = [],
    history = [],
    future = [],
    page = 0,
    rows = [],
    starts = [],
    timer,
    revision = 0,
    slot = 0,
    content = "",
    sample = false;
  function doc(text = "", name = "") {
    return { text: E.normalize(text), name, crlf: /\r\n/.test(text) };
  }
  function setPane(next) {
    pane = next;
    for (const b of all("[data-pane]")) b.setAttribute("aria-pressed", b.dataset.pane === pane);
    $("files").hidden = pane === "patch" || pane === "result";
    $("edit").hidden = pane !== "edit";
    $("compare").hidden = pane !== "compare";
    $("output").hidden = pane === "compare" || pane === "edit";
    $("copy").textContent = pane === "patch" ? "Copy patch" : "Copy result";
    $("download").textContent = pane === "patch" ? "Download patch" : "Download result";
    refreshOutput();
  }
  function refreshOutput() {
    const patch = pane === "patch";
    const line = $("eol").value;
    const crlf = line === "crlf" || (line === "auto" && docs[0].crlf);
    content = model
      ? patch
        ? E.patch(model, picks, docs[0].name, +$("context").value)
        : E.merge(model, picks)
      : "";
    if (!patch && crlf) content = content.replaceAll("\n", "\r\n");
    $("preview").value = $("output").hidden ? "" : content;
    $("copy").disabled = $("download").disabled = !model || (patch && !content);
    $("bytes").textContent = model ? size(content) + " · " + (patch || !crlf ? "LF" : "CRLF") : "";
    if (!model) {
      status("Check the input sizes.");
      return;
    }
    if (!model.changes.length && pane === "compare") {
      status(
        model.ignored
          ? "No changes under the current rules. " + model.ignored + " matched lines keep the original text."
          : docs[0].text
            ? "Both texts match after normalizing line endings."
            : "Open files or edit the inputs to begin.",
      );
      return;
    }
    status(
      patch
        ? content
          ? "Unified diff from A to the merged text. Check the path before applying."
          : "No changes to export as a patch."
        : pane === "edit"
          ? "Paste or type on either side. Editing resets merge choices."
          : pane === "result"
            ? "Preview of the merged result. Switch to Compare to change your choices."
            : (model.coarse ? "Large unmatched sections were grouped. " : "") +
              (model.ignored ? model.ignored + " ignored lines kept from A. " : "") +
              "The result uses B for each change unless you choose otherwise.",
    );
  }
  function controls() {
    const t = model?.changes[selected];
    $("current").textContent = t ? "Change " + (selected + 1) + " of " + model.changes.length : "No changes";
    $("prev").disabled = !t || selected === 0;
    $("next").disabled = !t || selected === model.changes.length - 1;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("all").disabled = !t;
    for (const id of ["a", "b", "both"]) {
      $(id).disabled = !t || (id === "both" && (!t.a.length || !t.b.length));
      $(id).setAttribute("aria-pressed", !!t && id === picks[selected]);
    }
  }
  function compute() {
    clearTimeout(timer);
    error("");
    model = null;
    selected = 0;
    page = 0;
    history = [];
    future = [];
    for (const [i, d] of docs.entries()) {
      $("name" + i).textContent = d.name || (!i ? "Original" : "Revised");
      $("size" + i).textContent = size(d.text) + (d.crlf ? " · CRLF" : " · LF");
    }
    try {
      model = E.diff(docs[0].text, docs[1].text, { space: $("space").value, fold: checked("fold") });
      picks = model.changes.map(() => "b");
      $("summary").replaceChildren(
        el("span", "", model.changes.length + (model.changes.length === 1 ? " change" : " changes")),
        el("span", "dm-adds", "+" + model.added),
        el("span", "dm-dels", "−" + model.removed),
      );
    } catch (e) {
      error(e.message);
      $("summary").textContent = "Check inputs";
    }
    build();
    refreshOutput();
  }
  function single() {
    return checked("unified") || mobile.matches;
  }
  function build() {
    rows = [];
    starts = [];
    if (model)
      for (const t of model.blocks) {
        if (t.same && checked("compact")) {
          rows.push({ gap: t.a.length });
          continue;
        }
        if (!t.same) starts[t.id] = rows.length;
        if (single() && !t.same) {
          for (let i = 0; i < t.a.length; i++) rows.push({ t, i, side: 0 });
          for (let i = 0; i < t.b.length; i++) rows.push({ t, i, side: 1 });
        } else for (let i = 0; i < Math.max(t.a.length, t.b.length); i++) rows.push({ t, i });
      }
    page = Math.floor((starts[selected] || 0) / limit);
    render();
    box.scrollTop = 0;
    if (pane === "compare") reveal();
  }
  function visible(s) {
    return checked("invisible") ? s.replaceAll(" ", "·").replaceAll("\t", "→   ") : s;
  }
  function cell(t, i, side, parts) {
    const line = (side ? t.b : t.a)[i];
    if (line === undefined) return el("div", "dm-cell pad");
    const choice = picks[t.id];
    const picked = !t.same && (choice === "both" || choice === (side ? "b" : "a"));
    const c = el("div", "dm-cell " + (t.same ? "" : side ? "plus" : "minus") + (picked ? " chosen" : ""));
    const lineNo = (side ? t.y : t.x) + i + 1;
    const mark = t.same ? "" : side ? "+" : "−";
    const code = el("code");
    if (parts) for (const v of parts) code.append(el(v.changed ? "mark" : "span", "", visible(v.text)));
    else code.textContent = visible(line.replace(/\n$/, ""));
    if (!line.endsWith("\n")) code.append(el("small", "", "No final newline"));
    else if (checked("invisible")) code.append(el("small", "", "↵"));
    c.append(el("b", "", String(lineNo)), el("i", "", mark), code);
    if (!t.same && i === 0 && picked) {
      const tag = el("small", "dm-kept", "✓");
      tag.title = "Included in result";
      tag.setAttribute("aria-label", "Included in result");
      c.append(tag);
    }
    return c;
  }
  function render() {
    controls();
    box.replaceChildren();
    box.classList.toggle("single", single());
    box.classList.toggle("nowrap", !checked("wrap"));
    const count = Math.max(1, Math.ceil(rows.length / limit));
    page = Math.min(count - 1, page);
    $("page").textContent = page + 1 + " / " + count;
    $("back").disabled = page === 0;
    $("forward").disabled = page === count - 1;
    $("note").textContent = single()
      ? "− Original  /  + Revised · Unified view"
      : "Select a colored block to choose the version to keep.";
    const frag = document.createDocumentFragment();
    let group = null,
      prior = -1;
    for (const { gap, t, i, side } of rows.slice(page * limit, (page + 1) * limit)) {
      if (gap) {
        frag.append(el("p", "dm-gap", gap + " unchanged lines"));
        continue;
      }
      const row = el("div", "dm-row");
      let parts = null;
      if (!t.same && checked("words") && t.a[i] !== undefined && t.b[i] !== undefined)
        parts = E.inline(t.a[i].replace(/\n$/, ""), t.b[i].replace(/\n$/, ""));
      for (const k of single() ? [side ?? 0] : [0, 1]) row.append(cell(t, i, k, parts?.[k]));
      if (t.same) frag.append(row);
      else {
        if (prior !== t.id) {
          prior = t.id;
          group = el("div", "dm-hunk" + (selected === t.id ? " active" : ""));
          group.dataset.index = t.id;
          group.tabIndex = 0;
          group.setAttribute("role", "button");
          group.setAttribute("aria-label", "Change " + (t.id + 1) + " · using " + picks[t.id].toUpperCase());
          group.setAttribute("aria-pressed", String(selected === t.id));
          group.onclick = () => {
            if (!getSelection()?.toString()) focusChange(t.id, false);
          };
          group.onkeydown = (e) => {
            if (["Enter", " "].includes(e.key)) {
              e.preventDefault();
              focusChange(t.id, false);
            }
          };
          frag.append(group);
        }
        group.append(row);
      }
    }
    if (!rows.length)
      frag.append(
        el(
          "p",
          "",
          model ? "Paste two texts under Edit inputs or open one or two files." : "Check the input limits.",
        ),
      );
    box.append(frag);
  }
  function reveal() {
    const active = box.querySelector(".active");
    if (!active) return;
    const r = active.getBoundingClientRect(),
      b = box.getBoundingClientRect();
    if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - 50;
  }
  function focusChange(id, scroll = true) {
    if (!model?.changes[id]) return;
    selected = id;
    if (scroll && page !== Math.floor(starts[id] / limit)) {
      page = Math.floor(starts[id] / limit);
      render();
    }
    for (const b of box.querySelectorAll(".dm-hunk")) {
      const on = +b.dataset.index === selected;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    controls();
    if (scroll) reveal();
  }
  function action(change, back = false) {
    for (const [i, old, value] of change.entries) picks[i] = back ? old : value;
    selected = change.index;
    if (!rows.slice(page * limit, (page + 1) * limit).some((r) => r.t?.id === selected))
      page = Math.floor(starts[selected] / limit);
    render();
    reveal();
    refreshOutput();
  }
  function pick(id, whole = false) {
    const entries = [];
    for (let i = 0; i < picks.length; i++)
      if ((i === selected || whole) && id !== picks[i]) entries.push([i, picks[i], id]);
    if (!entries.length) return;
    const change = { index: selected, entries };
    history.push(change);
    if (history.length > 60) history.shift();
    future = [];
    action(change);
  }
  for (const id of ["a", "b", "both"]) on(id, () => pick(id));
  $("all").onchange = (e) => {
    if (e.target.value) pick(e.target.value, true);
    e.target.value = "";
  };
  on("undo", () => {
    if (history.length) {
      const c = history.pop();
      future.push(c);
      action(c, true);
    }
  });
  on("redo", () => {
    if (future.length) {
      const c = future.pop();
      history.push(c);
      action(c);
    }
  });
  on("prev", () => focusChange(selected - 1));
  on("next", () => focusChange(selected + 1));
  for (const [id, d] of [
    ["forward", 1],
    ["back", -1],
  ])
    on(id, () => {
      page += d;
      const change = rows.slice(page * limit, (page + 1) * limit).find((r) => r.t && !r.t.same);
      if (change) selected = change.t.id;
      render();
      box.scrollTop = 0;
    });
  for (const b of all("[data-pane]"))
    b.onclick = () => {
      if (!model) compute();
      setPane(b.dataset.pane);
      if (pane === "compare") reveal();
    };
  on("options", () => {
    $("optionsPanel").hidden = !$("optionsPanel").hidden;
    $("options").setAttribute("aria-expanded", String(!$("optionsPanel").hidden));
  });
  for (const id of ["fold", "space"]) $(id).onchange = compute;
  for (const id of ["unified", "words", "wrap", "compact"]) $(id).onchange = build;
  for (const id of ["context", "eol"]) $(id).onchange = refreshOutput;
  mobile.addEventListener("change", build);

  function replace(next, example = false) {
    revision++;
    sample = example;
    docs = next;
    docs.forEach((d, i) => {
      $("input" + i).value = d.text;
    });
    compute();
    setPane("compare");
    box.scrollTop = 0;
    reveal();
  }
  function prepareExample() {
    $("fold").checked = false;
    $("space").value = "exact";
    $("eol").value = "auto";
    $("compact").checked = false;
    replace([doc(demoA, "gallery.yml"), doc(demoB, "gallery-updated.yml")], true);
  }
  on("example", prepareExample);
  on("swap", () => replace([docs[1], docs[0]], sample));
  on("clear", () => {
    replace([doc(), doc()]);
    setPane("edit");
    $("input0").focus();
  });
  for (const i of [0, 1]) {
    const input = $("input" + i);
    input.oninput = () => {
      revision++;
      sample = false;
      docs[i] = { ...docs[i], text: input.value };
      clearTimeout(timer);
      model = null;
      content = "";
      $("preview").value = "";
      $("summary").textContent = "Comparing…";
      $("bytes").textContent = "";
      $("copy").disabled = $("download").disabled = true;
      timer = setTimeout(compute, 160);
    };
    input.onpaste = (e) => {
      if (
        e.clipboardData &&
        new TextEncoder().encode(e.clipboardData.getData("text/plain")).length > E.maxBytes
      ) {
        e.preventDefault();
        error("Paste up to 2 MiB on each side.");
      } else if (input.value === (i ? demoB : demoA) && input.selectionStart === input.selectionEnd)
        input.select();
    };
    on("open" + i, () => choose(i));
  }
  function choose(i) {
    slot = i;
    $("file").click();
  }
  on("open", () => choose(-1));
  $("file").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    read(files, slot);
  };
  async function read(files, index) {
    if (!files.length) return;
    const version = ++revision;
    try {
      if (files.length > 2) throw Error("Choose up to two files.");
      const loaded = await Promise.all(
        files.map(async (f) => {
          if (f.size > E.maxBytes) throw Error("Choose files up to 2 MiB per side.");
          let text;
          try {
            text = new TextDecoder("utf-8", { fatal: true }).decode(await f.arrayBuffer());
          } catch {
            throw Error("Could not read " + f.name + ". Use UTF-8 plain text.");
          }
          if (text.includes("\0")) throw Error("Binary or UTF-16 file detected. Choose UTF-8 plain text.");
          const d = doc(text, f.name);
          E.lines(d.text);
          return d;
        }),
      );
      if (version !== revision) return;
      if (loaded.length === 2) replace(loaded);
      else {
        const pair = sample ? [doc(), doc()] : docs.slice();
        const target = index >= 0 ? index : pair[0].name || pair[0].text ? 1 : 0;
        pair[target] = loaded[0];
        replace(pair);
        if (!pair[1 - target].name && !pair[1 - target].text) {
          setPane("edit");
          $("input" + (1 - target)).focus();
        }
      }
    } catch (e) {
      if (version === revision) error(e.message);
    }
  }
  root.ondragover = (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      root.classList.add("lm-drop");
    }
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    root.classList.remove("lm-drop");
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    const area = e.target.closest("[data-side]");
    read([...e.dataTransfer.files], area ? +area.dataset.side : -1);
  };
  on("copy", async () => {
    try {
      await navigator.clipboard.writeText(content);
      status("Copied to clipboard.");
    } catch {
      status("Clipboard unavailable. Select text in the preview or use Download.");
    }
  });
  on("download", () => {
    const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
    const a = el("a");
    a.href = url;
    a.download = pane === "patch" ? "changes.patch" : "merged.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  function expand(on) {
    root.classList.toggle("lm-big", on);
    $("full").textContent = on ? "Close" : "Expand";
  }
  on("full", () => expand(!root.classList.contains("lm-big")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") expand(false);
  });
  prepareExample();
})();
