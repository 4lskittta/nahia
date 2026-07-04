-- =============================================================================
-- Phase 3 — Daily digest (Өдрийн тойм) + Storage for photos + read receipts
-- Run in the Supabase SQL Editor AFTER 0002.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- CLASS-ACCESS HELPERS (SECURITY DEFINER) — used by both table and storage RLS.
-- ---------------------------------------------------------------------------

-- The current user's role (defined here because RLS policies below reference it).
create or replace function public.current_role_name()
returns text language sql security definer stable set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

-- Can the current user WRITE for this class? (its teacher, or the kg admin)
create or replace function public.can_write_class(p_class_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.classes cl
    where cl.id = p_class_id
      and (
        (public.is_admin() and cl.kindergarten_id = public.current_kindergarten_id())
        or exists (
          select 1 from public.teacher_class_assignments t
          where t.class_id = cl.id and t.teacher_id = auth.uid()
        )
      )
  );
$$;

-- Can the current user READ this class's content? (write access, or a parent
-- with a child in the class)
create or replace function public.can_access_class(p_class_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select
    public.can_write_class(p_class_id)
    or exists (
      select 1
      from public.children c
      join public.parent_child_links pcl on pcl.child_id = c.id
      where c.class_id = p_class_id and pcl.parent_id = auth.uid()
    );
$$;

-- ---------------------------------------------------------------------------
-- DAILY DIGESTS — one per class per day (upsert re-saves in place).
-- Photos are stored in Storage; we keep only their object paths here.
-- ---------------------------------------------------------------------------
create table if not exists public.daily_digests (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  class_id         uuid not null references public.classes(id) on delete cascade,
  date             date not null,
  mood             text check (mood in ('great', 'good', 'calm', 'tired')),
  note             text,
  meal_photo_path  text,
  group_photo_path text,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (class_id, date)
);

create index if not exists idx_digests_class_date
  on public.daily_digests (class_id, date desc);

alter table public.daily_digests enable row level security;

create policy digests_select on public.daily_digests
  for select using (public.can_access_class(class_id));
create policy digests_write on public.daily_digests
  for all using (public.can_write_class(class_id))
  with check (public.can_write_class(class_id));

-- ---------------------------------------------------------------------------
-- READ RECEIPTS — generic "I saw this" marker, reused by later phases.
-- ---------------------------------------------------------------------------
create table if not exists public.read_receipts (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  profile_id       uuid not null references public.profiles(id) on delete cascade,
  target_type      text not null check (target_type in ('digest', 'incident', 'announcement')),
  target_id        uuid not null,
  read_at          timestamptz not null default now(),
  unique (profile_id, target_type, target_id)
);

create index if not exists idx_receipts_target
  on public.read_receipts (target_type, target_id);

alter table public.read_receipts enable row level security;

-- You always see your own receipts; admins and teachers can see receipts within
-- their kindergarten (so a teacher knows who read a digest).
create policy receipts_select on public.read_receipts
  for select using (
    profile_id = auth.uid()
    or (
      kindergarten_id = public.current_kindergarten_id()
      and public.current_role_name() in ('admin', 'teacher')
    )
  );
-- You may only record your OWN receipt.
create policy receipts_insert on public.read_receipts
  for insert with check (
    profile_id = auth.uid()
    and kindergarten_id = public.current_kindergarten_id()
  );

-- ---------------------------------------------------------------------------
-- STORAGE — private bucket for digest photos. Access mirrors the table RLS,
-- keyed on the class_id in the object path: "{class_id}/{date}/{file}".
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('digest-photos', 'digest-photos', false)
on conflict (id) do nothing;

-- Read: anyone who can access the class (admin/teacher/parent). We hand out
-- short-lived SIGNED urls in the app; the bucket itself is never public.
create policy "digest photos read" on storage.objects
  for select using (
    bucket_id = 'digest-photos'
    and public.can_access_class(((storage.foldername(name))[1])::uuid)
  );

-- Write/replace/delete: only the class's teacher or the kg admin.
create policy "digest photos insert" on storage.objects
  for insert with check (
    bucket_id = 'digest-photos'
    and public.can_write_class(((storage.foldername(name))[1])::uuid)
  );
create policy "digest photos update" on storage.objects
  for update using (
    bucket_id = 'digest-photos'
    and public.can_write_class(((storage.foldername(name))[1])::uuid)
  );
create policy "digest photos delete" on storage.objects
  for delete using (
    bucket_id = 'digest-photos'
    and public.can_write_class(((storage.foldername(name))[1])::uuid)
  );
