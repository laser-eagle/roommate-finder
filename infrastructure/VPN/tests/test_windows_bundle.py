"""Verify Windows distribution contents without downloads or real credentials."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_installers", ROOT / "build_installers.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)
spec = importlib.util.spec_from_file_location("admin_install", ROOT.parents[1] / "admin/install.py")
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)


class WindowsBundleTests(unittest.TestCase):
    def test_windows_bundle_includes_shared_dns_and_migration_scripts(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            certificate = root / "ca.crt"
            certificate.write_text("test certificate")
            settings = root / "settings.json"
            settings.write_text(json.dumps({"endpoint": "192.0.2.1:51820",
                "server_public_key": "test-public-key", "network": "10.77.0.0/24",
                "server_address": "10.77.0.1"}))
            with patch.object(builder, "download", return_value=b"test MSI"):
                builder.build(certificate, settings, root / "output", platform="Windows")
            with zipfile.ZipFile(root / "output" / "RoommateVPN-Windows.zip") as archive:
                for name in ("Install-Windows.ps1", "Windows-SplitDns.ps1", "Update-WindowsDns.ps1",
                             "Setup-DeveloperHttps.ps1", "Trust-AdminCertificate.ps1", "Sync-DeveloperPanel.ps1"):
                    self.assertEqual(archive.read("RoommateVPN/" + name),
                                     (ROOT / "installers" / name).read_bytes())
                self.assertNotIn("RoommateVPN/enrollment.token", archive.namelist())
                instructions = archive.read("RoommateVPN/START-HERE.txt").decode()
                self.assertIn("without a username or password", instructions)
                self.assertNotIn("panel passwords still apply", instructions)
                for entry in ("Install-Windows.ps1", "Update-WindowsDns.ps1"):
                    script = archive.read("RoommateVPN/" + entry).decode()
                    for helper in ("Windows-SplitDns.ps1", "Setup-DeveloperHttps.ps1",
                                   "Trust-AdminCertificate.ps1", "Sync-DeveloperPanel.ps1"):
                        self.assertIn(helper, script)
                    self.assertIn("Sync-RoommateDeveloperPanel", script)
                dns = archive.read("RoommateVPN/Windows-SplitDns.ps1").decode()
                for zone in ("roommatefinder.staging", "db.staging"):
                    self.assertIn(zone, dns)
                https = archive.read("RoommateVPN/Setup-DeveloperHttps.ps1").decode()
                for host in ("admin.roommatefinder.local", "adminer.db.local", "mongo-express.db.local",
                             "postgres.db.local", "mongo.db.local", "neo4j.db.local", "neo4j-browser.db.local"):
                    self.assertIn(host, https)
            bundle = root / "output" / "RoommateVPN-Windows.zip"
            publisher.public_bundle(bundle)
            with zipfile.ZipFile(bundle, "a") as archive:
                archive.writestr("RoommateVPN/enrollment.token", "not-public")
            with self.assertRaises(ValueError):
                publisher.public_bundle(bundle)

    def test_unix_bundles_include_pinned_staging_trust_for_install_and_reinstall(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            certificate = root / "ca.crt"
            certificate.write_text("public certificate")
            settings = root / "settings.json"
            settings.write_text(json.dumps({"endpoint": "192.0.2.1:51820", "server_public_key": "test-key",
                                            "network": "10.77.0.0/24", "server_address": "10.77.0.1"}))
            for platform, entry in (("macOS", "Install-macOS.command"), ("Linux", "install-linux.sh")):
                with patch.object(builder, "download", return_value=b"test bootstrap"):
                    builder.build(certificate, settings, root / "output", platform=platform)
                bundle = root / "output" / f"RoommateVPN-{platform}.zip"
                publisher.public_bundle(bundle)
                with zipfile.ZipFile(bundle) as archive:
                    script = archive.read("RoommateVPN/" + entry).decode()
                    for helper in ("setup-developer-https.sh", "trust-admin-certificate.sh"):
                        self.assertIn(helper, script)
                        self.assertEqual(archive.read("RoommateVPN/" + helper), (ROOT / "installers" / helper).read_bytes())
                    self.assertEqual(archive.read("RoommateVPN/ca.crt"), certificate.read_bytes())
                    self.assertFalse(any(name.endswith((".pfx", ".key", ".token")) for name in archive.namelist()))


if __name__ == "__main__":
    unittest.main()
