(() => {
  "use strict";
  const E = cullingEngine(),
    box = document.getElementById("qc"),
    root = new URL("../../", document.currentScript.src).href;
  const $ = (id) => box.querySelector("#qc-" + id),
    all = (q) => box.querySelectorAll(q);
  const put = (id, value) => ($(id).textContent = value);
  const make = (tag, text = "", style = "") => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = style;
    return el;
  };
  const ext = /\.(jpe?g|webp|png|cr2|cr3|arw|nef|raf|rw2|orf|dng|pef|srw)$/i;
  const pageSize = 48;
  let photos = [],
    groups = [],
    visible = [],
    order = [],
    current = null,
    pinned = null,
    only = null,
    plan = null,
    page = 0,
    demo = false;
  let busy = false,
    history = [],
    future = [],
    session = 0,
    failures = [],
    view = "compare",
    tab = "review",
    timer;
  let worker,
    ai,
    pending,
    pendingAI,
    loading = false,
    serial = 0,
    requested = false;
  let zoom = 1,
    px = 0.5,
    py = 0.5,
    drag = null,
    cache = new Map(),
    native = false;
  const other = () =>
    !current
      ? null
      : pinned && pinned !== current
        ? pinned
        : current.group.order.find((r) => r !== current) ||
          visible.find((r) => r !== current) ||
          photos.find((r) => r !== current);
  const fmt = (n) => (n / 1e6).toFixed(2) + " MB";
  const percent = (n) => (n * 100).toFixed(1) + "%";
  const run =
    (fn) =>
    async (...args) => {
      try {
        await fn(...args);
      } catch (e) {
        say(e.message, true);
      }
    };
  function say(s, error = false) {
    put("live", s);
    $("live").classList.toggle("error", error);
  }
  function meter(done, total, title) {
    $("progress").value = done;
    $("progress").max = total;
    say(title + " · " + done + " / " + total);
  }
  function createWorker(source) {
    const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    try {
      return new Worker(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function rpc(m) {
    worker ??= createWorker(
      cullingEngine.toString() + "\n(" + cullWorker.toString() + ")(" + JSON.stringify(root) + ")",
    );
    return new Promise((resolve, reject) => {
      pending = reject;
      worker.onmessage = ({ data }) => {
        pending = null;
        data.error ? reject(Error(data.error)) : resolve(data);
      };
      worker.onerror = () => {
        pending = null;
        worker.terminate();
        worker = null;
        reject(Error("Image processing stopped. Try a smaller image."));
      };
      worker.postMessage(m);
    });
  }
  function unload() {
    ai?.terminate();
    ai = null;
    pendingAI?.(Error("Canceled"));
    pendingAI = null;
  }
  function interrupt() {
    session++;
    serial++;
    loading = requested = false;
    drag = null;
    worker?.terminate();
    worker = null;
    pending?.(Error("Canceled"));
    pending = null;
    if (pendingAI) unload();
  }
  function free() {
    for (const bitmap of cache.values()) bitmap.close();
    cache.clear();
  }
  function lock(value) {
    busy = value;
    box.setAttribute("aria-busy", busy);
    $("stop").hidden = $("progress").hidden = !busy;
    for (const el of all("input,textarea,button,select")) el.disabled = value;
    $("stop").disabled = false;
    if (value) return;
    $("undo").disabled = !history.length;
    $("redo").disabled = !future.length;
    $("add").disabled = demo || photos.length >= 500;
    for (const id of [
      "fit",
      "plus",
      "minus",
      "native",
      "pin",
      "label",
      "note",
      "winner",
      "nextGroup",
      "only",
      "find",
      "swap",
      "overlay",
    ])
      $(id).disabled = !current;
    for (const b of all("[data-mark],#qc-stars button")) b.disabled = !current;
    if (view === "grid")
      for (const id of ["fit", "plus", "minus", "native", "overlay"]) $(id).disabled = true;
    $("pin").disabled = !current || !other();
    $("swap").disabled = !current || !other();
    $("prev").disabled = $("next").disabled = visible.length < 2;
    $("allFaces").disabled =
      $("restore").disabled =
      $("project").disabled =
      $("plan").disabled =
        !photos.length;
    $("backPage").disabled = page === 0;
    $("nextPage").disabled = pageSize * (page + 1) >= visible.length;
    $("accept").disabled = !plan?.length;
    $("openFolder").hidden = !("webkitdirectory" in $("folder"));
    updateScope();
  }
  function resetZoom() {
    zoom = 1;
    px = py = 0.5;
    native = false;
    drag = null;
  }
  function resetFilter() {
    $("filter").value = "all";
    $("search").value = "";
    $("min").value = "0";
    only = null;
    plan = null;
    page = 0;
  }
  function canReplace() {
    return (
      demo ||
      !photos.some((r) => r.flag !== "open" || r.label || r.rating || r.note) ||
      window.confirm(
        "Leave this review? Save a review file first to keep your decisions. Original photos will stay untouched.",
      )
    );
  }
  function clear() {
    if (!canReplace()) return;
    interrupt();
    unload();
    free();
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    photos = [];
    groups = [];
    current = pinned = null;
    history = [];
    future = [];
    failures = [];
    demo = false;
    resetFilter();
    resetZoom();
    lock(false);
    refresh();
    say("Open photos or try the sample shoot.");
  }
  function groupLocal() {
    const counts = new Map();
    for (const r of photos) {
      counts.set(r.hash, (counts.get(r.hash) || 0) + 1);
      r.faceDetail = r.faceValue ?? 0;
      r.useFaces = $("weight").checked;
    }
    for (const r of photos) r.copies = counts.get(r.hash);
    groups = E.group(photos, +$("threshold").value, +$("gap").value);
    for (const g of groups) for (const r of g.items) r.group = g;
  }
  async function examples() {
    const files = [];
    for (const [folder, name] of [
      ["focus-stacking", "butterfly"],
      ["saliency-map-generator", "lake"],
      ["saliency-map-generator", "earthrise"],
    ]) {
      const res = await fetch(root + folder + "/assets/" + name + ".jpg", { credentials: "omit" });
      if (!res.ok) throw Error("Could not load the example. Choose your own photos.");
      const bitmap = await createImageBitmap(await res.blob());
      try {
        const z = Math.min(1, 1350 / Math.max(bitmap.width, bitmap.height));
        const c = document.createElement("canvas");
        c.width = Math.round(bitmap.width * z);
        c.height = Math.round(bitmap.height * z);
        const a = c.getContext("2d");
        for (let i = 0; i < 3; i++) {
          a.filter = i === 1 ? "blur(3px)" : i === 2 ? "brightness(83%) blur(1.2px)" : "none";
          const extra = i ? 9 : 0;
          a.drawImage(bitmap, -extra, -extra, c.width + 2 * extra, c.height + 2 * extra);
          const blob = await new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.93));
          files.push(new File([blob], name + "-0" + (i + 1) + ".jpg", { type: "image/jpeg" }));
        }
        if (name === "earthrise")
          files.push(new File([files[files.length - 3]], "earthrise-copy.jpg", { type: "image/jpeg" }));
      } finally {
        bitmap.close();
      }
    }
    return files;
  }
  async function ingest(files, append = false) {
    if (busy) return;
    if (files && (!files.length || files.length + (append ? photos.length : 0) > 500)) {
      say("Select 1–500 images in total. No files were opened.", true);
      return;
    }
    if (!append && !canReplace()) return;
    interrupt();
    const stamp = session,
      added = [],
      skipped = [];
    lock(true);
    meter(0, files?.length || 10, "Preparing photos");
    try {
      const list = files || (await examples());
      for (let i = 0; i < list.length; i++) {
        if (stamp !== session) return;
        const file = list[i];
        meter(i, list.length, "Checking " + file.name);
        try {
          const { row } = await rpc({ file, action: "scan" });
          const { thumb, ...stats } = row;
          added.push({
            ...stats,
            thumb,
            file,
            name: file.name,
            size: file.size,
            flag: "open",
            rating: 0,
            label: "",
            note: "",
          });
        } catch (e) {
          skipped.push(file.name + " · " + e.message);
        }
      }
      if (stamp !== session) return;
      failures = skipped;
      if (!added.length) throw Error(skipped[0] || "No usable photos in this selection.");
      if (!append) {
        $("scope").value = "pick";
        $("overlay").value = "normal";
        $("sheetTitle").value = "";
        $("sheetRatings").checked = false;
        free();
        photos.forEach((p) => URL.revokeObjectURL(p.url));
        photos = [];
        demo = !files;
        $("threshold").value = ".875";
        $("gap").value = "0";
        $("sort").value = "groups";
      }
      for (const r of added) {
        r.id = photos.length;
        r.url = URL.createObjectURL(r.thumb);
        photos.push(r);
      }
      history = [];
      future = [];
      pinned = null;
      resetFilter();
      resetZoom();
      groupLocal();
      current = append ? added[0] : photos[0];
      $("target").value = groups.length;
      view = "compare";
      tab = "review";
      const warnings = added.filter((r) => r.warning).length;
      say(
        added.length +
          " loaded" +
          (warnings ? " · " + warnings + (warnings === 1 ? " RAW warning" : " RAW warnings") : "") +
          (skipped.length
            ? " · " + skipped.length + " skipped. See Export."
            : " · Compare details before marking."),
        !!skipped.length || !!warnings,
      );
    } catch (e) {
      if (stamp === session) say(e.message, true);
    } finally {
      if (stamp === session) {
        lock(false);
        refresh();
      }
    }
  }
  function passes(r) {
    if (plan) return plan.includes(r);
    if (only && r.group !== only) return false;
    const q = $("search").value.trim().toLowerCase();
    if (q && ![r.name, r.note, r.camera, r.label, r.lens].some((v) => v?.toLowerCase().includes(q)))
      return false;
    if (r.rating < +$("min").value) return false;
    switch ($("filter").value) {
      case "all":
        return true;
      case "suggest":
        return r === r.group.best && r.group.items.length > 1;
      case "exact":
        return r.copies > 1;
      case "similar":
        return r.group.items.length > 1;
      case "soft":
        return r.detail < 30 || r.detail < (r.group.best?.detail || 0) * 0.65;
      case "clip":
        return r.bright > 0.05 || r.dark > 0.2;
      case "faces":
        return r.faces?.length > 0;
      case "raw":
        return r.raw;
      default:
        return r.flag === $("filter").value;
    }
  }
  function sortRows() {
    const sorted = photos.filter(passes);
    const cmp = {
      groups: (a, b) => a.group.id - b.group.id,
      name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
      time: (a, b) => (a.time || Infinity) - (b.time || Infinity),
      detail: (a, b) => b.detail - a.detail,
      rating: (a, b) => b.rating - a.rating,
      order: (a, b) => a.id - b.id,
    };
    sorted.sort(cmp[$("sort").value]);
    return sorted;
  }
  function card(r) {
    const b = make("button"),
      img = make("img"),
      line = make("small");
    img.alt = "";
    img.src = r.url;
    img.loading = "lazy";
    img.draggable = false;
    b.title = r.name + " · " + r.flag + " · " + r.rating + " stars";
    b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-pressed", r === current);
    line.textContent =
      (r.warning ? "RAW warning · " : "") +
      "G" +
      r.group.id +
      "  " +
      (r === pinned ? "Pin · " : "") +
      (r.flag === "pick"
        ? "Pick"
        : r.flag === "reject"
          ? "Reject"
          : r.copies > 1
            ? "Copy"
            : r.group.best === r && r.group.items.length > 1
              ? "Top"
              : "") +
      (r.rating ? "  " + r.rating + "★" : "");
    b.className = "qc-card " + r.flag;
    b.append(img, make("span", r.name), line);
    if (r.label) b.dataset.color = r.label;
    b.onclick = (e) => {
      if (e.shiftKey) {
        pinned = r === pinned ? null : r;
        if (pinned === current) current = other() || r;
        view = "compare";
      } else {
        current = r;
        if (view === "grid") view = "single";
      }
      refresh();
    };
    return b;
  }
  function select(r) {
    current = r;
    refresh();
  }
  function step(n) {
    if (!visible.length) return;
    select(visible[(visible.indexOf(current) + n + visible.length) % visible.length]);
  }
  function change(changes, message, advance = false) {
    if (!changes.length) return;
    const prev = visible.indexOf(current),
      next = visible[prev + 1] || visible[0];
    const saved = changes.map(([r, info]) => {
      const before = {};
      for (const key of Object.keys(info)) before[key] = r[key];
      Object.assign(r, info);
      return { r, before, after: info };
    });
    history.push({ saved, current });
    if (history.length > 100) history.shift();
    future = [];
    plan = null;
    if (next && (advance || (current && !passes(current)))) current = next;
    refresh();
    say(message);
  }
  function undo(source, target, direction) {
    if (!source.length) return;
    const item = source.pop();
    target.push(item);
    for (const v of item.saved) Object.assign(v.r, v[direction]);
    resetFilter();
    current = item.current;
    refresh();
    say(direction === "before" ? "Undone." : "Restored.");
  }
  function mark(flag) {
    if (current)
      change(
        [[current, { flag }]],
        current.name + " · " + (flag === "open" ? "Unmarked" : flag === "pick" ? "Picked" : "Rejected"),
        $("auto").checked,
      );
  }
  function rate(rating) {
    if (current) change([[current, { rating }]], current.name + " · " + rating + " stars");
  }
  function scope() {
    return $("scope").value === "pick"
      ? photos.filter((r) => r.flag === "pick")
      : $("scope").value === "visible"
        ? visible
        : photos;
  }
  function updateScope() {
    const list = scope();
    put(
      "selected",
      list.length +
        (list.length === 1 ? " photo · " : " photos · ") +
        fmt(list.reduce((a, r) => a + r.size, 0)) +
        " of originals",
    );
    for (const id of ["csv", "list", "download", "proofs", "cloud", "xmp", "sheet"])
      if ($(id)) $(id).disabled = busy || !list.length;
  }
  function facePanel() {
    const r = current;
    $("faceList").replaceChildren();
    if (!r || !r.faces) {
      put("faceInfo", "Check faces to inspect small details. The model runs locally.");
      return;
    }
    put(
      "faceInfo",
      r.faces.length ? r.faces.length + " found · Click a face to zoom." : "No faces detected in this frame.",
    );
    r.faces.forEach((f, i) => {
      const b = make("button", "Face " + (i + 1));
      b.onclick = () => {
        if (view === "grid") view = "single";
        native = false;
        zoom = E.clamp(0.54 / Math.max(f.w, f.h), 1, 18);
        px = f.x;
        py = f.y;
        refresh();
      };
      $("faceList").append(b);
    });
  }
  function review() {
    const r = current;
    $("values").replaceChildren();
    $("suggestion").replaceChildren();
    $("groupList").replaceChildren();
    const canvas = $("hist"),
      ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    put("current", r ? r.name : "Select a photo");
    put(
      "info",
      r
        ? [
            r.w + " × " + r.h + (r.raw ? " RAW preview" : " px"),
            fmt(r.size),
            r.flag === "open" ? "Undecided" : r.flag === "pick" ? "Picked" : "Rejected",
          ].join(" · ")
        : "",
    );
    put(
      "meta",
      r
        ? [
            r.camera,
            r.lens,
            r.focal,
            r.shutter ? r.shutter + " s" : "",
            r.f,
            r.iso ? "ISO " + r.iso : "",
            r.taken,
          ]
            .filter(Boolean)
            .join(" · ")
        : "",
    );
    $("label").value = r?.label || "";
    $("note").value = r?.note || "";
    for (const b of all("[data-star]"))
      b.setAttribute("aria-pressed", +b.dataset.star <= r?.rating && b.dataset.star !== "0");
    for (const b of all("[data-mark]")) b.setAttribute("aria-pressed", b.dataset.mark === r?.flag);
    put("pin", pinned ? "Unpin" : "Pin for comparison");
    put("only", only ? "Show all groups" : "Show this group");
    put(
      "groupTitle",
      r
        ? "Group " +
            r.group.id +
            " · " +
            r.group.items.length +
            (r.group.items.length === 1 ? " frame" : " frames")
        : "Current group",
    );
    facePanel();
    if (!r) return;
    const group = r.group;
    if (r.warning)
      $("suggestion").append(
        make(
          "strong",
          "RAW decoder reported damaged data. Check the original before using this preview. Excluded from suggestions.",
          "error",
        ),
      );
    if (group.items.length > 1 && group.best)
      $("suggestion").append(
        make("span", group.best === r ? "Top ranked in group" : "Group " + group.id, "qc-pill"),
      );
    if (r.copies > 1) $("suggestion").append(make("span", r.copies + " identical files", "qc-pill"));
    const items = [
      ["Detail", r.detail.toFixed(1) + " / 100"],
      ["Mean brightness", Math.round(r.light) + " / 255"],
      ["Dark pixels", percent(r.dark)],
      ["Bright pixels", percent(r.bright)],
    ];
    if (r.faces?.length) items.push(["Face detail", r.faceValue.toFixed(1) + " / 100"]);
    for (const [k, v] of items) $("values").append(make("dt", k), make("dd", v));
    const peak = Math.max(...r.hist, 1);
    ctx.beginPath();
    ctx.moveTo(0, 105);
    r.hist.forEach((v, k) => ctx.lineTo((k * 520) / 255, 104 - 100 * Math.sqrt(v / peak)));
    ctx.lineTo(520, 105);
    ctx.closePath();
    ctx.fillStyle = "#53788a";
    ctx.fill();
    if (tab === "groups")
      for (const item of group.order) {
        const b = make("button");
        b.setAttribute("aria-pressed", item === r);
        b.append(make("span", item.name), make("strong", item.detail.toFixed(1)));
        b.onclick = () => {
          if (!visible.includes(item)) resetFilter();
          select(item);
        };
        $("groupList").append(b);
      }
  }
  function refresh() {
    visible = sortRows();
    if (!visible.includes(current)) current = visible[0] || null;
    page = current ? Math.floor(visible.indexOf(current) / pageSize) : 0;
    const compare = view === "compare" && !!other();
    $("stage").hidden = view === "grid";
    $("grid").hidden = view !== "grid";
    $("strip").hidden = view === "grid";
    $("paneB").hidden = !compare;
    $("stage").classList.toggle("single", !compare);
    $("strip").replaceChildren();
    $("grid").replaceChildren();
    const dest = view === "grid" ? $("grid") : $("strip");
    for (const r of visible.slice(page * pageSize, (page + 1) * pageSize)) dest.append(card(r));
    if (!visible.length)
      dest.append(make("p", photos.length ? "Nothing matches these filters." : "No photos loaded."));
    const selected = dest.querySelector('[aria-pressed="true"]');
    if (selected && dest === $("strip"))
      dest.scrollLeft = selected.offsetLeft - dest.clientWidth / 2 + selected.offsetWidth / 2;
    put(
      "position",
      visible.length
        ? visible.indexOf(current) +
            1 +
            " / " +
            visible.length +
            " · Page " +
            (page + 1) +
            " of " +
            Math.ceil(visible.length / pageSize)
        : "0 photos",
    );
    put(
      "origin",
      photos.length
        ? (demo ? "Example · " : "") +
            photos.length +
            (photos.length === 1 ? " photo · " : " photos · ") +
            groups.length +
            (groups.length === 1 ? " group" : " groups")
        : "No photos",
    );
    const picks = photos.filter((r) => r.flag === "pick").length,
      rejected = photos.filter((r) => r.flag === "reject").length;
    $("metrics").replaceChildren(
      ...[picks + " picked", rejected + " rejected", photos.length - picks - rejected + " undecided"].map(
        (t) => make("b", t),
      ),
    );
    for (const b of all("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === view);
    for (const b of all("[data-tab]")) b.setAttribute("aria-pressed", b.dataset.tab === tab);
    for (const panel of all("[data-panel]")) panel.hidden = panel.dataset.panel !== tab;
    $("errors").hidden = !failures.length;
    if (tab === "save") $("failed").replaceChildren(...failures.map((s) => make("li", s)));
    $("cancelPlan").hidden = !plan;
    $("accept").hidden = !plan?.length;
    put(
      "planInfo",
      plan
        ? plan.length +
            " suggested additions · " +
            (picks + plan.length) +
            " total. Repeats and rejections are skipped."
        : "",
    );
    review();
    lock(busy);
    if (!busy) show();
  }
  function show() {
    box.dataset.ready = "false";
    serial++;
    requested = true;
    const selected = [current, view === "compare" ? other() : null];
    for (const [i, r] of selected.entries()) {
      const suffix = i ? "B" : "A";
      put(
        "title" + suffix,
        r ? (i ? (r === pinned ? "Pinned" : "Compare") : "Selected") + " · " + r.name : "",
      );
      put("caption" + suffix, r ? "Opening…" : "");
    }
    draw();
    pump();
  }
  async function pump() {
    if (loading || busy || !requested) return;
    const ticket = serial,
      stamp = session;
    requested = false;
    const set =
      view === "grid" || !current ? [] : [current, view === "compare" ? other() : null].filter(Boolean);
    for (const [r, b] of cache)
      if (!set.includes(r)) {
        b.close();
        cache.delete(r);
      }
    loading = true;
    try {
      for (const r of set) {
        if (!cache.has(r)) {
          const { bitmap } = await rpc({ action: "view", file: r.file });
          if (stamp !== session) {
            bitmap.close();
            return;
          }
          cache.set(r, bitmap);
        }
        if (ticket !== serial) return;
        draw();
      }
    } catch (e) {
      if (stamp === session) say(e.message, true);
    } finally {
      if (stamp === session) {
        loading = false;
        box.dataset.ready = String(!requested);
        if (requested) pump();
      }
    }
  }
  const ctxFor = (c) => c.getContext("2d", { willReadFrequently: true });
  function overlay(ctx, w, h, mode) {
    const image = ctx.getImageData(0, 0, w, h),
      d = image.data;
    const light = new Uint8Array(w * h);
    for (let i = 0; i < light.length; i++)
      light[i] = Math.round(0.2126 * d[4 * i] + 0.7152 * d[4 * i + 1] + 0.0722 * d[4 * i + 2]);
    for (let j = 1; j < h - 1; j++)
      for (let x = 1; x < w - 1; x++) {
        const i = j * w + x,
          p = i * 4;
        if (!d[p + 3]) continue;
        if (mode === "clip") {
          if (light[i] <= 4) {
            d[p] = 28;
            d[p + 1] = 114;
            d[p + 2] = 255;
          }
          if (light[i] >= 251) {
            d[p] = 255;
            d[p + 1] = 48;
            d[p + 2] = 70;
          }
        } else {
          const v = Math.abs(light[i - 1] - light[i + 1]) + Math.abs(light[i - w] - light[i + w]);
          if (v > 77 && d[p - 4 + 3] && d[p + 7] && d[p - w * 4 + 3] && d[p + w * 4 + 3]) {
            d[p] = 0;
            d[p + 1] = 255;
            d[p + 2] = 150;
          }
        }
      }
    ctx.putImageData(image, 0, 0);
  }
  function frame(c, r) {
    const b = cache.get(r);
    if (!b) return null;
    const w = c.clientWidth,
      h = c.clientHeight;
    const ratio = native ? 1 : Math.min(w / b.width, h / b.height) * zoom;
    const a = b.width * ratio,
      d = b.height * ratio;
    return {
      b,
      w,
      h,
      a,
      d,
      ratio,
      l: a <= w ? (w - a) / 2 : E.clamp(w / 2 - px * a, w - a, 0),
      t: d <= h ? (h - d) / 2 : E.clamp(h / 2 - py * d, h - d, 0),
    };
  }
  function paint(c, r, side) {
    if (!c.clientWidth || !c.clientHeight) return;
    const factor = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(c.clientWidth * factor),
      height = Math.round(c.clientHeight * factor);
    if (c.width !== width || c.height !== height) {
      c.width = width;
      c.height = height;
    }
    const ctx = ctxFor(c);
    ctx.setTransform(factor, 0, 0, factor, 0, 0);
    ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
    const f = frame(c, r);
    if (!f) {
      ctx.fillStyle = "#c2cfdd";
      ctx.font = "600 14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        r ? "Opening photo…" : photos.length ? "No photos match" : "Choose a photo or folder",
        c.clientWidth / 2,
        c.clientHeight / 2,
      );
      return;
    }
    const { l, t, a, d, b, ratio } = f;
    ctx.imageSmoothingEnabled = ratio < 2;
    ctx.drawImage(b, l, t, a, d);
    if ($("overlay").value !== "normal") overlay(ctx, width, height, $("overlay").value);
    if (r.faces && $("boxes").checked) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#76f8ce";
      for (const face of r.faces)
        ctx.strokeRect(l + a * (face.x - face.w / 2), t + d * (face.y - face.h / 2), a * face.w, d * face.h);
    }
    put(
      "caption" + side,
      (r.warning ? "RAW warning · " : "") +
        "Detail " +
        r.detail.toFixed(1) +
        "  ·  " +
        Math.round(100 * ratio) +
        "%" +
        (r.raw || r.w !== b.width ? " preview" : "") +
        (r.flag === "pick" ? "  ·  Pick" : ""),
    );
  }
  function draw() {
    if (view === "grid") return;
    paint($("a"), current, "A");
    if (view === "compare" && !$("paneB").hidden) paint($("b"), other(), "B");
  }
  function scheduleDraw() {
    if (timer) return;
    timer = requestAnimationFrame(() => {
      timer = null;
      draw();
    });
  }
  function zoomBy(factor, c = $("a"), e = null) {
    const f = frame(c, c === $("a") ? current : other());
    if (!f || !f.w || !f.h) return;
    const fit = Math.min(f.w / f.b.width, f.h / f.b.height);
    zoom = E.clamp((native ? 1 / fit : zoom) * factor, 1, 32);
    native = false;
    if (zoom === 1) px = py = 0.5;
    else if (e) {
      const r = c.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top;
      px = E.clamp((x - f.l) / f.a + (f.w / 2 - x) / (fit * zoom * f.b.width));
      py = E.clamp((y - f.t) / f.d + (f.h / 2 - y) / (fit * zoom * f.b.height));
    }
    scheduleDraw();
  }
  for (const c of [$("a"), $("b")]) {
    c.onwheel = (e) => {
      if (!current || busy || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      zoomBy(Math.exp(-E.clamp(e.deltaY, -150, 150) * 0.003), c, e);
    };
    c.onpointerdown = (e) => {
      if (busy || e.button !== 0) return;
      const f = frame(c, c === $("a") ? current : other());
      if (!f) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, f };
      c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const { x, y, f } = drag;
      px = E.clamp((f.w / 2 - f.l - e.clientX + x) / f.a);
      py = E.clamp((f.h / 2 - f.t - e.clientY + y) / f.d);
      scheduleDraw();
    };
    c.onpointercancel = c.onpointerup = () => (drag = null);
    c.ondblclick = (e) => {
      if (native || zoom > 1) {
        resetZoom();
        draw();
      } else zoomBy(3, c, e);
    };
  }
  function faceTask(pixels) {
    if (!window.photoFaceWorker) throw Error("Face detection is unavailable. Check the shared photo tools.");
    ai ??= createWorker("(" + window.photoFaceWorker.toString() + ")()");
    const w = ai;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        unload();
      }, 90000);
      const cancel = (error) => {
        clearTimeout(timeout);
        pendingAI = null;
        reject(error);
      };
      pendingAI = cancel;
      w.onmessage = ({ data }) => {
        clearTimeout(timeout);
        pendingAI = null;
        data.error ? reject(Error(data.error)) : resolve(data.faces);
      };
      w.onerror = () => {
        cancel(Error("Face model unavailable."));
        unload();
      };
      w.postMessage(
        { runtime: root + "bg-remover/vendor/", url: root + "passport-photo/vendor/face.onnx", pixels },
        [pixels.buffer],
      );
    });
  }
  async function detect(list) {
    interrupt();
    const stamp = session;
    lock(true);
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 240;
    const a = ctxFor(c);
    let count = 0;
    try {
      for (const [index, r] of list.entries()) {
        if (stamp !== session) return;
        meter(index, list.length, "Checking faces");
        const b = await createImageBitmap(r.thumb);
        const scale = Math.min(320 / b.width, 240 / b.height),
          w = b.width * scale,
          h = b.height * scale,
          l = (320 - w) / 2,
          t = (240 - h) / 2;
        a.fillStyle = "#808080";
        a.fillRect(0, 0, 320, 240);
        a.drawImage(b, l, t, w, h);
        b.close();
        if (stamp !== session) return;
        const found = await faceTask(a.getImageData(0, 0, 320, 240).data);
        if (stamp !== session) return;
        const faces = [];
        for (const f of found) {
          const x = Math.max(l, f.x - f.w / 2),
            y = Math.max(t, f.y - f.h / 2);
          const rw = Math.min(l + w, f.x + f.w / 2) - x,
            rh = Math.min(t + h, f.y + f.h / 2) - y;
          if (rw < 8 || rh < 8) continue;
          const detail = E.analyze(
            a.getImageData(Math.floor(x), Math.floor(y), Math.floor(rw), Math.floor(rh)),
          ).detail;
          faces.push({ x: (x + rw / 2 - l) / w, y: (y + rh / 2 - t) / h, w: rw / w, h: rh / h, detail });
        }
        r.faces = faces;
        r.faceValue = faces.reduce((s, v) => s + v.detail, 0) / Math.max(1, faces.length);
        count += faces.length;
      }
      say(
        count +
          (count === 1 ? " face region" : " face regions") +
          " detected in " +
          list.length +
          (list.length === 1 ? " photo." : " photos."),
      );
    } catch (e) {
      if (stamp === session) {
        say(e.message, true);
        unload();
      }
    } finally {
      if (stamp === session) {
        only = plan = null;
        groupLocal();
        lock(false);
        refresh();
      }
    }
  }

  async function pdfLibrary() {
    if (window.PDFLib) return window.PDFLib;
    const script = make("script");
    script.src = root + "passport-photo/vendor/pdf-lib.min.js";
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = () => reject(Error("PDF library unavailable. Download JPEG proofs instead."));
      document.head.append(script);
    });
    return window.PDFLib;
  }
  async function sheet() {
    const rows = scope();
    if (!rows.length) return;
    const cols = +$("columns").value,
      perPage = cols * (cols + 1),
      total = Math.ceil(rows.length / perPage);
    const title = $("sheetTitle").value.trim() || "Photo selection";
    const include = $("sheetRatings").checked;
    interrupt();
    const stamp = session;
    lock(true);
    meter(0, total, "Preparing contact sheet");
    try {
      const { PDFDocument } = await pdfLibrary();
      const pdf = await PDFDocument.create();
      pdf.setTitle(title);
      pdf.setCreator("PhotoZone Culling Studio");
      const c = make("canvas");
      c.width = 1590;
      c.height = 2249;
      const ctx = c.getContext("2d"),
        margin = 76,
        gap = 20;
      const width = Math.floor((c.width - 2 * margin + gap) / cols) - gap;
      const height = Math.floor((c.height - 285) / (cols + 1));
      const th = height - (include ? 113 : 80);
      function label(str, x, y, size, color, weight = 650, limit = width) {
        ctx.fillStyle = color;
        ctx.font = weight + " " + size + "px CullManrope, sans-serif";
        if (ctx.measureText(str).width > limit) {
          let start = Math.max(1, str.length - 7);
          const end = str.slice(-Math.min(7, start));
          while (start && ctx.measureText(str.slice(0, start) + "…" + end).width > limit) start--;
          str = str.slice(0, start) + "…" + end;
        }
        ctx.fillText(str, x, y, limit);
      }
      for (let page = 0; page < total; page++) {
        if (stamp !== session) return;
        meter(page, total, "Building contact sheet");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, c.width, c.height);
        label(title, margin, 111, 52, "#122836", 800, 1130);
        label("Page " + (page + 1) + " / " + total, 1300, 111, 30, "#456175");
        ctx.fillStyle = "#1c3e54";
        ctx.fillRect(margin, 155, c.width - 2 * margin, 4);
        const part = rows.slice(page * perPage, (page + 1) * perPage);
        for (const [i, r] of part.entries()) {
          if (stamp !== session) return;
          const x = margin + (i % cols) * (width + gap),
            y = 195 + Math.floor(i / cols) * height;
          const bitmap = await createImageBitmap(r.thumb);
          const z = Math.min(width / bitmap.width, th / bitmap.height);
          const w = bitmap.width * z,
            h = bitmap.height * z;
          ctx.fillStyle = "#eef1f4";
          ctx.fillRect(x, y, width, th);
          ctx.drawImage(bitmap, x + (width - w) / 2, y + (th - h) / 2, w, h);
          bitmap.close();
          label(r.name, x, y + th + 33, 24, "#152b3e");
          if (include)
            label(
              { pick: "Pick", open: "Undecided", reject: "Reject" }[r.flag] +
                "   /   " +
                r.rating +
                " of 5" +
                (r.label ? "   /   " + r.label : ""),
              x,
              y + th + 66,
              21,
              "#52677b",
            );
        }
        label(
          rows.length + (rows.length === 1 ? " photograph" : " photographs"),
          margin,
          c.height - 50,
          23,
          "#52677b",
        );
        const jpeg = await new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.94));
        const img = await pdf.embedJpg(await jpeg.arrayBuffer());
        const pageOut = pdf.addPage([595.28, 841.89]);
        pageOut.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
      }
      const output = await pdf.save();
      if (stamp !== session) return;
      save(new Blob([output], { type: "application/pdf" }), "photozone-contact-sheet.pdf");
      say("PDF ready · " + total + (total === 1 ? " page" : " pages"));
    } catch (e) {
      if (stamp === session) say(e.message, true);
    } finally {
      if (stamp === session) {
        lock(false);
        refresh();
      }
    }
  }
  $("sheet").onclick = run(sheet);

  function save(blob, name) {
    const url = URL.createObjectURL(blob),
      a = make("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function saveText(text, name, type) {
    save(new Blob([text], { type: type + ";charset=utf-8" }), name);
  }
  async function archive(mode) {
    const xmp = mode === "xmp",
      proof = mode === "proofs" || mode === "cloud";
    if (!window.JSZip) throw Error("ZIP library unavailable. Try a CSV report.");
    const rows = scope(),
      files = xmp ? rows.filter((r) => r.raw && !/\.dng$/i.test(r.name)) : rows;
    if (!files.length)
      throw Error("Include a supported proprietary RAW file for XMP export. DNG is excluded.");
    const max = 256e6;
    if (!proof && !xmp && files.reduce((n, r) => n + r.size, 0) > max)
      throw Error("Over 256 MB. Filter the selection or export proofs.");
    const zip = new window.JSZip(),
      name = "photozone-" + (xmp ? "ratings" : proof ? "proofs" : "originals") + ".zip";
    let total = 0;
    interrupt();
    const stamp = session;
    lock(true);
    try {
      const used = new Set();
      for (const [i, r] of files.entries()) {
        if (stamp !== session) return;
        meter(i, files.length, "Preparing " + r.name);
        const base = r.name
          .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
          .replace(/^\.+/, "_")
          .replace(/[ .]+$/, "_");
        const stem = base.replace(/\.[^.]+$/, "");
        const out = xmp ? stem + ".xmp" : proof ? stem + ".jpg" : base;
        const key = out.toLowerCase();
        const path = used.has(key) ? "repeated-" + (i + 1) + "/" + out : out;
        used.add(key);
        const file = xmp
          ? new Blob([E.xmp(r)])
          : proof
            ? (await rpc({ action: "proof", file: r.file })).blob
            : r.file;
        if (stamp !== session) return;
        total += file.size;
        if (total > max) throw Error("Over 256 MB. Export fewer photos at a time.");
        zip.file(path, file);
      }
      const blob = await zip.generateAsync(
        { type: "blob", compression: "STORE", streamFiles: true },
        (info) => {
          if (stamp === session) meter(Math.floor(info.percent), 100, "Packing ZIP");
        },
      );
      if (stamp !== session) return;
      if (mode === "cloud") {
        if (!window.PZCCloudSave) throw Error("Cloud unavailable. Download JPEG proofs instead.");
        $("stop").hidden = true;
        await window.PZCCloudSave.save([{ name, blob }], { folder: "Tools/Photo Culling" });
      } else save(blob, name);
      say(
        files.length +
          " files prepared" +
          (files.length !== rows.length
            ? " · " + (rows.length - files.length) + " excluded from RAW ratings"
            : "") +
          (used.size < files.length ? " · Repeated names in separate folders." : ""),
      );
    } catch (e) {
      if (stamp === session) say(e.message, true);
    } finally {
      if (stamp === session) {
        lock(false);
        refresh();
      }
    }
  }
  let append = false;
  function choose(add) {
    append = add;
    $("files").click();
  }
  function receive(input, add) {
    const files = Array.from(input.files);
    input.value = "";
    if (files.length) ingest(input === $("folder") ? files.filter((f) => ext.test(f.name)) : files, add);
  }
  $("open").onclick = () => choose(false);
  $("add").onclick = () => choose(true);
  $("openFolder").onclick = () => $("folder").click();
  $("files").onchange = () => receive($("files"), append);
  $("folder").onchange = () => receive($("folder"), false);
  $("demo").onclick = () => ingest(null);
  $("clear").onclick = clear;
  $("stop").onclick = () => {
    interrupt();
    only = plan = null;
    groupLocal();
    lock(false);
    refresh();
    say("Canceled. Your loaded photos are still available.");
  };
  box.ondragover = (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      box.classList.add("receiving");
    }
  };
  box.ondragleave = (e) => {
    if (!box.contains(e.relatedTarget)) box.classList.remove("receiving");
  };
  box.ondrop = (e) => {
    e.preventDefault();
    box.classList.remove("receiving");
    if (!busy && e.dataTransfer.files.length) ingest(Array.from(e.dataTransfer.files), !demo);
  };
  $("undo").onclick = () => undo(history, future, "before");
  $("redo").onclick = () => undo(future, history, "after");
  $("prev").onclick = () => step(-1);
  $("next").onclick = () => step(1);
  $("backPage").onclick = () => select(visible[(page - 1) * pageSize]);
  $("nextPage").onclick = () => select(visible[(page + 1) * pageSize]);
  $("fit").onclick = () => {
    resetZoom();
    draw();
  };
  $("native").onclick = () => {
    native = true;
    draw();
  };
  $("plus").onclick = () => zoomBy(1.5);
  $("minus").onclick = () => zoomBy(1 / 1.5);
  $("overlay").onchange = draw;
  $("expand").onclick = () => {
    const big = box.classList.toggle("expanded");
    put("expand", big ? "Exit" : "Expand");
    $("expand").setAttribute("aria-pressed", big);
  };
  new ResizeObserver(scheduleDraw).observe($("stage"));
  function swap() {
    const b = other();
    if (!b) return;
    if (!visible.includes(b)) resetFilter();
    pinned = current;
    current = b;
    view = "compare";
    refresh();
  }
  $("swap").onclick = swap;
  $("pin").onclick = () => {
    if (pinned) pinned = null;
    else {
      pinned = current;
      current = other() || current;
      view = "compare";
      if (!visible.includes(current)) resetFilter();
    }
    refresh();
  };
  for (const b of all("[data-view]"))
    b.onclick = () => {
      view = b.dataset.view;
      refresh();
    };
  for (const b of all("[data-tab]"))
    b.onclick = () => {
      tab = b.dataset.tab;
      refresh();
    };
  $("export").onclick = () => {
    tab = "save";
    refresh();
    if (innerWidth < 960) $("scope").scrollIntoView({ block: "center" });
  };
  for (const b of all("[data-mark]")) b.onclick = () => mark(b.dataset.mark);
  for (let i = 0; i <= 5; i++) {
    const b = make("button", i ? "★" : "×");
    b.dataset.star = i;
    b.title = i ? i + " stars" : "Clear rating";
    b.setAttribute("aria-label", b.title);
    b.onclick = () => rate(i);
    $("stars").append(b);
  }
  $("label").onchange = () => change([[current, { label: $("label").value }]], "Color label updated.");
  $("note").onchange = () => {
    if (current && current.note !== $("note").value)
      change([[current, { note: $("note").value }]], "Note updated.");
  };
  for (const id of ["filter", "sort", "min", "search"])
    $(id).oninput = () => {
      plan = null;
      refresh();
    };
  $("resetFilter").onclick = () => {
    resetFilter();
    refresh();
  };
  function regroup() {
    plan = only = null;
    groupLocal();
    $("target").value = groups.length || 1;
    refresh();
  }
  for (const id of ["threshold", "gap", "weight"]) $(id).onchange = regroup;
  $("only").onclick = () => {
    const target = only ? null : current.group;
    resetFilter();
    only = target;
    refresh();
  };
  $("nextGroup").onclick = () => {
    const filtered = !!only,
      g = groups[current.group.id % groups.length];
    resetFilter();
    if (filtered) only = g;
    select(g.best || g.items[0]);
  };
  $("winner").onclick = () => {
    const picked = new Set(photos.filter((r) => r.flag === "pick").map((r) => r.hash));
    const r = current.group.order.find((r) => !r.warning && r.flag === "open" && !picked.has(r.hash));
    if (!r) {
      say("No new undecided photos in this group.");
      return;
    }
    if (!visible.includes(r)) resetFilter();
    current = r;
    mark("pick");
  };
  $("target").oninput = () => {
    if (plan) {
      plan = null;
      refresh();
    }
  };
  $("plan").onclick = () => {
    if (!$("target").reportValidity() || !$("target").value) {
      say("Enter a target of 1–500 photos.");
      return;
    }
    const list = E.suggest(groups, +$("target").value);
    if (!list.length) {
      say("No new picks for this target. Check your current picks and rejected files.");
      return;
    }
    resetFilter();
    plan = list;
    current = list[0];
    pinned = null;
    view = "grid";
    refresh();
  };
  $("accept").onclick = () => {
    const list = plan;
    resetFilter();
    change(
      list.map((r) => [r, { flag: "pick" }]),
      list.length + " new picks. Undo to revert.",
    );
  };
  $("cancelPlan").onclick = () => {
    resetFilter();
    refresh();
  };
  $("find").onclick = () => detect(current.group.items);
  $("allFaces").onclick = () => detect(photos);
  $("boxes").onchange = draw;
  $("unload").onclick = () => {
    unload();
    say("Face model unloaded. Existing face boxes remain until you clear the shoot.");
  };
  $("scope").onchange = updateScope;
  for (const mode of ["download", "proofs", "cloud", "xmp"])
    if ($(mode)) $(mode).onclick = run(() => archive(mode));
  $("csv").onclick = () => saveText(E.csv(scope()), "photozone-review.csv", "text/csv");
  $("list").onclick = () =>
    saveText(
      scope()
        .map((r) => r.name.replace(/[\r\n]/g, " "))
        .join("\r\n"),
      "photozone-files.txt",
      "text/plain",
    );
  $("project").onclick = () => saveText(E.project(photos), "photozone-review.json", "application/json");
  $("restore").onclick = () => $("session").click();
  $("session").onchange = run(async () => {
    const file = $("session").files[0],
      stamp = session;
    $("session").value = "";
    if (!file) return;
    if (file.size > 3000000) throw Error("Review file too large.");
    const text = await file.text();
    if (stamp !== session) return;
    const data = E.restore(photos, text);
    if (!data.length) throw Error("No matching files. Open the original photos first.");
    resetFilter();
    change(data, "Restored " + data.length + " matching photos. Undo to revert.");
  });
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.altKey || e.target.closest("textarea,select,input,[contenteditable=true]"))
      return;
    if (e.key === "Escape" && box.classList.contains("expanded")) {
      $("expand").click();
      return;
    }
    if (busy || !photos.length || !(box.contains(e.target) || e.target === document.body)) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === "z") {
        e.preventDefault();
        $(e.shiftKey ? "redo" : "undo").click();
      }
      return;
    }
    if (!current || (e.repeat && ["p", "x", "u"].includes(key))) return;
    if (/^[0-5]$/.test(key)) {
      rate(+key);
      return;
    }
    const actions = { arrowleft: "prev", arrowright: "next", f: "fit", z: "native", s: "swap" };
    if (actions[key]) {
      e.preventDefault();
      $(actions[key]).click();
    } else if (["p", "x", "u"].includes(key)) mark({ p: "pick", x: "reject", u: "open" }[key]);
    else if (["c", "g"].includes(key)) {
      view = key === "g" ? "grid" : "compare";
      refresh();
    }
  });
  ingest(null);
})();
