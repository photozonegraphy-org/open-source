/* PhotoZone Invoice & Quote Maker. All arithmetic uses integer minor units. */
(function (root) {
  "use strict";
  const currencies =
    "USD EUR GBP BDT INR PKR CAD AUD NZD JPY CNY HKD SGD MYR IDR PHP VND KRW TWD THB NPR LKR AED SAR QAR OMR KWD BHD JOD TRY ZAR NGN KES EGP GHS CHF SEK NOK DKK PLN CZK HUF RON UAH BRL MXN COP CLP ARS PEN ILS ISK XAF XOF XPF".split(
      " ",
    );
  const fail = (message) => {
    throw Error(message);
  };
  const digits = (code) =>
    ["JPY", "KRW", "VND", "CLP", "ISK", "XAF", "XOF", "XPF"].includes(code)
      ? 0
      : ["OMR", "KWD", "BHD", "JOD"].includes(code)
        ? 3
        : 2;
  const scale = (n) => 10n ** BigInt(n);
  function parse(value, n, label) {
    const s = String(value ?? "").trim();
    if (!/^(?:\d{1,12}(?:\.\d*)?|\.\d+)$/.test(s))
      fail(label + " must be a nonnegative number. Use a decimal point and no grouping separators.");
    const [whole, part = ""] = s.split(".");
    if (part.slice(n).replace(/0/g, "")) fail(label + " allows up to " + n + " decimal places.");
    return BigInt(whole || "0") * scale(n) + BigInt(part.slice(0, n).padEnd(n, "0") || "0");
  }
  const round = (a, b) => (a + b / 2n) / b;
  function format(value, code) {
    const n = digits(code),
      b = scale(n);
    const whole = (value / b).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return whole + (n ? "." + (value % b).toString().padStart(n, "0") : "");
  }
  function date(value) {
    if (!/^(19|20|21)\d\d-\d\d-\d\d$/.test(value)) fail("Use a date between 1900 and 2199.");
    const t = Date.parse(value + "T00:00:00Z");
    if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== value) fail("Check the calendar date.");
    return t;
  }
  function addDays(s, n) {
    return new Date(date(s) + n * 86400000).toISOString().slice(0, 10);
  }
  function defaults(today, example = false) {
    const d = {
      kind: "Invoice",
      number: "INV-001",
      issued: today,
      due: addDays(today, 14),
      currency: "USD",
      seller: "",
      sellerInfo: "",
      client: "",
      clientInfo: "",
      subject: "",
      notes: "",
      terms: "",
      taxName: "Tax",
      tax: "0",
      mode: "add",
      discount: "0",
      unit: "percent",
      paid: "0",
      paper: "A4",
      theme: "studio",
      color: "#145b52",
      logo: "",
      items: [{ description: "", qty: "1", rate: "0" }],
    };
    if (example)
      Object.assign(d, {
        number: "INV-1042",
        seller: "Northlight Studio",
        sellerInfo: "Portrait & editorial photography\nstudio@example.com",
        client: "Juniper Editions",
        clientInfo: "Attn. Maya Chen\naccounts@example.org",
        subject: "Spring collection  /  Campaign photography",
        notes: "Includes digital delivery of 12 finished photographs.",
        terms: "Please include the document number with your payment.",
        paid: "300",
        items: [
          { description: "Studio session · half day", qty: "1", rate: "850" },
          { description: "Retouching and color grading", qty: "12", rate: "35" },
          { description: "Studio rental", qty: "4", rate: "60" },
        ],
      });
    return d;
  }
  const caps = {
    number: 42,
    seller: 90,
    client: 90,
    sellerInfo: 420,
    clientInfo: 420,
    subject: 140,
    notes: 2000,
    terms: 1800,
    taxName: 28,
  };
  function validate(raw) {
    if (!raw || typeof raw !== "object") fail("Invalid project.");
    const out = defaults("2026-01-01");
    for (const key of Object.keys(out)) {
      if (key === "items") continue;
      const val = raw[key];
      if (
        typeof val !== "string" ||
        val.length > (key === "logo" ? 3000000 : caps[key] || 25) ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(val)
      )
        fail("Invalid project field " + key + ".");
      out[key] = val;
    }
    for (const [key, list] of Object.entries({
      kind: ["Invoice", "Quote"],
      currency: currencies,
      mode: ["add", "included"],
      unit: ["percent", "fixed"],
      paper: ["A4", "Letter"],
      theme: ["studio", "classic", "mono"],
    })) {
      if (!list.includes(out[key])) fail("Unsupported " + key + ".");
    }
    if (!/^#[a-f0-9]{6}$/i.test(out.color)) fail("Invalid accent color.");
    if (out.logo && !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(out.logo))
      fail("Use a PNG logo from a saved project.");
    if (!Array.isArray(raw.items) || !raw.items.length || raw.items.length > 100) fail("Use 1–100 line items.");
    out.items = raw.items.map((r, i) => {
      if (
        !r ||
        typeof r.description !== "string" ||
        r.description.length > 400 ||
        typeof r.qty !== "string" ||
        typeof r.rate !== "string" ||
        r.qty.length > 20 ||
        r.rate.length > 20
      )
        fail("Check line " + (i + 1) + ".");
      return { description: r.description, qty: r.qty, rate: r.rate };
    });
    return out;
  }
  function calculate(d) {
    if (!currencies.includes(d.currency)) fail("Choose a currency.");
    const n = digits(d.currency);
    if (date(d.due) < date(d.issued)) fail("The second date cannot be earlier than the issue date.");
    const amounts = d.items.map((item, i) => {
      const prefix = "Line " + (i + 1);
      const qty = parse(item.qty, 3, prefix + " quantity");
      if (!qty) fail(prefix + " needs a quantity above zero.");
      return round(qty * parse(item.rate, n, prefix + " rate"), 1000n);
    });
    const subtotal = amounts.reduce((a, b) => a + b, 0n);
    if (subtotal > 999999999999n * scale(n)) fail("Total is too large. Use a smaller amount.");
    const input = parse(d.discount, d.unit === "percent" ? 2 : n, "Discount");
    if (d.unit === "percent" && input > 10000n) fail("Discount cannot exceed 100%.");
    const discount = d.unit === "percent" ? round(subtotal * input, 10000n) : input;
    if (discount > subtotal) fail("Discount exceeds subtotal.");
    const net = subtotal - discount,
      percent = parse(d.tax, 3, "Tax rate");
    if (percent > 100000n) fail("Use a tax rate from 0 to 100%.");
    const included = d.mode === "included";
    const tax = round(net * percent, included ? 100000n + percent : 100000n);
    const total = net + (included ? 0n : tax);
    const paid = d.kind === "Invoice" ? parse(d.paid, n, "Amount paid") : 0n;
    if (paid > total) fail("Amount paid exceeds the invoice total.");
    return { amounts, subtotal, discount, net, tax, total, paid, balance: total - paid };
  }
  function ready(d) {
    for (const [key, label] of [
      ["number", "document number"],
      ["seller", "business name"],
      ["client", "client name"],
    ])
      if (!d[key].trim()) fail("Enter a " + label + " in Details before exporting.");
    const i = d.items.findIndex((r) => !r.description.trim());
    if (i >= 0) fail("Enter a description for line " + (i + 1) + " in Items.");
  }
  function importItems(text, papa) {
    const result = papa.parse(text, {
      skipEmptyLines: "greedy",
      preview: 102,
      delimitersToGuess: [",", "\t", ";"],
    });
    if (result.errors.length) fail("Check CSV delimiters and quotes.");
    const [head, ...rows] = result.data;
    if (!head || !rows.length || rows.length > 100) fail("Supply 1–100 rows and a header.");
    const headers = head.map((x) => x.trim().toLowerCase());
    const indexes = [
      ["description", "service", "item"],
      ["quantity", "qty"],
      ["rate", "price", "unit price"],
    ].map((names) => headers.findIndex((h) => names.includes(h)));
    if (indexes.includes(-1)) fail("Use the CSV headers Description, Quantity and Rate.");
    return rows.map((r, i) => {
      const [description, qty, rate] = indexes.map((j) => r[j]?.trim());
      if (r.length !== head.length || !description || description.length > 400 || !qty || !rate)
        fail("Check CSV record " + (i + 1) + ".");
      return { description, qty, rate };
    });
  }
  const api = {
    currencies,
    digits,
    format,
    parse,
    addDays,
    defaults,
    validate,
    calculate,
    ready,
    importItems,
    caps,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Invoice = api;
})(globalThis);
