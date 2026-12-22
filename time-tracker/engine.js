/* PhotoZone Time Tracker • MIT */
(function (root) {
  "use strict";
  const I =
    typeof module !== "undefined" && module.exports ? require("../invoice-maker/engine.js") : root.Invoice;
  const fail = (m) => {
    throw Error(m);
  };
  const pad = (n) => String(n).padStart(2, "0");
  const clock = (seconds) =>
    [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(":");
  function today(d = new Date()) {
    return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
  }
  const week = (date) => I.addDays(date, -((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7));
  function duration(input) {
    const m = /^(\d{1,3}):([0-5]\d)(?::([0-5]\d))?$/.exec(input.trim());
    if (!m) fail("Use hours and minutes such as 1:30 or include seconds as 1:30:25.");
    return +m[1] * 3600 + +m[2] * 60 + (+m[3] || 0);
  }
  function span(start, end, pause) {
    if (!start || !end || !/^\d{1,4}$/.test(String(pause)))
      fail("Enter both times and a whole number of break minutes.");
    let seconds = duration(end) - duration(start);
    if (seconds < 0) seconds += 86400;
    seconds -= Number(pause) * 60;
    if (seconds <= 0) fail("Check times and break length. Work time must be positive.");
    return seconds;
  }
  function text(s, n) {
    if (typeof s !== "string" || s.length > n || /[\x00-\x1f]/.test(s)) fail("Check the time entry fields.");
    return s.trim();
  }
  function entry(r, code) {
    if (!I.currencies.includes(code)) fail("Choose a supported currency.");
    const task = text(r.task, 150),
      client = text(r.client, 90),
      project = text(r.project, 90),
      rate = text(r.rate, 20);
    if (!task) fail("Describe the work first.");
    if (typeof r.date !== "string") fail("Choose a work date.");
    const date = I.addDays(r.date, 0);
    if (!Number.isInteger(r.seconds) || r.seconds < 1 || r.seconds >= 3600000)
      fail("Use a duration from one second to 999:59:59.");
    if (typeof r.billable !== "boolean" || typeof r.billed !== "boolean" || (r.billed && !r.billable))
      fail("Check the billing status.");
    I.parse(rate, I.digits(code), "Hourly rate");
    return { date, task, client, project, seconds: r.seconds, billable: r.billable, billed: r.billed, rate };
  }
  function elapsed(timer, now) {
    if (timer.since !== null && timer.since > now)
      fail("Your clock moved back. Check the system time before continuing.");
    return timer.ms + (timer.since === null ? 0 : now - timer.since);
  }
  function validate(raw) {
    if (
      !raw ||
      raw.type !== "photozone-timesheet" ||
      raw.version !== 1 ||
      !I.currencies.includes(raw.currency) ||
      !Array.isArray(raw.rows) ||
      raw.rows.length > 5000
    )
      fail("Choose a Time Tracker backup with up to 5,000 entries.");
    const currency = raw.currency,
      rows = raw.rows.map((r) => entry(r, currency));
    let timer = null;
    if (raw.timer !== null) {
      const { row, since, ms } = raw.timer;
      if (
        rows.length === 5000 ||
        !Number.isSafeInteger(ms) ||
        ms < 0 ||
        (since !== null && (!Number.isSafeInteger(since) || since < 0))
      )
        fail("Invalid timer in local storage.");
      timer = { row: entry(row, currency), since, ms };
    }
    return { type: raw.type, version: 1, currency, rows, timer };
  }
  const charge = (r, code) =>
    r.billable ? (I.parse(r.rate, I.digits(code), "Rate") * BigInt(r.seconds) + 1800n) / 3600n : 0n;
  function totals(rows, code) {
    let seconds = 0,
      billable = 0,
      total = 0n,
      open = 0n;
    for (const r of rows) {
      seconds += r.seconds;
      if (r.billable) {
        billable += r.seconds;
        const amount = charge(r, code);
        total += amount;
        if (!r.billed) open += amount;
      }
    }
    return { seconds, billable, total, open };
  }
  const decimal = (n, code) => I.format(n, code).replaceAll(",", "");
  function invoice(rows, code, date) {
    const jobs = rows.filter((r) => r.billable && !r.billed);
    if (!jobs.length) fail("No unbilled work in this view.");
    if (!jobs[0].client || jobs.some((r) => r.client !== jobs[0].client))
      fail("Filter to one named client before creating a draft.");
    if (jobs.length > 100) fail("Narrow the date range to 100 unbilled entries or fewer.");
    const d = I.defaults(date);
    d.currency = code;
    d.client = jobs[0].client;
    d.items = jobs.map((r) => ({
      description: [r.date, r.project, r.task, clock(r.seconds) + " at " + r.rate + " " + code + "/h"]
        .filter(Boolean)
        .join(" · "),
      qty: "1",
      rate: decimal(charge(r, code), code),
    }));
    const document = I.validate(d);
    I.calculate(document);
    return { version: 1, document };
  }
  function csv(rows, code) {
    const safe = (s) => (/^[\s\uFEFF]*[=+\-@＝＋－＠]/u.test(s) ? "'" + s : s);
    return [
      ["Date", "Client", "Project", "Task", "Duration", "Seconds", "Status", "Currency", "Hourly rate", "Amount"],
      ...rows.map((r) => [
        r.date,
        safe(r.client),
        safe(r.project),
        safe(r.task),
        clock(r.seconds),
        r.seconds,
        r.billable ? (r.billed ? "Billed" : "Unbilled") : "Non-billable",
        code,
        r.billable ? r.rate : "",
        decimal(charge(r, code), code),
      ]),
    ];
  }
  const api = { clock, today, week, duration, span, entry, elapsed, validate, charge, totals, invoice, csv };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TimeLog = api;
})(globalThis);
