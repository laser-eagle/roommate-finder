"""Exercise the guard against secrets without changing the real Git index."""

import contextlib
import gzip
import hashlib
import io
import json
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scan_secrets import LOCATION_RELEASE, ROOT, blocked_path, run_scan, tool_path


class SecretGuardTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="secret-guard-test-")
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.git("init", "-q")
        self.git("config", "user.name", "Secret guard test")
        self.git("config", "user.email", "test@example.invalid")
        self.git("config", "commit.gpgsign", "false")
        self.git("config", "core.hooksPath", str(self.root / "unused-hooks"))
        # A synthetic, nonfunctional provider token exists only in temporary
        # repositories. It is assembled here to keep fixtures out of Git.
        self.fake = "ghp_" + secrets.token_hex(18)

    def git(self, *args):
        subprocess.run(
            ["git", "-C", str(self.root), *args], check=True,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=10,
        )

    def write(self, name, text):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def scan(self, mode="staged"):
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            result = run_scan(mode, root=self.root)
        self.assertNotIn(self.fake, output.getvalue())
        return result, output.getvalue()

    def test_safe_template_and_empty_index_pass(self):
        self.assertEqual(self.scan()[0], 0)
        self.write("service/.env.example", "DATABASE_PASSWORD=\n")
        self.git("add", ".")
        self.assertEqual(self.scan()[0], 0)

    def test_staged_secret_is_blocked_even_when_worktree_is_clean(self):
        self.write("file with spaces.txt", self.fake)
        self.git("add", ".")
        self.write("file with spaces.txt", "clean replacement")
        result, output = self.scan()
        self.assertEqual(result, 1)
        self.assertIn("github-pat", output)
        self.assertEqual(self.scan("worktree")[0], 0)

    def test_unstaged_secret_is_not_mistaken_for_index_content(self):
        self.write("settings.txt", "clean staged content")
        self.git("add", ".")
        self.write("settings.txt", self.fake)
        self.assertEqual(self.scan()[0], 0)
        self.assertEqual(self.scan("worktree")[0], 1)

    def test_force_added_ignored_file_is_blocked(self):
        self.write(".gitignore", ".env\n")
        self.write("nested/.env", "PASSWORD=short\n")
        self.git("add", "-f", "nested/.env")
        result, output = self.scan()
        self.assertEqual(result, 1)
        self.assertIn("Blocked credential file", output)

    def test_secret_in_template_is_blocked(self):
        self.write(".env.example", "TOKEN=" + self.fake)
        self.git("add", ".")
        self.assertEqual(self.scan()[0], 1)

    def test_inline_allow_comment_cannot_disable_scan(self):
        self.write("config.txt", self.fake + " # gitleaks:allow")
        self.git("add", ".")
        self.assertEqual(self.scan()[0], 1)

    def test_catalog_review_requires_the_original_shard_bytes_and_path(self):
        source = ROOT / LOCATION_RELEASE / "cities-1.gz"
        shard = self.root / LOCATION_RELEASE / source.name
        shard.parent.mkdir(parents=True)
        shutil.copyfile(source, shard)
        self.git("add", ".")
        self.assertEqual(self.scan()[0], 0)

        moved = self.root / "other-release" / source.name
        moved.parent.mkdir()
        shard.rename(moved)
        self.assertIn("generic-api-key", self.scan("worktree")[1])
        records = json.loads(gzip.decompress(moved.read_bytes()))
        records.append([self.fake])
        shard.write_bytes(gzip.compress(json.dumps(records, separators=(",", ":")).encode()))
        moved.unlink()
        result, output = self.scan("worktree")
        self.assertEqual(result, 1)
        self.assertIn("generic-api-key", output)
        self.assertIn("github-pat", output)
        self.assertEqual(self.scan()[0], 0)

    def test_reviewed_bytes_still_scan_other_rules_and_generic_assignments(self):
        # Approve a synthetic checksum to exercise the content restriction independently.
        location_id = uuid.UUID(int=0x0123456789ABCDEF0123456789ABCDEF, version=4)
        example_value = uuid.uuid5(uuid.NAMESPACE_DNS, "secret-test.example.invalid")
        records = [["key", str(location_id)], {"api_key": str(example_value), "value": self.fake}]
        archive = gzip.compress(json.dumps(records, separators=(",", ":")).encode())
        shard = self.root / LOCATION_RELEASE / "cities-1.gz"
        shard.parent.mkdir(parents=True)
        shard.write_bytes(archive)
        review = self.root / ".git" / "review.sha256"
        review.write_text(f"{hashlib.sha256(archive).hexdigest()}  {shard.name}\n", encoding="ascii")
        self.git("add", ".")
        with patch("scan_secrets.LOCATION_REVIEWS", review):
            result, output = self.scan()
            self.git("commit", "-qm", "Test rule and path restrictions in history")
            history_result, history_output = self.scan("history")
        self.assertEqual(result, 1)
        self.assertEqual(output.count("(generic-api-key)"), 1)
        self.assertIn("github-pat", output)
        self.assertEqual(history_result, 1)
        self.assertEqual(history_output.count("(generic-api-key)"), 1)
        self.assertIn("github-pat", history_output)

    def test_history_uses_the_blob_from_each_commit_after_restore_and_deletion(self):
        source = ROOT / LOCATION_RELEASE / "cities-1.gz"
        shard = self.root / LOCATION_RELEASE / source.name
        shard.parent.mkdir(parents=True)
        shutil.copyfile(source, shard)
        self.git("add", ".")
        self.git("commit", "-qm", "Add reviewed catalog")
        self.assertEqual(self.scan("history")[0], 0)
        records = json.loads(gzip.decompress(shard.read_bytes()))
        records.append([self.fake])
        shard.write_bytes(gzip.compress(json.dumps(records, separators=(",", ":")).encode()))
        self.git("commit", "-qam", "Add synthetic credential")
        bad_commit = subprocess.check_output(["git", "-C", str(self.root), "rev-parse", "HEAD"])[:12].decode()
        shutil.copyfile(source, shard)
        self.git("commit", "-qam", "Restore reviewed catalog")
        shard.unlink()
        self.git("commit", "-qam", "Remove catalog")
        result, output = self.scan("history")
        self.assertEqual(result, 1)
        self.assertIn("(github-pat) " + bad_commit, output)
        self.assertIn("(generic-api-key) " + bad_commit, output)
        self.assertTrue(all(line.endswith(bad_commit) for line in output.splitlines()))

    def test_documentation_and_websocket_test_still_block_tokens(self):
        targets = ["services/listings/README.md", "admin/developer/tests/test_neo4j_proxy.py"]
        for name in targets:
            self.write(name, self.fake)
        self.git("add", ".")
        result, output = self.scan()
        self.assertEqual(result, 1)
        for name in targets:
            self.assertIn(name, output.replace("\\", "/"))

    def test_deleted_secret_still_blocks_history(self):
        self.write("old.txt", self.fake)
        self.git("add", ".")
        self.git("commit", "-qm", "Temporary synthetic fixture")
        self.git("rm", "-q", "old.txt")
        self.git("commit", "-qm", "Remove synthetic fixture")
        self.assertEqual(self.scan()[0], 0)
        self.assertEqual(self.scan("history")[0], 1)

    def test_missing_scanner_fails_closed(self):
        with self.assertRaisesRegex(RuntimeError, "Gitleaks is missing"):
            run_scan("staged", root=self.root, scanner=self.root / "missing-scanner")

    def test_putty_private_key_header_is_blocked_in_an_ordinary_file(self):
        self.write("export.txt", "PuTTY-User-Key-" + "File-3: ssh-ed25519\n")
        self.git("add", ".")
        self.assertEqual(self.scan()[0], 1)

    def test_wireguard_private_key_is_blocked_in_an_ordinary_file(self):
        import base64
        value = base64.b64encode(secrets.token_bytes(32)).decode()
        self.write("vpn.conf", "[Interface]\nPrivateKey = " + value)
        self.git("add", ".")
        result, output = self.scan()
        self.assertEqual(result, 1)
        self.assertNotIn(value, output)

    def test_sensitive_paths(self):
        for path in ("nested/.ssh/id_ed25519", ".secrets/export.zip", "key.PEM", "key.ppk", "state.tfstate.backup",
                     "prod.tfvars.json", ".env.production", "nested/.npmrc"):
            with self.subTest(path=path):
                self.assertTrue(blocked_path(path))
        for path in (".env.example", "service/.env.sample", "public.pub", "src/tokens.py"):
            with self.subTest(path=path):
                self.assertFalse(blocked_path(path))

    def test_git_commit_hook_accepts_clean_files_and_rejects_secrets(self):
        for relative in (".githooks/pre-commit", ".gitleaks.toml", "tools/security/install.py",
                         "tools/security/scan_secrets.py", "tools/security/reviewed-location-shards.sha256"):
            target = self.root / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / relative, target)
        (self.root / ".githooks/pre-commit").chmod(0o755)
        binary = tool_path(self.root)
        binary.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(tool_path(), binary)
        self.git("config", "core.hooksPath", ".githooks")
        self.write("checked.txt", "safe content")
        self.git("add", "checked.txt")
        self.git("commit", "-qm", "Safe fixture")
        self.write("checked.txt", self.fake)
        self.git("add", "checked.txt")
        attempt = subprocess.run(
            ["git", "-C", str(self.root), "commit", "-qm", "Blocked fixture"],
            capture_output=True, text=True, timeout=20,
        )
        self.assertNotEqual(attempt.returncode, 0)
        self.assertIn("Secret detected", attempt.stdout + attempt.stderr)
        self.assertNotIn(self.fake, attempt.stdout + attempt.stderr)


if __name__ == "__main__":
    if not tool_path().is_file():
        sys.exit("Install Gitleaks with tools/security/install.py before these tests.")
    unittest.main()
