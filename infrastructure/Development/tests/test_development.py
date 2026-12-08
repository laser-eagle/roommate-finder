"""Exercise setup permission and startup ordering without machine changes."""

import contextlib
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import setup_docker
import start


class DockerSetupTests(unittest.TestCase):
    def test_installed_docker_never_prompts_or_installs(self):
        with patch.object(setup_docker, "find_docker", return_value="docker"), \
                patch.object(setup_docker, "run_command", side_effect=["Docker 29", "5.1.4"]), \
                patch.object(setup_docker, "install_docker") as install:
            self.assertEqual(setup_docker.ensure_docker(), "docker")
            install.assert_not_called()

    def test_check_only_does_not_install_missing_docker(self):
        with patch.object(setup_docker, "find_docker", return_value=None), \
                patch.object(setup_docker, "install_docker") as install:
            with self.assertRaisesRegex(RuntimeError, "not installed"):
                setup_docker.ensure_docker(check_only=True)
            install.assert_not_called()

    def test_decline_empty_or_eof_never_downloads_or_installs(self):
        for answer in ("no", "", EOFError()):
            with self.subTest(answer=answer), \
                    patch.object(setup_docker, "installation_plan", return_value=("test", ["installer"])), \
                    patch("builtins.input", side_effect=answer if isinstance(answer, Exception) else None,
                          return_value=answer), \
                    patch.object(setup_docker, "run_command") as run, \
                    patch.object(setup_docker.urllib.request, "urlopen") as download:
                with self.assertRaisesRegex(RuntimeError, "cancelled"):
                    setup_docker.install_docker()
                run.assert_not_called()
                download.assert_not_called()

    def test_yes_flag_skips_prompt_and_installs(self):
        with patch.object(setup_docker, "installation_plan", return_value=("test", ["installer"])), \
                patch.object(setup_docker.platform, "system", return_value="Windows"), \
                patch("builtins.input") as prompt, \
                patch.object(setup_docker, "run_command") as run:
            setup_docker.install_docker(assume_yes=True)
            prompt.assert_not_called()
            run.assert_called_once_with(["installer"], timeout=1200)

    def test_affirmative_prompt_installs(self):
        with patch.object(setup_docker, "installation_plan", return_value=("test", ["installer"])), \
                patch.object(setup_docker.platform, "system", return_value="Darwin"), \
                patch("builtins.input", return_value="yes"), \
                patch.object(setup_docker, "run_command") as run:
            setup_docker.install_docker()
            run.assert_called_once()

    def test_installation_rechecks_docker_and_compose(self):
        with patch.object(setup_docker, "find_docker", side_effect=[None, "docker"]), \
                patch.object(setup_docker, "install_docker") as install, \
                patch.object(setup_docker, "run_command", side_effect=["Docker 29", "2.20.3"]):
            self.assertEqual(setup_docker.ensure_docker(assume_yes=True), "docker")
            install.assert_called_once_with(True)

    def test_missing_compose_does_not_reinstall_docker(self):
        with patch.object(setup_docker, "find_docker", return_value="docker"), \
                patch.object(setup_docker, "run_command", side_effect=["Docker 29", RuntimeError("missing plugin")]), \
                patch.object(setup_docker, "install_docker") as install:
            with self.assertRaisesRegex(RuntimeError, "Compose plugin is unavailable"):
                setup_docker.ensure_docker()
            install.assert_not_called()

    def test_old_compose_is_rejected(self):
        with patch.object(setup_docker, "find_docker", return_value="docker"), \
                patch.object(setup_docker, "run_command", side_effect=["Docker 29", "2.20.2"]):
            with self.assertRaisesRegex(RuntimeError, "2.20.3"):
                setup_docker.ensure_docker()

    def test_windows_and_mac_install_commands(self):
        for system, expected in (
            ("Windows", ["winget", "install", "--id", "Docker.DockerDesktop"]),
            ("Darwin", ["brew", "install", "--cask", "docker-desktop"]),
        ):
            with self.subTest(system=system), \
                    patch.object(setup_docker.platform, "system", return_value=system), \
                    patch.object(setup_docker.shutil, "which", side_effect=lambda name: name):
                _, command = setup_docker.installation_plan()
                self.assertEqual(command[:4], expected)

    def test_linux_plan_uses_sudo_for_nonroot(self):
        with patch.object(setup_docker.platform, "system", return_value="Linux"), \
                patch.object(setup_docker, "linux_distribution", return_value="ubuntu"), \
                patch.object(setup_docker.os, "geteuid", return_value=1000, create=True), \
                patch.object(setup_docker.shutil, "which", side_effect=lambda name: name):
            _, command = setup_docker.installation_plan()
            self.assertEqual(command, ["sudo", "sh"])

    def test_unsupported_linux_stops_before_prompt(self):
        with patch.object(setup_docker.platform, "system", return_value="Linux"), \
                patch.object(setup_docker, "linux_distribution", return_value="unknown"), \
                patch("builtins.input") as prompt:
            with self.assertRaisesRegex(RuntimeError, "not configured"):
                setup_docker.install_docker()
            prompt.assert_not_called()

    def test_linux_download_and_execution_follow_permission(self):
        response = Mock()
        response.read.return_value = b"#!/bin/sh\nexit 0\n"
        download_context = contextlib.nullcontext(response)
        with patch.object(setup_docker, "installation_plan", return_value=("test", ["sudo", "sh"])), \
                patch.object(setup_docker.platform, "system", return_value="Linux"), \
                patch.object(setup_docker.urllib.request, "urlopen", return_value=download_context) as download, \
                patch.object(setup_docker, "run_command") as run:
            setup_docker.install_docker(assume_yes=True)
            download.assert_called_once_with(setup_docker.INSTALL_URL, timeout=30)
            command = run.call_args.args[0]
            self.assertEqual(command[:2], ["sudo", "sh"])
            self.assertEqual(Path(command[2]).name, "get-docker.sh")
            self.assertFalse(Path(command[2]).exists())

    def test_command_timeout_has_actionable_error(self):
        with patch.object(setup_docker.subprocess, "run", side_effect=subprocess.TimeoutExpired("docker", 15)):
            with self.assertRaisesRegex(RuntimeError, "Check its status"):
                setup_docker.run_command(["docker", "info"], timeout=15)

    def test_failed_installer_does_not_report_success(self):
        with patch.object(setup_docker, "find_docker", return_value=None), \
                patch.object(setup_docker, "install_docker", side_effect=RuntimeError("installer failed")):
            with self.assertRaisesRegex(RuntimeError, "installer failed"):
                setup_docker.ensure_docker(assume_yes=True)


class StartupTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="roommate test ")
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        for name in start.SERVICES:
            folder = self.root / name
            folder.mkdir()
            (folder / "compose.yaml").write_text("services: {}", encoding="utf-8")
            (folder / ".env").write_text("", encoding="utf-8")

    def test_all_configs_checked_before_startup_with_absolute_paths(self):
        with patch.object(start, "ensure_docker", return_value="docker") as ensure, \
                patch.object(start, "run_command", side_effect=["", "", "", "linux", "", "", ""]) as run:
            start.start_services(self.root, assume_yes=True, timeout=300)
            ensure.assert_called_once_with(assume_yes=True)
            commands = [call.args[0] for call in run.call_args_list]
            self.assertTrue(all(command[-2:] == ["config", "--quiet"] for command in commands[:3]))
            self.assertEqual(commands[3][1], "info")
            for command in commands[4:]:
                self.assertEqual(command[-5:], ["up", "-d", "--wait", "--wait-timeout", "300"])
            for command in commands[:3]:
                self.assertTrue(Path(command[command.index("--env-file") + 1]).is_absolute())
                self.assertEqual(command[command.index("--project-name") + 1], "roommate_finder")

    def test_missing_env_stops_before_docker_setup(self):
        (self.root / "PostGreSQL" / ".env").unlink()
        with patch.object(start, "ensure_docker") as ensure:
            with self.assertRaisesRegex(RuntimeError, "PostGreSQL"):
                start.start_services(self.root)
            ensure.assert_not_called()

    def test_invalid_config_starts_no_services(self):
        with patch.object(start, "ensure_docker", return_value="docker"), \
                patch.object(start, "run_command", side_effect=["", RuntimeError("invalid")]) as run:
            with self.assertRaisesRegex(RuntimeError, "No services were started"):
                start.start_services(self.root)
            self.assertTrue(all("up" not in call.args[0] for call in run.call_args_list))

    def test_stopped_engine_starts_no_services(self):
        with patch.object(start, "ensure_docker", return_value="docker"), \
                patch.object(start, "run_command", side_effect=["", "", "", RuntimeError("offline")]) as run:
            with self.assertRaisesRegex(RuntimeError, "Start Docker Desktop"):
                start.start_services(self.root)
            self.assertEqual(run.call_count, 4)

    def test_windows_engine_is_rejected(self):
        with patch.object(start, "ensure_docker", return_value="docker"), \
                patch.object(start, "run_command", side_effect=["", "", "", "windows"]):
            with self.assertRaisesRegex(RuntimeError, "Linux containers"):
                start.start_services(self.root)

    def test_failure_stops_remaining_startups_without_rollback(self):
        with patch.object(start, "ensure_docker", return_value="docker"), \
                patch.object(start, "run_command", side_effect=["", "", "", "linux", "", RuntimeError("failed")]) as run:
            with self.assertRaisesRegex(RuntimeError, "Neo4J.*remain running"):
                start.start_services(self.root)
            self.assertEqual(run.call_count, 6)
            self.assertTrue(all("down" not in call.args[0] for call in run.call_args_list))


if __name__ == "__main__":
    unittest.main()
