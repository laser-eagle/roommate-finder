import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
if os.name == "posix":
    import network
    import admin
    from model import PROFILES

CFG = {"server_address": "10.77.0.1", "network": "10.77.0.0/24"}


@unittest.skipUnless(os.name == "posix", "Linux network module uses flock")
class NetworkTests(unittest.TestCase):
    def test_new_invites_and_bundles_default_to_all_developer_services(self):
        for command in ("invite", "bundle"):
            self.assertEqual(admin.parse_args([command, "test-laptop"]).profile, "developer")
        self.assertEqual(set(PROFILES["developer"]), {5432, 27017, 8080, 8081, 9185})

    def test_explicit_restricted_access_remains_available(self):
        self.assertEqual(admin.parse_args(["bundle", "test", "--profile", "postgres"]).profile, "postgres")
        args = admin.parse_args(["invite", "test", "--ports", ""])
        self.assertIsNone(args.profile)
        self.assertEqual(args.ports, "")

    def test_rules_block_forwarding_and_do_not_allow_all_established_flows(self):
        rules = network.firewall([{"address": "10.77.0.2", "ports": "[5432]"}], CFG)
        self.assertIn('ip saddr 10.77.0.2 ip daddr 10.77.0.1 tcp dport { 5432 } accept', rules)
        self.assertIn('forward iifname "wg0" drop', rules)
        self.assertTrue(rules.endswith('input iifname "wg0" drop\n'))
        self.assertNotIn("established", rules)

    def test_reconcile_preserves_interface_identity_and_port(self):
        class DB:
            def execute(self, query):
                return self
            def fetchall(self):
                return []
        calls = []
        interface = "[Interface]\nPrivateKey = TEST_SECRET\nListenPort = 51820\n"
        def invoke(args, data=None):
            calls.append((args, data))
            return interface if args == ["wg-quick", "strip", "wg0"] else ""
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(network, "STATE", Path(directory)), patch.object(network, "run", invoke):
                network.apply(DB(), CFG)
                content = (Path(directory) / "peers.conf").read_text()
                self.assertIn("PrivateKey = TEST_SECRET", content)
                self.assertIn("ListenPort = 51820", content)
                self.assertEqual(calls[1][0], ["nft", "-f", "-"])
                self.assertEqual(calls[-1][0][:3], ["wg", "syncconf", "wg0"])

    def test_dns_is_per_device_and_https_requires_a_web_service_permission(self):
        rules = network.firewall([
            {"address": "10.77.0.2", "ports": "[5432]"},
            {"address": "10.77.0.3", "ports": "[9090]"},
            {"address": "10.77.0.4", "ports": "[8080]"},
            {"address": "10.77.0.5", "ports": "[8081]"},
            {"address": "10.77.0.6", "ports": "[9185]"},
        ], CFG)
        for address in ("10.77.0.2", "10.77.0.3"):
            for protocol in ("tcp", "udp"):
                self.assertIn(f'ip saddr {address} ip daddr 10.77.0.1 {protocol} dport 53 accept', rules)
        self.assertIn('ip saddr 10.77.0.3 ip daddr 10.77.0.1 tcp dport { 9090, 80, 443 } accept', rules)
        self.assertIn('ip saddr 10.77.0.4 ip daddr 10.77.0.1 tcp dport { 8080, 80, 443 } accept', rules)
        self.assertIn('ip saddr 10.77.0.5 ip daddr 10.77.0.1 tcp dport { 8081, 80, 443 } accept', rules)
        self.assertIn('ip saddr 10.77.0.6 ip daddr 10.77.0.1 tcp dport { 9185, 80, 443 } accept', rules)
        self.assertIn('ip saddr 10.77.0.2 ip daddr 10.77.0.1 tcp dport { 5432 } accept', rules)
        self.assertNotIn('dport { 9090, 80, 443 }', network.firewall([], CFG))
        self.assertNotIn('dport 53 accept', network.firewall([], CFG))


if __name__ == "__main__":
    unittest.main()
