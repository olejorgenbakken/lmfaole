# lmfaole

lmfaole's apps, jobs and design system in one repository, moving from Cloudflare to Vercel and Supabase (below). The scheduled jobs are Vercel Cron functions writing Supabase; the Astro apps still run on Cloudflare until each is migrated. The festival catalogue is maintained in a separate Supabase project and copied into the Worker build.

| Path | What | Address |
| --- | --- | --- |
| `packages/designsystem` | The design system: theme, building blocks, components (React 19, Tailwind 4, shipped as source), and Storybook as the workbench the components are built and tested in, run locally | – |
| `packages/web` | What every Astro app shares (`@lmfaole/web`): Astro config, security headers, CDN page cache, Supabase reading, document, 404, tsconfig | – |
| `packages/worker` | What every Worker shares (`@lmfaole/worker`): the conventions of a `wrangler.jsonc`, the D1 types, fetch, the cron's helpers, the strict tsconfig, the D1 stand-in for tests | – |
| `packages/web` | What every Astro app shares (`@lmfaole/web`): Astro config, security headers, edge page cache, D1 reading, document, 404, tsconfig | – |
| `packages/worker` | What the jobs and apps share (`@lmfaole/worker`, name kept until the apps leave Cloudflare): Postgres in Supabase behind `prepare`/`bind`, key/value state, fetch, a cron run's helpers, the strict tsconfig, the test fakes; the `wrangler.jsonc` conventions are deprecated there | – |
| `apps/cv` | The CV, from a checked-in snapshot (Astro on Workers, the Worker `work`) | lmfaole.party/cv |
| `apps/design` | The design system's documentation: its guides, its tokens and a page for every component, built from the design system itself (Astro on Vercel) | lmfaole.party/design |
| `apps/festivaler` | Natur- og utendørsfestivaler i Norge i 2027, med datoer og priser fra Supabase (Astro on Vercel) | lmfaole.party/festivaler |
| `apps/forside` | The front page and `/kilder` (Astro on Workers) | lmfaole.party |
| `apps/inventory` | Privat oversikt over kontoer, abonnementer, spill og strømmetjenester (React på Vercel, data og innlogging i Supabase; ikke flyttet over ennå, se appens README) | lmfaole.party/inventory |
| `apps/jobb` | What I did on GitHub: the pull requests and issues I opened, a year at a time, each linking out to GitHub (Astro on Workers, D1 `site`) | lmfaole.party/jobb |
| `apps/medier` | What I listen to, watch and play, in one stream that links out to each service (Astro on Vercel, reads the Supabase schemas `music`/`watching`/`gameplay` only) | lmfaole.party/medier |
| `apps/presentasjoner` | My talks, slide by slide with notes, and each as PDF from Supabase Storage (Astro on Vercel; the content is `content/*/presentasjon.json`) | lmfaole.party/presentasjoner |
| `workers/activity` | Listens, plays and viewings from ListenBrainz, Last.fm, Trakt, Letterboxd, Steam and RetroAchievements into D1, weekly backup to R2 | cron |
| `workers/catalog` | Public GitHub (repos, PRs, issues, contribution calendar) into D1 `site` | cron |
| `workers/likes-sync` | Spotify likes → Last.fm loves | cron |
| `workers/scheduler` | The account's one Cron Trigger (every quarter hour): calls `scheduled` on the Workers above whose job is due (`src/jobs.ts`) | cron |
| `apps/medier` | What I listen to, watch and play, in one stream that links out to each service (Astro on Workers, reads D1 only) | lmfaole.party/medier |
| `apps/presentasjoner` | My talks, slide by slide with notes, and each as PDF from R2 (Astro on Workers; the content is `content/*/presentasjon.json`) | lmfaole.party/presentasjoner |
| `apps/jobs` | The scheduled jobs on Vercel Cron: activity (ListenBrainz, Last.fm, Trakt, Letterboxd, Steam, RetroAchievements into Supabase), catalog (public GitHub into `site`), likes-sync (Spotify likes → Last.fm loves) | cron |

Each was a repository of its own (`lmfaole/designsystem`, `lmfaole.party`, `medier`, `podkast`, `startside`, `services`); those are archived,
and their history stays there. This repository starts from their state on 2026-11-25 (without the podcast player `podkast`, which was dropped;
the start page `startside` was deleted later, and `lmfaole.party/start` sends on to `/jobb/`).
`apps/forside` and `apps/cv` came later from the old private monorepo (its `apps/forside` and `apps/work`).

