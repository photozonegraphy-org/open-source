/* PhotoZone Email Header Analyzer | MIT */
(() => {
  "use strict";
  const H = window.PZHeaders,
    $ = (id) => document.getElementById("eh-" + id),
    raw = $("raw"),
    root = document.getElementById("lm");
  const sample = [
    "Received: from relay.example by mx.inbox.example with ESMTPS;",
    "    Tue, 15 Dec 2026 14:03:14 +0000",
    "Authentication-Results: mx.inbox.example;",
    "    spf=pass smtp.mailfrom=mailer.example;",
    "    dkim=pass header.d=mailer.example;",
    "    dmarc=fail header.from=studio.example",
    "Received: from dispatch.example by relay.example;",
    "    Tue, 15 Dec 2026 09:02:43 -0500",
    "Received: from workstation.example by dispatch.example;",
    "    Tue, 15 Dec 2026 14:02:40 +0000",
    "From: Studio Accounts <hello@studio.example>",
    "Reply-To: accounts@payments.example",
    "Return-Path: <bounce@mailer.example>",
    "To: Client <client@inbox.example>",
    "Subject: Updated payment details",
    "Date: Tue, 15 Dec 2026 14:02:35 +0000",
  ].join("\n");
  const buttons = root.querySelectorAll("[data-tab]");
  let data = null,
    timer,
    version = 0;
  function node(tag, content) {
    const el = document.createElement(tag);
    el.textContent = content;
    return el;
  }
  function status(text, error = false) {
    $("status").textContent = text;
    $("status").dataset.error = String(error);
  }
  function select(tab) {
    for (const b of buttons) {
      const active = b.dataset.tab === tab;
      b.setAttribute("aria-pressed", String(active));
      $(b.dataset.tab).hidden = !active;
    }
  }
  for (const b of buttons) b.onclick = () => select(b.dataset.tab);
  function invalidate() {
    clearTimeout(timer);
    version++;
    data = null;
    $("report").hidden = true;
    $("empty").hidden = false;
    for (const id of ["source", "checks", "domains", "notes", "hops", "list", "count"]) $(id).replaceChildren();
    for (const b of buttons) b.disabled = true;
  }
  function clear() {
    invalidate();
    select("overview");
    for (const id of ["file", "filter", "expected", "raw"]) $(id).value = "";
    status("Ready. Paste original headers or open a file.");
  }
  const safe = (text) =>
    text.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "�");
  function checks() {
    const report = data?.reports[$("source").selectedIndex];
    $("checks").replaceChildren();
    for (const key of H.methods) {
      const card = node("div", "");
      card.append(node("strong", key.toUpperCase()));
      const tests = report?.tests.filter((t) => t.key === key) || [];
      if (!tests.length) card.append(node("span", "Missing"));
      for (const test of tests) {
        const el = node("span", test.result);
        el.dataset.result = test.result;
        card.append(el);
        if (test.domain) card.append(node("small", test.domain));
      }
      $("checks").append(card);
    }
  }
  $("source").onchange = checks;
  function fields() {
    if (!data) return;
    const query = $("filter").value.toLowerCase().trim();
    const match = data.list.filter((h) => h.key.includes(query) || h.value.toLowerCase().includes(query));
    $("count").textContent = match.length + " of " + data.list.length + " fields · folded lines joined";
    const fragment = document.createDocumentFragment();
    for (const h of match) {
      const line = node("div", "");
      line.append(node("strong", safe(h.name)), node("div", safe(h.value)));
      fragment.append(line);
    }
    $("list").replaceChildren(fragment);
  }
  $("filter").oninput = fields;
  function interval(seconds) {
    if (seconds === null) return "Interval unknown";
    const n = Math.abs(seconds);
    return (
      (seconds < 0 ? "−" : "+") +
      (n >= 3600 ? Math.floor(n / 3600) + "h " : "") +
      (n >= 60 ? Math.floor((n % 3600) / 60) + "m " : "") +
      (n % 60) +
      "s"
    );
  }
  function timeline() {
    if (!data.route.length) $("hops").append(node("p", "No Received fields were supplied."));
    data.route.forEach((hop, i) => {
      const item = node("div", "");
      item.append(node("strong", i + 1 + ". " + hop.from + " → " + hop.by));
      const time =
        hop.time == null
          ? "Time unknown"
          : new Date(hop.time).toISOString().replace("T", " ").slice(0, 19) + " UTC";
      item.append(node("small", time + (i ? "  ·  " + interval(hop.delta) : "")));
      $("hops").append(item);
    });
  }
  function render() {
    $("empty").hidden = true;
    $("report").hidden = false;
    for (const b of buttons) b.disabled = false;
    const source = $("source");
    for (const [i, r] of data.reports.entries()) source.add(new Option(i + 1 + ". " + r.service, String(i)));
    source.disabled = !data.reports.length;
    if (source.disabled) source.add(new Option("No reports", ""));
    checks();
    const rows = [
      ["From", data.sender || "Unclear"],
      ["Reply-To", data.reply.domains.join(", ") || (data.reply.unclear ? "Unclear" : "Missing")],
      ["Return-Path", data.bounce.domains.join(", ") || (data.bounce.unclear ? "Unclear" : "Missing or empty")],
    ];
    if (data.wanted)
      rows.push([
        "Expected",
        data.wanted + (data.sender ? (data.wanted === data.sender ? " · Match" : " · Different") : ""),
      ]);
    if (data.signed.length) rows.push(["Signature d=", data.signed.join(", ")]);
    for (const [key, value] of rows) $("domains").append(node("dt", key), node("dd", value));
    for (const note of data.notes) {
      const item = node("div", "");
      item.append(node("strong", note.title), node("p", note.text));
      $("notes").append(item);
    }
    if (!data.notes.length)
      $("notes").append(node("p", "No additional comparison notes. Confirm unexpected requests separately."));
    fields();
    timeline();
    const count = (n, label) => n + " " + label + (n === 1 ? "" : "s");
    status(
      (raw.value === sample ? "Sample email · " : "") +
        [
          count(data.list.length, "field"),
          count(data.route.length, "hop"),
          count(data.reports.length, "report"),
        ].join(" · "),
    );
  }
  function run() {
    invalidate();
    try {
      if (!raw.value.trim()) throw Error("Paste original headers or open a file.");
      const text = H.headers(raw.value);
      if (text !== raw.value) raw.value = text;
      data = H.analyze(text, $("expected").value);
      render();
    } catch (e) {
      invalidate();
      status(e.message, true);
    }
  }
  function schedule() {
    invalidate();
    status("Reading headers…");
    timer = setTimeout(run, 300);
  }
  raw.oninput = () => {
    $("filter").value = "";
    schedule();
  };
  $("expected").oninput = schedule;
  raw.onfocus = () => {
    if (raw.value === sample) raw.select();
  };
  raw.onpaste = (e) => {
    const value = e.clipboardData?.getData("text/plain");
    if (!value) return;
    if (raw.value === sample || /[\r\n]/.test(value)) {
      e.preventDefault();
      invalidate();
      raw.value = "";
      $("filter").value = "";
      try {
        raw.value = H.headers(value);
        run();
      } catch (err) {
        status(err.message, true);
      }
    }
  };
  async function file(f) {
    invalidate();
    const current = version;
    select("overview");
    $("filter").value = "";
    raw.value = "";
    status("Reading header block…");
    try {
      if (!/\.(eml|txt)$/i.test(f.name)) throw Error("Use an EML or TXT file.");
      const text = await f.slice(0, H.limit + 4).text();
      if (current !== version) return;
      if (f.size > H.limit + 4 && !/\r\n\r\n|\n\n|\r\r/.test(text))
        throw Error("The header block exceeds 256 KiB.");
      raw.value = H.headers(text);
      run();
    } catch (e) {
      if (current === version) status(e.message, true);
    }
  }
  $("open").onclick = () => $("file").click();
  $("file").onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) file(f);
  };
  document.addEventListener("dragover", (e) => {
    e.preventDefault();
    $("drop").classList.add("over");
  });
  document.addEventListener("dragleave", () => $("drop").classList.remove("over"));
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    $("drop").classList.remove("over");
    if (e.dataTransfer.files.length === 1) file(e.dataTransfer.files[0]);
    else {
      invalidate();
      status("Drop one EML or TXT file.", true);
    }
  });
  $("save").onclick = () => {
    if (!data) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(H.summary(data), null, 2)], { type: "application/json" }),
    );
    const link = node("a", "");
    link.href = url;
    link.download = "header-summary.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  };
  function example() {
    clear();
    raw.value = sample;
    run();
  }
  $("sample").onclick = example;
  $("run").onclick = run;
  $("clear").onclick = () => {
    clear();
    raw.focus();
  };
  window.addEventListener("pagehide", clear);
  if (parent !== window && document.body.classList.contains("eh-frame")) {
    const resize = () =>
      parent.postMessage(
        { type: "pz-header-size", height: Math.ceil(root.getBoundingClientRect().height) },
        "https://photozonegraphy.com",
      );
    new ResizeObserver(resize).observe(root);
    resize();
  }
  example();
})();
