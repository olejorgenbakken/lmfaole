begin;

select plan(19);

create schema pgtap_security_test;

create table pgtap_security_test.owner_records (
  id bigint generated always as identity primary key,
  owner_id uuid not null,
  note text not null
);

alter table pgtap_security_test.owner_records enable row level security;

create policy owner_select
  on pgtap_security_test.owner_records
  for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy owner_insert
  on pgtap_security_test.owner_records
  for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy owner_update
  on pgtap_security_test.owner_records
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy owner_delete
  on pgtap_security_test.owner_records
  for delete to authenticated
  using ((select auth.uid()) = owner_id);

grant usage on schema pgtap_security_test to authenticated;
grant select, insert, update, delete on pgtap_security_test.owner_records to authenticated;
grant usage, select on sequence pgtap_security_test.owner_records_id_seq to authenticated;

insert into pgtap_security_test.owner_records (owner_id, note)
values
  ('11111111-1111-4111-8111-111111111111', 'owner A'),
  ('22222222-2222-4222-8222-222222222222', 'owner B');

select ok(
  (select relrowsecurity from pg_class where oid = 'pgtap_security_test.owner_records'::regclass),
  'RLS is enabled on the test table'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'pgtap_security_test'
      and tablename = 'owner_records'
      and policyname = 'owner_select'
      and cmd = 'SELECT'
      and roles @> array['authenticated']::name[]
  ),
  'SELECT policy is explicitly scoped to authenticated users'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'pgtap_security_test'
      and tablename = 'owner_records'
      and policyname = 'owner_insert'
      and cmd = 'INSERT'
      and with_check is not null
  ),
  'INSERT policy validates the new row with WITH CHECK'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'pgtap_security_test'
      and tablename = 'owner_records'
      and policyname = 'owner_update'
      and cmd = 'UPDATE'
      and qual is not null
  ),
  'UPDATE policy restricts which existing rows can be changed'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'pgtap_security_test'
      and tablename = 'owner_records'
      and policyname = 'owner_update'
      and cmd = 'UPDATE'
      and with_check is not null
  ),
  'UPDATE policy validates the resulting row with WITH CHECK'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'pgtap_security_test'
      and tablename = 'owner_records'
      and policyname = 'owner_delete'
      and cmd = 'DELETE'
  ),
  'DELETE policy is explicit'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

select is(
  (select count(*)::integer from pgtap_security_test.owner_records),
  1,
  'User A can read exactly their own row'
);

select is(
  (select count(*)::integer from pgtap_security_test.owner_records where id = 2),
  0,
  'User A cannot read User B row'
);

select lives_ok(
  'insert into pgtap_security_test.owner_records (owner_id, note) values (''11111111-1111-4111-8111-111111111111'', ''created by A'')',
  'User A can insert a row owned by User A'
);

select throws_ok(
  'insert into pgtap_security_test.owner_records (owner_id, note) values (''22222222-2222-4222-8222-222222222222'', ''forged owner'')',
  '42501',
  null,
  'User A cannot insert a row owned by User B'
);

select lives_ok(
  'update pgtap_security_test.owner_records set note = ''updated by A'' where id = 1',
  'User A can update their own row'
);

select lives_ok(
  'update pgtap_security_test.owner_records set note = ''unauthorized update'' where id = 2',
  'User A cannot update User B row without an error'
);

select throws_ok(
  'update pgtap_security_test.owner_records set owner_id = ''22222222-2222-4222-8222-222222222222'' where id = 1',
  '42501',
  null,
  'User A cannot transfer ownership of their row'
);

reset role;

select is(
  (select owner_id::text from pgtap_security_test.owner_records where id = 1),
  '11111111-1111-4111-8111-111111111111',
  'Rejected ownership transfer leaves the original owner unchanged'
);

select is(
  (select note from pgtap_security_test.owner_records where id = 1),
  'updated by A',
  'Successful update is persisted'
);

select is(
  (select note from pgtap_security_test.owner_records where id = 2),
  'owner B',
  'Unauthorized update leaves User B row unchanged'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);

select is(
  (select count(*)::integer from pgtap_security_test.owner_records),
  1,
  'User B can read exactly their own row'
);

reset role;

select ok(
  not has_table_privilege('anon', 'pgtap_security_test.owner_records', 'SELECT'),
  'Anonymous role receives no table access by default'
);

select ok(
  has_table_privilege('authenticated', 'pgtap_security_test.owner_records', 'SELECT'),
  'Authenticated role receives only the explicitly granted test access'
);

select * from finish();
rollback;
