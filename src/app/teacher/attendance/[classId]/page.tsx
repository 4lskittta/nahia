import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { ulaanbaatarToday, formatDate } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { AttendanceForm } from "./AttendanceForm";
import type { AbsenceReason, AttendanceStatus } from "@/types/models";

const t = getDictionary();

export default async function TakeAttendance({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params; // Next 16: params is async.
  const profile = await requireProfile();
  if (profile.role !== "teacher") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const today = ulaanbaatarToday();

  const [{ data: cls }, { data: children }, { data: records }, { data: notices }] =
    await Promise.all([
      supabase.from("classes").select("name").eq("id", classId).maybeSingle(),
      supabase
        .from("children")
        .select("id, full_name")
        .eq("class_id", classId)
        .eq("active", true)
        .order("full_name"),
      supabase
        .from("attendance_records")
        .select("child_id, status")
        .eq("class_id", classId)
        .eq("date", today),
      // Чөлөө the parents filed for today (RLS scopes it to this teacher).
      supabase
        .from("absence_notices")
        .select("child_id, reason")
        .eq("date", today),
    ]);

  const kids = (children ?? []) as { id: string; full_name: string }[];

  // Default everyone to present; existing saved records override.
  const saved = new Map(
    ((records ?? []) as { child_id: string; status: AttendanceStatus }[]).map(
      (r) => [r.child_id, r.status],
    ),
  );
  const noticeByChild = new Map(
    ((notices ?? []) as { child_id: string; reason: AbsenceReason }[]).map((n) => [
      n.child_id,
      n.reason,
    ]),
  );

  // A parent's notice pre-marks their child absent, so the morning sweep is
  // just a confirmation. An already-saved record still wins (the teacher may
  // have seen the child arrive after all).
  const initial = kids.map((k) => {
    const reason = noticeByChild.get(k.id) ?? null;
    return {
      childId: k.id,
      fullName: k.full_name,
      status:
        saved.get(k.id) ?? ((reason ? "absent" : "present") as AttendanceStatus),
      noticeReason: reason,
    };
  });

  return (
    <div className="min-h-dvh pb-28">
      <AppHeader
        title={(cls as { name: string } | null)?.name ?? t.attendance.title}
        subtitle={`${t.attendance.title} · ${formatDate(today)}`}
        backHref="/teacher"
      />
      <main className="mx-auto w-full max-w-md p-4">
        {kids.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
            {t.admin.noChildren}
          </div>
        ) : (
          <AttendanceForm classId={classId} date={today} initial={initial} />
        )}
      </main>
    </div>
  );
}
