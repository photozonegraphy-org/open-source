(() => {
  "use strict";
  const $ = (id) => document.getElementById("iv-" + id),
    root = document.getElementById("lm"),
    C = window.Invoice,
    L = window.InvoiceLayout;
  const error = (s = "") => {
    $("error").textContent = s;
    $("error").hidden = !s;
  };
  if (!C || !L) {
    error("The editor failed to load. Reload to retry.");
    return;
  }
  root.dataset.track = "Invoice editor";
  const today = () => {
    const d = new Date();
    return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const node = (tag, text) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  };
  let data = C.defaults(today(), true),
    logo = null,
    view = null,
    page = 0,
    dirty = false,
    example = true,
    busy = false;
  const sampleTerms = {
    Invoice: data.terms,
    Quote: "Please confirm the scope and dates before the quote expires.",
  };
  const keys = Object.keys(data).filter((k) => !["logo", "items"].includes(k));
  const display = new Intl.DisplayNames(["en"], { type: "currency" });
  for (const code of C.currencies) $("currency").add(new Option(code + " · " + display.of(code), code));
  function panel(name) {
    for (const b of root.querySelectorAll("[data-tab]")) {
      const on = b.dataset.tab === name;
      b.setAttribute("aria-pressed", String(on));
      $(b.dataset.tab).hidden = !on;
    }
  }
  for (const b of root.querySelectorAll("[data-tab]")) b.onclick = () => panel(b.dataset.tab);
  $("next").onclick = () => panel("items");
  function resize() {
    if (!view) return;
    const z = $("zoom").value,
      stage = $("stage"),
      width = stage.clientWidth - 32;
    const fit = Math.min(width, ((stage.clientHeight - 32) * view.w) / view.h);
    $("preview").style.width =
      Math.max(1, Math.floor(z === "width" ? width : (Number(z) * view.w * 96) / 72 || fit)) + "px";
  }
  new ResizeObserver(resize).observe($("stage"));
  function paint() {
    const invoice = data.kind === "Invoice";
    $("dateLabel").textContent = invoice ? "Due date" : "Valid until";
    $("convert").hidden = invoice;
    $("paidBox").hidden = !invoice;
    $("remove").disabled = !logo;
    $("add").disabled = data.items.length >= 100;
    $("color").disabled = data.theme === "mono";
    for (const b of $("colors").children) b.disabled = data.theme === "mono";
    view = null;
    error();
    const totals = [...$("list").querySelectorAll("output")];
    try {
      const result = C.calculate(data);
      const plan = L.plan(data, result, logo);
      page = Math.min(page, plan.pages.length - 1);
      L.preview($("preview"), plan, page);
      view = plan;
      $("label").textContent = invoice
        ? result.balance
          ? "Balance due"
          : result.paid
            ? "Paid in full"
            : "Nothing due"
        : "Quote total";
      $("total").textContent = data.currency + " " + C.format(result.balance, data.currency);
      $("page").textContent = "Page " + (page + 1) + " of " + view.pages.length;
      $("status").textContent =
        (example ? "Example · " : "") +
        data.items.length +
        (data.items.length === 1 ? " item" : " items") +
        " · " +
        view.pages.length +
        (view.pages.length === 1 ? " page" : " pages");
      totals.forEach((el, i) => (el.textContent = C.format(result.amounts[i], data.currency)));
    } catch (e) {
      $("status").textContent = "Check details";
      $("page").textContent = "Preview";
      $("total").textContent = "—";
      $("label").textContent = invoice ? "Balance due" : "Quote total";
      totals.forEach((el) => (el.textContent = "—"));
      error(e.message);
    }
    $("preview").hidden = !view;
    $("empty").hidden = !!view;
    $("prev").disabled = !view || page === 0;
    $("forward").disabled = !view || page === view.pages.length - 1;
    $("download").disabled = !view;
    resize();
  }
  function changed() {
    dirty = true;
    example = false;
    paint();
  }
  function items() {
    $("list").replaceChildren();
    data.items.forEach((row, i) => {
      const box = node("div");
      box.className = "iv-item";
      const top = node("div");
      top.className = "lm-row";
      const label = node("b", "Item " + (i + 1));
      label.className = "lm-gap";
      const action = (title, fn, disabled = false) => {
        const btn = node("button", title);
        btn.onclick = fn;
        btn.disabled = disabled;
        btn.setAttribute("aria-label", title + " item " + (i + 1));
        top.append(btn);
      };
      top.append(label);
      action(
        "Move up",
        () => {
          [data.items[i - 1], data.items[i]] = [row, data.items[i - 1]];
          items();
          changed();
        },
        !i,
      );
      action(
        "Copy",
        () => {
          data.items.splice(i + 1, 0, { ...row });
          items();
          changed();
        },
        data.items.length >= 100,
      );
      action(
        "Remove",
        () => {
          data.items.splice(i, 1);
          items();
          changed();
        },
        data.items.length === 1,
      );
      box.append(top);
      const grid = node("div");
      grid.className = "iv-prices";
      for (const [key, name] of [
        ["description", "Description"],
        ["qty", "Quantity"],
        ["rate", "Rate"],
      ]) {
        const holder = node("label", name),
          el = node(key === "description" ? "textarea" : "input");
        el.dataset.key = key;
        el.value = row[key];
        el.maxLength = key === "description" ? 400 : 20;
        el.autocomplete = "off";
        if (key !== "description") {
          el.type = "text";
          el.inputMode = "decimal";
        } else el.rows = 2;
        el.oninput = () => {
          row[key] = el.value;
          changed();
        };
        holder.append(el);
        if (key === "description") box.append(holder);
        else grid.append(holder);
      }
      const cell = node("div", "Amount");
      cell.append(node("output"));
      grid.append(cell);
      box.append(grid);
      $("list").append(box);
    });
  }
  function sync() {
    for (const k of keys) $(k).value = data[k];
    items();
    paint();
  }
  function replace(d, img, isExample = false) {
    data = d;
    logo = img;
    example = isExample;
    dirty = false;
    page = 0;
    panel("details");
    sync();
  }
  function confirmChange() {
    return !dirty || confirm("Replace the current edits? Save a project first to keep them.");
  }
  $("new").onclick = () => {
    if (confirmChange()) replace(C.defaults(today()), null);
  };
  $("example").onclick = () => {
    if (confirmChange()) replace(C.defaults(today(), true), null, true);
  };
  for (const k of keys) {
    $(k).autocomplete = "off";
    $(k).oninput = () => {
      if (k === "kind") {
        const toQuote = $("kind").value === "Quote";
        if (
          toQuote &&
          Number(data.paid) > 0 &&
          !example &&
          !confirm("Switch to a quote and clear the payment recorded on this invoice?")
        ) {
          $("kind").value = data.kind;
          return;
        }
        if (toQuote) $("paid").value = data.paid = "0";
        if (data.terms === sampleTerms[toQuote ? "Invoice" : "Quote"])
          $("terms").value = data.terms = sampleTerms[$("kind").value];
        $("number").value = data.number = data.number.replace(toQuote ? /^INV-/ : /^Q-/, toQuote ? "Q-" : "INV-");
      }
      data[k] = $(k).value;
      changed();
    };
  }
  $("convert").onclick = () => {
    if (data.terms === sampleTerms.Quote) data.terms = sampleTerms.Invoice;
    data.kind = "Invoice";
    data.paid = "0";
    data.number = data.number.startsWith("Q-")
      ? "INV-" + data.number.slice(2)
      : ("INV-" + data.number).slice(0, 42);
    data.issued = today();
    data.due = C.addDays(data.issued, 14);
    dirty = true;
    example = false;
    page = 0;
    panel("details");
    sync();
    if (view) error("Invoice created. Check the document number, due date and payment terms.");
  };
  for (const b of root.querySelectorAll("[data-days]"))
    b.onclick = () => {
      try {
        $("due").value = data.due = C.addDays(data.issued, Number(b.dataset.days));
        changed();
      } catch (e) {
        error(e.message);
      }
    };
  for (const [name, hex] of Object.entries({
    Pine: "#145b52",
    Navy: "#183452",
    Blue: "#2354a2",
    Plum: "#643c67",
    Carmine: "#8e2844",
    Ochre: "#995325",
  })) {
    const b = node("button");
    b.style.background = hex;
    b.title = name;
    b.setAttribute("aria-label", name);
    b.onclick = () => {
      $("color").value = data.color = hex;
      changed();
    };
    $("colors").append(b);
  }
  $("add").onclick = () => {
    data.items.push({ description: "", qty: "1", rate: "0" });
    items();
    changed();
    $("list").lastElementChild.querySelector("textarea").focus();
  };
  $("remove").onclick = () => {
    data.logo = "";
    logo = null;
    changed();
  };
  $("prev").onclick = () => {
    page--;
    paint();
  };
  $("forward").onclick = () => {
    page++;
    paint();
  };
  $("zoom").onchange = resize;
  $("expand").onclick = () => {
    const expanded = root.classList.toggle("iv-expanded");
    $("expand").textContent = expanded ? "Exit" : "Expand";
    $("expand").setAttribute("aria-pressed", String(expanded));
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root.classList.contains("iv-expanded")) $("expand").click();
  });
  function save(name, content, type) {
    const a = node("a");
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  const basename = () =>
    data.kind.toLowerCase() + "-" + (data.number.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 42) || "draft");
  $("save").onclick = () => {
    try {
      const project = C.validate(data);
      save(basename() + ".json", JSON.stringify({ version: 1, document: project }, null, 2), "application/json");
    } catch (e) {
      error(e.message);
    }
  };
  $("sample").onclick = () =>
    save(
      "example-items.csv",
      "Description,Quantity,Rate\r\nPortrait session,1,450\r\nRetouching,8,25\r\n",
      "text/csv",
    );
  async function run(fn) {
    if (busy) return;
    busy = true;
    root.inert = true;
    root.setAttribute("aria-busy", "true");
    const old = $("status").textContent;
    $("status").textContent = "Working…";
    try {
      await fn();
    } catch (e) {
      error(e.message);
    } finally {
      if ($("status").textContent === "Working…") $("status").textContent = old;
      busy = false;
      root.inert = false;
      root.removeAttribute("aria-busy");
    }
  }
  $("download").onclick = () =>
    run(async () => {
      C.ready(data);
      C.validate(data);
      const bytes = await L.pdf(view);
      save(basename() + ".pdf", bytes, "application/pdf");
      error();
    });
  async function imageData(file) {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const ascii = new TextDecoder().decode(header);
    if (!(
      (header[0] === 137 && ascii.slice(1, 4) === "PNG") ||
      (header[0] === 255 && header[1] === 216 && header[2] === 255) ||
      (ascii.startsWith("RIFF") && ascii.endsWith("WEBP"))
    ))
      throw Error("Use a PNG, JPEG or WebP logo.");
    const bmp = await createImageBitmap(file);
    try {
      const scale = Math.min(1, 900 / bmp.width, 500 / bmp.height);
      const canvas = node("canvas");
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/png");
    } finally {
      bmp.close();
    }
  }
  async function decode(src) {
    if (!src) return null;
    const img = new Image();
    img.src = src;
    await img.decode();
    if (img.width > 900 || img.height > 500) throw Error("Logo dimensions exceed the project limit.");
    return img;
  }
  function load(file, kind) {
    if (!file) return;
    run(async () => {
      if (!file.size || file.size > 5242880) throw Error("Choose a nonempty file up to 5 MiB.");
      if (kind === "logo") {
        const src = await imageData(file);
        const img = await decode(src);
        data.logo = src;
        logo = img;
        changed();
      } else if (kind === "csv") {
        if (!window.Papa) throw Error("CSV reader unavailable. Reload to retry.");
        const lines = C.importItems(
          new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()),
          Papa,
        );
        const next = C.validate({ ...data, items: lines });
        // Validate imported amounts independently of any existing deposit or discount.
        C.calculate({ ...next, discount: "0", paid: "0" });
        if (
          !confirm(
            "Replace line items with " +
              lines.length +
              " imported rows? The current adjustments and payments will remain.",
          )
        )
          return;
        data.items = lines;
        page = 0;
        panel("items");
        items();
        changed();
      } else {
        const project = JSON.parse(await file.text());
        if (project?.version !== 1) throw Error("Choose a saved Invoice Maker JSON project.");
        const next = C.validate(project.document);
        const img = await decode(next.logo);
        if (confirmChange()) replace(next, img);
      }
    });
  }
  for (const [button, key] of [
    ["open", "file"],
    ["upload", "logo"],
    ["import", "csv"],
  ]) {
    $(button).onclick = () => $(key).click();
    $(key).onchange = (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      load(file, key);
    };
  }
  sync();
})();
