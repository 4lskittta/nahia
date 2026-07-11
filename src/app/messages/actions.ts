"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { ulaanbaatarToday } from "@/lib/date";

/**
 * Find-or-create the (teacher, parent, child) thread and go to it. The RPC
 * validates the pairing in the database (teacher teaches the child's class,
 * parent is linked to the child, caller is a participant).
 */
export async function startThread(
  teacherId: string,
  parentId: string,
  childId: string,
): Promise<{ error: string } | never> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_or_create_thread", {
    p_teacher_id: teacherId,
    p_parent_id: parentId,
    p_child_id: childId,
  });
  if (error || !data) return { error: error?.message ?? "failed" };
  redirect(`/messages/${data as string}`);
}

/**
 * Send a chat message (RLS validates sender + participant), then push-notify
 * the other participant's devices.
 */
export async function sendMessage(
  threadId: string,
  body: string,
): Promise<{
  ok: boolean;
  message?: { id: string; sender_id: string; body: string; created_at: string };
}> {
  const profile = await getProfile();
  if (!profile) return { ok: false };
  const text = body.trim();
  if (!text || text.length > 2000) return { ok: false };

  const supabase = await createClient();
  const { data: msg, error } = await supabase
    .from("messages")
    .insert({
      thread_id: threadId,
      kindergarten_id: profile.kindergarten_id,
      sender_id: profile.id,
      body: text,
    })
    .select("id, sender_id, body, created_at")
    .single();
  if (error || !msg) return { ok: false };

  // Notify the counterpart (participant read of the thread row).
  const { data: thread } = await supabase
    .from("message_threads")
    .select("teacher_id, parent_id")
    .eq("id", threadId)
    .maybeSingle();
  const th = thread as { teacher_id: string; parent_id: string } | null;
  if (th) {
    const { getDictionary } = await import("@/lib/i18n");
    const { sendPushTo } = await import("@/lib/push");
    const t = getDictionary();
    const other = th.teacher_id === profile.id ? th.parent_id : th.teacher_id;
    await sendPushTo([other], {
      title: `${t.push.messageTitle} · ${profile.full_name}`,
      body: text.length > 90 ? `${text.slice(0, 90)}…` : text,
      url: `/messages/${threadId}`,
      tag: `thread-${threadId}`,
    });
  }

  return { ok: true, message: msg as never };
}

/** Parent declares an (anonymous) appreciation for a teacher. The DB trigger
 *  stamps the current Ulaanbaatar month; RLS checks the parent↔teacher link. */
export async function declareTip(
  teacherId: string,
  amount: number,
): Promise<{ ok: boolean }> {
  const profile = await getProfile();
  if (!profile || profile.role !== "parent") return { ok: false };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false };

  const supabase = await createClient();
  const { error } = await supabase.from("tips").insert({
    teacher_id: teacherId,
    parent_id: profile.id,
    kindergarten_id: profile.kindergarten_id,
    amount: Math.round(amount),
  });
  return { ok: !error };
}

/** Parent withdraws THIS month's declarations for a teacher (before payout). */
export async function clearMyTips(teacherId: string): Promise<{ ok: boolean }> {
  const profile = await getProfile();
  if (!profile) return { ok: false };

  const supabase = await createClient();
  const period = ulaanbaatarToday().slice(0, 7); // 'YYYY-MM'
  const { error } = await supabase
    .from("tips")
    .delete()
    .eq("teacher_id", teacherId)
    .eq("period", period); // RLS also restricts to parent's own rows
  return { ok: !error };
}
