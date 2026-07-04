-- =============================================================================
-- Phase 1 — Foundation: tenants, roles, classes, children, links, invites
-- Multi-tenant + Row Level Security. Run this in the Supabase SQL Editor.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- TABLES
-- ---------------------------------------------------------------------------

-- Tenant root. Everything else hangs off a kindergarten.
create table if not exists public.kindergartens (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now()
);

-- One row per authenticated user. Links a Supabase auth user to a kindergarten
-- and a role. This is the pivot the whole security model turns on.
create table if not exists public.profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  role             text not null check (role in ('admin', 'teacher', 'parent')),
  full_name        text not null,
  phone            text,
  created_at       timestamptz not null default now()
);

create table if not exists public.classes (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  name             text not null,
  created_at       timestamptz not null default now()
);

-- Teachers ↔ classes (many-to-many). kindergarten_id is denormalized so RLS
-- checks stay cheap and simple.
create table if not exists public.teacher_class_assignments (
  id               uuid primary key default gen_random_uuid(),
  teacher_id       uuid not null references public.profiles(id) on delete cascade,
  class_id         uuid not null references public.classes(id) on delete cascade,
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  created_at       timestamptz not null default now(),
  unique (teacher_id, class_id)
);

create table if not exists public.children (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  class_id         uuid not null references public.classes(id) on delete restrict,
  full_name        text not null,
  -- Whether this child may appear in group photos. Set at signup, respected later.
  photo_consent    boolean not null default false,
  created_at       timestamptz not null default now()
);

-- Parents ↔ children (a child can have 2 parents; a parent can have 2 kids).
create table if not exists public.parent_child_links (
  id               uuid primary key default gen_random_uuid(),
  parent_id        uuid not null references public.profiles(id) on delete cascade,
  child_id         uuid not null references public.children(id) on delete cascade,
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  created_at       timestamptz not null default now(),
  unique (parent_id, child_id)
);

-- Onboarding codes an admin hands to a teacher/parent. Redeeming one creates the
-- person's profile and (for parents) the child link / (for teachers) the class link.
create table if not exists public.invites (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  code             text not null unique,
  role             text not null check (role in ('teacher', 'parent')),
  class_id         uuid references public.classes(id) on delete cascade,   -- for teachers
  child_id         uuid references public.children(id) on delete cascade,  -- for parents
  full_name        text,                                                   -- optional pre-fill
  created_by       uuid references public.profiles(id) on delete set null,
  used_by          uuid references public.profiles(id) on delete set null,
  used_at          timestamptz,
  expires_at       timestamptz,
  created_at       timestamptz not null default now()
);

-- Indexes for the columns RLS policies filter on.
create index if not exists idx_profiles_kg           on public.profiles (kindergarten_id);
create index if not exists idx_classes_kg            on public.classes (kindergarten_id);
create index if not exists idx_tca_teacher           on public.teacher_class_assignments (teacher_id);
create index if not exists idx_tca_class             on public.teacher_class_assignments (class_id);
create index if not exists idx_children_class        on public.children (class_id);
create index if not exists idx_children_kg           on public.children (kindergarten_id);
create index if not exists idx_pcl_parent            on public.parent_child_links (parent_id);
create index if not exists idx_pcl_child             on public.parent_child_links (child_id);
create index if not exists idx_invites_code          on public.invites (code);

-- ---------------------------------------------------------------------------
-- HELPER FUNCTIONS (SECURITY DEFINER)
-- These read the current user's profile WITHOUT triggering RLS, which both
-- avoids infinite recursion in profile policies and keeps policies readable.
-- ---------------------------------------------------------------------------

create or replace function public.current_kindergarten_id()
returns uuid language sql security definer stable set search_path = public as $$
  select kindergarten_id from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- True if the current user is a teacher assigned to the given child's class.
create or replace function public.is_teacher_of_child(p_child_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1
    from public.children c
    join public.teacher_class_assignments tca on tca.class_id = c.class_id
    where c.id = p_child_id and tca.teacher_id = auth.uid()
  );
$$;

