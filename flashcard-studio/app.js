(() => {
  "use strict";
  const E = FlashStudy,
    root = document.getElementById("lm"),
    $ = (id) => document.getElementById("fs-" + id),
    key = "pz.flashcards.v1";
  const esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const opt = (v, label) => '<option value="' + esc(v) + '">' + esc(label) + "</option>";
  const status = (s) => ($("message").textContent = s);
  let data = E.examples(),
    storage = true,
    last = null,
    editor = false,
    editing = -1,
    feedback = null,
    options = [],
    page = 0;
  try {
    last = localStorage.getItem(key);
    if (last !== null) data = E.restore(last);
  } catch {
    storage = false;
    status("Could not read local data. Back up changes before leaving.");
  }
  const deck = () => data.decks[data.active],
    session = () => deck().session;
  function save() {
    let ok = false;
    if (storage)
      try {
        if (localStorage.getItem(key) !== last) {
          storage = false;
          status("Another tab changed this library. Back up this copy before reloading.");
        } else {
          const json = JSON.stringify(data);
          localStorage.setItem(key, json);
          last = json;
          ok = true;
        }
      } catch {}
    $("summary").textContent =
      deck().cards.length +
      (deck().cards.length === 1 ? " card · " : " cards · ") +
      (ok ? "Saved in this browser" : "Unsaved · back up before leaving");
  }
  function dialog(title, html, action, run) {
    $("title").textContent = title;
    $("details").innerHTML = html;
    $("confirm").textContent = action;
    $("error").textContent = "";
    $("action").onsubmit = (e) => {
      e.preventDefault();
      try {
        run();
        $("dialog").close();
      } catch (err) {
        $("error").textContent = err.message;
      }
    };
    $("dialog").showModal();
  }
  $("close").onclick = () => $("dialog").close();
  function settings() {
    return {
      mode: session()?.mode || "study",
      filter: $("filter").value,
      tag: $("topic").value,
      reverse: $("reverse").checked,
      mix: $("mix").checked,
      limit: +$("limit").value,
    };
  }
  function begin(opts = settings(), indices) {
    deck().session = E.start(deck().cards, opts, indices);
    feedback = null;
    options = [];
  }
  function refresh() {
    const d = deck();
    $("deck").innerHTML = data.decks.map((v, i) => opt(i, v.name)).join("");
    $("deck").value = data.active;
    const tags = [...new Set(d.cards.map((c) => c.tag).filter(Boolean))].sort();
    $("tags").innerHTML = tags.map((t) => opt(t, t)).join("");
    $("topic").innerHTML = opt("", "All topics") + $("tags").innerHTML;
    if (!session()) begin({});
    const s = session();
    if (s.tag && !tags.includes(s.tag)) begin({ ...s, tag: "" });
    for (const k of ["limit", "filter"]) $(k).value = session()[k];
    $("topic").value = session().tag;
    for (const k of ["mix", "reverse"]) $(k).checked = session()[k];
    $("name").value = d.name;
    $("csv").disabled = !d.cards.length;
    $("search").value = "";
    page = 0;
    resetForm();
    render();
  }
  function change(i, edit = false) {
    data.active = i;
    editor = edit;
    feedback = null;
    options = [];
    status("");
    refresh();
  }
  // Leave room for growing timestamps, queues and session metadata in a backup.
  function checkCapacity(candidate) {
    const decks = data.decks.map((d) => ({ name: d.name, cards: d.cards }));
    if (candidate) decks.push(candidate);
    if (new Blob([JSON.stringify(decks)]).size > 28000000)
      throw Error(
        "This library is too large for a single backup. Back up your work and start a smaller library.",
      );
  }
  function addDeck(d) {
    checkCapacity(d);
    if (data.decks.length >= 50) throw Error("Library full. Back up and remove a deck first.");
    data.decks.push(d);
    change(data.decks.length - 1, !d.cards.length);
  }
  $("new").onclick = () =>
    dialog(
      "New deck",
      '<label>Subject or chapter<input id="fs-subject" type="text" required maxlength="80" placeholder="Biology · Chapter 4"></label>',
      "Create deck",
      () => addDeck(E.deck($("subject").value)),
    );
  $("deck").onchange = (e) => change(+e.target.value);
  $("rename").onclick = () => {
    try {
      deck().name = E.deck($("name").value).name;
      $("deck").selectedOptions[0].textContent = deck().name;
      save();
      status("Deck renamed.");
    } catch (e) {
      status(e.message);
    }
  };
  $("delete").onclick = () =>
    dialog(
      "Delete this deck?",
      "<p>Remove " + esc(deck().name) + " and all its cards and progress from this browser?</p>",
      "Delete deck",
      () => {
        data.decks.splice(data.active, 1);
        if (!data.decks.length) data.decks.push(E.deck("My first deck"));
        change(0, !data.decks[0].cards.length);
      },
    );
  function resetForm() {
    editing = -1;
    $("form").reset();
    $("add").textContent = "Add card";
    $("cancel").hidden = true;
  }
  $("cancel").onclick = resetForm;
  $("form").onsubmit = (e) => {
    e.preventDefault();
    try {
      const card = E.card(...["front", "back", "hint", "tag"].map((k) => $(k).value)),
        cards = deck().cards;
      const previous = cards[editing];
      if (editing < 0) {
        if (cards.length >= 2000) throw Error("Deck full. Start a new deck.");
        cards.push(card);
      } else {
        const old = cards[editing];
        card.star = old.star;
        if (card.front === old.front && card.back === old.back)
          Object.assign(card, { due: old.due, days: old.days });
        cards[editing] = card;
      }
      try {
        checkCapacity();
      } catch (e) {
        if (editing < 0) cards.pop();
        else cards[editing] = previous;
        throw e;
      }
      status(editing < 0 ? "Card added." : "Card updated.");
      begin({ mode: session().mode });
      refresh();
      $("front").focus();
    } catch (err) {
      status(err.message);
    }
  };
  function list() {
    const query = E.norm($("search").value),
      cards = deck().cards;
    const rows = cards
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => E.norm([c.front, c.back, c.tag].join(" ")).includes(query));
    page = Math.max(0, Math.min(page, Math.ceil(rows.length / 20) - 1));
    $("list").innerHTML = rows.length
      ? rows
          .slice(page * 20, page * 20 + 20)
          .map(
            ({ c, i }) =>
              '<div class="lm-row"><div class="fs-grow"><strong>' +
              esc(c.front) +
              "</strong><p>" +
              esc(c.back) +
              "</p><small>" +
              esc(c.tag) +
              '</small></div><button data-star="' +
              i +
              '" aria-label="Star card ' +
              (i + 1) +
              '" aria-pressed="' +
              c.star +
              '">' +
              (c.star ? "★" : "☆") +
              '</button><button data-edit="' +
              i +
              '">Edit</button><button data-remove="' +
              i +
              '">Remove</button></div>',
          )
          .join("") +
        (rows.length > 20
          ? '<div class="lm-row"><button data-step="-1" ' +
            (!page ? "disabled" : "") +
            ">Previous</button>Page " +
            (page + 1) +
            " of " +
            Math.ceil(rows.length / 20) +
            '<button data-step="1" ' +
            ((page + 1) * 20 >= rows.length ? "disabled" : "") +
            ">Next</button></div>"
          : "")
      : "<p>" + (cards.length ? "No matches." : "Add a question and answer to start studying.") + "</p>";
  }
  $("search").oninput = () => {
    page = 0;
    list();
  };
  $("list").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const { edit, remove, star, step } = b.dataset,
      cards = deck().cards;
    if (edit !== undefined) {
      editing = +edit;
      const c = cards[editing];
      ["front", "back", "hint", "tag"].forEach((k, i) => ($(k).value = [c.front, c.back, c.hint, c.tag][i]));
      $("add").textContent = "Save changes";
      $("cancel").hidden = false;
      $("front").focus();
    } else if (remove !== undefined)
      dialog("Remove this card?", "<p>" + esc(cards[+remove].front) + "</p>", "Remove", () => {
        cards.splice(+remove, 1);
        begin({ mode: session().mode });
        refresh();
      });
    else if (star !== undefined) {
      cards[+star].star = !cards[+star].star;
      render();
    } else if (step) {
      page += +step;
      list();
      $("search").scrollIntoView({ block: "center" });
    }
  };
  function stats() {
    const cards = deck().cards,
      now = Date.now(),
      future = cards.filter((c) => c.due > now);
    const counts = [
      ["New", cards.filter((c) => !c.due).length],
      ["Due", cards.filter((c) => c.due && c.due <= now).length],
      ["Later", future.length],
      ["Starred", cards.filter((c) => c.star).length],
    ];
    $("stats").innerHTML = counts.map(([label, n]) => "<span><b>" + n + "</b>" + label + "</span>").join("");
    $("next").textContent = future.length
      ? "Next scheduled review · " +
        new Date(Math.min(...future.map((c) => c.due))).toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "Rate a flashcard to schedule its next review.";
  }
  function render() {
    save();
    stats();
    $("stage").hidden = editor;
    $("editor").hidden = !editor;
    for (const k of ["study", "choice", "write", "manage"])
      $(k).setAttribute("aria-pressed", editor ? k === "manage" : k === session().mode);
    if (editor) list();
    else practice();
  }
  function practice() {
    const s = session(),
      d = deck(),
      i = s.queue[0],
      c = d.cards[i],
      n = s.total - s.queue.length,
      study = s.mode === "study";
    const box = $("stage");
    if (!c) {
      box.innerHTML =
        '<div class="fs-done"><h2 tabindex="-1">' +
        (!d.cards.length
          ? "Your deck is empty"
          : !s.total
            ? "No cards match these settings"
            : study
              ? "Review complete"
              : s.total - s.missed.length + " of " + s.total + " correct") +
        "</h2>" +
        (!d.cards.length
          ? '<button id="fs-create">Add your first card</button>'
          : !s.total
            ? '<button id="fs-all">Study all cards</button>'
            : "<p>" +
              s.total +
              " reviewed · " +
              s.missed.length +
              ' to revisit</p><div class="lm-row">' +
              (s.missed.length ? '<button id="fs-retry" class="primary">Retry missed cards</button>' : "") +
              '<button id="fs-again">New round</button></div>') +
        "</div>" +
        s.missed
          .map((idx) => {
            const [a, b] = E.sides(d.cards[idx], s);
            return '<div class="fs-review"><strong>' + esc(a) + "</strong><p>" + esc(b) + "</p></div>";
          })
          .join("");
      return;
    }
    const [q, a] = E.sides(c, s),
      face = study && s.face;
    const label = study ? (face ? "Answer" : "Question") : "Question";
    const before =
      '<div class="lm-row"><strong>' +
      (n + 1) +
      " / " +
      s.total +
      '</strong><progress aria-label="Cards completed" max="' +
      s.total +
      '" value="' +
      n +
      '"></progress><button id="fs-star" aria-label="Star this card" aria-pressed="' +
      c.star +
      '">' +
      (c.star ? "★ Starred" : "☆ Star") +
      "</button></div>";
    const card =
      '<div class="fs-paper ' +
      (study ? "fs-flippable " : "") +
      (face ? "fs-answer" : "") +
      '"><div class="fs-kicker">' +
      label +
      (c.tag ? " · " + esc(c.tag) : "") +
      '</div><div aria-live="polite" class="fs-prompt ' +
      ((face ? a : q).length > 160 ? "fs-longer" : (face ? a : q).length > 45 ? "fs-long" : "") +
      '"  dir="auto">' +
      esc(face ? a : q) +
      "</div>" +
      (face
        ? "<div>" + esc(q) + "</div>"
        : c.hint && !s.reverse
          ? "<details><summary>Show hint</summary>" + esc(c.hint) + "</details>"
          : "") +
      "</div>";
    let controls = "";
    if (study) {
      controls = face
        ? '<div id="fs-grades">' +
          ["Again", "Hard", "Good", "Easy"]
            .map((v, j) => {
              const days = E.interval(c.days, j);
              return (
                '<button data-grade="' +
                j +
                '"><b>' +
                v +
                "</b><small>" +
                (!days ? "End of round" : days === 1 ? "1 day" : days + " days") +
                "</small></button>"
              );
            })
            .join("") +
          "</div>"
        : '<button class="primary" id="fs-flip">Show answer</button>';
      controls +=
        '<p class="fs-tip">' +
        (face
          ? 'Use 1–4 to rate recall · <button id="fs-flip">See question</button>'
          : "Tap the card or use Space to flip · S to star") +
        "</p>";
    } else if (feedback) {
      controls =
        '<div class="fs-feedback" role="status"><strong>' +
        (feedback.ok ? "Correct" : "Review this answer") +
        "</strong>" +
        (!feedback.ok ? "<p>Your answer · " + esc(feedback.value) + "</p>" : "") +
        "<p>Answer · " +
        esc(a) +
        '</p></div><button class="primary" id="fs-nextcard">' +
        (s.queue.length === 1 ? "See results" : "Next question") +
        "</button>";
    } else {
      if (s.mode === "choice" && !options.length) options = E.choices(d.cards, s);
      if (s.mode === "choice" && options.length > 1)
        controls =
          '<div class="fs-fields">' +
          options
            .map((v, j) => '<button data-option="' + j + '">' + (j + 1) + ". " + esc(v) + "</button>")
            .join("") +
          "</div>";
      else
        controls =
          (s.mode === "choice" ? "<p>No distinct alternatives. Type your answer instead.</p>" : "") +
          '<form id="fs-response" class="lm-row"><input class="fs-grow" id="fs-input" aria-label="Your answer" type="text" autocomplete="off" placeholder="Type your answer" required><button class="primary">Check answer</button></form>';
      controls += '<button id="fs-pass">I don’t know</button>';
    }
    box.innerHTML = before + card + '<div class="fs-controls">' + controls + "</div>";
    if ($("response"))
      $("response").onsubmit = (e) => {
        e.preventDefault();
        respond($("input").value);
      };
  }
  function respond(value) {
    const s = session(),
      a = E.sides(deck().cards[s.queue[0]], s)[1];
    feedback = { ok: E.norm(value) === E.norm(a), value: value || "Skipped" };
    practice();
    $("nextcard").focus({ preventScroll: true });
  }
  function proceed(result) {
    E.advance(deck(), result);
    feedback = null;
    options = [];
    render();
    const target = $("flip") || $("input") || $("stage").querySelector("button[data-option],h2");
    target?.focus({ preventScroll: true });
  }
  $("stage").onclick = (e) => {
    const b = e.target.closest("button"),
      s = session();
    if (!b) {
      if (
        s.mode === "study" &&
        e.target.closest(".fs-paper") &&
        !e.target.closest("details") &&
        !window.getSelection()?.toString()
      )
        $("flip").click();
      return;
    }
    const id = b.id.slice(3),
      { grade, option } = b.dataset;
    if (id === "star") {
      const c = deck().cards[s.queue[0]];
      c.star = !c.star;
      save();
      stats();
      b.setAttribute("aria-pressed", c.star);
      b.textContent = c.star ? "★ Starred" : "☆ Star";
    } else if (id === "flip") {
      s.face = !s.face;
      render();
      $("flip").focus({ preventScroll: true });
    } else if (grade !== undefined) proceed(+grade);
    else if (option !== undefined) respond(options[+option]);
    else if (id === "nextcard") proceed(feedback.ok);
    else if (id === "pass") respond("");
    else if (id === "retry") {
      begin({ ...settings(), limit: 0 }, s.missed);
      refresh();
    } else if (id === "all") {
      begin({ mode: s.mode });
      refresh();
    } else if (id === "again") restart();
    else if (id === "create") $("manage").click();
  };
  function restart() {
    editor = false;
    begin();
    render();
    status("");
  }
  for (const k of ["filter", "topic", "limit", "reverse", "mix"]) $(k).onchange = restart;
  $("restart").onclick = restart;
  $("manage").onclick = () => {
    editor = true;
    render();
  };
  for (const mode of ["study", "choice", "write"])
    $(mode).onclick = () => {
      editor = false;
      if (session().mode !== mode) begin({ ...settings(), mode });
      render();
    };
  $("expand").onclick = () => {
    $("expand").textContent = root.classList.toggle("lm-big") ? "Collapse" : "Expand";
  };
  document.addEventListener("keydown", (e) => {
    if (
      !root.contains(e.target) &&
      (e.target !== document.body ||
        root.getBoundingClientRect().bottom < 80 ||
        root.getBoundingClientRect().top > innerHeight)
    )
      return;
    if ($("dialog").open) return;
    if (e.key === "Escape" && root.classList.contains("lm-big")) $("expand").click();
    if (editor || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.matches("input,textarea,select"))
      return;
    let target;
    if (e.key.toLowerCase() === "s") target = $("star");
    if (e.key === " " && (e.target === document.body || e.target === $("flip") || e.target === $("study")))
      target = $("flip");
    if (/^[1-4]$/.test(e.key))
      target = $("stage").querySelector(
        '[data-grade="' + (e.key - 1) + '"],[data-option="' + (e.key - 1) + '"]',
      );
    if (target) {
      e.preventDefault();
      target.click();
    }
  });
  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $("download").onclick = () => download("study-library.json", JSON.stringify(data), "application/json");
  $("sample").onclick = () => download("sample.csv", E.exportCSV(E.examples().decks[0].cards), "text/csv");
  $("csv").onclick = () => download("cards.csv", E.exportCSV(deck().cards), "text/csv");
  function table(raw = "", name = "Imported cards") {
    dialog(
      "Import a table",
      '<p>Use two to four columns in order. Question, answer, hint and topic. The last two are optional.</p><label>New deck name<input type="text" maxlength="80" id="fs-importname"></label><label>Delimiter<select id="fs-sep"><option value="auto">Automatic</option><option value=",">Comma</option><option value="tab">Tab</option><option value=";">Semicolon</option><option value="|">Vertical bar</option></select></label><label>Table<textarea rows="5" id="fs-source" placeholder="Question,Answer,Hint,Topic"></textarea></label><p id="fs-preview"></p><label class="lm-row"><input id="fs-append" type="checkbox">Add to current deck instead</label>',
      "Import",
      () => {
        const cards = read();
        if ($("append").checked) {
          checkCapacity(E.deck("Append", cards));
          deck().cards = E.deck(deck().name, deck().cards.concat(cards)).cards;
          begin({});
          change(data.active);
        } else addDeck(E.deck($("importname").value, cards));
        status(cards.length === 1 ? "1 card imported." : cards.length + " cards imported.");
      },
    );
    function read() {
      const sep = $("sep").value;
      return E.parse($("source").value, sep === "tab" ? "\t" : sep);
    }
    function preview() {
      try {
        const cards = read();
        $("preview").textContent = cards.length + " cards · " + cards[0].front + " → " + cards[0].back;
      } catch (e) {
        $("preview").textContent = e.message;
      }
    }
    $("append").onchange = () => ($("importname").disabled = $("append").checked);
    $("importname").value = name.slice(0, 80);
    $("source").value = raw;
    $("source").oninput = $("sep").onchange = preview;
    if (raw) preview();
    else $("source").focus();
  }
  $("paste").onclick = () => table();
  async function openFile(file) {
    if (!file) return;
    try {
      const json = /\.json$/i.test(file.name);
      if (file.size > (json ? 32000000 : 2000000))
        throw Error("Choose a table up to 2 MB or a JSON backup up to 32 MB.");
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (!json) return table(raw, file.name.replace(/\.[^.]+$/, ""));
      const library = E.restore(raw);
      if (new Blob([JSON.stringify(library)]).size > 32000000)
        throw Error("The expanded backup exceeds 32 MB.");
      dialog(
        "Restore library?",
        "<p>This will replace all decks in this browser with " +
          library.decks.length +
          " saved decks. Download a backup first if you want to keep your current work.</p>",
        "Replace library",
        () => {
          data = library;
          change(data.active);
          status("Library restored.");
        },
      );
    } catch (e) {
      status("Import failed. " + e.message);
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    openFile(e.target.files[0]);
    e.target.value = "";
  };
  root.ondragover = (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      root.classList.add("lm-drop");
    }
  };
  root.ondragleave = () => root.classList.remove("lm-drop");
  root.ondrop = (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (!$("dialog").open) openFile(e.dataTransfer.files[0]);
  };
  change(data.active);
})();
