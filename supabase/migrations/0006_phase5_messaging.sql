-- =============================================================================
-- Phase 5 — Messaging (Зурвас): private 1-on-1 teacher ↔ parent threads.
-- A thread is (teacher, parent, child) — every conversation has child context.
-- No group chats. Run in the Supabase SQL Editor AFTER 0005.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PROFILE VISIBILITY BETWEEN COUNTERPARTS
-- So far profiles were visible only to self + admin. To message someone you
-- must see their name: a teacher may see parents of children in their classes,
-- and a parent may see teachers of their child's class. Nothing more.
-- ---------------------------------------------------------------------------
create or replace function public.is_message_counterpart(p_profile_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select
    -- p is a parent of a child in a class the caller teaches
    exists (
      select 1
      from public.parent_child_links pcl
      join public.children c on c.id = pcl.child_id
      join public.teacher_class_assignments tca on tca.class_id = c.class_id
      where pcl.parent_id = p_profile_id and tca.teacher_id = auth.uid()
    )
    or
    -- p is a teacher of a class the caller's child attends
    exists (
      select 1
      from public.teacher_class_assignments tca
      join public.children c on c.class_id = tca.class_id
      join public.parent_child_links pcl on pcl.child_id = c.id
      where tca.teacher_id = p_profile_id and pcl.parent_id = auth.uid()
    );
$$;

create policy profiles_select_counterpart on public.profiles
  for select using (public.is_message_counterpart(id));

-- Teachers may also see the parent↔child links for children in their classes
-- (needed to list "this child's parents" when starting a conversation).
create policy pcl_select_teacher on public.parent_child_links
  for select using (public.is_teacher_of_child(child_id));

-- ---------------------------------------------------------------------------
-- THREADS + MESSAGES
-- ---------------------------------------------------------------------------
create table if not exists public.message_threads (
  id               uuid primary key default gen_random_uuid(),
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  teacher_id       uuid not null references public.profiles(id) on delete cascade,
  parent_id        uuid not null references public.profiles(id) on delete cascade,
  child_id         uuid not null references public.children(id) on delete cascade,
  last_message_at  timestamptz,
  created_at       timestamptz not null default now(),
  unique (teacher_id, parent_id, child_id)
);

create table if not exists public.messages (
  id               uuid primary key default gen_random_uuid(),
  thread_id        uuid not null references public.message_threads(id) on delete cascade,
  kindergarten_id  uuid not null references public.kindergartens(id) on delete cascade,
  sender_id        uuid not null references public.profiles(id) on delete cascade,
  body             text not null check (length(body) between 1 and 2000),
  read_at          timestamptz,
  created_at       timestamptz not null default now()
);

create index if not exists idx_threads_teacher on public.message_threads (teacher_id, last_message_at desc);
create index if not exists idx_threads_parent  on public.message_threads (parent_id, last_message_at desc);
create index if not exists idx_messages_thread on public.messages (thread_id, created_at);

alter table public.message_threads enable row level security;
alter table public.messages        enable row level security;

create or replace function public.is_thread_participant(p_thread_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.message_threads
    where id = p_thread_id and (teacher_id = auth.uid() or parent_id = auth.uid())
  );
$$;

-- Threads: only the two participants see them. No direct INSERT — threads are
-- created only by the validated RPC below.
create policy threads_select on public.message_threads
  for select using (teacher_id = auth.uid() or parent_id = auth.uid());

-- Messages: participants read; you may send only AS yourself INTO your thread.
-- No UPDATE/DELETE via the API — read-marking goes through the RPC (prevents
-- anyone editing message bodies after the fact: proper records).
create policy messages_select on public.messages
  for select using (public.is_thread_participant(thread_id));
create policy messages_insert on public.messages
  for insert with check (
    sender_id = auth.uid() and public.is_thread_participant(thread_id)
  );

-- Keep the thread's last_message_at fresh (definer: senders can't update threads).
create or replace function public.handle_message_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.message_threads
    set last_message_at = NEW.created_at
    where id = NEW.thread_id;
  return NEW;
end;
$$;

drop trigger if exists trg_message_insert on public.messages;
create trigger trg_message_insert
  after insert on public.messages
  for each row execute function public.handle_message_insert();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Find or create the thread for (teacher, parent, child) — with full validation:
-- caller must be one of the two, the parent must be linked to the child, and
-- the teacher must teach the child's class.
create or replace function public.get_or_create_thread(
  p_teacher_id uuid, p_parent_id uuid, p_child_id uuid
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_kg_id uuid;
  v_id    uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if auth.uid() not in (p_teacher_id, p_parent_id) then
    raise exception 'not a participant';
  end if;

  if not exists (
    select 1 from public.parent_child_links
    where parent_id = p_parent_id and child_id = p_child_id
  ) then raise exception 'parent not linked to child'; end if;

  if not exists (
    select 1
    from public.children c
    join public.teacher_class_assignments tca on tca.class_id = c.class_id
    where c.id = p_child_id and tca.teacher_id = p_teacher_id
  ) then raise exception 'teacher not assigned to child''s class'; end if;

  select kindergarten_id into v_kg_id from public.children where id = p_child_id;

  insert into public.message_threads (kindergarten_id, teacher_id, parent_id, child_id)
    values (v_kg_id, p_teacher_id, p_parent_id, p_child_id)
    on conflict (teacher_id, parent_id, child_id) do nothing;

  select id into v_id from public.message_threads
    where teacher_id = p_teacher_id and parent_id = p_parent_id and child_id = p_child_id;
  return v_id;
end;
$$;

-- Mark everything the OTHER side sent in this thread as read.
create or replace function public.mark_thread_read(p_thread_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_thread_participant(p_thread_id) then
    raise exception 'not a participant';
  end if;
  update public.messages
    set read_at = now()
    where thread_id = p_thread_id and sender_id <> auth.uid() and read_at is null;
end;
$$;

-- Total unread messages for the current user (dashboard badge).
create or replace function public.count_unread_messages()
returns bigint language sql security definer stable set search_path = public as $$
  select count(*)
  from public.messages m
  join public.message_threads t on t.id = m.thread_id
  where (t.teacher_id = auth.uid() or t.parent_id = auth.uid())
    and m.sender_id <> auth.uid()
    and m.read_at is null;
$$;

grant execute on function
  public.get_or_create_thread(uuid, uuid, uuid),
  public.mark_thread_read(uuid),
  public.count_unread_messages()
to authenticated;