## Work on it

```sh
npm install                          # every workspace, one lockfile
npm run check                        # what CI checks, for every workspace: lint, typecheck, test, skills:check
npm run typecheck && npm test        # every workspace that has them (and the root's scripts/)
npm run lint                         # oxlint --type-aware over everything, one config (oxlintrc.json)
npm run format:check                 # oxfmt, one config (.oxfmtrc.json); `npm run format` writes it
npm run hooks                        # once per clone: the design system's visual test before a push
npm run build -w apps/medier         # one workspace: -w <path>
npm run cf:audit                     # every Cloudflare resource has a wrangler.jsonc here, or is in scripts/cf-audit.allow.json (--json)
npm run new-app -- <name> --description "…"   # a new Astro app at lmfaole.party/<name>, with its Worker, workflow and row above
npm run rollout -- --list            # the rollout (D1, import, R2, catalog, scheduler) step by step, skipping what is done (--dry-run, --from, --only, --yes)
```

The apps use the design system as a workspace (`"@lmfaole/designsystem": "*"`), so a change to it is checked against the apps in the
same commit. The Astro apps share their setup through `packages/web` (`"@lmfaole/web": "*"`) the same way; `npm run new-app` makes one
from it. Each app and worker keeps its own `package.json`, `wrangler.jsonc` and README.

## Shared setup

What every workspace shares lives in one place, and `scripts/conventions.test.ts` (in `npm test`) fails when one leaves it:

- **TypeScript:** one strictness, `packages/worker/tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, …;
  `tsconfig.base.json` here is the same). A Worker extends `@lmfaole/worker/tsconfig.worker.json`, an Astro app `@lmfaole/web/tsconfig.app.json`;
  both extend it. A workspace may be stricter, never looser.
- **Lint:** oxlint, `oxlintrc.json` here, for every workspace (the design system's extends it with its house rules): `correctness`,
  `suspicious` and `pedantic` whole, the house rules (no `as`, no `!`, no `console.log`: a script prints with `print`), and limits on
  how hard a function is to read. The `pedantic` rules that are style this repository does not keep (`sort-vars`, `require-unicode-regexp`,
  `require-await`, line counts, inline comments, negated conditions, `dataset` and `querySelector` over `getAttribute` and
  `getElementById`, …) are off there, each with its reason. It runs `--type-aware` (oxlint-tsgolint reads each workspace's tsconfig), so
  floating promises, `any` leaking out of `JSON.parse`, a `void` callback given a value and numbers sorted as strings are errors. The
  type-aware rules that fight the code are off with their reasons: `prefer-readonly-parameter-types` (it wants `readonly` on every field of
  every options object and binding), `strict-boolean-expressions` and `||` over `??` on a string or number (an empty string and 0 are missing on
  purpose), `require-await` as above, `consistent-return`, `no-confusing-void-expression`, `no-base-to-string`, `restrict-template-expressions`
  and `no-misused-spread`. The `no-unsafe-*` rules are off for plain JavaScript (.mjs, the service worker), the scripts (which may use `any`)
  and the tests' stand-ins. A Worker's CI lints it, type-aware too, before it deploys.
- **Format:** oxfmt, `.oxfmtrc.json` here: the code as it is mostly written (no semicolons, double quotes, single in `packages/web` and the
  Astro apps, width 160). Not run over the repository yet; `npm run format` is one commit of its own. `.editorconfig` says the same to an editor.
- **Packages:** `@lmfaole/designsystem` (what a page is made of), `@lmfaole/web` (an Astro app's setup), `@lmfaole/worker` (a Worker's: the
  conventions of every `wrangler.jsonc`, apps' too, are there, and `@lmfaole/web` hands them on).
- **Versions:** a dependency used by more than one workspace has the same range in each.
- **CI:** an app is built and deployed by `astro-app.yml`, a Worker by `worker.yml` (below).

## Skills

The rules above are also written as **Claude Code skills**, so a session that works here follows them without being reminded. The
repository's own are `.claude/skills/`; they run in the order the work does:

| Skill | For |
| --- | --- |
| `lmfaole-design` | Before any code: read what is there, ask until the goal is unambiguous, write the spec. Which workspace, what is shared, where data lives, addresses, sources, schedules, limits, and what is deliberately not built |
| `lmfaole-implement` | Building it: the shared packages an app and a Worker are made of, reading D1 with a fallback, migrations, the pure-function-and-test style, comments and language, dependencies and secrets, the checks, committing to `main` |
| `lmfaole-review` | Before the push: what the machine checks, then the checklist it cannot - where the change went, what was stored, addresses, secrets, tests, and whether the documents and the commit message were kept in step |

Anything a person reads or looks at follows the design system's skills as well (`packages/designsystem/.claude/skills/`, installed into
each app by `npm run skills` there and checked by `npm run skills:check` in CI; the table is in that package's README).
`scripts/skills.test.ts` (in `npm run check`) fails when a skill's header is wrong or it names a file, an npm script or a sibling skill
that is gone.

## CI

One workflow per app in `.github/workflows/`, run only when its path (or the design system, or the lockfile) changes. The apps' are
callers of `astro-app.yml` (test, typecheck, skills, build, deploy; `WORKER_SECRETS` for an app with keys to upload, which none has now), and run on a
change to `packages/web` too;
`web.yml` checks the package itself. The workers' (`activity.yml`, `catalog.yml`, `likes-sync.yml`, `scheduler.yml`) are callers of
`worker.yml` (test, typecheck, lint, bundle, deploy with the worker's own `npm run deploy`: its D1 migrations, then the Worker), and run on a change
to `packages/worker` too. A push to `main` deploys what changed when the repository has `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (the
token also needs D1 edit for the migrations); a Worker's secrets stay on it. `check.yml` runs on every push: `npm run lint`, and the root scripts'
types and tests (with the conventions). `cf-audit.yml` runs `npm run cf:audit` every Monday (and on demand) with the API token, which
also reads DNS, Access and AI Gateway; a failing run is GitHub's e-mail to the owner.

