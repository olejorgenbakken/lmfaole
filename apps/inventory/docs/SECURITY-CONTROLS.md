# Secret prevention controls

## Automated controls in this repository

- Gitleaks runs in GitHub Actions on pull requests and pushes.
- The scanner checks the complete Git history, not only the latest commit.
- `.githooks/pre-commit` scans staged changes before a local commit.
- `scripts/setup-git-hooks.sh` enables the repository-managed hook path.
- `.gitignore` excludes common local environment and credential files.

## One-time local setup

Install Gitleaks using its official installation instructions, then run:

```sh
sh scripts/setup-git-hooks.sh
```

The hook is local to each clone. CI remains the shared enforcement point.

## GitHub settings to enable

In **Settings → Code security and analysis**, enable:

- Secret scanning.
- Push protection.
- Dependabot alerts.
- Dependabot security updates.

Confirm the settings are active after changing repository visibility. GitHub
account/plan eligibility can affect which controls are available.

In **Settings → Actions → General**, keep workflow permissions read-only by
default and require approval for workflows from outside contributors.

## Before publishing or changing visibility

- Review all reachable branches, tags, commits, PRs, issues, releases, and
  Actions artifacts.
- Run Gitleaks against the full history.
- Search for personal data and operational metadata; secret scanners do not
  detect all privacy leaks.
- Rotate any credential that has ever been committed.
- If personal data exists in commit metadata, decide whether history must be
  rewritten before publication. A normal file deletion is insufficient.