-- True if the current user is a linked parent of the given child.
create or replace function public.is_parent_of_child(p_child_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.parent_child_links
    where child_id = p_child_id and parent_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- ONBOARDING RPCs (SECURITY DEFINER — the only way profiles get created)
-- ---------------------------------------------------------------------------

-- Director self-serve: a logged-in user with no profile creates a kindergarten
-- and becomes its admin.
create or replace function public.create_kindergarten(p_name text, p_admin_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_kg_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'profile already exists';
  end if;

  insert into public.kindergartens (name) values (p_name) returning id into v_kg_id;
  insert into public.profiles (id, kindergarten_id, role, full_name)
    values (auth.uid(), v_kg_id, 'admin', p_admin_name);
  return v_kg_id;
end;
$$;

-- Teacher/parent onboarding: redeem an invite code to create the profile and the
-- appropriate link. Uses FOR UPDATE to prevent two people redeeming one code.
create or replace function public.redeem_invite(p_code text, p_full_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v_invite public.invites%rowtype;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'profile already exists';
  end if;

  select * into v_invite from public.invites
    where upper(code) = upper(trim(p_code))
      and used_at is null
      and (expires_at is null or expires_at > now())
    for update;

  if not found then raise exception 'invalid or expired invite'; end if;

  insert into public.profiles (id, kindergarten_id, role, full_name)
    values (auth.uid(), v_invite.kindergarten_id, v_invite.role,
            coalesce(nullif(trim(p_full_name), ''), v_invite.full_name, ''));

  if v_invite.role = 'parent' and v_invite.child_id is not null then
    insert into public.parent_child_links (parent_id, child_id, kindergarten_id)
      values (auth.uid(), v_invite.child_id, v_invite.kindergarten_id)
      on conflict do nothing;
  elsif v_invite.role = 'teacher' and v_invite.class_id is not null then
    insert into public.teacher_class_assignments (teacher_id, class_id, kindergarten_id)
      values (auth.uid(), v_invite.class_id, v_invite.kindergarten_id)
      on conflict do nothing;
  end if;

  update public.invites set used_at = now(), used_by = auth.uid() where id = v_invite.id;
end;
$$;

-- Admin creates an invite and gets back a short, human-friendly code.
create or replace function public.create_invite(
  p_role text, p_class_id uuid, p_child_id uuid, p_full_name text
)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_kg_id uuid := public.current_kindergarten_id();
  v_code  text;
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  if p_role not in ('teacher', 'parent') then raise exception 'invalid role'; end if;

  -- Validate any referenced class/child belongs to the admin's kindergarten.
  if p_class_id is not null and not exists (
    select 1 from public.classes where id = p_class_id and kindergarten_id = v_kg_id
  ) then raise exception 'class not in your kindergarten'; end if;

  if p_child_id is not null and not exists (
    select 1 from public.children where id = p_child_id and kindergarten_id = v_kg_id
  ) then raise exception 'child not in your kindergarten'; end if;

  -- Generate an unambiguous 8-char code (no 0/O/1/I).
  loop
    v_code := (
      select string_agg(
        substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
               (floor(random() * 30) + 1)::int, 1), '')
      from generate_series(1, 8)
    );
    exit when not exists (select 1 from public.invites where code = v_code);
  end loop;

  insert into public.invites (kindergarten_id, code, role, class_id, child_id, full_name, created_by)
    values (v_kg_id, v_code, p_role, p_class_id, p_child_id, nullif(trim(p_full_name), ''), auth.uid());

  return v_code;
end;
$$;

grant execute on function
  public.create_kindergarten(text, text),
  public.redeem_invite(text, text),
  public.create_invite(text, uuid, uuid, text)
to authenticated;

-- ---------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- Enable on every table. With RLS on and no matching policy, access is DENIED.
-- ---------------------------------------------------------------------------

alter table public.kindergartens             enable row level security;
alter table public.profiles                  enable row level security;
alter table public.classes                   enable row level security;
alter table public.teacher_class_assignments enable row level security;
alter table public.children                  enable row level security;
alter table public.parent_child_links        enable row level security;
alter table public.invites                   enable row level security;

-- kindergartens: you can only see (and, if admin, edit) your own kindergarten.
create policy kg_select on public.kindergartens
  for select using (id = public.current_kindergarten_id());
create policy kg_update on public.kindergartens
  for update using (public.is_admin() and id = public.current_kindergarten_id())
  with check (public.is_admin() and id = public.current_kindergarten_id());

-- profiles: read your own row; admins read everyone in their kindergarten.
create policy profiles_select_own on public.profiles
  for select using (id = auth.uid());
create policy profiles_select_admin on public.profiles
  for select using (public.is_admin() and kindergarten_id = public.current_kindergarten_id());
-- update your own row; admins update anyone in their kindergarten.
create policy profiles_update_own on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_update_admin on public.profiles
  for update using (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  with check (public.is_admin() and kindergarten_id = public.current_kindergarten_id());
-- (No INSERT policy: profiles are only created by the SECURITY DEFINER RPCs.)

-- classes: everyone in the kindergarten can read; only admins write.
create policy classes_select on public.classes
  for select using (kindergarten_id = public.current_kindergarten_id());
create policy classes_write on public.classes
  for all using (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  with check (public.is_admin() and kindergarten_id = public.current_kindergarten_id());

-- teacher_class_assignments: readable within the kindergarten; only admins write.
create policy tca_select on public.teacher_class_assignments
  for select using (kindergarten_id = public.current_kindergarten_id());
create policy tca_write on public.teacher_class_assignments
  for all using (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  with check (public.is_admin() and kindergarten_id = public.current_kindergarten_id());

-- children: THE core rule. Admin sees all in kindergarten; a teacher sees only
-- children in their assigned classes; a parent sees only their own children.
create policy children_select on public.children
  for select using (
    kindergarten_id = public.current_kindergarten_id()
    and (
      public.is_admin()
      or public.is_teacher_of_child(id)
      or public.is_parent_of_child(id)
    )
  );
create policy children_write on public.children
  for all using (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  with check (public.is_admin() and kindergarten_id = public.current_kindergarten_id());

-- parent_child_links: a parent sees their own links; admins see all in kindergarten.
create policy pcl_select on public.parent_child_links
  for select using (
    parent_id = auth.uid()
    or (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  );
create policy pcl_write on public.parent_child_links
  for all using (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  with check (public.is_admin() and kindergarten_id = public.current_kindergarten_id());

-- invites: only admins of the kindergarten can list/revoke them. Redemption is
-- done through the SECURITY DEFINER RPC, so redeemers need no direct SELECT.
create policy invites_admin_all on public.invites
  for all using (public.is_admin() and kindergarten_id = public.current_kindergarten_id())
  with check (public.is_admin() and kindergarten_id = public.current_kindergarten_id());
