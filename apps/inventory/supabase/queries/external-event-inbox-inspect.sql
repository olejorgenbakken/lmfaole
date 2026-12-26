-- Read-only: full live shape of app_private.external_event_inbox.
-- sync-calendar writes only provider, external_id, event_type,
-- lifecycle_status, source_updated_at, payload, payload_hash (verified
-- 2026-12-26 + migration 20261225141021). Run this to confirm the rest
-- (defaults for first_seen/processing_status, unique constraints) before
-- widening the writer.
select ordinal_position, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'app_private' and table_name = 'external_event_inbox'
order by ordinal_position;

select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'app_private.external_event_inbox'::regclass;

select indexname, indexdef
from pg_indexes
where schemaname = 'app_private' and tablename = 'external_event_inbox';

-- How existing writers shape rows (keys only, no content)
select provider, event_type, lifecycle_status, count(*) as rows
from app_private.external_event_inbox
group by 1, 2, 3
order by 1, 2, 3;

select provider, event_type, jsonb_object_keys(payload) as payload_key, count(*) as rows
from app_private.external_event_inbox
group by 1, 2, 3
order by 1, 2, 3;
