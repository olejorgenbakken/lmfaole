# lmfaole

lmfaole's apps, jobs and design system in one repository. Every app is its own Vercel project, the scheduled jobs are Vercel Cron functions
in `apps/jobs`, and the data lives in one Supabase project (below). The code has moved; production still answers from Cloudflare until the
cutover checklist at the end is done, app by app.

| Path | What | Address |
| --- | --- | --- |
| `packages/designsystem` | The design system: theme, building blocks, components (React 19, Tailwind 4, shipped as source), and Storybook as the workbench the components are built and tested in, run locally | – |
| `packages/web` | What every Astro app shares (`@lmfaole/web`): Astro config with the Vercel adapter, security headers, CDN page cache, Supabase reading, document, 404, tsconfig | – |
| `packages/worker` | What the jobs and apps share (`@lmfaole/worker`, the name kept from the Workers): Postgres in Supabase behind `prepare`/`bind`, key/value state, fetch, a cron run's helpers, the strict tsconfig, the test fakes | – |
| `packages/db` | The Supabase schemas more than one app or job uses, as Postgres migrations (`<schema>/migrations-pg`); the D1 migrations they were converted from stay until cutover is verified | – |
| `apps/forside` | The front page and `/kilder` and `/ordliste` (Astro on Vercel; owns `lmfaole.party/*` at cutover and proxies the sibling apps by rewrites) | lmfaole.party |
| `apps/cv` | The CV (Astro on Vercel, reads the `site` schema) | lmfaole.party/cv |
| `apps/design` | The design system's documentation: its guides, its tokens and a page for every component, built from the design system itself (Astro on Vercel) | lmfaole.party/design |
| `apps/festivaler` | Natur- og utendørsfestivaler i Norge i 2027, med datoer og priser fra Supabase (Astro on Vercel; the catalogue is its own Supabase project, copied in at build time) | lmfaole.party/festivaler |
| `apps/inventory` | Privat oversikt over kontoer, abonnementer, spill og strømmetjenester (React på Vercel, data og innlogging i Supabase; ikke flyttet over ennå, se appens README) | lmfaole.party/inventory |
| `apps/jobb` | What I did on GitHub: the pull requests and issues I opened, a year at a time, each linking out to GitHub (Astro on Vercel, reads the `site` schema) | lmfaole.party/jobb |
| `apps/medier` | What I listen to, watch and play, in one stream that links out to each service (Astro on Vercel, reads the `music`/`watching`/`gameplay` schemas) | lmfaole.party/medier |
| `apps/presentasjoner` | My talks, slide by slide with notes, and each as PDF from Supabase Storage (Astro on Vercel; the content is `content/*/presentasjon.json`) | lmfaole.party/presentasjoner |
| `apps/jobs` | The scheduled jobs on Vercel Cron: activity (ListenBrainz, Last.fm, Trakt, Letterboxd, Steam, RetroAchievements into Supabase), catalog (public GitHub into `site`), likes-sync (Spotify likes → Last.fm loves) | cron |

Each was a repository of its own (`lmfaole/designsystem`, `lmfaole.party`, `medier`, `podkast`, `startside`, `services`, `personal-inventory`); those are archived
or stay until cutover, and their history stays there. This repository starts from their state on 2026-11-25 (without the podcast player `podkast`, which was dropped;
the start page `startside` was deleted later, and `lmfaole.party/start` sends on to `/jobb/`).
`apps/forside` and `apps/cv` came later from the old private monorepo (its `apps/forside` and `apps/work`).

## Work on it

```sh
npm install                          # every workspace, one lockfile
npm run check                        # what CI checks, for every workspace: format, lint, typecheck, test, skills:check
npm run typecheck && npm test        # every workspace that has them (and the root's scripts/)
npm run lint                         # oxlint --type-aware over everything, one config (oxlintrc.json)
npm run format:check                 # oxfmt, one config (.oxfmtrc.json); `npm run format` writes it
npm run hooks                        # once per clone: the design system's visual test before a push
npm run build -w apps/medier         # one workspace: -w <path>
npm run new-app -- <name> --description "…"   # a new Astro app at lmfaole.party/<name>: its vercel.json, workflow, row above and a placeholder rewrite in apps/forside
```

