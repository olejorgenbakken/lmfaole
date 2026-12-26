
create table public.festivals (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null,
  location text not null,
  region text not null,
  setting text not null,
  website_url text,
  source_url text not null,
  created_at timestamptz not null default now()
);

comment on table public.festivals is 'One recurring Norwegian outdoor or nature-oriented festival. The stable slug identifies the festival across years.';
comment on column public.festivals.setting is 'Short description of the outdoor setting that helps readers choose a festival.';

create table public.festival_editions (
  id uuid primary key default gen_random_uuid(),
  festival_id uuid not null references public.festivals(id) on delete cascade,
  year smallint not null check (year between 2020 and 2100),
  start_date date,
  end_date date,
  date_status text not null check (date_status in ('confirmed', 'reported', 'not_announced')),
  ticket_url text,
  ticket_status text not null default 'unknown' check (ticket_status in ('on_sale', 'sold_out', 'coming_soon', 'unknown')),
  price_min_nok integer check (price_min_nok is null or price_min_nok >= 0),
  price_max_nok integer check (price_max_nok is null or price_max_nok >= 0),
  price_status text not null check (price_status in ('verified', 'reported', 'not_announced', 'unknown', 'free')),
  price_note text,
  source_url text not null,
  price_source_url text,
  checked_at timestamptz not null default now(),
  unique (festival_id, year),
  check ((start_date is null and end_date is null) or (start_date is not null and end_date is not null and end_date >= start_date)),
  check (price_min_nok is null or price_max_nok is null or price_max_nok >= price_min_nok)
);

comment on table public.festival_editions is 'One festival edition in one calendar year. Unknown dates and prices remain null and carry an explicit status rather than being guessed.';
comment on column public.festival_editions.price_min_nok is 'Lowest advertised admission price in NOK; excludes travel and accommodation unless price_note says otherwise.';
comment on column public.festival_editions.price_max_nok is 'Highest advertised admission price in NOK for the same pass family; use price_note to explain pass types.';

alter table public.festivals enable row level security;
alter table public.festival_editions enable row level security;

grant select on public.festivals to anon, authenticated;
grant select on public.festival_editions to anon, authenticated;

create policy "Public can read festivals" on public.festivals
  for select to anon, authenticated using (true);
create policy "Public can read festival editions" on public.festival_editions
  for select to anon, authenticated using (true);

