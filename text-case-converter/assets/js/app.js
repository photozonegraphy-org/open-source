/* PhotoZone Text Case Converter | MIT */
(() => {
  "use strict";
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("tc-" + id),
    field = $("text"),
    E = window.PhotoZoneEditor,
    P = window.PhotoZoneProof;
  const value = (id) => $(id).value,
    yes = (id) => $(id).checked,
    text = () => field.value;
  const limit = 100000;
  const example =
    "the art of everyday photography\n\nWe was ready to recieve the first prints. The light was very good, but we needed  more time in order to finish the the edit.\n\nCan you send a exampel of the final outcome? Visit https://studio.example/Portfolio or write to Hello@studio.example.";
  let history = [],
    future = [],
    revision = 0,
    pending,
    worker,
    workerId = 0,
    spelling = [],
    rules = [],
    kind = "All",
    dismissed = new Set(),
    ignored = new Set(),
    state = "",
    stats = null,
    typing = 0,
    before = null,
    fileVersion = 0;
  const node = (tag, label) => {
    const el = document.createElement(tag);
    el.textContent = label;
    return el;
  };
  function btn(label, fn) {
    const b = node("button", label);
    b.onclick = fn;
    b.dataset.track = "Text editor action";
    return b;
  }
  function status(message) {
    $("status").textContent = message;
  }
  const format = (n) => n.toLocaleString("en-US");
  function snapshot() {
    return { text: text(), a: field.selectionStart, b: field.selectionEnd };
  }
  function push(s) {
    history.push(s);
    if (history.length > 40) history.shift();
    future = [];
  }
  function place(s) {
    field.value = s.text;
    field.focus({ preventScroll: true });
    field.setSelectionRange(s.a, s.b);
    typing = 0;
    refresh();
  }
  function undo(redo = false) {
    const from = redo ? future : history,
      to = redo ? history : future;
    if (!from.length) return;
    to.push(snapshot());
    place(from.pop());
    status(redo ? "Change restored." : "Change undone.");
  }
  function edit(a, b, insert, message, select = false) {
    const s = snapshot(),
      next = s.text.slice(0, a) + insert + s.text.slice(b);
    if (next.length > limit) {
      status("That change exceeds the 100,000 character editor limit.");
      return;
    }
    if (next === s.text) {
      status("No changes needed.");
      return;
    }
    push(s);
    place({ text: next, a: select ? a : a + insert.length, b: a + insert.length });
    status(message);
  }
  function replaceText(str, message) {
    if (str.length > limit) {
      status("Use up to 100,000 UTF-16 units. The original text is unchanged.");
      return;
    }
    if (text() && str !== text()) {
      const id = revision;
      $("status").replaceChildren(
        node("span", "Replace this draft? "),
        btn("Replace draft", () => {
          if (id !== revision) {
            status("The draft changed. Open the file again.");
            return;
          }
          edit(0, text().length, str, message);
        }),
        btn("Keep current", () => status("Current draft kept.")),
      );
      $("status").scrollIntoView({ block: "nearest" });
      return;
    }
    edit(0, text().length, str, message);
  }
  field.addEventListener("beforeinput", (e) => {
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") {
      e.preventDefault();
      undo(e.inputType === "historyRedo");
      return;
    }
    before = snapshot();
  });
  let last = snapshot();
  field.addEventListener("input", (e) => {
    const s = before || last;
    before = null;
    if (text().length > limit) {
      place(s);
      status("Input exceeds 100,000 UTF-16 units. Nothing was truncated.");
      return;
    }
    if (e.inputType !== "insertText" || Date.now() - typing > 650 || s.a !== last.a || s.b !== last.b) push(s);
    typing = e.inputType === "insertText" ? Date.now() : 0;
    status("");
    refresh();
  });
  field.onkeydown = (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === "z" || k === "y") {
      e.preventDefault();
      undo(k === "y" || e.shiftKey);
    }
    if (k === "f") {
      e.preventDefault();
      $("replace").open = true;
      $("find").focus();
    }
  };
  $("undo").onclick = () => undo();
  $("redo").onclick = () => undo(true);
  $("clear").onclick = () => edit(0, text().length, "", "Text cleared. Undo to restore.");
  $("example").onclick = () => replaceText(example, "Example loaded. Review each suggested edit.");
  $("copy").onclick = async () => {
    const { text: s, a, b } = snapshot();
    try {
      await navigator.clipboard.writeText(a === b ? s : s.slice(a, b));
      status(a === b ? "Text copied." : "Selection copied.");
    } catch {
      field.focus();
      if (a === b) field.select();
      status("Clipboard access blocked. Copy the selection manually.");
    }
  };
  $("save").onclick = () => {
    const url = URL.createObjectURL(new Blob([text()], { type: "text/plain;charset=utf-8" }));
    const a = node("a", "");
    a.href = url;
    a.download = "photozone-text.txt";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  };
  async function loadFile(file) {
    if (!file) return;
    if (!/\.(txt|md|csv)$/i.test(file.name) || file.size > 400000) {
      status("Choose one UTF-8 TXT, MD or CSV file up to 400 KB.");
      return;
    }
    const id = ++fileVersion;
    try {
      const str = new TextDecoder("utf-8", { fatal: true })
        .decode(await file.arrayBuffer())
        .replace(/\r\n?/g, "\n");
      if (str.includes("\0")) throw Error();
      if (id === fileVersion) replaceText(str, "Text imported.");
    } catch {
      status("Could not read this file. Choose a UTF-8 text file.");
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    loadFile(e.target.files[0]);
    e.target.value = "";
  };
  document.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
  });
  document.addEventListener("drop", (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (e.dataTransfer.files.length === 1) loadFile(e.dataTransfer.files[0]);
    else status("Drop one file at a time.");
  });
  function convert(mode) {
    let { text: s, a, b } = snapshot();
    const selected = a !== b;
    if (!selected) {
      a = 0;
      b = s.length;
    }
    const converted = E.transform(s.slice(a, b), mode, {
      locale: value("locale"),
      protect: yes("protect"),
      acronyms: yes("acronyms"),
    });
    edit(a, b, converted, selected ? "Selection updated." : "Text updated.", selected);
  }
  for (const b of root.querySelectorAll("[data-case]")) b.onclick = () => convert(b.dataset.case);
  $("apply").onclick = () => convert(value("extra"));
  function tab(name) {
    for (const b of root.querySelectorAll("[data-tab]")) {
      const selected = b.dataset.tab === name;
      $(b.dataset.tab).hidden = !selected;
      b.setAttribute("aria-pressed", String(selected));
    }
    if (name === "words") choice();
  }
  for (const b of root.querySelectorAll("[data-tab]")) b.onclick = () => tab(b.dataset.tab);
  function focusRange(a, b) {
    field.focus();
    field.setSelectionRange(a, b);
    if (field.scrollHeight > field.clientHeight) {
      const prefix = text().slice(0, a),
        sizing = field.cloneNode(false);
      sizing.removeAttribute("id");
      sizing.className = "tc-measure";
      sizing.setAttribute("aria-hidden", "true");
      sizing.tabIndex = -1;
      sizing.value = prefix + "|";
      field.after(sizing);
      sizing.style.width = field.offsetWidth + "px";
      field.scrollTop = Math.max(0, sizing.scrollHeight - field.clientHeight / 2);
      sizing.remove();
    }
    selection();
  }
  function selection() {
    const { text: s, a, b } = snapshot();
    $("target").textContent = a === b ? "Whole text" : format(b - a) + " selected";
    $("copy").textContent = a === b ? "Copy text" : "Copy selection";
    const word = s.slice(a, b);
    if (/^[a-z]{1,32}$/i.test(word)) $("lookup").value = word;
    if (!$("words").hidden) choice();
  }
  field.addEventListener("select", selection);
  field.addEventListener("click", selection);
  field.addEventListener("keyup", selection);
  function choice() {
    const word = value("lookup").trim(),
      target = $("alts");
    target.replaceChildren();
    if (!word) {
      target.append(node("p", "Select a word or try “good”, “help” or “photo”."));
      return;
    }
    const options = P.alternatives(word);
    if (!options.length) {
      target.append(node("p", "No alternatives in the local collection for this word."));
      return;
    }
    const { a, b } = snapshot();
    if (text().slice(a, b).toLowerCase() !== word.toLowerCase()) {
      target.append(node("p", options.join(" · ")));
      const match = E.matches(text(), word, false, true)[0];
      if (match) target.append(btn("Select in text", () => focusRange(match.start, match.end)));
      return;
    }
    for (const option of options)
      target.append(
        btn(option, () => {
          if (text().slice(a, b).toLowerCase() === word.toLowerCase())
            edit(a, b, P.matchCase(text().slice(a, b), option), "Word changed.", true);
        }),
      );
  }
  $("lookup").oninput = choice;
  function metrics() {
    stats = E.stats(text(), value("locale"));
    const time = Math.floor(stats.seconds / 60) + "m " + (stats.seconds % 60) + "s";
    $("counts").replaceChildren(
      ...[format(stats.words) + " words", format(stats.characters) + " characters", time + " read"].map((s) =>
        node("span", s),
      ),
    );
    const list = $("metrics");
    list.replaceChildren();
    for (const [name, n] of Object.entries({
      Words: stats.words,
      Characters: stats.characters,
      "Distinct words": stats.unique,
      Sentences: stats.sentences,
      Paragraphs: stats.paragraphs,
      Lines: stats.lines,
      "UTF-8 bytes": stats.bytes,
      "Reading time": time,
    }))
      list.append(node("dt", name), node("dd", typeof n === "number" ? format(n) : n));
    $("method").textContent =
      (stats.native
        ? "Counts use browser language segmentation."
        : "Long text or limited browser support. Counts use code points and approximate word boundaries.") +
      " Reading time assumes 220 words per minute.";
    $("freq").replaceChildren(
      ...stats.frequent.map(([word, n]) =>
        btn(word.slice(0, 30) + " · " + n, () => {
          const found = E.matches(text(), word, false, true)[0];
          if (found) {
            $("lookup").value = word;
            focusRange(found.start, found.end);
          }
        }),
      ),
    );
  }
  function matches() {
    const matches = E.matches(text(), value("find"), yes("match"), yes("whole"));
    $("found").textContent = value("find") ? format(matches.length) + " found" : "";
    return matches;
  }
  for (const id of ["find", "match", "whole"]) $(id).oninput = matches;
  function find(replace) {
    const m = matches(),
      { a, b } = snapshot();
    const item = (replace && m.find((r) => r.start === a && r.end === b)) || m.find((r) => r.start >= b) || m[0];
    if (!item) {
      status("No matches.");
      return;
    }
    if (replace) edit(item.start, item.end, value("with"), "Replaced one match.");
    else focusRange(item.start, item.end);
  }
  $("next").onclick = () => find(false);
  $("one").onclick = () => find(true);
  function bulk(items, message) {
    const original = text();
    let pos = 0,
      out = "",
      count = 0;
    for (const { start, end, replacement } of items) {
      if (start < pos) continue;
      if (out.length + start - pos + replacement.length > limit) {
        status("Replacement exceeds the editor limit.");
        return;
      }
      out += original.slice(pos, start) + replacement;
      pos = end;
      count++;
    }
    if (count) edit(0, text().length, out + original.slice(pos), count + " " + message);
    else status("No matching changes.");
  }
  $("all").onclick = () =>
    bulk(
      matches().map((m) => ({ ...m, replacement: value("with") })),
      "replacements made.",
    );

  const issueKey = (i) => [i.at, i.type, i.original, i.note].join("|");
  function render() {
    const active = value("lang") !== "off";
    const all = [...rules, ...spelling].filter((i) => !dismissed.has(issueKey(i))).sort((a, b) => a.at - b.at);
    const list = all.filter((i) => kind === "All" || i.type === kind);
    const area = $("issues");
    area.replaceChildren();
    $("state").textContent = active
      ? state.replace(/\d+ suggestions$/, all.length + " suggestions")
      : "English review is off.";
    $("spacing").disabled = !all.some((i) => i.type === "Spacing");
    $("restore").disabled = !ignored.size && !dismissed.size;
    for (const b of root.querySelectorAll("[data-kind]"))
      b.setAttribute("aria-pressed", String(b.dataset.kind === kind));
    if (!active) return;
    if (!text()) {
      area.append(
        node("h3", "Start with your own text"),
        node(
          "p",
          "Paste a draft or try the example to check spelling, common grammar patterns and wordy phrases.",
        ),
      );
      return;
    }
    if (!list.length) area.append(node("p", "No current suggestions in this view."));
    const version = revision;
    for (const i of list.slice(0, 35)) {
      const item = node("article", "");
      const head = node("div", "");
      head.className = "lm-row";
      const label = node("strong", i.type);
      label.dataset.category = i.type;
      const jump = btn("Locate", () => focusRange(i.at, i.at + i.original.length));
      head.append(label, node("span", ""), jump);
      const context = node("p", ""),
        s = text();
      const display = (v) => v.replace(/ /g, "·").replace(/\n/g, "↵");
      const left = s
          .slice(Math.max(0, i.at - 35), i.at)
          .split("\n")
          .at(-1),
        right = s.slice(i.at + i.original.length, i.at + i.original.length + 36).split("\n")[0];
      context.append(
        left.length === 35 ? "…" + left.replace(/^\S* /, "") : left,
        node("mark", i.type === "Spacing" ? display(i.original) : i.original),
        right.length === 36 ? right.replace(/ \S*$/, "") + "…" : right,
      );
      const actions = node("div", "");
      actions.className = "lm-row";
      for (const v of i.choices) {
        const correction = i.type === "Spelling" ? P.matchCase(i.original, v) : v;
        actions.append(
          btn(
            i.type === "Spacing" ? (correction === " " ? "One space" : "Fix spacing") : correction.trim(),
            () => {
              if (version === revision && text().slice(i.at, i.at + i.original.length) === i.original)
                edit(i.at, i.at + i.original.length, correction, "Suggestion applied.");
            },
          ),
        );
      }
      actions.append(
        btn(i.type === "Spelling" ? "Ignore word" : "Dismiss", () => {
          if (i.type === "Spelling") {
            ignored.add(i.original.toLowerCase().replace(/’/g, "'"));
            refresh();
          } else {
            dismissed.add(issueKey(i));
            render();
          }
        }),
      );
      item.append(head, context, node("small", i.note), actions);
      area.append(item);
    }
    if (list.length > 35) area.append(node("small", "Showing the first 35 suggestions in this view."));
  }
  for (const b of root.querySelectorAll("[data-kind]"))
    b.onclick = () => {
      kind = b.dataset.kind;
      render();
      $("issues").scrollTop = 0;
    };
  $("spacing").onclick = () =>
    bulk(
      rules
        .filter((i) => i.type === "Spacing" && !dismissed.has(issueKey(i)))
        .map((i) => ({ start: i.at, end: i.at + i.original.length, replacement: i.choices[0] })),
      "spacing fixes applied.",
    );
  $("restore").onclick = () => {
    ignored.clear();
    dismissed.clear();
    refresh();
  };
  function stop() {
    worker?.terminate();
    worker = null;
    workerId++;
  }
  function unavailable() {
    stop();
    state =
      "Spelling unavailable. Serve the folder over HTTPS or localhost. Local writing rules are still active.";
    render();
  }
  function review() {
    metrics();
    if (!text() || value("lang") === "off") {
      state = "";
      render();
      return;
    }
    const limited = text().slice(0, 20000);
    rules = P.review(limited);
    const prefix = text().length > 20000 ? "First 20,000 characters · " : "";
    state = prefix + "Checking English spelling…";
    render();
    try {
      if (!worker) {
        worker = new Worker("./assets/js/spell-worker.js?v=2");
        const id = ++workerId;
        worker.onerror = () => {
          if (id === workerId) unavailable();
        };
        worker.onmessage = (e) => {
          if (id !== workerId || e.data.version !== revision) return;
          if (e.data.error) {
            unavailable();
            return;
          }
          spelling = e.data.issues;
          state =
            (text().length > 20000 ? "First 20,000 characters · " : "") +
            "Local review · " +
            (spelling.length + rules.length) +
            " suggestions";
          render();
        };
      }
      worker.postMessage({
        text: E.mask(limited),
        version: revision,
        locale: value("lang"),
        ignore: [...ignored],
      });
    } catch {
      unavailable();
    }
  }
  function refresh() {
    revision++;
    fileVersion++;
    last = snapshot();
    dismissed.clear();
    spelling = [];
    rules = [];
    clearTimeout(pending);
    for (const id of ["save", "copy", "clear", "apply"]) $(id).disabled = !text();
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    selection();
    matches();
    if (!text() || value("lang") === "off") stop();
    state = "Updating…";
    render();
    pending = setTimeout(review, 250);
  }
  $("locale").onchange = metrics;
  $("lang").onchange = () => {
    stop();
    kind = "All";
    refresh();
  };
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) refresh();
  });
  if (parent !== window && document.body.classList.contains("tc-frame")) {
    const resize = () =>
      parent.postMessage(
        { type: "pz-case-size", height: Math.ceil(root.getBoundingClientRect().height) },
        "https://photozonegraphy.com",
      );
    new ResizeObserver(resize).observe(root);
    resize();
  }
  refresh();
  status("Ready. Text stays in this tab.");
})();
