"use strict";
(() => {
  const $ = (id) => document.getElementById("rn-" + id),
    root = document.getElementById("lm");
  const { defaults, split, metadata, plan, csv, limit, tokens } = Rename;
  const base = new URL("../", document.currentScript.src);
  const pageSize = 25;
  let files = [],
    skipped = [],
    report = null,
    visible = [],
    page = 0,
    demo = false,
    busy = false,
    cancelled = false,
    tick = 0;
  let previewQueue = [],
    rendering = false,
    batchId = 0;
  const text = (id, s) => {
    $(id).textContent = s;
  };
  const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MiB" : Math.ceil(n / 1024) + " KiB");
  const total = (rows) => rows.reduce((n, r) => n + r.size, 0);
  const sample = {
    ...split("IMG_0421.CR3"),
    path: "IMG_0421.CR3",
    capture: "20260516142318",
    camera: "Camera A",
    lens: "50mm",
    size: 1,
  };
  const settings = () =>
    Object.fromEntries(
      Object.entries(defaults()).map(([k, v]) => [
        k,
        typeof v === "number" ? $(k).valueAsNumber : typeof v === "boolean" ? $(k).checked : $(k).value,
      ]),
    );
  function say(s, error = false) {
    text("message", s);
    $("message").classList.toggle("rn-error", error);
  }
  function lock(value) {
    busy = value;
    root.querySelector(".lm-bar").inert = value;
    root.querySelector(".rn-layout").inert = value;
    $("stop").hidden = !value;
    if (value) cancelled = false;
  }
  function nextFrame() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.download = name;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function skippedList() {
    $("skipped").hidden = !skipped.length;
    $("skipped").querySelector("summary").textContent = skipped.length + " skipped · review files";
    $("skipped")
      .querySelector("ul")
      .replaceChildren(
        ...skipped.slice(0, 100).map((s) => {
          const li = document.createElement("li");
          li.textContent = s;
          return li;
        }),
      );
    if (skipped.length > 100) $("skipped").querySelector("ul").append("First 100 shown.");
  }
  function ready() {
    cancelAnimationFrame(tick);
    $("dateRow").hidden = $("fallback").value !== "manual";
    $("empty").hidden = !!files.length;
    $("results").hidden = !files.length;
    $("clear").disabled = !files.length && !skipped.length;
    $("demo").disabled = !!files.length && !demo;
    report = null;
    const opts = settings();
    let err = "";
    try {
      const output = plan(files.length ? files : [sample], opts);
      const first = output.rows[0];
      text("from", first.item.path);
      text("to", first.out);
      if (files.length) report = output;
    } catch (e) {
      err = e.message;
      text("from", files[0]?.path || sample.path);
      text("to", "Check pattern");
    }
    $("csv").disabled = $("download").disabled = !report;
    const currentPart = +$("part").value || 1;
    $("part").hidden = !report || report.parts === 1;
    if (report && report.parts !== $("part").options.length) {
      $("part").replaceChildren(
        ...Array.from(
          { length: report.parts },
          (_, i) => new Option("ZIP " + (i + 1) + " of " + report.parts, i + 1),
        ),
      );
      $("part").value = Math.min(currentPart, report.parts);
    }
    text("download", report?.parts > 1 ? "Download part" : "Download ZIP");
    text(
      "summary",
      files.length
        ? (demo ? "Example · " : "") + files.length + " files · " + size(total(files))
        : "No files selected",
    );
    say(
      err ||
        (report
          ? report.sets +
            " sets · " +
            report.parts +
            " ZIP " +
            (report.parts === 1 ? "part" : "parts") +
            (skipped.length ? " · " + skipped.length + " skipped" : "")
          : "Choose a folder or drop files below. Originals stay unchanged."),
      !!err || !!skipped.length,
    );
    if (report) {
      const noDate = report.rows.filter((r) => r.source !== "EXIF").length;
      const conflicts = report.rows.filter((r) => r.conflict).length;
      text(
        "review",
        report.renumbered +
          " naming conflicts resolved · " +
          noDate +
          " files without a group EXIF date" +
          (conflicts ? " · " + conflicts + " files with conflicting capture times" : ""),
      );
    } else text("review", "");
    page = 0;
    filter();
  }
  function filter() {
    const needle = $("search").value.trim().toLowerCase(),
      flag = $("filter").value;
    visible = (report?.rows || []).filter(
      (r) =>
        (!flag || (flag === "missing" ? r.source !== "EXIF" : r[flag])) &&
        (!needle || r.item.path.toLowerCase().includes(needle) || r.out.toLowerCase().includes(needle)),
    );
    page = 0;
    display();
  }
  async function thumbnails() {
    if (rendering) return;
    rendering = true;
    try {
      while (previewQueue.length) {
        const { file, el } = previewQueue.shift();
        if (!el.isConnected) continue;
        if (file.thumb === undefined) {
          let pic;
          try {
            pic = await createImageBitmap(file.file, { resizeWidth: 100, resizeQuality: "low" });
            if (pic.height > 1600) throw Error();
            const c = document.createElement("canvas");
            c.width = 100;
            c.height = 80;
            const k = Math.max(c.width / pic.width, c.height / pic.height);
            c.getContext("2d").drawImage(
              pic,
              (c.width - pic.width * k) / 2,
              (c.height - pic.height * k) / 2,
              pic.width * k,
              pic.height * k,
            );
            file.thumb = c.toDataURL("image/jpeg", 0.78);
          } catch {
            file.thumb = "";
          } finally {
            pic?.close();
          }
        }
        if (file.thumb && el.isConnected) {
          const img = document.createElement("img");
          img.alt = "";
          img.src = file.thumb;
          el.replaceChildren(img);
        }
      }
    } finally {
      rendering = false;
    }
  }
  function display() {
    const body = $("grid");
    body.replaceChildren();
    previewQueue = [];
    const start = page * pageSize;
    for (const r of visible.slice(start, start + pageSize)) {
      const row = document.createElement("tr");
      row.innerHTML =
        '<td><div class="rn-origin"><span></span><div><b></b><small></small></div></div></td><td><b></b><small></small></td><td><span></span><small></small></td><td></td><td><button>×</button></td>';
      const [src, target, date, part, remove] = row.cells,
        f = r.item;
      const el = src.querySelector("span");
      el.textContent = f.ext.toUpperCase().split(".").pop();
      if (/^(jpe?g|png|webp|avif)$/i.test(f.ext) && f.size <= 12e6) previewQueue.push({ file: f, el });
      src.querySelector("b").textContent = f.path;
      src.querySelector("small").textContent = size(f.size) + (r.camera ? " · " + r.camera : "");
      target.querySelector("b").textContent = r.out;
      target.querySelector("small").textContent = [
        r.paired ? "Grouped" : "",
        r.suffix ? "Conflict resolved" : "",
        r.conflict ? "Check time" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      date.querySelector("span").textContent = r.source;
      date.querySelector("small").textContent = r.date
        ? r.date.replace(
            /^(....)(..)(..)(..)(..)(..)$/,
            r.source === "Manual" ? "$1-$2-$3" : "$1-$2-$3 $4:$5:$6",
          )
        : "";
      part.textContent = r.part;
      const button = remove.firstChild;
      button.setAttribute("aria-label", "Remove " + f.path);
      button.onclick = () => {
        files = files.filter((x) => x !== f);
        if (!files.length) demo = false;
        ready();
      };
      body.append(row);
    }
    thumbnails();
    $("scroll").scrollTop = 0;
    text(
      "page",
      visible.length
        ? start + 1 + "–" + Math.min(start + pageSize, visible.length) + " of " + visible.length
        : "No matching files",
    );
    $("prev").disabled = !page;
    $("next").disabled = start + pageSize >= visible.length;
  }
  async function add(input, example = false) {
    if (!input.length) return;
    const next = demo || example ? [] : files.slice(),
      errors = [];
    const previous = next.length,
      batch = ++batchId;
    let last = 0;
    for (const [i, file] of input.entries()) {
      if (cancelled) return;
      if (performance.now() - last > 90) {
        say("Reading " + (i + 1) + " of " + input.length + "…");
        await nextFrame();
        last = performance.now();
      }
      const path = file.webkitRelativePath || file.name;
      const parts = split(path);
      if (!parts || file.size > limit || !file.size || next.length >= 2000) {
        errors.push(
          path +
            " · " +
            (!parts
              ? "unsupported type"
              : !file.size
                ? "empty"
                : file.size > limit
                  ? "over 250 MiB"
                  : "batch full"),
        );
        continue;
      }
      let meta = {};
      try {
        const header = await file.slice(0, parts.side ? 1 : 524288).arrayBuffer();
        if (!parts.side) meta = metadata(header, window.ExifReader);
      } catch {
        errors.push(path + " · could not read");
        continue;
      }
      next.push({
        batch: file.webkitRelativePath ? batch : 0,
        ...parts,
        ...meta,
        file,
        path,
        size: file.size,
        modified: file.lastModified,
      });
    }
    if (cancelled) return;
    skipped = errors;
    skippedList();
    if (next.length > previous) {
      files = next;
      demo = example;
      $("search").value = "";
      $("filter").value = "";
    }
    ready();
    if (previous === next.length) say("No new files added. Check the skipped list below.", true);
  }
  async function run(task) {
    if (busy) return;
    lock(true);
    try {
      await task();
    } catch (e) {
      say(e.message || "Could not finish. Try a smaller batch.", true);
    } finally {
      lock(false);
      if (cancelled) say("Canceled. Existing selections retained.");
    }
  }
  $("stop").onclick = () => {
    cancelled = true;
    say("Canceling…");
  };
  $("open").onclick = $("empty").onclick = () => $("files").click();
  $("folder").hidden = !("webkitdirectory" in $("dir"));
  $("folder").onclick = () => $("dir").click();
  for (const id of ["files", "dir"])
    $(id).onchange = (e) => {
      const input = [...e.target.files];
      e.target.value = "";
      run(() => add(input));
    };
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
    if (busy) return;
    if ([...e.dataTransfer.items].some((x) => x.webkitGetAsEntry?.()?.isDirectory)) {
      say("Use Add folder to keep subfolders distinct.", true);
      return;
    }
    const input = [...e.dataTransfer.files];
    run(() => add(input));
  };
  $("demo").onclick = () =>
    run(async () => {
      say("Opening example photos…");
      const input = await Promise.all(
        [
          "saliency-map-generator/assets/lake.jpg",
          "sensor-dust-remover/assets/arch.jpg",
          "lens-correction/assets/station.jpg",
          "focus-stacking/assets/butterfly.jpg",
        ].map(async (path, i) => {
          const response = await fetch(new URL(path, base));
          if (!response.ok) throw Error("Example unavailable. Add local files instead.");
          return new File([await response.blob()], "IMG_042" + (i + 1) + ".JPG", { type: "image/jpeg" });
        }),
      );
      input.splice(1, 0, new File(["<x:xmpmeta xmlns:x='adobe:ns:meta/'/>"], "IMG_0421.xmp"));
      await add(input, true);
    });
  $("clear").onclick = () => {
    files = [];
    demo = false;
    skipped = [];
    skippedList();
    ready();
  };
  $("prev").onclick = () => {
    page--;
    display();
  };
  $("next").onclick = () => {
    page++;
    display();
  };
  $("filter").oninput = $("search").oninput = filter;
  function apply(opts) {
    for (const key of Object.keys(defaults())) {
      const value = opts[key];
      if (typeof value === "boolean") $(key).checked = value;
      else $(key).value = value;
    }
    $("preset").value = [...$("preset").options].some((o) => o.value === opts.pattern) ? opts.pattern : "";
    ready();
  }
  function reset() {
    apply(defaults());
  }
  const storeKey = "photozone.rename.settings.v1";
  function updateSaved(message) {
    let exists = false;
    try {
      exists = !!localStorage.getItem(storeKey);
    } catch {
      message = "Storage unavailable. You can still rename files.";
    }
    $("restore").disabled = $("forget").disabled = !exists;
    text(
      "saved",
      message || (exists ? "Setup available. Check start and date after loading." : "No setup saved."),
    );
  }
  $("save").onclick = () => {
    const opts = settings();
    try {
      plan(files.length ? files : [sample], opts);
    } catch (e) {
      text("saved", e.message);
      return;
    }
    try {
      localStorage.setItem(storeKey, JSON.stringify(opts));
      updateSaved("Setup saved on this device.");
    } catch {
      text("saved", "Could not save. Check browser storage.");
    }
  };
  $("restore").onclick = () => {
    try {
      const opts = JSON.parse(localStorage.getItem(storeKey));
      for (const [key, v] of Object.entries(defaults())) {
        const x = opts[key],
          el = $(key);
        if (
          typeof x !== typeof v ||
          (el.options && ![...el.options].some((o) => o.value === x)) ||
          (el.maxLength > 0 && x.length > el.maxLength)
        )
          throw Error();
      }
      plan(files.length ? files : [sample], opts);
      apply(opts);
      updateSaved("Loaded. Check the starting number and date.");
    } catch {
      updateSaved("Cannot load this setup. Save a new one.");
    }
  };
  $("forget").onclick = () => {
    try {
      localStorage.removeItem(storeKey);
      updateSaved("Saved setup removed.");
    } catch {
      text("saved", "Could not remove setup. Check browser storage.");
    }
  };
  updateSaved();
  $("reset").onclick = reset;
  $("options").oninput = (e) => {
    if (e.target === $("preset")) {
      if ($("preset").value) $("pattern").value = $("preset").value;
      else $("pattern").focus();
    } else if (e.target === $("pattern")) $("preset").value = "";
    ready();
  };
  for (const key of tokens) {
    const b = document.createElement("button");
    b.textContent = "{" + key + "}";
    b.onclick = () => {
      const input = $("pattern");
      if (
        input.value.length - input.selectionEnd + input.selectionStart + b.textContent.length >
        input.maxLength
      ) {
        say("Shorten the pattern to insert a field.", true);
        return;
      }
      input.setRangeText(b.textContent, input.selectionStart, input.selectionEnd, "end");
      input.focus();
      $("preset").value = "";
      ready();
    };
    $("tokens").append(b);
  }
  $("csv").onclick = () => {
    if (report)
      download(new Blob([csv(report.rows)], { type: "text/csv;charset=utf-8" }), "photo-rename-map.csv");
  };
  $("download").onclick = () =>
    run(async () => {
      if (!report) return;
      const part = +$("part").value || 1,
        rows = report.rows.filter((x) => x.part === part);
      const chunks = [];
      let error,
        finished = false;
      const zip = new fflate.Zip((err, chunk, final) => {
        if (err) error = err;
        else chunks.push(new Blob([chunk]));
        if (final) finished = true;
      });
      try {
        for (const [i, r] of rows.entries()) {
          if (cancelled) return;
          const entry = new fflate.ZipPassThrough(r.out);
          zip.add(entry);
          const f = r.item.file,
            step = 4 * 1024 * 1024;
          for (let pos = 0; pos < f.size; pos += step) {
            if (cancelled) return;
            say("ZIP " + part + " · " + (i + 1) + " of " + rows.length + " · " + f.name);
            const data = new Uint8Array(await f.slice(pos, pos + step).arrayBuffer());
            if (data.length !== Math.min(step, f.size - pos))
              throw Error("Incomplete read. Reopen " + f.name);
            entry.push(data, pos + step >= f.size);
            if (error) throw error;
          }
        }
        zip.end();
        if (error || !finished) throw error || Error("Archive not complete. Please retry.");
        if (cancelled) return;
        const blob = new Blob(chunks, { type: "application/zip" });
        download(blob, "renamed-photos-" + String(part).padStart(2, "0") + ".zip");
        say(
          "ZIP " +
            part +
            " of " +
            report.parts +
            " · " +
            rows.length +
            " files · " +
            size(blob.size) +
            (part < report.parts ? ". Select the next part above." : ""),
        );
      } finally {
        if (!finished) zip.terminate();
      }
    });
  reset();
})();
