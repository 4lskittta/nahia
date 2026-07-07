-- =============================================================================
-- Phase 8b — Appreciation (Талархал), ANONYMOUS school-pooled model.
--
-- Goal: a teacher must NOT be able to tell who tipped (to avoid unequal
-- treatment of children). So money never goes parent→teacher directly. Instead:
--   * Parents pay the SCHOOL's tip QR (their own bank) and DECLARE it in-app.
--   * A teacher only ever sees her CLOSED-month anonymized TOTAL (no names, no
--     timing) — revealed after the month ends.
--   * The director sees per-teacher totals to pay out monthly. The teacher's
--     visible total is the check that keeps the director honest.
-- The platform never touches the money (zero liability at pilot scale).
-- Run in the Supabase SQL Editor AFTER 0011.
-- =============================================================================

-- Per-kindergarten switch + the school's single tip QR (set by the director).
alter table public.kindergartens
  add column if not exists tips_enabled boolean not null default false,
  add column if not exists tip_qr_path  text,
  add column if not exists tip_note     text;   -- e.g. "Хаан банк · Нарлаг ЦЭ"

-- Admin toggles tips for their own kindergarten.
create or replace function public.set_tips_enabled(p_enabled boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  update public.kindergartens
    set tips_enabled = p_enabled
    where id = public.current_kindergarten_id();
end;
$$;

-- ---------------------------------------------------------------------------
-- TIPS LEDGER — one row per parent declaration. Raw rows are NEVER exposed to
-- teachers (only aggregates via RPC), so timing/amount/identity stay hidden.
-- ---------------------------------------------------------------------------
create table if not exists public.tips (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  teacher_id       uuid not null references public.profiles(id) on delete cascade,
  parent_id        uuid not null references public.profiles(id) on delete cascade,
  amount           integer not null check (amount > 0),   -- MNT
  period           text not null,                         -- 'YYYY-MM' (Ulaanbaatar)
  created_at       timestamptz not null default now()
);

create index if not exists idx_tips_teacher on public.tips (teacher_id, period);
create index if not exists idx_tips_kg on public.tips (kindergarten_id, period);

-- Force the period to the current Ulaanbaatar month so it can't be backdated.
create or replace function public.set_tip_period()
returns trigger language plpgsql set search_path = public as $$
begin
  NEW.period := to_char((now() at time zone 'Asia/Ulaanbaatar'), 'YYYY-MM');
  return NEW;
end;
$$;

drop trigger if exists trg_tip_period on public.tips;
create trigger trg_tip_period
  before insert on public.tips
  for each row execute function public.set_tip_period();

alter table public.tips enable row level security;

-- A parent declares their OWN tip for a teacher of their child's class.
create policy tips_insert on public.tips
  for insert with check (
    parent_id = auth.uid()
    and kindergarten_id = public.current_kindergarten_id()
    and public.is_message_counterpart(teacher_id)
  );
-- Parents can see/withdraw only their OWN declarations. NObody else reads raw
-- rows (teachers/admins get aggregates through the RPCs below).
create policy tips_select_own on public.tips
  for select using (parent_id = auth.uid());
create policy tips_delete_own on public.tips
  for delete using (parent_id = auth.uid());

-- Teacher's anonymized totals — CLOSED months only (current month hidden so she
-- can't infer timing). No names, no rows — just period + sum.
create or replace function public.teacher_tip_totals()
returns table (period text, total bigint)
language sql security definer stable set search_path = public as $$
  select period, sum(amount)::bigint
  from public.tips
  where teacher_id = auth.uid()
    and period < to_char((now() at time zone 'Asia/Ulaanbaatar'), 'YYYY-MM')
  group by period
  order by period desc;
$$;

-- Director's payout view — per teacher, per month (no parent identities).
create or replace function public.admin_tip_totals()
returns table (teacher_id uuid, teacher_name text, period text, total bigint)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not authorized'; end if;
  return query
    select t.teacher_id, p.full_name, t.period, sum(t.amount)::bigint
    from public.tips t
    join public.profiles p on p.id = t.teacher_id
    where t.kindergarten_id = public.current_kindergarten_id()
    group by t.teacher_id, p.full_name, t.period
    order by t.period desc, p.full_name;
end;
$$;

grant execute on function
  public.set_tips_enabled(boolean),
  public.teacher_tip_totals(),
  public.admin_tip_totals()
to authenticated;

-- ---------------------------------------------------------------------------
-- STORAGE — the school's tip QR. Path "{kindergarten_id}/qr.jpg".
-- Read: any member of the kindergarten. Write: the admin.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('tip-qr', 'tip-qr', false)
on conflict (id) do nothing;

create policy "tip qr read" on storage.objects
  for select using (
    bucket_id = 'tip-qr'
    and ((storage.foldername(name))[1])::uuid = public.current_kindergarten_id()
  );
create policy "tip qr write" on storage.objects
  for all using (
    bucket_id = 'tip-qr'
    and public.is_admin()
    and ((storage.foldername(name))[1])::uuid = public.current_kindergarten_id()
  )
  with check (
    bucket_id = 'tip-qr'
    and public.is_admin()
    and ((storage.foldername(name))[1])::uuid = public.current_kindergarten_id()
  );
