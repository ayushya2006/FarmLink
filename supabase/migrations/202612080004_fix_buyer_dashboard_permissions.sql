-- FarmLink buyer dashboard permissions and workflow update protections.
-- Apply after 202612080002_fix_profiles_rls.sql and
-- 202612080003_fix_produce_listings_permissions.sql.
--
-- This migration is intentionally data-preserving. It only changes grants,
-- RLS policies, and BEFORE UPDATE validation triggers.

alter table public.requirements enable row level security;
alter table public.quotations enable row level security;
alter table public.orders enable row level security;

grant select, insert, update, delete on table public.requirements to authenticated;
grant select, insert, update on table public.quotations to authenticated;
grant select, update on table public.orders to authenticated;

revoke all on table public.requirements from anon;
revoke all on table public.quotations from anon;
revoke all on table public.orders from anon;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.prevent_requirement_ownership_change()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' then
    return new;
  end if;
  if new.buyer_id is distinct from old.buyer_id then
    raise exception 'requirement ownership cannot be changed';
  end if;
  return new;
end;
$$;

create or replace function private.prevent_quotation_ownership_change()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' then
    return new;
  end if;
  if new.buyer_id is distinct from old.buyer_id
     or new.farmer_id is distinct from old.farmer_id
     or new.listing_id is distinct from old.listing_id
     or new.requirement_id is distinct from old.requirement_id then
    raise exception 'quotation ownership or context cannot be changed';
  end if;
  return new;
end;
$$;

create or replace function private.guard_order_update_fields()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role public.user_role;
begin
  if (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' then
    return new;
  end if;

  if new.quotation_id is distinct from old.quotation_id
     or new.farmer_id is distinct from old.farmer_id
     or new.buyer_id is distinct from old.buyer_id
     or new.logistics_id is distinct from old.logistics_id then
    raise exception 'order ownership or quotation cannot be changed';
  end if;

  select p.role into actor_role
  from public.profiles as p
  where p.id = actor_id;

  if actor_role = 'logistics'::public.user_role then
    if new.total_amount is distinct from old.total_amount
       or new.pickup_location is distinct from old.pickup_location
       or new.delivery_location is distinct from old.delivery_location
       or new.created_at is distinct from old.created_at then
      raise exception 'logistics users may update only status and tracking_note';
    end if;
  elsif actor_role = 'buyer'::public.user_role
        or actor_role = 'farmer'::public.user_role then
    if new.tracking_note is distinct from old.tracking_note
       or new.total_amount is distinct from old.total_amount
       or new.pickup_location is distinct from old.pickup_location
       or new.delivery_location is distinct from old.delivery_location
       or new.created_at is distinct from old.created_at then
      raise exception 'buyers and farmers may update only order status';
    end if;
  else
    raise exception 'only an order participant may update this order';
  end if;

  return new;
end;
$$;

revoke all on function private.prevent_requirement_ownership_change() from public;
revoke all on function private.prevent_quotation_ownership_change() from public;
revoke all on function private.guard_order_update_fields() from public;
grant execute on function private.prevent_requirement_ownership_change() to authenticated;
grant execute on function private.prevent_quotation_ownership_change() to authenticated;
grant execute on function private.guard_order_update_fields() to authenticated;

drop trigger if exists requirements_ownership_guard on public.requirements;
create trigger requirements_ownership_guard
before update on public.requirements
for each row execute function private.prevent_requirement_ownership_change();

drop trigger if exists quotations_ownership_guard on public.quotations;
create trigger quotations_ownership_guard
before update on public.quotations
for each row execute function private.prevent_quotation_ownership_change();

drop trigger if exists orders_update_guard on public.orders;
create trigger orders_update_guard
before update on public.orders
for each row execute function private.guard_order_update_fields();

drop policy if exists "buyers manage own requirements" on public.requirements;
drop policy if exists "participants access quotations" on public.quotations;
drop policy if exists "participants access orders" on public.orders;
drop policy if exists "participants update orders" on public.orders;

create policy "buyers manage own requirements"
on public.requirements
for all
to authenticated
using (
  (select auth.uid()) = buyer_id
  and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  )
)
with check (
  (select auth.uid()) = buyer_id
  and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  )
);

create policy "admins manage requirements"
on public.requirements
for all
to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "participants read quotations"
on public.quotations
for select
to authenticated
using (
  ((select auth.uid()) = buyer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  ))
  or
  ((select auth.uid()) = farmer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  ))
);

create policy "buyers create own quotations"
on public.quotations
for insert
to authenticated
with check (
  (select auth.uid()) = buyer_id
  and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  )
);

create policy "quotation participants update own quotations"
on public.quotations
for update
to authenticated
using (
  ((select auth.uid()) = buyer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  ))
  or
  ((select auth.uid()) = farmer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  ))
)
with check (
  ((select auth.uid()) = buyer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  ))
  or
  ((select auth.uid()) = farmer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  ))
);

create policy "admins manage quotations"
on public.quotations
for all
to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "participants read orders"
on public.orders
for select
to authenticated
using (
  ((select auth.uid()) = buyer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  ))
  or ((select auth.uid()) = farmer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  ))
  or ((select auth.uid()) = logistics_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'logistics'::public.user_role
  ))
);

create policy "participants update authorized orders"
on public.orders
for update
to authenticated
using (
  ((select auth.uid()) = buyer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  ))
  or ((select auth.uid()) = farmer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  ))
  or ((select auth.uid()) = logistics_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'logistics'::public.user_role
  ))
)
with check (
  ((select auth.uid()) = buyer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  ))
  or ((select auth.uid()) = farmer_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  ))
  or ((select auth.uid()) = logistics_id and exists (
    select 1 from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'logistics'::public.user_role
  ))
);

create policy "admins manage orders"
on public.orders
for all
to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
