-- =============================================================================
-- Phase 5.5 — Brightwheel-style activity model.
-- ONE table for everything a teacher logs: photo / meal / nap / note / incident.
-- One row PER CHILD (multi-select fans out client-side, grouped by batch_id),
-- so "a parent sees only their own child's rows" is automatic — the same
-- can_access_child() rule covers routine posts and sensitive incidents alike.
--
-- Replaces daily_digests and incident_pings (dropped — pilot has no real data).
-- Attendance, messaging, storage buckets, and the platform layer are untouched.
-- Run in the Supabase SQL Editor AFTER 0006.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- ACTIVITIES
-- ---------------------------------------------------------------------------
create table if not exists public.activities (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  class_id         uuid not null references public.classes(id) on delete cascade,
  child_id         uuid not null references public.children(id) on delete cascade,
  type             text not null check (type in ('photo', 'meal', 'nap', 'note', 'incident')),
  note             text,
  -- photo location: class bucket (digest-photos) for routine types,
  -- child-scoped incident-photos bucket for incidents.
  photo_path       text,
  -- incidents: which template was tapped (label snapshotted so history survives)
  template_id      uuid references public.incident_templates(id) on delete set null,
  template_label   text,
  -- groups the per-child rows of one multi-select post
  batch_id         uuid not null default gen_random_uuid(),
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);

create index if not exists idx_activities_child on public.activities (child_id, created_at desc);
create index if not exists idx_activities_class on public.activities (class_id, created_at desc);

alter table public.activities enable row level security;

-- Read: the child's parents + their teacher + admin (can_access_child).
-- Because every row is child-scoped, incident privacy needs no special case.
create policy activities_select on public.activities
  for select using (public.can_access_child(child_id));

-- Write: the child's teacher or admin. Inserted directly by the client (the
-- per-row WITH CHECK validates every child in a fan-out batch).
create policy activities_write on public.activities
  for all using (public.can_write_child(child_id))
  with check (public.can_write_child(child_id));

-- ---------------------------------------------------------------------------
-- INCIDENT NOTIFICATIONS — same pipeline as before, now fired from activities.
-- ---------------------------------------------------------------------------
create or replace function public.handle_activity_notification()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.type = 'incident' then
    insert into public.notifications (kindergarten_id, recipient_id, type, child_id, event_date, data)
    select NEW.kindergarten_id, pcl.parent_id, 'incident', NEW.child_id,
           (NEW.created_at at time zone 'Asia/Ulaanbaatar')::date,
           jsonb_build_object('activity_id', NEW.id)
    from public.parent_child_links pcl
    where pcl.child_id = NEW.child_id;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_activity_notification on public.activities;
create trigger trg_activity_notification
  after insert on public.activities
  for each row execute function public.handle_activity_notification();

-- ---------------------------------------------------------------------------
-- DROP THE REPLACED TABLES (policies and triggers go with them).
-- ---------------------------------------------------------------------------
drop table if exists public.incident_pings;
drop table if exists public.daily_digests;
drop function if exists public.handle_incident_notification();
