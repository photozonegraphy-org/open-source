const A = require("node:assert/strict"),
  E = require("./engine.js");
const run = (p) => E.calculate({ ...E.sample(), ...p });
const close = (a, b) => A.ok(Math.abs(a - b) < 1e-8, a + " vs " + b);
const sample = run({});
A.deepEqual(sample.required, { state: "possible", percent: 81, marks: 81 });
close(sample.current, 60.7 / 0.7);
close(sample.projected, 86.2);
const quick = { mode: "quick", current: "80", target: "85", finalWeight: "30", exam: "60" };
A.deepEqual(run(quick).required, { state: "possible", percent: 96.67, marks: 58 });
A.equal(run({ ...quick, finalWeight: "0" }).required.state, "above");
A.equal(run({ ...quick, finalWeight: "0", target: "80" }).required.state, "met");
A.equal(run({ ...quick, finalWeight: "100", current: "" }).current, null);
const table = E.parse('Item,Earned,Possible\n"Test, one",70,80\nEssay,,20');
A.equal(table.mode, "points");
const p = run({ ...table, exam: "50", pending: "75", target: "80" });
A.equal(p.current, 87.5);
A.equal(p.required.marks, 35);
table.rows[1].earned = "0";
A.equal(run(table).current, 70);
const weighted = E.parse("Item\tEarned\tPossible\tWeight\nExam\t30\t40\t40\nLab\t\t50\t25");
A.equal(run(weighted).min, 50);
A.equal(run(weighted).weight, 35);
for (const v of ["", "x,1", "x,1,0", "x,1,2,101", "x,1,2,52\ny,1,2,49", "one,1,2\ntwo,3,4,5", "x,1.234,5"])
  A.throws(() => E.parse(v));
for (const v of ["-1", "1e2", "0.1", "Infinity", "NaN", "", "0"]) A.throws(() => run({ exam: v }));
for (const v of ["-1", "100.1", "", ":", "0.001"]) A.throws(() => run({ target: v }));
for (let i = 1; i <= 1500; i++) {
  const weight = (i % 100) + 1,
    grade = (i * 17) % 101,
    goal = (i * 37) % 101,
    marks = (i % 117) + 1;
  const r = run({
    mode: "quick",
    current: String(grade),
    target: String(goal),
    exam: String(marks),
    finalWeight: String(weight),
  });
  let first = null;
  for (let m = 0; m <= marks; m++)
    if (grade * (100 - weight) * marks + 100 * m * weight >= goal * 100 * marks) {
      first = m;
      break;
    }
  A.equal(r.required.marks, first);
}
const full = run({
  rows: Array.from({ length: 100 }, (_, i) => ({
    label: "",
    earned: "1",
    possible: String(999999 - i),
    weight: "1",
  })),
});
A.equal(full.weight, 0);
A.ok(full.current > 0);
console.log("Grade scenarios, 1500 threshold checks, table parsing and boundary cases passed");
