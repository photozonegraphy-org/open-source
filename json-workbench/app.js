"use strict";
(() => {
  const E = WorkbenchEngine,
    root = document.getElementById("lm"),
    $ = (k) => document.getElementById("jw-" + k),
    all = (q) => [...root.querySelectorAll(q)],
    input = $("input"),
    display = $("display");
  const blank = () => ({ text: "", lines: false });
  let docs = [blank(), blank()],
    active = 0,
    mode = "json",
    output = null,
    error,
    timer,
    revision = 0;
  const examples = [
    '{"request_id":9321084291132456789,\n "customer":{"name":"Avery Lee","email":"avery@example.com"},\n "orders":[\n   {"id":104,"item":"Photo book","qty":2,"paid":true},\n   {"id":105,"item":"Art print","qty":1,"paid":false}\n ],\n "currency":"USD","delivery":null}',
    '{"request_id":9321084291132456790,\n "customer":{"name":"Avery Lee","email":"avery@example.com"},\n "orders":[\n   {"id":104,"item":"Photo book","qty":2,"paid":true},\n   {"id":105,"item":"Art print","qty":3,"paid":true}\n ],\n "currency":"USD","delivery":"express"}',
  ];
  function status(s, bad = false) {
    const el = document.getElementById("lm-status");
    el.textContent = s;
    el.classList.toggle("bad", bad);
  }
  function element(tag, s, cls) {
    const el = document.createElement(tag);
    el.textContent = s;
    if (cls) el.className = cls;
    return el;
  }
  function preview(text, code = true) {
    const pre = element("pre", "");
    const cut = text.length > 150000;
    const part = cut ? text.slice(0, 150000) : text;
    if (code && part.length < 45000) {
      const tokens = /"(?:\\.|[^"\\])*"\s*:?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g;
      let last = 0;
      for (const match of part.matchAll(tokens)) {
        const s = match[0];
        pre.append(
          part.slice(last, match.index),
          element(
            "span",
            s,
            s[0] === '"' ? (s.endsWith(":") ? "jw-key" : "jw-str") : /^[tfn]/.test(s) ? "jw-bool" : "jw-num",
          ),
        );
        last = match.index + s.length;
      }
      pre.append(part.slice(last));
    } else pre.textContent = part;
    display.append(pre);
    if (cut)
      display.prepend(
        element(
          "p",
          "Preview limited to 150,000 characters. Copy and Download include the full result.",
          "jw-note",
        ),
      );
  }
  function pages(rows, draw) {
    let pos = 0;
    const more = element("button", "Show next 100", "jw-more");
    function add() {
      more.remove();
      const batch = document.createDocumentFragment();
      for (const row of rows.slice(pos, pos + 100)) batch.append(draw(row));
      pos += 100;
      display.append(batch);
      if (pos < rows.length) display.append(more);
    }
    more.onclick = add;
    add();
  }
  function explore(node, sort) {
    if (!node.items?.length) {
      preview(E.format(node));
      return;
    }
    pages(E.entries(node, sort), ([key, v]) => {
      const b = element("button", "", "jw-node");
      const repr = v.items ? v.items.length + " " + (v.kind === "array" ? "items" : "fields") : v.raw;
      b.append(
        element("span", node.kind === "array" ? "[" + key + "]" : JSON.stringify(key), "jw-key"),
        element("span", repr.slice(0, 160)),
        element("small", v.kind + " ›"),
      );
      b.title = "Open " + key;
      b.onclick = () => {
        $("path").value += "/" + E.pointerKey(key);
        render();
      };
      return b;
    });
  }
  function changes(rows) {
    if (!rows.length) display.append(element("p", "No differences at this path.", "jw-note"));
    pages(rows, (r) => {
      const row = element("div", "", "jw-change");
      row.append(element("strong", r.op.toUpperCase() + "   " + (r.path || "(root)")));
      for (const [key, tag, sign] of [
        ["old", "del", "− "],
        ["value", "ins", "+ "],
      ])
        if (r[key]) {
          const full = E.format(r[key], "");
          row.append(element(tag, sign + full.slice(0, 500) + (full.length > 500 ? "…" : "")));
        }
      return row;
    });
  }
  function clearOutput() {
    output = null;
    $("copy").disabled = $("download").disabled = true;
    display.replaceChildren();
    $("info").textContent = $("meta").textContent = "";
  }
  function getDoc(idx) {
    const doc = docs[idx];
    if (!doc.text.trim()) throw Error("Add JSON to Input " + (idx ? "B" : "A") + ".");
    if (!doc.result) doc.result = E.parse(doc.text, doc.lines);
    return doc.result;
  }
  function render() {
    clearTimeout(timer);
    clearOutput();
    error = null;
    $("link").disabled = !$("path").value;
    $("locate").hidden = true;
    $("valid").classList.remove("bad");
    for (const b of all("[data-mode]")) b.setAttribute("aria-pressed", b.dataset.mode === mode);
    $("copy").textContent = mode === "diff" ? "Copy patch" : "Copy";
    $("privacy").hidden = !$("mask").checked;
    const path = $("path").value,
      sort = $("sort").checked;
    $("root").disabled = $("parent").disabled = !path;
    const indent = $("indent").value === "tab" ? "\t" : " ".repeat(+$("indent").value);
    const masked = $("mask").checked;
    let total = 0;
    function resolve(idx) {
      let n = getDoc(idx).root;
      if (masked) {
        const result = E.mask(n, $("keys").value.split(","));
        total += result.total;
        n = result.root;
      }
      return E.at(n, path);
    }
    let parsed;
    try {
      parsed = getDoc(active);
      $("valid").textContent =
        "✓ Valid " +
        (docs[active].lines ? "JSON Lines" : "JSON") +
        " · " +
        parsed.count.toLocaleString() +
        " values";
    } catch (e) {
      error = e;
      $("valid").textContent = e.line
        ? "Line " + e.line + ", col " + e.column + " · " + e.message
        : e.message;
      $("valid").classList.toggle("bad", !!input.value);
      $("locate").hidden = e.at === undefined;
      display.append(
        element(
          "p",
          input.value ? "Fix the input to see a result." : "Paste JSON into the editor or open a UTF-8 file.",
          "jw-note",
        ),
      );
      return;
    }
    try {
      const n = resolve(active);
      let text,
        ext = "json",
        mime = "application/json",
        info = "";
      if (mode === "diff") {
        let other;
        try {
          other = resolve(1 - active);
        } catch (e) {
          throw Error(
            "Input " + (active ? "A" : "B") + " · " + (e.line ? "line " + e.line + " · " : "") + e.message,
          );
        }
        const rows = active ? E.compare(other, n) : E.compare(n, other);
        if (masked || path)
          display.append(
            element(
              "p",
              "The patch applies to " +
                (masked ? "redacted " : "") +
                (path ? "values at the selected path." : "documents."),
              "jw-note",
            ),
          );
        text = E.format(E.patch(rows), indent);
        changes(rows);
        info = rows.length + " changes · ";
      } else if (mode === "csv") {
        text = E.csv(n);
        ext = "csv";
        mime = "text/csv";
        preview(text, false);
      } else if (mode === "types") {
        text = E.typeScript(n);
        ext = "ts";
        mime = "text/plain";
        preview(text, false);
      } else if (mode === "lines") {
        text = (
          n.kind === "array" ? n.items.map(([, child]) => E.format(child, "", sort)) : [E.format(n, "", sort)]
        ).join("\n");
        ext = "jsonl";
        mime = "application/x-ndjson";
        preview(text);
      } else {
        text = E.format(n, indent, sort);
        if (mode === "tree") explore(n, sort);
        else preview(text);
      }
      output = { text, ext, mime };
      $("info").textContent =
        info + E.bytes(text).toLocaleString() + " bytes" + (masked ? " · " + total + " redacted" : "");
      $("meta").textContent =
        "Depth " + parsed.depth + " · " + E.bytes(input.value).toLocaleString() + " input bytes";
      $("copy").disabled = $("download").disabled = false;
      display.scrollTop = display.scrollLeft = 0;
    } catch (e) {
      clearOutput();
      display.append(element("p", e.message, "jw-note"));
    }
  }
  function position() {
    const s = input.value.slice(0, input.selectionStart);
    $("pos").textContent = "Ln " + s.split("\n").length + " · Col " + (s.length - s.lastIndexOf("\n"));
  }
  function gutter() {
    const count = input.value.split("\n").length;
    $("numbers").textContent = count > 20000 ? "" : Array.from({ length: count }, (_, i) => i + 1).join("\n");
    $("numbers").scrollTop = input.scrollTop;
    position();
  }
  function show(index) {
    active = index;
    input.value = docs[active].text;
    input.setAttribute("aria-label", "Input " + (active ? "B" : "A"));
    $("format").value = docs[active].lines ? "lines" : "json";
    for (const b of all("[data-doc]")) b.setAttribute("aria-pressed", +b.dataset.doc === active);
    input.setSelectionRange(0, 0);
    input.scrollTop = input.scrollLeft = 0;
    gutter();
    render();
  }
  function update() {
    revision++;
    docs[active] = { text: input.value, lines: $("format").value === "lines" };
    clearOutput();
    $("valid").textContent = "Checking…";
    $("locate").hidden = true;
    error = null;
    status(
      docs[1 - active].example
        ? "The other input still contains the example. Replace it to compare your own files."
        : "Edits stay in this tab.",
    );
    gutter();
    clearTimeout(timer);
    timer = setTimeout(render, 160);
  }
  input.oninput = update;
  input.onscroll = () => ($("numbers").scrollTop = input.scrollTop);
  input.onkeyup = input.onclick = input.onselect = position;
  input.addEventListener("paste", (e) => {
    if (e.clipboardData && E.bytes(e.clipboardData.getData("text/plain")) > E.limit) {
      e.preventDefault();
      status("Paste up to 2 MiB per document.", true);
    } else if (docs[active].example && input.selectionStart === input.selectionEnd) {
      input.select();
    }
  });
  $("format").onchange = update;
  for (const b of all("[data-doc]")) b.onclick = () => show(+b.dataset.doc);
  for (const b of all("[data-mode]"))
    b.onclick = () => {
      mode = b.dataset.mode;
      render();
    };
  $("locate").onclick = () => {
    if (error?.at === undefined) return;
    input.focus();
    input.setSelectionRange(error.at, error.at + 1);
    input.scrollTop = (error.line - 1) * 23 - input.clientHeight / 2;
    position();
  };
  for (const k of ["indent", "sort", "mask", "path", "keys"]) $(k).oninput = render;
  $("swap").onclick = () => {
    revision++;
    docs.reverse();
    show(active);
    status("Inputs swapped. Diff runs from A to B.");
  };
  $("parent").onclick = () => {
    $("path").value = $("path").value.slice(0, $("path").value.lastIndexOf("/"));
    render();
  };
  $("root").onclick = () => {
    $("path").value = "";
    render();
  };
  function reset(sample) {
    revision++;
    mode = "json";
    $("path").value = "";
    $("keys").value = $("keys").defaultValue;
    $("sort").checked = $("mask").checked = false;
    $("indent").value = "2";
    docs = examples.map((text) => (sample ? { text, lines: false, example: true } : blank()));
    show(0);
    status(
      sample
        ? "Example responses loaded. Choose Diff A → B to see what changed."
        : "Cleared. Paste into either input or open up to two files.",
    );
  }
  $("example").onclick = () => reset(true);
  $("clear").onclick = () => {
    reset(false);
    input.focus();
  };
  $("open").onclick = () => $("file").click();
  async function load(files) {
    if (!files.length) return;
    if (files.length > 2) {
      status("Choose one file or a pair to compare.", true);
      return;
    }
    const id = ++revision,
      slot = active;
    try {
      const opened = await Promise.all(
        files.map(async (f) => {
          if (f.size > E.limit) throw Error("Choose files up to 2 MiB each.");
          const text = new TextDecoder("utf-8", { fatal: true })
            .decode(await f.arrayBuffer())
            .replace(/\r\n?/g, "\n");
          return { text, lines: /\.(jsonl|ndjson)$/i.test(f.name) };
        }),
      );
      if (id !== revision) return;
      if (opened.length === 2) {
        docs = opened;
        mode = "diff";
      } else {
        docs[slot] = opened[0];
        if (docs[1 - slot].example) docs[1 - slot] = blank();
        if (mode !== "diff") mode = "json";
      }
      $("path").value = "";
      show(opened.length === 2 ? 0 : slot);
      status(
        files.length === 2
          ? "Opened both files in selection order."
          : "Opened " + files[0].name + " in Input " + (slot ? "B" : "A") + ".",
      );
    } catch (e) {
      if (id === revision) status("Could not open file. " + e.message, true);
    }
  }
  $("file").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    load(files);
  };
  root.ondragover = (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      root.classList.add("lm-drop");
    }
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    root.classList.remove("lm-drop");
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      load([...e.dataTransfer.files]);
    }
  };
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      status("Copied to clipboard.");
    } catch {
      status("Clipboard unavailable. Select the output manually or download it.", true);
    }
  }
  $("copy").onclick = () => {
    if (output) copy(output.text);
  };
  $("link").onclick = () => copy($("path").value);
  $("download").onclick = () => {
    if (!output) return;
    const url = URL.createObjectURL(new Blob([output.text], { type: output.mime + ";charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = (mode === "diff" ? "changes" : "output") + "." + output.ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  function expand(on) {
    root.classList.toggle("lm-big", on);
    $("expand").textContent = on ? "Close" : "Expand";
  }
  $("expand").onclick = () => expand(!root.classList.contains("lm-big"));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") expand(false);
  });
  reset(true);
})();
