-- Allow a farmer to notify the buyer of a quotation decision.
-- RLS remains enabled and the farmer must own the quotation being referenced.

alter table public.notifications enable row level security;
alter table public.notifications
  add column if not exists quotation_id uuid references public.quotations(id) on delete cascade;
grant select, insert on table public.notifications to authenticated;
revoke all on table public.notifications from anon;

-- Replace the original broad-name policy with explicit authenticated read
-- policies. Buyers and farmers can read only their own rows; admins retain
-- trusted app_metadata-based access.
drop policy if exists "users access own notifications" on public.notifications;
drop policy if exists "authenticated users read own notifications" on public.notifications;
drop policy if exists "admins read notifications" on public.notifications;

create policy "authenticated users read own notifications"
on public.notifications
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "admins read notifications"
on public.notifications
for select
to authenticated
using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- A quotation can generate at most one notification for each decision title.
-- This makes repeated acceptance requests idempotent at the database level.
create unique index if not exists notifications_quotation_title_unique
  on public.notifications (quotation_id, title);

drop policy if exists "farmers notify quotation buyers"
on public.notifications;

create policy "farmers notify quotation buyers"
on public.notifications
for insert
to authenticated
with check (
  exists (
    select 1
    from public.quotations
    where quotations.buyer_id = notifications.user_id
      and quotations.farmer_id = (select auth.uid())
      and quotations.id = notifications.quotation_id
  )
);
