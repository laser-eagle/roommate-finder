"""Check first-time setup decisions without installing tools on the host."""

import base64
import hashlib
import io
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
import setup


class DeveloperSetupTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.temp = Path(directory.name)
        self.node, self.pnpm = setup.required_versions()

    def test_existing_tools_are_reused(self):
        with patch.object(setup, "tool_version", side_effect=[self.pnpm, self.node, (11, 0, 0)]), \
                patch.object(setup.shutil, "which", return_value="/bin/pnpm"), \
                patch.object(setup, "run") as run, patch.object(setup, "install_pnpm") as install:
            self.assertEqual(setup.ensure_javascript(self.temp), "/bin/pnpm")
        install.assert_not_called()
        run.assert_not_called()

    def test_install_and_verify_missing_or_incompatible_tools(self):
        for previous in (None, (10, 0, 0)):
            with self.subTest(previous=previous):
                versions = [previous, self.pnpm, previous, self.node, None, (11, 0, 0)]
                with patch.object(setup, "tool_version", side_effect=versions), \
                        patch.object(setup.shutil, "which", return_value="/bin/pnpm"), \
                        patch.object(setup, "use_pnpm_bin"), patch.object(setup, "run") as run, \
                        patch.object(setup, "install_pnpm") as install:
                    setup.ensure_javascript(self.temp)
                install.assert_called_once_with(".".join(map(str, self.pnpm)), self.temp)
                self.assertEqual([call.args[0][1:] for call in run.call_args_list], [
                    ["runtime", "set", "node", str(self.node[0]), "--global"], ["add", "--global", "npm@11"],
                ])

    def test_older_node_remaining_on_path_fails_before_dependency_install(self):
        with patch.object(setup, "tool_version", side_effect=[self.pnpm, (20, 0, 0), None, (20, 0, 0)]), \
                patch.object(setup.shutil, "which", return_value="/bin/pnpm"), \
                patch.object(setup, "use_pnpm_bin"), patch.object(setup, "run"):
            with self.assertRaisesRegex(RuntimeError, "Node.js still"):
                setup.ensure_javascript(self.temp)

    def test_only_a_verified_native_package_can_run_setup(self):
        archive = io.BytesIO()
        payload = b"synthetic executable"
        with tarfile.open(fileobj=archive, mode="w:gz") as bundle:
            member = tarfile.TarInfo("package/pnpm.exe")
            member.size = len(payload)
            bundle.addfile(member, io.BytesIO(payload))
        data = archive.getvalue()
        integrity = "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode()
        for checksum in ("sha512-AAAA", integrity):
            with self.subTest(checksum_ok=checksum == integrity):
                (self.temp / "pnpm-lock.yaml").write_text(
                    f"  '@pnpm/exe.win32-x64@12.21.0':\n    resolution: {{integrity: {checksum}}}\n")
                with patch.object(setup, "ROOT", self.temp), patch.object(setup.sys, "platform", "win32"), \
                        patch.object(setup.platform, "machine", return_value="AMD64"), \
                        patch.object(setup.urllib.request, "urlopen", return_value=io.BytesIO(data)), \
                        patch.object(setup, "run") as run:
                    if checksum == integrity:
                        setup.install_pnpm("12.21.0", self.temp)
                        binary = self.temp / "pnpm.exe"
                        self.assertEqual(binary.read_bytes(), payload)
                        run.assert_called_once_with([str(binary), "pm", "setup", "--force"], cwd=self.temp)
                    else:
                        with self.assertRaisesRegex(ValueError, "SHA-512"):
                            setup.install_pnpm("12.21.0", self.temp)
                        run.assert_not_called()

    def test_entry_point_delegates_to_installers_then_uses_lockfile(self):
        with patch.object(sys, "argv", ["setup.py", "--yes"]), \
                patch.object(setup.shutil, "which", return_value="git"), \
                patch.object(setup, "ensure_javascript", return_value="pnpm"), \
                patch.object(setup, "run", return_value=str(setup.ROOT)) as run:
            setup.main()
        self.assertEqual([call.args[0] for call in run.call_args_list][1:], [
            [sys.executable, str(setup.ROOT / "infrastructure/Development/setup_docker.py"), "--yes"],
            [sys.executable, str(setup.ROOT / "tools/security/install.py")],
            ["pnpm", "install", "--frozen-lockfile"],
        ])


if __name__ == "__main__":
    unittest.main()
