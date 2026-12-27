-- Who may read and change what. Run: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into auth.users (id) values
  ('a0000000-0000-0000-0000-000000000001'), ('b0000000-0000-0000-0000-000000000002'), ('c0000000-0000-0000-0000-000000000003');
create function pg_temp.become(who text) returns void language sql as $$
  select set_config('role', 'authenticated', true), set_config('request.jwt.claims', json_build_object('sub', who)::text, true)
$$;
create temp table seen (family uuid, invite uuid);
grant all on seen to authenticated;

-- Aai signs up and creates a family
select pg_temp.become('a0000000-0000-0000-0000-000000000001');
insert into profiles values (auth.uid(), 'आई');
update profiles set hometown = 'Pune';
select throws_ok($$ insert into profiles values ('b0000000-0000-0000-0000-000000000002', 'Fake') $$, '42501', null, 'cannot create a profile for someone else');
select throws_ok($$ update profiles set name = '  ' $$, '23514', null, 'a blank name is refused');
select throws_ok($$ update profiles set portrait = 'a picture' $$, '23514', null, 'a portrait is digits only');
insert into seen (family) select create_family(' Patil ');
update seen set invite = create_invite(family);
select is((select name from families), 'Patil', 'the creator is in the family');
select throws_ok($$ select * from family_invites $$, '42501', null, 'invites cannot be listed');
select throws_ok($$ insert into families (name, created_by) values ('x', auth.uid()) $$, '42501', null, 'families are made by the function only');
select throws_ok($$ insert into voices values (auth.uid(), 'stolen', 'x', 'x') $$, '42501', null, 'nobody can set their own voice id');

reset role;
insert into voices values ('a0000000-0000-0000-0000-000000000001', 'svc-1', 'a.wav', 'yes');

-- Rohan is a stranger until he opens the invite
select pg_temp.become('b0000000-0000-0000-0000-000000000002');
insert into profiles values (auth.uid(), 'Rohan');
select is_empty('select * from families', 'a stranger sees no families');
select is_empty('select * from family_members', 'or members');
select is((select count(*)::int from profiles), 1, 'or other profiles');
select throws_ok('select create_invite((select family from seen))', 'P0001', null, 'a stranger cannot invite');
select throws_ok($$ insert into family_members select family, auth.uid() from seen $$, '42501', null, 'or add themselves');
select is(accept_invite((select invite from seen)), (select family from seen), 'the invite works');
select lives_ok('select accept_invite((select invite from seen))', 'and opening it twice is fine');
select is((select count(*)::int from profiles), 2, 'relatives read each other''s names');
select is((select count(hometown)::int from profiles), 1, 'and hometowns');
select is_empty('select user_id from voices', 'but not each other''s voice');
select throws_ok('select voice_id from voices', '42501', null, 'and nobody reads a voice id');
select throws_ok('select create_invite((select family from seen))', 'P0001', null, 'only the creator invites');

-- An expired invite
reset role;
update family_invites set expires_at = now() - interval '1 second';
select pg_temp.become('c0000000-0000-0000-0000-000000000003');
insert into profiles values (auth.uid(), 'Late');
select throws_ok('select accept_invite((select invite from seen))', 'P0001', null, 'an expired invite is refused');

set local role anon;
select throws_ok($$ select create_family('x') $$, '42501', null, 'signed-out visitors can do nothing');
select * from finish();
rollback;
