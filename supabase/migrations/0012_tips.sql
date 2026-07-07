-- =============================================================================
-- Phase 8b — Appreciation (Талархал): parents show a teacher's personal payment
-- QR and send a tip via their OWN bank app. Money never touches the platform —
-- we only display an image. OFF by default per kindergarten (admin opts in).
-- Run in the Supabase SQL Editor AFTER 0011.
-- =============================================================================

-- Per-kindergarten switch (director decides; default off = no favoritism risk).
alter table public.kindergartens
  add column if not exists tips_enabled boolean not null default false;

-- A teacher's personal receiving QR (path in the payment-qr bucket) + a label
-- like "Хаан банк". Parents of the teacher's class may read these.
alter table public.profiles
  add column if not exists payment_qr_path text,
  add column if not exists payment_label  text;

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

grant execute on function public.set_tips_enabled(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- STORAGE — private bucket for payment QR images. Path: "{teacher_id}/qr.jpg".
-- Read: the teacher, or a parent of a child in the teacher's class
-- (is_message_counterpart, from Phase 5). Write: the teacher only.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('payment-qr', 'payment-qr', false)
on conflict (id) do nothing;

create policy "payment qr read" on storage.objects
  for select using (
    bucket_id = 'payment-qr'
    and (
      ((storage.foldername(name))[1])::uuid = auth.uid()
      or public.is_message_counterpart(((storage.foldername(name))[1])::uuid)
    )
  );
create policy "payment qr insert" on storage.objects
  for insert with check (
    bucket_id = 'payment-qr'
    and ((storage.foldername(name))[1])::uuid = auth.uid()
  );
create policy "payment qr update" on storage.objects
  for update using (
    bucket_id = 'payment-qr'
    and ((storage.foldername(name))[1])::uuid = auth.uid()
  );
create policy "payment qr delete" on storage.objects
  for delete using (
    bucket_id = 'payment-qr'
    and ((storage.foldername(name))[1])::uuid = auth.uid()
  );