## Moving to Vercel and Supabase

Decided 2026-12-26: everything moves from Cloudflare to Vercel, and data moves to Supabase. `apps/inventory` is the first app on the target setup (Vercel, Supabase data and login, `lmfaole.party/inventory`). The rest still run on Cloudflare until each is migrated and verified; DNS and production routes change per app at cutover, never before.

What has to move, by coupling:

| Piece | Cloudflare today | Target |
| --- | --- | --- |
| `apps/cv`, `apps/forside`, `apps/jobb` | Astro on Workers, read D1 `site` | Astro on Vercel, read Supabase Postgres |
| `apps/medier` | Astro on Workers, read D1 `music`/`watching`/`gameplay` | Astro on Vercel, read Supabase Postgres |
| `apps/presentasjoner` | Astro on Workers, PDFs in R2 `presentasjoner` | Astro on Vercel, files in Supabase Storage |
| `apps/design`, `apps/festivaler` | Astro on Workers (festivaler already reads Supabase) | Astro on Vercel |
| `workers/activity`, `workers/catalog` | Cron Workers writing D1, backups to R2 | Vercel Cron + functions writing Supabase; backups to Supabase Storage |
| `workers/likes-sync` | Cron Worker, state in KV | Vercel Cron + function, state in Supabase |
| `workers/scheduler` | The one Cron Trigger calling the others | Vercel Cron Jobs, one per schedule |
| `packages/web`, `packages/worker` | Shared Astro/Worker setup, wrangler conventions | Shared Vercel setup; wrangler conventions retire with the last Worker |
| `packages/db` | D1 migrations for `site`; Postgres migrations for `music`/`watching`/`gameplay` (`migrations-pg`) | Postgres migrations in Supabase |
| `workers/activity`, `workers/catalog` | Cron Workers writing D1, backups to R2 | Done in code: `apps/jobs` on Vercel Cron writing Supabase; backups to Supabase Storage still to do at cutover |
| `workers/likes-sync` | Cron Worker, state in KV | Done in code: `apps/jobs`, state in the `jobs` schema |
| `workers/scheduler` | The one Cron Trigger calling the others | Done in code: Vercel Cron Jobs in `apps/jobs/vercel.json`, one per schedule (sub-daily needs Pro, or the GitHub Actions caller in the jobs' README) |
| `packages/web`, `packages/worker` | Shared Astro/Worker setup, wrangler conventions | Shared Vercel setup; `packages/worker` now holds the jobs' Postgres/state/fetch, its wrangler conventions deprecated until the last app moves |
| `packages/db` | D1 migrations for `site` | Postgres migrations in Supabase |

Open questions before data moves: the existing Supabase project is free tier and holds the personal inventory; whether the site data fits there in its own schemas or needs a second project (and what that costs) is decided before the first D1 export. D1 exports are SQLite dumps; schemas convert to Postgres, data imports once per database, and the app reads Supabase before its route moves.
