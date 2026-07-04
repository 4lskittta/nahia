-- =============================================================================
-- Phase 2 — Attendance (Ирц) + a general in-app notifications system
-- Run this in the Supabase SQL Editor AFTER 0001.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- ATTENDANCE
-- One row per child per day. Re-saving the day updates the same row.
-- ---------------------------------------------------------------------------
create table if not exists public.attendance_records (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  class_id         uuid not null references public.classes(id) on delete cascade,
  child_id         uuid not null references public.children(id) on delete cascade,
  date             date not null,
  status           text not null check (status in ('present', 'absent')),
  marked_by        uuid references public.profiles(id) on delete set null,
  marked_at        timestamptz not null default now(),
  unique (child_id, date)
);

create index if not exists idx_attendance_child on public.attendance_records (child_id);
create index if not exists idx_attendance_class_date on public.attendance_records (class_id, date);

-- ---------------------------------------------------------------------------
-- NOTIFICATIONS (general purpose; reused by later phases)
-- Text is NOT stored here — the UI renders it from the Mongolian dictionary
-- using `type` + `child_id`, so notifications stay translatable.
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  recipient_id     uuid not null references public.profiles(id) on delete cascade,
  type             text not null check (type in ('attendance_absent')),
  child_id         uuid references public.children(id) on delete cascade,
  event_date       date,
  data             jsonb not null default '{}',
  read_at          timestamptz,
  created_at       timestamptz not null default now()
);

create index if not exists idx_notifications_recipient
  on public.notifications (recipient_id, read_at);

-- Idempotency: at most one absence alert per parent per child per day, so
-- re-saving attendance never spams duplicates.
create unique index if not exists uniq_attendance_absent_notif
  on public.notifications (recipient_id, type, child_id, event_date)
  where type = 'attendance_absent';

-- ---------------------------------------------------------------------------
-- ABSENCE → NOTIFICATION (logic lives in the DB, per our golden rules)
-- When a child is marked absent, alert every linked parent. If the same day is
-- later corrected to present, remove the alert.
-- ---------------------------------------------------------------------------
create or replace function public.handle_attendance_notification()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.status = 'absent' then
    insert into public.notifications (kindergarten_id, recipient_id, type, child_id, event_date)
    select NEW.kindergarten_id, pcl.parent_id, 'attendance_absent', NEW.child_id, NEW.date
    from public.parent_child_links pcl
    where pcl.child_id = NEW.child_id
    on conflict (recipient_id, type, child_id, event_date)
      where type = 'attendance_absent' do nothing;
  else
    delete from public.notifications
    where type = 'attendance_absent'
      and child_id = NEW.child_id
      and event_date = NEW.date;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_attendance_notification on public.attendance_records;
create trigger trg_attendance_notification
  after insert or update on public.attendance_records
  for each row execute function public.handle_attendance_notification();

-- ---------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------------
alter table public.attendance_records enable row level security;
alter table public.notifications      enable row level security;

-- attendance: readable by admin / the class's teacher / the child's parent.
create policy attendance_select on public.attendance_records
  for select using (
    kindergarten_id = public.current_kindergarten_id()
    and (
      public.is_admin()
      or public.is_teacher_of_child(child_id)
      or public.is_parent_of_child(child_id)
    )
  );

-- attendance: only admin or the child's teacher may create/update/delete.
create policy attendance_write on public.attendance_records
  for all using (
    kindergarten_id = public.current_kindergarten_id()
    and (public.is_admin() or public.is_teacher_of_child(child_id))
  )
  with check (
    kindergarten_id = public.current_kindergarten_id()
    and (public.is_admin() or public.is_teacher_of_child(child_id))
  );

-- notifications: you only ever see your own; you may mark them read.
-- (Rows are created only by the SECURITY DEFINER trigger — no client INSERT.)
create policy notifications_select on public.notifications
  for select using (recipient_id = auth.uid());
create policy notifications_update on public.notifications
  for update using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());
