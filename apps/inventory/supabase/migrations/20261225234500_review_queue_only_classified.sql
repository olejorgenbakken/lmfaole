-- review_gmail_queue returns total_count/has_more so the frontend does not
-- guess pagination from page length. Same auth guard and filters as before.
drop function if exists public.review_gmail_queue(text, text, integer, integer);

create function public.review_gmail_queue(
  p_status text default 'pending',
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  inbox_id uuid,
  sender text,
  subject text,
  received_at timestamptz,
  classification text,
  confidence numeric,
  rationale text,
  decision text,
  approved_type text,
  total_count bigint,
  has_more boolean
)
language plpgsql
stable
security definer
set search_path = public, app_private, auth, pg_temp
as $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if auth.uid() is null
     or lower(coalesce(auth.jwt() ->> 'email', '')) <> 'olejorgenbakken@gmail.com' then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if coalesce(p_status, 'pending') not in ('pending', 'approved', 'rejected', 'deferred', 'all') then
    raise exception 'invalid p_status' using errcode = '22023';
  end if;
  return query
  with filtered as (
    select q.inbox_id, q.sender_domain, q.subject, q.message_at,
           q.classification, q.confidence, q.reason, q.decision, q.approved_type,
           count(*) over () as total
    from app_private.gmail_review_queue q
    where q.classification is not null
      and (coalesce(p_status, 'pending') = 'all'
           or (coalesce(p_status, 'pending') = 'pending' and q.decision is null)
           or q.decision = p_status)
      and (nullif(btrim(coalesce(p_search, '')), '') is null
           or position(lower(btrim(p_search)) in lower(
                coalesce(q.sender_domain, '') || ' ' || coalesce(q.subject, '') || ' ' ||
                coalesce(q.classification, '') || ' ' || coalesce(q.reason, ''))) > 0)
  )
  select f.inbox_id, f.sender_domain, f.subject, f.message_at, f.classification,
         f.confidence, f.reason, f.decision, f.approved_type,
         f.total, (v_offset + v_limit) < f.total
  from filtered f
  order by f.message_at desc nulls last, f.inbox_id
  limit v_limit offset v_offset;
end;
$function$;

revoke all on function public.review_gmail_queue(text, text, integer, integer)
  from public, anon, service_role;
grant execute on function public.review_gmail_queue(text, text, integer, integer)
  to authenticated;
