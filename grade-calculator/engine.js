"use strict";
const GradeCalculator = (() => {
  const csv = typeof module === "undefined" ? CsvCleaner : require("../csv-cleaner/engine.js");
  const modes = ["quick", "weighted", "points"];
  const empty = () => ({ label: "", earned: "", possible: "100", weight: "" });
  function sample() {
    return {
      version: 1,
      course: "",
      mode: "weighted",
      current: "86",
      finalWeight: "30",
      exam: "100",
      target: "85",
      pending: "80",
      estimate: "85",
      rows: [
        { label: "Assignments", earned: "18", possible: "20", weight: "20" },
        { label: "Quizzes", earned: "42", possible: "50", weight: "15" },
        { label: "Midterm", earned: "86", possible: "100", weight: "35" },
      ],
    };
  }
  function validate(plan) {
    if (
      plan?.version !== 1 ||
      !modes.includes(plan.mode) ||
      !Array.isArray(plan.rows) ||
      plan.rows.length < 1 ||
      plan.rows.length > 100
    )
      throw Error("Choose a Grade Calculator plan with 1–100 rows.");
    function field(value, max = 16) {
      if (typeof value !== "string" || value.length > max) throw Error("Invalid or missing plan field.");
      return value;
    }
    const out = { version: 1, mode: plan.mode, course: field(plan.course, 100) };
    for (const key of ["current", "finalWeight", "exam", "target", "pending", "estimate"])
      out[key] = field(plan[key]);
    out.rows = plan.rows.map((r) => ({
      label: field(r?.label, 100),
      earned: field(r.earned),
      possible: field(r.possible),
      weight: field(r.weight),
    }));
    return out;
  }
  // Use hundredths and exact fractions so a threshold on a whole mark never rounds past it.
  function units(s, label, max = 100, positive = false) {
    const value = String(s).trim();
    if (
      !/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value) ||
      Number(value) > max ||
      (positive && Number(value) === 0)
    )
      throw Error(
        label +
          " must be " +
          (positive ? "greater than 0 and up to " : "between 0 and ") +
          max +
          " with at most two decimal places.",
      );
    return BigInt(Math.round(Number(value) * 100));
  }
  function ratio(n, d) {
    return Number((n * 10000000000n) / d) / 1e10;
  }
  const ceil = (n, d) => (n + d - 1n) / d;
  function calculate(input) {
    const plan = validate(input),
      mode = plan.mode;
    const target = units(plan.target, "Target"),
      estimate = units(plan.estimate, "Expected exam score");
    const exam = units(plan.exam, "Exam marks", 1000000, true);
    if (exam % 100n) throw Error("Use a whole number for total exam marks.");
    let total = 10000n,
      final,
      done = 0n,
      pending = 0n,
      num = 0n,
      den = 1n;
    if (mode === "quick") {
      final = units(plan.finalWeight, "Final weight");
      done = total - final;
      if (done) num = units(plan.current, "Current grade", 1000) * done;
    } else {
      for (const [i, row] of plan.rows.entries()) {
        const label = "Row " + (i + 1) + " · ";
        const possible = units(row.possible, label + "possible marks", 1000000, true);
        const weight = mode === "weighted" ? units(row.weight, label + "weight", 100, true) : possible;
        if (!row.earned.trim()) {
          pending += weight;
          continue;
        }
        const earned = units(row.earned, label + "earned marks", 1000000);
        if (earned > possible * 10n)
          throw Error(label + "check the score. Maximum is 10 times possible marks.");
        done += weight;
        if (mode === "points") num += earned * 10000n;
        else {
          num = num * possible + den * earned * weight * 10000n;
          den *= possible;
        }
      }
      if (mode === "points") {
        total = done + pending + exam;
        final = exam;
      } else {
        final = total - done - pending;
        if (final < 0n) throw Error("Coursework exceeds 100%. Check the weight in each row.");
      }
    }
    const pendingScore = pending ? units(plan.pending, "Expected pending score") : 0n;
    const base = num + pending * pendingScore * den;
    const divisor = total * den * 100n;
    function required(goal) {
      const delta = goal * total * den - base;
      if (delta <= 0n) return { state: "met", percent: 0, marks: 0 };
      if (delta > final * den * 10000n) return { state: "above", percent: null, marks: null };
      return {
        state: "possible",
        percent: Number(ceil(delta, final * den)) / 100,
        marks: Number(ceil(delta * (exam / 100n), final * den * 10000n)),
      };
    }
    const project = (score) => ratio(base + score * final * den, divisor);
    return {
      current: done ? ratio(num, done * den * 100n) : null,
      done: ratio(done * 100n, total),
      pending: ratio(pending * 100n, total),
      weight: ratio(final * 100n, total),
      min: project(0n),
      max: project(10000n),
      projected: project(estimate),
      meets: base + estimate * final * den >= target * total * den,
      required: required(target),
      goals: [...new Set([50, 60, 70, 75, 80, 85, 90, 95, 100, Number(target) / 100])]
        .sort((a, b) => a - b)
        .map((goal) => ({ goal, ...required(units(goal, "Goal")) })),
    };
  }
  function parse(text) {
    const rows = csv.parse(text).rows.filter((r) => r.values.some((v) => v.trim()));
    if (
      rows.length &&
      /^(assignment|name|item|category)$/i.test(rows[0].values[0].trim()) &&
      /^(earned|score)$/i.test(rows[0].values[1]?.trim())
    )
      rows.shift();
    if (!rows.length || rows.length > 100) throw Error("Choose a table containing 1–100 coursework rows.");
    const width = rows[0].values.length;
    const plan = sample();
    plan.mode = width === 4 ? "weighted" : "points";
    plan.rows = rows.map(({ values, line }) => {
      if (![3, 4].includes(width) || values.length !== width)
        throw Error("Line " + line + " needs consistent name, earned, possible and optional weight columns.");
      const [label, earned, possible, weight = ""] = values.map((v) => v.trim());
      return { label, earned, possible, weight };
    });
    calculate(plan);
    return { mode: plan.mode, rows: plan.rows };
  }
  return { sample, empty, calculate, validate, parse };
})();
if (typeof module !== "undefined") module.exports = GradeCalculator;
