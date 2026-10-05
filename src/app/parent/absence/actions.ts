"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { sendPushTo } from "@/lib/push";
import { formatDate, ulaanbaatarToday } from "@/lib/date";
import type { AbsenceReason } from "@/types/models";

const t = getDictionary();

const REASON_LABEL: Record<AbsenceReason, string> = {
  sick: t.absence.reasons.sick,
  family: t.absence.reasons.family,
  travel: t.absence.reasons.travel,
  other: t.absence.reasons.other,
};

/**
 * A parent declares their child will not come on a given day, and the class's
 * teachers get it on their phone immediately. RLS guarantees a parent can only
 * file for their OWN child; the DB trigger refuses backdating.
 */
export async function submitAbsenceNotice(
  childId: string,
  date: string,
  reason: AbsenceReason,
  note: string,
): Promise<{ ok: boolean; error?: string }> {
  const profile = await getProfile();
  if (!profile || (profile.role !== "parent" && profile.role !== "admin")) {
    return { ok: false, error: t.absence.genericError };
  }
  // Mirrored client-side and in the DB trigger; this is the honest middle check.
  if (date < ulaanbaatarToday()) {
    return { ok: false, error: t.absence.pastError };
  }

  const supabase = await createClient();

  // RLS only lets a parent read their own children, so this doubles as a check.
  const { data: child } = await supabase
    .from("children")
    .select("id, full_name, class_id")
    .eq("id", childId)
    .maybeSingle();
  if (!child) return { ok: false, error: t.absence.genericError };
  const kid = child as { id: string; full_name: string; class_id: string };

  // One notice per child per day — re-declaring the same day edits it.
  const { error } = await supabase.from("absence_notices").upsert(
    {
      kindergarten_id: profile.kindergarten_id,
      child_id: childId,
      date,
      reason,
      note: note.trim() === "" ? null : note.trim(),
      created_by: profile.id,
    },
    { onConflict: "child_id,date" },
  );
  if (error) return { ok: false, error: t.absence.genericError };

  // Tell the class's teachers now — that is the whole point of the feature.
  const { data: assignments } = await supabase
    .from("teacher_class_assignments")
    .select("teacher_id")
    .eq("class_id", kid.class_id);
  const teacherIds = ((assignments ?? []) as { teacher_id: string }[]).map(
    (a) => a.teacher_id,
  );
  await sendPushTo(teacherIds, {
    title: t.push.absenceNoticeTitle,
    body: t.push.absenceNoticeBody
      .replace("{name}", kid.full_name)
      .replace("{date}", formatDate(date))
      .replace("{reason}", REASON_LABEL[reason]),
    url: "/teacher",
    // Same child + day replaces an earlier notice instead of stacking.
    tag: `absence-notice-${childId}-${date}`,
  });

  revalidatePath("/parent/absence");
  revalidatePath("/teacher");
  return { ok: true };
}

/** Plans changed — the parent withdraws their notice. RLS scopes the delete. */
export async function cancelAbsenceNotice(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: t.absence.genericError };

  const supabase = await createClient();
  const { error } = await supabase.from("absence_notices").delete().eq("id", id);
  if (error) return { ok: false, error: t.absence.genericError };

  revalidatePath("/parent/absence");
  revalidatePath("/teacher");
  return { ok: true };
}
