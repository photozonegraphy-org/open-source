(async () => {
  "use strict";
  const box = document.getElementById("bcs"),
    site = box.dataset.site === "live",
    root = new URL("../", document.currentScript.src).href;

  // Older website shells can remain cached after a standalone release.
  const load = (file) =>
    new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = root + "src/" + file + ".js?v=4";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Unable to load " + file));
      document.head.append(script);
    });
  try {
    if (!window.CardLibrary) await load("catalog");
    if (!window.CardLibrary?.portraits || !window.CardLibrary?.sequence) await load("collections");
    if (!window.CardRender || !window.CardRender(root).profileVersion) await load("render");
    if (!window.cardSearch) await load("search").catch(() => {});
    if (!window.CardLibrary?.portraits || !window.CardRender(root).profileVersion)
      throw Error("Incomplete release");
  } catch (error) {
    console.error(error);
    box.textContent = "The editor files could not load. ";
    const link = document.createElement("a");
    link.href = root;
    link.textContent = "Open the standalone editor";
    box.append(link);
    return;
  }
  const L = CardLibrary,
    R = CardRender(root),
    esc = R.esc,
    $ = (id) => box.querySelector("#bc-" + id),
    clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
    clone = structuredClone;
  const icons = {
    Designs: "M3 4h8v10H3z M15 4h6v5h-6z M3 18h8v2H3z M15 13h6v7h-6z",
    Contact: "M4 4h16v16H4z M9 16a3 3 0 016 0 M14 9a2 2 0 11-4 0 2 2 0 014 0",
    Text: "M4 7V4h16v3M12 4v16m-4 0h8",
    Graphics: "M3 3h8v8H3z M17 3l5 8H13z M11 17a4 4 0 11-8 0 4 4 0 018 0M17 13l4 4-4 4-4-4z",
    Images: "M3 4h18v16H3z M3 17l5-5 4 4 4-5 5 6 M10 9a1.4 1.4 0 11-2.8 0 1.4 1.4 0 012.8 0",
    QR: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h4v4 M14 20h2 M21 13v1",
    Layers: "M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5",
    Team: "M9 11a4 4 0 110-8 4 4 0 010 8M2 21a7 7 0 0114 0M16 4a4 4 0 010 7M18 14q4 2 4 7",
    undo: "M8 4L3 9l5 5M4 9h10a6 6 0 010 12h-3",
    redo: "M16 4l5 5-5 5M20 9H10a6 6 0 000 12h3",
    download: "M12 3v13m-6-6 6 6 6-6M3 16v5h18v-5",
    eye: "M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 11-6 0 3 3 0 016 0",
    fit: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
    flip: "M4 8q8-9 16 0l-1-5M20 8l-5-1M20 16q-8 9-16 0l1 5M4 16l5 1",
  };
  const icon = (k) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`;
  const btn = (a, t, c = "", attr = "") =>
    `<button type="button" class="${c}" data-do="${a}" ${attr}>${t}</button>`;
  const ib = (k, t) => btn(k, icon(k), "icon", `aria-label="${t}" title="${t}"`);
  const input = (k, l, v, type = "text", attrs = "") =>
    `<label>${l}<input data-key="${k}" type="${type}" value="${esc(v)}" ${attrs}></label>`;
  const select = (k, l, options, v) =>
    `<label>${l}<select data-key="${k}">${options
      .map((x) => {
        let [a, b] = Array.isArray(x) ? x : [x, x];
        return `<option value="${esc(a)}" ${String(a) === String(v) ? "selected" : ""}>${esc(b)}</option>`;
      })
      .join("")}</select></label>`;
  const check = (id, l, on = false) =>
    `<label class="check"><input type="checkbox" id="bc-${id}" ${on ? "checked" : ""}>${l}</label>`;
  const tabs = ["Designs", "Contact", "Text", "Graphics", "Images", "QR", "Layers", "Team"];
  const sides = ["Front", "Back"],
    fields = L.fields,
    draftKey = "pz.business-card.v1";
  const requested = new URLSearchParams(location.search);
  const requestedId = Number(requested.get("design")) - 1;
  const fromGallery = Number.isInteger(requestedId) && requestedId >= 0 && requestedId < L.count;
  const opening = fromGallery
    ? requestedId
    : L.index(
        crypto.getRandomValues(new Uint8Array(1))[0] % 16,
        Math.floor(Math.random() * 6),
        [45, 51, 75, 79, 0, 61, 42, 44][Math.floor(Math.random() * 8)],
        Math.floor(Math.random() * 7),
      );
  const measure = Object.hasOwn(L.sizes, requested.get("size"))
    ? L.sizes[requested.get("size")]
    : L.sizes["US / Canada"];
  let doc = { ...L.template(opening, ...measure), record: L.sample(opening), team: [] },
    side = 0,
    chosen = [],
    tab = "Designs",
    guide = false,
    zoom = 1,
    revision = 0,
    undo = [],
    redo = [],
    timer,
    lastEdit = "",
    fontList = [],
    fontMap = new Map(),
    dirty = 0,
    drag = null,
    working = false,
    teamIndex = -1;
  let query = "",
    filters = [-1, -1, -1, -1],
    page = 0,
    artPage = 0,
    artGroup = 0,
    fontQuery = "",
    fontPage = 0,
    category = "",
    fontStyle = "",
    favorites = [],
    savedOnly = false;
  const face = () => doc.faces[side],
    layers = () => face().layers,
    current = () => layers()[chosen.at(-1)],
    record = () => (teamIndex >= 0 && doc.team[teamIndex]) || doc.record;
  box.innerHTML = `<div class="mast"><div class="identity"><span class="logomark"></span><h1>Business Card <strong>Studio</strong></h1></div><div class="row">${ib("undo", "Undo")}${ib("redo", "Redo")}<span id="bc-saved"></span></div><div class="row">${btn("project", "File ▾")}${btn("preview", icon("eye") + " Preview")}${btn("export", icon("download") + " Export", "primary")}</div></div>
