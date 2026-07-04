"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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
