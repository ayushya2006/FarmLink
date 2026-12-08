-- FarmLink produce listing permissions.
-- Review and apply this migration in Supabase SQL Editor; it is not executed
-- by the application.

alter table public.produce_listings enable row level security;

-- The Data API table grant is separate from RLS. These are the only table
-- privileges needed by the farmer listing APIs and buyer marketplace APIs.
grant select, insert, update, delete on table public.produce_listings to authenticated;
revoke all on table public.produce_listings from anon;

-- Remove the original broad/overlapping policies and make the access model
-- explicit. The extra drops make this safe to re-run during review.
drop policy if exists "farmers manage own listings" on public.produce_listings;
drop policy if exists "active listings are discoverable" on public.produce_listings;
drop policy if exists "produce_listings_select_farmer_own" on public.produce_listings;
drop policy if exists "produce_listings_select_buyer_active" on public.produce_listings;
drop policy if exists "produce_listings_insert_farmer_own" on public.produce_listings;
drop policy if exists "produce_listings_update_farmer_own" on public.produce_listings;
drop policy if exists "produce_listings_delete_farmer_own" on public.produce_listings;

create policy "produce_listings_select_farmer_own"
on public.produce_listings
for select
to authenticated
using (
  (select auth.uid()) = farmer_id
  and exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  )
);

create policy "produce_listings_select_buyer_active"
on public.produce_listings
for select
to authenticated
using (
  status = 'active'::public.listing_status
  and exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'buyer'::public.user_role
  )
);

create policy "produce_listings_insert_farmer_own"
on public.produce_listings
for insert
to authenticated
with check (
  (select auth.uid()) = farmer_id
  and exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  )
);

create policy "produce_listings_update_farmer_own"
on public.produce_listings
for update
to authenticated
using (
  (select auth.uid()) = farmer_id
  and exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  )
)
with check (
  (select auth.uid()) = farmer_id
  and exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  )
);

create policy "produce_listings_delete_farmer_own"
on public.produce_listings
for delete
to authenticated
using (
  (select auth.uid()) = farmer_id
  and exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.role = 'farmer'::public.user_role
  )
);
