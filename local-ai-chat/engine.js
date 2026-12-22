"use strict";
const PhotoZoneChat = (() => {
  const models = [
    {
      id: "Qwen2.5-0.5B-Instruct",
      rev: "22942cb7d7ba4cc81bb4673549ca4d4614469b5e",
      bytes: 512096557,
      label: "Qwen 0.5B",
      size: "542 MB",
    },
    {
      id: "Qwen2.5-1.5B-Instruct",
      rev: "d54957e3af1be04546436e874a60fe386041b244",
      bytes: 1578954293,
      label: "Qwen 1.5B",
      size: "1.61 GB",
    },
  ];
  const cache = "pz-local-chat-q8-v1";
  const result = (source, text) => ({ source, text });
  const display = (n) => Number(n.toPrecision(12)).toString();
  const units = {};
  function define(group, names, factor = 1, offset = 0) {
    for (const k of names.split(" ")) units[k] = { group, factor, offset };
  }
  define("length", "m meter meters metre metres");
  define("length", "km kilometer kilometers kilometre kilometres", 1000);
  define("length", "cm centimeter centimeters centimetre centimetres", 0.01);
  define("length", "mm millimeters millimetres", 0.001);
  define("length", "ft feet foot", 0.3048);
  define("length", "in inch inches", 0.0254);
  define("length", "yards yd yard", 0.9144);
  define("length", "mi mile miles", 1609.344);
  define("volume", "l liter liters litre litres");
  define("volume", "ml milliliter milliliters millilitre millilitres", 0.001);
  define("volume", "cl centiliter centiliters", 0.01);
  define("volume", "dl deciliter deciliters", 0.1);
  define("mass", "kg kilogram kilograms");
  define("mass", "g grams gram", 0.001);
  define("mass", "lb lbs pound pounds", 0.45359237);
  define("mass", "oz ounce ounces", 0.028349523125);
  define("time", "sec seconds s second");
  define("time", "minutes min minute mins", 60);
  define("time", "hours hr hour hrs h", 3600);
  define("time", "day days", 86400);
  define("temperature", "c celsius");
  define("temperature", "f fahrenheit", 5 / 9, -32);
  define("temperature", "k kelvin", 1, -273.15);
  function expression(s) {
    if (s.length > 200 || !/\d/.test(s) || !/^[\d.\s()+*/-]+$/.test(s)) return null;
    const terms = s.match(/\d+(?:\.\d*)?|\.\d+|\S/g);
    let i = 0;
    function atom() {
      const v = terms[i++];
      if (v === "(") {
        const n = add();
        if (terms[i++] !== ")") throw Error();
        return n;
      }
      if (v === "-" || v === "+") return (v === "-" ? -1 : 1) * atom();
      if (!Number.isFinite(+v)) throw Error();
      return +v;
    }
    function mult() {
      let a = atom();
      while (terms[i] === "*" || terms[i] === "/") {
        const op = terms[i++],
          b = atom();
        a = op === "*" ? a * b : a / b;
      }
      return a;
    }
    function add() {
      let a = mult();
      while (terms[i] === "+" || terms[i] === "-") {
        const op = terms[i++],
          b = mult();
        a = op === "+" ? a + b : a - b;
      }
      return a;
    }
    const value = add();
    if (i !== terms.length) throw Error();
    return value;
  }

  // Calendar arithmetic uses UTC day numbers for local calendar dates so DST
  // transitions don't turn a one-day span into 23 or 25 hours.
  function calendar(q, now) {
    const day = 86400000;
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const format = (n) => new Date(n).toLocaleDateString("en-US", { dateStyle: "full", timeZone: "UTC" });
    const stamp = (s) => {
      if (s === "today") return today;
      const n = Date.parse(s + "T00:00:00Z");
      return Number.isFinite(n) && new Date(n).toISOString().slice(0, 10) === s ? n : NaN;
    };
    const reply = (s) => result("Calendar", s);
    const invalid = () => reply("Check that each date exists. Use YYYY-MM-DD.");
    const date = q.match(
      /^(?:what (?:day(?: of the week)?|date) (?:is|was|will it be on) |day of week )(\d{4}-\d\d-\d\d|tomorrow|yesterday)$/,
    );
    if (date) {
      const n = date[1] === "tomorrow" ? today + day : date[1] === "yesterday" ? today - day : stamp(date[1]);
      return Number.isFinite(n) ? reply(format(n)) : invalid();
    }
    const span = q.match(
      /^(?:how many days|days) (?:between (today|\d{4}-\d\d-\d\d) and |(until|since) )(today|\d{4}-\d\d-\d\d)$/,
    );
    if (span) {
      const a = stamp(span[1] || "today"),
        b = stamp(span[3]);
      if (!Number.isFinite(a + b)) return invalid();
      const count = Math.abs(b - a) / day;
      return reply(
        format(b) +
          " is " +
          (count
            ? count + (count === 1 ? " day" : " days") + (b > a ? " after " : " before ")
            : "the same day as ") +
          format(a) +
          ".",
      );
    }
    const offset = q.match(
      /^(?:what (?:day|date) (?:is |will it be )?)?(\d{1,5}) (days?|weeks?) (from|after|before) (today|\d{4}-\d\d-\d\d)$/,
    );
    if (offset) {
      const n = stamp(offset[4]);
      if (!Number.isFinite(n)) return invalid();
      return reply(
        format(
          n +
            day * Number(offset[1]) * (offset[2].startsWith("week") ? 7 : 1) * (offset[3] === "before" ? -1 : 1),
        ),
      );
    }
    const clock = q.match(
      /^(?:what(?:'s| is) the (?:current )?time|what time is it|time|current time) in (.+?)(?: right now| now)?$/,
    );
    if (clock) {
      const zone = clock[1].replaceAll(" ", "_");
      const list = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
      const matches = list.filter((t) => t.toLowerCase() === zone || t.toLowerCase().split("/").pop() === zone);
      const name = zone === "utc" ? "UTC" : matches.length === 1 ? matches[0] : null;
      if (!name)
        return result(
          "Device clock",
          "I can’t match that time zone. Try a name like Europe/London or Asia/Tokyo.",
        );
      return result(
        "Device clock",
        name + " · " + now.toLocaleString("en-US", { dateStyle: "full", timeStyle: "long", timeZone: name }),
      );
    }
  }
  function quick(question, now = new Date()) {
    const q = question
      .trim()
      .toLowerCase()
      .replace(/[?!.]+$/, "")
      .replace(/^(?:please |can you |could you )+/, "")
      .trim();
    if (
      /^(?:what(?:'s| is) (?:today's |the |the current )?(?:time|date)(?: today| now)?|what (?:day|time) is it(?: today| now)?|today's date|local time)$/.test(
        q,
      )
    )
      return result("Device clock", now.toLocaleString(undefined, { dateStyle: "full", timeStyle: "long" }));
    const byDate = calendar(q, now);
    if (byDate) return byDate;
    const m = q
      .replace(/^(?:what is|what's|calculate|solve|convert|how much is|work out)\s+/, "")
      .replace(/[×]/g, "*")
      .replace(/[÷]/g, "/")
      .replace(/−/g, "-")
      .replace(/\s*=$/, "")
      .trim();
    const u = m.match(/^(-?\d+(?:\.\d+)?)\s*°?([a-z]+)\s+(?:to|in|into)\s+°?([a-z]+)$/);
    if (u && Object.hasOwn(units, u[2]) && Object.hasOwn(units, u[3])) {
      const a = units[u[2]],
        b = units[u[3]];
      if (a.group !== b.group) return result("Unit converter", "These units measure different quantities.");
      const n = ((+u[1] + a.offset) * a.factor) / b.factor - b.offset;
      if (!Number.isFinite(n) || Math.abs(n) > 1e12)
        return result("Unit converter", "Use smaller values for this conversion.");
      return result("Unit converter", u[1] + " " + u[2] + " = " + display(n) + " " + u[3]);
    }
    const pct = m.match(/^(\d+(?:\.\d+)?)\s*(?:%|percent)\s*(of|off)\s*(\d+(?:\.\d+)?)$/);
    if (pct && +pct[1] <= 1e9 && +pct[3] <= 1e12) {
      const n = (+pct[3] * pct[1]) / 100;
      return result("Calculator", m + " = " + display(pct[2] === "of" ? n : pct[3] - n));
    }
    const calc = m
      .replace(/(^|[^\d,.])(\d{1,3}(?:,\d{3})+)(?=\D|$)/g, (_, lead, n) => lead + n.replaceAll(",", ""))
      .replace(/\bplus\b/g, "+")
      .replace(/\bminus\b/g, "-")
      .replace(/\b(?:times|multiplied by)\b/g, "*")
      .replace(/\bdivided by\b/g, "/")
      .replace(/(\d)\s*x\s*(?=\d)/g, "$1*");
    if (/[-+*/]/.test(calc) && /\d\s*[-+*/]|[()]|[-+*/]\s*\d.+\d/.test(calc) && !/^\d{4}-\d\d-\d\d$/.test(calc)) {
      try {
        const n = expression(calc);
        if (n !== null) {
          if (!Number.isFinite(n)) return result("Calculator", "Undefined result. Check for division by zero.");
          if (Math.abs(n) > 1e12 || /\d{14}/.test(calc))
            return result("Calculator", "These values exceed the calculator’s precision. Try smaller numbers.");
          return result(
            "Calculator",
            calc +
              " = " +
              display(
                Math.abs(n) < 1e-14 && /[-+]/.test(calc) && !/[*/]/.test(calc) && !/[.]\d{12}/.test(calc) ? 0 : n,
              ),
          );
        }
      } catch {
        return result("Calculator", "Check the expression. Use numbers, parentheses and + − × ÷.");
      }
    }
    if (
      !/\b(?:write|compose|rewrite|draft|imagine|translate|explain how|brainstorm|fictional|create a|summarize|plan|schedule|organize|remind|how (?:is|was) your day|how are you)\b/.test(
        q,
      )
    ) {
      if (
        /\b(?:latest|today'?s?|tomorrow|currently|current|right now|as of|this week|this month|this year|last night|yesterday|trending|live scores?|forecast|near me|exchange rate|stock price|breaking news|in the news|newest|search (?:the )?(?:web|internet)|browse the web)\b/i.test(
          q,
        ) ||
        /https?:\/\/|www\.|what(?:'s| is) the weather|who (?:won|is (?:the )?(?:president|prime minister|ceo))\b/.test(
          q,
        )
      )
        return result(
          "Live information",
          "I can’t check live information or open links here. Check an up-to-date source, or paste its text into Notes and search for exact passages.",
        );
      if (
        /\b(?:diagnose me|my symptoms|medication dosage|how much .* should i take|should i (?:invest|buy shares|stop taking)|medical advice|legal advice|sue someone|chest pain)\b/.test(
          q,
        )
      )
        return result(
          "Professional advice",
          "I can’t reliably assess that here. Contact a qualified professional. If there is immediate danger, seek local emergency help.",
        );
    }
    return null;
  }
  const ignore = new Set(
    "a an are as at be by can did do does for from give have how i in is it its me my of on or please s tell that the their there this to us was we what when where which who why will with would you your find show notes about and our".split(
      " ",
    ),
  );
  function terms(s) {
    return [
      ...new Set(
        (
          s
            .normalize("NFKC")
            .toLowerCase()
            .match(/[\p{L}\p{N}]+/gu) || []
        ).filter((t) => !ignore.has(t)),
      ),
    ];
  }
  function notes(text, question) {
    const query = terms(question);
    if (!query.length) return result("Notes only", "Search with a specific name, number or keyword.");
    if (query.length > 40) return result("Notes only", "Use a shorter search with up to 40 keywords.");
    const hits = [];
    for (const [i, line] of text.split(/\r\n?|\n/).entries()) {
      const words = new Set(terms(line));
      const score = query.filter((w) => words.has(w)).length;
      if (score >= Math.max(1, Math.ceil(query.length * 0.6))) hits.push({ i, line, score });
    }
    if (!hits.length)
      return result("Notes only", "I couldn’t find a matching passage in your notes. Try the exact wording.");
    const quotes = hits
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .slice(0, 4)
      .map(({ i, line, score }) => {
        const first = Math.max(
          0,
          query
            .map((t) => line.toLowerCase().indexOf(t))
            .filter((x) => x >= 0)
            .sort((a, b) => a - b)[0] || 0,
        );
        const start = Math.max(0, first - 160),
          end = start + 720;
        return (
          "Line " +
          (i + 1) +
          " · " +
          score +
          "/" +
          query.length +
          " keywords\n" +
          (start ? "…" : "") +
          line.slice(start, end) +
          (line.length > end ? "…" : "")
        );
      });
    return result("Notes only", quotes.join("\n\n"));
  }
  function context(turns, question, style) {
    const rule =
      {
        brief: "Answer briefly in plain language.",
        steps: "Explain in clear numbered steps.",
        write:
          "Help with writing. Use only supplied facts. Do not add a theme, location, date or time. Use placeholders for missing facts. Return only the requested draft.",
        learn: "Teach with a short example and one practice question.",
      }[style] || "Answer concisely.";
    const system =
      "You are PhotoZone Chat, a helpful local assistant. " +
      rule +
      " Use the user's language. You have no internet or access to files. Admit uncertainty. Never invent sources, quotations, dates, people, links or actions. Ask a clarifying question when needed.";
    const history = turns.filter((t) => t.complete && t.source !== "Notes only").slice(-6);
    return [
      { role: "system", content: system },
      ...history.flatMap((t) => [
        { role: "user", content: t.question },
        { role: "assistant", content: t.text },
      ]),
      { role: "user", content: question },
    ];
  }
  return { models, cache, context, notes, quick };
})();
if (typeof module !== "undefined") module.exports = PhotoZoneChat;
