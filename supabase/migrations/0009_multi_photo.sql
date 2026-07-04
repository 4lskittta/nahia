-- =============================================================================
-- Phase 7b — Multi-photo activities: teachers post several photos in one go
-- (Brightwheel parity). photo_path (single) becomes photo_paths (array).
-- Run in the Supabase SQL Editor AFTER 0008.
-- =============================================================================

alter table public.activities
  add column if not exists photo_paths text[] not null default '{}';

-- Carry over any existing single photos.
update public.activities
  set photo_paths = array[photo_path]
  where photo_path is not null and photo_paths = '{}';

alter table public.activities drop column if exists photo_path;
