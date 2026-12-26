-- watching in Supabase Postgres, converted from workers/activity/migrations/watching/0001_init.sql (D1/SQLite).
-- Schema-qualified throughout, so the file runs whatever the search path is. Types: epoch seconds are bigint (past 2038 included),
-- 0/1 flags stay smallint, as the jobs bind them, a stored day is date, REAL is double precision, and SQLite's COLLATE NOCASE keys become a unique index on
-- lower(...) beside the primary key (Postgres has no case-insensitive collation to put on a key). `raw` stays text: Trakt's JSON and
-- Letterboxd's XML are read as they were given, and a cast at read time is guarded (apps/medier/src/lib/stored.ts).
-- Idempotent on a fresh schema (create ... if not exists); it does not reshape a table that already exists differently.

create schema if not exists watching;

-- Trakt's watch history: one row per entry, keyed by Trakt's own history id, so an entry can't be in twice.
create table if not exists watching.watches (
  id bigint primary key,
  watched_at bigint not null,
  action text not null,
  type text not null,
  title text not null,
  year integer,
  show text,
  season integer,
  episode integer,
  trakt_id bigint,
  show_trakt_id bigint,
  tmdb_id bigint,
  imdb_id text,
  raw text not null
);
create index if not exists watches_by_time on watching.watches (watched_at);

-- What is rated now (1–10); a new rating of the same thing replaces the old.
create table if not exists watching.ratings (
  type text not null,
  trakt_id bigint not null,
  rating integer not null,
  rated_at bigint not null,
  title text not null,
  year integer,
  raw text not null,
  primary key (type, trakt_id)
);

create table if not exists watching.state (
  key text primary key,
  value text not null
);

alter table watching.watches enable row level security;
alter table watching.ratings enable row level security;
alter table watching.state enable row level security;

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
