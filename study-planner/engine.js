"use strict";
const StudyPlan = (() => {
  const DAY = 86400000;
  const iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const today = (d = new Date()) => iso(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  function check(ok, msg = "Invalid study plan.") {
    if (!ok) throw Error(msg);
  }
  function day(date) {
    check(
      typeof date === "string" && /^(19|20|21)\d\d-\d\d-\d\d$/.test(date),
      "Choose a valid date from 1900 to 2199.",
    );
    const n = Date.parse(date + "T00:00:00Z") / DAY;
    check(Number.isInteger(n) && iso(n) === date, "Check the calendar date.");
    return n;
  }
  const weekday = (d) => (((d + 3) % 7) + 7) % 7;
  const time = (n) => String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
  function minutes(s) {
    check(typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s), "Choose a daily start time.");
    return Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  }
  function sample(date = today()) {
    const d = day(date);
    return {
      version: 1,
      uid: Math.random().toString(36).slice(2, 12) || "study",
      start: date,
      clock: "17:00",
      duration: 45,
      rest: 10,
      limits: [3, 3, 3, 3, 3, 4, 2],
      pace: "spread",
      off: [],
      log: [],
      topics: ["Biology · Cell structure", "Maths · Quadratics", "History · Industrial revolution"].map(
        (name, i) => ({ id: i + 1, name, due: iso(d + [6, 9, 13][i]), count: [7, 9, 8][i], priority: 2 }),
      ),
    };
  }
  function validate(p) {
    const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
    check(
      p?.version === 1 && typeof p.uid === "string" && /^[a-z0-9]{1,24}$/.test(p.uid),
      "Open a Study Planner JSON file.",
    );
    const start = day(p.start),
      clock = minutes(p.clock);
    check(int(p.duration, 10, 120) && int(p.rest, 0, 60), "Use 10–120 study minutes and 0–60 break minutes.");
    check(
      Array.isArray(p.limits) && p.limits.length === 7 && p.limits.every((n) => int(n, 0, 12)),
      "Use 0–12 sessions per day.",
    );
    const max = Math.max(...p.limits);
    check(
      clock + max * (p.duration + p.rest) - p.rest <= 1440,
      "A session would run past midnight. Start earlier or reduce the daily limit.",
    );
    check(["spread", "early"].includes(p.pace));
    check(Array.isArray(p.topics) && int(p.topics.length, 1, 30), "Use 1–30 topics.");
    const ids = new Set();
    const topics = p.topics.map((t) => {
      check(t && int(t.id, 1, 10000000) && !ids.has(t.id));
      ids.add(t.id);
      check(
        typeof t.name === "string" &&
          t.name.trim() &&
          t.name.length <= 100 &&
          !/[\u0000-\u001f]/.test(t.name),
        "Give each topic a name.",
      );
      check(int(t.count, 1, 100), "Use 1–100 sessions per topic.");
      check([1, 2, 3].includes(t.priority), "Choose a priority.");
      check(day(t.due) - start <= 366, "Each exam must fall within 366 days of the start.");
      return { id: t.id, name: t.name, due: t.due, count: t.count, priority: t.priority };
    });
    check(Array.isArray(p.off) && p.off.length <= 366, "Use up to 366 days off.");
    const off = [...new Set(p.off.map((s) => iso(day(s))))];
    check(Array.isArray(p.log) && p.log.length <= 5000);
    const seen = new Set(),
      counts = new Map();
    const log = p.log.map((a) => {
      check(a && int(a.slot, 0, 11) && (a.id === 0 || ids.has(a.id)));
      const k = day(a.date) + ":" + a.slot;
      check(!seen.has(k));
      seen.add(k);
      counts.set(a.id, (counts.get(a.id) || 0) + 1);
      return { date: a.date, slot: a.slot, id: a.id };
    });
    for (const t of topics)
      check(
        (counts.get(t.id) || 0) <= t.count,
        "Session goal cannot be lower than completed sessions. Undo completed work in History first.",
      );
    return {
      version: 1,
      uid: p.uid,
      start: p.start,
      clock: p.clock,
      duration: p.duration,
      rest: p.rest,
      limits: [...p.limits],
      pace: p.pace,
      off,
      topics,
      log,
    };
  }
  function schedule(input, asOf = today()) {
    const p = validate(input),
      first = Math.max(day(p.start), day(asOf)),
      last = Math.max(...p.topics.map((t) => day(t.due)));
    const occupied = new Map(p.log.map((a) => [a.date + ":" + a.slot, a.id]));
    const blocked = new Set(p.off),
      slots = [],
      days = [];
    for (let d = first; d < last; d++) {
      const date = iso(d),
        limit = blocked.has(date) ? 0 : p.limits[weekday(d)];
      const row = { date, limit, items: [] };
      days.push(row);
      for (let slot = 0; slot < limit; slot++) {
        const start = minutes(p.clock) + slot * (p.duration + p.rest),
          id = occupied.get(date + ":" + slot);
        const item = {
          date,
          slot,
          start,
          end: start + p.duration,
          id: id ?? null,
          kind: id === undefined ? "free" : id ? "done" : "skip",
        };
        row.items.push(item);
        if (item.kind === "free") slots.push(item);
      }
    }
    // Reserve the maximum feasible workload per deadline before choosing a pace.
    const topics = p.topics
      .map((t) => ({ ...t, done: 0, planned: 0, last: -1 }))
      .sort((a, b) => a.due.localeCompare(b.due) || b.priority - a.priority);
    for (const a of p.log) if (a.id) topics.find((t) => t.id === a.id).done++;
    let reserved = 0,
      available = 0;
    for (const t of topics) {
      while (available < slots.length && slots[available].date < t.due) available++;
      t.capacity = available;
      t.goal = Math.min(t.count - t.done, available - reserved);
      t.short = t.count - t.done - t.goal;
      reserved += t.goal;
    }
    // When a deadline has zero slack, use this slot for that prefix only.
    // Otherwise space work across the available days or fill the earliest slots.
    let assigned = 0;
    for (const [index, item] of slots.entries()) {
      if (assigned === reserved) break;
      let left = 0,
        cutoff = Infinity,
        needed = false;
      for (const t of topics) {
        left += t.goal - t.planned;
        if (!left) continue;
        if (left >= t.capacity - index) {
          cutoff = t.capacity;
          needed = true;
          break;
        }
      }
      let best = null,
        score = -Infinity;
      for (const t of topics) {
        if (t.capacity > cutoff || t.planned >= t.goal) continue;
        const lag = (t.goal * (index + 1)) / t.capacity - t.planned;
        if (!needed && p.pace === "spread" && lag <= 0) continue;
        const consecutive = index > 0 && t.last === index - 1;
        const value =
          (p.pace === "early" ? -t.capacity : lag) + (t.priority - 1) * 0.12 - (consecutive ? 0.4 : 0);
        if (value > score) {
          score = value;
          best = t;
        }
      }
      if (!best) continue;
      item.id = best.id;
      item.kind = "planned";
      best.planned++;
      best.last = index;
      assigned++;
    }
    const planned = slots.filter((s) => s.kind === "planned");
    const done = topics.reduce((n, t) => n + t.done, 0),
      total = topics.reduce((n, t) => n + t.count, 0);
    return { first, days, topics, planned, total, done, missing: total - done - planned.length };
  }
  function events(p, r, now = new Date()) {
    const stamp = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const encode = (s) => s.replace(/[\\;,]/g, (x) => "\\" + x);
    function local(date, m) {
      return (
        (m === 1440 ? iso(day(date) + 1) : date).replaceAll("-", "") +
        "T" +
        time(m % 1440).replace(":", "") +
        "00"
      );
    }
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//PhotoZone Graphy//Study Planner//EN",
      "CALSCALE:GREGORIAN",
    ];
    for (const item of r.planned) {
      const t = r.topics.find((t) => t.id === item.id);
      lines.push(
        "BEGIN:VEVENT",
        "UID:" + p.uid + "-" + item.date + "-" + item.slot + "@photozonegraphy.com",
        "DTSTAMP:" + stamp,
        "DTSTART:" + local(item.date, item.start),
        "DTEND:" + local(item.date, item.end),
        "SUMMARY:" + encode(t.name),
        "DESCRIPTION:Study session before " + t.due,
        "END:VEVENT",
      );
    }
    lines.push("END:VCALENDAR");
    const encoder = new TextEncoder();
    return (
      lines
        .map((s) => {
          let line = "",
            n = 0;
          for (const c of s) {
            const size = encoder.encode(c).length;
            if (n + size > 75) {
              line += "\r\n ";
              n = 1;
            }
            line += c;
            n += size;
          }
          return line;
        })
        .join("\r\n") + "\r\n"
    );
  }
  function csv(r) {
    const safe = (s) => '"' + (/^\s*[=@+\-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
    return (
      "\uFEFFDate,Start,End,Topic,Exam date\r\n" +
      r.planned
        .map((s) => {
          const t = r.topics.find((t) => t.id === s.id);
          return [s.date, time(s.start), time(s.end), safe(t.name), t.due].join(",");
        })
        .join("\r\n") +
      "\r\n"
    );
  }
  return { day, iso, today, weekday, time, sample, validate, schedule, events, csv };
})();
if (typeof module !== "undefined") module.exports = StudyPlan;
