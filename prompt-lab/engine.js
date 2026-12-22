"use strict";
const PromptLab = (() => {
  const variants = ["A", "B"];
  const valid = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;
  const token = /\{\{\s*([A-Za-z][A-Za-z0-9_]{0,39})\s*\}\}/g;
  const variable = (name) =>
    valid.test(name) && !Object.hasOwn(Object.prototype, name) && !["case_name", "prototype"].includes(name);
  const defaultRules = {
    include: "",
    exclude: "",
    exact: "",
    prefix: "",
    limit: 0,
    json: false,
    keys: "",
    sensitive: false,
  };
  function check(test, msg) {
    if (!test) throw Error(msg);
  }
  function str(value, max = 16000) {
    check(typeof value === "string" && value.length <= max, "Expected text up to " + max + " characters.");
    return value;
  }
  function vars(text) {
    return [...new Set(Array.from(text.matchAll(token), (m) => m[1]))];
  }
  function names(p) {
    return vars([p.A, p.B, p.rules.include, p.rules.exclude, p.rules.exact, p.rules.prefix].join("\n"));
  }
  function fill(template, values) {
    const missing = new Set();
    let size = 0;
    const text = template.replace(token, (original, key) => {
      const value = Object.hasOwn(values, key) ? values[key] : "";
      if (!value.trim()) {
        missing.add(key);
        return original;
      }
      size += value.length;
      if (size > 64000) {
        missing.add("reduce input length");
        return original;
      }
      return value;
    });
    return { text, missing: [...missing] };
  }
  function validate(raw) {
    check(
      raw?.version === 1 && Array.isArray(raw.cases) && raw.cases.length > 0 && raw.cases.length <= 50,
      "Use a Prompt Lab project with 1 to 50 cases.",
    );
    const p = {
      version: 1,
      title: str(raw.title, 100),
      A: str(raw.A, 5000),
      B: str(raw.B, 5000),
      rules: {},
      cases: [],
    };
    for (const [k, v] of Object.entries(defaultRules)) {
      const value = raw.rules?.[k] ?? v;
      check(typeof value === typeof v, "Invalid rule.");
      if (typeof v === "string") str(value, 1500);
      p.rules[k] = value;
    }
    check(
      Number.isInteger(p.rules.limit) && p.rules.limit >= 0 && p.rules.limit <= 5000,
      "Maximum words must be an integer between 0 and 5000.",
    );
    const fields = names(p);
    check(
      fields.length <= 12 && fields.every(variable),
      "Use up to 12 different variable names with letters, numbers and underscores.",
    );
    for (const row of raw.cases) {
      check(row?.values && typeof row.values === "object" && !Array.isArray(row.values), "Invalid test inputs.");
      const entries = Object.entries(row.values);
      check(entries.length <= 50, "Too many columns.");
      const item = {
        name: str(row.name, 80),
        values: Object.fromEntries(
          entries.map(([k, v]) => {
            check(variable(k), "Use short variable names beginning with a letter.");
            return [k, str(v, 5000)];
          }),
        ),
        answers: {},
      };
      for (const key of variants) {
        const a = row.answers?.[key];
        if (!a) continue;
        item.answers[key] = {
          text: str(a.text, 32000),
          source: "Saved",
          model: str(a.model ?? "", 120),
          ms: Number.isFinite(a.ms) && a.ms >= 0 ? a.ms : null,
          tokens: Number.isInteger(a.tokens) && a.tokens >= 0 ? a.tokens : null,
        };
      }
      p.cases.push(item);
    }
    return p;
  }
  function assess(answer, rules, values) {
    const raw = answer?.text || "";
    const text = raw.trim();
    const norm = (s) => (rules.sensitive ? s.normalize("NFC") : s.normalize("NFC").toLowerCase());
    const folded = norm(text);
    const words = text ? text.split(/\s+/u).length : 0;
    const checks = [];
    const add = (label, ok) => checks.push({ label, ok });
    const pending = new Set();
    function resolve(val) {
      const f = fill(val, values);
      for (const k of f.missing) pending.add(k);
      return f.text.trim();
    }
    for (const [key, positive] of [
      ["include", true],
      ["exclude", false],
    ]) {
      for (const line of rules[key]
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)) {
        const value = resolve(line);
        add((positive ? "Contains “" : "Excludes “") + value + "”", folded.includes(norm(value)) === positive);
      }
    }
    if (rules.exact.trim()) add("Matches expected text", folded === norm(resolve(rules.exact)));
    if (rules.prefix.trim())
      add("Starts with “" + resolve(rules.prefix) + "”", folded.startsWith(norm(resolve(rules.prefix))));
    if (rules.limit > 0) add("At most " + rules.limit + " words", words <= rules.limit);
    if (rules.json || rules.keys.trim()) {
      let obj,
        ok = false;
      try {
        obj = JSON.parse(text);
        ok = true;
      } catch {}
      add("Valid JSON", ok);
      for (const k of rules.keys
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean))
        add(
          "JSON field “" + k + "”",
          !!obj && typeof obj === "object" && !Array.isArray(obj) && Object.hasOwn(obj, k),
        );
    }
    const status = !text
      ? "Pending"
      : pending.size
        ? "Missing input"
        : !checks.length
          ? "Unscored"
          : checks.every((c) => c.ok)
            ? "Pass"
            : "Fail";
    return { words, status, checks, pending: [...pending] };
  }
  function rows(p) {
    return p.cases.flatMap((row, index) =>
      variants.map((key) => {
        const result = assess(row.answers[key], p.rules, row.values);
        const a = row.answers[key] || {};
        return {
          index,
          key,
          name: row.name || "Case " + (index + 1),
          status: result.status,
          words: result.words,
          source: a.source || "",
          model: a.model || "",
          tokens: a.tokens ?? "",
          ms: a.ms ?? "",
          failed:
            result.status === "Fail"
              ? result.checks
                  .filter((x) => !x.ok)
                  .map((x) => x.label)
                  .join(" | ")
              : "",
        };
      }),
    );
  }
  function compare(results) {
    const pairs = { a: 0, b: 0, both: 0, neither: 0, unpaired: 0 };
    for (let i = 0; i < results.length; i += 2) {
      const a = results[i].status,
        b = results[i + 1].status;
      if (!["Pass", "Fail"].includes(a) || !["Pass", "Fail"].includes(b)) pairs.unpaired++;
      else if (a === b) pairs[a === "Pass" ? "both" : "neither"]++;
      else pairs[a === "Pass" ? "a" : "b"]++;
    }
    return pairs;
  }
  function parseCSV(input) {
    const s = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const data = [];
    let row = [],
      value = "",
      quoted = false,
      closed = false;
    for (let i = 0; i <= s.length; i++) {
      const c = i === s.length ? "\n" : s[i];
      if (quoted) {
        if (c !== '"') value += c;
        else if (s[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (c === "," || c === "\n") {
        row.push(value);
        value = "";
        closed = false;
        check(row.length <= 51, "Use up to 50 input columns and case_name.");
        if (c === "\n") {
          if (row.some((v) => v.trim())) data.push(row);
          check(data.length <= 51, "Use 50 cases or fewer.");
          row = [];
        }
      } else if (c === '"' && !value && !closed) quoted = true;
      else {
        check(!closed && c !== '"', "Malformed CSV quotes.");
        value += c;
      }
    }
    check(!quoted && data.length > 1, "Include a CSV header and at least one data row. Check quotes.");
    const headers = data.shift().map((x) => x.trim());
    check(
      headers.every((h) => h === "case_name" || variable(h)) && new Set(headers).size === headers.length,
      "Use unique CSV headers like input, client or case_name.",
    );
    return data.map((row, i) => {
      check(row.length === headers.length, "Wrong column count in CSV record " + (i + 2) + ".");
      const values = Object.fromEntries(headers.map((h, j) => [h, str(row[j], 5000)]));
      const name = values.case_name || "Case " + (i + 1);
      delete values.case_name;
      return { name: str(name, 80), values, answers: {} };
    });
  }
  function csv(rows) {
    const cell = (x) =>
      '"' +
      String(x)
        .replace(/^(?=\s*[=+@-])/, "'")
        .replaceAll('"', '""') +
      '"';
    return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  }
  function report(p) {
    const columns = ["name", "key", "status", "failed", "words", "source", "model", "tokens", "ms"];
    return csv([columns, ...rows(p).map((r) => columns.map((k) => r[k]))]);
  }
  function examples(i) {
    function make(title, A, B, rules, inputs) {
      return {
        version: 1,
        title,
        A,
        B,
        rules: { ...defaultRules, ...rules },
        cases: inputs.map(([name, values, a, b]) => {
          const answers = {};
          if (a) answers.A = { text: a, source: "Example" };
          if (b) answers.B = { text: b, source: "Example" };
          return { name, values, answers };
        }),
      };
    }
    switch (i) {
      case 0:
        return make(
          "Gallery delivery",
          "Write a friendly gallery delivery note to {{client}}. The download link expires on {{date}}.",
          "Write a delivery note under 25 words. Address {{client}} by name, include the exact date {{date}} and ask them to download their gallery.",
          { include: "{{client}}\n{{date}}\ndownload", limit: 25 },
          [
            [
              "Wedding gallery",
              { client: "Maya", date: "18 June" },
              "Hi Maya, your wedding gallery is ready! Please save your photos before the link expires.",
              "Hi Maya, your gallery is ready. Please download your photos by 18 June.",
            ],
            [
              "Studio portraits",
              { client: "Jules", date: "7 May" },
              "Jules, your photos are ready to download until 7 May.",
              "Hi Jules, please download your portrait gallery by 7 May.",
            ],
            [
              "Event highlights",
              { client: "Lin", date: "9 April" },
              "Your gallery is ready. The link expires on 9 April.",
              "Lin, your gallery is ready to download by 9 April.",
            ],
          ],
        );
      case 1:
        return make(
          "Ticket routing",
          "Classify the support request: {{input}}",
          "Reply with one label only. Choose Billing, Access or Feedback.\nRequest: {{input}}",
          { exact: "{{expected}}" },
          [
            ["Payment", { input: "Why was I charged twice?", expected: "Billing" }],
            ["Login", { input: "I forgot my password.", expected: "Access" }],
            ["Idea", { input: "Could you add keyboard shortcuts?", expected: "Feedback" }],
          ],
        );
      case 2:
        return make(
          "Structured extraction",
          "Extract details from {{input}}",
          "Return JSON only. Use keys city and date. Source: {{input}}",
          { json: true, keys: "city, date", include: "{{city}}" },
          [
            ["Travel", { input: "The train arrives in Oslo on 3 March.", city: "Oslo" }],
            ["Event", { input: "On 8 October we meet in Seoul.", city: "Seoul" }],
          ],
        );
      case 3:
        return make(
          "Release summary",
          "Summarize this change: {{input}}",
          "Write one release note in 18 words or fewer. Start with New: and explain the benefit. Change: {{input}}",
          { prefix: "New:", limit: 18, exclude: "amazing\nrevolutionary" },
          [
            ["Exports", { input: "Add batch exports for contact sheets." }],
            ["Editor", { input: "The editor can restore unsaved work." }],
          ],
        );
      case 4:
        return make(
          "Product description",
          "Describe {{item}}.",
          "Write a factual product description under 30 words. Mention {{item}} and {{feature}}. Do not make pricing claims.",
          { include: "{{item}}\n{{feature}}", exclude: "free\ncheapest", limit: 30 },
          [
            ["Lens", { item: "50mm lens", feature: "f/1.8" }],
            ["Bag", { item: "Camera bag", feature: "padded insert" }],
          ],
        );
      default:
        return make("New comparison", "{{input}}", "{{input}}", {}, [["Case 1", { input: "" }]]);
    }
  }
  return {
    variants,
    vars,
    names,
    variable,
    fill,
    assess,
    rows,
    compare,
    parseCSV,
    csv,
    report,
    examples,
    validate,
  };
})();
if (typeof module !== "undefined") module.exports = PromptLab;
