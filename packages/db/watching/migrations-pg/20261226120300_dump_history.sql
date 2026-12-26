-- watching in Supabase Postgres, converted from workers/activity/migrations/watching/0003_dump_history.sql (D1/SQLite).
-- Schema-qualified throughout, so the file runs whatever the search path is. Types: epoch seconds are bigint (past 2038 included),
-- 0/1 flags stay smallint, as the jobs bind them, a stored day is date, REAL is double precision, and SQLite's COLLATE NOCASE keys become a unique index on
-- lower(...) beside the primary key (Postgres has no case-insensitive collation to put on a key). `raw` stays text: Trakt's JSON and
-- Letterboxd's XML are read as they were given, and a cast at read time is guarded (apps/medier/src/lib/stored.ts).
-- Idempotent on a fresh schema (create ... if not exists); it does not reshape a table that already exists differently.

create schema if not exists watching;

-- The owner's hand-kept film and TV logs from the old monorepo's data dump. Most of the logs had already been copied to Trakt, so only
-- what Trakt (or Letterboxd) doesn't have is here; `id` is the log's own line number.

-- A film seen. `same_as` is 'trakt:<history id>' or 'letterboxd:<id>' when that viewing is already in `watches` or `letterboxd`:
-- such a row is here only for what the log adds (the cinema, the seat, a note) and is not another viewing.
create table if not exists watching.film_log (
  id bigint primary key,
  watched_on date,
  title text not null,
  year integer,
  tmdb_id bigint,
  cinema text,
  seat text,
  note text,
  same_as text
);

-- An episode seen that Trakt doesn't have. `watched_on` is none when the day is not known; `tmdb_id` is the series.
create table if not exists watching.tv_log (
  id bigint primary key,
  watched_on date,
  show text not null,
  tmdb_id bigint,
  season integer,
  episode integer,
  episode_title text
);

-- The cinemas of `film_log.cinema`. `country` is ISO 3166-1 alpha-2.
create table if not exists watching.cinemas (
  name text primary key,
  city text,
  country text not null,
  website text
);

-- What the Apple TV app says was watched (Apple's data export): one row per stretch watched, `watched_ms` long. A film has no season.
create table if not exists watching.apple_tv (
  started_at bigint not null,
  show text not null,
  season integer,
  episode integer,
  episode_title text,
  watched_ms bigint,
  primary key (started_at, show)
);

alter table watching.film_log enable row level security;
alter table watching.tv_log enable row level security;
alter table watching.cinemas enable row level security;
alter table watching.apple_tv enable row level security;

-- Deny-all: row-level security on with no policy refuses anon and authenticated outright; only the service role (the server's key, which
-- bypasses RLS) and the table owner reach these tables. The revokes/grants are guarded, so the file also runs on a plain Postgres
-- without Supabase's roles.
revoke all on schema watching from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on schema watching from anon;
    revoke all on all tables in schema watching from anon;
  end if;
  if exists (select from pg_roles where rolname = 'authenticated') then
    revoke all on schema watching from authenticated;
    revoke all on all tables in schema watching from authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    grant usage on schema watching to service_role;
    grant all on all tables in schema watching to service_role;
  end if;
end
$$;
