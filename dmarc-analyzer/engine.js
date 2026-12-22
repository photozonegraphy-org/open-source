"use strict";
const Dmarc = (() => {
  const MiB = 1024 * 1024;
  function check(ok, message) {
    if (!ok) throw Error(message);
  }
  function ip(s) {
    if (s.includes(":")) {
      check(/^[\da-f:.]+$/i.test(s), "Invalid IPv6 address.");
      try {
        return new URL("https://[" + s + "]/").hostname.slice(1, -1);
      } catch {
        throw Error("Invalid IPv6 address.");
      }
    }
    check(
      s.split(".").length === 4 && s.split(".").every((x) => /^(0|[1-9]\d{0,2})$/.test(x) && Number(x) <= 255),
      "Invalid IPv4 address.",
    );
    return s;
  }
  function result(dkim, spf) {
    if ([dkim, spf].includes("pass")) return "pass";
    return dkim === "fail" && spf === "fail" ? "fail" : "unknown";
  }
  function parse(xml) {
    check(
      xml.length <= 4 * MiB && !/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml),
      "Oversized XML or forbidden DTD/entity declaration.",
    );
    check(
      !xml.includes("\0") && (xml.match(/</g) || []).length <= 160000,
      "Unsupported encoding or too many XML nodes.",
    );
    const root = new DOMParser().parseFromString(xml, "application/xml").documentElement;
    check(
      root?.localName === "feedback" && !root.getElementsByTagName("parsererror").length,
      "Expected a DMARC aggregate XML report with a feedback root.",
    );
    const children = (n, k) =>
      Array.from(n?.children || []).filter((x) => x.localName === k && x.namespaceURI === root.namespaceURI);
    function one(n, k) {
      const nodes = children(n, k);
      check(nodes.length <= 1, "Repeated " + k + " field.");
      return nodes[0];
    }
    function field(n, k, mandatory = false) {
      const x = one(n, k);
      const value = x?.textContent.trim() || "";
      check(
        !x?.childElementCount && value.length <= 512 && !/[\u202a-\u202e\u2066-\u2069]/.test(value),
        "Invalid " + k + " field.",
      );
      if (mandatory) check(value, "Missing " + k + ".");
      return value;
    }
    function number(n, k, max) {
      const s = field(n, k, true);
      check(/^\d+$/.test(s) && Number(s) <= max, "Invalid " + k + ".");
      return Number(s);
    }
    const meta = one(root, "report_metadata"),
      policy = one(root, "policy_published"),
      dates = one(meta, "date_range");
    const domain = field(policy, "domain", true).toLowerCase().replace(/\.$/, ""),
      org = field(meta, "org_name", true),
      id = field(meta, "report_id", true);
    check(domain && !/\s/.test(domain), "Invalid policy domain.");
    const begin = number(dates, "begin", 253402300799),
      end = number(dates, "end", 253402300799);
    check(begin <= end, "Invalid reporting period.");
    const policyValue = field(policy, "p") || "unknown";
    const info = {
      domain,
      org,
      id,
      begin,
      end,
      policy: policyValue,
      subdomain: field(policy, "sp"),
      dkimMode: field(policy, "adkim"),
      spfMode: field(policy, "aspf"),
      testing: field(policy, "testing"),
      percent: field(policy, "pct"),
      errors: children(meta, "error")
        .map((x) => x.textContent.trim().slice(0, 300))
        .slice(0, 20),
    };
    const key = JSON.stringify([org.toLowerCase(), domain, id]);
    const records = children(root, "record");
    check(records.length && records.length <= 10000, "Each XML needs 1 to 10,000 records.");
    const rows = records.map((record, i) => {
      const row = one(record, "row"),
        auth = one(record, "auth_results"),
        evaluation = one(row, "policy_evaluated"),
        identifiers = one(record, "identifiers");
      const dkim = field(evaluation, "dkim").toLowerCase() || "unknown",
        spf = field(evaluation, "spf").toLowerCase() || "unknown";
      const disposition = field(evaluation, "disposition").toLowerCase() || "unknown";
      const count = number(row, "count", 10000000000);
      check(count > 0, "Message count must be positive.");
      const details = (k) =>
        children(auth, k).map((v) => ({
          domain: field(v, "domain"),
          result: field(v, "result"),
          selector: field(v, "selector"),
          scope: field(v, "scope"),
        }));
      const reasons = children(evaluation, "reason").map((v) =>
        [field(v, "type"), field(v, "comment")].filter(Boolean).join(" · "),
      );
      const item = {
        ip: ip(field(row, "source_ip", true)),
        count,
        dkim,
        spf,
        disposition,
        result: result(dkim, spf),
        from: field(identifiers, "header_from"),
        envelope: field(identifiers, "envelope_from"),
        reasons,
        signatures: details("dkim"),
        senders: details("spf"),
      };
      Object.defineProperty(item, "report", { value: info });
      return item;
    });
    return { key, info, rows };
  }
  function summarize(rows) {
    const total = { count: 0, pass: 0, fail: 0, unknown: 0, dkim: 0, spf: 0, reject: 0, quarantine: 0, raw: 0 };
    for (const row of rows) {
      total.count += row.count;
      total[row.result] += row.count;
      if (row.dkim === "pass") total.dkim += row.count;
      if (row.spf === "pass") total.spf += row.count;
      if (["reject", "quarantine"].includes(row.disposition)) total[row.disposition] += row.count;
      if (
        row.result === "fail" &&
        [...row.signatures, ...row.senders].some((v) => v.result.toLowerCase() === "pass")
      )
        total.raw += row.count;
    }
    return total;
  }
  function group(rows, by) {
    const m = new Map();
    for (const row of rows) {
      const key = by(row) || "Unknown";
      if (!m.has(key)) m.set(key, []);
      m.get(key).push(row);
    }
    return Array.from(m, ([key, items]) => ({ key, items, ...summarize(items) }));
  }
  function csv(rows) {
    const fields = [
      "ip",
      "count",
      "from",
      "envelope",
      "result",
      "dkim",
      "spf",
      "disposition",
      "signatures",
      "senders",
      "reasons",
      "domain",
      "org",
      "id",
      "begin",
      "end",
      "policy",
    ];
    function quote(value) {
      const s = typeof value === "object" ? JSON.stringify(value) : String(value);
      return '"' + (/^\s*[=+\-@\t\r\n]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
    }
    return [
      fields.join(","),
      ...rows.map((row) => fields.map((k) => quote(row[k] ?? row.report[k])).join(",")),
    ].join("\r\n");
  }
  const crcTable = Array.from({ length: 256 }, (_, v) => {
    for (let j = 0; j < 8; j++) v = v & 1 ? (v >>> 1) ^ 0xedb88320 : v >>> 1;
    return v;
  });
  function crc(data) {
    let v = 0xffffffff;
    for (const byte of data) v = crcTable[(v ^ byte) & 255] ^ (v >>> 8);
    return (v ^ 0xffffffff) >>> 0;
  }
  // Single-disk ZIP. Never materialize paths on disk. Enforce both declared
  // sizes and streaming byte limits, including for deliberately incorrect sizes.
  function zipIndex(data) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const short = (i) => view.getUint16(i, true),
      long = (i) => view.getUint32(i, true);
    let end = data.length - 22;
    while (
      end >= 0 &&
      end >= data.length - 65557 &&
      (long(end) !== 0x06054b50 || end + 22 + short(end + 20) !== data.length)
    )
      end--;
    check(
      end >= 0 &&
        end >= data.length - 65557 &&
        !short(end + 4) &&
        !short(end + 6) &&
        short(end + 8) === short(end + 10),
      "Invalid or multi-volume ZIP.",
    );
    let offset = long(end + 16);
    check(short(end + 10) <= 100 && offset + long(end + 12) === end, "ZIP too large or unsupported.");
    const members = [];
    for (let i = 0; i < short(end + 10); i++) {
      check(offset + 46 <= end && long(offset) === 0x02014b50, "Damaged ZIP directory.");
      const flags = short(offset + 8),
        method = short(offset + 10),
        sum = long(offset + 16),
        length = long(offset + 20),
        size = long(offset + 24),
        local = long(offset + 42);
      const n = short(offset + 28);
      const name = new TextDecoder().decode(data.subarray(offset + 46, offset + 46 + n));
      offset += 46 + n + short(offset + 30) + short(offset + 32);
      if (name.startsWith("__MACOSX/") || name.endsWith("/") || /\/?\._[^/]+$/.test(name)) continue;
      check(/\.xml$/i.test(name), "ZIP must contain XML files only. Extract mixed archives first.");
      check(
        !(flags & 1) && [0, 8].includes(method) && size <= 4 * MiB,
        "Encrypted, oversized or unsupported ZIP member.",
      );
      check(local + 30 <= end && long(local) === 0x04034b50 && short(local + 8) === method, "Invalid ZIP entry.");
      const start = local + 30 + short(local + 26) + short(local + 28);
      check(start + length <= long(end + 16), "Incomplete ZIP member.");
      members.push({ name, method, sum, size, bytes: data.subarray(start, start + length) });
    }
    check(members.length && offset === end, "No readable XML in ZIP.");
    return members;
  }
  async function inflate(data, format, max) {
    check(
      typeof DecompressionStream === "function",
      "Extract this file locally first. Browser decompression unavailable.",
    );
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream(format)).getReader();
    const chunks = [];
    let length = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        length += value.length;
        check(length <= max, "Expanded data exceeds the import limit.");
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    return new Uint8Array(await new Blob(chunks).arrayBuffer());
  }
  async function unpack(file, budget, accept) {
    check(file.size > 0 && file.size <= 8 * MiB, "Choose a nonempty file up to 8 MiB.");
    const data = new Uint8Array(await file.arrayBuffer());
    const zipped = data[0] === 80 && data[1] === 75,
      gzip = data[0] === 31 && data[1] === 139;
    const entries = zipped ? zipIndex(data) : [{ name: file.name, bytes: data }];
    for (const e of entries) {
      check(++budget.entries <= 100, "Import up to 100 XML files at a time.");
      const max = Math.min(4 * MiB, budget.left);
      check(max > 0 && (e.size ?? 0) <= max, "Expanded data exceeds the import limit.");
      const bytes = gzip || e.method === 8 ? await inflate(e.bytes, gzip ? "gzip" : "deflate-raw", max) : e.bytes;
      check(bytes.length <= max, "Each XML must fit within 4 MiB and the batch limit.");
      budget.left -= bytes.length;
      if (zipped) check(bytes.length === e.size && crc(bytes) === e.sum, "Damaged ZIP member.");
      const xml = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      await accept(xml, e.name);
    }
  }
  return { parse, ip, result, summarize, group, csv, unpack, MiB };
})();
if (typeof module !== "undefined") module.exports = Dmarc;
