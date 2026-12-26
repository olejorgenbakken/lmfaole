# jobs

The scheduled jobs, as Vercel functions writing Supabase Postgres, called on schedule from GitHub Actions. They were four Cloudflare Workers (`workers/activity`,
`workers/catalog`, `workers/likes-sync` and the `workers/scheduler` that called them); the schedules are unchanged, so a cutover
changes where a job runs, not when. Plain functions, no Astro: Vercel's entry points are `api/<job>.ts` (one line each), the work is
`src/<job>/`, and what they share (the database, state, fetch, `settle`) is `@lmfaole/worker`.

| Job | When (UTC) | What |
| --- | --- | --- |
| `activity` | `0 */3 * * *` | Listens and loves from ListenBrainz/Last.fm into schema `music`, Steam/RetroAchievements into `gameplay`, Trakt and the Letterboxd diary into `watching` |
| `catalog` | `15 */6 * * *` | The owner's public GitHub (repos, PRs, issues, contribution calendar, CV project commits) into schema `site` |
| `likes-sync` | `0 5 * * 1` | Spotify's new liked songs loved on Last.fm; cursor and rotated refresh token in schema `jobs`, table `state` |

Each handler is a GET that requires `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends it where the project has that env var;
without the var the handlers refuse everyone) and answers JSON: `{ job, ok, ms, result }`, or 500 with the error, which is what
Vercel's cron log shows as a failure. A run's parts all run to the end even where one fails (`settle` in `@lmfaole/worker/scheduled`).

## The Vercel plan decides the schedules

**Vercel Hobby cron jobs run at most once a day**, and a deployment whose `vercel.json` asks for more is refused. The schedules above
(every 3 and 6 hours) therefore need **Vercel Pro**, or a different caller:

- **Pro:** deploy as is. `maxDuration` in `vercel.json` is 60 (Hobby's ceiling); raise it (300 is plenty) if a run ever times out.
- **Hobby (the account's plan, decided 2026-12-26):** `.github/workflows/jobs-cron.yml` calls the functions on the same schedules
  (`curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://lmfaole-jobs.vercel.app/api/activity` and likewise), with `CRON_SECRET`
  as a repository secret holding the same value as this project's `CRON_SECRET` env var, and no `crons` block in `vercel.json`, so
  the deployment is accepted. GitHub's schedules can start minutes late and are paused in a fork; the jobs are idempotent and
  cursor-based, so a late or skipped run only delays the next one.

Moving to Pro later is putting the `crons` block back in `vercel.json` and deleting the workflow; the handlers do not change.

## Environment

Names only in `.env.example`; values are the Vercel project's environment variables. A missing one fails the run at once, naming it.

