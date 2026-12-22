"use strict";
const MailPlan = (() => {
  const validLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  function publicIP(ip) {
    if (!/^(0|[1-9]\d{0,2})(\.(0|[1-9]\d{0,2})){3}$/.test(ip)) return false;
    const parts = ip.split(".").map(Number),
      [a, b, c] = parts;
    return (
      parts.every((n) => n < 256) &&
      a > 0 &&
      a < 224 &&
      a !== 10 &&
      a !== 127 &&
      !(a === 100 && b >= 64 && b <= 127) &&
      !(a === 169 && b === 254) &&
      !(a === 172 && b >= 16 && b <= 31) &&
      !(a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) &&
      !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) &&
      !(a === 203 && b === 0 && c === 113)
    );
  }
  function validate(input) {
    if (input.mode === "lab") return { mode: "lab" };
    if (input.mode !== "public") throw Error("Choose a setup mode.");
    const { domain, label, user, network, ip } = input;
    if (![domain, label, user, network, ip].every((v) => typeof v === "string" && /^[!-~]+$/.test(v)))
      throw Error("Complete all fields. Use a domain without a URL or spaces.");
    const labels = domain.split("."),
      host = label + "." + domain;
    if (
      labels.length < 2 ||
      domain.length > 232 ||
      host.length > 253 ||
      !labels.every((v) => validLabel.test(v)) ||
      !/^[a-z]{2,63}$/.test(labels.at(-1)) ||
      ["test", "local", "localhost", "example", "invalid", "internal", "onion", "arpa"].includes(labels.at(-1)) ||
      /(^|\.)example\.(com|org|net)$/.test(domain)
    )
      throw Error("Enter a public domain you control, without www or https.");
    if (!validLabel.test(label) || ["www", "autoconfig", "mta-sts"].includes(label))
      throw Error("Choose one dedicated host label such as mail.");
    if (!/^[a-z][a-z0-9_-]{0,39}$/.test(user))
      throw Error("Mailbox names start with a letter and use up to 40 letters, digits, underscores or hyphens.");
    if (!publicIP(ip))
      throw Error(
        "Enter your static public IPv4. Private, shared and example addresses cannot receive direct internet mail.",
      );
    if (!["direct", "router"].includes(network)) throw Error("Choose how this server connects.");
    return { mode: "public", domain, label, user, network, ip };
  }
  const checks = [
    "I control DNS for this domain and it has no existing mail service or senders.",
    "My provider permits inbound and outbound TCP 25 and can set reverse DNS.",
    "I have a static public IPv4 without carrier-grade NAT and a dedicated, always-on Linux device.",
    "I can secure the firewall, maintain updates and test off-device backups.",
  ];
  function records(p) {
    const host = p.label + "." + p.domain;
    return [
      ["A", host, p.ip, "Set first · DNS only"],
      ["PTR", p.ip, host + ".", "Ask IP provider"],
      ["MX", p.domain, "10 " + host + ".", "Last · after testing"],
      ["TXT", p.domain, "SPF from Mox", "One SPF policy"],
      ["TXT", "_dmarc." + p.domain, "DMARC from Mox", "Review reports"],
      ["TXT", "<selector>._domainkey." + p.domain, "Public DKIM values from Mox", "Use all generated selectors"],
    ];
  }
  const labGuide = `LOCAL MAIL LAB
Use a trusted single-user computer. Run on Ubuntu 24.04 or newer, Python 3.12+, x86-64 or ARM64. On Windows use WSL 2 with an Ubuntu 24.04 distribution named Ubuntu. Start Ubuntu once and create your ordinary Linux user. Never run as administrator.

1. Extract all files into a new folder and review setup.py. On Windows double-click Start lab.cmd. On Ubuntu open a terminal here and run
python3 -I setup.py lab

2. Type yes to download and build the pinned server. Allow several minutes and 3 GiB of free build space in your Linux home. Every session uses a fresh private temporary folder. For a single automated test run
python3 -I setup.py test

3. Wait for the delivery check and webmail message. Open http://127.0.0.1:1080/webmail/ on this computer. Sign in with mox@localhost and the disposable password moxmoxmox. Test messages submitted here loop back locally. Try sending to mox@localhost.

4. Press Ctrl+C in the terminal to close the server. Normal shutdown deletes the temporary session. After a crash, check for leftover photozone-mail- folders in your Linux home. Do not put personal mail here.

These credentials are public test defaults. Never expose the lab, forward ports, change listeners or enter real secrets. Port 1587 is test submission, 1143 is test IMAP. This mode has no internet delivery or persistent mailbox. If Windows localhost forwarding is disabled, use the Linux browser or review https://learn.microsoft.com/en-us/windows/wsl/networking
`;
  function publicGuide(p) {
    const host = p.label + "." + p.domain,
      email = p.user + "@" + p.domain;
    return `CUSTOM DOMAIN • NEW MAIL SERVICE
${email} on ${host} at ${p.ip}

Use a dedicated, patched Ubuntu 24.04+ systemd machine with Python 3.12+, iproute2, dnsutils and sudo. x86-64 or ARM64 only. Start as a regular sudo-capable user in a private terminal, outside WSL. Review setup.py first. Allow 3 GiB for build files plus permanent storage for mail and backups.

1. Confirm your provider permits inbound and outbound SMTP on TCP 25. Require one global-scope IPv4 interface. ${p.network === "router" ? "Reserve a stable LAN address. Use a router that preserves client IPs and has the stated public WAN address. Carrier-grade NAT will not work." : "Assign the stated IPv4 directly to your host."}
Create the DNS-only A record for ${host} pointing to ${p.ip}. Ask the IP provider to set PTR back to ${host}. Avoid aliases or AAAA for this IPv4 setup. Use a validating DNS resolver. Keep MX unchanged.

2. Check the local listeners and DNS first. Do not migrate an existing domain with this wizard.
python3 -I setup.py check

3. Review the setup and allow the download. Confirm your exact hostname to authorize the account and file changes.
python3 -I setup.py prepare

The installer creates a mox system user and /opt/photozone-mail. Mox quickstart prints credentials and DNS records. Store passwords in a password manager. Protect quickstart.log, config and data. Do not upload them or share terminal output. Stop on warnings about IPs, port 25 or blocklists. A partial installation is never automatically overwritten. Inspect it before recovery.

4. Review the generated config and unit in /opt/photozone-mail. The internal HTTP listener for admin, webmail and metrics must bind only to loopback. Check that public listeners match your interface and that NATIPs matches the WAN address if routed. Review TLS, anti-spam, rate limits, recipients and relay rules. Never enable anonymous forwarding. Do not trust the whole LAN.
sudo /usr/bin/env -C /opt/photozone-mail ./mox config test
sudo /usr/bin/env -C /opt/photozone-mail ./mox config dnsrecords ${p.domain}

5. Add the generated public DNS records, including autoconfiguration, SPF, DKIM and DMARC. Review MTA-STS and TLS reporting before enforcement. Never publish private keys or duplicate SPF. Defer MX until ready to receive. Limit ingress to required services. TCP 25 receives SMTP, 80 and 443 handle web and certificate services, 465 and 993 provide TLS submission and IMAP. Restrict client ports where practical. Keep SSH limited to trusted administrators. Confirm there is no public admin interface. If routed, forward only the required public services.

6. Only after review, install the root-owned service unit and explicitly start the server.
sudo install -m 0644 /opt/photozone-mail/mox.service /etc/systemd/system/mox.service
sudo systemctl daemon-reload
sudo systemctl enable --now mox.service
sudo systemctl status mox.service

7. Use http://localhost/admin/ on the host with the generated admin password and empty username. For remote access create an SSH tunnel from a trusted device using your own SSH account
ssh -N -L 127.0.0.1:8080:127.0.0.1:80 YOUR_SSH_USER@${host}
Then open http://127.0.0.1:8080/admin/ or /webmail/ in the same browser. Change initial passwords. Verify accounts, aliases and postmaster handling. Never send webmail credentials over the network in plain HTTP.

8. From outside the LAN confirm trusted TLS for ${host} and test authenticated submission on 465 and reading on 993 with username ${email}. Verify external SMTP reaches the intended listener and unauthenticated relay is refused. Publish the MX target from Mox only after readiness. Run
python3 -I setup.py verify
sudo /usr/bin/env -C /opt/photozone-mail ./mox config dnscheck ${p.domain}
Test incoming and outgoing mail using a second mailbox you own. Review header authentication results for SPF, DKIM and DMARC. Check queue errors and TLS renewals. IP reputation can still affect delivery.

9. Back up after setup and on a schedule, using a fresh destination every time.
sudo /usr/bin/env -C /opt/photozone-mail ./mox backup data/tmp/backup-YYYYMMDD
sudo /usr/bin/env -C /opt/photozone-mail ./mox verifydata data/tmp/backup-YYYYMMDD/data
Encrypt and transfer snapshots off-device. Practice a restore on an isolated host. Never run verifydata on live mail. Monitor free disk, abuse reports and upstream security releases. Review upgrades and backups manually.

For an emergency stop run sudo systemctl disable --now mox.service. Close forwarding rules. Restore previous DNS if appropriate. Preserve mail and keys. A stopped server cannot accept mail.
`;
  }
  function guide(input) {
    const p = validate(input);
    return (
      (p.mode === "lab" ? labGuide : publicGuide(p)) +
      "\nMox v0.0.17 · Go 1.27.5\nhttps://www.xmox.nl/commands/\nhttps://github.com/mjl-/mox\nhttps://go.dev/dl/\n"
    );
  }
  return { validate, records, checks, guide, publicIP };
})();
if (typeof module !== "undefined") module.exports = MailPlan;