insert into public.festivals (slug, name, description, location, region, setting, website_url, source_url)
values
('runway-rock-fest', 'Runway Rock Fest', 'Hardrockfestival på Starmoen flyplass.', 'Starmoen, Elverum', 'Innlandet', 'Utendørs festivalområde på flyplass', 'https://www.runwayrock.no/', 'https://www.runwayrock.no/'),
('finsland-live', 'Finsland Live', 'Bygdefestival arrangert av YOLO Festivals.', 'Finsland, Kristiansand', 'Agder', 'Bygdefestival i landlige omgivelser', 'https://yolofestivals.ticketco.events/no/en/e/early_bird_finsland_live_2027', 'https://yolofestivals.ticketco.events/no/en/e/early_bird_finsland_live_2027'),
('hove-rock', 'Hove Rock Festival', 'Rockefestival på Hove ved Raet nasjonalpark, med camp ved havet.', 'Hove, Tromøya, Arendal', 'Agder', 'Kyst, camping og Raet nasjonalpark', 'https://hoverock.no/', 'https://hoverock.no/'),
('malrock', 'Målrock', 'Musikkfestival i Årdal innerst i Sognefjorden.', 'Årdal', 'Vestland', 'Fjordbygd omgitt av høye fjell', 'https://www.malrock.no/', 'https://www.malrock.no/nyhende/mlrock-2027'),
('rondastak', 'Rondaståk', 'Fjellfestival med musikk og aktiviteter på Gålå.', 'Gålå, Sør-Fron', 'Innlandet', 'Fjell og seterlandskap', 'https://www.rondastak.no/', 'https://www.rondastak.no/'),
('festidalen', 'Festidalen', 'Musikk og kortreist mat i Uskedalen i Sunnhordland.', 'Uskedalen, Kvinnherad', 'Vestland', 'Bygd mellom fjord og fjell', 'https://www.festidalen.no/', 'https://festidalen.ticketco.events/no/nb/e/festidalen_2027'),
('ekstremsportveko', 'Ekstremsportveko', 'Verdas største ekstremsportfestival med konkurransar, aktivitetar, musikk og kultur på Voss.', 'Voss', 'Vestland', 'Ekstremsport i fjord- og fjellandskap', 'https://ekstremsportveko.com/no', 'https://ekstremsportveko.com/no'),
('bergtattfestivalen', 'Bergtattfestivalen', 'Musikkfestival på Ekservollen i Luster.', 'Ekservollen, Luster', 'Vestland', 'Fjellbygd og dalføre', 'https://www.bergtattfestivalen.no/', 'https://www.bergtattfestivalen.no/'),
('traenafestivalen', 'Trænafestivalen', 'Musikk og kultur på øyene ytterst på Helgelandskysten.', 'Træna', 'Nordland', 'Øyfestival langt ute i havgapet', 'https://www.trena.net/', 'https://www.ticketmaster.no/event/traenafestivalen-2027-festivalpass-tickets/1803837680'),
('midnattsrocken', 'Midnattsrocken', 'Tredagers musikkfestival på Brennelvneset i Finnmark.', 'Brennelvneset, Lakselv', 'Finnmark', 'Elvebredd og midnattssol', 'https://www.midnattsrocken.no/', 'https://www.midnattsrocken.no/'),
('trollkauk', 'Trollkauk', 'Liten festival i norsk villmark med musikk og fellesskap.', 'Norge', 'Norge', 'Festival i villmarka', 'https://trollkaukfestivalen.com/', 'https://trollkaukfestivalen.com/'),
('livestockfestivalen', 'Livestockfestivalen', 'Musikkfestival i skogen på Stormoen i Alvdal.', 'Stormoen, Alvdal', 'Innlandet', 'Skogscamp og skogscene', 'https://www.livestockfestivalen.no/', 'https://www.livestockfestivalen.no/'),
('spornesfestivalen', 'Spornesfestivalen', 'Intim musikkfestival i hage ved svabergene på Tromøy.', 'Tromøy, Arendal', 'Agder', 'Kysthage ved Raet', 'https://spornesfestivalen.no/', 'https://spornesfestivalen.no/'),
('ravnedalen-live', 'Ravnedalen Live', 'Musikkfestival i Ravnedalen Naturpark.', 'Ravnedalen, Kristiansand', 'Agder', 'Naturpark nær sentrum', 'https://ravnedalenlive.no/', 'https://ravnedalenlive.no/'),
('vinjerock', 'Vinjerock', 'Musikk, aktivitetar og føredrag midt i fjellheimen.', 'Eidsbugarden, Vang i Valdres', 'Innlandet', 'Høyfjell ved Jotunheimen', 'https://www.vinjerock.no/', 'https://www.vinjerock.no/nyheiter/vinjerock-2027-er-utseld/'),
('trevarefest', 'Trevarefest', 'Musikk- og kulturfestival i et gammelt trevarehus i fiskeværet Henningsvær.', 'Henningsvær, Vågan', 'Nordland', 'Fiskevær og Lofotfjell', 'https://www.trevarefest.no/', 'https://www.trevarefest.no/'),
('trollrock', 'Trollrock', 'Musikkfestival midt i fjellheimen på Beitostølen.', 'Beitostølen, Øystre Slidre', 'Innlandet', 'Fjellandskap i Valdres', 'https://trollrock.no/', 'https://trollrock.no/'),
('treungenfestivalen', 'Treungenfestivalen', 'Musikkfestival med stor camping ved innsjø og badestrand.', 'Treungen, Nissedal', 'Telemark', 'Camping ved vann og strand', 'https://treungen.no/', 'https://treungen.no/program/'),
('gaukenfestivalen', 'Gaukenfestivalen', 'Sjangerrik bygdefestival med tre scener og kortreist mat.', 'Vinje', 'Telemark', 'Bygdefestival i fjellbygda Vinje', 'https://www.gaukenfestivalen.no/', 'https://gaukenfestivalen.ticketco.events/no/nb/e/festivalpass__gaukenfestivalen_2027'),
('staupshaugen-live', 'Staupshaugen Live', 'Musikkfestival i Staupshaugen Arena, i gangavstand fra trehusbyen Levanger.', 'Staupshaugen, Levanger', 'Trøndelag', 'Grønt festivalområde i byen', 'https://staupshaugenlive.no/', 'https://kultar.no/billetter/staupshaugen-live/');

insert into public.festival_editions
(festival_id, year, start_date, end_date, date_status, ticket_url, ticket_status, price_min_nok, price_max_nok, price_status, price_note, source_url, price_source_url)
select f.id, v.year, v.start_date::date, v.end_date::date, v.date_status, v.ticket_url, v.ticket_status,
       v.price_min_nok, v.price_max_nok, v.price_status, v.price_note, v.source_url, v.price_source_url
