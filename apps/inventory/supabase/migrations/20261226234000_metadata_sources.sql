-- Metadata source observations (MusicBrainz, TVmaze, Hardcover, Discogs,
-- setlist.fm). One narrow table: provenance + payload, deduped on the
-- source's own id. RLS on with no policies = deny-all for browser roles;
-- Edge Functions write via the pooler role. Not replayed in CI until the
-- schema baseline exists (see ../BASELINE.md); apply in the SQL editor.
create schema if not exists metadata;

create table if not exists metadata.observations (
  source text not null check (source in ('musicbrainz', 'tvmaze', 'hardcover', 'discogs', 'setlistfm')),
  kind text not null,
  external_id text not null,
  payload jsonb not null,
  payload_hash text not null,
  fetched_at timestamptz not null default now(),
  primary key (source, kind, external_id)
);

alter table metadata.observations enable row level security;
revoke all on schema metadata from anon, authenticated;
revoke all on metadata.observations from anon, authenticated;
