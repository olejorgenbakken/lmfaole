
create view public.festival_catalogue
with (security_invoker = true)
as
select
  f.slug,
  f.name,
  f.description,
  f.location,
  f.region,
  f.setting,
  f.website_url,
  f.source_url as festival_source_url,
  e.year,
  e.start_date,
  e.end_date,
  e.date_status,
  e.ticket_url,
  e.ticket_status,
  e.price_min_nok,
  e.price_max_nok,
  e.price_status,
  e.price_note,
  e.source_url as edition_source_url,
  e.price_source_url,
  e.checked_at
from public.festivals f
join public.festival_editions e on e.festival_id = f.id;

comment on view public.festival_catalogue is 'Public read-only joined view used by the festival app build-time snapshot.';
grant select on public.festival_catalogue to anon, authenticated;
