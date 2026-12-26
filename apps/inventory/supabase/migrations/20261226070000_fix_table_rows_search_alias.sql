-- Fix row alias resolution in the generic table browser search.
-- The schema-qualified relation name is not a valid composite-row reference
-- inside the WHERE expression; use the source alias instead.
create or replace function public.table_rows(
  p_table text,
  p_limit integer default 50,
  p_offset integer default 0,
  p_search text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  result jsonb;
begin
  if auth.uid() is null
     or lower(coalesce(auth.jwt() ->> 'email', '')) <> 'olejorgenbakken@gmail.com' then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from pg_class c
    join pg_namespace ns on ns.oid = c.relnamespace
    where ns.nspname = 'public'
      and c.relkind in ('r', 'v')
      and c.relname = p_table
  ) then
    raise exception 'unknown table' using errcode = '22023';
  end if;

  if nullif(btrim(coalesce(p_search, '')), '') is null then
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(row_data)), ''[]''::jsonb)
         from (
           select source.*
           from public.%I as source
           limit %s offset %s
         ) as row_data',
      p_table,
      least(greatest(coalesce(p_limit, 50), 1), 200),
      greatest(coalesce(p_offset, 0), 0)
    )
    into result;
  else
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(row_data)), ''[]''::jsonb)
         from (
           select source.*
           from public.%I as source
           where to_jsonb(source)::text ilike ''%%'' || $1 || ''%%''
           limit %s offset %s
         ) as row_data',
      p_table,
      least(greatest(coalesce(p_limit, 50), 1), 200),
      greatest(coalesce(p_offset, 0), 0)
    )
    into result
    using btrim(p_search);
  end if;

  return result;
end;
$function$;

revoke all on function public.table_rows(text, integer, integer, text) from public, anon, service_role;
grant execute on function public.table_rows(text, integer, integer, text) to authenticated;
