"use strict";
(() => {
  const $ = (id) => document.getElementById("bv-" + id),
    { list, kind, scan, parse, serialize, compare, csv, labels, maxManifest } = BackupCheck;
  const sources = [null, null],
    pageSize = 50;
  let controller = null,
    demo = false,
    originals = [],
    rows = [],
    visible = [],
    filter = "",
    page = 0;
  const size = (n) => {
    const i = Math.min(4, Math.floor(Math.log2(Math.max(1, n)) / 10));
    return (
      (n / 1024 ** i).toLocaleString("en-US", { maximumFractionDigits: 2 }) +
      " " +
      ["B", "KiB", "MiB", "GiB", "TiB"][i]
    );
  };
  const total = (files) => files.reduce((sum, e) => sum + e.size, 0);
  const fmt = (n) => n.toLocaleString("en-US");
  const text = (id, v) => {
    $(id).textContent = v;
  };
  function status(title, description, warning = false) {
    text("summary", title);
    text("message", description);
    $("runbar").classList.toggle("bv-warn", warning);
  }
  function controls() {
    for (const [i, src] of sources.entries()) {
      const panel = $("source" + i);
      panel.inert = !!controller;
      panel.classList.toggle("bv-ready", !!src);
      $("remove" + i).hidden = !src;
      text(
        "info" + i,
        src
          ? src.name + " · " + fmt(src.files.length) + " files · " + size(total(src.files))
          : "No files selected",
      );
      $("folder" + i).hidden = !("webkitdirectory" in $("dir" + i));
    }
    $("demo").disabled = !!controller || (!demo && sources.some(Boolean));
    $("clear").disabled = !!controller || !sources.some(Boolean);
    $("run").disabled = !!controller || !sources[0] || (!sources[1] && sources[0].manifest);
    text("run", sources[0] && !sources[1] && !sources[0].manifest ? "Index originals" : "Check backup");
    $("cancel").hidden = !controller;
    $("progress").hidden = !controller;
  }
  function reset() {
    rows = [];
    visible = [];
    originals = [];
    filter = "";
    page = 0;
    $("search").value = "";
    $("type").value = "";
    $("duplicates").checked = false;
    $("grid").replaceChildren();
    $("data").replaceChildren();
    $("results").hidden = true;
    $("start").hidden = false;
    controls();
  }
  function ready() {
    reset();
    if (!sources[0])
      status(
        "Choose originals to begin",
        "Select two folders to compare, or index just the originals for later.",
      );
    else if (!sources[1])
      status(
        sources[0].manifest ? "Manifest loaded" : "Originals ready",
        sources[0].manifest
          ? "Choose a backup folder to compare."
          : "Add a backup or index these files to save a manifest.",
      );
    else status("Ready to compare", "Confirm these are independent copies before checking.");
  }
  function replace(i, src) {
    if (demo) {
      sources.fill(null);
      demo = false;
    }
    sources[i] = src;
    ready();
  }
  function pick(i, files) {
    if (!files.length || controller) return;
    try {
      const entries = list(files),
        folder = files[0].webkitRelativePath?.split("/")[0];
      replace(i, { name: folder || "Selected files", files: entries });
    } catch (e) {
      status("Selection rejected", e.message + " Previous selections are unchanged.", true);
    }
  }
  for (const i of [0, 1]) {
    for (const [button, input] of [
      ["folder", "dir"],
      ["files", "input"],
    ]) {
      $(button + i).onclick = () => $(input + i).click();
      $(input + i).onchange = (e) => {
        pick(i, e.target.files);
        e.target.value = "";
      };
    }
    $("remove" + i).onclick = () => replace(i, null);
    const panel = $("source" + i);
    panel.ondragover = (e) => {
      e.preventDefault();
      panel.classList.add("bv-over");
    };
    panel.ondragleave = (e) => {
      if (!panel.contains(e.relatedTarget)) panel.classList.remove("bv-over");
    };
    panel.ondrop = (e) => {
      e.preventDefault();
      panel.classList.remove("bv-over");
      if (controller) return;
      if ([...e.dataTransfer.items].some((it) => it.webkitGetAsEntry?.()?.isDirectory)) {
        status("Folder drop unavailable", "Use Choose folder to include its files and subfolders.", true);
        return;
      }
      pick(i, e.dataTransfer.files);
    };
  }
  $("clear").onclick = () => {
    sources.fill(null);
    demo = false;
    ready();
  };
  $("load").onclick = () => $("manifest").click();
  $("manifest").onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || controller) return;
    controller = new AbortController();
    controls();
    $("progress").value = 0;
    try {
      if (file.size > maxManifest) throw Error("Manifest exceeds 32 MiB.");
      const raw = await file.text();
      if (!controller.signal.aborted)
        replace(0, { files: parse(raw), name: "Manifest · " + file.name, manifest: true });
    } catch (e) {
      status(
        "Manifest rejected",
        "Choose an intact PhotoZone JSON manifest. Previous selections are unchanged.",
        true,
      );
    } finally {
      controller = null;
      controls();
    }
  };
  function detail(row) {
    const div = $("data");
    div.replaceChildren();
    text("title", labels[row.status]);
    const note = document.createElement("p");
    note.textContent = "SHA-256 checksums in file order · one per 16 MiB chunk.";
    if (row.status === "changed") {
      const a = row.a.parts,
        b = row.b.parts;
      let i = 0;
      while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++;
      const first = i * BackupCheck.block;
      const last = Math.min(first + BackupCheck.block, Math.max(row.a.size, row.b.size));
      note.textContent +=
        " First difference in chunk " + (i + 1) + " (bytes " + fmt(first + 1) + "–" + fmt(last) + ").";
    }
    div.append(note);
    for (const [title, item] of [
      ["Original", row.a],
      ["Backup", row.b],
    ]) {
      if (!item) continue;
      const heading = document.createElement("h3"),
        p = document.createElement("p"),
        pre = document.createElement("pre");
      heading.textContent = title + " · " + item.path;
      p.textContent =
        fmt(item.size) +
        " bytes · " +
        kind(item.path) +
        (item.copies > 1 ? " · " + item.copies + " identical files on this side" : "");
      pre.textContent = item.error
        ? "Unable to read this file. Select it again and retry."
        : !item.size
          ? "Zero-byte file. Review the original before relying on a copy."
          : item.parts.map((hash, i) => i + 1 + "  " + hash).join("\n");
      div.append(heading, p, pre);
    }
    $("modal").showModal();
  }
  $("close").onclick = () => $("modal").close();
  $("modal").onclick = (e) => {
    if (e.target === $("modal")) {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        $("modal").close();
    }
  };
  function render() {
    const start = page * pageSize;
    $("grid").replaceChildren();
    const cell = (tr, v, field) => {
      const td = document.createElement("td");
      td.textContent = v;
      td.dataset.field = field;
      tr.append(td);
      return td;
    };
    for (const row of visible.slice(start, start + pageSize)) {
      const { a, b, status: key } = row,
        tr = document.createElement("tr");
      const tag = document.createElement("span");
      tag.className = "bv-tag bv-" + key;
      tag.textContent = labels[key];
      cell(tr, "", "Status").append(tag);
      for (const [field, file] of [
        ["Original", a],
        ["Backup", b],
      ]) {
        const td = cell(tr, file?.path || "—", field);
        if (file?.copies > 1) {
          const badge = document.createElement("small");
          badge.textContent = file.copies + " identical on this side";
          td.append(badge);
        }
      }
      cell(tr, (a ? size(a.size) : "—") + " / " + (b ? size(b.size) : "—"), "Sizes");
      const btn = document.createElement("button");
      btn.textContent = "Details";
      btn.setAttribute("aria-label", "Inspect " + (a || b).path);
      btn.onclick = () => detail(row);
      cell(tr, "", "Inspect").append(btn);
      $("grid").append(tr);
    }
    text(
      "page",
      visible.length
        ? start +
            1 +
            "–" +
            Math.min(start + pageSize, visible.length) +
            " of " +
            fmt(visible.length) +
            " rows"
        : "No rows match these filters.",
    );
    $("prev").disabled = page === 0;
    $("next").disabled = start + pageSize >= visible.length;
    $("csv").disabled = !visible.length;
  }
  function refine() {
    page = 0;
    const needle = $("search").value.toLowerCase().trim(),
      type = $("type").value;
    visible = rows.filter(
      ({ a, b, status: key }) =>
        (!filter || filter === key) &&
        (!$("duplicates").checked || a?.copies > 1 || b?.copies > 1) &&
        (!type || [a, b].some((e) => e && kind(e.path) === type)) &&
        (!needle || [a, b].some((e) => e?.path.toLowerCase().includes(needle))),
    );
    for (const el of $("counts").children) el.setAttribute("aria-pressed", el.dataset.key === filter);
    render();
  }
  $("prev").onclick = () => {
    page--;
    render();
  };
  $("next").onclick = () => {
    page++;
    render();
  };
  for (const id of ["type", "search", "duplicates"]) $(id).oninput = refine;
  function report() {
    const counts = {};
    for (const row of rows) counts[row.status] = (counts[row.status] || 0) + 1;
    $("counts").replaceChildren();
    for (const [key, title] of Object.entries({ "": "All rows", ...labels })) {
      if (key && !counts[key]) continue;
      const btn = document.createElement("button");
      btn.dataset.key = key;
      btn.textContent = title + " · " + fmt(key ? counts[key] : rows.length);
      btn.onclick = () => {
        filter = key;
        refine();
      };
      $("counts").append(btn);
    }
    $("results").hidden = false;
    $("start").hidden = true;
    $("save").disabled = originals.some((e) => e.error) || !!sources[0].manifest || demo;
    const matches = (counts.match || 0) + (counts.moved || 0),
      problems = (counts.changed || 0) + (counts.missing || 0) + (counts.error || 0) + (counts.empty || 0);
    const title = sources[1]
      ? fmt(matches) + " of " + fmt(originals.length) + " originals have matching content"
      : fmt(counts.source || 0) + " originals indexed";
    const note = problems
      ? "Review missing, changed, empty or unreadable files before relying on this copy."
      : !sources[1]
        ? "Save the source manifest for a later check."
        : counts.moved || counts.extra
          ? "Review the different paths or extra files."
          : "All selected paths and contents match. Confirm you used two independent locations.";
    status(
      (demo ? "Example · " : "") + title,
      demo ? "Simulated files. Choose your own originals to start a new check." : note,
      !!problems,
    );
    refine();
  }
  async function run() {
    if (controller || !sources[0]) return;
    controller = new AbortController();
    const signal = controller.signal;
    reset();
    const input = sources.filter((s) => s && !s.manifest),
      bytes = input.reduce((n, s) => n + total(s.files), 0);
    let done = 0,
      last = 0;
    $("progress").value = 0;
    try {
      for (const [i, src] of sources.entries()) {
        if (!src || src.manifest) continue;
        const side = i ? "backup" : "originals";
        status("Checking " + side, "Reading " + fmt(src.files.length) + " files…");
        src.checked = await scan(src.files, signal, (n, path) => {
          done += n;
          if (performance.now() - last < 90 && done < bytes) return;
          last = performance.now();
          $("progress").value = done / Math.max(1, bytes);
          text("message", size(done) + " of " + size(bytes) + " · " + path);
        });
      }
      signal.throwIfAborted();
      originals = sources[0].manifest ? sources[0].files : sources[0].checked;
      rows = compare(originals, sources[1]?.checked);
      report();
    } catch (e) {
      status(
        signal.aborted ? "Check stopped" : "Check failed",
        signal.aborted ? "No partial results shown. Restart when ready." : e.message,
        true,
      );
    } finally {
      for (const src of sources) if (src) delete src.checked;
      controller = null;
      controls();
    }
  }
  $("run").onclick = run;
  $("cancel").onclick = () => controller?.abort();
  $("demo").onclick = () => {
    const sample = (name, entries) => ({
      name,
      files: list(entries.map(([path, key]) => new File(["Sample " + key], path))),
    });
    const shared = [
      ["DSC_4081.NEF", "a"],
      ["DSC_4081.xmp", "b"],
      ["DSC_4082.NEF", "c"],
    ];
    sources[0] = sample("Camera card", [
      ...shared,
      ["DSC_4083.NEF", "d"],
      ["DSC_4084.JPG", "e"],
      ["DSC_4085.NEF", "f"],
      ["DSC_4086.NEF", "a"],
    ]);
    sources[1] = sample("Studio drive", [
      ...shared,
      ["Sunset.NEF", "d"],
      ["DSC_4084.JPG", "z"],
      ["DSC_4086.NEF", "a"],
      ["Contact sheet.pdf", "more"],
    ]);
    demo = true;
    run();
  };
  function download(content, name, type) {
    const a = document.createElement("a");
    a.download = name;
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("csv").onclick = () =>
    download(csv(visible), demo ? "example-report.csv" : "backup-report.csv", "text/csv;charset=utf-8");
  $("save").onclick = () => {
    try {
      download(serialize(originals), "photo-backup-manifest.json", "application/json");
    } catch (e) {
      status("Manifest unavailable", e.message, true);
    }
  };
  ready();
})();
