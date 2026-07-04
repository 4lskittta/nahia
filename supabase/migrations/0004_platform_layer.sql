-- =============================================================================
-- Phase 3.5 — Platform layer: the SaaS owner above all kindergartens.
--   * platform_admins        — who operates the platform (you)
--   * kindergartens.status   — trial / active / suspended + trial_ends_at
--   * director_invites       — platform-level codes; the ONLY way to create a
--                              kindergarten now (no more open director signup)
--   * platform RPCs          — overview (aggregate counts only), status control
-- Run in the Supabase SQL Editor AFTER 0003.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PLATFORM ADMINS
-- ---------------------------------------------------------------------------
create table if not exists public.platform_admins (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email       text,
  created_at  timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

-- A platform admin can see their own row (the app uses this to route them).
-- Nobody can INSERT via the API — rows are added only via SQL (below).
create policy platform_admins_select_self on public.platform_admins
  for select using (user_id = auth.uid());

create or replace function public.is_platform_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- KINDERGARTEN COMMERCIAL STATE
-- ---------------------------------------------------------------------------
alter table public.kindergartens
  add column if not exists status text not null default 'trial'
    check (status in ('trial', 'active', 'suspended')),
  add column if not exists trial_ends_at date,
  add column if not exists notes text;

-- Backfill existing rows: 30-day trial from creation.
update public.kindergartens
  set trial_ends_at = (created_at + interval '30 days')::date
  where trial_ends_at is null;

-- Platform admin can see and manage every kindergarten.
create policy kg_platform_select on public.kindergartens
  for select using (public.is_platform_admin());
create policy kg_platform_update on public.kindergartens
  for update using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- DIRECTOR INVITES (platform-level; NOT tenant-scoped like public.invites)
-- ---------------------------------------------------------------------------
create table if not exists public.director_invites (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique,
  note                  text,             -- e.g. kindergarten/director name, for your records
  created_by            uuid references auth.users(id) on delete set null,
  used_by               uuid references auth.users(id) on delete set null,
  used_kindergarten_id  uuid references public.kindergartens(id) on delete set null,
  used_at               timestamptz,
  expires_at            timestamptz,
  created_at            timestamptz not null default now()
);

alter table public.director_invites enable row level security;

-- Only platform admins touch these directly; redemption goes through the RPC.
create policy director_invites_platform on public.director_invites
  for all using (public.is_platform_admin())
  with check (public.is_platform_admin());

-- ---------------------------------------------------------------------------
-- GATED KINDERGARTEN CREATION
-- The old open signature is removed; a valid director code is now required.
-- ---------------------------------------------------------------------------
drop function if exists public.create_kindergarten(text, text);

create or replace function public.create_kindergarten(
  p_code text, p_name text, p_admin_name text
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_invite public.director_invites%rowtype;
  v_kg_id  uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'profile already exists';
  end if;

  select * into v_invite from public.director_invites
    where upper(code) = upper(trim(p_code))
      and used_at is null
      and (expires_at is null or expires_at > now())
    for update;

  if not found then raise exception 'invalid or expired director code'; end if;

  insert into public.kindergartens (name, status, trial_ends_at)
    values (p_name, 'trial', (now() + interval '30 days')::date)
    returning id into v_kg_id;

  insert into public.profiles (id, kindergarten_id, role, full_name)
    values (auth.uid(), v_kg_id, 'admin', p_admin_name);

  update public.director_invites
    set used_at = now(), used_by = auth.uid(), used_kindergarten_id = v_kg_id
    where id = v_invite.id;

  return v_kg_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- PLATFORM RPCs
-- ---------------------------------------------------------------------------

-- Mint a director code (platform admin only).
create or replace function public.create_director_invite(p_note text)
returns text language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;

  loop
    v_code := (
      select string_agg(
        substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
               (floor(random() * 30) + 1)::int, 1), '')
      from generate_series(1, 8)
    );
    exit when not exists (select 1 from public.director_invites where code = v_code);
  end loop;

  insert into public.director_invites (code, note, created_by)
    values (v_code, nullif(trim(p_note), ''), auth.uid());
  return v_code;
end;
$$;

-- Change a kindergarten's status (platform admin only).
create or replace function public.set_kindergarten_status(
  p_kindergarten_id uuid, p_status text
)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  if p_status not in ('trial', 'active', 'suspended') then
    raise exception 'invalid status';
  end if;
  update public.kindergartens set status = p_status where id = p_kindergarten_id;
end;
$$;

-- Aggregate overview: counts ONLY — the platform never reads child data.
create or replace function public.platform_overview()
returns table (
  id uuid, name text, status text, trial_ends_at date, created_at timestamptz,
  teacher_count bigint, parent_count bigint, child_count bigint
)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  return query
    select k.id, k.name, k.status, k.trial_ends_at, k.created_at,
      (select count(*) from public.profiles p where p.kindergarten_id = k.id and p.role = 'teacher'),
      (select count(*) from public.profiles p where p.kindergarten_id = k.id and p.role = 'parent'),
      (select count(*) from public.children c where c.kindergarten_id = k.id)
    from public.kindergartens k
    order by k.created_at desc;
end;
$$;

-- Delete a kindergarten entirely (cascades to all its data). For cleaning up
-- test/demo tenants. NOTE: auth.users accounts are not deleted (harmless —
-- those users simply land back on onboarding).
create or replace function public.delete_kindergarten(p_kindergarten_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized'; end if;
  delete from public.kindergartens where id = p_kindergarten_id;
end;
$$;

grant execute on function
  public.create_kindergarten(text, text, text),
  public.create_director_invite(text),
  public.set_kindergarten_status(uuid, text),
  public.platform_overview(),
  public.delete_kindergarten(uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- BOOTSTRAP: grant platform access to the owner's account.
-- REGISTER with this email in the app FIRST, then run (rerunnable, idempotent).
-- ---------------------------------------------------------------------------
insert into public.platform_admins (user_id, email)
select id, email from auth.users where email = '4lskitta@gmail.com'
on conflict (user_id) do nothing;