| Name | For | What |
| --- | --- | --- |
| `CRON_SECRET` | all | The bearer secret Vercel Cron sends; generate a long random value |
| `SUPABASE_DB_URL` | all | Supabase Postgres through the **transaction pooler** (port 6543). One URL reaches every schema; `database(schema)` in `@lmfaole/worker/db` sets the connection's `search_path` |
| `LASTFM_API_KEY` | activity, likes-sync | Last.fm API key (activity reads loves with it; likes-sync also needs the two below) |
| `TRAKT_CLIENT_ID` | activity | Trakt client id (the profile is public; only this is needed) |
| `STEAM_API_KEY`, `STEAM_ID` | activity | Steam Web API key and the owner's SteamID64 |
| `RA_USER`, `RA_API_KEY` | activity | RetroAchievements user and API key |
| `GITHUB_TOKEN` | catalog | Optional but recommended: fine-grained, public repositories read-only, no other permissions. Without it the contribution calendar is skipped |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REFRESH_TOKEN` | likes-sync | Spotify app and the refresh token from `npm run auth`; where Spotify rotates it, the new one is stored in `jobs.state` and wins over this var |
| `LASTFM_API_SECRET`, `LASTFM_SESSION_KEY` | likes-sync | Last.fm secret and the session key from `npm run auth` |

Optional overrides, with the values in code as defaults: `LISTENBRAINZ_USER`, `LASTFM_USER`, `TRAKT_USER`, `LETTERBOXD_USER`,
`GITHUB_USER`, `GITHUB_FIRST_YEAR`.

## The data

- Schemas `music`, `watching`, `gameplay` and `site` are the D1 databases of the same names, converted to Postgres (the conversion
  and the data import are the foundation work; the D1 migrations the activity tests still read are in `src/activity/migrations/`,
  and `site`'s in `packages/db/`). The jobs' SQL is Postgres: `ON CONFLICT … DO UPDATE SET … = EXCLUDED.…`, `IS DISTINCT FROM`
  where a changed row is rewritten and an unchanged one is not, `jsonb_array_elements_text(?::jsonb)` for the `NOT IN` deletes.
- Two things the converted schemas must keep for that SQL to mean what it meant in D1: `music.listens` and `music.loves` keyed
  case-insensitively on `(artist, track)` (D1 had `COLLATE NOCASE`; in Postgres that is `citext` columns, so
  `ON CONFLICT (listened_at, artist, track)` still infers the key), and epoch seconds/counts as integers (bigint is read back as a
  number by `@lmfaole/worker/db`; the flag columns the dumps made boolean — `baseline`/`hardcore`/`rewatch`/`liked` — are bound as booleans, the rest stay 0/1).
- Schema `jobs` is new and this app's: `supabase/migrations/20261226120000_jobs_state.sql` makes `jobs.state` (key/value, RLS on
  with no policy, since a refresh token lives there and only the jobs' own connection should reach it).
- The activity Worker's read-only API (`/music/stats` and friends on workers.dev) is kept as a library in `src/activity/api.ts`,
  with its tests, but nothing routes it: the apps read the schemas themselves. If something outside still reads that address, it
  needs a route before the Worker is deleted at cutover.
- Backups were `.github/workflows/d1-backup.yml` (D1 exports to R2). That workflow is untouched here and stops meaning anything
  once D1 is gone; Supabase backups (or an export to Supabase Storage) replace it at cutover.

## By hand

```sh
npm test                 # node --test: every sync against a fake database and fake fetch, the handlers, the schedules
npm run typecheck
npm run auth -- <env files> [--only spotify|lastfm]   # likes-sync sign-in once; writes .sync.env (not committed)
npm run backfill:likes -- <env files>                 # love every liked song once; env files also carry SUPABASE_DB_URL
SUPABASE_DB_URL=… npm run backfill:activity -- --max 80000
SUPABASE_DB_URL=… npm run undated -- <source> <page.json…>
```

A job by hand against a deployment: `curl -H "Authorization: Bearer $CRON_SECRET" https://<jobs project>/api/catalog`.

## Cutover

1. The Supabase schemas exist and hold the data (`music`, `watching`, `gameplay`, `site` imported from D1; `jobs` from the
   migration above), and the apps read them.
2. Copy likes-sync's KV state into `jobs.state` (`cursor` and, where present, `spotify_refresh_token`), so the first run neither
   re-loves the library nor uses a stale refresh token. If the cursor cannot be copied, the first run only sets it (nothing is
   loved) and `npm run backfill:likes` covers the gap.
3. Create the Vercel project with root directory `apps/jobs`, set every env var above, and decide the plan question (Pro cron as
   in `vercel.json`, or Hobby plus the GitHub Actions caller). Deploy, then call each `/api/<job>` by hand once, read the logs, and check the rows landed in the job's schema (not `public`):
   that is what proves the pooler honoured the connection's `search_path`; if it did not, use the session pooler or direct URL.
4. Only then stop the Cloudflare side: delete the `scheduler` Worker first (so nothing calls the others), then `activity`,
   `catalog` and `likes-sync`, their KV namespace and the D1 databases, once a few runs on Vercel have written what the Workers
   would have. Until that point both sides can run: the writes are upserts keyed on the data itself, so a double run is harmless
   except likes-sync loving a song twice, which Last.fm ignores.
