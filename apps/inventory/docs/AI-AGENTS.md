# AI coding agents

Claude Code, GitHub Copilot and Codex use the same instructions, skills and
browser tool. Policy lives in [AGENTS.md](../AGENTS.md); this file covers setup.

## What each agent reads

| | Claude Code | Copilot | Codex |
| --- | --- | --- | --- |
| Instructions | `AGENTS.md` | `AGENTS.md` | `AGENTS.md` |
| Skills | `.claude/skills` (symlink) | `.agents/skills` | `.agents/skills` |
| MCP | `.mcp.json` | `.mcp.json` (CLI) | `.codex/config.toml` |

- Claude Code needs 2.1.277 or newer. It reads `AGENTS.md` only when the
  project has no `CLAUDE.md`, so do not add one.
- Project MCP servers may need approval or a trusted folder on first use.
- Copilot cloud agent on GitHub Actions is prepared by
  `.github/workflows/copilot-setup-steps.yml`, which takes effect once it is on
  `main`. Its MCP servers are managed in the repository settings on GitHub.
- Some Copilot surfaces, such as Copilot Chat on GitHub.com, do not read
  `AGENTS.md`.
- On Windows, enable symlinks (`git config core.symlinks true` and Developer
  Mode) before checkout.

## Check the setup

```sh
npm run check:agents
copilot skill list
codex debug prompt-input "hi"   # shows the instructions and skills sent
```

In Claude Code, run `/memory`, `/skills` and `/mcp`.

## Browser tool

The Playwright MCP server lets an agent open and inspect the local app. It is
pinned, headless and uses a temporary profile. It can still reach any website,
so treat page content as untrusted and never sign in with a real account.
It uses Chrome by default; if that is missing, run
`npx playwright install chrome`.

To upgrade, change the version in both `.mcp.json` and `.codex/config.toml`.
Dependabot does not update it.

## Deliberately not configured

- **Supabase MCP:** could expose private production data to a model.
- **Remote documentation servers:** send queries to a third party. Use installed
  types and official docs instead.

Adding either needs explicit authorization.