The apps use the design system as a workspace (`"@lmfaole/designsystem": "*"`), so a change to it is checked against the apps in the
same commit. The Astro apps share their setup through `packages/web` (`"@lmfaole/web": "*"`) the same way; `npm run new-app` makes one
from it. Each app keeps its own `package.json`, `vercel.json` and README, and is its own Vercel project with root directory `apps/<name>`
(inventory's project root is the repository root; see its README). Deploying is Vercel's Git integration on a push to `main`; CI here only
builds and tests (below). Data an app reads is in Supabase: `SUPABASE_DB_URL` in the Vercel project's environment (`.env.example`), read
only, through `@lmfaole/web/db`; the jobs write it.

## Shared setup

What every workspace shares lives in one place, and `scripts/conventions.test.ts` (in `npm test`) fails when one leaves it:

- **TypeScript:** one strictness, `packages/worker/tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, …;
  `tsconfig.base.json` here is the same). A job extends `@lmfaole/worker/tsconfig.jobs.json`, an Astro app `@lmfaole/web/tsconfig.app.json`;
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
  and the tests' stand-ins.
- **Format:** oxfmt, `.oxfmtrc.json` here: the code as it is mostly written (no semicolons, double quotes, single in `packages/web` and the
  Astro apps, width 160). `.editorconfig` says the same to an editor.
- **Packages:** `@lmfaole/designsystem` (what a page is made of), `@lmfaole/web` (an Astro app's setup), `@lmfaole/worker` (what the jobs
  and apps share: the database, state, fetch, the tsconfig).
- **Versions:** a dependency used by more than one workspace has the same range in each.
- **CI:** an Astro app is built and tested by `astro-app.yml`, inventory and the jobs by their own workflows; none of them deploys.

## Skills

The rules above are also written as **Claude Code skills**, so a session that works here follows them without being reminded. The
repository's own are `.claude/skills/`; they run in the order the work does:

| Skill | For |
| --- | --- |
| `lmfaole-design` | Before any code: read what is there, ask until the goal is unambiguous, write the spec. Which workspace, what is shared, where data lives, addresses, sources, schedules, limits, and what is deliberately not built |
| `lmfaole-implement` | Building it: the shared packages an app and a job are made of, reading Supabase with a fallback, migrations, the pure-function-and-test style, comments and language, dependencies and secrets, the checks, committing to `main` |
| `lmfaole-taste` | Whenever a person reads or looks at it: the core values against AI slop - built from the job, subtraction first, a floor that never ships, reference before invention, one design system, editorial diagrams, verified in a browser |
| `lmfaole-review` | Before the push: what the machine checks, then the checklist it cannot - where the change went, what was stored, addresses, secrets, tests, and whether the documents and the commit message were kept in step |

Anything a person reads or looks at follows the design system's skills as well (`packages/designsystem/.claude/skills/`, installed into
each app by `npm run skills` there and checked by `npm run skills:check` in CI; the table is in that package's README).
`scripts/skills.test.ts` (in `npm run check`) fails when a skill's header is wrong or it names a file, an npm script or a sibling skill
that is gone.

## CI

One workflow per app in `.github/workflows/`, run only when its path (or the design system, or the lockfile) changes, and none of them
deploys: Vercel's Git integration deploys each app's project on a push to `main`. The Astro apps' workflows are callers of `astro-app.yml`
(test, typecheck, skills, build) and run on a change to `packages/web` too; `web.yml` checks that package itself and `npm run new-app`.
`inventory.yml` and `jobs.yml` test, type-check and build/lint their apps the same way. `check.yml` runs on every push: format, lint, and
the root scripts' types and tests (with the conventions), plus `packages/worker`'s own. `supabase-backup.yml` is manual only: a `pg_dump`
of the shared project as a workflow artifact, needing the `SUPABASE_DB_URL` repository secret (its header says how; no secret lives here).

## Vercel and Supabase

Decided 2026-12-26, and the code is there: everything that ran on Cloudflare Workers now runs on Vercel, and the data that was in D1, R2
and KV is in Supabase. What is left is the cutover below: creating the projects, moving the data, and pointing the addresses at them.
Until an app's address moves, production keeps answering from Cloudflare and nothing here changes DNS or a route.

**One Supabase project** (the free-tier project the inventory already uses) holds everything, one schema per former D1 database:
`site`, `music`, `watching` and `gameplay` for the apps and jobs, `jobs` for the jobs' small state, and the inventory in `public` (with its
own private schemas). Row-level security is on with no policies on the site schemas: only the server-side connection (`SUPABASE_DB_URL`
through the transaction pooler) reads or writes them, never a browser key. Files that were in R2 are in Supabase Storage
(`apps/presentasjoner`'s PDFs). The one exception is `apps/festivaler`'s catalogue, which keeps its own Supabase project and is copied
into the build.

The free tier's limits are the ones to watch:

- **500 MB of database** for the whole project, inventory included. The listens history is the big table; narrow tables and nothing
  stored that a source can give again is what keeps it inside. Approaching the limit is when a second project (splitting the inventory
  from the site schemas) or Pro is decided — before it is hit, not after.
- **Pausing after inactivity:** a free project pauses after about a week without activity and must be restored by hand. The jobs write
  every few hours, so as long as they run the project stays awake; if the jobs stop, that clock starts.
- **No automatic backups** on the free tier: `supabase-backup.yml` (manual, above) is the copy outside Supabase. Wanting daily backups
  or point-in-time recovery is a Pro reason on its own.
- **Cron:** sub-daily Vercel Cron needs Pro and the account is Hobby, so the jobs are called from GitHub Actions
  (`.github/workflows/jobs-cron.yml`, same schedules, repository secret `CRON_SECRET`); `apps/jobs/vercel.json` carries no `crons`,
  because a deployment asking for sub-daily crons is refused on Hobby. Moving to Pro later is putting the `crons` block back and
  deleting the workflow.

### Cutover checklist

In order; each app's own README has its details, and an address moves only after its app reads its data correctly on a Vercel preview.

- [x] Supabase: Postgres migrations applied to the shared project 2026-12-26 (`site`, `music`, `watching`, `gameplay`, `jobs`; RLS on, deny-all).
- [ ] Supabase: import the data — `site` with `scripts/import-site.ts`, `music`/`watching`/`gameplay` with `scripts/import-d1-postgres.ts`
      (both headers and `packages/db/README.md` say how); check row counts against D1. Dumps taken 2026-12-26: `site` 480 rows
      (github_repos 4, github_items 476, the rest empty in D1) and `gameplay` 224, both converted and ready to run; `watching` only
      letterboxd 14 + state 3 (`watches` 3,141 still in D1); `music` not dumped yet (listens 150,971). R2 `listens-archive` holds
      2026-12-20 backups of all four. The last import run belongs immediately before the routes move, with the old writers frozen.
- [ ] Supabase Storage: private `presentasjoner` bucket created 2026-12-26; the PDFs still to upload (`apps/presentasjoner/README.md`).
      The medier Firewall rate-limit rule is set on its Vercel project (2026-12-26).
- [x] Vercel: a project per app created 2026-12-26 (`lmfaole-<app>`, root directory `apps/<name>`; inventory's is the repository root),
      Git integration on, region Stockholm, Ignored Build Step Automatic. Environment set 2026-12-26: `SUPABASE_DB_URL` on cv, forside,
      jobb, medier and jobs (after a database-password reset), `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` on presentasjoner,
      `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` on inventory. Still to set: `CF_BEACON_TOKEN` on medier and the jobs'
      secrets from `apps/jobs/.env.example`; `CRON_SECRET` must match the repository secret. design and festivaler need none.
- [x] Jobs' schedules on Hobby: `.github/workflows/jobs-cron.yml` calls activity (3h), catalog (6h) and likes-sync (Mon) — repository secret `CRON_SECRET` set 2026-12-26;
      the lmfaole-jobs project's `CRON_SECRET` env var must hold the same value.
- [x] `apps/forside/vercel.json`: destinations are the real `lmfaole-<app>.vercel.app` addresses. Still to check at cutover: forside's
      `/(.*)` headers scoped so they do not land on proxied answers (its README).
- [ ] Inventory: Supabase Auth redirect URLs for `lmfaole.party/inventory` and the Vercel preview added 2026-12-26; login still to verify at the new address (its README).
- [ ] DNS: `lmfaole.party` pointed at the forside project; every path (`/`, `/cv`, `/jobb`, `/design`, `/festivaler`, `/medier`,
      `/presentasjoner`, `/inventory`) verified, and the jobs' cron runs seen succeeding.
- [ ] Retire Cloudflare: the Workers, D1 databases, R2 buckets and KV namespaces deleted, the `CLOUDFLARE_*` repository secrets removed,
      and `packages/db/wrangler.jsonc` with the D1 migrations deleted from here. The old repositories archived.
