# Secret checks

The repository uses Gitleaks 8.30.1 and a credential file policy. Python 3.10 or later and Git are required.
The installer supports Windows, macOS, and Linux on x64 and ARM64.

## Install

From the repository root, run:

```sh
python tools/security/install.py
```

The installer downloads Gitleaks from its official GitHub release and checks the archive against a pinned SHA-256 checksum.
The binary stays in the ignored `.secrets/security-tools/` directory.
The installer enables `.githooks` for this clone. Each new clone needs this step.
An existing custom hook directory requires manual integration.

## Behavior

- The pre-commit hook scans every file in the Git index, using the exact staged contents.
- The pre-push hook scans all local refs and reflogs for secrets in Git history.
- Both hooks block the operation if the scanner is missing or fails.
- Credential paths remain blocked after `git add -f`. This includes `.env`, private keys, and local credential directories.
- Empty `.env.example`, `.env.sample`, and `.env.template` files are allowed. Gitleaks still scans their contents.
- Reports show file names, line numbers, and rule names. They do not show secret values.
- GitHub Actions scans the fetched history and current files on pushes and pull requests.

## Run a scan

```sh
python tools/security/scan_secrets.py staged
python tools/security/scan_secrets.py worktree
python tools/security/scan_secrets.py history
python -m unittest discover -s tools/security/tests -v
```

The worktree scan includes tracked files and untracked files that Git can add normally.
It excludes ignored files. The staged scan includes force-added files.
The scanner reads archives up to three levels deep and uses the default Gitleaks decoding rules.
Temporary scan files are removed after each run.

The catalog review covers 1,799 lookup-name and location-ID matches in 282 compressed files
from Overture Maps release `2026-11-18.0`. For staged and worktree scans, the scanner checks
each shard's path and SHA-256 against `reviewed-location-shards.sha256`. Only matching
archives qualify for the Gitleaks exception for the generic API key rule's lookup-name/ID pattern.
A history scan checks the SHA-256 of the Git blob for each commit that touches the release.
The exception applies only to commits containing the reviewed bytes at the reviewed path.
A changed or renamed shard gets the default checks. Review its reported matches against the
catalog records before updating a checksum.

## When a scan fails

1. Remove the credential from the staged file.
2. Store local credentials in an ignored environment file or a private credential directory.
3. Replace examples with empty values or clear placeholders.
4. Stage the corrected file and run the scan again.

If a credential entered shared history, revoke or rotate it first.
Coordinate any history cleanup with the repository owners.
An ignore rule does not remove data from existing Git objects or commits.

## Limits

Pattern detection cannot identify every secret. Images, encrypted files, and unsupported binary formats need a separate review.
Do not put credentials in screenshots or documents.
Local hooks can be bypassed. Repository owners can require the `secrets` CI job through branch protection.
CI checks become active after this workflow reaches GitHub. A failed push check does not remove an already-pushed commit.
History scans do not inspect unreachable Git objects. A forensic audit must inspect those objects separately.
