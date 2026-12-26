# Schema baseline: the plan

The live project (`personal-inventory`) has 51+ applied migrations recorded in
`supabase_migrations.schema_migrations`; this repository holds only the newest
few files in `migrations/`. Replaying the repository on an empty project
therefore does not rebuild the database, and nothing may claim it does.

To close that, in order, with the database password / a Supabase access token
in hand (neither lives in this repository):

1. Dump the live schema only, excluding the site schemas owned by
   `packages/db/*/migrations-pg` and `apps/jobs/supabase/migrations`:
   `supabase db dump --db-url "$SUPABASE_DB_URL" -s public,private,auth,storage`
   (adjust the schema list to what the dump shows; never dump data here).
2. Save it as the first migration, timestamped before every existing file
   (`<earliest-1>_baseline.sql`), and delete nothing yet.
3. Prove it: `supabase start` locally (or a scratch project), apply baseline +
   the existing files, and diff `pg_dump --schema-only` against live.
   Only a clean diff counts.
4. Mark the baseline applied on live without running it
   (`supabase migration repair --status applied <version>`), so future
   `supabase db push` stays a no-op for it.
5. From then on every schema change is a migration file here first, applied
   from here; the SQL editor is for reading, not changing.

Until step 3 passes, schema changes keep being recorded by hand in the commit
that makes them, as they are now.
