/* PhotoZone Contact Converter — reusable browser and Node helpers */
(function (root) {
  "use strict";
  const max = 5000,
    fields = {
      name: "Display name",
      first: "First name",
      last: "Last name",
      company: "Company",
      job: "Job title",
      emails: "Email addresses",
      phones: "Phone numbers",
      web: "Website",
      prefix: "Name prefix",
      middle: "Middle name",
      suffix: "Name suffix",
      street: "Street",
      city: "City",
      region: "State or region",
      postal: "Postal code",
      country: "Country",
      notes: "Notes",
    };
  const keys = Object.keys(fields),
    multi = ["emails", "phones"];
  const fail = (m) => {
    throw Error(m);
  };
  const clean = (s) =>
    String(s ?? "")
      .replace(/\r\n?/g, "\n")
      .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")
      .trim();
  const lines = (s) => [
    ...new Set(
      clean(s)
        .split("\n")
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ];
  const blank = () => Object.fromEntries(keys.map((k) => [k, ""]));
  function normalized(input) {
    const row = blank();
    for (const k of keys) {
      const v = clean(input[k]);
      if (v.length > 32000) fail(fields[k] + " exceeds the field limit.");
      row[k] = multi.includes(k)
        ? lines(v).join("\n")
        : k === "notes"
          ? v
          : v
              .split("\n")
              .map((line) => line.trim())
              .join(" ");
      if (row[k].length > (k === "notes" ? 8000 : 2000))
        fail(fields[k] + " is too long. Shorten it before exporting.");
    }
    return row;
  }
  const person = (r) => [r.prefix, r.first, r.middle, r.last, r.suffix].map(clean).filter(Boolean).join(" ");
  const label = (r) =>
    clean(r.name) || person(r) || clean(r.company) || lines(r.emails)[0] || lines(r.phones)[0] || "";
  function phone(s) {
    const text = clean(s);
    if (!/^\+?[\d .()/-]+$/.test(text)) return "";
    const digits = text.replace(/\D/g, "");
    return digits.length >= 7 ? (text.startsWith("+") ? "+" : "") + digits : "";
  }
  function identities(r) {
    return [
      ...lines(r.emails)
        .filter((v) => /^[^\s@]+@[^\s@]+$/.test(v))
        .map((v) => "email:" + v.toLowerCase()),
      ...lines(r.phones)
        .map(phone)
        .filter(Boolean)
        .map((v) => "phone:" + v),
    ];
  }
  function matches(rows) {
    const groups = new Map(),
      byRow = new Map();
    rows.forEach((r, i) => {
      for (const key of new Set(identities(r))) {
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(i);
      }
    });
    for (const [key, indices] of groups)
      if (indices.length > 1)
        for (const i of indices) {
          if (!byRow.has(i)) byRow.set(i, []);
          byRow.get(i).push({ key, indices });
        }
    return byRow;
  }
  function merge(kept, other) {
    const row = blank(),
      extras = [];
    for (const k of keys) {
      const a = clean(kept[k]),
        b = clean(other[k]);
      if (multi.includes(k)) row[k] = lines(a + "\n" + b).join("\n");
      else if (k === "notes") row[k] = [...new Set([a, b].filter(Boolean))].join("\n\n");
      else {
        row[k] = a || b;
        if (a && b && a !== b) extras.push(fields[k] + ": " + b);
      }
    }
    row.notes = [row.notes, extras.join("\n")].filter(Boolean).join("\n\n");
    return normalized(row);
  }
  function splitStructured(s) {
    const out = [""];
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "\\" && i + 1 < s.length) out[out.length - 1] += s[i] + s[++i];
      else if (s[i] === ";") out.push("");
      else out[out.length - 1] += s[i];
    }
    return out;
  }
  const unescapeText = (s) =>
    clean(s).replace(/\\([nN,;\\])/g, (_, letter) => (/[nN]/.test(letter) ? "\n" : letter));
  function quoted(value, head) {
    const charset = /;CHARSET="?([^";:]+)/i.exec(head)?.[1] || "utf-8";
    const bytes = [];
    for (let i = 0; i < value.length; i++) {
      if (value[i] === "=" && /^[a-f0-9]{2}$/i.test(value.slice(i + 1, i + 3))) {
        bytes.push(parseInt(value.slice(i + 1, i + 3), 16));
        i += 2;
      } else if (value.charCodeAt(i) > 127) {
        const ch = String.fromCodePoint(value.codePointAt(i));
        bytes.push(...new TextEncoder().encode(ch));
        i += ch.length - 1;
      } else bytes.push(value.charCodeAt(i));
    }
    try {
      return new TextDecoder(charset, { fatal: true }).decode(new Uint8Array(bytes));
    } catch {
      fail("Could not decode a quoted-printable field. Try exporting UTF-8 vCards.");
    }
  }
  function readVcf(text) {
    const physical = text.replace(/^\ufeff/, "").split(/\r\n|\n|\r/);
    if (physical.length > 250000) fail("Too many lines in the vCard file.");
    const logical = [];
    let qp = false;
    for (const line of physical) {
      const i = logical.length - 1;
      if (i >= 0 && qp && logical[i].endsWith("="))
        logical[i] = logical[i].slice(0, -1) + line.replace(/^[ \t]/, "");
      else if (i >= 0 && /^[ \t]/.test(line)) logical[i] += line.slice(1);
      else {
        logical.push(line);
        qp = /;ENCODING=QUOTED-PRINTABLE/i.test(line.split(":", 1)[0]);
      }
    }
    const rows = [],
      ignored = new Set();
    let row = null;
    for (const line of logical) {
      if (!line.trim()) continue;
      if (/^BEGIN:VCARD\s*$/i.test(line)) {
        if (row) fail("Nested or incomplete vCard.");
        row = blank();
        continue;
      }
      if (/^END:VCARD\s*$/i.test(line)) {
        if (!row) fail("Unexpected end of vCard.");
        row = normalized(row);
        if (!label(row)) fail("Contact " + (rows.length + 1) + " needs a name, company, email or phone.");
        rows.push(row);
        row = null;
        if (rows.length > max) fail("Limit the list to 5,000 contacts.");
        continue;
      }
      if (!row) fail("Unexpected content outside a vCard.");
      let pos = -1,
        inside = false;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '"') inside = !inside;
        if (!inside && line[i] === ":") {
          pos = i;
          break;
        }
      }
      if (pos < 1) {
        ignored.add("unrecognized lines");
        continue;
      }
      const head = line.slice(0, pos),
        key = head.split(";")[0].split(".").pop().toUpperCase();
      if (["VERSION", "PRODID", "REV"].includes(key)) continue;
      if (
        !["N", "FN", "ORG", "TITLE", "NOTE", "URL", "TEL", "EMAIL", "ADR"].includes(key) ||
        /;ENCODING=(?:BASE64|B)(;|$)/i.test(head)
      ) {
        ignored.add(key.slice(0, 35));
        continue;
      }
      const raw = line.slice(pos + 1);
      if (raw.length > 50000) fail("A contact field exceeds the supported length.");
      const decode = (s) => unescapeText(/;ENCODING=QUOTED-PRINTABLE/i.test(head) ? quoted(s, head) : s);
      const put = (k, v) => {
        if (!v) return;
        if (!row[k]) row[k] = v;
        else if (multi.includes(k) || k === "notes") row[k] += "\n" + v;
        else if (row[k] !== v) ignored.add("additional " + fields[k]);
      };
      if (key === "N" || key === "ADR") {
        const props =
          key === "N"
            ? ["last", "first", "middle", "prefix", "suffix"]
            : [null, null, "street", "city", "region", "postal", "country"];
        const parts = splitStructured(raw).map(decode);
        if (key === "ADR" && parts.slice(0, 2).some(Boolean)) ignored.add("PO box or extended address");
        if (key === "ADR" && props.some((k) => k && row[k])) {
          ignored.add("additional addresses");
          continue;
        }
        props.forEach((k, j) => {
          if (k) put(k, parts[j]);
        });
      } else if (key === "ORG") {
        const parts = splitStructured(raw);
        put("company", decode(parts[0]));
        if (parts.slice(1).some(Boolean)) ignored.add("departments");
      } else if (key === "TEL") put("phones", decode(raw).replace(/^tel:/i, ""));
      else if (key === "EMAIL") put("emails", decode(raw).replace(/^mailto:/i, ""));
      else put({ FN: "name", TITLE: "job", URL: "web", NOTE: "notes" }[key], decode(raw));
    }
    if (row || !rows.length) fail("No complete vCards found. Check BEGIN:VCARD and END:VCARD.");
    return { rows, ignored: [...ignored] };
  }
  const aliases = {
    name: ["name", "fullname", "formattedname", "displayname", "contact", "contactname"],
    first: ["firstname", "givenname", "first"],
    last: ["lastname", "surname", "familyname", "last"],
    middle: ["middlename", "additionalname"],
    prefix: ["prefix", "nameprefix", "honorificprefix"],
    suffix: ["suffix", "namesuffix"],
    company: ["company", "organization", "organizationname", "organisation", "business", "org"],
    job: ["title", "jobtitle", "organizationtitle", "position"],
    street: ["street", "streetaddress", "address", "homestreet", "businessstreet", "address1street"],
    city: ["city", "town", "homecity", "businesscity", "address1city"],
    region: ["state", "region", "province", "stateorregion", "address1region"],
    postal: ["postcode", "postalcode", "zip", "zipcode", "address1postalcode"],
    country: ["country", "address1country"],
    web: ["web", "url", "website", "website1value", "webpage"],
    notes: ["note", "notes", "comments"],
  };
  function guess(s) {
    const key = clean(s)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    if (
      /^(work|home|personal|primary|secondary|business)?(email|emails|emailaddress|emailaddresses|mail)\d*(value|address)?$/.test(
        key,
      )
    )
      return "emails";
    if (
      /^(work|home|business|primary|secondary|cell|mobile)?(phone|phones|phonenumber|phonenumbers|tel|telephone|mobile|cell|fax)\d*(value|number)?$/.test(
        key,
      )
    )
      return "phones";
    return keys.find((k) => aliases[k]?.includes(key)) || "";
  }
  function table(text, papa) {
    const result = papa.parse(text, {
      skipEmptyLines: "greedy",
      delimitersToGuess: [",", ";", "\t"],
      preview: max + 2,
    });
    if (result.errors.some((e) => e.code !== "UndetectableDelimiter"))
      fail("Invalid CSV. Check the quotes and delimiters.");
    const [headers, ...data] = result.data;
    if (!data.length || data.length > max || headers.length > 100)
      fail("Use a header and 1–5,000 rows with up to 100 columns.");
    const bad = data.findIndex((row) => row.length !== headers.length);
    if (bad >= 0) fail("Column count mismatch in record " + (bad + 1) + ".");
    return { headers, data, map: headers.map(guess) };
  }
  function convert(table, map) {
    const used = new Set();
    for (const k of map.filter(Boolean)) {
      if (!keys.includes(k)) fail("Unknown mapping.");
      if (used.has(k) && !multi.includes(k)) fail("Map " + fields[k] + " only once.");
      used.add(k);
    }
    return table.data.map((cells, i) => {
      const r = blank();
      map.forEach((k, j) => {
        if (k && cells[j]) r[k] += (r[k] ? "\n" : "") + cells[j];
      });
      const row = normalized(r);
      if (!label(row)) fail("Record " + (i + 1) + " needs a name, company, email or phone column.");
      return row;
    });
  }
  function fold(s) {
    let size = 0,
      out = "";
    for (const ch of s) {
      const n = ch.codePointAt(0),
        length = n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
      if (size + length > 75) {
        out += "\r\n ";
        size = 1;
      }
      size += length;
      out += ch;
    }
    return out;
  }
  const esc = (s) =>
    clean(s)
      .replace(/[\\;,]/g, (c) => "\\" + c)
      .replace(/\n/g, "\\n");
  function card(input, { notes = true, address = true } = {}) {
    const r = normalized(input);
    if (!label(r)) fail("Enter a name, company, email or phone for each contact.");
    const out = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      "FN:" + esc(label(r)),
      "N:" +
        [r.last, r.first || (!r.last && !person(r) ? r.name : ""), r.middle, r.prefix, r.suffix]
          .map(esc)
          .join(";"),
    ];
    if (r.company) out.push("ORG:" + esc(r.company));
    if (r.job) out.push("TITLE:" + esc(r.job));
    for (const v of lines(r.emails)) out.push("EMAIL;TYPE=INTERNET:" + esc(v));
    for (const v of lines(r.phones)) out.push("TEL:" + esc(v));
    if (r.web) {
      if (!/^https?:\/\/[^\s]+$/i.test(r.web)) fail("Use a full http or https website address.");
      let url;
      try {
        url = new URL(r.web);
      } catch {
        fail("Check the website address.");
      }
      if (url.username || url.password) fail("Remove credentials from the website address.");
      out.push("URL:" + url.href);
    }
    const adr = ["", "", r.street, r.city, r.region, r.postal, r.country];
    if (address && adr.some(Boolean)) out.push("ADR:" + adr.map(esc).join(";"));
    if (notes && r.notes) out.push("NOTE:" + esc(r.notes));
    return [...out, "END:VCARD", ""].map(fold).join("\r\n");
  }
  function exportCsv(rows, papa, { notes = true, address = true } = {}) {
    const cols = keys.filter(
      (k) =>
        (notes || k !== "notes") && (address || !["street", "city", "region", "postal", "country"].includes(k)),
    );
    const records = rows.map(normalized);
    const columns = cols.flatMap((key) => {
      if (!multi.includes(key)) return [{ key, label: fields[key] }];
      const count = Math.max(1, ...records.map((r) => lines(r[key]).length));
      if (count > 40)
        fail("CSV supports up to 40 numbers and 40 addresses per contact. Save VCF to preserve more.");
      return Array.from({ length: count }, (_, i) => ({
        key,
        i,
        label: (key === "phones" ? "Phone " : "Email ") + (i + 1),
      }));
    });
    const table = [
      columns.map((c) => c.label),
      ...records.map((r) => {
        const list = { phones: lines(r.phones), emails: lines(r.emails) };
        return columns.map(({ key, i }) => {
          const v = i === undefined ? r[key] : list[key][i] || "";
          if (key === "phones" && /^\+[\d ()-]+$/.test(v)) return v;
          return /^[=+\-@＝＋－＠]/.test(v) ? "'" + v : v;
        });
      }),
    ];
    return "\ufeff" + papa.unparse(table, { quotes: true, newline: "\r\n" });
  }
  const api = {
    person,
    blank,
    normalized,
    fields,
    keys,
    label,
    lines,
    max,
    readVcf,
    guess,
    table,
    convert,
    card,
    exportCsv,
    merge,
    matches,
    phone,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PZContacts = api;
})(globalThis);
