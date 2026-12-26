---
name: lmfaole-implement
description: Use when writing or changing code in this repository, once the goal is clear - how a change is built here: the shared packages an Astro app and a job are made of, reading the database with a fallback, migrations, the pure-function-and-test style, comments and on-screen language, dependencies and secrets, the checks that must pass, and committing straight to main. Covers the questions to keep asking while building and what to document as you go.
---

# Build a change in this repository

Work from the spec (**lmfaole-design**). If there is no spec, there is no change to make yet: go back and get one.

## 1. Before the first line

- Read the workspace's `AGENTS.md` and `README.md`. **Its rules beat the general ones**, and they are specific: which bindings it has,
  what it may never do, what to check before saying done.
- Check whether what you are about to write is already in `packages/web` (an Astro app's setup) or `packages/worker` (a job's).
  **A change to shared setup is made there, not copied into an app.** Only what is the same in every one of them goes there; what one
  does differently is an option, a prop or a slot when another could use it, and stays in the app otherwise. Never a branch on an app's
  name.
- A change in `packages/web` or `packages/worker` is a change to every app or job: its own checks, then each user's, before done.

## 2. Keep asking while you build

The spec settles what was foreseeable. The rest turns up in the code, and each one is worth a question rather than a guess:

- **A decision the spec did not make.** Name the two options and what each costs, recommend one, ask. Do not quietly pick the one that
  is easier to write.
- **A rule you are about to bend.** A `className` in an app, a column nothing reads yet, a second route, a dependency, a cron, a line in
  `KNOWN`. Ask first; these are the decisions the repository is built out of.
- **Something that does not fit.** When the clean version of the change needs the shared package, the design system or the schema to
  change too, say so before working around it. A workaround in an app is the thing this repository is organised to avoid.
- **A surprise.** Code that contradicts the spec, a test that asserts something odd, a `KNOWN` line that covers your case. Report it;
  it usually means a decision no one wrote down.
- **Scope arriving late.** «While I am here» is a separate commit, and usually a separate question.

Say what you are doing as you go: what you found, what you changed direction on, what blocked you. One sentence each.

## 3. An Astro app

An app is a path of `lmfaole.party`, server-rendered on Workers, put together from `@lmfaole/web` and the design system.

- **Config:** `astro.config.ts` is `appConfig({ base: '/<name>' })` from `@lmfaole/web/config` - nothing else. `packages/web/src/apps.test.ts`
  checks every app for it, for its tsconfig (`@lmfaole/web/tsconfig.app.json`), for its `wrangler.jsonc`, and for having the package's own
  dependency versions.
- **Addresses:** every address of the app's own goes through `import.meta.env.BASE_URL`, never a hard-coded `/…`; the origin is shared with
  the other apps and nothing may reach into their paths.
- **Middleware:** `src/middleware.ts` is `secured(pageCache({ cacheable: cacheablePaths([...]) }))`. `secured` gives every answer of the
  Worker the security headers; `pageCache` keeps the pages that are the same for every visitor in the edge's copy. What is the app's own
  comes before them, in the app.
- **Security headers:** `SECURITY_HEADERS` in `packages/web/src/headers.ts` is the one source. The app's `public/_headers` must say the
  same for the built files, and its `src/headers.test.ts` calls `testHeadersFile` to prove it. A new header goes into both in one commit.
