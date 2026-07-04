-- =============================================================================
-- Phase 7c — Realtime chat: broadcast INSERTs on public.messages so open chat
-- screens receive new messages instantly instead of polling every 8s.
-- RLS still applies: Realtime only delivers rows the subscriber may SELECT.
-- Run in the Supabase SQL Editor AFTER 0009.
-- =============================================================================

do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null; -- already added, fine
end $$;
