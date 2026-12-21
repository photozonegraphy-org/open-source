"use strict";
(() => {
  const { limit, split, parse, proof, index, match, csv } = SelectMatch;
  const root = document.getElementById("lm"),
    $ = (id) => document.getElementById("cm-" + id);
  const base = new URL("../", document.currentScript.src);
  const text = (id, value) => ($(id).textContent = value);
  const make = (tag, value) => {
    const e = document.createElement(tag);
    if (value !== undefined) e.textContent = value;
    return e;
  };
  const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MiB" : Math.ceil(n / 1024) + " KiB");
  const choices = new Map();
  let batches = [],
    counter = 0,
    files = [],
    db = index([]),
    shortlist = null,
    picks = [],
    report,
    visible = [],
    unresolved = [],
    page = 0,
    busy = false,
    cancel = false,
    example = false,
    thumbs = [],
    drawing = false;
  const pageSize = 25;
  const eligible = (f) => /^(jpg|jpeg|jpe|png|webp)$/i.test(f.extension) && f.file.size <= 40000000;
  function say(s, warning = false) {
    text("message", s);
    $("message").classList.toggle("cm-warning", warning);
  }
  function download(blob, name) {
    const a = make("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    cancel = false;
    const lock = (v) => {
      root.querySelector(".cm-layout").inert = v;
      root.querySelector(".lm-bar").inert = v;
      $("stop").hidden = !v;
    };
    lock(true);
    try {
      await fn();
    } catch (e) {
      say(e.message || "Could not finish. Try a smaller selection.", true);
    } finally {
      busy = false;
      lock(false);
      if (cancel) say("Canceled.");
    }
  }
  $("stop").onclick = () => {
    cancel = true;
    say("Canceling…");
  };
  function rebuild() {
    files = batches.flatMap((b) => b.files);
    db = index(files);
    $("batches").replaceChildren(
      ...batches.map((b) => {
        const row = make("div"),
          name = make("span", b.id + " · " + b.label + " (" + b.files.length + ")"),
          btn = make("button", "×");
        btn.setAttribute("aria-label", "Remove source " + b.id);
        btn.onclick = () => {
          batches = batches.filter((x) => x !== b);
          if (!batches.length) example = false;
          rebuild();
        };
        row.append(name, btn);
        return row;
      }),
    );
    if (!batches.length) text("batches", "No sources yet");
    ready(true);
  }
  function ready(reset = false) {
    if (reset) {
      choices.clear();
      $("part").value = "1";
    }
    let error = "";
    const json = shortlist !== null;
    $("picks").hidden = $("rules").hidden = json;
    $("proof").hidden = !json;
    $("demo").disabled = !!(files.length || json || $("picks").value.trim()) && !example;
    text("summary", files.length.toLocaleString("en") + " source files");
    if (json) {
      const total = files.filter(eligible),
        pending = total.filter((f) => !f.hash);
      text(
        "progress",
        total.length -
          pending.length +
          " of " +
          total.length +
          " eligible gallery photos checked. Add the exact images used for the gallery.",
      );
      $("scan").disabled = !pending.length;
    }
    try {
      picks = shortlist || parse($("picks").value);
      report = match(
        db,
        picks,
        {
          kind: $("kind").value,
          numbers: !json && $("numbers").checked,
          side: $("sidecar").checked,
          prefix: json ? "" : $("prefix").value,
          suffix: json ? "" : $("suffix").value,
        },
        choices,
      );
    } catch (e) {
      error = e.message;
      picks = [];
      report = match(db, []);
    }
    text("count", picks.length + " picks");
    const rows = report.results,
      parts = report.archives;
    const count = (status) => rows.filter((r) => r.status === status).length;
    text("ready", report.sets);
    text("choose", count("Choose"));
    text("missing", count("Missing") + count("Unverified"));
    text("repeat", count("Repeat"));
    unresolved = rows.filter((r) => ["Missing", "Choose", "Unverified"].includes(r.status));
    $("empty").hidden = !!rows.length && !!files.length;
    $("results").hidden = !$("empty").hidden;
    text(
      "hint",
      error ||
        (files.length
          ? "Add the client’s filenames or import a shortlist."
          : "Add your shoot files, or try the example above."),
    );
    $("csv").disabled = !rows.length;
    $("names").disabled = !report.sets;
    $("unresolved").disabled = !unresolved.length;
    $("zip").disabled = !parts.length;
    const prev = +$("part").value || 1;
    $("part").hidden = parts.length < 2;
    $("part").replaceChildren(
      ...parts.map(
        (part, i) => new Option("ZIP " + (i + 1) + " of " + parts.length + " · " + size(part.bytes), i + 1),
      ),
    );
    if (parts.length) $("part").value = Math.min(prev, parts.length);
    text("zip", parts.length > 1 ? "Download part" : "Download ZIP");
    text(
      "total",
      parts.length
        ? parts.reduce((n, a) => n + a.files.length, 0) +
            " files · " +
            size(parts.reduce((n, a) => n + a.bytes, 0)) +
            " · " +
            parts.length +
            " ZIP " +
            (parts.length > 1 ? "parts" : "part")
        : "Nothing to export",
    );
    say(
      error ||
        (example
          ? "Example shoot · Clear all before adding your own files."
          : json && count("Unverified")
            ? "Check fingerprints to match the returned shortlist."
            : !files.length
              ? "Add a shoot folder or original files."
              : !rows.length
                ? "Waiting for client picks."
                : unresolved.length
                  ? unresolved.length + " unresolved · excluded from ZIP."
                  : "All requests accounted for."),
      !!error,
    );
    filter(!reset);
  }
  function filter(keep = false) {
    const flag = $("filter").value,
      needle = $("search").value.trim().toLowerCase();
    visible = report.results.filter(
      (r) =>
        (!flag || r.status === flag) &&
        (!needle ||
          [r.pick.name, r.pick.note, r.query, r.group?.dir].join(" ").toLowerCase().includes(needle)),
    );
    page = keep ? Math.min(page, Math.max(0, Math.ceil(visible.length / pageSize) - 1)) : 0;
    display();
  }
  function label(g) {
    return "[" + g.batch + "] " + g.dir + g.stem + " · " + g.items.map((f) => f.extension).join(" + ");
  }
  function options(r) {
    const panel = make("div"),
      sel = make("select");
    sel.setAttribute("aria-label", "Choose source for " + r.pick.name);
    function populate(needle = "") {
      const list = needle
        ? r.groups.filter((g) => label(g).toLowerCase().includes(needle.toLowerCase()))
        : r.groups;
      sel.replaceChildren(
        new Option(
          list.length > 100
            ? "First 100 of " + list.length + " · narrow search"
            : "Choose a source (" + list.length + ")",
          "",
        ),
      );
      const subset = list.slice(0, 100);
      if (r.group && !subset.includes(r.group)) subset.push(r.group);
      for (const g of subset) sel.add(new Option(label(g), g.id));
      sel.value = r.group?.id || "";
    }
    if (r.groups.length > 100) {
      const search = make("input");
      search.type = "text";
      search.placeholder = "Filter candidate folders";
      search.setAttribute("aria-label", search.placeholder);
      search.oninput = () => populate(search.value);
      panel.append(search);
    }
    populate();
    sel.onchange = () => {
      const i = report.results.indexOf(r);
      if (sel.value) choices.set(i, sel.value);
      else choices.delete(i);
      $("part").value = "1";
      ready();
    };
    panel.append(sel);
    return panel;
  }
  async function previews() {
    if (drawing) return;
    drawing = true;
    try {
      while (thumbs.length) {
        const { f, box } = thumbs.shift();
        if (!box.isConnected) continue;
        let image;
        if (f.thumb === undefined) {
          try {
            image = await createImageBitmap(f.file, { resizeWidth: 144, resizeQuality: "low" });
            if (image.height > 1600) throw Error();
            const c = make("canvas"),
              k = Math.min(144 / image.width, 100 / image.height);
            c.width = 144;
            c.height = 100;
            c.getContext("2d").drawImage(
              image,
              (144 - image.width * k) / 2,
              (100 - image.height * k) / 2,
              image.width * k,
              image.height * k,
            );
            f.thumb = c.toDataURL("image/jpeg", 0.8);
          } catch {
            f.thumb = "";
          } finally {
            image?.close();
          }
        }
        if (f.thumb && box.isConnected) {
          const img = make("img");
          img.src = f.thumb;
          img.alt = "";
          box.replaceChildren(img);
        }
      }
    } finally {
      drawing = false;
    }
  }
  function display() {
    const start = page * pageSize;
    thumbs = [];
    $("rows").replaceChildren(
      ...visible.slice(start, start + pageSize).map((r) => {
        const row = make("div"),
          box = make("span"),
          name = make("div"),
          details = make("div"),
          state = make("div");
        row.className = "cm-row";
        box.className = "cm-thumb";
        const group = r.group;
        const img = group?.items.find((f) => eligible(f) && f.file.size < 12e6);
        box.textContent = group
          ? group.items.find((f) => f.kind !== "side").extension.toUpperCase()
          : r.status === "Choose"
            ? "?"
            : "—";
        if (img) thumbs.push({ f: img, box });
        name.append(
          make("b", r.pick.name),
          make("small", r.reason + (r.pick.rating ? " · " + r.pick.rating + " / 5" : "")),
        );
        if (r.pick.note) name.append(make("p", r.pick.note));
        if (r.groups.length > 1) details.append(options(r));
        else if (group) details.append(make("b", "[" + group.batch + "] " + (group.dir || "Loose files")));
        else
          details.append(
            make("b", r.status === "Unverified" ? "No matching fingerprint" : "No matching source"),
          );
        if (r.files.length) details.append(make("small", r.files.map((f) => f.item.file.name).join(" · ")));
        else if (r.status === "Repeat") details.append(make("small", "Already included once"));
        else if (r.status !== "Unverified") details.append(make("small", r.query));
        else details.append(make("small", r.pick.id.slice(0, 16) + "…"));
        const badge = make("b", r.status);
        badge.className = "cm-" + r.status;
        state.append(badge);
        if (r.files.length)
          state.append(make("small", "ZIP " + [...new Set(r.files.map((f) => f.part))].join(", ")));
        row.append(box, name, details, state);
        return row;
      }),
    );
    text(
      "page",
      visible.length
        ? start + 1 + "–" + Math.min(visible.length, start + pageSize) + " of " + visible.length
        : "No matching requests",
    );
    $("prev").disabled = !page;
    $("next").disabled = start + pageSize >= visible.length;
    previews();
  }
  function resetList() {
    shortlist = null;
    $("picks").value = "";
    $("filter").value = "";
    $("search").value = "";
  }
  function clear() {
    resetList();
    counter = 0;
    example = false;
    batches = [];
    $("skip").hidden = true;
    $("prefix").value = $("suffix").value = "";
    $("numbers").checked = false;
    $("sidecar").checked = true;
    $("kind").value = "all";
    rebuild();
  }
  function batch(input, label) {
    const id = ++counter,
      items = [],
      skips = [],
      seen = new Set();
    for (const file of input) {
      const path = file.webkitRelativePath || file.name;
      const parts = split(file.name);
      if (!parts || !file.size || file.size > limit) {
        skips.push(path + " · " + (!parts ? "unsupported extension" : !file.size ? "empty" : "over 250 MiB"));
        continue;
      }
      const identity = JSON.stringify([
        path.slice(0, -file.name.length),
        file.name.normalize("NFC").toUpperCase(),
      ]);
      if (seen.has(identity)) return { duplicate: path };
      seen.add(identity);
      items.push({ ...parts, file, path, batch: id, dir: path.slice(0, -file.name.length) });
    }
    return {
      id,
      label: label || input[0]?.webkitRelativePath?.split("/")[0] || "Loose files",
      files: items,
      skips,
    };
  }
  function add(input) {
    if (busy || !input.length) return;
    if (example) clear();
    const b = batch(input);
    if (b.duplicate) {
      say("Source not added. Duplicate name " + b.duplicate + ". Add each camera folder separately.", true);
      return;
    }
    if (files.length + b.files.length > 10000) {
      say("Over 10,000 files. Add a smaller folder.", true);
      return;
    }
    if (b.files.length) batches.push(b);
    $("skip").hidden = !b.skips.length;
    $("skip").querySelector("summary").textContent = b.skips.length + " skipped in last import";
    $("skip").querySelector("p").textContent = b.skips.slice(0, 50).join(" / ");
    rebuild();
    if (b.skips.length) say(b.skips.length + " skipped. Review Source folders.", true);
  }

  for (const k of ["files", "dir"])
    $(k).onchange = (e) => {
      const list = [...e.target.files];
      e.target.value = "";
      add(list);
    };
  $("folder").hidden = !("webkitdirectory" in $("dir"));
  $("open").onclick = $("drop").onclick = () => $("files").click();
  $("folder").onclick = () => $("dir").click();
  $("clear").onclick = clear;
  $("reset").onclick = () => {
    resetList();
    ready(true);
  };
  for (const k of ["picks", "prefix", "suffix", "kind", "numbers", "sidecar"])
    $(k).oninput = () => ready(true);
  $("filter").oninput = $("search").oninput = () => filter();
  $("prev").onclick = () => {
    page--;
    display();
    $("rows").scrollTop = 0;
  };
  $("next").onclick = () => {
    page++;
    display();
    $("rows").scrollTop = 0;
  };
  $("names").onclick = () => {
    const stems = report.results.filter((r) => r.status === "Ready").map((r) => r.group.stem);
    download(new Blob([stems.join("\r\n")], { type: "text/plain;charset=utf-8" }), "matched-names.txt");
  };
  $("returned").onclick = () => $("photos").click();
  $("photos").onchange = (e) => {
    const list = [...e.target.files];
    e.target.value = "";
    if (busy || !list.length) return;
    if (list.length > 1000 || list.some((f) => split(f.name)?.kind !== "image")) {
      say("Choose up to 1,000 rendered photos for the pick list.", true);
      return;
    }
    if (example) clear();
    resetList();
    $("picks").value = list.map((f) => '"' + f.name.replaceAll('"', '""') + '"').join("\n");
    ready(true);
  };
  $("import").onclick = () => $("list").click();
  function importList(f) {
    run(async () => {
      if (f.size > 2e6) throw Error("Choose a list under 2 MB.");
      const raw = await f.text();
      if (cancel) return;
      const json = /\.json$/i.test(f.name);
      const list = json ? proof(raw) : parse(raw);
      if (list.length > 1000 || !list.length) throw Error("Choose a list of 1 to 1,000 selected photos.");
      if (example) clear();
      resetList();
      if (json) {
        shortlist = list;
        text("proofname", f.name);
      } else $("picks").value = raw;
      ready(true);
    });
  }
  $("list").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) importList(f);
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
    if ([...e.dataTransfer.items].some((it) => it.webkitGetAsEntry?.()?.isDirectory)) {
      say("Use Add shoot folder to keep subfolders separate.", true);
      return;
    }
    const list = [...e.dataTransfer.files];
    if (list.length === 1 && /\.(txt|csv|tsv|json)$/i.test(list[0].name)) importList(list[0]);
    else add(list);
  };
  $("scan").onclick = () =>
    run(async () => {
      if (!window.crypto?.subtle) throw Error("Open over HTTPS or localhost for fingerprint checks.");
      const pending = files.filter((f) => eligible(f) && !f.hash);
      let errors = 0;
      for (const [i, f] of pending.entries()) {
        if (cancel) break;
        say("Checking " + (i + 1) + " of " + pending.length + " · " + f.file.name);
        try {
          const digest = await crypto.subtle.digest("SHA-256", await f.file.arrayBuffer());
          f.hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
        } catch {
          errors++;
        }
      }
      rebuild();
      if (errors) say(errors + " files could not be checked. Try adding the originals again.", true);
    });
  $("demo").onclick = () =>
    run(async () => {
      say("Opening example shoot…");
      const [lake, arch, station] = await Promise.all(
        [
          "saliency-map-generator/assets/lake.jpg",
          "sensor-dust-remover/assets/arch.jpg",
          "lens-correction/assets/station.jpg",
        ].map(async (path) => {
          const r = await fetch(new URL(path, base));
          if (!r.ok) throw Error("Example unavailable. Add local files.");
          return r.blob();
        }),
      );
      if (cancel) return;
      clear();
      example = true;
      const photo = (blob, name) => new File([blob], name + ".JPG", { type: "image/jpeg" });
      batches = [
        batch(
          [
            photo(lake, "IMG_0421"),
            new File(["<x:xmpmeta xmlns:x='adobe:ns:meta/'/>"], "IMG_0421.xmp"),
            photo(arch, "IMG_0422"),
          ],
          "Card A",
        ),
        batch([photo(station, "IMG_0422"), photo(station, "IMG_0423")], "Card B"),
      ];
      batches.forEach((b) =>
        b.files.forEach((f) => {
          f.dir = b.label + "/";
          f.path = f.dir + f.file.name;
        }),
      );
      $("picks").value = "IMG_0421.jpg\nIMG_0422.jpg\nIMG_0423.jpg\nIMG_0424.jpg\nIMG_0421";
      rebuild();
    });
  $("csv").onclick = () =>
    download(new Blob([csv(report.results)], { type: "text/csv;charset=utf-8" }), "match-report.csv");
  $("unresolved").onclick = () => {
    if (shortlist) {
      const photos = unresolved.map((r) => ({
        id: r.pick.id,
        pick: true,
        note: r.pick.note,
        rating: r.pick.rating,
      }));
      download(
        new Blob([JSON.stringify({ version: "photozone-proofs-v1", photos }, null, 2)], {
          type: "application/json",
        }),
        "unresolved-picks.json",
      );
    } else {
      const names = unresolved.map((r) => '"' + r.pick.name.replaceAll('"', '""') + '"').join("\r\n");
      download(new Blob([names], { type: "text/plain;charset=utf-8" }), "unresolved-picks.txt");
    }
  };
  $("zip").onclick = () =>
    run(async () => {
      const number = +$("part").value || 1,
        part = report.archives[number - 1];
      const chunks = [];
      let error,
        done = false;
      const zip = new fflate.Zip((err, chunk, final) => {
        if (err) error = err;
        else chunks.push(new Blob([chunk]));
        if (final) done = true;
      });
      try {
        for (const [i, entry] of part.files.entries()) {
          if (cancel) return;
          const file = entry.item.file;
          say("Copying " + (i + 1) + " of " + part.files.length + " · " + file.name);
          const stream = new fflate.ZipPassThrough(entry.path);
          zip.add(stream);
          const step = 4 * 1024 * 1024;
          for (let offset = 0; offset < file.size; offset += step) {
            if (cancel) return;
            const block = new Uint8Array(await file.slice(offset, offset + step).arrayBuffer());
            if (block.length !== Math.min(step, file.size - offset))
              throw Error("Incomplete read. Reopen " + file.name);
            stream.push(block, offset + step >= file.size);
            if (error) throw error;
          }
        }
        zip.end();
        if (error || !done) throw error || Error("ZIP incomplete. Try a smaller list.");
        if (cancel) return;
        download(
          new Blob(chunks, { type: "application/zip" }),
          "client-selects-" + String(number).padStart(2, "0") + ".zip",
        );
        say(
          "ZIP " +
            number +
            " of " +
            report.archives.length +
            " · " +
            part.files.length +
            " files. " +
            (number < report.archives.length ? "Choose the next part above." : ""),
        );
      } finally {
        if (!done) zip.terminate();
      }
    });
  clear();
})();
