/* PhotoZone Email Header Analyzer | MIT */
(function (root) {
  "use strict";
  const postal =
    typeof module !== "undefined" && module.exports
      ? require("../eml-viewer/vendor/postal-mime.min.js")
      : root.PostalLibrary;
  const limit = 262144;
  const fail = (m) => {
    throw Error(m);
  };
  function headers(source) {
    if (typeof source !== "string") fail("Paste email headers or open a message.");
    const head = source.split(/\r\n\r\n|\n\n|\r\r/, 1)[0];
    if (head.length > limit || new TextEncoder().encode(head).length > limit)
      fail("The header block exceeds 256 KiB.");
    return head.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  }
  function fields(raw) {
    const out = [];
    const lines = raw.split("\n");
    if (lines.length > 6000) fail("Too many header lines.");
    for (const line of lines) {
      if (line === "") continue;
      if (/^[\t ]/.test(line) && out.length) {
        out.at(-1).value += " " + line.trim();
        continue;
      }
      const m = /^([!-9;-~]{1,120}):[ \t]*(.*)$/u.exec(line);
      if (!m)
        fail(
          "Expected raw header lines such as From: and Received:. Copy the original headers, starting at the first field.",
        );
      if (out.length >= 1500) fail("More than 1,500 header fields.");
      out.push({ name: m[1], key: m[1].toLowerCase(), value: m[2].trim() });
    }
    if (
      !out.some((x) =>
        [
          "from",
          "sender",
          "received",
          "date",
          "message-id",
          "return-path",
          "authentication-results",
          "reply-to",
          "dkim-signature",
          "to",
          "subject",
        ].includes(x.key),
      )
    )
      fail("No recognized email headers. Paste the original header block.");
    return out;
  }
  function domain(input) {
    const s = input.trim().replace(/\.$/, "");
    if (!s || s.length > 253 || /[\s/:@?#\\%<>[\]\u0000-\u001f\u007f]/.test(s)) return "";
    try {
      const d = new URL("https://" + s).hostname;
      if (d.length > 253 || !d.split(".").every((l) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)))
        return "";
      return d;
    } catch {
      return "";
    }
  }
  function mailboxes(values) {
    const domains = [];
    let unclear = false,
      count = 0;
    for (const v of values) {
      if (v.length > 4096) {
        unclear = true;
        continue;
      }
      try {
        const boxes = postal.addressParser(v, { flatten: true });
        if (!boxes.length) unclear = true;
        for (const box of boxes) {
          count++;
          const address = box.address || "",
            pos = address.lastIndexOf("@");
          const d = pos > 0 ? domain(address.slice(pos + 1)) : "";
          if (d) domains.push(d);
          else unclear = true;
        }
      } catch {
        unclear = true;
      }
    }
    return { domains: [...new Set(domains)], unclear, count };
  }
  // Split at semicolons outside comments and quoted strings. Quoted text is never a method.
  function segments(value) {
    const out = [];
    let comment = 0,
      quoted = false,
      escape = false,
      part = "";
    for (const c of value) {
      if (escape) {
        escape = false;
        continue;
      }
      if ((comment || quoted) && c === "\\") {
        escape = true;
        continue;
      }
      if (!quoted && c === "(") {
        comment++;
        part += " ";
        continue;
      }
      if (comment) {
        if (c === ")") comment--;
        continue;
      }
      if (c === '"') {
        quoted = !quoted;
        part += " ";
        continue;
      }
      if (quoted) continue;
      if (c === ";") {
        out.push(part.trim());
        part = "";
      } else part += c;
    }
    if (!quoted && !comment) out.push(part.trim());
    return out;
  }
  const methods = ["spf", "dkim", "dmarc", "arc"];
  const outcomes = [
    "pass",
    "fail",
    "softfail",
    "neutral",
    "none",
    "temperror",
    "permerror",
    "policy",
    "nxdomain",
  ];
  function auth(value) {
    const [id, ...parts] = segments(value);
    const service = domain((id || "").split(/\s+/)[0]) || "Unrecognized service";
    const tests = [];
    for (const part of parts) {
      const m = /^(spf|dkim|dmarc|arc)(?:\s*\/\s*\d+)?\s*=\s*([a-z0-9_-]+)(?:\s|$)/i.exec(part);
      if (!m) continue;
      const key = m[1].toLowerCase(),
        result = m[2].toLowerCase();
      const pattern = {
        dkim: /(?:^|\s)header\.d\s*=\s*([^\s]+)/i,
        spf: /(?:^|\s)smtp\.(?:mailfrom|helo)\s*=\s*([^\s]+)/i,
        dmarc: /(?:^|\s)header\.from\s*=\s*([^\s]+)/i,
      }[key];
      const claimed = pattern ? part.match(pattern)?.[1] || "" : "";
      tests.push({
        key,
        result: outcomes.includes(result) ? result : "other",
        domain: domain(claimed.split("@").at(-1)),
      });
    }
    return { service, tests };
  }
  function timestamp(raw) {
    if (raw.length > 256) return null;
    const s = raw
      .trim()
      .replace(/\([^()]*\)$/, "")
      .trim();
    if (!/(?:[+-](?:[01]\d|2[0-3])[0-5]\d|GMT|UTC|UT)$/i.test(s)) return null;
    const ms = Date.parse(s);
    return Number.isFinite(ms) ? ms : null;
  }
  function hop(value) {
    const i = value.lastIndexOf(";");
    const data = segments(i < 0 ? value : value.slice(0, i)).join(" ");
    const server = (field) => {
      const host = data.match(field)?.[1] || "";
      return domain(host) || (/^\[[\da-f:.]+\]$/i.test(host) ? host : "Unknown");
    };
    return {
      from: server(/(?:^|\s)from\s+(\S+)/i),
      by: server(/(?:^|\s)by\s+(\S+)/i),
      time: i < 0 ? null : timestamp(value.slice(i + 1)),
    };
  }
  function analyze(source, expected = "") {
    const raw = headers(source),
      list = fields(raw);
    const all = (name) => list.filter((h) => h.key === name).map((h) => h.value);
    const wanted = domain(expected);
    if (expected.trim() && !wanted) fail("Use an expected domain without an email address, URL or path.");
    const from = mailboxes(all("from")),
      reply = mailboxes(all("reply-to"));
    const bounce = mailboxes(all("return-path").filter((v) => v !== "<>"));
    const sender = all("from").length === 1 && from.count === 1 && !from.unclear ? from.domains[0] : "";
    const reports = all("authentication-results").map(auth);
    const signed = [
      ...new Set(
        all("dkim-signature")
          .map((v) => domain(v.match(/(?:^|;)\s*d\s*=\s*([^;\s]+)/i)?.[1] || ""))
          .filter(Boolean),
      ),
    ];
    const route = all("received").reverse().map(hop);
    route.forEach((r, i) => {
      const prev = route[i - 1]?.time;
      r.delta = prev == null || r.time == null ? null : (r.time - prev) / 1000;
    });
    const notes = [];
    function note(title, text) {
      notes.push({ title, text });
    }
    if (!sender)
      note(
        "Sender unclear",
        "A single From mailbox could not be identified. Check missing, repeated or complex From fields.",
      );
    if (sender && wanted && sender !== wanted)
      note(
        "Expected domain differs",
        "Compare the full From domain with the organization’s independently known domain.",
      );
    if (reply.unclear || all("reply-to").length > 1 || reply.count > 1)
      note(
        "Review reply addresses",
        "The reply address is unclear or there is more than one. Review the original fields.",
      );
    if (sender && reply.domains.some((d) => d !== sender))
      note(
        "Replies go to a different domain",
        "This can be normal for help desks and mailing lists. Verify the destination before replying.",
      );
    if (/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(raw))
      note(
        "Invisible characters",
        "Some text includes invisible formatting characters. Review the normalized domains.",
      );
    if (from.domains.concat(reply.domains).some((d) => /(?:^|\.)xn--/.test(d)))
      note("Internationalized domain", "Verify its ASCII spelling with a trusted source.");
    if (!reports.length)
      note(
        "No Authentication-Results field",
        "Missing results do not tell you whether a check passed or failed.",
      );
    else if (!reports.some((r) => r.tests.length))
      note(
        "No recognized results",
        "The supplied fields do not include readable SPF, DKIM, DMARC or ARC results.",
      );
    if (reports.length > 1)
      note(
        "Multiple reports",
        "Compare each reporting service separately. A lower field may have been added outside your provider’s network.",
      );
    if (reports.some((r) => r.tests.some((t) => t.key === "dmarc" && t.result === "fail")))
      note(
        "DMARC failure reported",
        "Check which service reported the failure. Verify unexpected requests through a separate channel.",
      );
    if (route.some((r) => r.delta < 0))
      note(
        "Inconsistent timestamps",
        "A recorded hop runs backwards. Sender-supplied fields or differences between server clocks may explain this.",
      );
    return { list, from, reply, bounce, sender, wanted, reports, signed, route, notes };
  }
  // Only fixed labels, numeric counts and recognized result codes enter a shared report.
  function summary(data) {
    return {
      format: "PhotoZone header summary v1",
      notice: "Unverified reports from supplied headers",
      fields: data.list.length,
      hops: data.route.length,
      findings: data.notes.map((n) => n.title),
      reports: data.reports.map((r) =>
        Object.fromEntries(methods.map((k) => [k, r.tests.filter((t) => t.key === k).map((t) => t.result)])),
      ),
    };
  }
  const api = { headers, limit, analyze, summary, methods };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PZHeaders = api;
})(globalThis);
