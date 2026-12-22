/* PhotoZone Label Maker. All physical geometry is in millimetres. */
(function (root) {
  "use strict";
  const max = 500,
    pageLimit = 40,
    mm = 25.4,
    dpi = 300;
  const stock = {
    badges: { name: "A4 · 8 name badges", paper: "A4", columns: 2, rows: 4, w: 90, h: 60, gapX: 6, gapY: 6 },
    a21: { name: "A4 · 21 labels", paper: "A4", columns: 3, rows: 7, w: 63.5, h: 38.1, gapX: 2.5, gapY: 0 },
    us30: {
      name: "Letter · 30 labels",
      paper: "Letter",
      columns: 3,
      rows: 10,
      w: 66.675,
      h: 25.4,
      gapX: 3.175,
      gapY: 0,
    },
    a14: { name: "A4 · 14 labels", paper: "A4", columns: 2, rows: 7, w: 99.1, h: 38.1, gapX: 2.5, gapY: 0 },
    tags: { name: "A4 · 24 asset tags", paper: "A4", columns: 3, rows: 8, w: 60, h: 32, gapX: 4, gapY: 3 },
    letter10: {
      name: "Letter · 10 badges",
      paper: "Letter",
      columns: 2,
      rows: 5,
      w: 88.9,
      h: 50.8,
      gapX: 0,
      gapY: 0,
    },
    squares: {
      name: "A4 · 48 square stickers",
      paper: "A4",
      columns: 6,
      rows: 8,
      w: 30,
      h: 30,
      gapX: 2,
      gapY: 2,
    },
    single: {
      name: "4 × 6 in · single label",
      paper: "4x6",
      columns: 1,
      rows: 1,
      w: 101.6,
      h: 152.4,
      gapX: 0,
      gapY: 0,
    },
  };
  const papers = { A4: [210, 297], Letter: [215.9, 279.4], "4x6": [101.6, 152.4] };
  const fail = (m) => {
    throw Error(m);
  };
  const clean = (v) => String(v ?? "").trim();
  const key = (s) => clean(s).toLowerCase().replace(/\s+/g, " ");
  function number(v, min, upper, label, integer = false) {
    const n = Number(v);
    if (!clean(v) || !Number.isFinite(n) || n < min || n > upper || (integer && !Number.isInteger(n)))
      fail(label + " must be " + (integer ? "a whole number " : "") + "between " + min + " and " + upper + ".");
    return n;
  }
  function geometry(raw) {
    const paper = papers[raw.paper];
    if (!Array.isArray(paper)) fail("Choose a paper size.");
    const [width, height] = paper;
    const cols = number(raw.columns, 1, 12, "Columns", true),
      rows = number(raw.rows, 1, 20, "Rows", true);
    const w = number(raw.w, 12, width, "Label width"),
      h = number(raw.h, 10, height, "Label height");
    const dx = w + number(raw.gapX, 0, 100, "Column gap"),
      dy = h + number(raw.gapY, 0, 100, "Row gap");
    const mx = (width - w - (cols - 1) * dx) / 2,
      my = (height - h - (rows - 1) * dy) / 2;
    const x = mx + number(raw.offsetX ?? 0, -100, 100, "Horizontal offset"),
      y = my + number(raw.offsetY ?? 0, -100, 100, "Vertical offset");
    if (x < -0.00001 || y < -0.00001 || x > 2 * mx + 0.00001 || y > 2 * my + 0.00001)
      fail("Labels extend past the page. Reduce the grid, gaps or offsets.");
    return { width, height, cols, rows, w, h, dx, dy, x: Math.max(0, x), y: Math.max(0, y), slots: cols * rows };
  }
  function plan(g, count, copies, skipped = []) {
    const repeats = number(copies, 1, max, "Copies", true);
    number(count, 1, max, "Records", true);
    const total = count * repeats;
    if (total > max) fail("Use at most 500 labels including copies.");
    const omit = new Set(skipped);
    if ([...omit].some((i) => !Number.isInteger(i) || i < 0 || i >= g.slots)) fail("Invalid skipped position.");
    if (omit.size >= g.slots) fail("Leave at least one position on the first sheet.");
    const pages = [];
    let item = 0;
    while (item < total) {
      if (pages.length >= pageLimit) fail("Use at most 40 sheets per export.");
      const slots = [];
      for (let i = 0; i < g.slots; i++) {
        const skip = !pages.length && omit.has(i);
        slots.push({
          x: g.x + (i % g.cols) * g.dx,
          y: g.y + Math.floor(i / g.cols) * g.dy,
          skip,
          index: skip || item >= total ? null : Math.floor(item++ / repeats),
        });
      }
      pages.push(slots);
    }
    return pages;
  }
  function parse(text, papa) {
    if (text.length > 2097152) fail("Limit the pasted list to 2 MiB of text.");
    if (!text.trim()) fail("Enter a header row followed by one or more records.");
    const result = papa.parse(text.replace(/^\ufeff/, ""), {
      skipEmptyLines: "greedy",
      delimitersToGuess: [",", "\t", ";"],
      preview: max + 2,
    });
    if (result.errors.some((e) => e.code !== "UndetectableDelimiter"))
      fail("Check the quotation marks in the spreadsheet.");
    const [head, ...records] = result.data;
    if (!head || !records.length || records.length > max || head.length > 50)
      fail("Use a header, 1–500 records and up to 50 columns.");
    const headers = head.map(clean);
    if (
      headers.some((h) => !h || h === "#" || h.length > 80 || /[{}\r\n]/.test(h)) ||
      new Set(headers.map(key)).size !== headers.length
    )
      fail("Use unique column names up to 80 characters without braces. # is reserved for the row number.");
    const rows = records.map((r, i) => {
      if (r.length !== headers.length) fail("Check the number of columns in record " + (i + 1) + ".");
      if (r.some((v) => v.length > 4000)) fail("A field in record " + (i + 1) + " exceeds 4,000 characters.");
      return new Map(headers.map((h, j) => [key(h), clean(r[j])]));
    });
    // Contact Converter CSV has structured names and an optional display override.
    if (headers.some((h) => key(h) === "display name") && headers.some((h) => key(h) === "first name")) {
      for (const row of rows)
        if (!row.get("display name"))
          row.set(
            "display name",
            ["name prefix", "first name", "middle name", "last name", "name suffix"]
              .map((k) => row.get(k))
              .filter(Boolean)
              .join(" "),
          );
    }
    return { headers, rows };
  }
  function fromCards(text, contacts, papa) {
    const { rows } = contacts.readVcf(text);
    if (rows.length > max) fail("Import up to 500 contacts at a time.");
    return papa.unparse([
      [
        "Name",
        "Company",
        "Street",
        "City",
        "Region",
        "Postal code",
        "Country",
        "Role",
        "Email",
        "Phone",
        "Website",
      ],
      ...rows.map((r) => [
        r.name || contacts.person(r),
        r.company,
        r.street,
        r.city,
        r.region,
        r.postal,
        r.country,
        r.job,
        contacts.lines(r.emails)[0] || "",
        contacts.lines(r.phones)[0] || "",
        r.web,
      ]),
    ]);
  }
  function suggest(headers, style) {
    const find = (...names) => {
      const h = headers.find((h) => names.includes(key(h)));
      return h ? "{{" + h + "}}" : "";
    };
    const person = find("name", "full name", "display name", "contact", "recipient");
    const structured = [
      find("first name", "given name", "first"),
      find("last name", "family name", "surname", "last"),
    ]
      .filter(Boolean)
      .join(" ");
    const name = person || structured,
      company = find("company", "organization", "organization name", "studio", "business");
    const body =
      style === "address"
        ? [
            name,
            company,
            find("street", "address", "address 1", "street address"),
            find("address 2"),
            [
              find("city", "town"),
              find("state", "region", "state or region", "province"),
              find("postal code", "zip", "postcode", "zip code"),
            ]
              .filter(Boolean)
              .join(" "),
            find("country"),
          ]
        : [name, find("title", "job title", "role", "position"), company];
    return (
      body.filter(Boolean).join("\n") ||
      headers
        .slice(0, 3)
        .map((h) => "{{" + h + "}}")
        .join("\n")
    );
  }
  function fill(pattern, row, i) {
    const rest = pattern.replace(/{{([^{}]+)}}/g, "");
    if (/[{}]/.test(rest)) fail("Check the paired braces around each field.");
    const text = pattern.replace(/{{([^{}]+)}}/g, (_, name) => {
      if (name.trim() === "#") return String(i + 1);
      if (!row.has(key(name))) fail("Unknown field “" + name + "”. Choose a column below the template.");
      return row.get(key(name));
    });
    return text
      .split(/\r\n?|\n/)
      .map(clean)
      .filter(Boolean)
      .join("\n");
  }
  function labelData(table, pattern, qr) {
    return table.rows.map((row, i) => {
      const text = fill(pattern, row, i),
        code = qr ? fill(qr, row, i) : "";
      if (!text && !code) fail("Record " + (i + 1) + " would produce a blank label.");
      if (qr && !code) fail("Record " + (i + 1) + " has no QR value.");
      if (text.length > 1200 || code.length > 1000)
        fail("Shorten the text or QR data for record " + (i + 1) + ".");
      return { text, code };
    });
  }
  const px = (n) => Math.round((n * dpi) / mm);
  const api = { geometry, stock, papers, plan, parse, fromCards, suggest, fill, labelData, px, number, dpi, mm };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LabelMaker = api;
})(globalThis);
