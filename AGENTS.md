# lmfaole

- An npm workspace (`packages/*`, `apps/*`) with one lockfile at the root; run a workspace's scripts with
  `npm run <script> -w <path>`. Each workspace's own `AGENTS.md`/`CLAUDE.md` holds its rules.
- The Astro apps share their setup (config, security headers, page cache, D1 reading, document, 404, tsconfig) through `packages/web`
  (`@lmfaole/web`): change it there, not in a copy in an app. A new one is `npm run new-app -- <name>`.
- The jobs (`apps/jobs`, Vercel Cron functions) share theirs through `packages/worker` (`@lmfaole/worker`: Postgres in Supabase, state,
  fetch, a cron run's helpers, the tsconfig; its `wrangler.jsonc` conventions are deprecated until the apps leave Cloudflare); the same rule. One strictness (`@lmfaole/worker/tsconfig.base.json`), one lint (`oxlintrc.json`), one
  format (`.oxfmtrc.json`) for every workspace, and one range per dependency; `scripts/conventions.test.ts` holds them to it.
- Data is moving to Supabase (one schema per former D1 database: `music`, `watching`, `gameplay`, `site`, plus `jobs` for small state);
  what has not moved yet is still in Cloudflare (D1, R2, KV). Narrow tables, only the columns that are read. Nothing a source can give
  again (registry data, pictures) and nothing that can be computed is stored.
- The owner's npm has `min-release-age=7`: never require a version younger than seven days.
- Work on `main`; before a push, `npm run check` (lint, typecheck, tests, skills) and the build of what changed pass.
- The skills in `.claude/skills/` are how work is done here, in its order: `lmfaole-design` before any code (research, the questions that make the
  goal unambiguous, the spec), `lmfaole-implement` while building it, `lmfaole-review` before the push. Anything a person reads or looks at follows
  the design system's `designsystem-*` skills too. Ask rather than assume, and put what lasts in this file, the workspace's README or the commit
  message - never in a spec file of its own.
