"use strict";
(() => {
  const P = PromptLab,
    root = document.getElementById("pl"),
    $ = (id) => document.getElementById("pl-" + id);
  const local = window.photoZoneLabClient;
  let p = P.examples(0),
    current = 0,
    mode = "edit",
    starter = "0",
    dirty = false,
    controller = null,
    fieldList = [];
  const row = () => p.cases[current];
  const ruleIds = Object.keys(p.rules);
  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  function status(msg, bad = false) {
    $("status").textContent = msg;
    $("status").classList.toggle("pl-bad", bad);
  }
  const grade = (s) => (s === "Pass" ? "pl-good" : s === "Fail" || s === "Missing input" ? "pl-bad" : "");
  const fieldName = (k) => k.replaceAll("_", " ");
  const approve = () => !dirty || confirm("Replace this project? Save a project file first to keep your edits.");
  const count = (value) => value.length.toLocaleString();
  function toggle(next) {
    mode = next;
    for (const b of root.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === next);
    for (const id of ["edit", "rules", "report"]) $(id).hidden = id !== next;
    if (mode === "report") report();
  }
  function selectCase(index) {
    current = index;
    fields(true);
    display();
    toggle("edit");
    status("Case " + (index + 1) + " of " + p.cases.length + " · " + row().name);
  }
  function list() {
    const scroll = $("cases").scrollTop;
    $("cases").replaceChildren(
      ...p.cases.map((c, i) => {
        const b = node("button");
        b.setAttribute("aria-pressed", i === current);
        b.append(node("b", i + 1 + ". " + (c.name || "Untitled")));
        const pair = node("small");
        for (const v of P.variants) {
          const { status: s } = P.assess(c.answers[v], p.rules, c.values);
          const el = node("span", v + (s === "Pass" ? " ✓" : s === "Fail" ? " ×" : " –") + " ", grade(s));
          el.title = v + " · " + s;
          pair.append(el);
        }
        b.append(pair);
        b.onclick = () => selectCase(i);
        b.disabled = !!controller;
        return b;
      }),
    );
    $("cases").scrollTop = scroll;
    $("remove").disabled = !!controller || p.cases.length === 1;
    $("add").disabled = $("duplicate").disabled = !!controller || p.cases.length >= 50;
  }
  function fields(force = false) {
    const names = P.names(p);
    if (!force && names.join() === fieldList.join()) return;
    fieldList = names;
    const labels = names.map((k) => {
      const label = node("label", fieldName(k)),
        input = node("textarea");
      input.rows = 2;
      input.maxLength = 5000;
      input.value = row().values[k] || "";
      input.dataset.field = k;
      input.oninput = () => {
        row().values[k] = input.value;
        for (const v of P.variants) if (P.vars(p[v]).includes(k)) delete row().answers[v];
        dirty = true;
        display();
        status("Input changed. Replies for affected prompts in this case were cleared.");
      };
      label.append(input);
      return label;
    });
    $("fields").replaceChildren(...labels);
  }
  function display() {
    $("name").value = row().name;
    for (const v of P.variants) {
      const a = row().answers[v],
        f = P.fill(p[v], row().values);
      const result = P.assess(a, p.rules, row().values),
        unready = f.missing.length || !f.text.trim();
      $("preview" + v).textContent = f.text;
      $("info" + v).textContent = f.missing.length
        ? "Missing " + f.missing.join(", ")
        : count(f.text) + " characters";
      $("copy" + v).disabled = !!unready || !!controller;
      $("clear" + v).disabled = !a || !!controller;
      if ($("reply" + v).value !== (a?.text || "")) $("reply" + v).value = a?.text || "";
      $("source" + v).textContent = a
        ? [
            a.source,
            a.model,
            a.ms != null ? Math.round(a.ms) + " ms" : "",
            a.tokens != null ? a.tokens + " tokens" : "",
          ]
            .filter(Boolean)
            .join(" · ")
        : "";
      $("length" + v).textContent = result.words + " words · " + count(a?.text || "") + " characters";
      const s = result.status,
        scored = s === "Pass" || s === "Fail";
      $("score" + v).className = "pl-score " + grade(s);
      $("score" + v).textContent =
        s +
        (scored ? " · " + result.checks.filter((c) => c.ok).length + "/" + result.checks.length + " checks" : "");
      $("tests" + v).replaceChildren(
        ...result.checks.map((c) =>
          node("li", (scored ? (c.ok ? "✓ " : "× ") : "") + c.label, scored ? (c.ok ? "pl-good" : "pl-bad") : ""),
        ),
      );
    }
    list();
  }
  function report() {
    const rows = P.rows(p);
    $("summary").replaceChildren(
      ...P.variants.map((v) => {
        const graded = rows.filter((r) => r.key === v && ["Pass", "Fail"].includes(r.status));
        const pass = graded.filter((r) => r.status === "Pass").length;
        const el = node("div", "Prompt " + v);
        el.append(
          node(
            "strong",
            graded.length ? Math.round((pass * 100) / graded.length) + "% passed" : "No scored replies",
          ),
          node(
            "small",
            pass +
              " of " +
              graded.length +
              " scored · " +
              (p.cases.length - graded.length) +
              " unscored or pending",
          ),
        );
        return el;
      }),
    );
    const pair = P.compare(rows);
    const paired = p.cases.length - pair.unpaired;
    let el = $("pairs");
    if (!el) {
      el = node("p");
      el.id = "pl-pairs";
      $("summary").after(el);
    }
    el.textContent =
      paired +
      " of " +
      p.cases.length +
      " cases scored on both versions · Only A passed " +
      pair.a +
      " · Only B passed " +
      pair.b +
      " · Both passed " +
      pair.both +
      " · Both failed " +
      pair.neither;
    const results = rows.filter((r) => !$("filter").value || r.status === $("filter").value);
    $("rows").replaceChildren(
      ...results.map((r) => {
        const b = node("button");
        b.append(
          node("span", r.name + " · " + r.key),
          node("b", r.status, grade(r.status)),
          node(
            "small",
            [r.source, r.model, r.words + " words", r.ms !== "" ? r.ms + " ms" : "", r.failed]
              .filter(Boolean)
              .join(" · "),
          ),
        );
        b.onclick = () => {
          selectCase(r.index);
          $("reply" + r.key).focus();
        };
        return b;
      }),
    );
    if (!results.length) $("rows").append(node("p", "No matching results."));
  }
  function refresh(msg) {
    $("title").value = p.title;
    for (const v of P.variants) $("prompt" + v).value = p[v];
    for (const k of ruleIds) $(k)[typeof p.rules[k] === "boolean" ? "checked" : "value"] = p.rules[k];
    $("filter").value = "";
    fields(true);
    display();
    toggle("edit");
    status(msg);
  }
  function editTemplate(id, val) {
    const obj = P.variants.includes(id) ? p : p.rules;
    const old = obj[id];
    obj[id] = val;
    const keys = P.names(p);
    if (
      keys.length > 12 ||
      !keys.every(P.variable) ||
      p.cases.some((c) => new Set([...Object.keys(c.values), ...keys]).size > 50)
    ) {
      obj[id] = old;
      $(P.variants.includes(id) ? "prompt" + id : id).value = old;
      status("Use up to 12 named variables. Reserve case_name for CSV row labels.", true);
      return;
    }
    dirty = true;
    if (obj === p) {
      for (const c of p.cases) delete c.answers[id];
      status("Prompt " + id + " changed. Its previous replies were cleared across all cases.");
    } else status("Updated checks for all cases.");
    fields();
    display();
  }
  function download(name, text, type) {
    const a = node("a");
    a.download = name;
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function validateSize(text) {
    if (new Blob([text]).size > 8000000) throw Error("Project exceeds 8 MB. Reduce the number or size of cases.");
  }
  function save() {
    try {
      P.validate(p);
      const text = JSON.stringify(p, null, 2);
      validateSize(text);
      download("prompt-lab.json", text, "application/json");
      dirty = false;
      status("Project exported with case inputs and response text. Keep this file private.");
    } catch (e) {
      status(e.message, true);
    }
  }
  $("save").onclick = save;
  $("csv").onclick = () => {
    download("prompt-results.csv", P.report(p), "text/csv");
    status("All case scores exported. Review check details before sharing.");
  };
  $("sample").onclick = () => {
    const keys = P.names(p);
    download(
      "prompt-cases.csv",
      P.csv([["case_name", ...keys], ...p.cases.map((c) => [c.name, ...keys.map((k) => c.values[k] || "")])]),
      "text/csv",
    );
    status("Template includes the current case inputs. Replace the rows in a spreadsheet, then import the CSV.");
  };
  for (const [button, id] of [
    ["open", "upload"],
    ["import", "table"],
  ]) {
    $(button).onclick = () => $(id).click();
    $(id).onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file || controller) return;
      try {
        if (file.size > 8000000) throw Error("Choose a file under 8 MB.");
        const text = await file.text();
        if (controller) return;
        const replace = id === "upload";
        const next = P.validate(replace ? JSON.parse(text) : { ...p, cases: P.parseCSV(text) });
        if (replace ? !approve() : !confirm("Replace the test cases and their replies with these CSV rows?"))
          return;
        current = 0;
        p = next;
        dirty = !replace;
        refresh(
          replace
            ? "Project opened. Imported responses are labeled Saved."
            : "Imported " + p.cases.length + " test cases. Check the inputs before running.",
        );
      } catch (err) {
        status(err instanceof SyntaxError ? "Could not read the project JSON." : err.message, true);
      }
    };
  }
  function starterChange() {
    if (!approve()) {
      $("example").value = starter;
      return;
    }
    starter = $("example").value;
    p = P.examples(+starter);
    current = 0;
    dirty = false;
    refresh(
      starter === "0"
        ? "Example replies are written samples. Edit a prompt or replace the replies to try your own."
        : "Enter the inputs for each case. The same checks apply to both versions.",
    );
  }
  $("example").onchange = starterChange;
  $("reset").onclick = starterChange;
  $("title").oninput = (e) => {
    p.title = e.target.value;
    dirty = true;
  };
  $("name").oninput = (e) => {
    row().name = e.target.value;
    dirty = true;
    list();
  };
  $("filter").onchange = report;
  for (const b of root.querySelectorAll("[data-view]")) b.onclick = () => toggle(b.dataset.view);
  $("ruleslink").onclick = () => toggle("rules");
  $("back").onclick = () => toggle("edit");
  $("next").onclick = () => selectCase((current + 1) % p.cases.length);
  for (const id of ["duplicate", "add"])
    $(id).onclick = () => {
      const values = id === "duplicate" ? { ...row().values } : {};
      p.cases.push({ name: "Case " + (p.cases.length + 1), values, answers: {} });
      dirty = true;
      selectCase(p.cases.length - 1);
      $("cases").scrollTop = $("cases").scrollHeight;
      $("name").select();
    };
  $("remove").onclick = () => {
    if (p.cases.length < 2 || !confirm("Remove this case and both replies?")) return;
    p.cases.splice(current, 1);
    dirty = true;
    selectCase(Math.min(current, p.cases.length - 1));
  };
  $("empty").onclick = () => {
    if (!confirm("Clear all responses in this project?")) return;
    for (const c of p.cases) c.answers = {};
    dirty = true;
    display();
    status("All replies cleared.");
  };
  for (const v of P.variants) {
    $("prompt" + v).oninput = (e) => editTemplate(v, e.target.value);
    $("reply" + v).oninput = (e) => {
      const text = e.target.value;
      if (text) row().answers[v] = { text, source: "Manual" };
      else delete row().answers[v];
      dirty = true;
      display();
      status("Updated response " + v + " for this case.");
    };
    $("clear" + v).onclick = () => {
      delete row().answers[v];
      dirty = true;
      display();
      status("Response cleared.");
    };
    $("copy" + v).onclick = async () => {
      try {
        await navigator.clipboard.writeText(P.fill(p[v], row().values).text);
        status("Copied prompt " + v + " with this case’s inputs.");
      } catch {
        $("preview" + v).parentElement.open = true;
        status("Clipboard unavailable. Select the filled prompt and copy it manually.", true);
      }
    };
  }
  for (const k of ruleIds)
    $(k).oninput = (e) => {
      const el = e.target;
      const val =
        el.type === "checkbox"
          ? el.checked
          : el.type === "number"
            ? Math.max(0, Math.min(5000, Math.floor(+el.value)))
            : el.value;
      if (el.type === "number" && el.value && +el.value !== val) el.value = val;
      editTemplate(k, val);
    };
  function lock(on) {
    for (const el of root.querySelectorAll("button,input,textarea,select")) el.disabled = on;
    $("stop").disabled = false;
    $("stop").hidden = !on;
    $("run").hidden = $("all").hidden = on;
  }
  async function run(all) {
    if (controller) return;
    const jobs = [];
    for (const [i, c] of p.cases.entries()) {
      if (!all && i !== current) continue;
      for (const v of P.variants) {
        const f = P.fill(p[v], c.values);
        if (f.missing.length || !f.text.trim()) {
          selectCase(i);
          status("Complete prompt " + v + " and all its inputs before running.", true);
          return;
        }
        jobs.push({ i, v, text: f.text });
      }
    }
    if (!confirm("Send " + jobs.length + " prompts to the active local model and replace these responses?"))
      return;
    controller = new AbortController();
    const signal = controller.signal;
    toggle("edit");
    lock(true);
    let completed = 0;
    try {
      const model = await local.ready(signal);

      for (const [index, { i, v, text }] of jobs.entries()) {
        signal.throwIfAborted();
        current = i;
        fields(true);
        display();
        lock(true);
        status("Running " + (index + 1) + " of " + jobs.length + " · " + row().name + " · " + v + " · " + model);
        const reply = await local.send(text, signal, () =>
          status("Waiting for the local request limit to reset. Stop to end this batch."),
        );
        signal.throwIfAborted();
        if (reply.model !== model) throw Error("The active model changed. Start a new comparison.");
        if (reply.text.length > 32000)
          throw Error("Response exceeds 32,000 characters. Reduce the server output limit.");
        row().answers[v] = reply;
        dirty = true;
        completed++;
        display();
      }
      status("Completed " + completed + " requests with " + model + ".");
      if (all) toggle("report");
    } catch (e) {
      status(
        (signal.aborted ? "Stopped." : e.message) +
          " Completed " +
          completed +
          " of " +
          jobs.length +
          ". Unfinished prompts keep their previous replies.",
        true,
      );
    } finally {
      controller = null;
      lock(false);
      display();
    }
  }
  if (local) {
    $("runbar").hidden = false;
    $("mode").textContent = "Local AI Server";
    $("help").textContent = "Uses the dashboard’s active model, prompt and limits.";
    $("link").textContent = "← Dashboard";
    $("link").href = "/";
    $("run").onclick = () => run(false);
    $("all").onclick = () => run(true);
    $("stop").onclick = () => controller?.abort();
  }
  window.addEventListener("beforeunload", (e) => {
    if (dirty || controller) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  starterChange();
})();
