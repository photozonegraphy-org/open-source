"""Offline tests for the public path. Never install, start or publish a service."""
import json
from unittest.mock import patch, Mock
import unittest
from pathlib import Path
import types

# Load the source in this directory only. Avoid collisions with packaging modules.
setup = types.ModuleType("mail_setup")
exec(compile(Path(__file__).with_name("setup.py").read_text(encoding="utf8"), "setup.py", "exec"), setup.__dict__)
data = dict(mode="public", domain="mailfixture.org", label="mail", user="owner",
            ip="8.8.8.8", network="router")


class PublicTests(unittest.TestCase):
    def test_invalid(self):
        for key, options in {
            "label": ["../tmp", "www", "mta-sts", "-bad", "a.b", "'"],
            "domain": ["org", "user@local", "example.com", "world.test", "bad\nname.com"],
            "user": ["-x", "mail;exit", "hi..name", "b"*41, "new@address"],
            "ip": ["127.0.0.1", "100.100.1.1", "224.0.0.1", "203.0.113.1", "192.168.1.1", "10.1.1.1", "::1"],
            "network": ["bridge", "other"],
        }.items():
            for value in options:
                with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                    setup.validate({**data, key: value})

    def test_dns_preflight(self):
        plan = setup.validate(data)
        good = {"A": [data["ip"]], "PTR": [plan["host"]]}
        with patch.object(setup, "dns", side_effect=lambda name,kind: good.get(kind, [])):
            setup.verify_dns(plan)
            with self.assertRaises(ValueError):
                setup.verify_dns(plan, True)
        for field, value in {"A": [], "AAAA": ["::1"], "PTR": ["other.org"],
                             "MX": ["0 ."], "TXT": ['"v=spf1 -all"']}.items():
            records = {**good, field: value}
            with patch.object(setup, "dns", side_effect=lambda name,kind: records.get(kind, [])):
                with self.assertRaises(ValueError):
                    setup.verify_dns(plan)
        good["MX"] = ["10 "+plan["host"]]
        with patch.object(setup, "dns", side_effect=lambda name,kind: good.get(kind, [])):
            setup.verify_dns(plan, True)

    def test_resolver(self):
        with patch.object(setup.sp, "check_output", return_value=";; status: SERVFAIL,") as query:
            with self.assertRaises(ValueError):
                setup.dns("mailfixture.org", "A")
            query.return_value = ";; status: NOERROR,\nmailfixture.org. 9 IN A 8.8.8.8\n"
            self.assertEqual(setup.dns("mailfixture.org", "A"), ["8.8.8.8"])
            query.return_value = ";; status: NOERROR,\nmailfixture.org. 9 IN CNAME other.org.\n"
            with self.assertRaises(ValueError):
                setup.dns("mailfixture.org", "A")

    def test_host_checks(self):
        import sys
        passwd = Mock()
        passwd.getpwnam.side_effect = KeyError
        with patch.dict(sys.modules, {"pwd": passwd}), patch.object(setup.platform, "release", return_value="Linux"), \
                patch.object(Path, "is_dir", return_value=True), patch.object(setup.shutil, "which", return_value="/bin/mock"), \
                patch.object(setup.os.path, "lexists", return_value=True) as exists, patch.object(setup.sp, "run", return_value=Mock(returncode=1)), \
                patch.object(setup.sp, "check_output") as run, patch.object(setup, "verify_dns") as verify:
            plan = setup.validate(data)
            with self.assertRaises(ValueError):
                setup.preflight(plan)
            exists.return_value = False
            addr = json.dumps([{"addr_info":[{"scope":"global","local":"192.168.1.15"}]}])
            run.side_effect = [addr, "LISTEN 0 10 0.0.0.0:25 0.0.0.0:*"]
            with self.assertRaises(ValueError):
                setup.preflight(plan)
            verify.assert_not_called()
            run.side_effect = [addr, ""]
            setup.preflight(plan)
            verify.assert_called_once()

    def test_confirmation(self):
        p = setup.validate(data)
        with patch("builtins.input", return_value="no") as prompt, patch.object(setup.sp, "run") as commands, \
                patch.object(setup, "preflight") as check:
            with self.assertRaises(ValueError):
                setup.install(p, Path("/tmp/test"))
            commands.assert_not_called()
            prompt.return_value = p["host"]
            check.side_effect = ValueError("conflict")
            with self.assertRaises(ValueError):
                setup.install(p, Path("/tmp/test"))
            commands.assert_not_called()
            check.side_effect = None
            setup.install(p, Path("/tmp/test"))
            self.assertEqual(commands.call_args.args[0][-3:], ["-hostname", p["host"],p["email"]])
            for call in commands.call_args_list:
                self.assertFalse(call.kwargs.get("shell"))
                self.assertNotIn("systemctl", call.args[0])


if __name__ == "__main__":
    unittest.main()
