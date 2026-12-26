# AGENTS.md

`@lmfaole/worker`: what the jobs and apps share (`apps/jobs`, and through `@lmfaole/web` the apps' conventions, JSON reader and test fake). The name is kept until the apps leave Cloudflare; the README says why and what is deprecated.
Read `README.md` first.

- **A change here is a change to every job and app.** Before saying done: `npm test` and `npm run typecheck` here and in `apps/jobs`,
  and `npm test` in `packages/web` and at the root (`npm run test:scripts`).
- Only what two jobs (or a job and an app) would otherwise each have goes here; what one job does stays in it. A helper keeps the
  behaviour of the code it replaced: an option, off by default, for anything more (`jobFetch()` with no options is `fetch`).
- Shipped as source (TypeScript, no build); imports keep their `.ts` ending, so node runs the tests and the scripts without a build. One
  run-time dependency: `postgres`, for `db.ts`; anything else needs a reason as good.
- `src/db.ts` is the one Postgres implementation; `@lmfaole/web/db` re-exports it rather than copying it. `src/conventions.ts` is
  deprecated with the Workers and goes with the last app's `wrangler.jsonc`.
- `tsconfig.base.json` is the strictness of the whole repository: never looser.
- Code comments in English and say why.
- CI: `jobs.yml` and `web.yml` run on a change here; this package's own tests and typecheck run in `check.yml` (and `npm run check`).

## Git: work on main

- Everything is committed straight to `main` and pushed. Before a push, the checks above pass. Never `--force`.
