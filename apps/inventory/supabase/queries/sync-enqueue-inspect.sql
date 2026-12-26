-- Read-only inspection to derive the sync_jobs enqueue shape from live code/data.
-- Run in Supabase SQL editor (project personal-inventory) and return all results.
-- The Edge Functions sync-worker/sync-gmail are deployed only; they are not in
-- this repository, so the job shape must come from live rows + cron commands.

-- 1. sync_jobs columns, defaults, constraints
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'app_private' and table_name = 'sync_jobs'
order by ordinal_position;

select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'app_private.sync_jobs'::regclass;

-- 2. Existing job rows per source (the letterboxd/listenbrainz rows are the
--    template for gmail/calendar enqueue)
select source_key, entity_type, operation, status, count(*) as rows,
       min(created_at) as first_seen, max(created_at) as last_seen
from app_private.sync_jobs
group by 1, 2, 3, 4
order by 1, 2, 3, 4;

select *
from app_private.sync_jobs
where source_key in ('letterboxd', 'listenbrainz')
order by created_at desc
limit 4;

-- 3. How pg_cron enqueues today (exact commands)
select jobid, jobname, schedule, active, command
from cron.job
order by jobname;

-- 4. Worker dispatch: any DB functions referencing sync_jobs / gmail / calendar
select n.nspname as schema, p.proname as function,
       pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where pg_get_functiondef(p.oid) ilike '%sync_jobs%'
   or pg_get_functiondef(p.oid) ilike '%sync-gmail%'
   or pg_get_functiondef(p.oid) ilike '%google_sync_state%';

-- 5. Sync state + sources (gmail stale importing, calendar idle)
select * from app_private.google_sync_state;
select source_key, is_enabled from app_private.sync_sources
where source_key ilike '%gmail%' or source_key ilike '%calendar%';
