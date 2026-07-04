-- =============================================================================
-- Phase 6 — Announcements (Зарлал): school-wide posts by the admin.
-- Visible to every member of the kindergarten (teachers + parents).
-- Read receipts reuse read_receipts (target_type 'announcement' was reserved
-- for this back in 0003). Run in the Supabase SQL Editor AFTER 0007.
-- =============================================================================

create table if not exists public.announcements (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  title            text not null,
  body             text,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);

create index if not exists idx_announcements_kg
  on public.announcements (kindergarten_id, created_at desc);

alter table public.announcements enable row level security;

-- Everyone in the kindergarten reads them; only the admin writes them.
create policy announcements_select on public.announcements
  for select using (kindergarten_id = public.current_kindergarten_id());
create policy announcements_write on public.announcements
  for all using (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  with check (public.is_admin() and kindergarten_id = public.current_kindergarten_id());
