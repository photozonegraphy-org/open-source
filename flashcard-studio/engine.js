const FlashStudy = (() => {
  const csv = typeof module === "undefined" ? CsvCleaner : require("../csv-cleaner/engine.js");
  const DAY = 86400000;
  function check(ok, msg = "This backup is incomplete or unsupported.") {
    if (!ok) throw Error(msg);
  }
  function field(v, max, required = true) {
    check(
      typeof v === "string" && (!required || v.trim()) && v.length <= max,
      "Check for missing fields or text longer than " + max + " characters.",
    );
    return v.trim();
  }
  function card(front, back, hint = "", tag = "") {
    return {
      front: field(front, 600),
      back: field(back, 1600),
      hint: field(hint, 300, false),
      tag: field(tag, 60, false),
      star: false,
      due: 0,
      days: 0,
    };
  }
  function deck(name, cards = []) {
    check(cards.length <= 2000, "Use up to 2,000 cards per deck.");
    return { name: field(name, 80), cards, session: null };
  }
  function parse(raw, sep = "auto") {
    check(raw.length <= 2000000, "Import up to 2 MB at a time.");
    const rows = csv.parse(raw, sep).rows.filter((row) => row.values.some((v) => v.trim()));
    if (
      rows.length &&
      /^(question|front|term|prompt)$/i.test(rows[0].values[0].trim()) &&
      /^(answer|back|definition)$/i.test(rows[0].values[1]?.trim())
    )
      rows.shift();
    check(rows.length > 0 && rows.length <= 2000, "Include between 1 and 2,000 cards.");
    return rows.map(({ values, line }) => {
      try {
        check(
          values.length >= 2 && values.length <= 4,
          "Expected question, answer and optional hint and topic columns.",
        );
        return card(...values);
      } catch (e) {
        throw Error("Line " + line + " · " + e.message);
      }
    });
  }
  function exportCSV(cards) {
    const quote = (s) => '"' + (/^\s*[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
    return (
      "\uFEFFQuestion,Answer,Hint,Topic\r\n" +
      cards.map((c) => [c.front, c.back, c.hint, c.tag].map(quote).join(",")).join("\r\n")
    );
  }
  const norm = (s) => s.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const modes = ["study", "choice", "write"];
  function eligible(c, filter, tag, now = Date.now()) {
    return (
      (!tag || tag === c.tag) &&
      (filter === "all" ||
        (filter === "star" && c.star) ||
        (filter === "due" && c.due <= now) ||
        (filter === "new" && !c.due))
    );
  }
  function start(
    cards,
    { mode = "study", filter = "all", tag = "", reverse = false, mix = false, limit = 0 } = {},
    indices,
  ) {
    const ids = indices
      ? [...indices]
      : cards.map((_, i) => i).filter((i) => eligible(cards[i], filter, tag));
    if (mix) shuffle(ids);
    const queue = ids.slice(0, limit || ids.length);
    return { mode, filter, tag, reverse, mix, limit, queue, total: queue.length, missed: [], face: false };
  }
  function sides(c, s) {
    return s.reverse ? [c.back, c.front] : [c.front, c.back];
  }
  function choices(cards, s) {
    const i = s.queue[0],
      [q, a] = sides(cards[i], s);
    const seen = new Set([norm(a)]),
      options = [a];
    const other = cards.filter((c) => norm(sides(c, s)[0]) !== norm(q));
    const focus = cards[i].tag;
    if (focus) shuffle(other).sort((x, y) => Number(y.tag === focus) - Number(x.tag === focus));
    else shuffle(other);
    for (const c of other) {
      const v = sides(c, s)[1];
      if (!seen.has(norm(v))) {
        options.push(v);
        seen.add(norm(v));
        if (options.length === 4) break;
      }
    }
    return shuffle(options);
  }
  function interval(days, grade) {
    return Math.min(365, [0, 1, Math.max(3, days * 2), Math.max(7, days * 3)][grade]);
  }
  function advance(d, result, now = Date.now()) {
    const s = d.session;
    check(s?.queue.length, "No card to review.");
    const i = s.queue[0],
      c = d.cards[i];
    if (s.mode === "study") {
      check([0, 1, 2, 3].includes(result));
      c.days = interval(c.days, result);
      c.due = now + c.days * DAY;
      if (!result) s.missed.push(i);
    } else if (!result) s.missed.push(i);
    s.queue.shift();
    s.face = false;
  }
  function restore(raw) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw Error("Choose a valid Flashcard Studio JSON backup.");
    }
    const int = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
    check(
      data?.version === 1 &&
        Array.isArray(data.decks) &&
        data.decks.length <= 50 &&
        int(data.active, data.decks.length - 1),
    );
    const decks = data.decks.map((d) => {
      check(Array.isArray(d?.cards) && d.cards.length <= 2000);
      const cards = d.cards.map((c) => {
        check(typeof c?.star === "boolean" && int(c.due, 8640000000000000) && int(c.days, 365));
        return { ...card(c.front, c.back, c.hint, c.tag), star: c.star, due: c.due, days: c.days };
      });
      const out = deck(d.name, cards),
        s = d.session;
      if (s !== null) {
        check(
          s &&
            modes.includes(s.mode) &&
            ["due", "new", "star", "all"].includes(s.filter) &&
            [s.reverse, s.mix, s.face].every((v) => typeof v === "boolean") &&
            [0, 5, 10, 20, 50].includes(s.limit),
        );
        check(Array.isArray(s.queue) && Array.isArray(s.missed) && int(s.total, cards.length));
        const ids = [...s.queue, ...s.missed];
        check(
          ids.length <= s.total &&
            new Set(ids).size === ids.length &&
            ids.every((i) => int(i, cards.length - 1)),
        );
        out.session = {
          mode: s.mode,
          filter: s.filter,
          reverse: s.reverse,
          mix: s.mix,
          face: s.face,
          tag: field(s.tag, 60, false),
          limit: s.limit,
          total: s.total,
          queue: s.queue,
          missed: s.missed,
        };
      }
      return out;
    });
    return { version: 1, active: data.active, decks };
  }
  function examples() {
    const spanish = deck(
      "Spanish · Everyday words",
      [
        ["La biblioteca", "Library", "A place to borrow books", "Places"],
        ["El cuaderno", "Notebook", "Use it for class notes", "School"],
        ["La ventana", "Window", "You can see through it", "Home"],
        ["La estación", "Station", "Where a train stops", "Places"],
        ["El lápiz", "Pencil", "It has a graphite core", "School"],
        ["La silla", "Chair", "A seat with a back", "Home"],
        ["La escuela", "School", "A place to learn", "Places"],
        ["La mochila", "Backpack", "Carry your books in it", "School"],
        ["La mesa", "Table", "A surface for meals", "Home"],
        ["La tienda", "Shop", "A place to buy things", "Places"],
        ["La regla", "Ruler", "Measures length", "School"],
        ["La puerta", "Door", "The way into a room", "Home"],
      ].map((a) => card(...a)),
    );
    const math = deck(
      "Algebra · Solve for x",
      Array.from({ length: 12 }, (_, i) => {
        const x = (i * 7 + 4) % 13,
          a = (i % 5) + 2,
          b = i + 3;
        return card(
          a + "x + " + b + " = " + (a * x + b),
          String(x),
          "Subtract " + b + " from both sides, then divide by " + a + ".",
          "Linear equations",
        );
      }),
    );
    return { version: 1, active: 0, decks: [spanish, math] };
  }
  return {
    card,
    deck,
    parse,
    exportCSV,
    norm,
    eligible,
    start,
    sides,
    choices,
    advance,
    interval,
    restore,
    examples,
  };
})();
if (typeof module !== "undefined") module.exports = FlashStudy;
