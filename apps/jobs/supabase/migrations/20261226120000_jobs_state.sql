-- The jobs' own schema, and the key/value state likes-sync kept in Cloudflare KV: its cursor and Spotify's refresh token where
-- Spotify has rotated it. The other schemas the jobs write (music, watching, gameplay, site) are converted from D1 elsewhere;
-- this one is new, so it is made here. `state` is the table every schema already has for a sync's cursors, so the shape matches.
create schema if not exists jobs;

create table if not exists jobs.state (
  key text primary key,
  value text not null
);

-- Nothing reads this through the API: the jobs connect as the database owner over SUPABASE_DB_URL, which bypasses row security.
-- RLS on with no policy keeps the anon and authenticated roles out entirely, as a refresh token lives here.
alter table jobs.state enable row level security;
