-- gameplay in Supabase Postgres, converted from workers/activity/migrations/gameplay/0001_init.sql (D1/SQLite).
-- Schema-qualified throughout, so the file runs whatever the search path is. Types: epoch seconds are bigint (past 2038 included),
-- 0/1 flags become boolean (the dumps and live schema use true/false), a stored day is date, REAL is double precision, and SQLite's COLLATE NOCASE keys become a unique index on
-- lower(...) beside the primary key (Postgres has no case-insensitive collation to put on a key). `raw` stays text: Trakt's JSON and
-- Letterboxd's XML are read as they were given, and a cast at read time is guarded (apps/medier/src/lib/stored.ts).
-- Idempotent on a fresh schema (create ... if not exists); it does not reshape a table that already exists differently.

create schema if not exists gameplay;

-- Every game seen on Steam or RetroAchievements, as it is now. `source` is 'steam' or 'ra'.
create table if not exists gameplay.games (
  source text not null,
  game_id text not null,
  name text not null,
  platform text,
  minutes bigint,
  last_played bigint,
  achievements_total integer,
  achievements_earned integer,
  -- Steam: the `minutes` its achievements were last fetched at, so only games played since are asked again.
  achievements_checked bigint,
  updated_at bigint not null,
  primary key (source, game_id)
);

-- What was seen being played. Steam: the total grew by `minutes_added` (at = Steam's «last played»); a game's first row is its total
-- before tracking began (`baseline` true). RetroAchievements: a new «last played» (no minutes), with the rich presence if it was the
-- game being played.
create table if not exists gameplay.play_events (
  source text not null,
  game_id text not null,
  at bigint not null,
  minutes_total bigint,
  minutes_added bigint,
  baseline boolean not null default false,
  presence text,
  primary key (source, game_id, at)
);

create table if not exists gameplay.achievements (
  source text not null,
  achievement_id text not null,
  game_id text not null,
  title text not null,
  description text,
  points integer,
  hardcore boolean not null default false,
  unlocked_at bigint not null,
  primary key (source, achievement_id, hardcore)
);
create index if not exists achievements_by_time on gameplay.achievements (unlocked_at);

-- Sessions: a game's events with less than three hours between them (one sync interval, plus a bit) are one session.
-- `security_invoker`, so the view is read with the reader's rights and the tables' row-level security, never the owner's.
create or replace view gameplay.sessions with (security_invoker = true) as
with marked as (
  select *, case when at - lag(at) over (partition by source, game_id order by at) <= 11400 then 0 else 1 end as starts
  from gameplay.play_events where baseline = false
), numbered as (
  select *, sum(starts) over (partition by source, game_id order by at) as session from marked
)
select source, game_id, min(at) as first_seen, max(at) as last_seen, sum(minutes_added) as minutes, count(*) as events
from numbered group by source, game_id, session;

create table if not exists gameplay.state (
  key text primary key,
  value text not null
);

alter table gameplay.games enable row level security;
alter table gameplay.play_events enable row level security;
alter table gameplay.achievements enable row level security;
alter table gameplay.state enable row level security;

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
