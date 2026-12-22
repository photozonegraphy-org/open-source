/* PhotoZone Time Tracker • MIT */
(() => {
  "use strict";
  const T = window.TimeLog,
    I = window.Invoice,
    $ = (id) => document.getElementById("tt-" + id),
    value = (id) => $(id).value,
    txt = (id, text) => ($(id).textContent = text);
  const key = "photozone.time-tracker.v1",
    tabs = document.querySelectorAll("#lm [data-tab]");
  const blank = (currency) => ({ type: "photozone-timesheet", version: 1, currency, rows: [], timer: null });
  let log = blank("USD"),
    sample = true,
    manual = false,
    editing = null,
    undo = null,
    page = 0,
    visible = [],
    stored = null,
    conflict = false;
  const size = 8;
  function notice(msg) {
    txt(
      "status",
      (sample
        ? "Sample week · Start a timer or save an entry to replace the example. "
        : $("remember").checked
          ? "Saved on this device. "
          : "This tab only. ") + (msg || ""),
    );
  }
  function error(msg = "") {
    $("error").hidden = !msg;
    txt("error", msg);
  }
  function guard(fn) {
    return async (event) => {
      try {
        error();
        await fn(event);
      } catch (e) {
        error(e.message || "Check your entry.");
      }
    };
  }
  function click(id, fn) {
    $(id).onclick = guard(fn);
  }
  function element(tag, label, cls) {
    const el = document.createElement(tag);
    if (label != null) el.textContent = label;
    if (cls) el.className = cls;
    return el;
  }
  function demo() {
    const start = T.week(T.today());
    return [
      ["Location scouting", 0, 5400, 80],
      ["Studio session", 1, 11700, 120],
      ["Select and proof", 2, 7200, 80],
      ["Team planning", 3, 2700, 0],
      ["Color grading", 4, 9000, 80],
    ]
      .map(([task, i, seconds, rate]) => ({
        task,
        client: i === 3 ? "" : "Juniper Editions",
        project: i === 3 ? "Studio" : "Spring lookbook",
        rate: String(rate),
        billable: !!rate,
        billed: i === 0,
        date: I.addDays(start, i),
        seconds,
      }))
      .reverse();
  }
  function detach() {
    conflict = true;
    $("remember").checked = false;
    error("The saved log changed in another tab. This tab is now separate. Save a backup before reloading.");
    notice();
  }
  function storeLog() {
    if (!$("remember").checked) return;
    try {
      if (localStorage.getItem(key) !== stored) return detach();
      const next = JSON.stringify(sample ? blank(log.currency) : log);
      localStorage.setItem(key, next);
      stored = next;
    } catch {
      $("remember").checked = false;
      error("Could not save locally. Keep this tab open and download a backup.");
    }
  }
  window.addEventListener("storage", (e) => {
    if ((e.key === key || e.key === null) && $("remember").checked && localStorage.getItem(key) !== stored)
      detach();
  });
  $("remember").onchange = guard(() => {
    if (conflict) {
      $("remember").checked = false;
      throw Error("Reload before enabling storage. Save a backup first.");
    }
    if ($("remember").checked) {
      storeLog();
      notice();
      return;
    }
    try {
      if (localStorage.getItem(key) !== stored) return detach();
      if (!confirm("Remove this saved log from the browser? Work will stay in this tab.")) {
        $("remember").checked = true;
        return;
      }
      localStorage.removeItem(key);
      stored = null;
      notice();
    } catch {
      $("remember").checked = true;
      throw Error("Could not remove the saved copy. Check site storage settings.");
    }
  });
  function formRow(seconds, date) {
    return T.entry(
      {
        date,
        seconds,
        task: value("task"),
        client: value("client"),
        project: value("project"),
        rate: $("bill").checked ? value("rate") : "0",
        billable: $("bill").checked,
        billed: manual && $("bill").checked && $("billed").checked,
      },
      log.currency,
    );
  }
  function populate(r) {
    for (const k of ["task", "client", "project", "rate", "date"]) $(k).value = r[k];
    $("bill").checked = r.billable;
    $("billed").checked = r.billed;
    $("duration").value = T.clock(r.seconds);
    $("kind").value = "duration";
  }
  function resetForm() {
    editing = null;
    populate({
      task: "",
      client: "",
      project: "",
      date: T.today(),
      rate: "0",
      seconds: 3600,
      billable: true,
      billed: false,
    });
    $("break").value = 0;
  }
  function seconds() {
    return value("kind") === "duration"
      ? T.duration(value("duration"))
      : T.span(value("start"), value("end"), value("break"));
  }
  const money = (n) => log.currency + " " + I.format(n, log.currency);
  function tick() {
    const t = log.timer;
    if (!t) {
      txt("clock", "00:00:00");
      txt("cost", "");
      return;
    }
    try {
      const seconds = Math.floor(T.elapsed(t, Date.now()) / 1000);
      txt("clock", T.clock(seconds));
      txt("cost", t.row.billable ? money(T.charge({ ...t.row, seconds }, log.currency)) : "Non-billable");
    } catch (e) {
      txt("cost", e.message);
    }
  }
  function estimate() {
    if (!manual) return;
    try {
      const n = seconds(),
        r = T.entry(
          {
            date: value("date"),
            seconds: n,
            task: "Preview",
            client: "",
            project: "",
            billable: $("bill").checked,
            billed: false,
            rate: $("bill").checked ? value("rate") : "0",
          },
          log.currency,
        );
      txt("estimate", T.clock(n) + " · " + (r.billable ? money(T.charge(r, log.currency)) : "Non-billable"));
    } catch (e) {
      txt("estimate", e.message);
    }
  }
  function controls() {
    const t = log.timer;
    for (const b of tabs) {
      b.disabled = !!t || !!editing;
      b.setAttribute("aria-pressed", String(b.dataset.tab === (manual ? "manual" : "timer")));
    }
    $("timer").hidden = manual;
    $("manual").hidden = !manual;
    $("range").hidden = value("kind") === "duration";
    $("length").hidden = !$("range").hidden;
    for (const id of ["task", "client", "project", "bill", "load", "new"]) $(id).disabled = !!t;
    $("rate").disabled = !!t || !$("bill").checked;
    $("billed").disabled = !$("bill").checked;
    $("currency").disabled = !!t || (!sample && log.rows.length > 0);
    $("currency").value = log.currency;
    $("save").disabled = !!t || sample || !log.rows.length;
    $("pause").hidden = !t;
    $("cancel").hidden = !t && !editing;
    txt("pause", t?.since === null ? "Resume" : "Pause");
    txt("cancel", t ? "Discard" : "Cancel");
    txt("state", !t ? "Ready" : t.since === null ? "Paused" : "Tracking");
    $("state").classList.toggle("active", !!t && t.since !== null);
    txt("running", t ? t.row.date : "");
    txt("action", manual ? (editing ? "Save changes" : "Add entry") : t ? "Stop & log" : "Start timer");
    txt(
      "note",
      t
        ? "Time is assigned to the start date. Pause to exclude breaks. Stop to save this session."
        : manual
          ? "Each entry uses the rate shown. The log uses one currency."
          : "Keep this tab open or turn on device storage to recover a running timer.",
    );
    $("undo").disabled = !undo || !!editing || !!t;
    tick();
    estimate();
  }
  function breakdown(rows) {
    const map = new Map();
    const a = value("from"),
      b = value("to");
    const days =
      a && b && a.length === 10 && b.length === 10 && +a.slice(0, 4) >= 1900 && +b.slice(0, 4) <= 2199
        ? (Date.parse(b) - Date.parse(a)) / 86400000 + 1
        : 0;
    if (days > 0 && days <= 7) for (let i = 0; i < days; i++) map.set(I.addDays(a, i), 0);
    for (const r of rows) map.set(r.date, (map.get(r.date) || 0) + r.seconds);
    const chart = $("chart");
    chart.replaceChildren();
    const entries = [...map].sort(([a], [b]) => a.localeCompare(b)).slice(-7);
    chart.hidden = !entries.length;
    chart.setAttribute("aria-label", "Hours for up to seven recent dates in this view");
    const max = Math.max(1, ...entries.map(([, n]) => n));
    for (const [date, n] of entries) {
      const box = element("div"),
        track = element("div"),
        bar = element("div");
      const label = new Date(date + "T12:00Z").toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      box.title = date + " · " + T.clock(n);
      box.append(
        element("span", !n ? "—" : n < 60 ? "<1m" : T.clock(n).slice(0, -3).replace(/^0/, "")),
        track,
        element("small", label),
      );
      bar.style.height = (n ? Math.max(4, (n / max) * 100) : 0) + "%";
      track.append(bar);
      if (date === T.today()) box.className = "tt-today";
      chart.append(box);
    }
    if (map.size > 7) chart.append(element("small", "Latest seven work dates shown.", "tt-wide"));
  }
  function list() {
    const container = $("list");
    container.replaceChildren();
    page = Math.max(0, Math.min(page, Math.ceil(visible.length / size) - 1));
    $("pager").hidden = visible.length <= size;
    txt("page", page + 1 + " / " + Math.ceil(visible.length / size));
    $("back").disabled = page === 0;
    $("more").disabled = (page + 1) * size >= visible.length;
    if (!visible.length)
      container.append(
        element(
          "p",
          log.rows.length ? "No entries match these filters." : "Your completed entries will appear here.",
          "tt-empty",
        ),
      );
    for (const row of visible.slice(page * size, page * size + size)) {
      const line = element("div", null, "tt-line"),
        desc = element("div"),
        buttons = element("div", null, "lm-row"),
        amount = element("div");
      desc.append(
        element("strong", row.task),
        element("small", [row.date, row.client, row.project].filter(Boolean).join(" · ")),
      );
      amount.append(
        element("strong", T.clock(row.seconds)),
        element(
          "small",
          row.billable
            ? money(T.charge(row, log.currency)) + " · " + (row.billed ? "Billed" : "Unbilled")
            : "Non-billable",
        ),
      );
      function action(name, fn) {
        const b = element("button", name);
        b.onclick = guard(fn);
        b.disabled = sample || !!editing || !!log.timer;
        b.dataset.track = "Timesheet " + name;
        buttons.append(b);
      }
      if (row.billable)
        action(row.billed ? "Reopen" : "Mark billed", () => change(row, { ...row, billed: !row.billed }));
      action("Edit", () => {
        editing = row;
        populate(row);
        manual = true;
        render();
        $("task").focus();
      });
      action("Repeat", () => {
        populate({ ...row, date: T.today(), billed: false });
        manual = false;
        controls();
        $("task").focus();
        notice("Ready to time a new session.");
      });
      action("Delete", () => {
        if (confirm("Delete this entry?")) change(row, null);
      });
      line.append(desc, amount, buttons);
      container.append(line);
    }
  }
  function projects(rows) {
    const groups = new Map();
    for (const r of rows) {
      const key = JSON.stringify([r.client, r.project]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    }
    const area = $("breakdown");
    area.replaceChildren();
    $("summary").hidden = !rows.length;
    txt("summary-label", "Time by client and project (" + groups.size + ")");
    const ordered = [...groups.values()]
      .map((items) => ({ ...T.totals(items, log.currency), client: items[0].client, project: items[0].project }))
      .sort((a, b) => b.seconds - a.seconds);
    for (const g of ordered.slice(0, 30)) {
      const btn = element("button", null, "tt-project");
      btn.dataset.track = "Filter timesheet by project";
      btn.append(
        element("strong", (g.client || "No client") + " / " + (g.project || "No project")),
        element("span", T.clock(g.seconds) + " · " + money(g.total)),
      );
      btn.onclick = guard(() => {
        $("byclient").value = ":" + g.client;
        $("byproject").value = ":" + g.project;
        page = 0;
        $("summary").open = false;
        report();
      });
      area.append(btn);
    }
    if (groups.size > 30)
      area.append(element("small", "Showing the top 30 by time. Narrow the filters to see more."));
  }
  function report() {
    const from = value("from"),
      to = value("to"),
      client = value("byclient"),
      project = value("byproject"),
      status = value("filter");
    visible = log.rows
      .filter(
        (r) =>
          (!from || r.date >= from) &&
          (!to || r.date <= to) &&
          (!client || client === ":" + r.client) &&
          (!project || project === ":" + r.project) &&
          (!status || status === (r.billable ? (r.billed ? "done" : "open") : "free")),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    const sum = T.totals(visible, log.currency);
    txt("total", T.clock(sum.seconds));
    txt("hours", T.clock(sum.billable));
    txt("value", money(sum.total));
    txt("open", money(sum.open));
    txt("count", visible.length + " of " + log.rows.length + " entries");
    $("csv").disabled = !visible.length;
    const jobs = visible.filter((r) => r.billable && !r.billed);
    const problem =
      from && to && from > to
        ? "The end date precedes the start date."
        : !jobs.length
          ? "No unbilled work in this view."
          : !jobs[0].client || jobs.some((r) => r.client !== jobs[0].client)
            ? "Select one named client to prepare an invoice."
            : jobs.length > 100
              ? "Narrow the range to 100 unbilled entries or fewer."
              : "";
    $("draft").disabled = !!problem;
    txt(
      "hint",
      problem ||
        "Draft includes " +
          jobs.length +
          " unbilled " +
          (jobs.length === 1 ? "session" : "sessions") +
          " for " +
          jobs[0].client +
          ". Open the JSON in Invoice Maker.",
    );
    breakdown(visible);
    projects(visible);
    list();
  }
  function render() {
    for (const key of ["client", "project"]) {
      const options = [...new Set(log.rows.map((r) => r[key]))].sort();
      const filter = $("by" + key),
        previous = filter.value;
      filter.replaceChildren(
        new Option("All " + key + "s", ""),
        ...options.map((s) => new Option(s || "No " + key, ":" + s)),
      );
      if ([...filter.options].some((o) => o.value === previous)) filter.value = previous;
      $(key + "s").replaceChildren(
        ...(sample
          ? []
          : options
              .filter(Boolean)
              .slice(0, 250)
              .map((s) => new Option(s, s))),
      );
    }
    controls();
    report();
  }
  function clearFilters() {
    for (const id of ["from", "to", "byclient", "byproject", "filter"]) $(id).value = "";
    page = 0;
  }
  function change(row, replacement) {
    undo = log.rows;
    log.rows = row
      ? log.rows.flatMap((r) => (r === row ? (replacement ? [replacement] : []) : [r]))
      : [replacement, ...log.rows];
    editing = null;
    if (!row || (replacement && row.date !== replacement.date)) clearFilters();
    storeLog();
    render();
    notice(replacement ? "Entry saved." : "Entry deleted.");
  }

  function removeSample() {
    if (sample) {
      sample = false;
      log.rows = [];
      clearFilters();
    }
  }
  for (const b of tabs)
    b.onclick = guard(() => {
      manual = b.dataset.tab === "manual";
      controls();
    });
  for (const id of ["kind", "bill"]) $(id).onchange = controls;
  for (const id of ["date", "duration", "start", "end", "break", "rate"]) $(id).oninput = estimate;
  $("currency").onchange = guard(() => {
    undo = null;
    log.currency = value("currency");
    storeLog();
    render();
  });
  click("action", () => {
    if (log.rows.length >= 5000 && !editing)
      throw Error("This log is full. Save a backup and start a new timesheet.");
    if (manual) {
      const row = formRow(seconds(), value("date"));
      removeSample();
      $("task").value = "";
      $("billed").checked = false;
      change(editing, row);
      return;
    }
    if (log.timer) {
      const seconds = Math.floor(T.elapsed(log.timer, Date.now()) / 1000);
      const row = T.entry({ ...log.timer.row, seconds }, log.currency);
      log.timer = null;
      $("task").value = "";
      change(null, row);
      return;
    }
    const row = formRow(1, T.today());
    removeSample();
    log.timer = { row, ms: 0, since: Date.now() };
    storeLog();
    render();
    notice("Timer started.");
  });
  click("pause", () => {
    const t = log.timer,
      now = Date.now();
    if (t.since === null) t.since = now;
    else {
      t.ms = T.elapsed(t, now);
      t.since = null;
    }
    storeLog();
    controls();
    notice(t.since === null ? "Paused." : "Timer resumed.");
  });
  click("cancel", () => {
    if (log.timer && !confirm("Discard this timed session?")) return;
    log.timer = null;
    editing = null;
    resetForm();
    storeLog();
    render();
    notice();
  });
  click("undo", () => {
    log.rows = undo;
    undo = null;
    clearFilters();
    storeLog();
    render();
    notice("Last entry change undone.");
  });
  for (const id of ["byclient", "byproject", "filter", "from", "to"])
    $(id).onchange = guard(() => {
      page = 0;
      report();
    });
  function showWeek(offset) {
    const a = I.addDays(T.week((offset && value("from")) || T.today()), offset * 7),
      b = I.addDays(a, 6);
    I.addDays(a, 0);
    I.addDays(b, 0);
    $("from").value = a;
    $("to").value = b;
    page = 0;
    report();
  }
  click("week", () => showWeek(0));
  click("prev", () => showWeek(-1));
  click("next", () => showWeek(1));
  click("reset", () => {
    clearFilters();
    report();
  });
  click("back", () => {
    page--;
    list();
  });
  click("more", () => {
    page++;
    list();
  });
  function download(name, content, type = "application/json") {
    const a = element("a");
    const url = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    a.href = url;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  click("save", () => download("timesheet-" + T.today() + ".json", JSON.stringify(log)));
  click("csv", () =>
    download(
      "hours-" + T.today() + ".csv",
      "\uFEFF" + Papa.unparse(T.csv(visible, log.currency)),
      "text/csv;charset=utf-8",
    ),
  );
  click("draft", () => {
    download("invoice-draft-" + T.today() + ".json", JSON.stringify(T.invoice(visible, log.currency, T.today())));
    notice("Draft downloaded. Choose Open in Invoice Maker. Billing status stayed unchanged.");
    const link = element("a", "Open Invoice Maker ↗");
    link.href = "https://photozonegraphy.com/tools/invoice-maker";
    link.target = "_blank";
    link.rel = "noopener";
    $("status").append(" ", link);
  });
  function replace(next) {
    if (log.timer) throw Error("Stop the timer first.");
    if (
      !sample &&
      (log.rows.length || editing || value("task")) &&
      !confirm("Replace this timesheet and its edits? Save a backup first if needed.")
    )
      return;
    log = next;
    undo = null;
    sample = false;
    resetForm();
    manual = false;
    clearFilters();
    storeLog();
    render();
    notice();
  }
  click("new", () => replace(blank(log.currency)));
  click("load", () => $("file").click());
  $("file").onchange = guard(async () => {
    const file = $("file").files[0];
    $("file").value = "";
    if (!file) return;
    if (file.size > 10000000) throw Error("Choose a backup under 10 MB.");
    let raw;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      throw Error("Choose a valid JSON backup.");
    }
    const next = T.validate(raw);
    if (next.timer) throw Error("Use a backup with completed entries only.");
    replace(next);
  });
  $("currency").replaceChildren(...I.currencies.map((s) => new Option(s, s)));
  try {
    stored = localStorage.getItem(key);
    if (stored !== null) {
      log = T.validate(JSON.parse(stored));
      sample = false;
      $("remember").checked = true;
    }
  } catch {
    conflict = true;
    error("Unable to read the saved log. This tab will not overwrite it.");
  }
  resetForm();
  if (sample) log.rows = demo();
  if (log.timer) populate(log.timer.row);
  render();
  if (sample) showWeek(0);
  notice(log.timer ? "Timer restored." : "");
  setInterval(tick, 500);
  window.addEventListener("beforeunload", (e) => {
    if (!sample && !$("remember").checked && (log.timer || log.rows.length)) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
})();
