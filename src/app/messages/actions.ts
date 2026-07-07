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
