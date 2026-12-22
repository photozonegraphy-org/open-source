/* PhotoZone Link & QR Checker | MIT */
(function (root) {
  "use strict";
  const shorteners = new Set(
    "bit.ly t.co tinyurl.com is.gd ow.ly buff.ly rebrand.ly rb.gy cutt.ly shorturl.at lnkd.in goo.gl forms.gle amzn.to youtu.be".split(
      " ",
    ),
  );
  const fail = (m) => {
    throw Error(m);
  };
  const hostOf = (u) => u.hostname.replace(/\.$/, "");
  const isIP = (h) => /^\[.+\]$|^\d+\.\d+\.\d+\.\d+$/.test(h);
  const hidden = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/;
  const hasControl = /[\u0000-\u001f\u007f]/;
  const schemes = /^https?:\/\//i;
  const authority = (s) => s.replace(schemes, "").split(/[/?#\\]/, 1)[0];
  function parse(input) {
    if (typeof input !== "string" || !input.trim()) fail("Enter one web address.");
    if (input.length > 8192) fail("This address exceeds 8,192 characters. No partial check was made.");
    const raw = input.trim();
    if (hasControl.test(raw) || /\s/u.test(raw)) fail("Paste one complete URL without spaces or line breaks.");
    const assumed = !schemes.test(raw);
    let src = raw;
    if (assumed) {
      if (raw.startsWith("//")) src = "https:" + raw;
      else {
        const head = authority(raw);
        if (
          !/^(?:[^:@]+[.。．｡][^:@]*|\[[0-9a-f:.]+\]|localhost)(?::[0-9]+)?$/i.test(head) ||
          (/^[a-z][a-z\d+.-]*:/i.test(raw) &&
            !/^([a-z\d-]+\.)+[a-z\d-]+:\d+(?:[/?#]|$)/i.test(raw) &&
            !/^localhost:\d+/i.test(raw))
        )
          fail(
            "Use a web link beginning with https:// or http://, or a domain name. Other QR content is unsupported.",
          );
        src = "https://" + raw;
      }
    }
    const head = authority(src);
    if (!head) fail("Missing hostname. Check the slashes in this URL.");
    let url;
    try {
      url = new URL(src);
    } catch {
      fail("The browser could not parse this address. Check the hostname and port.");
    }
    const host = hostOf(url);
    if (!host || host.includes("..") || host.startsWith(".") || host.endsWith("."))
      fail("The hostname contains an empty label.");
    return { raw, head, url, host, assumed };
  }
  function expectedHost(value) {
    if (!value.trim()) return "";
    const s = value.trim();
    if (/[\/?#@\\%\s]/.test(s) || hidden.test(s) || (!/^\[[a-f\d:.]+\]$/i.test(s) && s.includes(":")))
      fail("Enter just the expected hostname, without a scheme, port or path.");
    const { host } = parse("https://" + s);
    if (!host.includes(".") && !isIP(host) && host !== "localhost")
      fail("Enter a full expected hostname such as mail.example.");
    return host;
  }
  function matches(host, expected, subdomains) {
    if (!expected) return "unchecked";
    if (host === expected) return "exact";
    if (subdomains && !isIP(expected) && host.endsWith("." + expected)) return "subdomain";
    return "mismatch";
  }
  function inspect(input, expected = "", subdomains = false) {
    const target = expectedHost(expected);
    const issues = [],
      embedded = [];
    let truncated = false,
      scanned = 0,
      tracking = 0,
      sensitive = false;
    function flag(level, title, detail) {
      issues.push({ level, title, detail });
    }
    function extract(value, depth) {
      let s = value.trim();
      for (let i = 0; i < 3; i++) {
        if (schemes.test(s) || s.startsWith("//")) break;
        if (!s.includes("%")) return;
        try {
          s = decodeURIComponent(s);
        } catch {
          return;
        }
      }
      if (!(schemes.test(s) || s.startsWith("//"))) return;
      if (depth > 3 || embedded.length >= 8) {
        truncated = true;
        return;
      }
      let parsed;
      try {
        parsed = parse(s);
      } catch {
        flag("review", "Unclear embedded URL", "An address in a parameter could not be parsed.");
        return;
      }
      const { host, url, head, assumed } = parsed;
      const match = matches(host, target, subdomains);
      const credentials = head.includes("@");
      const http = url.protocol === "http:";
      const foreign = host !== main.host;
      const warnings = [];
      if (credentials) warnings.push("Contains @ in the authority");
      if (http) warnings.push("Plain HTTP");
      if (foreign) warnings.push("Different hostname");
      if (match === "mismatch") warnings.push("Expected hostname differs");
      if (isIP(host)) warnings.push("IP address");
      if (host.split(".").some((v) => v.startsWith("xn--"))) warnings.push("Internationalized name");
      if (shorteners.has(host)) warnings.push("Short link");
      if (url.port) warnings.push("Custom port " + url.port);
      if (assumed) warnings.push("Scheme inferred");
      embedded.push({ depth, host, warnings });
      if (credentials || http || foreign || match === "mismatch")
        flag(
          "review",
          "Check an embedded address",
          "A parameter contains a web address that needs review. See the embedded hosts below.",
        );
      scan(url, depth + 1);
    }
    function scan(url, depth) {
      for (const [key, value] of url.searchParams) {
        if (++scanned > 100) {
          truncated = true;
          return;
        }
        if (/^(?:utm_.+|fbclid|gclid|msclkid|mc_eid|igshid)$/i.test(key) && depth === 1) tracking++;
        if (
          /^(?:auth|access_token|token|code|key|api_key|password|pass|signature|sig|session|otp|ticket|token_id|id_token|reset_token)$/i.test(
            key,
          )
        )
          sensitive = true;
        extract(value, depth);
      }
      if (url.hash) extract(url.hash.slice(1), depth);
    }
    const main = parse(input),
      { url, head, host, raw, assumed } = main;
    const match = matches(host, target, subdomains);
    if (match === "mismatch")
      flag(
        "alert",
        "Hostname mismatch",
        "The browser will use a different hostname from the one you entered. Verify the address independently.",
      );
    if (head.includes("@"))
      flag(
        "alert",
        "Text before @",
        "The part before the final @ is user information. The destination comes after it.",
      );
    if (hidden.test(raw) || raw.includes("\\"))
      flag(
        "alert",
        "Hidden or ambiguous characters",
        "Invisible text or backslashes can make the displayed address misleading.",
      );
    if (head.includes("%"))
      flag(
        "review",
        "Encoded address",
        "The browser decodes escape sequences in the authority. Read the normalized hostname.",
      );
    if (url.protocol === "http:")
      flag("alert", "Unencrypted HTTP", "Do not enter account details on this address.");
    if (assumed)
      flag("review", "Protocol missing", "HTTPS was assumed for parsing. The actual protocol is unknown.");
    if (host.split(".").some((s) => s.startsWith("xn--")) || /[^\x00-\x7f]/.test(head))
      flag(
        "review",
        "Internationalized hostname",
        "Check the ASCII hostname carefully. Similar-looking characters can belong to different domains.",
      );
    if (isIP(host))
      flag(
        "review",
        "IP address",
        "Confirm that you expected a numeric destination. The browser may normalize the original number.",
      );
    else if (!host.includes(".") || host.endsWith(".local"))
      flag("review", "Local-style hostname", "This may point to a device or service on a local network.");
    if (url.port) flag("review", "Custom port", "Confirm this port is expected before proceeding.");
    if (shorteners.has(host.replace(/^www\./, "")))
      flag(
        "review",
        "Short-link service",
        "The final destination cannot be determined here. Ask for the full address.",
      );
    if (!isIP(host) && host.split(".").length >= 5)
      flag(
        "review",
        "Many hostname labels",
        "Read the full name. Familiar words on the left can be unrelated to the site owner.",
      );
    if (/\.(?:exe|scr|msi|apk|dmg|bat|cmd|js|vbs|ps1|iso|lnk|jar)$/i.test(url.pathname))
      flag(
        "review",
        "Possible software download",
        "The path ends in a software or script extension. File content has not been checked.",
      );
    scan(url, 1);
    if (sensitive)
      flag(
        "review",
        "Possible private link",
        "A parameter name suggests a credential or one-time code. Keep the entire link private.",
      );
    if (truncated)
      flag("review", "Partial parameter inspection", "Nested address or parameter limits were reached.");
    const unique = issues.filter((a, i) => issues.findIndex((b) => b.title === a.title) === i);
    return {
      host,
      target,
      match,
      scheme: assumed ? "Unknown" : url.protocol.slice(0, -1).toUpperCase(),
      port: url.port || (assumed ? "Unknown" : url.protocol === "https:" ? "443" : "80"),
      params: Array.from(url.searchParams).length,
      fragment: !!url.hash,
      tracking,
      embedded,
      issues: unique,
      level: unique.some((x) => x.level === "alert") ? "alert" : unique.length ? "review" : "neutral",
    };
  }
  const api = { inspect };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PhotoZoneLinks = api;
})(globalThis);