from (values
('runway-rock-fest', '2027', '2027-05-21', '2027-05-22', 'confirmed', null, 'unknown', null, null, 'unknown', 'Arrangørens nettside bekrefter dato og sted; pris var ikke synlig i kilden som ble kontrollert.', 'https://www.runwayrock.no/', 'https://www.runwayrock.no/'),
('finsland-live', '2027', '2027-05-28', '2027-05-28', 'confirmed', 'https://yolofestivals.ticketco.events/no/en/e/early_bird_finsland_live_2027', 'on_sale', '1199', '1599', 'reported', 'Early bird weekendpass 1 199 kr og VIP weekendpass 1 599 kr i TicketCo-oversikten.', 'https://m.ticketco.events/no/sk/m?page=141', 'https://yolofestivals.ticketco.events/no/en/e/early_bird_finsland_live_2027'),
('hove-rock', '2027', '2027-06-11', '2027-06-12', 'confirmed', 'https://www.universe.com/events/hove-rock-festival-2027-tickets-THQSG5', 'on_sale', '850', '1390', 'verified', 'Dagspass 850 kr og helgepass 1 390 kr. Camping kommer i tillegg.', 'https://hoverock.no/', 'https://hoverock.no/'),
('malrock', '2027', '2027-06-11', '2027-06-12', 'confirmed', 'https://www.ticketmaster.no/event/malrock-2027-festivalpass-billetter/916680516', 'on_sale', null, null, 'unknown', 'Arrangøren bekrefter datoene; pris var ikke publisert i kilden som ble kontrollert.', 'https://www.malrock.no/nyhende/mlrock-2027', 'https://www.konserterinorge.no/festivaler/malrock-ardal/'),
('rondastak', '2027', '2027-06-17', '2027-06-20', 'reported', null, 'unknown', null, null, 'unknown', 'Dato er oppgitt i ekstern festivaloversikt; arrangørens nettside viser 2027-program, men dato bør bekreftes.', 'https://www.rondastak.no/', 'https://www.rondastak.no/'),
('festidalen', '2027', '2027-06-25', '2027-06-26', 'confirmed', 'https://festidalen.ticketco.events/no/nb/e/festidalen_2027', 'on_sale', '1350', '1990', 'reported', 'Ekstern festivaloversikt oppgir voksenpass 1 990 kr og ungdomspass 1 350 kr; camping kjøpes separat.', 'https://festidalen.ticketco.events/no/nb/e/festidalen_2027', 'https://konsertguiden.com/no/festival/festidalen-uskedalen-2027'),
('ekstremsportveko', '2027', '2027-06-27', '2027-07-04', 'confirmed', null, 'coming_soon', null, null, 'not_announced', 'Arrangøren oppgir at billettsalet startar i januar 2027. Pris er ikkje publisert.', 'https://ekstremsportveko.com/no', 'https://ekstremsportveko.com/no'),
('bergtattfestivalen', '2027', '2027-07-01', '2027-07-03', 'confirmed', 'https://bergtattfestivalen.ticketco.events/no/nb/e/bergtattfestivalen_2027', 'on_sale', '3499', '3499', 'verified', 'Festivalpass med camping inkludert 3 499 kr.', 'https://www.bergtattfestivalen.no/', 'https://bergtattfestivalen.ticketco.events/no/sv/e/bergtattfestivalen_2027'),
('traenafestivalen', '2027', '2027-07-07', '2027-07-10', 'reported', 'https://www.ticketmaster.no/event/traenafestivalen-2027-festivalpass-tickets/1803837680', 'on_sale', '1850', '1850', 'reported', 'Festivalpass omtalt fra 1 850 kr i ekstern festivaloversikt; kontroller pris i Ticketmaster før kjøp.', 'https://www.ticketmaster.no/event/traenafestivalen-2027-festivalpass-tickets/1803837680', 'https://www.konserterinorge.no/festivaler/trenafestivalen/billetter/'),
('midnattsrocken', '2027', '2027-07-08', '2027-07-10', 'confirmed', 'https://www.eventim.no/event/midnattsrocken-2027-brennelvneset-21934681/', 'on_sale', '2100', '2900', 'reported', 'Early bird helgepass omtalt fra 2 100 kr, ordinært helgepass 2 500 kr og loungepass 2 900 kr. Kontroller gjeldende pris hos Eventim.', 'https://www.midnattsrocken.no/', 'https://www.eventim.no/event/midnattsrocken-2027-brennelvneset-21934681/'),
('trollkauk', '2027', '2027-07-08', '2027-07-11', 'confirmed', null, 'unknown', null, null, 'unknown', 'Arrangørens side oppgir 8.–11. juli; pris og billettlenke var ikke synlig i kilden som ble kontrollert.', 'https://trollkaukfestivalen.com/', 'https://trollkaukfestivalen.com/'),
('livestockfestivalen', '2027', '2027-07-09', '2027-07-11', 'confirmed', null, 'unknown', null, null, 'unknown', 'Arrangørens nettside bekrefter datoene; pris og billettlenke var ikke synlig i kilden som ble kontrollert.', 'https://www.livestockfestivalen.no/', 'https://www.livestockfestivalen.no/'),
('spornesfestivalen', '2027', '2027-07-09', '2027-07-11', 'confirmed', 'https://www.ticketmaster.no/event/1213981649', 'on_sale', null, null, 'unknown', 'Arrangøren bekrefter dato og billettsalg; pris var ikke synlig i kilden som ble kontrollert.', 'https://spornesfestivalen.no/', 'https://www.ticketmaster.no/event/1213981649'),
('ravnedalen-live', '2027', '2027-07-15', '2027-07-17', 'confirmed', 'https://www.ticketmaster.no/event/ravnedalen-live-2027-3-dagers-festivalpass-tickets/473749542', 'on_sale', '2195', '2195', 'verified', 'Tredagers festivalpass 2 195 kr på Ticketmaster.', 'https://ravnedalenlive.no/', 'https://www.ticketmaster.no/event/ravnedalen-live-2027-3-dagers-festivalpass-tickets/473749542'),
('vinjerock', '2027', '2027-07-22', '2027-07-25', 'confirmed', 'https://www.ticketmaster.no/event/vinjerock-2027-billetter/400222498', 'sold_out', '3260', '3460', 'verified', 'Ordinært festivalpass 3 460 kr og DNT-medlem 3 260 kr.', 'https://www.vinjerock.no/nyheiter/vinjerock-2027-er-utseld/', 'https://www.vinjerock.no/info/festivalpass-2027/'),
('trevarefest', '2027', '2027-07-26', '2027-07-28', 'confirmed', 'https://www.trevarefest.no/tickets', 'on_sale', null, null, 'unknown', 'Billettsalg er lenket fra arrangørens side; pris var ikke synlig i kilden som ble kontrollert.', 'https://www.trevarefest.no/', 'https://www.trevarefest.no/tickets'),
('trollrock', '2027', '2027-07-29', '2027-07-31', 'confirmed', 'https://foreningen-trollrock.hoopla.no/event/trollrock2027', 'on_sale', '1699', '2599', 'verified', 'Dagspass 1 699 kr og festivalpass 2 599 kr. Gruppepass for minst 8 personer 2 499 kr.', 'https://trollrock.no/', 'https://foreningen-trollrock.hoopla.no/event/trollrock2027'),
('treungenfestivalen', '2027', '2027-08-04', '2027-08-07', 'confirmed', 'https://event.checkin.no/229529', 'on_sale', '2600', '3100', 'verified', 'Festivalpass med camping: 2 dager 2 600 kr, 3 dager 2 900 kr, 4 dager 3 100 kr.', 'https://treungen.no/program/', 'https://event.checkin.no/229529'),
('gaukenfestivalen', '2027', '2027-08-13', '2027-08-14', 'confirmed', 'https://gaukenfestivalen.ticketco.events/no/nb/e/festivalpass__gaukenfestivalen_2027', 'on_sale', '1390', '1390', 'reported', 'Festivalpass omtalt til 1 390 kr i TicketCo-oversikten; kontroller pris i kjøpssteget.', 'https://gaukenfestivalen.ticketco.events/no/nb/e/festivalpass__gaukenfestivalen_2027', 'https://gaukenfestivalen.ticketco.events/no/nb/e/festivalpass__gaukenfestivalen_2027'),
('staupshaugen-live', '2027', '2027-08-20', '2027-08-21', 'confirmed', 'https://kultar.no/billetter/staupshaugen-live/', 'on_sale', '1290', '1690', 'verified', 'Festivalpass early bird 1 290 kr og ordinært festivalpass 1 690 kr. Dagspass koster 690–890 kr.', 'https://kultar.no/billetter/staupshaugen-live/', 'https://kultar.no/billetter/staupshaugen-live/')
) as v(slug, year, start_date, end_date, date_status, ticket_url, ticket_status, price_min_nok, price_max_nok, price_status, price_note, source_url, price_source_url)
join public.festivals f on f.slug = v.slug;
