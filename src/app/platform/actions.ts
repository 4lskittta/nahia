"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { KindergartenStatus } from "@/types/models";

// All of these call platform RPCs that verify is_platform_admin() in the
// database — the real gate is there, not here.

export async function createDirectorInvite(
  note: string,
): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_director_invite", {
    p_note: note,
  });
  if (error || !data) return { ok: false, error: error?.message ?? "failed" };
  revalidatePath("/platform");
  return { ok: true, code: data as string };
}

export async function setKindergartenStatus(
  kindergartenId: string,
  status: KindergartenStatus,
): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_kindergarten_status", {
    p_kindergarten_id: kindergartenId,
    p_status: status,
  });
  revalidatePath("/platform");
  return { ok: !error };
}

export async function deleteKindergarten(
  kindergartenId: string,
): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_kindergarten", {
    p_kindergarten_id: kindergartenId,
  });
  revalidatePath("/platform");
  return { ok: !error };
}
