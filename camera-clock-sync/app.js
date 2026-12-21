(() => {
  "use strict";
  const E = CameraSync,
    root = document.getElementById("lm"),
    $ = (k) => document.getElementById("cs-" + k);
  const esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const note = (s) => ($("message").textContent = s);
  const colors = ["#00745d", "#365da1", "#a24e1c", "#734189", "#a13464", "#306975"];
  const opt = (v, name) => '<option value="' + v + '">' + esc(name) + "</option>";
  const offset = (seconds) => {
    const n = Math.abs(seconds);
    return (
      (seconds < 0 ? "−" : seconds > 0 ? "+" : "") +
      [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map((v) => String(v).padStart(2, "0")).join(":")
    );
  };
  let serial = 0,
    groups = [],
    current = 0,
    rows = [],
    page = 0,
    busy = false,
    example = false;
  const active = () => groups[current];
  const photos = () => groups.flatMap((g) => g.items);
  const bytes = () => photos().reduce((n, v) => n + v.file.size, 0);
  const stampInput = (t) => E.stamp(t).replace(" ", "T");
  function makeGroup() {
    const i = colors.findIndex((c) => !groups.some((g) => g.color === c));
    return {
      name: "Camera " + "ABCDEF"[i],
      color: colors[i],
      items: [],
      mode: "manual",
      seconds: "0",
      first: null,
      last: null,
    };
  }
  function discard(group) {
    for (const item of group.items) URL.revokeObjectURL(item.url);
  }
  function clear() {
    $("order").value = "corrected";
    $("linked").checked = false;
    $("prefix").checked = true;
    groups.forEach(discard);
    groups = [];
    groups.push(makeGroup());
    current = page = 0;
    example = false;
    $("errors").hidden = true;
    $("reasons").textContent = "";
  }
  function confirm(title, content, action, run) {
    $("title").textContent = title;
    $("content").innerHTML = content;
    $("confirm").textContent = action;
    $("form").onsubmit = (e) => {
      e.preventDefault();
      $("dialog").close();
      run();
    };
    $("dialog").showModal();
  }
  $("close").onclick = () => $("dialog").close();
  function freeze(state) {
    busy = state;
    for (const e of root.children) if (!["cs-message", "cs-dialog"].includes(e.id)) e.inert = state;
    root.setAttribute("aria-busy", state);
  }
  function rule(g) {
    if (!g.items.length) return { offset: 0 };
    if (g.mode === "manual") {
      const n = Number(g.seconds);
      if (!g.seconds.trim() || !Number.isSafeInteger(n)) throw Error("Enter an offset in whole seconds.");
      return { offset: n };
    }
    const first = g.items.find((v) => v.id === g.first.id).time;
    const delta = (a) => E.parse(a.length === 16 ? a + ":00" : a);
    const out = { first, offset: delta(g.first.correct) - first };
    if (g.mode === "drift") {
      out.drift = true;
      out.last = g.items.find((v) => v.id === g.last.id).time;
      out.endOffset = delta(g.last.correct) - out.last;
    }
    return out;
  }
  function corrected(item, g) {
    const change = E.shift(item.time, rule(g));
    if ($("linked").checked) for (const d of Object.values(item.dates)) E.stamp(d.time + change);
    return item.time + change;
  }
  function refRow(g, key) {
    const a = g[key],
      v = g.items.find((v) => v.id === a.id);
    const matches = groups
      .filter((other) => g !== other)
      .flatMap((other) =>
        other.items.map((item) => {
          try {
            return opt(
              corrected(item, other),
              other.name + " · " + item.name + " · " + E.stamp(corrected(item, other)),
            );
          } catch {
            return "";
          }
        }),
      )
      .join("");
    return (
      '<div class="cs-ref"><label>' +
      (key === "first" ? "Reference photo" : "Later reference") +
      '<select id="cs-' +
      key +
      '">' +
      g.items.map((item) => opt(item.id, item.name + " · " + E.stamp(item.time))).join("") +
      '</select></label><button type="button" class="cs-preview" data-preview="' +
      v.id +
      '"><img src="' +
      v.url +
      '" alt="Enlarge ' +
      esc(v.name) +
      '"><span>Recorded<br>' +
      E.stamp(v.time) +
      '</span></button><label>Correct time<input id="cs-' +
      key +
      '-date" type="datetime-local" step="1" value="' +
      esc(a.correct) +
      '"></label>' +
      (matches
        ? '<label>Copy time from another camera<select id="cs-' +
          key +
          '-copy"><option value="">Choose matching shot…</option>' +
          matches +
          "</select></label>"
        : "") +
      "</div>"
    );
  }
  function fields() {
    const g = active();
    const list = g.items;
    if (list.length) {
      for (const key of ["first", "last"]) {
        if (!list.some((v) => v.id === g[key]?.id)) {
          const item = key === "first" ? list[0] : list.at(-1);
          g[key] = { id: item.id, correct: stampInput(item.time) };
        }
      }
    }
    for (const key of ["manual", "reference", "drift"]) {
      $(key).setAttribute("aria-pressed", g.mode === key);
      $(key).disabled = key === "reference" ? !list.length : key === "drift" ? list.length < 2 : false;
    }
    if (g.mode === "manual") {
      $("fields").innerHTML =
        '<label>Shift in seconds<input type="number" step="1" id="cs-seconds" value="' +
        esc(g.seconds) +
        '"></label><div class="cs-quick">' +
        [-3600, -60, -1, 1, 60, 3600]
          .map(
            (v) =>
              '<button data-delta="' +
              v +
              '">' +
              (v > 0 ? "+" : "−") +
              (Math.abs(v) === 3600 ? "1h" : Math.abs(v) === 60 ? "1m" : "1s") +
              "</button>",
          )
          .join("") +
        "</div><p>Use a negative value if the camera was ahead. Add a camera set for each separate clock.</p>";
      $("seconds").oninput = () => {
        g.seconds = $("seconds").value;
        render();
      };
      $("fields")
        .querySelectorAll("button")
        .forEach(
          (b) =>
            (b.onclick = () => {
              g.seconds = String((Number(g.seconds) || 0) + Number(b.dataset.delta));
              $("seconds").value = g.seconds;
              render();
            }),
        );
    } else {
      const keys = g.mode === "drift" ? ["first", "last"] : ["first"];
      $("fields").innerHTML =
        keys.map((k) => refRow(g, k)).join("") +
        "<p>" +
        (keys.length === 2
          ? "Linear drift extends beyond both reference shots. Check the first and last corrections."
          : "Copy a matching time once or enter it manually. Copies do not follow later edits.") +
        "</p>";
      for (const key of keys) {
        $(key).value = g[key].id;
        $(key).onchange = () => {
          const item = list.find((v) => v.id === +$(key).value);
          let time = item.time;
          try {
            time = corrected(item, g);
          } catch {}
          g[key] = { id: item.id, correct: stampInput(time) };
          fields();
          render();
        };
        $(key + "-date").oninput = () => {
          g[key].correct = $(key + "-date").value;
          render();
        };
        if ($(key + "-copy"))
          $(key + "-copy").onchange = () => {
            const s = $(key + "-copy");
            if (!s.value) return;
            g[key].correct = stampInput(Number(s.value));
            $(key + "-date").value = g[key].correct;
            s.value = "";
            render();
          };
      }
    }
  }
  function select(index) {
    current = index;
    page = 0;
    $("camera").innerHTML = groups
      .map((g, i) => opt(i, (g.name || "Untitled") + " · " + g.items.length))
      .join("");
    $("camera").value = index;
    $("name").value = active().name;
    $("add").disabled = groups.length >= 6;
    $("remove").disabled = groups.length === 1 && !active().items.length;
    fields();
    render();
  }
  function drawTimeline() {
    const recorded = $("order").value === "recorded";
    const key = recorded ? "time" : "corrected";
    const start = Math.min(...rows.map((v) => v[key])),
      end = Math.max(...rows.map((v) => v[key]));
    $("chart").innerHTML =
      groups
        .map((g) => {
          const points = rows.filter((r) => r.group === g);
          if (!points.length) return "";
          return (
            '<div class="cs-track" style="--ink-set:' +
            g.color +
            '"><b>' +
            esc(g.name || "Untitled") +
            "</b><div>" +
            points
              .map(
                (v) =>
                  '<i title="' +
                  esc(v.name) +
                  " · " +
                  E.stamp(v[key]) +
                  '" style="left:' +
                  (start === end ? 50 : ((v[key] - start) * 100) / (end - start)) +
                  '%"></i>',
              )
              .join("") +
            "</div></div>"
          );
        })
        .join("") +
      '<div class="cs-top"><small>' +
      E.stamp(start) +
      "</small><small>" +
      E.stamp(end) +
      "</small></div>";
  }
  function render() {
    const g = active(),
      count = photos().length;
    $("summary").textContent = count + " photos · " + (bytes() / 1e6).toFixed(1) + " MB";
    $("prompt").textContent = "Drop photos from " + (g.name || "this camera");
    $("drop").hidden = !!count;
    $("work").hidden = !count;
    $("warning").textContent = "";
    $("offset").textContent = "";
    $("csv").disabled = $("download").disabled = true;
    let errors = [];
    rows = [];
    for (const group of groups) {
      try {
        const set = group.items.map((v) => ({
          ...v,
          group,
          camera: group.name || "Untitled",
          corrected: corrected(v, group),
        }));
        if (g === group) {
          const first = set[0],
            last = set.at(-1);
          $("offset").textContent =
            "Correction · " +
            (first
              ? offset(first.corrected - first.time) +
                (g.mode === "drift" ? " → " + offset(last.corrected - last.time) : "")
              : offset(Number(g.seconds) || 0));
        }
        rows.push(...set);
      } catch (e) {
        errors.push((group.name || "Untitled") + " · " + e.message);
      }
    }
    $("offset").classList.toggle("cs-invalid", errors.length > 0 && !$("offset").textContent);
    if (errors.length && !$("offset").textContent) $("offset").textContent = errors.join(" / ");
    if (errors.length || !count) {
      $("warning").textContent = $("offset").classList.contains("cs-invalid") ? "" : errors.join(" / ");
      for (const k of ["chart", "table"]) $(k).replaceChildren();
      $("paging").hidden = true;
      return;
    }
    rows.sort(E.order);
    rows.forEach((v, i) => (v.output = E.filename(v, i, $("prefix").checked)));
    $("csv").disabled = $("download").disabled = false;
    const zones = new Set(rows.map((r) => r.zone || "unknown"));
    $("warning").textContent =
      zones.size > 1 ? "Different or missing time-zone tags. Check wall times manually before export." : "";
    drawTimeline();
    const display =
      $("order").value === "recorded" ? [...rows].sort((a, b) => a.time - b.time || a.id - b.id) : rows;
    const max = Math.ceil(count / 25);
    page = Math.min(max - 1, page);
    $("paging").hidden = max <= 1;
    $("page").textContent = page + 1 + " of " + max;
    $("next").disabled = page + 1 === max;
    $("prev").disabled = !page;
    $("table").innerHTML =
      '<div class="cs-row cs-heading"><span>Photo</span><span>Recorded</span><span>Corrected</span><span>Shift</span><span></span></div>' +
      display
        .slice(25 * page, 25 * page + 25)
        .map((v) => {
          const format = (t) =>
            "<time>" + E.stamp(t).replace(" ", "<br>") + (v.sub ? "." + v.sub : "") + "</time>";
          return (
            '<div class="cs-row" style="--ink-set:' +
            v.group.color +
            '"><button class="cs-thumb" data-preview="' +
            v.id +
            '"><img loading="lazy" src="' +
            v.url +
            '" alt=""><span>' +
            esc(v.name) +
            "<small>" +
            esc(v.camera) +
            "</small></span></button><div><small>Recorded</small>" +
            format(v.time) +
            "</div><div><small>Corrected</small>" +
            format(v.corrected) +
            "</div><span>" +
            offset(v.corrected - v.time) +
            '</span><button data-one="' +
            v.id +
            '" title="Save ' +
            esc(v.output) +
            '">Save</button></div>'
          );
        })
        .join("");
  }
  function useAsReference(v) {
    const group = v.group;
    group.first = { id: v.id, correct: stampInput(v.corrected) };
    group.mode = "reference";
    select(groups.indexOf(group));
    $("first-date").focus();
  }
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-preview]");
    if (!b) return;
    const v = photos().find((p) => p.id === +b.dataset.preview);
    const group = groups.find((g) => g.items.includes(v));
    const target = rows.find((r) => r.id === v.id);
    confirm(
      v.name,
      '<img src="' +
        v.url +
        '" alt="Reference photo"><p>' +
        esc(group.name) +
        " · " +
        esc(v.model) +
        " · " +
        E.stamp(v.time) +
        " " +
        esc(v.zone) +
        "</p>",
      "Use as reference",
      () => useAsReference(target || { ...v, group, corrected: v.time }),
    );
  });
  $("camera").onchange = () => select(+$("camera").value);
  $("name").oninput = () => {
    active().name = $("name").value;
    $("camera").selectedOptions[0].textContent =
      (active().name || "Untitled") + " · " + active().items.length;
    render();
  };
  $("add").onclick = () => {
    groups.push(makeGroup());
    select(groups.length - 1);
    note("Add photos from the next camera to this empty set.");
    $("name").select();
  };
  $("remove").onclick = () =>
    confirm(
      "Remove this camera set?",
      "Its photos and corrections will leave this session.",
      "Remove",
      () => {
        discard(active());
        groups.splice(current, 1);
        if (!groups.length) clear();
        select(0);
      },
    );
  $("clear").onclick = () =>
    confirm("Clear all camera sets?", "All unsaved corrections will be lost.", "Clear all", () => {
      clear();
      select(0);
      note("Ready for a new shoot.");
    });
  $("reset").onclick = () => {
    Object.assign(active(), { mode: "manual", seconds: "0", first: null, last: null });
    fields();
    render();
  };
  for (const k of ["manual", "reference", "drift"])
    $(k).onclick = () => {
      const g = active();
      // Carry the current calibration into the reference controls when switching modes.
      try {
        const prev = rule(g);
        if (k === "manual" && g.mode !== "manual") g.seconds = String(prev.offset);
        if ((g.mode === "manual" && k !== "manual") || (g.mode === "reference" && k === "drift")) {
          for (const key of ["first", "last"]) {
            const item = g.items.find((v) => v.id === g[key].id);
            g[key].correct = stampInput(item.time + E.shift(item.time, prev));
          }
        }
      } catch {
        /* Allow switching away from an incomplete date. */
      }
      g.mode = k;
      fields();
      render();
    };
  $("next").onclick = () => {
    page++;
    render();
  };
  $("prev").onclick = () => {
    page--;
    render();
  };
  $("order").onchange = () => {
    page = 0;
    render();
  };
  $("prefix").onchange = render;
  $("linked").onchange = render;

  async function ingest(files, demo = false) {
    if (busy || !files.length) return;
    if (!demo && example) {
      confirm(
        "Replace the example?",
        "This will clear both example cameras before opening your photos.",
        "Open my photos",
        () => {
          clear();
          select(0);
          ingest(files);
        },
      );
      return;
    }
    freeze(true);
    const errors = [];
    let count = photos().length,
      size = bytes(),
      added = 0;
    try {
      for (const [index, file] of files.entries()) {
        note("Reading " + (index + 1) + " / " + files.length + " · " + file.name);
        try {
          if (count >= 200 || file.size > 60000000 || size + file.size > 300000000)
            throw Error("Limit of 200 photos, 60 MB per photo or 300 MB total exceeded.");
          const info = E.inspect(new Uint8Array(await file.arrayBuffer()));
          const g = demo ? groups[index % 2] : active();
          g.items.push({ ...info, id: ++serial, file, name: file.name, url: URL.createObjectURL(file) });
          count++;
          size += file.size;
          added++;
        } catch (e) {
          errors.push(file.name + " · " + e.message);
        }
      }
      for (const g of groups) g.items.sort((a, b) => a.time - b.time || a.id - b.id);
      $("errors").hidden = !errors.length;
      $("skipped").textContent = errors.length + " skipped · Show details";
      $("reasons").textContent = errors.join("\n");
      if (demo) {
        groups[1].seconds = "-137";
        example = true;
      }
      select(demo ? 1 : current);
      note(
        demo
          ? "Example · Camera B was 2 min 17 s ahead. Switch between recorded and corrected order to see the difference."
          : added + " added · " + errors.length + " skipped. Choose New camera before adding a second clock.",
      );
    } finally {
      freeze(false);
    }
  }
  // Build six small, original example JPEGs locally so the full export path works offline.
  function sampleShots() {
    const files = [];
    for (let i = 0; i < 6; i++) {
      const c = document.createElement("canvas");
      c.width = 960;
      c.height = 600;
      const ctx = c.getContext("2d");
      const sky = ctx.createLinearGradient(0, 0, 0, 410);
      sky.addColorStop(0, ["#446281", "#5d7e98", "#40668e"][i % 3]);
      sky.addColorStop(1, "#ffcb99");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 960, 600);
      ctx.fillStyle = "#fff2cf";
      ctx.beginPath();
      ctx.arc(700 - 60 * i, 235 + i * 6, 70, 0, 2 * Math.PI);
      ctx.fill();
      for (let j = 0; j < 3; j++) {
        ctx.fillStyle = ["#77637b", "#374762", "#172e3d"][j];
        ctx.beginPath();
        ctx.moveTo(0, 480);
        for (let x = 0; x <= 980; x += 12) {
          const a = x + 100 * i + j * 263;
          ctx.lineTo(
            x,
            272 + j * 54 + Math.sin(a * 0.011) * 60 + Math.cos(a * 0.025) * 21 + Math.sin(a * 0.19) * 7,
          );
        }
        ctx.lineTo(960, 460);
        ctx.fill();
      }
      const sea = ctx.createLinearGradient(0, 417, 0, 600);
      sea.addColorStop(0, "#94a7b3");
      sea.addColorStop(1, "#264660");
      ctx.fillStyle = sea;
      ctx.fillRect(0, 417, 960, 190);
      for (let j = 0; j < 160; j++) {
        ctx.fillStyle = j % 4 ? "#f2e8d166" : "#15394b77";
        ctx.fillRect((j * 113 + i * 34) % 960, 419 + ((j * 41) % 180), 20 + (j % 51), 2);
      }
      const x = 140 + i * 110;
      ctx.fillStyle = "#14293c";
      ctx.beginPath();
      ctx.moveTo(x, 470);
      ctx.lineTo(x + 121, 470);
      ctx.lineTo(x + 96, 487);
      ctx.lineTo(x + 15, 487);
      ctx.fill();
      ctx.fillStyle = "#fff5d9";
      ctx.beginPath();
      ctx.moveTo(x + 61, 345);
      ctx.lineTo(x + 61, 464);
      ctx.lineTo(x, 464);
      ctx.fill();
      ctx.fillStyle = "#ed8b57";
      ctx.beginPath();
      ctx.moveTo(x + 67, 373);
      ctx.lineTo(x + 67, 464);
      ctx.lineTo(x + 112, 464);
      ctx.fill();
      const jpeg = Uint8Array.from(atob(c.toDataURL("image/jpeg", 0.9).split(",")[1]), (s) =>
        s.charCodeAt(0),
      );
      const seg = Uint8Array.from([
        255, 225, 0, 72, 69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 105, 135, 4, 0, 1, 0, 0, 0,
        26, 0, 0, 0, 0, 0, 0, 0, 1, 0, 3, 144, 2, 0, 20, 0, 0, 0, 44, 0, 0, 0, 0, 0, 0, 0,
      ]);
      const name = (i % 2 ? "B" : "A") + "_0" + (101 + i) + ".jpg";
      files.push(
        new File(
          [
            jpeg.slice(0, 2),
            seg,
            E.exif(E.parse("2026-05-20 17:42:00") + i * 9 + (i % 2 ? 137 : 0)) + "\0",
            jpeg.slice(2),
          ],
          name,
          { type: "image/jpeg" },
        ),
      );
    }
    return files;
  }
  $("demo").onclick = () => {
    function load() {
      clear();
      groups.push(makeGroup());
      ingest(sampleShots(), true);
    }
    if (photos().length)
      confirm(
        "Load the example?",
        "This replaces the current camera sets with six illustrated sample JPEGs.",
        "Try example",
        load,
      );
    else load();
  };
  $("open").onclick = $("choose").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    ingest(Array.from(e.target.files));
    e.target.value = "";
  };
  root.ondragover = (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      root.classList.add("lm-drop");
    }
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      root.classList.remove("lm-drop");
      if (!$("dialog").open) ingest(Array.from(e.dataTransfer.files));
    }
  };
  function save(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function patched(r) {
    const bytes = new Uint8Array(await r.file.arrayBuffer());
    if (E.inspect(bytes).time !== r.time) throw Error("File changed since import. Reopen your shoot.");
    const out = E.patch(bytes, r.corrected - r.time, $("linked").checked);
    return new Blob([out], { type: "image/jpeg" });
  }
  $("table").onclick = async (e) => {
    const id = e.target.dataset.one;
    if (!id) return;
    const row = rows.find((r) => r.id === +id);
    freeze(true);
    try {
      save(await patched(row), row.output);
      note("Saved " + row.output);
    } catch (e) {
      note("Could not export. " + e.message);
    } finally {
      freeze(false);
    }
  };
  $("csv").onclick = () => save(new Blob([E.csv(rows)], { type: "text/csv" }), "shoot-timeline.csv");
  $("download").onclick = async () => {
    freeze(true);
    try {
      if (typeof JSZip === "undefined")
        throw Error("ZIP library unavailable. Save individual photos instead.");
      const zip = new JSZip();
      for (const [i, r] of rows.entries()) {
        note("Verifying copy " + (i + 1) + " / " + rows.length);
        zip.file(r.output, await patched(r));
      }
      zip.file("shoot-timeline.csv", E.csv(rows));
      const blob = await zip.generateAsync(
        { type: "blob", compression: "STORE", streamFiles: true },
        (info) => note("Preparing ZIP · " + Math.floor(info.percent) + "%"),
      );
      save(blob, "camera-clock-sync.zip");
      note("ZIP prepared · " + rows.length + " photos and a CSV report. Your originals are unchanged.");
    } catch (e) {
      note("Export failed. " + e.message);
    } finally {
      freeze(false);
    }
  };
  clear();
  select(0);
})();
