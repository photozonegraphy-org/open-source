"use strict";
(() => {
  const { MiB, defaults, presets, header, metadata, audit, fit, report } = Delivery;
  const $ = (id) => document.getElementById("pd-" + id),
    root = document.getElementById("lm");
  const base = new URL("../", document.currentScript.src);
  const text = (id, s) => ($(id).textContent = s);
  const make = (tag, value) => {
    const el = document.createElement(tag);
    if (value !== undefined) el.textContent = value;
    return el;
  };
  const size = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + " MB" : Math.ceil(n / 1000) + " KB");
  let rows = [],
    results = [],
    view = "",
    visible = [],
    page = 0,
    busy = false,
    cancel = false,
    demo = false,
    pack = [],
    valid = true;
  const pageSize = 20;
  const say = (msg, error = false) => {
    text("message", msg);
    $("message").classList.toggle("pd-error", error);
  };
  const settings = () =>
    Object.fromEntries(
      Object.entries(defaults).map(([k, v]) => [
        k,
        typeof v === "number" ? $(k).valueAsNumber : typeof v === "boolean" ? $(k).checked : $(k).value,
      ]),
    );
  function preset(name) {
    const p = { ...defaults, ...presets[name] };
    for (const [k, v] of Object.entries(p)) {
      if (typeof v === "boolean") $(k).checked = v;
      else $(k).value = v;
    }
  }
  function download(blob, name) {
    const a = make("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function progress(i, n, action) {
    $("progress").value = i / n;
    say(action + " · " + (i + 1) + " of " + n);
  }
  function check() {
    if (cancel) throw Error("Canceled.");
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    cancel = false;
    const lock = (on) => {
      root.querySelector(".pd-layout").inert = on;
      root.querySelector(".lm-bar").inert = on;
      $("stop").hidden = $("progress").hidden = !on;
    };
    lock(true);
    $("progress").value = 0;
    try {
      await fn();
    } catch (e) {
      say(cancel ? "Canceled." : e.message || "Could not finish. Try a smaller folder.", !cancel);
    } finally {
      lock(false);
      busy = false;
    }
  }
  function resetView() {
    view = "";
    $("search").value = "";
    $("filter").value = "";
  }
  function forget() {
    pack = [];
    for (const r of rows) delete r.out;
    text("total", "No copies prepared");
    $("zip").disabled = true;
  }
  function ready() {
    forget();
    const p = settings();
    $("print").hidden = !p.paper;
    $("keep").disabled = !p.dupes;
    text("q", $("quality").value + "%");
    $("clear").disabled = !rows.length;
    $("demo").disabled = !!rows.length && !demo;
    text(
      "summary",
      (demo ? "Example · " : "") + rows.length + " files · " + size(rows.reduce((v, r) => v + r.size, 0)),
    );
    try {
      results = audit(rows, p);
      valid = true;
      const problems = results.filter((x) => x.status !== "Pass").length;
      say(
        rows.length
          ? problems === 1
            ? "1 file needs attention."
            : problems + " files need attention."
          : "Choose a folder or drop files below.",
      );
    } catch (e) {
      results = [];
      valid = false;
      say(e.message, true);
    }
    $("fix").disabled = !results.some((x) => x.status !== "Blocked");
    $("csv").disabled = !results.length;
    text("count", rows.length);
    for (const status of ["Pass", "Review", "Blocked"])
      text(status.toLowerCase(), results.filter((r) => r.status === status).length);
    $("drop").hidden = !!rows.length;
    $("results").hidden = !rows.length;
    filter();
  }
  function filter() {
    const needle = $("search").value.trim().toLowerCase(),
      code = $("filter").value;
    visible = results.filter(
      (x) =>
        (!view || x.status === view) &&
        (!code || x.issues.some((i) => i.code === code)) &&
        (!needle || x.row.path.toLowerCase().includes(needle)),
    );
    const order = $("sort").value;
    const rank = { Blocked: 0, Review: 1, Pass: 2 };
    visible.sort((a, b) =>
      order === "priority"
        ? rank[a.status] - rank[b.status]
        : order === "size"
          ? b.row.size - a.row.size
          : order === "name"
            ? a.row.path.localeCompare(b.row.path, "en", { numeric: true })
            : a.row.w * a.row.h - b.row.w * b.row.h,
    );
    root
      .querySelectorAll("[data-view]")
      .forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
    page = 0;
    display();
  }
  function display() {
    const first = page * pageSize;
    $("rows").replaceChildren(
      ...visible.slice(first, first + pageSize).map(({ row: r, status, issues, print }) => {
        const el = make("div"),
          picture = make("span"),
          data = make("div"),
          findings = make("div"),
          label = make("b", status),
          btn = make("button", "×");
        el.className = "pd-row";
        picture.className = "pd-thumb";
        label.className = "pd-" + status;
        if (r.thumb) {
          const img = make("img");
          img.alt = "";
          img.src = r.thumb;
          picture.append(img);
        } else picture.textContent = "—";
        data.append(
          make("strong", r.path),
          make("small", (r.w ? r.w + " × " + r.h + " · " + r.type.toUpperCase() + " · " : "") + size(r.size)),
        );
        if (print)
          data.append(
            make("small", Math.floor(print.ppi) + " PPI · " + (100 * print.crop).toFixed(1) + "% crop"),
          );
        findings.append(make("span", issues.map((i) => i.label).join(" · ") || "Meets selected rules"));
        if (r.out) {
          const note = make("small", r.out);
          note.className = r.out.startsWith("Skipped") ? "pd-skip" : "pd-ok";
          findings.append(note);
        }
        btn.setAttribute("aria-label", "Remove " + r.path);
        btn.title = "Remove from this list";
        btn.onclick = () => {
          rows = rows.filter((v) => v !== r);
          if (!rows.length) {
            demo = false;
            resetView();
          }
          ready();
        };
        el.append(picture, data, findings, label, btn);
        return el;
      }),
    );
    text(
      "page",
      !valid
        ? "Correct the delivery requirements."
        : visible.length
          ? first + 1 + "–" + Math.min(visible.length, first + pageSize) + " of " + visible.length
          : "No matching files",
    );
    $("prev").disabled = page === 0;
    $("next").disabled = first + pageSize >= visible.length;
    $("rows").scrollTop = 0;
  }
  async function inspect(file, thumb = true) {
    const path = file.webkitRelativePath || file.name;
    const ext = file.name
      .split(".")
      .pop()
      .toLowerCase()
      .replace(/^jpe?g$/, "jpeg");
    const r = { file, path, ext, key: file.name.normalize("NFC").toUpperCase(), size: file.size, w: 0, h: 0 };
    let pic;
    try {
      if (!file.size) throw Error("Empty file");
      if (file.size > 50 * MiB) throw Error("Over 50 MiB");
      const buffer = await file.arrayBuffer();
      const info = header(new Uint8Array(buffer));
      if (info.w * info.h > 48e6 || !info.w || !info.h || info.w > 32000 || info.h > 32000)
        throw Error("Unsupported dimensions or over 48 MP");
      Object.assign(r, info);
      if (!info.broken && !info.animated) {
        Object.assign(r, metadata(buffer, window.ExifReader, info.meta));
        if (!window.ExifReader) r.unknown = true;
        try {
          r.hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)), (v) =>
            v.toString(16).padStart(2, "0"),
          ).join("");
        } catch {}
        pic = await createImageBitmap(file, { imageOrientation: "from-image" });
        r.w = pic.width;
        r.h = pic.height;
        const c = make("canvas"),
          k = Math.min(128 / r.w, 94 / r.h);
        c.width = Math.max(1, Math.round(r.w * k));
        c.height = Math.max(1, Math.round(r.h * k));
        const ctx = c.getContext("2d");
        ctx.drawImage(pic, 0, 0, c.width, c.height);
        if (thumb) r.thumb = c.toDataURL("image/jpeg", 0.78);
      }
    } catch (e) {
      r.error = e.name === "Error" ? e.message : "Cannot read or decode file";
    } finally {
      pic?.close();
    }
    return r;
  }
  async function add(list, example = false) {
    if (!list.length) return;
    const next = demo || example ? [] : rows.slice();
    if (list.length + next.length > 500)
      throw Error("Over 500 files. Add a smaller folder. No new files were added.");
    for (const [i, file] of list.entries()) {
      check();
      progress(i, list.length, "Checking");
      next.push(await inspect(file));
    }
    check();
    rows = next;
    demo = example;
    resetView();
    ready();
  }
  $("stop").onclick = () => {
    cancel = true;
    say("Canceling…");
  };
  $("open").onclick = $("drop").onclick = () => $("files").click();
  $("folder").hidden = !("webkitdirectory" in $("dir"));
  $("folder").onclick = () => $("dir").click();
  for (const id of ["files", "dir"])
    $(id).onchange = (e) => {
      const list = [...e.target.files];
      e.target.value = "";
      run(() => add(list));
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
    if ([...e.dataTransfer.items].some((it) => it.webkitGetAsEntry?.()?.isDirectory)) {
      say("Use Add folder to include subfolders.", true);
      return;
    }
    const list = [...e.dataTransfer.files];
    run(() => add(list));
  };
  $("demo").onclick = () =>
    run(async () => {
      say("Opening examples…");
      const list = await Promise.all(
        [
          "saliency-map-generator/assets/lake.jpg",
          "focus-stacking/assets/butterfly.jpg",
          "sensor-dust-remover/assets/arch.jpg",
          "lens-correction/assets/station.jpg",
        ].map(async (path, i) => {
          const response = await fetch(new URL(path, base));
          if (!response.ok) throw Error("Could not load examples. Choose local files.");
          return new File(
            [await response.blob()],
            ["Lake.jpg", "Butterfly.jpg", "Arch.jpg", "Station.png"][i],
            { type: "image/jpeg" },
          );
        }),
      );
      list.push(new File([list[2]], "Arch copy.jpg", { type: "image/jpeg" }));
      await add(list, true);
    });
  $("clear").onclick = () => {
    rows = [];
    demo = false;
    resetView();
    ready();
  };
  for (const k of ["filter", "search", "sort"]) $(k).oninput = filter;
  $("next").onclick = () => {
    page++;
    display();
  };
  $("prev").onclick = () => {
    page--;
    display();
  };
  root.querySelectorAll("[data-view]").forEach(
    (b) =>
      (b.onclick = () => {
        view = b.dataset.view;
        filter();
      }),
  );
  for (const name of Object.keys(presets)) $("preset").add(new Option(name, name));
  $("preset").add(new Option("Custom", ""));
  $("rules").oninput = (e) => {
    if (e.target === $("preset")) {
      if (e.target.value) preset(e.target.value);
    } else if (e.target !== $("quality") && e.target !== $("keep")) $("preset").value = "";
    ready();
  };
  $("csv").onclick = () =>
    download(new Blob([report(results)], { type: "text/csv;charset=utf-8" }), "delivery-checks.csv");

  async function convert(row, p, i) {
    const pic = await createImageBitmap(row.file, { imageOrientation: "from-image" });
    const c = make("canvas");
    try {
      const [w, h] = fit(pic.width, pic.height, p.maxEdge);
      c.width = w;
      c.height = h;
      const g = c.getContext("2d");
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, w, h);
      g.imageSmoothingQuality = "high";
      g.drawImage(pic, 0, 0, w, h);
    } finally {
      pic.close();
    }
    try {
      const stem =
        Array.from(
          row.file.name
            .normalize("NFC")
            .replace(/\.[^.]*$/, "")
            .replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, "_"),
        )
          .slice(0, 55)
          .join("") || "photo";
      const filename = String(i + 1).padStart(3, "0") + "-" + stem + ".jpg";
      let q = +$("quality").value;
      while (true) {
        check();
        const blob = await new Promise((resolve) => c.toBlob(resolve, "image/jpeg", q / 100));
        if (!blob || blob.type !== "image/jpeg") throw Error("JPEG encoding failed");
        if (!p.maxMB || blob.size <= p.maxMB * 1e6 || q === 60) {
          const out = await inspect(new File([blob], filename, { type: "image/jpeg" }), false);
          return { ...out, q, original: row };
        }
        q = Math.max(60, q - 5);
      }
    } finally {
      c.width = c.height = 1;
    }
  }
  $("fix").onclick = () =>
    run(async () => {
      const p = settings(),
        copies = [],
        notes = new Map();
      let bytes = 0;
      const seen = new Set();
      for (const [i, res] of results.entries()) {
        check();
        progress(i, results.length, "Preparing");
        const { row: r, issues } = res;
        const keepFirst = $("keep").checked && r.hash && !seen.has(r.hash);
        const blocked = issues.filter(
          (x) => ["read", "print", "crop"].includes(x.code) || (x.code === "duplicate" && !keepFirst),
        );
        if (r.w && Math.max(r.w, r.h) < p.minEdge) blocked.push({ label: "Too small" });
        if (blocked.length) {
          notes.set(r, "Skipped · " + blocked.map((x) => x.label).join(", "));
          continue;
        }
        let out;
        try {
          out = await convert(r, p, i);
        } catch (e) {
          check();
          notes.set(r, "Skipped · Could not encode JPEG");
          continue;
        }
        check();
        if (out.error || out.broken || out.gps || out.author || out.unknown) {
          notes.set(r, "Skipped · Copy could not be verified");
          continue;
        }
        if (p.maxMB && out.size > p.maxMB * 1e6) {
          notes.set(r, "Skipped · Still over size limit at 60%");
          continue;
        }
        bytes += out.size;
        if (bytes > 240 * MiB)
          throw Error("Copies exceed 240 MiB. Reduce the maximum edge or use smaller batches.");
        seen.add(r.hash);
        copies.push(out);
      }
      check();
      const prepared = [];
      for (const { row: r, status, issues } of audit(copies, p)) {
        if (status !== "Pass") {
          notes.set(r.original, "Skipped · " + issues.map((v) => v.label).join(", "));
          continue;
        }
        notes.set(r.original, r.path + " · " + r.w + " × " + r.h + " · " + r.q + "% · " + size(r.size));
        prepared.push(r);
      }
      pack = prepared;
      for (const row of rows) row.out = notes.get(row);
      const n = pack.length,
        skipped = rows.length - n;
      text(
        "total",
        n + " ready · " + size(pack.reduce((total, r) => total + r.size, 0)) + " · " + skipped + " skipped",
      );
      $("zip").disabled = !n;
      say(
        n +
          " of " +
          rows.length +
          " JPEG copies passed. " +
          (skipped ? "See skipped files in the CSV report." : "Download your ZIP."),
        !n,
      );
      display();
    });
  $("zip").onclick = () =>
    run(async () => {
      const chunks = [];
      let done = false,
        error;
      const zip = new fflate.Zip((err, block, final) => {
        if (err) error = err;
        else chunks.push(new Blob([block]));
        if (final) done = true;
      });
      try {
        for (const [i, r] of pack.entries()) {
          check();
          progress(i, pack.length, "Packaging");
          const entry = new fflate.ZipPassThrough(r.path);
          zip.add(entry);
          for (let offset = 0; offset < r.file.size; offset += 4 * MiB) {
            check();
            const data = new Uint8Array(await r.file.slice(offset, offset + 4 * MiB).arrayBuffer());
            entry.push(data, offset + 4 * MiB >= r.file.size);
            if (error) throw error;
          }
        }
        zip.end();
        check();
        if (error || !done) throw error || Error("Could not finish the archive.");
        download(new Blob(chunks, { type: "application/zip" }), "checked-delivery.zip");
        say(pack.length + " JPEG copies packaged. Check the files before sending.");
      } finally {
        if (!done) zip.terminate();
      }
    });
  preset("Client gallery");
  ready();
})();
