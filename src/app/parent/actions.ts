"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";

/** Parent acknowledges an alert. RLS ensures they can only touch their own. */
export async function markNotificationRead(id: string): Promise<void> {
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id);
  revalidatePath("/parent");
}

/** Parent (or admin) maintains a child's health/safety info via the RPC. */
export async function updateChildHealth(
  childId: string,
  input: {
    birthday: string | null;
    allergies: string;
    medicalNotes: string;
    emergencyPhone: string;
  },
): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_child_health", {
    p_child_id: childId,
    p_birthday: input.birthday,
    p_allergies: input.allergies,
    p_medical_notes: input.medicalNotes,
    p_emergency_phone: input.emergencyPhone,
  });
  revalidatePath(`/parent/child/${childId}`);
  return { ok: !error };
}

/** Parent confirms they've seen something (digest / incident / announcement). */
export async function markTargetSeen(
  targetType: "digest" | "incident" | "announcement",
  targetId: string,
): Promise<void> {
  const profile = await getProfile();
  if (!profile) return;

  const supabase = await createClient();
  await supabase.from("read_receipts").insert({
    profile_id: profile.id,
    kindergarten_id: profile.kindergarten_id,
    target_type: targetType,
    target_id: targetId,
  });
  revalidatePath(`/parent/${targetType}`);
}
