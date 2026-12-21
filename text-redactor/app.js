"use strict";
(() => {
  const P = TextPrivacy,
    $ = (id) => document.getElementById(id);
  const example = `Support request • Ticket 80641295

Hi, I’m Jordan Lee from Atlas Studio.
Please send the corrected invoice to jordan.lee@example.org or call +1 202 555 0172.

The dashboard stopped updating on 2026-09-18.

Device log
  Client IP: 192.0.2.45
  URL: https://example.org/orders/80641295
  Authorization: Bearer example-token-only

Follow up with Jordan Lee at jordan.lee@example.org when this is fixed.`;
  let hits = [],
    kept = new Set(),
    result = null,
    active = 0,
    timer,
    revision = 0,
    source = "",
    concealed = false,
    loading = false;
  const checks = {};
  const say = (s, error = false) => {
    $("status").textContent = s;
    $("status").classList.toggle("error", error);
  };
  for (const [k, [name]] of Object.entries(P.groups)) {
    const label = document.createElement("label"),
      input = document.createElement("input"),
      count = document.createElement("output");
    input.type = "checkbox";
    input.checked = true;
    input.id = "type-" + k;
    count.id = "count-" + k;
    label.className = "lm-check";
    label.append(input, name, count);
    $("types").append(label);
    checks[k] = input;
    input.onchange = () => refresh();
  }
  function enabled() {
    return P.defaults.filter((k) => checks[k].checked);
  }
  function gate() {
    const can = !!result && !!result.output.trim() && !!result.covered && !loading;
    $("approve").disabled = !can;
    $("copy").disabled = $("save").disabled = !can || !$("approve").checked;
  }
  function invalidate() {
    clearTimeout(timer);
    result = null;
    $("approve").checked = false;
    $("preview").replaceChildren();
    $("summary").textContent = "";
    gate();
  }
  function select(i, reveal = false) {
    active = hits.length ? (i + hits.length) % hits.length : 0;
    const m = hits[active];
    $("jump").value = String(active);
    for (const id of ["prev", "next", "jump", "toggle"]) $(id).disabled = !m;
    $("restore").disabled = !kept.size;
    $("toggle").textContent = kept.has(active) ? "Redact this match" : "Keep this match";
    $("which").textContent = m
      ? active +
        1 +
        " of " +
        hits.length +
        " · " +
        P.groups[m.type][0] +
        (kept.has(active) ? " · Visible" : " · Redacted")
      : "No matches";
    const view = $("preview"),
      node = view.children[active];
    view.querySelector(".current")?.classList.remove("current");
    if (node) {
      node.classList.add("current");
      if (reveal) {
        view.scrollTop +=
          node.getBoundingClientRect().top - view.getBoundingClientRect().top - view.clientHeight * 0.36;
        if (!concealed) {
          const input = $("input");
          input.focus({ preventScroll: true });
          input.setSelectionRange(m.start, m.end);
          // A wrapping mirror measures the selected line without sending raw text outside the editor.
          const mirror = document.createElement("pre");
          mirror.className = "measure";
          mirror.style.width = input.clientWidth + "px";
          mirror.style.position = "absolute";
          mirror.style.visibility = "hidden";
          mirror.textContent = source.slice(0, m.start) + "|";
          document.body.append(mirror);
          input.scrollTop = mirror.offsetHeight - input.clientHeight * 0.45;
          mirror.remove();
          $("mark").disabled = source.slice(m.start, m.end).length > 256;
        }
      }
    }
  }
  function render(reveal = false) {
    invalidate();
    result = P.render(source, hits, $("mode").value, kept);
    const view = $("preview"),
      fragment = document.createDocumentFragment();
    let last = 0;
    for (const [i, m] of result.ranges.entries()) {
      const token = document.createElement("mark");
      token.dataset.match = i;
      if (m.keep) token.className = "keep";
      token.textContent = result.output.slice(m.start, m.end);
      fragment.append(result.output.slice(last, m.start), token);
      last = m.end;
    }
    fragment.append(result.output.slice(last));
    view.replaceChildren(fragment);
    $("summary").textContent = result.covered + " redacted · " + kept.size + " kept";
    for (const k of P.defaults) $("count-" + k).textContent = result.counts[k] || "0";
    const off = P.defaults.length - enabled().length;
    const warning = [];
    if (kept.size) warning.push(kept.size + " original matches will remain visible.");
    if (off) warning.push(off + " detection rules disabled.");
    if ($("mode").value === "remove") warning.push("Deletion can join neighboring text.");
    warning.push("Check names, addresses and unusual formats by hand. Detection can miss private details.");
    $("warning").textContent = warning.join(" ");
    $("warning").classList.toggle("risk", !!off || !!kept.size);
    select(active, reveal);
    gate();
    say(
      !source
        ? "Paste text or open a UTF-8 file to begin."
        : !result.covered
          ? "No redactions applied. Add custom terms or select text to hide it."
          : "Only the redacted copy is exported. Editing the input or rules resets individual exceptions.",
    );
  }
  function refresh(delay = 0) {
    invalidate();
    const value = $("input").value;
    source = "";
    kept.clear();
    hits = [];
    active = 0;
    $("jump").replaceChildren();
    $("chars").textContent = value.length.toLocaleString() + " characters";
    $("mark").disabled = true;
    for (const k of P.defaults) $("count-" + k).textContent = "0";
    select(0);
    $("warning").textContent = "";
    say("Checking text…");
    const run = () => {
      try {
        source = value;
        hits = P.scan(source, {
          enabled: enabled(),
          terms: $("terms").value,
          caseSensitive: $("exact").checked,
        });
        const opts = hits.map((m, i) => new Option(i + 1 + " · " + P.groups[m.type][0], i));
        $("jump").replaceChildren(...opts);
        render();
      } catch (e) {
        invalidate();
        say(e.message, true);
      }
    };
    if (delay) timer = setTimeout(run, delay);
    else run();
  }
  function conceal(on) {
    concealed = on;
    $("original").hidden = $("custom").hidden = on;
    $("panels").classList.toggle("solo", on);
    $("hide").setAttribute("aria-pressed", on);
    $("hide").textContent = on ? "Show original" : "Hide original";
  }
  function install(value, demo = false) {
    revision++;
    loading = false;
    conceal(false);
    // Replacing the controls also clears their native edit histories.
    for (const k of ["input", "terms"]) {
      const el = $(k);
      el.replaceWith(el.cloneNode(false));
    }
    $("input").value = value;
    $("terms").value = demo ? "Jordan Lee\nAtlas Studio" : "";
    $("mode").value = "labels";
    $("exact").checked = false;
    for (const input of Object.values(checks)) input.checked = true;
    bindText();
    if (demo) {
      $("input").onpaste = () => {
        if ($("input").value === example) {
          $("input").select();
          $("terms").value = "";
        }
      };
    }
    refresh();
  }
  function bindText() {
    for (const id of ["input", "terms"])
      $(id).oninput = () => {
        revision++;
        loading = false;
        refresh(140);
      };
    const changed = () => {
      const a = $("input"),
        s = a.value.slice(a.selectionStart, a.selectionEnd).trim();
      $("mark").disabled = !s || s.length > 256 || /[\n\r]/.test(s);
    };
    for (const k of ["onselect", "onkeyup", "onpointerup"]) $("input")[k] = changed;
  }
  $("mark").onclick = () => {
    const a = $("input"),
      s = a.value.slice(a.selectionStart, a.selectionEnd).trim();
    if (!s || s.length > 256 || /[\n\r]/.test(s)) return say("Select one phrase up to 256 characters.", true);
    const terms = $("terms").value.split("\n");
    if (!terms.includes(s)) $("terms").value = terms.filter(Boolean).concat(s).join("\n");
    checks.custom.checked = true;
    refresh();
  };
  $("exact").onchange = () => refresh();
  $("mode").onchange = () => {
    if (result) render();
  };
  $("approve").onchange = gate;
  $("all").onclick = () => {
    for (const c of Object.values(checks)) c.checked = true;
    refresh();
  };
  $("prev").onclick = () => select(active - 1, true);
  $("next").onclick = () => select(active + 1, true);
  $("jump").onchange = () => select(+$("jump").value, true);
  $("preview").onclick = (e) => {
    if (e.target.tagName === "MARK") select(+e.target.dataset.match, true);
  };
  $("toggle").onclick = () => {
    if (!result || !hits.length) return;
    kept.has(active) ? kept.delete(active) : kept.add(active);
    render(true);
  };
  $("restore").onclick = () => {
    kept.clear();
    render();
  };
  $("hide").onclick = () => conceal(!concealed);
  $("demo").onclick = () => install(example, true);
  $("clear").onclick = () => {
    install("");
    $("input").focus({ preventScroll: true });
  };
  $("open").onclick = () => $("file").click();
  async function read(file) {
    if (!file) return;
    const id = ++revision;
    loading = true;
    invalidate();
    say("Reading UTF-8 text…");
    try {
      if (file.size > 1048576) throw Error();
      const value = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (id !== revision) return;
      if (value.length > P.limit || value.includes("\0")) throw Error();
      install(value);
    } catch {
      if (id !== revision) return;
      loading = false;
      refresh();
      say(
        "Could not open file. Choose UTF-8 text up to 1 MiB and 250,000 characters. Previous text retained.",
        true,
      );
    }
  }
  $("file").onchange = (e) => {
    read(e.target.files[0]);
    e.target.value = "";
  };
  document.ondragover = (e) => e.preventDefault();
  document.ondrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files.length === 1) read(e.dataTransfer.files[0]);
    else say("Drop one text file at a time.", true);
  };
  $("save").onclick = () => {
    if ($("save").disabled || !result) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([result.output], { type: "text/plain;charset=utf-8" }));
    a.download = "redacted.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  $("copy").onclick = async () => {
    if ($("copy").disabled || !result) return;
    const value = result.output;
    const field = document.createElement("textarea");
    field.value = value;
    field.readOnly = true;
    field.className = "clipboard";
    document.body.append(field);
    field.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {}
    field.remove();
    if (!copied) {
      const range = document.createRange();
      range.selectNodeContents($("preview"));
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      say("Copy is blocked here. Use your device’s Copy action on the selected result.", true);
    } else say("Copied the redacted text. Your device may keep a clipboard history.");
  };
  window.addEventListener("pagehide", () => install(""));
  install(example, true);
  new ResizeObserver(() =>
    parent.postMessage({ type: "pz-text-height", height: document.body.offsetHeight }, "*"),
  ).observe(document.body);
})();
