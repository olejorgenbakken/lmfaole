# Edge Functions

In git: `collect-github-observability`, `sync-calendar`.
Deployed only (not in git — baseline debt, see `../BASELINE.md`):
`sync-worker`, `sync-gmail`, `sync-letterboxd`, `sync-lastfm`,
`sync-listenbrainz`, `check-finn-watchlist`, `enrich-*`.

## sync-calendar deploy (dashboard, until CLI access exists)

1. Edge Functions → Deploy new function → name `sync-calendar`, paste
   `sync-calendar/index.ts`, deploy. Keep JWT verification **off** (the
   function checks `x-sync-secret` itself when `SYNC_WORKER_SECRET` is set).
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
