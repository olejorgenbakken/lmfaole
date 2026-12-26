-- music in Supabase Postgres, converted from workers/activity/migrations/music/0002_dump_history.sql (D1/SQLite).
-- Schema-qualified throughout, so the file runs whatever the search path is. Types: epoch seconds are bigint (past 2038 included),
-- 0/1 flags stay smallint, as the jobs bind them, a stored day is date, REAL is double precision, and SQLite's COLLATE NOCASE keys become a unique index on
-- lower(...) beside the primary key (Postgres has no case-insensitive collation to put on a key). `raw` stays text: Trakt's JSON and
-- Letterboxd's XML are read as they were given, and a cast at read time is guarded (apps/medier/src/lib/stored.ts).
-- Idempotent on a fresh schema (create ... if not exists); it does not reshape a table that already exists differently.

create schema if not exists music;

-- The owner's own music history from the old monorepo's data dump. Only what was the owner's own doing; what Spotify, Apple, Discogs or
-- setlist.fm can give again is not kept.

-- Tracks saved ("liked") on Spotify. Several artists are joined with ", ".
create table if not exists music.spotify_saved (
  spotify_id text primary key,
  saved_at bigint not null,
  artist text not null,
  track text not null,
  album text
);

create table if not exists music.spotify_saved_albums (
  spotify_id text primary key,
  saved_at bigint not null,
  artist text not null,
  album text not null
);

create table if not exists music.spotify_followed (
  spotify_id text primary key,
  artist text not null
);

-- Apple Music's loves and dislikes. `kind` is Song, Album, Artist or Playlist; `item_ref` Apple's library, catalogue or playlist id;
-- `preference` LIKE, DISLIKE or NEUTRAL; `description` Apple's own «Artist - Title».
create table if not exists music.apple_favorites (
  kind text not null,
  item_ref text not null,
  preference text not null,
  description text,
  modified_at bigint,
  primary key (kind, item_ref)
);

-- The records owned or wanted. `format` is cd, vinyl, … ('' when not known); `discogs_release_id` is the release in Discogs, where
-- the rest (label, catalogue number, genres) can be fetched. Case is ignored by the unique index, as COLLATE NOCASE had it.
create table if not exists music.collection (
  artist text not null,
  title text not null,
  format text not null default '',
  kind text not null,
  status text not null,
  year integer,
  added_on date,
  discogs_release_id bigint,
  primary key (artist, title, format)
);
create unique index if not exists collection_nocase on music.collection (lower(artist), lower(title), format);

-- The concerts been to: the day, the event as the ticket names it, the venue and (from the ticket) the time it began, HH:MM.
create table if not exists music.concerts (
  on_date date not null,
  title text not null,
  venue text,
  at_time text,
  primary key (on_date, title)
);

-- The artists seen at a concert. `billing` is headliner, support or none; `setlist_url` the setlist on setlist.fm, which has the songs.
create table if not exists music.concert_acts (
  on_date date not null,
  title text not null,
  artist text not null,
  billing text,
  setlist_url text,
  primary key (on_date, title, artist)
);

-- Where a venue is, corrected by hand: matched to `concerts.venue` by its text.
create table if not exists music.venues (
  venue text primary key,
  lat double precision not null,
  lon double precision not null
);

alter table music.spotify_saved enable row level security;
alter table music.spotify_saved_albums enable row level security;
alter table music.spotify_followed enable row level security;
alter table music.apple_favorites enable row level security;
alter table music.collection enable row level security;
alter table music.concerts enable row level security;
alter table music.concert_acts enable row level security;
alter table music.venues enable row level security;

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
