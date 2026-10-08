-- =============================================================================
-- Archive children instead of deleting them.
--
-- A child leaves mid-year. Until now the only option was DELETE, which cascades
-- through attendance_records, activities, absence_notices and parent links —
-- destroying exactly the history the director reports upward. Archiving keeps
-- the record and removes the child from day-to-day lists.
--
-- Run in the Supabase SQL Editor AFTER 0015.
-- =============================================================================

alter table public.children
  add column if not exists active      boolean not null default true,
  add column if not exists archived_at timestamptz;

-- Day-to-day screens all ask "the active children of this kindergarten/class".
create index if not exists idx_children_active
  on public.children (kindergarten_id, active);

-- ---------------------------------------------------------------------------
-- No RLS change needed: the admin's `for all` policy from 0001 already covers
-- this UPDATE, and children_select is unchanged — an archived child stays
-- readable by the same people as before, which is what keeps their attendance
-- history and their parent's timeline intact.
--
-- Filtering is therefore an APPLICATION concern, not a security one:
--   * teacher room / Ирц / Бүртгэх  -> active only (they are not in the room)
--   * admin lists, parent codes      -> active only, with an archived section
--   * monthly attendance report      -> ALL children, because a child who left
--                                       in March still belongs in March's report
--   * a parent's own view            -> unchanged, so they keep their history
-- ---------------------------------------------------------------------------
