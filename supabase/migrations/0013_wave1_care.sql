-- =============================================================================
-- Wave 1 — "The caring school": child safety info, events + RSVP, weekly menu.
--   * children: birthday / allergies / medical notes / emergency phone
--     (parents maintain these via an RPC; teachers see them for their class)
--   * events (Үйл явдал): admin-created, kindergarten-wide, with parent RSVP
--   * menus (Хоолны цэс): one row per day, admin-written, everyone reads
-- Run in the Supabase SQL Editor AFTER 0012.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- CHILD HEALTH / SAFETY INFO
-- ---------------------------------------------------------------------------
alter table public.children
  add column if not exists birthday        date,
  add column if not exists allergies       text,
  add column if not exists medical_notes   text,
  add column if not exists emergency_phone text;

-- Parents (or the admin) maintain the health fields via this RPC — a targeted
-- door, so parents still can't rename or move the child (children UPDATE
-- stays admin-only).
create or replace function public.update_child_health(
  p_child_id uuid,
  p_birthday date,
  p_allergies text,
  p_medical_notes text,
  p_emergency_phone text
)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (
    public.is_parent_of_child(p_child_id)
    or (
      public.is_admin()
      and exists (
        select 1 from public.children
        where id = p_child_id
          and kindergarten_id = public.current_kindergarten_id()
      )
    )
  ) then
    raise exception 'not authorized';
  end if;

  update public.children set
    birthday        = p_birthday,
    allergies       = nullif(trim(p_allergies), ''),
    medical_notes   = nullif(trim(p_medical_notes), ''),
    emergency_phone = nullif(trim(p_emergency_phone), '')
  where id = p_child_id;
end;
$$;

grant execute on function
  public.update_child_health(uuid, date, text, text, text)
to authenticated;

-- ---------------------------------------------------------------------------
-- EVENTS (Үйл явдал) + RSVP
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  title            text not null,
  body             text,
  event_date       date not null,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);

create index if not exists idx_events_kg_date
  on public.events (kindergarten_id, event_date);

alter table public.events enable row level security;

create policy events_select on public.events
  for select using (kindergarten_id = public.current_kindergarten_id());
create policy events_write on public.events
  for all using (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  with check (public.is_admin() and kindergarten_id = public.current_kindergarten_id());

create table if not exists public.event_rsvps (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events(id) on delete cascade,
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  profile_id       uuid not null references public.profiles(id) on delete cascade,
  status           text not null check (status in ('yes', 'no')),
  created_at       timestamptz not null default now(),
  unique (event_id, profile_id)
);

create index if not exists idx_rsvps_event on public.event_rsvps (event_id);

alter table public.event_rsvps enable row level security;

-- Any kindergarten member answers for THEMSELVES; admin sees all (for counts).
create policy rsvps_insert on public.event_rsvps
  for insert with check (
    profile_id = auth.uid()
    and kindergarten_id = public.current_kindergarten_id()
  );
create policy rsvps_update on public.event_rsvps
  for update using (profile_id = auth.uid())
  with check (profile_id = auth.uid());
create policy rsvps_select on public.event_rsvps
  for select using (
    profile_id = auth.uid()
    or (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  );

-- ---------------------------------------------------------------------------
-- WEEKLY MENU (Хоолны цэс) — one row per calendar day.
-- ---------------------------------------------------------------------------
create table if not exists public.menus (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  menu_date        date not null,
  body             text not null,
  created_at       timestamptz not null default now(),
  unique (kindergarten_id, menu_date)
);

alter table public.menus enable row level security;

create policy menus_select on public.menus
  for select using (kindergarten_id = public.current_kindergarten_id());
create policy menus_write on public.menus
  for all using (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  with check (public.is_admin() and kindergarten_id = public.current_kindergarten_id());
