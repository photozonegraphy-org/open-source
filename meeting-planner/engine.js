"use strict";
const Meeting = (() => {
  // Times are integer minutes since the Unix epoch. A wall value represents
  // the local calendar fields laid out on a timezone-free minute scale.
  const DAY = 1440,
    cache = new Map();
  function formatter(zone) {
    if (!cache.has(zone))
      cache.set(
        zone,
        new Intl.DateTimeFormat("en-GB", {
          timeZone: zone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }),
      );
    return cache.get(zone);
  }
  function wall(t, zone) {
    const p = {};
    for (const part of formatter(zone).formatToParts(t * 60000))
      if (part.type !== "literal") p[part.type] = +part.value;
    return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) / 60000;
  }
  const dayOf = (t) => Math.floor(t / DAY);
  const iso = (t) => new Date(t * 60000).toISOString().slice(0, 16);
  function parse(date, time) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
      throw Error("Enter a valid date and time.");
    const t = Date.parse(date + "T" + time + ":00Z") / 60000;
    if (!Number.isFinite(t) || iso(t) !== date + "T" + time) throw Error("Check the selected date.");
    return t;
  }
  // Round-trip each nearby offset. A gap yields no match and a fold yields two.
  function candidates(local, zone) {
    const offsets = new Set();
    for (const h of [-48, -24, 0, 24, 48]) {
      const t = local + h * 60;
      offsets.add(wall(t, zone) - t);
    }
    return [...offsets]
      .map((offset) => local - offset)
      .filter((t) => wall(t, zone) === local)
      .sort((a, b) => a - b);
  }
  function midnight(day, zone) {
    const local = day * DAY;
    const exact = candidates(local, zone);
    if (exact.length) return exact[0];
    // Midnight itself can be skipped. Locate the first representable minute.
    let lo = local - 2 * DAY,
      hi = local + 2 * DAY;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (wall(mid, zone) < local) lo = mid;
      else hi = mid;
    }
    return hi;
  }
  function bounds(t, zone) {
    const day = dayOf(wall(t, zone));
    return [midnight(day, zone), midnight(day + 1, zone)];
  }
  function working(local, rule) {
    let day = dayOf(local),
      minute = local - day * DAY;
    if (rule.start < rule.end) {
      if (minute < rule.start || minute >= rule.end) return false;
    } else if (rule.start > rule.end) {
      if (minute < rule.end) day--;
      else if (minute < rule.start) return false;
    }
    return !!(rule.days & (1 << ((((day + 4) % 7) + 7) % 7)));
  }
  // Sample offsets in hourly spans, then resolve transition spans minute by minute.
  // Prefix sums make a full-duration check constant time for each proposed start.
  function schedule(rule, start, count) {
    const off = new Uint16Array(count + 1);
    let offset = wall(start, rule.zone) - start;
    for (let i = 0; i < count;) {
      const stop = Math.min(count, i + 60),
        next = wall(start + stop, rule.zone) - (start + stop);
      const transition = next !== offset;
      for (; i < stop; i++) {
        const local = transition ? wall(start + i, rule.zone) : start + i + offset;
        off[i + 1] = off[i] + Number(!working(local, rule));
      }
      offset = next;
    }
    return { rule, start, off };
  }
  function outside(table, t, length) {
    const i = t - table.start;
    if (i < 0 || i + length >= table.off.length) throw Error("Time outside the scheduling window.");
    return table.off[i + length] - table.off[i];
  }
  function suggest(tables, from, duration, step = 15) {
    const choices = [];
    const start = from + ((step - (wall(from, tables[0].rule.zone) % step)) % step);
    for (let t = start; t < from + 7 * DAY; t += step) {
      let conflicts = 0,
        minutes = 0;
      for (const table of tables) {
        const missed = outside(table, t, duration);
        if (missed) {
          conflicts++;
          minutes += missed;
        }
      }
      choices.push({ t, conflicts, minutes });
    }
    choices.sort((a, b) => a.conflicts - b.conflicts || a.minutes - b.minutes || a.t - b.t);
    const best = [];
    for (const choice of choices) {
      if (best.every((v) => Math.abs(v.t - choice.t) >= Math.max(60, duration))) best.push(choice);
      if (best.length === 4) break;
    }
    return best;
  }
  function utc(t) {
    return iso(t).replace(/[-:]/g, "") + "00Z";
  }
  function escape(s) {
    return s
      .replace(/[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\r\n?|\n/g, "\\n")
      .replace(/[,;]/g, "\\$&");
  }
  function fold(s) {
    let line = "",
      bytes = 0;
    for (const char of s) {
      const c = char.codePointAt(0),
        size = c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4;
      if (bytes + size > 75) {
        line += "\r\n ";
        bytes = 1;
      }
      line += char;
      bytes += size;
    }
    return line;
  }
  function calendar({ t, duration, title, location, notes, uid, stamp }) {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//PhotoZone Graphy//Meeting Planner//EN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:" + uid + "@photozonegraphy.com",
      "DTSTAMP:" + utc(stamp),
      "DTSTART:" + utc(t),
      "DTEND:" + utc(t + duration),
      "SUMMARY:" + escape(title || "Meeting"),
    ];
    if (location) lines.push("LOCATION:" + escape(location));
    if (notes) lines.push("DESCRIPTION:" + escape(notes));
    lines.push("END:VEVENT", "END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }
  function validate(data) {
    if (
      !data ||
      !Array.isArray(data.rules) ||
      data.rules.length < 1 ||
      data.rules.length > 10 ||
      !Number.isInteger(data.duration) ||
      data.duration < 5 ||
      data.duration > 480 ||
      !Number.isInteger(data.t) ||
      data.t < 1577836800000 / 60000 ||
      data.t >= 4102444800000 / 60000
    )
      throw Error("Invalid meeting time or duration.");
    const rules = data.rules.map((r) => {
      if (
        !r ||
        typeof r.zone !== "string" ||
        r.zone.length > 90 ||
        !Number.isInteger(r.days) ||
        r.days < 1 ||
        r.days > 127 ||
        ![r.start, r.end].every((x) => Number.isInteger(x) && x >= 0 && x < DAY)
      )
        throw Error("Invalid working hours.");
      formatter(r.zone);
      return { zone: r.zone, start: r.start, end: r.end, days: r.days };
    });
    if (new Set(rules.map((r) => r.zone)).size !== rules.length) throw Error("Repeated time zone.");
    return { rules, duration: data.duration, t: data.t };
  }
  return {
    DAY,
    wall,
    iso,
    parse,
    candidates,
    bounds,
    working,
    schedule,
    outside,
    suggest,
    calendar,
    validate,
  };
})();
if (typeof module !== "undefined") module.exports = Meeting;