- **Reading D1:** the app only ever reads - `SELECT`, never a write, never a migration. The shape is two files:
  `src/lib/stored.ts` (pure: named columns in `SQL`, rows mapped by pure functions, a test with `node:sqlite` against the real migration)
  and `src/lib/runtime.ts` (the Worker's end: `readOr(env['SITE'], 'what', storedThing, fallback)`). Columns are named one by one, so a
  column added to a table is not published until it is listed. A missing table reads as no rows; anything else is logged and the fallback
  is shown.
- **What a reader sees without data** is decided in the spec and written in `runtime.ts`: a checked-in snapshot, checked-in words, or no
  section. Never an error page for data that simply is not there yet.
- **A new app** is `npm run new-app -- <name> --description "…"`: the app, its Worker and routes, a front page and a 404, the headers and
  their test, the design system's skills, its docs, its workflow, and its row in the root `README.md`. Then `npm install` at the root.

## 4. A job

- **A job is `apps/jobs/api/<job>.ts` (one line: `cronHandler("<job>", run<Job>)`) plus `src/<job>/`** — the work in its own files,
  pure, with the fetch and the database passed in, and `run.ts` wiring it to env and schemas. The handler requires `CRON_SECRET`
  and answers JSON; the schedule is a cron in `apps/jobs/vercel.json`, held to its times by `src/schedules.test.ts`. Sub-daily
  cron needs Vercel Pro; on Hobby a GitHub Actions workflow calls the same functions (the jobs' README).
- **Fetching:** `jobFetch({ timeout, retries })` from `@lmfaole/worker/fetch`. With no options it is the global `fetch` and nothing
  else; a timeout, retries or a User-Agent are asked for explicitly. An *app* never fetches an outside host during a page request:
  a job copies the source into Supabase and the app reads it there, or the page links out.
- **A run:** `settle([...])` from `@lmfaole/worker/scheduled` waits for every part and fails the run when one failed, so Vercel's
  cron log shows it. `counted` counts the run's calls. Writes are idempotent (upserts keyed on the data, cursors in `state`), so a
  run repeated or late does no harm.
- **The database** is `database(schema)` from `@lmfaole/worker/db`: Postgres in Supabase, `?` placeholders, one schema per former
  D1 database. SQL is Postgres (`EXCLUDED.`, `IS DISTINCT FROM`), never SQLite spelling. Small state is `stateStore(db)` on the
  schema's `state` table. Migrations a job owns are in `apps/jobs/supabase/migrations/`; a schema more than one thing uses lives
  in `packages/db`.
- **Secrets** are env vars, named in `apps/jobs/.env.example` and its README, read through `src/env.ts` so a missing one fails the
  run naming it.

## 5. Tests

- `node --test`, with the test next to what it tests (`music.ts` and `music.test.ts`). No test framework, no mocking library.
- **The logic is a pure function and the test calls it directly.** Reading an API's answer, mapping rows, deciding a layout: a function
  with its inputs passed in. A decision is tested, never nudged in the view.
- **The database** is `migratedSqlite(migrations)` + `fakeDatabase(db)` from `@lmfaole/worker/testing` (and re-exported by
  `@lmfaole/web/testing`): an in-memory SQLite with the real migration files applied, translating the Postgres spelling a job
  writes, so a query that does not match the schema fails in the test.
- **fetch** is `fakeFetch([[test, answer], …])`: a call no route matches fails the test, and `calls` is what was asked for.
- **Security headers** are `testHeadersFile(new URL('../public/_headers', …), '/<base>/*')`.
- The shared conventions have their own tests: `scripts/conventions.test.ts` (every workspace), `packages/web/src/apps.test.ts` (every
  app), `packages/worker/src/conventions.test.ts`. When a check should hold for the next change too, it belongs in one of them.

## 6. Style, and what to write down

- **Comments are English and say why,** not what. The file-top comment says what the file is for and what it may not do; that is where
  this repository puts its reasoning, and it is worth writing well. Anything a person reads on screen is **Norwegian bokmål**
  (**designsystem-content**).
- **TypeScript:** the strictness of `packages/worker/tsconfig.base.json` for everything - a workspace may be stricter, never looser.
  Imports keep their `.ts` ending (node runs the sources as they are, no build). No `any`, no `@ts-ignore`, no `@ts-expect-error`:
  `oxlintrc.json` is the one lint for every workspace.
- **Format:** `.oxfmtrc.json` is the one format - no semicolons, width 160, double quotes, except `packages/web` and the Astro apps, which
  write single quotes. `npm run format` is a commit of its own, never mixed into a change.
- **Dependencies:** one range per dependency across the whole repository (`scripts/conventions.test.ts` checks it), nothing younger than
  seven days (`min-release-age=7`), and `packages/worker` has none at run time but the platform's own.
- **Secrets** are never committed, never printed, never written to a file. A Worker's secrets stay on the Worker; what the deploy needs is
  a repository secret. `apps/medier` lists every setting once in `src/lib/settings.ts`.
- **Document in the same commit:** a new rule in the workspace's `AGENTS.md`; a new app, Worker or script in the root `README.md`'s table
  and the workspace's own `README.md`; the why in the code comment; what changed in the commit message.

## 7. Before you say it is done

Run the workspace's own list from its `AGENTS.md` - normally:

```sh
npm test -w <workspace>
npm run typecheck -w <workspace>
npm run build -w <workspace>        # an app
npm run preview -w <workspace>      # the Worker as it runs; look at the page, phone width too
npx wrangler deploy --dry-run       # a Worker, from its directory
```

and before a push, at the root:

```sh
npm run check                       # lint, typecheck, every test, the design system's skills
```

A change in `packages/web` or `packages/worker` also runs the checks of every app or job that uses it. A change that touches
Cloudflare resources also runs `npm run cf:audit`. Anything a reader sees also runs **designsystem-review**. Then **lmfaole-review**.

## 8. Git

- **Everything is committed straight to `main` and pushed.** No feature branch, no pull request of our own, not for a large change
  either. A change too big for one commit is several commits on `main`, each of which builds and passes.
- Start with `git switch main && git pull --rebase`. Push with `git push origin main`; when it is refused, `git pull --rebase` and push
  again. **Never `--force`,** never rewrite what is pushed.
- A branch that turns up anyway, from a tool or a bot, is merged into `main` and deleted, here and on GitHub, in the same session.
- **The commit message is the record of the decision:** `<workspace or area>: <what changed, and why where it is not obvious>`, one line,
  in the language the rest of that area's history uses. It is the only place a reader later finds out why, so write it for them.
- The pre-push hook runs the design system's visual tests when a push changes what is drawn (`npm run hooks`, once per clone). A changed
  picture that is meant brings its new reference images in the same commit.
