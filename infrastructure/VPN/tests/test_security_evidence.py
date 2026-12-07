from datetime import datetime
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import security_evidence as evidence
from ip_location import location


class SourceEvidenceTests(unittest.TestCase):
    def test_ssh_keeps_username_and_method_and_discards_key_material(self):
        source = {"2001:db8::1"}
        log = ("2026-11-22T00:59:00+00:00 staging sshd[42]: Failed publickey for invalid user example "
               "from 2001:0db8::1 port 42125 ssh2: ED25519 SHA256:example-fingerprint")
        result = evidence.syslog_auth(log, source)
        self.assertEqual((result["username"], result["method"], result["outcome"]), ("example", "publickey", "Failed"))
        self.assertEqual(result["key_type"], "ED25519")
        self.assertNotIn("fingerprint", str(result))
        self.assertIsNone(evidence.syslog_auth(log, {"2001:db8::11"}))

    def test_http_response_keeps_only_request_metadata(self):
        log = ('192.0.2.5 - - [22/Nov/2026:01:00:00 +0000] "POST /reset/token-value?password=secret HTTP/2.0" '
               '403 100 "https://example.test/private" "Client"')
        result = evidence.http_request(log, {"192.0.2.5"}, "Web server")
        self.assertEqual(result["uri"], "/reset/[redacted]?password=[redacted]")
        self.assertTrue(result["uri_masked"])
        summary = evidence.request_summary(result)
        self.assertNotIn("uri", summary)
        self.assertEqual((summary["path"], summary["protocol"], summary["bytes"], summary["client"], summary["status"]),
                         (result["uri"], "HTTP/2.0", 100, "Client", 403))

    def test_long_encoded_request_uri_is_preserved_behind_the_preview(self):
        uri = "/scan/" + "abcdefghijklmnopqrstuvwxyz" * 14 + "/file%2Bname.csv?format=csv&sort=a%20b"
        log = f'192.0.2.5 - - [22/Nov/2026:01:00:00 +0000] "GET {uri} HTTP/1.1" 404 17 "-" "-"'
        entry = evidence.http_request(log, None, "Web server")
        preview = evidence.request_summary(entry)
        self.assertEqual(preview["path"], uri[:evidence.URI_PREVIEW_LIMIT] + "…")
        self.assertEqual(entry["uri"], uri)
        self.assertFalse(entry["uri_masked"])
        with patch.object(evidence, "current_cache", return_value={"requests": [entry]}):
            self.assertEqual(evidence.request_uri(preview["request_id"]), {"uri": uri, "masked": False})
            self.assertEqual(evidence.request_uri("0" * 32), {"missing": True})
            with self.assertRaises(ValueError):
                evidence.request_uri("../auth.log")

    def test_uri_keeps_delimiters_and_masks_encoded_credential_keys_and_userinfo(self):
        uri = "https://name:pass@example.test/a%2Fb?sort=a%20b&%61ccess_token=secret;raw=1#id_token=hidden"
        self.assertEqual(evidence.safe_uri(uri),
                         "https://[redacted]@example.test/a%2Fb?sort=a%20b&%61ccess_token=[redacted];raw=1#id_token=[redacted]")

    def test_independent_web_request_without_a_readable_request_line(self):
        log = ('192.0.2.5 - - [22/Nov/2026:01:00:00 +0000] "-" '
               '400 17 "-" "-"')
        entry = evidence.http_request(log, None, "Web server")
        self.assertEqual((entry["source"], entry["method"], entry["uri"], entry["status"]),
                         ("192.0.2.5", None, None, 400))

    def test_ssh_disconnect_is_logged_as_a_connection_event(self):
        log = ("2026-11-22T00:59:00+00:00 staging sshd[42]: Connection closed by invalid user example "
               "2001:db8::1 port 42125 [preauth]")
        entry = evidence.syslog_auth(log, {"2001:db8::1"})
        self.assertEqual((entry["username"], entry["outcome"], entry["port"]), ("example", "Connection closed", 42125))

    def test_conflicting_country_omits_city_but_preserves_network(self):
        city = {"country": {"iso_code": "CA"}, "city": {"names": {"en": "Toronto"}},
                "subdivisions": [{"names": {"en": "Ontario"}}]}
        network = {"autonomous_system_number": 123, "autonomous_system_organization": "Network"}
        result = location({"country": {"iso_code": "US"}}, city, network)
        self.assertEqual(result, {"country": "US", "city": None, "region": None, "asn": 123, "network": "Network"})
        self.assertEqual(location({}, city, network)["city"], "Toronto")

    def test_roundcube_and_postfix_discard_secret_or_unstructured_fields(self):
        source = {"192.0.2.5"}
        log = ("[22-Nov-2026 01:00:00 +0000]: Successful login for test@example.com (ID: 7) "
               "from 192.0.2.5 in session sessionSecret")
        webmail = evidence.webmail_auth(log, source)
        self.assertEqual((webmail["username"], webmail["outcome"]), ("test@example.com", "Accepted"))
        self.assertNotIn("sessionSecret", str(webmail))
        log = ("2026-11-22T00:59:00+00:00 staging postfix/submission/smtpd[42]: warning: "
               "unknown[192.0.2.5]: SASL LOGIN authentication failed: raw-unstructured-error")
        postfix = evidence.syslog_auth(log, source)
        self.assertEqual((postfix["username"], postfix["method"]), (None, "LOGIN"))
        self.assertNotIn("raw-unstructured-error", str(postfix))

    def test_review_drops_other_addresses_and_out_of_window_events(self):
        def line(time, source):
            return f"2026-11-22T{time}+00:00 staging sshd[42]: Invalid user example from {source} port 42125"

        lines = [line("00:44:59", "192.0.2.5"), line("00:45:00", "192.0.2.5"),
                 line("00:55:00", "192.0.2.50"), line("01:15:01", "192.0.2.5")]
        with patch.object(evidence, "log_lines", return_value=[(lines, False)]):
            records, limited = evidence.collect({"auth": evidence.syslog_auth},
                                                {"192.0.2.5": [datetime.fromisoformat("2026-11-22T01:00:00+00:00")]})
        self.assertEqual([record["at"] for record in records], ["2026-11-22T00:45:00+00:00"])
        self.assertFalse(limited)


if __name__ == "__main__":
    unittest.main()
