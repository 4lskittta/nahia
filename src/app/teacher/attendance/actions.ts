"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import type { AttendanceStatus } from "@/types/models";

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

  revalidatePath(`/teacher/attendance/${classId}`);
  return { ok: true };
}
