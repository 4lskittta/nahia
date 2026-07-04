-- =============================================================================
-- Phase 4 — Incident pings (child-specific messages to parents)
--   * incident_templates — pre-written Mongolian one-tap messages (seeded)
--   * incident_pings     — template + optional note + optional PRIVATE photo
--   * notifications      — new 'incident' type, created by trigger
--   * incident-photos    — private bucket, visible ONLY to that child's circle
-- Run in the Supabase SQL Editor AFTER 0004.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- CHILD-ACCESS HELPERS (SECURITY DEFINER) — table + storage RLS share these.
-- ---------------------------------------------------------------------------

-- Can the current user WRITE about this child? (their teacher, or kg admin)
create or replace function public.can_write_child(p_child_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.children c
    where c.id = p_child_id
      and (
        (public.is_admin() and c.kindergarten_id = public.current_kindergarten_id())
        or public.is_teacher_of_child(p_child_id)
      )
  );
$$;

-- Can the current user READ this child's private content? (+ their parents)
create or replace function public.can_access_child(p_child_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select public.can_write_child(p_child_id) or public.is_parent_of_child(p_child_id);
$$;

-- ---------------------------------------------------------------------------
-- TEMPLATES — built-ins have kindergarten_id NULL (visible to everyone);
-- admins can add their own kindergarten's custom templates later.
-- ---------------------------------------------------------------------------
create table if not exists public.incident_templates (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid references public.kindergartens(id) on delete cascade,
  label            text not null,
  sort_order       int not null default 100,
  active           boolean not null default true,
  created_at       timestamptz not null default now()
);

alter table public.incident_templates enable row level security;

create policy templates_select on public.incident_templates
  for select using (
    kindergarten_id is null
    or kindergarten_id = public.current_kindergarten_id()
  );
create policy templates_write on public.incident_templates
  for all using (
    public.is_admin() and kindergarten_id = public.current_kindergarten_id()
  )
  with check (
    public.is_admin() and kindergarten_id = public.current_kindergarten_id()
  );

-- Seed the built-in Mongolian templates (idempotent via fixed labels).
insert into public.incident_templates (label, sort_order)
select label, ord from (values
  ('Өнөөдөр хоол бага идсэн', 10),
  ('Бага зэрэг унасан, зүгээр байгаа', 20),
  ('Нөөц хувцас авчирна уу', 30),
  ('Бие нь сайнгүй байна, ирж авна уу', 40),
  ('Халуурч байна', 50),
  ('Өнөөдөр маш сайн байлаа', 60),
  ('Унтаж амарсангүй', 70),
  ('Эм/витамин өгөх цаг болсон эсэхийг лавлана уу', 80)
) as v(label, ord)
where not exists (
  select 1 from public.incident_templates t
  where t.label = v.label and t.kindergarten_id is null
);

-- ---------------------------------------------------------------------------
-- INCIDENT PINGS
-- ---------------------------------------------------------------------------
create table if not exists public.incident_pings (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  child_id         uuid not null references public.children(id) on delete cascade,
  template_id      uuid references public.incident_templates(id) on delete set null,
  template_label   text not null,   -- snapshot, so history survives template edits
  note             text,
  photo_path       text,            -- object in the PRIVATE incident-photos bucket
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);

create index if not exists idx_incidents_child
  on public.incident_pings (child_id, created_at desc);

alter table public.incident_pings enable row level security;

-- THE core privacy rule: only the child's teacher/admin/parents. A parent of a
-- classmate sees nothing — incident photos are NOT class content.
create policy incidents_select on public.incident_pings
  for select using (public.can_access_child(child_id));
create policy incidents_write on public.incident_pings
  for all using (public.can_write_child(child_id))
  with check (public.can_write_child(child_id));

-- ---------------------------------------------------------------------------
-- NOTIFICATIONS: allow the new 'incident' type, and notify parents on insert.
-- ---------------------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (type in ('attendance_absent', 'incident'));

create or replace function public.handle_incident_notification()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (kindergarten_id, recipient_id, type, child_id, event_date, data)
  select NEW.kindergarten_id, pcl.parent_id, 'incident', NEW.child_id,
         (NEW.created_at at time zone 'Asia/Ulaanbaatar')::date,
         jsonb_build_object('incident_id', NEW.id)
  from public.parent_child_links pcl
  where pcl.child_id = NEW.child_id;
  return NEW;
end;
$$;

drop trigger if exists trg_incident_notification on public.incident_pings;
create trigger trg_incident_notification
  after insert on public.incident_pings
  for each row execute function public.handle_incident_notification();

-- ---------------------------------------------------------------------------
-- STORAGE — private bucket; path "{child_id}/{file}". Unlike digest photos
-- (class-wide), these are visible only to the child's own circle.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('incident-photos', 'incident-photos', false)
on conflict (id) do nothing;

create policy "incident photos read" on storage.objects
  for select using (
    bucket_id = 'incident-photos'
    and public.can_access_child(((storage.foldername(name))[1])::uuid)
  );
create policy "incident photos insert" on storage.objects
  for insert with check (
    bucket_id = 'incident-photos'
    and public.can_write_child(((storage.foldername(name))[1])::uuid)
  );
create policy "incident photos update" on storage.objects
  for update using (
    bucket_id = 'incident-photos'
    and public.can_write_child(((storage.foldername(name))[1])::uuid)
  );
create policy "incident photos delete" on storage.objects
  for delete using (
    bucket_id = 'incident-photos'
    and public.can_write_child(((storage.foldername(name))[1])::uuid)
  );
