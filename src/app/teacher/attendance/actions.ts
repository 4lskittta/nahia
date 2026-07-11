"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { sendPushTo } from "@/lib/push";
import type { AttendanceStatus } from "@/types/models";

const t = getDictionary();

type Entry = { childId: string; status: AttendanceStatus };

/** Bulk-save a class's attendance for one day. RLS enforces teacher-of-class. */
export async function saveAttendance(
  classId: string,
  date: string,
  entries: Entry[],
): Promise<{ ok: boolean; error?: string }> {
  const profile = await getProfile();
  if (!profile || (profile.role !== "teacher" && profile.role !== "admin")) {
    return { ok: false, error: "unauthorized" };
  }

  const supabase = await createClient();

  // Which children were already absent? (so corrections/re-saves don't re-push)
  const { data: before } = await supabase
    .from("attendance_records")
    .select("child_id, status")
    .eq("class_id", classId)
    .eq("date", date);
  const wasAbsent = new Set(
    ((before ?? []) as { child_id: string; status: string }[])
      .filter((r) => r.status === "absent")
      .map((r) => r.child_id),
  );

  const rows = entries.map((e) => ({
    child_id: e.childId,
    class_id: classId,
    kindergarten_id: profile.kindergarten_id,
    date,
    status: e.status,
    marked_by: profile.id,
    marked_at: new Date().toISOString(),
  }));

  // One row per child per day — upsert re-saves the same day in place.
  const { error } = await supabase
    .from("attendance_records")
    .upsert(rows, { onConflict: "child_id,date" });

  if (error) return { ok: false, error: error.message };

  // Push to parents of NEWLY-absent children (in-app alert comes from the DB
  // trigger; this is the phone notification).
  const newlyAbsent = entries.filter(
    (e) => e.status === "absent" && !wasAbsent.has(e.childId),
  );
  if (newlyAbsent.length > 0) {
    const ids = newlyAbsent.map((e) => e.childId);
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
    for (const childId of ids) {
      const parents = ((links ?? []) as { parent_id: string; child_id: string }[])
        .filter((l) => l.child_id === childId)
        .map((l) => l.parent_id);
      await sendPushTo(parents, {
        title: t.push.absentTitle,
        body: t.push.absentBody.replace("{name}", nameById.get(childId) ?? ""),
        url: "/parent",
        tag: `absent-${childId}-${date}`,
      });
    }
  }

  revalidatePath(`/teacher/attendance/${classId}`);
  return { ok: true };
}
