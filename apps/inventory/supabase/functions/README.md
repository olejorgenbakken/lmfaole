# Edge Functions

In git: `collect-github-observability`, `sync-calendar`, `gmail-oauth-setup`,
`import-sql` (temporary, delete after the D1 import).
Deployed only (not in git — baseline debt, see `../BASELINE.md`):
`sync-worker`, `sync-gmail`, `sync-letterboxd`, `sync-lastfm`,
`sync-listenbrainz`, `check-finn-watchlist`, `enrich-*`.

## sync-calendar deploy (dashboard, until CLI access exists)

1. Edge Functions → Deploy new function → name `sync-calendar`, paste
   `sync-calendar/index.ts`, deploy. Keep JWT verification **off** (the
   function checks `x-sync-worker-secret` — what sync-worker sends — or
   `x-sync-secret` itself when `SYNC_WORKER_SECRET` is set).
2. Function secrets: `SUPABASE_DB_URL` (pooler), `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `SYNC_WORKER_SECRET` (same value the worker sends).
   Refresh token comes from Vault: `calendar_refresh_token`, else
   `gmail_refresh_token`. If invoke returns `insufficient_scope_calendar`,
   re-consent with `calendar.readonly` and store `calendar_refresh_token`.
3. Patch the deployed `sync-worker`: add calendar to its dispatch map, e.g.

   ```ts
   const SOURCE_ENDPOINTS = {
     gmail: 'sync-gmail',
     google_calendar: 'sync-calendar', // <-- add; key must match sync_jobs.source_key
     // …existing entries unchanged
   }
   ```

   Match the exact key/shape the worker already uses for gmail; the enqueue
   cron must insert `sync_jobs` rows with that same `source_key`.
4. Enqueue: pg_cron job inserting a queued calendar job every 15 minutes
   (shape copied from the letterboxd/listenbrainz enqueue jobs — see
   `../queries/sync-enqueue-inspect.sql`).
5. Verify: invoke once manually; expect `{ok:true, events_written:N}`,
   `google_sync_state` calendar row `status='idle'` with fresh
   `last_incremental_at` and a `sync_token`, and rows in
   `external_event_inbox` with `provider='google_calendar'`.

## Gmail enqueue cadence (quota/timeout guard)

Do **not** enqueue gmail every 15 minutes while a full import is running:
each job can page for a long time, and overlapping jobs burn Gmail quota
and time out. Enqueue **hourly**, and only when no gmail job is already
queued or running:

```sql
select cron.schedule('enqueue-gmail-hourly', '7 * * * *', $$
  insert into app_private.sync_jobs
    (source_key, entity_type, operation, payload, idempotency_key, scheduled_at)
  select 'gmail', 'source', 'sync', '{"trigger":"cron"}',
         'gmail:' || to_char(now() at time zone 'Europe/Oslo', 'YYYY-MM-DD-HH24'),
         now()
  where not exists (
    select 1 from app_private.sync_jobs
    where source_key = 'gmail' and status in ('queued', 'running')
  )
  on conflict (idempotency_key) do nothing;
$$);
-- and remove the 15-minute job if it exists:
-- select cron.unschedule('enqueue-gmail');
```

Calendar stays at 15 minutes: incremental sync-token calls are cheap and
the function is idempotent per event.

## gmail-oauth-setup deploy (one-time re-consent)

The stored refresh token only covers `gmail.readonly` (sync-calendar gets
403 insufficient scopes) and the OAuth app is in Testing (tokens expire
~7 days). This function re-consents with both scopes and stores the token
in Vault as `calendar_refresh_token` + `gmail_refresh_token`.

1. Google Cloud console, project `olejorgen` → OAuth client: add redirect
   URI exactly
   `https://ltmvtfwthmztbehpvgyn.supabase.co/functions/v1/gmail-oauth-setup/callback`.
   Publish the consent screen to Production (homepage
   `https://lmfaole.party`, privacy `https://lmfaole.party/inventory/privacy`)
   so the refresh token does not expire after 7 days.
