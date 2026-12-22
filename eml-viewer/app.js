(() => {
  "use strict";
  const $ = (id) => document.getElementById("em-" + id),
    root = document.getElementById("lm");
  const base = document.currentScript.src;
  const status = (s) => ($("status").textContent = s);
  const node = (tag, text) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    return n;
  };
  const press = (button, on) => button.setAttribute("aria-pressed", String(on));
  const size = (n) =>
    n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KiB" : (n / 1048576).toFixed(2) + " MiB";
  if (!window.EML || !window.PostalLibrary) {
    status("Reader unavailable. Reload to retry.");
    return;
  }
  root.dataset.track = "EML viewer";
  const { limits } = EML;
  let messages = [],
    visible = [],
    current = null,
    sample = false,
    busy = false,
    tab = "message",
    sourceToken = 0;
  const sampleFiles = () =>
    [
      [
        "Maya Chen",
        "maya",
        "Print selection for the winter show",
        "Hi Alex,\n\nThe gallery team loved your coastal series. We’ve picked three photographs for the winter exhibition. Could you send the final files by Thursday?\n\nPlease use the print sizes in the attached list and leave a white border on each image.\n\nThank you,\nMaya Chen\nExhibitions · North Pier Gallery",
      ],
      [
        "Daniel Park",
        "daniel",
        "Studio booking confirmed",
        "Hi Alex,\n\nStudio Two is booked for Friday from 9 am until noon. We have reserved a paper backdrop and two lights for you.\n\nBest,\nDaniel",
      ],
      [
        "Nora Evans",
        "nora",
        "A note about the new portfolio",
        "The new portfolio looks great. Can we add the portrait series too? I’ve attached my notes.\n\nNora",
      ],
      [
        "North Pier Gallery",
        "team",
        "December opening night",
        "<h3>Winter exhibition</h3><p>Join us for opening night at <strong>North Pier Gallery</strong>.</p><ul><li>Doors open at 6 pm</li><li>Artist talk at 7 pm</li></ul>",
      ],
    ].map(([name, id, subject, text], i) => {
      const attachment = i === 0 || i === 2;
      const part =
        (attachment ? 'Content-Type: multipart/mixed; boundary="pz-example"\n\n--pz-example\n' : "") +
        "Content-Type: text/" +
        (i === 3 ? "html" : "plain") +
        "; charset=utf-8\n\n" +
        text +
        (attachment
          ? '\n--pz-example\nContent-Type: text/plain; charset=utf-8\nContent-Disposition: attachment; filename="' +
            (i ? "portfolio-notes" : "print-sizes") +
            '.txt"\n\n' +
            (i
              ? "Move portraits before landscapes."
              : "Breakwater — 30 × 40 cm\nLow tide — 40 × 60 cm\nHarbour — 40 × 60 cm") +
            "\n--pz-example--"
          : "");
      return new File(
        [
          (
            "From: " +
            name +
            " <" +
            id +
            "@example.org>\nTo: Alex Morgan <alex@example.com>\nSubject: " +
            subject +
            "\nDate: " +
            (16 - i) +
            " Dec 2026 10:2" +
            i +
            ":00 +0000\nMIME-Version: 1.0\n" +
            part
          ).replaceAll("\n", "\r\n"),
        ],
        ["print-selection", "booking", "portfolio", "invitation"][i] + ".eml",
        { type: "message/rfc822" },
      );
    });
  // A template in a detached document is inert. Rebuild only known text structures,
  // without attributes, original nodes, styles, links or loadable resources.
  function reader(html) {
    const doc = document.implementation.createHTMLDocument("");
    const template = doc.createElement("template");
    template.innerHTML = html.slice(0, limits.body);
    const out = document.createDocumentFragment(),
      lines = [];
    const tags = new Set(
      "p div br ul ol li blockquote pre code strong em b i u s sub sup h2 h3 h4 table thead tbody tfoot tr td th".split(
        " ",
      ),
    );
    const blocks = new Set("p div br li blockquote pre h2 h3 h4 tr".split(" "));
    let remaining = 15000,
      shortened = html.length > limits.body;
    function rebuild(parent, into, depth) {
      if (depth > 50) {
        shortened = true;
        return;
      }
      for (let n = parent.firstChild; n; n = n.nextSibling) {
        if (--remaining < 0) {
          shortened = true;
          return;
        }
        if (n.nodeType === 3) {
          into.append(document.createTextNode(n.data));
          lines.push(n.data);
          continue;
        }
        if (n.nodeType !== 1 || n.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
        let t = n.localName;
        if (
          /^(?:style|script|noscript|head|meta|title|iframe|template|object|embed|audio|video|textarea|button|select|canvas|picture|img|input|link|base)$/.test(
            t,
          )
        )
          continue;
        if (t === "h1") t = "h2";
        const el = tags.has(t) ? node(t) : into;
        if (el !== into) into.append(el);
        if (blocks.has(t)) lines.push("\n");
        rebuild(n, el, depth + 1);
        if (t === "th" || t === "td") lines.push("\t");
        if (blocks.has(t) && t !== "br") lines.push("\n");
      }
    }
    rebuild(template.content, out, 0);
    if (shortened) {
      out.append(node("p", "[HTML preview shortened]"));
      lines.push("\n[HTML preview shortened]");
    }
    return {
      out,
      text: lines
        .join("")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    };
  }
  // Worker contains only fixed application code and static asset URLs. No message
  // data is interpolated into the script. Restrictive hosts can use the main thread.
  function startDecoder() {
    if (!window.Worker || location.protocol === "file:") return null;
    const urls = ["vendor/postal-mime.min.js", "engine.js?v=1"].map((s) => JSON.stringify(new URL(s, base).href));
    const url = URL.createObjectURL(
      new Blob(
        [
          "importScripts(" +
            urls.join(",") +
            ");onmessage=async e=>{try{let m=await EML.parse(await e.data.arrayBuffer());postMessage({m},m.parts.map(a=>a.content))}catch(x){postMessage({error:x.code||x.message})}}",
        ],
        { type: "text/javascript" },
      ),
    );
    try {
      return new Worker(url);
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function load(files, examples = false) {
    if (busy || !files.length) return;
    busy = true;
    const errors = [];
    let worker = startDecoder(),
      added = 0,
      first = null,
      total = examples || sample ? 0 : messages.reduce((s, m) => s + m.file.size, 0);
    for (const id of ["open", "drop", "example", "remove", "clear"]) $(id).disabled = true;
    try {
      if (files.length > limits.count) errors.push("Only the first 50 files were considered.");
      for (const file of files.slice(0, limits.count)) {
        if (!examples && !/\.eml$/i.test(file.name) && file.type !== "message/rfc822") {
          errors.push("Only .eml files are supported.");
          continue;
        }
        if (file.size > limits.file || !file.size) {
          errors.push("File is empty or exceeds 25 MiB.");
          continue;
        }
        if ((!added && (sample || examples) ? 0 : messages.length) >= limits.count) {
          errors.push("Inbox full. Open up to 50 messages.");
          break;
        }
        if (total + file.size > limits.total) {
          errors.push("Skipped files over the combined 60 MiB limit.");
          continue;
        }
        status("Reading message " + (added + 1) + "…");
        try {
          let m;
          if (worker) {
            const result = await new Promise((resolve, reject) => {
              const timer = setTimeout(() => {
                worker.terminate();
                worker = null;
                reject(Error("Parsing timed out."));
              }, 15000);
              worker.onmessage = (e) => {
                clearTimeout(timer);
                resolve(e.data);
              };
              worker.onerror = (e) => {
                e.preventDefault();
                clearTimeout(timer);
                worker.terminate();
                worker = null;
                resolve(null);
              };
              worker.postMessage(file);
            });
            if (result?.error) throw Error(result.error);
            m = result?.m;
          }
          if (!m) m = await EML.parse(await file.arrayBuffer());
          m.file = file;
          m.body = m.text.trim() ? m.text : m.html ? reader(m.html).text : "";
          m.index = EML.index(m);
          if (!added) {
            if (sample || examples) messages = [];
            sample = examples;
            first = m;
          }
          messages.push(m);
          total += file.size;
          added++;
        } catch (err) {
          errors.push(
            EML.clean(file.name).slice(0, 70) +
              " — " +
              (/^(No recognizable|Parsing timed|EMAX)/.test(err.message)
                ? err.message
                : "This message could not be decoded."),
          );
        }
      }
    } finally {
      worker?.terminate();
      busy = false;
      for (const id of ["open", "drop", "example", "remove", "clear"]) $(id).disabled = false;
      if (added) {
        resetFilters();
        current = first;
        tab = "message";
      }
      refresh();
      $("errors").hidden = !errors.length;
      $("errors").textContent = [...new Set(errors)].slice(0, 4).join(" · ");
      status(
        sample
          ? "Sample inbox · Open your emails to replace these examples"
          : messages.length
            ? messages.length + " open · " + size(total)
            : "Choose or drop .eml files",
      );
    }
  }
  function resetFilters() {
    $("search").value = "";
    $("only").checked = false;
    $("find").value = "";
  }
  function dateLabel(m, short = false) {
    const d = new Date(m.date);
    if (!Number.isFinite(+d)) return short ? "" : m.date.slice(0, 70);
    return d.toLocaleString(
      undefined,
      short ? { month: "short", day: "numeric" } : { dateStyle: "medium", timeStyle: "short" },
    );
  }
  function refresh(focus = false) {
    visible = EML.filter(messages, $("search").value, $("only").checked, $("sort").value);
    if (!visible.includes(current)) current = visible[0] || null;
    $("count").textContent = visible.length + " of " + messages.length;
    $("list").replaceChildren();
    for (const m of visible) {
      const b = node("button");
      b.dataset.track = "Select saved message";
      press(b, m === current);
      const head = node("span");
      head.append(node("b", m.sender.slice(0, 100)), node("small", dateLabel(m, true)));
      b.append(
        head,
        node("strong", m.subject.slice(0, 160)),
        node("span", m.body.slice(0, 135).replace(/\s+/g, " ")),
      );
      if (m.parts.length) b.append(node("small", m.parts.length === 1 ? "1 file" : m.parts.length + " files"));
      b.onclick = () => {
        current = m;
        refresh(true);
      };
      $("list").append(b);
    }
    const active = $("list").querySelector('[aria-pressed="true"]');
    if (active) {
      const list = $("list"),
        dy = active.getBoundingClientRect().top - list.getBoundingClientRect().top;
      if (dy < 0 || dy + active.offsetHeight > list.clientHeight) list.scrollTop += dy;
      if (focus) active.focus({ preventScroll: true });
    }
    $("reader").hidden = !current;
    $("empty").hidden = !!current;
    $("empty").textContent = messages.length
      ? "No matches. Try another search or turn off With files."
      : "Open an .eml file to read it here.";
    $("clear").disabled = !messages.length || busy;
    const m = current,
      idx = visible.indexOf(m);
    $("prev").disabled = idx <= 0;
    $("next").disabled = idx >= visible.length - 1;
    $("message").replaceChildren();
    $("parts").replaceChildren();
    $("fields").replaceChildren();
    for (const id of ["subject", "from", "to", "date", "avatar", "filename", "raw", "plain"])
      $(id).textContent = "";
    if (!m) {
      $("find").value = "";
      $("filetab").textContent = "Files";
      return;
    }
    $("filename").textContent = EML.clean(m.file.name) + " · " + size(m.file.size);
    $("subject").textContent = m.subject.slice(0, 550);
    $("avatar").textContent = Array.from(m.sender)[0].toUpperCase();
    $("from").textContent = (m.from || m.sender).slice(0, 330);
    $("to").textContent = m.to ? "To " + m.to.slice(0, 260) : "No To field";
    $("date").textContent = dateLabel(m);
    $("filetab").textContent = "Files (" + m.parts.length + ")";
    $("find").value = "";
    show(tab);
  }
  function showHeaders() {
    const filter = $("find").value.toLowerCase();
    $("fields").replaceChildren();
    for (const { key, value } of current.headers) {
      if ((key + " " + value).toLowerCase().includes(filter))
        $("fields").append(node("dt", key), node("dd", value));
    }
    if (!$("fields").children.length) $("fields").append(node("dd", "No matching headers."));
  }
  function show(which) {
    if (!current) return;
    tab = which;
    const m = current,
      token = ++sourceToken;
    for (const b of root.querySelectorAll("[data-tab]")) {
      press(b, b.dataset.tab === tab);
      $(b.dataset.tab).hidden = b.dataset.tab !== tab;
    }
    $("pane").scrollTop = 0;
    const body =
      m.body.slice(0, limits.body) + (m.body.length > limits.body ? "\n[Preview shortened]" : "") ||
      "No readable message body.";
    if (tab === "message") {
      const view = $("message");
      view.replaceChildren();
      const rendered = m.html && reader(m.html);
      if (rendered?.text) view.append(rendered.out);
      else view.append(node("pre", body));
      if (m.parts.length) {
        const b = node(
          "button",
          "View " + (m.parts.length === 1 ? "attachment" : m.parts.length + " files") + " →",
        );
        b.onclick = () => show("files");
        view.append(b);
      }
    }
    if (tab === "plain") $("plain").textContent = body;
    if (tab === "headers") showHeaders();
    if (tab === "source")
      m.file
        .slice(0, limits.source)
        .text()
        .then((text) => {
          if (token === sourceToken && m === current) $("raw").textContent = text;
        })
        .catch(() => status("The source file is unavailable."));
    if (tab === "files") {
      $("parts").replaceChildren();
      $("zip").disabled = !m.parts.length || !window.JSZip;
      if (!m.parts.length) $("parts").textContent = "No files in this message.";
      for (const a of m.parts) {
        const row = node("div"),
          info = node("div"),
          b = node("button", "Save file");
        info.append(
          node("b", a.name),
          node("small", a.type + " · " + size(a.size) + (a.inline ? " · inline" : "")),
        );
        b.onclick = () => {
          if (confirmDownload()) download(a.name, new Blob([a.content], { type: "application/octet-stream" }));
        };
        row.append(info, b);
        $("parts").append(row);
      }
    }
  }

  function confirmDownload() {
    return window.confirm("Attachments may be harmful. Save only files from a source you trust. Continue?");
  }
  function download(name, blob) {
    const link = node("a");
    link.download = name;
    link.href = URL.createObjectURL(blob);
    link.dataset.track = "Save local export";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  $("zip").onclick = async () => {
    const m = current;
    if (!m?.parts.length || !confirmDownload()) return;
    $("zip").disabled = true;
    try {
      const zip = new JSZip();
      for (const p of m.parts) zip.file(p.name, p.content);
      const data = await zip.generateAsync({ type: "blob" });
      if (current === m) download("attachments.zip", data);
    } catch {
      status("Could not create ZIP. Save each file separately.");
    } finally {
      if (current === m) $("zip").disabled = false;
    }
  };
  $("txt").onclick = () =>
    download("message.txt", new Blob([EML.transcript(current)], { type: "text/plain;charset=utf-8" }));
  $("json").onclick = () =>
    download(
      "message.json",
      new Blob([JSON.stringify(EML.report(current), null, 2)], { type: "application/json" }),
    );
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(EML.transcript(current));
      status("Transcript copied");
    } catch {
      status("Clipboard unavailable. Choose Save TXT.");
    }
  };
  $("size").onchange = () => $("pane").style.setProperty("--reading", $("size").value + "px");
  $("open").onclick = $("drop").onclick = () => $("input").click();
  $("input").onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    load(files);
  };
  $("example").onclick = () => {
    if (sample || !messages.length || confirm("Replace open emails with samples?")) load(sampleFiles(), true);
  };
  $("search").oninput = $("sort").onchange = $("only").onchange = () => refresh();
  $("find").oninput = showHeaders;
  $("prev").onclick = () => {
    current = visible[visible.indexOf(current) - 1];
    refresh();
  };
  $("next").onclick = () => {
    current = visible[visible.indexOf(current) + 1];
    refresh();
  };
  function remove(all) {
    if (busy) return;
    const i = visible.indexOf(current);
    messages = all ? [] : messages.filter((m) => m !== current);
    current = all ? null : visible[i + 1] || visible[i - 1] || null;
    if (!messages.length) {
      sample = false;
      resetFilters();
    }
    $("errors").hidden = true;
    $("errors").textContent = "";
    refresh();
    status(!messages.length ? "Choose or drop .eml files" : sample ? "Sample inbox" : messages.length + " open");
  }
  $("remove").onclick = () => remove(false);
  $("clear").onclick = () => remove(true);
  $("expand").onclick = () => {
    const on = root.classList.toggle("lm-big");
    press($("expand"), on);
    $("expand").textContent = on ? "Exit" : "Expand";
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("lm-big")) $("expand").click();
  });
  for (const b of root.querySelectorAll("[data-tab]")) b.onclick = () => show(b.dataset.tab);
  for (const type of ["dragover", "drop"])
    document.addEventListener(type, (e) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      root.classList.toggle("lm-drop", type === "dragover");
      if (type === "drop") load(Array.from(e.dataTransfer.files));
    });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) root.classList.remove("lm-drop");
  });
  load(sampleFiles(), true);
})();
