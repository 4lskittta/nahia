-- =============================================================================
-- Phase 8a — Painless parent onboarding at school scale.
--   * invites become multi-use (max_uses / use_count)
--   * every child automatically gets a standing parent code (2 uses — both
--     parents — 90-day expiry), created by trigger
--   * admin shares a per-class code table; parents register themselves
-- Run in the Supabase SQL Editor AFTER 0010.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- MULTI-USE INVITES
-- ---------------------------------------------------------------------------
alter table public.invites
  add column if not exists max_uses  int not null default 1,
  add column if not exists use_count int not null default 0,
  -- auto = created by the system for a child (shown in the code table, not
  -- in the manual invites list)
  add column if not exists auto boolean not null default false;

-- Backfill: previously-redeemed single-use invites must stay exhausted.
update public.invites set use_count = max_uses where used_at is not null and use_count = 0;

-- Shared code generator (same unambiguous alphabet as before).
create or replace function public.generate_invite_code()
returns text language plpgsql as $$
declare v_code text;
begin
  loop
    v_code := (
      select string_agg(
        substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
               (floor(random() * 30) + 1)::int, 1), '')
      from generate_series(1, 8)
    );
    exit when not exists (select 1 from public.invites where code = v_code);
  end loop;
  return v_code;
end;
$$;

-- Redemption now consumes one use; the code dies when use_count hits max_uses.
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
      and use_count < max_uses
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

  update public.invites
    set use_count = use_count + 1,
        used_by = auth.uid(),
        used_at = case when use_count + 1 >= max_uses then now() else used_at end
    where id = v_invite.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- STANDING PARENT CODE PER CHILD (2 uses: both parents; 90-day expiry).
-- Created automatically the moment a child is added — no admin step at all.
-- ---------------------------------------------------------------------------
create or replace function public.handle_child_parent_invite()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.invites
    (kindergarten_id, code, role, child_id, full_name, auto, max_uses, expires_at)
  values
    (NEW.kindergarten_id, public.generate_invite_code(), 'parent', NEW.id,
     null, true, 2, now() + interval '90 days');
  return NEW;
end;
$$;

drop trigger if exists trg_child_parent_invite on public.children;
create trigger trg_child_parent_invite
  after insert on public.children
  for each row execute function public.handle_child_parent_invite();

-- Backfill: give every existing child a standing code if they lack a live one.
insert into public.invites
  (kindergarten_id, code, role, child_id, auto, max_uses, expires_at)
select c.kindergarten_id, public.generate_invite_code(), 'parent', c.id, true, 2,
       now() + interval '90 days'
from public.children c
where not exists (
  select 1 from public.invites i
  where i.child_id = c.id and i.auto and i.use_count < i.max_uses
    and (i.expires_at is null or i.expires_at > now())
);
