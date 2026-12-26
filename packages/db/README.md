# db

The schemas more than one app or job uses. Not a workspace (no `package.json`): just migrations — D1's under `site/migrations`, Supabase Postgres' under `<schema>/migrations-pg` — and a `wrangler.jsonc` to apply the D1 ones with.

- **`site`:** what lmfaole.party and lmfaole.party/cv show: the CV, the glossary, page previews and GitHub activity.

It was filled once from the old monorepo's data dump by `scripts/import-dump.ts` (see its header). Since then `workers/catalog` keeps the owner's own data from other accounts up to date: `github_repos`, `github_items`, `github_days` and `github_project_commits` in `site`. It binds the database with the same id and `migrations_dir` pointing here. `apps/cv` (the CV and its projects' commits) and `apps/forside` (the name and role on the front page) bind `site` the same way as `SITE`, only to read it; while it has no CV they show their checked-in words. `apps/jobb` binds it the same way, to read `github_items` a year at a time. The `music`, `watching` and `gameplay` databases belonged to `workers/activity` (their D1 migrations are still there, as the record of
what the data was); their Postgres conversions are here, below. `library` (books and board games, and the Hardcover sync into it) is gone; its last weekly copies stay in R2 under `backup/library/`.

```sh
npx wrangler d1 create site   # then put the id in wrangler.jsonc and workers/catalog/wrangler.jsonc
npx wrangler d1 migrations apply site --remote -c packages/db/wrangler.jsonc
```

## music, watching, gameplay in Postgres

`{music,watching,gameplay}/migrations-pg/*.sql` are the activity Worker's D1 migrations (`workers/activity/migrations/`) converted for
Supabase Postgres, one file per D1 file, schema-qualified, idempotent on a fresh schema, row-level security deny-all on every table
(no policy: `anon` and `authenticated` are refused, the server's service-role key bypasses RLS). Types: epoch seconds `bigint`, 0/1 flags
`boolean`, a stored day `date`, `REAL` `double precision`, `COLLATE NOCASE` keys a unique index on `lower(...)` beside the primary key,
and `raw` stays `text` (Trakt's JSON, Letterboxd's XML). `apps/medier` reads these schemas; the activity job writes them when it moves.

Cutover, per schema, in this order (production keeps answering from D1 until the app's route moves):

```sh
# 1. Apply the migrations: Supabase dashboard → SQL editor, each file in filename order
#    (packages/db/music/migrations-pg/0001_init.sql, then 0002_dump_history.sql; likewise watching, gameplay).
#    Or with psql:  psql "$DATABASE_URL" -f packages/db/music/migrations-pg/0001_init.sql  (and so on)

# 2. Export D1 and convert (scripts/import-d1-postgres.ts; its header is the whole story):
npx wrangler d1 export music --remote --output music.sql
node scripts/import-d1-postgres.ts music music.sql --out music-pg.sql
#    likewise watching and gameplay. The counts are printed; check them against D1 before going on.

# 3. Import: run music-pg.sql in the SQL editor, or psql "$DATABASE_URL" -f music-pg.sql.
#    Idempotent (on conflict do nothing): a re-run adds nothing, and does not update a row that changed since.
#    Freeze the writer first, or re-export and use --replace for a clean re-import (it truncates first).

# 4. Verify: row counts per table in Supabase against the counts from step 2, then the app on a Vercel preview
#    (apps/medier/README.md, «Set up once (cutover)») before any route moves.
```

No script here holds credentials or creates resources: the SQL editor/psql step is the owner's, with the project's own connection.
