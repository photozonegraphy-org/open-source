"""PhotoZone Mail Server setup. Run as an ordinary user with python3 -I setup.py."""
import hashlib
import imaplib
import ipaddress
import json
import os
from pathlib import Path
import platform
import re
import secrets
import shutil
import smtplib
import socket
import subprocess as sp
import sys
import tarfile
import tempfile
import time
import urllib.request
from email.message import EmailMessage
from email.utils import formatdate

VERSION = "v0.0.17"
GO = "1.27.5"
DIGEST = {
    "amd64": "174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91",
    "arm64": "6646f0fca41f88090aef3ebbfc2b93a80b33c329f16f8a140302809eea0ebbdb",
}
ROOT = Path("/opt/photozone-mail")
LOOP = "127.0.0.1"
SYSTEM_PATH = "/usr/sbin:/usr/bin:/sbin:/bin"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(plan):
    require(isinstance(plan, dict), "Invalid plan")
    mode = plan.get("mode")
    if mode == "lab":
        return {"mode": mode}
    require(mode == "public", "Unknown setup mode")
    domain, label, user, ip = (plan.get(k) for k in ("domain", "label", "user", "ip"))
    require(all(type(v) is str and v.isascii() for v in (domain, label, user, ip)), "Missing settings")
    labels = domain.split(".")
    host = label + "." + domain
    require(len(labels) >= 2 and len(host) <= 253 and len(domain) <= 232
            and re.fullmatch("[a-z]{2,63}", labels[-1])
            and labels[-1] not in {"test", "local", "localhost", "example", "invalid", "internal", "onion", "arpa"}
            and ".".join(labels[-2:]) not in {"example.com", "example.org", "example.net"},
            "Use your real public domain")
    for v in [label] + labels:
        require(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", v), "Invalid DNS name")
    require(label not in {"autoconfig", "mta-sts", "www"}, "Choose a dedicated mail host")
    require(re.fullmatch(r"[a-z][a-z0-9_-]{0,39}", user), "Invalid mailbox name")
    address = ipaddress.IPv4Address(ip)
    require(address.is_global and not address.is_multicast and not address.is_reserved
            and ip.split(".")[:3] not in [["192", "0", "0"], ["192", "88", "99"]],
            "Use a static public IPv4 address")
    require(plan.get("network") in ("direct", "router"), "Check the network mode")
    return dict(mode=mode, domain=domain, host=host, ip=ip, email=user+"@"+domain,
                network=plan["network"])


def build(work):
    machine = {"x86_64": "amd64", "aarch64": "arm64"}.get(platform.machine())
    require(machine, "Use Linux x86-64 or ARM64.")
    require(shutil.disk_usage(work).free > 3 * 1024**3, "Allow at least 3 GiB of free build space.")
    url = f"https://dl.google.com/go/go{GO}.linux-{machine}.tar.gz"
    archive = work / "go.tgz"
    print(f"Fetching Go {GO} and verifying the toolchain…", flush=True)
    with urllib.request.urlopen(url, timeout=90) as response, archive.open("xb") as dest:
        shutil.copyfileobj(response, dest)
    with archive.open("rb") as f:
        require(hashlib.file_digest(f, "sha256").hexdigest() == DIGEST[machine],
                "Go download did not match the pinned checksum. Stopping.")
    with tarfile.open(archive, "r:gz") as tf:
        tf.extractall(work, filter="data")
    print(f"Building Mox {VERSION} from verified Go modules. Allow several minutes.", flush=True)
    env = dict(PATH=SYSTEM_PATH, HOME=str(work), GOBIN=str(work), GOENV="off",
               GOPROXY="https://proxy.golang.org", GOSUMDB="sum.golang.org",
               GOTOOLCHAIN="local", CGO_ENABLED="0", GOMAXPROCS="2")
    sp.run([work/"go/bin/go", "install", "github.com/mjl-/mox@"+VERSION],
           check=True, cwd=work, env=env)
    binary = work/"mox"
    version = sp.check_output([binary, "version"], text=True)
    require(version.startswith(VERSION+"-go"+GO), "Unexpected Mox build version.")
    return binary


def listeners_free(ports):
    busy = []
    for port in ports:
        with socket.socket() as s:
            try:
                s.bind((LOOP, port))
            except OSError:
                busy.append(str(port))
    require(not busy, "Local test ports unavailable: "+", ".join(busy))


def delivery_test(process):
    # No real account or message content. The disposable server handles both ends.
    token = secrets.token_hex(12)
    msg = EmailMessage()
    msg["From"] = msg["To"] = "mox@localhost"
    msg["Date"] = formatdate(localtime=True)
    msg["Subject"] = "PhotoZone local delivery " + token
    msg["Message-ID"] = "<" + token + "@localhost>"
    msg.set_content("This synthetic test stayed inside your local mail lab.")
    for _ in range(120):
        require(process.poll() is None, "Mox stopped. Check the startup messages and ports.")
        try:
            client = smtplib.SMTP(LOOP, 1587, timeout=5)
            break
        except ConnectionRefusedError:
            time.sleep(.25)
    else:
        raise ValueError("Local submission did not start.")
    with client:
        client.login("mox@localhost", "moxmoxmox")
        require(not client.send_message(msg), "Local submission failed")
    with imaplib.IMAP4(LOOP, 1143, timeout=10) as inbox:
        inbox.login("mox@localhost", "moxmoxmox")
        for _ in range(60):
            inbox.select("INBOX", readonly=True)
            result, ids = inbox.search(None, "SUBJECT", token)
            if result == "OK" and ids[0]:
                print("PASS · SMTP submission reached the IMAP inbox.", flush=True)
                return
            time.sleep(.5)
    raise ValueError("Test message not found. Do not assume delivery.")


def lab(binary, work, check_only=False):
    listeners_free((1025, 1080, 1143, 1443, 1465, 1587, 1993))
    with (work/"lab.log").open("xb") as log:
        proc = sp.Popen([binary, "localserve", "-ip", LOOP, "-dir", work/"state"],
                        cwd=work, stdout=log, stderr=log)
        try:
            delivery_test(proc)
            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(
                    "http://127.0.0.1:1080/webmail/", timeout=10) as page:
                require(page.status == 200 and page.read(100), "Webmail did not open.")
            print("Webmail is ready at http://127.0.0.1:1080/webmail/\n"
                  "Test login mox@localhost   Password moxmoxmox\n"
                  "Use synthetic messages only. Ctrl+C closes the lab and discards this session.",
                  flush=True)
            if not check_only:
                proc.wait()
                require(proc.returncode == 0, "Local mail lab exited unexpectedly.")
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(8)
                except sp.TimeoutExpired:
                    proc.kill()
                    proc.wait()

def dns(name, kind):
    result = sp.check_output(["dig", "+time=5", "+tries=2", "+noall", "+comments",
                              "+answer", "+nosearch", name+".", kind], text=True, timeout=15)
    require("status: NOERROR," in result, "DNS lookup failed for "+name+" "+kind)
    records = []
    for line in result.splitlines():
        if not line or line.startswith(";"):
            continue
        fields = line.split(None, 4)
        require(len(fields) == 5 and fields[3] == kind and fields[0].lower() == name+".",
                "Unexpected record or alias for "+name+". Use direct DNS.")
        records.append(fields[4].lower().removesuffix("."))
    return records


def verify_dns(p, installed=False):
    host, ip, domain = p["host"], p["ip"], p["domain"]
    require(dns(host, "A") == [ip], "The mail host must point directly to the planned IPv4.")
    require(not dns(host, "AAAA"), "This IPv4 setup needs a dedicated mail name without AAAA.")
    require(dns(ipaddress.ip_address(ip).reverse_pointer, "PTR") == [host],
            "Ask your IP provider to set reverse DNS to "+host)
    mx = dns(domain, "MX")
    if installed:
        require(len(mx) == 1 and mx[0].split()[-1] == host, "Check the live MX target.")
    else:
        require(not mx, "Existing or null MX detected. Stop and plan a migration separately.")
        require(not any("v=spf1" in v for v in dns(domain, "TXT")),
                "An SPF policy exists. Review current senders before making changes.")
    print("Host and reverse DNS agree. MX state matches this setup phase.")


def preflight(p):
    import pwd
    require("microsoft" not in platform.release().lower() and Path("/run/systemd/system").is_dir(),
            "Use a dedicated Linux systemd host for public service.")
    for tool in ["sudo", "dig", "ip", "ss", "systemctl", "useradd", "install"]:
        require(shutil.which(tool), "Missing "+tool+". On Ubuntu check dnsutils, iproute2 and sudo.")
    require(not os.path.lexists(ROOT), "Installation path exists. Nothing was replaced.")
    try:
        pwd.getpwnam("mox")
    except KeyError:
        pass
    else:
        raise ValueError("The mox account already exists. Use a fresh host.")
    require(sp.run(["systemctl", "cat", "mox.service"], stdout=sp.DEVNULL,
                   stderr=sp.DEVNULL).returncode != 0, "Existing mox.service found.")
    links = json.loads(sp.check_output(["ip", "-j", "addr", "show", "up"]))
    addresses = [a["local"] for link in links for a in link.get("addr_info", [])
                 if a.get("scope") == "global"]
    require(len(addresses) == 1, "Use one IPv4 interface without additional private, bridge or IPv6 addresses.")
    addr = ipaddress.ip_address(addresses[0])
    private = any(addr in ipaddress.ip_network(s) for s in ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"])
    require((p["network"] == "direct" and str(addr) == p["ip"]) or
            (p["network"] == "router" and private), "The selected network mode does not match the interface.")
    listeners = sp.check_output(["ss", "-H", "-ltn"], text=True)
    for line in listeners.splitlines():
        port = line.split()[3].rsplit(":", 1)[-1]
        require(port not in {"25", "80", "443", "465", "993"}, "TCP port already in use: "+port)
    print("Local interfaces and listening ports checked. Router and ISP access still need independent checks.")
    verify_dns(p)


def install(p, binary):
    print("Review the server, domain, host and first mailbox before continuing.")
    print(p["ip"], p["host"], p["email"])
    print("This creates the mox system user, installs in /opt/photozone-mail and runs Mox quickstart.\n"
          "Quickstart contacts external DNS and mail services and prints credentials. Keep the terminal private.\n"
          "It will not enable a service, modify your firewall or publish DNS.")
    require(input("Type the exact mail hostname to authorize setup: ") == p["host"], "Cancelled.")
    preflight(p)
    # Use argument arrays only. No shell or user-selected file paths under sudo.
    sp.run(["sudo", "mkdir", "-m", "0750", str(ROOT)], check=True)
    sp.run(["sudo", "useradd", "--system", "--user-group", "--no-create-home",
            "--home-dir", str(ROOT), "--shell", "/usr/sbin/nologin", "mox"], check=True)
    sp.run(["sudo", "chown", "root:mox", str(ROOT)], check=True)
    sp.run(["sudo", "install", "-m", "0755", str(binary), str(ROOT/"mox")], check=True)
    sp.run(["sudo", "/usr/bin/env", "-C", str(ROOT), "./mox", "quickstart", "-hostname", p["host"], p["email"]], check=True)
    print("Review every quickstart warning, save passwords privately and follow START.txt.\n"
          "Do not publish MX until the server and TLS are tested.")


def main():
    os.umask(0o077)
    os.environ["PATH"] = SYSTEM_PATH
    require(sys.platform == "linux" and sys.version_info >= (3, 12), "Use Ubuntu 24.04+ with Python 3.12+.")
    require(os.geteuid() != 0, "Launch as an ordinary user. Do not run the kit as root.")
    path = Path(__file__).resolve().with_name("plan.json")
    require(path.stat().st_size < 4096, "Plan too large.")
    p = validate(json.loads(path.read_text(encoding="utf-8")))
    action = sys.argv[1:] or ["lab" if p["mode"] == "lab" else "check"]
    if p["mode"] == "public":
        if action == ["verify"]:
            verify_dns(p, True)
            return
        require(action in (["check"], ["prepare"]), "Choose check, prepare or verify.")
        preflight(p)
        if action == ["check"]:
            return
    else:
        require(action in (["lab"], ["test"]), "Choose lab or test.")
    require(input("Download Go and build Mox in a temporary folder? Type yes: ") == "yes", "Cancelled.")
    with tempfile.TemporaryDirectory(prefix="photozone-mail-", dir=Path.home()) as tmp:
        work = Path(tmp)
        binary = build(work)
        if p["mode"] == "lab":
            lab(binary, work, action == ["test"])
        else:
            install(p, binary)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, EOFError, sp.SubprocessError, imaplib.IMAP4.error, tarfile.TarError) as e:
        sys.exit("Stopped. "+str(e))
    except KeyboardInterrupt:
        sys.exit("Stopped by user.")
