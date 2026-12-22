(() => {
  "use strict";
  const $ = (key) => document.getElementById("vc-" + key),
    root = document.getElementById("lm"),
    C = window.PZContacts;
  const node = (tag, text) => {
    const n = document.createElement(tag);
    n.textContent = text;
    return n;
  };
  const tell = (key, s = "") => {
    $(key).textContent = s;
    $(key).hidden = !s;
  };
  const error = (msg) => tell("error", msg);
  if (!C || !window.Papa) {
    error("Converter unavailable. Reload to retry.");
    return;
  }
  root.dataset.track = "Contact converter";
  const example = () =>
    [
      {
        first: "Maya",
        last: "Chen",
        company: "North Pier Gallery",
        job: "Exhibitions director",
        phones: "+1 415 555 0138",
        emails: "maya@example.org",
        web: "https://example.org",
        notes: "Prefers morning calls.",
      },
      {
        first: "Elliot",
        last: "Brooks",
        company: "Daylight Studio",
        job: "Photographer",
        phones: "+1 202 555 0172",
        emails: "elliot@example.net",
      },
      {
        first: "Amara",
        last: "Okafor",
        company: "Field Journal",
        job: "Photo editor",
        phones: "+44 7700 900105",
        emails: "amara@example.org",
      },
      {
        first: "Maya",
        last: "Chen",
        emails: "maya@example.org",
        phones: "+1 202 555 0164",
        notes: "Direct line.",
      },
      {
        first: "Noor",
        last: "Ali",
        company: "Atelier Seven",
        job: "Creative producer",
        emails: "noor@example.com",
      },
      {
        first: "Lucas",
        last: "Silva",
        company: "Frame Lab",
        job: "Print specialist",
        emails: "lucas@example.net",
      },
    ].map(C.normalized);
  let rows = [],
    current = -1,
    tab = "edit",
    page = 0,
    sample = false,
    filtered = [],
    pairs = new Map(),
    pending = null,
    history = [],
    batch = false,
    timer = 0;
  const pageSize = 30;
  function remember() {
    history.push({ rows, current, sample });
    if (history.length > 20) history.shift();
  }
  function resetFilters() {
    $("only").checked = false;
    $("order").value = "original";
    $("search").value = "";
    $("scope").value = "all";
    page = 0;
  }
  function resetShare() {
    $("shareNotes").checked = $("shareAddress").checked = false;
    $("source").textContent = "";
    $("code").width = 400;
  }
  for (const key of C.keys) {
    let input = $(key);
    if (!input) {
      const label = node("label", C.fields[key]),
        multiple = ["emails", "phones"].includes(key);
      input = document.createElement(multiple ? "textarea" : "input");
      input.id = "vc-" + key;
      input.maxLength = 2000;
      if (multiple) {
        input.rows = 2;
        input.placeholder = "One per line";
      } else input.type = "text";
      if (key === "name") {
        input.placeholder = "Uses first and last name when empty";
        label.className = "vc-wide";
      }
      if (key === "web") {
        input.placeholder = "https://";
        label.className = "vc-wide";
      }
      label.append(input);
      $(
        ["prefix", "middle", "suffix", "street", "city", "region", "postal", "country"].includes(key)
          ? "extra"
          : "main",
      ).append(label);
    }
    input.autocomplete = "off";
    input.onfocus = () => {
      batch = false;
    };
    input.oninput = () => {
      if (current < 0) return;
      if (!batch) remember();
      batch = true;
      sample = false;
      rows = rows.slice();
      const before = rows[current];
      rows[current] = { ...before, [key]: input.value };
      if (
        ["first", "last", "middle", "prefix", "suffix"].includes(key) &&
        before.name &&
        before.name === C.person(before)
      ) {
        rows[current].name = "";
        $("name").value = "";
      }
      error();
      heading();
      $("undo").disabled = false;
      clearTimeout(timer);
      timer = setTimeout(() => refresh(true), 140);
    };
  }
  function heading() {
    const r = rows[current];
    const title = r ? C.label(r) || "New contact" : "";
    $("heading").textContent = title;
    $("description").textContent = r
      ? [r.job, r.company].filter(Boolean).join(" · ") || C.lines(r.emails)[0] || ""
      : "";
    $("avatar").textContent = title
      .split(/\s+/)
      .slice(0, 2)
      .map((v) => Array.from(v)[0])
      .join("")
      .toUpperCase();
  }
  function list() {
    const total = filtered.length,
      pages = Math.max(1, Math.ceil(total / pageSize));
    page = Math.max(0, Math.min(page, pages - 1));
    $("count").textContent = total + " of " + rows.length;
    $("list").replaceChildren();
    for (const i of filtered.slice(page * pageSize, (page + 1) * pageSize)) {
      const row = rows[i],
        b = node("button", "");
      b.dataset.track = "Select contact";
      b.setAttribute("aria-pressed", String(i === current));
      b.append(
        node("b", C.label(row) || "New contact"),
        node("small", row.company || C.lines(row.emails)[0] || C.lines(row.phones)[0] || "No details"),
      );
      if (pairs.has(i)) b.append(node("span", "Match"));
      b.onclick = () => {
        current = i;
        resetShare();
        error();
        refresh();
      };
      $("list").append(b);
    }
    $("page").textContent = total ? "Page " + (page + 1) + " of " + pages : "No matches";
    $("prev").disabled = page === 0;
    $("next").disabled = page >= pages - 1;
    $("status").textContent =
      (sample ? "Sample list · " : "") +
      pairs.size +
      " possible duplicate contacts · " +
      selected().length +
      " to export";
    $("csv").disabled = $("vcf").disabled = !selected().length;
  }
  function selected() {
    return $("scope").value === "all" ? rows : filtered.map((i) => rows[i]);
  }
  function refresh(editing = false) {
    clearTimeout(timer);
    pairs = C.matches(rows);
    const query = $("search").value.trim().toLowerCase();
    const digits = query.replace(/\D/g, "");
    filtered = [];
    rows.forEach((r, i) => {
      if ($("only").checked && !pairs.has(i)) return;
      if (
        !query ||
        Object.values(r).join(" ").toLowerCase().includes(query) ||
        (digits.length >= 3 &&
          /^[+\d\s()-]+$/.test(query) &&
          C.lines(r.phones).some((p) => p.replace(/\D/g, "").includes(digits)))
      )
        filtered.push(i);
    });
    const order = $("order").value;
    if (order !== "original") {
      const sortKey = (r) => (order === "name" ? C.label(r) : r.company);
      filtered.sort((a, b) => sortKey(rows[a]).localeCompare(sortKey(rows[b])));
    }
    if (!filtered.includes(current) && !editing) {
      current = filtered[0] ?? -1;
      resetShare();
    }
    if (filtered.includes(current)) page = Math.floor(filtered.indexOf(current) / pageSize);
    list();
    heading();
    $("undo").disabled = !history.length;
    $("clear").disabled = !rows.length;
    $("new").disabled = rows.length >= C.max;
    $("detail").hidden = current < 0;
    $("empty").hidden = current >= 0;
    $("empty").textContent = rows.length
      ? "No matching contacts. Try a different search."
      : "Open a contact file or choose New contact.";
    if (!editing) for (const k of C.keys) $(k).value = rows[current]?.[k] || "";
    $("review").querySelector("#vc-diff").replaceChildren();
    $("pair").replaceChildren();
    if (current >= 0) show(tab);
  }
  function show(which) {
    tab = which;
    for (const b of root.querySelectorAll("[data-tab]")) {
      const on = which === b.dataset.tab;
      b.setAttribute("aria-pressed", String(on));
      $(b.dataset.tab).hidden = !on;
    }
    $("source").textContent = "";
    if (which === "review") review();
    if (which === "share") share();
  }
  for (const b of root.querySelectorAll("[data-tab]"))
    b.onclick = () => {
      error();
      refresh(true);
      show(b.dataset.tab);
    };
  function review() {
    const choices = new Set();
    for (const group of pairs.get(current) || []) {
      for (const i of group.indices) if (i !== current) choices.add(i);
      if (choices.size >= rows.length - 1) break;
    }
    const select = $("pair");
    select.replaceChildren();
    for (const i of choices)
      select.add(new Option("#" + (i + 1) + " · " + C.label(rows[i]).slice(0, 100), String(i)));
    select.dataset.track = "Duplicate candidate";
    select.hidden = $("merge").hidden = !choices.size;
    compare();
  }
  function compare() {
    const diff = $("diff");
    diff.replaceChildren();
    if (!$("pair").value) {
      $("policy").textContent = "No other contact has a matching email or phone.";
      return;
    }
    const a = rows[current],
      b = rows[+$("pair").value];
    const header = node("div", "");
    for (const label of ["Field", "Selected", "Other contact"]) header.append(node("strong", label));
    diff.append(header);
    for (const k of C.keys) {
      if (!a[k] && !b[k]) continue;
      const line = node("div", "");
      for (const v of [C.fields[k], a[k] || "—", b[k] || "—"]) line.append(node("span", v));
      diff.append(line);
    }
    $("policy").textContent =
      "Keep the selected details, fill empty fields and combine email addresses and phone numbers. Other conflicting values go into Notes.";
  }
  $("pair").onchange = compare;
  $("merge").onclick = () => {
    const i = Number($("pair").value);
    if (!$("pair").value || i === current) return;
    try {
      const merged = C.merge(rows[current], rows[i]);
      remember();
      sample = false;
      rows = rows.map((r, j) => (j === current ? merged : r)).filter((_, j) => j !== i);
      current = rows.indexOf(merged);
      tab = "edit";
      resetFilters();
      resetShare();
      refresh();
      tell("notice", "Merged two contacts. Use Undo to restore them.");
    } catch (err) {
      error(err.message);
    }
  };
  function share() {
    const canvas = $("code");
    canvas.hidden = true;
    $("one").disabled = $("png").disabled = true;
    $("source").textContent = "";
    try {
      const data = C.card(rows[current], { address: $("shareAddress").checked, notes: $("shareNotes").checked });
      $("source").textContent = data;
      $("one").disabled = false;
      if (!window.QRCode) {
        $("qr-status").textContent = "QR library unavailable. Save a vCard instead.";
        return;
      }
      const matrix = QRCode.create(data, { errorCorrectionLevel: "M" }).modules;
      const step = Math.max(5, Math.floor(1000 / (matrix.size + 8)));
      canvas.width = canvas.height = (matrix.size + 8) * step;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#101d2c";
      for (let y = 0; y < matrix.size; y++)
        for (let x = 0; x < matrix.size; x++)
          if (matrix.get(y, x)) ctx.fillRect((x + 4) * step, (y + 4) * step, step, step);
      canvas.hidden = false;
      $("png").disabled = false;
      $("qr-status").textContent = canvas.width + " × " + canvas.height + " px · Test before printing";
    } catch (err) {
      $("qr-status").textContent = $("one").disabled
        ? err.message
        : "Too much data for a QR code. Shorten fields or save a vCard.";
    }
  }
  $("shareAddress").onchange = $("shareNotes").onchange = share;
  function save(name, content, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const link = node("a", "");
    link.download = name;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  $("one").onclick = () => save("contact.vcf", $("source").textContent, "text/vcard;charset=utf-8");
  $("png").onclick = () =>
    $("code").toBlob((b) => (b ? save("contact.png", b) : error("Could not save the QR image.")), "image/png");
  function download(csv) {
    refresh(true);
    error();
    const opts = { notes: $("notesOpt").checked, address: $("address").checked };
    try {
      const contacts = selected();
      if (!contacts.length) return;
      let size = 0;
      const cards = contacts.map((r, i) => {
        if (!C.label(r)) throw Error("Contact " + (i + 1) + " is empty. Fill in a name or remove it.");
        if (csv) return "";
        try {
          const s = C.card(r, opts);
          size += s.length;
          if (size > 32000000) throw Error("Export a smaller selection.");
          return s;
        } catch (err) {
          throw Error("Contact " + (i + 1) + " · " + err.message);
        }
      });
      if (csv) save("contacts.csv", C.exportCsv(contacts, Papa, opts), "text/csv;charset=utf-8");
      else save("contacts.vcf", cards.join(""), "text/vcard;charset=utf-8");
    } catch (err) {
      error(err.message);
    }
  }
  $("csv").onclick = () => download(true);
  $("vcf").onclick = () => download(false);
  $("template").onclick = () => save("example.csv", C.exportCsv(example(), Papa), "text/csv;charset=utf-8");
  $("scope").onchange = list;
  $("prev").onclick = () => {
    page--;
    current = filtered[page * pageSize];
    resetShare();
    refresh();
  };
  $("next").onclick = () => {
    page++;
    current = filtered[page * pageSize];
    resetShare();
    refresh();
  };
  $("search").oninput =
    $("order").onchange =
    $("only").onchange =
      () => {
        current = -1;
        resetShare();
        refresh();
      };
  function replace(next, isSample) {
    rows = next;
    sample = isSample;
    current = next.length ? 0 : -1;
    history = [];
    tab = "edit";
    resetFilters();
    resetShare();
    error();
    tell("notice");
    refresh();
  }
  $("undo").onclick = () => {
    if (!history.length) return;
    const state = history.pop();
    batch = false;
    rows = state.rows;
    current = state.current;
    sample = state.sample;
    resetFilters();
    resetShare();
    error();
    tell("notice");
    tab = "edit";
    refresh();
  };
  $("remove").onclick = () => {
    if (current < 0) return;
    remember();
    sample = false;
    rows = rows.filter((_, j) => j !== current);
    current = -1;
    resetShare();
    error();
    tell("notice");
    refresh();
  };
  $("new").onclick = () => {
    if (sample) replace([], false);
    remember();
    rows = [C.blank(), ...rows];
    current = 0;
    tab = "edit";
    resetFilters();
    resetShare();
    error();
    refresh();
    $("name").focus();
  };
  $("clear").onclick = () => {
    if (sample || confirm("Clear all contacts and undo history from this tab?")) replace([], false);
  };
  $("example").onclick = () => {
    if (sample || !rows.length || confirm("Replace this list and undo history with the sample?"))
      replace(example(), true);
  };
  function mapping(data) {
    pending = data;
    $("layout").hidden = !!data;
    $("mapping").hidden = !data;
    $("cols").replaceChildren();
    $("summary").textContent = "";
    for (const key of ["new", "undo", "clear", "csv", "vcf", "scope", "open"]) $(key).disabled = !!data;
    if (!data) {
      refresh();
      return;
    }
    $("summary").textContent =
      data.data.length + " records. Match each column or ignore it. Only email and phone fields can repeat.";
    data.headers.forEach((header, i) => {
      const line = node("label", ""),
        select = node("select", ""),
        title = node("span", "");
      title.append(
        node("b", header.slice(0, 90) || "Column " + (i + 1)),
        node("small", data.data[0][i].slice(0, 120) || "Empty first row"),
      );
      select.dataset.track = "Map contact field";
      select.add(new Option("Ignore", ""));
      for (const k of C.keys) select.add(new Option(C.fields[k], k));
      select.value = data.map[i];
      select.onchange = () => {
        data.map[i] = select.value;
      };
      line.append(title, select);
      $("cols").append(line);
    });
  }
  function commit(next, notice) {
    const append = rows.length && !sample;
    if (append && rows.length + next.length > C.max)
      throw Error("Up to 5,000 contacts. Clear the current list to open a different batch.");
    if (append) {
      if (
        !confirm(
          "Append " +
            next.length +
            " contacts to the " +
            rows.length +
            " already open? Clear the list first to import separately.",
        )
      )
        throw Error("Import cancelled. Your list is unchanged.");
      remember();
      current = rows.length;
      rows = rows.concat(next);
      resetFilters();
      resetShare();
      tab = "edit";
      refresh();
    } else replace(next, false);
    tell("notice", "Imported " + next.length + " contacts. " + notice);
  }
  $("apply").onclick = () => {
    error();
    try {
      const data = C.convert(pending, pending.map),
        n = pending.map.filter((k) => !k).length;
      commit(data, n ? n + " columns ignored." : "");
      mapping(null);
    } catch (err) {
      error(err.message);
    }
  };
  $("cancel").onclick = () => {
    error();
    mapping(null);
  };
  let loading = false;
  async function open(files) {
    if (loading || !files.length || pending) return;
    loading = true;
    error();
    tell("notice");
    clearTimeout(timer);
    root.inert = true;
    try {
      if (files.length > 100 || files.reduce((s, f) => s + f.size, 0) > 8 * 1024 * 1024)
        throw Error("Choose up to 100 files and 8 MiB per import.");
      const read = async (file) => {
        try {
          return new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
        } catch {
          throw Error("Cannot read this file as UTF-8. Export it as UTF-8 and retry.");
        }
      };
      if (files.length === 1 && /\.(csv|tsv)$/i.test(files[0].name)) mapping(C.table(await read(files[0]), Papa));
      else {
        if (!files.every((f) => /\.(vcf|vcard)$/i.test(f.name)))
          throw Error("Choose one CSV or TSV, or a batch of VCF files.");
        const next = [],
          ignored = new Set();
        for (const file of files) {
          const result = C.readVcf(await read(file));
          next.push(...result.rows);
          for (const k of result.ignored) ignored.add(k);
          if (next.length > C.max) throw Error("Limit the list to 5,000 contacts.");
        }
        commit(
          next,
          "Phone and email labels are omitted." +
            (ignored.size ? " Other skipped fields include " + [...ignored].slice(0, 6).join(", ") + "." : ""),
        );
      }
    } catch (err) {
      error(err.message);
    } finally {
      loading = false;
      root.inert = false;
    }
  }
  $("open").onclick = $("drop").onclick = () => $("input").click();
  $("input").onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    open(files);
  };
  for (const type of ["dragover", "drop"])
    document.addEventListener(type, (e) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      root.classList.toggle("lm-drop", type === "dragover");
      if (type === "drop") open(Array.from(e.dataTransfer.files));
    });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) root.classList.remove("lm-drop");
  });
  replace(example(), true);
})();
