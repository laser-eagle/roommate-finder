"""Check status reporting without connecting to or changing Docker services."""

import contextlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import status
from start import SERVICES


def container(state="running", health="healthy", name="database-1"):
    return {"Name": name, "State": state, "Health": health}


class StatusTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory(prefix="roommate status test ")
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        for service in SERVICES:
            folder = self.root / service
            folder.mkdir()
            (folder / "compose.yaml").write_text("services: {}", encoding="utf-8")
            (folder / ".env").write_text("", encoding="utf-8")

    def test_compose_json_arrays_objects_and_lines(self):
        first, second = container(), container(name="database-2")
        for output, expected in (
            (json.dumps([first, second]), [first, second]),
            (json.dumps(first), [first]),
            (json.dumps(first) + "\n" + json.dumps(second), [first, second]),
            ("", []), ("[]", []),
        ):
            with self.subTest(output=output):
                self.assertEqual(status.parse_containers(output), expected)

    def test_invalid_output_cannot_be_reported_as_healthy(self):
        for output in ('broken', 'null', '[1]', '{"Health":"healthy"}'):
            with self.subTest(output=output), self.assertRaises(RuntimeError):
                status.parse_containers(output)

    def test_healthy_status_is_read_only_and_returns_zero(self):
        with patch.object(status, "ROOT", self.root), \
                patch.object(status, "ensure_docker", return_value="docker") as ensure, \
                patch.object(status, "run_command", return_value=json.dumps(container())) as run, \
                contextlib.redirect_stdout(io.StringIO()) as output:
            self.assertEqual(status.main(["--json"]), 0)
            rows = json.loads(output.getvalue())
            self.assertEqual([row["service"] for row in rows], list(SERVICES))
            ensure.assert_called_once_with(check_only=True)
            for call, service in zip(run.call_args_list, SERVICES):
                command = call.args[0]
                self.assertEqual(command[-5:], ["ps", "--all", "--format", "json", "--orphans=false"])
                self.assertEqual(command[command.index("--project-directory") + 1], str(self.root / service))

    def test_stopped_starting_unhealthy_and_missing_health_return_one(self):
        for state, health in (("exited", "healthy"), ("running", "starting"), ("running", "unhealthy"), ("running", "")):
            with self.subTest(state=state, health=health), \
                    patch.object(status, "ROOT", self.root), \
                    patch.object(status, "ensure_docker", return_value="docker"), \
                    patch.object(status, "run_command", return_value=json.dumps(container(state, health))), \
                    contextlib.redirect_stdout(io.StringIO()) as output:
                self.assertEqual(status.main(["--json"]), 1)
                rows = json.loads(output.getvalue())
                self.assertEqual(rows[0]["health"], "-" if state != "running" else health or "not reported")

    def test_unhealthy_admin_panel_is_reported_with_healthy_database(self):
        output = json.dumps([
            container(name="mongodb-1"),
            container(health="unhealthy", name="mongo-express-1"),
        ])
        with patch.object(status, "ROOT", self.root), \
                patch.object(status, "ensure_docker", return_value="docker"), \
                patch.object(status, "run_command", side_effect=[output, json.dumps(container()), json.dumps(container())]), \
                contextlib.redirect_stdout(io.StringIO()) as report:
            self.assertEqual(status.main(["--json"]), 1)
            rows = json.loads(report.getvalue())
            self.assertEqual(rows[0]["health"], "healthy")
            self.assertEqual(rows[1]["container"], "mongo-express-1")
            self.assertEqual(rows[1]["health"], "unhealthy")

    def test_missing_container_is_distinct_from_docker_failure(self):
        with patch.object(status, "ensure_docker", return_value="docker"), \
                patch.object(status, "run_command", side_effect=["[]", RuntimeError("engine unavailable"), json.dumps(container())]):
            rows = status.collect_status(self.root)
            self.assertEqual([row["state"] for row in rows], ["not created", "unknown", "running"])
            self.assertIn("engine unavailable", rows[1]["error"])
            self.assertEqual(rows[2]["health"], "healthy")

    def test_missing_env_does_not_hide_other_services(self):
        (self.root / "Neo4J" / ".env").unlink()
        with patch.object(status, "ensure_docker", return_value="docker"), \
                patch.object(status, "run_command", return_value=json.dumps(container())) as run:
            rows = status.collect_status(self.root)
            self.assertEqual(run.call_count, 2)
            self.assertEqual(rows[1]["state"], "unknown")
            self.assertIn(".env", rows[1]["error"])
            self.assertEqual(rows[2]["health"], "healthy")

    def test_missing_docker_reports_all_services_without_installation(self):
        with patch.object(status, "ensure_docker", side_effect=RuntimeError("not installed")) as ensure, \
                patch.object(status, "run_command") as run:
            rows = status.collect_status(self.root)
            ensure.assert_called_once_with(check_only=True)
            run.assert_not_called()
            self.assertEqual(len(rows), 3)
            self.assertTrue(all(row["state"] == "unknown" and row["error"] for row in rows))


if __name__ == "__main__":
    unittest.main()
