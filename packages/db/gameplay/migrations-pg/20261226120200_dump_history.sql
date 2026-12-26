-- gameplay in Supabase Postgres, converted from workers/activity/migrations/gameplay/0002_dump_history.sql (D1/SQLite).
-- Schema-qualified throughout, so the file runs whatever the search path is. Types: epoch seconds are bigint (past 2038 included),
-- 0/1 flags stay smallint, as the jobs bind them, a stored day is date, REAL is double precision, and SQLite's COLLATE NOCASE keys become a unique index on
-- lower(...) beside the primary key (Postgres has no case-insensitive collation to put on a key). `raw` stays text: Trakt's JSON and
-- Letterboxd's XML are read as they were given, and a cast at read time is guarded (apps/medier/src/lib/stored.ts).
-- Idempotent on a fresh schema (create ... if not exists); it does not reshape a table that already exists differently.

create schema if not exists gameplay;

-- The owner's game history from the old monorepo's data dump, for what Steam and RetroAchievements (`games`, `play_events`,
-- `achievements`) don't cover: PlayStation, Xbox, Pokémon GO, Apple, RomM and the hand-kept log. Achievements from those services go
-- into `achievements` (source xbox, pokemongo, applegc).

-- A line of the log: a day played (PlayStation and Apple Arcade: one row a day) or a game begun or finished. `hours` is the time
-- played as the source says; `source` the service's own reference for the line (psn:<game>:<day>, xbox:<game>, …), none for a line
-- written by hand; `igdb_id` the game in IGDB.
create table if not exists gameplay.game_log (
  id bigint primary key,
  on_date date,
  title text not null,
  status text not null,
  hours double precision,
  platform text,
  source text,
  igdb_id bigint,
  note text
);

-- The games owned (outside Steam, whose library is `games`).
create table if not exists gameplay.game_collection (
  id bigint primary key,
  title text not null,
  year integer,
  status text not null,
  platform text,
  added_on date,
  source text,
  igdb_id bigint
);

-- Where the player stood at a service on a day (a level, a score), so how it grew can be told.
create table if not exists gameplay.profile (
  source text not null,
  key text not null,
  day date not null,
  value double precision not null,
  primary key (source, key, day)
);

alter table gameplay.game_log enable row level security;
alter table gameplay.game_collection enable row level security;
alter table gameplay.profile enable row level security;

-- Deny-all: row-level security on with no policy refuses anon and authenticated outright; only the service role (the server's key, which
-- bypasses RLS) and the table owner reach these tables. The revokes/grants are guarded, so the file also runs on a plain Postgres
-- without Supabase's roles.
revoke all on schema gameplay from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on schema gameplay from anon;
    revoke all on all tables in schema gameplay from anon;
  end if;
  if exists (select from pg_roles where rolname = 'authenticated') then
    revoke all on schema gameplay from authenticated;
    revoke all on all tables in schema gameplay from authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    grant usage on schema gameplay to service_role;
    grant all on all tables in schema gameplay to service_role;
  end if;
end
$$;
