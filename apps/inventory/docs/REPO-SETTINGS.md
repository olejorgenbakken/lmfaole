# GitHub repository settings

Apply these settings in GitHub UI where repository-level API permissions are unavailable. Keep the repository private until historical metadata and secret remediation are complete.

## General
- Disable unused features (Wikis, Projects, Discussions, Sponsorships); keep Issues and Actions.
- Allow squash merging only; disable merge commits and rebase merging.
- Enable automatic deletion of head branches after merge.
- Keep default branch `main`.
- Do not publish the repository until privacy review is complete.

## Ruleset for `main`
- Require a pull request before merging.
- Require status checks: `Static quality and dependency audit`, `Browser, mobile and accessibility tests`, and `Scan repository history for secrets`.
- Require branches to be up to date before merging.
- Require conversation resolution.
- Block force pushes and branch deletion.
- Require linear history if squash-only merge is enabled.
- Do not require an approval count that makes solo maintenance impossible; retain PR-based review as the change boundary.

## Actions
- Set default workflow permissions to read-only.
- Require approval for workflows from outside collaborators.
- Keep Actions secrets scoped to the minimum required environments.
- Review third-party actions and pin to full commit SHAs for higher-assurance workflows.

## Security and dependencies
- Enable the dependency graph where available.
- Enable Dependabot alerts and security updates.
- Keep `.github/dependabot.yml` active for npm and GitHub Actions.
- Enable secret scanning and push protection if supported by the plan/repository.
- If GitHub Advanced Security features are unavailable, use the repository's Gitleaks workflow and `npm audit` CI check as baseline controls.
- Do not add broad Gitleaks allowlists to suppress findings.

## Repository hygiene
- Enable automatic deletion of merged branches.
- Close stale or superseded pull requests before deleting their head branches.
- Delete only branches proven to be merged, closed, or abandoned. Preserve active PR branches.
- Review deploy environments, required reviewers and production secrets before enabling automatic deployment.
- Ensure issue and PR templates do not solicit credentials, private exports or sensitive screenshots.

## Implemented in repository
- Agent operating contract: `AGENTS.md`; machine index: `llms.txt`.
- Engineering/mobile/accessibility/AI standards: `docs/ENGINEERING-STANDARDS.md`.
- Gitleaks full-history scan and pre-commit hook.
- CI lint/format/type/build, production dependency audit, Playwright mobile and axe coverage.
- Dependabot configuration and PR/bug-report templates.
