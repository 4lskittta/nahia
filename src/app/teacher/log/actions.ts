"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { sendPushTo } from "@/lib/push";
import type { ActivityType } from "@/types/models";

const t = getDictionary();

export type ActivityRow = {
  child_id: string;
  type: ActivityType;
  note: string | null;
  photo_paths: string[];
  template_id: string | null;
  template_label: string | null;
};

/**
 * Insert a fan-out batch of activities (photos already uploaded client-side).
 * RLS validates every child; incidents additionally push to that child's
 * parents (the in-app alert comes from the DB trigger).
 */
export async function logActivities(
  classId: string,
  rows: ActivityRow[],
): Promise<{ ok: boolean }> {
  const profile = await getProfile();
  if (!profile || (profile.role !== "teacher" && profile.role !== "admin")) {
    return { ok: false };
  }

  const supabase = await createClient();
  const batchId = crypto.randomUUID();
  const { error } = await supabase.from("activities").insert(
    rows.map((r) => ({
      ...r,
      kindergarten_id: profile.kindergarten_id,
      class_id: classId,
      batch_id: batchId,
      created_by: profile.id,
    })),
  );
  if (error) return { ok: false };

  // Push incident notifications to each affected child's parents.
  const incidents = rows.filter((r) => r.type === "incident");
  if (incidents.length > 0) {
    const ids = incidents.map((r) => r.child_id);
    const [{ data: links }, { data: kids }] = await Promise.all([
      supabase
        .from("parent_child_links")
        .select("parent_id, child_id")
        .in("child_id", ids),
      supabase.from("children").select("id, full_name").in("id", ids),
    ]);
    const nameById = new Map(
      ((kids ?? []) as { id: string; full_name: string }[]).map((k) => [
        k.id,
        k.full_name,
      ]),
    );
    for (const row of incidents) {
      const parents = ((links ?? []) as { parent_id: string; child_id: string }[])
        .filter((l) => l.child_id === row.child_id)
        .map((l) => l.parent_id);
      await sendPushTo(parents, {
        title: t.push.incidentTitle,
        body: t.push.incidentBody
          .replace("{name}", nameById.get(row.child_id) ?? "")
          .replace("{template}", row.template_label ?? ""),
        url: "/parent",
      });
    }
  }

  revalidatePath("/teacher");
  return { ok: true };
}
