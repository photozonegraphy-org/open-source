"use strict";
(() => {
  const $ = (id) => document.getElementById("sc-" + id),
    root = document.getElementById("lm");
  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }
  const size = (n) =>
    n < 1000 ? n + " B" : n < 1000000 ? (n / 1000).toFixed(1) + " KB" : (n / 1000000).toFixed(2) + " MB";
  function sample() {
    const head = (title) => `<!doctype html>
<html lang="en">
<head>
<title>${title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="A field journal from the coast">
<link rel="stylesheet" href="style.css">
</head>
<body>`;
    const source = {
      "index.html":
        head("Coastline studio") +
        `
<h1>Coastline studio</h1>
<a href="Work.html">Portfolio</a>
<a href="about.html#contact">Get in touch</a>
<img src="images/tide.jpg">
<a href="https://example.com/">Journal</a>
</body></html>`,
      "work.html":
        head("Selected work") + '<h1>Summer</h1><img alt="Harbor" src="images/tide.jpg"></body></html>',
      "about.html": head("Coastline studio") + '<h1>About</h1><a href="index.html">Home</a></body></html>',
      "style.css": "body { color: #15314a }\n.hero { background: url(images/sunset.jpg) }",
    };
    return [
      ...Object.entries(source).map(([path, text]) => ({
        path,
        text,
        size: new TextEncoder().encode(text).length,
      })),
      { path: "images/tide.jpg", size: 168440 },
    ];
  }
  let files = [],
    title = "",
    report = null,
    tab = "Issues",
    page = 0,
    busy = false,
    runID = 0;
  function status(msg, error = false) {
    $("status").textContent = msg;
    $("status").classList.toggle("sc-error", error);
  }
  function controls() {
    for (const id of ["open", "dir", "demo", "base", "clean", "run", "csv", "json", "map"])
      $(id).disabled = busy || (["run", "csv", "json", "map"].includes(id) && !report);
    $("hint").textContent = report?.base
      ? "Review generated URLs before publishing."
      : "Add a public URL for sitemap export.";
  }
  function resetFilters() {
    $("level").value = "";
    $("query").value = "";
    $("type").value = "";
    page = 0;
  }
  function overview() {
    $("project").textContent = title || "Website report";
    $("total").textContent = report ? report.files + " files · " + size(report.bytes) : "";
    $("stats").replaceChildren();
    const issues = report?.issues || [];
    for (const [label, value, kind] of [
      ["Errors", issues.filter((i) => i.level === "Error").length, "Error"],
      ["Warnings", issues.filter((i) => i.level === "Warning").length, "Warning"],
      ["Pages", report?.pages.length, "Pages"],
      ["Local references", report?.local, "Links"],
    ]) {
      const button = node("button", null, "sc-" + kind);
      button.append(node("strong", report ? value : "—"), node("span", label));
      button.disabled = !report || kind === "Links";
      if (kind === "Links") button.title = "All internal URLs found, including repeated references";
      button.onclick = () => {
        resetFilters();
        tab = kind === "Pages" ? "Pages" : "Issues";
        if (tab === "Issues") $("level").value = kind;
        render();
      };
      $("stats").append(button);
    }
    $("type").replaceChildren(
      new Option("All checks", ""),
      ...[...new Set(issues.map((i) => i.type))].sort().map((t) => new Option(t, t)),
    );
    resetFilters();
    tab = "Issues";
    render();
    controls();
  }
  function resultRow(item) {
    const row = node("details", null, "sc-result"),
      summary = node("summary"),
      body = node("div", null, "sc-more");
    let label,
      name,
      detail,
      description,
      file = item.file;
    if (item.line) file += " · line " + item.line;
    if (tab === "Issues") {
      label = item.level;
      name = item.message;
      detail = item.target || item.type;
      description = item.fix;
    } else if (tab === "Pages") {
      label = item.noindex ? "Noindex" : "HTML";
      name = item.title || "Untitled";
      detail = item.links + " links · " + size(item.size);
      description =
        (report.base ? item.url : new URL(item.url).pathname) +
        " · " +
        (item.reachable == null
          ? "No home page"
          : item.reachable
            ? "Reachable from home"
            : "No link path from home");
    } else if (tab === "Assets") {
      label = "File";
      name = item.file;
      file = item.references + " direct references";
      detail = size(item.size);
      description =
        "Counts references in checked HTML and CSS. Scripts, dynamic URLs and other files may also use this asset.";
    } else {
      label = "Unverified";
      name = item.url;
      detail = "External";
      description = "Outside the selected website. Check this destination manually.";
    }
    const middle = node("div");
    middle.append(node("b", name), node("code", file || "Site root"));
    summary.append(node("span", label, "sc-tag sc-" + label), middle, node("code", detail));
    body.append(node("p", description));
    if (item.target) body.append(node("code", item.target));
    if (item.line) {
      const source = files.find((f) => f.path === item.file)?.text;
      if (source) {
        const line = source.split("\n", item.line)[item.line - 1] || "";
        body.append(node("pre", line.trim().slice(0, 500) + (line.length > 500 ? "…" : "")));
      }
    }
    row.append(summary, body);
    return row;
  }
  function render() {
    for (const b of $("tabs").children) b.setAttribute("aria-pressed", b.dataset.tab === tab);
    const issue = tab === "Issues";
    $("level").hidden = $("type").hidden = !issue;
    const list = report?.[tab.toLowerCase()] || [],
      q = $("query").value.trim().toLowerCase();
    const items = list.filter(
      (item) =>
        (!issue ||
          ((!$("level").value || item.level === $("level").value) &&
            (!$("type").value || item.type === $("type").value))) &&
        (!q || Object.values(item).some((v) => String(v).toLowerCase().includes(q))),
    );
    const start = page * 20;
    $("results").replaceChildren(...items.slice(start, start + 20).map(resultRow));
    if (!items.length)
      $("results").append(
        node(
          "p",
          !report
            ? "Open a website folder, ZIP or example to start."
            : list.length
              ? "No matches. Try another search or filter."
              : issue
                ? "No issues found by these checks. Test your site on its host before publishing."
                : "No entries in this section.",
          "sc-empty",
        ),
      );
    $("showing").textContent = items.length
      ? start + 1 + "–" + Math.min(start + 20, items.length) + " of " + items.length
      : "0 results";
    $("prev").disabled = !page;
    $("next").disabled = start + 20 >= items.length;
  }
  async function scan(load, label) {
    if (busy) return;
    const id = ++runID;
    busy = true;
    controls();
    const progress = (stage) => async (i, n) => {
      if (id !== runID) throw Error("Cancelled");
      status(stage + " " + i + " of " + n + " files…");
      await new Promise((r) => setTimeout(r, 0));
      if (id !== runID) throw Error("Cancelled");
    };
    try {
      if (!window.PZEditor?.parse)
        throw Error("HTML parser unavailable. Refresh and check the shared Web Playground files.");
      status("Reading files…");
      const next = await load(progress("Reading"));
      if (id !== runID) return;
      const result = await SiteCheck.audit(next.files, PZEditor, {
        base: $("base").value,
        clean: $("clean").checked,
        progress: progress("Checking"),
      });
      if (id !== runID) return;
      report = result;
      files = next.files;
      title = label + (next.prefix ? " · " + next.prefix : "");
      overview();
      status(
        (label === "Example · Coastline studio" ? "Sample report. " : "Check complete. ") +
          (report.issues.length ? "Expand a finding to see how to fix it." : "Review pages and assets below."),
      );
    } catch (e) {
      if (id === runID) status(e.message + (report ? " Previous report retained." : ""), true);
    } finally {
      if (id === runID) {
        busy = false;
        controls();
      }
    }
  }
  function example() {
    $("base").value = "";
    $("clean").checked = false;
    return scan(() => ({ files: sample() }), "Example · Coastline studio");
  }
  $("demo").onclick = example;
  $("run").onclick = () => scan(() => ({ files }), title);
  $("clear").onclick = () => {
    runID++;
    busy = false;
    files = [];
    report = null;
    title = "";
    $("base").value = "";
    $("clean").checked = false;
    overview();
    status("Files cleared.");
  };
  function changed() {
    if (report) status("Settings changed. Recheck files to refresh the report.");
  }
  $("base").oninput = changed;
  $("clean").onchange = changed;
  $("base").onkeydown = (e) => {
    if (e.key === "Enter") $("run").click();
  };
  $("open").onclick = () => $("files").click();
  $("dir").onclick = () => $("folder").click();
  for (const id of ["files", "folder"])
    $(id).onchange = (e) => {
      const list = Array.from(e.target.files);
      e.target.value = "";
      if (!list.length) return;
      const folder = list[0].webkitRelativePath?.split("/")[0];
      const input = list.map((file) => ({
        file,
        path: file.webkitRelativePath?.split("/").slice(1).join("/") || file.name,
      }));
      scan((cb) => SiteFiles.read(input, cb), folder || (list.length === 1 ? list[0].name : "Selected files"));
    };
  root.addEventListener("dragover", (e) => {
    e.preventDefault();
    root.classList.add("lm-drop");
  });
  root.addEventListener("dragleave", (e) => {
    if (!root.contains(e.relatedTarget)) root.classList.remove("lm-drop");
  });
  root.addEventListener("drop", (e) => {
    e.preventDefault();
    root.classList.remove("lm-drop");
    if (busy) return;
    const label = e.dataTransfer.files.length === 1 ? e.dataTransfer.files[0].name : "Dropped files";
    scan(async (cb) => SiteFiles.read(await SiteFiles.dropped(e.dataTransfer), cb), label);
  });
  for (const b of $("tabs").children)
    b.onclick = () => {
      tab = b.dataset.tab;
      resetFilters();
      render();
    };
  for (const id of ["level", "type", "query"])
    $(id).oninput = () => {
      page = 0;
      render();
    };
  $("prev").onclick = () => {
    page--;
    render();
  };
  $("next").onclick = () => {
    page++;
    render();
  };
  function download(name, text, type) {
    const link = node("a");
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    status("Download requested for " + name + ".");
  }
  $("json").onclick = () => download("site-report.json", JSON.stringify(report, null, 2), "application/json");
  $("csv").onclick = () => {
    const cols = ["level", "type", "file", "line", "message", "target", "fix"];
    const cell = (v) =>
      '"' +
      String(v)
        .replace(/^(?=\s*[=+@-])/, "'")
        .replaceAll('"', '""') +
      '"';
    download(
      "site-issues.csv",
      "\uFEFF" +
        [cols, ...report.issues.map((i) => cols.map((k) => i[k]))]
          .map((row) => row.map(cell).join(","))
          .join("\r\n"),
      "text/csv;charset=utf-8",
    );
  };
  $("map").onclick = () => {
    try {
      if (
        !$("base").value.trim() ||
        report.base !== SiteCheck.baseURL($("base").value).href ||
        report.clean !== $("clean").checked
      )
        throw Error("Enter the public URL and recheck files first.");
      download("sitemap.xml", SiteCheck.sitemap(report), "application/xml");
    } catch (e) {
      status(e.message, true);
      $("base").focus();
    }
  };
  overview();
  example();
})();
