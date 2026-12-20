"use strict";
(() => {
  const M = Meeting,
    $ = (id) => document.getElementById("mp-" + id);
  const node = (tag, cls = "", text = "") => {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
  };
  const on = (k, f) => ($(k).onclick = f);
  const button = (label, f) => {
    const b = node("button", "", label);
    b.type = "button";
    b.onclick = f;
    return b;
  };
  const status = (s) => (document.getElementById("lm-status").textContent = s);
  const now = () => Math.floor(Date.now() / 60000);
  const hm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const minutes = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const offset = (n) => "UTC" + (n >= 0 ? "+" : "−") + hm(Math.abs(n));
  const canonical = (zone) => new Intl.DateTimeFormat("en-GB", { timeZone: zone }).resolvedOptions().timeZone;
  const home = canonical(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const extras = {
    "Asia/Dhaka": "Bangladesh Chittagong Sylhet",
    "Asia/Kolkata": "India Delhi Mumbai Bangalore Bengaluru Chennai Hyderabad Calcutta",
    "Asia/Kathmandu": "Nepal Katmandu",
    "Asia/Karachi": "Pakistan Islamabad Lahore",
    "Asia/Dubai": "UAE Abu Dhabi",
    "Asia/Riyadh": "Saudi Arabia Jeddah",
    "Asia/Shanghai": "China Beijing Shenzhen",
    "Asia/Hong_Kong": "Hong Kong",
    "Asia/Singapore": "Singapore",
    "Asia/Seoul": "South Korea",
    "Asia/Tokyo": "Japan",
    "Asia/Bangkok": "Thailand",
    "Asia/Manila": "Philippines",
    "Asia/Jakarta": "Indonesia",
    "Asia/Colombo": "Sri Lanka",
    "Asia/Tehran": "Iran",
    "Asia/Jerusalem": "Israel",
    "Asia/Kabul": "Afghanistan",
    "Europe/London": "United Kingdom England UK Manchester",
    "Europe/Berlin": "Germany Munich",
    "Europe/Paris": "France",
    "Europe/Madrid": "Spain Barcelona",
    "Europe/Lisbon": "Portugal",
    "Europe/Rome": "Italy",
    "Europe/Amsterdam": "Netherlands",
    "Europe/Dublin": "Ireland",
    "Europe/Istanbul": "Turkey",
    "Europe/Kyiv": "Ukraine Kiev",
    "Europe/Moscow": "Russia",
    "America/New_York": "USA Boston Washington DC Atlanta Miami Eastern ET",
    "America/Chicago": "USA Central CT Dallas Houston",
    "America/Denver": "USA Mountain MT",
    "America/Los_Angeles": "USA Pacific PT San Francisco Seattle Las Vegas",
    "America/Phoenix": "Arizona",
    "America/Toronto": "Canada Montreal Ottawa",
    "America/Vancouver": "Canada",
    "America/St_Johns": "Canada Newfoundland",
    "America/Mexico_City": "Mexico",
    "America/Sao_Paulo": "Brazil Rio de Janeiro",
    "America/Argentina/Buenos_Aires": "Argentina",
    "America/Bogota": "Colombia",
    "Africa/Lagos": "Nigeria",
    "Africa/Nairobi": "Kenya",
    "Africa/Cairo": "Egypt",
    "Africa/Johannesburg": "South Africa Cape Town",
    "Australia/Sydney": "Australia Canberra",
    "Australia/Brisbane": "Queensland",
    "Australia/Melbourne": "Victoria",
    "Australia/Perth": "Western Australia",
    "Australia/Adelaide": "South Australia",
    "Pacific/Auckland": "New Zealand Wellington",
    "Pacific/Honolulu": "Hawaii",
    "Pacific/Chatham": "New Zealand",
    UTC: "GMT Coordinated Universal Time",
  };
  const catalog = new Map();
  for (const id of [home, ...Object.keys(extras), ...(Intl.supportedValuesOf?.("timeZone") || [])]) {
    try {
      const z = canonical(id);
      if (!catalog.has(z)) catalog.set(z, []);
      catalog.get(z).push(id, extras[id] || "");
    } catch {}
  }
  function city(z) {
    const name = z.split("/").at(-1).replaceAll("_", " ");
    return { Calcutta: "Kolkata", Katmandu: "Kathmandu", Kiev: "Kyiv" }[name] || name;
  }
  const bare = (s) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[_/]/g, " ");
  const names = [...catalog].map(([zone, words]) => ({
    zone,
    name: city(zone),
    match: bare(words.join(" ") + " " + city(zone)),
  }));
  const rule = (zone) => ({ zone, start: 540, end: 1020, days: 62 });
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dateFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const date = (t) => dateFmt.format(t * 60000);
  let plan,
    live = true,
    h24 = true,
    tables = [],
    start,
    end,
    cacheKey = "",
    openIndex = -1,
    invalid = false,
    views = [],
    lastDay = "";
  const clock = (m) =>
    h24 ? hm(m) : (Math.floor(m / 60) % 12 || 12) + ":" + hm(m).slice(3) + (m < 720 ? " am" : " pm");
  const time = (t) => clock(((t % 1440) + 1440) % 1440);
  const base = () => plan.rules[0].zone;
  const local = (t, z) => M.wall(t, z);
  function warning(message) {
    invalid = !!message;
    $("alert").hidden = !message;
    $("alert").textContent = message;
    for (const k of ["calendar", "link", "find", "copy", "export"]) $(k).disabled = invalid;
    if (invalid) {
      live = false;
      $("results").hidden = true;
      $("now").setAttribute("aria-pressed", "false");
    }
  }
  function makeClock() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 50 50");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML =
      '<circle cx="25" cy="25" r="23" stroke="#abc3d3" fill="#f6f9fc"/><g stroke="#698294" stroke-width="1.6">' +
      Array.from(
        { length: 12 },
        (_, i) => '<path d="M25 5v3" transform="rotate(' + 30 * i + ' 25 25)"/>',
      ).join("") +
      '</g><path d="M25 25V14" stroke-width="3.4" stroke-linecap="round"/><path d="M25 25V9" stroke-width="2.1" stroke-linecap="round"/><circle cx="25" cy="25" r="2.4" fill="#21ad8c"/>';
    return svg;
  }
  function hands(svg, m) {
    const night = m < 360 || m >= 1140;
    svg.firstElementChild.setAttribute("fill", night ? "#192f47" : "#f6f9fc");
    for (let k = 2; k < 4; k++) {
      svg.children[k].setAttribute("stroke", night ? "white" : "#15314b");
      svg.children[k].setAttribute("transform", "rotate(" + (k === 2 ? m * 0.5 : m * 6) + " 25 25)");
    }
  }
  function search() {
    const q = bare($("search").value.trim()),
      list = $("matches");
    list.replaceChildren();
    list.hidden = false;
    const hits = names.filter((n) => n.match.includes(q) && !plan.rules.some((r) => r.zone === n.zone));
    if (!hits.length && q.includes(" ")) {
      try {
        const z = canonical($("search").value.trim());
        if (!plan.rules.some((r) => r.zone === z)) hits.push({ zone: z, name: city(z) });
      } catch {}
    }
    if (q)
      hits.sort(
        (a, b) =>
          Number(bare(b.name).startsWith(q)) - Number(bare(a.name).startsWith(q)) ||
          a.name.localeCompare(b.name),
      );
    for (const item of hits.slice(0, 9)) {
      const b = button(item.name, () => {
        list.hidden = true;
        $("search").value = "";
        if (plan.rules.length === 10) {
          status("Remove a location before adding another.");
          return;
        }
        plan.rules.push(rule(item.zone));
        openIndex = -1;
        setup();
        status("Added " + item.name + ".");
      });
      b.append(node("small", "", item.zone));
      list.append(b);
    }
    if (!hits.length) list.append(node("p", "", "No new match. Try a time zone such as Asia/Dhaka."));
  }
  $("search").oninput = $("search").onfocus = search;
  $("search").onkeydown = (e) => {
    if (e.key === "Enter" && !$("matches").hidden) $("matches").querySelector("button")?.click();
    if (e.key === "ArrowDown") {
      e.preventDefault();
      $("matches").querySelector("button")?.focus();
    }
  };
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".mp-picker")) $("matches").hidden = true;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") $("matches").hidden = true;
  });
  function hoursPanel(r) {
    const panel = node("div", "mp-hours"),
      group = node("div", "lm-row"),
      days = node("div", "mp-days");
    for (const id of ["start", "end"]) {
      const l = node("label", "", id === "start" ? "Work starts" : "Work ends"),
        field = node("input");
      field.type = "time";
      field.value = hm(r[id]);
      field.onchange = () => {
        if (!field.value) {
          field.value = hm(r[id]);
          return;
        }
        r[id] = minutes(field.value);
        draw();
      };
      l.append(field);
      group.append(l);
    }
    weekday.forEach((day, i) => {
      const b = button(day, () => {
        if (r.days === 1 << i) {
          status("Keep at least one working day.");
          return;
        }
        r.days ^= 1 << i;
        b.setAttribute("aria-pressed", !!(r.days & (1 << i)));
        draw();
      });
      b.setAttribute("aria-pressed", !!(r.days & (1 << i)));
      days.append(b);
    });
    panel.append(
      group,
      days,
      node(
        "p",
        "mp-help",
        "Workdays start on the selected days. An earlier end time runs overnight. Equal times mean all day.",
      ),
    );
    return panel;
  }
  function buildRow(r, i) {
    const row = node("section", "mp-row"),
      place = node("div", "mp-place"),
      name = node("div", "mp-name"),
      clockBox = node("div", "mp-clock");
    const svg = makeClock(),
      zone = node("small"),
      stamp = node("strong"),
      when = node("small");
    name.append(node("strong", "", city(r.zone)), zone);
    clockBox.append(stamp, when);
    const hours = button("Hours", () => {
      openIndex = openIndex === i ? -1 : i;
      views.forEach((v, k) => {
        v.panel.hidden = openIndex !== k;
        v.hours.setAttribute("aria-expanded", !v.panel.hidden);
      });
    });
    hours.setAttribute("aria-label", "Hours for " + city(r.zone));
    hours.setAttribute("aria-expanded", i === openIndex);
    const remove = button("×", () => {
      plan.rules.splice(i, 1);
      openIndex = -1;
      setup();
      status("Removed " + city(r.zone) + ".");
    });
    remove.className = "mp-remove";
    remove.disabled = plan.rules.length === 1;
    remove.setAttribute("aria-label", "Remove " + city(r.zone));
    place.append(svg, name, clockBox, hours, remove);
    const track = node("div", "mp-track"),
      windowBar = node("div", "mp-window");
    track.append(windowBar);
    track.setAttribute("aria-hidden", "true");
    track.onclick = (e) => {
      const rect = track.getBoundingClientRect();
      select(
        start +
          Math.min(
            end - start - 1,
            Math.max(0, Math.round((((e.clientX - rect.left) / rect.width) * (end - start)) / 5) * 5),
          ),
      );
    };
    const labels = node("div", "mp-labels"),
      work = node("span"),
      fit = node("strong"),
      panel = hoursPanel(r);
    panel.hidden = openIndex !== i;
    labels.append(work, fit);
    row.append(place, track, labels, panel);
    $("rows").append(row);
    return { svg, zone, stamp, when, hours, track, windowBar, work, fit, panel };
  }
  function setup() {
    $("base").replaceChildren(...plan.rules.map((r, i) => new Option(city(r.zone), String(i))));
    $("rows").replaceChildren();
    views = plan.rules.map(buildRow);
    cacheKey = "";
    lastDay = "";
    draw();
  }
  function bands() {
    const k = JSON.stringify([start, end, plan.rules]);
    if (k === cacheKey) return;
    cacheKey = k;
    tables = plan.rules.map((r) => M.schedule(r, start, end - start + 7 * M.DAY + 480));
    const span = end - start;
    tables.forEach(({ off }, i) => {
      const track = views[i].track,
        colors = [];
      let a = 0,
        work = off[1] === 0;
      for (let j = 1; j <= span; j++) {
        const next = off[j] === off[j + 1];
        if (j === span || work !== next) {
          colors.push(
            (work ? "var(--work)" : "var(--rest)") + " " + (100 * a) / span + "% " + (100 * j) / span + "%",
          );
          a = j;
          work = next;
        }
      }
      track.style.background = "linear-gradient(90deg," + colors.join(",") + ")";
      track.style.setProperty("--hour", 6000 / span + "%");
    });
  }
  function draw() {
    const { t, duration, rules } = plan;
    const ref = base(),
      v = local(t, ref),
      d = M.iso(v);
    if (lastDay !== d.slice(0, 10)) {
      [start, end] = M.bounds(t, ref);
      lastDay = d.slice(0, 10);
    }
    bands();
    warning("");
    $("results").hidden = true;
    $("summary").textContent = rules.length + (rules.length === 1 ? " location" : " locations");
    $("date").value = d.slice(0, 10);
    $("time").value = d.slice(11);
    const choices = M.candidates(v, ref);
    $("repeat").hidden = choices.length < 2;
    $("fold").replaceChildren(...choices.map((a) => new Option(offset(v - a), String(a), false, a === t)));
    if (+$("duration").value !== duration) $("duration").value = duration;
    for (const b of document.querySelectorAll("#lm [data-minutes]"))
      b.setAttribute("aria-pressed", +b.dataset.minutes === duration);
    $("now").setAttribute("aria-pressed", live);
    $("clock").textContent = h24 ? "24-hour" : "12-hour";
    $("clock").title = h24 ? "Switch to 12-hour clocks" : "Switch to 24-hour clocks";
    $("caption").textContent = date(v) + " · " + city(ref);
    $("utc").textContent = M.iso(t).replace("T", " ") + " UTC";
    const span = end - start;
    $("slider").max = span - 1;
    $("slider").value = t - start;
    $("slider").setAttribute("aria-valuetext", time(v) + " " + city(ref));
    $("scale").replaceChildren(
      ...Array.from({ length: 5 }, (_, i) =>
        node("span", "", time(local(start + Math.round((span * i) / 4), ref))),
      ),
    );
    let count = 0;
    rules.forEach((r, i) => {
      const view = views[i],
        z = r.zone,
        a = local(t, z),
        b = local(t + duration, z),
        miss = M.outside(tables[i], t, duration);
      const overnight = Math.floor(a / M.DAY) !== Math.floor(b / M.DAY);
      view.zone.textContent =
        offset(a - t) +
        (b - a !== duration ? " → " + offset(b - t - duration) : "") +
        (z === home ? " · Device" : "");
      view.zone.title = z;
      view.stamp.textContent = time(a) + " – " + time(b);
      view.when.textContent = date(a) + (overnight ? " → " + date(b) : "");
      hands(view.svg, a % 1440);
      view.windowBar.style.left = (100 * (t - start)) / span + "%";
      view.windowBar.style.width = (100 * Math.min(duration, end - t)) / span + "%";
      const days =
        r.days === 62
          ? "Mon–Fri"
          : r.days === 127
            ? "Every day"
            : weekday.filter((_, k) => r.days & (1 << k)).join(" ");
      view.work.textContent =
        days +
        " · " +
        (r.start === r.end
          ? "All day"
          : clock(r.start) + "–" + clock(r.end) + (r.start > r.end ? " (+1)" : ""));
      view.fit.className = miss ? "out" : "in";
      view.fit.textContent = miss ? miss + " min outside hours" : "Within hours";
      if (!miss) count++;
    });
    $("fit").textContent = count + " of " + rules.length + " within working hours";
    $("detail").textContent =
      (t + duration > end ? "Meeting continues past this timeline. " : "") +
      (span !== 1440 ? "This day lasts " + span / 60 + " hours in " + city(ref) + ". " : "") +
      (count === rules.length
        ? "All locations fit the full meeting."
        : "Search the next seven days for a better fit.");
    status(live ? "Live · Following your device clock." : "Planning · Times shown for the selected date.");
  }

  function select(t, follow = false) {
    try {
      M.validate({ ...plan, t });
    } catch {
      warning("Choose a time between 2020 and 2099 UTC.");
      return;
    }
    live = follow;
    plan.t = t;
    draw();
  }
  function readTime() {
    try {
      const local = M.parse($("date").value, $("time").value);
      const found = M.candidates(local, base());
      if (!found.length) {
        warning(
          "This time is skipped by a clock change. Choose another time. The preview still shows your previous selection.",
        );
        return;
      }
      select(found.includes(plan.t) ? plan.t : found[0]);
    } catch (e) {
      warning(e.message);
    }
  }
  $("base").onchange = (e) => {
    const [first] = plan.rules.splice(+e.target.value, 1);
    plan.rules.unshift(first);
    openIndex = -1;
    setup();
  };
  $("date").onchange = $("time").onchange = readTime;
  $("fold").onchange = (e) => select(+e.target.value);
  $("slider").oninput = (e) => select(start + Number(e.target.value));
  $("duration").oninput = (e) => {
    const value = Number(e.target.value);
    if (!Number.isInteger(value) || value < 5 || value > 480) {
      warning("Duration must be a whole number from 5 to 480 minutes.");
      return;
    }
    plan.duration = value;
    draw();
  };
  for (const b of document.querySelectorAll("#lm [data-minutes]"))
    b.onclick = () => {
      plan.duration = +b.dataset.minutes;
      draw();
    };
  on("clock", () => {
    h24 = !h24;
    draw();
  });
  on("now", () => select(now(), true));
  on("find", () => {
    live = false;
    $("now").setAttribute("aria-pressed", "false");
    status("Showing suggested starts for the next seven days. Choose Now to resume live time.");
    const results = $("results"),
      choices = M.suggest(tables, plan.t, plan.duration);
    results.replaceChildren(
      node("strong", "", choices[0].conflicts ? "Closest matches" : "Suggested starts"),
      node("small", "", city(base()) + " time · Next seven days"),
    );
    for (const choice of choices) {
      const a = local(choice.t, base()),
        b = button(
          date(a) + " · " + time(a) + (M.candidates(a, base()).length > 1 ? " " + offset(a - choice.t) : ""),
          () => select(choice.t),
        );
      b.append(
        node(
          "small",
          "",
          choice.conflicts
            ? choice.conflicts + " outside hours · " + choice.minutes + " min total"
            : "All locations within hours",
        ),
      );
      results.append(b);
    }
    results.hidden = false;
  });
  function details() {
    return {
      title: $("title").value.trim() || "Team meeting",
      location: $("location").value.trim(),
      notes: $("notes").value.trim(),
    };
  }
  function summary() {
    const { t, duration, rules } = plan,
      { title, location, notes } = details();
    return [
      title + " · " + duration + " min",
      ...rules.map((r) => {
        const a = local(t, r.zone),
          b = local(t + duration, r.zone);
        return (
          city(r.zone) +
          " · " +
          date(a) +
          " " +
          time(a) +
          " " +
          offset(a - t) +
          " → " +
          (date(a) !== date(b) ? date(b) + " " : "") +
          time(b) +
          " " +
          offset(b - t - duration)
        );
      }),
      location,
      notes,
    ]
      .filter(Boolean)
      .join("\n");
  }
  function download(text, name, type) {
    const url = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    status("Downloaded " + name + ".");
  }
  async function copy(value, what) {
    try {
      await navigator.clipboard.writeText(value);
      status("Copied " + what + ".");
    } catch {
      window.prompt("Copy " + what, value);
    }
  }
  on("link", () => {
    const url = new URL(location.href);
    url.search = "";
    url.hash = "plan=" + encodeURIComponent(JSON.stringify(plan));
    copy(url.href, "plan link");
  });
  on("copy", () => copy(summary(), "meeting summary"));
  on("export", () => download(summary(), "meeting.txt", "text/plain"));
  on("calendar", () => {
    const uid = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const text = M.calendar({ ...plan, ...details(), uid, stamp: now() });
    download(text, "meeting.ics", "text/calendar");
  });
  function reset() {
    const zones = [
      ...new Set([home, "Europe/London", "America/New_York", "Asia/Dhaka", "Asia/Tokyo"].map(canonical)),
    ].slice(0, 4);
    plan = { t: now(), duration: 30, rules: zones.map(rule) };
    live = true;
    h24 = true;
    openIndex = -1;
    for (const id of ["title", "location", "notes", "search"]) $(id).value = "";
    $("matches").hidden = true;
    setup();
  }
  function init() {
    if (location.hash.startsWith("#plan=")) {
      try {
        if (location.hash.length > 5000) throw Error();
        plan = M.validate(JSON.parse(decodeURIComponent(location.hash.slice(6))));
        plan.rules.forEach((r) => {
          r.zone = canonical(r.zone);
        });
        plan = M.validate(plan);
        live = false;
        openIndex = -1;
        setup();
        status("Shared plan opened. Times use the selected reference location.");
        return;
      } catch {
        reset();
        status("This link is invalid or uses an unavailable time zone. Showing your default clocks.");
        return;
      }
    }
    reset();
  }
  on("reset", () => {
    if (location.hash.startsWith("#plan="))
      history.replaceState(null, "", location.pathname + location.search);
    reset();
  });
  window.addEventListener("hashchange", () => {
    if (location.hash.startsWith("#plan=")) {
      for (const id of ["title", "location", "notes", "search"]) $(id).value = "";
      $("matches").hidden = true;
      init();
    }
  });
  init();
  setInterval(() => {
    if (
      live &&
      now() !== plan.t &&
      !["mp-time", "mp-date", "mp-duration"].includes(document.activeElement.id)
    )
      select(now(), true);
  }, 1000);
})();
