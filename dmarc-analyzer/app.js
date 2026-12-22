(() => {
  "use strict";
  const $ = (k) => document.getElementById("da-" + k),
    root = document.getElementById("lm");
  const { parse, summarize, group, csv, unpack, MiB } = Dmarc;
  const node = (tag, t, c) => {
    const e = document.createElement(tag);
    if (t !== undefined) e.textContent = t;
    if (c) e.className = c;
    return e;
  };
  const set = (k, t) => ($(k).textContent = t);
  const num = (n) => n.toLocaleString("en-US"),
    pct = (n, d) =>
      !d
        ? "—"
        : n === d
          ? "100%"
          : n && n / d < 0.001
            ? "<0.1%"
            : n / d > 0.999
              ? ">99.9%"
              : ((n / d) * 100).toFixed(1) + "%";
  const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
  const date = (t) => new Date(t * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC";
  let reports = [],
    sample = false,
    busy = false,
    tab = "sources",
    page = 0,
    rows = [],
    items = [],
    lastStatus = "",
    warnings = [];
  const size = 25;
  function example() {
    const output = [];
    for (let i = 0; i < 6; i++) {
      const begin = Date.UTC(2026, 5, 1 + Math.floor(i / 2)) / 1000;
      const body = [
        ["192.0.2.24", 1160 + 97 * i, "pass", "pass", "none", "example.org"],
        ["2001:db8::12", 235 + i * 17, "pass", "fail", "none", "news.example.org"],
        ["198.51.100.18", 85 + 3 * i, "fail", "pass", "none", "example.org"],
        ["203.0.113.42", 36 + 7 * i, "fail", "fail", "quarantine", "sender.example"],
        ["192.0.2.80", 16 + i, "fail", "fail", "reject", "example.org"],
      ]
        .map(
          ([ip, n, d, s, a, signer]) =>
            "<record><row><source_ip>" +
            ip +
            "</source_ip><count>" +
            n +
            "</count><policy_evaluated><disposition>" +
            a +
            "</disposition><dkim>" +
            d +
            "</dkim><spf>" +
            s +
            "</spf></policy_evaluated></row><identifiers><header_from>example.org</header_from></identifiers><auth_results><dkim><domain>" +
            signer +
            "</domain><selector>summer</selector><result>" +
            (signer === "sender.example" ? "pass" : d) +
            "</result></dkim><spf><domain>example.org</domain><result>" +
            s +
            "</result></spf></auth_results></record>",
        )
        .join("");
      output.push(
        parse(
          "<feedback><report_metadata><org_name>" +
            (i % 2 ? "Example Mail" : "Example Post") +
            "</org_name><report_id>sample-" +
            i +
            "</report_id><date_range><begin>" +
            begin +
            "</begin><end>" +
            (begin + 86399) +
            "</end></date_range></report_metadata><policy_published><domain>example.org</domain><p>quarantine</p></policy_published>" +
            body +
            "</feedback>",
        ),
      );
    }
    return output;
  }
  function status(message) {
    if (message !== undefined) lastStatus = message;
    set("status", (sample ? "Sample data · " : "") + lastStatus);
    $("issues").hidden = !warnings.length;
    $("issues").replaceChildren(...warnings.map((m) => node("div", m)));
  }
  function options(k, title, values) {
    const v = $(k).value;
    $(k).replaceChildren(
      new Option(title, ""),
      ...Array.from(new Set(values))
        .sort()
        .map((x) => new Option(x, x)),
    );
    if (values.includes(v)) $(k).value = v;
  }
  function controls() {
    options(
      "domain",
      "All domains",
      reports.map((r) => r.info.domain),
    );
    options(
      "org",
      "All reporters",
      reports.map((r) => r.info.org),
    );
    options(
      "action",
      "All actions",
      reports.flatMap((r) => r.rows.map((x) => x.disposition)),
    );
  }
  function reset() {
    for (const k of ["domain", "org", "result", "action", "query", "start", "end"]) $(k).value = "";
    $("sort").value = "count";
    refresh();
  }
  function matches(row, filter) {
    if (filter === "single") return (row.dkim === "pass") !== (row.spf === "pass");
    if (filter === "raw")
      return (
        row.result === "fail" &&
        [...row.signatures, ...row.senders].some((x) => x.result.toLowerCase() === "pass")
      );
    return !filter || row.result === filter;
  }
  function filter() {
    const query = $("query").value.trim().toLowerCase(),
      start = $("start").value,
      end = $("end").value;
    const vals = ["domain", "org", "result", "action"].map((k) => $(k).value);
    const [domain, org, result, action] = vals;
    rows = [];
    for (const report of reports) {
      const m = report.info,
        d = day(m.begin);
      if ((domain && domain !== m.domain) || (org && org !== m.org) || (start && d < start) || (end && d > end))
        continue;
      const include = !query || [m.org, m.domain, m.id].some((x) => x.toLowerCase().includes(query));
      for (const row of report.rows) {
        if (!matches(row, result) || (action && row.disposition !== action)) continue;
        if (
          !include &&
          ![
            row.ip,
            row.from,
            row.envelope,
            ...row.signatures.flatMap((x) => [x.selector, x.domain]),
            ...row.senders.map((x) => x.domain),
          ].some((x) => x.toLowerCase().includes(query))
        )
          continue;
        rows.push(row);
      }
    }
  }
  function overview() {
    const t = summarize(rows),
      n = t.count;
    $("metrics").replaceChildren();
    const metric = (caption, value, note) => {
      const el = node("div");
      el.append(node("span", caption), node("strong", value), node("small", note));
      $("metrics").append(el);
    };
    metric("Messages", num(n), num(new Set(rows.map((r) => r.report)).size) + " reports in view");
    metric("DMARC pass", pct(t.pass, n), num(t.pass) + " aligned");
    metric("DMARC failures", num(t.fail), num(t.unknown) + " unknown");
    metric("Sending IPs", num(new Set(rows.map((r) => r.ip)).size), num(rows.length) + " records");
    $("bars").replaceChildren();
    for (const [k, name] of [
      ["pass", "DMARC"],
      ["dkim", "DKIM"],
      ["spf", "SPF"],
    ]) {
      const bar = node("div"),
        track = node("i"),
        fill = node("em");
      fill.style.width = (n ? (t[k] / n) * 100 : 0) + "%";
      track.append(fill);
      bar.append(node("span", name), track, node("b", pct(t[k], n)));
      bar.title = num(t[k]) + " of " + num(n);
      $("bars").append(bar);
    }
    const lines = [];
    if (!n)
      lines.push(
        reports.length
          ? "No matching messages. Check your date range and filters."
          : "Open an aggregate XML report or try the example.",
      );
    else {
      lines.push(num(t.reject) + " reported as rejected · " + num(t.quarantine) + " quarantined.");
      if (t.fail) {
        const lead = group(
          rows.filter((r) => r.result === "fail"),
          (r) => r.ip,
        ).sort((a, b) => b.count - a.count)[0];
        lines.push(
          lead.key +
            " accounts for " +
            num(lead.count) +
            " failures. Check whether it belongs to a service you use or a forwarder.",
        );
      }
      if (t.raw)
        lines.push(
          num(t.raw) +
            " failed DMARC despite a raw authentication pass. Compare the signing or envelope domain with the From domain.",
        );
      if (t.unknown)
        lines.push("Missing or unrecognized alignment data affects " + num(t.unknown) + " messages.");
      if (!t.fail && !t.unknown)
        lines.push(
          "All matching messages have at least one aligned authentication method. Check other reporting periods before changing policy.",
        );
    }
    $("findings").replaceChildren(...lines.map((t) => node("p", t)));
    $("export").disabled = !rows.length || busy;
  }
  function dialog(title, pairs) {
    set("heading", title);
    $("detail").replaceChildren();
    for (const [label, value] of pairs) {
      const line = node("div");
      line.append(node("b", label), node("span", value || "—"));
      $("detail").append(line);
    }
    $("dialog").showModal();
  }
  function reportFields(m) {
    return [
      ["Reporter", m.org],
      ["Report ID", m.id],
      ["Start", date(m.begin)],
      ["End", date(m.end)],
      ["Policy domain", m.domain],
      ["Policy", m.policy],
      ["Subdomains", m.subdomain],
      ["DKIM mode", m.dkimMode],
      ["SPF mode", m.spfMode],
      ["Testing", m.testing],
      ["Legacy pct", m.percent],
      ["Report errors", m.errors.join(" · ")],
    ];
  }
  function inspect(row) {
    const raw = (x) => [x.domain, x.selector, x.scope, x.result].filter(Boolean).join(" · ");
    dialog("Authentication record", [
      ["Source IP", row.ip],
      ["Messages", num(row.count)],
      ["DMARC", row.result],
      ["Disposition", row.disposition],
      ["Header From", row.from],
      ["Envelope From", row.envelope],
      ["Aligned DKIM", row.dkim],
      ["Aligned SPF", row.spf],
      ["Raw DKIM", row.signatures.map(raw).join(" / ")],
      ["Raw SPF", row.senders.map(raw).join(" / ")],
      ["Overrides", row.reasons.join(" / ")],
      ...reportFields(row.report),
    ]);
  }
  function button(label, act) {
    const b = node("button", label);
    b.onclick = act;
    return b;
  }
  function choose(next) {
    tab = next;
    page = 0;
    root.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === tab));
    refresh();
  }
  let exact = null;
  function table() {
    const isReport = tab === "reports",
      isRow = tab === "records",
      dates = tab === "timeline";
    const host = $(isReport ? "reports" : "table");
    $("reports").hidden = !isReport;
    $("table").hidden = isReport;
    $("sort").parentElement.hidden = isReport;
    const t = node("table"),
      head = t.createTHead().insertRow();
    const cols = isReport
      ? ["Reporter", "Domain", "Start · UTC", "Messages", "Policy", "Actions"]
      : isRow
        ? ["Source IP", "Header From", "Messages", "DMARC", "DKIM", "SPF", "Action", "Details"]
        : [
            dates ? "Start day · UTC" : "Source IP",
            "Messages",
            "Pass rate",
            "Failures",
            "Unknown",
            "Rejected",
            "Details",
          ];
    for (const title of cols) {
      const th = node("th", title);
      th.scope = "col";
      head.append(th);
    }
    const body = t.createTBody();
    function line(values) {
      const tr = body.insertRow();
      for (const v of values) {
        const cell = tr.insertCell();
        if (v instanceof Node) cell.append(v);
        else {
          cell.textContent = v;
          cell.title = v;
          if (["pass", "fail"].includes(v)) cell.className = v;
        }
      }
    }
    const pages = Math.max(1, Math.ceil(items.length / size));
    page = Math.min(page, pages - 1);
    for (const x of items.slice(page * size, (page + 1) * size)) {
      if (isReport) {
        const box = node("span");
        box.append(
          button("View", () => dialog("Report details", reportFields(x.info))),
          " ",
          button("Remove", () => {
            reports = reports.filter((r) => r !== x);
            if (!reports.length) sample = false;
            warnings = [];
            status(reports.length + " reports loaded");
            controls();
            exact = null;
            reset();
          }),
        );
        line([x.info.org, x.info.domain, day(x.info.begin), num(summarize(x.rows).count), x.info.policy, box]);
      } else if (isRow) {
        line([
          x.ip,
          x.from || "—",
          num(x.count),
          x.result,
          x.dkim,
          x.spf,
          x.disposition,
          button("Inspect", () => inspect(x)),
        ]);
      } else
        line([
          x.key,
          num(x.count),
          pct(x.pass, x.count),
          num(x.fail),
          num(x.unknown),
          num(x.reject),
          button("Records", () => {
            exact = { key: x.key, dates };
            choose("records");
          }),
        ]);
    }
    host.replaceChildren(items.length ? t : node("p", "No results to display.", "da-blank"));
    host.scrollTop = 0;
    set(
      "page",
      num(items.length) +
        " " +
        { sources: "sources", records: "records", reports: "loaded reports", timeline: "days" }[tab] +
        " · Page " +
        (page + 1) +
        " of " +
        pages,
    );
    $("prev").disabled = !page;
    $("next").disabled = page + 1 >= pages;
  }
  function refresh() {
    filter();
    if (exact) rows = rows.filter((x) => (exact.dates ? day(x.report.begin) : x.ip) === exact.key);
    $("reset").textContent = exact ? "Clear " + exact.key : "Reset filters";
    overview();
    const sort = $("sort").value;
    if (tab === "reports") items = reports;
    else {
      const records = tab === "records";
      items = records ? rows.slice() : group(rows, (x) => (tab === "timeline" ? day(x.report.begin) : x.ip));
      const value = (x) =>
        sort === "fail"
          ? records
            ? x.result === "fail"
              ? x.count
              : 0
            : x.fail
          : sort === "rate"
            ? records
              ? x.result === "pass"
                ? -1
                : 0
              : -x.pass / x.count
            : x.count;
      items.sort((a, b) => (sort === "key" ? (a.key || a.ip).localeCompare(b.key || b.ip) : value(b) - value(a)));
    }
    page = 0;
    table();
  }

  function loadExample() {
    sample = true;
    reports = example();
    warnings = [];
    exact = null;
    status("Explore six fictional reports. Importing replaces them.");
    controls();
    reset();
    choose("sources");
  }
  function cancelPaste() {
    $("xml").value = "";
    $("pastebox").hidden = true;
  }
  function clear() {
    reports = [];
    rows = [];
    items = [];
    sample = false;
    warnings = [];
    exact = null;
    $("dialog").close();
    $("detail").replaceChildren();
    $("reports").replaceChildren();
    $("table").replaceChildren();
    cancelPaste();
    status("Open a report to begin.");
    controls();
    reset();
    choose("sources");
  }
  async function add(files) {
    if (busy || !files.length) return;
    warnings = [];
    if (files.length > 100 || files.reduce((s, f) => s + f.size, 0) > 32 * MiB) {
      warnings.push("Select up to 100 files totaling 32 MiB or less.");
      status();
      return;
    }
    busy = true;
    const locks = ["open", "example", "clear", "paste", "read", "cancel"];
    locks.forEach((k) => ($(k).disabled = true));
    const budget = { entries: 0, left: 24 * MiB };
    const loaded = sample ? [] : reports.slice();
    let count = loaded.reduce((sum, r) => sum + r.rows.length, 0),
      added = 0,
      duplicates = 0;
    try {
      async function accept(xml, name) {
        try {
          const r = parse(xml);
          if (loaded.some((v) => v.key === r.key)) {
            duplicates++;
            return;
          }
          if (loaded.length >= 100 || count + r.rows.length > 25000)
            throw Error("Session limit reached. Use a smaller batch.");
          if (
            loaded.some(
              (v) =>
                v.info.org.toLowerCase() === r.info.org.toLowerCase() &&
                v.info.domain === r.info.domain &&
                v.info.begin < r.info.end &&
                v.info.end > r.info.begin,
            )
          )
            warnings.push(
              name +
                " · Overlapping reporting windows from the same reporter. Totals may include repeated messages.",
            );
          loaded.push(r);
          count += r.rows.length;
          added++;
        } catch (e) {
          warnings.push(name + " · " + e.message);
        }
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      for (const file of files) {
        set("status", "Reading " + file.name + "…");
        try {
          await unpack(file, budget, accept);
        } catch (e) {
          warnings.push(file.name + " · " + e.message);
        }
      }
      if (added) {
        reports = loaded;
        sample = false;
        exact = null;
        controls();
        reset();
        choose("sources");
        cancelPaste();
      }
      status(
        added +
          " added · " +
          duplicates +
          " duplicate IDs skipped · " +
          reports.length +
          " loaded" +
          (warnings.length ? " · Review notices below." : ""),
      );
    } finally {
      busy = false;
      locks.forEach((k) => ($(k).disabled = false));
      $("export").disabled = !rows.length;
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    add([...e.target.files]);
    e.target.value = "";
  };
  root.ondragover = (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  };
  root.ondragleave = (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("lm-drop");
  };
  root.ondrop = (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    add([...e.dataTransfer.files]);
  };
  $("paste").onclick = () => {
    $("pastebox").hidden = false;
    $("xml").focus();
  };
  $("cancel").onclick = cancelPaste;
  $("read").onclick = () => add([new File([$("xml").value], "pasted.xml", { type: "application/xml" })]);
  $("example").onclick = () => {
    if (!sample && reports.length && !confirm("Replace the loaded reports with the example?")) return;
    clear();
    loadExample();
  };
  $("clear").onclick = clear;
  $("reset").onclick = () => {
    exact = null;
    reset();
  };
  for (const k of ["domain", "org", "result", "action", "start", "end", "query", "sort"]) $(k).oninput = refresh;
  $("prev").onclick = () => {
    page--;
    table();
  };
  $("next").onclick = () => {
    page++;
    table();
  };
  root.querySelectorAll("[data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        exact = null;
        choose(b.dataset.tab);
      }),
  );
  $("close").onclick = () => $("dialog").close();
  $("dialog").onclick = (e) => {
    if (e.target === $("dialog")) $("dialog").close();
  };
  $("dialog").onclose = () => $("detail").replaceChildren();
  $("export").onclick = () => {
    if (!rows.length || busy) return;
    const ext = $("format").value,
      t = summarize(rows);
    const headline = (sample ? "Sample data · " : "") + "DMARC aggregate report · filtered messages";
    const summary = [
      headline,
      "Messages " + t.count,
      "Aligned " + t.pass + " (" + pct(t.pass, t.count) + ")",
      "Failed " + t.fail,
      "Unknown " + t.unknown,
      "DKIM aligned " + t.dkim,
      "SPF aligned " + t.spf,
      "Rejected " + t.reject,
      "Quarantined " + t.quarantine,
      "",
      "IP · messages · failed · unknown",
      ...group(rows, (x) => x.ip).map((x) => [x.key, x.count, x.fail, x.unknown].join(" · ")),
    ].join("\n");
    const body =
      ext === "txt"
        ? summary
        : ext === "csv"
          ? "\ufeff" + csv(rows)
          : JSON.stringify(
              {
                sample,
                summary: t,
                reports: Array.from(new Set(rows.map((x) => x.report)), (report) => report),
                records: rows.map((x) => ({
                  ...x,
                  reportId: x.report.id,
                  reporter: x.report.org,
                  policyDomain: x.report.domain,
                })),
              },
              null,
              2,
            );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([body], {
        type: { csv: "text/csv", json: "application/json", txt: "text/plain" }[ext] + ";charset=utf-8",
      }),
    );
    a.download = (sample ? "sample-" : "") + "dmarc-" + rows.length + "-records." + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  loadExample();
})();