<div class="editor"><nav aria-label="Design tools">${tabs.map((t) => btn("tab:" + t, icon(t) + t)).join("")}</nav>
<aside id="bc-panel" class="panel"></aside>
<div class="desk">
<div class="bar">${select("size", "", [...Object.keys(L.sizes).map((v) => (v === "US / Canada" ? [v, "US & CA"] : v)), "Custom"], "US / Canada")}${btn("dimensions", "", "dimensions")}${ib("flip", "Swap width and height")}<span class="spacer"></span>${btn("guides", "Guides")}${ib("fit", "Expand or restore editor")}</div>
<div class="surface" id="bc-surface"><div id="bc-paper"><div id="bc-drawing"></div><div id="bc-hits"></div></div></div>
<div class="strip">${sides.map((s, i) => btn("side:" + i, `<span id="bc-thumb${i}"></span>${s}`, "mini")).join("")}<span class="spacer"></span>${btn("minus", "−", "icon", 'aria-label="Zoom out"')}${btn("zoom", "100%")}${btn("plus", "+", "icon", 'aria-label="Zoom in"')}</div>
<div class="status"><span id="bc-message" role="status"></span>${btn("checks", "Print check")}</div></div>
<aside id="bc-inspect" class="panel"></aside></div>
<dialog id="bc-dialog"><div class="bar"><h2 id="bc-title"></h2><span class="spacer"></span>${btn("close", "×", "icon", 'aria-label="Close"')}</div><div id="bc-body"></div><p role="status" id="bc-note"></p></dialog>
<input id="bc-upload" type="file" hidden>`;
  const action = (a) => box.querySelector(`[data-do="${a}"]`),
    val = (k) => box.querySelector(`[data-key="${k}"]`).value;
  function note(t) {
    $("message").textContent = t;
    if ($("dialog").open) $("note").textContent = t;
  }
  function fail(e) {
    console.error(e);
    note(e.message || String(e));
  }
  function dialog(t, body) {
    $("title").textContent = t;
    $("body").innerHTML = body;
    $("note").textContent = "";
    $("dialog").showModal();
  }
  function download(blob, name) {
    let a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function choose(accept, fn, multiple = false) {
    const file = $("upload");
    file.multiple = multiple;
    file.accept = accept;
    file.value = "";
    file.onchange = () => {
      if (file.files[0])
        Promise.resolve()
          .then(() => fn(multiple ? [...file.files] : file.files[0]))
          .catch(fail);
    };
    file.click();
  }
  function persist() {
    clearTimeout(timer);
    $("saved").textContent = "Saving…";
    timer = setTimeout(save, 450);
  }

  // Keep existing small drafts compatible. Image-heavy projects exceed localStorage quotas.
  let dbPromise,
    revisionSave = 0;
  function draftDB() {
    if (!dbPromise)
      dbPromise = new Promise((ok, no) => {
        const request = indexedDB.open("pz-card-drafts", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("work");
        request.onsuccess = () => ok(request.result);
        request.onerror = () => no(request.error);
      });
    return dbPromise;
  }
  async function stored(action, data) {
    const db = await draftDB();
    return new Promise((ok, no) => {
      const tx = db.transaction("work", action === "get" ? "readonly" : "readwrite"),
        store = tx.objectStore("work");
      const req = action === "put" ? store.put(data, "draft") : store[action]("draft");
      tx.oncomplete = () => ok(req.result);
      tx.onabort = () => no(tx.error);
    });
  }
  async function forgetDraft() {
    revisionSave++;
    const prior = localStorage.getItem(draftKey);
    if (dbPromise || prior?.includes('"large":true')) await stored("delete");
    localStorage.removeItem(draftKey);
  }
  async function save() {
    clearTimeout(timer);
    timer = null;
    const serial = ++revisionSave,
      expires = Date.now() + 86400000;
    const status = (t) => {
      if (serial === revisionSave) $("saved").textContent = t;
    };
    const heavy =
      doc.faces.reduce((n, f) => n + f.layers.reduce((s, t) => s + (t.src?.length || 0), 0), 0) > 1800000;
    try {
      if (!heavy) {
        localStorage.setItem(draftKey, JSON.stringify({ expires, doc }));
        if (dbPromise) stored("delete").catch(() => {});
        status("Saved locally · 24h");
        return;
      }
    } catch {}
    try {
      const snapshot = clone(doc);
      await stored("put", { expires, doc: snapshot });
      if (serial !== revisionSave) return;
      localStorage.setItem(draftKey, JSON.stringify({ large: true, expires }));
      status("Saved locally · 24h");
    } catch {
      status("Draft unavailable · save a file");
    }
  }
  function checkpoint(key = "") {
    if (!key || lastEdit !== key) {
      undo.push({ doc: clone(doc), side });
      if (undo.length > 50) undo.shift();
    }
    lastEdit = key;
    redo = [];
    dirty++;
    persist();
  }
  function history(from, to) {
    if (!from.length) return;
    to.push({ doc, side });
    ({ doc, side } = from.pop());
    teamIndex = -1;
    lastEdit = "";
    chosen = [];
    dirty++;
    persist();
    refresh();
  }
  function fit() {
    const area = $("surface"),
      k = Math.min((area.clientWidth - 52) / doc.w, (area.clientHeight - 60) / doc.h) * zoom;
    Object.assign($("paper").style, { width: doc.w * k + "px", height: doc.h * k + "px" });
    $("paper").style.setProperty("--safeX", 300 / doc.w + "%");
    $("paper").style.setProperty("--safeY", 300 / doc.h + "%");
    $("paper").classList.toggle("guides", guide);
    action("zoom").textContent = Math.round(zoom * 100) + "%";
  }
  function hits() {
    $("hits").innerHTML = layers()
      .map((e, i) =>
        e.hidden
          ? ""
          : `<button type="button" data-hit="${i}" aria-label="${R.missingPortrait(e, record()) ? "Replace sample photo" : esc(e.name)}" data-empty="${R.missingPortrait(e, record()) && !e.background}" class="hit ${e.outline && e.name === "Frame" ? "frame" : ""} ${chosen.includes(i) ? "picked" : ""} ${e.locked ? "locked" : ""}" style="left:${(e.x / doc.w) * 100}%;top:${(e.y / doc.h) * 100}%;width:${(e.w / doc.w) * 100}%;height:${(e.h / doc.h) * 100}%;transform:translate(-50%,-50%) rotate(${e.angle}deg)">${chosen.at(-1) === i && !e.locked ? '<i data-handle="scale"></i><i data-handle="turn"></i>' : ""}</button>`,
      )
      .join("");
  }
  let scenes = [];
  async function paint() {
    const r = ++revision;
    fit();
    hits();
    action("undo").disabled = !undo.length;
    action("redo").disabled = !redo.length;
    sides.forEach((_, i) => action("side:" + i).classList.toggle("active", i === side));
    action("dimensions").textContent = `${+doc.w.toFixed(2)} × ${+doc.h.toFixed(2)} mm`;
    box.querySelector("[data-key=size]").value =
      Object.keys(L.sizes).find((k) => L.sizes[k].join() === [doc.w, doc.h].join()) || "Custom";
    const result = await Promise.all([0, 1].map((i) => R.scene(doc, i, record())));
    if (r !== revision) return;
    scenes = result;
    result.forEach((s, i) => {
      $("thumb" + i).innerHTML = R.svg(s);
    });
    $("drawing").innerHTML = R.svg(result[side]);
    let n = result.reduce((sum, s) => sum + s.warnings.length, 0);
    action("checks").textContent = n ? `Check print (${n})` : "✓ Print check";
  }
  function refresh(full = true) {
    if (full) panel();
    inspect();
    paint().catch(fail);
  }
  function add(type, name, props = {}) {
    if (layers().length >= 150) throw Error("Layer limit reached");
    const k = Math.min(doc.w, doc.h);
    checkpoint();
    layers().push({
      type,
      name,
      x: doc.w / 2,
      y: doc.h / 2,
      w: k * 0.33,
      h: k * 0.33,
      fill: L.ink(face().bg),
      opacity: 1,
      angle: 0,
      ...props,
    });
    chosen = [layers().length - 1];
    refresh(tab === "Layers");
    note("Added " + name);
  }

  function inspect() {
    const e = current(),
      one = chosen.length === 1;
    if (innerWidth <= 740 && e) $("panel").classList.remove("mobile-first");
    let html = `<h2>${one ? esc(e.name) : e ? chosen.length + " selected" : "Card settings"}</h2>`;
    if (!e)
      html += `${input("bg", "Paper color", face().bg, "color")}<h3>Color pairs</h3><div class="pairs">${L.palettes.map((p, i) => btn("palette:" + i, `<span style="background:linear-gradient(120deg,${p.a} 55%,${p.b} 55%)"></span>`, "", `title="${p.name}" aria-label="${p.name}"`)).join("")}</div><h3>Current design</h3><p>${L.info(doc.id).title}<br>${L.info(doc.id).sub} · #${doc.id + 1}</p>${btn("match", "Similar designs")}${btn("favorite", favorites.includes(doc.id) ? "★ Saved design" : "☆ Save design")}<p>Click a layer to edit it. Shift-click to select more. Drag the corner to resize or the top handle to rotate.</p>${site ? '<h3>Brand tools</h3><a href="/tools/qr-generator" target="_blank" rel="noopener">Advanced QR generator ↗</a><a href="/tools/bg-remover" target="_blank" rel="noopener">Background remover ↗</a>' : ""}`;
    else {
      html += `<div class="duo">${btn("lock", chosen.some((i) => layers()[i].locked) ? "Unlock" : "Lock")}${btn("clear", "Done")}</div>`;
      html += groupTools();
      if (!chosen.some((i) => layers()[i].locked)) {
        if (one && e.type === "text")
          html +=
            input("e.value", "Text or contact field", e.value, "text", 'maxlength="250"') +
            btn("tab:Text", esc(fontMap.get(e.font)?.[1] || e.font) + "  ▾") +
            select("e.align", "Alignment", ["left", "center", "right"], e.align) +
            input("e.tracking", "Tracking", e.tracking || 0, "range", 'min="-50" max="300"') +
            btn("case", e.upper ? "Use original case" : "Uppercase");
        if (one && e.type === "qr") html += btn("tab:QR", "Edit QR content") + btn("test", "Check scan");
        if (one && e.type === "image") html += imageTools(e);
        if (e.type !== "image") html += input("e.fill", "Color", e.fill, "color");
        if (one && ["rect", "art", "polygon", "ellipse"].includes(e.type))
          html +=
            btn("outline", e.outline ? "Use solid fill" : "Outline only") +
            (e.outline
              ? input("e.weight", "Stroke width", e.weight || 0.35, "number", 'min=".05" max="10" step=".1"')
              : "");
        html += input("e.opacity", "Opacity", e.opacity, "range", 'min=".05" max="1" step=".01"');
        if (one)
          html += `<h3>Position & size · mm</h3><div class="duo">${["x", "y", "w", "h"].map((k, i) => input("e." + k, ["Center X", "Center Y", "Width", "Height"][i], +e[k].toFixed(2), "number", 'step=".1"')).join("")}</div>${input("e.angle", "Rotation °", +e.angle.toFixed(1), "number", 'step="1"')}`;
        html += `<div class="duo">${btn("cx", "Center X")}${btn("cy", "Center Y")}${btn("raise", "Forward")}${btn("lower", "Back")}${btn("copy", "Duplicate")}${btn("remove", "Delete", "danger")}</div>`;
        if (!one || e.group)
          html += btn(
            "group",
            e.group && chosen.every((j) => layers()[j].group === e.group) ? "Ungroup" : "Group",
          );
      } else html += "<p>Unlock selected layers to edit.</p>";
    }
    $("inspect").innerHTML = html;
  }
  const options = L.options;
  const pager = (k, p, total) =>
    `<div class="pager">${btn(k + ":-1", "‹", "", 'aria-label="Previous page" ' + (!p ? "disabled" : ""))}<span><input type="number" aria-label="Page number" data-page="${k}" min="1" max="${Math.max(1, total)}" value="${p + 1}"> / ${total.toLocaleString("en-US")}</span>${btn(k + ":1", "›", "", 'aria-label="Next page" ' + (p + 1 >= total ? "disabled" : ""))}</div>`;

  let seed = crypto.getRandomValues(new Uint32Array(1))[0],
    found = null,
    searchTimer,
    kind = "",
    ranks = null,
    multi = false;
  const pageSize = 60;
  const previews = new IntersectionObserver(
    async (entries, observer) => {
      for (const { target: el, isIntersecting } of entries) {
        if (!isIntersecting || !el.isConnected) continue;
        observer.unobserve(el);
        const i = Number(el.dataset.preview);
        try {
          const preview = await R.scene(L.template(i), 0, L.sample(i), "thumb");
          if (el.isConnected) el.innerHTML = R.svg(preview);
        } catch {
          if (el.isConnected) el.textContent = "Preview unavailable";
        }
      }
    },
    { root: $("panel"), rootMargin: "240px" },
  );
  function gallery(search = true) {
    if (search)
      found = L.sequence({
        q: ranks ? "" : query,
        filters,
        kind,
        seed,
        stars: savedOnly ? favorites : null,
        rank: ranks,
      });
    previews.disconnect();
    const count = found.count,
      pages = Math.ceil(count / pageSize);
    page = clamp(page, 0, Math.max(0, pages - 1));
    const start = page * pageSize,
      ids = Array.from({ length: Math.min(pageSize, count - start) }, (_, j) => found.at(start + j));
    const nav = pages > 1 ? pager("pg", page, pages) : "";
    $("list").innerHTML =
      `<small role="status">${count ? (start + 1).toLocaleString("en-US") + "–" + (start + ids.length).toLocaleString("en-US") + " of " : ""}${count.toLocaleString("en-US")} designs</small>` +
      nav +
      '<div class="tiles">' +
      ids
        .map((i) => {
          const info = L.info(i),
            label = [
              info.title,
              info.sub,
              info.photo ? L.sample(i).name : "Without photo",
              "#" + (i + 1),
            ].join(", ");
          return btn(
            "design:" + i,
            `<span data-preview="${i}" aria-hidden="true"></span>${esc(info.title.split(" · ")[0])}`,
            "tile",
            `aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${doc.id === i}"`,
          );
        })
        .join("") +
      "</div>" +
      (count ? nav : "<p>Reset the filters, try another phrase or use AI search.</p>");
    $("list")
      .querySelectorAll("[data-preview]")
      .forEach((el) => previews.observe(el));
  }
  function applyDesign(id) {
    const prev = L.sample(doc.id),
      sample = L.sample(id);
    const custom = doc.faces
      .flatMap((f) => f.layers)
      .find((e) => e.type === "image" && e.profile && e.src && e.sampleId == null);
    for (const key of fields) if (doc.record[key] === prev[key]) doc.record[key] = sample[key];
    Object.assign(doc, L.template(id, doc.w, doc.h));
    syncPortraits();
    const next = doc.faces[0].layers.find((t) => t.type === "image");
    if (next && custom)
      Object.assign(next, {
        src: custom.src,
        asset: null,
        pw: custom.pw,
        ph: custom.ph,
        profile: true,
        focusX: 0.5,
        focusY: 0.5,
      });
    side = 0;
    chosen = [];
  }
  const categories = [
    ["", "All designs"],
    ["photo", "With photos"],
    ...L.portraits.map((p) => [p.file, p.name]),
    ["plain", "Without photos"],
    ["type", "Typography"],
    ["portrait", "Headshots"],
    ["scene", "Side portraits"],
    ["classic", "Graphic only"],
  ];
  function designTools() {
    const url = site ? "/tools/business-card-templates" : "./templates.html";
    return (
      `<a class="browse" href="${url}" target="_blank" rel="noopener">Browse 2.3 million designs ↗</a>` +
      input(
        "query",
        "",
        query,
        "search",
        'maxlength="140" aria-label="Search templates" placeholder="Search style, service or #ID"',
      ) +
      `<div class="duo">${btn("semantic", "AI search")}${btn("recipes", "Design recipes")}</div><div class="duo">${select("kind", "Photo style", categories, kind)}${[3, 2, 0, 1].map((i) => select("filter" + i, ["Layout", "Motif", "Color", "Sector"][i], [[-1, ["All layouts", "Type & motif", "All colors", "All sectors"][i]], ...options[i].map((s, j) => [j, s])], filters[i])).join("")}${btn("shuffle", "Shuffle")}</div><div class="duo">${btn("reset", "Reset filters")}${btn("saved", "★ Favorites", savedOnly ? "active" : "")}</div><small>MiniLM · 90 MB + 10.6 MB runtime</small>`
    );
  }
  function imageTools(e) {
    return (
      btn("replacePhoto", "Replace photo", "primary") +
      btn("round", e.round ? "Rectangle frame" : "Oval frame") +
      input("e.focusX", "Horizontal focus", e.focusX ?? 0.5, "range", 'min="0" max="1" step=".01"') +
      input("e.focusY", "Vertical focus", e.focusY ?? 0.5, "range", 'min="0" max="1" step=".01"') +
      input("e.zoom", "Crop zoom", e.zoom || 1, "range", 'min="1" max="4" step=".01"') +
      btn("crop", "Crop image") +
      btn("tab:Images", "AI & brand colors")
    );
  }
  function setBackground(props) {
    const f = face();
    f.layers = f.layers.filter(
      (t) =>
        !t.background &&
        !(t.type === "image" && t.asset != null && t.w >= doc.w - 0.01 && t.h >= doc.h - 0.01),
    );
    f.layers.unshift({
      type: "image",
      name: "Background",
      locked: true,
      background: true,
      x: doc.w / 2,
      y: doc.h / 2,
      w: doc.w + 6.4,
      h: doc.h + 6.4,
      fill: "#ffffff",
      opacity: 0.38,
      angle: 0,
      ...props,
    });
    chosen = [];
  }
  function sampleImages() {
    return `<div class="samples">${L.portraits.map(({ name, file, focus: [x, y] }, i) => btn("stock:" + i, `<img loading="lazy" src="${root}${file}" style="object-position:${100 * x}% ${100 * y}%" alt=""><span>${esc(name)}</span>`)).join("")}</div><p>Choosing a portrait also sets the sample name. To use your own photo, select its frame and choose Replace photo.</p>`;
  }
  function profile(i) {
    const [focusX, focusY] = L.photos[i];
    return { asset: i, portraitVersion: 1, focusX, focusY, zoom: 1 };
  }
  function syncPortraits() {
    const i = L.portraits.findIndex((p) => p.name === record().name);
    if (i < 0 || teamIndex >= 0) return;
    for (const face of doc.faces)
      for (const e of face.layers)
        if (e.type === "image" && (e.asset ?? e.sampleId) != null && (e.asset ?? e.sampleId) !== i) {
          delete e.sampleId;
          delete e.src;
          delete e.pw;
          delete e.ph;
          Object.assign(e, profile(i));
        }
  }
  function groupTools() {
    const all = layers(),
      e = current();
    const members = e?.group ? all.map((v, i) => (v.group === e.group ? i : -1)).filter((i) => i >= 0) : [];
    let out = "";
    if (members.length)
      out +=
        select(
          "memberLayer",
          "Edit inside group",
          [[-1, "Choose a layer"], ...members.map((j) => [j, `${j + 1} · ${all[j].name}`])],
          chosen.length === 1 ? chosen[0] : -1,
        ) + btn("whole", "Select whole group");
    if (chosen.length > 1 && !chosen.some((i) => all[i].locked)) {
      out +=
        `<h3>Align selection</h3><div class="duo">${["Left", "Right", "Top", "Bottom", "Middle X", "Middle Y"].map((v, i) => btn("align:" + i, v)).join("")}</div>` +
        (chosen.length > 2
          ? `<div class="duo">${btn("space:x", "Space X")}${btn("space:y", "Space Y")}</div>`
          : "");
    }
    return out;
  }
  function alignItems(k, v) {
    const items = chosen.map((j) => layers()[j]);
    if (items.length < 2 || items.some((t) => t.locked)) return;
    const axis = k === "space" ? v : [0, 1, 4].includes(+v) ? "x" : "y";
    const span = (e) => {
      const r = (e.angle * Math.PI) / 180;
      return (
        (axis === "x"
          ? Math.abs(e.w * Math.cos(r)) + Math.abs(e.h * Math.sin(r))
          : Math.abs(e.h * Math.cos(r)) + Math.abs(e.w * Math.sin(r))) / 2
      );
    };
    const low = Math.min(...items.map((t) => t[axis] - span(t))),
      high = Math.max(...items.map((t) => t[axis] + span(t)));
    checkpoint();
    if (k === "space") {
      const gap = (high - low - items.reduce((sum, t) => sum + 2 * span(t), 0)) / (items.length - 1);
      let edge = low;
      for (const t of items.sort((a, b) => a[axis] - b[axis])) {
        t[axis] = edge + span(t);
        edge += 2 * span(t) + gap;
      }
    } else
      for (const t of items) t[axis] = +v >= 4 ? (low + high) / 2 : +v % 2 ? high - span(t) : low + span(t);
    refresh(false);
  }
  const bundles = [
    ["Studio headshot", "Professional photographer, clean editorial portrait", 1, 45, 0],
    ["Software team", "Bold, modern developer with a blue profile card", 3, 70, 2],
    ["Cloud operations", "Simple technical identity in blue and white", 2, 40, 0],
    ["Gallery curator", "Art director, elegant serif and framed headshot", 19, 12, 1],
    ["Client portfolios", "Warm editorial portrait and minimal typography", 6, 64, 3],
    ["Hosting team", "Cobalt technology company with strong typography", 4, 71, 4],
  ];
  function recipeDialog() {
    dialog(
      "Design recipes",
      `<p>Combine a brief with a service, photo treatment and palette. AI search ranks layouts, colors and service descriptions on this device. Choose a result to apply both sides. Undo restores your last design.</p>${select("bundle", "Starting point", [[-1, "Custom recipe"], ...bundles.map(([n], i) => [i, n])], -1)}${input("brief", "Design brief", query, "text", 'maxlength="140" placeholder="Clean editorial card for a cloud engineer"')}<div class="duo">${select(
        "recipeStyle",
        "Photo treatment",
        [
          ["portrait", "Headshot"],
          ["scene", "Side portrait"],
          ["type", "Typography"],
          ["classic", "Graphic only"],
        ],
        "portrait",
      )}${select("recipeService", "Service", [[-1, "Any"], ...L.services.map((s, j) => [j, s[0]])], -1)}${select("recipeColor", "Color", [[-1, "Any"], ...options[2].map((s, j) => [j, s])], -1)}${select("recipeType", "Typography", [[-1, "Any"], ...options[1].slice(25).map((s, j) => [j, s])], -1)}</div>${btn("compose", "Show combinations")}${btn("composeAI", "Match brief with MiniLM · 90 MB", "primary")}<p>Graphic designs use the original industry and color collections. AI uses a shared 10.6 MB runtime.</p>`,
    );
  }
  async function searchWithAI(k) {
    const recipe = k !== "semantic",
      brief = recipe ? val("brief") : query,
      style = recipe ? val("recipeStyle") : kind;
    const next = recipe
      ? [
          -1,
          +val("recipeType") < 0 || style === "classic" ? -1 : 25 + +val("recipeType"),
          +val("recipeColor"),
          +val("recipeService") < 0 || style === "classic" ? -1 : 25 + +val("recipeService"),
        ]
      : filters.slice();
    if (style === "classic" && next[2] >= 40) next[2] = -1;
    const ai = k !== "compose";
    const rank = ai ? await cardSearch(root, brief, note) : null;
    if (!recipe && brief !== query) {
      note("Search changed. Run AI search again.");
      return;
    }
    kind = style;
    ranks = rank;
    filters = next;
    page = 0;
    savedOnly = false;
    query = ai ? brief : recipe ? "" : brief;
    if (recipe) $("dialog").close();
    panel();
    note(ai ? "AI ranked the matches. Choose a card to apply it." : "Choose a card to apply both sides.");
  }

  function fonts() {
    const list = fontList.filter(
      (x) =>
        (!fontStyle ||
          (fontStyle === "italic"
            ? /i$/.test(x[0].split("--")[1] || "")
            : fontStyle === "regular"
              ? !x[4]
              : x[0].includes("--" + fontStyle))) &&
        (!category || x[2] === category) &&
        x[1].toLowerCase().includes(fontQuery.toLowerCase()),
    );
    $("list").innerHTML =
      `<small role="status">${list.length.toLocaleString("en-US")} matches</small>` +
      (list.length > 12 ? pager("fp", fontPage, Math.ceil(list.length / 12)) : "") +
      list
        .slice(12 * fontPage, 12 * fontPage + 12)
        .map(([id, name]) => btn("font:" + id, esc(name), current()?.font === id ? "active" : ""))
        .join("");
  }
  function vectors() {
    const start = artPage * 24;
    $("list").innerHTML =
      pager("ap", artPage, Math.ceil(10000 / 24)) +
      `<div class="vectors">${Array.from({ length: Math.min(24, 10000 - start) }, (_, i) => {
        let id = artGroup * 10000 + (((start + i) * 1327) % 10000);
        return btn(
          "art:" + id,
          `<svg viewBox="0 0 100 100"><path d="${L.art(id)}" ${[0, 3, 5, 8, 10, 13, 15, 18, 23].includes(artGroup) ? 'stroke="currentColor" stroke-width="1.8" fill="none"' : 'fill="currentColor"'}/></svg>`,
          "",
          `aria-label="${L.motifs[artGroup]} ${(id % 10000) + 1}"`,
        );
      }).join("")}</div>`;
  }
  function panel() {
    previews.disconnect();
    clearTimeout(searchTimer);
    tabs.forEach((t) => action("tab:" + t).classList.toggle("active", t === tab));
    const e = current(),
      qr = e?.type === "qr";
    let t = `<h2>${{ Designs: "Templates", QR: "QR codes", Images: "Images & AI", Team: "Team cards" }[tab] || tab}</h2>`;
    switch (tab) {
      case "Designs":
        t += designTools();
        break;
      case "Text":
        t +=
          btn("text", "+ Add text", "primary") +
          select("field", "Insert contact field", ["Choose a field", ...fields], "Choose a field") +
          "<h3>4,000 font faces</h3><p>1,470 families · select text to change its font.</p>" +
          input(
            "fq",
            "",
            fontQuery,
            "search",
            'aria-label="Find a font" placeholder="Family, weight or italic"',
          ) +
          select(
            "fontStyle",
            "Style or weight",
            [
              ["", "All styles"],
              ["regular", "Family default"],
              ["italic", "Italic"],
              ...Array.from({ length: 9 }, (_, i) => String(100 * (i + 1))),
            ],
            fontStyle,
          ) +
          select(
            "category",
            "Category",
            [["", "All categories"], ...new Set(fontList.map((x) => x[2]))],
            category,
          );
        break;
      case "Contact":
        t +=
          select(
            "service",
            "Example service",
            [[-1, "Choose a PhotoZone service"], ...L.services.map(([n], i) => [i, n])],
            -1,
          ) +
          (teamIndex < 0
            ? select(
                "profileName",
                "Sample identity",
                [["", "Choose name and portrait"], ...L.portraits.map((p, i) => [i, p.name])],
                "",
              )
            : "") +
          "<p>Updates both sides and contact QR codes. Sample portraits are hidden for other names. Select the frame to upload your own photo.</p>" +
          fields
            .map((k) =>
              input("record." + k, k[0].toUpperCase() + k.slice(1), record()[k], "text", 'maxlength="180"'),
            )
            .join("") +
          btn("vcf", "Download contact (.vcf)");
        break;
      case "Graphics":
        t +=
          `<div class="duo">${["Rectangle", "Circle", "Line", "Triangle", "Hexagon", "Star"].map((s) => btn("shape:" + s, s)).join("")}</div><h3>250,000 vector variations</h3>` +
          select(
            "motif",
            "Collection",
            L.motifs.map((v, i) => [i, v]),
            artGroup,
          );
        break;
      case "Images":
        t +=
          btn("upload", "+ Upload images", "primary") +
          btn("background", "Upload background") +
          (face().layers.some((t) => t.background)
            ? input(
                "bgAlpha",
                "Background strength",
                face().layers.find((t) => t.background).opacity,
                "range",
                'min="0" max="1" step=".01"',
              ) +
              btn("editBg", "Adjust background crop") +
              btn("removeBg", "Remove background image")
            : "") +
          select(
            "stockMode",
            "Use sample as",
            ["Replace selected", "New layer", "Background"],
            e?.type === "image" ? "Replace selected" : "New layer",
          ) +
          sampleImages() +
          "<p>Up to 12 images. PNG, JPEG, WebP, GIF, AVIF, BMP or SVG when your browser can decode them. Animated files import as a still. Artwork is converted to pixels on import.</p><h3>Local background removal</h3><p>Select an image. The first run downloads a shared 10.6 MB runtime plus the chosen model. Check edges before printing.</p>" +
          select(
            "model",
            "Model",
            [
              ["u2netp", "General · 4.6 MB"],
              ["modnet", "Portrait · 6.6 MB"],
            ],
            "u2netp",
          ) +
          btn("cut", "Remove background") +
          btn("extract", "Extract brand colors") +
          '<div id="bc-swatches"></div>';
        break;
      case "QR":
        t +=
          select(
            "qrtype",
            "Link or contact",
            ["Website or text", "Contact vCard"],
            qr && e.vcard ? "Contact vCard" : "Website or text",
          ) +
          input(
            "qrvalue",
            "Content for link or text",
            qr ? e.value : "https://{{website}}",
            "text",
            'maxlength="650"',
          ) +
          select("level", "Error correction", ["L", "M", "Q", "H"], qr ? e.level : "M") +
          btn("qr", "+ Add QR", "primary") +
          btn("fitqr", "Arrange back with QR") +
          (qr ? btn("replace", "Update selected QR") + btn("test", "Scan card") : "") +
          "<p>Contact codes use the current contact details. Leave the white margin intact. Test a print with your phone.</p>";
        break;
      case "Layers":
        t +=
          btn("multi", multi ? "Finish selecting" : "Select multiple", multi ? "active" : "") +
          "<p>Shift-click to add layers. Drag on empty paper or Ctrl-drag around layer centers. Alt-click to edit inside a group.</p>" +
          layers()
            .map(
              (v, i) =>
                `<div class="layer">${btn("layer:" + i, (v.group ? "↳ " : "") + esc(v.name), chosen.includes(i) ? "active" : "")}${btn("hide:" + i, v.hidden ? "Show" : "Hide")}${btn("pin:" + i, v.locked ? "Free" : "Lock")}</div>`,
            )
            .reverse()
            .join("") +
          btn("all", "Select unlocked layers");
        break;
      case "Team":
        t +=
          "<p>Upload up to 100 contacts. Missing columns use your default contact. Each row can have its own QR.</p>" +
          btn("csv", "Import CSV", "primary") +
          btn("sample", "Sample CSV") +
          select(
            "member",
            "Preview contact",
            [[-1, "Default contact"], ...doc.team.map((r, i) => [i, `${i + 1}. ${r.name}`])],
            teamIndex,
          ) +
          (doc.team.length ? btn("export", "Export team") + btn("clearteam", "Clear team") : "");
        break;
    }
    $("panel").innerHTML = t + '<div id="bc-list"></div>';
    $("panel")
      .querySelectorAll("select")
      .forEach((s) =>
        s.setAttribute("aria-label", s.parentElement.firstChild.textContent || s.options[0].textContent),
      );
    if (tab === "Designs") gallery();
    if (tab === "Text") fonts();
    if (tab === "Graphics") vectors();
  }

  function exportDialog() {
    dialog(
      "Export cards",
      `<div class="duo">${select("fmt", "Format", ["PDF", "PNG", "JPG", "SVG"], "PDF")}${select("sides", "Sides", ["Both", ...sides], "Both")}${select(
        "bleed",
        "Bleed per edge",
        [
          [0, "None"],
          [2, "2 mm"],
          [3, "3 mm"],
          [3.175, "⅛ inch"],
        ],
        0,
      )}${select("dpi", "Image resolution", [150, 300, 600], 300)}</div>
 <div id="bc-pdf">${select(
   "sheet",
   "PDF layout",
   [
     ["", "Single card pages"],
     ["A4", "A4 repeated sheet"],
     ["Letter", "US Letter repeated sheet"],
   ],
   "",
 )}${check("marks", "Add trim marks")}${check("convert", "Convert vector colors to CMYK")}${input("password", "Optional PDF password", "", "password", 'autocomplete="new-password" maxlength="64"')}<p>CMYK uses a generic conversion. Photos stay RGB. Check a proof with your printer. Sheet exports repeat one contact per side. Print at actual size and flip sheets on the long edge.</p></div>
 ${doc.team.length ? check("batch", `Export all ${doc.team.length} team members`, true) : ""}<p>Multiple image files download as a ZIP. Bleed extends the paper color and any artwork beyond the trim.</p><div class="row">${btn("download", "Download", "primary")}${site ? btn("cloud", "Save to Cloud") : ""}</div>`,
    );
  }
  async function output(cloud) {
    const fmt = val("fmt").toLowerCase(),
      s = val("sides"),
      ids = s === "Both" ? [0, 1] : [sides.indexOf(s)],
      rows = $("batch")?.checked ? doc.team : [record()],
      b = +val("bleed"),
      dpi = +val("dpi");
    const settings = {
      bleed: b,
      sheet: val("sheet"),
      marks: $("marks").checked,
      convert: $("convert").checked,
      password: val("password"),
    };
    let blob,
      name = "business-card.",
      n = rows.length * ids.length;
    const progress = (i) => note(`Preparing ${i} of ${n} sides…`);
    progress(0);
    if (fmt === "pdf") {
      name += "pdf";
      blob = await R.pdf(doc, ids, rows, settings, progress);
    } else {
      let zip = null,
        i = 0,
        total = 0;
      if (n > 1) {
        await R.lib("jszip.min.js");
        zip = new JSZip();
      }
      for (const row of rows)
        for (const id of ids) {
          const f = await R.file(await R.scene(doc, id, row), b, dpi, fmt);
          total += f.size;
          if (total > 160000000)
            throw Error("Export exceeds 160 MB. Use a smaller batch or lower resolution.");
          if (zip)
            zip.file(`${String(Math.floor(i / ids.length) + 1).padStart(3, "0")}-${sides[id]}.${fmt}`, f);
          else blob = f;
          progress(++i);
        }
      if (zip) blob = await zip.generateAsync({ type: "blob" });
      name += zip ? "zip" : fmt;
    }
    if (cloud) {
      if (!window.PZCCloudSave?.save) throw Error("Cloud is unavailable. Download a local copy.");
      $("dialog").close();
      await PZCCloudSave.save([{ name, blob }], { folder: "Tools/Business Card Studio" });
    } else download(blob, name);
    note(cloud ? "Cloud request sent." : "Download prepared.");
  }
  async function scan(e) {
    await R.lib("jsQR.js");
    const c = await R.raster(await R.scene(doc, side, record()), 0, 300),
      pixels = c.getContext("2d").getImageData(0, 0, c.width, c.height);
    // Inspect the actual composited pixels around this QR first. Nearby text and
    // additional codes can otherwise cause the locator to pick the wrong region.
    const theta = (e.angle * Math.PI) / 180,
      uw = c.width / doc.w,
      uh = c.height / doc.h;
    const rx = (Math.abs(e.w * Math.cos(theta)) + Math.abs(e.h * Math.sin(theta))) / 2;
    const ry = (Math.abs(e.h * Math.cos(theta)) + Math.abs(e.w * Math.sin(theta))) / 2;
    const x = Math.max(0, Math.floor((e.x - rx) * uw)),
      y = Math.max(0, Math.floor((e.y - ry) * uh));
    const w = Math.min(c.width, Math.ceil((e.x + rx) * uw)) - x,
      h = Math.min(c.height, Math.ceil((e.y + ry) * uh)) - y;
    let code = null;
    if (w > 8 && h > 8) {
      const crop = c.getContext("2d").getImageData(x, y, w, h);
      code = jsQR(crop.data, w, h);
      if (!code && layers().filter((t) => t.type === "qr" && !t.hidden).length === 1)
        code = jsQR(pixels.data, c.width, c.height);
    }
    note(
      code?.data === R.payload(e, record())
        ? "QR verified on this side at 300 dpi."
        : "Could not verify selected QR. Enlarge it, check contrast and isolate other codes.",
    );
  }
  async function importPhoto(file, mode = "upload", offset = 0) {
    if (file.size > 20000000) throw Error("Use an image smaller than 20 MB");
    const url = URL.createObjectURL(file);
    try {
      const im = await R.image(url),
        s = Math.min(1, 1800 / Math.max(im.width, im.height));
      if (!im.width || !im.height || Math.min(im.width, im.height) * s < 1)
        throw Error("Check the image dimensions.");
      const c = R.canvas(im.width * s, im.height * s);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      const k = 0.55 * Math.min(doc.w / c.width, doc.h / c.height);
      const props = {
        src: file.type === "image/jpeg" ? c.toDataURL("image/jpeg", 0.94) : c.toDataURL(),
        pw: c.width,
        ph: c.height,
        focusX: 0.5,
        focusY: 0.5,
        zoom: 1,
      };
      if (mode === "replacePhoto") {
        const e = selectedImage();
        checkpoint();
        delete e.asset;
        delete e.sampleId;
        Object.assign(e, props, { profile: true });
        refresh(false);
      } else if (mode === "background") {
        checkpoint();
        setBackground(props);
        refresh();
        note("Background locked. Edit it in Layers.");
      } else
        add("image", "Image", {
          ...props,
          w: c.width * k,
          h: c.height * k,
          x: doc.w * 0.5 + (offset % 4) * 2,
          y: doc.h * 0.5 + (offset % 4) * 2,
        });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function selectedImage() {
    const e = current();
    if (e?.type !== "image" || e.locked) throw Error("Select an unlocked image first.");
    return e;
  }
  async function processImage(mode) {
    const e = selectedImage();
    if (R.missingPortrait(e, record())) throw Error("Replace the hidden sample with your own photo first.");
    const im = await R.source(e),
      w = im.width,
      h = im.height;
    if (mode === "extract") {
      const c = R.canvas(90, 90),
        ctx = c.getContext("2d");
      ctx.drawImage(im, 0, 0, 90, 90);
      const d = ctx.getImageData(0, 0, 90, 90).data,
        bins = new Map();
      for (let i = 0; i < d.length; i += 4)
        if (d[i + 3] > 120) {
          const key = (d[i] >> 5) * 64 + (d[i + 1] >> 5) * 8 + (d[i + 2] >> 5);
          const b = bins.get(key) || [0, 0, 0, 0];
          for (let j = 0; j < 3; j++) b[j] += d[i + j];
          b[3]++;
          bins.set(key, b);
        }
      const sw = [...bins.values()]
        .sort((a, b) => b[3] - a[3])
        .slice(0, 6)
        .map(
          (b) =>
            "#" +
            b
              .slice(0, 3)
              .map((n) =>
                Math.round(n / b[3])
                  .toString(16)
                  .padStart(2, "0"),
              )
              .join(""),
        );
      $("swatches").innerHTML =
        "<p>Apply to paper</p>" +
        sw.map((hex) => btn("brand:" + hex, `<span style="background:${hex}"></span>${hex}`)).join("");
      return;
    }
    if (mode === "crop") {
      dialog(
        "Crop image",
        `<img class="sample" src="${im.src}" alt="Current image"><div class="duo">${["Left", "Right", "Top", "Bottom"].map((k) => input(k, k + " (%)", 0, "number", 'min="0" max="95"')).join("")}</div>${btn("applycrop", "Apply crop", "primary")}`,
      );
      return;
    }
    let c;
    if (mode === "applycrop") {
      const [a, b, t, u] = ["Left", "Right", "Top", "Bottom"].map((k) => clamp(+val(k) / 100, 0, 0.95));
      if (a + b >= 1 || t + u >= 1) throw Error("Leave some image area on each axis.");
      c = R.canvas(Math.max(1, w * (1 - a - b)), Math.max(1, h * (1 - t - u)));
      c.getContext("2d").drawImage(im, -a * w, -t * h);
      $("dialog").close();
    } else {
      const model = val("model"),
        n = model === "modnet" ? 512 : 320,
        small = R.canvas(n, n),
        ctx = small.getContext("2d");
      ctx.drawImage(im, 0, 0, n, n);
      const url = URL.createObjectURL(
        new Blob([`(${window.photoZoneInference.toString()})();`], { type: "text/javascript" }),
      );
      const worker = new Worker(url);
      let timeout;
      try {
        const result = await new Promise((ok, no) => {
          timeout = setTimeout(() => no(Error("AI timed out. Check your connection.")), 120000);
          worker.onmessage = ({ data }) => {
            if (data.status) note(data.status);
            else if (data.mask) ok(data);
            else no(Error(data.error || "No subject found"));
          };
          worker.onerror = () => no(Error("AI unavailable in this browser"));
          worker.postMessage({
            base: root + "vendor/",
            pixels: ctx.getImageData(0, 0, n, n).data,
            w: n,
            h: n,
            model,
          });
        });
        const mask = R.canvas(result.w, result.h),
          m = mask.getContext("2d"),
          alpha = m.createImageData(result.w, result.h);
        result.mask.forEach((v, i) => (alpha.data[4 * i + 3] = v));
        m.putImageData(alpha, 0, 0);
        c = R.canvas(w, h);
        const out = c.getContext("2d");
        out.drawImage(im, 0, 0);
        out.globalCompositeOperation = "destination-in";
        out.drawImage(mask, 0, 0, w, h);
      } finally {
        clearTimeout(timeout);
        worker.terminate();
        URL.revokeObjectURL(url);
      }
    }
    checkpoint();
    if (e.asset != null) e.sampleId = e.asset;
    delete e.asset;
    e.src = c.toDataURL();
    e.w *= c.width / w;
    e.h *= c.height / h;
    e.pw = c.width;
    e.ph = c.height;
    refresh(false);
    note("Image updated. Undo to restore.");
  }
  function validate(d) {
    const num = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
    const row = (r) => fields.every((k) => typeof r[k] === "string" && r[k].length <= 180);
    const color = (s) => typeof s === "string" && /^#[\da-f]{6}$/i.test(s);
    const id = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
    const legacyNames = [
      "Mira Ellis",
      "Alex Morgan",
      "Nadia Khan",
      "Lena Rivers",
      "Sara Chen",
      "Daniel West",
    ];
    if (
      id(d.id, 2000000) &&
      d.record?.email === "hello@example.com" &&
      d.record.name === legacyNames[L.tuple(d.id)[1] % 6] &&
      Array.isArray(d.faces) &&
      d.faces.some(
        (f) =>
          Array.isArray(f.layers) &&
          f.layers.some((e) => e.type === "image" && id(e.asset, 12) && !e.portraitVersion),
      )
    ) {
      d.record.name = L.sample(d.id).name;
    }
    function layer(e) {
      if (
        !["image", "text", "qr", "rect", "art", "ellipse", "polygon"].includes(e.type) ||
        !color(e.fill) ||
        typeof e.name !== "string" ||
        !num(e.opacity, 0, 1) ||
        !num(e.angle, -36000, 36000) ||
        ![e.w, e.h].every((v) => num(v, 0.001, 5000)) ||
        ![e.x, e.y].every((v) => num(v, -5000, 5000)) ||
        !num(e.weight ?? 1, 0.01, 100) ||
        !num(e.tracking ?? 0, -50, 300) ||
        !num(e.focusX ?? 0.5, 0, 1) ||
        !num(e.focusY ?? 0.5, 0, 1) ||
        !num(e.zoom ?? 1, 1, 4)
      )
        return false;
      if (e.type === "image" && e.asset != null) {
        if (!e.portraitVersion && id(e.asset, 12)) {
          const match = L.portraits.findIndex((p) => p.name === d.record.name);
          Object.assign(e, profile(match < 0 ? e.asset % 2 : match));
        }
        return id(e.asset, L.photos.length) && !e.src;
      }
      if (e.type === "image")
        return (
          typeof e.src === "string" &&
          /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(e.src) &&
          num(e.pw, 1, 1800) &&
          num(e.ph, 1, 1800)
        );
      if (e.type === "art") return id(e.art, L.elements);
      if (e.type === "polygon") return id(e.sides, 49) && e.sides >= 3;
      if (e.type === "text")
        return fontMap.has(e.font) && typeof e.value === "string" && e.value.length <= 250;
      if (e.type === "qr")
        return (
          ["L", "M", "Q", "H"].includes(e.level) &&
          typeof e.value === "string" &&
          e.value.length <= 650 &&
          !!R.qr(e, d.record)
        );
      return true;
    }
    if (
      !id(d.id, L.count) ||
      !id(d.p, L.palettes.length) ||
      !num(d.w, 20, 180) ||
      !num(d.h, 20, 180) ||
      !row(d.record) ||
      !Array.isArray(d.team) ||
      d.team.length > 100 ||
      !d.team.every(row) ||
      !Array.isArray(d.faces) ||
      d.faces.length !== 2 ||
      !d.faces.every(
        (f) => color(f.bg) && Array.isArray(f.layers) && f.layers.length <= 150 && f.layers.every(layer),
      )
    )
      throw Error("Invalid card file");
    return d;
  }
  async function csv(file) {
    if (file.size > 1000000) throw Error("Choose a CSV under 1 MB.");
    await R.lib("papaparse.min.js");
    const result = Papa.parse(await file.text(), {
      header: true,
      transformHeader: (s) => s.trim().toLowerCase(),
      skipEmptyLines: "greedy",
    });
    if (
      !result.meta.fields?.some((k) => fields.includes(k)) ||
      result.errors.length ||
      !result.data.length ||
      result.data.length > 100
    )
      throw Error("Check column names, row lengths and the 100-contact limit.");
    checkpoint();
    doc.team = result.data.map((row) =>
      Object.fromEntries(fields.map((k) => [k, (row[k] ?? doc.record[k]).trim().slice(0, 180)])),
    );
    teamIndex = 0;
    refresh();
    note("Previewing team member 1");
  }

  function changeSize(w, h) {
    if (!(w >= 20 && w <= 180 && h >= 20 && h <= 180)) throw Error("Enter 20–180 mm for each edge.");
    checkpoint();
    const sx = w / doc.w,
      sy = h / doc.h;
    for (const f of doc.faces)
      for (const e of f.layers) {
        e.x *= sx;
        e.y *= sy;
        if (e.background) {
          e.w = w + 6.4;
          e.h = h + 6.4;
          e.x = w / 2;
          e.y = h / 2;
        } else if (["qr", "art", "ellipse"].includes(e.type) || (e.type === "image" && e.round)) {
          e.w *= Math.min(sx, sy);
          e.h *= Math.min(sx, sy);
        } else {
          e.w *= sx;
          e.h *= sy;
        }
      }
    doc.w = w;
    doc.h = h;
    zoom = 1;
    refresh(false);
    note("Resized both sides. Select a template to reflow its layout.");
  }

  function beginBox(ev) {
    const r = $("paper").getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
    ev.preventDefault();
    const shape = document.createElement("div");
    shape.className = "box-select";
    $("paper").append(shape);
    const x = ev.clientX - r.x,
      y = ev.clientY - r.y;
    const surface = $("surface");
    surface.setPointerCapture(ev.pointerId);
    const move = (e) => {
      const x2 = clamp(e.clientX - r.x, 0, r.width),
        y2 = clamp(e.clientY - r.y, 0, r.height);
      const lowX = Math.min(x, x2),
        lowY = Math.min(y, y2),
        highX = Math.max(x, x2),
        highY = Math.max(y, y2);
      Object.assign(shape.style, {
        left: lowX + "px",
        top: lowY + "px",
        width: highX - lowX + "px",
        height: highY - lowY + "px",
      });
      const selected = layers().filter(
        (t) =>
          !t.locked &&
          !t.hidden &&
          (t.x * r.width) / doc.w >= lowX &&
          (t.x * r.width) / doc.w <= highX &&
          (t.y * r.height) / doc.h >= lowY &&
          (t.y * r.height) / doc.h <= highY,
      );
      const groups = new Set(selected.map((v) => v.group).filter(Boolean));
      chosen = layers().flatMap((t, i) =>
        !t.locked && !t.hidden && (selected.includes(t) || groups.has(t.group)) ? [i] : [],
      );
      hits();
    };
    surface.addEventListener("pointermove", move);
    surface.addEventListener(
      "lostpointercapture",
      () => {
        surface.removeEventListener("pointermove", move);
        shape.remove();
        inspect();
        if (tab === "Layers") panel();
      },
      { once: true },
    );
  }

  function selectLayer(i, shift, single = false) {
    const e = layers()[i],
      ids =
        e.group && !single
          ? layers()
              .map((v, j) => (v.group === e.group ? j : -1))
              .filter((j) => j >= 0)
          : [i];
    chosen = shift
      ? chosen.includes(i)
        ? chosen.filter((x) => !ids.includes(x))
        : [...new Set([...chosen, ...ids])]
      : ids;
    lastEdit = "";
    hits();
    inspect();
    if (["Layers", "QR"].includes(tab)) panel();
  }
  function selectedAction(k) {
    const e = current(),
      all = layers(),
      items = chosen.map((i) => all[i]);
    if (!e || (k !== "lock" && items.some((t) => t.locked))) return;
    checkpoint();
    if (k === "copy") {
      if (all.length + chosen.length > 150) throw Error("Layer limit reached");
      const groupMap = new Map();
      chosen = items.map((t) => {
        if (t.group && !groupMap.has(t.group)) groupMap.set(t.group, crypto.randomUUID());
        return (
          all.push({
            ...t,
            group: groupMap.get(t.group) || null,
            background: false,
            x: t.x + 2,
            y: t.y + 2,
          }) - 1
        );
      });
    }
    if (k === "lock") {
      const locked = !items.some((t) => t.locked);
      items.forEach((t) => (t.locked = locked));
    }
    if (k === "group") {
      if (e.group && items.every((t) => t.group === e.group)) {
        const g = e.group;
        all.forEach((t) => {
          if (t.group === g) t.group = null;
        });
      } else {
        const g = Date.now();
        items.forEach((t) => (t.group = g));
      }
    }
    if (k === "case") e.upper = !e.upper;
    if (k === "outline") e.outline = !e.outline;
    if (k === "remove") {
      face().layers = all.filter((v, i) => !chosen.includes(i));
      chosen = [];
    }
    if (k === "raise" || k === "lower") {
      const delta = k === "raise" ? 1 : -1;
      for (const i of [...chosen].sort((a, b) => delta * (b - a))) {
        const j = i + delta;
        if (all[j] && !items.includes(all[j])) [all[i], all[j]] = [all[j], all[i]];
      }
      chosen = items.map((t) => all.indexOf(t));
    }
    if (k === "cx" || k === "cy") {
      const p = k[1],
        s = p === "x" ? "w" : "h",
        shift =
          (doc[s] -
            Math.min(...items.map((t) => t[p] - t[s] / 2)) -
            Math.max(...items.map((t) => t[p] + t[s] / 2))) /
          2;
      items.forEach((t) => (t[p] += shift));
    }
    for (const t of layers())
      if (t.group && !layers().some((o) => o !== t && o.group === t.group)) t.group = null;
    refresh(["Layers", "Images", "QR"].includes(tab));
  }
  function preview(i) {
    const f = scenes[i];
    $("proof").innerHTML = R.svg(f);
    $("proof").style.aspectRatio = doc.w + "/" + doc.h;
    action("proof").dataset.next = 1 - i;
    action("proof").textContent = "Show " + sides[1 - i].toLowerCase();
    $("proof").onpointermove = (ev) => {
      let b = ev.currentTarget.getBoundingClientRect();
      ev.currentTarget.style.transform = `perspective(900px) rotateY(${12 * ((ev.clientX - b.left) / b.width - 0.5)}deg) rotateX(${-12 * ((ev.clientY - b.top) / b.height - 0.5)}deg)`;
    };
    $("proof").onpointerleave = (ev) => (ev.currentTarget.style.transform = "");
  }
  async function run(cmd, shift) {
    const [k, v] = cmd.split(":"),
      i = +v,
      e = current(),
      sm = Math.min(doc.w, doc.h);
    lastEdit = "";
    switch (k) {
      case "tab":
        tab = v;
        panel();
        $("panel").classList.add("mobile-first");
        break;
      case "clear":
        chosen = [];
        refresh();
        break;
      case "undo":
        history(undo, redo);
        break;
      case "redo":
        history(redo, undo);
        break;
      case "pg":
        page += i;
        gallery(false);
        $("panel").scrollTop = 0;
        $("list").querySelector("input")?.focus({ preventScroll: true });
        break;
      case "fp":
        fontPage += i;
        fonts();
        break;
      case "ap":
        artPage += i;
        vectors();
        break;
      case "reset":
      case "match":
      case "saved":
        kind = "";
        ranks = null;
        savedOnly = k === "saved" && !savedOnly;
        query = "";
        filters = [-1, -1, -1, -1];
        page = 0;
        if (k === "match") {
          filters[0] = L.info(doc.id).l;
          filters[1] = L.info(doc.id).m;
        }
        tab = "Designs";
        panel();
        break;
      case "favorite":
        favorites = favorites.includes(doc.id)
          ? favorites.filter((x) => x !== doc.id)
          : [doc.id, ...favorites];
        try {
          localStorage.setItem(draftKey + ".stars", JSON.stringify(favorites));
        } catch {}
        refresh();
        break;
      case "palette": {
        checkpoint();
        const p = L.palettes[i],
          old = L.palettes[doc.p];
        doc.p = i;
        doc.faces.forEach((f, j) => {
          f.bg = j ? p.b : p.a;
          for (const t of f.layers)
            if (!t.locked && t.type !== "qr")
              t.fill = t.fill === old.a ? p.a : t.fill === old.b ? p.b : L.ink(f.bg);
        });
        refresh(false);
        break;
      }
      case "design":
        checkpoint();
        applyDesign(i);
        box
          .querySelectorAll(".tile")
          .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.do === "design:" + i)));
        chosen = [];
        side = 0;
        refresh(false);
        note("Both sides updated. Undo restores your design.");
        break;
      case "side":
        side = i;
        chosen = [];
        refresh();
        break;
      case "plus":
      case "minus":
      case "zoom":
        zoom = k === "zoom" ? 1 : clamp(zoom + (k === "plus" ? 0.2 : -0.2), 0.4, 4);
        fit();
        break;
      case "fit":
        box.classList.toggle("expanded");
        break;
      case "guides":
        guide = !guide;
        action(k).classList.toggle("active", guide);
        fit();
        note(guide ? "Dashed line shows a 3 mm safe area." : "Guides hidden.");
        break;
      case "flip":
        changeSize(doc.h, doc.w);
        break;
      case "dimensions":
        dialog(
          "Card dimensions",
          `<div class="duo">${input("width", "Width", doc.w, "number", 'step=".1"')}${input("height", "Height", doc.h, "number", 'step=".1"')}</div>${select("units", "Units", ["mm", "inches"], "mm")}${btn("resize", "Resize both sides", "primary")}`,
        );
        break;
      case "resize": {
        const n = val("units") === "mm" ? 1 : 25.4;
        changeSize(+val("width") * n, +val("height") * n);
        $("dialog").close();
        break;
      }
      case "project":
        dialog(
          "Project files",
          btn("save", "Download editable project", "primary") +
            btn("open", "Open project") +
            btn("blank", "Start blank") +
            btn("forget", "Delete local draft") +
            "<p>Drafts include your contacts and images. They expire after 24 hours and are removed when you next open the tool. Export a project file to keep your work.</p>",
        );
        break;
      case "forget":
        clearTimeout(timer);
        timer = null;
        await forgetDraft();
        $("saved").textContent = "Draft deleted";
        note("Next edit will start a new draft.");
        break;
      case "blank":
        checkpoint();
        doc = { ...L.template(0), record: { ...L.initial }, team: [] };
        doc.faces.forEach((f) => {
          f.layers = [];
          f.bg = "#ffffff";
        });
        side = 0;
        chosen = [];
        teamIndex = -1;
        refresh();
        $("dialog").close();
        break;
      case "save":
        download(new Blob([JSON.stringify(doc)], { type: "application/json" }), "business-card.json");
        break;
      case "open":
        choose(".json", async (file) => {
          if (file.size > 35000000) throw Error("Project exceeds 35 MB");
          const next = validate(JSON.parse(await file.text()));
          checkpoint();
          doc = next;
          teamIndex = -1;
          side = 0;
          chosen = [];
          $("dialog").close();
          refresh();
        });
        break;
      case "text":
      case "font":
        if (k === "font" && e?.type === "text" && !e.locked) {
          checkpoint();
          for (const id of chosen) {
            const t = layers()[id];
            if (t.type === "text" && !t.locked) t.font = v;
          }
          refresh(false);
          fonts();
        } else
          add("text", "Text", {
            value: "Your text",
            font: v || "dm-sans",
            w: doc.w * 0.55,
            h: doc.h * 0.1,
            align: "center",
          });
        break;
      case "shape":
        if (v === "Star") add("polygon", "Star", { sides: 10, star: true });
        else if (v === "Circle") add("ellipse", v);
        else if (["Triangle", "Hexagon"].includes(v)) add("polygon", v, { sides: v === "Triangle" ? 3 : 6 });
        else add("rect", v, { w: sm * 0.58, h: v === "Line" ? 0.45 : sm * 0.3 });
        break;
      case "art":
        add("art", L.motifs[artGroup], {
          art: i,
          outline: [0, 3, 5, 8, 10, 13, 15, 18, 23].includes(artGroup),
          weight: 1.3,
        });
        break;
      case "fitqr": {
        const props = {
          value: val("qrvalue"),
          vcard: val("qrtype") === "Contact vCard",
          level: val("level"),
        };
        R.qr(props, record());
        const back = doc.faces[1].layers;
        if (
          back.some((t) => t.locked && !t.background) ||
          back.filter((e) => !e.background).length !== 9 ||
          !fields.slice(0, 7).every((key) => back.some((t) => t.name === key && t.type === "text"))
        )
          throw Error("This needs an intact template back. Use Add QR for custom designs.");
        checkpoint();
        side = 1;
        const tall = doc.h >= doc.w;
        const width = tall ? 0.86 : 0.49;
        const seq = ["company", "name", "role", "phone", "email", "website", "address"];
        for (const t of back) {
          if (t.background) continue;
          const j = seq.indexOf(t.name);
          if (j < 0) {
            t.hidden = true;
            continue;
          }
          const pos = tall ? [8, 16, 22, 29, 34, 39, 44] : [13, 31, 42, 57, 66, 75, 84];
          Object.assign(t, {
            x: (0.07 + width / 2) * doc.w,
            y: (doc.h * pos[j]) / 100,
            w: width * doc.w,
            h:
              doc.h *
              (tall
                ? [0.046, 0.066, 0.035, 0.031, 0.031, 0.031, 0.031]
                : [0.08, 0.115, 0.05, 0.05, 0.05, 0.05, 0.05])[j],
            angle: 0,
            align: "left",
          });
        }
        const span = Math.min(doc.w * (tall ? 0.76 : 0.34), doc.h * (tall ? 0.42 : 0.8));
        back.push({
          ...props,
          name: "QR code",
          type: "qr",
          fill: "#111820",
          angle: 0,
          opacity: 1,
          w: span,
          h: span,
          x: doc.w * (tall ? 0.5 : 0.76),
          y: doc.h * (tall ? 0.7 : 0.5),
        });
        chosen = [back.length - 1];
        refresh();
        note("Back arranged. Use Check scan before printing.");
        break;
      }
      case "qr":
      case "replace": {
        const props = {
          value: val("qrvalue"),
          vcard: val("qrtype") === "Contact vCard",
          level: val("level"),
        };
        R.qr(props, record());
        if (k === "replace" && e?.type === "qr" && !e.locked) {
          checkpoint();
          Object.assign(e, props);
          refresh();
        } else if (k === "qr") {
          add("qr", "QR code", { ...props, fill: "#111820", w: sm * 0.53, h: sm * 0.53 });
          panel();
        }
        break;
      }
      case "test":
        if (e?.type === "qr") await scan(e);
        break;
      case "upload":
      case "background":
      case "replacePhoto":
        choose(
          "image/*",
          async (files) => {
            if (k === "replacePhoto" && files.length !== 1) throw Error("Choose one replacement photo.");
            if (files.length > 12) throw Error("Choose up to 12 images.");
            for (const [j, file] of files.entries()) await importPhoto(file, k, j);
          },
          k !== "replacePhoto",
        );
        break;
      case "stock": {
        if (teamIndex >= 0) throw Error("Choose the main contact before adding a sample portrait.");
        const props = profile(i),
          mode = val("stockMode");
        const target = mode === "Replace selected" ? selectedImage() : null;
        if (
          !L.portraits.some((p) => p.name === doc.record.name) &&
          !confirm("Change the contact name to " + L.portraits[i].name + " and use their portrait?")
        )
          return;
        if (mode === "New layer") add("image", "Photograph", props);
        else {
          checkpoint();
          if (mode === "Background") setBackground(props);
          else {
            delete target.sampleId;
            delete target.src;
            delete target.pw;
            delete target.ph;
            Object.assign(target, props);
          }
        }
        doc.record.name = L.portraits[i].name;
        syncPortraits();
        refresh();
        break;
      }
      case "editBg": {
        const n = layers().findIndex((t) => t.background);
        if (n < 0) return;
        checkpoint();
        layers()[n].locked = false;
        chosen = [n];
        refresh(false);
        note("Set the crop and lock the background again when finished.");
        break;
      }
      case "removeBg":
        checkpoint();
        face().layers = layers().filter((t) => !t.background);
        chosen = [];
        refresh();
        break;
      case "round":
        if (!e.locked) {
          checkpoint();
          e.round = !e.round;
          refresh(false);
        }
        break;
      case "semantic":
      case "compose":
      case "composeAI":
        await searchWithAI(k);
        break;
      case "recipes":
        recipeDialog();
        break;
      case "shuffle":
        seed = crypto.getRandomValues(new Uint32Array(1))[0];
        ranks = null;
        page = 0;
        gallery();
        break;
      case "align":
      case "space":
        alignItems(k, v);
        break;
      case "crop":
      case "applycrop":
      case "extract":
      case "cut":
        await processImage(k);
        break;
      case "brand":
        checkpoint();
        face().bg = v;
        refresh(false);
        break;
      case "vcf":
        download(new Blob([R.vcard(record())], { type: "text/vcard" }), "contact.vcf");
        break;
      case "csv":
        choose(".csv", csv);
        break;
      case "sample":
        download(
          new Blob([fields.join(",") + "\r\n" + fields.map((k) => `"${L.initial[k]}"`).join(",") + "\r\n"], {
            type: "text/csv",
          }),
          "team.csv",
        );
        break;
      case "clearteam":
        checkpoint();
        doc.team = [];
        teamIndex = -1;
        refresh();
        break;
      case "layer":
        selectLayer(i, shift || multi);
        break;
      case "whole":
        selectLayer(chosen.at(-1), false);
        break;
      case "multi":
        multi = !multi;
        panel();
        break;
      case "all":
        chosen = layers()
          .map((t, j) => (t.locked || t.hidden ? -1 : j))
          .filter((j) => j >= 0);
        refresh();
        break;
      case "hide":
      case "pin": {
        checkpoint();
        let prop = k === "hide" ? "hidden" : "locked";
        layers()[i][prop] = !layers()[i][prop];
        chosen = [];
        refresh();
        break;
      }
      case "preview":
        await paint();
        dialog("Card preview", '<div id="bc-proof"></div>' + btn("proof", "Flip card"));
        preview(side);
        break;
      case "proof":
        preview(+action(k).dataset.next);
        break;
      case "checks":
        await paint();
        dialog(
          "Print check",
          scenes
            .map(
              (s, j) =>
                `<h3>${sides[j]}</h3><p>${s.warnings.map(esc).join("<br>") || "No automated warnings."}</p>`,
            )
            .join("") +
            "<p>Check spelling, overlaps, QR readability and your printer’s bleed requirements manually.</p>",
        );
        break;
      case "export":
        exportDialog();
        break;
      case "close":
        $("dialog").close();
        break;
      case "download":
      case "cloud":
        await output(k === "cloud");
        break;
      default:
        selectedAction(k);
    }
  }

  box.addEventListener("input", (ev) => {
    const el = ev.target,
      key = el.dataset.key,
      v = el.value;
    if (!key || working) return;
    if (key === "bundle" && +v >= 0) {
      const [, brief, service, color, type] = bundles[+v];
      const fill = (k, x) => (box.querySelector('[data-key="' + k + '"]').value = x);
      fill("brief", brief);
      fill("recipeService", service);
      fill("recipeColor", color);
      fill("recipeType", type);
      fill("recipeStyle", "portrait");
      return;
    }
    if (key === "bgAlpha") {
      const bg = layers().find((t) => t.background);
      if (bg) {
        checkpoint(key);
        bg.opacity = +v;
        paint().catch(fail);
      }
      return;
    }
    if (key === "profileName") {
      if (v !== "" && teamIndex < 0) {
        checkpoint();
        doc.record.name = L.portraits[+v].name;
        syncPortraits();
        refresh();
      }
      return;
    }
    if (key === "service") {
      if (+v >= 0) {
        checkpoint();
        const [tagline, role] = L.services[+v];
        Object.assign(record(), { company: "PhotoZone", role, tagline });
        refresh();
      }
      return;
    }
    if (key === "memberLayer") {
      if (+v >= 0) selectLayer(+v, false, true);
      return;
    }
    if (key === "size") {
      if (L.sizes[v]) changeSize(...L.sizes[v]);
      else run("dimensions");
    } else if (key === "kind" || key === "query" || key.startsWith("filter")) {
      ranks = null;
      if (key === "kind") kind = v;
      else if (key === "query") query = v;
      else filters[+key.at(-1)] = +v;
      page = 0;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => gallery(), 115);
    } else if (key === "fq" || key === "category" || key === "fontStyle") {
      if (key === "fq") fontQuery = v;
      else if (key === "fontStyle") fontStyle = v;
      else category = v;
      fontPage = 0;
      fonts();
    } else if (key === "motif") {
      artGroup = +v;
      artPage = 0;
      vectors();
    } else if (key === "field" && fields.includes(v)) {
      add("text", v, {
        value: `{{${v}}}`,
        font: "dm-sans",
        align: "center",
        w: doc.w * 0.5,
        h: doc.h * 0.07,
      });
      el.selectedIndex = 0;
    } else if (key === "member") {
      teamIndex = +v;
      refresh();
    } else if (key === "fmt") {
      $("pdf").hidden = v !== "PDF";
      box.querySelector("[data-key=dpi]").disabled = ["PDF", "SVG"].includes(v);
    } else if (key === "units") {
      for (const k of ["width", "height"]) {
        const item = box.querySelector(`[data-key=${k}]`);
        item.value = +(+item.value * (v === "mm" ? 25.4 : 1 / 25.4)).toFixed(4);
      }
    } else if (key === "bg" || key.includes(".")) {
      if (el.type === "number" && v === "") return;
      checkpoint(key);
      const prop = key.split(".")[1];
      if (key === "bg") face().bg = v;
      else if (key.startsWith("record.")) {
        record()[prop] = v;
        if (prop === "name") syncPortraits();
      } else
        for (const j of chosen) {
          const e = layers()[j];
          if (e.locked) continue;
          let next = ["number", "range"].includes(el.type) ? +v : v;
          if (prop === "w" || prop === "h") {
            next = clamp(next, 0.05, 500);
            if (e.type === "qr") {
              e.w = e.h = next;
              box.querySelector('[data-key="e.' + (prop === "w" ? "h" : "w") + '"]').value = next;
            }
          }
          if (prop === "x" || prop === "y") next = clamp(next, -500, 500);
          if (prop === "angle") next = clamp(next, -360, 360);
          if (prop === "weight") next = clamp(next, 0.05, 10);
          e[prop] = next;
        }
      paint().catch(fail);
    }
  });
  box.addEventListener("change", (ev) => {
    lastEdit = "";
    const pg = ev.target.dataset.page;
    if (pg) {
      const v = clamp(Math.floor(+ev.target.value), 1, +ev.target.max) - 1;
      if (pg === "pg") {
        page = v;
        gallery(false);
        $("panel").scrollTop = 0;
      }
      if (pg === "fp") {
        fontPage = v;
        fonts();
      }
      if (pg === "ap") {
        artPage = v;
        vectors();
      }
    }
    if (ev.target.type === "number" && ev.target.closest("#bc-inspect") && current()) {
      const prop = ev.target.dataset.key.split(".")[1];
      ev.target.value = +current()[prop].toFixed(2);
    }
  });
  box.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-do]");
    if (!b || working || drag) return;
    try {
      working = true;
      await run(b.dataset.do, ev.shiftKey);
    } catch (err) {
      fail(err);
    } finally {
      working = false;
    }
  });
  $("dialog").addEventListener("click", (ev) => {
    if (ev.target === $("dialog") && !working) {
      let b = ev.target.getBoundingClientRect();
      if (ev.clientX < b.left || ev.clientX > b.right || ev.clientY < b.top || ev.clientY > b.bottom)
        $("dialog").close();
    }
  });
  $("surface").addEventListener("pointerdown", (ev) => {
    if (ev.button || working) return;
    const hit = ev.target.closest("[data-hit]");
    if (ev.ctrlKey || ev.metaKey || (!hit && ev.target.closest("#bc-paper"))) {
      if (!ev.shiftKey) {
        chosen = [];
        hits();
        inspect();
      }
      beginBox(ev);
      return;
    }
    if (!hit) {
      chosen = [];
      refresh(tab === "Layers" || tab === "QR");
      return;
    }
    ev.preventDefault();
    box.focus({ preventScroll: true });
    const id = +hit.dataset.hit;
    if (ev.altKey || ev.shiftKey || (multi && tab === "Layers") || !chosen.includes(id))
      selectLayer(id, ev.shiftKey || (multi && tab === "Layers"), ev.altKey);
    if ((multi && tab === "Layers") || ev.shiftKey || chosen.some((i) => layers()[i].locked)) return;
    const b = $("paper").getBoundingClientRect(),
      scale = doc.w / b.width,
      e = layers()[id];
    $("surface").setPointerCapture(ev.pointerId);
    drag = {
      x: ev.clientX,
      y: ev.clientY,
      mode: ev.target.dataset.handle,
      cx: b.left + e.x / scale,
      cy: b.top + e.y / scale,
      anchor: e,
      scale,
      items: chosen.map((i) => [layers()[i], { ...layers()[i] }]),
    };
  });
  $("surface").addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const d = drag,
      dx = (ev.clientX - d.x) * d.scale,
      dy = (ev.clientY - d.y) * d.scale;
    if (!d.started) {
      if (Math.abs(dx) + Math.abs(dy) < 0.14) return;
      checkpoint();
      d.started = true;
    }
    const angle = Math.atan2(ev.clientY - d.cy, ev.clientX - d.cx) - Math.atan2(d.y - d.cy, d.x - d.cx);
    const factor = clamp(
      Math.hypot(ev.clientX - d.cx, ev.clientY - d.cy) / Math.max(1, Math.hypot(d.x - d.cx, d.y - d.cy)),
      Math.max(...d.items.map(([, t]) => 0.01 / Math.min(t.w, t.h))),
      Math.min(...d.items.map(([, t]) => 500 / Math.max(t.w, t.h))),
    );
    const a = d.items.find(([e]) => e === d.anchor)[1];
    let x = dx,
      y = dy;
    if (!ev.altKey) {
      if (Math.abs(a.x + dx - doc.w / 2) < 0.6) x = doc.w / 2 - a.x;
      if (Math.abs(a.y + dy - doc.h / 2) < 0.6) y = doc.h / 2 - a.y;
    }
    for (const [e, t] of d.items) {
      if (d.mode === "scale") {
        e.w = t.w * factor;
        e.h = t.h * factor;
        e.x = a.x + (t.x - a.x) * factor;
        e.y = a.y + (t.y - a.y) * factor;
      } else if (d.mode === "turn") {
        const step = ev.shiftKey ? 15 : 1,
          delta = Math.round((angle * 180) / Math.PI / step) * step,
          r = (delta * Math.PI) / 180;
        e.angle = (t.angle + delta) % 360;
        e.x = a.x + (t.x - a.x) * Math.cos(r) - (t.y - a.y) * Math.sin(r);
        e.y = a.y + (t.y - a.y) * Math.cos(r) + (t.x - a.x) * Math.sin(r);
      } else {
        e.x = t.x + x;
        e.y = t.y + y;
      }
    }
    if (!d.frame)
      d.frame = requestAnimationFrame(() => {
        d.frame = null;
        paint().catch(fail);
      });
  });
  $("surface").addEventListener("lostpointercapture", () => {
    if (drag?.started) {
      persist();
      inspect();
    }
    drag = null;
  });
  $("surface").addEventListener(
    "wheel",
    (ev) => {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      zoom = clamp(zoom - ev.deltaY * 0.002, 0.4, 4);
      fit();
    },
    { passive: false },
  );
  box.addEventListener("keydown", (ev) => {
    if (working || drag || $("dialog").open || ev.target.matches("select,input,textarea")) return;
    if (ev.target.matches(".tile")) {
      const tiles = [...$("list").querySelectorAll(".tile")],
        index = tiles.indexOf(ev.target);
      const columns = tiles.filter((t) => t.offsetTop === tiles[0].offsetTop).length;
      const next = {
        ArrowDown: index + columns,
        ArrowUp: index - columns,
        ArrowLeft: index - 1,
        ArrowRight: index + 1,
        Home: 0,
        End: tiles.length - 1,
      }[ev.key];
      if (next !== undefined) {
        ev.preventDefault();
        tiles[clamp(next, 0, tiles.length - 1)].focus();
      }
      return;
    }
    const mod = ev.ctrlKey || ev.metaKey,
      k = ev.key.toLowerCase();
    if (k === "escape" && box.classList.contains("expanded")) {
      box.classList.remove("expanded");
      return;
    }
    if (ev.target.dataset.hit && ["enter", " "].includes(k)) {
      ev.preventDefault();
      selectLayer(+ev.target.dataset.hit, ev.shiftKey);
      return;
    }
    if (mod && k === "g") {
      ev.preventDefault();
      if (chosen.length > 1 || current()?.group) selectedAction("group");
      return;
    }
    if (mod && ["z", "y", "d", "a"].includes(k)) {
      ev.preventDefault();
      run(k === "d" ? "copy" : k === "a" ? "all" : k === "y" || ev.shiftKey ? "redo" : "undo").catch(fail);
    } else if (k === "escape") run("clear");
    else if (chosen.length && ["delete", "backspace"].includes(k)) {
      ev.preventDefault();
      selectedAction("remove");
    } else if (chosen.length && k.startsWith("arrow") && !chosen.some((i) => layers()[i].locked)) {
      ev.preventDefault();
      checkpoint();
      const d = (ev.shiftKey ? 1 : 0.1) * (["arrowup", "arrowleft"].includes(k) ? -1 : 1);
      for (const i of chosen) layers()[i][["arrowup", "arrowdown"].includes(k) ? "y" : "x"] += d;
      refresh(false);
    }
  });
  new ResizeObserver(fit).observe($("surface"));
  addEventListener("pagehide", () => {
    if (timer) save();
  });
  async function start() {
    box.tabIndex = -1;
    box.querySelector("[data-key=size]").setAttribute("aria-label", "Card size");
    fontList = await fetch(root + "fonts/catalog.json?v=4").then((r) => r.json());
    fontMap = new Map(fontList.map((row) => [row[0], row]));
    let status = "Ready · edit your details in Contact";
    try {
      let saved = JSON.parse(localStorage.getItem(draftKey));
      if (saved?.large && !fromGallery) saved = await stored("get");
      if (saved && saved.expires <= Date.now()) {
        await forgetDraft();
        saved = null;
      }
      if (fromGallery) {
        status = "Template opened. Your existing draft stays until you edit.";
        const url = new URL(location.href);
        url.searchParams.delete("design");
        url.searchParams.delete("size");
        window.history.replaceState(null, "", url);
      } else if (saved?.expires > Date.now()) {
        doc = validate(saved.doc);
        if (
          doc.record.company === "Forma" &&
          doc.record.email === "alex@forma.example" &&
          doc.record.website === "forma.example"
        ) {
          Object.assign(doc.record, {
            company: L.initial.company,
            website: L.initial.website,
            email: L.initial.email,
            tagline: L.initial.tagline,
          });
        }
        status = "Local draft restored";
      } else if (saved) await forgetDraft();
      favorites = (JSON.parse(localStorage.getItem(draftKey + ".stars")) || []).filter(
        (n) => Number.isInteger(n) && n >= 0 && n < L.count,
      );
    } catch {
      status = "Local draft unavailable. Use File to save your work.";
    }
    note(status);
    refresh();
  }
  start().catch(fail);
})();
