# FarmLink

FarmLink is a Next.js App Router MVP for agricultural B2B commerce: producers manage listings, buyers discover inventory and logistics providers can be assigned to orders.

## Current implementation

- [x] Responsive farmer workspace dashboard with listing search, activity, order pipeline and responsive navigation
- [x] Role-aware data model for farmers, buyers, logistics providers and admins
- [x] Supabase migration with constraints, indexes and RLS policies for profiles, listings, requirements, quotations, orders and notifications
- [x] Environment template that keeps service-role credentials out of the browser
- [x] Independent voice-service deployment boundary and supported language contract (Kannada, Hindi, English, Telugu)
- [x] Supabase browser/server clients, Next.js 16 proxy session refresh, protected dashboard redirects, and logout
- [x] Registration, login, email verification callback, forgot password and password reset flows
- [x] Authenticated profile hydration in the existing dashboard and role-safe profile policies
- [x] Farmer listing CRUD, status controls, live dashboard metrics, buyer marketplace filters, listing detail, and quotation requests
- [ ] Buyer, logistics and admin route experiences

## Run

1. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` plus `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the existing legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` is accepted as a compatibility fallback).
2. In Supabase Auth URL Configuration, set Site URL to your app origin and add `<APP_ORIGIN>/auth/callback` to Redirect URLs.
3. Apply `supabase/migrations/202612080001_farm_link_core.sql` to the Supabase project.
4. Run `npm run dev`.

No `service_role` key is required by this application. Never put one in `.env.local`, a `NEXT_PUBLIC_` variable, or client code. Email verification and password reset delivery must be enabled in the Supabase Auth provider settings.

The current UI is configuration-safe: it does not claim auth or persistence succeeded without a connected Supabase project.
