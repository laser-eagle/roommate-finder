"""Check data-preserving shutdown and partial failures without stopping Docker."""

import contextlib
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import stop
from start import DATABASE_SERVICES, SERVICES


class StopTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory(prefix="roommate stop test ")
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        for service in SERVICES:
            folder = self.root / service
            folder.mkdir()
            (folder / "compose.yaml").write_text("services: {}", encoding="utf-8")
            (folder / ".env").write_text("", encoding="utf-8")

    def test_shutdown_preserves_containers_and_volumes(self):
        with patch.object(stop, "ensure_docker", return_value="docker") as ensure, \
                patch.object(stop, "run_command") as run:
            stop.stop_services(self.root, timeout=60)
            ensure.assert_called_once_with(check_only=True)
            self.assertEqual(run.call_count, 3)
            for call, service in zip(run.call_args_list, SERVICES):
                command = call.args[0]
                self.assertEqual(command[command.index("stop"):], ["stop", "--timeout", "60", *DATABASE_SERVICES[service]])
                self.assertEqual(command[command.index("--project-directory") + 1], str(self.root / service))
                self.assertTrue({"down", "rm", "prune", "--volumes", "-v"}.isdisjoint(command))

    def test_failure_still_attempts_remaining_services_and_returns_error(self):
        with patch.object(stop, "ROOT", self.root), \
                patch.object(stop, "ensure_docker", return_value="docker"), \
                patch.object(stop, "run_command", side_effect=[RuntimeError("offline"), "", ""]) as run, \
                contextlib.redirect_stderr(io.StringIO()) as errors:
            self.assertEqual(stop.main([]), 1)
            self.assertEqual(run.call_count, 3)
            self.assertIn("Failed to stop: MongoDB", errors.getvalue())

    def test_missing_docker_does_not_run_shutdown_commands(self):
        with patch.object(stop, "ensure_docker", side_effect=RuntimeError("not installed")) as ensure, \
                patch.object(stop, "run_command") as run:
            with self.assertRaisesRegex(RuntimeError, "not installed"):
                stop.stop_services(self.root)
            ensure.assert_called_once_with(check_only=True)
            run.assert_not_called()


if __name__ == "__main__":
    unittest.main()
