(() => {
  "use strict";
  const $ = (id) => document.getElementById("mx-" + id),
    root = document.getElementById("lm");
  const set = (k, v) => ($(k).textContent = v);
  let mode = "lab",
    tab = "overview",
    plan = null,
    busy = false;
  const checks = MailPlan.checks.map((title, i) => {
    const label = document.createElement("label"),
      box = document.createElement("input");
    box.type = "checkbox";
    box.id = "mx-confirm" + i;
    label.append(box, title);
    $("checks").append(label);
    box.onchange = update;
    return box;
  });
  function row(title, value) {
    const line = document.createElement("div"),
      name = document.createElement("span"),
      v = document.createElement("strong");
    name.textContent = title;
    v.textContent = value;
    line.append(name, v);
    $("detail").append(line);
  }
  function note(t) {
    const el = document.createElement("p");
    el.textContent = t;
    $("detail").append(el);
  }
  function detail() {
    const lab = mode === "lab",
      p = plan;
    const host = p && !lab ? p.label + "." + p.domain : "";
    $("detail").replaceChildren();
    if (tab === "steps") {
      if (!p) {
        note("Complete the domain and IP fields to preview your setup guide.");
        return;
      }
      const pre = document.createElement("pre");
      pre.textContent = MailPlan.guide(p);
      $("detail").append(pre);
    } else if (tab === "dns") {
      if (lab) {
        row("DNS changes", "None");
        row("Test submission", "127.0.0.1 · 1587");
        row("Test IMAP", "127.0.0.1 · 1143");
        row("Local webmail", "127.0.0.1 · 1080");
        note("No router forwarding. The lab also needs free local ports 1025, 1443, 1465 and 1993.");
      } else {
        if (p) {
          for (const [kind, name, value, action] of MailPlan.records(p))
            row(kind + " · " + name, value + " — " + action);
          note(
            "Planning notes only. Use Mox’s final records, including certificate and policy hosts. Publish MX last.",
          );
        }
        row("SMTP exchange", "TCP 25 · both ways");
        row("Web / TLS", "TCP 80 and 443");
        row("Secure client access", "TCP 465 and 993");
        note("No public admin listener. Never expose an unauthenticated relay.");
      }
    } else if (lab) {
      row("Mail server", "Mox · localserve");
      row("Bind address", "127.0.0.1 only");
      row("Webmail", "http://127.0.0.1:1080/webmail/");
      row("Delivery test", "SMTP → IMAP → webmail check");
      row("Storage", "Temporary · clears on normal exit");
      row("Internet delivery", "Disabled");
    } else {
      row("First address", p ? p.user + "@" + p.domain : "Awaiting settings");
      row("Mail host", host || "Awaiting settings");
      row("Incoming IMAP", "TLS · 993");
      row("Outgoing SMTP", "TLS · 465");
      row("Webmail / admin", "Localhost or SSH tunnel");
      row("Installation", "/opt/photozone-mail");
      note(
        "Run the host checks before installation. DNS, port forwarding, service activation and backups remain under your control.",
      );
    }
    $("detail").scrollTop = 0;
  }
  function update() {
    const lab = mode === "lab",
      windows = $("os").value === "windows";
    root.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
    root.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === tab));
    $("lab").hidden = !lab;
    $("public").hidden = lab;
    $("wsl").hidden = !windows;
    set(
      "osinfo",
      windows
        ? "Use WSL 2 with Ubuntu 24.04 named Ubuntu. Launch Ubuntu once, create a regular user, then double-click Start lab.cmd in the extracted kit."
        : "With Python 3.12 or newer, open the extracted folder in a terminal and run python3 -I setup.py lab",
    );
    set("title", lab ? "Local mail lab" : "Domain mail server");
    set("from", lab ? "Submit" : "Internet");
    set("to", lab ? "Read mail" : "Mailbox");
    set("status", "");
    set("error", "");
    try {
      const values = { mode };
      for (const k of ["domain", "label", "user", "network", "ip"]) values[k] = $(k).value.trim().toLowerCase();
      plan = MailPlan.validate(values);
    } catch (e) {
      plan = null;
      set("error", e.message);
    }
    const n = checks.filter((c) => c.checked).length;
    set("badge", lab ? "Loopback only" : n + " of 4 confirmed");
    set("download", lab ? "Download lab kit" : "Download server kit");
    const enabled = !!plan && (lab || n === 4);
    $("download").disabled = busy || !enabled;
    $("copy").disabled = !plan;
    set(
      "advice",
      $("network").value === "direct"
        ? "Use a single public IPv4 interface. No other global addresses or bridge interfaces. The host runs preflight checks before setup."
        : "Reserve the LAN address and verify your router has the public WAN address and preserves incoming client IPs. Never put the device in a DMZ.",
    );
    set(
      "status",
      lab
        ? "No domain or DNS changes required."
        : enabled
          ? "Self-reported prerequisites only. Run the downloaded checks on your server."
          : "Complete the fields and four confirmations to download.",
    );
    detail();
  }
  function resetConfirmations() {
    checks.forEach((b) => (b.checked = false));
  }
  for (const k of ["domain", "user", "label", "ip", "network", "os"])
    $(k).oninput = () => {
      resetConfirmations();
      update();
    };
  root.querySelectorAll("[data-mode]").forEach(
    (b) =>
      (b.onclick = () => {
        mode = b.dataset.mode;
        tab = "overview";
        resetConfirmations();
        update();
      }),
  );
  root.querySelectorAll("[data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        tab = b.dataset.tab;
        update();
      }),
  );
  $("reset").onclick = () => {
    mode = "lab";
    tab = "overview";
    resetConfirmations();
    for (const k of ["domain", "user", "label", "ip"]) $(k).value = $(k).defaultValue;
    $("os").selectedIndex = $("network").selectedIndex = 0;
    update();
  };
  $("copy").onclick = async () => {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(MailPlan.guide(plan));
      set("status", "Guide copied to your clipboard.");
    } catch {
      tab = "steps";
      update();
      set("status", "Select the instructions above and copy manually.");
    }
  };
  $("download").onclick = async () => {
    if (busy || !plan || (mode === "public" && !checks.every((c) => c.checked))) return;
    const p = plan,
      lab = p.mode === "lab";
    busy = true;
    $("download").disabled = true;
    try {
      if (!window.mailSetup || !window.JSZip)
        throw Error("The setup code or ZIP library did not load. Reload the page and try again.");
      const zip = new JSZip();
      zip.file("setup.py", window.mailSetup);
      zip.file("plan.json", JSON.stringify(p, null, 2));
      zip.file("START.txt", MailPlan.guide(p));
      if (lab)
        zip.file(
          "Start lab.cmd",
          '@echo off\r\nsetlocal\r\n"%SystemRoot%\\System32\\wsl.exe" -d Ubuntu --cd "%~dp0." --exec python3 -I ./setup.py lab\r\npause\r\n',
        );
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = lab ? "PhotoZone-Mail-Lab.zip" : "PhotoZone-Mail-Server.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      set("status", "Kit prepared. Extract all files and read START.txt before running setup.");
    } catch (e) {
      set("status", e.message);
    } finally {
      busy = false;
      $("download").disabled = !plan || (mode === "public" && !checks.every((c) => c.checked));
    }
  };
  update();
})();
