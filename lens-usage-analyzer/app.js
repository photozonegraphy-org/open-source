"use strict";
(() => {
  const L = LensUsage,
    $ = (id) => document.getElementById("lu-" + id),
    root = document.getElementById("lm");
  const text = (id, v) => ($(id).textContent = v);
  const make = (tag, s) => {
    const el = document.createElement(tag);
    if (s != null) el.textContent = s;
    return el;
  };
  const fmt = L.format,
    pct = (n, total) => (total ? ((100 * n) / total).toFixed(1) + "%" : "—");
  const basis = () =>
    ({
      focal: "Recorded focal length",
      equiv: "35 mm equivalent · EXIF",
      custom: "Recorded × " + $("crop").value,
    })[$("basis").value];
  const names = { lens: "lenses", camera: "cameras" };
  let rows = [],
    visible = [],
    log = [],
    demo = false,
    busy = false,
    cancel = false,
    page = 0,
    metric = "mm",
    match = null,
    warning = "";
  const size = 20;
  function options(key) {
    const sel = $(key);
    sel.replaceChildren(new Option("All " + names[key], ""));
    for (const { value, n } of L.distribution(rows, key)) sel.add(new Option(value + " (" + n + ")", value));
  }
  function resetLog() {
    match = null;
    $("filter").value = $("search").value = "";
    $("sort").value = "original";
  }
  function reset() {
    for (const k of ["camera", "lens", "start", "end"]) $(k).value = "";
    $("basis").value = "focal";
    $("crop").value = "1.5";
    metric = "mm";
    resetLog();
    render();
  }
  function install(batch, example, note = "") {
    rows = batch;
    demo = example;
    warning = note;
    $("example").disabled = !!rows.length && !demo;
    $("clear").disabled = !rows.length;
    $("work").hidden = !rows.length;
    $("drop").hidden = !!rows.length;
    options("camera");
    options("lens");
    reset();
  }
  function message() {
    const read = rows.filter((r) => r.status === "Read").length;
    return demo
      ? "Example · 240 fictional photos. Add your own files to replace this data."
      : rows.length
        ? read +
          " of " +
          rows.length +
          " files have shooting tags. " +
          (rows.length - read) +
          " missing or unreadable. " +
          warning
        : "Add a folder or drop photos here.";
  }
  function render() {
    const f = {
      camera: $("camera").value,
      lens: $("lens").value,
      basis: $("basis").value,
      crop: $("crop").valueAsNumber,
      start: $("start").value,
      end: $("end").value,
    };
    $("factor").hidden = f.basis !== "custom";
    const error =
      f.start && f.end && f.start > f.end
        ? "Choose an end date on or after the start."
        : f.basis === "custom" && (!(f.crop >= 0.1 && f.crop <= 20) || !$("crop").validity.valid)
          ? "Enter a crop factor from 0.1 to 20."
          : "";
    visible = error ? [] : L.select(rows, f);
    text("status", error || message());
    $("report").disabled = !visible.length;
    const focal = L.summary(visible, "mm");
    const top = focal.groups[0],
      ties = top ? focal.groups.filter((r) => r.n === top.n).length : 0;
    const stats = [
      [visible.length, "of " + rows.length + " files"],
      [
        fmt(top?.value, "mm"),
        top
          ? top.n + " shots · " + pct(top.n, focal.total) + (ties > 1 ? " · " + ties + " tied" : "")
          : "No focal data",
      ],
    ];
    for (const key of ["aperture", "iso"]) {
      const data = visible.map((r) => r[key]).filter(Number.isFinite);
      stats.push([fmt(L.median(data), key), data.length + " readings"]);
    }
    stats.forEach(([a, b], i) => {
      text("stat" + i, a);
      text("sub" + i, b);
    });
    $("coverage").replaceChildren(
      ...Object.entries({
        mm: "Analysis focal length",
        equiv: "EXIF equivalent",
        lens: "Lens model",
        shutter: "Shutter speed",
        date: "Capture time",
      }).map(([k, s]) => {
        const line = make("div", s);
        line.append(
          make("b", visible.filter((r) => r[k] != null && r[k] !== "").length + " / " + visible.length),
        );
        return line;
      }),
    );
    plot();
    gear();
    compare();
    list();
  }
  function drill(label, test) {
    resetLog();
    match = { label, test };
    list();
    $("log").scrollIntoView({ block: "start" });
    $("show").focus({ preventScroll: true });
  }
  function plot() {
    const { total, groups, bars } = L.summary(visible, metric),
      key = metric;
    for (const b of $("tabs").children) b.setAttribute("aria-pressed", b.dataset.key === key);
    text("chart-count", total + " of " + visible.length + " files");
    $("bars").replaceChildren();
    if (!total)
      $("bars").append(make("p", "No " + L.fields[key].toLowerCase() + " readings in this selection."));
    for (const { value, n } of bars) {
      const b = make("button"),
        bar = make("i"),
        col = make("span", n),
        s = fmt(value, key);
      const title = s + " · " + n + " files · " + pct(n, total);
      b.title = title;
      b.setAttribute("aria-label", title);
      bar.style.height = Math.max(2, (180 * n) / groups[0].n) + "px";
      if (n === groups[0].n) b.className = "lu-high";
      bar.style.setProperty("--ratio", (100 * n) / groups[0].n + "%");
      col.append(bar);
      b.append(col, make("small", s));
      b.style.minWidth = Math.max(57, s.length * 7.6 + 8) + "px";
      b.onclick = () =>
        drill(
          L.fields[key] + " · " + s,
          (r) =>
            r[key] != null &&
            (["mm", "aperture"].includes(key) ? Number(r[key].toFixed(3)) : r[key]) === value,
        );
      $("bars").append(b);
    }
    text(
      "legend",
      (groups.length > 12 ? "12 most frequent of " + groups.length + " values. " : "") +
        (key === "mm" ? basis() + ". " : key === "hour" ? "Camera time, grouped by hour. " : "") +
        (total ? "Select a bar to see the matching files." : ""),
    );
  }
  function rank(label, n, total, action) {
    const b = make("button");
    b.className = "lu-rank";
    b.style.setProperty("--n", pct(n, total));
    b.append(make("span", label), make("b", n), make("small", pct(n, total)), make("i"));
    b.onclick = action;
    return b;
  }
  function gear() {
    const k = $("gear").value,
      stats = L.summary(visible, k);
    $("ranks").replaceChildren(
      ...stats.groups
        .slice(0, 50)
        .map(({ value, n }) => rank(value, n, stats.total, () => drill(value, (r) => r[k] === value))),
    );
    text(
      "gear-note",
      (stats.groups.length > 50 ? "Top 50 shown. " : "") +
        stats.total +
        " files with a known " +
        k +
        ". Select a row to inspect the files.",
    );
  }
  function compare() {
    const t = +$("tolerance").value,
      rows = visible.filter((r) => r.mm != null);
    text("distance", "±" + t + "%");
    text("compare", basis() + " · " + rows.length + " readings. Select a focal length to set your target.");
    const choices = L.primes(rows, t)
      .filter((d) => d.n)
      .slice(0, 5);
    $("primes").replaceChildren(
      ...choices.map(({ value, n }) =>
        rank(value + " mm", n, rows.length, () => {
          $("target").value = value;
          target();
        }),
      ),
    );
    if (!choices.length) text("primes", "No standard prime matches. Try your own target below.");
    target();
    kit();
  }
  function kit() {
    const t = +$("tolerance").value,
      k = L.kit(visible, $("kit").value, t);
    $("inside").disabled = !k?.n;
    $("outside").disabled = !k || k.total === k.n;
    if (!k) {
      text("kitnote", "Enter 1–10 focal lengths between 0.1 and 10,000 mm.");
      return;
    }
    const title = k.targets.join(" + ") + " mm · ±" + t + "%";
    text(
      "kitnote",
      k.total
        ? k.n + " of " + k.total + " frames · " + pct(k.n, k.total) + " within ±" + t + "%"
        : "No focal length readings.",
    );
    $("inside").onclick = () => drill("Within " + title, k.inside);
    $("outside").onclick = () => drill("Outside " + title, k.outside);
  }
  $("kit").oninput = () => {
    $("kits").value = "";
    kit();
  };
  $("kits").onchange = () => {
    if ($("kits").value) $("kit").value = $("kits").value;
    else $("kit").focus();
    kit();
  };
  function target() {
    const v = $("target").valueAsNumber,
      t = +$("tolerance").value,
      known = visible.filter((r) => r.mm != null);
    const n = known.filter((r) => L.near(r.mm, v, t)).length;
    const valid = $("target").validity.valid && v > 0;
    $("match").disabled = !valid || !n;
    const label =
      Number((v * (1 - t / 100)).toFixed(3)) + "–" + Number((v * (1 + t / 100)).toFixed(3)) + " mm";
    text(
      "range",
      valid
        ? label + " · " + n + " of " + known.length + " (" + pct(n, known.length) + ")"
        : "Enter a target from 0.1 to 10,000 mm.",
    );
    $("match").onclick = () => drill(label, (r) => L.near(r.mm, v, t));
  }
  function list() {
    const s = $("search").value.trim().toLowerCase(),
      f = $("filter").value,
      k = $("sort").value;
    log = visible.filter(
      (r) =>
        (!match || match.test(r)) &&
        r.name.toLowerCase().includes(s) &&
        (!f ||
          (f === "missing"
            ? r.mm == null
            : f === "error"
              ? r.status === "Unreadable"
              : r.status === "No shooting tags")),
    );
    if (k !== "original")
      log.sort((a, b) => {
        const x = a[k] || null,
          y = b[k] || null;
        return x === y
          ? 0
          : x === null
            ? 1
            : y === null
              ? -1
              : typeof x === "number"
                ? x - y
                : x.localeCompare(y, "en", { numeric: true });
      });
    text("tally", log.length + " files" + (match ? " · " + match.label : ""));
    $("csv").disabled = !log.length;
    page = 0;
    drawLog();
  }
  function drawLog() {
    const first = page * size;
    $("rows").replaceChildren(
      ...log.slice(first, first + size).map((r) => {
        const tr = make("tr"),
          file = make("td", r.name),
          gear = make("td", r.camera || "—");
        if (r.status !== "Read") file.append(make("small", r.status));
        gear.append(make("small", r.lens || "—"));
        tr.append(file, gear, make("td", r.date || "—"));
        for (const k of ["mm", "aperture", "shutter", "iso"]) tr.append(make("td", fmt(r[k], k)));
        return tr;
      }),
    );
    text(
      "page",
      log.length
        ? first + 1 + "–" + Math.min(first + size, log.length) + " of " + log.length
        : "No matching files",
    );
    $("prev").disabled = !first;
    $("next").disabled = first + size >= log.length;
  }
  for (const b of $("tabs").children)
    b.onclick = () => {
      metric = b.dataset.key;
      plot();
    };
  for (const k of ["camera", "lens", "basis", "crop", "start", "end"])
    $(k).oninput = () => {
      resetLog();
      render();
    };
  for (const k of ["search", "filter", "sort"]) $(k).oninput = list;
  $("gear").oninput = gear;
  $("tolerance").oninput = compare;
  $("target").oninput = target;
  $("next").onclick = () => {
    page++;
    drawLog();
  };
  $("prev").onclick = () => {
    page--;
    drawLog();
  };
  $("show").onclick = () => {
    resetLog();
    list();
  };
  $("reset").onclick = reset;
  $("example").onclick = () => install(L.demo(), true);
  $("clear").onclick = () => install([], false);
  async function scan(file) {
    const name = file.name;
    try {
      const cap = 4 * 1024 * 1024;
      // A typical JPEG stores its EXIF block near the start. Retry longer headers if needed.
      if (/\.jpe?g$/i.test(name) && file.size > 131072) {
        const r = L.parse(name, await file.slice(0, 131072).arrayBuffer(), window.ExifReader);
        if (r.status === "Read") return r;
      }
      return L.parse(name, await file.slice(0, cap).arrayBuffer(), window.ExifReader);
    } catch {
      return { name, status: "Unreadable" };
    }
  }
  async function add(files) {
    if (busy || !files.length) return;
    if (!window.ExifReader)
      return text("status", "EXIF reader could not load. Reload this page to try again.");
    const chosen = files.filter((f) => /\.(jpe?g|tiff?|webp|png|arw|nef|cr2|dng)$/i.test(f.name)),
      skipped = files.length - chosen.length;
    if (!chosen.length) return text("status", "No supported photos found. Try original JPEGs or TIFFs.");
    const previous = demo ? [] : rows;
    if (previous.length + chosen.length > 5000)
      return text("status", "Choose up to 5,000 photos in total. No new files added.");
    const lock = (on) => {
      busy = on;
      root.querySelector(".lm-bar").inert = on;
      $("work").inert = on;
      $("drop").disabled = on;
      $("progress").hidden = $("stop").hidden = !on;
    };
    lock(true);
    cancel = false;
    $("progress").max = chosen.length;
    $("progress").value = 0;
    const result = [];
    try {
      for (const file of chosen) {
        if (cancel) break;
        if (result.length % 10 === 0) {
          text("status", "Reading shooting data · " + result.length + " of " + chosen.length);
          $("progress").value = result.length;
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
        result.push(await scan(file));
      }
      if (cancel) text("status", "Canceled. No new files added.");
      else install(previous.concat(result), false, skipped ? skipped + " unsupported files skipped." : "");
    } catch {
      text("status", "Could not finish this import. Try a smaller folder.");
    } finally {
      lock(false);
    }
  }
  $("stop").onclick = () => {
    cancel = true;
  };
  $("open").onclick = $("drop").onclick = () => $("files").click();
  $("folder").hidden = !("webkitdirectory" in $("dir"));
  $("folder").onclick = () => $("dir").click();
  for (const k of ["files", "dir"])
    $(k).onchange = (e) => {
      const files = [...e.target.files];
      e.target.value = "";
      add(files);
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
    if ([...e.dataTransfer.items].some((i) => i.webkitGetAsEntry?.()?.isDirectory))
      return text("status", "Use Add folder to include all photos in a folder.");
    add([...e.dataTransfer.files]);
  };
  function download(blob, ext) {
    if (!blob) return text("status", "Export failed. Try a different browser.");
    const a = make("a"),
      url = URL.createObjectURL(blob);
    a.href = url;
    a.download = (demo ? "example-" : "") + "lens-usage." + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  $("csv").onclick = () =>
    download(new Blob([L.csv(log, basis())], { type: "text/csv;charset=utf-8" }), "csv");
  $("report").onclick = () => {
    const c = make("canvas");
    c.width = 1800;
    c.height = 1410;
    const g = c.getContext("2d");
    const rect = (x, y, w, h, color) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    };
    const ink = "#142f42",
      green = "#006c55",
      muted = "#516779";
    function write(s, x, y, px, color = ink, max = 1600, align = "left") {
      g.font = "600 " + px + "px ManropeLM, Arial";
      g.fillStyle = color;
      g.textAlign = align;
      g.fillText(String(s), x, y, max);
    }
    rect(0, 0, 1800, 1330, "white");
    rect(0, 0, 1800, 320, ink);
    write("Lens usage report", 70, 92, 54, "white");
    write(
      (demo ? "FICTIONAL SAMPLE   /   " : "") + "PhotoZone Graphy",
      1730,
      84,
      27,
      "#98f2dc",
      820,
      "right",
    );
    const date =
      !$("start").value && !$("end").value
        ? "All dates"
        : [$("start").value || "Start", $("end").value || "End"].join(" – ");
    write(
      [$("camera").value || "All cameras", $("lens").value || "All lenses", date, basis()].join("    /    "),
      70,
      155,
      27,
      "#daf3ff",
      1660,
    );
    root.querySelectorAll(".lu-stats>div").forEach((d, i) => {
      write(d.firstChild.textContent, 70 + 420 * i, 217, 24, "white", 400);
      write($("stat" + i).textContent, 70 + 420 * i, 278, 42, "#98f2dc", 400);
    });
    const { groups, total, bars } = L.summary(visible, metric);
    write(L.fields[metric] + " distribution", 70, 410, 38);
    write(
      total + " readings" + (groups.length > 12 ? " · 12 most frequent values" : ""),
      1730,
      405,
      26,
      muted,
      700,
      "right",
    );
    const step = 1660 / Math.max(1, bars.length);
    bars.forEach(({ value, n }, i) => {
      const x = 70 + (i + 0.5) * step,
        h = Math.max(2, (245 * n) / groups[0].n),
        w = Math.min(110, step * 0.64);
      rect(x - w / 2, 735 - h, w, h, n === groups[0].n ? green : "#246b86");
      write(n, x, 718 - h, 25, ink, step - 8, "center");
      write(fmt(value, metric), x, 780, 23, ink, step - 6, "center");
    });
    if (!bars.length) write("No readings in this selection", 70, 575, 28, muted);
    rect(70, 824, 1660, 2, "#d6e2ed");
    const gearKey = $("gear").value,
      gear = L.summary(visible, gearKey);
    const t = +$("tolerance").value,
      targets = L.primes(visible, t).filter((r) => r.n),
      known = L.summary(visible, "mm").total;
    for (const [x, heading, items, base] of [
      [70, "Most used " + names[gearKey], gear.groups, gear.total],
      [950, "Prime comparisons · ±" + t + "%", targets, known],
    ]) {
      write(heading, x, 900, 32);
      items.slice(0, 5).forEach(({ value, n }, i) => {
        write(typeof value === "number" ? value + " mm" : value, x, 970 + i * 56, 25, ink, 550);
        write(n + "   /   " + pct(n, base), x + 768, 970 + i * 56, 25, green, 210, "right");
      });
      if (!items.length) write("No matches", x, 970, 26, muted);
    }
    const k = L.kit(visible, $("kit").value, t);
    if (k && k.total)
      write(
        "Kit · " +
          k.targets.join(" + ") +
          " mm at ±" +
          t +
          "%     /     " +
          k.n +
          " of " +
          k.total +
          " frames (" +
          pct(k.n, k.total) +
          ")",
        70,
        1280,
        29,
        green,
      );
    write(
      "Percentages use available readings. Prime ranges can overlap. Each file counts once.",
      70,
      1360,
      24,
      muted,
    );
    c.toBlob((blob) => download(blob, "png"), "image/png");
  };
  install(L.demo(), true);
})();
