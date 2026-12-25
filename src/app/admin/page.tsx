import { redirect } from "next/navigation";
import { requireProfile, roleHome } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getDictionary } from "@/lib/i18n";
import { formatRelativeDate, ulaanbaatarToday } from "@/lib/date";
import { AppHeader } from "@/components/AppHeader";
import { ActionLink, Empty, Section, StatTile } from "./ui";
import type { AbsenceReason } from "@/types/models";

const t = getDictionary();

export default async function AdminDashboard() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect(roleHome(profile.role));

  const supabase = await createClient();
  const today = ulaanbaatarToday();

  // Admin RLS lets these read everything within the admin's kindergarten.
  const [
    { data: classes },
    { data: children },
    { data: links },
    { data: profiles },
    { data: attendance },
    { data: upcomingNotices },
  ] = await Promise.all([
    supabase.from("classes").select("id, name").order("name"),
    supabase.from("children").select("id, class_id").eq("active", true),
    supabase.from("parent_child_links").select("child_id"),
    supabase.from("profiles").select("role"),
    supabase
      .from("attendance_records")
      .select("child_id, status")
      .eq("date", today),
    // Чөлөө filed by parents, today onwards. The director has always been able
    // to read these; until now there was nowhere to see them.
    supabase
      .from("absence_notices")
      .select("id, date, reason, note, children(full_name, classes(name))")
      .gte("date", today)
      .order("date"),
  ]);

  const roleCounts = { teacher: 0, parent: 0 };
  for (const p of (profiles ?? []) as { role: string }[]) {
    if (p.role === "teacher") roleCounts.teacher++;
    if (p.role === "parent") roleCounts.parent++;
  }
  const attendanceByChild = new Map(
    ((attendance ?? []) as { child_id: string; status: string }[]).map((r) => [
      r.child_id,
      r.status,
    ]),
  );

  const noticeList = (upcomingNotices ?? []) as unknown as {
    id: string;
    date: string;
    reason: AbsenceReason;
    note: string | null;
    children: { full_name: string; classes: { name: string } | null } | null;
  }[];

  const classList = (classes ?? []) as { id: string; name: string }[];
  const childList = (children ?? []) as { id: string; class_id: string }[];

  // A child counts as joined once at least one parent is linked.
  const joinedIds = new Set(
    ((links ?? []) as { child_id: string }[]).map((l) => l.child_id),
  );
  const joined = childList.filter((c) => joinedIds.has(c.id)).length;
  const joinedPct =
    childList.length > 0 ? Math.round((joined / childList.length) * 100) : 0;

  return (
    <div className="min-h-dvh">
      <AppHeader title={t.admin.dashboard} subtitle={profile.full_name} />
      <main className="mx-auto w-full max-w-md space-y-8 p-4 pb-24 lg:max-w-5xl lg:p-8">
        <div className="grid grid-cols-3 gap-2 lg:gap-4">
          <StatTile value={childList.length} label={t.admin.children} />
          <StatTile value={roleCounts.teacher} label={t.admin.teachers} />
          <StatTile value={roleCounts.parent} label={t.entities.parent} />
        </div>

        <div className="space-y-8 lg:grid lg:grid-cols-2 lg:gap-8 lg:space-y-0">
          {/* Today's attendance per class: the director's morning number */}
          <Section title={t.admin.todayAttendance}>
            {classList.length === 0 ? (
              <Empty text={t.admin.noAttendanceToday} />
            ) : (
              <ul className="space-y-2">
                {classList.map((cls) => {
                  const kids = childList.filter((c) => c.class_id === cls.id);
                  const count = (status: string) =>
                    kids.filter((c) => attendanceByChild.get(c.id) === status)
                      .length;
                  const present = count("present");
                  const absent = count("absent");
                  return (
                    <li
                      key={cls.id}
                      className="rounded-xl border border-stone-200 bg-white px-4 py-3"
                    >
                      <div className="flex items-baseline justify-between">
                        <span className="font-medium">{cls.name}</span>
                        <span className="text-sm text-stone-500">
                          <span className="font-semibold text-emerald-600">
                            {present}
                          </span>
                          /{kids.length}
                          {absent > 0 && (
                            <span className="ml-2 font-semibold text-red-600">
                              {absent} {t.attendance.absent.toLowerCase()}
                            </span>
                          )}
                        </span>
                      </div>
                      <Bar
                        pct={kids.length ? (present / kids.length) * 100 : 0}
                        className="bg-emerald-500"
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          {/* Parent activation. Нахиа is worth nothing to a family that never
              joined, so this is the number to chase in week one. */}
          {childList.length > 0 && (
            <Section title={t.admin.parentActivation}>
              <div className="rounded-xl border border-stone-200 bg-white px-4 py-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-medium">
                    {joined}/{childList.length} {t.admin.joined}
                  </span>
                  <span className="text-sm font-semibold text-stone-500">
                    {joinedPct}%
                  </span>
                </div>
                <Bar pct={joinedPct} className="bg-brand-500" />
                {/* Per class, so the director knows who to chase. */}
                {joined < childList.length && (
                  <ul className="mt-3 divide-y divide-stone-100 border-t border-stone-100 text-sm">
                    {classList.map((cls) => {
                      const kids = childList.filter(
                        (c) => c.class_id === cls.id,
                      );
                      if (kids.length === 0) return null;
                      const n = kids.filter((c) => joinedIds.has(c.id)).length;
                      return (
                        <li key={cls.id} className="flex justify-between py-2">
                          <span>{cls.name}</span>
                          <span
                            className={
                              n === kids.length
                                ? "text-emerald-600"
                                : "font-semibold text-amber-700"
                            }
                          >
                            {n}/{kids.length}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              {joined === childList.length ? (
                <p className="text-sm font-medium text-emerald-700">
                  {t.admin.allJoined}
                </p>
              ) : (
                <>
                  <p className="text-xs text-stone-500">
                    {t.admin.parentActivationHint}
                  </p>
                  <ActionLink href="/admin/codes" icon="key">
                    {t.admin.codesTable}
                  </ActionLink>
                </>
              )}
            </Section>
          )}

          {/* Чөлөө the parents have filed */}
          {noticeList.length > 0 && (
            <Section title={t.admin.absenceSection}>
              <ul className="space-y-2">
                {noticeList.map((n) => (
                  <li
                    key={n.id}
                    className="rounded-xl border border-stone-200 bg-white px-4 py-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate font-medium">
                        {n.children?.full_name ?? ""}
                      </span>
                      <span className="shrink-0 text-sm text-stone-500">
                        {formatRelativeDate(n.date)}
                      </span>
                    </div>
                    <div className="text-sm text-stone-600">
                      {n.children?.classes?.name ?? ""} ·{" "}
                      {t.absence.reasons[n.reason]}
                      {n.note && (
                        <span className="text-stone-500"> ({n.note})</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        {/* On desktop these live in the sidebar. */}
        <div className="grid grid-cols-2 gap-2 lg:hidden">
          <ActionLink href="/admin/reports" icon="chart">
            {t.report.title}
          </ActionLink>
          <ActionLink href="/admin/events" icon="calendar">
            {t.events.title}
          </ActionLink>
          <ActionLink href="/admin/menu" icon="meal">
            {t.menu.title}
          </ActionLink>
          <ActionLink href="/admin/settings" icon="settings">
            {t.admin.settings}
          </ActionLink>
        </div>
      </main>
    </div>
  );
}

function Bar({ pct, className }: { pct: number; className: string }) {
  return (
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
      <div
        className={`h-full rounded-full ${className}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
