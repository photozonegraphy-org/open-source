"use strict";
(() => {
  const E = CsvCleaner,
    root = document.getElementById("lm"),
    $ = (k) => document.getElementById("cc-" + k),
    all = (q) => [...root.querySelectorAll(q)];
  const elem = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const checked = (id) => $(id).checked,
    fmt = (n) => n.toLocaleString("en-US");
  const show = (s) => (document.getElementById("lm-status").textContent = s);
  function notice(s = "") {
    $("notice").textContent = s;
    $("notice").hidden = !s;
  }
  const sep = { comma: ",", tab: "\t", pipe: "|", semi: ";" },
    labels = { ",": "Comma", "\t": "Tab", ";": "Semicolon", "|": "Pipe" };
  const defaults = { encoding: "auto", delimiter: "auto", header: true };
  const state = () => ({
    encoding: $("encoding").value,
    delimiter: $("delimiter").value,
    header: checked("header"),
  });
  let config = defaults,
    files = [],
    columns = [],
    data = E.merge([]),
    result,
    view = "result",
    page = 0,
    rows = [],
    sample = false,
    busy = false,
    append = false,
    pending;
  const pageSize = 50;
  function pane(id) {
    for (const b of all("[data-pane]")) {
      const on = id === b.dataset.pane;
      b.setAttribute("aria-pressed", on);
      $(b.dataset.pane === "export" ? "save" : b.dataset.pane).hidden = !on;
    }
  }
  function column() {
    return columns.find((c) => c.id === +$("field").value);
  }
  function profile() {
    const c = column();
    if (!c || !result || !c.include) {
      $("profile").textContent = "Select an included column to see its values.";
      return;
    }
    const dist = new Set();
    let empty = 0;
    for (const { values } of result.out) {
      const value = values[c.id];
      if (!value) empty++;
      else dist.add(value);
    }
    $("profile").textContent = fmt(dist.size) + " distinct nonempty values · " + fmt(empty) + " empty cells.";
  }
  function syncField() {
    const c = column();
    if (!c) {
      $("title").value = $("fill").value = $("profile").textContent = "";
      return;
    }
    $("title").value = c.name;
    $("include").checked = c.include;
    $("casing").value = c.casing;
    $("fill").value = c.fill;
    $("left").disabled = c === columns[0];
    $("right").disabled = c === columns.at(-1);
    $("include").disabled = c.include && columns.filter((t) => t.include).length === 1;
    profile();
  }
  function syncColumns(id = 0) {
    $("field").replaceChildren(...columns.map((c) => new Option(data.names[c.id], c.id)));
    $("field").value = String(id);
    $("keys").replaceChildren(
      ...columns.map((c) => {
        const label = elem("label", ""),
          box = document.createElement("input");
        box.type = "checkbox";
        label.className = "cc-choice";
        box.disabled = !c.include;
        box.checked = c.key;
        box.onchange = () => {
          c.key = box.checked;
          refresh();
        };
        label.append(box, data.names[c.id]);
        return label;
      }),
    );
    syncField();
  }
  function sources() {
    $("list").replaceChildren(
      ...files.map((f, i) => {
        const row = elem("div", ""),
          label = elem("span", f.name),
          b = elem("button", "Remove");
        label.append(
          elem("small", fmt(f.rows.length - (config.header ? 1 : 0)) + " rows · " + labels[f.delimiter]),
        );
        b.setAttribute("aria-label", "Remove " + f.name);
        b.onclick = () => {
          const next = files.filter((_, k) => i !== k);
          if (next.length) importFiles(next, false, false);
          else clear();
        };
        row.append(label, b);
        return row;
      }),
    );
  }
  function visible() {
    const removed = view === "removed";
    const cols = view === "result" ? result.col : columns.slice().sort((a, b) => a.id - b.id);
    const extra = removed || checked("source");
    const names = [
      ...(removed ? ["Reason"] : []),
      ...(extra ? ["File", "Line"] : []),
      ...cols.map((c) => (view === "result" ? c.name : data.names[c.id])),
    ];
    return { cols, names: E.unique(names), extra, removed };
  }
  function render() {
    for (const b of all("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === view);
    const holder = $("display");
    holder.replaceChildren();
    holder.scrollTop = 0;
    const total = Math.max(1, Math.ceil(rows.length / pageSize));
    page = Math.min(page, total - 1);
    $("page").textContent = page + 1 + " / " + total;
    $("prev").disabled = page === 0;
    $("next").disabled = page + 1 >= total;
    $("info").textContent = fmt(rows.length) + " rows" + ($("search").value ? " in preview search" : "");
    if (!rows.length) {
      const msg = elem(
        "p",
        !files.length
          ? "Open files, drop CSVs or paste a table to start."
          : $("search").value
            ? "No matches. Clear the search to see all rows."
            : view === "removed"
              ? "No rows removed."
              : "No data rows. Check the header option in Files.",
      );
      msg.className = "cc-note";
      holder.append(msg);
      return;
    }
    const { cols, names, extra, removed } = visible();
    const table = document.createElement("table"),
      head = table.createTHead().insertRow(),
      body = table.createTBody();
    for (const t of ["#", ...names]) {
      const th = elem("th", t);
      th.scope = "col";
      th.title = t;
      head.append(th);
    }
    for (const [i, r] of rows.slice(page * pageSize, (page + 1) * pageSize).entries()) {
      const tr = body.insertRow();
      const th = elem("th", String(page * pageSize + i + 1));
      th.scope = "row";
      th.title = r.file + " · line " + r.line;
      tr.append(th);
      if (removed) {
        const reason = elem("td", r.reason);
        reason.className = "reason";
        tr.append(reason);
      }
      if (extra) tr.append(elem("td", r.file), elem("td", String(r.line)));
      for (const { id } of cols) {
        const text = r.values[id],
          cell = elem("td", text.length > 350 ? text.slice(0, 350) + "…" : text);
        if (view === "result" && text !== r.original[id]) {
          cell.className = "done";
          cell.title = "Before · " + r.original[id].slice(0, 500);
        }
        tr.append(cell);
      }
    }
    holder.append(table);
  }
  function filter() {
    const term = $("search").value.toLowerCase();
    const source = view === "original" ? data.rows : view === "removed" ? result.removed : result.out;
    const columns = visible().cols;
    rows = term
      ? source.filter((r) => columns.some((c) => r.values[c.id].toLowerCase().includes(term)))
      : source;
    page = 0;
    render();
  }
  function changeView(id) {
    view = id;
    $("search").value = "";
    $("display").scrollLeft = 0;
    filter();
  }
  function summary() {
    const json = $("format").value === "json";
    for (const id of ["bom", "protect"]) $(id).disabled = json;
    const disabled = !result || !result.out.length;
    for (const id of ["download", "copy", "export"]) $(id).disabled = disabled;
    $("report").disabled = !result?.removed.length;
    $("preview").textContent = result
      ? fmt(result.out.length) +
        " rows · " +
        (result.col.length + (checked("source") ? 2 : 0)) +
        " columns. " +
        (json ? "Values will be strings." : "All kept rows will be included.")
      : "";
  }
  function refresh() {
    notice();
    const keys = columns.filter((c) => c.key && c.include).map((c) => c.id);
    try {
      result = E.clean(data, {
        columns,
        keys,
        keep: $("keep").value,
        fold: checked("fold"),
        collapse: checked("collapse"),
        blank: checked("blank"),
        trim: checked("trim"),
      });
    } catch (e) {
      result = null;
      summary();
      rows = [];
      $("display").replaceChildren();
      $("info").textContent = "";
      $("prev").disabled = $("next").disabled = true;
      notice(e.message);
      return;
    }
    $("criteria").hidden = $("keep").value === "all";
    $("summary").textContent =
      files.length +
      (files.length === 1 ? " file · " : " files · ") +
      fmt(data.rows.length) +
      " rows · " +
      data.names.length +
      " columns";
    for (const [id, n] of Object.entries({
      count: result.out.length,
      dups: result.duplicate,
      empty: result.blank,
      edits: result.changed,
    }))
      $(id).textContent = fmt(n);
    $("tip").textContent =
      (data.uneven ? fmt(data.uneven) + " uneven rows padded or extended. " : "") +
      "Green cells show cleaned values. Long cells are shortened in the preview only.";
    for (const b of all("[data-view]")) b.disabled = false;
    $("field").disabled = !columns.length;
    $("search").disabled = false;
    summary();
    filter();
    if (!$("columns").hidden) profile();
  }
  function restore() {
    for (const [id, value] of Object.entries(config)) {
      if (id === "header") $("header").checked = value;
      else $(id).value = value;
    }
  }
  function configure(example = false) {
    for (const id of ["trim", "blank"]) $(id).checked = true;
    for (const id of ["collapse", "fold", "source"]) $(id).checked = example && id !== "source";
    $("keep").value = example ? "first" : "all";
    columns = data.names.map((name, id) => ({
      id,
      name,
      include: true,
      key: example && name === "Email",
      fill: "",
      casing: example && name === "Email" ? "lower" : "same",
    }));
    $("search").value = "";
    view = "result";
    $("columns").inert = !columns.length;
    syncColumns();
    refresh();
  }
  function commit(next, options, isExample) {
    const table = E.merge(next, options.header);
    files = next;
    config = options;
    sample = isExample;
    data = table;
    restore();
    sources();
    configure(isExample);
    $("pasteBox").hidden = true;
    $("text").value = "";
    show(
      isExample
        ? "Example · Two contact lists matched by email. Open your files to start fresh."
        : files.length
          ? "Loaded " +
            files.length +
            (files.length === 1 ? " file." : " files.") +
            " Check the preview before exporting."
          : "Choose files or paste a table.",
    );
  }
  async function importFiles(incoming, adding, example = false) {
    if (!incoming.length || busy) return;
    busy = true;
    root.setAttribute("aria-busy", "true");
    for (const el of all(".lm-bar,.cc-grid,#cc-pasteBox")) el.inert = true;
    show("Reading files…");
    try {
      const next = adding && !sample ? [...files, ...incoming] : incoming;
      const options = example ? defaults : state();
      if (next.length > 20 || next.reduce((n, f) => n + f.size, 0) > E.MAX)
        throw Error("Use up to 20 files totalling 8 MiB.");
      const parsed = [];
      let total = 0;
      for (const f of next) {
        try {
          const buffer = f.buffer || (await f.arrayBuffer());
          const text = E.decode(buffer, f.pasted ? "utf-8" : options.encoding);
          const table = E.parse(text, sep[options.delimiter] || "auto");
          total += table.width * table.rows.length;
          if (total > 600000) throw Error("More than 600,000 cells.");
          parsed.push({ name: f.name, size: f.size, pasted: f.pasted, buffer, ...table });
        } catch (e) {
          throw Error(f.name + " · " + e.message);
        }
      }
      commit(parsed, options, example);
    } catch (e) {
      restore();
      notice(e.message);
      show("Previous table kept. Check separator and encoding in Files, then try again.");
    } finally {
      busy = false;
      root.setAttribute("aria-busy", "false");
      for (const el of all(".lm-bar,.cc-grid,#cc-pasteBox")) el.inert = false;
    }
  }
  function plain(text, name) {
    const buffer = new TextEncoder().encode(text).buffer;
    return { name, size: buffer.byteLength, pasted: true, buffer };
  }
  function example() {
    pane("clean");
    importFiles(
      [
        plain(
          "Customer,Email,City,Plan,Account ID\n  Nina Park ,Nina@Example.com,Seoul,Studio,00142\nLouis Martin,louis@example.com,Lyon,Plus,00143\nAmira  Khan,amira@example.com,Dhaka,Studio,00144\n,,,,\nKenji Sato,kenji@example.com,Tokyo,Free,00145\nSofia Ruiz,sofia@example.com,Madrid,Plus,00146",
          "January.csv",
        ),
        plain(
          "Email;Customer;Plan;City;Account ID\n nina@example.com ;Nina Park;Studio;Seoul;00142\nahmed@example.com;Ahmed Ali;Free;Cairo;00147\nAMIRA@example.com;Amira Khan;Studio;Dhaka;00144\njulie@example.com;Julie  Chen;Plus;Taipei;00148\nmark@example.com;Mark Evans;Free; Bristol ;00149\nsara@example.com;Sara Costa;Studio;Lisbon;00150",
          "February.csv",
        ),
      ],
      false,
      true,
    );
  }
  function clear() {
    commit([], defaults, false);
    $("format").value = "csv";
    $("bom").checked = $("protect").checked = true;
    summary();
    pane("clean");
  }
  function on(k, f) {
    $(k).onclick = f;
  }
  on("example", example);
  on("clear", clear);
  on("reset", () => {
    configure();
    show("Cleanup and column edits reset.");
  });
  for (const b of all("[data-pane]"))
    b.onclick = () => {
      pane(b.dataset.pane);
      if (b.dataset.pane === "columns") profile();
    };
  for (const b of all("[data-view]"))
    b.onclick = () => {
      if (result) changeView(b.dataset.view);
    };
  on("prev", () => {
    page--;
    render();
  });
  on("next", () => {
    page++;
    render();
  });
  $("search").oninput = () => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      if (result) filter();
    }, 140);
  };
  for (const id of ["keep", "trim", "blank", "fold", "collapse", "source"]) $(id).onchange = refresh;
  for (const id of ["encoding", "delimiter", "header"])
    $(id).onchange = () => {
      if (files.length && !sample) importFiles(files, false);
      else if (sample) {
        config = state();
        show("File settings apply to your next import. The example remains unchanged.");
      } else config = state();
    };
  $("field").onchange = syncField;
  for (const id of ["title", "include", "fill", "casing"])
    $(id).oninput = () => {
      const c = column();
      if (!c) return;
      c.name = $("title").value || data.names[c.id];
      c.include = checked("include");
      c.fill = $("fill").value;
      c.casing = $("casing").value;
      if (!c.include) c.key = false;
      if (id === "include") syncColumns(c.id);
      refresh();
    };
  function move(step) {
    const c = column(),
      i = columns.indexOf(c);
    columns.splice(i, 1);
    columns.splice(i + step, 0, c);
    syncColumns(c.id);
    refresh();
  }
  on("left", () => move(-1));
  on("right", () => move(1));
  for (const id of ["open", "append"])
    on(id, () => {
      append = id === "append";
      $("file").click();
    });
  $("file").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    importFiles(files, append);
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
      importFiles([...e.dataTransfer.files], false);
    }
  };
  on("paste", () => {
    $("pasteBox").hidden = false;
    $("text").focus();
  });
  on("cancel", () => {
    $("pasteBox").hidden = true;
    $("text").value = "";
  });
  for (const id of ["use", "join"])
    on(id, () => importFiles([plain($("text").value, "Pasted table")], id === "join"));

  $("format").onchange = summary;
  on("export", () => {
    pane("export");
    $("save").scrollIntoView({ block: "nearest" });
  });
  async function save(kind) {
    if (!result) return;
    try {
      const report = kind === "report",
        format = report ? "csv" : $("format").value;
      const from = report || checked("source");
      const cols = report ? data.names.map((name, id) => ({ name, id })) : result.col;
      const headers = E.unique([
        ...(report ? ["Reason"] : []),
        ...(from ? ["File", "Line"] : []),
        ...cols.map((c) => c.name),
      ]);
      const list = report ? result.removed : result.out;
      function* values() {
        for (const r of list)
          yield [
            ...(report ? [r.reason] : []),
            ...(from ? [r.file, String(r.line)] : []),
            ...cols.map((c) => r.values[c.id]),
          ];
      }
      const { text, guarded } = E.encode(headers, values(), {
        format,
        bom: kind !== "copy" && checked("bom"),
        protect: checked("protect"),
      });
      if (kind === "copy") {
        if (!navigator.clipboard?.writeText) throw Error("Clipboard unavailable. Use Download instead.");
        await navigator.clipboard.writeText(text);
      } else {
        const ext = format === "semi" ? "csv" : format;
        const type = { json: "application/json", csv: "text/csv", tsv: "text/tab-separated-values" }[ext];
        const url = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = (report ? "removed" : "cleaned") + "." + ext;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      show(
        (kind === "copy" ? "Copied " : "Exported ") +
          fmt(list.length) +
          " rows." +
          (guarded ? " Prefixed " + fmt(guarded) + " formula-like values." : ""),
      );
    } catch (e) {
      notice(e.message || "Could not save the data.");
    }
  }
  for (const id of ["download", "copy", "report"]) on(id, () => save(id));
  function expand(on) {
    root.classList.toggle("lm-big", on);
    $("expand").textContent = on ? "Close" : "Expand";
  }
  on("expand", () => expand(!root.classList.contains("lm-big")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") expand(false);
  });
  example();
})();
