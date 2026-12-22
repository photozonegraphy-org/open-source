(() => {
  "use strict";
  const $ = (id) => document.getElementById("cal-" + id),
    C = window.PZCalendar,
    root = document.getElementById("lm");
  if (!C) {
    $("status").textContent = "Calendar unavailable. Reload to retry.";
    return;
  }
  root.dataset.track = "Calendar maker";
  const home = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const today = C.iso(C.localStamp(Date.now(), home));
  const initialDate = C.iso(C.day(today) + 7 * C.DAY);
  const zones = new Set([
    home,
    "UTC",
    "Europe/London",
    "Asia/Dhaka",
    "America/New_York",
    "Asia/Tokyo",
    "Australia/Sydney",
    ...(Intl.supportedValuesOf?.("timeZone") || []),
  ]);
  function addZone(z) {
    if (!z || zones.has(z)) return;
    zones.add(z);
    for (const name of ["zone", "compare"]) $(name).add(new Option(z.replaceAll("_", " "), z));
  }
  for (const s of ["zone", "compare"])
    for (const z of [...zones].sort()) $(s).add(new Option(z.replaceAll("_", " "), z));
  $("compare").value = home === "Europe/London" ? "America/New_York" : "Europe/London";
  const presets = {
    shoot: {
      title: "Winter portrait session",
      location: "Studio 4, North Gallery",
      start: "14:00",
      end: "15:30",
      notes: "Meet at reception 10 minutes before the session.",
      alarm: "30",
    },
    meeting: { title: "Client call", location: "Online", start: "09:30", end: "10:00", alarm: "10" },
    workshop: {
      title: "Photography workshop",
      location: "Studio classroom",
      start: "10:00",
      end: "12:00",
      repeat: "weekly",
      count: "4",
      alarm: "60",
    },
    day: { title: "Gallery opening", allDay: true },
    blank: {},
  };
  let rows = [{ ...C.blank(initialDate, home), ...presets.shoot }],
    index = 0,
    occurrences = [],
    month,
    tab = "preview",
    dirty = false;
  const current = () => rows[index];
  const fmtCache = new Map();
  function format(ms, zone, mode = "full") {
    const key = zone + mode;
    if (!fmtCache.has(key)) {
      const opts =
        mode === "month"
          ? { month: "long", year: "numeric" }
          : mode === "time"
            ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" }
            : {
                day: "numeric",
                month: "short",
                year: "numeric",
                weekday: "short",
                ...(mode === "full"
                  ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short" }
                  : {}),
              };
      fmtCache.set(key, new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: zone }));
    }
    return fmtCache.get(key).format(ms);
  }
  function range(e, zone = e.zone) {
    if (e.allDay)
      return (
        format(e.a, "UTC", "day") +
        (e.endDate === e.date ? "" : " – " + format(e.b - C.DAY, "UTC", "day")) +
        " · All day"
      );
    const same = C.iso(C.localStamp(e.a, zone)) === C.iso(C.localStamp(e.b, zone));
    return format(e.a, zone) + " – " + format(e.b, zone, same ? "time" : "full");
  }
  function feedback(text = "") {
    $("feedback").hidden = !text;
    $("feedback").textContent = text;
  }
  function pickMonth() {
    const d = new Date(current().date + "T00:00:00Z");
    if (Number.isFinite(+d) && d.getUTCFullYear() >= 1900 && d.getUTCFullYear() < 2200)
      month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  }
  function select(i) {
    index = i;
    const row = current();
    addZone(row.zone);
    for (const key of C.columns) {
      if (key === "allDay") $(key).checked = row[key];
      else $(key).value = row[key];
    }
    pickMonth();
    render();
  }
  function edit(field) {
    const row = current(),
      v = $(field).value;
    if (field === "date") {
      try {
        const span = C.day(row.endDate) - C.day(row.date);
        if (span >= 0) $("endDate").value = row.endDate = C.iso(C.day(v) + span);
      } catch {}
    }
    row[field] = field === "allDay" ? $(field).checked : v;
    if (field === "date") pickMonth();
    if (field === "repeat" && row.repeat !== "none" && Number(row.count) < 2) $("count").value = row.count = "2";
    dirty = true;
    feedback();
    render();
  }
  for (const key of C.columns) $(key).addEventListener("input", () => edit(key));
  function shiftMonth(delta) {
    const date = new Date(month);
    return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1);
  }
  function drawMonth() {
    $("monthname").textContent = format(month, "UTC", "month");
    $("prev").disabled = month <= Date.UTC(1900, 0, 1);
    $("next").disabled = month >= Date.UTC(2199, 11, 1);
    const grid = $("grid"),
      next = shiftMonth(1);
    grid.replaceChildren();
    const dates = new Set(occurrences.map((e) => e.date));
    for (const label of ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]) {
      const el = document.createElement("span");
      el.textContent = label;
      grid.append(el);
    }
    for (let i = 0; i < (new Date(month).getUTCDay() + 6) % 7; i++) grid.append(document.createElement("i"));
    for (let t = month; t < next; t += C.DAY) {
      const date = C.iso(t),
        b = document.createElement("button");
      b.textContent = String(Number(date.slice(-2)));
      b.setAttribute("aria-pressed", String(date === current().date));
      b.classList.toggle("cal-mark", dates.has(date));
      b.setAttribute("aria-label", format(t, "UTC", "day") + (dates.has(date) ? ", scheduled" : ""));
      b.dataset.track = "Pick calendar date";
      b.onclick = () => {
        $("date").value = date;
        edit("date");
        $("grid").querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      };
      grid.append(b);
    }
  }
  function drawAgenda() {
    $("rows").replaceChildren();
    if (tab !== "agenda") return;
    for (const e of occurrences) {
      const b = document.createElement("button");
      b.dataset.track = "Open agenda item";
      const title = document.createElement("strong"),
        detail = document.createElement("span");
      title.textContent = e.title + (e.repeat !== "none" ? " · " + e.number + "/" + e.count : "");
      detail.textContent = range(e) + (e.allDay ? "" : " · " + e.zone) + (e.conflict ? " · Overlap" : "");
      b.append(title, detail);
      b.classList.toggle("cal-conflict", !!e.conflict);
      b.onclick = () => {
        tab = "preview";
        select(rows.findIndex((v) => v.id === e.id));
        feedback(e.repeat === "none" ? "" : "Editing this series changes all of its dates.");
      };
      $("rows").append(b);
    }
  }
  function render() {
    const row = current();
    for (const label of root.querySelectorAll(".cal-timed")) label.hidden = row.allDay;
    $("end-label").textContent = row.allDay ? "Last included date" : "End date";
    $("countbox").hidden = row.repeat === "none";
    $("pick").replaceChildren(
      ...rows.map((e, i) => new Option(i + 1 + ". " + (e.title.trim() || "Untitled"), String(i))),
    );
    $("pick").value = index;
    $("pick").dataset.track = "Select calendar event";
    $("add").textContent = dirty ? "＋ Add event" : "＋ New event";
    $("remove").textContent = rows.length === 1 ? "Reset" : "Remove";
    let error = "";
    try {
      occurrences = C.schedule(rows);
    } catch (err) {
      error = err.message;
      occurrences = [];
    }
    const e = occurrences.find((item) => item.id === row.id);
    const n = occurrences.length,
      over = occurrences.filter((o) => o.conflict).length;
    $("status").textContent =
      error ||
      (!dirty ? "Example · " : "") +
        n +
        (n === 1 ? " event" : " events") +
        " ready" +
        (over ? " · " + over + " overlapping timed events" : "") +
        (row.repeat !== "none" ? " · Separate dates" : "");
    $("status").classList.toggle("cal-warn", !!error || !!over);
    for (const name of ["download", "save", "copy"]) $(name).disabled = !!error;
    $("add").disabled = $("duplicate").disabled = !!error || n >= C.MAX;
    for (const b of root.querySelectorAll("[data-tab]"))
      b.setAttribute("aria-pressed", String(b.dataset.tab === tab));
    $("preview").hidden = tab !== "preview";
    $("agenda").hidden = tab !== "agenda";
    $("ticket").hidden = !e;
    $("clocks").hidden = !e || e.allDay;
    if (e) {
      $("heading").textContent = e.title;
      $("month").textContent = new Date(C.day(e.date)).toLocaleDateString("en-GB", {
        month: "short",
        timeZone: "UTC",
      });
      $("day").textContent = e.date.slice(-2);
      $("when").textContent = range(e);
      $("place").textContent = [e.location, e.repeat !== "none" ? "First of " + e.count : ""]
        .filter(Boolean)
        .join(" · ");
      $("there").textContent = range(e, $("compare").value);
    }
    drawMonth();
    drawAgenda();
  }
  for (const b of root.querySelectorAll("[data-tab]"))
    b.onclick = () => {
      tab = b.dataset.tab;
      render();
    };
  $("compare").onchange = render;
  $("prev").onclick = () => {
    month = shiftMonth(-1);
    drawMonth();
  };
  $("next").onclick = () => {
    month = shiftMonth(1);
    drawMonth();
  };
  $("pick").onchange = () => {
    tab = "preview";
    feedback();
    select(Number($("pick").value));
  };
  $("preset").onchange = () => {
    const key = $("preset").value;
    if (!key) return;
    $("preset").value = "";
    if (dirty && current().title && !confirm("Replace this event with the preset?")) return;
    const row = current();
    rows[index] = {
      ...C.blank(/^\d{4}-\d\d-\d\d$/.test(row.date) ? row.date : initialDate, row.zone),
      ...presets[key],
    };
    dirty = true;
    tab = "preview";
    feedback();
    select(index);
  };
  function add(row) {
    if (row.title) {
      try {
        C.schedule([...rows, row]);
      } catch (err) {
        feedback(err.message);
        return;
      }
    }
    rows.push(row);
    dirty = true;
    tab = "preview";
    feedback();
    select(rows.length - 1);
    $("title").focus();
  }
  $("add").onclick = () => {
    const row = C.blank(current().date, current().zone);
    if (!dirty) {
      rows = [row];
      dirty = true;
      tab = "preview";
      select(0);
      $("title").focus();
      return;
    }
    add(row);
  };
  $("duplicate").onclick = () => add({ ...current(), id: C.id() });
  $("remove").onclick = () => {
    if (current().title && dirty && !confirm("Remove this event and its repeats?")) return;
    rows.splice(index, 1);
    if (!rows.length) rows.push(C.blank(initialDate, home));
    dirty = true;
    tab = "preview";
    feedback();
    select(Math.min(index, rows.length - 1));
  };
  function save(name, data, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("download").onclick = () => save("schedule.ics", C.calendar(rows), "text/calendar;charset=utf-8");
  $("save").onclick = () =>
    save("schedule.json", JSON.stringify({ version: 1, events: rows }, null, 2), "application/json");
  $("copy").onclick = async () => {
    const text = occurrences
      .map((e) =>
        [e.title, range(e) + (e.allDay ? "" : " (" + e.zone + ")"), e.location, e.notes, e.url]
          .filter(Boolean)
          .join("\n"),
      )
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      feedback("Schedule copied to your clipboard.");
    } catch {
      save("schedule.txt", text, "text/plain");
      feedback("Clipboard unavailable. Saved a text copy instead.");
    }
  };
  $("sample").onclick = () => {
    const csv = [
      "title,date,start,end,endDate,zone,location,notes,url,allDay,alarm,repeat,count,busy,fold",
      "Portrait session," +
        initialDate +
        ',10:00,11:00,,Europe/London,"Gallery, Room 4",Bring a tripod,,false,30,weekly,3,busy,ask',
      "Open day," + C.iso(C.day(initialDate) + C.DAY) + ",,,,Europe/London,Main hall,,,true,none,none,1,free,ask",
    ];
    save("sample-schedule.csv", csv.join("\r\n") + "\r\n", "text/csv;charset=utf-8");
  };
  async function open(files) {
    try {
      if (files.length !== 1) throw Error("Choose one CSV or JSON file at a time.");
      const file = files[0];
      if (!file.size || file.size > 8 * 1024 * 1024) throw Error("Choose a nonempty CSV or project up to 8 MiB.");
      const text = await file.text();
      let input;
      if (/\.csv$/i.test(file.name)) {
        if (!window.Papa) throw Error("CSV parser unavailable. Reload to retry.");
        input = C.importCsv(text, Papa, home);
      } else if (/\.json$/i.test(file.name)) {
        const project = JSON.parse(text);
        if (project?.version !== 1 || !Array.isArray(project.events))
          throw Error("Choose a Calendar Event Maker project.");
        input = project.events;
      } else throw Error("Choose a .csv or .json file.");
      const dates = C.schedule(input);
      if (!confirm("Replace the current schedule with " + dates.length + " event dates?")) return;
      rows = input.map(C.normalize);
      dirty = true;
      tab = "agenda";
      select(0);
      feedback("Imported " + rows.length + " schedule entries.");
    } catch (err) {
      feedback(err instanceof SyntaxError ? "Invalid project JSON." : err.message);
    }
  }
  $("import").onclick = () => $("input").click();
  $("input").onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    open(files);
  };
  for (const type of ["dragover", "drop"])
    document.addEventListener(type, (e) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      root.classList.toggle("lm-drop", type === "dragover");
      if (type === "drop") open(Array.from(e.dataTransfer.files));
    });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) root.classList.remove("lm-drop");
  });
  select(0);
})();