2. Edge Functions → Deploy new function → name `gmail-oauth-setup`, paste
   `gmail-oauth-setup/index.ts`, JWT verification **off** (the function
   guards itself: start requires `?key=<SYNC_WORKER_SECRET>`, callback
   requires the HMAC `state` issued at start).
3. Function secrets: `SUPABASE_DB_URL`, `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `SYNC_WORKER_SECRET`.
4. Open, signed in to Google as the owner:
   `https://ltmvtfwthmztbehpvgyn.supabase.co/functions/v1/gmail-oauth-setup?key=<SYNC_WORKER_SECRET>`
   Approve both scopes; expect the "Ferdig" page (no token shown).
5. Verify: next calendar job succeeds (`google_sync_state` calendar
   `status='idle'`, inbox rows `provider='google_calendar'`), gmail jobs
   stop failing on scope/quota. Optionally delete the function afterwards —
   it is a setup tool, not a runtime dependency.

## import-sql deploy (temporary D1 import, delete after)

The SQL editor cannot take file uploads and the dumps are too large to
paste. This function downloads a dump from Storage and executes it.
Dumps are idempotent (`on conflict do nothing`), so re-runs are safe.

1. Storage: create a **private** bucket (e.g. `import-sql`) and upload
   `gameplay-pg.sql`, `site-pg.sql`, `watching-pg.sql`,
   `music-pg.sql`, `music-delta-pg.sql`.
2. Edge Functions → Deploy new function → name `import-sql`, paste
   `import-sql/index.ts`, JWT verification **off** (the function fails
   closed without `x-sync-secret` matching `SYNC_WORKER_SECRET`).
3. Function secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
   `SUPABASE_DB_URL`, `SYNC_WORKER_SECRET`.
4. Invoke once per file, smallest first:

   ```sh
   curl -X POST https://ltmvtfwthmztbehpvgyn.supabase.co/functions/v1/import-sql \
     -H "x-sync-secret: $SYNC_WORKER_SECRET" -H 'Content-Type: application/json' \
     -d '{"bucket":"import-sql","path":"gameplay-pg.sql"}'
   ```

   Expect `{ok:true, bytes:N}`. `music-pg.sql` (~43 MB) may hit the
   function time/memory limit; if it fails, split it or run it via
   psql with `SUPABASE_DB_URL` instead — the rest still imports.
5. Verify row counts (gameplay achievements 122, site github_items 476,
   watching watches 3141, music listens 150971 after delta).
6. **Delete the function and the bucket** once counts check out — it
   executes arbitrary SQL from Storage.

## Metadata sources (2026-12-26)

In git, deploy like `sync-calendar` (JWT off, `SYNC_WORKER_SECRET` +
`SUPABASE_DB_URL` secrets, `x-sync-worker-secret` header). Apply
`../migrations/20261226234000_metadata_sources.sql` first
(`metadata.observations`, RLS deny-all).

- `sync-musicbrainz` — no key. POST `{"artist":"…"}` or `{"mbid":"…"}`.
  1 req/s, CC0.
- `sync-tvmaze` — no key. POST `{"query":"…"}` or `{"tvmaze_id":123}`.
  CC BY-SA, attribute TVmaze.
- `sync-hardcover` — Vault `hardcover_token` (personal access token from
  the existing @lmfaole account). Missing token → `501 not_configured`.
- `sync-discogs` — Vault `discogs_token` (personal access token, lmfaole).
  Attribution required; restricted data, no permanent catalogue mirror.
- `sync-setlistfm` — Vault `setlistfm_api_key` (free key applied for in
  the lmfaole account). POST `{"artist":"…"}`; stores id/url/date only.
- Google Contacts: `gmail-oauth-setup` now also requests
  `contacts.readonly` and stores `contacts_refresh_token` in Vault.
  One re-consent (all three scopes together) before a contacts sync
  function can read the People API.
