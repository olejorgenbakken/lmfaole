# Local Git hooks

Install the repository hooks once per clone:

```sh
./scripts/setup-git-hooks.sh
```

Gitleaks must be installed first. Hooks use the repository's pinned Node version and installed dependencies.

## Before each commit

`.githooks/pre-commit` scans staged changes for secrets, then runs `npm run check`: ESLint, deterministic UI and agent-config guards, Prettier, TypeScript and production build. This catches formatting and static-quality failures before a commit is created.

## Before each push

`.githooks/pre-push` runs the complete Playwright desktop/mobile/accessibility suite, not only the changed spec. When outgoing commits modify `supabase/`, it also runs `supabase test db` against the local Supabase stack. Install the pinned Supabase CLI (v3.0.0) and have Docker available for database changes.

Hooks are local safeguards, not a replacement for CI. They can be bypassed with Git's `--no-verify`; CI remains authoritative. Run the setup script again if Git's `core.hooksPath` is changed.
