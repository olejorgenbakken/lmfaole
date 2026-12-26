-- The `site` schema in Supabase Postgres: what lmfaole.party, lmfaole.party/cv and lmfaole.party/jobb show -- the CV, the glossary, page
-- previews and GitHub activity. Converted from the D1 migration in ../migrations/0001_init.sql, table for table and column for column,
-- so the D1 export imports as it is (scripts/import-site.ts) and the apps' queries change only where Postgres differs from SQLite.
-- Times are epoch seconds (bigint); days are YYYY-MM-DD text. `merged`/`fork`/`archived` stay 0/1 smallints, as they were in D1, so the
-- rows and the code that reads them (`num(row.merged) === 1`) do not change in the move. Ids are the source's own (the dump's, GitHub's),
-- never generated here, so there are no sequences to keep in step after an import.
--
-- Row-level security is on with no policies: `anon` and `authenticated` (the keys a browser could hold) can read and write nothing, and
-- only the service role (which bypasses RLS) and the database owner (the apps' server-side connection, the catalog, the import) reach
-- the tables. Nothing here is ever read from a browser.

create schema if not exists site;

-- The CV, in the CV app's own (Norwegian) words. `aar` is the year a line is shown under (the start of a position or a project, the end
-- of an education). `fra`/`til` are YYYY-MM-DD, `til` none while it goes on.
create table site.cv_person (
  id integer primary key,
  navn text not null,
  tittel text,
  arbeidsgiver text,
  sted text
);

create table site.cv_employer (
  id integer primary key,
  navn text not null,
  sted text
);

create table site.cv_position (
  id integer primary key,
  arbeidsgiver_id integer not null,
  fra text,
  til text,
  aar integer not null,
  tittel text not null,
  beskrivelse text,
  kortbeskrivelse text
);

create table site.cv_education (
  id integer primary key,
  fra text,
  til text,
  aar integer not null,
  grad text not null,
  institusjon text,
  beskrivelse text,
  kortbeskrivelse text
);

-- `repo` is the project's repository on GitHub (owner/name), whose latest commit is `github_project_commits`.
create table site.cv_project (
  id integer primary key,
  stilling_id integer not null,
  fra text,
  til text,
  aar integer not null,
  navn text not null,
  tittel text,
  url text,
  beskrivelse text,
  kortbeskrivelse text,
  repo text
);

create table site.cv_link (
  id integer primary key,
  navn text not null,
  url text not null
);

-- A word in the text that links somewhere.
create table site.glossary_term (
  id text primary key,
  term text not null,
  url text not null
);

-- A page's preview (Open Graph) and heading. `id` is '<app>:<path>'.
create table site.og_page (
  id text primary key,
  title text not null,
  description text not null,
  heading text,
  lead text,
  image text
);

-- The owner's public repositories (a private one is never here).
create table site.github_repos (
  full_name text primary key,
  description text,
  language text,
  stars integer not null default 0,
  fork smallint not null default 0,
  archived smallint not null default 0,
  created_at bigint,
  pushed_at bigint
);

-- Pull requests and issues the owner opened in public repositories; the link is https://github.com/<repo>/pull|issues/<number>.
create table site.github_items (
  id bigint primary key,
  kind text not null,
  repo text not null,
  number integer not null,
  title text not null,
  state text not null,
  merged smallint not null default 0,
  created_at bigint not null,
  closed_at bigint
);

-- GitHub's contribution calendar: a day with none has no row.
create table site.github_days (
  day text primary key,
  contributions integer not null
);

-- The owner's latest commit in a CV project's public repository; the link is https://github.com/<repo>/commit/<sha>.
create table site.github_project_commits (
  repo text primary key,
  sha text not null,
  message text not null,
  committed_at bigint not null
);

-- The D1 schema had no indexes beyond the primary keys; these are the ones the apps' queries ask by, added in the move rather than
-- preserved: a year of items newest first (jobb), the latest merged pull requests (forside), and the CV's joins.
create index github_items_created_at_idx on site.github_items (created_at desc, id desc);
create index github_items_merged_closed_at_idx on site.github_items (kind, merged, closed_at desc, id desc);
create index cv_position_arbeidsgiver_idx on site.cv_position (arbeidsgiver_id);
create index cv_project_stilling_idx on site.cv_project (stilling_id);
create index cv_project_repo_idx on site.cv_project (repo);

-- Deny all to the browser-facing roles; the service role and the owner are the only way in (see the header). The grants are guarded
-- because `anon`/`authenticated`/`service_role` are Supabase's roles and a plain Postgres (a local test database) does not have them.
alter table site.cv_person enable row level security;
alter table site.cv_employer enable row level security;
alter table site.cv_position enable row level security;
alter table site.cv_education enable row level security;
alter table site.cv_project enable row level security;
alter table site.cv_link enable row level security;
alter table site.glossary_term enable row level security;
alter table site.og_page enable row level security;
alter table site.github_repos enable row level security;
alter table site.github_items enable row level security;
alter table site.github_days enable row level security;
alter table site.github_project_commits enable row level security;

revoke all on schema site from public;
revoke all on all tables in schema site from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema site from anon';
    execute 'revoke all on all tables in schema site from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on schema site from authenticated';
    execute 'revoke all on all tables in schema site from authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant usage on schema site to service_role';
    execute 'grant select, insert, update, delete on all tables in schema site to service_role';
  end if;
end
$$;
