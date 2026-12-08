-- Buyer-confirmed orders.
-- Apply after 202612080004_fix_buyer_dashboard_permissions.sql and
-- 202612080005_farmer_quotation_notifications.sql.

alter table public.orders enable row level security;
alter table public.notifications enable row level security;

-- One quotation can produce only one order, including under concurrent
-- confirmation requests.
create unique index if not exists orders_one_per_quotation
  on public.orders (quotation_id);

alter table public.notifications
  add column if not exists order_id uuid references public.orders(id) on delete cascade;

create unique index if not exists notifications_order_title_unique
  on public.notifications (order_id, title);

grant insert on table public.orders to authenticated;
grant insert on table public.notifications to authenticated;
grant select on table public.orders to authenticated;
revoke all on table public.orders from anon;
revoke all on table public.notifications from anon;

-- The notification INSERT policy performs an orders lookup. This explicit
-- buyer-own SELECT policy ensures that lookup remains visible under RLS,
-- without exposing another buyer's orders.
drop policy if exists "buyers read own orders for notification validation"
on public.orders;

create policy "buyers read own orders for notification validation"
on public.orders
for select
to authenticated
using ((select auth.uid()) = buyer_id);

drop policy if exists "buyers create orders from accepted quotations" on public.orders;
create policy "buyers create orders from accepted quotations"
on public.orders
for insert
to authenticated
with check (
  buyer_id = (select auth.uid())
  and exists (
    select 1
    from public.quotations
    where quotations.id = orders.quotation_id
      and quotations.buyer_id = (select auth.uid())
      and quotations.farmer_id = orders.farmer_id
      and quotations.status = 'accepted'
  )
);

drop policy if exists "buyers notify order farmers" on public.notifications;
create policy "buyers notify order farmers"
on public.notifications
for insert
to authenticated
with check (
  exists (
    select 1
    from public.orders
    where orders.id = notifications.order_id
      and orders.buyer_id = (select auth.uid())
      and orders.farmer_id = notifications.user_id
      and orders.quotation_id = notifications.quotation_id
  )
);

create or replace function public.confirm_quotation_order(
  p_quotation_id uuid,
  p_delivery_location text
)
returns public.orders
language plpgsql
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := (select auth.uid());
  quotation_row public.quotations;
  listing_location text;
  order_row public.orders;
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  if nullif(trim(p_delivery_location), '') is null then
    raise exception 'Delivery location is required';
  end if;

  select q.*
  into quotation_row
  from public.quotations as q
  where q.id = p_quotation_id
    and q.buyer_id = current_user_id
  for update of q;

  if not found then
    raise exception 'Quotation not found or not owned by the current buyer';
  end if;

  select pl.location
  into listing_location
  from public.produce_listings as pl
  where pl.id = quotation_row.listing_id;

  if quotation_row.status <> 'accepted' then
    raise exception 'Only accepted quotations can become orders';
  end if;

  if listing_location is null or trim(listing_location) = '' then
    raise exception 'The listing has no pickup location';
  end if;

  insert into public.orders (
    quotation_id,
    farmer_id,
    buyer_id,
    total_amount,
    pickup_location,
    delivery_location
  ) values (
    quotation_row.id,
    quotation_row.farmer_id,
    current_user_id,
    quotation_row.quantity * quotation_row.unit_price,
    listing_location,
    trim(p_delivery_location)
  )
  on conflict (quotation_id) do nothing
  returning * into order_row;

  if not found then
    select * into order_row
    from public.orders
    where orders.quotation_id = quotation_row.id
      and orders.buyer_id = current_user_id;
  end if;

  if order_row.id is null then
    raise exception 'The quotation order could not be created';
  end if;

  insert into public.notifications (
    user_id,
    quotation_id,
    order_id,
    title,
    body
  ) values (
    quotation_row.farmer_id,
    quotation_row.id,
    order_row.id,
    'Order confirmed',
    'A buyer confirmed an order for ' || coalesce((select crop from public.produce_listings where id = quotation_row.listing_id), 'produce') || '.'
  )
  on conflict (order_id, title) do nothing;

  return order_row;
end;
$$;

revoke all on function public.confirm_quotation_order(uuid, text) from public;
grant execute on function public.confirm_quotation_order(uuid, text) to authenticated;
