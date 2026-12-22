"use strict";
const Signature = (() => {
  const fields = {
    name: "Full name",
    role: "Job title",
    company: "Company",
    email: "Email",
    phone: "Phone",
    website: "Website",
    location: "Location",
    linkedin: "LinkedIn",
    instagram: "Instagram",
    portfolio: "Portfolio",
    cta: "Button label",
    link: "Button URL",
    note: "Footer note",
  };
  const sample = {
    name: "Maya Ellis",
    role: "Creative Director",
    company: "Northline Studio",
    email: "maya@example.com",
    phone: "+1 212 555 0148",
    website: "https://example.com",
    location: "Brooklyn, NY",
    linkedin: "",
    instagram: "",
    portfolio: "https://example.com/work",
    cta: "Book a call",
    link: "https://example.com/meet",
    note: "",
  };
  const layouts = {
    classic: "Classic",
    stack: "Stacked",
    editorial: "Editorial",
    column: "Right mark",
    stripe: "Side stripe",
    compact: "Compact",
  };
  const fonts = {
    Arial: "Arial, Helvetica, sans-serif",
    Georgia: "Georgia, serif",
    Verdana: "Verdana, sans-serif",
    Tahoma: "Tahoma, sans-serif",
    Times: "'Times New Roman', serif",
    Trebuchet: "'Trebuchet MS', Arial, sans-serif",
    Courier: "'Courier New', monospace",
  };
  const defaults = {
    layout: "classic",
    font: "Arial",
    accent: "#166456",
    ink: "#192f40",
    paper: "#ffffff",
    size: 14,
    logoSize: 76,
    mark: "initials",
    under: false,
    rule: true,
    bold: true,
    fill: false,
  };
  const teamFields = [
    "name",
    "email",
    "role",
    "company",
    "phone",
    "website",
    "location",
    "linkedin",
    "instagram",
    "portfolio",
    "cta",
    "link",
    "note",
  ];
  const template =
    teamFields.join(",") +
    "\r\n" +
    'Maya Ellis,maya@example.com,Creative Director,Northline Studio,+1 212 555 0148,https://example.com,"Brooklyn, NY",,,https://example.com/work,Book a call,https://example.com/meet,\r\nLeo Reed,leo@example.com,Designer,Northline Studio,,https://example.com,"Brooklyn, NY",,,https://example.com/work,,,\r\n';
  const esc = (v) =>
    String(v)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  const fail = (m) => {
    throw Error(m);
  };
  function https(value) {
    if (!value) return "";
    if (/[\x00-\x20\\\x7f]/.test(value) || /%(?:0a|0d)/i.test(value) || value.startsWith("//"))
      fail("Use a valid HTTPS URL.");
    const raw = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : "https://" + value;
    if (!/^https:\/\/[^/]/i.test(raw)) fail("Use an HTTPS address.");
    let url;
    try {
      url = new URL(raw);
    } catch {
      fail("Check the URL.");
    }
    if (
      url.username ||
      url.password ||
      !url.hostname.includes(".") ||
      url.hostname.startsWith(".") ||
      url.hostname.includes("..")
    )
      fail("Use a complete HTTPS address without a login.");
    return url.href;
  }
  function details(input) {
    const clean = {};
    for (const [k, label] of Object.entries(fields)) {
      const v = (input[k] ?? "").trim();
      if (
        v.length > (k === "note" ? 500 : 300) ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(v) ||
        (k !== "note" && /[\r\n]/.test(v))
      )
        fail("Check " + label + " for line breaks or excessive length.");
      if (["website", "linkedin", "instagram", "portfolio", "link"].includes(k)) {
        try {
          clean[k] = https(v);
        } catch (e) {
          fail(label + " · " + e.message);
        }
      } else clean[k] = v;
    }
    if (!clean.name) fail("Enter a full name.");
    if (clean.email && !/^[a-z0-9_+.'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(clean.email))
      fail("Check the email address.");
    if (clean.phone && (!/^\+?[\d\s().-]+$/.test(clean.phone) || clean.phone.replace(/\D/g, "").length < 3))
      fail("Use a phone number with digits and an optional country code.");
    if (!!clean.cta !== !!clean.link) fail("Fill in both button fields or leave both blank.");
    return clean;
  }
  function style(o) {
    if (
      !Object.hasOwn(layouts, o.layout) ||
      !Object.hasOwn(fonts, o.font) ||
      !["initials", "none", "image", "url"].includes(o.mark)
    )
      fail("Invalid layout, font or mark.");
    for (const k of ["accent", "ink", "paper"]) if (!/^#[0-9a-f]{6}$/i.test(o[k])) fail("Invalid color.");
    for (const k of ["bold", "fill", "under", "rule"]) if (typeof o[k] !== "boolean") fail("Invalid style.");
    for (const [k, l, h] of [
      ["size", 11, 19],
      ["logoSize", 40, 120],
    ])
      if (!Number.isInteger(o[k]) || o[k] < l || o[k] > h) fail("Invalid size.");
    return Object.fromEntries(Object.keys(defaults).map((k) => [k, o[k]]));
  }
  function lum(hex) {
    const [r, g, b] = hex
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16) / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a, b) {
    const x = lum(a),
      y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function build(input, options, asset = "", placeholder = false) {
    const d = details(input),
      o = style(options);
    const { layout, ink, accent, size, logoSize: s } = o;
    const font = fonts[o.font],
      paper = o.fill ? o.paper : "#ffffff",
      on = contrast(accent, "#ffffff") > contrast(accent, "#000000") ? "#ffffff" : "#000000";
    const basic =
      "font-family:" +
      font +
      ";font-size:" +
      size +
      "px;line-height:1.45;color:" +
      ink +
      ";overflow-wrap:anywhere;word-break:break-word;";
    const anchor = (url, name) =>
      '<a style="color:' +
      accent +
      ";text-decoration:" +
      (o.under ? "underline" : "none") +
      ';" href="' +
      esc(url) +
      '">' +
      esc(name) +
      "</a>";
    const socials = ["linkedin", "instagram", "portfolio"].filter((k) => d[k]);
    const phone = d.phone.replace(/[^\d+]/g, "");
    const contacts = [
      d.email && anchor("mailto:" + d.email, d.email),
      d.phone && anchor("tel:" + phone, d.phone),
      d.website && anchor(d.website, d.website.replace(/^https:\/\//, "").replace(/\/$/, "")),
      esc(d.location),
    ].filter(Boolean);
    const initials = d.name
      .split(/\s+/)
      .filter((_, i, a) => i === 0 || i === a.length - 1)
      .map((w) => [...w][0])
      .join("")
      .toUpperCase();
    const name =
      '<span style="font-size:' +
      (size + 7) +
      "px;font-weight:" +
      (o.bold ? 700 : 400) +
      ";color:" +
      ink +
      ';">' +
      esc(d.name) +
      "</span>";
    const role = [d.role, d.company].filter(Boolean).map(esc).join(" · ");
    const title = name + (role ? '<br><span style="color:' + accent + ';">' + role + "</span>" : "");
    const table =
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;' +
      basic +
      '">';
    let logo = "";
    if (o.mark === "initials" || (o.mark === "url" && placeholder)) {
      logo =
        table +
        '<tr><td align="center" valign="middle" width="' +
        s +
        '" height="' +
        s +
        '" bgcolor="' +
        accent +
        '" style="font-family:' +
        font +
        ";color:" +
        on +
        ";font-size:" +
        Math.round(s * 0.38) +
        'px;font-weight:bold;">' +
        esc(initials) +
        "</td></tr></table>";
    } else if (o.mark !== "none") {
      if (o.mark === "url") asset = https(asset);
      if (!asset || (o.mark === "image" && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(asset)))
        fail("Choose an image or switch to initials.");
      logo =
        '<img width="' +
        s +
        '" height="' +
        s +
        '" alt="' +
        esc(d.company || d.name) +
        '" style="display:block;border:0;" src="' +
        esc(asset) +
        '">';
    }
    const edge = "2px solid " + accent;
    const cell = (body, css = "") => '<td valign="middle" style="' + basic + css + '">' + body + "</td>";
    const line = (body, css) => (body ? "<tr>" + cell(body, css) + "</tr>" : "");
    const compact = layout === "compact";
    const contact = contacts.join(compact ? " &nbsp;·&nbsp; " : "<br>");
    const info = table + line(title) + line(contact, "padding-top:8px;") + "</table>";
    const sep = o.rule ? "border-left:" + edge + ";" : "";
    let top;
    if (layout === "stack") top = table + line(logo, "padding-bottom:10px;") + line(info) + "</table>";
    else if (layout === "editorial")
      top =
        table +
        "<tr>" +
        (logo ? cell(logo, "padding-right:14px;") : "") +
        cell(title) +
        '</tr><tr><td colspan="2" style="' +
        basic +
        'padding-top:10px;">' +
        contact +
        "</td></tr></table>";
    else if (layout === "column")
      top = table + "<tr>" + cell(info) + (logo ? cell(logo, sep + "padding-left:16px;") : "") + "</tr></table>";
    else
      top =
        table +
        "<tr>" +
        (logo ? cell(logo, "padding-right:16px;") : "") +
        cell(info, logo && layout === "classic" && o.rule ? sep + "padding-left:16px;" : "") +
        "</tr></table>";
    const social = socials.map((k) => anchor(d[k], fields[k])).join(" &nbsp;·&nbsp; ");
    const cta = d.cta
      ? table +
        '<tr><td bgcolor="' +
        accent +
        '" style="padding:7px 13px;"><a href="' +
        esc(d.link) +
        '" style="font-family:' +
        font +
        ";font-weight:bold;text-decoration:none;color:" +
        on +
        ';">' +
        esc(d.cta) +
        "</a></td></tr></table>"
      : "";
    const body =
      table +
      line(top) +
      line(social, "padding-top:10px;") +
      line(cta, "padding-top:12px;") +
      line(esc(d.note).replace(/\r?\n/g, "<br>"), "padding-top:12px;font-size:12px;max-width:440px;") +
      "</table>";
    const css =
      (layout === "stripe" ? "border-left:5px solid " + accent + ";padding-left:15px;" : "") +
      (o.fill ? "background-color:" + paper + ";padding:16px;" : "") +
      (o.rule && !["stripe", "classic", "column"].includes(layout)
        ? "border-top:" + edge + ";padding-top:12px;"
        : "");
    const html = table + line(body, css) + "</table>";
    const text = [
      d.name,
      [d.role, d.company].filter(Boolean).join(" · "),
      d.email,
      d.phone,
      d.website,
      d.location,
      ...socials.map((k) => fields[k] + " — " + d[k]),
      d.cta && d.cta + " — " + d.link,
      d.note,
    ]
      .filter(Boolean)
      .join("\r\n");
    return { html, text, data: d, ratio: Math.min(contrast(accent, paper), contrast(ink, paper)) };
  }
  function vcard(d) {
    const escV = (v) =>
      v.replaceAll("\\", "\\\\").replaceAll(";", "\\;").replaceAll(",", "\\,").replace(/\r?\n/g, "\\n");
    const lines = ["BEGIN:VCARD", "VERSION:4.0", "FN:" + escV(d.name)];
    for (const [k, v] of Object.entries({
      ORG: d.company,
      TITLE: d.role,
      EMAIL: d.email,
      TEL: d.phone && "tel:" + d.phone.replace(/[^\d+]/g, ""),
      URL: d.website,
      NOTE: d.location,
    }))
      if (v) lines.push(k + ":" + (k === "URL" || k === "TEL" ? v : escV(v)));
    lines.push("END:VCARD");
    const encoder = new TextEncoder();
    return (
      lines
        .map((line) => {
          let len = 0,
            s = "";
          for (const c of line) {
            const n = encoder.encode(c).length;
            if (len + n > 75) {
              s += "\r\n ";
              len = 1;
            }
            len += n;
            s += c;
          }
          return s;
        })
        .join("\r\n") + "\r\n"
    );
  }
  function documentHTML(html) {
    return (
      '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Email signature</title></head><body>' +
      html +
      "</body></html>"
    );
  }
  function team(csv) {
    const rows = [];
    let value = "",
      row = [],
      quoted = false,
      closed = false;
    const next = () => {
      row.push(value);
      value = "";
      closed = false;
      if (row.length > teamFields.length) fail("Too many CSV columns.");
    };
    function push() {
      next();
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      if (rows.length > 101) fail("Use up to 100 contacts at a time.");
    }
    const content = csv.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    for (let i = 0; i < content.length; i++) {
      const c = content[i];
      if (quoted) {
        if (c !== '"') value += c;
        else if (content[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else if (c === ",") next();
      else if (c === "\n") push();
      else if (closed) fail("Unexpected text after a quoted field.");
      else if (c === '"') {
        if (value) fail("Unexpected quote in CSV.");
        quoted = true;
      } else value += c;
    }
    if (quoted) fail("Unclosed CSV quote.");
    push();
    const header = rows.shift()?.map((k) => k.trim().toLowerCase()) || [];
    if (
      !rows.length ||
      !header.includes("name") ||
      !header.includes("email") ||
      header.some((k) => !teamFields.includes(k)) ||
      new Set(header).size !== header.length
    )
      fail("Use the sample CSV headings. Name and email are required.");
    return rows.map((r, i) => {
      try {
        if (r.length !== header.length) fail("Wrong column count.");
        const contact = details(Object.fromEntries(header.map((k, j) => [k, r[j]])));
        if (!contact.email) fail("Missing email.");
        return contact;
      } catch (e) {
        fail("Contact " + (i + 1) + " · " + e.message);
      }
    });
  }
  return {
    fields,
    layouts,
    fonts,
    sample,
    defaults,
    template,
    team,
    details,
    style,
    build,
    documentHTML,
    vcard,
    https,
  };
})();
if (typeof module !== "undefined") module.exports = Signature;
