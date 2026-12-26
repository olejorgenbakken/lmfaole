-- Server-side search across a table's text representation for the friendly
-- table browser. Same owner guard and table validation as before.
drop function if exists public.table_rows(text, integer, integer);
create function public.table_rows(p_table text, p_limit integer default 50, p_offset integer default 0, p_search text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $function$
declare result jsonb;
begin
  if auth.uid() is null or lower(coalesce(auth.jwt() ->> 'email','')) <> 'olejorgenbakken@gmail.com' then
    raise exception 'not authorized' using errcode='42501';
  end if;
  if not exists (select 1 from pg_class c join pg_namespace ns on ns.oid=c.relnamespace
                 where ns.nspname='public' and c.relkind in ('r','v') and c.relname=p_table) then
    raise exception 'unknown table' using errcode='22023';
  end if;
  execute format(
    'select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from public.%I where ($1 is null or to_jsonb(public.%I)::text ilike ''%%'' || $1 || ''%%'') limit %s offset %s) t',
    p_table, p_table, least(greatest(coalesce(p_limit,50),1),200), greatest(coalesce(p_offset,0),0))
    into result using nullif(btrim(coalesce(p_search,'')),'');
  return result;
end; $function$;
revoke all on function public.table_rows(text,integer,integer,text) from public, anon, service_role;
grant execute on function public.table_rows(text,integer,integer,text) to authenticated;
