-- Generic read-only table overview for the owner. Table names are validated
-- against public base tables/views; identifiers are quoted with %I.
create or replace function public.inventory_tables()
returns table (table_name text, kind text, row_count bigint)
language plpgsql stable security definer
set search_path = public, pg_temp
as $function$
declare r record; n bigint;
begin
  if auth.uid() is null or lower(coalesce(auth.jwt() ->> 'email','')) <> 'olejorgenbakken@gmail.com' then
    raise exception 'not authorized' using errcode='42501';
  end if;
  for r in select c.relname, case when c.relkind='v' then 'view' else 'table' end as kind
           from pg_class c join pg_namespace ns on ns.oid=c.relnamespace
           where ns.nspname='public' and c.relkind in ('r','v') order by c.relname loop
    execute format('select count(*) from public.%I', r.relname) into n;
    table_name := r.relname; kind := r.kind; row_count := n; return next;
  end loop;
end; $function$;

create or replace function public.table_rows(p_table text, p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql stable security definer
set search_path = public, pg_temp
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
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (select * from public.%I limit %s offset %s) t',
                 p_table, least(greatest(coalesce(p_limit,50),1),200), greatest(coalesce(p_offset,0),0)) into result;
  return result;
end; $function$;

revoke all on function public.inventory_tables() from public, anon, service_role;
revoke all on function public.table_rows(text,integer,integer) from public, anon, service_role;
grant execute on function public.inventory_tables() to authenticated;
grant execute on function public.table_rows(text,integer,integer) to authenticated;
