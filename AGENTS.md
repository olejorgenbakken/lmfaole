# lmfaole

- An npm workspace (`packages/*`, `apps/*`) with one lockfile at the root; run a workspace's scripts with
  `npm run <script> -w <path>`. Each workspace's own `AGENTS.md`/`CLAUDE.md` holds its rules.
- Every app is its own Vercel project (root directory `apps/<name>`; inventory's is the repository root) and Vercel's Git integration
  deploys it on a push to `main`; CI here only builds and tests. `apps/forside` owns `lmfaole.party/*` and proxies the sibling apps by
  the rewrites in its `vercel.json`. A new Astro app is `npm run new-app -- <name>`.
- The Astro apps share their setup (config with the Vercel adapter, security headers, page cache, Supabase reading, document, 404,
  tsconfig) through `packages/web` (`@lmfaole/web`): change it there, not in a copy in an app.
- The jobs (`apps/jobs`, Vercel Cron functions) share theirs through `packages/worker` (`@lmfaole/worker`: Postgres in Supabase, state,
  fetch, a cron run's helpers, the tsconfig); the same rule. One strictness (`@lmfaole/worker/tsconfig.base.json`), one lint
  (`oxlintrc.json`), one format (`.oxfmtrc.json`) for every workspace, and one range per dependency; `scripts/conventions.test.ts`
  holds them to it.
- Data is in one free-tier Supabase project, one schema per former D1 database (`site`, `music`, `watching`, `gameplay`, plus `jobs`
  for small state; the inventory is in `public`): 500 MB for the whole project, pausing after about a week without activity (the jobs
  writing every few hours keep it awake), no automatic backups (`supabase-backup.yml`, manual). Narrow tables, only the columns that
  are read. Nothing a source can give again (registry data, pictures) and nothing that can be computed is stored. Apps only read
  (`SUPABASE_DB_URL` server-side, never a browser key for the site schemas); the jobs write. Production still answers from Cloudflare
  until the cutover checklist in `README.md` is done; do not move DNS or a route before its app is verified on Vercel.
- The owner's npm has `min-release-age=7`: never require a version younger than seven days.
- Work on `main`; before a push, `npm run check` (format, lint, typecheck, tests, skills) and the build of what changed pass.
- The skills in `.claude/skills/` are how work is done here, in its order: `lmfaole-design` before any code (research, the questions that make the
  goal unambiguous, the spec), `lmfaole-implement` while building it, `lmfaole-review` before the push. Anything a person reads or looks at follows
  the design system's `designsystem-*` skills too. Ask rather than assume, and put what lasts in this file, the workspace's README or the commit
  message - never in a spec file of its own.
- Taste is a core value, written in `.claude/skills/lmfaole-taste/`: built from the job, subtraction first, a floor
  that never ships (contrast, focus, reduced motion, invented facts, dead controls), reflexes that need a reason
  (eyebrows, tracked capitals, purple gradients, glass, emoji icons), reference before invention, one design system
  with exact values, editorial diagrams and presentations, and verification in a real browser before done. No cloned
  sites, no theme packs, no scroll-scrubbed landings, no external design tool as a dependency.
