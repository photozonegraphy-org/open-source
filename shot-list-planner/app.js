"use strict";
(() => {
  const B = ShotPlan,
    $ = (id) => document.getElementById("sp-" + id),
    lm = document.getElementById("lm");
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function say(text = "", error = false) {
    $("notice").textContent = "";
    $("status").textContent = text;
    $("status").classList.toggle("error", error);
  }
  const duration = (n) => (n < 60 ? n + " min" : Math.floor(n / 60) + " h " + (n % 60) + " min");
  let p = B.plan("Portrait session"),
    active = 0,
    field = false,
    dirty = false,
    busy = false;
  let past = [],
    future = [],
    editing = null;
  const current = () => p.items[active];
  const snapshot = () => ({ p: { ...p, items: p.items.map((r) => ({ ...r })) }, active });
  function remember() {
    past.push(snapshot());
    if (past.length > 40) past.shift();
    future = [];
    dirty = true;
    say();
  }
  function resetFilter() {
    $("query").value = "";
    $("filter").value = "all";
  }
  function narrow() {
    return matchMedia("(max-width:950px)").matches;
  }
  function scrollList() {
    const chosen = $("rows").querySelector(".current");
    if (chosen) {
      const box = $("rows"),
        delta = chosen.getBoundingClientRect().top - box.getBoundingClientRect().top;
      if (delta < 0 || delta + chosen.offsetHeight > box.clientHeight) box.scrollTop += delta;
    }
  }
  function focusShot() {
    scrollList();
    if (narrow()) $("side").scrollIntoView({ block: "start" });
  }
  function update(fn, reveal = false) {
    remember();
    fn();
    if (reveal) resetFilter();
    render();
    if (reveal) focusShot();
  }
  function travel(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    const saved = from.pop();
    p = saved.p;
    active = saved.active;
    dirty = true;
    say();
    resetFilter();
    render();
    scrollList();
  }
  function checkbox(r) {
    const x = el("input");
    x.type = "checkbox";
    x.checked = r.done;
    x.setAttribute("aria-label", "Complete " + (r.title || "entry " + (r.i + 1)));
    x.onchange = () => {
      const box = $("rows"),
        top = box.scrollTop;
      update(() => (p.items[r.i].done = x.checked));
      box.scrollTop = top;
      const list = [...box.querySelectorAll("input")];
      const next = list.find((c) => +c.closest("article").dataset.index >= r.i) || list.at(-1);
      if (next) next.focus({ preventScroll: true });
    };
    return x;
  }
  function view(ref) {
    $("large").src = ref;
    $("view").showModal();
  }
  function row(r) {
    const entry = el(
      "article",
      null,
      "sp-entry" + (r.i === active && !field ? " current" : "") + (r.done ? " finished" : ""),
    );
    entry.dataset.index = r.i;
    const btn = el("button", null, "sp-select");
    const time = el("span", null, "sp-time");
    time.append(el("b", r.start), el("small", r.minutes + " min"));
    const title = el("span", null, "sp-info");
    title.append(
      el("strong", r.title || "Untitled shot"),
      el("small", [r.location, r.type, r.lens].filter(Boolean).join("  ·  ")),
    );
    if (field && r.notes) title.append(el("span", r.notes, "sp-note"));
    btn.append(time, title);
    if (r.must) btn.append(el("span", "Must have", "sp-badge"));
    btn.onclick = () => {
      if (field) {
        entry.querySelector("input").click();
        return;
      }
      active = r.i;
      render();
      focusShot();
    };
    entry.append(checkbox(r), btn);
    if (r.ref) {
      const zoom = el("button", null, "sp-thumb"),
        img = el("img");
      img.src = r.ref;
      img.alt = "View reference for " + (r.title || "shot");
      img.loading = "lazy";
      zoom.append(img);
      zoom.onclick = () => view(r.ref);
      entry.append(zoom);
    }
    return entry;
  }
  function list() {
    const s = B.schedule(p),
      n = p.items.length;
    $("time").textContent = p.start + " – " + s.end;
    $("left").textContent = duration(s.remaining);
    $("count").textContent = s.done + " / " + n;
    $("must").textContent = s.left + " of " + s.must;
    $("progress").max = n || 1;
    $("progress").value = s.done;
    const rows = B.visible(s.rows, $("filter").value, $("query").value);
    $("rows").replaceChildren(...rows.map(row));
    if (!rows.length) {
      const message = el(
        "div",
        n ? "No matches for this view." : "Your shot list is empty. Add a shot or paste a list to begin.",
        "sp-message",
      );
      if (n) {
        const btn = el("button", "Show all");
        btn.onclick = () => {
          resetFilter();
          list();
        };
        message.append(btn);
      }
      $("rows").append(message);
    }
    $("showing").textContent = rows.length + " of " + n + " entries · " + duration(s.duration);
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    $("add").disabled = $("duplicate").disabled = $("bulk").disabled = n >= 300;
    $("up").disabled = active <= 0;
    $("down").disabled = active >= n - 1;
    $("clear").disabled = !s.done;
    $("print").disabled = $("csv").disabled = !n;
    $("field").disabled = !n && !field;
  }
  const meta = ["name", "crew", "date", "start"],
    details = ["title", "location", "type", "minutes", "lens", "notes"];
  function render() {
    editing = null;
    lm.classList.toggle("sp-field", field);
    $("field").setAttribute("aria-pressed", field);
    $("field").textContent = field ? "Edit plan" : "On-set mode";
    for (const k of meta) $(k).value = p[k];
    const r = current();
    if (typeof notice !== "undefined") notice.textContent = "";
    $("heading").textContent = r ? "Shot " + (active + 1) + " of " + p.items.length : "Shot details";
    $("editor").hidden = !r;
    $("empty").hidden = !!r;
    if (r) {
      for (const k of details) $(k).value = r[k];
      $("priority").checked = r.must;
      $("zoom").hidden = $("detach").hidden = !r.ref;
      $("attach").textContent = r.ref ? "Change photo" : "Add reference photo";
      if (r.ref) $("photo").src = r.ref;
      else $("photo").removeAttribute("src");
      $("places").replaceChildren(
        ...[...new Set(p.items.map((x) => x.location).filter(Boolean))].map((a) => new Option(a, a)),
      );
    }
    list();
  }
  for (const k of [...meta, ...details]) {
    const input = $(k);
    input.oninput = () => {
      const target = meta.includes(k) ? p : current();
      if (!target) return;
      let v = input.value;
      if (k === "minutes") {
        v = Number(v);
        if (!Number.isInteger(v) || v < 1 || v > 720) return;
      }
      if ((k === "start" && !/^\d{2}:\d{2}$/.test(v)) || (k === "date" && !input.validity.valid)) return;
      if (editing !== input) {
        remember();
        editing = input;
      }
      target[k] = v;
      list();
    };
    input.onblur = () => {
      editing = null;
      const target = meta.includes(k) ? p : current();
      if (!target) return;
      if (String(target[k]) !== input.value) {
        input.value = target[k];
        say(
          k === "minutes"
            ? "Use 1 to 720 whole minutes. Previous duration restored."
            : "Enter a valid date or start time. Previous value restored.",
          true,
        );
      }
    };
  }
  $("priority").onchange = (e) => update(() => (current().must = e.target.checked));
  $("query").oninput = $("filter").onchange = () => {
    $("rows").scrollTop = 0;
    list();
  };
  $("type").replaceChildren(...B.types.map((t) => new Option(t, t)));
  $("preset").append(...Object.keys(B.presets).map((t) => new Option(t, t)));
  $("undo").onclick = () => travel(past, future);
  $("redo").onclick = () => travel(future, past);
  $("field").onclick = () => {
    field = !field;
    render();
  };
  $("back").onclick = () => {
    $("list").scrollIntoView();
    scrollList();
  };
  $("add").onclick = () => {
    update(() => {
      active = p.items.push(B.shot()) - 1;
    }, true);
    $("title").focus();
  };
  $("duplicate").onclick = () =>
    update(() => {
      p.items.splice(active + 1, 0, { ...current(), done: false });
      active++;
    }, true);
  $("delete").onclick = () =>
    update(() => {
      p.items.splice(active, 1);
      active = Math.min(active, p.items.length - 1);
    }, true);
  function move(by) {
    const j = active + by;
    if (j < 0 || j >= p.items.length) return;
    update(() => {
      const r = current();
      p.items.splice(active, 1);
      p.items.splice(j, 0, r);
      active = j;
    }, true);
  }
  $("up").onclick = () => move(-1);
  $("down").onclick = () => move(1);
  $("clear").onclick = () => update(() => p.items.forEach((r) => (r.done = false)));
  $("bulk").onclick = () => {
    $("error").textContent = "";
    $("dialog").showModal();
  };
  $("cancel").onclick = () => $("dialog").close();
  $("insert").onclick = () => {
    const lines = $("paste")
      .value.split(/\r?\n/)
      .map((s) => s.trim().replace(/\t/g, " "))
      .filter(Boolean);
    if (!lines.length || lines.length + p.items.length > 300 || lines.some((x) => x.length > 110)) {
      $("error").textContent = "Use 1 to " + (300 - p.items.length) + " lines, up to 110 characters each.";
      return;
    }
    $("dialog").close();
    $("paste").value = "";
    update(() => {
      active = p.items.length;
      p.items.push(...lines.map((t) => B.shot(t)));
    }, true);
  };
  function install(next) {
    if (dirty && !confirm("Replace this plan? Save a copy first to keep your edits.")) return;
    p = next;
    active = p.items.length ? 0 : -1;
    past = [];
    future = [];
    dirty = false;
    field = false;
    $("paste").value = "";
    resetFilter();
    say();
    render();
    $("rows").scrollTop = 0;
  }
  $("new").onclick = () => install(B.plan());
  $("preset").onchange = (e) => {
    if (e.target.value) install(B.plan(e.target.value));
    e.target.value = "";
  };

  async function task(msg, fn) {
    if (busy) return;
    busy = true;
    lm.inert = true;
    say(msg);
    try {
      await fn();
    } catch (e) {
      say(e.message, true);
    } finally {
      busy = false;
      lm.inert = false;
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    task("Checking project…", async () => {
      let next;
      try {
        if (file.size > 26 * 1024 * 1024) throw Error();
        next = B.validate(JSON.parse(await file.text()));
        for (const ref of new Set(next.items.map((s) => s.ref).filter(Boolean))) {
          const img = new Image();
          img.src = ref;
          await img.decode();
          if (img.naturalWidth > 720 || img.naturalHeight > 720) throw Error();
        }
      } catch {
        throw Error("Unable to open this plan. Choose a valid Shot List Planner JSON file.");
      }
      say();
      install(next);
    });
  };
  function download(content, mime, ext) {
    const link = el("a");
    link.href = URL.createObjectURL(new Blob([content], { type: mime }));
    link.download = "shot-list." + ext;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  $("save").onclick = () => {
    try {
      download(JSON.stringify(B.validate(p)), "application/json", "json");
      dirty = false;
      say("Plan download requested. Keep the JSON file to reopen this shoot.");
    } catch {
      say("Review the shoot details and references before saving.", true);
    }
  };
  $("csv").onclick = () => download(B.csv(p), "text/csv;charset=utf-8", "csv");
  const notice = el("p");
  notice.id = "sp-notice";
  notice.setAttribute("role", "status");
  $("drop").after(notice);
  function attach(file) {
    const r = current();
    if (busy || !r || !file) return;
    task("Preparing reference…", async () => {
      if (!["image/jpeg", "image/webp", "image/png"].includes(file.type) || file.size > 20 * 1024 * 1024)
        throw Error("Choose a JPEG, PNG or WebP up to 20 MiB.");
      let bitmap;
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        throw Error("Cannot read this image. Try another JPEG, PNG or WebP.");
      }
      let ref;
      try {
        const canvas = el("canvas"),
          ctx = canvas.getContext("2d");
        for (const edge of [720, 540, 400, 300, 200, 140]) {
          const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          ref = canvas.toDataURL("image/jpeg", 0.82);
          if (ref.length <= 80000) break;
        }
        if (!ref.startsWith("data:image/jpeg;") || ref.length > 80000)
          throw Error("Cannot resize this reference.");
      } finally {
        bitmap.close();
      }
      update(() => (r.ref = ref));
      say("Reference attached. Save the plan to keep a reduced copy.");
    }).then(() => {
      notice.textContent = $("status").textContent;
    });
  }
  $("attach").onclick = () => $("image").click();
  $("image").onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    attach(file);
  };
  $("drop").ondragover = (e) => e.preventDefault();
  $("drop").ondrop = (e) => {
    e.preventDefault();
    attach(e.dataTransfer.files[0]);
  };
  $("detach").onclick = () => update(() => (current().ref = ""));
  $("zoom").onclick = () => view(current().ref);
  $("close").onclick = () => $("view").close();
  $("view").onclose = () => $("large").removeAttribute("src");
  function printable() {
    const a = $("paper"),
      s = B.schedule(p);
    a.replaceChildren(
      el("h1", p.name || "Shot list"),
      el(
        "p",
        [p.crew, p.date, p.start + " – " + s.end, p.items.length + " entries"].filter(Boolean).join(" · "),
      ),
    );
    for (const r of s.rows) {
      const line = el("section");
      const info = el("div");
      info.append(
        el(
          "strong",
          (r.done ? "[x] " : "[  ] ") +
            (r.i + 1) +
            ". " +
            (r.title || "Untitled shot") +
            (r.must ? " · Must have" : ""),
        ),
        el("p", [r.location, r.type, r.lens].filter(Boolean).join(" · ")),
        el("p", r.notes),
      );
      line.append(el("b", r.start + "\n" + r.minutes + " min"), info);
      if (r.ref) {
        const img = el("img");
        img.src = r.ref;
        img.alt = "Reference";
        line.append(img);
      }
      a.append(line);
    }
  }
  window.addEventListener("beforeprint", () => {
    if (!$("paper").children.length) printable();
  });
  window.addEventListener("afterprint", () => $("paper").replaceChildren());
  $("print").onclick = () =>
    task("Preparing all shots…", async () => {
      printable();
      await Promise.all([...$("paper").querySelectorAll("img")].map((img) => img.decode()));
      say();
      window.print();
      $("paper").replaceChildren();
    });
  window.addEventListener("beforeunload", (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  render();
  say("Example session · Choose New list or a template to begin. Save a plan before leaving this tab.");
})();
