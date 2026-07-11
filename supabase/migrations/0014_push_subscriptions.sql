-- =============================================================================
-- Wave 2 — Web push notifications.
-- One row per browser/device subscription. Users manage ONLY their own rows;
-- sending happens server-side (service role) after app events: absence marked,
-- incident logged, message sent, announcement posted.
-- Run in the Supabase SQL Editor AFTER 0013.
-- =============================================================================

create table if not exists public.push_subscriptions (
  id               uuid primary key default gen_random_uuid(),
  profile_id       uuid not null references public.profiles(id) on delete cascade,
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  endpoint         text not null unique,
  p256dh           text not null,
  auth             text not null,
  created_at       timestamptz not null default now()
);

create index if not exists idx_push_subs_profile
  on public.push_subscriptions (profile_id);

alter table public.push_subscriptions enable row level security;

-- Strictly self-service: you see and manage only your own devices.
create policy push_subs_own on public.push_subscriptions
  for all using (profile_id = auth.uid())
  with check (
    profile_id = auth.uid()
    and kindergarten_id = public.current_kindergarten_id()
  );
