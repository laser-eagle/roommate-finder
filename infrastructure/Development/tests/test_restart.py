"""Check data-preserving restart and failures without changing running services."""

import contextlib
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import restart
from start import DATABASE_SERVICES, SERVICES


class RestartTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory(prefix="roommate restart test ")
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        for service in SERVICES:
            folder = self.root / service
            folder.mkdir()
            (folder / "compose.yaml").write_text("services: {}", encoding="utf-8")
            (folder / ".env").write_text("", encoding="utf-8")

    def test_restart_retains_existing_containers_and_volumes(self):
        with patch.object(restart, "ensure_docker", return_value="docker") as ensure, \
                patch.object(restart, "run_command", side_effect=["mongo-id", "neo4j-id", "postgres-id", "", "", ""]) as run:
            restart.restart_services(self.root, timeout=60)
            ensure.assert_called_once_with(check_only=True)
            self.assertEqual(run.call_count, 6)
            for call, service in zip(run.call_args_list[:3], SERVICES):
                command = call.args[0]
                self.assertEqual(command[command.index("ps"):], ["ps", "--all", "--quiet", "--orphans=false", *DATABASE_SERVICES[service]])
            for call, service in zip(run.call_args_list[3:], SERVICES):
                command = call.args[0]
                self.assertEqual(command[command.index("restart"):], ["restart", "--timeout", "60", *DATABASE_SERVICES[service]])
                self.assertEqual(command[command.index("--project-directory") + 1], str(self.root / service))
                self.assertTrue({"up", "down", "rm", "prune", "--volumes", "-v"}.isdisjoint(command))

    def test_missing_container_prevents_all_restarts(self):
        with patch.object(restart, "ensure_docker", return_value="docker"), \
                patch.object(restart, "run_command", side_effect=["mongo-id", "neo4j-id", ""]) as run:
            with self.assertRaisesRegex(RuntimeError, "PostGreSQL.*Run start.py first"):
                restart.restart_services(self.root)
            self.assertTrue(all("restart" not in call.args[0] for call in run.call_args_list))

    def test_restart_failure_still_attempts_remaining_services(self):
        with patch.object(restart, "ROOT", self.root), \
                patch.object(restart, "ensure_docker", return_value="docker"), \
                patch.object(restart, "run_command", side_effect=["a", "b", "c", RuntimeError("offline"), "", ""]) as run, \
                contextlib.redirect_stderr(io.StringIO()) as errors:
            self.assertEqual(restart.main([]), 1)
            self.assertEqual(run.call_count, 6)
            self.assertIn("Failed to restart: MongoDB", errors.getvalue())

    def test_missing_docker_does_not_run_restart_commands(self):
        with patch.object(restart, "ensure_docker", side_effect=RuntimeError("not installed")) as ensure, \
                patch.object(restart, "run_command") as run:
            with self.assertRaisesRegex(RuntimeError, "not installed"):
                restart.restart_services(self.root)
            ensure.assert_called_once_with(check_only=True)
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
