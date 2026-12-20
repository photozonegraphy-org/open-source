(() => {
  "use strict";
  const E = GradeCalculator,
    $ = (id) => document.getElementById("gc-" + id),
    key = "pz.grade-plan.v1",
    modes = ["quick", "weighted", "points"];
  const fields = ["course", "current", "finalWeight", "exam", "estimate", "target", "pending"];
  const number = (n) => String(+n.toFixed(2)),
    pct = (n) => number(n) + "%",
    note = (s) => ($("note").textContent = s);
  let plan = E.sample(),
    result,
    source = null;
  const compact = document.createElement("div");
  compact.id = "gc-compact";
  $("coursework").after(compact);
  $("inputs").addEventListener("input", () => {
    if ($("note").textContent.startsWith("Example scores")) note("");
  });
  function readPlan(raw) {
    const p = E.validate(JSON.parse(raw));
    E.calculate(p);
    if (!/^\d+(\.\d)?$/.test(p.estimate)) throw Error("Check expected exam score.");
    p.estimate = String(+p.estimate);
    return p;
  }
  try {
    source = localStorage.getItem(key);
    if (source !== null) {
      plan = readPlan(source);
      $("remember").checked = true;
    } else note("Example scores · Enter your marks or choose Start fresh.");
  } catch {
    note("No saved plan could be loaded. Showing example scores.");
  }
  function persist() {
    if (!$("remember").checked || !result) return;
    try {
      if (localStorage.getItem(key) !== source) throw Error();
      const next = JSON.stringify(plan);
      localStorage.setItem(key, next);
      source = next;
    } catch {
      $("remember").checked = false;
      note("Could not update browser storage. Check other tabs and use Save plan to keep this copy.");
    }
  }
  $("remember").onchange = () => {
    if ($("remember").checked) {
      note("This browser will remember the last valid plan.");
      persist();
    } else
      try {
        localStorage.removeItem(key);
        source = null;
        note("Browser copy removed.");
      } catch {
        note("Unable to clear storage. Check browser settings.");
      }
  };
  function drawRows() {
    $("list").replaceChildren();
    plan.rows.forEach((row, i) => {
      const line = document.createElement("div");
      line.className = "gc-row";
      for (const field of ["label", "earned", "possible", "weight"]) {
        const label = document.createElement("label"),
          input = document.createElement("input");
        const title = { label: "Item", earned: "Earned", possible: "Possible", weight: "Weight (%)" }[field];
        label.className = "gc-" + field;
        const span = document.createElement("span");
        span.textContent = title;
        input.type = "text";
        input.value = row[field];
        input.maxLength = field === "label" ? 100 : 16;
        input.setAttribute("aria-label", title + " " + (i + 1));
        if (field !== "label") input.inputMode = "decimal";
        input.placeholder = field === "label" ? "Item " + (i + 1) : field === "earned" ? "Pending" : "—";
        input.oninput = () => {
          row[field] = input.value;
          update();
        };
        label.append(span, input);
        line.append(label);
      }
      const score = document.createElement("strong"),
        remove = document.createElement("button");
      score.id = "gc-score" + i;
      score.className = "gc-score";
      remove.textContent = "×";
      remove.title = "Remove item " + (i + 1);
      remove.setAttribute("aria-label", remove.title);
      remove.onclick = () => {
        plan.rows.splice(i, 1);
        if (!plan.rows.length) plan.rows.push(E.empty());
        drawRows();
        update();
      };
      line.append(score, remove);
      $("list").append(line);
    });
    $("add").disabled = plan.rows.length >= 100;
  }
  function show() {
    fields.forEach((k) => ($(k).value = plan[k]));
    modes.forEach((k) => $(k).setAttribute("aria-pressed", k === plan.mode));
    $("coursework").hidden = plan.mode === "quick";
    $("known").hidden = plan.mode !== "quick";
    $("coursework").classList.toggle("gc-no-weight", plan.mode === "points");
    $("how").textContent = {
      quick: "Use your average before the final. This mode ignores the coursework table.",
      weighted:
        "Enter each item’s share of the whole course. The remaining weight goes to the final. Leave ungraded scores blank.",
      points:
        "Each mark counts equally. Your exam and coursework marks determine their weights. Leave ungraded scores blank.",
    }[plan.mode];
    drawRows();
    update();
  }
  function graph(r) {
    const min = Math.max(0, Math.floor((Math.min(r.min, +plan.target) - 3) / 5) * 5);
    const max = Math.ceil((Math.max(r.max, +plan.target) + 3) / 5) * 5;
    const y = (v) => +(124 - ((v - min) / (max - min)) * 104).toFixed(3),
      x = 48 + 2.36 * Number(plan.estimate);
    const grid = [min, (max + min) / 2, max]
      .map(
        (v) =>
          '<path d="M48 ' +
          y(v) +
          'H284" stroke="#dce6ec"/><text x="41" y="' +
          (y(v) + 4) +
          '" text-anchor="end">' +
          pct(v) +
          "</text>",
      )
      .join("");
    $("chart").innerHTML =
      '<svg role="img" aria-label="Projected course grade ' +
      pct(r.projected) +
      " at " +
      pct(+plan.estimate) +
      ' on the final" viewBox="0 0 312 158">' +
      grid +
      '<path d="M48 ' +
      y(r.min) +
      "L284 " +
      y(r.max) +
      'V124H48Z" fill="#159c82" opacity=".09"/>' +
      '<path d="M48 ' +
      y(+plan.target) +
      'H284" fill="none" stroke="#aa4f21" stroke-width="1.6" stroke-dasharray="5 4"/>' +
      '<path d="M48 ' +
      y(r.min) +
      "L284 " +
      y(r.max) +
      '" stroke="#00715a" stroke-width="2.5"/>' +
      '<path d="M' +
      x +
      " " +
      y(r.projected) +
      'V124" stroke="#16705e" stroke-dasharray="3 3"/><circle cx="' +
      x +
      '" cy="' +
      y(r.projected) +
      '" r="5" fill="#006c55" stroke="white" stroke-width="2"/>' +
      '<g text-anchor="middle"><text x="48" y="145">0%</text><text x="166" y="145">50% on final</text><text x="284" y="145">100%</text></g></svg><div class="gc-key"><span>Course grade</span><span>Target ' +
      pct(+plan.target) +
      "</span></div>";
  }
  function line(g) {
    return [
      pct(g.goal),
      g.state === "above" ? "Out of reach" : g.state === "met" ? "Already met" : pct(g.percent),
      g.marks === null ? "—" : g.marks + " / " + Number(plan.exam),
    ];
  }
  function update() {
    const quick = plan.mode === "quick";
    $("forecast").textContent = pct(+plan.estimate);
    $("pendingLabel").hidden = quick || !plan.rows.some((row) => !row.earned.trim());
    plan.rows.forEach((row, i) => {
      const n = (Number(row.earned) / Number(row.possible)) * 100;
      $("score" + i).textContent = !row.earned.trim()
        ? "Pending"
        : Number.isFinite(n) && n >= 0 && n <= 1000
          ? pct(n)
          : "—";
    });
    try {
      result = E.calculate(plan);
    } catch (e) {
      result = null;
      $("message").textContent = e.message;
    }
    $("message").hidden = !!result;
    $("output").hidden = !result;
    $("csv").disabled = $("print").disabled = $("download").disabled = !result;
    $("remaining").textContent = "";
    $("table").replaceChildren();
    if (!result) {
      compact.textContent = $("message").textContent;
      compact.className = "gc-invalid";
      return;
    }
    const r = result,
      w = r.required;
    compact.className = "";
    compact.textContent =
      "Current average · " +
      (r.current === null ? "No scores" : pct(r.current)) +
      "   /   Final needed · " +
      (w.state === "above" ? "Out of reach" : w.state === "met" ? "Already met" : pct(w.percent));
    $("remaining").textContent = "Final weight · " + pct(r.weight);
    $("title").textContent = "Needed for " + pct(+plan.target) + " overall";
    $("summary").textContent =
      w.state === "above" ? "Out of reach" : w.state === "met" ? "Already met" : pct(w.percent);
    $("marks").textContent =
      w.state === "above"
        ? "Highest possible grade with these assumptions is " + pct(r.max) + "."
        : w.state === "met"
          ? "Even 0% on the exam would meet your target under this plan."
          : "At least " + w.marks + " out of " + Number(plan.exam) + " whole marks";
    $("average").textContent = r.current === null ? "No scores yet" : pct(r.current);
    for (const k of ["done", "min", "max", "weight"]) $(k).textContent = pct(r[k]);
    $("missing").textContent = pct(r.pending);
    $("projection").textContent = pct(r.projected);
    $("verdict").textContent =
      "At " +
      pct(+plan.estimate) +
      " on the final, you " +
      (r.meets ? "meet" : "fall short of") +
      " your target." +
      (r.pending ? " Pending work is estimated at " + pct(+plan.pending) + "." : "");
    $("formula").textContent =
      "Projected grade = " +
      pct(r.min) +
      " from coursework + " +
      pct(+plan.estimate) +
      " × " +
      pct(r.weight) +
      " exam weight. Displayed grades are rounded. Required scores round up.";
    graph(r);
    for (const g of r.goals) {
      const tr = document.createElement("tr");
      tr.classList.toggle("gc-active", g.goal === +plan.target);
      for (const v of line(g)) {
        const td = document.createElement("td");
        td.textContent = v;
        tr.append(td);
      }
      $("table").append(tr);
    }
    persist();
  }
  fields.forEach(
    (k) =>
      ($(k).oninput = () => {
        plan[k] = $(k).value;
        update();
      }),
  );
  modes.forEach(
    (m) =>
      ($(m).onclick = () => {
        plan.mode = m;
        show();
      }),
  );
  $("add").onclick = () => {
    plan.rows.push(E.empty());
    drawRows();
    update();
    $("list").lastChild.querySelector("input").focus();
  };
  function dialog(title, text, button, run, paste = false) {
    $("dialog-title").textContent = title;
    $("details").textContent = text;
    $("error").textContent = "";
    $("source").hidden = !paste;
    $("source").value = "";
    $("confirm").textContent = button;
    $("form").onsubmit = (e) => {
      e.preventDefault();
      try {
        const p = run();
        plan = p;
        note(title === "Example scores" ? "Example scores · Enter your marks or choose Start fresh." : "");
        show();
        $("dialog").close();
      } catch (err) {
        $("error").textContent = err.message;
      }
    };
    $("dialog").showModal();
  }
  $("close").onclick = () => $("dialog").close();
  $("sample").onclick = () =>
    dialog("Example scores", "Replace your current plan with example scores?", "Load example", E.sample);
  $("clear").onclick = () =>
    dialog(
      "Start fresh",
      "Replace your current course and scores? Save a plan first to keep your work.",
      "Start fresh",
      () => ({ ...E.sample(), mode: "quick", current: "", rows: [E.empty()] }),
    );
  function save(name, content, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("download").onclick = () => save("grade-plan.json", JSON.stringify(plan, null, 2), "application/json");
  $("csv").onclick = () =>
    save(
      "exam-targets.csv",
      "Course target,Minimum exam score,Whole marks required,Exam total\r\n" +
        result.goals
          .map((g) => [...line(g).slice(0, 2), g.marks ?? "", Number(plan.exam)].join(","))
          .join("\r\n"),
      "text/csv",
    );
  $("print").onclick = () => window.print();
  function merged(table) {
    return { ...plan, ...table };
  }
  $("paste").onclick = () =>
    dialog(
      "Paste coursework",
      "Replace coursework with up to 100 rows. Use Item, Earned, Possible for points. Add Weight as a fourth column for weighted grades.",
      "Replace coursework",
      () => merged(E.parse($("source").value)),
      true,
    );
  async function importFile(file) {
    if (!file) return;
    try {
      if (file.size > 1000000) throw Error("Choose a CSV, TSV or JSON file under 1 MB.");
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (/\.json$/i.test(file.name)) {
        const p = readPlan(text);
        dialog(
          "Open grade plan",
          "Replace the current plan with " + (p.course || "this course") + "?",
          "Open plan",
          () => p,
        );
      } else {
        const table = E.parse(text);
        dialog(
          "Import coursework",
          "Replace the coursework table with " +
            table.rows.length +
            " rows in " +
            table.mode +
            " mode? Check the exam marks and target after import.",
          "Import",
          () => merged(table),
        );
      }
    } catch (e) {
      note("Import failed. " + e.message);
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    importFile(e.target.files[0]);
    e.target.value = "";
  };
  const root = document.getElementById("lm");
  root.ondragover = (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      root.classList.add("lm-drop");
    }
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      root.classList.remove("lm-drop");
      if (!$("dialog").open) importFile(e.dataTransfer.files[0]);
    }
  };
  show();
})();
