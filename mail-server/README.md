# PhotoZone Mail Server

[Website setup](https://photozonegraphy.com/tools/mail-server) · [Standalone setup](https://opensource.photozonegraphy.com/mail-server/) · [MIT license](LICENSE)

![Temporary local mail lab in the browser kit builder](preview.png)

The browser creates a ZIP with [the Python launcher](setup.py), a validated JSON plan, a personalized guide and, for the local lab, a Windows WSL launcher. Extract everything into a new private folder and read START.txt. Review downloaded code before running it. Never enter passwords, SSH credentials or private keys into the website.

## Try the disposable lab

Use a trusted, single-user Ubuntu 24.04+ machine or [Ubuntu under WSL 2](https://learn.microsoft.com/en-us/windows/wsl/install). Use an ordinary user with Python 3.12+, Linux x86-64 or ARM64, and at least 3 GiB of free space for building. The Windows launcher expects a distribution named Ubuntu. Launch it once to set up a Linux user.

Double-click Start lab.cmd on Windows or run `python3 -I setup.py lab` inside the extracted directory on Linux. Review the prompt. Each launch downloads a pinned toolchain and builds Mox in a private temporary folder. For a single test followed by automatic shutdown use `python3 -I setup.py test`.

The lab starts [Mox localserve](https://www.xmox.nl/commands/#hdr-mox-localserve) on IPv4 loopback, submits a synthetic message over SMTP and checks for its random subject in IMAP. It also checks that the local webmail page responds. Use the terminal's webmail URL and test login. Press Ctrl+C to stop. Normal exit removes the temporary folder. After a crash, inspect your Linux home for leftover photozone-mail- directories.

The lab has well-known test credentials and accepts test mail. Any process with local access could interact with it. Never use real mail, expose its ports, share your computer during a test or forward traffic to it. Local success says nothing about external reachability.

## Host a new domain

Use a dedicated, patched Ubuntu 24.04+ systemd host with one global-scope IPv4 interface, static public IPv4, control of forward DNS and provider-managed reverse DNS. A routed installation needs a reserved LAN address and a router preserving the remote IP. Confirm inbound and outbound TCP 25 and provider terms first. The public path excludes WSL, existing mail installations, native IPv6, multi-interface hosts and shared web servers.

1. Choose Custom domain, confirm prerequisites and read the generated guide. Set the DNS-only A record and ask the IP provider for PTR. Keep MX unchanged.
2. Run `python3 -I setup.py check` as an ordinary user. Preflight uses local interfaces, listeners and the host DNS resolver. A local check cannot establish ownership, external reachability, absence of other senders, or reputation. Confirm records independently with the authoritative DNS provider.
3. Run `python3 -I setup.py prepare` on the intended host only. After explicit confirmation it uses sudo to create the mox system account, install into /opt/photozone-mail and run [Mox quickstart](https://github.com/mjl-/mox#quickstart). If interrupted, examine the partial installation before proceeding. The launcher refuses to overwrite its target. Keep initial credentials, quickstart.log, DNS private keys and backups private.
4. Follow START.txt for configuration review, service installation and activation, TLS, mail client settings, webmail via SSH, records and backups. Keep admin HTTP on loopback. Do not publish MX until ready to receive. Check that public submission requires authentication and that anonymous third-party relay is refused. Complete a real two-way mail test with another account you control.
5. Run `python3 -I setup.py verify` for the mail host, PTR and MX checks, then use [Mox DNS checks and backup commands](https://www.xmox.nl/commands/) and inspect the received headers. See [Gmail sender guidelines](https://support.google.com/mail/answer/81126). Monitor the queue, storage, authentication failures, reputation and certificate renewal. Schedule encrypted off-device backups. Practice restoration on an isolated host before relying on the server. Check upstream advisories and upgrade manually.

## Dependencies and privacy

The standalone page uses [shared CSS](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and [JSZip](../business-card-maker/vendor/jszip-LICENSE.md). The website adds PhotoZone navigation and analytics. The form creates files in the browser, with no API for submitting plans. The ZIP contains the supplied mailbox address and public network details.

The launcher fetches [Go 1.27.5](https://go.dev/dl/) from dl.google.com, checks its pinned SHA-256 and builds [Mox v0.0.17](https://github.com/mjl-/mox/releases/tag/v0.0.17) via proxy.golang.org using the Go checksum database. Each build needs internet access. Mox and Go are third-party projects with their own licenses. Their binaries are not redistributed here. Quickstart and public operation contact DNS, mail, certificate and other external services. Do not share generated logs. Review version pins and upstream fixes before a public deployment.

## Development and verification

Serve the repository root over HTTP and open /mail-server/. Run these commands in this folder.

- `node pack.cjs` rebuilds the embedded launcher in kit.js after changing setup.py.
- `node pack.cjs --check` verifies the embedded source matches.
- `node test.cjs` tests validation and the guide generator.
- `python -I test_setup.py` exercises offline preflight and installation guards with simulated DNS, system state and privileged commands.
- `node browser.cjs` uses Playwright Core and Chrome. Set CHROME_CHANNEL to msedge to repeat in Edge, PO_SITE to a local website HTML fixture, and PO_OUT to an existing screenshot directory as needed.
- Exercise the real local path with the lab ZIP and the test command above. Production mail routing, DNS propagation, real public TLS issuance and recovery require a separate authorized test domain and host.
