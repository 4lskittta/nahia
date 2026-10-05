-- =============================================================================
-- Absence notices (Чөлөө) — the parent tells the school BEFORE the day.
--
-- Until now information only flowed one way: the teacher marked a child absent
-- and the parent got an alert. In real life the parent tells the school first
-- ("өвчтэй, маргааш ирэхгүй") — and if that conversation has no home here, it
-- stays in Messenger. This table gives it a home.
--
-- Run in the Supabase SQL Editor AFTER 0014.
-- =============================================================================

create table if not exists public.absence_notices (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  child_id         uuid not null references public.children(id) on delete cascade,
  date             date not null,
  reason           text not null check (reason in ('sick', 'family', 'travel', 'other')),
  note             text,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now(),
  -- One notice per child per day; re-declaring the same day edits it (upsert).
  unique (child_id, date)
);

create index if not exists idx_absence_notices_date
  on public.absence_notices (kindergarten_id, date);

-- ---------------------------------------------------------------------------
-- No backdating. A notice is a heads-up about today or a future day; letting a
-- parent file one for last week would quietly rewrite the attendance story.
-- (Same reasoning as the tips period stamp in 0012.)
-- ---------------------------------------------------------------------------
create or replace function public.check_absence_notice_date()
returns trigger language plpgsql as $$
begin
  if NEW.date < (now() at time zone 'Asia/Ulaanbaatar')::date then
    raise exception 'absence notice cannot be backdated';
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_absence_notice_date on public.absence_notices;
create trigger trg_absence_notice_date
  before insert or update on public.absence_notices
  for each row execute function public.check_absence_notice_date();

-- ---------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- Read: admin / the child's teacher / the child's parent — the same three-way
-- rule as attendance, so a classmate's parent sees nothing.
-- Write: ONLY the child's parent (or the admin, who can file on their behalf
-- when a parent phones the office). Teachers do not write these — a teacher
-- recording an absence is what attendance_records is for.
-- ---------------------------------------------------------------------------
alter table public.absence_notices enable row level security;

create policy absence_notices_select on public.absence_notices
  for select using (
    kindergarten_id = public.current_kindergarten_id()
    and (
      public.is_admin()
      or public.is_teacher_of_child(child_id)
      or public.is_parent_of_child(child_id)
    )
  );

create policy absence_notices_write on public.absence_notices
  for all using (
    kindergarten_id = public.current_kindergarten_id()
    and (public.is_admin() or public.is_parent_of_child(child_id))
  )
  with check (
    kindergarten_id = public.current_kindergarten_id()
    and (public.is_admin() or public.is_parent_of_child(child_id))
  );
