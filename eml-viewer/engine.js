/* PhotoZone EML Viewer – portable MIME decoding and export helpers. */
(function (root) {
  "use strict";
  const lib =
    typeof module !== "undefined" && module.exports ? require("./vendor/postal-mime.min.js") : root.PostalLibrary;
  const MiB = 1024 * 1024,
    limits = { file: 25 * MiB, total: 60 * MiB, count: 50, body: 1000000, source: 256 * 1024 };
  const clean = (value) =>
    String(value ?? "")
      .replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, " ")
      .trim();
  function filenames(parts) {
    const used = new Set();
    return parts.map((a, i) => {
      let file =
        clean(a.filename)
          .normalize("NFKC")
          .split(/[\\/]/)
          .pop()
          .replace(/[<>:"|?*]/g, "_")
          .replace(/^[.\s]+|[.\s]+$/g, "")
          .replace(/\s+/g, " ") || "part-" + (i + 1);
      if (/^(con|prn|aux|nul|com\d|lpt\d)(?:\s*\.|$)/i.test(file)) file = "_" + file;
      const safe = /\.(?:png|jpe?g|gif|webp|pdf|txt|mp3|mp4|wav|eml)$/i.test(file);
      const ext = safe ? file.slice(file.lastIndexOf(".")) : ".bin";
      const stem = Array.from(safe ? file.slice(0, -ext.length) : file)
        .slice(0, 100)
        .join("");
      let name = stem + ext,
        n = 1;
      while (used.has(name.toLowerCase())) name = stem + " (" + ++n + ")" + ext;
      used.add(name.toLowerCase());
      return name;
    });
  }
  function addresses(x) {
    if (!x) return "";
    if (Array.isArray(x)) return x.map(addresses).join(", ");
    if (x.group) return clean(x.name) + " (" + addresses(x.group) + ")";
    const name = clean(x.name),
      address = clean(x.address);
    return name && address ? name + " <" + address + ">" : address || name;
  }
  async function parse(input) {
    if (!lib) throw Error("Email decoder unavailable. Reload the page.");
    if (typeof input === "string") input = new TextEncoder().encode(input);
    if (!input.byteLength || input.byteLength > limits.file) throw Error("Choose a non-empty EML up to 25 MiB.");
    const mail = await lib.default.parse(input, {
      forceRfc822Attachments: true,
      maxNestingDepth: 35,
      maxHeadersSize: 512 * 1024,
      maxPartCount: 350,
      maxForwardedAddresses: 2000,
    });
    if (
      !mail.headers.some((h) =>
        /^(from|to|date|message-id|subject|sender|reply-to|received|mime-version)$/i.test(h.key),
      )
    )
      throw Error("No recognizable email headers. Choose an EML message.");
    const names = filenames(mail.attachments);
    const parts = mail.attachments.map((a, i) => ({
      name: names[i],
      type: clean(a.mimeType),
      size: a.content.byteLength,
      inline: !!(a.related || a.contentId || a.disposition === "inline"),
      content: a.content,
    }));
    const headers = mail.headers.map((h) => ({ key: clean(h.originalKey || h.key), value: clean(h.value) }));
    return {
      subject: clean(mail.subject) || "(No subject)",
      sender: clean(mail.from?.name || mail.from?.address) || "Unknown sender",
      from: addresses(mail.from),
      to: addresses(mail.to),
      cc: addresses(mail.cc),
      bcc: addresses(mail.bcc),
      replyTo: addresses(mail.replyTo),
      date: clean(mail.date),
      id: clean(mail.messageId),
      headers,
      parts,
      text: mail.text || "",
      html: mail.html || "",
    };
  }
  function fields(m) {
    return [
      ["From", m.from],
      ["To", m.to],
      ["Cc", m.cc],
      ["Bcc", m.bcc],
      ["Reply-To", m.replyTo],
      ["Date", m.date],
      ["Message-ID", m.id],
    ].filter(([, v]) => v);
  }
  function report(m) {
    return {
      file: m.file.name,
      subject: m.subject,
      ...Object.fromEntries(fields(m)),
      headers: m.headers,
      body: m.body,
      attachments: m.parts.map(({ content, ...info }) => info),
    };
  }
  function transcript(m) {
    return [
      "Subject: " + m.subject,
      ...fields(m).map((pair) => pair.join(": ")),
      "",
      m.body,
      ...(m.parts.length ? ["", "Attachments", ...m.parts.map((p) => p.name + " (" + p.size + " bytes)")] : []),
    ].join("\n");
  }
  function filter(messages, query, only, sort) {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 24);
    const list = messages.filter(
      (m) => (!only || m.parts.length) && terms.every((term) => m.index.includes(term)),
    );
    if (sort === "sender") list.sort((a, b) => a.sender.localeCompare(b.sender));
    if (sort === "date") list.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
    return list;
  }
  function index(m) {
    return [m.file.name, m.subject, ...fields(m).flat(), m.body, ...m.parts.map((p) => p.name)]
      .join("\n")
      .toLowerCase();
  }
  const api = { limits, clean, filenames, parse, fields, report, transcript, filter, index };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.EML = api;
})(globalThis);
