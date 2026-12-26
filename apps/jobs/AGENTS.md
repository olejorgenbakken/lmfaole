# AGENTS.md

`apps/jobs`: the scheduled jobs on Vercel Cron, writing Supabase. Read `README.md` first.

- **One job is `api/<job>.ts` (Vercel's entry, one line) plus `src/<job>/` (the work, flat, a test beside each file).** What two jobs
  share goes in `@lmfaole/worker` (database, state, fetch, settle) or `src/handler.ts`/`src/env.ts` here; never a copy in a job.
- **A handler requires `CRON_SECRET`** and answers JSON; a new job gets both by using `cronHandler`, and its schedule goes in
  `vercel.json` and `src/schedules.test.ts` in the same commit. Mind the plan limit the README names: sub-daily cron is Pro, or
  the GitHub Actions caller.
- **SQL is Postgres** with `?` placeholders (`@lmfaole/worker/db` numbers them): `EXCLUDED.`, `IS DISTINCT FROM`, no SQLite spelling.
  The tests run it against a fake (`fakeDatabase`) that translates spelling only; anything beyond spelling needs a real Postgres.
- **Secrets are env vars**, named in `.env.example` and the README, never in code or a commit. A username that is not a secret may
  stay in `run.ts` with an env override.
- **Writes are idempotent** (upserts keyed on the data, cursors in `state`): a run repeated, late or doubled with the old Worker
  during cutover must do no harm.
- Before saying done: `npm test` and `npm run typecheck` here, and in `packages/worker` where it changed.
