(() => {
  "use strict";
  const E = StudyPlan,
    $ = (id) => document.getElementById("sp-" + id),
    key = "pz.study.v1";
  const esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const note = (s) => ($("note").textContent = s);
  const colors = ["#0c7866", "#345cb1", "#9e4b21", "#7646a4", "#ac3862", "#256579"];
  const tint = (id) => colors[(id - 1) % colors.length];
  const pretty = (s, opt = { month: "short", day: "numeric" }) =>
    new Date(s + "T00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...opt });
  const duration = (n) =>
    [n >= 60 ? Math.floor(n / 60) + "h" : "", n % 60 ? (n % 60) + "m" : ""].filter(Boolean).join(" ") || "0m";
  const labelDate = (s) => pretty(s, { weekday: "long", month: "short", day: "numeric" });
  const fields = ["start", "clock", "duration", "rest", "pace"];
  const jump = document.createElement("button");
  jump.id = "sp-jump";
  jump.textContent = "View timetable ↓";
  jump.onclick = () => $("main").scrollIntoView({ block: "start" });
  $("panel").prepend(jump);
  let plan = E.sample(),
    result,
    source = null,
    offset = 0,
    all = false,
    asOf = E.today();
  try {
    source = localStorage.getItem(key);
    if (source !== null) {
      plan = E.validate(JSON.parse(source));
      $("remember").checked = true;
    } else note("Example timetable · Edit the topics or choose New plan to start from scratch.");
  } catch {
    note("Showing an example. Saved data could not be loaded.");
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
      note("Storage unavailable or changed in another tab. Use Save plan to keep this copy.");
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
        note("Unable to clear storage. Check your browser settings.");
      }
  };
  function confirmPlan(title, description, action, run) {
    $("title").textContent = title;
    $("description").textContent = description;
    $("confirm").textContent = action;
    $("form").onsubmit = (e) => {
      e.preventDefault();
      $("dialog").close();
      run();
    };
    $("dialog").showModal();
  }
  $("close").onclick = () => $("dialog").close();
  function tab(name) {
    for (const [button, pane] of [
      ["topics", "edit"],
      ["hours", "options"],
      ["history", "log"],
    ]) {
      $(button).setAttribute("aria-pressed", name === button);
      $(pane).hidden = name !== button;
    }
  }
  for (const id of ["topics", "hours", "history"]) $(id).onclick = () => tab(id);
  $("adjust").onclick = () => {
    tab("hours");
    $("hours").scrollIntoView({ block: "nearest" });
  };
  function topics() {
    $("list").innerHTML = plan.topics
      .map(
        (t, i) =>
          '<div class="sp-item" style="--topic:' +
          tint(t.id) +
          '"><div class="sp-line"><i></i><input class="sp-name" type="text" aria-label="Topic ' +
          (i + 1) +
          '" maxlength="100" value="' +
          esc(t.name) +
          '" placeholder="Subject or topic"><button data-remove="' +
          i +
          '" aria-label="Remove topic ' +
          (i + 1) +
          '" ' +
          (plan.topics.length === 1 ? "disabled" : "") +
          '>×</button></div><div class="sp-trio"><label>Exam date<input type="date" value="' +
          esc(t.due) +
          '"></label><label>Sessions<input type="number" value="' +
          t.count +
          '" min="1" max="100"></label><label>Priority<select>' +
          ["Low", "Normal", "High"]
            .map(
              (v, j) =>
                '<option value="' +
                (j + 1) +
                '"' +
                (t.priority === j + 1 ? " selected" : "") +
                ">" +
                v +
                "</option>",
            )
            .join("") +
          '</select></label></div><div id="sp-progress' +
          i +
          '" class="sp-progress"></div></div>',
      )
      .join("");
    [...$("list").children].forEach((item, i) => {
      const t = plan.topics[i];
      item.querySelectorAll("input,select").forEach((input, j) => {
        input.oninput = () => {
          t[["name", "due", "count", "priority"][j]] =
            j < 2 ? input.value : input.value === "" ? null : Number(input.value);
          update();
        };
      });
      item.querySelector("button").onclick = () =>
        confirmPlan(
          "Remove topic?",
          "Remove " + t.name + " and its completed sessions from this plan?",
          "Remove",
          () => {
            plan.topics.splice(i, 1);
            plan.log = plan.log.filter((a) => a.id !== t.id);
            topics();
            update();
          },
        );
    });
    $("add").disabled = plan.topics.length >= 30;
  }
  function add() {
    const id = Math.max(0, ...plan.topics.map((t) => t.id)) + 1;
    const due = E.iso(E.day(E.today()) + 14);
    plan.topics.push({ id, name: "New topic", count: 5, due: plan.topics.at(-1)?.due || due, priority: 2 });
    topics();
    update();
    $("list").lastChild.querySelector("input").select();
  }
  $("add").onclick = add;
  function setup() {
    offset = 0;
    all = false;
    tab("topics");
    fields.forEach((k) => ($(k).value = plan[k]));
    $("date").value = E.today();
    $("limits").innerHTML = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
      .map(
        (v, i) =>
          "<label>" + v + '<input type="number" min="0" max="12" value="' + plan.limits[i] + '"></label>',
      )
      .join("");
    $("limits")
      .querySelectorAll("input")
      .forEach(
        (input, i) =>
          (input.oninput = () => {
            plan.limits[i] = input.value === "" ? null : Number(input.value);
            update();
          }),
      );
    topics();
    update();
  }
  fields.forEach(
    (k) =>
      ($(k).oninput = () => {
        const value = $(k).value;
        plan[k] = ["duration", "rest"].includes(k) ? (value === "" ? null : Number(value)) : value;
        if (k === "start") offset = 0;
        update();
      }),
  );
  $("block").onclick = () => {
    const date = $("date").value;
    if (!date || plan.off.includes(date)) return;
    plan.off.push(date);
    plan.off.sort();
    update();
  };
  function history() {
    $("off").innerHTML = plan.off
      .map(
        (date, i) => '<button data-off="' + i + '" aria-label="Restore ' + date + '">' + date + " ×</button>",
      )
      .join("");
    $("records").innerHTML =
      plan.log
        .map((a, i) => {
          const t = plan.topics.find((t) => t.id === a.id);
          return (
            '<div class="sp-line"><div><strong>' +
            esc(t ? t.name : "Skipped") +
            "</strong><p>" +
            a.date +
            " · Slot " +
            (a.slot + 1) +
            '</p></div><button data-undo="' +
            i +
            '">Undo</button></div>'
          );
        })
        .reverse()
        .join("") || "<p>No completed or skipped sessions yet.</p>";
  }
  $("off").onclick = (e) => {
    if (e.target.dataset.off !== undefined) {
      plan.off.splice(+e.target.dataset.off, 1);
      update();
    }
  };
  $("records").onclick = (e) => {
    if (e.target.dataset.undo !== undefined) {
      plan.log.splice(+e.target.dataset.undo, 1);
      update();
    }
  };
  function update() {
    asOf = E.today();
    history();
    try {
      result = E.schedule(plan, asOf);
    } catch (e) {
      result = null;
      $("message").textContent = e.message;
    }
    for (const k of ["csv", "ics"]) $(k).disabled = !result?.planned.length;
    for (const k of ["print", "download"]) $(k).disabled = !result;
    $("view").hidden = !result;
    jump.textContent = result ? "View timetable ↓" : "Check plan ↓";
    if (!result) {
      $("message").hidden = false;
      for (const node of $("list").querySelectorAll(".sp-progress")) node.textContent = "";
      return;
    }
    const { done, planned, total, missing } = result;
    $("stats").innerHTML =
      '<div><span>Scheduled</span><strong id="sp-summary">' +
      planned.length +
      " sessions</strong></div><div><span>Study time left</span><strong>" +
      duration(planned.length * plan.duration) +
      "</strong></div><div><span>Completed</span><strong>" +
      done +
      " / " +
      total +
      "</strong></div><div><span>Unscheduled</span><strong>" +
      missing +
      "</strong></div>";
    $("message").hidden = !missing;
    $("message").textContent = missing
      ? "Not enough time before the exams. Add study slots or revise these goals. " +
        result.topics
          .filter((t) => t.short)
          .map((t) => t.name + " · " + t.short + " short")
          .join(" / ")
      : "";
    plan.topics.forEach((v, i) => {
      const t = result.topics.find((t) => t.id === v.id);
      $("progress" + i).textContent =
        t.done + " done · " + t.planned + " planned" + (t.short ? " · " + t.short + " short" : "");
      $("progress" + i).classList.toggle("sp-alert", !!t.short);
    });
    draw();
    persist();
  }
  function draw() {
    const end = result.topics.at(-1).due;
    const days =
      end >= E.iso(result.first)
        ? result.days.concat([{ date: end, items: [], limit: 0, final: true }])
        : result.days;
    offset = Math.max(0, Math.min(offset, Math.floor((days.length - 1) / 7) * 7));
    $("prev").disabled = all || offset === 0;
    $("next").disabled = all || offset + 7 >= days.length;
    $("agenda").setAttribute("aria-pressed", !all);
    $("all").setAttribute("aria-pressed", all);
    const slice = all ? days : days.slice(offset, offset + 7);
    $("week").textContent = slice.length
      ? pretty(slice[0].date) +
        " – " +
        pretty(slice.at(-1).date, { day: "numeric", month: "short", year: "numeric" })
      : "No study days";
    $("days").hidden = all || !days.length;
    $("days").innerHTML = all
      ? ""
      : slice
          .map((d, i) => {
            const badges = d.items
              .filter((s) => s.id)
              .map((s) => '<i style="background:' + tint(s.id) + '"></i>')
              .join("");
            return (
              '<button data-jump="' +
              i +
              '" aria-label="Jump to ' +
              labelDate(d.date) +
              '"><span>' +
              pretty(d.date, { weekday: "short" }) +
              "</span><b>" +
              Number(d.date.slice(-2)) +
              '</b><span class="sp-dots">' +
              badges +
              "</span></button>"
            );
          })
          .join("");
    const list = $("schedule");
    list.innerHTML =
      slice
        .map((d, i) => {
          const items = d.items.filter((s) => s.kind !== "free");
          const exams = plan.topics.filter((t) => t.due === d.date);
          const title = d.date === asOf ? "Today · " + pretty(d.date) : labelDate(d.date);
          return (
            '<section id="sp-day' +
            i +
            '"><h3 class="sp-line">' +
            title +
            '<span class="lm-gap"></span><small>' +
            (d.final
              ? "Last exam"
              : !d.limit
                ? "Day off"
                : !items.length
                  ? "Free"
                  : duration(items.filter((s) => s.kind === "planned").length * plan.duration) + " left") +
            "</small></h3>" +
            exams.map((t) => '<p class="sp-exam">Exam · ' + esc(t.name) + "</p>").join("") +
            items
              .map((s) => {
                const t = plan.topics.find((t) => t.id === s.id);
                const id = d.date + "-" + s.slot;
                return (
                  '<div class="sp-event" style="--topic:' +
                  (s.id ? tint(s.id) : "#9aa9b3") +
                  '"><time>' +
                  E.time(s.start) +
                  " – " +
                  E.time(s.end) +
                  "</time><div><strong>" +
                  esc(t ? t.name : "Skipped slot") +
                  "</strong><small>" +
                  (s.kind === "planned"
                    ? "Exam " + pretty(t.due)
                    : s.kind === "done"
                      ? "Completed"
                      : "Kept free") +
                  '</small></div><div class="sp-line">' +
                  (s.kind === "planned"
                    ? '<button class="sp-done" data-done="' +
                      id +
                      '">Done</button><button data-skip="' +
                      id +
                      '">Skip</button>'
                    : '<button data-reset="' + id + '">Undo</button>') +
                  "</div></div>"
                );
              })
              .join("") +
            "</section>"
          );
        })
        .join("") ||
      "<p>No study slots remain before these exam dates. Check the first study day and exam dates.</p>";
  }
  $("days").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) $("day" + b.dataset.jump).scrollIntoView({ block: "center" });
  };
  $("schedule").onclick = (e) => {
    const { done, skip, reset } = e.target.dataset,
      k = done || skip || reset;
    if (!k) return;
    const date = k.slice(0, 10),
      slot = +k.slice(11);
    if (reset) plan.log = plan.log.filter((a) => a.date !== date || a.slot !== slot);
    else {
      const item = result.days.find((d) => d.date === date).items[slot];
      plan.log.push({ date, slot, id: skip ? 0 : item.id });
    }
    update();
  };
  $("prev").onclick = () => {
    offset -= 7;
    draw();
  };
  $("next").onclick = () => {
    offset += 7;
    draw();
  };
  $("all").onclick = () => {
    all = true;
    draw();
  };
  $("agenda").onclick = () => {
    all = false;
    draw();
  };
  $("new").onclick = () =>
    confirmPlan(
      "Start a new plan?",
      "This replaces your current timetable and history. Choose Save plan first to keep a copy.",
      "Start fresh",
      () => {
        plan = E.sample();
        plan.topics = [
          { id: 1, name: "New topic", due: E.iso(E.day(plan.start) + 7), count: 5, priority: 2 },
        ];
        note("");
        setup();
        $("list").querySelector("input").select();
      },
    );
  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("download").onclick = () =>
    download("study-plan.json", JSON.stringify(plan, null, 2), "application/json");
  $("ics").onclick = () => download("study-sessions.ics", E.events(plan, result), "text/calendar");
  $("csv").onclick = () => download("study-sessions.csv", E.csv(result), "text/csv");
  $("print").onclick = () => window.print();
  $("open").onclick = () => $("file").click();
  async function openFile(file) {
    if (!file) return;
    try {
      if (file.size > 1000000) throw Error("Use a JSON plan up to 1 MB.");
      const p = E.validate(JSON.parse(await file.text()));
      confirmPlan(
        "Open study plan?",
        "Replace this timetable with " + p.topics.length + " saved topics and their progress?",
        "Open plan",
        () => {
          plan = p;
          setup();
          note("Plan loaded. Unfinished work is scheduled from today or your later start date.");
        },
      );
    } catch {
      note("Could not read that file. Choose a valid Study Planner JSON backup up to 1 MB.");
    }
  }
  $("file").onchange = (e) => {
    openFile(e.target.files[0]);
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
      if (!$("dialog").open) openFile(e.dataTransfer.files[0]);
    }
  };
  root.addEventListener("input", () => {
    if ($("note").textContent.startsWith("Example")) note("");
  });
  window.addEventListener("beforeprint", () => {
    if (result) {
      root.dataset.wasAll = String(all);
      all = true;
      draw();
    }
  });
  window.addEventListener("afterprint", () => {
    if (result && root.dataset.wasAll !== undefined) {
      all = root.dataset.wasAll === "true";
      delete root.dataset.wasAll;
      draw();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && asOf !== E.today()) update();
  });
  setup();
})();
