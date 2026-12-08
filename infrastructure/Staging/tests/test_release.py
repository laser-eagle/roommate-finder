"""Exercise release selection and recovery with real Git and isolated service doubles."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


DEPLOY = Path(__file__).resolve().parents[1] / "deploy.sh"
DOCKER = """#!/usr/bin/env bash
set -eu
case "$1 $2" in
  'image inspect')
    image=${!#}
    sha=${image##*:}
    test -e "$IMAGES/$sha"
    if [[ $3 == --format ]]; then echo "$sha"; fi ;;
  'image rm') rm "$IMAGES/${3##*:}" ;;
  *)
    case "$1" in
      build)
        # Consume the actual archive. The revision file must come from Git.
        while [[ $1 != --tag ]]; do shift; done
        tar xOf - revision-source > "$IMAGES/${2##*:}" ;;
      create) echo "${2##*:}" ;;
      cp) echo "${2%%:*}" > "$3/revision.txt"; cp "$IMAGES/${2%%:*}" "$3/index.html" ;;
      compose)
        if [[ " $* " == *' up '* ]]; then echo "${STAGING_IMAGE##*:}" > "$STATE_DIRECTORY/backend"; fi
        if [[ " $* " == *' down '* ]]; then rm -f "$STATE_DIRECTORY/backend"; fi ;;
      rm|run) ;;
      *) exit 2 ;;
    esac ;;
esac
"""
CURL = """#!/usr/bin/env bash
set -eu
revision=$(cat "$STATE_DIRECTORY/current/web/revision.txt")
if [[ $revision == "${FAIL_REVISION:-}" ]]; then exit 22; fi
if [[ ${!#} == */revision.txt ]]; then echo "$revision"; else echo '{"google":false}'; fi
"""


@unittest.skipUnless(os.name == "posix", "Requires Bash, Git, and flock")
class ReleaseTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.state = self.root / "state"
        self.repo = self.root / "checkout"
        self.repo.mkdir()
        self.state.mkdir()
        binary = self.root / "bin"
        binary.mkdir()
        for name, body in (("docker", DOCKER), ("curl", CURL)):
            file = binary / name
            file.write_text(body)
            file.chmod(0o755)
        images = self.root / "images"
        images.mkdir()
        self.env = {**os.environ, "STATE_DIRECTORY": str(self.state),
                    "CONFIGURATION_DIRECTORY": str(self.root / "config"), "IMAGES": str(images),
                    "PATH": str(binary) + os.pathsep + os.environ["PATH"]}
        self.git("init", "-b", "main")
        for key, value in (("user.name", "Test"), ("user.email", "test@example.invalid"), ("commit.gpgsign", "false")):
            self.git("config", key, value)
        self.git("init", "--bare", str(self.state / "source.git"))
        self.git("--git-dir=" + str(self.state / "source.git"), "remote", "add", "origin", self.repo.as_uri())
        staging = self.repo / "infrastructure/Staging"
        staging.mkdir(parents=True)
        (staging / "compose.yaml").write_text("services: {}\n")

    def git(self, *args):
        return subprocess.run(["git", *args], cwd=self.repo, capture_output=True,
                              text=True, check=True).stdout.strip()

    def commit(self, content):
        (self.repo / "revision-source").write_text(content)
        self.git("add", ".")
        self.git("commit", "-m", content)
        return self.git("rev-parse", "HEAD")

    def deploy(self, mode="deploy", **env):
        return subprocess.run(["bash", str(DEPLOY), mode], text=True, capture_output=True,
                              env={**self.env, **env}, timeout=20)

    def check_active(self, sha):
        self.assertEqual((self.state / "current/web/revision.txt").read_text().strip(), sha)
        self.assertEqual((self.state / "backend").read_text().strip(), sha)
        self.assertFalse((self.state / "pending").exists())

    def test_promote_restore_and_retry(self):
        first = self.commit("first")
        (self.repo / "revision-source").write_text("uncommitted")
        self.deploy("prepare").check_returncode()
        self.assertFalse((self.state / "current").exists())
        self.assertEqual((self.state / "releases" / first / "web/index.html").read_text(), "first")
        self.assertNotEqual(self.deploy(FAIL_REVISION=first).returncode, 0)
        self.assertFalse((self.state / "current").exists())
        self.assertFalse((self.state / "backend").exists())
        self.deploy().check_returncode()
        self.check_active(first)
        second = self.commit("second")
        self.assertNotEqual(self.deploy(FAIL_REVISION=second).returncode, 0)
        self.check_active(first)
        # Simulate a stop after changing web and backend, before HTTPS verification.
        (self.state / "current").unlink()
        (self.state / "current").symlink_to("releases/" + second)
        (self.state / "backend").write_text(second)
        (self.state / "pending").write_text(first + " " + second + "\n")
        self.deploy("prepare").check_returncode()
        self.check_active(first)
        self.deploy().check_returncode()
        self.check_active(second)
        self.deploy().check_returncode()
        self.check_active(second)


if __name__ == "__main__":
    unittest.main()
