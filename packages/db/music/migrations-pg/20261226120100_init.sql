-- music in Supabase Postgres, converted from workers/activity/migrations/music/0001_init.sql (D1/SQLite).
-- Schema-qualified throughout, so the file runs whatever the search path is. Types: epoch seconds are bigint (past 2038 included),
-- 0/1 flags stay smallint, as the jobs bind them, a stored day is date, REAL is double precision, and SQLite's COLLATE NOCASE keys become a unique index on
-- lower(...) beside the primary key (Postgres has no case-insensitive collation to put on a key). `raw` stays text: Trakt's JSON and
-- Letterboxd's XML are read as they were given, and a cast at read time is guarded (apps/medier/src/lib/stored.ts).
-- Idempotent on a fresh schema (create ... if not exists); it does not reshape a table that already exists differently.

create schema if not exists music;

-- One row per play. The key is the play itself (when, who, what; case is ignored by the unique index), so the same play can never be in twice.
create table if not exists music.listens (
  listened_at bigint not null,
  artist text not null,
  track text not null,
  album text,
  duration_ms integer,
  spotify_id text,
  recording_mbid text,
  release_mbid text,
  artist_mbids text,
  client text,
  recording_msid text,
  inserted_at bigint,
  primary key (listened_at, artist, track)
);
create unique index if not exists listens_nocase on music.listens (listened_at, lower(artist), lower(track));

-- Plays with no real time (an old Last.fm account whose player sent seconds since 1970); `position` is the order they came in.
create table if not exists music.undated_listens (
  source text not null,
  position integer not null,
  artist text not null,
  track text not null,
  album text,
  mbid text,
  primary key (source, position)
);

create table if not exists music.state (
  key text primary key,
  value text not null
);

-- Every track loved on Last.fm. A track is loved once: the key is the track, not the time (case ignored by the unique index).
create table if not exists music.loves (
  artist text not null,
  track text not null,
  loved_at bigint not null,
  track_mbid text,
  artist_mbid text,
  url text,
  primary key (artist, track)
);
create unique index if not exists loves_nocase on music.loves (lower(artist), lower(track));
create index if not exists loves_by_time on music.loves (loved_at);

alter table music.listens enable row level security;
alter table music.undated_listens enable row level security;
alter table music.state enable row level security;
alter table music.loves enable row level security;

-- Deny-all: row-level security on with no policy refuses anon and authenticated outright; only the service role (the server's key, which
-- bypasses RLS) and the table owner reach these tables. The revokes/grants are guarded, so the file also runs on a plain Postgres
-- without Supabase's roles.
revoke all on schema music from public;
do $$
begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on schema music from anon;
    revoke all on all tables in schema music from anon;
  end if;
  if exists (select from pg_roles where rolname = 'authenticated') then
    revoke all on schema music from authenticated;
    revoke all on all tables in schema music from authenticated;
  end if;
  if exists (select from pg_roles where rolname = 'service_role') then
    grant usage on schema music to service_role;
    grant all on all tables in schema music to service_role;
  end if;
end
$$;
