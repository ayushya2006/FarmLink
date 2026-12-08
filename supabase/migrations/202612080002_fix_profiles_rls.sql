-- Repair profile access for the authenticated Data API.
-- Apply this migration in Supabase SQL Editor if it is not already deployed.

alter table public.profiles enable row level security;

-- Data API table grants are separate from RLS policies. Keep access limited to
-- authenticated users; RLS below determines which rows they can see/change.
grant select, insert, update on table public.profiles to authenticated;
revoke all on table public.profiles from anon;
revoke delete on table public.profiles from authenticated;

drop policy if exists "profiles are readable by authenticated users" on public.profiles;
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_select_admin" on public.profiles;
drop policy if exists "users create their profile" on public.profiles;
drop policy if exists "users update their profile" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_update_admin" on public.profiles;

create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

-- Admin authorization must come from trusted app_metadata, never user_metadata.
create policy "profiles_select_admin"
on public.profiles
for select
to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "profiles_insert_own"
on public.profiles
for insert
to authenticated
with check (
  (select auth.uid()) = id
  and role in ('farmer', 'buyer', 'logistics')
);

create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "profiles_update_admin"
on public.profiles
for update
to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- A normal user may edit profile details, but cannot promote or switch the
-- account role. Admins can change roles only when their trusted JWT claim says
-- app_metadata.role = 'admin'.
create or replace function public.prevent_profile_role_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and (select auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception 'profile role cannot be changed by this user';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_profile_role_change on public.profiles;
create trigger prevent_profile_role_change
before update on public.profiles
for each row
execute function public.prevent_profile_role_change();
