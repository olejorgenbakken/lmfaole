# Schema baseline: the plan

The live project (`personal-inventory`) currently has 67 applied migrations recorded in
`supabase_migrations.schema_migrations`; this repository holds only 2 migration files in
`apps/inventory/supabase/migrations/`. Replaying the repository on an empty project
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

## Structured-data audit (2026-12-26)

The live application schemas were inspected for generic field names and JSON/text
catch-all columns. No production DDL or data was changed during this audit because
the migration baseline above is incomplete.

Prioritized candidates for the first schema migrations after the baseline is proven:

- `public.achievement_definitions.metadata`: six stable keys (`author`,
  `badge_name`, `date_created`, `date_modified`, `default_value`,
  `true_ratio`). Promote each to a typed column after validating all stored
  value types and ranges.
- `public.books.metadata`: eight stable keys for Goodreads/Hardcover identifiers,
  reading status and import provenance. Promote searchable identifiers/status
  to columns; keep provider response snapshots only in a separately named raw
  ingestion table if they are still needed.
- `public.youtube_channels.metadata`: counters and joined-date information
  overlap existing typed columns; promote any remaining stable values and move
  `links` into a related table with one row per link.
- `public.game_titles.metadata`: contains provider-specific objects for IGDB,
  Steam, RetroAchievements, App Store and Wikidata. Keep only source snapshots
  needed for provenance, or model provider-specific fields in narrow extension
  tables; do not treat the object as the canonical game record.
- `app_private.entity_external_ids.metadata`: currently carries only
  `match_method`; promote it to a typed column.
- `watching.letterboxd.raw`, `watching.ratings.raw` and
  `watching.watches.raw` are source XML/JSON snapshots. Keep them only as
  explicitly raw ingestion records if retention is justified; normalized fields
  remain the application contract.
- Queue/event payloads, metadata observations and observability dimensions are
  variable-shape operational envelopes, not domain records. They may remain
  JSONB only behind validated ingestion contracts in private schemas.
- `public.competition_entries.entry_details` is ordinary text, not JSON-shaped.
  Keep it only if it represents a human-authored note; otherwise replace it with
  domain-specific fields after inspecting the actual values.
- `public.health_measurements.value` is numeric and appropriately typed; it is
  not a generic free-text field.

The first migration should be an expand/backfill/verify migration. Do not drop
source JSON or raw snapshots until every value has been copied, consumers have
moved to typed columns, and row/key counts reconcile.

Until step 3 passes, schema changes must not be applied to the live project.
The repository's migration baseline must be made reproducible first.
