-- Keep routine, irrelevant Gmail messages out of the manual exception queue.
-- "other" is a terminal classification, not a request for human review.

create or replace function app_private.sync_gmail_classification_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update app_private.external_event_inbox i
     set processing_status = case
           when new.classification = 'other' then 'processed'
           else 'needs_review'
         end,
         processed_at = case
           when new.classification = 'other' then now()
           else null
         end,
         processing_error = case
           when new.classification = 'other' then null
           else i.processing_error
         end,
         updated_at = now()
   where i.id = new.inbox_id
     and i.provider = 'gmail'
     and i.event_type = 'gmail.message_imported'
     and i.lifecycle_status = 'active'
     and not exists (
       select 1
         from app_private.gmail_review_decisions d
        where d.inbox_id = new.inbox_id
     );

  return new;
end;
$function$;

revoke all on function app_private.sync_gmail_classification_status()
  from public, anon, authenticated, service_role;

drop trigger if exists gmail_classification_status_sync
  on app_private.gmail_message_classifications;

create trigger gmail_classification_status_sync
after insert or update of classification
on app_private.gmail_message_classifications
for each row
execute function app_private.sync_gmail_classification_status();

-- Reconcile already-classified Gmail messages without changing recorded decisions.
update app_private.external_event_inbox i
   set processing_status = case
         when c.classification = 'other' then 'processed'
         else 'needs_review'
       end,
       processed_at = case
         when c.classification = 'other' then coalesce(i.processed_at, now())
         else null
       end,
       processing_error = case
         when c.classification = 'other' then null
         else i.processing_error
       end,
       updated_at = now()
  from app_private.gmail_message_classifications c
 where c.inbox_id = i.id
   and i.provider = 'gmail'
   and i.event_type = 'gmail.message_imported'
   and i.lifecycle_status = 'active'
   and not exists (
     select 1
       from app_private.gmail_review_decisions d
      where d.inbox_id = i.id
   )
   and (
     (c.classification = 'other' and i.processing_status is distinct from 'processed')
     or
     (c.classification <> 'other' and i.processing_status is distinct from 'needs_review')
   );

-- The review queue contains unresolved candidates, not messages already classified as irrelevant.
create or replace view app_private.gmail_review_queue
with (security_invoker = true)
as
select
  i.id as inbox_id,
  i.external_id as gmail_message_id,
  i.payload ->> 'thread_id' as thread_id,
  nullif(i.payload ->> 'internal_date', '')::bigint as internal_date_ms,
  to_timestamp(nullif(i.payload ->> 'internal_date', '')::double precision / 1000.0) as message_at,
  c.sender_domain,
  c.subject,
  c.classification,
  c.confidence,
  c.reason,
  c.classifier_version,
  i.processing_status,
  d.decision,
  d.approved_type,
  d.note as review_note,
  d.decided_at
from app_private.external_event_inbox i
left join app_private.gmail_message_classifications c on c.inbox_id = i.id
left join app_private.gmail_review_decisions d on d.inbox_id = i.id
where i.provider = 'gmail'
  and i.event_type = 'gmail.message_imported'
  and i.lifecycle_status = 'active'
  and c.classification is distinct from 'other';

-- Count every unresolved item that genuinely remains in the review queue.
create or replace function public.dashboard_overview()
returns table(
  accounts bigint,
  subscriptions bigint,
  games bigint,
  streaming bigint,
  competitions bigint,
  exceptions bigint,
  recent_activity jsonb
)
language plpgsql
security definer
set search_path to public, app_private, auth, pg_temp
as $function$
begin
  if auth.uid() is null
     or lower(coalesce(auth.jwt() ->> 'email', '')) <> 'olejorgenbakken@gmail.com' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  return query
  select
    (select count(*) from public.accounts a where coalesce(a.status, '') <> 'deleted'),
    (select count(*) from public.active_subscriptions),
    (select count(*) from public.games g where g.status = 'kept'),
    (select count(*) from public.active_subscriptions s where s.category = 'streaming'),
    (select count(*) from public.competitions c where c.status = 'entered'),
    (select count(*) from app_private.gmail_review_queue q where q.decision is null),
    coalesce((
      select jsonb_agg(jsonb_build_object('label', x.label, 'at', x.at) order by x.at desc)
      from (
        select format('%s · %s · %s elementer', r.source_key, r.status, coalesce(r.items_seen, 0)) as label,
               coalesce(r.finished_at, r.started_at) as at
        from app_private.sync_runs r
        where coalesce(r.finished_at, r.started_at) is not null
        order by coalesce(r.finished_at, r.started_at) desc
        limit 8
      ) x
    ), '[]'::jsonb);
end;
$function$;
