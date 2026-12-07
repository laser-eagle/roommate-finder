from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import admin_api
import fail2ban_activity as activity


def log_line(time, detail, component="filter", level="INFO"):
    return f"2026-11-21 {time},123 fail2ban.{component} [42]: {level} {detail}"


class Fail2banActivityTests(unittest.TestCase):
    def test_burst_spans_rotation_but_not_jails_or_sources(self):
        with TemporaryDirectory() as directory:
            log = Path(directory) / "fail2ban.log"
            log.with_suffix(".log.1").write_text("\n".join(
                log_line(f"16:0{minute}:00", "[sshd] Found 2001:db8::1") for minute in range(4)
            ) + "\n")
            log.write_text("\n".join([
                log_line("16:04:00", "[dovecot] Found 2001:db8::1"),
                log_line("16:04:00", "[sshd] Found 192.0.2.1"),
                log_line("16:05:00", "[sshd] Found 2001:db8::1"),
                log_line("16:05:00", "[sshd] Ban 2001:db8::1", "actions", "NOTICE"),
            ]) + "\n")
            with patch.object(activity, "LOG", log):
                events = activity.snapshot()["events"]
        self.assertEqual(events[0]["kind"], "ban")
        self.assertTrue(events[1]["repeated"])
        self.assertFalse(events[2]["repeated"])
        self.assertFalse(events[3]["repeated"])
        self.assertEqual(sum(event["repeated"] for event in events), 5)

    def test_tail_is_bounded_and_drops_partial_lines(self):
        with TemporaryDirectory() as directory:
            log = Path(directory) / "fail2ban.log"
            log.write_bytes(b"ignored\nfirst\nlast\npartial")
            with patch.object(activity, "LOG", log), patch.object(activity, "BYTE_LIMIT", 18), \
                    patch.object(activity, "ENTRY_LIMIT", 1):
                snapshot = activity.snapshot()
        self.assertTrue(snapshot["limited"])
        self.assertEqual([event["message"] for event in snapshot["events"]], ["last"])

    def test_distinguishes_restored_bans_and_service_messages(self):
        restore = activity.parse(log_line("16:05:00", "[sshd] Restore Ban 192.0.2.1", "actions", "NOTICE"))
        warning = activity.parse(log_line("16:05:00", "[sshd] Jail issue", "server", "WARNING"))
        self.assertEqual((restore["kind"], restore["source"]), ("restore", "192.0.2.1"))
        self.assertEqual((warning["kind"], warning["level"], warning["source"]), ("service", "WARNING", None))

    def test_security_endpoint_rejects_unauthenticated_requests_before_broker(self):
        status = []
        with patch.object(admin_api.socket, "socket") as connect:
            admin_api.application({"REQUEST_METHOD": "GET", "PATH_INFO": "/api/vpn/security"},
                                  lambda value, headers: status.append(value))
        self.assertEqual(status, ["403 Forbidden"])
        connect.assert_not_called()


if __name__ == "__main__":
    unittest.main()
