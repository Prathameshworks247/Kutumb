-- People, their cloned voices, and families. Browsers read under row-level security.
-- They write only their own profile, and otherwise go through the functions below or the web server.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30 and name !~ '[[:cntrl:]]')
);

-- Apart from profiles, because relatives can read each other's profile and row-level security can't hide a column.
create table public.voices (
  user_id uuid primary key references public.profiles on delete cascade,
  voice_id text not null,
  sample_path text not null,
  consent_text text not null,
  consent_at timestamptz not null default now()
);

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30 and name !~ '[[:cntrl:]]'),
  created_by uuid not null references public.profiles on delete cascade
);

create table public.family_members (
  family_id uuid references public.families on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  primary key (family_id, user_id)
);
create index on public.family_members (user_id);

create table public.family_invites (
  token uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days'
);

-- Not reachable through the API. These skip row-level security, which would otherwise call itself.
create schema private;
grant usage on schema private to authenticated;

create function private.is_member(family uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.family_members where family_id = family and user_id = (select auth.uid()))
$$;

create function private.is_relative(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.family_members mine
    join public.family_members theirs using (family_id)
    where mine.user_id = (select auth.uid()) and theirs.user_id = person
  )
$$;

alter table public.profiles enable row level security;
alter table public.voices enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.family_invites enable row level security;

revoke all on public.profiles, public.voices, public.families, public.family_members, public.family_invites
  from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.families, public.family_members to authenticated;
grant select (user_id) on public.voices to authenticated; -- whether you have one, never its id
grant select, insert, update on public.voices to service_role;

create policy "read yourself and relatives" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_relative(id));
create policy "add yourself" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy "rename yourself" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "see whether you have a voice" on public.voices for select to authenticated
  using (user_id = (select auth.uid()));
create policy "read your families" on public.families for select to authenticated using (private.is_member(id));
create policy "read who is in them" on public.family_members for select to authenticated
  using (private.is_member(family_id));
-- family_invites has no policy: only the functions below touch it.

create function public.create_family(family_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  family uuid;
begin
  insert into public.families (name, created_by) values (btrim(family_name), auth.uid()) returning id into family;
  insert into public.family_members (family_id, user_id) values (family, auth.uid());
  return family;
end $$;

create function public.create_invite(family uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  invite uuid;
begin
  if not exists (select from public.families where id = family and created_by = auth.uid()) then
    raise exception 'Only the person who created the family can invite people.';
  end if;
  insert into public.family_invites (family_id) values (family) returning token into invite;
  return invite;
end $$;

create function public.accept_invite(invite uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  family uuid;
begin
  select family_id into family from public.family_invites where token = invite and expires_at > now();
  if family is null then
    raise exception 'This invite link has expired. Ask for a new one.';
  end if;
  insert into public.family_members (family_id, user_id) values (family, auth.uid()) on conflict do nothing;
  return family;
end $$;

revoke execute on function public.create_family, public.create_invite, public.accept_invite from public, anon;
grant execute on function public.create_family, public.create_invite, public.accept_invite to authenticated;

insert into storage.buckets (id, name, public) values ('voice-samples', 'voice-samples', false);
