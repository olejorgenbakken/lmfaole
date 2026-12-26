# @lmfaole/worker

What the jobs and the apps share: Postgres in Supabase behind a small `prepare`/`bind` interface, key/value state, fetch, a cron run's
helpers, `.env` files, reading JSON, the test fakes, and the tsconfig with the strictness of the whole repository. **Shipped as source**
(TypeScript, no build step), like `packages/web`, and used as a workspace (`"@lmfaole/worker": "*"`) by `apps/jobs`, by `packages/web`
(which hands the conventions, the JSON reader and the test fake on to the apps) and by the root's `scripts/`.

The name is the old one on purpose: it was what every Cloudflare Worker shared, and renaming the package in the same move that deletes
the Workers would churn every import in the apps and scripts for nothing. Rename it (to `@lmfaole/shared` or the like) once the apps
have left Cloudflare too and the deprecated files below are gone.

## What is in it

| Import | What |
| --- | --- |
| `@lmfaole/worker/db` | `database(schema)`: one schema of the Supabase project (`music`, `watching`, `gameplay`, `site`, `jobs`) as a `Database` (`prepare(sql).bind(…).all()/first()/run()`, `batch(…)` in one transaction), or `null` where `SUPABASE_DB_URL` is unset. SQL is Postgres with `?` placeholders, numbered for it here; the schema is the connection's `search_path`, so no statement qualifies a table. Also the types `Database`, `Statement`, `Row`, and `rowsWritten(results)`. This is the one implementation: `@lmfaole/web/db` should re-export it at merge rather than keep a second copy. |
| `@lmfaole/worker/state` | `stateStore(db)`: key/value rows in the schema's `state` table (`get`/`put`), where Cloudflare KV was — a job's cursor, a rotated refresh token. |
| `@lmfaole/worker/fetch` | The type `Fetch` (what a sync is given) and `jobFetch({ userAgent?, timeout?, retries?, backoff?, fetch?, sleep? })`: `fetch` with a User-Agent when the request has none, a timeout, and retries of a GET or HEAD on a network error, 429 or 5xx (doubling `backoff`, 500 ms; `Retry-After` under a minute wins). With no options it is `fetch` itself. |
| `@lmfaole/worker/scheduled` | `settle(jobs, message?)`: every part of a run goes to the end; each failure is logged and the run fails with all of them (`AggregateError`). `counted(fetch)`: the fetch, and `database(db)` for each schema, counting the calls a run makes (`count()`). |
| `@lmfaole/worker/cron` | `matches(cron, date)`: whether a five-field cron expression is due at a minute (UTC). Kept for the tests that hold `apps/jobs`' `vercel.json` schedules to the times they must fire at. |
| `@lmfaole/worker/env` | For a job's own scripts: `parseEnvFile(text)` (a `Map`; quotes and ` #` comments as dotenv), `readEnvFiles(files)` (a later file wins), `need(values, names)` (the named values, or the script ends saying which are missing), `print(...lines)` (what a script says, on standard output; `console.log` is not kept). |
| `@lmfaole/worker/json` | Reading what is `unknown` (a parsed file, an API's answer, a row's column) without `as`: `isFields`, `field`, `at`, `list`, `text`, `count`, and `hasShape(value, shape)` / `listOf(value, shape)` for an answer with many fields (`{ id: "number", name: "string?" }`; `Shaped<typeof SHAPE>` is its type). |
| `@lmfaole/worker/testing` | For `node --test`: `migratedSqlite(migrations, migrated?)` (a `node:sqlite` database with every `.sql` of a directory applied), `fakeDatabase(db)` (it behind `Database`'s interface, translating the Postgres spelling a job writes — `EXCLUDED`, `IS DISTINCT FROM`, casts, the JSON `NOT IN`, the year of an epoch — so a test runs the statement the job sends; `batch` is one transaction) and `fakeFetch(routes)` (answers from a table of tests and answers, and records its `Call`s). |
| `@lmfaole/worker/tsconfig.jobs.json` | The tsconfig a Vercel function extends: ES2024, `nodenext`, Node's types, its `api`, `src` and `scripts`. |
| `@lmfaole/worker/tsconfig.base.json` | The strictness every TypeScript project here shares (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, …): `tsconfig.jobs.json`, `@lmfaole/web/tsconfig.app.json` and the root's `tsconfig.base.json` extend it. It is here, not at the root, so a shared tsconfig can name it by package: Vite reads a tsconfig through the `node_modules` link, where `../../` is not the root. |

Deprecated, kept only while the Astro apps still run on Cloudflare and import them through `packages/web` and the root's scripts; each
goes with the last app's Worker:

| Import | What |
| --- | --- |
| `@lmfaole/worker/conventions` | The `wrangler.jsonc` rules (`ZONE`, `COMPATIBILITY_DATE`, `parseJsonc`, `allowedRoutes(base)`, `wranglerProblems(config, base)`, `workerProblems(config, name)`). |
| `@lmfaole/worker/d1` | `db.ts`'s types under the D1 name. |
| `@lmfaole/worker/tsconfig.worker.json` | The tsconfig a Worker extended; a job extends `tsconfig.jobs.json`. |
| `sqliteD1`, `workerFetch` | The old names of `fakeDatabase` and `jobFetch`. |

## A new job

A folder in `apps/jobs/src/<job>/` (the work, a test beside each file, `run.ts` wiring it to env and schemas), one line in
`apps/jobs/api/<job>.ts` (`cronHandler("<job>", run<Job>)`), its schedule in `apps/jobs/vercel.json` and `src/schedules.test.ts`, and
its env names in `apps/jobs/.env.example` and README. The jobs' README has the plan limit on sub-daily cron.

## Work on it

```sh
npm test             # node --test
npm run typecheck
```

A change here is checked by `jobs.yml`, `web.yml` and the apps' workflows (`packages/worker/**` in their paths).
