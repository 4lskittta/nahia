import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { formatRelativeDate } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import type { AttendanceStatus } from "@/types/models";

const t = getDictionary();

export default async function ChildAttendanceHistory({
  params,
}: {
  params: Promise<{ childId: string }>;
}) {
  const { childId } = await params;
  const profile = await requireProfile();
  if (profile.role !== "parent") redirect(roleHome(profile.role));

  const supabase = await createClient();
  // RLS returns the child only if it's this parent's child.
  const { data: child } = await supabase
    .from("children")
    .select("full_name")
    .eq("id", childId)
    .maybeSingle();
  if (!child) redirect("/parent");

  const { data: records } = await supabase
    .from("attendance_records")
    .select("date, status")
    .eq("child_id", childId)
    .order("date", { ascending: false });

  const rows = (records ?? []) as { date: string; status: AttendanceStatus }[];

  return (
    <div className="min-h-dvh">
      <AppHeader
        title={(child as { full_name: string }).full_name}
        subtitle={t.attendance.history}
        backHref="/parent"
      />
      <main className="mx-auto w-full max-w-md space-y-2 p-4">
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
            {t.attendance.noRecords}
          </div>
        ) : (
          <ul className="space-y-2">
            {rows.map((r) => {
              const present = r.status === "present";
              return (
                <li
                  key={r.date}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3"
                >
                  <span>{formatRelativeDate(r.date)}</span>
                  <span
                    className={[
                      "rounded-full px-3 py-1 text-sm font-semibold",
                      present
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-red-500 text-white",
                    ].join(" ")}
                  >
                    {present ? t.attendance.present : t.attendance.absent}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
