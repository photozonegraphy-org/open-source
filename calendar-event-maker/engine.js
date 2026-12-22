/* PhotoZone Calendar Event Maker. Times are wall-clock values until expansion. */
(function (root) {
  "use strict";
  const DAY = 86400000,
    MAX = 250;
  const fail = (message) => {
    throw Error(message);
  };
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  function day(s) {
    if (!/^(?:19|20|21)\d\d-\d\d-\d\d$/.test(s)) fail("Choose a date between 1900 and 2199.");
    const t = Date.parse(s + "T00:00:00Z");
    if (!Number.isFinite(t) || iso(t) !== s) fail("Check the calendar date.");
    return t;
  }
  function clock(s) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) fail("Use a time in HH:MM format.");
    return (+s.slice(0, 2) * 60 + +s.slice(-2)) * 60000;
  }
  const zones = new Map(),
    resolved = new Map();
  function formatter(zone) {
    if (!zones.has(zone)) {
      try {
        if (!zone || zone.length > 80 || /^[+-]/.test(zone)) throw Error();
        const f = new Intl.DateTimeFormat("en-GB", {
          timeZone: zone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
        });
        if (zones.size > 280) zones.clear();
        zones.set(zone, f);
      } catch {
        fail("Choose a valid time zone, such as Europe/London.");
      }
    }
    return zones.get(zone);
  }
  function localStamp(t, zone) {
    const p = {};
    for (const part of formatter(zone).formatToParts(t)) p[part.type] = Number(part.value);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  // Sample both sides of an offset transition and round-trip candidate instants.
  // Missing or repeated clock times must never be normalized silently.
  function instant(date, time, zone, fold = "ask") {
    const local = day(date) + clock(time),
      key = zone + "|" + local;
    if (!resolved.has(key)) {
      const candidates = new Set();
      for (const sample of [local - DAY * 2, local, local + DAY * 2]) {
        const utc = local - (localStamp(sample, zone) - sample);
        if (localStamp(utc, zone) === local) candidates.add(utc);
      }
      if (resolved.size > 2500) resolved.clear();
      resolved.set(
        key,
        [...candidates].sort((a, b) => a - b),
      );
    }
    const list = resolved.get(key),
      label = date + " " + time + " in " + zone;
    if (!list.length) fail(label + " does not exist after a clock change. Choose another time.");
    if (list.length > 1 && !["earlier", "later"].includes(fold))
      fail(label + " occurs twice. Choose Earlier or Later under Repeated clock times.");
    return fold === "later" ? list.at(-1) : list[0];
  }
  function clean(s) {
    return String(s ?? "")
      .replace(/\r\n?/g, "\n")
      .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
      .trim();
  }
  const lengths = {
    title: 180,
    location: 300,
    notes: 4000,
    url: 1000,
    zone: 80,
    date: 10,
    endDate: 10,
    start: 5,
    end: 5,
    repeat: 12,
    fold: 8,
    busy: 8,
    alarm: 5,
    count: 3,
  };
  function normalize(raw) {
    const e = {};
    for (const [key, max] of Object.entries(lengths)) {
      const v = raw[key] ?? "";
      if (typeof v !== "string" && typeof v !== "number") fail("Invalid " + key + " field.");
      e[key] = clean(v);
      if (e[key].length > max) fail(key + " exceeds " + max + " characters.");
    }
    e.allDay = raw.allDay === true;
    if (!e.title) fail("Enter an event title.");
    if (!/^[a-f0-9]{32}$/.test(raw.id) || typeof raw.id !== "string") fail("Invalid event identifier.");
    e.id = raw.id;
    if (e.url) {
      if (!/^https?:\/\/[^\s]+$/i.test(e.url)) fail("Use a full http or https link without spaces.");
      try {
        const u = new URL(e.url);
        if (u.username || u.password) throw Error();
        e.url = u.href;
      } catch {
        fail("Check the meeting link.");
      }
    }
    if (!["none", "daily", "weekly", "biweekly", "monthly"].includes(e.repeat))
      fail("Choose a supported repeat option.");
    if (!["ask", "earlier", "later"].includes(e.fold)) fail("Invalid clock change preference.");
    if (!["busy", "free"].includes(e.busy)) fail("Choose Busy or Free.");
    if (!["none", "0", "5", "10", "15", "30", "60", "120", "1440", "2880", "10080"].includes(e.alarm))
      fail("Choose a supported reminder.");
    if (e.repeat === "none") e.count = "1";
    else if (!/^\d+$/.test(e.count) || +e.count < 2 || +e.count > 100) fail("Set 2 to 100 occurrences.");
    formatter(e.zone);
    return e;
  }
  function expand(raw) {
    const e = normalize(raw),
      d = day(e.date),
      last = day(e.endDate);
    if (last < d) fail("The end date is before the start date.");
    const result = [],
      start = new Date(d);
    for (let i = 0; result.length < +e.count; i++) {
      let from;
      if (e.repeat === "monthly") {
        const next = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, start.getUTCDate());
        if (new Date(next).getUTCDate() !== start.getUTCDate()) continue;
        from = next;
      } else from = d + i * DAY * (e.repeat === "biweekly" ? 14 : e.repeat === "weekly" ? 7 : 1);
      const date = iso(from),
        endDate = iso(from + last - d);
      day(date);
      day(endDate);
      const a = e.allDay ? from : instant(date, e.start, e.zone, e.fold);
      const b = e.allDay ? from + last - d + DAY : instant(endDate, e.end, e.zone, e.fold);
      if (b <= a) fail("End must be after start. For an overnight booking, change the end date.");
      result.push({ ...e, date, endDate, a, b, number: result.length + 1 });
    }
    return result;
  }
  function schedule(rows) {
    if (!Array.isArray(rows) || !rows.length || rows.length > MAX) fail("Use 1 to 250 events.");
    const seen = new Set(),
      events = [];
    rows.forEach((raw, i) => {
      try {
        if (seen.has(raw.id)) fail("Duplicate event identifier.");
        seen.add(raw.id);
        events.push(...expand(raw));
        if (events.length > MAX) fail("Limit the schedule to 250 occurrences.");
      } catch (err) {
        fail("Event " + (i + 1) + " · " + err.message);
      }
    });
    events.sort((a, b) => a.a - b.a);
    for (let i = 0; i < events.length; i++) {
      const a = events[i];
      if (a.busy === "free" || a.allDay) continue;
      for (let j = i + 1; j < events.length && events[j].a < a.b; j++) {
        const b = events[j];
        if (b.busy === "busy" && !b.allDay) a.conflict = b.conflict = true;
      }
    }
    return events;
  }
  function escapeText(s) {
    return clean(s)
      .replace(/[\\;,]/g, (c) => "\\" + c)
      .replace(/\n/g, "\\n");
  }
  function foldLine(s) {
    let out = "",
      bytes = 0;
    for (const char of s) {
      const cp = char.codePointAt(0),
        n = cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
      if (bytes + n > 75) {
        out += "\r\n ";
        bytes = 1;
      }
      out += char;
      bytes += n;
    }
    return out;
  }
  const stamp = (t) =>
    new Date(t)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");
  function calendar(rows, now = Date.now()) {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//PhotoZone Graphy//Calendar Event Maker//EN",
      "CALSCALE:GREGORIAN",
    ];
    for (const e of schedule(rows)) {
      lines.push(
        "BEGIN:VEVENT",
        "UID:" + e.id + "-" + e.number + "@photozonegraphy.com",
        "DTSTAMP:" + stamp(now),
        "SUMMARY:" + escapeText(e.title),
      );
      for (const [k, t] of [
        ["DTSTART", e.a],
        ["DTEND", e.b],
      ])
        lines.push(k + (e.allDay ? ";VALUE=DATE:" + iso(t).replaceAll("-", "") : ":" + stamp(t)));
      if (e.location) lines.push("LOCATION:" + escapeText(e.location));
      if (e.url) lines.push("URL:" + e.url);
      const desc = [e.notes, e.url].filter(Boolean).join("\n\n");
      if (desc) lines.push("DESCRIPTION:" + escapeText(desc));
      lines.push("TRANSP:" + (e.busy === "free" ? "TRANSPARENT" : "OPAQUE"));
      if (e.alarm !== "none")
        lines.push(
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          "TRIGGER:" + (+e.alarm ? "-" : "") + "PT" + Number(e.alarm) + "M",
          "DESCRIPTION:" + escapeText(e.title),
          "END:VALARM",
        );
      lines.push("END:VEVENT");
    }
    return [...lines, "END:VCALENDAR", ""].map(foldLine).join("\r\n");
  }
  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(
      "",
    );
  }
  function blank(date, zone) {
    return {
      id: id(),
      title: "",
      location: "",
      url: "",
      notes: "",
      date,
      endDate: date,
      zone,
      start: "10:00",
      end: "11:00",
      allDay: false,
      fold: "ask",
      alarm: "none",
      busy: "busy",
      repeat: "none",
      count: "2",
    };
  }
  const columns = [
    "title",
    "date",
    "start",
    "end",
    "endDate",
    "zone",
    "location",
    "notes",
    "url",
    "allDay",
    "alarm",
    "repeat",
    "count",
    "busy",
    "fold",
  ];
  function importCsv(text, papa, zone) {
    const data = papa.parse(text, { skipEmptyLines: "greedy", delimiter: ",", preview: MAX + 2 });
    if (data.errors.length) fail("Invalid CSV. Check quotes around fields.");
    const header = data.data.shift()?.map((h) => h.trim().toLowerCase()) || [];
    if (!header.includes("title") || !header.includes("date") || new Set(header).size !== header.length)
      fail("Use a header with title and date, without duplicate columns.");
    const keys = header.map((h) => columns.find((k) => k.toLowerCase() === h));
    if (keys.includes(undefined)) fail("Unknown CSV column. Follow the sample file.");
    const rows = data.data.map((values, i) => {
      if (values.length !== keys.length) fail("Column count mismatch on record " + (i + 1) + ".");
      const raw = Object.fromEntries(values.map((v, j) => [keys[j], v.trim()]).filter(([, v]) => v));
      if (raw.allDay && !/^(true|false|yes|no|1|0)$/i.test(raw.allDay)) fail("Use true or false in allDay.");
      raw.allDay = /^(true|yes|1)$/i.test(raw.allDay);
      if (!raw.allDay && (!raw.start || !raw.end)) fail("Enter start and end times for record " + (i + 1) + ".");
      if (raw.repeat && raw.repeat !== "none" && !raw.count) fail("Set a count for each repeated event.");
      return { ...blank(raw.date, zone), ...raw };
    });
    schedule(rows);
    return rows;
  }
  const api = {
    instant,
    localStamp,
    day,
    iso,
    DAY,
    MAX,
    normalize,
    schedule,
    calendar,
    foldLine,
    blank,
    columns,
    id,
    importCsv,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PZCalendar = api;
})(globalThis);
